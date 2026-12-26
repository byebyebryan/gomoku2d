# Gomoku2D v0.8.2 release record

Published December 25, 2026 (Pacific). In
[老程的五子棋](https://gomoku2d.byebyebryan.com/?lang=laocheng),
play a move, wait for the bot and undo the opening. In the
[Guide examples](https://gomoku2d.byebyebryan.com/guide/?lang=laocheng#examples),
open “白棋怎么赢？” and step back and forward once. 老程 has a different
reply for each. The link opens 老程 for one visit. Choose 老程 on Home
or in Settings to keep that preference.

[GitHub Release](https://github.com/byebyebryan/gomoku2d/releases/tag/v0.8.2) · [Changelog](../../CHANGELOG.md#082---2026-12-25) ·
[Served manifest](v0_8_2_release_manifest.json)

## Source and checks

Annotated tag `v0.8.2` (object `3bb5305252bff6d17b1a04ea33d8c40343c639c2`) points to
[`2b7286bb93121f48ab964385a40250a7b61533d5`](https://github.com/byebyebryan/gomoku2d/commit/2b7286bb93121f48ab964385a40250a7b61533d5).
The [release workflow](https://github.com/byebyebryan/gomoku2d/actions/runs/51886527164) published *v0.8.2 — 老程的五子棋*
at `2026-12-26T02:52:03Z`. The title and body of the latest public release
matched the tagged changelog. GitHub release immutability was disabled.

- [CI on the tagged commit](https://github.com/byebyebryan/gomoku2d/actions/runs/51883135480) passed 364 Rust tests, 679 web unit
  tests, 50 tooling checks, 5 release checks and 51 Firestore rules tests.
- Browser journeys passed 522 checks. Chromium ran three WebGL
  pixel checks that Firefox and WebKit skipped. All three engines
  exercised Canvas. Auth and Firestore emulators passed 78 journeys
  and 45 repeated conflict, account and reset checks.
- Production npm and Cargo audits reported zero vulnerabilities. Both
  web lockfiles gave the same full npm audit on release day. The 19
  development findings included one critical (`cross-spawn`) and three
  high (`parse5`, `tar`, `ws`). Cargo flagged four previously yanked
  versions (`pin-project-lite` 0.2.18 and `serde`, `serde_core` and
  `serde_derive` 1.0.229).
- A fresh depth-four run of the 192 curated replays, scanning up to
  64 plies per game, matched the published report apart from build
  provenance and timings. Both report JSON files kept their original
  clean source records.

## Board and replay checks

The [winning-move regression](../../gomoku-web/playtests/shared_replay.spec.ts)
uses a 38-stone position. On the site before deployment, all 187
empty intersections carried a mark. There were 181 counters, five
defenses against threes and one win. On the updated site, Chromium,
Firefox and WebKit each found only M4. Playing it won for Black on
move 39.

In a second position Black could win at A5 or F5. White could win at
G1 or G6. Each engine checked all four moves in English, 中文 and 老程.
The accessible grid identified the two Black wins and named White's
two winning points. Playing either Black win ended the game. Blocking
only one end let White win at the other. A Renju test also kept an
illegal block marked as forbidden.

The [voice and focus checks](../../gomoku-web/playtests/laocheng.spec.ts)
cover repeated undo, deliberate stepping, seeking, playback and mixed
keyboard and pointer input. A keyboard step that disables the active
button returns focus to the timeline. A mouse click or tap keeps its
own focus behavior.

## A failure caught before tagging

The [first CI run](https://github.com/byebyebryan/gomoku2d/actions/runs/51880374863)
on `4fb287c` exposed a short-window issue in WebKit. At 1366 × 480
with doubled root text, a guest scrolled to a game while the browser
checked the account. When totals replaced the temporary notice,
the panel scrolled back 70 px. Only 20% of the Chinese replay button
remained visible.

The [regression test](../../gomoku-web/playtests/profile.spec.ts)
delays the optional sign-in script until the game is in view. All six
WebKit runs on the earlier layout failed across English, 中文 and 老程.
The short record panel now reserves space for the totals and pins the
table header and list to their grid rows during the change. All 45
repeats on the fixed production build passed, five per language in each
of three engines. The test checks 99% visibility both before and after
the account check, then opens the game, returns and opens it again by
keyboard.

A separate placement check reached the center of the first record in
all 828 cases covering 23 desktop sizes, normal and doubled root text,
three languages, two tabs (My games and Saved replays) and three engines.

## Production verification

The [Pages workflow](https://github.com/byebyebryan/gomoku2d/actions/runs/51886527140) deployed artifact `17888360718` as
deployment `8854766877`. All 627 files (23,601,771 payload bytes) and 44
direct routes matched the public domain with HTTP 200 and identical
SHA-256 hashes. The 427 lab, history, design review and social image
files matched 0.8.1. The sitemap and canonical links covered nine
public pages. The remaining 35 routes and the 404 fallback were marked
`noindex,nofollow`.

An independent build from the release commit reproduced all 627 files,
including the new Wasm engine. It used the official Rust 1.101.0
toolchain with the `wasm32-unknown-unknown` target, the runner’s Cargo
path (`/home/runner/.cargo`), wasm-pack 0.15.1, Binaryen 130, Node 24,
`npm ci` and the Pages build settings. Repeating the build of the
previous deployment with Rust 1.100.1 reproduced its Wasm too. The native development
build used different tool paths and produced different Wasm bytes.

| Artifact | SHA-256 |
|---|---|
| GitHub download | `0f451f38a50d007fc580440a50aecd824852e08c7deae0b3672604af364d9eed` |
| Pages archive | `fa1819e441dcff8a857493c798103c391a43ba64bdf1fca214343de4899f1d8c` |
| Wasm | `1aa6ce049d640799c32359f8239260e805e60fbb0c8a3bba10a9d0f6af254927` |

A parallel verification pass triggered GitHub Pages rate limiting
(HTTP 429). We stopped the batch and let the limit clear. On the
rerun a single test worker passed 213 selected checks across
Chromium, Firefox and WebKit. Documents loaded from the live site.
The harness reused static assets under `/assets/` after fetching them
from the public origin and checking their SHA-256 hashes against
the deployment. Standalone Chrome also checked the language link,
example, both winning positions and the short record panel directly
without this shared cache.

- The [story on Home](https://gomoku2d.byebyebryan.com/?lang=laocheng)
  linked to the passage in [《三条船》](https://yupu.byebyebryan.com/santiaochuan.html#p240).
  老程 responded once to the opening undo and once to stepping back
  and forward in the first example. Neither reply appeared twice.
  Continuing at move 27 and playing F11 won for White. Each engine
  exercised desktop and emulated touch layouts.
- A guest played the bot to a finish, opened analysis, refreshed the
  private replay, stepped back and finished again. Both games appeared
  in My games. Returning to the list restored keyboard focus at
  1366 × 480 with doubled root text. A saved private title and two-line
  note survived a refresh. Direct private replay requests returned
  HTTP 404 and the Pages fallback reopened the corresponding board.
- A language link left the saved preference untouched. The temporary
  language message gave way to the storage warning on a failed save.
  Retrying and resetting the preference both worked. All 72 checks of
  Rules, Settings, Privacy and Terms at 320 px fit horizontally across
  three engines, three language choices and two root text sizes.
- Tests intercepted the anonymous counters in the browser. Only Home,
  Guide, Rules, the developer overview and the first legal move in a
  new game generated their expected codes. Undoing and replaying the
  opening or continuing an example did not add a start. Global Privacy
  Control and Do Not Track each suppressed all five codes. This checked
  client behavior without sending test events to the collector.

## Upgrades and recovery

The release before 0.8.2 was [0.8.1](v0_8_1_release.md) at
`796a2075593b2fe036cf41d54c2f28a73a8bc8cf`. The most recent
[Pages deployment before tagging](https://github.com/byebyebryan/gomoku2d/actions/runs/51240541127)
was from `main` at `91f09eee439b05944c150bc441566fd87bdcfef6`.
Its 625 files and 44 direct routes matched the live site before publication.

On a single local origin, all three engines carried a guest profile,
private title, two-line note and the same move-27 share link from 0.8.0
through 0.8.1 and the intervening deployment to the published 0.8.2
artifact. The previous release reopened a continuation made in 0.8.2.
Returning to 0.8.2 restored the saved 老程 choice.

A second test used a cached replay with a missed win at F5. The old
analysis marked 217 counters. After the upgrade the first open
recomputed analysis with schema 22 and cache version 3. It showed the
missed win and zero counters. A second open reused that analysis.
Rollback and re-upgrade preserved the saved library and match history
byte for byte in each engine at both 390 and 1440 px.

| Firestore release pointer | Ruleset ID in `gomoku2d` |
|---|---|
| Before tagging | `baf45f61-e154-4e78-97c5-a5a6f29b9c1c` |
| Verified after publication | `7f099047-cea7-41c7-a28f-a2a536c95a61` |

The [rules workflow](https://github.com/byebyebryan/gomoku2d/actions/runs/51886527197) activated a new ruleset.
Direct checks before and after found the tagged source SHA-256
`430c9c56dd1bc63e26d206b840b513933cf9331864cafd1ebe16928d6abde95c`, all nine declared field exemptions and unchanged
field and composite index lists. No data migration was required.
[Recovery procedure](../reference/ops/release.md#recovery)

## Acceptance limits

WebKit can report a worker load error if the browser reloads the
document as soon as the move counter appears. A local stress run
recorded four such errors during 24 reloads of this build. The preceding
deployment also logged errors during reload. All 48 attempts reopened
at move 28, completed analysis and showed White's forced win at move 27.
On the public site, ten rapid in-app round trips per browser between the
example and Profile finished without a page error.

All production browser checks used guest sessions. The Google sign-in
entry was visible. Real consent, two-device sync and reset, real public
profile publication, physical touch and Chinese input, human screen-reader
use, native browser zoom, lower-powered devices and novice feedback keep
the [existing deferrals](reconciliation_2026_10/README.md#deferred-acceptance).
The site still serves developer pages and policy text in English.
