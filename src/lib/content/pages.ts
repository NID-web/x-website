// The page ids the front end has to know by name: card kinds are chosen by an
// item's parent, and card hrefs are built from the parent's path. Both are
// derivable from Page.parent once the API serves the tree (NID-CONTEXT.md
// §8.4); until then this is the static half of that derivation.
//
// TODO(review): PageResponse gives cards items no resolved href. Propose a
// derived `path` on every Page in a response (the way MenuNode and breadcrumb
// entries carry one) so this table can go.
import type { Page, UUID } from "@/lib/content-model";
import { disciplineBase } from "@/lib/content/discipline-route";
import { labPath } from "@/lib/content/resources";

export const PAGE_ID = {
  about: "page-about",
  charter: "page-about-charter",
  directorsMessage: "page-about-directors-message",
  history: "page-about-history",
  campuses: "page-about-campuses",
  newsEvents: "page-about-news-events",
  ourThemes: "page-about-our-themes",
  studentAwards: "page-about-student-awards",
  newsArchive: "page-about-news-archive",
  people: "page-people",
  peopleFacultyStalwarts: "page-people-faculty-stalwarts",
  peopleFaculty: "page-people-faculty",
  peopleGoverningCouncil: "page-people-governing-council",
  peopleSenate: "page-people-senate",
  peopleStaff: "page-people-staff",
  peopleAlumni: "page-people-alumni",
  peoplePrideOfNid: "page-people-pride-of-nid",
  peopleVisitor: "page-people-visitor",
  careers: "page-careers",
  tenders: "page-tenders",
  privacy: "page-privacy",
  terms: "page-terms",
  // Under Industry Connect, which has no landing page (STAGE-0-NOTES §182).
  industryPlacements: "page-industry-placements",
  sitemap: "page-sitemap",
  campusAhmedabad: "page-about-campuses-ahmedabad",
  campusGandhinagar: "page-about-campuses-gandhinagar",
  campusBengaluru: "page-about-campuses-bengaluru",
  programmes: "page-programmes",
  curriculumObjectives: "page-programmes-curriculum-objectives",
  programmeBdes: "page-programmes-bdes",
  programmeIntegratedMasters: "page-programmes-integrated-masters",
  programmeMdes: "page-programmes-mdes",
  programmePhd: "page-programmes-phd",
  programmeFdp: "page-programmes-fdp",
  programmeCtl: "page-programmes-ctl",
  programmesResources: "page-programmes-resources",
  programmeInternational: "page-programmes-international",
  consulting: "page-consulting",
  consultingIds: "page-consulting-ids",
  consultingContinuingEducation: "page-consulting-continuing-education",
  consultingOutreach: "page-consulting-outreach",
  consultingNdbi: "page-consulting-ndbi",
  programmesIndustryOnline: "page-programmes-industry-online",
  research: "page-research",
  researchRailway: "page-research-railway",
  researchNaturalFiber: "page-research-natural-fiber",
  researchIcic: "page-research-icic",
  researchBamboo: "page-research-bamboo",
  researchHandloom: "page-research-handloom",
  researchNationBuilding: "page-research-nation-building",
  researchIpr: "page-research-ipr",
  researchNidPress: "page-research-nid-press",
  study: "page-study",
  studyAdmission: "page-study-admission",
  studyLifeAtNid: "page-study-life-at-nid",
  studyNotifications: "page-study-notifications",
  studyPmVidyalaxmi: "page-study-pm-vidyalaxmi",
  regulatoryNidAct: "page-regulatory-nid-act",
  regulatoryAnnualReports: "page-regulatory-annual-reports",
  regulatoryRti: "page-regulatory-rti",
  // Knowledge Management Centre, sitemap.json §07 (STAGE-0-NOTES §125).
  kmc: "page-kmc",
  kmcEResources: "page-kmc-e-resources",
  // The parent a CMS discipline card hangs off. It has NO path on purpose: no
  // per-discipline route exists in sitemap.json, so a discipline card renders
  // unlinked and the route backlog logs no path that was only guessed.
  disciplines: "page-disciplines",
} as const;

const PATH: Record<UUID, string> = {
  [PAGE_ID.about]: "/about",
  [PAGE_ID.charter]: "/about/charter",
  [PAGE_ID.directorsMessage]: "/about/directors-message",
  [PAGE_ID.history]: "/about/history",
  [PAGE_ID.campuses]: "/about/campuses",
  [PAGE_ID.newsEvents]: "/about/news-events",
  [PAGE_ID.ourThemes]: "/about/our-themes",
  [PAGE_ID.studentAwards]: "/about/student-awards",
  [PAGE_ID.newsArchive]: "/about/news-events/archive",
  [PAGE_ID.people]: "/people",
  [PAGE_ID.peopleFacultyStalwarts]: "/people/faculty-stalwarts",
  [PAGE_ID.peopleFaculty]: "/people/faculty",
  [PAGE_ID.peopleGoverningCouncil]: "/people/governing-council",
  [PAGE_ID.peopleSenate]: "/people/senate",
  [PAGE_ID.peopleStaff]: "/people/staff",
  [PAGE_ID.peopleAlumni]: "/people/alumni",
  [PAGE_ID.peoplePrideOfNid]: "/people/pride-of-nid",
  [PAGE_ID.peopleVisitor]: "/people/visitor",
  [PAGE_ID.careers]: "/careers",
  [PAGE_ID.tenders]: "/tenders",
  [PAGE_ID.privacy]: "/privacy",
  [PAGE_ID.terms]: "/terms",
  [PAGE_ID.industryPlacements]: "/industry/placements",
  [PAGE_ID.sitemap]: "/sitemap",
  [PAGE_ID.campusAhmedabad]: "/about/campuses/ahmedabad",
  [PAGE_ID.campusGandhinagar]: "/about/campuses/gandhinagar",
  [PAGE_ID.campusBengaluru]: "/about/campuses/bengaluru",
  [PAGE_ID.programmes]: "/programmes",
  [PAGE_ID.curriculumObjectives]: "/programmes/curriculum-objectives",
  [PAGE_ID.programmeBdes]: "/programmes/bdes",
  [PAGE_ID.programmeIntegratedMasters]: "/programmes/integrated-masters",
  [PAGE_ID.programmeMdes]: "/programmes/mdes",
  [PAGE_ID.programmePhd]: "/programmes/phd",
  [PAGE_ID.programmeFdp]: "/programmes/fdp",
  [PAGE_ID.programmeCtl]: "/programmes/ctl",
  [PAGE_ID.programmesResources]: "/programmes/resources",
  [PAGE_ID.programmeInternational]: "/programmes/international",
  [PAGE_ID.consulting]: "/consulting",
  [PAGE_ID.consultingIds]: "/consulting/ids",
  [PAGE_ID.consultingContinuingEducation]: "/consulting/continuing-education",
  [PAGE_ID.consultingOutreach]: "/consulting/outreach",
  [PAGE_ID.consultingNdbi]: "/consulting/ndbi",
  [PAGE_ID.programmesIndustryOnline]: "/programmes/industry-online",
  [PAGE_ID.research]: "/research",
  [PAGE_ID.researchRailway]: "/research/railway",
  [PAGE_ID.researchNaturalFiber]: "/research/natural-fiber",
  [PAGE_ID.researchIcic]: "/research/icic",
  [PAGE_ID.researchBamboo]: "/research/bamboo",
  [PAGE_ID.researchHandloom]: "/research/handloom",
  [PAGE_ID.researchNationBuilding]: "/research/nation-building",
  [PAGE_ID.researchIpr]: "/research/ipr",
  [PAGE_ID.researchNidPress]: "/research/nid-press",
  [PAGE_ID.study]: "/study",
  [PAGE_ID.studyAdmission]: "/study/admission",
  [PAGE_ID.studyLifeAtNid]: "/study/life-at-nid",
  [PAGE_ID.studyNotifications]: "/study/notifications",
  [PAGE_ID.studyPmVidyalaxmi]: "/study/pm-vidyalaxmi",
  [PAGE_ID.regulatoryNidAct]: "/regulatory/nid-act",
  [PAGE_ID.regulatoryAnnualReports]: "/regulatory/annual-reports",
  [PAGE_ID.regulatoryRti]: "/regulatory/rti",
  [PAGE_ID.kmc]: "/kmc",
  [PAGE_ID.kmcEResources]: "/kmc/e-resources",
};

// A lab's page id is its CMS slug under a fixed prefix (§104): the labs come
// from the CMS list, so no PAGE_ID can name one the CMS adds, and a `Link` to a
// lab still needs an id. pathOf derives the route from it.
const LAB_ID = "page-lab-";
export const labPageId = (slug: string): UUID => `${LAB_ID}${slug}`;

// A built page with no PAGE_ID (an article at /about/news-events/<slug>) named
// by its route, so a generated `Link` can point at it: the Sitemap's rows
// (§106). pathOf returns the route as it is.
const ROUTE_ID = "page-route:";
export const routePageId = (path: string): UUID => `${ROUTE_ID}${path}`;

// A page id may carry a fragment: the news-archive id plus "#" and a year is
// that year's group on the archive, which the listing's Archive row links to.
// TODO(review): backend — `Link` has no fragment field; this stands in for one.
export function pathOf(id: UUID): string | undefined {
  const [page, fragment] = id.split("#");
  const path =
    PATH[page!] ??
    (page!.startsWith(LAB_ID)
      ? labPath(page!.slice(LAB_ID.length))
      : page!.startsWith(ROUTE_ID)
        ? page!.slice(ROUTE_ID.length)
        : undefined);
  return path && fragment ? `${path}#${fragment}` : path;
}

/** The page id known by this path, if any — the way back from a CMS slug's
 *  route to a `Link`, which carries a page id, never a path. */
export function pageIdOf(path: string): UUID | undefined {
  return Object.keys(PATH).find((id) => PATH[id] === path);
}

/** A page's route: its parent's path plus its own slug. A discipline RECORD's
 *  (a campus page's card, §200) is under the programme its slug ends in. */
export function pagePath(page: Pick<Page, "slug" | "parent">): string | undefined {
  if (page.parent === null) return `/${page.slug}`;
  if (page.parent === PAGE_ID.disciplines) {
    const level = (["bdes", "mdes"] as const).find((l) => page.slug.endsWith(`-${l}`));
    return level && `${PATH[level === "bdes" ? PAGE_ID.programmeBdes : PAGE_ID.programmeMdes]}/${disciplineBase(page.slug, level)}`;
  }
  const parent = PATH[page.parent];
  return parent ? `${parent}/${page.slug}` : undefined;
}

// TODO(review): the cards union is Discipline | Programme | Page, so news
// articles, campuses and award-winning students all arrive as Page and the
// card is chosen by which page they hang off. Adding NewsArticle, Campus and
// Person to the union lets the kind come from the record instead.
export type CardKind = "news" | "campus" | "alumni" | "pride" | "thumb";

const CARD_KIND_BY_PARENT: Record<UUID, CardKind> = {
  [PAGE_ID.newsEvents]: "news",
  [PAGE_ID.campuses]: "campus",
  [PAGE_ID.studentAwards]: "alumni",
  // Alumni's Notable Alumni (STAGE-0-NOTES §100).
  [PAGE_ID.peopleAlumni]: "alumni",
  // Pride of NID's awardees: AlumniCard on the Pride bed, the home tile's twin
  // (STAGE-0-NOTES §108).
  [PAGE_ID.peoplePrideOfNid]: "pride",
  // The campus pages' Disciplines: programme pages on the fixture, CMS
  // discipline records with the API (§57).
  [PAGE_ID.programmes]: "thumb",
  [PAGE_ID.disciplines]: "thumb",
  // Research & Publications' centres (STAGE-0-NOTES §78).
  [PAGE_ID.research]: "thumb",
  // History's convocation records: a photograph and a year each, no page
  // (STAGE-0-NOTES §130).
  [PAGE_ID.history]: "thumb",
};

export function cardKind(item: Pick<Page, "parent">): CardKind | undefined {
  return item.parent === null ? undefined : CARD_KIND_BY_PARENT[item.parent];
}

// TODO(review): the static half of BACKEND-HOME-TASKS A3. The CMS gives every
// item a flat, globally unique slug (`ahmedabad-campus`); the site's routes are
// nested and use their own last segment (`/about/campuses/ahmedabad`). Neither
// is derivable from the other, so until CardRef carries a path this table is
// the only place the two meet — an unlisted slug is dropped, never guessed.
// Every route below is design/tokens/sitemap.json's, never derived from the
// slug: `integrated-design-services` is /consulting/ids and `placements` is
// /industry/placements there. A slug the sitemap does not list stays out of
// this table, and whatever looks it up drops that link and logs it. One
// exception, for hrefs only: the live footer's `nid-alumni-data-registration`
// is a stand-in document (no form, no alt text, files that 404) for the notice
// the `alumni` document carries, so its row opens /people/alumni, which reads
// `alumni` and never fetches it. Remove the line when the backend retires the
// stand-in (ask AL1, STAGE-0-NOTES §100).
const PATH_BY_CMS_SLUG: Record<string, string> = {
  "about-nid": "/about",
  history: "/about/history",
  charter: "/about/charter",
  "directors-message": "/about/directors-message",
  campuses: "/about/campuses",
  "news-events": "/about/news-events",
  "our-themes": "/about/our-themes",
  "ahmedabad-campus": "/about/campuses/ahmedabad",
  "gandhinagar-campus": "/about/campuses/gandhinagar",
  "bengaluru-campus": "/about/campuses/bengaluru",
  programmes: "/programmes",
  "centre-for-teaching-and-learning": "/programmes/ctl",
  resources: "/programmes/resources",
  // The three degree pages are `programme` records under their own slugs; the
  // routes keep the short names (STAGE-0-NOTES §129). `bdes`, `mdes` and `phd`
  // are retired in the CMS and 404.
  "bachelor-of-design": "/programmes/bdes",
  "master-of-design": "/programmes/mdes",
  doctorate: "/programmes/phd",
  // B.Des's successor, also a `programme` record (STAGE-0-NOTES §142).
  "integrated-masters-programmes": "/programmes/integrated-masters",
  "curriculum-objectives": "/programmes/curriculum-objectives",
  fdp: "/programmes/fdp",
  "industry-and-online-programmes": "/programmes/industry-online",
  international: "/programmes/international",
  "study-at-nid": "/study",
  "admission-process": "/study/admission",
  "life-at-nid": "/study/life-at-nid",
  "academic-notifications": "/study/notifications",
  "pm-vidyalaxmi-scheme": "/study/pm-vidyalaxmi",
  people: "/people",
  faculty: "/people/faculty",
  "governing-council": "/people/governing-council",
  "nid-senate": "/people/senate",
  staff: "/people/staff",
  alumni: "/people/alumni",
  "nid-alumni-data-registration": "/people/alumni",
  "president-of-india": "/people/visitor",
  "pride-of-nid": "/people/pride-of-nid",
  "research-publications": "/research",
  "innovation-center-natural-fiber": "/research/natural-fiber",
  icic: "/research/icic",
  bamboo: "/research/bamboo",
  "railway-design-center": "/research/railway",
  handloom: "/research/handloom",
  "nation-building": "/research/nation-building",
  ipr: "/research/ipr",
  "nid-press": "/research/nid-press",
  contact: "/contact",
  careers: "/careers",
  "integrated-design-services": "/consulting/ids",
  "continuing-education-programme": "/consulting/continuing-education",
  "outreach-programmes": "/consulting/outreach",
  // A temporary slug (§184). Slugs cannot be edited in the CMS, so when NID
  // publishes a replacement record, change its slug here and in page-config.ts.
  "yet-to-confirm-national-design-business-incubator": "/consulting/ndbi",
  "consulting-and-entrepreneurship": "/consulting",
  placements: "/industry/placements",
  tenders: "/tenders",
  "nid-act": "/regulatory/nid-act",
  "annual-reports": "/regulatory/annual-reports",
  "right-to-information": "/regulatory/rti",
  "privacy-policy": "/privacy",
  "terms-and-conditions": "/terms",
  sitemap: "/sitemap",
  "knowledge-management-centre": "/kmc",
  // A temporary slug (§193), as NDBI's. Slugs cannot be edited in the CMS, so
  // when NID publishes a replacement record, change its slug here and in
  // page-config.ts.
  "yet-to-confirm-kmc-e-resources": "/kmc/e-resources",
  // The two events sitemap.json names by a short path (09 Events), stated
  // rather than matched on title (STAGE-0-NOTES §68). Under News & Events, as
  // every event is: there is no /events route (§85).
  "drawing-dialogues-calibration-and-celebration-of-drawing-in-design": "/about/news-events/drawing-dialogues",
  "shifting-paradigms-design-education-next": "/about/news-events/shifting-paradigms",
};

// One story, one page: a CMS record that tells the same story as another opens
// the other's page, its own URLs 308 there, and no list shows it (§68). Stated,
// never matched on title. The seed event "drawing-dialogues" (an "illustration
// festival" on 15 Sep) collides by name with the Drawing Dialogues symposium.
export const SAME_STORY: Record<string, string> = {
  "drawing-dialogues": "drawing-dialogues-calibration-and-celebration-of-drawing-in-design",
};

/** Content types whose items are events: their page is an article page with the
 *  event layout (a schedule rail, a split title), under /about/news-events. */
export const isEventType = (type: string | undefined) => type === "event" || type === "workshop";

export function pathOfCmsSlug(slug: string): string | undefined {
  return PATH_BY_CMS_SLUG[slug];
}

/** The CMS slug whose route is `path` — the table above, read backwards. */
export function cmsSlugOf(path: string): string | undefined {
  return Object.keys(PATH_BY_CMS_SLUG).find((slug) => PATH_BY_CMS_SLUG[slug] === path);
}

/** An article's route — news, event or workshop. Articles are the one
 *  collection whose route IS their CMS slug, under sitemap.json's
 *  /about/news-events/[slug] template (or a short path it names), the rule
 *  page-adapter.ts applies to the same collection as `slugUnderParent`. */
export function newsArticlePath(slug: string): string {
  return pathOfCmsSlug(slug) ?? `${pathOf(PAGE_ID.newsEvents)}/${slug}`;
}

/** The page a CMS collection item opens — THE rule for every card, archive row
 *  and "More news" link: every news, event and workshop item under
 *  /about/news-events (there is no /events route, §85), a same-story duplicate
 *  at its canonical record's page. The type no longer picks the URL. */
export function itemPath(slug: string): string {
  return newsArticlePath(SAME_STORY[slug] ?? slug);
}
