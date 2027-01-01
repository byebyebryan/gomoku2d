import type { Page } from "@playwright/test";

import { cloudTestOrigins, expect, fixtureId, projectId, signIn, test } from "./helpers.js";

// Keep the *real* release chunk pending. A static import or modulepreload
// dependency on the critical path will leave the board or save control stuck.
const firebaseScript = /\/assets\/firebase-[\w-]+\.js$/;

function holdFirebase(page: Page) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const requests = new Set<string>();
  const ready = page.route(firebaseScript, async (route) => {
    requests.add(route.request().url());
    await gate;
    await route.fallback();
  });
  return { ready, release, requests };
}

async function openExample(page: Page) {
  await page.goto("/guide/#examples", { waitUntil: "commit" });
  await page.getByRole("link", { name: /^Open replay/ }).first().click({ noWaitAfter: true });
}

function guestEntries(page: Page) {
  return page.evaluate(() => {
    const library = JSON.parse(localStorage.getItem("gomoku2d.replay-library.v2") ?? "{}");
    return library.owners?.guest?.entries ?? [];
  });
}

async function playOneMove(page: Page) {
  await page.goto("/", { waitUntil: "commit" });
  await page.getByRole("link", { name: "Play", exact: true }).click();
  await expect(page.getByTestId("match-move-count")).toHaveText("Move 0");
  const board = page.locator("canvas").first();
  await expect(board).toBeVisible();
  await board.click();
  await expect(page.getByTestId("match-move-count")).toHaveText("Move 2", { timeout: 20_000 });
}

test("a pending Firebase download leaves play, save and local replay browsing available", async ({ page }) => {
  const hold = holdFirebase(page);
  await hold.ready;
  try {
    await playOneMove(page);
    expect(hold.requests.size).toBeGreaterThan(0);
    await openExample(page);
    await page.getByRole("button", { name: "Save in this browser", exact: true }).click();
    await expect(page.getByText("Saved in this browser.", { exact: true })).toBeVisible();
    await page.goto("/profile/?tab=saved", { waitUntil: "commit" });
    await expect(page.getByText(/Guest replays stay in this browser/)).toBeVisible();
    await page.getByRole("link", { name: /^Replay “/ }).click();
    await expect(page).toHaveURL(/\/replay\/portable-/);
    await expect(page.getByRole("button", { name: "Saved replay", exact: true })).toBeVisible();
    expect(await guestEntries(page)).toHaveLength(1);
  } finally {
    hold.release();
  }
});

test("a failed Firebase chunk does not disable guest play or persistence", async ({ page }) => {
  let failures = 0;
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route(firebaseScript, async (route) => {
    failures++;
    await route.abort("failed");
  });
  await playOneMove(page);
  expect(failures).toBeGreaterThan(0);
  await openExample(page);
  await page.getByRole("button", { name: "Save replay", exact: true }).click();
  await expect(page.getByText("Saved in this browser.", { exact: true })).toBeVisible();
  await page.goto("/profile/?tab=saved");
  await expect(page.getByRole("link", { name: /^Replay “/ })).toHaveCount(1);
  const signIn = page.getByRole("button", { name: "Sign in", exact: true });
  const notice = page.getByText("We couldn’t check your account. Reload the page to try again.");
  await expect(signIn).toBeDisabled();
  await expect(notice).toBeVisible();
  await expect(page.getByText("Check your connection and try signing in again.")).toHaveCount(0);

  await page.unroute(firebaseScript);
  await page.reload();
  await expect(signIn).toBeEnabled();
  await expect(notice).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Replay “/ })).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("restoring an account never imports a replay saved while identity was unknown", async ({ page }) => {
  const uid = await signIn(page, fixtureId("slow-owner") + "@example.test");
  const sync = page.getByText("Sync is on for settings and game history.");
  await expect(sync).toBeVisible();
  const library = cloudTestOrigins.firestore + "/v1/projects/" + projectId
    + "/databases/(default)/documents/replay_libraries/" + encodeURIComponent(uid);
  const remoteStatus = async () => (await fetch(library, { headers: { Authorization: "Bearer owner" } })).status;
  expect(await remoteStatus()).toBe(404);
  const hold = holdFirebase(page);
  await hold.ready;
  try {
    await openExample(page);
    const action = page.getByRole("button", { name: "Save in this browser", exact: true });
    await expect(action).toBeEnabled();
    expect(hold.requests.size).toBeGreaterThan(0);
    await action.click();
    await expect(page.getByRole("button", { name: "Saved replay", exact: true })).toBeVisible();
    expect(await guestEntries(page)).toHaveLength(1);
    expect(await remoteStatus()).toBe(404);
  } finally {
    hold.release();
  }
  const saved = await guestEntries(page);
  await expect(page.getByRole("button", { name: "Save replay", exact: true })).toBeEnabled();
  await page.goto("/profile/?tab=saved");
  await expect(sync).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy guest replays to account (1)", exact: true })).toBeEnabled();
  await expect(page.getByRole("link", { name: /^Replay “/ })).toHaveCount(0);
  expect(await remoteStatus()).toBe(404);
  expect(await guestEntries(page)).toEqual(saved);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await page.goto("/profile/?tab=saved");
  await expect(page.getByRole("link", { name: /^Replay “/ })).toHaveCount(1);
  expect(await guestEntries(page)).toEqual(saved);
  expect(await remoteStatus()).toBe(404);
});
