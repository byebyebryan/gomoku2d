# Archive

Historical docs, superseded plans, rejected paths, and old release notes.

Archive docs are not authoritative unless an active reference doc explicitly
links to them for historical evidence. Prefer updating current reference docs
over patching archive files into partial correctness.

## Completed October Review

The [October 2026 reconciliation](reconciliation_2026_10/README.md) groups the
reopened `0.5.x` plan, initial and systematic reviews, evidence, and captures.
Its closeout records the retained UI, completed mobile Rules/Guide work,
conditional refactors, and explicit manual acceptance deferrals. It is a
completed review record, not an active feature plan. Its
[unattended cloud and Wasm follow-up](reconciliation_2026_10/v0_5_unattended_evidence.md)
records the later integration matrix, sync repair and fixed desktop workloads.

## Release Records

The [0.9.1 website update](v0_9_1_update.md) records the revised build,
profile recovery, timing comparisons, production rollback version and
[served file manifest](v0_9_1_update_manifest.json).

The [original 0.9.1 release record](v0_9_1_release.md) covers public profiles,
Shanghai and US replay timings, withdrawal, the Pages fallback,
rollback and the [published file manifest](v0_9_1_release_manifest.json).

The [0.9.0 release record](v0_9_0_release.md) covers guest play while
Firebase connects, the Cloudflare upgrade, the GitHub Pages fallback,
Shanghai browser checks and the [published file manifest](v0_9_0_release_manifest.json).

The [0.8.2 release record](v0_8_2_release.md) covers 老程的五子棋,
immediate wins, keyboard focus in replays, the upgrade from earlier
0.8 builds and the [published file manifest](v0_8_2_release_manifest.json).

The [0.8.1 release record](v0_8_1_release.md) covers Chinese typography,
language links, access to game records with enlarged text, live browser
checks and the [published file manifest](v0_8_1_release_manifest.json).

The [0.8.0 release record](v0_8_0_release.md) covers the bilingual player,
language switching during a replay, layout checks and production verification.

The [0.7.2 release record](v0_7_2_release.md) covers the English copy pass,
the deployed files and routes, live replay checks and Firestore recovery.

The [0.7.1 release record](v0_7_1_release.md) covers visual polish and
verification of the published artifact, guest journeys, and Firestore.

The [0.7.0 release record](v0_7_0_release.md) covers replay continuation,
round finalization, exact-source CI, Pages recovery, and public verification.

The [0.6.5 release record](v0_6_5_release.md) closes the 0.6 line with
My games and publishing polish. It records CI, the Chrome layout check,
the exact public artifact and Firestore readbacks.

The [0.6.4 release record](v0_6_4_release.md) covers replay collections,
including the rules-first deployment for private library schema 2.

The [0.6.3 release record](v0_6_3_release.md) owns the developer-site publication,
exact-source CI, complete served-file manifest, backend readbacks and automated
production results. The [release plan](../working/v0_6_3_release_plan.md) retains
its pre-release snapshot. Earlier working/media paths remain intact.

The [v0.6 implementation index](v0_6_implementation.md) groups completed
sharing and 0.6.2 design/implementation checkpoints. The
[0.6.2 release record](v0_6_2_release.md) owns its published source, CI,
workflow/artifact/backend checks and retained acceptance limits. The
[candidate checkpoint](../working/v0_6_2_candidate.md) retains pre-release evidence.

The [0.6.1 release record](v0_6_1_release.md) captures the first sharing
publication, exact source and deployment identities, rules/index rollout,
automated production acceptance and pending real signed-in sharing check.

The [0.5.5 preparation record](v0_5_5_release_preparation.md) captures version,
media provenance, release audits, acceptance limits, and the publication handoff.

## Historical Dev Site Evidence

- [Released 0.6.2 screen reference](../working/v0_6_3_core_reference/README.md)
  records the six player surfaces used by the original gallery.
- [Retrospective capture pilot](../working/v0_6_3_retrospective_capture/pilot-2026-10-25/README.md)
  records the v0.2.4 and v0.6.2 endpoint comparison.
- [UI history capture record](../working/v0_6_3_retrospective_capture/history-2026-10-25/README.md)
  records the qualified historical screens, build receipts, and capture conditions.

The [review catalog](../../gomoku-web/src/developer/reviews.json) and
[history catalog](../../gomoku-web/src/developer/history.json) select the files
published by the Dev site. The build verifies their paths and digests. The
cataloged sources stay at the recorded locations under `docs/working/`.

## Earlier Plans and Context

| Doc | What it was | Superseded by |
|---|---|---|
| `progress_v0.1.md` | Status log for the Phaser-era single-player game | `docs/reference/product/roadmap.md` |
| `web_frontend_plan.md` | Retrospective on the v0.1 Phaser FE work | `docs/reference/app/architecture.md` |
| `game_framework.md` | Generic "native core + bots + frontends" design doc that originally inspired the repo layout | `docs/reference/app/architecture.md` |
| `online_backend_design.md` | First-pass BE design — Firebase/Firestore/Cloud Run | `docs/reference/backend/backend.md` |
| `fe_gap_analysis.md` | Gap analysis of the v0.1 FE vs. planned online features (invalidated by the FE rewrite decision) | `docs/reference/app/architecture.md` (constraints), `docs/reference/product/roadmap.md` (phases) |
| `ui_ux_design_doc.md` | Drafty exploration of IA, screen strategy, visual language | `docs/reference/app/app_design.md` |
| `ui_language_doc.md` | Drafty design-system reference (overlapped with ui_ux_design_doc) | `docs/reference/app/ui_design.md` |
| `ui_implementation_backlog.md` | Drafty 14-milestone UI execution plan | `docs/reference/product/roadmap.md` |
| `fe_architecture_options.md` | Drafty FE stack options writeup | `docs/reference/app/architecture.md` |
| `v0_2_4_ui_polish_notes.md` | Triage/working notes captured during the `v0.2.4` shell polish pass | `docs/reference/app/ui_design.md`, `docs/working/ui_screenshot_review.md` |

These drafts were exploratory and not grounded in the v0.1 codebase. They're
preserved as artifacts of the "about to pivot" state but should not be read as
current direction.

The archive also keeps a few visual-exploration artifacts from the early
`v0.2` design pass:

- `v0_2_mock.png`
- `v0_2_visual.png`
- `v0_2_ui.md`
- `v0_2_themes.png`
- `visual_reference_v0_2_2.png`
- `capture_v0_2_4_match_desktop.gif`

Historical current-line ad-hoc planning notes also live here when they are
useful as evidence but should not compete with canonical docs. Active working
plans now live in [`../working/`](../working/).

| Doc | What it is | Canonical docs |
|---|---|---|
| `v0_3_plan.md` | Working plan for the `v0.3` cloud-backed continuity line | `docs/reference/product/roadmap.md`, `docs/reference/backend/backend.md`, `docs/reference/app/app_design.md` |
| `v0_3_completion_plan.md` | Practical rest-of-`0.3` release slicing after the product-identity roadmap pivot | `docs/reference/product/roadmap.md`, `docs/reference/backend/backend.md`, `docs/reference/ops/backend_infra.md` |
| `release_history.md` | Condensed completed phase history | `docs/reference/product/roadmap.md` |
| `performance_history.md` | Condensed performance/search experiment history | `docs/working/performance_tuning.md`, `docs/reference/lab/search_bot.md`, `docs/reference/lab/corridor_search.md` |
| `v0_4_plan.md` | Working plan for the `v0.4` lab-powered product identity line, from bot discovery through corridor-bot work before settings UI | `docs/reference/product/roadmap.md`, `docs/reference/product/product_strategy.md`, `docs/reference/backend/backend.md` |
| `v0_4_search_bot_enhancement_plan.md` | Historical retrospective of `0.4.0`-`0.4.2` search-bot experiments and rejected paths | `docs/reference/lab/search_bot.md`, `docs/reference/lab/corridor_search.md`, `docs/working/performance_tuning.md` |
| `v0_4_2_game_analysis_impl_notes.md` | Historical implementation notes, telemetry, and rejected replay-analysis proof policies from the `v0.4.2` corridor-search pass | `docs/reference/lab/corridor_search.md`, `docs/reference/lab/game_analysis.md` |
| `v0_4_3_corridor_bot_plan.md` | Working plan for the lab-only corridor-search-in-bot pass before UI settings | `docs/reference/product/roadmap.md`, `docs/reference/lab/corridor_search.md`, `docs/reference/lab/search_bot.md` |
| `v0_4_4_frontier_plan.md` | Working plan for the rolling-frontier threat-view line | `docs/reference/lab/search_bot.md`, `docs/reference/lab/corridor_search.md`, `docs/working/performance_tuning.md` |
| `v0_4_5_bot_controls_plan.md` | Working plan for exposing tested bot presets and narrow advanced bot controls in the web settings UI | `docs/reference/lab/search_bot.md`, `docs/reference/app/app_design.md`, `docs/reference/backend/data_model.md` |
| `v0_4_6_replay_analysis_plan.md` | Working plan for bringing corridor-search replay analysis into the product replay page and replacing the overloaded warning sprite sheet | `docs/reference/lab/game_analysis.md`, `docs/reference/lab/corridor_search.md`, `docs/reference/app/game_visual.md` |
| `v0_4_7_lethal_threat_plan.md` | Working plan for the lethal-threat layer and analyzer-onset follow-up | `docs/reference/lab/lethal_threats.md`, `docs/reference/lab/corridor_search.md`, `docs/reference/lab/game_analysis.md` |
| `v0_5_public_release_plan.md` | Working plan for the report, explanation-page, housekeeping, and public-alpha reconciliation line | `docs/reference/product/roadmap.md`, `release_history.md` |
