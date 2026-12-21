# UI Design

Scope: the **DOM shell only**. This guide defines the styling language for the
React/UI shell around the board.

It does **not** define the Phaser board art pipeline, sprite palettes, stone
effects, tactical warning language, or board-theme asset rules. Those live in
[`game_visual.md`](game_visual.md). The shell should stay compatible with multiple retro
pixel-art board themes, not lock the project into one exact sprite pack.

Paired with [`app_design.md`](app_design.md), which defines screen roles and
player-facing flows. Current screenshot QA procedure lives in
[`ui_screenshot_review.md`](../../working/ui_screenshot_review.md).

## Reference image

Static visual language reference sheet:

![Gomoku2D DOM shell visual reference](../../archive/visual_reference_v0_2_2.png)

Use this older sheet as a tone and component-language reference, not as the
current screen baseline. The important takeaways are panel contrast, button
weight, spacing, typography, and accent roles. Current screen captures live in
[`ui_screenshot_review.md`](../../working/ui_screenshot_review.md). Alternative
explorations should stay in [`../../archive/`](../../archive/) unless they
become the new canonical reference.

## Current Direction

Use the `/visuals/` page as the live visual guide for palette, typography,
buttons, icons, sprites, and board overlay language. Use
[`ui_screenshot_review.md`](../../working/ui_screenshot_review.md) for the
capture checklist, not as a historical gallery.

The current refinement direction:

- keep the board-first layout on Match and Replay;
- keep secondary surfaces dense but readable;
- make public/static pages share the same navigation and panel rhythm as the
  app;
- keep report pages product-readable rather than telemetry-first;
- avoid adding chrome that competes with the board.

The October visual review reaffirmed the existing UI and copy. Only the mobile
Rules/Guide layout refinement was selected: at widths up to 720px, headers keep
visible navigation on one row and teaching diagrams stack before becoming too
small. Other layouts retain their existing direction. Broader comparison mocks
were not adopted; see the [review closeout](../../archive/reconciliation_2026_10/README.md).

The later [0.6.2 mobile implementation pass](../../working/v0_6_2_mobile/README.md)
refines Profile controls/tabs, saved/public rows and short-landscape Replay using
the same visual language. Its gallery and technical checks support the pending
human visual/phone review; they do not change the earlier closeout's scope.

The current release assumption is:

- settings/profile/product controls are part of the main app surface;
- replay analysis is the main differentiating UI surface;
- `/rules/`, `/guide/`, `/lab/`, and `/visuals/` are public explanation pages;
- screenshot review should focus on changed surfaces instead of recapturing old
  historical baselines.

## Design takeaway

- preserve the retro punch and board-first confidence
- keep screen roles separate and scalable
- keep button roles clear and physically weighted
- keep mobile layouts intentional, not just compressed desktop
- keep settings as the controlled bot-lab surface
- keep replay-analysis timeline semantics, restrained marker set, and evidence
  overlays
- avoid reintroducing scene-bound UI
- avoid rebuilding dense sidebars or over-explained controls as the shell grows

## Goal

Create a stable visual language for Gomoku2D that:

- feels retro, tactile, and game-like
- keeps the board as the focal point
- scales cleanly as the DOM shell grows
- remains coherent even if the board theme changes later

## Creative direction

Gomoku2D should feel like:

- a minimalist retro board game
- a dark arcade or PC-game shell
- chunky and tactile, not sleek
- sparse and intentional, not dashboard-like
- quiet around the edges, high-contrast where it matters

Keywords:

- retro
- tactile
- restrained
- pixel
- quiet
- board-centric

Avoid:

- SaaS/dashboard vibes
- admin/settings-app vibes
- nested card stacks everywhere
- soft modern shadows and rounded UI by default
- verbose product copy

## Visual identity pillars

### 1. Board is sacred

On match and replay screens, the board is the dominant visual element.

### 2. Fewer boxes

Prefer spacing, alignment, and dividers over repeated nested cards.

### 3. Chunky controls

Buttons and toggles should feel physical and game-like.

### 4. Sparse chrome

The shell should feel intentionally under-filled, not maximally occupied.

### 5. Strong semantic colors

Accent colors should have narrow, consistent jobs.

### 6. Stable shell, flexible board themes

The DOM shell should stay fixed enough to survive board-theme experiments.

- the shell should not depend on a specific stone color or board-edge asset
- shell neutrals should frame multiple retro pixel-art board themes cleanly
- if the board theme changes, the shell should still feel correct

## Future theming constraints

Theme support is a later possibility, not a current feature target.

The important constraint for now is simply: do not paint the shell into a
corner.

If themes arrive later, they should mostly live in the game layer described in
`game_visual.md`.

The DOM shell should remain comparatively stable:

- do not redesign layout per theme
- do not rely on a board-specific palette for shell readability
- do not turn themes into full-app reskins by default

At most, the shell may pick up a small accent or compatibility hook later. The
default assumption should remain: stable shell, swappable board theme.

## Palette

The shell should use a limited palette with neutral dark surfaces and a few
high-contrast semantic accents.

Current source tokens in `src/app/global.css`:

- dark shell: `--bg: #1e1e1e`, `--surface: #2a2a2a`, `--surface-muted: #232323`
- text: `--text: #f5f5f5`, `--text-muted: #b5b5ae`
- accents: gold `#fccb57`, green `#30a860`, teal `#5f8b82`, red `#ef5c5c`
- colored-control ink: `#121212`; neutral dark surfaces retain light text

The four colored fills use dark labels for at least 4.5:1 text contrast; do not
reuse their ink token for text on a dark panel. Keep glyph/state cues alongside
color. The board honors reduced-motion preferences with still, visible cues and
responds to preference changes; CSS movement is reduced too. Actual assistive-
technology and player acceptance remain separate from token calculations.

### Color-role mapping

- primary action: green
- secondary action: teal
- tertiary/nav: neutral dark surface
- danger: red
- emphasis/status/result: yellow/gold
- background and panels: dark neutrals only

### Restrictions

- do not use teal as the default mood of the whole shell
- do not use yellow as a large-surface fill
- do not let red become brighter or louder than the primary action color
- do not introduce extra accent families casually

## Typography

Typography should feel game-like, but still readable.

### Font roles

- display/status/buttons: stronger pixel display face
- body/meta/helper text: more readable pixel body face
- Simplified Chinese uses [Gomoku Han](../../../gomoku-web/assets/fonts/README.md),
  a subset of Fusion Pixel's proportional 12 px face. Default 20 px body
  text gives each Han character 16 px. Home actions use 24 px, twice the
  source grid. Keep controls at normal weight and Latin letters, clocks
  and numbers in PixelOperator. Use the hand-drawn 五子棋 lettering only for
  the Home heading. Text fields and characters outside the subset use system fonts.
- Preserve the board position when switching languages at regular text size.
  Reserve two lines for player names and keep the full names in the DOM.
  On narrow phones the public replay return arrow keeps its accessible label.
  Let headings and actions wrap when text is enlarged.

### Hierarchy

Keep to four tiers max:

- display / page title
- status / section heading
- body / label
- meta / helper

### Rules

- uppercase is appropriate for buttons, labels, status, and navigation
- keep copy short and signal-heavy
- helper text should be sparse and visually quiet
- timestamps, IDs, and other metadata should never compete with status/result

## Copy voice

- plain, direct, and slightly technical
- explain the game model, not obvious controls
- keep project terms such as `counter threat`, `combo onset`, `setup corridor`,
  and `last escape` when the UI demonstrates them
- prefer player actions and concrete outcomes over implementation language
- avoid marketing superlatives, generic encouragement, and tutorial chatter

### Simplified Chinese

Label the language 中文 on Home and in Settings. Pair 五子棋 with
“还是小时候那盘棋。” on Home. Keep instructions near the relevant action.
Use concise, standard Chinese. Address the player as 你 in instructions.
Describe a position with 黑棋 or 白棋. Count moves in 手 and games in 盘.
Use 白棋有必胜走法 for a forced win and 白胜 for the finished game. Keep a
possible escape conditional, as in 黑棋也许能挡住. Distinguish 分享链接
(anyone with the link), 保存棋谱 (a private copy) and 发布棋谱 (a public
listing). Use the same terms for icon names and keyboard directions.

## Spacing

Use a tight, consistent spacing scale:

- `4px`
- `8px`
- `12px`
- `16px`
- `24px`
- `32px`

Rules:

- repeated dense UI uses the small steps
- major layout breaks use the larger steps
- prefer generous outer space and tighter internal packing
- solve hierarchy with spacing first, not extra boxes

## Borders and depth

### Borders

- prefer crisp `1px` or `2px` edges
- use stronger borders for buttons and top-level framed surfaces
- use dividers or spacing for internal grouping where possible

### Depth

Depth should feel pixel-like and physical.

- hard offset shadows
- little or no blur
- buttons should feel more tactile than panels
- pressed states should visibly reduce depth

## Components

### Panels and rails

- large panels should use dark neutrals and restrained borders
- avoid stacking multiple framed panels inside each other
- when in doubt, use one outer frame and internal dividers

### Buttons

Buttons should be chunky, legible, and visibly interactive.

#### Primary

- green fill
- strong depth
- short label

#### Secondary

- teal fill
- used for replay/profile/secondary utility actions

#### Tertiary / nav

- neutral dark fill
- used for `Home`, passive navigation, and quieter controls

#### Danger

- red fill
- reserved for destructive actions

#### Shared button rules

- use bold labels
- keep labels short
- avoid sentence-length button copy
- buttons should stand out more than surrounding chrome
- hover and pressed states must be obvious at a glance

### Segmented controls and toggles

Use chunky segmented controls for:

- rules mode
- small mutually-exclusive choices
- filter-like local options

Rules:

- active state must be immediately obvious by color and depth
- inactive state should recede into neutral styling
- keep options short

### Lists and rows

History and record rows should feel ledger-like.

- prefer rows over card grids
- use compact metadata
- keep result/winner information louder than timestamps
- use separators and spacing more than boxed list items

### Scroll surfaces

Internal scrolling is acceptable, but the scrollable region should feel like
part of the shell, not browser default UI dropped on top.

- scroll ownership should stay local to the list/pane that needs it
- scrollbars should be subtle, blocky, and secondary to the content

## Motion and interaction

The shell should move less than the board.

- shell transitions should be brief and minimal
- buttons and toggles can use depth/press changes
- avoid large soft fades or modern micro-animation patterns
- board animation remains the expressive part of the experience

## Screen-tone invariants

### Home

Feels like a title screen.

- more negative space
- stronger title treatment
- immediate call to play

### Match

Feels like an arcade HUD.

- board dominates
- side information is compact
- status is the loudest shell element

### Replay

Feels like a transport deck.

- board plus transport controls
- quiet metadata
- no extra record-keeping clutter

### Profile

Feels like a player record screen.

- stats and recent matches
- restrained settings
- history presented as a ledger, not a dashboard

## Implementation boundary

This guide is intentionally durable across board-theme experiments.

If the board assets change later:

- keep the shell neutral enough to frame them cleanly
- keep accent roles stable
- do not chase every board-theme variation inside the DOM shell

The shell should feel like the cabinet; the board theme is the cartridge.

## Developer references

The shared developer frame follows the existing pixel type, semantic colours and
controls with normal-flow wrapping navigation and readable prose measures. Its
styles are scoped; player screen layouts remain separate. Native icon inspection
uses exact canonical SVGs, grid/axes and actual legacy margins. Sprite inspectors
use source ranges and RGB tint multiplication, not luminance filters.

[Developer area](developer_area.md) owns current page/query/review semantics.
[UI screenshot review](../../working/ui_screenshot_review.md) owns capture and
export procedure. Historical comparisons preserve their source and acceptance
identity; they do not become the current screen baseline by being re-presented.
