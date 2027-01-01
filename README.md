# Gomoku2D

*An old favorite, built properly.*

Play Gomoku or Renju against a bot. Replay the finish, look for a turning
point and try a different move.

**[Play in your browser](https://gomoku2d.byebyebryan.com/)** · No account required

[用中文下五子棋](https://gomoku2d.byebyebryan.com/?lang=zh) · 还是小时候那盘棋。

[老程的五子棋](https://gomoku2d.byebyebryan.com/?lang=laocheng) · 这个五子棋本来是不能悔棋的。

[Rules](https://gomoku2d.byebyebryan.com/rules/) ·
[Guide](https://gomoku2d.byebyebryan.com/guide/) ·
[Docs](docs/README.md)

[Explore the artwork, design reviews and bot experiments](https://gomoku2d.byebyebryan.com/dev/)

[![CI](https://github.com/byebyebryan/gomoku2d/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/byebyebryan/gomoku2d/actions/workflows/ci.yml)

![Play from move 27 of a replay and place the winning stone in a local game.](docs/assets/readme-gameplay.gif)

See [media provenance](docs/assets/README.md) for the version shown in each
clip and [project status](#project-status) for the current release.

## Play

- Choose English, 中文 (Simplified Chinese) or 老程 on Home or in Settings.
- Choose an Easy, Normal or Hard bot.
- Play Freestyle or Renju. In Renju, the game checks for forbidden moves.
- Tune bot depth, width, scoring, and proof options through advanced settings.
- Enable hints for immediate threats, imminent threats, counter threats, and
  the stones behind them.
- Play on desktop or portrait mobile with dedicated touch controls.
- Keep games in your browser or sign in with Google to sync settings and game history.

Bot decisions use the same tactical model as hints, replays, and the lab, so
you can examine the threats behind a move.

Open [English](https://gomoku2d.byebyebryan.com/?lang=en) or
[中文](https://gomoku2d.byebyebryan.com/?lang=zh) for this visit.
The game removes `lang` from the address and keeps that language as you
play. Reload to return to your usual preference. To save a choice, use
Home or Settings. The Chinese link also accepts `?lang=zh-Hans`.

**老程** gives the game a Chinese storyteller. Open
[老程的五子棋](https://gomoku2d.byebyebryan.com/?lang=laocheng) for one
visit. Try undoing your first move, or open 关于这个五子棋 on Home.

## Analyze

When a game has a winner, Replay Analysis works backward from the last stone.
It looks for the threat that decided the game, the moves that set it up and
the last chance to break that sequence.

An **E** marks a confirmed escape from the sequence the analyzer checked. A
**P** marks a possible escape the search couldn’t rule out. Either move
could still lose the game.

Step back to a position you want to try and choose **Play from here**.
You take the side to move. You can also replay a draw and try another line.

![Replay Analysis steps back from a finished game and highlights threats at earlier moves.](docs/assets/readme-analysis.gif)

## Keep and share

- Send a complete replay as a link, opening at a chosen move.
- Keep private study copies in Saved replays with a title, note and opening
  position. Completed continuations appear in My games.
- Choose a public name and publish individual games. You can also share a
  dated summary of My games, including games you haven’t published.

[Example replays](https://gomoku2d.byebyebryan.com/guide/#examples) and short
sharing help are available in Guide. Examples need no account.

![Open an example, inspect its ending and create a portable replay link.](docs/assets/readme-sharing.gif)

![Public player profile with an optional statistics snapshot and paged games.](docs/assets/readme-public-profile.png)

## Inside the game

The browser bot and Replay Analysis use the same Rust engine. In
[Bot lab](https://gomoku2d.byebyebryan.com/lab/), compare the bots’ rankings
and average search time per move. Review the turning points in
selected games. Each report lists the date and engine revision for its run.

![The Lab report drills into bot rankings, search telemetry, and replay analysis examples.](docs/assets/readme-lab.gif)

[Visual design](https://gomoku2d.byebyebryan.com/visuals/) shows how sprites,
icons, colors and type fit the board. Compare icons on the pixel grid or
step through a sprite animation.

![The Visuals guide shows the pixel-art style system, icons, sprites, and source sheets.](docs/assets/readme-visuals.gif)

[UI design](https://gomoku2d.byebyebryan.com/dev/reviews/core-screens-062/) brings
together the screen reference, UI history and design reviews.

## How it was built

Gomoku2D began as an unfinished project from nearly a decade ago and returned
as a one-developer, agent-assisted production experiment. Agents made its
breadth practical across implementation, analysis, review, docs, reports, and
release work. The human still owns the decisions that define the project:
taste, scope, domain reasoning, and technical judgment.

## Inside the repository

```text
gomoku2d/
├── gomoku-web/         browser app: React shell, Phaser board, wasm bridge
├── gomoku-bot-lab/     Rust lab: rules, bots, analyzer, eval, CLI, wasm
├── reports/lab/        curated JSON artifacts rendered by /lab/
├── docs/               reference docs, working notes, and archives
└── scripts/            release and process-story helpers
```

Start in [`gomoku-web/`](gomoku-web/) for product UI, browser state, board
rendering, and cloud continuity. Start in
[`gomoku-bot-lab/`](gomoku-bot-lab/) for rules, bots, tactical facts, replay
analysis, evaluation, and the wasm bridge. Shared game facts originate in Rust;
the web app presents them rather than maintaining a second rules model.

## Run locally

Install Node 24, Rust stable, and `wasm-pack`. From a fresh checkout:

```sh
git clone https://github.com/byebyebryan/gomoku2d.git
cd gomoku2d
wasm-pack build gomoku-bot-lab/gomoku-wasm --target bundler -- --locked
cd gomoku-web
npm ci
npm run dev
```

Open the local URL printed by Vite. Guest play needs no Firebase configuration.
The [web README](gomoku-web/README.md#local-development) covers optional cloud
setup and rebuilding Wasm; the [testing guide](docs/reference/ops/testing.md)
lists checks by area.

## Project status

`v0.9.1` is live. Open a public player link and choose a published game
to watch it without signing in. The game site loads the list even when
your browser can't reach Firestore directly. **Save in this browser**
keeps a local copy. Sign-in and account sync still use Firebase.

收到棋手的公开主页链接后，可以直接点开对方分享的棋谱，无需登录。
即使浏览器连不上 Firestore，五子棋网站也能代为读取公开列表。
想先试一盘，可以打开[老程的例局](https://gomoku2d.byebyebryan.com/guide/?lang=laocheng#examples)。

[Published releases](https://github.com/byebyebryan/gomoku2d/releases/latest) ·
[Website update](docs/archive/v0_9_1_update.md) ·
[Original release](docs/archive/v0_9_1_release.md) ·
[v0.9.1 changelog](CHANGELOG.md#091-website-update---2027-01-01) ·
[Roadmap](docs/reference/product/roadmap.md)

## Project references

- [Dev site maintenance](docs/reference/app/developer_area.md) covers sources,
  reviews and exports. The [Dev site launched in v0.6.3](docs/archive/v0_6_3_release.md).
- [`gomoku-web/README.md`](gomoku-web/README.md): web app architecture, local
  development, build, and deploy notes.
- [`gomoku-bot-lab/README.md`](gomoku-bot-lab/README.md): Rust workspace,
  native commands, eval harness, and wasm bridge.
- [`docs/README.md`](docs/README.md): current product, architecture, lab, and
  operations references.
- [`docs/reference/product/roadmap.md`](docs/reference/product/roadmap.md):
  current sequencing.
- [`CHANGELOG.md`](CHANGELOG.md): release history and intent.
- [`LICENSE`](LICENSE): MIT license.
