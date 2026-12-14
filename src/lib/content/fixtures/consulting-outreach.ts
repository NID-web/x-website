// /consulting/outreach — Outreach Programmes, a Consulting & Entrepreneurship
// child (STAGE-0-NOTES §124). No board: the secondary template by its own rules.
//
// CMS-owned since §143 (`outreach-programmes`): in LIVE the page is what that
// document sends (page-config.ts), and this file is the skeleton and the
// FIXTURE build's content. The words are the content team's "about
// Outreach.docx" (read 4 Dec 2026) as written, built through the adapter's own
// prose rules (richParagraphs, joinBlocks). Its one paragraph is About, whole:
// the document has no standfirst and no break to take one from, so the page
// has none. Left out: the cover note to the content team that closes the file
// ("Dear Ravi Ji, …").
//
// The document names the consultancy arm "Design Consultancy Services (DCS)"
// four times. The content team ruled on 3 Dec 2026 that it is "Integrated Design
// Services (IDS)", the name /consulting and /consulting/ids use: every DCS here
// reads IDS.
// TODO(review): content — the section titles are ours ("About" from the
// document's heading "About Outreach Programmes"). The lead-in "Design
// Intervention areas are:" is dropped: the section title says it. The five area
// names are in capitals in the document, in title case here.
// TODO(review): content — kept as written: the opening quote of "‘Integrated
// Design Services (IDS)" is never closed, "Institute’s Outreach Activity" has
// no "The", and "programs" (the site writes "programmes").
// TODO(review): content — the document gives no contacts. /consulting lists
// "Integrated Design Services (Outreach)", outreach@nid.edu, from the CMS; not
// added here without the content team.
import type { PageResponse } from "@/lib/content-model";
import { joinBlocks, richParagraphs } from "@/lib/content/format";
import { PAGE_ID } from "@/lib/content/pages";
import { textSection } from "@/lib/content/fixtures/programme-parts";
import { consultingBand } from "@/lib/content/sibling-bands";

// The document's last-modified day in Drive. publishedAt null would mean draft.
const PUBLISHED = "2026-12-04T00:00:00+05:30";
const PATH = "/consulting/outreach";
const TITLE = "Outreach Programmes";

const ABOUT = [
  "The Integrated Design Services (IDS) at the National Institute of Design (NID) serves as the Institute’s professional design consultancy and outreach arm. It connects academic learning with real-world practice by engaging in projects that promote design-led development across sectors. Through IDS, NID collaborates with government bodies, industries, and craft clusters to address local needs through design intervention, innovation, and capacity building. The Outreach initiatives under IDS extend NID’s expertise to artisan communities across the country. These programs focus on strengthening traditional crafts through design training, product diversification, skill enhancement, and market understanding. They aim to create sustainable livelihoods by aligning traditional skills with contemporary needs while retaining the authenticity of local practices. Institute’s Outreach Activity under ‘Integrated Design Services (IDS) has been deeply committed to design intervention at grass root levels and in socially relevant sectors. It works towards building national and international networks for crafts and engages in areas of training, research; need based assessment study, craft documentation, curriculum development, institutional building, capacity building and skill up-gradation in design using contextual approach.",
];

// Each area is a bold line and its points a list: joinBlocks makes a run of two
// or more "- " blocks one <ul>, and the document gives every area two. Nested
// and numbered lists are not in the prose model, so the document's "1)" to "5)"
// stay in the text.
const AREAS = [
  "<strong>1) Research &amp; Documentation</strong>",
  "- Research, record, document intangible knowledge of traditional communities",
  "- Mapping cultural resources",
  "<strong>2) Design Development &amp; Product Diversification</strong>",
  "- Expand product vocabulary",
  "- Make products relevant to contemporary context for better market acceptance",
  "<strong>3) Institution Building</strong>",
  "- Specialised professional education in craft, design, and management",
  "- Train professionals for traditional creative industries",
  "<strong>4) Seminar/Exhibition</strong>",
  "- Exchange of knowledge &amp; ideas",
  "- Crafts showcase and promotion",
  "<strong>5) International Programmes</strong>",
  "- Extending expertise and experience to other countries",
  "- Build cross-cultural collaborations",
];

const body = (html: string[]) => joinBlocks(html.map((p) => richParagraphs(p).text)).body;

export const CONSULTING_OUTREACH: PageResponse = {
  page: {
    id: PAGE_ID.consultingOutreach,
    // The menu's, sitemap.json's and the /consulting rail's name.
    title: TITLE,
    slug: "outreach",
    parent: PAGE_ID.consulting,
    template: "secondary",
    utility: "back",
    keyInfo: [],
    // TODO(review): content — no photograph was supplied: no hero, the closed-up state.
    hero: [],
    sections: [
      textSection(PAGE_ID.consultingOutreach, "section-outreach-about", 1, "About", body(ABOUT)),
      textSection(PAGE_ID.consultingOutreach, "section-outreach-areas", 2, "Design Intervention Areas", body(AREAS)),
    ],
    contacts: [],
    // No description of our own and no standfirst to fall back to.
    seoTitle: "Outreach Programmes | National Institute of Design",
    publishedAt: PUBLISHED,
  },
  derived: {
    menuTree: [],
    breadcrumb: [
      { id: PAGE_ID.consulting, title: "Consulting & Entrepreneurship", path: "/consulting" },
      { id: PAGE_ID.consultingOutreach, title: TITLE, path: PATH },
    ],
    // Names the band too: "More in Consulting & Entrepreneurship" (§92).
    backNav: { label: "Consulting & Entrepreneurship", href: "/consulting" },
    subPageLinks: [],
    siblingBand: consultingBand(PATH),
  },
};
