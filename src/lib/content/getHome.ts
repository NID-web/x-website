// The Home seam. Home is a bespoke tile grid, not a content-model page, so it
// has its own door beside getPage(). HOME_TILES is the page: it owns the ORDER
// and every tile's presentation, and the CMS fills the units it can, one at a
// time, with the reason for every fallback in one log line.
//
// LIVE (§127): a unit the CMS feeds is the CMS's or nothing — the hero's still
// and film, the news rows, the KMC shelf, the two portraits, the academic
// calendar, the Director's quote, Research & Publications, Campuses, Study at
// NID, National Importance and the two workshop cards. The statement and the
// National Importance disc stay static until the CMS sends what fits the tile
// (the statement: 60 characters across all its blocks, one block a line, §181;
// it is Home's <h1>. The disc: Home's "National Importance" section within the
// limits in home-adapters.ts, §213). Faculty and Young Designers have no CMS
// source yet. The static tiles are marked.
//
// The backend's Home recipe (§138): the home document carries only the hero,
// the Position Statement, the NID Film and SEO; every other tile is its own
// list call, made in parallel — the news (§88), Notable Alumni, Pride of NID
// and the academic calendar, and the featured workshops (§141). Editors choose
// which records show (taxonomy term, Featured, orderIndex), not which tile
// sits where. A list that arrived with nothing usable, or a portrait whose
// photo is refused or does not serve, leaves its tile undrawn, and the tiles
// after it move up one cell.
//
// The Director's quote reads the /about/directors-message page's document
// through pageDocument(), as the KMC shelf reads /kmc's (below): the same
// request and cache entry as that page. Research & Publications and Campuses
// read /research's and /about/campuses' the same way (§141). Study at NID's
// rows are Home's own "Study at NID" section's links (§202), else the
// /programmes document's list (§197); the line under each is its programme's
// own document's facts.
//
// The KMC shelf reads the /kmc page's own document, through the same
// pageDocument() call and cache entry as that page (§134): no request or cache
// key of its own, at build or on a refresh. Home carries that document's tag,
// so an edit to the KMC page refreshes Home at once (the webhook's `update`).
// An edit to a book does not: its webhook names the book's own slug and the
// `book` type, and the KMC document's entry carries neither tag, so the change
// reaches Home (and /kmc) on the entry's next timed refresh (§134, follow-up).
//
// Static owns the order because the document describes 2 sections where Home
// has 16 content tiles (since 7 Oct 2026 it carries only its own static content;
// structured content comes from /public/content-items, STAGE-0-NOTES §88): its orderIndex (statement, campuses, news, film) is
// nothing like the page, and building the page from it drags tiles to the tail
// and lands the craft patterns beside the wrong neighbours. When the document
// serves every tile, the order can move to the API again.
//
// No CMS, or a failed fetch, returns HOME_TILES with only the route gate
// applied (route-gate.ts) — the same gate the CMS-fed page goes through. Nothing outside src/lib/content/ may import
// HOME_TILES (scripts/lint-fixtures.mjs).
import { logDetail } from "@/lib/api/build-mode";
import { cache } from "react";
import { HOME_TILES, type HomeTile } from "@/lib/home-content";
import { cmsFetch } from "@/lib/api/client";
import { mediaExists } from "@/lib/api/media";
import { isContentItems, isPublicContentResponse, type PublicContentResponse, type Section } from "@/lib/api/types";
import {
  academicFrom,
  directorFrom,
  featureFrom,
  filmFrom,
  heroStill,
  kmcBooksFrom,
  newsFromItems,
  normaliseTitle,
  pageCardFrom,
  portraitFrom,
  statementAdapter,
  studyFrom,
  studyRowsFromProgrammes,
  studyRowsFromSection,
  workshopCardFrom,
  type Copy,
  type TileFill,
} from "@/lib/content/home-adapters";
import { ACADEMIC_CALENDAR_LIST } from "@/lib/content/academic-calendar";
import { articleFeed, listedItems } from "@/lib/content/getArticle";
import { builtHref } from "@/lib/content/links";
import { auditSummary, gateHome, logMissingRoutes } from "@/lib/content/route-gate";
import { markStatic, staticSlotsOf, type StaticSlots } from "@/lib/static-markers";
import { pageDocument, publishedIndex, type PageDocument } from "@/lib/content/published";
import { matchTitle, withMatchTitles } from "@/lib/content/match-titles";
import { PAGE_CONFIG } from "@/lib/content/page-config";
import { KMC } from "@/lib/kmc";

export interface HomeContent {
  tiles: HomeTile[];
  copy: Copy;
  seo: { title: string; description?: string };
  staticSlots: StaticSlots;
}

const STATIC_TITLE = "National Institute of Design";

/** Which API section feeds which tile. A Section's only machine identifier is
 *  `structuredContentType.key`, and only a STRUCTURED section has one — so a
 *  SPECIFIC section can only be found by its TITLE, which an editor can rename,
 *  silently costing the tile its data. Asking for a stable `key` is the first
 *  line of the backend report. Never matched by orderIndex or position.
 *
 *  "Our Campuses" (STRUCTURED, key `campus`) is deliberately absent. It sends
 *  three campus pages; Home has ONE arch-shaped card, which reads the
 *  /about/campuses document's title and thumbnail instead (§141). A three-up
 *  campus treatment on Home is a design decision nobody has made. It is logged
 *  as unused, which is the whole job. */
const SECTION_SOURCES: { staticId: string; structuredKey?: string; titles?: string[] }[] = [
  { staticId: "statement", titles: ["Position Statement"] },
  // The film, folded into the hero tile beside the document's hero[0] still.
  { staticId: "hero", titles: ["NID Film"] },
  // The Study tile's own names for its rows (§202).
  { staticId: "study", titles: ["Study at NID"] },
  // The disc's lockup, line and button (§213).
  { staticId: "national-importance", titles: ["National Importance"] },
];

function findSection(sections: Section[], source: (typeof SECTION_SOURCES)[number]) {
  if (source.structuredKey) {
    return sections.find(
      (s) =>
        s.type === "STRUCTURED" && s.structuredContentType?.key === source.structuredKey,
    );
  }
  const titles = (source.titles ?? []).map(normaliseTitle);
  return sections.find(
    (s) => s.type === "SPECIFIC" && titles.includes(normaliseTitle(matchTitle(s))),
  );
}

/** The backend's recipe for Home's news (7 Oct 2026): the featured news, newest
 *  first. Topped up from the news list (home-adapters.ts, newsFromItems). */
const FEATURED_NEWS = "/public/content-items?contentType=news&isFeatured=true";

/** The KMC tile's document is the /kmc page's (page-config.ts). */
const KMC_SLUG = PAGE_CONFIG[KMC.landing]!.slug;

/** The portrait tiles' lists (§138): the first person, by orderIndex, under
 *  each taxonomy term. */
const ALUMNI_LIST = "/public/content-items?contentType=person&taxonomyTermSlug=notable-alumni&sort=orderIndex:asc&limit=1";
const PRIDE_LIST = "/public/content-items?contentType=person&taxonomyTermSlug=pride-of-nid&sort=orderIndex:asc&limit=1";

/** The Director's tile's document is /about/directors-message's (§138). */
const DIRECTOR_SLUG = PAGE_CONFIG["/about/directors-message"]!.slug;

/** The page cards' documents are the pages they link to (§141). */
const PAGE_CARDS: Record<string, string> = {
  research: PAGE_CONFIG["/research"]!.slug,
  campuses: PAGE_CONFIG["/about/campuses"]!.slug,
};

/** The Study at NID tile's rows when Home has no usable section of its own
 *  (§202): the /programmes page's list (§197). */
const PROGRAMMES_SLUG = PAGE_CONFIG["/programmes"]!.slug;

/** The workshop cards' list (§141): card n is record n, in the API's order. */
const WORKSHOP_LIST = "/public/content-items?contentType=workshop&isFeatured=true&limit=2";
/** The flip cards, in page order: the first is the list's first record. */
const WORKSHOP_CARDS = HOME_TILES.filter((t) => t.kind === "mediaCard" && t.flip).map((t) => t.id);

// cache(): generateMetadata and HomeGrid both call this; the merge, and its
// log line, run once per render.
export const getHome = cache(async (locale: string): Promise<HomeContent> => {
  // The home document in `locale` (client.ts adds `lang`, §135, §136); it is
  // getSiteChrome's request too, so one request and one cache entry.
  // articleFeed(): the news rows link /about/news-events/[slug], and the gate
  // links only the slugs that route builds (getArticle.ts).
  // publishedIndex(): no tile links a CMS-owned page that is not published
  // (published.ts, §127).
  // The KMC document is the /kmc page's request in the same language, so no
  // request of its own (§134). The Director's document likewise (§138), and
  // the page cards' (§141).
  const [api, , , kmcDoc, directorDoc, researchDoc, campusesDoc, programmesDoc] = await Promise.all([
    cmsFetch("/public/content/home", isPublicContentResponse, locale),
    articleFeed(),
    publishedIndex(),
    pageDocument(KMC_SLUG, locale),
    pageDocument(DIRECTOR_SLUG, locale),
    pageDocument(PAGE_CARDS.research!, locale),
    pageDocument(PAGE_CARDS.campuses!, locale),
    pageDocument(PROGRAMMES_SLUG, locale),
  ]);
  if (!api) {
    // The route gate runs on the static page too; see route-gate.ts.
    const { tiles, audit } = gateHome(HOME_TILES);
    logMissingRoutes("/", audit);
    const staticSlots: StaticSlots = {};
    for (const tile of HOME_TILES) if (tile.kind !== "pattern") markStatic(staticSlots, tile.id, `static:home-content.ts#${tile.id}`);
    return { tiles, copy: {}, seo: { title: STATIC_TITLE }, staticSlots: staticSlotsOf("/", staticSlots) };
  }

  // The news tile reads the content-items lists (§88): the featured news (one
  // request of its own), and the news list the archive already fetches
  // (listedItems, memoised, no request of its own). The portraits and the
  // calendar read one list each (§138); /study makes the calendar's request
  // too, and shares its cache entry. The workshop cards read one list (§141).
  // cmsFetch tags each with the content-items list tag and its type's
  // (cms-tags.ts), so the webhook refreshes Home.
  const [featured, listed, alumniList, prideList, calendarList, workshopList] = await Promise.all([
    cmsFetch(FEATURED_NEWS, isContentItems, locale),
    listedItems(),
    cmsFetch(ALUMNI_LIST, isContentItems, locale),
    cmsFetch(PRIDE_LIST, isContentItems, locale),
    cmsFetch(ACADEMIC_CALENDAR_LIST, isContentItems, locale),
    cmsFetch(WORKSHOP_LIST, isContentItems, locale),
  ]);

  // On /hi, Home's sections and the KMC shelf's are found through their
  // English twins (§189): the English Home render's request and the published
  // index's, so no request of their own.
  const [matched, kmcMatched] = await Promise.all([
    withMatchTitles(api, () => cmsFetch("/public/content/home", isPublicContentResponse, "en"), "home"),
    "api" in kmcDoc
      ? withMatchTitles(kmcDoc.api, async () => {
          const english = await pageDocument(KMC_SLUG, "en");
          return "api" in english ? english.api : null;
        }, "home: kmc")
      : null,
  ]);
  const bySource = new Map<string, Section>();
  for (const source of SECTION_SOURCES) {
    const section = findSection(matched.sections, source);
    if (section) bySource.set(source.staticId, section);
  }

  // A list that did not arrive keeps the static tile (in a LIVE build cmsFetch
  // has already thrown); one that arrived is the tile, however short — never a
  // static row beside CMS rows. A thumbnail whose file does not serve is
  // dropped, so the row keeps its empty square, as on the archive — whose HEAD
  // of the same file the build cache already holds.
  const newsTile = HOME_TILES.find((t): t is Extract<HomeTile, { kind: "news" }> => t.kind === "news");
  const news =
    newsTile && featured && listed.ok
      ? newsFromItems(
          featured.items,
          listed.items.filter((item) => item.contentType.key === "news"),
          newsTile,
          locale,
          (path) => Boolean(builtHref(path)),
        )
      : undefined;
  if (news) {
    const rows = await Promise.all(
      news.tile.rows.map(async (row) => {
        if (!row.thumbnail || (await mediaExists(row.thumbnail))) return row;
        news.notes.push(`${row.href} thumbnail missing`);
        // Omitted, not undefined: the row is the same shape as one that never had one.
        return { headlineKey: row.headlineKey, date: row.date, ...(row.href ? { href: row.href } : {}) };
      }),
    );
    news.tile = { ...news.tile, rows };
  }

  // The tiles one CMS source fills whole (§138), by tile id. `keep`: the
  // source did not arrive (a LIVE build has already failed), so the static
  // tile stays.
  type Fill = TileFill<"portrait"> | TileFill<"calendar"> | TileFill<"quote"> | TileFill<"mediaCard"> | TileFill<"linkList"> | TileFill<"feature"> | { keep: string };
  const lists: Record<string, typeof alumniList> = { alumni: alumniList, pride: prideList };
  const pageDocs: Record<string, PageDocument> = { research: researchDoc, campuses: campusesDoc };
  // A media card's photo that does not serve is a refused photo: the card has
  // no designed state without one.
  const served = async (fill: TileFill<"mediaCard">): Promise<TileFill<"mediaCard">> =>
    "tile" in fill && fill.tile.media && !(await mediaExists(fill.tile.media))
      ? { omit: "photo does not serve" }
      : fill;
  // Study at NID's rows (§202): Home's own "Study at NID" section when it has
  // a usable link, else the Programmes page's list (§197). `null`: neither
  // source is there to read, so the fill below decides.
  const studySection = bySource.get("study");
  const fromSection = studySection ? studyRowsFromSection(studySection) : undefined;
  const study = fromSection?.rows.length
    ? { rows: fromSection.rows, notes: ["Home section", ...fromSection.notes] }
    : "api" in programmesDoc && programmesDoc.api
      ? (() => {
          const list = studyRowsFromProgrammes(programmesDoc.api);
          const skipped = fromSection ? ["Home section has no usable link", ...fromSection.notes] : [];
          return { rows: list.rows, notes: ["Programmes list", ...skipped, ...list.notes] };
        })()
      : null;
  // Each shown programme's record, once, for its facts: the programme pages'
  // own requests and cache entries, so none of their own (§197).
  const programmeRecords = new Map<string, PublicContentResponse>();
  await Promise.all(
    [...new Set(study?.rows.map((row) => row.slug))].map(async (slug) => {
      const doc = await pageDocument(slug, locale);
      if ("api" in doc && doc.api) programmeRecords.set(slug, doc.api);
    }),
  );
  const fills = new Map<string, Fill>(
    await Promise.all(
      HOME_TILES.map(async (tile): Promise<[string, Fill] | null> => {
        if (tile.kind === "portrait" && tile.id in lists) {
          const list = lists[tile.id];
          if (!list) return [tile.id, { keep: "list unavailable" }];
          const fill = portraitFrom(list.items, tile);
          // A photo that does not serve is a refused photo: the portrait has no
          // designed state without one.
          if ("tile" in fill && !(await mediaExists(fill.tile.photo))) {
            return [tile.id, { omit: `${fill.notes[0]} photo does not serve` }];
          }
          return [tile.id, fill];
        }
        if (tile.kind === "feature" && tile.id === "national-importance") {
          const section = bySource.get(tile.id);
          return [tile.id, section ? featureFrom(section, tile) : { keep: "no api section" }];
        }
        if (tile.kind === "calendar") {
          return [tile.id, calendarList ? academicFrom(calendarList.items, tile) : { keep: "list unavailable" }];
        }
        if (tile.kind === "linkList" && tile.id === "study") {
          if (!study) {
            if ("unpublished" in programmesDoc) return [tile.id, { omit: `not published: ${programmesDoc.unpublished}` }];
            return [tile.id, { keep: "document unavailable" }];
          }
          return [tile.id, studyFrom(study.rows, programmeRecords, tile, study.notes)];
        }
        if (tile.kind === "quote" && tile.id === "director") {
          if ("unpublished" in directorDoc) return [tile.id, { omit: `not published: ${directorDoc.unpublished}` }];
          if (!directorDoc.api) return [tile.id, { keep: "document unavailable" }];
          const fill = directorFrom(directorDoc.api, tile);
          if ("tile" in fill && fill.tile.avatar && !(await mediaExists(fill.tile.avatar))) {
            const quote = { ...fill.tile };
            delete quote.avatar;
            return [tile.id, { ...fill, tile: quote, notes: [...fill.notes, "avatar does not serve"] }];
          }
          return [tile.id, fill];
        }
        if (tile.kind === "mediaCard" && tile.id in pageDocs) {
          const doc = pageDocs[tile.id]!;
          if ("unpublished" in doc) return [tile.id, { omit: `not published: ${doc.unpublished}` }];
          if (!doc.api) return [tile.id, { keep: "document unavailable" }];
          return [tile.id, await served(pageCardFrom(doc.api, tile))];
        }
        if (tile.kind === "mediaCard" && WORKSHOP_CARDS.includes(tile.id)) {
          if (!workshopList) return [tile.id, { keep: "list unavailable" }];
          return [tile.id, await served(workshopCardFrom(workshopList.items[WORKSHOP_CARDS.indexOf(tile.id)], tile))];
        }
        return null;
      }),
    ).then((entries) => entries.filter((e): e is [string, Fill] => e !== null)),
  );

  const fromApi: string[] = [];
  const fromStatic: string[] = [];
  let copy: Copy = {};

  // null: a tile the CMS left with nothing to show, not drawn.
  const merged = HOME_TILES.map((tile): HomeTile | null => {
    if (tile.kind === "pattern") return tile;

    const fill = fills.get(tile.id);
    if (fill) {
      if ("keep" in fill) {
        fromStatic.push(`${tile.id}(${fill.keep})`);
        return tile;
      }
      if ("omit" in fill) {
        fromApi.push(`${tile.id}(${fill.omit}, not drawn)`);
        return null;
      }
      copy = { ...copy, ...fill.copy };
      fromApi.push(fill.notes.length ? `${tile.id}(${fill.notes.join("; ")})` : tile.id);
      return fill.tile;
    }
    const section = bySource.get(tile.id);

    if (tile.kind === "hero") {
      // Two sources, each its own unit: the still (hero[0]) and the film (a
      // VIDEO section), each the CMS's or none (§127): a still it does not send,
      // or one media.ts refuses, leaves the film on the tile's surface; with
      // neither, the tile is not drawn.
      const got: string[] = [];
      let { media, video } = tile;
      const still = heroStill(api);
      if ("keep" in still) {
        media = undefined;
        got.push(`no still (${still.keep})`);
      } else {
        media = still.media;
        got.push("still from api");
      }
      const film = section
        ? filmFrom(section, tile.video?.title ?? "")
        : { keep: "no api section" };
      if ("keep" in film) {
        video = undefined;
        got.push(`no film (${film.keep})`);
      } else {
        video = film;
        got.push("film from api");
      }
      fromApi.push(`hero(${got.join("; ")})`);
      const { id, kind } = tile;
      return { id, kind, ...(media ? { media } : {}), ...(video ? { video } : {}) };
    }

    if (tile.kind === "news") {
      if (!news) {
        fromStatic.push(`news(${!featured ? "featured list" : "news list"} unavailable)`);
        return tile;
      }
      copy = { ...copy, ...news.copy };
      fromApi.push(`news(${news.notes.join("; ")})`);
      return news.tile;
    }

    if (tile.kind === "spine") {
      // A document that did not arrive keeps the static shelf, as the news
      // tile's lists do (a LIVE build has already failed). One that arrived is
      // the shelf, however short. Unpublished, the CMS has withdrawn /kmc: the
      // gate unlinks the heading, and the shelf is empty rather than static.
      if ("unpublished" in kmcDoc) {
        fromApi.push(`kmc(not published: ${kmcDoc.unpublished}, empty shelf)`);
        return { ...tile, books: [], count: 0 };
      }
      if (!kmcMatched) {
        fromStatic.push("kmc(document unavailable)");
        return tile;
      }
      const shelf = kmcBooksFrom(kmcMatched.sections);
      fromApi.push(`kmc(${shelf.notes.join("; ")})`);
      return { ...tile, books: shelf.books, count: shelf.count };
    }

    if (!section) {
      fromStatic.push(`${tile.id}(no api section)`);
      return tile;
    }
    const result =
      tile.kind === "statement"
        ? statementAdapter(section, tile)
        : { keep: `no adapter for a ${tile.kind} tile` };
    if ("keep" in result) {
      fromStatic.push(`${tile.id}(${result.keep})`);
      return tile;
    }
    copy = { ...copy, ...result.copy };
    fromApi.push(result.notes.length ? `${tile.id}(${result.notes.join("; ")})` : tile.id);
    return result.tile;
  });

  const used = new Set([...bySource.values()].map((s) => s.id));
  const unused = api.sections
    .filter((s) => !used.has(s.id))
    .map((s) => {
      const count =
        s.type === "STRUCTURED" ? (s.items?.length ?? 0) : (s.blocks?.length ?? 0);
      const what = s.type === "STRUCTURED" ? "items" : "blocks";
      return `unused api section "${s.title ?? ""}" (${s.structuredContentType?.key ?? "SPECIFIC"}, ${count} ${what})`;
    });

  const title = api.seo?.metaTitle?.trim();
  const description = api.seo?.metaDescription?.trim();
  if (title || description) fromApi.push("seo");
  else fromStatic.push("seo(no metaTitle or metaDescription)");

  const gated = gateHome(merged.filter((tile): tile is HomeTile => tile !== null));
  const audit = gated.audit;
  const tiles = gated.tiles.filter((tile) => tile.kind !== "hero" || tile.media || tile.video);
  // markStatic: a tile kept as it was is static; the hero's still is its own unit (§119).
  const staticSlots: StaticSlots = {};
  for (const [i, tile] of merged.entries()) if (tile && tile.kind !== "pattern" && (tile === HOME_TILES[i] || (tile.kind === "hero" && tile.media && tile.media === (HOME_TILES[i] as typeof tile).media))) markStatic(staticSlots, tile.id, tile.kind === "hero" && tile.media ? `public:${tile.media.file}` : `static:home-content.ts#${tile.id}`);
  logDetail(
    `[cms] home: api=${fromApi.join(",") || "none"} · static=${fromStatic.join(",") || "none"}` +
      ` · order=static` +
      (unused.length ? ` · ${unused.join("; ")}` : "") +
      ` · ${auditSummary(audit)}`,
  );
  logMissingRoutes("/", audit);

  return {
    tiles,
    copy,
    seo: { title: title || STATIC_TITLE, ...(description ? { description } : {}) },
    staticSlots: staticSlotsOf("/", staticSlots),
  };
});
