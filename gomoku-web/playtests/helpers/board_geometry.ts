import { expect, type Page } from "@playwright/test";

/** Compare document positions even when navigating from a scrolled Guide. */
export async function boardRect(page: Page, { waitForFonts = true } = {}) {
  const boxes = await page.locator("canvas").first().evaluate(async (canvas, waitForFonts) => {
    if (waitForFonts) await document.fonts.ready;
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const rect = (element: Element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return [x + window.scrollX, y + window.scrollY, width, height].map(Math.round);
    };
    const host = canvas.parentElement!;
    return { canvas: rect(canvas), host: rect(host), keyboard: rect(host.querySelector('[role="grid"]')!) };
  }, waitForFonts);
  expect(boxes.canvas).toEqual(boxes.host);
  expect(boxes.keyboard).toEqual(boxes.host);
  expect(boxes.canvas[2]).toBeGreaterThan(0);
  expect(boxes.canvas[2]).toBe(boxes.canvas[3]);
  return boxes.canvas;
}
