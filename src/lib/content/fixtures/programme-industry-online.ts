// /programmes/industry-online — Industry and Online Programmes (I&OP), a Programmes
// child (STAGE-0-NOTES §123). No board: the secondary template by its own rules.
//
// CMS-owned since §158 (`industry-and-online-programmes`): in LIVE the page is
// what that document sends (page-config.ts), and this file is the skeleton and
// the FIXTURE build's content. The words are the content team's "Industry and
// Online Programmes (I&OP)" document (read 4 Dec 2026) as written, built
// through the adapter's own prose rules (richParagraphs, joinBlocks). ¶1 is the
// standfirst, ¶2 About, the objectives a list, ¶5–¶6 How I&OP Works.
// TODO(review): content — the section titles are ours; the document's only heading
// is "Contact". Its lead-in "The key objectives include:" is dropped: the section
// title says it.
// TODO(review): content — /consulting/continuing-education describes the same
// office with the same contacts; whether it stays is open with the content team.
import type { PageResponse } from "@/lib/content-model";
import { joinBlocks, richParagraphs } from "@/lib/content/format";
import { PAGE_ID } from "@/lib/content/pages";
import { mediaAsset } from "@/lib/media";
import { PUBLISHED, programmeDerived, textSection } from "@/lib/content/fixtures/programme-parts";

const TITLE = "Industry & Online Programmes";

const ABOUT = [
  "Industry and Online Programmes (I&amp;OP) seeks to promote the value and relevance of design education while fostering a culture of continuous and lifelong learning. Its approach is flexible and multifaceted, allowing programmes to respond to the needs of different learner groups, including professionals, industry, institutions and grassroots communities. Through skill development and knowledge sharing, I&amp;OP aims to strengthen individual capabilities, support livelihoods and contribute to wider social and economic development.",
];

// "- " leads each item: joinBlocks makes a run of two or more one <ul>, as it
// does a CMS list.
const OBJECTIVES = [
  "- Developing programmes that offer alternatives to existing formal general and vocational education.",
  "- Offering short-term, skill-based programmes that enable participants to acquire or enhance vocational capabilities and pursue income-generating opportunities.",
  "- Equipping learners and communities with the knowledge, attitudes, values and skills needed to improve their quality of life.",
  "- Providing opportunities for individuals to explore and develop interests across social, cultural, spiritual, health, physical and artistic fields.",
];

const HOW = [
  "I&amp;OP pursues these objectives through conferences, workshops, symposia, formal lectures, courses and webinars. Each programme is designed in response to the requirements and interests of its intended participants, creating opportunities for learning, professional development and engagement with design. The department also provides policy-related inputs on these areas to the Institute's Senate, Standing Committee and Governing Council.",
  "The Institute's short-format educational initiatives, including industry workshops, online courses, executive workshops and summer workshops, are organised under the I&amp;OP umbrella. The department also facilitates the selection and award of projects through NID's consultancy scheme, in accordance with the established norms of the Institute.",
];

const body = (html: string[]) => joinBlocks(html.map((p) => richParagraphs(p).text)).body;

const CONTACT = "Industry and Online Programmes (I&OP)";

export const PROGRAMME_INDUSTRY_ONLINE: PageResponse = {
  page: {
    id: PAGE_ID.programmesIndustryOnline,
    // The menu's, sitemap.json's and the /programmes card's name; the document's
    // "Industry and Online Programmes (I&OP)" opens About.
    title: TITLE,
    slug: "industry-online",
    parent: PAGE_ID.programmes,
    template: "secondary",
    utility: "back",
    keyInfo: [],
    // The /programmes card's photograph and alt (programmes.ts).
    hero: [
      mediaAsset(
        "/programmes/industry-online-studio.jpg",
        "A teacher talking with two smiling students at their work tables in a studio.",
        1520,
        700,
      ),
    ],
    intro:
      "The National Institute of Design (NID) offers a range of continuing education and professional development opportunities through workshops, short-term programmes, online courses and executive learning initiatives. Designed for diverse audiences, these programmes extend design education beyond the formal academic environment, enabling professionals, organisations and communities to engage with design, develop new skills and respond to changing needs.",
    sections: [
      textSection(PAGE_ID.programmesIndustryOnline, "section-iop-about", 1, "About", body(ABOUT)),
      textSection(PAGE_ID.programmesIndustryOnline, "section-iop-objectives", 2, "Key Objectives", body(OBJECTIVES)),
      textSection(PAGE_ID.programmesIndustryOnline, "section-iop-how", 3, "How I&OP Works", body(HOW)),
    ],
    // The document's Contact block. Its addresses are written
    // "cep[at]nid[dot]edu / ipp[at]nid[dot]edu": the same two addresses, one per
    // row and plain, as CTL's obfuscated one renders (§103). The phone is as
    // written: two numbers, so plain text, as on Continuing Education (§80).
    contacts: [
      { label: CONTACT, value: "cep@nid.edu" },
      { label: CONTACT, value: "ipp@nid.edu" },
      { label: CONTACT, value: "+91 79 26629767 / 746" },
    ],
    seoTitle: "Industry & Online Programmes | National Institute of Design",
    seoDescription:
      "Workshops, short-term programmes, online courses and executive learning that extend design education beyond the formal academic environment.",
    publishedAt: PUBLISHED,
  },
  derived: programmeDerived(PAGE_ID.programmesIndustryOnline, TITLE),
};
