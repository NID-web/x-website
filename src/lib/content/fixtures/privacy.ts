// /privacy — Privacy Policy, a footer page (sitemap.json §12; STAGE-0-NOTES
// §182). Careers' shape (§101): no parent, no band, the back link to Home.
//
// The skeleton only, with no content of its own: the title is sitemap.json's,
// and the About slot is empty. The CMS document is the page's only source, so a
// FIXTURE build draws the title and the back link and nothing else, and no prose
// written here can stand in for the CMS's (an empty section is not rendered).
// Integrated Masters' precedent (§142), without its snapshot standfirst.
import type { PageResponse } from "@/lib/content-model";
import { PAGE_ID } from "@/lib/content/pages";

const PATH = "/privacy";

export const PRIVACY: PageResponse = {
  page: {
    id: PAGE_ID.privacy,
    title: "Privacy Policy",
    slug: "privacy",
    parent: null,
    template: "secondary",
    utility: "back",
    keyInfo: [],
    hero: [],
    sections: [
      {
        id: "section-privacy-about",
        page: PAGE_ID.privacy,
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
    breadcrumb: [{ id: PAGE_ID.privacy, title: "Privacy Policy", path: PATH }],
    backNav: { label: "Home", href: "/" },
    subPageLinks: [],
    siblingBand: [],
  },
};
