#!/usr/bin/env python3
"""Compose the faculty streams' pattern-field motifs (STAGE-0-NOTES §111).

Each stream has a SEED, a small shape taken from its faculty icon, composed
three ways on the craft fields' 24x24 cell unit, one per field the site tiles:

  pinwheel  PatternField1  the seed off-centre, turned four times: rotational
                           symmetry and no mirror, as the craft Field 1
  lattice   PatternField2  whole seeds where four units meet, one at the
                           centre, dotted diagonals; also the alumni bed
  mandala   PatternField3  the seed upright at the top, turned four times
  corners   the portrait beds (PatternScatterAlumni/Pride): the lattice 2x2
            on a 48-cell bed, clear of the photo, so it continues the alumni
            field beside it

Letters a/b/c are the decorative accents (secondary, tertiary, quaternary),
which is all the craft fields use; accent/primary is kept for meaning.

Output: design/assets/faculty-icons/motifs/<slug>.<kind>.txt, the source of
record `npm run generate:faculty-icons` reads. Edit a seed here and rerun this,
or hand-edit a grid there (and do not rerun this, which would overwrite it).

Run with: python3 scripts/compose-faculty-motifs.py
"""
N = 24

SEEDS = {
  # the lota: rim, neck, round body with a band
  "industrial-design": """
.aaaaa.
..b.b..
..b.b..
.b...b.
b.c.c.b
b.....b
.b...b.
..bbb..""",
  # a lens aperture: the round lens and four blades curling to the centre
  # (it was a lens in a dotted square, which read as Spatial's stepwell, §111)
  "communication-design": """
....aa....
..aa.baa..
.a...b..a.
.a..b...a.
abb.cc.b.a
a..bcc.bba
.a...b..a.
.a..b...a.
..aab.aa..
....aa....""",
  # a bandhani dot cluster
  "textile-apparel-lifestyle-design": """
...a...
..a.a..
.a.b.a.
a.bcb.a
.a.b.a.
..a.a..
...a...""",
  # a kolam loop round a dot
  "design-for-digital-futures": """
..a.a..
.a.b.a.
a.b.b.a
.b.c.b.
a.b.b.a
.a.b.a.
..a.a..""",
  # a stepwell's terraces
  "spatial-experience-design": """
a.a.a.a
.......
a.bbb.a
..b.b..
a.bcb.a
.......
a.a.a.a""",
  # two interlocking diamonds
  "interdisciplinary-design-studies": """
..a.b..
.a.c.b.
a.c.c.b
.a.c.b.
..a.b..""",
}

def seed(slug):
    """The seed as cells, widened to even sides by doubling its middle column
    and row, so a symmetric seed stays symmetric about the unit's centre line
    (which falls between cells 11 and 12, as the craft fields' does)."""
    rows = [list(r) for r in SEEDS[slug].strip("\n").split("\n")]
    if len(rows[0]) % 2:
        m = len(rows[0]) // 2
        rows = [r[:m + 1] + r[m:] for r in rows]
    if len(rows) % 2:
        m = len(rows) // 2
        rows = rows[:m + 1] + rows[m:]
    return [(x, y, ch) for y, r in enumerate(rows) for x, ch in enumerate(r) if ch != "."], len(rows[0]), len(rows)

def blank(): return [["."] * N for _ in range(N)]
def put(g, x, y, c):
    if 0 <= x < N and 0 <= y < N: g[y][x] = c
def stamp(g, cells, ox, oy, wrap=False):
    for x, y, c in cells:
        X, Y = x + ox, y + oy
        if wrap: X, Y = X % N, Y % N
        put(g, X, Y, c)
def rot(x, y): return N - 1 - y, x          # 90 degrees about the unit centre
def rotate_all(g):
    out = blank()
    for y in range(N):
        for x in range(N):
            if g[y][x] != ".":
                X, Y = x, y
                for _ in range(4):
                    out[Y][X] = g[y][x]
                    X, Y = rot(X, Y)
    return out
def mirror_all(g):
    out = [row[:] for row in g]
    for y in range(N):
        for x in range(N):
            c = g[y][x]
            if c != ".":
                for X, Y in ((x, y), (N-1-x, y), (x, N-1-y), (N-1-x, N-1-y), (y, x), (N-1-y, x), (y, N-1-x), (N-1-y, N-1-x)):
                    out[Y][X] = c
    return out

def pinwheel(slug):
    """Field 1's role: the seed set off-centre in one quadrant and turned four
    times about the unit's centre. Rotational symmetry and no mirror, as the
    craft Field 1 has."""
    cells, w, h = seed(slug)
    g = blank()
    stamp(g, cells, 1, 2)
    put(g, 10, 9, "c"); put(g, 9, 10, "a")
    return rotate_all(g)

def lattice(slug):
    """Field 2's role: whole seeds where four units meet (a quarter in each
    corner, joined when the field tiles) and one at the centre, linked by
    dotted diagonals."""
    cells, w, h = seed(slug)
    g = blank()
    stamp(g, cells, -w // 2, -h // 2, wrap=True)
    stamp(g, cells, N // 2 - w // 2, N // 2 - h // 2)
    for t in (6, 8):
        for X, Y in ((t, t), (N - 1 - t, t), (t, N - 1 - t), (N - 1 - t, N - 1 - t)):
            put(g, X, Y, "c")
    return g

def mandala(slug):
    """Field 3's role: the seed at the top centre, upright, turned four times so
    it faces out on every side, round a small dotted heart."""
    cells, w, h = seed(slug)
    g = blank()
    stamp(g, cells, N // 2 - w // 2, 1)
    put(g, 11, 11, "b"); put(g, 11, 9, "a")
    return rotate_all(g)

def corners(slug):
    """The portrait beds (Notable Alumni, Pride of NID): the lattice, tiled 2x2
    on the beds' 48-cell grid, with every cell the portrait covers taken out.

    The bed sits right beside the tile's alumni field, which is the same
    lattice 2x2 at the same size (PatternFieldAlumni). Drawing the same tiling
    means the field runs on round the photograph without a seam (§114). The
    portrait is a circle 4/5 of the bed wide; cells inside its radius plus a
    margin are left out rather than drawn underneath it."""
    n = 2 * N
    unit = lattice(slug)
    g = [["."] * n for _ in range(n)]
    c = (n - 1) / 2
    clear = 0.4 * n + 1.5
    for y in range(n):
        for x in range(n):
            ch = unit[y % N][x % N]
            if ch != "." and ((x - c) ** 2 + (y - c) ** 2) ** 0.5 >= clear:
                g[y][x] = ch
    return g

COMPOSE = {"pinwheel": pinwheel, "lattice": lattice, "mandala": mandala, "corners": corners}

if __name__ == "__main__":
    import os
    out = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "design", "assets", "faculty-icons", "motifs")
    os.makedirs(out, exist_ok=True)
    for s in SEEDS:
        for name, f in COMPOSE.items():
            with open(os.path.join(out, f"{s}.{name}.txt"), "w", encoding="utf-8") as fh:
                fh.write("\n".join("".join(r) for r in f(s)) + "\n")
    print(f"wrote {len(SEEDS) * len(COMPOSE)} motifs to {out}")
