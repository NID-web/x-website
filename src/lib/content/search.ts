// Site search (Aditya's "Search — prototype"; the backend's GET /public/search,
// agreed with the backend in Dec 2026). The browser asks src/app/api/search, which
// asks this; the API is never called from a browser. Here, and only here, each
// result gets its link and its second line:
//
// - the link through the same tables the pages use (pagePath, pathOfCmsSlug),
//   kept only when the page is built. Faculty and discipline pages exist only
//   for the slugs their indexes list, so those are checked against the indexes
//   (cached like every CMS list). A result without a page is shown unlinked:
//   the counts on the tabs are the API's, and dropping rows would contradict them.
// - the second line from the record's data, in the page's language (messages
//   SearchResult and Campus, never sent to the browser).
import { getTranslations } from "next-intl/server";
import { cmsGetNow } from "@/lib/api/client";
import { withCmsLang } from "@/lib/api/lang";
import { routing } from "@/i18n/routing";
import { disciplineIndex } from "@/lib/content/getDiscipline";
import { facultyIndex } from "@/lib/content/getFaculty";
import { facultyMemberPath } from "@/lib/content/faculty-views";
import { isBuiltRoute } from "@/lib/content/links";
import { PAGE_ID, pagePath, pathOfCmsSlug } from "@/lib/content/pages";
import { SEARCH_TYPES, type SearchAnswer, type SearchHit, type SearchType } from "@/lib/search-types";

// ── The API's response (frontend-api-guide, Search) ─────────────────────────
interface Ref {
  slug: string;
  title: string;
}
interface ApiItem {
  slug: string;
  title: string;
  contentType: { key: string };
  campus: { establishedYear: number | null; programmes: Array<{ type: string; disciplineCount: number }> } | null;
  programme: { type: string; duration: string | null; campuses: Ref[] } | null;
  discipline: { programme: { type: string } | null; campuses: Ref[]; seats: string | null } | null;
  person: { designation: string | null; campuses: Ref[] } | null;
}
interface ApiAnswer {
  counts: Record<string, number>;
  items: ApiItem[];
}

const isType = (value: unknown): value is SearchType => SEARCH_TYPES.includes(value as SearchType);

function isApiAnswer(v: unknown): v is ApiAnswer {
  if (typeof v !== "object" || v === null) return false;
  const a = v as Partial<ApiAnswer>;
  return (
    typeof a.counts === "object" &&
    a.counts !== null &&
    Array.isArray(a.items) &&
    a.items.every((i) => typeof i?.slug === "string" && typeof i?.title === "string" && typeof i?.contentType?.key === "string")
  );
}

/** Why a search failed, for the route's status and log line. */
export class SearchUnavailable extends Error {
  override name = "SearchUnavailable";
}

/** A visitor waits on this; the API answers in well under a second. */
const TIMEOUT_MS = 5000;

// ── Links ──────────────────────────────────────────────────────────────────
interface Gates {
  faculty: ReadonlySet<string>;
  disciplines: ReadonlySet<string>;
}

/** The faculty and discipline slugs that have pages. English: publication is
 *  per page, not per language, and both languages then share one cache entry.
 *  A failure leaves those results unlinked rather than failing the search. */
async function gates(): Promise<Gates> {
  try {
    return await withCmsLang(routing.defaultLocale, async () => {
      const [faculty, bdes, mdes] = await Promise.all([facultyIndex(), disciplineIndex("bdes"), disciplineIndex("mdes")]);
      return { faculty: new Set(faculty), disciplines: new Set([...bdes, ...mdes].map((c) => c.slug)) };
    });
  } catch (err) {
    console.warn(`[search] page indexes unavailable, faculty and discipline results unlinked: ${err instanceof Error ? err.message : err}`);
    return { faculty: new Set(), disciplines: new Set() };
  }
}

function hrefOf(type: SearchType, slug: string, g: Gates): string | undefined {
  switch (type) {
    case "campus":
    case "programme": {
      const path = pathOfCmsSlug(slug);
      return path && isBuiltRoute(path) ? path : undefined;
    }
    case "discipline":
      return g.disciplines.has(slug) ? pagePath({ slug, parent: PAGE_ID.disciplines }) : undefined;
    case "person":
      return g.faculty.has(slug) ? facultyMemberPath(slug) : undefined;
  }
}

// ── Second lines ───────────────────────────────────────────────────────────
/** "ahmedabad-campus" → the Campus messages' "ahmedabad". */
const CAMPUS_KEY = /^(ahmedabad|gandhinagar|bengaluru)-campus$/;

async function lineWriter(locale: string) {
  const t = await getTranslations({ locale, namespace: "SearchResult" });
  const campusT = await getTranslations({ locale, namespace: "Campus" });
  // "Ahmedabad, Bengaluru and Gandhinagar": no comma before the last name, in
  // either language. Intl.ListFormat writes "बेंगलुरु, और गांधीनगर" for Hindi.
  const list = (names: string[]) =>
    names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} ${t("and")} ${names.at(-1)}`;
  const programme = (type: string | undefined) =>
    type && t.has(`programmeType.${type}`) ? t(`programmeType.${type}`) : undefined;
  const campuses = (refs: Ref[]) =>
    refs.length
      ? list(
          refs.map((c) => {
            const key = CAMPUS_KEY.exec(c.slug)?.[1];
            return key ? campusT(key) : c.title;
          }),
        )
      : undefined;
  const join = (parts: Array<string | null | undefined>) => parts.filter((p): p is string => !!p?.trim()).join(" · ");

  return (item: ApiItem, type: SearchType): string => {
    switch (type) {
      case "campus": {
        const c = item.campus;
        const offered = c?.programmes.flatMap((p) => {
          const name = programme(p.type);
          if (!name) return [];
          return [p.disciplineCount > 0 ? t("programmeCount", { count: p.disciplineCount, name }) : name];
        });
        return join([
          t("type.campus"),
          c?.establishedYear ? t("established", { year: String(c.establishedYear) }) : null,
          offered?.length ? offered.join(", ") : null,
        ]);
      }
      case "programme": {
        const p = item.programme;
        const duration = p?.duration?.trim() || (p?.type === "PHD" ? t("doctoral") : null);
        return join([t("type.programme"), duration, campuses(p?.campuses ?? [])]);
      }
      case "discipline": {
        const d = item.discipline;
        const seats = Number(d?.seats);
        return join([
          t("type.discipline"),
          programme(d?.programme?.type),
          campuses(d?.campuses ?? []),
          Number.isFinite(seats) && seats > 0 ? t("seats", { count: seats }) : null,
        ]);
      }
      case "person": {
        const p = item.person;
        return join([p?.designation?.trim() || t("type.person"), campuses(p?.campuses ?? [])]);
      }
    }
  };
}

/** Searches the site. Throws SearchUnavailable when the API cannot answer. */
export async function searchSite(query: string, locale: string): Promise<SearchAnswer> {
  const path = `/public/search?q=${encodeURIComponent(query)}&lang=${locale}&limit=200` as const;
  let res: Awaited<ReturnType<typeof cmsGetNow>>;
  try {
    res = await cmsGetNow(path, TIMEOUT_MS);
  } catch (err) {
    throw new SearchUnavailable(err instanceof Error && err.name === "AbortError" ? `no answer in ${TIMEOUT_MS / 1000}s` : String(err));
  }
  if (!res) throw new SearchUnavailable("no CMS_API_URL (a FIXTURE build has no search)");
  if (res.status !== 200) throw new SearchUnavailable(`HTTP ${res.status}`);
  let body: unknown;
  try {
    body = JSON.parse(res.body);
  } catch {
    throw new SearchUnavailable("response is not JSON");
  }
  if (!isApiAnswer(body)) throw new SearchUnavailable("response does not match the expected shape");
  const answer = body;

  const [g, line] = await Promise.all([gates(), lineWriter(locale)]);
  const items = answer.items.flatMap((item): SearchHit[] => {
    const type = item.contentType.key;
    if (!isType(type)) return [];
    const href = hrefOf(type, item.slug, g);
    return [{ type, slug: item.slug, title: item.title, meta: line(item, type), ...(href ? { href } : {}) }];
  });
  const count = (key: string) => answer.counts[key] ?? 0;
  return {
    counts: { all: count("all"), campus: count("campus"), programme: count("programme"), discipline: count("discipline"), person: count("person") },
    items,
  };
}
