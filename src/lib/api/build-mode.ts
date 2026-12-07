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
import { appendFileSync } from "node:fs";
import path from "node:path";

export const IS_BUILD = process.env.NEXT_PHASE === "phase-production-build";

export type CmsMode = "fixture" | "live";

export const cmsMode = (): CmsMode => (process.env.CMS_API_URL?.trim() ? "live" : "fixture");

/** A deploy may not ship fixtures: CMS_REQUIRED=true, or Vercel production. */
export const cmsRequired = () =>
  process.env.CMS_REQUIRED === "true" || process.env.VERCEL_ENV === "production";

/** A CMS request that fails, or breaks the contract, ends the build. */
export const strictBuild = () => IS_BUILD && cmsMode() === "live";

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
