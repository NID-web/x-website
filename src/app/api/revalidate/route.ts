// The CMS's webhook (STAGE-0-NOTES §133, §210). The backend calls this after a
// save, and the pages that show the content refresh, without a build:
//
//   POST /api/revalidate
//   Authorization: Bearer <CMS_REVALIDATE_SECRET>
//   { "event": "update" | "status" | "chrome" | "all", "slug"?, "previousSlug"?, "contentType"? }
//
// What each event refreshes is cms-tags.ts's tagsForEvent; the full contract,
// for the backend, is docs/BACKEND-REVALIDATE.md. Outside [locale] and outside
// the proxy's matcher (src/proxy.ts skips /api): it is the one dynamic (ƒ) route.
//
// Every tag is marked stale ("max"): a visitor gets the stored page at once,
// and if the CMS fails while it renders again, the stored copy stays. The one
// exception is the edited record's own page after an `update` or `status`: its
// document's marker is expired (cms-tags.ts, nowTag), so its next load renders
// the change, its one visitor waiting on that render. Only when the CMS answers
// the check within CMS_CHECK_MS, so nobody waits on a CMS that is down. Never
// `{ expire: 0 }` on a content tag itself: that throws the stored copy away, and
// a CMS failure then answers 500 (§191); nor a marker most pages read: §191's
// `cms:now:pages` made the first visit to every page wait, up to 35s on
// production (§210). After answering, the route opens the pages that show the
// change (event-pages.ts), so they render it in the background before anyone
// asks.
import { createHash, timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { after } from "next/server";
import { routing } from "@/i18n/routing";
import { CMS_TIMEOUT_MS, cmsBaseUrl, cmsHeaders } from "@/lib/api/client";
import { nowTag, ownSlugs, parseEvent, tagsForEvent } from "@/lib/api/cms-tags";
import { pagesForEvent } from "@/lib/content/event-pages";

/** Room for the CMS check and OPEN_TOTAL_MS after the answer (`after` runs
 *  inside the function's time). */
export const maxDuration = 60;

/** How long the check may take before the answer decides whether the own page
 *  is expired. The backend gives this route 5s (docs/BACKEND-REVALIDATE.md). */
const CMS_CHECK_MS = 3000;

/** Pages opened at once, across every event this process is handling. Each
 *  one is served from the store; the render it starts asks the CMS. */
const OPEN_IN_FLIGHT = 2;
/** One page: a stored page answers in well under a second. A page never
 *  rendered (a record published after the build) renders while we wait. */
const OPEN_EACH_MS = 15_000;
/** All of one event's pages, after the CMS check, inside maxDuration. */
const OPEN_TOTAL_MS = 40_000;

/** Constant-time, whatever the lengths: both sides hashed to 32 bytes first. */
function sameSecret(given: string, expected: string): boolean {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(given), digest(expected));
}

/** Whether the CMS is answering: a 200 or a 404 for the document (a 404 is the
 *  answer for one just unpublished or deleted). Uncached, never retried. The
 *  answer waits CMS_CHECK_MS for it; the pages opened after the answer wait as
 *  long as a page's own request would. */
async function cmsAnswers(slug: string): Promise<{ ok: true } | { ok: false; why: string }> {
  const base = cmsBaseUrl();
  if (!base) return { ok: false, why: "no CMS_API_URL (a FIXTURE build has nothing to refresh)" };
  const url = `${base.href.replace(/\/$/, "")}/public/content/${encodeURIComponent(slug)}?lang=${routing.defaultLocale}`;
  try {
    const res = await fetch(url, {
      cache: "no-store",
      headers: cmsHeaders(new URL(url)),
      signal: AbortSignal.timeout(CMS_TIMEOUT_MS),
    });
    await res.body?.cancel();
    return res.status === 200 || res.status === 404 ? { ok: true } : { ok: false, why: `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, why: reason(err, CMS_TIMEOUT_MS) };
  }
}

function reason(err: unknown, ms: number): string {
  const name = err instanceof Error ? err.name : "";
  if (name === "TimeoutError" || name === "AbortError") return `no answer in ${ms / 1000}s`;
  return String(err instanceof Error ? (err.cause ?? err.message) : err);
}

// One queue for the process, so events that arrive together (an editor saving
// twenty records in a minute) never open more than OPEN_IN_FLIGHT pages at once.
// A page already waiting is not queued twice; one already being opened is
// queued again, since its render may have read the CMS before this save.
const queued = new Map<string, Promise<string | null>>();
const waiting: Array<{ url: string; done: (failure: string | null) => void }> = [];
let opening = 0;

/** Opens one page and reads it through. Resolves null, or why it failed. */
async function openPage(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      cache: "no-store",
      headers: { "user-agent": "nid-web-revalidate" },
      signal: AbortSignal.timeout(OPEN_EACH_MS),
    });
    await res.arrayBuffer();
    // A 404 is the answer for a page just unpublished.
    return res.ok || res.status === 404 ? null : `HTTP ${res.status}`;
  } catch (err) {
    return reason(err, OPEN_EACH_MS);
  }
}

function pump() {
  while (opening < OPEN_IN_FLIGHT && waiting.length) {
    const { url, done } = waiting.shift()!;
    queued.delete(url);
    opening++;
    void openPage(url).then((failure) => {
      opening--;
      done(failure);
      pump();
    });
  }
}

function open(url: string): Promise<string | null> {
  const pending = queued.get(url);
  if (pending) return pending;
  const outcome = new Promise<string | null>((done) => waiting.push({ url, done }));
  queued.set(url, outcome);
  pump();
  return outcome;
}

/** The event's pages, opened on this site's own origin in every language the
 *  build serves. One log line when anything fails; never thrown. */
async function openPages(origin: string, paths: string[], check: ReturnType<typeof cmsAnswers>) {
  const cms = await check;
  if (!cms.ok) {
    console.warn(`[cms] revalidate: pages not opened, the CMS is not answering (${cms.why}); they refresh on their next visit`);
    return;
  }
  const urls = routing.locales.flatMap((locale) => paths.map((path) => `${origin}/${locale}${path === "/" ? "" : path}`));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const outcomes = await Promise.race([
    Promise.all(urls.map(async (url) => [url, await open(url)] as const)),
    new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), OPEN_TOTAL_MS))),
  ]);
  clearTimeout(timer);
  if (!outcomes) {
    console.warn(`[cms] revalidate: ${urls.length} pages not all opened in ${OPEN_TOTAL_MS / 1000}s; the rest refresh on their next visit`);
    return;
  }
  const failed = outcomes.filter(([, failure]) => failure);
  if (failed.length) {
    console.warn(`[cms] revalidate: ${failed.length} of ${urls.length} pages not opened: ${failed.map(([url, failure]) => `${new URL(url).pathname} (${failure})`).join(", ")}`);
  }
}

export async function POST(request: Request) {
  const secret = process.env.CMS_REVALIDATE_SECRET?.trim();
  if (!secret) {
    console.error("[cms] revalidate: CMS_REVALIDATE_SECRET is not set on this server; webhook refused");
    return Response.json({ error: "revalidation is not configured on this server" }, { status: 503 });
  }
  const auth = request.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ") || !sameSecret(auth.slice("Bearer ".length).trim(), secret)) {
    return Response.json({ error: "unauthorised" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "body is not JSON" }, { status: 400 });
  }
  const parsed = parseEvent(body);
  if ("error" in parsed) return Response.json({ error: parsed.error }, { status: 400 });
  const event = parsed.event;

  const tags = tagsForEvent(event);
  for (const tag of tags) revalidateTag(tag, "max");

  const check = cmsAnswers(event.slug ?? "home");
  const own = ownSlugs(event);
  let expired: string[] = [];
  let note = "";
  if (own.length) {
    const quick = await Promise.race([
      check,
      new Promise<{ ok: false; why: string }>((resolve) =>
        setTimeout(() => resolve({ ok: false, why: `no answer in ${CMS_CHECK_MS / 1000}s` }), CMS_CHECK_MS),
      ),
    ]);
    if (quick.ok) {
      expired = own.map(nowTag);
      for (const tag of expired) revalidateTag(tag, { expire: 0 });
    } else note = ` (CMS not answering: ${quick.why}; its own page refreshes in the background too)`;
  }

  const paths = pagesForEvent(event);
  const origin = new URL(request.url).origin;
  after(() => openPages(origin, paths, check));

  console.info(
    `[cms] revalidate: ${JSON.stringify(event)} → ${tags.join(", ")}${expired.length ? `; next load renders ${expired.join(", ")}` : ""}; opening ${paths.join(", ")}${note}`,
  );
  return Response.json({ revalidated: tags, ...(expired.length ? { expired } : {}), opening: paths });
}
