// Which pages the CMS owns, and how each document maps onto its board: one
// PageMergeConfig per route (page-adapter.ts). A route listed here is
// CMS-owned — in a LIVE build it shows only what its document sends, and a
// document that is not published means the route is not generated
// (published.ts, STAGE-0-NOTES §127). A route with a fixture and no entry here
// has no CMS source yet. Moved out of getPage.ts so published.ts can read the
// list without importing the loaders.
import type { PageMergeConfig } from "@/lib/content/page-adapter";
import { RESEARCH_CENTRE_SLICES } from "@/lib/content/fixtures/research-centres";
import { researchPath, type ResearchCentre } from "@/lib/content/research-centres";
import { PAGE_ID, cmsSlugOf } from "@/lib/content/pages";

// Keys are content-type keys from GET /public/content-types.
export const PAGE_CONFIG: Record<string, PageMergeConfig> = {
  "/about": {
    slug: "about-nid",
    subPagesKey: "static",
    sections: {
      "section-about-news": { structuredKey: "news", slugUnderParent: true },
      "section-about-campuses": { structuredKey: "campus" },
      // section-about-student-awards: the backend serves these records through
      // the student-awards document, not about-nid; getAwards.ts reads them
      // for both pages (withAwardRecords below).
    },
  },
  "/about/campuses": {
    slug: "campuses",
    intro: "heroText",
    // Section 51 (key `campus`) lists the three children; the navigation tree
    // lists the same three today. Same mechanism as About's sub-page rail.
    subPagesKey: "campus",
    sections: {
      // The CMS split its one five-block "About" into these three on 7 Dec 2026,
      // retiring the `blocks` shim (§127).
      "section-campuses-about": { textTitle: "About" },
      "section-campuses-three": { textTitle: "The Three Campuses" },
      "section-campuses-visiting": { textTitle: "Visiting NID" },
    },
  },
  // The three campus pages read a "Campus Detail" document: one SPECIFIC
  // "About the Campus" section (titled "About" until 7 Dec 2026) plus a typed
  // `detail` record, which the adapter turns into key-info values and ordinary
  // sections (STAGE-0-NOTES §57). A detail list with no board slot is logged,
  // never given a section of its own.
  // TODO(review): "Programmes" key-info rows stay static on all three, waiting
  // for a CMS source (§127) — the API has no programmes summary, and composing
  // one from counted disciplines would invent a figure.
  "/about/campuses/ahmedabad": {
    slug: "ahmedabad-campus",
    intro: "heroText",
    sections: { "section-ahmedabad-about": { textTitle: "About the Campus" } },
    detail: {
      keyInfo: { Established: "establishedYear" },
      lists: {
        // The CMS's list, as sent (§127). It was held on the board's five until
        // 7 Dec 2026; the CMS's four (Printing & Reprographics, Design Clinic,
        // Integrated Design Services, Continuing Education) lack three that
        // have designed routes (Outreach, Industry & Online, Railway).
        // TODO(review): content — add them in the CMS if the campus offers them.
        serviceCentres: "section-ahmedabad-services",
        labAndFacilities: "section-ahmedabad-workshops",
        // TODO(review): the board draws three PROGRAMME cards; the CMS sends
        // seventeen discipline records. LIVE lists the disciplines; a FIXTURE
        // build shows the fixture's three programmes.
        // Delete this one line to keep the programme cards.
        disciplines: "section-ahmedabad-disciplines",
      },
    },
  },
  "/about/campuses/gandhinagar": {
    slug: "gandhinagar-campus",
    intro: "heroText",
    sections: { "section-gandhinagar-about": { textTitle: "About the Campus" } },
    detail: {
      keyInfo: { Address: "address" },
      lists: {
        labAndFacilities: "section-gandhinagar-workshops",
        disciplines: "section-gandhinagar-disciplines",
      },
    },
  },
  "/about/campuses/bengaluru": {
    slug: "bengaluru-campus",
    intro: "heroText",
    // The board draws the campus contacts in the key-info rail (4119:230974).
    contactsTo: "keyInfo",
    sections: { "section-bengaluru-about": { textTitle: "About the Campus" } },
    detail: {
      keyInfo: { Inaugurated: "establishedYear" },
      lists: { disciplines: "section-bengaluru-disciplines" },
    },
  },
  "/about/charter": {
    slug: "charter",
    // The first SPECIFIC section is the Mandate BODY, not a standfirst —
    // History's shape.
    intro: "heroText",
    sections: {
      // The CMS's "Mandate", whole (§127; held off the CMS until 7 Dec 2026). It
      // is one block that also condenses all ten mandates and drops the
      // "Institution of National Importance / NID Act 2014" sentence.
      // TODO(review): content — split "Mandate" into "Mandate" (the statement,
      // Act sentence back) + "The Ten Mandates".
      "section-charter-mandate": { textTitle: "Mandate" },
      // Not in the document yet; shows the day the CMS sends a section so titled.
      "section-charter-ten-mandates": { textTitle: "The Ten Mandates" },
    },
  },
  "/about/directors-message": {
    slug: "directors-message",
    // Block 1 is the essay's opening paragraph, a body in columns 2–3, not a
    // standfirst — the default would consume the whole "Message" section as one.
    intro: "static",
    // The essay is one SPECIFIC section of eight TEXT blocks; the board splits it
    // at block boundaries (opening = 1, first body = 2–4, second = 5–8). `of`
    // is the guard: any other block count and all three are left out, loudly
    // (§127). The "Director" section is a CONTENT_REFERENCE to the person
    // record, which feeds the Person card's name, role and portrait.
    sections: {
      "section-dm-director": { referencesTitle: "Director" },
      "section-dm-opening": { textTitle: "Message", blocks: [1, 1], of: 8 },
      "section-dm-body-1": { textTitle: "Message", blocks: [2, 4], of: 8 },
      "section-dm-body-2": { textTitle: "Message", blocks: [5, 8], of: 8 },
    },
  },
  "/about/history": {
    slug: "history",
    // The document's first SPECIFIC section is the Origins BODY, not a
    // standfirst, so the intro is its heroText — which words the page
    // differently from the board (NID-CONTEXT §8.1; see the gap report).
    intro: "heroText",
    // The block beside the hero is the model's keyInfo (the 390 board names
    // it "Key Info"), not a first section's contacts.
    contactsTo: "keyInfo",
    sections: {
      "section-history-origins": { textTitle: "Origins" },
      "section-history-india-report": { textTitle: "The India Report" },
      "section-history-sarabhais": { textTitle: "The Sarabhais" },
      "section-history-convocation": { textTitle: "Convocation Through the Years" },
      "section-history-past-directors": { textTitle: "Past Directors" },
      // TODO(review): backend — `person` or `academic_faculty`? Both are content
      // types (GET /public/content-types); the document sends neither yet.
      "section-history-faculty-stalwarts": { structuredKey: "person" },
    },
  },
  "/about/news-events": {
    slug: "news-events",
    sections: {
      "section-news-featured": { structuredKey: "news", nth: 1, slugUnderParent: true },
      // TODO(review): designer — is this section a year bucket ("2026", the
      // board) or a recency feed ("Latest News", the API, items 2020–2026)? It
      // takes the API's title, so it currently reads "Latest News".
      "section-news-2026": { structuredKey: "news", nth: 2, slugUnderParent: true },
      // section-news-archive: a links section, and sections have no link model (A4).
    },
    // Events and workshops open their page under /about/news-events, as news
    // does (there is no /events route, STAGE-0-NOTES §85); getArticle.ts builds
    // exactly this document's items.
    appendSections: [
      { id: "section-news-events", structuredKey: "event", after: "section-news-2026", itemParent: PAGE_ID.newsEvents, slugUnderParent: true },
      { id: "section-news-workshops", structuredKey: "workshop", after: "section-news-2026", itemParent: PAGE_ID.newsEvents, slugUnderParent: true },
    ],
  },
  "/about/our-themes": {
    slug: "our-themes",
    // The subtitle is the document's summary line; the page has no SPECIFIC
    // section for a standfirst. The ten cards are the theme system itself, not
    // content, so no section rule: the document has none to give (19 Sep:
    // title, heroText and seo only).
    intro: "heroText",
    sections: {},
  },
  // About's shape (STAGE-0-NOTES §69). The document's two SPECIFIC sections
  // both carry orderIndex 1, so nothing here reads it: the intro is the first
  // SPECIFIC section no rule claims by title ("About", block 1; block 2 has no
  // slot and is logged), and every slot keeps the fixture's order.
  // TODO(review): backend — both SPECIFIC sections carry orderIndex 1 (logged
  // on every build); and there is no STRUCTURED section listing the six
  // children, nor `programme` records for FDP, Industry & Online or
  // International (the three that exist have no altText and 404 thumbnails).
  // TODO(review): content — the hero renders hero[0], a workshop photo; the
  // board's hero is hero[1], the night film shoot. An editor swaps the two in
  // the CMS; the front end adds no rule for picking a hero.
  "/programmes": {
    slug: "programmes",
    // The document has no STRUCTURED section listing children, and the
    // navigation gives Programmes none; switches over once one covers all six.
    subPagesKey: "static",
    sections: {
      "section-programmes-curriculum": { textTitle: "Curriculum Objectives" },
      // Inert on purpose, and leave it so: the CMS has 3 `programme` records
      // (bachelor-of-design, master-of-design, doctorate) against the board's 6
      // cards, and `doctorate` is not the `phd` page. None of those slugs is in
      // PATH_BY_CMS_SLUG, so a programme section routes nothing and LIVE shows
      // no cards (§127) until the CMS sends one record per programme.
      "section-programmes-list": { structuredKey: "programme" },
    },
  },
  // The programme pages (STAGE-0-NOTES §70): Generic Page documents, "About"
  // block 1 the standfirst as on /programmes. Five have no board; their fixtures
  // are snapshots of these documents.
  // TODO(review): content — the CMS title is "Bachelor of Design (B.Des.)" and
  // wins live; the board and the /programmes card say "Bachelor of Design".
  // TODO(review): content — the hero renders hero[0], the handmade paper; the
  // board's glaze tiles are hero[1]. An editor swaps them in the CMS.
  "/programmes/bdes": {
    slug: "bdes",
    sections: {
      // About block 2 is the admissions line: it becomes the Apply section's
      // body, so the DAT is not said twice. The board's Disciplines prose is
      // unused — the cards are the records (DISCIPLINES below).
      "section-bdes-apply": { textTitle: "About", afterIntro: true },
    },
  },
  "/programmes/mdes": {
    slug: "mdes",
    // The prose is the fallback; the records replace it (DISCIPLINES).
    sections: { "section-mdes-disciplines": { textTitle: "Disciplines" } },
  },
  "/programmes/phd": {
    slug: "phd",
    // TODO(review): designer — "About" is the CMS section's own title for the
    // blocks after the standfirst (Ph.D 2–4, FDP 2); no board names them.
    sections: { "section-phd-about": { textTitle: "About", afterIntro: true } },
  },
  "/programmes/fdp": {
    slug: "fdp",
    // The Centre's email and phone, in the rail beside the hero.
    contactsTo: "keyInfo",
    sections: { "section-fdp-about": { textTitle: "About", afterIntro: true } },
  },
  "/programmes/international": {
    slug: "international",
    sections: {
      "section-international-models": { textTitle: "Collaboration Models" },
      "section-international-partners": { textTitle: "Partner Institutions" },
    },
  },
  "/programmes/curriculum-objectives": {
    slug: "curriculum-objectives",
    // No "About" section: the standfirst is the document's summary line, and
    // Objectives renders whole.
    intro: "heroText",
    sections: { "section-curriculum-objectives": { textTitle: "Objectives" } },
  },
  // The third primary page (STAGE-0-NOTES §73). The standfirst is "About" block
  // 1, as on /programmes; block 2 and the "Overview" section have no slot and
  // are logged. Nothing else on the board is in this document, so the notices,
  // Life at NID and PM Vidyalaxmi are not rendered in LIVE (§127). /study reads
  // only this document — never its children's.
  // TODO(review): backend — "About" and "Overview" both carry orderIndex 1
  // (logged); there is no STRUCTURED section listing the five children (the
  // navigation gives three); and no Life at NID or PM Vidyalaxmi summary
  // section, so the landing duplicates its children by hand.
  // TODO(review): content — hero[0] is a drawing class; the board's hero is the
  // night film shoot (Programmes' photograph). An editor's fix in the CMS.
  "/study": {
    slug: "study-at-nid",
    subPagesKey: "static",
    sections: {},
  },
  // Study at NID's first child (STAGE-0-NOTES §74). Mapped by meaning, not by
  // title: the CMS's "How to Apply" (register, DAT, studio test, interview) is
  // the standfirst — the first SPECIFIC section no rule claims — and is
  // consumed; its "Admissions" section is the board's "How to Apply", whole:
  // the text block is the body, the portal LINK block the CTA. The board's
  // dates and fake-website paragraphs are fixture-only and never mix into it.
  // heroText is logged, unused. B.Des, M.Des and Ph.D have no CMS data.
  // TODO(review): backend — the CMS titles the section "Admissions"; both
  // sections carry orderIndex 1; no handbook files, contacts, section images
  // or an admissions-status field.
  "/study/admission": {
    slug: "admission-process",
    sectionImages: true,
    sections: { "section-admission-how": { textTitle: "Admissions", linkBlocks: true } },
  },
  // Admission Process's pattern with one section (STAGE-0-NOTES §75). The CMS's
  // "About" is the board's "About the Scheme", whole — text blocks and the
  // portal LINK block. No standfirst (`intro: "static"`, §127): heroText says
  // something else, and the SEO description is not read into it.
  // TODO(review): backend — the board's sentence belongs in heroText (it is
  // already the SEO description); the document has two sections, and the one
  // titled "About the Scheme" is not the scheme's description (unused, logged);
  // the hero has no alt text and its file returns 404.
  "/study/pm-vidyalaxmi": {
    slug: "pm-vidyalaxmi-scheme",
    intro: "static",
    sections: { "section-pmv-about": { textTitle: "About", linkBlocks: true } },
  },
  // The last three Study at NID children (STAGE-0-NOTES §76), the same pattern.
  // Life at NID: the standfirst is "Overview" (the first section no rule
  // claims); each board section is its same-titled CMS section, whole.
  // TODO(review): editor — the document also has "Extracurricular Activities"
  // (orderIndex 7), a one-line duplicate of "Extra Curricular Activities";
  // unused and logged.
  "/study/life-at-nid": {
    slug: "life-at-nid",
    sectionImages: true,
    sections: {
      "section-life-hostel": { textTitle: "Hostel" },
      "section-life-dining": { textTitle: "Dining" },
      "section-life-guest-house": { textTitle: "Guest House" },
      "section-life-health-care": { textTitle: "Health Care" },
      "section-life-counselling": { textTitle: "Counselling" },
      "section-life-extra-curricular": { textTitle: "Extra Curricular Activities" },
    },
  },
  // Academic Notifications: the standfirst is heroText (the text block would
  // otherwise render twice); "Notifications" is the board's "Downloads", a list
  // of documents fed from its LINK blocks. TODO(review): the CMS titles it
  // "Notifications".
  "/study/notifications": {
    slug: "academic-notifications",
    intro: "heroText",
    sections: { "section-notifications-downloads": { textTitle: "Notifications", linkBlocks: true } },
  },
  // Young Designers: no standfirst (`intro: "static"`, §127). Three CMS images are
  // refused by id, so a new upload shows with no code change (§77): the hero
  // is a 1298 × 337 banner with its text baked in, which the hero crop cuts;
  // About's and Convocation Messages' are square portraits the 684:330 row
  // would crop (§76).
  // TODO(review): backend — a photograph with alt text for the hero and for
  // each section; the board's sentence in heroText (it is the SEO description).
  "/study/young-designers": {
    slug: "young-designers",
    intro: "static",
    sectionImages: true,
    rejectMedia: [
      "cmu8sbyho0000c4o2sp7dwa73", // young-designers-hero.png, the banner
      "cmu8sbynb0001c4o2eisw3llb", // young-designers-vijai-singh-katiyar.png
      "cmu8sbyqs0003c4o2cwjp7wc1", // young-designers-ashok-mondal.png
    ],
    sections: {
      "section-yd-about": { textTitle: "About", linkBlocks: true },
      "section-yd-disciplines": { textTitle: "Disciplines" },
      "section-yd-convocation": { textTitle: "Convocation Messages" },
    },
  },
  // The fourth primary page (STAGE-0-NOTES §78). Research at NID is three CMS
  // sections merged by meaning: the board's title, "About" as the body, the
  // research_center list as the tiles. "Research at NID" (one sentence on the
  // centres) is then the standfirst — the first SPECIFIC section no rule
  // claims. The rail is the fixture's: the list has no NID Press, and it feeds
  // the tiles. Both CMS heroes are other photographs (a railway coach render,
  // the bamboo room), refused by id, so the page has no hero until a new upload
  // (§127).
  // TODO(review): backend — "About" should carry the board's full text (the
  // four Research Chairs, "mid-1960s"); upload the board's photo as hero 1;
  // fix the list thumbnails of Natural Fiber and Railway (404, no alt text);
  // the SEO description says "Six" centres, the list has seven; "About" and
  // "Research at NID" share orderIndex 1.
  "/research": {
    slug: "research-publications",
    subPagesKey: "static",
    rejectMedia: [
      "cmu8sd8g60000omo2x1x7q57g", // research-landing-hero-1.jpg, a railway coach render
      "cmu8sd8ij0001omo277uxzi4o", // research-landing-hero-2.jpg, the bamboo room
    ],
    sections: {
      "section-research-at-nid": {
        structuredKey: "research_center",
        bodyTitle: "About",
        keepTitle: true,
      },
    },
  },
  ...researchCentreConfigs(),
  // The fifth primary page (STAGE-0-NOTES §80). The CMS's "Integrated Design
  // Services" is the standfirst (its paragraph 1, §69's rule) and the IDS body
  // (the rest, with its FAQ PDF as a CTA); "IDS Resources" — two films, the
  // clients list and the completed projects (PDFs) — is a links section in CMS
  // order. Each contact goes to the section its label names; the Continuing
  // Education Programme's three are dropped and logged. "Continuing Education
  // Programme" and "National Design Business Incubator" are not on the board:
  // unused, logged. TODO(designer): both; backend — contacts per section.
  "/consulting": {
    slug: "consulting-and-entrepreneurship",
    subPagesKey: "static",
    contactsTo: "sections",
    sections: {
      "section-consulting-ids": { textTitle: "Integrated Design Services", afterIntro: true, linkBlocks: true },
      "section-consulting-resources": { textTitle: "IDS Resources", linkBlocks: true },
    },
  },
  // The first Consulting child (§92): the static `integrated-design-services`
  // document — the footer's, and the complete one; the `service_centre` record
  // `integrated-design-services-centre` is a broken subset (backend ask). The
  // standfirst is heroText, a summary written for the page; About renders whole,
  // its FAQ PDF the column-4 link above the page contacts (§80's stack).
  "/consulting/ids": {
    slug: "integrated-design-services",
    intro: "heroText",
    sections: {
      "section-ids-about": { textTitle: "About", linkBlocks: true },
      "section-ids-resources": { textTitle: "Resources", linkBlocks: true },
    },
  },
  // A Consulting child from a `service_centre` document (§93), IDS's pattern:
  // heroText the standfirst, About whole — its "- " runs are lists by the
  // adapter's own rule (§68) — and its cep.nid.edu LINK above the contacts.
  // The hero carries a caption band baked into the photograph, which every
  // crop below 1440 cuts: refused by id, as Young Designers' banner (§77), so
  // the page closes up and a new upload shows with no edit here.
  // TODO(review): backend — a photograph without baked-in text, with alt text.
  "/consulting/continuing-education": {
    slug: "continuing-education-programme",
    intro: "heroText",
    rejectMedia: ["cmuaop6bi0000acpdkjco9gxw"], // service-cep-hero.jpg, captioned
    sections: { "section-cep-about": { textTitle: "About", linkBlocks: true } },
  },
  // The sixth primary page (STAGE-0-NOTES §81): no sections on the board. The
  // standfirst is "About", claimed BY TITLE: it and "Overview" tie at orderIndex
  // 1, so "the first section" would be whichever the API sent first. Overview,
  // Explore (five child links) and the Pride of NID person list have no slot:
  // unused, logged. TODO(review): backend — break the tie.
  "/people": {
    slug: "people",
    subPagesKey: "static",
    introTitle: "About",
    sections: {},
  },
  // The first People child (§95): heroText the standfirst, Members whole, each
  // TEXT block a paragraph. TODO(review): backend — person records (§81).
  "/people/governing-council": {
    slug: "governing-council",
    intro: "heroText",
    sections: { "section-gc-members": { textTitle: "Members" } },
  },
  // A People child (§96): heroText the standfirst, "Members" whole (clamped by
  // the route), and the STRUCTURED person section as cards — name, designation
  // and portrait from each item, no per-person fetch. Staff and Alumni take the
  // same rule.
  "/people/senate": {
    slug: "nid-senate",
    intro: "heroText",
    sections: {
      "section-senate-members": { textTitle: "Members" },
      "section-senate-profiles": { structuredKey: "person" },
    },
  },
  // A People child (§99): heroText the standfirst, and its one section, the
  // STRUCTURED person section, as Senate's cards. TODO(review): backend — the
  // three groups nid.edu shows arrive grouped, never bucketed here.
  "/people/staff": {
    slug: "staff",
    intro: "heroText",
    sections: { "section-staff-people": { structuredKey: "person" } },
  },
  // A People child (§100): heroText the standfirst ("Dear Graduates," would be
  // the first TEXT block). "Alumni" is the letter, its LINK block — the
  // registration form — the section's filled button, so never in the prose.
  // Notable Alumni is the first STRUCTURED person section by orderIndex, as
  // AlumniCard cards that never link, and only while it is titled so: matched
  // by order, a document that loses it would hand the rule Pride of NID
  // (measured, §100). Sent empty, or not at all, the section is not rendered
  // (§127). Pride of NID is not rendered (unused, logged).
  // TODO(review): backend — a stable key on the section (ask AL4).
  "/people/alumni": {
    slug: "alumni",
    intro: "heroText",
    sections: {
      "section-alumni-letter": { textTitle: "Alumni", linkBlocks: true },
      "section-alumni-notable": { structuredKey: "person", unlinked: true, requireTitle: "Notable Alumni" },
    },
  },
  // A footer page (§101): heroText the standfirst, About whole (its IMAGE block
  // has no alt text: logged, dropped). "Important", the fraud caution, renders
  // only when the CMS sends a section so titled (§127); sent under another
  // title it is unused and logged.
  // "Current Openings" is the CMS's LINK blocks, a list of documents (§76),
  // and nothing when it sends none. TODO(review): backend — CR2–CR4.
  "/careers": {
    slug: "careers",
    intro: "heroText",
    sections: {
      "section-careers-about": { textTitle: "About" },
      "section-careers-important": { textTitle: "Important" },
      "section-careers-openings": { textTitle: "Current Openings", linkBlocks: true },
    },
  },
  // A footer page, Careers' shape (§102): heroText the standfirst, About whole
  // (its IMAGE block has no alt text: logged, dropped), and its LINK blocks its
  // links: the CPPP portal, when the CMS sends it (TN5). "Current Tenders" is
  // the CMS's LINK blocks, one per notice document, a list of documents (§76),
  // and nothing when it sends none. No notice is ever the fixture's.
  // TODO(review): backend — TN2, TN3 (a launch blocker), TN5.
  "/tenders": {
    slug: "tenders",
    intro: "heroText",
    sections: {
      "section-tenders-about": { textTitle: "About", linkBlocks: true },
      "section-tenders-current": { textTitle: "Current Tenders", linkBlocks: true },
    },
  },
  // A footer page whose list is generated (§106): heroText the standfirst, the
  // contacts the CMS's. "About" says what heroText says and has no slot: unused,
  // logged, its IMAGE (no alt text) with it. The sections are getSitemap.ts's.
  // TODO(review): backend — SM1–SM3.
  "/sitemap": {
    slug: "sitemap",
    intro: "heroText",
    sections: {},
  },
  // The first Regulatory page (STAGE-0-NOTES §86). The standfirst is heroText:
  // "About" is three narrative paragraphs with no summary among them, so it
  // renders whole, and "Documents" is a list of documents (§76) — its eight
  // LINK blocks, nid.edu PDFs, in CMS order with CMS labels. hero[1] (a second
  // photograph of the entrance wall /people and /study/notifications show) is
  // mapped but never renders: the template shows hero[0].
  "/regulatory/nid-act": {
    slug: "nid-act",
    intro: "heroText",
    sections: {
      "section-nid-act-about": { textTitle: "About" },
      "section-nid-act-documents": { textTitle: "Documents", linkBlocks: true },
    },
  },
  // No text section (§87): the standfirst is heroText, the only prose the
  // document has, and "Reports" is its ten LINK blocks — newest first, English
  // then Hindi, in CMS order.
  "/regulatory/annual-reports": {
    slug: "annual-reports",
    intro: "heroText",
    sections: { "section-annual-reports-reports": { textTitle: "Reports", linkBlocks: true } },
  },
  // §89: the officers named in the rail (namedContacts; the unnamed contacts
  // stay in About's column 4), About whole, "Key Documents" its LINK blocks on
  // four hosts. "On this website" is the fixture's in both modes: links
  // to built routes, front-end structure (§127).
  "/regulatory/rti": {
    slug: "right-to-information",
    intro: "heroText",
    namedContacts: "keyInfo",
    sections: {
      "section-rti-about": { textTitle: "About" },
      "section-rti-key-documents": { textTitle: "Key Documents", linkBlocks: true },
    },
  },
};

/** The research centres (§79), one config each, from the fixture's slices: every
 *  centre's document has ONE "About" section whose paragraphs are the board's
 *  sections, so each fixture section claims its paragraphs of it, guarded by
 *  the count (§59: any other count and every slice is left out, loudly, §127). The standfirst is heroText — "About" is claimed. The
 *  CMS slug is the route's in PATH_BY_CMS_SLUG, else the route slug itself. */
function researchCentreConfigs(): Record<string, PageMergeConfig> {
  return Object.fromEntries(
    (Object.entries(RESEARCH_CENTRE_SLICES) as Array<[ResearchCentre, (typeof RESEARCH_CENTRE_SLICES)[ResearchCentre]]>).map(
      ([slug, { of, sections }]) => {
        const path = researchPath(slug);
        const config: PageMergeConfig = {
          slug: cmsSlugOf(path) ?? slug,
          intro: "heroText",
          sections: Object.fromEntries(
            Object.entries(sections).map(([id, blocks]) => [id, { textTitle: "About", blocks, of }]),
          ),
        };
        return [path, config];
      },
    ),
  );
}
