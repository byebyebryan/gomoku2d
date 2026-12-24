import { describe, expect, it } from "vitest";

import { createLocalSavedMatch } from "../match/saved_match";
import type { MatchMove } from "../game/types";
import type { ReplayFrameAnnotations, ReplayAnalysisStepResult } from "./replay_analysis_protocol";

import {
  analysisOverlaysForFrame,
  mergeReplayAnalysisAnnotations,
  nextReplayMove,
  replayAnalysisStatusSummary,
  replayFailureSummary,
  replayMistakePoint,
  replayTimelineAnalysis,
} from "./replay_analysis_overlays";

const MOVES: MatchMove[] = [
  { col: 5, moveNumber: 1, player: 1, row: 7 },
  { col: 0, moveNumber: 2, player: 2, row: 0 },
  { col: 6, moveNumber: 3, player: 1, row: 7 },
  { col: 1, moveNumber: 4, player: 2, row: 0 },
  { col: 7, moveNumber: 5, player: 1, row: 7 },
];

const TEN_MOVES: MatchMove[] = [
  ...MOVES,
  { col: 2, moveNumber: 6, player: 2, row: 0 },
  { col: 8, moveNumber: 7, player: 1, row: 7 },
  { col: 3, moveNumber: 8, player: 2, row: 0 },
  { col: 9, moveNumber: 9, player: 1, row: 7 },
  { col: 4, moveNumber: 10, player: 2, row: 0 },
];

function match(
  status: "black_won" | "white_won" | "draw" = "black_won",
  moves: MatchMove[] = MOVES,
) {
  return createLocalSavedMatch({
    id: "match-1",
    localProfileId: "local-1",
    moves,
    players: [
      { kind: "human", name: "Black", stone: "black" },
      { kind: "bot", name: "White", stone: "white" },
    ],
    ruleset: "renju",
    savedAt: "2026-05-16T12:00:00.000Z",
    status,
  });
}

function tenMoveMatch(status: "black_won" | "white_won" | "draw" = "black_won") {
  return match(status, TEN_MOVES);
}

function annotation(ply: number, sideToMove: "Black" | "White"): ReplayFrameAnnotations {
  return {
    evidence: [],
    highlights: [
      {
        mv: { col: 6, row: 7 },
        notation: "G8",
        role: "immediate_threat",
        side: "Black",
      },
    ],
    markers: [
      {
        mv: { col: 8, row: 7 },
        notation: "I8",
        role: "forced_loss",
        side: sideToMove,
      },
    ],
    ply,
    side_to_move: sideToMove,
  };
}

function step(...annotations: ReplayFrameAnnotations[]): ReplayAnalysisStepResult {
  return {
    analysis: null,
    annotations,
    counters: { branch_roots: 0, prefixes_analyzed: annotations.length, proof_nodes: 0 },
    current_ply: null,
    done: false,
    error: null,
    schema_version: 1,
    status: "running",
  };
}

describe("mergeReplayAnalysisAnnotations", () => {
  it.each([
    { roles: ["possible_escape"], label: "White may escape" },
    { roles: ["confirmed_escape"], label: "White has an escape" },
    { roles: ["possible_escape", "confirmed_escape"], label: "White has an escape" },
    { roles: ["unknown"], label: "White to move" },
  ] as const)("preserves escape certainty for $roles", ({ roles, label }) => {
    const frame = annotation(4, "White");
    frame.markers = roles.map((role, index) => ({ ...frame.markers[0], mv: { row: 7, col: index }, role }));
    const result = replayAnalysisStatusSummary(
      { ...step(frame), status: "resolved", done: true },
      { 4: frame },
      match(),
      { currentPlayer: 2, moveIndex: 4, status: "playing" },
    );
    expect(result.label).toBe(label);
    if (roles[0] === "possible_escape" && roles.length === 1) {
      expect(result.detail).toContain("couldn’t rule out");
    }
  });

  it("stores the latest annotation for each ply without duplicating stale frames", () => {
    const first = mergeReplayAnalysisAnnotations({}, step(annotation(4, "White")));
    const replacement = annotation(4, "White");
    replacement.markers = [{ ...replacement.markers[0], role: "confirmed_escape" }];

    const merged = mergeReplayAnalysisAnnotations(first, step(replacement, annotation(5, "Black")));

    expect(Object.keys(merged)).toEqual(["4", "5"]);
    expect(merged[4].markers).toEqual([expect.objectContaining({ role: "confirmed_escape" })]);
  });
});

describe("replayTimelineAnalysis", () => {
  it("marks the setup corridor range and escape point", () => {
    const escapeFrame = annotation(4, "White");
    escapeFrame.markers = [{ ...escapeFrame.markers[0], role: "possible_escape" }];
    const annotations = mergeReplayAnalysisAnnotations(
      {},
      step(annotation(8, "White"), escapeFrame, annotation(6, "White")),
    );

    expect(replayTimelineAnalysis(annotations, 10)).toEqual({
      analyzedEndPercent: "100%",
      analyzedStartPercent: "40%",
      lethalOnsetPercent: null,
      lethalOnsetPly: null,
      lethalTailEndPercent: null,
      lethalTailStartPercent: null,
      setupEndPercent: null,
      setupEndPly: null,
      setupStartPercent: null,
      setupStartPly: null,
      escapePercent: "40%",
      escapePly: 4,
    });
  });

  it("uses the analyzer setup corridor when resolved analysis is available", () => {
    const annotations = mergeReplayAnalysisAnnotations(
      {},
      step(annotation(8, "White"), annotation(10, "White")),
    );

    expect(replayTimelineAnalysis(annotations, 10, {
      lethal_onset: { prefix_ply: 7 },
      setup_corridor: { start_ply: 4, end_ply: 7 },
    })).toEqual({
      analyzedEndPercent: "100%",
      analyzedStartPercent: "80%",
      lethalOnsetPercent: "70%",
      lethalOnsetPly: 7,
      lethalTailEndPercent: "100%",
      lethalTailStartPercent: "70%",
      setupEndPercent: "70%",
      setupEndPly: 7,
      setupStartPercent: "40%",
      setupStartPly: 4,
      escapePercent: null,
      escapePly: null,
    });
  });

  it("extends the setup corridor fill back to the escape marker", () => {
    const escapeFrame = annotation(4, "Black");
    escapeFrame.markers = [{ ...escapeFrame.markers[0], role: "confirmed_escape" }];
    const annotations = mergeReplayAnalysisAnnotations({}, step(escapeFrame, annotation(6, "White"), annotation(8, "White")));

    expect(replayTimelineAnalysis(annotations, 10, {
      lethal_onset: { prefix_ply: 8 },
      setup_corridor: { start_ply: 6, end_ply: 8 },
    })).toEqual(expect.objectContaining({
      escapePercent: "40%",
      escapePly: 4,
      setupEndPercent: "80%",
      setupEndPly: 8,
      setupStartPercent: "40%",
      setupStartPly: 6,
    }));
  });

  it("omits timeline analysis when no frame annotations are available", () => {
    expect(replayTimelineAnalysis({}, 10)).toEqual({
      analyzedEndPercent: null,
      analyzedStartPercent: null,
      lethalOnsetPercent: null,
      lethalOnsetPly: null,
      lethalTailEndPercent: null,
      lethalTailStartPercent: null,
      setupEndPercent: null,
      setupEndPly: null,
      setupStartPercent: null,
      setupStartPly: null,
      escapePercent: null,
      escapePly: null,
    });
  });

  it("can render summary-only lethal onset data", () => {
    expect(replayTimelineAnalysis({}, 10, {
      lethal_onset: { prefix_ply: 8 },
    })).toEqual({
      analyzedEndPercent: null,
      analyzedStartPercent: null,
      lethalOnsetPercent: "80%",
      lethalOnsetPly: 8,
      lethalTailEndPercent: "100%",
      lethalTailStartPercent: "80%",
      setupEndPercent: null,
      setupEndPly: null,
      setupStartPercent: null,
      setupStartPly: null,
      escapePercent: null,
      escapePly: null,
    });
  });
});

describe("replayAnalysisStatusSummary", () => {
  it.each([
    ["unclear", "No clear answer"],
    ["unsupported", "Analysis unavailable"],
    ["error", "Analysis failed"],
  ] as const)("preserves the result when the analysis is %s", (status, label) => {
    const analysis = { ...step(), status, done: true, error: "internal diagnostic" };
    const final = { currentPlayer: 1, status: "white_won", moveIndex: 10 } as const;
    const earlier = { currentPlayer: 2, status: "playing", moveIndex: 9 } as const;
    const won = tenMoveMatch("white_won");
    expect(replayAnalysisStatusSummary(analysis, {}, won, final).label).toBe("White wins");
    expect(replayAnalysisStatusSummary(analysis, {}, won, earlier).label).toBe(label);
    const draw = tenMoveMatch("draw");
    for (const v of [null, analysis]) {
      expect(replayAnalysisStatusSummary(v, {}, draw, { ...final, status: "draw" })).toEqual({
        label: "Draw", detail: "Only games with a winner get a tactical analysis.",
      });
      expect(replayAnalysisStatusSummary(v, {}, draw, earlier).label).toBe("White to move");
    }
  });

  it("distinguishes the recorded result, forced lines and uncertain defenses in Chinese", () => {
    const escape = annotation(4, "White");
    escape.markers = [{ ...escape.markers[0], role: "possible_escape" }];
    const resolved = {
      ...step(escape), done: true, status: "resolved" as const,
      analysis: { setup_corridor: { start_ply: 4, end_ply: 8 } },
    };
    const annotations = mergeReplayAnalysisAnnotations({}, step(escape, annotation(8, "White")));
    const before = { currentPlayer: 2, moveIndex: 4, status: "playing" } as const;
    const finish = { currentPlayer: 1, moveIndex: 10, status: "black_won" } as const;
    expect(replayAnalysisStatusSummary(resolved, annotations, tenMoveMatch(), before, "zh-Hans"))
      .toEqual({ label: "白棋也许能挡住", detail: "这一手能不能守住，电脑还没算准。" });
    expect(replayAnalysisStatusSummary(resolved, annotations, tenMoveMatch(),
      { ...before, moveIndex: 7 }, "zh-Hans").label).toBe("黑棋有必胜走法");
    expect(replayAnalysisStatusSummary(resolved, annotations, tenMoveMatch(), finish, "zh-Hans").label).toBe("黑胜");
    expect(replayAnalysisStatusSummary({ ...resolved, status: "error" }, {}, tenMoveMatch(), finish, "zh-Hans"))
      .toEqual({ label: "黑胜", detail: "分析失败" });
    expect(replayAnalysisStatusSummary(null, {}, tenMoveMatch("draw"),
      { ...finish, status: "draw" }, "zh-Hans")).toEqual({ label: "和棋", detail: "只分析分出胜负的对局。" });
    expect(replayAnalysisStatusSummary(null, {}, tenMoveMatch("draw"), before, "zh-Hans").label).toBe("轮到白棋");
  });

  it("summarizes running analysis with search counters", () => {
    const running = {
      ...step(annotation(8, "White")),
      counters: { branch_roots: 3, prefixes_analyzed: 2, proof_nodes: 144 },
      current_ply: 8,
      status: "running" as const,
    };

    expect(replayAnalysisStatusSummary(running, {}, match(), {
      currentPlayer: 1,
      moveIndex: 10,
      status: "black_won",
    })).toEqual({
      detail: "Checking move 8",
      label: "Black wins",
    });
  });

  it("summarizes the terminal frame with the winner", () => {
    const escapeFrame = annotation(4, "White");
    escapeFrame.markers = [{ ...escapeFrame.markers[0], role: "confirmed_escape" }];
    const annotations = mergeReplayAnalysisAnnotations({}, step(escapeFrame, annotation(8, "White")));
    const resolved = {
      ...step(escapeFrame),
      analysis: { setup_corridor: { start_ply: 4, end_ply: 8 } },
      counters: { branch_roots: 1, prefixes_analyzed: 6, proof_nodes: 2048 },
      done: true,
      status: "resolved" as const,
    };

    expect(replayAnalysisStatusSummary(resolved, annotations, tenMoveMatch("black_won"), {
      currentPlayer: 2,
      moveIndex: 10,
      status: "black_won",
    })).toEqual({
      detail: "Winning sequence",
      label: "Black wins",
    });
  });

  it("summarizes the current frame inside and outside the setup corridor", () => {
    const escapeFrame = annotation(4, "White");
    escapeFrame.markers = [{ ...escapeFrame.markers[0], role: "confirmed_escape" }];
    const annotations = mergeReplayAnalysisAnnotations({}, step(escapeFrame, annotation(6, "White"), annotation(8, "White")));
    const resolved = {
      ...step(escapeFrame),
      analysis: { setup_corridor: { start_ply: 4, end_ply: 8 } },
      counters: { branch_roots: 1, prefixes_analyzed: 6, proof_nodes: 2048 },
      done: true,
      status: "resolved" as const,
    };

    expect(replayAnalysisStatusSummary(resolved, annotations, tenMoveMatch("black_won"), {
      currentPlayer: 2,
      moveIndex: 4,
      status: "playing",
    })).toEqual({
      detail: "Breaks this forcing line.",
      label: "White has an escape",
    });
    expect(replayAnalysisStatusSummary(resolved, annotations, tenMoveMatch("black_won"), {
      currentPlayer: 1,
      moveIndex: 7,
      status: "playing",
    })).toEqual({
      detail: "No escape found in this line.",
      label: "Black can force a win",
    });
    expect(replayAnalysisStatusSummary(resolved, annotations, tenMoveMatch("black_won"), {
      currentPlayer: 2,
      moveIndex: 8,
      status: "playing",
    })).toEqual({
      detail: "No escape found in this line.",
      label: "Black can force a win",
    });
    expect(replayAnalysisStatusSummary(resolved, annotations, tenMoveMatch("black_won"), {
      currentPlayer: 1,
      moveIndex: 2,
      status: "playing",
    })).toEqual({
      detail: "",
      label: "Black to move",
    });
    expect(replayAnalysisStatusSummary(resolved, annotations, tenMoveMatch("black_won"), {
      currentPlayer: 2,
      moveIndex: 9,
      status: "playing",
    })).toEqual({
      detail: "Winning sequence",
      label: "Black can force a win",
    });
  });

  it("uses lethal onset as the setup-corridor phase boundary", () => {
    const escapeFrame = annotation(4, "White");
    escapeFrame.markers = [{ ...escapeFrame.markers[0], role: "confirmed_escape" }];
    const annotations = mergeReplayAnalysisAnnotations({}, step(escapeFrame, annotation(6, "White"), annotation(8, "White")));
    const resolved = {
      ...step(escapeFrame),
      analysis: {
        lethal_onset: {
          prefix_ply: 8,
          shape: {
            components: [],
            label: "4x3",
            mechanisms: ["multi_route" as const],
          },
        },
        setup_corridor: { start_ply: 4, end_ply: 8 },
      },
      counters: { branch_roots: 1, prefixes_analyzed: 6, proof_nodes: 2048 },
      done: true,
      status: "resolved" as const,
    };

    expect(replayAnalysisStatusSummary(resolved, annotations, tenMoveMatch("black_won"), {
      currentPlayer: 1,
      moveIndex: 7,
      status: "playing",
    })).toEqual({
      detail: "No escape found in this line.",
      label: "Black can force a win",
    });
    expect(replayAnalysisStatusSummary(resolved, annotations, tenMoveMatch("black_won"), {
      currentPlayer: 2,
      moveIndex: 8,
      status: "playing",
    })).toEqual({
      detail: "4+3 combo",
      label: "Black can force a win",
    });
    expect(replayAnalysisStatusSummary(resolved, annotations, tenMoveMatch("black_won"), {
      currentPlayer: 1,
      moveIndex: 9,
      status: "playing",
    })).toEqual({
      detail: "4+3 combo",
      label: "Black can force a win",
    });
  });

  it("summarizes open-four onset as a local lethal shape", () => {
    const resolved = {
      ...step(annotation(8, "White")),
      analysis: {
        lethal_onset: {
          kind: "terminal_coverage" as const,
          prefix_ply: 8,
          shape: {
            components: [],
            label: "4",
            mechanisms: ["multi_route" as const],
          },
          terminal_targets: [{ row: 0, col: 2 }, { row: 0, col: 7 }],
        },
        setup_corridor: { start_ply: 6, end_ply: 8 },
      },
      done: true,
      status: "resolved" as const,
    };

    expect(replayAnalysisStatusSummary(resolved, {}, tenMoveMatch("black_won"), {
      currentPlayer: 2,
      moveIndex: 10,
      status: "black_won",
    })).toEqual({
      detail: "Open four",
      label: "Black wins",
    });
  });

  it("shows the last escape even when it sits before the setup corridor span", () => {
    const escapeFrame = annotation(4, "Black");
    escapeFrame.markers = [{ ...escapeFrame.markers[0], role: "confirmed_escape" }];
    const annotations = mergeReplayAnalysisAnnotations({}, step(escapeFrame, annotation(6, "White"), annotation(8, "White")));
    const resolved = {
      ...step(escapeFrame),
      analysis: {
        lethal_onset: { prefix_ply: 8 },
        setup_corridor: { start_ply: 6, end_ply: 8 },
      },
      counters: { branch_roots: 1, prefixes_analyzed: 6, proof_nodes: 2048 },
      done: true,
      status: "resolved" as const,
    };

    expect(replayAnalysisStatusSummary(resolved, annotations, tenMoveMatch("white_won"), {
      currentPlayer: 1,
      moveIndex: 4,
      status: "playing",
    })).toEqual({
      detail: "Breaks this forcing line.",
      label: "Black has an escape",
    });
  });

  it("prioritizes a confirmed missed win over a generic escape at the same ply", () => {
    const frame = annotation(8, "Black");
    frame.markers = [{ ...frame.markers[0], role: "confirmed_escape" }];
    const resolved: ReplayAnalysisStepResult = {
      ...step(frame),
      analysis: {
        failure: {
          actual_move: { row: 14, col: 14 },
          actual_notation: "O15",
          confidence: "confirmed",
          missed_candidates: [{
            mv: { row: 4, col: 5 },
            notation: "F5",
            outcome: "confirmed_escape",
            roles: ["immediate_win"],
          }],
          mode: "missed_immediate_win",
          prefix_ply: 8,
          side: "Black",
        },
      },
      done: true,
      status: "resolved",
    };
    const summary = replayAnalysisStatusSummary(resolved, { 8: frame }, tenMoveMatch("white_won"), {
      currentPlayer: 1,
      moveIndex: 8,
      status: "playing",
    }, "zh-Hans");
    expect(summary).toEqual({ label: "错过胜着", detail: "实战下在 O15 · 胜着 F5" });
  });

  it("keeps escape-frame copy concise when failure candidates exist", () => {
    const escapeFrame = annotation(5, "White");
    escapeFrame.markers = [{ ...escapeFrame.markers[0], role: "confirmed_escape" }];
    const annotations = mergeReplayAnalysisAnnotations({}, step(escapeFrame));
    const resolved = {
      ...step(escapeFrame),
      analysis: {
        failure: {
          actual_move: { row: 0, col: 1 },
          actual_notation: "B1",
          confidence: "confirmed" as const,
          missed_candidates: [
            {
              mv: { row: 7, col: 6 },
              notation: "G8",
              outcome: "confirmed_escape" as const,
              roles: ["imminent_defense" as const],
            },
          ],
          mode: "missed_imminent_response" as const,
          prefix_ply: 5,
          prevented_onset_ply: null,
          side: "White" as const,
        },
      },
      done: true,
      status: "resolved" as const,
    };

    expect(replayAnalysisStatusSummary(resolved, annotations, tenMoveMatch("black_won"), {
      currentPlayer: 2,
      moveIndex: 5,
      status: "playing",
    })).toEqual({
      detail: "Breaks this forcing line.",
      label: "White has an escape",
    });
  });

  it("summarizes the classified failure on its frame", () => {
    const resolved = {
      ...step(annotation(4, "White")),
      analysis: {
        failure: {
          actual_move: { row: 0, col: 1 },
          actual_notation: "B1",
          confidence: "confirmed" as const,
          missed_candidates: [
            {
              mv: { row: 7, col: 6 },
              notation: "G8",
              outcome: "confirmed_escape" as const,
              roles: ["imminent_defense" as const],
            },
          ],
          mode: "missed_imminent_response" as const,
          prefix_ply: 5,
          prevented_onset_ply: null,
          side: "White" as const,
        },
        setup_corridor: { start_ply: 5, end_ply: 8 },
      },
      done: true,
      status: "resolved" as const,
    };

    expect(replayAnalysisStatusSummary(resolved, {}, tenMoveMatch("black_won"), {
      currentPlayer: 2,
      moveIndex: 5,
      status: "playing",
    })).toEqual({
      detail: "Played B1 · Response: G8",
      label: "Missed defense",
    });
    expect(replayAnalysisStatusSummary(resolved, {}, tenMoveMatch("black_won"), {
      currentPlayer: 2,
      moveIndex: 10,
      status: "black_won",
    })).toEqual({
      detail: "Winning sequence",
      label: "Black wins",
    });
  });

  it("does not show non-actionable failure copy on terminal frames", () => {
    const resolved = {
      ...step(annotation(4, "White")),
      analysis: {
        failure: {
          actual_move: null,
          actual_notation: null,
          confidence: "confirmed" as const,
          missed_candidates: [],
          mode: "missed_escape" as const,
          prefix_ply: 8,
          prevented_onset_ply: 8,
          side: "White" as const,
        },
      },
      done: true,
      status: "resolved" as const,
    };

    expect(replayAnalysisStatusSummary(resolved, {}, tenMoveMatch("black_won"), {
      currentPlayer: 2,
      moveIndex: 10,
      status: "black_won",
    })).toEqual({
      detail: "Winning sequence",
      label: "Black wins",
    });
  });
});

describe("replayFailureSummary", () => {
  it.each([
    { confidence: "confirmed", label: "Missed escape" },
    { confidence: "possible", label: "Possible escape" },
    { confidence: "unclear", label: "Unconfirmed finding" },
  ] as const)("preserves $confidence attribution in the failure summary", ({ confidence, label }) => {
    expect(replayFailureSummary({
      failure: { confidence, mode: "missed_escape", prefix_ply: 4, side: "White", missed_candidates: [] },
    })?.label).toBe(label);
  });

  it("returns null for unclear or missing failures", () => {
    expect(replayFailureSummary(null)).toBeNull();
    expect(replayFailureSummary({
      failure: {
        actual_move: null,
        actual_notation: null,
        confidence: "unclear",
        missed_candidates: [],
        mode: "unclear",
        prefix_ply: 4,
        prevented_onset_ply: null,
        side: "White",
      },
    })).toBeNull();
  });

  it("separates non-actionable failure summaries from mistake points", () => {
    const analysis = {
      failure: {
        actual_move: null,
        actual_notation: null,
        confidence: "confirmed" as const,
        missed_candidates: [],
        mode: "missed_escape" as const,
        prefix_ply: 8,
        prevented_onset_ply: 8,
        side: "White" as const,
      },
    };

    expect(replayFailureSummary(analysis)).toEqual(expect.objectContaining({
      actualMove: null,
      criticalPly: 8,
      label: "Missed escape",
    }));
    expect(replayMistakePoint(analysis)).toBeNull();
  });

  it("uses lethal onset shape copy for missed lethal prevention", () => {
    expect(replayFailureSummary({
      failure: {
        actual_move: { row: 0, col: 1 },
        actual_notation: "B1",
        confidence: "confirmed" as const,
        missed_candidates: [],
        mode: "missed_lethal_prevention" as const,
        prefix_ply: 8,
        prevented_onset_ply: 8,
        side: "White" as const,
      },
      lethal_onset: {
        prefix_ply: 8,
        shape: {
          components: [],
          label: "4x3",
          mechanisms: ["multi_route" as const],
        },
      },
    })).toEqual(expect.objectContaining({
      label: "Missed defense · 4+3",
    }));

    expect(replayFailureSummary({
      failure: {
        actual_move: { row: 0, col: 1 },
        actual_notation: "B1",
        confidence: "confirmed" as const,
        missed_candidates: [],
        mode: "missed_lethal_prevention" as const,
        prefix_ply: 8,
        prevented_onset_ply: 8,
        side: "Black" as const,
      },
      lethal_onset: {
        prefix_ply: 8,
        shape: {
          components: [],
          label: "4",
          mechanisms: ["forbidden_cover" as const],
        },
      },
    })).toEqual(expect.objectContaining({
      label: "Missed defense · Four · forbidden block",
    }));

    expect(replayFailureSummary({
      failure: {
        actual_move: { row: 0, col: 1 },
        actual_notation: "B1",
        confidence: "confirmed" as const,
        missed_candidates: [],
        mode: "missed_lethal_prevention" as const,
        prefix_ply: 8,
        prevented_onset_ply: 8,
        side: "White" as const,
      },
      lethal_onset: {
        kind: "terminal_coverage" as const,
        prefix_ply: 8,
        shape: {
          components: [],
          label: "4",
          mechanisms: ["multi_route" as const],
        },
        terminal_targets: [{ row: 0, col: 2 }, { row: 0, col: 7 }],
      },
    })).toEqual(expect.objectContaining({
      label: "Missed defense · Open four",
    }));
  });
});

describe("analysisOverlaysForFrame", () => {
  it("renders only loser-side frame annotations", () => {
    const annotations = mergeReplayAnalysisAnnotations(
      {},
      step(annotation(4, "White"), annotation(5, "Black")),
    );

    expect(analysisOverlaysForFrame(annotations, match("black_won"), 4)).toEqual([
      expect.objectContaining({ highlight: "immediateThreat", row: 7, col: 6 }),
      expect.objectContaining({ marker: "forcedLoss", row: 7, col: 8 }),
    ]);
    expect(analysisOverlaysForFrame(annotations, match("black_won"), 5)).toEqual([]);
  });

  it("uses the opposite loser-side filter for white wins and suppresses draws", () => {
    const annotations = mergeReplayAnalysisAnnotations(
      {},
      step(annotation(4, "White"), annotation(5, "Black")),
    );

    expect(analysisOverlaysForFrame(annotations, match("white_won"), 5)).toEqual([
      expect.objectContaining({ highlight: "immediateThreat", row: 7, col: 6 }),
      expect.objectContaining({ marker: "forcedLoss", row: 7, col: 8 }),
    ]);
    expect(analysisOverlaysForFrame(annotations, match("draw"), 4)).toEqual([]);
  });

  it("renders corridor-entry annotations in the replay board overlay", () => {
    const frame = annotation(4, "White");
    frame.highlights = [
      {
        mv: { col: 7, row: 7 },
        notation: "H8",
        role: "corridor_entry",
        side: "Black",
      },
    ];

    const annotations = mergeReplayAnalysisAnnotations({}, step(frame));

    expect(analysisOverlaysForFrame(annotations, match("black_won"), 4)).toEqual([
      expect.objectContaining({ highlight: "corridorEntry", row: 7, col: 7, side: "black" }),
      expect.objectContaining({ marker: "forcedLoss", row: 7, col: 8 }),
    ]);
  });

  it("renders source-stone evidence annotations in the replay board overlay", () => {
    const frame = annotation(4, "White");
    frame.evidence = [
      {
        mv: { col: 4, row: 7 },
        notation: "E8",
        role: "imminent_threat",
        side: "Black",
      },
      {
        mv: { col: 5, row: 7 },
        notation: "F8",
        role: "counter_threat",
        side: "White",
      },
    ];
    frame.highlights = [];

    const annotations = mergeReplayAnalysisAnnotations({}, step(frame));

    expect(analysisOverlaysForFrame(annotations, match("black_won"), 4)).toEqual([
      expect.objectContaining({ highlight: "imminentThreat", row: 7, col: 4, side: "black" }),
      expect.objectContaining({ highlight: "counterThreat", row: 7, col: 5, side: "white" }),
      expect.objectContaining({ marker: "forcedLoss", row: 7, col: 8 }),
    ]);
  });

  it("can suppress source-stone evidence annotations in the replay board overlay", () => {
    const frame = annotation(4, "White");
    frame.evidence = [
      {
        mv: { col: 4, row: 7 },
        notation: "E8",
        role: "imminent_threat",
        side: "Black",
      },
    ];
    frame.highlights = [
      {
        mv: { col: 6, row: 7 },
        notation: "G8",
        role: "imminent_threat",
        side: "Black",
      },
    ];

    const annotations = mergeReplayAnalysisAnnotations({}, step(frame));

    expect(analysisOverlaysForFrame(annotations, match("black_won"), 4, null, false)).toEqual([
      expect.objectContaining({ highlight: "imminentThreat", row: 7, col: 6, side: "black" }),
      expect.objectContaining({ marker: "forcedLoss", row: 7, col: 8 }),
    ]);
  });

  it("simplifies proof markers for the replay UI", () => {
    const frame = annotation(4, "White");
    frame.highlights = [];
    frame.markers = [
      {
        mv: { col: 8, row: 7 },
        notation: "I8",
        role: "possible_escape",
        side: "White",
      },
      {
        mv: { col: 9, row: 7 },
        notation: "J8",
        role: "forbidden",
        side: "Black",
      },
      {
        mv: { col: 10, row: 7 },
        notation: "K8",
        role: "unknown",
        side: "White",
      },
    ];

    const annotations = mergeReplayAnalysisAnnotations({}, step(frame));

    expect(analysisOverlaysForFrame(annotations, match("black_won"), 4)).toEqual([
      expect.objectContaining({ marker: "possibleEscape", row: 7, col: 8 }),
      expect.objectContaining({ marker: "forbidden", row: 7, col: 9 }),
    ]);
  });

  it("marks only the classified actual mistake move", () => {
    expect(analysisOverlaysForFrame({}, match("black_won"), 5, {
      failure: {
        actual_move: { row: 0, col: 1 },
        actual_notation: "B1",
        confidence: "confirmed",
        missed_candidates: [
          {
            mv: { row: 7, col: 6 },
            notation: "G8",
            outcome: "confirmed_escape",
            roles: ["imminent_defense"],
          },
        ],
        mode: "missed_imminent_response",
        prefix_ply: 5,
        prevented_onset_ply: null,
        side: "White",
      },
    })).toEqual([
      expect.objectContaining({ marker: "mistake", row: 0, col: 1 }),
    ]);
    expect(analysisOverlaysForFrame({}, match("black_won"), 4, {
      failure: {
        actual_move: { row: 0, col: 1 },
        actual_notation: "B1",
        confidence: "confirmed",
        missed_candidates: [],
        mode: "missed_imminent_response",
        prefix_ply: 5,
        prevented_onset_ply: null,
        side: "White",
      },
    })).toEqual([]);
  });

  it.each(["possible", "unclear"] as const)("does not mark a %s response as a definite mistake", (confidence) => {
    const analysis = {
      failure: {
        actual_move: { row: 0, col: 1 },
        confidence,
        missed_candidates: [],
        mode: "missed_immediate_response" as const,
        prefix_ply: 5,
        side: "White" as const,
      },
    };
    expect(replayMistakePoint(analysis)).toBeNull();
    expect(analysisOverlaysForFrame({}, match("black_won"), 5, analysis)).toEqual([]);
  });

  it("does not mark strategic response failures as unexpected mistake moves", () => {
    expect(analysisOverlaysForFrame({}, match("black_won"), 5, {
      failure: {
        actual_move: { row: 7, col: 7 },
        actual_notation: "H8",
        confidence: "confirmed",
        missed_candidates: [
          {
            mv: { row: 7, col: 6 },
            notation: "G8",
            outcome: "prevents_lethal_onset",
            roles: ["imminent_defense"],
          },
        ],
        mode: "missed_lethal_prevention",
        prefix_ply: 5,
        prevented_onset_ply: 7,
        side: "White",
      },
    })).toEqual([]);

    expect(analysisOverlaysForFrame({}, match("black_won"), 5, {
      failure: {
        actual_move: { row: 7, col: 7 },
        actual_notation: "H8",
        confidence: "confirmed",
        missed_candidates: [],
        mode: "missed_escape",
        prefix_ply: 5,
        prevented_onset_ply: 7,
        side: "White",
      },
    })).toEqual([]);
  });
});

describe("nextReplayMove", () => {
  it("returns the next actual replay move for the current frame", () => {
    const replay = match();

    expect(nextReplayMove(replay, 0)).toEqual({ row: 7, col: 5 });
    expect(nextReplayMove(replay, 2)).toEqual({ row: 7, col: 6 });
    expect(nextReplayMove(replay, replay.move_count)).toBeNull();
  });
});
