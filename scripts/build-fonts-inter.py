#!/usr/bin/env python3
"""Subset Inter to WOFF2 for the admin page and Setup (Prompt 52, decision D2 resolved: Inter on admin and setup).

    pip install fonttools brotli          # once
    python3 scripts/build-fonts-inter.py

Reads  public/assets/Font/inter/Inter-<Weight>.ttf   (rsms/inter v4.1, the static TTFs of Inter-4.1.zip)
Writes migration/src/assets/fonts/inter-<weight>.woff2 and LICENSE-Inter-OFL-1.1.txt

The same glyph ranges as the Open Sans subset (scripts/build-fonts.py): Basic Latin, Latin-1 Supplement, general
punctuation, the euro and trademark signs, plus the arrows the design prints (U+2190-2193) and the minus and the
multiplication sign it uses in sizes ("390 x 844 px"). Four weights, the ones the design draws: 400, 500, 600, 700.
Inter keeps its kerning in GPOS, so the `kern` feature is kept with the subset. The output is committed; builds never
need Python. Inter is under the SIL Open Font License 1.1 (no reserved font name); the licence goes next to the files.
"""
from __future__ import annotations

import shutil
import sys
from pathlib import Path

try:
    from fontTools import subset
    from fontTools.ttLib import TTFont
except ImportError:  # pragma: no cover - environment guidance only
    sys.exit("fontTools and brotli are required: pip install fonttools brotli")

try:
    import brotli  # noqa: F401  (fontTools needs it to write WOFF2)
except ImportError:  # pragma: no cover
    sys.exit("brotli is required to write WOFF2: pip install fonttools brotli")

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "public" / "assets" / "Font" / "inter"
OUTPUT = ROOT / "migration" / "src" / "assets" / "fonts"

FACES = [("Inter-Regular", 400), ("Inter-Medium", 500), ("Inter-SemiBold", 600), ("Inter-Bold", 700)]

UNICODES = ",".join(
    [
        "U+0020-007E",  # Basic Latin
        "U+00A0-00FF",  # Latin-1 Supplement (includes the multiplication sign U+00D7)
        "U+2010-2027",  # hyphens, dashes, curly quotes, bullet, ellipsis
        "U+2030-203A",  # per mille, primes, guillemets
        "U+20AC",  # euro
        "U+2122",  # trademark
        "U+2190-2193",  # arrows: Open workspace ->, Move up, Move down
        "U+2212",  # minus
    ]
)

FEATURES = ["kern", "liga", "calt", "locl", "tnum", "lnum", "pnum", "case"]
NAME_IDS = [0, 1, 2, 3, 4, 5, 6, 13, 14]
BUDGET_BYTES_TOTAL = 110_000  # raw WOFF2 for the four faces


def subset_face(stem: str, weight: int) -> Path:
    source = SOURCE / f"{stem}.ttf"
    if not source.is_file():
        sys.exit(f"missing source font: {source}")
    options = subset.Options()
    options.flavor = "woff2"
    options.layout_features = FEATURES
    options.name_IDs = NAME_IDS
    options.name_languages = [0x409]
    options.hinting = False
    options.notdef_outline = True
    options.glyph_names = False
    options.drop_tables += ["DSIG", "MVAR", "STAT"]
    font = TTFont(str(source))
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=subset.parse_unicodes(UNICODES))
    subsetter.subset(font)
    target = OUTPUT / f"inter-{weight}.woff2"
    font.flavor = "woff2"
    font.save(str(target))
    return target


def main() -> None:
    OUTPUT.mkdir(parents=True, exist_ok=True)
    total = 0
    for stem, weight in FACES:
        target = subset_face(stem, weight)
        size = target.stat().st_size
        total += size
        check = TTFont(str(target))
        kern = "GPOS" in check
        print(f"{target.name:22} {size:7,d} B  {len(check.getGlyphOrder()):3d} glyphs  GPOS={'yes' if kern else 'NO'}")
        if not kern:
            sys.exit(f"{target.name} lost its kerning")
    licence = SOURCE / "OFL.txt"
    if not licence.is_file():
        sys.exit(f"missing licence file: {licence}")
    shutil.copyfile(licence, OUTPUT / "LICENSE-Inter-OFL-1.1.txt")
    print(f"{'total':22} {total:7,d} B  (budget {BUDGET_BYTES_TOTAL:,d} B raw)")
    if total > BUDGET_BYTES_TOTAL:
        sys.exit("fonts exceed the size budget; narrow the unicode ranges or features")


if __name__ == "__main__":
    main()
