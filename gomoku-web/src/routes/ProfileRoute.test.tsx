import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";

import type { CloudAuthUser } from "../cloud/auth_store";
import { cloudAuthStore } from "../cloud/auth_store";
import { CloudSessionController } from "../cloud/CloudSessionController";
import { cloudHistoryStore } from "../cloud/cloud_history_store";
import { createCloudSavedMatch } from "../cloud/cloud_match";
import { CLOUD_REPLAY_MATCHES_LIMIT, emptyCloudMatchHistory, type CloudProfile } from "../cloud/cloud_profile";
import { cloudProfileStore, createCloudProfileStore } from "../cloud/cloud_profile_store";
import { cloudPromotionStore } from "../cloud/cloud_promotion_store";
import { createLocalSavedMatch, movesFromMoveCells } from "../match/saved_match";
import { portableReplayFromSavedMatch } from "../replay/portable_replay";
import { emptyLocalMatchHistory, localProfileStore, type LocalProfileSavedMatch } from "../profile/local_profile_store";
import { createDefaultProfileSettings } from "../profile/profile_settings";
import {
  readReplayAnalysisCache,
  writeReplayAnalysisCache,
} from "../replay/replay_analysis_cache";
import { replayLibraryStore } from "../replay/replay_library_store";
import { replayLibrarySync } from "../replay/replay_library_sync";
import type { PublicCatalogPageSnapshot, PublicProfileSnapshot } from "../cloud/sharing_public";

import { ProfileRoute } from "./ProfileRoute";

const sharingMocks = vi.hoisted(() => ({
  clearSharingData: vi.fn(),
  loadPrivateLibrary: vi.fn(),
  savePrivateLibrary: vi.fn(),
}));

const publicSharingMocks = vi.hoisted(() => ({
  loadCatalogPage: vi.fn(),
  loadPublicProfile: vi.fn(),
  saveCatalogPage: vi.fn(),
  setPublicProfile: vi.fn(),
  setPublicProfileStats: vi.fn(),
}));

vi.mock("../cloud/sharing_lifecycle", () => ({
  clearSharingData: sharingMocks.clearSharingData,
}));

vi.mock("../cloud/sharing_private", () => ({
  loadPrivateLibrary: sharingMocks.loadPrivateLibrary,
  savePrivateLibrary: sharingMocks.savePrivateLibrary,
}));

vi.mock("../cloud/sharing_public", () => publicSharingMocks);

const cloudUser: CloudAuthUser = {
  avatarUrl: null,
  displayName: "Bryan",
  email: "bryan@example.com",
  providerIds: ["google.com"],
  uid: "uid-1",
};

const defaultSettings = createDefaultProfileSettings();

const cloudProfile: CloudProfile = {
  auth: {
    providers: [
      {
        avatarUrl: null,
        displayName: "Bryan",
        provider: "google.com",
      },
    ],
  },
  createdAt: null,
  displayName: "Bryan",
  matchHistory: emptyCloudMatchHistory(),
  resetAt: null,
  settings: defaultSettings,
  uid: "uid-1",
  updatedAt: null,
  username: null,
};

function publicRoot(uid: string): PublicProfileSnapshot {
  return {
    uid,
    displayName: "Public name",
    enabled: true,
    generation: 2,
    revision: 3,
    updatedAt: "2026-10-22T00:00:00.000Z",
    sharedStats: null,
    catalogPageCounts: [0, 0, 0, 0],
  };
}

function publicPage(uid: string, pageId: 0 | 1 | 2 | 3): PublicCatalogPageSnapshot {
  return {
    uid,
    pageId,
    generation: 2,
    revision: 1,
    entries: [],
    updatedAt: "2026-10-22T00:00:00.000Z",
  };
}

const initialCloudAuthState = cloudAuthStore.getState();
const initialCloudHistoryState = cloudHistoryStore.getState();
const initialCloudProfileState = cloudProfileStore.getState();
const initialCloudPromotionState = cloudPromotionStore.getState();
const initialLocalProfileState = localProfileStore.getState();

function renderProfileRoute(initialEntry = "/profile") {
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <CloudSessionController />
      <ProfileRoute />
    </MemoryRouter>,
  );
}

function localMatchHistoryWith(matches: LocalProfileSavedMatch[] = []) {
  return {
    ...emptyLocalMatchHistory(),
    replayMatches: matches,
  };
}

function localSavedMatch(id: string, localProfileId: string, minuteOffset = 0): LocalProfileSavedMatch {
  return createLocalSavedMatch({
    id,
    localProfileId,
    moves: [{ col: 7, moveNumber: 1, player: 1, row: 7 }],
    players: [
      { kind: "human", name: "Guest", stone: "black" },
      { kind: "bot", name: "Practice Bot", stone: "white" },
    ],
    savedAt: new Date(Date.UTC(2026, 3, 28, 1, minuteOffset, 0)).toISOString(),
    status: "draw",
    ruleset: "freestyle",
  });
}

const replayAnalysisOptions = { maxDepth: 4, maxScanPlies: 64 };

function cacheReplayAnalysis(match: LocalProfileSavedMatch): void {
  writeReplayAnalysisCache(match, replayAnalysisOptions, {
    annotationsByPly: {},
    step: {
      analysis: { schema_version: 1 },
      annotations: [],
      counters: { branch_roots: 0, prefixes_analyzed: 0, proof_nodes: 0 },
      current_ply: null,
      done: true,
      error: null,
      schema_version: 1,
      status: "resolved",
    },
  });
}

describe("ProfileRoute cloud state", () => {
  it("shows earlier completed continuations in regular My games and statistics, excluding study copies and other accounts", async () => {
    const localId = localProfileStore.getState().ensureLocalProfile().id;
    const match = createLocalSavedMatch({
      id: "earlier-continuation", localProfileId: localId,
      moves: movesFromMoveCells([110, 0, 111, 1, 112, 2, 113, 3, 114]),
      players: [{ kind: "human", name: "Guest", stone: "black" }, { kind: "bot", name: "Normal Bot", stone: "white" }],
      savedAt: new Date().toISOString(), status: "black_won", ruleset: "freestyle", undoFloor: 8,
      replayOrigin: { source_fingerprint: "A".repeat(43), inherited_ply: 8 },
    });
    const replay = portableReplayFromSavedMatch(match).replay;
    const ownFingerprint = await replayLibraryStore.getState().saveReplay("guest", replay, "practice");
    await replayLibraryStore.getState().saveReplay("guest", { ...replay, black: { kind: "human", name: "Someone else" } }, "saved");
    await replayLibraryStore.getState().saveReplay("user:other-account", { ...replay, black: { kind: "human", name: "Other account" } }, "practice");
    renderProfileRoute();

    const inspect = screen.getAllByRole("button", { name: /^Inspect game vs Normal Bot, played .+ at .+$/ });
    expect(inspect).toHaveLength(1);
    expect(inspect[0]).toHaveAccessibleName(/Inspect game vs Normal Bot, played .+ at .+/);
    expect(screen.queryByRole("button", { name: /^Publish game/ })).not.toBeInTheDocument();
    expect(within(screen.getByText("Games").parentElement!).getByText("1", { exact: true })).toBeVisible();
    expect(within(screen.getByText("Wins").parentElement!).getByText("1", { exact: true })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Practice games" })).not.toBeInTheDocument();
    expect(localProfileStore.getState().matchHistory.replayMatches).toEqual([]);
    expect(replayLibraryStore.getState().owners.guest?.entries.some((entry) => entry.fingerprint === ownFingerprint)).toBe(true);

    fireEvent.click(screen.getByRole("tab", { name: "Saved replays" }));
    expect(screen.getAllByRole("link", { name: /^Replay “/ })).toHaveLength(1);
    expect(screen.getByText(/Someone else/)).toBeVisible();
    fireEvent.click(screen.getByRole("tab", { name: "My games" }));
    await act(async () => {
      cloudAuthStore.setState({ status: "signed_in", user: cloudUser });
      cloudProfileStore.setState({ status: "ready", profile: cloudProfile });
    });
    expect(screen.queryByRole("button", { name: /^Inspect game/ })).not.toBeInTheDocument();
    expect(screen.getByText("Loading your games…")).toBeVisible();
    expect(screen.queryByText("Games")).not.toBeInTheDocument();
    expect(localProfileStore.getState().matchHistory.replayMatches).toEqual([]);
  });

  it.each(["reset", "delete"] as const)("does not let a delayed %s affect a later account", async (action) => {
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => { finish = resolve; });
    const operation = vi.fn(() => pending);
    const signOut = vi.fn().mockResolvedValue(undefined);
    localProfileStore.getState().ensureLocalProfile();
    localProfileStore.getState().renameDisplayName("Local player");
    cloudAuthStore.setState({ status: "signed_in", isConfigured: true, user: cloudUser, signOut });
    cloudProfileStore.setState({
      profile: cloudProfile,
      status: "ready",
      ...(action === "reset" ? { resetForUser: operation } : { deleteForUser: operation }),
    });
    renderProfileRoute();
    fireEvent.click(screen.getByRole("button", { name: "Reset private data" }));
    if (action === "delete") fireEvent.click(screen.getByRole("button", { name: "Delete cloud data…" }));
    fireEvent.click(screen.getByRole("button", { name: action === "reset" ? "Reset" : "Delete cloud data" }));
    await waitFor(() => expect(operation).toHaveBeenCalledOnce());

    const nextUser = { ...cloudUser, uid: "uid-2" };
    let nextLocalId: string | undefined;
    await act(async () => {
      cloudAuthStore.setState({ user: nextUser });
      cloudProfileStore.setState({ profile: { ...cloudProfile, uid: nextUser.uid }, status: "ready" });
      localProfileStore.getState().resetLocalProfile();
      nextLocalId = localProfileStore.getState().ensureLocalProfile().id;
      localProfileStore.getState().renameDisplayName("Next player");
      finish();
      await pending;
    });
    await waitFor(() => expect(screen.getByRole("button", { name: "Reset private data" })).toBeEnabled());
    expect(screen.getByRole("alert")).toHaveTextContent(/account changed before cleanup finished/i);
    expect(signOut).not.toHaveBeenCalled();
    expect(localProfileStore.getState().profile?.id).toBe(nextLocalId);
    expect(localProfileStore.getState().profile?.displayName).toBe("Next player");
    expect(cloudAuthStore.getState().user).toBe(nextUser);
    expect(cloudPromotionStore.getState().reset).not.toHaveBeenCalled();
  });

  it.each(["reset", "delete"] as const)("does not treat a stale failed %s as success after a same-account refresh", async (action) => {
    const mutationError = new Error(`${action} permission denied`);
    let rejectMutation!: (error: Error) => void;
    let mutationStarted!: () => void;
    const started = new Promise<void>((resolve) => { mutationStarted = resolve; });
    const pendingMutation = () => new Promise<CloudProfile>((_resolve, reject) => {
      rejectMutation = reject;
      mutationStarted();
    });
    const operationStore = createCloudProfileStore({
      deleteProfile: action === "delete" ? vi.fn(() => pendingMutation().then(() => undefined)) : undefined,
      loadProfile: vi.fn().mockResolvedValue(cloudProfile),
      resetProfile: action === "reset" ? vi.fn(pendingMutation) : undefined,
    });
    const signOut = vi.fn().mockResolvedValue(undefined);
    const localProfile = localProfileStore.getState().ensureLocalProfile();
    localProfileStore.getState().renameDisplayName("Keep after failure");
    const localMatch = localSavedMatch(`stale-${action}-match`, localProfile.id);
    localProfileStore.setState({ matchHistory: localMatchHistoryWith([localMatch]) });
    cloudAuthStore.setState({
      isConfigured: true,
      signOut,
      status: "signed_in",
      user: cloudUser,
    });
    cloudProfileStore.setState({
      deleteForUser: operationStore.getState().deleteForUser,
      loadForUser: vi.fn(),
      profile: cloudProfile,
      resetForUser: operationStore.getState().resetForUser,
      status: "ready",
    });
    const clearForUser = vi.fn().mockResolvedValue(undefined);
    const resetUserCache = vi.fn();
    cloudHistoryStore.setState({ clearForUser, resetUserCache });

    renderProfileRoute();
    fireEvent.click(screen.getByRole("button", { name: "Reset private data" }));
    if (action === "delete") fireEvent.click(screen.getByRole("button", { name: "Delete cloud data…" }));
    fireEvent.click(screen.getByRole("button", { name: action === "reset" ? "Reset" : "Delete cloud data" }));
    await started;

    await expect(operationStore.getState().loadForUser(cloudUser, defaultSettings)).resolves.toBe(cloudProfile);
    rejectMutation(mutationError);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Retry to complete cleanup.");
    expect(alert).not.toHaveTextContent(`${action} permission denied`);
    expect(screen.getByRole("button", { name: action === "reset" ? "Reset" : "Delete cloud data" })).toBeInTheDocument();
    expect(localProfileStore.getState().profile?.displayName).toBe("Keep after failure");
    expect(localProfileStore.getState().matchHistory.replayMatches).toEqual([localMatch]);
    expect(resetUserCache).not.toHaveBeenCalled();
    if (action === "reset") {
      expect(clearForUser).not.toHaveBeenCalled();
    } else {
      expect(clearForUser).toHaveBeenCalledWith(cloudUser);
      expect(signOut).not.toHaveBeenCalled();
    }
  });

  afterEach(() => {
    cleanup();
    cloudAuthStore.setState(initialCloudAuthState, true);
    cloudHistoryStore.setState(initialCloudHistoryState, true);
    cloudProfileStore.setState(initialCloudProfileState, true);
    cloudPromotionStore.setState(initialCloudPromotionState, true);
    localProfileStore.setState(initialLocalProfileState, true);
    replayLibraryStore.setState({ owners: {}, storageError: null });
    replayLibrarySync.store.setState({ users: {} }, true);
  });

  beforeEach(async () => {
    localStorage.clear();
    replayLibraryStore.setState({ owners: {}, revision: 0, sessionOnly: false, readOnly: false, storageError: null });
    await replayLibraryStore.getState().refreshFromStorage();
    replayLibrarySync.store.setState({ users: {} }, true);
    sharingMocks.clearSharingData.mockReset();
    sharingMocks.clearSharingData.mockImplementation(async (uid: string) => ({
      publicProfile: {
        uid,
        displayName: "",
        enabled: false,
        generation: 2,
        revision: 2,
        updatedAt: "2026-04-28T01:00:00.000Z",
      },
      pages: [],
      privateLibrary: { uid, revision: 3, entries: [], updatedAt: "2026-04-28T01:00:00.000Z" },
    }));
    sharingMocks.loadPrivateLibrary.mockReset();
    sharingMocks.loadPrivateLibrary.mockResolvedValue(null);
    sharingMocks.savePrivateLibrary.mockReset();
    sharingMocks.savePrivateLibrary.mockImplementation(async (
      uid: string,
      entries: unknown,
      expectedRevision: number | null,
    ) => ({
      uid,
      revision: (expectedRevision ?? 0) + 1,
      entries: Array.isArray(entries) ? entries : [],
      updatedAt: "2026-04-28T01:00:00.000Z",
    }));
    publicSharingMocks.loadCatalogPage.mockReset();
    publicSharingMocks.loadCatalogPage.mockResolvedValue(null);
    publicSharingMocks.loadPublicProfile.mockReset();
    publicSharingMocks.loadPublicProfile.mockResolvedValue(null);
    publicSharingMocks.saveCatalogPage.mockReset();
    publicSharingMocks.setPublicProfile.mockReset();
    publicSharingMocks.setPublicProfileStats.mockReset();
    localProfileStore.setState({
      matchHistory: emptyLocalMatchHistory(),
      profile: null,
      settings: defaultSettings,
    });
    cloudAuthStore.setState({
      errorMessage: null,
      isConfigured: false,
      signInWithGoogle: vi.fn(),
      signOut: vi.fn(),
      start: vi.fn(),
      status: "unconfigured",
      stop: vi.fn(),
      user: null,
    });
    cloudProfileStore.setState({
      deleteForUser: vi.fn(),
      errorMessage: null,
      loadForUser: vi.fn(),
      profile: null,
      reset: vi.fn(),
      resetForUser: vi.fn(),
      status: "idle",
    });
    cloudHistoryStore.setState({
      clearForUser: vi.fn().mockResolvedValue(undefined),
      errorMessage: null,
      loadForUser: vi.fn().mockResolvedValue(undefined),
      loadStatus: "idle",
      resetUserCache: vi.fn(),
      syncMatchForUser: vi.fn().mockResolvedValue(undefined),
      syncPendingForUser: vi.fn().mockResolvedValue(undefined),
      syncStatus: "idle",
      users: {},
    });
    cloudPromotionStore.setState({
      errorMessage: null,
      promote: vi.fn(),
      reset: vi.fn(),
      result: null,
      status: "idle",
    });
  });

  it("opens the public tab by deep link and supports Home, End and arrow navigation", () => {
    renderProfileRoute("/profile?tab=public");
    const gamesTab = screen.getByRole("tab", { name: "My games" });
    const savedTab = screen.getByRole("tab", { name: "Saved replays" });
    const publicTab = screen.getByRole("tab", { name: "Public profile" });
    expect(publicTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("heading", { name: "Public profile" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Manage public profile" })).not.toBeInTheDocument();

    fireEvent.keyDown(publicTab, { key: "Home" });
    expect(gamesTab).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(gamesTab, { key: "ArrowRight" });
    expect(savedTab).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(savedTab, { key: "End" });
    expect(publicTab).toHaveAttribute("aria-selected", "true");
  });

  it("blocks statistics publication until the current account cache matches its ready profile", async () => {
    const nextUser = { ...cloudUser, uid: "uid-2" };
    const nextMatch = localSavedMatch("uid-2-match", "local-uid-2");
    cloudAuthStore.setState({ status: "signed_in", isConfigured: true, user: nextUser });
    cloudProfileStore.setState({
      errorMessage: null,
      loadForUser: vi.fn(),
      profile: {
        ...cloudProfile,
        uid: nextUser.uid,
        matchHistory: { ...emptyCloudMatchHistory(), replayMatches: [nextMatch] },
      },
      reset: vi.fn(),
      resetForUser: vi.fn(),
      status: "ready",
    });
    cloudHistoryStore.setState({
      loadStatus: "ready",
      syncStatus: "idle",
      users: {
        [nextUser.uid]: { cachedMatches: [], loadedAt: "2026-10-21T00:00:00.000Z", pendingMatches: {}, sync: {} },
      },
    });
    cloudPromotionStore.setState({ status: "idle" });
    publicSharingMocks.loadPublicProfile.mockResolvedValue(publicRoot(nextUser.uid));
    publicSharingMocks.loadCatalogPage.mockImplementation(async (uid: string, pageId: number) => publicPage(
      uid,
      pageId as 0 | 1 | 2 | 3,
    ));
    publicSharingMocks.setPublicProfileStats.mockResolvedValue({
      ...publicRoot(nextUser.uid),
      revision: 4,
      sharedStats: { matches: 1, wins: 0, losses: 0, draws: 1, updatedAt: "2026-10-22T00:00:00.000Z" },
    });

    renderProfileRoute("/profile?tab=public");
    const statsToggle = await screen.findByRole("button", { name: "On" });
    expect(statsToggle).toBeDisabled();
    expect(publicSharingMocks.setPublicProfileStats).not.toHaveBeenCalled();

    await act(async () => {
      cloudHistoryStore.setState({
        users: {
          [nextUser.uid]: {
            cachedMatches: [nextMatch],
            loadedAt: "2026-10-22T00:00:00.000Z",
            pendingMatches: {},
            sync: {},
          },
        },
      });
    });
    await waitFor(() => expect(statsToggle).toBeEnabled());
    fireEvent.click(statsToggle);
    await waitFor(() => expect(publicSharingMocks.setPublicProfileStats).toHaveBeenCalledWith(
      nextUser.uid,
      { matches: 1, wins: 0, losses: 0, draws: 1 },
      3,
    ));
  });

  it("keeps game setup controls out of the profile page", () => {
    renderProfileRoute();

    expect(screen.getByRole("heading", { name: /^profile$/i })).toBeInTheDocument();
    expect(screen.queryByText(/default rule/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /freestyle/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /renju/i })).not.toBeInTheDocument();
  });

  it("keeps local profile usable when cloud auth is not configured", () => {
    renderProfileRoute();

    expect(screen.getByRole("heading", { name: "Profile" })).toBeInTheDocument();
    expect(screen.getByText("Local profile")).toBeInTheDocument();
    expect(screen.getByText("Cloud sync unavailable.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeDisabled();
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/settings");
    expect(screen.getByText("Games")).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue("Guest");
    expect(screen.getByText("No games yet")).toBeInTheDocument();
    expect(screen.getByText("Finish a game to replay it here.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Play a game" })).toHaveAttribute(
      "href",
      "/match/local",
    );
  });

  it("renders canonical local saved-match history", () => {
    localProfileStore.getState().ensureLocalProfile();
    localProfileStore.getState().recordFinishedMatch({
      mode: "bot",
      moves: [
        { col: 5, moveNumber: 1, player: 1, row: 7 },
        { col: 0, moveNumber: 2, player: 2, row: 0 },
        { col: 6, moveNumber: 3, player: 1, row: 7 },
        { col: 1, moveNumber: 4, player: 2, row: 0 },
        { col: 7, moveNumber: 5, player: 1, row: 7 },
        { col: 2, moveNumber: 6, player: 2, row: 0 },
        { col: 8, moveNumber: 7, player: 1, row: 7 },
        { col: 3, moveNumber: 8, player: 2, row: 0 },
        { col: 9, moveNumber: 9, player: 1, row: 7 },
      ],
      players: [
        { kind: "human", name: "Guest", stone: "black" },
        { kind: "bot", name: "Practice Bot", stone: "white" },
      ],
      status: "black_won",
      variant: "freestyle",
    });

    renderProfileRoute();

    expect(screen.getByText("Win")).toBeInTheDocument();
    expect(screen.getByText("vs Normal Bot")).toBeInTheDocument();
    expect(screen.getByText("Black")).toBeInTheDocument();
    expect(screen.getByText("Moves 9")).toBeInTheDocument();
  });

  it("confirms before clearing local profile data", async () => {
    const localProfile = localProfileStore.getState().ensureLocalProfile();
    localProfileStore.getState().renameDisplayName("ByeByeBryan");
    const match = localSavedMatch("match-1", localProfile.id);
    localProfileStore.setState({ matchHistory: localMatchHistoryWith([match]) });
    cacheReplayAnalysis(match);

    renderProfileRoute();

    expect(screen.getByLabelText("Name")).toHaveValue("ByeByeBryan");
    fireEvent.click(screen.getByRole("button", { name: "Reset profile" }));
    expect(
      screen.getByText("Reset this local profile? This clears its settings, games, guest replays and cached analysis in this browser."),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByLabelText("Name")).toHaveValue("ByeByeBryan");
    expect(readReplayAnalysisCache(match, replayAnalysisOptions)).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Reset profile" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));

    await waitFor(() => expect(screen.getByLabelText("Name")).toHaveValue("Guest"));
    expect(localProfileStore.getState().matchHistory.replayMatches).toEqual([]);
    expect(readReplayAnalysisCache(match, replayAnalysisOptions)).toBeNull();
  });

  it("keeps signed-out reset unavailable while Auth loads, then clears local data", async () => {
    const localProfile = localProfileStore.getState().ensureLocalProfile();
    localProfileStore.getState().renameDisplayName("Guest while Auth loads");
    const match = localSavedMatch("auth-loading-guest-match", localProfile.id);
    localProfileStore.setState({ matchHistory: localMatchHistoryWith([match]) });
    cacheReplayAnalysis(match);
    cloudAuthStore.setState({ isConfigured: true, status: "loading", user: null });

    renderProfileRoute();

    const resetProfile = screen.getByRole("button", { name: "Reset profile" });
    expect(resetProfile).toBeDisabled();
    fireEvent.click(resetProfile);
    expect(
      screen.queryByText(
        "Reset this local profile? This clears its settings, games, guest replays and cached analysis in this browser.",
      ),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue("Guest while Auth loads");
    expect(sharingMocks.loadPrivateLibrary).not.toHaveBeenCalled();
    expect(sharingMocks.savePrivateLibrary).not.toHaveBeenCalled();

    await act(async () => {
      cloudAuthStore.setState({ status: "signed_out", user: null });
    });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Reset profile" })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Reset profile" }));
    expect(
      screen.getByText(
        "Reset this local profile? This clears its settings, games, guest replays and cached analysis in this browser.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue("Guest while Auth loads");
    expect(sharingMocks.loadPrivateLibrary).not.toHaveBeenCalled();
    expect(sharingMocks.savePrivateLibrary).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    await waitFor(() => expect(screen.getByLabelText("Name")).toHaveValue("Guest"));
    expect(localProfileStore.getState().matchHistory.replayMatches).toEqual([]);
    expect(readReplayAnalysisCache(match, replayAnalysisOptions)).toBeNull();
    expect(sharingMocks.loadPrivateLibrary).not.toHaveBeenCalled();
    expect(sharingMocks.savePrivateLibrary).not.toHaveBeenCalled();
    expect(sharingMocks.clearSharingData).not.toHaveBeenCalled();
  });

  it("keeps signed-in reset blocked through Auth/profile loading and clears confirmation on UID change", async () => {
    const resetForUser = vi.fn().mockResolvedValue(undefined);
    const loadForUser = vi.fn();
    const deleteForUser = vi.fn();
    const clearForUser = vi.fn().mockResolvedValue(undefined);
    cloudAuthStore.setState({ isConfigured: true, status: "loading", user: null });
    cloudProfileStore.setState({
      deleteForUser,
      loadForUser,
      profile: null,
      resetForUser,
      status: "loading",
    });
    cloudHistoryStore.setState({ clearForUser });

    renderProfileRoute();

    const resetProfile = screen.getByRole("button", { name: "Reset profile" });
    expect(resetProfile).toBeDisabled();
    fireEvent.click(resetProfile);
    expect(
      screen.queryByText(
        /Reset private settings, games and saved replays here and in your account/,
      ),
    ).not.toBeInTheDocument();

    await act(async () => {
      cloudAuthStore.setState({ status: "signed_in", user: cloudUser });
    });
    expect(screen.getByRole("button", { name: "Reset private data" })).toBeDisabled();

    await act(async () => {
      cloudProfileStore.setState({ profile: cloudProfile, status: "ready" });
    });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Reset private data" })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Reset private data" }));
    expect(
      screen.getByText(
        "Reset private settings, games and saved replays here and in your account? This clears cached analysis. Guest replays, your public profile, statistics and listings stay as they are.",
      ),
    ).toBeInTheDocument();
    expect(sharingMocks.loadPrivateLibrary).not.toHaveBeenCalled();
    expect(sharingMocks.savePrivateLibrary).not.toHaveBeenCalled();
    expect(resetForUser).not.toHaveBeenCalled();
    expect(clearForUser).not.toHaveBeenCalled();

    const nextUser = { ...cloudUser, uid: "uid-auth-loading-next" };
    await act(async () => {
      cloudAuthStore.setState({ status: "signed_in", user: nextUser });
      cloudProfileStore.setState({
        profile: { ...cloudProfile, uid: nextUser.uid },
        status: "ready",
      });
    });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Reset private data" })).toBeVisible(),
    );
    expect(
      screen.queryByText(
        /Reset private settings, games and saved replays here and in your account/,
      ),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reset" })).not.toBeInTheDocument();
    expect(sharingMocks.loadPrivateLibrary).not.toHaveBeenCalled();
    expect(sharingMocks.savePrivateLibrary).not.toHaveBeenCalled();
    expect(resetForUser).not.toHaveBeenCalled();
    expect(deleteForUser).not.toHaveBeenCalled();
    expect(clearForUser).not.toHaveBeenCalled();
  });

  it("shows the linked cloud profile and allows sign-out", () => {
    const signOut = vi.fn().mockResolvedValue(undefined);
    cloudAuthStore.setState({
      errorMessage: null,
      isConfigured: true,
      signInWithGoogle: vi.fn(),
      signOut,
      start: vi.fn(),
      status: "signed_in",
      stop: vi.fn(),
      user: cloudUser,
    });
    cloudProfileStore.setState({
      errorMessage: null,
      loadForUser: vi.fn(),
      profile: cloudProfile,
      reset: vi.fn(),
      resetForUser: vi.fn(),
      status: "ready",
    });

    renderProfileRoute();

    expect(screen.getByText("Cloud profile")).toBeInTheDocument();
    expect(screen.queryByText("uid-1")).not.toBeInTheDocument();
    expect(screen.getByText("Sync is on for settings and game history.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it("shows compact cloud history status when signed-in history has loaded", () => {
    cloudAuthStore.setState({
      errorMessage: null,
      isConfigured: true,
      signInWithGoogle: vi.fn(),
      signOut: vi.fn(),
      start: vi.fn(),
      status: "signed_in",
      stop: vi.fn(),
      user: cloudUser,
    });
    cloudProfileStore.setState({
      errorMessage: null,
      loadForUser: vi.fn(),
      profile: cloudProfile,
      reset: vi.fn(),
      resetForUser: vi.fn(),
      status: "ready",
    });
    cloudHistoryStore.setState({
      loadStatus: "ready",
      users: {
        [cloudUser.uid]: {
          cachedMatches: [],
          loadedAt: "2026-04-28T01:01:00.000Z",
          pendingMatches: {},
          sync: {},
        },
      },
    });

    renderProfileRoute();

    expect(screen.getByText("Games synced")).toBeInTheDocument();
    expect(screen.queryByText("Finished matches are saved here.")).not.toBeInTheDocument();
  });

  it("withholds totals until the games in a ready profile also appear in the device cache", async () => {
    const match = localSavedMatch("missing-game", "local-1");
    cloudAuthStore.setState({ isConfigured: true, status: "signed_in", user: cloudUser });
    cloudProfileStore.setState({
      profile: { ...cloudProfile, matchHistory: { ...emptyCloudMatchHistory(), replayMatches: [match] } },
      status: "ready",
    });
    const cache = { cachedMatches: [], loadedAt: "2026-04-28T01:01:00.000Z", pendingMatches: {}, sync: {} };
    cloudHistoryStore.setState({ loadStatus: "ready", syncStatus: "idle", users: { [cloudUser.uid]: cache } });

    renderProfileRoute();
    expect(screen.getByText("Games may be out of date")).toBeInTheDocument();
    expect(screen.queryByText("Games synced")).not.toBeInTheDocument();
    expect(screen.queryByText("No games yet")).not.toBeInTheDocument();
    expect(screen.queryByText("Games")).not.toBeInTheDocument();

    await act(async () => {
      cloudHistoryStore.setState({ users: { [cloudUser.uid]: { ...cache, cachedMatches: [match] } } });
    });
    expect(screen.getByText("Games synced")).toBeInTheDocument();
    expect(screen.getByText("Games")).toBeInTheDocument();
    await act(async () => { cloudHistoryStore.setState({ loadStatus: "loading" }); });
    expect(screen.getByText("Showing games on this device while we check your account.")).toBeInTheDocument();
    expect(screen.queryByText("Games")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Inspect game / })).toBeVisible();
    await act(async () => {
      cloudHistoryStore.setState({ loadStatus: "ready" });
      cloudProfileStore.setState({ status: "error" });
    });
    expect(screen.getByText("We couldn’t check your account. Showing games on this device.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Inspect game / })).toBeVisible();
  });

  it("keeps queued and failed sync visible when a new game displaces the oldest cached replay", async () => {
    const replayMatches = Array.from({ length: CLOUD_REPLAY_MATCHES_LIMIT }, (_, index) =>
      localSavedMatch(`game-${index}`, "local-1", index));
    const pending = localSavedMatch("new-game", "local-1", replayMatches.length);
    const profile = { ...cloudProfile, matchHistory: { ...emptyCloudMatchHistory(), replayMatches } };
    cloudAuthStore.setState({ isConfigured: true, status: "signed_in", user: cloudUser });
    cloudProfileStore.setState({ profile, status: "ready" });
    cloudHistoryStore.setState({ users: { [cloudUser.uid]: {
      cachedMatches: [], loadedAt: null, pendingMatches: { [pending.id]: pending }, sync: {},
    } } });
    cloudHistoryStore.getState().loadFromProfile(cloudUser, profile);
    renderProfileRoute();

    expect(screen.getByText("Waiting to sync")).toBeVisible();
    expect(screen.getByText("Totals are unavailable until your games sync.")).toBeVisible();
    expect(screen.queryByText(/Reload the page to check again/)).not.toBeInTheDocument();
    expect(screen.queryByText("Games")).not.toBeInTheDocument();
    await act(async () => { cloudHistoryStore.setState({ syncStatus: "syncing" }); });
    expect(screen.getByText("Syncing games…")).toBeVisible();
    await act(async () => { cloudHistoryStore.setState({ syncStatus: "error" }); });
    expect(screen.getByText("Game sync failed")).toBeVisible();
    expect(screen.queryByText("Games")).not.toBeInTheDocument();
  });

  it("identifies a failed sync when pending cloud history sync has failed", () => {
    const localProfile = localProfileStore.getState().ensureLocalProfile();
    const localMatch = createLocalSavedMatch({
      id: "match-1",
      localProfileId: localProfile.id,
      moves: [{ col: 7, moveNumber: 1, player: 1, row: 7 }],
      players: [
        { kind: "human", name: "Guest", stone: "black" },
        { kind: "bot", name: "Practice Bot", stone: "white" },
      ],
      savedAt: "2026-04-28T01:00:00.000Z",
      status: "draw",
      ruleset: "freestyle",
    });

    cloudAuthStore.setState({
      errorMessage: null,
      isConfigured: true,
      signInWithGoogle: vi.fn(),
      signOut: vi.fn(),
      start: vi.fn(),
      status: "signed_in",
      stop: vi.fn(),
      user: cloudUser,
    });
    cloudProfileStore.setState({
      errorMessage: null,
      loadForUser: vi.fn(),
      profile: cloudProfile,
      reset: vi.fn(),
      resetForUser: vi.fn(),
      status: "ready",
    });
    cloudHistoryStore.setState({
      loadStatus: "ready",
      users: {
        [cloudUser.uid]: {
          cachedMatches: [],
          loadedAt: "2026-04-28T01:01:00.000Z",
          pendingMatches: { [localMatch.id]: localMatch },
          sync: {
            [localMatch.id]: {
              errorMessage: "network failed",
              matchId: localMatch.id,
              status: "error",
              updatedAt: "2026-04-28T01:02:00.000Z",
            },
          },
        },
      },
    });

    renderProfileRoute();

    expect(screen.getByText("Game sync failed")).toBeInTheDocument();
  });

  it("shows queued when cloud history has pending matches", () => {
    const localProfile = localProfileStore.getState().ensureLocalProfile();
    const localMatch = localSavedMatch("match-1", localProfile.id);

    cloudAuthStore.setState({
      errorMessage: null,
      isConfigured: true,
      signInWithGoogle: vi.fn(),
      signOut: vi.fn(),
      start: vi.fn(),
      status: "signed_in",
      stop: vi.fn(),
      user: cloudUser,
    });
    cloudProfileStore.setState({
      errorMessage: null,
      loadForUser: vi.fn(),
      profile: cloudProfile,
      reset: vi.fn(),
      resetForUser: vi.fn(),
      status: "ready",
    });
    cloudHistoryStore.setState({
      loadStatus: "ready",
      users: {
        [cloudUser.uid]: {
          cachedMatches: [],
          loadedAt: "2026-04-28T01:01:00.000Z",
          pendingMatches: { [localMatch.id]: localMatch },
          sync: {},
        },
      },
    });

    renderProfileRoute();

    expect(screen.getByText("Waiting to sync")).toBeInTheDocument();
  });

  it("does not claim a successful sync for a non-history sync error with no pending matches", () => {
    cloudAuthStore.setState({
      errorMessage: null,
      isConfigured: true,
      signInWithGoogle: vi.fn(),
      signOut: vi.fn(),
      start: vi.fn(),
      status: "signed_in",
      stop: vi.fn(),
      user: cloudUser,
    });
    cloudProfileStore.setState({
      errorMessage: null,
      loadForUser: vi.fn(),
      profile: cloudProfile,
      reset: vi.fn(),
      resetForUser: vi.fn(),
      status: "ready",
    });
    cloudHistoryStore.setState({
      errorMessage: "permission denied",
      loadStatus: "ready",
      syncStatus: "error",
      users: {
        [cloudUser.uid]: {
          cachedMatches: [],
          loadedAt: "2026-04-28T01:01:00.000Z",
          pendingMatches: {},
          sync: {},
        },
      },
    });

    renderProfileRoute();

    expect(screen.getByText("Games loaded")).toBeInTheDocument();
    expect(screen.queryByText("Game sync failed")).not.toBeInTheDocument();
  });

  it("shows cloud history loading and unavailable badge states", () => {
    cloudAuthStore.setState({
      errorMessage: null,
      isConfigured: true,
      signInWithGoogle: vi.fn(),
      signOut: vi.fn(),
      start: vi.fn(),
      status: "signed_in",
      stop: vi.fn(),
      user: cloudUser,
    });
    cloudProfileStore.setState({
      errorMessage: null,
      loadForUser: vi.fn(),
      profile: cloudProfile,
      reset: vi.fn(),
      resetForUser: vi.fn(),
      status: "ready",
    });
    cloudHistoryStore.setState({
      loadStatus: "loading",
    });

    renderProfileRoute();

    expect(screen.getByText("Loading your games…")).toBeInTheDocument();
    expect(screen.queryByText("No games yet")).not.toBeInTheDocument();
    expect(screen.queryByText("Games")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Play a game" })).not.toBeInTheDocument();

    cleanup();
    cloudHistoryStore.setState({
      errorMessage: "network failed",
      loadStatus: "error",
      users: {},
    });

    renderProfileRoute();

    expect(screen.getByText("Load failed")).toBeInTheDocument();
    expect(screen.getByText(/We couldn’t load your account games/)).toBeInTheDocument();
    expect(screen.queryByText("No games yet")).not.toBeInTheDocument();
    expect(screen.queryByText("Games")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Play a game" })).not.toBeInTheDocument();
  });

  it("retries cloud history load and pending sync when the browser comes online", async () => {
    const loadForUser = vi.fn().mockResolvedValue(undefined);
    const syncPendingForUser = vi.fn().mockResolvedValue(undefined);
    cloudAuthStore.setState({
      errorMessage: null,
      isConfigured: true,
      signInWithGoogle: vi.fn(),
      signOut: vi.fn(),
      start: vi.fn(),
      status: "signed_in",
      stop: vi.fn(),
      user: cloudUser,
    });
    cloudProfileStore.setState({
      errorMessage: null,
      loadForUser: vi.fn(),
      profile: cloudProfile,
      reset: vi.fn(),
      resetForUser: vi.fn(),
      status: "ready",
    });
    cloudHistoryStore.setState({
      loadForUser,
      syncPendingForUser,
    });

    renderProfileRoute();

    await waitFor(() => {
      expect(loadForUser).toHaveBeenCalled();
    });
    const initialLoadCount = loadForUser.mock.calls.length;

    window.dispatchEvent(new Event("online"));

    await waitFor(() => {
      expect(loadForUser.mock.calls.length).toBeGreaterThan(initialLoadCount);
    });
    expect(syncPendingForUser).toHaveBeenCalled();
  });

  it("uses signed-in loading copy while the cloud profile is loading", () => {
    cloudAuthStore.setState({
      errorMessage: null,
      isConfigured: true,
      signInWithGoogle: vi.fn(),
      signOut: vi.fn(),
      start: vi.fn(),
      status: "signed_in",
      stop: vi.fn(),
      user: cloudUser,
    });
    cloudProfileStore.setState({
      errorMessage: null,
      loadForUser: vi.fn(),
      profile: null,
      reset: vi.fn(),
      resetForUser: vi.fn(),
      status: "loading",
    });

    renderProfileRoute();

    expect(screen.getByText("Cloud profile")).toBeInTheDocument();
    expect(screen.getByText("Loading your profile…")).toBeInTheDocument();
    expect(screen.queryByText("Sign in with Google to sync settings and game history."))
      .not
      .toBeInTheDocument();
  });

  it("shows merged cloud and local history without duplicate direct cloud saves", () => {
    const localProfile = localProfileStore.getState().ensureLocalProfile();
    const localMatch = createLocalSavedMatch({
      id: "match-1",
      localProfileId: localProfile.id,
      moves: [
        { col: 5, moveNumber: 1, player: 1, row: 7 },
        { col: 0, moveNumber: 2, player: 2, row: 0 },
        { col: 6, moveNumber: 3, player: 1, row: 7 },
        { col: 1, moveNumber: 4, player: 2, row: 0 },
        { col: 7, moveNumber: 5, player: 1, row: 7 },
      ],
      players: [
        { kind: "human", name: "Guest", stone: "black" },
        { kind: "bot", name: "Practice Bot", stone: "white" },
      ],
      savedAt: "2026-04-28T01:00:00.000Z",
      status: "black_won",
      ruleset: "freestyle",
    });
    const cloudMatch = createCloudSavedMatch(cloudUser, localMatch);

    localProfileStore.setState({ matchHistory: localMatchHistoryWith([localMatch]) });
    cloudAuthStore.setState({
      errorMessage: null,
      isConfigured: true,
      signInWithGoogle: vi.fn(),
      signOut: vi.fn(),
      start: vi.fn(),
      status: "signed_in",
      stop: vi.fn(),
      user: cloudUser,
    });
    cloudProfileStore.setState({
      errorMessage: null,
      loadForUser: vi.fn(),
      profile: cloudProfile,
      reset: vi.fn(),
      resetForUser: vi.fn(),
      status: "ready",
    });
    cloudHistoryStore.setState({
      users: {
        [cloudUser.uid]: {
          cachedMatches: [cloudMatch],
          loadedAt: "2026-04-28T01:01:00.000Z",
          pendingMatches: {},
          sync: {},
        },
      },
    });

    renderProfileRoute();

    expect(screen.getByText("Win")).toBeInTheDocument();
    expect(screen.getByText("Moves 5")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Inspect game/ })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: /^Publish game vs Normal Bot, played .+ at .+$/ }))
      .toHaveLength(1);
  });

  it("reveals replay history in batches", () => {
    const localProfile = localProfileStore.getState().ensureLocalProfile();
    const matches = Array.from({ length: 20 }, (_, index) =>
      localSavedMatch(`match-${index}`, localProfile.id, index)
    );

    localProfileStore.setState({ matchHistory: localMatchHistoryWith(matches) });

    renderProfileRoute();

    expect(screen.getAllByRole("button", { name: /^Inspect game/ })).toHaveLength(16);
    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(screen.getAllByRole("button", { name: /^Inspect game/ })).toHaveLength(20);
    expect(screen.queryByRole("button", { name: "Show more" })).not.toBeInTheDocument();
  });

  it("resets cloud profile scope and local cache when signed in", async () => {
    const resetForUser = vi.fn().mockResolvedValue(undefined);
    const clearForUser = vi.fn().mockResolvedValue(undefined);
    const resetUserCache = vi.fn();
    const localProfile = localProfileStore.getState().ensureLocalProfile();
    const localMatch = createLocalSavedMatch({
      id: "match-1",
      localProfileId: localProfile.id,
      moves: [{ col: 7, moveNumber: 1, player: 1, row: 7 }],
      players: [
        { kind: "human", name: "Guest", stone: "black" },
        { kind: "bot", name: "Practice Bot", stone: "white" },
      ],
      savedAt: "2026-04-28T01:00:00.000Z",
      status: "draw",
      ruleset: "freestyle",
    });

    localProfileStore.setState({ matchHistory: localMatchHistoryWith([localMatch]) });
    cloudAuthStore.setState({
      errorMessage: null,
      isConfigured: true,
      signInWithGoogle: vi.fn(),
      signOut: vi.fn(),
      start: vi.fn(),
      status: "signed_in",
      stop: vi.fn(),
      user: cloudUser,
    });
    cloudProfileStore.setState({
      errorMessage: null,
      loadForUser: vi.fn(),
      profile: cloudProfile,
      reset: vi.fn(),
      resetForUser,
      status: "ready",
    });
    cloudHistoryStore.setState({
      clearForUser,
      resetUserCache,
    });

    renderProfileRoute();

    fireEvent.click(screen.getByRole("button", { name: "Reset private data" }));
    expect(
      screen.getByText(
        "Reset private settings, games and saved replays here and in your account? This clears cached analysis. Guest replays, your public profile, statistics and listings stay as they are.",
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));

    await waitFor(() => {
      expect(resetForUser).toHaveBeenCalledWith(cloudUser, defaultSettings);
    });
    expect(clearForUser).toHaveBeenCalledWith(cloudUser);
    expect(resetUserCache).toHaveBeenCalledWith("uid-1");
    expect(localProfileStore.getState().matchHistory.replayMatches).toEqual([]);
  });

  it("clears the account replay library on reset without changing public sharing", async () => {
    localProfileStore.getState().ensureLocalProfile();
    const localCopy = {
      fingerprint: "A".repeat(43),
      payload: "AQ",
      kind: "saved" as const,
      saved_at: "2026-04-28T01:00:00.000Z",
      metadata: { title: "", note: "", opening_ply: null },
    };
    replayLibraryStore.setState({
      owners: { "user:uid-1": { baseRevision: "unknown", dirty: true, durable: true,
        entries: [localCopy], error: null, restoreReview: false } },
    });
    sharingMocks.loadPrivateLibrary.mockResolvedValue({
      uid: "uid-1",
      revision: 6,
      entries: [localCopy],
      updatedAt: "2026-04-28T01:00:00.000Z",
    });
    sharingMocks.savePrivateLibrary.mockResolvedValue({
      uid: "uid-1",
      revision: 7,
      entries: [],
      updatedAt: "2026-04-28T01:01:00.000Z",
    });
    const resetForUser = vi.fn().mockResolvedValue(undefined);
    cloudAuthStore.setState({
      errorMessage: null,
      isConfigured: true,
      signInWithGoogle: vi.fn(),
      signOut: vi.fn(),
      start: vi.fn(),
      status: "signed_in",
      stop: vi.fn(),
      user: cloudUser,
    });
    cloudProfileStore.setState({
      errorMessage: null,
      loadForUser: vi.fn(),
      profile: cloudProfile,
      reset: vi.fn(),
      resetForUser,
      status: "ready",
    });

    renderProfileRoute();
    fireEvent.click(screen.getByRole("button", { name: "Reset private data" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));

    await waitFor(() => expect(resetForUser).toHaveBeenCalledOnce());
    expect(sharingMocks.loadPrivateLibrary).toHaveBeenCalledWith("uid-1");
    expect(sharingMocks.savePrivateLibrary).toHaveBeenCalledWith("uid-1", [], 6);
    expect(sharingMocks.clearSharingData).not.toHaveBeenCalled();
    expect(replayLibraryStore.getState().owners["user:uid-1"]?.entries).toEqual([]);
    expect(replayLibrarySync.store.getState().users["uid-1"]).toMatchObject({
      loaded: true,
      revision: 7,
      status: "synced",
      hasIncoming: false,
    });
  });

  it("preflights an unreadable device replay cache before clearing the private cloud library", async () => {
    const localProfile = localProfileStore.getState().ensureLocalProfile();
    localProfileStore.getState().renameDisplayName("Keep this profile");
    const localMatch = localSavedMatch("preflight-match", localProfile.id);
    localProfileStore.setState({ matchHistory: localMatchHistoryWith([localMatch]) });
    const cacheBytes = "unreadable local fixture";
    localStorage.setItem("gomoku2d.replay-library.v2", cacheBytes);
    replayLibraryStore.setState({
      readOnly: true,
      storageError: "Replay library cache is not valid JSON.",
    });
    const resetForUser = vi.fn();
    const clearForUser = vi.fn();
    cloudAuthStore.setState({ status: "signed_in", isConfigured: true, user: cloudUser });
    cloudProfileStore.setState({ profile: cloudProfile, resetForUser, status: "ready" });
    cloudHistoryStore.setState({ clearForUser });

    renderProfileRoute();
    fireEvent.click(screen.getByRole("button", { name: "Reset private data" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Check Saved replays before retrying the reset.");
    expect(alert).not.toHaveTextContent("JSON");
    expect(screen.getByRole("button", { name: "Reset" })).toBeInTheDocument();
    expect(sharingMocks.loadPrivateLibrary).toHaveBeenCalledWith("uid-1");
    expect(sharingMocks.savePrivateLibrary).not.toHaveBeenCalled();
    expect(resetForUser).not.toHaveBeenCalled();
    expect(clearForUser).not.toHaveBeenCalled();
    expect(localStorage.getItem("gomoku2d.replay-library.v2")).toBe(cacheBytes);
    expect(localProfileStore.getState().profile?.displayName).toBe("Keep this profile");
    expect(localProfileStore.getState().matchHistory.replayMatches).toEqual([localMatch]);
  });

  it("keeps reset retryable when the local library update fails after the cloud clear", async () => {
    const localProfile = localProfileStore.getState().ensureLocalProfile();
    localProfileStore.getState().renameDisplayName("Keep history until retry");
    const localMatch = localSavedMatch("partial-reset-match", localProfile.id);
    localProfileStore.setState({ matchHistory: localMatchHistoryWith([localMatch]) });
    sharingMocks.loadPrivateLibrary
      .mockResolvedValueOnce({ uid: "uid-1", revision: 6, entries: [], updatedAt: "2026-04-28T01:00:00.000Z" })
      .mockResolvedValueOnce({ uid: "uid-1", revision: 7, entries: [], updatedAt: "2026-04-28T01:01:00.000Z" });
    const resetForUser = vi.fn().mockResolvedValue(undefined);
    const clearForUser = vi.fn().mockResolvedValue(undefined);
    cloudAuthStore.setState({ status: "signed_in", isConfigured: true, user: cloudUser });
    cloudProfileStore.setState({ profile: cloudProfile, resetForUser, status: "ready" });
    cloudHistoryStore.setState({ clearForUser });

    const replaceEntries = replayLibraryStore.getState().replaceEntries;
    let failFirstLocalCommit = true;
    const replaceEntriesWithOneFailure = vi.fn(async (...args: Parameters<typeof replaceEntries>) => {
      if (!args[3]?.preflightOnly && failFirstLocalCommit) {
        failFirstLocalCommit = false;
        throw new Error("Device replay cache write failed.");
      }
      await replaceEntries(...args);
    });
    replayLibraryStore.setState({ replaceEntries: replaceEntriesWithOneFailure });

    renderProfileRoute();
    fireEvent.click(screen.getByRole("button", { name: "Reset private data" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Device replay cache write failed.");
    expect(sharingMocks.savePrivateLibrary).toHaveBeenCalledTimes(1);
    expect(resetForUser).not.toHaveBeenCalled();
    expect(clearForUser).not.toHaveBeenCalled();
    expect(localProfileStore.getState().profile?.displayName).toBe("Keep history until retry");
    expect(localProfileStore.getState().matchHistory.replayMatches).toEqual([localMatch]);

    fireEvent.click(screen.getByRole("button", { name: "Reset" }));

    await waitFor(() => expect(resetForUser).toHaveBeenCalledWith(cloudUser, defaultSettings));
    expect(sharingMocks.loadPrivateLibrary).toHaveBeenCalledTimes(2);
    expect(sharingMocks.savePrivateLibrary).toHaveBeenCalledTimes(2);
    expect(sharingMocks.savePrivateLibrary).toHaveBeenNthCalledWith(1, "uid-1", [], 6);
    expect(sharingMocks.savePrivateLibrary).toHaveBeenNthCalledWith(2, "uid-1", [], 7);
    expect(clearForUser).toHaveBeenCalledWith(cloudUser);
    expect(localProfileStore.getState().matchHistory.replayMatches).toEqual([]);
    expect(localProfileStore.getState().profile?.id).not.toBe(localProfile.id);
    expect(replayLibrarySync.store.getState().users["uid-1"]).toMatchObject({ revision: 8, status: "synced" });
  });

  it("deletes the online profile and signs out without clearing local history", async () => {
    const deleteForUser = vi.fn().mockResolvedValue(undefined);
    const clearForUser = vi.fn().mockResolvedValue(undefined);
    const resetUserCache = vi.fn();
    const signOut = vi.fn().mockResolvedValue(undefined);
    const localProfile = localProfileStore.getState().ensureLocalProfile();
    const localMatch = localSavedMatch("match-1", localProfile.id);
    const accountCopy = {
      fingerprint: "B".repeat(43),
      payload: "AQ",
      kind: "saved" as const,
      saved_at: "2026-04-28T01:00:00.000Z",
      metadata: { title: "", note: "", opening_ply: null },
    };

    localProfileStore.setState({ matchHistory: localMatchHistoryWith([localMatch]) });
    replayLibraryStore.setState({
      owners: { "user:uid-1": { baseRevision: 6, dirty: false, durable: true,
        entries: [accountCopy], error: null, restoreReview: false } },
    });
    cloudAuthStore.setState({
      errorMessage: null,
      isConfigured: true,
      signInWithGoogle: vi.fn(),
      signOut,
      start: vi.fn(),
      status: "signed_in",
      stop: vi.fn(),
      user: cloudUser,
    });
    cloudProfileStore.setState({
      deleteForUser,
      errorMessage: null,
      loadForUser: vi.fn(),
      profile: cloudProfile,
      reset: vi.fn(),
      resetForUser: vi.fn(),
      status: "ready",
    });
    cloudHistoryStore.setState({
      clearForUser,
      resetUserCache,
    });

    renderProfileRoute();

    expect(screen.queryByRole("button", { name: "Delete cloud data…" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reset private data" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete cloud data…" }));
    expect(screen.getByText("Delete your cloud data and sign out?")).toBeInTheDocument();
    expect(screen.getByText(/cloud profile, games, saved replays, public name, statistics and listings/)).toBeInTheDocument();
    expect(screen.getByText(/clears downloaded account history and pending history updates/)).toBeInTheDocument();
    expect(screen.getByText(/Locally saved games and replay copies stay here/)).toBeInTheDocument();
    expect(screen.getByText(/Copied replay links still work. Your Google account is unaffected/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(deleteForUser).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Reset private data" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete cloud data…" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete cloud data" }));

    await waitFor(() => {
      expect(deleteForUser).toHaveBeenCalledWith(cloudUser);
    });
    expect(sharingMocks.clearSharingData).toHaveBeenCalledWith("uid-1");
    expect(clearForUser).toHaveBeenCalledWith(cloudUser);
    expect(resetUserCache).toHaveBeenCalledWith("uid-1");
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(localProfileStore.getState().matchHistory.replayMatches).toEqual([localMatch]);
    expect(replayLibraryStore.getState().owners["user:uid-1"]).toMatchObject({
      dirty: false,
      restoreReview: true,
      entries: [accountCopy],
    });
    expect(replayLibrarySync.store.getState().users["uid-1"]).toMatchObject({
      status: "conflict",
      hasIncoming: true,
      incoming: { entries: [] },
    });
    expect(sharingMocks.clearSharingData.mock.invocationCallOrder[0]).toBeLessThan(
      clearForUser.mock.invocationCallOrder[0],
    );
    expect(clearForUser.mock.invocationCallOrder[0]).toBeLessThan(deleteForUser.mock.invocationCallOrder[0]);
    expect(deleteForUser.mock.invocationCallOrder[0]).toBeLessThan(signOut.mock.invocationCallOrder[0]);
  });

  it("keeps Delete Cloud retryable when sharing clear fails and skips profile deletion/sign-out", async () => {
    const deleteForUser = vi.fn().mockResolvedValue(undefined);
    const clearForUser = vi.fn().mockResolvedValue(undefined);
    const signOut = vi.fn().mockResolvedValue(undefined);
    sharingMocks.clearSharingData.mockRejectedValueOnce(new Error("Sharing cleanup failed."));
    cloudAuthStore.setState({
      errorMessage: null,
      isConfigured: true,
      signInWithGoogle: vi.fn(),
      signOut,
      start: vi.fn(),
      status: "signed_in",
      stop: vi.fn(),
      user: cloudUser,
    });
    cloudProfileStore.setState({
      deleteForUser,
      errorMessage: null,
      loadForUser: vi.fn(),
      profile: cloudProfile,
      reset: vi.fn(),
      resetForUser: vi.fn(),
      status: "ready",
    });
    cloudHistoryStore.setState({ clearForUser });

    renderProfileRoute();
    fireEvent.click(screen.getByRole("button", { name: "Reset private data" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete cloud data…" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete cloud data" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Sharing cleanup failed.");
    expect(screen.getByRole("button", { name: "Delete cloud data" })).toBeInTheDocument();
    expect(clearForUser).not.toHaveBeenCalled();
    expect(deleteForUser).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Delete cloud data" }));
    await waitFor(() => expect(deleteForUser).toHaveBeenCalledWith(cloudUser));
    expect(sharingMocks.clearSharingData).toHaveBeenCalledTimes(2);
    expect(clearForUser).toHaveBeenCalledWith(cloudUser);
    expect(signOut).toHaveBeenCalledOnce();
  });

  it("keeps signed-in reset confirmation open and local history intact when cloud clear fails", async () => {
    const resetForUser = vi.fn().mockResolvedValue(undefined);
    const clearForUser = vi.fn().mockRejectedValue(new Error("permission denied"));
    const resetUserCache = vi.fn();
    const localProfile = localProfileStore.getState().ensureLocalProfile();
    const localMatch = createLocalSavedMatch({
      id: "match-1",
      localProfileId: localProfile.id,
      moves: [{ col: 7, moveNumber: 1, player: 1, row: 7 }],
      players: [
        { kind: "human", name: "Guest", stone: "black" },
        { kind: "bot", name: "Practice Bot", stone: "white" },
      ],
      savedAt: "2026-04-28T01:00:00.000Z",
      status: "draw",
      ruleset: "freestyle",
    });

    localProfileStore.setState({ matchHistory: localMatchHistoryWith([localMatch]) });
    cloudAuthStore.setState({
      errorMessage: null,
      isConfigured: true,
      signInWithGoogle: vi.fn(),
      signOut: vi.fn(),
      start: vi.fn(),
      status: "signed_in",
      stop: vi.fn(),
      user: cloudUser,
    });
    cloudProfileStore.setState({
      errorMessage: null,
      loadForUser: vi.fn(),
      profile: cloudProfile,
      reset: vi.fn(),
      resetForUser,
      status: "ready",
    });
    cloudHistoryStore.setState({
      clearForUser,
      resetUserCache,
    });

    renderProfileRoute();

    fireEvent.click(screen.getByRole("button", { name: "Reset private data" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));

    await waitFor(() => {
      expect(clearForUser).toHaveBeenCalledWith(cloudUser);
    });
    expect(screen.getByRole("button", { name: "Reset" })).toBeInTheDocument();
    expect(resetUserCache).not.toHaveBeenCalled();
    expect(localProfileStore.getState().matchHistory.replayMatches).toEqual([localMatch]);
  });

  it("starts background local profile promotion after cloud profile loads", async () => {
    const promote = vi.fn().mockResolvedValue(undefined);
    const localProfile = localProfileStore.getState().ensureLocalProfile();
    localProfileStore.getState().renameDisplayName("ByeByeBryan");
    const matchHistory = localProfileStore.getState().matchHistory;
    cloudAuthStore.setState({
      errorMessage: null,
      isConfigured: true,
      signInWithGoogle: vi.fn(),
      signOut: vi.fn(),
      start: vi.fn(),
      status: "signed_in",
      stop: vi.fn(),
      user: cloudUser,
    });
    cloudProfileStore.setState({
      errorMessage: null,
      loadForUser: vi.fn(),
      profile: cloudProfile,
      reset: vi.fn(),
      resetForUser: vi.fn(),
      status: "ready",
    });
    cloudPromotionStore.setState({
      errorMessage: null,
      promote,
      reset: vi.fn(),
      result: null,
      status: "idle",
    });

    renderProfileRoute();

    await waitFor(() => {
      expect(promote).toHaveBeenCalledWith({
        sourceProfile: cloudProfile,
        cloudDisplayName: cloudProfile.displayName,
        cloudMatchHistory: cloudProfile.matchHistory,
        cloudSettings: cloudProfile.settings,
        localMatchHistory: matchHistory,
        localProfile: expect.objectContaining({
          displayName: "ByeByeBryan",
          id: localProfile.id,
        }),
        resetAt: null,
        settings: defaultSettings,
        user: cloudUser,
      });
    }, { timeout: 3_000 });
  });

  it("syncs when local profile fields change after cloud profile loads", async () => {
    const promote = vi.fn().mockResolvedValue(undefined);
    const localProfile = localProfileStore.getState().ensureLocalProfile();
    cloudAuthStore.setState({
      errorMessage: null,
      isConfigured: true,
      signInWithGoogle: vi.fn(),
      signOut: vi.fn(),
      start: vi.fn(),
      status: "signed_in",
      stop: vi.fn(),
      user: cloudUser,
    });
    cloudProfileStore.setState({
      errorMessage: null,
      loadForUser: vi.fn(),
      profile: cloudProfile,
      reset: vi.fn(),
      resetForUser: vi.fn(),
      status: "ready",
    });
    cloudPromotionStore.setState({
      errorMessage: null,
      promote,
      reset: vi.fn(),
      result: null,
      status: "idle",
    });

    renderProfileRoute();

    await waitFor(() => {
      expect(screen.getByLabelText("Name")).toHaveValue("Bryan");
    });

    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Later Name" },
    });
    await waitFor(() => {
      expect(screen.getByLabelText("Name")).toHaveValue("Later Name");
    });
    localProfileStore.getState().updateSettings({
      gameConfig: {
        opening: "standard",
        ruleset: "renju",
      },
    });
    await Promise.resolve();

    await waitFor(() => {
      expect(promote).toHaveBeenCalledTimes(2);
    });
    expect(promote).toHaveBeenLastCalledWith(expect.objectContaining({
      localProfile: expect.objectContaining({
        displayName: "Later Name",
        id: localProfile.id,
      }),
      settings: expect.objectContaining({
        gameConfig: expect.objectContaining({
          ruleset: "renju",
        }),
      }),
    }));
  });

  it("restores the account setup before history promotion and retains later local edits", async () => {
    const local = localProfileStore.getState().ensureLocalProfile();
    localProfileStore.setState({ matchHistory: localMatchHistoryWith([localSavedMatch("pending-local", local.id)]) });
    const savedSettings = {
      ...defaultSettings,
      botConfig: { mode: "preset", preset: "hard", version: 1 } as const,
      gameConfig: { opening: "standard", ruleset: "renju" } as const,
    };
    const promote = vi.fn().mockResolvedValue(undefined);
    cloudAuthStore.setState({ status: "signed_in", isConfigured: true, user: cloudUser });
    cloudProfileStore.setState({ profile: { ...cloudProfile, settings: savedSettings }, status: "ready" });
    cloudPromotionStore.setState({ promote });
    renderProfileRoute();
    await waitFor(() => expect(promote).toHaveBeenCalled());
    expect(localProfileStore.getState().settings).toEqual(savedSettings);
    expect(promote).toHaveBeenLastCalledWith(expect.objectContaining({ settings: savedSettings }));
    await act(async () => {
      localProfileStore.getState().updateSettings({ gameConfig: { opening: "standard", ruleset: "freestyle" } });
      cloudProfileStore.setState({ profile: { ...cloudProfile, settings: savedSettings } });
    });
    await waitFor(() => expect(promote).toHaveBeenLastCalledWith(expect.objectContaining({
      settings: expect.objectContaining({ gameConfig: { opening: "standard", ruleset: "freestyle" } }),
    })));
    expect(localProfileStore.getState().settings.gameConfig.ruleset).toBe("freestyle");
  });

  it("adopts the cloud display name without promoting a default local name", async () => {
    const promote = vi.fn().mockResolvedValue(undefined);
    localProfileStore.getState().ensureLocalProfile();
    cloudAuthStore.setState({
      errorMessage: null,
      isConfigured: true,
      signInWithGoogle: vi.fn(),
      signOut: vi.fn(),
      start: vi.fn(),
      status: "signed_in",
      stop: vi.fn(),
      user: cloudUser,
    });
    cloudProfileStore.setState({
      errorMessage: null,
      loadForUser: vi.fn(),
      profile: cloudProfile,
      reset: vi.fn(),
      resetForUser: vi.fn(),
      status: "ready",
    });
    cloudPromotionStore.setState({
      errorMessage: null,
      promote,
      reset: vi.fn(),
      result: null,
      status: "idle",
    });

    renderProfileRoute();

    await waitFor(() => {
      expect(screen.getByLabelText("Name")).toHaveValue("Bryan");
    });
    expect(promote).not.toHaveBeenCalled();
  });
});
