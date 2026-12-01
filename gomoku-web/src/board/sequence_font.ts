export const SEQUENCE_FONT_FAMILY = '"PixelOperator8Bold", "PixelOperatorBold", "PixelOperator", monospace';
export const SEQUENCE_COMPACT_FONT_FAMILY = '"PixelOperatorBold", "PixelOperator", monospace';

type BoardFontSet = Pick<FontFaceSet, "load">;

const BOARD_FONT_LOADS = ["24px PixelOperator8Bold", "24px PixelOperatorBold"] as const;

function defaultFontSet(): BoardFontSet | undefined {
  if (typeof document === "undefined" || !("fonts" in document)) {
    return undefined;
  }

  return document.fonts;
}

export async function loadBoardFonts(fonts: BoardFontSet | undefined = defaultFontSet()): Promise<void> {
  if (!fonts) {
    return;
  }

  await Promise.allSettled(BOARD_FONT_LOADS.map((font) => fonts.load(font)));
}
