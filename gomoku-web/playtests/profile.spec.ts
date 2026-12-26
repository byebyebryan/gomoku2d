import { expect, test, type Page } from "@playwright/test";

import { seedLocalSavedMatch } from "./helpers/local_history.js";

test("guest profile persists locally and renders saved local matches", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto("/profile");

  await expect(page.getByRole("heading", { name: "Profile", exact: true })).toBeVisible();
  await expect(page.getByText("Reduced motion")).toHaveCount(0);
  await expect(page.getByText("Sound")).toHaveCount(0);

  const displayName = page.getByLabel("Name");
  await displayName.fill("Bryan Guest");
  await page.reload();
  await expect(displayName).toHaveValue("Bryan Guest");

  await expect(page.getByText("Default rule")).toHaveCount(0);
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await page.getByRole("button", { name: "Renju" }).click();

  await page.getByRole("link", { name: "Play" }).click();
  await expect(page.getByRole("heading", { name: "Local game" })).toBeVisible();
  await expect(page.getByText("Bryan Guest to move")).toBeVisible();
  await expect(page.getByTestId("match-rule")).toHaveText("Renju");

  await seedLocalSavedMatch(page, {
    displayName: "Bryan Guest",
    id: "fixture-finished-match",
    moves: [
      { col: 7, row: 7 },
      { col: 6, row: 5 },
      { col: 8, row: 7 },
      { col: 6, row: 6 },
      { col: 9, row: 7 },
      { col: 6, row: 7 },
    ],
    preferredVariant: "renju",
    savedAt: "2026-04-22T18:30:00.000Z",
    status: "white_won",
    variant: "renju",
  });

  await page.goto("/profile");

  await expect(page.getByText("Loss", { exact: true })).toBeVisible();
  await expect(page.getByText("Wins", { exact: true })).toBeVisible();
  await expect(page.getByText("Losses", { exact: true })).toBeVisible();
  await expect(page.getByText("Draws", { exact: true })).toBeVisible();
  await expect(page.getByText("vs Normal Bot")).toBeVisible();
  await expect(page.locator("ol li").first()).toContainText("Renju");
  const overflowMetrics = await page.evaluate(() => {
    const historyBody = document.querySelector('[class*="historyBody"]');

    return {
      historyBodyClientWidth: (historyBody as HTMLElement | null)?.clientWidth ?? 0,
      historyBodyScrollWidth: (historyBody as HTMLElement | null)?.scrollWidth ?? 0,
      pageClientWidth: document.documentElement.clientWidth,
      pageScrollWidth: document.documentElement.scrollWidth,
    };
  });

  expect(overflowMetrics.pageScrollWidth - overflowMetrics.pageClientWidth).toBeLessThanOrEqual(2);
  expect(overflowMetrics.historyBodyScrollWidth - overflowMetrics.historyBodyClientWidth).toBeLessThanOrEqual(2);

  await displayName.fill("Bryan Prime");
  await expect(displayName).toHaveValue("Bryan Prime");

  await page.getByRole("button", { name: "Reset profile" }).click();
  await expect(
    page.getByText("Reset this local profile? This clears its settings, games, guest replays and cached analysis in this browser."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(displayName).toHaveValue("Guest");
  await expect(page.getByRole("tab", { name: "My games" })).toBeVisible();
});

test("profile history keeps summary pinned while the history list scrolls", async ({ page }) => {
  await page.goto("/profile");

  await expect(page.getByRole("heading", { name: "Profile", exact: true })).toBeVisible();
  await expect(page.getByText("Games", { exact: true })).toBeVisible();
  await expect(page.getByText("Wins", { exact: true })).toBeVisible();
  await expect(page.getByText("Losses", { exact: true })).toBeVisible();
  await expect(page.getByText("Draws", { exact: true })).toBeVisible();

  await page.evaluate(() => {
    const historyBody = document.querySelector('[class*="historyBody"]');
    if (!historyBody) {
      throw new Error("history body not found");
    }

    const filler = document.createElement("div");
    filler.setAttribute("data-testid", "profile-history-growth-fixture");
    filler.style.display = "grid";
    filler.style.gap = "12px";
    filler.style.marginTop = "16px";

    for (let index = 0; index < 18; index += 1) {
      const row = document.createElement("div");
      row.textContent = `Fixture match ${index + 1}`;
      row.style.padding = "14px";
      row.style.border = "1px solid rgba(255, 255, 255, 0.12)";
      row.style.background = "rgba(255, 255, 255, 0.04)";
      filler.appendChild(row);
    }

    historyBody.appendChild(filler);
  });

  await page.waitForTimeout(100);

  const metrics = await page.evaluate(() => {
    const historyBody = document.querySelector('[class*="historyBody"]');

    if (!historyBody) {
      return null;
    }

    return {
      historyBodyClientHeight: (historyBody as HTMLElement).clientHeight,
      historyBodyScrollHeight: (historyBody as HTMLElement).scrollHeight,
      pageClientHeight: document.documentElement.clientHeight,
      pageHeight: document.documentElement.scrollHeight,
    };
  });

  expect(metrics).not.toBeNull();
  expect(metrics!.pageHeight - metrics!.pageClientHeight).toBeLessThanOrEqual(2);
  expect(metrics!.historyBodyScrollHeight).toBeGreaterThan(metrics!.historyBodyClientHeight);
});

test("profile uses quieter labels and compact shared action defaults", async ({ page }) => {
  await page.goto("/profile");

  await expect(page.getByRole("heading", { name: "Profile", exact: true })).toBeVisible();

  const metrics = await page.evaluate(() => {
    const sectionLabel = document.querySelector(".uiSectionLabel");
    const fieldLabel = document.querySelector('[class*="fieldLabel"]');
    const action = Array.from(document.querySelectorAll(".uiAction")).find((element) =>
      element.textContent?.includes("Play"),
    ) as HTMLElement | undefined;
    const icon = action?.querySelector(".uiIcon") as HTMLElement | null;

    if (!sectionLabel || !fieldLabel || !action || !icon) {
      return null;
    }

    const sectionLabelStyle = window.getComputedStyle(sectionLabel);
    const fieldLabelStyle = window.getComputedStyle(fieldLabel);
    const actionStyle = window.getComputedStyle(action);
    const iconStyle = window.getComputedStyle(icon);

    return {
      actionGap: actionStyle.gap,
      actionPaddingLeft: actionStyle.paddingLeft,
      actionPaddingRight: actionStyle.paddingRight,
      fieldLabelOpacity: Number(fieldLabelStyle.opacity),
      iconWidth: Number.parseFloat(iconStyle.width),
      sectionLabelOpacity: Number(sectionLabelStyle.opacity),
    };
  });

  expect(metrics).not.toBeNull();
  expect(metrics!.sectionLabelOpacity).toBeLessThan(1);
  expect(metrics!.fieldLabelOpacity).toBeLessThan(1);
  expect(metrics!.actionGap).toBe("8px");
  expect(metrics!.actionPaddingLeft).toBe("16px");
  expect(metrics!.actionPaddingRight).toBe("16px");
  expect(metrics!.iconWidth).toBe(24);
});

test("desktop profile prioritizes the record summary over the identity rail", async ({ page }) => {
  await page.goto("/profile");

  await expect(page.getByRole("heading", { name: "Profile", exact: true })).toBeVisible();

  await seedLocalSavedMatch(page, {
    displayName: "Guest",
    id: "fixture-match",
    moves: [
      { col: 7, row: 7 },
      { col: 7, row: 8 },
      { col: 8, row: 7 },
      { col: 8, row: 8 },
    ],
    preferredVariant: "freestyle",
    savedAt: "2026-04-22T18:30:00.000Z",
    status: "white_won",
    variant: "renju",
  });

  await page.reload();
  await expect(page.getByRole("heading", { name: "Profile", exact: true })).toBeVisible();
  const games = page.getByRole("tabpanel", { name: "My games", exact: true });
  await expect(games.getByText("Games", { exact: true })).toBeVisible();
  await expect(games.getByRole("button", { name: /^Inspect game / })).toBeVisible();

  const metrics = await page.evaluate(() => {
    const sideSection = document.querySelector('[class*="sideSection"]');
    const badge = document.querySelector('[class*="badge"]');
    const summaryValue = document.querySelector('[class*="summaryValue"]');
    const summaryGrid = document.querySelector('[class*="summaryGrid"]');
    const summaryTile = document.querySelector('[class*="summaryTile"]');
    const historyHeadLabel = document.querySelector('[class*="historyHeadLabel"]');
    const historyItem = document.querySelector('[class*="historyItem"]');

    if (
      !sideSection ||
      !badge ||
      !summaryValue ||
      !summaryGrid ||
      !summaryTile ||
      !historyHeadLabel ||
      !historyItem
    ) {
      return null;
    }

    const sideSectionStyle = window.getComputedStyle(sideSection);
    const badgeStyle = window.getComputedStyle(badge);
    const summaryValueStyle = window.getComputedStyle(summaryValue);
    const summaryGridStyle = window.getComputedStyle(summaryGrid);
    const summaryTileStyle = window.getComputedStyle(summaryTile);
    const historyHeadLabelStyle = window.getComputedStyle(historyHeadLabel);
    const historyItemStyle = window.getComputedStyle(historyItem);

    return {
      badgePaddingLeft: badgeStyle.paddingLeft,
      badgePaddingTop: badgeStyle.paddingTop,
      historyHeadLabelOpacity: Number(historyHeadLabelStyle.opacity),
      historyItemColumnGap: historyItemStyle.columnGap,
      historyItemRowGap: historyItemStyle.rowGap,
      sideSectionGap: sideSectionStyle.gap,
      sideSectionPaddingTop: sideSectionStyle.paddingTop,
      summaryGridMarginTop: summaryGridStyle.marginTop,
      summaryTileGap: summaryTileStyle.gap,
      summaryValueFontSize: Number.parseFloat(summaryValueStyle.fontSize),
    };
  });

  expect(metrics).not.toBeNull();
  expect(metrics!.sideSectionGap).toBe("12px");
  expect(metrics!.sideSectionPaddingTop).toBe("16px");
  expect(metrics!.badgePaddingTop).toBe("4px");
  expect(metrics!.badgePaddingLeft).toBe("8px");
  expect(metrics!.summaryGridMarginTop).toBe("12px");
  expect(metrics!.summaryTileGap).toBe("4px");
  expect(metrics!.summaryValueFontSize).toBeGreaterThanOrEqual(30);
  expect(metrics!.historyHeadLabelOpacity).toBeLessThanOrEqual(0.82);
  expect(metrics!.historyItemColumnGap).toBe("14px");
  expect(metrics!.historyItemRowGap).toBe("10px");
});

test("portrait profile scrolls the page instead of the history pane", async ({ page }) => {
  await page.setViewportSize({ width: 430, height: 932 });
  await page.goto("/profile");

  await expect(page.getByRole("heading", { name: "Profile", exact: true })).toBeVisible();
  await expect(page.getByRole("tab", { name: "My games" })).toBeVisible();

  await page.evaluate(() => {
    const historyBody = document.querySelector('[class*="historyBody"]');
    if (!historyBody) {
      throw new Error("history body not found");
    }

    const filler = document.createElement("div");
    filler.setAttribute("data-testid", "profile-portrait-scroll-fixture");
    filler.style.display = "grid";
    filler.style.gap = "12px";
    filler.style.marginTop = "16px";

    for (let index = 0; index < 18; index += 1) {
      const row = document.createElement("div");
      row.textContent = `Fixture match ${index + 1}`;
      row.style.padding = "14px";
      row.style.border = "1px solid rgba(255, 255, 255, 0.12)";
      row.style.background = "rgba(255, 255, 255, 0.04)";
      filler.appendChild(row);
    }

    historyBody.appendChild(filler);
  });

  const before = await page.evaluate(() => {
    const header = document.querySelector("header");
    const historyBody = document.querySelector('[class*="historyBody"]');
    const layout = document.querySelector('[class*="layout"]');
    const recordHeader = document.querySelector('[class*="recordHeader"]');

    if (!header || !historyBody || !layout || !recordHeader) {
      return null;
    }

    return {
      bodyOverflowY: window.getComputedStyle(document.body).overflowY,
      headerTop: header.getBoundingClientRect().top,
      recordHeaderBottom: recordHeader.getBoundingClientRect().bottom,
      historyOverflowY: window.getComputedStyle(historyBody).overflowY,
      layoutOverflowY: window.getComputedStyle(layout).overflowY,
      viewportHeight: window.innerHeight,
    };
  });

  expect(before).not.toBeNull();
  expect(before!.bodyOverflowY).toBe("auto");
  expect(before!.recordHeaderBottom).toBeLessThanOrEqual(before!.viewportHeight);
  expect(before!.historyOverflowY).toBe("visible");
  expect(before!.layoutOverflowY).toBe("visible");

  await page.evaluate(() => window.scrollTo(0, 200));
  await page.waitForTimeout(50);
  await expect
    .poll(async () =>
      page.evaluate(() => document.querySelector("header")?.getBoundingClientRect().top ?? 0),
    )
    .toBeLessThan(before!.headerTop - 20);
});

test("public profile tab opens by deep link and supports three-tab keyboard navigation on narrow screens", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/profile?tab=public");

  const gamesTab = page.getByRole("tab", { name: "My games", exact: true });
  const savedTab = page.getByRole("tab", { name: "Saved replays", exact: true });
  const publicTab = page.getByRole("tab", { name: "Public profile", exact: true });
  await expect(publicTab).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Public profile", exact: true })).toBeVisible();

  await publicTab.focus();
  await page.keyboard.press("Home");
  await expect(gamesTab).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowRight");
  await expect(savedTab).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("End");
  await expect(publicTab).toHaveAttribute("aria-selected", "true");

  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  const widths = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
  }));
  expect(widths.document - widths.viewport).toBeLessThanOrEqual(2);
});

async function seedProfileWin(page: Page) {
  await seedLocalSavedMatch(page, {
    displayName: "Guest",
    id: "compact-profile-landscape-history",
    moves: [
      { col: 5, row: 7 },
      { col: 0, row: 0 },
      { col: 6, row: 7 },
      { col: 1, row: 0 },
      { col: 7, row: 7 },
      { col: 2, row: 0 },
      { col: 8, row: 7 },
      { col: 3, row: 0 },
      { col: 9, row: 7 },
    ],
    preferredVariant: "freestyle",
    savedAt: "2026-10-24T12:00:00.000Z",
    status: "black_won",
    variant: "freestyle",
  });
}

for (const lang of ["en", "zh", "laocheng"]) {
  test(`short desktop profile opens a game and restores focus at 200% text (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 480 });
    await page.goto("/");
    await seedProfileWin(page);

    // WebKit can finish checking the account after the guest has scrolled.
    // Hold the optional sign-in script until the local replay is in view.
    let resume!: () => void;
    const paused = new Promise<void>((resolve) => { resume = resolve; });
    await page.route("https://apis.google.com/js/api.js*", async (route) => {
      await paused;
      await route.abort();
    });
    const inspect = page.getByRole("button", { name: lang === "en" ? /^Inspect game / : /^复盘，/ });
    try {
      await page.goto(`/profile/?lang=${lang}`, { waitUntil: "domcontentloaded" });
      await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
      await expect(inspect).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await inspect.scrollIntoViewIfNeeded();
      await expect(inspect).toBeInViewport({ ratio: 0.99 });
    } finally {
      resume();
    }
    await expect(page.getByRole("button", { name: lang === "en" ? "Sign in" : "登录", exact: true })).toBeVisible();
    await expect(inspect).toBeInViewport({ ratio: 0.99 });
    await inspect.click();
    await expect(page.getByTestId("replay-move-count")).toHaveText(/9 \/ 9$/);
    await page.getByRole("link", { name: lang === "en" ? "My games" : "我的对局", exact: true }).click();
    await expect(inspect).toBeFocused();
    await expect(inspect).toBeInViewport({ ratio: 0.99 });
    await inspect.press("Enter");
    await expect(page.getByTestId("replay-move-count")).toHaveText(/9 \/ 9$/);
  });
}

test("compact profile keeps account actions accessible across rotation and enlarged text", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/profile");
  await seedProfileWin(page);
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Name", exact: true })).toBeVisible();
  const authAction = page.locator(
    'button[aria-label="Sign in"], button[aria-label="Sign out"], button[aria-label="Checking"]',
  );
  const inspect = page.getByRole("button", { name: /^Inspect game / });
  await expect(authAction).toBeVisible();
  await expect(inspect).toBeVisible();
  await expect(page.locator("ol > li").first()).toContainText("Normal Bot");
  const controls = page.getByText("Profile controls", { exact: true });
  const reset = page.getByRole("button", { name: "Reset profile", exact: true });
  await expect(reset).toHaveCount(0);
  await controls.click();
  await expect(reset).toBeVisible();
  await reset.click();
  await expect(page.getByRole("button", { name: "Cancel", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await controls.click();

  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(controls).not.toBeVisible();
  await expect(reset).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(controls).toBeVisible();
  await expect(reset).toHaveCount(0);
  for (const [width, height, fontSize] of [
    [320, 900, "100%"], [320, 900, "200%"],
    [390, 844, "100%"], [390, 844, "200%"],
    [560, 320, "100%"], [560, 320, "200%"],
    [667, 375, "100%"], [667, 375, "200%"],
    [720, 390, "100%"], [720, 390, "200%"],
    [721, 390, "100%"], [721, 390, "200%"],
    [844, 390, "100%"], [844, 390, "200%"],
    [980, 500, "100%"], [980, 500, "200%"],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.evaluate((size) => { document.documentElement.style.fontSize = size; }, fontSize);
    await page.evaluate(() => document.fonts.ready);
    const title = await page.getByRole("heading", { name: "Profile", exact: true }).boundingBox();
    const play = await page.getByRole("link", { name: "Play", exact: true }).boundingBox();
    const overlaps = title!.x < play!.x + play!.width && title!.x + title!.width > play!.x
      && title!.y < play!.y + play!.height && title!.y + title!.height > play!.y;
    expect(overlaps).toBe(false);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);

    await expect(page.getByRole("textbox", { name: "Name", exact: true })).toBeVisible();
    await expect(authAction).toBeVisible();
    await expect(page.locator("ol > li").first()).toContainText("Normal Bot");
    for (const label of ["My games", "Saved replays", "Public profile"] as const) {
      await expect(page.getByRole("tab", { name: label, exact: true })).toBeVisible();
    }

    const metrics = await page.evaluate(() => {
      const main = document.querySelector("main") as HTMLElement | null;
      const layout = main?.querySelector('[class*="layout"]') as HTMLElement | null;
      const historyBody = main?.querySelector('[class*="historyBody"]') as HTMLElement | null;
      const historyItem = historyBody?.querySelector("ol > li") as HTMLElement | null;
      const tabs = main?.querySelector('[role="tablist"]') as HTMLElement | null;
      const auth = main?.querySelector(
        'button[aria-label="Sign in"], button[aria-label="Sign out"], button[aria-label="Checking"]',
      ) as HTMLElement | null;
      const inspect = main?.querySelector('button[id^="my-games-inspect-"]') as HTMLElement | null;
      const name = main?.querySelector('input[aria-label="Name"]') as HTMLElement | null;
      if (!main || !layout || !historyBody || !historyItem || !tabs || !auth || !inspect || !name) return null;
      const mainRect = main.getBoundingClientRect();
      const bounds = [name, auth, inspect, ...Array.from(tabs.querySelectorAll('[role="tab"]')), historyItem]
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return { left: rect.left, right: rect.right };
        });
      return {
        bounds,
        historyBodyClientWidth: historyBody.clientWidth,
        historyBodyScrollWidth: historyBody.scrollWidth,
        historyItemClientWidth: historyItem.clientWidth,
        historyItemScrollWidth: historyItem.scrollWidth,
        layoutClientWidth: layout.clientWidth,
        layoutScrollWidth: layout.scrollWidth,
        mainClientWidth: main.clientWidth,
        mainLeft: mainRect.left,
        mainRight: mainRect.right,
        mainScrollWidth: main.scrollWidth,
        tabClientWidth: tabs.clientWidth,
        tabScrollWidth: tabs.scrollWidth,
      };
    });
    expect(metrics).not.toBeNull();
    expect(metrics!.mainScrollWidth - metrics!.mainClientWidth).toBeLessThanOrEqual(1);
    expect(metrics!.layoutScrollWidth - metrics!.layoutClientWidth).toBeLessThanOrEqual(1);
    expect(metrics!.historyBodyScrollWidth - metrics!.historyBodyClientWidth).toBeLessThanOrEqual(1);
    expect(metrics!.historyItemScrollWidth - metrics!.historyItemClientWidth).toBeLessThanOrEqual(1);
    expect(metrics!.tabScrollWidth - metrics!.tabClientWidth).toBeLessThanOrEqual(1);
    for (const bounds of metrics!.bounds) {
      expect(bounds.left).toBeGreaterThanOrEqual(metrics!.mainLeft - 1);
      expect(bounds.right).toBeLessThanOrEqual(metrics!.mainRight + 1);
    }
  }

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  await page.evaluate(() => document.fonts.ready);
  const desktopTabs = await page.evaluate(() => {
    const main = document.querySelector("main") as HTMLElement | null;
    const panel = main?.querySelector('[class*="recordPanel"]') as HTMLElement | null;
    const tablist = main?.querySelector('[role="tablist"]') as HTMLElement | null;
    if (!main || !panel || !tablist) return null;
    return {
      bounds: Array.from(tablist.querySelectorAll('[role="tab"]')).map((element) => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, right: rect.right };
      }),
      mainClientWidth: main.clientWidth,
      mainScrollWidth: main.scrollWidth,
      panelRight: panel.getBoundingClientRect().right,
      tabClientWidth: tablist.clientWidth,
      tabScrollWidth: tablist.scrollWidth,
    };
  });
  expect(desktopTabs).not.toBeNull();
  expect(desktopTabs!.mainScrollWidth - desktopTabs!.mainClientWidth).toBeLessThanOrEqual(1);
  expect(desktopTabs!.tabScrollWidth - desktopTabs!.tabClientWidth).toBeLessThanOrEqual(1);
  for (const bounds of desktopTabs!.bounds) {
    expect(bounds.right).toBeLessThanOrEqual(desktopTabs!.panelRight + 1);
  }
});
