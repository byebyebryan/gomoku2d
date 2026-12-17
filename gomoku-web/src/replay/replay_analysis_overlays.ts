import type { BoardAnalysisOverlay } from "../board/board_scene_logic";
import type { CellPosition, MatchStatus } from "../game/types";
import {
  movesFromMoveCells,
  savedMatchWinningSide,
  type SavedMatchV2,
} from "../match/saved_match";

import type {
  ReplayAnalysisFailure,
  ReplayAnalysisLethalOnset,
  ReplayAnalysisSide,
  ReplayAnalysisStepResult,
  ReplayAnalysisSummary,
  ReplayFrameAnnotations,
  ReplayFrameHighlightRole,
  ReplayFrameMarkerRole,
} from "./replay_analysis_protocol";

export type ReplayAnalysisAnnotationsByPly = Record<number, ReplayFrameAnnotations>;

export type ReplayTimelineAnalysis = {
  analyzedEndPercent: string | null;
  analyzedStartPercent: string | null;
  lethalOnsetPercent: string | null;
  lethalOnsetPly: number | null;
  lethalTailEndPercent: string | null;
  lethalTailStartPercent: string | null;
  setupEndPercent: string | null;
  setupEndPly: number | null;
  setupStartPercent: string | null;
  setupStartPly: number | null;
  escapePercent: string | null;
  escapePly: number | null;
};

export type ReplayAnalysisStatusSummary = {
  detail: string;
  label: string;
};

export type ReplayFailureUiSummary = {
  actualMove: CellPosition | null;
  criticalPly: number;
  detail: string;
  label: string;
  side: ReplayAnalysisSide;
};

export type ReplayMistakePoint = ReplayFailureUiSummary & {
  actualMove: CellPosition;
};

export type ReplayAnalysisStatusFrame = {
  currentPlayer: 1 | 2;
  moveIndex: number;
  status: MatchStatus;
};

function loserSideToMove(match: Pick<SavedMatchV2, "status">): ReplayAnalysisSide | null {
  const winningSide = savedMatchWinningSide(match);

  if (winningSide === "black") return "White";
  if (winningSide === "white") return "Black";
  return null;
}

function overlaySide(side: ReplayAnalysisSide): BoardAnalysisOverlay["side"] {
  return side === "Black" ? "black" : "white";
}

function highlightRole(role: ReplayFrameHighlightRole): BoardAnalysisOverlay["highlight"] {
  switch (role) {
    case "corridor_entry":
      return "corridorEntry";
    case "counter_threat":
      return "counterThreat";
    case "immediate_threat":
      return "immediateThreat";
    case "immediate_win":
      return "immediateWin";
    case "imminent_threat":
      return "imminentThreat";
  }
}

function markerRole(role: ReplayFrameMarkerRole): BoardAnalysisOverlay["marker"] | null {
  switch (role) {
    case "confirmed_escape":
      return "escape";
    case "possible_escape":
      return "possibleEscape";
    case "forbidden":
      return "forbidden";
    case "forced_loss":
      return "forcedLoss";
    case "immediate_loss":
      return "immediateLoss";
    case "unknown":
      return null;
  }
}

function percentForPly(ply: number, totalMoves: number): string {
  if (totalMoves <= 0) {
    return "0%";
  }

  const clamped = Math.max(0, Math.min(totalMoves, ply));
  return `${(clamped / totalMoves) * 100}%`;
}

function annotatedPlies(annotationsByPly: ReplayAnalysisAnnotationsByPly): number[] {
  return Object.keys(annotationsByPly)
    .map((ply) => Number(ply))
    .filter((ply) => Number.isFinite(ply));
}

function escapePlies(annotationsByPly: ReplayAnalysisAnnotationsByPly): number[] {
  return Object.values(annotationsByPly)
    .filter((annotation) => annotation.markers.some((marker) => (
      marker.role === "confirmed_escape" || marker.role === "possible_escape"
    )))
    .map((annotation) => annotation.ply)
    .filter((ply) => Number.isFinite(ply));
}

function sideNameForPlayer(player: 1 | 2): ReplayAnalysisSide {
  return player === 1 ? "Black" : "White";
}

function winningSideName(match: Pick<SavedMatchV2, "status">): ReplayAnalysisSide | null {
  const winningSide = savedMatchWinningSide(match);
  if (winningSide === "black") return "Black";
  if (winningSide === "white") return "White";
  return null;
}

function setupCorridorFromAnalysis(analysis: ReplayAnalysisSummary | null | undefined) {
  const setup = analysis?.setup_corridor ?? null;
  if (
    setup &&
    Number.isFinite(setup.start_ply) &&
    Number.isFinite(setup.end_ply) &&
    setup.end_ply >= setup.start_ply
  ) {
    return setup;
  }
  return null;
}

function lethalOnsetPlyFromAnalysis(analysis: ReplayAnalysisSummary | null | undefined): number | null {
  const prefixPly = analysis?.lethal_onset?.prefix_ply;
  return typeof prefixPly === "number" && Number.isFinite(prefixPly) ? prefixPly : null;
}

function lethalOnsetDisplayLabel(onset: ReplayAnalysisLethalOnset | null | undefined): string | null {
  const label = onset?.shape?.label?.trim();
  if (!label) {
    return null;
  }
  const display = label === "4" ? "Four" : label === "3" ? "Three" : label.replace(/x/g, "+");
  const mechanisms = onset?.shape?.mechanisms ?? [];
  if (
    label === "4" &&
    onset?.kind === "terminal_coverage" &&
    mechanisms.includes("multi_route") &&
    (onset.terminal_targets?.length ?? 0) >= 2
  ) {
    return "Open four";
  }
  if (mechanisms.includes("forbidden_cover") && !mechanisms.includes("multi_route")) {
    return `${display} · forbidden ${label === "4" ? "block" : "reply"}`;
  }
  return display;
}

function failureModeLabel(
  failure: ReplayAnalysisFailure,
  onset: ReplayAnalysisLethalOnset | null | undefined,
): string {
  if (failure.mode === "unclear" || failure.confidence === "unclear") return "Unconfirmed finding";
  const prefix = failure.confidence === "possible" ? "Possible" : "Missed";
  switch (failure.mode) {
    case "missed_immediate_win":
      return `${prefix} win`;
    case "missed_immediate_response":
      return `${prefix} block`;
    case "missed_imminent_response":
      return `${prefix} defense`;
    case "missed_lethal_prevention": {
      const shape = lethalOnsetDisplayLabel(onset);
      return shape ? `${prefix} defense · ${shape}` : `${prefix} defense`;
    }
    case "missed_escape":
      return `${prefix} escape`;
  }
}

function failureCandidateLabel(failure: ReplayAnalysisFailure): string {
  switch (failure.mode) {
    case "missed_immediate_win":
      return "Win";
    case "missed_immediate_response":
    case "missed_imminent_response":
      return "Response";
    case "missed_lethal_prevention":
      return "Answer";
    case "missed_escape":
      return "Escape";
    case "unclear":
      return "Candidate";
  }
}

function conciseNotationList(values: string[]): string {
  if (values.length <= 2) {
    return values.join(" or ");
  }
  return `${values.slice(0, 2).join(", ")} +${values.length - 2}`;
}

function failureDetail(failure: ReplayAnalysisFailure): string {
  const actual = failure.actual_notation ? `Played ${failure.actual_notation}` : "Review the actual line";
  const candidates = failure.missed_candidates
    .map((candidate) => candidate.notation)
    .filter((notation): notation is string => notation.length > 0);

  if (candidates.length === 0) {
    return actual;
  }

  return `${actual} · ${failureCandidateLabel(failure)}: ${conciseNotationList(candidates)}`;
}

export function replayFailureSummary(
  analysis: ReplayAnalysisSummary | null | undefined,
): ReplayFailureUiSummary | null {
  const failure = analysis?.failure ?? null;
  if (
    !failure ||
    failure.mode === "unclear" ||
    typeof failure.prefix_ply !== "number" ||
    !Number.isFinite(failure.prefix_ply)
  ) {
    return null;
  }

  return {
    actualMove: failure.actual_move
      ? { row: failure.actual_move.row, col: failure.actual_move.col }
      : null,
    criticalPly: failure.prefix_ply,
    detail: failureDetail(failure),
    label: failureModeLabel(failure, analysis?.lethal_onset),
    side: failure.side,
  };
}

export function replayMistakePoint(
  analysis: ReplayAnalysisSummary | null | undefined,
): ReplayMistakePoint | null {
  if (analysis?.failure?.confidence !== "confirmed") return null;
  const mode = analysis.failure.mode;
  if (
    mode !== "missed_immediate_win" &&
    mode !== "missed_immediate_response" &&
    mode !== "missed_imminent_response"
  ) {
    return null;
  }

  const failure = replayFailureSummary(analysis);
  if (!failure?.actualMove) {
    return null;
  }
  return {
    ...failure,
    actualMove: failure.actualMove,
  };
}

export function replayTimelineAnalysis(
  annotationsByPly: ReplayAnalysisAnnotationsByPly,
  totalMoves: number,
  analysis?: ReplayAnalysisSummary | null,
): ReplayTimelineAnalysis {
  const plies = annotatedPlies(annotationsByPly);
  const setupCorridor = setupCorridorFromAnalysis(analysis);
  const lethalOnsetPly = lethalOnsetPlyFromAnalysis(analysis);
  if (plies.length === 0 && !setupCorridor && lethalOnsetPly === null) {
    return {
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
    };
  }

  const analyzedStartPly = plies.length === 0 ? null : Math.min(...plies);
  const analyzedEndPly = plies.length === 0 ? null : Math.max(totalMoves, ...plies);
  const escapes = escapePlies(annotationsByPly);
  const escapePly = escapes.length > 0 ? Math.min(...escapes) : null;
  const setupStartPly = setupCorridor ? setupCorridor.start_ply : null;
  const setupEndPly = setupCorridor ? setupCorridor.end_ply : null;
  const setupFillStartPly = setupStartPly === null
    ? null
    : Math.min(setupStartPly, escapePly ?? setupStartPly);

  return {
    analyzedEndPercent: analyzedEndPly === null ? null : percentForPly(analyzedEndPly, totalMoves),
    analyzedStartPercent: analyzedStartPly === null ? null : percentForPly(analyzedStartPly, totalMoves),
    lethalOnsetPercent: lethalOnsetPly === null ? null : percentForPly(lethalOnsetPly, totalMoves),
    lethalOnsetPly,
    lethalTailEndPercent: lethalOnsetPly === null ? null : "100%",
    lethalTailStartPercent: lethalOnsetPly === null ? null : percentForPly(lethalOnsetPly, totalMoves),
    setupEndPercent: setupEndPly === null ? null : percentForPly(setupEndPly, totalMoves),
    setupEndPly,
    setupStartPercent: setupFillStartPly === null ? null : percentForPly(setupFillStartPly, totalMoves),
    setupStartPly,
    escapePercent: escapePly === null ? null : percentForPly(escapePly, totalMoves),
    escapePly,
  };
}

export function replayAnalysisStatusSummary(
  step: ReplayAnalysisStepResult | null,
  annotationsByPly: ReplayAnalysisAnnotationsByPly,
  match: Pick<SavedMatchV2, "move_count" | "status">,
  frame: ReplayAnalysisStatusFrame,
): ReplayAnalysisStatusSummary {
  const turn = `${sideNameForPlayer(frame.currentPlayer)} to move`;
  if (match.status === "draw") {
    return {
      label: frame.status === "draw" ? "Draw" : turn,
      detail: "Only games with a winner get a tactical analysis.",
    };
  }

  const winner = winningSideName(match);
  const result = frame.status !== "playing" && winner ? `${winner} wins` : null;
  // The recorded result is known even while the search is running or if it fails.
  if (!step || step.status === "running") {
    const progress = step?.current_ply == null ? "Looking for a turning point" : `Checking move ${step.current_ply}`;
    return {
      label: result ?? "Analyzing the finish…",
      detail: result && step?.current_ply == null ? "Analyzing the finish…" : progress,
    };
  }
  if (step.status !== "resolved") {
    const label = {
      unclear: "No clear answer",
      unsupported: "Analysis unavailable",
      error: "Analysis failed",
    }[step.status];
    return {
      label: result ?? label,
      detail: step.status === "unclear"
        ? "The search couldn’t pinpoint where the game turned."
        : result ? label : "You can still replay the game.",
    };
  }

  const onset = step.analysis?.lethal_onset;
  const shape = lethalOnsetDisplayLabel(onset);
  const finish = shape?.includes("+") ? `${shape} combo` : shape ?? "Winning sequence";
  if (result) return { label: result, detail: finish };

  const timeline = replayTimelineAnalysis(annotationsByPly, match.move_count, step.analysis);
  const loser = loserSideToMove(match);
  if (frame.moveIndex === timeline.escapePly && loser) {
    const confirmed = annotationsByPly[frame.moveIndex]?.markers.some((marker) => marker.role === "confirmed_escape");
    return confirmed
      ? { label: `${loser} has an escape`, detail: "Breaks this forcing line." }
      : { label: `${loser} may escape`, detail: "The search couldn’t rule out this defense." };
  }

  const mistake = replayMistakePoint(step.analysis);
  if (mistake && frame.moveIndex === mistake.criticalPly) {
    return { detail: mistake.detail, label: mistake.label };
  }

  const afterOnset = timeline.lethalOnsetPly !== null
    ? frame.moveIndex >= timeline.lethalOnsetPly
    : timeline.setupEndPly !== null && frame.moveIndex > timeline.setupEndPly;
  const { setupStartPly, setupEndPly } = timeline;
  const inSetup = setupStartPly !== null && setupEndPly !== null
    && frame.moveIndex >= setupStartPly && frame.moveIndex <= setupEndPly;
  if (winner && (afterOnset || (inSetup && timeline.escapePly !== null))) {
    return {
      label: `${winner} can force a win`,
      detail: afterOnset ? finish : "No escape found in this line.",
    };
  }
  if (inSetup) {
    return {
      label: "Setup corridor",
      detail: `Starts at move ${Math.min(match.move_count, setupStartPly + 1)}`,
    };
  }
  return { label: turn, detail: "" };
}

export function mergeReplayAnalysisAnnotations(
  current: ReplayAnalysisAnnotationsByPly,
  step: Pick<ReplayAnalysisStepResult, "annotations">,
): ReplayAnalysisAnnotationsByPly {
  if (step.annotations.length === 0) {
    return current;
  }

  const next = { ...current };
  for (const annotation of step.annotations) {
    next[annotation.ply] = annotation;
  }
  return next;
}

export function analysisOverlaysForFrame(
  annotationsByPly: ReplayAnalysisAnnotationsByPly,
  match: SavedMatchV2,
  moveIndex: number,
  analysis?: ReplayAnalysisSummary | null,
  showEvidence = true,
): BoardAnalysisOverlay[] {
  const annotation = annotationsByPly[moveIndex];
  const loserSide = loserSideToMove(match);

  if (!loserSide) {
    return [];
  }

  const overlays: BoardAnalysisOverlay[] = [];
  if (annotation && annotation.side_to_move === loserSide) {
    if (showEvidence) {
      overlays.push(...(annotation.evidence ?? []).map((highlight) => ({
        col: highlight.mv.col,
        highlight: highlightRole(highlight.role),
        row: highlight.mv.row,
        side: overlaySide(highlight.side),
      })));
    }
    overlays.push(...annotation.highlights.map((highlight) => ({
      col: highlight.mv.col,
      highlight: highlightRole(highlight.role),
      row: highlight.mv.row,
      side: overlaySide(highlight.side),
    })));
    overlays.push(...annotation.markers.flatMap((marker) => {
      const role = markerRole(marker.role);
      if (!role) {
        return [];
      }

      return [{
        col: marker.mv.col,
        marker: role,
        row: marker.mv.row,
      }];
    }));
  }

  const failure = replayMistakePoint(analysis);
  if (failure && failure.side === loserSide && failure.criticalPly === moveIndex) {
    overlays.push({
      col: failure.actualMove.col,
      marker: "mistake",
      row: failure.actualMove.row,
    });
  }

  return overlays;
}

export function nextReplayMove(match: SavedMatchV2, moveIndex: number): CellPosition | null {
  const move = movesFromMoveCells(match.move_cells)[moveIndex];
  return move ? { row: move.row, col: move.col } : null;
}
