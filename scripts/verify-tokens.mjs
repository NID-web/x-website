#!/usr/bin/env node
// Verifies the token layer end-to-end in a real browser: 560 semantic
// assertions (28 tokens × 20 states), the pull-quote contrast floor, the scoped-theme hard assertion, grid arithmetic at the four
// artboard breakpoints PLUS four deliberately off-artboard viewports, and the
// letter-spacing/font-weight regression guards from docs/STAGE-0-PLAN.md §8.
// Run against a production build (`next build && next start`), not the dev
// server, so it matches what actually ships.
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkParity } from "./verify-parity.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PORT = 4173;
const BASE = `http://localhost:${PORT}`;

const tokens = JSON.parse(
  readFileSync(path.join(ROOT, "design/tokens/tokens.json"), "utf8"),
);
// Body/Base holds one size at every breakpoint (design/verify.py checks that),
// read from the tokens rather than written here: it moved 16 → 17 (§162).
const BODY_BASE_SIZE = tokens.typography.styles["Body/Base/Regular"].size.desktop;

const OK = [];
const FAIL = [];
function check(label, cond, detail = "") {
  (cond ? OK : FAIL).push(label + (detail ? ` — ${detail}` : ""));
}

function startServer() {
  const server = spawn("npx", ["next", "start", "-p", String(PORT)], {
    cwd: ROOT,
    stdio: "pipe",
  });
  return server;
}

async function waitForServer(timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE}/en/swatch`);
      if (res.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("Server did not become ready in time");
}

const themeCap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// Navigate to the swatch page and wait until it is actually MEASURABLE.
//
// These two navigations used to wait for network idle, which never happens
// here: the Typekit stylesheet keeps the network from ever going quiet, so the
// run died on a navigation timeout before a single assertion executed. Network
// silence was never what these checks need anyway — every one of them reads a
// computed value (custom properties, font-size/weight/letter-spacing, colours)
// or a rect, all of which come from CSS. None needs the font FILE to arrive.
//
// So wait on the real precondition instead: stylesheet applied and page
// rendered. That is deterministic, independent of the network, and stricter
// than waiting for silence — an unstyled page fails loudly here rather than
// being silently measured as zeroes.
async function gotoSwatch(page) {
  await page.goto(`${BASE}/en/swatch`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => {
    const root = getComputedStyle(document.documentElement);
    return (
      root.getPropertyValue("--nid-grid-columns").trim() !== "" &&
      document.querySelector("[data-nid-shell]") !== null &&
      document.querySelectorAll("[data-nid-token]").length > 0
    );
  });
}

const BREAKPOINTS = [
  {
    width: 1440,
    height: 900,
    columns: 4,
    margin: 24,
    gap: 24,
    contentWidth: 1392,
    shellWidth: 1440,
    h1: 60,
  },
  {
    width: 1024,
    height: 900,
    columns: 3,
    margin: 24,
    gap: 24,
    contentWidth: 976,
    shellWidth: 1024,
    h1: 52,
  },
  {
    width: 768,
    height: 1024,
    columns: 2,
    margin: 24,
    gap: 20,
    contentWidth: 720,
    shellWidth: 768,
    h1: 40,
  },
  {
    width: 390,
    height: 844,
    columns: 1,
    margin: 16,
    gap: 16,
    contentWidth: 358,
    shellWidth: 390,
    h1: 32,
  },
];

// Off-artboard viewports. The four widths above are exactly the four artboard
// reference widths, which is precisely why they missed the shell-cap bug
// (STAGE-0-NOTES.md §19): every one of them sat ON a cap, so a per-breakpoint
// cap and a single 1440 cap measured identically. These four sit strictly
// BETWEEN the artboards, where the shell must be fluid — the shell is the
// viewport at 1200/900/430 and only clamps to 1440 at 1600.
//
// Only columns, page margin and measured shell width are asserted here.
// Content width and the type scale stay bound to the artboard widths above:
// --nid-grid-content-width is an artboard reference value, and off an artboard
// the rendered content box deliberately does not equal it.
//
// 668/667 are the mobile boundary itself, pinned from both sides: the 1-column
// layout is for phones only, and the widest phone in portrait is ~430, so it
// must not reach up into the 668-767 band (STAGE-0-NOTES.md §21). Nothing else
// in the suite would notice that boundary moving.
const OFF_ARTBOARD = [
  { width: 1600, height: 900, columns: 4, margin: 24, shellWidth: 1440 },
  { width: 1200, height: 900, columns: 3, margin: 24, shellWidth: 1200 },
  { width: 900, height: 900, columns: 2, margin: 24, shellWidth: 900 },
  { width: 700, height: 900, columns: 2, margin: 24, shellWidth: 700 },
  { width: 668, height: 900, columns: 2, margin: 24, shellWidth: 668 },
  { width: 667, height: 900, columns: 1, margin: 16, shellWidth: 667 },
  { width: 430, height: 900, columns: 1, margin: 16, shellWidth: 430 },
];

async function main() {
  // Fail fast, before ever starting a server: a browser-based check only
  // ever looks at the src/ copy, so it can't tell a fresh regeneration from
  // a stale one that skipped the copy step. This can — and there is no
  // point spending a minute on a production build and a full browser suite
  // for a run that's already known to fail.
  const parityFailures = checkParity();
  if (parityFailures.length) {
    for (const f of parityFailures) check(f, false);
    console.log(`PASS ${OK.length}`);
    for (const f of FAIL) console.log("  FAIL:", f);
    process.exit(1);
  }

  const server = startServer();
  let browser;
  try {
    await waitForServer();

    browser = await chromium.launch({ args: ["--hide-scrollbars"] });
    const page = await browser.newPage();
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoSwatch(page);

    // ---- 560 semantic assertions, read from the already-rendered panels ----
    // This IS the scoped-theme test, not a separate concern bolted on: each
    // panel's chips are probed inside its own <section data-theme
    // data-appearance>, scoped independently of <html>'s own theme (which
    // stays "peacock" throughout). If @theme inline were ever dropped and
    // every colour froze to <html>'s theme, every non-Peacock panel would
    // report Peacock's hexes here and fail against tokens.json.
    const panelData = await page.evaluate(() => {
      const panels = Array.from(
        document.querySelectorAll("section[data-theme][data-appearance]"),
      );
      return panels.map((section) => {
        const theme = section.getAttribute("data-theme");
        const appearance = section.getAttribute("data-appearance");
        const chips = Array.from(section.querySelectorAll("[data-nid-token]"));
        const values = {};
        for (const chip of chips) {
          const name = chip.getAttribute("data-nid-token");
          const valueEl = chip.querySelector("[data-nid-chip-value]");
          values[name] = valueEl ? valueEl.getAttribute("data-nid-chip-value") : null;
        }
        return { theme, appearance, values };
      });
    });

    check("20 panels rendered", panelData.length === 20, String(panelData.length));

    let semanticAssertions = 0;
    let unresolvedCount = 0;
    for (const panel of panelData) {
      const themeKey = themeCap(panel.theme);
      const expected = tokens.semantic.byThemeAndAppearance[themeKey]?.[panel.appearance];
      if (!expected) {
        check(`byThemeAndAppearance has ${themeKey}/${panel.appearance}`, false);
        continue;
      }
      for (const [tokenName, expectedHex] of Object.entries(expected)) {
        semanticAssertions++;
        const actual = (panel.values[tokenName] ?? "").toUpperCase();
        if (!actual || actual === "UNRESOLVED") unresolvedCount++;
        check(
          `${panel.theme}/${panel.appearance} ${tokenName}`,
          actual === expectedHex.toUpperCase(),
          `got ${actual || "(empty)"} expected ${expectedHex}`,
        );
      }
    }
    const expectedSemantic =
      Object.keys(tokens.semantic.aliases).length * tokens.themes.length * 2;
    check(
      `${expectedSemantic} semantic assertions ran`,
      semanticAssertions === expectedSemantic,
      String(semanticAssertions),
    );
    check(
      "zero UNRESOLVED chips across all 20 panels",
      unresolvedCount === 0,
      String(unresolvedCount),
    );

    // ---- pull-quote contrast, on the RENDERED chips rather than tokens.json ----
    // text/quote is meaning-bearing, and Display/Quote is 20-22px below three
    // columns, so WCAG 1.4.3's normal-text 4.5:1 applies — not the large-text
    // 3:1 (STAGE-0-NOTES §61). Catches a designer value that stops clearing it.
    const luminance = (hex) => {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a, b) => {
      const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return (hi + 0.05) / (lo + 0.05);
    };
    for (const panel of panelData) {
      const quote = panel.values["text/quote"] ?? "";
      const page = panel.values["surface/page"] ?? "";
      const ratio = /^#[0-9a-f]{6}$/i.test(quote) && /^#[0-9a-f]{6}$/i.test(page)
        ? contrast(quote, page)
        : 0;
      check(
        `${panel.theme}/${panel.appearance} text/quote on surface/page ≥ 4.5:1`,
        ratio >= 4.5,
        `${ratio.toFixed(2)}:1 (${quote || "missing"} on ${page || "missing"})`,
      );
    }

    // ---- explicit scoped-theme hard assertion ----
    const htmlTheme = await page.evaluate(() =>
      document.documentElement.getAttribute("data-theme"),
    );
    check("html defaults to peacock", htmlTheme === "peacock", htmlTheme ?? "null");

    const peacockLight = panelData.find(
      (p) => p.theme === "peacock" && p.appearance === "light",
    );
    const tanjoreLight = panelData.find(
      (p) => p.theme === "tanjore" && p.appearance === "light",
    );
    if (peacockLight && tanjoreLight) {
      check(
        "scoped data-theme=tanjore panel differs from <html>'s own peacock theme",
        tanjoreLight.values["surface/page"] !== peacockLight.values["surface/page"],
        `tanjore=${tanjoreLight.values["surface/page"]} peacock=${peacockLight.values["surface/page"]}`,
      );
      const expectedTanjoreLight = tokens.semantic.byThemeAndAppearance.Tanjore.light;
      check(
        "scoped tanjore panel matches Tanjore/light from tokens.json exactly",
        (tanjoreLight.values["surface/page"] ?? "").toUpperCase() ===
          expectedTanjoreLight["surface/page"].toUpperCase(),
      );
    } else {
      check("found peacock/light and tanjore/light panels to compare", false);
    }

    // ---- data-theme WITHOUT data-appearance ----
    // Layer 1 is keyed by [data-theme] and layer 2 by [data-appearance], so a
    // card that sets only the theme used to keep the ancestor's ALREADY
    // RESOLVED semantic colours — its own primitives were live but nothing
    // read them. themes.css now re-declares layer 2 for scoped descendants, so
    // `data-theme` alone means "this theme, the page's appearance". The Our
    // Themes cards depend on it: appearance is the visitor's and is not known
    // at build time (docs/STAGE-0-NOTES.md §41).
    const scoped = await page.evaluate(() => {
      const read = (el) => {
        const cs = getComputedStyle(el);
        const hex = (name) => cs.getPropertyValue(name).trim().toUpperCase();
        return {
          surfaceRaised: hex("--nid-surface-raised"),
          textPrimary: hex("--nid-text-primary"),
        };
      };
      const probe = (appearance, attrs) => {
        const prev = document.documentElement.getAttribute("data-appearance");
        document.documentElement.setAttribute("data-appearance", appearance);
        const el = document.createElement("div");
        for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
        document.body.appendChild(el);
        const out = read(el);
        el.remove();
        if (prev === null) document.documentElement.removeAttribute("data-appearance");
        else document.documentElement.setAttribute("data-appearance", prev);
        return out;
      };
      return {
        themeOnlyLight: probe("light", { "data-theme": "tanjore" }),
        themeOnlyDark: probe("dark", { "data-theme": "tanjore" }),
        bothLight: probe("dark", { "data-theme": "tanjore", "data-appearance": "light" }),
        bothDark: probe("light", { "data-theme": "tanjore", "data-appearance": "dark" }),
      };
    });
    const tanjore = tokens.semantic.byThemeAndAppearance.Tanjore;
    for (const [label, got, want] of [
      ["light page", scoped.themeOnlyLight, tanjore.light],
      ["dark page", scoped.themeOnlyDark, tanjore.dark],
    ]) {
      check(
        `data-theme only, inside a ${label}: surface/raised is Tanjore's for that appearance`,
        got.surfaceRaised === want["surface/raised"].toUpperCase(),
        `${got.surfaceRaised} vs ${want["surface/raised"]}`,
      );
      check(
        `data-theme only, inside a ${label}: text/primary is Tanjore's for that appearance`,
        got.textPrimary === want["text/primary"].toUpperCase(),
        `${got.textPrimary} vs ${want["text/primary"]}`,
      );
    }
    // An element that declares BOTH still wins over the page, which is what
    // /swatch and the theme menu rely on — and is why the descendant rule
    // excludes self-declaring elements.
    for (const [label, got, want] of [
      ["light-in-dark", scoped.bothLight, tanjore.light],
      ["dark-in-light", scoped.bothDark, tanjore.dark],
    ]) {
      check(
        `data-theme + data-appearance (${label}) still overrides the page`,
        got.surfaceRaised === want["surface/raised"].toUpperCase(),
        `${got.surfaceRaised} vs ${want["surface/raised"]}`,
      );
    }

    // ---- grid + type assertions across the four breakpoints ----
    for (const bp of BREAKPOINTS) {
      await page.setViewportSize({ width: bp.width, height: bp.height });
      await gotoSwatch(page);

      const measured = await page.evaluate(() => {
        const style = getComputedStyle(document.documentElement);
        const num = (n) => parseFloat(style.getPropertyValue(n));
        const shell = document.querySelector("[data-nid-shell]");
        const h1 = document.querySelector(".text-h1");
        const body = document.querySelector(".text-body");
        const label = document.querySelector(".text-label");
        const bodyLg = document.querySelector(".text-body-lg");
        const bodyLgBold = document.querySelector(".text-body-lg-bold");
        const cols = [1, 2, 3, 4].map((i) => {
          const el = document.querySelector(`[data-nid-col="${i}"]`);
          return el ? el.getBoundingClientRect().left : null;
        });
        return {
          columns: num("--nid-grid-columns"),
          margin: num("--nid-grid-page-margin"),
          gap: num("--nid-grid-column-gap"),
          contentWidth: num("--nid-grid-content-width"),
          shellWidth: shell ? shell.getBoundingClientRect().width : null,
          h1Size: h1 ? parseFloat(getComputedStyle(h1).fontSize) : null,
          h1LetterSpacing: h1 ? getComputedStyle(h1).letterSpacing : null,
          h1FontWeight: h1 ? getComputedStyle(h1).fontWeight : null,
          bodySize: body ? parseFloat(getComputedStyle(body).fontSize) : null,
          labelSize: label ? parseFloat(getComputedStyle(label).fontSize) : null,
          bodyLgWeight: bodyLg ? getComputedStyle(bodyLg).fontWeight : null,
          bodyLgBoldWeight: bodyLgBold ? getComputedStyle(bodyLgBold).fontWeight : null,
          cols,
        };
      });

      const bpName = `${bp.width}px`;
      check(
        `${bpName} columns = ${bp.columns}`,
        measured.columns === bp.columns,
        String(measured.columns),
      );
      check(
        `${bpName} page margin = ${bp.margin}`,
        measured.margin === bp.margin,
        String(measured.margin),
      );
      check(
        `${bpName} column gap = ${bp.gap}`,
        measured.gap === bp.gap,
        String(measured.gap),
      );
      check(
        `${bpName} content width = ${bp.contentWidth}`,
        measured.contentWidth === bp.contentWidth,
        String(measured.contentWidth),
      );
      check(
        `${bpName} shell measured width ≈ ${bp.shellWidth}`,
        measured.shellWidth !== null &&
          Math.abs(measured.shellWidth - bp.shellWidth) <= 0.5,
        String(measured.shellWidth),
      );
      check(
        `${bpName} h1 size = ${bp.h1}`,
        measured.h1Size === bp.h1,
        String(measured.h1Size),
      );
      check(
        `${bpName} body size = ${BODY_BASE_SIZE}px`,
        measured.bodySize === BODY_BASE_SIZE,
        String(measured.bodySize),
      );
      check(
        `${bpName} label size = 14px (labels never scale)`,
        measured.labelSize === 14,
        String(measured.labelSize),
      );

      if (bp.width === 1440) {
        const expectedOrigins = [24, 378, 732, 1086];
        measured.cols.forEach((left, i) => {
          check(
            `1440px col ${i + 1} origin = ${expectedOrigins[i]}`,
            left !== null && Math.abs(left - expectedOrigins[i]) <= 0.5,
            String(left),
          );
        });
        check(
          "1440px h1 letter-spacing is a px length, not normal",
          measured.h1LetterSpacing !== "normal" && measured.h1LetterSpacing?.endsWith("px"),
          measured.h1LetterSpacing ?? "null",
        );
        check(
          "1440px h1 font-weight computes to 700",
          measured.h1FontWeight === "700",
          measured.h1FontWeight ?? "null",
        );
        // Proves the body weights reach the DOM, not just the token file:
        // Body/Large/Regular is Book (400) since §166, Light before it, and
        // Body/Large/Bold SemiBold (600).
        check(
          "1440px Body/Large/Regular font-weight computes to 400",
          measured.bodyLgWeight === "400",
          measured.bodyLgWeight ?? "null",
        );
        check(
          "1440px Body/Large/Bold font-weight computes to 600",
          measured.bodyLgBoldWeight === "600",
          measured.bodyLgBoldWeight ?? "null",
        );
      }
    }

    // ---- off-artboard viewports: the shell is fluid below 1440 ----
    for (const vp of OFF_ARTBOARD) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await gotoSwatch(page);

      const measured = await page.evaluate(() => {
        const style = getComputedStyle(document.documentElement);
        const num = (n) => parseFloat(style.getPropertyValue(n));
        const shell = document.querySelector("[data-nid-shell]");
        return {
          columns: num("--nid-grid-columns"),
          margin: num("--nid-grid-page-margin"),
          shellWidth: shell ? shell.getBoundingClientRect().width : null,
          overflow: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        };
      });

      const name = `${vp.width}px (off-artboard)`;
      check(
        `${name} columns = ${vp.columns}`,
        measured.columns === vp.columns,
        String(measured.columns),
      );
      check(
        `${name} page margin = ${vp.margin}`,
        measured.margin === vp.margin,
        String(measured.margin),
      );
      check(
        `${name} shell measured width ≈ ${vp.shellWidth} (min(viewport, 1440))`,
        measured.shellWidth !== null &&
          Math.abs(measured.shellWidth - vp.shellWidth) <= 0.5,
        String(measured.shellWidth),
      );
      check(
        `${name} no horizontal overflow`,
        measured.overflow === measured.innerWidth,
        `scrollWidth ${measured.overflow} vs innerWidth ${measured.innerWidth}`,
      );
    }

    // ---- no-flash: the inline THEME_SCRIPT must set both attributes before
    // any other script runs, even on a throttled CPU, on every <html> tree
    // in the app (the locale layout, the in-locale not-found, and the
    // global not-found — all three share HeadShell). Seed localStorage via
    // addInitScript so it's in place before THEME_SCRIPT's own first read,
    // throttle the CPU via CDP, then check the attributes immediately on
    // navigation commit — before the rest of the page has had a chance to
    // paint a wrong frame and self-correct.
    const NO_FLASH_TARGETS = [
      { label: "/en/swatch (locale layout)", url: `${BASE}/en/swatch` },
      {
        label: "/en/some-garbage-url (in-locale not-found)",
        url: `${BASE}/en/some-garbage-url`,
      },
    ];

    for (const target of NO_FLASH_TARGETS) {
      const context = await browser.newContext();
      await context.addInitScript(() => {
        localStorage.setItem("nid-theme", "tanjore");
        localStorage.setItem("nid-appearance", "dark");
      });
      const flashPage = await context.newPage();
      const client = await context.newCDPSession(flashPage);
      await client.send("Emulation.setCPUThrottlingRate", { rate: 6 });
      // domcontentloaded fires once the initial document (including the
      // inline THEME_SCRIPT, a synchronous <head> script) has finished
      // parsing and running, but before React hydrates — the right point to
      // catch a flash of the wrong default before anything has had a chance
      // to correct it. ("commit" fires before any HTML has parsed at all —
      // the attributes would always read null there, not "wrong default".)
      await flashPage.goto(target.url, { waitUntil: "domcontentloaded" });
      const attrs = await flashPage.evaluate(() => ({
        theme: document.documentElement.getAttribute("data-theme"),
        appearance: document.documentElement.getAttribute("data-appearance"),
      }));
      check(
        `no-flash ${target.label}: data-theme is tanjore on first parse`,
        attrs.theme === "tanjore",
        attrs.theme ?? "null",
      );
      check(
        `no-flash ${target.label}: data-appearance is dark on first parse`,
        attrs.appearance === "dark",
        attrs.appearance ?? "null",
      );
      await context.close();
    }

    // The global app/not-found.tsx (reached only when [locale]/layout.tsx
    // itself throws notFound() — an invalid/absent locale segment on a
    // request the proxy didn't rewrite) is a documented exception, not a
    // bug: Next can't stream that response's real <html> as the initial
    // document, because the layout that defines <html> is the very thing
    // failing. It sends a generic bootstrap shell instead and reconciles the
    // real tree client-side — and React never executes a <script> tag
    // reached by client-side reconciliation (confirmed via console: "Scripts
    // inside React components are never executed when rendering on the
    // client"). THEME_SCRIPT genuinely cannot run on this path; there's no
    // CPU-throttling trick that fixes it. What we can verify instead: the
    // page still resolves to a valid (default) theme rather than rendering
    // unstyled, and still shows the right content — see docs/STAGE-0-NOTES.md.
    {
      const context = await browser.newContext();
      await context.addInitScript(() => {
        localStorage.setItem("nid-theme", "tanjore");
        localStorage.setItem("nid-appearance", "dark");
      });
      const flashPage = await context.newPage();
      await flashPage.goto(`${BASE}/some-file.xyz`, { waitUntil: "load" });
      await flashPage.waitForTimeout(500);
      const state = await flashPage.evaluate(() => ({
        theme: document.documentElement.getAttribute("data-theme"),
        bodyBg: getComputedStyle(document.body).backgroundColor,
        bodyText: document.body.innerText,
      }));
      check(
        "/some-file.xyz (global not-found): known limitation — THEME_SCRIPT does not run (see comment above), defaults to peacock/light via themes.css's :root fallback rather than the stored preference",
        state.theme === null,
        `data-theme=${state.theme ?? "null"}`,
      );
      check(
        "/some-file.xyz (global not-found): still resolves a real background colour, not transparent/unstyled",
        state.bodyBg !== "rgba(0, 0, 0, 0)" && state.bodyBg !== "",
        state.bodyBg,
      );
      check(
        "/some-file.xyz (global not-found): still renders its own content",
        state.bodyText.includes("National Institute of Design"),
        state.bodyText,
      );
      await context.close();
    }

    await browser.close();
  } finally {
    server.kill();
  }

  console.log(`PASS ${OK.length}`);
  for (const f of FAIL) console.log("  FAIL:", f);
  process.exit(FAIL.length ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
