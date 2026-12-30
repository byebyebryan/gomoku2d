import { cloudTestOrigins, cloudTestPorts, expect, fixtureId, protectContext, readProfile, signIn, test } from "./helpers.js";

// The configured Auth domain is 127.0.0.1. Visiting the same build on
// localhost selects the public popup policy without leaving loopback.
const game = new URL(cloudTestOrigins.preview);
game.hostname = "localhost";
const profile = new URL("/profile/?tab=saved", game).href;

test.use({ hasTouch: true });

test("popup-only sign-in restores a saved replay without loading the helper on startup", async ({ page, browser }) => {
  test.setTimeout(75_000);
  const helpers: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.hostname === "apis.google.com" ||
        (url.port === String(cloudTestPorts.auth) && url.pathname.includes("/auth/iframe"))) {
      helpers.push(url.pathname);
    }
  });
  await page.goto(profile);
  const login = page.getByRole("button", { name: "Sign in", exact: true });
  await expect(login).toBeEnabled();
  expect(helpers).toEqual([]);

  const email = fixtureId("popup") + "@example.test";
  const uid = await signIn(page, email, { navigate: false });
  await expect.poll(async () => (await readProfile(uid))?.uid).toBe(uid);
  const synced = page.getByText("Sync is on for settings and game history.");
  await expect(synced).toBeVisible();
  expect(helpers).toContain("/js/api.js");
  expect(helpers).toContain("/emulator/auth/iframe");

  await page.goto(new URL("/guide/#examples", game).href);
  await page.getByRole("link", { name: /^Open replay/ }).first().click();
  await page.getByRole("button", { name: "Save replay", exact: true }).click();
  await expect(page.getByText("Saved to your account.", { exact: true })).toBeVisible();
  helpers.length = 0;
  await page.goto(profile);
  await expect(synced).toBeVisible();
  const replays = page.getByRole("link", { name: /^Replay “/ });
  await expect(replays).toHaveCount(1);
  const savedPath = await replays.getAttribute("href");
  if (!savedPath?.startsWith("/replay/portable-")) throw new Error("Missing saved replay fingerprint");
  await page.reload();
  await expect(synced).toBeVisible();
  await expect(replays).toHaveAttribute("href", savedPath);
  expect(helpers).toEqual([]);

  const other = await browser.newContext();
  try {
    await protectContext(other);
    const reader = await other.newPage();
    await reader.goto(profile);
    expect(await signIn(reader, email, { navigate: false })).toBe(uid);
    await expect(reader.getByRole("link", { name: /^Replay “/ })).toHaveAttribute("href", savedPath);
  } finally {
    await other.close();
  }

  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(login).toBeEnabled();
  await expect(replays).toHaveCount(0);
  await page.reload();
  await expect(login).toBeEnabled();
  await expect(replays).toHaveCount(0);
});

test("a blocked Google helper leaves guest play and a sign-in retry available", async ({ page }) => {
  const api = /^https:\/\/apis\.google\.com\/js\/api\.js(?:\?|$)/;
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let blocked = 0;
  await page.route(api, async (route) => {
    blocked++;
    await route.abort("failed");
  });
  await page.goto(profile);
  const login = page.getByRole("button", { name: "Sign in", exact: true });
  await expect(login).toBeEnabled();
  expect(blocked).toBe(0);
  await login.click();
  await expect(page.getByText("Check your connection and try signing in again.")).toBeVisible();
  expect(blocked).toBeGreaterThan(0);
  await expect(login).toBeEnabled();
  await page.getByRole("link", { name: "Play", exact: true }).click();
  await expect(page.getByTestId("match-move-count")).toHaveText("Move 0");
  await page.getByRole("gridcell", { name: /^H8:/ }).press("Enter");
  await expect(page.getByTestId("match-move-count")).toHaveText("Move 2", { timeout: 20_000 });
  await page.getByRole("link", { name: "Profile", exact: true }).click();
  await page.unroute(api);
  const uid = await signIn(page, fixtureId("retry") + "@example.test", { navigate: false });
  await expect.poll(async () => (await readProfile(uid))?.uid).toBe(uid);
  expect(errors).toEqual([]);
});
