# Public profile access from Shanghai and the US

**January 1, 2027 UTC · 0.9.1 feasibility test · Experiment retired**

The [0.9.1 release record](../archive/v0_9_1_release.md) covers the
production reader and the final checks against GitHub Pages. The
measurements below describe the earlier temporary experiment.

Start 0.9.1 with one worldwide, read-only path for visitors to
[`/player/`](../../gomoku-web/src/routes/PublicPlayerRoute.tsx).
Keep the current Firebase project and Firestore database. Leave Google
sign-in, private data, owner controls and writes on the current SDK.
The [0.9.0 release](../archive/v0_9_0_release.md) contains no public data gateway.

## What changed for a visitor

Six fresh Shanghai visits through a temporary Cloudflare Worker opened
the published game at move 26 of 36. Both direct methods showed a
connection error on every visit. All three methods worked in the US.
A simple switch from the full SDK to a browser REST request would have
left the Shanghai problem in place.

| Browser path | Opened in Shanghai | Opened in the US | Shanghai list | US list | Shanghai replay | US replay |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Worker on the preview hostname | 6/6 | 6/6 | 7.67 s | 1.09 s | 10.03 s | 1.43 s |
| Existing Firebase SDK | 0/6 | 6/6 | — | 1.41 s | — | 1.71 s |
| Direct Firestore REST | 0/6 | 6/6 | — | 1.19 s | — | 1.55 s |

Times are medians from navigation. The list had to show the player, the
published title and a replay link. The browser then opened that link and
checked the board position. A dash means no successful visit. The SDK
showed a connection error after a median of 15.56 s from navigation in
Shanghai. The direct REST error appeared after 17.40 s.

The Worker took a median of 1.82 s in Shanghai and 0.29 s in the US
from the browser's first public request to the visible list. This includes
the root read, a catalog page, transport and rendering. The first request
itself began 5.30 s after navigation in Shanghai at the median. The
remaining startup cost matters if we revisit perceived speed. Medians of
individual stages do not add up to the median of the entire visit.

## Method

- Use one preview built from [the 0.9.0 source](https://github.com/byebyebryan/gomoku2d/commit/d2df7ee2a22b63cb28c03ba90de57cdf2d6c3222)
  with an experimental reader selected in the test browser. Only the
  visitor view for one random synthetic ID could use the alternative
  paths. All browsers checked the same preview build header. Its tree
  digest was `d8048164571e1b5a982ea7f098338f9835b73d4bb2b99baade6329fdc88bfa82`.
- Use a fresh Chromium process per visit, with Do Not Track and the game
  and Firestore hosts reachable by name. Run each pair of locations
  together and use all six permutations of the three paths. The Shanghai
  probe ran Chromium 143 in the prepaid CloudBase environment. The US
  probe used Chromium 156. The game hostname reached Cloudflare locations
  AMS and SEA respectively. Compare paths within a location. These are
  small samples of two network paths in one time window.
- The operator created a synthetic public root and four catalog pages
  using an atomic create-if-absent commit. One page contained a single
  portable replay. Later commits required the previous document versions.
  No real player record or Firebase account was needed. Seeding bypassed
  owner workflows, so this test does not establish owner write acceptance.
- The Worker accepted only GET for that root and pages 0–3. It built a
  fixed Firestore document URL, omitted credentials and client headers,
  refused redirects and streamed successful JSON. It used
  [anonymous REST reads](https://firebase.google.com/docs/firestore/use-rest-api#authentication_and_authorization)
  under the existing [Firestore rules](../../firestore.rules).
  A denied or missing record became a generic 404. The Worker used
  [no-store upstream](https://developers.cloudflare.com/workers/runtime-apis/fetch/#parameters)
  and returned `Cache-Control: private, no-store`. The client validated the
  requested document and used the existing snapshot and generation checks.
- A separate control allowed the browser to resolve only the game host.
  Both locations still opened the replay through the Worker. A second
  control used a missing route with an HTML 404 to model static hosting.
  The direct SDK fallback succeeded in the US and showed a connection
  error in Shanghai. The test did not publish this experimental client
  to GitHub Pages.

<details>
<summary>Per-round measurements in milliseconds from navigation</summary>

Each row of six numbers follows the same rounds. The method orders were
Worker/SDK/REST, SDK/REST/Worker, REST/Worker/SDK, Worker/REST/SDK,
SDK/Worker/REST and REST/SDK/Worker.

| Location and outcome | 1 | 2 | 3 | 4 | 5 | 6 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Shanghai Worker list | 8150 | 6787 | 6589 | 7193 | 8150 | 8398 |
| Shanghai Worker move 26 | 11068 | 9963 | 9234 | 10048 | 10002 | 11594 |
| Shanghai SDK error | 15642 | 15480 | 15199 | 14516 | 18201 | 18265 |
| Shanghai REST error | 16635 | 17365 | 16838 | 18349 | 17432 | 17572 |
| US Worker list | 758 | 1056 | 1107 | 1269 | 1243 | 1068 |
| US Worker move 26 | 1105 | 1414 | 1437 | 1561 | 1610 | 1368 |
| US SDK list | 1356 | 1217 | 1398 | 1428 | 1529 | 1426 |
| US SDK move 26 | 1691 | 1505 | 1687 | 1791 | 1812 | 1733 |
| US REST list | 1112 | 1257 | 1299 | 1077 | 1201 | 1183 |
| US REST move 26 | 1527 | 1596 | 1655 | 1439 | 1569 | 1506 |

</details>

## Visibility and cleanup

1. With the game published, anonymous REST and the Worker returned
   identical JSON for the root and all four pages. The Worker rejected
   six invalid paths or parameter combinations and five unsupported
   methods. No browser session or privileged credential was forwarded.
2. After removing the listing, both locations saw the enabled profile
   with zero games through the Worker. The catalog contained no replay.
3. Disabling the profile made all five anonymous REST reads return 403
   and all five Worker reads return 404 without player data. Fresh visits
   from Shanghai and the US showed the unavailable state. The two direct
   paths still failed to connect in Shanghai, so they supplied no evidence
   about the visibility change there.
4. In separate US Chromium, Firefox and WebKit sessions, reloading the
   same tab showed one game, then an empty list, then an unavailable
   profile. A copied portable link still opened at move 26 after removal
   in a fresh context. A link already contains its own copy. An open
   page also keeps its current view until another read.
5. The operator removed exactly the five synthetic documents and verified
   their absence. The Shanghai function and test user were removed.
   The previous preview version was restored. After propagation, two
   complete sweeps matched all 712 paths. All five temporary API paths
   returned the static 404 page twice. After the 0.9.0 release, we verified
   those 404s again on both preview and production. No paid plan, DNS
   record, Firebase setting or security rule changed for this experiment.

## Before shipping 0.9.1

We used these criteria for the [release](../archive/v0_9_1_release.md).

Use the same read path worldwide. Keep the scope to public profiles and
catalog pages, with no client-selected upstream, list endpoint, shared
cache or write path. Check malformed and oversized responses, mixed
generations, a legacy profile without counts, a full catalog and owner
access to a disabled profile. Keep the owner editor on its existing SDK
path. An actual denial must stay unavailable. Only a missing static route
should select the direct fallback. Test the final client on the real
Pages fallback and repeat withdrawal and rollback with the release build.

A visitor read does not solve private sync. If cross-device continuity
becomes necessary, prove durable sign-in, session renewal, private reads
and writes, sign-out and account isolation without direct browser access
to Google before assigning 0.9.2.
