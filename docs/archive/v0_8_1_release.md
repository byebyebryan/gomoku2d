# Gomoku2D v0.8.1 release record

Published December 21, 2026 (Pacific). The Chinese browser title is
“五子棋 — 还是小时候那盘棋。” A link can choose the language for one
visit. Reloading the cleaned URL restores the usual preference.
Copied replays still open in the recipient’s preferred language.

[Play in Chinese](https://gomoku2d.byebyebryan.com/?lang=zh) ·
[Guide in English](https://gomoku2d.byebyebryan.com/guide/?lang=en#examples) ·
[GitHub Release](https://github.com/byebyebryan/gomoku2d/releases/tag/v0.8.1) ·
[Changelog](../../CHANGELOG.md#081---2026-12-21)

## Source and CI

Annotated tag `v0.8.1` (object `a9fde928d7ffc23b60746d463f8000ff77419322`)
points to [`796a2075593b2fe036cf41d54c2f28a73a8bc8cf`](https://github.com/byebyebryan/gomoku2d/commit/796a2075593b2fe036cf41d54c2f28a73a8bc8cf).
The [release workflow](https://github.com/byebyebryan/gomoku2d/actions/runs/50918313816)
published *v0.8.1 — 五子棋 · 还是小时候那盘棋。* at `2026-12-21T22:49:21Z`.
The latest public release matched the title and body derived from the
tagged changelog. GitHub release immutability was disabled.

- [CI on the tagged commit](https://github.com/byebyebryan/gomoku2d/actions/runs/50912332586)
  passed 354 Rust tests, 665 web unit tests, 50 tooling checks, five
  release validation checks and 51 Firestore rules tests.
- The three browser engines passed 453 checks. Three WebGL pixel checks
  ran in Chromium only, accounting for six skips in Firefox and WebKit.
  Auth and Firestore emulators passed 78 journeys and 45 repeated
  conflict, account and reset checks.
- The production npm and Cargo audits reported zero vulnerabilities.
  Cargo reported the same four yanked versions as 0.8.0 (`pin-project-lite`
  0.2.18 and `serde`, `serde_core` and `serde_derive` 1.0.229).
  Both web lockfiles produced identical full npm audit results on
  release day. The 18 development findings included one critical
  (`cross-spawn`) and three high (`parse5`, `tar` and `ws`). Only the application
  version changed in the lockfile.

## Interface checks

In a 1366 × 480 window at twice the root text size, My games could
show a win with no reachable row. When vertical space runs out,
records now scroll with the summary. The
[regression test](../../gomoku-web/playtests/profile.spec.ts)
opens a replay, checks focus and visibility on return and opens it
again with the keyboard. A separate local comparison covered 23 window
sizes, two text sizes, both languages, two tabs and three engines.
After scrolling to the record, a pointer could reach the center of
the button in 516 of 552 cases before the fix and all 552 afterward.

[Emulator case C24](../../gomoku-web/cloudtests/sharing.spec.ts)
covers the public name “白棋 Guest 🎯”. At 320 px with doubled text,
the two-line heading had exposed a sliver of the third line.
The test checks both the full accessible name and the rendered pixels.

## Production verification

The [Pages workflow](https://github.com/byebyebryan/gomoku2d/actions/runs/50918313610)
deployed artifact `17487933518` as deployment `8741389469`.
All 622 files (23,589,414 payload bytes) and 44 direct route URLs
matched the GitHub artifact on the public domain. The 427 lab, history,
design review and social preview files matched 0.8.0.
The published Wasm matched 0.8.0. The local Rust build produced
different bytes. A clean web build of the tagged source with `npm ci`
and the published Wasm reproduced all 622 files byte for byte.
[Served manifest](v0_8_1_release_manifest.json)

| Artifact | SHA-256 |
|---|---|
| GitHub download | `47aac97aa27c52147de78352b3a3c5c069ebee0c591f358817f7e80c610be4b5` |
| Pages archive | `7d0cf26e207f36c311025eb139192c456071edbde9fe6bab2599cb2658704ee4` |

Chromium, Firefox and WebKit each passed 41 selected Playwright checks
and three additional guest journeys on the public site. These covered
the language links, both Guide examples, Chinese accessibility scans,
local play, sharing, profiles, Bot lab and Visuals. All 48 measurements
of Rules, Settings, Privacy and Terms fit a 320 px viewport in both
language settings with normal and doubled root text.

- A new guest played the bot to a finish, opened analysis, refreshed
  the private replay, stepped back one move and finished a second game.
  Both games appeared in My games. Returning to the list at 1366 × 480
  with doubled text restored the focused replay button.
- In the [Chinese example](https://gomoku2d.byebyebryan.com/guide/?lang=zh#examples),
  sharing at move 27 preserved the exact link across a language change.
  A private title and two-line note survived a refresh. Direct private
  replay entry returned HTTP 404 and the Pages fallback reopened the
  board at move 28. Continuing from 27 and playing F11 won for White.
- In 45 further input checks the first stone landed on the chosen
  intersection with a delayed or missing font, a simulated header
  shift or a rotated viewport. These used mouse, emulated touch and
  keyboard input.

## Firestore and recovery

| Point in time | Ruleset ID in `gomoku2d` |
|---|---|
| Before tagging | `4aa8ff7b-a538-4bf8-ae00-5ddfa2a35836` |
| Verified after publication | `baf45f61-e154-4e78-97c5-a5a6f29b9c1c` |

The [rules workflow](https://github.com/byebyebryan/gomoku2d/actions/runs/50918313727)
activated a new ruleset. Before and after publication the active rules
matched the tagged SHA-256
`430c9c56dd1bc63e26d206b840b513933cf9331864cafd1ebe16928d6abde95c`.
All nine declared single-field exemptions matched. The full field and
composite index lists were unchanged.

The previous web release is [0.8.0](v0_8_0_release.md) at
`79ac94d4a00e5a8a05ca84db7c5653f06c018300`.
An isolated same-origin test switched between the two verified builds.
All three engines retained the saved example, language choice, private
title and note, and the exact move-27 link across the upgrade. The older
build reopened the private replay and a continuation created in 0.8.1.
[Recovery procedure](../reference/ops/release.md#recovery)

## Acceptance limits

WebKit sometimes reported `Load failed` from the analysis worker when
a test reloaded the document as soon as the move counter appeared.
This also occurred on 0.8.0. The replay reopened with the expected
position and verdict. Ten rapid in-app round trips per browser between
a replay and Profile on the live site completed without a page error.

Live checks used guest sessions. The Google sign-in entry was visible.
Real consent, two-device sync and reset, real public-profile publication,
physical touch and Chinese input, human screen-reader use, browser zoom,
lower-powered devices and novice feedback retain the
[existing deferrals](reconciliation_2026_10/README.md#deferred-acceptance).
Developer pages and policy text remain in English. 程语 and the notebook
theme remain proposals.
