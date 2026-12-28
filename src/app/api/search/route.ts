// Site search for the browser: GET /api/search?q=<query>&lang=<locale>.
// Asks the backend from this server (src/lib/content/search.ts), so the API's
// address and key stay off the page and each result can be linked through the
// site's own route tables. Outside [locale] and the proxy's matcher, like
// /api/revalidate: the two dynamic (ƒ) routes.
//
// The search box asks after every pause in typing, so the same query arrives
// often: answers are kept here for CACHE_MS and in a CDN for as long
// (s-maxage), which is also as stale as a result can be.
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { SearchUnavailable, searchSite } from "@/lib/content/search";
import { QUERY_MAX, QUERY_MIN, type SearchAnswer } from "@/lib/search-types";

const CACHE_MS = 60_000;
const CACHE_MAX = 500;
const kept = new Map<string, { at: number; answer: Promise<SearchAnswer> }>();

/** One answer per query and language for CACHE_MS, shared by requests that
 *  arrive while it is being fetched. A failure is not kept. */
function cached(query: string, locale: string): Promise<SearchAnswer> {
  const key = `${locale}\n${query.toLowerCase()}`;
  const hit = kept.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.answer;
  const answer = searchSite(query, locale);
  kept.delete(key);
  kept.set(key, { at: Date.now(), answer });
  answer.catch(() => kept.delete(key));
  // Oldest first: a Map iterates in insertion order.
  while (kept.size > CACHE_MAX) kept.delete(kept.keys().next().value!);
  return answer;
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const query = (params.get("q") ?? "").trim().replace(/\s+/g, " ");
  const locale = params.get("lang") ?? routing.defaultLocale;
  if (!hasLocale(routing.locales, locale)) {
    return Response.json({ error: `lang must be one of ${routing.locales.join(", ")}` }, { status: 400 });
  }
  if (query.length < QUERY_MIN || query.length > QUERY_MAX) {
    return Response.json({ error: `q must be ${QUERY_MIN}–${QUERY_MAX} characters` }, { status: 400 });
  }
  try {
    const answer = await cached(query, locale);
    return Response.json(answer, {
      headers: { "Cache-Control": `public, s-maxage=${CACHE_MS / 1000}, stale-while-revalidate=${(5 * CACHE_MS) / 1000}` },
    });
  } catch (err) {
    if (err instanceof SearchUnavailable) {
      console.warn(`[search] ${JSON.stringify(query)} (${locale}): ${err.message}`);
      return Response.json({ error: "search is unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
    throw err;
  }
}
