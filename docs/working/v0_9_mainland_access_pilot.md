# 0.9.0 mainland access decision and pilot

## Release follow-up, January 1, 2027 UTC

The [0.9.0 release record](../archive/v0_9_0_release.md) covers the live
upgrade, Shanghai guest visits, fallback and remaining acceptance limits.
The [public profile comparison](v0_9_1_public_read_spike.md) was a separate
preview experiment. The [0.9.1 release record](../archive/v0_9_1_release.md)
covers public visitor reads in production. The measurements below describe
earlier builds.

## Production decision, December 30, 2026 UTC

The frontend migration was the first part of [0.9.0](../reference/product/roadmap.md#090-mainland-access)
to go live. Cloudflare Workers Static Assets began serving [Gomoku2D](https://gomoku2d.byebyebryan.com/)
worldwide using the [released 0.8.2 files](../archive/v0_8_2_release_manifest.json).
This let us verify the new host before changing the game code.
GitHub Pages is the fallback. The game, AI, guest library and
[portable replays](../reference/app/portable_replay.md) still run in the
browser. The URL, storage keys, [Firebase accounts and database](../reference/backend/backend.md)
are unchanged. There was no backend migration, region split or new paid plan.

**Close the Tencent deployment trials for this game.** The same release
on the independent Cloudflare copy and on Hong Kong each won three of
six [paired Shanghai visits](#home-to-the-first-reply). Both were much
faster there than Pages in that window. The Cloudflare copy also performed
well in the US, requires no server maintenance and stays within the
free tier at this scale. Neither the Hong Kong VM nor Shanghai CloudBase
is a production dependency or failover target. Retain the experiments
below as dated evidence. Earlier recommendations apply to those trials.

At the time of this decision the guest changes ran on a preview.
The [local session checks](#local-090-build) covered the emulator and
Google's account entry screen. Earlier full-game measurements used
test hostnames before the switch. The December 30 production check
below measured the first HTML download only.

### Hosting checks

- The 11:58 UTC change enabled proxying on the existing game CNAME.
  The [production Worker](../../scripts/edge/README.md#publish-production)
  contains 627 released files and no candidate chunks. Its base tree
  SHA-256 is `1982648c0afde738793e1dac3e4a6905acf27be5b609323e36e26a671b609cdf`.
  The Worker serves its own files, with a separate exception for Pages
  certificate validation. Both new rules, the HTTPS upgrade and strict
  origin TLS, apply only to the game hostname. Zone defaults stayed unchanged.
- During preparation three cache headers briefly differed. Both edge
  addresses subsequently passed a complete check with the production
  hostname. After the switch two consecutive public passes each matched
  all 627 files and 44 directory URLs. Checks included HTTPS redirects,
  query strings, 404s, Wasm ranges and indexing. The original Pages
  certificate and 14 sampled files matched on all four origin IPv4
  addresses before and after the switch. Two subsequent direct Pages
  sweeps matched all 671 paths with the original hostname and TLS.
- Before activation, a local Chromium test kept the real hostname and
  TLS validation while switching its connections from Pages to Cloudflare,
  back to Pages and forward again. All three transitions finished the
  first turn from an open tab, preserved the guest save and opened a
  shared replay at move 27 of 28 in a clean browser. This exercised the
  two serving paths without changing public DNS back and forth.
- Production Chromium, Firefox and WebKit played a turn, saved a replay,
  reloaded and opened a link without importing it. An initial check saw
  the production site's anonymous event requests. The rerun with Do Not
  Track suppressed them. Chromium reached the Google account entry form
  via both hosts. No identity was entered. Physical devices and signed-in
  sync remain outside this hosting check.
- In each engine a guest also finished a game, opened analysis, refreshed
  the private replay and played a branch to a second finish. Both games
  appeared in My games. Waiting for analysis before refreshing passed in
  all three. In a separate WebKit stress check, immediate reload logged
  `TypeError: Load failed` on three of three Cloudflare visits and one
  of three direct Pages visits. All six reopened the private replay
  and retained both games. See the [0.8.2 caveat](../archive/v0_8_2_release.md#acceptance-limits).
- At 12:09–12:10 UTC, two Globalping probes in each of Beijing, Shanghai,
  Guangzhou and Chengdu requested the public homepage over HTTPS in three
  rounds. 23 of 24 responses matched both the released HTML hash and
  Cloudflare build header. The median successful download took 887 ms.
  One Shanghai request timed out after 15 seconds in the first round.
  All 16 mainland requests in the remaining two rounds succeeded. Hong
  Kong and Seattle each passed all three checks. These measurements do
  not cover the board, first bot reply or Google sign-in.

## December 30 release candidate

The measurements below used the public preview based on `cc31e54`.
That preview still displayed 0.8.2. The [versioned local build](#local-090-build)
has its own checks. Both use the same data formats and Firebase project. The [operator guide](../../scripts/edge/README.md)
covers the separate packages and the production release checks.

### First play without an account

The [player session](../../gomoku-web/src/cloud/auth_store.ts) imports
the Auth backend in the background. The 541,513-byte Firebase SDK chunk
can still download during a visit. The board and local library no longer
wait for it. Separate [configuration](../../gomoku-web/src/cloud/firebase_config.ts)
from the [SDK](../../gomoku-web/src/cloud/firebase.ts), Firestore references
and timestamp sentinels. The [popup-only path](https://firebase.google.com/docs/auth/web/custom-dependencies)
restores local session state first. A fresh, signed-out visit to the
candidate made no requests to Google until the sign-in button was pressed.

With the Firebase download held, players could play a move, receive the
reply, save a Guide replay and open it again. Failing the download still
left that path available. A previously signed-in account could return
after a save. The guest copy stayed local and the account library remained
empty until an explicit copy. The [emulator tests](../../gomoku-web/cloudtests/startup.spec.ts)
check both sides of the boundary.

The two fonts needed before mount now start with the HTML. The
[build](../../gomoku-web/vite.config.ts) groups initial modules separately
from the player session. The board constants and bot settings stay in a
neutral chunk. Grouping them with player state made the developer previews
read the local profile and history. The browser tests caught this before
deployment. An alternative using extra modulepreloads left WebKit unable
to reload after a failed module fetch. The candidate keeps ordinary
dynamic imports and tests recovery.

In a controlled HTTP/2 comparison with 200 ms added before each response,
the final build used 14 fewer requests than the first candidate from Home
through the bot reply. Across three cold pairs per engine the median fell
by 413 ms in Chromium, 412 ms in Firefox and 441 ms in WebKit. The two
builds were also checked on a direct match entry. Treat this as a loading
experiment. The two remote cohorts ran at different times.

### Home to the first reply

This round finished between 07:09 and 07:24 UTC on December 30. A
temporary Shanghai function ran Chromium 143. The US client ran
Chromium 156. Each location cycled through four sites in rotating order
with a new browser per visit. The timer starts before creating the tab,
excludes the remote test environment setup and stops when the UI shows
the bot's reply to H8. Only the selected site could resolve in each
browser. This measures guest play over public HTTPS. It does not measure
Google sign-in or typical residential connections.

| Entry | Shanghai seconds, completed | US seconds, completed |
|---|---:|---:|
| Candidate, Cloudflare | 10.54 (6/6) | 1.19 (6/6) |
| 0.8.2, independent Cloudflare copy | 13.03 (6/6) | 1.29 (6/6) |
| 0.8.2, Hong Kong directly | 12.47 (6/6) | 3.66 (6/6) |
| 0.8.2, production Pages | 71.66 (4/6) | 1.16 (6/6) |

Times are medians of completed attempts. In Shanghai the candidate ran
in 13.58, 10.32, 9.93, 7.84, 22.39 and 10.76 seconds. Pages timed out
at 75 seconds on Home in round 3 and while waiting for the board in
round 5. The candidate was faster in all four completed pairs. For the
same 0.8.2 game, Hong Kong and the independent copy each won three
Shanghai pairs. The US comparison and simpler maintenance favor a single
independent build. Keep the prepaid Hong Kong host as a comparison while
it lasts. No new subscription is needed for this experiment.

In the earlier six-round run that day the first candidate reached the
reply in 18.23 s in Shanghai. The independent 0.8.2 copy took 10.17 s.
Pages completed three times with a 59.27 s median. These results vary
enough that the change between rounds cannot be assigned solely to the
code. The controlled comparison above isolates the build changes.

Both locations completed two additional guest journeys with the final
build, including save, reload and a shared position in a fresh browser.
All 280 sampled response digests across the four sites matched. The
candidate's 1,057 observed responses carried the intended build header.
The two US guest journeys each recorded a cancelled Firebase download.
Both finished without a page error. No test submitted user data. The
temporary functions and accounts for both rounds were removed. The
Shanghai environment returned to zero functions and its original account.

### Release rehearsal

The 619-file candidate tree starts with `81397301be25` in the publisher's
SHA-256 inventory. A clean Node 24 rebuild reproduced all files. The two
candidate packages retain old and new hashed assets, including the first
trial's files. Each served 694 files and 44 directory URLs. Both production
packages were prepared offline with the original indexing policy. The
candidate uses a robots exclusion and a response header. Production keeps
the nine canonical pages and private-route exclusions.

Three live changes on the candidate host went from 0.8.2 to the new build,
back to 0.8.2 and forward again. Each time an already-open tab fetched lazy
chunks from the newly active version and received an AI reply. The saved
copy remained unchanged. A fresh reader opened the shared replay at move
27 of 28 without saving it. Small probes sometimes passed while individual
files still carried the previous build header. Two consecutive complete
checks eventually matched all 738 paths per pass, including body digests,
plus redirect, 404, Wasm byte ranges and header checks.

The public candidate also passed the guest journey on desktop Firefox
and phone-sized Chromium and WebKit with touch confirmation. The three
engines are browser tests. Physical phones and a signed-in production
session remain separate checks. The [Firebase configuration](../reference/ops/backend_infra.md)
allows the live host and localhost. It does not allow the candidate domain.
The same files on localhost reached Google's account entry screen. No
identity was entered. On the candidate the sign-in error left play usable.

During this rehearsal production DNS, GitHub workflows, Firebase
authorization, rules and user data stayed unchanged. Fourteen files
matched the released 0.8.2 manifest
through normal resolution and through each of four Pages IPv4 addresses
using the correct public hostname and certificate. That checks the fallback
origin. It does not exercise a production DNS switch.

### Local 0.9.0 build

The local 0.9.0 build has 619 files. Its tree digest is
`d442c80d34f489b307f2853fa5b485713bac5113574f3e0a9689ca8b7807239d`.
The Shanghai measurements above belong to the earlier preview. When a
tag is published, compare the actual Pages artifact before promotion.

- In a local comparison, a test paused the full Firebase SDK download
  in each production bundle. After eight seconds 0.8.2 was still waiting
  for Play in Chromium, Firefox and WebKit. It completed a turn once the
  download resumed. In all three engines 0.9.0 completed the turn while
  the download was still paused. This isolates the startup dependency.
  It does not predict mainland load times.
- The [popup test](../../gomoku-web/cloudtests/popup.spec.ts) exercises
  the public sign-in policy with Firebase emulators. In Chromium, Firefox
  and WebKit a touch-enabled session signed in and saved a replay.
  Reloading restored the account without loading Google's helper. A
  second browser context signed in to the same test account and saw the
  identical replay link. Signing out and reloading hid the account copy.
  When the Google helper was blocked, all three engines displayed a
  retry message and completed a turn against the bot. After access
  returned, a second click signed in to the emulator in the same tab.
- With the real Firebase configuration, desktop and touch-sized Chromium
  on localhost opened Google's email field after a click. Both returned
  to a usable sign-in button after closing the popup and reloading.
  No identity was entered. Returning from Google with an authenticated
  account and syncing between physical devices remain unverified.
- Offline, each browser engine went from the released 0.8.2 files to
  0.9.0, back to 0.8.2 and forward again. The test ran the packaged
  Worker with a local file binding and blocked external network access.
  All nine handovers completed a turn in the open tab, kept the guest
  library unchanged and reopened a shared position at move 27 of 28 in
  a fresh context. The upgrade retains 49 older files and the rollback
  retains 41 newer ones. These checks cover package contents and routing.
  Publishing still requires [live verification](../../scripts/edge/README.md#publish-production).
- All three engines reloaded a private replay through the Worker's 404
  fallback, finished a branch and kept both games in My games. WebKit
  had also reported a cancelled Wasm download as an uncaught exception
  during three immediate reloads. The replay now handles startup errors
  once. Three immediate reloads and three deliberate cancellations passed
  without an uncaught exception. The [browser test](../../gomoku-web/playtests/reconciliation.spec.ts)
  also checks that a genuine startup failure displays “Analysis failed”
  and reloading restores the analysis at the same move.

## Results from December 27

At this stage we considered one Shanghai backend and a preview adapter.
The live client ran 0.8.2 with Firebase. None of
the measurements below used a deployed CloudBase version of the game.

### Website and gateway

An isolated US Chromium tab loaded a neutral resource at the live site
and ran the test bundle only in that tab. The API preflight returned
403. After adding the exact host to the pilot's
[allowed origins](https://docs.cloudbase.net/service/safety-domain), the
browser could sign in with a password and create a record. A new browser
session read and deleted it. Removing the origin restored the 403 after
propagation. The application, DNS and Firebase configuration did not change.

Keep game URLs on the game origin. Use the documented
[regional API](https://docs.cloudbase.net/http-api/basic/overview) for the
SDK and authenticated functions. Tencent's [gateway guidance](https://docs.cloudbase.net/service/introduce)
excludes API calls from the custom-domain requirement for direct browser
navigation. Its [default-domain policy](https://docs.cloudbase.net/service/alias)
explicitly reserves default hosting and HTTP service domains for tests.
Do not ship the pilot's default HTTP service URL. Check OAuth navigation
separately, including the exact callback registered with Google.

A working API call cannot settle a game's
[filing or approval requirements](https://cloud.tencent.com/document/faq/243/19628).
If a mainland custom gateway is required, resolve eligibility before
renewing. Using a [CloudBase environment as the filing resource](https://docs.cloudbase.net/icp/)
requires a qualifying plan, at least six months remaining and a fixed IP
during filing. This is a separate decision from API access.

### Guest play and delivery

Each visit used a fresh profile with Google and other external services
blocked. A Shanghai Chromium process ran inside a disposable CloudBase
function. Its downloaded browser package was integrity checked. Browser
installation and remote test startup are excluded from the page timings.

| Cold visit to the released site | Shanghai | US |
|---|---:|---:|
| Open Home, choose Play, play H8 and see the reply | 40.73 s | 1.05 s |
| Direct match through the first bot reply | Board pending at 75 s | 1.83 s |
| Open a portable link at move 27 of 28 | 72.84 s | 0.99 s |

One fresh browser per entry point, December 27. Three earlier Shanghai
attempts had already hit shorter time limits on Home or the transition
to the board. A fresh run later timed out waiting 85 s for Home
with JavaScript still outstanding. The live site did not finish the full
guest save journey in Shanghai. On direct match entry the board script
received its first byte in 0.64 s and finished in 42.06 s. Wasm was still in
flight at the cutoff. On the replay route the game requested Wasm at
55.60 s and received it 16.92 s later. No account calls were needed.
Earlier remote tests were much faster. Treat these as observations of an
intermittent static delivery problem on this route.

The preview used the previous delayed sign-in and direct-match hints.
With game files supplied locally to each browser, both regions played H8,
received a bot move, saved the Guide replay, reloaded the library, and
opened the copied URL at move 27 of 28 in a clean session without importing
it. These runs measure game behavior after delivery. They cannot predict
the loading time of a hosted candidate.

A separate delivery experiment sent the 76 preview files as one 1,630,968-byte
compressed object over HTTPS from a temporary, read-only Shanghai endpoint.
Two clean US sessions downloaded it in 2.10 and 2.00 s. Shanghai downloaded
it in 0.47 and 0.46 s. Each browser fetched the bytes without cookies.
The runner checked the digest, unpacked the object in memory, served the
files back to that browser through test interception and repeated the guest
journey successfully. These are download times only. Both the delivery
path and packaging changed, so the comparison cannot isolate the benefit
of a specific host or predict production page speed.

### Keeping the game playable while sign-in waits

Chromium, Firefox and WebKit ran locally with outside traffic blocked.
This test deliberately changed one dependency at a time. All other game
files were local. On the previous preview, leaving a Google request
pending after clicking sign-in still allowed play, a bot reply and a
saved replay in the same tab. A separate five-second hold on the site's
own Firebase JavaScript kept the board waiting in all three engines,
both on 0.8.2 and on that preview.

A second isolated build moved a 540,608-byte SDK chunk out of the
startup dependency chain. It downloads in the background. The first
attempt could play but still disabled the save button until login
finished. In the revised build the player could explicitly save in the
browser while identity was unknown. The three engines reached the first
bot reply in 545–1,130 ms, saved the Guide replay before the delayed chunk
arrived and retained it after reload. They also passed with that download
aborted. This removes one startup dependency. It does not accelerate the
board graphics or Wasm files.

The isolated build passed type checking and 679 unit tests. Sixteen tests
initially failed because a synchronous timestamp helper ran before SDK
startup. In the test copy, three suites now prepare the real SDK before
invoking that helper. On Firebase emulators, 14 Chromium cases passed
with popup sign-in forced on loopback. With the prototype's normal
sign-in policy, all 14 passed again along with an embedded redirect case.
A returning-user test paused the SDK during a saved session, saved a guest copy,
restored the account and confirmed that its cloud library stayed empty.
After sign-out the guest copy was still available. These changes remain
outside the app. Review the startup contract before adopting them.

### Cross-region saves and offline recovery

Separate US and Shanghai Chromium sessions on the same HTTPS origin used
a disposable username and CloudBase JS SDK 3.12.1. The US browser stored
a Guide replay encoded by the current private-library serializer. Shanghai
read move 27, changed the opening to 26 and read it back. A fresh US login
verified the entire updated record. The Shanghai gateway returned the exact
origin on all 11 observed responses. US sign-ins took 1.58 and 1.42 s.
US read requests took 475 and 458 ms. Shanghai took 246 ms to sign in,
129 ms to read and 57 ms to change the record. These are individual samples.

Another harness connected the game's
[replay store](../../gomoku-web/src/replay/replay_library_store.ts) and
[sync controller](../../gomoku-web/src/replay/replay_library_sync.ts)
to a server-only collection via an authenticated function. Two US browser
contexts and two users exercised three deliberately interrupted writes.

1. A pending edit survived a reload. After switching accounts the second
   account saw an empty library, could not send the first account's edit
   and saved independently. Returning to the first account resumed its edit.
2. A stale update was rejected after the second browser saved a different
   opening. The game's merge review retained move 25 locally and move 27
   remotely. Choosing the cloud version required explicit confirmation.
3. A new offline copy at move 26 did not restore another client's cleared
   library. The copy survived locally with restore review required. The
   other user still had their own move 25. Both sessions signed out.

This tested actual browser storage and the game's sync logic using an
injected adapter. Production login screens and backend selection remain
unchanged.

### Sign-in

In the pilot, the built-in email sender and login method could be enabled.
A synthetic, non-deliverable account could sign in by email and password,
restore the same session after a reload, sign out, and sign in by username
with the same UID. The SDK generated an OTP request that the test blocked
before sending. An invalid challenge returned HTTP 400. This does not
measure delivery, expiry, retries or a successful email-code login.

The Google provider was absent. Google sign-in and linking each received
HTTP 404 from the provider endpoint. The SDK returned a provider label on
the linking path even with that 404. Check the resulting identities and a
fresh login with the same UID before treating a link as successful.
Do not send the production Firebase OAuth secret to a new provider.
The current [profile writer](../../gomoku-web/src/cloud/cloud_profile.ts)
wrote `google.com` when given an email-only test identity. The
[Firebase adapter](../../gomoku-web/src/cloud/auth_store.ts) can also
derive the display name from a mailbox. Represent email explicitly and
choose a neutral fallback for the new adapter.

### Sharing, conflicts and deletion

An isolated Node 20 function handled
[document transactions](https://docs.cloudbase.net/database/transaction)
and derived the owner from the authenticated session. The first trial
used one server-only collection. Direct reads by another account and
direct writes by the owner both returned HTTP 403. The prototype
accepted only test fixtures. It demonstrates transaction behavior and
transport capacity. A production implementation still needs validation
for arbitrary input and per-user authorization.

The [game serializer](../../gomoku-web/src/cloud/sharing_private.ts) and
Wasm replay validator accepted 64 distinct 225-move games with multibyte
titles and notes. The private JSON used 243,201 bytes. Four public pages
held eight entries each (67,977 bytes combined). A populated profile with
128 full matches and 1,024 summaries used 543,351 bytes. The returned
documents passed the game's parsers and matched the inputs. This fills
the entry counts with legal games, below the private 600,000-byte limit.

| US client request | Observed elapsed time |
|---|---:|
| Save a one-entry library | 974 ms, 1,046 ms |
| Replace with all 64 entries | 2,143 ms, 1,920 ms |
| Read all 64 entries | 1,914 ms, 1,784 ms, 1,893 ms |
| Function work inside those three reads | 98 ms, 111 ms, 90 ms |

Times include the HTTP client's connection and transfer except in the
last row. These samples use a different transport and payload from the
earlier small-record trial. Keep full snapshots off the first playable
path. Save to the device before waiting on cloud synchronization.

- An injected exception after three writes preserved all six previous
  documents. A concurrent unpublish won the race against a stale clear.
  The stale clear failed and the updated page and manifest agreed.
- Disabling sharing made reads unavailable and re-enabling started with
  empty pages. Resetting private history preserved explicit publications.
  Deleting a profile before clearing failed. After reviewing the new
  revisions, one transaction disabled the root, emptied four pages and
  cleared the private library. Empty markers remained, profile removal
  succeeded and an old write could not restore the cleared library.
- The default function API returned 401 without credentials and 403 with
  either a publishable key or an anonymous session. A second signed-in
  user could only read enabled public data through the checked operation.

A temporary [HTTP function route](https://docs.cloudbase.net/service/access-cloud-function)
kept origin checks enabled and exposed only read-only, known-ID lookups.
It checked visibility and generation in a transaction and returned selected
public fields with caching disabled. A fresh signed-out US browser with no
cookies fetched all 32 games from the four pages. Each matched the public
fixture. The reads took 396–944 ms. Missing and unknown IDs, a listing
request, an invalid page and requests for private data or clearing returned
404. POST returned 405. After the owner disabled sharing, both the browser
and direct HTTP client received 404 on the previously working URL. The
private library still matched. Retain this route only as a test control.
A copied portable URL embeds its own snapshot and continues to open
independently of the public profile.

### Reading public pages through the regional API

**Prefer a separate public collection for the next preview.** This path
avoids the test-only gateway address and keeps one Shanghai backend. It
uses the same regional API as sign-in and one signed write function.
A browser publishable key identifies the app. The tested rules denied
private reads. The key cannot identify the player.

We tested [document security rules](https://docs.cloudbase.net/database/security-rules)
on a fresh public collection. Each query included the known player ID.
The rule checked both the global flag and that player's enabled root.
All direct writes were disabled. The collection held only the public root
and four pages per player. Private records and control flags stayed in
a server-only collection. Browser results contained only the allowed
fields. A missing credential returned 401. A public key alone could not
invoke the protected function, but it could perform these scoped reads.

Two clean Chromium contexts fetched real API responses without a user
session, cookies or a local identity. The harness decoded Extended JSON
numbers and timestamps, removed transport metadata and used the existing
game parsers. Each checked the profile, every page individually and the
whole catalog in a single query. All 32 entries matched and the generations
agreed. The first attempt at raw JSON treated the numbers as objects.
Keep the SDK's decoding or equivalent conversion.

| Known-ID query | Shanghai | US |
|---|---:|---:|
| First profile request | 103 ms | 1,389 ms |
| Individual pages, four requests | 43–60 ms each | 428–499 ms each |
| Profile and all four pages on the warm connection | 49 ms | 511 ms |

These are single visits, including download and JSON parsing. Listing
and counting players, omitting the player ID, reading a disabled or
unknown user, reading the private collection and updating the root all
returned 403. Turning off the global flag blocked both the root and a
page. Re-enabling it restored the root. Disabling the individual profile
then blocked the root, the old first page and the full catalog. Both
browsers rechecked the first two denials. No new gateway policy was set.
The [migration to OPA](https://docs.cloudbase.net/envconfig/authz-opa/migration)
can be irreversible and this trial did not require it.

We repeated the lifecycle tests with the two collections and **one
authenticated function**. The public root, four pages and private library
participated in the same transaction. An injected exception after three
writes rolled back all six. Removing one publication changed the counts
to 8, 7, 8, 8. Disabling the profile denied public reads. Re-enabling
returned four empty pages. A different account could not enable statistics.
The owner's opt-in published three synthetic results. Opt-out removed the
counters from the public response. Private reset preserved 32 public
games. In the concurrent test unpublish succeeded and clear reported a
conflict. The reviewed clear and profile removal succeeded. A stale save
failed and the visitor still received 403. In this run the US client took
979 ms to save one entry, 1,893 ms to save 64, and 1,770–1,874 ms to read
the library in three trials.

Keep checking page counts and generations across requests.
Explicitly validate the public field set at write time. The rules grant
access to a whole document and cannot remove an unwanted field. Recheck
this design with the finished adapter and all game settings before launch.

### Where the US read time goes

The 511 ms observation above measures an entire browser request. A US
Chromium follow-up on a disposable test origin read the same five public
documents with 32 verified entries. With `cache: 'no-store'` the first
read took 1,375 ms. Across 24 warm reads the median was 597 ms. The
median OPTIONS preflight took 194 ms. From sending GET to the last byte
took 402 ms, including the download. JSON parsing took 0.1 ms. These
medians come from separate distributions.

In a separate test a Shanghai function read and verified the same
fixture 36 times. The server SDK call took a median of 66 ms. It used
server permissions and includes SDK and service overhead. The browser
also uses a gateway and document rules, so the two timings cannot be
subtracted to isolate database execution.

In a second browser pass we alternated the fetch cache setting and
varied the query limit while keeping the returned documents identical.
Each cell below covers eight successful network reads. The gateway
advertised a 300-second preflight lifetime in the first pass.

| US Chromium, warm connection | New query URL | Immediate repeat of that URL |
|---|---:|---:|
| Explicit `no-store` | 562 ms | 566 ms, 8 preflights |
| Browser default | 563 ms | 376 ms, 0 preflights |

Every new URL required a preflight. Both settings fetched the response
body on all repeats. After disabling the profile, both settings returned
403 twice for their previously successful URLs. Try stable query URLs
and batching in the preview. Check withdrawal in other browsers before
changing cache behavior. Keep private responses out of shared caches.

### Hong Kong as a single-backend alternative

On December 27 between 20:20 and 20:39 Beijing time, a US host and a
temporary Shanghai function tested three Tencent endpoints in each
region. Times below are medians for short responses on reused HTTPS
connections.

| Origin and destination | SCF URL | Management API | COS |
|---|---:|---:|---:|
| US to Shanghai | 187 ms | 205 ms | 190 ms |
| US to Hong Kong | 164 ms | 155 ms | 156 ms |
| Shanghai to Shanghai | 6 ms | 10 ms | 4 ms, internal |
| Shanghai to Hong Kong | 32 ms | 30 ms | 227 ms |

The [SCF URL](https://cloud.tencent.com/document/product/583/96099)
regional host returned 400 without a function identifier. Five of the
32 US requests to Shanghai exceeded 600 ms. All 32 to Hong Kong took
less than 200 ms. The p95 was 980 ms and 172 ms respectively. These
results describe one short evening sample.

The [SCF management endpoint](https://cloud.tencent.com/document/product/583/17237)
returned a missing-parameter response. [COS](https://cloud.tencent.com/document/product/436/6224)
returned 403 for an anonymous request. Each route had 32 warm samples
except Shanghai to Hong Kong COS, where one of four fresh connections
timed out at 4.4 seconds. Its 24 warm samples had a p95 of 990 ms.
Signed US [zone queries](https://cloud.tencent.com/document/api/213/15707)
also favored Hong Kong at 283 ms versus 575 ms for Shanghai, 16 warm
reads each. That comparison includes management service processing.
None of these measurements ran a Hong Kong game backend.

[CloudBase's standard regions](https://docs.cloudbase.net/cli-v1/region)
exclude Hong Kong. A managed trial there could pair
[SCF](https://cloud.tencent.com/document/product/583/17299) and
[TDSQL-C Serverless MySQL](https://cloud.tencent.com/announce/detail/2452)
with separate identity handling. Test the first read after
[automatic pause](https://cloud.tencent.com/document/product/1003/115618)
as well as warm requests. The [entry-level Lighthouse VM](https://cloud.tencent.com/document/product/1207/73452)
was listed at CNY 38 per month, with no assurance of mainland link quality.
We kept Shanghai as the pilot pending a comparison on the intended
Hong Kong application endpoint with both clients and the same payload.
This December 27 check used only service endpoints. The [next day's
CVM test](#hong-kong-application-test) ran the application itself.

### Cleanup

The pilot used disposable identities and records. Temporary routes,
functions, credentials, test collections, accounts and the extra allowed
origin were removed. Login settings returned to their initial values.
Manual renewal and disabled overage remain in place. The live Home,
Match and shared replay HTML, Board script and Wasm binary matched the
0.8.2 release manifest.

## December 28 follow-up

**Keep one account store.** Splitting by sign-in
method does not resolve cross-region sharing. A reader in Shanghai still
needs a way to load a public profile saved in the US. A returning player
may travel or link a second sign-in method.

### Access from Shanghai and the US

We tried three fresh HTTPS connections to each endpoint from each
location. The Shanghai client ran in a disposable function in the prepaid
pilot. Each attempt had six seconds to complete. Both clients verified
TLS and checked successful responses against the expected body.

| Endpoint | Shanghai | US |
|---|---|---|
| Google sign-in discovery | 3 timeouts | 3 HTTP 200 |
| Firebase sign-in iframe | 2 HTTP 200, 1 timeout | 3 HTTP 200 |
| Firestore public profile URL, no credentials | 3 timeouts | 3 expected HTTP 403 |
| Hong Kong SCF host, no function specified | 3 expected HTTP 400 | 3 expected HTTP 400 |

The two error responses were intentional reachability checks. The SCF
host took 32 ms from Shanghai and 152 ms from the US on nine reused
requests each. These checks exercised neither a Google login nor a game
server in Hong Kong.

A separate authenticated US probe of the existing Firestore database in
`us-central1` used [batchGet](https://firebase.google.com/docs/firestore/reference/rest/v1/projects.databases.documents/batchGet)
with a fresh random profile ID and four page IDs per call. All 60 document
results were missing as intended. The first request took 216 ms. The
median of 11 reused requests was 73 ms. No records were written. The US
credential stayed on the US host. This test omitted the 32 populated
entries, browser and cross-origin checks in the Shanghai measurements.
It cannot predict a speedup for a populated visitor page.

[Public profile links](../../gomoku-web/src/routes/public_player_navigation.ts)
currently carry a UID and optional page number. The
[local library](../../gomoku-web/src/replay/replay_library_store.ts) also
uses the UID. A future split would require a durable account identifier
and one home backend per player, a way to locate that backend from a
public link, and working reads and withdrawal checks in both directions.
Keep a single writer per account. Portable links embed their own replay
and can remain independent of the profile service.

### Hong Kong application test

On December 28 we ran one on-demand Tencent CVM in Hong Kong zone 3
from 02:45 to 02:50 UTC. BF1.MEDIUM2 provided two cores, 2 GiB RAM, a
50 GiB high-performance system disk and 5 Mbps fixed public bandwidth.
Ubuntu 24.04 served the same 76 preview files and a Go/SQLite test API
over HTTP/2. Clients mapped a private test hostname to this machine
and pinned a temporary certificate. There was no change to public DNS.
The measurements exclude public DNS lookup and production login.

#### Reading and updating records

The browser alternated a small Guide record with 32 public replays.
Each catalog fetch read four SQLite rows and returned the same 67,977
bytes of entries used in Shanghai, 11,735 bytes over gzip. We checked
the body digest for every successful read. Each row below is a fresh
browser and 20 subsequent pairs of same-origin reads with caching
disabled. The first column measures the initial navigation through the
last response byte. The other times include reading and parsing a fetch
response. All values are milliseconds.

| Client | First catalog | Small record p50 | Catalog p50 | Catalog p95 | Catalog max |
|---|---:|---:|---:|---:|---:|
| Shanghai | 116 | 37 | 38 | 40 | 79 |
| US, run 1 | 627 | 146 | 149 | 233 | 295 |
| US, run 2 | 1,217 | 313 | 643 | 3,060 | 3,889 |
| US, run 3 | 590 | 148 | 148 | 151 | 297 |

US catalog reads took a median of 150 ms across 60 samples. Fourteen
exceeded 500 ms and six exceeded one second, all in run 2. The nearest-rank
p95 was 2,435 ms. The server recorded a median under 1 ms in each run
for reading, assembling and compressing the catalog. That measurement
excludes network transfer and any queuing before the handler started.
Some requests overlapped Shanghai page downloads on the same 5 Mbps
link. We cannot identify the cause of the slow run from these data.

The original Shanghai browser run returned the initial catalog but
stopped in the test's checksum code. A bundled reference to a Node
module was unavailable inside the page. The table uses the complete
rerun with the browser's own digest API. The Shanghai and US results
above describe a single-origin fixture server. The December 27 Shanghai
CloudBase test went through a cross-origin gateway, document access
rules and a different response envelope. The two experiments changed
more than the region.

The US client saved the Guide replay cursor at move 27 (revision 1).
Shanghai read it and saved move 26 (revision 2). The US client received
409 on an attempted update from revision 1. A fresh read still showed
move 26. The two accepted writes took 157 ms and 35 ms respectively
on reused connections. This was a single conditional SQLite update.
The pilot used a shared test credential and did not exercise separate
user identities, production permissions, full sync or backups.

#### Loading the game

All times use clean browser contexts and exclude browser installation.
Shanghai ran Chromium 143 and the US host ran Chromium 156.

| Journey | Shanghai | US |
|---|---|---|
| Home to H8 and bot reply, standalone checks | 2 timed out awaiting move 2, 3 diagnostic retries passed in 2.27–2.48 s | 3.30 and 9.94 s |
| Direct match through the first reply | 2.14 and 2.22 s | 5.06 s |
| Direct portable replay at move 27 of 28 | 2.00 s | 3.31 s |

Two separate Shanghai runs completed the longer guest journey. They
reached the first reply in 2.20 and 2.19 s, saved the Guide replay,
reloaded it and opened its link in a clean context without importing
it. The US runner lost its longer journey result when paused to
coordinate the retest. Its independent Home, match and replay timings
remain available. Treat the US save/reload journey on this host as
unverified.

Both Shanghai timeouts occurred after the board appeared in under
1.9 s. The three diagnostic retries saw the H8 input take effect and
the bot respond without a second keypress. Twelve further **local**
Chromium 143 checks used 5 Mbps download throttling and 32 ms of added
latency. Six pressed Enter immediately and six waited 180 ms. All
passed. These checks did not explain the earlier timeouts. The next
hosted preview should record the accepted move and worker readiness
separately. Retain the December 27 release timings as a baseline only.
The preview also changed loading behavior.

#### Cost and teardown

The inventory included sold-out 1-core, 1-GiB models. Available single-core
models had 8 GiB and started at CNY 0.41/hour. The cheapest available
compute quote was CNY 0.08/hour for BF1.MEDIUM2. The full launch quote
was CNY 0.51/hour with disk and fixed bandwidth. Use [the provider's
billing rules](https://cloud.tencent.com/document/product/213/113026)
when estimating a partial hour. For an always-on server with metered
egress instead, the same compute rate plus a [50 GiB disk](https://cloud.tencent.com/document/product/362/2413)
would cost about CNY 76.65 over 730 hours before traffic, backups or
other services. Test the intended SKU before committing to a monthly
server. This CVM result does not establish Lighthouse performance.

The three [itemized charges](https://cloud.tencent.com/document/api/555/19182)
totaled approximately CNY 0.034. Compute cost CNY 0.00555074 for 257 s
and the system disk cost CNY 0.00180600 for 258 s. Both items linked to
the test instance. The single matching Hong Kong bandwidth item cost
CNY 0.02655556 for about 239 s. We attributed it by service window,
region and the quoted CNY 0.40/hour rate. The item did not directly
identify the instance.

The order included a 20-minute termination timer. We requested immediate
release after the last check and confirmed the instance was gone 296 s
after submission. The before and after counts for instances, disks,
addresses, network interfaces, security groups, subnets, route tables
and VPCs were all zero. The Shanghai inventory matched the pre-test
snapshot. Temporary test accounts and functions were removed. The
live Home, local match and shared replay HTML, board script and Wasm
still matched the 0.8.2 release manifest.

## December 29 Shanghai application test

This trial left overseas delivery on Pages. A single Shanghai VM served both
sites and the replay API. It is a candidate for mainland delivery if
the domains and content qualify. Publish the same build of each site
to both locations and keep its original hostname if feasible. Test
regional routing, certificates and rollback before any switch. Keep
one account store. This trial added no login, backups or failover.

One Shanghai zone 5 CVM matched the [Hong Kong configuration](#hong-kong-application-test).
Two private hostnames separated the 76-file game preview from 23 public
[Yupu](https://yupu.byebyebryan.com/) files at `50f109a`. The API was
available only on the game hostname. Clients pinned a temporary TLS
certificate and supplied a test header. There was no change to public
DNS, access policies, production data or the two live sites. This setup
tested neither public domain routing nor a network relay.

### Fresh browser visits

Shanghai Chromium 143 ran in a disposable function. US Chromium 156
ran on the US host. Each main comparison used three live visits before
the VM measurements, three VM visits and one live follow-up after
release. Times are medians in seconds unless a visit failed.

| Task | Shanghai to live | Shanghai to VM | US to live | US to VM |
|---|---:|---:|---:|---:|
| Home to bot reply after H8 | 1/4 completed in 56.42 | 1.95 | 1.53 | 4.67 |
| Yupu cover ready | 11.71 | 0.48 | 0.56 | 1.79 |
| Contents to first paragraph in viewport | 1.13 | 0.75 | 0.10 | 0.52 |
| Same article with fonts ready | 16.02 | 1.35 | 0.41 | 1.54 |
| Next article with fonts ready | 0.84 | 0.17 | 0.17 | 0.23 |

The game used a desktop viewport. The Shanghai live runs stalled twice
before play and once after move one. The preview changes startup as well
as hosting. In a separate VM run H8 registered but the worker had not
reported ready after 20 seconds. A fresh run passed save, reload and
opening a shared link at move 27 without importing it. Both US runs
passed. In nine local controls, delaying just the worker script by
21.2 seconds reproduced the wait. The bot replied when the
[queue](../../gomoku-web/src/core/ready_queue_worker.ts) drained with
no extra input. This leaves the remote cause open. Track accepted input,
worker readiness and the reply separately. Test early loading and a
visible wait or retry state.

Yupu used a 390 × 844 viewport. Each navigation has its own clock.
Layout is an early proxy. The later check required fonts, key cover
images where applicable and two frames. A local Chromium run confirmed
system glyphs in the first paragraph while the web fonts were held.
In separate cold links to the first story, Shanghai reached the full
check in 17.49–35.92 s on three live attempts and timed out once.
All three VM attempts finished in 0.72–1.49 s. All 30 VM page checks
passed, including desktop visits. Some immediate navigations canceled
a nonessential illustration. Content hashes matched, but DNS, caching
and compression differed.

### One database and two clients

Three fresh browsers per location each made an initial catalog request
and then 20 alternating pairs of small and catalog reads. The same
[Hong Kong fixture](#reading-and-updating-records) and digest checks
applied. Values are milliseconds. Warm reads include JSON parsing.
The p95 uses nearest rank.

| Client | Initial catalog range | Small p50 | Catalog p50 | Catalog p95 | Max | Over 500 ms |
|---|---:|---:|---:|---:|---:|---:|
| Shanghai | 15–19 | 7.65 | 9.05 | 16.9 | 47.6 | 0/60 |
| US | 709–769 | 176.05 | 177.75 | 566.2 | 1,063.9 | 5/60 |

Median handler times including compression were 0.99 and 1.10 ms.
The earlier [CloudBase reads](#where-the-us-read-time-goes) also
included a gateway, access checks and a different response format.
Keep gameplay local and fetch account data in the background. In the
write test the US saved move 27, Shanghai saved 26, and an update with
the stale US revision returned 409. A read still showed move 26.

### Cost and conditions for reuse

The [hourly quote](https://cloud.tencent.com/document/product/213/113026)
including disk and fixed 5 Mbps bandwidth was CNY 0.40. We requested
release two seconds after the last check and confirmed the VM gone
484 seconds after submission. Two inventory checks matched all eight
pre-test counts. We removed the temporary users and functions and
rechecked both live releases. Direct upload from the US timed out.
An authenticated transfer in checked parts from Shanghai succeeded.

The three [bill items](https://cloud.tencent.com/document/api/555/19182)
totaled **CNY 0.05349688**. Both compute (CNY 0.00553438) and disk
(CNY 0.00570000) billed 456 seconds and referenced the instance.
The single matching Shanghai bandwidth item cost CNY 0.04226250.
It had no direct instance reference. Its time window, 5 Mbps and
CNY 0.315 hourly rate matched this test. The billed 483 seconds of
bandwidth are separate from the control-plane timestamps.

A separate loopback comparison used the same files and Chromium 143.
Capping aggregate TLS output at 2, 5 and 20 Mbps yielded median game
starts of 4.43, 2.05 and 0.93 seconds respectively. The Yupu cover
took 2.12, 0.91 and 0.29 seconds. We rotated test order over three
rounds with an 8 ms delay per request. The server's bandwidth cap
matters even with one visitor and low monthly traffic.

The account listed a [Shanghai Lighthouse plan](https://cloud.tencent.com/document/product/1207/73452)
at CNY 45 per month for two cores, 2 GiB RAM, 40 GB disk and
[200 Mbps peak](https://cloud.tencent.com/document/product/1207/115752).
We did not buy or benchmark it. The CNY 35 plan has a 2 Mbps cap.
The Shanghai stock check found all 1-core configurations with 4 GiB
or less sold out. At the rates on the bill, 730 hours of the same
compute and disk would cost about CNY 65 before metered
[egress](https://cloud.tencent.com/document/product/213/113026).

Tencent's [filing terms](https://cloud.tencent.com/document/product/243/18908)
for this route require at least three paid months including renewals
and one month remaining during filing. The shared parent domain's
[registrar](https://rdap.verisign.com/com/v1/domain/byebyebryan.com)
is Cloudflare. Resolve [registrar eligibility](https://cloud.tencent.com/document/product/242/60959)
and ask how Tencent's [game](https://cloud.tencent.com/document/faq/243/19628)
and [publishing](https://cloud.tencent.com/document/faq/243/36185)
criteria apply to each project before buying a plan or moving a domain.

Both sites share one parent domain. Tencent's [subdomain
guidance](https://cloud.tencent.com/document/product/243/19630) ties
public mainland resolution to the parent filing. Its [filing-period
rules](https://cloud.tencent.com/document/faq/243/19637) also require
the site being filed to stay closed during initial filing or addition.
Keep the overseas sites in place. A separate eligible domain could
isolate a trial if the projects qualify, but it would change the
browser origin. Recheck local saves, sharing URLs and sign-in redirects
before considering such a move.

## Shanghai to Hong Kong versus GitHub Pages

This initial comparison used two different builds. The
[same-release follow-up](#same-release-on-hong-kong-and-pages)
below supersedes it for choosing a static host.

From Shanghai at 07:09–07:15 UTC on December 29, three clean Chromium 143
visits to live 0.8.2 followed the same Home → H8 flow as the December 28
[Hong Kong preview](#loading-the-game). Times below are seconds and include
only completed observations. Counts include every attempt in these groups.

| Target | Board ready | First bot reply | Wasm resource duration |
|---|---|---|---|
| Hong Kong preview | 1.79–2.08 (5/5) | 2.27–2.48 (3/5) | 0.296–0.449 (5/5) |
| GitHub Pages 0.8.2 | 43.14, 56.37 (2/3) | 43.73, 57.23 (2/3) | 11.372, 14.082 (2/3) |

One Pages attempt had no usable board at 75 seconds. Both Hong Kong
timeouts occurred after the board appeared. The three diagnostic retries
completed. The Wasm file matched byte for byte across both archives
(641,616 bytes decoded). Its duration measures one request. The other two
columns start at browser tab setup. The preview also changed startup
order and skipped public DNS. These observations cannot isolate a
hosting-only speedup or establish the long-run completion rate.

In a separate alternating test in the same December 29 window, new HTTPS
connections from Shanghai to the Hong Kong SCF regional endpoint took a
median of 69 ms (6/6). The game on Pages took 536 ms (5/6, one reset).
Yupu on Pages took 1,175 ms (6/6). These timings end at the TLS handshake
and include DNS. The regional endpoint returned the expected HTTP 400
without a function name. It served no game files. No new VM was ordered.
Three independent Wasm requests to Pages took 23.18, 4.81 and 2.42 seconds
through the last byte. All three passed the digest check.

On the live Yupu site the Shanghai phone viewport placed the first
paragraph on screen at 1.37 and 1.97 seconds after leaving the contents
page. Font readiness came later.

## Same release on Hong Kong and Pages

This trial compared Hong Kong for mainland visitors with Pages for the US.
Both sites loaded faster from Shanghai on the Hong Kong
server. Moving everyone to Hong Kong added 2.43 seconds to the US
median time to the first bot reply. The follow-up diagnostic
also isolates a measurement problem that had looked like a gameplay
failure. Keep one account store. These tests exercised no sign-in,
sync, database or regional DNS.

On December 29 from 08:21 to 08:33 UTC we compared live Pages with
one Hong Kong zone 3 BF1.MEDIUM2 CVM, 2 cores, 2 GiB, fixed 5 Mbps.
We checked the 627-file 0.8.2 release against its manifest and served
the 85 game files needed for this test plus 23 verified public Yupu
files. The server used two private test names, a pinned certificate
and a temporary access check. Pages used public DNS. Compression,
cache headers, access controls and the origin differed. The browser
mapped the Hong Kong names directly. The comparison does not measure
a production routing policy.

### Game and reading results

We started a fresh desktop browser for each game and played H8 once.
The following six visits per cell used passive observation. Values
are medians in seconds over visits reaching that stage. All failures count
in the last column. Shanghai used Chromium 143 and the US used 156.

| Client | Origin | Home link | Playable board | First bot reply | Completed |
|---|---|---:|---:|---:|---:|
| Shanghai | Hong Kong | 0.72 | 1.91 | 2.30 | 6/6 |
| Shanghai | Pages | 21.50 | 52.02 | 52.50 | 3/6 |
| US | Hong Kong | 2.21 | 3.33 | 3.44 | 6/6 |
| US | Pages | 0.53 | 0.94 | 1.01 | 6/6 |

Each time starts at tab creation. The Shanghai Pages Home link appeared
in five visits. Two never reached a usable board in 75 seconds and one
navigation timed out at 40 seconds. The three full visits took 46.09,
60.02 and 52.50 seconds. One earlier instrument check completed in
40.26 seconds. Shanghai's passive visits ran in separate blocks in the
same session. The US alternated origins. In the original simultaneous
Shanghai checks, all four pairs where both browsers launched reached
the board faster in Hong Kong. One Hong Kong browser failed to launch.

Yupu used a 390 × 844 phone viewport. Each page starts its own clock.
Each cell shows both observations in seconds. The paragraph check
measures layout in the viewport. Resource readiness also waits for
fonts, two frames and, for the cover, the three main images.

| Visit | Shanghai to Hong Kong | Shanghai to Pages | US to Hong Kong | US to Pages |
|---|---:|---:|---:|---:|
| Cover ready | 0.70, 0.70 | 29.60, 39.74 | 1.33, 1.24 | 0.54, 0.51 |
| Contents to first paragraph | 0.70, 0.59 | 3.27, 5.86 | 0.81, 0.67 | 0.14, 0.12 |
| Article ready from contents | 1.56, 1.67 | 41.73, timeout | 1.74, 1.73 | 0.29, 0.28 |
| Cold article link ready | 1.01, 1.04 | 25.18, 26.98 | 1.36, 1.43 | 0.59, 0.41 |

### The stalled first move

In two new Shanghai visits to Hong Kong and one to Pages, H8 was
recorded. The worker had not signaled readiness after 20 seconds and
its Wasm request was still pending. During a separate Hong Kong check,
disabling request interception after 3.10 seconds let the worker read
the cached Wasm. The bot replied about 0.45 seconds later without a
second press.

We reproduced the ordering issue locally with Chromium 143 and
Puppeteer 24.33.0 using both the earlier preview and the release.
When the page's pause event preceded the worker's network notification,
the test driver tried to resume the request through the worker session.
That command failed. All 12 controlled attempts stalled until interception
was disabled. Sending the command through the session that had paused
the request succeeded in all six controls. The other 18 controls
completed without intervention. The two December 28 timeouts lacked
protocol traces, so this explanation remains likely for those visits.

Use passive browser telemetry for static performance checks. Track
accepted input, worker readiness and the actual reply independently.
Keep origin restrictions outside the timing-sensitive interception
path. There was no need to change the game for this experiment.

### Switching static copies without changing the URL

A separate offline Chromium, WebKit and Firefox check switched between
the Pages release files and the Hong Kong copies, then back. We used
loopback HTTP, disabled the network cache and checked response markers.
We compared each file with both the original and its recorded digest.

With the same browser origin, the guest library retained its one saved
Guide replay. Its saved fields were unchanged and the list showed it.
A fresh context followed the share link to move 27 of 28 without saving.
Yupu retained night mode and resumed at paragraph 40 of the first story.
Changing only the hostname in the same browser showed an empty library,
no bookmark and the default theme. Returning to the original address
restored access to both sets of local data. Verify public DNS and TLS
separately before making either site depend on regional routing.

### Hong Kong cost and cleanup

The test quote was CNY 0.51/hour. The controller that submitted the
order exited early. A replacement controller used the same order
with its verified 20-minute provider termination timer. Release was
accepted two seconds after the final Hong Kong check. Confirmed absence
came 618 seconds after submission. Two inventory checks returned to
baseline in all eight resource categories. We removed five temporary
Shanghai functions and five test accounts. Both live sites passed
their original content checks again.

The three [billing items](https://cloud.tencent.com/document/api/555/19182)
totaled **CNY 0.07682274**. Compute cost CNY 0.01269974 for
588 seconds and the system disk cost CNY 0.00412300 for 589
seconds. Both referenced the instance. The one matching Hong Kong
bandwidth item cost CNY 0.06000000 for 540 seconds. Its time window,
5 Mbps and CNY 0.40 per hour matched this test. That item did not
directly identify the instance.

The Hong Kong browser transfers for a cold game through the first reply
totaled 1,018,671 bytes from Shanghai and 1,019,257 bytes from the US
on each successful passive visit. The Yupu cover and first two stories
totaled 1,021,399 bytes in each of the four Hong Kong visits. These
totals use the browser's transfer sizes including the HTML. Allow for
differences from the provider's public network meter.

A separate [account inquiry](https://cloud.tencent.com/document/api/213/15726)
for the same model and 50 GiB disk with [metered public traffic](https://cloud.tencent.com/document/product/213/113026)
returned CNY 57 for one month plus CNY 0.6666 per outgoing GB. Both 5
and 20 Mbps caps had the same quote. At 10 billed GB that is about
CNY 63.67. Neither plan was purchased. Recheck pricing and delivery on
the actual plan before adopting it. For a regional preview, deploy the
same release to both hosts and verify the existing public origin,
certificate renewal, local saves, shared links and rollback before
changing any live routing.

## December 30 Hong Kong Lighthouse test

Hong Kong remained a candidate during this test. In the final
comparison, Shanghai reached the first bot reply faster through Hong Kong
in all six rounds. The US reached it faster through Pages in all six.
The two live sites used Pages at that point. Neither needed Shanghai to serve these
files. There is no change to the game's optional Firebase sync.

We used the prepaid Hong Kong zone 2 Lighthouse host with 2 cores, 2 GiB,
40 GiB SSD, a peak 20 Mbps connection and a 512 GiB transfer allowance.
As in the [previous comparison](#same-release-on-hong-kong-and-pages),
we checked all 627 release files and served the relevant 85. We verified
23 public Yupu files at revision `d1b104f` (web edition 26). All 108 files
matched on the temporary host and 14 negative access checks passed.

### Opening and playing one move

Each round used fresh Chromium sessions, opening Home and playing H8
once. The Shanghai sessions started together. The US checks visited
both sites in the same round, avoiding simultaneous transfers from
the two clients to the Hong Kong host. The final comparison ran from
01:49 to 01:53 UTC. Times are medians in seconds from a new tab to the
indicated event. All four rows completed 6/6.

| Client | Origin | Home link | Playable board | First bot reply |
|---|---|---:|---:|---:|
| Shanghai | Hong Kong with BBR | 3.43 | 5.71 | 6.65 |
| Shanghai | Pages | 6.60 | 21.27 | 21.73 |
| US | Hong Kong with BBR | 2.21 | 3.39 | 3.49 |
| US | Pages | 0.56 | 0.98 | 1.05 |

The median of the six paired differences was 15.85 seconds in favor of
Hong Kong in Shanghai and 2.41 seconds in favor of Pages in the US.
These differ from subtracting the column medians. In Shanghai, the Hong
Kong visits transferred about 1.02 MB each and the median from starting
the move to seeing the reply was 0.55 seconds. The bot runs locally.

The order of the three tests matters.

1. With the host default, Shanghai saw 20.51 seconds through Hong Kong
   and 26.50 seconds through Pages. Hong Kong won five of six pairs.
   US medians were 3.44 and 1.10 seconds respectively.
2. We alternated CUBIC and BBR on the same
   [HTTPS listener](https://www.freedesktop.org/software/systemd/man/latest/systemd.socket.html),
   starting with each setting three times. Shanghai completed all six
   BBR visits with a median of 5.88 seconds. CUBIC completed five with
   a median of 31.12 seconds. Three script requests reported HTTP/2
   errors during the remaining visit and the board was still unavailable
   at the 75-second cutoff. The server had a 25-second write timeout.
   The error's cause remains open. BBR won all five complete pairs.
   US medians were 3.54 and 3.50 seconds over three visits per setting.
3. We repeated the paired Pages comparison with BBR. The table above
   comes from this final comparison. Different time windows can have
   different network conditions. Use the alternating test to assess
   the setting and the final paired test to compare hosts.

### Reading and preserving local data

The final Shanghai phone trials opened the Yupu cover in 2.98 and 2.62
seconds via Hong Kong and 2.20 and 9.66 seconds via Pages. Cold article
links took 2.33 and 2.92 seconds via Hong Kong and 8.97 and 20.86 seconds
via Pages. The US opened both the cover and direct article links faster
through Pages on both visits. Keep the sites' release decisions separate.

All six additional guest journeys through Hong Kong passed play, save,
reload and shared replay checks. We repeated the offline origin test
against both current copies in Chromium, WebKit and Firefox. Keeping
the URL retained the saved replay, night mode and paragraph 40 bookmark.
Changing the hostname hid them until we switched back. The remote test
used private hostnames, pinned TLS and address overrides for Hong Kong,
while Pages used public DNS. It did not test production routing or
certificate renewal.

### Conditions at the end of the Lighthouse trial

- Both production CNAMEs pointed directly at Pages during this trial.
  The regional proposal would have required testing server selection,
  certificate renewal and fallback to Pages. We considered the
  [Pages subdomain requirements](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site)
  alongside the [Cloudflare Load Balancing add-on](https://developers.cloudflare.com/load-balancing/)
  and its [geographic routing](https://developers.cloudflare.com/load-balancing/understand-basics/traffic-steering/steering-policies/geo-steering/).
  No new routing subscription was added.
- The Shanghai Personal plan ran Chromium in functions configured for
  1,536 MB and 145 seconds. A separate function on that same plan
  simulated the [trial limits](https://cloud.tencent.com/document/product/876/127357)
  of 256 MB and 3 seconds. Fetching and hashing only the home HTML worked
  6/6 through Hong Kong and 5/6 through Pages. One Pages request hit the
  2.12-second client deadline. The
  [six-month trial](https://docs.cloudbase.net/integration/agent-bucket-drive)
  requires separate redemption and lacks the custom web origin needed
  for the earlier browser sign-in check. No trial was redeemed.
- Keep both plans on manual renewal. Let the personal environment expire
  if the only remaining work is occasional availability checks. Revisit
  backend selection separately if account work resumes.
- Removed six test users and six temporary functions from Shanghai.
  The Hong Kong host stays running. Its original firewall rules, global
  CUBIC default and listening ports were verified after removal of the
  test server, keys, runtime units and sampler. We rechecked both live
  certificates and DNS targets, five game paths and the 23 book files.

## December 30 public preview

The [operator guide](../../scripts/hk-preview/README.md) links both
previews and covers publishing, rollback and retirement. This trial used
the public 0.8.2 game and edition 26 of 榆浦. No production DNS, GitHub
workflow, login provider or user data changed. Each preview has its own
browser storage. Use guest features there.

### Opening a game over public HTTPS

Each fresh Chromium visit opened Home, chose to play, placed H8 and
waited for the bot's reply. Times below are medians of completed visits
in seconds. Every start used public DNS and normal certificate checks.
The Shanghai pilot ran Chromium 143 and the US host ran Chromium 156.
Compare routes within the same location and round of testing.

| First comparison | Shanghai | US |
|---|---:|---:|
| GitHub Pages, production | 51.52 (5/6) | 1.40 (6/6) |
| Hong Kong, direct | 6.41 (6/6) | 3.95 (6/6) |
| Worker selecting Hong Kong for CN, Pages elsewhere | 11.47 (6/6) | 1.67 (6/6) |

The three routes ran concurrently per location, using separate temporary
functions in Shanghai. The failed Pages visit was still waiting for the
board at 75 seconds. The Worker headers showed Hong Kong for Shanghai
and Pages for the US. In five further Shanghai visits where all responses
came through the Worker from Pages, the median was 9.28 seconds. Two
other visits during deployment used both origins. The proxy alone changed
the result, so the first table cannot attribute the gain to geography.

The second comparison used a single temporary Shanghai function, a
fresh browser per visit and alternating route order. This time the Worker
served the [static assets](https://developers.cloudflare.com/workers/static-assets/binding/)
of the same verified release without contacting either public origin.

| Second comparison | Shanghai | US |
|---|---:|---:|
| GitHub Pages, production | 15.65 (3/4) | 1.14 (4/4) |
| Hong Kong, direct | 8.21 (4/4) | 3.50 (4/4) |
| Worker with its own files, both regions | 7.01 (4/4) | 1.07 (4/4) |

One Pages visit timed out loading the home page at 40 seconds. In the
other three paired Shanghai rounds the independent build reached the
first reply sooner than Pages. It beat Hong Kong in three of four.
Across the two comparisons the Pages baseline moved substantially.
These small samples support trying a single build before adopting
regional routing. They do not predict the fastest path for every visitor.

### Reading, switching and restoring

In the first comparison, two phone-sized visits per route loaded the
cover, opened 《机器人》 and turned to 《三条船》. Two more opened 《机器人》
directly. The harness checked document bytes, visible text, local fonts
and cover images. On navigation, Chromium sometimes cancelled the
deferred river image. No required reading step failed.

| Route | Shanghai cover | Shanghai direct chapter | US cover | US direct chapter |
|---|---:|---:|---:|---:|
| Pages | 18.10 | 12.10 | 0.36 | 0.48 |
| Hong Kong | 3.13 | 2.93 | 1.40 | 1.51 |
| Geographic Worker | 5.07 | 5.19 | 0.42 | 0.54 |
| Independent build in the later comparison | 2.60 | 2.39 | 0.30 | 0.35 |

All three preview configurations passed guest play, a saved replay,
reload and a clean browser opening the shared link at move 27 of 28
without importing it. For the switch test a Shanghai browser saved a
replay and placed an actual reading bookmark before the Worker changed
origins. The first reverse switch exceeded a 15-second wait with scripts
still loading. Another attempt in each direction caught the two hosts
using different origins. After requiring two successive checks on
**both** sites and allowing 31 seconds for the saved page, the complete
Hong Kong to Pages and Pages to Hong Kong tests passed. The saved replay,
sharing behavior, night theme and paragraph 32 bookmark all survived.
Each direction used its own browser session. Requests can still straddle
two deployments, so keep both copies byte-compatible during a switch.

The last rehearsal selected the earlier geographic version, then restored
the independent build by its existing Worker version. The Shanghai browser
repeated the full save, share, reload and reading checks in both directions.
The US received Pages during the rollback and the bound files after the
restore. Check the **active deployment**, its version bindings and actual
responses. The script settings alone continued to describe the latest
upload even while an earlier version served traffic.

### What remains installed

- Caddy on the prepaid Hong Kong host serves two direct preview names.
  It starts under systemd with BBR enabled on the host. HTTPS is the only
  additional cloud firewall rule. Public certificates validated. A
  separate loopback Caddy process rotated a 54-second locally issued
  certificate while all 38 requests succeeded. The public certificates
  have not yet reached their [renewal window](https://caddyserver.com/docs/automatic-https).
- The two trees contain 627 and 51 files. External reads matched 626
  game files and 48 book files on each preview. Two robots files deny
  indexing and two book deployment files stay hidden. The Hong Kong
  publisher also switched the book from edition 26 to 25 and back.
- The two Worker test names now serve the same independent build to
  everyone. Its package has 674 public paths and 584 unique objects.
  The module handles single byte ranges, including suffixes, for PDF
  and Wasm. The [asset billing rules](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
  distinguish static requests from Worker invocation. This preview
  runs the script first. No subscription was added.
- After the tests, all eight temporary Shanghai functions and their
  eight synthetic accounts were removed. The existing account and the
  original empty function list were rechecked. The Hong Kong installation
  and public previews stay available. The server setup files were removed.
- The initial Pages proxy depends on the production names. Both project
  URLs on github.io redirected to those names. Do not put the same
  proxy on them, since [public fetches](https://developers.cloudflare.com/workers/configuration/compatibility-flags/)
  could come back to the Worker. The independent package avoids this
  dependency. Its test-only hostname allowlist and connection policy
  would still need a production review.

## Delivery and rollback

Use the [release checklist](../reference/ops/release.md) and
[production rollback procedure](../../scripts/edge/README.md#recover-production).
Keep the custom hostname and check the Pages certificate and fallback
bytes directly. Keep the game and book deployments independent.

The pilot recorded January 27 and January 29, 2027 (Beijing time) for
Shanghai and Hong Kong respectively. No renewal is needed for this game.
Recheck both subscriptions before relying on these dates. Before surrendering
the Hong Kong IP, retire the temporary direct preview A records in
coordination with the book operator. This decision did not cancel, renew
or modify either paid resource.

## Earlier measurements

Recorded on December 26, 2026 UTC, against the
[release manifest](../archive/v0_8_2_release_manifest.json).

| Check | Result | What it establishes |
|---|---|---|
| HTTPS GET of `/` from Beijing, Shanghai, Guangzhou and Chengdu | Two Globalping probes per city, three rounds. All 24 bodies matched the released HTML. Median 866 ms, range 339–6,082 ms. | The first document reached these probes. |
| Mainland Chrome, one fresh visit per URL | [Home](https://webtest.accesstochina.com/index.php?test=261226_1V_E3) 3.48 s, [local match](https://webtest.accesstochina.com/index.php?test=261226_DJ_DY) 8.67 s, [shared replay](https://webtest.accesstochina.com/index.php?test=261226_G4_E8) 4.10 s to the end of recorded requests. | Screenshots showed the Chinese board and the US-generated Guide link at move 27 of 28 with analysis. These visits did not exercise remote actions or saving. |
| US Chromium, three desktop and three emulated phone runs | All six opened Home, played H8 against the bot, saved a Guide replay, reloaded and opened the link in a fresh context without importing it. | Guest play, local persistence and link handling on this connection. |
| Combined preview, external network disabled | Five browser and viewport combinations each tried Home and a direct match link. All ten played, saved and reloaded. The first request to Google occurred on clicking sign-in. | Guest play with both candidate changes. The preview used synthetic configuration. |
| Isolated copies with delayed Google initialization | Six selected Firebase emulator scenarios passed with the popup path forced on loopback, including second-client readback and transport recovery. | A local compatibility check. Live Google sign-in remains open. |

The match page requested Wasm at 7.80 s and received it by 8.32 s. In an
isolated HTTP/2 test with 240 ms added per response, preloading four scripts
and three stylesheets on direct match entry reduced median time to the first
bot reply from 3.83 s to 2.88 s across three Chromium runs per variant.
The script and stylesheet hints kept the cold request count unchanged in
Firefox and emulated mobile Chromium and WebKit. All three played and
reloaded. An earlier Wasm preload caused an extra download in WebKit. Keep
the hints confined to the direct match HTML. The local timings do not
predict a mainland load time.

## Earlier Shanghai account and storage trial

On December 26, 2026 UTC a separate localhost harness used CloudBase
JS SDK 3.12.1, disposable usernames and a private collection. The record
contained the moves from the built-in Guide replay, a playback position and
a revision. The trial covered one prepaid month with manual renewal and
overage disabled. See the [Shanghai plan limits](https://cloud.tencent.com/document/product/876/140498).

- Two US Chromium sessions shared one account. One wrote the replay at
  move 27, the other changed it to 26, and the first saw 26 after signing
  in again. A second account could use its own record. Its request for the
  first record returned "document not found" and its update changed zero
  records. The owner confirmed the original contents. A signed-out SDK
  request failed locally. A direct unauthenticated HTTP read also failed
  at the gateway.
- A US HTTP client moved the same replay to 25. A temporary Shanghai
  function signed in as the same ordinary user, read 25, wrote 24 and
  verified the result. The US browser then saw 24 with the original moves
  intact. This tested the Shanghai data center. The December 27 trial also
  exercised a mainland browser session with a disposable username.
- Across the two successful baseline runs, 20 US browser reads, creates
  and updates took 250–373 ms each, median 274 ms. Eight password
  sign-ins took 631–1,203 ms. The single Shanghai run took 569 ms for
  sign-in and 100–155 ms per database request. These small samples describe
  this route and payload. Gameplay stays local.
- A separate browser run interrupted an update before sending, then dropped
  the response to another update after the server accepted it. The harness
  kept the pending edit across reloads, read the existing document on
  reconnect and retried only the missing write. A second client confirmed
  one document with the expected revision after each recovery.
- For a new replay the browser chose and saved an ID before sending. The
  first request never reached the server and the retry lost its reply.
  After reloading, the browser found exactly one matching document by ID.
  Two clients then submitted different changes against revision 1. Only one
  matched, both read the same revision 2 and a stale retry changed nothing.
  In the app, keep the losing edit available locally for conflict handling.

The temporary resources for this earlier trial were removed. The
December 27 work above tests the larger data model and public reads.
