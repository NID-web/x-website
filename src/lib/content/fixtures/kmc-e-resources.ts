// /kmc/e-resources — E-Resources, KMC's one child page (STAGE-0-NOTES §125). No
// board: the secondary template by its own rules.
//
// The FIXTURE build's page. CMS-owned since §193: in LIVE the page is the
// document `yet-to-confirm-kmc-e-resources`, whole and in its order (its title
// "e-Resources", and a Guides section of two CMS PDFs this file holds back),
// and nothing here stands in. The words and links are nid.edu's
// /academics/kmc/e-resources (read 5 Dec 2026) in its order, labels as written,
// a stray "(No. of Titles: 120" included: nid.edu closes that bracket outside
// its link. One link is left out (see E-Journals), and the free resources take
// their names as labels: nid.edu lists them as a two-column table whose link
// text is the bare URL. The table's three groups are three links sections.
// TODO(review): content — "Free E-Books", "Free E-Journals" and "Free Thesis"
// are our titles: nid.edu's "Free E-Resources" heading over its group names.
//
// Every resource opens its own site. The two PDFs are document links to their
// nid.edu URLs, listed in §125 to migrate into CMS media; the http:// ones
// (the publishers' e-book lists on ekmc.nid.edu:8000 among them) are kept as
// nid.edu has them, and §125 lists the nid.edu hosts for NID IT.
import type { Link, PageResponse, Section } from "@/lib/content-model";
import type { CmsFileLink } from "@/lib/content/documents";
import { joinBlocks, richParagraphs } from "@/lib/content/format";
import { PAGE_ID } from "@/lib/content/pages";

const PUBLISHED = "2026-12-05T00:00:00+05:30";
const ID = PAGE_ID.kmcEResources;
const PATH = "/kmc/e-resources";
const TITLE = "E-Resources";

const external = (id: string, label: string, url: string): Link => ({
  id: `link-kmc-er-${id}`,
  label,
  targetType: "external",
  url,
});
const pdf = (id: string, label: string, file: string): CmsFileLink => ({
  id: `link-kmc-er-${id}`,
  label,
  targetType: "document",
  document: `document-kmc-er-${id}`,
  file,
});

/** Links nid.edu still shows whose files 404 there (checked 6 Dec 2026), held
 *  back as on /kmc (KMC_AWAITING_FILES, STAGE-0-NOTES §125). Grammarly sat
 *  after "EBSCO : Art and Architecture Complete" in E - Databases; the EBSCO
 *  steps after "EBSCO E-Books" in E - Books. */
export const KMC_E_RESOURCES_AWAITING_FILES: CmsFileLink[] = [
  pdf(
    "grammarly-writing-support-tool",
    "Grammarly Writing Support Tool",
    "https://www.nid.edu/public/documents/PRWGLxhIyQ.pdf",
  ),
  pdf(
    "steps-for-downloading-a-e-book-offline-f",
    "(Steps for downloading a e-book offline from EBSCO)",
    "http://www.nid.edu/Userfiles/EBSCO_E_BOOKS_Downloading_ebooks_offline.pdf",
  ),
];
const links = (id: string, order: number, title: string, items: Link[]): Section => ({
  id: `section-kmc-er-${id}`,
  page: ID,
  order,
  type: "links",
  title,
  items,
  links: [],
  contacts: [],
});

// nid.edu strikes through the "f" of "for the academics" (<s>f</s>or), a slip
// in its editor: the word is "for".
const COPYRIGHT = joinBlocks(
  [
    "SYSTEMATIC OR SUBSTANTIAL PRINTING, COPYING OR DOWNLOADING IS FORBIDDEN DUE TO THE LICENCE AGREEMENTS! IMPROPER USE OF ANY DATABASES WILL BE RESULTED WITH CANCELLATION OF THE ACCESS.",
    "All users of the KMC must respect the copyright in works that are accessible through computers connected to NID Library. No copyrighted work may be copied, published, disseminated, displayed, performed, or played without permission of the copyright holder except in accordance with fair use or licensed agreement. NID may terminate the network access of the users who are found to have repeatedly infringed the copyright of others.",
    "Electronic resources listed on the KMC site are restricted by license agreement and only available to the members of the NID community for the academics and research purposes. Commercial use and systematic downloading, copying, or distributing of information is expressly prohibited. Users are individually responsible for compliance with these terms.",
  ].map((p) => richParagraphs(p).text),
).body;

export const KMC_E_RESOURCES: PageResponse = {
  page: {
    id: ID,
    title: TITLE,
    slug: "e-resources",
    parent: PAGE_ID.kmc,
    template: "secondary",
    utility: "back",
    keyInfo: [],
    hero: [],
    sections: [
      links("databases", 1, "E - Databases", [
        external("acm-digital-library", "ACM Digital Library", "https://dl.acm.org/"),
        external("dafilms", "DAFilms", "https://dafilms.com/"),
        external(
          "ebsco-art-and-architecture-complete",
          "EBSCO : Art and Architecture Complete",
          "https://search.ebscohost.com/login.aspx?authtype=ip,shib&custid=ns215228&groupid=main&profile=ehost&defaultdb=vth",
        ),
        external("jstor-database", "Jstor database", "https://www.jstor.org/"),
        external(
          "proquest-vogue-archive",
          "Proquest: Vogue Archive",
          "https://www.proquest.com/vogue/index?accountid=38385",
        ),
        external(
          "sage-research-methods",
          "SAGE Research Methods",
          "https://methods.sagepub.com/",
        ),
        external(
          "south-asia-archive",
          "South Asia Archive",
          "http://www.southasiaarchive.com/",
        ),
        external(
          "web-of-science",
          "Web of Science",
          "https://www.webofscience.com/wos/woscc/basic-search",
        ),
        external("wgsn", "WGSN", "https://www.wgsn.com/fashion"),
      ]),
      links("books", 2, "E - Books (Access Available)", [
        external(
          "bloomsbury-no-of-titles-29",
          "Bloomsbury - (No. of Titles: 29)",
          "http://ekmc.nid.edu:8000/Document/html-eresources/bloomsbury.html",
        ),
        external(
          "cambridge-university-press-no-of-titles",
          "Cambridge University Press - (No. of Titles: 77)",
          "http://ekmc.nid.edu:8000/Document/html-eresources/cambridge.html",
        ),
        external(
          "cengage-no-of-titles-23",
          "Cengage - (No. of Titles: 23)",
          "http://ekmc.nid.edu:8000/Document/html-eresources/cengage.html",
        ),
        external(
          "crc-press-no-of-titles-120",
          "CRC press - (No. of Titles: 120",
          "http://ekmc.nid.edu:8000/Document/html-eresources/crc.html",
        ),
        external(
          "ebsco-e-books-no-of-titles-166-from-vari",
          "EBSCO E-Books - (No. of Titles: 166 - from various publishers like AVA,MIT,WILEY etc)",
          "http://ekmc.nid.edu:8000/Document/html-eresources/ebsco.html",
        ),
        external(
          "intellect-no-of-titles-07",
          "Intellect - (No. of Titles: 07)",
          "http://ekmc.nid.edu:8000/Document/html-eresources/intellect.html",
        ),
        external(
          "oxford-handbooks-no-of-titles-125",
          "Oxford Handbooks - (No. of Titles: 125)",
          "http://ekmc.nid.edu:8000/Document/html-eresources/oxford.html",
        ),
        external(
          "proquest-ebrary-e-books-no-of-titles-386",
          "Proquest (ebrary E-Books) - (No. of Titles: 386)",
          "http://ekmc.nid.edu:8000/Document/html-eresources/proquest.html",
        ),
        external(
          "south-asia-archive-e-books-south-asia-re",
          "South Asia Archive E-Books (South Asia Research Foundation (SARF))",
          "http://www.southasiaarchive.com/Browse?dt=b&sf=p&sd=a",
        ),
        external(
          "taylor-and-francis-routledge-no-of-title",
          "Taylor and Francis ( Routledge) - (No. of Titles: 08)",
          "http://ekmc.nid.edu:8000/Document/html-eresources/taylor-francis.html",
        ),
        external(
          "wiley-art-photography-collection-no-of-t",
          "Wiley (Art & Photography Collection) - (No. of Titles: 20)",
          "http://ekmc.nid.edu:8000/Document/html-eresources/wiley.html",
        ),
        external(
          "wood-head-publishing-textile-engineering",
          "Wood Head Publishing (Textile Engineering Collection) Access through Elsevier - (No. of Titles: 65)",
          "http://ekmc.nid.edu:8000/Document/html-eresources/woodhead.html",
        ),
      ]),
      links("journals", 3, "E-Journals (Individual Subscribed Title)", [
        external(
          "applied-ergonomics",
          "Applied Ergonomics",
          "https://www.sciencedirect.com/journal/applied-ergonomics",
        ),
        external(
          "art-design-communication-in-higher-educa",
          "Art, Design,& Communication in Higher Education",
          "http://www.ingentaconnect.com/content/intellect/adche",
        ),
        external("azure-magazine", "Azure Magazine", "https://www.azuremagazine.com/"),
        external(
          "car-design-news-for-access-please-regist",
          "Car Design News (For Access please register with your nid.edu email)",
          "http://www.cardesignnews.com/",
        ),
        external(
          "clothing-and-textile-research-journal",
          "Clothing and Textile Research Journal",
          "https://journals.sagepub.com/home/ctr",
        ),
        external(
          "codesign-international-journal-of-cocrea",
          "CoDesign: International Journal of CoCreation in Design and the arts",
          "http://www.tandfonline.com/toc/ncdn20/current",
        ),
        external(
          "cognition-international-journal-of-cogni",
          "Cognition: International Journal of Cognitive Science",
          "https://www.sciencedirect.com/journal/cognition",
        ),
        external(
          "color-research-and-application",
          "Color Research and Application",
          "http://onlinelibrary.wiley.com/journal/10.1002/(ISSN)1520-6378/issues",
        ),
        external(
          "craft-research",
          "Craft Research",
          "http://www.ingentaconnect.com/content/intellect/crre",
        ),
        external(
          "creativity-research-journal",
          "Creativity Research Journal",
          "http://www.tandfonline.com/toc/hcrj20/current",
        ),
        external("daedalus", "Daedalus", "http://www.mitpressjournals.org/loi/daed"),
        external(
          "design-and-culture",
          "Design and Culture",
          "http://www.tandfonline.com/toc/rfdc20/current",
        ),
        external(
          "design-studies",
          "Design Studies",
          "https://www.sciencedirect.com/journal/design-studies",
        ),
        external(
          "design-for-health",
          "Design for Health",
          "https://www.tandfonline.com/action/doSearch?target=titleSearch&SeriesKey=rfdh20",
        ),
        external(
          "digital-creativity",
          "Digital Creativity",
          "http://www.tandfonline.com/toc/ndcr20/current",
        ),
        external(
          "ergonomics",
          "Ergonomics",
          "http://www.tandfonline.com/openurl?genre=journal&eissn=1366-5847",
        ),
        external(
          "ergonomics-in-design",
          "Ergonomics in Design",
          "https://journals.sagepub.com/loi/ERG",
        ),
        external(
          "global-inch-international-journal-of-int",
          "Global InCH International Journal of Intangible Cultural Heritage (Username and Password contact kmc@nid.edu)",
          "https://globalinch.org/subscription-global-inch/",
        ),
        external(
          "habitat-international-a-journal-for-the",
          "Habitat International: A Journal for the Study of Human Settlement",
          "https://www.sciencedirect.com/journal/habitat-international",
        ),
        external(
          "harvard-business-review-username-and-pas",
          "Harvard Business Review (Username and Password contact kmc@nid.edu)",
          "https://hbr.org/magazine",
        ),
        external(
          "human-computer-interaction",
          "Human Computer Interaction",
          "http://www.tandfonline.com/toc/hhci20/current",
        ),
        external(
          "human-factors",
          "Human Factors",
          "http://hfs.sagepub.com/content/by/year",
        ),
        external(
          "india-inch-address-directory-username-an",
          "India InCH Address Directory (Username and Password contact kmc@nid.edu)",
          "https://indiainch.org/",
        ),
        external(
          "information-design-journal",
          "Information Design Journal",
          "https://www.jbe-platform.com/content/journals/1569979x",
        ),
        external(
          "information-visualization",
          "Information Visualization",
          "https://journals.sagepub.com/home/ivi",
        ),
        external(
          "international-journal-of-art-and-design",
          "International Journal of Art and Design Education",
          "http://onlinelibrary.wiley.com/journal/10.1111/(ISSN)1476-8070",
        ),
        external(
          "international-journal-of-design-creativi",
          "International Journal of Design Creativity and Innovation",
          "https://www.tandfonline.com/toc/tdci20/current",
        ),
        external(
          "international-journal-of-play",
          "International Journal of Play",
          "https://www.tandfonline.com/toc/rijp20/current",
        ),
        external(
          "journal-of-aesthetics-and-phenomenology",
          "Journal of Aesthetics and Phenomenology",
          "https://www.tandfonline.com/toc/rfap20/current",
        ),
        external(
          "journal-of-contemporary-ethnography",
          "Journal of Contemporary Ethnography",
          "https://journals.sagepub.com/home/JCE",
        ),
        external(
          "journal-of-design-history",
          "Journal Of Design History",
          "https://academic.oup.com/jdh",
        ),
        external(
          "journal-of-illustration",
          "Journal of Illustration",
          "http://www.ingentaconnect.com/content/intellect/jill",
        ),
        external(
          "journal-of-intelligent-transportation-sy",
          "Journal of Intelligent Transportation System",
          "https://www.tandfonline.com/toc/gits20/current",
        ),
        external(
          "journal-of-modern-crafts",
          "Journal of Modern Crafts",
          "https://www.tandfonline.com/loi/rfmc20",
        ),
        external(
          "journal-of-screenwriting",
          "Journal of Screenwriting",
          "http://www.ingentaconnect.com/content/intellect/josc",
        ),
        external(
          "journal-of-transport-health",
          "Journal of Transport & Health",
          "https://www.sciencedirect.com/journal/journal-of-transport-and-health",
        ),
        external(
          "journal-of-visual-art-practice",
          "Journal of Visual Art Practice",
          "https://www.tandfonline.com/toc/rjvp20/current",
        ),
        external("leonardo", "Leonardo", "http://www.mitpressjournals.org/loi/leon"),
        external(
          "mit-technology-review-username-and-passw",
          "MIT Technology Review (Username and Password contact kmcpg@nid.edu)",
          "https://www.technologyreview.com/magazines/the-build-issue/",
        ),
        // nid.edu lists "Elizabeth Bramson-Boudreau" here, linked to a Google
        // search: an accidental paste, left out (§125).
        external(
          "museum-international",
          "Museum International",
          "https://www.tandfonline.com/loi/rmil20",
        ),
        external(
          "philosophy-of-photography",
          "Philosophy of Photography",
          "https://intellectdiscover.com/content/journals/pop/browse",
        ),
        external(
          "studies-in-comics",
          "Studies in Comics",
          "http://www.ingentaconnect.com/content/intellect/stic",
        ),
        external(
          "studies-in-people-s-history",
          "Studies in People’s History",
          "https://journals.sagepub.com/loi/sip",
        ),
        external(
          "studio-potter-username-and-password-cont",
          "Studio Potter (Username and Password contact kmc@nid.edu)",
          "https://studiopotter.org/",
        ),
        external(
          "technoetic-arts",
          "Technoetic Arts",
          "http://www.ingentaconnect.com/content/intellect/ta",
        ),
        external(
          "the-design-journal",
          "The Design Journal",
          "http://www.tandfonline.com/loi/rfdj20#.V1ev9-Qa6h4",
        ),
        external(
          "textile-research-journal",
          "Textile Research Journal",
          "https://journals.sagepub.com/home/trj",
        ),
        external(
          "the-journal-of-creative-behavior",
          "The Journal of Creative Behavior",
          "https://onlinelibrary.wiley.com/journal/21626057",
        ),
        external(
          "the-journal-of-modern-crafts",
          "The Journal of Modern Crafts",
          "https://www.tandfonline.com/journals/rfmc20",
        ),
        external("third-text", "Third Text", "https://www.tandfonline.com/journals/ctte20"),
        external(
          "visual-communication-journal",
          "Visual Communication Journal",
          "https://journals.sagepub.com/loi/vcja",
        ),
        external(
          "visual-studies",
          "Visual Studies",
          "https://www.tandfonline.com/toc/rvst20/current",
        ),
        external("wired", "Wired", "https://www.wired.com/"),
        external(
          "the-monist-oxford-academic",
          "The Monist - Oxford Academic",
          "https://academic.oup.com/monist",
        ),
        external(
          "design-issue",
          "Design Issue",
          "https://direct.mit.edu/desi/issue/browse-by-year",
        ),
        external(
          "colour-hive-for-access-contact-kmcblr-ni",
          "Colour Hive (For Access contact kmcblr@nid.edu)",
          "https://www.colourhive.com/",
        ),
      ]),
      links("free-books", 4, "Free E-Books", [
        external(
          "directory-of-open-access-books-doab",
          "Directory of Open Access Books (DOAB)",
          "http://www.doabooks.org/",
        ),
        external(
          "internet-archive-e-books-and-texts",
          "Internet Archive E-Books and Texts",
          "https://archive.org/details/texts",
        ),
        external("guggenheim-vice", "Guggenheim - VICE", "http://flip.it/zdc9uF"),
        external("oapen-library", "Oapen Library", "http://www.oapen.org/home"),
        external("planet-ebook", "Planet ebook", "http://www.planetebook.com/"),
      ]),
      links("free-journals", 5, "Free E-Journals", [
        external(
          "directory-of-open-access-journals-doaj",
          "Directory of Open Access Journals (DOAJ)",
          "https://doaj.org/",
        ),
        external(
          "international-journal-of-designs-for-lea",
          "International Journal of Designs for Learning",
          "http://scholarworks.iu.edu/journals/index.php/ijdl/index",
        ),
        external(
          "mobile-information-systems",
          "Mobile Information Systems",
          "https://www.hindawi.com/journals/misy/",
        ),
        external(
          "national-digital-library-of-india",
          "National Digital Library of India",
          "https://ndl.iitkgp.ac.in/",
        ),
        external(
          "the-international-design-journal",
          "The International Design Journal",
          "http://www.journal.faa-design.com/",
        ),
      ]),
      links("free-thesis", 6, "Free Thesis", [
        external(
          "uclic-ucl-interaction-centre",
          "UCLIC - UCL Interaction Centre",
          "https://www.ucl.ac.uk/uclic/studying/taught-courses/distinction-projects/2011_theses/Stawarz_2011",
        ),
      ]),
      {
        id: "section-kmc-er-copyright",
        page: ID,
        order: 7,
        type: "text",
        title: "Copyright and Licensing Restrictions",
        body: COPYRIGHT,
        items: [],
        links: [],
        contacts: [],
      },
    ],
    contacts: [],
    seoTitle: "E-Resources | Knowledge Management Centre | National Institute of Design",
    seoDescription:
      "E-databases, e-books and e-journals subscribed by NID's Knowledge Management Centre, and free e-resources.",
    publishedAt: PUBLISHED,
  },
  derived: {
    menuTree: [],
    breadcrumb: [
      { id: PAGE_ID.kmc, title: "Knowledge Management Centre", path: "/kmc" },
      { id: ID, title: TITLE, path: PATH },
    ],
    backNav: { label: "Knowledge Management Centre", href: "/kmc" },
    subPageLinks: [],
    // KMC has no other child page: no band (the model's rule for an empty one).
    siblingBand: [],
  },
};
