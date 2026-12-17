import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";

import { Board } from "../components/Board/Board";
import { applyWasmMove, createWasmBoard } from "../core/wasm_bridge";
import type { CellPosition } from "../game/types";
import { RulesRoute } from "./RulesRoute";

vi.mock("../components/Board/Board", () => ({ Board: vi.fn(() => null) }));

it("shows reachable Renju positions and marks legal and forbidden moves at the correct edge", () => {
  render(<MemoryRouter><RulesRoute /></MemoryRouter>);
  let checked = 0;
  for (const [{ model }] of vi.mocked(Board).mock.calls) {
    const forbidden = model.forbiddenMoves[0];
    const move = forbidden ?? model.overlays.find(({ kind }) => kind === "hint" || kind === "analysis")?.cell;
    if (!move) continue;

    // Replay the cropped top-left corner on a real board. Put omitted White
    // moves far from the diagram so they do not block any illustrated threat.
    const stones: [CellPosition[], CellPosition[]] = [[], []];
    model.position.cells.forEach((line, row) => line.forEach((stone, col) => {
      if (stone !== null) stones[stone].push({ row, col });
    }));
    const [black, white] = stones;
    const board = createWasmBoard("renju");
    try {
      // Build toward the top row to avoid playing the forbidden extension early.
      for (const [index, stone] of black.reverse().entries()) {
        const reply = white[index] ?? { row: 14, col: 2 * (index - white.length) };
        for (const { row, col } of [stone, reply]) {
          expect(applyWasmMove(board, row, col).result).toBe("ongoing");
        }
      }
      expect(board.isLegal(move.row, move.col)).toBe(!forbidden);
      checked++;
    } finally {
      board.free();
    }
  }
  expect(checked).toBe(8);
});
