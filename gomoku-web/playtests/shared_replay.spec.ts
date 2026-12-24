import { expect, test } from "@playwright/test";

import { languagePicker } from "./helpers/language.js";
import { boardRect } from "./helpers/board_geometry.js";

const WIN_MOVES = [110, 0, 111, 1, 112, 2, 113, 3, 114];

function sharedLink(overrides: Record<string, unknown> = {}) {
  const wire = {
    v: 1, r: "freestyle", m: Buffer.from(WIN_MOVES).toString("base64url"),
    b: { k: "h", n: "Alice", u: "alice-public" }, w: { k: "h", n: "Bob" },
    at: 4,
    ...overrides,
  };
  return `/replay/shared/#g2r1=${Buffer.from(JSON.stringify(wire)).toString("base64url")}`;
}

test("playing from a winning position does not mark every empty cell as a counter threat", async ({ page }) => {
  // Black can complete I8–L5 at M4. White's threes must not add pink or purple hints.
  const moves = [
    25, 39, 33, 40, 51, 49, 55, 50, 62, 52, 66, 53, 68, 54, 69, 56, 70, 61, 71, 63,
    82, 64, 84, 65, 85, 67, 95, 72, 96, 81, 98, 97, 99, 127, 113, 129, 114, 130, 57,
  ];
  await page.goto(sharedLink({ m: Buffer.from(moves).toString("base64url"), at: moves.length - 1 }));
  await page.getByRole("button", { name: "Play from here", exact: true }).click();
  const win = page.getByRole("gridcell", { name: "M4: empty, winning move", exact: true });
  await expect(win).toHaveCount(1);
  await expect(page.getByRole("gridcell", { name: /winning move evidence/ })).toHaveCount(4);
  await expect(page.getByRole("gridcell", { name: /counter threat|forcing-three response/ })).toHaveCount(0);
  await win.press("Enter");
  await expect(page.getByTestId("match-status")).toHaveText("Guest wins");
});

test("a language hint preserves the public return and opening, and stays out of the shared link", async ({ page }) => {
  const replay = sharedLink({ b: { k: "h", n: "Alice" } });
  const withReturn = replay.replace("/#", "/?fromUid=alice-public&fromPage=2#");
  await page.goto(withReturn.replace("&fromPage", "&lang=zh&fromPage"));
  await expect(page.getByTestId("replay-move-count")).toHaveText("手数 4 / 9");
  await expect(page).toHaveURL(withReturn);
  await page.getByRole("button", { name: "分享链接", exact: true }).click();
  const copied = await page.getByLabel("棋谱链接", { exact: true }).inputValue();
  expect(copied).toBe(new URL(replay, page.url()).href);
  await page.getByRole("button", { name: "返回复盘", exact: true }).click();
  await page.getByRole("button", { name: "返回公开主页" }).click();
  await expect(page).toHaveURL(/\/player\/\?id=alice-public&page=2$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hans");
  await page.goto(copied);
  await expect(page.getByTestId("replay-move-count")).toHaveText("Move 4 / 9");
});

test("public replay keeps the canvas, names and keyboard grid in place across language changes", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const name = "下完这盘再下一盘";
  const replay = sharedLink({ b: { k: "h", n: name, u: "alice-public" } });
  await page.goto(replay.replace("/#", "/?fromUid=alice-public&fromPage=2#"));
  const header = page.locator("main > header");
  await expect(header.getByRole("button", { name: "Return to public profile" })).toBeVisible();
  for (const [width, height] of [[320, 800], [390, 844], [430, 932], [500, 720], [721, 900], [768, 1024], [981, 768], [1024, 768], [1241, 900]]) {
    await page.setViewportSize({ width, height });
    const initial = await boardRect(page);
    for (const language of ["中文", "老程", "English"]) {
      await languagePicker(header).selectOption({ label: language });
      await expect(page.getByTestId("replay-move-count")).toContainText("4 / 9");
      await expect(page.getByTestId("replay-player-row-black")).toContainText(name);
      expect(await boardRect(page), `${width} × ${height}, ${language}`).toEqual(initial);
    }
  }
});

test("shared replay loads directly, preserves names and position, and never imports on open", async ({ page }) => {
  const databaseRequests: string[] = [];
  page.on("request", (request) => {
    if (/firestore\.googleapis\.com|google\.firestore/.test(request.url())) databaseRequests.push(request.url());
  });
  const response = await page.goto(sharedLink());
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Replay Analysis" })).toBeVisible();
  await expect(page.getByTestId("replay-move-count")).toHaveText("Move 4 / 9");
  await expect(page.getByTestId("replay-player-row-black")).toContainText("Alice");
  await expect(page.getByTestId("replay-player-row-white")).toContainText("Bob");
  await expect(page.getByRole("link", { name: "Alice" })).toHaveAttribute("href", "/player/?id=alice-public");
  await page.getByRole("button", { name: "Forward 1 move", exact: true }).click();
  await expect(page.getByTestId("replay-move-count")).toHaveText("Move 5 / 9");
  await expect(page.getByTestId("replay-analysis-status")).not.toHaveText("");
  const historyCount = await page.evaluate(() => {
    const local = JSON.parse(localStorage.getItem("gomoku2d.local-profile.v5") ?? "{}");
    return local.state?.matchHistory?.replayMatches?.length ?? 0;
  });
  expect(historyCount).toBe(0);
  expect(databaseRequests).toEqual([]);
});

test("public replay controls fit with enlarged text in either language", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto(sharedLink().replace("/#", "/?fromUid=alice-public&fromPage=2#"));
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  const header = page.locator("main > header");
  const checkRow = async (back: string, profile: string, home: string) => {
    await expect(header.getByRole("button", { name: back })).toBeInViewport({ ratio: 1 });
    await expect(header.getByRole("link", { name: profile })).toBeInViewport({ ratio: 1 });
    await expect(header.getByRole("link", { name: home })).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  };
  await checkRow("Return to public profile", "My profile", "Home");
  await languagePicker(header).selectOption({ label: "中文" });
  await checkRow("返回公开主页", "我的", "首页");
  await header.getByRole("button", { name: "返回公开主页" }).click();
  await expect(page).toHaveURL(/\/player\/\?id=alice-public&page=2$/);
});

test("share preview controls exported names and has a usable clipboard fallback", async ({ page }, testInfo) => {
  await page.goto(sharedLink());
  await page.getByRole("button", { name: "Share replay", exact: true }).click();
  const input = page.getByRole("textbox", { name: "Replay link", exact: true });
  await expect(input).toHaveValue(/\/replay\/shared\/#g2r1=/);
  const exported = async () => JSON.parse(Buffer.from(
    new URL(await input.inputValue()).hash.slice("#g2r1=".length), "base64url",
  ).toString("utf8"));
  await expect(page.getByRole("button", { name: "After move 4", exact: true })).toHaveAttribute("aria-pressed", "true");
  const finalMove = page.getByRole("button", { name: "Final board", exact: true });
  await finalMove.focus();
  await finalMove.press("Enter");
  expect((await exported()).at).toBe(9);
  await page.getByRole("button", { name: "After move 4", exact: true }).click();
  await page.getByRole("button", { name: "Generic names", exact: true }).click();
  const copied = await input.inputValue();
  const json = JSON.parse(Buffer.from(new URL(copied).hash.slice("#g2r1=".length), "base64url").toString("utf8"));
  expect(json.b).toEqual({ k: "h", n: "Player 1" });
  expect(json.w).toEqual({ k: "h", n: "Player 2" });
  expect(json.at).toBe(4);
  const sharing = page.getByRole("region", { name: "Replay sharing" });
  await sharing.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath("share-desktop.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await sharing.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath("share-mobile.png") });
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", {
    configurable: true, value: { writeText: async () => { throw new Error("Clipboard denied"); } },
  }));
  await page.getByRole("button", { name: "Copy link", exact: true }).click();
  await expect(sharing.getByRole("status"))
    .toContainText("Copy the selected replay link.");
  await expect(input).toBeFocused();
});

test("sharing replaces the replay deck, pauses playback and returns to the same position", async ({ page }, testInfo) => {
  await page.goto(sharedLink());
  const board = page.getByRole("grid", { name: "Gomoku board" });
  const boardCanvas = page.locator("canvas");
  await expect(boardCanvas).toBeVisible();
  const canvasHandle = await boardCanvas.elementHandle();
  await page.getByRole("button", { name: "Play automatically", exact: true }).click();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  const share = page.getByRole("button", { name: "Share replay", exact: true });
  await share.click();
  const back = page.getByRole("button", { name: "Back to replay", exact: true });
  await expect(back).toBeFocused();
  await expect(page.getByRole("heading", { name: "Share replay", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Forward 1 move", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save replay", exact: true })).toHaveCount(0);
  await expect(board).toBeVisible();
  expect(await canvasHandle!.evaluate((element) => element.isConnected)).toBe(true);
  const input = page.getByRole("textbox", { name: "Replay link", exact: true });
  const opened = await input.inputValue();
  const at = JSON.parse(Buffer.from(new URL(opened).hash.slice("#g2r1=".length), "base64url").toString("utf8")).at;
  await page.getByRole("button", { name: "Generic names", exact: true }).click();
  await input.focus();
  await page.keyboard.press("Escape");
  await expect(share).toBeFocused();
  await expect(page.getByTestId("replay-move-count")).toHaveText(`Move ${at} / 9`);
  await expect(page.getByRole("button", { name: "Play automatically", exact: true })).toBeVisible();
  await expect(back).toHaveCount(0);
  await share.click();
  await expect(page.getByRole("button", { name: "Generic names", exact: true })).toHaveAttribute("aria-pressed", "true");
  await back.click();
  await expect(share).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  await share.click();
  await expect(back).toBeInViewport();
  await page.screenshot({ path: testInfo.outputPath("share-swap-mobile.png"), animations: "disabled" });
  await back.click();
  await expect(share).toBeFocused();
  await expect(page.getByTestId("replay-move-count")).toHaveText(`Move ${at} / 9`);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await share.click();
  expect(await page.getByRole("region", { name: "Replay sharing" }).evaluate((element) => getComputedStyle(element).animationName)).toBe("none");
});

for (const [label, link] of [
  ["missing game", "/replay/shared/"],
  ["empty payload", "/replay/shared/#g2r1="],
  ["unsupported version", sharedLink({ v: 2 })],
  ["moves after a win", sharedLink({ m: Buffer.from([...WIN_MOVES, 224]).toString("base64url") })],
  ["malformed encoding", "/replay/shared/#g2r1=***"],
] as const) {
  test(`shared replay rejects ${label}`, async ({ page }) => {
    await page.goto(link);
    await expect(page.getByRole("heading", { name: "Replay unavailable" })).toBeVisible();
    const message = label === "missing game" || label === "empty payload"
      ? "This link is missing the game. Ask the sender to copy the full replay link again."
      : "We couldn’t read this replay. Ask the sender for a new link.";
    await expect(page.getByText(message, { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Share replay", exact: true })).toHaveCount(0);
  });
}

test("the link preview preserves literal names and the original aliases in either language", async ({ page }) => {
  for (const [black, white] of [["Black", "访客"], ["Guest", "Normal Bot"]]) {
    await page.goto(sharedLink({ b: { k: "h", n: black, u: "alice-public" }, w: { k: "h", n: white } }));
    await page.getByRole("button", { name: "Share replay", exact: true }).click();
    const original = await page.getByLabel("Replay link", { exact: true }).inputValue();
    await languagePicker(page).selectOption({ label: "中文" });
    const preview = page.getByRole("group", { name: "链接预览" });
    await expect(preview).toContainText(black);
    await expect(preview).toContainText(white);
    const link = page.getByLabel("棋谱链接", { exact: true });
    await expect(link).toHaveValue(original);
    await page.getByRole("button", { name: "用代称" }).click();
    await expect(preview).toContainText("Player 1");
    await expect(preview).toContainText("Player 2");
    const generic = await link.inputValue();
    const json = JSON.parse(Buffer.from(new URL(generic).hash.slice("#g2r1=".length), "base64url").toString());
    expect(json.b).toEqual({ k: "h", n: "Player 1" });
    expect(json.w).toEqual({ k: "h", n: "Player 2" });
    await languagePicker(page).selectOption({ label: "English" });
    await expect(page.getByLabel("Replay link", { exact: true })).toHaveValue(generic);
    await page.getByRole("button", { name: "Back to replay", exact: true }).click();
  }
});
