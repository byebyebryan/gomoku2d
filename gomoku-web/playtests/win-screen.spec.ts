import { expect, test } from "@playwright/test";

import { languagePicker } from "./helpers/language.js";
import { seedLocalSavedMatch } from "./helpers/local_history.js";

function moveCount(value: string | null): number {
  const match = value?.match(/\d+/);
  return match ? Number(match[0]) : NaN;
}

function boardClickPosition(box: { width: number; height: number }, row: number, col: number) {
  const boardSize = 15;
  const cellSize = Math.min(box.width / boardSize, box.height / boardSize);
  const boardHeight = boardSize * cellSize;
  const originX = (box.width - (boardSize - 1) * cellSize) / 2;
  const originY = (box.height - boardHeight) / 2 + cellSize / 2;

  return {
    x: originX + col * cellSize,
    y: originY + row * cellSize,
  };
}

test("finished board click advances to the next round with swapped colors", async ({ page }) => {
  await page.goto("/profile");
  await seedLocalSavedMatch(page, {
    displayName: "Guest",
    id: "fixture-next-round-source",
    moves: [
      { col: 7, row: 7 },
      { col: 0, row: 0 },
      { col: 8, row: 7 },
      { col: 0, row: 1 },
      { col: 9, row: 7 },
      { col: 0, row: 2 },
      { col: 10, row: 7 },
      { col: 0, row: 3 },
      { col: 11, row: 7 },
    ],
    preferredVariant: "freestyle",
    savedAt: "2026-05-18T05:00:00.000Z",
    status: "black_won",
    variant: "freestyle",
  });

  await page.goto("/replay/fixture-next-round-source");
  await expect(page.getByRole("heading", { name: "Replay" })).toBeVisible();
  await page.getByRole("button", { name: "Back 1 move" }).click();
  await expect(page.getByTestId("replay-move-count")).toHaveText("Move 8 / 9");
  await page.getByRole("button", { name: "Play from here" }).click();
  await expect(page.getByRole("heading", { name: "Local game" })).toBeVisible();

  await page.getByRole("link", { name: "Back to replay", exact: true }).press("Enter");
  await expect(page.getByRole("heading", { name: "Replay Analysis" })).toBeFocused();
  await expect(page.getByTestId("replay-move-count")).toHaveText("Move 8 / 9");
  await page.goBack();
  await expect(page.getByTestId("match-move-count")).toHaveText("Move 8");

  const canvas = page.locator("canvas").first();
  await expect(canvas).toBeVisible();

  const box = await canvas.boundingBox();
  if (!box) {
    throw new Error("board canvas did not report a bounding box");
  }

  const beforeCount = moveCount(await page.getByTestId("match-move-count").textContent());
  await canvas.click({ position: boardClickPosition(box, 7, 11) });
  await expect
    .poll(async () => moveCount(await page.getByTestId("match-move-count").textContent()), {
      timeout: 15_000,
    })
    .toBeGreaterThan(beforeCount);
  await expect(page.getByTestId("match-status")).toHaveText("Guest wins");

  const position = boardClickPosition(box, 7, 7);
  await canvas.click({ button: "right", position });
  await expect(page.getByTestId("match-status")).toHaveText("Guest wins");
  await canvas.click({ position });

  await expect(page.getByTestId("player-row-black")).toContainText("Normal Bot");
  await expect(page.getByTestId("player-row-white")).toContainText("Guest");
  await expect(page.getByTestId("player-row-black").getByRole("img", { name: "Bot" })).toBeVisible();
  await expect(page.getByTestId("player-row-white").getByRole("img", { name: "Player" })).toBeVisible();
  await expect(page.getByTestId("match-move-count")).toHaveText(/^Move [01]$/);
  await expect(page.getByRole("link", { name: "Back to replay", exact: true })).toHaveCount(0);
});

test("a draw can be replayed, continued and finished without promising an analysis", async ({ page }) => {
  await page.goto("/");
  // Alternating pairs avoid a five on any row, column or diagonal.
  const black: Array<{ row: number; col: number }> = [];
  const white: typeof black = [];
  for (let row = 0; row < 15; row++) {
    for (let col = 0; col < 15; col++) {
      const side = (row + Math.floor(col / 2)) % 2 === 0 ? black : white;
      side.push({ row, col });
    }
  }
  const moves = black.flatMap((cell, i) => white[i] ? [cell, white[i]] : [cell]);
  await seedLocalSavedMatch(page, {
    displayName: "Guest",
    id: "fixture-draw",
    moves,
    preferredVariant: "freestyle",
    savedAt: "2026-05-18T05:00:00.000Z",
    status: "draw",
    variant: "freestyle",
  });
  await page.goto("/replay/fixture-draw");
  const status = page.getByTestId("replay-analysis-status");
  await expect(status).toHaveText("Draw");
  await languagePicker(page).selectOption({ label: "中文" });
  await expect(status).toHaveText("和棋");
  await expect(page.getByRole("button", { name: "从这里接着下" })).toBeDisabled();
  await expect(page.getByTestId("replay-analysis-detail")).toHaveText("只分析分出胜负的对局。");
  await languagePicker(page).selectOption({ label: "English" });
  const play = page.getByRole("button", { name: "Play from here" });
  await expect(play).toBeDisabled();
  await expect(play).toHaveAccessibleDescription("Go back a move to play from here.");
  await page.getByRole("button", { name: "Back 1 move" }).click();
  await expect(status).toHaveText("Black to move");
  await play.click();
  await expect(page.getByTestId("match-move-count")).toHaveText("Move 224");
  const lastCell = page.getByRole("gridcell", { name: /: empty/ });
  await expect(lastCell).toBeEnabled();
  await lastCell.press("Enter");
  await expect(page.getByTestId("match-status")).toHaveText("Draw");
  await expect(page.getByRole("button", { name: "Next round" })).toHaveAccessibleDescription("Swap colors and play again.");
  await page.getByRole("link", { name: "Replay", exact: true }).click();
  await expect(status).toHaveText("Draw");
  await expect(page.getByTestId("replay-move-count")).toHaveText("Move 225 / 225");
});

test.describe("compact touch finish", () => {
  test.use({ hasTouch: true });

  for (const { width, height, textSize, advance } of [
    { width: 390, height: 844, textSize: "100%", advance: "button" },
    { width: 320, height: 900, textSize: "200%", advance: "mouse" },
  ]) {
    test(`keeps the finished board and its actions at ${width}px and ${textSize} text`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto("/guide/#examples");
      await page.evaluate(async (size) => {
        document.documentElement.style.fontSize = size;
        await document.fonts.ready;
      }, textSize);
      await page.getByRole("link", { name: "Open replay · Find White’s winning move", exact: true }).tap();
      await page.getByRole("button", { name: "Back 1 move", exact: true }).tap();
      await page.getByRole("button", { name: "Play from here", exact: true }).tap();
      await expect(page.getByTestId("match-move-count")).toHaveText("Move 27");

      const place = page.getByRole("button", { name: "Place", exact: true });
      await expect(place).toBeDisabled();
      const beforeOverflow = await page.evaluate(() => (
        document.documentElement.scrollWidth - document.documentElement.clientWidth
      ));
      const canvas = page.locator("canvas").first();
      await expect(canvas).toBeVisible();
      const box = await canvas.boundingBox();
      if (!box) {
        throw new Error("board canvas did not report a bounding box");
      }
      await canvas.tap({ position: boardClickPosition(box, 10, 5) });
      await expect(place).toBeEnabled();
      await place.tap();

      const analyze = page.getByRole("link", { name: "Analyze", exact: true });
      const nextRound = page.getByRole("button", { name: "Next round", exact: true });
      await expect(analyze).toBeVisible();
      await expect(nextRound.getByText("Next round", { exact: true })).toBeVisible();
      const result = page.getByTestId("match-status");
      await expect(result).toBeVisible();
      await expect(result).toHaveText("Guest wins");
      await expect(page.getByTestId("match-move-count")).toHaveText("Move 28");
      await expect(page.getByTestId("player-row-white")).toContainText("Guest");
      const layout = await analyze.evaluate((link) => ({
        viewport: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
        analyzeLeft: link.getBoundingClientRect().left + window.scrollX,
        analyzeRight: link.getBoundingClientRect().right + window.scrollX,
      }));
      expect(layout.scrollWidth).toBeLessThanOrEqual(layout.viewport + 1);
      expect(beforeOverflow).toBeLessThanOrEqual(1);
      expect(layout.analyzeLeft).toBeGreaterThanOrEqual(0);
      expect(layout.analyzeRight).toBeLessThanOrEqual(layout.viewport);
      await expect(place).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeDisabled();

      await canvas.tap({ position: boardClickPosition(box, 7, 7) });
      await expect(result).toHaveText("Guest wins");
      await expect(page.getByTestId("match-move-count")).toHaveText("Move 28");
      const point = await canvas.boundingBox();
      if (!point) throw new Error("finished canvas did not report a bounding box");
      const pen = { pointerType: "pen", isPrimary: true, button: 0, pointerId: 5,
        clientX: point.x + point.width / 2, clientY: point.y + point.height / 2 };
      await canvas.dispatchEvent("pointerdown", pen);
      await canvas.dispatchEvent("pointerup", pen);
      await expect(result).toHaveText("Guest wins");

      await page.getByRole("link", { name: "Back to replay", exact: true }).tap();
      await expect(page.getByTestId("replay-move-count")).toHaveText("Move 27 / 28");
      await expect(page.getByRole("button", { name: "Resume game", exact: true })).toHaveCount(0);
      await page.goBack();
      await analyze.tap();
      await expect(page.getByTestId("replay-move-count")).toHaveText("Move 28 / 28");
      await page.goBack();
      if (advance === "button") {
        await nextRound.tap();
      } else {
        // A mouse on a touch-capable device can advance without placing an opening stone.
        await canvas.click({ position: boardClickPosition(box, 7, 7) });
      }
      await expect(page.getByTestId("match-move-count")).toHaveText("Move 0");
      await expect(page.getByTestId("player-row-black")).toContainText("Guest");
      await expect(page.getByTestId("player-row-white")).toContainText("Normal Bot");
    });
  }
});
