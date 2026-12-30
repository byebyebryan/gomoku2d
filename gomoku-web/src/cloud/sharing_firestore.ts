// Firestore references and write sentinels belong behind an async boundary.
// Public reads can arrive before the authentication observer has started.
import { doc, serverTimestamp, type DocumentReference, type Firestore } from "firebase/firestore";

import { getFirebaseClients } from "./firebase.js";
import {
  PRIVATE_LIBRARY_SCHEMA_VERSION,
  SHARING_SCHEMA_VERSION,
  SharingDataError,
  type PublicCatalogEntry,
  type PublicCatalogPageCounts,
  type SharingFirestoreOptions,
  type SharingPageId,
} from "./sharing_common.js";

export { doc, getDocFromServer, runTransaction, serverTimestamp } from "firebase/firestore";

export function resolveSharingFirestore(options: SharingFirestoreOptions = {}): Firestore {
  const firestore = options.firestore ?? getFirebaseClients()?.firestore;
  if (!firestore) {
    throw new SharingDataError("Sharing is not configured for this build.");
  }
  return firestore;
}

export function publicProfileRef(firestore: Firestore, uid: string): DocumentReference {
  return doc(firestore, "public_profiles", uid);
}

export function catalogPageRef(firestore: Firestore, uid: string, pageId: SharingPageId): DocumentReference {
  return doc(firestore, "public_profiles", uid, "pages", String(pageId));
}

export const EMPTY_CATALOG_PAGE_COUNTS: PublicCatalogPageCounts = [0, 0, 0, 0];

export function newProfileDocument(uid: string, displayName: string, enabled: boolean, generation: number, revision: number) {
  return {
    schema_version: SHARING_SCHEMA_VERSION,
    uid,
    display_name: displayName,
    enabled,
    generation,
    revision,
    updated_at: serverTimestamp(),
    shared_stats: null,
    catalog_page_counts: EMPTY_CATALOG_PAGE_COUNTS,
  };
}

export function updatedProfileDocument(
  current: Record<string, unknown>,
  uid: string,
  displayName: string,
  enabled: boolean,
  generation: number,
  revision: number,
  overrides: { sharedStats?: unknown; catalogPageCounts?: unknown } = {},
) {
  const document: Record<string, unknown> = {
    ...current,
    schema_version: SHARING_SCHEMA_VERSION,
    uid,
    display_name: displayName,
    enabled,
    generation,
    revision,
    updated_at: serverTimestamp(),
  };
  if (Object.prototype.hasOwnProperty.call(overrides, "sharedStats")) document.shared_stats = overrides.sharedStats;
  if (Object.prototype.hasOwnProperty.call(overrides, "catalogPageCounts")) document.catalog_page_counts = overrides.catalogPageCounts;
  return document;
}

export function pageDocument(generation: number, revision: number, entries: PublicCatalogEntry[]) {
  return {
    schema_version: SHARING_SCHEMA_VERSION,
    generation,
    revision,
    updated_at: serverTimestamp(),
    entries,
  };
}

export function emptyPageDocument(generation: number, revision: number) {
  return pageDocument(generation, revision, []);
}

export function privateLibraryRef(firestore: Firestore, uid: string): DocumentReference {
  return doc(firestore, "replay_libraries", uid);
}

export function privateLibraryDocument(uid: string, revision: number, entriesJson: string) {
  return {
    schema_version: PRIVATE_LIBRARY_SCHEMA_VERSION,
    uid,
    revision,
    updated_at: serverTimestamp(),
    entries_json: entriesJson,
  };
}
