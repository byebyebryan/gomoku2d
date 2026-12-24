# /// script
# requires-python = ">=3.10"
# dependencies = ["fonttools==4.69.1", "brotli==1.2.1"]
# ///
"""Refresh the committed webfonts when Chinese UI copy gains new glyphs."""

from hashlib import sha256
from io import BytesIO
from pathlib import Path
import re
import sys
from zipfile import ZipFile

from fontTools import subset
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

WEB = Path(__file__).resolve().parents[1]
FONTS = WEB / "assets/fonts"
CATALOGS = WEB / "src/i18n"
OFL = FONTS / "GomokuHan-OFL.txt"
UPSTREAM_SHA256 = "5dec211c35db7d5aecfe7c482c672313fa122df98510261fea1894c82088d0b3"
HAN = re.compile(r"[\u3000-\u303f\u3400-\u9fff\uff01-\uff60]")


def ui_subsets():
    # The picker must render its own labels even on an English first visit.
    # Keep it small enough to inline without loading the full Chinese UI.
    picker = (CATALOGS / "languages.ts").read_text(encoding="utf-8")
    text = "".join(
        path.read_text(encoding="utf-8") for path in CATALOGS.rglob("*")
        if path.suffix in (".ts", ".tsx") and ".test." not in path.name
    )
    return {"Gomoku Han": set(HAN.findall(text)), "Gomoku Picker": set(HAN.findall(picker))}


def read_source(source):
    data = source.read_bytes()
    if sha256(data).hexdigest() != UPSTREAM_SHA256:
        sys.exit("Expected the pinned Fusion Pixel release ZIP from assets/fonts/README.md")
    with ZipFile(BytesIO(data)) as archive:
        # Preserve the main OFL and the notices for every contributing font.
        notices = []
        for name in archive.namelist():
            if name == "OFL.txt" or (name.startswith("LICENSES/") and name.endswith(".txt")):
                lines = archive.read(name).decode("utf-8").splitlines()
                notices.append("\n".join(line.rstrip() for line in lines).strip())
        return archive.read("fusion-pixel-12px-proportional-zh_hans.ttf.woff2"), "\n\n".join(notices) + "\n"


def build_ui(source, family, characters, license_text):
    font = TTFont(BytesIO(source), recalcTimestamp=False)
    missing = characters.difference(map(chr, font.getBestCmap()))
    if missing:
        sys.exit("Missing upstream glyphs: " + "".join(sorted(missing)))

    options = subset.Options()
    options.name_IDs = [0, 2, 5, 8, 9, 11, 12]
    builder = subset.Subsetter(options)
    builder.populate(text="".join(sorted(characters)))
    builder.subset(font)

    slug = family.replace(" ", "")
    for key, value in {
        1: family,
        3: f"{slug}-Regular",
        4: f"{family} Regular",
        6: f"{slug}-Regular",
        13: license_text,
        14: "https://openfontlicense.org/open-font-license-official-text/",
    }.items():
        font["name"].setName(value, key, 3, 1, 0x409)
    font.flavor = "woff2"
    font.save(FONTS / f"{slug}.woff2")


# Original 16 × 16 lettering for the Home heading. Keep it selectable text.
TITLE = {
    "老": """
......##........
......##.....##.
..#########.###.
..########.###..
......##..###...
......##.###....
################
################
.....###...###..
...####..####...
.#####.####.....
##..#####.......
....##........##
....##........##
....###########.
.....#########..
""",
    "程": """
....##..#######.
.#####..#######.
.###....##...##.
...##...##...##.
#######.#######.
#######.#######.
..###...........
..####.#########
.######...##....
.####.#...##....
##.##...#######.
#..##...#######.
...##.....##....
...##.....##....
...##..#########
...##..#########
""",
    "的": """
...##....##.....
..##.....##.....
..##....##......
#######.########
#######.########
##...####.....##
##...###......##
#######...##..##
#######...##..##
##...##....##.##
##...##....##.##
##...##.......##
#######.......##
#######.......##
##...##....####.
...........###..
""",

    "五": """
................
.##############.
.##############.
.......##.......
.......##.......
......##........
..############..
..############..
.....##.....##..
.....##.....##..
....##......##..
....##......##..
...##.......##..
################
################
................
""",
    "子": """
..############..
..############..
...........##...
..........##....
.........##.....
.......###......
.......##.......
################
################
.......##.......
.......##.......
.......##.......
.......##.......
.......##.......
....#####.......
....####........
""",
    "棋": """
..##...##....##.
..##...##....##.
..##..##########
#####.##########
#####..##....##.
..##...########.
.###...##....##.
.####..########.
####.#.##....##.
#.##...##....##.
..##..##########
..##..##########
..##....##..##..
..##...###..###.
..##..###....###
..##..##......##
""",
}


def draw(grid):
    pen = TTGlyphPen(None)
    rows = grid.strip().splitlines()
    assert not rows or len(rows) == 16
    for row, line in enumerate(rows):
        assert re.fullmatch("[.#]{16}", line)
        top = (14 - row) * 64
        for run in re.finditer("#+", line):
            left, right = run.start() * 64, run.end() * 64
            pen.moveTo((left, top))
            pen.lineTo((right, top))
            pen.lineTo((right, top - 64))
            pen.lineTo((left, top - 64))
            pen.closePath()
    return pen.glyph()


def build_title():
    builder = FontBuilder(1024, isTTF=True)
    names = {ord(c): f"uni{ord(c):04X}" for c in TITLE}
    glyphs = {".notdef": draw(""), **{names[ord(c)]: draw(grid) for c, grid in TITLE.items()}}
    builder.setupGlyphOrder(list(glyphs))
    builder.setupCharacterMap(names)
    builder.setupGlyf(glyphs)
    builder.setupHorizontalMetrics({name: (1024, 0) for name in glyphs})
    builder.setupHorizontalHeader(ascent=896, descent=-128)
    builder.setupNameTable({
        "familyName": "Gomoku Title",
        "styleName": "Regular",
        "uniqueFontIdentifier": "GomokuTitle-Regular",
        "fullName": "Gomoku Title Regular",
        "psName": "GomokuTitle-Regular",
        "copyright": "Copyright (c) 2025-2026 ByeByeBryan",
        "licenseDescription": "MIT License",
    })
    builder.setupOS2(sTypoAscender=896, sTypoDescender=-128, usWinAscent=896, usWinDescent=128)
    builder.setupPost()
    font = builder.font
    font["head"].created = font["head"].modified = 3859574400  # fixed for reproducible builds
    font.recalcTimestamp = False
    font.flavor = "woff2"
    font.save(FONTS / "GomokuTitle.woff2")


if __name__ == "__main__":
    subsets = ui_subsets()
    if sys.argv[1:] != ["--check"]:
        if len(sys.argv) != 2:
            sys.exit("Pass a path to the Fusion Pixel ZIP or --check")
        source, license_text = read_source(Path(sys.argv[1]))
        for family, characters in subsets.items():
            build_ui(source, family, characters, license_text)
        OFL.write_text(license_text, encoding="utf-8")
        build_title()
    for family, expected in {**subsets, "Gomoku Title": set(TITLE)}.items():
        path = FONTS / (family.replace(" ", "") + ".woff2")
        font = TTFont(path)
        actual = set(map(chr, font.getBestCmap()))
        if expected != actual:
            sys.exit(f"Rebuild {family} for changed glyphs: {''.join(sorted(actual ^ expected))}")
        if font["name"].getDebugName(1) != family:
            sys.exit(f"Wrong family in {path.name}")
        license_text = OFL.read_text(encoding="utf-8") if family in subsets else "MIT License"
        if font["name"].getDebugName(13) != license_text:
            sys.exit(f"Rebuild {family} to include the font licenses")
        print(f"{family} covers {len(expected)} characters in {path.stat().st_size} bytes")
