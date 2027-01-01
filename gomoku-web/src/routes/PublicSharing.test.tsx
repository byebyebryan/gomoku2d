import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";

import { cloudAuthStore, type CloudAuthUser } from "../cloud/auth_store";
import { createLocalSavedMatch, movesFromMoveCells } from "../match/saved_match";
import { localProfileStore } from "../profile/local_profile_store";
import type { PublicCatalogEntry, PublicCatalogPageSnapshot, PublicProfileSnapshot } from "../cloud/sharing_public";
import { portableReplayFromSavedMatch } from "../replay/portable_replay";
import { encodePortableReplay } from "../replay/portable_replay_codec";
import { publishReplaySide } from "../replay/publish_replay_eligibility";

import { PublicPlayerRoute } from "./PublicPlayerRoute";
import { PublicProfileManager } from "./PublicProfileManager";
import { PublishReplayPanel } from "./PublishReplayPanel";

const sharing = vi.hoisted(() => ({
  loadCatalogPage: vi.fn(),
  loadPublicProfile: vi.fn(),
  saveCatalogPage: vi.fn(),
  setPublicProfile: vi.fn(),
  setPublicProfileStats: vi.fn(),
}));

vi.mock("../cloud/sharing_public", () => sharing);

const signedInUser: CloudAuthUser = {
  avatarUrl: null,
  displayName: "Provider name must not be published",
  email: "owner@example.com",
  providerIds: ["google.com"],
  uid: "owner_uid-1",
};

const initialAuthState = cloudAuthStore.getState();
const initialLocalState = localProfileStore.getState();

function publicProfile(overrides: Partial<PublicProfileSnapshot> = {}): PublicProfileSnapshot {
  return {
    uid: signedInUser.uid,
    displayName: "Public name",
    enabled: true,
    generation: 2,
    revision: 4,
    updatedAt: "2026-10-21T00:00:00.000Z",
    sharedStats: null,
    catalogPageCounts: [0, 0, 0, 0],
    ...overrides,
  };
}

function entry(index: number, payload = "YWJj"): PublicCatalogEntry {
  return {
    fingerprint: String(index).padStart(43, "x"),
    payload,
    title: `Public game ${index}`,
    view_ply: 9,
  };
}

function replayPayload(uid: string): string {
  const replay = portableReplayFromSavedMatch(winningMatch()).replay!;
  if (replay.black.kind !== "human") throw new Error("Fixture publisher must be human.");
  return encodePortableReplay({ ...replay, black: { ...replay.black, profileUid: uid } });
}

const ownerStats = { matches: 1, wins: 1, losses: 0, draws: 0 };
const publishedStatsAt = "2026-10-22T00:00:00.000Z";

function page(pageId: 0 | 1 | 2 | 3, entries: PublicCatalogEntry[] = [], overrides: Partial<PublicCatalogPageSnapshot> = {}): PublicCatalogPageSnapshot {
  return {
    uid: signedInUser.uid,
    pageId,
    generation: 2,
    revision: 1,
    entries,
    updatedAt: "2026-10-21T00:00:00.000Z",
    ...overrides,
  };
}

function setSignedIn(uid = signedInUser.uid): void {
  cloudAuthStore.setState({
    ...initialAuthState,
    isConfigured: true,
    status: "signed_in",
    user: { ...signedInUser, uid },
  });
}

function renderManager() {
  render(
    <MemoryRouter>
      <PublicProfileManager stats={ownerStats} statsReady statsBlocker="History is still loading." />
    </MemoryRouter>,
  );
}

function PublisherHarness() {
  const [open, setOpen] = useState(false);
  return <>
    {!open && <button type="button" onClick={() => setOpen(true)}>Publish replay</button>}
    <PublishReplayPanel match={winningMatch()} eligible moveIndex={8} open={open} onClose={() => setOpen(false)} />
  </>;
}

function SwitchProfileButton() {
  const navigate = useNavigate();
  return <button type="button" onClick={() => navigate("/player/?id=uid-2")}>Switch public player</button>;
}

function PublicPageHistoryControls() {
  const navigate = useNavigate();
  return <>
    <button onClick={() => navigate(-1)}>Browser back</button>
    <button onClick={() => navigate(1)}>Browser forward</button>
  </>;
}

function PublicReturnStateProbe() {
  return <output aria-label="Replay navigation state">{JSON.stringify(useLocation().state)}</output>;
}

function winningMatch() {
  const moves = movesFromMoveCells([110, 0, 111, 1, 112, 2, 113, 3, 114]);
  return createLocalSavedMatch({
    id: "private-match-id",
    localProfileId: "local-owner",
    moves,
    players: [
      { kind: "human", name: "Local label", stone: "black" },
      { kind: "bot", name: "Hard Bot", stone: "white" },
    ],
    ruleset: "freestyle",
    savedAt: "2026-10-21T00:00:00.000Z",
    status: "black_won",
  });
}

afterEach(() => {
  cleanup();
  cloudAuthStore.setState(initialAuthState);
  localProfileStore.setState(initialLocalState);
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

beforeEach(() => {
  setSignedIn();
  localProfileStore.setState({
    ...initialLocalState,
    profile: {
      avatarUrl: null,
      createdAt: "2026-10-20T00:00:00.000Z",
      displayName: "Local suggested name",
      id: "local-owner",
      kind: "local",
      updatedAt: "2026-10-20T00:00:00.000Z",
      username: null,
    },
  });
  sharing.loadPublicProfile.mockReset();
  sharing.loadCatalogPage.mockReset();
  sharing.saveCatalogPage.mockReset();
  sharing.setPublicProfile.mockReset();
  sharing.setPublicProfileStats.mockReset();
  sharing.loadCatalogPage.mockResolvedValue(null);
  sharing.loadPublicProfile.mockResolvedValue(null);
  sharing.saveCatalogPage.mockImplementation(async (
    uid: string,
    pageId: number,
    entries: PublicCatalogEntry[],
    expectedRootRevision: number,
    generation: number,
    pageRevision: number,
  ) => ({
    profile: publicProfile({ uid, revision: expectedRootRevision + 1, catalogPageCounts: [entries.length, 0, 0, 0] }),
    page: page(pageId as 0 | 1 | 2 | 3, entries, { uid, generation, revision: pageRevision + 1 }),
  }));
  sharing.setPublicProfile.mockImplementation(async (uid: string, displayName: string, enabled: boolean, revision: number | null) => publicProfile({
    uid,
    displayName: enabled ? displayName : "",
    enabled,
    generation: enabled ? 2 : 3,
    revision: (revision ?? 0) + 1,
  }));
  sharing.setPublicProfileStats.mockImplementation(async (uid: string, stats: typeof ownerStats | null, revision: number) => publicProfile({
    uid,
    revision: revision + 1,
    sharedStats: stats ? { ...stats, updatedAt: publishedStatsAt } : null,
  }));
});

describe("public profile routes and controls", () => {
  it("renders an opted-in snapshot and an explicit zero-rate state without empty page controls", async () => {
    sharing.loadPublicProfile.mockResolvedValue(publicProfile({
      uid: "uid-1",
      catalogPageCounts: [0, 0, 0, 0],
      sharedStats: { matches: 0, wins: 0, losses: 0, draws: 0, updatedAt: "2026-10-22T00:00:00.000Z" },
    }));
    render(
      <MemoryRouter initialEntries={["/player/?id=uid-1"]}>
        <Routes><Route path="/player/" element={<PublicPlayerRoute />} /></Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByRole("heading", { name: "Public name" })).toBeInTheDocument();
    expect(screen.getByText("Win rate").parentElement).toHaveTextContent("—");
    expect(screen.getByText(/Updated /)).toBeInTheDocument();
    expect(screen.getByText("No games have been published.")).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: "Public player details" })).toHaveTextContent("0 Published games");
    expect(screen.queryByText(/Page 1 of/)).not.toBeInTheDocument();
    expect(sharing.loadCatalogPage).not.toHaveBeenCalled();
  });

  it("fills sparse physical pages into eight-row public pages and reuses only the needed page", async () => {
    sharing.loadPublicProfile.mockResolvedValue(publicProfile({ uid: "uid-1", catalogPageCounts: [0, 3, 0, 8] }));
    sharing.loadCatalogPage.mockImplementation(async (uid: string, pageId: number) => page(
      pageId as 0 | 1 | 2 | 3,
      pageId === 1
        ? [entry(11), entry(12), entry(13)]
        : pageId === 3
          ? Array.from({ length: 8 }, (_, index) => entry(31 + index))
          : [],
      { uid, updatedAt: "2026-10-20T00:00:00.000Z" },
    ));
    render(
      <MemoryRouter initialEntries={["/player/?id=uid-1"]}>
        <Routes><Route path="/player/" element={<PublicPlayerRoute />} /></Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Page 1 of 2")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(8);
    expect(sharing.loadCatalogPage.mock.calls.map((call) => call[1])).toEqual([1, 3]);
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(await screen.findByText("Page 2 of 2")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText("Public game 36")).toBeInTheDocument();
    expect(sharing.loadCatalogPage).toHaveBeenCalledTimes(2);
  });

  it("loads every physical page once for a legacy root and derives its logical count without a write", async () => {
    sharing.loadPublicProfile.mockResolvedValue(publicProfile({ uid: "uid-1", catalogPageCounts: null }));
    sharing.loadCatalogPage.mockImplementation(async (uid: string, pageId: number) => page(
      pageId as 0 | 1 | 2 | 3,
      pageId === 2 ? [entry(21)] : [],
      { uid },
    ));
    render(
      <MemoryRouter initialEntries={["/player/?id=uid-1"]}>
        <Routes><Route path="/player/" element={<PublicPlayerRoute />} /></Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText("Public game 21")).toBeInTheDocument();
    expect(sharing.loadCatalogPage).toHaveBeenCalledTimes(4);
    expect(screen.queryByText(/Page 1 of/)).not.toBeInTheDocument();
    expect(sharing.saveCatalogPage).not.toHaveBeenCalled();
  });

  it("shows a reloadable error when a modern manifest disagrees with a page", async () => {
    sharing.loadPublicProfile.mockResolvedValue(publicProfile({ uid: "uid-1", catalogPageCounts: [1, 0, 0, 0] }));
    sharing.loadCatalogPage.mockImplementation(async (uid: string, pageId: number) => page(
      pageId as 0 | 1 | 2 | 3,
      [],
      { uid },
    ));
    render(
      <MemoryRouter initialEntries={["/player/?id=uid-1"]}>
        <Routes><Route path="/player/" element={<PublicPlayerRoute />} /></Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText(/published games have changed/i)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Public name" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry page" })).not.toBeInTheDocument();
    expect(sharing.loadCatalogPage).toHaveBeenCalledTimes(1);
    sharing.loadPublicProfile.mockResolvedValue(publicProfile({ uid: "uid-1" }));
    fireEvent.click(screen.getByRole("button", { name: "Reload public profile" }));
    expect(await screen.findByText("No games have been published.")).toBeInTheDocument();
    expect(sharing.loadPublicProfile).toHaveBeenCalledTimes(2);
  });

  it("ignores a late public profile response after the visitor changes UID", async () => {
    let resolveFirst!: (value: PublicProfileSnapshot) => void;
    sharing.loadPublicProfile.mockImplementation((uid: string) => {
      if (uid === "uid-1") return new Promise<PublicProfileSnapshot>((resolve) => { resolveFirst = resolve; });
      return Promise.resolve(publicProfile({ uid: "uid-2", displayName: "Second public player" }));
    });
    sharing.loadCatalogPage.mockImplementation(async (uid: string, pageId: number) => page(
      pageId as 0 | 1 | 2 | 3,
      [],
      { uid },
    ));

    render(
      <MemoryRouter initialEntries={["/player/?id=uid-1"]}>
        <SwitchProfileButton />
        <Routes><Route path="/player/" element={<PublicPlayerRoute />} /></Routes>
      </MemoryRouter>,
    );
    // Render the navigator control inside the router with normal JSX casing.
    fireEvent.click(screen.getByRole("button", { name: "Switch public player" }));
    expect(await screen.findByRole("heading", { name: "Second public player" })).toBeInTheDocument();

    await act(async () => {
      resolveFirst(publicProfile({ uid: "uid-1", displayName: "Old public player" }));
    });
    expect(screen.queryByRole("heading", { name: "Old public player" })).not.toBeInTheDocument();
    expect(sharing.loadCatalogPage).not.toHaveBeenCalledWith("uid-1", 0);
  });

  it("shows unavailable profiles, retries, and fetches each catalog page only after a request", async () => {
    const payload = replayPayload("uid-1");
    const firstEntries = Array.from({ length: 8 }, (_, index) => entry(index + 1, payload));
    sharing.loadPublicProfile
      .mockResolvedValueOnce(null)
      .mockResolvedValue(publicProfile({ uid: "uid-1", displayName: "Available player", catalogPageCounts: [8, 1, 0, 0] }));
    let nextPageAttempts = 0;
    sharing.loadCatalogPage.mockImplementation(async (uid: string, pageId: number) => {
      if (pageId === 1 && nextPageAttempts++ === 0) {
        throw Object.assign(new Error("The network request timed out."), { code: "unavailable" });
      }
      return page(
        pageId as 0 | 1 | 2 | 3,
        pageId === 0 ? firstEntries : pageId === 1 ? [entry(9, payload)] : [],
        { uid },
      );
    });

    render(
      <MemoryRouter initialEntries={["/player/?id=uid-1"]}>
        <Routes><Route path="/player/" element={<PublicPlayerRoute />} /></Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByRole("heading", { name: "Public profile unavailable" })).toBeInTheDocument();
    expect(sharing.loadCatalogPage).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Available player" })).toBeInTheDocument();
    expect(sharing.loadCatalogPage).toHaveBeenCalledTimes(1);
    expect(sharing.loadCatalogPage).toHaveBeenLastCalledWith("uid-1", 0);
    expect(await screen.findAllByRole("link", { name: /^Replay Public game/ })).toHaveLength(8);
    expect(screen.getAllByText("Win", { exact: true })).toHaveLength(8);
    expect(screen.getAllByText("vs Normal Bot", { exact: true })).toHaveLength(8);
    expect(screen.getAllByText("Freestyle", { exact: true })).toHaveLength(8);
    expect(screen.getAllByText("9 moves", { exact: true })).toHaveLength(8);

    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(sharing.loadCatalogPage).toHaveBeenLastCalledWith("uid-1", 1));
    expect(await screen.findByRole("button", { name: "Retry page" })).toHaveFocus();
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn’t load these games. Try this page again.");
    fireEvent.click(screen.getByRole("button", { name: "Retry page" }));
    expect(await screen.findByText("Page 2 of 2")).toBeInTheDocument();
    expect(sharing.loadCatalogPage).toHaveBeenCalledTimes(3);

    fireEvent.click(screen.getByRole("button", { name: "Previous page" }));
    expect(await screen.findByText("Page 1 of 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(await screen.findByText("Page 2 of 2")).toBeInTheDocument();
    expect(sharing.loadCatalogPage).toHaveBeenCalledTimes(3);
  });

  it.each([
    ["the owner withdraws all games", 2, 0, "2026-10-21T00:00:00.000Z"],
    ["the owner re-enables an empty profile", 4, 0, "2026-10-21T00:00:00.000Z"],
    ["a new generation has the same page counts", 4, 1, "2026-10-21T00:00:00.000Z"],
    ["the page is newer than the profile with the same generation and counts", 2, 1, "2026-10-21T00:00:00.001Z"],
  ] as const)("discards the whole cached catalog when %s", async (_, generation, count, updatedAt) => {
    const uid = "uid-1";
    const payload = replayPayload(uid);
    const entries = Array.from({ length: 8 }, (_, i) => entry(i + 1, payload));
    sharing.loadPublicProfile
      .mockResolvedValueOnce(publicProfile({ uid, catalogPageCounts: [8, 1, 0, 0] }))
      .mockResolvedValueOnce(publicProfile({
        uid, generation, updatedAt, displayName: "Current name", catalogPageCounts: count ? [8, 1, 0, 0] : [0, 0, 0, 0],
      }));
    sharing.loadCatalogPage
      .mockResolvedValueOnce(page(0, entries, { uid }))
      .mockResolvedValueOnce(page(1, count ? [entry(18, payload)] : [], { uid, generation, updatedAt }));
    if (count) {
      sharing.loadCatalogPage.mockResolvedValueOnce(page(0, entries.map((_, i) => entry(i + 10, payload)), { uid, generation }));
    }
    render(<MemoryRouter initialEntries={["/player/?id=uid-1"]}>
      <PublicPageHistoryControls /><PublicPlayerRoute />
    </MemoryRouter>);

    await screen.findByRole("link", { name: "Replay Public game 1" });
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/published games have changed/i);
    expect(screen.getByRole("button", { name: "Reload public profile" })).toHaveFocus();
    expect(screen.queryByRole("heading", { name: "Public name" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Replay Public game/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry page" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Next page" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Browser back" }));
    expect(screen.queryByRole("link", { name: /^Replay Public game/ })).not.toBeInTheDocument();
    expect(sharing.loadPublicProfile).toHaveBeenCalledTimes(1);
    expect(sharing.loadCatalogPage).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole("button", { name: "Reload public profile" }));
    await screen.findByRole("heading", { name: "Current name" });
    if (count) await screen.findByRole("link", { name: "Replay Public game 10" });
    else await screen.findByText("No games have been published.");
    expect(screen.queryByRole("link", { name: "Replay Public game 1" })).not.toBeInTheDocument();
    expect(sharing.loadPublicProfile).toHaveBeenCalledTimes(2);
    expect(sharing.loadCatalogPage).toHaveBeenCalledTimes(count ? 3 : 2);
  });

  it.each(["changed", "denied"])("a transient failure cannot mask a %s document on a split page", async (result) => {
    const uid = "uid-1";
    const payload = replayPayload(uid);
    sharing.loadPublicProfile.mockResolvedValue(publicProfile({ uid, catalogPageCounts: [8, 1, 1, 0] }));
    sharing.loadCatalogPage
      .mockResolvedValueOnce(page(0, Array.from({ length: 8 }, (_, i) => entry(i + 1, payload)), { uid }))
      .mockRejectedValueOnce(new Error("Temporary outage"));
    if (result === "changed") {
      sharing.loadCatalogPage.mockResolvedValueOnce(page(2, [entry(10, payload)], { uid, generation: 4 }));
    } else {
      sharing.loadCatalogPage.mockRejectedValueOnce(Object.assign(new Error("Unavailable"), { code: "permission-denied" }));
    }

    render(<MemoryRouter initialEntries={["/player/?id=uid-1"]}><PublicPlayerRoute /></MemoryRouter>);
    await screen.findByRole("link", { name: "Replay Public game 1" });
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await screen.findByText(result === "changed" ? /published games have changed/i : /couldn’t open this profile/i);
    expect(screen.queryByRole("link", { name: /^Replay Public game/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry page" })).not.toBeInTheDocument();
    expect(sharing.loadCatalogPage).toHaveBeenCalledTimes(3);
  });

  it("clears an open profile and its replay actions when the next page is no longer public", async () => {
    const payload = replayPayload("uid-1");
    sharing.loadPublicProfile.mockResolvedValue(publicProfile({ uid: "uid-1", catalogPageCounts: [8, 1, 0, 0] }));
    sharing.loadCatalogPage
      .mockResolvedValueOnce(page(0, Array.from({ length: 8 }, (_, i) => entry(i + 1, payload)), { uid: "uid-1" }))
      .mockRejectedValueOnce(Object.assign(new Error("Unavailable"), { code: "permission-denied" }));
    render(<MemoryRouter initialEntries={["/player/?id=uid-1"]}>
      <PublicPageHistoryControls /><PublicPlayerRoute />
    </MemoryRouter>);
    await screen.findByRole("link", { name: "Replay Public game 1" });
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await screen.findByText("We couldn’t open this profile. Check the link with the player.");
    expect(screen.queryByRole("heading", { name: "Public name" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Browser back" }));
    expect(screen.queryByRole("link", { name: /^Replay Public game/ })).not.toBeInTheDocument();
    expect(sharing.loadCatalogPage).toHaveBeenCalledTimes(2);
    expect(sharing.loadPublicProfile).toHaveBeenCalledTimes(1);
  });

  it("hides Firebase authorization details for unavailable public profiles", async () => {
    sharing.loadPublicProfile.mockRejectedValueOnce(Object.assign(
      new Error("private Firestore details"),
      { code: "firestore/permission-denied" },
    ));
    render(
      <MemoryRouter initialEntries={["/player/?id=uid-1"]}>
        <Routes><Route path="/player/" element={<PublicPlayerRoute />} /></Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText("We couldn’t open this profile. Check the link with the player.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.queryByText("private Firestore details")).not.toBeInTheDocument();
    expect(sharing.loadCatalogPage).not.toHaveBeenCalled();
  });

  it("keeps the shared-game total independent from the opted-in statistics snapshot", async () => {
    sharing.loadPublicProfile.mockResolvedValue(publicProfile({
      uid: "uid-1", catalogPageCounts: [1, 0, 0, 0],
      sharedStats: { matches: 100, wins: 70, losses: 20, draws: 10, updatedAt: publishedStatsAt },
    }));
    sharing.loadCatalogPage.mockResolvedValue(page(0, [entry(1)], { uid: "uid-1" }));
    render(<MemoryRouter initialEntries={["/player/?id=uid-1"]}>
      <PublicPlayerRoute />
    </MemoryRouter>);
    expect(await screen.findByText("Public game 1")).toBeInTheDocument();
    const identity = screen.getByRole("complementary", { name: "Public player details" });
    expect(identity).toHaveTextContent(/1 Published game\b/);
    expect(screen.getByText("Games").parentElement).toHaveTextContent("100");
    expect(screen.getByText("Win rate").parentElement).toHaveTextContent("70.0%");
    expect(sharing.loadPublicProfile).toHaveBeenCalledTimes(1);
    expect(sharing.loadCatalogPage).toHaveBeenCalledTimes(1);
  });

  it("does not repeat a failed initial page read before an explicit retry", async () => {
    sharing.loadPublicProfile.mockResolvedValue(publicProfile({ uid: "uid-1", catalogPageCounts: [1, 0, 0, 0] }));
    sharing.loadCatalogPage.mockRejectedValueOnce(new Error("Network unavailable"))
      .mockResolvedValue(page(0, [entry(1, replayPayload("uid-1"))], { uid: "uid-1" }));
    render(<MemoryRouter initialEntries={["/player/?id=uid-1"]}>
      <PublicPlayerRoute />
    </MemoryRouter>);
    expect(await screen.findByRole("button", { name: "Retry page" })).toHaveFocus();
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 30)); });
    expect(sharing.loadCatalogPage).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("link", { name: /^Replay Public game/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry page" }));
    expect(await screen.findByRole("link", { name: "Replay Public game 1" })).toBeInTheDocument();
    expect(sharing.loadCatalogPage).toHaveBeenCalledTimes(2);
    expect(sharing.loadPublicProfile).toHaveBeenCalledTimes(1);
  });

  it("ignores a late page after Back and hides stale replay actions during page loads", async () => {
    let resolveSecond!: (value: PublicCatalogPageSnapshot) => void;
    const payload = replayPayload("uid-1");
    sharing.loadPublicProfile.mockResolvedValue(publicProfile({ uid: "uid-1", catalogPageCounts: [8, 1, 0, 0] }));
    sharing.loadCatalogPage.mockImplementation(async (uid: string, pageId: number) => pageId === 1
      ? new Promise<PublicCatalogPageSnapshot>((resolve) => { resolveSecond = resolve; })
      : page(0, Array.from({ length: 8 }, (_, i) => entry(i + 1, payload)), { uid }));
    render(<MemoryRouter initialEntries={["/player/?id=uid-1"]}>
      <PublicPageHistoryControls /><PublicPlayerRoute />
    </MemoryRouter>);
    expect(await screen.findByText("Page 1 of 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(await screen.findByText("Loading published games.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Replay Public game/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Browser back" }));
    expect(await screen.findByText("Page 1 of 2")).toBeInTheDocument();
    await act(async () => { resolveSecond(page(1, [entry(9, payload)], { uid: "uid-1" })); });
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
    expect(screen.queryByText("Public game 9")).not.toBeInTheDocument();
    expect(sharing.loadPublicProfile).toHaveBeenCalledTimes(1);
  });

  it.each(["changed", "denied", "offline", "different player", "reloaded profile"])(
    "handles a late %s page after Back without exposing an invalidated catalog",
    async (result) => {
      const uid = "uid-1";
      const payload = replayPayload(uid);
      let finish!: () => void;
      const different = result === "different player";
      const refreshed = result === "reloaded profile";
      sharing.loadPublicProfile
        .mockResolvedValueOnce(publicProfile({ uid, catalogPageCounts: [8, 1, 0, 0] }))
        .mockResolvedValueOnce(publicProfile({ uid: different ? "uid-2" : uid, displayName: "New profile" }));
      sharing.loadCatalogPage
        .mockResolvedValueOnce(page(0, Array.from({ length: 8 }, (_, i) => entry(i + 1, payload)), { uid }))
        .mockImplementationOnce(() => new Promise((resolve, reject) => {
          finish = () => {
            if (result === "offline") reject(new Error("Offline"));
            else if (result === "denied") reject(Object.assign(new Error(), { code: "permission-denied" }));
            else resolve(page(1, [], { uid }));
          };
        }))
        .mockResolvedValueOnce(page(1, [], { uid }));
      render(<MemoryRouter initialEntries={["/player/?id=uid-1"]}>
        <PublicPageHistoryControls /><SwitchProfileButton /><PublicPlayerRoute />
      </MemoryRouter>);
      await screen.findByRole("link", { name: "Replay Public game 1" });
      fireEvent.click(screen.getByRole("button", { name: "Next page" }));
      await screen.findByText("Loading published games.");
      fireEvent.click(screen.getByRole("button", { name: "Browser back" }));
      await screen.findByRole("link", { name: "Replay Public game 1" });
      if (different) {
        fireEvent.click(screen.getByRole("button", { name: "Switch public player" }));
      } else if (refreshed) {
        fireEvent.click(screen.getByRole("button", { name: "Next page" }));
        fireEvent.click(await screen.findByRole("button", { name: "Reload public profile" }));
      }
      if (different || refreshed) await screen.findByRole("heading", { name: "New profile" });
      await act(async () => finish());
      if (different || refreshed) {
        expect(screen.getByRole("heading", { name: "New profile" })).toBeInTheDocument();
      } else if (result === "offline") {
        expect(screen.getByRole("link", { name: "Replay Public game 1" })).toBeInTheDocument();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      } else {
        expect(screen.queryByRole("heading", { name: "Public name" })).not.toBeInTheDocument();
        expect(screen.queryByRole("link", { name: /^Replay Public game/ })).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: result === "changed" ? "Reload public profile" : "Try again" }))
          .toBeInTheDocument();
      }
      expect(sharing.loadPublicProfile).toHaveBeenCalledTimes(different || refreshed ? 2 : 1);
      expect(sharing.loadCatalogPage).toHaveBeenCalledTimes(refreshed ? 3 : 2);
    },
  );

  it.each([
    ["changed catalog", "Reload public profile"],
    ["temporary outage", "Retry page"],
  ])("keeps focus on recovery after a %s interrupts the return from a replay", async (issue, action) => {
    const uid = "uid-1";
    sharing.loadPublicProfile.mockResolvedValue(publicProfile({ uid, catalogPageCounts: [8, 1, 0, 0] }));
    if (issue === "changed catalog") sharing.loadCatalogPage.mockResolvedValue(page(1, [], { uid }));
    else sharing.loadCatalogPage.mockRejectedValue(new Error("Network unavailable"));
    render(<MemoryRouter initialEntries={[{
      pathname: "/player/", search: "?id=uid-1&page=2",
      state: { publicReplayReturn: { uid, page: 2, scrollTop: 123, focusFingerprint: entry(9).fingerprint } },
    }]}>
      <PublicPlayerRoute />
    </MemoryRouter>);
    expect(await screen.findByRole("button", { name: action })).toHaveFocus();
  });

  it("opens collapsed mobile details and selects the canonical URL when clipboard access is denied", async () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({
      matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(),
      addListener: vi.fn(), removeListener: vi.fn(),
    })));
    const writeText = vi.fn().mockRejectedValue(new Error("Clipboard denied"));
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    sharing.loadPublicProfile.mockResolvedValue(publicProfile({ uid: "uid-1" }));
    render(<MemoryRouter initialEntries={["/player/?id=uid-1&page=2&return=private"]}>
      <PublicPlayerRoute />
    </MemoryRouter>);
    await screen.findByRole("heading", { name: "Public name" });
    expect(screen.getByText("Profile details").closest("details")).not.toHaveAttribute("open");
    fireEvent.click(screen.getByRole("button", { name: "Copy link to public profile" }));
    const input = await screen.findByRole("textbox", { name: "Public profile link" });
    expect(input).toHaveFocus();
    expect(input.closest("details")).toHaveAttribute("open");
    const url = new URL((input as HTMLInputElement).value);
    expect([...url.searchParams.entries()]).toEqual([["id", "uid-1"]]);
    expect(input).toHaveProperty("selectionStart", 0);
    expect(input).toHaveProperty("selectionEnd", (input as HTMLInputElement).value.length);
    expect(writeText).toHaveBeenCalledWith(url.href);
  });

  it("captures the current scroll position when Replay is activated, after rendering", async () => {
    sharing.loadPublicProfile.mockResolvedValue(publicProfile({ uid: "uid-1", catalogPageCounts: [1, 0, 0, 0] }));
    sharing.loadCatalogPage.mockResolvedValue(page(0, [entry(1, replayPayload("uid-1"))], { uid: "uid-1" }));
    render(<MemoryRouter initialEntries={["/player/?id=uid-1"]}>
      <Routes>
        <Route path="/player/" element={<PublicPlayerRoute />} />
        <Route path="/replay/shared/" element={<PublicReturnStateProbe />} />
      </Routes>
    </MemoryRouter>);
    const trigger = await screen.findByRole("link", { name: "Replay Public game 1" });
    const main = screen.getByRole("main");
    Object.defineProperties(main, { clientHeight: { value: 100 }, scrollHeight: { value: 1000 } });
    main.scrollTop = 345;
    fireEvent.click(trigger);
    expect(await screen.findByLabelText("Replay navigation state")).toHaveTextContent('"scrollTop":345');
    expect(screen.getByLabelText("Replay navigation state")).toHaveTextContent(entry(1).fingerprint);
  });

  it("restores a replay-origin history entry after paging away within the same profile", async () => {
    const payload = replayPayload("uid-1");
    sharing.loadPublicProfile.mockResolvedValue(publicProfile({ uid: "uid-1", catalogPageCounts: [8, 1, 0, 0] }));
    sharing.loadCatalogPage.mockImplementation(async (uid: string, pageId: number) => page(
      pageId as 0 | 1,
      pageId === 0 ? Array.from({ length: 8 }, (_, i) => entry(i + 1, payload)) : [entry(9, payload)],
      { uid },
    ));
    render(<MemoryRouter initialEntries={[{
      pathname: "/player/", search: "?id=uid-1&page=2",
      state: { publicReplayReturn: { uid: "uid-1", page: 2, scrollTop: 123, focusFingerprint: entry(9).fingerprint } },
    }]}>
      <PublicPageHistoryControls /><PublicPlayerRoute />
    </MemoryRouter>);
    expect(await screen.findByText("Page 2 of 2")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Replay Public game 9" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Previous page" }));
    expect(await screen.findByText("Page 1 of 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Browser back" }));
    expect(await screen.findByText("Page 2 of 2")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Replay Public game 9" })).toHaveFocus();
    expect(sharing.loadPublicProfile).toHaveBeenCalledTimes(1);
    expect(sharing.loadCatalogPage).toHaveBeenCalledTimes(2);
  });

  it("keeps public profile opt-in behind the explicit confirmation", async () => {
    sharing.loadCatalogPage.mockResolvedValue(null);
    sharing.setPublicProfile.mockResolvedValue(publicProfile({ uid: signedInUser.uid, displayName: "Local suggested name", revision: 1 }));

    renderManager();
    await waitFor(() => expect(sharing.loadPublicProfile).toHaveBeenCalledWith(signedInUser.uid));
    expect(sharing.loadCatalogPage).toHaveBeenCalledTimes(4);
    expect(screen.getByDisplayValue("Local suggested name")).toBeInTheDocument();
    expect(screen.getByText("If you turn on your profile, anyone with the link can see this name.")).toBeInTheDocument();
    expect(screen.queryByText(signedInUser.displayName)).not.toBeInTheDocument();
    expect(sharing.setPublicProfile).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Enable public profile" }));
    expect(screen.getByRole("group", { name: "Enable public profile confirmation" })).toHaveTextContent("Local suggested name");
    expect(screen.getByRole("button", { name: "Confirm enable" })).toHaveFocus();
    expect(sharing.setPublicProfile).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel enable" }));
    expect(screen.getByRole("button", { name: "Enable public profile" })).toHaveFocus();
    expect(sharing.setPublicProfile).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Enable public profile" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Choose your public name" }), { target: { value: "Revised public name" } });
    expect(screen.queryByRole("button", { name: "Confirm enable" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Enable public profile" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm enable" }));
    await waitFor(() => expect(sharing.setPublicProfile).toHaveBeenCalledWith(
      signedInUser.uid,
      "Revised public name",
      true,
      null,
    ));
    expect(screen.getByRole("status")).toHaveTextContent("Your name is public.");
  });

  it("keeps statistics off by default, requires ready history to opt in or refresh, and allows removal without it", async () => {
    sharing.loadPublicProfile.mockResolvedValue(publicProfile({ catalogPageCounts: [0, 0, 0, 0] }));
    sharing.loadCatalogPage.mockImplementation(async (uid: string, pageId: number) => page(
      pageId as 0 | 1 | 2 | 3,
      [],
      { uid },
    ));
    const rendered = render(
      <MemoryRouter>
        <PublicProfileManager stats={ownerStats} statsReady={false} statsBlocker="Wait for private history." />
      </MemoryRouter>,
    );
    const visibility = within(await screen.findByRole("group", { name: "Share My games statistics publicly" }));
    expect(visibility.getByRole("button", { name: "Off" })).toHaveAttribute("aria-pressed", "true");
    expect(visibility.getByRole("button", { name: "On" })).toBeDisabled();
    fireEvent.click(visibility.getByRole("button", { name: "Off" }));
    expect(sharing.setPublicProfileStats).not.toHaveBeenCalled();

    rendered.rerender(
      <MemoryRouter>
        <PublicProfileManager stats={ownerStats} statsReady statsBlocker="Wait for private history." />
      </MemoryRouter>,
    );
    fireEvent.click(visibility.getByRole("button", { name: "On" }));
    await waitFor(() => expect(sharing.setPublicProfileStats).toHaveBeenCalledWith(signedInUser.uid, ownerStats, 4));
    const date = new Date(publishedStatsAt).toLocaleDateString("en", { month: "long", day: "numeric", year: "numeric" });
    expect(await screen.findByText(`Published ${date}`)).toBeInTheDocument();
    expect(screen.getByText("100.0%")).toBeInTheDocument();
    expect(visibility.getByRole("button", { name: "On" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(visibility.getByRole("button", { name: "On" }));
    expect(sharing.setPublicProfileStats).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Update public stats" }));
    await waitFor(() => expect(sharing.setPublicProfileStats).toHaveBeenNthCalledWith(2, signedInUser.uid, ownerStats, 5));
    rendered.rerender(
      <MemoryRouter>
        <PublicProfileManager stats={ownerStats} statsReady={false} statsBlocker="Wait for private history." />
      </MemoryRouter>,
    );
    fireEvent.click(visibility.getByRole("button", { name: "Off" }));
    await waitFor(() => expect(sharing.setPublicProfileStats).toHaveBeenNthCalledWith(3, signedInUser.uid, null, 6));
    expect(await screen.findByRole("status")).toHaveTextContent("Public statistics removed");
  });

  it("keeps failed enable confirmation retryable and clears it when the account changes", async () => {
    sharing.loadCatalogPage.mockResolvedValue(null);
    sharing.setPublicProfile.mockRejectedValueOnce(new Error("Connection interrupted"));
    renderManager();
    const enable = await screen.findByRole("button", { name: "Enable public profile" });
    fireEvent.click(enable);
    fireEvent.click(screen.getByRole("button", { name: "Confirm enable" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The public profile could not be enabled.");
    expect(alert).not.toHaveTextContent("Connection interrupted");
    expect(screen.getByRole("button", { name: "Confirm enable" })).toBeEnabled();
    expect(sharing.setPublicProfile).toHaveBeenCalledTimes(1);
    act(() => setSignedIn("other-owner"));
    await waitFor(() => expect(sharing.loadPublicProfile).toHaveBeenCalledWith("other-owner"));
    expect(await screen.findByRole("button", { name: "Enable public profile" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirm enable" })).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(sharing.setPublicProfile).toHaveBeenCalledTimes(1);
  });

  it("ignores a delayed statistics save after the owner switches account", async () => {
    sharing.loadPublicProfile.mockImplementation(async (uid: string) => publicProfile({
      uid, displayName: uid, catalogPageCounts: [0, 0, 0, 0],
    }));
    sharing.loadCatalogPage.mockImplementation(async (uid: string, pageId: number) => page(
      pageId as 0 | 1 | 2 | 3, [], { uid },
    ));
    let resolveSave!: (value: PublicProfileSnapshot) => void;
    sharing.setPublicProfileStats.mockImplementation(() => new Promise<PublicProfileSnapshot>((resolve) => { resolveSave = resolve; }));
    renderManager();
    fireEvent.click(within(await screen.findByRole("group", { name: "Share My games statistics publicly" })).getByRole("button", { name: "On" }));
    await waitFor(() => expect(sharing.setPublicProfileStats).toHaveBeenCalledTimes(1));
    await act(async () => { setSignedIn("second-owner"); });
    await screen.findByDisplayValue("second-owner");
    await act(async () => {
      resolveSave(publicProfile({ sharedStats: { ...ownerStats, updatedAt: "2026-10-22T00:00:00.000Z" } }));
    });
    expect(within(screen.getByRole("group", { name: "Share My games statistics publicly" })).getByRole("button", { name: "Off" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText("Your game totals are now public.")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Public name" })).toHaveValue("second-owner");
  });

  it("allows a fully loaded zero-game record as an explicit snapshot", async () => {
    const zeroStats = { matches: 0, wins: 0, losses: 0, draws: 0 };
    sharing.loadPublicProfile.mockResolvedValue(publicProfile({ catalogPageCounts: [0, 0, 0, 0] }));
    sharing.loadCatalogPage.mockImplementation(async (uid: string, pageId: number) => page(
      pageId as 0 | 1 | 2 | 3,
      [],
      { uid },
    ));
    render(
      <MemoryRouter>
        <PublicProfileManager stats={zeroStats} statsReady statsBlocker="History is still loading." />
      </MemoryRouter>,
    );
    fireEvent.click(within(await screen.findByRole("group", { name: "Share My games statistics publicly" })).getByRole("button", { name: "On" }));
    await waitFor(() => expect(sharing.setPublicProfileStats).toHaveBeenCalledWith(signedInUser.uid, zeroStats, 4));
    expect(await screen.findByText("—")).toBeInTheDocument();
  });

  it("removes a publication only after the guarded save succeeds and explains disable behavior", async () => {
    sharing.loadPublicProfile.mockResolvedValue(publicProfile({ catalogPageCounts: [1, 0, 0, 0] }));
    sharing.loadCatalogPage.mockImplementation(async (_uid: string, pageId: number) => page(
      pageId as 0 | 1 | 2 | 3,
      pageId === 0 ? [entry(7)] : [],
    ));
    sharing.saveCatalogPage.mockImplementation(async (
      uid: string,
      pageId: number,
      entries: PublicCatalogEntry[],
      expectedRootRevision: number,
      generation: number,
      pageRevision: number,
    ) => ({
      profile: publicProfile({ uid, revision: expectedRootRevision + 1, catalogPageCounts: [0, 0, 0, 0] }),
      page: page(pageId as 0 | 1 | 2 | 3, entries, { uid, generation, revision: pageRevision + 1 }),
    }));
    sharing.setPublicProfile
      .mockResolvedValueOnce(publicProfile({ displayName: "", enabled: false, generation: 3, revision: 6 }))
      .mockResolvedValueOnce(publicProfile({ displayName: "Public name", enabled: true, generation: 4, revision: 6 }));

    renderManager();
    expect(await screen.findByText("Public game 7")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Unpublish Public game 7" }));
    await waitFor(() => expect(sharing.saveCatalogPage).toHaveBeenCalledWith(
      signedInUser.uid,
      0,
      [],
      4,
      2,
      1,
    ));
    expect(await screen.findByRole("status")).toHaveTextContent("Listing removed");

    fireEvent.click(screen.getByRole("button", { name: "Disable public profile" }));
    expect(screen.getByText(/If you turn it back on, it starts empty/)).toHaveTextContent("Existing replay links still work");
    fireEvent.click(screen.getByRole("button", { name: "Confirm disable" }));
    await waitFor(() => expect(sharing.setPublicProfile).toHaveBeenCalledWith(
      signedInUser.uid,
      "",
      false,
      5,
    ));
    expect(await screen.findByRole("status")).toHaveTextContent("Public profile disabled");
    expect(screen.getByRole("button", { name: "Enable public profile" })).toBeInTheDocument();
    expect(sharing.loadPublicProfile).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Enable public profile" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm enable" }));
    await waitFor(() => expect(sharing.setPublicProfile).toHaveBeenNthCalledWith(
      2,
      signedInUser.uid,
      "Public name",
      true,
      6,
    ));
    expect(sharing.loadPublicProfile).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("status")).toHaveTextContent("Your name is public. No games published yet.");
  });

  it("reports a full public catalog and leaves the catalog untouched", async () => {
    const fullPages = [0, 1, 2, 3].map((pageId) => page(
      pageId as 0 | 1 | 2 | 3,
      Array.from({ length: 8 }, (_, index) => entry(pageId * 8 + index + 1)),
    ));
    sharing.loadPublicProfile.mockResolvedValue(publicProfile({ catalogPageCounts: [8, 8, 8, 8] }));
    sharing.loadCatalogPage.mockImplementation(async (_uid: string, pageId: number) => fullPages[pageId]!);

    render(
      <MemoryRouter>
        <PublisherHarness />
      </MemoryRouter>,
    );
    expect(sharing.loadPublicProfile).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Publish replay" }));
    expect(await screen.findByText("Public name")).toBeInTheDocument();
    expect(sharing.loadCatalogPage).not.toHaveBeenCalled();

    fireEvent.change(screen.getByRole("textbox", { name: "Public replay title" }), { target: { value: "Winning game" } });
    fireEvent.click(screen.getByRole("button", { name: "Publish this replay" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("publish up to 32 games");
    expect(sharing.loadCatalogPage).toHaveBeenCalledTimes(4);
    expect(sharing.saveCatalogPage).not.toHaveBeenCalled();
  });

  it("stages an opening locally and keeps the entered title through cancel and discard confirmation", async () => {
    sharing.loadPublicProfile.mockResolvedValue(publicProfile());
    const close = vi.fn();
    const match = winningMatch();
    function Draft() {
      const [move, setMove] = useState(9);
      return <PublishReplayPanel match={match} eligible open onClose={close} entryMove={9} moveIndex={move}
        onMoveChange={setMove} playback={<input type="range" aria-label="Replay timeline" value={move}
          max={9} onChange={(event) => setMove(Number(event.target.value))} />} />;
    }
    render(<MemoryRouter><Draft /></MemoryRouter>);
    const input = await screen.findByRole("textbox", { name: "Public replay title" });
    expect(input).toHaveValue("Replay after move 9");
    fireEvent.click(screen.getByRole("button", { name: "Choose position" }));
    fireEvent.change(screen.getByRole("slider", { name: "Replay timeline" }), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Use this board" }));
    expect(screen.getByRole("textbox", { name: "Public replay title" })).toHaveValue("Replay after move 0");
    fireEvent.change(screen.getByRole("textbox", { name: "Public replay title" }), { target: { value: "Keep this title" } });
    fireEvent.click(screen.getByRole("button", { name: "Choose position" }));
    fireEvent.change(screen.getByRole("slider", { name: "Replay timeline" }), { target: { value: "4" } });
    fireEvent.keyDown(screen.getByRole("slider"), { key: "Escape" });
    expect(screen.getByRole("textbox", { name: "Public replay title" })).toHaveValue("Keep this title");
    expect(screen.getByText("Empty board")).toBeVisible();
    expect(screen.getByRole("group", { name: "Publication preview" })).toHaveTextContent("Your recorded name links to your public profile.");
    fireEvent.click(screen.getByRole("button", { name: "Back to replay" }));
    expect(screen.getByRole("button", { name: "Keep editing" })).toHaveFocus();
    expect(close).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Discard draft" }));
    expect(close).toHaveBeenCalledOnce();
    expect(sharing.loadPublicProfile).toHaveBeenCalledOnce();
    expect(sharing.loadCatalogPage).not.toHaveBeenCalled();
    expect(sharing.saveCatalogPage).not.toHaveBeenCalled();
  });

  it("discards a late publish preview when the bound owner changes without reading the new profile", async () => {
    let resolvePreview!: (value: PublicProfileSnapshot) => void;
    sharing.loadPublicProfile.mockImplementation(() => new Promise<PublicProfileSnapshot>((resolve) => { resolvePreview = resolve; }));
    render(<MemoryRouter><PublishReplayPanel match={winningMatch()} eligible open moveIndex={9}
      entryUid={signedInUser.uid} onClose={() => {}} /></MemoryRouter>);
    await waitFor(() => expect(sharing.loadPublicProfile).toHaveBeenCalledWith(signedInUser.uid));
    act(() => setSignedIn("second-owner"));
    await act(async () => resolvePreview(publicProfile()));
    expect(screen.queryByRole("button", { name: "Publish this replay" })).not.toBeInTheDocument();
    expect(sharing.loadPublicProfile).toHaveBeenCalledOnce();
    expect(sharing.loadCatalogPage).not.toHaveBeenCalled();
    expect(sharing.saveCatalogPage).not.toHaveBeenCalled();
  });

  it("drops a setup continuation on account switch before loading the new owner's catalog", async () => {
    const match = winningMatch();
    function Setup() {
      return useLocation().search === "?tab=public"
        ? <PublicProfileManager history={[match]} stats={ownerStats} statsReady statsBlocker="" />
        : <h1>My games</h1>;
    }
    render(<MemoryRouter initialEntries={[{
      pathname: "/profile",
      search: "?tab=public",
      state: { myGamesPublishIntent: { uid: signedInUser.uid, matchId: match.id } },
    }]}><Setup /></MemoryRouter>);
    await screen.findByRole("textbox", { name: "Choose your public name" });
    act(() => setSignedIn("second-owner"));
    expect(await screen.findByRole("heading", { name: "My games" })).toBeInTheDocument();
    expect(sharing.loadPublicProfile).toHaveBeenCalledExactlyOnceWith(signedInUser.uid);
    expect(sharing.loadCatalogPage.mock.calls.every(([uid]) => uid === signedInUser.uid)).toBe(true);
    expect(sharing.setPublicProfile).not.toHaveBeenCalled();
    expect(sharing.saveCatalogPage).not.toHaveBeenCalled();
  });

  it("only uses unattributed human fallback for an owner-scoped legacy continuation", () => {
    const match = winningMatch();
    expect(publishReplaySide(match, signedInUser.uid, "local-owner")).toBe("black");
    const legacy = {
      ...match,
      id: `portable-${"a".repeat(43)}`,
      player_black: { ...match.player_black, local_profile_id: null, profile_uid: null },
      replay_origin: { source_fingerprint: "b".repeat(43), inherited_ply: 4 },
    };
    expect(publishReplaySide(legacy, signedInUser.uid, "local-owner", true)).toBe("black");
    expect(publishReplaySide(legacy, signedInUser.uid, "local-owner")).toBeNull();
    expect(publishReplaySide(legacy, null, "local-owner", true)).toBeNull();
    expect(publishReplaySide({ ...legacy, id: match.id }, signedInUser.uid, "local-owner", true)).toBeNull();
  });

  it("requires an explicit preview reload when the public profile revision changes", async () => {
    const current = publicProfile({ uid: signedInUser.uid, generation: 3, revision: 1, displayName: "Updated public name" });
    sharing.loadPublicProfile
      .mockResolvedValueOnce(publicProfile())
      .mockResolvedValueOnce(publicProfile({ generation: 3, revision: 1, displayName: "Updated public name" }))
      .mockResolvedValueOnce(current)
      .mockResolvedValueOnce(current);
    sharing.loadCatalogPage.mockImplementation(async (uid: string, pageId: number) => page(
      pageId as 0 | 1 | 2 | 3,
      [],
      { uid, generation: 3, revision: 1 },
    ));

    render(
      <MemoryRouter>
        <PublisherHarness />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Publish replay" }));
    expect(await screen.findByText("Public name")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Public replay title" }), { target: { value: "Winning game" } });
    fireEvent.click(screen.getByRole("button", { name: "Publish this replay" }));

    expect(await screen.findByRole("button", { name: "Reload preview" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("changed since this preview loaded");
    expect(sharing.loadCatalogPage).not.toHaveBeenCalled();
    expect(sharing.saveCatalogPage).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Reload preview" }));
    expect(await screen.findByText("Updated public name")).toBeInTheDocument();
    expect(sharing.loadCatalogPage).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Publish this replay" }));
    await waitFor(() => expect(sharing.saveCatalogPage).toHaveBeenCalledWith(
      signedInUser.uid,
      0,
      expect.arrayContaining([expect.objectContaining({ title: "Winning game", view_ply: 8 })]),
      1,
      3,
      1,
    ));
    expect(sharing.loadCatalogPage).toHaveBeenCalledTimes(4);
  });
});
