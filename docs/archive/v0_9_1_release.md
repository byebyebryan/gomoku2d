# Gomoku2D v0.9.1 release record

This record describes the original tag. See the
[later 0.9.1 website update](v0_9_1_update.md) for the revised files,
deployment IDs and rollback options.

Published January 1, 2027 UTC (December 31, 2026 Pacific).
All six Shanghai and all six US visits opened a public profile and
reached move 26 of 36. The browsers could reach only the game hostname.
The earlier [direct browser tests](../working/v0_9_1_public_read_spike.md)
failed on all six Shanghai visits per direct method.

[GitHub Release](https://github.com/byebyebryan/gomoku2d/releases/tag/v0.9.1) ·
[Changelog](../../CHANGELOG.md#091---2027-01-01) ·
[Served manifest](v0_9_1_release_manifest.json)

## What changed

- Visitors to `/player/` use the [same reader](../reference/backend/sharing_data.md#visitor-reads)
  worldwide. Cloudflare serves the game and makes anonymous, uncached
  requests to the existing Firestore database in `us-central1`.
  One request reads a profile or one of four catalog pages.
- The Worker has no database credential. It forwards no user credentials,
  exposes only the published fields and gives the same empty JSON 404
  for a denied or missing record. GitHub Pages returns an HTML 404 for
  the missing route. Only a recognized static fallback selects the SDK.
- Google sign-in, owner controls, writes and private sync keep using
  Firebase directly. No migration, hosting plan, DNS or index change was
  needed. The [request budget](../reference/ops/backend_cost.md#selected-v06-sharing-design)
  includes one Worker invocation per requested public document.

## From a player link to the board

| Location | Opened | First read starts | Read and show list | List visible | Move 26 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Shanghai | 6/6 | 13.42 s | 2.59 s | 15.43 s | 20.96 s |
| US | 6/6 | 0.84 s | 0.28 s | 1.12 s | 1.45 s |

Times are medians. All columns except **Read and show list** start at navigation.
That interval runs from the first public request to the visible list.
It includes both reads, the network and rendering. Each median is
calculated separately. Opening the replay from the visible list took
another 5.53 s in Shanghai and 0.32 s in the US at the median.

<details>
<summary>Paired visits in milliseconds from navigation</summary>

| Visit | Shanghai first read | Shanghai list | Shanghai replay | US first read | US list | US replay |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 14497 | 17241 | 23588 | 847 | 1144 | 1494 |
| 2 | 14077 | 16133 | 20998 | 506 | 744 | 1024 |
| 3 | 10930 | 13462 | 16984 | 829 | 1080 | 1374 |
| 4 | 8992 | 12016 | 15987 | 841 | 1095 | 1408 |
| 5 | 15075 | 17721 | 29641 | 1079 | 1556 | 2243 |
| 6 | 12768 | 14726 | 20917 | 853 | 1332 | 1667 |

</details>

Each pair used fresh Chromium sessions with Do Not Track and browser DNS
restricted to the game host. Shanghai ran Chromium 143 in the existing
prepaid CloudBase environment. The US ran Chromium 156. Responses
identified Cloudflare locations AMS and SEA respectively. Each visit
checked the release header, publisher, title, replay link and board position.
These are two paths during one window. The earlier comparison used a
separate experimental build. The Shanghai environment served only as
a test client. No Tencent service is part of the production path.

Before the first profile request, the Shanghai browser started 19
script downloads on all six visits. The first byte of HTML arrived after 0.90 s at the median.
Most of the Shanghai wait preceded either Firestore read. These
measurements do not isolate database latency.

## Network observations

The two application reads returned HTTP 200 on all 12 replay visits.
Chromium also logged `ERR_ABORTED` on nine of those 24 requests
(six in Shanghai and three in the US). In ten separate US sessions
we traced the bytes received by the app and the browser. All 20
response bodies reached the end of the stream with matching byte
counts. Chromium marked five of those requests as canceled. Every
replay opened. This confirms the visible result while leaving the
cause of the cancellation events unresolved.

A separate Shanghai check after disabling the profile reached the test
timeout 28.34 seconds after navigation. The page had made no profile
request and displayed no name, title or link. That run could not verify
the denial. We repeated the lifecycle with a new test profile and
extended the test wait after DOM readiness from 24.5 to 65 seconds.
No game code or network timeout changed. All three fresh disabled-profile
visits per location then received the marked 404 and showed the
unavailable state. The Shanghai checks took 18.83, 18.1 and 10.91 seconds
from navigation. These follow-ups are outside the six timed pairs.
The Shanghai test runner also needed one retry to start its browser
before that follow-up. It had yet to request the game or create data.

## Visibility and compatibility

- Chromium, Firefox and WebKit exercised both preview and production.
  All opened a legacy root without counts, an 11-game catalog split
  across two nonadjacent storage pages and a full 32-game catalog. They
  checked optional statistics and returned to the previous page without
  another document read. A separate preview test injected malformed,
  oversized, denied and mixed-generation replies. The browser made no
  direct Firestore retry and no stale replay action remained visible.
- After withdrawal, all three browsers and both regional probes saw
  an empty list. Disabling the profile hid it. All five document paths
  returned 404 through the Worker and 403 from anonymous Firestore.
  Reloading after deletion kept the profile unavailable. A link copied
  before withdrawal still opened at move 26 in a new browser. A portable
  link contains a copy. An open tab can keep loaded data until a new read.
- Every test profile used a random ID and four synthetic catalog pages.
  Creation required absent records. Updates and deletion required the
  observed versions. We verified removal with privileged readback. All
  temporary Shanghai functions and test accounts were also removed.
- All three browsers opened the same test position through the deployed
  GitHub Pages fallback with the game hostname and TLS. Each observed
  two unmarked HTML 404 responses and direct SDK traffic to Firestore.
  This fallback requires browser connectivity to Firestore.

## Source and publication

Annotated tag `v0.9.1` (object `8f5879afed89ef29bf0a39cae3c3b0e1aab5841b`) points to
[`e16138264c06e369e2b92167521d8a8e7228e8dd`](https://github.com/byebyebryan/gomoku2d/commit/e16138264c06e369e2b92167521d8a8e7228e8dd).
The [release workflow](https://github.com/byebyebryan/gomoku2d/actions/runs/53109123468) published
*v0.9.1 — Browse shared games through the game site* at `2027-01-01T07:49:55Z`.
The latest public release matched the tagged changelog.

- [CI on the release commit](https://github.com/byebyebryan/gomoku2d/actions/runs/53104648519) passed 364 Rust tests, 698
  web tests, 50 tooling checks, 51 Firestore rules tests, five release
  tests, 10 Worker tests and 12 Python packaging and deployment checks.
  Browser journeys passed 528 checks. Firefox and WebKit skipped the
  three Chromium-only WebGL checks each. The Firebase emulators passed
  93 journeys and 45 repeated conflict, account and reset tests.
- The production npm audit and Cargo audit found no vulnerabilities.
  The full npm audit reported 12 development findings including one
  critical (`cross-spawn`) and four high (`js-yaml`, `parse5`, `tar` and
  `ws`). Cargo flagged four yanked versions in the existing lockfile.
- The [Pages workflow](https://github.com/byebyebryan/gomoku2d/actions/runs/53109123462)
  produced artifact `18389034448` in attempt 1
  and deployment `9001535147`. The download matched
  GitHub's digest. Two checks at the Pages origin verified
  619 files (23,589,939 bytes) and 44 directory routes each.
  The preview build used the verified 0.9.0 Wasm and reproduced all
  619 release files. The tagged archive supplied the production bytes.

| Item | SHA-256 |
| --- | --- |
| GitHub download | `c603d726bf443a215977488054209eb249cb43ed054c7a123175ba8125699ca7` |
| Pages archive | `5c75633660a8b3ae53886cfcc7bc61141988537c74e4b9580b6a702a2cb34be0` |
| Release tree | `54788521b2875175a82acba7a8ca7e44a5204c7a218e463d577af0fa67418bd8` |
| Worker module | `ff30358a8d5dda32187bc9bf6549b90b4e769e1ff8fcb8a6d1f72ed96ccbb60b` |
| Wasm | `1aa6ce049d640799c32359f8239260e805e60fbb0c8a3bba10a9d0f6af254927` |

## Upgrade and recovery

| Production in `gomoku2d-web` | Worker version ID |
| --- | --- |
| Previous 0.9.0 | `3ade5dc7-57ff-46a9-81c7-41e2429b11b0` |
| Rollback to 0.9.0 with new files retained | `7fab86da-3b18-4a55-8e0e-f6e10ac0c323` |
| Live 0.9.1 with previous files retained | `6dfe6cba-5890-4334-88b6-4e394d4c5137` |

Each [package](../../scripts/edge/README.md#prepare-both-directions)
uses its own Worker module and retains 34 hashed files from the other
release. Preview switched to 0.9.1, back to 0.9.0 and forward again.
A 0.9.1 tab reopened the listing using the SDK during rollback, then
used only the Worker after restore. In a separate tab, a guest save
survived all three changes. After each switch we played a turn,
received a bot reply and opened a portable replay at
move 27 of 28. The packaged offline rehearsal passed in three engines.

At 07:52:53 UTC Cloudflare assigned all traffic to 0.9.1. Before and after
the production switch, two complete passes verified all 697 paths
in each package. The old tab passed the live upgrade. An independent
[readback](v0_9_1_release_manifest.json) hashed the tagged files and
routes. Nine pages had canonical links and sitemap entries. The other
35 routes and `404.html` stayed unlisted.

The [Firestore workflow](https://github.com/byebyebryan/gomoku2d/actions/runs/53109123463)
moved the rules pointer from `6ec2dbe1-029b-4918-8edd-61d58916ab82`
to `43207660-4a8f-4dc3-8c8b-0732e16ae2b7`. The
[rule source](../../firestore.rules) matched before and after, SHA-256
`430c9c56dd1bc63e26d206b840b513933cf9331864cafd1ebe16928d6abde95c`.
For a web regression, [restore the recorded rollback version](../../scripts/edge/README.md#recover-production)
and verify both passes with the 0.9.0 tools. This leaves the database
and rules in place. The separate Pages fallback holds 0.9.1.

## Other checks and limits

The public profile, replay, withdrawal and disabled states also passed
in English, 简体中文 and 老程 on a phone-sized Chromium viewport.
Chromium, Firefox and WebKit played, saved locally and opened a portable
copy in a fresh session. On both production and Pages they finished a
game, loaded analysis, refreshed the private replay and completed a
branch. Both games appeared in history. Desktop and touch-emulated
Chromium reached Google's empty email field. Cancelling and reloading
restored the sign-in button. No identity was entered.

Seeding bypassed the real owner workflow. Enabling and disabling a
profile as its owner was covered by the emulator. Google consent,
authenticated reload, two-device sync and reset, live owner publication,
physical touch, Chinese input, human screen-reader use, native zoom,
slower devices and novice feedback retain the
[manual deferrals](reconciliation_2026_10/README.md#deferred-acceptance).
