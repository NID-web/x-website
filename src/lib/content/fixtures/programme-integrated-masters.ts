// /programmes/integrated-masters — Integrated Masters Programmes, B.Des's successor
// (STAGE-0-NOTES §142). There is no board: the page takes B.Des's layout, and this
// fixture is only its skeleton. Nothing in it is B.Des's.
//
// The standfirst is a snapshot of the CMS document's "About" block 1 (12 Dec 2026), so
// the FIXTURE build has one. The CMS's sections are not copied here: in LIVE they are
// appended in CMS order (appendText, §130), and a copy here with no rule of its own
// would only be removed again and counted under REMOVED.
//
// The Apply section is an empty slot for the CMS's "Apply", which the document does not
// send yet: B.Des's treatment the day it does (its LINK the filled button). Empty, it
// renders nothing in either build.
import type { PageResponse } from "@/lib/content-model";
import { PAGE_ID } from "@/lib/content/pages";
import { PUBLISHED, programmeDerived } from "@/lib/content/fixtures/programme-parts";

export const PROGRAMME_INTEGRATED_MASTERS: PageResponse = {
  page: {
    id: PAGE_ID.programmeIntegratedMasters,
    title: "Integrated Masters Programmes",
    slug: "integrated-masters",
    parent: PAGE_ID.programmes,
    template: "secondary",
    utility: "back",
    keyInfo: [],
    hero: [],
    intro:
      "The Integrated Masters programs at NID offer rigorous, transdisciplinary design education designed to prepare students for evolving technological, ecological, and industrial landscapes. A pedagogical framework combining a deep understanding of India’s unique context with emerging technologies, and a hands- on experiential learning approach with digital technologies, the curricula empower students to become future design leaders addressing complex, systemic challenges with creative agency and strategic foresight.",
    sections: [
      {
        id: "section-integrated-masters-apply",
        page: PAGE_ID.programmeIntegratedMasters,
        order: 1,
        type: "text",
        title: "Apply",
        items: [],
        links: [],
        contacts: [],
      },
    ],
    contacts: [],
    publishedAt: PUBLISHED,
  },
  derived: programmeDerived(PAGE_ID.programmeIntegratedMasters, "Integrated Masters Programmes"),
};
