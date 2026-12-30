// Serve matching files directly from Static Assets. Only directory links,
// unrecognized paths and the explicitly listed Wasm files need this handler.
const safe = /^\/[a-zA-Z0-9_@./-]{0,249}$/;

function response(res, method, headers, status = res.status) {
  const result = new Headers(res.headers);
  for (const [key, value] of Object.entries(headers)) result.set(key, value);
  return new Response(method === "HEAD" ? null : res.body, { status, headers: result });
}

// Workers Static Assets currently answers Range with the entire file. Only
// small, size-checked Wasm binaries can enter this branch.
async function range(request, res, size) {
  if (request.method !== "GET" || res.status !== 200 || !res.body) return res;
  const bytes = /^bytes=(\d{0,15})-(\d{0,15})$/i.exec(request.headers.get("Range") ?? "");
  const validator = request.headers.get("If-Range");
  const headers = new Headers(res.headers);
  headers.set("Accept-Ranges", "bytes");
  if (!bytes || (!bytes[1] && !bytes[2]) ||
      (validator && (validator.startsWith("W/") ||
        (validator !== headers.get("ETag") && validator !== headers.get("Last-Modified"))))) {
    return new Response(res.body, { headers });
  }
  const start = bytes[1] ? Number(bytes[1]) : Math.max(0, size - Number(bytes[2]));
  const end = bytes[1] && bytes[2] ? Math.min(size - 1, Number(bytes[2])) : size - 1;
  headers.delete("Content-Length");
  if (start > end || start >= size) {
    await res.body.cancel();
    headers.set("Content-Range", "bytes */" + size);
    return new Response(null, { status: 416, headers });
  }
  const body = await res.arrayBuffer();
  if (body.byteLength !== size) return new Response(null, { status: 502 });
  headers.delete("Content-Encoding");
  headers.set("Content-Range", "bytes " + start + "-" + end + "/" + size);
  return new Response(body.slice(start, end + 1), { status: 206, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;
    const { hostname, headers, wasm } = JSON.parse(env.RELEASE);
    const empty = (status, extra = {}) => new Response(null, { status, headers: { ...headers, ...extra } });
    if (url.hostname !== hostname || url.port) return empty(404);
    if (method !== "GET" && method !== "HEAD") return empty(405, { Allow: "GET, HEAD" });
    if (url.protocol !== "https:") {
      url.protocol = "https:";
      return empty(308, { Location: url.href });
    }
    if (!safe.test(path) || path.includes("//") || path.includes("/.")) return empty(404);

    // Never use a public origin as a fallback. The binding belongs to this
    // version and cannot re-enter the production route.
    const read = (name, verb = method, conditional = true) => {
      const asset = new URL(name, url.origin);
      const select = new Headers({ "Accept-Encoding": "identity" });
      if (conditional) {
        for (const key of ["If-None-Match", "If-Modified-Since"]) {
          if (request.headers.has(key)) select.set(key, request.headers.get(key));
        }
      }
      return env.ASSETS.fetch(new Request(asset, { method: verb, headers: select, redirect: "manual" }));
    };
    if (Object.hasOwn(wasm, path)) {
      const file = await range(request, await read(path), wasm[path]);
      return response(file, method, headers);
    }
    if (path.endsWith("/")) {
      const page = await read(path + "index.html");
      if (page.status !== 404) return response(page, method, headers);
      await page.body?.cancel();
    } else if (!path.split("/").at(-1).includes(".")) {
      const index = await read(path + "/index.html", "HEAD", false);
      if (index.ok) {
        url.pathname += "/";
        return empty(308, { Location: url.href });
      }
    }
    // Preserve the Pages 404 status and the client-side replay router.
    const page = await read("/404.html", method, false);
    if (!page.ok) return empty(502);
    return response(page, method, headers, 404);
  },
};
