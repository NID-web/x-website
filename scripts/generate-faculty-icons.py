#!/usr/bin/env python3
"""Emit the faculty icons, and the CSS that picks one per theme.

Source of record : design/assets/faculty-icons/<slug>.txt   32x32 pixel grids
                   design/assets/faculty-icons/faculties.json  stream -> theme
                   design/assets/faculty-icons/motifs/<slug>.<kind>.txt
                                                      24x24 pattern-field motifs
                                                      (scripts/compose-faculty-
                                                      motifs.py, §111)
Output           : src/components/faculty/icons.tsx   one component per icon,
                                                      plus FacultyMotifDefs, the
                                                      <symbol> sprite the
                                                      pattern fields <use>
                   src/styles/faculty-fields.css      which layer of a pattern
                                                      field each theme shows
                   src/lib/faculties.json            the stream list, for TS
                   src/components/faculty/discipline-motifs.tsx
                                                      each discipline page's own
                                                      strip motif (§120), from
                                                      motifs/disciplines/<slug>.txt

Each grid letter is a layer-2 accent token, as the theme motifs are (scripts/
generate-motifs.py): P primary, S secondary, T tertiary, Q quaternary,
F pentenary, "." empty. Only accent/primary clears 3:1, so P carries each
icon's silhouette and the others only fill it (CLAUDE.md, Colour).

The grids were drawn in the Figma file (Foundations - Colour, components
`Faculty Icon/<stream>` beside the theme motifs). Change a grid here and
regenerate rather than editing the output.

Run with: npm run generate:faculty-icons
"""

import json
import os
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "design", "assets", "faculty-icons")
OUT_TSX = os.path.join(ROOT, "src", "components", "faculty", "icons.tsx")
OUT_CSS = os.path.join(ROOT, "src", "styles", "faculty-fields.css")
OUT_JSON = os.path.join(ROOT, "src", "lib", "faculties.json")
OUT_DISCIPLINES = os.path.join(ROOT, "src", "components", "faculty", "discipline-motifs.tsx")
N = 32
TOKEN = {"P": "primary", "S": "secondary", "T": "tertiary", "Q": "quaternary", "F": "pentenary"}
# Cells per side of each composition: the fields' 24-cell unit (the three
# fields draw disciplines; the strip and the alumni square the stream, §116),
# and the portrait beds' 48-cell square (§113).
MOTIF_SIZE = {"pinwheel": 24, "lattice": 24, "mandala": 24, "strip": 24, "alumni": 24, "corners": 48}
KINDS = list(MOTIF_SIZE)
# A motif's letters are the decorative accents, painted through three custom
# properties. Its four shimmer frames are one <use> each of the same shape with
# the properties turned round (the craft fields' frames move a few cells; these
# recolour every cell). The geometry is in the page once, not once per frame.
MOTIF_FRAMES = [
    {"a": "secondary", "b": "tertiary", "c": "quaternary"},
    {"a": "tertiary", "b": "quaternary", "c": "secondary"},
    {"a": "quaternary", "b": "secondary", "c": "tertiary"},
    {"a": "secondary", "b": "quaternary", "c": "tertiary"},
]


def load():
    faculties = json.load(open(os.path.join(SRC, "faculties.json"), encoding="utf-8"))
    themes = [f["theme"] for f in faculties]
    if len(set(themes)) != len(themes):
        sys.exit("faculties.json: two streams share a theme")
    for f in faculties:
        rows = open(os.path.join(SRC, f"{f['slug']}.txt"), encoding="utf-8").read().split()
        if len(rows) != N or any(len(r) != N for r in rows):
            sys.exit(f"{f['slug']}.txt: not a {N}x{N} grid")
        bad = {c for r in rows for c in r} - set(TOKEN) - {"."}
        if bad:
            sys.exit(f"{f['slug']}.txt: unknown letters {sorted(bad)}")
        f["grid"] = rows
        f["motifs"] = {}
        for kind in KINDS:
            path = os.path.join(SRC, "motifs", f"{f['slug']}.{kind}.txt")
            m = open(path, encoding="utf-8").read().split()
            size = MOTIF_SIZE[kind]
            if len(m) != size or any(len(r) != size for r in m):
                sys.exit(f"{path}: not a {size}x{size} grid")
            if {c for r in m for c in r} - set("abc."):
                sys.exit(f"{path}: only a, b, c and . are allowed")
            f["motifs"][kind] = m
    return faculties


def paths(grid, indent, token=None, fill=None):
    """One <path> per colour, one horizontal run per subpath."""
    token = token or TOKEN
    fill = fill or (lambda c: f"var(--nid-accent-{token[c]})")
    n = len(grid)
    by = {}
    for y, row in enumerate(grid):
        x = 0
        while x < n:
            c = row[x]
            if c == ".":
                x += 1
                continue
            x0 = x
            while x < n and row[x] == c:
                x += 1
            by.setdefault(c, []).append(f"M{x0} {y}h{x - x0}v1h-{x - x0}z")
    return "\n".join(
        f'{indent}<path fill="{fill(c)}" d="{"".join(d)}" />'
        for c, d in sorted(by.items(), key=lambda kv: "PSTQFabc".index(kv[0]))
    )


def load_disciplines():
    folder = os.path.join(SRC, "motifs", "disciplines")
    out = {}
    for name in sorted(os.listdir(folder)):
        if not name.endswith(".txt"):
            continue
        path = os.path.join(folder, name)
        m = open(path, encoding="utf-8").read().split()
        if len(m) != 24 or any(len(r) != 24 for r in m):
            sys.exit(f"{path}: not a 24x24 grid")
        if {c for r in m for c in r} - set("abc."):
            sys.exit(f"{path}: only a, b, c and . are allowed")
        out[name[:-4]] = m
    return out


def write_disciplines():
    motif_fill = lambda c: f"var(--nid-motif-{c})"
    entries = "\n".join(
        f'''  "{slug}": (
    <>
{paths(grid, "      ", fill=motif_fill)}
    </>
  ),'''
        for slug, grid in load_disciplines().items()
    )
    tsx = f'''// GENERATED by scripts/generate-faculty-icons.py - do not edit by hand.
// Source: design/assets/faculty-icons/motifs/disciplines/. Regenerate with
// `npm run generate:faculty-icons`.
import type {{ ReactNode }} from "react";

/** Each discipline's own motif, a 24-cell pinwheel of its seed (STAGE-0-NOTES
 *  §120), keyed by its route segment (the CMS slug without -bdes / -mdes). */
const MOTIFS: Record<string, ReactNode> = {{
{entries}
}};

export const hasDisciplineMotif = (slug: string) => slug in MOTIFS;

/** The page's discipline motif as `#nid-motif-discipline`, for the brand strips
 *  to tile in place of the stream's (BrandStrip's `motif`). Rendered once, by
 *  the discipline page: only that page needs it, so it is not in the locale
 *  layout's sprite. Its fills are the stream motifs' custom properties, so the
 *  current theme colours it. */
export function DisciplineMotifDefs({{ slug }}: {{ slug: string }}) {{
  const motif = MOTIFS[slug];
  if (!motif) return null;
  return (
    <svg aria-hidden="true" width="0" height="0" focusable="false" style={{{{ position: "absolute" }}}}>
      <defs>
        <symbol id="nid-motif-discipline" viewBox="0 0 24 24">
          {{motif}}
        </symbol>
      </defs>
    </svg>
  );
}}
'''
    open(OUT_DISCIPLINES, "w", encoding="utf-8").write(tsx)


# Each motif cell belongs to a RING, by distance from the unit's centre
# (STAGE-0-NOTES §121): the rings turn on hover, each a beat after the one
# inside it and the middle one the other way, and spin into place in the home
# weave. A ring may only turn by an amount that lands it exactly as it began,
# so the generator records what the ring allows: `q` if it has four-fold
# symmetry (any whole number of quarter turns: the pinwheels and mandalas);
# otherwise `full` for the centre (a small seed spinning on the spot) and
# `none` for the rest (the lattice's corner quarters, which join the next
# unit's into whole seeds). Class: nid-mr{ring} nid-turn-{allows};
# globals.css picks the angles.
RING_EDGES = (5.0, 8.5)  # in cells of a 24-cell unit


def ring_of(x, y, n):
    c = (n - 1) / 2
    d = ((x - c) ** 2 + (y - c) ** 2) ** 0.5 * 24 / n
    return sum(d >= e for e in RING_EDGES)


def ring_turns(grid):
    n = len(grid)
    rings = {}
    for y, row in enumerate(grid):
        for x, c in enumerate(row):
            if c != ".":
                rings.setdefault(ring_of(x, y, n), set()).add((x, y, c))
    turns = {}
    for r, cells in rings.items():
        if {(n - 1 - y, x, c) for x, y, c in cells} == cells:
            turns[r] = "q"
        else:
            turns[r] = "full" if r == 0 else "none"
    return turns


def motif_paths(grid, indent):
    """paths() for a motif: one <path> per ring and colour."""
    n = len(grid)
    turns = ring_turns(grid)
    by = {}
    for y, row in enumerate(grid):
        for x, c in enumerate(row):
            if c != ".":
                by.setdefault((ring_of(x, y, n), c), []).append(f"M{x} {y}h1v1h-1z")
    return "\n".join(
        f'{indent}<path className="nid-mr{r} nid-turn-{turns[r]}" fill="var(--nid-motif-{c})" d="{"".join(d)}" />'
        for (r, c), d in sorted(by.items())
    )


def pascal(slug):
    return "".join(p.capitalize() for p in slug.split("-"))


def main():
    faculties = load()
    os.makedirs(os.path.dirname(OUT_TSX), exist_ok=True)

    components = []
    for f in faculties:
        components.append(f'''
export function {pascal(f["slug"])}Icon({{ className }}: FacultyIconProps) {{
  return (
    <svg viewBox="0 0 32 32" className={{className}} focusable="false">
{paths(f["grid"], "      ")}
    </svg>
  );
}}''')
    # One <symbol> per kind. Each holds every stream's motif in its own
    # .nid-field-<theme> group; faculty-fields.css shows one, from the nearest
    # [data-theme] of the <use> (custom properties inherit into a <use>'s
    # shadow tree, and the document's rules match the clones).
    symbols = "\n".join(
        f'''        <symbol id="nid-motif-{kind}" viewBox="0 0 {MOTIF_SIZE[kind]} {MOTIF_SIZE[kind]}">
'''
        + "\n".join(
            f'''          <g className="nid-field-{f["theme"]}">
{motif_paths(f["motifs"][kind], "            ")}
          </g>'''
            for f in faculties
        )
        + "\n        </symbol>"
        for kind in KINDS
    )
    tsx = f'''// GENERATED by scripts/generate-faculty-icons.py - do not edit by hand.
// Source: design/assets/faculty-icons/. Regenerate with `npm run generate:faculty-icons`.
import type {{ ComponentType }} from "react";

export interface FacultyIconProps {{
  className?: string;
}}
{"".join(components)}

/** Every stream's icon, keyed by its slug (src/lib/faculties.json). */
export const FACULTY_ICONS: Record<string, ComponentType<FacultyIconProps>> = {{
{chr(10).join(f'  "{f["slug"]}": {pascal(f["slug"])}Icon,' for f in faculties)}
}};

/**
 * The streams' pattern-field motifs as <symbol>s, rendered once per page by the
 * locale layout (STAGE-0-NOTES §111). A field tiles them with <use>, so the
 * paths are in the document once rather than once per unit. A <use> renders in
 * its own context, so the accents and the stream resolve from wherever the field
 * sits, including inside a card scoped to another theme.
 */
export function FacultyMotifDefs() {{
  return (
    <svg aria-hidden="true" width="0" height="0" focusable="false" style={{{{ position: "absolute" }}}}>
      <defs>
{symbols}
      </defs>
    </svg>
  );
}}
'''
    open(OUT_TSX, "w", encoding="utf-8").write(tsx)

    themes = [f["theme"] for f in faculties]
    reset = "\n".join(f"  --nid-field-{t}: none;" for t in themes)
    per_theme = "\n\n".join(
        f'[data-theme="{t}"] {{\n  --nid-field-craft: none;\n  --nid-field-motif: inline;\n  --nid-field-{t}: inline;\n}}' for t in themes
    )
    frames_css = "\n\n".join(
        f".nid-motif-f{i} {{\n" + "\n".join(f"  --nid-motif-{k}: var(--nid-accent-{v});" for k, v in m.items()) + "\n}"
        for i, m in enumerate(MOTIF_FRAMES)
    )
    layers = "\n".join(f".nid-field-{t} {{\n  display: var(--nid-field-{t}, none);\n}}" for t in themes)
    css = f'''/* GENERATED by scripts/generate-faculty-icons.py - do not edit by hand.
   Source: design/assets/faculty-icons/faculties.json.

   A pattern field (src/components/home/patterns.tsx) carries two layers: the
   craft composition, and the streams' motifs (STAGE-0-NOTES §111). The nearest
   [data-theme] decides which is painted, and, inside the motif layer's
   <symbol>s, which stream's motif. A theme with no stream (hidden from the
   picker, or Yoga under Dark contrast) keeps the craft field.

   Custom properties, not descendant selectors: a card scoped to its own theme
   inside the page must override the page, and a property set on the nearer
   [data-theme] simply wins, where `[data-theme=a] .x` would match both. */

[data-theme] {{
  --nid-field-craft: inline;
  --nid-field-motif: none;
{reset}
}}

{per_theme}

.nid-field-craft {{
  display: var(--nid-field-craft, inline);
}}

.nid-field-motif {{
  display: var(--nid-field-motif, none);
}}

{layers}

/* The motif's three accents, and how each shimmer frame turns them round. A
   static field's single <use> carries .nid-motif-f0. */
{frames_css}
'''
    open(OUT_CSS, "w", encoding="utf-8").write(css)
    shutil.copyfile(os.path.join(SRC, "faculties.json"), OUT_JSON)
    write_disciplines()
    for f in faculties:
        print(f"  {f['slug']:34} {f['theme']}")


if __name__ == "__main__":
    main()
