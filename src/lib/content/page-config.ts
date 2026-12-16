// Which pages the CMS owns, and how each document maps onto its board: one
// PageMergeConfig per route (page-adapter.ts). A route listed here is
// CMS-owned — in a LIVE build it shows only what its document sends, and a
// document that is not published means the route is not generated
// (published.ts, STAGE-0-NOTES §127). A route with a fixture and no entry here
// has no CMS source yet. Moved out of getPage.ts so published.ts can read the
// list without importing the loaders.
import type { PageMergeConfig } from "@/lib/content/page-adapter";
import { researchPath, type ResearchCentre } from "@/lib/content/research-centres";
import { PAGE_ID, cmsSlugOf } from "@/lib/content/pages";

// Keys are content-type keys from GET /public/content-types.
export const PAGE_CONFIG: Record<string, PageMergeConfig> = {
  // "About" block 1 is the standfirst; blocks 2–6 follow it as a section of
  // their own, under the CMS's title (appendText, STAGE-0-NOTES §132).
  "/about": {
    slug: "about-nid",
    // The side menu is About NID's children in the header menu (§187).
    subPagesFrom: "menu",
    appendText: true,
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
    siblingBandFrom: "menu",
    intro: "heroText",
    // Section 51 (key `campus`) lists the three children. The header menu has
    // two levels, so it cannot list them; the campus pages' band reads the same
    // list (getPage.ts, §187).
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
  // `detail` record, which the adapter turns into ordinary sections (STAGE-0-
  // NOTES §57); their key info is the document's `facts`, as every page's
  // (§137). A detail list with no board slot is logged, never given a section
  // of its own. Where the CMS sends a section for the slot
  // a detail list feeds (Workshops, Labs & Facilities), the two share it: the
  // CMS's prose is the body, the routable records the column-4 links (§130).
  "/about/campuses/ahmedabad": {
    slug: "ahmedabad-campus",
    intro: "heroText",
    sections: {
      "section-ahmedabad-about": { textTitle: "About the Campus" },
      // TODO(review): content — its one block is "Content need to be provided or
      // added by NID", and shows as sent (§130). So is the unused "Disciplines".
      "section-ahmedabad-workshops": { textTitle: "Workshops, Labs & Facilities" },
    },
    detail: {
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
    sections: {
      "section-gandhinagar-about": { textTitle: "About the Campus" },
      "section-gandhinagar-workshops": { textTitle: "Workshops, Labs & Facilities" },
    },
    detail: {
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
    sections: {
      "section-bengaluru-about": { textTitle: "About the Campus" },
      // The research labs (e-Kalpa, Digital Hampi), not detail.labAndFacilities'
      // four teaching labs, which have no slot here: nothing overlaps (§130).
      "section-bengaluru-research": { textTitle: "Research Labs" },
    },
    detail: {
      lists: { disciplines: "section-bengaluru-disciplines" },
    },
  },
  "/about/charter": {
    slug: "charter",
    siblingBandFrom: "menu",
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
    // "Mission, Vision, Values" (§130).
    appendText: true,
  },
  "/about/directors-message": {
    slug: "directors-message",
    siblingBandFrom: "menu",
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
    siblingBandFrom: "menu",
    // The document's first SPECIFIC section is the Origins BODY, not a
    // standfirst, so the intro is its heroText — which words the page
    // differently from the board (NID-CONTEXT §8.1; see the gap report).
    intro: "heroText",
    // The block beside the hero is the model's keyInfo (the 390 board names
    // it "Key Info"), not a first section's contacts.
    contactsTo: "keyInfo",
    sections: {
      // The CMS's one "History of NID" (seven paragraphs) is the board's Origins,
      // The India Report and The Sarabhais run together: it renders whole, in the
      // first slot, under its own title (§130). The other two are not shown.
      "section-history-origins": { textTitle: "History of NID" },
      "section-history-india-report": { textTitle: "The India Report" },
      "section-history-sarabhais": { textTitle: "The Sarabhais" },
      // The 48 `convocation` records, one photograph a year, as cards that
      // never link: the slot the board draws as prose (§130).
      "section-history-convocation": { structuredKey: "convocation", itemParent: PAGE_ID.history, unlinked: true },
      "section-history-past-directors": { textTitle: "Past Directors" },
      // TODO(review): backend — `person` or `academic_faculty`? Both are content
      // types (GET /public/content-types); the document sends neither yet.
      "section-history-faculty-stalwarts": { structuredKey: "person" },
    },
  },
  "/about/news-events": {
    slug: "news-events",
    siblingBandFrom: "menu",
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
  // tied on orderIndex 1 until December 2026, so nothing here reads it: the
  // intro is the first SPECIFIC section no rule claims by title ("About", block
  // 1; blocks 2–4 have no slot and are logged), and every slot keeps the
  // fixture's order.
  // TODO(review): content — the hero renders hero[0], a workshop photo; the
  // board's hero is hero[1], the night film shoot. An editor swaps the two in
  // the CMS; the front end adds no rule for picking a hero.
  "/programmes": {
    slug: "programmes",
    // The rail is the menu's children under Programmes (§139, §141); the
    // `static` list below feeds only the cards.
    subPagesFrom: "menu",
    sections: {
      "section-programmes-curriculum": { textTitle: "Curriculum Objectives" },
      // The CMS types its curated "Programmes" list `static` (its items mix
      // programme and static records). All seven route (§129, §142, §158); a
      // slug with no route would stay out until it has one (§130).
      "section-programmes-list": { structuredKey: "static" },
    },
  },
  // The programme pages (STAGE-0-NOTES §70): "About" block 1 the standfirst as
  // on /programmes. Five have no board; their fixtures are snapshots of these
  // documents. B.Des, M.Des and Ph.D are `programme` records whose slugs are
  // not the route's (§129).
  // TODO(review): content — the CMS title is "Bachelor of Design (B.Des.)" and
  // wins live; the board and the /programmes card say "Bachelor of Design".
  // TODO(review): content — the hero renders hero[0], the handmade paper; the
  // board's glaze tiles are hero[1]. An editor swaps them in the CMS.
  "/programmes/bdes": {
    slug: "bachelor-of-design",
    siblingBandFrom: "menu",
    sections: {
      // The CMS's own "Apply": its text the body, its portal LINK the filled
      // button (§130). About block 2, the one-line admissions summary, has no
      // slot and is logged. The board's Disciplines prose is unused — the cards
      // are the records (DISCIPLINES in getPage.ts).
      "section-bdes-apply": { textTitle: "Apply", linkBlocks: true },
    },
  },
  // B.Des's successor on B.Des's layout (§142). No board and no slot of its own
  // for the CMS's sections: each renders under its own title in CMS order
  // (appendText), "About" block 1 the standfirst and the rest of About (its
  // link to B.Des) first. The document sends no hero, facts or faculties.
  "/programmes/integrated-masters": {
    slug: "integrated-masters-programmes",
    siblingBandFrom: "menu",
    appendText: true,
    sections: {
      // As B.Des: an "Apply" the CMS sends gets its text the body and its
      // portal LINK the filled button. None is sent on 12 Dec 2026.
      "section-integrated-masters-apply": { textTitle: "Apply", linkBlocks: true },
    },
  },
  "/programmes/mdes": {
    slug: "master-of-design",
    siblingBandFrom: "menu",
    sections: {
      // The prose is the fallback; the records replace it (DISCIPLINES).
      "section-mdes-disciplines": { textTitle: "Disciplines" },
      // As B.Des: the CMS's "Apply", its portal LINK the filled button (§132).
      "section-mdes-apply": { textTitle: "Apply", linkBlocks: true },
    },
  },
  "/programmes/phd": {
    slug: "doctorate",
    siblingBandFrom: "menu",
    sections: {
      // TODO(review): designer — "About" is the CMS section's own title for the
      // blocks after the standfirst (Ph.D 2–7, FDP 2); no board names them.
      "section-phd-about": { textTitle: "About", afterIntro: true },
      // As B.Des (§132). The CMS's "Apply" is one LINK block and no text: the
      // section is its button alone.
      "section-phd-apply": { textTitle: "Apply", linkBlocks: true },
    },
  },
  "/programmes/fdp": {
    slug: "fdp",
    siblingBandFrom: "menu",
    // The Centre's email and phone, in the rail beside the hero.
    contactsTo: "keyInfo",
    sections: { "section-fdp-about": { textTitle: "About", afterIntro: true } },
  },
  // Centre for Teaching and Learning (§103, §192), CTL1's shape: heroText the
  // standfirst (nid.edu's first paragraph, as the fixture's), "About" whole,
  // its three paragraphs, clamped by the route; any other titled section in CMS
  // order (appendText). The two contacts are the page's, in About's column 4.
  // No hero, facts or `parent`: the back link is the route's fallback,
  // Programmes. Not in the header menu yet, so the band is the Programmes menu
  // section's rows (MENU_BAND, getPage.ts, §187), not `siblingBandFrom`.
  "/programmes/ctl": {
    slug: "centre-for-teaching-and-learning",
    intro: "heroText",
    appendText: true,
    sections: { "section-ctl-about": { textTitle: "About" } },
  },
  // Resources (§193): heroText the standfirst, then the document's lab lists,
  // every one, in CMS order under its own title (`body: "cms"`): the editors
  // add, rename and reorder them, so no rule names one. Each is a links section
  // of its labs, the route gate keeping the ones that build (labIndex). The
  // same lists are every lab's band and the Sitemap's lab order
  // (getResources.ts). Not in the header menu yet, so the band is the
  // Programmes menu section's rows (MENU_BAND, §187).
  "/programmes/resources": {
    slug: "resources",
    intro: "heroText",
    body: "cms",
    sections: {},
  },
  // "About" is the standfirst. The board's Collaboration Models is the CMS's
  // "How We Collaborate" by meaning (the forms engagement takes); the other
  // titled sections render in CMS order (appendText, §130). The STRUCTURED
  // "Partner Directory" (100 `partner` records: no route, no thumbnail, a
  // location) has no shape on this site yet and stays unused, logged.
  // TODO(designer): a directory for partners; backend — the region grouping
  // arrives grouped, never bucketed here.
  "/programmes/international": {
    slug: "international",
    siblingBandFrom: "menu",
    appendText: true,
    sections: {
      "section-international-models": { textTitle: "How We Collaborate" },
      "section-international-partners": { textTitle: "Partner Institutions" },
    },
  },
  // A Programmes child from a `static` document (§158), FDP's shape: no
  // heroText, so "About" block 1 is the standfirst and blocks 2–6 (the
  // objectives' lead-in, the CMS's <ul>, How I&OP Works) its body under the
  // CMS's title. The four contacts are the page's, as sent. No hero, facts or
  // thumbnail: the fixture's studio photograph and its Key Objectives and How
  // I&OP Works sections are not shown in LIVE.
  "/programmes/industry-online": {
    slug: "industry-and-online-programmes",
    siblingBandFrom: "menu",
    appendText: true,
    sections: { "section-iop-about": { textTitle: "About", afterIntro: true } },
  },
  "/programmes/curriculum-objectives": {
    slug: "curriculum-objectives",
    siblingBandFrom: "menu",
    // The standfirst is the document's summary line; "About" fills the board's
    // one section, and the four numbered objectives follow it as sections of
    // their own (appendText, §130). The CMS has no "Objectives" any more.
    intro: "heroText",
    appendText: true,
    sections: { "section-curriculum-objectives": { textTitle: "About" } },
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
    // The rail is the menu's children under Study at NID (§139). The document
    // sends no list of them.
    subPagesFrom: "menu",
    sections: {},
  },
  // Study at NID's first child (STAGE-0-NOTES §74). Since December 2026 the CMS
  // sends the board's four sections under the board's titles, each whole; the
  // standfirst is heroText (§130). The board's dates and fake-website
  // paragraphs are fixture-only and never mix into them. The section images are
  // shown as sent: the CMS's "image needed" placeholders are the editors' to
  // remove (§131), not refused here.
  // TODO(review): content — M.Des's one block is "Content need to be provided
  // or added by NID", and shows as sent. Backend — no handbook files, contacts
  // or admissions-status field.
  "/study/admission": {
    slug: "admission-process",
    siblingBandFrom: "menu",
    intro: "heroText",
    sectionImages: true,
    sections: {
      "section-admission-how": { textTitle: "How to Apply", linkBlocks: true },
      "section-admission-bdes": { textTitle: "Bachelor of Design (B.Des)" },
      "section-admission-mdes": { textTitle: "Master of Design (M.Des)" },
      "section-admission-phd": { textTitle: "Ph.D" },
    },
  },
  // Admission Process's pattern with one section (STAGE-0-NOTES §75). The CMS's
  // "About" is the board's "About the Scheme", whole — text blocks and the
  // portal LINK block. The standfirst is heroText, now the board's sentence
  // (§130; `intro: "static"` until then, when heroText said something else).
  // TODO(review): backend — the hero has no alt text.
  "/study/pm-vidyalaxmi": {
    slug: "pm-vidyalaxmi-scheme",
    siblingBandFrom: "menu",
    intro: "heroText",
    sections: { "section-pmv-about": { textTitle: "About", linkBlocks: true } },
  },
  // The last three Study at NID children (STAGE-0-NOTES §76), the same pattern.
  // Life at NID: each board section is its same-titled CMS section, whole. The
  // standfirst is heroText: every section is claimed, so there is no first
  // unclaimed section to take it from (with "Extracurricular Activities"
  // unmatched, its first paragraph was the standfirst; §132).
  "/study/life-at-nid": {
    slug: "life-at-nid",
    siblingBandFrom: "menu",
    intro: "heroText",
    sectionImages: true,
    sections: {
      "section-life-hostel": { textTitle: "Hostel" },
      "section-life-dining": { textTitle: "Dining" },
      "section-life-guest-house": { textTitle: "Guest House" },
      "section-life-health-care": { textTitle: "Health Care" },
      "section-life-counselling": { textTitle: "Counselling" },
      "section-life-extra-curricular": { textTitle: "Extracurricular Activities" },
    },
  },
  // Academic Notifications: the standfirst is heroText (the text block would
  // otherwise render twice); "Notifications" is the board's "Downloads", a list
  // of documents fed from its LINK blocks. TODO(review): the CMS titles it
  // "Notifications".
  "/study/notifications": {
    slug: "academic-notifications",
    siblingBandFrom: "menu",
    intro: "heroText",
    sections: { "section-notifications-downloads": { textTitle: "Notifications", linkBlocks: true } },
  },
  // Young Designers: the standfirst is heroText. The images show as sent
  // (§132): the hero is a 1298 × 337 banner with its text baked in, which the
  // hero crop cuts, and About's and Convocation Messages' are square portraits
  // the 684:330 row crops (§76). The editors replace them; no refusal by id.
  "/study/young-designers": {
    slug: "young-designers",
    siblingBandFrom: "menu",
    intro: "heroText",
    sectionImages: true,
    sections: {
      "section-yd-about": { textTitle: "About", linkBlocks: true },
      "section-yd-disciplines": { textTitle: "Disciplines" },
      "section-yd-convocation": { textTitle: "Convocation Messages" },
    },
  },
  // The fourth primary page (STAGE-0-NOTES §78). Research at NID is two CMS
  // sections merged by meaning under the board's title: "About" as the body,
  // the research_center list as the tiles. The standfirst is heroText: the CMS
  // retired "Research at NID", the section it used to come from (§132). The
  // rail is the header menu's children (§187); the research_center list feeds
  // the tiles.
  // Both CMS heroes are other photographs (a railway coach render, the bamboo
  // room); they show as sent until the editors replace them (§132).
  // TODO(review): backend — "About" should carry the board's full text (the
  // four Research Chairs, "mid-1960s"); upload the board's photo as hero 1;
  // fix the list thumbnails of Natural Fiber and Railway (404, no alt text);
  // heroText (the standfirst) says "Six" centres, the list has seven.
  "/research": {
    slug: "research-publications",
    subPagesFrom: "menu",
    intro: "heroText",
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
  // order. "Continuing Education Programme" and "National Design Business
  // Incubator" are not on the board: they follow in CMS order (appendText,
  // §130). Each contact goes to the section its label names, so the Continuing
  // Education Programme's three now sit beside its section.
  // TODO(designer): both sections; backend — contacts per section.
  "/consulting": {
    slug: "consulting-and-entrepreneurship",
    subPagesFrom: "menu",
    contactsTo: "sections",
    appendText: true,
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
    siblingBandFrom: "menu",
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
    siblingBandFrom: "menu",
    intro: "heroText",
    rejectMedia: ["cmuaop6bi0000acpdkjco9gxw"], // service-cep-hero.jpg, captioned
    sections: { "section-cep-about": { textTitle: "About", linkBlocks: true } },
  },
  // A Consulting child from a `static` document (§158). No heroText and no
  // break to take a standfirst from (the fixture has none either, §124), so
  // none: both sections render whole under the CMS's titles. The CMS's words
  // name "Design Consultancy Services (DCS)", which the content team ruled is
  // IDS (3 Dec 2026), and set the area headings in capitals: shown as sent.
  // TODO(review): content — DCS → IDS in the CMS.
  "/consulting/outreach": {
    slug: "outreach-programmes",
    siblingBandFrom: "menu",
    intro: "static",
    appendText: true,
    sections: {
      "section-outreach-about": { textTitle: "About Outreach Programmes" },
      "section-outreach-areas": { textTitle: "Design Intervention Areas" },
    },
  },
  // A Consulting child from a `static` document (§184), Industry & Online's
  // shape: no heroText, so "About" block 1 is the standfirst and blocks 2–3
  // About's body. The hero is the CMS's placeholder ("Image needed to be added
  // by NID"), shown as sent (§131) for the editors to replace.
  // The slug is temporary and cannot be edited in the CMS: a replacement
  // record means changing it here and in pages.ts's PATH_BY_CMS_SLUG.
  "/consulting/ndbi": {
    slug: "yet-to-confirm-national-design-business-incubator",
    siblingBandFrom: "menu",
    appendText: true,
    sections: { "section-ndbi-about": { textTitle: "About", afterIntro: true } },
  },
  // The sixth primary page (STAGE-0-NOTES §81): no sections on the board. The
  // standfirst is "About", claimed BY TITLE: it and "Overview" tie at orderIndex
  // 1, so "the first section" would be whichever the API sent first. "Explore"
  // (five LINK blocks referencing the children's pages) renders as a section of
  // links after the standfirst (appendText, §130); the rail beside it is the
  // header menu's children (§187). The Pride of NID person list has no slot:
  // unused, logged. TODO(review): backend — break the tie; designer — Explore
  // repeats five of the rail's rows.
  "/people": {
    slug: "people",
    subPagesFrom: "menu",
    introTitle: "About",
    appendText: true,
    sections: {},
  },
  // The first People child (§95): heroText the standfirst, Members whole, each
  // TEXT block a paragraph. TODO(review): backend — person records (§81).
  "/people/governing-council": {
    slug: "governing-council",
    siblingBandFrom: "menu",
    intro: "heroText",
    sections: { "section-gc-members": { textTitle: "Members" } },
  },
  // A People child (§96): heroText the standfirst, "Members" whole (clamped by
  // the route), and the STRUCTURED person section as cards — name, designation
  // and portrait from each item, no per-person fetch. Staff and Alumni take the
  // same rule.
  "/people/senate": {
    slug: "nid-senate",
    siblingBandFrom: "menu",
    intro: "heroText",
    sections: {
      "section-senate-members": { textTitle: "Members" },
      "section-senate-profiles": { structuredKey: "person" },
    },
  },
  // A People child from a `static` document (§158): heroText the standfirst
  // ("Smt. Droupadi Murmu, Hon'ble President of India"), and the CMS's one
  // section, "Smt. Droupadi Murmu", whole in the first slot under its own
  // title (History's precedent, §130). Its thumbnail is the portrait above
  // the key-info column (PORTRAIT, getPage.ts), the faculty pages' slot (§83).
  // The fixture's key-info pair and its second section are not shown in LIVE.
  "/people/visitor": {
    slug: "president-of-india",
    siblingBandFrom: "menu",
    intro: "heroText",
    appendText: true,
    sections: { "section-visitor-life": { textTitle: "Smt. Droupadi Murmu" } },
  },
  // A People child from a `static` document (§158): heroText the standfirst,
  // About whole, and the two STRUCTURED person sections as the fixture's Pride
  // cards (AlumniCard on the Pride bed, CARD_KIND_BY_PARENT), each under the
  // CMS's title, items in CMS order, never linked. Matched by order (`nth`), so
  // whichever person sections the CMS sends fill the two slots under their own
  // titles. The fixture's four per-person bio sections have no CMS source and
  // are not shown in LIVE.
  "/people/pride-of-nid": {
    slug: "pride-of-nid",
    siblingBandFrom: "menu",
    intro: "heroText",
    appendText: true,
    sections: {
      "section-pride-award": { textTitle: "About" },
      "section-pride-convocation-44": { structuredKey: "person", nth: 1, unlinked: true },
      "section-pride-convocation-45": { structuredKey: "person", nth: 2, unlinked: true },
    },
  },
  // A People child (§99): heroText the standfirst, and its one section, the
  // STRUCTURED person section, as Senate's cards. TODO(review): backend — the
  // three groups nid.edu shows arrive grouped, never bucketed here.
  "/people/staff": {
    slug: "staff",
    siblingBandFrom: "menu",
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
    siblingBandFrom: "menu",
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
  // Three secondary pages from `static` documents, Careers' shape (§182): heroText
  // the standfirst, About whole (its IMAGE block has no alt text: logged,
  // dropped), the two contacts in column 4 of About. The hero has no alt text
  // and is refused (§127). The fixtures are empty skeletons, so in LIVE every
  // word is the document's; appendText shows a titled section the CMS adds
  // later, in CMS order, and the Hindi document's translated "About" (§136).
  // TODO(review): backend — PL1 (hero alt text), PL2 (Privacy and Terms are a
  // one-line placeholder each).
  "/industry/placements": {
    slug: "placements",
    intro: "heroText",
    appendText: true,
    sections: { "section-placements-about": { textTitle: "About" } },
  },
  "/privacy": {
    slug: "privacy-policy",
    intro: "heroText",
    appendText: true,
    sections: { "section-privacy-about": { textTitle: "About" } },
  },
  "/terms": {
    slug: "terms-and-conditions",
    intro: "heroText",
    appendText: true,
    sections: { "section-terms-about": { textTitle: "About" } },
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
  // Knowledge Management Centre (§125), CMS-owned since 9 Dec 2026 (§130): a
  // seven-section document whose titles are the fixture's. "About" block 1 is
  // the standfirst (the mission paragraph), blocks 2–3 the About section; each
  // other section is its same-titled CMS section, whole, LINK blocks its links.
  // The fixture's "Contact us" has no CMS section, so in LIVE the route puts
  // the page's contacts in About's column 4. The CMS writes the board's tables
  // as lines of text ("Per Day Membership: Rs. 250/-"), and they render so.
  // TODO(review): content — Quick Links' and E-Resources' "E-Resources" link is
  // nid.edu's old page, not /kmc/e-resources (a page reference would route
  // here); backend — a table block (§125).
  "/kmc": {
    slug: "knowledge-management-centre",
    appendText: true,
    sections: {
      "section-kmc-about": { textTitle: "About", afterIntro: true },
      "section-kmc-quick-links": { textTitle: "Quick Links", linkBlocks: true },
      "section-kmc-design-classics": { textTitle: "Design Classic Collection", linkBlocks: true },
      "section-kmc-services": { textTitle: "Services", linkBlocks: true },
      "section-kmc-database": { textTitle: "KMC Database", linkBlocks: true },
      "section-kmc-e-resources": { textTitle: "E-Resources", linkBlocks: true },
      "section-kmc-guidelines": { textTitle: "Guidelines" },
    },
  },
  // KMC's e-Resources (§191). The KMC staff add and rename its sections, so no
  // rule names one: every section shows in CMS order under its own title, LINK
  // blocks alone as a links section, anything else as text (`body: "cms"`).
  // No standfirst: the default would take the copyright section's first
  // paragraph. No heroText, hero or contacts are sent; the back link is the
  // document's `parent`, KMC.
  // The slug is temporary and cannot be edited in the CMS: a replacement
  // record means changing it here and in pages.ts's PATH_BY_CMS_SLUG.
  "/kmc/e-resources": {
    slug: "yet-to-confirm-kmc-e-resources",
    intro: "static",
    body: "cms",
    sections: {},
  },
};

/** A research centre (§79): heroText the standfirst, one rule per CMS section
 *  the board has a slot for, by its title, and every other titled CMS section
 *  a section of its own in CMS order (appendText, §130). Until December 2026
 *  each document was one "About" whose paragraphs were sliced into the board's
 *  sections; now the CMS sends titled sections, and a board section it does
 *  not send (ICIC's Approach, Bamboo's Activities, IPR's Role and Recognition,
 *  NID Press's Catalogue) is not shown in LIVE — their words are in About. The
 *  CMS slug is the route's in PATH_BY_CMS_SLUG, else the route slug itself. */
function researchCentre(slug: ResearchCentre, sections: Record<string, string>): [string, PageMergeConfig] {
  const path = researchPath(slug);
  return [
    path,
    {
      slug: cmsSlugOf(path) ?? slug,
      siblingBandFrom: "menu",
      intro: "heroText",
      appendText: true,
      sections: Object.fromEntries(
        Object.entries(sections).map(([key, textTitle]) => [`section-${slug}-${key}`, { textTitle }]),
      ),
    },
  ];
}

function researchCentreConfigs(): Record<string, PageMergeConfig> {
  // Each centre's rules, keyed by the fixture section's last id part. Keyed by
  // ResearchCentre, so a centre that builds without an entry fails tsc. Inside
  // the function, not a module const: PAGE_CONFIG calls this during its own
  // initialisation, above any const declared below it.
  const rules: Record<ResearchCentre, Record<string, string>> = {
    "natural-fiber": { about: "About", "mission-vision": "Mission & Vision" },
    icic: { about: "About" },
    bamboo: { about: "About" },
    // The CMS orders About, Vision & Mission, Focus Areas, Student & Faculty
    // Engagement, Projects: the extras land between and after the board's two.
    railway: { about: "About", "focus-areas": "Focus Areas" },
    handloom: { about: "About", purpose: "Purpose" },
    ipr: { about: "About" },
    "nid-press": { about: "About" },
  };
  return Object.fromEntries(
    (Object.entries(rules) as Array<[ResearchCentre, Record<string, string>]>).map(([slug, sections]) =>
      researchCentre(slug, sections),
    ),
  );
}
