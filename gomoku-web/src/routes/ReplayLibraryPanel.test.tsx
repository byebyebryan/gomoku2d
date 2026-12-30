import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PortableReplayV1 } from "../replay/portable_replay";

const sharing = vi.hoisted(() => ({
  loadPrivateLibrary: vi.fn(),
  savePrivateLibrary: vi.fn(),
}));

vi.mock("../cloud/sharing_private", () => sharing);

const STORAGE_KEY = "gomoku2d.replay-library.v1";
const REPLAY: PortableReplayV1 = {
  black: { kind: "human", name: "Black" },
  white: { kind: "human", name: "White" },
  moves: [110, 0, 111, 1, 112, 2, 113, 3, 114],
  ruleset: "freestyle",
  version: 1,
};

async function setup(signedIn = false) {
  const { cloudAuthStore } = await import("../cloud/auth_store");
  cloudAuthStore.setState({
    status: signedIn ? "signed_in" : "signed_out",
    user: signedIn ? { uid: "library-reader", displayName: "Reader", avatarUrl: null, email: null, providerIds: [] } : null,
  });
  const { replayLibraryStore, createReplayLibraryStore } = await import("../replay/replay_library_store");
  const { replayLibrarySync } = await import("../replay/replay_library_sync");
  const { validatePortableReplay } = await import("../replay/portable_replay");
  const { portableReplayFingerprint } = await import("../replay/portable_replay_codec");
  const { SaveReplayButton, ReplayLibraryPanel } = await import("./ReplayLibraryPanel");
  const fingerprint = await portableReplayFingerprint(validatePortableReplay(REPLAY));
  render(<MemoryRouter><SaveReplayButton replay={REPLAY} fingerprint={fingerprint} /></MemoryRouter>);
  return { replayLibraryStore, replayLibrarySync, createReplayLibraryStore, ReplayLibraryPanel, fingerprint };
}

beforeEach(() => {
  // Each test needs a fresh best-effort store: storage failure is permanent for
  // that store's session, even if a later browser write would succeed.
  vi.resetModules();
  localStorage.clear();
  sharing.loadPrivateLibrary.mockReset().mockResolvedValue(null);
  sharing.savePrivateLibrary.mockReset();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("replay save persistence messages", () => {
  it("shows only local replays while the account is unknown", async () => {
    const { createReplayLibraryStore, ReplayLibraryPanel, fingerprint } = await setup();
    const { cloudAuthStore } = await import("../cloud/auth_store");
    act(() => cloudAuthStore.setState({ status: "loading", user: null }));
    fireEvent.click(screen.getByRole("button", { name: "Save in this browser" }));
    expect(await screen.findByText("Saved in this browser.")).toBeInTheDocument();
    render(<MemoryRouter><ReplayLibraryPanel /></MemoryRouter>);
    expect(screen.getByRole("link", { name: /^Replay “/ })).toBeVisible();
    expect(screen.getByText(/Guest replays stay in this browser/)).toBeVisible();
    expect(createReplayLibraryStore().getState().owners.guest?.entries[0]?.fingerprint).toBe(fingerprint);
    expect(sharing.loadPrivateLibrary).not.toHaveBeenCalled();
    expect(sharing.savePrivateLibrary).not.toHaveBeenCalled();
  });

  it("does not redirect a pending device save into an account", async () => {
    const { replayLibraryStore } = await setup();
    const { cloudAuthStore } = await import("../cloud/auth_store");
    act(() => cloudAuthStore.setState({ status: "loading", user: null }));
    const button = screen.getByRole("button", { name: "Save in this browser" });
    act(() => {
      fireEvent.click(button);
      cloudAuthStore.setState({ status: "signed_in", user: {
        uid: "returning", displayName: "Reader", avatarUrl: null, email: null, providerIds: [],
      } });
    });
    await waitFor(() => expect(screen.getByRole("button", { name: "Save replay" })).toBeEnabled());
    expect(replayLibraryStore.getState().owners["user:returning"]).toBeUndefined();
    expect(sharing.loadPrivateLibrary).not.toHaveBeenCalled();
    expect(sharing.savePrivateLibrary).not.toHaveBeenCalled();
  });

  it("confirms a device save only when the replay can be restored from storage", async () => {
    const { createReplayLibraryStore, fingerprint } = await setup();
    fireEvent.click(screen.getByRole("button", { name: "Save replay" }));

    expect(await screen.findByText("Saved in this browser.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Saved replay" })).toBeDisabled();
    expect(createReplayLibraryStore().getState().owners.guest?.entries[0]?.fingerprint).toBe(fingerprint);
    expect(sharing.savePrivateLibrary).not.toHaveBeenCalled();
  });

  it("reports session-only saving when a write exceeds storage quota", async () => {
    const { replayLibraryStore, createReplayLibraryStore, fingerprint } = await setup();
    vi.spyOn(localStorage, "setItem").mockImplementation(() => {
      throw new DOMException("Storage full", "QuotaExceededError");
    });
    fireEvent.click(screen.getByRole("button", { name: "Save replay" }));

    expect(await screen.findByRole("button", { name: "Saved for this session" })).toBeDisabled();
    expect(screen.getByText(/reload or close (?:this|the) tab/i)).toBeInTheDocument();
    expect(screen.getByText(/keep the link/i)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/^Storage full\.$/);
    expect(screen.queryByText(/saved in this browser/i)).not.toBeInTheDocument();
    expect(replayLibraryStore.getState().owners.guest?.entries[0]?.fingerprint).toBe(fingerprint);
    expect(createReplayLibraryStore().getState().owners.guest).toBeUndefined();
  });

  it.each([
    [STORAGE_KEY, "{bad-json"],
    ["gomoku2d.replay-library.v2", JSON.stringify({ schema_version: 99, owners: {} })],
  ])("blocks saves and preserves unreadable bytes in %s", async (key, raw) => {
    localStorage.setItem(key, raw);
    await setup();
    expect(screen.getByRole("button", { name: "Save replay" })).toBeDisabled();
    expect(screen.getByRole("alert")).toBeVisible();
    expect(localStorage.getItem(key)).toBe(raw);
  });

  it("warns about session-only guest copies in the library after a storage failure", async () => {
    const { replayLibraryStore, ReplayLibraryPanel } = await setup();
    vi.spyOn(localStorage, "setItem").mockImplementation(() => { throw new Error("Writes blocked"); });
    await act(() => replayLibraryStore.getState().saveReplay("guest", REPLAY, "saved"));
    cleanup();
    render(<MemoryRouter><ReplayLibraryPanel /></MemoryRouter>);

    expect(screen.getByText(/guest copies last only/i)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/^Unable to save changes on this device\.$/);
    expect(screen.getByText(/reload or close (?:this|the) tab/i)).toBeInTheDocument();
    expect(screen.queryByText(/guest replays stay in this browser/i)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Replay “/ })).toBeInTheDocument();
  });

  it("keeps an unconfirmed account save session-only when local storage and cloud saving fail", async () => {
    const { replayLibraryStore, replayLibrarySync } = await setup(true);
    vi.spyOn(localStorage, "setItem").mockImplementation(() => { throw new Error("Writes blocked"); });
    sharing.savePrivateLibrary.mockRejectedValue(new Error("Offline"));
    fireEvent.click(screen.getByRole("button", { name: "Save replay" }));

    expect(await screen.findByRole("button", { name: "Saved for this session" })).toBeDisabled();
    expect(await screen.findByText(/account sync hasn’t been confirmed/i)).toBeInTheDocument();
    expect(screen.getByText(/reload or close (?:this|the) tab/i)).toBeInTheDocument();
    expect(screen.queryByText(/saved to your account/i)).not.toBeInTheDocument();
    await waitFor(() => expect(replayLibrarySync.store.getState().users["library-reader"]?.status).toBe("error"));
    expect(replayLibraryStore.getState().owners["user:library-reader"]?.dirty).toBe(true);
  });

  it("confirms a successful cloud save even when the device cache is unavailable", async () => {
    await setup(true);
    vi.spyOn(localStorage, "setItem").mockImplementation(() => { throw new Error("Writes blocked"); });
    sharing.savePrivateLibrary.mockImplementation(async (uid, entries) => ({
      uid, entries, revision: 1, updatedAt: "2026-10-21T00:00:00.000Z",
    }));
    fireEvent.click(screen.getByRole("button", { name: "Save replay" }));

    expect(await screen.findByText(/saved to your account/i)).toBeInTheDocument();
    expect(screen.getByText(/browser couldn’t save a copy/i)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Keep the replay link.");
    expect(screen.getByRole("button", { name: "Saved replay" })).toBeDisabled();
    expect(screen.queryByText(/saved in this tab only/i)).not.toBeInTheDocument();
    expect(sharing.savePrivateLibrary).toHaveBeenCalledOnce();
  });

  it("only shows an empty account list after a successful read, including on retry", async () => {
    const { ReplayLibraryPanel } = await setup(true);
    cleanup();
    sharing.loadPrivateLibrary.mockRejectedValueOnce(new Error("Offline"));
    render(<MemoryRouter><ReplayLibraryPanel /></MemoryRouter>);
    expect(screen.getByText("Loading saved replays…")).toBeInTheDocument();
    expect(screen.queryByText("No saved replays yet.")).not.toBeInTheDocument();
    expect(await screen.findByText(/We couldn’t confirm your account replays/)).toBeInTheDocument();
    expect(screen.queryByText("No saved replays yet.")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reload cloud library" }));
    expect(await screen.findByText("No saved replays yet.")).toBeInTheDocument();
    expect(screen.getByText("Saved replays synced.")).toBeInTheDocument();
  });

  it("keeps ordinary sync and guest import disabled while a failed reload still needs review", async () => {
    const { replayLibraryStore, replayLibrarySync, ReplayLibraryPanel } = await setup(true);
    await act(async () => {
      await replayLibraryStore.getState().saveReplay("guest", REPLAY, "saved");
      await replayLibraryStore.getState().saveReplay("user:library-reader", REPLAY, "saved");
      replayLibrarySync.acceptCleared("library-reader", {
        uid: "library-reader", revision: 9, entries: [], updatedAt: "2026-10-22T00:00:00.000Z",
      });
    });
    sharing.loadPrivateLibrary.mockRejectedValue(new Error("Offline"));
    cleanup();
    render(<MemoryRouter><ReplayLibraryPanel /></MemoryRouter>);

    expect(await screen.findByRole("alert")).toHaveTextContent("Offline");
    await waitFor(() => expect(screen.getByRole("button", { name: "Reload cloud library" })).toBeEnabled());
    expect(screen.getByRole("button", { name: "Sync saved replays" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Copy guest replays to account (1)" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Use account list" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Review merge" })).toBeEnabled();
    expect(sharing.savePrivateLibrary).not.toHaveBeenCalled();
  });
});
