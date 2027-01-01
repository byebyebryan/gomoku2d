// Static Assets handles ordinary file hits. The only external reads here
// are anonymous, single-document reads of the published player catalog.
const safe = /^\/[a-zA-Z0-9_@./-]{0,249}$/;
const publicPrefix = "/api/public-profiles/";
const publicDocuments = "projects/gomoku2d/databases/(default)/documents/public_profiles/";
const maxDocumentBytes = 128 * 1024; // Eight 8 KiB replay tokens plus titles and REST framing.

async function readDocument(res) {
  if (!res.body || res.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json"
      || Number(res.headers.get("Content-Length")) > maxDocumentBytes) {
    await res.body?.cancel();
    throw Error("Invalid public response");
  }
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let json = "";
  for await (const chunk of res.body) {
    size += chunk.byteLength;
    if (size > maxDocumentBytes) throw Error("Oversized public response");
    json += decoder.decode(chunk, { stream: true });
  }
  return JSON.parse(json + decoder.decode());
}

// Project only the fields the visitor UI needs. Keep Firestore metadata,
// newly added fields and upstream errors out of responses.
function value(field, type) {
  if (!field || Object.keys(field).length !== 1 || !Object.hasOwn(field, type)) throw Error("Invalid field");
  return field[type];
}

function text(field, type = "stringValue") {
  const raw = value(field, type);
  if (typeof raw !== "string") throw Error("Expected string");
  return raw;
}

function integer(field) {
  const raw = text(field, "integerValue");
  if (!/^(0|[1-9]\d{0,9})$/.test(raw)) throw Error("Invalid counter");
  return Number(raw);
}

function list(field, limit) {
  const array = value(field, "arrayValue");
  if (!array || typeof array !== "object" || Array.isArray(array)
      || Object.keys(array).some((key) => key !== "values")) throw Error("Invalid array value");
  const items = Object.hasOwn(array, "values") ? array.values : [];
  if (!Array.isArray(items) || items.length > limit) throw Error("Invalid list");
  return items;
}

function publishedFields(fields, uid, page) {
  const common = {
    schema_version: integer(fields.schema_version),
    revision: integer(fields.revision),
    generation: integer(fields.generation),
    updated_at: text(fields.updated_at, "timestampValue"),
  };
  if (page !== undefined) {
    const entries = list(fields.entries, 8).map((entry) => {
      const item = value(entry, "mapValue").fields;
      return {
        fingerprint: text(item.fingerprint), title: text(item.title),
        payload: text(item.payload), view_ply: integer(item.view_ply),
      };
    });
    return { ...common, entries };
  }
  if (text(fields.uid) !== uid || value(fields.enabled, "booleanValue") !== true) return null;
  const result = { ...common, uid, enabled: true, display_name: text(fields.display_name) };
  // Older profiles have neither optional field. Their pages are still readable.
  if (Object.hasOwn(fields, "catalog_page_counts")) {
    result.catalog_page_counts = list(fields.catalog_page_counts, 4).map(integer);
  }
  if (Object.hasOwn(fields, "shared_stats")) {
    if (fields.shared_stats?.nullValue === null) {
      value(fields.shared_stats, "nullValue");
      return result;
    }
    const stats = value(fields.shared_stats, "mapValue").fields;
    result.shared_stats = {
      matches: integer(stats.matches), wins: integer(stats.wins), losses: integer(stats.losses),
      draws: integer(stats.draws), updated_at: text(stats.updated_at, "timestampValue"),
    };
  }
  return result;
}

async function publicRead(request, url, releaseHeaders) {
  const headers = {
    ...releaseHeaders,
    "Cache-Control": "private, no-store",
    "Content-Type": "application/json; charset=utf-8",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Robots-Tag": "noindex, nofollow, noarchive",
    "X-Gomoku-Public": "1",
  };
  const send = (status, body = {}) =>
    new Response(request.method === "HEAD" ? null : JSON.stringify(body), { status, headers });
  if (request.method !== "GET") {
    headers.Allow = "GET";
    return send(405);
  }
  const path = url.pathname.slice(publicPrefix.length);
  const match = /^([A-Za-z0-9_-]{1,128})(?:\/pages\/([0-3]))?$/.exec(path);
  if (!match || url.href !== url.origin + url.pathname || request.body) return send(404);
  const name = publicDocuments + path;
  try {
    // Do not pass through cookies, tokens, conditional headers or redirects.
    // Anonymous REST gets use the same public visibility rules as Firestore clients.
    const result = await fetch("https://firestore.googleapis.com/v1/" + name, {
      headers: { Accept: "application/json" },
      credentials: "omit", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(9000),
    });
    if (result.status !== 200) {
      await result.body?.cancel();
      return send(result.status === 403 || result.status === 404 ? 404 : 502);
    }
    const doc = await readDocument(result);
    if (doc.name !== name) return send(502);
    const fields = publishedFields(doc.fields, match[1], match[2]);
    return fields ? send(200, { path, fields }) : send(404);
  } catch {
    return send(502);
  }
}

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
    if (path.startsWith(publicPrefix) && url.protocol === "https:") return publicRead(request, url, headers);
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
