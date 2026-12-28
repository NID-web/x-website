// The one content seam. A page render is one call — the Page, its sections in
// order, items resolved and already grouped (NID-CONTEXT.md §8.4). A page with
// a PAGE_CONFIG entry (page-config.ts) is CMS-owned: its document is mapped onto
// the fixture's board (page-adapter.ts), and in LIVE whatever the document does
// not feed is removed (cms-only.ts) — no fixture copy stands in, and a document
// that is not published means no page (published.ts, STAGE-0-NOTES §127). A
// FIXTURE build renders every page from its fixture. A page with no entry has
// no CMS source yet and is its fixture in both modes. Nothing outside
// src/lib/content/ may import a fixture (scripts/lint-fixtures.mjs).
import { cache } from "react";
import { getTranslations } from "next-intl/server";
import type { LabelValue, Link, MediaAsset, PageResponse, Section } from "@/lib/content-model";
import { fileServes, toMediaAsset } from "@/lib/api/media";
import { documentHref } from "@/lib/content/documents";
import { cmsFetch, markOwnDocument } from "@/lib/api/client";
import { isContentItems, isPublicContentResponse, type PublicContentResponse } from "@/lib/api/types";
import { ACADEMIC_CALENDAR_LIST, calendarFromItems } from "@/lib/content/academic-calendar";
import { campusName, campusNames } from "@/lib/content/campus-names";
import { HINDI } from "@/i18n/routing";
import type { RailLink } from "@/lib/content/editorial";
import { programmeDisciplines, type ProgrammeLevel } from "@/lib/content/getDisciplines";
import { disciplineIndex } from "@/lib/content/getDiscipline";
import { withArchiveYears } from "@/lib/content/getArchive";
import { withAwardRecords } from "@/lib/content/getAwards";
import { articleFeed } from "@/lib/content/getArticle";
import { facultyIndex } from "@/lib/content/getFaculty";
import { labConfig, labIndex, resourcesFixture, withLabParts } from "@/lib/content/getResources";
import { SITEMAP_PATH, withSitemapSections } from "@/lib/content/getSitemap";
import { detailSections, referencedSlugs, toPageResponse, type SourceLog } from "@/lib/content/page-adapter";
import { SIBLING_BAND, SUB_PAGE_RAIL, auditSummary, gatePage, logMissingRoutes } from "@/lib/content/route-gate";
import { ABOUT } from "@/lib/content/fixtures/about";
import { CAMPUSES } from "@/lib/content/fixtures/campuses";
import { CAMPUS_AHMEDABAD } from "@/lib/content/fixtures/campus-ahmedabad";
import { CAMPUS_BENGALURU } from "@/lib/content/fixtures/campus-bengaluru";
import { CAMPUS_GANDHINAGAR } from "@/lib/content/fixtures/campus-gandhinagar";
import { CHARTER } from "@/lib/content/fixtures/charter";
import { DIRECTORS_MESSAGE } from "@/lib/content/fixtures/directors-message";
import { HISTORY } from "@/lib/content/fixtures/history";
import { NEWS_EVENTS } from "@/lib/content/fixtures/news-events";
import { OUR_THEMES } from "@/lib/content/fixtures/our-themes";
import { PROGRAMMES } from "@/lib/content/fixtures/programmes";
import { BDES_KEY_INFO, PROGRAMME_BDES } from "@/lib/content/fixtures/programme-bdes";
import { PROGRAMME_INTEGRATED_MASTERS } from "@/lib/content/fixtures/programme-integrated-masters";
import { PROGRAMME_MDES } from "@/lib/content/fixtures/programme-mdes";
import { PROGRAMME_PHD } from "@/lib/content/fixtures/programme-phd";
import { PROGRAMME_FDP } from "@/lib/content/fixtures/programme-fdp";
import { PROGRAMME_CTL } from "@/lib/content/fixtures/programme-ctl";
import { PROGRAMME_INDUSTRY_ONLINE } from "@/lib/content/fixtures/programme-industry-online";
import { PROGRAMME_INTERNATIONAL } from "@/lib/content/fixtures/programme-international";
import { CURRICULUM_OBJECTIVES } from "@/lib/content/fixtures/programme-curriculum-objectives";
import { STUDY } from "@/lib/content/fixtures/study";
import { STUDY_ADMISSION } from "@/lib/content/fixtures/study-admission";
import { STUDY_PM_VIDYALAXMI } from "@/lib/content/fixtures/study-pm-vidyalaxmi";
import { STUDY_LIFE_AT_NID } from "@/lib/content/fixtures/study-life-at-nid";
import { STUDY_NOTIFICATIONS } from "@/lib/content/fixtures/study-notifications";
import { RESEARCH } from "@/lib/content/fixtures/research";
import { CONSULTING } from "@/lib/content/fixtures/consulting";
import { CONSULTING_IDS } from "@/lib/content/fixtures/consulting-ids";
import { CONSULTING_CONTINUING_EDUCATION } from "@/lib/content/fixtures/consulting-continuing-education";
import { CONSULTING_OUTREACH } from "@/lib/content/fixtures/consulting-outreach";
import { CONSULTING_NDBI } from "@/lib/content/fixtures/consulting-ndbi";
import { PEOPLE_GOVERNING_COUNCIL } from "@/lib/content/fixtures/people-governing-council";
import { PEOPLE_PRIDE_OF_NID } from "@/lib/content/fixtures/people-pride-of-nid";
import { PEOPLE_VISITOR } from "@/lib/content/fixtures/people-visitor";
import { PEOPLE_SENATE } from "@/lib/content/fixtures/people-senate";
import { PEOPLE_STAFF } from "@/lib/content/fixtures/people-staff";
import { PEOPLE_ALUMNI } from "@/lib/content/fixtures/people-alumni";
import { CAREERS } from "@/lib/content/fixtures/careers";
import { INDUSTRY_PLACEMENTS } from "@/lib/content/fixtures/industry-placements";
import { PRIVACY } from "@/lib/content/fixtures/privacy";
import { TERMS } from "@/lib/content/fixtures/terms";
import { TENDERS } from "@/lib/content/fixtures/tenders";
import { SITEMAP } from "@/lib/content/fixtures/sitemap";
import { PEOPLE } from "@/lib/content/fixtures/people";
import { REGULATORY_NID_ACT } from "@/lib/content/fixtures/regulatory-nid-act";
import { REGULATORY_ANNUAL_REPORTS } from "@/lib/content/fixtures/regulatory-annual-reports";
import { REGULATORY_RTI } from "@/lib/content/fixtures/regulatory-rti";
import { KMC_PAGE } from "@/lib/content/fixtures/kmc";
import { KMC_E_RESOURCES } from "@/lib/content/fixtures/kmc-e-resources";
import { RESEARCH_CENTRE_PAGES } from "@/lib/content/fixtures/research-centres";
import { RESEARCH_CHILDREN, researchPath } from "@/lib/content/research-centres";
import { REGULATORY_CHILDREN } from "@/lib/content/regulatory";
import { ADMISSIONS_URL } from "@/lib/content/fixtures/programme-parts";
import { FROM_CMS, markStatic, staticSlotsOf, type StaticSlots } from "@/lib/static-markers";
import { menuBand } from "@/lib/content/menu-band";
import { pageIdOf, pathOfCmsSlug } from "@/lib/content/pages";
import { RESOURCES_PATH } from "@/lib/content/resources";
import { logDetail, report } from "@/lib/api/build-mode";
import { hasTranslationOf } from "@/lib/api/lang";
import { cmsOnly, hasContent } from "@/lib/content/cms-only";
import { PAGE_CONFIG } from "@/lib/content/page-config";
import { pageDocument, publishedIndex } from "@/lib/content/published";
import { parentLink, type BackLink } from "@/lib/content/parent";
import { hasMatchTitle, withMatchTitles } from "@/lib/content/match-titles";

const FIXTURES: Record<string, PageResponse> = {
  "/about": ABOUT,
  "/about/campuses": CAMPUSES,
  "/about/campuses/ahmedabad": CAMPUS_AHMEDABAD,
  "/about/campuses/gandhinagar": CAMPUS_GANDHINAGAR,
  "/about/campuses/bengaluru": CAMPUS_BENGALURU,
  "/about/charter": CHARTER,
  "/about/directors-message": DIRECTORS_MESSAGE,
  "/about/history": HISTORY,
  "/about/news-events": NEWS_EVENTS,
  "/about/our-themes": OUR_THEMES,
  "/programmes": PROGRAMMES,
  "/programmes/bdes": PROGRAMME_BDES,
  "/programmes/integrated-masters": PROGRAMME_INTEGRATED_MASTERS,
  "/programmes/mdes": PROGRAMME_MDES,
  "/programmes/phd": PROGRAMME_PHD,
  "/programmes/fdp": PROGRAMME_FDP,
  // CMS-owned since §194 (centre-for-teaching-and-learning).
  "/programmes/ctl": PROGRAMME_CTL,
  "/programmes/industry-online": PROGRAMME_INDUSTRY_ONLINE,
  "/programmes/international": PROGRAMME_INTERNATIONAL,
  "/programmes/curriculum-objectives": CURRICULUM_OBJECTIVES,
  "/study": STUDY,
  "/study/admission": STUDY_ADMISSION,
  "/study/pm-vidyalaxmi": STUDY_PM_VIDYALAXMI,
  "/study/life-at-nid": STUDY_LIFE_AT_NID,
  "/study/notifications": STUDY_NOTIFICATIONS,
  "/research": RESEARCH,
  "/consulting": CONSULTING,
  "/consulting/ids": CONSULTING_IDS,
  "/consulting/continuing-education": CONSULTING_CONTINUING_EDUCATION,
  "/consulting/outreach": CONSULTING_OUTREACH,
  "/consulting/ndbi": CONSULTING_NDBI,
  "/people": PEOPLE,
  "/people/governing-council": PEOPLE_GOVERNING_COUNCIL,
  "/people/senate": PEOPLE_SENATE,
  "/people/pride-of-nid": PEOPLE_PRIDE_OF_NID,
  "/people/staff": PEOPLE_STAFF,
  "/people/visitor": PEOPLE_VISITOR,
  "/people/alumni": PEOPLE_ALUMNI,
  "/careers": CAREERS,
  "/tenders": TENDERS,
  "/privacy": PRIVACY,
  "/terms": TERMS,
  "/industry/placements": INDUSTRY_PLACEMENTS,
  "/sitemap": SITEMAP,
  "/regulatory/nid-act": REGULATORY_NID_ACT,
  "/regulatory/annual-reports": REGULATORY_ANNUAL_REPORTS,
  "/regulatory/rti": REGULATORY_RTI,
  // Both CMS-owned: /kmc since §130, e-Resources since §193.
  "/kmc": KMC_PAGE,
  "/kmc/e-resources": KMC_E_RESOURCES,
  ...Object.fromEntries(
    Object.entries(RESEARCH_CENTRE_PAGES).map(([slug, response]) => [researchPath(slug), response]),
  ),
};


/** The links the adapter made from CMS LINK blocks (ids `link-cms-…`) that
 *  point at a FILE — a document link, or a URL ending .pdf — each checked once
 *  per build with media.ts's HEAD rule; a file that 404s or 410s is dropped and
 *  logged, so a list never offers a dead download (§76). A CMS section image
 *  (`sectionImages`, the only section image with an absolute URL) is checked the
 *  same way: one that 404s is dropped, so its page draws the placeholder rather
 *  than a broken image (§77). Fixture files are never checked: they are the
 *  repo's, and a FIXTURE build stays offline. */
async function withServedFiles(path: string, response: PageResponse): Promise<PageResponse> {
  const fileOf = (link: Link) =>
    link.id.startsWith("link-cms-")
      ? link.targetType === "document"
        ? documentHref(link)
        : link.targetType === "external" && link.url && /\.pdf$/i.test(new URL(link.url).pathname)
          ? link.url
          : undefined
      : undefined;
  const imageOf = (section: Section) =>
    section.image && /^https?:\/\//.test(section.image.file) ? section.image.file : undefined;
  const files = response.page.sections.flatMap((s) => {
    const links = [...s.links, ...(s.type === "links" ? s.items : [])].map(fileOf);
    return [...links, imageOf(s)].filter((href): href is string => Boolean(href));
  });
  if (!files.length) return response;
  const served = new Map(await Promise.all(files.map(async (href) => [href, await fileServes(href)] as const)));
  const gone = [...served].filter(([, ok]) => !ok).map(([href]) => href);
  if (!gone.length) return response;
  logDetail(`[cms] ${path}: dropped ${gone.length} CMS file${gone.length === 1 ? "" : "s"} that 404 (${gone.join(", ")})`);
  const keep = (l: Link) => {
    const href = fileOf(l);
    return !href || served.get(href) !== false;
  };
  const sections = response.page.sections.map((s): Section => {
    const image = imageOf(s);
    const kept: Section =
      s.type === "links" ? { ...s, items: s.items.filter(keep), links: s.links.filter(keep) } : { ...s, links: s.links.filter(keep) };
    return image && served.get(image) === false ? { ...kept, image: undefined } : kept;
  });
  return { ...response, page: { ...response.page, sections } };
}


// A programme's disciplines as grouped cards (getDisciplines.ts), replacing the
// named fixture section when the records arrive: B.Des's board cards, M.Des's
// prose. Without the CMS the fixture's section stands.
const DISCIPLINES: Record<string, { level: ProgrammeLevel; section: string }> = {
  "/programmes/bdes": { level: "bdes", section: "section-bdes-disciplines" },
  "/programmes/mdes": { level: "mdes", section: "section-mdes-disciplines" },
};

// The rail's Apply button (a filled Cta, the events rail's `apply` link). Only
// a real URL renders it: the CMS's own LINK block in its "Apply" section (B.Des
// §130, M.Des and Ph.D §132), else the fixture's.
// The site's Apply (the drawer's, with Hindi, §136; the header has none, §143) points at
// /study/admission (APPLY_HREF, nav-content.ts),
// the page that explains admissions; these buttons go straight to the portal.
// No `href`: the CMS's link or no button. Integrated Masters' document sends no
// "Apply" yet, and a static portal link there would be content the CMS does not
// send (§127, §142).
const APPLY: Record<string, { href?: string; linkIn?: string }> = {
  "/programmes/bdes": { href: ADMISSIONS_URL, linkIn: "Apply" },
  "/programmes/integrated-masters": { linkIn: "Apply" },
  "/programmes/mdes": { href: ADMISSIONS_URL, linkIn: "Apply" },
  "/programmes/phd": { href: ADMISSIONS_URL, linkIn: "Apply" },
};

// Key info the B.Des board draws, for a FIXTURE build only (a page with no board
// gets no invented rows). In LIVE the page's key info is its document's `facts`,
// `[]` included, and these rows are logged as not shown (§137).
const KEY_INFO: Record<string, typeof BDES_KEY_INFO> = {
  "/programmes/bdes": BDES_KEY_INFO,
};

// Pages whose document's `thumbnail` is a person's portrait, drawn in the
// template's existing portrait slot above the key-info column (the faculty
// pages' and Director's Message's, §83). Never the hero, never a fixture photo:
// no thumbnail, or one media.ts refuses, and there is no portrait (§127, §158).
const PORTRAIT = new Set(["/people/visitor"]);

/** The first absolute LINK block in the SPECIFIC section titled `title`. LINK
 *  is served but not in types.ts's block union (§59), so it is read loosely. */
function linkBlockUrl(api: PublicContentResponse, title: string): string | undefined {
  const section = api.sections.find((s) => s.type === "SPECIFIC" && hasMatchTitle(s, title));
  for (const block of section?.blocks ?? []) {
    const url = (block as unknown as { url?: unknown }).url;
    if ((block.blockType as string) === "LINK" && typeof url === "string" && /^https?:\/\//.test(url)) return url;
  }
  return undefined;
}

/** What a page render gets: the model's response, plus the rail's filled
 *  buttons, which the model has no page-level slot for (editorial.ts). */
/** `hasTranslation` is the CMS document's (§136): present only when one
 *  arrived, false when a Hindi page is English throughout. `parent` is the
 *  document's parent, the back link's second choice, only when the site can
 *  use it (parent.ts, §186). Beside the content model, not in it:
 *  content-model.ts is the backend contract. */
export type PageData = PageResponse & {
  railLinks?: RailLink[];
  staticSlots: StaticSlots;
  hasTranslation?: boolean;
  portrait?: MediaAsset;
  parent?: BackLink;
  /** The band's "More in {parent}", the CMS's name for it (§187). */
  bandParent?: string;
};

// Pages not in the header menu themselves, whose band is a menu section's rows
// (§187): their own document cannot place them in the menu.
const MENU_BAND: Record<string, string> = {
  "/programmes/ctl": "programmes",
  [RESOURCES_PATH]: "programmes",
};

// The campus pages' "Other campuses": the menu has two levels, so it cannot
// list them; the Campuses document's `campus` list does (§187).
const CAMPUS_PATH = /^\/about\/campuses\/[^/]+$/;
const CAMPUSES_SLUG = "campuses";

/** The band from the CMS, for a page the adapter cannot read one for; null
 *  keeps the page's own (FIXTURE, or a page not listed above). */
async function cmsBand(path: string): Promise<{ items: PageResponse["derived"]["siblingBand"]; parent?: string; note: string } | null> {
  const section = MENU_BAND[path];
  if (section) {
    const band = await menuBand(section, path);
    return band && { items: band.items, parent: band.parent, note: band.note };
  }
  if (!CAMPUS_PATH.test(path) || !PAGE_CONFIG[path]) return null;
  const doc = await pageDocument(CAMPUSES_SLUG);
  if ("unpublished" in doc || !doc.api) return null;
  const list = doc.api.sections.find((s) => s.type === "STRUCTURED" && s.structuredContentType?.key === "campus");
  const items = (list?.items ?? []).flatMap((item) => {
    const href = pathOfCmsSlug(item.slug);
    const title = item.title?.trim();
    return href && title && href !== path ? [{ id: pageIdOf(href) ?? href, title, href }] : [];
  });
  return { items, note: `siblingBand←${CAMPUSES_SLUG}:campus(${items.length})` };
}

// Primary pages that keep an unbuilt link as an unlinked row, in the sub-page
// rail AND in their sections' own links: a landing whose children are all
// designed but unbuilt reads as broken with an empty rail (§69), and its
// "Read more" pointers to those children are the same records (§73). Every
// other page still drops an unbuilt link (§58).
const KEEP_UNBUILT = new Set(["/programmes", "/study", "/research", "/consulting", "/people"]);

// Pages whose sibling band keeps an unbuilt sibling as an unlinked row — the
// band of a landing whose children are built one at a time would otherwise thin
// out or vanish (§74, §75). A sibling that is built links as usual. Every page
// whose band is read from the menu (`siblingBandFrom`, §139, §187) is one too.
// Since §187 the centres', Consulting's and People's bands are the menu's in
// LIVE; their entries here are the FIXTURE build's, whose bands are still the
// fixtures'.
const KEEP_UNBUILT_BAND = new Set([
  // Research & Publications' centres: one not published (Nation Building, §219)
  // stays an unlinked row in every centre's band (§79).
  ...RESEARCH_CHILDREN.map((c) => researchPath(c.slug)),
  // Regulatory's three: each built one at a time, the others unlinked rows (§86).
  ...REGULATORY_CHILDREN.map((c) => c.path),
  // Consulting & Entrepreneurship's five, from its rail (§92).
  ...CONSULTING.derived.subPageLinks.map((link) => link.href),
  // People's eight, from its rail (§95).
  ...PEOPLE.derived.subPageLinks.map((link) => link.href),
]);

// cache(): generateMetadata and the page both call this; one fetch and one log
// line per render.
export const getPage = cache(async (path: string): Promise<PageData | null> => {
  // Resources and its labs are not in FIXTURES: the landing is built from the
  // CMS's lab list, and a lab is its fixture copy or, for one the CMS added
  // since, an empty page its document fills (§104).
  const fixture = FIXTURES[path] ?? (await resourcesFixture(path));
  if (!fixture) return null;
  // One rule for every lab document, not one entry per lab (§104).
  const config = PAGE_CONFIG[path] ?? labConfig(path);
  // The article index registers which /about/news-events/[slug] routes exist;
  // the gate below and every card's href read it.
  // The faculty index, likewise: it registers the member pages, so a person
  // card on this page (Director's Message) links exactly those that build (§83).
  // The lab list, likewise: the landing and every lab's band link the labs
  // that build (§104).
  // The published index, likewise: it withdraws every link to a CMS-owned page
  // whose document is not published (published.ts, §127).
  // A CMS-owned page reads its document through pageDocument: not published
  // (a 404, or no title) means no page. A lab is named by the lab list, so its
  // document's 404 is the CMS contradicting itself, and fails the build.
  const [doc] = await Promise.all([
    PAGE_CONFIG[path] ? pageDocument(PAGE_CONFIG[path].slug) : config ? cmsFetch(`/public/content/${config.slug}`, isPublicContentResponse).then((api) => ({ api })) : { api: null },
    articleFeed(),
    facultyIndex(),
    labIndex(),
    publishedIndex(),
    // The page re-renders on its next load after its own document is edited (§210).
    markOwnDocument(config?.slug),
    // A campus page's discipline cards link the discipline pages (§200). The
    // records are the faculty index's own requests.
    ...(config?.detail?.lists?.disciplines ? [disciplineIndex("bdes"), disciplineIndex("mdes")] : []),
  ]);
  if ("unpublished" in doc) return null;
  // On /hi, by-title rules match the English twin of each section (§189): the
  // English document is the published index's request, or for a lab the
  // English page's own.
  const api = await withMatchTitles(
    doc.api,
    async () => {
      if (!config) return null;
      if (!PAGE_CONFIG[path]) return cmsFetch(`/public/content/${config.slug}`, isPublicContentResponse, "en");
      const english = await pageDocument(config.slug, "en");
      return "api" in english ? english.api : null;
    },
    path,
  );

  // Referenced records (a person's designation is only on the record), fetched
  // here so the merge stays synchronous. One request each, memoised like the
  // document; a failure is a null the adapter falls back from.
  const slugs = api && config ? referencedSlugs(api, config) : [];
  const fetched = await Promise.all(
    slugs.map((slug) => cmsFetch(`/public/content/${slug}`, isPublicContentResponse)),
  );
  const records = new Map(slugs.map((slug, i) => [slug, fetched[i] ?? null]));
  const merged = api && config ? toPageResponse(api, fixture, config, records) : null;
  const staticSlots: StaticSlots = merged?.staticSlots ?? {};
  // markStatic: a page with no document is its fixture, whole (§103).
  if (!merged) markStatic(staticSlots, "*", "fixture");
  const built = merged?.response ?? fixture;
  // The listing's Archive row names the archive's own years (getArchive.ts);
  // About's award winners are the gallery's records (getAwards.ts).
  const withRecords =
    path === "/about/news-events"
      ? await withArchiveYears(built, staticSlots)
      : path === "/about"
        ? await withAwardRecords(built, staticSlots)
        : path === "/study" && merged
          ? await withAcademicCalendar(built, staticSlots, merged.sources)
          : built;
  const served = await withServedFiles(path, await withProgrammeParts(path, withRecords, api, staticSlots));
  // A lab's band and its heading, from the `resources` document's lists (§195).
  const lab = await withLabParts(path, served, staticSlots);
  const parts = lab.response;
  // The Sitemap's sections, generated from the site's navigation; a landing's
  // rail as it renders, read through this function (§106).
  const assembled =
    path === SITEMAP_PATH
      ? await withSitemapSections(parts, async (landing) => (await getPage(landing))?.derived.subPageLinks ?? [], staticSlots)
      : parts;
  // The band the adapter could not read from the page's own document (§187):
  // a new array, so keptByReference does not mark it.
  const band = await cmsBand(path);
  const withBand = band ? { ...assembled, derived: { ...assembled.derived, siblingBand: band.items } } : assembled;
  if (band) {
    // FROM_CMS: a page with no document would be marked whole ("*"); its band is not.
    markStatic(staticSlots, "derived.siblingBand", merged ? null : FROM_CMS);
    if (merged) {
      merged.sources.api.push(band.note);
      merged.sources.static = merged.sources.static.filter((unit) => unit !== "siblingBand");
    } else logDetail(`[cms] ${path}: ${band.note}`);
  }
  const keepUnbuilt = detailSections(config?.detail);
  if (KEEP_UNBUILT.has(path)) {
    keepUnbuilt.add(SUB_PAGE_RAIL);
    for (const section of withBand.page.sections) keepUnbuilt.add(section.id);
  }
  if (KEEP_UNBUILT_BAND.has(path) || config?.siblingBandFrom === "menu") keepUnbuilt.add(SIBLING_BAND);
  // LIVE: only what the CMS sends (§127). Before the gate, so a removed
  // section's links are not counted as withheld. The log names only what would
  // have shown: a removed section the gate would have emptied is not listed.
  const stripped =
    api && merged
      ? cmsOnly(withBand, fixture, api, staticSlots, merged.cmsBodies, () => {
          const shown = gatePage(withBand, { keepUnbuilt }).response.page.sections;
          return (id) => shown.some((s) => s.id === id && hasContent(s));
        })
      : null;
  const page = stripped?.response ?? withBand;
  if (stripped?.removed.length) {
    logDetail(`[cms] ${path}: removed in LIVE — ${stripped.removed.join(" · ")}`);
    report({ t: "removed", path, units: stripped.removed });
  }
  // The gate runs on every page, CMS or not: a fixture links to unbuilt routes
  // just as the API does.
  const { response, audit } = gatePage(page, {
    // The campus pages' detail-derived sections list records, so an unbuilt
    // link there stays as an unlinked row (route-gate.ts, STAGE-0-NOTES §58).
    keepUnbuilt,
  });
  // Only where the page draws a back link: a main landing shows none on a
  // direct visit, whatever its parent (§186).
  const parent = response.page.utility === "back" ? await parentLink(api) : null;
  const portrait = PORTRAIT.has(path) && api ? toMediaAsset(api.thumbnail) : undefined;
  if (merged && portrait) {
    if ("asset" in portrait) merged.sources.api.push("portrait←thumbnail");
    else merged.sources.static.push(`portrait(${portrait.rejected})`);
  }
  if (merged) {
    const { sources } = merged;
    // The back link (§186): the document's parent, or the route's fallback.
    if (parent) sources.api.push("backNav←parent");
    else if (response.page.utility === "back") sources.static.push(`backNav(${api?.parent ? `parent ${api.parent.slug} unusable` : "no parent"})`);
    for (const line of sources.lines ?? []) logDetail(`[cms] ${path}: ${line}`);
    logDetail(
      `[cms] ${path}: api=${sources.api.join(",") || "none"}` +
        (sources.appended.length ? ` · appended=${sources.appended.join(",")}` : "") +
        ` · static=${sources.static.join(",") || "none"}` +
        (sources.notes.length ? ` · ${sources.notes.join(" · ")}` : "") +
        ` · ${auditSummary(audit)}`,
    );
  }
  logMissingRoutes(path, audit);
  // The gate returns page + derived only; the grouped cards and the rail's
  // buttons ride beside them.
  const apply = APPLY[path];
  const cmsApply = apply?.linkIn && api ? linkBlockUrl(api, apply.linkIn) : undefined;
  const applyUrl = cmsApply ?? apply?.href;
  if (apply?.href && !cmsApply) markStatic(staticSlots, "railLinks", "static:programme-parts.ts#ADMISSIONS_URL");
  return {
    ...response,
    ...(page.groupedItems ? { groupedItems: page.groupedItems } : {}),
    ...(applyUrl ? { railLinks: [{ key: "apply" as const, url: applyUrl }] } : {}),
    ...hasTranslationOf(api),
    ...(portrait && "asset" in portrait ? { portrait: portrait.asset } : {}),
    ...(parent ? { parent } : {}),
    ...(band?.parent || lab.bandParent || merged?.bandParent
      ? { bandParent: band?.parent || lab.bandParent || merged?.bandParent }
      : {}),
    staticSlots: staticSlotsOf(path, staticSlots, { ...response, railLinks: applyUrl ? [applyUrl] : [], parent }),
  };
});

const STUDY_CALENDAR_SECTION = "section-study-notifications";

/** /study's Academic Notifications rows in LIVE are Home's calendar tile's:
 *  the same content-items request, so one cache entry feeds both pages and
 *  they cannot drift (§138). The study document sends no such section. With
 *  no usable rows the fixture section stays untouched, and cms-only removes it
 *  like any section the CMS does not feed. The title and the "All
 *  notifications" link are the board's (front-end structure). */
async function withAcademicCalendar(response: PageResponse, staticSlots: StaticSlots, log: SourceLog): Promise<PageResponse> {
  const list = await cmsFetch(ACADEMIC_CALENDAR_LIST, isContentItems);
  const { entries, notes } = list ? calendarFromItems(list.items) : { entries: [], notes: ["list unavailable"] };
  log.notes.push(...notes.map((note) => `academic calendar: ${note}`));
  if (!entries.length) return response;
  log.static = log.static.filter((unit) => unit !== "section:notifications");
  log.api.push(`section:notifications←academic-calendar(${entries.length})`);
  const sections = response.page.sections.map((s): Section =>
    s.id === STUDY_CALENDAR_SECTION && s.type === "cards"
      ? {
          ...s,
          items: entries.map(({ id, title, date }) => ({ id, title, date, notice: true as const })) as unknown as typeof s.items,
        }
      : s,
  );
  markStatic(
    staticSlots,
    Object.keys(staticSlots).filter((slot) => slot === `section:${STUDY_CALENDAR_SECTION}` || slot.startsWith(`item:${STUDY_CALENDAR_SECTION}:`)),
    null,
  );
  return { ...response, page: { ...response.page, sections } };
}

/** A programme page's parts from outside its document: the discipline records
 *  as grouped cards, and, with no document, the board's key-info rows. */
async function withProgrammeParts(
  path: string,
  response: PageResponse,
  api: PublicContentResponse | null,
  staticSlots: StaticSlots,
): Promise<PageResponse> {
  let out = response;
  const rows = KEY_INFO[path];
  if (rows && (api || out.page.keyInfo.length === 0)) {
    const t = await getTranslations("KeyInfo");
    // No await for the campus names in an English-only build (campus-names.ts).
    const nameOf = HINDI ? await campusNames() : campusName;
    const keyInfo: LabelValue[] = rows.flatMap((row) => {
      const value = row.key === "campus" ? nameOf(row.campus) : row.value;
      return value ? [{ label: t(row.key), value }] : [];
    });
    if (api) {
      logDetail(`[cms] ${path}: key info: fixture fact rows not shown (§137) — ${keyInfo.map((r) => `"${r.label}" ${r.value}`).join(" · ")}`);
    } else {
      out = { ...out, page: { ...out.page, keyInfo } };
      markStatic(staticSlots, "keyInfo", `fixture:programme-bdes.ts#BDES_KEY_INFO`);
    }
  }
  const disciplines = DISCIPLINES[path];
  // The discipline pages this build makes, registered with the route gate so
  // the cards link exactly those (getDiscipline.ts, STAGE-0-NOTES §72).
  if (disciplines) await disciplineIndex(disciplines.level);
  if (disciplines && api) {
    const result = await programmeDisciplines(disciplines.level);
    const at = out.page.sections.findIndex((s) => s.id === disciplines.section);
    const fs = out.page.sections[at];
    const count = result?.groups.reduce((n, g) => n + g.items.length, 0) ?? 0;
    if (result && fs && count > 0) {
      const cards: Section = {
        id: fs.id,
        page: fs.page,
        order: fs.order,
        type: "cards",
        title: fs.title,
        items: result.groups.flatMap((g) => g.items),
        links: fs.links,
        contacts: fs.contacts,
      };
      const sections = out.page.sections.map((s, i) => (i === at ? cards : s));
      markStatic(staticSlots, `section:${fs.id}`, null);
      out = {
        ...out,
        page: { ...out.page, sections },
        groupedItems: { ...out.groupedItems, [fs.id]: result.groups },
      };
    }
    logDetail(
      `[cms] ${path} disciplines: ` +
        (result
          ? `${count} records in ${result.groups.length} faculties (${result.groups.map((g) => `${g.label} ${g.items.length}`).join(", ")})` +
            (result.notes.length ? ` · ${result.notes.join(" · ")}` : "")
          : "list unavailable, fixture section stands"),
    );
  }
  return out;
}
