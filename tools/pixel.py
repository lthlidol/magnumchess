#!/usr/bin/env python3
"""Pixel art of the site: python3 tools/pixel.py (needs Pillow for the app icons).
Writes assets/fonts/*.ttf, js/world/sprites.js, assets/icons/*.png, the drawings of the README (docs/img/*.svg, docs/img/icones) and the <symbol> list of index.html."""
import json, re, struct
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# ---- letters: 5 columns each, lowest bit = top row, bit 7 = below the baseline ----
ASCII = """0000000000 00005F0000 0007000700 147F147F14 242A7F2A12 2313086462 3649562050 0000070000 001C224100 0041221C00
2A1C7F1C2A 08083E0808 0080603000 0808080808 0000606000 2010080402 3E5149453E 00427F4000 7249494946 2141494D33 1814127F10
2745454539 3C4A494931 4121110907 3649494936 464949291E 0000140000 0080680000 0008142241 1414141414 4122140800 0201590906
3E415D594E 7C1211127C 7F49494936 3E41414122 7F4141413E 7F49494941 7F09090901 3E41415173 7F0808087F 00417F4100 2040413F01
7F08142241 7F40404040 7F021C027F 7F0408107F 3E4141413E 7F09090906 3E4151215E 7F09192946 2649494932 01017F0101 3F4040403F
1F2040201F 3F4038403F 6314081463 0304780403 6151494543 007F414100 0204081020 0041417F00 0402010204 4040404040 0001020400
2054545478 7F48444438 3844444428 384444487F 3854545418 00087E0902 18A4A4A47C 7F08040478 00447D4000 4080847D00 7F10284400
00417F4000 7C04780478 7C08040478 3844444438 FC24242418 18242424FC 7C08040408 4854545424 04043F4424 3C4040207C 1C2040201C
3C4030403C 4428102844 1CA0A0A07C 4464544C44 0008364100 00007F0000 0041360800 0201020402""".split()
EXTRA = {"—": "0808080808", "–": "0008080800", "…": "4000400040", "·": "0000080000", "×": "2214081422", "✓": "1020180402",
         "“": "0007000700", "”": "0007000700", "‘": "0000070000", "’": "0000070000", "º": "0007050700", "ª": "0002050700"}
MARKS = {"\u0301": ["..#", ".#."], "\u0300": ["#..", ".#."], "\u0302": [".#.", "#.#"], "\u0303": [".##.#", "#..#."], "\u0308": ["#.#", "..."]}
ACCENTED = "áàâãéêíóôõúüñÁÀÂÃÉÊÍÓÔÕÚÜÑ"

# ---- a narrow letter for buttons, tabs and labels: 4 columns, 7 rows, x of 5. "a:rows" stands on the baseline, "g|rows" hangs two dots under it ----
NARROW = """A:.##./#..#/#..#/####/#..#/#..#/#..# B:###./#..#/#..#/###./#..#/#..#/###. C:.##./#..#/#.../#.../#.../#..#/.##. D:###./#..#/#..#/#..#/#..#/#..#/###. E:####/#.../#.../###./#.../#.../#### F:####/#.../#.../###./#.../#.../#...
G:.##./#..#/#.../#.##/#..#/#..#/.### H:#..#/#..#/#..#/####/#..#/#..#/#..# I:###/.#./.#./.#./.#./.#./### J:..##/...#/...#/...#/...#/#..#/.##. K:#..#/#..#/#.#./##../#.#./#..#/#..# L:#.../#.../#.../#.../#.../#.../####
M:#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...# N:#..#/##.#/##.#/#.##/#.##/#..#/#..# O:.##./#..#/#..#/#..#/#..#/#..#/.##. P:###./#..#/#..#/###./#.../#.../#... Q:.##./#..#/#..#/#..#/#..#/#.#./.#.# R:###./#..#/#..#/###./#.#./#..#/#..#
S:.###/#.../#.../.##./...#/...#/###. T:#####/..#../..#../..#../..#../..#../..#.. U:#..#/#..#/#..#/#..#/#..#/#..#/.##. V:#...#/#...#/#...#/.#.#./.#.#./..#../..#.. W:#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#
X:#..#/#..#/#..#/.##./#..#/#..#/#..# Y:#...#/#...#/.#.#./..#../..#../..#../..#.. Z:####/...#/..#./.#../#.../#.../#### 0:.##./#..#/#.##/#.##/##.#/#..#/.##. 1:.#./##./.#./.#./.#./.#./### 2:.##./#..#/...#/..#./.#../#.../####
3:###./...#/...#/.##./...#/...#/###. 4:..##/.#.#/#..#/#..#/####/...#/...# 5:####/#.../###./...#/...#/#..#/.##. 6:.##./#.../#.../###./#..#/#..#/.##. 7:####/...#/...#/..#./..#./.#../.#.. 8:.##./#..#/#..#/.##./#..#/#..#/.##.
9:.##./#..#/#..#/.###/...#/...#/.##. b:#.../#.../###./#..#/#..#/#..#/###. d:...#/...#/.###/#..#/#..#/#..#/.### f:..#/.#./.#./###/.#./.#./.#. h:#.../#.../###./#..#/#..#/#..#/#..# i:./#/./#/#/#/# k:#.../#.../#..#/#.#./##../#.#./#..#
l:#./#./#./#./#./#./.# t:.#./.#./###/.#./.#./.#./..# !:#/#/#/#/#/./# ?:.##./#..#/...#/..#./.#../..../.#.. ":#.#/#.#/.../.../.../.../... ':#/#/././././. (:.#/#./#./#./#./#./.# ):#./.#/.#/.#/.#/.#/#.
/:...#/...#/..#./..#./.#../.#../#... %:#..#/#..#/..#./.#../.#../#..#/#..# &:.#../#.#./#.#./.#../#.#./#..#/.##. #:.#.#/####/.#.#/.#.#/####/.#.#/.... *:.../#.#/.#./#.#/.../.../... +:.../.../.#./###/.#./.../...
-:.../.../.../###/.../.../... =:.../.../###/.../###/.../... ::././#/././#/. .:././././././# ·:./././#/././. ×:.../.../#.#/.#./#.#/.../... –:..../..../..../####/..../..../.... —:...../...../...../#####/...../...../.....
“:#.#/#.#/.../.../.../.../... ”:#.#/#.#/.../.../.../.../... ‘:#/#/././././. ’:#/#/././././. º:###/#.#/###/.../.../.../... ª:.##/#.#/.##/.../.../.../... <:.../..#/.#./#../.#./..#/... >:.../#../.#./..#/.#./#../...
[:##/#./#./#./#./#./## ]:##/.#/.#/.#/.#/.#/## …:...../...../...../...../...../...../#.#.# ✓:...../...../....#/...#./#.#../.#.../..... a:.##./...#/.###/#..#/.### c:.##./#.../#.../#.../.##. e:.##./#..#/####/#.../.##.
m:##.#./#.#.#/#.#.#/#.#.#/#.#.# n:###./#..#/#..#/#..#/#..# o:.##./#..#/#..#/#..#/.##. r:#.#/##./#../#../#.. s:.###/#.../.##./...#/###. u:#..#/#..#/#..#/#..#/.### v:#..#/#..#/#..#/.##./.##. w:#.#.#/#.#.#/#.#.#/#.#.#/.#.#.
x:#..#/#..#/.##./#..#/#..# z:####/..#./.#../#.../#### g|.###/#..#/#..#/.###/...#/.##. j|../.#/../.#/.#/.#/.#/#. p|###./#..#/#..#/###./#.../#... ☞:...##..../..#######/#########/######.../#######../######.../.#####... q|.###/#..#/#..#/.###/...#/...# y|#..#/#..#/#..#/.###/...#/.##. ,|../../../../.#/#.
;|../.#/../../.#/#."""


def glyphs():
    out = {}
    for code, hexa in [(32 + i, h) for i, h in enumerate(ASCII)] + [(ord(c), h) for c, h in EXTRA.items()]:
        cols = bytes.fromhex(hexa)
        out[code] = {(x, 6 - y) for x in range(5) for y in range(8) if cols[x] >> y & 1}  # (column, height over the baseline)
    return accents(out, 5)


def narrow():
    out = {32: set()}
    for g in NARROW.split():
        rows = g[2:].split("/")
        out[ord(g[0])] = {(x, len(rows) - 1 - y - 2 * (g[1] == "|")) for y, r in enumerate(rows) for x, v in enumerate(r) if v == "#"}
    return accents(out, 4)


def accents(out, wide):
    import unicodedata
    for base, c in (("c", "ç"), ("C", "Ç")):
        out[ord(c)] = out[ord(base)] | {(2, -1), (1, -2), (2, -2)}
    for c in ACCENTED:
        base, mark = unicodedata.normalize("NFD", c)
        dots = {p for p in out[ord(base)] if not (base == "i" and p[1] > 4)}
        top, rows = max(y for _, y in dots), MARKS[mark]
        left = (({"I": 3, "i": 1}.get(base, 4) if wide == 4 else 5) - len(rows[0]) + 1) // 2
        out[ord(c)] = dots | {(left + x, top + 3 - r) for r, row in enumerate(rows) for x, v in enumerate(row) if v == "#"}
    done = {}
    for code, dots in out.items():  # proportional: cut the empty columns
        left = min((x for x, _ in dots), default=0)
        dots = {(x - left, y) for x, y in dots}
        done[code] = (dots, max((x for x, _ in dots), default=1 if wide == 5 else 0) + 2)
    return done


def runs(dots):
    """Horizontal runs (x, y, length), so a row of dots is one rectangle."""
    for x, y in sorted(dots, key=lambda p: (p[1], p[0])):
        if (x - 1, y) not in dots:
            n = 1
            while (x + n, y) in dots:
                n += 1
            yield x, y, n


def write_font(path, name="Magnum Pixel", letters=None):
    U, EM, UP, DOWN = 100, 1000, 1000, 300
    items = sorted((letters or glyphs()).items())
    shapes = [({(0, y) for y in range(7)} | {(4, y) for y in range(7)} | {(x, y) for x in range(5) for y in (0, 6)}, 6)] + [g for _, g in items]
    glyf, loca, hmtx, max_pts, max_ct = b"", [0], b"", 0, 0
    for dots, adv in shapes:
        rects = [(x * U, y * U, (x + n) * U, (y + 1) * U) for x, y, n in runs(dots)]
        if rects:
            pts = [p for a, b, c, d in rects for p in ((a, b), (a, d), (c, d), (c, b))]
            xs, ys = [p[0] for p in pts], [p[1] for p in pts]
            data = struct.pack(">hhhhh", len(rects), min(xs), min(ys), max(xs), max(ys))
            data += b"".join(struct.pack(">H", 4 * i + 3) for i in range(len(rects))) + struct.pack(">H", 0) + b"\x01" * len(pts)
            for axis in (xs, ys):
                data += b"".join(struct.pack(">h", v - p) for p, v in zip([0] + axis, axis))
            glyf += data + b"\0" * (-len(data) % 4)
            max_pts, max_ct = max(max_pts, len(pts)), max(max_ct, len(rects))
        loca.append(len(glyf))
        hmtx += struct.pack(">Hh", adv * U, 0)
    n, codes = len(shapes), [c for c, _ in items]
    segs = []  # (first, last, delta)
    for i, c in enumerate(codes):
        if segs and segs[-1][1] == c - 1:
            segs[-1][1] = c
        else:
            segs.append([c, c, (i + 1 - c) % 65536])
    segs.append([0xFFFF, 0xFFFF, 1])
    k = len(segs)
    e = k.bit_length() - 1
    body = struct.pack(">HHHH", 2 * k, 2 << e, e, 2 * k - (2 << e)) + b"".join(struct.pack(">H", s[1]) for s in segs) + b"\0\0"
    body += b"".join(struct.pack(">H", s[0]) for s in segs) + b"".join(struct.pack(">H", s[2]) for s in segs) + b"\0\0" * k
    cmap = struct.pack(">HHHHI", 0, 1, 3, 1, 12) + struct.pack(">HHH", 4, len(body) + 6, 0) + body
    names = {1: name, 2: "Regular", 3: name + " 1", 4: name, 5: "Version 1.0", 6: name.replace(" ", "")}
    rec, text = b"", b""
    for i, s in names.items():
        s = s.encode("utf-16-be")
        rec += struct.pack(">HHHHHH", 3, 1, 0x409, i, len(s), len(text))
        text += s
    wide = max(a for _, a in shapes) * U
    tables = {
        b"OS/2": struct.pack(">HhHHHhhhhhhhhhhh10sIIII4sHHHhhhHHIIhhHHH", 4, 500, 400, 5, 0, 650, 600, 0, 75, 650, 600, 0, 350, 50, 300, 0, bytes(10),
                             3, 0, 0, 0, b"MGNM", 0x40, codes[0], codes[-1], UP, -DOWN, 0, UP, DOWN, 1, 0, 500, 700, 0, 32, 1),
        b"cmap": cmap, b"glyf": glyf,
        b"head": struct.pack(">IIIIHHQQhhhhHHhhh", 0x10000, 0x10000, 0, 0x5F0F3CF5, 3, EM, 0, 0, 0, -200, wide, UP, 0, 8, 2, 1, 0),
        b"hhea": struct.pack(">IhhhHhhhhhhhhhhhH", 0x10000, UP, -DOWN, 0, wide, 0, 0, wide, 1, 0, 0, 0, 0, 0, 0, 0, n),
        b"hmtx": hmtx, b"loca": b"".join(struct.pack(">I", o) for o in loca),
        b"maxp": struct.pack(">IHHHHHHHHHHHHHH", 0x10000, n, max_pts, max_ct, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0),
        b"name": struct.pack(">HHH", 0, len(names), 6 + len(rec)) + rec + text, b"post": struct.pack(">IIhhIIIII", 0x30000, 0, -100, 100, 0, 0, 0, 0, 0)}
    total = lambda d: sum(struct.unpack(f">{(len(d) + 3) // 4}I", d + b"\0" * (-len(d) % 4))) & 0xFFFFFFFF
    t = len(tables)
    e = t.bit_length() - 1
    head, data, at = struct.pack(">IHHHH", 0x10000, t, 16 << e, e, 16 * t - (16 << e)), b"", 12 + 16 * t
    for tag, d in tables.items():
        head += tag + struct.pack(">III", total(d), at + len(data), len(d))
        data += d + b"\0" * (-len(d) % 4)
    font = bytearray(head + data)
    spot = 12 + 16 * t + data.index(tables[b"head"]) + 8
    font[spot:spot + 4] = struct.pack(">I", (0xB1B0AFBA - total(bytes(font))) & 0xFFFFFFFF)
    path.write_bytes(font)


# ---- pieces: 16x16. # outline, o body, = inner line. Rows of 8 are mirrored ----
PIECES = {
    "k": "......## ......#o ....###o ....#ooo ....###o .###..#o #ooo##oo #oooo=oo #oooo=oo .#oooo=o .#oooooo ..#ooooo ..#===== .#oooooo .#oooooo .#######",
    "q": ".......# #..#..#o ##.##.#o #o##o##o #oo#oo#o .#oooooo .#oooooo ..#ooooo ..#===== ...#oooo ...#oooo ...#==== ..#ooooo .#====== .#oooooo .#######",
    "r": "........ ..###.## ..#o#.#o ..#o###o ..#ooooo ..#===== ...#oooo ...#oooo ...#oooo ...#oooo ...#oooo ...#==== ..#ooooo .#====== .#oooooo .#######",
    "b": ".......# ......#o ......## .....#oo ....#oooo=o#.... ....#ooo=oo#.... ....#ooo .....#oo .....#== .....#oo .....#oo ....#ooo ...#oooo ..#===== ..#ooooo ..######",
    "n": "......#.#....... .....#o#o##..... ....#oooooo##... ...#ooooooo=o#.. ..#oo=oooooo=o#. .#oooooooooo=o#. #ooooooooooo=o#. #o=oooo#oooo=o#. #ooo###oooooo=#. .###.#oooooo=o#. ....#oooooo=oo#. ...#oooooooooo#. ...#oooooooooo#. ..#===========#. ..#ooooooooooo#. ..#############.",
    "p": "........ ........ ......## .....#oo ....#ooo ....#ooo .....#oo ....#=== .....#oo .....#oo ....#ooo ....#ooo ...#oooo ..#===== ..#ooooo ..######",
}
# ---- other piece styles ----
FACE = "...#oooo ..#ooooo ..#o==oo ..#o==oo ..#ooooo ..#ooo== .#oooooo .#######"  # shared body of the creatures
HATS = {
    "k": "......## ......#o ....###o ....#ooo ....###o ......#o ..###### ..#=====",
    "q": ".......# .......# .#....#o .##...#o .#o#.#oo .#oo#ooo .#oooooo ..#=====",
    "r": "........ ........ .###.### .#o#.#oo .#o###oo .#oooooo .#oooooo ..#=====",
    "b": ".......# ......#o .....#oo ....#oo= ....#=== ....#oo= ...#oooo ...#====",
    "p": "........ ........ ........ ........ ........ ........ .....### ....#ooo",
}
HORSE = """....##..##...... ....#o##o#...... ...#oooooo##.... ..#oooooooo=o#.. .#oo==ooooo=o#.. .#oo==oooooo=o#. #ooooooooooo=oo# #o=ooooooooo=oo#
#ooooo###ooo=oo# .#####.#oooo=oo# ......#oooooooo# .....#ooooooooo# ....#ooooooooo#. ...#==========#. ..#ooooooooooo#. ..#############."""
LETTERS = {"k": "R", "q": "D", "r": "T", "b": "B", "n": "C", "p": "P"}

# ---- Magno, the teacher: an old tower. # outline and glasses, s stone, d shade, w lens, m moss, y scarf ----
MAGNO = """........................ ..#####..######..#####.. ..#sss#..#ssss#..#ssd#.. ..#sss####ssss####ssd#.. ..#ssssssssssssssssdd#.. ..#dddddddddddddddddd#..
...#ssssssssssssssdd#... ...#s######ss######d#... ...#s#wwww#ss#wwww#d#... ...#s#wwww####wwww#d#... ...#s#wwww#ss#wwww#d#... ...#s######ss######d#...
...#ssssssssssssssdd#... ...#smmsssmmmmsssmmd#... ...#smmmmmmmmmmmmmmd#... ...#ssmmmmssmmmmssdd#... ...#ssssssssssssssdd#... ...#ssssssssssssssdd#...
..#yyyyyyyyyyyyyyyyyy#.. ..#yyyyyyyyyyyyyyyyyy#.. ...#sssssssssssyyydd#... ..#ssssssssssssyyyddd#.. .#sssssssssssssyyydddd#. .######################."""
# Magno in layers, from back to front: chest, end of the scarf, hand, head, moustache; over them eyes, lids, brows and mouth by mood.
# Dots are (column, line). Eyes and brows are given for the left side; the right one is 8 columns further, unless it has its own.
row = lambda y, a=6, b=9: [(x, y) for x in range(a, b + 1)]
PUPIL = [(7, 9), (8, 9), (7, 10), (8, 10)]
MOODS = { # eyes, lids, brows, mouth [, right eye, right lids, right brow]
    "calmo": (PUPIL, row(8), row(6), row(16, 10, 13)),
    "fala": (PUPIL, row(8), row(6), row(16, 10, 13) + row(17, 10, 13)),
    "feliz": ([(7, 8), (8, 8), (6, 9), (9, 9)], [], [(6, 6), (7, 5), (8, 5), (9, 6)], [(9, 16), (14, 16)] + row(17, 10, 13)),
    "pensa": ([(8, 8), (9, 8), (8, 9), (9, 9)], [], row(6), row(16, 12, 13), None, None, row(5)),
    "alerta": (PUPIL + [(7, 8), (8, 8)], [], row(5), [(11, 16), (12, 16), (11, 17), (12, 17)]),
    "estranha": (PUPIL, row(8), [(6, 5), (7, 5), (8, 6), (9, 6)], [(10, 17), (11, 16), (12, 16), (13, 17)], [(7, 9), (8, 9)], row(8) + row(10), row(5)),
    "consola": ([(7, 9), (8, 9), (7, 10), (8, 10)], row(8), [(6, 6), (7, 6), (8, 5), (9, 5)], [(10, 17), (11, 16), (12, 16), (13, 17)], None, None, [(6, 5), (7, 5), (8, 6), (9, 6)]),
}
HAND = "........ ######.. #sssss#. .####ss# ...#sss# ...#sss# ...####. ........" # points to the left; its corner goes to (0, 15)


def magno_layers():
    rows, moved = grid(MAGNO, 24), lambda dots: [(x + 8, y) for x, y in dots]
    cut = lambda y: [c if not (c == "m" or (c == "y" and y >= 20)) else "s" for c in rows[y]] # what hides under the moustache and the scarf is stone
    part = lambda a, b: {c: path_dots(d) for c in "#sdwy" if (d := [(x, y) for y in range(a, b) for x, k in enumerate(cut(y)) if k == c])}
    only = lambda ch, a, b: path_dots([(x, y) for y in range(a, b) for x, k in enumerate(rows[y]) if k == ch])
    hand = {c: path_dots([(x, y + 15) for y, r in enumerate(HAND.split()) for x, k in enumerate(r) if k == c]) for c in "#s"}
    lens = [(x, y) for y in range(8, 11) for x in range(6, 10)]
    moods = {}
    for m, (eyes, lids, brow, mouth, *right) in MOODS.items():
        e2, l2, b2 = [r if r is not None else l for r, l in zip(right or [None] * 3, (eyes, lids, brow))]
        moods[m] = {"lids": path_dots(lids + moved(l2)), "eyes": path_dots(eyes + moved(e2)), "brows": path_dots(brow + moved(b2)), "mouth": path_dots(mouth)}
    return {"layers": {"chest": part(18, 24), "tail": {"y": only("y", 20, 24)}, "hand": hand, "head": part(0, 18), "moss": {"m": only("m", 0, 24)}},
            "blink": {"s": path_dots(lens + moved(lens)), "#": path_dots(row(9) + moved(row(9)))}, "moods": moods}


# ---- the opponents of the Torres (the 16 in play, then 44 still without a floor): left half of a 16x16 face, mirrored. # outline, a b c own colours, w white ----
FACES = {
    "pingo": ".......# ......#a .....#aa ....#aaa ...#aaaa ..#aaaaa ..#aaaaa .#aaaaaa .#aawwaa .#aaw#aa .#aaaaaa .#abaaa# .#bbaaaa ..#bbbaa ...#bbbb ....####",
    "trote": "..##.... ..#a#... ..#aa### ..#aaacc ..#aaacc .#aaaacc .#aw#aac .#aw#aaa .#aaaaaa ..#aaaaa ..#aabbb ...#bbbb ...#b#bb ...#bbbb ....#b## .....###",
    "faisca": ".#...... .##...#. .#c#.#c# .#cc#ccc ..#ccccc ##cccccc #ccaaaaa .#aaaaaa .#a##aaa .#aw#aaa .#aaaaaa .#aaaa## ..#aaaww ..#aaaa# ...#baaa ....####",
    "bento": "....#### ...#aaaa ..#aaaaa ..#aaaaa .#caaaaa .#ccaaaa .#ca###a .#caw#aa .#caaaaa .#caaaab ..#aaaaa ..#aa### ..#ccccc ..#ccccc ...#cccc ....####",
    "iris": ".#...#.. .##.##.# .#c#cc#c .#cccccc ..#ccccc ..###### .#aaaaaa #aaawwww #aawwwbb #aawwb## #aawwb## #aawwwbb #aaawwww .#aaaaaa ..#aaa## ...#####",
    "regua": ".......# ......#c ..###### ..#aaaaa ..#a#a#a ..#aaaaa .##bbbbb .#cb###b .##bwc#b ..#b###b ..#bbbbb ..#bb### ..#bb#w# ..#bb### ..#bbbbb ..######",
    "sombra": ".....### ...##aaa ..#aaaaa ..#aaabb .#aaab## .#aab### .#aab#cc .#aab#cc .#aab### .#aab### .#aaab## .#aaaab# #aaaaaab #aaaaaaa #abababa ########",
    "muralha": "##.##.## #a##a##a #aaaaaaa #bbbbbbb #aaa#aaa #aa###aa #a#cc#aa #a#cc#aa #aa##aaa #bbbbbbb #aaaaaaa #a###### #a#w#w#w #a###### #aaaaaaa ########",
    "zuca": "........ ...##### ..#aaaaa .#aaaaaa .#a##aaa #aaw#aaa #aaw#aaa #aaaaaaa #a###### #a#w#w#w #a#ccccc #a#ccccc #a#w#w#w #aa##### .#aaaabb ..######",
    "tridente": "#.....#. ##...##. #c#..#c# #c#..#c# #cc##cc# .#cccccc ..##aaaa .#aaaaaa .#a##aaa .#aaw#aa .#aaw#aa .#aaaaaa .#aa#### ..#aaaww ...#aabb ....####",
    "agulha": ".......# ......#c ......#c .....#cc .....##c ....#aaa ...#aaaa ..#aaaaa ..#a##aa ..#aw#aa ..#aaaaa ..#aaaa# ...#aaa# ...#bbaa ....#bbb .....###",
    "brasa": "......#. .....#c# ...#.#cc ..#c##cc ..#cccww ..##cwww .#aa###w .#aaaaa# #aa##aaa #aac#aaa #aac#aaa #aaaaaaa #abaa### .#baaaaa ..#bbbaa ...#####",
    "cortina": "######## #bbbbbbb ######## #aa#aa#. #aa#aa## #aa#a#ww #aa#a#w# #aa#a#w# #aa#a#ww #aa#aa## #cc#cc#. #aa#a#.. #aa#a#.. #aa#aa#. #aa#aa#. ########",
    "tunel": "...##### ..#aaaaa .#aaaaaa .#a##### .#a#wwww .#a#w##w .#a#w##w .#a#wwww .#a##### .#aaaaaa .#acca#b .#acca#b .#aaaaaa .####### ..#b#b#b .#######",
    "oferta": "..###... .#ccc#.. .#c##c#. ..#ccc#c ...####c ######## #aaaaa#c #aaaaa#c ######## .#aaaa#c .#a##a#c .#aw#a#c .#aaaa#c .#aa###c .#bbbb#c .#######",
    "tormenta": "....###. ...#aaa# ..#aaaaa .##aaaaa #aaaaaaa #aa##aaa #aaa##aa #aaaw#aa #aaaaaaa #bbaa### .#bbbbbb ..###### ...#cc#. ..#cc##. ..##c#.. ...##...",
    "estaca": ".......# ......#a .....#aa ....#aaa ...#aaaa ..#aaaaa ..#a##aa ..#aw#aa ..#aaaaa ..#aaa## ..#aaaaa ..#bbbbb .####### #ccccccc #ccccccc ########",
    "mirante": ".####... .#bb#... #aaaa### #aaaa#bb #aaaa#bb #aaaaaaa #aaaaaaa ######## #cccc### #cw#c#bb #cw#c#aa #cccc#aa ######aa ...#aa## ...#aaaa ...#####",
    "cabrito": "..##.... .#cc#... .#c##... ..#cc### ..#ccaaa ##.#aaaa #a#aaaaa #aaa##aa .##aw#aa ..#aaaaa ..#aaaaa ...#abbb ...#ab#b ...#bbbb ....#aaa .....###",
    "toco": "........ ..###### .#cccccc #cc###cc #cc#cc## #ccccccc ######## .#aaaaaa .#a##aaa .#aw#aaa .#aaaaaa .#aaa### .#abaaaa #aabaaba #abbabba ########",
    "bussola": "......## ......#b .....### ...##aaa ..#aaaac .#aaaaac .#a##aac .#aw#aac #aaaaaac #aaaaabb .#aaaabb .#aaaaab .#aa#### ..#aaaaa ...##aaa .....###",
    "colina": ".......# ..#..#.c ..##.##c ..#cc#cc ..#ccccc ..###### ...#aaaa ..#aaaaa .#aa##aa .#aaaw#a .#aaaaaa #aaaaa## #abbaaaa #bbbbbaa #bbbbbbb ########",
    "martelo": "........ ######## #aaaaaaa #aa##aaa #aaw#aaa #aaaaaaa #aaa#### #bbbbbbb ######## .....#cc .....#cc .....#cc .....#cc .....#cc .....#cc .....###",
    "vespa": "..#..... ...#.... ....#### ...#aaaa ..#a##aa ..#aw#aa ..#aaaaa ###aa### #cc#aaaa #cc#bbbb #cc#aaaa ###bbbbb ..#aaaaa ...#bbbb ....##aa ......##",
    "carrilhao": "......## .....#cc .....#cc ....#### ...#aaaa ..#aaaaa ..#aaaaa .#aaaaaa .#a##aaa .#aw#aaa .#aaaaaa .#aa#### .#aaaaaa #bbbbbbb ######## ......#c",
    "lanterna": "....#### ...#.... ...#.### ....#ccc ...#cccc ..###### .#aaaaaa .#aaaaaa .#a##aaa .#aw#aaa .#aaaaaa .#aaa### .#abbbbb ..###### ..#ccccc ..######",
    "morcego": "........ ...#.... ...##... ...#c#.. ...#cc## ...#aaaa #..#aaaa ##.#a##a #b##aw#a #bb#aaaa #bbb#a## #bbb#aaw #b#b#aaa #..#b#aa ....#b## ......##",
    "arapuca": ".#.#.#.# .#a#a#a# #aaaaaaa #aa##aaa #aaw#aaa #aaaaaaa ######## #w#w#w#w ##..#### ...#cccc ##.#cccc #w#w#### ######## #aaaaaaa #bbbbbbb ########",
    # the player of other days: a crown over a sheet
    "fantasma": "......## ......#c .....### .#...#aa #c#.#aaa #a##aaaa .#aaaaaa .#a##aaa .#a#waaa .#aaaaaa .#aaaaaa ..#aaa## ..#aaaaa .#aaaaab .#ab#ab# ..#..#..",
    "assombro": "....#### ..##aaaa .#aaaaaa .#aaaaaa #aaaaaaa #aa##aaa #aa##aaa #aaw#aaa #aaaaaaa #aaaaa## #aaaaa## #aaaaaaa #baaabaa #bb#abb# #b#.#b#. ##...#..",
    "neblina": "........ .....### ....#aaa ..###aaa .#aaaaaa .#aaaaaa #aaaaaaa #aa##aaa #aaaw#aa #aaaaaaa #baaaaa# .#bbaaaa ..###### ........ ..bb.bbb .bbb..bb",
    "broto": "..###... .#aaa#.. .#baaa#. ..#bbaa# ...###b# ......#b ..###### .#cccccc .#c##ccc .#cw#ccc .#cccccc ..#cc### ..#ccccc ...#cccc ...##### ........",
    "tijolo": "........ ........ ######## #aaaaaaa #aaaaaaa #aa##aaa #aaw#aaa #aaaaaaa #aaa#### #bbbbbbb ######## #aaa#aaa #aaa#aaa #bbb#bbb ######## ........",
    "lagarta": ".#...... ..#..... ..#.#### ...#aaaa ..#aaaaa ..#a##aa ..#aw#aa ..#aaaaa ..#aaa## ...#aaaa .##bbbbb #bb##### #aaaaaaa #bbaabba #aaaaaaa ##.##.##",
    "cupim": ".#...... ..#..#.. ...#.#.. ....#### ...#cccc ..#ccccc ..#c##cc ..#cw#cc #.#ccccc .##ccc## ..###### #.#aaaaa .##aaaaa ..#bbbbb #.#aaaaa .#######",
    "casulo": "......## ......#c ......#c .....### ....#aaa ...#aabb ..#aaaaa ..#abbbb ..#a##aa ..#aw#aa ..#aaaaa ..#bbbaa ..#aaa## ...#abbb ....#aaa .....###",
    "rainha": ".#....#. ..#....# ...#.#c# ...##cc# ...#cccc ...##### ..#aaaaa .#aaaaaa .#a##aaa .#aw#aaa .#aaaaaa ..#aa### ...#aaaa .##bbbbb #..#bbbb ..#.####",
    "vela": ".......# ......#c .....#cc .....#cw .....#cc ......## ...##### ..#aaaaa ..#a##aa ..#aw#aa ..#aaaaa ..#aaa## ..#abaaa ..#bbaaa .####### #bbbbbbb",
    "jabuti": "........ .....### ...##bbb ..#bbccb .#bbcccb .#bcccbb #bbccbbc ######## .#aaaaaa ..#aaaaa ..#a##aa ..#aw#aa ..#aaaaa ..#aaa## ##.#aaaa #a######",
    "farol": ".....### ....#bbb ....#### c.c.#ccc ...##cww c.c.#ccc ....#### ...#aaaa ...##aaa ...#w#aa ...#aaaa ...#aa## ..#bbbbb ..#aaaaa ..#bbbbb .#######",
    "ancora": "......## .....#c# ......## .####### .#aaaaaa .#a##aaa .#aw#aaa .#aaaaaa .####### .....#aa ##...#aa #a#..#aa #aa#.#bb #baa##bb .#bbbbbb ..######",
    "abaco": "######## #aaaaaaa #a#bb#bb #a#bb#bb ######## #aaaaaaa #aa##aaa #aaw#aaa #aaaaaaa #aaaa### ######## #a#cc#cc #a#cc#cc ######## #aaaaaaa ########",
    "ampulheta": "######## #bbbbbbb .####### .#aaaaaa .#a##aaa .#aw#aaa .#accccc ..#acccc ...#accc ....#acc ...#aaac ..#aaaac .#aaaccc .#aacccc ######## #bbbbbbb",
    "mascara": "........ .#...#.. #b#.#b#. #bb##bb# .#bbbbbb ######## #aaaaaaa #aa###aa #aaw##aa #aaaaaaa .#aaaaaa .#aaaaaa ..#aaa## ...#aaaa ....#### ........",
    "vitrola": "..###### .#aaaaaa #aabbbbb #aab#### #aabbbbb .#aaaaaa ..###### ......#b ######## #ccccccc #cc##ccc #ccw#ccc #ccccccc #cccc### #ccccccc ########",
    "espelho": "....#### ..##bbbb .#bb#### .#b#aaaa #b#aaaaa #b#aaaac #b##aaaa #b#w#aaa #b#aaaaa #b#aaa## .#b#aaaa .#bb#### ..##bbbb ....#### ....#bbb ...#####",
    "candelabro": ".#.....# #c#...#c #c#...#c #w#...#w #w#...#w #a####aa #aaaaaaa .####### ...#aaaa ..#aaaaa ..#a##aa ..#aw#aa ..#aaaaa ...#aa## ..#bbbbb .#######",
    "luva": "......## ..##..#a .#aa#.#a .#aa#.#a .#aa###a ##.#aaaa #a##aaaa #aaaaaaa #aa##aaa #aaw#aaa .#aaaaaa .#aaaa## ..#aaaaa ..###### ..#ccccc ..######",
    "leque": "....#### ..##abaa .#abaaba #abaabaa #baabaab ######## ..#ccccc ..#c##cc ..#cw#cc ..#ccccc ..#ccc## ...#cccc ....#### ...#bbbb ..#aaaaa ..######",
    "migalha": "....##.. ..##aa#. .#aaaca# .#acaaaa #aaaaaaa #aa##aaa #aaw#aaa #aaaaaaa #caaa### #aaaaaaa #baacaaa .#baaaac .#bbaaaa ..##bbbb ....#### ........",
    "pimenta": ".......# ......#c .....#cc ...##ccc ..#ccccc .#acaaca .#aaaaaa .#a##aaa .#aw#aaa .#aaaaaa .#aaa### ..#aaaaa ..#baaaa ...#baaa ....#bba .....###",
    "queijo": ".......# .....##c ...##ccc .##ccccc #ccccccc ######## #aaaaaaa #aa##aaa #aaw#aaa #aaaaaaa #bbaa### #bbaaaaa #aaaaabb #aaaaabb ######## ........",
    "panela": "..c..c.. ...c..c. ..c..c.. ......## .####### .#bbbbbb ######## ###aaaaa #b#aaaaa #b#a##aa ###aw#aa ..#aaaaa ..#aaa## ..#aaaaa ..#bbbbb ...#####",
    "cutelo": "######## #aaaaaaa #aaaaaaa #aa##aaa #aaw#aaa #aaaaaaa #aaa#### #aaaaaaa #wwwwwww ######## .....#cc .....#cc .....#cc .....#cc .....#cc .....###",
    "glutao": "....#### ..##aaaa .#aaaaaa #aaaaaaa #aa##aaa #aaw#aaa #aaaaaaa #baa#### #aa#wwww #aa#cccc #aaa#### .#baaaaa .##wwwww ..#wwcww ...#wwww ....####",
    "arauto": "....#### ..##aaaa .#aaaaaa .#a##aaa .#aw#aaa .#aaaaaa .#aab### .#aaaaaa ..##aaaa ....#### .....#bb ..####aa .#ccc#aa .#ccc#aa .#cc##aa .##..###",
    "estandarte": "......## ......#c ######## #ccccccc #aaaaaaa #aa##aaa #aaw#aaa #aaaaaaa #aaaa### #aaaaaaa #baaaaaa #bbaaaa# #bbaa##. #bb##... ###..... ........",
    "escudeiro": ".......# ......#c ......#c ...##### ..#aaaaa .#aaaaaa .#aaaaaa .####### .###w##a .####### .#aaa#a# .#aaa#a# .#aaaaaa ..#bbbbb ...#bbbb ....####",
    "alquimista": "....#### ....#ccc ....#### .....#cc .....#cc ....#ccc ...#cccc ..#aaaaa .#aaaaaa #aa##aaa #aaw#aaa #aaaaaaa #aaaa### #baaaaaa .#bbbbbb ..######",
    "carcereiro": "....#### ...#cccc ..#cc### ..#c#... ..#c#... ######## #aaaaaaa #aa##aaa #aaw#aaa #aaaaaaa #aaaaa## #aaaaa## #aaaaaa# #baaaaa# #bbbbbbb ########",
    "monarca": "#..#...# #c#c#.#c #ccccccc #ccwcccb ######## .#aaaaaa .#a##aaa .#aw#aaa .#aaaaaa .#wwwwww .#ww#### .#wwwwww #b#wwwww #bb#wwww #bbbb#ww ########",
}
# ---- the cards of the Torre: same rule as the faces. a colour of the kind of card, b its shade, c yellow, w light ----
CARDS = {
    "volta": "..###### ..#aaaaa ..###### ...#wwww ...#wwww ...#cccc ....#ccc .....#cc .....#wc ....#wwc ...#wwwc ...#wwcc ...#cccc ..###### ..#aaaaa ..######",
    "olho": "....cccc ..cccccc ....#### ..##wwww .#wwwwww #wwwwaaa #wwwaaa# #wwaaa## #wwaaa## #wwwaaa# #bwwwaaa .#bwwwww ..##bbbb ....#### ........ ........",
    "ficha": "....#### ..##cccc .#cccccc .#cc#### #cc#aaaa #cc#aaw# #cc#aa#w #cc#aaaw #cc#aaaw #cc#aaww #cc#awww #cc#bbbb .#cc#### .#cccccc ..##cccc ....####",
    "cavalaria": PIECES["n"].replace("o", "a").replace("=", "w"),
    "marcha": "......## .....#aa .....#aa ......#a ..##.### .#cc#.#a .#cc#.#a ..##..#a .####.#a ..#c##aa ..#c#aaa ..#c#### .#cc#... #cccc#.. ######.. ........",
    "folego": ".......# ......#a ......#a .....#aa ..#..#aa .#a##aaa .#aaaaac #aaaaacc #aaaaacc #aaaaccw #baaccww #baaccww .#baccww .#bbaccw ..##bacc ....####",
    "embalo": ".......#######.. ......#cccccc#.. .....#cccccc#... .....#ccccc#.... ....#ccccc#..... ....#cccc######. ...#cccccccccc#. ...#aaaaaaacc#.. ...#####ccca#... .......#cca#.... ......#cca#..... ......#ca#...... .....#ca#....... .....#a#........ ....###......... ....#...........",
    "xeque": "........ .......# ......#c ##.....# #c#...#a #ac#.#aa #aac#aaa #aaaaaaa #aaaaa## #aaaaa#w #aaaaa#w #aaaaa## #bbbbbbb ######## ........ ........",
    "estribo": "......## .....#cc .....#cc ......## .....#a# ....#aa# ...#aa#. ..#aa#.. ..#a#... .#aa#... .#a#.... .#a#.... .#a##### #aaaaaaa #bbbbbbb ########",
    "corrente": "...##### ..#aaaaa .#aa#### .#a#.... .#a#..## .#a#.#cc .#aa##c# ..#aa#c# ...###c# ....#cc# .....#c# .....#c# .....#c# .....#cc ......## ........",
    "sino": "......## .....#ww .....### ....#ccc ...#cccc ...#cwcc ..#ccwcc ..#ccccc ..#ccccc .#cccccc .#cccccc #aaaaaaa ######## .....#bb ......## ........",
    "balanca": "......## .....#cc .####### #aaaaaaa .###.##a .#.#..#a #...#.#a #...#.#a #####.#a #ccc#.#a .###..#a ......#a ......#a ....###a ...#bbbb ...#####",
    "ultimo": "######## #ccccccc ######## #aa#aa#w #aa#aa#w #aa#aa#w #aa#a#ww #aa#a#ww #aa#a#ww #aaa#www #aaa#www #ccc#www #aa#wwww #aa#wwww #bb#wwww ########",
    "paciencia": "######## #aaaaaaa ######## .#wwwwww .#wccccc ..#wcccc ...#wccc ....#wcc ....#wwc ...#wwwc ..#wwwwc .#wwwccc .#wccccc ######## #bbbbbbb ########",
    "colecionador": ".......# ......#c ......#c .....#cc ######cc #ccccccc .#cccccw ..#ccccw ..#ccccc ..#ccccc .#cccc#c .#cc##.# .###...# .#aaaaaa .#bbbbbb .#######",
    "maratona": "......## .....#aa ......## ....#### ..##cccc .#ccwwww .#cwwwww #cwwwww# #cwwwww# #cwwwww# #cwwwwww #cwwwwww .#cwwwww .#ccwwww ..##cccc ....####",
    "est-garfo": "######## #aaaaaaa #awwwwww #aww#ww# #aww#ww# #aww#ww# #aww#### #awwww## #awwwww# #awwwww# #awwwww# #awwwwww #aaaaaaa #bbbbbbb #ccccccc ########",
    "est-cravada": "######## #aaaaaaa #awwwwww #aww#### #awww#cc #awww#cc #aww#ccc #aww#### #awwwww# #awwwww# #awwwww# #awwwwww #aaaaaaa #bbbbbbb #ccccccc ########",
    "est-espeto": "######## #aaaaaaa #awwwww# #awww### #aww#bbb #awww### #awwwww# #awww### #aww#ccc #awww### #awwwww# #awwwww# #aaaaaaa #bbbbbbb #ccccccc ########",
    "est-xeque": "######## #aaaaaaa #awwwwww #awwwww# #aww#w#c #aww#w#c #aww#c#c #aww#ccc #aww#ccc #aww#### #aww#ccc #aww#### #aaaaaaa #bbbbbbb #ccccccc ########",
    "est-roque": "######## #aaaaaaa #awwwwww #aww##w# #aww#c#c #aww#ccc #awww#cc #awww#cc #awww#cc #aww#ccc #aww#### #awwwwww #aaaaaaa #bbbbbbb #ccccccc ########",
    "est-promocao": "######## #aaaaaaa #awwwww# #awwww#c #awww#cc #aww#ccc #aww###c #awwww#c #awwww#c #awwww#c #awwww## #awwwwww #aaaaaaa #bbbbbbb #ccccccc ########",
    "dourado": "....#### ..##cccc .#cccccc .#ccwwww #ccwcccc #ccwcccc #ccwcc## #ccwcc#a #ccwcc#a #ccwcc## #cccwccc #ccccwww .#cccccc .#bbbbbb ..##bbbb ....####",
    "escolta": "######## #aaaaaaa #acccccc #accccww #accccww #accwwww #accwwww #accccww .#acccww .#acccww ..#acccc ..#aaccc ...#aacc ....#aac .....#aa ......##",
    "veterano": ".#####.. .#aab#.. ..#aab#. ...#aab# ....#aab .....### ....#ccc ...#cccc ..#ccwcc ..#cwwcc ..#ccccc ..#ccccc ...#cccc ....#ccc .....### ........",
    "promessa": ".####### #wwwwwww #wwwwwww ##wwwwww .#w##### .#wwwwww .#w##### .#wwwwww .#w##### .#wwwwww .#wwwwaa .#wwwaaa .#wwwabb ##wwwwaa #bbbbbbb ########",
    "exposto": PIECES["k"].replace("o", "a").replace("=", "w"),
    "penhor": PIECES["r"].replace("o", "a").replace("=", "w"),
}
# the blessings of the champions: a flame, a shield, a king near the end, an hourglass, a needle through a piece
CARDS.update({
    "tal": ".......# ......#c .....#cc .#...#cc #c#.#ccc #cc#cccw .#ccccww .#cccwww #ccccwww #cccwwww #cccwwaa #cccwaaa .#ccwaaa ..#ccaaa ...##aaa .....###",
    "petrosian": "######## #aaaaaaa #accccca #acccccw #acc#c#w #acc###w #acccc#w #accc##w .#acc##w .#ac###w .#ac###w ..#acccc ..#aaccc ...#aacc ....##aa ......##",
    "capablanca": "......## .....### ......## ...##.## ..#cc#cc ..#ccccc ...#cccc ...#cccc ....#ccc ...#cccc ...##### .#aaaaaa #aaaaaaa #bbbbbbb ######## ........",
    "morphy": "######## #aaaaaaa ######## .#wwwwww .#wcccca ..#wccca ...#wcca ....#wca ....#wwc ...#wwwc ..#wwwcc .#wwcccc .#wccccc ######## #bbbbbbb ########",
    "nimzowitsch": "......#. .....#c# ....#cc# ...#cc#. ..#cc### .#cc#aaa #cc#aaaa ###aaaaa .#aaawaa .#aawwaa .#aaaaaa ..#aaaaa ...#bbbb .####### #bbbbbbb ########",
})
# medal of each discipline of the Curso: a colour of the stage, b its shade, c the rim, w light; the icon goes over it
BADGE = "..###### .#cccccc #ccaaaaa #caaaaaa #cawaaaa #cawaaaa #caaaaaa #caaaaaa #caaaaaa #cbaaaaa .#cbaaaa .#ccbbbb ..#ccccc ...##ccc .....#cc ......##"
CARDS["infantaria"] = CARDS["marcha"]  # the old name stays for climbs begun before
# ---- icons: 12x12, same rule ----
ICONS = {
    "search": "...####..... .##....##... .#......#... #........#.. #........#.. #........#.. #........#.. .#......##.. .##....####. ...####..### .........### ..........#.",
    "sun": ".....# .#...# ..#... ....## ...### ##.### ##.### ...### ....## ..#... .#...# .....#",
    "moon": "....###..... ..###....... .###........ .##......... ###......... ###......... ###......... ####.....#.. .####...##.. .#########.. ..#######... ....###.....",
    "plus": "...... ....## ....## ....## .##### .##### .##### .##### ....## ....## ....## ......",
    "book": "...... ####.. #...## #....# #....# #....# #....# #....# #....# ####.# ....## ......",
    "target": "...### .##... .#.... #...## #..#.. #..#.# #..#.# #..#.. #...## .#.... .##... ...###",
    "eye": "...... ...... ...### .##... #...## #..### #..### #...## .##... ...### ...... ......",
    "clock": "............ ..##........ ..##...##... ############ #..........# #.###..###.# #.#.#..#.#.# #.###..###.# #..........# ############ ............ ............",
    "chart": "............ .........##. .........##. .....##..##. .....##..##. .....##..##. .##..##..##. .##..##..##. .##..##..##. ............ ############ ............",
    "prev": "............ .......##... ......###... .....###.... ....###..... ...###...... ...###...... ....###..... .....###.... ......###... .......##... ............",
    "next": "............ ...##....... ...###...... ....###..... .....###.... ......###... ......###... .....###.... ....###..... ...###...... ...##....... ............",
    "flip": "..#......... .###........ #.#.#....#.. ..#......#.. ..#......#.. ..#......#.. ..#......#.. ..#......#.. ..#......#.. ..#....#.#.# ........###. .........#..",
    "star": ".....# .....# ....## ....## ###### .##### ..#### ..#### ..#### .##### .###.. .#....",
    "check": "............ ..........#. .........### ........###. .......###.. #.....###... ##...###.... ###.###..... .#####...... ..###....... ...#........ ............",
    "erase": "............ .......##... ......####.. .....######. ....#.####.. ...#...##... ..#...##.... .#...##..... .#..##...... ..###....... .########### ............",
    "sound": "......#..... .....##..#.. ....###...#. .######.#..# .######..#.# .######..#.# .######..#.# .######..#.# .######.#..# ....###...#. .....##..#.. ......#.....",
    "mute": "......#..... .....##..... ....###..... .######.#..# .######..##. .######..##. .######.#..# .######..... .######..... ....###..... .....##..... ......#.....",
    "flame": ".....#...... .....##..... ....###..#.. ...####..##. ..#####.###. ..#########. .##########. .####..####. .###....###. .###....###. ..###..###.. ...######...",
    "lock": "............ ....####.... ...#....#... ...#....#... ...#....#... .##########. .##########. .####..####. .####..####. .##########. .##########. ............",
    "coin": "....####.... ..##....##.. .#...##...#. .#..####..#. #...#..#...# #...#..#...# #...#..#...# #...#..#...# .#..####..#. .#...##...#. ..##....##.. ....####....",
    "pawn": "...... ....## ...### ...### ....## ...### ....## ....## ...### ..#### ..#### ......",
    "trophy": "...... ..#### .##### #.#### #.#### .##### ...### ....## ....## ...### ..#### ......",
    "hint": "...... ...### ..#### ..#### ..#### ..#### ...### ...... ...### ...... ....## ......",
    "undo": "............ ...#........ ..##........ .########... .#########.. ..##.....##. ...#......#. ..........#. .........##. ..########.. ..#######... ............",
    "flag": "............ .##......... .########... .#########.. .##########. .#########.. .########... .##......... .##......... .##......... .##......... ............",
    "bolt": "............ ......###... .....###.... ....###..... ...###...... ..#######... .....###.... ....###..... ...###...... ..##........ ..#......... ............",
    "alert": ".....# ....## ....## ...### ...##. ..###. ..###. .####. .##### .####. ###### ######",
    "tower": "............ .##.####.##. .##.####.##. .##########. ..########.. ...######... ...######... ...######... ...######... ..########.. .##########. ............",
    "cap": "............ .....##..... ...######... .##########. ############ .##########. ...######.#. ..#.####.#.# ..#......#.# ..########.# ...######... ............",
    "swords": "##........## ###......### .###....###. ..###..###.. ...######... ....####.... ....####.... .#.######.#. .####..####. ..##....##.. .####..####. ##.#....#.##",
    "steps": "............ .........### .........### .........### ......###### ......###### ......###### ...######### ...######### ...######### ############ ############",
    "crown": "............ #....##....# ##...##...## ###.####.### ############ ############ ############ .##########. .##########. ............ .##########. ............",
    "gem": "............ ..########.. .##.####.##. ############ .##.####.##. ..##.##.##.. ..########.. ...##..##... ....####.... .....##..... ............ ............",
    "close": "............ .##......##. .###....###. ..###..###.. ...######... ....####.... ....####.... ...######... ..###..###.. .###....###. .##......##. ............",
    "repeat": "..######..#. .#......#.#. #........##. .......####. ............ ............ ............ ............ .####....... .##........# .#.#......#. .#..######..",
}


# scenery at the sides of the trail of the course, and the box of pieces on it, left half (the right one mirrors it): # outline, a body, b shade, c detail, w light
SCENE = {
    "arvore": "......## ....##aa ...#aaaa ..#aaaaa ..#aaaaa ..#aaabb ..#aabbb ...#bbbb ....#### .....#cc .....#cc ....#ccc ....####",
    "pinheiro": ".......# ......#a .....#aa .....#a# ....#aab ...#aabb ..#aabbb ...##aab ...#aaab ..#aaabb .#aaabbb ..###### ......#c ......#c ......##",
    "torre": "..##.##. ..#a##a# ..#aaaaa ..##aaaa ...#aaaa ...#aabb ...#abww ...#abww ...#aaaa ...#aaaa ...#aaa# ...#aa#c ...#aa#c ..##aa#c ..#bbb#c ..######",
    "casa": ".......# ......#c .....#cc ....#ccc ...#cccc ..#ccccc .####### ..#aaaaa ..#aw#aa ..#aw#a# ..#aaa#b ..#bbb#b ..######",
    "arbusto": ".....### ...##aaa ..#aaaaa .#aaaabb .#aabbbb ..######",
    "pedra": "......## ....##aa ...#aaab ..#aaabb ..#abbbb ..######",
    "cacto": "......## ......#a ...#..#a ..#a#.#a ..#a#.#a ..#aa##a ...#aaaa ....###a ......#b ......#b ......##",
    "lampiao": "......## .....#ww .....#ww .....#ww ......## .......# .......# .......# .......# .......# ......#a .....###",
    "cogumelo": ".....### ...##cwc ..#ccccc ..#cwccc ..###### .....#aa .....#ab .....###",
    "caixa": ".######### #wwccwwccw #wwccwwccw #ccwwccwwc #ccwwccwwc ########## #aaaaaaaa# #aaaaaaaaw #aaaaaaaa# #aaaaaaaaa #bbbbbbbbb .#########",
    "caixa-aberta": ".######### #wwccwwccw #ccwwccwwc ########## .###w##### .##www##ww ..##w##www .##www##ww ########## #aaaaaaaaa #aaaaaaaaa #aaaaaaaaa #bbbbbbbbb .#########",
}

CASTLE = """...........# ..........#c .........#cc ........#ccc .......#cccc .#.#.#..#aaa .#a#a#..#aaa .#aaa#..#aww .#aaa#..#aww .#aaa####aaa .#aaa#a#a#a#
.#awa#aaaaaa .#awa#aaaaaa .#aaabaaaaaa .#aaabaawaaa .#aaabaawaaa .#aaabaaaaa# .#awabaaaa## .#awabaaaa## .#aaabaaaa## .#aaabaaaa## .#bbbbbbbb## .###########"""
# the ten Torres on the horizon, and the climb of the week: a wall, b hill or cloud, c door or top, w window
SKYLINE = {
    "classica": ".aa.aa.a .aaaaaaa .aaaaaaa ..aaaaaa ..aaawaa ..aaawaa ..aaaaaa ..aaaaaa ..aaawaa ..aaawaa ..aaaaaa ..aaaaaa ..aaaacc ..aaaacc ..aaaacc .aaaaaaa",
    "tatica": ".......a .......a ......aa ......aa .....aaa ....aaaa ...aaaaa ....aaaa ....aawa ....aawa .a..aaaa .aa.aaaa .aaaaawa ..aaaawa ....aaaa ....aacc ....aacc ...aaacc",
    "colina": "....a.aa ....aaaa .....aaa .....awa .....awa .....aaa .....aaa ....aaaa ...bbbbb ..bbbbbb .bbbbbbb .bbbbbbb bbbbbbbb bbbbbbbb",
    "sino": ".......a ......aa .....aaa ....aaaa ...aaaaa ....a... ....a..c ....a.cc ....accc ....aaaa ....aaaa ....aawa ....aawa ....aaaa ....aaaa ....aacc ....aacc ...aaacc",
    "nevoa": ".....a.a .....aaa .....aaa .....awa .....aaa ..bbbaaa .bbbbbbb bbbbbbbb ...bbbbb .....aaa .....awa .....aaa bbbbaaaa bbbbbbbb ..bbbbbb ....aaaa",
    "formigueiro": ".......a ......aa ......aa .....aaa .....awa ....aaaa ....aaaa ...aawaa ...aaaaa ..aaaaaa ..aawaaa .aaaaaaa .aaaaacc aaaaaacc",
    "poente": ".....ccc ....cccc ....cccc ....cccc .....ccc ...aaaaa ....aaaa ....aawa ....aaaa ....aawa ....aaaa ....aaaa ....aacc ....aacc ...aaacc",
    "baile": ".......c .......a ......aa .....aaa ....aaaa ....aaaa .....aaa ......aa ....aaaa ....awaa ....awaa ....aaaa ....awaa ....awaa ....aaaa ....aacc ....aacc ...aaacc",
    "banquete": ".......c .....ccc ...ccccc ..cccccc .aaaaaaa ..aaaaaa ..awaawa ..awaawa ..aaaaaa ..aaaaaa ..awaacc ..awaacc ..aaaacc .aaaaaaa",
    "coroa": ".c..c..c .cc.cc.c .ccccccc .ccccccc ..aaaaaa ..aaawaa ..aaawaa ..aaaaaa ..aaaaaa ..aaawaa ..aaawaa ..aaaaaa ..aaaaaa ..aaaaaa ..aaaacc ..aaaacc ..aaaacc .aaaaaaa",
    "caderno": ".ccccccc .aaaaaaa .awwwwwa .aaaaaaa .awwwwaa .aaaaaaa .awwwwwa .aaaaaaa .awwwwaa .aaaaaaa .aaaaaaa ..aaaacc ..aaaacc ..aaaacc .aaaaaaa",
    "semana": "..a...a. .ccccccc .ccccccc .aaaaaaa .awaawaa .awaawaa .aaaaaaa .awaawaa .awaawaa .aaaaaaa .aaaaaaa",
}


# what stands at the bottom of the backdrop in each area: 1 to 3 = the colours --bd-1 to --bd-3, 0 the page. Each drawing repeats sideways
ROOMS = {
    "estudar": "33333333333333333333333333333333 33333333333333333333333333333333 33000000000000000000000000000033 33000000000000000000000000000033 33011000002202221110011100000033 33000002200000000002200033220033 33011110002202221110011100000033 33011002202202221112211133220033 33011112202202221112211133220033 33011112202202221112211133220033 33011112202202221112211133220033 33333333333333333333333333333333 33333333333333333333333333333333 33000000000000000000000000000033 33000000000000000000000000000033 33000222223300000000111102211033 33000000000000220000000000000033 33011222223300002222111102211033 33000222223300220000111102211033 33011222223300222222111102211033 33011222223300222222111102211033 33011222223300222222111102211033 33333333333333333333333333333333 33333333333333333333333333333333 33000000000000000000000000000033 33000000000000000000000000000033 33022000000000220000000000000033 33000000000000003333022000000033 33022002233322220000000003300033 33022000000000223333022000000033 33022002233322223333022003300033 33022002233322223333022003300033 33022002233322223333022003300033 22222222222222222222222222222222",
    "curso": "................................................................ ............33.33.33............................................ ............33.33.33............................................ ............33333333............................................ ............33333333............................................ ............33333333............................................ ............33300333............................................ ............333003331........................................... ........11113333333311111.........3............................. ......111111333333331111111.......3............................. ....1111111133333333111111111....333............................ ..11111111111111111111111111111..333......3...........3......... 1111111111111111111111111111111133333.....3...........3........1 1111111111111111111111111111111133333....333.........333.....111 11111111111111111111111111111111113111...333.........333...11111 222222111111111111111111111111112232221133333.......333331111111 222222222111111111111111111111222222222233333.......333331111122 2222222222211111111111111111222222222222223111111111113111112222 2222222222221111111111111112222222222222223211111111113111122222 2222222222222211111111111222222222222222222222111111111112222222 2222222222222222111111222222222222222222222222221111112222222222 2222222222222222222222222222222222222222222222222222222222222222 2222222222222222222222222222222222222222222222222222222222222222 2222222222222222222222222222222222222222222222222222222222222222",
    "praticar": "..333333333333333333........ ..333333333333333333........ ..331111111111111133........ ..331133333333331133........ ..331133333333331133........ ..331111111111111133........ ..333333333333333333........ ..333333333333333333........ ..330000000000000033........ ..330000000000000033........ ..330003030030300033........ ..330000000000000033........ ..330000300303000033........ ..330000000000000033........ ..330000000000000033........ ..330000003000000033........ ..330000000000000033........ ..330000000000000033........ ..333333333333333333........ ..333333333333333333........ ..222232222222222222........ ..222232222332233222........ ..222222222222222222........ ..222222222222222222........ ..333333333333333333........ ..333333333333333333........ ..333333333333333333........ ..333330000000033333........ ..333330022220033333........ ..333330000000033333........ ..333330000000033333........ ..333333333333333333........ ..333333333333333333........ ..333333333333333333........",
    "jogar": "................................................ ..........................3..................... .........................333.................... ..........................3..................... ...............3.3.3......3..................... ...............3.3.3....33333................... ...............33333....33333................... ................333......333.................... ................333......333.................... ................333......333.................... ...............33333....33333................... .............020202020202020202................. .............222222222222222222................. ....333333333333333333333333333333333333........ ....333333333333333333333333333333333333........ ....222222222222222222222222222222222222........ ........333......................333............ ........333......................333............ ........333......................333......22222. ........333......................333......22222. ........333......................333......2...2. ........333......................333......2...2. ........333......................333......2...2. ........333......................333......2...2.",
    "progresso": ".................................... .................................... .................................... .................................... ....33333333........................ ...3.333333.3....................... ...3.333333.3....................... ...3.333333.3....................... .....333333......................... .......33...........33333333........ .......33..........3.333333.3....... ......3333.........3.333333.3....... ..222222222222.....3.333333.3....... ..222222222222.......333333......... ..222000000222.........33........... ..222000000222.........33........... ..222222222222........3333.......... ..222222222222....222222222222...... ..222222222222....222222222222...... ..222222222222....222000000222...... ..222222222222....222000000222...... ..222222222222....222222222222...... ..222222222222....222222222222...... ..222222222222....222222222222...... ..222222222222....222222222222...... ..222222222222....222222222222...... ..222222222222....222222222222...... ..222222222222....222222222222......",
}


def scene(text):
    rows = [r + r[::-1] for r in text.split()]
    assert len({len(r) for r in rows}) == 1, text
    return {"size": [len(rows[0]), len(rows)], **{c: path_of(rows, c) for c in "#abcw"}}


def grid(text, size):
    rows = [r if len(r) == size else r + r[::-1] for r in text.split()]
    assert len(rows) == size and all(len(r) == size for r in rows), text
    return rows


def path_of(rows, chars):
    dots = {(x, y) for y, r in enumerate(rows) for x, c in enumerate(r) if c in chars}
    return "".join(f"M{x} {y}h{n}v1h-{n}z" for x, y, n in runs(dots))


def path_dots(dots):
    return "".join(f"M{x} {y}h{n}v1h-{n}z" for x, y, n in runs(set(dots)))


def disc_with(letter):
    """24x24 chip with a letter drawn twice as big."""
    inside = lambda x, y, r: (x - 11.5) ** 2 + (y - 11.5) ** 2 <= r * r
    every = [(x, y) for x in range(24) for y in range(24)]
    shape, wide = glyphs()[ord(letter)]
    left = 12 - (wide - 1)
    ink = {(left + 2 * x + i, 5 + 2 * (6 - y) + j) for x, y in shape for i in (0, 1) for j in (0, 1)}
    return [path_dots(p for p in every if inside(*p, 11.8)), path_dots(p for p in every if inside(*p, 10) and p not in ink), path_dots(ink)]


def write_sprites():
    trio = lambda g: [path_of(g, "#o="), path_of(g, "o"), path_of(g, "=")]
    creature = {k: grid(v + " " + FACE, 16) for k, v in HATS.items()} | {"n": grid(HORSE, 16)}
    sets = {
        "classico": {"size": 16, **{k: trio(grid(v, 16)) for k, v in PIECES.items()}},
        "silhueta": {"size": 16, **{k: [path_of(grid(v, 16), "#o="), path_of(grid(v, 16), "o="), ""] for k, v in PIECES.items()}},
        "fichas": {"size": 24, **{k: disc_with(v) for k, v in LETTERS.items()}},
        "criaturas": {"size": 16, **{k: trio(creature[k]) for k in PIECES}},
    }
    faces = {k: {c: path_of(grid(" ".join(r + r[::-1] for r in v.split()), 16), c) for c in "#abcw"} for k, v in FACES.items()}
    cards = {k: {c: path_of(grid(v, 16), c) for c in "#abcw"} for k, v in CARDS.items()}
    badge = {c: path_of(grid(BADGE, 16), c) for c in "#abcw"}
    magno = magno_layers()
    (ROOT / "js/world/sprites.js").write_text('"use strict";\n// Made by tools/pixel.py. Pieces by style: [outline, body, inner lines] in a grid of `size` dots. Magno is the teacher.\n'
                                        "window.MC = window.MC || {};\nwindow.MC.SPRITES = {\n" + "".join(f"  {k}: {json.dumps(v)},\n" for k, v in sets.items()) + "};\n"
                                        f"window.MC.MAGNO = {json.dumps(magno)};\n"
                                        f"window.MC.FACES = {json.dumps(faces)};\nwindow.MC.CARD_ART = {json.dumps(cards)};\nwindow.MC.BADGE = {json.dumps(badge)};\n"
                                        f"window.MC.SCENE = {json.dumps({k: scene(v) for k, v in {**SCENE, 'castelo': CASTLE}.items()})};\n"
                                        f"window.MC.SKYLINE = {json.dumps({k: scene(v) for k, v in SKYLINE.items()})};\n"
                                        f"window.MC.ROOMS = {json.dumps(ROOMS)};\n")
    page = ROOT / "index.html"
    symbols = "".join(f'    <symbol id="i-{k}" viewBox="0 0 12 12"><path d="{path_of(grid(v, 12), "#")}"/></symbol>\n' for k, v in ICONS.items())
    page.write_text(re.sub(r"(  <svg hidden>\n).*?(  </svg>)", lambda m: m[1] + symbols + m[2], page.read_text(), count=1, flags=re.S))


def write_banner():
    """Top of the README: the name over the first rank."""
    tone = lambda name: re.search(rf"--{name}: (#\w{{6}})", (ROOT / "css/tokens.css").read_text())[1]
    letters, dots, x = glyphs(), set(), 0
    for c in "MagnumChess":
        shape, wide = letters[ord(c)]
        dots |= {(x + a, 6 - b) for a, b in shape}
        x += wide
    name = "".join(f"M{a} {b}h{n}v1h-{n}z" for a, b, n in runs(dots))
    at = f"translate({(200 - 2 * (x - 1)) // 2} 10) scale(2)"
    out = [f'<path fill="{tone("bg")}" d="M0 0h200v64H0z"/>', f'<path fill="{tone("line")}" transform="translate(1 1) {at}" d="{name}"/>', f'<path fill="{tone("accent")}" transform="{at}" d="{name}"/>']
    for i, p in enumerate("rnbqkbnr"):
        g = grid(PIECES[p], 16)
        out.append(f'<path fill="{tone("sq-dark" if i % 2 == 0 else "sq-light")}" d="M{20 + 20 * i} 36h20v20h-20z"/>')
        out.append(f'<g transform="translate({22 + 20 * i} 38)"><path fill="{tone("pc-black")}" d="{path_of(g, "#o=")}"/><path fill="{tone("pc-white")}" d="{path_of(g, "o")}"/></g>')
    (ROOT / "docs/img").mkdir(parents=True, exist_ok=True)
    (ROOT / "docs/img/banner.svg").write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 64" shape-rendering="crispEdges" role="img" aria-label="MagnumChess">' + "".join(out) + "</svg>\n")


def write_docs():
    """Drawings of the README: the ten Torres, their bosses, a strip between sections and one tile for each heading."""
    css = (ROOT / "css/tokens.css").read_text()
    tone = lambda name: re.search(rf"--{name}: (#\w{{6}})", css)[1]
    letters, out = glyphs(), ROOT / "docs/img"
    path = lambda d, fill, at="": f'<path fill="{tone(fill)}"{at and f" transform={chr(34)}{at}{chr(34)}"} d="{d}"/>'
    save = lambda name, w, h, label, body, x=0: (out / name).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x} 0 {w} {h}" shape-rendering="crispEdges" ' + (f'role="img" aria-label="{label}">' if label else 'aria-hidden="true">') + "".join(body) + "</svg>\n")

    def word(text, middle, top, fill):
        dots, x = set(), 0
        for c in text:
            shape, wide = letters[ord(c)]
            dots |= {(x + a, 6 - b) for a, b in shape}
            x += wide
        return path(path_dots(dots), fill, f"translate({middle - (x - 1) // 2} {top})")

    rules = (ROOT / "js/study/coach/tower.js").read_text()
    towers = [(k, name, re.findall(r'who\("(\w+)", "([^"]+)"', rules[at:rules.index("\n    ] }", at)])[-1])
              for at, k, name in [(m.start(), m[1], re.sub(r"Torre (d[aeo] )?", "", m[2])) for m in re.finditer(r'^    (\w+): \{ name: "(Torre [^"]+)"', rules, re.M)]]
    assert len(towers) == 10
    night, ground = [path("M-12 0h384v70H-12z", "bg")], path("M-12 45h384v2H-12z", "line")
    stars = path(path_dots((x * 53 % 360, x * 17 % 24 + 2) for x in range(26)), "text-2")
    row = [*night, stars]
    for i, (k, name, _) in enumerate(towers):
        art = scene(SKYLINE[k])
        at = f"translate({36 * i + 2} {45 - 2 * art['size'][1]}) scale(2)"
        row += [path(art[c], fill, at) for c, fill in (("a", "tw-" + k), ("b", "tw-" + k), ("c", "mg-scarf"), ("w", "tw-lit")) if art[c]]
    # the names take two lines in turn, so that none touches the next
    save("torres.svg", 384, 70, "As dez torres: " + ", ".join(n for _, n, _ in towers), [*row, ground] + [word(n, 36 * i + 18, 50 if i % 2 == 0 else 60, "text") for i, (_, n, _) in enumerate(towers)], -12)

    row = night[:]
    for i, (_, _, (who, name)) in enumerate(towers):
        g = grid(" ".join(r + r[::-1] for r in FACES[who].split()), 16)
        at = f"translate({36 * i + 2} 8) scale(2)"
        row.append(path("M0 0h16v16H0z", "surface-2", at))
        row += [path(path_of(g, c), {"#": "mg-ink", "w": "pc-white"}.get(c, f"bt-{who}-{c}"), at) for c in "#abcw" if path_of(g, c)]
        row.append(word(name.split()[-1].split("-")[-1], 36 * i + 18, 46 if i % 2 == 0 else 57, "text"))
    save("chefes.svg", 384, 70, "Os dez chefes: " + ", ".join(w[1] for _, _, w in towers), row, -12)

    save("faixa.svg", 400, 8, "", [path("M0 0h400v8H0z", "sq-dark"), path("".join(f"M{x} {y}h4v4h-4z" for y in (0, 4) for x in range(y, 400, 8)), "sq-light")])
    (out / "icones").mkdir(exist_ok=True)
    for name, icon in {"estudar": "book", "praticar": "target", "jogar": "swords", "progresso": "chart", "torre": "tower", "campeonato": "trophy", "professor": "cap", "tabuleiro": "pawn", "dados": "lock", "computador": "bolt"}.items():
        save(f"icones/{name}.svg", 16, 16, "", [path("M1 0h14v1h1v14h-1v1h-14v-1h-1v-14h1z", "bg"), path(path_of(grid(ICONS[icon], 12), "#"), "accent", "translate(2 2)")])


def write_icons():
    from PIL import Image
    css = (ROOT / "css/tokens.css").read_text()
    tone = lambda name: re.search(rf"--{name}: (#\w{{6}})", css)[1]
    img = Image.new("RGB", (24, 24), tone("bg"))
    for y in range(24):
        for x in range(24):
            if min(x, 23 - x) + min(y, 23 - y) >= 1 and (x in (0, 23) or y in (0, 23)):
                img.putpixel((x, y), tuple(bytes.fromhex(tone("accent")[1:])))
    for y, r in enumerate(grid(PIECES["n"], 16)):
        for x, c in enumerate(r):
            if c in "o":
                img.putpixel((x + 4, y + 4), tuple(bytes.fromhex(tone("pc-white")[1:])))
            elif c in "#=":
                img.putpixel((x + 4, y + 4), tuple(bytes.fromhex(tone("sq-dark")[1:])))
    for size in (192, 512):
        big = Image.new("RGB", (size, size), tone("bg"))
        side = size // 24 * 24
        big.paste(img.resize((side, side), Image.NEAREST), ((size - side) // 2,) * 2)
        big.save(ROOT / f"assets/icons/icon-{size}.png", optimize=True)
    # Android cuts the icon in any shape: the horse alone, inside the circle that is never cut
    def horse(size, scale, colour, back):
        pic = Image.new("RGBA", (size, size), back)
        for y, r in enumerate(grid(PIECES["n"], 16)):
            for x, c in enumerate(r):
                if c in "o#=":
                    left = (size - 16 * scale) // 2
                    pic.paste(colour(c), (left + x * scale, left + y * scale, left + (x + 1) * scale, left + (y + 1) * scale))
        return pic
    two = lambda c: tone("pc-white" if c == "o" else "sq-dark")
    horse(512, 20, two, tone("bg")).convert("RGB").save(ROOT / "assets/icons/icon-maskable.png", optimize=True)
    drawn = ROOT / "android/res/drawable-nodpi"
    horse(432, 13, two, (0, 0, 0, 0)).save(drawn / "icon_front.png", optimize=True)
    horse(432, 13, lambda c: (255, 255, 255, 255 if c == "o" else 90), (0, 0, 0, 0)).save(drawn / "icon_mono.png", optimize=True)


if __name__ == "__main__":
    write_font(ROOT / "assets/fonts/magnum-pixel.ttf")
    write_font(ROOT / "assets/fonts/magnum-pixel-fina.ttf", "Magnum Pixel Fina", narrow())
    write_sprites()
    write_banner()
    write_docs()
    write_icons()
