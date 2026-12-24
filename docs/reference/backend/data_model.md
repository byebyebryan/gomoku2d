# Data Model

Scope: canonical persisted data shapes for Gomoku2D local and cloud state.

This document is the schema contract for persisted app data. Backend design and
trust boundaries live in [`backend.md`](backend.md); live project setup and
deployed rulesets live in [`backend_infra.md`](../ops/backend_infra.md).

The [sharing-data contract](sharing_data.md) owns the public-profile,
publication and private-library shapes and compatibility rules. For
`replay_libraries/{uid}`, schema v1 remains readable and the current writer uses
schema v2. The [v0.6.1](../../archive/v0_6_1_release.md)
and [v0.6.4](../../archive/v0_6_4_release.md) records contain production
rules/index deployment and readback evidence. Portable replay links use the
independent [portable format v1](../app/portable_replay.md). Existing private
profile schema 5 and saved-match schema 2 remain unchanged.

## Schema Policy

- Every persisted document family with app-managed structure carries an explicit
  `schema_version`.
- Version numbers are monotonically increasing integers.
- A schema change must update writer code, reader/decoder code, Firestore rules,
  tests, and this document in the same slice.
- Stored fields should be either canonical source data or query/display metadata.
  Derived UI details should be reconstructed from canonical data where practical.
- Private client-uploaded records are not trusted for ranked/public claims. They
  are continuity records for the signed-in owner.

## Collections

| Path | Visibility | Writer | Purpose |
|---|---|---|---|
| `profiles/{uid}` | owner read | owner client | Cloud identity, user settings, and capped private match history |
| `profiles/{uid}/matches/{matchId}` | disabled for casual history | server later | Reserved for future server-verified/shareable match records |
| `matches/{matchId}` | participants read | server | Future trusted live match state |
| `public_profiles/{uid}` | known UID, enabled only; owner always | owner client | Independent public name and visibility/revision marker |
| `public_profiles/{uid}/pages/{0..3}` | enabled profile; owner always | owner client | Four bounded catalog pages, eight portable games each |
| `replay_libraries/{uid}` | owner get only | owner client | Separate capped private replay/practice snapshot |
| `replays/{replayId}` | closed | none | Reserved; portable copies need no replay document |

Local profile state is not mirrored one-to-one in Firestore. On sign-in, the app
merges the latest local matches into the signed-in profile's capped
`match_history` snapshot while leaving local copies on-device.

Existing account settings restore once per sign-in before uploads capture the
device setup. A new account initializes from the device; later edits sync at
the next eligible checkpoint. Refreshes within the same sign-in do not replace
unsynced device edits. Active games retain their starting rules/bot setup while
saved setup changes stage the next game.

## `profiles/{uid}`

Current profile documents are owned by the signed-in user.

```ts
type CloudProfileDocument = {
  auth: {
    providers: Array<{
      provider: "google.com" | "github.com";
      display_name: string | null;
      avatar_url: string | null;
    }>;
  };
  created_at: Timestamp;
  display_name: string;
  match_history: {
    replay_matches: SavedMatchV2[]; // newest first, capped at 128
    summary_matches: CloudMatchSummaryV1[]; // next tier, capped at 1024
    archived_stats: CloudArchivedMatchStatsV1;
  };
  reset_at: Timestamp | null;
  schema_version: 5;
  settings: {
    board_hints: {
      evidence: "off" | "on";
      immediate: "off" | "win" | "win_threat";
      imminent: "off" | "threat" | "threat_counter";
    };
    bot_config: BotConfigDocumentV1;
    game_config: {
      ruleset: "freestyle" | "renju";
      opening: "standard"; // future-safe slot for openings such as swap2
    };
    touch_control: "pointer" | "touchpad";
  };
  uid: string;
  updated_at: Timestamp;
  username: string | null;
};
```

Cloud bot config is the Firestore representation of product bot settings. The
browser app maps `extra_pass` to its camelCase in-memory model.

```ts
type BotConfigDocumentV1 =
  | { version: 1; mode: "preset"; preset: "easy" | "normal" | "hard" }
  | {
      version: 1;
      mode: "custom";
      depth: 1 | 3 | 5 | 7;
      width: "full" | 8 | 16;
      scoring: "simple" | "pattern";
      extra_pass: "none" | "corridor_proof";
    };
```

Rules:

- `uid` must match the document ID.
- `created_at` and `username` are app-owned after creation.
- `auth.providers` stores provider-sourced display/avatar metadata without
  copying email into the app profile document.
- `settings.game_config.ruleset` is the user's saved casual rule set.
  `settings.game_config.opening` is currently always `standard` and exists so
  later rule/opening combinations can be added without another top-level field.
- `settings.bot_config` is the saved browser bot preset/custom config.
- `settings.board_hints` and `settings.touch_control` are profile preferences,
  not device-only UI cache, so they sync with the rest of the profile.
- `reset_at` is a reset barrier. When present, local promotion, direct
  sync retry, cloud history load, and active-history resolution ignore matches
  with `saved_at <= reset_at`.
- `schema_version` is always `5`; increments require a writer + rules + reader
  update in the same slice.
- `match_history` is one embedded private-history container, not a set of
  independent record stores. The browser writes a merged snapshot, not one
  document per match.
- `match_history.replay_matches` stores the newest full replay payloads and is
  capped at 128 records.
- `match_history.summary_matches` stores the next private-history tier after a
  record ages out of the full replay window. These records keep summary metadata
  for stats/filtering without retaining every move list, newest first, capped at
  1024 records.
- `match_history.archived_stats` stores aggregate stats for records that age out
  of the summary tier. These three tiers are mutually exclusive retention
  stages for the same match history.
- Once a game is archived, the aggregate no longer has its ID. When merging
  into a cloud history with an archive cutoff, keep the replay and summary IDs
  already recorded by the account. An unmatched incoming game must be newer
  than the cutoff. This includes records whose timestamps use different
  offsets for the same instant. Older unmatched games stay on their device
  and are excluded from the combined totals. This keeps repeated sync from
  counting an archived game again. An older late arrival can still count once
  if it is newer than the cutoff.
- Writer behavior: during local profile promotion, the browser only sends
  `display_name` if the local profile has a custom name and the loaded cloud name
  still matches the provider default. If the local display name is still the
  default `Guest`, the app adopts the provider/cloud display name locally
  instead of overwriting cloud state with `Guest`.
- Firestore rules enforce ownership, shape, write timestamps, and reset-barrier
  movement for profile writes. The browser can leave `reset_at`
  unchanged or set it to the current write's `request.time`; it cannot move the
  barrier backward, remove it, or set an arbitrary timestamp.
- Firestore rules also enforce a 5-minute cooldown between normal profile
  snapshot updates using `updated_at`. Profile changes and match-history
  changes remain local-first and coalesce into the next eligible sync checkpoint.
  Reset-barrier writes can bypass the normal edit cooldown only when they clear
  history and advance `reset_at` inside the constrained reset shape.
- A newly created profile can perform one immediate initial sync while
  `created_at == updated_at`; this lets local profile promotion import settings
  and local history right after sign-in without waiting for the normal cooldown.
- **Reset private data** while signed in writes `reset_at`, resets cloud profile
  display/settings fields to provider/default values, clears every
  `match_history` tier, and clears this device's local/cloud caches.
- **Delete cloud data** deletes `profiles/{uid}`, clears the downloaded history
  and pending history updates for that account in this browser, and signs out.
  The local profile and locally saved games remain in this browser.

### Match History Tiers

`match_history.replay_matches` contains `SavedMatchV2` records. It is the only
cloud tier that can power replay playback directly.

`match_history.summary_matches` contains private, compact summary records
derived from saved matches after they age out of the replay tier. It exists so
stats and future filtering can survive longer than the full replay window
without keeping every move list forever.

```ts
type CloudMatchSummaryV1 = {
  id: string;
  schema_version: 1;
  match_kind: "local_vs_bot" | "local_pvp" | "online_pvp" | "puzzle_challenge";
  ruleset: "freestyle" | "renju";
  opening: "standard";
  side: "black" | "white";
  outcome: "win" | "loss" | "draw";
  opponent: {
    kind: "bot" | "human";
    display_name: string;
    profile_uid: string | null;
    bot_key: string | null;
  };
  move_count: number;
  saved_at: string;
  trust: "local_only" | "client_uploaded" | "server_verified";
};
```

`match_history.archived_stats` carries lifetime aggregates for records evicted
from the summary tier:

```ts
type CloudArchivedMatchStatsV1 = {
  schema_version: 1;
  archived_before: string | null;
  archived_count: number;
  totals: CloudMatchStatsCounter;
  by_ruleset: Record<"freestyle" | "renju", CloudMatchStatsCounter>;
  by_side: Record<"black" | "white", CloudMatchStatsCounter>;
  by_opponent_type: Record<"bot" | "human", CloudMatchStatsCounter>;
};

type CloudMatchStatsCounter = {
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  moves: number;
};
```

## Private Match History

Current casual private history is embedded in
`profiles/{uid}.match_history.replay_matches`.
The old `profiles/{uid}/matches/{matchId}` casual subcollection path is closed
in rules for `v0.3.3`; keep that namespace reserved for future
server-verified/shareable records rather than private browser snapshots.

### Saved Match v2

Current `schema_version: 2` is shared by browser-local history and private
cloud history. Cloud records diverge only in source-specific fields; the core
replay payload and player shape stay aligned across all sources.

```ts
type SavedMatchV2 = {
  id: string;
  schema_version: 2;
  board_size: 15;

  source: "local_history" | "cloud_saved";
  trust: "local_only" | "client_uploaded" | "server_verified";

  match_kind: "local_vs_bot" | "local_pvp" | "online_pvp" | "puzzle_challenge";
  ruleset: "freestyle" | "renju";
  status: "black_won" | "white_won" | "draw";

  move_count: number;
  move_cells: number[];
  undo_floor: number;
  replay_origin?: { source_fingerprint: string; inherited_ply: number };

  player_black: SavedMatchPlayer;
  player_white: SavedMatchPlayer;

  saved_at: string;
};
```

**`cloud_saved`** — local match included in the signed-in profile snapshot:

```ts
type CloudDirectSavedMatchV2 = SavedMatchV2 & {
  id: string; // same as the local match UUID
  source: "cloud_saved";
  trust: "client_uploaded";
};
```

All embedded cloud history records currently use `source: "cloud_saved"` and
`trust: "client_uploaded"`, whether they were first played before or after
sign-in. Human player's `local_profile_id` is always `null`; use `profile_uid`
for cross-device identity matching (see `matchUserSide` in `saved_match.ts`).

```ts
type SavedMatchPlayer = {
  kind: "human" | "bot";
  profile_uid: string | null;
  local_profile_id: string | null;
  bot: SavedMatchBotIdentityV1 | null;
  display_name: string;
};
```

Side is encoded by the field name (`player_black` or `player_white`), not
duplicated inside the player object. `display_name` is a replay snapshot, not
an identity key.

**Identity matching across devices:** Use `matchUserSide(match, { profileUid,
localProfileId })` from `saved_match.ts`. It tries `profile_uid` first (correct
for cloud matches on any device) then falls back to `local_profile_id`
(correct for local-only records). For `cloud_saved` records,
`local_profile_id` is always `null` on the human player — only `profile_uid`
identifies them.

### Bot Identity

Bot participants are not fake users. They carry a bot identity snapshot:

```ts
type SavedMatchBotIdentityV1 = {
  id: "bot";
  version: 1;
  engine: "search_bot";
  config_version: 1;
  config: BotConfigV1;
  label: string;
  lab_spec: string;
};
```

This is intentionally more structured than the current UI needs. Future bot
personalities, benchmark-backed presets, and stronger analysis bots can add new
bot IDs/config versions through an explicit writer, reader, rules, and docs
slice without pretending every bot is the same opponent.

### Move Encoding

`move_cells` is the canonical replay payload.

Each move is encoded as:

```ts
row * board_size + col
```

For the current 15x15 board, valid cell indexes are `0..224`. The array index
derives the rest:

- move number is `index + 1`
- black plays even indexes
- white plays odd indexes

This keeps the high-volume replay payload compact while preserving an ordered,
lossless move history. Human-readable notations such as `A1` can be generated at
the UI/export layer later, but are not the canonical private storage format.

### Derived Fields

Winning cells are not stored in `SavedMatchV2`. For a won match, reconstruct
the board from `move_cells`, then ask the rules/core layer for the winning line
from the final move. This avoids storing redundant derived state that can
disagree with the move history.

`move_count` is stored even though it is derivable from `move_cells.length`
because it is useful summary metadata. Embedded private-history records are
client-uploaded continuity records; Firestore rules validate the top-level
profile snapshot shape and cap rather than every nested replay field.

The 128 full-replay cap plus 1024 summary cap leaves practical room under
Firestore's 1 MiB document limit. Current `SavedMatchV2` sizing estimates put
128 typical 60-move matches around 160 KiB and 128 full-board 225-move matches
around 330 KiB before future schema growth; the summary tier is intentionally
metadata-only so stats can retain a longer window without storing moves.

## Indexing Notes

`match_history`, `match_history.replay_matches`,
`match_history.summary_matches`, and `match_history.archived_stats` are not
queried directly and should not be indexed. The repo-level
`firestore.indexes.json` disables single-field indexes for those embedded
profile history fields.

## Interface language

`gomoku2d.ui-language.v1` stores a browser-only language pack ID.
The base packs use `en` and `zh-Hans`. The 老程 variant stores `laocheng`
and uses the `zh-Hans` locale. A deliberate selection writes the ID.
Choosing **Use browser language** removes only this key. Missing or unrecognized values fall back to browser detection
without a write. A failed change applies in memory until reload. Other open
tabs retain their current selection. Profile reset, sign-out and cloud
deletion leave it alone. Clearing site data removes it.

The preference is outside local and cloud profiles, saved games, libraries,
share URLs and public records. Recorded names, portable aliases and typed
text keep their original values.

## Local Profile History

Current local history lives in browser `localStorage` under
`gomoku2d.local-profile.v5`. The local profile uses the same replay, summary,
and archived-stats retention tiers as the cloud profile:

```ts
type LocalProfileV5 = {
  matchHistory: {
    replayMatches: LocalProfileSavedMatch[]; // newest first, capped at 128
    summaryMatches: CloudMatchSummaryV1[]; // next tier, capped at 1024
    archivedStats: CloudArchivedMatchStatsV1;
  };
  profile: LocalProfileIdentity | null;
  settings: LocalProfileSettings;
};
```

Finished local matches use `SavedMatchV2` with:

- `source: "local_history"`
- `trust: "local_only"`
- `id` equal to the browser-local match ID

```ts
type LocalProfileSavedMatch = SavedMatchV2 & {
  id: string;
  source: "local_history";
  trust: "local_only";
};
```

`gomoku2d.local-profile.v5` is a clean-break key. Older
`gomoku2d.guest-profile.*` and `gomoku2d.local-profile.v*` keys are
intentionally ignored instead of migrated; this is acceptable during the alpha
period because no real user data needs to be preserved yet. If the new key is
missing or malformed, the browser starts a new local profile and empty local
history.

The signed-in cloud-history cache lives under `gomoku2d.cloud-history.v5`.
It is a disposable per-user cache/pending-sync queue, not a canonical data
source. The v5 key intentionally drops older cached cloud-history state so old
pre-profile-snapshot records cannot reappear after the schema pivot.

Cloud profile sync turns canonical local replay records into embedded
`cloud_saved` records by changing `source`, `trust`, and the human player's
`profile_uid`. Local summary records are imported as `client_uploaded` summary
records when possible. Local archived stats are imported only when the target
cloud history is known to be empty and has no reset barrier. At that first
import, retained replay and summary records from the same device can share
the date of its latest archived game. If a reset barrier is present, individual
records must be newer than the barrier before promotion. The device's aggregate
cannot establish that for every game it contains.

Stored cloud aggregates use a canonical UTC cutoff. After reset, a cloud
aggregate whose latest archived game is at or before the barrier, or has no
usable timestamp, contributes no counts. For a legacy cloud aggregate without
a usable cutoff or reset barrier, the last cloud snapshot timestamp provides
a conservative cutoff. An aggregate cannot identify prior duplicate counts
or split a mixture of pre-reset and post-reset records, so these changes do
not attempt a historical recount.

## Replay library and continuations (v0.6)

The cloud library contract and its legacy-v1/current-v2 compatibility are
specified in [Sharing data](sharing_data.md). The current browser cache key is
`gomoku2d.replay-library.v2`; its first durable mutation can copy a v1 cache into
the v2 key. The device cache is capped at 600,000 UTF-8 bytes. Malformed/newer
data is preserved and reported instead of silently overwritten. Persistence
denial leaves a visible in-memory copy; it does not claim reload durability.

Saving a study copy never adds a played game. Completing **Play from here** records
a normal `SavedMatchV2` through existing history, promotion and statistics. Its
optional `replay_origin` contains `source_fingerprint` and `inherited_ply`, with
the latter equal to `undo_floor`. Cloud promotion preserves this optional field;
portable export maps it to the existing `o` origin. Full games omit it. Existing
history and archived totals are retained without guessing missing origins.

Early v0.6 previews stored completions as library entries with `kind: practice`.
These remain readable and appear in the owner's regular My games list and
displayed statistics; they are not copied into device-wide local history.
Saved study copies remain excluded even when their payload has origin metadata.

Reset while signed in clears the account library and this device's account
copies, together with the existing private profile/history/settings/analysis
scope. Guest copies remain separate. Guest reset clears its guest library.
Private reset leaves public identity, explicitly shared statistics and
publications unchanged. The public root may carry a four-page count manifest
and a dated aggregate snapshot (matches, wins, losses, draws); both are separate
from private history. Stats sharing defaults off and updates only by explicit
owner action.

**Delete cloud data** first clears public identity, public pages and the private
cloud library in one transaction. It then clears the account history cache
and pending updates in this browser, deletes the cloud profile and signs out.
Partial failures stay visible for retry. Locally saved games and replay library
copies remain in this browser. Account copies require explicit review before
uploading again. Six empty cloud markers retain revisions without names,
statistics or game payloads. Copied portable URLs cannot be recalled.

## Migration Notes

The profile-v5 pivot is a clean alpha break. It keeps casual cloud history
directly in `profiles/{uid}.match_history`, promotes touch controls and board
hints into synced profile settings, renames `settings.default_rules` to
`settings.game_config`, standardizes saved bot settings as `bot_config`, and bumps
saved matches from v1 to v2 by replacing `variant` with `ruleset` and storing a
resolved SearchBot identity snapshot. Existing alpha Firestore data is safe to
clear/reset instead of migrating, and old local-storage keys are ignored. Future
schema versions should either:

- keep readers backward-compatible for existing versions, or
- run a one-time migration and record it here.
