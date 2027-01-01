import assert from "node:assert/strict";
import { test } from "node:test";
import worker from "./worker.mjs";

const host = "gomoku2d-rc.byebyebryan.com";
const root = "https://" + host;
const engine = "/assets/engine-1234abcd.wasm";
const binary = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]);
const uid = "Player_1-2";
const api = "/api/public-profiles/";
const documents = "projects/gomoku2d/databases/(default)/documents/public_profiles/";
const stamp = "2027-01-01T02:03:04.123456Z";
const int = (n) => ({ integerValue: String(n) });
const str = (s) => ({ stringValue: s });
const array = (values) => ({ arrayValue: values ? { values } : {} });
const common = {
  schema_version: int(1), generation: int(2), revision: int(3), updated_at: { timestampValue: stamp },
};

function profile(extra = {}) {
  return {
    name: documents + uid,
    fields: { ...common, uid: str(uid), enabled: { booleanValue: true }, display_name: str("公开名称"), ...extra },
  };
}

function assertVisitorHeaders(res) {
  assert.equal(res.headers.get("X-Gomoku-Build"), "test-id");
  assert.equal(res.headers.get("X-Gomoku-Public"), "1");
  assert.equal(res.headers.get("Cache-Control"), "private, no-store");
  assert.equal(res.headers.get("Cross-Origin-Resource-Policy"), "same-origin");
  assert.match(res.headers.get("X-Robots-Tag"), /noindex/);
  assert.equal(res.headers.get("Content-Type"), "application/json; charset=utf-8");
  for (const header of ["Set-Cookie", "ETag", "Access-Control-Allow-Origin", "Location", "Last-Modified"]) {
    assert.equal(res.headers.get(header), null);
  }
}

function fixture({ broken = false, size = binary.length } = {}) {
  const fetched = [];
  const env = {
    RELEASE: JSON.stringify({
      hostname: host, headers: { "X-Robots-Tag": "noindex", "X-Gomoku-Build": "test-id" },
      wasm: { [engine]: size },
    }),
    ASSETS: { async fetch(request) {
      fetched.push(request);
      const url = new URL(request.url);
      assert.equal(url.origin, root);
      assert.equal(url.search, "");
      assert.equal(request.headers.has("Authorization"), false);
      assert.equal(request.headers.has("Cookie"), false);
      assert.equal(request.headers.has("Range"), false);
      const headers = { ETag: '"tag"' };
      if (request.headers.get("If-None-Match") === '"tag"') return new Response(null, { status: 304, headers });
      if (url.pathname === engine) return new Response(request.method === "HEAD" ? null : binary, { headers });
      if (["/index.html", "/guide/index.html", "/dir/sub/index.html", ...(broken ? [] : ["/404.html"])].includes(url.pathname)) {
        return new Response(request.method === "HEAD" ? null : url.pathname, { headers });
      }
      return new Response("absent", { status: 404 });
    } },
  };
  return {
    fetched,
    serve: (p, headers = {}, method = "GET") =>
      worker.fetch(new Request(new URL(p, root), { method, headers }), env),
  };
}

test("a visitor can only get one UID or one of its four pages", async (t) => {
  const read = t.mock.method(globalThis, "fetch", () => { throw Error("unexpected upstream"); });
  const { serve, fetched } = fixture();
  for (const suffix of ["", ".", uid + "/", uid + "/pages", uid + "/pages/4", uid + "/pages/-1",
    uid + "/pages/00", uid + "/pages/0/entries", uid + "?query=1", uid + "?",
    "a%2Fb", "x.abc", "_".repeat(129), "https://example.org/"]) {
    const result = await serve(api + suffix);
    assert.equal(result.status, 404, suffix);
    assertVisitorHeaders(result);
    assert.deepEqual(await result.json(), {});
  }
  for (const method of ["POST", "HEAD", "PATCH", "DELETE", "PUT", "OPTIONS"]) {
    const res = await serve(api + uid, {}, method);
    assert.equal(res.status, 405);
    assert.equal(res.headers.get("Allow"), "GET");
    assertVisitorHeaders(res);
    assert.equal(await res.text(), method === "HEAD" ? "" : "{}");
  }
  assert.equal((await serve("https://other.example" + api + uid)).status, 404);
  assert.equal((await serve("http://" + host + api + uid)).status, 308);
  assert.equal(fetched.length, 0);
  assert.equal(read.mock.callCount(), 0);
});

test("public reads use fresh anonymous GETs and expose only published fields", async (t) => {
  const { serve, fetched } = fixture();
  let payload = profile({
    catalog_page_counts: array([int(1), int(0), int(0), int(0)]),
    shared_stats: { mapValue: { fields: {
      matches: int(2), wins: int(2), losses: int(0), draws: int(0),
      updated_at: { timestampValue: stamp }, extra: str("private"),
    } } },
    extra: str("private"),
  });
  const read = t.mock.method(globalThis, "fetch", async () => Response.json(payload, {
    headers: { ETag: '"server"', "Set-Cookie": "session=private", "Cache-Control": "public" },
  }));
  const response = await serve(api + uid, {
    Authorization: "Bearer never-forward", Cookie: "auth=never-forward",
    "If-None-Match": '"old"', Origin: "https://example.org", Range: "bytes=4-20",
  });
  assert.equal(response.status, 200);
  assertVisitorHeaders(response);
  assert.deepEqual(await response.json(), {
    path: uid,
    fields: {
      uid, schema_version: 1, display_name: "公开名称", enabled: true,
      generation: 2, revision: 3, updated_at: stamp, catalog_page_counts: [1, 0, 0, 0],
      shared_stats: { matches: 2, wins: 2, losses: 0, draws: 0, updated_at: stamp },
    },
  });
  for (const [url, options] of read.mock.calls.map((call) => call.arguments)) {
    assert.equal(url, "https://firestore.googleapis.com/v1/" + documents + uid);
    assert.deepEqual(options.headers, { Accept: "application/json" });
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    assert.equal(options.cache, "no-store");
    assert.equal(new Request(url, options).method, "GET");
    assert.ok(options.signal instanceof AbortSignal);
  }
  for (const fields of [{}, { shared_stats: { nullValue: null } }]) {
    payload = profile(fields);
    const legacy = await (await serve(api + uid)).json();
    assert.equal(legacy.fields.display_name, "公开名称");
    assert.equal(legacy.fields.catalog_page_counts, undefined);
    assert.equal(legacy.fields.shared_stats, undefined);
  }
  payload = profile({ enabled: { booleanValue: false } });
  const withdrawn = await serve(api + uid);
  assert.equal(withdrawn.status, 404);
  assert.deepEqual(await withdrawn.json(), {});
  assert.equal(read.mock.callCount(), 4);
  assert.deepEqual(fetched, []);
});

test("all four catalog pages support empty arrays and eight maximum-size tokens", async (t) => {
  const { serve } = fixture();
  const entries = Array.from({ length: 8 }, (_, i) => ({ mapValue: { fields: {
    payload: str("a".repeat(8192)), title: str("棋".repeat(80)), view_ply: int(i),
    fingerprint: str(String(i).repeat(43)), extra: str("private"),
  } } }));
  const read = t.mock.method(globalThis, "fetch", async (url) => {
    const name = url.slice("https://firestore.googleapis.com/v1/".length);
    return Response.json({ name, fields: { ...common, entries: array(name.endsWith("/0") ? undefined : entries) } });
  });
  for (const n of [0, 1, 2, 3]) {
    const path = uid + "/pages/" + n;
    const result = await serve(api + path);
    assert.equal(result.status, 200);
    assertVisitorHeaders(result);
    const data = await result.json();
    assert.equal(data.path, path);
    assert.equal(data.fields.entries.length, n ? 8 : 0);
    if (n) {
      assert.equal(data.fields.entries[7].payload.length, 8192);
      assert.equal(data.fields.entries[7].view_ply, 7);
      assert.equal(data.fields.entries[7].extra, undefined);
    }
    assert.equal(read.mock.calls[n].arguments[0], "https://firestore.googleapis.com/v1/" + documents + path);
  }
});

test("withdrawn and missing documents are indistinguishable, upstream failures stay private", async (t) => {
  const { serve } = fixture();
  const read = t.mock.method(globalThis, "fetch");
  for (const code of [403, 404, 302, 401, 429, 500, 503, 0]) {
    read.mock.mockImplementation(async () => {
      if (!code) throw Error("network failure");
      return new Response("private details", { status: code, headers: { Location: "https://example.org" } });
    });
    for (const path of [uid, uid + "/pages/0"]) {
      const res = await serve(api + path);
      assert.equal(res.status, code === 403 || code === 404 ? 404 : 502);
      assertVisitorHeaders(res);
      assert.deepEqual(await res.json(), {});
    }
  }
});

test("rejects malformed, mismatched and oversized Firestore responses, including chunked data", async (t) => {
  const read = t.mock.method(globalThis, "fetch");
  const { serve } = fixture();
  let cancelled = false;
  const tooLarge = new ReadableStream({
    pull(controller) { controller.enqueue(new Uint8Array(65537)); },
    cancel() { cancelled = true; },
  });
  for (const bad of [
    new Response("html"), new Response("{", { headers: { "Content-Type": "application/json" } }),
    Response.json({ ...profile(), name: documents + "another" }),
    Response.json(profile({ revision: str("1") })),
    Response.json(profile({ generation: { integerValue: "1e2" } })),
    Response.json(profile({ display_name: { stringValue: { private: true } } })),
    Response.json(profile({ catalog_page_counts: array([int(1), int(1), int(0), int(0), int(1)]) })),
    Response.json(profile(), { headers: { "Content-Length": "500000" } }),
    new Response(tooLarge, { headers: { "Content-Type": "application/json" } }),
  ]) {
    read.mock.mockImplementation(async () => bad);
    const result = await serve(api + uid);
    assert.equal(result.status, 502);
    assert.deepEqual(await result.json(), {});
    assertVisitorHeaders(result);
  }
  assert.ok(cancelled);
});

test("serves the checked-in directory entry without forwarding credentials or the query", async () => {
  const { serve, fetched } = fixture();
  const file = await serve("/guide/?lang=zh-Hans", { Cookie: "example=1", Authorization: "Bearer test" });
  assert.equal(file.status, 200);
  assert.equal(await file.text(), "/guide/index.html");
  assert.equal(file.headers.get("X-Robots-Tag"), "noindex");
  assert.equal(fetched.length, 1);
  const head = await serve("/", {}, "HEAD");
  assert.equal(head.status, 200);
  assert.equal(head.body, null);
  const unchanged = await serve("/", { "If-None-Match": '"tag"' });
  assert.equal(unchanged.status, 304);
  assert.equal(unchanged.body, null);
});

test("preserves deep links and the display language, never trusts a redirect host", async () => {
  const { serve, fetched } = fixture();
  const res = await serve("/dir/sub?lang=laocheng&v=1", { "If-None-Match": '"tag"' });
  assert.equal(res.status, 308);
  assert.equal(res.headers.get("Location"), root + "/dir/sub/?lang=laocheng&v=1");
  assert.equal(fetched[0].method, "HEAD");
  assert.equal((await serve("http://" + host + "/?lang=en")).headers.get("Location"), root + "/?lang=en");
  for (const path of ["https://example.org/", "https://" + host + ":8080/", "/.env", "/a//b", "/a%2fb"]) {
    assert.equal((await serve(path)).status, 404);
  }
  assert.equal((await serve("/guide/", {}, "POST")).status, 405);
  assert.equal(fetched.length, 1);
});

test("returns the replay shell with a true 404 status and detects a missing shell", async () => {
  for (const p of ["/replay/portable-demo", "/missing/", "/missing.js"]) {
    const res = await fixture().serve(p);
    assert.equal(res.status, 404);
    assert.equal(await res.text(), "/404.html");
  }
  assert.equal((await fixture({ broken: true }).serve("/missing")).status, 502);
});

test("supports closed, open and suffix Wasm ranges including a conditional range", async () => {
  for (const [spec, from, end] of [["0-1", 0, 2], ["1-4", 1, 5], ["5-99", 5, 8], ["3-", 3, 8], ["-3", 5, 8], ["-99", 0, 8]]) {
    const res = await fixture().serve(engine, { Range: "bytes=" + spec, "If-Range": '"tag"' });
    assert.equal(res.status, 206);
    assert.equal(res.headers.get("Content-Range"), "bytes " + from + "-" + (end - 1) + "/8");
    assert.deepEqual(new Uint8Array(await res.arrayBuffer()), binary.slice(from, end));
  }
  const bad = await fixture({ size: 3 }).serve(engine, { Range: "bytes=0-1" });
  assert.equal(bad.status, 502);
});

test("handles unsatisfiable ranges and falls back to the entire file on a validator mismatch", async () => {
  for (const spec of ["8-", "-0", "6-5"]) {
    const res = await fixture().serve(engine, { Range: "bytes=" + spec });
    assert.equal(res.status, 416);
    assert.equal(res.headers.get("Content-Range"), "bytes */8");
    assert.equal(res.body, null);
  }
  for (const headers of [{}, { Range: "bytes=0-1,4-5" }, { Range: "bytes=0-1", "If-Range": '"other"' },
    { Range: "bytes=0-1", "If-Range": 'W/"tag"' }]) {
    const res = await fixture().serve(engine, headers);
    assert.equal(res.status, 200);
    assert.deepEqual(new Uint8Array(await res.arrayBuffer()), binary);
  }
  const head = await fixture().serve(engine, { Range: "bytes=0-1" }, "HEAD");
  assert.equal(head.status, 200);
  assert.equal(head.body, null);
  assert.equal((await fixture().serve(engine, { "If-None-Match": '"tag"' })).status, 304);
});
