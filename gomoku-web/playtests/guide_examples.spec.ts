import { expect, test } from "@playwright/test";
import axe from "axe-core";

test("guest discovers portable examples, shares and saves without importing played history", async ({ page }) => {
  const database: string[] = [];
  page.on("request", (request) => {
    if (/firestore\.googleapis\.com|google\.firestore/.test(request.url())) database.push(request.url());
  });
  await page.goto("/");
  await page.getByRole("link", { name: "Examples", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Example replays", exact: true })).toBeFocused();
  const examples = page.getByRole("list", { name: "Example replays" });
  await expect(examples.getByRole("listitem")).toHaveCount(2);
  const first = examples.getByRole("link", { name: "Open replay · Find White’s winning move", exact: true });
  const path = await first.getAttribute("href");
  expect(path).toMatch(/^\/replay\/shared\/#g2r1=/);
  await first.click();
  await expect(page.getByTestId("replay-move-count")).toHaveText("Move 28 / 28");
  await expect(page.getByTestId("replay-player-row-black")).toContainText("Easy Bot");
  await expect(page.getByTestId("replay-player-row-white")).toContainText("Normal Bot");
  expect(await page.evaluate(() => ({
    legacy: localStorage.getItem("gomoku2d.replay-library.v1"),
    current: localStorage.getItem("gomoku2d.replay-library.v2"),
  }))).toEqual({ legacy: null, current: null });
  const status = page.getByTestId("replay-analysis-status");
  await expect(status).toHaveText("White wins");
  await page.getByRole("button", { name: "Share replay", exact: true }).click();
  const share = page.getByRole("region", { name: "Replay sharing" });
  await expect(share.getByText("Final board", { exact: true })).toBeVisible();
  await expect(share.getByText("Bot names stay in the link.")).toBeVisible();
  await expect(share.getByRole("button", { name: "Generic names" })).toHaveCount(0);
  await expect(share.getByRole("checkbox")).toHaveCount(0);
  await expect(share.getByRole("group", { name: "Replay opening position" })).toHaveCount(0);
  await share.getByRole("button", { name: "Back to replay" }).click();
  await page.getByRole("button", { name: "Back 1 move", exact: true }).click();
  await expect(status).toHaveText("White can force a win", { timeout: 15_000 });
  await page.getByRole("button", { name: "Back 1 move", exact: true }).click();
  await expect(status).toHaveText("White can force a win");
  await page.getByRole("button", { name: "Forward 1 move", exact: true }).click();
  await page.getByRole("button", { name: "Share replay", exact: true }).click();
  const shared = await page.getByRole("textbox", { name: "Replay link", exact: true }).inputValue();
  const exported = JSON.parse(Buffer.from(new URL(shared).hash.slice("#g2r1=".length), "base64url").toString("utf8"));
  expect(exported.at).toBe(27);
  expect(exported.b.k).toBe("b");
  expect(exported.w.k).toBe("b");
  expect(exported.b.u).toBeUndefined();
  expect(exported.w.u).toBeUndefined();
  await page.getByRole("button", { name: "Back to replay", exact: true }).click();
  await expect(page.getByText("New copies open on the final board.")).toBeVisible();
  await page.getByRole("button", { name: "Save replay", exact: true }).click();
  await expect(page.getByRole("button", { name: "Saved replay", exact: true })).toBeDisabled();
  await page.goto(shared);
  await expect(page.getByRole("button", { name: "Saved replay", exact: true })).toBeDisabled();
  await page.goto("/profile");
  const matches = page.locator('[class*="summaryTile"]').filter({ hasText: "Games" });
  await expect(matches.locator('[class*="summaryValue"]')).toHaveText("0");
  await page.getByRole("tab", { name: "Saved replays", exact: true }).click();
  await expect(page.getByRole("link", { name: /^Replay “/ })).toHaveCount(1);
  expect(database).toEqual([]);
});

test("Guide section links reflow, focus their destination and expose concise state help", async ({ page }, info) => {
  await page.goto("/guide/#examples");
  for (const [width, height] of [[320, 900], [390, 844], [667, 375], [844, 390], [980, 900], [1280, 900]]) {
    for (const scale of [100, 200]) {
      await page.setViewportSize({ width, height });
      await page.evaluate((scale) => { document.documentElement.style.fontSize = `${scale}%`; }, scale);
      await page.evaluate(() => document.fonts.ready);
      await page.getByRole("navigation", { name: "Guide sections" }).getByRole("link", { name: "Examples", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Example replays", exact: true })).toBeFocused();
      const metrics = await page.evaluate(() => {
        const main = document.querySelector("main")!;
        const examples = document.getElementById("examples")!.closest("section")!;
        return { viewport: innerWidth, doc: document.documentElement.scrollWidth, main: main.clientWidth, scroll: main.scrollWidth,
          examples: examples.clientWidth, examplesScroll: examples.scrollWidth };
      });
      expect(metrics.doc).toBeLessThanOrEqual(metrics.viewport + 1);
      expect(metrics.scroll).toBeLessThanOrEqual(metrics.main + 1);
      expect(metrics.examplesScroll).toBeLessThanOrEqual(metrics.examples + 1);
    }
  }
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/guide/#tactics");
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  await page.evaluate(() => document.fonts.ready);
  const sequence = page.getByRole("group", { name: "Building a 4+3 combo" });
  const frames = sequence.locator("figure");
  await expect(frames).toHaveCount(3);
  await expect(sequence.getByRole("heading", { level: 3 })).toHaveText([
    "1. Block the four",
    "2. Answer the three",
    "3. Two threats at once",
  ]);
  const readingOrder = await frames.evaluateAll((elements) => elements.map((frame) => {
    const caption = frame.querySelector("figcaption")!;
    return Array.from(caption.children).map((element) => element.textContent?.trim());
  }));
  expect(readingOrder).toEqual([
    [
      "1. Block the four",
      "Black plays I3 to make a four from I3 to I6. White already has I7, so White blocks at I2.",
    ],
    [
      "2. Answer the three",
      "H3 gives Black a diagonal three through I4 and J5. White covers G2, leaving K6 open.",
    ],
    [
      "3. Two threats at once",
      "J3 completes a diagonal four from G6 to J3. White has F7 and must block K2. Black can still extend the three across H3–J3 at G3 or K3.",
    ],
  ]);
  await expect(sequence.getByRole("img")).toHaveCount(0);
  for (const frame of await frames.all()) {
    await frame.scrollIntoViewIfNeeded();
    await expect(frame.locator("figcaption h3")).toBeVisible();
    await expect(frame.locator("figcaption p")).toBeVisible();
  }
  const sequenceMetrics = await sequence.evaluate((element) => ({
    document: document.documentElement.scrollWidth,
    viewport: innerWidth,
    width: element.clientWidth,
    scroll: element.scrollWidth,
  }));
  expect(sequenceMetrics.document).toBeLessThanOrEqual(sequenceMetrics.viewport + 1);
  expect(sequenceMetrics.scroll).toBeLessThanOrEqual(sequenceMetrics.width + 1);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/guide/#replays");
  const heading = page.getByRole("heading", { name: "Replays & sharing", exact: true });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  const privacy = page.locator("summary").filter({ hasText: "What stays private?" });
  await privacy.focus();
  await privacy.press("Enter");
  await expect(page.getByText(/Anyone with your profile link can see your public name/)).toBeVisible();
  await page.addScriptTag({ content: axe.source });
  const violations = await page.evaluate(async () => (await axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } })).violations);
  await info.attach("guide-accessibility", { body: JSON.stringify(violations), contentType: "application/json" });
  expect(violations).toEqual([]);
});

test("an example opens an eligible continuation and cancel preserves an active game", async ({ page }) => {
  await page.goto("/guide/#examples");
  await page.getByRole("link", { name: "Open replay · Try another line", exact: true }).click();
  await expect(page.getByTestId("replay-move-count")).toHaveText("Move 26 / 36");
  await expect(page.getByRole("button", { name: "Play from here", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Play from here", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Local game", exact: true })).toBeVisible();
  await expect(page.getByTestId("match-move-count")).toHaveText("Move 26");

  const firstMove = page.getByRole("gridcell", { name: /^A1: empty/ });
  await expect(firstMove).toHaveAttribute("aria-disabled", "false");
  await firstMove.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("match-move-count")).toHaveText("Move 28");
  const sourceReplay = page.getByRole("link", { name: "Back to replay", exact: true });
  const resumeCurrent = page.getByRole("button", { name: "Resume game", exact: true });
  await sourceReplay.press("Enter");
  await expect(page.getByRole("heading", { name: "Replay Analysis", exact: true })).toBeFocused();
  await expect(page.getByTestId("replay-move-count")).toHaveText("Move 26 / 36");
  await page.getByRole("button", { name: "Forward 1 move", exact: true }).click();
  await expect(page.getByTestId("replay-move-count")).toHaveText("Move 27 / 36");
  await resumeCurrent.press("Enter");
  await expect(page.getByTestId("match-move-count")).toHaveText("Move 28");
  await expect(sourceReplay).toBeFocused();

  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Local game", exact: true })).toBeVisible();
  await expect(page.getByTestId("match-move-count")).toHaveText("Move 28");
  await expect(sourceReplay).not.toBeFocused();
  await page.goForward();
  await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId("match-move-count")).toHaveText("Move 28");

  await page.getByRole("link", { name: "Home", exact: true }).click();
  await page.getByRole("link", { name: "Examples", exact: true }).click();
  await page.getByRole("link", { name: "Open replay · Find White’s winning move", exact: true }).click();
  await page.getByRole("button", { name: "Back 1 move", exact: true }).click();
  await expect(resumeCurrent).toHaveCount(0);
  const dialog = page.waitForEvent("dialog");
  const attempt = page.getByRole("button", { name: "Play from here", exact: true }).click();
  await (await dialog).dismiss();
  await attempt;
  await expect(page.getByTestId("replay-move-count")).toHaveText("Move 27 / 28");
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await page.getByRole("link", { name: "Play", exact: true }).click();
  await expect(page.getByTestId("match-move-count")).toHaveText("Move 28");

  await sourceReplay.click();
  await expect(page.getByTestId("replay-move-count")).toHaveText("Move 26 / 36");
  await expect(resumeCurrent).toBeVisible();
  const replaceDialog = page.waitForEvent("dialog");
  const relaunch = page.getByRole("button", { name: "Play from here", exact: true }).click();
  await (await replaceDialog).accept();
  await relaunch;
  await expect(page.getByRole("heading", { name: "Local game", exact: true })).toBeVisible();
  await expect(page.getByTestId("match-move-count")).toHaveText("Move 26");
  await page.goBack();
  await expect(page.getByTestId("replay-move-count")).toHaveText("Move 26 / 36");
  await expect(resumeCurrent).toHaveCount(0);
  await page.goForward();
  await sourceReplay.click();
  await expect(resumeCurrent).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("replay-move-count")).toHaveText("Move 26 / 36");
  await expect(resumeCurrent).toHaveCount(0);
});

// Returning from the board can restart the 36-move search on a fresh worker.
// Only the first verdict needs extra time on CPU-limited runners recording video.
const firstVerdictTimeout = 120_000;

test("compact Replay keeps the frame verdict readable with quiet worker detail", async ({ page }) => {
  test.setTimeout(test.info().timeout + firstVerdictTimeout);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/guide/#examples");
  await page.getByRole("link", { name: "Open replay · Try another line", exact: true }).click();
  await expect(page.getByTestId("replay-move-count")).toHaveText("Move 26 / 36");
  await page.getByRole("button", { name: "Play from here", exact: true }).click();
  await page.getByRole("link", { name: "Back to replay", exact: true }).click();
  await expect(page.getByRole("button", { name: "Resume game", exact: true })).toBeVisible();
  const verdict = page.getByTestId("replay-analysis-status");
  const detail = page.getByTestId("replay-analysis-detail");
  await expect(verdict).toHaveText("Black may escape", { timeout: firstVerdictTimeout });
  await expect(verdict).toHaveAttribute("aria-live", "polite");
  await expect(verdict).toHaveAttribute("aria-atomic", "true");

  for (const { width, height, textSize } of [
    { width: 390, height: 844, textSize: "100%" },
    { width: 844, height: 390, textSize: "100%" },
    { width: 320, height: 900, textSize: "200%" },
    { width: 560, height: 320, textSize: "200%" },
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(async (size) => {
      document.documentElement.style.fontSize = size;
      await document.fonts.ready;
    }, textSize);
    await verdict.evaluate((element) => {
      window.scrollTo(0, 0);
      element.closest("aside")!.scrollTop = 0;
    });
    if (textSize === "100%") {
      await expect(page.getByTestId("replay-step-controls")).toBeInViewport({ ratio: 1 });
      await expect(verdict).toBeInViewport({ ratio: 1 });
    } else {
      await verdict.scrollIntoViewIfNeeded();
      await expect(verdict).toBeInViewport();
    }
    await expect(detail).toBeHidden();
    expect(await verdict.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  }
});

test("desktop Replay Analysis keeps the verdict visible while stepping between adjacent moves", async ({ page }) => {
  test.setTimeout(test.info().timeout + firstVerdictTimeout);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/guide/#examples");
  await page.getByRole("link", { name: "Open replay · Try another line", exact: true }).click();
  await expect(page.getByTestId("replay-move-count")).toHaveText("Move 26 / 36");
  await page.getByRole("button", { name: "Play from here", exact: true }).click();
  await page.getByRole("link", { name: "Back to replay", exact: true }).click();

  const verdict = page.getByTestId("replay-analysis-status");
  const detail = page.getByTestId("replay-analysis-detail");
  const moveCount = page.getByTestId("replay-move-count");
  const next = page.getByRole("button", { name: "Forward 1 move", exact: true });
  const previous = page.getByRole("button", { name: "Back 1 move", exact: true });
  await expect(page.getByRole("heading", { name: "Replay Analysis", exact: true })).toBeVisible();
  await expect(moveCount).toHaveText("Move 26 / 36");
  await expect(verdict).toHaveText("Black may escape", { timeout: firstVerdictTimeout });
  await expect(detail).toHaveText("The search couldn’t rule out this defense.");

  const expectPaintedVerdictToFit = async () => {
    const geometry = await verdict.evaluate((element) => {
      const textElement = element as HTMLElement;
      const range = document.createRange();
      range.selectNodeContents(textElement);
      const box = textElement.getBoundingClientRect();
      const style = getComputedStyle(textElement);
      const borderLeft = Number.parseFloat(style.borderLeftWidth) || 0;
      const borderRight = Number.parseFloat(style.borderRightWidth) || 0;
      const paddingLeft = Number.parseFloat(style.paddingLeft) || 0;
      const paddingRight = Number.parseFloat(style.paddingRight) || 0;
      return {
        contentLeft: box.left + borderLeft + paddingLeft,
        contentRight: box.right - borderRight - paddingRight,
        clientWidth: textElement.clientWidth,
        scrollWidth: textElement.scrollWidth,
        textRects: Array.from(range.getClientRects()).map(({ left, right }) => ({ left, right })),
      };
    });

    expect(geometry.textRects.length).toBeGreaterThan(0);
    for (const rect of geometry.textRects) {
      expect(rect.left).toBeGreaterThanOrEqual(geometry.contentLeft - 1);
      expect(rect.right).toBeLessThanOrEqual(geometry.contentRight + 1);
    }
    expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.clientWidth + 1);
  };
  await expectPaintedVerdictToFit();

  const nextCenter = await next.evaluate((button) => {
    const box = button.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });
  await page.mouse.click(nextCenter.x, nextCenter.y);
  await expect(moveCount).toHaveText("Move 27 / 36");
  await expect(verdict).toHaveText("White can force a win", { timeout: 20_000 });
  await expect(detail).toHaveText("No escape found in this line.");
  await expectPaintedVerdictToFit();

  const nextStillAtPriorCenter = async () => page.evaluate(({ x, y }) => {
    const target = document.elementFromPoint(x, y);
    const nextButton = document.querySelector('[data-testid="replay-step-controls"] button[aria-label="Forward 1 move"]');
    return target !== null && nextButton !== null && nextButton.contains(target);
  }, nextCenter);
  await expect.poll(nextStillAtPriorCenter).toBe(true);

  await previous.click();
  await expect(moveCount).toHaveText("Move 26 / 36");
  await expect(verdict).toHaveText("Black may escape");
  await expect.poll(nextStillAtPriorCenter).toBe(true);
  await page.mouse.click(nextCenter.x, nextCenter.y);
  await expect(moveCount).toHaveText("Move 27 / 36");
  await expect(verdict).toHaveText("White can force a win");
  await expect(detail).toHaveText("No escape found in this line.");
});
