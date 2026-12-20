import { BOARD_SIZE } from "../board/constants";
import type { GameVariant } from "../core/bot_protocol";
import type { CellPosition, CellStone, MatchMove, MatchStatus } from "../game/types";
import {
  movesFromMoveCells,
  type SavedMatchPlayer,
  type SavedMatchV2,
} from "../match/saved_match";

export interface LocalReplayFrame {
  cells: CellStone[][];
  currentPlayer: 1 | 2;
  lastMove: MatchMove | null;
  moveIndex: number;
  moves: MatchMove[];
  status: MatchStatus;
  winningCells: CellPosition[];
}

export const REPLAY_RESUME_MIN_MOVE_INDEX = 4;

export function shouldShowReplaySequenceNumbers(frame: Pick<LocalReplayFrame, "status">): boolean {
  return frame.status !== "playing";
}

function normalizeUndoFloor(undoFloor: number | undefined, moveCount: number): number {
  if (undoFloor === undefined || !Number.isFinite(undoFloor)) {
    return 0;
  }

  return Math.max(0, Math.min(moveCount, Math.floor(undoFloor)));
}

export function replayUndoFloor(match: Pick<SavedMatchV2, "move_count" | "undo_floor">): number {
  return normalizeUndoFloor(match.undo_floor, match.move_count);
}

export function defaultReplayMoveIndex(totalMoves: number): number {
  return Math.max(0, Math.min(totalMoves, Math.floor(totalMoves)));
}

export function replayPositionLabel(move: number | null | undefined, total: number): string {
  if (move == null || move === total) return "Final board";
  return move === 0 ? "Empty board" : `After move ${move}`;
}

/** Disambiguate identical names within the visible list without exposing storage IDs. */
export function replayRowTitles(
  titles: readonly string[],
  repeatedTitle = (title: string, row: number) => `${title} (row ${row})`,
): string[] {
  return titles.map((title, index) => titles.indexOf(title) === titles.lastIndexOf(title)
    ? title
    : repeatedTitle(title, index + 1));
}

export function previousReplayTurnMoveIndex(moveIndex: number): number {
  return Math.max(0, Math.floor(moveIndex) - 2);
}

export function nextReplayTurnMoveIndex(moveIndex: number, totalMoves: number): number {
  return Math.min(Math.max(0, Math.floor(totalMoves)), Math.floor(moveIndex) + 2);
}

export function firstPlayableReplayPosition(undoFloor: number): number {
  const floor = Number.isFinite(undoFloor) ? Math.floor(undoFloor) : 0;
  return Math.max(REPLAY_RESUME_MIN_MOVE_INDEX, floor);
}

export function canResumeReplay(
  frame: Pick<LocalReplayFrame, "moveIndex" | "status">,
  undoFloor = 0,
): boolean {
  return frame.status === "playing" && frame.moveIndex >= firstPlayableReplayPosition(undoFloor);
}

export function replayResumeUndoFloor(
  match: Pick<SavedMatchV2, "move_count" | "undo_floor">,
  frame: Pick<LocalReplayFrame, "moveIndex">,
): number {
  return Math.max(replayUndoFloor(match), frame.moveIndex);
}

function emptyCells(): CellStone[][] {
  return Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => null),
  );
}

function cloneMoves(moves: MatchMove[]): MatchMove[] {
  return moves.map((move) => ({ ...move }));
}

function clampMoveIndex(moveIndex: number, max: number): number {
  return Math.max(0, Math.min(moveIndex, max));
}

export function replayPlayerName(player: SavedMatchPlayer, localDisplayName: string): string {
  return player.kind === "human" ? localDisplayName : player.display_name;
}

export function variantLabel(variant: GameVariant): string {
  return variant === "renju" ? "Renju" : "Freestyle";
}

export function buildLocalReplayFrame(
  match: SavedMatchV2,
  moveIndex: number,
  winningCellsForMatch: (match: SavedMatchV2) => CellPosition[] = () => [],
): LocalReplayFrame {
  const matchMoves = movesFromMoveCells(match.move_cells);
  const clampedMoveIndex = clampMoveIndex(moveIndex, matchMoves.length);
  const moves = cloneMoves(matchMoves.slice(0, clampedMoveIndex));
  const cells = emptyCells();

  for (const move of moves) {
    cells[move.row][move.col] = move.player === 1 ? 0 : 1;
  }

  const lastMove = moves.length > 0 ? moves[moves.length - 1] : null;
  const atEnd = clampedMoveIndex === matchMoves.length;

  return {
    cells,
    currentPlayer: clampedMoveIndex % 2 === 0 ? 1 : 2,
    lastMove,
    moveIndex: clampedMoveIndex,
    moves,
    status: atEnd ? match.status : "playing",
    winningCells: atEnd ? winningCellsForMatch(match) : [],
  };
}
