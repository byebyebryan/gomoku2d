import { expect, test, type Page } from "@playwright/test";

import { boardRect } from "./helpers/board_geometry.js";
import { seedLocalSavedMatch } from "./helpers/local_history.js";

const DEFAULT_BASE_URL = "http://127.0.0.1:8001";

async function waitForBotReply(page: Page) {
  await expect
    .poll(
      async () => {
        const [moves, status] = await Promise.all([
          page.getByTestId("match-move-count").textContent(),
          page.getByTestId("match-status").textContent(),
        ]);

        return `${moves}|${status}`;
      },
      { timeout: 20_000 },
    )
    .toBe("Move 2|Guest to move");
}

async function seedSmokeReplay(page: Page) {
  await page.goto("/");
  await seedLocalSavedMatch(page, {
    displayName: "Bryan Guest",
    id: "fixture-smoke-replay",
    moves: [
      { col: 7, row: 7 },
      { col: 6, row: 5 },
      { col: 8, row: 7 },
      { col: 6, row: 6 },
      { col: 9, row: 7 },
      { col: 6, row: 7 },
      { col: 0, row: 0 },
      { col: 6, row: 8 },
      { col: 1, row: 0 },
      { col: 6, row: 9 },
    ],
    preferredVariant: "renju",
    savedAt: "2026-04-22T18:30:00.000Z",
    status: "white_won",
    variant: "renju",
  });
}

test("published static report routes render their current artifacts", async ({ page }) => {
  const botJson = await page.request.head("/bot-report/report.json");
  expect(botJson.status()).toBe(200);

  const analysisJson = await page.request.head("/analysis-report/report.json");
  expect(analysisJson.status()).toBe(200);

  await page.goto("/lab/");
  await expect(page).toHaveTitle("Rankings | Bot lab | Gomoku2D");
  await expect(page.getByRole("heading", { name: "Inside the bot lab" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Compare v0.6.5 with the November 20 candidate for v0.7.0", exact: true }),
  ).toHaveAttribute("href", /v0_7_refinement_plan\.md#bot-and-analysis-baseline$/);
  await expect(page.getByRole("link", { name: "Ranking", exact:true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Search", exact:true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Analysis", exact:true })).toBeVisible();
  const resultsSection = page.locator('section[data-view="ranking"]');
  await expect(resultsSection.getByText(/ranked the bots by their average rating/)).toBeVisible();
  await resultsSection.locator("summary").first().click();
  await expect(resultsSection.locator("details details summary").first()).toBeVisible();
  const reportScroller = page.locator(".dev-page");
  await expect
    .poll(async () =>
      reportScroller.evaluate((node) => node.scrollHeight > node.clientHeight)
    )
    .toBe(true);
  await reportScroller.evaluate((node) => {
    node.scrollTop = 1200;
  });
  await expect
    .poll(async () => reportScroller.evaluate((node) => node.scrollTop))
    .toBeGreaterThan(0);
  await reportScroller.evaluate((node) => {
    node.scrollTop = 0;
  });

  await page.getByRole("link", { name: "Analysis", exact:true }).click();
  await expect(page).toHaveURL(/\/lab\/\?tab=analysis$/);
  await expect(page).toHaveTitle("Analysis | Bot lab | Gomoku2D");
  await expect(page.getByText("Easy").first()).toBeVisible();
  await expect(page.locator("[data-proof-board='analysis']")).toHaveCount(0);
  const analysis = page.locator("[data-view='analysis']");
  await analysis.locator("summary").first().click();
  await expect(analysis.getByText("Game 65")).toBeVisible();
  await analysis.locator("summary", { hasText: "Game 65" }).click();
  await expect(analysis.locator("[data-proof-board='analysis']").first()).toBeVisible();

  await page.goto("/lab/?tab=search");
  await expect(page).toHaveURL(/\/lab\/\?tab=search$/);
  await expect(page).toHaveTitle("Search time | Bot lab | Gomoku2D");
});

test("published visual design route renders manifest-driven assets", async ({ page }) => {
  const manifest = await page.request.head("/assets/asset_manifest.json");
  expect(manifest.status()).toBe(200);

  await page.goto("/visuals/");
  await expect(page).toHaveTitle("Visual design | Gomoku2D");
  await expect(page.getByRole("heading", { level: 1, name: "How the board is drawn" })).toBeVisible();
  await expect(page.getByRole("link", { name: "style", exact:true })).toBeVisible();
  await expect(page.getByRole("link", { name: "sprites", exact:true })).toBeVisible();
  await expect(page.getByRole("link", { name: "icons", exact:true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Fonts" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Inventory" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Colors and their roles" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Primary" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Type for labels and moves" })).toBeVisible();
  await expect(page.getByText("五子棋", { exact: true })).toHaveAttribute("lang", "zh-Hans");
  await expect(page.getByText("中文", { exact: true })).toHaveAttribute("lang", "zh-Hans");
  await expect(page.getByText("白棋有必胜走法", { exact: true })).toHaveAttribute("lang", "zh-Hans");

  await page.getByRole("link", { name: "sprites", exact:true }).click();
  await expect(page.getByRole("button", { name: "pointer-idle-blocked", exact:true })).toBeVisible();
  await page.getByRole("button", { name: "Play animation", exact:true }).click();
  await page.getByRole("button", { name: "Pause animation", exact:true }).click();
  await expect(page.getByRole("button", { name: "Play animation", exact:true })).toBeVisible();

  await page.getByRole("link", { name: "icons", exact:true }).click();
  await expect(page.getByRole("button", { name: "Home", exact:true })).toBeVisible();
});

test("rules explanation route renders inside the app shell", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Rules" })).toHaveAttribute("href", "/rules/");
  await expect(page.getByRole("link", { name: "Guide" })).toHaveAttribute("href", "/guide/");
  await expect(page.getByRole("link", { name: "Dev site", exact: true })).toHaveAttribute("href", "/dev/");
  await expect(page.getByRole("link", { name: "Visual design" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "UI design", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Bot lab" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "About" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Analysis" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Bots" })).toHaveCount(0);

  await page.getByRole("link", { name: "Dev site", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Inside Gomoku2D", exact: true })).toBeVisible();
  await expect(page.locator(".dev-feature h2")).toHaveText(["Visual design", "UI design", "Bot lab"]);

  await page.goto("/rules/");
  await expect(page).toHaveTitle("Rules | Gomoku2D");
  await expect(page.getByRole("heading", { level: 1, name: "Rules" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Four black stones in a row, a forbidden gap, then one more black stone." })).toBeVisible();
  await expect(page.getByText("Double-three", { exact: true })).toBeVisible();
  await expect(page.getByText(/Black wins with exactly five/)).toBeVisible();
  await expect(page.getByText(/Gomoku2D blocks forbidden moves/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "4+3 combo" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Trap" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Only real threats count." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Blocked branch" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Forbidden continuation" })).toBeVisible();
});

test("guide route explains threat vocabulary inside the app shell", async ({ page }) => {
  await page.goto("/guide/");
  await expect(page).toHaveTitle("Guide | Gomoku2D");
  await expect(page.getByRole("heading", { level: 1, name: "Guide" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Can your opponent win next move?" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Immediate threat" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Imminent threat" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Counter threat" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Two threats in one move" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "4+4 combo" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "4+3 combo", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Build a combo" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "3. Two threats at once", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Where did the game turn?" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Combo onset" })).toBeVisible();
});

test("profile and replay analysis boot without requiring cloud configuration", async ({ page }) => {
  await page.goto("/profile");
  await expect(page).toHaveTitle("Profile | Gomoku2D");
  await expect(page.getByRole("heading", { name: "Profile", exact: true })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Name" })).toBeVisible();

  const signIn = page.getByRole("button", { name: "Sign in" });
  if (await signIn.count()) {
    await expect(signIn).toBeVisible();
    if (await signIn.isDisabled()) {
      await expect(page.getByText("Cloud sync unavailable.")).toBeVisible();
    }
  }

  await seedSmokeReplay(page);
  await page.goto("/replay/fixture-smoke-replay");
  await expect(page).toHaveTitle("Replay Analysis | Gomoku2D");
  await expect(page.getByRole("heading", { name: "Replay" })).toBeVisible();
  await expect(page.getByTestId("replay-rule")).toHaveText("Renju");
  await expect(page.getByTestId("replay-move-count")).toHaveText("Move 10 / 10");
  await expect(page.getByTestId("replay-analysis-status")).toHaveText("White wins");
  await expect(page.getByTestId("replay-analysis-detail")).not.toHaveText(/Analyzing|Checking/, { timeout: 15_000 });
});

test("home boot and local bot match smoke flow", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle("Gomoku2D — An old favorite, built properly.");
  await expect(page.getByRole("heading", { name: "Gomoku2D" })).toBeVisible();
  await expect(page.getByText("An old favorite, built properly.")).toBeVisible();

  await page.getByRole("link", { name: "Play" }).click();

  await expect(page).toHaveTitle("Local game | Gomoku2D");
  await expect(page.getByRole("heading", { name: "Local game" })).toBeVisible();
  await expect(page.getByTestId("match-move-count")).toHaveText("Move 0");
  await expect(page.getByTestId("match-rule")).toHaveText("Freestyle");
  await expect(page.getByTestId("match-status")).toHaveText("Guest to move");
  await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();

  const canvas = page.locator("canvas").first();
  await expect(canvas).toBeVisible();

  const box = await canvas.boundingBox();
  if (!box) {
    throw new Error("board canvas did not report a bounding box");
  }

  await canvas.click({
    position: {
      x: box.width / 2,
      y: box.height / 2,
    },
  });

  await waitForBotReply(page);
  await expect(page.getByRole("button", { name: "Undo" })).toBeEnabled();

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByTestId("match-move-count")).toHaveText("Move 0");
  await expect(page.getByTestId("match-status")).toHaveText("Guest to move");
  await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();

  await canvas.click({
    position: {
      x: box.width / 2,
      y: box.height / 2,
    },
  });

  await waitForBotReply(page);

  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveTitle("Settings | Gomoku2D");
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await page.getByRole("button", { name: "Renju" }).click();
  await expect(page.getByText("Changes for the next game")).toBeVisible();

  await page.getByRole("link", { name: "Back to game" }).first().click();
  await expect(page).toHaveTitle("Local game | Gomoku2D");
  await expect(page.getByRole("heading", { name: "Local game" })).toBeVisible();
  await expect(page.getByTestId("match-rule")).toHaveText("Freestyle");
  await expect(page.getByText("Next game · Renju · Normal")).toBeVisible();

  await page.getByRole("link", { name: "Settings" }).click();
  const startNew = page.getByRole("button", { name: "New game" });
  const cancelRestart = page.waitForEvent("dialog");
  const canceledStart = startNew.click();
  await (await cancelRestart).dismiss();
  await canceledStart;
  await expect(page.getByText("Changes for the next game")).toBeVisible();
  await page.getByRole("link", { name: "Back to game" }).first().click();
  await expect(page.getByTestId("match-move-count")).toHaveText("Move 2");
  await expect(page.getByTestId("match-rule")).toHaveText("Freestyle");

  await page.getByRole("link", { name: "Settings" }).click();
  const confirmRestart = page.waitForEvent("dialog");
  const confirmedStart = startNew.click();
  await (await confirmRestart).accept();
  await confirmedStart;
  await expect(page.getByTestId("match-move-count")).toHaveText("Move 0");
  await expect(page.getByTestId("match-rule")).toHaveText("Renju");

  await page.getByRole("link", { name: "Settings" }).click();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Renju Normal Bot" })).toBeVisible();

  await page.getByRole("link", { name: "Play", exact: true }).click();
  await expect(page.getByTestId("match-move-count")).toHaveText("Move 0");
  await expect(page.getByTestId("match-rule")).toHaveText("Renju");

  const renjuBox = await canvas.boundingBox();
  if (!renjuBox) {
    throw new Error("board canvas did not report a bounding box after settings restart");
  }

  await canvas.click({
    position: {
      x: renjuBox.width / 2,
      y: renjuBox.height / 2,
    },
  });

  await waitForBotReply(page);
});

test("local match keeps the board frame stable with the compact HUD", async ({ page }) => {
  await page.goto("/match/local");

  await expect(page.getByRole("heading", { name: "Local game" })).toBeVisible();

  const metrics = await page.evaluate(() => {
    const frame = document.querySelector('[class*="frame"]');
    const hud = document.querySelector('[class*="hud"]');

    if (!frame || !hud) {
      return null;
    }

    const frameBox = frame.getBoundingClientRect();

    return {
      frameHeight: frameBox.height,
      hudClientHeight: (hud as HTMLElement).clientHeight,
      hudScrollHeight: (hud as HTMLElement).scrollHeight,
      pageClientHeight: document.documentElement.clientHeight,
      pageHeight: document.documentElement.scrollHeight,
    };
  });

  expect(metrics).not.toBeNull();
  expect(metrics!.frameHeight).toBeGreaterThan(400);
  expect(metrics!.pageHeight - metrics!.pageClientHeight).toBeLessThanOrEqual(2);
  expect(metrics!.hudScrollHeight - metrics!.hudClientHeight).toBeLessThanOrEqual(2);
});

test("desktop local match rail keeps compact section and player spacing", async ({ page }) => {
  await page.goto("/match/local");

  await expect(page.getByRole("heading", { name: "Local game" })).toBeVisible();

  const metrics = await page.evaluate(() => {
    const statusSection = document.querySelector('[class*="statusSection"]');
    const matchSection = document.querySelector('[class*="matchSection"]');
    const actionSection = document.querySelector('[class*="actionSection"]');
    const metaRows = document.querySelector('[class*="metaRows"]');
    const playerRows = document.querySelector('[class*="playerRows"]');
    const playerRow = document.querySelector('[data-testid^="player-row-"]');
    const matchActions = document.querySelector('[class*="matchActions"]');

    if (
      !statusSection ||
      !matchSection ||
      !actionSection ||
      !metaRows ||
      !playerRows ||
      !playerRow ||
      !matchActions
    ) {
      return null;
    }

    const statusStyle = window.getComputedStyle(statusSection);
    const matchStyle = window.getComputedStyle(matchSection);
    const actionStyle = window.getComputedStyle(actionSection);
    const metaRowsStyle = window.getComputedStyle(metaRows);
    const playerRowsStyle = window.getComputedStyle(playerRows);
    const playerRowStyle = window.getComputedStyle(playerRow);
    const matchActionsStyle = window.getComputedStyle(matchActions);

    return {
      actionSectionGap: actionStyle.gap,
      matchActionsGap: matchActionsStyle.gap,
      matchSectionGap: matchStyle.gap,
      matchSectionPaddingTop: matchStyle.paddingTop,
      metaRowsGap: metaRowsStyle.gap,
      playerRowPaddingTop: playerRowStyle.paddingTop,
      playerRowsGap: playerRowsStyle.gap,
      playerRowsPaddingTop: playerRowsStyle.paddingTop,
      statusSectionGap: statusStyle.gap,
      statusSectionPaddingTop: statusStyle.paddingTop,
    };
  });

  expect(metrics).not.toBeNull();
  expect(metrics!.statusSectionGap).toBe("12px");
  expect(metrics!.statusSectionPaddingTop).toBe("16px");
  expect(metrics!.matchSectionGap).toBe("12px");
  expect(metrics!.matchSectionPaddingTop).toBe("16px");
  expect(metrics!.metaRowsGap).toBe("8px");
  expect(metrics!.playerRowsGap).toBe("8px");
  expect(metrics!.playerRowsPaddingTop).toBe("8px");
  expect(metrics!.playerRowPaddingTop).toBe("10px");
  expect(metrics!.actionSectionGap).toBe("12px");
  expect(metrics!.matchActionsGap).toBe("8px");
});

test("direct entry to the local match route loads the app", async ({ page }) => {
  await page.goto("/match/local");

  await expect(page.getByRole("heading", { name: "Local game" })).toBeVisible();
  await expect(page.getByTestId("match-rule")).toHaveText("Freestyle");
  const canvas = page.locator("canvas").first();
  await expect(canvas).toBeVisible();

  const viewport = canvas.locator("xpath=..");
  await expect
    .poll(async () => {
      const [canvasBox, viewportBox] = await Promise.all([
        canvas.boundingBox(),
        viewport.boundingBox(),
      ]);

      if (!canvasBox || !viewportBox) {
        return 0;
      }

      return Math.min(
        canvasBox.width / viewportBox.width,
        canvasBox.height / viewportBox.height,
      );
    })
    .toBeGreaterThan(0.98);
});

test("portrait local match keeps the board frame tight while allowing page scroll", async ({ page }) => {
  await page.setViewportSize({ width: 430, height: 760 });
  await page.goto("/match/local");

  await expect(page.getByRole("heading", { name: "Local game" })).toBeVisible();

  const ratios = await page.evaluate(() => {
    const header = document.querySelector("header");
    const layout = document.querySelector('[class*="layout"]');
    const boardPanel = document.querySelector('[class*="boardPanel"]');
    const playerRows = document.querySelector('[class*="playerRows"]');
    const matchActions = document.querySelector('[class*="matchActions"]');
    const statusSection = document.querySelector('[class*="statusSection"]');
    const matchLabel = document.querySelector('[class*="matchLabel"]');
    const headerActions = document.querySelector('[class*="headerActions"]');
    const frame = document.querySelector('[class*="frame"]');
    const viewport = document.querySelector('[class*="viewport"]');
    const canvas = document.querySelector("canvas");

    if (
      !header ||
      !layout ||
      !boardPanel ||
      !playerRows ||
      !matchActions ||
      !statusSection ||
      !matchLabel ||
      !headerActions ||
      !frame ||
      !viewport ||
      !canvas
    ) {
      return null;
    }

    const layoutBox = layout.getBoundingClientRect();
    const boardPanelBox = boardPanel.getBoundingClientRect();
    const playerRowsBox = playerRows.getBoundingClientRect();
    const matchActionsBox = matchActions.getBoundingClientRect();
    const headerBox = header.getBoundingClientRect();
    const actionButtons = Array.from(headerActions.querySelectorAll("a,button"));
    const headerLabels = Array.from(headerActions.querySelectorAll('[class*="uiActionLabel"]'));
    const frameBox = frame.getBoundingClientRect();
    const viewportBox = viewport.getBoundingClientRect();
    const canvasBox = canvas.getBoundingClientRect();

    return {
      actionRows: new Set(
        actionButtons.map((button) => Math.round((button as HTMLElement).getBoundingClientRect().top)),
      ).size,
      boardToLayoutWidth: boardPanelBox.width / layoutBox.width,
      boardFitsLayout: boardPanelBox.right <= layoutBox.right + 1,
      boardPanelWidth: boardPanelBox.width,
      headerFitsLayout: headerBox.right <= document.documentElement.clientWidth + 1,
      layoutOverflowY: window.getComputedStyle(layout).overflowY,
      matchLabelHidden: window.getComputedStyle(matchLabel).display === "none",
      headerLabelsHidden: headerLabels.every((label) => window.getComputedStyle(label).display === "none"),
      playerRowsGap: boardPanelBox.top - playerRowsBox.bottom,
      playerRowsFitLayout: playerRowsBox.right <= layoutBox.right + 1,
      actionGap: matchActionsBox.top - boardPanelBox.bottom,
      pageScrollRange: document.documentElement.scrollHeight - document.documentElement.clientHeight,
      statusHidden: window.getComputedStyle(statusSection).display === "none",
      canvasToFrame: Math.min(
        canvasBox.width / frameBox.width,
        canvasBox.height / frameBox.height,
      ),
      viewportToFrame: Math.min(
        viewportBox.width / frameBox.width,
        viewportBox.height / frameBox.height,
      ),
      squareDelta: Math.abs(canvasBox.width - canvasBox.height),
    };
  });

  expect(ratios).not.toBeNull();
  expect(ratios!.actionRows).toBe(1);
  expect(ratios!.boardToLayoutWidth).toBeGreaterThan(0.98);
  expect(ratios!.boardPanelWidth).toBeLessThanOrEqual(430);
  expect(ratios!.boardFitsLayout).toBe(true);
  expect(ratios!.headerFitsLayout).toBe(true);
  expect(ratios!.layoutOverflowY).toBe("visible");
  expect(ratios!.matchLabelHidden).toBe(true);
  expect(ratios!.headerLabelsHidden).toBe(true);
  expect(ratios!.playerRowsGap).toBeGreaterThanOrEqual(8);
  expect(ratios!.playerRowsFitLayout).toBe(true);
  expect(ratios!.actionGap).toBeGreaterThanOrEqual(8);
  expect(ratios!.pageScrollRange).toBeGreaterThanOrEqual(0);
  expect(ratios!.statusHidden).toBe(true);
  expect(ratios!.canvasToFrame).toBeGreaterThan(0.9);
  expect(ratios!.viewportToFrame).toBeGreaterThan(0.9);
  expect(ratios!.squareDelta).toBeLessThanOrEqual(1);

  await page.evaluate(() => window.scrollTo(0, 200));
  await page.waitForTimeout(50);
  if (ratios!.pageScrollRange > 2) {
    await expect.poll(async () => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  } else {
    await expect.poll(async () => page.evaluate(() => window.scrollY)).toBe(0);
  }
});

// Move the board one intersection without changing its dimensions, as a
// wrapping header might. Input must use the new origin on the very next event.
async function moveBoardBelowHeader(page: Page) {
  return page.locator("canvas").first().evaluate((canvas) => {
    const before = canvas.getBoundingClientRect();
    const header = document.querySelector<HTMLElement>("main > header")!;
    header.style.marginBottom = `${before.height / 15}px`;
    const { x, y, width, height } = canvas.getBoundingClientRect();
    if (Math.abs(y - before.y - height / 15) > 1) throw new Error("Board did not move one row");
    return { x, y, width, height };
  });
}

test("portrait touch input uses Place instead of auto-placing on release", async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? DEFAULT_BASE_URL,
    hasTouch: true,
    viewport: { width: 430, height: 760 },
  });
  const page = await context.newPage();

  try {
    await page.goto("/match/local");

    await expect(page.getByRole("heading", { name: "Local game" })).toBeVisible();

    const placeButton = page.getByRole("button", { name: "Place" });
    await expect(placeButton).toBeDisabled();

    const [x, y, width, height] = await boardRect(page);
    await page.touchscreen.tap(x + width / 2, y + height / 2);
    await page.waitForTimeout(150);

    await expect(page.getByTestId("match-move-count")).toHaveText("Move 0");
    await expect(placeButton).toBeEnabled();

    await page.getByRole("button", { name: "New game" }).click();
    await expect(page.getByTestId("match-move-count")).toHaveText("Move 0");
    await expect(placeButton).toBeDisabled();

    const box = await moveBoardBelowHeader(page);
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect(placeButton).toBeEnabled();

    await placeButton.click();
    await waitForBotReply(page);
    await expect(page.getByRole("gridcell", { name: /^H8: Black stone/ })).toHaveCount(1);
    await expect(placeButton).toBeDisabled();

    await page.touchscreen.tap(box.x + box.width * 0.1, box.y + box.height * 0.1);
    await expect(placeButton).toBeEnabled();
    const cancelRestart = page.waitForEvent("dialog");
    const restart = page.getByRole("button", { name: "New game" }).click();
    await (await cancelRestart).dismiss();
    await restart;
    await expect(page.getByTestId("match-move-count")).toHaveText("Move 2");
    await expect(placeButton).toBeEnabled();
  } finally {
    await context.close();
  }
});

test("narrow non-touch portrait keeps direct click placement without Place mode", async ({ page }) => {
  await page.setViewportSize({ width: 430, height: 760 });
  await page.goto("/match/local");

  await expect(page.getByRole("heading", { name: "Local game" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Place" })).toHaveCount(0);

  const box = await moveBoardBelowHeader(page);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await waitForBotReply(page);
  await expect(page.getByRole("gridcell", { name: /^H8: Black stone/ })).toHaveCount(1);
});

test("the canvas and keyboard follow the viewport through portrait and landscape", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto("/match/local");
  await expect(page.getByRole("heading", { name: "Local game" })).toBeVisible();

  const initial = await boardRect(page);
  for (const [width, height] of [[430, 932], [932, 430], [1200, 800]]) {
    await page.setViewportSize({ width, height });
    const rect = await boardRect(page);
    if (width === 1200) expect(rect).toEqual(initial);
    else expect(rect[2]).toBeLessThan(initial[2]);
  }
});

for (const [width, height, language, zoom] of [
  [568, 320, "en", 100], [667, 375, "zh-Hans", 100],
  [812, 375, "en", 200], [844, 390, "zh-Hans", 200],
] as const) {
  test(`landscape phone settings scroll to the last preset in ${language} at ${zoom}%`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/settings/");
    if (language === "zh-Hans") await page.getByRole("button", { name: "中文" }).click();
    if (zoom !== 100) await page.evaluate((size) => { document.documentElement.style.fontSize = `${size}%`; }, zoom);
    const preset = page.getByRole("button", { name: language === "zh-Hans" ? /^自定义/ : /^Custom/ });
    await expect(preset).toBeVisible();
    await expect(preset).not.toBeInViewport();
    // Clicking a locator would scroll even an overflow-hidden ancestor.
    await page.mouse.move(width / 2, height - 48);
    await expect(async () => {
      await page.mouse.wheel(0, height);
      await expect(preset).toBeInViewport({ ratio: 1, timeout: 250 });
    }).toPass({ intervals: [50], timeout: 5000 });
    await preset.click();
    await expect(preset).toHaveAttribute("aria-pressed", "true");
  });
}
