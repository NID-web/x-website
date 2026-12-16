#!/usr/bin/env node
// Runs after `next build` (package.json "build"): one block that says which of
// the three outcomes this build is (src/lib/api/build-mode.ts) and what the CMS
// actually gave it. Content is never counted (STAGE-0-NOTES §126): the build has
// already failed on any request that could not be answered or broke the
// contract; this reports, and exits non-zero only if the report itself shows a
// LIVE build that should not exist.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NEXT = path.join(ROOT, ".next");
const REPORT = path.join(NEXT, "cms-build-report.jsonl");

const events = existsSync(REPORT)
  ? readFileSync(REPORT, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l))
  : [];
const manifest = JSON.parse(readFileSync(path.join(NEXT, "prerender-manifest.json"), "utf8"));
const appRoutes = Object.values(JSON.parse(readFileSync(path.join(NEXT, "app-path-routes-manifest.json"), "utf8")));

const first = events[0];
const mode = first?.mode ?? "fixture";
const required = Boolean(first?.required);

// Last word per key: every worker reports what it saw, and they agree.
const byKey = (type, key) => new Map(events.filter((e) => e.t === type).map((e) => [e[key], e]));
const docs = byKey("doc", "path");
const paging = byKey("paging", "type");
const gates = byKey("gate", "page");
const routes = byKey("routes", "route");

// The site's languages (src/i18n/routing.ts: "hi" only with NEXT_PUBLIC_HINDI=on,
// STAGE-0-NOTES §136). A page's is its first segment; a CMS request's is its
// `lang` parameter, which client.ts adds to every one. A media HEAD has none.
const LOCALES = ["en", "hi"];
const localeOf = (route) => LOCALES.find((l) => route === `/${l}` || route.startsWith(`/${l}/`));
const langOf = (url) => /[?&]lang=([a-z]+)/.exec(url)?.[1] ?? null;
/** "en 94 · hi 94" for the languages present, in LOCALES order, then the rest. */
function perLanguage(items, keyOf, rest = "other") {
  const counts = new Map();
  for (const item of items) {
    const key = keyOf(item) ?? rest;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const order = [...LOCALES, ...[...counts.keys()].filter((k) => !LOCALES.includes(k)).sort()];
  return order.filter((k) => counts.has(k)).map((k) => `${k} ${counts.get(k)}`).join(" · ");
}

// Prerendered routes, grouped by the dynamic route they came from.
const pages = Object.entries(manifest.routes).filter(([p]) => localeOf(p));
const languages = new Set(pages.map(([p]) => localeOf(p)));
const bySrc = new Map();
for (const [p, r] of pages) {
  if (r.srcRoute && r.srcRoute.includes("[slug]")) bySrc.set(r.srcRoute, [...(bySrc.get(r.srcRoute) ?? []), p]);
}

// Redirects prerendered as 308s (a fixture slug the CMS serves under its own).
const redirects = [];
(function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (f.endsWith(".meta")) {
      const meta = JSON.parse(readFileSync(p, "utf8"));
      if (meta.status === 308) redirects.push(`${path.relative(path.join(NEXT, "server/app"), p).replace(/\.meta$/, "")} → ${meta.headers?.location}`);
    }
  }
})(path.join(NEXT, "server", "app"));

const failedDocs = [...docs.values()].filter((d) => !d.ok);
const shortPaging = [...paging.values()].filter((p) => p.got !== p.total);
const withheld = [...gates.values()].reduce((n, g) => n + g.unlinked + g.dropped, 0);

// STAGE-0-NOTES §133. A [locale] route is prerendered, never rendered on every
// request (ƒ): every one of them is a prerendered route Next lists in
// dynamicRoutes, and one missing from it is ƒ. In a LIVE build with refresh
// on, every prerendered page must also carry a revalidate time — every page
// reads the CMS through the chrome — or the server would never refresh it:
// that page read the CMS outside client.ts's cmsCached.
const renderedPerRequest = appRoutes.filter((r) => r.startsWith("/[locale]") && !(r in manifest.dynamicRoutes));
const isr = events.findLast((e) => e.t === "isr");
const refreshSeconds = mode === "live" ? (isr?.seconds ?? null) : null;
const neverRefreshed = refreshSeconds
  ? pages.filter(([, r]) => typeof r.initialRevalidateSeconds !== "number").map(([p]) => p)
  : [];
const bad =
  renderedPerRequest.length || neverRefreshed.length || (mode === "live" && (failedDocs.length || shortPaging.length));

const W = 78;
// A media HEAD's key is its full URL; the origin adds nothing at this width.
const short = (p) => p.replace(/^https?:\/\/[^/]+/, "").slice(0, 52);
const line = (s = "") => console.log(`│ ${s}`);
console.log(`┌${"─".repeat(W)}`);
if (mode === "fixture") {
  line("MODE       FIXTURE — CMS_API_URL not set. Fixtures only. NOT a deployable build.");
} else {
  line(`MODE       ${bad ? "LIVE — BUT FAILED (see below)" : "LIVE"} — CMS_API_URL set${required ? ", CMS required" : ""}`);
}
line(`PAGES      ${pages.length} prerendered${languages.size > 1 ? ` (${perLanguage(pages, ([p]) => localeOf(p))})` : ""}`);
for (const [src, routed] of bySrc) {
  const r = routes.get(src.replace(/^\/\[locale\]/, ""));
  line(
    `           ${src.replace(/^\/\[locale\]/, "")}: ${routed.length} routes` +
      (languages.size > 1 ? ` (${perLanguage(routed, localeOf)})` : "") +
      (r ? ` (${r.fromFeed} from the CMS feed, ${r.fromLists ?? 0} from the list endpoints only, ${r.fixtureOnly} fixture-only)` : ""),
  );
}
line(`REDIRECTS  ${redirects.length ? redirects.join("; ") : "none"}`);
line(
  mode !== "live"
    ? "ISR        none: a FIXTURE build is static"
    : refreshSeconds
      ? `ISR        every ${refreshSeconds}s and on the CMS webhook: ${pages.length - neverRefreshed.length} of ${pages.length} pages refresh`
      : "ISR        OFF (CMS_REVALIDATE_SECONDS=off): every page static until the next build",
);
for (const p of neverRefreshed) line(`   ✗ ${p} never refreshes: it read the CMS outside cmsCached (client.ts)`);
for (const r of renderedPerRequest) line(`   ✗ ${r} renders on every request (ƒ): a [locale] route must be prerendered`);
if (mode === "live") {
  line(`DOCUMENTS  ${docs.size} fetched, ${failedDocs.length} failed (${perLanguage(docs.keys(), langOf, "no lang")})`);
  // build-cache.ts: one fetch per URL across every process of the build. The
  // wrapper (with-cms-cache.mjs) appends its ledger here; without it (a bare
  // `next build`) the cache is off and duplicates are possible.
  const fetched = events.filter((e) => e.t === "fetch");
  const cached = events.filter((e) => e.t === "cached");
  line(
    fetched.length
      ? `CACHE      fetched ${fetched.length}, distinct ${new Set(fetched.map((e) => e.key)).size}, served from cache ${cached.length}`
      : "CACHE      off (next build ran without scripts/with-cms-cache.mjs)",
  );
  // Every request that reached the CMS, by language: Hindi doubles the
  // documents and lists, not the media HEADs (§136).
  if (fetched.length) {
    line(`REQUESTS   ${perLanguage(fetched, (e) => (e.key.startsWith("HEAD ") ? "media" : langOf(e.key)), "no lang")}`);
  }
  // client.ts waits out a 429 during a build; every worker reports its own.
  const retries = events.filter((e) => e.t === "retry");
  const waited = retries.reduce((n, e) => n + e.waitedMs, 0) / 1000;
  line(`RATE LIMIT ${retries.length} 429s retried, ${waited}s waited`);
  // A timeout, a reset or a 502/503/504 is retried too (§84). A failure that
  // outlasts its attempts ends a LIVE build before this runs, so "failed" is
  // non-zero only in a build that was allowed to fall back.
  const transient = events.filter((e) => e.t === "transient");
  const transientFailed = events.filter((e) => e.t === "transient-failed");
  line(`TIMEOUTS   ${transient.length} retried, ${transientFailed.length} failed (timeouts, resets, 502/503/504)`);
  for (const e of [...transient, ...transientFailed]) {
    line(`   ${e.t === "transient" ? "↻" : "✗"} ${short(e.path).padEnd(52)} ${e.reason}, attempt ${e.attempt ?? e.attempts}`);
  }
  // Each URL's answering attempt, waits excluded, from the process that fetched.
  const slowest = [...byKey("timing", "path").values()].sort((a, b) => b.ms - a.ms).slice(0, 5);
  line(`SLOWEST    ${slowest.length ? "" : "none recorded"}`);
  for (const e of slowest) line(`   ${short(e.path).padEnd(52)} ${(e.ms / 1000).toFixed(1)}s${e.attempts > 1 ? `, attempt ${e.attempts}` : ""}`);
  for (const d of [...docs.values()].sort((a, b) => a.path.localeCompare(b.path))) {
    const size = d.ok
      ? [d.sections !== undefined && `${d.sections} sections`, d.items !== undefined && `${d.items} items`].filter(Boolean).join(", ")
      : `FAILED: ${d.reason}`;
    line(`   ${d.ok ? " " : "✗"} ${d.path.slice(0, 52).padEnd(52)} ${size}`);
  }
  // One HEAD per media file a slot checks (media.ts mediaExists), per build.
  const heads = byKey("head", "url");
  const missing = [...heads.values()].filter((h) => !h.ok);
  const unchecked = [...heads.values()].filter((h) => h.unchecked);
  line(
    `MEDIA      ${heads.size} files checked (HEAD), ${missing.length} missing` +
      (unchecked.length ? `, ${unchecked.length} unchecked (no usable answer from a host outside the CMS, kept)` : ""),
  );
  for (const h of missing) line(`   ✗ ${h.url.slice(0, 60)} ${h.status || "no response"}`);
  // getArticle.ts: the list endpoints' pages against their own pagination.total.
  for (const p of shortPaging) line(`   ✗ paging ${p.type}: ${p.got} unique items, pagination.total ${p.total}`);
}
// The header menu's source (getSiteChrome.ts). A CMS menu replaces the static
// one whole, and its missing sections are not filled in from it (§85).
const menu = events.findLast((e) => e.t === "menu");
if (menu) {
  line(
    `MENU       ${menu.source === "cms" ? "CMS" : "static"}, ${menu.sections} sections` +
      (menu.lacks.length ? `; lacks ${menu.lacks.join(", ")} (CMS NavItem has no URL field)` : ""),
  );
}
// CMS-owned pages whose document is not published (src/lib/content/published.ts,
// STAGE-0-NOTES §127): not generated and linked from nowhere. Loud on purpose,
// and never a failure — unpublishing a page is an editor's decision.
const unpublished = [...byKey("unpublished", "path").values()];
if (unpublished.length) {
  line(`UNPUBLISHED ${unpublished.length} CMS page${unpublished.length === 1 ? "" : "s"} not published — not generated, not linked`);
  for (const u of unpublished.sort((a, b) => a.path.localeCompare(b.path))) line(`   ✗ ${u.path} (${u.slug}): ${u.reason === "404" ? "HTTP 404" : u.reason}`);
}
// LIVE: what a CMS-owned page no longer shows because the CMS does not send it
// (src/lib/content/cms-only.ts) — the CMS team's content to-do list, per page
// in the build log ("removed in LIVE").
const removed = [...byKey("removed", "path").values()];
if (removed.length) {
  line(`REMOVED    ${removed.reduce((n, r) => n + r.units.length, 0)} units the CMS does not send, on ${removed.length} pages (build log: "removed in LIVE")`);
}
line(`GATE       ${withheld} links withheld by the route gate across ${gates.size} pages`);
const worst = [...gates.values()].filter((g) => g.unlinked + g.dropped).sort((a, b) => b.unlinked + b.dropped - (a.unlinked + a.dropped)).slice(0, 4);
if (worst.length) line(`           most: ${worst.map((g) => `${g.page} ${g.unlinked + g.dropped}`).join(" · ")}`);
// TEMPORARY — the static-content markers (STAGE-0-NOTES §119, src/lib/static-markers.ts),
// counted from the loaders' provenance, so they read the same with the markers off.
// Remove the markers when both lines read 0 (DEVELOPER-MANUAL).
const statics = [...byKey("static", "path").values()];
if (statics.length) {
  const onPages = statics.filter((e) => e.path !== "(site-wide)");
  const siteWide = statics.find((e) => e.path === "(site-wide)");
  const sum = (key) => onPages.reduce((n, e) => n + e[key], 0);
  const pagesWith = (key) => onPages.filter((e) => e[key] > 0).length;
  line(
    `STATIC     ${sum("content")} content boxes on ${pagesWith("content")} pages (markers ${statics[0].markers ? "on" : "off"})` +
      (siteWide?.slots.length ? ` + site-wide on every page: ${siteWide.slots.join(", ")}` : ""),
  );
  const most = onPages.filter((e) => e.content > 0).sort((a, b) => b.content - a.content).slice(0, 5);
  if (most.length) line(`           most: ${most.map((e) => `${e.path} ${e.content}`).join(" · ")}`);
  line(`NAV        ${sum("nav")} navigation boxes (back links, sibling bands, sub-page rails, page links) on ${pagesWith("nav")} pages`);
}
console.log(`└${"─".repeat(W)}`);

process.exit(bad ? 1 : 0);
