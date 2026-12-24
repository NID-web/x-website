/**
 * Home / Landing page tile data and static content definitions. This is the
 * whole page in FIXTURE; in LIVE getHome replaces the units the CMS feeds (the
 * hero, the news rows, the KMC shelf, the two portraits, the academic calendar,
 * the Director's quote, Research & Publications, Campuses, the two workshop
 * cards, a statement and a National Importance disc that fit) and the rest stay
 * static, marked (STAGE-0-NOTES §127, §134, §138, §141, §213). A replaced tile keeps its id, href,
 * overline and CTA from here: those are front-end structure. The workshop
 * cards are the exception: their href and overline are the CMS record's (§141).
 */
import type { MediaAsset } from "@/lib/content-model";
import { mediaAsset } from "@/lib/media";
import { ACADEMIC_CALENDAR, ACADEMIC_CALENDAR_ANCHOR } from "@/lib/content/academic-calendar";
import { KMC } from "@/lib/kmc";
import { YOUNG_DESIGNERS_URL } from "@/lib/external-sites";

/** A dotted key into the "Home" message namespace, e.g. "study.heading". */
export type CopyKey = string;

/** Resolves a CopyKey to its string in the active locale. HomeGrid builds this
 *  from getTranslations("Home") and threads it to each tile. */
export type Translate = (key: CopyKey) => string;

export interface HomeCta {
  labelKey: CopyKey; // never contains an arrow — the arrow is an icon slot
  href: string;
  external?: boolean;
}

export interface HomeLink {
  labelKey: CopyKey;
  /** Absent once the route gate withholds it (src/lib/content/route-gate.ts):
   *  the row stays, as plain text with no arrow. */
  href?: string;
  metaKey?: CopyKey; // small meta line under the label
  external?: boolean;
}

export interface CalendarRow {
  label: string; // content, not a UI string — see academic-calendar.ts
  date: string; // pre-formatted, editorial ranges — data, not translated
  /** Optional destination. A row with one becomes a link and takes the hover
   *  treatment — rule to border/default, arrow revealed at the right. Without
   *  one the row is plain text and shows no affordance, because an arrow that
   *  goes nowhere is a lie about what a click will do. */
  href?: string;
}

/** One book on the KMC tile's shelf (§134). The slug is the React key: two
 *  books may share a title. */
export interface SpineBook {
  slug: string;
  title: string;
}

/** The spines the KMC tile has room for: the Home board draws eleven at its
 *  28px pitch (STAGE-0-NOTES §21's 308px shelf). A CMS count above it is capped (§134). */
export const MAX_SPINES = 11;

export interface NewsRow {
  headlineKey: CopyKey;
  date: string;
  /** Absent once the route gate withholds it: the row stays, unlinked. */
  href?: string;
  /** Optional because a CMS row can arrive without a usable image. The row then
   *  keeps its image box, empty — never a borrowed or placeholder photo. */
  thumbnail?: MediaAsset;
}

interface Base {
  /** Stable React key and future CMS id. */
  id: string;
}

/** A self-hosted clip a tile plays in place, with the tile's own image as the
 *  still behind it. Not an embed: nothing is fetched from a third party, so there is no consent surface and no player
 *  chrome to fight. */
export interface HomeVideo {
  src: string;
  title: string;
}

export type HomeTile =
  // One key per line: the CMS sends the statement a block per line (§181).
  | (Base & { kind: "statement"; lineKeys: CopyKey[] })
  // `media` is the still; LIVE has none when the CMS sends none (§127).
  | (Base & { kind: "hero"; media?: MediaAsset; video?: HomeVideo })
  | (Base & {
      kind: "linkList";
      headingKey?: CopyKey;
      overlineKey?: CopyKey;
      links: HomeLink[];
      gradient?: boolean;
    })
  | (Base & { kind: "calendar"; overlineKey: CopyKey; rows: CalendarRow[]; cta?: HomeCta })
  | (Base & { kind: "news"; overlineKey: CopyKey; rows: NewsRow[]; cta?: HomeCta })
  | (Base & { kind: "feature"; serifKey: CopyKey; subKey?: CopyKey; cta?: HomeCta })
  | (Base & {
      kind: "portrait";
      overlineKey?: CopyKey;
      photo: MediaAsset;
      nameKey: CopyKey;
      bioKey?: CopyKey;
      /** Craft bed behind the portrait: the shared motif on the left, and the
       *  named bandhani scatter on the right. Both portrait tiles carry one in
       *  the design, but the two scatters differ — Pride's is denser and on a
       *  different three colours. */
      bed?: "alumni" | "pride";
      /** Where the tile goes. With one set the name becomes the link, the whole
       *  tile becomes its target, and the overline and rule take the hover
       *  colours. No arrow on hover; one at rest only where nothing hovers
       *  (STAGE-0-NOTES §156, §157). Without one the tile is a static
       *  portrait: no link and no hover. */
      href?: string;
    })
  | (Base & { kind: "pattern"; seed?: number })
  | (Base & {
      kind: "mediaCard";
      media?: MediaAsset;
      surface?: "media" | "inverse";
      overlineKey?: CopyKey;
      titleKey: CopyKey;
      date?: string;
      labelPlacement?: "overlay" | "below";
      /** Campuses curves its right edge into a half-round arch. */
      shape?: "arch";
      bylineKey?: CopyKey;
      bylineAvatar?: MediaAsset;
      href?: string;
      /** `href` is another site's: the card opens it in a new tab (§192). */
      external?: boolean;
      /** Turns the card into the two-faced workshop card (Figma 257:12880).
       *  Its presence is what adds the hover arrows and the flip; a media card
       *  without it is unchanged. The `cta` is the SAME destination the front's
       *  arrow points at — one event, named once. */
      flip?: { bodyKey: CopyKey; cta?: HomeCta };
    })
  | (Base & {
      kind: "quote";
      quoteKey: CopyKey;
      avatar?: MediaAsset;
      /** Names the speaker, so it stays when its route is withheld — as text. */
      attribution: Omit<HomeCta, "href"> & { href?: string };
    })
  | (Base & {
      kind: "roster";
      headingKey: CopyKey;
      bodyKey?: CopyKey;
      avatars: MediaAsset[];
      cta?: HomeCta;
    })
  | (Base & {
      kind: "spine";
      headingKey: CopyKey;
      /** The set the shelf draws from. In LIVE, KMC's "Books List" (§134). */
      books: SpineBook[];
      /** How many spines show: the first `count` in the server HTML, then a
       *  random `count` of `books` once the page runs (SpineShelf). */
      count: number;
      href?: string;
    });

const img = (file: string, alt: string, w = 800, h = 800) =>
  mediaAsset(`/home/${file}`, alt, w, h);

// Bento grid tiles ordered row by row, left to right.
// Only the hero spans 2 columns; everything else is one square cell.
export const HOME_TILES: HomeTile[] = [
  // ── row 1 ──────────────────────────────────────────────────────────────
  { id: "statement", kind: "statement", lineKeys: ["statement"] },
  {
    id: "hero",
    kind: "hero",
    media: img("hero-forest.jpg", "Sunlight through trees at an NID campus.", 1400, 660),
    video: {
      src: "/home/nid-film.mp4",
      title:
        "NID FILM — Introduction film about the National Institute of Design, Ahmedabad",
    },
  },
  {
    id: "study",
    kind: "linkList",
    headingKey: "study.heading",
    gradient: true,
    links: [
      { labelKey: "study.bdes", metaKey: "study.bdesMeta", href: "/programmes/bdes" },
      { labelKey: "study.mdes", metaKey: "study.mdesMeta", href: "/programmes/mdes" },
      { labelKey: "study.phd", metaKey: "study.phdMeta", href: "/programmes/phd" },
      { labelKey: "study.fdp", metaKey: "study.fdpMeta", href: "/programmes/fdp" },
    ],
  },
  // ── row 2 ──────────────────────────────────────────────────────────────
  {
    id: "academic",
    kind: "calendar",
    overlineKey: "academic.overline",
    // The list /study shows too (academic-calendar.ts), under its Academic
    // Notifications section — so the CTA goes there. Not /study/notifications:
    // that page lists the notification PDFs, not these rows (§76).
    // TODO(designer): the board labels this CTA "All events".
    // A row has no page of its own, so each lands on that list (§121): without
    // a link a row had no hover, and the 1 Dec review read it as broken.
    rows: ACADEMIC_CALENDAR.map(({ title, date }) => ({
      label: title,
      date,
      href: `/study#${ACADEMIC_CALENDAR_ANCHOR}`,
    })),
    cta: { labelKey: "cta.academicNotifications", href: "/study" },
  },
  {
    id: "news",
    kind: "news",
    overlineKey: "news.overline",
    rows: [
      {
        headlineKey: "news.r1",
        date: "July 23 2026",
        href: "/news/artisans-honoured",
        thumbnail: img("news-1.jpg", "Artisans at the ceremony.", 200, 200),
      },
      {
        headlineKey: "news.r2",
        date: "July 23 2026",
        href: "/news/incubation-centre",
        thumbnail: img("news-2.jpg", "The new innovation centre.", 200, 200),
      },
      {
        headlineKey: "news.r3",
        date: "July 23 2026",
        href: "/news/kmc-membership",
        thumbnail: img("news-3.jpg", "Inside the Knowledge Management Centre.", 200, 200),
      },
    ],
    cta: { labelKey: "cta.allNews", href: "/about/news-events" },
  },
  {
    id: "national-importance",
    kind: "feature",
    serifKey: "nationalImportance.serif",
    subKey: "nationalImportance.sub",
    cta: { labelKey: "cta.readAct", href: "/regulatory/nid-act" },
  },
  {
    id: "alumni",
    kind: "portrait",
    overlineKey: "alumni.overline",
    photo: img("alumni-keshavan.jpg", "Portrait of Sujata Keshavan.", 400, 400),
    nameKey: "alumni.name",
    bioKey: "alumni.bio",
    bed: "alumni",
    // The overline names the destination: /people/alumni is "Notable Alumni" in
    // sitemap.json and in the main menu.
    href: "/people/alumni",
  },
  // ── row 3 ──────────────────────────────────────────────────────────────
  { id: "pattern-3", kind: "pattern", seed: 3 },
  {
    id: "drawing-dialogues",
    kind: "mediaCard",
    media: img("workshop-drawing.jpg", "Ink drawing on deep blue.", 700, 700),
    overlineKey: "drawing.overline",
    titleKey: "drawing.title",
    date: "Oct 30 & 31 2026",
    labelPlacement: "below",
    href: "/about/news-events/drawing-dialogues",
    flip: {
      bodyKey: "drawing.body",
      cta: { labelKey: "cta.eventLink", href: "/about/news-events/drawing-dialogues" },
    },
  },
  {
    id: "pride",
    kind: "portrait",
    overlineKey: "pride.overline",
    photo: img("pride-murthy.jpg", "Portrait of Ms. Lakshmi Murthy.", 400, 400),
    nameKey: "pride.name",
    bioKey: "pride.bio",
    bed: "pride",
    // As with the alumni tile, the overline names the destination:
    // /people/pride-of-nid is "Pride of NID" in sitemap.json. It had no href
    // while that route was unbuilt, which is what STAGE-0-NOTES §48 recorded;
    // the route exists, so the tile opens on hover like its twin.
    href: "/people/pride-of-nid",
  },
  {
    id: "campuses",
    kind: "mediaCard",
    media: img("campuses.jpg", "The NID campus courtyard.", 700, 700),
    titleKey: "campuses.title",
    labelPlacement: "overlay",
    shape: "arch",
    // /about/campuses, not /campuses — the latter is in neither sitemap.json
    // nor the main menu, so the tile pointed at nothing.
    href: "/about/campuses",
  },
  // ── row 4 ──────────────────────────────────────────────────────────────
  {
    id: "shifting-paradigms",
    kind: "mediaCard",
    media: img("shifting-paradigms.jpg", "Shifting Paradigms — call for papers.", 700, 700),
    overlineKey: "callForPapers.overline",
    titleKey: "callForPapers.title",
    date: "Feb 23 – 25 2027",
    labelPlacement: "below",
    href: "/about/news-events/shifting-paradigms",
    flip: {
      bodyKey: "callForPapers.body",
      cta: { labelKey: "cta.eventLink", href: "/about/news-events/shifting-paradigms" },
    },
  },
  {
    id: "director",
    kind: "quote",
    quoteKey: "director.quote",
    avatar: img("director.jpg", "Portrait of the Director.", 200, 200),
    attribution: { labelKey: "cta.directorsNote", href: "/about/directors-message" },
  },
  { id: "pattern-1", kind: "pattern", seed: 1 },
  {
    id: "faculty",
    kind: "roster",
    headingKey: "faculty.heading",
    bodyKey: "faculty.body",
    avatars: [
      img("faculty-1.jpg", "Faculty portrait.", 160, 160),
      img("faculty-2.jpg", "Faculty portrait.", 160, 160),
      img("faculty-3.jpg", "Faculty portrait.", 160, 160),
      img("faculty-4.jpg", "Faculty portrait.", 160, 160),
      img("faculty-5.jpg", "Faculty portrait.", 160, 160),
      img("faculty-6.jpg", "Faculty portrait.", 160, 160),
    ],
    cta: { labelKey: "cta.learnMore", href: "/about/history" },
  },
  // ── row 5 ──────────────────────────────────────────────────────────────
  {
    id: "research",
    kind: "mediaCard",
    media: img("research.jpg", "Stacked NID publications.", 700, 700),
    titleKey: "research.title",
    labelPlacement: "overlay",
    href: "/research",
  },
  { id: "pattern-2", kind: "pattern", seed: 2 },
  {
    id: "young-designers",
    kind: "mediaCard",
    media: img("young-designers.jpg", "A hybrid business board game.", 700, 700),
    overlineKey: "youngDesigners.overline",
    titleKey: "youngDesigners.title",
    bylineKey: "youngDesigners.byline",
    bylineAvatar: img("young-designer-yadav.jpg", "Portrait of Manish Yadav.", 120, 120),
    labelPlacement: "below",
    // The Young Designers microsite, which is what the overline says; this site
    // has no page for it (§192). There is no per-project address.
    href: YOUNG_DESIGNERS_URL,
    external: true,
  },
  {
    id: "kmc",
    kind: "spine",
    headingKey: "kmc.heading",
    href: KMC.landing,
    // The board's eleven titles, for a build with no CMS (FIXTURE, or a KMC
    // document that did not arrive in `next dev`). In LIVE getHome replaces the
    // set with KMC's "Books List" and the count with "Recommended Books"' size
    // (§134); these never stand beside CMS books. The slugs are made up, stable
    // React keys. With no more books than `count` the shelf does not shuffle.
    books: [
      { slug: "static-the-india-report", title: "The India Report" },
      { slug: "static-design-of-the-indian-subcontinent", title: "Design of the Indian Subcontinent" },
      { slug: "static-designing-design", title: "Designing Design" },
      { slug: "static-a-pattern-language", title: "A Pattern Language" },
      { slug: "static-visual-thinking", title: "Visual Thinking" },
      { slug: "static-hand-made-in-india", title: "Hand Made in India" },
      { slug: "static-design-a-primer", title: "Design - A Primer" },
      { slug: "static-the-vision-of-the-past", title: "The Vision of the Past," },
      { slug: "static-design-as-art", title: "Design as Art" },
      { slug: "static-film-as-art", title: "Film as Art" },
      { slug: "static-thoughtless-acts", title: "Thoughtless Acts?" },
    ],
    count: MAX_SPINES,
  },
];
