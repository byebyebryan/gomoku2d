// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { loadVisitorPage, loadVisitorProfile } from "./sharing_visitor";

const sdk = vi.hoisted(() => ({
  loadPublicProfile: vi.fn(),
  loadCatalogPage: vi.fn(),
}));
vi.mock("./sharing_public", () => sdk);

const uid = "P_1-2";
const stamp = "2027-01-01T12:34:56.123456Z";
const common = { schema_version: 1, generation: 3, revision: 4, updated_at: stamp };
const root = { ...common, uid, enabled: true, display_name: "棋友" };
const get = vi.fn<typeof fetch>();
const production = "https://gomoku2d.byebyebryan.com";
const preview = "https://gomoku2d-rc.byebyebryan.com";
const marker = { "X-Gomoku-Public": "1" };

function reply(fields: unknown, path = uid) {
  return Response.json({ path, fields }, { headers: marker });
}

beforeEach(() => {
  for (const name of ["API_KEY", "APP_ID", "AUTH_DOMAIN", "MESSAGING_SENDER_ID", "STORAGE_BUCKET"]) {
    vi.stubEnv("VITE_FIREBASE_" + name, "example");
  }
  vi.stubEnv("VITE_FIREBASE_PROJECT_ID", "gomoku2d");
  vi.stubGlobal("location", new URL(production + "/player/?id=" + uid));
  vi.stubGlobal("fetch", get);
  sdk.loadPublicProfile.mockResolvedValue(null);
  sdk.loadCatalogPage.mockResolvedValue(null);
});

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("anonymous public profile reads", () => {
  it.each([production, preview])("reads snapshots without cookies, account headers or a referring URL on %s", async (origin) => {
    vi.stubGlobal("location", new URL(origin));
    const shared_stats = { matches: 2, wins: 1, losses: 1, draws: 0, updated_at: stamp };
    get.mockResolvedValueOnce(reply({ ...root, shared_stats, catalog_page_counts: [0, 0, 0, 8] }));
    const profile = await loadVisitorProfile(uid);
    expect(profile).toMatchObject({
      uid, displayName: "棋友", generation: 3, revision: 4, catalogPageCounts: [0, 0, 0, 8],
      updatedAt: "2027-01-01T12:34:56.123Z", sharedStats: { matches: 2, updatedAt: "2027-01-01T12:34:56.123Z" },
    });
    const entries = Array.from({ length: 8 }, (_, n) => ({
      title: "棋".repeat(80), view_ply: n, payload: "a".repeat(8192), fingerprint: String(n).repeat(43),
    }));
    get.mockResolvedValueOnce(reply({ ...common, entries }, uid + "/pages/3"));
    expect(await loadVisitorPage(uid, 3)).toMatchObject({ uid, pageId: 3, generation: 3, entries });
    expect(get.mock.calls.map(([path]) => path)).toEqual([
      "/api/public-profiles/" + uid, "/api/public-profiles/" + uid + "/pages/3",
    ]);
    for (const [, options] of get.mock.calls) {
      expect(options).toEqual({
        credentials: "omit", cache: "no-store", redirect: "error",
        referrerPolicy: "no-referrer", signal: expect.any(AbortSignal),
      });
    }
    expect(sdk.loadPublicProfile).not.toHaveBeenCalled();
    expect(sdk.loadCatalogPage).not.toHaveBeenCalled();
  });

  it("preserves legacy roots, empty pages and explicit null statistics", async () => {
    get.mockResolvedValueOnce(reply({ ...root, shared_stats: null }));
    expect(await loadVisitorProfile(uid)).toMatchObject({ catalogPageCounts: null, sharedStats: null });
    get.mockResolvedValueOnce(reply({ ...common, entries: [] }, uid + "/pages/0"));
    expect(await loadVisitorPage(uid, 0)).toMatchObject({ entries: [] });
  });

  it("rejects unexpected IDs, timestamps, counts, page numbers and entry data", async () => {
    for (const fields of [
      { ...root, uid: "another" }, { ...root, updated_at: 0 }, { ...root, updated_at: "2027-02-30T00:00:00Z" },
      { ...root, catalog_page_counts: [1, 0, 0, 9] }, { ...root, shared_stats: { matches: 1 } },
    ]) {
      get.mockResolvedValueOnce(reply(fields));
      await expect(loadVisitorProfile(uid)).rejects.toThrow();
    }
    get.mockResolvedValueOnce(reply({ ...common, entries: [] }, "another/pages/0"));
    await expect(loadVisitorPage(uid, 0)).rejects.toThrow();
    get.mockResolvedValueOnce(reply({ ...common, entries: [{ payload: "bad" }] }, uid + "/pages/1"));
    await expect(loadVisitorPage(uid, 1)).rejects.toThrow();
    await expect(loadVisitorProfile("abc/def")).rejects.toThrow();
    await expect(loadVisitorPage(uid, 4)).rejects.toThrow();
    expect(get).toHaveBeenCalledTimes(7);
    expect(sdk.loadPublicProfile).not.toHaveBeenCalled();
    expect(sdk.loadCatalogPage).not.toHaveBeenCalled();
  });

  it("falls back only for the unmarked HTML 404 from Pages or the prior static Worker", async () => {
    for (const [key, value] of [["Server", "GitHub.com"], ["X-Gomoku-Build", "old-tree"]]) {
      get.mockImplementation(async () => new Response("<html/>", {
        status: 404, headers: { "Content-Type": "text/html; charset=utf-8", [key]: value },
      }));
      await loadVisitorProfile(uid);
      await loadVisitorPage(uid, 1);
    }
    expect(sdk.loadPublicProfile.mock.calls).toEqual([[uid], [uid]]);
    expect(sdk.loadCatalogPage.mock.calls).toEqual([[uid, 1], [uid, 1]]);
  });

  it("clears the visible profile on a denial, even midway through reading the catalog", async () => {
    for (const status of [404, 403]) {
      for (const headers of [marker, {}, { ...marker, "Content-Type": "text/html", Server: "GitHub.com" }]) {
        get.mockImplementation(async () => new Response("{}", { status, headers }));
        await expect(loadVisitorProfile(uid)).rejects.toMatchObject({ code: "permission-denied" });
        await expect(loadVisitorPage(uid, 0)).rejects.toMatchObject({ code: "permission-denied" });
      }
    }
    expect(sdk.loadPublicProfile).not.toHaveBeenCalled();
    expect(sdk.loadCatalogPage).not.toHaveBeenCalled();
  });

  it("never switches to the SDK on an invalid reply, network failure or timeout", async () => {
    let cancelled = false;
    const stream = new ReadableStream({
      pull(controller) { controller.enqueue(new Uint8Array(65_537)); },
      cancel() { cancelled = true; },
    });
    for (const response of [
      new Response("upstream", { status: 502, headers: marker }),
      new Response("{}", { headers: marker }), Response.json({ path: uid, fields: root }),
      Response.json({ path: uid, fields: root }, { headers: { ...marker, "Content-Length": "900000" } }),
      new Response("{", { headers: { ...marker, "Content-Type": "application/json" } }),
      new Response(stream, { headers: { ...marker, "Content-Type": "application/json" } }),
    ]) {
      get.mockResolvedValueOnce(response);
      await expect(loadVisitorProfile(uid)).rejects.toThrow();
    }
    expect(cancelled).toBe(true);
    get.mockRejectedValueOnce(new DOMException("timeout", "TimeoutError"));
    await expect(loadVisitorProfile(uid)).rejects.toThrow();
    expect(sdk.loadPublicProfile).not.toHaveBeenCalled();
  });

  it("keeps other hosts, projects and incomplete configurations on their original transport", async () => {
    vi.stubGlobal("location", new URL("https://example.com"));
    await loadVisitorProfile(uid);
    vi.stubGlobal("location", new URL(production));
    vi.stubEnv("VITE_FIREBASE_PROJECT_ID", "demo-local");
    await loadVisitorPage(uid, 3);
    vi.stubEnv("VITE_FIREBASE_PROJECT_ID", "gomoku2d");
    vi.stubEnv("VITE_FIREBASE_API_KEY", "");
    await loadVisitorProfile(uid);
    expect(get).not.toHaveBeenCalled();
    expect(sdk.loadPublicProfile).toHaveBeenCalledTimes(2);
    expect(sdk.loadCatalogPage).toHaveBeenCalledExactlyOnceWith(uid, 3);
  });
});
