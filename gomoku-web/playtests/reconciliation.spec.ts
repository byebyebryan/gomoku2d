import { expect, test } from "@playwright/test";
import { seedLocalSavedMatch } from "./helpers/local_history.js";

const winningMoves = [
  { row: 7, col: 7 }, { row: 0, col: 0 },
  { row: 7, col: 8 }, { row: 1, col: 0 },
  { row: 7, col: 9 }, { row: 2, col: 0 },
  { row: 7, col: 10 }, { row: 3, col: 0 },
  { row: 7, col: 11 },
];

test("reduced motion keeps replay cues visible and still, including a live preference change", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await seedLocalSavedMatch(page, {
    id: "motion-source", displayName: "Guest", moves: winningMoves,
    preferredVariant: "freestyle", variant: "freestyle", status: "black_won", savedAt: "2026-10-15T00:00:00Z",
  });
  await page.goto("/replay/motion-source");
  await expect(page.getByTestId("replay-analysis-status")).toBeVisible();
  await expect(page.getByTestId("replay-analysis-status")).toHaveText("Black wins");
  await expect(page.getByTestId("replay-analysis-detail")).not.toHaveText(/Analyzing|Checking move/);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(100);
  const canvas = page.locator("canvas");
  const still = await canvas.screenshot();
  for (let i = 0; i < 4; i += 1) {
    // Sample across a full one-second cue cycle; the canvas should stay still.
    await page.waitForTimeout(250);
    expect((await canvas.screenshot()).equals(still)).toBe(true);
  }
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect.poll(async () => (await canvas.screenshot()).equals(still)).toBe(false);
});

test("a replay worker startup failure is shown once and a reload restores analysis", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await seedLocalSavedMatch(page, {
    id: "worker-startup", displayName: "Guest", moves: winningMoves,
    preferredVariant: "freestyle", variant: "freestyle", status: "black_won", savedAt: "2026-10-15T00:00:00Z",
  });
  const worker = "**/assets/replay_analysis_worker-*.js";
  await page.route(worker, (route) => route.fulfill({
    contentType: "text/javascript",
    body: 'throw new TypeError("Load failed");',
  }));
  await page.goto("/replay/worker-startup");
  await expect(page.getByText("Analysis failed", { exact: true })).toBeVisible();
  await expect(page.getByTestId("replay-move-count")).toHaveText("Move 9 / 9");
  await page.unroute(worker);
  await page.reload();
  await expect(page.getByTestId("replay-move-count")).toHaveText("Move 9 / 9");
  await expect(page.getByTestId("replay-analysis-detail")).toHaveText("Open four");
  await expect(page.getByTestId("replay-analysis-status")).toHaveText("Black wins");
  expect(errors).toEqual([]);
});

test("only a direct public profile starts the route and decoder before the player shell finishes", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(new URL(request.url()).pathname));
  const route = /\/assets\/PublicPlayerRoute-.*\.js$/;
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Play", exact: true })).toBeVisible();
  expect(requests.filter((path) => route.test(path) || path.endsWith(".wasm"))).toEqual([]);

  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let held = false;
  await page.route("**/assets/PlayerApp-*.js", async (request) => {
    held = true;
    await gate;
    await request.continue();
  });
  requests.length = 0;
  try {
    // An empty player link exercises the route without a live profile read.
    await page.goto("/player/", { waitUntil: "commit" });
    await expect.poll(() => held && requests.some((path) => route.test(path))
      && requests.some((path) => path.endsWith(".wasm"))).toBe(true);
  } finally {
    release();
  }
  await expect(page.getByText("Ask the player for their full profile link.")).toBeVisible();
  expect(requests.filter((path) => route.test(path))).toHaveLength(1);
  expect(requests.filter((path) => path.endsWith(".wasm"))).toHaveLength(1);
});

test("a failed decoder preload wrapper does not block a working public page", async ({ page }) => {
  let blocked = false;
  await page.route("**/assets/portable_replay_codec-*.js", async (request) => {
    const response = await request.fetch();
    // Vite emits a re-export for the dynamic import. Let the real decoder
    // load through the catalog's own static import.
    if (/^export\s*\{[^}]*\}\s*from\s*["']\.\/portable_replay_codec-/.test(await response.text())) {
      blocked = true;
      await request.abort();
    } else {
      await request.fulfill({ response });
    }
  });
  await page.goto("/player/");
  await expect(page.getByText("Ask the player for their full profile link.")).toBeVisible();
  expect(blocked).toBe(true);
});

test("a failed early public page download offers recovery on reload", async ({ page }) => {
  const route = "**/assets/PublicPlayerRoute-*.js";
  await page.route(route, (request) => request.abort());
  await page.goto("/player/");
  await expect(page.getByRole("heading", { name: "Page unavailable" })).toBeVisible();
  await page.unroute(route);
  await page.getByRole("button", { name: "Reload", exact: true }).click();
  await expect(page.getByText("Ask the player for their full profile link.")).toBeVisible();
});

test("a failed player session download recovers on reload", async ({ page }) => {
  // A failed modulepreload can poison WebKit's cache across reloads.
  const session = "**/assets/player-session-*.js";
  await page.route(session, (route) => route.abort());
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Page unavailable" })).toBeVisible();
  await page.unroute(session);
  await page.getByRole("button", { name: "Reload", exact: true }).click();
  await expect(page.getByRole("link", { name: "Play", exact: true })).toBeVisible();
});

for (const chunk of ["LocalMatchRoute", "wasm_bridge"]) {
  test(`a failed ${chunk} download offers recovery without losing navigation`, async ({ page }) => {
    await page.route(`**/assets/${chunk}-*.js`, (route) => route.abort());
    await page.goto("/");
    await page.getByRole("link", { name: "Play", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Page unavailable" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Reload" })).toBeVisible();
    await page.getByRole("link", { name: "Home", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Gomoku2D", exact: true })).toBeVisible();
    await page.unroute(`**/assets/${chunk}-*.js`);
    await page.getByRole("link", { name: "Play", exact: true }).click();
    await expect(page.getByRole("grid", { name: "Gomoku board" })).toBeVisible();
  });
}

test("a keyboard player can branch, finish, analyze, and find the saved game", async ({ page }, testInfo) => {
  await page.goto("/");
  await seedLocalSavedMatch(page, {
    displayName: "Guest",
    id: "keyboard-source",
    moves: winningMoves,
    preferredVariant: "freestyle",
    variant: "freestyle",
    savedAt: "2026-10-15T00:00:00.000Z",
    status: "black_won",
  });
  await page.goto("/replay/keyboard-source");
  const previous = page.getByRole("button", { name: "Back 1 move", exact: true });
  await previous.focus();
  await previous.press("Enter");
  const branch = page.getByRole("button", { name: "Play from here" });
  await branch.focus();
  await branch.press("Enter");
  await expect(page.getByTestId("match-move-count")).toHaveText("Move 8");

  const center = page.getByRole("gridcell", { name: /^H8:/ });
  const home = page.getByRole("link", { name: "Home", exact: true });
  await home.focus();
  await home.press("Tab");
  await expect(center).toBeFocused();
  await expect(center).toHaveAttribute("aria-disabled", "true");
  await center.press("Enter");
  await expect(page.getByTestId("match-move-count")).toHaveText("Move 8");
  await center.press("End");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  const winningCell = page.getByRole("gridcell", { name: /^L8:/ });
  await expect(winningCell).toBeFocused();
  await winningCell.press("Enter");
  await expect(page.getByTestId("match-status")).toHaveText("Guest wins");
  await expect(winningCell).toHaveAccessibleName("L8: Black stone, winning line");
  await page.screenshot({ path: testInfo.outputPath("keyboard-finish.png") });

  const analyze = page.getByRole("link", { name: "Analyze", exact: true });
  await analyze.focus();
  await analyze.press("Enter");
  await expect(page).toHaveTitle("Replay Analysis | Gomoku2D");
  await expect(page.getByRole("grid", { name: "Gomoku board" })).toHaveAttribute("aria-readonly", "true");
  await expect(page.getByText(/This board is read only/)).toHaveCount(1);
  const profile = page.getByRole("link", { name: "Profile", exact: true });
  await profile.focus();
  await profile.press("Enter");
  await expect(page.getByRole("button", { name: /^Inspect game / })).toHaveCount(2);
  const playedMatchCount = page.getByText("Games", { exact: true }).locator("..").locator("span").first();
  await expect(playedMatchCount).toHaveText("2");

  const inspect = page.locator("#my-games-inspect-keyboard-source");
  await inspect.press("Enter");
  await expect(page.getByRole("heading", { name: "Replay Analysis" })).toBeFocused();
  const desktop = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: 900 });
  await page.evaluate(async () => {
    document.documentElement.style.fontSize = "200%";
    await document.fonts.ready;
  });
  const replayMetadata = await page.evaluate(() => {
    function textBounds(testId: string) {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector(`[data-testid="${testId}"]`)!);
      return range.getBoundingClientRect();
    }
    const rule = textBounds("replay-rule");
    const move = textBounds("replay-move-count");
    return {
      overlap: rule.left < move.right && rule.right > move.left && rule.top < move.bottom && rule.bottom > move.top,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  expect(replayMetadata.overlap).toBe(false);
  expect(replayMetadata.overflow).toBeLessThanOrEqual(1);
  await page.keyboard.press("Escape");
  await expect(inspect).toBeFocused();
  await page.setViewportSize(desktop);
  await page.evaluate(() => { document.documentElement.style.fontSize = ""; });

  await page.getByRole("link", { name: "Play", exact: true }).press("Enter");
  await page.getByRole("button", { name: "Next round", exact: true }).press("Enter");
  await expect(page.getByRole("heading", { name: "Local game", exact: true })).toBeFocused();
  await expect(page.getByTestId("player-row-black")).toContainText("Normal Bot");
  await expect(page.getByTestId("player-row-white")).toContainText("Guest");
  await expect(page.getByTestId("match-move-count")).toHaveText("Move 1");
});

test("compact settings keep hint names inside their buttons, including with enlarged text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/settings");
  await expect(page.getByRole("button", { name: "Win + Block" })).toHaveText("+ Block");
  await expect(page.getByRole("button", { name: "Threat + Counter threat" })).toHaveText("+ Counter");
  await page.evaluate(() => document.fonts.ready);
  for (const scale of [100, 150]) {
    await page.evaluate((size) => { document.documentElement.style.fontSize = `${size}%`; }, scale);
    const overflow = await page.getByRole("group", { name: /^(Immediate|Imminent) hints$/ })
      .getByRole("button").evaluateAll((buttons) => buttons.flatMap((button) => {
        const text = document.createRange();
        text.selectNodeContents(button);
        const bounds = button.getBoundingClientRect();
        const label = text.getBoundingClientRect();
        return bounds.left < 0 || bounds.right > innerWidth || label.left < bounds.left + 2 || label.right > bounds.right - 2
          ? [button.textContent] : [];
      }));
    expect(overflow, `Hint controls at ${scale}%`).toEqual([]);
  }
});

test("settings expose their selected rule, bot, and hints", async ({ page }) => {
  await page.goto("/settings");
  const freestyle = page.getByRole("button", { name: "Freestyle", exact: true });
  const renju = page.getByRole("button", { name: "Renju", exact: true });
  await expect(freestyle).toHaveAttribute("aria-pressed", "true");
  await expect(renju).toHaveAttribute("aria-pressed", "false");
  await renju.focus();
  await renju.press("Space");
  await expect(renju).toHaveAttribute("aria-pressed", "true");
  await expect(freestyle).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: /^Normal/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("group", { name: "Evidence hints" }).getByRole("button", { name: "On", exact: true }))
    .toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "D5", exact: true })).not.toBeVisible();
  await page.getByRole("button", { name: /^Custom/ }).press("Enter");
  await expect(page.getByRole("button", { name: "D5", exact: true })).toBeVisible();
});

for (const failure of ["denied getter", "write quota", "corrupt document", "newer document"] as const) {
  test(`local play survives ${failure} and explains session-only saves`, async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript((mode) => {
      if (mode === "denied getter") {
        Object.defineProperty(window, "localStorage", {
          configurable: true,
          get: () => { throw new DOMException("Storage denied", "SecurityError"); },
        });
      } else if (mode === "write quota") {
        Storage.prototype.setItem = () => { throw new DOMException("Storage full", "QuotaExceededError"); };
      } else {
        localStorage.setItem("gomoku2d.local-profile.v5", mode === "corrupt document"
          ? "{not-json" : '{"state":{},"version":6}');
      }
    }, failure);
    await page.goto("/match/local");
    await expect(page.getByRole("status").filter({ hasText: "Local saves are unavailable" })).toBeVisible();
    const center = page.getByRole("gridcell", { name: /^H8:/ });
    await center.focus();
    await center.press("Enter");
    await expect(page.getByTestId("match-move-count")).toHaveText("Move 2");
    await expect(page.getByRole("button", { name: "Undo" })).toBeInViewport();
    expect(errors).toEqual([]);
    if (failure === "corrupt document" || failure === "newer document") {
      expect(await page.evaluate(() => localStorage.getItem("gomoku2d.local-profile.v5")))
        .toBe(failure === "corrupt document" ? "{not-json" : '{"state":{},"version":6}');
    }
    if (failure === "denied getter") {
      await page.screenshot({ path: testInfo.outputPath("storage-fallback.png") });
    }
  });
}

test("the live board announces the bot’s turn and returns to the player after its reply", async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/assets/bot_worker-*.js", async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto("/match/local");
  const boardStatus = page.getByRole("status").filter({ hasText: /Last move/ });
  try {
    await page.getByRole("gridcell", { name: /^H8:/ }).press("Enter");
    await expect(page.getByTestId("match-status")).toHaveText("Thinking");
    await expect(boardStatus).toHaveText("White is thinking. Last move H8.");
    await expect(boardStatus).toHaveAttribute("aria-live", "polite");
  } finally {
    release();
  }
  await expect(boardStatus).toHaveText(/^Black to move\. Last move [A-O]\d+\.$/);
});

for (const width of [1440, 430]) {
  test(`a repeated bot worker crash offers usable recovery at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: width === 430 ? 932 : 1100 });
    const workerUrl = /\/bot_worker-[^/]+\.js$/;
    await page.route(workerUrl, (route) => route.fulfill({
      contentType: "text/javascript",
      body: `self.onmessage = ({data}) => {
        if (data.type === 'choose_move') setTimeout(() => { throw new Error('Fixture worker crash'); }, 0);
      }; self.postMessage({type: 'ready'});`,
    }));
    await page.goto("/match/local");
    const center = page.getByRole("gridcell", { name: /^H8:/ });
    await center.focus();
    await center.press("Enter");
    await expect(page.getByRole("alert")).toContainText("Choose Retry bot");
    await expect(page.getByTestId("match-move-count")).toHaveText("Move 1");
    await expect(page.getByRole("button", { name: "Retry bot" })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`bot-recovery-${width}.png`) });
    await page.unroute(workerUrl);
    await page.getByRole("button", { name: "Retry bot" }).click();
    await expect(page.getByTestId("match-move-count")).toHaveText("Move 2");
    await expect(page.getByRole("button", { name: "Retry bot" })).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect.poll(() => page.workers().length).toBeLessThanOrEqual(1);
  });
}

test("the published Lab keeps possible findings and escapes qualified", async ({ page }) => {
  await page.goto("/lab/?tab=analysis");
  const analysis = page.locator("[data-view='analysis']");
  await analysis.locator("summary").first().click();
  const game = analysis.locator("summary", { hasText: "Game 65" });
  await expect(game).toContainText("Possible defense");
  await game.click();
  await expect(analysis.getByText("Move 15 · Black played J8", { exact: true })).toBeVisible();
  await expect(analysis.getByText("Possible alternative · J3", { exact: true })).toBeVisible();
  await expect(analysis.getByText("White played J3 next. The only block was J5, a forbidden move for Black.")).toBeVisible();
  await expect(analysis.getByText("Black to move · Possible escape", { exact: true })).toBeVisible();

  const attack = analysis.locator("summary", { hasText: "Game 96" });
  await expect(attack).toContainText("Winning attack");
  await attack.click();
  await expect(analysis.getByText("Move 15 · Black started the winning sequence at H7")).toBeVisible();
  await expect(analysis.getByText("The analysis doesn’t identify a specific missed move.")).toBeVisible();
  await expect(analysis.getByText(/E marks I7 as a reply to explore before move 16/)).toBeVisible();
  await expect(analysis.getByRole("img", { name: /before move 16 · White to move · Forced loss in this line/ })).toBeVisible();
  await expect(analysis.getByText("4,249 ms · 1 probe · 1 node · depth 0")).toBeVisible();
});

test("a stale tab keeps its changes in memory instead of replacing another tab's saved profile", async ({ page, context }) => {
  await page.goto("/profile");
  const other = await context.newPage();
  await other.goto("/settings");
  await expect(other.getByRole("button", { name: "Freestyle", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("Other tab player");
  await other.getByRole("button", { name: "Renju", exact: true }).click();
  await expect(other.getByRole("status")).toContainText("Saved data changed in another tab");
  await expect(other.getByRole("button", { name: "Renju", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Name", exact: true })).toHaveValue("Other tab player");
  await other.close();
});
