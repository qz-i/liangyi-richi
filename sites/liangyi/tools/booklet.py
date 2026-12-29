#!/usr/bin/env python3
"""Lay out the shared Liangyi rulebook as a self-contained print PDF."""
from __future__ import annotations

import argparse
from dataclasses import dataclass
from functools import lru_cache
from io import BytesIO
from itertools import groupby
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree

import fitz
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
NTO = Path("/usr/share/fonts/opentype/noto")
W, H = 480, 720
LEFT, RIGHT = 42, 438
WIDTH = RIGHT - LEFT
PAGE = fitz.Rect(0, 0, W, H)

PAPER = "#ffffff"
INK = "#111415"
LAKE = "#0a1517"
GREEN = "#136952"
MUTED = "#394949"
RULE = "#b5c9c6"
CREAM = "#f3f8f7"
CHAPTER_LABELS = ("目录", "附录", "四人麻将规则书", "两仪立直", "数牌", "字牌", "杠", "吃", "章", "页",
                  "第", "点数速查", "门前与副露对照", "点数收付表", "附表", "／", "→", "+",
                  "第", "条")
FONT_PATHS = {"Song": "NotoSerifCJK-Bold.ttc", "Hei": "NotoSansCJK-Regular.ttc",
              "Bold": "NotoSansCJK-Bold.ttc"}
TABLE_WIDTHS = {
    "basics": ((.27, .73),),
    "call": ((.20, .80),),
    "riichi": ((.23, .77),),
    "appendix": ((.14, .16, .26, .17, .27),),
    "yaku": ((.25, .17, .58),),
    "patterns": ((.16, .12, .15, .57),),
    "limits": ((.30, .14, .56), (.13, .87)),
    "fu": ((.24, .38, .38), (.31, .69)),
    "plus": ((.47, .53),),
    "payments": ((.25, .35, .40),),
    "draw": ((.34, .33, .33),),
    "ranking": ((.18, .22, .20, .20, .20),),
}
TABLE_CENTERED = {
    "appendix": {1, 2, 3, 4},
    "yaku": {1},
    "patterns": {1, 2},
    "limits": {1},
    "fu": {1, 2},
    "draw": {1, 2},
    "ranking": {1, 2, 3, 4},
}


def command(*args, **kwargs):
    try:
        return subprocess.run(args, check=True, capture_output=True, **kwargs).stdout
    except subprocess.CalledProcessError as error:
        raise RuntimeError(error.stderr.decode(errors="replace")) from error


def read_sources():
    data = command(
        "node", "--input-type=module", "-e",
        """import * as book from './dist/book/chapters.js'
import { tile } from './dist/ui/tiles.js'
console.log(JSON.stringify({
  ...book,
  faces: [...'mpsz'].flatMap((suit, suitIndex) =>
    Array.from({length: suit === 'z' ? 7 : 9}, (_, rank) => [
      (rank + 1) + suit, tile((suitIndex * 9 + rank) * 4 + 1).match(/<svg.*<\\/svg>/s)[0]
    ]).concat(suit === 'z' ? [] : [
      ['0' + suit, tile((suitIndex * 9 + 4) * 4).match(/<svg.*<\\/svg>/s)[0]]
    ])
  )
}))""",
        cwd=ROOT,
    )
    return json.loads(data)


def rgb(color):
    return tuple(int(color[i:i + 2], 16) / 255 for i in (1, 3, 5))


def inkscape_pdf(svg, directory):
    return command(
        "inkscape", "--pipe", "--export-type=pdf", "--export-filename=-",
        "--export-text-to-path", input=svg.encode("utf-8"),
        env={**os.environ, "INKSCAPE_PROFILE_DIR": str(directory / "inkscape"),
             "XDG_CACHE_HOME": str(directory / "cache")},
    )


def make_assets(book, directory):
    pages = []
    drawings = []
    tile_indices = {}
    for index, (code, source) in enumerate(book.pop("faces")):
        x = index * 68
        tile_indices[code] = index
        pages.append(f'<inkscape:page x="{x}" y="0" width="64" height="86"/>')
        symbols = re.sub(r"^<svg[^>]*>|</svg>$", "", source)
        drawings.append(f'''
        <g transform="translate({x} 0)">
          <rect x="1" y="2.7" width="62" height="82" rx="6.7" fill="#4d6b57"
                stroke="#40574a" stroke-width="1.1"/>
          <rect x="1" y="0.8" width="62" height="77.4" rx="6.7" fill="#fffefa"
                stroke="#95a79e" stroke-width="1.25"/>
          <path d="M4 12 V7.9 Q4 3.7 8 3.7 H55" fill="none" stroke="#fffdf6" stroke-width="1.3"/>
          <g transform="translate(5.6 3.3) scale(.825)" font-family="Noto Serif CJK SC"
             font-weight="700" text-anchor="middle">
            {symbols}
          </g>
        </g>''')
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg"
      xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
      xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"
      viewBox="0 0 64 86" width="64pt" height="86pt">
      <sodipodi:namedview id="pages">{"".join(pages)}</sodipodi:namedview>
      {"".join(drawings)}
    </svg>'''
    atlas = fitz.open(stream=inkscape_pdf(svg, directory), filetype="pdf")
    assert len(atlas) == len(tile_indices), "A tile face is missing from the artwork"
    assert all(page.rect.width < 66 and page.rect.height <= 87 for page in atlas)
    assert all(page.get_drawings() for page in atlas), "An artwork page is empty"

    crest_svg = (ROOT / "dist/art/crest.svg").read_text(encoding="utf-8")
    crest = fitz.open(stream=inkscape_pdf(crest_svg, directory), filetype="pdf")
    jpeg = command("magick", str(ROOT / "dist/art/daylight.webp"), "-sampling-factor",
                   "4:4:4", "-quality", "91", "jpeg:-")
    cover = fitz.open()
    cover.new_page(width=W, height=H).insert_image(PAGE, stream=jpeg)
    return atlas, tile_indices, cover, crest


def make_fonts(book):
    texts = json.dumps(book, ensure_ascii=False) + "".join(CHAPTER_LABELS) + "0123456789·/ "
    fonts = {}
    for name, filename in FONT_PATHS.items():
        face = TTFont(NTO / filename, fontNumber=2, recalcTimestamp=False)
        cmap = face.getBestCmap()
        missing = sorted(set(texts) - {chr(code) for code in cmap} - set("\r\n\t"))
        if missing:
            raise ValueError(f"{filename} lacks {''.join(missing)}")
        # Keep the original CIDs for CFF rendering and Unicode extraction.
        options = subset.Options(retain_gids=True)
        cutter = subset.Subsetter(options=options)
        cutter.populate(text=texts)
        cutter.subset(face)
        data = BytesIO()
        face.save(data)
        fonts[name] = fitz.Font(fontbuffer=data.getvalue())
    return fonts


NO_START = set("，。！？；：、）］】》〉」』％…")
NO_END = set("（［【《〈「『")
TOKEN = re.compile(r"[A-Za-z0-9][A-Za-z0-9,.]*| +|.", re.S)


@dataclass(frozen=True)
class Type:
    font: str
    size: float
    leading: float
    color: str


BODY = Type("Hei", 11, 17.8, INK)
LEAD = Type("Hei", 11.5, 18.7, INK)
CAPTION = Type("Hei", 9.5, 15.2, MUTED)
LABEL = Type("Hei", 8.5, 12, MUTED)
SUBHEAD = Type("Bold", 13, 20, LAKE)
TABLE = Type("Hei", 9.8, 14.3, INK)
TABLE_HEAD = Type("Bold", 9.7, 14.6, LAKE)


class Booklet:
    def __init__(self, book, assets, fonts):
        self.book = book
        self.atlas, self.tile_indices, self.cover_art, self.crest = assets
        self.fonts = fonts
        self.pdf = fitz.open()
        self.page = None
        self.expect = []
        self.destinations = []
        self.outline = []
        self.heights = []

    @lru_cache(maxsize=4096)
    def measure(self, value, style):
        return self.fonts[style.font].text_length(value, fontsize=style.size)

    @lru_cache(maxsize=2048)
    def wrapped(self, value, width, style):
        if "\n" in value:
            return [line for part in value.split("\n") for line in self.wrapped(part, width, style)]
        tokens = TOKEN.findall(value)
        lines = []
        line = []
        used = 0
        for token in tokens:
            measure = self.measure(token, style)
            if not line and token.isspace():
                continue
            if line and not token.isspace() and used + measure > width:
                if token[0] in NO_START and len(line) > 1:
                    previous = line.pop()
                    lines.append("".join(line).rstrip())
                    line = [previous]
                elif line[-1][-1] in NO_END:
                    previous = line.pop()
                    lines.append("".join(line).rstrip())
                    line = [previous]
                else:
                    lines.append("".join(line).rstrip())
                    line = []
                used = self.measure("".join(line), style)
            line.append(token)
            used += measure
        if line:
            lines.append("".join(line).rstrip())
        if style in (BODY, LEAD, CAPTION) and len(lines) > 1:
            # Keep short Chinese paragraph endings attached to a few nearby words.
            minimum = min(width * .22, style.size * 5)
            last_width = self.measure(lines[-1], style)
            if last_width < minimum * .46:
                previous = TOKEN.findall(lines[-2])
                break_at = value.rfind(lines[-1])
                separator = " " if break_at > 0 and value[break_at - 1].isspace() else ""
                tail = []
                while len(previous) > 1:
                    tail.insert(0, previous.pop())
                    right = ("".join(tail) + separator + lines[-1]).strip()
                    left = "".join(previous).rstrip()
                    if (self.measure(right, style) >= minimum and right[0] not in NO_START
                            and left and left[-1] not in NO_END):
                        lines[-2:] = [left, right]
                        break
        if any(self.measure(row, style) > width + .3 for row in lines):
            raise ValueError(f"Text exceeds {width:.1f} pt: {value}")
        return lines

    def box(self, x, y, w, h, fill, stroke=None, weight=.5):
        if self.page is not None:
            self.page.draw_rect(fitz.Rect(x, y, x + w, y + h), color=rgb(stroke) if stroke else None,
                                fill=rgb(fill) if fill else None, width=weight)

    def rule(self, x, y, xx, yy, color=RULE, weight=.5):
        if self.page is not None:
            self.page.draw_line((x, y), (xx, yy), color=rgb(color), width=weight)

    def diamond(self, x, y, radius=2, color=GREEN):
        if self.page is not None:
            self.page.draw_quad(fitz.Quad((x - radius, y), (x, y - radius),
                                         (x, y + radius), (x + radius, y)),
                                color=None, fill=rgb(color))

    def text(self, value, x, y, width, style=BODY, align="left"):
        lines = self.wrapped(value, width, style)
        for index, line in enumerate(lines):
            actual = self.measure(line, style)
            start = x + {"left": 0, "right": width - actual, "center": (width - actual) / 2}[align]
            baseline = y + style.size + index * style.leading
            if self.page is not None:
                self.page.insert_text((start, baseline), line, fontsize=style.size,
                                      fontname=style.font, color=rgb(style.color))
                rect = fitz.Rect(start - .75, baseline - style.size - 3,
                                 start + actual + .75, baseline + style.size * .43)
                self.expect[-1].append((line, rect))
        return y + max(1, len(lines)) * style.leading

    def new_page(self, background=PAPER):
        self.page = self.pdf.new_page(width=W, height=H)
        self.expect.append([])
        for name, font in self.fonts.items():
            self.page.insert_font(fontname=name, fontbuffer=font.buffer)
        self.box(0, 0, W, H, background)

    def running(self, group, folio):
        self.text(self.book["bookTitle"] + "  /  规则书", LEFT, 22, 150, LABEL)
        self.text(group, RIGHT - 170, 22, 170, LABEL, "right")
        self.rule(LEFT, 41, RIGHT, 41)
        self.rule(LEFT, H - 45, RIGHT, H - 45)
        self.text(self.book["edition"], LEFT, H - 35, 200, LABEL)
        self.text(f"{folio:02d}", RIGHT - 40, H - 37, 40, Type("Bold", 10, 14, GREEN), "right")

    def front_cover(self):
        self.new_page()
        self.page.show_pdf_page(PAGE, self.cover_art, 0)
        self.text(" ".join(self.book["bookTitle"]), 25, 101, W - 50, Type("Song", 54, 72, LAKE), "center")
        self.page.show_pdf_page(fitz.Rect(379, 117, 400, 151), self.crest, 0)
        self.text(" ".join(self.book["blurb"]), 30, 183, W - 60, Type("Hei", 18, 25, INK), "center")
        self.rule(W / 2 - 17, 231, W / 2 + 17, 231, GREEN, .8)
        self.text(self.book["edition"].split(" · ")[1], 30, 249, W - 60, Type("Hei", 11, 18, GREEN), "center")
        self.outline.append([1, self.book["bookTitle"], 1])

    def contents(self):
        self.new_page()
        self.running("目录", 2)
        self.text("目录", LEFT, 58, WIDTH, Type("Song", 28, 38, LAKE))
        self.text(self.book["introduction"], LEFT, 106, WIDTH, BODY)
        self.outline.append([1, "目录", 2])
        self.text("章", LEFT+78, 147, 30, LABEL)
        self.text("页", RIGHT-28, 147, 28, LABEL, "right")
        y = 166
        entries = [*self.book["chapters"], {"group":"附录", "title":"门前与副露对照  /  点数速查"}]
        page = 2
        for group, chapters in groupby(entries, key=lambda c: c["group"]):
            self.rule(LEFT, y, RIGHT, y)
            self.text(group, LEFT, y+8, 62, Type("Song", 15, 21, GREEN))
            y += 8
            for chapter in chapters:
                if group != "附录":
                    self.text(f"{page-1:02d}", LEFT+78, y+2, 27, Type("Bold", 10, 14, GREEN))
                self.text(chapter["title"], LEFT+108, y+1, WIDTH-142, BODY)
                self.text(f"{page+1:02d}", RIGHT-28, y+2, 28, Type("Hei", 10, 15, INK), "right")
                self.destinations.append((fitz.Rect(LEFT+70, y-2, RIGHT, y+19), page))
                page += 1
                y += 24
            y += 8

    def light_band(self, x, y, width, height):
        """Crop only the light and refraction beneath the tiles on the cover."""
        if self.page is None:
            return
        rect = fitz.Rect(x, y, x+width, y+height)
        crop = fitz.Rect(0, 614, W, H)
        self.page.show_pdf_page(rect, self.cover_art, 0, clip=crop, keep_proportion=False)
        self.page.draw_rect(rect, color=None, fill=rgb(PAPER), fill_opacity=.48)
        self.rule(x, y, x+width, y, RULE, .35)
        self.rule(x, y+height, x+width, y+height, RULE, .35)

    def tiles(self, groups, x, y, width, *, size=24, align="left", marked=None):
        marked = marked or {}
        tile_total = sum(len(group) - 1 for group in groups)
        seams = tile_total - len(groups)
        seam, gap = 1.75, 7
        available = width - seam * seams - gap * (len(groups) - 1)
        tile_w = min(size, available / tile_total)
        if tile_w < 14:
            raise ValueError(f"Insufficient space for {groups}")
        tile_h = tile_w * 86 / 64
        actual = tile_total * tile_w + seam * seams + gap * (len(groups) - 1)
        cursor = x + (width - actual) / 2 if align == "center" else x
        for index, group in enumerate(groups):
            first = cursor
            for rank in group[:-1]:
                code = rank + group[-1]
                if self.page is not None:
                    self.page.show_pdf_page(fitz.Rect(cursor, y, cursor + tile_w, y + tile_h),
                                            self.atlas, self.tile_indices[code],
                                            keep_proportion=False)
                cursor += tile_w + seam
            if index in marked:
                last = cursor - seam
                level = y + tile_h + 3.5
                mid = (first + last) / 2
                self.rule(first + 1, level, mid - 7, level, GREEN, .65)
                self.rule(mid + 7, level, last - 1, level, GREEN, .65)
                self.text(marked[index], mid - 6, level - 4, 12,
                          Type("Hei", 7, 9, GREEN), "center")
            cursor += gap - seam
        return y + tile_h + (10 if marked else 0)

    def hand(self, groups, caption, y):
        marked = {i: "杠" for i, group in enumerate(groups) if len(group) == 5}
        self.light_band(LEFT, y, WIDTH, 59 if marked else 52)
        self.tiles(groups, LEFT + 6, y + 9, WIDTH - 12, size=25, align="center", marked=marked)
        return self.text(caption, LEFT, y + (65 if marked else 59), WIDTH, CAPTION)

    def diagram(self, entries, caption, y):
        unit = WIDTH / len(entries)
        self.light_band(LEFT, y, WIDTH, 64)
        for i, (label, *groups) in enumerate(entries):
            start = LEFT + unit * i
            self.text(label, start, y+6, unit, Type("Bold", 9.5, 13, INK), "center")
            count = sum(len(g)-1 for g in groups)
            size = min(20, (unit-8-17*(len(groups)-1)-1.75*(count-len(groups))) / count)
            length = size*count + 17*(len(groups)-1) + 1.75*(count-len(groups))
            x = start+(unit-length)/2
            for j, group in enumerate(groups):
                if j:
                    op = "+" if j == 1 and len(groups) == 3 else "→"
                    self.text(op, x, y+30, 17, Type("Bold", 10, 14, GREEN), "center")
                    x += 17
                width = (len(group)-1)*size + (len(group)-2)*1.75
                self.tiles([group], x, y+38-size*43/64, width, size=size)
                x += width
        return self.text(caption, LEFT, y+70, WIDTH, CAPTION)

    def tip(self, title, detail, y):
        x = LEFT + 13
        width = WIDTH - 26
        end = y + 11 + SUBHEAD.leading + len(self.wrapped(detail, width, BODY)) * BODY.leading + 12
        self.box(LEFT, y, WIDTH, end - y, CREAM)
        self.rule(LEFT + 1, y, LEFT + 1, end, GREEN, 2)
        yy = self.text(title, x, y + 9, width, SUBHEAD)
        self.text(detail, x, yy + 2, width, BODY)
        return end

    def table(self, key, index, headers, rows, y, spread):
        widths = [part * WIDTH for part in TABLE_WIDTHS[key][index]]
        centers = TABLE_CENTERED.get(key, set())
        if key == "limits" and index == 1 or key == "fu" and index == 1:
            centers = set()
        for i, row in enumerate([headers, *rows]):
            style = TABLE_HEAD if i == 0 else TABLE
            cells = [self.wrapped(cell, width - 16, style) for cell, width in zip(row, widths)]
            padding = {"patterns": 4.1, "limits": 4.1, "fu": 4.8, "riichi": 4.4}.get(key, 6.6) + spread * .26
            height = max(map(len, cells)) * style.leading + padding * 2
            if i == 0:
                self.box(LEFT, y, WIDTH, height, "#e6f1ee")
                self.rule(LEFT, y, RIGHT, y, GREEN, .7)
            elif i % 2 == 0:
                self.box(LEFT, y, WIDTH, height, "#f8faf9")
            x = LEFT
            for col, (cell, width) in enumerate(zip(row, widths)):
                self.text(cell, x + 8, y + padding, width - 16, style,
                          "center" if col in centers else "left")
                x += width
            y += height
            if i > 0:
                self.rule(LEFT, y, RIGHT, y, weight=.35)
        return y

    def choices(self, y):
        width = (WIDTH - 24) / 2
        self.rule(LEFT, y, RIGHT, y, GREEN, .65)
        ends = []
        for index, choice in enumerate(self.book["choice"]):
            x = LEFT + index * (width + 24)
            self.tiles([choice["tile"]], x, y + 11, width, size=25)
            self.text(choice["title"], x + 38, y + 10, width - 38, SUBHEAD)
            self.text(choice["points"], x + 38, y + 31, width - 38,
                      Type("Song", 17.5, 24, GREEN if index else LAKE))
            end = self.text(choice["yaku"], x, y + 59, width, CAPTION)
            ends.append(self.text(choice["detail"], x, end + 4, width, BODY))
        end = max(ends)
        self.rule(LEFT + width + 12, y + 11, LEFT + width + 12, end - 5, weight=.45)
        self.rule(LEFT, end + 5, RIGHT, end + 5, weight=.55)
        return self.text(self.book["choiceNote"], LEFT, end + 11, WIDTH, CAPTION)

    def mirror(self, y, spread):
        pairs = self.book["mirrorPairs"]
        for title, row in (("数牌", pairs[:4]), ("字牌", pairs[4:])):
            self.text(title, LEFT, y + 8, 40, SUBHEAD)
            start = LEFT + 56
            unit = (WIDTH - 56) / 4
            for index, (a, b) in enumerate(row):
                x = start + index * unit
                self.tiles([a], x, y, 19, size=19)
                self.tiles([b], x + 38, y, 19, size=19)
                self.rule(x + 22, y + 12.5, x + 35, y + 12.5, GREEN, .56)
                self.diamond(x + 28.5, y + 12.5, 1.6)
            y += 42 + spread * .55
        self.rule(LEFT, y - 4, RIGHT, y - 4)
        return self.text(self.book["mirrorText"], LEFT, y + 4, WIDTH, CAPTION)

    def examples(self, begin, end, y, spread):
        for index, example in enumerate(self.book["examples"][begin:end]):
            if index:
                self.rule(LEFT, y, RIGHT, y, weight=.45)
                y += 11 + spread * .47
            self.text(example["key"], LEFT, y, 25, Type("Song", 14, 21, GREEN))
            y = self.text(example["title"], LEFT + 25, y, WIDTH - 25, SUBHEAD)
            self.light_band(LEFT, y + 6, WIDTH, 56 if example.get("kans") else 48)
            y = self.tiles(example["tiles"], LEFT+8, y + 13, WIDTH-16, size=25, align="center",
                           marked={index: "杠" for index in example.get("kans", [])})
            y = self.text(example["text"], LEFT, y + 13, WIDTH, CAPTION)
            y += 8 + spread * .45
        return y

    def formula(self, value, y):
        style = Type("Song", 10.7, 17, LAKE)
        height = len(self.wrapped(value, WIDTH - 28, style)) * style.leading + 20
        self.box(LEFT, y, WIDTH, height, CREAM)
        self.rule(LEFT, y, RIGHT, y, GREEN, .6)
        self.rule(LEFT, y + height, RIGHT, y + height, GREEN, .6)
        self.text(value, LEFT + 14, y + 9, WIDTH - 28, style, "center")
        return y + height

    def blocks(self, chapter, y, spread):
        previous = None
        table_index = 0
        for kind, *values in chapter["blocks"]:
            if previous is not None:
                y += 4 if previous == "h" else (18 if kind == "h" else 13) + spread
            match kind:
                case "p":
                    y = self.text(values[0], LEFT, y, WIDTH)
                case "h":
                    y = self.text(values[0], LEFT, y, WIDTH, SUBHEAD)
                case "hand":
                    y = self.hand(*values, y)
                case "diagram":
                    y = self.diagram(*values, y)
                case "table":
                    y = self.table(chapter["id"], table_index, *values, y, spread)
                    table_index += 1
                case "tip":
                    y = self.tip(*values, y)
                case "choice":
                    y = self.choices(y)
                case "mirror":
                    y = self.mirror(y, spread)
                case "examples":
                    y = self.examples(*values, y, spread)
                case "formula":
                    y = self.formula(*values, y)
                case _:
                    raise ValueError(f"Unrecognized manuscript block: {kind}")
            previous = kind
        return y

    def chapter(self, chapter, index):
        self.page = None
        origin = self.text(chapter["lead"], LEFT, 111, WIDTH, LEAD) + 13
        min_spread = -8
        max_spread = 18
        if self.blocks(chapter, origin, min_spread) > H - 64:
            raise ValueError(f'Chapter {chapter["id"]} ends at {self.blocks(chapter, origin, min_spread)}, limit {H-64}')
        for _ in range(10):
            spread = (min_spread + max_spread) / 2
            if self.blocks(chapter, origin, spread) > H - 77:
                max_spread = spread
            else:
                min_spread = spread
        self.new_page()
        self.running(chapter["group"] + f"    /    第 {index+1} 章", index + 3)
        self.text(f"{index+1:02d}", LEFT, 60, 52, Type("Hei", 24, 33, GREEN))
        self.rule(LEFT+40, 63, LEFT+40, 91, RULE, .65)
        self.text(chapter["title"], LEFT+54, 56, WIDTH-54, Type("Song", 27, 36, LAKE))
        self.text(chapter["lead"], LEFT, 111, WIDTH, LEAD)
        end = self.blocks(chapter, origin, min_spread)
        self.heights.append((chapter["id"], round(end, 1)))
        if not index or self.book["chapters"][index - 1]["group"] != chapter["group"]:
            self.outline.append([1, chapter["group"], index + 3])
        self.outline.append([2, f'{index+1:02d}  {chapter["title"]}', index + 3])

    def appendix(self):
        self.new_page()
        self.running("附录", len(self.pdf))
        self.text("门前与副露对照", LEFT, 55, WIDTH, Type("Song", 25, 37, LAKE))
        self.text(self.book["backNote"], LEFT, 104, WIDTH, BODY)
        self.light_band(LEFT, 137, WIDTH, 61)
        self.tiles(self.book["chapters"][0]["blocks"][0][1], LEFT+8, 147, WIDTH-16,
                   align="center", marked={2: "吃"})
        for i, choice in enumerate(self.book["choice"]):
            self.tiles([choice["tile"]], LEFT+i*200, 214, 22, size=22)
            self.text(choice["title"] + "  /  " + choice["opened"], LEFT+32+i*200, 219, 154, SUBHEAD)
        self.text(self.book["backAnswer"], LEFT, 258, WIDTH, BODY)
        self.text("点数速查", LEFT, 333, WIDTH, Type("Song", 21, 29, LAKE))
        end = self.table("appendix", 0, *self.book["paymentTable"], 378, 0)
        self.text(self.book["paymentNote"], LEFT, end+12, WIDTH, CAPTION)
        self.outline.append([1, "附录  /  点数速查", len(self.pdf)])

    def assemble(self):
        self.front_cover()
        self.contents()
        for index, chapter in enumerate(self.book["chapters"]):
            self.chapter(chapter, index)
        self.appendix()
        for rect, destination in self.destinations:
            self.pdf[1].insert_link({"kind": fitz.LINK_GOTO, "from": rect, "page": destination,
                                     "to": fitz.Point(0, 0)})
        for page_num in range(2, len(self.pdf)):
            self.pdf[page_num].insert_link({"kind": fitz.LINK_GOTO, "from": fitz.Rect(LEFT, 16, LEFT+125, 39),
                                            "page": 1, "to": fitz.Point(0, 0)})
        self.pdf.set_toc(self.outline, collapse=2)
        self.pdf.set_metadata({"title": self.book["bookTitle"] + " · 四人麻将规则书",
                               "subject": self.book["edition"], "keywords": "两仪立直, 麻将, 规则书"})
        return self.pdf.tobytes(garbage=4, deflate=True, deflate_fonts=True)


def normalized(value):
    return re.sub(r"\s+", "", value)


def characters(items, rect):
    return "".join(character for character, x, y in items if rect.contains(fitz.Point(x, y)))


def verify(path, designer, review):
    with fitz.open(path) as document:
        assert len(document) == len(designer.book["chapters"]) + 3
        assert [link["page"] for link in document[1].get_links()] == list(range(2, len(document)))
        assert document.get_toc() == designer.outline
        assert not any(link["kind"] == fitz.LINK_URI for page in document for link in page.get_links())
        raw = command("pdftotext", "-bbox", str(path), "-")
        xml = ElementTree.fromstring(raw)
        poppler_pages = xml.findall(".//{*}page")
        assert len(poppler_pages) == len(document)
        for index, (page, poppler, expected) in enumerate(zip(document, poppler_pages, designer.expect)):
            mu_items = []
            for block in page.get_text("rawdict")["blocks"]:
                for line in block.get("lines", []):
                    for span in line["spans"]:
                        for char in span["chars"]:
                            x0, y0, x1, y1 = char["bbox"]
                            mu_items.append((char["c"], (x0 + x1) / 2, (y0 + y1) / 2))
            po_items = []
            for word in poppler.findall(".//{*}word"):
                x0, x1 = float(word.get("xMin")), float(word.get("xMax"))
                y = (float(word.get("yMin")) + float(word.get("yMax"))) / 2
                po_items.append(("".join(word.itertext()), (x0 + x1) / 2, y))
            for value, rect in expected:
                expect = normalized(value)
                for name, actual in (("PyMuPDF", mu_items), ("Poppler", po_items)):
                    seen = normalized(characters(actual, rect))
                    if expect not in seen:
                        raise ValueError(f"{name}, page {index + 1}, expected {expect!r}, got {seen!r}")
        if review:
            review.mkdir(parents=True, exist_ok=True)
            command("pdftoppm", "-r", "108", "-png", str(path), str(review / "poppler"))
            for i, page in enumerate(document, 1):
                page.get_pixmap(matrix=fitz.Matrix(1.2, 1.2), alpha=False).save(
                    review / f"mupdf-{i:02}.png"
                )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT.parents[1] / "output/pdf/liangyi-rules.pdf")
    parser.add_argument("--dist-output", type=Path, default=ROOT / "dist/liangyi-rules.pdf")
    parser.add_argument("--review-dir", type=Path, help="Render every page with Poppler and PyMuPDF")
    args = parser.parse_args()
    book = read_sources()
    with TemporaryDirectory(prefix="liangyi-booklet-") as path:
        directory = Path(path)
        assets = make_assets(book, directory)
        designer = Booklet(book, assets, make_fonts(book))
        pdf = designer.assemble()
        working = directory / "liangyi-rules.pdf"
        working.write_bytes(pdf)
        verify(working, designer, args.review_dir)
        for target in (args.output, args.dist_output):
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(working, target)
        print(f"{len(designer.pdf)} pages, {len(pdf):,} bytes")
        print("Chapter content endpoints:", dict(designer.heights))


if __name__ == "__main__":
    main()
