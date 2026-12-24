# NID website — front-end

React/Next.js implementation of the National Institute of Design site. Large, mostly
editorial: ~110 pages, ~500 sections. A separate developer owns the CMS and APIs.

**Stack:** Next.js 16 (App Router) · React 19 · TypeScript strict · Tailwind CSS v4 ·
next-intl · Node 24 (`.nvmrc` pins `24.19.0`; Node 20 is past EOL)

---

## Source of truth

Design decisions are not in this file. They are in `design/`, and that is what to read:

| Read | When |
|---|---|
| `design/NID-CONTEXT.md` | Anything about theming (§3), the grid (§5), type (§6), a component's spec (§7), the content model (§8), or the traps (§14). Start here. |
| `design/SYSTEM.md` | Which token to use for anything: colour, type × weight, space, sizes, radius, strokes, shadows, blur, motion, layers, aspect ratios. The standard every class is checked against. |
| `design/tokens/tokens.json` | You need a token value programmatically. |
| `design/tokens/content-model.ts` | You are typing a page, section or link. **This is the contract with the backend — never edit it unilaterally.** |
| `design/tokens/sitemap.json` | Routes, menu tree, footer. |

The Tailwind configuration is `src/styles/system.css`, **generated** by `design/generate.py` and imported by `globals.css` (Tailwind v4; do not recreate `tailwind.config.ts`, and do not add an `@theme` block to `globals.css`). It resets every Tailwind scale, so a class that is not a token does not exist.

`docs/STAGE-0-NOTES.md` records deliberate deviations from the design file. Read it before
concluding something is a bug. `docs/DEVELOPER-MANUAL.md` is the how-to — setup, the daily
commands, the recipes, and a troubleshooting table for errors that look like something they
are not.

---

## Rules that break things silently

These fail without an error. Most have already gone wrong once.

**The system** (`design/SYSTEM.md`, STAGE-0-NOTES §207)
- **Every value is a token.** A class names a token (`p-6`, `size-icon`, `rounded-card`, `z-header`, `duration-medium`); an arbitrary value (`[...]`) only combines tokens; an inline `style` only sets a `--custom-property`; CSS writes a raw length, duration, colour or easing only as the value of a named custom property. `scripts/lint-styles.mjs` (in `npm run lint`) fails on anything else. A new value is a new token in `generate.py`, never a one-off.
- **Inside a home tile or the menu drawer a size scales with the tile** (`--spacing` is 4px × the tile scale there), as the numeric class it replaced did. A size that must not scale is listed in `FIXED_SIZES`. Getting this wrong grows or shrinks the drawer by a pixel or two and nothing errors (§207).
- **`text-body-bold` is 800 now.** The weights take Futura PT's names (Heavy 700, Bold 800); the old 700 cell is `text-body-heavy`. The old class is still valid, so the lint cannot catch it.
- Script that moves, places or measures reads `src/lib/system.ts` (`durationMs`, `durationS`, `easing`, `size`, `sizePx`, `space`), never a literal: no raw `cubic-bezier(`, no `el.style.zIndex = "1"` (toggle a class). Only thresholds (in-view ratio, tilt angles, swipe distance) stay in a component (SYSTEM.md §9).
- Write `backdrop-filter` alone in CSS: next to `-webkit-backdrop-filter`, Lightning CSS keeps only the last, and Chrome drew no blur (§207).

**Colour**
- A component may only ever name a **layer-2 semantic token** — `text-text-primary`, `bg-surface-raised`, `border-border-subtle`.
- Never a primitive (`--nid-primary-650`, `bg-primary-650`) — hard-codes the appearance and inverts wrongly in dark mode. Primitives are foundations-pages only.
- Never a literal hex in `src/` — **including inside a comment**. Breaks all twenty theme × appearance states at once. `scripts/lint-tokens.mjs` matches raw file text and does not parse code, so a hex written in a comment fails `npm run lint` exactly like one in a class name.
- Only `accent/primary` clears 3:1. `accent/secondary|tertiary|quaternary|pentenary` are decorative — never for an icon/graphic that carries meaning.
- `text/quaternary` and `icon/quaternary` are **intentionally below WCAG AA**, same value in light and dark. Not a bug.

**Type**
- Font-size/line-height declared in exactly one place per style. Use `text-*` utilities (`text-h2`, `text-body`, `text-display-quote`), with a weight as `text-<step>-<weight>` (`text-h6-medium`, `text-body-demi`); there is no `font-<weight>` class. A component setting its own `font-size` has opted out of the responsive scale.
- `letter-spacing` values are `em`, never `%` — percentages are invalid and get dropped.

**Layout**
- A page is **one grid**. Use `PageGrid` + `GridItem`. Do not nest per-section flex containers, or a second `PageGrid` inside a `GridItem` — either doubles the shell margin (caught once by measuring, see STAGE-0-NOTES §6). A section that must place a cell by row (a utility slot) is a `GridItem subgrid`: it shares the page's column tracks and adds no margin or gutter (STAGE-0-NOTES §33). `subgrid` composes with `span` rather than replacing it — a subgrid item still says how many tracks it takes, and they nest, which is how the feature card puts its photo and text on real columns (§40).
- Never `grid-column: span min(2, var(--nid-grid-columns))` — `span` needs an integer literal, `min()` there is dropped and every span becomes 1. `GridItem` handles this.
- Columns drop right-to-left; nothing is ever reordered. Four breakpoints only: `tablet` **668** · `laptop` 1024 · `desktop` 1280 — no `sm`/`md`/`lg`.
- A range's **start** is not its **artboard width**. `tablet` starts at 668 but is drawn at 768; `desktop` starts at 1280 but is drawn at 1440. `GRID["minViewport"]` is the former, `GRID["referenceWidth"]` the latter — don't collapse them (STAGE-0-NOTES §21). The 1-column layout is for phones only; it used to claim everything below 768.
- The space between blocks is `Spacer`, an empty full-width row, so blocks stand two row gaps apart (48px on a desktop; STAGE-0-NOTES §163, §167). It follows the title row (placed after its utility slot), comes before every section and the sibling band (`SectionRenderer` and `SiblingBand` draw it; the band's is `size="band"`, three row gaps tall, 120px above it on a desktop, and its title is `text-h4` and its links `text-h6`, STAGE-0-NOTES §205), and before the footer (`Footer` draws it as `size="pageEnd"`, four row gaps tall, so the page's last block stands six gaps, 144px on a desktop, above the footer; STAGE-0-NOTES §204). A spacer right after another is hidden, so they never stack. The 24px `Separator` that made sections 72px apart is gone. Each section starts a new row because `SectionRenderer` wraps it in a full-width subgrid; a section drawn by hand must start its own row the same way, or its cells flow into the section above. A utility slot (the page's, or a section's links) sits in the last column of the title row at 3–4 columns and leaves the row below that.
- A page's main content is `<Main>` (`src/components/spine/Main.tsx`), never a bare `<main>`. `<Main>` carries the id the skip link jumps to; a bare one leaves the skip link landing nowhere on that page (STAGE-0-NOTES §98).
- **The footer is the contentinfo, outside `<Main>`.** A page with the site footer renders `<GridItem as={Main} span={4} subgrid>` and `<Footer />` as siblings inside the one `PageGrid`, with the page's surface on a plain wrapper around them. A `<footer>` nested in `<main>` is not a contentinfo landmark, and nothing visible says so (STAGE-0-NOTES §107).
- `--nid-grid-shell-width` is `1440px` — the shell's **cap**, not its width. Below 1440 the shell is fluid (viewport minus the page margin), so the token over-reports it; measure a real `[data-nid-shell]` element's rect instead (STAGE-0-NOTES §5, §19). It is declared once in `:root` and never in a media query.

**Content**
- `Section.type` is a closed set of six: `text` `links` `cards` `files` `rail` `mosaic`. Before adding a seventh, check whether it's `text` with a different field filled.
- The front end **refuses to render a section with no content** — an empty scaffold reads as neglect, not brevity.
- `Link.label` never contains an arrow character; arrows are icons in their own slot.
- **Every page has exactly one `<h1>`** — the home page's is its position statement. A page with none gives a screen reader no title to jump to (STAGE-0-NOTES §107; `npm run verify:a11y` checks every built page).
- A back-nav link names its destination ("About NID"), never "Back".
- When `groupBy` is set, the data arrives already grouped — do not sort a flat list into buckets on the client.
- Page content reaches a page through `getPage()` (or its sibling loaders) in `src/lib/content/` and nowhere else. Nothing outside that directory imports a fixture; `npm run lint` enforces it. Page prose lives in the fixture (it is CMS content), `messages/*.json` holds UI strings only.
- **In a LIVE build, and when its pages refresh at runtime, content the CMS owns comes only from the CMS** (STAGE-0-NOTES §127, §133). A page in `PAGE_CONFIG` (`page-config.ts`) is CMS-owned: whatever its document does not send — a section, hero, standfirst, contacts, key-info row (fact rows are its `facts`, §137), list item, footer unit — is not shown, and no fixture or static copy fills in (`cms-only.ts` removes it). The fixture is the board's skeleton and the FIXTURE build's content, never a LIVE fallback. Never add a per-unit fallback.
- A unit with **no CMS source yet** (a fixture-only page, a field the CMS does not have) may stay static in LIVE, but only marked through markStatic and listed in §127's "waiting for a CMS source", so it is a backend ask and not a silent exception. Links to built pages that the CMS does not list (a section's page links, Regulatory's band) are front-end structure: marked "structure", counted under NAV. A "More in…" band or side menu is the CMS header menu's rows, whole, in menu order, under its labels; the campus pages' band is the `campuses` document's list (STAGE-0-NOTES §187). A back link is the page the visitor came from, else the document's `parent` (the CMS's), else the route's hard-coded `backFallback`, marked (STAGE-0-NOTES §186).

**Icons and motion**
- Icons use `currentColor` and `aria-hidden="true"` — an icon with its own fill ignores its parent (a day in Figma).
- Hover states are colour changes, `150ms ease`, and never a transform. The one sanctioned exception is the linked-tile arrow reveal — a hidden arrow slot that opens by height on hover, gated behind `motion-safe:`, so under reduced motion it still appears, instantly. It is one component, `TileArrowRow`, used by every tile that shows an arrow (the workshop cards, the photo cards, KMC); never draw a tile's arrow by hand (STAGE-0-NOTES §152). The portrait tiles and Young Designers show theirs only where nothing hovers, never on hover (`touchOnly`, §156, §157). The second is the stream motifs' shuffle: on hover a pattern unit's squares slide round a small loop and come back to where they began, also gated on reduced motion (STAGE-0-NOTES §122).
- The theme swap is instant — no cross-fade, 65 custom properties change at once and it judders.
- Menu titles are **not links**, nothing in the menu is underlined in any state. Gate animated patterns behind `prefers-reduced-motion`.

**Rendering**
- **Prerendered at build, refreshed by ISR in LIVE** (STAGE-0-NOTES §133). Every route is prerendered; a LIVE build's pages refresh from the CMS every `CMS_REVALIDATE_SECONDS` (default 300; `off` is the emergency switch) and after the CMS webhook (`/api/revalidate`, §210): the edited record's own page on its next load, through a marker only that page reads, and every other page within seconds, in the background (never `{ expire: 0 }` on a content tag, or on a marker many pages read, and never `dynamicParams = false` on a CMS route). CMS data reaches a page only through `client.ts`'s `cmsCached`, and **every render must call it itself**: a memo outside its `load` makes later pages in a build worker record no tags or revalidate time, so they never refresh (the build summary fails on it). Per-render loader state is `renderMemo` (`render-memo.ts`), never a module-level `let`. Every cache key carries the per-build `NID_CMS_CACHE_KEY` from `scripts/with-cms-cache.mjs`, so no build reads an earlier build's cache. Do not call `cookies()`/`headers()` in a layout — it makes every route `ƒ`. The theme comes from the inline `<head>` script.
- `src/styles/themes.css`, `src/styles/system.css` and `src/lib/design-system.json` are **generated** by `design/generate.py`. The four Stage 0 corrections are folded into it (STAGE-0-NOTES §1) — any *new* edit still needs the same treatment, or the next regeneration reverts it silently.
- **A build is FIXTURE, LIVE or it fails, never a fourth thing** (`src/lib/api/build-mode.ts`). `CMS_API_URL` unset means FIXTURE, with a banner; production refuses it. Set means LIVE, and it fails only when the CMS can't be reached or answers with an error after the retries (timeout, network error, 5xx), or a response breaks the contract (an `is…Response` guard, a paging total). **A 404 on a CMS-owned page's document means "not published"** (the backend serves a document only while it is PUBLISHED, not deleted, not expired), as does a document with no title: the page is a `notFound()`, every link to it is withdrawn (`publishedIndex()`, `published.ts`), the build summary lists it under UNPUBLISHED, and the build passes. A 404 on a list endpoint, the chrome (home/menu, site-config) or a record a list names still fails the build. **Content is never counted**: fewer sections, items or links is an editor's decision, not an outage, and builds as sent (STAGE-0-NOTES §126 removed the floors; don't bring one back). Before 24 Sep 2026 a LIVE build that lost the CMS shipped a fraction of the site with exit 0 (§65). **At runtime** (`next start` refreshing a LIVE build, `liveRuntime()`): a 404 is `notFound()`; a timeout, 5xx, 429 or contract break throws `CmsUnavailable`, logs `[cms] runtime: …`, and Next keeps serving the last good page. Never a fixture, never an empty page. An unpublish is the webhook's `status` event, which revalidates the published index every page reads, so its links go everywhere.
- **Deployed as a normal server build** (Vercel today, NID's own server at launch) — no static export, no `basePath`, no `trailingSlash`. ISR needs **one** long-running `next start` process with a writable `.next`: no pm2 cluster, no multiple containers, unless a shared `cacheHandler` is added (DEVELOPER-MANUAL, §133). The GitHub Pages deploy is gone (STAGE-0-NOTES §53); don't reintroduce `output: "export"`, it can't run `src/proxy.ts`. Anything keyed by route still goes through `normalise()` in `src/lib/nav-trail.ts`, which strips a trailing slash — skipping it once left the back link missing site-wide on the deployed site while dev looked fine (§49).
- **There is no `src/app/layout.tsx`.** `[locale]/layout.tsx` is the real root layout — `next/root-params` stops walking at the first layout module, so a wrapping layout above `[locale]` hides the param. `app/not-found.tsx` needs its own `<html>`; both share `head-shell.tsx`'s `HeadShell`. Exception: the global not-found can't run `THEME_SCRIPT` at all (STAGE-0-NOTES §4).

**Comments and workspace hygiene**
- **Write only important, high-signal comments.** Do not write narrative essays, AI session journals, design tool debates, or changelogs inside code. Document non-obvious *why*, not obvious *what*.
- **Length is not the test.** A comment that records a measurement, a rejected alternative, or a silent-failure trap is high-signal however long it runs — those are the ones that stop the same bug being reintroduced. Deleting them to shorten a file is how a fix gets undone by the next person who reads only the code.
- **Cite the design doc, not the tool.** Reference `NID-CONTEXT.md §7.1` or `STAGE-0-NOTES §27` rather than a raw Figma node ID (`4641:354567`) or an internal frame name — sections survive re-exports, node IDs do not. Keep the measurement itself: a number nobody can re-derive is exactly what needs explaining.
- **Always clean up temporary files before finishing.** Remove scratch files, test scripts, one-off CLI outputs, and debug logs. Do not leave untracked scratch directories or intermediate junk in the repo.
- **Remove superseded and duplicate code.** When refactoring or replacing components, delete the old files and update call sites rather than leaving dead duplicates behind.

---

## Commands

```
npm run dev              # dev server
npm run build            # [locale] routes must be ○ or ● (static/SSG), never ƒ (dynamic) — the summary
                         #   fails on one; /api/revalidate is the one ƒ route;
                         #   ends with a build summary box (mode, documents, retries)
npm run lint             # eslint + scripts/lint-tokens.mjs (no-literal-hex rule)
                         #   + scripts/lint-styles.mjs (every class, style and CSS value a token)
                         #   + scripts/lint-fixtures.mjs (no fixture import outside src/lib/content/)
npm run generate:tokens  # design/generate.py + copies outputs into src/ — use this,
                         #   not `python3 design/generate.py` directly, or the src/ copy
                         #   goes stale and nothing else notices
npm run verify:parity    # fast, no-browser: design/tokens/* byte-matches its src/ copy
npm run verify:tokens    # 727 assertions: 620 semantic + 20 quote-contrast + scoped-theme + grid + type
                         #   (runs verify:parity first, fails fast if that drifts)
npm run verify:fonts     # every font family (Typekit + body face) loads + Bodoni opsz
npm run verify:design    # re-checks design/tokens/ itself (python3 design/verify.py)
npm run verify:a11y      # FIXTURE build → one <h1> per page, one contentinfo, no "See more"
                         #   clamp hiding lines, the Accessibility panel by keyboard
npm run screenshot       # FIXTURE build on purpose (the boards are the fixtures) →
                         #   docs/screenshots/<page>-{1440,1024,768,390}.png
npm run screenshot:live  # LIVE build → docs/screenshots/live/, the CMS's own article
npx tsc --noEmit
```

`/en` and `/en/swatch` build as `●` (SSG via `generateStaticParams`) — the static category
for a parameterized route, same as `○`. Run `verify:tokens` before committing anything
that touches `themes.css`, `system.css`, `globals.css`, `PageGrid`, or `GridItem`. `/en/swatch` is the
fastest way to see whether a token change was correct.
Run `verify:a11y` (15–20 min: ~400 page loads, one by one) only when a change touches headings, `Main`/`Footer` placement, clamped prose (line-clamp, line height, letter spacing, body face, text sizes) or the Accessibility panel, and before a release — not for docs, comments, fixtures without headings, tokens or motion.

---

## Commits

Conventional Commits 1.0: `<type>(<optional scope>): <summary>`. Lowercase type, imperative
summary, no full stop, header under 100 characters. Keep the `(§n)` at the end when a
STAGE-0-NOTES section goes with it. `.githooks/commit-msg` rejects anything else (npm's
`prepare` sets `core.hooksPath`; DEVELOPER-MANUAL §11).

| Type | For |
|---|---|
| `feat` | something a visitor or editor can see or do that is new |
| `fix` | a bug, or behaviour that was wrong |
| `perf` | faster, same behaviour |
| `refactor` | code changed, behaviour the same |
| `style` | formatting only, no code meaning changed |
| `docs` | docs and comments only |
| `test` | tests and verify scripts |
| `build` | dependencies, Next/Tailwind config, the build |
| `ci` | deploy and CI settings |
| `chore` | anything else (tooling, clean-up, generated files) |
| `revert` | `revert: <header of the reverted commit>` |

```
feat(home): Study at NID rows from the CMS (§202)
fix(nav): back links always name the page above (§209)
chore: remove stale worktrees
```

- A breaking change (a changed backend contract, a removed route): `!` after the type, and a `BREAKING CHANGE:` footer.
- Scopes are optional, only where they help: any lowercase word (letters, digits, hyphens), for example `home` `cms` `nav` `people` `programmes` `i18n` `a11y` `tokens` `deps`.
- Git's own merge commits (`Merge pull request #…`, `Merge origin/main into …`) and `fixup!`/`squash!` stay as git writes them.
- Branch names take the same types (`feat/…`, `fix/…`, `chore/…`); pull request titles take the same format.
- Commits before 23 Dec 2026 are not rewritten; the six without a prefix stay as they are.

---

## Fonts

Primary (`futura-pt`, 300–800) and secondary (`bodoni-pt-variable`, 400–800 variable, roman +
italic) are Adobe Typekit kit `svx1oks`, loaded via one `<link>` in `HeadShell` — not
`next/font`. **The body face is Futura PT too, since 14 Dec 2026** (`futura-pt` at
300/400/600/700, STAGE-0-NOTES §161; Tonos before it, design/NID-CONTEXT.md §6.4). The kit
serves **no Futura PT italics**, so an `<em>` in body copy is a synthesised oblique until the
kit adds them. It's a single-place swap: `BODY_FACE` at the
top of `design/generate.py` drives `themes.css`, `tokens.json`, and the generated
`design/tokens/font-manifest.json`, which `HeadShell` and `scripts/verify-fonts.mjs` both
read at runtime — no family name, stylesheet URL, or preconnect hardcoded in either. See
`docs/STAGE-0-NOTES.md` §11 for the mapping and a demonstrated swap (to a throwaway
family, while Merriweather Sans briefly stood in for Tonos).

**Confirmed** (`npm run verify:fonts`): Heavy reads 700, Bold reads 800 — not shifted.
`bodoni-pt-variable` has a working `opsz` axis. All four Tonos weights are real,
separately-loaded `@font-face` cuts, not a font-matching fallback illusion — verified by
loading each one explicitly and inspecting `document.fonts`, not `document.fonts.check()`
(which would report success via nearest-weight substitution even for a missing cut).
Fonts loaded fine here; if they don't load elsewhere, it's the kit's domain allowlist, not
the code — "don't substitute a Google font" means don't silently swap a failing Typekit
face for a lookalike, not that Google/OFL fonts are banned generally.

---

## Build order

Stage 0 foundations ✅ · **Stage 1 spine** (CTA, Icon Button, Header, Footer, `type=text`,
`type=links`) · Stage 2 cards · Stage 3 people · Stage 4 documents · Stage 5 news.

`NID-CONTEXT.md` §15 has the reasoning. News and Events go last — they are the only
collections with continuous editorial churn.

## Locales

`next-intl` with a `[locale]` segment. `["en"]`, plus `"hi"` when the build sets
`NEXT_PUBLIC_HINDI=on` (STAGE-0-NOTES §136; off or unset is the English-only site). The URL
decides the language (`localeDetection: false`). Every CMS request carries `lang=<locale>`,
added once in `client.ts` from the render's `[locale]` root param (`src/lib/api/lang.ts`):
never hand-build `?lang=`, and code outside a render (`generateStaticParams`, a `cmsCached`
load) names the language explicitly — the root param throws inside `unstable_cache`. The
published index reads English only: publication is per page, not per language.
`messages/hi.json` must have exactly `en.json`'s keys (`npm run lint`). Devanagari renders
in the device's own face: no site face covers it (Futura PT, which sets body text too since
§161, nor Bodoni PT), and no web font is added (decided 14 Dec 2026, STAGE-0-NOTES §136). Before Hindi
ships: a `metadataBase`, so the hreflang alternates are absolute. The language switch is a
plain `<a>`, a full page load: a soft navigation across locales replaces `<html>` without
re-running the theme script (§136).

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
