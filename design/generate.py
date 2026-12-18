#!/usr/bin/env python3
"""Generate NID design-token artefacts from the values extracted out of Figma."""
import json, os, collections, re
from pathlib import Path

ROOT = str(Path(__file__).resolve().parent)
OUT  = os.path.join(ROOT, "tokens")
os.makedirs(OUT, exist_ok=True)

THEMES = ["Peacock","Lotus","Indigo","Henna","Yoga","Tanjore","Khadi","Terracotta","Ikkat","Tiger"]
THEME_MODE_IDS = ["3131:3","3131:0","3131:1","3131:2","3131:4","3131:5","3158:0","3161:0","3175:0","3175:1"]
RAMPS = ["primary","secondary","tertiary","quaternary","pentenary"]
STEPS = ["050","100","150","200","250","300","350","400","450","500","550","600","650"]

# ---------------------------------------------------------------- primitives
primitives = collections.OrderedDict()   # name -> {theme: hex}
for line in open(os.path.join(ROOT, "_raw_primitives.txt")):
    line = line.strip()
    if not line: continue
    parts = line.split("|")
    name, vals = parts[0], parts[1:]
    assert len(vals) == 10, (name, len(vals))
    primitives[name] = collections.OrderedDict(zip(THEMES, vals))

assert len(primitives) == 65, len(primitives)
FIGMA_PRIMITIVES = len(primitives)

# ---- the neutral ramp: front-end, not in the Figma extract (design/SYSTEM.md
# §1.1). The site uses black and white (text over photographs, the scrim under
# it, shadows), so they get a full ramp like every other colour it uses, with
# white and black as its two ends. Theme- and appearance-independent: a
# photograph does not change with either. The eleven greys between are evenly
# spaced in CIELAB lightness (L* 100 to 0 in steps of 100/12). Not OKLab: its
# cube root has no linear toe, so its even steps crowd the dark end (600 came
# out at 2/255, indistinguishable from black).
def _lab_grey(Lstar):
    Y = ((Lstar + 16) / 116) ** 3 if Lstar > 8 else Lstar / 903.2963
    enc = 12.92 * Y if Y <= 0.0031308 else 1.055 * Y ** (1 / 2.4) - 0.055
    v = round(max(0.0, min(1.0, enc)) * 255)
    return "#%02X%02X%02X" % (v, v, v)

NEUTRAL = collections.OrderedDict(
    (step, _lab_grey(100 * (1 - i / (len(STEPS) - 1)))) for i, step in enumerate(STEPS))
assert NEUTRAL["050"] == "#FFFFFF" and NEUTRAL["650"] == "#000000", NEUTRAL
for step, hexv in NEUTRAL.items():
    primitives["neutral/%s" % step] = collections.OrderedDict((t, hexv) for t in THEMES)

# ------------------------------------------------------------------ semantic
sem_order, sem_raw = [], {}
for line in open(os.path.join(ROOT, "_raw_semantic.txt")):
    line = line.strip()
    if not line: continue
    name, light, dark = line.split("|")
    sem_order.append(name)
    sem_raw[name] = {"light": light, "dark": dark}

# ---- front-end semantic tokens: not in the Figma extract, so they live here
# rather than in _raw_semantic.txt, where a fresh extract would silently drop
# them (the same trap STAGE-0-NOTES §1 folds the four CSS corrections against).
#
# text/quote — pull-quote text (STAGE-0-NOTES §61). The board draws it in
# accent/pentenary, a decorative accent that measures 2.59-2.96:1 on
# surface/page in every light theme. Light takes pentenary/400: the first step
# of the same ramp to clear 4.5:1 in all ten themes (Indigo is the tightest,
# 4.51), and the "one step darker to 400" NID-CONTEXT §3.3 already prescribes
# for informational use. 4.5 rather than the large-text 3: Display/Quote drops
# to 22px at 2 columns and 20px at 1. Dark aliases accent/pentenary, which
# already clears 7.9:1, so dark output is unchanged by construction.
#
# text/on-photo, icon/on-photo, photo/scrim — type over a photograph and the
# scrim under it (PhotoScrim, STAGE-0-NOTES §150). The neutral ramp's two ends,
# the same in every theme and appearance, because the photograph they sit on
# changes with neither (design/SYSTEM.md §1.3).
FIGMA_SEMANTIC = len(sem_order)
FRONT_END_SEMANTIC = [
    # (name, light, dark, insert after)
    ("text/quote", "pentenary/400", "@accent/pentenary", "text/on-accent"),
    ("text/on-photo", "neutral/050", "neutral/050", "text/quote"),
    ("icon/on-photo", "neutral/050", "neutral/050", "icon/on-accent"),
    ("photo/scrim", "neutral/650", "neutral/650", "accent/pentenary"),
]
for name, light, dark, after in FRONT_END_SEMANTIC:
    assert name not in sem_raw, "%s is now in the Figma extract — drop it from FRONT_END_SEMANTIC" % name
    sem_order.insert(sem_order.index(after) + 1, name)
    sem_raw[name] = {"light": light, "dark": dark}

def resolve(name, appearance, seen=None):
    """Resolve a semantic token to a primitive name, following @aliases."""
    seen = seen or set()
    if name in seen: raise RuntimeError("alias cycle at " + name)
    seen.add(name)
    target = sem_raw[name][appearance]
    if target.startswith("@"):
        return resolve(target[1:], appearance, seen)
    return target

resolved = collections.OrderedDict()      # token -> {light: primitive, dark: primitive}
for t in sem_order:
    resolved[t] = {a: resolve(t, a) for a in ("light", "dark")}

# ----------------------------------------------------------------- typography
# size / line-height per breakpoint mode: [4col, 3col, 2col, 1col]
TYPE = collections.OrderedDict([
 ("Display/Serif Card",   {"font":"secondary","weight":"Subhead Regular","tracking":"-1%",  "case":"none", "size":[28,26,24,22], "lh":[29.5,28,26,24]}),
 ("Display/Serif",        {"font":"secondary","weight":"Display Demi",   "tracking":"-1%",  "case":"none", "size":[28,26,24,22], "lh":[26,26,24,23]}),
 ("Display/Quote",        {"font":"secondary","weight":"Subhead Italic", "tracking":"-2%",  "case":"none", "size":[25,24,22,20], "lh":[32,31,29,27]}),
 ("Heading/1",            {"font":"primary",  "weight":"Heavy",          "tracking":"-3%",  "case":"none", "size":[60,52,40,32], "lh":[60,54,44,36]}),
 ("Heading/2",            {"font":"primary",  "weight":"Heavy",          "tracking":"0",    "case":"none", "size":[32,30,26,24], "lh":[36,34,30,28]}),
 ("Heading/3",            {"font":"primary",  "weight":"Heavy",          "tracking":"0",    "case":"none", "size":[27,26,24,22], "lh":[35,34,32,30]}),
 ("Heading/4",            {"font":"primary",  "weight":"Heavy",          "tracking":"0",    "case":"none", "size":[24,23,21,20], "lh":[30,29,27,26]}),
 ("Heading/5",            {"font":"primary",  "weight":"Heavy",          "tracking":"0",    "case":"none", "size":[20,20,19,18], "lh":[24,24,24,24]}),
 ("Heading/6",            {"font":"primary",  "weight":"Heavy",          "tracking":"1%",   "case":"none", "size":[16,16,16,16], "lh":[20,20,20,20]}),
 ("Label/Overline",       {"font":"primary",  "weight":"Heavy",          "tracking":"16%",  "case":"upper","size":[12,12,12,12], "lh":[12,12,12,12]}),
 ("Label/Meta",           {"font":"primary",  "weight":"Demi",           "tracking":"2%",   "case":"none", "size":[14,14,14,14], "lh":[18,18,18,18]}),
 ("Label/Small",          {"font":"primary",  "weight":"Medium",         "tracking":"4%",   "case":"none", "size":[14,14,14,14], "lh":[20,20,20,20]}),
 ("Label/Button",         {"font":"primary",  "weight":"Bold",           "tracking":"10%",  "case":"upper","size":[14,14,14,14], "lh":[16,16,16,16]}),
 ("Label/Micro",          {"font":"primary",  "weight":"Medium",         "tracking":"4%",   "case":"none", "size":[12,12,12,12], "lh":[15.5,15.5,15.5,15.5]}),
 # Body/Large and Body/Base are a step above the Figma file (20→21, 16→17,
 # leading kept in proportion) and a little more open (+2% Large, +1% Base
 # and Large Bold) since the body face became Futura PT, whose small x-height
 # set small and tight at the old values (STAGE-0-NOTES §162). Body/Large/Regular
 # and Body/Lead/Regular are Book, not the file's Light: Light read thin in
 # Futura PT (§166).
 ("Body/Large/Regular",   {"font":"body",     "weight":"Regular",        "tracking":"1%",   "case":"none", "size":[21,19,19,17], "lh":[32,29,29,26]}),
 ("Body/Large/Bold",      {"font":"body",     "weight":"SemiBold",       "tracking":"3%",   "case":"none", "size":[21,19,19,17], "lh":[32,29,29,26]}),
 # Not in the Figma file: the standfirst under every page title, which drew
 # as Body/Large and so read as no larger than the copy below it (§162).
 ("Body/Lead/Regular",    {"font":"body",     "weight":"Regular",        "tracking":"1%",   "case":"none", "size":[26,23,22,19], "lh":[38,34,32,28]}),
 ("Body/Lead/Bold",       {"font":"body",     "weight":"SemiBold",       "tracking":"3%",   "case":"none", "size":[26,23,22,19], "lh":[38,34,32,28]}),
 ("Body/Base/Regular",    {"font":"body",     "weight":"Regular",        "tracking":"2%",   "case":"none", "size":[17,17,17,17], "lh":[30,30,28,28]}),
 ("Body/Base/Bold",       {"font":"body",     "weight":"Bold",           "tracking":"2%",   "case":"none", "size":[17,17,17,17], "lh":[28,28,28,28]}),
 ("Body/Base/Italic",     {"font":"body",     "weight":"Regular Italic", "tracking":"2%",   "case":"none", "size":[17,17,17,17], "lh":[28,28,28,28]}),
 ("Body/Caption/Regular", {"font":"body",     "weight":"Regular",        "tracking":"2%",   "case":"none", "size":[12,12,12,12], "lh":[18,18,18,18]}),
 ("Body/Caption/Bold",    {"font":"body",     "weight":"Bold",           "tracking":"1%",   "case":"none", "size":[12,12,12,12], "lh":[18,18,18,18]}),
 ("Body/Caption/Italic",  {"font":"body",     "weight":"Regular Italic", "tracking":"1%",   "case":"none", "size":[12,12,12,12], "lh":[18,18,18,18]}),
 # Not in the Figma file: Home's position statement. NID-CONTEXT §14 flags the
 # desktop hero as 50px against Heading/1's 60 and says to bind Heading/1; that
 # is overridden on the design owner's call. 55, not 60 or 50: it wraps to six
 # lines in the 4-column square, and 6 x 55 = 330 fills it exactly (STAGE-0-NOTES
 # §25). One size at every layout, like every tile's type: the tile scale makes
 # it the 4-column composition at any width (§173). It used to live in
 # globals.css, outside this scale.
 ("Home/Statement",       {"font":"primary",  "weight":"Heavy",          "tracking":"-3%",  "case":"none", "size":[55,55,55,55], "lh":[55,55,55,55]}),
])

BP = ["desktop","laptop","tablet","mobile"]
GRID = {
 "columns":       [4, 3, 2, 1],
 "pageMargin":    [24, 24, 24, 16],
 "columnGap":     [24, 24, 20, 16],
 "rowGap":        [24, 24, 20, 16],
 "contentWidth":  [1392, 976, 720, 358],
 "columnWidth":   [330, 309, 350, 358],          # as printed in the Figma spec
 # exact: contentWidth minus gaps, divided by columns. Only the 3-col case is fractional.
 "columnWidthExact": [330.0, round((976 - 2*24)/3, 4), 350.0, 358.0],
 # Where each range STARTS. Not the same thing as its artboard width: desktop
 # has always begun at 1280 while being drawn at 1440, and tablet begins at 668
 # while still being drawn at 768. The 1-column layout is for phones — the
 # widest phone in portrait is ~430 — so it must not claim the whole 668-767
 # band, where two columns still read as a layout. 668 rather than something
 # nearer the phones is set by content, not by devices: the narrowest 2-column
 # tile is (viewport - 68) / 2, and the Faculty portrait row needs 256px of it
 # (STAGE-0-NOTES.md §21).
 "minViewport":   [1280, 1024, 668, 0],
 "referenceWidth":[1440, 1024, 768, 390],
}
SPACING = [0, 2, 4, 8, 12, 16, 24, 32, 48, 56, 64]

# ---- single source of truth for the body face. Everything about it — the
# CSS family, the fallback stack, where its stylesheet loads from, and the
# four weight numbers — flows out of this one dict into themes.css,
# tokens.json, and tokens/font-manifest.json. To swap the body face: change
# this, re-run generate.py, and copy tokens/{themes.css,font-manifest.json}
# into src/{styles,lib}/ — nothing else needs hand-editing.
BODY_FACE = {
    # Futura PT since 14 Dec 2026, on the design owner's call (STAGE-0-NOTES
    # §161); Tonos before it. The primary face, from the same Typekit kit
    # (svx1oks) already linked in HeadShell — None below means exactly that:
    # no second stylesheet, no preconnect of its own (resolve_preconnect()
    # returns [] when both this and "preconnect" are unset). The kit serves
    # futura-pt at 300/400/500/600/700/800, so the four body weights are real
    # cuts (Light, Book, Demi, Heavy). It serves NO futura-pt italics: an
    # <em> in body copy is a browser-synthesised oblique until the kit adds
    # them. "italic" says which, for the generated comment.
    "family": "futura-pt",                                 # Typekit CSS family name
    "fallback": ["Futura", "Century Gothic", "sans-serif"],  # the primary stack's
    "stylesheetUrl": None,
    # Every weight the kit serves, under Futura PT's own names (design/SYSTEM.md
    # §2.2). Before 17 Dec 2026 this listed four, under Tonos's names.
    "weights": {"light": 300, "book": 400, "medium": 500, "demi": 600, "heavy": 700, "bold": 800},
    "italic": False,
}

def body_font_css():
    def maybe_quote(name):
        return '"%s"' % name if " " in name else name
    parts = ['"%s"' % BODY_FACE["family"]] + [maybe_quote(f) for f in BODY_FACE["fallback"]]
    return ", ".join(parts)

def resolve_preconnect():
    if BODY_FACE.get("preconnect"):
        return BODY_FACE["preconnect"]
    url = BODY_FACE["stylesheetUrl"]
    if not url:
        return []
    scheme, _, rest = url.partition("://")
    origin = "%s://%s" % (scheme, rest.split("/", 1)[0])
    return [{"origin": origin, "crossOrigin": False}]

FONTS = {"primary": "Futura PT", "secondary": "Bodoni PT VF", "body": BODY_FACE["family"]}

def slug(name):
    return name.lower().replace("/", "-").replace(" ", "-")

# letter-spacing accepts a length or `normal`, never a percentage — every
# --nid-type-*-tracking value gets converted at CSS-emit time. tokens.json's
# own `tracking` field stays % (it mirrors the Figma source), same as size/lh
# staying unitless there and only gaining `px` here.
def tracking_css(pct):
    if pct == "0":
        return "0"
    assert pct.endswith("%"), pct
    return "%gem" % (float(pct[:-1]) / 100)

# ---- weights: every weight each family serves, under the family's own names
# (design/SYSTEM.md §2.2). --nid-weight-<family>-<name>. Every type size is
# drawn at every weight of its family; see TYPE_STEPS below.
FAMILY_WEIGHTS = collections.OrderedDict([
    # Futura PT, kit svx1oks: separate cuts at 300-800.
    ("primary", collections.OrderedDict([
        ("light", 300), ("book", 400), ("medium", 500), ("demi", 600), ("heavy", 700), ("bold", 800)])),
    # Bodoni PT Variable, kit svx1oks: one variable face, 400-800, roman and
    # italic. ParaType names its range Regular to ExtraBold.
    ("secondary", collections.OrderedDict([
        ("regular", 400), ("medium", 500), ("demi", 600), ("bold", 700), ("extrabold", 800)])),
    ("body", collections.OrderedDict(BODY_FACE["weights"])),
])
FAMILY_LABEL = {"primary": "Futura PT", "secondary": "Bodoni PT", "body": "Body (%s)" % BODY_FACE["family"]}

# The Figma style's weight name -> the family's weight key. "Subhead" and
# "Display" are Bodoni optical sizes, not weights; "Italic" is a style.
_FIGMA_WEIGHT = {
    "primary": {"Heavy": "heavy", "Demi": "demi", "Medium": "medium", "Bold": "bold"},
    "secondary": {"Subhead Regular": "regular", "Display Demi": "demi", "Subhead Italic": "regular"},
    "body": {"Light": "light", "Regular": "book", "SemiBold": "demi", "Bold": "heavy", "Regular Italic": "book"},
}

def weight_key(font, weight_name):
    return _FIGMA_WEIGHT[font][weight_name]

def weight_var(font, weight_name):
    return "%s-%s" % (font, weight_key(font, weight_name))

def is_italic(weight_name):
    return "Italic" in weight_name

# ================================================================ the system
# Everything a component may name, family by family (design/SYSTEM.md). Values
# not from the Figma extract are front-end, and marked "fe" in tokens.json, so
# the Figma follow-up knows which variables and styles to add.

# ---- type: the size steps. Each step is one Figma style's size, line height
# and tracking at the four breakpoints, drawn at EVERY weight of its family:
# `text-<step>` at the step's own weight, `text-<step>-<weight>` at the others.
# Where the Figma file has a second style at the same size for one weight (the
# Bold cuts of the body styles), that cell takes the second style's line height
# and tracking, so nothing that already renders changes. `italic` is the step's
# italic style, at the step's own weight.
#   (utility key, base Figma style, {weight: Figma style}, italic Figma style)
TYPE_STEPS = [
    ("display-serif",      "Display/Serif",        {}, None),
    ("display-serif-card", "Display/Serif Card",   {}, None),
    ("display-quote",      "Display/Quote",        {}, None),
    ("statement",          "Home/Statement",       {}, None),
    ("h1",                 "Heading/1",            {}, None),
    ("h2",                 "Heading/2",            {}, None),
    ("h3",                 "Heading/3",            {}, None),
    ("h4",                 "Heading/4",            {}, None),
    ("h5",                 "Heading/5",            {}, None),
    ("h6",                 "Heading/6",            {}, None),
    ("overline",           "Label/Overline",       {}, None),
    ("meta",               "Label/Meta",           {}, None),
    ("label",              "Label/Small",          {}, None),
    ("button",             "Label/Button",         {}, None),
    ("micro",              "Label/Micro",          {}, None),
    ("body-lead",          "Body/Lead/Regular",    {"demi": "Body/Lead/Bold"}, None),
    ("body-lg",            "Body/Large/Regular",   {"demi": "Body/Large/Bold"}, None),
    ("body",               "Body/Base/Regular",    {"heavy": "Body/Base/Bold"}, "Body/Base/Italic"),
    ("caption",            "Body/Caption/Regular", {"heavy": "Body/Caption/Bold"}, "Body/Caption/Italic"),
]
assert {s for _, b, c, i in TYPE_STEPS for s in [b, i, *c.values()] if s} == set(TYPE), \
    "every Figma style belongs to exactly one size step"

# How a step's size and line height are multiplied where they are used: the
# tile scale (STAGE-0-NOTES §24) and the Accessibility panel's text size, set on
# <html> at 87.5 / 100 / 125 / 150% (§97). Not a root font-size: every size is
# px, so a rem step would reach nothing. It multiplies WITH the tile scale, so a
# tile keeps fitting its column at every text size.
# The statement stops at 125% and has its own fit factor for zoom the CSS
# cannot see (§97, §107, §128).
TEXT_SCALE = "var(--nid-tile-scale, 1) * var(--nid-text-scale, 1)"
TEXT_SCALE_BY_STEP = {
    "statement": "var(--nid-tile-scale, 1) * min(var(--nid-text-scale, 1), 1.25) * var(--nid-statement-fit, 1)",
}

def type_cells():
    """Every (step, weight) cell, plus each step's italic. One dict per utility."""
    cells = []
    for key, base, others, italic in TYPE_STEPS:
        b = TYPE[base]
        font = b["font"]
        default = weight_key(font, b["weight"])
        for wname, wnum in FAMILY_WEIGHTS[font].items():
            style = others.get(wname, base)
            s = TYPE[style]
            cells.append({
                "class": "text-%s" % key if wname == default else "text-%s-%s" % (key, wname),
                "step": key, "weight": wname, "weightValue": wnum, "default": wname == default,
                "figma": style if (style != base or wname == default) else None,
                "figmaBase": base, "font": font, "upper": b["case"] == "upper",
                "italic": is_italic(b["weight"]),
                "size": dict(zip(BP, s["size"])), "lineHeight": dict(zip(BP, s["lh"])),
                "tracking": s["tracking"], "vars": slug(style),
            })
        if italic:
            s = TYPE[italic]
            cells.append({
                "class": "text-%s-italic" % key, "step": key, "weight": default,
                "weightValue": FAMILY_WEIGHTS[font][default], "default": False, "figma": italic,
                "figmaBase": base, "font": font, "upper": False, "italic": True,
                "size": dict(zip(BP, s["size"])), "lineHeight": dict(zip(BP, s["lh"])),
                "tracking": s["tracking"], "vars": slug(italic),
            })
    return cells

# ---- alpha: the only opacities, for `opacity-*` and a colour's `/N`
# (design/SYSTEM.md §1.4). Tenths, plus 1: the header's near-transparent wash,
# which is deliberate (NID-CONTEXT §7.3, §14).
ALPHA = [0, 1, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]

# ---- strokes: border, outline and ring widths, and focus offsets (§6).
STROKES = collections.OrderedDict([("hairline", 1), ("rule", 2)])
FOCUS_OFFSETS = collections.OrderedDict([("tight", 1), ("default", 2), ("detached", 12)])

# ---- radius (§5). `arch` is 50%, not the design's literal 176px: 176 + 176
# exceeds every artboard tile's height, so the browser was already clamping both
# radii to half the side, a semicircle; above 352px the literal flattens into a
# straight edge with two corners. 50% is what the artboards computed, at any
# size (STAGE-0-NOTES §28).
RADIUS = collections.OrderedDict([
    ("none",   ("0", "Square: the default for everything")),
    ("chip",   ("4px", "QA chips on the swatch")),
    ("card",   ("8px", "Accessibility panel options; a partner logo's plate")),
    ("panel",  ("12px", "The Accessibility popover")),
    ("pill",   ("24px", "Button CTA, Icon Button, pills, the theme menu")),
    ("circle", ("9999px", "Avatars, round icon buttons, dots")),
    ("hero",   ("64px", "One corner of one image per page (rounded-tl-hero)")),
    ("arch",   ("50%", "The Campuses tile's arch, a true semicircle at any size")),
])

# ---- shadows (§7): neutral black at an alpha step.
SHADOWS = collections.OrderedDict([
    ("avatar", ("0 0 8px 2px {a10}", "The roster avatars' lift")),
    ("panel",  ("0 10px 15px -3px {a10}, 0 4px 6px -4px {a10}", "Popovers: the Accessibility panel, the theme menu")),
])

# ---- blur (§8).
BLUR = collections.OrderedDict([
    ("header", ("16px", "The sticky header once the page has scrolled")),
    ("step-1", ("1px", "Progressive blur under a tile's caption, first band")),
    ("step-2", ("2px", "Progressive blur, second band")),
    ("step-3", ("4px", "Progressive blur, third band")),
    ("step-4", ("8px", "Progressive blur, last band")),
])

# ---- motion (§9). Durations are `duration-<ms>` in a class; the CSS keyframes
# read --nid-duration-*.
DURATIONS = collections.OrderedDict([
    ("instant", (1, "A step that must still run: the weave's failsafe opening")),
    ("fast",    (150, "Every hover: a colour change (CLAUDE.md, Icons and motion)")),
    ("medium",  (300, "The menu drawer's slide; the video controls' fade; a spine settling in")),
    ("slow",    (400, "The tile arrow's reveal; the roster's spread")),
    ("flip-half", (200, "Each half of a media card's turn: edge-on, then back")),
    ("sheen-delay", (300, "The disc's sheen waits this long after load")),
    ("shuffle-loop", (600, "One loop of a motif's hover shuffle")),
    ("settle",  (1300, "A motif settling into place on load")),
    ("unroll",  (1800, "The closing pattern strip unrolling")),
    ("sheen",   (2000, "The Institute of National Importance disc's sheen")),
    ("pulse",   (2000, "One beat of the pending pulse (the view switcher's square)")),
    ("failsafe", (3000, "Anything still hidden by an entrance is shown by now")),
    # Run from script (src/lib/system.ts) or by the motifs' CSS.
    ("ring-step", (100, "A motif ring starts this long after the one inside it")),
    ("pattern-step", (380, "One frame of a craft unit's shimmer")),
    ("weave-across", (500, "The weave's lean across the viewport, left to right")),
    ("weave-down", (1400, "The weave's sweep down the viewport, top to bottom")),
    ("type-char", (32, "One character of a typed quote")),
    ("sheen-follow", (90, "How fast the sheen follows a tilt: smooths the sensor's noise")),
    ("sheen-settle", (4000, "How fast the sheen's resting angle follows the way the phone is held")),
])
EASINGS = collections.OrderedDict([
    ("in-out",  ("cubic-bezier(0.4, 0, 0.2, 1)", "The default: hovers")),
    ("out",     ("cubic-bezier(0, 0, 0.2, 1)", "Things arriving: the menu drawer, the video controls, a card's turn settling")),
    ("in",      ("cubic-bezier(0.4, 0, 1, 1)", "Things leaving: the first half of a card's turn")),
    ("reveal",  ("cubic-bezier(0.22, 1, 0.36, 1)", "The tile arrow's reveal; a motif settling")),
    ("sheen",   ("cubic-bezier(0.45, 0, 0.25, 1)", "The disc's sheen")),
    ("shuffle", ("cubic-bezier(0.4, 0, 0.3, 1)", "A motif's hover shuffle")),
    ("unroll",  ("cubic-bezier(0.33, 0, 0.2, 1)", "The closing pattern strip")),
    ("pulse",   ("cubic-bezier(0.4, 0, 0.6, 1)", "The pending pulse")),
])

# ---- layers (§10): the only z-index values.
LAYERS = collections.OrderedDict([
    ("behind", -1), ("base", 0), ("raised", 10), ("float", 20), ("marker", 30), ("header", 40), ("overlay", 50), ("skip", 60),
])
LAYER_NOTES = {
    "behind": "Under its parent's own content, in an isolated parent: the disc's sheen",
    "raised": "Above its card: the person card's link, the view switcher",
    "float": "Floating controls inside a section: the year picker",
    "marker": "Dev-only static markers (NEXT_PUBLIC_STATIC_MARKERS)",
    "header": "The sticky header",
    "overlay": "The menu drawer, dialogs, the grid ruler",
    "skip": "The skip link, above everything",
}

# ---- aspect ratios (§11).
ASPECTS = collections.OrderedDict([
    ("photo",     ("4 / 3", "A page hero on a phone")),
    ("video",     ("16 / 9", "A page hero at 2 columns; video")),
    ("wide",      ("2 / 1", "A page hero at 3 columns; the year slideshow")),
    ("panorama",  ("2.2 / 1", "A page hero at 4 columns; the year slideshow on a desktop")),
    ("strip",     ("4 / 1", "A pattern tile laid flat")),
    ("figure",    ("684 / 430", "A text section's figure")),
    ("figure-wide", ("684 / 330", "A text section's wide figure")),
    ("work",      ("1038 / 597", "A student work slide")),
])

# ---- sizes (§4): every fixed dimension, named by what it is. Four values are
# desktop / laptop / tablet / phone; "tile" multiplies by the home tile scale
# (STAGE-0-NOTES §173) and must be read inside a tile or the menu drawer.
# A size is a step of the spacing unit unless it is listed in FIXED_SIZES: like
# the numeric class it replaced (size-8, w-28), it is `calc(var(--spacing) * n)`
# in its utility, so inside a tile or the menu drawer, where --spacing is
# multiplied by the tile scale, it scales with everything round it
# (STAGE-0-NOTES §24). A fixed size replaced an arbitrary px value, which never
# scaled. --nid-size-* in :root is always the unscaled px value.
FIXED_SIZES = {
    "turn-depth", "strip", "title-min", "theme-motif", "theme-title", "panel-theme-max",
    "wordmark-w", "wordmark-h", "wordmark-mark-w", "wordmark-mark-h",
}
SIZES = collections.OrderedDict([
    ("rule",          ("2px", "A 2px bar: the quote bar, a short underline")),
    ("rule-row",      ("8px", "An empty row that carries a bottom rule")),
    ("rule-short",    ("112px", "The link list's short underline")),
    ("rule-row-lg",   ("32px", "The KMC tile's closing rule row (the media cards' before §153)")),
    ("turn-depth",    ("1000px", "The perspective a media card turns over in (§146)")),
    ("dot",           ("8px", "The view switcher's square")),
    ("chip",          ("40px", "A colour chip on the swatch")),
    ("icon-xs",       ("16px", "Small glyphs: a row's arrow, sun and moon, plus and minus")),
    ("icon-sm",       ("20px", "Header icons, social icons, play and pause")),
    ("icon",          ("24px", "The standard icon")),
    ("icon-lg",       ("32px", "The Accessibility panel's option icons")),
    ("control-sm",    ("24px", "A round icon control's box")),
    ("control-header", ("28px", "Header icon buttons and pills")),
    ("control",       ("32px", "An icon button; a link row's minimum height")),
    ("control-lg",    ("40px", "The video play button")),
    ("control-xl",    ("48px", "A theme menu row")),
    ("arrow-row",     ("40px", "The tile arrow row, open")),
    ("bar",           ("56px", "The drawer's and the slide viewer's top bars")),
    ("header",        (["60px", "60px", "60px", "50px"], "The sticky header's height")),
    ("strip",         ("48px", "The closing pattern strip")),
    ("avatar-xs",     ("24px", "A media card's byline avatar")),
    ("avatar-sm",     ("48px", "A quote tile's avatar")),
    ("avatar-md",     ("56px", "A media card's author")),
    ("thumb-sm",      ("64px", "An archive row's thumbnail on a phone; a theme card's motif")),
    ("thumb-md",      ("72px", "A news card's thumbnail on a phone")),
    ("thumb",         ("80px", "An archive row's or award's thumbnail")),
    ("thumb-lg",      ("120px", "An award portrait at 2 columns")),
    ("portrait",      ("144px", "A person card's portrait")),
    ("row-sm",        ("80px", "An archive row on a phone")),
    ("row",           ("96px", "An archive row; an Accessibility option")),
    ("row-lg",        ("136px", "An award row at 2 columns")),
    ("media-min",     ("160px", "The least height a tile's photograph keeps")),
    ("year-column",   ("132px", "An archive row's year column on a desktop")),
    ("title-min",     ("150px", "A page title row from 2 columns")),
    ("theme-motif",   ("282px", "A Themes card's motif cell on a desktop: a column less the card's margins")),
    ("theme-title",   ("330px", "A Themes card's title cell on a desktop: one column")),
    ("panel-theme",   ("284px", "The theme menu's width")),
    ("panel-theme-max", ("568px", "The theme menu's tallest")),
    ("panel-a11y",    ("352px", "The Accessibility popover's width")),
    ("panel-viewport", ("calc(100vw - 32px)", "A popover's widest on a phone")),
    ("wordmark-w",    ("213px", "The NID wordmark")),
    ("wordmark-h",    ("29.5834px", "The NID wordmark")),
    ("wordmark-mark-w", ("32px", "The wordmark's mark alone")),
    ("wordmark-mark-h", ("25.2774px", "The wordmark's mark alone")),
    ("line",          ("1lh", "One line of the element's own text")),
    ("cap",           ("1cap", "The element's cap height")),
    ("cap-fallback",  ("0.67em", "Futura PT's cap height, where 1cap is unsupported")),
    # A Cta primary row: one Heading/5 line or the 24px icon, whichever is
    # taller, plus 8 above, 6 below and the 2px rule (8 + 6 + 2 = 16).
    ("link-row",      ("calc(max(var(--nid-type-heading-5-lh) * %s, var(--nid-size-icon)) + var(--nid-space-16))" % TEXT_SCALE,
                       "One full-width link row (Cta primary)")),
    ("tile-thumb",    ("tile:64px", "A news row's thumbnail in a home tile")),
    ("tile-thumb-flip", ("tile:66px", "A flip card's thumbnail")),
    ("tile-avatar",   ("tile:76px", "A roster avatar")),
    ("tile-spine",    ("tile:28px", "A book spine on the KMC shelf")),
    ("menu-panel",    ("tile:400px", "The menu drawer's widest")),
])

# ---- spacing (§3). The scale is SPACING above (Figma's Spacing collection),
# written as Tailwind's 4px multiplier: p-6 is 24px. These are the only other
# spaces, each derived from the scale, a stroke or the grid.
SPACE_STEPS = collections.OrderedDict((s, ("%g" % (s / 4)) if s else "0") for s in SPACING)
SPACES = collections.OrderedDict([
    ("margin",      ("var(--nid-grid-page-margin)", "The page margin")),
    ("gutter",      ("var(--nid-grid-column-gap)", "The column gap")),
    ("rowgutter",   ("var(--nid-grid-row-gap)", "The row gap")),
    # Steps of the unit, like the classes they replaced (pb-1.5, pb-1.75), so
    # they scale with it inside a tile (STAGE-0-NOTES §24).
    ("under-rule",  ("step:1.5", "6: 8 under text less the 2px rule below it, so a link row stays 40")),
    ("under-hairline", ("step:1.75", "7: 8 under text less a 1px rule")),
    ("strip-gap",   ("calc(var(--nid-grid-row-gap) * 1.5)", "Above the closing pattern strip")),
    ("band",        ("calc(var(--nid-grid-row-gap) * 3)", "The spacer above the \"More in\" band (STAGE-0-NOTES §205)")),
    ("page-end",    ("calc(var(--nid-grid-row-gap) * 4)", "The spacer above the footer (§204)")),
    ("header-offset", ("calc(var(--nid-size-header) + var(--nid-grid-row-gap))", "Where an anchor stops under the sticky header")),
    ("tile-avatar-overlap", ("tile:40px", "How far roster avatars overlap")),
    ("tile-avatar-overlap-sm", ("tile:30px", "How far they overlap once spread")),
])

CONTAINERS = collections.OrderedDict([
    ("shell",   ("var(--nid-grid-shell-width)", "The page shell's cap, 1440; fluid below")),
    ("content", ("var(--nid-grid-content-width)", "The artboard's content width, per breakpoint")),
    ("measure", ("684px", "An intro or standfirst's longest line")),
])

ANIMATIONS = collections.OrderedDict([
    ("spine-in",       ("nid-spine-in var(--nid-duration-medium) var(--nid-ease-out)", "A KMC spine settling in")),
    ("spine-failsafe", ("nid-spine-failsafe 0s var(--nid-duration-failsafe) forwards", "Shows a spine that never got its entrance")),
    ("pending", ("nid-pending var(--nid-duration-pulse) var(--nid-ease-pulse) infinite", "Something is loading: an opacity pulse, motion-safe only")),
])

# Transition speeds a class may name: `duration-<name>`. The keyframe-only
# durations above are read by globals.css, never by a class.
TRANSITION_DURATIONS = ["fast", "medium", "slow"]

def unit_step(v):
    """A spacing step: "step:1.5" -> calc(var(--spacing) * 1.5)."""
    return "calc(var(--spacing) * %s)" % v[5:] if isinstance(v, str) and v.startswith("step:") else v


def sized(k, v):
    """A size's value inside a utility: a step of the unit unless fixed."""
    m = re.fullmatch(r"(\d+(?:\.\d+)?)px", v) if isinstance(v, str) else None
    if m and k not in FIXED_SIZES:
        return "calc(var(--spacing) * %g)" % (float(m.group(1)) / 4)
    return None


def tile(v):
    """A "tile:" size multiplies by the home tile scale where it is used."""
    return "calc(%s * var(--nid-tile-scale, 1))" % v[5:] if isinstance(v, str) and v.startswith("tile:") else v

# ------------------------------------------------------------- tokens.json
doc = {
  "$meta": {
    "source": "Figma file EAoxODvNK8dNGAeovGI5D7 — NID Design System",
    "generated": "extracted verbatim from the Figma variable collections",
    "collections": ["Theme (10 modes)", "Appearance (Light/Dark)", "Breakpoint (4 modes)",
                    "Typography", "Spacing", "Base"],
  },
  "base": {"black": "#000000", "white": "#FFFFFF"},
  "themes": THEMES,
  "themeModeIds": dict(zip(THEMES, THEME_MODE_IDS)),
  "ramps": RAMPS,
  "steps": STEPS,
  "primitives": primitives,
  "semantic": {
     "aliases": sem_raw,
     "resolvedToPrimitive": resolved,
     "byThemeAndAppearance": {
        theme: {
           appearance: {tok: primitives[resolved[tok][appearance]][theme] for tok in sem_order}
           for appearance in ("light", "dark")
        } for theme in THEMES
     },
  },
  "typography": {
     "fonts": FONTS,
     "breakpoints": BP,
     "styles": {k: dict(v, size=dict(zip(BP, v["size"])), lineHeight=dict(zip(BP, v["lh"])))
                for k, v in TYPE.items()},
  },
  "grid": {k: dict(zip(BP, v)) for k, v in GRID.items()},
  "spacing": {str(s): s for s in SPACING},
  "radius": {"none": 0, "pill": 24, "circle": 9999, "heroTopLeft": 64},
}
for s in doc["typography"]["styles"].values():
    s.pop("lh", None)

# ---- the whole system, one list per family: what the swatch draws and what
# scripts/lint-styles.mjs allows. Copied to src/lib/design-system.json.
def _named(d, prefix=None):
    """Each token as {name, value, note}; with a prefix, also `css`: what to
    write in CSS to get it, which for a tile-scaled one is its calc."""
    out = []
    for k, v in d.items():
        val, note = (v if isinstance(v, tuple) else (v, ""))
        e = {"name": k, "value": val, "note": note}
        if prefix:
            inlined = isinstance(val, str) and (val.startswith("tile:") or "--nid-tile-scale" in val)
            e["css"] = tile(val) if inlined else "var(--%s-%s)" % (prefix, k)
        out.append(e)
    return out

system = collections.OrderedDict([
  ("$meta", {"source": "design/generate.py", "doc": "design/SYSTEM.md",
             "figma": "Figma file EAoxODvNK8dNGAeovGI5D7 holds the Figma-sourced half; "
                      "entries with fe: true are front-end and still to be added there"}),
  ("colour", {
     "ramps": RAMPS + ["neutral"],
     "steps": STEPS,
     "neutral": NEUTRAL,
     "themeRampsFrom": "figma",
     "semantic": [{"name": t, "light": sem_raw[t]["light"], "dark": sem_raw[t]["dark"],
                   "resolved": resolved[t], "fe": t in {n for n, *_ in FRONT_END_SEMANTIC}}
                  for t in sem_order],
     "alpha": ALPHA,
  }),
  ("type", {
     "families": [{"key": f, "label": FAMILY_LABEL[f],
                   "weights": [{"name": n, "value": v} for n, v in ws.items()]}
                  for f, ws in FAMILY_WEIGHTS.items()],
     "steps": [{"key": k, "figma": b, "font": TYPE[b]["font"],
                "default": weight_key(TYPE[b]["font"], TYPE[b]["weight"])} for k, b, _, _ in TYPE_STEPS],
     "styles": type_cells(),
     "breakpoints": BP,
  }),
  ("spacing", {
     "scale": [{"px": px, "step": step} for px, step in SPACE_STEPS.items()],
     "named": [dict(n, value=("%gpx" % (float(n["value"][5:]) * 4)) if n["value"].startswith("step:") else n["value"],
                    css=tile(unit_step(n["value"]))) for n in _named(SPACES)],
  }),
  # `scales`: whether it follows the tile scale inside a tile or the menu drawer.
  ("sizes", [dict(n, value=n["value"] if not isinstance(n["value"], list) else dict(zip(BP, n["value"])),
                  scales=bool(not isinstance(n["value"], list) and (sized(n["name"], n["value"])
                              or n["value"].startswith("tile:"))))
             for n in _named(SIZES, "nid-size")]),
  ("radius", _named(RADIUS)),
  ("strokes", {"widths": _named(STROKES), "focusOffsets": _named(FOCUS_OFFSETS)}),
  ("shadows", _named(SHADOWS)),
  ("blur", _named(BLUR)),
  ("motion", {"durations": [{"name": k, "ms": v[0], "note": v[1], "class": k in TRANSITION_DURATIONS}
                            for k, v in DURATIONS.items()],
              "easings": _named(EASINGS), "animations": _named(ANIMATIONS)}),
  ("layers", [{"name": k, "value": v, "note": LAYER_NOTES.get(k, "")} for k, v in LAYERS.items()]),
  ("aspects", _named(ASPECTS)),
  ("containers", _named(CONTAINERS)),
  ("breakpoints", [{"name": n, "minViewport": GRID["minViewport"][i], "referenceWidth": GRID["referenceWidth"][i],
                    "columns": GRID["columns"][i]} for i, n in enumerate(BP)]),
])
doc["system"] = system

with open(os.path.join(OUT, "design-system.json"), "w") as f:
    json.dump(system, f, indent=2)
    f.write("\n")

with open(os.path.join(OUT, "tokens.json"), "w") as f:
    json.dump(doc, f, indent=2)

# --------------------------------------------------------- font-manifest.json
# JSON so both TypeScript (src/app/head-shell.tsx) and Node scripts
# (scripts/verify-fonts.mjs) can read the body face's stylesheet URL and
# weights without either one hardcoding the family name.
font_manifest = {
    "body": {
        "family": BODY_FACE["family"],
        "cssFamily": body_font_css(),
        "stylesheetUrl": BODY_FACE["stylesheetUrl"],
        # Always fully resolved here — HeadShell just maps over this array,
        # no derivation logic of its own, so it stays provider-agnostic.
        "preconnect": resolve_preconnect(),
        "weights": BODY_FACE["weights"],
    },
}
with open(os.path.join(OUT, "font-manifest.json"), "w") as f:
    json.dump(font_manifest, f, indent=2)

# ------------------------------------------------------------- themes.css
L = []
w = L.append
w("/* ============================================================================")
w("   NID Design System — design tokens as CSS custom properties")
w("   Generated from Figma file EAoxODvNK8dNGAeovGI5D7.")
w("")
w("   Two independent axes, both set as data-attributes on <html>:")
w("     data-theme=\"peacock|lotus|indigo|henna|yoga|tanjore|khadi|terracotta|ikkat|tiger\"")
w("     data-appearance=\"light|dark\"")
w("")
w("   Layer 1  --nid-<ramp>-<step>   65 primitives, swapped by data-theme, and the")
w("            13-step neutral ramp in :root, the same in every theme")
w("   Layer 2  --nid-<semantic>      %d semantic tokens, swapped by data-appearance" % len(sem_order))
w("   Components must only ever reference layer 2.")
w("   ========================================================================== */")
w("")
w(":root {")
w("  /* ---- neutral ramp: theme- and appearance-independent; 050 is white and")
w("     650 is black, the Figma Base collection's two values (design/SYSTEM.md §1.1) ---- */")
for step, hexv in NEUTRAL.items():
    w("  --nid-neutral-%s: %s;" % (step, hexv))
w("")
w("  /* ---- alpha: the only opacities (§1.4) ---- */")
for a in ALPHA:
    w("  --nid-alpha-%d: %s;" % (a, "%g%%" % a))
w("")
w("  /* ---- spacing ---- */")
for s in SPACING:
    w("  --nid-space-%d: %dpx;" % (s, s))
w("")
w("  /* ---- strokes and focus offsets (§6) ---- */")
for k, v in STROKES.items():
    w("  --nid-stroke-%s: %dpx;" % (k, v))
for k, v in FOCUS_OFFSETS.items():
    w("  --nid-focus-offset-%s: %dpx;" % (k, v))
w("")
w("  /* ---- sizes (§4). The tile-scaled ones are not here: a custom property")
w("     resolves its var()s where it is declared, so they are inlined into the")
w("     utilities instead (STAGE-0-NOTES §24). ---- */")
for k, (v, _) in SIZES.items():
    if isinstance(v, list):
        w("  --nid-size-%s: %s;" % (k, v[0]))
    elif not v.startswith("tile:") and "--nid-tile-scale" not in v:
        w("  --nid-size-%s: %s;" % (k, v))
w("")
w("  /* ---- motion (§9) ---- */")
for k, (ms, _) in DURATIONS.items():
    w("  --nid-duration-%s: %dms;" % (k, ms))
for k, (v, _) in EASINGS.items():
    w("  --nid-ease-%s: %s;" % (k, v))
w("")
w("  /* ---- layers (§10) ---- */")
for k, v in LAYERS.items():
    w("  --nid-layer-%s: %d;" % (k, v))
w("")
w("  /* ---- blur (§8) ---- */")
for k, (v, _) in BLUR.items():
    w("  --nid-blur-%s: %s;" % (k, v))
w("")
w("  /* ---- radius (§5) ---- */")
for k, (v, note) in RADIUS.items():
    w("  --nid-radius-%s: %s; /* %s */" % (k, v, note))
w("")
if BODY_FACE["stylesheetUrl"] is None:
    body_source = "Adobe Typekit kit svx1oks"
    body_note = "final — the kit already linked above, no second stylesheet"
else:
    body_source = "an external stylesheet"
    body_note = "provisional — see BODY_FACE in generate.py / tokens/font-manifest.json"
w("  /* ---- font families ----")
w("     primary + secondary: Adobe Typekit kit svx1oks.")
w("     body: %s, from %s (%s). */" % (BODY_FACE["family"], body_source, body_note))
w('  --nid-font-primary: "futura-pt", "Futura", "Century Gothic", sans-serif;')
w('  --nid-font-secondary: "bodoni-pt-variable", "Bodoni Moda", Didot, serif;')
w("  --nid-font-body: %s;" % body_font_css())
w("")
w("  /* ---- font weights: every weight each family serves, under its own names ----")
w("     futura-pt          300 400 500 600 700 800  — Adobe Typekit kit svx1oks")
w("     bodoni-pt-variable 400–800 variable, roman + italic — Adobe Typekit kit svx1oks")
w(
    "     %s %s, %s — %s */"
    % (
        BODY_FACE["family"],
        " ".join(str(v) for v in BODY_FACE["weights"].values()),
        "roman + italic" if BODY_FACE.get("italic", True) else "roman only, italic synthesised",
        body_source,
    )
)
for fam, ws in FAMILY_WEIGHTS.items():
    for name, value in ws.items():
        w("  --nid-weight-%s-%s: %d;" % (fam, name, value))
w("")
w("  /* ---- grid (desktop / 4 col default; overridden in media queries below) ---- */")
w("  --nid-grid-columns: 4;")
w("  --nid-grid-page-margin: 24px;")
w("  --nid-grid-column-gap: 24px;")
w("  --nid-grid-row-gap: 24px;")
w("  /* The 4-column artboard's content width. A REFERENCE value (max-w-content")
w("     maps to it), re-declared per breakpoint below — never a cap on the page")
w("     shell: below 1440 the shell is fluid and its content box is narrower or")
w("     wider than this. */")
w("  --nid-grid-content-width: 1392px;")
w("")
w("  /* The ONE cap on the page shell, and the only place it is declared — no")
w("     media query overrides it. Below 1440 the shell is fluid: 100% of the")
w("     viewport minus the page margin, with no dead space at either side. At")
w("     and above 1440 it stops growing and centres. */")
w("  --nid-grid-shell-width: %dpx;" % GRID["referenceWidth"][0])
w("}")
w("")

# --- theme blocks
w("/* ==========================================================================")
w("   Layer 1 — theme primitives. One block per theme.")
w("   ========================================================================== */")
for i, theme in enumerate(THEMES):
    sel = ':root, [data-theme="%s"]' % slug(theme) if i == 0 else '[data-theme="%s"]' % slug(theme)
    w("")
    w("/* %s%s */" % (theme, "  (default)" if i == 0 else ""))
    w("%s {" % sel)
    for ramp in RAMPS:
        for step in STEPS:
            key = "%s/%s" % (ramp, step)
            w("  --nid-%s-%s: %s;" % (ramp, step, primitives[key][theme]))
        w("")
    L[-1] = "}"
w("")

# --- appearance blocks
w("/* ==========================================================================")
w("   Layer 2 — semantic tokens. Identical in every theme; only the")
w("   appearance axis changes which primitive step each one points at.")
w("   ========================================================================== */")
# A scoped theme needs the semantic layer re-declared on the element that sets
# it. Layer 1 is keyed by [data-theme] and layer 2 by [data-appearance], so
# `data-theme` alone gives an element its own primitives while --nid-<semantic>
# keeps the ancestor's already-resolved colour: the card re-themes nothing. The
# descendant selector below re-runs layer 2 on any scoped element, against its
# own primitives, in the ancestor's appearance.
#
# `:not([data-appearance])` is load-bearing. Without it the descendant selector
# (0,2,0) outranks a plain [data-appearance="dark"] (0,1,0), so a swatch panel
# that sets BOTH attributes inside a light page would take the light block.
# Excluding self-declaring elements leaves them to their own rule and lets the
# two compose: a data-theme-only card inside a data-appearance panel follows the
# panel.
SCOPED = ' [data-theme]:not([data-appearance])'
for appearance, sel in (
    ("light", ':root,\n[data-appearance="light"],\n[data-appearance="light"]' + SCOPED),
    ("dark", '[data-appearance="dark"],\n[data-appearance="dark"]' + SCOPED),
):
    w("")
    w("%s {" % sel)
    group = None
    for tok in sem_order:
        g = tok.split("/")[0]
        if g != group:
            if group is not None: w("")
            w("  /* %s */" % g)
            group = g
        w("  --nid-%s: var(--nid-%s);" % (slug(tok), slug(resolved[tok][appearance])))
    w("}")
w("")
w('@media (prefers-color-scheme: dark) {')
w('  :root:not([data-appearance]),')
w('  :root:not([data-appearance])%s {' % SCOPED)
for tok in sem_order:
    w("    --nid-%s: var(--nid-%s);" % (slug(tok), slug(resolved[tok]["dark"])))
w("  }")
w("}")
w("")

# --- typography
w("/* ==========================================================================")
w("   Type scale. Sizes are the Desktop / 4-col values; the media queries")
w("   further down re-declare only what actually changes per breakpoint.")
w("")
w("   These are the DESIGNED sizes. They are multiplied by --nid-tile-scale at")
w("   the point of use — in the .nid-* classes below and in globals.css's")
w("   @theme inline mapping — never here: a custom property resolves its var()s")
w("   where it is DECLARED, so a multiplier written into a :root token would")
w("   read the scale at :root (always 1) and never at the element that set it.")
w("   See docs/STAGE-0-NOTES.md §24.")
w("   ========================================================================== */")
w(":root {")
for name, s in TYPE.items():
    w("  --nid-type-%s-size: %gpx;" % (slug(name), s["size"][0]))
    w("  --nid-type-%s-lh: %gpx;" % (slug(name), s["lh"][0]))
    w("  --nid-type-%s-tracking: %s;" % (slug(name), tracking_css(s["tracking"])))
w("}")
w("")

# Each range's media query is the width just below the NEXT range up, derived
# from minViewport rather than typed — a hand-typed 767 here is exactly how the
# grid boundary and the Tailwind `tablet:` variant would drift apart.
MQ = [(label, idx, "@media (max-width: %dpx)" % (GRID["minViewport"][idx - 1] - 1))
      for label, idx in (("laptop", 1), ("tablet", 2), ("mobile", 3))]
for label, idx, mq in MQ:
    w("/* --- %s --- */" % label)
    w("%s {" % mq)
    w("  :root {")
    w("    --nid-grid-columns: %d;" % GRID["columns"][idx])
    w("    --nid-grid-page-margin: %dpx;" % GRID["pageMargin"][idx])
    w("    --nid-grid-column-gap: %dpx;" % GRID["columnGap"][idx])
    w("    --nid-grid-row-gap: %dpx;" % GRID["rowGap"][idx])
    w("    --nid-grid-content-width: %dpx;" % GRID["contentWidth"][idx])
    for name, s in TYPE.items():
        if s["size"][idx] != s["size"][idx-1]:
            w("    --nid-type-%s-size: %gpx;" % (slug(name), s["size"][idx]))
        if s["lh"][idx] != s["lh"][idx-1]:
            w("    --nid-type-%s-lh: %gpx;" % (slug(name), s["lh"][idx]))
    for k, (v, _) in SIZES.items():
        if isinstance(v, list) and v[idx] != v[idx - 1]:
            w("    --nid-size-%s: %s;" % (k, v[idx]))
    w("  }")
    w("}")
    w("")

# --- tiles: one composition at every layout
# A home tile (or a card built on Tile) is drawn once, at the 4-column board,
# and scaled to its square: the design owner's call (STAGE-0-NOTES §173); the
# menu drawer is drawn once at that board too and scaled the same way (§174). The
# per-breakpoint steps above are for running text, whose measure changes with
# the layout; a square does not change shape, so its type keeps the desktop
# step and globals.css scales it, with the tile's spacing, by the rendered
# column over this board's. Only the styles that step are re-declared.
w("/* --- tiles and the menu drawer ---")
w("   Each keeps the 4-column board's type at every layout; globals.css scales")
w("   it with the page's column (STAGE-0-NOTES §173, §174). Declared on the")
w("   element, so it wins over the breakpoint values it would otherwise inherit. */")
w("[data-nid-tile],")
w("[data-nid-menu] {")
w("  --nid-tile-column-ref: %gpx;" % GRID["columnWidthExact"][0])
for name, s in TYPE.items():
    if len(set(s["size"])) > 1:
        w("  --nid-type-%s-size: %gpx;" % (slug(name), s["size"][0]))
    if len(set(s["lh"])) > 1:
        w("  --nid-type-%s-lh: %gpx;" % (slug(name), s["lh"][0]))
w("}")
w("")

# --- utility classes for each text style
w("/* ==========================================================================")
w("   One class per Figma text style. These are the only places font-family,")
w("   size, line-height and tracking should be declared.")
w("   ========================================================================== */")
for name, s in TYPE.items():
    w(".nid-%s {" % slug(name))
    w("  font-family: var(--nid-font-%s);" % s["font"])
    w("  font-size: calc(var(--nid-type-%s-size) * var(--nid-tile-scale, 1));" % slug(name))
    w("  line-height: calc(var(--nid-type-%s-lh) * var(--nid-tile-scale, 1));" % slug(name))
    w("  letter-spacing: var(--nid-type-%s-tracking);" % slug(name))
    if s["case"] == "upper":
        w("  text-transform: uppercase;")
    w("  font-weight: var(--nid-weight-%s);" % weight_var(s["font"], s["weight"]))
    if is_italic(s["weight"]):
        w("  font-style: italic;")
    w("}")
w("")

with open(os.path.join(OUT, "themes.css"), "w") as f:
    f.write("\n".join(L) + "\n")

# ------------------------------------------------------------- system.css
# Tailwind mapped onto the tokens above, and nothing else: after this file, a
# utility that is not a token does not exist (design/SYSTEM.md). Imported by
# globals.css straight after tailwindcss, so its resets clear Tailwind's
# defaults and nothing redefines them.
S = []
s = S.append
s("/* ============================================================================")
s("   NID design system — Tailwind's theme, generated by design/generate.py.")
s("   Do not edit: change design/generate.py and run `npm run generate:tokens`.")
s("   The standard is design/SYSTEM.md; the swatch (/en/swatch) draws all of it;")
s("   scripts/lint-styles.mjs fails a class or a CSS value that is not in it.")
s("   ========================================================================== */")
s("")
s("/* Tailwind's own scales go. What is left is only what is defined below. */")
s("@theme {")
for ns in ["color", "font", "font-weight", "text", "tracking", "leading", "radius", "shadow", "inset-shadow",
           "drop-shadow", "text-shadow", "blur", "perspective", "aspect", "ease", "animate", "container", "breakpoint"]:
    s("  --%s-*: initial;" % ns)
s("")
s("  /* The four Figma breakpoint modes; phone is the base. Each is where its")
s("     range STARTS, not the artboard it is drawn at: tablet starts at 668 and")
s("     is drawn at 768 (STAGE-0-NOTES §21). */")
for i, name in enumerate(BP[:3]):
    s("  --breakpoint-%s: %dpx; /* %d columns */" % (name, GRID["minViewport"][i], GRID["columns"][i]))
s("")
s("  /* The spacing base. The design is specified in px, so p-6 is exactly 24px,")
s("     Spacing/24. Only the steps of the scale are allowed (SYSTEM.md §3). */")
s("  --spacing: 4px;")
s("}")
s("")
s("/* Everything that reads a --nid-* custom property is `inline`: a custom")
s("   property resolves its var()s where it is DECLARED, so a size multiplied by")
s("   --nid-tile-scale must be written into the utility, where the calc lands on")
s("   the element and reads the scale it inherits (STAGE-0-NOTES §24). Tracking is")
s("   never multiplied: it is in em, so it already scales with the size. */")
s("@theme inline {")
s("  /* ---- defaults: a bare `transition-colors` is a hover (SYSTEM.md §9) ---- */")
s("  --default-transition-duration: var(--nid-duration-fast);")
s("  --default-transition-timing-function: var(--nid-ease-in-out);")
s("  --default-font-family: var(--nid-font-body);")
s("")
s("  /* ---- families ---- */")
for fam in FAMILY_WEIGHTS:
    s("  --font-%s: var(--nid-font-%s);" % (fam, fam))
s("")
s("  /* ---- colour, layer 2: semantic. THE ONLY COLOURS A COMPONENT MAY USE ---- */")
for t in sem_order:
    s("  --color-%s: var(--nid-%s);" % (slug(t), slug(t)))
s("")
s("  /* ---- colour, layer 1: primitives. The swatch and foundations pages only:")
s("     reaching for one in a component means a semantic token is missing. ---- */")
for ramp in RAMPS + ["neutral"]:
    for step in STEPS:
        s("  --color-%s-%s: var(--nid-%s-%s);" % (ramp, step, ramp, step))
s("")
s("  /* ---- type: every size step at every weight of its family (SYSTEM.md §2) ---- */")
for c in type_cells():
    k = c["class"][len("text-"):]
    scale = TEXT_SCALE_BY_STEP.get(c["step"], TEXT_SCALE)
    s("  --text-%s: calc(var(--nid-type-%s-size) * %s);" % (k, c["vars"], scale))
    s("  --text-%s--line-height: calc(var(--nid-type-%s-lh) * %s);" % (k, c["vars"], scale))
    s("  --text-%s--letter-spacing: var(--nid-type-%s-tracking);" % (k, c["vars"]))
    s("  --text-%s--font-weight: var(--nid-weight-%s-%s);" % (k, c["font"], c["weight"]))
s("")
s("  /* ---- space: the grid's three, and the derived spaces (SYSTEM.md §3) ---- */")
for k, (v, _) in SPACES.items():
    s("  --spacing-%s: %s;" % (k, tile(unit_step(v))))
s("")
s("  /* ---- sizes: every fixed dimension, by name (SYSTEM.md §4) ---- */")
for k, (v, _) in SIZES.items():
    if not isinstance(v, list) and sized(k, v):
        s("  --spacing-%s: %s;" % (k, sized(k, v)))
    elif isinstance(v, list) or not (v.startswith("tile:") or "--nid-tile-scale" in v):
        s("  --spacing-%s: var(--nid-size-%s);" % (k, k))
    else:
        s("  --spacing-%s: %s;" % (k, tile(v)))
s("")
s("  /* ---- widths ---- */")
for k, (v, _) in CONTAINERS.items():
    s("  --container-%s: %s;" % (k, v))
s("")
s("  /* ---- radius (SYSTEM.md §5) ---- */")
for k in RADIUS:
    s("  --radius-%s: var(--nid-radius-%s);" % (k, k))
s("")
s("  /* ---- shadows (SYSTEM.md §7) ---- */")
a10 = "color-mix(in oklab, var(--nid-neutral-650) var(--nid-alpha-10), transparent)"
for k, (v, _) in SHADOWS.items():
    s("  --shadow-%s: %s;" % (k, v.format(a10=a10)))
s("")
s("  /* ---- blur, easing, animation, aspect ratio (SYSTEM.md §8, §9, §11) ---- */")
for k in BLUR:
    s("  --blur-%s: var(--nid-blur-%s);" % (k, k))
for k in EASINGS:
    s("  --ease-%s: var(--nid-ease-%s);" % (k, k))
for k, (v, _) in ANIMATIONS.items():
    s("  --animate-%s: %s;" % (k, v))
for k, (v, _) in ASPECTS.items():
    s("  --aspect-%s: %s;" % (k, v))
s("}")
s("")
# The swatch builds these class names from design-system.json, where Tailwind's
# scanner cannot see them; every other class is written out in a component.
safelist = [c["class"] for c in type_cells()]
safelist += ["bg-%s" % slug(t) for t in sem_order]
safelist += ["bg-%s-%s" % (r, st) for r in RAMPS + ["neutral"] for st in STEPS]
safelist += ["rounded-%s" % k for k in RADIUS] + ["shadow-%s" % k for k in SHADOWS]
safelist += ["backdrop-blur-%s" % k for k in BLUR] + ["ease-%s" % k for k in EASINGS]
safelist += ["aspect-%s" % k for k in ASPECTS] + ["opacity-%d" % a for a in ALPHA]
safelist += ["z-%s" % k for k in LAYERS] + ["duration-%s" % k for k in TRANSITION_DURATIONS]
s("/* ---- named layers and speeds. Tailwind has no theme namespace for either:")
s("   these are the only z-index and transition-duration classes (SYSTEM.md §9, §10). */")
for k in LAYERS:
    s("@utility z-%s {" % k)
    s("  z-index: var(--nid-layer-%s);" % k)
    s("}")
for k in TRANSITION_DURATIONS:
    s("@utility duration-%s {" % k)
    s("  --tw-duration: var(--nid-duration-%s);" % k)
    s("  transition-duration: var(--nid-duration-%s);" % k)
    s("}")
s("")
s("/* Built by the swatch from design-system.json, out of the scanner's sight. */")
s('@source inline("%s");' % " ".join(safelist))

with open(os.path.join(OUT, "system.css"), "w") as f:
    f.write("\n".join(S) + "\n")

print("primitives:", len(primitives))
print("semantic:", len(sem_order))
print("styles:", len(TYPE))
print("themes.css lines:", len(L))
