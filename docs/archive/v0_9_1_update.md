# Gomoku2D 0.9.1 website update

On January 1, 2027 UTC, [the game](https://gomoku2d.byebyebryan.com/)
and its GitHub Pages fallback moved to [`c230664`](https://github.com/byebyebryan/gomoku2d/commit/c230664c2c0c8d3f8561148db7610583459a2b74).
The game still displays 0.9.1. The [original release](v0_9_1_release.md),
[GitHub Release](https://github.com/byebyebryan/gomoku2d/releases/tag/v0.9.1) and `v0.9.1` tag
still identify [`e161382`](https://github.com/byebyebryan/gomoku2d/commit/e16138264c06e369e2b92167521d8a8e7228e8dd).
The [file manifest](v0_9_1_update_manifest.json) records the website build.

## What changed

- A new response can show that the owner changed or withdrew the games
  even after the visitor pressed Back. A denial clears the old profile.
  A mismatch clears it and focuses **Reload public profile**. A late
  response cannot clear a different or freshly loaded profile.
- We check the generation and counts. A page with a newer timestamp
  than the profile also reveals a replacement with the same game count.
  This comparison uses millisecond precision. If a list spans documents,
  a failed request cannot hide a change or denial in another response.
- During a temporary outage, the previous games remain visible. The
  warning and **Retry page** control scroll into view together. Enter
  retries the missing page. Before any click, the entire warning was
  visible in 5 of 36 checks on the tag and all 36 on the final build.
- A direct player link loads the page and replay decoder together.
  A slow or failed optional preload no longer blocks the list. Only the
  mounted screen reads player data.
- Opening a shared replay immediately replaces the list with a loading
  message. A second tap or Enter while the board downloads no longer
  adds another history entry. Back returns to the right row.
- At 320 px wide, the English **Settings** button now fits on one line
  at the same text size. We checked ten widths in all three engines.

The [visitor tests](../reference/ops/testing.md#visitor-reads) cleared
the old list in all 48 late changes or denials. All 24 valid replies or
temporary failures preserved it. An idle page receives no push updates.
Returning to a loaded page can reuse its in-memory list. Reload to
check what the owner currently shares. Someone who copied a replay
link can still play the game from that link.

## Why we deployed twice

The [first update](https://github.com/byebyebryan/gomoku2d/commit/8b3be0eaa2c5200a75b446d6a3dd48fa230850a9) shortened
profile startup in the paired regional checks. On the first production
run, all 12 lists opened. On one Shanghai visit, the board was still
missing 18 seconds after the click. The list had taken 20.61 seconds
to open. Both public reads returned 200 and
the browser reported no failed request or page error. We do not know
why the board missed the limit.

Before changing code, we traced a further 12 production visits with a
54-second observation window. All 12 opened within the original limit.
Shanghai took 4.48–9.23 seconds from click to board. In a separate
controlled test, delaying the board file left the old link clickable.
Reusing it added two history entries in all 15 touch and keyboard
cases. Back then opened the same replay again.

[The next preview](https://github.com/byebyebryan/gomoku2d/commit/91400ab41b9b016119a87d48213a5254f1060bb4) prevented
the second click but made fast boards wait for a loading screen.
The final build tracks navigation from the profile and restores the
list if the visitor cancels. We compared three local production builds
without added latency, rotating the order over 12 trials per build and
engine. Times below are median milliseconds from the click to the move
counter or to the final build's loading message in the DOM.

| Engine | First update | Held preview | Final build | Loading message |
| --- | ---: | ---: | ---: | ---: |
| Chromium | 110.5 | 332 | 98 | 3 |
| Firefox | 152 | 319.5 | 150.5 | 3 |
| WebKit | 167 | 321.5 | 142.5 | 3 |

All 15 double activations produced one history entry on the final build.
All 18 cancellation tests restored the profile title and selected row.
We tested Forward both before and after the file arrived, including
repeated cancellations. Each engine opened move 26 after a 22-second
stall and recovered from a missing board file after Reload.

We also compared the original tag directly with the final package in
three engines. We added 200 ms per script, stylesheet, font and Wasm
file and 350 ms per profile or list read. With those delays, median
time from navigation to move 26 dropped by 1.13–1.16 seconds.
Without added delay the difference was at most 5.5 ms.
Each comparison used 12 pairs per engine. All 288 public visits across
the four timing conditions made two reads. The 72 guest visits made
no profile reads.

## Regional checks

Each comparison used six pairs per location with alternating order.
A fresh Chromium profile opened the same synthetic game each time.
We blocked direct Google services in the browser. Each visit made
two uncached public reads through its game host. Times are medians
from navigation. The two comparisons ran at different times.

**Original tag → first update**

| Browser location | First read | Games visible | Move 26 |
| --- | ---: | ---: | ---: |
| Shanghai | 15.95 → 6.60 s | 18.21 → 9.09 s | 26.78 → 13.88 s |
| US West | 0.84 → 0.53 s | 1.30 → 0.85 s | 1.70 → 1.17 s |

The first read started sooner in every pair. The list opened sooner
in all six Shanghai pairs and five US pairs. The replay opened sooner
in five pairs in each location. Most of the improvement came before
the first request.

**First update → final build**

| Browser location | First read | Games visible | Move 26 |
| --- | ---: | ---: | ---: |
| Shanghai | 6.43 → 7.86 s | 8.94 → 11.63 s | 14.54 → 17.60 s |
| US West | 0.55 → 0.54 s | 0.86 → 0.83 s | 1.24 → 1.25 s |

All 24 paired visits opened move 26 of 36. 23 of 24 did so
within 18 seconds of clicking. All 12 clicks on the final preview met
that limit. On the first update, one Shanghai visit took 33.24 seconds
to show the list and another 36.40 seconds to show the board.
The final build opened the list sooner in 2 Shanghai pairs and 3 US
pairs. It opened the replay sooner in 3 and 3 pairs respectively.
We saw no consistent second speedup. The last fix improved navigation
during loading. In the slowest Shanghai visit to the final preview,
24.86 of the 26.70 seconds to the list passed before the first
data request.

**Final production site**

| Browser location | First read | Games visible | Move 26 |
| --- | ---: | ---: | ---: |
| Shanghai | 7.57 s | 10.35 s | 15.49 s |
| US West | 0.54 s | 0.79 s | 1.13 s |

All 12 visits reached move 26 within 18 seconds of the click. In
Shanghai, lists took 6.57–14.07 seconds. After the click, the board
took 3.47–7.93 s in Shanghai and 0.25–0.36 s in the US. Both locations
also confirmed withdrawal and disabled access.

Shanghai ran in a cloud browser and US West on a separate machine.
Hostnames, edge routing and network conditions can affect these small
samples. In a separate check, Chromium marked 26 of 100 requests as
canceled. We verified that the browser read all 100 responses to the
end with the expected byte count and each replay opened.

## Build and release checks

[An earlier CI run](https://github.com/byebyebryan/gomoku2d/actions/runs/53157444733) timed out
twice. Chromium was still waiting for the first analysis verdict at
five seconds. WebKit had received no HTTP response for its sprite
preview. Both tests passed five times per engine on each of the two
commits under a two-CPU limit. We gave the first 老程 verdict the same
15-second allowance used for that position in the Guide and language
tests. We kept the verdict and layout assertions, the WebKit test and
the global time limit.

[Final source CI](https://github.com/byebyebryan/gomoku2d/actions/runs/53160949733) passed on
`c230664c2c0c8d3f8561148db7610583459a2b74`. It covered 711 unit tests, 50 tool checks, 51 rules tests,
540 browser journeys, 102 cloud emulator tests and 45 repeated account,
reset and conflict cases. The six existing Firefox and WebKit WebGL
checks remain skipped. Canvas ran in all three engines. Rust formatting,
Clippy and 364 tests passed. Release validation, rollback and Worker
tests also passed.

Both [Pages deployments](https://github.com/byebyebryan/gomoku2d/actions/workflows/deploy.yml) ran
from the reviewed `main` commits with the tag inputs omitted. The
checkout log and downloaded artifact matched each source. We verified
the final ZIP digest and compared every file with a clean local build.

| Deployment | Source CI | Pages run | Artifact | Deployment ID | Production Worker version |
| --- | --- | --- | --- | --- | --- |
| First update | [8b3be0e](https://github.com/byebyebryan/gomoku2d/actions/runs/53151218961) | [53155045418](https://github.com/byebyebryan/gomoku2d/actions/runs/53155045418) | 18407857034 | 9006826822 | `be022e76-45b6-46d5-8764-76eaf0476200` |
| Final build | [c230664](https://github.com/byebyebryan/gomoku2d/actions/runs/53160949733) | [53165083325](https://github.com/byebyebryan/gomoku2d/actions/runs/53165083325) | 18412011605 | 9008015118 | `0e1f5455-c444-4055-aadd-e8feb6b926fd` |

- The final Pages deployment succeeded at 16:22:10 UTC.
  Two checks of the direct Pages origin matched 620 files and 44 routes.
  A missing API route produced the expected HTML 404. All three engines
  loaded public games through the Firestore SDK on this fallback.
  It requires direct Firestore access.
- On the first rollout, WebKit reported canceled Firebase listeners during
  hard navigations on Pages. Two traces placed all ten diagnostics after
  the old listener stopped and before the next page arrived. We checked
  the existing tab and a fresh tab separately for subsequent changes.
- On Cloudflare we rehearsed an upgrade, rollback and second upgrade.
  All three engines exercised tabs opened on earlier builds locally.
  On the preview an open game continued through every switch.
  We waited for two full matching passes on each version.
- At 16:25:04 UTC the final version served all production
  traffic. The first status query still showed the rollback version.
  A second query confirmed the new version at 100% without another
  deployment. The rollback and final versions each passed two checks
  of 686 files and 44 routes. Those files include 66 additional hashed
  assets for tabs from other 0.9.1 builds. An open game received a
  bot reply and retained its local save through the switch.
- The [production manifest](v0_9_1_update_manifest.json) independently verified
  all 620 current files and 44 directory entries by SHA-256. The nine
  public pages have canonical links and sitemap entries. The 35
  unlisted routes and `404.html` remain excluded. The Worker code,
  DNS, Firebase account paths and deployed rules stayed unchanged.

| Recovery identifier | Value |
| --- | --- |
| Rollback Worker serving the first update | `7bb154a0-3e46-4b34-b99b-ce423f055d76` |
| First update file tree SHA-256 | `e01e3ade095d5379b55e3e0fda1651def541b5b383d9914df6c4fd48b09d635e` |
| Final file tree SHA-256 | `ca13eff2b51f993a8d07f107a645920bba3d4bd83592aeaf439dd42f0f3b8c81` |
| Final Pages ZIP SHA-256 | `c6d1037566fb6f42070c7f3ac8262037f36713f855dd94bfbd9e527474cac35b` |
| Final manifest SHA-256 | `1f55b784c8a072049385450dc3f6c8f483d0f81f58b141a41ac06e5ca5c591eb` |

## Recovery

[Restore the rollback Worker](../../scripts/edge/README.md#recover-production)
listed above and run both full verification passes. This restores
`8b3be0e` while keeping the chunks needed by open tabs from the
original tag and the final build. If the version has expired, use the
saved rollback package. We reconstructed both packages offline from
the three original Pages downloads, matching tools and file manifests.

Restore Pages separately if needed. The first update used `8b3be0e`
with the archive recorded above. Re-running the tag workflow would
restore the [original files](v0_9_1_release_manifest.json) from
`e161382`. Verify the intended source and digest before switching.
Leave the published tag and Firestore rules in place.

## Acceptance limits

- Production checks covered legacy, sparse and full 32-game listings,
  withdrawal, disabled access, a copied replay and three language
  choices. The temporary regional functions and users were removed.
  We verified deletion of all 190 synthetic documents, five per run
  across 18 first update runs, 7 preview runs and 13 final runs.
- The preview and production screenshots matched across languages for
  the listing, withdrawal and disabled access. An English replay image
  differed only in the progress bar during analysis. After analysis,
  both sites showed the same verdict and identical pixels at move 26.
- All three engines finished games, opened analysis, reloaded a saved
  replay and completed a branch on both hosts. Both games appeared
  in local history. Desktop and touch-emulated Chromium opened the
  empty sign-in form, canceled and reloaded without entering an identity.
- [Dependency review](../working/dependency_maintenance.md#091-website-update)
  found zero runtime npm or Rust advisories. Six npm development
  entries remain, one high and five moderate. Four existing Rust
  versions were yanked. The current social and README images show
  unaffected states.
- The [manual deferrals](reconciliation_2026_10/README.md#deferred-acceptance)
  still apply to real Google sign-in, owner publication, two-device
  sync and reset, physical devices, native zoom, screen readers and
  human feedback. [0.9.2](../reference/product/roadmap.md#092-account-access-and-private-sync-proposed)
  is proposed for account access and private sync.
