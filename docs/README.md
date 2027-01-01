# Docs

Gomoku2D keeps product decisions, implementation contracts, runbooks, and
release history beside the code. Use this page to enter the docs by area.
The [archive index](archive/README.md) covers historical decisions, release
records, and evidence used by the Dev site.

## Current Status

[0.9.1](archive/v0_9_1_release.md) is live with a
[website update](archive/v0_9_1_update.md) for faster player links
and recovery when a listing changes. Guests can play, save locally
and browse [public player pages](reference/backend/sharing_data.md#visitor-reads)
without signing in. Cloudflare serves the game and reads published games
from Firestore worldwide. GitHub Pages remains the fallback. The
[0.9 roadmap](reference/product/roadmap.md#09-infrastructure) leaves
cross-device account changes open.

`v0.8.2` added [老程的五子棋](https://gomoku2d.byebyebryan.com/?lang=laocheng).
The board now highlights immediate wins before lower-priority defenses.
Open the same example in
[老程](https://gomoku2d.byebyebryan.com/guide/?lang=laocheng#examples),
[中文](https://gomoku2d.byebyebryan.com/guide/?lang=zh#examples) or
[English](https://gomoku2d.byebyebryan.com/guide/?lang=en#examples).
The [0.8.2 record](archive/v0_8_2_release.md) covers replay compatibility,
production checks and recovery. The
[language pack guide](reference/app/architecture.md#adding-a-language-pack)
explains how to add another language.

The [README capture recipe](assets/README.md#gameplay-and-analysis)
recreates the current clips. The
[0.7.0 UI evidence](working/v0_7_ui_evidence/README.md) covers replay
continuation and the finished-round journey.

The [0.6 implementation index](archive/v0_6_implementation.md) connects the
design, review and publication records. The [roadmap](reference/product/roadmap.md)
tracks later work. The Dev site presents selected design references, inspectors
and review comparisons alongside the detailed maintainer context kept here.

## Choose A Path

| Area | Start with | Continue with |
|---|---|---|
| Product direction | [`Product Strategy`](reference/product/product_strategy.md) | [`Roadmap`](reference/product/roadmap.md) |
| Browser app | [`Web Code Overview`](reference/app/code_overview.md) | [`Architecture`](reference/app/architecture.md), [`App Design`](reference/app/app_design.md), [`UI Design`](reference/app/ui_design.md) |
| Cloud continuity and sharing | [`Backend`](reference/backend/backend.md) | [`Data Model`](reference/backend/data_model.md), [`Sharing data`](reference/backend/sharing_data.md), [`Infra`](reference/ops/backend_infra.md), [`Cost`](reference/ops/backend_cost.md) |
| Developer presentation and review workflow | [`Developer area`](reference/app/developer_area.md) | [`Capture procedure`](working/ui_screenshot_review.md), [`0.6 implementation index`](archive/v0_6_implementation.md) |
| Board visuals | [`Game Visual`](reference/app/game_visual.md) | [`Asset Sources`](../gomoku-web/assets/README.md) |
| Rust rules, bots, and analyzer | [`Bot Lab Code Overview`](reference/lab/code_overview.md) | [`Search Bot`](reference/lab/search_bot.md), [`Game Analysis`](reference/lab/game_analysis.md) |
| Tactical model | [`Tactical Shapes`](reference/lab/tactical_shapes.md) | [`Lethal Threats`](reference/lab/lethal_threats.md), [`Corridor Search`](reference/lab/corridor_search.md) |
| Renju legality | [`Renju Rules`](reference/lab/renju_rules.md) | [`Renju Corpus`](reference/corpora/renju_corpus.md) |
| Testing and releases | [`Testing`](reference/ops/testing.md) | [`Tournament Eval`](reference/ops/tournament.md), [`Release`](reference/ops/release.md) |

## Public Surfaces

Player-facing explanations live in the web app rather than a second
documentation tree:

- [Rules](https://gomoku2d.byebyebryan.com/rules/) — basic Gomoku and Renju rules
- [Guide](https://gomoku2d.byebyebryan.com/guide/) — tactics, replay/sharing help
  and account-free example replays
- [Dev site](https://gomoku2d.byebyebryan.com/dev/) — overview of the work behind the game
- [Visual design](https://gomoku2d.byebyebryan.com/visuals/) — visual system and asset inspection
- [UI design](https://gomoku2d.byebyebryan.com/dev/reviews/core-screens-062/) — screen reference, UI history and design reviews
- [Bot lab](https://gomoku2d.byebyebryan.com/lab/) — bot tournament and replay-analysis reports
- [Privacy](https://gomoku2d.byebyebryan.com/privacy/) and
  [Terms](https://gomoku2d.byebyebryan.com/terms/) — public policy pages

The latest design review shows the My games rows, publishing draft and return
to the published listing.
[My games and publishing](https://gomoku2d.byebyebryan.com/dev/reviews/my-games-publishing-065/)

## Buckets

| Bucket | Purpose |
|---|---|
| [`reference/product/`](reference/product/) | Product thesis, current direction, and roadmap |
| [`reference/app/`](reference/app/) | Web app architecture, screen contracts, and visual language |
| [`reference/backend/`](reference/backend/) | Backend contracts, data model, and future backend design |
| [`reference/lab/`](reference/lab/) | Current bot, tactical, replay-analysis, corridor, lethal-threat, and Renju models |
| [`reference/corpora/`](reference/corpora/) | Fixture indexes and validation-corpus entrypoints |
| [`reference/ops/`](reference/ops/) | Release, infra, cost, tournament, and test runbooks |
| [`working/`](working/) | Active notes, maintained procedures, and capture evidence at paths used by the Dev site |
| [`archive/`](archive/) | Historical context, retired plans, rejected paths, and old release notes |

## Internal Working Notes

The [working-note index](working/README.md) lists the maintained dependency,
performance, and screenshot-review notes. Completed October plans, code-review
dispositions, measurements, and captures are grouped in the
[reconciliation archive](archive/reconciliation_2026_10/README.md). They record
what was reviewed and decided; they are not a new implementation backlog.
The completed July `v0.5.4` material remains in [`archive/`](archive/).

Parked process-story extraction and curation lives under
[`archive/process_story/`](archive/process_story/). It is draft material
for a possible future devlog, not an active release dependency or
canonical product documentation.

## Maintenance Rule

Reference docs are current contracts. Working notes are temporary and need an
owner. The archive index identifies completed work and the
[historical Dev site evidence](archive/README.md#historical-dev-site-evidence)
kept at its source paths. New reference pages should link to dated logs,
experiment tables, captures, and release records when they use that evidence.
