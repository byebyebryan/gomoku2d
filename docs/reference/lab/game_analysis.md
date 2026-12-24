# Game Analysis

Purpose: define how finished-game replay analysis applies corridor search.

This doc owns replay-specific attribution and UI/report meaning. Tactical facts
live in [`tactical_shapes.md`](tactical_shapes.md), lethal onset in
[`lethal_threats.md`](lethal_threats.md), and corridor proof semantics in
[`corridor_search.md`](corridor_search.md).

Source of truth in code:

- shared analyzer: `gomoku-bot-lab/gomoku-analysis/`
- report exporter: `gomoku-bot-lab/gomoku-eval/src/analysis*`
- wasm bridge: `gomoku-bot-lab/gomoku-wasm/`

## Product Question

Given a finished decisive replay, explain the final collapse:

- when the winner first had a forced corridor;
- when the loser first faced lethal onset;
- the losing side's latest escape;
- whether the losing side missed a direct response, missed lethal prevention,
  missed an earlier escape, or was simply forced inside the modeled corridor.

This is not best-move analysis and not a full solver. If the bounded model sees
a legal alternative it cannot prove losing, that is a possible escape.

## Replay Flow

The analyzer walks backward from the terminal move along the actual replay:

1. identify the final forced interval ending at the winning move;
2. identify lethal onset when available;
3. derive the setup corridor from forced start through onset;
4. inspect losing-side decision points backward;
5. enumerate named legal alternatives using corridor candidate rules;
6. stop at the latest escape, possible escape, or model boundary.

Winner-side actual moves are normally kept as the actual proof spine. The
important question is what the losing side could have done differently.

## Key Spans

| Span | Meaning |
|---|---|
| Terminal move | Actual final winning move. |
| Lethal onset | First frame where the loser has no legal reply avoiding terminal or known-lethal continuation. |
| Setup corridor | Forced sequence that led into onset. |
| Lethal tail | Conversion after onset. |
| Last escape | Latest losing-side frame with a legal move that exits the detected setup corridor. |

## Failure Labels

Labels describe the losing side's failure mode inside the analyzer model:

| Label | Meaning |
|---|---|
| Missed response | Loser played outside the required immediate/imminent response set. |
| Missed lethal prevention | Right before onset, loser had a legal way to avoid onset but chose another valid response. |
| Missed escape | Earlier in the setup corridor, loser had a legal escape from the detected corridor. |
| Forced loss | No modeled legal escape was found before the scan boundary. |
| Unclear | The analyzer hit a guard or model boundary before a concrete explanation. |

Do not use corridor length alone as a mistake classifier. That old shortcut was
removed because it conflated tactical miss, forced sequence length, and proof
budget.

## Browser And Report Contract

The static report and browser replay analyzer share the same candidate rules.

- [Reply priority](corridor_search.md#candidate-generation) considers both sides
  before probing alternatives and keeps distinct targets in the highest tier.
- The recorded move stays visible and is excluded from alternative probes.
- A forbidden Black response may carry a warning. Only legal alternatives are
  probed and listed.
- Evidence cells can explain why a move is a threat.

The report is the richer debugging surface. The browser UI should stay concise:
status text, timeline spans, board hints, and replay navigation.

Concise presentation must preserve confidence. E denotes a confirmed escape
within the model; P denotes a possible escape that the bounded search has not
proved losing. Possible failure attributions are labeled as possible, and
unconfirmed findings must not acquire definitive wording. This applies to both
Replay Analysis and the published Lab; the Guide explains the distinction.

## Model Settings

Current replay analysis uses:

- `max_depth`: corridor proof depth, not broad minimax depth;
- `max_scan_plies`: backward replay scan window.

Every published report must include these model settings so proof claims remain
bounded and reproducible.

## Validation

Use both code paths when changing analysis semantics:

```sh
cd gomoku-bot-lab
cargo test -p gomoku-analysis
cargo run --release -p gomoku-eval -- analyze-report-replays \
  --report ../reports/lab/bot-report.json \
  --selector preset-triangle \
  --published-report-json outputs/analysis-smoke.json \
  --max-depth 4 \
  --max-scan-plies 64
```

For UI-facing changes, compare the browser replay annotations against the report
for the same move list before trusting the wasm bridge.

### Missed win regression

Use `B5 A5 C5 F6 D5 F7 E5 F8 O15 F5 F4 F9` under Freestyle or Renju.
Stop after eight moves, before Black plays O15. White has a three, but Black
wins immediately at F5.

- Both the streaming session and the Lab report should probe only F5. The four
  Black stones B5–E5 explain the win. O15 stays visible as the recorded mistake.
- Replay should name the missed win and show F5 even though the proof also
  marks it as a confirmed escape. Playing F5 from this position must win.
- Reopen the replay. The cached analysis should match and start no new worker.
  After a change to reply semantics, bump the analysis cache revision and
  check that an older cache triggers recomputation while saved games survive.
- As a negative control, use `A1 H8 C1 I8 E1 J8 O1 G8 O2 K8` after six moves.
  Both defenses G8 and K8 and both counters B1 and D1 must remain available.

Run the focused checks from the repository root with web dependencies and
Playwright browsers installed.

```sh
(cd gomoku-bot-lab && cargo test --workspace missed_win)
wasm-pack build gomoku-bot-lab/gomoku-wasm --target bundler -- --locked
(cd gomoku-web && npm run playtest:engines -- playtests/shared_replay.spec.ts)
```
