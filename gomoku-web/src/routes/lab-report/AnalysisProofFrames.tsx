import {
  type AnalysisEntry,
  type ProofFrame,
} from "../../reports/analysis_report";

import styles from "../ReportRoute.module.css";
import proofStyles from "./AnalysisProofFrames.module.css";
import { ReportBoardShell } from "./ReportBoardShell";

const DEFAULT_REPORT_BOARD_SIZE = 15;
const ANALYSIS_BOARD_CELL_SIZE = 20;
const ANALYSIS_BOARD_LABEL_SIZE = 16;

export function ProofFrames({ entry }: { entry: AnalysisEntry }) {
  const frames = entry.proof_details?.proof_frames ?? [];
  if (frames.length === 0) {
    return <p className={styles.muted}>No board diagrams were recorded for this game.</p>;
  }

  const boardSize = DEFAULT_REPORT_BOARD_SIZE;
  const winner = winnerSide(entry);
  const winningFrame = frames.find((frame) =>
    frame.ply === entry.match_report.move_count && (winner ? frame.side_to_move === winner : frame.label === "winning_ply"));
  const turnFrames = winner
    ? frames.filter((frame) => frame !== winningFrame && sideFromValue(frame.side_to_move) === opponentSide(winner))
    : frames.filter((frame) => frame !== winningFrame);

  return (
    <div className={proofStyles.frames}>
      <ProofLegend />
      {winningFrame && <ProofFrameArticle
        boardSize={boardSize}
        frame={winningFrame}
        boardStatus={`${winningFrame.side_to_move} played the winning move`}
        moveCells={entry.match_report.move_cells}
        title={`Final move · ${winningFrame.ply}`}
        lines={[
          ["Winning move", winningFrame.move_played_notation ?? "Not recorded"],
          ["Result", `${winningFrame.side_to_move} won`],
        ]}
      />}
      {turnFrames.map((defenderFrame) => {
        const attackerFrame = frames.find((frame) => (
          frame.ply === defenderFrame.ply - 1
          && winner != null
          && sideFromValue(frame.side_to_move) === winner
        ));
        const title = attackerFrame
          ? `Moves ${attackerFrame.ply}–${defenderFrame.ply}`
          : `Before move ${defenderFrame.ply}`;
        const lines: Array<[string, string]> = [];
        if (attackerFrame) lines.push(["Attacking move", playedMove(attackerFrame)]);
        lines.push(["Reply", playedMove(defenderFrame)]);
        const decision = winner
          ? perspectiveProofStatusLabel(defenderFrame, winner)
          : proofStatusLabel(defenderFrame.status);
        lines.push(["Before the reply", `${defenderFrame.side_to_move} to move · ${decision}`]);

        return (
          <ProofFrameArticle
            boardSize={boardSize}
            boardStatus={decision}
            extraActual={attackerFrame ? actualMoveFromFrame(attackerFrame) : null}
            frame={defenderFrame}
            key={`${defenderFrame.label}-${defenderFrame.ply}`}
            lines={lines}
            moveCells={entry.match_report.move_cells}
            title={title}
          />
        );
      })}
    </div>
  );
}

function playedMove(frame: ProofFrame): string {
  return `${frame.side_to_move} · ${frame.move_played_notation ?? "Not recorded"}`;
}

function ProofLegend() {
  return (
    <div className={proofStyles.proofLegend} role="group" aria-label="Proof marker legend">
      <div className={proofStyles.proofLegendRow}>
        <LegendRole className={proofStyles.legendWinning} label="immediate win" />
        <LegendRole className={proofStyles.legendThreat} label="immediate threat" />
        <LegendRole className={proofStyles.legendImminent} label="imminent threat" />
        <LegendRole className={proofStyles.legendOffensive} label="counter threat" />
        <LegendRole className={proofStyles.legendCorridorEntry} label="start of the attack" />
      </div>
      <div className={proofStyles.proofLegendRow}>
        <LegendOutcome className={proofStyles.legendImmediateLoss} marker="!" label="immediate loss" />
        <LegendOutcome className={proofStyles.legendForced} marker="L" label="forced loss" />
        <LegendOutcome className={proofStyles.legendForbidden} marker="X" label="forbidden" />
        <LegendOutcome className={proofStyles.legendConfirmed} marker="E" label="confirmed escape" />
        <LegendOutcome className={proofStyles.legendPossible} marker="P" label="possible escape" />
        <LegendOutcome className={proofStyles.legendUnknown} marker="?" label="unknown" />
      </div>
    </div>
  );
}

function LegendRole({ className, label }: { className: string; label: string }) {
  return <span className={`${proofStyles.legendRole} ${className}`}>{label}</span>;
}

function LegendOutcome({ className, marker, label }: { className: string; marker: string; label: string }) {
  return (
    <span className={proofStyles.legendOutcome}>
      <strong className={className}>{marker}</strong> {label}
    </span>
  );
}

function ProofFrameArticle({
  boardSize,
  boardStatus,
  extraActual,
  frame,
  lines,
  moveCells,
  title,
}: {
  boardSize: number;
  boardStatus: string;
  extraActual?: ActualMove | null;
  frame: ProofFrame;
  lines: Array<[string, string]>;
  moveCells: number[];
  title: string;
}) {
  return (
    <article className={`${proofStyles.frame} ${proofStyles.analysisFrame}`} data-ply={frame.ply} tabIndex={0} aria-label={`Proof frame before move ${frame.ply}`}>
      <ProofBoard
        boardSize={boardSize}
        boardStatus={boardStatus}
        extraActual={extraActual}
        frame={frame}
        moveCells={moveCells}
      />
      <div className={proofStyles.proofFrameCopy}>
        <h3>{title}</h3>
        <div className={proofStyles.proofFrameLines}>
          {lines.map(([label, value]) => (
            <div className={proofStyles.proofFrameLine} key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
        <ReplyOutcomes frame={frame} />
      </div>
    </article>
  );
}

function ReplyOutcomes({ frame }: { frame: ProofFrame }) {
  if (frame.reply_outcomes.length === 0) {
    return null;
  }

  return (
    <div className={proofStyles.replyOutcomes}>
      <div className={`${proofStyles.replyOutcomeRow} ${proofStyles.replyOutcomeHeader}`}>
        <span>Move</span>
        <span>Role</span>
        <span>Outcome</span>
      </div>
      {frame.reply_outcomes.map((reply) => (
        <div className={proofStyles.replyOutcomeRow} key={`${reply.notation}-${reply.outcome}`}>
          <strong>{reply.notation}</strong>
          <span>{reply.roles.map(replyRoleLabel).join(", ") || "-"}</span>
          <span>{replyOutcomeLabel(reply.outcome)}</span>
        </div>
      ))}
    </div>
  );
}

function ProofBoard({
  boardSize,
  boardStatus,
  extraActual,
  frame,
  moveCells,
}: {
  boardSize: number;
  boardStatus: string;
  extraActual?: ActualMove | null;
  frame: ProofFrame;
  moveCells: number[];
}) {
  const stones = stonesBeforePly(moveCells, frame.ply);
  const markersByCell = new Map<number, ProofFrame["markers"][number]>();
  for (const marker of frame.markers) {
    const cell = notationToCell(marker.notation, boardSize);
    if (cell != null) {
      markersByCell.set(cell, marker);
    }
  }
  const extraActualCell = extraActual ? notationToCell(extraActual.notation, boardSize) : null;
  return (
    <ReportBoardShell
      ariaLabel={`Analysis board before move ${frame.ply} · ${frame.side_to_move} to move · ${boardStatus}`}
      boardKind="analysis"
      boardSize={boardSize}
      cellSize={ANALYSIS_BOARD_CELL_SIZE}
      labelSize={ANALYSIS_BOARD_LABEL_SIZE}
      renderCell={(cell, notation) => {
        const stone = stones.get(cell);
        const marker = markersByCell.get(cell);
        const label = markerLabel(marker);
        const markerActualSide = marker?.kinds.includes("actual")
          ? sideFromValue(frame.side_to_move)
          : null;
        const actualSide = markerActualSide ?? (extraActualCell === cell ? extraActual?.side ?? null : null);
        const showSolidStone = stone && actualSide == null;
        return (
          <div className={proofCellClassName(marker)} key={cell} data-move={notation}>
            {showSolidStone ? (
              <span
                className={`${styles.proofStone} ${
                  stone === "black" ? styles.proofStoneBlack : styles.proofStoneWhite
                }`}
                role="img"
                aria-label={`${stone} stone at ${notation}`}
              />
            ) : null}
            {actualSide ? (
              <span
                className={`${proofStyles.proofActualStone} ${
                  actualSide === "Black"
                    ? proofStyles.proofActualStoneBlack
                    : proofStyles.proofActualStoneWhite
                }`}
                role="img"
                aria-label={`${actualSide} actual move at ${notation}`}
              />
            ) : null}
            {label ? <span className={proofStyles.proofMarker}>{label}</span> : null}
          </div>
        );
      }}
    />
  );
}

type ProofMarker = ProofFrame["markers"][number];
type Side = "Black" | "White";
type ActualMove = {
  notation: string;
  side: Side;
};

function stonesBeforePly(moveCells: number[], ply: number): Map<number, "black" | "white"> {
  const stones = new Map<number, "black" | "white">();
  const prefixLength = Math.max(0, Math.min(moveCells.length, ply - 1));
  moveCells.slice(0, prefixLength).forEach((cell, index) => {
    stones.set(cell, index % 2 === 0 ? "black" : "white");
  });
  return stones;
}

function notationToCell(notation: string, boardSize: number): number | null {
  const match = /^([A-Z])(\d+)$/.exec(notation.trim().toUpperCase());
  if (!match) {
    return null;
  }
  const col = match[1].charCodeAt(0) - "A".charCodeAt(0);
  const row = Number.parseInt(match[2], 10) - 1;
  if (!Number.isInteger(row) || row < 0 || row >= boardSize || col < 0 || col >= boardSize) {
    return null;
  }
  return row * boardSize + col;
}

function proofCellClassName(marker: ProofMarker | undefined): string {
  const classes = [styles.proofCell];
  if (!marker) {
    return classes.join(" ");
  }
  for (const kind of marker.kinds) {
    const markerClass = markerKindClass(kind);
    if (markerClass) {
      classes.push(markerClass);
    }
  }
  return classes.join(" ");
}

function markerKindClass(kind: string): string | null {
  switch (kind) {
    case "winning":
      return proofStyles.markerWinning;
    case "threat":
      return proofStyles.markerThreat;
    case "imminent_defense":
      return proofStyles.markerImminentDefense;
    case "offensive_counter":
      return proofStyles.markerOffensiveCounter;
    case "winning_evidence":
      return proofStyles.markerWinningEvidence;
    case "threat_evidence":
      return proofStyles.markerThreatEvidence;
    case "imminent_evidence":
      return proofStyles.markerImminentEvidence;
    case "offensive_evidence":
      return proofStyles.markerOffensiveEvidence;
    case "corridor_entry_black":
      return proofStyles.markerCorridorEntryBlack;
    case "corridor_entry_white":
      return proofStyles.markerCorridorEntryWhite;
    case "forbidden":
      return proofStyles.markerForbidden;
    case "forced_loss":
      return proofStyles.markerForcedLoss;
    case "immediate_loss":
      return proofStyles.markerImmediateLoss;
    case "confirmed_escape":
      return proofStyles.markerConfirmedEscape;
    case "possible_escape":
      return proofStyles.markerPossibleEscape;
    case "unknown_outcome":
      return proofStyles.markerUnknownOutcome;
    default:
      return null;
  }
}

function markerLabel(marker: ProofMarker | undefined): string {
  if (!marker || marker.kinds.includes("actual")) {
    return "";
  }
  if (marker.kinds.includes("forbidden")) {
    return "X";
  }
  if (marker.kinds.includes("immediate_loss")) {
    return "!";
  }
  if (marker.kinds.includes("forced_loss")) {
    return "L";
  }
  if (marker.kinds.includes("confirmed_escape")) {
    return "E";
  }
  if (marker.kinds.includes("possible_escape")) {
    return "P";
  }
  if (marker.kinds.includes("unknown_outcome")) {
    return "?";
  }
  if (marker.kinds.includes("threat")) {
    return "L";
  }
  return "";
}

function winnerSide(entry: AnalysisEntry): Side | null {
  if (entry.match_report.result === "black_won") {
    return "Black";
  }
  if (entry.match_report.result === "white_won") {
    return "White";
  }
  return sideFromValue(entry.match_report.winner ?? "");
}

function sideFromValue(value: string): Side | null {
  const normalized = value.trim().toLowerCase();
  if (normalized === "black") {
    return "Black";
  }
  if (normalized === "white") {
    return "White";
  }
  return null;
}

function opponentSide(side: Side): Side {
  return side === "Black" ? "White" : "Black";
}

function actualMoveFromFrame(frame: ProofFrame): ActualMove | null {
  const side = sideFromValue(frame.side_to_move);
  if (!side || !frame.move_played_notation) {
    return null;
  }
  return {
    notation: frame.move_played_notation,
    side,
  };
}

function perspectiveProofStatusLabel(frame: ProofFrame, winner: Side): string {
  const side = sideFromValue(frame.side_to_move);
  if (frame.status === "forced_win") {
    if (!side) return "Forced sequence";
    return side === winner ? "Forced win in this line" : "Forced loss in this line";
  }
  if (frame.status === "escape_found") {
    const confirmed = frame.reply_outcomes.some((reply) => reply.outcome === "confirmed_escape")
      || frame.markers.some((marker) => marker.kinds.includes("confirmed_escape"));
    return side === winner ? "Win not forced" : confirmed ? "Confirmed escape" : "Possible escape";
  }
  return proofStatusLabel(frame.status);
}

function proofStatusLabel(value: string): string {
  return value.replace(/_/g, " ");
}

function replyRoleLabel(value: string): string {
  switch (value) {
    case "immediate_defense":
      return "immediate";
    case "imminent_defense":
      return "imminent";
    case "offensive_counter":
      return "counter";
    case "corridor_entry":
      return "corridor";
    default:
      return value.replace(/_/g, " ");
  }
}

function replyOutcomeLabel(value: string): string {
  return value.replace(/_/g, " ");
}

