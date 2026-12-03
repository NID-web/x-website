#!/usr/bin/env python3
"""Compose the faculty streams' pattern-field motifs (STAGE-0-NOTES §111).

Each stream has a SEED, a small shape taken from its faculty icon, composed
three ways on the craft fields' 24x24 cell unit, one per field the site tiles:

  pinwheel  PatternField1  the seed off-centre, turned four times: rotational
                           symmetry and no mirror, as the craft Field 1
  lattice   PatternField2  whole seeds where four units meet, one at the
                           centre, dotted diagonals; also the alumni bed
  mandala   PatternField3  the seed upright at the top, turned four times
  disciplines/<slug>  a discipline page's brand strips (§120): its own seed
            as a pinwheel, for every discipline, not only the fields' three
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

# Seeds for the disciplines (§116), drawn as the stream seeds are: a hint of
# the discipline at 7 cells, not an illustration of it.
DISCIPLINE_SEEDS = {
  "product-design": """
aaaaaaa
a.....a
aaaaaaa
.......
bbbbbbb
b.....b
bbbbbbb""",              # an exploded view: two parts, apart
  "furniture-and-interior-design": """
aaaaaaa
.a...a.
..a.a..
...b...
..a.a..
.a...a.
aaaaaaa""",              # a moodha stool
  "ceramic-glass-design": """
.....b.
....b.b
.....b.
aaa.b.b
a.a.b.b
aaa.b.b
.a..bbb""",              # a cup and a bottle
  "graphic-design": """
c.....c
...a...
..a.a..
.a...a.
.aaaaa.
.a...a.
c.....c""",              # a letter on its grid
  "animation-film-design": """
.......
.b...c.
bbb.ccc
.b...c.
.......
a......
aa.....""",              # a ball, bouncing
  "film-and-video-communication": """
a.a.a.a
.a.a.a.
bbbbbbb
b.....b
b.c.c.b
b.....b
bbbbbbb""",              # a clapperboard
  "textile-design": """
b.b.b.b
aaaaaaa
b.b.b.b
.ccc...
b.b.b.b
aaaaaaa
b.b.b.b""",              # warp, weft and the shuttle
  "apparel-design": """
.aa.aa.
aaaaaaa
a.aba.a
..aba..
..aba..
..aaa..
.......""",              # a kurta
  "lifestyle-accessory-design": """
..c.c..
...c...
..aaa..
.a...a.
a.b.b.a
a.....a
.aaaaa.""",              # a potli
  "interaction-design": """
..aaa..
.a...a.
a..b..a
a.bcb.a
a..b..a
.a...a.
..aaa..""",              # a tap, rippling
  "information-design": """
......c
.....a.
....a..
.c.a...
a.a....
.......
bbbbbbb""",              # a line through its data
  "digital-game-design": """
aaaaaaa
a.....a
a.aaa.a
a.a.c.a
a.a.aaa
a.a....
aaaaaaa""",              # a maze
  "design-for-retail-experience": """
aaaaaaa
abababa
.b.b.b.
.......
.c...c.
.c...c.
.ccccc.""",              # an awning over a counter
  "strategic-design-management": """
..bbb..
.b...b.
b..c..b
b.ccc.b
b..c..b
.b...b.
a.bbb..""",              # a target, and the way in
  "toy-game-design": """
...a...
..aaa..
.bbbbb.
bbcccbb
.bbbbb.
..bbb..
...a...""",              # a lattoo, spinning
  "transportation-automobile-design": """
..aaa..
.a...a.
aaaaaaa
a.....a
aaaaaaa
.b...b.
bcb.bcb""",              # a car, its two wheels
  "universal-design": """
......a
.....aa
....a.a
...a..a
..a...a
.a..c.a
bbbbbbb""",              # a ramp: the way up for everyone
  "exhibition-design": """
aaa.aaa
a.a.a.a
aaa.aaa
.......
..bbb..
..bcb..
.bbbbb.""",              # frames on a wall, an object on its plinth
  "photography-design": """
.aa....
bbbbbbb
b..c..b
b.c.c.b
b..c..b
bbbbbbb
.......""",              # a camera and its lens
  "new-media-design": """
a......
aa.....
aba....
abba...
abbba..
aacc...
...a...""",              # a pointer
}

# Which disciplines a stream's three pattern fields draw (pinwheel, lattice,
# mandala), in that order. From the CMS's faculty records; Design for Digital
# Futures takes IT Integrated Design's. Spatial Experience Design has none yet
# (NID has not said which programmes it holds), so its fields keep its own seed.
# TODO(review): content — confirm each stream's disciplines with NID.
STREAM_DISCIPLINES = {
  "industrial-design": ["product-design", "furniture-and-interior-design", "ceramic-glass-design"],
  "communication-design": ["graphic-design", "animation-film-design", "film-and-video-communication"],
  "textile-apparel-lifestyle-design": ["textile-design", "apparel-design", "lifestyle-accessory-design"],
  "design-for-digital-futures": ["interaction-design", "information-design", "digital-game-design"],
  "spatial-experience-design": [],
  "interdisciplinary-design-studies": ["design-for-retail-experience", "strategic-design-management", "design-for-retail-experience"],
}

def seed(slug):
    """The seed as cells, thinned so no two filled cells share an edge (§115):
    a dotted version of the drawing, the way the craft fields draw. A
    checkerboard does that without breaking a square seed's symmetry, because
    an odd-sided seed's mirror and quarter-turns keep each cell's parity. Of
    the two parities, the one that keeps more of the drawing wins."""
    rows = [list(r) for r in {**SEEDS, **DISCIPLINE_SEEDS}[slug].strip("\n").split("\n")]
    cells = [(x, y, ch) for y, r in enumerate(rows) for x, ch in enumerate(r) if ch != "."]
    keep = max((0, 1), key=lambda p: sum((x + y) % 2 == p for x, y, _ in cells))
    return [(x, y, ch) for x, y, ch in cells if (x + y) % 2 == keep], len(rows[0]), len(rows)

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

def sparse(g):
    """Take out cells until no two filled cells share an edge (§115). Cells go
    a whole quarter-turn orbit at a time, so a composition with four-way
    symmetry keeps it; the most-crowded orbit goes first."""
    n = len(g)
    def filled(x, y): return 0 <= x < n and 0 <= y < n and g[y][x] != "."
    def touching(x, y): return sum(filled(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
    def orbit(x, y):
        out, X, Y = set(), x, y
        for _ in range(4):
            out.add((X, Y)); X, Y = n - 1 - Y, X
        return out
    while True:
        worst = max(((touching(x, y), x, y) for y in range(n) for x in range(n) if g[y][x] != "."), default=(0, 0, 0))
        if worst[0] == 0:
            return g
        for X, Y in orbit(worst[1], worst[2]):
            g[Y][X] = "."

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
    unit = sparse(lattice(slug))
    g = [["."] * n for _ in range(n)]
    c = (n - 1) / 2
    clear = 0.4 * n + 1.5
    for y in range(n):
        for x in range(n):
            ch = unit[y % N][x % N]
            if ch != "." and ((x - c) ** 2 + (y - c) ** 2) ** 0.5 >= clear:
                g[y][x] = ch
    return g

def field_seed(slug, i):
    """The seed a stream's i-th pattern field draws: a discipline's, or the
    stream's own where it has none."""
    ds = STREAM_DISCIPLINES.get(slug) or []
    return ds[i] if i < len(ds) else slug

COMPOSE = {
    # the pattern fields: one discipline each
    "pinwheel": lambda slug: sparse(pinwheel(field_seed(slug, 0))),
    "lattice": lambda slug: sparse(lattice(field_seed(slug, 1))),
    "mandala": lambda slug: sparse(mandala(field_seed(slug, 2))),
    # the stream itself: the brand strips, the alumni square and its portrait bed
    "strip": lambda slug: sparse(pinwheel(slug)),
    "alumni": lambda slug: sparse(lattice(slug)),
    "corners": lambda slug: sparse(corners(slug)),
}

if __name__ == "__main__":
    import os
    out = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "design", "assets", "faculty-icons", "motifs")
    os.makedirs(out, exist_ok=True)
    for s in SEEDS:
        for name, f in COMPOSE.items():
            with open(os.path.join(out, f"{s}.{name}.txt"), "w", encoding="utf-8") as fh:
                fh.write("\n".join("".join(r) for r in f(s)) + "\n")
    # A discipline page's own motif (§120): its seed as the strip's pinwheel.
    out_d = os.path.join(out, "disciplines")
    os.makedirs(out_d, exist_ok=True)
    for s in DISCIPLINE_SEEDS:
        with open(os.path.join(out_d, f"{s}.txt"), "w", encoding="utf-8") as fh:
            fh.write("\n".join("".join(r) for r in sparse(pinwheel(s))) + "\n")
    print(f"wrote {len(SEEDS) * len(COMPOSE)} motifs and {len(DISCIPLINE_SEEDS)} discipline motifs to {out}")
