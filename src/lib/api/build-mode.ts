// The build's three outcomes, and the only place they are decided.
//
//   FIXTURE  CMS_API_URL unset. Every page is its fixture — screenshots, offline
//            work. next.config.ts prints a banner, and refuses the build when
//            CMS_REQUIRED=true or VERCEL_ENV=production.
//   LIVE     CMS_API_URL set, and every request the build made was answered,
//            in the shape the contract expects.
//   FAIL     Anything else in a build: the CMS unreachable or answering with an
//            error after the retries (client.ts), or a response that breaks the
//            contract (an is…Response guard, a paging total). What the CMS
//            sends is never counted: fewer sections, items or links is an
//            editor's decision, not an outage (STAGE-0-NOTES §126).
//
// A build used to have a fourth outcome — CMS set, half of it missing, exit 0 —
// and it shipped a fraction of the site with the evidence buried in warnings.
// `next dev` keeps warning and falling back: a flaky CMS must not stop local work.
//
// After the build (STAGE-0-NOTES §133): `next start` serving a LIVE build
// refreshes pages from the CMS (ISR). There a failure throws and Next keeps the
// last good page; it never falls back to a fixture and never renders an empty
// page. That is liveRuntime() below, and client.ts is where it is applied.
//
// Node built-ins only: next.config.ts imports this file, and cannot resolve the
// `@/` aliases or React.
import { appendFileSync } from "node:fs";
import path from "node:path";

export const IS_BUILD = process.env.NEXT_PHASE === "phase-production-build";

/** `next start`: a production server, not a build. `next dev` is neither. */
export const IS_SERVER_RUNTIME = !IS_BUILD && process.env.NODE_ENV === "production";

export type CmsMode = "fixture" | "live";

export const cmsMode = (): CmsMode => (process.env.CMS_API_URL?.trim() ? "live" : "fixture");

/** A deploy may not ship fixtures: CMS_REQUIRED=true, or Vercel production. */
export const cmsRequired = () =>
  process.env.CMS_REQUIRED === "true" || process.env.VERCEL_ENV === "production";

/** A CMS request that fails, or breaks the contract, ends the build. */
export const strictBuild = () => IS_BUILD && cmsMode() === "live";

/** A LIVE build being served: a CMS request that fails, or breaks the
 *  contract, throws, and the page keeps its last good version (§133). */
export const liveRuntime = () => IS_SERVER_RUNTIME && cmsMode() === "live";

export const DEFAULT_REVALIDATE_SECONDS = 300;

/** How long a CMS response stays fresh before a visit refreshes it in the
 *  background (CMS_REVALIDATE_SECONDS; default 300). null is "off", the
 *  emergency switch: no cache and no refresh, every page static until the next
 *  build, as before §133.
 *
 *  "off" is NOT Next's `revalidate: 0`, which would render every route on
 *  every request (ƒ). next.config.ts inlines the variable into the build, so
 *  the value is one per build: changing it takes a rebuild, which a page's
 *  revalidate time needs anyway (Next writes it into the prerender manifest). */
export function cmsRevalidateSeconds(): number | null {
  const raw = process.env.CMS_REVALIDATE_SECONDS?.trim();
  if (!raw) return DEFAULT_REVALIDATE_SECONDS;
  if (raw === "off") return null;
  if (/^[1-9][0-9]*$/.test(raw)) return Number(raw);
  throw new Error(
    `[cms] CMS_REVALIDATE_SECONDS="${raw}" is not a whole number of seconds above 0, or "off". ` +
      `Unset means ${DEFAULT_REVALIDATE_SECONDS}.`,
  );
}

/** Whether CMS responses go through the tagged cache (client.ts cmsCached):
 *  a LIVE build, or `next start` serving one, with refresh on. Never under
 *  `next dev`, where an edit in the CMS shows on the next load, and never in
 *  FIXTURE, which fetches nothing. */
export const cmsCacheOn = () =>
  cmsMode() === "live" && (IS_BUILD || IS_SERVER_RUNTIME) && cmsRevalidateSeconds() !== null;

/** The loaders' per-page `[cms]` and `[routes]` lines: on in a build and under
 *  `next dev`; under `next start` only with CMS_RUNTIME_LOG=verbose, or every
 *  background refresh would print them again. A failure is never gated
 *  (runtimeFailure). */
export function logDetail(...args: unknown[]) {
  if (!IS_SERVER_RUNTIME || process.env.CMS_RUNTIME_LOG === "verbose") console.info(...args);
}

/** A CMS request that failed while `next start` refreshed a page. The page
 *  keeps its last good version; this line is the only trace, so it always
 *  prints. */
export function runtimeFailure(path: string, reason: string) {
  console.error(`[cms] runtime: ${path}: ${reason}; serving the last good page`);
}

/** Read by scripts/build-summary.mjs after `next build`. One JSON object per
 *  line, appended by every build worker; .next/ is emptied at build start. */
export const BUILD_REPORT = path.join(process.cwd(), ".next", "cms-build-report.jsonl");

export function report(event: Record<string, unknown>) {
  if (!IS_BUILD) return;
  const line = { ...event, mode: cmsMode(), urlSet: cmsMode() === "live", required: cmsRequired() };
  try {
    appendFileSync(BUILD_REPORT, JSON.stringify(line) + "\n");
  } catch {
    // The summary is evidence, not a gate; a failed write costs the summary.
  }
}
