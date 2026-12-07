# Gomoku2D v0.7.1 release record

Published December 7, 2026. Move numbers fit the existing stones, Replay
Analysis shows the full desktop verdict, and the Visuals reference makes
it easier to find icons and understand where sprites appear in play.
[Play](https://gomoku2d.byebyebryan.com/) ·
[GitHub Release](https://github.com/byebyebryan/gomoku2d/releases/tag/v0.7.1) ·
[Changelog](../../CHANGELOG.md#071---2026-12-07)

## Source and CI

- Annotated tag `v0.7.1` is object `aa5e11cb2296cc653e7cc7e0bc49ed7e20fa65cb`.
  It resolves to `10f08b07ea01b6523485a4a86b71db18bc5a9364`. GitHub's
  repository-wide immutable release setting is disabled.
- CI on the tagged commit passed 354 Rust tests, 611 web unit tests, 50 tool
  checks, five release validator checks, and 51 rules tests.
  The browser matrix passed 333 checks, with six Chromium-only WebGL cases
  skipped on Firefox and WebKit. Auth and Firestore emulators passed 75
  journeys and 45 repeated race checks.
  [CI run](https://github.com/byebyebryan/gomoku2d/actions/runs/47913228605)
- Local checks covered the locked Wasm and web build, release validation,
  Rust formatting and strict Clippy, web typechecking, 354 Rust tests,
  611 web unit tests, 50 tool tests, and 21 focused browser checks across
  Chromium, Firefox, and WebKit.
- The production npm audit found zero vulnerabilities. Cargo audit found
  zero vulnerabilities and reported one allowed warning for the yanked
  `pin-project-lite 0.2.18`.

## Production verification

The tagged GitHub Release, Pages, and Firestore workflows succeeded. Pages
deployment `8360390369` serves artifact `16104645980`. All 614 files
(23,419,850 payload bytes) and 44 direct route URLs matched the artifact.
[Release workflow](https://github.com/byebyebryan/gomoku2d/actions/runs/47918210893) ·
[Pages workflow](https://github.com/byebyebryan/gomoku2d/actions/runs/47918210994) ·
[Served manifest](v0_7_1_release_manifest.json)

Twenty-seven production checks passed in fresh guest contexts across
Chromium, Firefox, and WebKit. They covered Home and direct entry, the local
bot and settings, portable Guide replays, move-number fit, Replay verdicts
and playback controls, and the Visuals inspectors. The finish check branched
from move 27 of the released Guide example, played the winning move, reopened
the analysis after reload, and found one game in My games.

## Firestore and recovery

| Action | Ruleset ID in `gomoku2d` |
|---|---|
| Before tagging | `6ab99d4e-c7a0-429d-8d0a-e12983b52a68` |
| Verified after publication | `db0bddbe-fe9d-4882-b3f7-17bd0ca92ac6` |

Independent readback matched the tagged rules SHA-256
`430c9c56dd1bc63e26d206b840b513933cf9331864cafd1ebe16928d6abde95c`.
All nine declared single-field exemptions matched. The before and after
readbacks matched for all field overrides and composite indexes.
[Rules workflow](https://github.com/byebyebryan/gomoku2d/actions/runs/47918210860)

The compatible web recovery point is `v0.7.0` at
`ecb44b2af9a90da3784b0e72692a37552e9b7a37`.
[Recovery runbook](../reference/ops/release.md#recovery)

## Acceptance limits

Production checks used fresh guest contexts and confirmed the enabled sign-in
entry point. The signed-in account round trip, first-time Google consent,
new public-profile setup, physical touch and software keyboard, lower-powered
hardware, human screen-reader use, two-device continuity, and novice feedback
retain their previous acceptance limits. The Settings follow-up at 200% text
remains outside this release.
[Refinement and acceptance record](../working/v0_7_refinement_plan.md) ·
[Deferred manual checks](reconciliation_2026_10/README.md#deferred-acceptance)
