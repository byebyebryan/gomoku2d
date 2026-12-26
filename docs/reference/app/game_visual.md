# Game Visual Design

Scope: the **Phaser canvas only**. This guide defines the board-space visual
language: board rendering, stones, pointer cues, tactical warnings, sequence
numbers, z-order, and animation semantics.

It does not define the surrounding DOM shell. For app flows and screen
contracts, see `app_design.md`. For shell styling, see `ui_design.md`. For the
React/Phaser ownership boundary, see `architecture.md`.

The low-level sprite-sheet inventory lives in
`gomoku-web/assets/sprites/README.md`. This document describes how those
assets should read in play.

For local visual inspection, run the web app and open `/visuals/`. The Visual
Design reference includes the board-space sprite inventory, static poses,
animation loops, and z-order cases from `gomoku-web/assets/asset_manifest.json`.
Use `?view=sprites` for selection, stepping and named tints. The preview reuses
RGB multiplication and alpha preservation from the board resolver, but is a
Canvas inspector rather than a Phaser runtime. Renderer acceptance remains the
separate Canvas/WebGL browser lane.

## Goal

The canvas should feel like the game object itself: tactile, readable, and
board-first. Animation is part of the interaction language, not decoration.

The player should be able to tell:

- where the current move would land
- which cells are dangerous or winning
- which moves are forbidden by rules
- which line ended the game
- what happened when a stone was placed or removed

## Visual Roles

### Board

The board is the stage.

- keep the surface stable and warm
- keep grid readability high
- avoid placing non-board UI inside the canvas
- do not use board animation as ambient motion

### Stones

Stones are the most important persistent objects on the board.

- normal stones are static
- newly placed stones use `transform-form`
- removed stones use `stone-destroy`
- the last placed stone may idle while the match is still playing
- replay boards use `stone-idle-1` on the last actual move so each frame reads
  as "opponent just played here"
- result/replay sequence numbers sit above stones only when chronology matters

The idle loop is a focus cue, not a constant board-wide effect. Only one stone
should own the idle cycle at a time.

### Pointer

The pointer is the current actionable target.

- tint follows the current player
- it sits above board overlays and below stones
- on mobile, pointer mode jumps to the touched cell and keeps tracking direct
  drag; touchpad mode moves the pointer relatively; both modes still use an
  explicit Place confirmation
- blocked pointer state is used for occupied mobile targets and forbidden cells

Pointer modes:

| Mode | Meaning | Animation |
|------|---------|-----------|
| `normal` | legal open cell | `pointer-idle-open`, then static delay |
| `preferred` | legal winning or threat-response cell | `pointer-idle-preferred`, then static delay |
| `blocked` | occupied mobile target or forbidden open cell | `pointer-idle-blocked`, then static delay |

### Board Overlays

Board overlays are board-cell context. They should inform the player without
covering the pointer.

| Role | Visual |
|------|--------|
| Winning move | legal immediate win: `marker-warning` tinted green |
| Threat move | legal immediate threat: `marker-warning` tinted red |
| Threat move on forbidden cell | combined `caution-forbidden-warning` tinted red |
| Imminent threat move | defensive reply to an opponent open/broken three: `marker-warning` tinted pink |
| Counter-threat move | counter-threat reply that can defer defense: `marker-warning` tinted purple |
| Forbidden move | alternating `caution-forbidden-out` and `caution-forbidden-in` |
| Winning line | `highlight-strong` tinted green |
| Threat evidence stone | `highlight-soft` under an existing stone, tinted to match the visible hint category |

Winning, immediate-threat, imminent-threat, and counter-threat hints are
profile-synced assistive overlays controlled by Settings rows: immediate hints
can be off, wins only, or wins plus immediate losses; imminent hints can be off,
threat replies only, or threat replies plus counter-threats; evidence can add
source-stone context for visible hints. Immediate hints have display priority:
if the player has an immediate win or must answer an immediate loss, do not also
show imminent/counter-threat hints in that board state. Evidence-stone
highlights follow the same visibility settings as their target hints: green
explains winning moves, red explains immediate threats, pink explains imminent
threats, and purple explains counter-threats. Forbidden move overlays are
rule-legality feedback and remain always on.

In the accessible grid, name the opponent who can win at each red point
and on the corresponding evidence stones. The player may be able to win
first. A red point can also be forbidden to Black, so keep the independent
forbidden label and avoid instructing the player to block there.

Forbidden cells are not active threats for Black. If a raw Black shape looks
dangerous but the required continuation is forbidden by Renju, the live board
should render the forbidden state, not a green/red "play here" warning. If a
forbidden Black square matters as evidence for a White threat, show that in
analysis surfaces with the forbidden/caution visual rather than by upgrading the
cell into a playable Black threat.

Replay analysis uses the same board-space grammar but keeps the product marker
set intentionally smaller than the raw analyzer output. Confirmed escapes use
green `marker-E`. Possible escapes use green `marker-P`: the analysis found no
forced loss within its search limit. The Lab proof legend uses teal for its P.
Forbidden analysis evidence uses the caution sprite, and immediate loss uses
the red warning marker. Replay suppresses unknown proof markers.
The current side's next actual replay move uses the hover surface, matching the
"this is where I will play" reading without adding another marker type. Reserve
the hover sprite for actionable "about to play here" targets; result winning
lines use the highlighter surface instead.

### Sequence Numbers

Sequence numbers are chronology aids, not live-match UI.

- show them on result/replay states where move order matters
- keep them above stones and below next-move hover
- use whole-pixel positioning to avoid text shimmer
- scale the whole-pixel font size with the cell and fit each label to the
  resting stone face
- use PixelOperator 8 Bold for one- and two-digit labels and the narrower
  PixelOperator Bold for three-digit labels

## Z-Order

Top to bottom:

1. next-move hover target
2. sequence number
3. stone
4. pointer
5. marker/caution/highlighter surface, including winning-line result emphasis and threat evidence
6. board

This order is intentional. The pointer is the actionable target, while overlay
surfaces are context below it. Stones remain stronger than the pointer because
they are committed board state. Within the overlay surface, highlighters sit
below marker and caution sprites so symbolic proof/legality state remains
legible.

## Animation Semantics

Animation should clarify a state transition or a target state.

Use animation for:

- stone placement
- stone removal
- last placed stone focus
- current pointer target
- tactical overlay cells
- forbidden cells
- winning-line result emphasis via `highlight-strong`

Avoid animation for:

- ambient board decoration
- UI chrome inside the canvas
- every stone at once
- states that already read clearly as static objects

Pointer movement should not reset unrelated marker/caution loops. Board
state changes may rebuild overlays; pointer-only movement should not.

## Asset Pipeline

Authoritative sprite sources live under `gomoku-web/assets/sprites/`.
Runtime code imports those files through Vite, and the Visual Design reference
publishes them into `dist/assets/sprites/` during build.

When changing canvas assets:

- update source sprites under `gomoku-web/assets/sprites/`
- update `gomoku-web/assets/sprites/README.md`
- update `gomoku-web/assets/asset_manifest.json` when frame layout, z-order, or
  representative cases change
- update runtime animation constants in `gomoku-web/src/board/constants.ts`
- keep sprite roles documented here if the visual language changes

The sprite README is the frame table. This document is the meaning table.

## Implementation Boundary

Phaser owns board-space visuals and board input. It should receive declarative
state from React and emit intent events back up.

Game logic still belongs below the scene:

- win detection in `gomoku-core` / `gomoku-wasm`
- rolling-frontier threat snapshots in `gomoku-bot` / `gomoku-wasm`
- immediate win, immediate threat, imminent reply, counter-threat, and forbidden
  move sets from that snapshot

The canvas should render those facts. It should not rediscover rules by
duplicating game logic in the scene.

## Future Theme Rule

Future board themes should mostly swap canvas assets:

- board surface and frame
- grid and marks
- stones
- pointer
- overlay and result effects

The DOM shell should not need a redesign for each board theme. The shell is the
cabinet; the board theme is the cartridge.
