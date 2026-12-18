# Gomoku2D v0.7.2 release record

Published December 18, 2026. Replay Analysis now distinguishes a forced win
from a finished game. The Guide and account pages explain where a
replay opens, who can see it and which copies remain after a reset or deletion.
[Play](https://gomoku2d.byebyebryan.com/) ·
[GitHub Release](https://github.com/byebyebryan/gomoku2d/releases/tag/v0.7.2) ·
[Changelog](../../CHANGELOG.md#072---2026-12-18)

## Source and CI

The annotated tag `v0.7.2` is object
`af903f04208782e38ba72764cdd1ed7537967bf1`. It points to
[`8c803d1412b2a02cdae608b7f36566206588657b`](https://github.com/byebyebryan/gomoku2d/commit/8c803d1412b2a02cdae608b7f36566206588657b).
GitHub marked this release as latest. Repository-wide release immutability
was disabled at publication.

- [CI on the tagged commit](https://github.com/byebyebryan/gomoku2d/actions/runs/50292305554)
  passed 354 Rust tests, 627 web unit tests, 50 tooling checks, five release
  validation checks and 51 Firestore rules tests.
- Chromium, Firefox and WebKit passed 348 browser checks. The six skips were
  Chromium-only WebGL checks on Firefox and WebKit. The Auth and Firestore
  emulators passed 75 journeys and 45 repeated conflict, account and reset checks.
- Local checks included the locked Wasm build, formatting, strict Clippy,
  web type checks, a guest build, a build with Pages settings and the release
  validator. Both [README capture modes](../assets/README.md#gameplay-and-analysis)
  ran against the guest build. The historical comparison images are unchanged.
- Production npm and Cargo audits found zero vulnerabilities. Cargo flagged
  four yanked versions already locked in 0.7.1, `pin-project-lite 0.2.18`
  and `serde`, `serde_core` and `serde_derive` at `1.0.229`. The web lockfile
  changed only its application version.

## Production verification

The [release workflow](https://github.com/byebyebryan/gomoku2d/actions/runs/50296667604)
published the title and changelog for this tag. The
[Pages workflow](https://github.com/byebyebryan/gomoku2d/actions/runs/50296667551)
deployed artifact `17224714755` as deployment `8663006177`. All 614 files
(23,428,631 payload bytes) and 44 direct route URLs matched the downloaded
artifact on the public domain. The Wasm engine, lab datasets, social preview
and archived review and history files matched 0.7.1.
[Served manifest](v0_7_2_release_manifest.json)

All 39 live guest checks passed across Chromium, Firefox and WebKit. They
covered the version and sign-in entry point, policy dates, local bot play,
settings, Rules, Guide, replay sharing and saving, desktop and compact
verdicts, Bot lab and the Visuals inspectors.

In each browser, the first Guide example showed **White can force a win**
on moves 26 and 27 and **White wins** on move 28. Starting at move 27 and
playing F11 finished the game. Reloading the private replay used the
[Pages fallback](../reference/ops/release.md#recovery) with HTTP 404.
The app reopened the analysis, and My games contained one game.

## Firestore and recovery

| Point in time | Ruleset ID in `gomoku2d` |
|---|---|
| Before tagging | `db0bddbe-fe9d-4882-b3f7-17bd0ca92ac6` |
| Verified after publication | `a211a3c2-45be-43c5-91db-a570907a6b52` |

The [rules workflow](https://github.com/byebyebryan/gomoku2d/actions/runs/50296667526)
activated a new ruleset. Independent reads before and after deployment
matched the tagged rules SHA-256
`430c9c56dd1bc63e26d206b840b513933cf9331864cafd1ebe16928d6abde95c`.
All nine declared single-field exemptions matched. The full field override
and composite index lists stayed unchanged.

The previous compatible web release is `v0.7.1` at
`10f08b07ea01b6523485a4a86b71db18bc5a9364`.
[Recovery runbook](../reference/ops/release.md#recovery)

## Acceptance limits

The live checks used fresh guest sessions. Real Google consent and sign-in,
two-device account sync and reset, new public-profile setup, physical touch
and software keyboards, lower-powered hardware, human screen-reader use,
browser zoom and novice feedback retain the
[existing deferrals](reconciliation_2026_10/README.md#deferred-acceptance).
At 320 CSS pixels wide, Rules, Settings, Privacy and Terms fit at the
default text size. Doubling the CSS text size still requires horizontal
scrolling on those pages, as it did in 0.7.1.
