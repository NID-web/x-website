// The Sitemap's list (STAGE-0-NOTES §106), generated from the site's own
// navigation data and never hand-written: a page built tomorrow appears with no
// edit here. getPage calls this for /sitemap only; the rows are ordinary
// `links` sections, so no component reads navigation data.
//
// Five sources, in priority order; a destination appears once, under the
// first source that lists it, with that source's label:
//   1. the header menu (MENU_SECTIONS), in both modes: the LIVE header is the
//      CMS's, but this is the designed structure, and it lists CTL and
//      Resources, which the CMS menu does not yet;
//   2. each landing's sub-page rail (Continuing Education and Director's
//      Message are listed nowhere else), under its landing's menu section;
//   3. UNLISTED_PAGES: a section's landing heads its menu section (matched by
//      title); the rest go to Quick Links;
//   4. the footer, as getSiteChrome gives it, into Quick Links;
//   5. the labs (labIndex, less WITHHELD), their own section after Programmes.
// Only built routes (builtHref) and external links; never this page itself.
// Dynamic children other than the labs (disciplines, faculty members,
// articles, the campus pages) are reached through their index pages.
//
// The sources decide the rows, their order and their links; a row for a
// CMS-owned page takes the CMS's name in LIVE (STAGE-0-NOTES §209): the header
// or footer menu's label, else the document's title, in the page's language.
// nav-content.ts still said "Bachelor of Design" and "Ph.D" after the CMS
// renamed them. Both are what the build already loads (the chrome, and the
// document the page itself and the published index request), so no request
// is added. FIXTURE has neither, so its names are nav-content.ts's.
import { getLocale, getTranslations } from "next-intl/server";
import type { LabelValue, Link, PageResponse, Section } from "@/lib/content-model";
import { labsInGroupOrder } from "@/lib/content/getResources";
import { getSiteChrome, routeTitlesOf } from "@/lib/content/getSiteChrome";
import { builtHref } from "@/lib/content/links";
import { labPageId, pageIdOf, routePageId } from "@/lib/content/pages";
import { cmsPageSlug, pageDocument } from "@/lib/content/published";
import { labPath } from "@/lib/content/resources";
import { isOffSite as external } from "@/lib/external-sites";
import { MENU_SECTIONS, UNLISTED_PAGES } from "@/lib/nav-content";
import { markStatic, type StaticSlots } from "@/lib/static-markers";

export const SITEMAP_PATH = "/sitemap";

const RESOURCES = { id: "resources", title: "Resources" } as const;
const QUICK_LINKS = { id: "quick-links", title: "Quick Links" } as const;

/** Every section the page can have, in order: the route lays each two-up. */
export function sitemapSectionIds(): string[] {
  const ids = MENU_SECTIONS.flatMap((s) => (s.id === "programmes" ? [s.id, RESOURCES.id] : [s.id]));
  return [...ids, QUICK_LINKS.id].map(sectionId);
}

const sectionId = (id: string) => `section-sitemap-${id}`;

type Row = { label: string; href: string };

/** The Sitemap's sections, built from the sources above. `rail` reads a
 *  landing's sub-page rail as rendered (getPage, passed in to keep this module
 *  free of a cycle). The page's contacts go on the last section that renders:
 *  beside the first they would read as that section's (§106). */
export async function withSitemapSections(
  response: PageResponse,
  rail: (landing: string) => Promise<ReadonlyArray<{ label: string; href: string }>>,
  staticSlots: StaticSlots,
): Promise<PageResponse> {
  const seen = new Set<string>([SITEMAP_PATH]);
  const keep = (rows: Row[], row: Row) => {
    if (seen.has(row.href)) return;
    if (!external(row.href) && !builtHref(row.href)) return;
    seen.add(row.href);
    rows.push(row);
  };

  const landings = new Map(UNLISTED_PAGES.map((page) => [page.label, page.href]));
  const usedLandings = new Set<string>();
  const groups: Array<{ id: string; title: string; rows: Row[] }> = [];

  for (const section of MENU_SECTIONS) {
    const rows: Row[] = [];
    const landing = section.href ?? landings.get(section.title);
    if (landing) {
      keep(rows, { label: section.title, href: landing });
      usedLandings.add(landing);
    }
    for (const link of section.links) keep(rows, { label: link.label, href: link.href });
    if (landing) for (const link of await rail(landing)) keep(rows, link);
    groups.push({ id: section.id, title: section.title, rows });

    if (section.id === "programmes") {
      const labs: Row[] = [];
      for (const lab of await labsInGroupOrder()) keep(labs, { label: lab.title, href: labPath(lab.slug) });
      groups.push({ ...RESOURCES, rows: labs });
    }
  }

  const quick: Row[] = [];
  for (const page of UNLISTED_PAGES) if (!usedLandings.has(page.href)) keep(quick, page);
  const [chrome, t] = await Promise.all([getSiteChrome(await getLocale()), getTranslations("Footer")]);
  const { footer, copy } = chrome;
  for (const link of [...footer.primaryLinks, ...footer.secondaryLinks]) {
    keep(quick, { label: copy[link.labelKey] ?? t(link.labelKey), href: link.href });
  }
  groups.push({ ...QUICK_LINKS, rows: quick });
  const menuNames = routeTitlesOf(chrome);
  for (const row of groups.flatMap((g) => g.rows)) row.label = (await cmsName(row.href, menuNames)) ?? row.label;

  const page = response.page;
  const rendered = groups.filter((g) => g.rows.length > 0);
  // markStatic: the menu's sections, and Quick Links unless a footer row (the CMS's in LIVE) joined it, are nav-content.ts's;
  // markStatic: Resources' rows are the CMS's lab list, under a heading of this file's.
  // Front-end structure, not content (§127): counted with NAV, kept in LIVE.
  markStatic(staticSlots, rendered.filter((g) => g.id !== RESOURCES.id && (g.id !== QUICK_LINKS.id || quick.every((row) => UNLISTED_PAGES.some((p) => p.href === row.href)))).map((g) => `section:${sectionId(g.id)}`), "structure:nav-content.ts");
  markStatic(staticSlots, `title:${sectionId(RESOURCES.id)}`, "structure:getSitemap.ts#RESOURCES");
  const last = rendered[rendered.length - 1]?.id;
  const sections: Section[] = rendered.map((group, i) => ({
    id: sectionId(group.id),
    page: page.id,
    order: i + 1,
    type: "links",
    title: group.title,
    items: group.rows.map(toLink),
    links: [],
    contacts: group.id === last ? ([...page.contacts] as LabelValue[]) : [],
  }));
  // The CMS's own written sections (its "About" line, appendText) open the
  // page above the lists (§212); until then the lists replaced them.
  const written = page.sections.filter((s) => s.id.startsWith("section-cms-"));
  // The contacts now sit in their section, so the template does not look for a
  // text section to host them.
  return { ...response, page: { ...page, sections: [...written, ...sections], contacts: [] } };
}

/** The CMS's name for a CMS-owned page: its menu label, else its document's
 *  title. Undefined for any other row, and in FIXTURE. */
async function cmsName(href: string, menuNames: Readonly<Record<string, string>>): Promise<string | undefined> {
  const slug = cmsPageSlug(href);
  if (!slug) return undefined;
  if (menuNames[href]) return menuNames[href];
  const doc = await pageDocument(slug);
  return ("api" in doc && doc.api?.title?.trim()) || undefined;
}

function toLink(row: Row): Link {
  if (external(row.href)) return { id: `link-sitemap-${row.href}`, label: row.label, targetType: "external", url: row.href };
  const lab = /^\/programmes\/resources\/([^/]+)$/.exec(row.href)?.[1];
  const page = pageIdOf(row.href) ?? (lab ? labPageId(lab) : routePageId(row.href));
  return { id: `link-sitemap-${row.href}`, label: row.label, targetType: "page", page };
}
