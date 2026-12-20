# Gomoku2D 0.8.0 internationalization plan

**Release preparation, December 19, 2026 (Pacific).** The bilingual player
is ready for the 0.8.0 release process. See the
[candidate checks](#candidate-checks) for results and release limits.

The December 18 plan below includes the December 19 scope update for
language packs. The original planning measurements are preserved.
Bryan reviews the Chinese voice and release scope. The web maintainer owns
the implementation and evidence.

## Outcome

Ship a complete **English and standard Simplified Chinese player experience**
on the existing board. Someone opening a shared game can read it in Chinese,
switch to English at the same move, play a different line, and return to the
same replay. The sender and recipient can choose independently.

Use **Gomoku2D** in both languages. A possible release title is
*v0.8.0 — play and review games in English or Simplified Chinese*.
Shipping real Chinese alongside the infrastructure forces the design to handle
word order, short labels, input methods, diagrams and error recovery. An
English-only extraction is a useful internal milestone.

The tags for 0.3, 0.4, 0.5 and 0.7 started at `.0`. The 0.2 and 0.6 lines
started at `.1`. Use 0.8.0 for the first bilingual release. A descriptive
subtitle fits the [release history](../archive/release_history.md).
The 0.8.0 candidate offers English and standard Simplified Chinese. The
[language pack contract](../reference/app/architecture.md#adding-a-language-pack)
also supports full translations and optional variants. An authored Chinese
edition (《老程的五子棋》, proposed ID `chengyu`, label 程语) can reuse
Simplified Chinese in 0.8.1 and replace selected messages. It would appear
in the same language control and require an explicit selection. Review that
voice and the later notebook theme separately. The board stays unchanged.

## Scope and navigation

| Surface | Player experience to cover | Language control to try |
|---|---|---|
| Home, Settings | Title, one-click play, active vs next setup, advanced bot controls, hints, touch help, links and version | Visible English / 简体中文 on Home near the version and at the top of Settings, outside the game settings form |
| Local match | Turns, clocks, hint explanations, touch confirmation, keyboard instructions, bot pause/retry, next round, win/loss/draw, game replacement | Existing Settings → Back to game. Keep the compact match header and board space |
| Replay, including shared, stored, continued and listing edit | Loading, invalid links, playback, analysis, continuation, return, save, share, publish, edit and unsaved changes | In-place 简体中文 / English action in the header, also on failure pages. Keep it reachable with a panel open |
| My profile and public player | Guest and account state, names, statistics, My games, Saved replays, conflict/import review, publication management, visibility, reset/delete, unavailable and offline states | Direct switch on both pages, including missing and private profiles. Keep editing in place |
| Rules and Guide | All prose, tables, tactics, accessible diagram descriptions, example prompts, share/account help and section links | Direct switch in page navigation. Preserve section and focused heading when following anchors |
| Across player routes | Page titles, loading and recovery, empty states, notices, clipboard fallback, tooltips, live regions, confirmations and icon-only actions | Use the same preference, including direct entry and lazy loading failures |

**English surfaces.** Keep Dev, Visuals, Lab, historical evidence, repository
docs, external provider screens and policy bodies in English. Mark English
destinations in Chinese navigation. Keep the policy return path usable and
the English text correctly tagged. Review the local-storage wording and
reset exclusions against the actual new preference before release. Keep
the static HTML, no-script links and social cards English. A Chinese landing
URL, indexing and separate share artwork are independent publishing decisions.
Describe the release as bilingual play and review.

## Language contract

1. Register pack IDs `en` and `zh-Hans`. An explicit selection wins. Read
   one local storage key, `gomoku2d.ui-language.v1`, containing only
   the ID. Store only on a deliberate selection, including choosing the
   current automatic language. In Settings offer **Use browser language**
   (跟随浏览器) to remove just this override and resolve again. Never infer
   language from a name or UID.
2. With no valid selection, walk browser preferences in order, falling back
   to the browser's single language if the list is absent. Match English,
   explicit `zh-Hans`, and scriptless Chinese for CN or SG. Treat bare `zh`
   as Simplified unless a Traditional Chinese tag has already been skipped.
   Skip explicit Hant, scriptless TW/HK/MO, malformed and unsupported tags.
   Default to English. Script takes priority over region. Apply the same
   rule to returning players, without probing old profiles or signing in.
3. Apply an explicit switch in place. No reload, route change, history entry,
   dialog dismissal, game restart, analysis restart or new account work.
   Preserve the current ply when paused, autoplay state when running, side,
   clocks, bot turn, active settings, hint toggles, draft, panel, scroll
   context and focus. Let normal gameplay, playback and sync continue.
   Compare Match → Settings → Back to game against the same trip without
   switching. The active game survives both trips. Today's route change
   clears a pending touch selection. Neither trip should place a stone.
4. Keep the choice in memory if the preference store is unavailable. Explain
   that it will only last on this page when a save or removal fails. Ignore
   invalid data without rewriting it on read. Never report loss of game
   storage solely because this preference failed. An open tab keeps its language until the
   user changes it there. A reload or new tab reads the last successful save.
5. Sign-in, sign-out, account switching, profile reset and cloud deletion
   leave this browser preference alone. Clearing site data removes it. A
   received link always uses the reader's preference. Add no language fields
   to links, profile settings, analytics or application requests.

| Stored choice | Browser preferences | Expected UI |
|---|---|---|
| `en` | `zh-CN` | English |
| `zh-Hans` | `en-US` | 简体中文 |
| missing | `fr-FR, zh-Hans, en` | 简体中文 |
| invalid | `zh-SG, en` | 简体中文, storage untouched |
| missing | `zh-TW, zh, en` or `zh-Hant-CN` | English, Chinese selectable |
| missing | `zh` or `zh-Hans-HK` | 简体中文 |
| unavailable | no supported entry | English, switch still works |

## Engineering boundaries

### Text and lifecycle

- Derive IDs, labels and locale mapping from one
  [registry](../../gomoku-web/src/i18n/languages.ts). Browser detection
  considers base languages in preference order. Variant IDs select text
  and inherit the base locale for `lang`, dates and numbers. A single
  `shell.gameTitle` supplies the Home heading and document titles.
  Home and Settings list all packs. Other player pages keep the one-click
  switch with two packs and offer a native list when there are more.
- Start with small typed TypeScript catalogs and React context. Split by
  feature, colocating both languages with the existing lazy route chunks.
  Load essential shell, recovery and preference text synchronously. Import
  both versions of a feature together so switching needs no fetch. Compare
  compressed initial, match, replay and Guide payloads with a matched English
  build before expanding this choice. Revisit a library if translator tooling,
  additional languages or plural rules justify the cost.
- Give each message a semantic identity and typed parameters. Require
  full translations to satisfy the English signature. Check partial
  variants against those same keys and signatures. Model headings, links
  and emphasized phrases as structured content with stable IDs. Keep route targets and
  examples in code. Never concatenate translated fragments to construct a
  verdict or inject translated HTML. Use full English singular/plural forms.
  Missing keys, wrong parameters and untranslated player strings fail review.
  A runtime recovery string is a last resort.
- Keep the preference in memory across player route changes, including a
  round trip to Dev. Keep
  [App](../../gomoku-web/src/app/App.tsx) free of game, cloud and profile
  imports. Developer entry stays English and does not initialize player state.
  A tiny standalone preference module can defer its first read until player
  entry. Keep full player catalogs out of the developer path.
  Preserve the standalone Auth-only split for shared replay and public player
  in [PlayerApp](../../gomoku-web/src/app/PlayerApp.tsx). Set the effective
  document language and title on entry, switch, failure and return. Mark
  English passages and language names with their own language where needed.
- Prefer stable locale-independent state plus a presentation function.
  Parameterize visible dates, times, win rates and units with the UI locale,
  retaining browser time zone, precision and clock behavior. Keep ISO values,
  row order, coordinates, engine codes, version and search settings stable.
  Keep existing Latin pixel art, icons and numeric sprites. Use a system
  Simplified Chinese font stack, normal tracking and measured line heights
  for Han text. No full CJK font download or new board assets.

### Places where English affects behavior in 0.7.2

Paths below are relative to [gomoku-web/src](../../gomoku-web/src/).

| Boundary | Work before translating |
|---|---|
| `profile/player_stats.ts`, `routes/public_catalog.ts`, `ProfileRoute`, `PublicPlayerRoute` | `Win`, `Loss`, `Draw` drive totals and styling. Map stable outcomes to text at render time. Replace the full English sentence that controls the manual profile-link input with explicit copy state. |
| `profile/local_profile_store.ts`, `cloud/cloud_promotion.ts` | `Guest` identifies the local default during promotion. Localize a known role, never rewrite the name field or treat a typed Chinese name as a sentinel. |
| `core/bot_config.ts`, `match/saved_match.ts`, `replay/replay_examples.ts`, `replay/portable_replay*.ts`, `routes/ShareReplayPanel.tsx` | Keep preset labels and names in saved data, generated `Player 1/2` aliases, engine specs and wire attribution stable. Translate example prompts by ID. Show localized difficulty separately. A share preview must show the exact names the recipient gets. |
| `replay/replay_analysis_overlays.ts`, `use_replay_analysis.ts` | Keep side values, marker roles, shape codes and result facts stable. Format the summary after analysis. Locale must not change match object identity or cache keys. A recorded result survives a failed search. |
| `routes/GuideRoute.tsx`, `RulesRoute.tsx`, public stats tiles | Replace label-based React keys with stable IDs before labels change. Keep the same diagram and board instances, cell focus and frame order. |
| `components/Board/Board.tsx`, `routes/LocalMatchRoute.tsx` | Localize the DOM grid, all 225 cell names, annotations, position announcements, actions and keyboard help. Keep pointer mapping, board geometry, overlays and engine messages independent of locale. |
| `routes/ReplayDetailsPanel.tsx`, `ReplayRoute.tsx`, `PublishReplayPanel.tsx`, public and local name fields | Respect IME composition on Escape, Enter and edits at length limits. Make draft guards read the current language, including browser Back. Avoid committing partial composition to local or cloud names. Leave native browser-owned prompts to the browser. |
| `routes/ReplayLibraryReview.tsx`, `replay/replay_library_*.ts`, `cloud/*`, `routes/use_replay_continuation.ts` | Separate operation outcome, storage destination, conflict and retry state from prose. Use safe localized errors with a next action. Retain useful distinctions such as device save succeeded but sync failed. Keep raw exceptions out of player copy. |

No changes to Rust/Wasm behavior, Firestore schemas or rules, saved games,
portable v1 encoding, ownership, privacy defaults or replay identity. Preserve
URLs, fragments, query parameters, return tokens, guide anchors, private
draft guards and existing Pages fallback behavior. Preserve user text under
the exact current validators. Private titles and notes use 80/280 Unicode
code points and 320/1,120 UTF-8 bytes respectively. Test boundaries separately
from public names and titles. Avoid blanket normalization of user content.

## Editorial baseline

Write natural Chinese instructions from the behavior, then check against the
English meaning. These samples are for review. Preserve the short, direct
[UI voice](../reference/app/ui_design.md). Explain a rare term once in Guide.
Use 你 when the player needs to act and 黑棋 or 白棋 when explaining a position in
someone else's game. Count moves with 手 and games with 盘. Use one verb per
button. A result names the winner, a forecast names the opportunity, and
an uncertain search says what remains unknown. Keep the same terms in
visible controls and screen-reader text. Review the copy in order on a
phone, including an interrupted or lost game.

| Context | Draft Simplified Chinese | Meaning that must survive |
|---|---|---|
| Home | 和电脑下一盘五子棋，复盘时换一步试试。 · 下棋 / 我的 / 设置 | One click still opens the current game or starts one |
| Rules / difficulty | 自由规则 / 连珠规则 · 简单 / 普通 / 困难 / 自定义 | Keep rule-specific examples, including exact five, overlines and forbidden moves |
| Match | 轮到你了 / 电脑在思考 / 落子 / 悔棋 / 下一盘 | Selection and placement differ on touch. Next round swaps colors |
| Playback | 复盘 / 从这里接着下 / 继续刚才的对局 / 返回原谱 | Branching and resuming a branch are distinct. Finish adds a game |
| Position | 空棋盘 / 第 27 手后 / 终局 | Opening after 27 means the next move is 28 |
| First Guide replay | 白棋有必胜走法 → 白胜 | Resolved analysis at 26–27 versus the actual result at 28 |
| Escape markers | E 这手能破掉这一路。 P 这手也许能挡住，计算还不能确定。 | Neither promises survival against every line |
| Distribution | 分享链接 / 保存棋谱 / 发布到公开主页 | Whole game by link, private study copy, explicit public listing. Private annotations never leak |
| Failure | 链接不完整，请对方重新复制棋谱链接。 | Missing payload only. Distinguish invalid, unsupported and temporarily unavailable |

Read the Guide examples together. Leave the winning coordinate for the
player to discover. The examples keep their original starting positions.

> **例局**
>
> 这两盘都是电脑对弈。打开棋谱不会把它加到「我的对局」或「已存棋谱」里。
>
> **白棋怎么赢？**
>
> 退一手看看。白棋下在哪儿能连成五子？
>
> **换一步试试**
>
> 打开棋谱，前 26 手已经下完了。点「从这里接着下」，你执黑，下第 27 手。

For sharing, try “拿到链接的人都能回放整盘棋。复制前，先核对双方的名字和个人主页链接。”
For a new local copy with the default opening, try
“棋谱已存到这个浏览器。下次打开时，从终局看起。” Give an existing copy and an
account save their own accurate feedback.

Review account copy against [sharing data](../reference/backend/sharing_data.md)
and the current flows, including guest import versus account merge, opt-in
statistics and refresh, disabling visibility, unpublishing, guest reset,
account reset and cloud deletion. For each, identify affected owner, what
changes, retained data, existing links, sign-out and retry behavior. In
particular, deleting cloud data clears downloaded history and queued updates
in this browser, preserves locally saved games and replay copies, and leaves
copied links and the Google account alone.

## Delivery order

Use small reviewable changes. Keep partial translation in local previews
until all player surfaces pass together. Each step has an observable exit.

| Step | Deliverable | Exit check |
|---|---|---|
| 1. Lock the baseline | Map routes, states, dynamic copy and accessible names. Mark each item shared data, localized UI or an explicit English exception. Capture English mobile and desktop references. | Agree on the terms above and the browser default. Pin representative English strings, bot names, sample links, private saves and stats as compatibility fixtures. |
| 2. Build the language layer | Selection, storage, typed messages, number/date helpers, document language, recovery and Home/Settings entry. Separate language from translated control flow. | Selection tests pass, including denied storage, reload, direct entry and Developer isolation. English behavior stays green. |
| 3. Prove one complete game | Home → Guide example 1 → shared replay → continuation → result → source. Include player controls, ARIA, the first resolved verdict, save and share. | Pass the replay exercise below in both directions. Inspect paired desktop and mobile captures before expanding. |
| 4. Finish play and learning | Match and settings variants, keyboard/touch help, all replay states, hints and diagrams, both rulesets and both Guide examples. | End a game, handle paused bot and failed analysis, and recover by keyboard and touch. Verify examples, hashes, marker explanations and move counts in both languages. |
| 5. Finish ownership and recovery | Profile, names, saved/private details, import/merge, publication, public returns, clipboard fallback, sync, reset/delete, errors. | Emulator and adverse-storage cases preserve identity, data boundaries, choices, focus, visibility and accuracy of consequences. |
| 6. Review and release preparation | Close the text inventory. Review connected Chinese copy, English regressions, direct loads, bundle cost, accessibility, test selectors, media, reference docs and release notes. | Record exact build evidence, remaining human checks and a release decision. No tag or deployment follows from this draft. |

### First end-to-end exercise

1. With an empty guest library, open the first [Guide example](../reference/app/replay_examples.md)
   in English. It opens on the finished board. Save once, pause at 27, then
   switch to Chinese in the viewer. Preserve the URL, selected move, source,
   seats and loaded analysis. The page should say White can win by force.
   Reserve the completed result for the last move.
2. Go back to 26 and forward to 27. Check Black then White to move. Share at
   27 in both languages with identical options. The generated links should
   match each other, including the explicit opening. The original example
   link can omit that opening. Open each in a fresh context and verify the
   same names, all 28 moves and the chosen position.
3. Choose 从这里接着下 at 27. Play F11 as White by keyboard on desktop and
   by selecting then confirming on touch. Check a win, one new completed
   game, and return to the original replay at 27. Advance to 28 for 白胜.
   Reopen the original in English. Check one study copy, initially at the
   final board, and no duplicate history, stats or account operations.
4. Repeat in reverse. Separately exercise the 36-move example starting at
   26, the continuation undo floor, cancellation of replacement, browser
   Back/Forward and a draw. A draw permits replay and continuation without
   promising tactical analysis.

### Acceptance matrix

| Layer | Evidence to collect |
|---|---|
| Catalog and domain | Typecheck both catalogs and parameter shapes, inventory literal JSX, props, string builders, worker messages and hidden labels. Test 0/1/many, dates, empty vs final, bounded E/P, combinations, missing and failed searches. Use independent expected text in assertions. |
| Identity | Compare portable bytes for fixed inputs and opening, fingerprints across openings, default and customized names, disabled profile links, public statistics, analysis cache reuse and storage before/after selection. Include names literally equal to Guest, Black, Normal Bot and 访客. |
| Browser | Keep the full existing English suite. Add the exercise and focused bilingual cases in Chromium, Firefox and WebKit. Force locale in fixtures. Check direct URLs, base path, SPA fallback, invalid hashes, stale tabs, offline/denied storage, manual clipboard recovery and error boundaries. Check a fresh Dev route for no player initialization. |
| Input and layout | 320/390 portrait, 844 × 390 landscape and 1280+ desktop. Repeat narrow screens at 200% CSS text. Check document, inner scrollers, targets, visible labels, board fit, controls, focus and scroll return. Include mixed names, long translations, 80/81 and 280/281 code points, emoji, multiline notes, partial IME edits, Escape, Enter, blur and cancelled drafts. |
| Account | Use Auth/Firestore emulators for guest promotion, account swap, sync errors, restore, merge conflict, profile opt-in, private vs public edit, unpublish, both resets and deletion. Compare operations with a no-switch control. Language alone must add no account read/write, history mutation or listener. |
| Human | Read the whole journey in Chinese, including a losing line and a destructive prompt. Check a physical phone keyboard, a desktop IME, screen-reader speech and browser zoom separately. Record open real-account and device checks under the existing deferral policy. |

**Release and recovery.** Use the [testing matrix](../reference/ops/testing.md)
and [release runbook](../reference/ops/release.md). Include web typecheck,
unit and tooling tests, guest and Pages builds, browser and cloud lanes, rules
tests, required audits and the existing CI checks. Rehearse English capture
recipes and route publication. After scope approval update the roadmap.
At release preparation update the package, lockfile, changelog, player docs,
storage disclosures and media as warranted. Verify CI for the exact versioned
commit, then independently check GitHub Release, Pages and Firestore if
publication is authorized. Compare the new manifest, route shells, language
resources and guest journeys on the served build.

Block release on identity changes, wrong results, misleading visibility or
deletion copy, lost input, an unreachable critical action, or an English
regression introduced by this work. Record inherited large-text limits
separately. If the new build fails, redeploy the last verified compatible
Pages build using the runbook (currently 0.7.2). It ignores the extra key.
Check existing games and links without clearing user data. No data migration
or rules rollback is anticipated.

## Planning evidence and limits

The plan uses `71fdb17`, the documentation closeout for
[0.7.2](../archive/v0_7_2_release.md) at `8c803d1`. No app files differ
between these commits. The archived Pages
artifact `17224714755` matched the [release manifest](../archive/v0_7_2_release_manifest.json)
for the tar and all 614 files. Tests below ran locally with external requests
blocked, fresh guest sessions and Playwright 1.64.1. They establish the
starting point only.

- Static sizing followed local TypeScript imports from the web entry and
  replay analysis worker, excluding the developer branch and policy text.
  The 26 TSX files contained 340 JSX text nodes with Latin letters, 74
  static `aria-label` / `title` / `placeholder` / `alt` attributes and two
  `aria-description` attributes. This includes repeated fragments and
  excludes expressions, custom props and plain TS helpers. Count sites,
  then classify meaning before estimating translation work.
- The English exercise from Home through saving, sharing at 27, playing F11,
  returning to 27 and reopening the saved copy at 28 passed in all three
  engines, each with desktop keyboard and emulated touch. Each fresh run
  ended with one played game and one saved copy.
- In all three touch simulations, selecting an empty intersection enabled
  Place. Visiting Settings and returning disabled it and left the move
  count at zero. This control documents existing route behavior.
- In Chromium, Firefox and WebKit with browser locale `zh-CN`, saving
  the first example at 27 and reopening at 26 yielded one copy. Replacing
  both bot names with Chinese in a separate test link allowed a second.
  A Chinese private title with emoji and multiline note survived reload
  and stayed out of the link. The second link deliberately changed data.
- In the dirty private note, dispatching a synthetic cancelable Escape
  keydown with `isComposing=true` triggered the discard prompt in all three.
  Dismissing retained the draft. Recheck with a regression test and real IMEs.
- Seven screen states with temporary Chinese DOM text and style probes ran
  at five viewport/text combinations in each engine. At 320 × 850 and 200%
  root font size, Home's inner overflow in Chromium/Firefox/WebKit measured
  92/112/97 CSS px in English, 82/104/87 in the first Chinese layout and
  zero after trying flexible tracks, title sizing and wrapping. Document
  overflow alone missed it. These samples did not test live switching,
  native input, account sync or completed Chinese accessibility.

### Loading comparison for the first implementation

Two local Chromium runs agreed on these initial JavaScript totals. Use a
fresh 390 × 844 guest context per direct entry, block off-site requests,
wait for the main heading, the verdict on the first shared example, and
network idle. Count each requested local `.js` path once per page, including
workers. Sum file sizes after independent gzip level 9 compression. This
estimates code volume only. It excludes HTML, CSS, Wasm, fonts and images.

| Page | Files | Compressed bytes |
|---|---:|---:|
| Home | 16 | 267,324 |
| Local match | 24 | 654,179 |
| First shared replay | 31 | 699,193 |
| Guide | 22 | 651,334 |
| My profile | 25 | 316,066 |
| Dev | 10 | 90,940 |

Repeat on like-for-like Pages builds at steps 2, 3 and 6. Explain the
difference per route. Check that Home still skips the Guide and replay
chunks, Dev skips player initialization, and switching in an already
loaded feature makes zero requests for translations. Revisit the split
if an unrelated route starts paying for another feature's text.

## Candidate checks

**December 19, 2026 (Pacific).** Local work on top of `71fdb1737149`.
Version 0.8.0 is in the web package, lockfile and
[dated changelog](../../CHANGELOG.md#080---2026-12-19).
The following checks cover the local candidate before publication.

- [Language selection](../../gomoku-web/src/i18n/locale.ts) and
  [React controls](../../gomoku-web/src/i18n/Language.tsx) use one
  browser-only key. The compact button now spells out **English** or
  **简体中文**. This keeps its visible label and accessible name identical.
  In Settings the automatic choice is explicit. The language survives
  profile reset. A failed preference write leaves the choice in memory.
- The [third pack fixture](../../gomoku-web/src/i18n/variants.test.tsx)
  exercises inheritance and explicit selection in isolation. In a separate
  build, adding one variant to the registry and editing just five catalogs
  changed the title, a shared action, a nested Guide prompt, playback
  and a verdict. The game stayed on move 27 of 28 through each switch.
  The board, worker count, URL, share link, draft, and Chinese document
  language survived a switch between the two Chinese packs in Chromium,
  Firefox and WebKit. A reload restored the explicit ID. Following the
  browser cleared it. The regular builds omit the fixture.
- Type checks in deliberately invalid copies rejected a missing base,
  a missing nested key, unknown variant keys, a formatter with the wrong
  argument type and an unregistered ID. Registering a new base required a
  translation even in a catalog with no overrides. A fourth-option
  experiment in Chromium registered a synthetic base and its variant
  alongside English and Chinese. The base used separate ID and locale
  values. Detection, a manual switch and browser reset all worked using
  placeholder strings. No extra translation ships with the game.
- [Bilingual journeys](../../gomoku-web/playtests/language.spec.ts)
  cover the first example in both directions. The switch preserves the
  board instance, worker count, analysis, URL and browser history. Sharing
  after move 27 produces identical URLs. A keyboard or touch continuation
  at F11 wins. Returning brings back move 27. The saved study copy and
  completed game each appear once. The second example keeps the possible
  escape at 26 of 36 and continues running playback across a switch.
- Recorded names, generated aliases, source links and user text retain their
  identity. The English default name `Guest` can appear in a Chinese game.
  A private draft survives a switch and a cancelled Back. Code point tests
  include multiline text and emoji at 80/81 and 280/281. A public draft
  keeps its proposed or custom title. C24 checks the pending confirmation,
  public preview, copied URL, clipboard fallback and sign-out. Its request
  observer detected no extra Firestore operations during the tested switches.
- A same-origin compatibility test used locally served copies of 0.7.2 and
  the locked 0.8.0 Pages build, with external requests blocked. Save the
  first example on 0.7.2. Give it a mixed Chinese/Latin/emoji title, a
  multiline note and opening 27. Open it on 0.8.0, check the original
  library bytes, and compare the share URL at 27 before and after switching.
  A pre-existing second tab keeps its language until reload. Edit the note,
  then serve 0.7.2 again. Chromium, Firefox and WebKit each read the updated
  note, original title and opening without rewriting the library on read.
  The older client ignored the language key and left it in place.
  These were test profiles, without production account data.
- A Chromium DevTools input check selected the local name and composed
  `q`, `qi`, then `qishou`. None of these intermediate strings reached
  persistent profile storage. Committing 棋手 replaced the name. The new
  value survived a switch to English and a reload. This was browser
  emulation. The final composition event was synthetic.
- A TypeScript syntax scan of the player import tree outside the policy
  component found only the search-depth `D` as literal Latin JSX text.
  No literal English accessibility labels, alt text,
  placeholders or titles appeared in the scanned attributes. This check
  cannot classify every computed string.
- [Runtime boundary](../reference/app/architecture.md#player-language),
  [screen behavior](../reference/app/app_design.md#interface-language),
  [Chinese voice](../reference/app/ui_design.md#simplified-chinese) and
  [local data](../reference/backend/data_model.md#interface-language) are
  recorded in the reference docs.

### Reproduction and results

Use the [testing matrix](../reference/ops/testing.md). Build the Wasm
package with `wasm-pack build gomoku-bot-lab/gomoku-wasm --target bundler -- --locked`
before installing web dependencies. Run browser tests on isolated previews
with the release base path. The browser runs used the matching Playwright
1.64.1 Linux image. The cloud lane used disposable Auth and Firestore
emulators. Keep the real account and production checks separate.

| Check | Local evidence |
|---|---|
| Web | Clean installation on Node 24.24.0, typecheck, 653 unit tests, 50 tool tests, 5 release validator tests and 51 Firestore rules tests passed. The production npm audit reported zero vulnerabilities. |
| Build | All 617 guest output files matched between Node 24 and 26. The Pages configuration also produced 617 files. Each build had 44 matching index pages including the root, plus the matching 404 shell. A separate `/games/gomoku/` preview checked the examples anchor, view at 27, link, reload, language return and an actual 404 response for a missing game. |
| Browser | Guest and Pages builds each passed 405 cases. Each skipped the six Firefox/WebKit WebGL pixel cases by design. Forced Canvas runs on all three engines. The Pages run used local files and blocked external networking. |
| Account | 78 emulator cases passed across three engines. Another 45 cases passed by repeating C4, C6 and C7 five times per engine. |
| Layout | The guest build passed 672 measurements. The separate third-pack build passed 336 more. The narrow names in replay and sharing have more line height in Chinese. The long English Renju heading wraps. The accessibility suite exercises eight Chinese views, in addition to the English checks. |
| Rust | Formatting, Clippy, 354 tests, 12 tactical gates and nine lethal scenarios passed. The Rust audit retained four yanked-version warnings for `pin-project-lite` 0.2.18 and `serde`, `serde_core`, `serde_derive` 1.0.229. |
| Media | The [English README clips](../assets/README.md#gameplay-and-analysis) were refreshed from the verified guest build. Each is 960 × 720, six seconds and 30 frames. Archived comparisons and social artwork stayed intact. |

The layout probe visited Home, Match, Settings, the first shared example at
27, the same replay with a public return action, its sharing panel,
three Profile tabs, an invalid public player, an
incomplete share, a missing public edit, Guide examples, Rules, Privacy
and a missing local game. Each language ran in Chromium, Firefox and WebKit.
Use 320 × 900, 390 × 844 and 844 × 390 with root text at 100% and 200%,
then 1280 × 900 at 100%. Wait for fonts and five animation frames so
the canvas and keyboard grid can resize. A fixed delay could sample the
previous canvas height while enlarged type was still reflowing. All
documents fit horizontally. Check visible
elements for more than 2 px of horizontal excess outside text inputs and
intentional ellipses. Check hidden or clipped overflow for more than 3 px
of vertical excess. These measurements supplement visual review.

The extra public return action exposed a horizontal overflow at 320 px
with doubled text. The English header lost up to 86 px off the right edge
of the screen and the Chinese header lost 17 px. The controls now wrap.
A [browser test](../../gomoku-web/playtests/shared_replay.spec.ts)
checks that Return, My profile and Home fit in both languages and that
Return still goes to page 2 of the originating public profile.

### Initial JavaScript comparison

The [planning measurement](#loading-comparison-for-the-first-implementation)
uses the same direct-entry procedure as the candidate. Compare the 0.7.2
served files with a fresh local Pages build. Install the locked packages
with `npm ci` (Vite 8.3.8) and build on Node 24.24.0. An older dependency
cache used Vite 8.3.4 and yielded a different chunk graph. This table
uses the clean build. For consistency with the planning baseline, use
Node 26.15.1 `zlib.gzipSync` with level 9 on both sets of scripts.
Each value is a byte count. The compressor version affects these estimates.

| Direct entry | 0.7.2 | 0.8.0 | Increase |
|---|---:|---:|---:|
| Home | 267,324 | 271,097 | 3,773 |
| Settings | 278,564 | 284,134 | 5,570 |
| Local match | 654,179 | 660,094 | 5,915 |
| First shared replay | 699,193 | 713,425 | 14,232 |
| Guide | 651,334 | 659,508 | 8,174 |
| Rules | 641,227 | 647,649 | 6,422 |
| Profile | 316,066 | 328,406 | 12,340 |
| Dev | 90,940 | 93,254 | 2,314 |

The pack registry and title changes added 189 compressed bytes on Home
over the first bilingual candidate (270,908 bytes). The shell gained
selection, loading and recovery. Replay and Profile have
the most additional copy, including the ownership and publishing flows.
Home skipped Guide and replay code. Fresh Dev skipped PlayerApp, Firebase
and the board. Switching twice on Home, Settings, Guide, Rules, shared replay
and Profile fetched no translation resources. Some Chinese-first sessions
loaded the existing PixelOperator font on their first switch to English.
There is no new font download for Chinese. The existing large Board and
Firebase chunk warnings remain. The local Wasm binary differs from the
published 0.7.2 binary. Rust sources and lockfile are unchanged. The size
comparison excludes Wasm.

### Remaining review

Review the Chinese copy in sequence on a physical phone. Exercise native
Chinese input methods, browser zoom and screen-reader speech. Real Google
sign-in and production account behavior remain unverified for this build.
Check CI on the intended release commit and use the release runbook before
publishing. An authored voice and board themes remain separate proposals.
