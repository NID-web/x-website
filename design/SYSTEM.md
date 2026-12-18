# The NID design system — the standard

Every value the site draws with is a named token. A component names tokens; it
never writes a value. This file is the standard. `design/generate.py` is its
source: where the two disagree, the generator wins and this file is out of date.
The swatch (`/en/swatch`) draws every token in it, and `npm run lint` fails on
anything outside it (`scripts/lint-styles.mjs`).

Decided 17 Dec 2026 (STAGE-0-NOTES §207): code first, Figma after. §16 lists
what the Figma file still needs to catch up.

## 0. The pipeline

| File | What it is |
|---|---|
| `design/generate.py` | The source. The Figma extract (`_raw_primitives.txt`, `_raw_semantic.txt`, the `TYPE` table) plus every front-end token, family by family. |
| `design/tokens/themes.css` → `src/styles/themes.css` | The `--nid-*` custom properties: primitives per theme, semantics per appearance, type per breakpoint, and every other token in `:root`. |
| `design/tokens/system.css` → `src/styles/system.css` | Tailwind's theme. Resets every Tailwind scale, then maps each token onto a utility. After it, a class that is not a token does not exist. |
| `design/tokens/design-system.json` → `src/lib/design-system.json` | The whole system as data. The swatch draws from it; the lint reads its allowlists from it. |
| `design/tokens/tokens.json` | The Figma-shaped token file (primitives, semantics resolved for all 20 states, type). Also carries `system`. |

Change a token in `generate.py`, run `npm run generate:tokens`, never edit an output.
`npm run verify:parity` fails if a `src/` copy drifts from its `design/tokens/` original.

## 1. Colour

Two layers, always. A component names a **semantic** token (layer 2); the
semantic names a **primitive** (layer 1). A primitive in a component is a missing
semantic, not a shortcut.

### 1.1 Primitives — layer 1

Every colour the site uses has a full ramp of 13 steps, 050 (lightest) to 650.

- **The five theme ramps**: `primary`, `secondary`, `tertiary`, `quaternary`,
  `pentenary`, from the Figma file, one set per theme (ten themes), swapped by
  `data-theme`.
- **`neutral`**: front-end. White is `neutral-050`, black is `neutral-650`, and
  eleven greys between, evenly spaced in CIELAB lightness. The same in every
  theme and appearance: it is for what sits on a photograph, which changes with
  neither. Before 17 Dec 2026 the site had `black` and `white` and no ramp.

Primitive utilities (`bg-primary-650`, `bg-neutral-400`) exist for the swatch
and foundations pages only (`scripts/lint-styles.mjs` lists the files).

### 1.2 Semantics — layer 2: the only colours a component uses

The 27 Figma semantics (`surface/*`, `text/*`, `icon/*`, `border/*`, `accent/*`),
each a light and a dark primitive, swapped by `data-appearance`, plus four
front-end ones:

| Token | Light | Dark | For |
|---|---|---|---|
| `text/quote` | `pentenary/400` | `accent/pentenary` | A pull quote's text (STAGE-0-NOTES §80) |
| `text/on-photo` | `neutral/050` | `neutral/050` | Type over a photograph |
| `icon/on-photo` | `neutral/050` | `neutral/050` | An icon over a photograph |
| `photo/scrim` | `neutral/650` | `neutral/650` | The scrim under that type (PhotoScrim, §150) |

Contrast rules are unchanged: only `accent/primary` clears 3:1 for meaning;
`text/quaternary` and `icon/quaternary` are below AA on purpose.

### 1.3 On a photograph

Type and icons over a photograph use `text-on-photo` / `icon-on-photo` over a
`photo-scrim`, never `text-white`, never a theme colour. A photograph does not
change with the theme, so neither do they.

### 1.4 Alpha

The only opacities, for `opacity-*` and a colour's `/N` modifier:

**0 · 1 · 10 · 20 · 30 · 40 · 50 · 60 · 70 · 80 · 90 · 100**

Tenths, plus **1**: the header's near-transparent wash (`bg-surface-page/1`),
deliberate per NID-CONTEXT §7.3 and §14. In CSS, a `color-mix()` weight is
`var(--nid-alpha-N)`.

## 2. Type

### 2.1 Size steps

One step per Figma style size. Each is a size, line height and tracking per
breakpoint, drawn from the Figma `TYPE` table.

| Class | Figma style | Family | Its own weight |
|---|---|---|---|
| `text-display-serif` | Display/Serif | Bodoni PT | demi |
| `text-display-serif-card` | Display/Serif Card | Bodoni PT | regular |
| `text-display-quote` | Display/Quote | Bodoni PT | regular |
| `text-statement` | Home/Statement (front-end, §25) | Futura PT | heavy |
| `text-h1` … `text-h6` | Heading/1 … Heading/6 | Futura PT | heavy |
| `text-overline` | Label/Overline | Futura PT | heavy |
| `text-meta` | Label/Meta | Futura PT | demi |
| `text-label` | Label/Small | Futura PT | medium |
| `text-button` | Label/Button | Futura PT | bold |
| `text-micro` | Label/Micro | Futura PT | medium |
| `text-body-lead` | Body/Lead/Regular | Body | book |
| `text-body-lg` | Body/Large/Regular | Body | book |
| `text-body` | Body/Base/Regular | Body | book |
| `text-caption` | Body/Caption/Regular | Body | book |

### 2.2 Families and their weights

Every weight each family serves, under the family's own names.

| Family | Weights |
|---|---|
| Futura PT (`futura-pt`) | light 300 · book 400 · medium 500 · demi 600 · heavy 700 · bold 800 |
| Bodoni PT (`bodoni-pt-variable`) | regular 400 · medium 500 · demi 600 · bold 700 · extrabold 800 |
| Body (`BODY_FACE`, Futura PT since §161) | Futura PT's six |

Custom properties: `--nid-weight-<family>-<weight>` (`--nid-weight-primary-heavy`).
The body family follows `BODY_FACE`; a swap re-points it.

### 2.3 Every step at every weight

`text-<step>` is the step at its own weight. `text-<step>-<weight>` is the same
step at another weight of its family: `text-h4-book`, `text-body-demi`,
`text-display-quote-bold`. 19 steps, 113 classes. There is no `font-<weight>`
class: weight comes with the size, so a size can never lose its pairing.

### 2.4 Cells that keep a second Figma style

Where the Figma file has a second style at the same size for one weight, that
cell takes the second style's line height and tracking, so nothing that already
rendered moves:

| Cell | Figma style | Differs from the step |
|---|---|---|
| `text-body-heavy` | Body/Base/Bold | line height 28, not 30 |
| `text-body-lead-demi` | Body/Lead/Bold | tracking 3%, not 1% |
| `text-body-lg-demi` | Body/Large/Bold | tracking 3%, not 1% |
| `text-caption-heavy` | Body/Caption/Bold | tracking 1%, not 2% |

The Figma file calls these "Bold"; at the body face they are Demi (600) and
Heavy (700). Renamed 17 Dec 2026: `text-body-bold` → `text-body-heavy`,
`text-body-lg-bold` → `text-body-lg-demi`, `text-body-lead-bold` →
`text-body-lead-demi`, `text-caption-bold` → `text-caption-heavy`.

A `<strong>` in running text is its step's bold pair, the cell above, whole:
Demi at Body Large and Body Lead, with their 3% tracking (`globals.css` keys
the tracking by the prose block's `text-body-lg` / `text-body-lead` class), and
Heavy in a table cell. Without the tracking an inline bold was 600 at 1%, a
combination no cell defines.

### 2.5 Italic and case

`text-body-italic` and `text-caption-italic` are the two italic cells (Body/Base/Italic,
Body/Caption/Italic: line height and tracking differ from their steps); the
element adds `italic`. `text-display-quote` is italic by design; its element
adds `italic`. `text-overline` and `text-button` are set in capitals; the element
adds `uppercase`. The kit serves no Futura PT italics: italic body copy is a
synthesised oblique until it does.

### 2.6 How type scales

Size and line height multiply by `--nid-tile-scale` (a home tile, the menu
drawer: STAGE-0-NOTES §24, §173) and `--nid-text-scale` (the Accessibility
panel's text size, 87.5–150%: §97). The statement stops at 125% and has its own
fit factor (§107, §128). Tracking is in `em` and scales by itself. No component
sets `font-size`, `line-height`, `letter-spacing` or `font-weight`.

## 3. Space

The scale, Figma's Spacing collection, as Tailwind's 4px multiplier:

| px | 0 | 2 | 4 | 8 | 12 | 16 | 24 | 32 | 48 | 56 | 64 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| step | 0 | 0.5 | 1 | 2 | 3 | 4 | 6 | 8 | 12 | 14 | 16 |

`p-6` is 24px. Any spacing utility (`p` `m` `gap` `space` `inset` `top` `scroll-m` …)
takes a step of the scale, negative too, or one of these names:

| Name | Value | For |
|---|---|---|
| `margin` | the page margin | |
| `gutter` | the column gap | |
| `rowgutter` | the row gap | |
| `under-rule` | 6 (step 1.5) | Under a link row's text: 8 less the 2px rule, so the row stays 40 |
| `under-hairline` | 7 (step 1.75) | Under a hairline row's text: 8 less the 1px rule |
| `strip-gap` | row gap × 1.5 | Above the closing pattern strip |
| `band` | row gap × 3 | The spacer above the "More in" band (§205) |
| `page-end` | row gap × 4 | The spacer above the footer (§204) |
| `header-offset` | header + row gap | Where an anchor stops under the sticky header |
| `tile-avatar-overlap` | 40 × tile scale | How far roster avatars overlap |
| `tile-avatar-overlap-sm` | 30 × tile scale | Once spread |

Off-scale values found on 17 Dec 2026 were snapped to the nearest step, ties
up: 6 → 8, 10 → 12, 20 → 24, 30 → 32 (STAGE-0-NOTES §207 lists each).

Inside a home tile and the menu drawer, `--spacing` is 4px × the tile scale
(STAGE-0-NOTES §24, §174), so every step, and every named space that is a step
(`under-rule`, `under-hairline`), scales with the tile. The grid's spaces do not.

## 4. Sizes

A fixed dimension (width, height, size, min/max, basis) is never a spacing step:
it is named by what it is, value unchanged from the board. `size-icon`,
`h-header`, `min-h-row`, `max-w-panel-a11y`. Full-width and intrinsic keywords
(`full`, `auto`, `fit`, `min`, `max`, `screen`, `0`) stay.

**In a tile, a size scales unless it is fixed.** A px size is written into its
utility as a multiple of `--spacing` (`size-control` is `calc(var(--spacing) * 8)`),
exactly as the numeric class it replaced (`size-8`) was, so inside a home tile or
the menu drawer it grows and shrinks with everything round it. The ones marked
*fixed* below replaced an arbitrary px value, which never scaled, and stay put.
`--nid-size-*` in `:root` is always the unscaled value. The swatch marks the
scaling ones.

| Name | Value | For |
|---|---|---|
| `rule` | 2px | A 2px bar: the quote bar, a short underline |
| `rule-row` | 8px | An empty row that carries a bottom rule |
| `rule-short` | 112px | The link list's short underline |
| `rule-row-lg` | 32px | The KMC tile's closing rule row |
| `turn-depth` | 1000px, fixed | The perspective a media card turns over in (§146) |
| `chip` | 40px | A colour chip on the swatch |
| `dot` | 8px | The view switcher's square |
| `icon-xs` | 16px | Small glyphs: a row's arrow, sun and moon, plus and minus |
| `icon-sm` | 20px | Header icons, social icons, play and pause |
| `icon` | 24px | The standard icon |
| `icon-lg` | 32px | The Accessibility panel's option icons |
| `control-sm` | 24px | A round icon control's box |
| `control-header` | 28px | Header icon buttons and pills |
| `control` | 32px | An icon button; a link row's minimum height |
| `control-lg` | 40px | The video play button |
| `control-xl` | 48px | A theme menu row |
| `arrow-row` | 40px | The tile arrow row, open |
| `bar` | 56px | The drawer's and the slide viewer's top bars |
| `header` | 60 desktop–tablet / 50 phone | The sticky header's height |
| `strip` | 48px, fixed | The closing pattern strip |
| `avatar-xs` · `avatar-sm` · `avatar-md` | 24 · 48 · 56px | Byline, quote tile, media card author |
| `thumb-sm` · `thumb-md` · `thumb` · `thumb-lg` | 64 · 72 · 80 · 120px | Archive, news, award thumbnails |
| `portrait` | 144px | A person card's portrait |
| `row-sm` · `row` · `row-lg` | 80 · 96 · 136px | Archive and award rows; an Accessibility option |
| `media-min` | 160px | The least height a tile's photograph keeps |
| `year-column` | 132px | An archive row's year column on a desktop |
| `title-min` | 150px, fixed | A page title row from 2 columns |
| `theme-motif` · `theme-title` | 282 · 330px, fixed | A Themes card's motif and title cells on a desktop (`basis-*`) |
| `panel-theme` · `panel-theme-max` | 284 · 568px (max fixed) | The theme menu |
| `panel-a11y` | 352px | The Accessibility popover's width |
| `panel-viewport` | 100vw − 32px | A popover's widest on a phone |
| `wordmark-w` × `wordmark-h` | 213 × 29.5834px, fixed | The NID wordmark |
| `wordmark-mark-w` × `wordmark-mark-h` | 32 × 25.2774px, fixed | The mark alone |
| `line` · `cap` · `cap-fallback` | 1lh · 1cap · 0.67em | One line; a cap height |
| `link-row` | max(Heading/5's line, the icon) + 16 | One full-width Cta row |
| `tile-thumb` · `tile-thumb-flip` | 64 · 66 × tile scale | Thumbnails in a home tile |
| `tile-avatar` | 76 × tile scale | A roster avatar |
| `tile-spine` | 28 × tile scale | A KMC book spine |
| `menu-panel` | 400 × tile scale | The menu drawer's widest |

Containers (`max-w-*`): `shell` (the 1440 cap, fluid below), `content` (the
artboard's content width), `measure` (684px, a standfirst's longest line).

## 5. Radius

Square is the default. `rounded-none` · `chip` 4 · `card` 8 · `panel` 12 ·
`pill` 24 · `circle` 9999 · `hero` 64 (one corner of one image per page,
`rounded-tl-hero`) · `arch` 50% (the Campuses tile, a semicircle at any size,
§28). Bare `rounded` and `rounded-full` are not allowed: `rounded-circle`.

## 6. Strokes

Widths: **0, 1 (hairline), 2 (rule)**: `border`, `border-2`, `ring-1`, `ring-2`,
`outline-2`. Focus offsets: **1 (tight), 2 (default), 12 (detached)**:
`outline-offset-1|2|12`. In CSS: `--nid-stroke-*`, `--nid-focus-offset-*`.

## 7. Shadows

`shadow-avatar` (the roster's lift) and `shadow-panel` (popovers). Both are
`neutral-650` at alpha 10.

## 8. Blur

`backdrop-blur-header` (16px, the scrolled header) and `step-1`…`step-4`
(1, 2, 4, 8px), the progressive blur under a tile caption. PhotoScrim draws that
blur and its gradient with five utilities in `globals.css`, `scrim-blur-1`…`4`
and `scrim-shade`, built from these and from `photo/scrim` at alpha 60 and 80.

## 9. Motion

Hover is a colour change at `duration-fast` with the default easing, and never a
transform (CLAUDE.md, Icons and motion). A bare `transition-colors` is already
that. Every animation is gated on `prefers-reduced-motion`.

| Duration | ms | Class | For |
|---|---|---|---|
| `instant` | 1 | CSS only | A step that must still run: the weave's failsafe opening |
| `type-char` | 32 | script | One character of a typed quote |
| `sheen-follow` | 90 | script | How fast the sheen follows a tilt: smooths the sensor's noise |
| `ring-step` | 100 | CSS + script | A motif ring starts this long after the one inside it |
| `fast` | 150 | `duration-fast` | Every hover |
| `medium` | 300 | `duration-medium` | The drawer's slide; the video controls' fade |
| `slow` | 400 | `duration-slow` | The tile arrow's reveal; the roster's spread |
| `flip-half` | 200 | script | Each half of a media card's turn |
| `sheen-delay` | 300 | CSS only | The disc's sheen waits this long |
| `pattern-step` | 380 | CSS only | One frame of a craft unit's shimmer |
| `weave-across` | 500 | script | The weave's lean across the viewport, left to right |
| `shuffle-loop` | 600 | CSS + script | One loop of a motif's hover shuffle |
| `settle` | 1300 | CSS + script | A motif settling on load |
| `weave-down` | 1400 | script | The weave's sweep down the viewport, top to bottom |
| `unroll` | 1800 | CSS + script | The closing pattern strip |
| `sheen` | 2000 | CSS only | The disc's sheen |
| `pulse` | 2000 | CSS only | One beat of the pending pulse |
| `failsafe` | 3000 | CSS only | Anything an entrance hid is shown by now |
| `sheen-settle` | 4000 | script | How fast the sheen's resting angle follows the way the phone is held |

Easings (`ease-*`): `in-out` (the default), `out` (arriving), `in` (leaving),
`reveal`, `sheen`, `shuffle`, `unroll`, `pulse`. Animations (`animate-*`):
`spine-in`, `spine-failsafe`, `pending`.

Script that moves, places or measures something reads its values from
`src/lib/system.ts`, which reads `design-system.json`: `durationMs`/`durationS`
and `easing` for motion (the media card's turn, the weave's timing, the typed
quote, the sheen's smoothing), `size`/`sizePx` and `space(step)` for geometry
(the Accessibility panel's width, edge and gap). A raw `cubic-bezier(`,
`perspective(`, or a style property set to a literal (`el.style.zIndex = "1"`)
fails the lint; a script that raises or lowers something toggles a class
(`z-raised`).

What stays in a component is a threshold, not a style: when a quote or the
sheen counts as in view (60% visible), the sheen's tilt angles, a swipe's
distance, the statement's fit floor. Nothing is drawn at those values.

## 10. Layers

The only `z-index` values: `z-behind` −1 (under its parent's own content, in an
isolated parent: the disc's sheen) · `z-base` 0 · `z-raised` 10 · `z-float` 20 ·
`z-marker` 30 (dev markers) · `z-header` 40 · `z-overlay` 50 · `z-skip` 60.

## 11. Aspect ratios

`aspect-photo` 4/3 · `video` 16/9 · `wide` 2/1 · `panorama` 2.2/1 · `strip` 4/1 ·
`figure` 684/430 · `figure-wide` 684/330 · `work` 1038/597. `aspect-square` stays.

## 12. Breakpoints and grid

`tablet` 668 · `laptop` 1024 · `desktop` 1280, phone below; each is where its
range starts, not the artboard it is drawn at (STAGE-0-NOTES §21). The grid
(columns, margin, gutter, row gap, shell) is NID-CONTEXT §5.

## 13. What a component may write

- **Colour**: a semantic token, with a `/N` alpha step.
- **Type**: one `text-<step>[-<weight>]`, plus `italic`, `uppercase`, alignment,
  wrapping and truncation keywords.
- **Space**: a step of the scale or a named space. **Size**: a named size or a keyword.
- **Everything else**: the named tokens above.
- **Arbitrary values** (`[...]`) only when the value is built from tokens: a
  `var(--…)`, a `calc()` of them, `repeat(var(--nid-rows), minmax(0, 1fr))`. A
  digit with a unit inside brackets is a loose value.
- **Inline `style`** only to set a custom property (`style={{ "--nid-focal": … }}`),
  for a value that comes from content or JavaScript. Never a CSS property.
- **From script**: a value measured at runtime (a panel placed under its
  trigger), a custom property, or a class toggled. Any fixed value it uses is a
  token read through `src/lib/system.ts` (§9).

## 14. What CSS may write

`globals.css` and `faculty-fields.css` hold behaviour (keyframes, masks,
container queries, the theme script's selectors), never a token. A raw length,
duration, colour or easing there is only ever the value of a custom property,
which names it: a system token, or, for geometry that belongs to one drawing
(the shuffle's 2px step, the strip's 96px glide), a local property declared once
in that drawing's own rule. Percentages (keyframe offsets, gradient stops, translate) are
geometry and stay. A mask's `black`/`transparent` is its opacity, not a colour.

## 15. Exceptions

- **The static-content markers** (STAGE-0-NOTES §119): `red` and a few sizes,
  named as custom properties in their own block, deleted with it.
- **The swatch and foundations pages** may name primitives.
- **SVG geometry** (a `viewBox`, path data, a motif's cell sizes) is drawing,
  not styling.

## 16. Adding a token

1. Check it is not already here under another name: the swatch shows them all.
2. Add it to its family in `generate.py`, with a one-line note on what it is for.
3. `npm run generate:tokens`; the swatch shows it, the lint allows it.
4. If it came from the board, say which section; if not, it is front-end: list it in §17.

## 17. Figma follow-up

Front-end tokens the Figma file does not have yet. `design-system.json` marks
them `fe: true`.

- The `neutral` ramp, and `text/on-photo`, `icon/on-photo`, `photo/scrim` on it.
- The alpha scale (Figma has none: its fills set opacity per layer).
- A text style per step × weight (113): Figma has 25 styles.
- `Home/Statement` as a text style (55/55, −3%).
- The size, radius (`chip`, `card`, `panel`, `arch`), stroke, shadow, blur,
  motion, layer and aspect families: Figma has Spacing and one radius.
