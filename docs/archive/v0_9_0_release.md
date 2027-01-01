# Gomoku2D v0.9.0 release record

Published January 1, 2027 UTC (December 31, 2026 Pacific).
[Start a game](https://gomoku2d.byebyebryan.com/) or open a
[shared example](https://gomoku2d.byebyebryan.com/guide/?lang=en#examples)
while Firebase connects. **Save in this browser** keeps a guest copy.
Signing in later leaves that copy in place. Use **Saved replays** to
copy it to an account.

[GitHub Release](https://github.com/byebyebryan/gomoku2d/releases/tag/v0.9.0) ·
[Changelog](../../CHANGELOG.md#090---2027-01-01) ·
[Served manifest](v0_9_0_release_manifest.json)

## What shipped

- One Cloudflare frontend serves the game worldwide. The first hosting
  change moved [0.8.2](v0_8_2_release.md) intact on December 30. This
  release puts the new guest startup on the same hostname. URLs and
  browser storage keys stayed the same.
- The game can play a turn, open a portable replay and save locally while
  the account check is pending. If the Firebase code fails to download,
  Profile explains how to retry. The Google sign-in helper loads on demand.
- A failed analysis worker startup leaves the moves and result visible.
  A reload retries analysis. The [startup tests](../../gomoku-web/cloudtests/startup.spec.ts)
  also check the guest library across an account service failure and reload.
- Accounts and private sync still use Firebase. The
  [public profile proposal](../working/v0_9_1_public_read_spike.md)
  was tested separately on the preview hostname. The release contains
  no visitor API, migration or second database.

## Source and checks

Annotated tag `v0.9.0` (object `8d4ea8530149d72abb8661e582ba7df5ad005a8b`)
points to [`d2df7ee2a22b63cb28c03ba90de57cdf2d6c3222`](https://github.com/byebyebryan/gomoku2d/commit/d2df7ee2a22b63cb28c03ba90de57cdf2d6c3222).
The [release workflow](https://github.com/byebyebryan/gomoku2d/actions/runs/53084837123)
published *v0.9.0 — Play while your account connects* at
`2027-01-01T03:53:16Z`. The public title and body matched the tagged
changelog. It was the latest release. GitHub release immutability was off.

- Before tagging, [CI on the release commit](https://github.com/byebyebryan/gomoku2d/actions/runs/53081419865)
  passed 364 Rust tests, 689 web unit tests, 50 tooling checks, 51 Firestore
  rules tests, five release tests, five Worker tests and 11 Python
  checks of packaging and deployment.
- Browser journeys passed 528 checks. Chromium ran three WebGL pixel
  checks that Firefox and WebKit skipped. The three engines exercised
  Canvas. The Firebase emulators passed 93 cloud journeys and 45 repeated
  conflict, account and reset checks.
- Production npm and Cargo audits found no vulnerabilities. The full
  npm audit reported 12 development findings, including one critical
  (`cross-spawn`) and four high (`js-yaml`, `parse5`, `tar`, `ws`).
  Cargo flagged previously yanked versions of `pin-project-lite` (0.2.18),
  `serde`, `serde_core` and `serde_derive` (1.0.229).
- In local comparisons the browser held back the Firebase download.
  Chromium, Firefox and WebKit each completed a turn on the new build
  while the download was still held. On 0.8.2 all three were still waiting
  at eight seconds. The [access study](../working/v0_9_mainland_access_pilot.md#local-090-build)
  gives the earlier build and session checks.

## Published files

The [Pages workflow](https://github.com/byebyebryan/gomoku2d/actions/runs/53084837149)
deployed artifact `18379442156` in attempt 1 as deployment `8998837646`.
The download matched GitHub’s archive digest. Two direct checks used
the game hostname for TLS against GitHub Pages. Each pass verified
619 files (23,587,065 payload bytes) and 44 direct routes.

| Item | SHA-256 |
| --- | --- |
| GitHub download | `7176ef213a69ab8ef2b09608710181e1c4bb45bd6e353d335281e8ec8f152924` |
| Pages archive | `1171774b6fe6c396fb0b21dfbcca4b0b2d4ef8e88e489a5ac7d6451d8dc28474` |
| Release tree | `580313b85e2ea6a065ce7abe85644018fee96147d83fe1d05b907dc65af289d5` |
| Wasm | `1aa6ce049d640799c32359f8239260e805e60fbb0c8a3bba10a9d0f6af254927` |

The local Rust build produced different Wasm bytes, changing the filenames
of bundles that referenced them. The engine source and published Wasm
were unchanged from 0.8.2. A separate build of the tagged web source with
the verified 0.8.2 Wasm reproduced all 619 files. The final rehearsal and
production packages used the downloaded 0.9.0 artifact.

## Upgrade and recovery

The [Cloudflare procedure](../../scripts/edge/README.md#publish-production)
packages the current and previous releases in both directions. The
rollback package adds 37 new hashed files to 0.8.2. The forward package
adds 45 previous files to 0.9.0. Either package has 664 files plus
44 directory routes. Only the 619 files of the release itself and their
44 routes belong in the [manifest](v0_9_0_release_manifest.json).

We rehearsed an upgrade, a rollback and another upgrade on the candidate
host with the tagged bytes. After each change, two complete checks passed.
An existing Chromium tab fetched the files it needed to play a turn.
Its original guest save survived and a fresh browser opened a copy at
move 27 of 28 without saving it automatically.

| Production version in `gomoku2d-web` | Worker version ID |
| --- | --- |
| Previous 0.8.2 | `0935ff8f-89c5-440e-b729-03821f5b4597` |
| Rollback to 0.8.2 with new files retained | `8ba91b0f-0925-4c04-baa9-74574fc7ec5b` |
| Live 0.9.0 with previous files retained | `3ade5dc7-57ff-46a9-81c7-41e2429b11b0` |

The rollback version passed two full production checks before the switch.
At 03:57:13 UTC Cloudflare assigned all traffic to 0.9.0. The first sweep
still saw earlier build headers at the Seattle edge. We checked the active
version and both IPv4 addresses. After propagation, two consecutive sweeps
matched all 708 paths. The open-tab test also passed on the live upgrade.
A separate readback hashed every released file and route. Nine pages
had canonical links and sitemap entries. The other 35 routes and `404.html`
carried `noindex,nofollow`.

For a content regression, [restore the rollback version](../../scripts/edge/README.md#recover-production)
and verify both complete passes. The GitHub Pages fallback holds 0.9.0.
Verify its certificate and contents again before changing routing.
The saved packages can restore either version if the Worker history expires.

The [Firestore workflow](https://github.com/byebyebryan/gomoku2d/actions/runs/53084837222)
moved the Cloud Firestore release pointer from
`7f099047-cea7-41c7-a28f-a2a536c95a61` to
`6ec2dbe1-029b-4918-8edd-61d58916ab82`. Independent readbacks before and
after matched the checked-in [rules](../../firestore.rules), SHA-256
`430c9c56dd1bc63e26d206b840b513933cf9331864cafd1ebe16928d6abde95c`.
A web rollback leaves this pointer and account data unchanged.

## Live browser checks

Five fresh Chromium 143 sessions in Shanghai reached the live game
with browser DNS limited to the game hostname. Three opening trials
took 8.99, 7.93 and 10.38 seconds from the start of the visit through
the first bot reply (median 8.99 seconds). Two more visits played a
turn, saved a replay, verified the same entry after reloading and opened
a shared copy at move 27 in a clean browser context. The probe counted
431 requests and observed 430 responses, all with the expected build header.
The second extended visit ended with one request lacking a recorded
response. No request failure or page error was logged. The temporary
Shanghai function and test user were removed.

- Chromium and WebKit with emulated touch and Firefox with a keyboard
  played the bot on Cloudflare, saved a replay, reloaded the guest list
  and opened a shared copy at move 27 in a fresh browser. No reader
  acquired an automatic save. These visits made no external requests.
- On both Cloudflare and the direct Pages fallback, all three engines
  played to a finish, opened analysis, reloaded the private replay, went
  back a move and finished a new branch. The deliberate HTTP 404 fallback
  restored the same replay position. Both games appeared in history.
  WebKit also passed one immediate refresh during analysis on Cloudflare.
- We interrupted the Firebase script on the live site in English, 中文
  and 老程 in all three engines. All nine cases showed the retry message
  and enabled sign-in after restoring the download and reloading.
- Desktop and touch-emulated Chromium reached Google’s empty email field
  from the live Profile button. No identity was entered. Cancelling and
  reloading restored the button. The sign-in helper never loaded before
  the click or upon reloading the guest page.

## Acceptance limits

Google consent, authenticated reload, real two-device sync and reset,
owner publication, physical touch, Chinese input, human screen-reader
use, native zoom, slower devices and novice feedback retain the
[manual deferrals](reconciliation_2026_10/README.md#deferred-acceptance).
The Shanghai sample covers one cloud network during this release.
Public profile reads and account connectivity are separate from the
guest checks above.
