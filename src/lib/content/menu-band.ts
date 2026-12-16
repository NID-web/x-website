// A "More in …" band read from the CMS for a page whose own document cannot
// give one (STAGE-0-NOTES §187): a page the menu does not list (CTL and
// Resources, until the CMS adds them; the archive, which has no document), or
// one whose parent is not in the menu with it (Student Awards).
// The band is a header-menu section's rows, whole, in menu order, under the
// menu's labels: the chrome every page already loads, so no request of its
// own, its routes already derived and its unpublished pages already dropped
// (getSiteChrome.ts). A page that is in the menu reads its band from its own
// document instead (`siblingBandFrom: "menu"`, page-adapter.ts).
import { getLocale } from "next-intl/server";
import type { DerivedPageContext } from "@/lib/content-model";
import { getSiteChrome } from "@/lib/content/getSiteChrome";
import { pageIdOf } from "@/lib/content/pages";

export interface MenuBand {
  /** The menu section's label, the band's "More in {parent}". */
  parent: string;
  items: DerivedPageContext["siblingBand"];
  /** For the page's `[cms]` line. */
  note: string;
}

/** The rows of the header-menu section `slug` (a CMS slug, the section's
 *  `id`), minus `exclude`. Null without a CMS menu (FIXTURE): the page keeps
 *  its fixture band. A section the menu lacks is an empty band, logged: the
 *  menu is the whole list (§139). */
export async function menuBand(slug: string, exclude?: string): Promise<MenuBand | null> {
  const chrome = await getSiteChrome(await getLocale());
  if (chrome.staticSlots.menu) return null;
  const section = chrome.menu.find((s) => s.id === slug);
  if (!section) return { parent: "", items: [], note: `siblingBand: menu has no ${slug}, band empty` };
  const items = section.links
    .filter((link) => !link.external && link.href !== exclude)
    .map((link) => ({ id: pageIdOf(link.href) ?? link.href, title: link.label, href: link.href }));
  return { parent: section.title, items, note: `siblingBand←menu:${slug}(${items.length})` };
}
