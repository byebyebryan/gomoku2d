# Gomoku2D Fonts

The web app serves its fonts locally. See `/visuals/` for live samples.

## Runtime Fonts

- `PixelOperator.ttf`: body copy and general UI text
- `PixelOperator-Bold.ttf`: display text, labels, buttons, and three-digit board sequence numbers
- `PixelOperator8-Bold.ttf`: one- and two-digit board result/replay sequence numbers
- `GomokuHan.woff2` supplies Simplified Chinese UI text and punctuation. Latin letters and numbers keep the PixelOperator faces.
- `GomokuPicker.woff2` contains just the Chinese language labels from `src/i18n/languages.ts`. An English first visit can show 中文 and 老程 without requesting the full UI subset.
- `GomokuTitle.woff2` contains original 16 × 16 lettering for the selectable 五子棋 and 老程的五子棋 headings on Home. Their six glyphs are drawn in the build script and covered by the project MIT license.

The other PixelOperator variants are kept as source options for future UI or
canvas tuning. See [LICENSE.txt](LICENSE.txt) for PixelOperator.

## Updating the Chinese fonts

Gomoku Han and Gomoku Picker are renamed subsets of the 12 px proportional
Simplified Chinese face from [Fusion Pixel Font 2026.11.10](https://github.com/TakWolf/fusion-pixel-font/releases/tag/2026.11.10).
The [Open Font License and contributor notices](GomokuHan-OFL.txt) are
also embedded in both WOFF2 files. The main subset covers the Han characters
and East Asian punctuation in the shipped catalogs under `src/i18n/`.
Text fields and characters outside the subsets use system fonts.

Run the coverage check from `gomoku-web/` after editing Chinese copy.

```sh
uv run --script scripts/build_chinese_fonts.py --check
```

To refresh the committed files, download the pinned
[upstream ZIP](https://github.com/TakWolf/fusion-pixel-font/releases/download/2026.11.10/fusion-pixel-font-12px-proportional-ttf.woff2-v2026.11.10.zip)
outside the repository. The script verifies the archive SHA-256 before
reading `fusion-pixel-12px-proportional-zh_hans.ttf.woff2` and its notices.

```sh
uv run --script scripts/build_chinese_fonts.py /path/to/fusion-pixel-font-12px-proportional-ttf.woff2-v2026.11.10.zip
uv run --script scripts/build_chinese_fonts.py --check
```

Normal web builds read the checked-in fonts directly and require no font tooling.
