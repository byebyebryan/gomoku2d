# Gomoku2D v0.8.0 release record

Published December 19, 2026 (Pacific). Players can choose English or
简体中文 on Home or in Settings. The same link opens in the recipient’s
language. Switching during a replay keeps the position, analysis and drafts.

[Play](https://gomoku2d.byebyebryan.com/) ·
[GitHub Release](https://github.com/byebyebryan/gomoku2d/releases/tag/v0.8.0) ·
[Changelog](../../CHANGELOG.md#080---2026-12-19)

## Source and CI

The annotated tag `v0.8.0` is object
`7d4cab27aa9b6ab6ab382ce31f27aedb58c77f36`. It points to
[`79ac94d4a00e5a8a05ca84db7c5653f06c018300`](https://github.com/byebyebryan/gomoku2d/commit/79ac94d4a00e5a8a05ca84db7c5653f06c018300).
The [release workflow](https://github.com/byebyebryan/gomoku2d/actions/runs/50572308498)
published *v0.8.0 — play and review games in English or Simplified Chinese*
at `2026-12-20T02:49:20Z`. GitHub marked it as latest. The
title and body matched the tagged changelog. Release immutability was disabled.

- [CI on the tagged commit](https://github.com/byebyebryan/gomoku2d/actions/runs/50569814758)
  passed 354 Rust tests, 653 web unit tests, 50 tooling checks, five release
  validation checks and 51 Firestore rules tests.
- Chromium, Firefox and WebKit passed 405 browser checks. The three WebGL
  pixel checks ran in Chromium. Firefox and WebKit skipped those cases,
  six skips in total.
  The Auth and Firestore emulators passed 78 journeys and 45 repeated
  conflict, account and reset checks.
- The [local checks](../working/v0_8_0_internationalization_plan.md#candidate-checks)
  included guest and Pages builds, replay compatibility, language pack
  tests and the [README captures](../assets/README.md#gameplay-and-analysis).
- The production npm and Cargo audits found zero vulnerabilities. Cargo
  flagged four yanked versions already locked in 0.7.2, `pin-project-lite`
  at `0.2.18` and `serde`, `serde_core` and `serde_derive` at `1.0.229`.
  The web lockfile changed only its application version.

## Production verification

The [Pages workflow](https://github.com/byebyebryan/gomoku2d/actions/runs/50572308488)
deployed artifact `17344062324` as deployment `8697877737`.
All 617 files (23,507,889 payload bytes) and 44 direct
route URLs matched the downloaded artifact on the public domain.
All 427 lab, social preview, review and history files matched 0.7.2.
The published Wasm binary was identical to 0.7.2. The local Rust build
produced different bytes. A clean web build from the tag with the published
Wasm binary and `npm ci` reproduced all 617 files byte for byte.
[Served manifest](v0_8_0_release_manifest.json)

| Artifact | SHA-256 |
|---|---|
| GitHub download | `89de9743497f0605b56a11459d82271ffef8f0c445949cba4aa72b082a96d4cf` |
| Pages archive | `066b711ff88b52785a6e6c0452163ddcf684a4d5ca3b194f84fe96519f908898` |

All 90 live guest checks passed across Chromium, Firefox and WebKit.
Each browser ran 27 Playwright cases and three additional journeys
covering the sign-in entry point, policy pages and local game completion.
The cases included [language switching](../../gomoku-web/playtests/language.spec.ts),
[Chinese accessibility checks](../../gomoku-web/playtests/accessibility.spec.ts),
local play, both Guide examples, sharing, saving, Bot lab and Visuals.
Each browser also checked Rules, Settings, Privacy
and Terms at 320 CSS pixels in both language settings. All 48 measurements
fit horizontally at the default and doubled root text sizes.

In the [first example](https://gomoku2d.byebyebryan.com/guide/#examples),
switching at move 27 preserved the board, analysis and share URL.
Keyboard and touch simulations both played the winning stone at F11.
In each browser, refreshing the private replay returned the
[Pages fallback](../reference/ops/release.md#recovery) with HTTP 404.
The app reopened analysis at move 28. My games listed one game.

## Firestore and recovery

| Point in time | Ruleset ID in `gomoku2d` |
|---|---|
| Before tagging | `a211a3c2-45be-43c5-91db-a570907a6b52` |
| Verified after publication | `4aa8ff7b-a538-4bf8-ae00-5ddfa2a35836` |

The [rules workflow](https://github.com/byebyebryan/gomoku2d/actions/runs/50572308487)
activated a new ruleset. Independent reads before and after deployment
matched the tagged rules SHA-256
`430c9c56dd1bc63e26d206b840b513933cf9331864cafd1ebe16928d6abde95c`.
All nine declared single-field exemptions matched. The full field override
and composite index lists stayed unchanged.

The previous compatible web release is `v0.7.2` at
`8c803d1412b2a02cdae608b7f36566206588657b`.
A local test served the two published artifacts at the same origin with
external requests blocked. All three browsers opened a replay from 0.7.2 on
0.8.0, retained its title and move 27, and generated the same share link.
The edited Chinese note reopened on 0.7.2. Neither version rewrote the
library on read. [Recovery runbook](../reference/ops/release.md#recovery)

## Acceptance limits

Production checks used fresh guest sessions. Real Google consent and sign-in,
two-device sync and reset, new public-profile setup, physical touch and
Chinese input methods, lower-powered hardware, human screen-reader use,
browser zoom and novice feedback retain the
[existing deferrals](reconciliation_2026_10/README.md#deferred-acceptance).
Developer pages and policy text remain in English. The proposed 程语
pack and notebook theme are outside this release.
