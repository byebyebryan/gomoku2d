# Sharing and replay library data

This document describes the bounded Firestore projection used by the public
player page and the private replay library. It is separate from the existing
schema-5 `profiles/{uid}` record and its played-match history.

## Public profile and catalog

`public_profiles/{uid}` is the public identity document:

| Field | Contract |
|---|---|
| `schema_version` | `1` |
| `uid` | Owning Firebase UID |
| `display_name` | Enabled: 1–80 Unicode characters and at most 320 UTF-8 bytes. Disabled: empty string. |
| `enabled` | Public page visibility |
| `generation` | Positive monotonic integer, at most 2,147,483,647 |
| `revision` | Positive monotonic integer, at most 2,147,483,647 |
| `updated_at` | Firestore server timestamp |
| `shared_stats` | Optional/null means off. Otherwise exactly `matches`, `wins`, `losses`, `draws`, and `updated_at`; each counter is a nonnegative integer up to 2,147,483,647, `matches` equals the three outcomes combined, and the nested update time is a server timestamp. |
| `catalog_page_counts` | Optional four-entry manifest in storage-page order. Each count is an integer from 0 through 8 and must match the corresponding page's entry count. |

New roots write `shared_stats: null` and `catalog_page_counts: [0, 0, 0, 0]`.
Readers accept legacy roots with only the original required fields and current
roots with either or both known optional fields; other fields are rejected.
Legacy roots without a catalog manifest remain readable. Their first catalog
mutation that adds or removes a publication reads the four page markers,
validates their generations, and writes derived counts with the changed page.
Editing the title or opening of an existing row preserves an absent manifest.
A mismatch between a manifest and its page is an error that requires reload or
repair, not an empty catalog.

The owner can fetch their own document while it is disabled. A visitor can
fetch a known UID only while public sharing is enabled globally and that
profile is enabled. Directory queries are denied. The four fixed documents
`public_profiles/{uid}/pages/{0,1,2,3}` each hold at most eight entries, for a
maximum of 32 publications. Visitors use the manifest to fill logical pages
across empty storage pages and fetch only physical pages needed for the
selected logical page. Legacy roots without a manifest use one bounded read of
all four pages to derive counts. Pages are fetched directly by ID, with no
listener.

Each page entry has exactly `fingerprint`, `payload`, `title`, and `view_ply`.
Fingerprints are 43 base64url characters. Payloads are unpadded base64url and
at most 8,192 ASCII characters. Titles are at most 80 Unicode characters and
320 UTF-8 bytes. `view_ply` is an integer from 0 through 225. The client API
rejects duplicate fingerprints within one page; Firestore rules enforce entry
shape and count, but do not check uniqueness. The portable replay decoder owns
the legality and format checks for payload contents.

Create, visibility changes, and explicit clear operations write the profile
and all four empty page markers atomically. A visibility transition increments
the generation and each page revision. Re-enabling starts with empty pages.
An enabled-name change increments only the root revision and preserves the raw
statistics snapshot, including its exact Firestore timestamp. Catalog mutations
compare the expected root revision, page revision, and generation, then
atomically update both the page and root manifest/revision while preserving
name and statistics. They return both updated snapshots for owner state.
Ordinary catalog updates use two transaction reads and two writes. Initializing
a legacy manifest reads at most five documents (root plus four pages) and
writes two. The rules validate manifest/page agreement, prevent removal of an
existing manifest, and reject page-only writes that would desynchronize it.
Empty page documents are retained; pages and profiles cannot be deleted.

An existing-publication edit preserves the physical page, entry order,
fingerprint and participant snapshots. For legacy rows, the portable payload's
viewing ply (or the finished position when absent) is authoritative. A title-only
edit retains the payload bytes. An opening edit stores the same new move in
`view_ply` and portable `at`, so existing visitors open the expected board.
Previously copied links contain their own portable snapshot and open at their
original move. Metadata edits do not add or remove publications.

Statistics sharing is a separate explicit owner action. `setPublicProfileStats`
compares the expected root revision, advances it, and writes one root document
with a server timestamp; it does not change catalog generation or pages. A
null snapshot opts out and removes public counters. Name and catalog writes
preserve the existing snapshot and update date. Disabling or clearing public
sharing nulls statistics and resets page counts. Deleting the legacy profile
is blocked while a disabled public root still contains statistics.

The `publicSharingEnabled()` Firestore rule helper is the operational switch.
Changing its literal result to `false` blocks visitor reads, new statistics
snapshots, and new enabling or
nonempty publication writes. Owners can still disable and clear their data.

## Private library

`replay_libraries/{uid}` is owner-readable only and has exactly:

| Field | Contract |
|---|---|
| `schema_version` | `1` or `2`. Current writers use `2`. |
| `uid` | Owning Firebase UID |
| `revision` | Positive monotonic integer, at most 2,147,483,647 |
| `updated_at` | Firestore server timestamp |
| `entries_json` | ASCII JSON string, at most 600,000 characters |

The JSON snapshot is an array capped at 64 records. A v1 record has exactly
`fingerprint`, `payload`, `kind` (`saved` or `practice`), and `saved_at` (a
canonical ISO timestamp). V2 adds a required `metadata` object with exactly
`title`, `note` and `opening_ply`. It encodes title and note as canonical,
unpadded base64url of UTF-8. A title holds at most 80 Unicode scalar values and
320 UTF-8 bytes. A note holds at most 280 scalar values and 1,120 bytes. The
opening is `null` for the default finished board or an integer from 0 through
the actual move count. V1 readers in the current app supply empty title/note
and the default opening. The private payload omits portable `at`.

The Firestore rule bounds the opaque bytes. Client validation checks the
record shape, legal replay content and fingerprint before accepting a
reviewed snapshot. A read creates no document. A save replaces the full
snapshot at the expected revision, increments the revision, and writes v2.
The rules allow v1→v1, v1→v2 and v2→v2 at the next revision. Retained empty
markers use `[]` and continue to prevent downgrade after clear. Deploy the
compatible rules before enabling v2 writers and retain them through app
rollback.

The device cache uses `gomoku2d.replay-library.v2`, with a 600,000-byte limit
across guest and cached account buckets. A first durable mutation can copy
the v1 cache into the v2 key. V2 writes compare the expected cache revision
under an origin lock. The contract includes source/target revision binding,
explicit whole-details conflict choices, confirmed restores, and local
presence after Delete Cloud. See the
[replay collection contract](../../working/v0_6_4_replay_collection_contract.md).

New saves use `kind: saved`. The `practice` kind remains readable for completions
created by early v0.6 previews; these appear in the owner's My games and displayed
statistics. New Play From Here completions use regular played-game history and
its existing sync instead of adding private-library entries.

## Visitor reads

On the public game and its candidate, the
[visitor reader](../../../gomoku-web/src/cloud/sharing_visitor.ts) calls
`GET /api/public-profiles/{uid}` and `GET /api/public-profiles/{uid}/pages/{0..3}`.
Each request asks the [Worker](../../../scripts/edge/worker.mjs) for one
document. The Worker fixes the Firestore project and collection. It sends
an [anonymous REST request](https://firebase.google.com/docs/firestore/use-rest-api#authentication_and_authorization)
with no client headers, cookies, redirects or server credential.
Firestore rules enforce visibility and generation on these reads.

The Worker returns `{path, fields}` with only published fields, integer
counters and [UTC timestamp strings](https://firebase.google.com/docs/firestore/reference/rest/v1/Value).
Each side bounds the document at 128 KiB. The browser verifies the path
and applies the existing profile, page and catalog consistency checks.
The upstream fetch uses [no-store](https://developers.cloudflare.com/workers/runtime-apis/fetch/#parameters).
Responses carry `X-Gomoku-Public: 1` and `Cache-Control: private, no-store`.
The current view keeps the pages it has read. A page with a different
generation or entry count invalidates the profile. So does a page with a
newer server timestamp, since each catalog write also updates the root.
An older page can still be current. Drop the name and all cached replay
links until the visitor reloads. A late response after Back can invalidate
only the snapshot that requested it. A transient failure allows a page
retry only if no document in that request revealed a change or a denial.
Cached pages do not poll for updates. Previously copied portable replay
links still open independently.

Denied and absent documents both return an empty JSON object with 404.
A denial during paging clears the visible profile. Network errors,
invalid data and upstream failures do not cause a second read via Firebase.
Only a missing API route (an unmarked HTML 404 from GitHub Pages or the
previous static Worker) selects the SDK fallback. Other hosts, emulators
and independent Firebase projects use their configured SDK directly.
The owner editor keeps the SDK for access to its own disabled profile.

## Client API and operational behavior

`src/cloud/sharing_public.ts` exports `loadPublicProfile`, `loadCatalogPage`,
`setPublicProfile`, `setPublicProfileStats`, `saveCatalogPage`, and
`editPublishedReplay`. Catalog writes return `{ profile, page }` so callers can refresh both root
and page revisions. `src/cloud/sharing_private.ts`
exports `loadPrivateLibrary` and `savePrivateLibrary`. Both accept an optional
injected Firestore instance for tests and use the configured Firebase client
otherwise. Loads use explicit server reads; mutations use transactions and do
all reads before writes. `src/cloud/sharing_lifecycle.ts` exports
`clearSharingData`, which atomically empties all four public pages and the
private library while retaining the public/private revision barriers. A
concurrent write can make the clear's stale revision fail Firestore rules
before the SDK retries its transaction; that failure leaves the concurrent
write and all other documents intact, and the caller can reload and review
before trying again. If a transaction retry does occur, clear also compares
all six documents with its initial read set and aborts on any difference.

No sharing operation is part of gameplay, replay scrubbing, or analysis.
`firestore.indexes.json` exempts the bounded payload fields from automatic
indexing because the application uses direct document reads only.

## Older-client deletion barrier

Deleting `profiles/{uid}` also requires the public identity to be absent or
cleared/disabled, and the private library to be absent or the canonical empty
snapshot. An older client cannot delete only the legacy profile while leaving
new public/private sharing data, then report cloud deletion complete. It receives
a rules error and must reload the current cleanup flow. A never-sharing account
retains its existing delete behavior. The current UI clears sharing first;
partial failures remain retryable. Up to two dependent reads can be billed for
this deletion guard. Older schema-5 writes otherwise remain unchanged.

The checked-in index configuration exempts public `shared_stats` and
`catalog_page_counts` from automatic indexing. The app reads both fields through
the public profile document at the known UID. The
[v0.6.1 release record](../../archive/v0_6_1_release.md#firestore-rules-and-indexes)
records the production readback of those exemptions and the other three sharing
fields.
