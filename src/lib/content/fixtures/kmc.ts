// /kmc — Knowledge Management Centre, sitemap.json §07's primary landing
// (STAGE-0-NOTES §125). No board: the primary template by its own rules.
//
// Fixture-only, as CTL (§103): no CMS document yet, so no PAGE_CONFIG, and
// FIXTURE and LIVE render this file alike. The KMC department will edit these
// links in the CMS later. The words are nid.edu's /academics/kmc (read 5 Dec
// 2026) as written, NID's own grammar included, with the paragraph breaks of its
// markup. Two deliberate changes: "kmc[at]nid[dot]edu" and its two siblings are
// real addresses, and the relative hrefs are absolute.
//
// The order is nid.edu's: its "Read More" block (standfirst, About, Quick Links,
// Design Classic Collection, Services, Contact us), then KMC Database,
// E-Resources and Guidelines. Each heading of nid.edu's is a section title here.
// TODO(review): content — "About" is our title: nid.edu's ¶2–¶3 have no heading.
//
// PDFs are document links to their nid.edu URLs. They break at the domain
// switch, and §125 lists each one "to migrate into CMS media". The http://
// endpoints (the OPAC, idp.nid.edu) are kept as nid.edu has them; §125 lists
// them for NID IT.
import type { LabelValue, Link, PageResponse } from "@/lib/content-model";
import type { CmsFileLink } from "@/lib/content/documents";
import { joinBlocks, richParagraphs, tableBlock } from "@/lib/content/format";
import { PAGE_ID } from "@/lib/content/pages";

// nid.edu's page carries no date; the day it was read. publishedAt null would
// mean draft.
const PUBLISHED = "2026-12-05T00:00:00+05:30";
const ID = PAGE_ID.kmc;

const external = (id: string, label: string, url: string): Link => ({
  id: `link-kmc-${id}`,
  label,
  targetType: "external",
  url,
});
// The file's URL rides beside the media id, as a CMS media link's does
// (documents.ts): the id is the one the CMS will give it.
const pdf = (id: string, label: string, file: string): CmsFileLink => ({
  id: `link-kmc-${id}`,
  label,
  targetType: "document",
  document: `document-kmc-${id}`,
  file,
});
const page = (id: string, label: string, target: string): Link => ({
  id: `link-kmc-${id}`,
  label,
  targetType: "page",
  page: target,
});

/** Links nid.edu still shows whose files 404 there (checked 6 Dec 2026). Held
 *  back, not deleted: a fixture never carries a link known to be dead (the RTI
 *  rule), and these go back into `items` in nid.edu's order once NID supplies
 *  the files for CMS media (STAGE-0-NOTES §125). Print Journals and Membership
 *  Form sat after E-Resources in Quick Links, FAQ last; Design Classic
 *  Collection's "Click here to view" was its section's one link. */
export const KMC_AWAITING_FILES: CmsFileLink[] = [
  pdf("print-journals", "Print Journals", "https://www.nid.edu/public/documents/424F4rEsrx.pdf"),
  pdf("membership-form", "Membership Form", "https://www.nid.edu/public/documents/QzuNI4G0zT.pdf"),
  pdf("faq", "FAQ", "https://www.nid.edu/public/documents/Byzabx9POI.pdf"),
  pdf(
    "design-classics",
    "Click here to view",
    "https://www.nid.edu/public/documents/gmEzuPHaKY.pdf",
  ),
];

/** Paragraphs through the adapter's prose rule, "- " runs as one list, and a
 *  table (already body markup) as its own block. */
const body = (...blocks: Array<string | { table: string }>) =>
  joinBlocks(blocks.map((b) => (typeof b === "string" ? richParagraphs(b).text : b.table)))
    .body;

const text = (
  id: string,
  order: number,
  title: string,
  prose: string,
  links: Link[] = [],
  contacts: LabelValue[] = [],
) => ({
  id: `section-kmc-${id}`,
  page: ID,
  order,
  type: "text" as const,
  title,
  body: prose,
  items: [] as [],
  links,
  contacts,
});

const ABOUT = body(
  "The Knowledge Management Centre (KMC) is considered as a backbone of the institute and is a new age of a multifaceted approach to managing print, digital, audio-visual material, prototypes all in a seamless manner. KMC has all the treasured wealth of knowledge showcasing the best collection of books, periodicals and other non-book resources from all corners of the world. Apart from this, the centre has a large collection of the student diploma projects, craft documentation reports and other research projects. The KMC also showcases the Design Classic Collection.",
  "The collective strength of all resources at the KMC is aimed giving the power to provide services under one roof with online facilities to the faculty members, students, researchers and the corporate bodies and institutes associated with design.",
);

const DESIGN_CLASSICS = body(
  "In 1959 when India has started concentration on the programme of Industrialization the Indian Government had invited the Museum of Modern Art to organize an exhibition of their collection as “Design today in America and Europe” to the Indian public at different places of India. It has been planned that objects in the exhibition will remain in India as a nucleolus of a permanent design collection and the objects were handed over to NID and are in possession of the Institute.",
  "The collection is mostly a display of furniture and other products from internationally celebrated designers like Charles Eames from the US , Le Corbusier from France, Marcel Breuer and Ludwig Mies Van Der Rohe from Germany, Poul Kjaerholm from Denmark, Bruno Mathsson from Sweden, Eero Saarinen from the US and Hans J Wegner from Denmark and others. This Classic Design Collection was founded to encourage the study of design and inspire designers with examples of highest standard. These were designs for the everyday life in Europe and America, and emphasizes on the challenges that designers face, with respect to new material, new technologies, design processes and of course aesthetics. Some of the designs were very artistic and truly classic and captivating.",
);

// nid.edu draws the header row as bold <td>s; here they are column headers.
// "Weekly Membership<br>(Monday to Friday only)" and the photocopy rate's
// lone <br> are a space, the prose rule for a single <br> (format.ts).
const MEMBERSHIP = tableBlock({
  head: [
    [
      { text: "Per Day Membership (Monday to Friday only)", scope: "col" },
      { text: "Weekly Membership (Monday to Friday only)", scope: "col" },
      { text: "Photocopy Charges", scope: "col" },
      { text: "Timings", scope: "col" },
    ],
  ],
  body: [
    [
      { text: "Rs. 250/-" },
      { text: "Rs. 1000/-" },
      {
        text: [
          "A4 size (B&W, Text) Rs. 2/- per page",
          "A4 size (B&W, with Images) Rs. 5/- per page",
        ],
      },
      { text: "9.30 a.m. to 5.30 p.m." },
    ],
  ],
});

const SERVICES = body(
  "KMC is providing the <strong><em>Inter Library Loan</em></strong> (arranging to borrow books from other institutes libraries following their Circulation rules), <strong><em>Document Delivery Service</em></strong> (arranging for getting photocopies of articles or book chapters on payment basis. For availing any of these services, NID community is requested to contact staff members at Circulation desk.",
  "<strong>External Membership</strong>",
  "This Membership is offered only for reference purposes to NID alumni, staff, and faculty members from reputed Design institutes and other reputed academic and research institutes. Only print books and periodicals are accessible to patrons with a valid photo identity/passport and a bona fide certificate for research scholars from abroad. An email at least 2 days in advance from external members is preferred to access the KMC.",
  { table: MEMBERSHIP },
);

// nid.edu's bold "KMC Timings" line is the table's caption: the same words, now
// naming the table. "Hours" and "Circulation Desk Time" each head two columns,
// as there; nid.edu has no second header row, so none is added.
const TIMINGS = tableBlock({
  caption: "KMC Timings",
  head: [
    [
      { text: "Days", scope: "col" },
      { text: "Hours", scope: "col", colspan: 2 },
      { text: "Circulation Desk Time", scope: "col", colspan: 2 },
    ],
  ],
  body: [
    [
      { text: "Monday-Friday", scope: "row" },
      { text: "9:00 AM" },
      { text: "12:00 (Midnight)" },
      { text: "9:15 AM" },
      { text: "11:15 PM" },
    ],
    [
      { text: "Saturday", scope: "row" },
      { text: "9:00 AM" },
      { text: "6.00 PM" },
      { text: "9:15 AM" },
      { text: "5:15 PM" },
    ],
  ],
});

// nid.edu fills the second header row's first and last cells with &nbsp;; here
// the two outer headers span both rows instead. "NIL, To be used within the
// KMC only" spans Staff and Students, as there. Visiting Faculty's one cell
// spans the other seven.
const NIL_IN_KMC = "NIL, To be used within the KMC only";
const ISSUE_RULES = tableBlock({
  head: [
    [
      { text: "Category/Patron Type", scope: "col", rowspan: 2 },
      { text: "Number of issue material", scope: "col", colspan: 3 },
      { text: "Duration of issue", scope: "col", colspan: 3 },
      { text: "Fine Per Day (Rs.)", scope: "col", rowspan: 2 },
    ],
    [
      { text: "Books", scope: "col" },
      { text: "A V Materials", scope: "col" },
      { text: "Periodicals", scope: "col" },
      { text: "Books", scope: "col" },
      { text: "A V Materials", scope: "col" },
      { text: "Periodicals", scope: "col" },
    ],
  ],
  body: [
    [
      { text: "Faculty", scope: "row" },
      { text: "25" },
      { text: "As per Faculty Members’ Requirement" },
      { text: "As per Faculty Members’ Requirement" },
      { text: "1 Month" },
      { text: "Overnight (on request extendable)" },
      { text: "3 Days" },
      { text: "1.00" },
    ],
    [
      { text: "Retired Faculty members", scope: "row" },
      { text: "2" },
      { text: "Nil" },
      { text: "Nil" },
      { text: "1 Month" },
      { text: "Nil" },
      { text: "Nil" },
      { text: "1" },
    ],
    [
      { text: "Visiting Faculty", scope: "row" },
      { text: "Only reference facilities in the KMC, not borrowing", colspan: 7 },
    ],
    [
      { text: "Staff (Permanent)", scope: "row" },
      { text: "05" },
      { text: NIL_IN_KMC, rowspan: 2 },
      { text: "1" },
      { text: "1 Month" },
      { text: "Nil" },
      { text: "Overnight" },
      { text: "2.00" },
    ],
    [
      { text: "Students", scope: "row" },
      { text: "06" },
      { text: "Nil" },
      { text: "14 Days" },
      { text: "Nil" },
      { text: "Nil" },
      { text: "2.00" },
    ],
  ],
});

const GUIDELINES = body(
  { table: TIMINGS },
  "<strong>General Guidelines [Rules and Regulations]</strong>",
  "- Without Valid Membership card/ID entry will be restricted into the KMC.",
  "- Readers should not leave their important materials (like mobile phone, chargers, cameras, laptops, hard disk, own academic work etc.) unattended in the KMC, for any loss of this item KMC staff is not responsible.",
  "- Smoking, use of mobile phone, water bottle and food items are strictly prohibited.",
  "- Readers should not deface, mark, cut, mutilate or damage library material in any way. If anyone is found doing so, he/she will be charged the full replacement cost of the material.",
  "- Library's photocopying services is chargeable.",
  "- Books marked with REF, RARE, RES, Student Diploma Projects, Craft Documentation, and other archival materials are to be referred within the KMC premises only.",
  "- Photocopying from archival material is strictly restricted. From other material photocopy is discouraged as it damages the spine of the book. However, for academic and research purposes, Photocopy/Photography is permitted on duly signed copyright form. Copyright form is available at the circulation desk.",
  "<strong>Guidelines for Issue/Return</strong>",
  "- Membership card/ID is to be produced at the Circulation counter for issue/return of materials. Members are requested to retain the membership card/ID carefully. In case of loss /renewal of membership card/ID, contact Academic Department for issuing a new membership card/ID.",
  "- The library can recall material from the members even before due date, if required by the any KMC members.",
  "- A borrower going on any kind of leave will have to return all borrowed material before leaving the campus/City.",
  "<strong>Loss of KMC Material</strong>",
  "- For the loss of material, the person who so ever has issued the material is responsible.",
  "- In case of loss of books/AV and any other materials, which is available in the market the member will have to replace the same or to pay the current market cost. (Equivalent to Rupees value, in case of foreign currency price).",
  "- In the case of out-of-print book /or any other material is not available in the market, a member will have to pay ten times the original purchased price (Equivalent to INR value, or the value decided by the KMC Panel as the case may be).",
  { table: ISSUE_RULES },
);

export const KMC_PAGE: PageResponse = {
  page: {
    id: ID,
    title: "Knowledge Management Centre",
    slug: "kmc",
    parent: null,
    template: "primary",
    utility: "none",
    keyInfo: [],
    hero: [],
    intro:
      "Our mission is to inspire a culture of knowledge exploration, creativity, and innovation within the NID community and beyond. We aspire to foster a dynamic environment that encourages quality knowledge management and serves the information needs of the Design fraternity at NID across Ahmedabad, Gandhinagar, and Bengaluru campuses",
    sections: [
      text("about", 1, "About", ABOUT),
      {
        id: "section-kmc-quick-links",
        page: ID,
        order: 2,
        type: "links",
        title: "Quick Links",
        items: [
          external(
            "quick-database",
            "KMC Database",
            "http://45.124.188.8:8080/search/query?theme=nid",
          ),
          page("quick-e-resources", "E-Resources", PAGE_ID.kmcEResources),
          pdf(
            "membership-form-retired",
            "Membership Form (Retired employee)",
            "https://www.nid.edu/download/Membership_form_Retired_Faculty_staff.pdf",
          ),
          pdf(
            "recommendation-form",
            "Book Recommendation Form",
            "https://www.nid.edu/download/KMC_Recommendation_form.pdf",
          ),
          pdf(
            "gps-request-form",
            "KMC GPS request form",
            "https://www.nid.edu/Userfiles/KMC_Undertaking_form_GPs.pdf",
          ),
        ],
        links: [],
        contacts: [],
      },
      text("design-classics", 3, "Design Classic Collection", DESIGN_CLASSICS),
      text("services", 4, "Services", SERVICES, [
        external("remote-login", "For Remote login page visit here", "http://idp.nid.edu/"),
      ]),
      // The name and post are the body; the addresses are the page's contacts,
      // which the route places here (contactsIn).
      text("contact", 5, "Contact us", body("Dr. Lalitha Poluru, Head KMC")),
      text(
        "database",
        6,
        "KMC Database",
        body(
          "You can browse KMC resources by various search options as Center wise, Item wise, Title wise, Author wise, Subject/Key word wise etc.",
        ),
        [external("browse", "Click here to browse", "http://45.124.188.8:8080/")],
      ),
      text(
        "e-resources",
        7,
        "E-Resources",
        body(
          "KMC is subscribing to a variety of E-Databases, E-Journals and E-books covering various disciplines of Design and allied subjects. Efforts are also put on to provide various websites that are providing Open Access Journals and free online E-books.",
          "<strong>On the arrow mark below &quot;browse e-resources&quot;</strong>",
        ),
        [page("more", "More", PAGE_ID.kmcEResources)],
      ),
      // nid.edu closes the section with a bold "For any further information
      // regarding this please contact: kmc[at]nid[dot]edu". The sentence is the
      // contact's label, over the address as a link.
      text(
        "guidelines",
        8,
        "Guidelines",
        GUIDELINES,
        [],
        [
          {
            label: "For any further information regarding this please contact",
            value: "kmc@nid.edu",
          },
        ],
      ),
    ],
    contacts: [
      { label: "Email", value: "lalitha_p@nid.edu" },
      // Two numbers in one value: plain text, as Continuing Education's (§80).
      { label: "Phone", value: "+91 79 26629753 / 754" },
      { label: "Main Campus, Ahmedabad", value: "kmc@nid.edu" },
      { label: "Gandhinagar campus", value: "kmcpg@nid.edu" },
      { label: "Bengaluru campus", value: "kmcblr@nid.edu" },
    ],
    seoTitle: "Knowledge Management Centre | National Institute of Design",
    publishedAt: PUBLISHED,
  },
  derived: {
    menuTree: [],
    breadcrumb: [{ id: ID, title: "Knowledge Management Centre", path: "/kmc" }],
    backNav: null,
    // E-Resources is a Quick Link and the E-Resources section's "More", as on
    // nid.edu; a sub-page rail would be a third link nid.edu does not have.
    subPageLinks: [],
    siblingBand: [],
  },
};
