# App Design

Scope: information architecture, player-facing flows, and screen-level UI
contracts for the current web app. Paired with `architecture.md` (runtime
boundary), `ui_design.md` (DOM shell style system), and `game_visual.md`
(Phaser canvas visual language).

This document is the canonical UI/product-design guide for the current
local-first app. It is intentionally focused on the playable surfaces we have
now. Cloud sync extends Profile and persistence, but cloud-backed features and
future online play should not leak into the default local play flow.

## Product frame

The app design is about four things:

- move the web app onto a proper FE stack
- make the UI scalable beyond one Phaser scene
- establish consistent DOM-shell and canvas visual languages
- deepen local play with richer records, replay, and rules handling

The app remains local-first by default:

- landing on the site should feel instant
- entering the player shell initializes a local profile; developer references do not
- no sign-in should be required for the core play loop

## Core design rules

### 1. One-click play

Do not put a setup flow in front of every match.

- `Play` should start a local match immediately.
- Rule selection should stay lightweight and persistent.
- The shell should feel closer to a game title screen than a form flow.

### 2. Board first

The board is the center of gravity on match and replay screens.

- Live match UI is a slim HUD, not a dashboard.
- Replay UI is transport-first, not record-sheet-first.
- No move history panel in live match.
- No move history panel in replay.

### 3. Local record before cloud profile

The app should already feel complete as a local game.

- `Profile` is really the player's local record screen.
- Stats, saved game settings, and recent matches all work without sign-in.
- Cloud-backed identity extends this record when the player signs in; it should
  not redefine the local game.

### 4. Stable shell, swappable board themes

The DOM shell should not overfit to one exact sprite pack.

- The shell stays visually compatible with retro pixel-art board themes.
- Board sprites, stones, and effects may change later as theme sets.
- Shell layout and styling should not depend on one exact board palette.
- Canvas-specific visual rules live in `game_visual.md`.

## Routes

Current canonical surfaces:

| Route | Purpose |
|---|---|
| `/` | Home / title screen |
| `/match/local` | Local match against the current local bot preset |
| `/replay/:matchId` | Saved match replay viewer |
| `/replay/shared/` | Standalone portable replay, with an optional originating public-profile return |
| `/settings` | Saved game, bot, hint, and touch-control settings |
| `/profile` | Local/cloud identity, reset/delete actions, stats, and history |
| `/player/?id=...` | Read-only public player identity, optional statistics snapshot and selected games |
| `/rules/` | Basic Freestyle/Renju rules and legality examples |
| `/guide/` | Tactics, replay/sharing help and two account-free replay examples; direct section links |
| `/dev/` | Public developer overview, separate from player/account lifecycle |
| `/dev/process/` | Prepared architecture, development and validation process |
| `/dev/reviews/` and curated case URLs | Dated comparisons, findings and screen references |
| `/lab/` | Public bot/report viewer; recorded data and DOM proof boards |
| `/visuals/` | Visual design reference for sprites, icons, UI tokens, and examples |
| `/privacy/` | SPA Privacy page for the public app |
| `/terms/` | SPA Terms page for the public app |

The developer frame and inspectors follow the [developer-area contract](developer_area.md).
Shared replay/public player retain their existing auth-aware boundary; developer
references do not initialize Auth, private state or the game engine.

Future online routes must preserve the default local-play contract and
one-click play.

## Persistent local model

The local-first model should stay simple and visible in the UI:

- the player shell ensures a local profile; fresh developer references leave it untouched
- current rule, bot config, touch control, and hint preferences are persisted
- finished local matches are persisted locally
- replay reads from saved local match history

If browser storage is denied or full, play and finished replays remain usable
in memory for the current session. A visible notice explains that new local
history/settings are not durable unless synced. Existing unreadable data must
not be replaced with a fallback profile.

The board supports arrow-key navigation, Home/End, and Enter/Space placement,
with coordinates, stones, forbidden cells, and analysis markers available to
assistive technology. Selected settings expose semantic pressed state. After
the bot runner exhausts its automatic recovery, the match shows a failed-turn
message and an explicit Retry bot action without discarding the position.

When cloud sync is enabled, it should extend these flows rather than replace
them. Local profile-to-cloud promotion copies finished local matches into private cloud
history while leaving the local copies on-device.

## Interface language

Home and Settings offer **English**, **中文** (Simplified Chinese,
`zh-Hans`) and **老程** (`laocheng`). Settings also offers **Use browser
language** (跟随浏览器).
Match uses Settings and Back to game. Both trips
with and without a language change dismiss an unplaced touch selection.
Replay, Profile, public players, Rules and Guide offer a language menu. Home and Settings list every registered language.
Compact controls show a single destination with two choices and a native
list with three or more. The browser can select only a base language.
An authored variant inherits the base language for speech, dates and
numbers. Switching in place preserves the open panel, draft,
selected move and running playback. Links copied from the game use the
reader's language.

老程 keeps the ordinary game controls. Its Home heading reads 老程的五子棋
and the Home footer opens 关于这个五子棋. The first successful undo in a
matching local game answers the Home line. Starting a new game picks up
the latest Home line. Resuming a game keeps its original opening.

In the finished Guide example, step back one move and forward one move
to read the second line beside the playback controls. Both lines share
the same space so the buttons stay put. Controls that cannot move at a
replay boundary are disabled. When a button with keyboard focus becomes
disabled, return focus to the timeline. Leave pointer use and focus on
other controls alone. Seeking, autoplay and practice from a replay leave
the reply out.

A player link can explicitly request a language for one visit. For
example, `/guide/?lang=zh#examples` opens the examples in Chinese even
if the reader usually plays in English. The language stays active while
navigating in the app. Unless that language is already explicitly saved,
Settings explains how to keep it by selecting it again. Choosing a
language or **Use browser language** takes effect immediately and updates
the preference as usual. Reloading the cleaned address uses the saved
choice or browser preferences.

With no valid override, walk the browser's language list in order. Choose
English for English, Simplified Chinese for explicit Hans or scriptless
Chinese in China or Singapore. Bare Chinese also selects Simplified unless
a Traditional Chinese preference was skipped earlier. Skip Hant, scriptless
TW/HK/MO, malformed and unsupported entries. Explicit script takes priority
over region. Fall back to English. See the [local data model](../backend/data_model.md#interface-language)
for persistence. Developer pages and policy bodies remain in English.

## Screen contracts

### Home (`/`)

Home is a title screen with immediate intent, not a setup panel.

Primary elements:

- title
- short playful subtitle or tagline
- primary `Play` action
- secondary `Profile` / record action

Optional lightweight context:

- current opponent label, e.g. `Normal Bot`
- current rule, if it is worth surfacing as passive context

Rules:

- `Play` starts immediately
- no separate confirm screen
- do not let Home grow into a full configuration dashboard
- leave negative space; the page should feel like a game title screen

### Local match (`/match/local`)

The live match screen is two visual regions:

- large board
- slim side HUD

The HUD should stay compact and game-like. Keep it to three groups:

#### A. Status

This is the loudest text after the board itself.

Examples:

- `GUEST TO MOVE`
- `THINKING`
- `NORMAL BOT WINS`

Use player-based language where possible instead of stone-only language.

#### B. Match info

Compact, quiet metadata:

- current rule
- black player
- white player
- optional move count

The goal is orientation, not exhaustive detail.

#### C. Actions

Keep the action set short:

- `New game`
- `Profile`
- `Settings`
- `Home`
- `Analyze` after a win or loss, or `Replay` after a draw, when a replay is available

Rules:

- no move list during live play
- no oversized nested cards competing with the board
- keep the side rail narrow and visually quiet
- player turn state should be obvious, but not louder than the main status line
- on narrow/tall-constrained mobile screens, allow the page to flow rather
  than letting controls overlap the board

#### Settings during a match

Rules and bot settings live on the Settings page, not in the live HUD. Changing
settings during an active game should not mutate that game in surprising ways.

- if the board is empty, applying settings can start from that setup immediately
- if a game is already underway, changed settings become the saved setup for the
  next game
- Settings offers `Play` before a game exists and `Back to game` once it does
- when the saved setup differs from a game in progress, show the next setup
  and offer `New game` alongside `Back to game`

This same interaction updates the saved local/cloud profile settings.

### Match end state

The end of a game should feel like a compact payoff, not a modal interruption.

A win or draw finalizes the round and saves its result. Undo is available
during active play. To try a different line, choose **Analyze** after a win or
loss, or **Replay** after a draw. Step back to an eligible position and choose
**Play from here**. The continuation counts as a new game when it finishes.

In a continuation, **Back to replay** reopens the position it branched from.
On that visit, **Resume game** returns to the same unfinished round.

**New game** in the game or Settings and **Play from here** in Replay ask
for confirmation before replacing an unfinished round that contains stones.

Use a stronger result block than the normal in-play HUD:

- winner/result line
- compact rule or stone-side context
- concise action row

Preferred actions:

- `Next round` swaps colors
- `Analyze` or `Replay`, depending on the result
- `Home`

Arcade shortcut:

- a primary mouse click begun on the finished board advances to the next round
- touch, pen, and keyboard board exploration keep the finished position available
- the visible `Next round` action works with every input method
- shell buttons remain visible for discoverability and navigation

### Replay Analysis (`/replay/:matchId`)

Replay Analysis opens from a finished game, `Inspect` in My games, a saved
replay or a shared link. Keep the controls and position summary compact.

Primary structure:

#### A. Status strip

Short, high-signal summary:

- analysis status
- compact analysis detail, such as the move currently being checked
- move position, e.g. `Move 8 / 23`
- rule set

Show the recorded result on the final board even while analysis is running or
if it fails. Earlier boards describe the side to move, a possible or confirmed
escape, the setup sequence or a win the attacker can force. A draw supports
replay and continuations without a tactical verdict.

In compact layouts, show the frame verdict and let it wrap. Keep the worker
detail out of the compact view so the board, timeline, and transport stay
in the primary flow.

On short landscape screens, keep the board beside a scrollable control pane so
transport remains visible without scrolling past the board. Compact names and
metadata retain their full accessible labels. Sharing/publishing still swaps the
control pane and restores the originating action when closed.

#### B. Transport controls

Transport is the main secondary UI on the page.

- `Back 2 moves` and `Back 1 move`
- `Play automatically` and `Pause`
- `Forward 1 move` and `Forward 2 moves`
- `Play from here` on a nonterminal board after at least four moves and at or
  beyond the inherited position. Explain why the action is unavailable on
  other boards.

#### C. Timeline

The scrubber is allowed, but it should stay visually secondary to the transport
buttons and the board.

Rules:

- no move list in replay
- no extra side chronology surface
- board remains the hero
- metadata stays compact and quiet
- replays default to the final board. Links, listings and edited private copies
  can specify an opening position. The scrubber reaches every move, and the
  two-move buttons stop at the beginning or end.
- timeline fill is analysis-first: neutral by default, red for the setup
  corridor up to lethal onset, and a green point marker for the latest detected
  escape
- branching from replay should preserve the current board position and rule set,
  but it becomes a new local match with undo capped at the branch point

### Profile (`/profile`)

`Profile` is a local player-record screen first, not a settings admin page.

Primary elements:

- player name / local identity
- optional linked cloud identity
- cloud promotion/import status when signed in
- My games, Saved replays and Public profile tabs in the main record area
- summary stats strip and final-board thumbnails in My games, with Inspect
  and Publish actions where the game is eligible
- private saved study copies with static board previews in Saved replays
- explicit public name/visibility, optional dated stats snapshot and publication
  management in Public profile (`/profile?tab=public`)

Public-profile management and private record controls remain separate from
the visitor surface below. Statistics are off by default and published/refreshed
explicitly from the complete My games summary. The
[0.6.1 contract](../../working/v0_6_1_public_profile.md) retains the functional
and storage boundaries.

Saved and published games open in the existing Replay Analysis view.
**Edit details** swaps the replay sidebar to a private title, note and opening
editor. **Use this board** stages the opening, and **Save details** commits it.
In Public profile, **Edit** opens the same viewer in **Edit listing** mode for
the public title and opening. The visitor list preview shows the position its
Replay link will open. Copied links keep their original opening.

Enabling a public profile uses an inline confirmation with the selected name.
Opening or canceling confirmation performs no write; editing the name or
switching account clears it. It follows the existing disable/reset interaction
language and does not opt into statistics automatically.

Publish from My games opens Replay Analysis at the final move with the publish
sidebar ready. **Choose position** opens the picker and **Use this board**
stages the position without changing a custom title.
If the profile is off, setup offers **Continue publishing this game** once it
is enabled. Publication still requires a separate confirmation. Back restores
the originating row or inspected move. **View published games** focuses the
matching listing after publication or when the game is already listed.

On mobile, keep name/status and sign-in/out visible, with secondary account and
reset controls under Profile controls. Desktop keeps those controls expanded.
The three record tabs share one row where space permits and can wrap with
enlarged text. My games shows the action labels and played time in compact rows.
Short landscape places actions at the trailing edge. Statistics reflow with
enlarged text. My games sync status belongs to My games. Saved entries use compact
paired Replay and Remove actions. Include the title in each accessible name
and distinguish repeated titles by their visible row number.

Tone:

- think `player record`, not `settings`
- keep labels short
- keep historical rows ledger-like and scannable

Rules:

- no placeholder settings that do nothing
- keep the summary above the independently scrolling history on a tall
  desktop. In a short panel, let the summary and games scroll together
  so larger text cannot hide the replay controls. Return focus to the
  originating game and scroll it into view if the layout has changed.
- during the initial account check or when the cache is incomplete, show
  a status in place of unverified totals. Keep available games visible.
- recent matches should show only the metadata needed to open the right replay

### Public player (`/player/?id=...`)

The public visitor uses the same app header, buttons and record language as
Profile. The left player card contains the public name, shared-game count,
canonical profile URL/Copy link and record disclosure. It keeps its natural
height. The right panel contains the optional dated matches/wins/losses/draws
and win rate, followed by compact eight-row game pages.

The public selection count comes from the existing catalog manifest or legacy
fallback; it is independent of the optional My games snapshot. Public visits
never initialize private history/library controllers. There is no additional
summary query, automatic statistics refresh or background sharing listener.

On narrow screens, name/count/copy stay visible while extra profile information
starts collapsed. Hide the statistics section entirely when sharing is off.
Keep complete accessible labels, visible focus and usable clipboard fallback.
First/last-page navigation retains stable Previous/Next placement.
Compact game rows follow the existing mobile My games treatment: result,
title/opponent, rule/move metadata and a 48px Replay icon action.
At enlarged text sizes, the header can move navigation to its own row, and
visible Replay labels wrap within their action column instead of overflowing.

Catalog replay links provide an originating-profile return. Logical page is
URL-backed; scroll position and the originating Replay focus remain transient
history state. Return targets are validated and constructed as internal public
player paths. Standalone portable links remain independent, opening without a
save/import or profile lookup. Disabled/changed profiles and stale pages retain
honest unavailable/reload/clamping behavior. The
[0.6.2 checkpoint](../../working/v0_6_2_implementation.md) records implementation
and acceptance separately from publication.

### Guide (`/guide/`)

Retain the tactical diagrams and analysis vocabulary. The local section
navigation reaches Tactics, Replays & sharing and Example replays without
scrolling through every diagram. Direct section links and repeated activation
scroll/focus their headings in the app's actual scroll surface.

Replays & sharing uses compact action rows for Share replay, Save replay,
Publish replay and Play from here. Secondary scope notes stay
under a disclosure. Keep this explanation out of the replay sidebars.

The two [example replays](replay_examples.md) are static complete bot games with
truthful participant presets and no user UIDs. Opening one may cache analysis
locally. It does not add the game to My games or Saved replays. The examples
open in the portable viewer on the final board or after move 26. Home's
Examples link provides direct guest access. Saving, sharing and continuing
use the same controls and safeguards as other replays.

### Bot controls

Bot controls are practice configuration, not profile administration. They should
not be buried inside the Profile record screen.

The first player-facing shape should have two layers:

- tested presets for normal players, selected with plain product copy
- an advanced Bot Lab layer for explicit bot configuration

The preset layer should answer "who am I practicing against?" The advanced
layer should answer "how does this bot think?" without turning the match HUD
into a debug panel.

Current entry points:

- Home: direct Settings link beside Play/Profile
- Local Match: current setup summary and pending next-game state
- Settings: full preset, advanced Bot Lab controls, rules, tactical hints, and
  touch controls

Rules:

- `Play` still starts immediately with the current bot preset
- advanced config is opt-in and visibly experimental
- advanced custom configs are browser-safe, not raw lab access: D5 disables full
  width, and D7 only allows W8
- raw lab specs can be shown for transparency, but not as primary labels or
  persisted settings
- Local Match shows current-game timing only: player cards include each side's
  settled total, and the active side shows a `+current move` timer that folds
  into the total when a move lands
- Profile remains focused on player identity, cloud state, stats, and history
- replay analysis controls stay out of the first bot-controls slice

## Shared interaction rules

### Match chronology

Live play should not expose move-by-move notation by default.

- no live move list
- no replay move list
- prefer move count, transport, and board state over dense logs

### Saved setup

There is one persistent saved setup for casual local play.

- Settings owns game rule, bot config, tactical hints, and touch controls
- Profile stays focused on identity and match history
- Local Match can continue the current game or start a new game with the saved
  setup

### Shared and future online extension

Shared replays preserve these screen roles; future online flows should do the
same:

- Home stays a title/start surface
- Match stays a board-first HUD
- Replay stays transport-first
- Profile stays the player's record screen

Cloud features should add continuity and sharing, not force a new app shape.
