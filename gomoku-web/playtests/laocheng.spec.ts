import { expect, test, type Page } from "@playwright/test";

import { boardRect } from "./helpers/board_geometry.js";
import { languagePicker } from "./helpers/language.js";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const link = (page: Page, name: string) => page.getByRole("link", { name, exact: true });
const cell = (page: Page, xy: string) => page.getByRole("gridcell", { name: new RegExp("^" + xy + "，") });
const opening = "最后这一步我也会下。";
const again = "我不大放心，又看了一遍。";
const undo = "后来我自己下了一盘。";

// Use the visible control, without Playwright scrolling the answer into view.
async function clickInPlace(page: Page, name: string) {
  const control = button(page, name);
  await expect(control).toBeInViewport({ ratio: 0.99 });
  const box = await control.boundingBox();
  if (!box) throw new Error(`Missing ${name}`);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

test("老程 is opt-in, keeps the Chinese locale, and opens the story in the real Home menu", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 650 });
  await page.goto("/?lang=laocheng");
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toHaveText("老程的五子棋");
  await expect(page).toHaveTitle("老程的五子棋 — 这个五子棋本来是不能悔棋的。");
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hans");
  await expect(page).toHaveURL(new URL("/", page.url()).href);
  await expect(link(page, "我的")).toBeVisible();
  await expect(link(page, "设置")).toBeVisible();
  const about = button(page, "关于这个五子棋");
  await about.press("Enter");
  const story = page.getByRole("dialog", { name: "关于这个五子棋" });
  await expect(story.getByText("我上次也是下在这里的。")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(about).toBeFocused();
  await page.reload();
  await expect(title).toHaveText("Gomoku2D");
  await button(page, "老程").click();
  await page.reload();
  await expect(title).toHaveText("老程的五子棋");
  await button(page, "中文").click();
  await expect(title).toHaveText("五子棋");
  await expect(about).toHaveCount(0);
});

test("only the first successful undo after the opening gets a reply, even across route changes", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/?lang=laocheng");
  await link(page, "下棋").click();
  const moves = page.getByTestId("match-move-count");
  const reply = page.getByText(undo, { exact: true });
  await expect(button(page, "悔棋")).toBeDisabled();
  await expect(page.getByTestId("match-status")).toHaveText("该你了");
  const start = await boardRect(page);
  for (let turn = 0; turn < 2; ++turn) {
    await cell(page, "H8").press("Enter");
    await expect(moves).toHaveText("手数 2");
    await expect(reply).toHaveCount(0);
    await link(page, "首页").click();
    await link(page, "下棋").click();
    await expect(moves).toHaveText("手数 2");
    const undoButton = button(page, "悔棋");
    const buttonBefore = await undoButton.boundingBox();
    await undoButton.click();
    await expect(moves).toHaveText("手数 0");
    if (!turn) {
      await expect(reply).toBeInViewport({ ratio: 0.99 });
      expect(await undoButton.boundingBox()).toEqual(buttonBefore);
    } else await expect(reply).toHaveCount(0);
    expect(await boardRect(page)).toEqual(start);
  }
});

test("a first undo reveals its reply in the scrolling landscape panel", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/?lang=laocheng");
  await link(page, "下棋").click();
  await cell(page, "H8").press("Enter");
  await expect(page.getByTestId("match-move-count")).toHaveText("手数 2");
  await button(page, "悔棋").click();
  await expect(page.getByText(undo)).toBeInViewport({ ratio: 0.99 });
  await expect(button(page, "悔棋")).toBeInViewport({ ratio: 0.99 });
});

test("changing packs during a Chinese game cannot invent the opening", async ({ page }) => {
  await page.goto("/?lang=zh");
  await link(page, "下棋").click();
  await cell(page, "H8").press("Enter");
  await expect(page.getByTestId("match-move-count")).toHaveText("手数 2");
  await link(page, "设置").click();
  await button(page, "老程").click();
  await link(page, "返回对局").click();
  await button(page, "悔棋").click();
  await expect(page.getByTestId("match-move-count")).toHaveText("手数 0");
  await expect(page.getByText(undo)).toHaveCount(0);
});

for (const from of ["match", "settings"]) {
  test(`a confirmed new game from ${from} uses the latest Home opening`, async ({ page }) => {
    const moves = page.getByTestId("match-move-count");
    await page.goto("/?lang=zh");
    await link(page, "下棋").click();
    await cell(page, "H8").press("Enter");
    await expect(moves).toHaveText("手数 2");
    await link(page, "首页").click();
    await button(page, "老程").click();
    await expect(page.getByText("这个五子棋本来是不能悔棋的。")).toBeVisible();
    await link(page, "下棋").click();
    await expect(moves).toHaveText("手数 2");
    if (from === "settings") {
      await link(page, "设置").click();
      await button(page, "连珠规则").click();
    }
    page.once("dialog", (dialog) => dialog.accept());
    await button(page, "新对局").click();
    await expect(moves).toHaveText("手数 0");
    await cell(page, "H8").press("Enter");
    await expect(moves).toHaveText("手数 2");
    await button(page, "悔棋").click();
    await expect(moves).toHaveText("手数 0");
    await expect(page.getByText(undo)).toBeInViewport({ ratio: 0.99 });
  });
}

test("replay boundaries return keyboard focus without taking it from another control or pointer", async ({ page }) => {
  await page.goto("/guide/?lang=laocheng#examples");
  await link(page, "打开棋谱 · 白棋怎么赢？").click();
  const timeline = page.getByRole("slider");
  const press = async (...keys: string[]) => {
    for (const key of keys) await page.keyboard.press(key);
  };
  await timeline.focus();
  await press("Tab", "Tab");
  await expect(button(page, "退一手")).toBeFocused();
  await press("Enter", "Tab", "Tab");
  await expect(button(page, "进一手")).toBeFocused();
  await press("Enter");
  await expect(page.getByText(again)).toBeVisible();
  await expect(timeline).toBeFocused();
  await press("Enter");
  await expect(timeline).toHaveValue("28");

  await press("Home", "ArrowRight", "Tab");
  await expect(button(page, "退两手")).toBeFocused();
  await press("Enter");
  await expect(timeline).toHaveValue("0");
  await expect(timeline).toBeFocused();

  await press("End", "ArrowLeft", "Tab", "Tab", "Tab");
  await expect(button(page, "自动回放")).toBeFocused();
  await press("Enter");
  await expect(timeline).toHaveValue("28");
  await expect(timeline).toBeFocused();

  // Moving away from autoplay before it finishes keeps that new focus.
  await press("ArrowLeft", "Tab", "Tab", "Tab", "Enter", "Shift+Tab");
  await expect(timeline).toHaveValue("28");
  await expect(button(page, "退一手")).toBeFocused();

  // A pointer can activate a button that still has keyboard focus.
  await press("Enter", "Tab", "Tab");
  await expect(button(page, "进一手")).toBeFocused();
  await clickInPlace(page, "进一手");
  await expect(timeline).toHaveValue("28");
  await expect(timeline).not.toBeFocused();
});

test("attempting to advance at the end preserves the example's opening and reply", async ({ page }) => {
  await page.goto("/guide/?lang=laocheng#examples");
  await link(page, "打开棋谱 · 白棋怎么赢？").click();
  await expect(page.getByText(opening)).toBeVisible();
  for (const name of ["自动回放", "进一手", "进两手"]) {
    await clickInPlace(page, name);
    await expect(page.getByText(opening)).toBeVisible();
    await expect(button(page, name)).toBeDisabled();
  }
  await clickInPlace(page, "退一手");
  await expect(button(page, "自动回放")).toBeEnabled();
  await clickInPlace(page, "进一手");
  await expect(page.getByText(again)).toBeVisible();
  await expect(page.getByRole("slider")).not.toBeFocused();
  await clickInPlace(page, "进一手");
  await expect(page.getByText(again)).toBeVisible();
});

for (const [width, height] of [[390, 600], [1280, 612], [1280, 720], [1440, 810]]) {
  test(`the first example keeps the exchange in sight at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/guide/?lang=laocheng#examples");
    await link(page, "打开棋谱 · 白棋怎么赢？").click();
    const count = page.getByTestId("replay-move-count");
    await expect(count).toHaveText("手数 28 / 28");
    const start = await boardRect(page);
    const help = page.getByText("先退一手，再接着下。");
    await expect(page.getByText(opening)).toBeInViewport({ ratio: 0.99 });
    if (width >= 981) await expect(help).toBeInViewport({ ratio: 0.99 });
    await clickInPlace(page, "退一手");
    await expect(count).toHaveText("手数 27 / 28");
    await clickInPlace(page, "进一手");
    await expect(count).toHaveText("手数 28 / 28");
    await expect(page.getByText(again)).toBeInViewport({ ratio: 0.99 });
    await expect(button(page, "退一手")).toBeInViewport({ ratio: 0.99 });
    if (width >= 981) await expect(help).toBeInViewport({ ratio: 0.99 });
    expect(await boardRect(page)).toEqual(start);
  });
}

test("wrapping the example and verdict keeps the step buttons under the pointer", async ({ page }) => {
  for (const [width, height, scale] of [[390, 600, 125], [1280, 720, 200]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/guide/?lang=laocheng#examples");
    await link(page, "打开棋谱 · 白棋怎么赢？").click();
    await expect(page.getByText(opening)).toBeVisible();
    await page.evaluate(async (percent) => {
      document.documentElement.style.fontSize = percent + "%";
      await document.fonts.ready;
    }, scale);
    const next = button(page, "进一手");
    await next.evaluate((el) => el.scrollIntoView({ block: "center" }));
    const before = await next.boundingBox();
    await clickInPlace(page, "退一手");
    // Allow the same analysis time as the Guide and language tests for this position.
    await expect(page.getByTestId("replay-analysis-status")).toHaveText("白棋有必胜走法", { timeout: 15_000 });
    expect(await next.boundingBox()).toEqual(before);
    await clickInPlace(page, "进一手");
    await expect(page.getByText(again)).toBeInViewport({ ratio: 0.99 });
    expect(await next.boundingBox()).toEqual(before);
  }
});

test("the first example answers a deliberate step back and forward once, and preserves its branch", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/guide/?lang=laocheng#examples");
  await link(page, "打开棋谱 · 白棋怎么赢？").click();
  const original = page.url();
  const count = page.getByTestId("replay-move-count");
  await expect(count).toHaveText("手数 28 / 28");
  await expect(page.getByText(opening)).toBeInViewport({ ratio: 0.99 });
  const start = await boardRect(page);
  await button(page, "退一手").press("Enter");
  await expect(count).toHaveText("手数 27 / 28");
  await expect(page.getByText(opening)).toHaveCount(0);
  await expect(page.getByText(again)).toHaveCount(0);
  await expect(button(page, "从这里接着下")).toBeInViewport({ ratio: 0.99 });
  await button(page, "进一手").press("Enter");
  await expect(page.getByText(again)).toBeVisible();
  await expect(cell(page, "F11")).toHaveAccessibleName(/白子/);
  await languagePicker(page).selectOption("zh-Hans");
  await expect(page.getByText(again)).toHaveCount(0);
  await languagePicker(page).selectOption("laocheng");
  await expect(page.getByText(again)).toBeVisible();
  await button(page, "退一手").click();
  await button(page, "进一手").click();
  await expect(count).toHaveText("手数 28 / 28");
  await expect(page.getByText(again)).toHaveCount(0);
  await expect(page.getByText(opening)).toHaveCount(0);
  expect(await boardRect(page)).toEqual(start);
  await button(page, "退一手").click();
  await button(page, "从这里接着下").click();
  await expect(button(page, "悔棋")).toBeDisabled();
  await cell(page, "K8").press("Enter");
  await expect(page.getByTestId("match-move-count")).toHaveText("手数 29");
  await button(page, "悔棋").click();
  await expect(page.getByTestId("match-move-count")).toHaveText("手数 27");
  await expect(page.getByText(undo)).toHaveCount(0);
  await link(page, "返回原谱").click();
  await expect(page).toHaveURL(original);
  await expect(count).toHaveText("手数 27 / 28");
  await button(page, "进一手").click();
  await expect(count).toHaveText("手数 28 / 28");
  await expect(page.getByText(again)).toHaveCount(0);
  await expect(page.getByText(opening)).toHaveCount(0);
});

test("scrubbing, autoplay, and the other example never supply the second line", async ({ page }) => {
  await page.goto("/guide/?lang=laocheng#examples");
  await link(page, "打开棋谱 · 白棋怎么赢？").click();
  await expect(page.getByText(opening)).toBeVisible();
  await page.getByRole("slider").press("ArrowLeft");
  await expect(page.getByTestId("replay-move-count")).toHaveText("手数 27 / 28");
  await button(page, "进一手").click();
  await expect(page.getByText(again)).toHaveCount(0);
  await page.reload();
  await languagePicker(page).selectOption("laocheng");
  await expect(page.getByText(opening)).toBeVisible();
  await button(page, "退一手").click();
  await button(page, "自动回放").click();
  await expect(page.getByTestId("replay-move-count")).toHaveText("手数 28 / 28");
  await expect(page.getByText(again)).toHaveCount(0);
  await page.goto("/guide/#examples");
  await link(page, "打开棋谱 · 这手你会怎么下？").click();
  await expect(page.getByTestId("replay-move-count")).toHaveText("手数 26 / 36");
  await page.getByRole("slider").press("End");
  await expect(page.getByTestId("replay-move-count")).toHaveText("手数 36 / 36");
  await expect(page.getByText(opening)).toHaveCount(0);
});
