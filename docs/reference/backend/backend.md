# Backend

Purpose: document the current backend contract behind the web app.

Firebase owns identity and storage. A
[Cloudflare Worker](sharing_data.md#visitor-reads) reads published profiles
and games for visitors. [P2P multiplayer research](p2p_multiplayer.md)
records a preferred signaling-only backend and browser-owned gameplay, deferred
from v0.6. It is not implemented or deployed. Longer-term authoritative service
ideas remain parked in [`future_cloud_run.md`](future_cloud_run.md).

The released v0.6 line includes public profiles, portable replay links and an
explicitly synced private library. [Sharing data](sharing_data.md) owns the
current schemas and compatibility rules. The [cost guide](../ops/backend_cost.md#selected-v06-sharing-design)
records bounded request shapes. The [v0.6.1](../../archive/v0_6_1_release.md)
and [v0.6.4](../../archive/v0_6_4_release.md) records contain production
deployment and readback evidence. An [earlier account check](../ops/backend_infra.md#v06-sharing-deployment)
covered an existing Google account. The [0.9.1 checks](../../archive/v0_9_1_release.md)
used synthetic records for anonymous visitors.

## Current Deployed Backend

- Firebase Auth for optional Google sign-in.
- Firestore `(default)` in `us-central1`.
- `profiles/{uid}` stores owner-scoped cloud profile, settings, and capped
  private match history.
- `public_profiles/{uid}` stores public identity and optional shared statistics.
  `public_profiles/{uid}/pages/{pageId}` holds the four bounded catalog pages.
  Visitors use one same-origin read path worldwide. Editors, private reads
  and every write still use the Firebase SDK.
- `replay_libraries/{uid}` stores the owner's private replay library. The
  current writer uses schema 2 while legacy schema-1 data remains readable.
- Firestore rules in this repo enforce ownership, schema shape, cooldowns,
  reset barriers, sharing-family constraints, and closed future namespaces.
- No Cloud Run service is deployed.
- Local/casual gameplay, bot moves, tactical hints, and replay analysis run in
  the browser through Rust/WebAssembly.

Operational setup lives in [`backend_infra.md`](../ops/backend_infra.md).
Cost posture lives in [`backend_cost.md`](../ops/backend_cost.md). Persisted
schema details live in [`data_model.md`](data_model.md).

## Trust Lanes

Keep these lanes separate:

| Lane | Authority | Storage | Public/trusted? |
|---|---|---|---|
| Local guest play | Browser | Local storage | No |
| Signed-in casual history | Browser upload, owner-scoped rules | `profiles/{uid}.match_history` | Private only |
| Casual P2P match (deferred research) | Both browsers validate through Rust/Wasm | Local history; optional private continuity | No server-verified result |
| Published replay | Explicit owner publication | Bounded public catalog carrying portable payload | Casual, unverified participant snapshots |
| Trusted online/ranked match | Future server authority | Server-written match record | Yes |

Local play should remain complete without Firebase config. Cloud sign-in extends
continuity; it should not become the default entry gate.

## Identity Model

Three layers:

1. Local profile: browser-managed identity before sign-in.
2. Firebase user: cloud auth identity after sign-in.
3. Gomoku cloud profile: game-owned profile document at `profiles/{uid}`.

Google is the current provider. GitHub can be added later if a product surface
needs it.

## Cloud Profile Shape

The exact schema is versioned in [`data_model.md`](data_model.md). The important
contract:

- profile identity and display name;
- saved bot/rule/hint/touch settings;
- reset barrier;
- capped private replay matches;
- lightweight summaries and archived stats for older history.

Private match history is embedded in the profile document for the current
casual path. Public catalog records are separate from private data and carry
unverified results. A future trusted match service would need its own
server-owned records.

## Promotion Flow

When a local player signs in:

1. Firebase returns a stable `uid`.
2. The app creates or loads `profiles/{uid}`.
3. Existing cloud settings restore once for that sign-in; a new account starts
   from this device's settings. Later device edits upload at the next sync.
   Eligible finished local history is merged into the account snapshot.
4. Imported records keep stable local-origin IDs so retries are idempotent.
5. Local-only history remains local unless explicitly promoted/synced.

## Firestore Rules Contract

Current rules allow owners to read/write their own profile only when the write
matches the expected schema and owner constraints.

Rules also enforce:

- immutable app-owned fields where needed;
- update cooldowns for normal profile snapshots;
- reset-barrier writes for destructive profile reset;
- private match-history caps;
- closed future namespaces until their corresponding designs and rules are
  implemented; the P2P decision alone opens no namespace.

Any change to cloud profile schema should update `data_model.md`, Firestore
rules, and rules tests together.

## v0.6 sharing behavior

`public_profiles/{uid}` carries a separately confirmed name and four fixed catalog
pages, a bounded page-count manifest, and an optional explicitly published
aggregate-statistics snapshot. Stats sharing defaults off and refreshes only
on owner action, with a visible update date. It never exposes provider metadata
or the private profile snapshot.
`replay_libraries/{uid}` carries saved study copies and earlier preview
continuations. New completed continuations use regular played history and totals,
with optional origin metadata retained in the saved match. Fresh shared/public route entry initializes
Auth without loading, promoting or syncing private profile/history/library data.
Explicit Save can load/write the library; public visits load only public records.

Private Reset preserves public identity, stats and publications. Disable
atomically empties the catalog and removes stats; re-enable starts empty with
stats sharing off. Strict revisions
and generations reject stale writes. Delete Cloud first clears all six sharing
records atomically, retaining empty barriers, then performs existing profile
cleanup and signs out. Partial failure stays visible for retry. Copied portable
links keep working independently of the catalog and cannot be recalled.

## Future Backend Boundary

If casual multiplayer is revisited, the preferred backend role is peer
discovery/joining and signaling; moves would travel directly between browsers.
The [deferred P2P research](p2p_multiplayer.md) records this architecture and its
direct-connectivity limitation.

Use Cloud Run only when the browser cannot safely own the action:

- username reservation;
- trusted online match authority;
- trusted replay verification;
- server-side puzzle generation;
- strong bot endpoint if browser wasm is insufficient.

Those designs are tracked in [`future_cloud_run.md`](future_cloud_run.md), not
this current backend contract.
