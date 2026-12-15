// /industry/placements — Placements, under Industry Connect (sitemap.json §10;
// STAGE-0-NOTES §181). There is no /industry landing, so no parent and no band:
// the back link follows the visitor, else Home.
//
// The skeleton only, with no content of its own: the title is sitemap.json's,
// and the About slot is empty. The CMS document is the page's only source, so a
// FIXTURE build draws the title and the back link and nothing else, and no prose
// written here can stand in for the CMS's (an empty section is not rendered).
// Integrated Masters' precedent (§142), without its snapshot standfirst.
import type { PageResponse } from "@/lib/content-model";
import { PAGE_ID } from "@/lib/content/pages";

const PATH = "/industry/placements";

export const INDUSTRY_PLACEMENTS: PageResponse = {
  page: {
    id: PAGE_ID.industryPlacements,
    title: "Placements",
    slug: "placements",
    parent: null,
    template: "secondary",
    utility: "back",
    keyInfo: [],
    hero: [],
    sections: [
      {
        id: "section-placements-about",
        page: PAGE_ID.industryPlacements,
        order: 1,
        type: "text",
        title: "About",
        items: [],
        links: [],
        contacts: [],
      },
    ],
    contacts: [],
    publishedAt: null,
  },
  derived: {
    menuTree: [],
    breadcrumb: [{ id: PAGE_ID.industryPlacements, title: "Placements", path: PATH }],
    backNav: { label: "Home", href: "/" },
    subPageLinks: [],
    siblingBand: [],
  },
};
