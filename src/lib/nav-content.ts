/**
 * Header navigation static content and route hierarchy.
 */
import { FACULTY_BY_THEME, THEMES, VISIBLE_THEMES, type Theme } from "@/lib/theme-constants";
import { KMC } from "@/lib/kmc";
import { YOUNG_DESIGNERS_URL } from "@/lib/external-sites";

export interface NavLink {
  label: string;
  href: string;
  /** An absolute URL on another site: opens in a new tab, and the back link
   *  never names it (it is not a route of this site). */
  external?: boolean;
}

export interface NavSection {
  id: string;
  title: string;
  /** The section's own landing page route, if present. */
  href?: string;
  links: NavLink[];
}

// Some sub-links have no destination page designed yet (sitemap notes 25 of 44);
// the hrefs still follow the derived path scheme so they resolve once built.
// TODO(designer): an external row (Alpavirama) looks like any other. Should a
// row that leaves the site say so (a glyph, or a label)?
export const MENU_SECTIONS: NavSection[] = [
  {
    id: "about",
    title: "About NID",
    href: "/about",
    links: [
      { label: "History", href: "/about/history" },
      { label: "Charter", href: "/about/charter" },
      { label: "Campuses", href: "/about/campuses" },
      { label: "News & Events", href: "/about/news-events" },
      { label: "Our Themes", href: "/about/our-themes" },
      // TODO(designer): an addition to the architecture
      // (DECISION-MISSING-PAGES-07-OCT, 7 Oct 2026). sitemap.json files the page
      // under 11 Regulatory, which has no page and no menu section; the row
      // sits under About, where nid.edu files it (STAGE-0-NOTES §86).
      { label: "NID Act, Rules, Ordinances & Statutes", href: "/regulatory/nid-act" },
      // TODO(designer): the same addition (§87).
      { label: "Annual Reports", href: "/regulatory/annual-reports" },
    ],
  },
  {
    id: "programmes",
    title: "Programmes",
    links: [
      { label: "Curriculum Objectives", href: "/programmes/curriculum-objectives" },
      // B.Des's successor, in the CMS menu's place for it; not in the Figma
      // architecture (STAGE-0-NOTES §142). The B.Des row stays for the FIXTURE
      // build: the LIVE menu is the CMS's, which no longer lists B.Des.
      { label: "Integrated Masters Programmes", href: "/programmes/integrated-masters" },
      { label: "Bachelor of Design", href: "/programmes/bdes" },
      { label: "Master of Design", href: "/programmes/mdes" },
      { label: "Ph.D", href: "/programmes/phd" },
      { label: "Faculty Development Programme", href: "/programmes/fdp" },
      // TODO(designer): added 7 Oct 2026 by user decision (STAGE-0-NOTES §103);
      // not in the Figma architecture. FIXTURE only: the LIVE menu is the
      // CMS's, which needs a nav item for it (backend ask CTL2).
      { label: "Centre for Teaching and Learning", href: "/programmes/ctl" },
      // TODO(designer): added 7 Oct 2026 by user decision (STAGE-0-NOTES §104);
      // not in the Figma architecture. FIXTURE only: the LIVE menu is the
      // CMS's, which needs a nav item for it (backend ask RS7).
      { label: "Resources", href: "/programmes/resources" },
      { label: "Industry & Online Programmes", href: "/programmes/industry-online" },
      {
        label: "International & Collaborative Programmes",
        href: "/programmes/international",
      },
    ],
  },
  {
    id: "study",
    title: "Study at NID",
    links: [
      { label: "Admission Process", href: "/study/admission" },
      { label: "Life at NID", href: "/study/life-at-nid" },
      { label: "Admission Notifications", href: "/study/notifications" },
      { label: "PM Vidyalaxmi Scheme", href: "/study/pm-vidyalaxmi" },
      { label: "Young Designers", href: YOUNG_DESIGNERS_URL, external: true },
    ],
  },
  {
    id: "research",
    title: "Research & Publications",
    links: [
      { label: "Innovation Center for Natural Fiber", href: "/research/natural-fiber" },
      { label: "International Centre for Indian Crafts (ICIC)", href: "/research/icic" },
      { label: "Center for Bamboo Initiatives", href: "/research/bamboo" },
      { label: "Railway Design Center", href: "/research/railway" },
      { label: "Smart Handloom Innovation Centre", href: "/research/handloom" },
      {
        label: "Design Research & Innovation Centre for Nation Building",
        href: "/research/nation-building",
      },
      { label: "NID Press", href: "/research/nid-press" },
      { label: "Intellectual Property Rights Cell", href: "/research/ipr" },
    ],
  },
  {
    id: "consulting",
    title: "Consulting & Entrepreneurship",
    links: [
      { label: "Integrated Design Services", href: "/consulting/ids" },
      { label: "Outreach Programmes", href: "/consulting/outreach" },
      { label: "National Design Business Incubator", href: "/consulting/ndbi" },
    ],
  },
  // Three rows are sections of /kmc, reached by their anchors; e-Resources is
  // its page (src/lib/kmc.ts, STAGE-0-NOTES §125).
  {
    id: "kmc",
    title: "Knowledge Management Centre",
    links: [
      { label: "Design Classics Collection", href: KMC.designClassics },
      { label: "KMC Database", href: KMC.database },
      { label: "Services", href: KMC.services },
      { label: "e-Resources", href: KMC.eResources },
    ],
  },
  {
    id: "people",
    title: "People",
    links: [
      { label: "Visitor / President of India", href: "/people/visitor" },
      { label: "Founding Faculty", href: "/people/founding-faculty" },
      { label: "Governing Council", href: "/people/governing-council" },
      { label: "NID Senate", href: "/people/senate" },
      { label: "Faculty", href: "/people/faculty" },
      { label: "Staff", href: "/people/staff" },
      { label: "Notable Alumni", href: "/people/alumni" },
    ],
  },
  {
    id: "events",
    title: "Events",
    links: [
      // The festival's own site, not an event page of this one.
      { label: "Alpavirama", href: "https://alpavirama.nid.edu", external: true },
      { label: "Drawing Dialogues", href: "/about/news-events/drawing-dialogues" },
      { label: "Shifting Paradigms", href: "/about/news-events/shifting-paradigms" },
    ],
  },
  {
    id: "industry-connect",
    title: "Industry Connect",
    links: [
      { label: "Industry MoUs", href: "/industry/mous" },
      { label: "Placements", href: "/industry/placements" },
      { label: "Shifting Paradigms", href: "/about/news-events/shifting-paradigms" },
    ],
  },
];

// Home's title. It is not in MENU_SECTIONS — the wordmark reaches Home, not a
// menu row — but the back-nav has to be able to name it, because arriving at a
// page from the landing grid is the commonest way in.
export const HOME_NAV: NavLink = { label: "Home", href: "/" };

// Built pages the menu does not list as a link but a visitor arrives FROM — the
// archive links every event, About links the gallery; Programmes, Study at NID,
// Research & Publications, Consulting & Entrepreneurship, Knowledge Management
// Centre and People are menu titles, which are not links; Careers, Tenders, Right to Information and the
// Sitemap are footer rows (§101, §102, §106) — so the back link can name them.
// The Sitemap lists them too (getSitemap.ts).
// Their labels are the pages' own titles.
export const UNLISTED_PAGES: NavLink[] = [
  { label: "News & Events Archive", href: "/about/news-events/archive" },
  { label: "Student Awards Gallery", href: "/about/student-awards" },
  { label: "Programmes", href: "/programmes" },
  { label: "Study at NID", href: "/study" },
  { label: "Research & Publications", href: "/research" },
  { label: "Consulting & Entrepreneurship", href: "/consulting" },
  { label: "Knowledge Management Centre", href: KMC.landing },
  { label: "People", href: "/people" },
  { label: "Careers", href: "/careers" },
  { label: "Tenders", href: "/tenders" },
  { label: "Right to Information", href: "/regulatory/rti" },
  { label: "Sitemap", href: "/sitemap" },
];

// Map of route path to display title derived from MENU_SECTIONS for BackNav labels.
// External rows are not routes of this site, so they are not in it.
const ROUTE_TITLE: Record<string, string> = Object.fromEntries([
  [HOME_NAV.href, HOME_NAV.label],
  ...UNLISTED_PAGES.map((page) => [page.href, page.label] as const),
  ...MENU_SECTIONS.flatMap((section) => [
    ...(section.href ? [[section.href, section.title] as const] : []),
    ...section.links.filter((link) => !link.external).map((link) => [link.href, link.label] as const),
  ]),
]);

/** The page title for a route, or undefined if the site has no name for it. */
export function routeTitle(route: string): string | undefined {
  return ROUTE_TITLE[route];
}

// The drawer's Apply (with Hindi, STAGE-0-NOTES §136) points at the admissions flow.
export const APPLY_HREF = "/study/admission";

// Display names. A theme the picker offers has its own short name, oblique to
// its faculty stream (Kiln for Industrial Design; theme-constants.ts, STAGE-0-
// NOTES §118); the hidden ones keep their craft names for when they return. No
// national symbol is ever a visible name: Peacock, Lotus and Tiger are internal
// ids only (§110).
const CRAFT_LABELS: Record<Theme, string> = {
  peacock: "Peacock",
  lotus: "Lotus",
  indigo: "Indigo",
  henna: "Henna",
  yoga: "Yoga",
  tanjore: "Tanjore",
  khadi: "Khadi",
  terracotta: "Terracotta",
  ikkat: "Ikkat",
  tiger: "Tiger",
};

export const THEME_LABELS: Record<Theme, string> = Object.fromEntries(
  THEMES.map((t) => [t, FACULTY_BY_THEME[t]?.themeName ?? CRAFT_LABELS[t]]),
) as Record<Theme, string>;

export type ThemeNameKey = keyof (typeof import("../../messages/en.json"))["ThemeName"];

/** A visible theme's key in the ThemeName messages, which name it on Hindi
 *  pages (transliterated, not translated: Kiln is किल्न; STAGE-0-NOTES §136).
 *  Keyed by the English name, not the internal id, so the review sheet never
 *  shows Peacock or Lotus. en.json's values must say what THEME_LABELS says:
 *  an English-only build renders THEME_LABELS, a build with Hindi the messages.
 *  Read through useThemeName (client) or themeNames (src/lib/theme-names.ts). */
export const THEME_NAME_KEY: Partial<Record<Theme, ThemeNameKey>> = {
  terracotta: "kiln",
  tanjore: "lantern",
  indigo: "loom",
  peacock: "circuit",
  henna: "threshold",
  lotus: "confluence",
};

// Re-exported so header components import the ordered lists from one place.
export { THEMES, VISIBLE_THEMES };
