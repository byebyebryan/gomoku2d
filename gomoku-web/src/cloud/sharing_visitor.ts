// Only /player/ uses this transport. The owner editor reads its own disabled
// profile through sharing_public, and all writes stay on the Firebase SDK.
import { firebaseConfigFromEnv } from "./firebase_config.js";
import {
  PUBLIC_PLAYER_UID_PATTERN,
  SharingDataError,
  assertPageId,
  isRecord,
  parseCatalogPageSnapshot,
  parsePublicProfileSnapshot,
} from "./sharing_common.js";
import { loadCatalogPage, loadPublicProfile } from "./sharing_public.js";

const publicOrigins = new Set([
  "https://gomoku2d.byebyebryan.com",
  "https://gomoku2d-rc.byebyebryan.com",
]);
const maxDocumentBytes = 128 * 1024;

function timestamp(raw: unknown): Date {
  // Firestore returns UTC timestamps with 0, 3, 6 or 9 fractional digits.
  if (typeof raw !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3}(?:\d{3}){0,2})?Z$/.test(raw)) {
    throw new SharingDataError("Invalid public timestamp.");
  }
  const date = new Date(raw);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 19) !== raw.slice(0, 19)) {
    throw new SharingDataError("Invalid public timestamp.");
  }
  return date;
}

async function decode(response: Response, path: string) {
  if (!response.body || Number(response.headers.get("Content-Length")) > maxDocumentBytes) {
    await response.body?.cancel();
    throw new SharingDataError("Invalid public response size.");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let json = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxDocumentBytes) throw new SharingDataError("Public response too large.");
      json += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
  const doc: unknown = JSON.parse(json + decoder.decode());
  if (!isRecord(doc) || doc.path !== path || !isRecord(doc.fields)) {
    throw new SharingDataError("Unexpected public document.");
  }
  const fields = doc.fields;
  fields.updated_at = timestamp(fields.updated_at);
  if (isRecord(fields.shared_stats)) fields.shared_stats.updated_at = timestamp(fields.shared_stats.updated_at);
  return fields;
}

async function readVisitorDocument(uid: string, page?: number) {
  if (!PUBLIC_PLAYER_UID_PATTERN.test(uid)) throw new SharingDataError("Invalid player ID.");
  if (!publicOrigins.has(location.origin) || firebaseConfigFromEnv(import.meta.env)?.projectId !== "gomoku2d") {
    return undefined; // Local, emulator and independently hosted builds keep their configured SDK.
  }
  const path = page === undefined ? uid : uid + "/pages/" + page;
  const response = await fetch("/api/public-profiles/" + path, {
    credentials: "omit", cache: "no-store", redirect: "error", referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(12000),
  });
  const marker = response.headers.get("X-Gomoku-Public");
  const type = response.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase();
  if (response.status === 200 && marker === "1" && type === "application/json") return decode(response, path);
  await response.body?.cancel();
  // Only the static site's HTML 404 means the route itself is absent.
  // A missing or withdrawn document must never trigger an authenticated retry.
  if (response.status === 404 && marker === null && type === "text/html"
    && (response.headers.get("Server")?.toLowerCase() === "github.com" || response.headers.has("X-Gomoku-Build"))) {
    return undefined;
  }
  if (response.status === 403 || response.status === 404) {
    throw Object.assign(new SharingDataError("Public profile unavailable."), { code: "permission-denied" });
  }
  throw new SharingDataError("Could not load public data.");
}

export async function loadVisitorProfile(uid: string) {
  const fields = await readVisitorDocument(uid);
  return fields === undefined ? loadPublicProfile(uid) : parsePublicProfileSnapshot(fields, uid);
}

export async function loadVisitorPage(uid: string, page: number) {
  assertPageId(page);
  const fields = await readVisitorDocument(uid, page);
  return fields === undefined ? loadCatalogPage(uid, page) : parseCatalogPageSnapshot(fields, uid, page);
}
