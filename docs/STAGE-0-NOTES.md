# Stage 0 notes — deviations, fixes, and things the next session needs

This records what changed and why, so `design/generate.py` isn't run again without
folding these back in, and so nobody "fixes" a deliberate quirk later.

## 1. The four `themes.css` corrections — now folded into `generate.py`

`src/styles/themes.css` is a corrected copy of `design/tokens/themes.css`. **All four
edits below are folded into `generate.py`** (as of the commit that added this update) —
running it from fresh Figma extracts reproduces the correction automatically; nothing
needs re-applying by hand. Proven, not just asserted: `python3 design/generate.py` in a
scratch copy reproduced `src/styles/themes.css` **byte-identical**; running it for real
against `design/` made `design/tokens/themes.css` byte-identical to `src/styles/themes.css`
too, so the bundle and the app no longer diverge. `design/tokens/tokens.json` is untouched
by this (confirmed by diff) — the four edits are CSS-emit-only, as designed. `design/verify.py`
still passes 25/25, and `npm run verify:tokens` still passes (609/609 as of §11's body-face
work), after every regeneration.

The four edits, for reference (all in `design/generate.py`):

1. **Font families** (the `font families` block): swap the display
   names (`"Futura PT"`, `"Bodoni PT VF"`, `"Tonos"`) for the Typekit CSS family names
   (`"futura-pt"`, `"bodoni-pt-variable"`, `"tonos"`), add `--nid-font-primary-display`,
   fix Bodoni's fallback from `sans-serif` to `serif`, and add the ten `--nid-weight-*`
   tokens.
2. **Tracking `%` → `em`** (the `tracking_css()` helper, applied at `s["tracking"]`
   emission): every `--nid-type-*-tracking` value divided by 100 and suffixed `em`.
   **`tokens.json`'s own `tracking` field stays `%`** — it mirrors the Figma source; only
   the CSS-emit step converts, the same way `generate.py` already treats `size`/`lh` as
   px-only at emit time.
3. **`font-weight` per type class** (the `weight_var()`/`is_italic()` helpers, applied in
   the `.nid-*` class loop): one `font-weight` added to each of the 22 classes, plus
   `font-style: italic` on `.nid-display-quote`, `.nid-body-base-italic`,
   `.nid-body-caption-italic`. Primary and secondary styles map their Figma name directly
   (`"Heavy"` → `--nid-weight-heavy`, `"Subhead Italic"` → `--nid-weight-serif-subhead` +
   `font-style: italic`); body styles map onto the four `--nid-weight-body-*` tokens
   (§11) — `"Light"` → `-light`, `"Regular"`/`"Regular Italic"` → the base
   `--nid-weight-body`, `"SemiBold"` → `-semibold`, `"Bold"` → `-bold`. Verified against
   the corrected classes in `src/styles/themes.css` before writing the helper, not derived
   from assumption.
4. **Shell width token** (`generate.py`'s grid block): add `--nid-grid-shell-width`
   once, in the base `:root` block — it needs no per-breakpoint override. (It was first
   written as `calc(content-width + 2 * page-margin)`, which turned out to re-derive a
   *different* cap in every media query; it is now the flat `1440px` — see §19.)

## 2. Two hardcoded path fixes in `design/`

Both `design/verify.py` and `design/generate.py` hardcoded `ROOT = "/root/nid-context"` —
the environment they were authored in. Both now derive `ROOT` from
`Path(__file__).resolve().parent`, so they work from any checkout. `generate.py` matters
more: it's what regenerates `themes.css`, so it has to actually run for the §1 corrections
to ever be folded in — see §1 for the byte-identical proof, now that they are.

## 3. `[locale]` is the true root layout — there is no `src/app/layout.tsx`

next-intl's `next/root-params` support (default-on in Next 16.3+) detects root params by
walking the route's loader tree **until it hits the first layout module, then stops**.
An `app/layout.tsx` wrapping `[locale]` — even a pass-through — sits above `[locale]` in
that walk and is found first, so the walk returns before ever seeing the `locale` param:
`next/root-params` reports zero root params and `request.ts` crashes. Removing
`app/layout.tsx` entirely (so `[locale]/layout.tsx` is Next's actual root layout) fixes
it. `src/app/not-found.tsx` still needs its own `<html>` since there's nothing above it.
Both `<html>` trees share `src/app/head-shell.tsx`'s `HeadShell`/`THEME_SCRIPT` so they
can't diverge. `/en` builds as `●` (SSG via `generateStaticParams`) — the static category
for a parameterized route; `ƒ` (dynamic) would have been the failure to watch for.

## 4. Known limitation: the global not-found can flash the wrong theme

`src/app/not-found.tsx` is reached only when `[locale]/layout.tsx` itself throws
`notFound()` — an invalid or absent locale segment on a request the proxy's matcher
didn't rewrite (e.g. a path with a dot, like `/some-file.xyz`, which the matcher
deliberately excludes so it doesn't intercept static-asset requests). In that one case,
Next can't stream the response's real `<html>` as the initial document — the layout that
*defines* `<html>` is the very thing that failed — so it sends a generic bootstrap shell
(`<html id="__next_error__">`) and reconciles the real tree client-side. React never
executes a `<script>` tag reached by client-side reconciliation (confirmed via console:
*"Scripts inside React components are never executed when rendering on the client"*), so
`THEME_SCRIPT` genuinely cannot run on this path — no CPU-throttling trick fixes it,
because it isn't a timing problem. What still holds: the page resolves to a valid default
(Peacock/Light, via `themes.css`'s `:root` fallback) rather than rendering unstyled, and it
still shows its own content. `scripts/verify-tokens.mjs` asserts exactly that, and
documents why it can't assert more. Fixing this properly would mean giving the app a
non-dynamic root layout again, which reopens the `next/root-params` breakage in note 3 —
a real architectural tension, not an oversight. Revisit only if this path proves reachable
in normal (non-malicious, non-crawler) traffic; it requires a request that never comes
through valid locale-prefixed navigation.

## 5. Never read the shell's width from the token — measure the element

**Corrected in §19.** `--nid-grid-shell-width` used to be a `calc()`; it is now the plain
length `1440px`. The original wording of this note explained the `calc()` trap:
`getComputedStyle(el).getPropertyValue('--custom-prop')` returns a custom property's
*specified* value verbatim — custom properties are raw token streams, not resolved
values, so a `calc()` there is never reduced to a number. That is still true of custom
properties generally, so it is worth knowing; it is just no longer true of this token.

The conclusion is unchanged, and now rests on a simpler fact: **the token is the cap, not
the rendered width.** The shell only reaches 1440 at and above a 1440px viewport; below
that it is fluid, so reading the token over-reports the shell at every narrower viewport.
`EnvironmentReadout` and `GridProof` both measure a real `[data-nid-shell]` element's
`getBoundingClientRect()` instead.

The same applies to deriving the actual column width below 1440: at, say, 1280px the
shell has not hit its cap, so the real content box is narrower than the
`--nid-grid-content-width` token (which equals the *rendered* width only at the
breakpoint's reference viewport). `GridProof` derives content width from the measured
shell rect, not from the token.

## 6. A page is one grid — don't nest `PageGrid`

Caught by measuring, not eyeballing: an early draft of the swatch page wrapped the
grid-proof section's content in its own `<PageGrid>`, nested inside a `<GridItem>` of the
page's outer `<PageGrid>`. That doubled the shell's `px-margin` (column 1 measured at
48px, not 24). `GridProofCells` now returns flat `GridItem` siblings, placed directly in
the swatch page's single top-level `PageGrid` — exactly the "one grid" rule in
`CLAUDE.md`.

## 7. The type scale has 22 styles, not 23

`design/verify.py` asserts `22`, and `design/tokens/tokens.json → typography.styles` has
22 keys. `NID-CONTEXT.md`'s own build-brief reference to "23 Figma styles" doesn't match
its source data; the swatch page's type specimen renders all 22.

## 8. `next lint` is removed in Next 16

`"lint"` runs `eslint .` directly (plus `scripts/lint-tokens.mjs`), not `next lint`.

## 9. Node version

`.nvmrc` pins `24.19.0` ("Krypton"), the current LTS — Node 20 reached end-of-life
2026-03-24. Confirmed clean against all three pinned dependencies: `next@16.3.2`
(`engines: >=20.9.0`), `@playwright/test@1.62.1` (`>=20`), `next-intl@4.13.7` (no upper
bound).

## 10. Fonts loaded fine here — still confirm the kit's domain allowlist

`scripts/verify-fonts.mjs` passed both Typekit families (futura-pt, bodoni-pt-variable)
and detected a working `opsz` axis on `bodoni-pt-variable` in this build/test
environment, so kit `svx1oks` was not domain-locked against this machine's network. That
doesn't guarantee every environment (CI runners, corporate networks) can reach
`use.typekit.net` the same way — if fonts don't load elsewhere, check the kit's
allowed-domains list before suspecting the code (CLAUDE.md §2.10).

**The `opsz` axis isn't bound anywhere in CSS — it's a one-off measurement, not a token.**
`scripts/verify-fonts.mjs` creates two throwaway `<span>`s with
`font-variation-settings: 'opsz' 8` and `'opsz' 60` purely to compare rendered glyph
widths and confirm the axis exists, then discards them. Nothing in `themes.css` or
`globals.css` sets `opsz`, so this is *not* a fifth edit needing folding into
`generate.py` — §1 above remains exactly four. Binding `opsz` to something real (e.g. a
`--nid-type-*-opsz` token switched per style, the way `Display Demi` vs `Subhead Regular`
are meant to differ optically) is Stage 1+ work, not done here.

## 11. The body face is a single-place swap — briefly Merriweather Sans, now Tonos again, final

(Superseded 14 Dec 2026: the body face is now Futura PT, §161. The swap below is how it was done.)

Tonos was retired for a few commits (provisional Merriweather Sans, loaded from Google
Fonts, while the kit's weight coverage was in question), then reinstated — **final, not
provisional** (`design/NID-CONTEXT.md` §6.4, dated note). The kit now carries
300/400/600/700 with italics, so all four spec weights are real cuts, not the historical
two-cut substitution. Whichever face is active, one `BODY_FACE` dict at the top of
`design/generate.py` — family, fallback stack, stylesheet URL (`None` means "served by
the Typekit kit already linked in `HeadShell`"), an optional explicit `preconnect` list,
and the four weight numbers — drives everything:

- `themes.css`: `--nid-font-body` and four `--nid-weight-body-*` tokens
  (`-light`/base/`-semibold`/`-bold` = 300/400/600/700).
- `tokens.json`: `typography.fonts.body`.
- `design/tokens/font-manifest.json`: `{ body: { family, cssFamily, stylesheetUrl,
  preconnect, weights } }` — the one JSON both TypeScript and Node scripts read. For
  Tonos, `stylesheetUrl` and `preconnect` are `null`/`[]`: nothing to add beyond the
  Typekit `<link>` already there.
- `src/app/head-shell.tsx` imports the manifest and only renders a second stylesheet
  link (plus whatever `preconnect` entries it declares) when `stylesheetUrl` isn't
  null — no literal URL, preconnect origin, or family name in the component; with
  Tonos this block renders nothing at all, exercising exactly that null path.
- `scripts/verify-fonts.mjs` reads `design/tokens/font-manifest.json` directly and
  builds its checks from `BODY.family`/`BODY.weights` — no literal `"tonos"` or any
  other family string anywhere in the file (checked with `grep`).

**Demonstrated, not just designed to work:** while Merriweather Sans was active, swapped
`BODY_FACE.family` to a throwaway third family (`"Public Sans"`, real Google Font, same
weight range), re-ran `generate.py`, copied `tokens/{themes.css,font-manifest.json}` into
`src/{styles,lib}/` — the only two files anyone touched. Hashed `scripts/verify-fonts.mjs`
and `src/app/head-shell.tsx` before and after: identical. Ran `verify-fonts.mjs`
unmodified: **6/6 passed against Public Sans** (proof it genuinely re-resolved the new
family rather than silently still checking the old one — if the family were hardcoded
anywhere, checking a font that was never loaded would have failed). Swapped back,
regenerated, recopied, rebuilt: green again. The Tonos reinstatement is the same
single-edit-and-regenerate move for real, not a repeat of the throwaway demo.

**Why not `next/font`:** a `next/font/google` import call names the family as a literal,
which would put it back into TypeScript and break the one-place rule — moot for Tonos
specifically, since it ships in the same Typekit kit as the other two families and was
never a `next/font/google` candidate anyway, but still the reason a future
Google-Fonts-hosted face wouldn't use `next/font` either while still provisional. Once a
body face is both external and final, self-hosting via `next/font/local` is the right
move — removes the CDN dependency and gets font-display control without a second
stylesheet round-trip. That's a `BODY_FACE`/manifest shape change (`stylesheetUrl` → local
file paths) for whenever it's actually needed, not built here.

## 12. §11 had a hole: nothing enforced that the src/ copies actually got made

`design/generate.py` writes into `design/tokens/`; the app reads its own copies under
`src/styles/themes.css` and `src/lib/font-manifest.json`. Every check in §11 — build,
`verify:tokens`, `verify:fonts`, `verify:design` — only ever looks at the `src/` copy, so
none of them could tell a fresh regeneration from a stale one that skipped the copy step.
Skip the copy and every script still goes green, on two different sets of values — exactly
the failure the one-place architecture exists to prevent, undetected by the very suite
meant to catch drift.

Fixed two ways:

- **`scripts/verify-parity.mjs`**: a fast, no-browser byte-compare of each generated file
  against its `src/` copy, hard-fails on any difference. Wired into
  `scripts/verify-tokens.mjs` as the very first thing `main()` does — before starting a
  server, since there's no point spending a minute on a production build and a full
  browser suite for a run that's already known to fail. Verified by deliberately
  appending a stray line to `src/styles/themes.css`: `node scripts/verify-parity.mjs`
  failed in the same run, and `node scripts/verify-tokens.mjs` failed in 0.17s (0
  assertions run) instead of going through build+server+browser first.
- **`npm run generate:tokens`**: `python3 design/generate.py` plus both `cp` steps as one
  command, so the copy can't be forgotten by hand. `npm run verify:parity` is also
  exposed standalone, for a fast check with no build required.

Also fixed in the same pass, then corrected once more: `HeadShell`'s preconnect for the
body face was hardcoded to `fonts.googleapis.com`/`fonts.gstatic.com`, baking
Google-specific knowledge into the one file the whole manifest architecture was built to
keep provider-agnostic. The first fix derived a single preconnect from
`new URL(stylesheetUrl).origin` — generic, but incomplete: Google Fonts serves CSS from
`googleapis.com` and font *binaries* from `gstatic.com`, so dropping the gstatic
preconnect delays first paint of body text by a full connection setup — exactly the cost
`display=swap` exists to avoid. Provider-agnostic and fast are both required, not a
tradeoff to pick one of.

The actual fix: `BODY_FACE` gained a `preconnect` list of `{origin, crossOrigin}` entries
(Google Fonts declares both its hosts, gstatic marked `crossOrigin: True` since font
binaries are CORS-fetched and the CSS host isn't). `resolve_preconnect()` in
`generate.py` uses that list when present, or falls back to a single same-origin entry
derived from `stylesheetUrl` when `BODY_FACE` doesn't set one — so a provider with no
second origin needs zero extra config. The **fully resolved** array — never a bare
origin — is what lands in `font-manifest.json`; `HeadShell` does nothing but `.map()` it
into `<link>` tags, with no URL-parsing or provider knowledge of its own. Verified at the
time (Merriweather Sans active) by curling the rendered page:
`<link rel="preconnect" href="https://fonts.googleapis.com"/>` (no `crossorigin`)
followed by `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous"/>`,
both ahead of the stylesheet link.

Now that the body face is Tonos again (§11) — `stylesheetUrl: None`, no `preconnect` key
set — `resolve_preconnect()` takes its other branch (`if not url: return []`) and
`font-manifest.json` carries `"preconnect": []`. `HeadShell`'s map produces no `<link>`
tags at all, and the whole conditional block is skipped since `stylesheetUrl` is falsy —
real use of the empty-list path, not just the Google Fonts path this feature was built to
handle. `noUncheckedIndexedAccess`/JSON-literal inference makes an empty array infer as
`never[]`; `src/app/head-shell.tsx` now asserts an explicit `FontManifest` type over the
JSON import rather than relying on literal inference, so this doesn't need revisiting the
next time the array's contents change shape.

## 13. `package-lock.json` was out of sync — `npm install` hid it, `npm ci` caught it

Discovered when a CI job ran `npm ci` and refused to install:

```
npm ci can only install packages when your package.json and package-lock.json … are in sync
Missing: @emnapi/runtime@1.11.3 from lock file
Invalid: lock file's @emnapi/wasi-threads@1.2.1 does not satisfy @emnapi/wasi-threads@1.2.3
```

`@emnapi/*` are optional, platform-gated transitive deps (WASM fallbacks behind native
packages like `@swc/core` and `unrs-resolver`). Running `npm install` on macOS arm64
during this build pruned/rewrote some of those entries, because they aren't needed on this
platform — the `package-lock.json` diff for the Prettier install actually showed
`node_modules/@emnapi/core` and `@emnapi/runtime` being *deleted*, and that went
unremarked at the time. `npm install` tolerates the resulting inconsistency; `npm ci`
(correctly, by design) refuses it. So the whole local pipeline stayed green while the
lockfile was quietly unusable for a clean install — by anyone cloning the repo, on a new
machine, or in CI.

Fixed by regenerating from scratch (`rm -rf node_modules package-lock.json && npm
install`), which records all four `@emnapi` entries with their `optional: true` flags
properly. **Verified the way the failure demanded — in a fresh `git clone`, not the
working tree**: cloned the pushed repo into a scratch dir, ran `npm ci` (failed,
reproducing the CI error exactly), regenerated, ran `npm ci` again (passed), then built
clean. Re-ran the full suite afterwards in the working tree: `verify:parity` 2/2,
`verify:tokens` 609/609, `verify:fonts` 6/6, `verify:design` 25/25, tsc and lint clean.

**Lesson for anything that touches `package.json`:** `npm install` succeeding proves
nothing about a clean install. Run `npm ci` — ideally in a clean clone — before assuming a
dependency change is safe. Nothing in `npm run lint`/`verify:*` covers this, because they
all run against an already-populated `node_modules`.

*(This fix was originally made while setting up a GitHub Pages deploy, which has since
been reverted. The lockfile problem was never Pages-specific — that CI run only surfaced
a bug already sitting in the repo — so the fix stays.)*

---

## 14. The ten motifs are generated from PNG, and Tiger names a primitive on purpose

The `Motif/<Theme>` artwork arrived as ten **32×32 PNGs** (now `design/assets/motifs/`,
the source of record). They are not shipped as images. `npm run generate:motifs`
(`scripts/generate-motifs.py`) vectorises each one into
`src/components/header/motifs/<theme>.tsx`; those `.tsx` files are **generated** — edit the
PNG and regenerate, or the next run reverts a hand edit silently, exactly as with
`themes.css` (§1).

**Why convert rather than ship the PNGs.** Two reasons, the second decisive:

1. The exports are 1×, so at the 32px they are rendered they would be soft on any retina
   display. The conversion is *lossless* — the art is pixel art with alpha strictly 0 or
   255, so the emitted rectangles reproduce it exactly while staying sharp when scaled.
2. Every colour in every motif is a step of **its own theme's ramp**, and those steps are
   the **light**-appearance accent semantics (`primary-450`, `secondary-350`,
   `tertiary-300`, `quaternary-250`, `pentenary-300`). Baked into a raster they would stay
   light-mode coloured in all ten *dark* themes. Emitted as `var(--nid-accent-*)` they
   track both axes for free, which is what §3.5 wants ("each row's motif renders in its own
   theme's colours") and what §13 asks for ("bind the paths to the theme's ramp steps").

Verified, not assumed: each generated SVG was rendered under its own `data-theme` at light
appearance and compared to its source PNG pixel by pixel — **all ten are exact matches**,
0 alpha differences and 0 colour differences across all 1024 pixels.

**The one deviation.** `tiger.tsx` fills its stripes with `var(--nid-quaternary-650)` — a
layer-1 **primitive**, which CLAUDE.md otherwise forbids a component from naming. It is
deliberate and it is the only one:

- No layer-2 token resolves to that step, so there is nothing correct to name.
- The rule exists because a primitive "hard-codes the appearance and inverts wrongly in
  dark mode". Here not inverting is the *requirement*: Tiger's deepest steps are
  deliberately near-black so the motif reads **black-on-ochre** (§3.3). A semantic token
  would turn the stripes pale in dark mode and stop it looking like a tiger.
- Confirmed by rendering Tiger in both appearances: the stripes hold while the ochre
  correctly brightens from `secondary-350` to `secondary-250`.

`generate-motifs.py` prints any colour it has to fall back to a primitive for, so a future
re-export that introduces a second such case cannot pass unnoticed.

**Trap.** The token linter greps for literal hex anywhere outside `themes.css`, **including
in comments** — documenting Tiger's value as a hex string fails `npm run lint`. Name the
step, not the hex.

---

## 15. `verify:tokens` waited for network idle, which the Typekit link never allows

`scripts/verify-tokens.mjs` navigated to `/en/swatch` twice with
`waitUntil: "networkidle"`. That never fires: the Typekit stylesheet keeps the network
from going quiet, so the run died on a 30s navigation timeout **before a single assertion
executed** — the suite was not failing, it was never running. This is the same trap §11
records for app screenshots, reached from a different direction.

Network silence was never the right precondition. Every assertion reads a computed value
(custom properties, `font-size` / `font-weight` / `letter-spacing`, colours) or a
`getBoundingClientRect()` — all of which come from CSS. **None needs the font file to
arrive.**

Both navigations now go through one `gotoSwatch(page)` helper: `domcontentloaded`, then a
`waitForFunction` on the real precondition — `--nid-grid-columns` resolved, `[data-nid-shell]`
present, and at least one `[data-nid-token]` chip rendered. Deterministic, independent of
the network, and *stricter* than waiting for silence: an unstyled page now fails loudly
instead of being silently measured as zeroes.

Measured against the same page: `domcontentloaded` 1.6s, `load` 3.0s, network idle timed
out at 15s — and all three observed the identical state (540 chips, 20 panels,
`--nid-grid-columns: 4`, h1 60px), which is what proves the wait was the only problem.

`npm run verify:tokens` now completes in **~7s with PASS 609**.

**Trap for whoever edits this file next:** don't assert `"networkidle" not in source` after
patching — the explanatory comment names the string it removed, and the check trips on its
own prose. Assert on the executable form, or word the comment around it.

---

## 16. GitHub Pages: `basePath` does not reach `public/` assets

*(Superseded: the Pages deploy was removed in favour of Vercel — see §53.)*

The Pages deploy is back (it was reverted in b97b89f while the repo was private —
Pages is public-repos-only on the Free plan). Four pieces:
`.github/workflows/deploy-pages.yml`, the `GITHUB_PAGES` branch in `next.config.ts`,
`npm run build:pages`, and `public/index.html`.

`output: "export"` applies **only** under `GITHUB_PAGES=true`. `npm run build` stays a
server build, which `verify-{tokens,fonts,screenshot}.mjs` all need — they spawn
`next start`. Confirmed both ways after this change: the server build still emits
`ƒ Proxy (Middleware)`, still serves `/` → `/en`, still routes images through
`/_next/image`, and writes no `out/`.

**Two things the export needs that the server build does not.** Neither existed when the
Pages setup was first written — `/home` and its photography came later, so both are new:

1. **`images: { unoptimized: true }`.** next/image's default loader optimises per request
   and has no server to do it in a static export; the build fails outright without this.
   `TileImage` — every home photo — goes through next/image, so it is load-bearing.

2. **`NEXT_PUBLIC_BASE_PATH`.** This is the subtle one. `basePath` prefixes `_next/*`
   assets and `<Link>` hrefs, but a raw `src` pointing into `public/` is passed through
   **untouched**. The first export produced `src="/home/faculty-6.jpg"` while the
   stylesheet was correctly `/x-website/_next/...` — so under the project-page subpath
   every one of the 20 photos would have 404'd, on a build that exits 0 and looks fine
   locally at `/`. Fixed in `img()` in `src/lib/home-content.ts`, the single place every
   home asset path is built; the workflow passes the same
   `steps.setup_pages.outputs.base_path` to both variables.

**Verified by simulating Pages, not by reading the output.** A tiny static server serves
`out/` under `/x-website/`, then Playwright loads `/x-website/en/home/` and records
failed requests: **20 images, 0 broken**, and `/x-website/` meta-refreshes to
`/x-website/en/`. The only 404s are Next prefetching `<Link>` targets for pages that do
not exist yet (`/en/study/bdes/` etc., Stage 2+) — those 404 in server mode too.

**Still a manual step:** Settings → Pages → Source → **GitHub Actions**. `configure-pages`
fails without it even on a public repo.

**Two things the first CI run exposed (2026-08-30).**

1. **The repo was renamed again** — `NID-web/NID-website` → **`NID-web/x-website`**. The
   GitHub API 301s the old path, so `git push` and the browser still work and the rename is
   easy to miss. It matters because the project-page subpath moves with the name: the
   `build:pages` default is now `/x-website`. CI itself was never at risk — the workflow
   passes `steps.setup_pages.outputs.base_path`, read from the repo's live Pages config —
   but the local default and every doc reference were stale. Verify with
   `curl -sL https://api.github.com/repos/<owner>/<name>` and read `full_name`, not the
   redirect.

2. **`configure-pages` cannot succeed until a Pages site exists.** The run failed with
   "Get Pages site failed … Not Found", which reads like a visibility problem but was not:
   the API reports `private: false, visibility: public, has_pages: false`. The site simply
   had never been created. The step now passes `enablement: true`, which creates it (needs
   the `pages: write` permission the workflow already grants). Enabling it by hand under
   Settings → Pages → Source → "GitHub Actions" is the fallback if an org policy blocks the
   API call.

Re-verified end to end at the new subpath: 20 images, 0 broken, `/x-website/` redirects to
`/x-website/en/`.


---

## 17. The Home position statement is 50px, against NID-CONTEXT.md §14's instruction

`NID-CONTEXT.md` line 1043 flags the desktop Home hero as "hardcoded at 50px" while
`Type/Heading 1` says 60, and concludes: *"In code, bind all four — use Heading/1
throughout."* The tile did exactly that. The design owner has since called it the other
way: the statement is 50px.

That instruction was not arbitrary, and ignoring it naively reintroduces the problem it was
written to prevent. Only the **desktop** board carries 50; the three responsive boards are
bound to the token (52 / 40 / 32). Taking 50 at desktop and leaving the rest on Heading/1
makes the type *grow* as the viewport shrinks — 50px at 1280, 52px at 1279.

So the statement is now its own text style rather than a local `font-size` override on
`text-h1` (which would have opted the element out of the responsive scale entirely — see
CLAUDE.md § Type):

| | desktop | laptop | tablet | mobile |
|---|---|---|---|---|
| `text-statement` | **55 / 55** *(§25)* | **50 / 50** | 40 / 44 | 32 / 36 |
| `text-h1` | 60 / 60 | 52 / 54 | 40 / 44 | 32 / 36 |

Laptop holds at 50 instead of dropping to Heading/1's 52 — that is the one invented value,
and it exists solely so the ramp stays monotonic. Below 1024 the two scales are identical,
so the statement rejoins Heading/1 exactly where the boards already agreed.

**Desktop has since moved to 55** — this table originally read 50 / 50 across the top two
steps. §25 has the reason and the measurements; the short version is that 6 × 55 = 330 is
the 4-column square exactly, and that the monotonicity argument above was superseded by
§24, which retired absolute type size as the invariant in favour of type-to-tile ratio.

Two things deliberately did **not** change. Tracking stays `-0.03em`, which is what the
export's `-1.5px` at 50px works out to. Weight stays **Heavy (700)** even though the export
names the layer `Futura_PT:Demi` — NID-CONTEXT.md §6 note 3 already records that the
reference page mislabels Heading/1 as Demi when the style carries Heavy, and this is the
same mislabel, not a second data point.

`--nid-type-home-statement-*` lives in `src/app/globals.css`, **not** `themes.css`, which
`design/generate.py` rewrites. It is the only type style outside the generated scale; if it
ever becomes a real Figma style, move it into the generator and delete the block.

Verified across all four breakpoints on `/en/home` (computed `font-size`/`line-height`:
50/50 · 50/50 · 40/44 · 32/36) with `PASS 609`.

---

## 18. Home row 1 was 3px taller than every other row, and the cause was 4px of padding

The home grid's rows are auto-height. Every tile is `tablet:aspect-square` in a 330px
column, so each row lands on exactly 330 — *unless* one tile in it is taller, in which case
that tile silently sets the row. Two rows were off:

- **Row 1 → 333px.** `LinkListTile` ("Study at NID") is `square={false} stretch`, so it has
  no 1:1 box to be constrained by; its content height is its height. Content is
  `h3` 35 + `mt-5` 20 + `ul` 258 = **313**, which leaves **17px** of headroom inside a 330
  cell. The `pt-5` (20px) added for top padding spent 20 of those 17, so the row grew to
  333 and the hero image beside it grew with it. Proven by zeroing `padding-top` in the
  browser: the row snapped back to 330. The tile now carries `justify-center` and no
  padding — the design's own treatment — which splits the 17px as 8.5 above and below.
- **Row 6 → 343px.** `SpineTile`'s nav is 7 links × 49px. Nothing to fix — the row is that
  tall because the content is. Hiding the tile drops the row to 198.

The trap is that `stretch` reads like "follow the row" but is `h-full`, which resolves
against a content-sized row — so a stretch tile is a *driver*, not a follower, the moment
its content exceeds its neighbours. Padding on it is therefore not free: it is spent out of
a 17px budget shared with the whole row. Centring has no such budget, which is why the
design uses it and why a fifth link or a wrapped heading is now survivable.

Laptop is a separate matter that centring only softens: at 3 columns the square is 309px
while the content is 313 before any padding at all, so the tile still sets that row — but
at 312 rather than the 328 it reached with `pt-5`. Closing the last 3px needs the content
to shrink, not the spacing.

Measured after the change (`section` height, then the gap above the heading and below the
list): 1440 → 330, 8.5 / 8.5 · 1024 → 312, 0 / 0 · 768 → 350, 20 / 20 · 390 → 308, 0 / 0.

**Superseded in part by §20**, which is the same mechanism taken to its conclusion: "Study
at NID" is no longer `square={false} stretch` but a plain square like every other tile, and
`tablet:aspect-square` is now `aspect-square`. The reasoning above — that a `stretch` tile
is a driver rather than a follower, and that padding on one is spent out of the row's
headroom — is exactly why. It keeps `justify-center` and no padding for the same reason.


---

## 19. The page shell was capped at every breakpoint, not just at 1440

The shell is meant to be **fluid up to 1440 and capped there**: below 1440 the content
fills the viewport minus the page margin, at and above 1440 it stops growing and centres.
It wasn't. `generate.py` emitted

```css
--nid-grid-shell-width: calc(var(--nid-grid-content-width) + 2 * var(--nid-grid-page-margin));
```

once, in `:root` — which *looks* like a single declaration but isn't. `calc()` in a custom
property is re-evaluated wherever it is used, against whatever the referenced properties
resolve to there, and `--nid-grid-content-width` is re-declared in every media query
(1392 / 976 / 720 / 358). So the one declaration silently became four different caps:
1440 / 1024 / 768 / 390 — the *artboard width of each range*.

The effect was dead space at every off-artboard width. At a 1200px window the content
froze at 1024 and centred with 88px of unused margin on each side; at 900 it froze at 768;
on a 430px phone at 390, with 20px wasted on a screen that has none to spare.

Two things had to be true for this to survive as long as it did:

1. **The token read like a derivation, not a cap.** "Content width plus both page margins
   = the reference artboard width" is a true sentence about the *reference* viewport and a
   false one everywhere else. `--nid-grid-content-width` is an artboard reference value
   (it is what `max-w-content` maps to); the shell's cap is a single number. Deriving one
   from the other tied the cap to a value that legitimately changes per breakpoint.
2. **Every test viewport sat exactly on a cap.** `verify-tokens.mjs` measured the shell at
   1440 / 1024 / 768 / 390 — the four artboard widths, which are precisely the four widths
   at which a per-breakpoint cap and a single 1440 cap are indistinguishable. A four-line
   table of four passing assertions, none of which could ever fail.

**The fix.** `generate.py` now emits `--nid-grid-shell-width: 1440px` (from
`GRID["referenceWidth"][0]`, not hand-typed) once in `:root`, and no media query overrides
it. `--nid-grid-content-width` stays per breakpoint, with its comment reworded so it is not
read as a cap again. The regenerated `themes.css` differs by exactly that one declaration.

**The guard.** `verify-tokens.mjs` now also measures four deliberately *off*-artboard
viewports — 1600 (shell 1440, 4 columns), 1200 (shell 1200, 3 columns), 900 (shell 900,
2 columns) and 430 (shell 430, 1 column) — asserting columns, page margin, measured shell
width and absence of horizontal overflow. Content width and the type scale stay bound to
the four artboard widths, since off an artboard the rendered content box is *supposed* to
differ from the token. `PASS 593` → `PASS 609`.

Reverting the fix fails all four new shell assertions and none of the old ones, which is
the point.

## 20. Home's rows are square at every breakpoint, and row 1 reshapes at 1024

Two behaviours in the Home grid were built as explicitly-flagged "Figma-verify
assumptions". The four boards (file `EAoxODvNK8dNGAeovGI5D7`: 1440 `28:2175`, 1024
`4990:368207`, 768 `4997:381054`, 390 `4999:393901`) have now been checked and **both
assumptions were wrong**:

- *"Tiles relax to natural height on phones so a full-bleed square text tile doesn't
  swallow the fold."* The 390 board draws every tile as a 358 square. `Tile` and
  `PatternTile` now carry `aspect-square`, not `tablet:aspect-square`.
- *"Pattern tiles drop below laptop."* All four boards show them. The `hidden laptop:block`
  on their `GridItem` is gone.

The rule the boards actually describe is simple: **within a viewport, every tile row is the
column width** — every tile is a square, and row height follows the column rather than any
fixed pixel value. The exceptions are exactly three: the position statement below 1024, the
hero, and the footer tiles.

| | ≥ 1024 | < 1024 |
|---|---|---|
| Position statement | 1-column square | **full width, natural height** |
| Hero | 2 columns, `h-full` — a row *follower* | 1-column square *(superseded — see §22)* |
| "Study at NID" | square, like every other tile | square |
| Pattern tiles | shown | shown |
| Footer tiles | natural height | natural height |

Row 1 is therefore not a clamp but a **reshape**, and it is the one shape `GridItem`'s
`SPAN` table could not express: the statement goes full → 1 and the hero 1 → 2, both in the
same direction at the same breakpoint. Two named spans now carry it —
`"full-then-1"` (`col-span-full laptop:col-span-1`) and `"1-then-2"`
(`col-span-1 laptop:col-span-2`) — keeping `GridItem` the only place a column class is
written. Both are a base utility plus one breakpoint-scoped override, the shape `SPAN[2]`
already used, so the winner is decided by media range and never by the emit order of two
unscoped utilities from the same family (the same trap `Tile`'s `rounded-pill` /
`rounded-none` comment describes). Source order is untouched — statement, hero, study, … —
so at 768 the statement takes its own full-width row and the hero lands beside "Study at
NID" exactly as the board draws it, by dropping columns rather than reordering.

`Tile`'s `square` and `stretch` props became media *ranges* rather than booleans
(`"laptop"`, `"max-laptop"`) so the hero can be a square below 1024 and a follower above
it. That also let `min-h-56` go: one of the two always gives the hero a height, so the
floor was never load-bearing.

**§18 is the mechanism behind all of this** and still holds: a square page-surface tile's
box is a *floor*, not a cap — `overflow: visible` makes the automatic minimum size
content-based, so content taller than the square grows the tile and with it the row, while
a `stretch` tile in that row follows. Making "Study at NID" a plain square rather than
`square={false} stretch` is the same fact applied: at 1440 its content is 313 in a 330
column and it now simply *is* 330.

**Measured after the change** (production build, every direct child of `[data-nid-grid]`
grouped into rows by `offsetTop`, 11 viewports from 1600 to 390): shell = `min(viewport,
1440)` everywhere, no horizontal overflow at any width, and every tile row equal to the
column width — 330 at 1440, 394.33 at 1279, 368 at 1200, 309.34 at 1024, 477.5 at 1023,
416 at 900, 350 at 768, 735 at 767, 398 at 430, 358 at 390. Nothing is clipped at any
width, including the phone widths that used to be natural-height.

**One tile still exceeds its square, and it needs a design decision.** Between 1024 and
1086 the position statement wraps to 6 lines of `text-statement`, which is **55/55** in
`globals.css`. 6 × 55 = **330** in a 309.33 column at 1024 — +20.7px — so the statement
drives row 1 to 330 and the hero follows it there. (The 1024 board itself draws row 1 at
324 rather than 309, so it is inconsistent in the same direction.) It is self-correcting
above 1086, where the column reaches 330. The fix is not a layout one: §17 documents
`text-statement` as **50/50** at desktop and laptop, and at 50/50 the paragraph measures
300 and the tile snaps to 309.33 exactly — verified by overriding the two custom properties
in the browser. Either the token drifted from §17 or §17 is stale; resolving that is the
design owner's call, not a layout change, so it is left as measured.

## 21. The 1-column layout is for phones — it was claiming everything below 768

The mobile range is the phone layout: one column, 16px margins, the compact 50px header,
the "NID" mark instead of the full bilingual wordmark. It began at **767px and down**,
which is not a phone. A 700px-wide browser window got a single 700px-wide column of
700px-square tiles.

This only became visible once §19 made the shell fluid. Before that, a 767px viewport was
*also* capped at 390 — the same bug, hidden behind 188px of dead space on each side. Fixing
the cap surfaced what the 1-column range actually looked like at full width.

**A range's start is not its artboard width.** That distinction already existed and was
simply not being used: `desktop` has always begun at 1280 while being drawn at 1440. So
`GRID["minViewport"]` moves and `GRID["referenceWidth"]` does not — the tablet range now
begins at **668** and is still drawn at 768, and `design/verify.py`'s grid arithmetic
(which asserts against `referenceWidth`) is untouched. The media-query boundaries in
`generate.py` are now *derived* from `minViewport` rather than hand-typed, because a
literal `767` in the generator and a `--breakpoint-tablet: 768px` in `globals.css` are
exactly the two halves that drift apart.

The Tailwind `tablet:` variant moves with it, deliberately. It carries more than the grid —
the header's 50/60px height and mark swap, `MainMenu`'s column count — and all of it means
"is this a phone?", not "is this narrower than the 768 artboard".

**668 is set by content, not by devices.** The device argument only gives a floor: the
widest phone in portrait is ~430, so anything above ~468 would do. The ceiling comes from
what a 2-column tile can hold, since the narrowest one is `(viewport − 68) / 2`:

| | needs a column of | so the boundary can't go below |
|---|---|---|
| Every text tile's own content (Study at NID, Academic, News, Young Designers) | ~300px | **668** |
| Faculty portrait row (6 × 76px, −40px overlap) | 256px | 580 |
| …the same row *while hovered* (overlap −26px) | 326px | 720 |
| KMC book shelf (11 spines × 28px pitch) | ~~330px~~ **308px** | ~~728~~ **684** |

**Correction:** the shelf row above read 330px for several revisions of this note. 11 × 28 =
**308**, and 330 was a misread of `scrollWidth`, which reports the *container* width
whenever the content fits. The boundary it implies is 684, not 728 — so 668 was 16px short
of clearing the shelf, not 60. It is moot either way now: §27 scales the pitch with the
tile, so the shelf fits at every width.

At 468 — the first value considered — the column is 200px: the shelf loses 4 of its 11
spines and the faculty row pushes 4px of horizontal page scroll (63px hovered). At 600 the
column is 266px, which clears the faculty row but is still short for four text tiles, whose
content then grows the row past the square (§20's sanctioned behaviour, but it means those
rows are no longer square).

**668 gives a 300px column, which is the first width at which every row is square again.**
That is the number that matters: below it the layout still *works* — nothing clips, nothing
overflows — but it stops being the uniform grid §20 describes. It also caps the 1-column
phone layout at a 635px tile instead of 735.

**Measured after the change** (production build, 16 viewports from 1600 to 390): shell =
`min(viewport, 1440)` everywhere, **no horizontal page overflow at any width, hover states
included**, header 60px down to 668 and 50px below it, and **every tile row equal to the
column at every width measured** — 1600 / 1440 / 1279 / 1200 / 1024 / 1023 / 900 / 768 /
700 / 669 / 668 and every 1-column width.

Two things are knowingly left, both much smaller at 668 than they were at 600:

1. **The KMC shelf crops by 8px at 668** *(fixed in §27)*. It wants a 308px column and gets 300, so it loses
   the tail of its eleventh spine — under a third of one 28px pitch, against the 2 whole
   spines it lost at 600. Clear by 700. It is the one tile that clips rather than grows:
   its shelf is `overflow-hidden` by design and the spines truncate the way the Figma frame
   draws them. It also takes a 2px nick at 1024, where the column is 309.33 — that predates
   all of this and is what a 330px shelf in a 309px column has always done.
2. **The faculty row's hover spread exceeds its tile at 1024 and in the 2-column band**
   *(fixed in §27)*.
   Dropping the overlap from 40px to 26px widens the row from 256 to 326, and only the
   desktop column (330) is wide enough. Measured spill into the gutter: 8px each side at
   1024 (which predates this change), 13px at 668, none at 768 or 1440. It never reaches
   the page edge at any width, so there is no horizontal scroll — at 600 there was 6px of
   it, and 668 removes that. Fixing the spill itself means dropping the hover spread or
   making the row's geometry relative to its container — a design decision, so it is
   recorded rather than guessed at.

## 22. The hero spans two tiles at every column count, and the 2-column one is a banner

§20 gave the hero two shapes: a 1-column square below 1024, two columns above. The design
owner has called it the other way — the hero should occupy **two tiles at every column
count**, so at 2 columns it runs the full row rather than sitting beside "Study at NID".

This is a deliberate departure from both design sources, recorded as such:

- The **768 board** (`4997:381054`) draws `Card` at `x=24 width=350 height=350` — one
  column, square, beside `Study at NID` at `x=394`.
- The **Figma Make export** (`design/reference/`, since removed — see the last section) only covers the 4-column frame, where
  `Card` is `col-[2/span_2] row-1 self-stretch` — which is what §20 already implemented and
  is unchanged here.

So the hero is back to a plain `SPAN[2]` (`col-span-full tablet:col-span-2`), which is
exactly right at all four counts: the whole row at 1 and 2 columns, two of three or four
above. `GridItem`'s `"1-then-2"` entry is gone with it; only `"full-then-1"` (the position
statement) still needs a named span.

**The height is the interesting part.** At 3 and 4 columns the hero is a row *follower* —
square neighbours in row 1 set the height. At 2 columns nothing shares its row, so nothing
can set it, and §18's trap applies in full: `h-full` against a content-sized row collapses.
It has to state its own height, and "one grid row" is the only height that keeps the
rhythm — the hero should read as the two tiles it replaces.

That height cannot be written as a constant `aspect-ratio`. The hero's width is two columns
**plus one gutter**, so one column is `(width − gutter) / 2` — a ratio that moves with the
gutter. `aspect-[2/1]` would be half a gutter (10px) too tall at every 2-column width, which
is precisely the kind of near-miss §20 spent its time eliminating. `100vw` is no good
either: it counts the scrollbar, so it overshoots wherever one is present.

What works is a container query. The hero's `GridItem` carries `@container`, and the tile
carries `h-grid-row-2` (`src/app/globals.css`):

```css
height: calc((100cqw - var(--nid-grid-column-gap)) / 2);
```

`100cqw` is the GridItem's own content width — scrollbar-safe, exact, and derived entirely
from the grid tokens, so it is not a fixed pixel row height. `@container` is a containment
context rather than a column class, which is why it is passed as a `className` and stays out
of `GridItem`'s `SPAN` table.

**Measured** (production build): hero width × height, against the column —

| viewport | columns | column | hero | one row tall? |
|---|---|---|---|---|
| 1440 | 4 | 330 | 684 × 330 | yes (follower) |
| 1279 | 3 | 394.3 | 812.7 × 394.3 | yes (follower) |
| 1023 | 2 | 477.5 | 975 × 477.5 | **yes (banner)** |
| 768 | 2 | 350 | 720 × 350 | **yes (banner)** |
| 668 | 2 | 300 | 620 × 300 | **yes (banner)** |
| 390 | 1 | 358 | 358 × 358 | yes (square) |

All nine tile rows still equal the column at every 2-column width, and there is no
horizontal overflow at any width.

**The knock-on, which is unavoidable.** The hero now costs 2 cells instead of 1 at two
columns, so the grid holds **25 cells rather than 24** there — an odd number. Every pair
below row 2 shifts by one against what the 768 board draws (`study` now sits with
`academic` rather than with the hero, and so on down), and `footer-4` ends up alone on row
13. That is arithmetic, not a bug: an odd cell count in a 2-column grid has to leave one
slot empty somewhere, and source order is never reordered to hide it (CLAUDE.md § Layout).

## 23. The collaborations block takes the full row below 1024

Six partner marks in a 4-column grid do not fit a 2-column layout's single column: at 768
that is a 350px block holding four marks across at ~78px each, then two more on a second
row. It reads as cramped, which is what it is.

The block now runs the **full row below 1024** and stays one column at 3 and 4 columns. No
new API was needed — that is exactly the reshape `GridItem`'s `"full-then-1"` already
describes for the position statement (§20), so the same named span carries it.

**Widening it alone made it worse, not better.** At 720px with the internal grid still at
4 columns, the six marks became four across at 168px and then two stranded beside a
half-empty row — a bigger hole than the one being fixed. So the internal grid follows the
block: `grid-cols-4 tablet:grid-cols-6 laptop:grid-cols-4`. Six across on the two-column
layout's full row is one clean line; the phone keeps four, because its full row is only
358–635px wide and six marks there would be ~46px each. Base plus two breakpoint-scoped
overrides, so the winner is the media range rather than the emit order of three
`grid-cols-*` utilities from the same family. The heading moved from `col-span-4` to
`col-span-full` so it stops naming a count it no longer always has.

Measured — the block, and its internal column count:

| viewport | columns | collaborations block | internal grid |
|---|---|---|---|
| 1440 | 4 | 330 × 322, one column | 4 across |
| 1024 | 3 | 309 × 184, one column | 4 across |
| 768 | 2 | **720 × 73, full row** | **6 across** |
| 668 | 2 | **620 × 73, full row** | **6 across** |
| 390 | 1 | 358 × 128, full row | 4 across |

### Amended: that is Home's board, not every board (2026-09-08)

The full-row reshape above is what the **Home** board draws. The About and News & Events
boards draw the block **one column wide at 1024 and 768**, and this note's own rule was
applied to them anyway so the three pages could share one footer — which quietly put the
editorial pages at odds with their own boards. Reported as "the logo tile in footer in
about page shouldn't spread to 2 tiles", which at 768 is exactly what `full-then-1` does.

`Footer` now takes `collaborations?: "row" | "column"`, defaulting to `column` (the
editorial template is the common case); `HomeGrid` passes `"row"`. The internal grid
follows the block, so `tablet:grid-cols-6 laptop:grid-cols-4` applies only to the row form
— a one-column block is four across at every width.

**Then the same argument turned up at three columns.** With the block one column wide, at
1024 it is the only thing on row two — the three link blocks fill row one — so two thirds
of that row sat empty while the six marks wrapped onto a second line inside a 309px box.
Reported as "in 3 col layout, when the logos tile is the only one then it can spread and
all the logos can be in one line".

That is the whole rule, and it is about **being last of four**, not about any one width:

| page columns | the four blocks | logos alone on a row? |
|---|---|---|
| 4 | all four share row one | no → one column |
| 3 | three fill row one, logos on row two | **yes → whole row** |
| 2 | pairs; contact and logos share row two | no → one column |
| 1 | each block is the row | n/a — one column IS the row |

So the column form is `GridItem`'s new `"full-at-laptop"` —
`col-span-1 laptop:col-span-full desktop:col-span-1`, the same three-step shape as `hero`
so the media range decides rather than the emit order of three `col-span` utilities. The
internal grid follows the block in both forms, at opposite breakpoints:
`tablet:grid-cols-6 laptop:grid-cols-4` for the row form,
`laptop:grid-cols-6 desktop:grid-cols-4` for the column one.

Re-measured, images settled, counting the logo lines rather than assuming them:

| viewport | page cols | Home block | About / News block | across | About lines |
|---|---|---|---|---|---|
| 1440 | 4 | 330 × 322, 1 col | 330 × 322, 1 col | 4 | 2 |
| 1280 | 4 | 290 × 322, 1 col | 290 × 322, 1 col | 4 | 2 |
| 1024 | 3 | 309 × 184, 1 col | **976 × 89, 3 cols** | **6** | **1** |
| 768 | 2 | **720 × 89, 2 cols** | **350 × 182, 1 col** | 6 / 4 | 2 |
| 390 | 1 | 358 × 156, 1 col | 358 × 156, 1 col | 4 | 2 |

At 768 the one-column form is four marks across and two on a second row — the "cramped"
shape this note argued against. That trade is the design owner's call and it matches the
board. Home is untouched at every width.

### The logos need their own light plate in dark appearance

The partner marks are full-colour artwork with dark ink baked in, so on a dark surface they
all but vanish. The block's own comment already rules out the obvious fix — the export's
frame carries `bg-white`, but painting that for real turns the whole block into a white
slab the moment the surface is dark.

So the plate goes on each **logo cell** instead: `dark:bg-surface-inverse`. That is a
layer-2 semantic token, not a primitive or a hex — `surface/inverse` is the one sanctioned
dark pairing (the same token `Tile`'s `inverse` surface uses), and in dark appearance it
resolves to a theme-tinted near-white: `#FAFFFF` in Peacock, `#FFFDFA` in Tanjore. In light
appearance the cell stays transparent and nothing changes. The `dark` variant it hangs off
already existed at the top of `globals.css`.

The `rounded-lg` and `p-2` are applied in **both** appearances even though only dark paints
the plate. Dark-only padding would resize every logo the instant the appearance toggled,
and that swap is meant to be instant and judder-free (CLAUDE.md § Icons and motion) —
costing light a few px of logo is the cheaper half. Verified: the cell measures 107 × 61 in
both appearances at 768, identical, with `background-color` `rgb(250, 255, 255)` in
Peacock/dark and `rgba(0, 0, 0, 0)` in Peacock/light.

**It also closes §22's loose end.** The full-row hero made the 2-column grid 25 cells — an
odd number, which left `footer-4` alone on row 13. Widening this block to 2 cells brings it
to **26 cells in exactly 13 rows**, with nothing stranded. That is luck rather than design,
but it is worth knowing that the two changes cancel: reverting either one on its own puts
the half-empty row back.

## 24. Tile text is scaled to the column, because the column is fluid and the type isn't

*(Superseded in part by §173 (14 Dec 2026): the scale now divides by the 4-column board's column at every layout, and a tile's type is the 4-column step. The measurements below are how it was.)*


§19 made the shell fluid. The type scale did not follow, and the two came apart: **the
column runs 290 → 635px across the breakpoints (119%), the type steps 27 → 22 (23%), and
the label styles never move at all** — 16px links and 12px meta at every width, by design
("labels never scale"). So at the top of every range a tile outgrew its own text. Measured
as `h3 ÷ column`, indexed against each range's own artboard:

| viewport | cols | column | h3 | before | after |
|---|---|---|---|---|---|
| 1440 | 4 | 330 | 27 | 0% | **0%** |
| 1280 | 4 | 290 | 27 | +14% | +14% |
| 1279 | 3 | 394.3 | 26 → 33.1 | −22% | **0%** |
| 1024 | 3 | 309.3 | 26 | 0% | **0%** |
| 1023 | 2 | 477.5 | 24 → 32.7 | −27% | **0%** |
| 900 | 2 | 416 | 24 → 28.5 | −16% | **0%** |
| 768 | 2 | 350 | 24 | 0% | **0%** |
| 667 | 1 | 635 | 22 → 30.8 | −44% | −21% |
| 500 | 1 | 468 | 22 → 28.8 | −24% | **0%** |
| 390 | 1 | 358 | 22 | 0% | **0%** |

**Viewport-fluid type could not have fixed this.** At every breakpoint the column jumps
*down* as the count goes up (394 → 290 at 1280) while the type jumps *up*. The ratio lands
at +14% on one side and −22% on the other; nothing keyed to the viewport tracks that. Only
the column does.

So `--nid-type-scale` is the ratio of the **rendered column track** to the track that
breakpoint's board was drawn at:

```css
--nid-type-scale: clamp(1, tan(atan2(<rendered track>, var(--nid-grid-track-ref))), 1.4);
```

Four things about that line are deliberate:

- **The track, not one column.** `--nid-grid-track-ref` is the content width minus the
  gutters — 1320 / 928 / 700 / 358, whole integers at all four breakpoints, where a single
  column is 309.3333…. The ratio therefore lands on *exactly* 1 at each artboard rather
  than 1.000001, and 1440 / 1024 / 768 / 390 render bit-identically. All 621 assertions
  pass untouched.
- **`tan(atan2(a, b))`** is the CSS Values 4 idiom for dividing one length by another;
  `calc()` cannot do length ÷ length. Not a hack, but worth recognising on sight.
- **The floor is 1, not 0.9.** The scale only ever *grows* type. A tile narrower than its
  artboard (1280, and 668–700) keeps the designed size rather than shrinking below it —
  which is why +14% at 1280 is still there, deliberately.
- **The cap is 1.4**, which the 1-column range needs: at 667 the column is 1.77× its
  artboard, so that one lands at −21% rather than 0%.

### Three traps, all silent

**Tracking must NOT be multiplied.** The first cut of the `@theme inline` rewrite wrapped
every `--text-*` value it found, letter-spacing included. Every tracking value in this
system is in `em` (CLAUDE.md § Type), so it already scales with the font-size it sits on —
multiplying it again applied the scale twice and tightened display type by up to 36% at the
wide end. Only `--text-*` and `--text-*--line-height` carry the multiplier; tracking holds
at a measured −0.0300em at every scale.


**Custom properties resolve their `var()`s where they are DECLARED.** The first attempt put
the multiplier in themes.css — `--nid-type-heading-3-size: calc(26px * var(--nid-type-scale, 1))`.
It changed nothing at all: that token is declared on `:root`, where the scale is the `1`
fallback, and the tile inherits an already-computed `26px`. The multiplication has to
happen at the point of *use*, so it lives in the generated `.nid-*` classes and in
globals.css's `@theme inline` mapping — which Tailwind inlines into the utility itself, so
the calc lands on the element and picks up the inherited scale.

**Container query units are relative to the writing mode of the element resolving them.**
With the scale left unregistered, its `100cqi` was resolved per-element at substitution
time — and KMC's book spines are `writing-mode: vertical-rl`. There `cqi` flipped to the
block axis, found no block-size container, and fell back to the viewport: the spine labels
computed to **15.09px instead of 12** (880/700 — the viewport *height* standing in for the
grid width). Registering the property with `@property … syntax: "<number>"` fixes it by
computing the value at the declaring element (the tile, horizontal) and inheriting a plain
number. `--nid-grid-column-width` is registered for the same reason.

A third, related one: **an element is never its own container.** `--nid-grid-column-width`
declared on `[data-nid-grid]` found no container ancestor and fell back to the viewport —
374px instead of 350 at 768, which showed up as the hero's row being the one row out of
nine that did not equal the column. It is declared on `[data-nid-grid] > *` instead.

### What it did not fix

- **1280 is still +14%**, by choice: there the column (290) is *smaller* than its artboard
  (330), so the text is relatively large rather than small. Shrinking text below its
  designed size to correct that is the wrong trade. It is also why `kmc` clips (−18px) and
  `news` grows 5px past its square at exactly 1280 — the 330px-wide book shelf does not fit
  a 290px column. Pre-existing, and unrelated to the scale, which is clamped to 1 there.
- **The position statement overflowed row 1 across the whole 3-column range**, not just at
  1024 — §20's unresolved 55-vs-50 question propagating, exactly as it should: the scale
  makes every width behave like its artboard, and that artboard was wrong. **Resolved in
  §25**, which gives laptop its own 50 and leaves desktop at 55.

## 25. The position statement is 55 at desktop and 50 at laptop, because the two squares differ

*(Superseded by §173 (14 Dec 2026): the statement is 55 at every layout, scaled with its tile. 6 × 55 still fills the 330 square; at 1024 the scale 0.9374 makes it fill 309.33 too.)*


Raised three times before it was settled — in the first overflow report, again in §20, and
again in §24 once the type scale spread it across a whole range. Each time it looked like
drift from §17's documented 50, and each time "just set it back to 50" was the obvious fix.
It was the wrong diagnosis.

**55 is deliberate.** At 1440 the statement sits in a 330px column and wraps to **6 lines**.
6 × 55 = **330**. It fills its square exactly. That is tuned, not drifted.

**And it is wrong one step down.** The same 330 overflows the 3-column square (309.33 at
1024). The statement is a page-surface tile, so it grows rather than clips, drives row 1,
and the hero — a row follower — is dragged up with it. §24 then made the misfit
proportional across the whole laptop range: at 1279 the scale is 1.2748, so 55 → 70.1px and
6 × 70.1 = 420.7 in a 394.3 column.

So one token was serving two squares that want different numbers. It now has a laptop step
of its own (`globals.css`, `@media (max-width: 1279px)`), and the ramp reads **55 / 50 / 40
/ 32**.

The objection §17 raised against splitting these — that the ramp must stay monotonic in
absolute px, or type *grows* as the viewport shrinks — no longer applies, because §24
already retired that invariant. Under a column-relative scale the rendered size jumps up at
every breakpoint where the column widens: `h3` goes 27 → 33.1 across 1280 → 1279, and the
tile widens with it. The invariant now is type-to-tile ratio, and by that measure the split
is an improvement: the statement steps 55 → 63.7 across that boundary, where a flat 50
would have stepped 50 → 63.7, a *larger* jump.

**Measured after the change** — row 1 against the column:

| viewport | cols | column | scale | statement | lines | row 1 | |
|---|---|---|---|---|---|---|---|
| 1600 | 4 | 330 | 1.000 | 55px | 6 | 330 | exact fill |
| 1440 | 4 | 330 | 1.000 | 55px | 6 | 330 | exact fill |
| 1279 | 3 | 394.3 | 1.275 | 63.7px | 6 | 394.3 | square ✔ |
| 1200 | 3 | 368 | 1.190 | 59.5px | 6 | 368 | square ✔ |
| 1100 | 3 | 334.7 | 1.082 | 54.1px | 6 | 334.7 | square ✔ |
| 1024 | 3 | 309.3 | 1.000 | 50px | 6 | 309.3 | square ✔ |

The laptop range goes from 5 of 6 rows square to **6 of 6**, and desktop is untouched.

**What it did not fix: the whole of 1280–1439** — not "1280–~1300", which is what this note
first claimed on the strength of two measured points. The 4-column column is 290–325 there
against a 330 artboard, and §24's scale floor of 1 meant text never shrank to follow it, so
6 × 55 = 330 overflowed every one of those columns. A flat 50 would not have helped either
(6 × 50 = 300 > 290). **Resolved in §26** by dropping that floor. The `kmc` shelf still
clips in that range for an unrelated and purely geometric reason — its 330px book shelf
does not fit a 290px column at any type size.

## 26. The type scale had a floor of 1, and that stranded 1280–1439

§24 clamped `--nid-type-scale` to `clamp(1, …, 1.4)`. The floor of 1 was chosen on the
instinct that text should never be smaller than its designed size. That was wrong, and a
sweep of 69 viewports from 380 to 1600 showed exactly how wrong: **every content row equals
its column at every width except 1280–1439**, where row 1 stayed 330 while the grid around
it shrank to 290–325.

The cause is the floor, not the statement. A scale that only grows leaves every width whose
column is *narrower* than its artboard carrying artboard-sized text — the same mismatch §24
exists to remove, mirrored. The position statement made it visible because it is exactly 6
lines of 55px = 330 and therefore needs a 330 column, which in the 4-column range exists
only at 1440 and above.

The floor is now **0.85**. Both bounds are deliberately outside what the grid can produce:
the column reaches 1.77× its artboard at the top of the 1-column range and never falls below
0.857× (668, a 300px column drawn at 350). So the scale tracks the column in both
directions and the clamp never actually engages — it is a guard rail, not a shaper.

Nothing at the artboards changes: the ratio is exactly 1 at 1440 / 1024 / 768 / 390, so
`clamp(0.85, 1, 1.4)` is 1 and `verify:tokens` still passes 621.

| | before | after |
|---|---|---|
| widths swept (380–1600) with a non-square content row | **8** | **1** |
| 1280 row 1 (column 290) | 330 | **290** |
| 1440 row 1 (column 330) | 330 | 330 |

**The one width still out is 1280, by 3.5px, and it is not type** — *resolved in §27 by
scaling the thumbnails too*. The News tile's list is
219px at every viewport because it holds three 64px thumbnails — `size-16`, a spacing
utility, which the type scale does not touch. With the overline, the gap and the CTA that
gives the tile a hard floor of ~293.5px, so it clears a 290px column by 3.5 (1.2%), fading
out by about 1292 where the column catches up. Same family as the `kmc` book shelf's fixed
28px spine pitch: a scale for *type* cannot move geometry that is expressed in spacing.
Closing it would mean either shrinking the thumbnails at every width or introducing a
spacing scale alongside the type one — neither justified by 3.5px.

### On "every tile the same height"

Worth stating plainly, because it is easy to read the sweep as saying otherwise. Within any
one viewport, **all nineteen content tiles are the same height** — the column width — and
that is now true at every width swept but 1280. Three things are deliberately *not* that
height, and all three come from the Figma boards rather than from drift:

- **The footer tiles** take their natural height (308 / 176 / 172 / 161 on the 1440 board).
  All four boards draw them that way; they are not square tiles.
- **The position statement below 1024** is a full-width band of natural height (176 on the
  768 board, 180 on 390), not a square.
- **The hero**, which is always two tiles wide, and therefore one row tall rather than one
  tile wide (§22).

## 27. Fixed geometry inside a tile now scales with the tile, like the type does

§24 made type follow the rendered column. Four pieces of *fixed pixel geometry* did not come
with it, and every remaining defect on the page traced back to that one omission:

| tile | dimension | what it caused |
|---|---|---|
| News & Events | three `size-16` thumbnails (64px) | a 293.5px floor, 3.5px over its own column at 1280–1292 |
| Knowledge Management Centre | `w-7` spine pitch (28px × 11 = 308) | shelf cropped up to 18px at 1280–1344 and 8px at 668–680 |
| Faculty Stalwarts | `size-19` portraits (76px) and their −40/−26 overlaps | hovered row spilled into the gutter at 1280, 1024, 700, 668 |

All three now multiply by `--nid-tile-scale`, which is the same value §24 introduced — hence
the rename from `--nid-type-scale`, which had become a misnomer the moment it drove
anything but type.

**The spine pitch is the clearest case that this is a correction rather than a workaround.**
`SpineTile`'s own comment records that 28px is "a 12px text box plus its 8px sides" — the
pitch is *derived from* the type size. That type started scaling in §24; leaving the pitch
flat is what broke the derivation. Scaling it restores the relationship the comment
describes.

**The Faculty hover needed one design change on top.** Scaling alone fixed 1280, 700 and
668, but not 1024, because at 1024 the design does not fit its own artboard: hovered, the
row is 6 × 76 − 5 × 26 = 326px in a 309.33px column. The hover overlap is now **−30px**
rather than the export's −26, which puts the hovered row at 306 and clears every column at
every width. The spread is 50px of travel instead of 70 — still plainly a spread. This is a
deliberate departure from the export, on the design owner's call.

**Measured after the change** (real hover, not simulated):

| viewport | column | News tile | shelf cropped | hovered row | spill |
|---|---|---|---|---|---|
| 1440 | 330 | 330 | 0px | 306 | 0 |
| 1344 | 306 | 306 | 0px | 284 | 0 |
| 1280 | 290 | 290 | 0px | 269 | 0 |
| 1024 | 309.3 | 309.3 | 0px | 306 | 0 |
| 1023 | 477.5 | 477.5 | 0px | 417 | 0 |
| 768 | 350 | 350 | 0px | 306 | 0 |
| 668 | 300 | 300 | 0px | 262 | 0 |
| 390 | 358 | 358 | 0px | 306 | 0 |

And the sweep that has been tracking this since §26, now over **71 viewports from 380 to
1600**: *every content row equals its column at every width, with no horizontal overflow at
any of them.* One 2px vertical nick remains on the KMC shelf at 1024 — that is the spine
labels' designed ellipsis engaging, not a layout fault.

The `sizes` hints on the two scaled images moved with them (64px → 90px, 76px → 105px):
they now name the top of the range each image can reach rather than its artboard value.

## 28. The Campuses arch was a literal 176px, and only the browser's clamp made it an arch

`--radius-arch` was the design's literal **176px**, with a comment defending the choice:
*"Kept at the design's literal value so a wider tile curves by the same amount rather than
by half of whatever it is."* The reasoning was backwards, and the value was never what
reached the screen.

`border-radius` has a rule that decides this: when the radii along one side sum to more than
that side's length, the browser scales **every** radius down by the same factor until they
fit. The arch sets both right-hand corners, so the sum is 176 + 176 = **352px** — larger
than the tile at every artboard (330 / 309.33 / 350). At all three the clamp fires and the
radius lands on exactly half the side: **a true semicircle**. The literal 176 was inert; the
clamp was drawing the shape.

Above 352px the clamp stops engaging, the radius stays at a flat 176, and a straight edge
opens up between the two corners:

| tile | effective radius | as % of tile | straight edge |
|---|---|---|---|
| 330 (1440) | 165 | 50% | 0 |
| 309.3 (1024) | 154.7 | 50% | 0 |
| 350 (768) | 175 | 50% | 0 |
| 416 (900) | 176 | 42.3% | 64px |
| 477.5 (1023) | 176 | 36.9% | 125px |
| 568 (600) | 176 | 31% | 216px |
| **635 (667)** | 176 | **27.7%** | **283px** |

At 667 the tile is 635px tall with 283px of flat edge — it has stopped reading as an arch at
all. Which is the same failure as §27, in a different property: **a fixed pixel value inside
a tile whose size is fluid.**

`--radius-arch` is now **50%**, which is precisely what the three artboards were already
computing, written so it holds at any size. Verified: the computed value reads `50%` at
every width, and the rendered tile at 667 (635 × 635) is a semicircle indistinguishable in
shape from the 1440 one (330 × 330). Nothing changes at 1440, 1024 or 768 — the numbers
there were already 50% — and 390 gains 3px of radius, moving from 49.2% to a true half.

Worth keeping in mind generally: **a percentage radius is scale-free, a px radius is not.**
Where a shape is meant to be a proportion of its box, say so; do not rely on the clamp to
turn a px value into a proportion, because it only does that while the box stays small.

Not scaled with `--nid-tile-scale`, though that would also have worked. The scale keeps a
value at a constant fraction of *its artboard column*, and those fractions differ by
breakpoint (176/330 = 53%, 176/309.33 = 57%, 176/350 = 50%, 176/358 = 49%). A percentage is
the stronger statement: the same shape everywhere, not four shapes each held steady.

## 29. The theme trigger is centred at every width, not only at tablet and up

The header is three frames: the mark, the theme trigger, the Apply/search/menu cluster. The
trigger sits on the header's centre line because the two side frames are `flex-1` and
therefore equal — that is the whole mechanism, and it was only switched on from tablet up
(`tablet:flex-1` on both sides). Below tablet the trigger carried `mr-auto` instead, which
pinned it beside the mark and shoved the right cluster to the far edge.

That was NID-CONTEXT.md §7.3's Mobile variant, which groups mark and trigger into a
"Brand & Utility" cluster. It is now centred at every width on the design owner's call: the
trigger is the same control at every size, and there was no reason for it to sit on a
different line on a phone.

The change is the absence of three utilities rather than the addition of any — `flex-1` on
both side frames unconditionally, and `mr-auto tablet:mr-0` deleted.

**Measured** — the trigger's centre against the header's:

| viewport | header centre | trigger centre | off | side frames |
|---|---|---|---|---|
| 1440 | 720 | 720 | 0 | 655 / 655 |
| 768 | 384 | 384 | 0 | 319 / 319 |
| 600 | 300 | 300 | 0 | 243 / 243 |
| 390 | 195 | 195 | 0 | 138 / 138 |

768 reproduces the Figma measurement in the component's own comment exactly — both side
frames 319, centre 384.

**It stops being exact below 390.** The right cluster has a min-content width of 132px
(Apply pill, two icon buttons, two gaps) and cannot shrink past it, so once the free space
runs out `flex-1` can no longer hold the two sides equal and the trigger drifts left: 9.4px
at 360, 29.4px at 320. No horizontal overflow at either. 390 is the design's mobile artboard
and covers the mainstream phones; 360 (Galaxy S) is the notable width below it. Closing that
would mean absolutely positioning the trigger — which risks it colliding with the clusters
at the very narrow end — or dropping the Apply pill below 390. Neither is worth doing
unsolicited, so it is recorded here.

## 30. The brand strip's clearance was a flat 48px against a rhythm that isn't flat

`BrandStrip` opened and closed the page with `mb-12` / `mt-12` — 48px, the same at every
width. The grid's own vertical rhythm is not the same at every width: `--nid-grid-row-gap`
steps **24 / 24 / 20 / 16**. So the band's clearance drifted away from the page it sits on:

| | row gap | clearance | ratio |
|---|---|---|---|
| 4 col | 24 | 48 | 2.00× |
| 3 col | 24 | 48 | 2.00× |
| 2 col | 20 | 48 | **2.40×** |
| 1 col | 16 | 48 | **3.00×** |

Reported as "the margin below the pattern strip looks a bit more in 1 col and 2 col", which
is exactly what the table says: it is proportionally largest in precisely those two ranges,
and by 20% and 50%.

The fix is not a new number but the number that was already there. At 3 and 4 columns a flat
48 *is* two row-gaps; the value only stopped meaning that where the row gap moved and 48 did
not. So the clearance is now `calc(2 * var(--nid-grid-row-gap))` — **48 / 48 / 40 / 32**,
2.00× at every width, with 3 and 4 columns rendering byte-identically to before.

Applied to the closing strip as well as the opening one. Only the opening gap was reported,
but the two are mirror images of the same band, and leaving the bottom at 48 while the top
became 32 on a phone would have traded one visible imbalance for a worse one.

Worth generalising: **a spacing value that is expressed as a multiple of a token stays
correct when the token moves; the same value written as a literal does not.** `mb-12` was
right when it was written and silently stopped being right at two of the four breakpoints.
The grid gap, page margin and column count all step per breakpoint — anything meant to sit
in that rhythm should be derived from them rather than measured off one artboard.

## 31. The Figma Make export is gone; the pattern generator reads a frozen JSON instead

`design/reference/home-figma-make/` was the Home frame exported from Figma Make — 33k
lines of generated JSX plus 22 photo masters (~30MB on disk) — vendored only because the
Figma MCP was quota-blocked on a Starter seat. That constraint is gone (full seat), so the
export has been removed, along with its `tsconfig` / `eslint` exclusions and the
`.gitignore` block for the masters. `public/home/` already held the same photography,
web-sized, so the site loses nothing. The one untracked asset the masters held that the
build did not use — a sixth faculty portrait — can be re-exported from Figma if it is ever
wanted.

The only code that read the export was `scripts/generate-patterns.py`, which parsed the
three pattern tiles, the alumni pattern and the two scatter fields out of it on every run.
Its parse half was run one last time and the result frozen as
`design/assets/patterns/home-patterns.json` (24KB): each tiled field as one 24×24-cell
unit already merged into rectangles per design hex, each scatter as loose cells at design
size. The script now reads that file and still maps hexes to semantic accent tokens through
`themes.css`, so re-theming is unchanged. Regenerating from the JSON reproduces the previous
`patterns.tsx` byte-for-byte below the header comment.

If a pattern changes in Figma, the path is now: read the tile with the Figma MCP, update the
JSON, `npm run generate:patterns`. Not: edit `patterns.tsx`.

## 32. The overline rule was never the wrong colour — it was held at 45%

The gradient hairline beside every tile overline (ACADEMIC CALENDAR, NEWS & EVENTS, …) now
goes to full strength while its tile is hovered.

**The first attempt got the diagnosis backwards.** Asked to change the gradient's colour on
hover, and unable to open the reference board (Foundations — Colour node `771:43963` returns
*"you don't have edit access to this file"* from both `get_metadata` and `get_screenshot`;
the Figma MCP needs editor rights, not the view access available here), it invented a second
gradient: `accent/strong` in place of the `surface/page` lead-in, on the strength of §3
naming `accent/strong` for *"Button hover fill; gradient stops"* and Appendix B calling the
`surface/page` opening *"unfinished work"*. Both citations are real. The conclusion was still
wrong, and it looked it — muddy grey where the board is saturated teal.

Put side by side with a screenshot of the board, the answer was immediate: **the stops were
already exactly right.** The rule's ramp is

| token | light | on the board |
|---|---|---|
| `surface/page` | `#FAFFFF` | the white lead-in |
| `accent/primary` | `#006C75` | dark teal |
| `accent/secondary` | `#009D91` | teal |
| `accent/tertiary` | `#43B581` | green |
| `accent/quaternary` | `#B9A1FC` | lavender |
| `accent/pentenary` | `#C8913E` | the orange at the right |

Every hue matches. What did not match was `opacity-45` on the rule, which greys the teals and
turns the pentenary stop from orange into pale tan — which is why the rendered line looked
washed out and, at a glance, like the wrong colours.

So tile hover changes no colour at all. It stops muting the colours that are already there:
`opacity-45` at rest, `opacity-100` on `group-hover/tile:`.

Two things fall out of that.

**It transitions properly.** `background-image` cannot be animated, so the two-gradient
version swapped instantly. Opacity animates, so this gets the sanctioned 150ms ease with no
extra machinery — no stacked layers, no `@property`-registered colour stops.

**The group still has to be named.** `Tile` carries `group/tile` and `GradientRule` responds
to `group-hover/tile:`. An unnamed `group` on the tile would be matched by every
`group-hover:` *inside* it — `Cta` sets one for its arrow and label, `ListTile` sets one per
row — so hovering anywhere on a tile would light every CTA and reveal every row arrow at
once. Verified: hovering the News tile leaves the CTA underline at border/subtle and reveals
only the arrow of the row actually under the pointer (`0,1,0` across the three, not `1,1,1`).

The lesson worth keeping: **when a colour looks wrong, check what is multiplying it before
changing what it is.** Opacity, blend modes and a scrim all present as "the wrong hue", and
the token was innocent here.

## 33. About NID is the first page through the content model

`/en/about` (Figma `3754:240099`; 1024 `4296:269561`, 768 `4334:185219`, 390
`4175:246865`) is built from a `PageResponse`, not a bespoke tile list like Home. What
that added, and where the boards and the model disagreed.

### The `getPage` seam and the fixture lint rule

`src/lib/content/getPage.ts` is the one content call: `getPage(path)` returns the
`PageResponse` for a route or `null`. Today it reads `src/lib/content/fixtures/*`; the day
the API exists, only that file changes. To keep that true, `scripts/lint-fixtures.mjs`
fails `npm run lint` on any import of a fixture from outside `src/lib/content/` — the same
mechanism as the no-literal-hex rule, and proven the same way (a probe file importing
`fixtures/about` failed it, then was removed).

Page prose lives in the fixture, not `messages/en.json` — it is CMS content, and this is
the first page where that is true. `en.json` gained only UI strings: `Page.subPages` (the
link stack's `aria-label`), `Page.seeMore` (the phone standfirst toggle) and `Cards.latest`
(the lead news card's overline). `Home.footer` moved to a top-level `Footer` namespace
with the footer.

### Footer promoted to the spine

`HomeFooter` is now `src/components/spine/Footer.tsx`, its content `src/lib/footer-content.ts`
(`FOOTER`, `FooterContent`, `Collaborator`), and it resolves its own translator
(`getTranslations("Footer")`) rather than taking one from Home. It stays four `GridItem`s
that a page renders inside its own `PageGrid` — not in the layout — because column 1 is the
label rail all the way down and a second grid doubles the shell margin (§6). Zero visual
change on Home; the collaborations block keeps `full-then-1` (§23) even though the About
boards draw it one column wide at 1024 and 768.

`img()` left `home-content.ts` for `src/lib/media.ts` (`mediaAsset(file, alt, w, h)`), so the
GitHub Pages prefix (§16) is applied in one place for every fixture.

### Grid additions

`GridItem` gained a `hero` span (`col-span-full laptop:col-span-2 desktop:col-span-3` —
§5.3's "columns 2–4, then 2–3, then full"), a `subgrid` flag and a `place` slot (both under
*A section's links are its utility slot* below), and a `start` prop, the first time a
column is *named* rather than reached by flow:

| `start` | class | why |
|---|---|---|
| `1` | `laptop:col-start-1` | Row 1 holds only the page title (cols 1–2) and the utility slot; without this the link stack flowed into column 3 beside the title — caught by measuring, the stack's x read 732, not 24. |
| `2` | `laptop:col-start-2` | The intro's rail cell is empty. |
| `"2-laptop"` | `laptop:col-start-2 desktop:col-start-auto` | A card that wraps at 3 columns stays in the content field, as the 1024 board draws the third campus at x 357 — flow alone would drop it into the rail. |
| `"2-desktop"` | `desktop:col-start-2` | The same at 4 columns, for a fourth one-column card. |

Each is a base utility plus breakpoint-scoped overrides, never two unscoped utilities of
one family (§20). `Tile.square` gained `"tablet"` and `"desktop"` ranges: the news cards
are squares from 2 columns up and 72px list rows on the phone; the alumni card was the
square from the 1440 board at 4 columns and the design's `Person` component (portrait over
name and bio, natural height) below — **superseded by §39**, which makes it one square at
every width and drops its `"desktop"` range entirely.

### Separators are drawn at 2 columns

`CLAUDE.md` said separators are omitted below 3 columns and the prompt asked for
`hidden laptop:block`. The 768 board draws all four (`4334:185244` at y 981, and so on)
and `NID-CONTEXT.md` §5.3 says "shown · shown · omitted" for 4&3 · 2 · 1. `Separator` is
`hidden tablet:block`; the `CLAUDE.md` line was corrected. It is a 24px row with no rule —
`get_design_context` on `3847:87985` returns an empty frame — so the gap between sections
is 24 + 24 + 24.

### Where the boards and the model disagree, and what was done

- **The intro row is page-level.** Hero, standfirst and the six sub-page links are
  `Page.hero`, `Page.intro` and `derived.subPageLinks`, not a `text` + `links` section: the
  model has those exact slots, and the board's column 1 is empty beside the intro, which a
  `text` section's title would have filled. The "Read full mandate" link beside the intro
  (`4584:812757`) has no page-level field; it rides on `Page.contacts` — the field with that
  placement — as a `LabelValue` whose value is the path, with a `TODO(review)` proposing
  `Page.introLinks`. Only the 1440 board draws it; the 1024, 768 and 390 boards have no link
  there at all. It is content, so it is kept and stacks after the body as the model says.
- **Cards items are `Page`.** The cards union is `Discipline | Programme | Page`, so news
  articles (`headline` → `title`, `date` → `publishedAt`, thumbnail → `hero[0]`), campuses
  and award-winning students all arrive as `Page`, and `CardsSection` chooses the card by
  which page an item is a child of (`cardKind` in `src/lib/content/pages.ts`). Three
  `TODO(review)`s in the fixture name the gaps: NewsArticle, Campus and Person are not in
  the union. The same table builds card hrefs, because the response gives items no path.
- **A section's links are its utility slot.** The model places them in column 4 at 4
  columns, the rail at 3, and after the body below — and the boards agree: beside the lead
  news card at 1440 and 1024, *after* the two square cards at 768 and 390. Flow alone cannot
  do both (the first draft put the link before the squares on the phone), and nothing is ever
  reordered, so the rule CLAUDE.md gives the page's utility slot is applied to the section's:
  the links come last in source order and `GridItem place="utility"` pins them to the title
  row's last column at 4 columns and the rail's second row at 3, with no pin below that. A
  row can only be named inside a grid whose rows are its own, so `CardsSection` is a
  `GridItem subgrid` — a full-row `<section>` on `grid-template-columns: subgrid`. It shares
  the page's column tracks exactly, adds no margin and no gutter, and restates only the row
  gap (a subgrid inherits the gap of the subgridded axis alone). Measured: the link's x and
  row are unchanged at 1440 and 1024, and it now follows the squares at 768 and 390.
- **Pattern tiles are 4-column only.** Neither "Just a tile" appears on the 1024, 768 or
  390 boards: the news one is `hidden desktop:block`, and the student-awards one is
  `PatternTile` with a `cta` slot whose pattern rows are desktop-only, so below 1280 it is
  just its link in the rail — one link in the DOM, not one shown and one hidden.
- **The 768 board packs the footer oddly** — `Primary Footer` beside the student-awards
  link, then the separator, then the other three blocks. That is auto-layout filling an odd
  cell, not a design; the separator stays before all four blocks.
- **The hero crop** follows §5.3 (2.2:1 → 2:1 → 16:9 → 4:3). The 1440 board draws
  1038 × 478, i.e. 2.17:1 — 6px taller than the spec ratio. Measured: 1038 × 471.8 at 1440,
  760 × 380 at 1200, 720 × 405 at 768, 358 × 268.5 at 390. At 1024 the row is 360 tall
  because the six-link stack is, and the 321px hero sits at its top, as the board draws.
- **The page title's polygon** (`4932:576607`, an equilateral 173 × 150 triangle) carries
  the same seven-stop gradient at 20% as `GradientWash`, so it is that component with a
  `shape="polygon"` rather than a new one. Only the 1440 board has it; it is
  `hidden desktop:block`. The 1024 board also draws the page title one column wide; it
  stays `span={2}` per §5.3 — "About NID" fits either way.
- **The phone standfirst** (`4361:190044`) is clipped to seven lines behind a "See more"
  inline CTA and set Body/Large/**Bold** in text/primary, where the 1440 board sets
  Body/Large/Regular in text/secondary. Both are kept as drawn (`Standfirst`, the page's
  one client component). The 390 board's `Title` instances are 28px tall where the H1
  token is 32/36; the token is used.
- **The primary CTA row** is 40px on the board with its 2px rule inside the box, so
  `Cta variant="primary"` is `pt-2 pb-1.5 border-b-2` (8 + 24 + 6 + 2), not `py-2` — at
  42 per row the six-link stack was 372 tall, not 360, and pushed the 1024 hero row down.
- **The news list row on the phone** measures 73px against the board's 72: the 1px rule is
  under the 72px thumbnail rather than inside it.

## 34. The main menu is a drawer, and one of its nine titles is a link

Two corrections to the primary menu (`src/components/header/MainMenu.tsx`), both against
`NID-CONTEXT.md` §7.4.

### It was built from the prose, and the prose left out the shape

§7.4 gives the tree and the interaction — nine sets, collapsed by default, instant, titles
not clickable, nothing underlined — and says the menu is "656px tall". None of that says
where the menu *is*, so it went in as a full-screen overlay under the header. The Figma
frame `1:178` is **400 × 900**: a right-hand drawer over the page. Measured off the frame
and reproduced to the pixel (verified in a browser at 1440):

| | |
|---|---|
| panel | 400 wide, full viewport height, `px-6` → a 352 content column |
| "Frame 44" | 56 tall — close IconButton 32 · gap 8 · Brand Strip 48, both centred on y=32 |
| sub-menus | 40 tall (`py-2` over a Heading/5 line-height of 24), gap 16 |
| expanded | header row + links list at gap 4, each link `py-2` over a Label/Small line-height of 20 |

About NID's five links make the expanded set 40 + 5×36 + 4×4 = **236**, which is exactly
what the Expanded variant reports — the check that the whole geometry is right.

Three details the prose also omits: the disclosure glyph is **plus / minus**, not a caret;
the nested links carry **no arrow** (only the section row does); and there is **no rule**
between sections. The close button is an `icon/primary` instance, not §7.2's default
`icon/quaternary` — which is why `IconButton` grew a `tone` prop rather than taking a
`className`: two colour utilities tie on specificity, and stylesheet order decides (and
`icon-quaternary` is emitted after `icon-primary`, so a `className` override loses).

Below 400 the panel is full-bleed (`w-full max-w-[400px]`). *(Since §174 (14 Dec 2026) the 400
is the 1440 board's width, scaled with the page's column: 375 at 1024, 424 at 768.)* It slides in over a
`bg-surface-inverse/40` scrim, 300ms, gated on `prefers-reduced-motion`; it stays mounted
so it can animate out as well as in, and is `inert` while closed.

**Trap — the drawer is a SIBLING of `<header>`, not a child.** Scrolled, the header carries
`backdrop-blur`, and `backdrop-filter` makes an element a containing block for its
fixed-position descendants. Nested, the panel anchored to the 50/60px header band instead
of the viewport. This was already latent in the full-screen version.

**Trap — `Icon`'s `x` is the X/Twitter brand mark**, owned by the footer's social row
(`SocialPlatform`). Both the header toggle and the drawer's close button reused it, so the
drawer shut with a logo. The dismiss glyph is `close`.

### About NID's title navigates — a deliberate break with "titles are not links"

§7.4 is explicit that a menu title is not clickable, and eight of the nine still aren't.
About NID has a real landing page and the design owner asked for the title to reach it, so
`NavSection` gained an optional `href` and the "about" section sets `/about`.

Where an `href` is present the row **splits**: the title is a `Link`, and the plus/minus
alone works the disclosure — clicking the title navigates, it does not expand. The two
forms are separate branches rather than one row with two behaviours, and splitting has a
second benefit: the glyph becomes a real `IconButton`. In the single-control form it has to
stay a `<span>`, because the row itself is the `<button>` and a `<button>` cannot nest.

Geometry is identical either way (the link measures 24 tall inside the same 40 row, and
Programmes still starts at y=128). Nothing is underlined in either form. Add an `href` per
section as the remaining landing pages are built.

## 35. The home page moved to `/`; it was at `/home` and the wordmark never reached it

The header wordmark has always linked to `/` (§7.3 — the mark is the home link). `/` held
the Stage-0 placeholder — "foundations only", plus a link to the swatch — and the tile grid
sat at `/home`, so clicking the mark landed on the placeholder.

`design/tokens/sitemap.json` settles which of the two is wrong: Home's `path` is `/`.
`/home` on that entry is `liveLegacy` — the CURRENT nid.edu URL, which `$meta` explicitly
flags as disagreeing with the architecture. So the page moved rather than the link:
`[locale]/home/page.tsx` → `[locale]/page.tsx`, and the placeholder is gone. `/en/swatch`
is unaffected and is still the Stage-0 acceptance surface.

`[locale]/home/` is **deleted, not redirected.** Nothing in `src/` linked to it, and the
two mechanisms for keeping it alive both cost more than they are worth here: a
`next.config` redirect does not run in the GitHub Pages static export (see the comment in
`next.config.ts`), and a route that re-renders `HomeGrid` would just duplicate the page.
Real `liveLegacy` redirects are a launch task — the sitemap has a `redirects` rule and no
entries, and no redirect infrastructure exists in the repo yet.

One consumer needed updating: `scripts/screenshot.mjs` shot `/en/home`, now `/en`. If
`npm run screenshot` output looks unchanged, that is correct — same page, new path.

Watch for a stale `.next/types/validator.ts` after deleting a route: `npx tsc --noEmit`
fails on the removed module until a build regenerates it. Build first, then typecheck.

## 36. The favicon was still Vercel's; it is now the NID monogram

`src/app/favicon.ico` was the 25KB Next scaffold icon from `create-next-app`, untouched
since 21 Aug. Replaced with the NID monogram — the **first three paths** of the bilingual
wordmark (`src/components/spine/Wordmark.tsx`: the V triangle, the D bowl, the dot), which
between them measure 37.4513 × 29.5834. No new artwork: the same vectors the header draws.

Three files, all Next metadata-file conventions in `src/app/`, so no `<link>` is
hand-written anywhere:

| file | what it is |
|---|---|
| `icon.svg` | the source of record — what every modern browser actually uses (`sizes="any"`) |
| `favicon.ico` | 16 + 32 + 48 PNG-payload entries, for `/favicon.ico` requests and old clients |
| `apple-icon.png` | 180×180, opaque, for iOS home screens |

The mark is scaled into a **44**-unit content box centred in a 48 square
(44 / 37.4513 = 1.17486, a 2-unit margin). The first attempt used 40 and read too small at
16px — a favicon's real size is 16, so the margin is deliberately tight.

**A favicon cannot read the site's tokens.** It is painted by the browser chrome, not the
page, so no custom property resolves and the colours have to be literal. They are Peacock
(the default theme) `icon/primary`: primary-650 in light, primary-050 in dark, swapped
inside the SVG with `@media (prefers-color-scheme: dark)` on `:root` — which in an SVG
document is the `<svg>` element, and `fill` inherits from there. This is exempt from the
no-literal-hex rule rather than in breach of it: `scripts/lint-tokens.mjs` walks
`.ts/.tsx/.js/.jsx/.css`, not `.svg`.

That media query keys off the **browser's** scheme, not the site's theme switcher, and not
the element the icon sits in — a proof sheet that emulates one scheme for the whole page
shows both halves identical, which is the expected result, not a bug. `apple-icon.png`
does not swap at all, which is why it gets an opaque `surface/page` plate: iOS composites
a touch icon on a ground it does not tell you about.

The two raster files are generated, not drawn: `npm run generate:icons`
(`scripts/make-icons.mjs`) renders `icon.svg` with Playwright and packs the PNGs into an
ICO container by hand (6-byte header, 16 bytes per directory entry). Re-run it after
editing the SVG — nothing checks that the three files agree.

`public/index.html` (the Pages redirect stub, §13) also got the icon, relatively — without
it the stub flashes the browser default on the way to `/en/`.

## 37. Two CTAs dropped into the rail at 3 columns; they belong in column 2

At 1024 (3 columns) "Read full mandate" and "Visit Student Awards Gallery" both landed in
column 1, the rail, on an otherwise empty row — each stranded away from the content it
belongs to. The design owner's call is that both sit in **column 2**, the start of the
content field. Unchanged at 4 columns, at 2 and at 1.

They got there by different routes, so they took different fixes.

**"Read full mandate"** is `page.contacts`, `<GridItem span={1}>` with no start. At 4
columns the standfirst (`span={2} start={2}`) takes 2–3 and auto-placement drops this in
column 4, which is right. At 3 columns the standfirst fills the row, so it wraps — to
column 1. `start="2-laptop"` (`laptop:col-start-2 desktop:col-start-auto`) pins column 2 at
3 columns and leaves the 4-column auto-placement alone.

**"Visit Student Awards Gallery"** is a section's utility slot, `place="utility"`, whose
3-column rule was "the rail, row 2". That rule is right for News and wrong for Student
Awards, and the difference is not something CSS can ask about — it is what else is on that
row:

| section at 3 columns | title row | row 2 |
|---|---|---|
| News & Events | title · lead card (2 cols) | **two square cards in 2–3** — the rail is the only free cell |
| Student Awards | title · card · card | **empty** — column 2 is free |

So `PLACE` gained `utility-field` (column 2) beside `utility` (the rail), and
`CardsSection` picks by `kind`: News keeps the rail, everything else takes column 2. Both
entries are identical at 4 columns (last column, title row) and neither applies below 3.

Measured at all five widths after the change — 1440 and 1280 byte-identical to before
(x=1086 / x=966, column 4), 768 and 390 unchanged, and at 1024 the two moved from x=24 to
x=357 while "All News & Events" stayed at x=24.

## 38. The Student Awards pattern was desktop-only, and §37 removed its reason

`PatternTile`'s `cta` form — a band of the craft field above and below a centred link
(About's "Just a tile" 4912:367990) — drew both bands `hidden … desktop:block`. Below 4
columns the tile was its link and nothing else, which is what the 1024 / 768 / 390 boards
show: there the link sits in the **rail**, and a decorative band across a rail cell is
noise, so the boards drop it.

§37 moved that link out of the rail. At 3 columns it now sits in column 2, in the content
field, where the thing is a tile again — so the bands are drawn at every width. Only the
`aspect-square` proportion stays desktop-only: a square across a 768 half-row or the whole
of a 390 is a hole, not a tile. Below 4 columns the tile is just as tall as its three rows
(1024 195px, 768 215px, 390 219px, against 330 at 1440).

Scope is exactly one tile. `PatternTile` without `cta` — Home's tiles and the News rail
tile — takes a different branch and is untouched; About's student-awards link is the only
`cta` caller in the codebase.

## 39. The alumni card was two tiles pretending to be one

`AlumniCard` branched at 1280. At 4 columns it drew the board's square (4683:397311) — the
craft bed, the bandhani scatter, the portrait in the scatter, name / three-line bio /
hairline. Below that it drew the `Person` component the 1024 / 768 / 390 boards carry
(4296:269589): a 144px luminosity-blended portrait, no bed, no scatter, no rule, and an
unclamped bio. Four differences at once, so the same tile read as two different things
either side of one breakpoint.

The settling argument is not either board: it is that **this tile already exists on Home**
as `PortraitTile`, and `PortraitTile` draws the bed, the scatter and the closing rule at
every width with no `desktop:` gating. Two components with the same structure disagreeing
about which breakpoints the structure applies to is the bug, whatever a board shows. So
`AlumniCard` now mirrors `PortraitTile`: one shape, no branch.

Concretely, gone from it: `square="desktop"` (the `Tile` default, `true`, is every
breakpoint), `max-desktop:gap-4 max-desktop:py-3`, the `hidden … desktop:block` on the bed
and the scatter, `size-36 … desktop:size-auto desktop:w-4/5`, `mix-blend-luminosity …
desktop:mix-blend-normal`, `text-h6 … desktop:text-h5`, `text-micro … desktop:text-label`,
the two `desktop:text-text-tertiary`s, `desktop:line-clamp-3` and the rule's
`hidden … desktop:block`. What survives is the 4-column column of each pair.

Measured after: square at all four widths (1440 330, 1024 309, 768 350, 390 358) with both
pattern SVGs present at each. `Tile.square`'s `"desktop"` range now has no caller; it is
left in the map since the other ranges are used and the cost is one line.

The `sizes` hint changed with the geometry — the portrait is four fifths of half the tile,
so ~132px at 1440, ~124 at 1024, ~140 at 768, ~143 at 390: `(min-width: 668px) 160px,
40vw`, one fixed hint above the phone and a viewport fraction on it.

## 40. News & Events is the first secondary page, and the template for ~100 more

`/en/about/news-events` (Figma `4123:240887`) is the About page's shape with two things
added that only a **secondary** page has: a back-nav in the page's own utility slot, and a
sibling band before the footer. Both come from `derived` on the `PageResponse` — never from
a section — and neither had a renderer before this page.

### The route is `/about/news-events`

The brief called it `/about/news`. `design/tokens/sitemap.json` says `/about/news-events`,
and three places already linked there and 404'd: the header menu (`nav-content.ts`),
About's sub-page rail, and About's "All News & Events" CTA. Building the sitemap's path
resolves all three at once.

### This landing has no responsive boards, and that is not an oversight to work around

`NID-CONTEXT.md` §5.5 names the four page families laid out at every breakpoint — Home,
About landing, News **Archive**, Student Awards. Appendix A's key-board list agrees, and
`sitemap.json` carries a `responsive` array for Archive and Student Awards but only a bare
`board` for this page. `get_metadata` on the canvas (`0:1`) cannot be used to check: the
response exceeds what the transport will parse, the same failure the About pass hit. So
1024 / 768 / 390 here come from §5.3, the About boards' precedent and the brief's stated
defaults, not from drawings. Anything below 1440 on this page is therefore a derivation,
and a board — if one is ever drawn — outranks it.

### The page utility slot, and why it needs no subgrid

`GridItem` gained `place="page-utility"` (`laptop:-col-start-2 laptop:row-start-1`): the
last column of row 1 at 3 and 4 columns, leaving row 1 below that. `-col-start-2` is "the
last column" at either count without a per-breakpoint class, because line −2 is line 4 of
five and line 3 of four.

Unlike the section slot it names a row of the **page** grid, and that row is real: the page
title is the grid's first child. `place="utility"` needs its section to be a subgrid only
because "row 2 of this section" is not a row the page grid knows about. The back-nav pairs
it with `span="full-then-1"`, so below 3 columns it stops being a slot and becomes a
full-width band under the title, which is what the model means by the slot leaving row 1.

### `subgrid` composes with `span`, and subgrids nest

`GridItem`'s `subgrid` used to force `col-span-full`. It now emits `SPAN[span]` alongside
the grid classes, so a subgrid item still declares its width — `CardsSection` passes
`span={4}` explicitly. That change is what lets the feature card work: its cell is
`span="hero" subgrid`, nested inside the section's own subgrid, and the card's photo takes
`laptop:col-span-1 desktop:col-span-2` while its text takes one track.

The point is that no arithmetic is involved. A square photo two tracks wide is
330 + 24 + 330 = 684 at 4 columns, so the card is exactly two grid rows tall; at 3 columns
it is one track wide and one row tall. Measured 1038 × 684 at 1440 and 642.67 × 309.33 at
1024 — both exact. The first draft used a `w-grid-column` utility reading
`--nid-grid-column-width`; the subgrid needs no token at all, and the utility was not
added.

### Cards never enter the rail, so a card below a lead pins column 2

§37 established that column 1 is the rail at 3 columns and up. Cards that start on the
section's **title** row get that for free — the title already holds column 1 — which is all
`startOf` ever had to handle. A card that starts on a **fresh** row beneath a lead does
not: at 3 columns the rail tile is hidden and column 1 is free, so index 0 would drop into
it. `startBelowLead` pins every even index to column 2 at laptop, index 0 included. Both
helpers moved to `sections/parts.tsx` and are shared with `LinksSection`.

The rail tile itself is now `place="rail"` rather than flowed. On About it landed in
column 1 of row 2 by luck, because the section's links were pinned to the last column of
row 1 and pushed it there. The "2026" section has no links, so the tile would have taken
that cell — which the board gives to a card.

### `Cta` reads the arrow's side off its name

Back-nav draws its arrow **before** the label (`4322:517428`), at 24px and with no Icon
Button box, where every other CTA trails a 16px glyph inside one. The side is derived from
`icon === "arrow-left"`, not a new prop: `content-model.ts` derives the icon from
`targetType` and forbids authoring it, so a caller has nothing to set a side from. Nothing
else on the site uses `arrow-left`, so Home and About are untouched.

### The rest

- **`LinksSection` was reshaped.** It rendered one `LinkStack` in columns 2–3; the board
  draws the archive years one to a column across the content field (`4123:240894`). It now
  emits a `GridItem span={1}` per link with `startOf`. Nothing regressed: no `links`
  section existed anywhere before this page.
- **`LinkStack`'s `twoUpAtTablet` became `twoUp: "tablet-only" | "tablet-up"`.** The rail's
  sub-page links are two-up only at 2 columns; the sibling band is two-up from 2 columns
  **up**. That is the opposite range, so it is two named modes rather than a flipped
  boolean.
- **`GradientWash` gained `corner`** — `4932:576889`, the same seven-stop gradient at 20%
  as About's polygon on a different outline. Figma draws it as `wash`'s triangle at 150 and
  rotates the layer 180°; the rotation is baked into the path and the gradient line here
  rather than carried as a transform. `Title` takes a `wash` prop, default `polygon`.
- **No separator between the title row and the first section.** The board's four separators
  sit between sections, before the sibling band and before the footer. About renders one
  before its first section because an intro block precedes it; this page has nothing there.
- **The sibling band's separator belongs to the band.** Both are wrapped in the same
  `siblingBand.length > 0` guard, so an empty band leaves no stray rule. Verified by
  building with `siblingBand: []`: the rendered "More in About NID" drops from 2 to 0 and
  the page's `<hr>` count from 4 to 3.

### Where the board and the model disagree

- The **"Featured" section holds four articles** while `NewsArticle.featured` is capped at
  three site-wide (§8.5). It does not bite yet — the cards union cannot carry a
  `NewsArticle`, so the flag is unreachable — but the backend needs to know before it
  enforces the cap.
- **Lead prominence has no field.** "Featured" leads with a 3-column card and "2026" with a
  2-column one; both are `type: "cards"`, four items, no links. `CardsSection` takes a
  `lead` prop and the page names the featured section by id. It is deletable the day the
  cards union carries `NewsArticle`.
- **The sibling band labels Charter "Charter"**, where About's rail calls the same page
  "NID's 'Mandate'". Both are right: `siblingBand` entries carry `title`, `subPageLinks`
  carry an authored `label`.
- **The "2026" cards are lorem ipsum on the board** with empty tint images. The four
  Featured articles are the year's articles, so both sections list the same four records.
- **The board identifies About's placeholder card.** About's third news card ships as
  "Lorem ipsum" with a `TODO(review)` asking editors for the article. Its photo is
  byte-identical to this board's "Inauguration of the Incubation and Innovation Centre at
  NID Gandhinagar Campus" — that is the missing article. About's fixture is out of scope
  here and was left alone.

## 41. The pattern fields repeated when they should have scaled

Every `PatternField*` was a bare `<svg>` — no `viewBox` — holding a `<pattern>` at
`patternUnits="userSpaceOnUse"` with `width="81"`, painted onto a `100% × 100%` rect. With
no viewBox one user unit is one CSS px, so the unit stayed 81px whatever the tile did: a
wider tile revealed **more** repeats, a narrower one **cropped** them. The generated
header even said so ("the field is fluid rather than a fixed 4x4 of 81px units") as though
it were a feature. It is not what the boards draw — the field is a fixed composition, and
it should get smaller when the tile is squeezed and bigger when it is not.

The fix is a `viewBox` plus `preserveAspectRatio="xMidYMid slice"`. `100%` on the rect then
resolves against the viewBox rather than the CSS box, so the rect is exactly N×N units and
the whole composition maps to whatever size the element is.

**N is not one number.** A unit is 81px at the 330px reference tile, so:

| field | drawn on | units | viewBox |
|---|---|---|---|
| `PatternField1/2/3` | a whole tile | 4×4 | `0 0 324 324` |
| `PatternFieldAlumni` | the LEFT HALF of a tile | 2×2 | `0 0 162 162` |

Generating both at 4 would halve the alumni motif — the bed is `w-1/2`, so a 4×4 there is
twice the density the card shows. `FIELD_UNITS` in `scripts/generate-patterns.py` carries
the exception; everything else takes `FIELD_UNITS_DEFAULT`. The alumni bed now shares its
162 coordinate space with `PatternScatterAlumni`, which sits on the other half of the same
pair and was already emitted at 162.

`slice`, not `meet`, because one consumer is not square: About's student-awards CTA bands
are `aspect-[4/1]`. `meet` would letterbox them to a quarter-height sliver; `slice` covers,
scaling on the long edge and cropping the short one — so the band still reads as 4 units
across, which is what it was before. Verified by CTM rather than by eye (`getScreenCTM().a`
= 1.0185 on a 330px band, i.e. an 82.5px unit, four across): at band size the thumbnail is
genuinely misleading, and counting motifs in it gave the wrong answer twice.

Measured on the row-3 pattern tile: 1440 → 82.5px units, 1280 → 72.5, 1024 → 77.3, 768 →
87.5, 390 → 89.5. Always 4×4, only the scale moves. (The units do not shrink monotonically
with the viewport because the tile does not — a 3-column 1024 tile is wider than a
4-column 1280 one.)

`patterns.tsx` is GENERATED. This change is in `scripts/generate-patterns.py`; editing the
.tsx by hand is reverted by the next `npm run generate:patterns`.

## 42. §37's one exception went too — News's link is in column 2 as well

§37 moved "Read full mandate" and "Visit Student Awards Gallery" out of the rail at 3
columns and into column 2, and recorded that "All News & Events" **stayed at x=24**. That
exception is now gone: the design owner's call is that every cards section's utility link
sits in column 2, the start of the content field, at 3 columns.

The exception existed because §37 read the problem as *which column*, and answered it with
two `PLACE` entries that each pinned a row as well — `utility` (rail, row 2) for News,
`utility-field` (column 2, row 2) for everything else. News could not use column 2 because
its row 2 is already both square cards, and an explicitly-placed item would have been laid
**on top of** one: grid overlaps explicit placements, it does not push them aside.

The row was never the thing that had to be stated. Naming only the column and leaving the
row to auto-placement makes one rule answer both cases, because the algorithm finds the
first free cell in column 2 by itself:

| section at 3 columns | title row | row 2 | link lands |
|---|---|---|---|
| Student Awards | title · card · card | empty | row 2, column 2 |
| News & Events | title · lead card (2 cols) | two square cards in 2–3 | row 3, column 2 |

So `utility-field` is deleted and `utility` is `laptop:col-start-2 desktop:-col-start-2
desktop:row-start-1`. `CardsSection`'s `kind === "news" ? … : …` ternary on `place` goes
with it — the section no longer has to know which shape it is.

Measured at all five widths. At 1024 "All News & Events" moved from x=24 (row 2, beside the
cards) to x=357, y+334 (row 3, under them); "Visit Student Awards Gallery" held at x=357,
where §37 put it. 1440 (x=1086) and 1280 (x=966) are unchanged, both links still in the
last column of the title row, and 768 and 390 — where no `laptop:`/`desktop:` class applies
and the link simply flows last — are unchanged too. The /about/news-events sections carry
no links, so nothing on that page moves; an overlap check across every cell of every
section on both pages reports none.

## 43. The brand strip's page spacing belongs to the brand strip

The band under the header cleared `calc(1.5 * var(--nid-grid-row-gap))` — 36px at 1440.
The design owner's call is that it clears **one column gap**: the band reads as the first
thing on the page's grid, so the distance under it is the distance that separates two
columns. `--nid-grid-column-gap` and `--nid-grid-row-gap` happen to hold the same value at
every breakpoint, so the change is the 1.5 multiplier, not the token: 36 → 24 at 1440 and
1280, 30 → 20 at 768, 24 → 16 at 390.

The value moved INTO `BrandStrip` rather than being corrected in place. It was written out
at three call sites — `HomeGrid`, `/about`, `/about/news-events` — and the band is on every
page, so a fourth page is a fourth chance to type a different number. One `mb-gutter` on
the component is the whole rule, and the call sites are now bare `<BrandStrip />`.

`flush` is the opt-out, and it exists because one caller is not a page edge: `MainMenu`
draws the band inside the panel header, as a flex row's child that sets its own box. A
component that gives itself margin needs a way to not, or the next non-page caller
inherits page spacing silently.

The CLOSING strip's `mt` moved into the component unchanged, still
`calc(1.5 * var(--nid-grid-row-gap))`. It was not part of this call, so the two are now
deliberately asymmetric — 24px above the page, 36px below it. If they are meant to match,
it is the one `logo ? … : …` line in `BrandStrip`.

Measured on all three pages at all five widths: the opening band's computed
`margin-bottom` equals the live `column-gap` of the page grid at each (24 / 24 / 24 / 20 /
16), and the menu panel's band computes 0 top and bottom.

## 44. The gradient wash behind the page titles is gone

`Title variant="page"` drew a 20% seven-stop accent gradient behind the H1, desktop only —
the equilateral polygon 4932:576887 on About, the corner triangle 4932:576889 on News &
Events. Removed on the design owner's call. This is a deliberate deviation from
NID-CONTEXT.md §7.5 and from both boards, which still draw it.

What went with it, because nothing else used it:

- `Title`'s `wash` prop, and the `wash="corner"` at its one call site
  (`/about/news-events`). A prop that selects between two things neither of which is
  drawn is a trap, not an option.
- The `TODO(review)` asking whether primary → polygon and secondary → corner should be
  read off `page.template` rather than passed in. The question is settled by deletion.
- `WASH_SHAPE`'s `polygon` and `corner` entries in `home/parts.tsx`, and with them
  `GradientWash`'s `shape` prop and its two `shape === "wash"` branches
  (`preserveAspectRatio`, `absolute inset-0 size-full`). Home's Study tile is the only
  caller left, so its shape is inlined as `WASH`.
- The two `relative`s on the page title — the GridItem's was the positioning context for
  the absolutely-placed wash, the H1's put it above the wash. Neither has anything to
  relate to now.

`tablet:min-h-[150px]` STAYS. It reads as the wash's height (150 is the polygon's viewBox
height) but it is the title block's own: the H1 is vertically centred in it from `tablet`
up, at every width, while the wash was `desktop:` only. Measured after the change, the
title block is 684 × 150 at x=24 on both pages, unchanged.

The gradient itself is untouched on Home, where the Study tile still washes with it
(`nid-study-wash` present at 1440). Restoring the title wash is one revert of this commit.

## 45. Back-nav names where the visitor came FROM, not the parent in the tree

**Replaced by §209** (16 Dec 2026): a back link always names the page above, the document's
`parent`, else the route's fallback, and is in the static HTML. The trail below is gone.

The back link was `derived.backNav` — `parent.title` and the parent's path, computed
server-side by walking `Page.parent`. The design owner's call is that it names **the page
the visitor actually came from**, and renders nothing when there is no such page.

Usually those agree. They part the moment someone reaches News & Events from Home's "All
news" tile: the tree says "About NID" for ever, history says "Home".

`derived.backNav` is therefore UNUSED by the front end now. It stays in
`content-model.ts` — that file is the backend contract and is not ours to edit
unilaterally — so treat it as a field the API may still send and this site ignores.

**Why it cannot be server-rendered.** Where a visitor came from is not knowable at build
time, and the site is statically exported, so `headers()` (and with it Referer) is out —
CLAUDE.md forbids it in a layout anyway. The utility slot is empty in the static HTML and
fills in after hydration. That is the accepted cost of the behaviour, chosen knowingly.

**Why the trail is not `document.referrer`.** The referrer is set by the DOCUMENT load and
does not move when next/link soft-navigates, so after two in-app clicks it still names the
page the visitor entered the site on. The trail is a per-tab sessionStorage record instead,
and the referrer is only the fallback for the first page of a session — the one case a
per-tab store cannot have seen. Per-tab is also what makes "opened in a new tab" correctly
show nothing.

**Recording and rendering are separate components, and that is the bug this design
avoids.** `NavTrail` (locale layout) records on every page; `BackNav` renders on pages that
show a link. Folded together, a page with no back link never records its own visit — built
that way first, and arriving at News & Events from Home drew no link at all, because "/"
had never been written down. Home is exactly the page most visitors come from.

**Reading the store.** `useSyncExternalStore`, not state copied in from an effect: the
server snapshot is null, which is what the static HTML must contain, and
`react-hooks/set-state-in-effect` rejects the other shape. The snapshot is stamped with the
route it was computed FOR and a mismatch reads as null — without that, a soft navigation
renders one frame of the previous page's back link, because the store still holds it when
the new page first renders and the advancing effect has not run yet.

**Naming.** CLAUDE.md: the label names its destination, never "Back". So a route the site
cannot NAME is a route it will not link to. `routeTitle` in `nav-content.ts` is built from
MENU_SECTIONS plus Home, so it cannot drift from the menu; anything outside it, and every
external referrer, renders nothing rather than a nameless arrow.
(**Since §186** the name is the CMS menus' first, in the page's language, and `routeTitle` only
for a route they do not list; and a direct visit shows the document's `parent`, else the route's
fallback, where the table below says "not rendered".)

Verified end to end (no hydration warnings, all four routes still `○`/`●`):

| arrival | back link |
|---|---|
| direct load, fresh tab | not rendered |
| reload of the same page | not rendered — a page is never its own previous page |
| Home → "All news" | "Home" → /en |
| About → "News & Events" | "About NID" → /en/about |
| browser Back to About | "News & Events" → /en/about/news-events |
| from an external site | not rendered |
| hard load from /about, empty store | "About NID" → /en/about (the referrer fallback) |

Not on Home. `HomeGrid` is a bespoke bento with no title row and so no utility slot, and a
back link there would consume a tile cell. `NavTrail` still runs on it, which is the half
Home actually needs.

## 46. `data-theme` alone now re-themes, and Our Themes is why

`/en/about/our-themes` (Figma `4800:347502`) draws the ten palettes as ten full-width
cards, each rendered **in its own theme**. That is the whole page, and it could not be
built on the scoping the repo had.

### What was actually broken

`themes.css` declares layer 1 (65 primitives) under `[data-theme="…"]` and layer 2 (27
semantics) under `[data-appearance="…"]`. A custom property whose value is `var(--other)`
computes **where it is declared**, so `--nid-surface-raised: var(--nid-primary-100)`
resolves on `<html>` and inherits down as a fixed colour. An element that set only
`data-theme` therefore got its own primitives — live, correct, and read by nothing — while
every semantic token kept the page's already-resolved value. Measured before the fix, a
`data-theme="tanjore"` element inside a peacock page reported `--nid-primary-100` as
Tanjore's `#FFF0D4` and `--nid-surface-raised` as Peacock's `#CDFCFF`.

`README.md` promised the opposite ("scoped themes work for free … how a future Our Themes
page's theme cards will work") and has been corrected. `/swatch` and the theme menu were
never affected because both set **both** attributes.

### Why the page cannot just set both

`data-appearance` on a card pins it to one appearance. The card must follow the *visitor's*
light/dark choice, which is client state: the inline `<head>` script sets it before paint,
and `ThemeProvider` can only adopt it in an effect. A statically prerendered card would
ship `light` in its HTML and flip after hydration — ten cards flashing on a page that is
nothing but ten cards.

### The fix, in the generator

`design/generate.py` now emits each appearance block with a scoped descendant selector:

```css
[data-appearance="dark"],
[data-appearance="dark"] [data-theme]:not([data-appearance]) { … }
```

Layer 2 is re-declared on the scoped element, against **its** primitives, in the
**ancestor's** appearance. `data-theme` alone now means *this theme, the visitor's
appearance*; both attributes still mean *this exact theme×appearance*.

`:not([data-appearance])` is load-bearing and was nearly a bug. Without it the descendant
selector `[data-appearance="light"] [data-theme]` (0,2,0) outranks a self-declaring
element's own `[data-appearance="dark"]` (0,1,0), so a `/swatch` panel showing
Tanjore/dark inside the light page would have taken the light block. Excluding
self-declaring elements leaves them to their own rule, and the two compose: a
theme-only card inside a `data-appearance` panel follows the panel.

The regenerated `themes.css` diff is three selectors and nothing else; `verify:parity`
passes. Six assertions were added to `verify:tokens` (now **627**): an element with
`data-theme` only resolves that theme's `surface/raised` and `text/primary` inside a light
page and inside a dark one, and an element with both attributes still overrides the page in
either direction. Reverting the selector drops it to 623 — the four theme-only assertions
fail and the two both-attribute ones still pass, which is the proof that `/swatch` and the
theme menu are untouched by the change.

### The card is flex, not a subgrid

Inside the 1392-wide card: `24 pad + 282 motif + 24 + 330 title + 24 + 684 body + 24 pad`.
That puts the title at 354 and the body at 708, each exactly **24px left of** the page's
column origins at 378 and 732 — the card's own padding shifts them. A `GridItem subgrid`
would snap them back to the columns and the card would stop matching the board. Measured
at 1440: title x 354 against column 2 − 24, body x 708 against column 3 − 24, widths
282 / 330 / 684. So the three parts are plain flex, sized from the card.

The flex bases are the board's widths and sum with the two gutters to 1344 — exactly the
card's content box at 1440.

**The row is four columns only, and it needs `desktop:flex-nowrap` to be a row at all.**
Both facts came out of measuring, and the first draft got both wrong.

Three columns gives the card 928px against a row that wants 1344, and the row was applied
from `laptop` up. The assumption was that flex would shrink the three parts to fit. It does
not: the container must be `flex-wrap` below 4 columns, because that is how the body drops
onto its own line, and **a wrapping flex line wraps before it shrinks**. So everywhere the
box was narrower than 1344 the body broke onto a second line and the motif slot — the only
part that grows — swallowed the slack. At 1280 that measured motif 830, body 684, and 500px
of dead space; at 1024 it was worse. That is what "the card doesn't look good at 3 columns"
was.

Two changes, both one word. The row moved from `laptop:` to `desktop:`, so at 3 columns the
card takes the same stacked shape it already had at 2 and 1 — motif and name on one line,
body full width beneath, which at 928px is a comfortable measure. And the container is
`desktop:flex-nowrap`, so within 4 columns the three parts shrink in proportion rather than
wrapping. `ThemeMotif`'s `card` size steps with them (`size-16 desktop:size-20`).

Measured after: 1440 and 1600 give the exact 282 / 330 / 684 with the name at column 2 − 24
and the shortest cards at the board's 132; 1280 shrinks to 247 / 289 / 600 on one line;
1279 down to 390 is stacked with the body at the full content width; no horizontal overflow
at any width.

This deviates from the brief, which asked to keep the three-part row at 4 **and** 3
columns. The row cannot hold its proportions at 3 columns — 1344 into 928 — and forcing it
is what looked wrong.

### Where the board and the build differ

- **The card is 160px tall, not 132, for six of the ten themes.** The board's uniform 132
  is three lines of body copy — but Figma rendered those paragraphs in Futura PT Medium,
  because Appendix B records that *"the ten Our Themes paragraphs have no text style
  applied"* as a casualty of the Tonos font failure. Their metrics (16/28, 0.01em) are
  exactly `Body/Base/Regular`, so the intended face is the body face, and Tonos is wider:
  peacock, indigo, henna, yoga, khadi and terracotta run to four lines. Kept as Tonos —
  the token system is right and the board's height is an artifact of the fallback — and
  flagged for the designer, who can shorten the copy or confirm Futura.
- **The theme name is `text/tertiary`, not an accent token.** Scoped, it is that theme's
  tertiary text colour.
- **The subtitle is one step darker than the board.** The board sets the italic sub-line on
  `text/quaternary`, which `CLAUDE.md` documents as deliberately below WCAG AA and
  decorative-only. This is a sentence of content, so it is drawn on `text/secondary`.
- **No separators and no sibling band.** The board has neither, although News & Events has
  four separators and a band and both pages are children of About NID. Followed the board;
  the inconsistency is a designer question.
- Tanjore and Tiger share `surface/raised` (`#FFF0D4`) in light, so the ten cards show
  nine distinct surfaces. That is the palette, not a bug.

## 47. The craft pattern shimmers on hover, one sub-pattern at a time

Each craft field is a 4x4 grid of an 81px motif, and in Figma that motif is a
COMPONENT SET of four variants, not one drawing — `Patternimate-1/2/3` (nodes
569:40620, 671:53051, 677:41324). The name is the brief: Pattern + animate.
Hovering one sub-pattern cycles that sub-pattern through its four frames.

Three things had to change.

**A `<pattern>` paint server cannot be hovered.** The fields filled one `<rect>`
from `url(#nid-patternfieldN)`, so the whole 4x4 grid was a single element and
there was nothing per-unit for `:hover` to select. An animated field now emits
its 16 units as real `<g>`s, each stacking the four frames as `<use>`s of four
`<defs>` groups. Each unit also carries `<rect fill="transparent">` as a hit
area — `fill="none"` draws nothing AND receives no pointer, which reads as the
hover simply not working.

**The frames had to be extracted.** `home-patterns.json` held one frame per
field. `scripts/extract-pattern-frames.py` decodes all four out of a screenshot
of each component set, which is exact rather than approximate: a variant renders
at 24x24 px for a 24x24-CELL motif, so it is one pixel per cell and the PNG is a
lossless statement of the geometry. It is checked against what the file already
had — frame 0 IS that geometry — and the run fails on any drift. All three
agree cell for cell: 64/64, 96/96, 84/84.

The frames are not just cells appearing and disappearing. They also **rotate the
three accent colours** through the motif, which is why the reference for this was
the Colour foundations file and not a motion one.

**The run is BOUNDED and the delays are POSITIVE**, and those two facts are the
same fact. It first shipped endless — hover and it shimmers until you leave —
staggered by four NEGATIVE delays on an infinite animation, which begins
mid-cycle immediately. The design owner's call is that a hover must not animate
for ever, so the count is now finite (`--nid-pattern-cycles`, 3).

Negative delays do not survive that change. With a finite count each frame
reaches its last iteration at a different moment, so the run ends raggedly: the
later frames stop while frame 0 is still mid-cycle holding opacity 0, and the
sub-pattern goes BLANK for the tail — 450ms of nothing, at the old timing.
Positive delays end it cleanly instead, because a frame that has not started yet
falls back to the base rule, and the base rule is already the resting state
(frame 0 opaque, the rest transparent). The run therefore ends ON frame 0 with
the stragglers all in their off windows.

No `animation-fill-mode` either way: `backwards` would apply each frame's 0%
(opaque) state before its turn came and show all four at once.

Both numbers are custom properties on `.nid-pattern-unit`, because the duration
is not settled: `--nid-pattern-step` (320ms, how long one frame is held) and
`--nid-pattern-cycles` (3). The first version held a frame for 150ms and read as
a flicker rather than a shimmer.

Only frame 0 is painted at rest, so an untouched field looks exactly as it did
before any of this existed.

This is a pattern animation, so it is gated on `prefers-reduced-motion`, which
CLAUDE.md § Icons and motion asks for by name. It does not breach the "hover is
colour only, never a transform" rule either: nothing moves or scales — which
cells are painted, and in which accent, is the whole change.

**Leaving does not cut the run short**, and CSS alone cannot express that: the
animation hangs off `:hover`, so the frame the pointer leaves on is the frame
the unit is stuck with. `PatternShimmer` (locale layout) latches a class on
`pointerover` and drops it when the run ends, and the animation hangs off the
latch as well as `:hover` — so it degrades to "runs while hovered" with no
JavaScript. One delegated document listener, not one per unit: there are 48 on
Home, `pointerover` bubbles, and making `PatternTile` a client component would
ship ~1100 lines of generated SVG to the browser as JavaScript.

The latch is released by the FIRST frame's `animationend`, not the last. The
frames are staggered, so the last one's animation outlives the visible run by
`3 x --nid-pattern-step` — a second of nothing moving, during which a hover
would do nothing. The first frame's end IS the visible end: it reverts to the
base rule, which paints it, while every straggler sits in an off window.
Dropping the class cancels those stragglers, which costs nothing because they
are invisible and already at their base value.

Verified in the browser at 1440. 48 units on the page; at rest frame 0 is opaque
with `animation-name: none`; **a hovered unit's neighbour keeps
`animation-name: none`**. Hovering samples the visible frame as

    f0 0-250  f1 333-501  f2 585-838  f3 920-1171  f0 1252-1503  ...  f3 3507-3755  f0 3838+

— three clean cycles at ~320ms a frame, **no blank periods**, resting on frame 0
from 3.8s and staying there while the pointer remains. With the pointer moved
away 120ms in, the run continues untouched to the same 3.67s and the latch
releases at 3.76s; the neighbour is never latched; hovering again after that
replays it. Under `prefers-reduced-motion: reduce` all four frames report
`animation-name: none` and the field holds frame 0 whether latched or not.

Scope is the three home fields. `PatternFieldAlumni` has no component set with
variants, so it keeps the old `<pattern>` fill — the generator branches on
whether a field has `frames`, and static fields emit byte-identical output.

## 48. The alumni tile opens on hover, and the Figma variants say by how much

`Notable Alumni` is the one home portrait tile that goes somewhere. On hover the
name and bio rise, a visit arrow appears under them, the overline darkens and
the closing rule lights. The component set is `549:37812`, whose two 330x330
variants (`Property 1=Default` and `Property 1=Variant2`) are the whole spec.

They were read by decoding a screenshot of the set and profiling the ink row by
row — the same trick as §47, and the reason is the same: the variants are
stacked in one render, so one screenshot carries both states and the numbers can
be compared against our own render at the same scale rather than eyeballed.

| | Default | Variant2 |
|---|---|---|
| overline ink | y172-181, text/quaternary | y172-181, **text/primary** |
| name ink | y219-239 | **y197-216** |
| bio ink | y252-265, y272-285 | y230-243, y250-263 |
| arrow | absent | **y286-300**, ~15px, icon/quaternary |
| closing rule | border/subtle | **border/primary** |

So the rise is **22px**, the overline goes quaternary to primary, and the rule
goes subtle to primary. Three of those were wrong in the first cut and the
profile is what caught them:

- **The rise was 5px, not 22.** The arrow slot had been reserved at rest, the
  way ListTile reserves its row arrows — but Default has NO arrow and sits its
  name 22px lower, so reserving the slot spends the movement before it starts.
  The slot now opens from zero, and a `min-h-[10px]` floor under the collapsing
  spacer stops the name going flush against the overline.
- **The arrow was half size.** The glyph occupies x7-x17 of a 24 viewBox, so
  `size-4` draws 8px of ink where the variant measures 15. It is `size-8`, and
  the slot is taller than the icon because the icon sits at the slot's top —
  growing the slot is what lifts the arrow clear of the rule.
- **The rule did not light at all**, and `border/default` was the wrong guess
  for it; the variant's value is `border/primary`.

`flex-grow` carries the movement because it interpolates and `justify-content`
does not. `motion-safe:` gates the TRANSITION only, not the state change: under
prefers-reduced-motion the tile still opens, instantly. That differs from
RosterTile, which suppresses its avatar fan outright, and the difference is what
each is for — the fan is a flourish, this movement is what makes room for the
arrow, and suppressing it would leave a linked tile with no visible affordance.

The NAME is the link and `after:inset-0` stretches its target over the tile, so
the accessible name is the person rather than "read more" while the click target
is still the whole tile (ListTile's whole-row reasoning). The destination is
`/people/alumni` — "Notable Alumni" in sitemap.json and in the main menu, which
is also what the tile's own overline says.

`href` is optional on the portrait kind, and the rule is that the hover follows
the destination: an arrow promising somewhere to go that does not exist is worse
than no arrow. When this was written only the alumni tile had one, so Pride of
NID rendered no link, no arrow and no hover at all.

**Superseded for Pride of NID (§51).** `/people/pride-of-nid` is in
sitemap.json — "Pride of NID", which is what the tile's own overline says — so it
now sets `href` and opens exactly as the alumni tile does. The RULE is unchanged
and still governs: a portrait tile without a destination still renders no arrow.

Measured against the variants after the change, every row within 0-3px and every
colour matching. The residual 2-3px is the rest state's own baseline (our
overline sits 2px lower than Figma's), constant across both states, so the
DELTA — which is what this note is about — is exact.

## 49. The back link was missing on the deployed site only, and `trailingSlash` is why

Reported as an offline bug: on `/en/about/`, disconnect, click News & Events,
reconnect, reload — and the page comes back with no link to About NID. The
offline detour turned out to be a red herring. The link was missing on the
DEPLOYED SITE ALWAYS, in every navigation, with a perfect network. That is just
how it came to be noticed.

`next.config.ts` sets `trailingSlash: true` only for the Pages export
(`GITHUB_PAGES=true`). So `usePathname()` reports `/about/` there and `/about`
under `npm run dev` — while every authored href in `nav-content.ts`, and so
every `ROUTE_TITLE` key, is `/about`. The trail recorded the route faithfully
and then could not name it:

```
trail stored:  {"prev":"/about/", "current":"/about/news-events/"}
ROUTE_TITLE:    "/", "/about", "/about/news-events", ...
routeTitle("/about/") -> undefined
```

`BackNav` bails on `!route || !label`, so an unnamed route renders exactly like
no previous page at all — the two states are indistinguishable, which is why
this failed silently rather than loudly.

The normalisation already existed and was wired to only half the inputs.
`toRoute()` strips the trailing slash for the referrer, and its own comment says
`/en/about/` and `/en/about` must not become two entries in the trail — but the
router's own pathname reached `advance()` and `previousRoute()` raw, through a
`normalise()` that handled only the `""` locale root. It now strips trailing
slashes too, which is the one choke point both `NavTrail` and `BackNav` already
funnel `usePathname()` through.

Verified by driving the real static export with Playwright, before and after:
online soft navigation and the reported offline-then-reload sequence both went
from no link to `About NID -> /en/about/`. A direct load with an empty trail
still correctly renders nothing — there is no previous page in that tab.

The general rule, now in CLAUDE.md § Rendering: anything keyed by route must
strip the trailing slash, or it works locally and fails only on the deploy.

**Since §186** a trail route is named first by the CMS menus' route → label map (NavTrail's
`titles`), then by `routeTitle`. The map's keys are the menus' hrefs, which `pathOfCmsSlug` gives
without a trailing slash, so the same normalised route looks both up.

## 50. The rail pattern was desktop-only on News, and the rail cell exists at 3 columns

Third time this shape of bug has come up: §38 fixed it for About's `cta` tile, and this is
the same mistake on the tile §38 explicitly left alone.

News & Events drew nothing below 1280. Its two `CardsSection` rail tiles and the
`SiblingBand` tile were all `hidden desktop:block`, so at 3 columns the page showed an
EMPTY column 1 beside the cards — the rail cell is there, the same 309px square the 1440
board fills, and nothing was in it. At 2 and 1 columns the craft field left the page
entirely.

The reason it was written that way does not survive contact with the grid: `PLACE.rail`
was `desktop:col-start-1 desktop:row-start-2`, which reads as "the rail is a desktop
thing". It is not. §37 established column 1 as the rail **at 3 columns and up**, so the
placement was one breakpoint short of the concept it names. It is now
`laptop:col-start-1 laptop:row-start-2` and the tiles are drawn at every width.

Two things this had to get right, and both were measured rather than assumed.

**Below laptop there is no rail, so the tile must not take a card's cell.** First attempt
left the tiles at `span={1}`; at 768 the band landed in a card slot and shoved the square
cards sideways into a different pairing. `span="full-then-1"` is the shape that was
already needed — the whole row below 1024, one column at 3 and up — so the band reads as a
divider between the lead and the squares instead of competing with them. Card positions at
768 are then identical to before except for the vertical offset the band itself adds.

**The square is only right where a rail cell exists.** `aspect-square` at 2 or 1 columns
is a hole, not a tile — §38's words for the same problem. So the band proportion is
`aspect-[4/1]` below laptop, `aspect-square` at laptop and up.

`band` is a PROP, defaulted off, and that is the part worth remembering. Changing
`PatternTile`'s bare branch directly also changed **Home's bento tiles** — they went from
350x350 to 350x88 at 768 — which is exactly what §38 meant when it scoped itself to "one
tile" and named Home's as untouched. Home's tiles are the composition, not a decoration
beside it; they stay square at every width. Caught by measuring Home, not by reading it.

Measured after, on a real server at all four widths: news-events 330x330 / 309x309 /
720x180 / 358x90, about unchanged at 1440 and gaining its sibling-band tile at 1024 and
below, home square at every width (330 / 309 / 350 / 358), and no horizontal overflow on
any page. Card boxes on news-events at 1440 and 1024 are byte-identical to the baseline.

## 51. Pride of NID opens on hover now, because its destination exists

§48 built the portrait tile's hover open — the spacers collapse, the arrow slot
opens, the closing rule lights — and gated all of it on `href`, because an arrow
promising somewhere to go that does not exist is worse than no arrow. At the time
only the alumni tile had a destination, so Pride of NID sat inert beside its twin.

`/people/pride-of-nid` is in sitemap.json, titled "Pride of NID" — which is
exactly what the tile's overline already says, the same relationship the alumni
tile has with `/people/alumni`. So the tile sets `href` and gets the whole hover
for free: no component change, one line of content.

The rule §48 states is unchanged and still governs. A portrait tile with no
destination still renders no link, no arrow and no hover — `PortraitTile` reads
`tile.href` and nothing else. What changed is a fact about the content, not the
policy, and §48 has been corrected in place so it no longer reads as though Pride
of NID were permanently destination-less.

## 52. Charter is the first page built on `text` sections, and the body clamps at every width

`/en/about/charter` (Figma `4118:205415`) is News & Events' secondary template (§40) with the
section bodies filled in. `sitemap.json` already carried the route, `PAGE_ID.charter` already
existed, and three places already linked there and 404'd — About's sub-page rail, About's
"Read full mandate" contact and News & Events' sibling band.

Like §40 and §46 this page has **no 1024 / 768 / 390 boards**: `sitemap.json` gives it a bare
`board` key where History next to it has `mobile` and Archive and Student Awards have
`responsive`. Everything below 1440 is derived from NID-CONTEXT §5.3 and the two pages'
precedent, and a board — if one is ever drawn — outranks it.

### Section bodies are Body/Large, and nothing had ever rendered one

`TextSection` shipped with About and was never exercised: About's content is a hero, a
standfirst and three `cards` sections. Its body was `text-body` (Body/Base, 16/28). Both
Charter bodies are `Body/Large/Regular` on the board (`4118:205433`, `4118:205439`), so it is
now `text-body-lg`. Nothing regressed, because nothing else renders a `text` section.

The colour is the one place the board contradicts itself: the visible "Focus body" is
`text/secondary` and the hidden "Full text" `4364:189043` is `text/primary`. Kept
`text/primary` — it is body copy, and that is the legible one.

### The clamp is one shared component now, and it is measured, not assumed

The board draws the Ten Mandates body twice: a short "Focus body" and a hidden 900px "Full
text", which is how a designer draws a clamp. In code it is one `body` string.
`Standfirst` already had exactly this behaviour for the phone standfirst, so it was extracted
to `ClampedProse` and both use it — one "See more" on the site.

Two things about it are deliberate:

- **Paragraph spacing is a margin (`[&>p+p]:mt-4`), not a flex `gap`.** The clamp sets
  `overflow: hidden` with `-webkit-line-clamp`, and a gap-spaced flex stack loses its rhythm
  the moment the clamp takes over the display.
- **The button stays mounted here and toggles**, so `aria-expanded` genuinely flips and the
  glyph swaps `plus` → `minus` against a new `Page.seeLess` key. `Standfirst` keeps its
  shipped one-way behaviour (`reCollapse={false}`, the button unmounts) — the 390 board draws
  "See more" and no way back.

Clamping ten sibling paragraphs is riskier than clamping one, so it was measured in two
engines rather than eyeballed. Chromium and Firefox agree **exactly**: collapsed height 318
at 1440 in both, identical paragraph boxes, `-webkit-line-clamp: 9`, `overflow: hidden`.
318 is 9 × 30 (nine line boxes of Body/Large) + 3 × 16 (the three paragraph margins those
nine lines span), and the board's own "Focus body" is 270 = 9 × 30. A paragraph-count clamp
was the standing fallback and was not needed.

Note the computed `display` reads `flow-root`, not `-webkit-box`: Tailwind v4's `line-clamp`
utility no longer needs the old box display. The clamp is still applied — read
`-webkit-line-clamp`, not `display`, if you are checking it.

### `Cta` reads a LEADING glyph off the icon name too

§40 established that the arrow's side comes from `icon === "arrow-left"`, never from a prop,
because the model derives the icon from `targetType` and forbids authoring it. The Act row
(`4140:246796`) needs a file glyph **before** the label *and* keeps its trailing arrow, so
`icon === "document"` now means exactly that. Still no `iconPosition` prop.

The glyph is Phosphor **FileText**, the component the board instances (`1:15`). Its path data
is the board's own export transcribed verbatim with the fill swapped for `currentColor` — a
filled glyph like `arrow-arc-left`, not one of the stroked UI marks. It was not redrawn from
primitives; an approximation does not sit right beside the others.

### The rail is contacts, and a page-level link has nowhere to live

The board's rail block is three rows on a 64px pitch: `info@nid.edu`, the phone, and the Act.
The first two are `Page.contacts`. The third is a **link**, and `Page` has no link slot at
all — the same gap §33 hit with About's "Read full mandate" and proposed `Page.introLinks`
for. It rides on `contacts` the same way, as a path-valued pair.

`ContactList` therefore has to get a `targetType` back out of a `LabelValue`, which
`contactCta` does by sniffing the value: `@` → email, `+`/digits → phone (both with **no**
icon, NID-CONTEXT §7.1), `/…​.pdf` → document, `/` → page. It returns `null` for anything
else and the caller falls back to label-over-text — that branch is load-bearing, not tidy-up:
a contact is not always a link (a postal address, an office name) and a guessed scheme would
ship a dead anchor. Asserted both ways: About's rail still renders exactly one CTA row and no
label-over-text block.

### Where the board and the build differ

- **No page-title wash.** The board's `4932:576897` is a 150 × 150 gradient square in the
  title's parent frame. §44 removed the wash from page titles on the design owner's call, so
  the repo wins over the board. `tablet:min-h-[150px]` already holds the 150px block.
- **The three images are placeholders, drawn as the board draws them.** The hero
  (`4118:205429`) and both section images (`4140:246793`, `4140:246794`) are empty
  `accent/subtle` rectangles labelled "replace with source" — the hero with the 64px
  top-left radius §8.6 gives a secondary hero, the section images square-cornered. They are
  built as exactly that: a flat `accent/subtle` field at the right crop, `aria-hidden`
  because it says nothing. That keeps the board vertical rhythm, which the row heights
  assume. `ImagePlaceholder` is scaffolding with one job — the day an asset lands the caller
  renders `TileImage` on it and nothing around it moves. One `TODO(review)` in the fixture
  names all four missing assets, the Act PDF included.

  This reverses a first pass that rendered nothing, on the reading that a tinted box is the
  empty scaffold NID-CONTEXT §8.3 refuses. It is not: §8.3 is about a SECTION with no content
  at all, and both sections here have a title and a body. An unfilled image slot inside a
  section that does have content is a different thing, and the board is explicit about how it
  looks while the asset is outstanding.

- **The intro and the Mandate body open with the same sentence.** That is what the board
  draws — `4118:205430` and the first paragraph of `4118:205433` are identical. Kept as
  drawn; a designer question, not a transcription slip.
- **The Act link 404s until the PDF is supplied**, and it is the one anchor on the page with
  `target="_blank"` and no `/en/` prefix. Correct: `linkNewTab` returns true for `document`
  and a PDF is not a locale-prefixed route.
- **The section image's pattern tile is reached by flow, not `place="rail"`.** `place="rail"`
  names row 2 of a **subgrid**, which `CardsSection` is; a text section is a run of siblings
  on the page grid, where row 2 is the page's row 2. It is `span="full-then-1" start={1}` in
  source order before the image instead. Both tiles render here, beside the two section
  placeholders.

  **Which field a tile draws is per section, and the numbering is a trap.** `PatternTile`s
  `seed` indexes `FIELDS = [PatternField1, PatternField2, PatternField3]`, and
  `design/assets/patterns/home-patterns.json` records which Figma layer each field was
  parsed from — the two numberings do **not** line up:

  | seed | component | Figma layer | drawn on Charter at |
  |---|---|---|---|
  | 0 | `PatternField1` | Patternimate-2 | Mandate (`4906:365778`) |
  | 1 | `PatternField2` | Patternimate-3 | the sibling band (`4906:361262`) |
  | 2 | `PatternField3` | Patternimate-1 | The Ten Mandates (`4906:362880`) |

  The first pass hardcoded `seed={0}` for every text section, so both sections drew the same
  field where the board draws two different ones. `TextSection` takes a `patternSeed` and
  the page names it per section id, the same shape as the clamp. Read the JSON table before
  setting one — "Patternimate-1" is not `PatternField1`.

Measured at 1600 / 1440 / 1200 / 1024 / 900 / 768 / 430 / 390: shell = min(viewport, 1440),
no horizontal overflow at any width, all four titles on the column-1 origin (x = 24 at 1440),
back-nav in the last column of row 1 at 3–4 columns and a full-width band below, four
separators at 2 columns and up and **none** at 1 column, five sibling links, the three image
placeholders present at the board crops, and every internal page href `/en/`-prefixed with
no target.

---

## 53. GitHub Pages is gone; the site deploys on Vercel

The site is deployed on Vercel as an ordinary `next build`, so everything that existed
only for the Pages static export (§16) was removed (2026-09-21):

- `.github/workflows/deploy-pages.yml`, `npm run build:pages`, and `public/index.html`
  (the meta-refresh stub for `/`; on a server build `src/proxy.ts` redirects `/` → `/en`).
- The `GITHUB_PAGES` branch in `next.config.ts` — `output: "export"`, `basePath`,
  `trailingSlash` and `images.unoptimized`. next/image now always optimises through
  `/_next/image`.
- `NEXT_PUBLIC_BASE_PATH` and `assetPath()`. A `public/` path is served at the site
  root, so `mediaAsset()` stores it as-is and the hero film's `src` is a plain literal.

Kept on purpose: the trailing-slash stripping in `nav-trail.ts` (§49). Nothing sets
`trailingSlash` now, but it is one regex, and without it turning the option back on would
silently lose the back link again.

If the site ever needs to be static again, don't bring back `output: "export"` as it was.
It can't run the proxy, and every `public/` path would need a base-path prefix again.

## 54. Cards never enter the rail, at any count; content links only point at built pages

Two fixes the News & Events CMS wiring exposed (2026-09-21). Neither is News-specific.

### The rail rule is a function of position, not a list of indices

§40's `startBelowLead` pinned every even card to column 2 at **3 columns only**. At 4
columns nothing was pinned, so a news section's 5th or 6th card wrapped into column 1 —
the rail. No fixture section ever had more than 4 items; the CMS's "Latest News" has 6.

Measured on the rendered page: 4 × 330 at 1440 and 3 × 309 at 1024 (rail + 3 or 2 content
columns), 2 × 350 at 768 and 1 × 358 at 390 (no rail; the title is a band). Both lead
cards are ONE grid row — the feature is 684px tall at 1440, not two row tracks — so the
rail tile is always in row 2.

`startIn(index, field)` in `sections/parts.tsx` replaces `startBelowLead`. A `CardField`
says how many content cells row 1 leaves beside the title (`open`, after a wide lead's 2
tracks, a feature's 2 or 3, and a desktop utility slot) and from which row an opening
card is pinned (`pinFrom`). A card that opens a row at or after `pinFrom` gets column 2;
the START table did not need extending. `startOf` is `startIn` over the plain title row.

Byte-identity for every section that existed was a requirement, and it forces one
asymmetry: news sections pin row 2 at laptop but not at desktop. The rail tile already
holds column 1 of row 2 at both, so the laptop pin is redundant — it is what
`startBelowLead` emitted, and keeping it keeps every existing section's classes. Verified
exhaustively against the old functions for 1–12 items × both leads × with/without links,
and in the browser for 1–8 items × both leads × 1600…390 (128 cells, 0 failing; the old
rule fails 14 of the 5–8 cells). It also fixed a latent case: a campus/alumni section with
links and 3+ cards dropped card 3 into the rail at desktop.

### The route gate

`BUILT_ROUTES` / `isBuiltRoute()` / `builtHref()` in `src/lib/content/links.ts` are the
one judgement of whether a route has a page. `scripts/lint-routes.mjs` (in `npm run lint`)
fails when the list and `src/app/[locale]` disagree in either direction.

- A **card, list row or whole-tile link** with no page renders unlinked — same layout, no
  anchor, no hover, not focusable. Cards ask `cardHref()` at render (a `Page` has no href to
  strip); Home rows and tiles have theirs removed by `gateHome()`.
- A **CTA or link-list entry** with no page is dropped by `gatePage()` / `gateHome()` — a
  call to action that does nothing reads as broken. A links section that empties goes
  whole, in the data, so no separator is drawn for it (News & Events' Archive, today).
- The **header menu and footer** are exempt — they publish the sitemap ahead of the build —
  and get `prefetch={false}` instead, as does the header's Apply link.

Every page logs `[routes] <path>: …` — the distinct missing routes by prefix, the
page-build backlog — and a CMS-fed page's `[cms]` line ends `unlinked N cards, dropped M
links (no route)`.

Why this mattered beyond honesty: Next prefetches every in-viewport `<Link>`, and in
headless Chrome a prefetch of a route with no page never completes. Enough of them (the
live News & Events page had 13 article links) exhausted the per-host connections and
`npm run screenshot` timed out. With the gate it completes in one run.

---

## 55. History: the first `rail` section, `keyInfo`, and clamps counted in lines of text

`/en/about/history` (Figma `4118:208773`, mobile `4184:252521`) is Charter's template (§52)
with its build and its CMS wiring landing together. Unlike Charter it has a 390 board;
1024 and 768 are derived from §5.3 and the built pages.

### The rail block is `Page.keyInfo`

The model calls `keyInfo` the "rail block beside the hero" and `contacts` the thing
"surfaced in column 4 of the first text section", and the 390 board names this frame
"Key Info". History uses `keyInfo`; Charter ships the same block on `contacts` (§52). The
two pages now disagree, deliberately, with a `TODO(review)` in the History fixture
proposing Charter move. `ContactList` takes either — it only sees `LabelValue[]`. The route
gate now filters `keyInfo` as it does `contacts`; no other page has any.

### A clamp is counted in lines of TEXT, not board height ÷ line-height

The boards draw each clamp's visible height — History's 300 / 240 / 210px — and the
obvious reading is 10 / 8 / 7 lines at 30px. Built that way, measured at eight widths,
three of the four "See more" controls at 768 and up **revealed nothing**. The boards
separate paragraphs with a blank 30px line; `ClampedProse` uses a 16px margin, and
`line-clamp` counts lines of text only. Past Directors is seven one-line entries: 210px on
the board is four entries and three blank lines, and a seven-line clamp shows all seven.
Counted in text lines the boards say **Origins 9, The Sarabhais 7, Past Directors 4**,
which is exactly the copy each visible node shows.

`ClampedProse` takes a line count (`LINES`, complete class strings — never an
interpolated `line-clamp-[N]`) beside its two named presets, which are unchanged.
Faculty Stalwarts is plain at 1440 and clipped to seven lines at 390, which is precisely
the existing `phone-7`; clamping it at nine everywhere left a dead control at 1440.

### "See more" renders only when the clamp hides something

A fixed line count still fits short copy at some widths: Origins is nine lines at 1200,
900 and 768. `ClampedProse` now measures, with a `ResizeObserver`, and drops the control
when nothing is clipped. The test is "more than half a line hidden":
`scrollHeight − clientHeight` measured 4px over the truly hidden height on every body,
and exactly 4 when nothing was hidden, so a zero threshold reports phantom clipping. The
state starts `true`, so the server HTML is the clamped-with-button state it always was —
About and Charter are byte-identical — and Charter's Ten Mandates still clips at every
width (+242 to +544px on expand), so it keeps its button everywhere.

### The first `rail` section

`RailSection` renders `groupBy: "none"` only; a grouped rail's data arrives in
`PageResponse.groupedItems` and bucketing `items` on the client is what CLAUDE.md forbids,
so that path is a Stage 3 `TODO(review)`. It is a subgrid like `CardsSection`, because its
"All Faculty Stalwarts" CTA is the section's utility slot. That link goes to `/people`,
which is not built, so today the route gate drops it.

Portraits are two-up at every width — §5.3's "portraits stay two", and the 390 board's
171 + 16 + 171. At 2–4 columns each card sits on the page's tracks (columns 2–3 at 3 and
4, the even cards pinned to column 2). At 1 column the page grid has one track, so the
cards sit in a two-column grid of their own, `tablet:contents` above that. It is the one
nested grid on the site and it adds no margin or gutter. `startIn` was not used: it
assumes three across at 4 columns, and the board draws two.

`PersonCard` is not `AlumniCard`: that is Home's tile (pattern bed, intro, rule) with no
change of shape below 1280, whatever the manual says. They share `TileImage` in a circle.

### No craft tiles on this page

History's 1440 board instances no pattern field — beside the section images or in the
sibling band. `TextSection` and `SiblingBand` gained `pattern` (default `true`, so Charter
and News & Events are unchanged) and History turns both off. Whether that is intended is a
`TODO(review)`.

### CMS: intro source, title-matched text sections, and the switch-over proof

`PageMergeConfig` gained `intro: "firstTextBlock" | "heroText" | "static"` (default
`firstTextBlock`, About's shape) and `contactsTo: "contacts" | "keyInfo"`. On History the
first SPECIFIC section is the Origins **body**; read as the standfirst it would also have
consumed the section so that it could not feed Origins. A `{ textTitle }` rule feeds a
text section's body from the SPECIFIC section of that title — exact and case-insensitive,
never fuzzy. A SPECIFIC section has no machine key, so an editor renaming it drops the page
back to its fixture: safe, logged, and the reason Section needs a stable `key`.

A mock serving the full document (five more titled sections, a `person` STRUCTURED
section, contacts) built to `api=` every unit except `backNav` and `siblingBand` — the
switch-over works before the CMS is seeded. Against the live document, 5 of 13 units come
from the API. Its "Origins" is a merged narrative that repeats what the fixture's India
Report and Sarabhais sections say, so the live page reads with that overlap until the
five other sections are seeded.

---

## 56. Campuses: the block-slice shim, `PageHero`, and the title wash (closed)

### The block-slice shim

The CMS sends Campuses' prose as ONE SPECIFIC section, "About", whose five TEXT blocks are
the board's three sections run together: blocks 1–3 are About, 4 is The Three Campuses, 5
is Visiting NID. A `textTitle` rule may now carry `blocks: [from, to]` (1-based,
inclusive), which slices that section's TEXT blocks into one fixture section's body.
Several slice rules may share a section; a whole-section rule still may not.

A slice is ordinal, so it breaks silently the moment an editor adds or reorders a block.
`of` is the guard: it records the TEXT block count the slices were written against, and on
any other count **every** slice rule falls back to its fixture body and logs
`section:about(block count 6 ≠ 5)` — loud and whole, never half-merged. Tested with a
six-block mock: none of the mock text rendered and all three bodies were the fixture's.

The whole shim is deleted the day the CMS splits the section (or Section carries a stable
`key`). The `TODO(review)` on the `/about/campuses` entry in `getPage.ts` tracks it.

### `PageHero`

Charter, History and Campuses each carried the same hero block — `TileImage` at the
secondary crop, or the board's placeholder at the same crop. It moved to
`spine/PageHero.tsx`. Proven by diffing the built HTML of both existing pages before and
after: identical apart from the new Campuses link the route gate lit up. About's hero is
not on it — About draws nothing without an asset, where a secondary page draws the
placeholder.

### The page-title wash is closed, not open

The Campuses (`4932:576902`) and Charter (`4932:576897`) boards draw a 150 × 150 square
behind the H1: the same seven-stop, 20% accent wash §44 removed, in a third shape (96px
rounded left edge). The design owner has confirmed it is not wanted. The boards and the
build diverge here **deliberately**; reinstating it means reversing §44 on every page, not
adding a decoration to one. §52's mention of it is settled by this, not pending.

### Clamp counts are the board's, not the API's

About clamps at 9 lines and The Three Campuses at 7, read from the board's text per §55.
They are not tuned to the CMS copy. Today the CMS sends The Three Campuses as one
paragraph that fits in seven lines from 768 up, so `ClampedProse` shows no "See more"
there. When the copy arrives as the board's three paragraphs (the ask is blank lines in
block 4, a content edit), it runs past seven lines and the control returns. That is the
design working, not a regression — and the front end never splits the paragraph itself,
for the same reason it never buckets a flat list: it does not restructure editorial content.

---

## 57. The campus pages: a typed `detail` at the adapter, three thin routes

`/about/campuses/{ahmedabad,gandhinagar,bengaluru}` (Figma `4119:224215`, `4119:227603`,
`4119:230966`) are the first pages whose CMS document is a template with a typed record —
`template: "Campus Detail"`, a populated `detail` — rather than a generic page.

### `detail` stops at the adapter

`CampusDetail` and `campusDetail()` live in `api/types.ts`; the response guard lets
`detail` through unvalidated so a malformed record costs only its own units. A page's
`PageMergeConfig.detail` says what each part feeds: `keyInfo` maps a fixture row, by its
board label, to a detail field ("Inaugurated" ← `establishedYear`); `lists` maps
`disciplines` / `serviceCentres` / `labAndFacilities` to a fixture section. A `cards`
section takes every entry as a card; a `links` section, or a text section's column-4
links, takes only entries whose slug has a route the site knows a page id for. A list or
field with no board slot is logged, never given a section. Nothing downstream sees
`detail` — the rest of the site stays on the six section types.

Values render as the API sends them, disputed ones included: Ahmedabad's Established reads
1951, Bengaluru's Inaugurated 2015. Corrections belong in the CMS.

### Day one: one section still missing, and why

Ahmedabad renders five separators against the board's six: **Workshops, Labs & Facilities
is absent.** Its board body is a developer note, not copy, and none of the CMS's 13 facility
records can be a row — a link with no target is forbidden by `content-model.ts` outright
("exactly one of page / document / url / address"), so rendering them needs a link model
(T3), not a judgement call. Whether those 13 records should be published at all is a
separate designer question.

Services & Centres and Gandhinagar's column-4 links render as unlinked rows — §58.

### Ahmedabad's Disciplines changes meaning with the CMS

Without it, the fixture's three programme cards (`/programmes/bdes`, `mdes`, `phd`) — the
board. With it, seventeen discipline records, unlinked (no discipline route exists), one
imageless, one a duplicate. The API wins where it has data; deleting the `disciplines`
line in the `/about/campuses/ahmedabad` config restores the programme cards.

### Three route files, not a `[campus]` segment

A `[campus]` folder would have to appear in `BUILT_ROUTES` as `/about/campuses/[campus]`,
which the gate matches for ANY `/about/campuses/x` — it could no longer withhold a dead
link under that prefix. Teaching `lint-routes` to read `generateStaticParams` means running
or pattern-matching TypeScript page modules. Three five-line files over
`components/campus/CampusPage.tsx` keep the gate and the lint exact.

### Smaller changes

- Contacts bound for `keyInfo` replace only its email and phone rows, in place; the facts
  and document links stay. Page `contacts` are all email/phone, so there nothing changes.
  Nothing is de-duplicated, and `personName` is dropped (no slot in `LabelValue`).
- `ContactList`'s non-link row is the library's Information row: value in Heading/5. No
  earlier page rendered one.
- `CardsSection` renders a section body, and lays Thumbs two-up in columns 2–3.
  `LinksSection` gained `layout="two-up"`. `SiblingBand` takes a `title` ("Other campuses").
- The template skips a content-less section BEFORE its separator, so a dropped section
  never leaves two rules in a row.
- Clamps, counted per §55 against the board copy at 684px: About 8 / 8 / 7, Research Labs 6.

---

## 58. Designed-but-unbuilt links: an exemption on the campus pages, declined site-wide

### The exemption

`route-gate.ts`'s own rule separates a CTA (dropped when its page is not built — a call to
action that does nothing reads as broken) from a card or row (kept, unlinked — its title is
still content). The campus pages' Services & Centres and facility links were dropped as CTAs,
but each is a RECORD the page lists: "Railway Design Centre" is information whether or not it
is clickable. Their routes are designed in `sitemap.json` (`/consulting/ids`,
`/consulting/outreach`, `/programmes/industry-online`, `/research/railway`, `/kmc`,
`/research/natural-fiber`) and simply not built.

`gatePage(response, { keepUnbuilt })` keeps an unbuilt link in the named sections and counts
it as an unlinked row (`unlinked N rows` in the `[cms]` line, the route in `[routes]`).
`getPage` passes exactly the campus configs' detail-derived sections
(`detailSections(PAGE_CONFIG[path].detail)`), so no other page can reach it — proven: every
other route's HTML is byte-identical, live and without the CMS. `LinkStack` draws a link that
arrives unbuilt as plain text in the linked row's exact box (a transparent 2px rule holds the
pitch): no anchor, arrow, rule or hover, so it does not read as a dead control. When a page
is built the row becomes a link with no further change.

Ahmedabad's `serviceCentres` is **held**, not used: the CMS's four records are a different
list from the board's and lack three with designed routes, so it is logged by name and the
fixture's list renders, live and fallback alike. `hold` → `lists` flips it once the backend
says which list is authoritative. "Design Clinic for MSME" has no route anywhere and is not
authored — a link needs a target.

### The site-wide version, weighed and declined

The same treatment everywhere was listed out before deciding. Every link the gate drops today
(instrumented build, 21 Sep 2026):

| Page | Slot | Label | Route | In sitemap | Site-wide would |
|---|---|---|---|---|---|
| Home | Events tile CTA | All events | `/events` | yes | text in a CTA slot |
| Home | Drawing Dialogues flip card | event link | `/events/drawing-dialogues` | yes | text in a CTA slot |
| Home | Shifting Paradigms flip card | event link | `/events/shifting-paradigms` | yes | text in a CTA slot |
| Home | National Importance CTA | Read the Act | `/about/act` | no | still dropped |
| About | sub-page rail | Director's Message | `/about/directors-message` | yes | unlinked rail row |
| About | Student Awards link | Visit Student Awards Gallery | `/about/student-awards` | yes | unlinked |
| Charter, History, Campuses, News & Events | sibling band | Director's Message | `/about/directors-message` | yes | unlinked, four bands |
| History | Faculty Stalwarts link | All Faculty Stalwarts | `/people` | yes | unlinked |
| News & Events | archive | Older | `/about/news-events/archive` | yes | the whole Archive section returns, one unlinked row |
| News & Events | archive | 2025, 2024 | `/about/news-events/2025`, `/2024` | no | still dropped |

Declined: "Director's Message" would go unlinked on six pages at once, Home's tile CTAs would
become text inside tiles designed around a call to action, and the Archive section would come
back holding a single unlinked row — each worse than withholding the link. The campus
exemption stays an exemption. **Worth revisiting once more routes exist**, when the list is
shorter and the unlinked rows would sit among linked ones.

Two things that look dropped and are not: History's "The India Report (PDF)" is a document
link, which the gate never touches (it renders, and 404s until the file lands); About's "Read
full mandate" points at `/about/charter`, which is built.


## 59. The article route: the first page whose structure the CMS owns

`/about/news-events/[slug]` is built from two 1440 boards (Article — template, the 45th
Convocation; Article — North-East Artisans). They are **one template populated twice** —
same slot anatomy, same placement, different optional slots filled — so there is one page
file and no variant. No 1024 / 768 / 390 boards exist; the narrower layouts below are
derived from the existing rules, not drawn.

### The exception to the fixture rule

Every other CMS page merges the API over a fixture, and the fixture owns structure: which
sections exist, their order, ids and titles (`page-adapter.ts`). That cannot work for a
collection item — there is no board per article, and a skeleton for an unbounded set of
instances is a guess. So on this route **the document owns structure**:
`src/lib/content/getArticle.ts` projects an item document straight into `PageResponse` and
never touches `page-adapter.ts`. Sections, their order, titles and count are the API's; the
boards are the layout contract only. This is deliberately confined to one file — forking
the adapter would make the seam eleven editorial pages rely on conditional on route type.

Two fixture articles (`fixtures/articles.ts`) are the two boards verbatim. They are demo
content, not a skeleton: an API document for the same slug replaces one **whole**. The
Convocation is keyed `convocation-2026`, the CMS record for the same event, so the live
build renders the CMS's (seed) document there. North-East Artisans is keyed by
`sitemap.json`'s `/about/news-events/north-east-artisans`, which the listing and About
fixtures already link; the CMS's record for the same story sits at its own 79-character
slug (A3), so with the CMS on both routes build.

### What an item document actually carries

Probed live, 23 Sep 2026 — richer than the backend asks assumed:

- `detail` is typed per content type. **News**: `body`, the article prose as one untitled
  string with `\n\n` paragraph breaks and inline `<strong>` / `<em>`. **Event**: `schedules[]`
  (`venue`, `startDate`, `endDate`, `campus`), `liveStreamLink`, `registrationLink`.
  **Workshop**: `symposiumStartDate` / `EndDate`, `applyLink`, three milestone dates.
- Sections carry **`IMAGE` and `LINK` blocks** (`LINK` has `text` + `url`; it is not in
  `api/types.ts`'s union and is read as a string there).

Mapped: `detail.body` → an untitled first text section (`TextSection` skips an empty title,
so column 1 stays empty rather than holding an empty `h2`); TEXT → body; the first IMAGE →
the section image (others counted); LINK → the column-4 links (an arrow in the label drops
it); the detail's stream / registration / apply links → the first section's links. The Date
row is an event's schedule start or a workshop's symposium dates, else `publishedAt`; the
Venue row renders only when a schedule names one. Nothing is scraped from prose.

### A missing image renders nothing

On an editorial page the flat tinted box is a designed empty state. On an article it reads
as a broken photograph, and both boards name theirs "placeholder — replace with source
image". So `PageHero placeholder={false}` returns nothing without an asset, and article
sections pass no `imagePlaceholder`: the rail and standfirst close up into row 2, a section
with no image closes up to its separator. A hero whose `altText` is null is rejected
(`toMediaAsset`, no fallback); one that has alt text but 404s still draws its box — there is
no media HEAD check.

### The route gate learned dynamic params

A `[slug]` entry in `BUILT_ROUTES` used to mean "any segment", which would have relinked
the unbuilt `archive` / `2025` / `2024` pages and any card whose slug the build did not
generate — the reason the campus pages are three route files (§57). `registerBuiltParams()`
in `links.ts` now records the exact slugs; unregistered means not built. `getArticle.ts`
registers them from its index — the News & Events document's items, one request, memoised
per process — and `getPage` / `getHome` await that index before gating, so a card links iff
its article was generated. `generateStaticParams` returns the same set with
`dynamicParams = false`. Measured live: 13 of 13 listing cards link, all to built routes.

### Derived, not drawn

Placement is History's secondary template. At 3 columns a section's column-4 links fall
below its body in column 1 (`TextSection`'s existing flow, as on Charter); at 2 and 1
columns everything stacks, and separators go at 1 column only. Every article body clamps at
`ClampedProse`'s existing nine lines — an API section has no id for a per-page `CLAMP`
table to name, and the control hides itself when nothing clips. The boards' 7- and 9-line
"See more" are not taken as a spec; at 1440 neither board's body actually exceeds nine
lines, so neither shows the control there.

## 60. Director's Message: an editorial page, a portrait for a hero, pull quotes on the fixture

`/about/directors-message` is built from one 1440 board. It is an **editorial** page — one
instance, a fixed shape — so it goes through `page-adapter.ts` and a `PAGE_CONFIG` entry like
Charter, not through §59's `getArticle.ts`, whose exception is for collection items with no
board. The adapter is unchanged.

### What the document carries (probed 23 Sep 2026)

`detail: null`, `contacts: []`, two SPECIFIC sections. **"Message" is the whole essay in eight
TEXT blocks**, and the board splits it at block boundaries: the opening paragraph is block 1,
the first collapsible body blocks 2–4, the second 5–8 — so three `blocks` slices guarded by
`of: 8`. The board's second body ends with a paragraph the CMS does not have ("I invite all of
you…"); the API's version renders without it by decision, and the fixture keeps it.
**"Director" is one `CONTENT_REFERENCE` block** to the person record `ashok-mondal` — name,
role line, portrait: the API has the Person card, through a block type the adapter does not
read. It is logged as an unused section; the name and "Director" stay on the fixture.
**Superseded by §64:** the adapter now reads it, and the person is a rail section.

The document's `hero` is not a banner: it is the 300 × 300 portrait (alt text set), and the
board has no hero at all. So `page.hero[0]` feeds the Person card and nothing else, and
`page.keyInfo[0]` carries role → name (§64: wrong — a `rail` section is the model's person
slot, and the card now reads it). The
`thumbnail` (`directors-message-hero.jpg`, alt null) 404s and is not used. The hero record and
the person record's thumbnail are byte-identical files under two ids.

### Pull quotes ride on the fixture

The model has no quote block. Both board quotes are the Director's own sentences from the body
that follows each — chosen by the board — and neither is in the response. They are
`pullQuote` on the fixture's sections, typed by `EditorialSection` in
`src/lib/content/editorial.ts` (front-end only; `content-model.ts` is untouched), and they
survive the adapter because it spreads the fixture section when it replaces the body. The
field name is the schema ask. Rendered by the shared `Blockquote` (a real `<blockquote>` in a
`<figure>`).

### The quote colour fails in every light theme

`accent/pentenary` on `surface/page`, measured on the rendered page in all twenty states:
light 2.59 (Indigo) – 2.96 (Terracotta), **below 3:1 in all ten**; dark 7.94 – 11.97, above
4.5:1 in all ten. Shipped as drawn with a `TODO(review)`: CLAUDE.md reserves the decorative
accents for decoration, and a quote carries meaning. **Fixed in §61** — light only, through a
new `text/quote` token.

### Layout

One `<article>` subgrid (§33, §40) holds the Person card (column 2) and the prose (2–3);
column 1 below the title and column 4 are empty at every width — the board's whitespace, not
an unfinished layout. Untitled bodies keep columns 2–3 and leave column 1 empty: the answer to
the question §59 left open for an article's `detail.body`. Blocks sit one row gap apart —
24px at 1440, measured. `PersonCard` gained an opt-in overline (the role over the gradient
rule) and `placeholder={false}` (no empty circle for a single person); History's band is
unchanged. The back link is the siblings' session `BackNav`, though the board draws none —
a designer question. The sibling row is the fixture's five, two-up; Our Themes is built and
links.

## 61. Pull-quote text gets its own token, `text/quote`; `accent/pentenary` is untouched

§60's quotes rendered in `accent/pentenary` — a decorative accent (NID-CONTEXT §3.3) carrying
the Director's own words — at 2.59–2.96:1 on `surface/page` in all ten light themes. The fix
is to stop using a decorative token for text, not to redefine the token: pentenary's other
consumers (the overline rule and feature-disc gradients, the home wash, the pattern fields,
the BrandStrip and the header motifs) are all decoration and keep their exact colour.

**4.5:1, not the large-text 3:1.** Display/Quote measures 25px at 1440 and 1280, 24px at
1024, **22px at 768 and 20px at 390 and 667** — below the 24px large-text line on tablets
and phones, so 4.5:1 is the requirement there, not a preference. Bodoni italic's hairlines
would argue for it even at 25px.

**The value is an existing step.** Light is `pentenary/400` in every theme: the first step
of the same ramp to clear 4.5:1 in all ten (`pentenary/350` reaches only 3.36–3.92), and
the "one step darker to 400" §3.3 already prescribes for informational use. Measured on the
rendered page:

| Theme | Before | After | | Theme | Before | After |
|---|---|---|---|---|---|---|
| Peacock | 2.75 | 4.77 | | Tanjore | 2.81 | 4.89 |
| Lotus | 2.84 | 5.05 | | Khadi | 2.66 | 4.65 |
| Indigo | 2.59 | **4.51** | | Terracotta | 2.96 | 5.23 |
| Henna | 2.68 | 4.68 | | Ikkat | 2.80 | 4.86 |
| Yoga | 2.71 | 5.35 | | Tiger | 2.70 | 4.72 |

Hue drift from `pentenary/300` is at most 0.8° in OKLCH. A constant-hue, constant-chroma
darkening of each theme's own pentenary down to exactly 4.5:1 lands within ΔE_ok 3.8 of
`pentenary/400` everywhere, so no new primitive was worth adding. Indigo is the tight one:
any lightening of Indigo's `pentenary/400` or darkening of its `primary/050` fails it.

**Dark is unchanged by construction.** Dark aliases `@accent/pentenary` (7.94–11.97:1), so it
tracks that token rather than copying its value. Baseline and after were diffed across 13
routes × 20 states: no existing custom property changed value anywhere, and dark rendering
is identical everywhere.

**The rule beside the quote is `accent/primary`, not pentenary** — it was never gold, and it
is unchanged.

**Where it lives.** `text/quote` is not a Figma variable, so it is added in `generate.py`'s
`FRONT_END_SEMANTIC`, not in `_raw_semantic.txt`: a fresh extract would drop it silently.
The generator asserts that the name is *not* in the extract, so if the designer adds it to
Figma the generator fails loudly instead of emitting it twice. `design/verify.py` and
`verify:tokens` both assert 4.5:1 in all 20 states — the first from `tokens.json`, the second
from the rendered swatch chips.

**The board still shows the old gold.** The page now deliberately differs from the Figma
Blockquote until the designer updates it. That is this fix, not drift.


## 62. Text over a photograph sits on a scrim sized to the text block

The two components that draw text over a photo — `MediaCardTile`'s overlay branch (Home:
Campuses, Research & Publications) and `CampusCard` (About's campus cards) — drew white text
straight on the image. Measured at the least favourable pixel under the text, that was
1.66–3.49:1 with the real photos on About and Research, and 1.00:1 over a white image. A
photo that 404s left the text on TileImage's `accent/subtle` backer at 1.33:1 in light.

**The fix is the VideoPlayer button's pair**, `surface/inverse` under `text/on-accent`, as
`PHOTO_SCRIM` / `PHOTO_TEXT` in `TileImage.tsx`, on the text block's own container, plus a
32px feather above it that carries no text. Like every scrim in the app it darkens in light
and lightens in dark. The opacity is computed: the worst photo for light text is pure white
and for dark text pure black, and 66% is the floor for 4.5:1 across all twenty states; 75%
gives 5.96:1 at worst. The button's 60% was set for an icon's 3:1.

Measured on the rendered pages in all twenty states under four conditions (photo present,
404, a white 1×1, a black 1×1): minimum 5.96:1, which is the computed bound. Tile, text
block and image rects are identical at 1440 / 1024 / 768 / 390.

A campus card with **no** image is the flat `accent/subtle` box and takes no scrim:
`text/primary` on it is at least 9.79:1. A 404 is not knowable at render time, so it keeps
the scrim, and the bound covers it.

**This departs from the boards.** The Home Campuses tile was drawn with no scrim at all (the
removed `scrim: false` flag) and the others with a near-black gradient over the whole tile.
The boards need the scrim, and in dark appearance a light one with dark text.

## 63. One page per story, and a hero that 404s renders nothing

**The North-East Artisans duplicate.** The fixture slug `north-east-artisans` and the CMS's
79-character slug for the same story both built, and only the CMS one was linked. The fixture
now names its CMS slug in `ARTICLE_CMS_SLUG` (`fixtures/articles.ts`), stated rather than
matched on title. While the feed lists that slug, the fixture path still builds but prerenders
as a **308** to it (`permanentRedirect` in the page, via next-intl's navigation, so the
locale is kept). It is not dropped, because sitemap.json lists the old path and outside links
may use it. This works because the site is a normal server build (§53); a static export could
only emit a meta refresh. With the CMS off the feed is empty, so the fixture is the page and
the CMS path 404s. A fixture's "More news" link to a redirected slug points at the canonical
path.

**A hero that 404s.** §59 decided that a missing image renders nothing, but a record with alt
text and a dead file still drew its box. `HideOnImageError` (client) removes the slot on the
image's `error` event, and also catches a failure that happened before hydration
(`complete` with no natural width). It wraps `PageHero` when `placeholder={false}`, and a
section image when the section has no placeholder: exactly the slots where "no asset, no box"
already held. Pages whose placeholder is the designed empty state are unchanged. Chosen over
a build-time HEAD check because a network flake at build would silently drop a hero that
exists. The cost is that without JavaScript a dead image still shows its box. Measured with
the CMS on and off at 1440 and 390: with every article image forced to 404 there is no box,
and the standfirst lands exactly where it does when the server omits the hero.

## 64. `CONTENT_REFERENCE` to a person feeds a rail section; Our Themes joins the adapter

The Director's Message "Director" section is one `CONTENT_REFERENCE` block. Probed 24 Sep:
the block carries the record **as a card**, inline (`referencedItem`: id, slug, title,
heroText, thumbnail, `contentType.key = "person"`). The designation is only in the record's
own `detail` (`designation`, `department`, `bio`, `email`, `phone`, `batchYear`,
`currentRole`; no tenure), so reading the role takes a second request. No other configured
document uses the block (about-nid, campuses, the three campuses, charter, history,
news-events, home, our-themes).

§60 said the model has no person slot on a page. It has one: a `rail` section's `items` are
`Person[]`. So the capability is general: a `ReferenceMergeRule { referencesTitle }` in
PAGE_CONFIG feeds a fixture rail section's people from a SPECIFIC section's person
references, one per block, matched on the section title like `textTitle` (a SPECIFIC section
has no key). `getPage` fetches each referenced record first (`referencedSlugs`, through
`cmsFetch`, memoised like the document) and hands them to the synchronous merge. For each
person, a field the record lacks keeps the fixture person's at the same position. A record
that does not arrive keeps the fixture person whole and logs `record <slug> unavailable`; the
build never fails on it. The CMS has no role vocabulary, so `role` stays the fixture's.
Director's Message moves its person from `keyInfo` + `hero` into a one-person rail section,
and the page reads that.

**What changed on the live page:** the name is the record's ("Dr Ashok Mondal", no full
stop) and the portrait is the record's thumbnail (`ashok-mondal.jpg`, alt "Dr Ashok
Mondal"). Before, the portrait came from the document's `hero` (`directors-message-photo.jpg`,
with the board's longer alt). That hero is still mapped to `page.hero` and nothing renders
it. Measured against a replay of the same CMS responses: with no CMS every page is identical;
live, only Director's Message and Our Themes differ.

**Our Themes** has a PAGE_CONFIG entry now (`intro: "heroText"`, no section rules). Its
document still has no sections (24 Sep), but it does carry a title, `heroText` (word for word
the fixture's intro) and SEO, so the visible page is identical and `<title>` / the meta
description are now the CMS's, as on every other configured page. It flips on by itself when
sections land, once rules name them.


## 65. A build is FIXTURE, LIVE or it fails: floors, a summary, and one request per document

> **Floors superseded by §126 (7 Dec 2026).** `cms-floors.ts` and every `assertFloor` are gone: a LIVE
> build no longer counts what the CMS sends. "Floor shortfall" under LIVE, the **Floors** and
> **Still able to shrink** paragraphs, and the floors in the summary are history. The three
> outcomes, the per-worker memo, the summary and FIXTURE screenshots stand.

**Found, 24 Sep 2026.** Three builds of the same tree:

| Build | Article routes | Links withheld on News & Events | north-east-artisans | Exit |
|---|---|---|---|---|
| `CMS_API_URL` unset | 2 | 9 (6 cards, 3 links) | page | 0 |
| set, reachable | 12 | 3 (the unbuilt archive / 2025 / 2024 links) | 308 | 0 |
| set, every document 200 with `sections: []` | 2 | 9 | page | 0 |

The third is the case that throws nothing, and `CMS_REQUIRED` missed it. The "reachable" build
was worse than it looked: **most documents timed out** (`no response in 10s`: home ×24,
site-config ×20, contact-details ×20, collaborations ×21, and most page documents), and
those pages fell back to fixtures with exit 0. The feed happened to arrive, so the route
count looked healthy. The cause was `cmsFetch`'s `cache()`, which is React's and lasts one
render, so every page re-fetched the chrome: **125 requests in one build** against a limit
of 100 a minute. During a build the result is now also kept per worker process (about 31
requests for 26 documents); `next dev` keeps only the per-render cache.

**Three outcomes, no fourth** (`src/lib/api/build-mode.ts`):
- **FIXTURE:** `CMS_API_URL` unset. `next.config.ts` prints a banner, and refuses the build
  under `CMS_REQUIRED=true` or `VERCEL_ENV=production`.
- **LIVE:** `CMS_API_URL` set. Any document fetch failure or floor shortfall **throws**,
  with or without `CMS_REQUIRED`, so a LIVE build cannot ship silent fallbacks.
  `CMS_REQUIRED=true` adds "must be LIVE". `next dev` still warns and falls back.
- **FAIL:** everything else.

One consequence for §64: a referenced person record that 404s now fails a LIVE build
instead of falling back to the fixture person. The adapter's fallback still covers
`next dev` and FIXTURE.

**Floors** (`src/lib/content/cms-floors.ts`, live counts on 24 Sep with a margin on lists):
article feed 10 (live 11), section counts per document (exact), about-nid items 4, campuses
items 3, menu sections 7, footer links 10, collaborations 5. Checked where each response is
read.

**Still able to shrink without tripping a floor:** the item count of each individual News &
Events card section (the feed floor bounds their union, not each), Home's news rows, a
campus's discipline and facilities lists, the footer contacts, and an article's own sections
(on that route the CMS owns structure, §59). A title-matched text rule whose section is
renamed falls back to the fixture body. That shows as stale copy, not a short page, and it
still passes the section-count floor.

**The summary.** `npm run build` ends with `scripts/build-summary.mjs`, which reads
`.next/cms-build-report.jsonl` (appended by every worker) and the prerender manifest. It
prints the mode, every document with its section and item counts, the floors, the article
route count split feed / fixture, the 308s, and the links the gate withheld.

**Screenshots are FIXTURE on purpose** (`CMS_API_URL= next build`): the boards are the
fixtures. Before, they took whatever `.env.local` gave them, and a build that lost the feed
made a fixture set by accident. `screenshot:live` is the LIVE set, in `docs/screenshots/live/`.
Each refuses the other's build, and a redirect fails the run instead of being photographed.
`verify:tokens` and `verify:fonts` also build FIXTURE: they test tokens and fonts, and a LIVE
build now fails on a CMS hiccup that has nothing to do with them.

## 66. The News & Events Archive: grouped once at build, the article route widened, back-nav above the title

`/about/news-events/archive` is the first page since About with all four boards (NID-CONTEXT
§5.5), so nothing below 1440 here is derived.

### The data, probed 28 Sep 2026

There is no archive document (`archive` and `news-events-archive` are 404). The rows come from
`/public/content-items` for `news`, `event` and `workshop`: 6 + 33 + 4 items, `page` paging
with `pagination.total`, `limit` capped at 50, no `offset`. Thirty events are the academic
calendar (`calendar-NN-…`, no thumbnail, all `publishedAt 2026-01-01`) and are excluded by one
prefix constant, `CALENDAR_SLUG_PREFIX` in `getArticle.ts`. **The order is not stable across
pages when dates tie** — at `limit=5`, page 2 repeated slugs from page 1 — so an item can be
skipped as well as repeated. `listType` dedupes by slug and then compares the unique count with
`pagination.total`. It is reported as a floor and, like one, a mismatch ends a LIVE build: a
short list is a silently short archive. *(§126: no longer a floor but its own `paging` event,
and it still ends a LIVE build: the API's own total, not a content count.)*

### The article route builds what the archive links

The route used to build exactly the News & Events document's items (§59). Two non-calendar
list items were not among them (`convocation-week-41`, `drawing-dialogues`), and an archive row
without a built page is left out, never drawn unlinked. So the route now also builds the list
endpoints' non-calendar, dated items, held apart in `Feed.listedOnly` (an undated item there would be a page nothing
links to; an undated item in the document's feed still builds, and is only absent from the
archive): "More news" still walks
the document's feed only, and every existing article's HTML is unchanged, measured against a
baseline build with the CMS on and off. Cost: 3 list requests and 2 documents, 26 → 31 distinct
fetches. `CMS_FLOORS.archiveItems` is 11 against a live 13 *(removed, §126)*.

### Grouped once, in the model's shape

`groupBy` is the backend's job (NID-CONTEXT §8.2) and there is no archive document to carry it.
`getArchive.ts` groups ONCE, server-side, by the year in India (`yearInIndia`, the year the row's
own date prints) into `PageResponse.groupedItems`, and the fixture is authored already grouped.
The page and `ArchiveRow` never sort or bucket; a backend-grouped archive replaces one function.
The year is `publishedAt` for every type — for events the announcement (A2), and several are
seed timestamps (B4): live today is 2026 ×10, 2021 ×1, 2020 ×2.

The listing's Archive row is derived from the same groups: one link per year below the newest
year in the DATA (not the clock, or a build on 1 January changes the output), to
`/about/news-events/archive#<year>`, then "Older" to the page. The two unbuilt year routes are
gone from `pages.ts`; with the CMS off only "Older" renders.

### The back link is ABOVE the title at 2 and 1 columns — evidence, not an exception

NID-CONTEXT §5.3 says the utility slot "leaves the row — back-link above the title". Every
earlier secondary page put it BELOW, because it followed the title in the DOM, and none of
them had a board narrower than 1440 to say otherwise. The 768 and 390 Archive boards are the
first that draw it, and they draw it above. So the back-nav comes before the `h1` in the DOM;
at 3 and 4 columns `place="page-utility"` still pins it to row 1's last column, so nothing moves
there. Tab order is back-nav, then the rows. The article, News & Events, Our Themes and
Director's Message pages probably should follow; they carry a TODO, not the change.

Two consequences of the pin: the first year's `h2` flowed into the free cell between the title
and the back link (measured at column 3 of row 1 at 1440), so `Title` gained `start` and the
year titles pin column 1; and the year `h2`s are link targets, so `Title` gained `anchored`
(a `scroll-mt` clearing the sticky header).

### The row

One `<a>` per `<li>`, plain flex, not a subgrid — at 1440 the thumb is at x 534 and the title at
x 638, neither a column origin. The 4-column layout (date first, 132 wide) is the 2-column DOM
with the text wrapper `display: contents` and the date `order-first`. `pt-2 pb-1.75` puts the
1px rule inside the 96, as the board does; `py-2` measured 97 and a 121 pitch. Rows grow: the
board's fixed text box clips a wrapped headline; a 200-character headline measured 3–5 lines
and a 96–137px row, unclipped, at 1440 / 1024 / 768 / 390. The rows' `GridItem` reuses
`span="hero"` for its geometry (full → 2 of 3 → 3 of 4) only.

Thumbnails are decorative (`alt=""`), as on Home's news rows: the headline is in the same link.
Decorative let through the six records with no altText, and exactly those six files 404, so
`mediaExists` (media.ts) sends one HEAD per surviving thumbnail per build, memoised like
`cmsFetch`, and a file that does not serve counts as absent (`thumb missing N` in the `[cms]`
line). A flake costs a placeholder, never a row. Heroes are not checked yet (TODO in media.ts).

**An absent thumbnail keeps its square**, filled with `ImagePlaceholder`, at 80 (64 on the
phone) in every layout: a list reads as a column, and without it a title jumps 104px sideways.
That is the opposite of the article rule (§59, no box without a hero) on purpose — above an
article a flat box reads as a broken photograph; in a list it holds the alignment.

### Where the boards and the build differ

- The date is `text/tertiary`; the component draws `text/quaternary` at 2 and 1 columns.
- The back link reads "News & Events"; the board says "Back to Latest".
- The sibling band is News & Events' band plus News & Events itself (About's children), so it
  has Director's Message, which the board's five omit. Two-up at 1024, where the board stacks.
- Without the CMS, 2 of the fixture's 10 rows render: only North-East Artisans and the
  Convocation have article pages, and those two take their title and date from the article
  fixtures (19 May / 22 January), not the archive board (12 March / 04 February).

## 67. Student Awards Gallery: the row shell is shared, one record per student, stand-in portraits derived

`/about/student-awards` has all four boards (NID-CONTEXT §5.5). It is the archive's template (§66)
with a different row, so this pass extracted what the two rows share before adding the second.

### `LinkedRow`, `RowHeadline`, `RowGroup`

`LinkedRow` (`cards/LinkedRow.tsx`) is the shell: the `<li>`, the one `<a>` per row, the 1px rule
inside the height (`pt-2 pb-1.75`), `border/subtle` → `border/default` and the headline to
`accent/primary` on hover, 150ms colour only, and the arrow slot. With no `href` it is a plain
element with no arrow and no hover. The row's layout — flex or named grid areas per breakpoint —
is the caller's `className`, emitted as its base utilities, then the shell, then its breakpoint
overrides; `RowHeadline` is the hover-coloured slot, placeable anywhere in the row. `RowGroup` is
the h2 pinned to column 1 plus the `<ul>` on `span="hero" start={2}`. `ArchiveRow` and `AwardRow`
are compositions; there is no `kind` prop. **Proof:** the archive, the listing and every other
page render byte-identical HTML to the pre-refactor build, FIXTURE and LIVE (a `<head>` preconnect
moves between builds of the same tree too, in both modes; it is ordering, not content).

### The data

The CMS serves this page: the `student-awards` document's one CURATED section, "All Awards", lists
eight `student_award` items in the board's order. A list item carries the project (`title`) and
the detail (`heroText`); the award's name and the student are on each record's own `detail`
(`awardName`, `recipient` as a person card), so each row is one document — 9 requests, 31 → 40
distinct documents. The list endpoint's two other records (seed data) are not in the curated
section and are not shown. `awardYear` is null on every record, so there is one group.

Every recipient's thumbnail is the same image — the CMS's stand-in for "no photo". **A portrait
media id shared by different recipient slugs is treated as absent** (`portrait stand-in N`),
derived from the data, never the filename; one person winning twice with one photo is not a
stand-in. A stand-in, absent or 404 portrait falls back to the fixture record for the same
recipient slug (§64), then to the placeholder circle. Live today: 8 stand-ins, 2 from the fixture.

### One record per student

About's Student Awards section keeps its own selection (`ABOUT_AWARD_SLUGS`) and reads the
students from `getAwards`, the same records the gallery renders — no second copy, and no extra
requests (each award document is fetched once per build). With the CMS off both read
`fixtures/student-awards.ts`, whose first two rows keep About's copy and portraits, so About's
FIXTURE HTML changed only by the gallery link appearing. Live, About's two intros are now the CMS
records' copy.

### The row

Grid areas, not a subgrid: `portrait story arrow` at 2–4 columns (portrait 120, then 80 at 4), and
`[portrait ··· arrow] / story` on the phone. The portrait is decorative (the name is beside it) and
`mix-blend-luminosity` over the page surface, no backer — legible in light, dark, Terracotta and
Indigo dark. The detail is clamped to 2 lines on purpose (a summary); award, name and project are
never clamped — a 90-character award wraps to 3 lines at 390.

**The overline is cap-trimmed.** Its 12px line box on an ~8px cap made every row 4px taller than
the board (100 / 118 against 96 / 114). `Overline` gained opt-in `capTrim`
(`text-box: trim-both cap alphabetic`) and `wrap`; its colour choice already existed (`dark` is
`text/tertiary`, used here because quaternary is below AA). Measured after: 96 / 114 at 1440,
136 at 1024 and 768, 202 / 214 at 390 — the board's. Browsers without `text-box` keep 4px more.

**Known limitation: rows do not link.** sitemap.json has no award route, so every row is the
unlinked shell: no arrow, no hover, not focusable. The linked layout was measured with a temporary
href (arrow beside the story at 2–4 columns, top-right above it on the phone; hover as the archive).

## 68. Events: the article template at /events/[slug], one story one URL, lists in the one prose renderer

The "09 Events / Drawing Dialogues" board (1440 only) is the sample of every event page, as the
two article boards are of every article — so it is a template, and it is the article template.

### One template, two routes

`ArticleTemplate` (`sections/ArticleTemplate.tsx`) is the article page's body, extracted.
`/about/news-events/[slug]` and `/events/[slug]` both render it; the differences are props and
data: events pass a split title, `standfirst="without-sections"`, the session-trail back link
instead of a fixed parent, and no sibling band (`/events` has no landing to be a parent). Both use `getArticle`'s one
projection, now keyed by full path: `Feed.pages` (every page either route builds) and
`Feed.redirects` (every other URL that builds, as a 308). News articles' HTML is unchanged except
where intended below.

### Where events live, and one story one URL

`itemPath(slug, type)` (`pages.ts`) is THE rule for every card, archive row and "More news" link:
`event`/`workshop` → `/events/…`, news → `/about/news-events/…`. Two events take the short path
sitemap.json names, from an explicit CMS-slug table (`PATH_BY_CMS_SLUG`), never matched on title:
Drawing Dialogues and Shifting Paradigms. `SAME_STORY` states that the seed event
`drawing-dialogues` (an "illustration festival", 15 Sep) is the Drawing Dialogues symposium's
story: it has no page, its URLs 308 to the symposium's, and no list shows it — the archive went
from 13 rows to 12. Every event URL that existed under `/about/news-events/` (all seven) 308s to
its `/events/` page through the existing `articleRedirect` → `permanentRedirect` path, and the
two long CMS slugs 308 under `/events` too. Checked with `curl -sI` against `next start`: ten
308s, six 200s; no internal href points at an old URL.

### The rail is generic, and the milestones are CMS data

The board's milestone rows are NOT fixture-only: workshops carry `callForProposalOpenDate`,
`abstractSubmissionDate`, `selectionAnnouncementDate` and `symposiumStart/EndDate`, and the
Drawing Dialogues record's values are the board's. An event's rail is its schedule's date and
venue, or those milestones and the symposium — no publishedAt fallback (it is the announcement,
A2). Dates keep their year (RSD9 is 2020); `formatEventDate` already prints a single day, a
same-month and a cross-month range. Then the item's apply, registration and live-stream links as
filled buttons in that order — moved from the first section's column-4 links, so never twice —
then its contacts. Labels are UI strings.

`Cta variant="filled"` is the library's "Subtle" button on `accent/primary`: white on
`accent/secondary` is 3.32:1 at worst (Terracotta light), under AA for Heading/5 at its 18px
phone size; on `accent/primary` it is 4.83:1 at worst, and 6.25:1 on the hover's `accent/strong`.

### Lists and inline emphasis: one renderer, an allowlist

`Prose.tsx` is the one body renderer (ClampedProse and SectionBody's unclamped branch both call
it). A body string carries a closed set of tags — p, ul, ol, li, strong, em — parsed into React
elements; nothing is ever set as HTML, and text between tags is entity-escaped at the seam, so a
literal "<strong>" typed as text stays text. At the seam (`richParagraphs`, `joinBlocks` in
format.ts) CMS HTML keeps only `<strong>`/`<em>`; `<script>`/`<style>` go with their content,
other tags go and keep their text. **The CMS authors a list as a run of TEXT blocks led by "- "**
— no document uses `<ul>` — so a run of TWO or more consecutive "- " or "• " blocks becomes a
`<ul>`, markers stripped; a lone dash-led block stays a paragraph; nothing is ever numbered. An
HTML list inside one TEXT block is flattened to a paragraph. Lists sit at the body's type, discs
in the body colour, a 30px indent; the nine-line clamp counts list lines (302 → 588px on open).

Pages whose CMS text carries the tags changed on purpose: Director's Message (`<em>`), North-East
Artisans (`<strong>`) and the invitation-kit article (`<em>`, `<strong>`) — markup only, visible
text byte-identical. Every fixture body is tag-free, so FIXTURE HTML changed nowhere but the
Drawing Dialogues stub cards (now linked) and the new demo page.

### Where the sample and the build differ

- Separators between sections and before the footer (the template's); the sample has none.
- Dates carry the year; the sample's rail omits it.
- Live, the page is the CMS's: its About section opens with a title line and a date line, the
  demo's "Introduction" is its fourth paragraph; Objectives are bullets (the CMS's "- "), the
  demo's numbered; "Abstract Submission" and "Important Dates" are sections of their own, the
  latter repeating the rail. The hero is the CMS's poster; the demo carries the board's leaf.
- The four thin records (no sections) show their heroText as the standfirst.

### The event back link follows the visitor, and falls back to Home

Events use `BackNav` — the session trail (§45) — not the article's fixed "News & Events": an event
is reached from Home, the archive and the listing, and has no landing of its own. It renders
before the h1 (§66). `BackNav` gained an opt-in `fallback` route for "no previous page, or one the
site cannot name": Home for events. That needed the trail to tell "not worked out yet" (server
render, first frame) from "nowhere": `previousRoute` now returns null for the first and "" for the
second, so the static HTML still carries no label and the fallback never flashes before the real
link. Pages without a fallback behave exactly as before. The archive and the gallery are now
named for the back link (`UNLISTED_PAGES` in nav-content.ts) — built pages a visitor arrives
from that the menu does not list.

### Local CMS images on a NAT64 network

On a DNS64/NAT64 network the CMS host resolves to `64:ff9b::…`, which Next 16's optimizer refuses
as a private address, so `/_next/image` answers 400 and every CMS image fails — and on articles
`HideOnImageError` removes the hero. `NEXT_IMAGE_UNOPTIMIZED=1` (next.config.ts; `.env.local`
only, never Vercel) sets `images.unoptimized` so the browser fetches from the CMS directly. Not
`dangerouslyAllowLocalIP`, which would open the optimizer to private addresses instead of skipping
it. It changes every image's `src`, so unset it for any HTML baseline comparison.

## 69. Programmes: `PrimaryTemplate` extracted from About, an unbuilt rail kept as rows

`/programmes` is the second page sitemap.json calls `"template": "primary"`, and its one board
(1440 only) has About's slots: title, the sub-page rail in column 1 beside the hero, the
standfirst, then separated sections. Nothing below 1440 is drawn; 1024 / 768 / 390 are About's.

### One template, two routes

`PrimaryTemplate` (`sections/PrimaryTemplate.tsx`) is About's page body, extracted as §68
extracted `ArticleTemplate`. Both routes read `getPage()` and differ only in data and one prop,
`thumbs`. It adopted `ArticleTemplate`'s `hasContent` filter, so a section that renders nothing
takes no separator with it (checked with an emptied Curriculum section: no h2, two `<hr>`).
About has no content-less section, so nothing on it moved.

**What "About is unchanged" means, measured.** Every page's DOM is byte-identical to the
pre-extraction build, FIXTURE and LIVE. The RSC payload carries the same rows (compared with
row ids and the dedup of repeated props normalised); on `/about` they stream in a different
ORDER, because the template is one more async component than the inline JSX was. Moving the
translations await back into the page, or making the template synchronous, reorders them
differently and still not identically. Two builds of the unchanged tree also differ this way
(Charter, then Campuses and News & Events), so whole-file bytes are not a usable test for RSC
pages: compare the DOM, and the payload's rows as a multiset.

### The board's drift

The frame is drawn with a 32px margin and 326px columns; the site grid is 24 / 330. `PageGrid`
wins: the hero is 1038 × 472 (the board's 1026 × 472.5 is the same photo ratio, 2.17, on the
narrower columns), the cards 330 × 157 (board 155). The first separator is drawn 1392 wide
against 1376 for the others. At 330 the rail's "Faculty Development Programme" fits on one line;
the board wraps it at 326, so only row 6 is two lines (64) here.

### Thumbs three across

`CardsSection` lays Thumbs two-up in columns 2–3 (the campus boards). Programmes sets them three
across in columns 2–4, which is exactly the field `startIn` already draws for other cards, so
`thumbs="three-up"` only stops the two-up pin. The model has no field for it; the page names it
(§40). Measured columns: 3 at 1440, 2 at 1024 and 768, 1 at 390; gaps 24 / 24 / 20 / 16.

### The rail: six unbuilt routes kept as rows, the exemption widened by one list

All six children (`/programmes/bdes` … `/international`) are designed and unbuilt. The gate
would drop all six, leaving a navigation page with no rail. §58's exemption keeps an unbuilt
link as an unlinked row in the lists `keepUnbuilt` names; it named section ids only. It now also
accepts `SUB_PAGE_RAIL`, and `getPage` passes it for `/programmes` only (`KEEP_UNBUILT_RAIL`):
every other page's rail still drops unbuilt links, and §58's site-wide decision stands. The rows
use the campus style on purpose — `text/primary`, a transparent rule, no arrow, not focusable —
because the board draws the linked state and an unbuilt row must not look like a link. Each row
turns into a link on its own when its route joins `BUILT_ROUTES`.

The Curriculum Objectives section's "Read more" (to `/programmes/curriculum-objectives`) is a
CTA, so the gate DROPS it while the route is unbuilt; the body stands alone. With the route
marked built it lands in column 4 of the title row at 1440 and below the body at 1024 and under.

### The CMS

The `programmes` document (Generic Page) sends a title, SEO, two alt-texted heroes and two
SPECIFIC sections, **both at orderIndex 1**. Nothing reads orderIndex for placement: the page
order is the fixture's, and the adapter now logs any tie (`orderIndex 1 tie: …`; Ahmedabad has
one too). The standfirst is `firstTextBlock` — the first SPECIFIC section, which now skips any
section a rule claims by title, so a reordered array cannot make "Curriculum Objectives" the
intro. "About" block 1 is the standfirst and the section is consumed (it never renders below);
block 2 has no slot and is logged. The hero is `hero[0]`, a workshop photo; the board's hero is
`hero[1]` — an editor's fix in the CMS, and the front end picks no hero by rule. Curriculum
Objectives' body is the CMS's one sentence live, the board's seven lines without it. One more
document per LIVE build (39 → 40); floor `programmes: 2` sections.

There is no sub-page list (no STRUCTURED section; the navigation gives Programmes no children)
and no `programme` card section. The rule for one is wired and inert on purpose: the CMS has
three `programme` records (bachelor-of-design, master-of-design, doctorate — not the `phd`
page), none routed in `PATH_BY_CMS_SLUG`, so a section of them would route nothing and the six
fixture cards stay. Mapping them would let 3 records replace 6.

### Photos

One set of real NID photographs, from the board. The hero is the same photograph as the CMS's
`programmes-hero-2.jpg`, the Ph.D card photo is the CMS's `fdp-hero-1` (pixel matches); the
B.Des and M.Des photos carry camera data, and the Industry & Online photo shares an export with
the Ph.D one. The whole-frame download returned FDP and International at 380 × 175 only (it caps
at 20 images); each card instance's own download returned its 1520 × 700 file, the same picture.

### Back link

The template keeps the session-trail `BackNav` though the board draws none (§68). `/programmes`
is named for it in `UNLISTED_PAGES`: the menu's Programmes title is a disclosure, not a link, so
nothing else gave the route a title. The menu itself is unchanged.

## 70. The programme pages: `SecondaryTemplate`, grouped disciplines, and a build that waits out the rate limit

`/programmes/{bdes,mdes,phd,fdp,international,curriculum-objectives}` are built from one board, the
1440 Bachelor of Design, drawn on the real 24 / 330 grid. `/programmes/industry-online` has no CMS
document and no board, so it is not built: it stays an unlinked row on /programmes and the gate
withholds it from every band until it exists.

### One secondary template

`CampusPage` became `sections/SecondaryTemplate.tsx`: title, the back link in column 4, the key-info
rail, the hero, the standfirst, sections and the sibling band. The three campus pages and the six
programme pages render it through thin route files (no `[slug]` folder, §57). Everything a page
differs by is a `SecondaryLayout` prop: the campus tables (`clamp`, `imaged`, `twoUpLinks`, the "Other
campuses" title) moved to `components/campus/layout.ts`, and the programme routes pass
`backFallback="/programmes"` (BackNav's fallback, "Programmes") and `heroPlaceholder={false}` (no
hero, no box, and a 404 hero removed, the article rule; the campus boards keep their flat
placeholder). A client component's prop that is merely `undefined` is still serialized, so the
template renders `<BackNav />` and `<PageHero hero>` exactly as the campus pages always did when a
programme prop is absent, and loads the Article strings only when there are rail buttons. The campus
pages pass R unchanged.

Charter and History are not moved. History is close to a drop-in (its CLAMP and IMAGED tables as
props; the template's `hasContent` filter would drop a separator if a LIVE section arrived empty).
Charter takes more: its rail is `page.contacts`, not keyInfo (a prop, or `contactsTo: "keyInfo"` in
its config), every section draws a placeholder with its own pattern seed, pattern tiles are on
(band included), and it has no `hasContent` filter.

### The data

Six Generic Page documents, no keyInfo and no typed detail. The standfirst is "About" block 1, as on
/programmes; a new text rule, `afterIntro`, renders "this section's TEXT blocks after the one the
intro took" (Ph.D 2–4, FDP 2, titled "About"; `<strong>` kept by the prose renderer). On B.Des the
remainder is the admissions line, and it is the Apply section's body instead, so the DAT is never
said twice. Curriculum Objectives has no "About": its standfirst is heroText and Objectives renders
whole. The Apply button (a filled Cta, the events rail's `apply` RailLink) renders only with a real
URL: Ph.D's CMS LINK block, else `ADMISSIONS_URL` (https://admissions.nid.edu/, the same site the
CMS links) on B.Des and M.Des. B.Des alone has the Apply section (title, body, button in column 4).
Key info: FDP's CMS contacts go to the rail; B.Des's Duration and Campus are the board's (labels UI
strings, the campus named from the campus pages' data); no other page gets invented rows.

The five pages with no board have fixtures that are verbatim snapshots of today's documents,
produced with the adapter's own `format.ts`, so FIXTURE and LIVE show the same content. Their heroes
are the CMS's hero[0], copied to `public/programmes/<page>/` (FDP's is byte-identical to the
/programmes Ph.D card photo and reuses that file). B.Des's fixture is the board's copy with CMS
photos: the hero is `bdes-hero-2` (the glaze tiles), the cards the discipline records' images.

### Disciplines, grouped once

No document lists them. `getDisciplines.ts` reads the discipline list and then each record (faculty,
campuses and seats are only on a record's `detail`), keeps the programme's by sitemap.json's slug
pattern `{discipline}-{bdes|mdes}`, excludes the Foundation Programme (the common first year, not a
chosen discipline) by one stated slug, and groups by faculty ONCE, at build, into
`PageResponse.groupedItems`, with faculties and disciplines alphabetical (the CMS has no order field;
the board's faculty order is alphabetical too, its disciplines are not). Items are the model's
`Discipline` plus every campus (`DisciplineCard`, editorial.ts). `GroupedCards` renders them: section
title column 1, group title column 2 (Heading/5, `text/tertiary`), cards two across in columns 3–4,
a separator between groups; at three columns the cards reflow two across into columns 2–3 below
their title. The meta line is "{campus} / {n} seats" from the record, never the board's filler "13
seats". B.Des: 8 records in 3 faculties; M.Des: 19 in 5. With no CMS, B.Des shows the board's 8
cards and M.Des its prose Disciplines section.

Known limitation: the list endpoint carries no detail, so the cards cost one request per record (28).
A list that returned faculty, campuses and seats would remove them; the backend is frozen.

### A LIVE build waits out the rate limit

With those requests a LIVE build makes 110 (86 document fetches, 74 distinct — each worker re-fetches
the shared ones — plus 24 media HEADs), and the API allows 100 a minute. A second build inside the
first one's window got five HTTP 429s and failed. So `client.ts` now sends every CMS request of a
build through ONE limiter, at most four in flight per worker (media.ts's HEADs too), and waits out a
429: Retry-After, else 2s, 4s, 8s…, at most five attempts, then fails as §65 requires, naming the
URL. The media HEADs share that retry, and only a real 404 or 410 means a file is missing: a
429, 5xx or timeout left after retries fails a LIVE build naming the URL, so an image that exists is
never quietly dropped (`next dev` keeps it, with a warning). `next dev` and FIXTURE builds neither
queue nor wait. The build summary adds `RATE LIMIT
n 429s retried, s waited` (waits summed across workers, not wall time).

The server answers 429 with `Retry-After: 60`, and Next's default `staticPageGenerationTimeout` is
60s. In the first back-to-back run nine pages crossed it, Next restarted them in other workers, and
one restart left `/en/about/student-awards.html` with a stale tail after `</html>` — in a build that
exited 0. So `next.config.ts` sets it to 360s (four 60s waits, five 10s timeouts and queueing), and
`scripts/verify-built-html.mjs` runs after every `next build` in package.json (Vercel's too): it
fails the build if any prerendered page has anything but whitespace after its LAST `</html>`, or no
`</html>` at all.

Measured, back to back: 0 then 3 429s, 0s then 180s waited, 18s then 78s wall (HEAD's static
generation: 3.0s), no page restarted, the guard clean, both identical. At ~140 requests, after the
discipline pages, a first build waits one 60s window and a back-to-back build two or three; the
bound is five attempts per request, about four and a half minutes. If that is not enough, the next
step is a build-wide snapshot fetched once, before the discipline pages.

### R when a UI string is added

The locale layout hands `NextIntlClientProvider` the whole messages file, so any new UI string
changes one row of every page's RSC payload. The standing rule: §69's method (DOM byte-identical,
RSC rows equal as a set, ignoring order and row ids), plus the client messages row may differ ONLY
by the keys the change adds, and must be byte-identical once they are removed. Here: `Page.seats`
and `KeyInfo`. Every existing page passes, FIXTURE and LIVE, apart from the hrefs that now resolve:
/programmes' five rail rows, five cards and "Read more", and Ahmedabad's three FIXTURE programme
cards (LIVE shows discipline records there).

### Where the B.Des board and the build differ

- Live, the title is the CMS's "Bachelor of Design (B.Des.)" and the hero is hero[0], the handmade
  paper; the board's glaze tiles are hero[1]. Content, in the CMS.
- Live, the cards are the CMS's shortNames, alphabetical ("Ceramic & Glass Design", "Furniture &
  Interior Design"; the board: "Ceramic Design", "Furniture Design") with real seats (13 or 19).
- The hero is PageHero's 2.2:1 (1038 × 472); the board's 1200:628 is the photo's own ratio.
- The standfirst is Regular from 768 up; the board sets it Bold. The rail stacks at 24px, not 32.
- The band has 4 links: Industry & Online is withheld until its page exists.

## 71. One fetch per CMS URL per build: a shared cache that cannot outlive its build

### Why

`cmsFetch`'s memo is per process, and a build renders pages in several. Measured on one LIVE
build through a logging proxy: 113 requests for 87 distinct URLs — every duplicate the same URL
once in each rendering process (the chrome, the article feed lists, News & Events, twelve
thumbnail HEADs) — plus `next.config.ts`'s own media-host probe of `/public/content/home`, three
times, outside the build report. With the CMS allowing 100 requests a minute, every duplicate
brings the next 429 closer (§70).

### How

`scripts/with-cms-cache.mjs` wraps every `next build` in package.json. In a LIVE build — decided
with `@next/env`, the loader Next uses, so `CMS_API_URL` from `.env.local` counts and an explicit
`CMS_API_URL=` still means FIXTURE — it creates a new, randomly named directory in the OS temp
dir, writes its own pid into it (`owner.json`), and names it in `NID_CMS_BUILD_CACHE`. It deletes
the directory when the command ends: success, failure, Ctrl+C or SIGTERM (forwarded to the
build first; exit 130 on Ctrl+C). It removes any inherited `NID_CMS_BUILD_CACHE`, and deletes
`nid-cms-build-*` directories older than a day (left by a SIGKILLed build).

`src/lib/api/build-cache.ts` (Node built-ins only, so `next.config.ts` can import it):
`onceAcrossBuild(key, fetchOnce)`. Per URL, a process reads the stored response if there is one;
else it takes the URL's lock (an exclusive create holding its pid and start time) and fetches —
through the §70 limiter and 429 retry, which therefore belong to the fetching process only — or
waits, polling every 100ms, without holding a limiter slot. Only a success or a real 404/410 is
stored, as status and body, written to a temporary name and renamed, so a reader sees all of a
file or none of it. A failure is not stored: the lock is released empty, and a waiter fetches
for itself. Documents, list pages, records, media HEADs and the config probe all go through it;
a stored 404/410 is read exactly as a fresh one, so the hero-drop rule is unchanged.

A lock is taken over when its process is dead or it is older than 360s (the page timeout). A
legitimately slow holder overtaken means one duplicate fetch of the same body, written
atomically over an identical file — accepted.

### Why a stale cache is impossible

The directory is never under `.next/` (Vercel keeps `.next/cache` between deploys); its name is
new for every build; the wrapper removes it at the end; and `build-cache.ts` uses a directory
only while the pid in its `owner.json` is running, so a leftover — even one a stale
`NID_CMS_BUILD_CACHE` points at — is never read. With no variable (`next dev`, FIXTURE, a bare
`next build`) every call is a pass-through, exactly as before. A CMS edit shows on the next build.

### Counting

Every fetch and every read from the shared cache is a line in the directory's ledger; the wrapper
appends it to `.next/cms-build-report.jsonl` before deleting the directory, and the summary prints
`CACHE fetched N, distinct N, served from cache N` (fetched counts a fetch once however many 429s
it took; those are the RATE LIMIT line). `fetched == distinct` is the property; a bare `next build`
prints `CACHE off`.

### Measured

| | requests | distinct | from cache | 429s | waited (summed) | wall |
|---|---|---|---|---|---|---|
| HEAD | 113 | 87 | — | 0 | 0s | 14s |
| this, build 1 | 87 | 87 | 30 | 0 | 0s | 15s |
| this, build 2 (back to back) | 87 | 87 | 26 | 4 | 240s | 76s |

Every page identical to HEAD, FIXTURE and LIVE (§69/§70 rule, no expected differences); the
built-HTML guard clean. Mocks: a lock holder SIGKILLed mid-fetch — the waiter waited, then took
over and refetched (a refetch, not a failure); a lock older than 360s with a live holder — taken
over; leftover directories, wrapped or pointed at directly — never read, the day-old one removed;
a 429-then-200 URL from two processes — one fetch (two HTTP requests), one cache read; three
processes racing on 200 URLs of 300 KB — no wrong body, 200 fetches, no temporary file left;
Ctrl+C during a wrapped build — exit 130, directory gone.

Headroom: the discipline pages' 27 records are the ones the programme pages already fetch, so
they cost nothing more; their media and referenced people bring a build to ~150–220 distinct
requests — one 60s rate window per build, ~2 back to back.

Known limitations: the wrapper imports `@next/env` as Next installs it (same version, 16.3.2) rather
than as a declared dependency, which Next's docs suggest. A SIGKILLed wrapper leaves its directory
(unread; removed after a day) and its ledger never reaches the summary.

## 72. Discipline pages: 27 pages from their records, one demo, the secondary template

`/programmes/{bdes|mdes}/{discipline}` — one page for each of the 27 discipline records the B.Des
and M.Des pages list (the Foundation Programme stays excluded, §70). One board (Animation Film
Design, 1440 only, the real 24 / 330 grid) is the demo.

### The record owns the page

A discipline is a collection item, so — as an article (§59) — its record decides what the page
has; there is no fixture per page and nothing is invented for the other 26. `getDiscipline.ts`
projects the record (a Generic Page document with a typed `detail`) and the demo fixture through
the same `DisciplineSource`:

- **Rail**: Faculty (the faculty reference's title), Programme ("Bachelor's (B.Des)" / "Master's
  (M.Des)", UI strings, from the slug suffix), Seats, Campus (campus-names). No data, no row.
- **Overview**: every TEXT block of the record's "About" section, as the template's standfirst
  with an `introTitle` beside it in column 1. Not the `afterIntro` split.
- **Faculty**: `detail.facultyMembers` (the record ties its people; no name matching), each with
  their person record for email and designation. The overline is the card's role line with
  exactly ", {discipline title}" removed from its end, else the whole line, else the record's
  designation; nothing else is parsed. A `rail` section, three across (`threeUp`), overline on;
  the role wraps (a 45-character role overflowed a phone card by 192px). Email only from the CMS.
- **Student Work**: `detail.studentWorks`, each with its work record for the student's name; the
  first (CMS order) is the feature, the rest Thumbs three across (a deck since §180). A work whose image has no alt
  text is dropped (Strategic Design Management's only one, Interaction Design's third). The
  feature's arrow is a real URL, which does not exist today, so it does not render.
  `studentWorkDescription` was the feature's description; since §180 it is the section's prose.
  `StudentWorkSection` is new: NewsCard's feature is news-specific.
- **Resources**: no record ties a lab to a discipline (twenty lab records exist), so on no page
  but the demo, which carries the board's as a LIVE supplement. (Superseded by §183: twelve records
  list their labs, and the demo's is FIXTURE only.) TextSection's `split` layout,
  with the section's `subtitle` (editorial.ts, like the pull quote).
- **Social links**: not built — no URL exists in the CMS or on the board.
- **Siblings**: the programme's other disciplines in its card order, through the gate.

### Routes and the gate

Two `[discipline]` folders (`bdes` and `mdes` already have pages), `dynamicParams = false`, and
one list — `disciplineIndex()` — for `generateStaticParams`, `registerBuiltParams`, the B.Des /
M.Des cards (GroupedCards now links through `builtHref`) and the band. The CMS slug loses its
`-bdes` / `-mdes` suffix. The live NID site keeps it (`/academics/programmes/
bachelor-of-design-bdes/animation-film-design-bdes`); no redirects in this pass (TODO).

**FIXTURE builds only the demo, so its band is empty and does not render — separator included.**
That is expected, not a bug: every sibling is unbuilt and the gate withholds an unbuilt band link
(§58). In LIVE all 27 build and the demo's band has its 7 links.

### The template

`SecondaryTemplate` takes, all optional: `response` (a page that is not getPage's), `introTitle`,
`railThreeUp`, `split`. A page passing none renders exactly as before — the titled standfirst and
PersonCard's email are written so that no empty child slot reaches the RSC payload.

### Requests and time

The 27 records and the list are the programme pages' own (§70, cached §71), so the new requests
are the work records (59) and person records (65): 87 → 208 distinct per LIVE build, fetched once
each. Measured: a build after another's window 79s wall (8 429s), back to back 140s (11 429s, 660s
summed across workers) against HEAD's 23s — about two rate windows, just under the 2-minute bar.

### Mocks (E)

A discipline with no hero, no faculty, no seats and no works renders only the rail it has, the
Overview and the band (no hero box, no empty sections). A sibling left unbuilt loses its band link,
the other six stay. An unknown faculty reference shows its own title, in the rail and as a group on
the programme page. A record with NO faculty is dropped from the programme's list and the LIVE
build fails on the discipline floor (B.Des 7 < 8) — loudly, as §65 requires.

### Where the demo and the board differ

- The back link follows the visitor (here "Bachelor of Design"); the board says "All Bachelor
  Courses". The hero is the template's 2.2:1; the board's 1200:628 is the photo's ratio.
- The Overview is Regular from 768 up, as every standfirst; the board sets it Bold.
- LIVE: the CMS's three works, not the board's seven; the CMS's role lines ("Discipline Faculty").
- The Silent Echo's image was not in the board download (it stopped at 20 images); the thumb
  shows the placeholder. It is a board work, not one of the CMS works without alt text.
- No Social Links; no arrow on the feature (no URL).

## 73. Study at NID: the third primary page, notices as a cards section, and R for LIVE builds

`/study` is the third page sitemap.json calls `"template": "primary"`, from one 1440 board ("04 Study
at NID — Landing"), drawn on the old 32 / 326 grid as Programmes was; `PageGrid` (24 / 330) wins.
It renders `PrimaryTemplate` through a thin route, like About and Programmes, and reads only the
`study-at-nid` document.

### The data

The document (Generic Page) sends a title, SEO, two alt-texted heroes and two SPECIFIC sections,
**both at orderIndex 1** (logged, as Programmes'). The standfirst is "About" block 1 (§69's rule);
block 2 and the one-line "Overview" section have no slot and are logged. Nothing else on the board
is in this document: no child list (the navigation gives Study at NID three children, not the
board's five), no notices, no Life at NID or PM Vidyalaxmi section. Those are the fixture's, LIVE
too. The children's own documents carry that copy (the Vidyalaxmi paragraphs are `pm-vidyalaxmi-
scheme`'s "About" blocks 1–2), but the landing does not read across documents. One more document per
LIVE build: **208 → 209 distinct**, fetched once each. Floor `study-at-nid: 2` sections.

The fixture's standfirst is a copy of "About" block 1, so FIXTURE and LIVE read the same sentence;
the board's Lorem ipsum is never rendered. The hero is Programmes' photograph (the board's), the
file shared rather than copied; LIVE renders `hero[0]`, a drawing class — an editor's fix in the
CMS, as on Programmes.

### Academic Notifications: a cards section of front-end notices

The board's four rows are not `notification` records. That type has two (a Circular and a
Guideline: no date but publishedAt, no file URL) and they are `/study/notifications`' content. The
rows are the academic calendar: `event` records `calendar-01`, `-02`, `-03` and `-05`
(calendar-04, Graduation Jury Week, is on neither board), with a display date in heroText and real
dates only in `detail.schedules[]`. No CMS list says which entries a page shows or in what order.

The six section types stay six. `links` would need a target on every row (the model forbids a
link with none) and `files` a file; neither exists. So the section is `cards` and its items a
front-end-only `NoticeEntry` (`editorial.ts`, `{ id, title, date, notice: true }`), recognised in
`SectionRenderer` and drawn by `NoticesSection`, as Student Work did (§72). Rows are the unlinked
`LinkedRow` shell in a `ul`: title in Label, `text/primary`; date in Micro, `text/tertiary`; 1px
rule. Measured 55.5px rows at a 71.5px pitch (board 56 / 72) at every width, no overflow at 390.
No row is a link and no date is a `<time>`: the dates are display strings and are never parsed.
TODO(designer): the board sets the date in an accent; no accent is AA for text at that size in
every theme, so it is `text/tertiary`, as Home's calendar row and ArchiveRow.

**One list.** Home's Academic Calendar tile showed the same four rows from `home-content.ts`, with
the titles in `messages/en.json`. Both now read `ACADEMIC_CALENDAR` (`src/lib/content/academic-
calendar.ts`); the four titles left `messages/en.json`, because they are content. Home's spelling
won: the last row reads "Oct 16". The board's "Oct16" is not reproduced.

**Backend ask (not made):** a `calendar` content type or flag (the `calendar-` slug prefix
getArticle.ts already filters on); a curated STRUCTURED section on study-at-nid naming which
entries to show, in order; the record in the cards union with `startDate`, optional `endDate`, a
display date and an optional `url`. Also a Life at NID and a PM Vidyalaxmi summary section on
study-at-nid, so the landing does not duplicate its children by hand. Until then the rows are
static, and three of the four are already past (Home shares this).

### Life at NID and PM Vidyalaxmi

The board's Life at NID prose is Curriculum Objectives' text word for word — a placeholder. The
fixture carries the CMS's life-at-nid "Overview" sentence instead (TODO(designer)). The photo is
the CMS's `life-at-nid-hero-1.jpg` (a student at a dress form, 1280 × 628, the board's ratio),
copied to `public/study/`; its alt text is ours (TODO(review)), the CMS's is generic. It renders in
TextSection's image row at 684:330, not the board's 2.04:1 (684 × 336 here): 6px, no new prop.
`PrimaryTemplate` now passes `pattern={false}`: no craft tile beside a section photo, which the
board does not draw. No other primary page has a section image, so nothing else moved.

PM Vidyalaxmi Scheme is the board's two paragraphs, plain. At 330 its title takes two lines inside
its column (measured text right edge 249 of 354).

### CTAs and the rail

"All notifications", "Read more" and "Learn more" are fixture `Link`s (labels are content, as
Programmes' "Read more"), to `/study/notifications`, `/study/life-at-nid` and
`/study/pm-vidyalaxmi`. The five rail rows are sitemap.json's children, by its names. `/study` is
named in `UNLISTED_PAGES` for the back link; the menu is unchanged. No existing href changed:
nothing linked `/study`, and the LIVE menu already pointed its Study at NID title there.

**§69's exemption, widened to section links on primary pages.** All three CTA targets are unbuilt,
and the gate dropped them at first, leaving a landing page with no way on to its children but the
rail. They are the same records the rail lists, so they get the rail's treatment: `KEEP_UNBUILT`
(was `KEEP_UNBUILT_RAIL`, `getPage.ts`) names `/programmes` and `/study`, and on those two pages the
sub-page rail AND every section's links keep an unbuilt link as an unlinked row. Every other page
still drops an unbuilt link (§58 stands). Nothing new draws it: section links already render
through `LinkStack`, whose unbuilt branch is the rail row's — a `<p>` in `text/primary` with a
transparent rule holding the 40px row, no anchor, no arrow, no hover, not focusable. No `href="#"`,
no disabled button, no tooltip. The day a route joins `BUILT_ROUTES` the row becomes the normal
linked CTA (mocked with `/study/pm-vidyalaxmi` built: `<a>`, arrow, `text/secondary`, the
`border/subtle` rule). Programmes gains nothing today: its "Read more" points at
`/programmes/curriculum-objectives`, built since §70.

**Placement by rule.** A text section is a run of siblings on the page grid, not a subgrid, so its
links column went to the next free cell. At 3 columns that was column 1 of the next row, and on
/study's Life at NID the photo then took columns 2–3 of the same row: "Read more" sat beside the
photo. `GridItem` gained `flow-utility` (`utility`'s columns with no row, since a non-subgrid
cannot name one), and the primary template's text sections use it (`TextSection utilityLinks`):
column 4 of the title row at 4 columns (the body leaves that cell free), **column 2 directly below
the body at 3** (a definite column 2 cannot share the body's row), stacked after the body at 2 and
1. The photo follows below. This moved Programmes' "Read more" at 1024 from column 1 to column 2,
still below the body; at the other widths nothing moved. Secondary pages keep free flow.

TODO(designer): the board puts "Read more" in column 4 at the photo's top. The utility rule places
it on the title row at 4 columns; one page's placement does not fork the template. Revisit when
`/study/life-at-nid` is built.

### R for LIVE builds, amended

Compared on the HEAD tree, LIVE against itself: 1 page's `<head>` differed. This change against
HEAD: 32 pages, reproduced in a second build; the change with only the `/study` route file
removed: 4. On every one the `<body>` is byte-identical and the `<head>` holds the same tags; only
`crossorigin=""` on some script tags and the Typekit preconnect's position move. It is existing
variation between live builds, and it grows as pages are added — not this change. **From now on,
for LIVE builds only:** the `<body>` must be byte-identical, and the `<head>` must hold the same
set of tags once `crossorigin=""` is removed from script tags; only their order may differ. FIXTURE
keeps the strict rule (HTML byte-identical), and passes it here. Not investigated further.

**One-time exceptions for this change only**, not part of the rule: the client messages row lost
exactly the four calendar title keys (`Home.academic.r1`–`r4`), and Home's payload differs only by
the four calendar rows' React keys (`"academic.r1"` … → the titles), which are not in the HTML.
Nothing reads the removed keys (searched `src/` and `messages/`; a missing next-intl key does not
fail tsc). Everything else: identical, FIXTURE and LIVE.

### Mocks (E)

No notices: the section and its separator go. A notice carrying a `url` and a machine date: still
an unlinked row with no `<time>`, the URL nowhere in the HTML (NoticeEntry has no such fields
yet). No Life at NID photo: no image row, no box. No hero: the standfirst rises beside the rail. A
two-line rail label: that row is 64px, the pitch holds.

### Where the board and the build differ

- The 24 / 330 grid: hero 1038 × 472 (board 1026 × 472.5), Life at NID photo 684 × 330 (676 × 332).
- The standfirst is CMS copy, not Lorem; Regular from 768 up, as every standfirst.
- Life at NID's prose is the CMS's Overview, not the duplicated Curriculum Objectives text.
- The three CTAs are unlinked text while their pages are unbuilt; notice dates in
  `text/tertiary`; "Oct 16".
- The footer is the site's; the board ends in the Footer Single Block, Programmes' in a Brand
  Strip.

Known limitations: LIVE `<head>` order and `crossorigin` vary between builds; cause not proven
(thought to be which build process renders which page while waiting on the CMS). The notices are
static and partly past. The menu says "Admission Notifications" where the sitemap's children and
the board say "Academic Notifications" (TODO(review), content).

## 74. Admission Process: the secondary template, a CMS-first merge by meaning, and "See more" without JavaScript

`/study/admission` is Study at NID's first child, from one 1440 board ("04 Study at NID / Admission
Process"), drawn on the real 24 / 330 grid with the programme pages' layout. It renders
`SecondaryTemplate` through a thin route: back link (fallback `/study`, "Study at NID"), the
key-info rail beside the hero, the standfirst, four text sections, the sibling band. No hero
placeholder. Every image on the board is a placeholder.

### The data, mapped by meaning

The `admission-process` document (Generic Page) sends a title, SEO, heroText, one hero (alt text
"National Institute of Design") and two SPECIFIC sections, **both at orderIndex 1**: "Admissions"
(a text block — "kindly visit the NID Admissions portal" — and a LINK block to
`https://admissions.nid.edu/`) and "How to Apply" (one sentence: register, DAT, studio test,
interview). Titles alone would cross them, so the page config claims "Admissions" by title for the
board's "How to Apply" section and leaves "How to Apply" to the standfirst rule (the first SPECIFIC
section no rule claims, §69), which consumes it.

The CMS section wins whole: LIVE, "How to Apply" is the CMS's text and its portal link
(`linkBlocks`, a new `TextMergeRule` option: the section's absolute LINK blocks replace the
fixture's external links, in place; email, phone and document links stay). The board's dates
paragraph and fake-website warning are the fixture's and never mix into it, so the closed 2025
cycle does not reach LIVE. heroText is logged, unused. TODO(review): the CMS titles the section
"Admissions"; LIVE, the portal CTA takes the CMS's label "NID Admissions Portal", FIXTURE the
board's "admissions.nid.edu".

B.Des, M.Des and Ph.D have no CMS data and are the fixture's in both modes (TODO(review)), as are
the "Apply at" row, `admissions@nid.edu`, `079-26623462` (dialled as `tel:+917926623462`) and
`info@nid.edu` (TODO(review): confirm they are current). The Ph.D text is the board's visible
copy, which clips at "Both full…"; the end of that sentence ("…full-time and part-time routes are
offered.") is the board's hidden "Full text" layer, read with one Figma call. Two things in that
layer are not used, because the fixture ships to LIVE here: its "reinvent" (the visible copy says
"reinvigorate") and its third paragraph — "Note — the most recent published handbook is 2024–25;
no Ph.D intake is currently listed for 2026–27." — which the CMS's own Ph.D 2027 call (deadline
01 October 2026) contradicts. One more document per LIVE build: **209 → 210 distinct**; no media or
file HEADs. Floor `admission-process: 2`.

**Not built, on purpose:** the "Applications open" rail row (no data, and false today); the three
handbooks (no file URL anywhere — a link needs a target); the four section photos (placeholders on
the board, none in the CMS, and reusing the programme pages' would show one photo twice). The hero
is the CMS's `admission-process-hero-1.jpg`, copied for the fixture with our own alt text
(TODO(review)).

### Stale admissions copy

The board's rail says "B.Des & M.Des 2026–27 open"; its How to Apply says the cycle closed on
1 December 2025. The CMS's news item "Admissions 2026-27 for B.Des. & M.Des." (1 June 2026) says
both: "is now OPEN" and "last Date … Monday, 01 December 2025". Rendered as received, FIXTURE only
for the board's paragraph; corrections belong in the CMS.

### Links and the sibling band

The How to Apply slot holds three kinds of `Link` the model already has — external (arrow, new
tab: Cta's existing rule for external links), email and phone (no icon) — through `LinkStack`. No
`files` section and no contract change were needed. "Apply at" is plain text: `contactCta` does not
link a bare domain, and the How to Apply CTA carries the link.

"More in Study at NID" is sitemap.json's other four children, in its order (`studyBand`,
`sibling-bands.ts`); TODO(designer): the board lists PM Vidyalaxmi Scheme first. All four are
unbuilt. `SIBLING_BAND` (`route-gate.ts`) keeps them as unlinked rows in the rail style, passed for
`/study/admission` only (`KEEP_UNBUILT_BAND`); every other band still drops an unbuilt link. Mocked
with `/study/pm-vidyalaxmi` built: that row becomes a link with its arrow, the others stay text.

Building the page relinks `/study`'s "Admission Process" rail row. The menu entry and the header's
Apply (`APPLY_HREF`) already pointed here and 404ed; they now resolve, with no HTML change.

### "See more" without JavaScript, everywhere

Ph.D's body clips behind "See more" because the board draws it, named by the route
(`clamp: { "section-admission-phd": 7 }`): seven lines of text, measured 226px at 1440 against the
board's 224. The two paragraphs run to eight lines at 1440, so one line is hidden and the button
stays (115px hidden at 390); were the copy to fit, the button would go by ClampedProse's own rule. ClampedProse already had the control (a real button, `aria-expanded`,
`aria-controls`, the existing `Page.seeMore` / `seeLess` strings, no button when the text fits, no
animation). What it lacked: the clamp was in the server HTML, so with JavaScript off the text stayed
clipped behind a button that could not open it — on every page with a clamp.

`globals.css` gains `@custom-variant scripting (@media (scripting: enabled))`, and every clamp and
the button are gated on it: `scripting:line-clamp-[n]`, `scripting:max-tablet:line-clamp-[7]`
(the standfirst), and the button `hidden scripting:inline-flex` (`scripting:tablet:hidden` for the
standfirst's). With JavaScript the HTML is clamped from the first paint, as before; without it the
text is whole and there is no button. A browser that does not know the query gets the same. Checked
with JavaScript off on Admission Process, History and Charter; with it on, History's three clamps,
Charter's phone standfirst and its 768 state are as before.

### R

The §70 rule as amended in §73. FIXTURE: 19 existing pages' HTML changed, **only** in the clamp and
button classes — compared after mapping the baseline's classes to their `scripting:` form, byte-
identical — and their payloads are unchanged (ClampedProse is a client component; its classes are
not in the payload). /study changed only by the "Admission Process" row becoming a link (the one
new href, `/en/study/admission`; the visible text is the same). Everything else identical. LIVE:
54 pages clamp-only, /study the same, the rest identical. No message keys changed.

LIVE builds this round: three, one failed on a CMS timeout (`/public/content/ahmedabad-campus`, no
response in 10s, the baseline's first attempt) and passed on retry. The baseline's passing build
reported `fetched 210, distinct 209`: `next.config.ts`'s media-host probe of `/public/content/home`
got two 429s, and a failure is not stored (§71), so it was fetched twice. Not this change; the new
build is 210 / 210, 81s wall (12 429s, 720s summed).

### Open, not this pass

The primary template places a text section's links by rule (`flow-utility`, §73); the secondary
template still lets them flow into the next free cell. With no section photos here it changes
nothing, but the two templates disagree.

### Where the board and the build differ

- No "Applications open" row, no handbooks, no section photos.
- LIVE: the standfirst and How to Apply are the CMS's (above); the portal CTA reads "NID Admissions
  Portal".
- The hero is the CMS's photograph at the template's 2.2:1; the standfirst is Regular from 768 up.
- Sibling order is sitemap.json's.

## 75. PM Vidyalaxmi Scheme: Admission Process's pattern with one section, and the Study band rule

`/study/pm-vidyalaxmi` ("04 Study at NID / PM Vidyalaxmi Scheme", 1440 only) is built from §74's
pieces and nothing else: `SecondaryTemplate` (back link with fallback `/study`, no hero placeholder),
the rail's Information rows, ClampedProse at seven lines through the route's `clamp`, LinkStack CTAs
(external and email), the `linkBlocks` text rule and `studyBand()`. One more document per LIVE
build: **210 → 211 distinct**. Floor `pm-vidyalaxmi-scheme: 2`.

**The data, mapped by meaning.** The document's "About" section (two text blocks with `<strong>`,
and a LINK block to `https://pmvidyalaxmi.co.in/`) is the board's "About the Scheme", whole:
`textTitle: "About"` plus `linkBlocks`. The document also has a section TITLED "About the Scheme",
one different sentence; it is not the scheme's description, has no slot, and is logged unused
(TODO(review), backend). The standfirst is the fixture's (`intro: "static"`): heroText says
something else, and the board's sentence is only the SEO description, which is not read into the
intro (TODO(review), backend: put it in heroText). The rail's Type and Introduced rows and
`info@nid.edu` are the fixture's (TODO(review)). LIVE, the portal CTA takes the CMS's label "PM
Vidyalaxmi Scheme"; FIXTURE, the board's "pmvidyalaxmi.co.in" (TODO(review): confirm the URL).

The FIXTURE body is the board's two paragraphs, without its third sentence ("For more information,
the students can access the…"), which clips on the board and is in no source here; the CMS stops at
the same place. So the body fits its seven lines at 1440, 1024 and 768 and there is no "See more"
(ClampedProse's own rule); at 390 it is eleven lines and the button shows. Measured with and
without the CMS's `<strong>`, the same. The board's "See more" at 1440 assumed the missing
sentence.

**No hero.** The board's is a placeholder, and the CMS's `pm-vidyalaxmi-hero.jpg` has no alt text,
so the adapter's alt rule rejects it before any request (`hero(media rejected: no altText)`) — and
the file returns 404, which no build check sees: page heroes are not HEAD-checked (only archive and
award thumbnails are). Backend ask: the file, with alt text.

**The Study band rule, widened.** §74 kept unbuilt siblings as unlinked rows on `/study/admission`
only. `KEEP_UNBUILT_BAND` is now Study at NID's children, read from `/study`'s own rail
(`STUDY.derived.subPageLinks`) — one list, so the remaining children need no change. A built
sibling links as usual: here Admission Process links with its arrow, the other three are text.

Building the page relinks three hrefs: `/study`'s rail row "PM Vidyalaxmi Scheme" and its "Learn
more" CTA, and `/study/admission`'s sibling row. The menu and the LIVE footer already pointed here
(ungated) and now resolve.

Known limitations:
- **The FIXTURE footer's paths are not sitemap.json's** (LIVE builds them from the CMS slug table
  and is right). Six stale: `/pm-vidyalaxmi` (→ `/study/pm-vidyalaxmi`), `/young-designers`
  (→ `/study/young-designers`), `/integrated-design-services` (→ `/consulting/ids`), `/placements`
  (→ `/industry/placements`), `/right-to-information` (→ `/regulatory/rti`), `/privacy-policy`
  (→ `/privacy`). Fixing them changes every FIXTURE page's footer; a separate pass.
- The hero 404 is invisible to the build (above).

## 76. The last three Study at NID pages, and the list of documents

`/study/life-at-nid`, `/study/notifications` and `/study/young-designers` (1440 boards only) are
Admission Process's pattern (§74, §75): `SecondaryTemplate`, Information rows, ClampedProse through
the route's `clamp`, LinkStack CTAs, `linkBlocks`, `studyBand()`. With them every Study at NID link
resolves: `/study`'s five rail rows and its "All notifications" and "Read more", every sibling band,
Home's Young Designers tile and the convocation article's "Young Designers 2026" link (which the
gate dropped until now). Three more documents per LIVE build (211 → 214), plus a HEAD for each
CMS-linked file (below). Floors: `life-at-nid: 8`, `academic-notifications: 1`, `young-designers: 3`
sections. `academic-notifications` maps to `/study/notifications` in the CMS slug table.

### What is new, and only this

**A list of documents.** Academic Notifications' six downloads are full-width rows in columns 2–3
with contacts in column 4; no renderer drew that. `LinksSection` gained a `documents` layout (one
LinkStack row per item across columns 2–3) and draws the section's `contacts` in column 4 — in
`documents` and `two-up`, the two layouts that leave column 4 free. A page names it per section
(`SecondaryLayout.documentLists`). The CMS feeds it: `linkBlocks` on a `links` section makes the
section's LINK blocks its items, in CMS order with CMS labels (a links section has no body slot, so
the section's TEXT block is logged). **This is the pattern for every future document page —
Tenders, RTI, Careers:** a `links` section, `documentLists`, a text rule with `linkBlocks`.

A first version drew `two-up`'s contacts as `{contacts.length > 0 && …}`; the empty slot reached
the RSC payload and changed Ahmedabad's (HTML identical). It now returns the original element tree
when there are no contacts; R shows no other page changed.

**A CMS file as a document link.** A LINK block with no `url` and its file in `media` (Young
Designers' "Download Young Designers") becomes a document link: `document` is the media id, and
the file's URL rides beside it as front-end-only `file` (`CmsFileLink`, documents.ts) because the
API resolves no document id to a path. It renders in the document style (file glyph and ↗, new
tab). A block with neither url nor file is dropped and logged. The admission handbooks will arrive
the same way.

**Every CMS-linked file is checked.** `withServedFiles` (getPage.ts) HEADs each link the adapter
made from a LINK block (`link-cms-…`) that points at a file — a document link, or a URL ending
`.pdf` — once per build with media.ts's rule (`fileServes`; only 404/410 is missing, anything else
after retries fails a LIVE build). A missing file is dropped and logged. Fixture links are never
checked, so FIXTURE stays offline. Site links (the portals, the microsite) are not files and are
not checked.

**`hero: "static"`** (`PageMergeConfig`) keeps the fixture's hero whatever the document sends.
Young Designers' CMS hero is a 1298 × 337 banner with its text baked in ("45th Convocation… Dr. V
Narayanan"): the 2.2:1 crop cuts the text, and the alt text does not carry it. No hero, the
closed-up state.

### The data, mapped by meaning

- **Life at NID:** the standfirst is "Overview" (the first section no rule claims); Hostel, Dining,
  Guest House, Health Care, Counselling and Extra Curricular Activities are their same-titled CMS
  sections, whole. The CMS's one-line "Extracurricular Activities" (orderIndex 7) duplicates the
  last and is logged unused (TODO(review), editor). Hero: the CMS's hero[0], the photograph /study's
  Life at NID section also shows. The rail and Hostel's CTAs are the fixture's (TODO(review)).
  Hostel's CTAs are one stack in board order — email, phone, Ahmedabad Campus, Gandhinagar Campus;
  the board puts the campus links at the photo's row (TODO(designer)). "Contact NID" and
  "Alpavirama" have no built route and no URL: no rows.
- **Academic Notifications:** the standfirst is heroText (the section's TEXT block would otherwise
  render twice); "Notifications" is the board's "Downloads" (TODO(review): the CMS title). The six
  rows are external PDF links, so they take the plain ↗ — as the board draws them. No "Last updated"
  row: there is no `updatedAt`, `publishedAt` is a publish date, and a hard-coded date goes stale.
  Type and the contacts (edudoc@nid.edu, +91 79 2662 9500) are the fixture's (TODO(review)).
- **Young Designers:** the standfirst is the fixture's (heroText says something else; the board's
  sentence is the SEO description). About, Disciplines and Convocation Messages are the CMS's,
  whole; About's LINK blocks are its CTAs — the PDF (the 2025 edition, TODO(review)) and the
  microsite. The quote is an ordinary paragraph: a pull quote would print it twice in LIVE. No
  section photos: the CMS's are square portraits the 684:330 row would crop. The rail is the
  fixture's (a past convocation, TODO(review)).

FIXTURE copy is the board's, with clipped lines left out, never completed: Life at NID's second
Extra Curricular paragraph and Young Designers' third Convocation line.

### Inert, and kept

With all five children built, `/study`'s `KEEP_UNBUILT` entry and the Study sibling rule
(`KEEP_UNBUILT_BAND`) withhold nothing. Both stay: a child page removed later falls back to an
unlinked row instead of a dropped one.

### Clamps, measured

Seven lines for Hostel and Extra Curricular (224px, §74); six for Disciplines and Convocation
Messages (196px = 6 × 30 + one 16px paragraph gap). Where "See more" shows, by ClampedProse's own
fits-means-no-button rule:

| Section | LIVE (the CMS's copy) | FIXTURE (the board's) |
|---|---|---|
| Hostel | every width | 390 only |
| Extra Curricular Activities | every width | 390 only |
| Disciplines | 390 only | 390 only |
| Convocation Messages | never — three short lines | never |

The board draws "See more" on all four at 1440; its copy runs on past what the CMS or the visible
board text holds.

### R and the mocks

FIXTURE and LIVE: Home (the Young Designers tile now links), `/study` (three rail rows, "All
notifications", "Read more"), and the bands on `/study/admission` and `/study/pm-vidyalaxmi` (three
rows each) changed, by those hrefs only; FIXTURE also the convocation-2026 article (its "Young
Designers 2026" link, which the CMS's version of the article does not carry). Every other page
identical; LIVE, some pages differ in `<head>` order only (§73). LIVE: fetched 221, distinct 221 —
214 documents and 7 file HEADs. Four LIVE builds, one CMS timeout
(`/public/content/gandhinagar-campus`, the baseline's first attempt).

Mocks: a CMS-made download whose file 404s is dropped and logged (`dropped 1 linked file that
404`), the other rows stay; a LINK block with neither url nor file is no row
(`dropped 1 LINK block with no url or file`); no `updatedAt` is no "Last updated" row (the
shipping state); Hostel is a section with two CTA groups and no photo; bodies that fit have no
button; Young Designers has no hero.

## 77. Image placeholders on the Study at NID pages, and the switch that removes them

**Decision (2 Oct 2026).** Where a Study at NID board draws an image and there is no real one, the
page draws the board's flat placeholder instead of closing the space up, so it has the board's
layout while the photos are pending. A real image always wins over its box, with no code change.
This reverses "no image, no box" (§74–§76) for the five Study children only. CLAUDE.md's "an empty
scaffold reads as neglect" still holds for launch, which is what the switch is for.

**Launch checklist: turn `SHOW_IMAGE_PLACEHOLDERS` off, or replace every placeholder with a real
photo.**

### The switch

`SHOW_IMAGE_PLACEHOLDERS`, one constant in `src/lib/content/placeholders.ts`, default `true`. It is a
constant rather than an env value, so turning it off is a reviewed commit and not a deploy setting
that could put empty boxes on the live site. The five route files read it through two helpers:
`heroPlaceholder={HERO_STAND_IN}` and `imaged={imagedSections(…)}`. Off, these are `false` and
`undefined`, exactly the props §74–§76 passed, and the pages are byte-identical to §76 (R below).
FIXTURE and LIVE behave the same.

### The look

It is the existing `ImagePlaceholder`: one `div`, `aria-hidden="true"`, a flat `bg-accent-subtle`
field, no icon, text or label, no role, no alt, not focusable. It is the same box the campus pages,
Charter, History and the archive and award rows draw, so every placeholder on the site looks
alike. The hero box is the real hero's crop (`HERO_CROP`: `rounded-tl-hero`, 4:3 → 16:9 → 2:1 →
2.2:1). A section box is TextSection's photo row at 684:330 with square corners (§8.6 gives the
radius to a secondary hero only). Swapping in a real image moves nothing.

- **Hero.** `PageHero` gains a third mode, `placeholder="stand-in"`. With no asset it draws the
  box. With one, it takes exactly the `false` path, wrapped in `HideOnImageError`, so a hero that
  404s is still removed rather than shown broken. Plain `true` would have dropped that wrapper on
  Admission, Life at NID and Notifications, whose heroes are real, and changed their HTML.
- **Sections.** TextSection's existing `imagePlaceholder`, reached through `SecondaryLayout.imaged`
  (the campus pages' mechanism); no component change. The route names each section whose board
  draws a photograph; nothing is added to a section by default.

### A real image wins

- **Heroes:** unchanged. The adapter's alt rule (media.ts) decides.
- **Sections: `PageMergeConfig.sectionImages`.** On an opted-in page, a whole-section text rule's
  first IMAGE block that passes media.ts (alt text, an allowed host) and `rejectMedia` becomes
  the section's image. Refusals are logged (`section:dining: image rejected (no altText)`).
  Opted in: Admission, Life at NID and Young Designers. On those three pages every section a rule
  feeds is one the board gives a photo. PM Vidyalaxmi and Notifications draw none and are not
  opted in. No other page is: it would add photos the designer never drew. A slice rule
  (`blocks`) never takes an image, since several slices share one section.
- **Served files.** `withServedFiles` (getPage.ts) now also HEADs a CMS section image, the only
  section image with an absolute URL, with media.ts's rule. One that 404s is dropped, so the box
  stays rather than a broken image. Fixture images are never checked. The log line now reads
  `dropped N CMS file(s) that 404`, since it covers images too.
- **`PageMergeConfig.rejectMedia`** replaces §76's `hero: "static"`, which is deleted. It is a
  list of CMS media ids never used as a hero or a section image. Young Designers rejects three:
  - the banner hero (`young-designers-hero.png`, text baked in);
  - About's and Convocation Messages' square portraits, which the 684:330 row would crop (§76).

  No shape rule is available, because the API sends no dimensions. An id is precise, and an
  editor's next upload has a new id, so it shows with no code change. A refused hero keeps the
  fixture's, which is none here, so the stand-in box is drawn. LIVE fetch count is unchanged:
  fetched 221, distinct 221. No section image is accepted today, so there is no new HEAD.

### The placeholders

| Page | Hero | Section boxes |
|---|---|---|
| /study | real (unchanged) | none: Life at NID has its photo (unchanged) |
| /study/admission | real | How to Apply, B.Des, M.Des, Ph.D |
| /study/pm-vidyalaxmi | **box** (the CMS hero has no alt text) | none on the board |
| /study/life-at-nid | real | Hostel, Dining, Guest House, Health Care, Counselling, Extra Curricular |
| /study/notifications | real | none on the board |
| /study/young-designers | **box** (the banner is refused) | About, Disciplines, Convocation Messages |

Two heroes and thirteen sections. `PrimaryTemplate` (/study, About, Programmes) is not touched;
`"stand-in"` is used only by these routes.

Measured on the LIVE build (Playwright, 1440 / 1024 / 768 / 390):

- The hero box is 1038 × 471.8 / 642.7 × 321.3 / 720 × 405 / 358 × 268.5, the real heroes' size
  on Admission and Life at NID.
- A section box is 684 × 330 / 642.7 × 310 / 720 × 347.4 / 358 × 172.7, /study's real Life at NID
  photo.
- No horizontal overflow at any width.
- No placeholder is in the accessibility tree (CDP: every one `ignored`) or in the tab order.

### Where the board and the build differ

The secondary template still places a text section's links by free flow (§74, "open"). At three
columns, Admission's How to Apply CTAs and Ph.D's email now sit in column 1 beside the photo box;
before §77 there was no box beside them. The campus pages behave the same. At 1440 the links take
column 4 of the body's row, as before. TODO(designer): the same question §73 settled for the
primary template.

### R

The §70 rule as amended in §73.

- **Switch OFF:** every page identical to HEAD, FIXTURE and LIVE.
- **Switch ON:** the four pages in the table change, by the boxes listed and nothing else. Every
  other page is identical.
  - The HTML is byte-identical once the boxes are removed.
  - The payload reconciles the same way, with one structural effect. Flight writes the
    standfirst, and on Young Designers LIVE one section box, as a row of their own, referenced
    where they stood. The content is unchanged.

**One more LIVE-only variation, not this change.** Flight writes next-intl's `localeCookie` object
(`{"name":"NEXT_LOCALE","sameSite":"lax"}`) inline in one payload row and as a reference from
another. Which row holds it varies between LIVE builds of the same code: HEAD against OFF differed
on two pages (Programmes, Curriculum Objectives), HEAD against ON on three others. The HTML is
identical on all of them. LIVE R now treats the two forms as equal. Cause not investigated; FIXTURE
builds never showed it.

### Mocks (E)

A copy with the API altered in getPage, deleted after:

- **Hostel with an alt-texted IMAGE block:** the photo replaces the box at the same size at all
  four widths (684 × 330 … 358 × 172.7). Log: `section:hostel + image`.
- **Dining with an IMAGE block without alt text:** the box stays. Log: `image rejected (no
  altText)`.
- **Guest House with an image whose file 404s:** the box stays. Log: `dropped 1 CMS file that
  404`.
- **Young Designers with a photograph under a new id ahead of the banner:** it replaces the hero
  box at the same size; the banner is still refused (`hero: 1 rejected (rejectMedia …)`).

## 78. Research & Publications: the fourth primary page, one section from three CMS sections

`/research` is sitemap.json's fourth `"template": "primary"` page, from one 1440 board ("05 Research
& Publications — Landing"). It renders `PrimaryTemplate` through a thin route, as About, Programmes
and Study do. It has the title, the eight-row sub-page rail beside the hero, the standfirst, and
one section: Research at NID. That section is prose behind "See more", the page's two contacts in
column 4, and seven centres as title-only Thumb tiles two-up.

### The data: one page section, three CMS sections

The `research-publications` document (Generic Page) sends:
- a title and SEO;
- two heroes, both with alt text;
- two page-level contacts;
- two SPECIFIC sections, **both at orderIndex 1** (logged);
- a STRUCTURED `research_center` list (CURATED, 7 items).

Mapped by meaning, as §74 did:

| Board slot | CMS source |
|---|---|
| Standfirst | the SPECIFIC section titled "Research at NID": one sentence on the centres, the first section no rule claims |
| Research at NID: title | the board's (`keepTitle`); the list is titled "Research Centres & Publications" |
| Research at NID: body | the SPECIFIC "About" (`bodyTitle`) |
| Research at NID: tiles | the `research_center` list, in CMS order |
| Contacts | the document's contacts, moved into the section by the route (`contactsIn`) |

`SectionMergeRule` gains `bodyTitle` and `keepTitle`; `bodyTitle` counts as claimed, so "About" is
never the standfirst. `textBody` now also gives a `cards` section its body. CardsSection already
rendered a cards body (Ahmedabad's Disciplines).

**The body differs by mode.** The FIXTURE body is the board's hidden full text, verbatim: two
paragraphs, "NID’s" with the curly apostrophe. LIVE is the CMS's "About", a one-paragraph
paraphrase without the four Research Chairs and with "1960s" for "mid-1960s".
TODO(review), backend: "About" should carry the board's text.

**The clamp** is eight lines of text, the board's cut at "…in partnership with…", four lines per
paragraph at 684 (§55's count). "See more" shows only when the text overflows, by ClampedProse's
own rule:
- FIXTURE: at every width.
- LIVE: the shorter CMS text fits at 768 and up, so the button shows at 390 only.

Without JavaScript the text is whole and there is no button (§74).

One more document per LIVE build, and 4 HEADs (below): **221 → 226 distinct**, fetched == distinct.
Floors: `research-publications`, 3 sections and 7 listed items.

### Photos

- **Hero.** Neither CMS hero is the board's photograph. Hero 1 is a railway-coach render; hero 2
  is the bamboo-furniture room the board puts on two tiles. Both are refused by id
  (`rejectMedia`, §77), so FIXTURE and LIVE show the board's file,
  `public/research/hero-red-string-acrylic.jpg`, taken from the board with one `download_assets`
  call. Its alt text is ours (TODO(review)). A new upload has a new id and shows with no code
  change. Backend ask: the board's photo as the landing's hero 1.
- **Tiles: each centre's own CMS hero-1, never the board's tile photos.** Compared byte for byte
  with the board's files:
  - The board's Nation Building tile is IPR's CMS hero, a brass gong.
  - Its IPR and Bamboo tiles are both the landing's bamboo room.

  So Nation Building, which has no photo anywhere, draws ThumbCard's existing empty box. That box
  does not depend on `SHOW_IMAGE_PLACEHOLDERS`. IPR shows its own gong, Bamboo its own workshop
  group.
- **`photoFallback`.** The list's thumbnails for Natural Fiber and Railway are a different file
  that 404s and has no alt text, so the adapter refuses them. The rule, applied in
  `getPage.withPhotoFallback`, gives a CMS card whose photo was refused, never sent, or does not
  serve the fixture card's photo at the same route. It logs one `[cms]` line per fallback:
  `[cms] /research: /research/railway photo from the fixture — no usable CMS photo`.
  - The fixture's photos are copies of each centre's own CMS hero-1 in `public/research/`, which
    is the only reason the rule is acceptable.
  - Only cards that HAVE a fallback are checked: one HEAD each per build, 4 today (ICIC, Bamboo,
    Handloom, IPR). So a CMS photo wins as soon as it is accepted and serves, and a FIXTURE build
    stays offline.

  Backend ask: fix both list thumbnails.
- **Alt text.** The CMS's alt texts name the centre, which the tile's title already says.
  TODO(review).

### New, and only this

- **`PrimaryTemplate` props**, each with SecondaryTemplate's shape:
  - `clamp`, keyed by section id;
  - `thumbMeta={false}`, passed to CardsSection and ThumbCard: the title alone. LIVE items carry
    heroText as `intro`, and Nation Building's begins "PLACEHOLDER —";
  - `contactsIn`: the page's contacts in that section's column 4, not under the standfirst.
    SecondaryTemplate already does this for its first section.
- **CardsSection draws section contacts** in the utility slot, with the section's links if it has
  any, placed before the cards in source order:
  - column 4 of the title row at 4 columns;
  - column 2 under the body at 3. The title row has no free cell there, since the body takes
    columns 2–3 (§37, §73). TODO(designer): the board draws them on the title row; at 3 columns
    it cannot.
  - after the body at 1–2 columns.

  A first version added the slot as `{contacts.length > 0 && …}`. The empty slot reached the RSC
  payload of every cards section on the site (About, Programmes, the campus pages, News & Events):
  HTML identical, payload not, the §76 trap again. A section without contacts now renders exactly
  the element it always did.
- **Card data.** `PAGE_ID.research` → "/research", mapped to `thumb`. Three ids are added
  (`researchNationBuilding`, `researchIpr`, `researchNidPress`), plus the eight centres' CMS slugs
  at sitemap.json's paths. The CMS slugs `innovation-center-natural-fiber` and
  `railway-design-center` are not the routes' last segments.

### The gate, and what links

- `/research` joins `BUILT_ROUTES` and `KEEP_UNBUILT`. All eight rail rows and seven tiles point
  at unbuilt centre pages. They render as unlinked rows (§69) and unlinked tiles (`cardHref`):
  no anchor, not focusable, no `href="#"`.
- `UNLISTED_PAGES` names "/research", so the back link can name it.
- Mocked with `/research/railway` built: its rail row and its tile both link, and nothing else on
  the page changes. Ahmedabad's "Railway Design Centre" row (a detail list) links too.
- **Hrefs that changed:** Home's Research tile only (FIXTURE and LIVE), which now links
  `/en/research` with the arrow reveal. The LIVE menu already linked `/research` (ungated, §34);
  the FIXTURE menu gives Research no title link.

### Board drift

- **Four orders.** The board's rail, the board's tiles, sitemap.json's children and the menu
  (NID Press before IPR) all differ. The rail and the fixture's tiles follow sitemap.json; LIVE
  tiles follow the CMS list, which today is the same order. TODO(designer).
- **Labels.**
  - The rail and tiles say "International Centre for Indian Crafts (ICIC)", as sitemap.json and
    the CMS do; the board drops "(ICIC)".
  - "Center"/"Centre" spellings are sitemap.json's.
- **NID Press has no tile:** 7 tiles for 8 centres, as drawn. TODO(designer).
- **The rail rows wrap less than on the board.** At 1440 only ICIC and Nation Building take two
  lines (64px); the board also wraps Natural Fiber and Handloom. Its rows are linked and carry the
  ↗ arrow, while unlinked rows have no arrow and so more width. They will match once the centre
  pages are built.
- **Hero size.** 1038 × 472 at the template's 2.2:1; the board's is 1038 × 584.
- **Standfirst.**
  - The board's is History's opening paragraph, a placeholder never rendered.
  - Regular from 768 up, as every standfirst.
- **Body colour.** `text/primary`; the board draws `text/secondary` (the template TODO).
- **Contacts at 3 columns:** below the body, as above.

### R

The §70 rule as amended in §73 and §77.

- **FIXTURE:** only Home changed, by its Research tile's link. HTML outside the tile is
  byte-identical, and the three payload rows that differ (one removed, two added) are all the
  tile's. Every other page is identical. `/en/research` is new and builds as `●`.
- **LIVE:** the same.

LIVE builds of this change:
- 145s, 141s, two failures on CMS timeouts not this page's (`/public/content-items?contentType=news`,
  `/public/content/jignesh-khakhar`), then 79s.
- HEAD on the same machine: 93s and 146s.

The page does not measurably move a build that already straddles the 2-minute bar.

### Mocks (E)

A copy with the merged page altered in getPage, deleted after:
- **No contacts:** none anywhere.
- **No body:** the tiles rise to the title row (columns 2–3), the contacts stay in column 4, and
  at 1024 the contacts take column 2 of the title row.
- **No tile photos:** seven boxes.
- **One tile:** one tile, two-up position.
- **No hero:** the rail and standfirst close up.
- **The CMS list reversed:** the tiles render reversed, in CMS order and never re-sorted.

Playwright, FIXTURE and LIVE at 1440 / 1024 / 768 / 390:
- no horizontal overflow;
- the rail beside the hero at 1024 and up;
- tiles two-up at 768 and up (157px tall at 1440, as the board) and one-up at 390, with no title
  overflow, including "Design Research & Innovation Centre for Nation Building" at 390;
- "See more" opens (316 → 406px at 1440, FIXTURE);
- the only tab stops in the page body are "See more" (where shown) and the two contacts.

Known limitations:
- The CMS's centre alt texts are names.
- Nation Building has no photo and a "PLACEHOLDER —" heroText (hidden by `thumbMeta`).
- The SEO description says "Six research centres"; the list has seven. TODO(review), backend.

## 79. The research centres: one route, one layout rule, seven pages

Research & Publications' eight children (sitemap.json; eight 1440 boards, one secondary template
eight times) are **one dynamic route**: `src/app/[locale]/research/[slug]/page.tsx`. It renders
`SecondaryTemplate` through `getPage`, from one fixture module. There are no per-centre page files
or components and no branch on the slug. The discipline route (§72) is the precedent; §57's "three
route files, not `[campus]`" predates `registerBuiltParams`.

### The list, the gate, and why it is static

`src/lib/content/research-centres.ts` imports nothing. It holds:
- `RESEARCH_CHILDREN`: sitemap.json's eight, in its order. They are the landing's rail and every
  centre's band (`researchBand`, beside `studyBand`).
- `BUILT_RESEARCH_CENTRES`: the seven that build.

**A centre builds iff it has a fixture entry.** The fixture is typed
`Record<BuiltCentre, Centre>`, so tsc fails if the two lists disagree. That is the rule, without
`links.ts` importing a fixture.

`links.ts` registers the built list with the route gate **at module load**. The disciplines
register inside `getPage`, which only programme pages call. Centres are linked from places that
never load the centres' data:
- Ahmedabad's Railway row and Gandhinagar's Natural Fiber row (detail lists);
- the North-East Artisans article's ICIC, Bamboo and Handloom links;
- the landing.

A gate that ran before a data module registered would withhold those links.

`generateStaticParams` reads the same list (`dynamicParams = false`), and `/research/[slug]` joins
`BUILT_ROUTES`. A withheld or made-up slug is a 404 (checked: `nation-building`,
`made-up-centre`).

**Nation Building is withheld.** Its CMS document is placeholder copy:
- heroText "PLACEHOLDER — …";
- About "PLACEHOLDER TEXT — pending real content…";
- no hero, no contacts.

Its board is placeholder copy too. It has no fixture entry, so its rail row, tile and band row
stay unlinked rows everywhere (`KEEP_UNBUILT`, `KEEP_UNBUILT_BAND`). None of its placeholder copy
is in the repo. TODO(review): add it when real content lands. Backend ask: a draft/published
state, since the API serves the placeholder as published.

**An import cycle, avoided.** The band reads the list, not the landing fixture. The landing's
tiles take their photos from the centre fixtures, so a band read through the landing would be a
cycle: landing → centres → sibling-bands → landing.

### The data: one CMS section, sliced by meaning

Every centre's document (`railway-design-center`, `innovation-center-natural-fiber`, `icic`,
`bamboo`, `handloom`, `ipr`, `nid-press`) has:
- title, SEO, heroText, two contacts, two alt-texted heroes (both serve);
- **one** SPECIFIC "About" section of 2–3 TEXT blocks;
- no images, no LINK or file blocks, no structured key info.

NID Press is a "static" type; the adapter reads it the same way.

The board's sections are those paragraphs. Each fixture section names its paragraphs
(`cms: [from, to]`); getPage turns them into TextMergeRule slices, `{ textTitle: "About", blocks,
of }`, with the `of` guard (§59): any other paragraph count, and every slice falls back to its
fixture body, loud and whole. The standfirst is heroText, since "About" is claimed.

| Centre | Board section ← CMS paragraph |
|---|---|
| Railway | About ← 1 · Focus Areas ← 2 |
| Natural Fiber | About ← 1 · Mission & Vision ← 2 |
| ICIC | About ← 1 · Approach ← 2 |
| Bamboo | About ← 1 · Activities ← 2 |
| Handloom | About ← 1 · Purpose ← 2 |
| IPR | About ← 1 · Role of NID's IPR Cell ← 2 · Recognition ← 3 |
| NID Press | About ← 1–3 · Catalogue: board-only |

The fixture copies the CMS as sent, so FIXTURE and LIVE render the same words on all seven
(compared run by run, `<strong>` included). Only the footer differs, as on every page.

- **IPR's "Role"** opens with its own heading in `<strong>`. It is rendered as sent, so the title
  repeats. TODO(review): editor fix requested; no string stripping. (The adapter's "stripped
  <strong>" log lists every tag it saw; `<strong>` is kept.)
- **NID Press, mapped by meaning against the board:**
  - ¶1 is the board's About ¶1.
  - ¶2 is its About ¶2 (The India Report, The Ahmedabad Declaration) and also names the partner
    publishers the board puts under Catalogue. A paragraph cannot be split, and most of it is
    About.
  - ¶3 ("Recent publications feature perspectives…") matches neither, so it goes to About. CMS
    text is never dropped.

  No CMS paragraph is about the catalogue, so the Catalogue body is the board's first paragraph,
  board-only, in both modes. The board's second Catalogue paragraph (the publishers) is left out,
  because LIVE's About already names them. TODO(review).
- **Key info.** Railway (Campus, Established) and Natural Fiber (Campus, Priority fibres) carry
  the board's facts from the fixture in both modes. The CMS has them only in prose. Backend ask:
  structured key info.

### One layout rule

The route computes it from the response, with no template change and no per-slug exception:
- **Every text section is imaged.** All eight boards box every section; this is the §77
  placeholder, under the one `SHOW_IMAGE_PLACEHOLDERS` switch, whose comment now covers these
  pages.
- **Every text section clamps at eight lines,** the /research landing's count. "See more" shows
  only where a body overflows.

Measured on the FIXTURE build, the same words as LIVE:

| Width | Sections with "See more" |
|---|---|
| 1440 | NID Press About · Handloom Purpose |
| 1024 | NID Press About |
| 768 | NID Press About |
| 390 | Railway About + Focus Areas · Natural Fiber About · Bamboo About + Activities · Handloom Purpose · IPR Role · NID Press About |

The boards clip Railway About and Focus Areas, Natural Fiber About and Mission & Vision, ICIC
About, Bamboo Activities, Handloom Purpose and IPR Role at 1440. The CMS's shorter copy fits
eight lines on all but Handloom Purpose, and NID Press About (three paragraphs) clips where the
board shows its board text whole. TODO(designer): no single count matches every board; drift.

Heroes are each centre's own CMS hero 1 (LIVE) or its copy in `public/research/` (FIXTURE). They
are never the landing's photo or another centre's. The boards use the landing's acrylic box on
NID Press and IPR, and IPR's gong on Nation Building. `HERO_STAND_IN` applies, but every built
centre has a hero.

### Smaller rules

- **One photo, one owner.** The landing's tiles take their photo objects from the centre fixtures,
  and the landing's `photoFallback` (§78) reads them. Natural Fiber's and Railway's list
  thumbnails still 404. Kept, with its 4 HEADs, rather than have the landing read the centre
  documents; that would reverse §73's no-cross-document-read rule.
- **A phone with an extension.** `contactCta` turns "+91 80 2972 5006 Ext. 115" (Bamboo) into
  `tel:+918029725006;ext=115` (RFC 3966), labelled as sent. Only a value that ends in an
  extension matches; R shows no other contact changed. "+91 79 26629689" (IPR) was already
  `tel:+917926629689`.
- **CTAs.** "Gandhinagar Campus" (Natural Fiber) and "Bengaluru Campus" (Bamboo) are page links
  to the built campus routes on About, placed by the utility rule; the boards put them beside the
  photo (§73's drift). The boards' "NID Press Catalogue 2026", "IPR Catalogue (PDF)" and "Article
  on IPR — Rupankan" have no file or URL anywhere, so they get no CTA. Backend asks.
- **Floors.** 1 section for each of the seven documents.

### Board drift (TODO(designer))

- **Rail vs contacts.** Railway and Natural Fiber put key info in the rail and contacts in About's
  column 4. The other six put contacts in the rail. The template's rule wins for all eight: key
  info in the rail, the page's contacts in column 4 of the first section.
- **Band order** differs board to board; the band is the /research rail's order minus self.
- **Titles.** ICIC's is the CMS's "…(ICIC)". Titles take one or two lines at 1440; the boards'
  one three-line title is Nation Building's, which is withheld.
- **"See more" placement:** as above.

### R, requests and time

The §70 rule as amended in §73 and §77.

| Mode | Pages that changed |
|---|---|
| FIXTURE | /research (its rail and tiles relink: 13 hrefs), Ahmedabad (Railway row), Gandhinagar (Natural Fiber row), the North-East Artisans article (its three centre links, which the gate had dropped, appear) |
| LIVE | the same, except the article; LIVE serves the CMS's article, which has no centre links |

On every changed page the visible text is identical, except the article's three new link rows,
and the payload changes are those links plus Flight regrouping. A link becomes its own row, the
deduplicated `localeCookie` moves to the new first link (§77), and the landing's hero row is
inlined; its content is checked identical. Every other page is identical.

**LIVE: 226 → 233 distinct, fetched == distinct** (+7 documents; the landing's 4 HEADs stay).
Floors 47/0. Build 142s with 16 rate-limit retries, against HEAD's 81s with 10. That is one
sample each, inside HEAD's own 81–146s range (§78), but 7 more documents are 7 more chances at a
429.

### Mocks (E) and Playwright

**E** (copies, deleted after):
- **No sections:** the page refuses empty sections and keeps its hero, standfirst and band. The
  page contacts go too: the template puts them in the first text section, and there is none.
- **No contacts:** none render.
- **A real section image:** it replaces its box, both 684 × 330.
- **A ninth centre,** added as data only (the list and one fixture entry): tsc passes and it
  builds (8 routes). It joins the landing's rail, tiles and every band.
- **The switch off:** every centre page is its ON HTML minus the photo boxes, byte for byte.

**Not possible today:** a *CMS* image replacing a box. Slices never take an image (§77: several
rules share the section), and every centre is slices of one section. When the backend splits
"About" into real sections, whole-section rules plus `sectionImages` deliver it. Backend ask.

**Playwright** (FIXTURE, 1440 / 1024 / 768 / 390; Railway, Natural Fiber, IPR, NID Press, plus
Bamboo, ICIC, Handloom):
- titles take 1–2 lines, no horizontal overflow;
- the back link reads "Research & Publications" from a fresh session;
- "See more" opens with JavaScript, and without it no button shows and the text is whole;
- Bamboo's "+91 80 2972 5006 Ext. 115" fits at 390 (358px);
- the band is 7 rows, two-up at 768 and up and one-up at 390, with 6 linked and Nation Building
  not focusable;
- tab order: back link, "See more" where shown, the two contacts, the six band links.

## 80. Consulting & Entrepreneurship: the fifth primary page, films as links, contacts by section

`/consulting` is sitemap.json's fifth `"template": "primary"` page, from one 1440 board ("06
Consulting & Entrepreneurship — Landing"). It renders `PrimaryTemplate` through a thin route, as
the other four do. It has:
- the title (2 lines);
- the five-row sub-page rail beside the hero;
- the standfirst;
- **Integrated Design Services**: a text section with prose behind "See more", and its FAQ and
  contacts in column 4;
- **IDS Resources**: a links section of the two films and two PDFs.

### The data, mapped by meaning

The `consulting-and-entrepreneurship` document (static, Generic Page) sends:
- a title, SEO, heroText;
- three heroes with the same alt text;
- seven page-level contacts;
- four SPECIFIC sections, no orderIndex ties: "Integrated Design Services" (6 paragraphs and a
  "FAQ - IDS" PDF), "IDS Resources" (four LINK blocks), "Continuing Education Programme" and
  "National Design Business Incubator".

It has no VIDEO blocks and no STRUCTURED list.

| Board slot | Source |
|---|---|
| Standfirst | IDS paragraph 1 ("“The India Report” was submitted…"), §69's `firstTextBlock` rule. The board's is a shorter paraphrase of the same sentence |
| IDS body | IDS paragraphs 2–6 (`afterIntro`). 2–4 are the board's hidden full text verbatim; 5–6 (how a project runs, students on IDS projects) are the CMS's alone and render behind "See more". TODO(review) |
| IDS column 4 | the FAQ PDF (`linkBlocks`), then the four IDS contacts |
| Film tiles and Completed Projects | "IDS Resources", in CMS order with CMS labels (below) |

- **The rail** is the fixture's: sitemap.json's five, by their titles, all unbuilt and so
  unlinked rows (`KEEP_UNBUILT`). TODO(designer): the board adds "Clients of NID IDS", which has
  no sitemap entry (the CMS's clients list is a PDF in IDS Resources), and says "Continuing
  Education Programme".
- **CEP and NDBI.** "Continuing Education Programme" and "National Design Business Incubator" are
  not on the board. They are not rendered (sections are opt-in, §78) and are logged as unused.
  TODO(designer).
- **Children:** `integrated-design-services` repeats IDS and IDS Resources;
  `continuing-education-programme` exists; NDBI, Outreach and Ongoing Projects have no document.
- **Requests:** one more document per LIVE build, plus three file checks (§76), one per PDF:
  **233 → 237 distinct**, fetched == distinct. Floor: `consulting-and-entrepreneurship`, 4
  sections.

### Films: a links section, not tiles

The board draws "The IDS film" and "Film on Outreach" as Thumb tiles. The CMS has them as LINK
blocks to YouTube, with no thumbnail, in a section of their own beside two PDFs: "List of IDS
Clients, NID, Ahmedabad" and "Completed Projects".

A cards item can only be a Page, and a film tile with no thumbnail is an empty box. So "IDS
Resources" is a `links` section (§76's pattern, `linkBlocks` on a links section), with its CMS
title, its own separator, and its rows in CMS order:
- the films as external links (↗, new tab);
- the PDFs as document links (file glyph, new tab, each HEAD-checked).

LinksSection's default `flow` layout gives one link per content column: at 1440, three on the
title row and the fourth below. FIXTURE carries the two films (copies of the CMS's URLs) and not
the PDFs: a CMS file is never a hard-coded URL in a fixture (§76). TODO(designer): tiles on the
board, links on the page. Backend ask: a video card with a thumbnail.

**Completed Projects** is not rendered. The CMS has no project list, only the PDF, and the board's
two tiles were research centres, which is filler. "All projects" points at `/consulting/projects`,
which the sitemap calls "Ongoing Projects" (label and target disagree) and which is unbuilt, so
the gate drops it. Backend asks: a projects list, if they should be tiles; which list "All
projects" means.

### Contacts by section

The document's seven contacts are page-level. Four are labelled "Integrated Design Services",
"Integrated Design Services (Outreach)" or "Integrated Design Services (Direct)"; three are
labelled "Continuing Education Programme".

`PageMergeConfig.contactsTo: "sections"` sends each contact to the section its label names: the
label is the section's title, or the title followed by " (…)". Exact, like `textTitle`, with no
fuzzy matching. A contact no section claims is dropped with a `[cms]` line of its own:
`[cms] /consulting: contact dropped — "Continuing Education Programme" cep@nid.edu: no section on
the page is titled so`. Three such lines today.

The fixture's IDS section carries copies of the four IDS contacts, so FIXTURE and LIVE agree.
`SourceLog.lines` is new: lines getPage prints on their own, one event each. Backend ask:
contacts per section.

In column 4 the FAQ link and the contacts **stack**, links first, then contacts. That is
TextSection's one utility cell (`flex flex-col gap-6`); nothing is displaced. At 1440 they sit on
the title row; at 1024 in column 2 under the body (§73's utility rule); below that, after the
body.

### Phone numbers that are not one number

`contactCta` now returns null, and so plain text with its label, for a value with a trunk 0 after
the country code: `/^\+\d{1,3}\s*0/`, as in "+91 079 26623 996". Before this change that value
became `tel:+9107926623996`, a number that does not exist. The value is never rewritten. "+91 079
26629 764/765/766/768/771" was already plain text: the "/" fails the phone pattern, and five
numbers cannot be one link. Of the board's values, the CMS has "(Direct)" in the label, not the
value, and one combined row where the board draws "764" and "764 / 66 / 68 / 71". CMS first.
TODO(review). Backend ask: one dialable number per value, no trunk 0 after +91. R shows no other
contact on the site changed (no existing value has the shape).

### Hero

The CMS's hero 1 renders: a collage of client logos (NOTA, CIPET, IIT Tirupati, NIT Sikkim), not
a photograph. Its alt text, "Consulting & Entrepreneurship, National Institute of Design", names
the page, not the image. At 390 the template's 4:3 crop cuts the NOTA logo at the left edge.
TODO(review): content and crop. Backend ask: alt text that describes it. It is the editor's
choice, so it is not refused. The board's hero, the /research photo, is never used here (§79's
rule).

### The gate, hrefs, back link

- `/consulting` joins `BUILT_ROUTES` and `KEEP_UNBUILT`.
- `UNLISTED_PAGES` names it, so a back link can.
- `PATH_BY_CMS_SLUG` maps `consulting-and-entrepreneurship`.
- **No href changed anywhere:** nothing linked `/consulting`. The FIXTURE menu title is not a
  link, and the CMS's navigation has no Consulting entry.
- Mocked with `/consulting/projects` built: its rail row links and nothing else changes. There is
  no "All projects" to appear.

### Board drift (TODO(designer))

- The rail: six rows vs five; "Programme".
- No separator before the first section on the board; the template draws one before every
  section.
- Film tiles vs a links section.
- The Completed Projects section.
- ↗ on the board's email rows; the ContactList style draws none (§78).
- The hero is the /research photo on the board.
- At 3 columns, column 4's links and contacts sit under the body (utility rule, §73).

### R, A, C, E, Playwright

**R:**
- FIXTURE: every existing page identical (82 of 82 files); `/en/consulting` is new and builds as
  `●`.
- LIVE: every existing page identical (172 of 172, §77's rule). Build 138s with 14 rate-limit
  retries, against HEAD's 140s with 11; floors 48/0.

**A** (FIXTURE):
- title;
- 5 unlinked rail rows;
- the hero (the CMS's copy);
- the standfirst;
- IDS: 8-line clamp, "See more", the four contacts in column 4 (both "+91 079" values as plain
  text);
- IDS Resources: two films;
- separators by the template rule (3).

**C** (LIVE):
- the same, plus the FAQ above the contacts and the two PDFs as document rows;
- `[cms]` lines: three dropped contacts; unused CEP and NDBI.

**E** (copies, deleted after):

| Mock | Result |
|---|---|
| No films | the PDFs remain |
| No Completed Projects PDF | one row fewer |
| No resources | the section and its separator go (3 → 2) |
| No contacts | column 4 is the FAQ alone |
| No contacts and no links | no column-4 cell |
| No hero | the page closes up |
| A project list of 3 | not applicable: there is no project model; a STRUCTURED list would be an unused section until a rule names it |

**Playwright,** FIXTURE and LIVE, at 1440 / 1024 / 768 / 390:
- the title and "Integrated Design Services" take 2 lines at 1440 and 1024;
- the rail sits beside the hero at 1024 and up;
- "See more" opens, and without JavaScript no button shows and the text is whole;
- no overflow, including the long contact and PDF rows at 390;
- tab order: "See more", FAQ, the two emails, the films, the PDFs; rail rows are not focusable.

## 81. People: the sixth primary page, sub-page links below the standfirst

`/people` is sitemap.json's sixth `"template": "primary"` page, from one 1440 board ("08 People —
Landing"). It has no sections: the title, the hero, the standfirst and the eight sub-page links.
The board puts the links **three across under the standfirst** (columns 2–4), with column 1 empty
beside the hero, not in the column-1 rail. It renders `PrimaryTemplate` through a thin route with
one new prop.

### `subPages`

`PrimaryTemplate subPages?: "beside-hero" | "below-intro"`, default `"beside-hero"`.

**Below-intro:**
- the rail is not drawn;
- the hero takes column 2 onward (`start="2-hero"`), so column 1 stays empty;
- the links follow the standfirst in a `GridItem span="hero" start="2-hero"`, through
  `LinkStack twoUp="three-up"`:

| Columns | Links |
|---|---|
| 4 | three across, columns 2–4 |
| 3 | two across, columns 2–3 |
| 2 | two across |
| 1 | one column |

The inner gutters are the page's, so the rows sit on real columns.

**Beside-hero (default):** the template renders exactly the element tree it always did. The link
cell rides in the contacts slot, and in the default mode that slot holds its original value, not an
extra child (an empty child would still reach every primary page's payload, §76). R proves it.

**A grid trap, found at 1440.** `span="hero"` with `start={2}` put the hero in column 1 at 4
columns. The span's `desktop:col-span-3` is the `grid-column` shorthand; emitted after
`laptop:col-start-2`, it resets the start to auto. `GridItem` gains `start="2-hero"`
(`laptop:col-start-2 desktop:col-start-2`). Changing plain `2` would have changed class strings on
every page; no existing page combined the two.

**Rows** are the existing ones, no new style: a built child is `Cta variant="primary"` (Heading/5,
`text/secondary`, rule, ↗), an unbuilt one LinkStack's unlinked row (Heading/5, `text/primary`,
transparent rule, the same 40px pitch).

### The data

The `people` document (static, Generic Page) sends:
- a title, SEO, heroText;
- one hero (`people-hero.jpg`, NID's entrance wall), alt text "People, National Institute of
  Design" (TODO(review): it names the page);
- no contacts;
- sections:

| Section (orderIndex) | Content |
|---|---|
| About (1) | one sentence, also the SEO description |
| Overview (1, tied with About) | the richer sentence |
| Explore (2) | five LINK blocks referencing child documents |
| Pride of NID (STRUCTURED `person`) | one person |

**The standfirst is "About", claimed by title.** `PageMergeConfig.introTitle: "About"`: the
standfirst's section is found by exact title, not as "the first section no rule claims". About
and Overview tie at orderIndex 1, so "first" would be whichever the API sent first, and the
standfirst would flip silently if that order changed. A missing section is logged:
`intro(no api section titled "About")`. Overview, Explore and Pride of NID have no slot on the
board: not rendered (opt-in, §78), logged unused. Backend ask: break the tie.

- **The links** are the fixture's, sitemap.json's eight children by their titles, in its order:
  Faculty · Governing Council · NID Senate · Staff · Notable Alumni · Visitor / President of India
  · Faculty Stalwarts · Pride of NID. All unbuilt, so unlinked rows (`KEEP_UNBUILT`).
  TODO(designer): the board draws seven (no Notable Alumni) and says "Visitor • President of India"
  and "Senate". TODO(review), content owner: the menu has "Founding Faculty"
  (`/people/founding-faculty`), sitemap.json "Faculty Stalwarts" (`/people/faculty-stalwarts`); the
  menu is not edited.
- **The hero** is the CMS's, not the board's composite of faculty portraits (with its unfinished
  dark gap). No Figma call was needed.
- **The board's Lorem ipsum standfirst** is never rendered.
- **Separator.** The template draws one before the footer; the board draws none anywhere.

**One more document per LIVE build: 237 → 238 distinct**, fetched == distinct. Floor: `people`,
4 sections.

### History's "All Faculty Stalwarts"

It targeted `PAGE_ID.people`, the landing, and the gate dropped it while `/people` was unbuilt.
Built, it would have sent a "Faculty Stalwarts" CTA to a page where Faculty Stalwarts is only an
unlinked row. It now targets `PAGE_ID.peopleFacultyStalwarts` (`/people/faculty-stalwarts`,
sitemap.json's path), which is unbuilt, so it stays withheld. History is byte-identical before and
after, FIXTURE and LIVE.

### Hrefs

- No content link changed: nothing else linked `/people`.
- The LIVE menu's "People" title already linked it (the CMS slug `people`; the menu is ungated).
- Home's `/people/alumni` and `/people/pride-of-nid` stay gated.
- `UNLISTED_PAGES` names "/people", so the back link can.

### Person records (for the directory prompt)

- **Content type `person`: 95 records,** seed data among them (`sample-notable-alumnus`, heroText
  "Pride of NID — Class of 2010…").
- **The list endpoint is thin.** `/public/content-items?contentType=person` (limit ≤ 50, so two
  pages) returns only `id, slug, title, heroText, thumbnail, contentType, publishedAt`. No
  `detail`.
- **`detail` exists only per record** (`/public/content/<slug>`): `designation`, `department`,
  `bio` (paragraphs), `email`, `phone`, `batchYear`, `currentRole`.
  - The sampled faculty record had `department: null`.
  - There is **no campus field and no design-faculty field**, so the four Faculty views (by
    discipline, A–Z, by campus, by design faculty, sitemap.json's `groupBy`) have nothing to group
    by except the name.
- **Shape.** The thumbnail is the portrait (alt text = the name); `hero` is empty; sections hold
  e.g. "Responsibilities"; contacts are empty.
- **The curated lists:**

| Document | List |
|---|---|
| `faculty` | 65 persons (STRUCTURED "Faculty") |
| `staff` | 12 |
| `nid-senate` | 13 persons, plus 19 paragraphs naming the full membership |
| `governing-council` | prose only: 11 paragraphs, no person records |
| `alumni` | a registration notice (with a Google Form link), plus "Notable Alumni" (1) and "Pride of NID" (1) |
| `people` | "Pride of NID" (1) |

- **Missing:** Visitor / President of India, Faculty Stalwarts / Founding Faculty, Pride of NID
  and Notable Alumni have no documents of their own. The CMS navigation's People entry has no
  children.
- **Cost:** grouping by `detail` would need one request per record (65–95) on a build already over
  its time bar.
- **Backend asks:**
  - `detail` (and campus, faculty) in list responses, or a server-side `groupBy`;
  - Governing Council as person records;
  - documents for the missing children;
  - remove the seed records.

### R, A, C, E, Playwright

**R:**
- FIXTURE: every existing page identical (84 of 84 files), History included; `/en/people` is new
  and builds as `●`.
- LIVE: every existing page identical (174 of 174, §77's rule), History included. Build 167s
  (and 170s in an earlier run) against HEAD's 146s, with 13–20 rate-limit retries; one HEAD run
  failed on a CMS timeout (`/public/content-items?contentType=news`) and passed on retry. Floors
  49/0.

**A** (FIXTURE): the title; column 1 empty beside the hero; the hero 1038 wide at columns 2–4 at
1440; the standfirst ("About"); 8 unlinked rows, three across at 1440 on the page's columns 2–4 (x 378 / 732 / 1086) and two
at 1024 and 768; the footer.

**C** (LIVE): the same, with the CMS hero. `[cms]` line: `intro` from "About"; the orderIndex tie
logged; Overview, Explore and Pride of NID unused.

**E** (copies, deleted after):

| Mock | Result |
|---|---|
| No hero | the standfirst and rows close up under the title, column 1 still empty |
| No standfirst | the rows rise under the hero |
| `/people/faculty` built | that row links (↗) and becomes the only tab stop in the page |
| A ninth child | nine rows, wrapping cleanly |

Each mock changes `/people` only.

**Playwright** (FIXTURE and LIVE, 1440 / 1024 / 768 / 390):
- columns 3 / 2 / 2 / 1;
- rows 40px, none overflowing ("Visitor / President of India" fits at every width);
- no horizontal overflow;
- no row focusable while unbuilt.

## 82. The faculty directory: four views from the discipline records

`/people/faculty` is the faculty directory, from four 1440 boards: by Discipline (the default), A–Z,
by Campus and by Design Faculty. One Person collection is grouped four ways (sitemap.json's note).
Each view is a `rail` section with `groupBy` (`department`, `letter`, `campus`, `faculty`). Its
groups are built once, at build, in `getFaculty.ts` and delivered in `PageResponse.groupedItems`
(§66, §70). The page shell is `SecondaryTemplate` with no hero and no standfirst. The member
template (`/people/faculty/[slug]`) is not built: its board is filler, so cards are unlinked.

### The data: groupings that already exist

The person records cannot group anything (§81): the list endpoint sends no `detail`, and the
records have no campus or design-faculty field. The **discipline records** can. Each names its
campus, its design faculty (`detail.faculty`) and its faculty members. So:

- **The people** are the `faculty` document's curated list: 65, no seed records. Each item gives
  the name, the role line (heroText, the card's overline as on the discipline pages, §72; the
  record's own `designation` is just "Faculty") and the portrait (alt text = the name;
  TODO(review), §81).
- **The groupings** come from the 28 programme discipline records (`-bdes`, `-mdes`), the
  Foundation Programme among them. A discipline is its `shortName` at its campus: its B.Des and
  M.Des records list the same people and merge. The two suffix-less records
  (`digital-game-design`, `film-and-video-communication`) duplicate suffixed ones and add nobody,
  so they are skipped and logged, never fetched. The first contradicts its `-mdes` record's design
  faculty (Interdisciplinary vs IT Integrated); the `-mdes` record's stands. Backend ask.
- **Requests:** the discipline list and the 27 non-Foundation records are the programme pages' own
  requests (§71 cache). New: the `faculty` document and the Foundation record. **238 → 240
  distinct**; build 153s, HEAD 153s.

**Nothing is hand-made.** There is no person → campus or discipline → faculty table; every group
is a field of a CMS record. The FIXTURE is a copy of three real discipline records (Animation Film
Design / Ahmedabad, Interaction Design / Bengaluru, Photography Design / Gandhinagar) and the ten
people they and the faculty list name, including Shilpa Das. Its portraits are copies, resized to
288px.

| View | Groups (LIVE) | Cards | Board |
|---|---|---|---|
| Discipline | 21 + "Other faculty" | 68 | 25 / 77 |
| A–Z | 16 letters | 65 | 18 / 77 |
| Campus | 3 + "Other faculty" (Ahmedabad 36, Gandhinagar 17, Bengaluru 11) | 65 | 3 / 77 |
| Design Faculty | 6 + "Other faculty" (Communication 16, Industrial 18, Textile/Apparel/Lifestyle & Accessory 13, Interdisciplinary 5, IT Integrated 9, Foundation Programme 6) | 68 | 7 / 80 |

- **In two groups:** Andrea Noronha, Gayatri Menon and Kaushik Chakraborty appear twice in the
  Discipline and Design Faculty views. The data puts them in Foundation and in their own
  discipline. The board's Design Faculty view likewise has three more cards than its others.
- **"Other faculty"** (a UI string): Shilpa Das, in no discipline, ends the three grouped views.
  She is logged by name; A–Z needs no such group. TODO(review).
- **Not shown, logged:** five discipline members who are not in the faculty list
  (`dr-bibhudutta-baral`, `drishti-desai`, `sneha-mundari`, `tulip-sinha`, `xavier-d-silva`).
  The seed `jane-doe` is only in a skipped record. TODO(review).
- **Order:** the CMS has none. Groups and people are alphabetical; the sort key ignores a leading
  "Dr"/"Dr." and the name is displayed as sent. Campuses follow the site's order. Backend ask:
  order fields.
- **TODO(designer):** 25 vs 21 discipline groups, 77/80 vs 65 people. The data decides the page.

Floors: `faculty` 1 section and 65 listed items; at least 60 people placed by the disciplines
(`facultyGrouped`).

### Routes

A query string selects a view only at request time (`searchParams` makes a page dynamic, this
Next's `page.md`), so sitemap.json's `?by=` cannot be static. The views are paths:

- `/people/faculty`: by Discipline;
- `/people/faculty/by/[view]`: `name`, `campus`, `faculty`, `dynamicParams = false`.

`faculty-views.ts` holds the list; `links.ts` registers it at module load, as the research centres
(§79). A view withheld from the list is gone from the routes, the switcher and the band (mocked).

`/people/faculty/[slug]` stays free for the member template. **Proved in scratch:** a mock
`[slug]` route beside `by/[view]` built both. `/by/name` was served by the directory and
`/ajay-kumar-tiwari` by the mock, while `/by`, `/by/nope` and an unknown slug were 404. The
mock is deleted. Deviation from sitemap.json, recorded.

### The page

- **Group cells.** RailSection gains its grouped branch; every existing rail is
  `groupBy: "none"`, untouched. Each group is its cell in column 1, the name in Heading/2
  `text/tertiary`, and on the Discipline view the campus under it in Label (`text-label`). That
  campus line is `text/tertiary`, not the board's `text/quaternary`, which is below AA by design
  (§73's notice dates). TODO(designer).
- **Cards** sit beside the cell, three across in columns 2–4: every group opens a row, and a short
  group leaves its last cells empty. Below three columns the cell is a full row above its cards,
  which keep the rail's two-up, at 390 too (NID-CONTEXT §5.3: portraits stay two).
- **Card style.** PersonCard with the role-line overline (`wrapOverline`), unlinked, no hover
  arrow, the portrait in its existing `mix-blend-luminosity` (the board's own treatment). The
  first three portraits are eager, the rest lazy.
- **The view switcher** (`ViewSwitcher`) is a `<details>`:
  - The summary is a Call-to-actions row naming the current view, read as "View faculty by:
    Discipline" (Chrome exposes it as a disclosure with `expanded`).
  - Inside are the four views as plain links, the current one `aria-current="page"`, in a panel
    over the content, so opening it moves nothing.
  - With JavaScript off it opens and navigates natively. JavaScript adds Escape (closes, focus
    back to the summary) and outside-click close. No animation; the caret does not rotate
    (no transforms).
- **Back link and switcher are stacked** in the page-utility cell (`SecondaryTemplate utility`,
  default none, so every existing page renders as before): BackNav ("People") first, then the
  switcher. They stack cleanly at every width (column 4 at 1440, column 3 at 1024, below the title
  under that).
  - **The back link's row is reserved.** BackNav renders nothing until it knows its target (§45).
    Unreserved, the server HTML had the switcher at the top of the cell, and the back link
    appearing above it after hydration moved it down 65px at 1440 (132 → 197).
  - The reserved row is a wrapper, present only with `utility`, with the Cta row's own height:
    `max(var(--text-h5--line-height), the 24px glyph box) + pt-2 + pb-1.5 + the 2px rule`, from
    tokens, no fixed height.
  - A first version still moved 1px. BackNav's block cell put the Cta's inline-flex row in a line
    box 41px tall, against the row's 40. `*:flex` on the wrapper makes that cell a flex box, and the
    row is exactly 40.
  - **Measured** (Playwright, all four views at 1440 / 1024 / 768 / 390): the switcher's top with
    JavaScript off (the server HTML as painted) and after hydration is the same at every width
    (196 / 196 / 362 / 230); worst movement 0px. Layout-shift entries touching the utility cell sum
    to 0 everywhere.
  - Elsewhere on the page small shifts remain on some runs (page CLS 0.0004–0.0152); they are not
    in the utility cell and were not traced.
  - **With JavaScript off** the reserved row is empty space above the switcher. At 1440 it reads as
    part of the title row; at 390 it is a 40px gap between the title and the switcher, acceptable.
  - TODO(designer): the board draws no back link.
- **"Browse faculty by"** is the sibling band, with a new `siblingTitle` key: the other three
  views, then "All people" → `/people`.
- **Labels:** Discipline · A–Z · Campus · Design Faculty, in both places. TODO(designer): the
  board's menu says "A to Z" and "Campuses".
- **A separator** precedes the groups (the template's rule); the board draws none there.

### R, A, C, E, Playwright

**R** (FIXTURE and LIVE): every existing page's HTML is identical except `/people`, whose
"Faculty" row now links (`/en/people/faculty`; visible text identical). Every payload differs only
by the added message keys (`Page.browseFacultyBy`, the `Faculty` namespace), the §70 allowance;
checked row by row.

**A** (FIXTURE): each view has the title, the switcher naming it, its group cells (discipline +
campus on the default), cards three across and the band.

**C** (LIVE): the table above. `[cms]` lines: one per view (groups and cards), and one for the
directory (the skipped records, the five not shown, "Other faculty" by name).

**E** (copies, deleted after):

| Mock | Result |
|---|---|
| A group of 1 | one card at column 2, columns 3–4 empty (LIVE has a real one: Information Design) |
| No photo | PersonCard's empty circle |
| No designation | no overline and no rule |
| A 3-line group title at 1024 | "Textile, Apparel, Lifestyle & Accessory Design", no overflow |
| A view withheld | gone from the routes, the switcher and the band |
| JavaScript off | the switcher opens and reaches every view |

**Playwright** (1440 / 1024 / 768 / 390):
- cards per row 3 / 2 / 2 / 2;
- group cells beside the cards from 1024 and above them below;
- no overflow, the long role lines wrapping;
- the switcher by keyboard: Tab to it, Enter opens, Tab through the views, Escape closes with
  focus back;
- nothing in the groups is focusable.

LIVE's default view has 68 portraits, 3 eager and the rest lazy. `sizes` is "144px" through
TileImage; the local build's `NEXT_IMAGE_UNOPTIMIZED` drops srcset, and Vercel's does not.

## 83. Faculty member pages: one route, the person record, and every person card linking

`/people/faculty/[slug]` renders every faculty member, from one 1440 board ("08 People / Faculty /
Member — template"), on `SecondaryTemplate` through `getFacultyMember` (`getFaculty.ts`, beside the
directory and sharing its grouping). One page per person on the `faculty` document's list: 65
LIVE, the directory fixture's 10 in FIXTURE (§82). `dynamicParams = false`, so anyone else, a
seed included, is a 404. The static `by` segment and `[slug]` coexist (§82's proof).

### Requests: four

The 27 discipline pages already read every listed member's own record (§72, for the role line).
That covers 61 of the 65, and the §71 cache makes a second read free. New: the three
Foundation-only members (Ritesh Kumar, Vibhu Mittal, Vijaya Barge; Foundation has no discipline
page) and Shilpa Das (in no discipline).

**240 → 244 distinct**, fetched == distinct; build 151s against HEAD's 153s. Floors 52 → 54:
member pages ≥ 60 and with a bio ≥ 60 (live 65 and 65). Rate-limit retries rose, 26 against
HEAD's 15: the person records are now read earlier in the build. LIVE builds of both trees failed
on CMS timeouts four times this round and passed on retry.

### The person record

All 65 checked:

| Field | Coverage | Notes |
|---|---|---|
| `bio` | **65** | 321–3,089 characters, 1–9 paragraphs; one with `<em>` |
| `email` | **65** | |
| `phone` | 1 | Ashok Mondal; the institute's main line |
| `designation` | 65 | "Faculty" ×64, "Director" ×1 |
| `department` | 58 | below |
| `batchYear`, `currentRole` | none | |
| `hero` | 1 | Ashok Mondal's `director-placeholder-hero.jpg`, no alt text, so refused |
| thumbnail | 65 | square, mostly 288px |
| section "Responsibilities" | 65 | below |
| section "Profile (Hindi)" | 2 | waits for a `hi` locale |

Nothing in the CMS matches the board's Experience, Practice or Projects. That copy is filler
("Mythical Herbology", "Institute of Dreamcraft") and is never rendered nor copied.

**`department` disagrees with the discipline records for 32 of 65:**
- 15 in naming only ("…Lifestyle Accessory Design" / "…Lifestyle & Accessory Design",
  "Interdisciplinary Design Studies" / "Interdisciplinary Design", "Design Foundation Studies" /
  "Foundation Programme");
- 7 have none; Ashok Mondal's is "Director's Office"; Shilpa Das has no discipline;
- 8 genuinely conflict: Chakradhar Saswade, Gargi Raychaudhuri, Jonak Das, Mohammed Naim Shaikh,
  Shekhar Bhattacharjee, Sucharita Beniwal, Swagata Naidu, Vishnupriya Narayanan.

So the page never reads it. TODO(review); backend ask: one vocabulary.

### The page

- **Title:** the name. Metadata: the name, description the role line.
- **Back link:** BackNav with fallback `/people/faculty`, which the route trail names "Faculty"
  (the menu's name). It reads "← Faculty" from the directory, from a discipline page (the trail
  cannot name a discipline route) and on a direct visit. TODO(designer): the board says "All
  Faculty"; no label override.
- **Key info,** the board's order (Faculty · Designation · Contact · Campus):
  - Faculty and Campus come from the directory's own grouping (`Grouped.memberships`, the same
    merged disciplines the views group by), so a member page and the directory cannot disagree.
  - The three in two faculties show both, joined, alphabetically ("Communication Design,
    Foundation Programme").
  - Designation is the role line (heroText).
  - Contact is the email alone, a mailto row without its label (ContactList's convention for a
    link value, TODO(designer)). No phone.
  - Shilpa Das: no Faculty or Campus row, logged.
- **No stand-in boxes.** (A person's own hero shows since 16 Dec 2026, §199.) No record had a usable landscape photo; 65 boxes that may
  never fill would read as missing.
- **The portrait** sits at the top of column 1, above the key info. `SecondaryTemplate portrait`,
  default off, uses PersonCard's own `Portrait` (extracted, identical output): 144px, the board's
  `mix-blend-luminosity`, eager. No name beside it; the title has it. Never upscaled. Without a
  photo the key info rises into its place. TODO(designer): the board draws a landscape hero and
  no portrait.
- **Bio:** a text section, the record's paragraphs through `richParagraphs` (`<em>` kept),
  clamped at eight lines with "See more" (no JS: whole, no button).
- **Responsibilities** (below) follows the Bio. No other section; no sibling band.

### Responsibilities

The record's "Responsibilities" section is one post per TEXT block, rendered after the Bio as a
text section titled "Responsibilities", with the Bio's renderer, one paragraph per post and no
clamp: the longest is five posts, 200 characters (Chakradhar Saswade); 24 are one line. It has no
markup.

Only the line that **exactly** equals the role line (after trimming) is dropped: that is the
Designation row already. Nothing near it is dropped; the CMS's capitalised "FACULTY DESIGN
FOUNDATION STUDIES" stays. Nothing left means no section (`hasContent`).

**46 of 65** have one, the other 19 only repeat their role line. Step 0 had read five records
and said the section only repeated the role line; it often names real posts ("Head, Ph.D.
Programme", "Activity Vice-Chairperson, PEP", "Head, Faculty of Industrial Design").

FIXTURE copies each record's lines as sent; 7 of its 10 people have the section. R: FIXTURE 7 and
LIVE 46 member pages changed, every other page's HTML identical and its payload different only by
the added `KeyInfo.responsibilities` key. TODO(designer): the board has no Responsibilities
section.

### Every person card links

PersonCard links wherever the member page is built: the name is the link, stretched over the
card. The linked-tile arrow is MediaCardTile's: a slot that opens by height on hover or focus (0 →
28px), instant under reduced motion. Colour-only hover. A card's email stays its own target above
the stretched link. An unlinked card is the element it always was.

**Registration.** The built list comes from the CMS, so it registers like the article feed (§59).
`facultyIndex()` is memoised and awaited by `getPage`, `getDiscipline` and `getFaculty`, the data
functions of every page that draws person cards, before any of them gates. No race: R shows all
three kinds linking in both modes.

**Links that started resolving** (LIVE; visible text identical on every page, only
`/people/faculty/<slug>` hrefs added):
- the four directory views (65–68 links each);
- all 27 discipline pages' Faculty rails (1–8 each);
- Director's Message (Ashok Mondal's portrait).

FIXTURE: the directory and the Animation Film Design page.

The six discipline-only members and History's Faculty Stalwarts (none in the faculty list) stay
unlinked. Every payload otherwise differs only by the added `KeyInfo` keys (`designation`,
`contact`, `bio`, `responsibilities`).

### A, C, E, Playwright

**A** (FIXTURE): Amarnath Praful, Shilpa Das and Mamata Rao each have the title, the back link,
the portrait, their key-info rows (Shilpa's two), no hero, the Bio clamped, and no filler
sections.

**C** (LIVE): 65 built, 65 with bio, 46 with Responsibilities, 65 with email, 0 with a hero, 65
with a portrait. `[cms]` lines name every omission: Hindi profiles (2), Shilpa Das's rows.

**E** (copies, deleted after):

| Mock | Result |
|---|---|
| No bio | no Bio section; the key info stays |
| No email | no Contact row |
| No photo | no portrait; the key info rises |
| Two faculties | "Communication Design, Foundation Programme" |
| A five-line name at 1440 and 390 | wraps, no overflow |

**Playwright** (FIXTURE; 1440 / 1024 / 768 / 390):
- the portrait (144) above the key info in column 1 at every width, the Bio below;
- "See more" wherever the bio overflows (Amarnath Praful's fits at 768);
- without JavaScript, whole text and no button;
- no overflow;
- by keyboard: directory card → Enter → member page → the back link → the directory.

## 84. Production was not behind; a CMS hang no longer fails a build

A gap report (4 Oct) said the live deploy 404'd on the faculty directory and member pages
although `origin/main` was at `049cda7`. It did not.

### What production served (4 Oct, about 13:00 IST)

https://x-website-blue.vercel.app answered 200 for `/en/people`, `/en/people/faculty`, the three
`by/` views, three member pages from the CMS `faculty` list (`aarti-srivastava`, `mamata-n-rao`,
`yaatra-khan`), and the controls `/en/consulting` and `/en/research/railway`. The directory carried
65 member links and no FIXTURE banner; `yaatra-khan` is not in the fixture, so the build was LIVE.
Two 404s, both intended:
- `/people/faculty/by/discipline`: Discipline is the default view, at `/people/faculty` (§82).
- `/people/faculty/praveen-nahar`: no such slug among the 65 (§83).

### Vercel

Project `x-website`, Hobby plan, Git-linked to `main`, which deploys straight to production with
no promotion step. Build machine 2 cores / 8 GB: **one static-generation worker**, so 4 CMS
requests in flight. Build limit 45 minutes; builds take about 3m10s. The default build command,
`npm run build`, runs the §71 wrapper (the summary box is in every log), so that concern is closed.

| Commit | Deployed (IST) | Result |
|---|---|---|
| `234d66f` | 3 Oct 19:48 | Ready, production; 238 fetched = distinct, floors 49/0 |
| `47d934b` | 4 Oct 11:05 | Ready, production; 240/240, floors 52/0 |
| `049cda7` | 4 Oct 12:06, Ready about 12:09 | Ready, **production**; 244/244, 8 429s, floors 54/0 |

The only failed deploy in the project's history is `6d25527` (24 Sep), a `tsc` error. A probe
made before 11:08 (directory) or 12:09 (member pages) saw a 404 that was true then. The report's
probe time could not be checked.

The "2-minute bar" in §72 and §78 was a local yardstick, never a platform limit.

### The real risk: one hang ended a LIVE build

No Vercel build has failed on the CMS, but locally they often did (four in §83). Two LIVE builds
of `049cda7`, every CMS request timed by a preload:

1. **Failed, 156s.** 255 requests, 221 answered 200 with p99 1.9s and none slower than 2.0s. At
   +134s five requests, all 429 retries sent together after the 60s Retry-After with nothing else
   in flight, were held for exactly 10s. Each answered in under 0.7s when asked again by hand.
2. **Failed, 20s** (started straight after the first): 24 requests in flight, answers 5–9s,
   `ceramic-glass-design-bdes` held 10s.

The CMS largely serialises requests: alone 0.6s, 12 in parallel up to 4.1s. A local build runs
7 workers × 4 slots, so up to 28 in flight; Vercel runs 4. Of the 144s CMS phase in build 1, a
request was in flight for 25s; **120s was waiting out Retry-After**. The rate limit (100 a
minute, about 255 requests a build) sets a LIVE build's length, not rendering (about 18s).

The code failed a LIVE build on the first timeout. That is one hang away from a failed deploy,
and a failed deploy leaves production on the build before it: "the deploy is older than main".

### The fix (`client.ts`)

`retrying429` became `retrying`. Documents and media HEADs both go through it, inside their slot.
- A timeout (`AbortError`, `ETIMEDOUT`), a reset (`ECONNRESET`, `EPIPE`) or a 502/503/504 gets
  **3 attempts**, backing off 2s then 4s × a jitter of 0.5–1.5, so requests that failed together
  do not return together. The slot is held throughout, as for a 429.
- 429s keep their own 5 attempts; the two budgets are counted apart.
- Only a success is cached (§71, unchanged), so a retried success is fetched once.
- The last failure throws `TransientFailure` ("no response in 10s, 3 attempts"), and a LIVE build
  ends on it, as on any document that does not arrive (§65). The message now names the floors
  that count that document (`floorsFor`, `cms-floors.ts`), or says none does. *(Superseded by
  §126: no floors, so the message names none. The retries and the failure are unchanged.)*
- Kept: the 10s timeout (`CMS_TIMEOUT_MS`, now shared with media.ts) and 4 slots per worker.
  Successes never came near 10s when the CMS answered; what it catches are hangs, which a
  longer timeout would only delay.
- `next dev` and FIXTURE builds are unchanged: one attempt, no queue.

Worst case for one request: four 60s waits, then three 10s timeouts with up to 9s of backoff
between them, about 280s. That is under both the 360s page timeout and build-cache.ts's 360s lock
takeover.

The build summary gains `TIMEOUTS n retried, n failed`, one line per retry, and `SLOWEST`: five
URLs by their answering attempt's own time, waits excluded.

### Verification

R (FIXTURE): identical to HEAD, 57 HTML and 57 RSC files.

**Five consecutive local LIVE builds** (7 workers, up to 28 requests in flight: harder than
Vercel's 4):

| Build | Result | Wall | Fetched = distinct | 429s retried | Timeouts retried / failed |
|---|---|---|---|---|---|
| 1 | passed | 142s | 244 = 244 | 16 | 0 / 0 |
| 2 | passed | 145s | 244 = 244 | 20 | 0 / 0 |
| 3 | passed | 150s | 244 = 244 | 28 | 0 / 0 |
| 4 | passed | 187s | 244 = 244 | 21 | **11 / 0** |
| 5 | passed | 143s | 244 = 244 | 24 | 0 / 0 |

Floors 54/0 in every build. In build 4 the CMS stalled mid-build: 11 requests were held 10s, and
`ahmedabad-campus` twice running. Every one answered on its next attempt. HEAD would have failed
on the first.

**E** (a preload sent the chosen URL to a local socket that never answers, so the unmodified code
met a real timeout; deleted after):

| Mock | Result |
|---|---|
| `history` hangs twice, then answers | **Passed.** Two 10s timeouts, then a real 429, then 200; one ledger fetch; the summary lists both retries. |
| `faculty` always hangs (four floors) | **Failed at 43s**, backoff 2.2s then 4.1s: `FETCH FAILED — /public/content/faculty: no response in 10s, 3 attempts. Floors this document is counted against, left unchecked: documentSections.faculty ≥ 1, documentItems.faculty ≥ 65, facultyGrouped ≥ 60, facultyMembers ≥ 60.` |
| `amarnath-praful` (a person record, no floor by name) always hangs | **Failed at 64s**: `… 3 attempts. No floor counts this document by name; it fails the build all the same.` |

The rule, unchanged by the retries: any document that never arrives fails a LIVE build, with or
without a named floor (§65). Naming the floors only says what the failure left unchecked.

### Known limitations
- A local build still burns most of its time waiting out 429s (120 of 144s). Pacing requests
  to the rate limit, or one limiter across processes, would shorten it; neither is done.
- The summary's PAGES block prints the article feed's floor beside every `[slug]` route (the
  member pages, the research centres). That predates this change and is cosmetic.

## 85. KMC is nid.edu's, and there is no /events route

> **Decision 1 superseded by §125 (4 Dec 2026).** KMC is built on this site at `/kmc` and
> `/kmc/e-resources`; the redirects to nid.edu, the external menu rows and the external Home tile
> described below are gone. Decision 2 (no `/events` route) stands. Kept as the record of what was
> decided and why.

Two decisions from the design owner's lead, 4 Oct 2026:
1. **KMC is a different project.** This site never builds `/kmc` or a child. Every KMC link opens
   the existing nid.edu page, and `/kmc/*` redirects there.
2. **There is no `/events` route.** `/about/news-events` is the page for news and events, and
   every event article lives under it, at `/about/news-events/[slug]` beside the news. `/events`
   is not redirected: only KMC is.

A first pass the same day kept `/events/[slug]` and redirected `/events` to News & Events; that
misread decision 2 and was reworked before commit (the last subsection, "/events removed"). The
bullets and tables above it describe the KMC, SiteLink and calendar work, which stand.

### Where KMC goes

nid.edu's canonical host is `https://www.nid.edu`. Only `/academics/kmc` and
`/academics/kmc/e-resources` exist there (other guessed paths 404); the landing has real ids
`kmc_database`, `e_resources` and `guidelines`. "Design Classics Collection" and "Services" are
paragraphs with no id, so they open the landing. One table, `src/lib/kmc.ts`, feeds the menu, the
Home tile, the Gandhinagar row and the redirects.

| sitemap path | opens |
|---|---|
| `/kmc`, `/kmc/design-classics`, `/kmc/services`, `/kmc/<anything else>` | https://www.nid.edu/academics/kmc |
| `/kmc/database` | https://www.nid.edu/academics/kmc#kmc_database |
| `/kmc/e-resources` | https://www.nid.edu/academics/kmc/e-resources |
| `/kmc/guidelines` | https://www.nid.edu/academics/kmc#guidelines |

Alpavirama is the festival's own site, https://alpavirama.nid.edu (200, no redirect).

### What changed

- **`SiteLink`** (`spine/SiteLink.tsx`) is Cta's internal-or-external branch, extracted: external →
  `<a target="_blank" rel="noopener noreferrer">`, else the next-intl `Link`. Cta, MainMenu and
  SpineTile render through it; there is no second hand-written `<a>`. It spreads its props rather
  than re-passing them by name, and drops `prefetch` on an external `<a>`: a prop handed to the
  client `Link` as `undefined` is still serialized (§70), so `prefetch={prefetch}` would have
  changed every page's payload.
- **Menu.** `NavLink` gains `external`. KMC keeps its section with four external rows; Events'
  Alpavirama row is external. `routeTitle` skips external rows (the back link never names another
  site). No glyph: `TODO(designer)` in nav-content.ts asks whether a row that leaves the site
  should say so. Titles stay non-links.
- **Home.** The KMC SpineTile's type gains `external`; `gateHome` passes it, so the gate leaves it
  alone, and the heading is a `SiteLink` to the landing. The academic calendar tile's CTA was "All
  events" → `/events` and withheld by the gate. The user asked for `/study/notifications` on
  condition that page lists the same calendar rows; it does not (it lists six PDFs, §76), the rows
  are `/study`'s Academic Notifications section (§73). So it is **"Academic notifications" →
  `/study`** (`Home.cta.academicNotifications`, replacing the now-unused `allEvents`), with
  `TODO(designer)`: the board labels it "All events".
- **Gandhinagar.** The "Knowledge Management Centre" facilities row is a `Link` with `targetType:
  "external"` to the landing (the model already has `url`; content-model.ts is not edited). It was
  an unlinked row under the §58 exemption; it is a linked Cta now. `PAGE_ID.kmc` and its `/kmc`
  path are gone from pages.ts.
- **Event back link.** Only the fallback changed, Home → `/about/news-events` ("News & Events").
  §68's trail is unchanged: a visitor who came from a page the site can name still sees that page.
- **Redirects** (`next.config.ts` `redirects()`, declarative, before the proxy), **KMC only**, all
  **307**: the decision is days old and could move (KMC may get its own domain), and a 308 is
  cached by browsers for good. Each is one hop, straight to nid.edu, not through the proxy's
  `/en/kmc` first. The locale variants match `:locale(en)`, built from `routing.locales`.
- **sitemap.json.** §07 KMC: `"external": true`, the landing's URL, each child's nid.edu URL
  (Guidelines included) and the note "separate project, built and owned outside this site (4 Oct
  2026); /kmc redirects to nid.edu". §09 Events: `"path": null` (a menu group with no route of its
  own), its children's paths under `/about/news-events`, Alpavirama's external URL. Open
  decision 3 (KMC under `/academics`) is removed: seven remain, `design/verify.py` asserts 7, and
  NID-CONTEXT §9.1 lists five disagreements with KMC recorded as closed.
- **The build summary** gains a `MENU` line (getSiteChrome reports the menu's source and what the
  CMS menu lacks), so the production gap is one line in every Vercel log, not one per page.

### The production menu is not fixed by this

- LIVE menu has no KMC / Events / Consulting / Industry section; CMS NavItem has no URL field
- LinkListTile ignores its own external flag; left for later.

The menu is the CMS's whole whenever it sends one (`getSiteChrome.ts`), so the external rows above
show only in FIXTURE builds. Nothing in the CMS menu can carry an external row: a `NavItem` has a
slug and no URL. Merging static sections into the CMS menu was deliberately not done in this pass;
the user is deciding between a backend ask and a front-end fill rule. The summary reads:
`MENU CMS, 7 sections; lacks consulting, kmc, events, industry-connect (CMS NavItem has no URL field)`.

### R

Baselines: `8c1436e`, FIXTURE and LIVE, built in a scratch copy outside the repo
(`NEXT_IMAGE_UNOPTIMIZED` unset in all four builds).

**Normalisation, and one addition to it.** As before: the build id, chunk and media file names,
row ids and references, the dedup of a repeated prop (`localeCookie`: which row carries the object
and which the `$id:props:…` reference moves with streaming order, same byte count), RSC rows as a
multiset (§69), and for LIVE the §73 head rule. **New:** a chunk *list* is one token. `SiteLink` is
imported by client components (MainMenu, and Cta through BackNav), and the bundler re-split the
client code: the layout loads 4 scripts instead of 3, and import rows list 4–5 chunks instead of
3–4, on every page. The inline payload is pushed in byte-sized pieces, so every split after a longer
row moves; the DOM (payload scripts removed) and the joined inline payload are compared separately.
None of this is rendered content.

**The intended edits, reverted in the new build's output, leave every file identical.** The revert
list: the four KMC rows and the Alpavirama row in the menu prop, and the `allEvents` →
`academicNotifications` key in the client messages row (on every page, a one-time exception as in
§73). Then:

| Build | Files | Identical | Differ |
|---|---|---|---|
| FIXTURE | 400 | 388 | 12: Home, Gandhinagar, the one event (each `.html`, `.rsc` and segments) |
| LIVE | 1100 | 1066 | 34: Home, Gandhinagar, the six events |

With the event fallback reverted as well, the six events pass, except two `__PAGE__.segment.rsc`
prefetch files (Shifting Paradigms, the Gandhinagar inauguration) where a schedule row is outlined
as its own row in one build and inlined in the other; their string leaves are identical but for
five more chunk references, and the pages' `.html` and `.rsc` pass. **Every existing Cta renders
byte-identical, HTML and RSC.**

Changed hrefs, by page (DOM unless said):

| Page | Before | After |
|---|---|---|
| Home | KMC tile heading unlinked (`/kmc` withheld) | `https://www.nid.edu/academics/kmc`, new tab, with the tile's visit arrow and hover rule |
| Home | calendar tile: no CTA (`/events` dropped) | "Academic notifications" → `/en/study` |
| Gandhinagar | "Knowledge Management Centre" unlinked row | `https://www.nid.edu/academics/kmc`, new tab |
| every event article | payload: `BackNav fallback "/"` | `fallback "/about/news-events"` (the link is client-rendered) |
| every page, FIXTURE | payload: menu rows `/kmc/design-classics`, `/kmc/database`, `/kmc/services`, `/kmc/e-resources`, `/events/alpavirama` | the nid.edu URLs above, `https://alpavirama.nid.edu`, `external: true` |

Gate: FIXTURE 61 → **58**, LIVE 69 → **66** (Home's KMC tile and calendar CTA, Gandhinagar's
KMC row). LIVE: 244 fetched = distinct, floors 54/0.

**No built page links to `/kmc`, `/kmc/*`, `/events` or `/events/alpavirama`** (HTML and RSC,
site-relative, with or without `/en`):

| | `/kmc…` | `/events` | `/events/alpavirama` |
|---|---|---|---|
| HEAD FIXTURE | 880 hits in 220 files (the menu) | 0 | 220 |
| new FIXTURE | 0 | 0 | 0 |
| HEAD LIVE | 0 | 0 | 0 |
| new LIVE | 0 | 0 | 0 |

### Redirects, `next start` on the LIVE build

| Request | Status | Location |
|---|---|---|
| `/kmc`, `/en/kmc` | 307 | https://www.nid.edu/academics/kmc |
| `/kmc/e-resources`, `/en/kmc/e-resources` | 307 | https://www.nid.edu/academics/kmc/e-resources |
| `/kmc/database`, `/en/kmc/database` | 307 | https://www.nid.edu/academics/kmc#kmc_database |
| `/kmc/guidelines`, `/en/kmc/guidelines` | 307 | https://www.nid.edu/academics/kmc#guidelines |
| `/kmc/design-classics`, `/en/kmc/services`, `/en/kmc/unknown`, `/en/kmc/a/b` | 307 | https://www.nid.edu/academics/kmc |
| `/en/kmc/database?x=1` | 307 | https://www.nid.edu/academics/kmc?x=1#kmc_database |
| `/kmc/` | 308 | the same path without the slash (Next's own), then as above |

The `/events` rows this table first held are gone with the route; see "/events removed".

The fragment survives in the raw `Location` header, so the database and guidelines rows keep it.

### Playwright (28 checks, all pass)

FIXTURE: the four KMC rows carry the table's URLs, `target="_blank"`, `rel="noopener noreferrer"`;
clicking "KMC Database" opens a new tab on `…/kmc#kmc_database` and the site tab stays. Alpavirama
opens https://alpavirama.nid.edu in a new tab. Both builds: Home's KMC tile opens the landing in a
new tab; the calendar CTA reaches `/en/study`, which has the "Academic Notifications" heading. An
event article loaded directly (Drawing Dialogues FIXTURE and LIVE, RSD9 LIVE) shows "News & Events"
→ `/en/about/news-events`; arriving from the archive still names "News & Events Archive".

The Events menu's two internal rows answer 200 on the LIVE build. **On FIXTURE, Shifting
Paradigms 404s**, as at HEAD: the FIXTURE build has only the Drawing Dialogues fixture, and the
LIVE build, which builds both, has no Events section in its menu. (These checks ran on the first
pass, at the `/events/…` URLs; the paths are now `/about/news-events/…`.)

### /events removed: every event under News & Events

`src/app/[locale]/events/` is deleted, and `/events/[slug]` is gone from `BUILT_ROUTES`. News,
events and workshops are one route, `/about/news-events/[slug]`, and one slug namespace:

- **`itemPath(slug)`** (pages.ts) no longer takes the type: every item opens
  `/about/news-events/<slug>`, or the short path sitemap.json names. The two short paths are now
  `/about/news-events/drawing-dialogues` and `/about/news-events/shifting-paradigms`.
  `eventPath`, `PAGE_ID.events` and its `/events` path are gone; event cards, archive rows and
  fixtures hang off `PAGE_ID.newsEvents` (same card kind, "news").
- **The event layout is decided by type, not URL.** getArticle's `Entry` carries `event` (an event
  or workshop record, or an event fixture) instead of a route; `isEventArticle(path)` lets the
  route pick the event props — split title, `standfirst="without-sections"`, the trail back link
  falling back to News & Events, no sibling band — exactly what `/events/[slug]` passed.
- **One namespace, so a collision is reported.** Two records claiming one URL (a news and an event
  with the same slug) used to be impossible; now the first (the listing document's, newest first)
  keeps it and the other is logged under `dropped`, "collides with …". A same-story record
  (§68) is still listed as such. The route's summary line also counts how many pages are events.
- **Redirects.** An event's own CMS-slug URL 308s to its short path, as before, now under
  `/about/news-events`. The 308s §68 added from `/about/news-events/<event>` to `/events/<event>`
  are gone: those URLs are the pages again. **Nothing redirects `/events` or `/events/<slug>`**;
  they 404. The deployed site served `/events/<slug>` until this ships, so a link to one from
  outside will 404 (decided: no redirect).
- **Links.** Home's Drawing Dialogues and Shifting Paradigms tiles, the Events menu rows and
  Industry Connect's Shifting Paradigms row point at the new paths. The Drawing Dialogues fixture
  hero moved from `public/events/` to `public/news/`. `scripts/screenshot.mjs`'s "events" shot
  is `/en/about/news-events/drawing-dialogues`.
- **sitemap.json §09** keeps its section (13 sections, verify.py) with `"path": null`.

**R** (FIXTURE; the baseline is the first pass's tree, built the same way, in a scratch copy
outside the repo, `NEXT_IMAGE_UNOPTIMIZED` unset): 340 `.html` and `.rsc` files on each side,
the event page mapped from `en/events/drawing-dialogues` to `en/about/news-events/drawing-dialogues`.
With the build id, chunk and media names normalised, module-reference rows compared as a set, RSC
rows as a multiset (T rows read by their byte length, not split on newlines), and `/events/<x>`
rewritten to `/about/news-events/<x>` in the baseline: **335 identical; the 5 that differ are the
Drawing Dialogues page**, and only by its route tree (`about › news-events › [slug]`, sibling
`archive`) and its hero's new `/news/` path. Gate unchanged, 58; 55 pages; the article route
builds 3 pages (2 news, 1 event).

**No built page refers to `/events`** (FIXTURE, HTML and RSC, `/events/…`, `/en/events`, the
encoded image path): 0 files; the baseline had 225. `next start`, FIXTURE:

| Request | Status | Location |
|---|---|---|
| `/en/about/news-events/drawing-dialogues` | 200 | h1 "Drawing Dialogues", subtitle the rest, payload `fallback "/about/news-events"` |
| `/en/about/news-events/north-east-artisans` | 200 | |
| `/en/events`, `/en/events/drawing-dialogues` | 404 | |
| `/events`, `/events/drawing-dialogues` | 307 | `/en/events…` (the proxy adds the locale, as for any path), then 404 |
| `/kmc`, `/en/kmc`, `/en/kmc/unknown` | 307 | https://www.nid.edu/academics/kmc |
| `/en/kmc/database` | 307 | https://www.nid.edu/academics/kmc#kmc_database |
| `/en/kmc/e-resources` | 307 | https://www.nid.edu/academics/kmc/e-resources |

**LIVE** (run on the developer's machine; the CMS host is not reachable from the environment the
rest of this pass ran in): passed. 217 documents fetched, 0 failed; fetched 244 = distinct 244;
floors 54/0; gate 66, as on the first pass. The article route builds 15 paths: 12 pages (6 news,
6 events) and 3 redirects, the two long event slugs to their short paths and the North-East
Artisans fixture slug to its CMS article. The six events, each with the event layout (payload
`fallback "/about/news-events"`): Drawing Dialogues, Shifting Paradigms, RSD9 symposium, the
design pedagogy workshop, Convocation Week 41 and the Gandhinagar inauguration. No "collides
with" line. **No built page refers to `/events`** (HTML and RSC): 0 files, and there is no
`en/events` output. The menu line is unchanged: `MENU CMS, 7 sections; lacks consulting, kmc,
events, industry-connect`.

## 86. NID Act, Rules, Ordinances & Statutes: the first Regulatory page, and the list-of-PDFs rule

`/regulatory/nid-act` is sitemap.json §11's first child. It has no board: the designer's brief
(6 Oct 2026) is "a basic template page", so it is `SecondaryTemplate` laid out by its own rules,
through a thin route file. The route follows sitemap.json. The back link and the menu row follow
nid.edu, which files the page under About.

### The page

| Slot | Source |
|---|---|
| Title | CMS `title`, "NID Act, Rules, Ordinances And Statutes" (sitemap.json and the menu say "… & Statutes") |
| Back link | BackNav, `backFallback="/about"`: "About NID" on a direct visit; the trail's page otherwise (§45) |
| Hero | CMS hero[0], the Ahmedabad campus gate. hero[1], a second photograph of the entrance wall /people and /study/notifications already show, is mapped and never renders |
| Standfirst | CMS `heroText` (§76's shape): "About" is three narrative paragraphs with no summary among them |
| About | CMS "About", whole: three TEXT blocks (347, 242, 306 characters), unclamped |
| Documents | CMS "Documents": eight LINK blocks, nid.edu PDFs, in CMS order with CMS labels (`documentLists`, `linkBlocks`, §76) |
| Band | "More in Regulatory": `regulatoryBand(path)` |

No key info and no contacts: the CMS has none, and none are invented. `heroPlaceholder={false}`:
no board, so no boxes (§77 is for pages whose boards draw them); with no hero anywhere the page
closes up. The fixture copies the CMS's words, so FIXTURE and LIVE read the same. Its hero is a
copy of hero[0] in `public/regulatory/nid-act/`, with our own alt text (TODO(review); the CMS's
alt is "National Institute of Design").

nid.edu's page lists the same eight files, labels and order. All eight answered 200
`application/pdf` with no redirect (HEAD, 7 Oct 2026).

**A no-hero CMS still shows a hero.** The adapter falls back per unit (§65), so a document that
sends no hero keeps the fixture's copy; "closes up" needs no hero in either source, or a CMS hero
whose file 404s (PageHero's article rule removes it). Both were mocked. So the copy in
`public/regulatory/nid-act/` outlives a deliberate CMS removal of the hero: if the editor drops or
replaces the hero, delete the copy.

### One rule for a list of PDFs

**Every Regulatory PDF row is an external link: a trailing ↗, a new tab, no leading file glyph.**
NID-CONTEXT §7.1 gives "Document or external" the ArrowUpRight on the right only, and the one
designed list of documents, Academic Notifications (§76), draws exactly that. A LINK block with a
`url` already is `targetType: "external"`, and `withServedFiles` HEADs it because its path ends
`.pdf`, so this needs no code. Annual Reports and RTI take the same rule.

TODO(designer): "a PDF" now has two looks. CMS media-file links (§76, Consulting's PDFs) carry the
file glyph from the Charter board (§52); external PDF URLs do not. Recorded here once.

### The Regulatory family

- **`src/lib/content/regulatory.ts`** imports nothing (research-centres.ts's pattern):
  `REGULATORY_TITLE` and `REGULATORY_CHILDREN`, sitemap.json §11's three, in order, by its titles.
- **The band.** `regulatoryBand(path)` (sibling-bands.ts) is that list minus self.
  `KEEP_UNBUILT_BAND` holds all three paths, so an unbuilt sibling is an unlinked row and becomes
  a link when its route joins `BUILT_ROUTES`, with no other change (mocked with Annual Reports).
- **The heading.** There is no Regulatory page, and SecondaryTemplate names the band after
  `derived.backNav`, which here is About NID. `SecondaryLayout.siblingParent` names it instead:
  "More in Regulatory", through `Page.moreIn`. Absent, the template renders the tree it always did
  (R below).
- **The menu row.** "NID Act, Rules, Ordinances & Statutes" closes About's links, in
  `MENU_SECTIONS` and in sitemap.json §02's `menu` (with a `menuNote`), both by hand.
  TODO(designer): an addition to the architecture (DECISION-MISSING-PAGES-07-OCT, 7 Oct 2026).
  **Nothing checks that the two lists agree**: sitemap.json has no `src/` copy and no generate
  path, so `verify:parity` never sees it, and `verify:design` counts sections, not menu rows.
- **The LIVE menu has no row.** The menu is the CMS's whole whenever it sends one (§85), and its
  About NID has Charter, History and Campuses. `PATH_BY_CMS_SLUG` maps `nid-act`, so a CMS nav
  item with that slug under About NID resolves with no code change. Backend ask.
- **The back link's side effect.** The row gives `/regulatory/nid-act` a route title, so a page
  visited from here reads "← NID Act, Rules, Ordinances & Statutes": two lines (64px) in the
  column-4 utility slot at 1440 and 1024, one line at 768 and 390, no overflow.

### Two links repointed here

Both come from our code in LIVE as well as FIXTURE: the CMS adapts only Home's statement and news
tiles, and the `charter` document sends no contacts, so the fixture's rail stands.

| Page | Before | After |
|---|---|---|
| Home | "Read the Act" → `/about/act`, a route in no sitemap; withheld by the gate (§58) | → `/regulatory/nid-act`; the CTA appears |
| Charter | "NID Act & Statutes" → `/documents/nid-act-and-statutes.pdf`, a file that never existed (404), file glyph | → `/regulatory/nid-act`, a page link with ↗. TODO(designer): the board draws the file glyph |

`DOCUMENT_ID.nidAct` and `DOCUMENT_PATH.nidAct` are deleted with it.

### Floors and requests

*(Superseded by §126 (7 Dec 2026): the floors below, `documentLinkBlocks` included, are removed.)*

- `documentSections["nid-act"]: 2`.
- **A new floor kind, `documentLinkBlocks`.** A list of documents is LINK blocks, not STRUCTURED
  items, so `documentItems` reads 0 for it. `nid-act: 7` (live 8, a margin of one), checked in
  getPage beside `documentItems`, counted as the CMS sends them, before a file that 404s is
  dropped. Annual Reports and RTI take one each; Academic Notifications does not yet.
- **One more document and eight file HEADs per LIVE build** (the 8 PDFs; heroes are not
  HEAD-checked, §75). Expected 244 → 253 distinct.

The adapter's `[cms]` line now says `hero: N accepted, hero[0] renders` for any document that
sends more than one hero, so a second photograph an editor uploads is not mistaken for one that
shows. Log only.

### R, A, E, Playwright

**R** (FIXTURE; baseline `1f22816`, both built in a scratch copy outside the repo; build id,
chunk and media names normalised, RSC rows parsed by the protocol — T rows by byte length — and
compared as a multiset; DOM compared with scripts removed). 340 baseline files. With the menu row
removed from the new build's payload, **332 identical**. The 8 that differ are Home's and
Charter's four files each, and their DOM only by the Act link above; their payloads by the same
link, plus Flight regrouping Charter's once-deduplicated glyph path row. Every page's payload
gains the menu row (FIXTURE only). Gate 58 → 59: Home's CTA no longer withheld (−1), the two
unlinked band rows (+2). `/en/regulatory/nid-act` builds as `●`; built-HTML guard clean.

**LIVE was not run.** On 7 Oct 2026 the CMS republished `home` with two sections ("Position
Statement", "NID Film"; the news section is gone), so `documentSections.home ≥ 4` fails every LIVE
build, HEAD's included. Not this change; the floor is not lowered here. The LIVE R, the request
count and the build time wait on that decision. The document itself was read through the adapter
under `next dev` against the real CMS: `api=title,hero,intro(heroText),seo,publishedAt,
section:act-about,section:act-documents(8 link blocks) · static=contacts(api empty),backNav,
siblingBand · hero: 2 accepted, hero[0] renders · unused api sections: none`.

**A** (FIXTURE): the title (2 lines at 1440, 1024 and 390, 1 at 768) beside "← About NID"; the
hero 1038 × 472 at 1440; the standfirst; About's three paragraphs; eight rows in columns 2–3
(x 378, 684 wide at 1440; 40px each, the Act's 64px at 390), each `target="_blank"` with one
trailing icon; "More in Regulatory" with two unlinked rows, two-up from 768, one-up at 390; the
About menu row, not underlined.

**E** (a mock CMS under `next dev`, and a scratch copy; deleted after):

| Mock | Result |
|---|---|
| Row 4's PDF 404s | 7 rows; `dropped 1 CMS file that 404 (…)` |
| A ninth LINK block | 9 rows, no code change |
| No CMS hero | the fixture's copy shows (`hero(api empty)`, per-unit fallback) |
| A CMS hero whose file 404s; no hero anywhere | the page closes up: the standfirst sits under the title |
| Annual Reports built (a route file and its `BUILT_ROUTES` entry) | its band row links; RTI stays unlinked |
| Six LINK blocks | `FLOOR NOT MET — document nid-act: LINK blocks: expected at least 7, got 6` |

**Playwright** (FIXTURE, 1440 / 1024 / 768 / 390): no horizontal overflow; tab order in the page
is the back link, then the eight rows (the band rows are not focusable); "Study at NID" when
arriving from /study, "About NID" on a direct visit.

## 87. Annual Reports: a Regulatory page with no text section, and a `false` the documents list stopped sending

`/regulatory/annual-reports` is sitemap.json §11's second child, built from §86's pieces and
nothing else: the route file's shape, `regulatoryBand`, `siblingParent`, the list-of-PDFs rule
(↗, new tab, no file glyph). No board.

### The page

| Slot | Source |
|---|---|
| Title | CMS "Annual Reports" |
| Back link | BackNav, fallback About NID; the trail's page otherwise |
| Hero | CMS hero[0], the entrance wall. TODO(review): content — the fourth photograph of that wall on the site (/people, /study/notifications, NID Act's unused hero[1]); a different photograph each time, so no rule refuses it |
| Standfirst | CMS `heroText`, the only prose the document has |
| Reports | CMS "Reports": ten LINK blocks, newest first, English then Hindi, in CMS order with CMS labels |
| Band | "More in Regulatory": NID Act linked, RTI an unlinked row |

There is no text section, so the page runs title, hero, standfirst, separator, Reports,
separator, band, separator, footer: every separator sits before a section, none is left
stranded, and if every file 404s the section and its separator go together (the gate drops an
emptied links section before the template draws its rule).

Labels render as sent, the en dash in "2024–25" included. nid.edu's "64th NID Annual Report
2024-25-English" is not used. The pairing by year is content; the list is not regrouped on the
client (a `groupBy` is the backend's).

**The 2021–22 Hindi row serves the English report.** Its file is byte-identical to the English
row's (the same md5), and embeds only Calibri, where the 2020–21 Hindi edition embeds Kohinoor
Devanagari. nid.edu links the same two files. Rendered as sent (TODO(review)); no per-URL
suppression in code; backend/content ask: upload the Hindi PDF.

**No hreflang.** A row cannot tell assistive tech its file's language: `Link` has no language
field and Cta no `hrefLang`, and sniffing "(Hindi)" out of a CMS label breaks when an editor
rewords it. Backend ask: a language on the LINK block. The labels themselves are English text, so
no `lang` is needed on them.

All ten files answered 200 `application/pdf` with no redirect (HEAD, 7 Oct 2026), 6.8–14.7 MB.

### The `false` in the documents list

LinksSection's `documents` layout drew column 4 as `{section.contacts.length > 0 && …}`, so a list
with no contacts sent a `false` third child in its RSC payload — §76's bug, in the branch §76
added. NID Act (§86) shipped it. It now has two return shapes, as `two-up` has. R: NID Act's
Documents fragment goes from `[div, div, false]` to `[div, div]`, its DOM unchanged by it; Academic
Notifications, which has contacts, is identical.

### Menu, hrefs, floors, requests

- The About menu gains "Annual Reports" after the NID Act row, in `MENU_SECTIONS` and sitemap.json
  §02's `menu` (its `menuNote` now covers both rows). TODO(designer). FIXTURE only (§86): the CMS
  menu needs a nav item for `annual-reports`.
- `PATH_BY_CMS_SLUG` maps `annual-reports`. Hrefs that now resolve: NID Act's band row "Annual
  Reports" (FIXTURE and LIVE), and the menu row (FIXTURE, every page). Nothing else links it.
- Floors: `documentSections["annual-reports"]: 1`, `documentLinkBlocks["annual-reports"]: 9`
  (live 10).
- One more document and ten file HEADs per LIVE build (the 2021–22 pair are two URLs).

Known limitation: the LINK-block floor counts what the CMS sends, before a file that 404s is
dropped, so a LIVE build whose files all 404 ships the page without its list, exit 0 (mocked).

### R, A, E, Playwright

**R** (FIXTURE, baseline `a64bd16`, §86's method): with the menu row removed from the payload,
342 of 346 files identical. The four that differ are NID Act's: its band row becomes a link, and
the `false` above. `/en/regulatory/annual-reports` builds as `●`. Gate 59 → 59: NID Act's band row
links (−1), this page's RTI row (+1).

**A** (FIXTURE): the title (one line at every width); "← About NID" on a direct visit; the hero
1038 × 472 at 1440; the standfirst; ten rows in CMS order in columns 2–3 (x 378, 684 wide at
1440), 40px each, the longest one line at 390; the band two-up from 768, one-up at 390.

**E** (a mock CMS under `next dev`, deleted after):

| Mock | Result |
|---|---|
| One PDF 404s | nine rows; `dropped 1 CMS file that 404 (…)` |
| Every PDF 404s | title, hero, standfirst, band: no Reports, no stray separator; `dropped 10 CMS files` |
| An eleventh report | eleven rows, no code change |

**Playwright** (FIXTURE, 1440 / 1024 / 768 / 390): no horizontal overflow; tab order the back
link, then the ten rows; every row `target="_blank"`, `rel` noopener, one trailing icon.

## 88. Home's news from content-items, and the home floor 4 → 2

> **The floors here are superseded by §126 (7 Dec 2026)**, `homeNews` and `documentSections.home` with
> the rest. The news tile's reading of content-items stands.

**The backend's decision, 7 Oct 2026:** the `home` document carries only its own static content
("Position Statement", "NID Film"); structured content comes from `/public/content-items`. The
document lost its STRUCTURED news section that day, so `documentSections.home ≥ 4` failed every
LIVE build (§86). With the floor alone lowered, LIVE Home built — with the news tile showing the
board's three placeholder rows (all "July 23 2026", unlinked): `getHome` found no news section and
kept the static tile. A floor that can ship that is not lowered without the fix, so they land
together.

### The tile

`newsFromItems` (home-adapters.ts) replaces the section-based adapter, which had nothing left to
read. The backend's recipe:

1. `GET /public/content-items?contentType=news&isFeatured=true`, in the API's order (newest
   first) — one request of its own;
2. topped up to three rows with the newest non-featured news from the news list the archive
   already fetches (`listedItems`, no request of its own).

- A row is offered only when its article page is built, so every row links, through `itemPath`
  and the gate — the archive's rule. One story is one row: same-story records resolve to one path.
- Dates are `publishedAt` in the archive's format ("21 September 2026"); the board's tile set
  "July 23 2026", which the fixture keeps. TODO(review), backend: convocation-2026's 21 Sep is a
  seed timestamp, rendered as sent.
- A thumbnail whose file does not serve is dropped and the row keeps its empty square, as on the
  archive — whose HEAD of the same file the build cache already holds, so it costs no request.
- The overline and "All news" stay the static tile's. No other Home tile changed.
- **Selection is editorial, display order is by date.** The recipe chooses the rows (featured
  first, then the latest); the chosen rows are then shown newest first by `publishedAt`. Shown in
  selection order they read 21 Sep, 13 Aug, 20 Aug, which looks like a sorting bug; now 21 Sep,
  20 Aug, 13 Aug.

**No placeholder row in LIVE.** With the lists answering and fewer than three usable items, the
tile shows what exists ("2 of 3 rows" in the log). If a list does not arrive, the static tile
stays — but in a LIVE build `cmsFetch` has already thrown, so that is `next dev` only (mocked: the
featured list 500ing shows the board's rows, logged `news(featured list unavailable)`). FIXTURE is
the static tile, as before: Home is byte-identical to HEAD.

**With no news at all** the tile is its overline, an empty field and "All news" (mocked). A LIVE
build never ships it: `homeNews ≥ 1` fails first.

### Floors

- `documentSections.home`: 4 → **2**, citing the 7 Oct decision.
- **`homeNews: 1`**: news items the tile can read, the featured list and the news list together, by
  slug. A CMS that stops sending news fails the build (live 6).

### R, requests, time

LIVE, against the §86 + §87 build with the floor at 2: every file identical (§73's head rule and
§77's `localeCookie` rule) except Home's four, which differ inside the news tile only — the
board's three unlinked rows become:

| Row | Source | Date | Links | Thumbnail |
|---|---|---|---|---|
| NID Convocation 2026 Announced | featured | 21 September 2026 | `/about/news-events/convocation-2026` | none (404) |
| Admissions for PhD in Design 2027 | latest | 20 August 2026 | its article | the CMS's |
| Design of the invitation kit for guests of the Independence Day event (15 August 2026) | featured | 13 August 2026 | its article | the CMS's |

`[cms] home: … news(featured 2 + latest 1; /about/news-events/convocation-2026 thumbnail missing)`.
FIXTURE: all 352 files identical to HEAD. **264 → 265 distinct, fetched == distinct**; build 144s
(18 rate-limit retries; the §86 + §87 build was 145s with 25). Gate 70 → 67: the three unlinked
placeholder rows are gone.

## 89. Right to Information: named officers, an index of this site's pages, and a file check no third party can fail

`/regulatory/rti` is sitemap.json §11's third child and the last Regulatory page: §86's family
(back link About NID, `regulatoryBand`, the list-of-PDFs rule). No board. It is a statutory
disclosure under the RTI Act 2005, and the CMS holds a fraction of what nid.edu publishes.

### The page

| Slot | Source |
|---|---|
| Title | CMS "Right to Information" |
| Back link | BackNav, fallback About NID |
| Hero | none: the CMS's `rti-hero.jpg` has a null alt, so it is refused and the page closes up (TODO(review), backend) |
| Rail | the officers, named (`namedContacts`, below) |
| Standfirst | CMS `heroText` |
| About | CMS "About", whole, unclamped (the fee sentence as sent); the two unnamed contacts in column 4 |
| On this website | the fixture's, in both modes: nid.edu's index of pages mapped to this site's routes, `two-up` |
| Key Documents | CMS "Key Documents": sixteen LINK blocks on four hosts, CMS order and labels |
| Band | "More in Regulatory": NID Act and Annual Reports, both linked |

**Not a complete s.4(1)(b) disclosure.** The statutory blocks nid.edu carries are not in the CMS
and are not copied into the fixture: legal disclosure needs its owner, and 26,000 characters of
statute in a fixture go stale silently. Backend ask, in nid.edu's heading order: Key
Administrative Procedures (Statutes §30–33, F. No. NIDA-GC-143-144-2016, 17 Jan 2017); Annual
Budgetary Allocations; Accounting and Monitoring Procedures; the Internal Committee (Sexual
Harassment of Women at Workplace Act 2013); the campus and centre addresses and office hours;
the previous CPIO and Appellate Authority; and three tables (training programmes since 2019,
disciplinary action, RTI applications and appeals Oct 2017–Mar 2026).

### Named officers: `namedContacts`

RTI Act s.4(1)(b)(xvi) makes the PIO's particulars part of the mandatory disclosure, and the
adapter dropped `personName` (§81). `PageMergeConfig.namedContacts: "keyInfo"`, opt-in and set on
this page only: a contact with a `personName` goes to the key-info rail, under a row naming the
person (label the role, value the name, ContactList's Information row), then that person's own
contacts as sent, grouped by role and name in CMS order. Contacts with no name follow
`contactsTo` as before (here column 4 of About). With the field set, the CMS's contacts own both
places: a person the CMS stops naming leaves no rail row (mocked), and the fixture's contacts never
linger beside the CMS's. Names never move into labels, labels are never rewritten, and nothing is
de-duplicated (`rti@nid.edu` under "Public Information Officer" and under "Contact" are different
labels; no two contacts share label and value).

| Rail | Column 4 of About |
|---|---|
| PUBLIC INFORMATION OFFICER · Samir More | rti@nid.edu |
| rti@nid.edu | +91 79 2662 9550 |
| PUBLIC INFORMATION OFFICER · +91-79-2662-9500/9600 Ext: 670 (plain text: the "/" and "Ext:" match no dialable pattern) | |
| DEPARTMENTAL APPELLATE AUTHORITY · Dr. Lalitha Poluru | |
| lalitha_p@nid.edu | |
| +91-79-2662-9749 (`tel:+917926629749`) | |

TODO(designer): the PIO's phone row repeats the role as its overline (ContactList's style for a
value that is not one number). At 1024 the long phone wraps to two lines in the 309px rail.

### On this website

nid.edu's RTI index points at pages this site builds, so the fixture holds it in both modes, in
nid.edu's order, with the site's own labels ("NID Act, Rules, Ordinances & Statutes", as the menu
and the band say). The rows go through the normal gate: an unbuilt target is dropped, not an
unlinked row, and appears when its page is built. Seven today; Governing Council, NID Senate and
Staff (three new `PAGE_ID`s at sitemap.json's paths) appear with Prompts 6–8, with no edit here.
With no target built, the section and its separator go (mocked). nid.edu's "Directory of officers
and employees" and "Organisation Chart" have no page anywhere.

### The file check: redirects, and first-party hosts only can fail a build

`fileServes` (media.ts) never followed a redirect, and judged any non-2xx other than 404/410 as a
failure, so a file that answered 3xx (nid.edu → www.nid.edu, say) would have failed a LIVE build
for no reason. And this page's files sit on hosts outside NID's control. Now:

- **Up to three redirects are followed**, each hop through the same retry; the final answer is
  judged, and the hops are logged (`[cms] HEAD …: 1 redirect → …`), cached with the answer.
- **Every file is checked, and a real 404/410 is dropped on any host.** The Admissions FAQ
  (`admissions.nid.edu/NIDA2025/…`) 404s and is dropped and logged; the current edition is at
  NIDA2027 (backend ask). The fixture leaves it out: a fixture never carries a known-dead link, so
  both modes show fifteen rows.
- **Only first-party hosts can fail a build**: www.nid.edu, nid.edu and the CMS media hosts
  (`mediaHosts()`). On any other host, an answer that is neither 2xx nor 404/410 — a hang, a 5xx,
  a 403, a redirect loop — keeps the row, logged `unchecked`, and the summary's MEDIA line counts
  them. No deploy depends on a third party answering a HEAD.
  **Since §190 only the CMS media hosts can fail a build.** www.nid.edu and nid.edu follow the
  outside-host rule: a real 404/410 still drops the link, silence keeps it, unchecked. In the table
  below, "first-party" now means the CMS media hosts.

Measured, the real `fileServes` under build conditions against local stand-ins:

| Host | hang | 503 | 404 | 301 → 200 | redirect loop |
|---|---|---|---|---|---|
| third-party | kept, unchecked (34s: 3 attempts) | kept, unchecked | dropped | followed, ok | 3 hops, then kept, unchecked |
| first-party | **fails the build** | — | dropped | followed, ok (failed before) | **fails the build** |

Every file the site checked before answers 200 directly: R shows no page changed and no hop was
logged. The two `http://nid.edu` links stay as sent (the host answers 200 on http, no redirect,
and serves the same files on https; backend ask: https). They open inline, so Chrome marks them
"Not secure" rather than blocking a download.

### Hrefs, floors, requests

- Resolve now: the band rows "Right To Information" on NID Act and Annual Reports (both modes);
  the LIVE footer's "Right to Information" on every page (already `/en/regulatory/rti`, ungated,
  no HTML change). The FIXTURE footer still points at the stale `/right-to-information` — one of
  footer-content.ts's six stale paths (§75), fixed together as their own task (backlog).
- Floors: `documentSections["right-to-information"]: 2`, `documentLinkBlocks: 15` (live 16).
- **265 → 282 distinct** (one document, sixteen file HEADs; the hero is refused before any
  request), fetched == distinct.

### R, A, E, Playwright

**R.** FIXTURE (baseline `74b61ff`): 344 of 352 identical; the eight are NID Act's and Annual
Reports' four files each, whose "Right To Information" band row becomes a link. LIVE, §73's and
§77's rules: 902 of 910, the same eight, by the same row. `/en/regulatory/rti` builds as `●`.
Gate 67 → 68 (this page's three unbuilt index rows, the two band rows that now link). LIVE 148s,
24 rate-limit retries; floors 61/0.

**Found while verifying.** A first LIVE build run straight after the baseline's spent 1,739s in
rate-limit waits; pages crossed the 360s page timeout, Next restarted them in other workers
(fetched 333, distinct 282), and seven pages (About, Student Awards, three faculty members, two
M.Des disciplines) came out with a stale duplicate tail after their first `</html>` — §70's
failure. **`verify-built-html` passed them**: it checks only after the LAST `</html>`, and the
stale tail ends with one. The clean rebuild, after a cool-down, has none. Not this change; the
guard gap is a backlog item (check after the first `</html>`, allowing the two not-found pages,
which legitimately carry two).

**A** (FIXTURE): the title; "← About NID"; no hero; the rail beside the standfirst at 1024 and up,
a band under the title below; About with its two contacts in column 4 (below the body at 1024, the
template's free flow, §74); seven index rows two-up from 768; fifteen document rows in columns 2–3;
the band, both linked.

**E** (deleted after):

| Mock | Result |
|---|---|
| A third-party PDF host hangs | kept, logged unchecked, no build failure (the table above) |
| A first-party PDF 404s | dropped, logged |
| The Appellate Authority's contacts with no `personName` | no rail row for them; their contacts join column 4 |
| No index target built | "On this website" and its separator gone |

**Playwright** (FIXTURE, 1440 / 1024 / 768 / 390): no horizontal overflow; the long phone one line
at 390, two in the 309px rail at 1024; tab order the back link, the officers' and the general
contacts, the seven index rows, the fifteen documents, the band.

## 90. The built-HTML guard checks after the first `</html>`, not the last

**Found, 7 Oct 2026 (§89).** A LIVE build run straight after another spent 1,739s in rate-limit
waits; pages crossed `staticPageGenerationTimeout` (360s), Next restarted them in other workers,
and seven came out with a stale tail after their first `</html>`: About, Student Awards, three
faculty members, two M.Des disciplines. §70's failure, which `verify-built-html` exists to catch,
and it passed all seven. The tail a restart leaves is the end of the longer write, so it ends in
`</html>` itself, and the guard checked only after the LAST one. It was written that way because
the global not-found legitimately carries two.

**Now it counts.** Every prerendered page may carry exactly one `</html>`, with nothing but
whitespace after it. Two files may carry two, named in `TWO_DOCUMENTS` rather than matched by a
pattern: `app/_not-found.html` and `pages/404.html`, which close `</body></html>` and then have
their flight scripts appended and closed again (Next 16.3.2). More than its allowance, anything
after its last, or none at all fails the build: `npm run build` chains the guard, so on Vercel the
deploy fails and the previous one stays live.

Measured, on a FIXTURE build and copies of its files (deleted after):

| Case | Old guard | New guard |
|---|---|---|
| The clean build | pass | pass (62 pages) |
| `en/about.html` with the last 160 bytes repeated after its `</html>` (the observed shape) | **pass** | fail: `2 </html> (at most 1)` |
| `_not-found.html` with a third document | — | fail: `3 </html> (at most 2)` |

**Production was clean when this was found.** Every page of the deploy then live (`74b61ff`,
`dpl_BY71HT8m…`) was fetched: 147 HTML pages, none with anything after its first `</html>`; its
build log has no timeout, restart or retry line (`TIMEOUTS 0 retried`). Vercel builds on one
worker, and that build waited 480s in total, with no page near 360s.

The cause — pages waiting past 360s behind rate-limit waits — is not changed here.

## 91. A page may render for 900s, and the cache lock is taken over at the same 900s

**Why 360s was not enough.** §70 sized `staticPageGenerationTimeout` for ONE request's worst case:
four 60s rate-limit waits, three 10s timeouts and their backoff, about 280s. But a 429's wait runs
inside client.ts's limiter and holds one of a worker's four slots, so a page's requests can queue
behind several rounds of waits. A rate-limited local LIVE build (7 workers, 28 requests in flight,
started straight after another) waited 1,739s in all and restarted seven pages past 360s, and the
restarts corrupted them (§90). Vercel's one worker, four requests in flight, has waited 480–540s in
total per build, with no page near 360s — unlikely there, not impossible.

**Now 900s,** defined once as `PAGE_TIMEOUT_S` in build-cache.ts: next.config.ts's
`staticPageGenerationTimeout` reads it, and the cache lock is taken over at the same age. They
must match. A lock taken over sooner than the page timeout duplicates a fetch whose page is still
alive and waiting (the duplicates §89 counted); a page timed out sooner than the lock is restarted
while its first render runs on, and the two writes can leave a stale tail after `</html>`. Each
request still has its own timeouts and retry cap and fails the build on a real hang, so this is
only the backstop for a page stuck behind the queue, well inside Vercel's 45-minute build limit.

LIVE build: fetched 282, distinct 282; no page restarted; the guard passed (155 pages, each one
whole document); `required-server-files.json` reads `staticPageGenerationTimeout: 900`; 153s, 9
rate-limit retries.

**Not done, on purpose:** releasing the limiter slot during a 429's wait. The CMS's window is
closed for the whole build then, so freed slots would only fire more requests into it and earn
more 429s. If 900s is ever not enough, the shape is one shared back-off: on a 429 the limiter
stops dispatching for everyone until the window reopens. Backlog.

## 92. Integrated Design Services: the first Consulting child, and the Consulting band

`/consulting/ids` is sitemap.json §06's first child, on `SecondaryTemplate` with no board. It reads
its own document; nothing of the landing's fixture is reused as content.

### Which document

The CMS has two: the static `integrated-design-services` (id 18) and the `service_centre`
`integrated-design-services-centre` (891, published five seconds later). Same title, heroText,
SEO, hero and four contacts; but the `service_centre` record's "About" is one paragraph that opens
"Since then…" (its antecedent is missing) and a LINK block with neither url nor file, and it has no
Resources. The page reads the static one — the complete one, and the one `PATH_BY_CMS_SLUG` and the
CMS footer already use. Backend ask: retire the duplicate, or say which is canonical. Continuing
Education has only its `service_centre` document (`continuing-education-programme`); the adapter
reads any Generic Page document alike, so Prompt 5 reads it by its slug.

### The page

| Slot | Source |
|---|---|
| Title | CMS |
| Back link | BackNav, fallback `/consulting` ("Consulting & Entrepreneurship", UNLISTED_PAGES) |
| Hero | CMS hero[0], `consulting-hero-1.jpg`: the landing's client-logo collage. FIXTURE reuses the landing's copy at `/consulting/hero-1.jpg` (one file). TODO(review): same image as /consulting; its alt names the page, not the image (§80) |
| Standfirst | CMS `heroText`, a summary written for the page. About ¶1 (the India Report) is history, not a summary, and §80's landing rule would make this page a copy of the landing's IDS block, standfirst included |
| About | CMS, all six paragraphs, behind "See more" at eight lines (the landing's count); no paragraph renders twice |
| Column 4 | §80's stack: the "FAQ - IDS" PDF (`linkBlocks`, document style), then the four page contacts as sent; both "+91 079 …" values plain text (§80's trunk-0 rule) |
| Resources | CMS "Resources", in CMS order: two films (external, new tab), two PDFs (document style, HEAD-checked); the landing's `flow` layout |
| Band | "More in Consulting & Entrepreneurship" |

FIXTURE carries the words, contacts and the two films; the FAQ and the two PDFs are CMS files,
LIVE only (§76, §80).

**The same content twice.** The landing renders the same six paragraphs, FAQ, films and PDFs from
its own document (§80). TODO(designer/review): the landing could become a summary that links here.
The landing is not changed.

The secondary template lets the column-4 cell flow (§74), where the landing places it by the
utility rule (§73): at 1024 the FAQ and contacts sit in column 1 under the body, as on RTI and the
campus pages, not in column 2 as on the landing.

### The Consulting band

`consultingBand(path)` (sibling-bands.ts) is the landing's rail — sitemap.json's five, in its
order, by its labels — minus self. `KEEP_UNBUILT_BAND` holds all five paths (the Study precedent),
so Continuing Education, NDBI, Outreach and Ongoing Projects are unlinked rows until each is built,
then link with no change (mocked). The heading is the template's default, "More in" the fixture's
`backNav` label; no `siblingParent`.

### What links here now

| Where | Before | After |
|---|---|---|
| /consulting, the rail's "Integrated Design Services" | unlinked row | link (both modes) |
| Ahmedabad, "Services & Centres" | unlinked row (§58's held list) | link (both modes): §58's exemption working as meant |
| The Consulting menu row (FIXTURE) and the CMS footer (LIVE) | already `/en/consulting/ids`, ungated | resolve, no HTML change |
| The FIXTURE footer | the stale `/integrated-design-services` | unchanged: the footer-paths backlog task |

### Floors, requests

`documentSections["integrated-design-services"]: 2`; `documentLinkBlocks: 4` (live 5: the FAQ
and four resources). Every file this page links — hero, FAQ, films, PDFs — is a URL /consulting
already fetches, and the six paragraphs and four contacts are byte-identical to the landing's, so
the §71 cache serves the HEADs: **one more distinct request, the document.**

### R, A, E, Playwright

**R** (baseline `b7f3f92`). FIXTURE: 350 of 358 identical; the eight are /consulting's and
Ahmedabad's four files each, by the one row that now links. LIVE (§73's and §77's rules): 908 of
916 identical, the same eight by the same row. `/en/consulting/ids` builds as `●`. Gate 60 → 62
FIXTURE, 68 → 70 LIVE: the band's four unlinked rows, less the two rows that now link. LIVE: **282 →
283 distinct**, fetched == distinct; 146s; floors 63/0; the guard clean.

**A** (FIXTURE): the title; "← Consulting & Entrepreneurship"; the hero 1038 × 472 at 1440 (at 390
the 4:3 crop cuts the NOTA logo, as on the landing); the standfirst; About's six paragraphs behind
"See more"; the four contacts in column 4; the two films; four unlinked band rows.

**E** (a mock CMS under `next dev`, deleted after):

| Mock | Result |
|---|---|
| The FAQ file 404s | dropped and logged (`dropped 1 CMS file that 404`); the four contacts stay |
| No CMS Resources | the fixture's two films stay (the per-unit fallback, `section:resources(no api section)`) |
| No Resources in either | the section and its separator are gone |
| No hero in either | the page closes up |
| Continuing Education built (a route file and its `BUILT_ROUTES` entry) | its band row links |

**Playwright** (FIXTURE, 1440 / 1024 / 768 / 390): "See more" opens to "See less" with JavaScript;
without it there is no button and all six paragraphs show. The long phone value is two lines in
column 4 at 1440 and in column 1 at 1024, one line at 768 and 390. No horizontal overflow; tab order
the back link, "See more", the two emails, the films, then the footer (the band's rows are not
focusable while unbuilt).

## 93. Continuing Education Programme: a `service_centre` document, and its lists by §68's rule

`/consulting/continuing-education` is the second Consulting child, §92's pattern: `SecondaryTemplate`,
back link `/consulting`, `consultingBand`. It is the first page read from a `service_centre`
document (`continuing-education-programme`, id 892, its only document). The response guard accepts
it and the adapter reads it as any Generic Page; its `detail` (`{contentItemId}`) is read only by a
config that names detail rules, so it is ignored. Nothing is dropped.

### The page

| Slot | Source |
|---|---|
| Title | CMS "Continuing Education Programme"; the rail and the band keep sitemap.json's "Continuing Education" (§73/§78) |
| Back link | BackNav, fallback `/consulting` |
| Hero | none: the CMS's one hero is refused by id (below), so the page closes up in both modes |
| Standfirst | CMS `heroText`, the summary; About ¶1 is a 701-character argument |
| About | CMS About whole: thirteen TEXT blocks joined into eight — six paragraphs and two lists — behind "See more" at eight lines |
| Column 4 | "CEP Workshops (Schedule & Gallery)" → https://cep.nid.edu/ (`linkBlocks`; a site, not a file, so not HEAD-checked; it answers 200 directly), then cep@nid.edu, ipp@nid.edu and "+91 079 26629767 / 746" as plain text (a trunk 0 and two numbers, §80) |
| Band | "More in Consulting & Entrepreneurship": IDS linked; NDBI, Outreach, Ongoing Projects unlinked |

No menu row: sitemap.json's Consulting menu leaves CEP out. TODO(designer).

### The lists: §68's rule, unchanged

The CMS writes each list item as its own TEXT block led by "- ". `joinBlocks` (format.ts, §68)
already makes a run of two or more such blocks one `<ul>`, markers stripped, and keeps a lone
dash-led block a paragraph ("one is not a list, and it may be a dash"). So no new rule: About's
blocks 3–6 are one four-item list and 8–10 a three-item list; the two lead-in sentences stay
paragraphs. The fixture builds its body with the same `joinBlocks`, so FIXTURE and LIVE cannot
drift. In the LIVE build the pages whose bodies render a CMS list are this one (2) and the two event
articles, Drawing Dialogues and Shifting Paradigms (4 each), which R shows unchanged.

**The clamp.** Eight lines (240px at 1440, 216px at 1024 and 768, 192px at 390), and the cut falls
inside ¶1 at every width: both lists are behind "See more" and open whole. Without JavaScript the
body is whole and there is no button (§74).

### The hero has text baked in: refused, as §77

`service-cep-hero.jpg` (1520 × 700, media id `cmuaop6bi0000acpdkjco9gxw`) carries a caption band:
"Off Campus Client Workshop · Daimler India Comm Vehicle India Pvt. Ltd · Organised by Continuing
Education Programmes (CEP)". The crop shows it whole only at 1440 (2.2:1); at 1024 it reads
"…aimler India Comm Vehicle…" and "…Programmes (CE", at 768 "…r India Comm Vehicle India Pvt. Ltd"
and "…Programm", at 390 "…ehicle India Pvt. Ltd" and "Continuing Educat…". That is the defect
Young Designers' banner was refused for (§77), and the treatment is the same: `rejectMedia` by
media id in PAGE_CONFIG, and no hero in the fixture (no copy in `public/`). The page closes up in
LIVE and FIXTURE, the standfirst directly under the back link and the title. A new upload gets a
new id and shows with no code change; by id, not by file name, so a re-upload under the same name
is not refused. TODO(review). Backend ask: a photograph without baked-in text, with alt text that
describes it (the CMS's names the page).

### Floors, requests, hrefs

`documentSections["continuing-education-programme"]: 1`; no LINK-block floor (not a list of files).
One more document, no file HEADs: **283 → 284 distinct**, fetched == distinct.
Resolve now: /consulting's rail row "Continuing Education" and IDS's band row (both modes).
`PATH_BY_CMS_SLUG` and `PAGE_ID` gain the page.

### R, A, E, Playwright

**R** (baseline `d9c836f`). FIXTURE: 356 of 364 identical; LIVE (§73's and §77's rules): 914 of 922.
In both the eight are /consulting's and /consulting/ids's four files each, by the one row that now
links. Gate 62 → 63 FIXTURE, 70 → 71 LIVE (three unlinked band rows, two rows that now link). LIVE
145s, floors 64/0, the guard clean.
After the refusal, LIVE again: against the build before it only CEP's four files differ, by the
hero alone (its `preload` and its cell); 284 distinct, fetched == distinct, 154s, floors 64/0, the
guard clean (157 pages). The `[cms]` line reads `static=hero(media rejected: rejectMedia
cmuaop6bi0000acpdkjco9gxw)`.

**E** (a mock CMS under `next dev`, deleted after):

| Mock | Result |
|---|---|
| A lone "- " block between paragraphs | a paragraph (§68), not a one-item list |
| No LINK block | the fixture's CEP Workshops link stays — the per-unit fallback, as §92's Resources |
| No "- " blocks | paragraphs exactly as before |

**Playwright** (FIXTURE, 1440 / 1024 / 768 / 390): the clamp and the lists as above; column 4 in
column 4 at 1440 and in column 1 below the body from 1024 down (the template's free flow, §74); no
horizontal overflow; tab order the back link, "See more", the CEP Workshops link, the two emails,
IDS in the band.

## 94. A page's contacts are the CMS's, whole: plain-text phones rendered twice

**The defect.** When the CMS sent contacts, the adapter replaced only the fixture rows that
`contactCta` turns into a `mailto:` or `tel:` link and kept every other row, so key info's facts
would survive. But since §80 a phone value with a trunk 0 or several numbers in it renders as plain
text, so it is not such a row. The fixture's copy survived beside the CMS's. In LIVE, IDS rendered
"+91 079 26629 764/765/766/768/771" and "+91 079 26623 996" twice each, **in production since
`d9c836f` (§92)**, and CEP "+91 079 26629767 / 746" twice from `a071615` (§93). FIXTURE was right
(one copy, no CMS), and the CMS sends each number once. Found by the CEP production probe; the IDS
probe had checked that the contacts were there, not how many times each appeared.

**The rule** (`page-adapter.ts`, the contacts merge). When the CMS sends one or more page contacts,
they replace the fixture's page contacts entirely; when it sends none, the fixture's stay, as
before. On a `namedContacts` page (RTI, §89) the CMS's list counts as whole even when every contact
went to a named person. Key info keeps the old filter, since it also holds facts (a founding year,
an address): the CMS's contacts replace its `mailto:`/`tel:` rows in place. A plain-text phone in a
fixture's key info would still survive beside the CMS's; no LIVE page has one today (Bengaluru,
FDP and History route contacts there, and none repeats). `contactsTo: "sections"` (/consulting) is
untouched.

**Verified.** FIXTURE: R 370 of 370. The visible HTML of all 62 pages (scripts removed) is
byte-identical to HEAD and every RSC payload is the same length. Raw bytes are not comparable
between any two builds: two FIXTURE builds of HEAD itself differ in 12 files, because Next writes
RSC rows in the order they complete across 7 workers (the reason R compares rows as a multiset).
LIVE against `a071615`'s build: 920 of 928 identical; the eight are IDS's and CEP's four files
each, and their DOM diff is removals only (IDS two rows, CEP one). 284 distinct, fetched ==
distinct, floors 64/0, the guard clean.

**The probe habit** (every page report from now on). Count each contact value on the page (each
`mailto:` and `tel:` target and each plain-text phone, the site footer's rows subtracted): each
appears once unless the CMS itself sends it twice, which the report then says. In this LIVE build
the only repeats are the CMS's. Ahmedabad's document sends "+91 79 2662 9500" as both "Campus
Office" and "Campus Contact"; RTI's sends rti@nid.edu as the Public Information Officer's and as
the unnamed "Contact". Both are backend asks.

## 95. Governing Council: the first People child, its members as text

`/people/governing-council` is a secondary page with no board, read from the CMS's `governing-council`
document (id 751, static). It is the first of People's children built through `getPage` (Faculty
is `getFaculty`'s), and it sets up the band that Senate, Staff and Alumni reuse.

### The page

| Slot | Source |
|---|---|
| Title | CMS `title` |
| Back link | BackNav "People" → `/people` (`backFallback="/people"`) |
| Hero | CMS hero[0], `people-governing-council-hero.jpg`, which is byte for byte the `/people` landing's photograph of the entrance wall. FIXTURE reuses `/people/hero-entrance.jpg`, so there is no second copy (IDS's precedent, §92). TODO(review): same photo as /people; the alt names the page |
| Standfirst | CMS `heroText`: the summary, and the SEO description |
| Members | CMS "Members": all eleven TEXT blocks, one paragraph each, in CMS order, not clamped (the list is the page) |
| Column 4 | empty: the CMS sends no contacts |
| Band | `peopleBand(PATH)`, "More in People": Faculty linked; NID Senate, Staff, Notable Alumni, Visitor / President of India, Faculty Stalwarts, Pride of NID unlinked |

**Members as text.** The CMS sends no person records (backend ask 6, §81), so the members are
paragraphs. When records arrive, this page takes Senate's person-card mapping. A name in prose is
never matched to a faculty page, though three members have one (Ashok Mondal, Jitendra Singh Rajput,
Susanth C S). The blocks carry eight bold names, plus the bold Registrar line, and `<em>` on five "ex officio"s;
`richText` (format.ts) keeps both, so the names are bold as on nid.edu. The fixture builds its body
from the CMS's HTML with the same `richParagraphs` and `joinBlocks`, so FIXTURE and LIVE cannot
drift. Block 4 names a post and no person (DPIIT's Additional Secretary & Financial Advisor).
Block 11, the Registrar sentence, is bold throughout.

**The standfirst** is heroText, not block 1: heroText is the CMS's one-sentence summary, and block 1 is
a 246-character constitution statement (DPIIT, effective 25 Aug 2022) that the CMS files under
Members. The cost is that the two open with nearly the same words. TODO(review), a content edit.

**Length** (FIXTURE): Members runs 26 lines (940px) at 1440 in columns 2–3, 684px wide and about
76 characters to a line; 26 lines at 1024 (643px wide); 25 at 768, full width; 40 at 390 (1120px,
about 46 characters). No "See more", no horizontal overflow.

**The 390 hero crop** cuts the wall's signage ("NATIONAL INSTITUTE OF D…"). That is the same photograph
and the same 4:3 crop `/people` already ships, and the lettering is part of the scene, not a caption
printed onto the image (cf. §93).

### The People band

`peopleBand(path)` (sibling-bands.ts) is `PEOPLE.derived.subPageLinks` minus `path`: the list the
`/people` rail renders, so band and rail cannot drift. People's eight paths join `KEEP_UNBUILT_BAND`,
so an unbuilt sibling stays an unlinked row. That set is keyed by the page being built, and Faculty
is built by `getFaculty`, not `getPage`, so its own band ("Browse faculty by") does not change; R
shows it unchanged. The heading names the back-nav label.

### What links now

| Where | Before | Now |
|---|---|---|
| `/people` rail, "Governing Council" (both modes) | unlinked row | link |
| RTI's "On this website" index (both modes, §89) | withheld by the gate | link |
| The People menu row (FIXTURE) | already `/en/people/governing-council`, ungated (§34) | resolves, no HTML change |

LIVE has no People menu rows: the CMS menu's People section has no children. Backend ask. The CMS
footer has no Governing Council entry, and the name in other pages' prose is never linked.

### Floors, requests

`documentSections["governing-council"]: 1`. One document and no file HEADs (page heroes are not
HEAD-checked): **284 → 285 distinct**, fetched == distinct.

### R, A, C, E, Playwright

**R** (baseline `58f41e2`). FIXTURE 362 of 370 identical, LIVE (§73's and §77's rules) 920 of 928.
In both, the eight files are `/people`'s four and RTI's four, each changed only by the one row that
now links. `/people/faculty` and its member pages are unchanged. Gate 63 → 67 FIXTURE, 71 → 75 LIVE
(six unlinked band rows, two rows that now link). LIVE 146s, floors 65/0, the guard clean (158
pages). The R comparer now resolves a payload's references into one tree before comparing, path
references (`$1b:props:localeCookie`) included: React outlines a chunk into its own row, or keeps it
inline, depending on timing, so row ids differ between two builds of the same tree.

**C** (LIVE): `api=title,hero,intro(heroText),seo,publishedAt,section:members ·
static=contacts(api empty),backNav,siblingBand · unlinked 6 rows`. Its "stripped <strong>, <em>"
is wrong: `richText` records every tag it meets, the kept ones included. The page renders both
(11 paragraphs, 9 `<strong>`, 5 `<em>`, the same in FIXTURE). Backlog, as on six earlier pages.

**E** (a mock CMS under `next dev`, deleted after):

| Mock | Result |
|---|---|
| No CMS hero | The fixture's copy of the same photo renders (`static=hero(api empty)`): the per-unit fallback, as §77 says of a refused hero. The page does not close up |
| No hero in the CMS or the fixture | The page closes up, with no placeholder box |
| A twelfth member block | twelve paragraphs, no code change |
| Senate built (its path in `BUILT_ROUTES`) | its row links in this page's band and in the `/people` rail, no other change |

**Playwright** (FIXTURE, 1440 / 1024 / 768 / 390): as under Length. The band is two across down to
768 and stacked at 390; the back link reads "People"; tab order is the back link, Faculty, then the
footer. Contacts: none on the page (the two to four in `main` are the footer's).

## 96. NID Senate: a STRUCTURED person section as cards

`/people/senate` is a People child on the secondary template, read from the CMS's `nid-senate`
document (id 752, static). It is the first page to turn a STRUCTURED `person` section into person
cards; Staff and Alumni take the same rule.

### The page

| Slot | Source |
|---|---|
| Title | CMS `title` |
| Back link | BackNav "People" → `/people` (`backFallback="/people"`) |
| Hero | CMS hero[0], `people-nid-senate-hero.jpg`: byte for byte the `/people` landing's photograph, as Governing Council's is (§95). FIXTURE reuses `/people/hero-entrance.jpg`. TODO(review): same photo; the alt names the page |
| Standfirst | CMS `heroText` |
| Members | CMS "Members": nineteen TEXT blocks, one paragraph each, in CMS order, names bold; clamped at twelve lines behind "See more" |
| Senate Members with NID profiles | CMS STRUCTURED `person` section: thirteen cards, three across with the designation overline, in CMS order |
| Column 4 | empty: the CMS sends no contacts |
| Band | `peopleBand(PATH)`: Faculty and Governing Council linked, five rows unlinked |

**Members.** Block 1 ("Members of NID Senate") restates the section title. It renders as content,
TODO(review). Blocks 2–18 are the seventeen members with their statutory basis; block 19 is the
Registrar sentence. The clamp is twelve lines (440px at 1440, 352px at 390, paragraph gaps
included). It falls inside the fifth member at 1440 and 1024, exactly after the fifth at 768, and
inside the fourth at 390. The four external members (P K Ghosh, Ravindra D. Kulkarni, Ami Upadhyay,
Shridhar Marri) are in Members only, so they are behind "See more" at every width. Without
JavaScript the body is whole (§74). Twelve was not an accepted count: `ClampedProse`'s `LINES` gains
`12: "scripting:line-clamp-[12]"`, one literal class string, as the others are.

**The cards.** The CMS's thirteen items carry `slug`, `title`, `heroText` and `thumbnail`, which is
everything a person card needs, so there is **no per-person fetch**. `railItems` (page-adapter.ts,
the `{ structuredKey: "person" }` rule on a fixture `rail` section) now maps:

- name = `title`, slug = `slug`, portrait = `thumbnail`, with the person's name as the alt when
  the CMS's is empty (§83). All thirteen send their name as alt, and all serve;
- designation = `heroText`, trimmed, when present. New: the rule used to drop it;
- the heading = the CMS section's title unless the rule says `keepTitle`, as the cards path
  already did. New: the rail used to keep the fixture's title.

`role` stays the constant `"faculty"` for every person, Viral Rajyaguru (Controller of Finance)
included. The CMS has no role vocabulary and the card does not render it.

The opt-in is the rule itself. Only a page whose document sends a section bound by it changes: History's
`section-history-faculty-stalwarts` carries the rule, but its document sends no STRUCTURED person
section yet, so R shows History unchanged in both modes.

**Layout.** `railThreeUp`, the discipline pages' rail (§72): three across in columns 2–4 at 1440,
two from 1024 down. Portraits stay two on phones (NID-CONTEXT §5.3), so the rows are 3 / 2 / 2 / 2.
The default two-up rail passes no `overline`, so it would show names only.

**Linking.** PersonCard links `/people/faculty/<slug>` only when that member page builds (the
faculty index, §83). LIVE links 12 of the 13; Viral Rajyaguru is in no faculty list, so that card
is unlinked. FIXTURE links Mamata N. Rao only, since the fixture's faculty index has ten people.

**FIXTURE portraits.** The 288px squares of the faculty fixture's convention, at
`public/people/faculty/<slug>.jpg`: Mamata N. Rao's existing copy; Ashok Mondal's
`/about/ashok-mondal.jpg`, byte for byte the CMS file; and eleven new copies (about 530 KB).

**Content, as sent.** The thirteen profiled members are listed in both sections. Three
designations in the cards contradict Members, and match each person's own record:

| | Members | Card |
|---|---|---|
| V Sakthivel | Activity Chairperson, Outreach Programmes | Head, Smart Handloom Innovation Centre |
| Guruprasad S | Head, Placement, Industry & Alumni Relations | Head, IPR Cell |
| Sonal Chauhan | Head, Faculty of Textile & Apparel Design | Head, Faculty of Textile, Apparel & Lifestyle Accessory Design |

Pravinsinh Solanki's designation reads "INDUSTRY & ONLINE PROGRAMMES (l&OP}". All TODO(review), backend.

### What links now

| Where | Before | Now |
|---|---|---|
| `/people` rail, "NID Senate" (both modes) | unlinked row | link |
| Governing Council's band (both modes) | unlinked row | link |
| RTI's "On this website" index (both modes, §89) | withheld by the gate | link |
| The People menu row (FIXTURE) | already `/en/people/senate`, ungated (§34) | resolves, no HTML change |

The CMS footer has no Senate entry, and the LIVE People menu has no children (§95).

### Floors, requests

`documentSections["nid-senate"]: 2`, and `documentItems["nid-senate"]: 12`: live 13, less a margin of
one, as the LINK-block floors. A changed membership should not fail a deploy; the floor is there to
catch the list vanishing. One document, and no HEADs: card portraits are not HEAD-checked, and
`photoFallback` is not set. **285 → 286 distinct**, fetched == distinct.

### R, A, C, E, Playwright

**R** (baseline `9129940`). The new clamp class is one CSS rule, so the stylesheet's hash changes on
every page. Four JS chunks were renamed: three differ from their baseline only by the `12:` entry
in `LINES`, and the fourth by that entry plus the minifier swapping two local names. R maps those
four names and the stylesheet's, and nothing else. FIXTURE 364 of 376 identical; LIVE (§73's and
§77's rules) 922 of 934. In both, the twelve files are `/people`'s, Governing Council's and RTI's,
each changed only by the "NID Senate" row that now links. History, the discipline pages and the
faculty pages are unchanged. Gate 67 → 69 FIXTURE, 75 → 77 LIVE (five unlinked band rows, three
rows that now link). LIVE 141s, floors 67/0, the guard clean (159 pages).

**C** (LIVE): `api=title,hero,intro(heroText),seo,publishedAt,section:members,section:profiles(13) ·
static=contacts(api empty),backNav,siblingBand · unlinked 5 rows`. The page has 19 paragraphs and
17 bold names, and 13 cards (12 linked), each with its designation and portrait. "stripped <strong>"
is the misleading note of §95 (backlog).

**E** (a mock CMS under `next dev`, deleted after):

| Mock | Result |
|---|---|
| An item with no thumbnail | the card keeps its place, with PersonCard's empty circle; still linked; logged "1 photo rejected (no media)" |
| An item whose slug has no member page | that card unlinked (11 of 13 linked) |
| 0 items | `FLOOR NOT MET — document nid-senate: listed items: expected at least 12, got 0`: a LIVE build fails (§65). Under `next dev` the floor only logs, and the section keeps the fixture's thirteen cards (`profiles(api section has no items)`, the per-unit fallback). The section is never empty |
| A fourteenth item | fourteen cards, no code change |

Running four dev servers back to back made the CMS answer 429 (each one fetches without the
build cache). The client then reported the article feed as "The CMS answered, but with less than
this site is built to show", which misreads a 429 (backlog). The clean LIVE build met every floor.

**Playwright** (FIXTURE, 1440 / 1024 / 768 / 390): cards per row 3,3,3,3,1 at 1440 and
2,2,2,2,2,2,1 below; thirteen designations; no horizontal overflow. The back link reads "People"
when loaded directly. Tab order: the back link, "See more", the one linked card (Mamata N. Rao),
then the band; unlinked cards take no tab stop. All thirteen portraits carry `loading="lazy"`.
Chromium nonetheless fetched all thirteen at load, even at 390×600, because the whole grid (to
3040px) is within its own lazy-load distance. That is the browser's threshold; the markup is
right.

## 97. The Accessibility panel: eight modes, and where the code departs from the board

The header's accessibility button (PersonArmsSpread, between Apply and Search, where the board's
header draws it beside the language switcher) opens the Accessibility panel: a title row and eight
controls in two columns (Figma "Accessibility Panel" and its prototype section, "Accessibility
modes"). `AccessibilityButton.tsx` is the trigger and the popover; `AccessibilityPanel.tsx` is the
controls. The board's component description is the spec; this section is what differs and why.

### The controls

| Control | Kind | What it does |
|---|---|---|
| Dark contrast | toggle | Paints Yoga · Dark over the visitor's theme (ThemeProvider) |
| Invert | toggle | `filter: invert(1)` on `<html>`; img, video and iframe inverted back |
| Saturation | toggle | `filter: saturate(0)` on `<html>` |
| Text size increase / decrease | step | 87.5 → 100 → 125 → 150%, announced in a status region |
| Highlight links | toggle | Every `a[href]`: 2px accent/primary outline, underline, surface/hover fill on hover and focus |
| Hide images | toggle | Every img and video shows surface/raised in place of the picture |
| Default cursor | toggle | The board's large cursor (`public/a11y/cursor.svg`), on every element |

Toggles are `<button aria-pressed>`; the steps are plain buttons and never show On. Settings are
attributes on `<html>` (`data-a11y`, `data-text-size`, `data-contrast`), persisted in localStorage
and a cookie beside the theme (`nid-a11y`, `nid-text-size`, `nid-contrast`), and applied by
THEME_SCRIPT before first paint from the lists in `theme-constants.ts`. The global not-found page
does not run THEME_SCRIPT (§4), so it shows none of them.

### Departures

**Text size is a token multiplier, not a root font-size.** The board says to step the root
font-size. Every type token is px, so a root step reaches nothing. Instead every `--text-*` size
and line-height in `globals.css` is multiplied by `--nid-text-scale` (a registered `<number>`,
like `--nid-tile-scale` in §24) as well as by the tile scale, so a tile still fits its column at
every text size. Measured at 1440: the home statement is 55px at 100%, 68.75px at 125% and
82.5px at 150%. At 125% (the board's step) every home tile holds its text. At 150% the single
word "tomorrow." is wider than a 4-column track and runs into the film tile beside it: a word
cannot wrap. Since §107 the statement's scale stops at 125%.

**Dark contrast is a theme.** Yoga · Dark is the board's "closest existing" palette. It paints over
the visitor's theme without replacing it: `nid-theme` and `nid-appearance` are untouched, and
switching contrast off restores them. While it is on, the theme switcher shows Yoga · Dark, which
is what is on screen. Picking a theme or an appearance in the theme menu ends contrast. Picking a
row keeps the appearance on screen, which is dark.

**The panel is exempt from the filters because it is a popover.** The board asks for the panel to
be exempt from the page filters. No rule could undo `saturate(0)` on a descendant of `<html>`, but
the top layer renders outside the root's filter. Measured: with `invert(1)` on `<html>`, a red
popover stays red. `popovertarget` also gives light dismiss (Esc, a click outside) without the
trigger reopening the panel it has just closed. The filters stay on `<html>` and not on a wrapper
for a second reason: the root is the one element whose filter does not become the containing block
for `position: fixed` descendants, so the menu drawer stays pinned to the viewport.

**Placement.** No CSS anchor positioning yet (Firefox), so the panel is placed when it opens:
right edge under the trigger's right edge, 8px below it, and never closer than 16px to the
viewport edge. At 375 that is 16 → 359, 343px wide; at 1440 the full 352.

**Hide images uses one surface.** The board replaces pictures with the raised surface, and
describes text-over-image cards falling back to the accent surface (its Campuses tile is teal).
Code draws surface/raised under every picture, the Campuses tile included. The picture is pushed
out of its own box with `object-position`, not hidden, so the box keeps its size and its fill.
The scrim under photo text stays, and PHOTO_SCRIM's 4.5:1 bound holds over any flat surface
(TileImage). TODO(review) if the accent fallback is wanted.

**Tiles.** `py-4`, not the board's 20/16: the board centres 64px of content in a fixed 96px tile,
so its padding never fully applies. Code uses a min-height so a label still fits at 150%. The
panel's edge is ThemeMenu's 1px ring rather than a border, so all 352px is content. Tiles are
156 × 96 and the panel 352 × 480, as on the board. The corner is the board's 12px; ThemeMenu
itself is still `rounded-pill`.

**The cursor.** One large arrow, used everywhere, links included: the board draws no large hand.
Hotspot 13, 9, the arrow's tip in the exported SVG. The label was the board's "Default cursor",
which is not what the control turns on; it is "Large cursor" since §107, pending design sign-off.

## 98. Keyboard focus: the drawer is modal, the theme menu a disclosure, and a skip link

Four fixes from the accessibility review, each measured by keyboard before and after.

| Where | Before | Now |
|---|---|---|
| Menu drawer (`MainMenu`) | Tab ran past the last section into the page under the scrim; Shift+Tab reached the header toggle the drawer covers | A modal dialog: everything outside it is `inert` while it is open, so Tab and Shift+Tab stay in the drawer |
| Closing the drawer | Focus fell to `<body>` | Close, Escape and the scrim return focus to the toggle. Following a link sends it to the new page's `<Main>`, so the next Tab enters that page |
| Theme menu (`ThemeSwitcher`, `ThemeMenu`) | `role="menu"` with no arrow keys; ten "Light" and ten "Dark" buttons; Escape dropped focus to `<body>`; tabbing out left it open | A disclosure of ordinary buttons. Each row is a group named after its theme, rows and modes are `aria-pressed`, Escape returns focus to the trigger, and tabbing out closes it |
| Flip card (`FlipMediaCard`) | Each face renders its own flip control, so turning the card dropped focus to `<body>` | Focus moves to the new face's control |

**Inert, not a focus trap.** The drawer marks its siblings `inert` at every level up to `<body>`
and restores only what it marked. That also hides the page from assistive technology, which a
Tab-wrapping trap would not. Leaving the last item goes to the browser's own UI, as from a
native modal `<dialog>`. In development the Next.js overlay (`nextjs-portal`) is one extra stop;
production has no overlay. The drawer is a `div` now, not an `aside`: `<aside>` may not take
`role="dialog"`.

**The skip link** is the first element in `<body>` (`SkipLink`), hidden until focused, then a pill
over the header's left edge. Its target is `<Main>`, which every page under the locale layout now
renders in place of a bare `<main>` (14 of them). `<Main>` takes `tabIndex={-1}`, so following the
link moves focus as well as scroll, and draws no focus ring. The global not-found page has no
header and no skip link, so it keeps its bare `<main>`.

## 99. Staff: Senate's cards as a page's only section

`/people/staff` is a People child on the secondary template, read from the CMS's `staff` document
(id 750, static). Its one section is a STRUCTURED `person` section, and it takes Senate's mapping
and layout (§96) with no code change: a route file, a fixture, a config entry, floors.

### The page

| Slot | Source |
|---|---|
| Title | CMS `title` |
| Back link | BackNav "People" → `/people` (`backFallback="/people"`) |
| Hero | CMS hero[0], `people-staff-hero.jpg`, with alt text: byte for byte `/people`'s photograph, the third People child to reuse it (§95, §96). FIXTURE reuses `/people/hero-entrance.jpg`. TODO(review): same photo; the alt names the page |
| Standfirst | CMS `heroText` |
| Staff | CMS STRUCTURED `person` section "Staff" (CURATED): twelve cards, three across with the designation overline (`railThreeUp`), in CMS order, all unlinked |
| Column 4 | empty: the CMS sends no contacts |
| Band | `peopleBand(PATH)`: Faculty, Governing Council and NID Senate linked; four rows unlinked |

**Twelve people, not twenty-four.** nid.edu's page (`/people/administration.html`) lists the same
twelve the CMS sends, by name and slug. Each of its cards links the person's detail page twice,
from the portrait and from the name, so the page has 24 `detail/` links. That count was briefly
taken for 24 people. There is no gap in membership: what nid.edu has and the CMS does not is the
grouping and the order.

| nid.edu group, in nid.edu's order | People |
|---|---|
| General Administration | PS Pradeep, Samir More, Sanjay Pandit, Sejal Roy |
| Academic Administration | Rupesh Kumar Jindal, Dr AP Semwal, Sharath B |
| Accounts | Viral Rajyaguru, Sanjeev Kumar, Mukund Trivedi, Sagarkumar V Shah, Shailesh Khubchandani |

The CMS sends one flat section, CURATED but alphabetical by slug. The front end never buckets a
flat list (CLAUDE.md), so the page is one list in CMS order until the CMS sends the groups.
TODO(review), backend. nid.edu's cards show names only; the designations are the CMS's.

**The section title repeats the page's.** "Staff" under "Staff" renders: a section title is
mandatory (NID-CONTEXT §8, the CMS must refuse a section with no title), and `/programmes` already
renders its section "Programmes" the same way. With the groups, the group names would carry the
headings. TODO(review).

**The cards.** All twelve items send name, designation (`heroText`), and a 300px portrait with the
name as its alt; all twelve serve. No slug is in the faculty list (the CMS `faculty` document's 93
slugs, or the fixture's index), so every card is unlinked in both modes and takes no tab stop.
FIXTURE portraits are 288px copies at `public/people/faculty/<slug>.jpg`, made as Senate's were
(`sips -z 288 288` of the CMS file, which reproduces Senate's copy of Viral Rajyaguru byte for
byte): eleven new (252 KB), Viral Rajyaguru's reused. Three designation styles are in use
("Deputy Registrar - NID Gandhinagar Campus", "Deputy Registrar (Bengaluru Campus)", "Chief
Administrative Officer"). Rendered as sent; TODO(review), backend.

### What links now

| Where | Before | Now |
|---|---|---|
| `/people` rail, "Staff" (both modes) | unlinked row | link |
| Governing Council's and Senate's bands (both modes) | unlinked row | link |
| RTI's "On this website" index (both modes, §89) | withheld by the gate | link |
| The People menu row (FIXTURE) | already `/en/people/staff`, ungated (§34) | resolves, no HTML change |

The CMS footer has no Staff entry, and the LIVE People menu has no children (§95).

### Floors, requests

`documentSections.staff: 1`, `documentItems.staff: 11` (live 12, less §96's margin of one). One
document and no HEADs: **286 → 287 distinct**, fetched == distinct.

### R, A, C, E, Playwright

**R** (baseline `1f0bb14`). FIXTURE 367 of 388 files identical, LIVE (§73's and §77's rules) 925
of 946. In both, the fifteen changed files are `/people`'s four, Governing Council's four,
Senate's four and RTI's three, each changed only by the "Staff" row that now links; the other six
are Staff's own. Gate 69 → 69 FIXTURE, 77 → 77 LIVE: Staff's four unlinked band rows, and four
rows elsewhere that now link. LIVE 149s, floors 69/0, the guard clean (160 pages). The payload is
compared as one tree: a path reference (`$<row>:props:localeCookie`) resolves to the value it
dedupes, as an outlined row does to the value written inline (§77). Five pages unrelated to this
change (CEP, IDS, Programmes, Curriculum Objectives, ICIC) differ between the two LIVE builds only
in that form; their HTML is identical.

**C** (LIVE): `api=title,hero,intro(heroText),seo,publishedAt,section:people(12) ·
static=contacts(api empty),backNav,siblingBand · unused api sections: none · unlinked 4 rows`.

**E** (a mock CMS under `next dev`, deleted after):

| Mock | Result |
|---|---|
| `groupBy` on the section and a group on each item, in nid.edu's order | one list of twelve under "Staff", in the order sent: both fields ignored. **Needs code**: the API section type has no `groupBy`, `railItems` builds a flat list, and the grouped rail renders only from `groupedItems`, which the faculty and discipline paths fill. TODO, not built |
| Three STRUCTURED sections titled by group | "General Administration" renders (4 cards); the other two are logged as unused api sections. Needs no component code: two more fixture rail sections, bound with `nth` 2 and 3 |
| 24 items | twenty-four cards, no code change |

**Playwright** (FIXTURE, 1440 / 1024 / 768 / 390): cards per row 3,3,3,3 at 1440 and 2 × 6 below;
no horizontal overflow; the back link reads "People" when loaded directly. Tab order: the back
link, the band's three links, then the footer; the cards take none. Contacts: none on the page
(those in `main` are the footer's).

## 100. Alumni: a letter with a filled button, and Notable Alumni as AlumniCard

`/people/alumni` is a People child on the secondary template, read from the CMS's `alumni`
document (id 753, static). There is no board: the designer's brief is "a simple page with a link to
the registration form for alumni", so the form is the page's one filled button (B.Des's Apply, §70).

### The page

| Slot | Source |
|---|---|
| Title | CMS `title`, "Alumni". The menu and the `/people` rail say "Notable Alumni"; each keeps its own. TODO(designer) |
| Back link | BackNav "People" → `/people` (`backFallback="/people"`) |
| Hero | CMS hero[0], `people-alumni-hero.jpg`, with alt text: byte for byte `/people`'s photograph, the fourth People child to reuse it (§95, §96, §99). FIXTURE reuses `/people/hero-entrance.jpg`. TODO(review), AL5 |
| Standfirst | CMS `heroText`, "Registration notice for NID graduates." (`intro: "heroText"`: the first TEXT block would be "Dear Graduates,") |
| Alumni | CMS "Alumni": seven TEXT blocks, one paragraph each, unclamped; its one LINK block is the section's filled button, never in the prose (`linkBlocks`, `filledLinks`) |
| Notable Alumni | CMS STRUCTURED `person` section "Notable Alumni" (CURATED): one AlumniCard, Sujata Keshavan |
| Column 4 | the button only: the CMS sends no contacts |
| Band | `peopleBand(PATH)`: Faculty, Governing Council, NID Senate and Staff linked; three rows unlinked |

**The letter.** Blocks 1–5 come before the LINK block, 6–7 after it. The salutation, "Hope you are
doing well" and the signature read as an email; rendered as sent, TODO(review), editor. The
signature is one block with a single `\n` ("Sujitha Nair\nAssistant Registrar (…)"), which the
prose rules collapse to a space, so name and post render on one line (`format.ts` is unchanged;
AL6). nid.edu has "Kindly register at:" before the link; the CMS does not, and nothing is added.
The section title "Alumni" repeats the page's, as Staff's does (§99); AL7.

**The button.** `filledLinks="section-alumni-letter"`: a filled Cta, external, so a new tab and the
↗ icon. Placed by the template's free flow, as B.Des's Apply: column 4 of the letter's first row at
1440, column 1 under the letter at 1024 (the open item of §74), under the letter at 768 and 390.
The URL is the CMS's as sent, ending `/viewform`. Without `/viewform` (the brief's copy) it is a
404 ("the file you have requested does not exist"); with it, a browser lands on a Google sign-in
page (AL2). It is an external site link, not a file: no HEAD at build.

**Notable Alumni is AlumniCard,** not Senate's PersonCard. AlumniCard is Home's Notable Alumni tile
(§39), which shows this person and this sentence. The item's `heroText` is a 100-character bio, not
a role: PersonCard would set it as the overline, uppercase in `text/quaternary` (below AA by
design); AlumniCard sets it as a three-line bio in `text/tertiary`. The section is a fixture
`cards` section whose item hangs off `PAGE_ID.peopleAlumni`, which `CARD_KIND_BY_PARENT` maps to
`"alumni"`. Three new options on the STRUCTURED rule, all off by default, only this page sets them:

- **`unlinked`**: `toCards` keeps every item by its CMS slug and looks up no route. Without it an
  item with no route is dropped, and a person has no page under `/people/alumni`. Two lines, in
  place of a stand-in `slugUnderParent` path. Built: no `/people/alumni/<slug>` href in any HTML
  or payload (grep: 0 in every `.html` and `.rsc`, both modes; the only `/people/alumni/` strings
  in the build are Next's own module names for the route), and nothing registered in
  `BUILT_ROUTES` or `registerBuiltParams`. The FIXTURE portrait is at
  `public/people/faculty/sujata-keshavan.png` (the CMS's 352px PNG, byte for byte), beside the
  other person portraits (R1h): a first copy under `public/people/alumni/` was a URL inside this
  page's route, and the grep found it.
- **`whole`**: the CMS's list wins whole. A section sent with no items, or not sent, is dropped with
  its separator, never filled from the fixture: an editor who empties Notable Alumni means it. Log:
  `section:notable dropped (CMS sends 0 items)`. The per-unit fallback every other list keeps (§96)
  would show the fixture's card here, and no floor could catch it: `documentItems.alumni` counts
  both person sections, and Pride of NID's item meets it.
- **`requireTitle: "Notable Alumni"`**: the rule takes the matched section only under that title
  (exact, case-insensitive). The rule matches the first `person` section by orderIndex, so a
  document that loses Notable Alumni hands it Pride of NID: measured before the guard, the page
  rendered Dr. Lakshmi Murthy under "Pride of NID". With it the section is treated as absent and,
  with `whole`, dropped: `section:notable dropped (CMS sends no person section titled "Notable
  Alumni")`. A stand-in for a stable section key (AL4).

**Pride of NID** (the document's third section) is not rendered: it has a designed route of its own,
`/people/pride-of-nid` (§81's precedent). Logged by the adapter: `unused api sections: "Pride of
NID" (person)`.

**Notable Alumni from the CMS document, not the taxonomy.** The backend's direction is lists from
`/public/content-items?contentType=person&taxonomyTermSlug=…`. Today `notable-alumni` returns the
same one person as the curated section; `pride-of-nid` returns two, one of them the seed
`sample-notable-alumnus` (no alt text, a photo that 404s, AL3). The curated section costs no
request and holds no seed. No seed filter exists in `src/`: the seed reaches this page only if an
editor adds it to the curated section.

### The footer row, and `nid-alumni-data-registration`

The CMS's footer sends "NID Alumni Data Registration" (slug `nid-alumni-data-registration`,
orderIndex 5), and `getSiteChrome` dropped it: the slug had no route. That document (id 20) is a
stand-in for the notice `alumni` carries: one sentence, no form link, a hero and an IMAGE block with
no alt text whose files 404, and contacts (`alumni@nid.edu`, `+91 79 2662 9530`) nid.edu's page
does not list. `PATH_BY_CMS_SLUG` maps it to `/people/alumni` **for hrefs only**: the page reads
`alumni` and never fetches id 20 (the fetch ledger has no entry for it). Remove the line when the
backend retires the stand-in (AL1). The static footer's row (`footer-content.ts`, FIXTURE)
moves from the dead `/alumni/registration` to `/people/alumni` in the same change.

The rest of `footer-content.ts` is stale in FIXTURE, and is one backlog task, not this change:
`/integrated-design-services` (built: `/consulting/ids`), `/young-designers`
(`/study/young-designers`), `/pm-vidyalaxmi` (`/study/pm-vidyalaxmi`), `/right-to-information`
(`/regulatory/rti`); `/careers`, `/placements`, `/tenders`, `/privacy-policy`, `/terms`,
`/sitemap` unbuilt; and the contact `cmc@nid.edu`, where sitemap.json and nid.edu say `cmr@nid.edu`.

### What links now

| Where | Before | Now |
|---|---|---|
| The footer, every page with one (63 FIXTURE, 153 LIVE) | FIXTURE `/alumni/registration` (404); LIVE no row | "NID Alumni Data Registration" → `/people/alumni` |
| Home's Notable Alumni tile (both modes) | withheld by the gate | linked, with its hover arrow |
| `/people` rail, "Notable Alumni" (both modes) | unlinked row | link |
| Governing Council's, Senate's and Staff's bands (both modes) | unlinked row | link |
| The People menu row (FIXTURE) | already `/en/people/alumni`, ungated (§34) | resolves, no HTML change |

RTI's "On this website" index lists no alumni page. The LIVE People menu has no children (§95).

### Floors, requests

`documentSections.alumni: 3`, `documentItems.alumni: 1` (live 2 across both person sections, less
§96's margin of one), and `documentLinkBlocks.alumni: 1`, no margin: the form is the page's one
action, and a LIVE build without it fails. One document, no HEADs: **287 → 288 distinct**, fetched
== distinct.

### R, A, C, E, Playwright

**R** (baseline `7f4da94`, both built in scratch copies outside the repo; build id, chunk and media
names normalised, the payload resolved as one tree, the DOM compared with scripts removed). The
intended footer edit is applied to one side: in FIXTURE the baseline's `/alumni/registration`
becomes `/people/alumni`; in LIVE the new row (React key `api.footer.primary.20`) is removed from
the new build's output. Then FIXTURE **368 of 388** files identical, LIVE **926 of 946**. In both,
the 20 that differ are Home's, `/people`'s, Governing Council's, Senate's and Staff's four files
each, each changed only by one href to `/en/people/alumni`: Home's tile gains its link and hover
arrow, the rail and band rows become links. Gate 69 → 67 FIXTURE, 77 → 75 LIVE (+3 this page's
unlinked band rows, −5 rows that now link). LIVE 147s (baseline 147s), floors 72/0, the guard clean.

**A** (FIXTURE): title "Alumni"; back link "People"; the hero (1038 × 472 at 1440); the standfirst;
seven paragraphs; the button (new tab, ↗); Notable Alumni with one card; no Pride of NID; the band.

**C** (LIVE): `api=title,hero,intro(heroText),seo,publishedAt,section:letter + 1 link
block,section:notable(1) · static=contacts(api empty),backNav,siblingBand · unused api sections:
"Pride of NID" (person) · unlinked 0 cards, unlinked 3 rows`. The card's portrait is the CMS's file.

**E** (a proxy CMS under `next dev`: the real CMS with `/public/content/alumni` altered, deleted
after). Its host is not the media host, so heroes and portraits were refused in the mocks; that is
the proxy, not the page.

| Mock | Result |
|---|---|
| No LINK block | `FLOOR NOT MET — document alumni: LINK blocks: expected at least 1, got 0`: **a LIVE build fails**. Under `next dev` the floor only logs, and the button is the fixture's copy of the same URL (`linkBlocks` keeps the fixture's links when the CMS sends none, §74). The letter stays |
| Notable Alumni with 0 items | the section and its separator go; `section:notable dropped (CMS sends 0 items)`; no floor fails (Pride of NID's item meets the item floor), so a LIVE build ships the page without it, as intended |
| Notable Alumni section removed | the section goes; `section:notable dropped (CMS sends no person section titled "Notable Alumni")`; Pride of NID logged unused, not rendered. The section floor fails a LIVE build (2 of 3) |
| Three notable alumni | three cards, three across in columns 2–4 at 1440, stacked at 390; no code change |

**Playwright** (FIXTURE and LIVE, 1440 / 1024 / 768 / 390): the button at column 4 (x 1086, the
letter's top) at 1440, column 1 below the letter at 1024 and 768, full width at 390; `target=_blank`,
`rel="noopener noreferrer"`, the ↗ icon at every width. Hover deepens the fill to `accent-strong`.
Keyboard focus draws a 2px `accent/primary` ring, offset 2px; it fades in over 150ms, because the
Cta's `transition-colors` includes `outline-color` (every Cta on the site). The card is a 330 / 309 /
350 / 358px square at column 2, 2, 1 and full width, and takes no tab stop. No horizontal overflow.
Tab order: the back link ("People" when loaded directly), the form, the band's four links, the
footer. Contacts: none on the page (those in `main` are the footer's).

### Backend asks

- **AL1** Retire `nid-alumni-data-registration` (id 20), or point the footer's nav item at `alumni`.
- **AL2** The Alumni Registration Form needs a Google sign-in. Intended? An alumnus without a
  Google account cannot register.
- **AL3** Remove the seed `sample-notable-alumnus` from the `pride-of-nid` taxonomy.
- **AL4** A stable key on sections: both person sections are matched by order (here guarded by title).
- **AL5** `people-alumni-hero.jpg` is `/people`'s photograph again, and its alt names the page.
- **AL6** The signature's line break: two TEXT blocks would keep name and post on two lines.
- **AL7** Section 1's title "Alumni" repeats the page title.

Known limitations: the button's placement at 1024 follows the template's free flow (§74's open
item). `next dev` shows the fixture's form link if the CMS drops it; only the LIVE floor stops it
shipping. The title guard is exact: an editor who renames the section drops it, loudly.

## 101. Careers: a footer page, a fixture-held caution, and openings when the CMS sends them

`/careers` is the first page from sitemap.json's "12 Miscellaneous": no parent page, no band, no
board. It is the secondary template through a thin route, read from the CMS's `careers` document
(id 17, static). The CMS footer's "Careers" row already pointed at `/en/careers` (the slug was in
`PATH_BY_CMS_SLUG`; footer links are not gated) and 404ed on every page; it now resolves, with no
HTML change.

### The page

| Slot | Source |
|---|---|
| Title | CMS `title` |
| Back link | BackNav, the visitor's previous page, else "Home" → `/` (`backFallback="/"`, `HOME_NAV`) |
| Hero | none, the closed-up state: the CMS's `careers-hero.jpg` has no alt text and its file 404s (CR5) |
| Standfirst | CMS `heroText` (`intro: "heroText"`; About is claimed by its rule) |
| About | CMS "About", its one TEXT block; the page contacts in column 4 (the template rule). Its IMAGE block (`careers-about.jpg`) has no alt text and 404s: `dropped 1 IMAGE block` |
| Important | **fixture-held**: nid.edu's caution, verbatim, its "Important:" lead as the title and its three paragraphs as written. TODO(review), "nid.edu, not in the CMS" (CR3) |
| Current Openings | the CMS's LINK blocks in a section so titled, a list of documents (§76); today none, so no section and no separator |
| Column 4 | CMS contacts: "Contact" `careers@nid.edu`, "Contact" `+91 79 2662 9500` (one dialable number, so `tel:+917926629500`) |
| Band | none: Miscellaneous has no landing. The band and its separator render only with siblings, so the page ends last section › one rule › footer |

**Order: About, Important, then openings.** About first keeps the CMS's text and the contacts
together (the template gives page contacts to the first text section); the caution sits directly
above the openings it governs.

**The caution stands down by title.** `"section-careers-important": { textTitle: "Important" }`:
while the CMS sends no section so titled, the fixture's text renders in both modes, logged
`static=section:important(no api section titled "Important")`. A CMS section titled "Important"
replaces it, so the caution renders once. Sent under any other title, the CMS's section is logged
as unused and not rendered, and the fixture's still shows once.

**The contact conflict.** `careers@nid.edu` is the CMS's, and appears in no other CMS document (all
44 static documents, `/public/contact-details` and `/public/site-config` searched) or anywhere in
the repo. nid.edu's career page says "General Administration, recruitment@nid.edu", which is in no
CMS document. The CMS's renders, TODO(review) (CR2). Neither mailbox could be verified.

**No openings in the fixture,** in either mode: they expire, and a stale vacancy misleads
applicants. The CMS has a `job` content type with two items, `asst-prof-textile` and
`asst-registrar-administration`. Both are seeds: published 21 Sep 03:18 (the seed batch), their
`applicationLink`s (`https://nid.edu/careers/apply/<slug>`) and thumbnails 404, and nid.edu's
career page lists no openings. They are never fetched or rendered, and no jobs renderer is built
(CR1). Openings arrive in the shape that needs no code (CR4): a SPECIFIC section titled "Current
Openings", one LINK block per opening, its text the label as it should read (title, advert number,
closing date), and either a `url` or the advert PDF as `media`. The fixture's section is empty on
purpose, and the gate removes an emptied list with its separator. A closed opening is the editor
removing its block and a rebuild: a static build cannot reliably hide a date that passes between
deploys. There is no floor on openings: none is a valid state.

**The back link can name Careers.** `UNLISTED_PAGES` (`nav-content.ts`) gains Careers, as the
landings before it: a footer row is reached from every page, and without it a visitor going Careers
› IDS would see "Consulting & Entrepreneurship" in IDS's back link. Measured: it reads "Careers".

### Floors, requests

`documentSections.careers: 1` (About). One document, and no HEADs (the hero is refused before any
request; there are no files): **288 → 289 distinct**, fetched == distinct, the only new URL
`/public/content/careers`. No `job` item is fetched.

### R, A, C, E, Playwright

**R** (baseline `47c1190`, both built in scratch copies; §100's normalisation). FIXTURE **394 of
394** existing files identical, LIVE **952 of 952**; the six new files are this page's. The one
other change is a client chunk renamed (the route-title table, which now holds `/careers`); chunk
names are normalised, and no payload or DOM differs. The footer's "Careers" row is byte-identical.
Gate 67 → 67 FIXTURE, 75 → 75 LIVE. LIVE 143s (baseline 145s), floors 73/0, the guard clean.

**A** (FIXTURE): title; back link "Home" (loaded directly); no hero; the standfirst; About with the
contacts; Important; no band. The page ends About › rule › Important › rule › footer at every width
(the rules are hidden on phones, as everywhere).

**C** (LIVE): `api=title,intro(heroText),contacts(2 contacts),seo,publishedAt,section:about ·
static=hero(media rejected: no altText),section:important(no api section titled
"Important"),section:openings(no api section titled "Current Openings"),backNav · section:about:
dropped 1 IMAGE block · unused api sections: none`.

**E** (a proxy CMS under `next dev`, altering only `/public/content/careers`, deleted after):

| Mock | Result |
|---|---|
| "Current Openings" with two LINK blocks, a url then a PDF | two rows in CMS order, new tab; ↗ on the url, the file glyph and ↗ on the PDF; one HEAD for the PDF per render, never a GET. Logged `section:openings(2 link blocks)` |
| The same, the PDF 404ing | the PDF's row is dropped, `dropped 1 CMS file that 404 (…)`, one row remains |
| No "Current Openings" | no section and no separator: About › rule › Important › rule › footer |
| A CMS section titled "Important" | its text replaces the fixture's; the caution renders once |
| The caution under another title ("Beware of Fraud") | logged `unused api sections: "Beware of Fraud" (SPECIFIC)`, not rendered; the fixture's caution once |

**Playwright** (FIXTURE and LIVE, 1440 / 1024 / 768 / 390): the contacts in column 4 beside About's
body at 1440 (x 1086); at 1024 in column 1 under the body, the template's free flow (§74's open
item); full width under it at 768 and 390. The caution's measure is the body's: about 75 characters
a line at 1440 and 1024 (684 and 643px), about 90 at 768 (720px), about 45 at 390. No horizontal
overflow. Tab order: the back link, the two contacts, the footer. Contacts: `careers@nid.edu` once
and `+91 79 2662 9500` once on the page; the FIXTURE footer adds its own `tel:+917926629500`, the
LIVE footer none (it drops the CMS's two-number value, §80).

### Backend asks

- **CR1** Unpublish the two `job` seeds (`asst-prof-textile`, `asst-registrar-administration`):
  their apply links and images 404.
- **CR2** Confirm the recruitment email: the CMS's `careers@nid.edu` or nid.edu's `recruitment@nid.edu`.
- **CR3** The fraud caution as a section titled "Important" on `careers`.
- **CR4** Openings as LINK blocks in a "Current Openings" section, one per opening (url or advert
  PDF), removed when they close.
- **CR5** The hero, the About IMAGE block and the thumbnail are seed placeholders: no alt text, files 404.

Known limitations: at 1024 the contacts fall below About's body (free flow). A closed opening stays
up until the editor removes it and the site rebuilds.

## 102. Tenders: Careers' shape, notices from the CMS only, and a launch blocker

**Launch blocker until TN3 lands: Tenders has no notices until the backend serves them.** nid.edu's
tender page showed a live notice on 23 Oct 2026 (a structural consultancy for the Gandhinagar indoor
sports centre, NIT NID/NIQ/07G/26-27, closing 04 Nov 2026 at 17:00); this page shows none. It
cannot replace nid.edu's until the CMS sends notices.

`/tenders` is the second Miscellaneous page, Careers' shape (§101, R1i): the secondary template
through a thin route, read from the CMS's `tenders` document (id 21, static), no parent, no band,
no board. The CMS footer's "Tenders" row already pointed at `/en/tenders` and 404ed on every page;
it now resolves, with no HTML change.

### The page

| Slot | Source |
|---|---|
| Title | CMS `title` |
| Back link | BackNav, the visitor's previous page, else "Home" → `/` |
| Hero | none, the closed-up state: `tenders-hero.jpg` has no alt text and 404s (TN6) |
| Standfirst | CMS `heroText` (the SEO description is the same sentence) |
| About | CMS "About", its TEXT block; its LINK blocks its links (`linkBlocks`), so a CPPP link the CMS sends renders above the contacts (TN5). Its IMAGE block (`tenders-about.jpg`) has no alt text and 404s: `dropped 1 IMAGE block` |
| Current Tenders | the CMS's LINK blocks in a section so titled, one per notice document, a list of documents (§76), Careers' openings shape (CR4); today none, so no section and no separator |
| Column 4 | CMS contacts: "Contact" `procurement@nid.edu`, "Contact" `+91 79 2662 9540` (`tel:+917926629540`) |
| Band | none; the page ends About › one rule › footer |

**No notice, date, reference number, CPPP link or `admin@nid.edu` is in the fixture**, in either
mode. Notices close within days, and a stale tender on a government site misleads bidders. On 23 Oct
nid.edu's own page carried the two notices of 6 Oct (an energy audit, closed 12 Oct, and electrical
poles, closed 8 Oct) inside HTML comments: its editors unpublish a closed notice by hand. The front
end does not filter by date: a static build's "today" is the build date, not the visit.

**The notice shape (TN3)** needs no code. One LINK block per document in a SPECIFIC section titled
"Current Tenders"; the block's text is the label as it should read, naming the notice, its
reference and its closing time ("Appointment of Structural Engineering Consultancy firm… — NIT
NID/NIQ/07G/26-27, closes 04 Nov 2026, 17:00 — NIQ"), and the file as `media` (or a `url`). A
notice with a corrigendum is two rows, each naming its notice. Rows are not grouped per notice:
NoticesSection (§73) draws a title over a date with no link and has no CMS path, and a `links`
section per notice has no body slot and needs a fixture section per notice. Grouping is for the
day notices arrive as `regulatory_document` records (TN7), which needs an adapter.

**`amc-tender` is a seed,** as Careers' jobs were: `regulatory_document` id 66, category "Tender",
reference NID/AMC/2025-26/01, published in the 21 Sep 03:18 seed batch, no dates, no files, a
thumbnail that 404s, and never on nid.edu. `nid-act-2014` (id 65) is the same pattern. Neither is
fetched: the page reads only its document (TN1). `content-items` filters by tag, not by `detail`
fields, and `taxonomyTermSlug=tender` answers 404 "Unknown taxonomy term".

**The contact conflict.** `procurement@nid.edu` and `+91 79 2662 9540` are the CMS's and appear in
no other CMS document (all 44 static documents, `contact-details`, `site-config`) or the repo.
nid.edu says "General Administration, NID Ahmedabad, admin@nid.edu", with no phone, and that is in
no CMS document. The CMS's render, TODO(review) (TN2).

**CPPP.** `https://eprocure.gov.in/cppp/` answers 200 ("Central Public Procurement Portal"); there
is no stable per-organisation deep link. It renders only when the CMS sends it, as a LINK block in
About (TN5). It is a site, not a file: no HEAD.

### Every CMS change reaches the site at the next build (TN4, site-wide)

The site is static (CLAUDE.md, "Rendering"). A change in the CMS (a new page, a fixed typo, an
unpublished record) reaches visitors only when the site next builds, which today is the next push
to main. This is true of every page, not only this one. Tenders is where it matters most: a notice
unpublished at its closing time stays on the site until an unrelated deploy. Backend ask: publishing
or unpublishing in the CMS triggers a rebuild (a Vercel deploy hook).

### Floors, requests

`documentSections.tenders: 1` (About). No floor on notices: none is a valid state. One document, no
HEADs (the hero is refused before any request): **289 → 290 distinct**, fetched == distinct, the only
new URL `/public/content/tenders`. No `amc-tender` or `regulatory_document` request.

### R, A, C, E, Playwright

**R** (baseline `f8a1117`, both built in scratch copies; §100's normalisation). FIXTURE **400 of
400** existing files identical, LIVE **958 of 958**; the six new files are this page's. One client
chunk is renamed: the route-title table, which now holds `/tenders` (`UNLISTED_PAGES`). The footer's
"Tenders" row is byte-identical in all four builds. Gate 67 → 67 FIXTURE, 75 → 75 LIVE. LIVE 148s
(baseline 162s), floors 74/0, the guard clean.

**A** (FIXTURE): title; back link "Home" (loaded directly); no hero; the standfirst; About with the
contacts in column 4; no band. The page is About › rule › footer at every width (the rule hidden on
phones, as everywhere).

**C** (LIVE): `api=title,intro(heroText),contacts(2 contacts),seo,publishedAt,section:about ·
static=hero(media rejected: no altText),section:current(no api section titled "Current
Tenders"),backNav · section:about: dropped 1 IMAGE block · unused api sections: none`.

**E** (a proxy CMS under `next dev`, altering only `/public/content/tenders`, deleted after):

| Mock | Result |
|---|---|
| "Current Tenders": a notice's NIQ and Corrigendum (PDFs), then a url | three rows in CMS order, new tab, ↗ on all, the file glyph on the two PDFs; one HEAD per PDF per render, none for the url. Logged `section:current(3 link blocks)` |
| The same, the Corrigendum 404ing | that row dropped, `dropped 1 CMS file that 404 (…)`; the NIQ and the url remain |
| Real-length labels (169 and 179 characters) | wrap cleanly: 3 lines at 1440 and 768, 4 at 1024, 6 and 7 at 390; no overflow; the file glyph and ↗ centred together on the row (LinkStack's rule) |
| No "Current Tenders" | no section and no separator: About › rule › footer |
| About with a CPPP LINK block | About's link, above the contacts: column 4 at 1440, column 1 under the body at 1024 (free flow, §74's open item), full width under it at 768 and 390; new tab, ↗, no HEAD |

**Playwright** (FIXTURE and LIVE, 1440 / 1024 / 768 / 390): contacts in column 4 at 1440 (x 1086),
under About's body below that; no horizontal overflow. Tab order: the back link, the two contacts,
the footer. The back link reads "Home" loaded directly, and "Tenders" on IDS reached from Tenders'
footer. Contacts: `procurement@nid.edu` once and `+91 79 2662 9540` once on the page; the footer
lists neither.

### Backend asks

- **TN1** Unpublish the `amc-tender` seed (and `nid-act-2014`, the same pattern).
- **TN2** Confirm the tenders contact: the CMS's `procurement@nid.edu` / `+91 79 2662 9540`, or nid.edu's `admin@nid.edu`.
- **TN3** Notices on `tenders` as a "Current Tenders" section, one LINK block per document, its
  label naming the notice, reference and closing time, the PDF as `media` (or a `url`); removed when
  the notice closes. **A launch blocker.**
- **TN4** Publishing or unpublishing in the CMS triggers a site rebuild (site-wide, above).
- **TN5** CPPP as a LINK block in About: `https://eprocure.gov.in/cppp/`.
- **TN6** The hero, the About IMAGE block and the thumbnail are seed placeholders: no alt text, files 404.
- **TN7** (later) Notices as `regulatory_document` records: a closing date-time, documents as labelled
  files with their dates, a "tender" tag, and `detail` in list responses (§81).

Known limitations: no notices until TN3 (the launch blocker); rows are not grouped by notice; at
1024 the contacts and a CPPP link fall below About's body (free flow).

## 103. Centre for Teaching and Learning: the first fixture-only page, and how it becomes CMS-first

> **CMS-owned since §194 (16 Dec 2026).** CTL1 landed in the heroText shape below: `intro:
> "heroText"`, "About" whole, plus `appendText`. The fixture is the FIXTURE build's. CTL2 (the menu
> item) is still open, so the band stays the Programmes menu section's (§187).

`/programmes/ctl` is a Programmes child on the secondary template with **no CMS document**. It is
the first page served by a `FIXTURES` entry with no `PAGE_CONFIG`: getPage makes no request, the
page is its fixture in both modes, and no `[cms]` line is printed. Re-probed 23 Oct 2026: no
document at `centre-for-teaching-and-learning`, `ctl`, `teaching-and-learning`,
`center-for-teaching-and-learning`, `centre-for-teaching-learning` or `academics`, and no CTL
record in any of the CMS's 22 content types.

**Placement (decided 7 Oct 2026, the user):** under Programmes, in the Programmes menu, after
Faculty Development Programme; sitemap.json §03 gains the child (with a `note`) and the menu entry,
by hand. TODO(designer): not in the Figma architecture. The `/programmes` rail is unchanged: it is
the programmes themselves, and Curriculum Objectives is not in it either.

### The page

| Slot | Source |
|---|---|
| Title | "Centre for Teaching and Learning", nid.edu's h1 (2 lines at 1440, 1024 and 390, 1 at 768) |
| Back link | BackNav, else "Programmes" → `/programmes` (`programmeDerived`) |
| Hero | none: nid.edu's page has no photograph |
| Standfirst | nid.edu ¶1, whole (75 words) |
| About | nid.edu ¶2–¶4, whole, clamped at 8 lines behind "See more". "About" is our title; nid.edu has no section heading. TODO(review) |
| Column 4 | `teachinglearning@nid.edu`; `+91 79 2662 9500` (`tel:+917926629500`) |
| Band | "More in Programmes", `programmesBand(path)`: five rows (B.Des, M.Des, Ph.D, FDP, International); Industry & Online is unbuilt and dropped, as on Curriculum Objectives |

**The text is nid.edu's, verbatim, and its `<p>` elements decide the breaks.** The content pack
(`CONTENT-NIDEDU-ACADEMICS-LABS.md`) has the same 320 words in the same order, but splits them into
seven paragraphs that do not come from the markup: live ¶2 is one unbroken `<p>` (no `<br>`,
`white-space: normal`, 270px tall at 1440), and the pack also moved "At CTL in NID Ahmedabad…" from
the end of ¶1 to the start of its ¶2. The only other `<br>` is a trailing `<br>&nbsp;` closing ¶4, a
spacing leftover. For every page the pack covers: the pack is for words, nid.edu's markup decides
paragraph breaks. "@ Connect," opens ¶4; it is not a heading. TODO(review), editor, each kept as
written: "Bangalore" (the site says Bengaluru), "campuses- Ahmedabad", "teaching- learning",
"reflect-share- critique", "vis a vis" (twice), "FLGs/SIGs- Faculty Learning Groups/ Subject Interest
Groups", "COPs- Communities of Practice". The sidebar's NID Press book excerpt (I.S. Mathur's book,
twice) is not CTL's and is left out.

**The phone is regrouped.** nid.edu writes "+91 79 26629 500": the same number as "+91 79 2662 9500",
grouped differently (nid.edu's own footer writes it the standard way). It renders as the site
writes it, `+91 79 2662 9500`, dialling `tel:+917926629500`. The email renders plainly (nid.edu
obfuscates it as `teachinglearning[at]nid[dot]edu`).

**The standfirst is long, and stays whole for now (open, not a fault).** ¶1 is 75 words: 7 lines
at 1440 and 1024, 6 at 768, 12 at 390, where the standfirst's own phone clamp shows 7 behind "See
more". That is one over a rough threshold of six at 1440, and it is nid.edu's ¶1, whole. Not
clamped at 1440: a new clamp on the shared standfirst for one page is not worth it. The way out is
the CMS's: CTL1 asks for a one-sentence `heroText` the editor writes (we do not), which becomes the
standfirst, with ¶1 opening About (below).

### The way in from LIVE: one link of our own on FDP

In a LIVE build the header menu is the CMS's, whole, and its Programmes item has no children, so
the menu row shows in FIXTURE only; no rail, band or footer row lists CTL. FDP's About therefore
carries a page link, "Centre for Teaching and Learning", in its column 4 (`programme-fdp.ts`). It
survives LIVE because FDP's About rule (`afterIntro`, no `linkBlocks`) keeps the fixture's page
links. TODO(review): nid.edu's FDP page has no such link; it is ours, because a production page with
no way in is worse than one link on a closely related page. **Choice point:** once CTL2 gives the
LIVE menu the row, keep it or remove it.

### How it becomes CMS-first

The day `centre-for-teaching-and-learning` exists (CTL1), the page becomes CMS-first with a
`PAGE_CONFIG` entry, the slug in `PATH_BY_CMS_SLUG`, and a section floor *(no floor since §126)*. Step 0 of that day checks
which shape the document came in:

```ts
// PATH_BY_CMS_SLUG (pages.ts), and CMS_FLOORS.documentSections (cms-floors.ts), in both shapes
"centre-for-teaching-and-learning": "/programmes/ctl",
"centre-for-teaching-and-learning": 1,

// PAGE_CONFIG (getPage.ts), the document WITH a heroText (the ask): the editor's one-sentence
// summary is the standfirst, and About takes ¶1–¶4, still clamped at 8 lines by the route.
"/programmes/ctl": {
  slug: "centre-for-teaching-and-learning",
  intro: "heroText",
  sections: { "section-ctl-about": { textTitle: "About" } },
},

// PAGE_CONFIG, the document WITHOUT a heroText: FDP's pattern, rehearsed below. Block 1 (¶1) is
// the standfirst, blocks 2–4 About.
"/programmes/ctl": {
  slug: "centre-for-teaching-and-learning",
  sections: { "section-ctl-about": { textTitle: "About", afterIntro: true } },
},
```

With a heroText, the fixture takes the same shape the same day (the summary as `intro`, ¶1–¶4 as
About), so FIXTURE and LIVE stay alike. The heroText variant is not rehearsed: it is the CMS's
`heroText` path every footer page already uses (§101, §102).

**Rehearsed (E1), the variant without a heroText.** A scratch copy with those lines, against a proxy CMS serving the CTL1 document
(one "About" section, ¶1–¶4 as TEXT blocks, the two contacts), and the fixture-only copy against the
same proxy, both built LIVE: **970 of 970 files identical**, and the CMS-first build fetches exactly
one more URL, the document. Contacts come from the CMS (`contacts(2 contacts)`, §94) and each
appears once. The first rehearsal differed by one byte: the fixture's About held ¶4's two "&" raw,
while the adapter's `richParagraphs` writes the body string with `&amp;` (Prose decodes it, so the
DOM was already identical; the payload was not). The fixture now builds its body with the adapter's
own rules, `joinBlocks(paragraphs.map((p) => richParagraphs(p).text)).body`, as the People fixtures
do (R1g). A fixture-only page's prose should always be built that way.

### Floors, requests

None until the document exists. **290 → 290 distinct**: the page makes no request.

### R, A, C, E, Playwright

**R** (baseline `e181ddf`, both built in scratch copies; §100's normalisation). FIXTURE: 265 of 406
existing files differ, every one by the menu's new row in the payload (`{ href: "/programmes/ctl",
label: "Centre for Teaching and Learning" }`); with that object removed, **402 of 406** are
identical, and the four that differ are FDP's, by its new link. LIVE (the menu is the CMS's): **960
of 964** identical, the four FDP's. One client chunk is renamed in both: the menu and its
route-title table, which now hold `/programmes/ctl`. Gate 67 → 68 FIXTURE, 75 → 76 LIVE: CTL's band
drops Industry & Online. LIVE 151s (baseline 147s), floors 74/0, the guard clean.

**A** (FIXTURE): the title (2 lines) beside the back link "Programmes" at 1440; no hero; the
standfirst; About clamped, "See more" expanding it (`aria-expanded`, "See less") with ¶4 opening
"@ Connect,"; the contacts in column 4 at 1440 (x 1086), under About below that; the band's five
rows; the menu's Programmes section with the row after Faculty Development Programme.

**C** (LIVE): no `[cms]` line for the page; `[routes] /programmes/ctl: /programmes/industry-online ×1`
(the band row the gate drops). No request.

**E**: E1 above. The menu row is the only way in at FIXTURE besides FDP's link, and the page builds
without either: nothing else links it.

**Playwright** (FIXTURE and LIVE, 1440 / 1024 / 768 / 390): no horizontal overflow. Tab order: the
back link, About's "See more" (and the standfirst's at 390), the two contacts, the band. The back
link reads "Programmes" loaded directly; on CTL reached from FDP's link it reads "Faculty
Development Programme"; on Ph.D reached from CTL's band it reads "Centre for Teaching and Learning".
Contacts: `teachinglearning@nid.edu` once and `+91 79 2662 9500` once on the page; the FIXTURE
footer adds its own `tel:+917926629500`, the LIVE footer none (§80).

### Backend asks

- **CTL1** Create document `centre-for-teaching-and-learning`: title "Centre for Teaching and
  Learning"; a `heroText`, a one-sentence summary the editor writes (the standfirst; ¶1 runs to 7
  lines at 1440); one section "About" with nid.edu's four paragraphs as TEXT blocks, verbatim;
  contacts EMAIL `teachinglearning@nid.edu`, PHONE `+91 79 2662 9500`.
- **CTL2** A nav item "Centre for Teaching and Learning" under Programmes (slug
  `centre-for-teaching-and-learning`), so the LIVE menu has the row.
- **CTL3** (editor) The source's spellings above, and "Bangalore", once the document exists.

## 104. Resources and its 18 labs: CMS-first lab pages, nid.edu's groups, one route

> **Since §195 (16 Dec 2026) the landing is CMS-owned and the groups are the CMS's**: the
> `resources` document's lab lists replace `LAB_GROUPS` in LIVE (the landing, every lab's band and
> its heading, the Sitemap's lab order), and `LAB_GROUPS` is the FIXTURE build's, in
> `fixtures/resources.ts`. Since §196 a lab's Faculty row is its document's `facts` in LIVE. What
> follows on grouping and the Faculty row describes the FIXTURE build, and LIVE before then.

`/programmes/resources` and `/programmes/resources/[slug]` (18 pages) are Programmes children on
the secondary template. **Placement (decided 7 Oct 2026, the user):** under Programmes, in the
Programmes menu after Centre for Teaching and Learning, with all 18 lab pages built here (not
linked out to nid.edu); sitemap.json §03 gains the child and the menu entry, by hand.
TODO(designer): not in the Figma architecture.

**Launch blocker for this section: RS7.** In a LIVE build the menu is the CMS's, with no Resources
row, and nothing else links the landing: the menu row shows in FIXTURE only. The `/programmes`
landing has two fixture-held places outside its rail (Curriculum Objectives' "Read more", and the
programme cards' section), and neither is about Resources, so no link was added there; the rail
itself feeds every "More in Programmes" band. Until the CMS nav item lands, Resources is reachable
in production by URL only.

### The CMS

The labs are the CMS's 20 `lab_and_facilities` items (re-probed 23 Oct 2026, unchanged since 7 Oct):
18 real labs (ids 872–889, published 21 Sep 03:25–03:26) and two seeds, `photography-studio` and
`wood-workshop` (ids 31–32, the 03:18 seed batch: no template, generic text, "Contact" labels with
no person, heroes with no alt text). Each lab document carries nid.edu's title, one hero (the
card photo, alt = the lab's name), contacts and one "About" section of TEXT blocks. Neither the
list nor any document says which design faculty a lab belongs to, and the list has no order: the
six `academic_faculty` documents carry an email and a short name and reference no lab.

**Against nid.edu** (all 18 live pages, by legacy id): the words are the same as the CMS's and the
content pack's, every lab. Titles match. Where they differ, the CMS wins:

- Ceramic and Glass: the CMS splits one live paragraph at a single `<br>` (7 blocks for 6 `<p>`s).
- AV Lab: nid.edu's first sub-heading, "Objective", is an `<h3>`; in the CMS it is a plain TEXT
  block (its second, "AV-Lab Utilization", is `<strong>`) (RS5).
- Phones: the CMS writes "ext. 125" where nid.edu writes "Ext: 125".
- Clay Studio's list is nid.edu's `<li>`s as "- " TEXT blocks; it renders as a `<ul>` (§68's rule).
- Other single `<br>`s are trailing `<br>&nbsp;` spacing, and one mid-sentence wrap on Design
  Vision Centre the CMS joined.

### The build set, the routes, and getPage

**A lab's route is its CMS slug** under `/programmes/resources`: one rule, no table, so a lab the
CMS adds builds with no code change. "skill-development-lab-nid-bangalore" beside
"av-lab-nid-bengaluru" is the CMS's naming. `LEGACY_LAB_IDS` (`resources.ts`) maps nid.edu's lab
ids (`academics/resource/<id>.html`) to these slugs, for the Academics redirects.

**The labs that build are the CMS list less `WITHHELD_LABS`** (`photography-studio`,
`wood-workshop`), named, never guessed by publish date (TODO(review), RS1). `labIndex()`
(`getResources.ts`) reads the list once per build process, registers the slugs with the route
gate (getPage awaits it, as `facultyIndex`), and is `generateStaticParams`. FIXTURE: the fixture's
18. A lab no group names builds, and is listed last under Other Resources, logged
`[cms] /programmes/resources: <slug> has no group, listed under Other Resources`.

**getPage takes a lab path with two fallbacks and no per-lab entry:** `FIXTURES[path] ??
resourcesFixture(path)` (the landing, built from the list; a lab's fixture copy, or, for a lab the
CMS added since, an empty page its document fills) and `PAGE_CONFIG[path] ?? labConfig(path)` (one
rule for every lab document). After the merge, `withLabParts` adds a lab's Faculty row and its band
from the list. A lab's page id is `page-lab-<slug>` (`labPageId`), which `pathOf` resolves, so a
`Link` can name a lab no `PAGE_ID` lists. Fixtures: one module (`fixtures/resources.ts`), the 18
labs generated from the CMS documents, bodies built with `joinBlocks`/`richParagraphs` (§103).
FIXTURE heroes are JPEG copies of the CMS's PNGs at the same pixel size (1.4 MB for 15).

### A lab page: one rule

| Slot | Source |
|---|---|
| Title | CMS `title` |
| Back link | BackNav, else "Resources" → `/programmes/resources` |
| Hero | CMS hero[0], whole (`wholeHero`): none sent, none shown; three refused by id (below) |
| Standfirst | **none** |
| Key info | "Faculty" → the group's faculty (none for Other Resources), then one row per named person, the CMS's label ("Lab contact") and the name |
| About | every TEXT block, whole, clamped at 8 lines; `<strong>`-only blocks are bold lines inside it; "- " runs are lists |
| Column 4 | the CMS's email and phone, whole (`nameRow`) |
| Band | "More in <group>": the other labs of its group (`siblingParent`); IT Integrated has one row |

**No standfirst.** The CMS's `heroText` is an auto-excerpt of About's block 1: identical to it on 7
labs, the same text cut at ~280 characters and ending "…" on 10, and "Objective" on AV Lab. As a
standfirst it would show a truncated sentence that About then repeats; block 1 as the standfirst
(FDP's pattern) would empty About on the three one-block labs (Toy and Game, Skill Lab Bengaluru,
Apparel), and the template's page contacts only attach to a section that renders. So About takes
every block, and heroText is logged `dropped heroText`. When RS4 brings a real one-sentence
heroText, the labs switch to `intro: "heroText"`, CTL's way (§103).

**`namedContacts: "nameRow"`**, new, off by default: one key-info row per named person, labelled
with the CMS's own label; the contacts stay the page's (column 4). RTI's `keyInfo` mode moves the
person's contacts into the rail and replaces the key info wholesale, which would drop the Faculty
row. With `nameRow` the CMS's contacts are whole, empty included: a lab document that sends none
has no name row and no column 4, never the fixture's. Two labs send no `personName`: Dyeing
("Coordinator") and Skill Lab Bengaluru (its label "Skill Development Lab, NI", truncated as
nid.edu's own sidebar shows it, RS8); they have no name row. Every phone format links:
`+91 79-26629708` → `tel:+917926629708`, `+91 79 23265 724` → `tel:+917923265724`,
`+91 80 29723276 ext. 106` → `tel:+918029723276;ext=106` (§79's extension rule).

**`wholeHero`**, new, off by default: the CMS's heroes are the page's, whole; a document that sends
none, or only refused ones, shows none rather than the fixture's copy. Added for E5 below, where a
lab whose document drops its hero kept the fixture's photo by the per-unit fallback.

**Three heroes are refused by media id** (`REFUSED_LAB_HEROES`, §77): the card PNGs under 400px
wide, which the 1038px crop at 1440 enlarges past legibility (AV Lab's 225px reads as blocks):
`cmuaoouw300007bpdy9eodj2p` (AV Lab, 225 × 168), `cmuaoo7eh000020pdvegir163` (Physical Computing,
369 × 277), `cmuaon0vl0000rlpd1qhjeipt` (IT Centre, 393 × 295). Those pages close up; a new upload
has a new id and shows with no code change (RS6). The other 15 render: 546–1600px wide, soft at
546 in the 2.2:1 crop but legible. Alt text is the lab's name. TODO(review): descriptive alt.

**The back link names the lab you came from.** The site-wide route-title table cannot name a lab
(the CMS supplies them), so the lab route passes its band's names to BackNav (`backTitles`, new on
SecondaryTemplate, off by default). A lab reached from a band row is in that page's own band.

### The landing

The title "Resources"; nid.edu's intro as the standfirst (fixture-held, TODO(review), RS3); five
links sections, two-up from 768 (`twoUpLinks`), one-up at 390, in nid.edu's group order, each
lab a row labelled with its CMS title; back link "Programmes"; the band "More in Programmes"
(`programmeDerived`, five rows as on CTL). No hero. The group table (`LAB_GROUPS`) is nid.edu's
authored structure, held as data with a backend ask (RS2); it is not a client-side sort of CMS
fields, since the CMS has none to sort by.

### Floors, requests

`labs: 17` (the list after WITHHELD, live 18 less a margin of one) and `labSections: 1` for every
lab document. **290 → 309 distinct**: the list and 18 documents; no HEADs (lab heroes are not
HEAD-checked, the refused three are rejected before any request); no seed fetched. LIVE 147s and
32 rate-limit retries, against the baseline's 178s and 24 the same afternoon: the CMS's limit
varies more between runs than 19 requests add. Vercel builds on one worker.

### R, A, C, E, Playwright

**R** (baseline `3f0e1c5`, both built in scratch copies; §100's normalisation). FIXTURE: 268 of 412
existing files differ, every one by the menu's new row in the payload; with that object removed,
**412 of 412** are identical. LIVE (the menu is the CMS's): **970 of 970** identical, so `nameRow`,
`wholeHero` and `backTitles` change no page that does not opt in (RTI, IDS, CEP and the rest). 19
pages are new. Client chunks renamed: the menu's (the Resources row), and the four that bundle
BackNav (its `titles` prop); no DOM or payload of an existing page differs. Gate 68 → 69 FIXTURE,
76 → 77 LIVE: the landing's band drops Industry & Online. Floors 74 → 93.

**A** (FIXTURE): the landing (standfirst, five groups in order, 18 linked rows, the band) and the
labs: Animation Film Design Lab, Skill Lab (Ahmedabad) (sub-headings), Clay Studio (a five-item
list), AV Lab (no hero, the extension phone), Toy and Game (one block, no "See more" at 1440). With
a hero and no standfirst the page runs title › hero › rule › About, with no empty slot or stray
rule; with no hero, title › rule › About.

**C** (LIVE, a lab): `api=title,hero,contacts(2 contacts, 1 named),seo,publishedAt,section:about ·
static=intro(config),backNav · dropped heroText`; AV Lab: `hero(none: media rejected: rejectMedia
…)`. The landing has no document and no `[cms]` line.

**E** (a proxy CMS under `next dev`, its media URLs rewritten to itself; deleted after):

| Mock | Result |
|---|---|
| E1: a 19th lab in the list, no group | it builds; listed last under Other Resources; logged as above; its key info is its name row only |
| E2: `photography-studio` un-withheld (a scratch copy) | it builds (200); `wood-workshop`, still withheld, is a 404: WITHHELD is what keeps a seed out |
| E3: a made-up slug | 404 |
| E4: Design Vision Centre with no contacts | key info is the Faculty row only; no column 4 |
| E5: Toy and Game with no hero | none shown (`hero(none)`): first with the fixture's copy by the per-unit fallback, which `wholeHero` closes |

**Playwright** (LIVE, 1440 / 1024 / 768 / 390): contacts in column 4 at 1440, under About below; the
extension phone one line at 390 (358px); "See more" where About overflows (not Toy and Game at
1440); no horizontal overflow. The back link reads "Resources" on a lab loaded directly, "Programmes"
on Resources, and on Ceramic and Glass reached from Design Vision Centre's band, "Design Vision
Centre". Contacts: every lab shows its email and phone once each; the CMS repeats none.

**Found, not changed here:** a `<strong>` in prose computes to weight 400 on the body's 300, so it
reads barely heavier than its paragraph; measured the same on Governing Council's names (§95). The
labs' sub-headings therefore read as plain lines. Fixed 6 Dec 2026 (§125: a weight for `strong`
in the base layer).

### Backend asks

- **RS1** Unpublish the seeds `photography-studio` and `wood-workshop`.
- **RS2** Relate each lab to its `academic_faculty`, and give the list an order (nid.edu's).
- **RS3** A `resources` landing document (the intro).
- **RS4** A real one-sentence heroText per lab (today an excerpt of block 1, cut at ~280 characters).
- **RS5** AV Lab: "Objective" as a `<strong>` sub-heading, as "AV-Lab Utilization" is.
- **RS6** Hero photographs at least 1600px wide, with descriptive alt text.
- **RS7** A nav item "Resources" under Programmes. **The launch blocker for this section.**
- **RS8** (editor) Skill Lab Bengaluru's contact label is truncated; Dyeing's has no person.

## 105. Academics: no page; nid.edu's old Academics URLs redirect to their new homes

**Decided 7 Oct 2026 (the user):** no Academics menu section and no Academics page. The new
architecture split nid.edu's Academics into Programmes, Study at NID and Research, and that
stands. So no route is built: every old `/academics…` URL nid.edu serves lands on its new home in
one hop, so links, bookmarks and search results keep working when this site takes over the domain.
This is the first slice of the full legacy redirect map; the rest extends the same table.

### What nid.edu serves

Its `sitemap.xml` (23 Oct 2026) lists 58 `/academics` paths, and its menu links `/academics`
itself: the section landings and Ph.D, 28 discipline paths (8 B.Des, `foundation-programme`, 19
M.Des), the Resources landing and its 18 lab ids (4, 9–25), five detail pages, and KMC's two.
**nid.edu serves only the `.html` form:** every `.html` URL answers 200, 53 of the 59 bare forms
(which its own sitemap lists) answer 404, and six answer 301 to a trailing-slash form
(`/academics/`). All three forms are in circulation: `.html` in bookmarks and links, bare in search
indexes from the sitemap.

### The map (`src/lib/legacy-redirects.ts`)

| Legacy | Target | From |
|---|---|---|
| `/academics`, `/academics/programmes` | `/programmes` | |
| `…/bachelor-of-design-bdes`, `…/master-of-design-mdes`, `…/ph-d` | `/programmes/bdes`, `/mdes`, `/phd` | |
| `/academics/international-programmes` | `/programmes/international` | |
| `/academics/resource` | `/programmes/resources` | §104 |
| `/academics/centre-for-teaching-and-learning/detail` | `/programmes/ctl` | §103 |
| `/academics/nid-press/detail` | `/research/nid-press` | |
| `/academics/academic-notifications/detail` | `/study/notifications` | |
| `/academics/curriculum-objectives/detail` | `/programmes/curriculum-objectives` | |
| 27 disciplines, `…/<legacy slug>` | `/programmes/<level>/<slug less -bdes/-mdes>` | `disciplineBase`, the pages' own rule |
| `…/bachelor-of-design-bdes/foundation-programme` | `/programmes/bdes` | no page (§72) |
| 18 lab ids, `/academics/resource/<id>` | `/programmes/resources/<CMS slug>` | `LEGACY_LAB_IDS` (§104) |
| fallbacks: `…-bdes/:rest*`, `…-mdes/:rest*`, `/academics/resource/:rest*` | the programme page, Resources | an unknown slug or id: one hop, never a 404 |

The discipline legacy slugs are nid.edu's frozen set, typed once from its sitemap; only the targets
are computed. The rule holds for `lifestyle-accessory-design`, which nid.edu writes with no suffix
(the CMS's `lifestyle-accessory-design-mdes` routes to the same slug). `disciplineBase` moved to
`src/lib/content/discipline-route.ts`, a module with no imports, so `next.config.ts` can read it;
`getDiscipline.ts` imports it from there.

**60 rules × 2 = 120 redirects.** Each rule is two entries: the bare source and `/:locale(en)…`,
each with `{.html}?` so one source matches both the bare and the `.html` form. The destination
carries the locale (`/en/…`, or `/:locale/…`): without it the proxy adds the locale as a second hop.
Explicit rows come before the three fallbacks (first match wins). Measured on `next start`: a
query string is kept (`/academics/resource/21.html?x=1` → `…/skill-development-lab-ahmedabad?x=1`).
**A trailing-slash URL takes two hops**: Next's built-in 308 strips the slash, then this 307
applies. Accepted. With KMC's 10 and Next's one, the build has **131 redirects**. Vercel caps
configuration redirects (2,048 is the figure recalled; the documentation search did not surface
it, so confirm before the full legacy map grows); 131 is far inside any such cap, and Bulk
Redirects is Vercel's route past it.

**307 until the domain switch**, like §85: these targets are days old, and a browser caches a 308
for good. At cutover they flip to 308 (`permanent: true`), which is also what lets search engines
transfer the old URLs' standing (DEVELOPER-MANUAL, "Before launch").

### KMC is not matched

> **Superseded by §125 (4 Dec 2026):** `/academics/kmc` and `/academics/kmc/e-resources` are rows
> of this map now, to `/kmc` and `/kmc/e-resources`.

`/academics/kmc` is KMC's own URL on nid.edu, and §85 sends every KMC link there; a rule here would
loop those links. No rule of this map matches it or `/academics/kmc/e-resources`: the only
fallbacks sit under the B.Des, M.Des and Resources prefixes, and there is no `/academics/:rest*`.
On this site the `.html` and `/en/` forms answer 404; the bare form gets the proxy's ordinary
locale 307 to `/en/academics/kmc`, then 404, as any unknown path. §85's `/kmc` rules still answer
307 to nid.edu. **Open for the domain switch:** whoever hosts KMC decides where `/academics/kmc`
lives before this site takes over the domain.

### The guard (`scripts/verify-redirects.mjs`, in `npm run build`)

After the build, every redirect to one of this site's pages must land on a page the build made,
for each locale `src/i18n/routing.ts` names whose home page was built (`/:locale/…` checked in
each), and no `…/:rest*` fallback may be listed before an explicit rule of its prefix. LIVE: either
fails the build, naming the rule. FIXTURE: a destination the build did not make is listed, not
failed: a FIXTURE build makes one discipline (the demo), and is not deployable. Off-site
destinations (KMC) are not checked. No lint-time version: the map is TypeScript, and a lint script
cannot import it without a transpile step.

### The Academics paragraph (report only)

nid.edu's Academics intro and `/programmes`' standfirst (the CMS's "About", block 1) share the five
faculty streams. The intro also has "6th decade of design excellence", the institute's status
("an autonomous institute under the aegis of the Department of Industrial Policy & Promotion,
Ministry of Commerce & Industry"), "applied research, service and advanced training",
"transdisciplinary design projects" and the "hands on–minds on" line. TODO(review), editor: whether
any of it belongs on `/programmes`; and the department is now DPIIT (Department for Promotion of
Industry and Internal Trade), as the Governing Council page says. No content moves.

### R, A, B, C, D, Playwright

**R** (baseline `20d765a`): FIXTURE **526 of 526** and LIVE **1084 of 1084** files identical; no
client chunk changed; `routes-manifest.json` differs only in `redirects`, 11 → 131, the original 11
first and in order. No new request: 309 fetched, 309 distinct. LIVE 158s (baseline 147s).

**A** (`next start`, LIVE build): **228 of 228** legacy forms (57 paths × bare, `.html`, `/en/`,
`/en/….html`) answer one 307 with the expected Location, checked against a table written apart from
the module. Two hops only with a trailing slash (above).

**B**: as above under KMC.

**C**: the 55 distinct targets each answer 200. An unknown B.Des slug, an unknown M.Des slug and
`/academics/resource/99.html` each take one hop to `/en/programmes/bdes`, `/en/programmes/mdes`,
`/en/programmes/resources`.

**D** (scratch copies, deleted after): the NID Press row pointed at `/research/nid-press-gone`: the
LIVE build fails, `verify-redirects: 2 problems`, naming both locale forms of the rule. The three
fallbacks listed before the explicit rows: the build fails with 92 problems, one per shadowed row
("… :rest* … is listed before …, which it shadows").

**Playwright**: `/academics.html`, a B.Des discipline (`graphic-design-bdes.html`), an M.Des one
(`lifestyle-accessory-design.html`), `/academics/resource/21.html` and the CTL path each reach the
right page (by its h1) in one hop.

### Backend asks

None. Editor: the paragraph above. Domain switch: KMC's host, and the 307 → 308 flip.

## 106. Sitemap: a page generated from the site's own navigation

`/sitemap` is the last Miscellaneous page, Careers' shape (§101): the secondary template, read from
the CMS's `sitemap` document (id 25, static), no parent, no band. **Its list is generated, never
hand-written**: nid.edu's sitemap is a hand-kept list that has drifted (it still shows Academics
and Services). A page built tomorrow appears here with no edit to the sitemap. The CMS footer's
"Sitemap" row already pointed at `/en/sitemap` and 404ed on every page; it now resolves.

### The page

| Slot | Source |
|---|---|
| Title | CMS `title` |
| Back link | BackNav, else "Home" |
| Hero | none: `sitemap-hero.jpg` has no alt text and 404s (SM1) |
| Standfirst | CMS `heroText` |
| Sections | generated (`getSitemap.ts`): one `links` section per menu section, Resources after Programmes, then Quick Links; two-up |
| Contacts | CMS `webmaster@nid.edu`, `+91 79 2662 9500`, in column 4 of the **last** section that renders (Quick Links today) |
| Band | none |

The CMS's "About" (one TEXT block saying what heroText says, and an IMAGE with no alt text) has no
slot: logged as an unused section (SM2). **The contacts go on the last section**: the template
gives page contacts to a first *text* section, and this page has none; the two-up `links` layout
draws a section's own contacts in column 4 (§76). Beside "About NID" they would read as About's;
beside the last section, a webmaster address reads as help with the site. If that section ever
drops, they go on the one before it.

### The generator (`src/lib/content/getSitemap.ts`)

A getPage step for `/sitemap` only (the `withArchiveYears` precedent), returning ordinary `links`
sections: no component reads navigation data. Five sources, in priority order; each destination
appears once, under the first source that lists it, with that source's label; only built routes
(`builtHref`) and external links; never the page itself:

1. **The header menu (`MENU_SECTIONS`), in both modes.** The LIVE header is the CMS's (§85), but
   this is the designed structure, and it lists CTL and Resources, which the CMS menu does not yet:
   the sitemap is their way in from production until CTL2 and RS7 land.
2. **Each landing's sub-page rail**, read through getPage, under its landing's menu section.
   Continuing Education and Director's Message are listed nowhere else.
3. **`UNLISTED_PAGES`.** A section's landing (Programmes, Study at NID, Research & Publications,
   Consulting & Entrepreneurship, People: menu titles that are not links) heads its menu section,
   matched by title; the rest go to Quick Links. Right to Information and Sitemap joined the list,
   so RTI appears in both modes (the static footer's RTI path is stale, a separate backlog task)
   and a page reached from either names it in its back link.
4. **The footer**, as `getSiteChrome` gives it (the CMS's in LIVE), into Quick Links.
5. **The labs** (`labIndex()`, less WITHHELD), flat, in nid.edu's group order, their own
   "Resources" section after Programmes.

Other dynamic children (disciplines, faculty members, articles, the three campus pages) are reached
through their index pages. A section with no row is dropped with its separator: Industry Connect,
today (its rows are unbuilt, and Shifting Paradigms is listed under Events first). Article rows
have no PAGE_ID: they are named by `routePageId` (`page-route:<path>`), which `pathOf` resolves,
as labs are (§104). Labels are the first source's: the menu's "Admission Notifications" stands
(§73's TODO).

**The rows** (LIVE 70, FIXTURE 69): About NID 9 (Director's Message from the rail), Programmes 9
(CTL and Resources included), Resources 18, Study at NID 6, Research & Publications 8,
Consulting & Entrepreneurship 3 (Continuing Education from the rail), Knowledge Management
Centre 3 (external; "Services" is the same address as Design Classics Collection and is dropped),
People 6, Events 3 (2 in FIXTURE, which does not build Shifting Paradigms), Quick Links 5 (News &
Events Archive, Student Awards Gallery, Careers, Tenders, Right to Information).

### Machine sitemap and robots

Neither exists: no `app/sitemap.ts`, no `app/robots.ts`; production answers 404 for `/sitemap.xml`
and `/robots.txt`. A metadata `app/sitemap.ts` serves `/sitemap.xml` and does not collide with this
page (`/[locale]/sitemap`). On the "Before launch" list (DEVELOPER-MANUAL): `app/sitemap.ts` from
the same generator plus every registered dynamic child (articles, faculty members, disciplines,
labs) with the canonical domain, and `app/robots.ts` pointing at it.

### Floors, requests

`documentSections.sitemap: 1`. One document: **309 → 310 distinct**, fetched == distinct. The footer,
the lab list and the landings' documents are already in the build.

### R, A, C, E, Playwright

**R** (baseline `e36d0e9`): FIXTURE **526 of 526** and LIVE **1084 of 1084** existing files
identical; the six new files are this page's. One client chunk renamed: the route-title table,
which now holds RTI and Sitemap. LIVE 146s (baseline 164s), floors 94/0.

**A / crawl** (`next start`, both modes): every row on `/en/sitemap` resolves. LIVE: 70 rows in 10
sections, 66 internal answering 200 with no redirect, 4 external (KMC's three, Alpavirama) opening
in a new tab with ↗. FIXTURE: 69 rows, 65 internal, the same 4 external. No destination twice, no
link to the page itself. Two-up from 768, one-up at 390, the landing first in each of the six
sections that have one, no horizontal overflow; the contacts in column 4 of Quick Links at 1440.

**C** (LIVE): `api=title,intro(heroText),contacts(2 contacts),seo,publishedAt · static=hero(media
rejected: no altText),backNav · unused api sections: "About" (SPECIFIC)`.

**E** (`next dev`, a proxy CMS and a scratch copy of the menu; deleted after):

| Mock | Result |
|---|---|
| E1: a 19th lab in the list | listed last under Resources, no code change |
| E2: a menu row to an unbuilt route | not listed |
| E3: the CMS footer gains Ahmedabad Campus, a built page no other source lists | listed under Quick Links |
| E4: every Events row unbuilt | Events and its separator gone (11 rules for 10 sections and the footer); Shifting Paradigms then rises into Industry Connect, its next source |

**Playwright / links:** the back link reads "Home" loaded directly; a lab reached from the sitemap
reads "Sitemap"; History reached from RTI reads "Right to Information". Tab order: the back link,
then About NID's rows in order. Contacts: `webmaster@nid.edu` once and `+91 79 2662 9500` once on
the page.

### Backend asks

- **SM1** The hero, the About IMAGE block and the thumbnail are seed placeholders: no alt text, files 404.
- **SM2** "About" repeats heroText: keep one.
- **SM3** Confirm `webmaster@nid.edu` is a live mailbox.

## 107. Accessibility pass: one h1, the footer landmark, reflow at 150%, and the panel's Reset

Measured first, on a FIXTURE build of `eb7c6b5`, then fixed. Every figure below is from the
screenshot page set (49 pages) unless it says otherwise.

### What changed

| Area | Change |
|---|---|
| Headings | The home statement is the page's `<h1>` (`StatementTile`), styled by `text-statement` alone as the `<p>` was. Both not-found pages' message is their `<h1>`, classes unchanged |
| Footer | `<Footer>` is one `<footer>`, a `GridItem` subgrid of the full row. The 12 pages that render it (3 templates, `HomeGrid`, 8 About pages) render their content as `<GridItem as={Main} span={4} subgrid>` beside it in the one `PageGrid`; the page surface and min-height moved from `<Main>` to a plain wrapper. The footer is now the contentinfo landmark, outside `<main>` |
| Statement at 150% | The panel's text scale stops at 125% for `text-statement` only (`globals.css` `@theme`): "tomorrow." fits its tile at every width |
| Long words | Headings take `overflow-wrap: break-word` (base layer); a wrapping `Overline` and a full-width `Cta`'s label take `wrap-anywhere`; `ContactList`'s plain-text label wraps and its value breaks |
| Clamps | `ClampedProse` re-measures on `document.fonts.ready`, and when a stylesheet or a style/class attribute changes anywhere in the document |
| Heading order | Home's tile headings one level up under the `<h1>` (h3 → h2, h4 → h3), and Director's Message's name an `<h2>` where it was an `<h3>` straight under the `<h1>`: a `headingLevel` prop on the tiles and on `PersonCard`, whose default is each one's old level |
| Panel | A Reset button, step limits, the "Large cursor" label |
| Checks | `scripts/verify-a11y.mjs` (`npm run verify:a11y`), with a heading-order check |

### Step 0 measurements

**`<h1>` per page** (89 prerendered): 87 had one; `/en` and the global not-found had none.
`[locale]/not-found.tsx` had none either, and never renders. Every unknown path tried
(`/en/does-not-exist`, a missing article, lab or discipline) gets `app/not-found.tsx`.
TODO(review): keep `[locale]/not-found.tsx`, or route to it; it is not deleted.

**Landmarks** (Chromium's accessibility tree): banner, main, and the footer's two named
navigations *inside main*. No page had a contentinfo. Out of scope, recorded: the 404 page has no
banner (no header), and the header has no navigation landmark (its menu is a modal drawer).

**The footer out of `<main>`, measured as two variants** against `eb7c6b5`, full-page pixel
diffs of 48 pages at 4 widths: a `<footer>` subgrid inside `<main>`, and the shape above. Both
were identical on 47 pages at every width, and on home at 1440 and 390. On home at 1024 (+297px)
and 768 (+340px) the footer's first link column used to backfill the empty cell beside the
last tile row; any wrapper with a box starts it on a row of its own. `display: contents` would
keep the backfill, but `<main>` needs a box to take the skip link's focus. Accepted. The home
boards (1024 `4990:368207`, 768 `4997:381054`, §20) draw no footer column there: their footer
starts on its own row after a full last tile row. The empty cell comes from the tile layout,
which differs from the board (at 1024 the board's Young Designers tile spans two columns), not
from the footer. Not changed here.

**Reflow, text spacing, 150% text.** The checker counts text cut by an overflow ancestor (a
quarter of a line or more, not a glyph's overhang), text past its grid cell, text over text, a
clamp hiding lines with no "See more", and the page scrolling sideways. Designed truncation is
counted apart: card line-clamps, the KMC spines' ellipsis, "See more" regions with their button.

| Run | Pages failing before | After | Sideways scroll before | After |
|---|---|---|---|---|
| 1440 / 1024 / 768 / 390 | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 | 0 | 0 |
| 640 (1280 at 200%) | 0 | 0 | 0 | 0 |
| 320 | 4 | 0 | 0 | 0 |
| Text spacing, 1440 | 0 | 0 | 0 | 0 |
| Text spacing, 390 | 2 | 0 | 0 | 0 |
| 150%, 1440 | 14 | 0 | 4 | 0 |
| 150%, 1024 | 15 | 0 | 1 | 0 |
| 150%, 768 | 5 | 0 | 0 | 0 |
| 150%, 390 | 10 | 0 | 5 | 0 |

The causes: the statement (1); `ContactList`'s `nowrap` label, which caused every sideways
scroll (2); its phone value (3); email addresses in `Cta` rows (4); single long words in
`text-h2` titles (5) and `text-h6` card titles (6); `PersonCard`'s overline, the one failure at
320 (7); and `ClampedProse` hiding whole lines with no button (8). Not failures: Student Awards
under text spacing shows a 3px "spill" that is only `capTrim`'s trimmed line box; the dev-only
swatch page is excluded.

**Text spacing applied to a settled page** (a bookmarklet, an extension) hid lines on
Consulting, Natural Fiber and Apparel Design Workshop with no "See more". `ClampedProse`
measured when its box resized, and a clamped box is N lines tall whatever the copy does, so
copy rewrapping inside it went unseen. Observing the paragraphs does not help in Chromium,
which clamps their boxes too (168px, the seven clamped lines, before and after). The
`fonts.ready` re-measure fixed the late-font case (Railway at 150%, 768).

Two fixes were tried in order:

- **An observed box, rejected.** The clamp as `max-height: N·1lh` with `overflow: hidden` and
  the ResizeObserver on an unclamped inner wrapper, so any reflow resizes something observed.
  Pixel R at 100% against the tree without it: 28 of 48 pages changed. It drops line-clamp's
  ellipsis ("multi-facete…" becomes "multi-faceted", cut mid-line), and `N·1lh` counts the
  paragraph gaps that line-clamp does not, so multi-paragraph clamps show less (16 to 80px).
- **Shipped: one shared observer.** A single `MutationObserver` on `documentElement`, subtree:
  `<style>`/stylesheet `<link>` nodes added, removed or edited, and `style`, `class`, `media`,
  `href` and `disabled` attributes anywhere. It re-measures every mounted clamp at most once per
  frame. The whole document, not `<head>`: Stylus injects outside it. The ResizeObserver
  (width, the panel's text size) and `fonts.ready` stay; the paragraph observation went.

**It settles.** Measured with a counter and timer in a scratch copy of `ClampedProse`, FIXTURE,
at 1440 and 390 (the same at both). Home mounts no clamp, so the module never loads there and
nothing re-measures. On Consulting, two clamps:

| Phase | Re-measures | Frames in the phase |
|---|---|---|
| Idle 10s after load | 0 | 600 |
| Hovering every row and link | 2 | 36 |
| Menu drawer open and closed | 6 | 90 |
| Accessibility panel open and closed | 2 | 87 |
| Theme menu open and closed | 4 | 88 |
| Scrolling the whole page | 2 | 61–73 |
| Idle 10s after all of that | 0 | 600 |
| "See more", then 3s | 4 | 183 |
| "See less", then 3s | 4 (a fresh measure on remount, then the class change) | 183 |
| Idle 10s after toggling | 0 | 601 |

Each interaction is one to three frames' worth (two clamps each), never one per frame, and
nothing follows once the page is still: toggling "See more" does not feed back into the
observer. A re-measure takes 0.0–0.2ms on average and 0.6ms at most; no long task (>50ms) in
any phase. Navigating client-side from Consulting to Home leaves the shared observer
disconnected with no clamp registered.

Text spacing, every page of the set, with spacing applied after load and at
`DOMContentLoaded` (before hydration measures anything), against `eb7c6b5`:

| Run | Pages failing before | After |
|---|---|---|
| 1440, after load | 0 | 0 |
| 1440, before hydration | 0 | 0 |
| 390, after load | 2 (Consulting, Natural Fiber) | 0 |
| 390, before hydration | 0 | 0 |

### R

FIXTURE, the working tree against `eb7c6b5`, all 532 `.html`/`.rsc` files. The comparer maps
the expected changes back to HEAD's shape: the wrapper `div` to `<main>`, the `<main>` and
`<footer>` subgrids unwrapped, the three `<h1>` to `<p>`, the panel's Reset and `aria-disabled`
dropped, the cursor label and the four new message keys, and on the home page only, inside
`<main>`, the tile headings h2 → h3 and h3 → h4 (and the `headingLevel` prop the RSC payload
carries to `FlipMediaCard`, a client component); on Director's Message only, the name's `<h2>`
→ `<h3>`. It also drops fixes 4 and 7's own class
tokens, and renames React `useId` values by first appearance (the `<Main>` subgrid renumbers
them). It resolves an RSC path reference into a row being walked, as in §99. **532 of 532
equal.** HEAD against itself: 532 of 532. A planted text change, stray node and lost class were
all caught. Pixels at 100% text, 48 pages × 4 widths: identical except home at 1024 and 768.
The heading tags alone, against the build before them: 0px on home and on Director's Message at
all four widths.

### The panel

- **Reset**, a text button before Close in the title row, always rendered so the row never
  reflows. It clears `data-a11y`, `data-text-size`, their storage and cookies, and contrast
  through ThemeProvider, which restores the visitor's theme. It announces "Accessibility
  settings reset" and stays focused: `aria-disabled` when nothing is set, never `disabled`.
- **Step limits.** At 150% the increase tile and at 87.5% the decrease tile are
  `aria-disabled`, drawn in `text-text-tertiary` with no hover fill; a press says "Largest text
  size" / "Smallest text size" and changes nothing. The size is read from `<html>` on mount,
  where THEME_SCRIPT put it. Announcements pass through an empty frame, so the same words twice
  are said twice.
- **"Large cursor"**, closing §97's TODO. TODO(review): design sign-off on the label.

### axe (`@axe-core/playwright` 4.10, scratch only; WCAG 2.2 AA and best practice)

On `/en`, `/en/about`, Drawing Dialogues, Staff and the Sitemap, light and dark:

| Rule | Before | After |
|---|---|---|
| color-contrast | 72 nodes | 72 nodes: all `text-quaternary`, below AA by design (CLAUDE.md) |
| heading-order | 0 | 0 |

`heading-order` rose to 2 on home once it had an `<h1>` to jump from (its tiles started at
`<h3>`), and is 0 with the tile headings one level up. axe's `page-has-heading-one` passed HEAD's
home with no `<h1>` at all; `verify-a11y`'s static check is what catches it. The contentinfo
rules now apply and pass.

### `npm run verify:a11y`

`scripts/verify-a11y.mjs`, after a FIXTURE build: one `<h1>` on every built page (static HTML);
one contentinfo in Chromium's accessibility tree on every page with the site footer, found by
the footer's navigation name rather than a `<footer>` tag, whose absence is what it checks; no
clamp hiding a line without its "See more", with fonts at their own speed and held back 2.5s,
at 100% and 150%, and with text spacing applied to a settled page; no heading stepping down
more than one level, in document order, on every built page; and the panel by keyboard alone,
as the panel section above describes. Run against `eb7c6b5` as a control, it fails the
`<h1>` check, three of the four clamp runs (both at 150%, and spacing after load; fonts held
back at 100% passes there too), and every new panel step.

### Residual TODOs

- Home's empty cell at 1024 and 768 is the tile layout, not the footer.
- "Large cursor": design sign-off.
- `[locale]/not-found.tsx` never renders.
- Out of scope: the 404 has no banner; the header menu has no navigation landmark.

## 108. Pride of NID: a fixture-only People child, its awardees on the Pride bed

`/people/pride-of-nid` is a People child on the secondary template with **no CMS document**:
like CTL (§103), a `FIXTURES` entry with no `PAGE_CONFIG`, so getPage makes no request and the
page is its fixture in both modes. The words are the content team's `Pride of NID.docx`
(27 Nov 2026) as written. No board: TODO(designer). The home page's Pride of NID tile has named
this route since §51, but while it was unbuilt the route gate withheld the link there, on the
`/people` rail's row and on every People band's row.

### The page

| Slot | Source |
|---|---|
| Title | "Pride of NID": the menu's, sitemap.json's and the home tile's name. The document's "Pride of NID Ahmedabad Award" heads the first section |
| Back link | BackNav "People" → `/people` (`backFallback="/people"`) |
| Hero | none: the document has no photograph (`heroPlaceholder={false}`) |
| Standfirst | the document's summary line, as written, title case included. TODO(review), editor |
| Pride of NID Ahmedabad Award | the document's three opening paragraphs, unclamped |
| 44th Convocation, 45th Convocation | a `cards` section each: two AlumniCards on the Pride bed, name and headline, never linked |
| One section per awardee | the role line in bold, then the four-paragraph profile, after its convocation's cards |
| Column 4 | empty: the document gives no contacts |
| Band | `peopleBand(PATH)`: "More in People" |

**Left out of the copy:** each profile's word count ("(163 words)") and the subheading "Design
contributions and professional profiles", both notes to the editor. One mechanical fix: the
document opens "Pride of NID Ahmedabad Award" with a curly quote and closes it with a straight
one; both are curly. The names drop "Ms."/"Mr.", as the People cards do. Lakshmi Murthy is "Ms."
here and "Dr." on the home tile: question 11 to the content team.

### The cards: AlumniCard on the Pride bed

The awardees are Home's portrait-tile pair as a page: Notable Alumni (§100) is AlumniCard on the
alumni bed, and Pride of NID is the same card on the Pride scatter, the one the home tile draws
(`PortraitTile`'s `SCATTER`). AlumniCard gains `bed?: "alumni" | "pride"` (default alumni): the
field is shared, only the scatter behind the portrait changes. `CardKind` gains `"pride"`,
mapped from `PAGE_ID.peoplePrideOfNid` in `CARD_KIND_BY_PARENT`, and CardsSection passes the kind
through. The card's line under the name is the document's headline ("Designing Communication for
Social Change"), clamped at three lines as AlumniCard's bio is.

**The route gate treats `"pride"` as it treats `"alumni"`.** Its cards check skipped AlumniCard
by kind: a portrait with no destination. Without the same skip for `"pride"` every awardee
counted as an unlinked card with a missing route.

**Convocations are sections, not groups.** `rail`'s `groupBy` would draw the convocation as a
group cell in column 1, but its vocabulary (`department`, `letter`, `campus`, `faculty`) is
content-model.ts, the backend contract, and has no convocation. Two sections draw the same
heading without touching it.

### Portraits

The document's four images, cropped square from the centre (all are head-and-shoulders,
centred), as JPEG at quality 85, in `public/people/pride/`:

| File | Source | Size |
|---|---|---|
| `lakshmi-murthy.jpg` | image3.png, 330×294 | 294px, 26 KB |
| `pratap-bose.jpg` | image4.png, 322×327 | 322px, 24 KB |
| `k-b-jinan.jpg` | image1.png, 200×200 | 200px, 11 KB |
| `david-abraham.jpg` | image2.jpg, 183×190 | 183px, 10 KB |

The card draws the portrait at 160px from 668 up, so Jinan's and Abraham's are soft at 2x.
TODO(review): content, larger originals (question 36). The home tile keeps its own photograph of
Lakshmi Murthy (`/home/pride-murthy.jpg`, a landscape). The alt is the person's name, as on
every People card.

### How it becomes CMS-first

The CMS has no `pride-of-nid` document. It has a `person_recognition` taxonomy term
`pride-of-nid` on two records, `lakshmi-murthy` (no bio) and the placeholder
`sample-notable-alumnus`, and an unused "Pride of NID" STRUCTURED section on `alumni` (§100).
None is read here. The day a document exists, the page takes CTL's road (§103): a `PAGE_CONFIG`
entry, the slug in `PATH_BY_CMS_SLUG`, a section floor, and the awardees as person records with
their profile, read in the fixture's two sections or a grouping the backend sends.
TODO(review): backend.

### What links now

| Where | Before | Now |
|---|---|---|
| Home's Pride of NID tile | withheld: no link, no hover (§48) | links, and opens on hover (§51) |
| `/people` rail, "Pride of NID" | unlinked row | link |
| Every People child's band | unlinked row | link |

### Checks

- `npm run lint`: routes 52 → 53, notes §1 … §108, tokens and fixtures clean. `tsc` clean.
- FIXTURE build: `● /en/people/pride-of-nid`, 88 pages. LIVE build (nidapi.smartdiner.co): 181
  pages, 249 documents fetched, 0 failed, 94 floors, 0 short; 18 HTTP 429s waited out (the CMS's
  rate limit, not this page: it fetches nothing).
- In the browser, FIXTURE `next dev`: one `<h1>`, headings h2 per section and h3 per card name, no
  horizontal overflow at 1440, 1024, 768 and 390, all four portraits served, no console errors.
  The `/people` rail's "Pride of NID" row links to the page.
- `npm run verify:a11y`: 27 passed, 0 failed, on 89 pages including this one (one `<h1>`, no
  skipped heading level, one contentinfo, no clamp hiding a line).

## 109. The Foundation Programme is not a discipline, and two stray discipline records are gone

The project owner confirmed on 2 Dec 2026 that NID has **five design faculties**:

- Communication Design;
- Industrial Design;
- Textile, Apparel, Lifestyle & Accessory Design;
- IT Integrated Design;
- Interdisciplinary Design.

Their disciplines are the whole list. The **Foundation Programme** (the B.Des common first year) is neither a discipline nor a faculty. The CMS stores it as both: a `discipline` record, `foundation-programme-bdes` (128 seats), filed under an `academic_faculty` record of its own. Code that trusted the data published it as one:

| Page | What it showed | Now |
|---|---|---|
| `/people/faculty/by/faculty` | a "Foundation Programme" faculty heading | gone |
| `/people/faculty` (by discipline) | a Foundation Programme discipline group | gone |
| A Foundation teacher's profile | "Foundation Programme" among their faculties | gone |
| `/about/campuses/ahmedabad` | Foundation Programme among the campus's disciplines | gone |
| `/programmes/bdes` | already excluded it (getDisciplines.ts) | unchanged |

One set, `NOT_A_DISCIPLINE` in `src/lib/content/not-disciplines.ts`, now feeds all three readers:

- `getDisciplines.ts`, which already excluded it;
- `getFaculty.ts`, the faculty directory;
- `page-adapter.ts`, a campus page's `detail.disciplines`.

**Who lands in "Other faculty".** Three people in the faculty list are listed by the Foundation record and by no other discipline: Ritesh Kumar, Vibhu Mittal and Vijaya Rajendra Barge. They now appear in the directory under "Other faculty", beside Shilpa Das, who was already there. The record also lists Sneha Mundari, who is not in the faculty list and was never shown. Grouping these people under a real discipline is a content question.

**The floor.** *(Superseded by §126 (7 Dec 2026): `facultyGrouped` is removed.)* The `facultyGrouped` floor stays at 60 and the live count drops from 64 to 61 (LIVE build, 2 Dec 2026: 20 discipline groups, 94 floors, 0 short). That margin is three people: if the floor trips, check whether the CMS lost discipline members before lowering it.

**Two stray records deleted from the CMS** (2 Dec 2026, with the owner's go-ahead). Both were discipline records without a programme suffix:

- `digital-game-design` (id 39 on the old CMS) filed Digital Game Design under Interdisciplinary Design. The discipline belongs to IT Integrated Design, as `digital-game-design-mdes` says.
- `film-and-video-communication` (id 38) listed a placeholder faculty member, `jane-doe`.

The faculty directory and the programme pages already skipped both, by suffix. The campus pages did not: each record also sat in a campus's `detail.disciplines`, so "Film and Video Communication" appeared three times on Ahmedabad and "Digital Game Design" twice on Bengaluru. The records went through Payload's local API, so their campus links and versions went with them (the foreign keys cascade). The suffix test in `getFaculty.ts` stays, in case one comes back with the next import.

**Not changed.** The Foundation Programme still exists in the CMS: its records hold its seats and members, and a page about the first year may want them. The fixtures never listed it.

## 110. Six faculty themes: four palettes hidden, a faculty icon for each stream, tiled in the pattern fields

NID has **six faculty streams**, as NID told the project owner on 2 Dec 2026:

1. Industrial Design
2. Communication Design
3. Textile, Apparel & Lifestyle Design
4. Design for Digital Futures
5. Spatial Experience Design
6. Interdisciplinary Design Studies

The site now offers one theme per stream. The palettes are the six most varied of the ten. Each palette was compared in OKLab on its page tint, mid and deep primary steps, weighted double, and its four accents, and the six chosen keep the smallest pairwise distance largest. Yoga was left out: all its accents are one grey, so a multi-colour icon loses its colours there.

| Stream | Theme | Icon (`design/assets/faculty-icons/`) |
|---|---|---|
| Industrial Design | Terracotta | a lota |
| Communication Design | Tanjore | a film strip around a lens aperture |
| Textile, Apparel & Lifestyle Design | Indigo | bandhani dots in a diamond |
| Design for Digital Futures | Peacock | a kolam on a 3×3 dot grid |
| Spatial Experience Design | Henna | a stepwell, terraces down to water |
| Interdisciplinary Design Studies | Lotus | two interlocking squares |

### Hidden, not removed

Khadi, Ikkat, Tiger and Yoga keep their tokens, their motifs and their craft pattern fields. They come back by adding a line to `faculties.json`, or by widening `VISIBLE_THEMES`.

| Piece | Behaviour |
|---|---|
| `VISIBLE_THEMES` (`theme-constants.ts`) | The themes the picker offers, the stored choices `THEME_SCRIPT` accepts, and the themes `ThemeProvider` adopts. A visitor whose saved theme is now hidden gets the default, Peacock. |
| `THEMES` | Still all ten. The token layer, `/swatch` and `verify:tokens` (667 assertions) are unchanged. |
| Yoga | Still painted under the Accessibility panel's Dark contrast (`CONTRAST_THEME`). Its pattern fields stay craft, because it belongs to no stream. |

### No national symbols

The project owner's rule, 2 Dec 2026: nothing on the site may read as a national symbol.

- **Names.** Peacock, Lotus and Tiger are the national bird, flower and animal. A theme a visitor can choose is named for its stream (`THEME_LABELS`), so these survive only as internal ids in `data-theme`. Hidden themes keep their craft labels in `CRAFT_LABELS`, for when they return.
- **Our Themes page.** It lists the six streams with no body copy. The ten palette stories (the `OurThemes` messages) were removed, since three of them opened on a national symbol. TODO(review): content — a line per stream, if the page wants one.
- **The CMS still says ten.** The live `our-themes` document's summary line reads "Ten palettes … ten voices". The fixture now says six. Edit the CMS line once this merges, or the page will contradict itself.

### The icons

The six icons are 32×32 pixel grids with the same rules as the theme motifs:

- Each letter of a grid is an accent token: P primary, S secondary, T tertiary, Q quaternary, F pentenary.
- `accent/primary` carries the silhouette, because it is the only accent that clears 3:1.
- The other accents only fill the shape.

`npm run generate:faculty-icons` turns the grids into three files:

| Output | What it is |
|---|---|
| `src/components/faculty/icons.tsx` | One component per stream, plus `FacultyIconDefs`, a `<symbol>` sprite the locale layout renders once |
| `src/styles/faculty-fields.css` | The CSS that picks which layer a pattern field paints |
| `src/lib/faculties.json` | The stream list, for TypeScript |

`ThemeMotif` draws the stream's icon for a stream theme and the craft motif for any other theme. That covers the header trigger, the picker rows and the Our Themes cards.

The icons were first drawn in the Figma file *Foundations - Colour*, as components named `Faculty Icon/<stream>` beside the theme motifs. Those components are round-1 drafts named for the old five faculties. Spatial Experience Design is new here, and the grids in the repo are now the source of record.

### Tiled like the craft motifs

A pattern field (`PatternField1`/`2`/`3`, `PatternFieldAlumni`) is a fixed grid of 81px units (§41).

- `generate-patterns.py` now emits two kinds of layer in each field: the craft composition, wrapped in `.nid-field-craft`, and one `<g class="nid-field-<theme>">` per stream.
- Each stream layer tiles that stream's `<symbol>` once per unit, at the full 81px unit, on the same 4×4 grid (2×2 for the alumni bed).
- The two scatter fields are not tiles and are unchanged.

**Which layer shows** is set by custom properties on the nearest `[data-theme]`, in `faculty-fields.css`. It is not set with `[data-theme=x] .layer` selectors. A card scoped to its own theme sits inside the page's theme, and a descendant selector would match both, painting two layers. A property set on the nearer ancestor simply wins.

**No shimmer.** The craft units still shimmer on hover; the faculty tiles have no frames and are static. TODO(designer): frames for the faculty tiles, if they should animate too.

### The picker row

The board draws a 268×48 row with a one-line name (NID-CONTEXT §3.5). Craft names always fit one line, but "Textile, Apparel & Lifestyle Design" does not. The row is now `min-h-12` and its name wraps rather than truncating. TODO(designer): confirm, or set shorter labels.

### Not yet changed

- **CMS faculty records.** The CMS's `academic_faculty` records still list the old five faculties, under the old names. Moving disciplines into Design for Digital Futures and Spatial Experience Design is NID's call.
- **Figma.** The Figma file's Theme collection still has ten modes, and its components are still named for five faculties.

### Verified

- `tsc` and `npm run lint` pass.
- In `next dev`, under Terracotta, every pattern field on `/en` painted only `.nid-field-terracotta`, and the sprite was present.
- The theme menu lists the six streams, each icon in its own palette.
- `/en/about/our-themes` shows six cards with no console errors.
- A stored hidden theme (`tiger`) loads as `peacock`.

## 111. The streams' motifs fill the pattern fields; the faculty icons only name the streams

The project owner's direction (2 Dec 2026) is in two parts:

- **Icons name, motifs fill.** A faculty icon only names its stream, in the picker, the header and the Our Themes cards. The pattern fields are filled by **motifs derived from the icons**, with rotational symmetry like the craft fields.
- **Replaces part of §110.** In §110 every field tiled the icon itself. That stops here.

### The motifs

Each stream has a **seed**: a small shape taken from its icon.

| Stream | Seed |
|---|---|
| Industrial Design | the lota |
| Communication Design | a lens aperture, the round lens with four blades curling to the centre |
| Textile, Apparel & Lifestyle Design | a bandhani dot |
| Design for Digital Futures | a kolam loop round a dot |
| Spatial Experience Design | stepwell terraces |
| Interdisciplinary Design Studies | two interlocking diamonds |

`scripts/compose-faculty-motifs.py` composes each seed three ways on the craft fields' own unit, a 24×24 cell grid of 81px. There is one composition per field:

| Composition | Field | Symmetry |
|---|---|---|
| Pinwheel | `PatternField1` | The seed off-centre, turned four times. Rotational and unmirrored, like the craft Field 1. |
| Lattice | `PatternField2` and the static alumni bed | Whole seeds where four units meet, one at the centre, and dotted diagonals. Its corners join when the field tiles. |
| Mandala | `PatternField3` | The seed upright at the top, turned four times so it faces out on every side. |

The seeds are widened to even sides by doubling their middle column and row. A symmetric seed therefore stays symmetric about the unit's centre line, which falls between cells, as in the craft fields.

Like the craft fields, the motifs use only the three decorative accents (a/b/c → secondary, tertiary, quaternary). `accent/primary` stays reserved for meaning.

The 18 grids in `design/assets/faculty-icons/motifs/` are the source of record. You can edit a seed and rerun the composer, or hand-edit a grid and not rerun it. The composer overwrites the grids.

### How a field paints them

`npm run generate:faculty-icons` emits `FacultyMotifDefs` and the field CSS.

**The sprite.** `FacultyMotifDefs` is a sprite the locale layout renders once. It holds three `<symbol>`s, one per composition. Each symbol holds all six streams' motifs, each in its own `.nid-field-<theme>` group. The fills are `var(--nid-motif-a|b|c)`.

**The field.** `generate-patterns.py` gives every field a `.nid-field-motif` layer on the craft field's unit grid.

- An animated field's units copy the craft units' structure: a hit rect plus four `<use class="nid-pattern-frame nid-motif-f0…f3">`. The existing shimmer (`globals.css`) runs on them unchanged.
- The alumni bed has one `<use class="nid-motif-f0">` per unit and no shimmer, like its craft field.

**Which stream shows.** Nothing in the field names a stream. `faculty-fields.css` decides it from the nearest `[data-theme]`:

1. A stream's theme hides `.nid-field-craft` and shows `.nid-field-motif`.
2. It also shows its own `.nid-field-<theme>` group inside the symbol. Custom properties inherit into a `<use>`'s shadow tree, and the document's class rules match the clones.
3. The shimmer frames recolour the same cells. `.nid-motif-f1…f3` turn the three accents round, while the craft frames move a few cells.

Verified in Chrome. In `next dev`, under Terracotta (light) and Indigo (dark):

- the craft layer is `display: none` and the motif layer `inline`;
- one stream's motif is painted;
- hovering a unit runs the shimmer, one frame visible at a time, with no console errors.

### Weight

**The rejected version.** The first version gave each frame its own symbols. That repeated every path four times, about 106 KB of markup on every page.

**What shipped.** The frames are now CSS recolourings of one `<use>`. The sprite is about 15 KB.

| Measure | Value |
|---|---|
| Built `/en` (LIVE, 2 Dec 2026) | 479 KB, 73 KB gzipped |
| `patterns.tsx` | 75 KB, down from 81 KB with §110's six icon layers |

### Open

- **Communication redrawn (2 Dec 2026).** Its first seed, a lens in a dotted square, read as Spatial's stepwell. It is now an aperture: a round lens with four blades turning to the centre, so it is round where Spatial's is square.
- **Figma.** The board "Faculty Motifs — round 1 review" and the components `Faculty Motif/<stream>/<kind>` (Foundations - Colour, Main page) are the review copies. The grids here are the source of record.

## 112. The brand strips carry the streams' motifs too

**The direction.** The project owner (2 Dec 2026) asked for the brand strip below the header and the one above the footer to repeat the motifs, as the pattern fields do (§111).

**Where the strip is used.** One component, `BrandStrip`, draws all of them:
- the strip under the title on every template;
- the footer strip, with the wordmark;
- the strip in the menu drawer.

**How it was drawn.** It is a 48px band filled with an SVG `<pattern>`: a 24-cell quadrant at 2px a cell, turned four ways.

**How it is drawn now.** It has the fields' two layers:

| Layer | Class | What it draws |
|---|---|---|
| Craft | `.nid-field-craft` | The quadrant pattern, unchanged, for a theme with no stream |
| Motif | `.nid-field-motif` | A second `<pattern>` whose tile is one `<use>` of `#nid-motif-pinwheel` (from `FacultyMotifDefs`) at 48×48 |

- **Fit.** A motif unit is 24 cells, so at 2px a cell it is exactly one strip tile. The motif is drawn at the same density as the craft quadrant.
- **Which composition.** The pinwheel, because the craft strip is itself a quadrant turned four ways.
- **Which stream.** As in the fields, `faculty-fields.css` picks the layer and the stream from the nearest `[data-theme]`. A pattern's content inherits from the `<pattern>` element's own ancestors, and that element sits inside the strip.
- **No shimmer.** The strip never had one.

**Verified.**
- In `next dev` on `/en/about`: under Terracotta (light), the header strip repeats the lota pinwheel. Under Henna (dark), the footer strip repeats the stepwell pinwheel. All three strips' motif layers are `inline`.
- No console errors.

## 113. The portrait beds put the stream's seed in their four corners

The project owner's direction (2 Dec 2026): the frame around the portraits on Notable Alumni and Pride of NID should carry part of the motif on its four corners, for each theme.

**The beds.**
- The frame is the portrait bed: `PatternScatterAlumni` or `PatternScatterPride`, a 48-cell square behind a circular photograph 4/5 of its width.
- The bed appears on the home tiles (`PortraitTile`) and on the Pride page's cards (`AlumniCard`).
- Its craft version scatters pixels round the circle.

**The corners composition.** `scripts/compose-faculty-motifs.py` adds a fourth composition, `corners`, a 48×48 grid per stream:
- The stream's seed sits one cell in from a corner and is turned four times, like the other motifs.
- A cell the photograph would cover is left out, rather than drawn underneath it. That means cells within the circle's radius plus 1.5 cells.

**Wiring.**
- `FacultyMotifDefs` gains `#nid-motif-corners`, with a 48-cell viewBox.
- Each bed wraps its craft cells in `.nid-field-craft` and adds one `<use class="nid-field-motif nid-motif-f0">` of it.
- The nearest `[data-theme]` picks the layer and the stream, as in §111.
- Both beds take the same corners. The craft Pride bed is the denser of the two; a different composition per bed is a TODO(designer) if they should differ.

**Verified** in `next dev`:
- Under Tanjore, the Notable Alumni tile's bed shows the lens aperture in its four corners round the portrait.
- Both beds on `/en` paint the motif layer.

## 114. The portrait bed continues the alumni field round the photograph

The project owner asked (2 Dec 2026) for the portrait frames on Notable Alumni and Pride of NID to blend with the motifs to their left. **This replaces §113's corners**, which put the stream's seed in each corner.

**Why it can blend.** The tile is two equal squares on the same 48-cell grid at the same size:

| Half | What it draws |
|---|---|
| Left: the alumni field (`PatternFieldAlumni`) | The stream's lattice, 2×2 |
| Right: the portrait bed | The photograph, a circle 4/5 wide, on its bed |

**What the bed draws now.** The `corners` composition (`scripts/compose-faculty-motifs.py`) is that same lattice tiled 2×2 on the bed, with every cell inside the photograph's radius plus 1.5 cells taken out.

- **No seam.** The bed starts on a unit boundary (48 ≡ 0 mod 24), so the field runs on into it.
- **Whole seeds.** The quarter seeds where the squares meet join into whole ones, and the lattice shows all round the portrait.

**The alternative.** I also built a version with only the corner quarters. The owner chose the continued lattice.

**Unchanged.** The composition's name and its wiring (`#nid-motif-corners`, one `<use>` per bed) stay as §113 set them up.

## 115. Sparser motifs: no two filled cells share an edge

**The rule.** The project owner asked (2 Dec 2026) for less dense motifs: no two adjoining cells filled. Read as: no two filled cells share an edge. Diagonal neighbours are allowed, which is how the craft fields draw their dotted lines. The rule applies to every composition, the fields, the strips and the portrait beds, and the edge-touching count across the grids is 0.

`scripts/compose-faculty-motifs.py` enforces it in two steps:

1. **Thin each seed to a checkerboard.** An odd-sided seed's mirror and quarter-turns keep every cell's parity, so a square seed stays symmetric. Of the two parities, the one that keeps more of the drawing wins. Seeds are no longer widened to even sides, which §111 did, because widening doubles the middle column and so makes touching pairs.
2. **`sparse()` cleans up where copies meet.** After composing, it removes any cells that still touch, where seed copies or dots meet. Cells go a whole quarter-turn orbit at a time, most crowded first, so a four-way-symmetric composition stays four-way symmetric.

**The cost.** Solid shapes become dotted outlines. The lota reads as a lota of dots, which suits the craft fields' register.

## 116. The fields carry the disciplines; the faculty icons are evened out

### Motifs that stand for the disciplines

The three pattern fields now draw three of the stream's **disciplines**, one each. The brand strips, the alumni square and its portrait bed keep the **stream's** own seed, so each theme reads as a family.

The discipline seeds are drawn like the stream seeds, 7 cells across. Each is a hint of the discipline, not an illustration of it. They are mapped in `STREAM_DISCIPLINES`:

| Stream | Pinwheel (Field 1) | Lattice (Field 2) | Mandala (Field 3) |
|---|---|---|---|
| Industrial | Product (an exploded box) | Furniture & Interior (a moodha) | Ceramic & Glass (a cup and a bottle) |
| Communication | Graphic (a letter on its grid) | Animation (a bouncing ball) | Film & Video (a clapperboard) |
| Textile, Apparel & Lifestyle | Textile (warp, weft, shuttle) | Apparel (a kurta) | Lifestyle Accessory (a potli) |
| Design for Digital Futures | Interaction (a tap ripple) | Information (a line through its data) | Digital Game (a maze) |
| Spatial Experience | the stepwell | the stepwell | the stepwell |
| Interdisciplinary | Retail Experience (an awning) | Strategic Design Management (a target) | Retail Experience |

**Where the mapping comes from.**
- The CMS faculty records, except that Design for Digital Futures takes IT Integrated Design's disciplines.
- Spatial Experience has none until NID says which programmes it holds.
- TODO(review): content — confirm each stream's disciplines with NID.

**Which compositions are new.** The composer now emits `strip` and `alumni` as well, both 24-cell, from the stream's seed:
- `BrandStrip` tiles `#nid-motif-strip`.
- `PatternFieldAlumni` tiles `#nid-motif-alumni`.
- `corners` still continues that lattice round the portrait (§114).

**Not built yet.** A discipline's own page drawing its own seed. Six seeds (Toy & Game, Transportation, Universal, Exhibition, Photography, New Media) are not yet drawn, since no field shows them. Both done in §120.

### The faculty icons at one weight

Measured as inked pixels and bounding box, the icons ran from 168 to 612 pixels: Textile thin, Spatial and Communication dense. They now sit within 212–372, five of them in a 24–26px square box:

| Icon | Change |
|---|---|
| Communication | The 3px sprocket band became a 1px frame with sprocket dots; the lens is a little smaller |
| Spatial | Its terraces are dotted treads between solid landings |
| Textile | Thirteen whole 4×4 dots on a 5px pitch, symmetric both ways |
| Design for Digital Futures | Larger dots inside the kolam loops |
| Interdisciplinary | Two square-on squares, open, interlocked, the overlap in a third accent |
| Industrial | The lota is unchanged, 20×26 by nature |

The grids in `design/assets/faculty-icons/` are the source of record. The Figma components still show the earlier drawings.

## 117. The home page's motifs weave in

**The direction.** The project owner asked (2 Dec 2026) for the motifs to appear gradually when the home page loads, "as if a fabric is slowly spreading over the homepage". The weaving version was chosen over an unrolling cloth or a dye spreading from the centre.

**What it does.** On the first home visit of a session:
- Every motif unit fills row by row, top to bottom, in twelve steps of two cells, like weft laid on a loom.
- The units start in order down the viewport, then a little left to right: 1.1s down, 0.35s across, 0.45s per unit, about 1.9s in all.
- The brand strips unroll left to right.
- Text and photographs are never held back, and nothing moves or scales. Only which cells show changes, so it stays inside the motion rules (CLAUDE.md, Icons and motion).

**How.**

| Piece | Role |
|---|---|
| `THEME_SCRIPT` | Sets `<html data-fabric="pending">` before first paint, so no motif flashes and then vanishes. It does this only on the home page (one path segment, `/en`), only if `sessionStorage['nid-fabric']` is unset or the URL carries `?fabric`, and never under `prefers-reduced-motion: reduce`. |
| `globals.css` | While `data-fabric` is set, every motif piece is clipped shut: field units, the alumni square's `<use>`s, the portrait beds, and the strips' motif `<rect>`. |
| `FabricReveal` (`src/components/home/FabricReveal.tsx`, mounted by `HomeGrid`) | Stamps each piece's `--nid-weave-delay` from its place in the viewport, switches to `"weaving"`, records the session, and removes the attribute once the last piece is done. |

**Safety.**
- If `FabricReveal` never runs, `"pending"` opens everything after 3s on its own, so a failed script can only delay the motifs, never hide them.
- Its clean-up timer is not cleared on unmount. React runs effects twice in development, and a cleared timer left the page in `"weaving"`.

**Replay.** Add `?fabric` to the home URL.

**Template-string trap.** The first draft matched the home path with a regex inside `THEME_SCRIPT`. In the template literal, `\/` loses its backslash, the inline script threw a SyntaxError, and the theme code stopped running too. The path test is now `pathname.split("/").filter(Boolean).length === 1`, which has nothing to escape.

**Verified** in `next dev` under Indigo (light):
- The first frame shows text and photographs with no motifs.
- Mid-way, fields are half-woven.
- At about 2s, everything is open and `data-fabric` is gone.
- A second visit in the session plays nothing.
- No console errors.

## 118. The six themes get names of their own

The project owner asked (2 Dec 2026) for the themes to have their own names: one or two words, a little creative, not direct. Each name looks at its stream sideways, and at its palette:

| Theme | Faculty stream | Palette (internal id) |
|---|---|---|
| Kiln | Industrial Design | red clay (`terracotta`) |
| Lantern | Communication Design | ochre gold (`tanjore`) |
| Loom | Textile, Apparel & Lifestyle Design | deep blue (`indigo`) |
| Circuit | Design for Digital Futures | teal (`peacock`) |
| Threshold | Spatial Experience Design | earth brown (`henna`) |
| Confluence | Interdisciplinary Design Studies | plum (`lotus`) |

**Where the names are used.**
- The names are `themeName` in `design/assets/faculty-icons/faculties.json`, beside the stream's own `name`.
- `THEME_LABELS` uses them, so the theme menu shows them.
- The Our Themes cards show the theme's name, with its faculty stream under it.
- With names this short, the menu row is back to the board's one-line 48px row (NID-CONTEXT §3.5), undoing §110's `min-h`.

**Unchanged.**
- The internal ids stay as they were. No visitor sees them.
- The faculty icons and the components named for the streams keep the streams' names.

## 119. Static-content markers: a red dot on every box the CMS did not fill (temporary)

**Decided 1 Dec 2026 (the user), built 1 Dec 2026.** While the custom CMS is built and the
content is moved, reviewers need to see which boxes on a page are still the front end's. A box
whose content did not come from the CMS in this build carries a small red dot in its top-right
corner; hovering it shows where the content comes from. One flag turns every dot off, and off is
the default. The whole feature is temporary and comes out with the recipe in DEVELOPER-MANUAL,
"Removing the static-content markers".

### What counts as static

- Anything a page shows from a fixture (`src/lib/content/fixtures/*`): a fixture slot the merge
  keeps beside CMS slots, a held section (`hold`, Charter's Mandate), a fixture card photo
  (`photoFallback`, award portraits), and the fixture-only pages (CTL, Pride of NID).
- The static modules: home-content.ts, nav-content.ts, footer-content.ts, academic-calendar.ts,
  kmc.ts; research-centres.ts / regulatory.ts / resources.ts where they put labels or groups on
  screen; editorial extras that exist only on fixtures (pull quotes, `KEY_INFO`, the APPLY
  table's URL).
- Page copy in `messages/en.json`: the `Home` namespace (and `OurThemes`, until §110 removed it).
  **Refined (decision 3):**
  inside `Home`, generic labels — overlines, CTA labels such as "All news" — are interface
  strings; tile copy (titles, bios, quotes, body text, dates, book titles) is content, and static.
- An image served from `public/` in a CMS-fed slot (Home's hero still, decision 2).

**Not static:** interface strings (every other namespace), design (pattern tiles, motifs,
palettes, layout, the §77 placeholder boxes, the six themes' names and streams — decision 6),
values computed from CMS data (archive years,
faculty grouping, sorting), and route tables that put nothing on screen (pages.ts, links.ts).
In a FIXTURE build everything is static, so every box has a dot; the dots mean something in LIVE.

**Two counts.** The build summary prints them, markers on or off:

```
STATIC     132 content boxes on 51 pages (markers on|off) + site-wide on every page: footer.social
NAV        216 navigation boxes (back links, sibling bands, sub-page rails) on 176 pages
```

NAV is apart because it cannot reach 0 through content work: the CMS sends no parent or sibling
relationship (NID-CONTEXT §8.1), so every back link (its label is nav-content.ts's route table),
sibling band and sub-page rail is the front end's until the backend sends the page tree. **The
markers come out when both read 0.**

### The flag: no production guard, by decision

`NEXT_PUBLIC_STATIC_MARKERS=on` turns them on; anything else, or unset, is off. It is read in one
module, `src/lib/static-markers.ts`, and inlined at build time (the pages are static), so local,
Vercel Preview and Vercel Production behave alike and a changed value applies at the next build
or deploy. No client component imports the module: BackNav and the header receive a prop. Off,
`staticMark()` returns `{}` and nothing reaches a page: no attribute, no `data-static-markers` on
`<html>`, and the CSS block matches nothing. `npm run screenshot`, `screenshot:live` and
`verify:a11y` force it off.

### How it works

- **Provenance is the loaders'.** Each records a slot through `markStatic(staticSlots, slot,
  source)` and returns `staticSlots` beside the model (PageData, HomeContent, SiteChrome, the
  article, awards, archive, discipline and faculty responses), as `railLinks` and `groupedItems`
  already ride; content-model.ts is untouched. page-adapter.ts records what the merge **kept by
  reference** from the fixture: the fixtures are snapshots of the CMS and often equal it word for
  word, so equality would mark CMS text as static; a value the adapter replaced is a new object.
  The steps after the merge (B.Des key info, the disciplines swap, the award records, the archive
  years, the photo fallback, the lab parts, the Sitemap) mark or unmark where they run.
- `staticSlotsOf()` keeps only boxes that render, gives a whole static section one dot and no
  more, turns page contacts that a template draws in the first text section's column into that
  column, and reports the counts. Slot ids: `title`, `hero`, `intro`, `keyInfo`,
  `keyInfo:<label>`, `contacts`, `railLinks`, `backNav`, `derived.subPageLinks`,
  `derived.siblingBand`, `section:<id>`, `title:<sectionId>`, `column:<sectionId>`,
  `quote:<sectionId>`, `item:<sectionId>:<itemId>`, Home's tile ids, and the chrome's `menu` and
  `footer.<unit>`.
- **The dot never adds an element.** Components spread `staticMark(source)` onto an element they
  already render. A text or links section is a run of sibling cells with no root (§33), so its
  dot is on its first cell, the title; a cards, rail, notices or student-work section has a
  subgrid root, which takes it. Home's tiles take it on HomeGrid's cell, not the Tile, whose
  `overflow-hidden rounded-pill` would clip it. The menu takes it on the drawer's `<nav>`, never
  the dialog panel (`absolute`) or the header (`sticky`). Making a marked element `relative`
  moves nothing: every absolutely positioned descendant (TileImage, a card's stretched link, the
  campus card's photo) already has a nearer positioned ancestor (a Tile, ThumbCard, PersonCard,
  AlumniCard, TileImage's own box), and no marked element was positioned before.
- **CSS**, one block at the end of globals.css: a 10px circle 6px from the top and right,
  `--nid-static-marker: red` (the one non-token colour in `src/`, a named colour that
  lint-tokens.mjs passes), a 2px ring in `surface-page`, `z-index: 30` (above a card's `z-10`,
  below the sticky header's 40 and the drawer's 50), `pointer-events: none`,
  `forced-color-adjust: none` (forced colours would otherwise erase it). `content: "" / ""` at
  rest and `attr(data-static) / ""` on hover: empty alternative text, so nothing reaches the
  accessibility tree. On hover the dot becomes a caption-size label on `surface-page` with a red
  ring and `text-primary` text (caption text on red fails 4.5:1), instantly, no transform.
- **Colour.** No red, error or danger token exists in design/tokens. Red against the ring reads
  3.34:1 to 4.97:1 in all twenty theme × appearance states (lowest: Peacock dark), so the dot
  holds on photos, raised, accent and inverse surfaces. The Accessibility panel's invert and
  saturation modes turn it cyan and grey; accepted.

### The inventory (LIVE, 1 Dec 2026 after decisions 1–4; 2 Dec 2026 after decision 6)

Decisions: navigation boxes on their own line (1); Home's hero dotted, its still is
`public:/home/hero-forest.jpg` whatever the log says (2); the news tile not dotted (3); a dot on
each of 22 board titles over CMS bodies (4); in the footer, the social row only (5).

**Decision 6 (2 Dec 2026, on merging main's §109–118): no dot on the Our Themes cards.** The six
themes, their names and their streams are design-owned: `faculties.json`, generated by the design
scripts (`npm run generate:faculty-icons`), like the header's theme menu, which has no dot either.
The CMS has nowhere to send them (the `our-themes` document has no sections), so a dot there could
never clear and STATIC could never reach 0. The ten `messages:OurThemes` cards counted before were
the palette stories §110 removed. For the backend clean-up list: the CMS's `/public/themes` still
lists the old palettes (Peacock, Default), and its `our-themes` intro still says "Ten palettes".

| Page | Static content boxes | n |
|---|---|---|
| / | hero still; statement, study, academic, national-importance, alumni, drawing-dialogues, pride, campuses, shifting-paradigms, director, faculty, research, young-designers, kmc | 15 |
| /about | contacts; News and Campuses sections; 2 award cards' portraits | 5 |
| /about/campuses | column of About (the page contacts); titles "The Three Campuses", "Visiting NID" | 3 |
| ahmedabad · bengaluru · gandhinagar | the "Programmes" key-info row; title "About the Campus"; Services (held) · Research · Workshops | 3 each |
| /about/charter | contacts; Mandate (held); The Ten Mandates | 3 |
| /about/directors-message | 2 pull quotes | 2 |
| /about/history | key info; The India Report, The Sarabhais, Convocation Through the Years, Past Directors, Faculty Stalwarts | 6 |
| /about/news-events | the Archive row's "Older" link | 1 |
| /about/news-events/archive | title | 1 |
| /about/student-awards | 2 rows' portraits | 2 |
| /careers | Important | 1 |
| /people/pride-of-nid | title, standfirst, 7 sections | 9 |
| /programmes | the six programme cards; column of Curriculum Objectives ("Read more") | 2 |
| /programmes/bdes | key info (`BDES_KEY_INFO`); Apply URL; title "Apply"; Apply's column | 4 |
| /programmes/mdes | Apply URL | 1 |
| /programmes/fdp | About's column (the CTL link, §103) | 1 |
| /programmes/ctl | title, standfirst, About | 3 |
| /programmes/bdes/animation-film-design | the demo's Resources | 1 |
| /programmes/resources | title, standfirst, 5 group headings | 7 |
| 14 labs | the "Faculty" key-info row | 14 |
| /regulatory/rti | On this website | 1 |
| /research | hero; Natural Fiber's and Railway's card photos | 3 |
| bamboo · handloom · icic | title Activities · Purpose · Approach | 1 each |
| ipr | titles "Role of NID's IPR Cell", "Recognition" | 2 |
| natural-fiber · railway | key info; title Mission & Vision · Focus Areas | 2 each |
| nid-press | Catalogue | 1 |
| /sitemap | 9 sections from nav-content.ts; title "Resources" | 10 |
| /study | Academic Notifications, Life at NID, PM Vidyalaxmi | 3 |
| /study/admission | key info; B.Des, M.Des, Ph.D; title "How to Apply" | 5 |
| /study/life-at-nid | key info; Hostel's column (email, phone) | 2 |
| /study/notifications | key info; title "Downloads"; its contacts column | 3 |
| /study/pm-vidyalaxmi | standfirst; key info; title "About the Scheme" | 3 |
| /study/young-designers | standfirst; key info | 2 |
| **Total** | **51 pages** | **132** |

Plus the footer's social row on every page, and **NAV 216** on 176 pages: 170 back links (every
page with a `derived.backNav`, the articles, archive, gallery, the four faculty views), 40
sibling bands, 6 sub-page rails. The header menu is the CMS's (no dot); so are the footer's link
columns, contacts and partner logos.

**Count, before and after.** Step 0 reported 114 content boxes; decision 2 adds 1, decision 4
adds 22 (137). Step 1 found five more that Step 0 missed, all by the rule that a CMS section's
column that is wholly static is its own box: /programmes (Curriculum's "Read more"), B.Des
(Apply's link), FDP (About's CTL link), Life at NID (Hostel's email and phone), Academic
Notifications (Downloads' contacts). **142.** Decision 6 takes away Our Themes' ten cards, the
page's only content boxes (its back link is NAV): **132 on 51 pages**.

### The 16 board titles over CMS bodies (decision 4) — each is a backend/content ask

The CMS's section is titled otherwise; the page shows the board's name. The ask in each case:
the CMS title should be the designed one (or the section split, where one CMS section feeds
several board sections).

| Page | Board title | CMS section |
|---|---|---|
| /about/campuses | The Three Campuses; Visiting NID | About (blocks 4, 5) |
| ahmedabad, bengaluru, gandhinagar | About the Campus | About |
| /programmes/bdes | Apply | About (after the standfirst) |
| /research/bamboo | Activities | About (block 2) |
| /research/handloom | Purpose | About (block 2) |
| /research/icic | Approach | About (block 2) |
| /research/ipr | Role of NID's IPR Cell; Recognition | About (blocks 2, 3) |
| /research/natural-fiber | Mission & Vision | About (block 2) |
| /research/railway | Focus Areas | About (block 2) |
| /study/admission | How to Apply | Admissions |
| /study/notifications | Downloads | Notifications |
| /study/pm-vidyalaxmi | About the Scheme | About |

Plus the five lab group headings (resources.ts) and the Sitemap's "Resources" (getSitemap.ts),
which have no CMS source at all.

### Where the `[cms]` logs and the boxes disagree — TODO(review), the logs

Not fixed here, by decision: the logs stay as they are, and nothing makes them read
`staticSlots` (that would tie them to a module that will be deleted). Each is a follow-up:

1. Home: `api=hero(film from api; still: no altText)` — the visible still is static.
2. /about: `static=section:student-awards` — the cards are the CMS's records; only two portraits are the fixture's.
3. /programmes/bdes: `static=section:disciplines` — the CMS's eight discipline records replace it.
4. /programmes/bdes: key info (`BDES_KEY_INFO`) and the B.Des/M.Des Apply URL — static, not logged.
5. /programmes/phd: "dropped 1 LINK block" — that block is the Apply button's URL.
6. Ahmedabad: Services & Centres is held on the fixture, logged as a note, not under `static=`.
7. The campus pages' "Programmes" key-info row — static, not logged.
8. The Study children's key info, Natural Fiber's and Railway's — no config touches key info, so it is never logged.
9. /about/news-events: `static=section:archive(no link model)` — its year links are computed from CMS items.
10. Director's Message: the pull quotes ride beside CMS bodies, not logged.
11. Articles: `static=…,siblingLink(feed),allNewsLink` names the CMS's next article and an interface string; events print `static=none`, but their back link is static.
12. Labs: the "Faculty" key-info row — static, not logged.
13. Faculty members: `derived.backNav` is the CMS directory's title, but the rendered back link is nav-content.ts's — not logged.
14. /sitemap: the nine nav sections — not logged.
15. CTL, Pride of NID and the Resources landing print no `[cms]` line at all; the 16 board titles above are logged as `api=section:…`.

### Removal footprint (50 files)

`src/lib/static-markers.ts` (delete); eleven loaders (`markStatic` calls, `staticSlots` fields,
one `staticSlots` parameter on getPage's later steps); three templates, seven section components,
SiblingBand and parts.tsx, six spine components, three card components, Header and
MainMenu, HomeGrid, the root layout and eight page files (a `staticMark` prop or spread each);
the CSS block; the summary block; three `package.json` scripts; `.env.example`; CLAUDE.md. Every
added line outside the three whole blocks (CSS, summary, `.env.example`) names the feature, so the
grep finds all of it, and the recipe was rehearsed (below).

### Verification (2 Dec 2026)

Baseline `a31a91d`, FIXTURE and LIVE, each built in its own git worktree; the marker tree and the
removal dry run in two more. LIVE is nidapi.smartdiner.co. R is §100's normalisation (build id,
chunk and media names; DOM with scripts removed; the payload resolved as one tree), with §73's head
rule for LIVE. The comparer caught five planted changes before it was trusted.

- `tsc` clean, `npm run lint` clean, both builds exit 0, every `[locale]` route `●`/`○`. LIVE: 181
  pages, 249 documents, 0 failed, 94 floors, 0 short.
- **Flag off.** R against the baseline: FIXTURE 634 of 634 files, LIVE 1285 of 1285. No page file
  (HTML, RSC, segments) carries a marker name. Client JS has no `data-static` or `static-markers`.
  Six chunks keep the prop *name* `staticMark` (BackNav, Cta, Header, MainMenu), which renders
  nothing. The CSS block is in the CSS and matches nothing. The server chunks hold the module.
- **Flag on, LIVE.** The summary reads `STATIC 142 content boxes on 52 pages` and `NAV 216 … on 176
  pages`. The loaders' count equals the inventory above on all 52 pages. In the browser every page
  matches the loaders, except that nine pages draw no back link on a direct visit: Director's
  Message, Campuses, Charter, History, Our Themes, News & Events and the three campus pages render
  BackNav without a fallback, so with no previous page there is no box and no dot (§45). Reached
  from their parent, all nine match, back link dotted. NAV counts those back links either way.
  The static HTML has one dot fewer on 162 pages for the same reason: BackNav draws after hydration.
  Header: no dot on any page. Footer: the social row only.
- Spot checks: History dots key info, The India Report, The Sarabhais, Convocation, Past Directors,
  Faculty Stalwarts, not Origins. Home dots the hero still and 14 tiles, not news, not the patterns.
  CTL and Pride of NID: every box.
- `VERCEL_ENV=production` with the flag on: the dots render, same 373 attributes. No guard.
- **Screenshots.** Seven pages (Home, History, CTL, Pride of NID, Senate, an article, a lab) at 1440
  and 390, light and dark, Peacock and Tanjore: 56 a side. With the dots' `::after` hidden, every
  shot equals its flag-off shot pixel for pixel. Chrome's GPU raster had to be turned off first:
  with it, two flag-off captures differed from each other. The two Senate shots that still moved
  (its portraits) match a second flag-off capture byte for byte.
- **Accessibility.** axe on the same seven pages, 28 runs a side: the same rules on the same nodes,
  flag on and off (`color-contrast` only, already there). verify:a11y's checks on the LIVE flag-on
  build: 26 pass. One fails, "one `<h1>` per page", on three LIVE redirect aliases
  (`drawing-dialogues-calibration-…`, `north-east-artisans`,
  `shifting-paradigms-design-education-next`). Their prerendered HTML has no `<h1>` at `a31a91d`
  either, flag off. The check reads files, not the 308, and was written for FIXTURE builds, which
  have no aliases. `npm run verify:a11y` (markers forced off): 27 passed, 0 failed.
  `npm run screenshot`: 200 shots, exit 0, no `data-static` in its build.
- **Removal dry run**, the recipe applied as written: the grep finds nothing; `src/`, `scripts/`,
  `package.json`, CLAUDE.md and DEVELOPER-MANUAL come back byte-identical to `a31a91d`. `tsc` and lint
  clean, both builds exit 0, R against the baseline: FIXTURE 634 of 634, LIVE 1285 of 1285, and no
  marker name left in any output. Two wording gaps found and fixed in the manual: `.env.example`'s
  block takes the blank line before it, and the "names `static-markers`" rule must not take the
  `<html>` line in `[locale]/layout.tsx`.

### After merging main's §109–118 (2 Dec 2026)

PR #15 was merged with main at `a9124f1` (PRs #5–#14), not rebased. This section was §109 and
collided with main's Foundation Programme §109; it is §119 now, and every citation of the markers
(`.env.example`, CLAUDE.md, DEVELOPER-MANUAL, build-summary.mjs, globals.css, getHome.ts,
static-markers.ts) says §119. Main's own §109 citations (cms-floors.ts, getFaculty.ts,
not-disciplines.ts) are unchanged. Conflicts: this section against main's ten; `[locale]/layout.tsx`
(main's `FacultyMotifDefs` beside the header's mark), `HomeGrid.tsx` (two imports), and Our Themes,
which takes main's six cards and keeps only its title and back-link marks (decision 6). Removed with
the cards: getPage.ts's `card:` mark and its `THEMES` import, `staticSlotsOf`'s `card:` loop, and
ThemeCard's prop (ThemeCard is main's file again; the footprint is 50 files).

Main's other changes add no static box: the Foundation filter (getFaculty, getDisciplines, the
campus disciplines) regroups CMS records, a computed value; the motifs, the weave (§117), the strips
and the portrait beds are design; the theme menu's names are interface.

- `tsc` clean, `npm run lint` clean (lint-notes: 119 sections). FIXTURE and LIVE builds exit 0,
  every `[locale]` route `●`/`○`. LIVE: 248 documents, 0 failed, 94 floors, 0 short.
- **Flag off**, R against `a9124f1` (origin/main, its own git worktree), §100's normalisation and
  §73's head rule for LIVE: FIXTURE 634 of 634 files, LIVE 1285 of 1285. The comparer caught five
  planted changes (HTML text, a `data-static` attribute, an RSC class name, a segment's text, a
  `.meta` field) and left no RSC reference unresolved. No page file carries a marker name; no client
  JS has `data-static`; the CSS block is in the CSS and matches nothing.
- **Flag on, LIVE:** `STATIC 132 content boxes on 51 pages`, `NAV 216 … on 176 pages`. The branch
  before the merge (`3302631`), built against the same CMS the same day, still reads 142 / 216, so
  the CMS did not move: per page, the loaders' slots differ only by Our Themes' ten `card:` slots.
- **Screenshots**, Home and Our Themes at 1440 and 390, reduced motion on (so the §117 weave does
  not run; `data-fabric` absent), Chrome's GPU raster off: with the dots' `::after` hidden, flag on
  equals flag off pixel for pixel, and two flag-off captures equal each other. Dots shown: Home 16
  (15 tiles, the social row), Our Themes 1 (the social row; no back link on a direct visit).
- `npm run verify:a11y` (markers forced off): 27 passed, 0 failed. The removal grep finds every
  added line outside the three whole blocks (383 of 383 against origin/main).

## 120. A discipline page tiles its own motif

Each discipline page (`/programmes/{bdes|mdes}/<discipline>`) draws **its own** seed in its two
brand strips, below the header and above the footer, where every other page draws its stream's.
The pattern fields elsewhere are unchanged (§116), so a discipline gets its moment on its own page
and the stream stays the family everywhere else.

**The motif.** The discipline's seed as the strip's pinwheel (`sparse(pinwheel(seed))`): the same
composition the stream strip uses, so the strip keeps its rhythm and only the drawing changes. The
composer writes one per discipline to `design/assets/faculty-icons/motifs/disciplines/<slug>.txt`,
keyed by the route segment (the CMS slug without `-bdes` / `-mdes`), so B.Des and M.Des pages of
one discipline share it. The generator turns them into `src/components/faculty/discipline-motifs.tsx`.

**The six new seeds**, drawn as §116's are (7 cells, a hint, not an illustration):

| Discipline | Seed |
|---|---|
| Toy & Game | a lattoo, spinning |
| Transportation & Automobile | a car on its two wheels |
| Universal | a ramp, the way up for everyone |
| Exhibition | frames on a wall, an object on its plinth |
| Photography | a camera and its lens |
| New Media | a pointer |

That makes 20 seeds for the 20 disciplines the CMS publishes. None of the six is in
`STREAM_DISCIPLINES`, so no stream's fields change. Exhibition and Photography are Communication
Design in the CMS, but Communication's three fields already draw three disciplines. TODO(review):
content — Spatial Experience Design still has none, and Exhibition may belong there.

**How it is wired.**
- `DisciplineMotifDefs` renders the one `<symbol id="nid-motif-discipline">`, once, on the
  discipline page only. The locale layout's sprite stays the streams' (20 more symbols on every
  page would be dead weight on 110 pages).
- `BrandStrip` takes `motif`, the symbol id its motif layer tiles; the default is
  `nid-motif-strip`, so every other page renders the element it always did.
- **The trap.** The strip's motif is a `<pattern>` the rect fills with `url(#id)`, and a URL
  reference resolves to the *first* element with that id in the document. The menu drawer's strip
  comes before the page's, so with one shared id the discipline strips painted the drawer's
  pattern, the stream's motif, though their own pattern held the discipline's. Caught in the
  browser, not the build: the HTML was right. A strip tiling another symbol now names its pattern
  after it (`nid-brand-strip-nid-motif-discipline`).
- `SecondaryTemplate` takes `discipline`. It passes the discipline symbol to both strips only when
  `hasDisciplineMotif` finds one. A discipline the CMS adds later, with no seed drawn, keeps its
  stream's strip rather than an empty band.
- The fills are `var(--nid-motif-a|b|c)` under `.nid-motif-f0`, the stream strip's own, so the
  visitor's theme colours it. Under a theme with no stream (Dark contrast's Yoga, a hidden
  palette), `faculty-fields.css` hides the motif layer and the craft strip shows, as on every page.

## 121. Website review, 1 Dec 2026: no logo in the closing band, calendar rows link to the list

Two items from the content team's review sheet (tracked in Plane as NID-15 and NID-16).

### The closing band carries no wordmark

"Remove NID logo at bottom" (Home). The NID wordmark sat at the left of the band that closes every
page, under the footer. The band is one component with twelve call sites (Home, the primary,
secondary and article templates, and the eight About pages that draw their own), so the wordmark
is gone from every page, not only Home: the band is meant to read the same everywhere. The
header's wordmark is untouched.

`BrandStrip`'s `logo` prop is now `closing`. It keeps the closing band's spacing (§43's
`calc(1.5 * var(--nid-grid-row-gap))` above, `pb-2` below; the `pb-2` is gone since §206) and draws no wordmark. The `gap-6` and
`pl-6` existed only to set the wordmark off from the pattern and are gone with it, so the closing
pattern now starts at the left edge as the opening one does.

`Wordmark` loses what only the closing band used: the `accent-secondary` tone and the `ariaHidden`
prop. The header's two marks render as before.

### The calendar rows link to /study's list

"Roll over feedback not working" (Academic Calendar). The rows had no hover because they had no
link: a calendar entry has no page and no URL (§73), and an unlinked row shows no affordance on
purpose. Each row now links to the Academic Notifications list on `/study`, the same list the
tile's CTA opens, at `#academic-calendar`. That gives the row the linked-row treatment (rule to
`border/default`, arrow revealed) plus the label turning `accent/primary`, as a news row's headline
does.

The anchor is a fixed id, `ACADEMIC_CALENDAR_ANCHOR` in `academic-calendar.ts`, set on
`NoticesSection`, not the section's own id: `page-adapter.ts` may replace a section's id with the
CMS's. `scroll-mt` clears the sticky header (50px, 60px from `tablet`) plus one row gap. On `/study`
the rows stay unlinked: they would link to themselves.

When the CMS sends calendar entries with a URL (§73's TODO), each row should link to its own entry
instead, and the anchor can go.

### Verification (3 Dec 2026)

This section was §120 until main's §120 (a discipline page's motif, PR #16) was merged in; the
merge kept both, `<BrandStrip closing motif={stripMotif} />` in SecondaryTemplate. The merged
tree (`99277d2`) built in a scratch copy, the baseline origin/main (`e63f64a`) in its own git
worktree, FIXTURE and LIVE each.

- `tsc` clean, `npm run lint` clean. Both builds exit 0, every `[locale]` route `●`. FIXTURE 88
  pages; LIVE 181, 248 documents, 0 failed, 94 floors, 0 short.
- **R** against the baseline, §100's normalisation, with the closing-band edit applied to the
  baseline's side; the comparer caught five planted changes first. Every page with the footer (87
  FIXTURE, 177 LIVE) changes only as intended: the closing band has no wordmark and loses
  `gap-6 pl-6`, and the opening band's payload children go from `[false, <svg>]` to `<svg>`, the
  removed `{logo && <Wordmark/>}` slot, with its HTML unchanged. The discipline pages (1 FIXTURE,
  27 LIVE) keep main's motif in both bands. `/en` adds the four rows' links to
  `/en/study#academic-calendar` with their arrows and label hover; `/en/study` adds the section's
  `id` and `scroll-mt` classes. The header's wordmark is byte-identical everywhere. The pages
  without the footer are identical (6 FIXTURE, 9 LIVE). Before the merge, R against
  `feat/static-markers` gave the same list.
- **Noise, as §73:** the Typekit `preconnect` moves within `<head>` on 2 FIXTURE pages and 1 LIVE
  page. Two builds of `feat/static-markers` moved it against each other too (1 FIXTURE page, 6
  LIVE).
- **Browser**, LIVE, 1440 and 390, light and dark: on `/programmes/bdes/product-design` the closing
  band tiles the discipline's motif, has no wordmark and starts at x = 0, as the opening one does.
  Home's second row on hover: rule `border/subtle` → `border/default`, arrow shown, label
  `accent/primary`; by Tab, a 2px outline. Clicked, it lands on `/en/study#academic-calendar` with
  the title's top at 91.8px under a 60px header at 1440, and 65.5px under 50px at 390. One
  `#academic-calendar`; /study's rows stay unlinked. No console errors.
- `npm run verify:a11y`: 27 passed, 0 failed. axe on `/en`, `/en/study` and the product-design page at the
  same four sizes, against the baseline: the same rules on the same nodes (`color-contrast` on
  `/en` and product-design, already there). It does not flag the four rows sharing one
  destination, acceptable under 2.4.4.

## 122. The motifs move: their squares shuffle and come home on hover, and slide into place on load

The stream motifs' two animations were busy without moving. On hover, a unit cut every cell to the
next colour at once, every 0.38s, ten times over (about 15s of flicker). On load (§117), each unit
was wiped open row by row in 12 hard steps in under half a second. The craft fields' shimmer, which
only the hidden themes show, is unchanged.

**How it got here (2 Dec 2026), so the rejected versions are not tried again:**
1. Crossfades, a colour ripple and a stitched fade-in. Judged too subtle to notice: "I would like
   movement".
2. The rings of each unit rotating about its centre (a quarter turn, then a half), each landing
   where it began. It answered the pointer too slowly at first and, once faster, the whole unit
   spinning was not wanted: "let's just move the squares inside".
3. **This one:** the unit stays put and its squares move, rearrange, and come back to their
   original positions.

**A deliberate exception** to CLAUDE.md's "hover states are colour changes … never a transform",
recorded there beside the linked-tile arrow. This is a pattern's motion, not a control's hover
state. Every square ends where it began, and it is gated on `prefers-reduced-motion`.

**Groups.** `generate-faculty-icons.py` puts every motif cell in:
- a **ring**, by its distance from the unit's centre: under 5 cells, under 8.5, or beyond (of a
  24-cell unit; the 48-cell portrait beds are scaled to match);
- a **set**, alternate columns (`x % 2`). A quarter turn about the centre of an even-sided unit
  flips a cell's parity, so the motifs are not on one checkerboard. The sets are simply
  interleaved columns.

Class `nid-mr{ring} nid-ms{set}`, one path per ring, set and colour. The sprite goes from 6.2 KB to
6.9 KB gzipped.

**How the cells are reached.** The cells sit in a `<use>`'s shadow tree, which no selector from the
page can reach, but custom properties inherit into it. So each cell declares its animations as
`var(--nid-weave-name, none), var(--nid-shuffle-name, none)` and reads its own ring's delay and set's
direction. A unit or piece switches them on by setting the name; changing a name from `none` to a
keyframes name is what starts a run, so names are set only while a run should play. Checked in
Chrome on 2 Dec 2026: animations driven this way run inside a `<use>`, a nested `<use>` and a
pattern fill. Distances are in the symbol's own units, so `2px` is two cells at any size.

**Hover: the shuffle.**
- The two sets slide round a small square loop in opposite directions, two cells a leg: along
  the row, up the column, back along the row, down home. At each corner of the loop the motif is a
  different arrangement of the same squares; at the end every square is back where it began.
- The rings start 0.1s apart, centre first, so the rearranging spreads outward. The centre starts
  with no delay, so the unit answers the pointer at once.
- A loop takes 0.6s (`--nid-shuffle-loop`), 0.15s a leg, on `cubic-bezier(0.4, 0, 0.3, 1)`,
  applied to each leg, so every square eases into each corner and out of it again. The user tuned
  it from one 2s loop through 1.2s × 10 and 0.8s × 18, each time "faster, and longer".
- **Up to 30 loops** (`--nid-shuffle-count`), about 18s, while the pointer stays. When it leaves,
  PatternShimmer lowers the unit's inline `--nid-shuffle-count` to the loop in progress. A running
  CSS animation takes a new iteration count live, so every square finishes the loop it is on and
  stops at home, with no snap. A ring that started later may run one more loop; it still ends at
  home.
- **The run is timed in PatternShimmer**, not by `animationend`: an `animationend` from inside a
  shadow tree is not something to rely on. Its `RING_LAG` (0.2s) must match `.nid-mr2`'s delay.
  Checked in the pane on 2 Dec 2026: a pointer leaving 1.7s in capped the run at 2 loops, and the
  unit stopped at 2.6s.
- Each animated unit is a hit rect and one `<use>`. The motif's four recoloured frames are gone;
  the shuffle needs none.

**Weave: settle into place.**
- In `weaving`, a unit or static motif `<use>` is unclipped and sets `--nid-weave-name:
  nid-settle-in`. The two sets fade in while sliding the last three cells home from opposite
  corners, ring by ring from the centre. Each ring takes 1.3s and eases out to a stop.
- A brand strip is a pattern fill, and its tile inherits from the pattern element, not from the
  strip's rect, so a delay set on the rect cannot reach its cells. The strip itself glides 96px in
  from the left as it unrolls, over 1.8s with an ease-out. The clip is in the rect's own
  coordinates, so it travels with the glide.
- The sweep is slower: 1.4s down the viewport and 0.5s across (was 1.1s and 0.35s).
  FabricReveal's `SETTLE` (1.5s) has to match the CSS: the outer ring's delay plus its 1.3s.
- Pending, the 3s failsafe, and the reduced-motion gate are as §117 left them.

**Checking it in the browser pane.** A page the pane reports as `document.visibilityState ===
"hidden"` does not advance its animations, so screenshots show every motif at rest, as if nothing
ran. Check the visibility first. To see a run without a pointer, add `nid-pattern-unit--running`
to a unit.

## 123. Industry & Online Programmes: a fixture-only Programmes child

`/programmes/industry-online` is built. Until now it was an unlinked row on `/programmes` and the
gate withheld it from every band and from Ahmedabad's link (§70). The CMS has no document for it,
so it takes CTL's road (§103), as Pride of NID did (§108): a `FIXTURES` entry and no
`PAGE_CONFIG`. getPage makes no request, the page is its fixture in both modes, and
`markStatic(staticSlots, "*", "fixture")` marks it whole. The words are the content team's
"Industry and Online Programmes (I&OP)" document (read 4 Dec 2026) as written. No board:
TODO(designer).

| Slot | Source |
|---|---|
| Title | "Industry & Online Programmes": the name the menu, sitemap.json and the `/programmes` card use. The document's "Industry and Online Programmes (I&OP)" opens About |
| Back link | BackNav "Programmes" → `/programmes` |
| Hero | `industry-online-studio.jpg`, the `/programmes` card's photograph and alt |
| Standfirst | the document's ¶1 |
| About | ¶2 |
| Key Objectives | the four objectives as a list (`joinBlocks`), without the lead-in "The key objectives include:" |
| How I&OP Works | ¶5 (conferences to webinars; inputs to the Senate, Standing Committee and Governing Council) and ¶6 (the short-format initiatives under the I&OP umbrella; the consultancy scheme) |
| Column 4 | the Contact block: `cep@nid.edu`, `ipp@nid.edu`, `+91 79 26629767 / 746` |
| Band | `programmesBand(PATH)`: "More in Programmes" |

The section titles are ours. The document's only heading is "Contact". TODO(review): content.
The document writes the addresses `cep[at]nid[dot]edu / ipp[at]nid[dot]edu`. They are the same two
addresses, one per row, rendered plainly as CTL's is (§103). The phone is as written. It holds two
numbers, so it is plain text, as on Continuing Education (§80).

`/consulting/continuing-education` describes the same office with the same contacts. It is
unchanged: whether it stays is open with the content team. The day a CMS document exists, the
page takes the usual route: a `PAGE_CONFIG` entry, the slug in `PATH_BY_CMS_SLUG`, a section floor.

## 124. Outreach Programmes, NDBI and Visitor: three fixture-only pages

`/consulting/outreach`, `/consulting/ndbi` and `/people/visitor` are built. Until now each was an
unlinked row: on the `/consulting` or `/people` rail, in the "More in" bands of the built children
(IDS, Continuing Education; Governing Council to Pride of NID), on the Sitemap, and Outreach on
Ahmedabad's Services & Centres. The gate links them now. The static menu (`nav-content.ts`) always
linked them, but a LIVE build replaces it with the CMS's menu (§85). That menu has no Consulting section
and no People children, so in LIVE none of the three is in the menu. TODO(review): backend. The CMS has
no document for any of the three, so each takes CTL's road (§103), as Pride of NID (§108) and
Industry & Online (§123) did: a `FIXTURES` entry and no `PAGE_CONFIG`. getPage makes no request,
the page is its fixture in both modes, and `markStatic(staticSlots, "*", "fixture")` marks it whole.
`PAGE_ID.consultingNdbi` and `PAGE_ID.peopleVisitor` are new; `consultingOutreach` already existed.
The words are the content team's documents, read 4 Dec 2026, as written, built through
`richParagraphs` and `joinBlocks`. No boards: TODO(designer). None has a photograph, so each route
passes `heroPlaceholder={false}`. `publishedAt` is each document's last-modified day in Drive, since
`null` would mean draft.

| Slot | Outreach Programmes | National Design Business Incubator | Visitor / President of India |
|---|---|---|---|
| Source | "about Outreach.docx" | "National Design Business Incubator (NDBI)" | "President of India" |
| Title | the menu's, sitemap.json's and the rail's | the same; the document adds "(NDBI)" | sitemap.json's; the menu writes "Visitor/President of India" |
| Back link | "Consulting & Entrepreneurship" → `/consulting` | the same | "People" → `/people` |
| Column 1 | — | — | key info: "Hon'ble President of India" over "Smt. Droupadi Murmu", the document's heading and the line under it |
| Standfirst | none: the document is one paragraph | ¶1 | ¶1 |
| Sections | About (the paragraph, whole); Design Intervention Areas (five areas, each a bold line and a two-point list) | About (¶2–¶3) | Life and Public Service (¶2–¶4); Association with NID (¶5 to the end) |
| Contacts | none in the document | none in the document | none |
| Band | `consultingBand(PATH)` | `consultingBand(PATH)` | `peopleBand(PATH)` |

**Outreach.** The document calls the consultancy arm "Design Consultancy Services (DCS)". The
content team ruled on 3 Dec 2026 that the name is "Integrated Design Services (IDS)", which `/consulting`
and `/consulting/ids` use, so every DCS reads IDS. The fixture's header records the change. Two things
are left out. The first is the lead-in "Design Intervention areas are:", since the section title says it.
The second is the cover note to the content team that closes the file. The area names are in capitals in
the document and in title case here. The prose model has no numbered or nested list, so "1)" to "5)" stay
in the bold lines. Kept as written: an opening quote that is never closed ("‘Integrated Design Services
(IDS)"), and "programs". TODO(review): content. `/consulting` lists outreach@nid.edu from the CMS, but
the document gives no contact, so none is added.

**NDBI.** The NDBI folder under LAB/CENTRE in Drive was empty. The CMS's `/consulting` document has
an NDBI section that the page leaves unused (§80). It holds one paragraph the document does not (NDBI is
a Section 8 company under the Companies Act, 2013) and a link to `ndbiindia.org`. Neither is added
without the content team. TODO(review): content.

**Visitor.** The two convocation quotations are indented, bold italic paragraphs in the document. The
model has no quotation slot in a section body, and Director's Message's `Blockquote` belongs to that
page alone, so each quotation is an `<em>` paragraph that keeps the document's quotation marks.
TODO(designer). No portrait: the IMAGES folder's "Portraits for New Website" holds only faculty and
staff, and a portrait is never taken from the web. TODO(review): content.

All three section titles are ours, except Outreach's "About", which comes from the document's heading.
TODO(review): content. The day a CMS document exists, a page takes the usual route: a `PAGE_CONFIG`
entry, the slug in `PATH_BY_CMS_SLUG`, and a section floor.

## 125. KMC is built here: `/kmc` and `/kmc/e-resources` (reverses §85)

**Decided** at the 4 Dec 2026 meeting with NID (Ravi, Navin): the Knowledge Management Centre is in
scope. Its content stays as it is on nid.edu. The catalogue, e-databases, e-books and journals stay
external systems, and the pages link out to them. Later, the CMS will let the KMC department add and
edit these links. This reverses §85's decision 1 ("KMC is a different project", 4 Oct 2026), and
§85 is marked superseded but not deleted. Its decision 2 (no `/events` route) stands.

### What the reversal undid

| Where | Before (§85) | Now |
|---|---|---|
| `next.config.ts` | `KMC_TARGETS`: `/kmc/*`, bare and `/:locale`, 307 to nid.edu (10 redirects) | gone; `/kmc` is served here |
| `src/lib/kmc.ts` | nid.edu URLs, "Never build a /kmc route" | `/kmc`, `/kmc#design-classics`, `/kmc#kmc-database`, `/kmc#services`, `/kmc#guidelines`, `/kmc/e-resources` |
| Menu (`nav-content.ts`) | four `external: true` rows; Design Classics and Services opened the landing | internal rows; Design Classics, KMC Database and Services land on their anchors |
| `UNLISTED_PAGES` | — | "Knowledge Management Centre" → `/kmc` (a menu title, not a link), so the back link and the Sitemap can name it |
| Home spine tile | `href` nid.edu, `external: true`; the tile type had `external` for it alone | `/kmc` through the gate; the `external` field is removed from the type, the gate and `SpineTile` |
| Gandhinagar's facilities row | external link to nid.edu | page link to `PAGE_ID.kmc` |
| `legacy-redirects.ts` | KMC deliberately absent | `/academics/kmc` → `/kmc`, `/academics/kmc/e-resources` → `/kmc/e-resources`, 307 until the domain switch like their neighbours |
| `sitemap.json` §07 | `external`, `url`, each child's nid.edu `url`, "separate project" note | those dropped, `liveLegacy` kept. The children Design Classics, KMC Database, Services and Guidelines are anchors on `/kmc` (their `/kmc/<slug>` paths were never pages); e-Resources keeps `/kmc/e-resources` and gains its `liveLegacy`. A new note records this decision |
| NID-CONTEXT §9.1, DEVELOPER-MANUAL | "don't build /kmc" | the decision and where the anchors live |

`content-model.ts` is unchanged. Redirects: 120 Academics + 4 KMC legacy = **124** (was 120 + 10 KMC),
plus Next's own trailing-slash one. `/kmc/database`, `/kmc/services` and the other old `/kmc/<slug>`
redirect sources now 404 like any unknown path. They were the sitemap's never-built child paths.
nid.edu's own fragments `#kmc_database` and `#e_resources` do not match the new ids (`kmc-database`,
`e-resources`), so a bookmarked `/academics/kmc#kmc_database` lands at the top of `/kmc`.
`#guidelines` matches.

### The pages

Both are fixture-only, as CTL (§103): a `FIXTURES` entry and no `PAGE_CONFIG`. (`/kmc` is CMS-owned
since §130, `/kmc/e-resources` since §193; their fixtures are the FIXTURE build's.) FIXTURE and LIVE
render the same file, and `markStatic(staticSlots, "*", "fixture")` marks them whole. The words are
nid.edu's `/academics/kmc.html` and `/academics/kmc/e-resources.html` as read on 5 Dec 2026, NID's
grammar included. Paragraph breaks come from nid.edu's markup, and bodies are built through
`richParagraphs` and `joinBlocks`. No board for either: TODO(designer).

| `/kmc` (PrimaryTemplate, sitemap §07's `primary`) | Source |
|---|---|
| Standfirst | the mission paragraph |
| About | ¶2–¶3. The title is ours: nid.edu gives them no heading. TODO(review): content |
| Quick Links | links section, eight rows: OPAC (external), E-Resources (page), six PDFs (document) |
| Design Classic Collection `#design-classics` | two paragraphs; "Click here to view" (PDF) in column 4 |
| Services `#services` | the paragraph with nid.edu's bold-italic service names; **External Membership**; the membership table; "For Remote login page visit here" in column 4 |
| Contact us `#contact` | body "Dr. Lalitha Poluru, Head KMC"; `Page.contacts` placed here with `contactsIn`: Email, Phone, and the three campus addresses |
| KMC Database `#kmc-database` | paragraph; "Click here to browse" |
| E-Resources `#e-resources` | paragraph and nid.edu's bold line, as written; "More" → `/kmc/e-resources` |
| Guidelines `#guidelines` | the timings table, three bold-led lists, the issue-rules table; nid.edu's closing "For any further information regarding this please contact" as a contact label over `kmc@nid.edu` |

`/kmc/e-resources` (SecondaryTemplate, as RTI) has no hero, standfirst or band, because KMC has no
other child page. Its back link falls back to "Knowledge Management Centre" → `/kmc`. It has six
links sections two-up (E - Databases 10, E - Books 13, E-Journals 57, and the free resources 5 + 5 + 1)
and Copyright and Licensing Restrictions as text. 90 links.

**Deliberate departures from nid.edu**, each in the fixture's header:
- The three obfuscated addresses (`kmc[at]nid[dot]edu`, `kmcpg…`, `kmcblr…`, and Guidelines'
  closing one) are real `mailto:` contacts. Relative hrefs are absolute; the two links to
  e-resources are this site's page.
- "Elizabeth Bramson-Boudreau" (a Google search URL among the E-Journals) is left out as an
  accidental paste.
- nid.edu lists the free e-resources as a two-column table whose link text is the bare URL. Here
  each is a row labelled with its name, in three links sections "Free E-Books", "Free E-Journals" and
  "Free Thesis" (our titles: a links section has no sub-group, and "Free E-Resources: E-Books" broke
  at its hyphen in column 1). TODO(review): content.
- nid.edu strikes through the "f" of "for the academics" (`<s>f</s>or`). The word is kept, unmarked.
- The issue-rules header: nid.edu fills the second row's outer cells with `&nbsp;`. Here
  "Category/Patron Type" and "Fine Per Day (Rs.)" span both rows. The timings table keeps nid.edu's
  single header row ("Hours" and "Circulation Desk Time" each over two columns); its bold "KMC
  Timings" line is the table's caption.
- A lone `<br>` inside a cell is a space, the prose rule (format.ts). A cell's two paragraphs stay
  two.

**Bold reads Regular, site-wide.** Nothing weights `<strong>`, and the browser's `bolder` on
Body/Large's Light (300) is Regular (400). So nid.edu's bold lead-ins ("External Membership",
"General Guidelines …") and bold-italic service names show as Regular, as every `<strong>` in a
section body on the site does (Outreach's area lines among them). **Fixed 6 Dec 2026** in
globals.css's base layer: `<strong>` takes the bold of its body style, SemiBold (600) on Body Large,
Bold (700) in table cells, Body Bold's weight. Every page with bold prose changes, which is the point.

Kept as written: "CRC press - (No. of Titles: 120" (nid.edu closes the bracket outside its link),
"More" (not "MORE"), and "On the arrow mark below "browse e-resources"".

### Tables in a body, not a seventh section type

`Prose` (the one body renderer) takes `table caption thead tbody tr th td`, with `scope`, `colspan`
and `rowspan` on cells only. An attribute anywhere else makes the tag text, as an unknown tag is.
`tableBlock` (format.ts) writes the markup from rows of cells and escapes their text. It writes one
line, so Prose's blank-line split never cuts a table. Type is Body/Base (headers Body/Base/Bold), and
rows are ruled with `border-subtle`, all semantic tokens. The table sits in a wrapper that scrolls
sideways, so the page never does. The wrapper is focusable (a scroller must be reachable by keyboard)
and becomes a named region when the table has a caption.

**Width.** The issue rules are eight columns, and their min-content is set by single words
("Category/Patron" is 124px). With 16px between columns it is 719px wide. With 8px it is 666px, which
fits columns 2–3 at 1440 (684px). The membership rates (356px) then fit a 390 phone (358px). So cells
are 8px apart. Between 1024 and 1439 the issue table still scrolls in its wrapper (643px at 1024). A
smaller face would fit, but Body/Caption is 12px, too small for rules NID publishes. TODO(designer).

**The CMS does not send tables yet.** richText drops a document's table tags, as it drops every tag
outside the set, so a CMS KMC document needs a table rule in the adapter before it can replace this
fixture. Backend ask.

### Two opt-in props, named by section id

- `PrimaryTemplate.anchors` (section id → heading id), passed to `TextSection.anchor`. It puts the
  id on the `<h2>` with the archive's `anchored` scroll margin (clears the sticky header). The model
  has no anchor field. `src/lib/kmc.ts`'s fragments must match the route's map.
- `PrimaryTemplate.labelledContacts` (passed to `TextSection` and `ContactList.labelled`). It shows
  the overline label over a link row too. Everywhere else an email row shows only the address, which
  is right when the label is a kind ("Email"). Here it would drop "Gandhinagar campus".
  Off on every other page, so no other page's markup changes.

### LIVE

In LIVE the header menu is the CMS's whole (§85). When §85 recorded it, the build summary read
`MENU CMS, 7 sections; lacks consulting, kmc, events, industry-connect`, and `PATH_BY_CMS_SLUG` has
no KMC slug. So in LIVE neither the four KMC rows nor the landing are in the menu until the CMS
sends a KMC section (not re-measured here: no LIVE build was run for this change). A `NavItem` also has no
fragment, so the anchored rows need a field the model does not have. TODO(review): backend.

### To migrate into CMS media before the domain switch

Every KMC PDF is a document link to an absolute nid.edu URL (`CmsFileLink`: a media id beside the
file's URL, the shape a CMS media link has). These **break at the domain switch**. Status by GET, 6 Dec
2026:

| Page | Label | URL | Serves today |
|---|---|---|---|
| /kmc | Print Journals | https://www.nid.edu/public/documents/424F4rEsrx.pdf | **404** |
| /kmc | Membership Form | https://www.nid.edu/public/documents/QzuNI4G0zT.pdf | **404** |
| /kmc | Membership Form (Retired employee) | https://www.nid.edu/download/Membership_form_Retired_Faculty_staff.pdf | 200 |
| /kmc | Book Recommendation Form | https://www.nid.edu/download/KMC_Recommendation_form.pdf | 200 |
| /kmc | KMC GPS request form | https://www.nid.edu/Userfiles/KMC_Undertaking_form_GPs.pdf | 200 |
| /kmc | FAQ | https://www.nid.edu/public/documents/Byzabx9POI.pdf | **404** |
| /kmc | Click here to view (Design Classic Collection) | https://www.nid.edu/public/documents/gmEzuPHaKY.pdf | **404** |
| /kmc/e-resources | Grammarly Writing Support Tool | https://www.nid.edu/public/documents/PRWGLxhIyQ.pdf | **404** |
| /kmc/e-resources | (Steps for downloading a e-book offline from EBSCO) | http://www.nid.edu/Userfiles/EBSCO_E_BOOKS_Downloading_ebooks_offline.pdf | **404** (https too) |

Six of the nine are already dead **on nid.edu's own page**. The other `/public/documents/` PDFs on
that host 404 too, and the directory answers 403; a browser user agent and referer change nothing.
**The six are held back, not rendered (6 Dec 2026).** RTI's rule wins ("a fixture never carries a
link known to be dead", §89): faculty review the beta on 17–18 Dec and would click six 404s. They sit
in `KMC_AWAITING_FILES` (kmc.ts) and `KMC_E_RESOURCES_AWAITING_FILES` (kmc-e-resources.ts), each
with the place it had in nid.edu's order, so restoring one is moving it back into `items`. Design
Classic Collection's section loses its only link until then. The links on the built pages are
therefore 13 on /kmc and 88 on /kmc/e-resources, not 17 and 90. TODO(review): content — NID to
supply the six files for CMS media; Ravi asked 6 Dec.

### Plain-HTTP endpoints for NID IT before the security audit

Kept exactly as nid.edu has them:

| Host | Links | Where |
|---|---|---|
| `http://45.124.188.8:8080` | 2 | the OPAC: Quick Links' "KMC Database" (`/search/query?theme=nid`), KMC Database's "Click here to browse". A bare IP, no TLS |
| `http://ekmc.nid.edu:8000` | 11 | the publishers' e-book title lists |
| `http://idp.nid.edu/` | 1 | "For Remote login page visit here", a login page over HTTP |
| `http://www.nid.edu` | 1 | the EBSCO steps PDF (above) |

27 more `http://` links go to third-party publishers (Taylor & Francis, Ingenta, Wiley, MIT Press,
DOAB, OAPEN, etc.); those are theirs to serve.

### Verification (6 Dec 2026)

FIXTURE builds in a scratch copy, with markers off. `tsc` and `npm run lint` are clean.
- **Build.** `/en/kmc` and `/en/kmc/e-resources` build as `●`. verify-redirects reports 124
  redirects, all to this site's pages; `/kmc` is not among the 52 unbuilt destinations.
- **verify:a11y.** 27 passed, 0 failed: one `<h1>` and no skipped heading level on all 95 pages,
  one contentinfo, the clamp and panel checks. A first run crashed mid-way ("Target crashed"),
  because another project's `playwright install` emptied the shared browser cache. Chromium 1234 was
  reinstalled, and the checks were rerun on the same build. The padding fix and the "Free …" titles
  came after: a class and heading text, not heading count, levels, landmarks or clamps.
- **Hrefs.** A script compared every `<main>` link in both built pages, in order, with the brief's
  appendix (written out by hand, not from the fixtures). `/kmc` has 17: 10 external or PDF opening in
  a new tab, 2 internal, 5 `mailto:`. `/kmc/e-resources` has 90, all in a new tab. Same URLs, same
  order; no label carries an arrow. The back link is drawn after hydration, so it is not in the built
  HTML.
- **In the browser** (`next start`, Playwright, a fresh page per check):
  - the back link on a direct visit reads "Knowledge Management Centre" → `/en/kmc`;
  - Home's KMC tile → `/en/kmc` in the same tab;
  - each menu row lands on its anchor (Design Classics, KMC Database, Services) with the heading
    84px from the top, under the 60px header, and e-Resources opens `/en/kmc/e-resources`;
  - `/academics/kmc`, `/academics/kmc.html` and `/en/academics/kmc` 307 to `/en/kmc`, and
    `/academics/kmc/e-resources.html` 307s to `/en/kmc/e-resources`;
  - no page overflows sideways at 1440, 1024, 768 or 390. The issue rules scroll in their box at
    1024 and 390. The membership rates scroll 6px at 390, which is only the last cell's padding.
- **Screenshots** at the four widths were taken in scratch, looked at, and not committed.

## 126. Content is never counted: the floors are gone, an unreachable CMS still fails the build

**The decision, 7 Dec 2026 (Sohrab, approved):** the CMS controls the front end, so what the CMS
sends, or doesn't send, never fails a build. A LIVE build fails only when the CMS can't be reached
or answers with an error, or a response breaks the contract.

**Why.** On 5 Dec Sharmila replaced the seeded sample sections with NID's real content (backend
commit `5f66e67`). Eight documents came back with fewer sections than their floors expected:
`ahmedabad-campus`, `programmes`, `study-at-nid`, `admission-process`, `pm-vidyalaxmi-scheme`,
`research-publications`, `people` and `life-at-nid`. From then on every LIVE build stopped on
`FLOOR NOT MET`. The drop was intended. A floor reads an editor's decision as an outage, and with
editors now working in the CMS every day, each cut would have meant a front-end commit before the
site could deploy.

**Removed:**
- `src/lib/content/cms-floors.ts` (`CMS_FLOORS`, `floorsFor`), and every `assertFloor` call: getPage
  (sections, listed items, LINK blocks), getHome (sections, news), getSiteChrome (menu, footer,
  collaborations), getArticle (the feed), getArchive, getAwards (sections, rows), getFaculty
  (sections, items, by-discipline, member pages), getDisciplines and getResources (labs).
- getFaculty's `memberBios()`, which existed only to count bios against a floor. Each member page
  still fetches its own record, so a record that fails still fails the build.
- `assertFloor` and its `floor` events in `build-mode.ts`; the floor wording in `client.ts`'s
  `FETCH FAILED` message; the `FLOORS` line and the feed floor beside each `[slug]` route in
  `scripts/build-summary.mjs`.

**Kept, unchanged:**
- `FETCH FAILED` when a request still fails after its retries: a timeout, a network error, a 5xx
  (§84), an HTTP 429 that outlasts its waits, a body that isn't JSON.
- `FETCH FAILED` on a response an `is…Response` guard rejects: a broken contract, not a content
  decision.
- `PAGING SHORT` (§66): the list endpoint's own `pagination.total` against the unique items its
  pages delivered. That compares the API with itself, not content with an expectation, so it
  stays and still ends a LIVE build. It used to be reported as a floor; it is now its own
  `paging` event, and the summary lists a mismatch under the LIVE block.
- `BUILD REFUSED`: production (`VERCEL_ENV=production`) or `CMS_REQUIRED=true` with no
  `CMS_API_URL`.

**A 404 today (for the next decision, unchanged here).** `fetchDocument` treats any non-2xx as a
failure, so a document the site asks for that answers 404 ends a LIVE build: `[cms] FETCH FAILED
— /public/content/<slug>: HTTP 404`. It is not retried (only timeouts, resets and 502/503/504
are), and `build-cache.ts` stores a 404 as a real answer, so every process in the build sees the
same one. The site asks only for documents it is configured for (a `PAGE_CONFIG` slug, a list
item, a referenced record), so an editor who deletes or renames one of those documents fails the
build exactly as an outage would. Under `next dev` it warns and the page keeps its fixture. Media
files are different: a HEAD that answers 404 or 410 drops the file (§73) and never fails a build.

**What a shrinking document now does.** It builds as sent. Where an adapter rule already falls
back per unit (a section with no items keeps the fixture's people, §96; a link list with no LINK
blocks keeps the fixture's links, §74), that fallback still applies, and the static-content
markers (§119) still count it. Where the rule drops a section the CMS doesn't send (`whole: true`,
a `textTitle` with no match), the page is shorter.

### Verification (7 Dec 2026)

`tsc` and `npm run lint` are clean. Builds in scratch copies, never the repo's `.next/`:
- **LIVE** (`CMS_API_URL=https://nidapi.smartdiner.co`): exit 0, 187 pages, every `[locale]`
  route `●`/`○`. 248 documents fetched, 0 failed; 311 fetched = distinct; 22 HTTP 429s waited
  out, 0 timeouts. The eight documents that had stopped every build now build as sent:
  `ahmedabad-campus`, `programmes`, `study-at-nid`, `admission-process` and
  `pm-vidyalaxmi-scheme` 1 section each, `research-publications` 2, `people` 3, `life-at-nid` 6.
- **FIXTURE** (`CMS_API_URL` unset): exit 0, 94 pages, the banner and `MODE FIXTURE`.
- **Outage** (`CMS_API_URL=http://127.0.0.1:9`): exit 1 on the first request, `[cms] FETCH
  FAILED — /public/content/news-events: connect ECONNREFUSED 127.0.0.1:9`. A refused connection
  is not one of the transient failures, so it is not retried.

## 127. LIVE shows only what the CMS sends; a 404 or untitled document is "not published"

**The decision, 7 Dec 2026 (Sohrab, approved):** in a LIVE build, content the CMS owns comes only
from the CMS. A section, hero, standfirst, contact, list item or footer unit the document does not
send is not shown, and nothing falls back to a fixture or a static module. FIXTURE builds are
unchanged (verified byte for byte, below). Until Sharmila finishes migrating NID's content, some
pages look thinner on the 15 Dec beta. That is the intended effect.

**Supersedes** every per-unit fallback recorded earlier, in LIVE. Each of these notes is history,
not current behaviour: §57 (Ahmedabad's `hold`), §60 (the pull quotes stay, as B below), §64
(per-field fallback, a renamed section falling back to the fixture body; award portraits from the
fixture), §74 (a link list with no LINK blocks keeping the fixture's links), §78 (`photoFallback`),
§96 (an empty person section keeping the fixture's people), §100 (`whole`), §101 (Careers'
"Important" held on the fixture), §104 (`wholeHero`), §119 ("What counts as static": the held
sections, `photoFallback`, award portraits, and follow-up 6, Ahmedabad held), and §126's "What a
shrinking document now does". The options `hold`, `whole`, `wholeHero` and `photoFallback` are
deleted from `PageMergeConfig`.

### Every former fallback, categorised

**A** — the CMS owns it: removed in LIVE when the document does not send it. **B** — no CMS source
yet: stays, still marked static, and listed below as a backend ask. **C** — front-end structure:
stays, marked `structure`, counted under NAV.

| Unit | Before (LIVE) | Now |
|---|---|---|
| A fixture section with no rule, or whose rule the document does not satisfy | the fixture section | **A** |
| Charter's Mandate, Ahmedabad's service centres (held on purpose) | the fixture section | **A**: Charter's `section-charter-mandate` rule is live; Ahmedabad's `serviceCentres` moved from `hold` to `lists` |
| Hero: none sent, or refused (`rejectMedia`, no alt text) | the fixture hero | **A** |
| Standfirst: no section feeds it, or `intro: "static"` | the fixture intro | **A**: no standfirst |
| Page contacts | the fixture's | **A** |
| Card photos (`photoFallback`), award portraits and per-field award fills | the fixture's | **A** |
| SEO title and description | the fixture's | **A**: metadata falls back to the CMS title and standfirst |
| A board title over a CMS body | the board's | **A**: the CMS section's own title (a slice of one CMS section: the first takes it, the rest none) |
| A fixture lead-in body over a CMS list | the fixture's | **A** |
| External links and contacts beside a CMS body (column 4) | the fixture's | **A** |
| Key-info contact rows (mailto:, tel:) and rows a campus detail field maps | the fixture's | **A** (the CMS has `contacts`) |
| Home hero still and film | `public/` still | **A**: the CMS's still and film, each or none; with neither the tile goes |
| Home news tile; chrome: menu, footer links, contacts, social, collaborations | the static modules | **A**: an empty unit is not drawn, heading and all; its grid cell stays |
| Fixture-only articles | `articles.ts` | **A**: added only when the feed document did not arrive (`next dev`) |
| Fixture-only pages (no `PAGE_CONFIG`) | the fixture | **B** |
| `/programmes/resources` (title, intro, group headings); the archive title (an interface label since §185) | static modules | **B** |
| 3 Home tiles with no CMS source that fits (13 until KMC's shelf, §134; 12 until the portraits, calendar and Director's quote, §138; 8 until Research, Campuses and the two workshop cards, §141; 4 until Study, §197); Home's statement | `home-content.ts` | **B**; the statement until the CMS sends one of 60 characters or fewer, all its blocks together (it is Home's `<h1>`; one block a line, §181) |
| Key-info fact rows (dates, capacity, "Apply at", campus Programmes, lab Faculty, `KEY_INFO`, research-centre facts, History's India Report) | the fixture's | **B** (the document's `facts` since §137; lab Faculty since §196) |
| Director's Message pull quotes; AFD demo Resources (FIXTURE only since §183) | the fixture's | **B** |
| The Apply rail button (B.Des, M.Des) | `programme-parts.ts` | **B** (Ph.D's comes from the CMS) |
| A section's links to built pages; RTI's "On this website"; News & Events' "Older" | the fixture's | **C** |
| Back links, sibling bands, sub-page rails, the sitemap's generated sections | sitemap / nav-content | **C** (unchanged) |

### How it works

- **`src/lib/content/cms-only.ts`**, one pass in `getPage` after the merge and before the route
  gate, run only when a document arrived (so never in FIXTURE). It finds fixture content by
  identity, as the markers do: a value the merge replaced is a new object, one it kept is the
  fixture's own. Equality would not do, because the fixtures are snapshots of the CMS and often
  match it word for word. Two strings cannot be told by identity: the standfirst (read from
  `staticSlots.intro`) and a section's body (the adapter returns `cmsBodies`, the sections whose
  body the document fed). A section emptied of everything goes with its separator.
- The pass logs each page's removals, `[cms] <path>: removed in LIVE — …`, and the summary totals
  them (`REMOVED`). A removed section is logged only if it would have shown: one the route gate
  would have emptied (Bengaluru's Research Labs, whose lab pages are not built) is removed silently.
- `PAGE_CONFIG` moved to `src/lib/content/page-config.ts`; a route listed there is CMS-owned.
- getHome, getSiteChrome, getAwards and getArticle apply the same rule in their own loaders.

### A 404 or an untitled document is "not published"

The backend's `PublicPageService.getBySlug` throws `NotFoundException` unless the page is
PUBLISHED, not deleted and not expired, so a 404 on a CMS-owned page's document is an editor's
decision, not an outage. A document with a null or blank title is treated the same: it cannot
render its `<h1>`.

- `cmsFetchPage` (client.ts) returns `NOT_PUBLISHED` for a 404 instead of failing; every other
  fetch still fails the build on a 404 — the list endpoints, the chrome (home/menu, site-config),
  a record a list names. `PAGING SHORT` still fails.
- `publishedIndex()` (`published.ts`) asks for every CMS-owned document (`PAGE_CONFIG` plus the
  student awards gallery), reports each unpublished one, and registers it with the route gate
  before it resolves. The gate is synchronous and per build worker, so every loader that gates
  links awaits the index first, as it awaits `articleFeed()`. Each request is the one its page
  makes anyway, shared through the per-worker memo and the build cache: no extra requests.
- The route is not generated (the page calls `notFound()`; `research/[slug]` filters its static
  params — superseded by §133: all seven centres generate, and an unpublished page is a `notFound()`
  that refreshes), every link to it is withdrawn like a link to an unbuilt route, and the summary lists it
  under `UNPUBLISHED` with its slug and `HTTP 404` or `no title`. The build passes.

### Waiting for a CMS source

Each is static in LIVE and marked, a backend ask, not an exception:

- Fixture-only pages: none (`/kmc` was here
  until §130; `/programmes/industry-online`, `/consulting/outreach`, `/people/pride-of-nid` and
  `/people/visitor` until §158; `/consulting/ndbi` until §184; `/kmc/e-resources` until §193;
  `/programmes/ctl` until §194).
- (`/about/news-events/archive`'s title was here until §185: it is an interface label;
  `/programmes/resources`' title, intro and five group headings until §195.)
- Home: the 2 tiles with no CMS source (faculty and young-designers; national-importance was
  here until §213, its source now Home's own "National Importance" section; kmc until §134,
  alumni, pride, academic and director until §138, research, campuses, drawing-dialogues and
  shifting-paradigms until §141, and study until §197), and the statement until the CMS sends one of 60 characters or
  fewer, counted across all its blocks (§181).
- Key-info fact rows: none. (The campuses' Programmes, B.Des `KEY_INFO`, Natural
  Fiber and Railway, the five Study children and History's India Report row were here until
  §137: a CMS-owned page's fact rows are its document's `facts`. The 14 labs' Faculty until §196.)
- Director's Message pull quotes (two). (The AFD demo Resources section was here until §183.)
- Regulatory's band, "More in Regulatory" on NID Act, Annual Reports and RTI (`regulatoryBand()`,
  §86): no header-menu section lists the three, so §187 left it static, with its dot. NAV, not a
  content box. (Every other band and side menu reads the menu since §187.)
- The Apply rail button on M.Des (B.Des's reads the CMS's "Apply" since §130, on /hi too since
  §188).

**The CMS moved on the same day.** Between two verification builds the editors split campuses'
five-block "About" into "About", "The Three Campuses" and "Visiting NID", and renamed each campus
page's "About" to "About the Campus". `page-config.ts` follows: the campuses `blocks` shim is gone
and the three campus rules read "About the Campus". Left unmapped and logged as unused, because
they overlap a detail list the page already draws: Bengaluru's SPECIFIC "Research Labs", and
Ahmedabad's and Gandhinagar's SPECIFIC "Workshops, Labs & Facilities". (Mapped in §130: they do not
overlap.)

**Known limit: an unpublished page is blank without JavaScript.** A static route that calls
`notFound()` is prerendered with status 404, `noindex`, and an HTML body that holds only the
flight data: the `[locale]` not-found page ("That page doesn't exist.", one `<main>`, one `<h1>`)
renders once the client hydrates. An unknown path instead gets `app/not-found.tsx` server-rendered.
Nothing links an unpublished page and it is absent from both sitemaps, so only a stale bookmark or
search result reaches it. Server-rendering it would mean a per-route `generateStaticParams` or a
`proxy.ts` rewrite fed by a build artefact; not done.

### Verification (7 Dec 2026)

`tsc` and `npm run lint` are clean. Builds in scratch copies, never the repo's `.next/`:
- **FIXTURE byte-identity.** HEAD (`6bd961d`) and this change, both FIXTURE: 574 of 574
  prerendered files identical (every `.html` and `.rsc`) under the R normalisation (§69, §84):
  build id and chunk names; the DOM with the inline flight scripts removed, byte for byte; the
  flight rows as a multiset, with row ids, references and the `localeCookie` dedup normalised.
  The first comparison found 372 files differing on one thing: the Footer's new empty-unit guard
  wrapped the contacts heading and list in a fragment, which nests the payload one level deeper
  even when both render. Two conditions instead of one fragment; identical since.
- **LIVE** (`nidapi.smartdiner.co`): exit 0, 187 pages, every `[locale]` route `●`/`○`; 248
  documents fetched, 0 failed. `REMOVED 40 units on 18 pages`; `STATIC 101 content boxes on 40
  pages` (169 on 57, plus `footer.social` site-wide, before), every remaining slot a unit on the
  waiting list above; `NAV 239`.
- **Unpublished**, simulated in a scratch copy (Charter's slug pointed at a missing document;
  Tenders' title blanked): exit 0, `UNPUBLISHED 2` with `HTTP 404` and `no title`; both answer
  404; no built page links either (182 link Tenders in the normal build); the footer and menu
  drop them; neither is in `sitemap.xml` or `/en/sitemap`.
- **LIVE against HEAD**, both built against the CMS of that hour: 183 pages differ. 157 differ
  only in the footer (site-config sends no `social_links`, so the social row is gone everywhere);
  the rest are the pages in the build log's "removed in LIVE" lines, plus Home (no still), the
  student awards (fixture portraits gone), the campus pages (CMS bodies under the new titles), and
  the research centres (a later slice of one CMS section carries no heading).

### Follow-up, 7 Dec 2026: two layout holes the removal left

- **Research centres: one CMS section, folded back to one.** (Superseded by §130: the slicing and
  `foldUntitledSlices` are gone.) Each centre's CMS document is one "About"
  section of two or three TEXT blocks with no sub-headings; the config slices it into the board's titled
  sections. Only the first slice takes the CMS's title, so the next rendered as a section with an empty
  title column. `foldUntitledSlices` (cms-only.ts) joins a slice that lost its heading to the section
  before it, which is what the CMS sends. Only a slice whose fixture section had a title folds: the
  Director's Message continues untitled on its board and is unchanged. LIVE only, as the rest of this pass.
- **A primary page with no hero takes People's layout.** "beside-hero" left the sub-page rail alone in
  column 1 with columns 2–4 empty for its height (/research, both CMS heroes refused). With no hero and
  sub-pages to show, PrimaryTemplate uses "below-intro" (§81). Every fixture has a hero, so FIXTURE builds
  are unchanged; /kmc has no hero but no sub-pages either.

## 128. Safari's text-only zoom stretched the home hero to a square

**Reported** at the 4 Dec kickoff (Ravi, Safari 26.6.2): "the proportions are getting distorted
in Safari". His screenshot showed 4 columns, the position statement on 8 lines with the last word
broken ("tomorrow / ."), and the hero at about 1.1:1 instead of 2.07:1.

**Cause: Safari's text-only zoom**, View > Make Text Bigger (⌥⌘+, or Option-click the View menu).
Chrome on the Mac has no equivalent. It multiplies the rendered text size *after* the CSS has
computed it, so the statement's 125% cap (§97, §107) never sees it, and it leaves widths alone,
so the grid keeps its columns. Safari remembers it per site, so one accidental ⌥⌘+ persists.
Reproduced on 9 Dec with two steps at full width: 4 columns, 8 lines ("tomorro / w."), hero
1107 × 1026 in the screenshot, **1.08:1**. The statement grows past its square, row 1 grows with
it, and the hero, which stretched to row 1 at 3 and 4 columns (`laptop:h-full`), followed.

**Ruled out first**, so they are not chased again:
- *Safari's engine.* Playwright WebKit 26.5 against Chromium on x-website-two, 363 matched
  measurements each (15 fresh-load widths 1024–1600, live resizes 1470 → 700 → 1600 and 900 → 1600
  without a reload, text size 100 / 125 / 150): **0 differences**, 0 stale values. `cqi`,
  `tan(atan2())` and the registered `@property` values compute identically.
- *Stale styles after a resize* (WebKit bugs 307984 / 310086 / 273062; this page has every
  ingredient of 307984: a `container-type` grid, column media queries, `min-h-screen`). Not
  reproduced in Safari 26.6 by dragging the window, the sidebar, leaving full screen, or loading
  narrow and widening.
- *The panel's text size alone.* The cap holds it to 6 lines and 1.66–1.71:1 at every width in
  both engines; it cannot reach 8 lines.

**Fix, two parts:**
- **The hero is one grid row tall from tablet up** (`tablet:h-grid-column`, which used to apply
  only at 2 columns), never the row's height. At 100% nothing moves: row 1 is the column, so the
  hero's height is the same number it stretched to. When the statement is taller (the panel's
  125/150%, browser zoom), the hero keeps 2:1 and the space opens below it. `Tile`'s `stretch`
  prop had no other user and is gone.
- **`StatementHeading` extends the 125% cap to zoom the CSS cannot see.** It turns word-breaking
  off, and if any word is wider than the heading it brings the size down by exactly the overflow
  through `--nid-statement-fit` (a factor in `--text-statement`). It measures rather than
  predicts, so it holds for any zoom; it resets to 1 on every run, so it lets go when the zoom is
  undone; without JavaScript the heading breaks the word, as before. At 100% and at the panel's
  sizes no word overflows, so the factor stays 1 and nothing changes.

## 129. B.Des, M.Des and Ph.D read the CMS's `programme` records; the menu's missing slugs

**The backend retired three pages, 9 Dec 2026** (NID-backend `prisma/retire-pages.ts`): `bdes`,
`mdes` and `phd` are soft-deleted and 404, their content moved to the `programme` records
`bachelor-of-design`, `master-of-design` and `doctorate`. Under §127 the LIVE build reported all three
routes UNPUBLISHED and withdrew every link to them. The routes keep their short names; only the
CMS slugs change, in `page-config.ts` and `PATH_BY_CMS_SLUG` (`pages.ts`). `sitemap.json` holds routes,
not CMS slugs, and the discipline loaders key on the discipline records' `-bdes`/`-mdes` suffix, so
neither changes.

**The menu dropped five more items that have a route.** `PATH_BY_CMS_SLUG` had no entry for
`curriculum-objectives`, `fdp`, `international`, `faculty` or `knowledge-management-centre`; each
document is published, and each route is built. (The `programmes/…` prefix in the build log's
"menu dropped" list is the log's `parent/child` format, not the slug.) Added. KMC's entry is for links
only: `/kmc` stays fixture-only (§125) although the CMS now serves a seven-section document for it, a
backend ask. (Reversed the same day: §130 makes `/kmc` CMS-owned.) With it the CMS menu has nine sections, and the summary's "menu lacks kmc" is gone.

The `yet-to-confirm-*` items are left unrouted on purpose: the editors rename them in the CMS.

**What the new documents change.** They are shaped differently from the Generic Pages they replace:
B.Des and M.Des send "About", a STRUCTURED "Faculties & Disciplines" and an "Apply" section; Ph.D sends
"About" and "Apply". Nothing in `page-config.ts` reads the new "Apply" sections yet, so:
- B.Des: "About" block 2 still becomes the Apply section's body, but the old document's Apply link
  is not in it, and is removed in LIVE (§127). The rail's Apply button is unchanged (static, §127 B).
  (§130 reads B.Des's "Apply" for both.)
- M.Des: no "Disciplines" prose section any more; the records still fill the cards (19).
- `/programmes`: its list rule asks for `structuredKey: "programme"`, but the CMS types the curated
  "Programmes" list `static`, so it still matches nothing and LIVE shows no cards. Five of its six
  items would now route; switching the key is a separate decision. (Decided: §130.)

**Verified** (LIVE, `nidapi.smartdiner.co`): `tsc` and `npm run lint` clean; build exit 0, 187 pages,
251 documents fetched, 0 failed; no UNPUBLISHED; `MENU CMS, 9 sections`; the three pages render with the
CMS's titles as their `<h1>`, 8 and 19 discipline cards on B.Des and M.Des.

## 130. CMS-first: a section the CMS sends shows, under its own title, in CMS order

**Decided 9 Dec 2026 (Sohrab):** whatever the CMS sends for a CMS-owned page shows. The LIVE build
log had pages where a board section was "removed in LIVE" while the document sent the same content
under another title or shape ("unused api sections"). This pass maps those, and still adds no
fixture fallback (§127): a slot the CMS does not feed stays empty.

### The mechanism (page-adapter.ts)

- **`appendText`** (opt-in per page, as `appendSections`). Every titled SPECIFIC section no rule
  claims becomes a `text` section of its own, id `section-cms-<api section id>`: TEXT blocks the
  body, LINK blocks its links (as `linkBlocks`). It goes after the page section fed by the nearest
  CMS section before it in orderIndex order; before any fed section, in front of the next one fed;
  with none fed at all, at the end. So a document with more sections than the board has slots reads
  in CMS order around the board's own. On: the seven research centres, Curriculum Objectives,
  International, Charter, Consulting, People, KMC.
- **A LINK block that references a page** (`referencedItem` whose slug routes) is a page link. A
  text section of links alone is the CMS's section (People's "Explore"); it no longer falls back.
- **`itemParent` on a structured rule** turns a fixture `text` slot into `cards` in LIVE, items
  hanging off that parent: History's convocation. `CARD_KIND_BY_PARENT` gains History → Thumb.
- **The sub-page rail consumes its STRUCTURED list only when it adopts it.** Programmes' `static`
  list is both its children and its programme cards; the rail refuses it (no Industry & Online), so
  the cards rule can take it. Side effect, log only: About's "Explore About NID" list, which its
  rail also refuses, is now listed as unused instead of silently consumed.
- **Renumbering moved after the identity checks.** The adapter no longer renumbers `order` when it
  appends; `cmsOnly` does, last. The trap, met on the first build: renumbering made every fixture
  section after an appended one a new object, and `cmsOnly` finds fixture content by identity (§127),
  so it read Charter's untouched "The Ten Mandates" as CMS-fed and logged its "lead-in text" instead
  of the section. The same was latent in `appendSections`. Nothing renders by `order`.
- **The research-centre slicing is gone.** The CMS now sends titled sections (Natural Fiber, Railway,
  Handloom); each centre has one rule per board slot by its title, plus `appendText`.
  `RESEARCH_CENTRE_SLICES`, the fixture's `cms`/`of` fields and `foldUntitledSlices` (§127's
  follow-up) are deleted. ICIC, Bamboo, IPR and NID Press still send one "About": it fills the About
  slot whole, and the board's Approach, Activities, Role and Recognition are now logged as removed —
  their words are in About, which is what the page showed before too.

### Per page

| Route | Now (LIVE) |
|---|---|
| `/programmes/curriculum-objectives` | "About" in the board's slot; the four numbered objectives follow as sections |
| `/programmes/international` | "About" the standfirst; Collaboration Models ← "How We Collaborate" (by meaning); the five other SPECIFIC sections in CMS order; "Partner Institutions" in its slot |
| `/study/admission` | the four sections under the board's own titles; standfirst heroText; the section images as sent (the "image needed" placeholders: no longer refused, §131) |
| `/research/handloom`, `/railway`, `/natural-fiber` | each CMS section in its slot or as its own section: Railway 5, Natural Fiber 7, Handloom 2 |
| `/about/history` | "History of NID" whole in the Origins slot; convocation by `structuredKey`: 48 unlinked Thumb cards, three-up |
| `/about/campuses/*` | Bengaluru's "Research Labs" and Gandhinagar's and Ahmedabad's "Workshops, Labs & Facilities" in their slots |
| `/about/charter` | "Mission, Vision, Values" after Mandate |
| `/consulting` | "Continuing Education Programme" and "National Design Business Incubator" after IDS Resources; CEP's three contacts now land beside its section (`contactsTo: "sections"`) |
| `/people` | "Explore" (five page links) after the standfirst |
| `/study/pm-vidyalaxmi` | standfirst heroText, now the board's sentence |
| `/programmes/bdes` | the CMS's "Apply" (text, portal button); the rail's Apply reads its link too |
| `/programmes` | the `static` list as five cards; Industry & Online stays out until its slug routes |
| `/kmc` | CMS-owned (below) |

**The campus sections do not overlap the detail lists.** Bengaluru has no slot for
`labAndFacilities` (its four teaching labs are logged, no board slot); "Research Labs" is e-Kalpa and
Digital Hampi. On Gandhinagar and Ahmedabad the CMS's prose and the detail list share the one slot,
as the board draws it: the prose is the body, the routable records the column-4 links. None of the
lab records routes today, so the slot draws no record links; Gandhinagar's KMC and ICNF page links
stay (structure, §127 C).

**Not shown, on purpose:**
- International's STRUCTURED "Partner Directory": 100 `partner` records with no route, no
  thumbnail, a location each. No card or list on this site fits 100 unlinked names, and grouping
  them by region on the client is out (groupBy arrives grouped). TODO(designer).
- `/study`: the document is one "About"; it sends nothing for Academic Notifications, Life at NID
  or PM Vidyalaxmi, which stay removed. Its block 2 has no slot (logged).
- History's "The India Report", "The Sarabhais", "Past Directors" text slots: the CMS has none.

### `/kmc` is CMS-owned

Its document's seven sections carry the fixture's titles: "About" block 1 the standfirst, blocks 2–3
About, the rest whole with their LINK blocks. Differences from the fixture, all the CMS's:
- No "Contact us" section, so the route puts the page's contacts in About's column 4, labelled (the
  secondary pages' place); under the standfirst, unlabelled, three would be bare addresses. The
  contacts' `personName` ("Dr. Lalitha Poluru, Head KMC") has no slot and is dropped (logged).
- The tables are lines of text ("**Per Day Membership:** Rs. 250/-"); the CMS has no table block.
- A hero (three, alt text present); the fixture has none.
- The four files §125 held back serve from CMS media and show; the fixture still holds them back.
- "E-Resources" in Quick Links and "Browse E-Resources" link nid.edu's old page in a new tab, not
  `/kmc/e-resources`. TODO(review): content — a page reference would route here.

### Shown as sent: placeholder copy

"Content need to be provided or added by NID" is the whole of Railway's "Projects", Admission's M.Des
and Ahmedabad's "Workshops, Labs & Facilities", and the last block of International's "Student
Experiences" and "Student Exchange at NID". The front end does not filter copy. TODO(review):
content, before the 15 Dec beta.

### Known limits

- A CMS `<ul><li>` collapsed to one paragraph (richText dropped both tags). Fixed in §131.
- A route cannot clamp or anchor an appended section: its id is the CMS's section id.
- GATE counts the 48 convocation cards as unlinked (`/about/history/<slug> ×48`); they have no
  page by design.

### Verified (9 Dec 2026)

`tsc` and `npm run lint` clean. LIVE build in a scratch copy (`nidapi.smartdiner.co`): exit 0, 187
pages, every `[locale]` route `●`/`○`, 252 documents, 0 failed, no UNPUBLISHED. `REMOVED` 43 units on
22 pages → 36 on 18; `STATIC` 102 on 41 → 90 on 40 (/kmc's 11 gone); `GATE` 51 → 99 (the convocation
cards). "Unused api sections" is now none on every page above but International ("Partner
Directory"), People ("Pride of NID"), B.Des ("Faculties & Disciplines"), the campuses ("Other
Campuses", and Ahmedabad's placeholder "Disciplines") and About ("Explore About NID", above).
Each page's built HTML checked: one `<h1>`, the sections and their order as listed.
FIXTURE build (scratch, no `.env.local`): exit 0, 94 pages; `/kmc` and History render their
fixtures as before. Not byte-compared (test R): every change is in the LIVE-only adapter and
`cmsOnly`, or a route prop that a FIXTURE section does not use.

## 131. The CMS's lists render as lists; Admission's placeholder images are the editors' to remove

**Lists.** International's "How We Collaborate" and Ph.D's About are each one TEXT block that is a
`<ul>` of `<li>`s; `richText` dropped both tags, so each read as one run-on paragraph (§130, known
limits). `richText` now keeps `ul`, `ol` and `li` beside `strong`/`em`, and `richParagraphs` puts
every list on a body block of its own, because `Prose` draws a chunk as a list only when the list is
the whole chunk ("<p>Intro</p><ul>…</ul>" becomes two blocks). Flat lists only: a nested list would
split mid-list; no document sends one. Every LIVE body read through `richParagraphs` gains it:
sections, articles, faculty bios, discipline text. No fixture passes list HTML through it, so the
FIXTURE build is unchanged. The adapter's "stripped" note now lists only tags the body loses; it
used to name `<strong>` and `<em>` too, which were always kept.

**Admission's images.** §130 refused the CMS's "image needed" placeholder by media id on
`/study/admission`. Decided 9 Dec 2026 (Sohrab): the editors remove the placeholder images in the
CMS instead; the front end shows what the CMS sends. `rejectMedia` is gone from Admission's config.
Until the editors act, the four sections show the placeholder image. The other `rejectMedia` entries
are real photographs refused for a crop or caption; Young Designers' and Research's went too (§132),
the labs' and CEP's stay.

## 132. The final mapping pass: every section the CMS sends, and the standfirsts it has

**Decided 9 Dec 2026 (Sohrab)**, after the §131 LIVE check sorted every removed unit and unused
section into "missing in the CMS" and "a front-end mapping issue". This pass closes the second list.

| Route | Was (LIVE) | Now |
|---|---|---|
| `/study/life-at-nid` | "Extra Curricular Activities" removed: the CMS titles it "Extracurricular Activities". Unclaimed, it was also the standfirst's source, so the standfirst was SAC's first paragraph and the other four blocks were dropped | the section in its slot, whole; the standfirst is heroText (with every section claimed there is no unclaimed one to take it from) |
| `/about` | "About" block 1 the standfirst, blocks 2–6 dropped (no slot) | blocks 2–6 a text section under "About", right after the standfirst (`appendText`, below) |
| `/programmes/mdes`, `/phd` | "Apply" unused; the rail's button the fixture's URL (M.Des) or a LINK block About no longer has (Ph.D) | "Apply" a section of its own with a filled button, and the rail's button reads its LINK, as B.Des (§130). Ph.D's "Apply" is one LINK block and no text: the section is its button alone |
| `/study/young-designers` | no standfirst (`intro: "static"`); the hero and two section images refused by id | standfirst heroText; the three images as sent |
| `/research` | no standfirst (its source, "Research at NID", is retired); both heroes refused by id | standfirst heroText; hero[0] as sent |

**`appendText` and the standfirst's section.** The standfirst takes block 1 of the first SPECIFIC
section no rule claims, which consumes the section; appendText skipped consumed sections, so
About's blocks 2–6 had nowhere to go. Now, on an `appendText` page, when no `afterIntro` rule takes
the blocks after the standfirst, they become a text section (`afterIntro`'s filtering, the CMS's
title) and open the page, before every board section: it is the standfirst's own section, and CMS
order puts it first. Without `appendText` they are still dropped and logged, as before: a page that
has not opted in gets no section its board does not draw. Of the `appendText` pages only About gains
one; the others' standfirst sections are one block, or have an `afterIntro` rule (KMC).

**The images are the editors' to replace**, as Admission's (§131): Young Designers' 1298 × 337
banner has its text baked in and the hero crop cuts it; its two portraits are square in a 684:330
row; Research's heroes are a railway coach render and the bamboo room. They show as sent until new
uploads arrive. `rejectMedia` stays on the labs and CEP (not part of this decision).

**FIXTURE.** M.Des and Ph.D gain an "Apply" section in their fixtures, the CMS's own wording, so the
FIXTURE build matches LIVE (both fixtures are snapshots of their documents, §70). Nothing else changes
in FIXTURE: the other edits are LIVE-only config and the adapter.


### Verified (9 Dec 2026)

`tsc` and `npm run lint` clean. LIVE build in a scratch copy (`nidapi.smartdiner.co`): exit 0, 187
pages, 252 documents, 0 failed, no UNPUBLISHED. `REMOVED` 36 units on 18 pages → 32 on 16 (Research's
hero and standfirst, Young Designers' standfirst, Life at NID's section; Life at NID keeps two removed
Hostel contact links the CMS does not send). `STATIC` 90 on 40 → 88 on 38. Against the §131 log only
these five pages' lines change; About is the only `appendText` page that gains a section. Built
HTML: one `<h1>` on each; About's "About" carries five paragraphs; M.Des and Ph.D each have an
"Apply" section and two portal links (section and rail); Ph.D's About lists render as `<ul>`.
FIXTURE build (scratch, no `.env.local`): exit 0, 94 pages; M.Des and Ph.D render their new "Apply"
sections and rail buttons, one `<h1>` each. `npm run verify:a11y` (scratch): 27 passed, 0 failed.

## 133. CMS content refreshes without a build: prerendered pages, refreshed by ISR

**Changed by §191 (16 Dec 2026):** after the webhook, a change shows on the first load, not the second.

**Decided 9 Dec 2026 (Sohrab).** Until now the site was static on purpose: `client.ts` made a plain
Node request so Next never cached CMS data, and an edit appeared at the next build. Now every route
is still prerendered at build, and a LIVE build's pages refresh from the CMS while they are served:
every `CMS_REVALIDATE_SECONDS` (default 300), and at once when the CMS calls the webhook. Shipped
on; `CMS_REVALIDATE_SECONDS=off` is the emergency switch (it takes a rebuild).

### The mechanism

- **No Cache Components, no `fetch`.** `client.ts` still makes its own Node request (the §70/§84
  timeouts, retries and 429 waits stay), and stores the parsed response with `unstable_cache` in
  `cmsCached()`. Rejected: `cacheComponents` / `"use cache"` — a 50s limit on filling a cache entry
  (a 429 wait is 60s), an in-memory default store, and a site-wide migration three days before launch.
  `unstable_cache` is the documented API for this version without Cache Components; it is the
  "previous model", so a later migration is a known cost.
- **The revalidate time reaches the route.** A page's ISR time is the shortest `revalidate` of the
  cache entries it read, so a runtime value works (spike a): every LIVE page is `●` with Revalidate
  300, and the prerender manifest says `initialRevalidateSeconds: 300` for all 187.
- **Tags** (`src/lib/api/cms-tags.ts`, one module for both sides): every entry carries `cms`; a
  document `cms:doc:<slug>`; a list `cms:list:content-items` plus `cms:type:<contentType>`; the
  chrome (home document, site-config, contact-details, the collaboration list) `cms:chrome`; the
  published index `cms:published`; media HEAD checks `cms:media`. A page carries the tags of every
  entry it read, so revalidating a tag refreshes exactly the pages that used it.
- **The rule that makes it work: every render calls `cmsCached` itself.** A render records a
  cache entry's tags and revalidate time only when it makes the call. The old per-process memos
  (`buildMemo`, the loaders' `let once`) sat outside, so a build worker's second page read the memo,
  recorded nothing, and would never refresh. The memos now sit inside `cmsCached`'s `load`, and the
  loaders' per-page state (`renderMemo`, `render-memo.ts`) is React `cache()`: per render in a build
  and under `next start`, per process under `next dev` (which is uncached, and would otherwise send
  ~60 requests a page). The build summary fails a LIVE build whose page has no revalidate time.
- **Nested entries.** `publishedIndex()` is one entry that reads ~60 documents through their own
  entries. A nested `unstable_cache` call skips its read and its tags stay off the outer entry
  (spike e): a page that reads the index carries `cms:published`, not sixty `cms:doc:` tags.

### The leak §71 and §84 guarded against

A Next data cache under `.next/cache` survives between builds on the same machine, and Vercel
restores it between deploys: a cache that outlives its build serves an earlier build's CMS content,
which is why `client.ts` stayed out of it. Two things keep that from happening now:

1. **Every key carries a per-build key.** `scripts/with-cms-cache.mjs` generates `NID_CMS_CACHE_KEY`
   (12 random bytes) for each LIVE build; `next.config.ts` inlines it, so the server that serves a
   build reads only entries written under that build's key. Nothing an earlier build stored can be
   read. A LIVE build without the key (`next build` run bare) is refused: `[cms] BUILD REFUSED —
   NID_CMS_CACHE_KEY is not set`.
2. The wrapper also deletes `.next/cache/fetch-cache` before a LIVE build, so old entries do not pile up.

The §71 build cache (one request per URL across the build's processes) is unchanged and still
dies with its build.

### At runtime (`next start` serving a LIVE build)

`liveRuntime()` (`build-mode.ts`): what a failure means after the build.

| The CMS… | What a visitor gets |
|---|---|
| answers | the refreshed page, in the background (stale-while-revalidate: the visit that triggers it gets the old one) |
| 404s a CMS-owned page's document, or sends it without a title | `notFound()`: the page 404s from its next refresh, and links to it go when every page regenerates (below) |
| times out, drops the connection or answers 5xx (one retry after 1s; a 429 is not waited out) | `CmsUnavailable` is thrown. A stale entry is served again; with none, the render fails and Next keeps the last good page. One line: `[cms] runtime: <path>: <reason>; serving the last good page` |
| breaks the contract (a guard, `PAGING SHORT`) | the same: thrown, logged, last good page kept |

Never a fixture, never an empty page. Spike (b) and the outage check below are the evidence.
`CMS_API_URL` is inlined into the build too: read at runtime, a LIVE build started without it
would be FIXTURE to the server, and its next refresh would replace every CMS page with its fixture.
The loaders' per-page `[cms]`/`[routes]` lines are off under `next start` (`logDetail`) unless
`CMS_RUNTIME_LOG=verbose`; failures always print.

### What stays strict at build

All of it. A LIVE build still fails when the CMS cannot be reached, answers with an error after the
retries, or breaks the contract; a 404 on a CMS-owned page is still "not published" and listed under
`UNPUBLISHED` (§127). FIXTURE builds are untouched: no cache, no revalidate, the same HTML.

### The published index and the route gate, one page at a time

§127 assumed a whole-site build: `publishedIndex()` ran once, registered every unpublished page
with the route gate, and every page withdrew its links. Pages now regenerate one at a time, so:

- The gate's registries (`links.ts`) are per render (React `cache()`), not per build worker: each
  render registers the index and the lists it read, and gates its links against those.
- The index is one cache entry tagged `cms:published`, and every page reads it (through the chrome).
  **An unpublish, publish, delete, expiry or rename is the webhook's `status` event**, which
  revalidates `cms:published`, so every page regenerates on its next visit with the new index:
  links to the page go (or come back) everywhere, not just on the page itself.
- The dynamic routes (news articles, faculty members, labs, B.Des and M.Des disciplines) set
  `dynamicParams = true`: a record published after the build renders on its first visit. Their
  loaders return null for a slug their list does not name, before any record request, so a junk slug
  costs no CMS request and 404s.
- `research/[slug]` keeps `dynamicParams = false` and now generates all seven built centres (§127
  filtered unpublished ones out): an unpublished centre is a prerendered 404 that refreshes into the
  page when it is published.

### Build-only versus per request

- `cms-only.ts` and `markStatic` run in the loaders, so they apply on every refresh exactly as at
  build: a unit the CMS stops sending is removed at the next refresh.
- The static-content markers (`NEXT_PUBLIC_STATIC_MARKERS`) are inlined at build; a refresh keeps
  the build's setting.
- The build summary is build-only (`report()` writes nothing outside a build). It gains an `ISR`
  line (`every 300s and on the CMS webhook: 187 of 187 pages refresh`), fails a LIVE build where a
  page has no revalidate time, and fails any build where a `[locale]` route renders per request
  (`ƒ`). The one `ƒ` route is `/api/revalidate`.

### The webhook

`POST /api/revalidate`, `Authorization: Bearer <CMS_REVALIDATE_SECRET>`, JSON body:

| `event` | When | Refreshes |
|---|---|---|
| `update` + `slug` (+ `contentType` for a list record) | a published document's content changed | the pages that read that document (and the lists of that type) |
| `status` + `slug` (+ `previousSlug`, `contentType`) | published, unpublished, deleted, expired, renamed, or retitled | every page (the published index) plus the document |
| `chrome` | menu, footer, site settings, contact details, partner logos | every page |
| `all` | manual, or when in doubt | everything |

`revalidateTag(tag, "max")`: the first visit after the call still gets the old page while the new one
renders; **the second visit shows the change** (spike d). Editors must be told, or it will be
reported as a bug. Not `{ expire: 0 }`: with the CMS down at that moment, a visitor would wait on a
render that fails rather than be served the stale page. No secret on the server → 503; a wrong one →
401; a body that is not one of the four events → 400. The full contract for the backend is
`docs/BACKEND-REVALIDATE.md`.

### Hosting

ISR needs one long-running `next start` process with a writable `.next`: the regenerated pages and
the tag state live there. A pm2 cluster or several containers would each keep their own cache and
their own idea of what was revalidated, and a webhook reaching one would leave the others stale. Not
without a shared `cacheHandler`, which does not exist yet.

### Step 0, the spike (a scratch Next 16.3.2 app, before any real code)

| | Question | Result |
|---|---|---|
| a | Does a `revalidate` read from an env var at runtime reach the route? | Yes: `○ /a 20s 1y`. No literal `revalidate = 300` fallback needed |
| b | A refresh that fails: stale entry, and no entry? | A 500 with a stale entry served "a v1" again; a throw with no entry kept the build-time page |
| c | Can a page go 200 → 404 and a build-time 404 → 200 by refresh? | Both |
| d | After `revalidateTag(…, "max")`? | First load STALE (v5), second v6 |
| e | Do nested entries' tags reach the outer page? | No: `/n` carried only `cms`, `cms:published` |
| f | Will a CMS response fit the 2 MB entry limit? | Largest of 52 real responses 57.7 KB (`international`) |
| g | Does a slow fill survive a build? | A 65s fetch built fine (Cache Components would have stopped at 50s) |

### Risks, accepted

- **Refresh bursts against the 100-a-minute limit.** A `status`, `chrome` or `all` event regenerates
  every page on its next visit, and the index refetches ~60 documents: some get a 429, keep their
  stale entry, and refresh a window later (seen below). Backend ask: exempt the front-end server.
- **Junk slugs** on the `dynamicParams` routes are cached as 404s, and they now meet §127's known
  limit: a `notFound()` thrown by a page leaves the HTML body empty (`<html id="__next_error__">`,
  status 404, `noindex`) and the `[locale]` not-found page ("That page doesn't exist.", one `<h1>`)
  renders when the client hydrates; without JavaScript the page is blank. Before §133 those slugs got
  `app/not-found.tsx` server-rendered, because `dynamicParams = false` 404ed them before the page
  ran. **Accepted for launch (Sohrab, 9 Dec 2026)**: the alternative is a record published after
  the build that 404s while its list links to it. **Post-launch fix**, the one §127 names: Next's
  `global-not-found` (experimental flag), or a `proxy.ts` rewrite of unknown slugs to a
  server-rendered 404. `research/[slug]` (still `dynamicParams = false`) logs
  `Error: Internal: NoFallbackError` for each unknown slug at runtime: Next's own log line for
  that 404, harmless.
- **Media hosts** (`CMS_MEDIA_HOSTS`, `images.remotePatterns`) are still fixed at build: an image on a
  new host needs a rebuild.
- **Supersedes:** §127's "the route is not generated … `research/[slug]` filters its static params"
  (now a `notFound()` that refreshes, and all seven centres generate), and client.ts's "Next never
  caches CMS data".

### Verified (9 Dec 2026)

`tsc` and `npm run lint` clean. Builds in scratch copies, never the repo's `.next/`:

- **FIXTURE against HEAD** (both without `.env.local`): exit 0, 94 pages each; summary `ISR none: a
  FIXTURE build is static`. 574 of 574 prerendered files equal under the R normalisation (§127)
  but for serialisation, no content: the route tree now names its new `api` sibling, prefetch-hint
  numbers, and one faculty page whose payload outlines a script tag into its own row.
- **LIVE** (`nidapi.smartdiner.co`, no `.env.local`, `CMS_API_URL` given to the build only): exit 0,
  187 pages, 252 documents, 0 failed; every `[locale]` route `●`, `/api/revalidate` the one `ƒ`;
  `ISR every 300s and on the CMS webhook: 187 of 187 pages refresh`; prerender manifest
  `initialRevalidateSeconds: 300` on all 187. Page tags as designed: `/en/swatch` carries `cms`,
  `cms:doc:home`, `cms:chrome`, `cms:list:content-items`, `cms:type:collaboration`, `cms:published`;
  `/en/about` adds `cms:doc:about-nid` and the documents its sections read.
- **`next start` on that build, with no `CMS_API_URL` in its environment:** prerendered pages HIT; the
  webhook answered 401 (no or wrong secret), 400 (`update` without a slug), 405 (GET), 200
  `{"revalidated":["cms:doc:about-nid"]}`; `/en/about` then STALE, and HIT ten seconds later,
  regenerated from the CMS (visible text identical to the build's), so the inlined origin holds;
  `/en/kmc`, which does not read `about-nid`, stayed HIT. Unknown slugs on the five `dynamicParams`
  routes 404, the not-found page rendering after hydration; a legacy article slug still 308s.
- **Outage** (the server pointed at a closed port, in a run before `CMS_API_URL` was inlined): after
  an `all` webhook, `/en/about` and `/en/kmc` served STALE, then HIT, with their `<h1>` and content
  unchanged, and the log held one `[cms] runtime: …: connect ECONNREFUSED …; serving the last good
  page` per failed document. With the CMS up, an `all` regenerated the pages, and a few of the ~60
  index documents met `HTTP 429` and kept their stale entries (the rate-limit risk above).

## 134. The KMC tile's books come from the CMS, a new random set on every load

**Decided 11 Dec 2026 (Sohrab).** The Home KMC tile (`spine`) no longer shows the board's eleven
titles in LIVE. The backend (NID-backend `docs/frontend-api-guide.md`, "KMC books", commit `d4748fb`)
adds two STRUCTURED `book` sections to `knowledge-management-centre`, found by title as Home's
other sections are:

- **"Books List"**, every book in KMC order (100 now, up to 200): **the set**.
- **"Recommended Books"**, DYNAMIC with `sort=random` and a result limit the editors set (10 now):
  **only its size is read, as the count**. Its items are not shown.

### Why the pick is in the browser

`sort=random` picks on every request, but a page is prerendered and refreshed by ISR (§133): the
response sits in a cache entry, so Recommended Books' items would be one frozen set for every
visitor until the next refresh. The same goes for any random pick made on the server. A per-request
server fetch would make Home `ƒ`, which the build refuses, and spend the 100-a-minute limit on
visits. So the whole set goes into the prerendered page and the browser picks: no request from the
browser, no new server request, and ISR and the rate limit stay as they were.

### How it works

- **One document, one cache entry.** `getHome` reads KMC through `pageDocument()`, the call `/kmc`
  makes, so it shares that page's `cmsFetchPage` entry and its build memo: no request or cache key of
  its own. Home now carries `cms:doc:knowledge-management-centre`, so an edit to the KMC page
  refreshes Home at once. **An edit to a book does not:** the webhook's `update` for it names the
  book's slug and `contentType: "book"`, which revalidate `cms:doc:<book>` and `cms:type:book`, and the
  KMC document's entry carries neither (`tagsFor` gives a document only `cms` and its own `cms:doc:`
  tag). The book shows on Home and `/kmc` when that entry's timed refresh comes round
  (`CMS_REVALIDATE_SECONDS`, 300s). A `status` event regenerates every page but does not revalidate
  the entry, so a published or unpublished book waits for the same refresh. The fetch has no language parameter: the `/kmc` page's request has none, and adding one here
  would be a second request and entry. Pages and Home move to a language together.
- **`kmcBooksFrom`** (`home-adapters.ts`): the set from Books List, titles trimmed, blank titles and
  repeated slugs dropped, slug and title only (about 8 KB of JSON for 100 books, 2 KB gzipped); the
  count from Recommended Books, capped at `MAX_SPINES` (11, what the shelf holds at its 28px pitch,
  §21) and logged when capped.
- **`SpineShelf`** (client): the server HTML holds the first `count` books, so the shelf works without
  JavaScript and hydration matches. After mount, `pickRandom` (`src/lib/random-pick.ts`, a partial
  Fisher–Yates) draws `count` from the set; spines are keyed by slug. With no more books than `count`
  nothing is picked and the order stands: the static shelf never shuffles.
- **No visible swap.** Until the pick, the titles are `opacity: 0` under `scripting:`, so a browser
  with scripting off shows the first set at once. The picked titles fade in (`nid-spine-in`, 300ms), and
  appear at once under reduced motion. It is an animation, not a transition, because most picked
  spines are new elements, which a transition would not fade. If the script never runs,
  `nid-spine-failsafe` shows the titles after 3s, as the fabric's pending rule does (§117). Only the
  titles go transparent: the spines, their hairlines and the tile's size never change.

### What each state shows

| The KMC document… | The shelf | Log, `[cms] home:` |
|---|---|---|
| arrives with both sections | `count` random books from Books List | `kmc(set 100, count 10)` |
| has no "Recommended Books" | random books, `count` = 11 | `…; no "Recommended Books", count 11` |
| has no "Books List" | Recommended's items are the set, its size the count (they change only when the cache refreshes) | `…; no "Books List", set from "Recommended Books"` |
| has neither, or no books | empty, heading and link stay | `…; … empty shelf` |
| is not published (404, no title) | empty; the route gate unlinks the heading | `kmc(not published: …)` |
| does not arrive (FIXTURE, `next dev` with the CMS down) | the static eleven, marked static | `static=kmc(document unavailable)` |

The CMS-fed tile is no longer marked static: Home's waiting list in §127 drops from 13 tiles to 12.

**Follow-up:** add `typeTag("book")` to the KMC document's tags (`tagsFor`, `cms-tags.ts`), so a
book's webhook refreshes the KMC entry, and with it Home and `/kmc`, at once.
`/kmc` is unchanged: `appendText` skips STRUCTURED sections, and its log still lists both book
sections as unused.

### Verified (11 Dec 2026)

`tsc` and `npm run lint` clean. `pickRandom` checked from a scratch script (the repo has no test
runner): no repeats over 20,000 draws of 10 from 100, every book drawn (1,905–2,085 times each),
`min(count, set)` items, empty input and a zero count give `[]`, and the input is never changed.
Builds in scratch copies:

- **FIXTURE** (no `.env.local`): exit 0; Home's shelf is the eleven static titles in board order,
  with no reveal classes. `npm run verify:tokens`: PASS 667.
- **LIVE** (`nidapi.smartdiner.co`): exit 0, 187 pages, 253 documents, 0 failed; `kmc(set 100, count
  10)`; `STATIC` 88 → 87 content boxes; `knowledge-management-centre` is one URL in the build cache.
  Home's HTML has the first ten Books List titles and all 100 slugs; `/kmc` has its seven sections.
  Built before §135 was merged, with its `?lang=` change applied to a scratch copy (the backend
  had started answering `?locale=` with a 400); rebuilt on top of §135 after the rebase.
- **`next start`** on that build, Playwright at 1440: five reloads, five different sets of ten; no
  frame showed the first ten before the pick; the shelf stayed 330 × 196 throughout; no console
  errors or warnings (no hydration mismatch). The page's CLS of about 0.005 comes from other tiles
  (Study, Academic, the alumni portrait), not the shelf. With JavaScript off: the first ten, at
  opacity 1. Under reduced motion: no animation.
- **`kmcBooksFrom` against fake responses** (scratch script): no "Books List" (Recommended's ten are
  the set), no "Recommended Books" (count 11), neither (empty), a count of 14 (capped, logged), an
  empty Recommended (count 0), an empty Books List, blank titles and repeated slugs (dropped,
  counted), "BOOKS-LIST" (matched), a section of another type key (ignored). All as the table says.
- **WebKit 26.5** (Playwright) at 375, 768 and 1024, three loads each and one with JavaScript off:
  a new set every load, no first-ten flash, the titles at opacity 1 without JavaScript, no console
  errors, no horizontal scroll, the tile square throughout. Two things seen, neither from this
  change: at 375 the shelf grows 28px about 600ms in, while its titles are still transparent,
  because the heading wraps to two lines in the fallback face and to one in Futura (the shelf
  takes the height the heading frees); and the CMS's titles are longer than the board's, so 2–4 of
  ten end in an ellipsis at 768 and 1024 (0–1 at 375), the clipping §21 designs for. With ten
  spines the shelf leaves about 60px empty at the right at 375 and 768; the board drew eleven.

## 135. The CMS's language parameter is `lang`; an unknown query parameter fails the build

**Found 11 Dec 2026.** Every LIVE build stopped on its first Home render with `[cms] FETCH FAILED —
/public/content/home?locale=en: HTTP 400`. The backend's Hindi release (NID-backend `9196e7a`) named
its language parameter `lang` (`en` or `hi`, default `en`; frontend-api-guide §2.10), and its
validation (`forbidNonWhitelisted`) answers any parameter it does not list with a 400: `property
locale should not exist`. Until then it ignored `?locale=`, which Home and the chrome had sent since
Stage 1 "for the day it is honoured".

- `getHome.ts` and `getSiteChrome.ts` ask for `/public/content/home?lang=<locale>`. The locales are
  `["en"]`, so the response is the same English document. The two calls still share one URL, so one
  request and one cache entry.
- **An unknown query parameter is now a build failure, not a no-op.** A 400 is not "not published"
  (§127): it fails a LIVE build and, at runtime, keeps the last good page (§133). The parameters the
  API lists: `/public/content/{slug}` takes only `lang`; `/public/content-items` takes `contentType`,
  `isFeatured`, `taxonomyTermSlug`, `sort`, `limit` (at most 50), `page` and `lang` (§3, §4). Checked
  on 11 Dec: every other CMS URL in `src/` and `scripts/` uses only those, with `contentType` values
  that `/public/content-types` lists.
- No other page sends `lang` yet. For Hindi, every call adds it in the same language (the guide's
  rule), which changes every URL and so every cache key.

## 136. Hindi groundwork: every page under /hi behind a build flag, every CMS request in the page's language

**Decided 11 Dec 2026 (Sohrab).** The site can render every page in Hindi at `/hi/...`. No visible
design work yet beyond a language switch (below, added the same day): no "not yet in Hindi"
notice, no Devanagari font. The backend
contract (frontend-api-guide §2.10, cms-guide §11.2): every public API takes `?lang=en|hi` (anything
else is a 400, §135); text with no Hindi comes back in English; slugs, links, images, dates and the
response shape are the same in both languages; a page response adds `language` and `hasTranslation`,
site-config adds `languages`.

### The flag

`NEXT_PUBLIC_HINDI=on` adds `"hi"` to `routing.locales` (`src/i18n/routing.ts`). It is inlined at
build: changing it takes a rebuild. Off, unset or anything else builds the English-only site. On
Vercel it is set for **Preview** only; Production stays off until Hindi ships.

`localeDetection: false`: the URL decides the language. An unprefixed path goes to `/en` whatever
Accept-Language or the `NEXT_LOCALE` cookie says (checked with `next start`: `/` and `/about` with
`Accept-Language: hi-IN` and `NEXT_LOCALE=hi` both 307 to `/en…`). `alternateLinks: false`:
next-intl's own `Link` header would point x-default at the unprefixed path; hreflang comes from page
metadata instead (below). Neither option changes the English-only build: with one locale, detection
always resolved to `en` and next-intl sent no `Link` header.

### `lang` on every CMS request, added in one place

`client.ts`'s `cmsFetch` and `cmsFetchPage` add `lang=<locale>` to every path before the cache, so
the language is in the URL, the `unstable_cache` key, the per-worker memo and the §71 build cache's
key. Callers never write `?lang=`: a path that already has one throws. The language
(`src/lib/api/lang.ts`) is, in order:

1. an explicit `lang` argument;
2. a `withCmsLang(locale, …)` scope (`AsyncLocalStorage`), for code outside a page render that
   reaches the CMS through loaders: the five `generateStaticParams` that read a list (articles,
   faculty members, labs, B.Des and M.Des disciplines), each given its parent's `locale`;
3. the render's `[locale]` root param (`next/root-params`).

`next/root-params` throws inside `unstable_cache`, so the lookup sits in `cmsFetch`, outside the
cache, and nothing inside a `cmsCached` load relies on it. The one nested load, the published index,
passes its language explicitly. React `cache()` is keyed by the path with its language, because one
Hindi render asks for some documents in both (its own document in Hindi, the index in English).

Explicit languages: `getSiteChrome(locale)` and `getHome(locale)` pass theirs to every request (the
locale is their `cache()` key, so `getSiteChrome("en")` cannot return Hindi); the Sitemap reads the
chrome in the render's locale (it read `routing.defaultLocale`, which would have put English footer
labels on `/hi/sitemap`). In English the URLs gain `?lang=en` where they had none. Home and the chrome
already sent it (§135); the KMC document, which sent none, now sends it with them.

`renderMemo` under `next dev` was one value per process; it is now one per language, or the first
language visited would serve both. Per render in a build and on a server, unchanged.

**Tags stay language-free.** `tagsFor` reads the pathname and `contentType`, never `lang`. Checked
for the home document, a page document, two lists, site-config and contact-details: the tags with
`?lang=en`, `?lang=hi` and no `lang` are identical. One webhook call refreshes both languages.

### Publication is per page

`publishedIndex()` reads English only. A page is published or not in both languages at once, and a
Hindi document with no Hindi text comes back in English, title included, so it 404s or lacks a title
exactly when the English one does. The route gate reads the index, so it is English too. Documents and
lists are fetched in the page's language: a Hindi page's own document and every list it reads ask
for `lang=hi`. The cost in a LIVE build with the flag on: every document and list twice, plus the
English index the Hindi pages share. Media HEADs are per file, so once.

### `hasTranslation`

`language` and `hasTranslation` are on `PublicContentResponse` (optional, checked by the guard when
present), `languages` on `SiteConfig`. `hasTranslation` rides beside the page in `PageData`
(`getPage`, `getDiscipline`, `getFacultyMember`) and `ArticleResponse`, never in the content model
(`design/tokens/content-model.ts` is the backend contract, unchanged). It is set only when a document
arrived, so FIXTURE results are unchanged. Nothing reads it yet. A "not yet available in Hindi" notice
would. Home, the faculty directory, the awards gallery and the archive do not carry it.

### Messages, metadata, sitemaps

- `messages/hi.json` has `en.json`'s keys, translated (below, "Hindi messages, dates and digits";
  until then a copy of `en.json`). `scripts/lint-messages.mjs`,
  part of `npm run lint`, fails when a locale file's keys differ from `en.json`'s (missing, extra, or
  a string in one and a group in the other). Tested with a key removed and one added: both named, exit 1.
- With two locales, every indexable page's metadata has `alternates.languages`: `en`, `hi`, and
  `x-default` on the `/en` page (`src/i18n/alternates.ts`, `localeAlternates`). Applied in
  `secondaryMetadata`, `facultyMetadata` and every page's own `generateMetadata`. Not on `/swatch`
  (noindex). With one locale it returns nothing, so the English-only `<head>` is unchanged. **The URLs
  are relative**: there is no `metadataBase`, and Next leaves relative alternates as paths. Search
  engines want absolute URLs: set `metadataBase` to the launch domain before Hindi ships.
- There is no machine sitemap (§106: no `app/sitemap.ts`, still on the "Before launch" list). The
  HTML Sitemap exists in both languages, `/en/sitemap` and `/hi/sitemap`, each linking its own
  language's pages through next-intl's `Link`.
- FIXTURE builds with the flag on render the fixture's English under `/hi`.

### The build summary

`PAGES` and the `[slug]` route lines count per language when there are two; `DOCUMENTS` counts per
`lang`; a new `REQUESTS` line counts every request that reached the CMS by `lang`, media HEADs
separately. The one `GET` with no `lang` is `next.config.ts`'s media-host probe of the home document,
which is not a page's request. `verify-redirects.mjs` reads every locale named on routing.ts's
`locales:` line, now that the line is a conditional.

The summary's other lines (`GATE`, `STATIC`, `REMOVED`, `UNPUBLISHED`) are keyed by route without
the locale: with the flag on, a Hindi page's report replaces its English page's, and they count one
language.

### Verified (11 Dec 2026)

`tsc` and `npm run lint` clean. FIXTURE builds in scratch copies, never the repo's `.next/`:

- **Flag off against `main` (`194111e`)**: exit 0, 94 pages each. The route table, the prerender
  manifest's 99 routes and the app-path manifest identical. Under the R normalisation (§127),
  **95 of 96** prerendered `.html` files identical. The 96th, `/en/programmes/bdes/animation-film-design`,
  differs in one place: its `<link rel="preconnect" href="https://use.typekit.net">` sits after the
  metadata instead of before `<title>`. The same tags, in a different order. Deterministic: main
  against a second main build, and this branch against a second build of itself, are 96 of 96 each.
  The preconnect's place already varies by page (before `<title>` on 15 of 93 pages in main, 14
  here): it depends on whether a page's metadata resolves before React flushes the shell. The likely
  cause is the extra async step `cmsFetch` takes to read the language, on the one page whose FIXTURE
  metadata goes through a `cmsFetch`. **Accepted (Sohrab, 11 Dec 2026).** The alternative,
  skipping the language lookup in FIXTURE, would stop FIXTURE builds catching a CMS call made with
  no language, which the flag-on build is what proved.
- **Flag on**: exit 0, 188 pages (en 94, hi 94), every `/en` route has its `/hi` twin; every
  `[locale]` route `●` or `○`, `/api/revalidate` the one `ƒ`. `/hi/*` pages carry `<html lang="hi">`,
  their links point at `/hi/...`, and every page but `/swatch` has the three alternates.
- **LIVE with the flag on**: not run here (the CMS is not reachable from the sandbox). Sohrab's run
  to follow: `REQUESTS` should show en and hi close to equal, and `UNPUBLISHED` the same as an
  English-only build.

### The language switch

`src/components/header/LanguageSwitch.tsx`, rendered only when the build has Hindi (`HINDI &&` at
both call sites, so with the flag off the element is not in the tree at all). A next-intl `Link`
with `locale` set to the other language and `href` the current pathname through `normalise()`:
next-intl's pathname has no locale segment, so `/en/about` links to `/hi/about` and back, `/en` to
`/hi`. A link, not a button: it navigates. Query string and hash are not carried. No page reads a query
string (the faculty directory's views are paths, §82, so they carry over), and `useSearchParams`
would need a Suspense boundary on every static page.

- **Label.** *Since replaced by the अ/A icon, the endonym now visually hidden (below, "The switch
  as an icon").* The other language's endonym, in its own language: `<span lang="hi">हिंदी</span>` on
  English pages, `<span lang="en">English</span>` on Hindi ones, `hrefLang` on the link. The
  endonyms are constants in the component, not messages: the same word on every page. The
  accessible name is the endonym followed by a visually hidden sentence in the page's language
  (`LanguageSwitch.name`: "Read this page in Hindi" / "यह पृष्ठ अंग्रेज़ी में पढ़ें"), so the visible
  label starts the name (WCAG 2.5.3) and each part keeps its own `lang`. An `aria-label` could carry
  only one. Every value in that file is Hindi now (below, "Hindi messages, dates and digits").
- **Where.** In Apply's place in the header, at every width (below, "The switch replaces Apply").
  Until then it sat left of Apply from `tablet` up and in the drawer below it; that first spot was
  provisional.
- **Focus.** *The switch is now a full page load (below, "The switch is a full page load"); the
  focus hand-off is unchanged.* The switch is a soft navigation, but it remounts the whole tree under
  `[locale]/layout.tsx` (the header element is a new node afterwards), so nothing held in a component
  reaches the new page. The page being left writes the target locale to `sessionStorage`
  (`nid:language-switch`); the new page's switch reads it once and focuses `<main>`, as a menu link
  does.
- **Byte-identical with the flag off, two traps.** (1) The messages are serialized into every page,
  so `[locale]/layout.tsx` leaves the `LanguageSwitch` namespace out of the client provider unless
  `HINDI`. (2) The header slot shares Apply's child position in one fragment. As a sibling slot of
  its own, even rendering `false`, it moved the Accessibility button to a new index and changed its
  `useId` (`_R_beaivb_` became `_R_feaivb_`, the panel's `id`/`aria-controls`) on every page: the
  first flag-off build differed in all 96 `.html` files for that reason alone.
- **The locale cookie.** *No longer written: the switch is a plain `<a>` now (below, "The switch is
  a full page load").* next-intl writes `NEXT_LOCALE` from the browser when a locale-changing
  link is clicked. It decides nothing (`localeDetection: false`, above). Left on: `localeCookie: false`
  in `routing.ts` would change every page, since the cookie config is serialized into the props of
  every next-intl `Link` in the payload.

### Verified, the switch (11 Dec 2026)

`tsc`, `npm run lint` clean. FIXTURE builds in scratch copies against `779f681`:

- **Flag off**: 94 pages, the route table identical, and **574 of 574** prerendered files (96
  `.html`, 478 `.rsc`) identical with the build id and chunk names normalised. Nothing else
  normalised.
- **Flag on**: 188 pages (en 94, hi 94), every `[locale]` route `●` or `○`, `/api/revalidate` the one
  `ƒ`. No `cookies()`/`headers()` added.
- **Browser** (Playwright, `next start`): the header switch is visible at 1440, 1024 and 768 and
  hidden at 390, where the drawer has it; `href` `/hi/about` on `/en/about` and `/en/about` on
  `/hi/about`, `/hi` on `/en`; `hreflang` and the label's `lang` as above; hover changes the colour,
  transition 150ms. Keyboard: Tab reaches it in 4 presses at 1440 and 768 (skip link, wordmark,
  theme trigger, switch), 17 through the drawer at 390; Enter switches (soft navigation), the new
  page's `<html lang>` follows, focus is on `#main-content` and the next Tab lands on the page's
  first link inside `<main>`; from the drawer the menu ends closed and body scroll unlocked. No
  console errors on `/en/about`, `/hi/about`, `/en`, `/hi/programmes/bdes`.
- **Not done**: a LIVE build, and `verify:a11y` (the switch adds no heading, landmark or clamp).
  Devanagari renders in the system fallback until the font stacks get one (above).

### The switch replaces Apply

**Decided 11 Dec 2026 (Sohrab).** With Hindi on, the language switch takes the Apply button's place
in the header, at every width, phones included, and Apply moves into the menu drawer. Why: the
first spot split the switch in two, in the header from `tablet` up and at the bottom of the drawer on
phones, where a reader who cannot read the page has to find the menu first. The 390 row has room for
one pill beside the theme trigger and the three icon buttons, not two (measured below). Of the two
controls, the language is the one a reader needs before anything else on the page; Apply is one
destination among the menu's. With the flag off nothing changes: Apply in the header, no switch.

- **Header.** *The switch has since left the pill for an icon (below, "The switch as an icon").*
  The switch in Apply's pill: `h-7`, `rounded-pill`, `bg-surface-page`, `px-3`,
  `text-h6`, `text-text-secondary`, hover `bg-surface-raised`, `150ms ease`, colour only. The class
  is one constant, `PILL_LINK` (`src/components/header/pill.ts`), used by the header's Apply, the
  switch and the drawer's Apply; with the flag off it is exactly the string Apply rendered before.
  The switch and Apply stay in the one fragment, Apply its second child, `HINDI &&` and `!HINDI &&`,
  so no control after them changes index (the `useId` trap above).
- **Drawer.** The drawer's copy of the switch is gone. Apply is the first item after the close row,
  above the menu sections: the same `APPLY_HREF`, `prefetch={false}`, `PILL_LINK` with `-ml-3` so the
  label lines up with the section titles. A link in the drawer, so it closes the menu and sends focus
  to the new page's `<main>` like every menu link. Its label is a message, `MainMenu.apply`
  ("Apply" / "आवेदन करें"), so it reads in the page's language; the header's flag-off Apply keeps its
  literal, which is what keeps the flag-off pages unchanged. The `MainMenu` namespace is left out of
  the client messages with the flag off, as `LanguageSwitch` is. Nothing in the drawer takes a
  `useId`, so the new slot before the sections shifts nothing.

### Verified, the switch in Apply's place (11 Dec 2026)

`tsc`, `npm run lint` clean. FIXTURE builds in scratch copies against `209b040`:

- **Flag off**: 94 pages, the route table identical, and **574 of 574** prerendered files (96
  `.html`, 478 `.rsc`) identical with the build id and chunk names normalised. Nothing else
  normalised.
- **Flag on**: 188 pages (en 94, hi 94), every `[locale]` route `●` or `○`, `/api/revalidate` the one
  `ƒ`.
- **Browser** (Playwright, `next start`, a fresh page per check): the switch is in the header at 1440,
  1024, 768 and 390, and in the drawer nowhere. Apply is not in the header. 28 high, radius 24, hover
  fill `surface/page` to `surface/raised`, transform `none` before and after, transition 150ms. At
  390 the row fits with the 12px gap intact: `हिंदी` is 51 wide, `English` 76. At 320 the Hindi page's
  compact mark (16–50) still clears the theme trigger (62). **The trigger is off centre below
  `tablet`, as it already was:** at 390 Apply put its centre 26px left of the header's (169 against
  195, `209b040`); the switch puts it 9px left on English pages (186) and 34px on Hindi ones (161,
  since `English` is the wider label). From 768 up it is on 384 exactly in every case: the side
  frames are equal only while the right one's content is narrower than half the row.
- **Keyboard**: header Tab order at 1440 and 390, both languages: skip link, wordmark, theme trigger,
  switch, Accessibility, Search, Main menu. Enter on the switch: `/en/about` to `/hi/about` and back,
  `<html lang>` follows, focus on `#main-content`, the next Tab lands on the page's first link. The
  drawer at 390: Close menu, Apply ("Apply" / "आवेदन करें", `/en|hi/study/admission`), then the
  sections; Enter on Apply navigates, the drawer ends closed and inert, body scroll unlocked, focus on
  the new page's `#main-content`. No console errors.
- **Not done**: a LIVE build, and `verify:a11y` (no heading, landmark or clamp changed).

### The switch as an icon

**Decided 11 Dec 2026 (Sohrab).** The header's switch is now an icon, the same in both languages:
a Devanagari अ at the top left and a Latin A, smaller, at the bottom right, their boxes overlapping
on the diagonal, the common language glyph. It replaces the text pill (`हिंदी` / `English`).

- **The glyph.** `language` in `Icon.tsx`, a FILLED glyph in a 24×24 viewBox, `currentColor`,
  like `arrow-arc-left` and `document`. The letters are path outlines, not `<text>`: a `<text>`
  अ renders only if the visitor has a Devanagari font, which the site does not load yet. Outlines
  read with fonttools from two OFL 1.1 fonts, taken from npm into a scratch folder and not added as
  dependencies: अ from Noto Sans Devanagari Medium (500, `@fontsource/noto-sans-devanagari`
  5.3.2), 13 units high from (1, 2); A from Jost SemiBold (600, `@fontsource/jost` 5.3.1), 10.5
  high to (23, 22). Jost stands in for Futura PT, which is not OFL. The weights were picked from six
  rendered candidates at 16px beside `search` and `person-arms-spread`: at these sizes every stem
  comes out near 2 units (अ's stem 2.0, its headline 1.7; A's legs 2.1, crossbar 1.6), the stroke
  of `search`. The ink does not touch: A's apex sits right of अ's stem.
- **The control.** Still a link (it navigates), drawn as an icon button `size="small"`:
  `IconButton.tsx` now exports `iconButtonClass(size, tone)` and `ICON_SIZE`, which `IconButton`
  itself uses, so the switch cannot drift from Accessibility and Search. 24×24, `p-1`, a 16px
  icon, `text-icon-quaternary`, hover `bg-accent-quaternary`, `150ms`, the focus ring.
  `IconButton`'s class string is unchanged byte for byte.
- **The name.** No visible text, so the name is visually hidden text, not an `aria-label` (which
  could carry only one `lang`): the endonym in its own language first (`<span lang="hi">हिंदी</span>`
  on English pages, `<span lang="en">English</span>` on Hindi ones), then `LanguageSwitch.name` in
  the page's. `hrefLang` stays. `title` is the target language's endonym, a hover hint. Being
  shorter than the name, it may also be read out as the link's description.
- **Where.** The same fragment slot as before, Apply its second child (the `useId` trap above).
  `PILL_LINK` stays: the header's flag-off Apply and the drawer's Apply still use it.
- **The theme trigger is centred at 390 now**, in both languages: the right frame holds four 24px
  buttons whatever the language, and they fit inside half the row. The trigger's centre is 195
  against a header centre of 195. With the pill it was 9px left (English) and 34px left (Hindi).

### Verified, the switch as an icon (11 Dec 2026)

`tsc`, `npm run lint` clean. FIXTURE builds in scratch copies against `3d94eff`:

- **Flag off**: 94 pages, the route table identical, and **574 of 574** prerendered files (96
  `.html`, 478 `.rsc`) identical with the build id and chunk names normalised. Nothing else
  normalised.
- **Flag on**: 188 pages (en 94, hi 94), `/api/revalidate` the one `ƒ` route.
- **Browser** (Playwright, `next start`, a fresh page per check, `/en/about` and `/hi/about`, 1440
  and 390): the switch is 24×24 with a 16×16 icon, on the same row and pitch as Accessibility and
  Search (32px apart), and its class equals Search's. Hover fills `accent/quaternary`, the colour
  stays, transform `none`, transition 150ms. The name is "हिंदी, Read this page in Hindi" on English
  pages and "English, यह पृष्ठ अंग्रेज़ी में पढ़ें" on Hindi ones; `title` `हिंदी` / `English`;
  `hreflang` `hi` / `en`. The icon takes the theme's icon colour in terracotta light and indigo dark.
- **Keyboard**: the header Tab order at 1440 (English) and 390 (Hindi): skip link, wordmark, theme
  trigger, switch, Accessibility, Search, Main menu. The focus ring is 2px solid `border/strong`,
  offset 2. Enter switches, `<html lang>` follows, focus lands on `#main-content`. No console
  errors.
- **Not done**: a LIVE build, and `verify:a11y` (no heading, landmark or clamp changed). The browser
  checks ran on Playwright's chromium 1255. 1.62.1 asks for 1234, and something outside this work
  had removed that from the shared browser cache, so `npm run verify:a11y` will want
  `npx playwright install chromium-headless-shell` first.

### Hindi messages, dates and digits

**11 Dec 2026 (Sohrab).** Every value in `messages/hi.json` is Hindi. Keys, ICU placeholders and
plurals are as in `en.json` (checked: 133 keys, the same placeholders in each). The register is
formal, government style, as nid.edu and GIGW sites write. **These are drafts, not approved.**
`Claude outputs/hi-strings-review.csv` (key, English, Hindi draft, note; UTF-8 with a BOM so Excel
shows the Devanagari) goes to Ravi/NID. 70 of its 133 rows carry a note on something to confirm.

- **Names as NID's own Hindi writes them**, read from the Hindi pages of the last LIVE build
  (history, KMC, admission, the programme pages): एनआईडी; राष्ट्रीय डिज़ाइन संस्थान; बैचलर ऑफ डिज़ाइन
  (बी.डेस.), मास्टर ऑफ डिज़ाइन (एम.डेस.), पीएच.डी., with the full stops; डिज़ाइन with the nukta; परिसर,
  संकाय, पूर्व छात्र, ज्ञान प्रबंधन केंद्र, एकीकृत डिज़ाइन सेवाएँ, शैक्षणिक कैलेंडर, संगोष्ठी, सुगम्यता;
  the chandrabindu plural (सेवाएँ, not सेवाएं). Event is आयोजन, so कार्यक्रम stays for academic
  programmes, as the CMS has it.
- **What the messages do not reach.** The menu's section titles are the CMS's (the FIXTURE menu is
  English). *The theme names are now transliterated on Hindi pages (below, "Theme names in
  Hindi").* The theme names (Kiln, Lantern, Loom, Circuit, Threshold, Confluence) stay English in
  both languages: the backend treats them as the same in both, and the review sheet asks NID to
  decide. The FIXTURE build's page text, fixture dates included, is English. The header's labels and
  the campus names were hard-coded English until the change below ("The header's labels and the
  campus names").
- **Overlines and Devanagari.** Tracking and uppercase are off on Hindi pages (below, ":lang(hi)").

**Dates** go through next-intl's `createFormatter` (`formatterFor` in `src/i18n/format.ts`), pinned
to `Asia/Kolkata` as before. Each part (day, month, year) is formatted on its own and assembled in
`src/lib/content/format.ts`, because the boards set an order no locale's default gives. The Hindi
month names come from the locale (जुलाई, फ़रवरी, अक्टूबर).

- The card date is day first in Hindi, "23 जुलाई 2026", as NID's Hindi writes dates ("7 अप्रैल
  1958" on the history page). English keeps "July 23 2026".
- The archive's two-digit day comes from `day: "2-digit"`, not from padding, so it would follow
  Devanagari digits too.
- The formatter is not the request config's: a `timeZone` or `formats` set there is serialized into
  every page's client provider, which would change the English pages.

**Digits are Latin for now**, pending NID's answer. `NUMBERING_SYSTEM = "latn"` in
`src/i18n/format.ts` is the one switch: `"deva"` turns every formatted date and number Devanagari.
It covers the dates above and the numbers that go through `formatNumber`: the seat counts (a
discipline's key info, and "{count} सीटें" on the B.Des/M.Des cards) and the Accessibility panel's
spoken text size. It does not cover:

- digits typed into messages or CMS text ("4 वर्ष", "2.5 वर्ष", the CMS's "1958");
- the news archive's year headings. `yearInIndia` is Latin on purpose, because it is the grouping key
  and is built without a locale. Devanagari digits there would need the headings formatted where the
  locale is known.

**The extra-await trap, again.** The first flag-off build differed in 6 of 574 files: the B.Des page
and its discipline page, with the same text but the RSC rows in a different order. The cause was an
`await getLocale()` added to `GroupedCards` and `getDiscipline` to format the seat count. Even inside
an existing `Promise.all` it moved when React flushed those rows. Both now read
`HINDI ? await getLocale() : routing.defaultLocale`. With one locale the locale can only be the
default, so the English-only build takes no extra await. The next flag-off build was 574 of 574.

### Verified, Hindi messages (11 Dec 2026)

`tsc` and `npm run lint` clean (lint-messages: 133 keys in both files).

The new date code was checked against the old `formatToParts` code in English, once every 37 hours
from 2024 to 2026 (about 700 instants). `formatDate`, `formatArchiveDate`, `formatEventDate` and
`yearInIndia` gave identical output.

FIXTURE builds ran in scratch copies, never the repo's `.next/` (which holds the LIVE build):

- **Flag off against `69be01a`**: 94 pages and an identical route table. **574 of 574** prerendered
  files (96 `.html`, 478 `.rsc`) were identical, with the build id and chunk names normalised. The
  client chunk holding the Accessibility panel changes, because its announcement now formats the
  size; the chunk-name normalisation covers that.
- **Flag on**: 188 pages (en 94, hi 94), with `/api/revalidate` the one `ƒ` route. On `/hi`, the news
  cards read "23 जुलाई 2026", the archive "19 मई 2026", and a discipline's key info "सीटें 19". The
  `/en` pages keep "July 23 2026".
- **Screenshots**: header, menu drawer, footer and Accessibility panel, saved in
  `Claude outputs/hi-screenshots/` (git-ignored). Taken with Playwright against `next start`, a fresh
  page per shot, reduced motion, `/hi/about` at 1440 and 390. The text-size step announces "पाठ का
  आकार 125%". No console errors. Devanagari renders in the system fallback face, as above.
- **Not done**: a LIVE build with the new messages, and `verify:a11y`. No heading, landmark or clamp
  changed: some strings are longer, but no clamp holds a message.

### The header's labels and the campus names

**11 Dec 2026 (Sohrab).** Two new namespaces in both message files, at the end of each:

- `Header`: the wordmark link's name ("National Institute of Design — home"), the theme picker
  ("Theme", "Choose a theme", "Light", "Dark", "Learn more about the themes"), "Search", "Main
  menu", "Close menu" and the drawer's "Menu". Read by four client components (`Header`,
  `ThemeSwitcher`, `ThemeMenu`, `MainMenu`) through one hook, `useHeaderLabel`
  (`src/components/header/labels.ts`).
- `Campus`: Ahmedabad, Gandhinagar, Bengaluru (अहमदाबाद, गांधीनगर, बेंगलुरु). Read on the server
  only, by `campusNames()` (`campus-names.ts`), wherever a campus is named: the B.Des/M.Des cards'
  meta line, a discipline's and a programme's key info, a faculty member's key info, and the faculty
  directory's campus groups.

**How the English-only build stays identical.** Every namespace in `en.json` is serialized into
every page through the client provider. `[locale]/layout.tsx` now filters the client messages. The
`HINDI_ONLY` namespaces (`LanguageSwitch`, `MainMenu`, `Header`) go to the client only when the
build has Hindi. The `SERVER_ONLY` one (`Campus`) never goes. The layout filters rather than
respreads, so every other namespace keeps its order. With the flag off the header renders
`labels.ts`'s English literals, which must say what `en.json`'s `Header` group says: the flag-on
English pages read the messages. Their keys are tied by type to `en.json`'s, their values by that
comment. The campus names follow the locale's pattern (`src/i18n/format.ts`):
`HINDI ? await campusNames() : campusName`, so the English-only build takes no extra await.

The wordmark's own `aria-label` ("National Institute of Design", `Wordmark.tsx`) is still English.
The link's name overrides it, so a screen reader does not announce it in the header.

### `:lang(hi)`: no tracking, no uppercase

**11 Dec 2026 (Sohrab).** These rules are independent of the Devanagari face. Devanagari joins its
letters along the headline (शिरोरेखा), and letter-spacing opens gaps in it: the footer's "संपर्क"
and "सहयोग" read as separate letters (seen in the screenshots above). In `globals.css`, unlayered:

- `html:lang(hi)` sets all 23 `--nid-type-*-tracking` tokens to `normal`. Every text style reads
  its tracking through `var()` from these tokens, so this covers them all in one place, the 0 ones
  too, in case a style gains tracking later. The selector is 0,1,1, above the tokens' `:root` 0,1,0.
  The tokens are never redeclared in a media query. The wordmark's `tracking-tight` is a Tailwind
  value, not a token, so it stays: the mark is the same in both languages.
- `:lang(hi)` on `.uppercase`, `.nid-label-overline` and `.nid-label-button` sets
  `text-transform: none`. Uppercase does nothing to Devanagari, but on a Hindi page it would still
  capitalise the Latin in it. Unlayered, so it beats `uppercase` in `@layer utilities`.

Neither rule matches anything on an English page: the `/en` footer overline still computes `1.92px`
and `uppercase`.

### Verified, labels and `:lang(hi)` (11 Dec 2026)

`tsc` and `npm run lint` clean (lint-messages: 146 keys in both files). `npm run verify:tokens`:
PASS 667. It builds into the repo's `.next/`, which replaced the LIVE build held there: rebuild LIVE
to read the CMS's Hindi pages again. FIXTURE builds in scratch copies:

- **Flag off against `a177eda`**: 94 pages, the route table identical, **574 of 574** prerendered
  files identical with the build id and chunk names normalised. The first comparison was 573:
  `/en/programmes/resources.html` had its Typekit preconnect at a different place. HEAD's own two
  builds disagreed on that page in the same way, and against HEAD's second build all 574 matched.
  The preconnect race above is not deterministic on every page, so a single differing preconnect
  needs a second baseline build before it counts.
- **Flag on**: 188 pages (en 94, hi 94), `/api/revalidate` the one `ƒ` route.
- **Browser** (Playwright, `next start`, a fresh page per check, `/hi/about` at 1440 and 390):
  - The header reads "राष्ट्रीय डिज़ाइन संस्थान — मुखपृष्ठ", "थीम", "खोजें", "मुख्य मेनू".
  - The drawer is "मेनू", its nav "मुख्य मेनू", and both close controls "मेनू बंद करें".
  - The theme list is "थीम चुनें", with six "हल्का" buttons, and its link reads "थीमों के बारे में
    अधिक जानें".
  - The footer overline computes `letter-spacing: normal`, `text-transform: none`.
  - The Hindi discipline page's campus row reads अहमदाबाद.
  - No console errors. Screenshots of the header, menu, footer, Accessibility panel and theme menu
    are in `Claude outputs/hi-screenshots/`.
- **Not done**: a LIVE build, and `verify:a11y` (no heading, landmark or clamp changed).

### Merged with `main` (11 Dec 2026)

`origin/main` at `383ecbd` (§137–§140) merged into the branch. Four files conflicted, both sides
kept in each:

- `types.ts`: the page guard checks `language`/`hasTranslation` and `facts`.
- `getHome.ts`: main's four new requests (§138: the alumni and pride lists, the academic calendar
  list, the Director's document) are in getHome's `Promise.all`s with getHome's explicit `locale`,
  like its other requests. `lang` comes from client.ts; no path builds its own. `/study`'s calendar
  request (getPage) reads the render's root param, and both resolve to the same URL, so they still
  share one cache entry.
- `getPage.ts`: both sides' imports.
- These notes: §136, then §137–§140. §138's "No `lang`" line and the same comment in
  `academic-calendar.ts` now say client.ts adds it.

Nothing else on main called the CMS. §139's rail and band read `navigation.header` from the page's
own document, which is already fetched in the page's language.

### Equal to `main`: the §69/§127 comparison, not byte-for-byte

**Decided 11 Dec 2026 (Sohrab).** With the flag off, "the build equals main" means the comparison
of §69 and §127: the route table and manifests identical, the visible HTML identical (the scripts
removed), and the flight payload identical once row order and row ids are ignored (the
`localeCookie` dedup and `T` rows read by length included). A byte-for-byte comparison of the
`.rsc` files no longer holds, and it is not to be chased.

Why: `cmsFetch` and `cmsFetchPage` await `cmsLang()`, which awaits the `[locale]` root param. That
is one more async step on every CMS call, FIXTURE included. It changes when React flushes some
rows, for example the viewport `<meta>` row, which arrives before the body's rows instead of after.
The rows are the same; their order and ids are not. This was already the case at the branch's first
commit. The earlier "574 of 574" results above compared each step with the previous step, and the
first comparison against main used the §69 method. Byte for byte, the last pre-merge commit
(`32038da`) against its base (`194111e`) differs in the same 180 files as the merge does against
main. An experiment in a scratch copy skipped the lookup in `cmsFetch` with the flag off. That gave
511 of 574, so other awaits on the branch add to it as well. Removing them all would stop flag-off
builds checking for a CMS call with no language, for no visible change.

### Verified, the merge (11 Dec 2026)

`tsc` and `npm run lint` clean. Every build was FIXTURE, in scratch copies, never the repo's
`.next/`:

- **Two `main` baselines** (`383ecbd`): **574 of 574** byte-identical to each other (build id and
  chunk names normalised).
- **Flag off against both baselines**: 94 pages, the route table, the prerender manifest's 99
  routes and the app-path manifest identical. The visible HTML is identical on **95 of 96** pages.
  The 96th, `/en/programmes/bdes/animation-film-design`, has its Typekit preconnect after the
  metadata, which is the accepted exception above. The payloads are identical once row order and ids
  are ignored. Byte for byte, 394 of 574 files are identical: 60 pages, each `.html`, `.rsc` and
  `_full.segment.rsc`, differ in row order or ids only (above).
- **Flag on**: 188 pages (en 94, hi 94); every `/en` route has its `/hi` twin and none is unpaired;
  every `[locale]` route `●` or `○`, `/api/revalidate` the one `ƒ`. `/hi` and `/hi/study` carry
  `<html lang="hi">`. Home's new calendar row links `/hi/study#academic-calendar`. The only `/en`
  links on a Hindi page are its `hreflang` alternate and the language switch.
- **`verify:a11y`, flag off**: 27 passed, 0 failed. One `<h1>` on 95 pages, contentinfo on 93,
  the four clamp runs on 82 each, and the Accessibility panel.
- **`verify:a11y`, flag on (12 Dec 2026)**: 27 passed, 0 failed. One `<h1>` on 189 pages,
  contentinfo on 186 (en 93, hi 93), the four clamp runs on 164 each (en 82, hi 82), and the
  Accessibility panel. The first run with the fix below failed only because `/en/research/bamboo`
  did not load within 45s, twice. That is the font kit's occasional stall (`open()` in the
  script): served on its own, the page loaded in about 1s in both languages. The re-run passed.
- **`verify-a11y.mjs` finds footer pages by the footer label in every `messages/*.json`.** It used
  en.json's alone ("Services and opportunities"). A Hindi page's footer navigation is named
  "सेवाएँ एवं अवसर", so the first flag-on run checked contentinfo on 93 pages, the English ones
  only, and still passed. The `<h1>` and clamp checks did not depend on the label and covered
  `/hi` (189 and 164 pages).
- **Not done here**: a LIVE build, which needs the CMS. Sohrab's run is to follow, with the flag on
  and off. Expect `REQUESTS` en and hi close to equal, and `UNPUBLISHED` the same in both.

### Merged with `main` again (12 Dec 2026)

`origin/main` at `cf5ef37` (§141) merged into the branch. One file conflicted, `getHome.ts`, at
both of its `Promise.all`s:

- main's two page documents (Research & Publications, Campuses) are `pageDocument(slug, locale)`
  beside KMC's and the Director's, and its workshop list (`WORKSHOP_LIST`) is
  `cmsFetch(…, isContentItems, locale)` beside the alumni, pride and calendar lists, the way
  those three went in last time. No path builds its own `lang`; main's
  `/public/content/home?lang=…` is the branch's `cmsFetch("/public/content/home", …, locale)`.
- §141's "No `lang`" line now says client.ts adds it.

§141's other half, Programmes' rail (`subPagesFrom: "menu"`) and its children's band
(`siblingBandFrom: "menu"`), reads `navigation.header` from each page's own document, which is
already fetched in the page's language (as §139's did). Nothing else on main calls the CMS, and
the merge touches no component, heading, landmark or clamp, so `verify:a11y` was not re-run.

### Verified, the second merge (12 Dec 2026)

`tsc` and `npm run lint` clean. Every build FIXTURE, in a scratch copy, never the repo's `.next/`:

- **Flag off against `main`** (`cf5ef37`), by the comparison above: 94 pages, the route table,
  the prerender manifest's 99 routes, the app-path manifest and the routes manifest identical.
  Visible HTML identical on **95 of 96** pages; the 96th is again
  `/en/programmes/bdes/animation-film-design`, its Typekit preconnect after the metadata (the
  accepted exception). Payloads identical on **478 of 478** `.rsc` files with row order, row ids
  and the `localeCookie` dedup normalised (`/en/programmes/bdes` moves which link carries the
  inline `localeCookie`). Byte for byte, 394 of 574, as at the first merge.
- **Flag on**: 188 pages (en 94, hi 94), every `/en` page with its `/hi` twin and none unpaired,
  in the files and the prerender manifest; every `[locale]` route `●`, `/api/revalidate` the one
  `ƒ`. `/hi` carries `<html lang="hi">`. No Hindi page links an `/en` page except through its
  `hreflang` alternate and the language switch.
- **Not done here**: a LIVE build. The new requests to look for in its summary: two more
  documents (`research-publications`, `campuses`) and one more list (`contentType=workshop`)
  per language, each under `REQUESTS` en and hi.

### The switch is a full page load

**Production bug, 14 Dec 2026.** Switching language with the अ/A icon dropped the theme. After
the switch `<html>` had no `data-theme` or `data-appearance` (seen on `/hi/about/history`), so the
page showed unthemed colours and motifs until a reload. The Accessibility panel's settings went
the same way. They are attributes on `<html>` as well (`data-contrast`, `data-a11y`,
`data-text-size`), and `THEME_SCRIPT` sets them in the same pass.

**Cause.** The switch was next-intl's `Link`, a soft navigation. Changing the locale changes the
root layout (`[locale]/layout.tsx`, the one that renders `<html>`), so React replaces `<html>`
with a fresh element carrying only what the layout renders: `lang` and the static-markers flag.
`THEME_SCRIPT` runs from the inline `<head>` script, which is executed only on a full page load.
`ThemeProvider` and the Accessibility panel *adopt* what the script set (they read `<html>` after
mount), so they found nothing and kept their defaults. Within one locale nothing of this happens:
the root layout persists, and so does `<html>`. That is why the bug was only on the switch.

**Fix.** The switch is a plain `<a href>` to the other locale's path, built with next-intl's
`getPathname` (`/hi/about/history` from `/en/about/history`, `/hi` from `/en`). The browser loads
a new document and the head script runs before first paint, as on any first visit. `hrefLang`,
the endonym's `lang`, `title`, the visually hidden name and the class are unchanged. The focus
hand-off is unchanged: the page being left writes `nid:language-switch` to `sessionStorage`, and
the new page's switch reads it on mount and focuses `<main>`. A click that opens a new tab or window
(a modifier key, or not the main button) writes nothing now. Before, it left a note behind in
this tab that would pull focus on the next arrival in that language. No other link changed.

Not taken: re-running the script on the client after a locale change. That would repaint after
React's first commit of the new `<html>`, a frame late, and copy the head script's job into a
second place. A language switch is rare enough that a full load costs nothing a reader notices.

- **The cost.** No prefetch, and the full document and its scripts load again. The other language
  shares no RSC payload with this one anyway.
- **`NEXT_LOCALE`.** A plain `<a>` does not write next-intl's locale cookie. It decided nothing
  (`localeDetection: false`, above), so nothing reads it.
- **The back button.** It returns to the page that was left: from the bfcache with its `<html>`
  intact, or by a full load that runs the script again.

### Decided with Aditya (14 Dec 2026)

- **The अ/A icon is approved** as the language switch (above, "The switch as an icon").
- **No Devanagari web font for now.** The device's own Devanagari face is fine. The "Devanagari
  fallback before Hindi ships" item (CLAUDE.md, routing.ts, the developer manual) is closed; the
  icon's letters stay outlines, so the icon does not depend on any font. The body face's move from
  Tonos to Futura PT the same day (§161) changes nothing here: Futura PT has no Devanagari either.
- **No "not available in Hindi" notice.** A page with no Hindi text shows the English the CMS sends
  back. `hasTranslation` stays unread.
- **English is the default**, as built: `defaultLocale: "en"`, and an unprefixed path goes to
  `/en` (`localeDetection: false`).

### Theme names in Hindi

**Decided 14 Dec 2026 (Aditya).** On Hindi pages the six theme names are direct
transliterations, not translations: Kiln किल्न, Lantern लैंटर्न, Loom लूम, Circuit सर्किट,
Threshold थ्रेशोल्ड, Confluence कॉन्फ्लुएंस. English pages are unchanged. This replaces the
earlier suggestion of translations (भट्ठा, लालटेन, करघा…) in the review sheet.

- **Messages, not code.** A new namespace, `ThemeName`, at the end of both message files. Its keys
  are the English names (`kiln` … `confluence`), not the internal ids, so the review sheet never
  shows Peacock or Lotus (§110). `THEME_NAME_KEY` (`nav-content.ts`) maps a theme to its key, typed
  against `en.json`.
- **Where.** The theme picker's rows (the visible name and the row group's `aria-label`) and the
  Our Themes cards. The client reads it through `useThemeName()` (`labels.ts`), the server through
  `themeNames()` (`src/lib/theme-names.ts`).
- **The English-only build is untouched** by the same means as the header's labels: `ThemeName` is
  `HINDI_ONLY` in the layout's client messages, `useThemeName` returns `THEME_LABELS` with the flag
  off, and the Our Themes page reads `HINDI ? await themeNames() : themeName`, so it takes no extra
  await (the extra-await trap above). `en.json`'s values must say what `THEME_LABELS` says.
- **Not covered.** A hidden theme has no message and keeps its craft name; none is shown. The
  faculty stream under each Our Themes card ("Industrial Design") is still English.
- **The review sheet.** `Claude outputs/hi-strings-review.csv`: its free-form theme-names row is now
  six `ThemeName.*` rows, one per key like the rest of the sheet, each noting Aditya's approval. 152
  rows, 152 keys.

### Verified, the full-load switch and the theme names (14 Dec 2026)

`tsc` and `npm run lint` clean (lint-messages: 152 keys in both files). Every build FIXTURE, in a
scratch copy, never the repo's `.next/`:

- **Flag on**: 190 pages (en 95, hi 95), `/api/revalidate` the one `ƒ` route.
- **Browser** (Playwright against `next start`, 1440, one tab throughout). The settings were made
  through the UI on `/en/about`: Kiln, dark, Highlight links, text 125%. Then, on
  `/about/history`, `/about/our-themes` and `/programmes/bdes`, the switch was taken en→hi→en by
  keyboard (focus, Enter). After every switch: `data-theme="terracotta"`, `data-appearance="dark"`,
  `data-a11y="links"`, `data-text-size="125"`, `<html lang>` the new language, focus on
  `#main-content`, and a marker set on `window` before the switch gone (a full page load). The
  `href` was `/hi/…` and `/en/…` as expected, `hreflang` and the endonym's `lang` the target
  language. The picker's rows and the Our Themes cards read किल्न · लैंटर्न · लूम · सर्किट ·
  थ्रेशोल्ड · कॉन्फ्लुएंस on `/hi` and Kiln … Confluence on `/en`. No console errors.
- **`verify:a11y`, flag on**: 27 passed, 0 failed. One `<h1>` on 191 pages, contentinfo on 188,
  the four clamp runs on 166 each, and the Accessibility panel.
- **Flag off against `main`** (`ff687e5`): 95 pages each, and **580 of 580** prerendered files
  (`.html` and `.rsc`) identical with the build id and chunk names normalised. Nothing else was
  normalised. The switch renders only with Hindi, `ThemeName` stays off the client without it, and
  Our Themes takes no extra await.
- **Not done**: a LIVE build. The original bug was not reproduced on `main` in a build here; the
  cause is from the production report and the code path. The marker check is what shows the switch
  now reloads the document.

### Merged with `main` (14 Dec 2026)

`origin/main` at `09aa02e` (PR #36, §160–§167: Futura PT body text, spacers, the footer and
template changes) merged into the branch with no conflicts. Both sides are kept where they touch:

- **Our Themes** has main's `<Spacer />` under the back link and the branch's theme names from
  `ThemeName`. Main added no other place that renders a theme name.
- **The font-decision lines** (CLAUDE.md, routing.ts, the developer manual and "Decided with
  Aditya" above) named Tonos as the body face. They now say no site face covers Devanagari:
  Futura PT, which sets body text too since §161, has none, and neither has Bodoni PT. Hindi still
  renders in the device's own face.

### Verified, the merge (14 Dec 2026)

`tsc` and `npm run lint` clean (152 keys in both message files, §1–§167). FIXTURE, in scratch
copies:

- **Flag on**: 190 pages (en 95, hi 95). Every `/en` page has its `/hi` twin and none is unpaired
  (94 under each prefix, plus `/en` and `/hi`). Every `[locale]` route is `●` or `○`, and
  `/api/revalidate` is the one `ƒ` route.
- **`verify:a11y`, flag on**: 27 passed, 0 failed. One `<h1>` on 191 pages, contentinfo on 188
  with main's new footer, the four clamp runs on 166 each, and the Accessibility panel.
- **Browser**, the check above on `/about/history` and `/about/our-themes`: Kiln, dark,
  Highlight links and 125% all survive en→hi→en, focus lands on `#main-content`, and each switch
  is a full page load. The theme names are Hindi on `/hi` and English on `/en`. No console errors.
- **Not done**: a LIVE build, and a flag-off comparison against `main` (the branch's own changes
  were 580 of 580 identical before the merge).

## 137. Key info from the CMS `facts`

**Confirmed 11 Dec 2026 (Sharmila):** the key-info rail beside the hero comes from the document's
top-level `facts`: `[{ "label": "Established", "value": "1961" }, …]`, in display order, both plain
editable text, `[]` when none (NID-backend `docs/frontend-api-guide.md` §3, the `facts` row;
`cms-guide.md`, "Page facts"). The front end never read it, so Ahmedabad's "Programmes" row was the
fixture's (a red dot), and the campus rows came from `detail.establishedYear` / `detail.address`
through `DetailRules.keyInfo`. On 11 Dec eleven documents send facts: the three campuses, B.Des,
M.Des, Ph.D, Admission Process, Life at NID, Railway, Handloom and Natural Fiber. Every other
document sends `[]`, the 18 labs, History and RTI included.

### What the front end does

- **`types.ts`**: `PublicContentResponse.facts?: Fact[]`. `isPublicContentResponse` accepts it
  missing; present, it must be an array of `{ label: string, value: string }`, checked as `contacts`
  is: a malformed list breaks the contract, which fails a LIVE build like any `is…Response` guard.
- **`page-adapter.ts`**: for every document the adapter merges (`PAGE_CONFIG` and the labs), key
  info's **fact rows** (every row that is not a `mailto:`/`tel:` contact) are the document's
  `facts`, whole and in CMS order. No fixture fact row survives beside or instead of them, and `[]`
  means none (§127). Labels and values render as sent, the CMS's placeholders included ("Content
  need to be provided or added by NID", §130). The contact rows follow the facts and work as before:
  `contactsTo: "keyInfo"` replaces the fixture's contact rows with the CMS's `contacts` (Bengaluru,
  History, FDP); `namedContacts` puts its named rows after the facts (RTI's officers, the labs' name
  row); on any other page the fixture's contact rows stay for `cms-only.ts` to remove, as before.
  The one ordering change: `contactsTo: "keyInfo"` put the CMS's contacts where the fixture's first
  contact row was; now they follow the facts.
- **Deleted:** `DetailRules.keyInfo`, its `DetailField` type, the three campuses' `detail.keyInfo`
  entries, the "Programmes" `TODO(review)`, and `cms-only.ts`'s rule that removed a static row a
  detail field mapped (and so its `config` parameter). `detail.lists` is unchanged, and every
  detail field the page no longer uses is logged as `detail unused: …`.
- **B.Des's `KEY_INFO`** (Duration, Campus from `programme-bdes.ts`) is FIXTURE-only. It was used
  whenever the page had no key info of its own, which in LIVE was always.
- **Unchanged:** the discipline pages (`getDiscipline.ts`; the guide says their facts come from
  `detail`, not `facts`), the articles, and the labs' static Faculty row (`withLabParts`, still B on
  §127's waiting list: it is not in the lab documents).

### The log

The page's `[cms]` line names the unit, `keyInfo←facts(n)`, or `keyInfo(api has no facts)` under
`static=` when a document omits the field (none did on 11 Dec). Each page whose fixture draws fact
rows the page no longer shows prints them, every build:
`[cms] <path>: key info: fixture fact rows not shown (§137) — "Label" value · …`. Not on RTI or
the labs, whose fixture rows name people the CMS's named contacts already replaced. On 11 Dec:

| Page | CMS `facts` | Fixture rows not shown |
|---|---|---|
| /about/campuses/ahmedabad | Established 1961 · Programmes "8 B.Des, 7 M.Des, Ph.D" | Established, Programmes (same words) |
| /about/campuses/gandhinagar | Programmes · Address "GH-0, Extension Road, Near Infocity" | Programmes · Address ("Nr. Infocity") |
| /about/campuses/bengaluru | Inaugurated "March 2006 · 2-acre site" · Programmes | Inaugurated, Programmes (same words) |
| /programmes/bdes | Duration (placeholder) · Campus Ahmedabad | `KEY_INFO`: Duration "4 years" · Campus |
| /programmes/mdes | Duration (placeholder) · Campus "Ahmedabad · Gandhinagar · Bengaluru" | none (the page had no key info) |
| /programmes/phd | Duration "5 years" · Campus · Mode | none (the page had no key info) |
| /study/admission | Applications open (placeholder) · Apply at | Apply at (same) |
| /study/life-at-nid | Campuses · Hostel capacity "Approximately 450 (Paldi) · 200 (Gandhinagar)" | Campuses · Hostel capacity ("~450 Paldi • ~200 Gandhinagar") |
| /research/railway | Established 2015 | Campus Ahmedabad · Established "MoU with Ministry of Railways, 10 April 2015" |
| /research/natural-fiber | Priority Fibres | Campus Gandhinagar · Priority fibres |
| /research/handloom | Funding support | none |
| /about/history | `[]` | The India Report (PDF) |
| /study/notifications | `[]` | Type |
| /study/pm-vidyalaxmi | `[]` | Type · Introduced |
| /study/young-designers | `[]` | 45th Convocation · Microsite |

### Static markers

A row built from `facts` is a new object, so `keptByReference` never marks it, and every fixture
fact row on these pages is gone: no key-info dot remains on any CMS-owned page except the labs'
Faculty row. §127's waiting list drops the campuses' Programmes, B.Des `KEY_INFO`, Natural Fiber and
Railway, the five Study children and History's India Report row. **STATIC 87 content boxes on 38
pages → 75 on 26** (LIVE, 11 Dec): one key-info box each on the three campuses, B.Des, Natural
Fiber, Railway, the five Study children and History.

### Verification (11 Dec 2026)

`npx tsc --noEmit` and `npm run lint` clean. LIVE build on this Mac against the CMS of the hour:
exit 0, 187 pages, every `[locale]` route `●`/`○`, 253 documents fetched, 0 failed; `REMOVED 32 on
16 pages`, `GATE 97`, `NAV 241`, all as on `main` the same hour; `STATIC` as above.
The same build with `NEXT_PUBLIC_STATIC_MARKERS=on`, under `next start` at 1440 (Playwright):
Ahmedabad, Gandhinagar, Bengaluru, B.Des and Admission Process each show their CMS facts in CMS
order, placeholders as sent, Bengaluru's four contacts after them, and no `data-static` on the
key-info list or any row; each contact value appears once on its page outside the footer.

## 138. Home tiles from content-items lists

**The backend's Home recipe** (NID-backend `docs/frontend-api-guide.md` §7, confirmed by Sharmila
on 11 Dec 2026): the home document carries only the hero, the Position Statement, the NID Film and
SEO; every other tile is its own list call, made in parallel. The news tile (§88) and the KMC shelf
(§134) already followed it. Four more tiles had CMS content and still showed static copy (red dots):
Notable Alumni, Pride of NID, the academic calendar and the Director's quote. Editors change which
records show (taxonomy term, Featured, orderIndex), not which tile sits where.

### The four tiles

| Tile | Source | Fills |
|---|---|---|
| `alumni` | `/public/content-items?contentType=person&taxonomyTermSlug=notable-alumni&sort=orderIndex:asc&limit=1` | name = `title`, bio = `heroText`, photo = `thumbnail` |
| `pride` | `/public/content-items?contentType=person&taxonomyTermSlug=pride-of-nid&sort=orderIndex:asc&limit=1` | the same |
| `academic` | `/public/content-items?contentType=event&taxonomyTermSlug=academic-calendar&isFeatured=true&sort=orderIndex:asc&limit=4` (`ACADEMIC_CALENDAR_LIST`) | row label = `title`, date = `heroText` as sent |
| `director` | the `directors-message` document, through `pageDocument()` (published.ts): the /about/directors-message page's own request and cache entry, as the KMC shelf reads /kmc's | quote = `heroText`, avatar = `thumbnail` |

- **Adapters** (`home-adapters.ts`): `portraitFrom`, `academicFrom`, `directorFrom`, pure, one per
  tile, CMS strings through the `bag`/`put` copy keys. They return a `TileFill`: the tile, or
  `omit` with the reason. The tile components did not change. Each replaced tile keeps the static
  tile's id, `href`, overline, CTA and pattern bed (front-end structure).
- **Text as sent:** no quote marks added or stripped, no honorific added, nothing truncated. The
  quote tile draws no glyphs of its own, so the marks are the editor's.
- **The requests** are made in getHome's existing `Promise.all`s, through `cmsFetch` (the lists,
  beside `FEATURED_NEWS`) and `pageDocument` (the director, beside KMC), in every render. `tagsFor`
  tags each list `cms:list:content-items` plus `cms:type:person` or `cms:type:event`, so the
  webhook's `update` for a person or event record refreshes Home; the director's entry carries
  `cms:doc:directors-message`. `lang` is client.ts's, from getHome's `locale`, as for every
  request (§136).
- **Images** go through `toMediaAsset` with no alt fallback (a person's name does not describe the
  photograph, as the hero's still), then `mediaExists`, as the news thumbnails do.

### What a short or missing source does

getHome's existing rules. A list that did not arrive keeps the static tile, and in a LIVE build
`cmsFetch` has already failed it. A list that arrived is the tile, however short. **Not drawn**:
an empty list, a portrait whose record has no title or whose photo `toMediaAsset` refuses or does
not serve, a calendar with no row that has both `title` and `heroText`, a Director document that is
unpublished or has no `heroText`. The `[cms] home:` line says `<tile>(<reason>, not drawn)`. A
refused or missing Director avatar leaves the quote without one (the avatar is optional in the
tile), never the static photo.

**An undrawn tile moves every tile after it up one cell** (HomeGrid places tiles in order, auto
flow), and the last row ends one cell short. The hero, when it has neither still nor film, already
does this. No fixed cell was kept for an empty tile: a blank square in the bento reads as a fault.

### /study's Academic Notifications

The same rows: `withAcademicCalendar` (getPage.ts) makes the same `ACADEMIC_CALENDAR_LIST`
request, so one cmsFetch memo and cache entry feeds both pages, and puts the rows into the
fixture's `section-study-notifications`. The study document sends no such section, so until now a
LIVE build removed it (§130). Its title and "All notifications" link are the board's (structure).
With no usable rows the fixture section is left as it is, and cms-only removes it as before. The
page's `[cms]` line names it `section:notifications←academic-calendar(n)`. `ACADEMIC_CALENDAR` stays
as the FIXTURE build's rows; its TODO(review) now asks only for a page per record.

### Longer than the board's copy (11 Dec)

- Pride's name is "Lakshmi Murthy" (the board's "Ms. Lakshmi Murthy"). Alumni's name and bio, and
  Pride's bio, are the board's words.
- The quote is 104 characters to the board's 102: "‘The World of Indian Design’ is now in a
  leadership position to contribute to the ‘Design of the World’." It fits the square at 1024,
  1280 and 1440 (four lines at 1024 and 1440).
- The calendar's dates are longer: "Monday, 13 July 2026" (board "Mon, July 13 2026"), "09 July & 10
  July 2026" (board "July 9 & 10 2026"), and "Friday, 07 August 2026; Friday, 16 October 2026" (47
  characters, board 36), which wraps to two lines at 1024 and 1440. **The calendar tile grows,
  and row 2 grows with it**, as it already did at 1024 and 1280 on `main`: 330 → 336px at 1440, 295 → 313px at 1280,
  336 → 356px at 1024 (`main` against this change, same hour). Nothing clips. At 390 the tile is still
  square.

### Verification (11 Dec 2026)

`npx tsc --noEmit` and `npm run lint` clean. LIVE build on this Mac: exit 0, 187 pages, every
`[locale]` route `●`/`○`, 256 documents fetched, 0 failed. **STATIC 75 content boxes on 26 pages
→ 71 on 26** (the four tiles); **REMOVED 32 on 16 pages → 31** (/study's Academic Notifications);
`GATE 97` and `NAV 241` unchanged. The `[cms] home:` line: `api=hero(no still (no altText); film
from api),academic(4 rows),news(featured 2 + latest 1),alumni(sujata-keshavan; no dimensions),
pride(lakshmi-murthy; no dimensions),director(no dimensions),kmc(set 100, count 10),seo`, with the
eight out-of-scope tiles and the statement under `static=`. "no dimensions" is `toMediaAsset`'s
note: the media refs send `width`/`height`, it reads `widthPx`/`heightPx`. That changes nothing
here, because TileImage renders in fill mode. The same build with `NEXT_PUBLIC_STATIC_MARKERS=on`
under `next start` (Playwright, 1440, 1024 and 390): the four tiles show the CMS's records, none
carries `data-static`, the grid keeps its columns, and /en/study lists the four CMS rows with no
marker on the section.

## 139. Sub-page rail from the header menu

**Confirmed 11 Dec 2026 (Sharmila):** a main page's left rail is that page's children in the header
menu. Every document already carries the menu as `navigation.header` (`NavItem`: `id, label, slug,
orderIndex, children`). /study's rail was the fixture's five links behind `subPagesKey: "static"`,
which found no list (the study-at-nid document sends none), so it carried a red dot and counted under
NAV. The menu's children under Study at NID are the board's five, in the board's order, and all five
slugs are CMS-owned pages.

### What the front end does

- **`subPagesFrom: "menu"`** (`PageMergeConfig`, read in `page-adapter.ts` beside `subPagesKey`):
  the page's own node is found in `navigation.header` by the page's slug, anywhere in the tree,
  depth-first in menu order. The menu can list a slug twice (Shifting Paradigms is under both Events
  and Industry Connect); the first wins and the `[cms]` line says `menu lists <slug> n times`. The
  rail is that node's children, by `orderIndex`, label = the menu's `label`, href =
  `pathOfCmsSlug(slug)`. A child with no path is dropped, `subPages: dropped slug … (no path)`.
- **CMS-owned (§127)**: the menu's list is the rail, whole. There is no "must reach every fixture
  link" check, which `subPagesKey` keeps, and no fixture fallback. A page missing from the menu, or
  whose children all lack a path, has an empty rail, and the `[cms]` line says
  `subPages: … rail empty`. The unit is `subPages←menu(n)` under `api=`.
- **`siblingBandFrom: "menu"`**: the "More in …" band is the page's parent's children in the menu,
  minus the page, read from the child page's own document, so the parent's rail and the children's
  band are one list and cannot drift. Set on the five Study at NID children (Admission Process,
  Life at NID, Academic Notifications, PM Vidyalaxmi Scheme, Young Designers). The unit is
  `siblingBand←menu(n)`; `siblingBand` leaves `static=`. Each still keeps an unbuilt sibling as an
  unlinked row (`KEEP_UNBUILT_BAND`, §74), now by its config rather than by `STUDY`'s fixture hrefs.
  `studyBand()` stays as the FIXTURE build's band.
- **Since §187** About, Research & Publications, Consulting & Entrepreneurship and People read
  their side menus from the menu too, and their children (and About's) their bands; the pages
  with no document read a menu section's rows through `menuBand`.
- **/study** uses `subPagesFrom: "menu"`; its `subPagesKey` is gone. **Nothing else changed**:
  Programmes' menu children (eight, Integrated Masters and Industry & Online among them) differ from
  its board's rail, and that was waiting on the backend. Sharmila's rule settled it: since §141
  /programmes and its CMS-owned children read the menu too.

### Static markers

The rail and the band are new arrays, so `keptByReference` marks neither: /study shows no dot on
its rail, and the five children none on their band (each keeps its back link's, which names its
destination from the route table). **NAV 241 on 181 pages → 235 on 180** (LIVE, 11 Dec): /study's
rail and the five bands. §127's waiting list is unchanged: it lists content units, and these were
NAV.

### Verification (11 Dec 2026)

`npx tsc --noEmit` and `npm run lint` clean. LIVE build on this Mac against the CMS of the hour:
exit 0; `REMOVED 31 on 16 pages`, `GATE 97` and `STATIC 71 content boxes on 26 pages`, all as on
`main` the same hour; NAV as above. /study's line: `api=title,hero,intro,keyInfo←facts(0),seo,
publishedAt,subPages←menu(5),section:notifications←academic-calendar(4) · static=contacts(api
empty),section:life,section:vidyalaxmi`. The same build with `NEXT_PUBLIC_STATIC_MARKERS=on` under
`next start` (Playwright, 1440 and 390): /en/study's rail lists the five in menu order with no
`data-static` anywhere on the page; /en/study/admission's band lists Life at NID, Academic
Notifications, PM Vidyalaxmi Scheme and Young Designers, each linked, and its one `data-static` is
the back link.

## 140. Media width, height and focal from the API

The backend's media object (NID-backend `src/content/dto/common.dto.ts` `MediaRefDto`;
`docs/frontend-api-guide.md` §3 "IMAGE / VIDEO") sends `width` and `height` in pixels (null for a
video, a PDF or an unmeasured file) and `focal` as `{ x, y }` from 0 to 1 (null means centre). The
front end's `MediaRef` declared `widthPx`, `heightPx` and `focalPoint`, which the API never sends, so
`toMediaAsset` set every image to 0 × 0, noted "no dimensions" wherever a caller logs its notes (the
three Home portraits, §138), and dropped every focal point. The footer's six partner logos were sized
from `LOGO_INTRINSIC`, a hand-written stand-in, logged as `collaborations sized from static`.

### What the front end does

- **`types.ts`**: `MediaRef.width`, `height`, `focal`, each optional and nullable, as before.
  `isMediaRef` is unchanged (it checks only `id`, `url`, `altText`). `credit` is gone: the DTO does
  not send it and nothing rendered it. `MediaAsset.credit` stays in the content model, which is the
  backend contract.
- **`media.ts`**: `toMediaAsset` reads `width`/`height`/`focal`. "no dimensions" is still noted when
  either is null or 0.
- **`getSiteChrome.ts`**: `LOGO_INTRINSIC` is deleted. On 11 Dec the collaboration list sends all six
  logos with dimensions identical to the stand-in's (Skill India 43 × 36, india.gov.in 51 × 32, Make
  in India 600 × 274, Startup India 1080 × 1080, Ministry of Women and Child Development 1200 × 800,
  Khelo India 571 × 350). A logo with no dimensions is now dropped, `collaboration <slug>: no
  dimensions`, rather than drawn at a guessed aspect.
- **`getHome.ts`**: a filled tile with no notes is logged as `director`, not `director()`.

### What reads them

- **`TileImage`** (every CMS image the site draws: heroes, section images, cards, Home tiles) is
  next/image in fill mode. It reads neither width nor height, and sets `focal` as its
  `object-position`. Focal points start applying wherever an editor sets one. On 11 Dec none is set:
  all 772 `object-position` values in the LIVE build's HTML are `50% 50%`.
- **`Footer`**'s partner logos pass `width`/`height` to next/image: the same numbers as before.
- Nothing else reads a CMS asset's `width`, `height` or `focal`.

### Verification (11 Dec 2026)

`npx tsc --noEmit` and `npm run lint` clean. LIVE build on this Mac against the CMS of the hour:
exit 0; `REMOVED 31 on 16 pages`, `GATE 97`, `STATIC 71 content boxes on 26 pages`, `NAV 241`, all as
on `main` the same hour. "no dimensions" in the build log: **3 → 0**; the `[cms] chrome:` line no
longer says `collaborations sized from static`. `main` (a scratch copy) and this change, both LIVE,
under `next start` (Playwright, 1440 and 390): /en/about/campuses/ahmedabad and /en/about/news-events
are pixel-identical; every `<img>` on those and on /en has the same `width`, `height`, style and box,
the footer logos included. /en differs only in the KMC tile's spines, a new random set on every load
(§134).

## 141. More Home tiles and Programmes' rail from the CMS

**The backend's rule** (Sharmila, 11 Dec 2026): Home's tiles are plug and play, so the front end
picks which CMS source feeds each tile, as §138 did for four of them. Four more had a CMS source and
still showed static copy (red dots): Research & Publications, Campuses and the two workshop cards.
A fifth, National Importance, has one that does not fit the tile, and stays static. The same day's
rule for rails (§139) now covers Programmes.

### The tiles

| Tile | Source | Fills |
|---|---|---|
| `research` (overlay media card) | the `research-publications` document, through `pageDocument()`: /research's own request and cache entry | title = `title`, photo = `thumbnail` |
| `campuses` (overlay media card, arch) | the `campuses` document, the same way (/about/campuses') | the same |
| `drawing-dialogues`, `shifting-paradigms` (flip cards) | `/public/content-items?contentType=workshop&isFeatured=true&limit=2` (`WORKSHOP_LIST`) | the first card the list's first record, the second its second, in the API's order: title = `title`, flip body = `heroText`, photo = `thumbnail`, overline = `contentType.displayName`, href (and the flip's CTA) = `itemPath(slug)` |

- **Adapters** (`home-adapters.ts`): `pageCardFrom` and `workshopCardFrom`, pure, as §138's. The
  page cards keep the static tile's href, placement and arch; their titles are the board's words
  ("Research & Publications", "Campuses"). The workshop cards are the first tiles whose href and
  overline are the record's: the card is whichever workshop is featured, so its link and its type
  have to follow it. `WORKSHOP_CARDS` is the flip cards in page order, read from `HOME_TILES`.
- **No date** on the workshop cards: a workshop record sends no `eventDates` (`null`, asked of the
  backend), and the board's date ("Oct 30 & 31 2026") never stands under a CMS title. The dates are
  in the flip body's own words for now.
- **A photo is required** on all four: an overlay card has no designed state without one, and the
  flip card's front is its photo. Refused by `toMediaAsset` (no alt fallback: a page's or event's
  title does not describe the picture), or not served (`mediaExists`), and the tile is not drawn.
  An unpublished page document, an empty list, or a list shorter than the cards, likewise:
  `<tile>(<reason>, not drawn)`, and the tiles after it move up a cell (§138). A workshop record
  with no `heroText` keeps its card and does not turn over, rather than show the static body.
- **Requests**: the two documents in getHome's first `Promise.all` beside KMC's and the Director's,
  the list in the second beside the portraits'. The documents carry `cms:doc:research-publications`
  and `cms:doc:campuses`; the list `cms:list:content-items` and `cms:type:workshop`. Each in
  the page's language: getHome passes its `locale` and client.ts adds `lang` (§136).

### National Importance stays static

Its source would be the `nid-act` document: serif = `title` ("NID Act, Rules, Ordinances And
Statutes", six words to the board's four), sub = `heroText` (129 characters to the board's 59).
`SerifLockup` sets one word per line. Measured with those strings in the tile's own markup
(Playwright against `main`'s LIVE build):

| Width | Board's strings | The CMS's strings |
|---|---|---|
| 390 | fits | six serif lines; the sub's last line touches the disc's edge |
| 1024 | fits, 309 × 309 | **the tile grows to 309 × 324**: the disc turns oval and drags row 2 with it |
| 1280 | fits | the sub's third line runs past the disc's edge at both ends |
| 1440 | fits | the same |

So the tile stays as it is, marked, with no request and no adapter. It needs a title of four or
five short words and a one-line summary, which is the editors' to write, or a designer's call on a
different lockup.

**Since §213** the disc is Home's own "National Importance" section (its words written for the
disc, not the nid-act document's), within limits measured in the tile.

### What each tile says (11 Dec)

| Tile | Title | Fits |
|---|---|---|
| `research` | "Research & Publications" (the board's), photo "research-landing-hero-1.jpg" | yes: two lines at 1024–1440, one at 390; square |
| `campuses` | "Campuses" (the board's), photo "campuses-hero-1.jpg", arch kept | yes |
| `drawing-dialogues` | "Drawing Dialogues: Calibration and Celebration of Drawing in Design" (67 characters; board "Drawing Dialogues", 17), overline "Workshop" (the board's), body the record's 139-character heroText | yes: three lines at 1024, two at 390, 1280 and 1440; the tile stays square, and the flipped face's body is not clipped at any width |
| `shifting-paradigms` | "Shifting Paradigms: Design Education Next" (41; board "Shifting Paradigms", 18), overline "Workshop" (the board's was "Call for Papers"), body the record's 127-character heroText | yes: one line at 390, two elsewhere; the same |

Both workshop thumbnails are wide banners (1112 × 401 and 1111 × 400) with their text baked in,
so the square crop cuts the lettering at the edges ("ctober 30-31, 2026", "…to 31 August 2"). They
show as sent, as other CMS images do (§131); an editor's fix (a square image, or a focal point,
§140).

### Programmes' rail and its children's band

- **/programmes**: `subPagesFrom: "menu"` replaces `subPagesKey: "static"`. The `static` list still
  feeds the Programmes cards (`section-programmes-list`), exactly as before: the rail never consumed
  it, because it turned it down.
- **`siblingBandFrom: "menu"`** on the six CMS-owned children whose band was `programmesBand()`:
  B.Des, M.Des, Ph.D, FDP, International & Collaborative and Curriculum Objectives.
  `programmesBand()` stays as the FIXTURE build's band and the band of the three fixture-only
  children (CTL, Resources, Industry & Online), which have no document to read a menu from.
- **The menu on 11 Dec is not the one this change was written against.** Its Programmes children:
  Curriculum Objectives, Integrated Masters Programmes, M.Des, Ph.D, FDP, Industry & Online
  Programmes, International & Collaborative (orderIndex 1, 2, 3, 5, 6, 7, 8). **B.Des is not in it**
  (orderIndex 4 is missing, in the home document's menu and in every page's). Integrated Masters
  (`integrated-masters-programmes`) and Industry & Online (`industry-and-online-programmes`, no
  longer `yet-to-confirm-…`) have no route here, and drop with `dropped slug … (no path)`.
  (**Since §142** Integrated Masters has one, `/programmes/integrated-masters`, and is in the rail,
  every band and the cards; only Industry & Online still drops.)

| | /programmes rail | "More in Programmes" (e.g. M.Des) |
|---|---|---|
| Before (`main`) | the fixture's six, static, red dot: B.Des, M.Des, Ph.D, FDP, Industry & Online, International (`subPages(api lacks /programmes/industry-online)`) | the fixture's (`programmesBand`), static |
| After | the menu's five, under the menu's labels: Curriculum Objectives, Master of Design (M.Des.), Doctor of Philosophy (PhD) in Design, Faculty Development Programme, International & Collaborative Programmes (`subPages←menu(5)`) | the menu's, minus the page: four on M.Des, Ph.D, FDP, International and Curriculum Objectives (`siblingBand←menu(4)`); **none on B.Des** (`siblingBand: bachelor-of-design has no parent in the menu, band empty`) |

**B.Des's absence is the CMS's to fix** (the header menu has the same gap): adding it to the menu
under Programmes restores it to the rail, to every sibling band, and B.Des's own band. No fixture
link fills in (§127, §139). Integrated Masters and Industry & Online join once they have a route
(Integrated Masters did, §142).

### Verification (11 Dec 2026)

`npx tsc --noEmit` and `npm run lint` clean. LIVE build on this Mac against the CMS of the hour:
exit 0, 189 pages, every `[locale]` route `●`/`○`, 255 documents fetched, 0 failed. **STATIC 71
content boxes on 26 pages → 67 on 26** (the four tiles); **NAV 233 on 178 pages → 226 on 178**
(/programmes' rail and six bands); `REMOVED 31 on 16 pages` and `GATE 97` unchanged (`main` built
in the same worktree the same hour). The `[cms] home:` line: `api=hero(no still (no altText); film
from api),academic(4 rows),news(featured 1 + latest 2),alumni(sujata-keshavan),drawing-dialogues(
drawing-dialogues-calibration-and-celebration-of-drawing-in-design),pride(lakshmi-murthy),campuses,
shifting-paradigms(shifting-paradigms-design-education-next),director,research,kmc(set 100, count
10),seo · static=statement(text is 288 chars, max 60),study(no api section),national-importance(no
api section),faculty(no api section),young-designers(no api section)`. /programmes:
`api=…,subPages←menu(5),section:curriculum,section:list(5) · static=contacts(api empty)`. The same
build with `NEXT_PUBLIC_STATIC_MARKERS=on` under `next start` (Playwright, 390, 1024, 1280 and
1440): the four tiles show the CMS's content with no `data-static`, each stays square with no text
outside it and no clipped box, the grid keeps its columns, and the only tall row is row 2, at
§138's heights (356 / 313 / 336, the calendar). National Importance, Statement, Study, Faculty and
Young Designers carry their markers. /en/programmes' rail lists the five with no marker on the
page but the curriculum column's structure mark, and the Programmes cards are the five they were;
/en/programmes/mdes' band lists four, linked, and its one `data-static` is the back link.

## 142. Integrated Masters page

**NID's decision** (12 Dec 2026): the Integrated Masters programme (IMPD) replaces B.Des. The B.Des
page stays until the current B.Des students graduate. The backend reflects it (NID-backend
`4b9ac42`, 11 Dec): `integrated-masters-programmes` is a published `programme` record, in the header
menu under Programmes where B.Des was (orderIndex 2) and in the Programmes page's `static` list.
B.Des is out of the menu, but its page and disciplines stay, and Integrated Masters' "About" links to
it. The front end builds only routes it knows, so until now the slug dropped everywhere with
`dropped slug … (no path)` (§141).

### What the front end does

- **Route** `/programmes/integrated-masters`, a hand-made page with B.Des's `SecondaryTemplate`
  setup: `backFallback="/programmes"`, `heroPlaceholder={false}`, the Apply section's LINK as the
  filled button. Registered as every Programmes child is: `PAGE_ID`/`PATH` and
  `PATH_BY_CMS_SLUG` (`pages.ts`), `BUILT_ROUTES`, `FIXTURES`, the static markers' file name, and
  a FIXTURE menu row after Curriculum Objectives (`nav-content.ts`, which also gives the back link
  its name). `sitemap.json` is the Figma architecture and is not edited (as CTL and Resources, §103,
  §104).
- **`PAGE_CONFIG`**: `slug: "integrated-masters-programmes"`, `siblingBandFrom: "menu"` (§141),
  `appendText` (§130). "About" block 1 is the standfirst, as on B.Des; the rest of About (its
  one-line text and the LINK block whose `referencedItem` is `bachelor-of-design`, a page link to
  `/programmes/bdes`) opens the page under About's title; the four "Integrated Masters in …"
  sections follow in CMS order, each under its own title. Three end with the CMS's placeholder
  "Content need to be provided or added by NID", shown as sent.
- **Apply**: the fixture's `section-integrated-masters-apply` is an empty slot with B.Des's rule
  (`textTitle: "Apply", linkBlocks: true`). Empty, it renders in neither build. The rail's Apply
  button (`APPLY`, `getPage.ts`) takes `{ linkIn: "Apply" }` with **no** `href`: the CMS's own LINK,
  or no button. `href` became optional for this; B.Des, M.Des and Ph.D keep theirs, unchanged.
- **The fixture** (`programme-integrated-masters.ts`) is the skeleton only: the CMS title, About
  block 1 as the FIXTURE build's standfirst, no hero, no key info, the empty Apply slot. Nothing in
  it is B.Des's, so no B.Des text, image, fact row or discipline card can reach this page in either
  build. The CMS's sections are not copied into it: with no rule of their own they would be removed
  in LIVE and counted under REMOVED, for content the page shows.
- **What the document does not send** (12 Dec): `hero` `[]`, `thumbnail` null, `facts` `[]`,
  `heroText` empty, `detail.faculties` `[]`. The page renders without each: no hero, no key info,
  no "Faculties & Disciplines". `DISCIPLINES` and `KEY_INFO` (`getPage.ts`) are not extended; the
  B.Des/M.Des discipline mechanism is untouched.
- **B.Des** is unchanged: its `<main>` is byte-identical to `main`'s (LIVE), still with no band
  (`bachelor-of-design has no parent in the menu`), and it is added back nowhere.

### Where it appears

All four follow from the route, with no other change:

| Where | After (LIVE, 12 Dec) |
|---|---|
| Header menu, Programmes | Curriculum Objectives, **Integrated Masters Programmes**, Master of Design (M.Des.), Doctor of Philosophy (PhD) in Design, Faculty Development Programme, International & Collaborative Programmes |
| /programmes rail | the same six (`subPages←menu(6)`) |
| /programmes cards | Bachelor of Design (B.Des.), Master of Design (M.Des.), **Integrated Masters Programmes**, Doctor of Philosophy (PhD) in Design, Faculty Development Programme, International & Collaborative Programmes (`section:list(6)`). The new card has no photo and no summary: the record sends no thumbnail (`1 thumbnail rejected (no media)`) and no heroText, an editor's fix |
| "More in Programmes" | five on M.Des, Ph.D, FDP, International, Curriculum Objectives and Integrated Masters (`siblingBand←menu(5)`); none on B.Des |

Only Industry & Online (`industry-and-online-programmes`) still drops, here and in the chrome's
`menu dropped` list (it has its route since §158). One new CMS request: `/public/content/integrated-masters-programmes` (DOCUMENTS
255 → 256).

### Verification (12 Dec 2026)

`npx tsc --noEmit` and `npm run lint` clean. LIVE build on this Mac against the CMS of the hour,
`main` built the same hour: exit 0, 185 → 186 pages, `/en/programmes/integrated-masters` `●`;
**STATIC 67 content boxes on 26 pages**, **REMOVED 31 on 16 pages** and **GATE 97 links** unchanged
(GATE's page count 181 → 182); **NAV 226 on 178 pages → 227 on 179** (the new page's back link; menu
bands are not marked, §139). The page's line: `api=title,intro,keyInfo←facts(0),seo,publishedAt,
siblingBand←menu(5),appended:"About"(after the standfirst) + 1 link block,appended:"Integrated
Masters in Design for Digital Futures (DDF)",appended:"Integrated Masters in Textile, Apparel,
Lifestyle and Accessory Design",appended:"Integrated Masters in Industrial Design",appended:
"Integrated Masters in Spatial Experience Design" · static=hero(api empty),contacts(api empty),
section:masters-apply(no api section titled "Apply"),backNav · siblingBand: dropped slug
industry-and-online-programmes (no path) · unused api sections: none`. `<main>` against `main`'s
build: B.Des byte-identical; M.Des, Ph.D and FDP differ only by the Integrated Masters row in their
band; /programmes by the rail row and the card. The same build with `NEXT_PUBLIC_STATIC_MARKERS=on`
under `next start` (Playwright, 1440 and 390): the page lays out as B.Des does (title in columns
1–2, back link in column 4, standfirst in columns 2–3, section titles in column 1, the B.Des link in
column 4 of About, the standfirst clamped behind "See more" at 390 as B.Des's is), one `<h1>`, one
contentinfo, and its one `data-static` is the back link.

## 143. No Apply button in the header

**Decided 14 Dec 2026.** The header has no Apply button. `NID-CONTEXT.md` §7.3 draws one at the
right of the header (`Button · Small`, before Search and the menu), and the English-only site
rendered it there until now. With Hindi on it was already gone from the header (§136), so this
change matters only with the flag off.

- **What goes.** The header's flag-off Apply link (`Header.tsx`). The right frame now holds the
  language switch (Hindi only), Accessibility, Search and the menu.
- **What stays.** The drawer's Apply, still Hindi-only (§136), and `PILL_LINK`, which it uses and
  the skip link matches. `/study/admission` is unchanged and still reached from the menu: the CMS
  sends it as "Admission Process" (`admission-process`) under Study.
- **The empty slot stays.** The fragment that held Apply and the switch is still the right frame's
  first child, rendering nothing with the flag off. Removing it moves every control after it to a
  new index, so the Accessibility panel's `useId` changes on every page (the trap in §136).

### Verified (14 Dec 2026)

`tsc`, `npm run lint` clean. `next dev`, LIVE content, at 1363, 768 and 390: no Apply anywhere in
the header, the Accessibility panel's id `_R_msl9etb_` as on `main`, and the theme trigger still on
the header's centre line (682, 384 and 195). At 390 the compact mark ends at 154 and the trigger
starts at 166. **Not done**: a production build, and `verify:a11y` (no heading, landmark or clamp
changed).

## 144. The mobile mark: the logomark, in the full mark's colour

**Decided 14 Dec 2026.** Below `tablet` the header draws the NID logomark, the full mark's first
three shapes alone (the Foundations file's "NID Logo" component, Variant=Logomark only), as an
inline SVG. It replaces the "NID" set in Futura that stood in for it while the export had no
mobile mark. Its paths are Figma's own, in its 46.77 × 36.9445 viewBox, drawn at the 32 wide
§7.3 gives (25.28 high).

- **Colour: `icon/primary`, not `accent/strong`.** §7.3 and the Figma component both bind the
  mobile mark to `accent/strong`. The design owner wants the logo one colour at every width, so it
  takes the full mark's `icon/primary`. `Wordmark` defaults both variants to it; `tone` can still
  ask for `accent/strong`, and nothing does.
- **Placement unchanged.** 16 from the left, centred in the 50 high header. At 320 it ends at 48;
  the theme trigger starts at 131.

### Verified (14 Dec 2026)

`tsc`, `npm run lint` clean. `next dev`, LIVE content: at 320 and 390 the logomark, 32 × 25.28,
vertically centred, the link's name unchanged ("National Institute of Design — home"); at 768 the
full mark. In all twenty theme × appearance states (ten themes, light and dark, set on `<html>`)
the compact mark's computed colour equals the full mark's.

## 145. The header's controls: a size up, in the logo's colour, inverted on hover

**Decided 14 Dec 2026.** The header's icon controls (Accessibility, Search, the menu toggle, and
the language switch with Hindi) are 28 × 28 with a 20px icon, up from 24 with 16, and drawn in
`icon/primary`, the logo's colour (§144), instead of `icon/quaternary`. §7.3 draws 24px buttons;
the design owner wanted them a little larger and the same colour as the mark in every theme.

- **A size of their own.** `IconButton` gains `size="header"` (`size-7`, icon `size-5`).
  `"small"` is unchanged at 24/16 because the menu drawer's +/- toggles use it too. The language
  switch takes the same size through `iconButtonClass("header", "primary")`, so it cannot drift
  from the other three.
- **Contrast goes up.** Against `surface/page`, across the twenty theme × appearance states,
  `icon/quaternary` measured 3.37 to 5.5:1 and `icon/primary` measures at least 13.25:1.
- **Hover inverts.** The fill takes `icon/primary` and the icon `surface/page`, in place of the
  shared `accent/quaternary` fill. Under that pale fill an `icon/primary` glyph measured 1.28 to
  1.37:1 in the ten dark states, and the icon vanished. A `surface/page` icon on the pale fill
  would have fixed dark (9.66 to 14.53:1) but dropped light to 1.94 to 2.18:1, so the fill changes
  too: inverted, 13.25 to 19.59:1 in all twenty. Still a colour change at 150ms, no transform.
  It goes with the colour, not the size: every `tone="primary"` icon button inverts, so the menu
  drawer's close button and the flip cards' turn button (`FlipMediaCard`) do too, since both lost
  their icon the same way. The `icon/quaternary` buttons (the menu's +/- toggles, the
  Accessibility panel's close) keep the pale fill: 1.55 to 2.88:1 on hover, faint as they are at
  rest, by design.
- **The theme trigger.** The right frame is 100 wide in English (136 with Hindi's fourth button).
  The trigger stays on the header's centre line wherever that fits in half the row: in English at
  320 and up, with Hindi at 390 and up. At 320 with Hindi it sits 33 left of centre (it was
  already off centre there with the 24px buttons, §136) and still clears the logomark by 50.

### Verified (14 Dec 2026)

`tsc`, `npm run lint` clean. `next dev`, LIVE content, at 1474, 390 and 320: each button 28 × 28,
its icon 20 × 20, centred on the header's middle (30 of 60, 25 of 50); the header heights
unchanged. In all twenty theme × appearance states the three buttons' computed colour equals the
full mark's, and with Search hovered, its fill equals the full mark's colour and its icon
`surface/page`'s. The menu's close and a flip card's button carry the same two hover classes, and
`icon/primary` against `surface/page` at their own position is 13.25 to 19.59:1 in all twenty.
Colours read 250ms after each switch: the buttons' 150ms `transition-colors` also runs on a
theme change, so a read straight after the switch still shows the old colour. The Hindi numbers
are from a 28 × 28 stand-in added to the right frame in the browser, not a Hindi build.

## 146. The flip card turns over

**Decided 14 Dec 2026.** Pressing a flip card's turn button (`FlipMediaCard`) now turns the card
over instead of swapping its faces at once. The design gives the two faces and no motion between
them, and the swap was kept instant so as not to add a transform; the design owner asked for the
flip. A pointer resting on the card still changes colour only; the turn answers a press, so the
no-transform rule for hover states does not apply to it.

- **How it turns.** Two half-turns on the tile itself, with the Web Animations API: edge-on in
  200ms (ease-in), the faces swap while it is edge-on, then back to face the viewer in 200ms
  (ease-out), `perspective(1000px) rotateY`. To the back it spins one way, to the front the other.
  The swap is a `flushSync` inside the first half's `finished`, so the second half always starts
  on the new face.
- **Why not a two-faced 3D card.** Keeping both faces in the DOM, back to back, would need the
  hidden one `inert` and would put two titles, one a heading, in every page's HTML. Turning one
  face edge-on and swapping it there looks the same and leaves the markup, the heading and the
  focus hand-off (§98) as they were.
- **While it turns.** The tile is raised (`z-index: 1`), because the near edge grows past the
  tile's box and a later tile would paint over it. Presses during a turn are ignored. Afterwards
  no transform, animation or inline style is left on the tile.
- **Reduced motion.** Under `prefers-reduced-motion: reduce` it is the instant swap, as before.

### Verified (14 Dec 2026)

`tsc`, `npm run lint` clean. `next dev`, LIVE content, 1474 wide, sampled every frame: to the back
0 → 57° by 143ms, edge-on and swapped at 197ms, square again by 394ms; to the front the same in
the other direction (swap at 209ms). Focus ends on the new face's turn button in the same card
both ways. With `matchMedia` answering reduced motion, the swap is immediate and no animation runs.
Three presses within one turn give one turn. No console errors.

## 147. The calendar and news tiles: equal rows, short dates, CTAs on one line

**Decided 14 Dec 2026**, on the design owner's call. Home's Academic Calendar and News & Events
tiles (`ListTile`) draw every row at one height, and their dates short: "Fri, 7 Aug 2026", not
"Friday, 07 August 2026".

- **Why the CTAs were off.** At 1474 the calendar's rows measured 51 / 63 / 63 / 83 (spacing
  between rows, not around them, and one two-line date), which pushed the tile to 336 in a 330
  column, so Academic Notifications sat 6px below All News beside it.
- **Equal rows.** The list takes the room between the overline and the CTA (`flex-1`) and splits
  it into one share per row (`1fr`), each row's text centred above its rule. The share is counted
  for the rows a tile is drawn with, 4 calendar (the CMS request's `limit=4`) and 3 news
  (`NEWS_ROWS`), so a tile the CMS sends fewer rows keeps its row height and leaves the space
  below. Content is not counted (§126); this only keeps two rows from stretching over four rows'
  room. The column is `grid-cols-1` (`minmax(0, 1fr)`): the implicit `auto` column grows to a
  one-line date's full width.
- **One line each in the calendar.** A row's title and date each fit on one line, cut with an
  ellipsis when too long. The whole text stays in the DOM and in the `title` tooltip, and the
  row links to /study's full list. With the short dates, no current row is cut at any width.
- **Short dates.** `shortDate()` (`format.ts`) cuts English day and month names to three letters,
  in sentence case ("Mon", "Aug", "Oct"), and drops a day's leading zero ("1 Jun", not "01 Jun";
  a time's minutes are left alone). It works on the text: the calendar's date is the CMS's
  `heroText`, a display string never parsed (§138), and the FIXTURE's dates are the board's
  wording. Only the two tiles use it; /study's list and the news archive keep their full dates.
  A Hindi date passes through unchanged.

### Verified (14 Dec 2026)

`tsc`, `npm run lint` clean. `next dev`, LIVE content:

| viewport | tile | calendar rows | news rows | CTAs |
|---|---|---|---|---|
| 1474 | 330 | 63.5 ×4 | 84.7 ×3 | both at the same y |
| 1280 | 290 | 53.9 ×4 | 71.8 ×3 | both at the same y |
| 1024 | 309.3 | 58.3 ×4 | 77.8 ×3 | both at the same y |
| 768 | 350 | 68.5 ×4 | 91.3 ×3 | tiles stacked |
| 668 | 300 | 56.4 ×4 | 75.2 ×3 | tiles stacked |
| 390 | 358 | 70.5 ×4 | 94 ×3 | tiles stacked |
| 320 | 288 | 53.4–53.5 ×4 | 71.3 ×3 | tiles stacked |

Every tile square, nothing cut. Dates read "1 Jun to 5 Jun 2026", "9 Jul & 10 Jul 2026",
"Mon, 13 Jul 2026", "Fri, 7 Aug 2026; Fri, 16 Oct 2026"; news "20 Aug 2026", "1 Jun 2026".
In the page, a 73-character date was cut at the tile's edge with the rows still 63.5, and a
calendar with two rows removed kept 63.5 rows and its CTA in place. No console errors.

## 148. The flip card's title sits in the middle of its half

**Decided 14 Dec 2026**, on the design owner's call. On the front of a flip card (`FlipMediaCard`,
Home's two workshop cards), the title is vertically centred between the overline and the bottom
rule when the card is at rest.

- **Why it was high.** The lower half spread four parts with `justify-between`: the overline, the
  title, the arrow row (closed, 0px) and the 8px rule. That is three equal gaps, one above the
  title and two below it plus the rule: 29.7px above against 67.3px below at 1474.
- **Now.** The title's row takes all the room between the overline and the arrow row (`flex-1`)
  and centres the title in it. At rest the arrow row is closed, so the title is centred over the
  rule. On hover or keyboard focus the row opens to 32px (§48) and the title re-centres above it,
  moving up 16px with the row's own height transition, so reduced motion moves it at once.

### Verified (14 Dec 2026)

`tsc`, `npm run lint` clean. `next dev`, LIVE content, both cards, space above / below the title:
1474 44.5 / 44.5 · 1280 30.6 / 30.6 · 1024 24.7 / 24.7 and 36.7 / 36.7 (two- and one-line titles)
· 768 49.5 / 49.5 · 390 51.5 / 51.5 and 63.5 / 63.5 · 320 30.5 / 30.5. Tiles square at every
width. With the arrow row opened by keyboard focus at 1474: 28.5 / 28.5 above the row. The card
still turns both ways. No console errors.

## 149. The flip card's arrow row is open where nothing hovers

**Decided 14 Dec 2026**, on the design owner's call. A flip card's arrow row (the link to the
workshop's page and the flip control) opens on hover or keyboard focus (§48). On a phone it is now
open at rest, and so on any device without hover.

- **Why.** On a touch screen nothing hovers, so the row stayed closed: neither the link nor the
  flip control could be seen, and the card could not be turned by touch.
- **The rule.** `max-tablet:h-8` (below 668, one column) and `[@media(hover:none)]:h-8` (a phone
  at any width, and a tablet). A laptop with a mouse keeps the closed row and opens it on hover,
  as before. With the row open, the title centres above it (§148).
- **The link was already right.** The arrow opens the workshop's own page: Drawing Dialogues at
  `/about/news-events/drawing-dialogues` (its CMS record's long slug 308s there, `PATH_BY_CMS_SLUG`),
  Shifting Paradigms at `/about/news-events/shifting-paradigms`. Checked by clicking it on the
  hovered card: the page that opens is the workshop's, with its milestones.

### Verified (14 Dec 2026)

`tsc`, `npm run lint` clean. `next dev`, LIVE content, both cards. The row's height at rest: 1474
0 · 1024 0 · 668 32 (the browser pane emulates a touch device below 768, `hover: none`) · 667 32 ·
375 mobile 32, with the arrow and the flip control each a 32px target and the title centred above
(33 / 33 and 44.5 / 44.5 at 375). A tap on the flip control at 375 turned the card and focus
landed on the back's control; turning back worked. Tiles square at every width. No console errors.

## 150. The photo scrim is neutral, with a progressive blur

**Decided 14 Dec 2026**, on the design owner's call. The scrim under text drawn over a photograph
(§62) is now a neutral black gradient over a progressive blur, with white text, in every theme and
appearance. It is `PhotoScrim` in `TileImage.tsx`, used by `MediaCardTile`'s overlay branch (Home:
Campuses, Research & Publications) and `CampusCard` (About's campus cards).

- **Why.** §62's scrim was `surface/inverse`, so it took the theme's tint and, in dark appearance,
  turned light with dark text. Over a photograph that read as a coloured wash. The photo is the
  same in every theme and appearance, so the scrim and its text no longer change with either:
  `--color-photo-scrim` (black) and `--color-text-on-photo` / `--color-icon-on-photo` (white) are
  semantic tokens in `globals.css`, one value each. **This departs from §62.**
- **The shape.** It starts 4rem (64px) above the text block at nothing, reaches 60% black at the
  block's top and 80% at its bottom. Under it, four backdrop blurs (1, 2, 4, 8px), each masked to
  reveal a quarter further down than the one before, so the photo softens toward the text and
  never at an edge.
- **The contrast is computed.** Under white text the worst photo is pure white, and 54% black is the
  floor for 4.5:1 there. The text starts 24px into the block, past the 60% point, so the bound is
  5.7:1 over a white photo. A 404's backer and the "hide images" surface are darker than white, so
  higher. The blur is not counted.
- **Stacking.** The blur layers are stacking contexts and paint over in-flow text that comes before
  them or is not positioned. The block's container is `relative`, the scrim is its first child, and
  the text sits in a `relative` element after it.
- **The arch is a clip-path now.** Under `border-radius` with `overflow: hidden`, Chrome 156 draws
  a masked `backdrop-filter` as if unmasked: on the Home Campuses arch the whole blurred band
  appeared at once, with a hard top edge 64px above the title. A square tile (Research &
  Publications) or a `clip-path` keeps the mask, so the arches are `clip-arch-t|l|r` utilities
  (`clip-path: inset(0 round …)` on `--radius-arch`), replacing `rounded-*-arch` on the two arched
  components. The shape is the same.
- **Not changed.** The overlay title's stretched link (`after:inset-0`) covers the text block only,
  not the whole tile, because the block's container is `relative`. That was so before this change.

### Verified (14 Dec 2026)

`tsc`, `npm run lint` clean, `npm run verify:tokens` (below). `next dev`, LIVE content. In all twenty
theme × appearance states the text is `rgb(255, 255, 255)` and the scrim's stops are transparent,
black 60%, black 80%. The text block's top sits 24px below the 60% point. Least contrast under the
title, taking the photo as pure white: Research & Publications 6.69:1, Campuses 7.11:1. The four blur
layers report 1/2/4/8px. Seen at 800 wide in peacock dark and henna light: both tiles fade in with no
edge, including the arch after the clip-path change.

## 151. The Director's quote types itself out

**Decided 14 Dec 2026**, on the design owner's call. On the home page the Director's quote
(`QuoteTile`) types itself out, once, the first time it scrolls into view: `TypedQuote.tsx`, 32ms a
character (3.4s for its 104), starting when 60% of it is on screen.

- **Nothing moves.** The whole quote is always laid out. The part not yet typed is
  `visibility: hidden`, so the lines wrap where they end up and the tile does not change height.
- **Screen readers get the whole quote throughout.** While it types, the typed and untyped halves
  are `aria-hidden` and a visually hidden copy carries the sentence. Once it has typed it is one
  plain span again.
- **It does not type when it would only hide text.** Under `prefers-reduced-motion`, or when the
  quote is already on screen as the tile mounts (a reload part-way down the page), it shows
  whole. The server HTML is the whole quote, so without JavaScript it shows whole too.
- **The hover colour still applies.** It is on the `blockquote` (§7.1's colour-only hover), and the
  spans inherit it.

### Verified (14 Dec 2026)

`tsc`, `npm run lint` clean. `next dev` at 1474, sampled every 250ms after scrolling to it: 7, 15,
23 … 101, then 104 characters at 3.5s; the blockquote's height 266px in every sample. Below the
fold before scrolling: nothing shown, the sr-only copy holding all 104. With `matchMedia` reporting
reduced motion and the tile remounted: whole before and after scrolling to it. Reloaded with the
quote on screen: whole, no typing. The server HTML carries the whole sentence in one span. No
console errors.

## 152. One arrow row for every linked tile

**Decided 14 Dec 2026**, on the design owner's call: every linked tile's arrow behaves as the
workshop card's does. They were five hand-drawn copies that had drifted apart. Now they are one
component, `TileArrowRow` (`src/components/home/TileArrowRow.tsx`), used by `FlipMediaCard`
(the workshop cards), `PortraitTile` (Pride of NID, Notable Alumni), `MediaCardTile` (Campuses and
Research & Publications over a photo, Young Designers below one), `SpineTile` (Knowledge
Management Centre) and About's `CampusCard`.

- **What drifted.** The workshop's arrow was a real link: a 32px round target with its own
  hover disc (accent/quaternary), open at rest on phones and touch screens (§149). The others drew
  a bare glyph with no hover of its own, and stayed hidden on a touch screen, where nothing hovers.
  The portrait tiles' slot was 44px and faded its glyph in, and opened on hover only, not on
  keyboard focus. The KMC arrow did nothing when clicked: it sat outside the heading's link.
- **The row.** The slot opens from nothing to 32px on hover or keyboard focus (`motion-safe:`, so
  reduced motion opens it at once, §48). It is open at rest below 668 and on any device without
  hover (§149). The arrow is a 32px round link with the workshop's hover disc. A colour change only.
  The workshop card puts its flip control at the row's far end.
- **One link per tile for a keyboard and a screen reader.** Where the title is already the
  tile's link (stretched over the tile, or the KMC heading), the arrow is its redundant twin:
  `aria-hidden` and out of the tab order. It is still a real link, `relative`, so it sits above
  the stretched link's `::after` to get its own hover, and a click on it goes where the title
  goes. On the workshop card the arrow is the front face's only link and keeps its name ("Event
  link").
- **Over a photo** the glyph is white at rest (§150). Hovered, it is the same disc and glyph as
  every other tile's.
- **The focus ring is drawn inside the button.** The slot is exactly 32px and
  `overflow: hidden`, which clipped the workshop arrow's outer ring.
- **On the left arch** (About's campus card, name set right), the arrow sits right, under the name.

### Verified (14 Dec 2026)

`tsc`, `npm run lint` clean. `next dev`, LIVE content, Home, the eight tiles that link (two
workshops, Pride, Alumni, Campuses, Research & Publications, Young Designers, KMC). At 1474: every
slot is 0 at rest and 32 on hover or keyboard focus on the title (the portrait tiles included); the
arrow is 32 × 32 and the topmost element at its centre in every tile; redundant arrows are
`aria-hidden` with `tabIndex` −1, the workshop arrows named and in the tab order. Hovering the Pride
arrow, the workshop arrow and the Research & Publications arrow draws the same disc. At 375
(mobile): all eight slots open at rest, the tiles still square, every arrow inside its tile.
Keyboard: one Tab from the Alumni name lands on the workshop arrow (the Alumni arrow is skipped),
and its ring draws whole, inside the button. About's campus cards, on a FIXTURE production build
(LIVE does not send that section): all three arches render the row closed at rest; on the left
arch the arrow sits 24px from the right edge under the right-set name, and shows there on hover.

## 153. A card's title and its buttons are centred as one group

**Decided 14 Dec 2026**, on the design owner's call. On the cards whose title sits in the space
between an overline and a closing rule (the workshop cards, Pride of NID and Notable Alumni, and the
Young Designers card), the title is centred at rest. On hover the title and the arrow row below it
are centred together, 8px apart. Before, the title centred itself above an arrow row pinned to the
rule (the workshop cards, §148), or rose to 10px under the overline with the arrow left at the
bottom (the portrait tiles, §48), or sat a third of the way down (Young Designers, `justify-between`).

- **The gap is inside the slot.** `TileArrowRow`'s slot opens to 40px: 8px of gap and the 32px
  row. A gap between the title and the slot would be there at rest too and push the centred title
  4px up. With it inside, nothing outside the slot moves when it opens: the group re-centres by
  half the slot, under the slot's own `motion-safe:` height transition. 8px puts about 23px between
  the text's ink and the glyph's, the board's hover variant (§48: bio ink to arrow ink, y263 to
  y286). The photo cards and KMC take the same 40px slot; their titles are not centred, so they
  rise by it.
- **A hover never resizes a tile.** The group's containers are `min-h-0` all the way down. A
  group taller than the room once its row opens spills instead of growing the tile. It spills
  downwards (`my-auto`, whose margins stop at 0, not `justify-center`), into the rule's empty 6px,
  where only the button's padding meets the line, and never up against the overline. The one place
  it happens is Notable Alumni at 1024 with its three-line bio: 5.3px short, the name sits directly
  under the overline and the button's box ends 0.7px above the line. Before this the tile grew
  19px on hover instead (309 to 328.7, measured on `main`), pushing its grid row.
- **The Young Designers rule box is 8px, like every card's.** It was 32px, which spaced the old
  `justify-between` layout. Under a centred group it was empty room that sat the group 30px nearer
  the overline than the line.
- **Reduced motion** opens the row at once and the group re-centres at once.

### Verified (14 Dec 2026)

`tsc`, `npm run lint` clean. `next dev`, LIVE content. Space above / below the group, at rest and
with the row open (keyboard focus, which opens it as hover does), and the title-to-button gap:

| width | workshop | Pride | Alumni | Young Designers |
|---|---|---|---|---|
| 1474 | 44.5/44.5 → 24.5/24.5 | 42.5/42.5 → 22.5/22.5 | 32.5/32.5 → 12.5/12.5 | 33.5/33.5 → 13.5/13.5 |
| 1280 | 30.6/30.6 → 10.6/10.6 | 35.9/35.9 → 15.9/15.9 | 27.1/27.1 → 7.1/7.1 | 20.8/20.8 → 0.8/0.8 |
| 1024 | 24.7/24.7 → 4.7/4.7 | 37.3/37.3 → 17.3/17.3 | 17.3/17.3 → 0/−5.3 | 25.7/25.7 → 5.7/5.7 |

The gap is 8px in every case, every slot 0 at rest and 40 open. At 1024 every linked tile
(the eight above plus Campuses, Research & Publications, Shifting Paradigms, KMC) keeps 309.3px
with its row open. At 375 (mobile, row open at rest) every group is centred (17.3/17.3 to
40.5/40.5) and every tile square. Seen hovered at 1474: the workshop and Pride cards side by side.

## 154. The Director's Note link carries the arrow

**Decided 14 Dec 2026**, on the design owner's call. The quote tile's "Director's Note" link now
ends in `Cta`'s own trailing `arrow-up-right`, as Faculty Stalwarts' "Learn more" does. The board
(`Director's Note`, NID-CONTEXT §7) draws it bare, and `QuoteTile` passed `icon="none"` to match.
The two are the home page's only uppercase tile CTAs, and the bare one read as a caption rather
than a link next to one that had an arrow.

The glyph is the same as Learn more's: 16px, 6px after the label, `icon/quaternary`, centred on
the label (measured: 0px off). The one difference is the hover: Director's Note keeps `Cta`'s
`hoverLabel`, so its label goes to `text/primary` and the arrow to `icon/secondary` together;
Learn more moves only its rule (`hoverLabel={false}`, the roster board). The withheld state (no
`href`, the attribution as a caption) still has no arrow, since there is nowhere to go.

## 155. The Young Designers byline photo has no outline

**Decided 14 Dec 2026**, on the design owner's call. The designer's round photo on the Young
Designers card (`MediaCardTile`'s `bylineAvatar`, 56px) drew a 1px `border/strong` ring, the only
photo on the home page with one; the Director's Note and the portrait tiles have none. The ring
is gone. The box stays 56px (border-box), so the photo now fills all of it rather than 54px inside
the ring. Nothing moves around it. Measured on the dev server: 56x56, border 0, no outline or
shadow, still clipped round.

## 156. No arrow on the portrait tiles or Young Designers

**Decided 14 Dec 2026**, on the design owner's call. Notable Alumni and Pride of NID
(`PortraitTile`) and Young Designers (`MediaCardTile`'s "below" layout, the only media card that
uses it without a flip) no longer show the arrow row: not on hover, not on keyboard focus, not
at rest on a phone. This narrows §152, which put `TileArrowRow` on every linked tile; it stays
on the workshop cards, the photo cards (Campuses, Research & Publications, About's campus cards)
and KMC.

- **Nothing is lost to a keyboard or a screen reader.** On all three the arrow was the redundant
  twin (`aria-hidden`, out of the tab order); the title is the link, stretched over the tile, and
  stays.
- **The hover is colour only**: the overline darkens and the rule lights, and on Young Designers
  the title goes to `text/secondary`. With no row to open, nothing moves, so §153's re-centring
  does not arise on these three. The title (with bio or byline) is centred between the overline
  and the rule at rest and on hover alike, in the same `min-h-0` region with `my-auto`.
- **Phones lose the arrow too.** It was open at rest there (§149), as hover's stand-in; with no
  hover arrow there is nothing for it to stand in for. (Reversed the same day, §157.)

### Verified (14 Dec 2026)

`tsc`, `npm run lint` clean. `next dev`, LIVE content. Space above / below the title, at rest and
with the title link focused (which opens a row where there is one), and arrow links in the tile:

| width | Alumni | Pride | Young Designers |
|---|---|---|---|
| 1319 | 28.4/28.4, unchanged on focus, 0 | 37.5/37.5, unchanged, 0 | 24.5/24.5, unchanged, 0 |
| 375 | 37.3/37.3, 0 | 46.9/46.9, 0 | 38.4/38.4, 0 |

Every tile stays square (300 and 343). The five tiles that keep the arrow still have it: the two
workshop cards, Campuses, Research & Publications and KMC, each slot 40px open on a phone.
Hovered at 1319, Young Designers and Pride show no arrow and no movement.

## 157. The three hover-less tiles keep their arrow on phones

**Decided 14 Dec 2026**, on the design owner's call, reversing §156's last point. Notable Alumni,
Pride of NID and Young Designers show the arrow row again where nothing hovers: on a phone (one
column) and on any device without hover, open at rest, as every linked tile is there (§149). On a
device that hovers it still never appears, on hover or on keyboard focus.

`TileArrowRow` takes `touchOnly`: the slot keeps only its at-rest opening
(`max-tablet:h-10 [@media(hover:none)]:h-10`) and drops the hover and focus-within opening and
the height transition, since it never animates. The three tiles render it as before §156, the
redundant twin of the title link (`aria-hidden`, out of the tab order), inside the centred group,
so on a phone the title and arrow are centred together exactly as §153 measured.

### Verified (14 Dec 2026)

`tsc`, `npm run lint` clean. `next dev`, LIVE content.

- **1319, mouse:** slot 0 at rest, with the title link focused and under a real hover (`:hover`
  true); the title stays centred (Alumni 28.4/28.4, Pride 37.5/37.5, Young Designers 24.5/24.5).
- **375, mobile preset (`hover: none`):** slot 40 at rest, the arrow 8px under the text, the group
  centred (Alumni 17.3/17.3, Pride 26.9/26.9, Young Designers 18.4/18.4), tiles 343x343, and each
  arrow the topmost element at its centre, so a tap lands on it.

## 158. Industry & Online, Outreach, Visitor and Pride of NID from the CMS

**The backend** (NID-backend `4736801` and later) publishes a `static` document for each of four
pages that were fixture-only (§108, §123, §124): every box on them was static and marked, and they
sat on §127's "Waiting for a CMS source" list. Each is now CMS-owned (R1j's "when the document
lands"): its slug in `PATH_BY_CMS_SLUG`, a `PAGE_CONFIG` entry, and in LIVE it shows only what the
document sends (§127). The fixtures stay as the skeleton and the FIXTURE build's content; each
route keeps its `page.tsx` props, except Industry & Online's hero box (below). The four are off
§127's list.

| Route | CMS slug | Config |
|---|---|---|
| `/programmes/industry-online` | `industry-and-online-programmes` | FDP's shape: no heroText, so About block 1 is the standfirst and blocks 2–6 About's body (`afterIntro`); the four contacts the page's; `siblingBandFrom: "menu"` (§141) |
| `/consulting/outreach` | `outreach-programmes` | `intro: "static"` (no heroText, no break to take a standfirst from, as the fixture); "About Outreach Programmes" and "Design Intervention Areas" whole, each in its fixture slot |
| `/people/visitor` | `president-of-india` | heroText the standfirst; the one section, "Smt. Droupadi Murmu", whole in the first slot (History's precedent, §130); the thumbnail the portrait (below) |
| `/people/pride-of-nid` | `pride-of-nid` | heroText the standfirst; About whole; the two STRUCTURED `person` sections (CURATED) as the fixture's two Pride card sections, `nth: 1` and `nth: 2`, `unlinked` |

All four carry `appendText` (§130), so a titled section the CMS adds later shows in CMS order. It
already matters in a Hindi build (§136): the Hindi documents translate the section titles, so the
English `textTitle` rules do not match there, and Outreach's two sections and Visitor's one arrive
through `appendText` under their Hindi titles instead of being dropped.

- **Pride of NID**: each card is the CMS item, in CMS order (Lakshmi Murthy, Pratap Bose; K. B.
  Jinan, David Abraham): name = `title`, the line under it = `heroText`, the photo = `thumbnail`
  through `toMediaAsset` (each has alt text). The section titles are the CMS's ("44th Convocation
  Winners", "45th Convocation Winners"). Matched by order, not title: whichever person sections the
  CMS sends fill the two slots, under their own titles. No per-person bio section is added; the
  fixture's four are not shown in LIVE.
- **Visitor's portrait**: the document's `thumbnail`, never a hero. The secondary template already
  has a slot for it, `portrait` (a 144px circle at the top of the key-info column, the faculty
  pages' and Director's Message's, §83, §60), so `getPage` reads it for the routes in `PORTRAIT`
  (Visitor only) into `PageData.portrait` (beside the model, as `railLinks`), and the route passes
  it. No thumbnail, or one `toMediaAsset` refuses, and there is no portrait (`portrait(<reason>)`
  under `static=`). A FIXTURE build has none. **On 14 Dec the thumbnail is the CMS's placeholder**
  ("Image needed to be added by NID", 1600 × 900), and it shows as sent (§131): the editors'
  to replace with a portrait.
- **Industry & Online** is now in the header menu, the /programmes rail and cards, and every
  Programmes child's band (no longer `dropped slug industry-and-online-programmes`). Its card has
  no photo: the record sends no thumbnail. Outreach and Visitor are now in the CMS menu's Consulting
  and People groups. The Consulting and People rails and the bands of their children are unchanged
  (fixture rails: neither landing document sends a `static` list).

### What LIVE no longer shows (fixture units, for NID to check)

| Page | From the CMS now | Not shown in LIVE (fixture only) |
|---|---|---|
| Industry & Online | title, standfirst (About block 1, the fixture's words), About (blocks 2–6, with the CMS's lead-in "The key objectives include:" and its `<ul>`), the four contacts (cep@, ipp@, two phones, one row each), SEO, band | the hero (the studio photograph); the sections "Key Objectives" and "How I&OP Works" (their words are in About); the fixture's three contact rows (replaced: its phone "+91 79 26629767 / 746" is now two rows) |
| Outreach | title, both sections under the CMS's titles ("About Outreach Programmes", "Design Intervention Areas"), SEO | the fixture's two sections as it wrote them: titled "About", reading "Integrated Design Services (IDS)" where the CMS says "Design Consultancy Services (DCS)" (the content team ruled IDS, 3 Dec 2026), the area names in title case where the CMS sets them in capitals, and without the lead-in "Design Intervention areas are:" |
| Visitor | title ("Visitor/President of India"), standfirst (heroText "Smt. Droupadi Murmu, Hon'ble President of India"), the one section "Smt. Droupadi Murmu" (eleven paragraphs: "Hon'ble President of India", the fixture's standfirst paragraph, then every paragraph of both fixture sections), the portrait, SEO | the key-info pair "Hon'ble President of India" / "Smt. Droupadi Murmu" (a fact row; `facts` is `[]`, §137); the section titles "Life and Public Service" and "Association with NID"; the fixture's standfirst as a standfirst (it is the section's second paragraph now); the two convocation quotations as italic paragraphs (the CMS's are plain) |
| Pride of NID | title ("Pride of NID Ahmedabad Award"), standfirst, About (three paragraphs), the two convocations' cards with the CMS's titles, SEO | the four per-person bio sections ("Lakshmi Murthy", "Pratap Bose", "K. B. Jinan", "David Abraham", each with its role line); the fixture's card section titles "44th Convocation" and "45th Convocation"; the award section's title "Pride of NID Ahmedabad Award" (the CMS's is "About") |

None of the four sends a hero, `facts` or (except Industry & Online) contacts. Nothing is added
back to keep a unit.

### Verification (14 Dec 2026)

`npx tsc --noEmit` and `npm run lint` clean. LIVE builds on this Mac against the CMS of the hour,
`main` (`5a3b1a5`) built in a scratch copy the same hour, Hindi on: both pass, 372 pages, every
`[locale]` route `●`/`○`. DOCUMENTS 512 → 520 (the four documents, in each language).
**STATIC 68 content boxes on 27 pages → 45 on 23** (Pride 9, Industry & Online 6, Visitor 5,
Outreach 3); **REMOVED 39 units on 19 pages → 50 on 23** (the eleven units above); **NAV 227 on
179 pages → 226 on 179** (Industry & Online's band is the menu's, unmarked, §139); **GATE 97 links
across 182 pages**, unchanged. The `[cms]` lines (English):

- `/programmes/industry-online: api=title,intro,keyInfo←facts(0),contacts(4 contacts),seo,
  publishedAt,siblingBand←menu(6),section:about(after the standfirst) · static=hero(api empty),
  section:objectives,section:how,backNav · unused api sections: none`
- `/consulting/outreach: api=title,keyInfo←facts(0),seo,publishedAt,section:about,section:areas ·
  static=hero(api empty),intro(config),contacts(api empty),backNav,siblingBand · section:areas: 5
  authored paragraph breaks kept · unused api sections: none`
- `/people/visitor: api=title,intro(heroText),keyInfo←facts(0),seo,publishedAt,section:life,
  portrait←thumbnail · static=hero(api empty),contacts(api empty),section:nid,backNav,siblingBand ·
  unused api sections: none`
- `/people/pride-of-nid: api=title,intro(heroText),keyInfo←facts(0),seo,publishedAt,section:award,
  section:convocation-44→"44th Convocation Winners"(2),section:convocation-45→"45th Convocation
  Winners"(2) · static=hero(api empty),contacts(api empty),section:lakshmi-murthy,
  section:pratap-bose,section:k-b-jinan,section:david-abraham,backNav,siblingBand · unused api
  sections: none`

/programmes: `subPages←menu(6)` → `(7)` and `section:list(6)` → `(7)`, no `dropped slug`; every
menu-band Programmes child gains Industry & Online (`siblingBand←menu(5)` → `(6)`). The chrome's
`menu dropped` list loses `industry-and-online-programmes`, `outreach-programmes` and
`president-of-india`. `/consulting`, `/people`, their CMS-owned children, Alumni and the campus
pages: lines unchanged.

The same build with `NEXT_PUBLIC_STATIC_MARKERS=on` under `next start` (Playwright, 1440 and 390):
the four pages show the CMS's content, one `<h1>`, one contentinfo, no horizontal overflow; no
`data-static` on any CMS box: each page's only marks are the back link and, on Outreach, Visitor and
Pride, the Consulting/People fixture band (out of scope). Industry & Online's four contacts appear
once each. Industry & Online kept its route's `heroPlaceholder` (on), so with no CMS hero it drew
the flat placeholder box, unmarked: an empty cyan box under the title. Its route now sets
`heroPlaceholder={false}`, as Integrated Masters' does (§142), so the page closes up — the
standfirst follows the title — and the box comes back as the CMS's photograph the day the document
sends a hero. In a FIXTURE build the fixture's studio photograph still shows. Visitor's portrait is the CMS placeholder cropped to the 144px
circle. Pride's four cards carry the CMS photos and headlines under the CMS titles. The header menu
(LIVE, the CMS's): Programmes lists seven, Industry & Online sixth; Consulting & Entrepreneurship
lists Integrated Design Services and Outreach Programmes; People lists Visitor/President of India
first, then Governing Council, NID Senate, Faculty, Staff, Alumni. The /programmes rail lists the
seven with no marker.

## 159. No arrow on a faculty member's card

**Decided 14 Dec 2026**, on the design owner's call. `PersonCard`, the round portrait with a name
(a discipline page's Faculty rail, History's Faculty Stalwarts band, Director's Message), no longer
opens an arrow under the name on hover or keyboard focus. Its hover is colour only: the name goes
from `text/secondary` to `text/primary`, as it already did. This matches the portrait tiles on Home
(§156).

The arrow was the card's own (a 28px slot inside the heading, opening by height), not
`TileArrowRow`, and unlike the tiles it never showed at rest on a phone, so phones lose nothing.
The name stays the card's one link, stretched over it; the email stays its own target above it.

### Verified (14 Dec 2026)

`tsc`, `npm run lint` clean. `next dev`, LIVE, `/programmes/bdes/animation-film-design` at 1319:
the three faculty cards carry no `svg`; under a real hover (`:hover` true) the name goes from
`rgb(166, 234, 242)` to `rgb(250, 255, 255)` and the card stays 251.5px tall, as it does with the
name link focused.

## 160. "See more" fills on hover

**Decided 14 Dec 2026**, on the design owner's call. `ClampedProse`'s "See more" / "See less"
button now answers a hover with a fill as well as colour: a pill of `surface/raised` behind it,
the label from `text/secondary` to `text/primary` (as before), and the plus or minus from
`icon/quaternary` to `icon/secondary`. All three are colour changes at 150ms ease; nothing moves.

The fill is the header pill's (`pill.ts`): `surface/raised` with `rounded-pill`. `surface/hover`
was the other candidate, but it is a step stronger and reads as a pressed control on the page
surface. The pill takes 12px of side padding, and `-ml-3` pulls the button back by the same
amount, so at rest the glyph still sits on the prose's left edge (measured 0px apart).

### Verified (14 Dec 2026)

`next dev`, LIVE, the Independence Day invitation-kit article at 1319, peacock dark: under a real
hover (`:hover` true) the background goes from transparent to `rgb(0, 63, 69)`, the label from
`rgb(166, 234, 242)` to `rgb(250, 255, 255)`, the plus from `rgb(0, 154, 166)` to
`rgb(166, 234, 242)`. The button is 108.9 × 44 with a 24px radius. Over the twenty theme ×
appearance states, `text/primary` on `surface/raised` is at least 11.58:1 and `icon/secondary` on it
at least 8.71:1. The fill against the page is 1.05–1.15:1: it is a hover tint, not a boundary, and
the label carries the control.

## 161. The body face is Futura PT

**Decided 14 Dec 2026**, on the design owner's call. Every `Body/*` style sets in `futura-pt`, the
primary face, instead of Tonos. Sizes, line heights and tracking are untouched; only the family
changes (they rose a step later the same day, §162). It is §11's single-place swap: `BODY_FACE` in `design/generate.py`, then
`npm run generate:tokens`, which rewrites `--nid-font-body` in `themes.css`, `tokens.json` and
both copies of `font-manifest.json`. No component names a family, so nothing else changed.

The four body weights map to real Futura PT cuts the kit already serves: 300 Light, 400 Book,
600 Demi, 700 Heavy. The fallback stack is the primary face's (`Futura`, `Century Gothic`), not
Merriweather Sans, which no longer resembles what it falls back from. The kit is unchanged: one
`<link>`, no second stylesheet.

**Italics are synthesised.** The kit serves no Futura PT italic cut (`document.fonts` lists
`futura-pt` 300–800 roman only; Tonos had an italic for every weight). An `<em>` in body copy, such
as *kala* in Director's Message, is the browser's slanted roman until an italic is added to kit
`svx1oks`. `BODY_FACE["italic"] = False` records this, and the generated `themes.css` comment says
"roman only, italic synthesised". Adding the cuts to the kit needs no code change.

### Verified (14 Dec 2026)

`npm run verify:fonts` PASS 6: each of the four body weights is a real `futura-pt` `@font-face`
cut, loaded explicitly, not a nearest-weight match. `npm run verify:tokens` PASS 667, including
Body/Large/Regular at 300 and Body/Large/Bold at 600 in the DOM. `verify:parity` PASS 2. In
`next dev` at 1319 the invitation-kit article's prose computes to `futura-pt` 300, 20px/30px,
−0.2px tracking, the same box as before; the clamp still stops at nine lines with "See more" under
it.

## 162. Body text a step larger, and the standfirst a step above it

**Decided 14 Dec 2026**, on the design owner's call, after §161. Futura PT has a smaller
x-height than Tonos, so at Tonos's sizes the body copy set small and tight. Two changes, both in
the generator's style table (`design/generate.py`), so `themes.css`, `tokens.json` and the
breakpoint steps all follow from one edit:

| Style | Was (4 / 3 / 2 / 1 col) | Now | Tracking |
|---|---|---|---|
| Body/Large/Regular | 20/30 · 18/27 · 18/27 · 16/24 | 21/32 · 19/29 · 19/29 · 17/26 | −1% → 1% |
| Body/Large/Bold | same | same as Regular | 2% → 3% |
| Body/Base/Regular | 16/28 · 16/28 · 16/26 · 16/26 | 17/30 · 17/30 · 17/28 · 17/28 | 1% → 2% |
| Body/Base/Bold, Italic | 16/26 | 17/28 | 1% → 2% |
| **Body/Lead/Regular** (new) | — | 26/38 · 23/34 · 22/32 · 19/28 | 1% |
| **Body/Lead/Bold** (new) | — | same as Regular | 3% |

Leading stays in the old proportion (about 1.5 for Large, 1.65–1.75 for Base). Captions are
unchanged: they are labels under pictures, and the ask was running copy.

**The standfirst gets its own style.** Every page's standfirst (`Standfirst`, through
`ClampedProse`) drew as Body/Large, the same size as the section text under it, so it did not
read as the page's lead. It now sets in Body/Lead, five pixels above Body/Large on a desktop and
two on a phone; on phones it keeps the 390 board's treatment, the Bold cut in `text/primary`.
Body/Lead is the first body style that is not in the Figma file; it lives in the generator, not
by hand in `globals.css` like the home statement (§17), because its four steps follow the same
breakpoints as the rest of the scale. `design/verify.py` now expects 24 styles and checks that
Lead is larger than Large at every breakpoint. `text-body-lead` and `text-body-lead-bold` are in
`globals.css`'s `@theme`, the lead's tracking is reset with the others for Hindi, and the swatch
lists both.

No component set its own size, so nothing else had to change: `TextSection`, `Prose`, the
section parts and "See more" (Body/Base in Futura PT Medium) all take the new values from their
`text-*` utility.

### Verified (14 Dec 2026)

`python3 design/verify.py` PASS 27, among them "the standfirst is larger than the body copy at
every breakpoint". `npm run verify:tokens` PASS 667: its body-size check now reads Body/Base's size
from `tokens.json` instead of a written 16, and measures 17px at 1440, 1024, 768 and 390.
`next dev`: the invitation-kit article at 1319 sets the standfirst in futura-pt 300 at 26/38,
letter-spacing 0.26px, and the body at 21/32, 0.21px. History at 375: standfirst 600 at 19/28,
body 300 at 17/26, the clamp at 9 lines with "See more". `/en/swatch`: Lead 26/38 (300),
Lead Bold 26/38 (600), Body/Large 21/32, Body/Base 17/30 with 0.34px tracking.

## 163. No separator between sections; a spacer under the title row and above the footer

**Partly superseded by §167, the same day:** sections are a `Spacer` apart again (48px, not 72).
**And by §204 (17 Dec 2026):** the spacer above the footer is four row gaps tall, 144px to the footer on a desktop.

**Decided 14 Dec 2026**, on the design owner's call. The `Separator`, the empty 24px full-width row
the boards draw between sections (§33: "a 24px row with no rule"), is gone from every page. With
the grid's row gap on either side it made sections 72px apart on a desktop; they are now one row
gap apart (24px; 20 at 2 columns, 16 on a phone, where the separator was already hidden). In its
place are two spacers, `Spacer`, an empty full-width row: one under the page's title row and one
above the footer, so each stands two row gaps (48px) from the content beside it.

**The separator was also a row break, and that had to be kept.** A section's cells are items of
the page's one grid. Without a full-width row between sections, a section's title auto-places
into the first free cell of the section above: on the invitation-kit article "Video" landed in
column 4 beside the previous section's body, and "More news" in column 2 beside the YouTube link.
`SectionRenderer` now wraps every section in a `GridItem span={4} subgrid` (the page's columns,
the section's own rows, the row gap restated), and `SiblingBand` does the same. That starts each
on a new row and changes nothing inside it. `SectionRenderer` returns `null` itself for an empty
section or a `files`/`mosaic` one, because an empty wrapper would still take a row and its gap.
`RowGroup` (the archive years, student awards) needs no wrapper: its title is `start={1}`, which
already opens a row. `GroupedCards`' groups (B.Des by faculty) are 24px apart now, not 72.

`Footer` draws the one above it, as a sibling before the `<footer>`, not inside it: the spacer
is layout, not part of the contentinfo landmark. It is on every page that has the footer, Home
included (Home's last tiles were 24px above the footer, now 48px).

Under the title, `Spacer` goes after the utility slot in source order, never between the title
and the back link: from 3 columns the back link is pinned into row 1, but at 2 and 1 it has a row
of its own under the title, and the spacer would push it off its title. It is in all eleven places
a page title is drawn (the three templates and the eight hand-built About and News pages).

The comments and docs that explained code by the separator ("skipped here so the separator goes
with it") were reworded; the filtering itself stays, since templates still read their filtered
section lists. The `TODO(review)` asking whether events should drop separators is moot and gone.

### To bring the separator back

The component was one line, `src/components/spine/Separator.tsx`:

```tsx
export function Separator() {
  return <GridItem as="hr" span={4} className="hidden h-6 border-0 tablet:block" />;
}
```

It was drawn before each `SectionRenderer` (after the first only on News & Events and the
archive), before `SiblingBand`, and once before `<Footer />` in every template and hand-built
page; `git show` the commit that removed it for the exact sites. Put it back before each section
in the templates; the subgrid wrappers can stay, since a section on rows of its own is correct
either way. Drop the title row's `Spacer` if the separator returns between the title row and the
first section, and the footer's if one returns before the footer, or the two stack.

### Verified (14 Dec 2026)

`tsc`, `eslint` clean. `next dev` at 1319, measured in fourteen pages (About, Study, B.Des, Animation
Film Design, History, Charter, Campuses, Director's Message, News & Events, the archive, Student
Awards, Our Themes, Careers, Tenders): every page has the spacer, and the gap from the bottom of
the title row to the first content is 48px; every section `h2` sits in column 1 (the two that do
not are meant: the director's name card in column 2 and the Our Themes cards). At 768 the gap is
40px and at 390 it is 32px (twice each width's row gap), with every section title still in
column 1. The invitation-kit article: standfirst to the first section 24px, "Video" in column 1
with its link in column 2, "More news" in column 1. Above the footer, on Home, History, the
article and Careers: 48px from the last content to the `<footer>`, one `<footer>` per page, outside
`<main>`.

## 164. Two-up link rows sit on the bottom of their row

**Decided 14 Dec 2026**, on the design owner's call. Where links sit two or three across (a
`links` section, the sibling band, Campuses' and People's sub-page links: `LinkStack`'s `TWO_UP`),
a label that wraps made its row taller than its neighbour's, and both sat at the top of the grid
row, so their bottom rules were at different heights: on the invitation-kit article "Admissions
2026-27 for B.Des. & M.Des." took two lines and "All News & Events" one, its rule 24px higher.

Every two-up grid now carries `items-end`, so each row sits on the bottom of its grid row and the
rules line up; the shorter label drops to the last line of the taller one. The class carries the
grid's own breakpoint prefix (`tablet:`, or `tablet:max-laptop:` for the tablet-only grid): below
it the list is a one-column flex stack, where `items-end` would push every row to the right edge.

### Verified (14 Dec 2026)

`next dev`. The invitation-kit article at 1319: both rules end at the same y (1629), the
one-line label 24px lower than the two-line one's top. Measured in every two-up grid on People
(1319, three across; 768), Campuses (768, both grids), History (1319): no grid row whose links
end at different heights. At 390 History's and Campuses' lists are still one-column flex, rows at
the left edge (align-items normal).

## 165. A wrapped row's arrow sits on its last line

**Decided 14 Dec 2026**, on the design owner's call. A full-width `Cta` row (`primary`, `filled`)
used to put its trailing arrow on the label's first line, so that a label that wraps lined up with
the one-line rows beside it. Since §164 those rows sit on the bottom of the grid row, so the
first line no longer meets anything: "Admissions 2026-27 for B.Des. & M.Des." had its arrow a line
above "All News & Events"' arrow. The trailing arrow now takes the label's last line (`self-end`
on its one-line box), where the label ends and where a one-line neighbour's arrow is.

The leading glyph (the back link's arrow, a document link's file glyph) stays on the first line,
where the label starts. A one-line row is unchanged: its first line is its last.

### Verified (14 Dec 2026)

`eslint` clean. `next dev`, the invitation-kit article at 1319: the two-line label runs 747–795
and its arrow box 771–795, the glyph centred at 783, the centre of the last line; the one-line
"All News & Events" beside it has its glyph at 783 as well.

## 166. Body copy and the standfirst are Book, not Light

**Decided 14 Dec 2026**, on the design owner's call. Body/Large/Regular (section text, article
prose) and Body/Lead/Regular (the standfirst, §162) were Light (300), as the Figma file sets
Body/Large; set in Futura PT (§161) Light read thin. Both are now Book (400), the weight
Body/Base/Regular already had, so every regular body style is one weight. The bold styles keep
theirs (Large and Lead Bold 600, Base Bold 700), and the phone standfirst is still Lead Bold.

The weight is set in two places that must agree: the style's `weight` in `design/generate.py`
(which writes `tokens.json` and the `.nid-body-*` classes in `themes.css`) and the `--text-body-lg`
/ `--text-body-lead` `--font-weight` in `globals.css`, which the utilities components actually
use. `verify:tokens` checks Body/Large/Regular computes to 400 in the DOM (it checked 300).
`--nid-weight-body-light` is now used by nothing in `src/` but `themes.css` itself; it stays, as
a primitive of the face.

### Verified (14 Dec 2026)

`npm run generate:tokens`, `verify:parity` PASS 2, `design/verify.py` PASS 27. `next dev`, the
invitation-kit article at 1319: standfirst futura-pt 400 at 26/38, body 400 at 21/32, and the
kit's 400 cut is loaded (`document.fonts`: 300, 400, 500, 600, 700, roman). History at 390: body
400 at 17/26, the clamp still at 9 lines with "See more".

## 167. A spacer between sections too

**Decided 14 Dec 2026**, on the design owner's call, a few hours after §163 took the separator
out. With sections one row gap (24px) apart, one section's last line and the next one's title read
as one block. Sections are a `Spacer` apart now, the same empty, zero-height full-width row that
§163 put under the title row and above the footer: two row gaps, 48px on a desktop, 40 at 768 and
32 on a phone. (The old separator made 72px, and was omitted on phones.)

*(Since §205 (17 Dec 2026), the sibling band's spacer is three row gaps tall: 120px on a desktop.)*

The spacers go where the separators went, minus the one before the footer (`Footer` draws its
own): `SectionRenderer` draws one before each section, `SiblingBand` one before the band, the
archive one between years and `GroupedCards` one between faculty groups. Student Awards' award
groups had no separator and get no spacer. A section `SectionRenderer` drops (empty, `files`,
`mosaic`) drops its spacer with it.

**Two spacers never stack.** Where a page has no intro, the title row's spacer is directly
followed by the first section's: News & Events always, and any CMS page whose document sends no
hero or standfirst (§127). `Spacer` carries `data-spacer` and `[[data-spacer]+&]:hidden`, so a
spacer right after another is `display: none`, out of the grid with no row and no gap. This is
the rule §163's notes said the old separator handled per page ("after the first only" on News &
Events); now it is one rule, and it holds for any content.

### Verified (14 Dec 2026)

`tsc`, `eslint` clean. `next dev` at 1319, measuring the gaps between the main grid's blocks and to
the `<footer>`: the invitation-kit article 48 · 24 · 48 · 48 · 48 and 48 to the footer (the 24 is
inside the intro, photo to standfirst); News & Events seven spacers, the first hidden, every gap
48; About, Study, B.Des, Animation Film Design, History, the archive, Student Awards and Careers:
every gap between blocks 48, the intro's own 24 aside, and 48 to the footer. B.Des's faculty
groups 48 apart, the first still beside the section title. At 768 the gaps are 40 and at 390 they
are 32, the back link's own row under the title (20, 16) aside.

## 168. The faculty view switcher prefetches on intent and shows a pending view; the directory's cards prefetch on intent only

`ViewSwitcher` (§82) keeps its views, URLs and `<details>`; JavaScript adds two things. The
directory's person cards stop prefetching on load, so the switcher's requests are not queued
behind them.

- **Prefetch on intent.** Pointer entering the summary, focus reaching it, or the panel opening
  calls `router.prefetch` for every view but the current one, through next-intl's `useRouter`, so
  the href keeps the locale (`/hi/people/faculty/by/name`). A ref holds the hrefs already asked
  for: once per view per mounted page. `<Link>`'s own viewport prefetch cannot see the views
  while the `<details>` is closed (no box), and only starts once it opens; intent starts them a
  hover or a Tab earlier.
- **Pending feedback.** `useLinkStatus` only answers inside its `<Link>`, so each link carries a
  `PendingReport` that lifts its state to the switcher. While a view is pending the summary names
  it, `aria-busy` is on the `<details>`, and an `aria-hidden` 8px `accent/primary` square beside
  the caret goes from opacity 0 to 1, pulsing (`animate-pulse`, opacity only) under `motion-safe:`
  alone. It is always in the row, so showing it moves nothing. A click on a view closes the panel
  and returns focus to the summary, as Escape does. With the view prefetched it rarely shows.
- **The directory's cards prefetch on intent only.** A grouped rail (only the directory sends
  one, §82) passes `intentPrefetch` to each `PersonCard`, whose name link is then
  `IntentPrefetchLink`: `<Link prefetch={false}>` (no viewport prefetch, and none on hover either)
  plus `router.prefetch` on pointer entering or focus reaching it, once per card. Every other
  `PersonCard` (a discipline's faculty, Senate, History's band, Director's Message) renders the
  plain `<Link>` it always did, viewport prefetch included.

**Why the cards.** `router.prefetch` is a no-op under `next dev`
(`createPrefetchURL` returns null in development), so prefetching can only be seen on `next start`.
`router.prefetch` queues at Default priority, newest first, at most four requests in flight; only
a hover on a `<Link>` itself is Intent priority, which the API cannot ask for. On a fresh page
under Slow 4G the directory's own viewport prefetches (about 24 requests, mostly the cards in the
first screen) took about 14 s to finish, and a view asked for before then waited for a slot.

**What it cannot fix.** Under Slow 4G a prefetch is two round trips (the route tree, then the page
segment) at 562.5 ms each, so it needs over 1.1 s however empty the queue. A view picked 1 s after
load, with the first intent 400 ms before, has nothing ready, with or without the cards (below).

### Verified (14 Dec 2026)

`npx tsc --noEmit`, `npm run lint` clean. FIXTURE build (Hindi on): the route table is identical
to `main`'s built the same hour. LIVE build: passes, 372 pages, the faculty routes `●`, the one
`ƒ` route `/api/revalidate`. Playwright against `next start`, 1440 wide, DevTools' Slow 4G values
(562.5 ms, 180 kB/s down). First, the switcher alone, each run after the page's own prefetches
finished (`main` here is `97b9112`, before §168):

| Pick | `main` | the switcher |
|---|---|---|
| 2 s after opening | views prefetched on open (+82 ms), click to URL 59–64 ms, no request on click | views prefetched on hover (+55 ms), click to URL 64–74 ms, no request on click |
| 300 ms after opening | click to URL 746–749 ms | click to URL 399–404 ms |

Both languages: the Hindi page prefetches `/hi/…` only. Keyboard: Tab onto the summary prefetches
the three views at once, Enter opens, Escape closes with focus on the summary, Enter on a view
closes, focuses the summary and arrives. With `_rsc` held 3 s: the summary names the picked view
and `aria-busy="true"` within 100 ms, the square at opacity 1, `animation-name: pulse`; under
`reduce` opacity 1, `animation-name: none`; both cleared on arrival.

Then the cards, from a fresh load (a new browser each run): hover the summary at load + 600 ms,
open it at + 700, pick a view. "Before" is the switcher alone (`e98b478`), "after" adds the cards;
six picks per run (three views, English and Hindi), two runs each, time from click to the new
view's page:

| Pick at | before | after |
|---|---|---|
| load + 1 s | median 1090 / 1116 ms (734–1167), a request on click 12/12 | median 1247 / 1113 ms (1044–1518), a request on click 12/12 |
| load + 3 s | median 156 / 411 ms (72–724), a request on click 12/12 | median 79 / 67 ms (57–218), a request on click 4/12 |

Before the 1 s click: 3–9 member pages and 1–4 views asked for before, 0 member pages and 2–4
views after. So at 1 s nothing changes (the round trips above); by 3 s the views have the slots
the cards held. Unthrottled, on the directory: 0 member pages prefetched on load (`/en` 9 and
`/hi/…/by/name` 5 before); hovering a card prefetches that member once (tree and segment),
hovering or focusing it again asks for nothing, and the click lands in 49–83 ms. Elsewhere,
scrolled through: the Animation Film Design page's three linked cards and Senate's one prefetch
on viewport, before and after alike. FIXTURE route table identical before and after; LIVE passes
again, 372 pages, the faculty routes `●`.

## 169. The overline's rule is as tall as its capitals

**Decided 14 Dec 2026**, on the design owner's call. The gradient rule beside a tile's overline
(ACADEMIC CALENDAR, NEWS & EVENTS, WORKSHOP, a person card's designation) filled the label's whole
line box: 11.5px at the home tiles' scale, about 2px above the capitals and 2px below the
baseline, so it read as a block taller than the word beside it. It is now exactly the capitals'
height and sits on their baseline: 7.7px on the home tiles, 8px on a 12px person-card label.

`Overline`'s row is `items-baseline`, not `items-stretch`, and the rule is `height: 1cap`. An
empty block has no text, so its baseline is synthesized from its bottom edge; baseline alignment
puts that edge on the label's baseline, and `1cap` lifts its top to the cap line. The font
classes moved from the label to the row, so the rule inherits the overline's face and size and
`1cap` is Futura PT Heavy's cap height there, not the page's. The row's height is unchanged (the
label's line box is still the tallest thing in it), so no tile moves. `GradientRule` is no
longer exported: outside `Overline` it has no font to take `1cap` from.

A browser without the `cap` unit (Safari before 17.2) gets `0.67em`, Futura PT's cap height
(7.6875 / 11.5364), through `supports-[height:1cap]:`; without a height the empty rule would
collapse to nothing.

`shortRule` is gone. It took 2px off the top of the rule on the photo and portrait tiles, which
brought its top near the cap line but left it 2px below the baseline; every rule now matches the
capitals, so it has nothing left to do.

A label that wraps (`wrap`, the people rails) aligns the rule with its first line. Its rule was
already zero wide there, the label taking the whole column, and still is.

### Verified (14 Dec 2026)

`next dev` at 800, measuring each rule against its label's baseline (a zero-size inline-block
probe) and the cap height of "H" from `measureText`: the home page's seven rules are 7.69 tall,
their tops on the cap line and their bottoms on the baseline to 0.01px, every row still 11.54.
`1cap` computes to 7.6875 there, the same as the H's ink. The Senate page's thirteen rules, three
of them beside two-line labels: 8 tall, on the cap line and baseline of the first line.

## 170. The calendar and news tiles' overlines darken on hover too

**Decided 14 Dec 2026**, on the design owner's call. A photo or portrait tile's overline (WORKSHOP,
PRIDE OF NID) turns from `text/quaternary` to `text/primary` while its tile is hovered; the
Academic Calendar and News & Events overlines stayed quaternary, though their rules lit up with
the rest. `ListTile` now passes `hoverDark` to its `Overline` as well, so every home tile whose
rule lights on hover darkens its label with it: the same `group-hover/tile:` the rule answers
to (§32), 150ms ease.

The photo tiles darken theirs only when the tile is a link (`hoverDark={Boolean(tile.href)}`).
The list tiles are not links themselves but hold one per row and a CTA, so theirs always does.

### Verified (14 Dec 2026)

`next dev` at 1389, hovering each tile and reading the computed colours: inside Academic Calendar
its label is `text/primary` and its rule at opacity 1, while News & Events, Notable Alumni and
Workshop stay quaternary at 0.45; inside News & Events the reverse. Hovering a Workshop tile
darkens only that Workshop label, as before.

## 171. Two title treatments on the home page

**Decided 14 Dec 2026**, on the design owner's call. The home page's tile titles are of two
kinds, and each kind is now one treatment.

**Section titles**: Study at NID, Campuses, Research & Publications, Knowledge Management Centre,
Faculty Stalwarts. All were already `text-h3` (Futura PT Heavy, 700), but Study at NID alone was
`text/tertiary`, the teal. It is `text/primary` now, as KMC and Faculty Stalwarts are. Campuses and
Research & Publications stay `text/on-photo`: they sit on a photograph, and that is the same
treatment carried onto it, not a third one.

**Item titles**: the event on a Workshop card, the project on Young Designers, the person on Pride
of NID and Notable Alumni. All were already `text-h5 text/primary` at rest, measured the same at
1200 and 1389. They differed on hover: the workshop and Young Designers titles go to
`text/secondary` while their tile is hovered (§156), the two portrait tiles' names did not change.
`PortraitTile`'s name takes the same `group-hover/tile:text-text-secondary`, 150ms ease, and like
the others only when the tile is a link.

### Verified (14 Dec 2026)

`next dev` at 1370: the five section titles 25.6px 700, Study at NID, Faculty Stalwarts and KMC
`text/primary`, the two photo titles white; the five item titles 18.9px 700 `text/primary`, each
carrying the hover. Hovering Pride of NID, a Workshop card and Notable Alumni in turn: only the
hovered tile's title goes to `text/secondary`, the other two stay `text/primary`.

## 172. A sheen crosses the Institute of National Importance disc

**Decided 14 Dec 2026**, on the design owner's call: a very subtle, soft shine runs once over the
feature disc on the home page, to draw the eye to it. `Sheen` (`src/components/home/Sheen.tsx`)
is an empty, `aria-hidden` span inside the disc; `.nid-sheen` in globals.css draws it.

- **When.** The first time 60% of the disc is on screen: as the page is scrolled to it, or at
  load where it is already there (a desktop's first screen often shows it). An
  `IntersectionObserver` sets `data-run` and disconnects, so it runs once a page view, not each
  time the disc comes back. Unlike `TypedQuote` (§151) it does not skip a disc already in view,
  since it hides nothing anyone may be reading.
- **What.** One diagonal band (110°, soft from 30% to 70% of the disc's width, at most 70%
  strong) moves from off the left edge to off the right by `transform`, 2s, an ease-in-out
  `cubic-bezier(0.45, 0, 0.25, 1)`, after 0.3s. It is parked off the disc before and after,
  clipped to the circle by `overflow: hidden` and the inherited radius.
- **Under the text.** The disc is `relative isolate` and the band `z-index: -1`, so it lights the
  disc's surface and never the heading, subhead or CTA.
- **Surface/page, screen-blended, not white.** A white band looked right in light mode and was a
  bright stripe in dark: the light subhead over it was unreadable as it passed. Screen lightens
  by as much as the colour it screens with is light, and surface/page is near-white in light mode
  and the theme's darkest step in dark: a clear shine in one, a faint lift tinted with the theme
  in the other, from one rule and no token of its own.
- **Reduced motion.** It never runs: `Sheen` does not set `data-run`, and the animation rule is
  inside `@media (prefers-reduced-motion: no-preference)` as well. This is not a hover state, so
  the no-transform rule for hover (CLAUDE.md) does not apply.

*(Since §203 (15 Dec 2026), on a phone that reports its tilt, the band follows the tilt once
this crossing has finished.)*

### Verified (14 Dec 2026)

`next dev`, a 1200×500 viewport so the disc starts below the fold: at load no `data-run`, no
animation, the band at `translateX(-368px)`. Scrolled to the disc: `data-run` set, one
`nid-sheen` animation (2000ms, 300ms delay) running; 2.2s later `finished`, the band at
`+368px`. The stylesheet has the animation only under `prefers-reduced-motion: no-preference`.
Looked at, paused halfway at 800 wide: a soft lighter band across the disc, the text unchanged.
A prototype at the same strength in dark mode showed a faint teal lift with the subhead legible;
the white version it replaced did not.

## 173. A tile is the 4-column composition at every layout

**Decided 14 Dec 2026**, on the design owner's call: at 2 columns the squares grow and some of
their text did not, and the 4-column layout's text sizing is "just perfect". So every tile, its
calls to action included, now keeps the 4-column proportions at 1, 2 and 3 columns too.

**Why it drifted.** §24's scale divided the rendered column by *this breakpoint's* board, and
the type stepped down per breakpoint, so each layout drew its own board exactly. But the boards
set type smaller for the square as columns drop: as a share of the column, h3 was 8.18% at
4 columns, 6.86% at 2 and 6.15% at 1 (−16%, −25%); h5 6.06 / 6.47 / 5.43 / 5.03; display-quote
7.58 / 7.76 / 6.29 / 5.59; the overline 3.64 / 3.88 / 3.43 / 3.35. Labels and buttons, which
never step, moved by the column alone. Nothing was off-board, and the 768 squares read empty.

**What changed.**
- `design/generate.py` writes a `[data-nid-tile]` block into `themes.css`: the 4-column step of
  every style that steps (sizes and line heights), and `--nid-tile-column-ref: 330px`, the
  4-column board's column. Declared on the tile, it wins over the breakpoint values inherited
  from `:root`. Running text outside tiles keeps its per-breakpoint steps.
- `--nid-tile-scale` (globals.css) is the rendered column ÷ 330 at every layout: 1 at 1440, as
  before, so the 4-column board renders unchanged; 0.9374 at 1024, 1.0606 at 768, 1.0849 at
  390. It runs from 0.873 (320) to 1.924 (667, the top of the 1-column range); the clamp moved
  from [0.85, 1.4] to [0.85, 2] so it stays inert. `--nid-grid-track-ref`, the per-board divisor,
  is gone with nothing left reading it.
- **Spacing scales with it.** `[data-nid-tile]` re-declares Tailwind's `--spacing` as
  `4px × scale`, so every `p-*`, `gap-*`, `size-*`, `h-*` and `min-h-*` inside a tile grows with
  the square: the CTA's arrow and padding, `TileArrowRow`'s 32px button and 40px slot, avatars,
  insets. A custom property resolves where it is declared, so descendants inherit the tile's
  value, and outside a tile nothing changes. Border widths and arbitrary `px` values don't
  follow; the flip card's 66px thumbnail now uses `calc(66px * var(--nid-tile-scale))` as §27's
  do. `sizes` hints on scaled thumbnails are 2× their base so a 1.92× image is still sharp.
- **The position statement** is 55 at every layout (`globals.css`), replacing 55 / 50 / 40 / 32.
  At 1 column it is now six lines filling a square, as at 4; at 2 columns, where its tile spans
  the row, three lines at 58px. NID-CONTEXT §10.1 draws it at Heading/1 there (40 / 32): this is
  the deliberate deviation.
- **A subgrid inside a tile names the gutter.** The feature news card is a subgrid at laptop+
  with `gap-6`, which equalled the page gutter only while `--spacing` was fixed; a subgrid's own
  gap shifts its tracks off the page's when the two differ. It is now `laptop:gap-gutter`.

### Verified (14 Dec 2026)

`next dev`, home page, every text node in every tile as a share of its column, at 1440 / 1024 /
768 / 390: identical at all four — statement 16.67%, display-serif 8.48, h3 8.18,
display-quote 7.58, h5 6.06, h6 4.85, label and button 4.24, overline and micro 3.64; CTA arrows
4.85% and 7.27%, tile insets 1.21 / 2.42 / 4.85 / 7.27%. Before, 768 and 390 were the figures
above. No text box past its tile at 320, 390, 667, 768, 1023, 1024 or 1440 (the statement's
hidden spans aside, as before). News & Events, About and Alumni cards: none past their tile at
390, 768 and 1024 other than titles clipped by their own one-line clamp. The feature news card's
two cells start on the page's column lines at 1024, 1279, 1280 and 1440.

## 174. The menu drawer is scaled as a tile is

**Decided 14 Dec 2026**, on the design owner's call, right after §173: the site menu needed the
same treatment as the tiles. It kept the 400 × 900 board's pixel size at every layout (§34), with
per-breakpoint type, so next to the scaled tiles it went small: titles 19px at 2 columns where a
tile's name is 21–29, and the drawer 96% of a page column at 899 where it is 121% at 1440.

**What changed.**
- The drawer (`MainMenu`, `data-nid-menu`) takes the same `--nid-tile-scale`, 4-column type (the
  generated block in `themes.css` now targets `[data-nid-tile], [data-nid-menu]`) and scaled
  `--spacing` as a tile, and its width is `calc(400px * var(--nid-tile-scale))`. Titles, links,
  padding, the close and plus/minus buttons, row heights and gaps all scale with it.
- **Measured off the viewport, not the grid.** The drawer is a fixed sibling of the header, outside
  `[data-nid-grid]`, so it cannot read the grid's `100cqi`. Its fixed root is `@container`, whose
  inline size is the viewport less any scrollbar, and globals.css derives the column from it as
  the grid does: the shell capped at `--nid-grid-shell-width`, less two page margins and the
  gutters.
- **Never wider than the screen.** At 1 column the drawer is full-bleed, and the column ratio
  outgrew it: 1.92 at 667 asked for a 770 drawer on a 667 screen, and "Consulting &
  Entrepreneurship" wrapped. The scale is `min(column ratio, screen ÷ 400)`, so there the drawer
  is scaled to the screen instead: 0.975 at 390, 1.6675 at 667, 0.8 at 320 (the floor is 0.75).
  At 2–4 columns the column ratio is always the smaller and the drawer matches the tiles exactly.
- **The brand strip stays 48px.** It is the same fixed band as under the header and over the
  footer, and its pattern is defined by id once, in the drawer, for every strip on the page
  (§120), so its geometry cannot change in one place. `BrandStrip`'s svg is `h-[48px]` rather than
  `h-12` for that reason.

### Verified (14 Dec 2026)

`next dev`, drawer open, About NID expanded. As a share of the drawer's own width, at 320, 390,
430, 667, 668, 768, 1023, 1024, 1279, 1280, 1440 and 1600: titles 5%, links 3.5%, padding 6%, the
close button 8% — the 1440 drawer's 20 / 14 / 24 / 32 over 400, at every width. The drawer's scale
equals the home tiles' at every 2–4 column width (0.909 at 668 to 1.447 at 1023; 1 at 1440 and
1600), and is screen ÷ 400 at 1 column. No title wraps and nothing crosses the drawer's edge at
any of them. Before, as a share of a page column: drawer 121 / 129 / 114 / 109% and titles 6.06 /
6.47 / 5.43 / 5.03% at 1440 / 1024 / 768 / 390.

## 175. A page hero names column 2; it no longer waits for a rail to push it there

**Found 14 Dec 2026** by the design owner on Charter: the hero filled columns 1–3 at 1440, where
NID-CONTEXT §5.3 puts every page hero at columns 2–4 at 4 columns and 2–3 at 3.

**Why.** `PageHero` was a `GridItem span="hero"` with no start: three columns wide, placed by
flow. It landed on columns 2–4 only when a column-1 rail (contacts, key info, sub-page links,
`start={1}`) came first in the row and took column 1. Every page that has no such rail, because
its document sends none, flowed the hero into column 1. `PrimaryTemplate` had the same gap:
it named column 2 only in the below-intro layout (§81), so a primary page with no sub-pages did
the same.

**The fix.** Both now pass `start="2-hero"` (§81's start, which survives the span's
`desktop:col-span-3` shorthand), so the hero names column 2 at 3 columns and up whether or not a
rail is there. Below 3 columns the start does nothing and the hero stays full width. A rail,
where there is one, still sits beside it: it comes first in the source and takes column 1.

**Affected, all at columns 1–3 before:** Charter, History, IDS, KMC, Governing Council, Senate,
Staff, Alumni, Curriculum & Objectives, International, Annual Reports, NID Act, Notifications,
PM Vidyalaxmi, Young Designers, and ICIC (a research centre whose document sends no rail; others
do). On none of them did anything sit in column 4 beside the hero, so the move pushes nothing
into a new row.

### Verified (14 Dec 2026)

`next dev`, every built route with a hero (37, with one or two of each dynamic route) loaded at
1440: all at columns 2–4 (x 378, 1038 wide). At 1024, the sixteen above plus About, People,
Study, a campus page and a news story: all at columns 2–3 (x 357, 643 wide). At 768 and 390,
Charter, About and Senate: full width as before. About, Study, Ahmedabad, a news story and a
discipline page keep their rail in column 1 beside the hero.

## 176. History's convocation photographs are a year slideshow

**Asked 14 Dec 2026** by the design owner. The 48 convocation records (§130) were Thumb cards
three across: sixteen rows of 157px photographs. They are now one slideshow, `SlideshowSection`
around `YearSlideshow`, which History asks for with `slideshow` on its convocation section (the
model has no field for it, as it has none for `thumbs`). The FIXTURE build is unchanged: there
the section is the board's prose.

**Placement.** The title in column 1; the slideshow in the hero's columns, `span="hero"
start="2-hero"` (§175): 2–4 at 4 columns, 2–3 at 3, both at 2, the one at 1.

**Order.** Oldest first, whatever order the CMS sends. A list record has no year field (its full
record has `detail.convocationDate`, but the list does not carry it), so the year is read from the
title, "Convocation 1978". Only when every record has a year, and no two share one, are they put
in year order and labelled by year; otherwise they keep the CMS's order and the picker lists
titles.

**The year picker.** The year above the photograph is a disclosure, built as the theme switcher's
is: Escape or a click outside closes it, Escape and a pick return focus to the year. Opening it
puts focus on the current year, since the panel comes after Prev and Next in the source. The
panel lies over the stage, exactly its size, in surface/page at 90%, so the photograph shows
through faintly (the design owner's call); the year rows share the stage's height. Its years are
in decade rows, ten across (five on a phone, half-decades), the first placed by its last digit,
so 1978 sits in the 1970s row's ninth cell and a year is found by its decade and its digit. A
year with no record keeps its cell, empty, or every year after it would shift a column. On a
phone the stage is 144–179px tall and eleven rows of 40px do not fit, so there the panel keeps
the stage's width and top and runs down over the page below (`min-h-full`, not `h-full`); the
next section shows through it at 10%. The library Slideshow's dot indicators (NID-CONTEXT §7)
are not drawn: 48 dots say nothing the picker does not.

**Prev and Next** are in the year's row, at its right end, not on the stage's edges where the
library draws them: the design owner moved them. Off the photograph they are the site's
icon/primary icon buttons, inverting on hover (§145). The run does not wrap: at 1978 Prev, and at
2025 Next, is `aria-disabled` (not `disabled`, which would drop the focus of someone stepping
through) and its glyph turns icon/quaternary. Left and Right arrow keys step too while either
has focus. A step closes the picker. A step is instant, with no slide or fade, and the photographs either side of the
current one are already loaded (rendered hidden, `loading="eager"`), so it is instant in fact.
A polite live region says "Convocation 1979, 2 of 48".

**The stage** has one shape whatever the photograph, so the page below never moves: the hero's
2:1, and 2.2:1 from 1280. The photographs run 1.5:1 (2022) to 4.4:1 (2019), median 2.43; at
2.2:1 they fill 81% of the stage on average, contained, against 83% at the best single ratio
(2.4) and 69% at the library stage's 1038×597. Contained, never cropped: a group photograph cut
to the stage loses the people at its ends. No fill behind it (the design owner's call): the
photograph hangs from the stage's top left, so its left edge stays on the column line under the
year, and what it does not fill is page.

**Batch number.** After the year, after a "•": "1978 • Batch 45" (the design owner's). It is the
CMS's `detail.convocationNumber`, on a convocation's own record; History's list does not carry
it, so `getConvocationNumbers` (src/lib/content/getConvocations.ts) fetches the 48 records —
cmsFetch's, once per build and once per refresh — and History passes the numbers to the
slideshow by slug. A record without one shows its year alone, and is never given one: the year
cannot give it (the 45th Convocation was in January 2026, so counting the 48 from 1978 makes 2025
the 48th). Today every record's number is null (checked 14 Dec 2026), so none shows; the dev
log says `[cms] convocation numbers: 0 of 48 records`. A whole number, or a string of digits, is
read, since the field's type has not been seen. The year's button says "1978, Batch 45, choose a
year", the bullet left unspoken; the live region adds the batch the same way.

### Backend ask

`convocationNumber` on the list's card (`CardRef`), as a discipline's `seats` and a book's `book`
already are. The 48 record fetches then go; until it is, editors fill the number on each record.

### Verified (14 Dec 2026)

`next dev`, LIVE. At 1440 the stage is x 378, 1038 × 472; at 1024, x 357, 643 × 321; at 768,
720 × 360 under the title; at 390, 358 × 179; at 320, 288 × 144. Next and the arrow keys step,
Prev does nothing at 1978, a pick from the picker shows that year and closes it, Escape closes it,
focus returns to the year each time. The picker is ten across at 768 and up (608 wide; 1978 in
the ninth cell, 1980 in the first) and five across at 390 and 320 (1978 in the fourth); no label
clipped, no horizontal scroll at any width. Past Directors' heading stays at y 2286 at 1440
through 1978, 2022 (photo 708 × 472), 2019 (1038 × 238) and 1997. The neighbours of the current
year report loaded before a step reaches them.

The picker, open: at 1440, 1024 and 768 its rect is the stage's to the pixel (1038 × 472, ten
across in six rows of 99 × 73; 643 × 321, 59 × 48; 720 × 360, 67 × 54), its background
surface/page at alpha 0.9. At 390 and 320 it is the stage's width from the stage's top, 496 tall,
five across in eleven rows of 40. Opening it moves nothing below (Past Directors' heading by 0
at every width); focus lands on the current year; Next while it is open steps and closes it.

The batch number, with two numbers put in by hand for the check and taken out after (1978 → 1,
2025 → 44): "1978 • Batch 1" and "2025 • Batch 44", 1979 "1979" alone; names "1978, Batch 1,
choose a year" and "Convocation 2025, Batch 44, 48 of 48". At 320, "2025 • Batch 44" ends 32px
short of Prev, on one line. With the CMS's own (null) numbers the label is the year alone.

## 177. The slideshow's photograph opens it full screen

The design owner's: clicking the photograph opens the slideshow full screen. `SlideViewer`
(src/components/sections/SlideViewer.tsx): a bar the height of the header with the year (and
batch, §176) at the left and Prev, Next and Close at the right, the photograph under it as large
as the screen allows, contained and centred, never cropped, on surface/page. It steps the
slideshow's own index, so closing it leaves the page on the last year seen, and the photographs
either side are loaded as on the page. Prev and Next are the page's own (`StepButtons`,
SlideControls.tsx, shared with the slideshow); the arrow keys step anywhere in it, and once only
when focus is on an arrow. On a touch screen a sideways swipe of 48px or more steps (a drag more
down than across does not); `touch-action: pinch-zoom`, so two fingers still zoom the page, to look
at a face.

**A native `<dialog>`, opened modal.** The top layer puts it over the header with no z-index to
outrank; the page under it goes inert, so Tab cycles Prev, Next, Close and never leaves; Escape
closes it. The menu hand-builds its modal (MainMenu.tsx) only because it stays mounted to slide
in and out; this mounts when opened. The page's scroll is locked while it is open, as the
menu's is (a modal dialog stops clicks reaching the page, not the wheel). Focus goes to Close on
opening; on closing it returns to the photograph — another year's, if the viewer stepped —
explicitly, since Safari focuses nothing on a click and the browser's own return then lands on
the body. Its name is the section's title, which does not change as it steps; its own live
region reads "Convocation 1979, 2 of 48", the page's being inert behind it.

**The photograph is the button**, drawn at the photograph's ratio and as large as the stage
allows: the stage is a size container, and the button is `min(100cqw, ratio × 100cqh)` wide.
So the zoom-in pointer and the focus ring are the photograph's, not the empty page beside it
(§176: the photograph hangs from the stage's top left, unfilled). Named "View Convocation 1978
full screen". A record whose image has no dimensions gets the whole stage instead.

### Content found (CMS, for the editors)

Seen at full size: `convocation-1980.jpg` and `convocation-1990.jpg` are flat grey, 1554 × 800,
one colour throughout (their EXIF records 2707 × 1394 originals: a broken export, not a
photograph); `convocation-2015` and `convocation-2016` carry the same file, byte for byte,
marked "36th Convocation", so at most one of them is right (checked 14 Dec 2026). The front end
shows what the CMS sends (§127).

### Verified

1440 × 900: 1978's button 933 × 472 in the 1038 × 472 stage (1582 × 800 photograph); the viewer
1440 × 900, `:modal`, named "Convocation Through Years", focus on Close, the photograph 1392 ×
820 under the 56px bar, page scroll locked. An arrow key steps (1978 → 1979, live region
"Convocation 1979, 2 of 48"), an arrow key on Next steps once, Next and Prev step; Escape closes
it with the page on 1980, focus on "View Convocation 1980 full screen", scroll unchanged (1618),
the lock released. By keyboard: Enter on the photograph opens it, focus on Close (focus-visible);
Tab ×5 runs Prev, Next, Close, Prev, Next, never outside. Close returns focus the same way.
1024: 2022 at 482 × 321 (stops at the stage's height), 2019 at 643 × 147 (stops at its width),
1978 at 635 × 321, each from the stage's top left. 320 × 640: the button 280 × 144 in 288 × 144;
the bar's year and three buttons on one line, no horizontal scroll; a touch swipe left steps
forward, right back, a vertical drag does nothing.

## 178. "See more" fades the text out, with the button over the fade

**Decided 14 Dec 2026**, on the design owner's call: a clamped body no longer ends in line-clamp's
ellipsis ("…in Ne…") with "See more" below it. The text fades out over its last two lines and
"See more" lies on the line under them, inside the clamp's height.

**How.** `ClampedProse` clamps one line more than it shows: `always-9` is `line-clamp-[10]`,
`phone-7` `line-clamp-[8]`, and every `LINES[n]` `line-clamp-[n + 1]`. The names and keys stay
the lines shown, as the boards count them (§55). The `fade-clamp` utility (globals.css) masks the
box: opaque to three lines from the bottom, clear from one line from the bottom, so the two lines
above the last fade and the last is clear, its ellipsis with it. "See more" is absolutely placed
over that line, bottom-left, its glyph still on the prose's edge (`-ml-3`, §160), 8px under the
line's foot: the design owner brought it down a little, and at 8px its label is centred on the
clear line (the button is 46px on a 32px line; 0.8px off at 1440, 1.2px at 390). The wrapper
takes those 8px as bottom padding (`room`, gated like the clamp), so the button never lies over
what follows. Open, the mask, clamp and padding go and "See less" follows the text, as before.

**A mask, not an overlay.** A gradient in the page's colour over the text would name a surface
and be wrong on any other; a mask fades to whatever is behind, in all twenty theme × appearance
states, and names no colour (`black` there is the mask's opacity). `lh` is the box's line height,
which the prose inherits, so the fade is two lines at every text size, the panel's included.

**Only when something is cut.** The fade is `!open && clips`, the same measurement that shows the
button: copy that fits is drawn whole, unfaded, with no button. One consequence: copy exactly one
line longer than the count used to clip that line behind "See more"; it now fits the extra line
and shows whole. Like the clamp, the fade is `scripting:`-gated (§74); without JavaScript the
text is whole. The page is shorter than it was: History's Origins is 344px with the button (a 336px box and 8px
of room), where it was a 304px box, 16px and a 46px button below.

### Verified (14 Dec 2026)

`next dev`, LIVE, 1440: fifteen clamps on fifteen pages (About, Campuses, Charter, Director's
Message, History, Consulting, IDS, Alumni, Governing Council, Senate, CTL, Research, Admission,
Life at NID, Young Designers). Twelve cut: each has the mask, "See more" absolutely placed with
its bottom on the box's bottom (0px), and no line hidden without it. Three fit (Research's 9,
Young Designers' two 7s): no mask, no button. History's Origins: `line-clamp` 10, line height
32px, mask `black calc(100% - 96px)` → `transparent calc(100% - 32px)`; See more → mask none,
"See less" static below the text (box 1888px); See less → back, focus on the button throughout.
390, the same fifteen pages: twenty-nine clamps (the standfirsts clamp on phones only), sixteen
cut, all as above; thirteen fit, unmasked and with no button. About's standfirst (`phone-7`):
`line-clamp` 8 at 28px, the button on the last line; See more removes the mask, the clamp and the
button (one-way, as shipped). `npm run verify:a11y` (FIXTURE build of the fade, before the 8px
drop and §179): 27 passed, 0 failed, among them "no clamp hides a line without See more" on 83
pages at 768 and 150%, 390 and 768 with the fonts held back, and 390 after text spacing.

## 179. The standfirst takes the theme's tint, and stays Regular on phones

**Decided 14 Dec 2026**, on the design owner's call. Every page's standfirst (`Standfirst`) sets
in `text/tertiary`, the tint the section titles use, where it was `text/secondary` from 768 up
and `text/primary` on phones; and in Body/Lead/Regular at every width, where phones switched to
Body/Lead/Bold.

**Why the phone was different.** §33 kept About's 390 board as drawn: Body/Large/**Bold** in
`text/primary`, where the 1440 board sets Regular in `text/secondary`; §162 carried that over to
Body/Lead. Nothing else in the system asked for the switch, and in one column it read as a
change of style mid-page. The 390 board is superseded on this point. Body/Lead/Bold stays in the
type scale and on the swatch; no component uses it now (NID-CONTEXT §6's table says so).

**Contrast.** `text/tertiary` on `surface/page` is at least 6.12:1 in all twenty theme ×
appearance states (Peacock light the lowest; the highest 9.36:1), computed from `tokens.json`;
AA for body text at every size the standfirst takes, 19px included. `text/quote`, the other
tinted text token, was the alternative and was not taken: a second hue (pentenary), and 4.51:1
at worst (Indigo light), on the line.

### Verified (14 Dec 2026)

`next dev`, LIVE, History, Indigo. Dark, 1440: the standfirst `rgb(143, 179, 243)`, the same as
the "History of NID" title, weight 400, 26/38. 390: the same colour, weight 400, 19/28; the body
under it `text/primary`, 17px. Light, 390: `rgb(58, 94, 156)` on `rgb(250, 253, 255)`, the
title's colour.

## 180. A discipline's student works are a deck

**Decided 14 Dec 2026**, on the design owner's call. The Student Work section (§72) showed the
first work as the feature and the rest as Thumbs. It is now a deck (`StudentWorkDeck`). One work
at a time is on the stage, in the hero's columns. A work has several images, and the stage shows
them one at a time. Prev and Next step through **that work's images**, not from work to work.
Column 1 beside the stage shows the image's description, then the work's title and student.
**Every** work is a tile below the stage, the first included, so a reader can go back to it. A
tile puts its work on the stage at its first image, and the work on the stage is framed.

(A first build had the arrows step from work to work, one image a work. That misread the brief
and was replaced the same day.)

**Where a work's images come from.** The work record's **hero**, in order. Any content item can
carry one: 1–20 images or videos, a slider when there are several (NID-CMS
`docs/backend/cms-guide.md` §3.6). Each image's **caption** is its description; every media item
has one, edited in the media library and translated (`captionHi`). Videos in a hero are skipped,
because the deck shows pictures. The alt-text rule holds per image: one without alt is left out
and logged, not given the work's title. A work with an empty hero is one slide, its thumbnail,
with the thumbnail's caption. A work with neither is dropped. The tile always shows the
thumbnail, or the first image when there is none. `StudentWorkCard` (editorial.ts, front-end only)
carries `slides: { image, description? }[]`.

**The discipline's description is the section's prose.** `studentWorkDescription` (the
discipline record's own words on its students' work) was attached to the first work as its
description. Column 1 now carries each image's own description, so the record's text renders as
the section's body under the title, as the demo's prose does. It is empty on every discipline
today.

**Where the arrows sit.** Where the convocation slideshow has them (§176): at the right end of
the row above the stage, top right of the image. With no section prose that row is the title's
row, level with "Student Work". With prose (the FIXTURE demo has some), the prose takes columns
2–3 of the title's row and the arrows drop to their own row under it. Nothing pins a row: the
arrows' cell comes first in the source and auto-placement does the rest. They use the same
`StepButtons` as the slideshow, which now takes labels: "Previous image" and "Next image". There
is no wrap; at either end the button stays, aria-disabled (§176). The arrows' row is drawn
whenever any work has more than one image. On a work of one image the buttons go but the row
keeps its 32px, so switching works never moves the stage.

**Order on phones and tablets.** Below three columns the order is: title, arrows, stage,
description with title and student, then the tiles (`order` 1 and 2; the source order is the
three-column one). The description runs under the picture it describes, so a long or short one
never moves the arrows or the picture. Measured at 390: a three-line description against a
one-line one moved only the tiles, by 36px.

**The frame.** 2px of `accent/primary`, drawn 8px outside the tile by a pseudo-element, so the
image and text stay on their columns. It uses `accent/primary` because the frame carries the
state, and that is the one accent that clears 3:1 (NID-CONTEXT §3; WCAG 1.4.11); the decorative
accents may not. The focus ring is the site's, 4px outside the frame, so a focused, selected tile
shows both. Hover changes the title's colour, as on a Thumb; the selected tile's title does not
change.

**Semantics.** The tiles are a list of buttons (`role="list"`, since Safari drops a list's role
once its markers go). The selected one has `aria-current="true"`, the same pattern as the year
picker (§176). A tile's image has empty alt, because the title beside it names the button. The
tiles lost their `h3`s, which no longer fit inside a button; the work on the stage keeps its `h3`
in the panel, under the section's `h2`. A polite live region announces each change: "Pulse" for
a work of one image, "Pulse, image 2 of 4" for a step.

**Layout.** The tiles are their own subgrid on the stage's columns (`GridItem as="ul" subgrid`),
so they run three across at four columns, two at three and at two columns, and one on a phone,
with no per-tile column starts (the Thumbs needed two). The stage holds the image on show, its
neighbours either side, and every other work's first image. The rest are hidden with
`visibility: hidden` rather than `display: none`: lazy images still load once the section nears
the viewport, so a step or a tile shows a picture already there. One work is the stage alone, with
no tiles; a single work of one image has no arrows either.

**Bringing the work back into view.** The tiles sit below the stage, so on a phone the tapped one
can leave the stage scrolled away and the change unseen. The design owner asked for the page to
scroll to it. When less than half the stage shows below the sticky header, the stage's arrows'
row scrolls to the top (the stage itself when there are no arrows). It stops clear of the header
by its scroll margin: 50px plus the row gap on a phone, 60px plus the row gap from tablet. The
scroll is smooth, or instant under reduced motion. The test is half, not "any part hidden", so a
desktop reader with most of the image in view is never moved.

### Backend ask

None, as it turns out: a work record can already carry hero images and each image a caption.
The ask is to editors. Of the 59 student work records (27 disciplines), not one has a hero today.
57 carry one image, their thumbnail, with no caption, and two carry none. So every deck is one
slide with no description until editors add each work's images to its hero and write their
captions.

### Content found

Animation Film Design (M.Des)'s "Pulse" (`animation-mdes-work-2.png`) is a 44 × 33 file, near
black: it shows as a dark, blurred field on the 1038px stage. An editor should replace it.

### Verified (14 Dec 2026)

`next dev`, LIVE, Animation Film Design (M.Des), Henna dark. The loader was given temporary
slides for the check (removed after): four images on the first work, three of them described,
one long; none on the second; two on the third.

- **1440.** The arrows sit at 1344,82 in the title's row. The stage is at 378,140, 1038 × 597,
  and the panel at 24,140 in column 1, aligned to the stage's foot. The tiles are three across at
  761.
- **Stepping the first work.** Next stepped through its four images. Each time the stage
  picture, the description (12/18, `text/secondary`, above the title), the live region ("…, image
  3 of 4") and the buttons' states changed together. The fourth image, with no description,
  shows the title and student alone. Next is aria-disabled at the end and Previous at the start;
  one more press stays on 4.
- **Tiles.** The second tile showed Pulse, one image: no buttons, and the live region read
  "Pulse". The row stayed 32px, and the stage stayed at 140. The third tile reset to its image 1
  of 2, and Next reached 2. The first tile came back at its image 1.
- **Keyboard.** Focus order: Previous, Next, the three tiles. Clicking Next keeps focus on it.
- **1024.** The arrows are in the title's row, with the stage and panel 24px under it. The
  tiles are two across and one under.
- **768.** Title; arrows at 50; stage at 102, 720 × 414; panel at 536; tiles two across.
- **390.** Title, arrows (104), stage (152), panel (374), then tiles one a row. A long
  description moved only the tiles. With the stage at −85, a tap on the third tile scrolled the
  arrows' row to 66 (header 50, row gap 16), with the stage at 114, its description "the poster"
  and the frame on the tapped tile.

The first build's results stand where the layout did not change: the frame
(`rgb(118, 157, 225)`, Indigo dark; `rgb(58, 94, 156)`, light; `rgb(242, 113, 71)`, Terracotta
dark); Universal Design (M.Des), one work, as the stage alone; and `npm run verify:a11y` (FIXTURE
build): 27 passed, 0 failed, with one `<h1>` a page and no heading skipping a level on 96 pages.
The headings are the same in this build (the section's `h2`, the work's `h3`).

## 181. Home's statement is every block of "Position Statement", one block a line

**Asked 15 Dec 2026** by the backend (Sharmila): the position statement arrives as one TEXT block
per line ("Curiosity.", "Craft.", "Purpose.", "Design that shapes tomorrow."), and the site should
read all of them. Until now `statementAdapter` took the first non-empty block only, so the new
shape would have shown "Curiosity." alone.

**What it reads.** Every TEXT block of the section, in the CMS's order, each through `plainText`;
empty ones are skipped. No blocks, and the static line stays.

**The limit is the tile's, not a block's.** `STATEMENT_MAX` (60) was measured for the whole
statement: 60 characters fill the tile's six lines at 1024–1440, and more grows the tile and drags
the hero's row (the comment above it in `home-adapters.ts`). A per-block 60 would let four
60-character lines through. So the blocks joined by a space (how the boards' 55 was counted) must
be 60 or fewer, and so must each block. Over the limit, the static line stays and the reason goes
in the `[cms] home:` line: `statement(a block is 288 chars, max 60)` while the CMS still sends the
old single paragraph, `statement(4 blocks are 72 chars, max 60)` for a long set. A statement that
fits is logged as `api=statement(4 blocks, 55 chars)`.

**How it shows.** One `<h1>`, with a `<br>` between blocks. Each block starts a line and a long one
still wraps within it. Not an element per block: it is one heading, and a screen reader reads one
sentence. Chromium's accessible name is "Curiosity. Craft. Purpose. Design that shapes tomorrow."
The tile carries `lineKeys` (one copy key a line); the static tile is `["statement"]`, the
flowing sentence it always was. `StatementHeading`'s zoom fit (§128) measures the widest line, so
breaks don't change it. Squeezed to 160px wide, it scaled the statement to 0.65 (English) and
0.80 (Hindi), and let go when the width came back.

### Measured (15 Dec 2026)

The live CMS still sent one 288-character block that day, so this was measured on a scratch
proxy of it that split Home's section into the four lines (and their Hindi), built LIVE with the
markers on and served by `next start` (Playwright):

| width | tile | statement | lines, flowing (static) | lines, four blocks |
|---|---|---|---|---|
| 390 | 358 | 59.7 / 59.7 | 6 | 6 |
| 1024 | 309.3 | 51.6 / 51.6 | 6 | 6 |
| 1280 | 290 | 48.3 / 48.3 | 6 | 6 |
| 1440 | 330 | 55 / 55 | 6 | 6 |

At every width the four blocks fill the square exactly, as the flowing sentence did ("Design
that / shapes tomorrow." takes the last two lines). Fit 1, no `data-static` on the tile, one `<h1>`.

**Hindi.** The same rule, on the `lang=hi` blocks. "जिज्ञासा। / शिल्प। / उद्देश्य। / आने वाले
कल को आकार देता डिज़ाइन।" is **60** by `String.length`, which counts each vowel sign and virama, so
it is exactly at the limit. Four blocks are six lines at all four widths (the flowing Hindi line
is five). This was measured in the device's own Devanagari face (§136; macOS, headless Chromium);
a wider system face could take a seventh line.

**At most six blocks.** Every block takes at least one line, so more than six overflow however
short they are: seven one-word blocks (43 characters) were seven lines at all four widths, 385px
in the 330 square at 1440, and grew the tile. So a statement of more than six blocks
(`STATEMENT_MAX_BLOCKS`) keeps the static line too, logged as `statement(7 blocks, max 6)`.
Added the same day, on the front-end lead's call. It still misses six blocks where one wraps,
which would make seven lines: only measuring in the browser could catch that, and no editor has
sent one.

## 182. Placements, Privacy Policy and Terms & Conditions from the CMS

**The bug.** The footer and the header menu's Industry Connect group linked `/industry/placements`,
`/privacy` and `/terms` (sitemap.json §10 and §12, `PATH_BY_CMS_SLUG`), but none of the three routes
existed, so every link answered 404 in both languages. Nothing reported it: the footer is not
route-gated, so `main`'s LIVE build log never names the three paths. The CMS publishes all three as
`static` documents: `placements`, `privacy-policy`, `terms-and-conditions`.

**What the front end does.** Each is a CMS-owned secondary page, Careers' shape (§101) brought onto
its document the way §158 brought Industry & Online, Outreach, Visitor and Pride of NID:

- **Routes** `src/app/[locale]/industry/placements`, `/privacy`, `/terms` on `SecondaryTemplate`,
  `backFallback="/"` and `heroPlaceholder={false}`, in `BUILT_ROUTES`, `PAGE_ID`/`PATH` and
  `FIXTURES`. There is no `/industry` landing: Placements has no parent and no band, and its back link
  follows the visitor, else goes Home, as Careers' does. The `/hi` twins come with the `[locale]`
  segment.
- **`PAGE_CONFIG`**, one entry each: `intro: "heroText"`, the SPECIFIC "About" whole
  (`textTitle: "About"`), the document's two contacts in column 4 of About (the page's contacts,
  `SecondaryTemplate`'s placement), and `appendText` (§130), so a titled section added later shows in
  CMS order, as does the Hindi document's "About" once it is translated (§136, §158). Whatever the
  document does not send is not shown (§127). The hero has no alt text, so `toMediaAsset` refuses it,
  as everywhere else, and the page closes up. About's IMAGE block has no alt text either: dropped and
  logged, as on Careers (and `sectionImages` is off).
- **The fixtures are skeletons with no content** (`industry-placements.ts`, `privacy.ts`, `terms.ts`):
  sitemap.json's title and an empty "About" slot, no standfirst, hero, contacts or `publishedAt`. That
  is §142's skeleton without its snapshot standfirst, and a CMS-added lab's empty page (§104). No prose
  is written for these pages, so nothing we write can stand in for the CMS: a FIXTURE build draws the
  title and the back link only (the empty section is not rendered), and in LIVE every word is the
  document's. Since the fixtures have no content, `cms-only.ts` has nothing to remove: REMOVED is
  unchanged.
- **Static hrefs corrected to sitemap.json's paths.** `footer-content.ts` (the FIXTURE footer):
  `/placements` → `/industry/placements`, `/privacy-policy` → `/privacy`. `nav-content.ts` (the FIXTURE
  menu's Industry Connect): `/placements` → `/industry/placements`. The LIVE chrome already had the
  right paths from `PATH_BY_CMS_SLUG`.

**Not done: four more FIXTURE footer hrefs 404.** `footer-content.ts` still has
`/integrated-design-services`, `/young-designers`, `/pm-vidyalaxmi` and `/right-to-information`;
sitemap.json's are `/consulting/ids`, `/study/young-designers`, `/study/pm-vidyalaxmi` and
`/regulatory/rti`. Only the FIXTURE footer has them: the LIVE footer is the CMS's, and right. Outside
this change's scope.

### What the documents send (15 Dec 2026)

The English and Hindi documents are identical (nothing is translated yet).

| Page | Standfirst (heroText) | About (one TEXT block) | Contacts |
|---|---|---|---|
| Placements | "NID graduates are recruited by leading design studios, corporations, and startups across India and abroad." | "The Placement Cell supports graduating students through portfolio reviews, recruiter outreach, and on-campus placement drives." | placements@nid.edu, +91 79 2662 9520 |
| Privacy Policy | "How NID collects, uses, and protects your personal information." | "This policy describes what personal information NID collects through this website, how it is used, and how it is protected." | privacy@nid.edu, +91 79 2662 9500 |
| Terms & Conditions | "Terms of use for the NID website." | "These terms govern use of the NID website. By accessing this site, you agree to these terms." | webmaster@nid.edu, +91 79 2662 9500 |

None sends `facts`, an SEO title or an SEO description (the metadata falls back to the title and
standfirst). Each sends a hero, a thumbnail and an About IMAGE block, all without alt text; the files
serve (200), unlike Careers' (CR5).

### Backend asks

- **PL1** The three heroes (`placements-hero.jpg`, `privacy-policy-hero.jpg`,
  `terms-and-conditions-hero.jpg`) need alt text. Until then each page has no hero. The thumbnails and
  the About IMAGE blocks have none either.
- **PL2** Privacy Policy and Terms & Conditions are a one-line placeholder each, a summary and not a
  policy or terms of use. The site shows them as sent. A government site's privacy policy and terms
  need the real text (nid.edu's, or the legal team's) before launch.

### Verification (15 Dec 2026)

`npx tsc --noEmit` and `npm run lint` clean (`lint-routes`: 63 routes). Builds in scratch copies, Hindi
on, against the CMS of the hour, `main` (`65954ea`) built LIVE the same hour:

- **LIVE**: exit 0; every `[locale]` route `●`/`○`, the one `ƒ` `/api/revalidate`; the three new routes
  `●` in both languages. PAGES 372 → 378, DOCUMENTS 520 → 526 (the three documents, in each
  language), GATE 97 links unchanged (pages 182 → 185), NAV 226 on 179 pages → 229 on 182 (the three
  back links), REMOVED 50 on 23 and STATIC 45 on 23 unchanged. No `[routes]` line names any of the
  three. The pages' lines (English; Hindi is the same):
  `/industry/placements: api=title,intro(heroText),keyInfo←facts(0),contacts(2 contacts),seo,
  publishedAt,section:about · static=hero(media rejected: no altText),backNav · section:about: dropped
  1 IMAGE block · unused api sections: none`, and the same for `/privacy` and `/terms`.
- Under `next start`: on `/en`, `/en/careers`, `/en/sitemap` and their `/hi` twins the footer links
  `/{locale}/industry/placements`, `/{locale}/privacy` and `/{locale}/terms`; the header menu's
  Industry Connect carries Placements → `/industry/placements` (the panel renders on the client).
  All six pages answer 200 with one `<h1>` (the CMS title), the standfirst, About and the two
  contacts, no image. The old `/placements` and `/privacy-policy` answer 404 and nothing links them.
  The Sitemap (§106) gains an "Industry Connect" section with the one row Placements (from
  `MENU_SECTIONS`; Shifting Paradigms is already under Events), and Quick Links gains Privacy Policy
  and Terms & Conditions (from the footer). Its contacts still close the last section.
- **FIXTURE** (`npm run verify:a11y`, Hindi on): every `[locale]` route `●`/`○`, the three new routes
  `●` in both languages; no `[routes]` line names them; the FIXTURE footer links
  `/en/industry/placements` and `/en/privacy`. `verify:a11y`: 27 passed, 0 failed (one `<h1>` on
  each of 197 pages, no skipped heading level, one contentinfo on 194, no clamp hiding a line).

## 183. A discipline's Resources from the CMS

**Supersedes §72's Resources bullet** ("no record ties a lab to a discipline … on no page but the
demo"). Since mid-December 12 of the 31 discipline records send a STRUCTURED section of
`lab_and_facilities` cards, CURATED, titled "Resources" (read 15 Dec 2026):
animation-film-design (B.Des, M.Des), apparel-design-mdes, ceramic-glass-design (B.Des, M.Des),
exhibition-design-bdes, film-and-video-communication (B.Des, M.Des),
lifestyle-accessory-design-mdes, textile-design (B.Des, M.Des: two labs each, Weaving, then
Dyeing and Printing) and toy-game-design-mdes. The other 19 send a SPECIFIC "Resources" holding
one TEXT block, "Content need to be provided or added by NID", and an IMAGE block with no file.

**What the page does** (`getDiscipline.ts`):

- The section is found by `structuredContentType.key === "lab_and_facilities"`, never by its title.
  The labs keep the record's order. The SPECIFIC placeholder is not read, as before, and is now
  logged with every other section the page does not read:
  `unused sections: "Resources" (SPECIFIC), "Social Links" (SPECIFIC)`.
- **One split section per lab** (TextSection's `split`, the board's layout): the lab's card `title`
  as the sub-title, linked to its lab page; its `heroText` as the prose; its `thumbnail` through
  `toMediaAsset` as the photo. The section title is the CMS's own ("Resources", untranslated in the
  Hindi documents today), on the first lab only; a second lab follows in the same layout with
  column 1 empty. Section ids are `section-discipline-resources-<lab slug>`.
- **`split` names several sections.** It was one section id on SecondaryTemplate; it is now a
  `ReadonlySet<string>` like `twoUpLinks`, and the discipline routes pass `splitSections(response)`
  (the lab sections the page built). `DisciplineSource.resources` is a list (`DisciplineLab[]`)
  beside `resourcesTitle`. The sub-title link is `subtitleHref` beside `subtitle` on
  `EditorialSection`: a colour change on hover (`text-tertiary` → `text-primary`, 150ms), no
  underline, no arrow.
- **The prose is the card's `heroText`, as sent.** It is the lab document's auto-excerpt (§104,
  RS4): cut at about 280 characters and ending "…" on eight of the nine labs; FVC's 116 characters
  are whole. The link leads to the full text.
- **Links only to labs that build.** `getDiscipline` awaits `labIndex()` (with `disciplineIndex` and
  `facultyIndex`) before the route gate runs, and the link is `builtHref(labPath(slug))`. A lab
  `labIndex()` does not build (`WITHHELD_LABS`, or one missing from the list) is not shown at all,
  logged `lab <slug> not shown (no lab page)`; so is a card with neither text nor photo. All nine
  labs the records name build today.
- **The demo's Resources is FIXTURE only.** `DEMO_RESOURCES` is gone: the demo fixture carries one
  lab in the same shape (the board's "The Animation Film Lab", linked to
  `animation-film-design-lab`) and is used only when no record arrived. In LIVE, Animation Film
  Design (B.Des) is its record, whole: no `section:section-discipline-resources` static slot, one
  content box fewer. The `Discipline.resources` UI string is gone from both message files (the
  title is the CMS's, or the fixture's in FIXTURE). Off §127's "Waiting for a CMS source".
- The `[cms]` line gains `labs N`; ` + demo Resources` is gone.

Nothing else on the page changes: Overview, Faculty, Student Work and the band are as §72/§180.
The headings gain one `<h3>` per lab under the Resources `<h2>`. Verification: §185.

## 184. NDBI from the CMS

`/consulting/ndbi` was fixture-only (§124): every box static and marked (title, standfirst, About),
on §127's "Waiting for a CMS source". The CMS now publishes it as a `static` document under a
**temporary slug**, `yet-to-confirm-national-design-business-incubator` (read 15 Dec 2026): title
"National Design Business Incubator", one SPECIFIC "About" of three TEXT blocks and one IMAGE block,
no heroText, no contacts, no `facts`, no SEO, one hero. The Hindi document translates the title and
the three blocks; the section title stays "About".

- **`PATH_BY_CMS_SLUG`** maps the slug to `/consulting/ndbi`, and a **`PAGE_CONFIG`** entry makes the
  page CMS-owned, Industry & Online's shape (§158): `appendText: true`,
  `sections: { "section-ndbi-about": { textTitle: "About", afterIntro: true } }`. Block 1 is the
  standfirst, blocks 2–3 About's body. No `siblingBandFrom`: the band stays the fixture's
  Consulting band (marked, NAV), a later task. Slugs cannot be edited in the CMS, so when NID
  publishes the record under a final slug, both places change (the comment on each says so).
- **The hero is the CMS's placeholder** ("Image needed to be added by NID", 1600px wide, alt text
  the same words). It stays in the CMS on purpose, to mark that NID must replace it, and shows as
  sent (§131); nothing refuses it in code. The route already passes `heroPlaceholder={false}`, so
  the day the document sends no hero the page closes up. About's IMAGE block is the same placeholder:
  dropped and logged (`sectionImages` is off), as on Careers and Placements.
- **What LIVE no longer shows:** the fixture's SEO title ("National Design Business Incubator |
  National Institute of Design"; `removed in LIVE — SEO title`, the metadata falls back to the CMS
  title and standfirst). The words are the fixture's, block for block.
- **The header menu** (LIVE, the CMS's) now lists NDBI under Consulting & Entrepreneurship, after
  Integrated Design Services and Outreach Programmes: the CMS's menu item had been dropped for want
  of a route for its slug.
- The comments in `consulting-ndbi.ts` and the route's `page.tsx` no longer say fixture-only; the
  fixture's "About is our title" TODO is gone (the CMS's section is titled "About").

The `[cms]` line (English): `/consulting/ndbi: api=title,hero,intro,keyInfo←facts(0),publishedAt,
section:about(after the standfirst) · static=contacts(api empty),seo(no metaTitle or
metaDescription),backNav,siblingBand · section:about: dropped 1 IMAGE block · unused api sections:
none`. Verification: §185.

## 185. The archive's title is an interface label

`/about/news-events/archive` has no CMS document (§66, getArchive.ts): its rows are the three list
endpoints' items grouped by year, and its title names that generated list, as the Sitemap's
headings name theirs. It was marked static (`title: "fixture"`) and sat on §127's "Waiting for a
CMS source", a dot that no CMS work could ever clear.

- **"News & Events Archive" and the page's SEO description move to `messages/*.json`**, a new
  `Archive` namespace (`title`, `seoDescription`), the same keys in both files. `getArchive.ts` reads
  them with `getTranslations("Archive")` in both FIXTURE and LIVE; the fixture's `title` is empty and
  its `seoDescription` gone, with a comment saying where they live.
- **Hindi (a draft, for NID to check):** title "समाचार एवं आयोजन संग्रह"; description "राष्ट्रीय
  डिज़ाइन संस्थान के सभी समाचार, आयोजन और कार्यशालाएँ, वर्षवार।". "समाचार एवं आयोजन" is the wording
  hi.json already uses for News & Events ("सभी समाचार एवं आयोजन"); "संग्रह" (collection) for archive.
- **The title slot is no longer recorded** (`title: "fixture"` dropped from `staticSlotsOf`). It is
  not re-marked as `structure`: that would still draw a dot. The back link and the band stay marked
  (NAV), a later task. The `[cms]` line reads `static=backNav,siblingBand`.
- `nav-content.ts`'s route title "News & Events Archive" (the back link and band label other pages
  show for this route) is unchanged: it is navigation, counted under NAV.

### Verification (15 Dec 2026, §183–§185 together)

`npx tsc --noEmit` and `npm run lint` clean (`lint-messages`: 165 keys in both files;
`lint-notes`: 185 sections). LIVE builds in a git worktree of this branch, Hindi on, against the
CMS of the hour; `origin/main` (`e206c10`) built LIVE the same hour as the baseline. One LIVE
attempt failed on a CMS timeout (`ahmedabad-campus?lang=hi`, no response in 10s, 3 attempts),
as §65 requires; the CMS answered in 1–2s a minute later and the rebuild passed.

| | `origin/main` | this branch |
|---|---|---|
| exit, routes | 0; every `[locale]` route `●`/`○` | 0; every `[locale]` route `●`/`○`, the one `ƒ` `/api/revalidate` |
| PAGES | 378 | 378 |
| DOCUMENTS | 626 | 628 (the NDBI document, in each language) |
| STATIC | 44 content boxes on 23 pages | **39 on 20** |
| NAV | 228 on 182 pages | 229 on 182 |
| REMOVED | 54 units on 23 pages | 51 on 24 |
| GATE | 97 links across 185 pages | 97 across 185 |

STATIC loses exactly the five boxes: Animation Film Design's `section:section-discipline-resources`,
NDBI's `title`, `intro` and `section:section-ndbi-about`, and the archive's `title`; three pages
leave the list. The baseline's 23 pages (one more than the 22 expected) include `/programmes/bdes`'s
`railLinks`, which this change does not touch. **NAV +1 and REMOVED −3 are the CMS, not this
change:** between the two builds the editors published Life at NID's six sections (its REMOVED went
from the six sections to two Hostel links, and its Hostel column became a `structure` box). NDBI
adds one REMOVED unit (its fixture SEO title) and one page.

The discipline `[cms]` lines: 12 pages `labs 1` or `labs 2` (the two Textile Design pages), 15
`labs 0`; none logs a lab not shown or a photo dropped. Graphic Design (M.Des): `labs 0 · unused
sections: "Resources" (SPECIFIC), "Social Links" (SPECIFIC)`. The header menu (LIVE) no longer drops
the NDBI item.

**Markers on** (`NEXT_PUBLIC_STATIC_MARKERS=on`, a second LIVE build with the same counts, under
`next start` on a scratch port; Playwright, a fresh page per URL, at 1440, 1024, 768 and 390, `/en` and `/hi`): every page
answers 200 with one `<h1>`, one contentinfo and no horizontal overflow.

- Animation Film Design (B.Des): Resources is the CMS lab ("Animation Film Design Lab", its excerpt
  ending "…", its photograph); no dot on it. The sub-title links
  `/{locale}/programmes/resources/animation-film-design-lab` (200), and a click opens that page.
  The only dot is the back link.
- Textile Design (M.Des): one "Resources" `<h2>`, then Weaving Labs and Dyeing and Printing, each an
  `<h3>` link (both 200), text beside the photo at 1440 and stacked at 390.
- Graphic Design (M.Des): no Resources section, no "Content need to be provided" text.
- NDBI: the CMS title (Hindi: "राष्ट्रीय डिज़ाइन व्यवसाय संवर्धन केंद्र (एनडीबीआई)"), the placeholder
  hero, standfirst, About; dots on the back link and the Consulting band only.
- Archive: no dot on the title ("समाचार एवं आयोजन संग्रह" on `/hi`); dots on the back link and band.

`npm run verify:a11y` (its own FIXTURE build, Hindi on; every `[locale]` route `●`/`○`): 27 passed,
0 failed: one `<h1>` on each of 197 pages, no heading skips a level (the demo's Resources `<h2>`
over its lab `<h3>`, linked to `animation-film-design-lab`), one contentinfo on 194, no clamp
hiding a line.

## 186. Back links from the CMS `parent`

`GET /public/content/{slug}` now sends `parent: { id, slug, title } | null`, in the language asked
for (read 15 Dec 2026, 23:25): Charter, History, Director's Message, Campuses, News & Events and Our
Themes say `about-nid` ("About NID"; Hindi "एनआईडी के बारे में"); Pride of NID `people`; a faculty
member `faculty`; a discipline its programme (`master-of-design`); an article `news-events`; Careers,
Tenders, Privacy, the Sitemap and the six main landings `home` ("NID Home"); `home` itself null.
Until now every back link named its destination from nav-content.ts's route table (§45), so every
one was hard-coded and counted under NAV.

### Which link shows

**Since §209** step 1 is gone: the back link is the page above however the visitor arrived (steps 2
and 3), drawn on the server, and the main landings show Home.

`BackNav` takes three choices, in order:

1. **The page the visitor came from** (the per-tab trail, §45). Unchanged, except its label: the
   CMS's name for the route, then a lab band's `titles` (§104), then `routeTitle`.
2. **The document's `parent`**: href `pathOfCmsSlug(parent.slug)`, text `parent.title`.
3. **The route's hard-coded `backFallback`**, when `parent` is null, missing, has no route here, is
   not built or is not published (`publishedIndex()`). Its label is the CMS menus' name for the route
   where they have one, else `routeTitle`.

- **`types.ts`**: `ParentRef { id, slug, title }`; `parent?: ParentRef | null`. The guard accepts a
  document without it, and refuses one whose `parent` is not an object with a string `slug`.
- **`parentLink(api)`** (`src/lib/content/parent.ts`) is the one resolver. The server loaders call
  it and hand the result down as a prop, `parent`, only when usable: getPage (every CMS-owned page,
  the labs and the research centres), getDiscipline (the record), getFaculty (the directory document
  and each person record), getArticle and getAwards. BackNav is a client component and fetches
  nothing.
- **Parent `home`** is `/` under our own interface label, `Page.home` ("Home"; Hindi "मुखपृष्ठ", the
  word the header's home link already uses), never the CMS's "NID Home". No dot: an interface string
  (§119).
- **Pages with no fallback** (Campuses, Charter, History, Director's Message, News & Events, Our
  Themes) now show their parent on a direct visit; before, nothing.
- **The campus pages** pass `backFallback="/about/campuses"` (`CAMPUS_LAYOUT`): their `parent` is
  null, and the expected fallback ("Campuses", with a dot) needs one. Before, a direct visit showed
  nothing.
- **The main landings** (`PrimaryTemplate`) and /kmc pass neither `parent` nor a fallback: a direct
  visit still shows no back link, and no "Home" is added there.
- **A news article** keeps the fixed link it always had (A5: the boards name the parent, not the
  trail); its `derived.backNav` is now the document's parent, else News & Events as before.
  That fallback, and the fixed links Student Awards and the archive draw on the server, are named
  by the CMS menus too (`menuTitleOf`), so /hi/about/student-awards says "एनआईडी के बारे में". An event
  keeps the trail link, now with the parent before its fallback.
- **Step 3 today** (the CMS sends no usable parent): the three campuses, B.Des, the labs and Student
  Awards (`parent` null); Placements, Drawing Dialogues and Shifting Paradigms (their parents are
  `yet-to-confirm-*` sections, no route here); pages with no document (CTL, Resources, E-Resources,
  the archive). No parent is invented for them.

### The trail's label from the CMS menus

The locale layout already loads the chrome (`getSiteChrome`). `routeTitlesOf(chrome)` turns its
header menu (a section's own page under its title, each row under its label) and its footer rows
into route → label, plus `/` → `Page.home`, and the layout hands the map to `NavTrail` once, which
provides it to every `BackNav` through context. Not serialised again per page. A menu or footer
column that came from the static modules (FIXTURE) adds nothing, so there BackNav names a route from
`routeTitle`. On /hi the labels are the Hindi menu's.

### Markers

A back link has a dot only when what it shows is hard-coded: a step 3 fallback, or a trail label
from `routeTitle`. Every BackNav call site passes the same mark (`backNavMarkProp()`), and BackNav
spreads it only then: the dot is decided where the link is chosen, in the browser. The build's NAV
count cannot see the trail, so it counts a page's `backNav` only where the page has no usable
`parent` (`staticSlotsOf`'s `parent`). The `[cms]` line says `backNav←parent` under `api=`, or
`backNav(no parent)` / `backNav(parent <slug> unusable)` under `static=`.

Verification: §188.

## 187. "More in…" bands and side menus from the header menu

§139 read /study's side menu and its children's bands from the header menu, and §141 did the same
for /programmes and its children. Every other main landing's side menu and child page's band was
still the fixture's (`subPagesKey: "static"`, which found no list), so each was hard-coded and
counted under NAV. The rule (§139: a main page's side menu is its children in the header menu) now
covers the rest. The mechanisms are §139's, reused.

| Page | Side menu or band | Source |
|---|---|---|
| `/about`, `/research`, `/consulting`, `/people` | side menu | `subPagesFrom: "menu"` (replaces `subPagesKey: "static"`) |
| Charter, History, Director's Message, Campuses, News & Events | band | `siblingBandFrom: "menu"` |
| the research centres (`researchCentre()`) | band | `siblingBandFrom: "menu"` |
| IDS, Continuing Education, Outreach, NDBI | band | `siblingBandFrom: "menu"` |
| Governing Council, Senate, Staff, Alumni, Visitor, Pride of NID | band | `siblingBandFrom: "menu"` |
| News archive, Student Awards | band | About NID's menu children (`menuBand("about-nid")`) |
| CTL, Programmes › Resources | band | Programmes' menu children (`menuBand("programmes")`) |
| the three campus pages ("Other campuses") | band | the `campus` list in the `campuses` document, minus the page |
| NID Act, Annual Reports, RTI ("More in Regulatory") | band | **static**, with its dot: no menu section lists them |

- **The menu is the whole list**, in menu order, under the menu's labels; never merged with the
  fixture's. An item with no route here is dropped and logged (§139). Nothing is checked against
  the fixture's list, so links the fixture had and the menu does not go: "Ongoing Projects"
  (Consulting) and "Faculty Stalwarts" (People).
- **`menuBand(slug, exclude)`** (`menu-band.ts`) is for a page whose own document cannot give its
  band: one with no document (CTL, Resources, the archive), or one whose parent in the menu is not
  the band it needs (Student Awards: `parent` null). It reads the header menu the layout already
  loads (`getSiteChrome`, cached per render), so no request of its own; its routes are already
  derived and its unpublished pages already dropped. Without a CMS menu (FIXTURE) it returns null
  and the page keeps its fixture band.
- **The campus band** is the CMS's `campus` list (Hindi titles on /hi), read from the `campuses`
  document (`pageDocument`, cached), minus the page. The menu has two levels and cannot list them.
  The heading stays "Other campuses".
- **The heading** ("More in {parent}") is the CMS's name: the menu parent's label (`bandParent`,
  from the adapter or `menuBand`), else the document's `parent.title` (§186), else, as before, the
  back link's label. "Other campuses" and "More in Regulatory" are unchanged.
- **Markers.** A band or side menu read from the CMS is a new array, so `keptByReference` marks
  neither. A page marked whole (`"*"`, CTL) records its band as `FROM_CMS`, which `staticSlotsOf`
  leaves unmarked.
- **What stays.** The fixture bands (`sibling-bands.ts`, the fixtures' `siblingBand`) are the
  FIXTURE build's. `KEEP_UNBUILT` and `KEEP_UNBUILT_BAND` stay: in LIVE the menu-sourced lists
  already keep an unbuilt sibling as an unlinked row through `siblingBandFrom` (§139), and the sets
  still serve the FIXTURE build's fixture bands and Regulatory's static band.

Verification: §188.

## 188. The B.Des Apply button in Hindi, and the by-title rules that miss there

The B.Des rail's Apply button reads its URL from the first LINK block in the document's SPECIFIC
section titled "Apply" (`APPLY`, `linkBlockUrl`, §130). The Hindi document translates the title,
"आवेदन कैसे करें", so on /hi/programmes/bdes the section was never found and the button fell back to
the static `ADMISSIONS_URL`, with its dot (one of STATIC's content boxes).

- **Since §189** `applyUrlOf` is gone: `linkBlockUrl` finds the Apply section by its match title,
  in the page's own document, whose LINK block carries the same URL in both languages.
- **`applyUrlOf`** (`getPage.ts`) reads the section in the **English** document whatever the
  page's language: the URL is the same in both. On /en that is the page's own document; on /hi it is
  `pageDocument(slug, "en")`, the request the published index already makes, so it is cached and
  costs nothing. Every `APPLY` row reads it this way, so a Hindi title for M.Des's or PhD's "Apply"
  will not break theirs either.
- Only the button. B.Des's `apply` **section** is claimed by `textTitle: "Apply"` and still misses on
  /hi (below).

### Rules that match a section by its English title

The Hindi documents translate section titles, so a rule that names a section by its English title
finds nothing on /hi. What happens then depends on the rule: an `appendText` page still shows the
section, under its Hindi title and in CMS order (§158); otherwise the fixture slot stays static
(English, marked) or `cms-only` removes it. Found by comparing each page's `[cms]` lines in the
English and Hindi halves of a LIVE build, and each document's section titles in both languages
(16 Dec 2026). **Fixed in §189**: every rule below, and the "still English" list after it, now
matches the section's English twin by id.

| Page | Rule (`page-config.ts` unless named) | English title | Hindi document's title |
|---|---|---|---|
| /programmes/bdes | `section-bdes-apply` `textTitle` | Apply | आवेदन कैसे करें |
| /consulting/outreach | two `textTitle` | About Outreach Programmes · Design Intervention Areas | विस्तार कार्यक्रमों के बारे में · डिज़ाइन हस्तक्षेप के प्रमुख क्षेत्र |
| /people/visitor | `textTitle` | Smt. Droupadi Murmu | श्रीमती द्रौपदी मुर्मु |
| /kmc | six `textTitle` | Quick Links · Design Classic Collection · Services · KMC Database · E-Resources · Guidelines | क्विक लिंक · डिज़ाइन क्लासिक संग्रह · सेवाएँ · केएमसी डेटाबेस · ई-संसाधन · दिशा-निर्देश |
| /study/life-at-nid | six `textTitle` | Hostel · Dining · Guest House · Health Care · Counselling · Extracurricular Activities | छात्रावास · भोजन व्यवस्था · अतिथि गृह · स्वास्थ्य देखभाल · परामर्श सेवाएँ · पाठ्येतर गतिविधियाँ |
| /programmes/international | `textTitle` | How We Collaborate | सहयोग के स्वरूप |
| /regulatory/nid-act | `textTitle` | Documents | संबंधित अधिनियम एवं दस्तावेज |

**Still English in the Hindi document, so they match today and break the day it is translated:**
Home's `SECTION_SOURCES` ("Position Statement", "NID Film", `getHome.ts`); KMC's "Books List" and
"Recommended Books" (`home-adapters.ts`, §134); People's `introTitle` "About"; Research's
`bodyTitle` "About"; Consulting's `contactsTo: "sections"` (a contact's label must equal a section
title); Director's Message's `referencesTitle` "Director"; Alumni's `requireTitle` "Notable Alumni".
A stable key on sections (AL4) would retire all of them; until then the English document is the
fallback this section uses.

### Verification of §186–§188 (16 Dec 2026)

`npx tsc --noEmit` and `npm run lint` clean. LIVE builds on this Mac (Hindi on) against the CMS of
the hour; every `[locale]` route `●`, `/api/revalidate` the one `ƒ`. Three LIVE builds before these
failed on www.nid.edu, not on code: a media HEAD that took 13–30 s against the 10 s timeout
(`MEDIA CHECK FAILED`, a different PDF each time). The build was rerun once nid.edu answered in
under 5 s, and the timeout was left alone.

| | `main` (d649b5d) | this branch |
|---|---|---|
| STATIC | 39 content boxes on 20 pages | **38 on 19** (/hi/programmes/bdes's Apply button, §188) |
| NAV | 228 on 182 pages | **48 on 37** |
| GATE | 97 links on 185 pages | **85** (Consulting's "Ongoing Projects" ×5 and People's "Faculty Stalwarts" ×7 left with the fixture lists) |
| REMOVED | 55 units on 24 pages | 55 on 24 |

The summary keeps the **last** report per path, so a page whose English and Hindi differ (/kmc,
Visitor, Life at NID) counts whichever language a worker finished last: a rebuild of the same tree
read REMOVED 51 and NAV 49, with identical `removed in LIVE` log lines. That is `build-summary.mjs`'s
behaviour, not a change in content.

**What NAV still counts** (a page's hard-coded navigation, server side): the back link where the
page has no usable `parent` (the three campuses, B.Des, Placements, the 18 labs, Resources, CTL,
E-Resources, the archive, Student Awards, Drawing Dialogues, Shifting Paradigms); Regulatory's
band (NID Act, Annual Reports, RTI); and unchanged, the structure links on the Sitemap, RTI, News &
Events' archive row, and the column links on Programmes, FDP, Gandhinagar and Life at NID.

**Browser** (`NEXT_PUBLIC_STATIC_MARKERS=on`, `next start`, Playwright, a fresh context per case,
/en and /hi, 1440 and 390). Back links: Charter direct "About NID" (/hi "एनआईडी के बारे में"), from
History "History" (/hi "एनआईडी का इतिहास"), from Home "Home" (/hi "मुखपृष्ठ"), from Careers
"Careers"; Director's Message "About NID"; Pride of NID "People"; Careers "Home"; a news article
and an event "News & Events"; a faculty member "Faculty"; Graphic Design "Master of Design
(M.Des.)"; Campuses "About NID"; all without a dot. With a dot (step 3): Ahmedabad "Campuses"
(/hi "परिसर"), B.Des "Programmes", Placements "Home", Student Awards "About NID" (/hi "एनआईडी के बारे
में"), the archive "News & Events". /about and /kmc: no back link. Every page in §187's table: the
list is the CMS menu's (or the campus list), in its order and under its labels in both languages,
with no dot except Regulatory's; all 74 links answer 200. /hi/programmes/bdes: Apply goes to the
CMS's URL, no dot. `npm run verify:a11y` (FIXTURE): one `<h1>` on 197 pages, no heading skips, one contentinfo on 194, no clamp hiding a line, the panel 27 of 27.

## 189. By-title rules match a Hindi section through its English twin

§188's table: a rule that names a section by its English title ("Apply", "Hostel") found nothing
on /hi, because the Hindi documents translate section titles. On Life at NID all six sections,
B.Des's Apply and NID Act's Documents were removed; Outreach, Visitor, KMC and International showed
theirs through `appendText` (§130), in CMS order under the board's slots rather than in them.

**A section keeps its `id` in every language** (checked 16 Dec 2026 on nine documents: KMC,
Consulting, B.Des, a faculty record, two discipline records and others). So on a non-English page
each section carries the title of its English twin as a **match title**, and every by-title lookup
reads that; everything shown reads the section's own title.

- **One place.** `withMatchTitles(api, english, where)` (`match-titles.ts`) returns the document
  with `matchTitle` set on each section from the English document, by id (a new object: the
  cached response is never written to). `matchTitle(s)` / `hasMatchTitle(s, wanted)` are the only
  ways a rule reads a title. `matchTitle` is a front-end field on types.ts's `Section`, never sent
  by the API.
- **What reads it**: in page-adapter.ts `textTitle`, `introTitle` and the intro's "claimed" set,
  `bodyTitle`, `referencesTitle` (and `referencedSlugs`), `requireTitle`, the afterIntro check;
  `contactsTo: "sections"`; `linkBlockUrl` (the Apply button); Home's `SECTION_SOURCES` ("Position
  Statement", "NID Film"); the KMC shelf's "Books List" and "Recommended Books"
  (`home-adapters.ts`); a discipline record's "About"/"Overview" (`getDiscipline.ts`); a faculty
  record's "Responsibilities" (`getFaculty.ts`). The site menu's "lacks" diagnostic
  (`getSiteChrome.ts`) compares menu labels, not sections, and is left as it is.
- **`contactsTo: "sections"`** compares a contact's label with a section title, and the CMS
  translates labels with titles (KMC's are Hindi on /hi). A label now matches the section's shown
  title or its English match title, so either side in either language finds its section.
- **No new requests.** The English document is one the build already makes: `pageDocument(slug,
  "en")` (the published index's) for a CMS-owned page; the English page's own `cmsFetch` for a lab,
  Home's document, a discipline or a faculty record (shared through the build's cache).
  DOCUMENTS: 626 before and after. On /en `withMatchTitles` returns the document untouched and
  never asks for a second one.
- **A Hindi section with no English twin** keeps its own title for matching, logged
  `[cms] <page>: no English twin for section <id> "<title>"`; with no English document at all, every
  section does (`no English document`). Neither happened on 16 Dec.
- **No English heading over Hindi text.** A section a rule feeds is titled by the document
  (`cmsTitle`), so /hi shows the Hindi title. The one rule that shows the board's heading instead
  (`keepTitle`, /research's centre list) now does so only where the section is not translated (its
  match title equals its own); over a translated section the document's title shows. Today
  /research's Hindi titles are English, so nothing changes there.
- `applyUrlOf` (§188) is gone: the Apply section is found by match title in the page's own
  document, and its LINK block's URL is the same in both languages.

### What changed on /hi (16 Dec, `[cms]` lines of the /hi renders before and after)

| Page | Before | After |
|---|---|---|
| /study/life-at-nid | the six sections removed | Hostel, Dining, Guest House, Health Care, Counselling, Extracurricular in their slots, Hindi titles, images; the Hostel section's two links are left out exactly as on /en |
| /programmes/bdes | "Apply" removed, the Hindi section unused | the Apply section, Hindi title, its button |
| /regulatory/nid-act | "Documents" removed, the Hindi section unused | Documents, 8 links, Hindi title |
| /kmc | six sections appended in CMS order after About | the six in their board slots, as /en |
| /consulting/outreach | two sections appended | the two in their slots |
| /people/visitor | "Smt. Droupadi Murmu" appended | in the Life slot |
| /programmes/international | "How We Collaborate" appended | in the Collaboration Models slot |

REMOVED 51 → 40 units, on 24 → 20 pages (a summary that keeps one language per page, §188: the
`[cms]` lines above are the per-language record).

## 190. A slow nid.edu no longer fails the build

`fileServes` (media.ts) HEADs every linked file once per build. Since §89 a "first-party" host
(www.nid.edu, nid.edu and the CMS media hosts) that gave no usable answer failed a LIVE build.
On 16 Dec 2026 www.nid.edu took 13–30 s to answer a HEAD, past the 10 s timeout, and three builds
in a row failed on a different nid.edu PDF each time. Vercel's deploys run the same check.

- **Only the CMS media hosts are strict** (`strictHost`, `mediaHosts()`): the CMS serves the
  images and files its documents name, and an image that exists must never be quietly dropped
  (§70). A hang, a 5xx or a 429 left after the retries there still fails the build, naming the URL.
- **www.nid.edu and nid.edu follow the outside-host rule** (§89): no answer, a 5xx, a 403, a 429
  keeps the link, logged `[cms] HEAD <url>: unchecked (<reason>) — not a CMS media host, the link
  is kept`, and the summary's MEDIA line counts them: `n unchecked (no usable answer from a host
  outside the CMS, kept)`. A real 404 or 410 still drops the link and lists it as missing.
- **The 10 s timeout and the three attempts stay**: a hang costs about 36 s per file (once per
  build, shared by every page that links it), never a wrong answer.
- §89 and the developer manual's troubleshooting table say so.

### Verification (16 Dec 2026)

The real check under real LIVE builds, with a preload (scratch, not committed) that sent the media
HEADs for chosen hosts to a local server that never answers, except a 404 for one path:

| Stand-in | Build | Result |
|---|---|---|
| www.nid.edu and nid.edu never answer; one nid.edu PDF answers 404 | exit 0 | 38 nid.edu files asked; 37 kept, `unchecked (no response in 10s, 3 attempts)`; MEDIA `74 files checked, 1 missing, 38 unchecked` (the 38th unchecked is admissions.nid.edu's FAQ, as before); the 404 PDF is gone from /regulatory/annual-reports and listed as missing, a hung PDF on the same page is still linked |
| the CMS media host (nidapi.smartdiner.co) never answers | exit 1 | `MEDIA CHECK FAILED — https://nidapi.smartdiner.co/media/ids-clients-list.pdf: no response in 10s, 3 attempts`, on /en/consulting |

The CMS's API requests use `fetch`, not `node:https`, so the stand-in only ever touched the file
checks.


### Verification of §189 and §190 together (16 Dec 2026)

`npx tsc --noEmit` and `npm run lint` clean. LIVE builds with Hindi on, 13:45 (`origin/main`,
03da71e) and 14:01 (this branch): both exit 0, every `[locale]` route `●`, `/api/revalidate` the one
`ƒ`.

| | before | after |
|---|---|---|
| PAGES · DOCUMENTS | 376 · 626 | 376 · 626 (no request added) |
| STATIC | 38 on 19 pages | 38 on 19 |
| NAV | 49 on 38 pages | 49 on 38 |
| GATE | 85 on 184 pages | 85 on 184 |
| REMOVED | 51 on 24 pages | 40 on 20 (the /hi sections of §189's table) |
| MEDIA | 74 checked, 1 missing, 1 unchecked | the same (nid.edu answered in time) |

- **/en did not change.** All 188 English pages of the two builds compared with scripts removed:
  every `<body>` (elements, attributes, text) and every `<head>`'s title, meta and alternate links
  identical. The raw files differ only in what differs between any two builds: chunk hashes, the
  `crossorigin` attribute on script tags, `<head>` order and where the RSC payload is split into
  chunks. The English `[cms]` log lines are identical; only /hi lines changed (§189's table).
- **/hi, §188's seven pages** (Playwright, 1440): /en and /hi show the same section headings in
  the same order and in the same grid cells (same tag, left edge and width), the Hindi titles on
  /hi. Home on /hi: the statement (the `<h1>`) and the film (`home-nid-film.mp4`) still show.
- `npm run verify:a11y` (FIXTURE): one `<h1>` on 197 pages, no heading skips, one contentinfo on 194, no clamp hiding a line, the panel 27 of 27.

## 191. An editor's save shows on the first load

**Replaced by §210 (23 Dec 2026):** the markers that reached most pages are gone; every tag is `"max"`,
only the edited record's own page is expired, through a marker no other page reads, and the webhook
opens the pages that show the change.

**Decided 16 Dec 2026 (Sohrab)**, the day before launch: NID's editors changed the Director's photo
and the Faculty page kept the old one. The production log shows the backend's webhook arriving and
accepted (11 calls in 30 minutes), so the fault was here, twice:

1. **The pages that show a record's card were not refreshed.** `{"event":"update","slug":"rajiv-jassal",
   "contentType":"person"}` revalidated `cms:doc:rajiv-jassal` and `cms:type:person`. The Faculty page
   reads the photo from the `faculty` document, which carries neither. So do Senate, Staff, Director's
   Message, the discipline pages and the person's own page (its portrait is the directory's).
2. **`"max"` serves the old page once more** (§133 chose it, so that no visitor waits on a failing CMS).

### What changed

- **One tag on every page document, `cms:pages`** (and on the `faculty` document). Any page can show
  another record's card, so every `update` and `status` refreshes them all: one small request per page,
  on its next visit. Record documents (disciplines, awards) carry `cms:cards:<type>` instead.
- **Marker entries (`nowTags`, cms-tags.ts).** Content tags are still only marked stale. Beside each
  response `cmsCached` reads an empty entry tagged `cms:now:…`, and the webhook expires that. The page
  renders again on its next visit, the stale response is refetched, and **if that fails the stored copy
  is used**.
- `dynamicParams = true` on `/people/faculty/by/[view]` and `/research/[slug]`, with the 404 in the page.

### Rejected, measured on Next 16.3.2

| | First load after the event | CMS fails before that load |
|---|---|---|
| `revalidateTag(tag, "max")` (§133) | old | the last good page |
| `revalidateTag(tag, { expire: 0 })` on the content | new | **500 until the CMS is back** |
| content `"max"`, marker `{ expire: 0 }` (shipped) | new | the last good page |

With `dynamicParams = false`, an expired page answers **404** (`NoFallbackError`) instead of rendering.

**Also rejected: a lookup of which page shows which record.** The first version, live for an hour on
16 Dec, kept that in the published index and had the webhook read it. On Vercel the webhook never found
the stored entry (`unstable_cache`'s key holds the function's source, which probably differs between
bundles), refetched 60 documents, gave up after 1.5s and skipped Faculty and Senate. It passed locally
only because the test CMS answered at once: **test this with a slow CMS.**

### Known

- Markers for documents share 32 buckets, so a save may re-render a few unrelated pages once.
- A person's event refetches every discipline record, 12 at a time (RUNTIME_MAX_IN_FLIGHT; 4 took 14.5s),
  so the first load of the Faculty page after it takes longer than the others.
- A changed title reaches menus and links on other pages with the 300s timer.
- `npm run verify:a11y` was not run for this change: no markup changed.

## 192. Young Designers is the microsite

**Decided 16 Dec 2026 (Sohrab).** Young Designers is published at `https://youngdesigners.nid.edu/`,
so this site's page `/study/young-designers` (§74, §76) is gone, in both languages, and every link
to it opens the microsite in a new tab. The address is declared once, `YOUNG_DESIGNERS_URL` in
`src/lib/external-sites.ts`.

**Other branches:** `feat/resources-ctl-eresources` and anything else written before this lands must
renumber its STAGE-0-NOTES sections from §193.

- **Removed:** the route, its fixture, its `PAGE_CONFIG` entry, `PAGE_ID.youngDesigners` and its
  `PATH`, the `young-designers` row of `PATH_BY_CMS_SLUG`, and the `BUILT_ROUTES` entry.
- **Redirects:** `/study/young-designers` and `/:locale/study/young-designers` (every built locale)
  307 to the microsite, from `offSiteRedirects` in next.config.ts. Temporary, so no browser keeps it.
  `verify-redirects.mjs` used to skip an off-site destination unseen; it now fails the build on one,
  except a destination it names, read from external-sites.ts's text: only this address.
- **The CMS menu and footer.** A NavItem has no URL field, so the `young-designers` record is mapped
  to the address by slug (`EXTERNAL_BY_CMS_SLUG`), read ahead of `pathOfCmsSlug()` by `getSiteChrome`
  (header menu, footer), page-adapter's `menuLinks` (the Study at NID rail, "More in Study at NID"),
  a LINK block naming the record, and a detail entry. **The record must stay published**: the menu's
  and footer's items point at it. Its document is never fetched. Nothing else in the CMS references
  it today (checked 16 Dec: every document `PATH_BY_CMS_SLUG` and `PAGE_CONFIG` name).
- **The external-link treatment the site already has:** `SiteLink external`, a plain `<a>` with
  `target="_blank" rel="noopener noreferrer"`, the Alpavirama row's. The menu row and footer row carry
  `external`; a rail or band row (`{label, href}`, the content model's shape, with no such field) is
  external when its href is absolute (`isOffSite`, LinkStack). The route gate passes an absolute href
  in a rail or band, as it does an external Link; a back link's trail never names it.
- **Home's card** keeps its look, hover and whole-card target: the title is a `SiteLink external`
  stretched over the tile, and the touch-only arrow (`TileArrowRow`) is the same link. `gateHome`
  passes an external `href`.
- **Fixtures:** the FIXTURE menu and footer rows, `/study`'s rail (so every Study child's band), and
  the convocation article's "Young Designers 2026" link (`targetType: "external"`).
- **Not changed:** `design/tokens/sitemap.json` still lists `/study/young-designers` (the design's
  architecture; no code reads its paths). There is no `sitemap.xml` route, so there is nothing to
  remove from one. A CMS **card** (a Page stub in a cards section) has no field for an off-site
  address; none lists the record, and one that did would drop with a `no path` note.
- **Checked 16 Dec** on a LIVE build with Hindi (exit 0, every `[locale]` route ● or ○), `next start`,
  1440 and 390, `/en` and `/hi`: a click on the card's photo or its corner, and Tab + Enter on its
  title, open the microsite in a new tab and leave the page where it was; the arrow shows on a phone.
  The header menu, the footer, `/study`, `/study/admission` and the Sitemap each carry one new-tab
  link to it; the three old addresses answer 307 to it; no built HTML links `/study/young-designers`.
  `verify:a11y` not run: no heading or layout changed.

## 193. KMC's e-Resources from the CMS

`/kmc/e-resources` was fixture-only (§125): eight boxes static and marked, on §127's "Waiting for a
CMS source". The CMS now publishes it as a `static` document under a **temporary slug**,
`yet-to-confirm-kmc-e-resources` (read 16 Dec 2026, 16:10): title "e-Resources", no heroText, no
hero, no contacts, no `facts`, `parent` Knowledge Management Centre, and eight SPECIFIC sections:
E - Databases 9 LINK blocks, E - Books (Access Available) 12, E-Journals (Individual Subscribed
Title) 56, Free E-Books 5, Free E-Journals 5, Free Thesis 1, "Copyright and Licensing
Restrictions" 3 TEXT blocks, and Guides, 2 LINK blocks to PDFs in CMS media. The Hindi document is
the English one (`hasTranslation` false).

- **`PATH_BY_CMS_SLUG`** maps the slug to `/kmc/e-resources` and a **`PAGE_CONFIG`** entry makes the
  page CMS-owned. Slugs cannot be edited in the CMS, so when NID publishes the record under a final
  slug both places change; the comment on each says so, as NDBI's (§184).
- **No rule names a section.** The KMC staff will add and rename sections in the CMS, so the page
  is shaped by what each section holds, not by its title: **`body: "cms"`**, new on
  `PageMergeConfig` (page-adapter.ts). The page body is the document's sections, every one, in CMS
  order under its own title, and nothing of the fixture's board, which is the FIXTURE build's only.
  A SPECIFIC section of LINK blocks alone is a `links` section, its blocks the rows (the documents
  rule's `linkBlocks`, §76); any other SPECIFIC section is a `text` section, TEXT the body and LINK
  blocks its links (appendText's rule, §130). Ids are `section-cms-<api section id>`; a section with
  no title is logged and left out (its title is column 1 of its first row). Nothing of the board
  being drawn, `cms-only.ts` has nothing to remove, so REMOVED does not count the fixture's
  sections the document replaced.
- **Every links section is two-up.** The route's six hard-coded ids are gone: `twoUpLinks` now also
  takes `true`, every links section on the page (SecondaryTemplate). The copyright text shows
  whole: no clamp is named.
- **No standfirst** (`intro: "static"`). The default, the first TEXT block of the first SPECIFIC
  section, would be the copyright section's first paragraph.
- **The back link** is the document's `parent`, KMC (§186): no dot. **The header menu** (LIVE, the
  CMS's) now lists e-Resources under Knowledge Management Centre, after Services: its item had been
  dropped for want of a route for its slug. Design Classics Collection, KMC Database and Services
  are still `yet-to-confirm-*` slugs with no route here, and stay dropped (§129).
- **What changes against the fixture**, all the CMS's: the title "e-Resources" (was "E-Resources");
  the Guides section, whose two files serve from CMS media (the fixture holds nid.edu's two dead
  PDFs back, `KMC_E_RESOURCES_AWAITING_FILES`, §125); the fixture's SEO title and description are
  not shown (`removed in LIVE — SEO title · SEO description`: none sent, so the metadata falls back
  to the CMS title).
- The fixture's header no longer says fixture-only, nor does `/kmc`'s (CMS-owned since §130).

## 194. Centre for Teaching and Learning from the CMS

`/programmes/ctl` was the first fixture-only page (§103): three boxes static and marked (title,
standfirst, About). The CMS now publishes `centre-for-teaching-and-learning` (CTL1, read 16 Dec
2026, 16:10): title "Centre for Teaching and Learning", a heroText (nid.edu's first paragraph,
the fixture's standfirst word for word), one SPECIFIC "About" of three TEXT blocks (¶2–¶4), the
two contacts (EMAIL `teachinglearning@nid.edu`, PHONE `+91 79 2662 9500`), no hero, no `facts`,
`parent` null. The Hindi document is the English one.

- **`PATH_BY_CMS_SLUG`** maps the slug, and the **`PAGE_CONFIG`** entry is §103's heroText shape
  plus `appendText`: `intro: "heroText"`, `sections: { "section-ctl-about": { textTitle: "About" } }`.
  About is whole, clamped at eight lines by the route as before; a titled section the editors add
  shows after it in CMS order. The contacts are the page's, in About's column 4, as before.
- **The band** stays the Programmes menu section's rows (`MENU_BAND`, `menuBand("programmes")`,
  §187): CTL is not in the header menu yet (CTL2), so its own document cannot place it. **The back
  link** is the route's fallback, Programmes, until the document sends a `parent`.
- **What LIVE no longer shows:** the fixture's SEO title (`removed in LIVE — SEO title`; the
  metadata falls back to the CMS title and standfirst). The words are the fixture's, block for
  block, so the fixture keeps its shape: FIXTURE and LIVE stay alike (§103).
- The comments that called CTL fixture-only or "the first page with no CMS document" (the route,
  the fixture, getPage, menu-band.ts, sibling-bands.ts) and the developer manual's R1j example are
  updated. With E-Resources (§193) and CTL gone from it, §127's fixture-only list is empty.

## 195. Resources from the CMS: its lab lists are the groups, everywhere

`/programmes/resources` had no document (§104): its title, standfirst and five group headings were
static and marked (seven boxes), and nid.edu's grouping was `LAB_GROUPS` in `resources.ts`, read by
the landing, every lab's band and heading, and the Sitemap. The CMS now publishes `resources` (RS3,
read 16 Dec 2026, 16:10): title "Resources", a heroText (nid.edu's intro, the fixture's word for
word), no hero, no contacts, no `facts`, `parent` null, and five STRUCTURED CURATED sections of
`lab_and_facilities` items: Communication Design 3, Industrial Design 6, IT Integrated 2, "Textile,
Apparel, Lifestyle & Accessory Design" 3, Other Resources 4. They are `LAB_GROUPS`' groups, labs and
order exactly. Neither withheld seed (`photography-studio`, `wood-workshop`) is in a list. The Hindi
document is the English one.

- **The landing** (`PATH_BY_CMS_SLUG`, `PAGE_CONFIG`): `intro: "heroText"` and `body: "cms"`
  (§193), which now also takes a STRUCTURED section: a `links` section of its items that route,
  each under its CMS title (`cmsItemLinks`, page-adapter.ts). A lab item links by its slug
  (`labPageId`), any other item by its route in `PATH_BY_CMS_SLUG`; an item with neither is dropped
  and logged. Any number of lists, in CMS order under the CMS's titles: no title or id is named in
  code. The route passes `twoUpLinks` (every links section two-up) for the six hard-coded ids it
  had. The route gate applies as before: `labIndex()` registers the labs that build (the CMS list
  less `WITHHELD_LABS`), and a row to any other lab is withheld.
- **The groups everywhere else** come from the same document, read once per render through
  `pageDocument` (`groups` in getResources.ts, a `renderMemo` over client.ts's cached fetch, so
  every render records the document's tag and its webhook refreshes the landing, every lab and the
  Sitemap together). A lab's band is the other labs of the first list that names it, in CMS order,
  and its heading ("More in Industrial Design") that list's title, returned as getPage's
  `bandParent`; the lab route's `siblingParent={labGroupOf(slug).title}` is gone. The Sitemap's lab
  order (`labsInGroupOrder`) is the lists' order, each lab once.
- **A lab in no list** still builds (the lab list decides that, not the document), gets **no
  band**, and is logged: `[cms] <path>: in no lab list of the resources document, so no band`. No
  group is invented, and Other Resources is no longer a catch-all. The Sitemap still names it,
  after the listed labs, in the lab list's order: it has a page. An unpublished `resources` means
  no lists: the landing is a 404 (§127) and every lab builds with no band.
- **`LAB_GROUPS` moved to `fixtures/resources.ts`** with its `LabGroup` type, `FACULTY_LABEL`, and
  the faculty names, and serves the FIXTURE build only (`groups` returns it when there is no CMS);
  `DEFAULT_LAB_GROUP` and `labGroupOf` are gone. `resources.ts` keeps the routes, `WITHHELD_LABS`,
  `LEGACY_LAB_IDS`, `REFUSED_LAB_HEROES`, and gains `RESOURCES_SLUG` and `LAB_CONTENT_TYPE`. The
  labs' Faculty row still reads the fixture's list, by slug, in both builds: it is the next task.
- **What LIVE no longer shows:** the fixture's SEO title (`removed in LIVE — SEO title`). The words,
  lists and labs are the fixture's, in its order.
- The band of Resources itself stays the Programmes menu section's rows (`MENU_BAND`, §187): the
  page is not in the header menu (RS7).

## 196. The labs' Faculty row is the document's `facts` in LIVE

Fourteen labs (every one in a design faculty's group; Other Resources has none) showed a key-info
row "Faculty" with the faculty's name, added by `withLabParts` from `LAB_GROUPS` and marked static
(`keyInfo:Faculty`, 14 boxes on §127's list). It was the last fact row with no CMS source: a
CMS-owned page's fact rows have been its document's `facts` since §137, and the lab documents
always went through that rule (`namedContacts: "nameRow"`: key info is `[...facts, ...names]`).

- **LIVE adds no Faculty row.** A lab's key info is its document's `facts`, in CMS order, then its
  named contacts' names (§104). An editor adds "Faculty" as a fact on each lab; until then a LIVE
  lab shows **no Faculty row**, and nothing stands in for it: no fallback to the fixture's list,
  the group's title, or anything else (§127). `facts` is `[]` on all 18 labs today (16 Dec 2026),
  so every LIVE lab loses the row until the CMS sends it.
- **FIXTURE keeps the row**, from the fixture's `LAB_GROUPS` (`cmsMode() === "fixture"`), marked
  whole with the page as before. That is the last read of `LAB_GROUPS`, and it is the FIXTURE
  build's: a LIVE build reads none.
- **Checked with a stubbed response** (16 Dec 2026): a scratch proxy in front of the CMS gave
  `design-vision-centre` the fact `{ label: "Faculty", value: "Industrial Design (stub)" }`, and a
  `next dev` against it rendered "Faculty · Industrial Design (stub)" first in the key info, above
  "Lab contact · Mr. Paresh Soni", logged `keyInfo←facts(1)`; Physical Computing Lab, with no
  facts, showed no Faculty row. The proxy is gone; it was a scratch file.
- The comments that called the Faculty row static or "the CMS does not send" (cms-only.ts,
  page-adapter.ts's `namedContacts`, getResources.ts) and the developer manual's STATIC list and
  Add-a-lab recipe are updated. With E-Resources (§193), CTL (§194), Resources (§195) and the
  Faculty rows gone from §127's list, STATIC in a LIVE build is Home's four tiles and the Director's
  Message's two pull quotes: 6.

## 197. Home's "Study at NID" and the Charter's images from the CMS

**Decided 16 Dec 2026 (Sohrab)**, from NID's editors the day before launch.

- **The "Study at NID" tile** was four fixed rows (B.DES, M.DES, PH.D, FDP), which no CMS edit could
  change: NID had renamed B.Des to "Integrated Masters" and Home still said B.DES. Its rows are now the
  `programme` records in the Programmes page's "Programmes" list, in that list's order (`studyFrom`,
  home-adapters.ts). Name: the record's title. Line under it: its first two facts (Duration, Campus),
  leaving out "Content need to be provided or added by NID". FDP and the other static pages in the
  list are not degrees and are not shown, as NID asked. **Since §202** the rows' names and order come
  from Home's own "Study at NID" section when it has one; this list is the fallback.
- **The Charter's "Mandate" and "Mission, Vision, Values"** draw the IMAGE block the CMS sends
  (`sectionImages`, §77). They were logged and dropped. Both boards draw one.

## 198. A LIVE server goes easy on a CMS that is not answering

On 16 Dec 2026, 20:06, NID had replaced about 45 portraits in an hour and the last three did not
reach the Faculty page. The CMS took 7-15s to answer anything, and the production log was one line
over and over: `no response in 10s; serving the last good page`, for the published index's documents,
on every page being refreshed. Some refreshes ran into Vercel's 300s limit. The site was not the only
load, but it kept the CMS down:

- The published index asks for all 60 page documents, went stale every 300s, and every page waits on
  it. Until one refresh succeeded, **each** page refreshing started its own 60 requests.
- A failed refresh is not stored, so the next visit asked for everything again.

Now, in `client.ts` on a LIVE server only (a build still asks until it has every answer):

- **The published index stays fresh for 30 minutes** (`INDEX_SECONDS`). The webhook's `status` event
  still refreshes it at once. This also takes 60 requests out of the first load after a save.
- **One request per URL** for pages refreshing within 2s of each other. Not longer: an older request
  may have been answered before the save.
- **After 3 timeouts in a row, no request for 30s.** Pages keep their stored copies, and a queue built
  up before the rest empties at once. State is per server process.

A save made while the CMS is not answering shows once it answers again, on the first visit after
`CMS_REVALIDATE_SECONDS`, as before.

## 199. A faculty member's own hero shows on their page

§83 left the member pages with no hero because no record had a usable one, though the 1440 board
draws one. On 16 Dec 2026 NID added a campus photo to Jitendra Singh Rajput's record, and the site
ignored it. Asked for by NID (Navin Parikh).

- **`getFacultyMember` reads the person record's `hero`** (the request it already made), and
  `PageHero` draws the first image in columns 2-4, beside the portrait and key info, at every other
  secondary page's crop.
- **Skipped, and logged:** a video, and an image with no alt text. There is no fallback to the
  person's name: the photo may be a place. That also keeps out the Director's
  `director-placeholder-hero.jpg` (§83).
- **No hero, no box:** `heroPlaceholder` stays `false`, so a member without one is the page it was.
- **Two of the four usable heroes are photos of the person** (Anju Pawar, P. Rama Krishna Rao, 3:2).
  The 2.2:1 desktop crop cuts their heads at the centre, so the editor sets the photo's position in
  the CMS; `TileImage` follows the focal point (§140).
- Only the person's own page changes. Cards, Staff and Senate read the thumbnail.

## 200. The campus pages' section photos and discipline links

Asked for by NID (Ravi, 16 Dec 2026): photos added to the campus pages' sections did not show, and the
disciplines were not clickable.

- **`sectionImages: true` on the three campus pages.** Their boards draw a photograph in both text
  sections, and the flat boxes stood in while the CMS had none. It now sends one per section.
  Gandhinagar's Workshops still carries `placeholder-image-needed-from-nid.png`, refused by id
  (`rejectMedia`), so the box stays until NID uploads a photo.
- **A discipline card links its page.** The cards were unlinked because no discipline had a page when
  they were written (§57); the pages came with §72. `pagePath` derives the route from the record's slug
  (`textile-design-mdes` is `/programmes/mdes/textile-design`), and the gate still decides: a record with
  no `-bdes`/`-mdes` suffix, or whose page is not built, is an unlinked card.

## 201. Every section photo an editor adds shows, on every page

Asked for by NID (16 Dec 2026): after the charter (§197) and the three campus pages (§200), the Campuses
page's photos did not show either. Section images were opted in page by page (§77), so each new one
vanished with only a log line.

- **`sectionImages` is on by default** (`false` turns it off for a page). A text section draws its first
  IMAGE block, and no fixture image stands in for a missing one.
- **Every other photo follows the section it came in**, as an untitled section of its own: a second photo,
  and one in a cards, links or sliced section. A photo in the standfirst's own section (Programmes, B.Des,
  M.Des) opens the page, under the standfirst. One in a section the page does not show is logged.
- **Discipline pages** (getDiscipline.ts) do the same: "About"'s photos open the page, others close it.
- **"Image needed to be added by NID" is never shown** (`toMediaAsset`, by file name or alt text). It is a
  note to editors, and was public on Admission, Life at NID and NDBI. This reverses §131's "shown as sent".
- **`SHOW_IMAGE_PLACEHOLDERS` is off**, as its comment asked for at launch: the Study pages and the research
  centres have no empty boxes.

A scan of 128 documents found real photos missing on Campuses (3), Programmes, B.Des, M.Des, Natural
Fiber, Handloom and Railway (2). Still refused: an image with no alt text (the September documents' stand-ins).
Still not shown: a hero's second and later images, since the slider is not built.

## 202. Home's "Study at NID" rows are named in the Home document

**Decided 16 Dec 2026 (Sohrab)**, from NID (Ravi): the tile reads **Integrated Masters**, **M.Des**,
**PhD in Design**, while the programme pages, the Programmes list and the menu keep the full titles
("Professional Education Master of Design (Integrated Pathway)"…). §197's rows were the record
titles, so the tile needed names of its own, and an editor sets them.

- **Source:** a SPECIFIC section titled "Study at NID" on the CMS Home document (`SECTION_SOURCES`,
  getHome.ts), added 16 Dec 2026 with three LINK blocks. Each block's `text` is the row's name and
  its `referencedItem` the programme; the rows follow the blocks' order (`studyRowsFromSection`,
  home-adapters.ts). On /hi the section is found through its English title (§189) and the names are
  its Hindi labels; a label with no Hindi comes back in English, as the CMS sends it.
- **The line under each name** is unchanged: the linked programme's first two facts, Duration and
  Campus, without the editors' placeholder (§197). Each shown programme's record is fetched once,
  through `pageDocument`, the programme page's own request.
- **A block with no label, or whose page has no route,** is skipped with a note in Home's log line,
  never an empty row. A section with no usable block, or no such section, leaves the rows to the
  Programmes page's list (§197), logged as `Programmes list`. The route gate still withholds a link
  to a page that does not build.
- The section is a source now, so it is no longer logged as unused. No fixture or static name stands
  in, in LIVE: the tile stays CMS-fed and unmarked (STATIC unchanged).

## 203. On a phone, the disc's sheen follows the tilt

**Asked for 15 Dec 2026** by the design owner: on a phone, the Institute of National Importance
disc's shine (§172) should answer the angle the phone is held at. The first crossing is unchanged;
after it, `Sheen` listens for `deviceorientation` and the band follows the tilt.

- **Lit by a change of angle, unlit at rest.** The band's place and strength come from the tilt
  away from a resting angle, and the resting angle follows the way the phone is held, with a 4s
  time constant. Tilt, and the light slides that way and brightens; hold still, at any angle, and
  within a few seconds it fades. A band parked at a fixed angle would sit behind the heading for
  as long as the phone was held that way; this way nothing has to know how anyone holds a phone.
- **The mapping.** Left–right tilt counts fully and toward–away half, so either moves the light,
  along the one axis the band travels. 24° from rest carries it from the centre to off the edge;
  it is unlit under 2° and at the crossing's full strength by 10° (a smoothstep between), and it
  eases toward each reading with a 90ms time constant against sensor noise. In landscape the two
  browser angles trade places. A reading more than 45° from rest (a flip, or the angles wrapping
  as the phone passes upright) is a new rest, not a tilt.
- **Where it runs.** Wherever the browser sends readings with angles in them: Chrome and Firefox on
  Android, over HTTPS (the API needs a secure context; `localhost` counts, a phone on the Mac's
  LAN address does not). Nothing is asked for. **iPhone and iPad send none** until the visitor
  grants motion access through `DeviceOrientationEvent.requestPermission()`, which needs a tap and
  shows a system prompt; the site does not ask, so there the crossing is all there is, as on a
  desktop (decided, below).
- **How.** `Sheen` sets `data-tilt` on the first real reading and writes two properties on the
  span, `--nid-sheen-x` (−1 to 1) and `--nid-sheen-glow` (0 to 1); `.nid-sheen[data-tilt]::before`
  turns them into `translateX(x × 100%)` and opacity. The crossing's `both` fill would outrank that
  transform, so the rule sets `animation: none`; the switch happens at the band's unlit centre,
  after the crossing has ended, so nothing jumps. The easing runs per animation frame, not per
  reading, so the light fades even where a still phone stops sending readings, and the loop stops
  once the band is unlit. It listens only while the disc is on screen and resets when it leaves.
- **Reduced motion.** Nothing: the crossing never runs, so the tilt never starts, `Sheen` ignores
  readings while the preference is set, and the tilt rule is inside
  `@media (prefers-reduced-motion: no-preference)`. Not a hover state (CLAUDE.md's no-transform
  rule), and decorative: no content or control depends on the tilt.

### iPhone is not asked

**Decided 15 Dec 2026**, the design owner's call: Android only. The one way to reach the tilt on
iOS is a tap that calls `requestPermission()` (on the disc outside its link, say), and iOS answers
it with its own motion-access prompt: a system dialog for a decorative shine. iOS keeps the
crossing alone. Don't add a permission request without reopening this.

### Verified (15 Dec 2026)

`npx tsc --noEmit` and eslint clean. `next dev`, 375×812, the home page in its dark theme, with
`deviceorientation` events dispatched by script (no device to hand; a real phone is still to try).
After the crossing the band sat off the right edge (`+343px`, the disc's width) with no
`data-tilt`; the first reading set it, the band at the centre at opacity 0. Held at 45° toward
the face, then 12° right: `+154px`, opacity 0.994; 12° left of the start: `−175px`, 0.995. Held at
that angle 6s: opacity 0.012. Toward–away alone, 16°: `+72px`, 0.335. Readings stopped mid-tilt:
opacity 0.905 a second later and 0 after 7s, the frame loop fading it unaided. Scrolled away: both
properties back to 0, and readings sent while off screen changed nothing. The tilt rule's
stylesheet entry is under `(prefers-reduced-motion: no-preference)`. Looked at, 9° right: a faint
warm lift right of the centre, the heading and subhead unchanged over it.

## 204. A page ends with a wide gap above the footer

**Decided 17 Dec 2026**, on the design owner's call: every page needs much more space above the
footer, so it is clear the page ends there. Since §163 the footer had stood one `Spacer` below the
page's last block, two row gaps, 48px on a desktop. That is the same gap that parts the sections
(§167), so the footer read as one more section and not as the end of the page.

- **The footer's spacer is four row gaps tall.** `Spacer` takes a `size`, and `Footer` draws
  `<Spacer size="pageEnd" />`. With a row gap either side, the page's last block stands six row gaps above
  the footer: 144px at 3 and 4 columns, 120 at 2, 96 on a phone. That is three times the space
  between sections at every width.
- **It is sized by the row gap, not a flat px.** The height is `calc(var(--spacing-rowgutter) * 4)`,
  so it steps down with the grid. A flat value would have been the same at every width and, like
  the 48px the brand strip once had (§30), would grow out of proportion to a phone's rhythm.
- **It is the one footer spacer on every page.** Every page with the site footer, Home included,
  draws it through `Footer`. The footer's spacer follows `<Main>`, never another spacer, so the
  rule that hides a spacer directly after another (§167) never takes it out.

### Verified (17 Dec 2026)

`next dev` (LIVE), measuring from the lowest visible element in `<main>` to the `<footer>`. At
1480: History 144, Animation Film Design 144 (its last block is the "More in Master of Design"
band), and Home 144 from the last tile, where it was 32 to the lowest drawn element before. At 768:
History 120. At 375: History 96. The spacer itself measures 96 at 1480.

## 205. More space above "More in…", and a smaller title and links

**Decided 17 Dec 2026**, on the design owner's call, after §204: the sibling band ("More in
{parent}", and "Other campuses" on the campus pages) needs more space above it than a section has,
and a smaller title. It stood one `Spacer` below the page's content, 48px on a desktop, the same
gap as between sections (§167), under a title the size of every section's, so the band read as the
page's last section and not as a way on.

- **The band's spacer is three row gaps tall.** `SiblingBand` draws `<Spacer size="band" />`
  (`calc(var(--spacing-rowgutter) * 3)`), so the band stands five row gaps below the content:
  120px at 3 and 4 columns, 100 at 2, 80 on a phone. That is two and a half times a section's gap
  and a row gap short of the footer's (§204). It was settled in three asks the same day: one row
  gap (72px on a desktop), then two (96), then three; each time the design owner asked for a
  little more.
- **One place.** Every page with the band draws it through `SiblingBand`: the secondary and article
  templates and the hand-built About and News pages. The band's spacer follows the last section,
  never another spacer, on every page that has sections, so the rule that hides a spacer directly
  after another (§167) leaves it alone.
- **Its title is two steps down the type scale:** `text-h4`, not the `text-h2` every section title
  has. That is 24px against 32 on a desktop, 23 against 30 on a laptop, 21 against 26 at 2
  columns, 20 against 24 on a phone. `text-h3` was tried first, the same day, and the design owner
  asked for the next step down. `Title` takes `textStyle="h4"` for it; the element is still an
  `<h2>`, so the page's heading outline does not change. The band closes the page and points
  elsewhere, so it should not out-shout the sections above it.
- **Its links are one step down too:** `text-h6`, not the `text-h5` every other link row has. That
  is 16px on a 20px line at every width, against 20/24 on a desktop, 19 on a laptop and 18 on a
  phone; the footer's links are the same `text-h6`. A row is 36px tall, not 40 (the rule and the
  8/6 padding are unchanged). `Cta` takes `textStyle="h6"` for a full-width row and `LinkStack`
  passes it through, to the plain-text row of an unbuilt page as well, so only the band changes.
- `Spacer`'s sizes are now one prop, `size`: `section` (the default, no height), `band` and
  `pageEnd`.

### Verified (17 Dec 2026)

`next dev` (LIVE), measuring from the lowest visible element above the band's spacer to the band.
At 1480: Animation Film Design 120, its spacer 72 tall (the section spacers above it still 0 tall,
sections still 48 apart, and the band 144 from the footer). At 768: History 100. At 375: the
Gandhinagar campus ("Other campuses") 80. Earlier, at one row gap: History ("More in About NID")
and Gandhinagar 72 at 1480, the same as Animation Film Design, so the spacer is the same on
hand-built and campus pages as on the templates.

The band's title, against the page's other section titles (`getComputedStyle`, size/line height):
Animation Film Design 24/30 against "Overview" 32/36 at 1480; History 21/27 against "History of
NID" 26/30 at 768; Gandhinagar 20/26 against "About the Campus" 24/28 at 375, all `<h2>`.

The band's links at 1480: 16/20, rows 36 tall, on Animation Film Design ("Transportation &
Automobile Design" now on one line) and the Ahmedabad campus. The page's other link rows are
unchanged, 20/24 and 40 tall: Ahmedabad's "Campuses" and its contact rows, Animation Film
Design's "Master of Design (M.Des.)".

## 206. Nothing below the closing pattern strip

**Decided 17 Dec 2026**, on the design owner's call: remove the space below the pattern strip under
the footer. The band that closes every page had 56px of empty page under it on every page and at
every width: 8px of its own (`pb-2`, from §43, kept through §121) and the 48px bottom padding
(`pb-12`) of the page wrapper, the `min-h-screen bg-surface-page` div that every layout opens with.

- **Both are gone.** `BrandStrip` no longer pads the closing band, and the twelve wrappers that
  carried `pb-12` (Home, the primary, secondary and article templates, and the eight About and
  News pages that draw their own) no longer do. The strip's last row of pattern is the last thing
  on the page.
- **The space above it is unchanged:** `calc(1.5 * var(--nid-grid-row-gap))` from the footer, 36px
  on a desktop, 24 on a phone (§43).
- A page shorter than the window still fills it (`min-h-screen`), and then the strip sits above
  the empty page surface rather than at the window's foot. No page with the footer is that short.

### Verified (17 Dec 2026)

`next dev` (LIVE), measuring the strip's SVG and the document's scroll height. At 1480: Home,
History and Animation Film Design, the SVG 48 tall, 36 below the `<footer>`, 0 between its bottom
and the end of the page (History reads −1, a sub-pixel round). At 375: History (24 below the
footer) and News & Events, 0 below. Before: 56 below on every page.

## 207. One design system: every value is a token

**Decided 17 Dec 2026**, on the design owner's brief: a proper standard, shown whole on the
swatch, with no loose style on any page, element or component; every text size at every weight
of its family; a full ramp behind every colour; semantics drawn only from primitives. Four
choices, all the design owner's: code first, Figma after (`design/SYSTEM.md` §17 lists what Figma
lacks); padding and gaps snap to the Spacing scale while fixed dimensions get named sizes, values
unchanged; weights under each family's own names; the page-end work (§204–§206) in its own PR
first.

The standard is `design/SYSTEM.md`. Its source is `design/generate.py`, which now writes, next to
`themes.css` and `tokens.json`, `system.css` (Tailwind's whole theme: it resets every Tailwind
scale, so a class that is not a token does not exist) and `design-system.json` (the system as
data: the swatch draws it, the lint reads its allowlists from it). `npm run generate:tokens`
copies both into `src/`; `verify:parity` compares four pairs. `globals.css` lost its `@theme`
blocks and imports `system.css`. `scripts/lint-styles.mjs`, in `npm run lint`, fails on any
class, inline style or CSS value outside the system. 300 loose values at first; 0 now.

- **Colour.** A 13-step `neutral` ramp (white to black, evenly spaced in CIELAB lightness, the same
  in every theme), replacing `--nid-black`/`--nid-white`. Three semantics on it for type over a
  photograph: `text/on-photo`, `icon/on-photo`, `photo/scrim`. 78 primitives, 31 semantics, 620
  theme × appearance pairs. An alpha scale of tenths plus 1.
- **Type.** 19 size steps × each family's weights = 113 `text-<step>[-<weight>]` classes; no
  `font-<weight>` class remains. Home/Statement became a style (`text-statement`).
- **The rename trap.** `text-body-bold` was 700. Under Futura PT's names 700 is *Heavy* and Bold is
  800, so it is now `text-body-heavy`; `text-body-lg-bold` → `text-body-lg-demi`,
  `text-body-lead-bold` → `text-body-lead-demi`, `text-caption-bold` → `text-caption-heavy`.
  `text-body-bold` still exists and is valid, at 800: the lint cannot catch an old call site, so
  read it as the heavier weight it now is.
- **Space snapped**, ties up: `gap-1.5` → `gap-2` (the home link list, the footer contacts),
  `gap-2.5` → `gap-3`, `mt-1.5` → `mt-2`, `mt-5` → `mt-6` (the footer's social row), `pl-7.5` →
  `pl-8`. `pb-1.5`/`pb-1.75` under a rule are named (`under-rule`, `under-hairline`), unchanged.
- **Also snapped:** a tile overline's patterned rule rests at `opacity-40`, was 45; the roster
  avatars' ring is `ring-2`, was 1.5px, and their shadow 10% black, was 8% (`shadow-avatar`;
  `shadow-panel` is Tailwind's `shadow-lg`, unchanged). `rounded-full` is `rounded-circle`, 9999px for
  `calc(infinity)`, drawn the same.
- **A title's anchor** stops at the header's height plus a row gap, as every other anchor already
  did (`scroll-mt-header-offset`): 66 on a phone (was 74), 80 at tablet (was 84), 84 above.
- **The caret** of the theme switcher and the year picker is now `caret-up` when open, not
  `caret-down` turned by `rotate-180`.
- **Motion in script** (the media card's turn, §146) reads its duration, easings and perspective
  from `src/lib/system.ts`, which reads `design-system.json`.
- **Every fixed value in script is a token too.** The weave's sweep, lean and settle (§117), the
  ring lag the hover shuffle waits for (§122), the typed quote's pace, the sheen's two smoothing
  constants (§203) and the Accessibility panel's width, edge and gap are read through
  `system.ts` (`durationS`, `sizePx`, `space`), from seven new durations (`type-char`,
  `sheen-follow`, `ring-step`, `pattern-step`, `weave-across`, `weave-down`, `sheen-settle`). The
  rings' CSS delays are `ring-step` multiples, so script and CSS can no longer drift. The weave no
  longer writes `--nid-strip-duration`: it was the `unroll` token's own value. The media card raises
  itself mid-turn with `z-raised` (layer 10) instead of an inline `z-index: 1`: still under the
  header, still over the next tile. The lint now fails on a style property set to a literal in
  script. Left in components, as thresholds nothing is drawn at: the in-view ratio, the tilt
  angles, the swipe distance, the statement's fit floor.
- **An inline bold is its bold pair.** A `<strong>` in Body Large or Body Lead copy was Demi at the
  paragraph's 1% tracking; the Demi cells (Figma's Body Large and Lead Bold) track at 3%. It takes
  the 3% now, so it is the cell exactly (SYSTEM.md §2.4).

### Three traps found on the way

- **A `var()` with no fallback voids the whole list it sits in.** The migration wrote the motif
  cells' `animation-duration` as `var(--nid-duration-settle), var(--nid-shuffle-loop)`. Some cells
  sit outside a `.nid-pattern-unit`, where `--nid-shuffle-loop` is unset, so the declaration was
  invalid at computed time and fell back to `0s`: the weave's squares snapped into place instead of
  settling. The fallback is back, now the token (`var(--nid-shuffle-loop,
  var(--nid-duration-shuffle-loop))`). Found by comparing the computed `animationDuration` with main
  (`1.3s, 0.6s`); nothing logs it.

- **A named size must scale where the class it replaced scaled.** Inside `[data-nid-tile]` and
  `[data-nid-menu]`, `--spacing` is 4px × the tile scale (§24, §174), so `size-8` was 31px in the
  drawer at 390 and 8.68px gaps were 8 × 1.085 on Home. The first cut of `size-control` was a flat
  32px and the drawer's buttons grew. A px size is now `calc(var(--spacing) * n)` in its utility
  unless `FIXED_SIZES` in `generate.py` lists it (those replaced arbitrary px values, which never
  scaled). The swatch marks which is which.
- **Lightning CSS keeps only the last of `backdrop-filter` and `-webkit-backdrop-filter`.** With the
  prefixed line second, PhotoScrim's four blurs computed to `none` in Chrome. Write the
  unprefixed property alone; the build adds the prefix where it is needed.

### Verified (17 Dec 2026)

`npm run lint` (with `lint-styles`), `npx tsc --noEmit`, `verify:design` (28), `verify:parity` (4)
`verify:tokens` (727: 620 semantic + 20 quote-contrast + scoped-theme + grid + type; every
route `○`/`●`) and `verify:a11y` (27: one `<h1>` per page, the contentinfo, no clamp hiding a
line, the Accessibility panel by keyboard) all pass. Before against after, `next dev` LIVE on both, every element's box and
26 computed properties, at 1440 and 390, on Home, History, Our Themes, Campuses, Student Awards,
News & Events, its archive, Admission and Faculty: the type matched exactly (all 25 styles), the
header and menu drawer to the pixel, and the only differences were the snaps listed above (the
home link list's rows 2px taller, the footer's contact list 2px taller, the overline rules, the
roster's ring and shadow) and the caret's transition, which turned nothing.

**Every rendered element, every page.** A second pass read the computed style of every visible
element on all 96 English pages (the swatch aside) at 1440 and 390, `next dev` LIVE: each text
element's size, line height, tracking and weight against the 113 cells as computed in its own
context (tile scale, text-size setting), each colour (text, background, borders, outline,
shadows, gradients, SVG fill and stroke, underline) against the semantics and the neutral ramp at
that element (theme scope included) with an alpha step, and each padding, margin and gap against
the space scale (tile-scaled where it should be), the grid's margin and gaps, and the spacers.
12,609 text elements, 335,588 colours, 312,482 spaces: no colour or space off the system, and no
text off a cell except two that are never drawn (the skip link until it is focused, when it is
`text-h6`, and the slideshow's screen-reader caption). It found the `<strong>` tracking and the
motif cells' 0s settle above.

## 208. A faculty member's page shows every section the CMS sends

Asked for by NID (Piyush, 22 Dec 2026): Vibhu Mittal's "Areas of expertise" did not show. Member pages
read only "Responsibilities" (§83) and logged the rest; 35 person records now send "Areas of Expertise".

- **Every section shows under its own title**, between the Bio and Responsibilities, in CMS order.
- **A section of one short line per block is a bulleted list** (the topics); anything else keeps its
  paragraphs and markup (`joinBlocks`). A list written as one block of `<ul>` shows as written.
- **Not shown:** a section with no title or no text, logged. (Until 29 Dec 2026 also one whose title
  says Hindi; §220 ended that.)
- Responsibilities is unchanged: one post per block, the role line dropped.

## 209. Back links always name the page above

On production (16 Dec 2026, 22:15) the back link went in circles, because it named the last page
the visitor was on (§45, §186 step 1): Charter → History (from "More in About NID") gave History a
back link to **Charter**, whose own link then said **History**, and so on; About → History → back
left About's own link saying **History**. Opened directly every page was right (77 English pages
checked), so the parent data was fine and only the "came from" rule was wrong.

**The rule** (Sohrab's decision, replacing §45's):

- **A back link always names the page above**, however the visitor arrived: the document's
  `parent`, else the route's `backFallback`. Never the previous page: the browser's own back button
  does that job.
- **The main landings** (About, Programmes, Study, Research, Consulting, KMC, People) show **Home**
  (`Page.home`, मुखपृष्ठ on /hi). Home shows none, as before.
- **The fixed links** (news articles, the archive, Student Awards) are unchanged. Events use their
  parent, else News & Events.
- Labels are unchanged: the CMS's name, in the page's language. A dot only on a hard-coded fallback.

### What changed

- **`BackNav` is a server component** (`parent`, `fallback`): the parent, else the fallback named by
  the CMS menus (`menuTitleOf`), Home's interface label, then `routeTitle`, marked. The link is in
  the static HTML: no pop-in after load, and it works without JavaScript. BackNav spreads its own
  mark (`backNavMark()`); `backNavMarkProp` is gone.
- **`PrimaryTemplate`** passes Home as the parent (`/`, `Page.home`): no dot, an interface string like
  a `home` parent (§186), and not counted under NAV (a main landing's utility is `none`).
- **The six About pages that draw BackNav by hand** (Campuses, Charter, History, Director's Message,
  News & Events, Our Themes) gain `fallback="/about"`. Without a parent (FIXTURE, or a document that
  drops it) they showed no link; now "About NID", dotted. In LIVE all six send a parent.
- **Removed:** the per-tab trail in `nav-trail.ts` (`advance`, `previousRoute`, `subscribe`, the
  `nid:back-nav` sessionStorage key, the referrer fallback); `NavTrail` and its context, with the
  locale layout's route-title map; BackNav's `titles` and SecondaryTemplate's `backTitles` (§104).
  `normalise()` stays in `nav-trail.ts` (the language switch, `links.ts`, the article and archive
  loaders), and `routeTitlesOf` stays for `menuTitleOf`.
- **The faculty directory** (§82) loses the reserved row's `min-h-link-row`: nothing arrives late.
  The `*:flex` wrapper stays, or the Cta's line box puts the view control a pixel lower. The
  `link-row` size token stays in the system (SYSTEM.md), though no class reads it now.
- ArticleTemplate's `trailBack` is `backFallback`.

### Verification (23 Dec 2026)

`npx tsc --noEmit` and `npm run lint` clean. LIVE build, Hindi and markers on: exit 0, every
`[locale]` route `●`/`○`, `/api/revalidate` the one `ƒ`; STATIC 5 content boxes on 2 pages, NAV 48
on 37 pages (§188 read 48 on 37 too), CACHE fetched 723, distinct 723.

- **Built HTML, /en and /hi** (a script over `.next/server/app`): 181 pages per language have a back
  link, each to the nearest built page above it by URL (Regulatory's pages to About NID, the three
  other faculty views to People, their directory's parent): 0 mismatches. None on Home, /swatch,
  the three 308 article stubs, and Integrated Masters (unpublished, a 404).
- **Dots** only on the fallbacks: the campuses, B.Des, CTL, Resources and its 18 labs, Placements,
  Student Awards, the archive, Drawing Dialogues and Shifting Paradigms.
- **Browser** (`next start`, Playwright, 1440 and 390, clicking real links): About → History →
  Charter → History "About NID" each time; Home → a news article "News & Events", Home → Director's
  Message "About NID"; M.Des → a discipline → another "Master of Design (M.Des.)"; Resources → a lab
  → another "Resources"; Faculty → a person → another "Faculty"; every main landing "Home",
  directly and from History's link; the language switch keeps the page (History, M.Des, a faculty
  view).
- **No layout shift in the title row**: the back link's box is the same with JavaScript off and
  after hydration on twelve pages at both widths (132 at 1440, 166 at 390 under a one-line title),
  and the faculty view control is at 196 / 230, §82's numbers, in all four views. A lab page logs
  one shift on a cold load: its long title wraps to two lines in the fallback face and one in
  Futura PT. It does not happen warm or with the Typekit kit blocked: the font swap, not the link.

### The Sitemap's names

The Sitemap took every name from `MENU_SECTIONS`, so in LIVE it still said "Bachelor of Design",
"Master of Design", "Ph.D" and "Admission Notifications". A row for a CMS-owned page
(`cmsPageSlug`, `published.ts`) now shows the CMS's name in the page's language: the header or footer
menu's label (`routeTitlesOf`), else the document's title (`pageDocument`). Both are what the build
already loads (CACHE fetched 723, distinct 723, before and after). The rows, their order, their links
and the section headings are unchanged; FIXTURE keeps nav-content.ts's names. Changed in LIVE
(23 Dec 2026; 83 rows in each language, the same hrefs in the same order):

| Row | Before | /en | /hi |
|---|---|---|---|
| /programmes/bdes | Bachelor of Design | Professional Education Master of Design (Integrated Pathway) | same |
| /programmes/mdes | Master of Design | Master of Design (M.Des.) | same |
| /programmes/phd | Ph.D | Doctor of Philosophy (PhD) in Design | डिज़ाइन में डॉक्टर ऑफ फिलॉसफी (पीएच.डी.) |
| /study/notifications | Admission Notifications | Academic Notifications | same |
| /regulatory/nid-act | NID Act, Rules, Ordinances & Statutes | NID Act, Rules, Ordinances And Statutes | एनआईडी अधिनियम, नियम, अध्यादेश एवं संविधि |
| /people/visitor | Visitor / President of India | Visitor/President of India | same |
| /people/alumni | Notable Alumni | Alumni | same |
| /regulatory/rti | Right to Information | Right To Information | same |

On /hi also, from the Hindi menu or document: About NID, History, Campuses, Programmes, Curriculum
Objectives, Industry & Online Programmes, International & Collaborative Programmes, Admission Process,
Life at NID, Innovation Center for Natural Fiber, Integrated Design Services, National Design Business
Incubator and Knowledge Management Centre. Rows the Hindi menu leaves in English (Charter, People,
Faculty) stay English, as in the header.

## 210. The edited page shows a save on its next load; every other page in the background

**Decided 16 Dec 2026 (Sohrab); replaces §191's markers. Revised 23 Dec 2026 (Sohrab).** Measured on
production at 21:55 on 16 Dec, a few minutes after one save: the first visit to each page waited
while it rendered again (`x-vercel-cache: REVALIDATED`): /en/research no answer in 35s, /hi/research
12.7s, /en/people and /hi/people 8.5s, most others 2–4s; the same pages once stored (`HIT`), under
1s. §198 was already live. The wait was §191's: the webhook expired the `cms:now:*` markers with
`{ expire: 0 }`, and every save expired `cms:now:pages`, which is nearly every page.

- **The edited record's own page shows the change on its next load** (23 Dec: an editor must see their
  change straight away). Its first visitor waits for that one render; accepted.
- **Every other page is served the stored copy at once** and renders the change in the background. The
  webhook opens the record's listing pages and Home, so they are new within seconds.
- `chrome` and `all` events are background only: the menu is on every page.
- **When the CMS does not answer the check within 3s**, the own page refreshes in the background too,
  so nobody waits on a CMS that is down or slow (decided 23 Dec, Sohrab).

### What changed

- **Every tag is revalidated with `"max"`.** §191's markers (`nowTags`, an entry beside every response,
  in 32 buckets plus `cms:now:pages`) are gone. `tagsForEvent` returns one list.
- **One marker per document, read only by its own page** (`nowTag`, `cms:now:<slug>`;
  `markOwnDocument` in client.ts). The loaders that render a document as their page read it:
  `getPage` (page documents and labs), `getArticle`, `getFacultyMember`, `getDiscipline`, `getFaculty`
  (its four views read the `faculty` document), `getAwardsPage`. Not `cmsCached` for every read,
  measured: the `faculty` document and every discipline record are read on 340 of the 374 pages
  (`facultyIndex`), so a marker there would make almost every page wait. In the built pages, 358 carry
  exactly their own marker; each marker reaches 2 pages (en, hi), `faculty`'s 8, and the Sitemap reads
  its eight sections through `getPage`, so it re-renders with them. Home has none.
- **For `update` and `status`, the webhook checks the CMS before it answers** (3s, `CMS_CHECK_MS`). If
  the CMS answers, it expires the record's marker (and `previousSlug`'s) with `{ expire: 0 }`: the page
  renders on its next load while the content is only stale, so a failed refetch serves the stored copy.
  Never `{ expire: 0 }` on a content tag (§191's 500). The backend's answer comes in at most ~3s.
- **After answering, the route opens the pages that show the change** (`after()`, `event-pages.ts`):
  the record's own page (and `previousSlug`'s) from the route maps the code has (an article, a
  faculty member, a lab, a discipline, else the slug table), the fixed pages that list its type
  (`LISTED_ON`: `person` → Faculty, Staff, Senate, Director's Message; `news`, `event`, `workshop`
  → News & Events; labs → Resources; disciplines → B.Des and M.Des), and Home, in every language the
  build serves, on the request's own origin. No CMS lookup (§191, "Also rejected"). It reuses the
  check, waiting up to `CMS_TIMEOUT_MS` (10s) for it; when the CMS is not answering, no page is opened
  and one line says so.
- **At most 2 pages at a time**, across every event the process is handling (one queue: a page already
  waiting is not queued twice; one being opened is queued again, since its render may have read the
  CMS before this save). 15s a page, 40s for one event's pages, `maxDuration = 60`. A failure is one
  log line and never changes the answer.
- **One request a page is enough.** While a page renders, Next waits for a stale `unstable_cache`
  entry to be fetched again (and keeps the stale value if that fails), so the render the webhook's
  request starts stores the new page.

### Verified

A LIVE build with `NEXT_PUBLIC_HINDI=on` (374 pages, en 187 · hi 187; every `[locale]` route `●`,
`/api/revalidate` the one `ƒ`; STATIC 5), served by `next start`, the CMS behind a local proxy that
delays every answer, changes one field of one document, answers 404 for a slug, or stops answering.
`tsc` and `npm run lint` clean.

**The edited page (23 Dec):**

| Case | Expected | Measured |
|---|---|---|
| No delay: `update` for About NID, then load /en/about once | the change on that load | new on the first load, 1.39s (MISS); then 10 ms (HIT); webhook 0.43s |
| 2s delay (the check answers within 3s): the same | new on the first load, about one render | new on the first load, 4.8s; webhook 2.2s |
| 8s delay (no answer within 3s): the same | background, like the rest | first load old (STALE, 11 ms), new at 26.9s; webhook 3.0s |
| Then 10 other pages | each under 1s | 4–9 ms, all STALE |
| `update` for a `person`, their page and Faculty | own page new on first load; Faculty stored at once, new soon | own page new on the first load, 7.9–8.7s (MISS); Faculty old at once (4 ms), new at 9s |
| `status` after an unpublish (the proxy 404s `icic`) | 404 on the next load | 404 on the first load, 3.3s; then 2 ms |
| CMS stopped, `update`, load the page | last good page, under 1s, no 500 | 200, the last good page, 7 ms; webhook 3.0s; `pages not opened` logged once |
| 20 events in a minute, 2s delay (each expires its page) | no pile-up; other pages under 1s | 20 answers 200, ≤ 2.6s; other pages ≤ 8 ms; 0 non-200; CMS connections flat at 12–13, about 5 requests/s |

**The background (16 Dec version, every page `"max"`; unchanged for every page but the edited one):**

| Case | Measured |
|---|---|
| 8s delay, `update`, 10 other pages | 10 of 10 STALE at once, 3–35 ms |
| No visitor, the CMS answering at once | the first visit, 15s later, HIT and new; a page the webhook did not open (/en/careers) STALE |
| 8s delay, `update` for a `person` | pages opened only by the webhook new by 104s; every visit ≤ 12 ms |
| 8s delay, `status` after an unpublish | /en/research's links to it gone on its first render after a visit (3.3s) |
| 20 events in a minute, 8s delay | 230 visits, slowest 22 ms; backlog gone 125s after the last event |

### Known

- **Under load the edited page's visitor waits longer.** In the 20-events test (2s a CMS answer) a
  visitor to an edited page waited 17–33s: every render queues for the same 12 CMS slots
  (`RUNTIME_MAX_IN_FLIGHT`), and five of the webhook's own page requests ran past their 15s and were
  logged. Other pages stayed under 1s.
- **A faculty member's own page takes about 8s on its first load, even with a CMS that answers at
  once.** It reads the faculty directory (the `faculty` document and 30 discipline records), and every
  `update` marks those stale (`cms:pages`, `cms:cards:person`), so its render fetches them again.
- **A render already running when the event arrives is stored as fresh, with what it read before.**
  Next dates an entry by when it was written, not when its render began. That page shows the change
  after `CMS_REVALIDATE_SECONDS`. Seen once, when a visit started a render 0s before the event; §191's
  markers had the same race.
- **With a slow CMS everything is slower.** At 8s an answer the server gets 12 answers every 8s; the
  Faculty page reads about 45 documents, and a `status` event makes every page's render read the
  published index's 60 again (135s for an unpublished page in the background version).
- A person who is not faculty has no page: the webhook's request for theirs is a 404 that asks the CMS
  nothing (§133). Their marker is read by nothing.
- The origin is `request.url`'s: the host the backend called, or, behind a reverse proxy, whatever Host
  and protocol it passes to `next start`.
- Other pages that show a record (a person on a discipline page, a news item on About) refresh on
  their next visit, served the stored page at once.

## 211. Responsibilities shows what the editor wrote

Asked for by NID (Piyush, 24 Dec 2026): Dhiman Sengupta's Responsibilities did not show, and Kaushik
Chakraborty's showed some lines and hid others. §83 hid a block equal to the role line (the Designation
row): Dhiman's only block was his role, so the section vanished; Kaushik's first block was hidden but the
same line inside his bulleted block was not. Each block was also its own paragraph, so two list blocks
read as two lists with a gap, and a repeated post showed twice.

- **Every post shows**, the role line included. A bulleted block gives one post per item, any other block
  one per paragraph (`postLines`, getFaculty.ts).
- **One list** for the section, in block order; a single post is a paragraph.
- **A repeated post shows once**, compared without case or spacing (Kaushik's "Faculty, Design Foundation
  Studies" was in two blocks).

## 212. Nothing an editor writes is dropped for want of a slot

A check of all 220 published CMS pages against the live site (24 Dec 2026) found text the CMS sends and
the site threw away, logged and nowhere else, the same kind of fault as §208 and §211:

- **About's paragraphs after the standfirst.** Programmes (3), Study at NID (1) and B.Des (1) took
  block 1 as the standfirst and dropped the rest; the Sitemap's one "About" line was dropped whole. These
  four, and M.Des (one block today), now set `appendText`, as About NID does (§132): the blocks after the
  standfirst open the page under "About", and any titled section an editor adds later shows under its own
  title in CMS order. The Sitemap keeps those written sections above its generated lists (getSitemap.ts).
- **A discipline's other sections.** A discipline page drew Overview, its labs, Faculty and Student Work
  and dropped every other section ("Social Links", a written "Resources"), so text an editor put there
  never appeared. Each now shows under its CMS title after Student Work (`extras`, getDiscipline.ts),
  whatever that title says (§220). A block that is only the
  editors' "Content need to be provided or added by NID" is filler and is skipped, so a section of nothing
  else stays out: on 24 Dec 2026 that is all 56 of them, and no discipline page changes until a real one
  is written.

Not changed, by design: a list with no items, photos refused by id (§77), records the
front end withholds (§79, §104), people outside the Faculty page's list (§83), and a discipline with no
campus (§109).

## 213. Home's National Importance disc from the CMS

**Decided 23 Dec 2026 (Sohrab).** The disc ("Institute of National Importance", the line under it,
"Read the Act") was the last Home tile with a CMS source left static (§141: the nid-act document's
title and heroText overflow it). It now reads a section written for it, as the Study tile does
(§202).

- **Source:** a SPECIFIC section titled "National Importance" on the CMS Home document
  (`SECTION_SOURCES`, getHome.ts), added 23 Dec 2026 as its fourth section: TEXT "Institute of
  National Importance", TEXT "Passed unanimously by Parliament, a first for Indian design", LINK
  "Read the Act" to `nid-act`, with Hindi for the title and all three blocks. `featureFrom`
  (home-adapters.ts): the first TEXT block is the serif lockup, the second the line under it, the
  first LINK block the button: its label, and its page's route (`pathOfCmsSlug`), a record that
  stands for another site (`externalOfCmsSlug`), or its absolute `url`, as `linkBlockLinks` reads a
  LINK. On /hi the section is found through its English title (`withMatchTitles`, §189) and shows
  the Hindi text.
- **A part with no block is not drawn.** No line without the second TEXT block, no button without a
  usable LINK (no label, a page with no route, or nothing linked: each a note in Home's log line),
  and no tile without the first TEXT block (`omit`, the tiles after it move up). No fixture or
  message text fills in. No such section keeps the static tile, marked, as before.
- **Over a limit the static tile stays**, marked, and Home's log line says why (`lockup is 6 words,
  max 5`, `lockup word "…" is 19 chars, max 16`, `line is 91 chars, max 90`, `button is 29 chars,
  max 22`), as the statement does (§181). Never a cut-off word.
- **The Hindi lockup.** `SerifLockup` set every word equal to its own lowercase italic and grey. Devanagari
  has no case, so every Hindi word passed and the whole /hi lockup was italic. Only a word with a
  Latin letter that is all lowercase ("of") takes that style now; the static /hi tile had the same
  bug and is fixed too.
- The section is a source, so it is no longer logged as unused. STATIC 5 → 4. The static copy
  (`nationalImportance.*`, `cta.readAct` in messages/*.json, the tile in home-content.ts) stays: the
  FIXTURE build and the fallbacks above draw it.

### The limits (measured 23 Dec 2026)

`next dev` (LIVE), Playwright at 390, 1024, 1280 and 1440, strings written into the tile's own
markup. A set fits when the disc stays square and no corner of any text line, or of the button's box
with its underline, reaches the circle; the worst width counts. The board's strings leave 36px
(1280) to 45px (390).

| | Alone (others at the board's) | All at once |
|---|---|---|
| Lockup words (`FEATURE_SERIF_MAX_WORDS`) | 7; 8 grows the disc | **5** |
| Longest lockup word (`FEATURE_SERIF_MAX_WORD`) | 24 letters | **16**, on the top and bottom lines |
| Line under it (`FEATURE_SUB_MAX`) | 185 (four lines, 4px) | **90** |
| Button label (`FEATURE_CTA_MAX`) | 48 | **22** |

All four at their limits leave **4.6px** at the tightest width. The pairs that decided them: six words
left room for a 45-character line once a word is 16 letters; a 100-character line left 3.5px, 110 with
a 22-character button ran 2px past the edge; a 25-character button broke five words at every line
length. The button is the tightest part: it sits lowest, where the circle is narrowest. Counted by
`String.length`, so a Hindi string counts its vowel signs and viramas and reads longer than it looks:
the Hindi lockup is 4 words (longest "राष्ट्रीय", 9), its line 71, its button 13.

### Verification (23 Dec 2026)

`npx tsc --noEmit` and `npm run lint` clean. LIVE build, Hindi on: exit 0, 374 pages (en 187 · hi
187), every `[locale]` route `●`/`○`, `/api/revalidate` the one `ƒ`; STATIC 4 content boxes on 2
pages (`/` 2: faculty and young-designers; `/about/directors-message` 2). Home's line:
`national-importance(4 words, line 59 chars)`, and `(4 words, line 71 chars)` on /hi; no unused
section. `next start`, Playwright, /en and /hi at 390, 1024, 1280 and 1440: the disc square at every
width (358, 309.3, 290, 330), every line 36–45px inside its edge in English and 44–55px in Hindi;
on /en "of" alone italic, on /hi no word italic; the button opens `/en/regulatory/nid-act` and
`/hi/regulatory/nid-act`. The adapter with sections that leave out each block, run over each limit,
or link an address, a page with no route or nothing: each as above.

## 214. A faculty page follows the CMS's section order

Asked for by NID (24 Dec 2026, Varun Shashni's page): the CMS lists Responsibilities first and Areas of
Expertise second, and the page showed them the other way round. §208 placed Responsibilities after
every other section, whatever the CMS said, so the CMS's up and down arrows did nothing for it.

- **The record's sections show in CMS order** (`orderIndex`), Responsibilities among them where the
  editors put it (getFaculty.ts). Bio stays first: it is a field, not a section.
- Without a record (FIXTURE), or with no position for it, Responsibilities goes last, as before.

## 216. A line beside a list in Responsibilities shows

Reported by NID (Piyush, 25 Dec 2026, Andrea Noronha's page): she has five posts, and taking the bullet
off the first made it vanish from the page. A block with any list in it gave only its list items
(`postLines`, §211), so a plain line above or below the list in the same block was dropped.

- **Every line shows, in the order written**, whether it is bulleted or not. The section is still one list
  (§211), so a plain line reads as one more post.

## 217. Site search

**Built 28 Dec 2026**, from Aditya's Figma "Search — prototype" and the backend's `GET /public/search`
(Sharmila, deployed 28 Dec; contract in the "Search: what the website needs from the backend" doc).

- **Header order:** Search, the language switch (with Hindi), Accessibility, the menu. The search button
  opens `SearchOverlay`: the bar slides in from the right over the whole header (`motion-safe`, instant
  under reduced motion) and the search screen covers the page. × and Esc return focus to the button; a
  followed result sends it to the new page's `<main>`, as the menu does. The rest of the page goes inert
  (`silence-outside.ts`, now shared with `MainMenu`).
- **Browser → `/api/search` → backend.** The second ƒ route. It asks `/public/search` once per query and
  language (`cmsGetNow`: uncached, 5s timeout), keeps the answer 60s in memory and `s-maxage=60`.
  Results update after a 250ms pause, from 2 characters; a newer query cancels the one in flight.
  Enter opens the first linked result, only once the answer is the current query's (the list on screen
  while the next loads is the previous query's).
- **Links** come from `pathOfCmsSlug` (campuses, programmes) and `pagePath` (disciplines), and faculty and
  discipline links only for slugs their indexes list (the per-render route gate does not work in a route
  handler). A record with no page (staff, past directors) is shown unlinked, so the tab counts stay the API's.
  Those slugs are one shared data-cache entry (`search-gates`), loaded while the API answers and awaited
  at most 1.5s: read through the indexes on every new server instance, production searches took 10-40s
  (28 Dec). Past 1.5s, disciplines still link and people go unlinked; the load finishes after the response.
- **The second line** is written on the server from the record's data, in the page's language (messages
  `SearchResult`, server-only, and `Campus`). The query's words are set in the heavy weight where they start
  a word, as the backend matches them.
- **`X-Site-Key`:** `SITE_SERVER_KEY` (server-only) is sent on every request to the API host: documents,
  media HEADs, the webhook's check, next.config's probe. It exempts this server from the 1000-a-minute limit.
- **Not in the design yet** (to confirm with Aditya): no-results, loading and error states, the slide, Hindi.

## 218. The menu links no page the site does not build

Reported by NID (Charanraj, 26 Dec 2026): Research & Publications › "Design Research & Innovation Centre
for Nation Building" opened "That page doesn't exist." The centre is withheld while its CMS text is a
placeholder (§79), and every content link knows it, but the CMS's menu rows were checked only for a route
and for being published.

- **A menu or footer row from the CMS whose page is not built is dropped** (`hasNoPage`, links.ts), logged
  with the others in the `[cms] chrome:` line. It returns by itself when the page is built: for Nation
  Building, when NID's real text lands and it joins `BUILT_RESEARCH_CENTRES`.
- Only a page that is certainly missing counts: a route with no page, or one whose pages are a list in
  code. A list from the CMS (faculty, news) may not be registered when the menu is read, so its rows stay.
- The static menu (FIXTURE) still publishes the whole sitemap.

## 219. Nation Building goes live when NID writes it

**Decided 29 Dec 2026 (Sohrab):** NID adds the page's content in the CMS and it goes live by itself, with
no code change and no request to us. Until now it was withheld by hand (§79, §218).

- **A page document whose every section is placeholder text is not published** (`withoutPlaceholders`,
  published.ts): a text that starts with "PLACEHOLDER", the backend import's own mark. As for any
  unpublished page (§127), its URL is a 404 and nothing links it. Of 262 published documents only
  `nation-building` has any (29 Dec 2026).
- **One section with real content publishes it.** A stand-in left in another block, the summary or the SEO
  description is never shown.
- Nation Building joins `BUILT_RESEARCH_CENTRES` with an empty fixture; every titled section the CMS sends
  shows (`appendText`).
- **Timing:** the page itself renders on the first load after the save (§210). Its menu row and other links
  follow when the published index refreshes, within 30 minutes (`INDEX_SECONDS`), since an edit is an
  `update` event; publishing or retitling it refreshes them at once.

## 220. A section is never hidden for its name

Reported by NID (Piyush, Dec 2026): only two of Mamata Rao's three sections showed. The third, titled
"Profile (Hindi)", holds six English publications, and §208 and §212 hid any section whose title says Hindi.

**Decided 29 Dec 2026 (Sohrab):** faculty and discipline pages show a section whatever its title says. A
name is the editor's; it does not tell us what the section holds.

- Of the 64 listed faculty and 32 disciplines, in English and Hindi, two change (29 Dec 2026), both under
  the title "Profile (Hindi)": `mamata-n-rao`, the publications, and `ahsam-kr`, a biography in Hindi.
- **Ahsam KR's Hindi biography therefore shows on the English page too.** The CMS keeps Hindi in the box
  beside each English field, so moving it to the Bio's Hindi box shows it on /hi alone. That is an
  editor's change, not a rule here.
