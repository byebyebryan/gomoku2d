import assert from "node:assert/strict";
import { test } from "node:test";
import worker from "./worker.mjs";

const host = "gomoku2d-rc.byebyebryan.com";
const root = "https://" + host;
const engine = "/assets/engine-1234abcd.wasm";
const binary = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]);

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
