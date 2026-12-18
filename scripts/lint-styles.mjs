#!/usr/bin/env node
// Fails on any loose style: a class, inline style or CSS value that is not a
// token of the design system (design/SYSTEM.md §13, §14). The allowlists come
// from src/lib/design-system.json, which design/generate.py writes, so adding a
// token there is the only way to allow a new value.
//
// It reads raw text and does not parse code. In TS/TSX it checks every string
// that looks like a class list (every token in it that names a utility it
// polices; other words are ignored), and every `style={...}`. In CSS it checks
// every declaration that is not a custom property.
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "src");
const SYSTEM = JSON.parse(readFileSync(path.join(SRC, "lib", "design-system.json"), "utf8"));

// Generated, or content: not hand-written styling.
const SKIP = [
  "src/styles/themes.css",
  "src/styles/system.css",
  "src/styles/faculty-fields.css",
  "src/lib/content/",
];
// May name primitives (design/SYSTEM.md §15).
const PRIMITIVES_OK = ["src/components/swatch/", "src/app/[locale]/swatch/", "src/components/dev/"];

// ---------------------------------------------------------------- allowlists
const slug = (s) => s.replace("/", "-");
const SEMANTIC = new Set(SYSTEM.colour.semantic.map((t) => slug(t.name)));
const PRIMITIVE = new Set(
  SYSTEM.colour.ramps.flatMap((r) => SYSTEM.colour.steps.map((s) => `${r}-${s}`)),
);
const ALPHA = new Set(SYSTEM.colour.alpha.map(String));
const TYPE = new Set(SYSTEM.type.styles.map((c) => c.class.slice("text-".length)));
const STEPS = new Set(SYSTEM.spacing.scale.map((s) => String(s.step)));
const SPACES = new Set(SYSTEM.spacing.named.map((s) => s.name));
const SIZES = new Set(SYSTEM.sizes.map((s) => s.name));
const CONTAINERS = new Set(SYSTEM.containers.map((c) => c.name));
const RADIUS = new Set(SYSTEM.radius.map((r) => r.name));
const SHADOWS = new Set(SYSTEM.shadows.map((s) => s.name));
const BLUR = new Set(SYSTEM.blur.map((b) => b.name));
const EASE = new Set(SYSTEM.motion.easings.map((e) => e.name));
const ANIMATE = new Set(SYSTEM.motion.animations.map((a) => a.name));
const DURATION = new Set(SYSTEM.motion.durations.filter((d) => d.class).map((d) => d.name));
const LAYERS = new Set(SYSTEM.layers.map((l) => l.name));
const ASPECT = new Set(SYSTEM.aspects.map((a) => a.name));
const FAMILIES = new Set(SYSTEM.type.families.map((f) => f.key));
const STROKE = new Set(["0", "1", "2"]);
const TW_PALETTE =
  /^(black|white|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)(-\d+)?(\/\d+)?$/;
const FOCUS_OFFSET = new Set(["0", "1", "2", "12"]);

// Custom utilities written with @utility in hand-written CSS: whole classes.
const CUSTOM = new Set();
for (const f of ["src/app/globals.css"]) {
  for (const m of readFileSync(path.join(ROOT, f), "utf8").matchAll(/@utility\s+([\w-]+)/g)) {
    CUSTOM.add(m[1]);
  }
}

// --------------------------------------------------------------- the checker
const SIDES = "(?:x|y|t|r|b|l|s|e|tl|tr|br|bl|ss|se|es|ee)";
const SPACING_RE =
  /^(?:p[xytrblse]?|m[xytrblse]?|gap(?:-[xy])?|space-[xy]|inset(?:-[xy])?|top|right|bottom|left|start|end|scroll-m[xytrblse]?|scroll-p[xytrblse]?|translate-[xy]|indent|border-spacing(?:-[xy])?)-(.+)$/;
const SIZING_RE = /^(?:w|h|size|min-w|min-h|max-w|max-h|basis)-(.+)$/;
const INT = /^\d+$/;
const FRACTION = /^\d+\/\d+$/;

// An arbitrary value may hold tokens and the arithmetic that combines them, but
// no number of its own (design/SYSTEM.md §13).
function arbitraryOk(inner) {
  const v = inner
    .replace(/var\(--[\w-]+\)/g, "")
    .replace(/(?<![\d.])100(?:cq[iwhb]|d?s?l?v[wh]|%)/g, "") // the whole container or viewport
    .replace(/--[\w-]+/g, "")
    .replace(/minmax\(0,1fr\)/g, "")
    .replace(/(?<![\d.])1fr/g, "")
    .replace(/(^|[^\w.])0(?![\w.])/g, "$1");
  return !/\d/.test(v);
}

function colourOk(v, file) {
  const [name, alpha] = v.split("/");
  if (alpha !== undefined && !ALPHA.has(alpha)) return `alpha /${alpha} is not on the scale`;
  if (["transparent", "current", "inherit", "none"].includes(name)) return null;
  if (SEMANTIC.has(name)) return null;
  if (PRIMITIVE.has(name)) {
    return PRIMITIVES_OK.some((p) => file.startsWith(p)) ? null : `primitive ${name}: name a semantic token`;
  }
  return undefined; // not a colour
}

function checkUtility(u, file) {
  if (CUSTOM.has(u)) return null;
  const neg = u.startsWith("-");
  if (neg) u = u.slice(1);

  // Arbitrary property: [mask-image:...]
  if (/^\[[\w-]+:.+\]$/.test(u)) {
    return arbitraryOk(u) ? null : "arbitrary property with a raw value";
  }
  if (u.startsWith("[")) return null; // a selector string, not a class
  // Arbitrary value or variable: prefix-[...] / prefix-(--x)
  const arb = u.match(/^([\w-]+?)-\[(.*)\]$/);
  if (arb) return arbitraryOk(arb[2]) ? null : `raw value in [${arb[2]}]`;
  if (/^[\w-]+?-\(--[\w-]+\)$/.test(u)) return null;

  let m;
  if ((m = u.match(SPACING_RE))) {
    const v = m[1];
    if (STEPS.has(v) || SPACES.has(v) || SIZES.has(v) || ["auto", "full"].includes(v)) return null;
    if (FRACTION.test(v) && /^(inset|top|right|bottom|left|start|end|translate)/.test(u)) return null;
    if (u.startsWith("space-") && v === "reverse") return null;
    return `${v} is not a step of the spacing scale or a named space`;
  }
  if ((m = u.match(SIZING_RE))) {
    const v = m[1];
    if (v === "0" || SIZES.has(v) || SPACES.has(v)) return null;
    if (/^(max-w|w|basis)-/.test(u) && CONTAINERS.has(v)) return null;
    if (["auto", "full", "screen", "svh", "lvh", "dvh", "svw", "dvw", "min", "max", "fit", "none", "lh"].includes(v)) return null;
    if (FRACTION.test(v)) return null;
    return `${v} is not a named size`;
  }
  if ((m = u.match(/^text-(.+)$/))) {
    const v = m[1];
    if (TYPE.has(v)) return null;
    if (["left", "center", "right", "justify", "start", "end", "wrap", "nowrap", "balance", "pretty", "ellipsis", "clip"].includes(v)) return null;
    const c = colourOk(v, file);
    if (c !== undefined) return c;
    return `text-${v} is neither a type style nor a semantic colour`;
  }
  if ((m = u.match(/^font-(.+)$/))) {
    return FAMILIES.has(m[1]) ? null : `font-${m[1]}: weight comes with the type step (text-<step>-<weight>)`;
  }
  if (/^(tracking|leading)-/.test(u)) return "tracking and leading come with the type step";
  if ((m = u.match(/^bg-(.+)$/))) {
    const v = m[1];
    if (/^(cover|contain|center|top|bottom|left|right|no-repeat|repeat.*|fixed|local|scroll|clip-.+|origin-.+|none|auto|blend-.+)$/.test(v)) return null;
    const c = colourOk(v, file);
    if (c !== undefined) return c;
    return `bg-${v} is not a semantic colour`;
  }
  if ((m = u.match(new RegExp(`^border(?:-${SIDES})?(?:-(.+))?$`)))) {
    const v = m[1];
    if (v === undefined || STROKE.has(v)) return null;
    if (["solid", "dashed", "dotted", "double", "hidden", "none", "collapse", "separate"].includes(v)) return null;
    const c = colourOk(v, file);
    if (c !== undefined) return c;
    return `border ${v}: widths are 0, 1, 2`;
  }
  if ((m = u.match(/^(outline|ring|ring-offset|divide-[xy]|divide|stroke|decoration|fill|accent|caret|placeholder|from|via|to)(?:-(.+))?$/))) {
    const [, kind, v] = m;
    if (v === undefined) return null;
    if (kind === "outline" && v.startsWith("offset-")) {
      return FOCUS_OFFSET.has(v.slice(7)) ? null : `outline-offset-${v.slice(7)}: offsets are 1, 2, 12`;
    }
    if (STROKE.has(v)) return null;
    if (["none", "hidden", "solid", "dashed", "dotted", "double", "inset", "reverse", "auto", "from-font", "wavy"].includes(v)) return null;
    const c = colourOk(v, file);
    if (c !== undefined) return c;
    if (TW_PALETTE.test(v)) return `${kind}-${v} is not a semantic colour`;
    if (/^(caret|accent|placeholder|fill|from|via|to)$/.test(kind)) return null; // not a class: "caret-down"
    return `${kind}-${v}: widths are 0, 1, 2`;
  }
  if ((m = u.match(/^underline-offset-(.+)$/))) {
    return STEPS.has(m[1]) || m[1] === "auto" ? null : `underline-offset-${m[1]} is off the scale`;
  }
  if ((m = u.match(/^rounded(?:-(?:t|r|b|l|s|e|tl|tr|br|bl|ss|se|es|ee))?(?:-(.+))?$/))) {
    if (m[1] === undefined) return "bare rounded: name a radius (rounded-chip, rounded-circle…)";
    return RADIUS.has(m[1]) ? null : `rounded-${m[1]} is not a named radius`;
  }
  if ((m = u.match(/^shadow-(.+)$/))) return SHADOWS.has(m[1]) || m[1] === "none" ? null : `shadow-${m[1]} is not a named shadow`;
  if (u === "shadow") return "bare shadow: name one";
  if ((m = u.match(/^(?:backdrop-)?blur-(.+)$/))) return BLUR.has(m[1]) || m[1] === "none" ? null : `blur ${m[1]} is not named`;
  if ((m = u.match(/^opacity-(.+)$/))) return ALPHA.has(m[1]) ? null : `opacity-${m[1]} is not on the alpha scale`;
  if ((m = u.match(/^z-(.+)$/))) return LAYERS.has(m[1]) || m[1] === "auto" ? null : `z-${m[1]}: name a layer`;
  if ((m = u.match(/^duration-(.+)$/))) return DURATION.has(m[1]) ? null : `duration-${m[1]}: fast, medium or slow`;
  if ((m = u.match(/^delay-(.+)$/))) return `delay-${m[1]}: a delay is a motion token, set in CSS`;
  if ((m = u.match(/^ease-(.+)$/))) return EASE.has(m[1]) || ["linear", "initial"].includes(m[1]) ? null : `ease-${m[1]} is not a named easing`;
  if ((m = u.match(/^animate-(.+)$/))) return ANIMATE.has(m[1]) || m[1] === "none" ? null : `animate-${m[1]} is not a named animation`;
  if ((m = u.match(/^aspect-(.+)$/))) return ASPECT.has(m[1]) || ["square", "auto"].includes(m[1]) ? null : `aspect-${m[1]} is not a named ratio`;
  if ((m = u.match(/^(scale|rotate|skew)(?:-[xyz])?-(.+)$/))) return `${m[1]}: no transforms (CLAUDE.md, Icons and motion)`;
  if ((m = u.match(/^(?:line-clamp|grid-cols|grid-rows|col-span|row-span|col-start|col-end|row-start|row-end|order|columns)-(.+)$/))) {
    return INT.test(m[1]) || /^(none|full|auto|subgrid|first|last|page)$/.test(m[1]) ? null : `${u}: a count, or a token`;
  }
  if ((m = u.match(/^flex-(.+)$/))) {
    return /^(1|auto|initial|none|row|row-reverse|col|col-reverse|wrap|wrap-reverse|nowrap)$/.test(m[1])
      ? null
      : `flex-${m[1]}: use flex-1|auto|none and basis-<size>`;
  }
  if ((m = u.match(/^(?:grow|shrink)(?:-(.+))?$/))) return m[1] === undefined || m[1] === "0" ? null : `${u}: grow and shrink are 0 or 1`;
  if ((m = u.match(/^perspective-/))) return "perspective is not in the system";
  return null; // not a utility this lint polices
}

// Splits a class off its variants (hover:, tablet:, [&>svg]:, data-[x]:…).
function utilityOf(token) {
  let depth = 0;
  let last = 0;
  for (let i = 0; i < token.length; i++) {
    const ch = token[i];
    if (ch === "[" || ch === "(") depth++;
    else if (ch === "]" || ch === ")") depth--;
    else if (ch === ":" && depth === 0) last = i + 1;
  }
  return token.slice(last).replace(/^!/, "").replace(/!$/, "");
}

// ------------------------------------------------------------------ sources
function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(tsx?|css)$/.test(entry)) out.push(full);
  }
  return out;
}

const violations = [];
const report = (file, text, index, msg) => {
  const line = text.slice(0, index).split("\n").length;
  violations.push(`${file}:${line}: ${msg}`);
};

// Strings that read as a class list: one or more tokens, each class-shaped.
const STRING_RE = /"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g;
const CLASSISH = /^[!-]?[a-z@[(*][\w\-/.:[\]()&>*~+=,%#'"!@]*$/;

// Motion run from script (element.animate) reads its values from the system
// through src/lib/system.ts; a raw easing or perspective in script is loose.
const SCRIPT_RAW = /cubic-bezier\(|steps\(\d|perspective\(\d|\.style\.(?:zIndex|opacity|transition\w*|animation\w*|fontSize|lineHeight|letterSpacing|fontWeight|color|background\w*|padding\w*|margin\w*|gap)\s*=\s*[`"'\d]/g;

function lintScript(file, text) {
  for (const m of text.matchAll(SCRIPT_RAW)) {
    report(file, text, m.index, `${m[0]}…: a raw style value in script (use a class, or src/lib/system.ts)`);
  }
  const code = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " ")).replace(/(^|[^:"'`])\/\/[^\n]*/g, (c, p) => p + c.slice(p.length).replace(/[^\n]/g, " "));
  for (const m of code.matchAll(STRING_RE)) {
    // A token's name handed to src/lib/system.ts (durationS("ring-step")), not a class list.
    if (/\b(?:durationMs|durationS|easing|size|sizePx)\(\s*$/.test(code.slice(Math.max(0, m.index - 16), m.index))) continue;
    const body = (m[1] ?? m[2] ?? m[3] ?? "").replace(/\$\{[^}]*\}/g, " ");
    if (!body.trim() || /\s{2,}\S+\s{2,}/.test(body) && body.includes(". ")) continue;
    const tokens = body.split(/\s+/).filter(Boolean);
    if (!tokens.every((t) => CLASSISH.test(t))) continue;
    for (const t of tokens) {
      const msg = checkUtility(utilityOf(t), file);
      if (msg) report(file, code, m.index, `${t}: ${msg}`);
    }
  }
  // Inline style: an object literal of custom properties, nothing else.
  for (const m of code.matchAll(/\bstyle=\{\s*/g)) {
    const start = m.index + m[0].length;
    if (code[start] !== "{") {
      report(file, code, m.index, "style={…} must be an object literal of custom properties");
      continue;
    }
    let depth = 0;
    let end = start;
    for (; end < code.length; end++) {
      if (code[end] === "{") depth++;
      else if (code[end] === "}" && --depth === 0) break;
    }
    const obj = code.slice(start + 1, end);
    for (const k of obj.matchAll(/(?:^|[,{\n])\s*(\.\.\.[\w.]+|[A-Za-z_$][\w$]*|"[^"]*"|'[^']*'|\[[^\]]+\])\s*(?=:|,|$)/g)) {
      const key = k[1];
      if (/^["']--/.test(key)) continue;
      report(file, code, m.index, `style key ${key}: an inline style may only set a --custom-property`);
    }
  }
}

const LENGTH = /(^|[^\w.-])-?(\d*\.)?\d+(px|rem|em|vw|vh|svh|dvh|lvh|lh|cap|ch|ex|vmin|vmax|cqi|cqw|cqh|cqb)\b/;
const TIME = /(^|[^\w.-])(\d*\.)?\d+m?s\b/;
const NAMED_COLOUR = /\b(red|blue|green|black|white|gr[ae]y|silver|orange|yellow|purple|pink)\b/;

function lintCss(file, text) {
  let css = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
  css = css.replace(/@property[^{]*\{[^}]*\}/g, (c) => c.replace(/[^\n]/g, " "));
  // Lookbehind, not a consumed [;{]: the previous declaration's ";" ends it.
  for (const m of css.matchAll(/(?<=[;{]|^)(\s*)([-\w]+)\s*:\s*([^;{}]+);/gm)) {
    const [, , prop, value] = m;
    if (prop.startsWith("--")) continue;
    const v = value
      .replace(/var\(--[\w-]+(?:,[^)]*)?\)/g, "")
      .replace(/--[\w-]+/g, "")
      .replace(/(?<![\d.])100(?:cq[iwhb]|d?s?l?v[wh])\b/g, ""); // the whole container or viewport
    const at = m.index + m[1].length;
    if (/#[0-9a-fA-F]{3,8}\b|\b(rgba?|hsla?|oklch|oklab|lab|lch|color)\(/.test(v)) report(file, css, at, `${prop}: a colour literal`);
    else if (NAMED_COLOUR.test(v) && !(/^(-webkit-)?mask/.test(prop) && !/\b(red|blue|green|gr[ae]y|silver|orange|yellow|purple|pink)\b/.test(v))) {
      report(file, css, at, `${prop}: a named colour (only a mask's black/white)`);
    }
    if (LENGTH.test(v)) report(file, css, at, `${prop}: ${value.trim()} has a raw length`);
    if (TIME.test(v) && !/(^|[^\w.])0m?s\b/.test(v.match(TIME)[0])) report(file, css, at, `${prop}: ${value.trim()} has a raw duration`);
    if (/cubic-bezier\(/.test(v)) report(file, css, at, `${prop}: a raw easing`);
    if (/^(z-index|opacity)$/.test(prop) && !/^\s*(0|1|auto|inherit)?\s*$/.test(v)) report(file, css, at, `${prop}: ${value.trim()} is not a token`);
    if (/^(font-size|line-height|letter-spacing|font-weight)$/.test(prop) && !/^\s*(inherit|normal|bolder|lighter)?\s*$/.test(v)) {
      report(file, css, at, `${prop}: ${value.trim()} comes from a type token`);
    }
  }
}

for (const full of walk(SRC)) {
  const file = path.relative(ROOT, full);
  if (SKIP.some((s) => file === s || file.startsWith(s))) continue;
  const text = readFileSync(full, "utf8");
  if (file.endsWith(".css")) lintCss(file, text);
  else lintScript(file, text);
}

if (violations.length) {
  console.error(`lint-styles: ${violations.length} loose style${violations.length === 1 ? "" : "s"} (design/SYSTEM.md):`);
  for (const v of violations) console.error("  " + v);
  process.exit(1);
}
console.log("lint-styles: every class, inline style and CSS value is a token");
