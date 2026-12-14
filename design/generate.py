#!/usr/bin/env python3
"""Generate NID design-token artefacts from the values extracted out of Figma."""
import json, os, collections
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
FRONT_END_SEMANTIC = [
    # (name, light, dark, insert after)
    ("text/quote", "pentenary/400", "@accent/pentenary", "text/on-accent"),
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
    "weights": {"light": 300, "regular": 400, "semibold": 600, "bold": 700},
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

# The Figma weight name maps directly to --nid-weight-* per font family.
# Merriweather Sans (font "body") is a 300–800 variable family with true
# italics, so all four weights are real cuts, not a collapse: "Regular
# Italic" shares the same numeric weight as "Regular" (italic is a style
# axis, not a separate weight) — is_italic() below adds font-style
# separately.
_PRIMARY_WEIGHT = {"Heavy": "heavy", "Demi": "demi", "Medium": "medium", "Bold": "bold"}
_SECONDARY_WEIGHT = {
    "Subhead Regular": "serif-subhead",
    "Display Demi": "serif-display",
    "Subhead Italic": "serif-subhead",
}
_BODY_WEIGHT = {
    "Light": "body-light",
    "Regular": "body",
    "SemiBold": "body-semibold",
    "Bold": "body-bold",
    "Regular Italic": "body",
}

def weight_var(font, weight_name):
    if font == "body":
        return _BODY_WEIGHT[weight_name]
    if font == "primary":
        return _PRIMARY_WEIGHT[weight_name]
    if font == "secondary":
        return _SECONDARY_WEIGHT[weight_name]
    raise ValueError(font)

def is_italic(weight_name):
    return "Italic" in weight_name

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
w("   Layer 1  --nid-<ramp>-<step>   65 primitives, swapped by data-theme")
w("   Layer 2  --nid-<semantic>      %d semantic tokens, swapped by data-appearance" % len(sem_order))
w("   Components must only ever reference layer 2.")
w("   ========================================================================== */")
w("")
w(":root {")
w("  /* ---- base ---- */")
w("  --nid-black: #000000;")
w("  --nid-white: #FFFFFF;")
w("")
w("  /* ---- spacing ---- */")
for s in SPACING:
    w("  --nid-space-%d: %dpx;" % (s, s))
w("")
w("  /* ---- radius ---- */")
w("  --nid-radius-none: 0;")
w("  --nid-radius-pill: 24px;      /* Button-type CTA, Icon Button */")
w("  --nid-radius-circle: 9999px;")
w("  --nid-radius-hero: 64px;      /* top-left corner of a secondary-page hero only */")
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
w('  --nid-font-primary-display: "futura-pt-bold", "futura-pt", sans-serif;')
w('  --nid-font-secondary: "bodoni-pt-variable", "Bodoni Moda", Didot, serif;')
w("  --nid-font-body: %s;" % body_font_css())
w("")
w("  /* ---- font weights ----")
w("     futura-pt          300 400 500 600 700 800  — Adobe Typekit kit svx1oks")
w("     futura-pt-bold     700                        — Adobe Typekit kit svx1oks")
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
w("  --nid-weight-light: 300;         /* Futura PT Light  */")
w("  --nid-weight-book: 400;          /* Futura PT Book   */")
w("  --nid-weight-medium: 500;        /* Futura PT Medium */")
w("  --nid-weight-demi: 600;          /* Futura PT Demi   */")
w("  --nid-weight-heavy: 700;         /* Futura PT Heavy  */")
w("  --nid-weight-bold: 800;          /* Futura PT Bold   */")
w("  --nid-weight-serif-display: 600; /* Bodoni Display Demi   */")
w("  --nid-weight-serif-subhead: 400; /* Bodoni Subhead        */")
w("  --nid-weight-body-light: %d;     /* %s Light    */" % (BODY_FACE["weights"]["light"], BODY_FACE["family"]))
w("  --nid-weight-body: %d;           /* %s Regular  */" % (BODY_FACE["weights"]["regular"], BODY_FACE["family"]))
w("  --nid-weight-body-semibold: %d;  /* %s SemiBold */" % (BODY_FACE["weights"]["semibold"], BODY_FACE["family"]))
w("  --nid-weight-body-bold: %d;      /* %s Bold     */" % (BODY_FACE["weights"]["bold"], BODY_FACE["family"]))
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

print("primitives:", len(primitives))
print("semantic:", len(sem_order))
print("styles:", len(TYPE))
print("themes.css lines:", len(L))
