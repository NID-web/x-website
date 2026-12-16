// The CMS's webhook (STAGE-0-NOTES §133, §191). The backend calls this after a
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
// What changed is marked stale ("max"), and the pages that show it are expired
// through their markers (cms-tags.ts, nowTags): the first visit after the event
// renders the change, and if the CMS fails during that render, the last stored
// copy is served. Never `{ expire: 0 }` on a content tag itself: that throws the
// stored copy away, and the visitor gets a 500 (measured, §191). Pages are not
// expired when the CMS is already not answering (cmsAnswers), so no visitor
// waits on its timeouts; they refresh in the background instead.
import { createHash, timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { routing } from "@/i18n/routing";
import { cmsBaseUrl } from "@/lib/api/client";
import { documentsShowing, nowTags, parseEvent, tagsForEvent } from "@/lib/api/cms-tags";
import { readCardIndex } from "@/lib/content/published";

/** How long the CMS check may take. The backend gives this route
 *  5s (docs/BACKEND-REVALIDATE.md). */
const CMS_CHECK_MS = 3000;
/** How long the card index may take. Read from the cache it is milliseconds;
 *  longer means the entry is missing and would be refetched (published.ts). */
const CARD_INDEX_MS = 1500;

/** Constant-time, whatever the lengths: both sides hashed to 32 bytes first. */
function sameSecret(given: string, expected: string): boolean {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(given), digest(expected));
}

/** Whether the CMS is answering: a 200 or a 404 for the document (a 404 is the
 *  answer for one just unpublished or deleted). Uncached, never retried. */
async function cmsAnswers(slug: string): Promise<{ ok: true } | { ok: false; why: string }> {
  const base = cmsBaseUrl();
  if (!base) return { ok: false, why: "no CMS_API_URL (a FIXTURE build has nothing to refresh)" };
  const url = `${base.href.replace(/\/$/, "")}/public/content/${encodeURIComponent(slug)}?lang=${routing.defaultLocale}`;
  try {
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(CMS_CHECK_MS) });
    await res.body?.cancel();
    return res.status === 200 || res.status === 404 ? { ok: true } : { ok: false, why: `HTTP ${res.status}` };
  } catch (err) {
    const name = err instanceof Error ? err.name : "";
    return { ok: false, why: name === "TimeoutError" || name === "AbortError" ? `no answer in ${CMS_CHECK_MS / 1000}s` : String(err instanceof Error ? (err.cause ?? err.message) : err) };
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

  // The record's slugs: a renamed one is still on pages under its old slug.
  const slugs = [event.slug, event.previousSlug].filter((s): s is string => Boolean(s));
  const [cards, cms] = await Promise.all([
    slugs.length ? readCardIndex(CARD_INDEX_MS) : Promise.resolve([]),
    event.event === "all" ? Promise.resolve({ ok: true } as const) : cmsAnswers(event.slug ?? "home"),
  ]);
  const notes: string[] = [];
  if (cards === null) notes.push("card index unavailable: only the record's own tags");
  const showing = cards ? documentsShowing(cards, slugs, event.contentType) : [];
  const tags = tagsForEvent(event, showing);

  const stale = [...tags.now, ...tags.background];
  const expired = cms.ok ? nowTags(tags.now) : [];
  if (!cms.ok && tags.now.length) notes.push(`CMS not answering (${cms.why}): pages refresh in the background`);
  for (const tag of stale) revalidateTag(tag, "max");
  for (const tag of expired) revalidateTag(tag, { expire: 0 });

  console.info(
    `[cms] revalidate: ${JSON.stringify(event)} → ${stale.join(", ")}; pages ${expired.length ? "now" : "in the background"}` +
      (notes.length ? ` (${notes.join("; ")})` : ""),
  );
  return Response.json({ revalidated: stale, pages: expired.length ? "now" : "background", ...(notes.length ? { notes } : {}) });
}
