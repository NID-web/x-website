// /people/visitor — Visitor / President of India, a People child (STAGE-0-NOTES
// §124). No board: the secondary template by its own rules.
//
// CMS-owned since §143 (`president-of-india`): in LIVE the page is what that
// document sends (page-config.ts), its thumbnail the portrait, and this file is
// the skeleton and the FIXTURE build's content. The words are the content team's
// "President of India" document (read 4 Dec 2026) as written, built through the
// adapter's own prose rules (richParagraphs, joinBlocks). Its heading and the
// line under it ("Smt. Droupadi Murmu", "Hon'ble President of India") are the
// key-info pair in column 1, label over name; ¶1 is the standfirst, ¶2–¶4 Life
// and Public Service, ¶5 to the end Association with NID.
// The two convocation quotations are indented, bold italic paragraphs in the
// document. The model has no quotation slot in a body (Director's Message's
// Blockquote is that page's own), so each is an <em> paragraph with the
// document's quotation marks. TODO(designer).
// TODO(review): content — both section titles are ours.
// No portrait here: the IMAGES folder's "Portraits for New Website" holds
// faculty and staff only (4 Dec 2026), and a portrait is never taken from the
// web. No hero, the closed-up state.
import type { PageResponse } from "@/lib/content-model";
import { joinBlocks, richParagraphs } from "@/lib/content/format";
import { PAGE_ID } from "@/lib/content/pages";
import { textSection } from "@/lib/content/fixtures/programme-parts";
import { peopleBand } from "@/lib/content/sibling-bands";

// The document's last-modified day in Drive. publishedAt null would mean draft.
const PUBLISHED = "2026-11-25T00:00:00+05:30";
const PATH = "/people/visitor";
// sitemap.json's title; the menu writes "Visitor/President of India".
const TITLE = "Visitor / President of India";

const LIFE = [
  "Born on 20 June 1958 into a Santhal tribal family in Uparbeda village, in Odisha's Mayurbhanj district, she grew up in modest circumstances and overcame considerable social and economic challenges in pursuit of education. She became the first girl from her village to pass the matriculation examination and earn a college degree. She graduated in Political Science and Economics from Ramadevi Women's College, Bhubaneswar, in 1979. She began her professional career as a Junior Assistant in the Irrigation and Power Department of the Government of Odisha, serving from 1979 to 1983. From 1994 to 1997, she also worked as an honorary teacher at Sri Aurobindo Integral Education and Research Centre, Rairangpur.",
  "Her public life began with her election as a councillor of the Rairangpur Notified Area Council in 1997. She subsequently served two terms as a Member of the Legislative Assembly of Odisha from 2000 to 2009, holding ministerial responsibilities in the Departments of Commerce and Transport, and Fisheries and Animal Resources Development. In 2007, she received the Pandit Nilkanth Das Best Legislator Award from the Odisha Legislative Assembly. She was appointed Governor of Jharkhand in May 2015, becoming the first tribal woman to serve as Governor of a state with a significant tribal population. During her tenure, she introduced reforms in university examination and recruitment processes and took measures to improve the quality of education and promote girls' education, particularly in Kasturba Gandhi Balika Vidyalayas. She served as Governor until 2021.",
  "As President, Smt. Murmu has continued to advocate education, gender justice, inclusive development and the preservation of India's cultural and linguistic diversity. She has supported the recognition and promotion of the Santali language and the Ol Chiki script. At Rashtrapati Bhavan, she has encouraged the presentation of India's traditional arts, crafts, textiles, music and cuisine, providing artisans and craftspeople from across the country with opportunities to showcase their work. Her efforts to make Rashtrapati Bhavan more accessible and open to the public, particularly children and Divyangjan, reflect her emphasis on inclusion and public participation.",
];

const NID = [
  "Her association with the National Institute of Design is particularly meaningful. Addressing the Institute's convocation in Ahmedabad on 27 February 2025, she spoke about design as a means of social and economic development and urged young designers to recognise the responsibility that accompanies their creative practice. Reflecting on the relationship between form, function and the larger purpose of design, she observed:",
  "<em>“In design, as I understand it, there is form and then there is function. Making beautiful things is a creative work and brings joy as well as monetary rewards. But never forget the functional aspect. There are problems that await your solutions. Your creative spark can change the lives of people.”</em>",
  "She went on to invoke Gandhiji and the humble charkha as an example of design rooted in purpose and social transformation:",
  "<em>“Think of the humble ‘charkha’ and then think of Gandhiji who rediscovered it and sought out people to enhance its design. His sole motive was to free millions of people from poverty. His notion of design had a beauty of its own.”</em>",
  "She also encouraged graduating students to spend time in villages and remote areas, engage with the realities of communities and use their learning to address challenges on the ground.",
  "Her own journey through education and public service gives particular resonance to this message. Her emphasis on cultural knowledge, the dignity of communities and the responsibility to improve lives connects closely with NID's understanding of design as a service to society. For the graduating designers, her address was a reminder to carry their learning beyond the studio and into the lives of people, where thoughtful design can make a tangible difference.",
];

const body = (html: string[]) => joinBlocks(html.map((p) => richParagraphs(p).text)).body;

export const PEOPLE_VISITOR: PageResponse = {
  page: {
    id: PAGE_ID.peopleVisitor,
    title: TITLE,
    slug: "visitor",
    parent: PAGE_ID.people,
    template: "secondary",
    utility: "back",
    // Overline over Heading/5 (ContactList): the office, then the name.
    keyInfo: [{ label: "Hon'ble President of India", value: "Smt. Droupadi Murmu" }],
    hero: [],
    intro:
      "Smt. Droupadi Murmu was sworn in as the 15th President of India on 25 July 2022. Her journey to the highest constitutional office in the country has been marked by perseverance, public service and a sustained commitment to education, social inclusion and the upliftment of marginalised communities.",
    sections: [
      textSection(PAGE_ID.peopleVisitor, "section-visitor-life", 1, "Life and Public Service", body(LIFE)),
      textSection(PAGE_ID.peopleVisitor, "section-visitor-nid", 2, "Association with NID", body(NID)),
    ],
    contacts: [],
    // No description of our own: the metadata falls back to the standfirst.
    seoTitle: "Visitor / President of India | National Institute of Design",
    publishedAt: PUBLISHED,
  },
  derived: {
    menuTree: [],
    breadcrumb: [
      { id: PAGE_ID.people, title: "People", path: "/people" },
      { id: PAGE_ID.peopleVisitor, title: TITLE, path: PATH },
    ],
    // Names the band too: "More in People".
    backNav: { label: "People", href: "/people" },
    subPageLinks: [],
    siblingBand: peopleBand(PATH),
  },
};
