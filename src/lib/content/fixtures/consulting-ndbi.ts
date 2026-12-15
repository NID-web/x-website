// /consulting/ndbi — National Design Business Incubator, a Consulting &
// Entrepreneurship child (STAGE-0-NOTES §124). No board: the secondary template
// by its own rules.
//
// CMS-owned since §184 (the `static` document
// `yet-to-confirm-national-design-business-incubator`, PAGE_CONFIG): this file
// is the skeleton and the FIXTURE build's content, and LIVE shows only what the
// document sends (§127). The words are the content team's "National Design
// Business Incubator (NDBI)" document (read 4 Dec 2026) as written, built
// through the adapter's own prose rules (richParagraphs, joinBlocks). ¶1 is the
// standfirst, ¶2–¶3 About, as the CMS's three blocks are. The NDBI folder under
// LAB/CENTRE in Drive was empty on the same day.
// TODO(review): content — neither document gives contacts or a link. The CMS's
// /consulting document has an unused NDBI section (§80) with one paragraph the
// document does not (a Section 8 company under the Companies Act, 2013) and a
// link to ndbiindia.org; neither is added here without the content team.
import type { PageResponse } from "@/lib/content-model";
import { joinBlocks, richParagraphs } from "@/lib/content/format";
import { PAGE_ID } from "@/lib/content/pages";
import { textSection } from "@/lib/content/fixtures/programme-parts";
import { consultingBand } from "@/lib/content/sibling-bands";

// The document's last-modified day in Drive. publishedAt null would mean draft.
const PUBLISHED = "2026-11-26T00:00:00+05:30";
const PATH = "/consulting/ndbi";
const TITLE = "National Design Business Incubator";

const ABOUT = [
  "NDBI works with young designers, entrepreneurs, startups and innovators to help them translate ideas into sustainable businesses. Its design-led incubation support includes mentorship, networking, intellectual property guidance, access to design facilities and laboratories, and assistance with business development. While it encourages the commercial exploration of student projects and designs registered through NID’s Intellectual Property Rights Cell, its incubation programme is also open to eligible startups from across India.",
  "Supported by the Department of Science and Technology, Government of India, and the Department for Promotion of Industry and Internal Trade (DPIIT), Ministry of Commerce and Industry, Government of India, NDBI also serves as a nodal institute for the implementation of the Government of Gujarat’s Startup and Innovation Policy. Through its work, NDBI seeks to strengthen the connection between design, innovation and entrepreneurship, enabling ideas to progress towards viable products, services and enterprises.",
];

export const CONSULTING_NDBI: PageResponse = {
  page: {
    id: PAGE_ID.consultingNdbi,
    // The menu's, sitemap.json's and the /consulting rail's name; the document's
    // heading adds "(NDBI)", which opens the standfirst.
    title: TITLE,
    slug: "ndbi",
    parent: PAGE_ID.consulting,
    template: "secondary",
    utility: "back",
    keyInfo: [],
    // No photograph in the content team's document: FIXTURE closes up; LIVE
    // shows the CMS's hero.
    hero: [],
    intro:
      "The National Design Business Incubator (NDBI) is an independent, not-for-profit organisation located within the premises of the National Institute of Design (NID). Hosted at NID, it draws on the Institute’s design expertise, knowledge base and facilities to nurture entrepreneurship and support the development of innovative ideas into commercially viable products, services and ventures.",
    sections: [
      textSection(
        PAGE_ID.consultingNdbi,
        "section-ndbi-about",
        1,
        "About",
        joinBlocks(ABOUT.map((html) => richParagraphs(html).text)).body,
      ),
    ],
    contacts: [],
    // No description of our own: the metadata falls back to the standfirst.
    seoTitle: "National Design Business Incubator | National Institute of Design",
    publishedAt: PUBLISHED,
  },
  derived: {
    menuTree: [],
    breadcrumb: [
      { id: PAGE_ID.consulting, title: "Consulting & Entrepreneurship", path: "/consulting" },
      { id: PAGE_ID.consultingNdbi, title: TITLE, path: PATH },
    ],
    // Names the band too: "More in Consulting & Entrepreneurship" (§92).
    backNav: { label: "Consulting & Entrepreneurship", href: "/consulting" },
    subPageLinks: [],
    siblingBand: consultingBand(PATH),
  },
};
