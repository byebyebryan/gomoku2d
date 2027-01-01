# Testing Guidelines

## Command Matrix

Use the smallest command that protects the contract you changed. Before a broad
release or after core/rules/search work, run the full relevant lane.

| Area | Command |
|---|---|
| Rust formatting | `(cd gomoku-bot-lab && cargo fmt --all --check)` |
| Rust lint | `(cd gomoku-bot-lab && cargo clippy --workspace --all-targets -- -D warnings)` |
| Rust workspace tests | `(cd gomoku-bot-lab && cargo test --workspace)` |
| Rust dependency audit | `(cd gomoku-bot-lab && cargo audit)` |
| Tactical scenarios | `(cd gomoku-bot-lab && cargo run --release -p gomoku-eval -- tactical-scenarios)` |
| Lethal scenarios | `(cd gomoku-bot-lab && cargo run --release -p gomoku-eval -- lethal-scenarios)` |
| Web typecheck | `(cd gomoku-web && npm run typecheck)` |
| Web unit tests | `(cd gomoku-web && npm test)` |
| Capture/export/audit tool contracts | `(cd gomoku-web && npm run test:tools)` |
| Web production dependency audit | `(cd gomoku-web && npm audit --omit=dev)` |
| Firestore rules | `(cd gomoku-web && npm run test:rules)` |
| Static release packages and rollback | `python3 -IB -m unittest discover -s scripts/edge` |
| Cloudflare routes, public reads and Wasm ranges | `node --test scripts/edge/worker.test.mjs` |
| Production build/direct routes | `(cd gomoku-web && GOMOKU_BASE_PATH=/ npm run build)` |
| Local browser smoke | `(cd gomoku-web && npm run playtest:smoke)` |
| Full local browser flows | `(cd gomoku-web && npm run playtest)` |
| Chromium / Firefox / WebKit flows | `(cd gomoku-web && npm run playtest:engines)` |
| Emulated cloud application continuity | `(cd gomoku-web && npm run test:cloud)` |
| Cloud conflict/account/reset repetition | `(cd gomoku-web && npm run test:cloud -- --grep 'C[467]' --repeat-each=5)` |
| Opt-in browser profiling | `(cd gomoku-web && npm run profile:browser)` |

Install the Rust audit command once with `cargo install cargo-audit --locked` if
it is not already available.

With `PLAYWRIGHT_BASE_URL` unset, ordinary browser commands use port 8001.
Locally, Playwright builds and starts a preview unless it finds an existing
server to reuse; verify that an existing listener serves the intended build.
Set `PLAYWRIGHT_BASE_URL` only when managing the target preview yourself. CI
starts its own preview of the preceding production build and refuses reuse.
The full browser lane includes keyboard completion/replay, denied
quota/corrupt/newer storage, and repeated bot-worker failure/recovery on desktop/mobile.
CI runs the full journeys across Chromium, Firefox, and WebKit against its
preceding production build and retains failure screenshots/traces for seven days.
Install those engines with `npx playwright install --with-deps chromium firefox webkit`.
Engine automation is distinct from physical mobile-browser acceptance. Real
OAuth, physical-device continuity, and a real screen reader still require their
own acceptance evidence.

Run `npm run typecheck` and `npm test -- src/i18n` for the
[language pack contract](../app/architecture.md#adding-a-language-pack).
The 老程 variant and a test fixture share the Chinese locale. Check nested overrides,
formatter signatures, Home and tab titles, storage and browser reset,
and switching without replacing an input element. The selectors display
English, 中文 and 老程. The stored Simplified Chinese ID remains `zh-Hans`.
Check that `/?lang=zh`, `/?lang=zh-Hans` and `/?lang=laocheng` override a saved English
choice for one visit. Reload the cleaned URL to recover the saved choice.
In Settings, check the prompt to save a linked language, including when
browser detection would select it. An explicit saved choice of the same
language needs no prompt. A failed write should show the storage warning.
Verify the Guide anchor, shared replay fragment, public return page and
copied links. Developer entries should ignore the parameter.

For replay boundaries, start on the timeline and use Tab and Enter
without refocusing the buttons between steps. Check both ends and
autoplay, then click a button after tabbing to it. Only a disabled
keyboard target should return focus to the timeline.

After Chinese copy or font changes, run
`uv run --script scripts/build_chinese_fonts.py --check` in `gomoku-web`.
The [font notes](../../../gomoku-web/assets/fonts/README.md) cover regeneration.
The language journeys check the 中文 and 老程 labels on an English visit,
local font loading on a switch, fallback after a failed font request
and board geometry across language changes. Check that the font samples
and license links on `/visuals/` also work in the standalone developer export.

Player and cloud fixtures default to `en-US`. The bilingual cases set a
browser locale or use the visible switch. Run
`npm run playtest:engines -- playtests/language.spec.ts playtests/laocheng.spec.ts playtests/accessibility.spec.ts playtests/shared_replay.spec.ts playtests/smoke.spec.ts`
from `gomoku-web` for a focused pass. Check both Guide positions, the
keyboard and touch continuation, private drafts, storage failures, lazy
loading and recovery. The Chinese scans include 320 and 390 px widths
at 200% root text size. The replay and smoke tests cover the extra return
control on a public replay, canvas and keyboard alignment after rotation,
input after a header moves the board, and scrolling through Settings on a
landscape phone. At 1366 × 480 with doubled text, `playtests/profile.spec.ts`
opens a finished game and checks the restored replay button in both languages.
Check the 老程 Home dialog and the first successful undo. Resume a 中文
game through 老程 Home, then confirm a new game from Match and from
Settings in separate runs. Only the new game should answer.
In the first Guide example try the disabled controls at the end before
stepping back and forward. Click at the visible button coordinates so
automatic scrolling cannot mask a clipped reply. Check short windows
(390 × 600 and 1280 × 612) and enlarged text. Repeat the move and try
the slider or autoplay to check that the reply stays quiet.
Cloud case C24 checks that a two-line public name clips the next emoji
cleanly at 320 px and that switching packs preserves a publication draft. Synthetic composition events and automated scans still
need native input and screen-reader review.

The cloud command owns a demo-only Auth/Firestore emulator pair, disposable
accounts, the actual repository rules, and a separate `dist-cloud` preview on
port 8013. It refuses occupied ports, stops its own process groups, and blocks
non-loopback identity/database requests. The SDK still loads Google's static
GAPI library; cosmetic widget assets and generic telemetry/connectivity probes
are fulfilled locally. All account and data writes stay in the emulators. The
default run uses Chromium, Firefox, and WebKit for the continuity and sharing
scenarios C1–C26, developer boundary cases D01–D02, mobile layout case M01,
and supported embedded redirect. CI also repeats the conflict, account-switch,
and reset cases five times with fresh state. The
[unattended evidence ledger](../../archive/reconciliation_2026_10/v0_5_unattended_evidence.md) records
scenarios, fixture-only timestamp eligibility, and the difference from real OAuth.

The [startup suite](../../../gomoku-web/cloudtests/startup.spec.ts) also
holds and aborts the built SDK request. Keep the request-count assertion
when changing chunk names. The tests need to reach a bot reply, save and
reopen a guest replay, then prove an account restore leaves that copy local.
The regular browser suite covers reload after a failed player-session
download and checks that developer routes never open player storage.

The [popup test](../../../gomoku-web/cloudtests/popup.spec.ts) visits the built
preview on `localhost` with `127.0.0.1` as its configured Auth domain. That
selects the public site's popup policy. Both emulator windows stay on the
same loopback host. The test checks for a quiet guest startup, saves a replay,
reloads without the Google helper, verifies the same replay in a second
browser context and signs out. A second test blocks the Google helper,
plays a turn after the sign-in error and retries in the same tab. A real
Google account return still needs separate verification.

CI runs the offline [static release tests](../../../scripts/edge/README.md).
Verify the live Worker and Pages origin separately when publishing.

On Linux hosts missing WebKit libraries, `npm run test:cloud -- --container`
keeps Java/emulators on the host and runs Playwright in the qualified Ubuntu
container. The launcher selects the image matching the installed Playwright
version and uses the image's browsers by default. To use a host browser cache,
set `PLAYWRIGHT_BROWSERS_PATH` to a directory with the matching browser revisions.
Ordinary browser output uses `test-results/browser`; cloud output uses
`test-results/cloud`, allowing independent lanes without clearing each other’s
artifacts. See [v0.6 evidence](../../working/v0_6_evidence/README.md) for exact
candidate commands, logical storage operations and scope limits. Routine browser
captures stay in test output; set `GOMOKU_WRITE_EVIDENCE=1` only when intentionally
refreshing the checked-in candidate screenshots.

When a manual preview owns the default ports, set `GOMOKU_CLOUD_PORT_OFFSET=1000`
for `npm run test:cloud` (including `-- --container`). This runs the same lane
against its own port range, generated emulator config, build and artifacts;
the container inherits the offset. The command still refuses occupied ports
and only terminates its own process groups. A zero/default offset keeps the
existing CI ports and `dist-cloud` behavior.

The profiling lane builds its own production preview on port 8012 and writes
JSON under ignored `gomoku-bot-lab/outputs/browser-profile/`. Set
`GOMOKU_PROFILE_OUTPUT` to retain it elsewhere. It records build/host identity,
five fresh/warm startup pairs, 108 fresh-worker bot requests across 12 validated
positions, three reused-worker positions, 18 uncached analyses across six
replays, cached revisits, active cancellation/replacement, and 30 navigation
cycles. Its frozen manifest is checked with the current Wasm core and the served
binary before timing. Diagnostic trigger breaches add five independent trials;
watchdogs and incomplete counts stay visible. Latency triggers are diagnostic
and profiling remains opt-in. It uses Chromium CDP for page CPU throttling and
main-heap metrics;
worker/Wasm/GPU heap and physical-device performance require separate evidence.
The [October review measurements](../../archive/reconciliation_2026_10/v0_5_review_evidence.md#browser-cost-and-worker-ownership)
document the samples and their provisional diagnostic expectations.

## Visitor reads

Use a disposable public profile with four pages. Create only absent
documents and require their last observed versions on updates and cleanup.
Exercise an empty list, a sparse list, all 32 games, a legacy root and a
changed generation. Confirm malformed or oversized responses never open
a replay and a denial never retries through the SDK.

In [C25](../../../gomoku-web/cloudtests/sharing.spec.ts) replace all nine
games without changing the page counts, first in a new generation and
then with sharing still enabled. On Next page,
check that the stale identity and replay links disappear, the reload
button receives focus and both pages show the new games after reloading.
Test Back both before and after the delayed response. A late denial
must clear the old list while preserving a newer profile or a different
player. A late network failure must leave the restored page alone.

In C26, make the second page temporarily unreadable. Before clicking
anything else, check that the alert and focused **Retry page** button
are both in the viewport. Keep the first eight games available. Restore
the second page and press Enter to open game nine.

In C27, hold the board download while opening a shared replay. Check
that the loading screen replaces the clickable list. Twice before the
download finishes, go Back, check the profile title and focused link,
then reopen that game with Enter. Release the download. One Back from
the board must restore the same link.

The [browser startup tests](../../../gomoku-web/playtests/reconciliation.spec.ts)
hold the player shell to check that a direct public link starts loading
the route and decoder in parallel. Fail the optional preload and verify
the screen opens. Fail the route itself and check recovery on reload.

On the candidate and production, allow the browser to reach only the game
host. Check that a visible listing opens at the saved move. Reload after
withdrawal and after disabling the profile. A portable link copied earlier
must still open. On the direct Pages origin, allow Firestore too and
confirm the unmarked HTML 404 selects the SDK. Rehearse a rollback and
restore with open tabs. Remove the fixture and verify all five paths.

Use the emulator for owner access to a disabled profile and for writes.
Anonymous visitor tests cannot verify real Google sign-in or private sync.

## Dependency Maintenance

Cargo, npm, and GitHub Actions updates are reviewed and applied manually during
maintenance passes and release preparation. Routine changes go directly to
`main` after local review and validation. Scheduled Dependabot version PRs
and automatic security update PRs are disabled. Check npm and Cargo
directly at release time. Do not rely on GitHub notifications to confirm
the dependencies are up to date.

1. Review upstream release notes and update dependencies in small, scoped
   batches. Check the current Rust stable toolchain for new lint failures too.
2. Preserve the generated local `gomoku-wasm` dependency when updating npm.
   Rebuild Wasm when Rust dependencies change and refresh the web dependency.
   npm updates remain manual because Dependabot cannot resolve that generated
   local package.
3. Run the relevant checks above, including Rust and npm production dependency
   audits. Use browser smoke when an update can affect player-facing behavior.
4. Review manifest, lockfile, and workflow diffs before committing, then verify
   CI on the pushed `main` commit. Refresh curated reports only when their
   behavior or source data changes.

Current overrides and upstream audit limits are tracked in
[`Dependency Maintenance Notes`](../../working/dependency_maintenance.md).

## Test Design

Tests in this repo should protect durable behavior, not the temporary path used
to debug a bug.

Keep tests when they define one of these contracts:

- Core Gomoku/Renju rules and legality.
- Search behavior that a player or report depends on.
- Scan/rolling parity for optimized implementations.
- Wasm/public API shape.
- Replay analysis outcomes and annotation contracts.
- Saved profile, replay, and report schema behavior.

Prefer table-driven scenario coverage over one-off bug fixtures. A regression
test that starts as a narrow bug reproduction should be consolidated into the
nearest scenario table or behavior contract before commit whenever possible.

When several consumers need the same tactical or analysis semantics, keep one
owned mapping/helper below the UI or report layer and test the consumers as thin
adapters. Avoid copying role/outcome switch statements into every route, report,
and bridge path; that makes later tactical wording changes drift-prone.

Avoid tests that only lock internal implementation details:

- Helper names or private call paths.
- Exact intermediate candidate counts, unless the count is a report contract.
- Exact timing or metric values, instead of metric presence/invariants.
- Retired experiment names or compatibility paths we intentionally broke.
- Long replay fixtures when a smaller shape/scenario demonstrates the same
  behavior.

Before committing test changes, do a test hygiene pass:

- Classify new tests as `contract`, `scenario`, `regression-to-merge`, or
  `temporary scaffold`.
- Merge `regression-to-merge` cases into scenario coverage when practical.
- Remove `temporary scaffold` tests.
- Keep slow integration tests only when they protect behavior that cannot be
  covered by a smaller unit/scenario test.

## Developer-area validation

The public developer tree must not initialize Auth/private state or Phaser/Wasm,
including with a persisted sign-in. `playtests/developer.spec.ts` checks direct
entry, module/network/storage isolation, query/history, comparisons, source
sprites, keyboard, recovery and desktop/narrow/landscape/enlarged text.
`cloudtests/developer.spec.ts` checks cached emulator sign-in and a held private
write across navigation. Run these in all three engines after shared-shell work.

`npm run test:tools` runs the Node capture, export-output and audit-readiness
contracts in CI as well as locally. The output guard uses native Git, keeping
these checks independent of an agent's command-wrapper tools.

The ordinary build and cloud harness publish the same allowlisted static
assets/reports/review records and direct-entry route inventory. Review exporters
use the same typed record and React viewer as the site. Validate delivered media
hashes and controls under the real export prefix; a successful build is not
browser or human acceptance. [Developer area](../app/developer_area.md) and the
[capture procedure](../../working/ui_screenshot_review.md) own these contracts.

Game/core-independent content iteration needs relevant type, data/media, build
and browser checks; it does not need a new Rust tournament or renderer redesign.
Root player/developer lifecycle changes still need the ordinary game browser
lane and emulator continuity/race coverage. Keep current automated results,
production publication and physical/real-account acceptance separate.

Concurrent secondary Playwright commands must use distinct `--output`
directories; each CLI run owns and cleans its output directory, including traces.
