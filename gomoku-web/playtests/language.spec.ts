import { expect, test, type Page } from "@playwright/test";

import { languagePicker } from "./helpers/language.js";
import { boardRect } from "./helpers/board_geometry.js";

const preference = "gomoku2d.ui-language.v1";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const link = (page: Page, name: string) => page.getByRole("link", { name, exact: true });
const language = (page: Page) => page.locator("html");

test("an entry language lasts across navigation without replacing the saved choice", async ({ page }) => {
  const saved = () => page.evaluate((key) => localStorage.getItem(key), preference);
  await page.goto("/");
  await button(page, "English").click();
  await page.goto("/guide/?lang=zh#examples");
  await expect(page.getByRole("heading", { name: "例局", exact: true })).toBeFocused();
  await expect(page).toHaveURL(/\/guide\/#examples$/);
  expect(await saved()).toBe("en");
  await link(page, "打开棋谱 · 白棋怎么赢？").click();
  await expect(page.getByTestId("replay-move-count")).toHaveText("手数 28 / 28");
  await expect(page).toHaveURL(/\/replay\/shared\/#g2r1=/);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "例局", exact: true })).toBeFocused();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Example replays", exact: true })).toBeFocused();
  expect(await saved()).toBe("en");
});

test("choosing a language after following a link takes precedence, including browser reset", async ({ page }) => {
  const saved = () => page.evaluate((key) => localStorage.getItem(key), preference);
  await page.goto("/?lang=zh-Hans");
  await expect(page).toHaveTitle("五子棋 — 还是小时候那盘棋。");
  expect(await saved()).toBeNull();
  await button(page, "中文").click();
  expect(await saved()).toBe("zh-Hans");
  await page.goto("/?lang=en");
  await expect(page.getByRole("heading", { name: "Gomoku2D" })).toBeVisible();
  expect(await saved()).toBe("zh-Hans");
  await link(page, "Settings").click();
  await button(page, "中文").click();
  await page.goBack();
  await expect(language(page)).toHaveAttribute("lang", "zh-Hans");
  await expect(page).toHaveURL(new URL("/", page.url()).href);
  await page.reload();
  await expect(page.getByRole("heading", { name: "五子棋" })).toBeVisible();
  await page.goto("/settings?lang=zh");
  await button(page, "跟随浏览器").click();
  await expect(button(page, "Use browser language")).toHaveAttribute("aria-pressed", "true");
  expect(await saved()).toBeNull();
});

test("Settings distinguishes a one-visit language from a saved choice", async ({ page }) => {
  await page.goto("/");
  await button(page, "English").click();
  await page.goto("/?lang=laocheng");
  await link(page, "设置").click();
  const note = page.getByText(/再选一次「老程」/);
  await expect(note).toBeVisible();
  await expect(button(page, "老程")).toHaveAccessibleDescription(/再选一次「老程」/);
  expect(await page.evaluate((key) => localStorage.getItem(key), preference)).toBe("en");
  await page.reload();
  await expect(button(page, "English")).toHaveAttribute("aria-pressed", "true");

  await page.goto("/settings/?lang=laocheng");
  await button(page, "老程").click();
  await expect(note).toHaveCount(0);
  await page.reload();
  await expect(button(page, "老程")).toHaveAttribute("aria-pressed", "true");
  await page.goto("/settings/?lang=laocheng");
  await expect(button(page, "老程")).toHaveAttribute("aria-pressed", "true");
  await expect(note).toHaveCount(0);
});

test("a developer entry leaves its language query alone", async ({ page }) => {
  await page.goto("/dev/?lang=zh");
  await expect(page.getByRole("heading", { name: "Inside Gomoku2D", exact: true })).toBeVisible();
  await expect(language(page)).toHaveAttribute("lang", "en");
  await expect(page).toHaveURL(/\/dev\/\?lang=zh$/);
  expect(await page.evaluate((key) => localStorage.getItem(key), preference)).toBeNull();
});

test("automatic language, explicit choices and the browser reset stay independent of the profile", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "languages", {
    get: () => ["fr-FR", "zh-SG", "en"],
  }));
  await page.goto("/");
  await expect(language(page)).toHaveAttribute("lang", "zh-Hans");
  await expect(page.getByRole("heading", { name: "五子棋", exact: true })).toBeVisible();
  await expect(page).toHaveTitle("五子棋 — 还是小时候那盘棋。");
  await expect(page.getByText("还是小时候那盘棋。", { exact: true })).toBeVisible();
  const saved = () => page.evaluate((key) => localStorage.getItem(key), preference);
  expect(await saved()).toBeNull();
  await button(page, "中文").click();
  expect(await saved()).toBe("zh-Hans");
  await link(page, "设置").click();
  await button(page, "English").click();
  await expect(page).toHaveTitle("Settings | Gomoku2D");
  await page.reload();
  await expect(button(page, "English")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Use browser language").click();
  await expect(button(page, "跟随浏览器")).toHaveAttribute("aria-pressed", "true");
  expect(await saved()).toBeNull();
  await link(page, "我的").click();
  await button(page, "重置本机资料").click();
  await expect(page.getByText(/名字和对局设置会恢复默认。.*界面语言不变。/)).toBeVisible();
  await languagePicker(page).selectOption({ label: "English" });
  await button(page, "Reset").click();
  await expect(button(page, "Reset profile")).toBeVisible();
  expect(await saved()).toBe("en");
  await page.goto("/guide/#examples");
  await expect(page.getByRole("heading", { name: "Example replays", exact: true })).toBeFocused();
  await languagePicker(page).selectOption({ label: "中文" });
  await expect(page).toHaveURL(/\/guide\/#examples$/);
  await expect(page.getByRole("heading", { name: "例局", exact: true })).toBeVisible();
  await expect(page.getByText("点「从这里接着下」。你执黑，下第 27 手。")).toBeVisible();
  await page.goto("/dev/");
  await expect(language(page)).toHaveAttribute("lang", "en");
  await page.goBack();
  await expect(language(page)).toHaveAttribute("lang", "zh-Hans");
});

test("Home keeps each action label on one line at 320px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const locale of ["en", "zh-Hans", "laocheng"]) {
    await page.goto(`/?lang=${locale}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveAttribute("data-language", locale);
    const labels = page.locator("main a .uiActionLabel");
    await expect(labels).toHaveCount(3);
    const misfits = await labels.evaluateAll(async (elements) => {
      await document.fonts.ready;
      return elements.filter((el) => {
        const { height } = el.getBoundingClientRect();
        const lineHeight = parseFloat(getComputedStyle(el).lineHeight);
        return !height || height > lineHeight + 1 || el.scrollWidth > el.clientWidth;
      }).map((el) => el.textContent);
    });
    expect(misfits, locale).toEqual([]);
  }
});

test("Home shows pixel language names before loading the Chinese UI font", async ({ page }) => {
  const hanRequests: URL[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (/\/Gomoku[^/]*\.woff2$/.test(url.pathname)) hanRequests.push(url);
  });
  const heading = page.getByRole("heading", { level: 1 });
  await page.goto("/");
  await expect(heading).toHaveText("Gomoku2D");
  const loadedFaces = () => page.evaluate(async () => {
    await document.fonts.ready;
    return Array.from(document.fonts)
      .filter((face) => face.status === "loaded" && face.family.includes("Gomoku"))
      .map((face) => face.family.replace(/["']/g, "")).sort();
  });
  await expect(button(page, "中文")).toHaveAttribute("lang", "zh-Hans");
  await expect.poll(loadedFaces).toEqual(["Gomoku Picker"]);
  expect(hanRequests).toHaveLength(0);

  await button(page, "中文").click();
  await expect(heading).toHaveText("五子棋");
  await expect(page).toHaveTitle(/^五子棋 — /);
  await expect.poll(loadedFaces).toEqual(["Gomoku Han", "Gomoku Picker", "Gomoku Title"]);
  expect(hanRequests.map((url) => url.origin)).toEqual([new URL(page.url()).origin]);
  for (const label of ["开发站", "源码", "隐私", "条款"]) {
    await expect(link(page, label + "（英文）")).toHaveText(label);
  }
  await button(page, "English").click();
  await expect(heading).toHaveText("Gomoku2D");
  await expect(page).toHaveTitle(/^Gomoku2D — /);
});

test("a failed Han font still leaves the title, navigation and language switch available", async ({ page }) => {
  await page.route(/\/GomokuHan[^/]*\.woff2/, (route) => route.abort());
  await page.goto("/");
  await button(page, "中文").click();
  await expect(page.getByRole("heading", { name: "五子棋", exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => Array.from(document.fonts)
    .some((face) => face.family.includes("Gomoku Han") && face.status === "error"),
  )).toBe(true);
  await link(page, "设置").click();
  await expect(page).toHaveTitle("设置 | 五子棋");
  await button(page, "English").click();
  await expect(page).toHaveTitle("Settings | Gomoku2D");
});

test("a late Chinese font and a two-line player name keep the first move at the visible center", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 915 });
  await page.goto("/profile/");
  const name = page.getByRole("textbox", { name: "Name", exact: true });
  await name.fill("下完这盘再下一盘");
  await name.press("Tab");
  await page.evaluate((key) => localStorage.setItem(key, "zh-Hans"), preference);

  let resume!: () => void;
  const paused = new Promise<void>((resolve) => { resume = resolve; });
  const font = /\/GomokuHan[^/]*\.woff2/;
  await page.route(font, async (route) => {
    await paused;
    await route.continue();
  });
  const requested = page.waitForRequest(font);
  let before: number[];
  try {
    await page.goto("/match/local/", { waitUntil: "domcontentloaded" });
    await requested;
    await expect(page.getByRole("gridcell", { name: /^H8，空位/ })).toBeEnabled();
    before = await boardRect(page, { waitForFonts: false });
  } finally {
    resume();
  }
  const after = await boardRect(page);
  expect(after).toEqual(before);
  await page.mouse.click(after[0] + after[2] / 2, after[1] + after[3] / 2);
  await expect(page.getByRole("gridcell", { name: /^H8，黑子/ })).toHaveCount(1);
  await link(page, "设置").click();
  await button(page, "English").click();
  await link(page, "Back to game").click();
  await expect(page.getByRole("gridcell", { name: /^H8: Black stone/ })).toHaveCount(1);
  expect(await boardRect(page)).toEqual(after);
});

test("at 320px the game and shared replay keep their board positions in both languages", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/match/local/");
  await expect(page.getByTestId("match-move-count")).toHaveText("Move 0");
  const game = await boardRect(page);
  await link(page, "Settings").click();
  await button(page, "中文").click();
  await link(page, "返回对局").click();
  await expect(page.getByTestId("match-move-count")).toHaveText("手数 0");
  await expect.poll(() => boardRect(page)).toEqual(game);

  await page.goto("/guide/#examples");
  await link(page, "打开棋谱 · 白棋怎么赢？").click();
  await expect(page.getByTestId("replay-player-row-white")).toBeVisible();
  await languagePicker(page).scrollIntoViewIfNeeded();
  const replay = await boardRect(page);
  await languagePicker(page).selectOption({ label: "English" });
  await expect(page).toHaveTitle("Replay Analysis | Gomoku2D");
  expect(await boardRect(page)).toEqual(replay);
});

test("language-only storage failure keeps the temporary choice and never diagnoses a game save failure", async ({ page }) => {
  await page.addInitScript((key) => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException("quota", "QuotaExceededError");
      set.call(this, name, value);
    };
  }, preference);
  await page.goto("/");
  await button(page, "中文").click();
  await expect(page.getByText("语言设置未能保存，刷新前仍然有效。")).toBeVisible();
  await expect(page.getByText(/无法在本机保存/)).toHaveCount(0);
  await link(page, "开发站（英文）").click();
  await expect(language(page)).toHaveAttribute("lang", "en");
  await page.goBack();
  await link(page, "规则").click();
  await expect(language(page)).toHaveAttribute("lang", "zh-Hans");
  await page.reload();
  await expect(language(page)).toHaveAttribute("lang", "en");
});

for (const touch of [false, true]) {
  test.describe(touch ? "Chinese to English, touch" : "English to Chinese, keyboard", () => {
    test.use({
      locale: touch ? "zh-CN" : "en-US", hasTouch: touch,
      viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 900 },
    });

    test("switch at move 27 without restarting analysis, changing the link or losing the branch", async ({ page, browser }) => {
      test.setTimeout(60_000);
      const before = (en: string, zh: string) => touch ? zh : en;
      const after = (en: string, zh: string) => touch ? en : zh;
      const move = page.getByTestId("replay-move-count");
      const verdict = page.getByTestId("replay-analysis-status");
      const workers: string[] = [];
      page.on("worker", (worker) => workers.push(worker.url()));
      await page.goto("/");
      await link(page, before("Examples", "例局")).click();
      await link(page, before("Open replay · Find White’s winning move", "打开棋谱 · 白棋怎么赢？")).click();
      await expect(verdict).toHaveText(before("White wins", "白胜"));
      const source = page.url();
      await button(page, before("Save replay", "保存棋谱")).click();
      await expect(page.getByText(before("Saved in this browser.", "已保存到此浏览器。"), { exact: true })).toBeVisible();
      await button(page, before("Back 1 move", "退一手")).click();
      await expect(verdict).toHaveText(before("White can force a win", "白棋有必胜走法"), { timeout: 15_000 });
      const count = workers.length;
      // Saving on a phone scrolls down to the library actions. Measure
      // from the same viewport as the switch in the header.
      const toggle = languagePicker(page);
      await toggle.scrollIntoViewIfNeeded();
      const rect = await boardRect(page);
      const board = await page.getByRole("grid").elementHandle();
      const index = await page.evaluate(() => history.state.idx);
      await toggle.selectOption({ label: before("中文", "English") });
      await expect(move).toHaveText(after("Move 27 / 28", "手数 27 / 28"));
      await expect(verdict).toHaveText(after("White can force a win", "白棋有必胜走法"));
      await expect(page.getByRole("gridcell")).toHaveCount(225);
      await expect(page.getByRole("gridcell", { name: touch ? /^F11: empty/ : /^F11，空位/ })).toHaveCount(1);
      expect(await board!.evaluate((grid) => grid.isConnected)).toBe(true);
      expect(await boardRect(page)).toEqual(rect);
      expect(await page.evaluate(() => history.state.idx)).toBe(index);
      expect(workers).toHaveLength(count);
      expect(page.url()).toBe(source);
      await button(page, after("Back 1 move", "退一手")).click();
      await expect(move).toContainText("26 / 28");
      await expect(page.getByTestId("replay-player-row-black")).toHaveClass(/playerRowActive/);
      await button(page, after("Forward 1 move", "进一手")).click();
      await expect(page.getByTestId("replay-player-row-white")).toHaveClass(/playerRowActive/);
      await button(page, after("Share replay", "分享链接")).click();
      const shared = await page.getByLabel(after("Replay link", "棋谱链接"), { exact: true }).inputValue();
      const wire = JSON.parse(Buffer.from(new URL(shared).hash.slice("#g2r1=".length), "base64url").toString());
      expect(wire.at).toBe(27);
      expect(wire).not.toHaveProperty("locale");
      await languagePicker(page).selectOption({ label: after("中文", "English") });
      await expect(page.getByLabel(before("Replay link", "棋谱链接"), { exact: true })).toHaveValue(shared);
      await languagePicker(page).selectOption({ label: before("中文", "English") });
      await button(page, after("Back to replay", "返回复盘")).click();
      await button(page, after("Play from here", "从这里接着下")).click();
      await expect(page.getByTestId("match-move-count")).toContainText("27");
      if (touch) {
        const canvas = page.locator("canvas").first();
        await expect(canvas).toBeVisible();
        const box = (await canvas.boundingBox())!;
        await canvas.tap({ position: { x: box.width * 5.5 / 15, y: box.height * 10.5 / 15 } });
        await button(page, "Place").tap();
      } else {
        await page.getByRole("gridcell", { name: /^F11，/ }).press("Enter");
      }
      await expect(page.getByTestId("match-status")).toHaveText(after("Guest wins", "白胜"));
      await link(page, after("Back to replay", "返回原谱")).click();
      await expect(move).toContainText("27 / 28");
      expect(page.url()).toBe(source);
      await button(page, after("Forward 1 move", "进一手")).click();
      await expect(verdict).toHaveText(after("White wins", "白胜"));

      await page.goto("/profile");
      const games = page.locator('[class*="summaryTile"]').filter({ hasText: after("Games", "总局数") });
      await expect(games.locator('[class*="summaryValue"]')).toHaveText("1");
      await page.getByRole("tab", { name: after("Saved replays", "已存棋谱") }).click();
      const replays = page.getByRole("link", { name: touch ? /^Replay “/ : /^复盘「/ });
      await expect(replays).toHaveCount(1);
      await replays.click();
      await expect(move).toContainText("28 / 28");
      const recipient = await browser.newPage({ locale: touch ? "zh-CN" : "en-US" });
      try {
        await recipient.goto(shared);
        await expect(recipient.getByTestId("replay-move-count")).toHaveText(before("Move 27 / 28", "手数 27 / 28"));
        await expect(recipient.getByTestId("replay-player-row-black")).toContainText("Easy Bot");
        await expect(recipient.getByTestId("replay-player-row-white")).toContainText("Normal Bot");
      } finally {
        await recipient.close();
      }
    });
  });
}

test("a private draft survives switching and IME keys, keeps Unicode limits and stays out of links", async ({ page }) => {
  await page.goto("/guide/#examples");
  await link(page, "Open replay · Find White’s winning move").click();
  await button(page, "Save replay").click();
  await expect(page.getByText("Saved in this browser.", { exact: true })).toBeVisible();
  await page.goto("/profile?tab=saved");
  await page.getByRole("link", { name: /^Replay “/ }).click();
  await button(page, "Edit details").click();
  const title = "收官🎯".repeat(26) + "白棋";
  const note = "先看横线\n再看斜线🎯".repeat(28);
  expect(Array.from(title)).toHaveLength(80);
  expect(Array.from(note)).toHaveLength(280);
  await page.getByLabel("Private title").fill(title + "字");
  await languagePicker(page).selectOption({ label: "中文" });
  await expect(page.getByText("81 / 80 个字符")).toBeVisible();
  await expect(button(page, "保存详情")).toBeDisabled();
  await page.getByLabel("私密标题").fill(title);
  const field = page.getByLabel("私密笔记");
  await field.fill(note + "字");
  await expect(page.getByText("281 / 280 个字符")).toBeVisible();
  await expect(button(page, "保存详情")).toBeDisabled();
  await field.fill(note);
  const dialogs: string[] = [];
  page.on("dialog", async (dialog) => {
    dialogs.push(dialog.message());
    await dialog.dismiss();
  });
  await field.focus();
  await field.dispatchEvent("compositionstart");
  for (const key of ["Escape", "Enter"]) {
    await field.dispatchEvent("keydown", { key, isComposing: true });
  }
  await expect(button(page, "保存详情")).toBeDisabled();
  await field.dispatchEvent("compositionend");
  await field.dispatchEvent("keydown", { key: "Escape", keyCode: 229 });
  expect(dialogs).toEqual([]);
  await expect(button(page, "保存详情")).toBeEnabled();
  const original = page.url();
  await page.evaluate(() => history.back());
  await expect.poll(() => dialogs).toEqual(["放弃对棋谱详情的修改吗？"]);
  await expect(page).toHaveURL(original);
  await expect(field).toHaveValue(note);
  await languagePicker(page).selectOption({ label: "English" });
  await expect(page.getByLabel("Private title")).toHaveValue(title);
  await button(page, "Save details").click();
  await expect(button(page, "Edit details")).toBeVisible();
  await page.reload();
  await button(page, "Edit details").click();
  await expect(page.getByLabel("Private note")).toHaveValue(note);
  await button(page, "Back to replay").click();
  await button(page, "Share replay").click();
  const url = await page.getByLabel("Replay link", { exact: true }).inputValue();
  const json = Buffer.from(new URL(url).hash.slice("#g2r1=".length), "base64url").toString();
  expect(json).not.toMatch(/收官|先看横线|metadata|ui-language/);
});

test("a lazy-load failure and browser Back stay in the selected language", async ({ page }) => {
  await page.route("**/assets/LocalMatchRoute-*.js", (route) => route.abort());
  await page.goto("/");
  await button(page, "中文").click();
  await link(page, "下棋").click();
  await expect(page.getByRole("heading", { name: "无法打开页面" })).toBeVisible();
  await expect(page).toHaveTitle("无法打开页面 | 五子棋");
  await languagePicker(page).selectOption({ label: "English" });
  await expect(button(page, "Reload")).toBeVisible();
  await page.goBack();
  await expect(link(page, "Play")).toBeVisible();
  await expect(page).toHaveTitle(/An old favorite/);
  await page.goto("/player/?id=bad!");
  await languagePicker(page).selectOption({ label: "中文" });
  await expect(page.getByText("请向对方索取完整的主页链接。")).toBeVisible();
  await page.goto("/replay/shared/#g2r2=bad");
  await expect(page.getByText(/暂不支持这个版本/)).toBeVisible();
  await page.goto("/replay/shared/");
  await expect(page.getByText(/链接不完整/)).toBeVisible();
});

test.describe("match settings by touch", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("a rotated board fits, keeps its position and accepts a move after switching", async ({ page }) => {
    await page.goto("/match/local/");
    const canvas = page.locator("canvas").first();
    await expect(canvas).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 844, height: 390 });
    // The 66dvh frame is 257.4px tall. WebKit rounds the canvas and
    // intersection rectangle separately (less than a quarter pixel).
    await expect(canvas).toBeInViewport({ ratio: 0.999 });
    const landscape = await boardRect(page);
    await link(page, "Settings").tap();
    await button(page, "中文").tap();
    await link(page, "返回对局").tap();
    await expect(canvas).toBeInViewport({ ratio: 0.999 });
    await expect.poll(() => boardRect(page)).toEqual(landscape);
    await canvas.tap();
    await expect(page.getByRole("gridcell", { name: /^H8，黑子/ })).toHaveCount(1);
  });

  test("returning without placing a pending stone is identical with and without a switch", async ({ page }) => {
    await page.goto("/match/local/");
    for (const change of [false, true]) {
      const canvas = page.locator("canvas").first();
      await expect(canvas).toBeVisible();
      await canvas.tap();
      await expect(button(page, "Place")).toBeEnabled();
      await link(page, "Settings").tap();
      if (change) await button(page, "中文").tap();
      await link(page, change ? "返回对局" : "Back to game").tap();
      await expect(button(page, change ? "落子" : "Place")).toBeDisabled();
      await expect(page.getByTestId("match-move-count")).toHaveText(change ? "手数 0" : "Move 0");
    }
    await expect(page.getByRole("grid", { name: "五子棋棋盘" })).toBeVisible();
    await expect(page.getByRole("gridcell", { name: /空位/ })).toHaveCount(225);
  });
});

test("the second example keeps its uncertain verdict and running playback in both languages", async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto("/guide/#examples");
  await languagePicker(page).selectOption({ label: "中文" });
  await link(page, "打开棋谱 · 这手你会怎么下？").click();
  const move = page.getByTestId("replay-move-count");
  const verdict = page.getByTestId("replay-analysis-status");
  await expect(move).toHaveText("手数 26 / 36");
  await expect(verdict).toHaveText("黑棋也许能挡住", { timeout: 120_000 });
  const source = page.url();
  await languagePicker(page).selectOption({ label: "English" });
  await expect(verdict).toHaveText("Black may escape");
  await button(page, "Play automatically").click();
  await expect(button(page, "Pause")).toBeVisible();
  await languagePicker(page).selectOption({ label: "中文" });
  await expect(button(page, "暂停")).toBeVisible();
  await expect(move).toHaveText(/^手数 (2[7-9]|3[0-5]) \/ 36$/);
  await button(page, "暂停").click();
  const paused = await move.innerText();
  await languagePicker(page).selectOption({ label: "English" });
  await expect(button(page, "Play automatically")).toBeVisible();
  await expect(move).toHaveText(paused.replace("手数", "Move"));
  expect(page.url()).toBe(source);
});

test("a direct entry in Chinese announces the pending screen before the route arrives", async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, "zh-Hans"), preference);
  let resume!: () => void;
  const ready = new Promise<void>((resolve) => { resume = resolve; });
  await page.route("**/assets/SettingsRoute-*.js", async (route) => {
    await ready;
    await route.continue();
  });
  await page.goto("/settings", { waitUntil: "domcontentloaded" });
  try {
    await expect(page.locator("main[aria-busy]")).toHaveText("正在加载设置…");
    await expect(page).toHaveTitle("正在加载设置… | 五子棋");
  } finally {
    resume();
  }
  await expect(page).toHaveTitle("设置 | 五子棋");
});
