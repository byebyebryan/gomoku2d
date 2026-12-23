import { afterEach, describe, expect, it } from "vitest";

import { updateHead } from "./discovery";
import pages from "./public_pages.json";

describe("public route metadata", () => {
  const original = document.head.innerHTML;
  afterEach(() => { document.head.innerHTML = original; });

  it("gives public pages distinct content and clears canonicals on private routes", () => {
    const head = document.head;
    expect(new Set(pages.map(page => page.title)).size).toBe(pages.length);
    expect(new Set(pages.map(page => page.description)).size).toBe(pages.length);
    for (const page of pages) {
      updateHead(page.path);
      const url = "https://gomoku2d.byebyebryan.com" + page.path;
      expect(head.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
      expect(head.querySelector('link[rel="canonical"]')).toHaveAttribute("href", url);
      expect(head.querySelector('meta[property="og:url"]')).toHaveAttribute("content", url);
      expect(head.querySelector('meta[property="og:title"]')).toHaveAttribute("content", page.title);
      expect(head.querySelector('meta[name="description"]')).toHaveAttribute("content", page.description);
      expect(head.querySelector('meta[name="robots"]')).toHaveAttribute("content", "index,follow");
    }
    for (const path of ["/profile/", "/player/", "/match/local/", "/replay/shared/", "/replay/never-send/"]) {
      updateHead(path);
      expect(head.querySelector('link[rel="canonical"],meta[property="og:url"]')).toBeNull();
      expect(head.innerHTML).not.toContain("never-send");
      expect(head.querySelector('meta[name="robots"]')).toHaveAttribute("content", "noindex,nofollow");
    }
    updateHead("/guide/");
    expect(head.querySelectorAll('meta[property="og:url"]')).toHaveLength(1);
    expect(head.querySelector('meta[name="robots"]')).toHaveAttribute("content", "index,follow");
  });
});
