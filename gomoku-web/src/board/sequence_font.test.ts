import { describe, expect, it, vi } from "vitest";

import { loadBoardFonts } from "./sequence_font";

describe("loadBoardFonts", () => {
  it("loads both sequence number faces before canvas text is rendered", async () => {
    const fonts = {
      load: vi.fn().mockResolvedValue([]),
    };

    await loadBoardFonts(fonts);

    expect(fonts.load).toHaveBeenCalledWith("24px PixelOperator8Bold");
    expect(fonts.load).toHaveBeenCalledWith("24px PixelOperatorBold");
  });

  it("lets the app start with fallback fonts when a font download fails", async () => {
    const fonts = {
      load: vi.fn().mockResolvedValue([]).mockRejectedValueOnce(new Error("Font unavailable")),
    };

    await expect(loadBoardFonts(fonts)).resolves.toBeUndefined();
  });

  it("skips loading when the browser font loading API is unavailable", async () => {
    await expect(loadBoardFonts(undefined)).resolves.toBeUndefined();
  });
});
