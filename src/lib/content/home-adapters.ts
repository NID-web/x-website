// What the CMS can feed on Home, one pure function per unit: an API section
// (the home document's hero and film), a content-items list (the news rows,
// §88; the portraits and the academic calendar, §138; the two workshop cards,
// §141), or another page's document (the KMC shelf, §134; the Director's
// quote, §138; Research & Publications and Campuses, §141) in, the tile's
// content and copy out — or the reason the tile is not drawn, or the reason
// to keep the static one. A tile the CMS learns to serve is a new function
// here and its request in getHome.
//
// API strings reach tiles through synthetic `api.*` copy keys, which HomeGrid's
// translator resolves before next-intl ever sees them — the tiles keep taking
// keys, exactly as they do for messages/en.json. That indirection is why the
// tile components have not changed across three shapes of this API.
import { matchTitle } from "@/lib/content/match-titles";
import { MAX_SPINES, type CopyKey, type HomeTile, type HomeVideo, type NewsRow, type SpineBook } from "@/lib/home-content";
import { ACADEMIC_CALENDAR_ANCHOR, calendarFromItems } from "@/lib/content/academic-calendar";
import type { MediaAsset } from "@/lib/content-model";
import type { CardRef, PublicContentResponse, Section } from "@/lib/api/types";
import { mediaHosts, toMediaAsset } from "@/lib/api/media";
import { formatArchiveDate, plainText } from "@/lib/content/format";
import { itemPath, pathOfCmsSlug } from "@/lib/content/pages";
import { externalOfCmsSlug } from "@/lib/external-sites";

export type Copy = Record<CopyKey, string>;

export type AdapterResult =
  | { tile: HomeTile; copy: Copy; notes: string[] }
  | { keep: string };

type Tile<K extends HomeTile["kind"]> = Extract<HomeTile, { kind: K }>;

/** A tile one CMS source fills (§138). `omit`: the source arrived with nothing
 *  to show, and the tile is not drawn — never the static tile beside CMS
 *  state (§127), as the hero with neither still nor film. */
export type TileFill<K extends HomeTile["kind"]> =
  | { tile: Tile<K>; copy: Copy; notes: string[] }
  | { omit: string };

// The tile is display type, squared at laptop and up, and holds six lines.
// Measured at 1024/1100/1280/1440: a 60-character sentence fills six exactly;
// 64 already wraps to seven at 1280, and a 71-character one is seven
// everywhere — the tile does not clip, it grows (350px tall on a 309px column at
// 1024) and drags the hero's row with it. The boards' copy is 55. Over the limit
// the static line stays: truncating an editor's sentence is worse than not
// showing it.
//
// The limit is the tile's, so it is the whole statement's: the CMS sends one
// TEXT block per line (STAGE-0-NOTES §181), and a per-block 60 would let four
// 60-character lines through. Counted on the blocks joined by a space, which
// is how the boards' 55 was counted.
export const STATEMENT_MAX = 60;

// The tile's six lines, as blocks: every block starts a line, so a seventh
// overflows however short (seven one-word blocks, 43 characters, were seven
// lines at all four widths, §181). Six with one that wraps still get through.
export const STATEMENT_MAX_BLOCKS = 6;

const NEWS_ROWS = 3;

/** Lowercased, punctuation and whitespace collapsed: "NID  Film", "NID-Film"
 *  and "nid film" are one title; a reworded one is not, and says so in the log. */
export const normaliseTitle = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Copy keys are namespaced by section id (or a unit's own name), so two
 *  sources can never collide. */
function bag(id: number | string) {
  const copy: Copy = {};
  const put = (field: string, value: string): CopyKey => {
    const key = `api.${id}.${field}`;
    copy[key] = value;
    return key;
  };
  return { copy, put };
}

const blocksOf = (section: Section, type: string) =>
  (section.blocks ?? []).filter((b) => b.blockType === type);

/** Home's position statement: every non-empty TEXT block, in the CMS's order,
 *  one line each (§181). */
export function statementAdapter(section: Section, tile: Tile<"statement">): AdapterResult {
  const lines = blocksOf(section, "TEXT")
    .map((b) => (b.text ? plainText(b.text).text : ""))
    .filter(Boolean);
  if (!lines.length) return { keep: "no TEXT block" };
  if (lines.length > STATEMENT_MAX_BLOCKS) {
    return { keep: `${lines.length} blocks, max ${STATEMENT_MAX_BLOCKS}` };
  }
  const long = lines.find((line) => line.length > STATEMENT_MAX);
  if (long) return { keep: `a block is ${long.length} chars, max ${STATEMENT_MAX}` };
  const length = lines.join(" ").length;
  if (length > STATEMENT_MAX) {
    return { keep: `${lines.length} blocks are ${length} chars, max ${STATEMENT_MAX}` };
  }
  const { copy, put } = bag(section.id);
  return {
    tile: { ...tile, lineKeys: lines.map((line, i) => put(`line.${i}`, line)) },
    copy,
    notes: [`${lines.length} ${lines.length === 1 ? "block" : "blocks"}, ${length} chars`],
  };
}

// The National Importance disc (§213): a serif lockup, one word a line, a line
// under it and a button, centred in a circle. §141 measured what breaks it: a
// six-word lockup with a 129-character line ran past the disc, and at 1024 the
// tile grew oval and dragged row 2 with it. Measured 23 Dec 2026 in the tile's
// own markup at 390, 1024, 1280 and 1440, a line "fits" when the disc stays
// square and no corner of any text line, or of the button's box with its
// underline, reaches the circle. The limits hold all at once: five words with a
// 16-character word on the top and bottom lines, every line up to 90
// characters, and a 22-character button leave 4.6px at the tightest width (the
// board's strings leave 36). Alone each goes further (seven words; a 24-letter
// word; a 185-character line), but together they do not: six words leave room
// for a 45-character line; a 100-character line, 3.5px; 110 with a 22-character
// button runs past the edge; a 25-character button breaks five words. Counted
// by String.length, so a Hindi line counts its vowel signs and is never under-
// counted. Over any of them the static tile stays, as the statement's does: a
// cut-off word in a circle is worse than not showing the editor's.
export const FEATURE_SERIF_MAX_WORDS = 5;
/** The longest word of the lockup, in characters: a word is never broken. */
export const FEATURE_SERIF_MAX_WORD = 16;
export const FEATURE_SUB_MAX = 90;
export const FEATURE_CTA_MAX = 22;

/** The National Importance disc from Home's "National Importance" section
 *  (§213): the first TEXT block is the serif lockup, the second the line under
 *  it, the first LINK block the button (its label, and its page's route or its
 *  address). A part with no block is not drawn, and no static text stands in;
 *  with no lockup the tile is not drawn. */
export function featureFrom(section: Section, tile: Tile<"feature">): TileFill<"feature"> | { keep: string } {
  const [serif, sub] = blocksOf(section, "TEXT").map((b) => (b.text ? plainText(b.text).text.trim() : ""));
  if (!serif) return { omit: "no lockup (first TEXT block)" };
  const words = serif.split(/\s+/);
  if (words.length > FEATURE_SERIF_MAX_WORDS) {
    return { keep: `lockup is ${words.length} words, max ${FEATURE_SERIF_MAX_WORDS}` };
  }
  const longest = words.reduce((a, w) => (w.length > a.length ? w : a));
  if (longest.length > FEATURE_SERIF_MAX_WORD) {
    return { keep: `lockup word "${longest}" is ${longest.length} chars, max ${FEATURE_SERIF_MAX_WORD}` };
  }
  if (sub && sub.length > FEATURE_SUB_MAX) return { keep: `line is ${sub.length} chars, max ${FEATURE_SUB_MAX}` };

  const notes: string[] = [];
  let cta: { label: string; href: string; external?: boolean } | undefined;
  const link = (section.blocks ?? []).find((b) => (b.blockType as string) === "LINK");
  if (!sub) notes.push("no line (second TEXT block)");
  if (!link) notes.push("no button (no LINK block)");
  else {
    // LINK is served but not in types.ts's block union (§59), so read loosely.
    const url = (link as unknown as { url?: unknown }).url;
    const slug = link.referencedItem?.slug;
    const label = link.text?.trim();
    const external = typeof url === "string" && /^https?:\/\//.test(url) ? url : slug ? externalOfCmsSlug(slug) : undefined;
    const href = external ?? (slug ? pathOfCmsSlug(slug) : undefined);
    if (!label) notes.push("no button (LINK has no label)");
    else if (label.length > FEATURE_CTA_MAX) return { keep: `button is ${label.length} chars, max ${FEATURE_CTA_MAX}` };
    else if (!href) notes.push(`no button (${slug ? `${slug} has no route` : "LINK links nothing"})`);
    else cta = { label, href, ...(external ? { external: true } : {}) };
  }

  const { copy, put } = bag(section.id);
  const filled: Tile<"feature"> = { id: tile.id, kind: "feature", serifKey: put("serif", serif) };
  if (sub) filled.subKey = put("sub", sub);
  if (cta) filled.cta = { labelKey: put("cta", cta.label), href: cta.href, ...(cta.external ? { external: true } : {}) };
  return {
    tile: filled,
    copy,
    notes: [sub ? `${words.length} words, line ${sub.length} chars` : `${words.length} words`, ...notes],
  };
}

/** The editors' own placeholder in a fact nobody has filled in yet. */
const UNFILLED = /^content needs? to be/i;

/** A "Study at NID" row before its line: the name, and the programme it opens. */
export type StudyRow = { slug: string; label: string; href: string };

/** "Study at NID" from Home's own section of that title (§202): its LINK
 *  blocks, in CMS order, so NID names the rows on the tile ("M.Des") while the
 *  programme pages, the Programmes list and the menu keep the full titles. The
 *  block's `text` is the name and its `referencedItem` the page. A block with
 *  no label, or whose page has no route, is skipped with a note: never an
 *  empty row. */
export function studyRowsFromSection(section: Section): { rows: StudyRow[]; notes: string[] } {
  const rows: StudyRow[] = [];
  const notes: string[] = [];
  for (const [i, b] of (section.blocks ?? []).entries()) {
    if ((b.blockType as string) !== "LINK") continue;
    const label = b.text?.trim();
    const slug = b.referencedItem?.slug;
    const href = slug ? pathOfCmsSlug(slug) : undefined;
    if (!label) notes.push(`block ${i + 1} has no label`);
    else if (!slug) notes.push(`"${label}" links no page`);
    else if (!href) notes.push(`${slug} has no route`);
    else rows.push({ slug, label, href });
  }
  return { rows, notes };
}

/** "Study at NID" when Home has no usable section of that title (§197): the
 *  degree programmes of the Programmes page's own list, in its order, under
 *  their record titles. Its other cards (Faculty Development, Industry &
 *  Online…) are static pages, not degrees. */
export function studyRowsFromProgrammes(programmes: PublicContentResponse): { rows: StudyRow[]; notes: string[] } {
  const rows: StudyRow[] = [];
  const notes: string[] = [];
  const items = programmes.sections
    .filter((s) => s.type === "STRUCTURED")
    .flatMap((s) => s.items ?? [])
    .filter((item) => item.contentType.key === "programme" && item.title.trim());
  for (const item of items) {
    const href = pathOfCmsSlug(item.slug);
    if (href) rows.push({ slug: item.slug, label: item.title, href });
    else notes.push(`${item.slug} has no route`);
  }
  return { rows, notes };
}

/** The tile from its rows (§197, §202). Under each name, the values of its
 *  programme record's first two facts (Duration, Campus): a fact still holding
 *  the editors' placeholder is left out, and the line with it when neither is
 *  filled. */
export function studyFrom(
  rows: readonly StudyRow[],
  records: ReadonlyMap<string, PublicContentResponse>,
  tile: Tile<"linkList">,
  notes: readonly string[],
): TileFill<"linkList"> {
  if (!rows.length) return { omit: ["no programme to show", ...notes].join("; ") };
  const { copy, put } = bag(tile.id);
  const links = rows.map(({ slug, label, href }, i) => {
    const meta = (records.get(slug)?.facts ?? [])
      .slice(0, 2)
      .map((fact) => fact.value.trim())
      .filter((value) => value && !UNFILLED.test(value))
      .join(" · ");
    // Keyed by position too: a section may link one programme twice.
    return { labelKey: put(`${i}.${slug}.title`, label), href, ...(meta ? { metaKey: put(`${i}.${slug}.meta`, meta) } : {}) };
  });
  return { tile: { ...tile, links }, copy, notes: [`${links.length} programmes`, ...notes] };
}

/** Home's news rows from the content-items lists, not the home document: since
 *  7 Oct 2026 that document carries only its own static content, and structured
 *  content comes from /public/content-items (STAGE-0-NOTES §88). The backend's
 *  recipe: the featured news, in the API's order (newest first), topped up to
 *  NEWS_ROWS with the newest non-featured news. A row is offered only when its
 *  article page is built, so every row links — the archive's rule — and one
 *  story is one row (same-story records resolve to one path). Never a static
 *  row: with fewer items the tile shows what exists. Selection is editorial,
 *  display order is by date: the rows chosen are shown newest first, so a
 *  featured item never sits above a newer one (§88). */
export function newsFromItems(
  featured: CardRef[],
  latest: CardRef[],
  tile: Tile<"news">,
  locale: string,
  built: (path: string) => boolean,
): { tile: Tile<"news">; copy: Copy; notes: string[] } {
  const { copy, put } = bag("news");
  const notes: string[] = [];
  const picked: Array<{ item: CardRef & { publishedAt: string }; href: string }> = [];
  const taken = new Set<string>();
  const counts = { featured: 0, latest: 0 };
  const newest = [...latest].sort((a, b) => Date.parse(b.publishedAt ?? "") - Date.parse(a.publishedAt ?? ""));
  for (const [from, items] of [["featured", featured], ["latest", newest]] as const) {
    for (const item of items) {
      if (picked.length === NEWS_ROWS) break;
      // TODO(review): backend — a seed timestamp (convocation-2026's 21 Sep)
      // renders as sent; only a missing or unparseable date drops a row.
      if (!item.publishedAt || Number.isNaN(Date.parse(item.publishedAt))) {
        notes.push(`${item.slug}: no publishedAt, row dropped`);
        continue;
      }
      const href = itemPath(item.slug);
      if (taken.has(href)) continue;
      if (!built(href)) {
        notes.push(`${item.slug}: no article page, row dropped`);
        continue;
      }
      taken.add(href);
      picked.push({ item: { ...item, publishedAt: item.publishedAt }, href });
      counts[from]++;
    }
  }
  const rows: NewsRow[] = picked
    .sort((a, b) => Date.parse(b.item.publishedAt) - Date.parse(a.item.publishedAt))
    .map(({ item, href }) => {
      // Decorative: the headline beside it says everything the photo would, so
      // "" is the right alt and a null altText is not a gap. A rejected
      // thumbnail leaves the row's image box empty — it never borrows a static
      // row's photo, which would show one story's picture beside another's.
      const thumb = toMediaAsset(item.thumbnail, { decorative: true });
      if ("rejected" in thumb) notes.push(`${item.slug} thumbnail: ${thumb.rejected}`);
      return {
        headlineKey: put(`headline.${item.id}`, item.title),
        date: formatArchiveDate(item.publishedAt, locale),
        href,
        ...("asset" in thumb ? { thumbnail: thumb.asset } : {}),
      };
    });
  notes.unshift(`featured ${counts.featured} + latest ${counts.latest}`);
  if (rows.length < NEWS_ROWS) notes.push(`${rows.length} of ${NEWS_ROWS} rows`);
  // The overline and "All news" are the static tile's.
  return { tile: { ...tile, rows }, copy, notes };
}

/** The film is a VIDEO block in its own SPECIFIC section. It is not an image,
 *  so toMediaAsset's alt rules do not apply — its accessible name is the play
 *  button's label, built from `title` — but it goes through the same host
 *  allowlist, or next/image and <video> would trust different origins. */
export function filmFrom(section: Section, fallbackTitle: string): HomeVideo | { keep: string } {
  const media = blocksOf(section, "VIDEO")[0]?.media;
  if (!media) return { keep: "no VIDEO block" };
  let url: URL;
  try {
    url = new URL(media.url);
  } catch {
    return { keep: `unparseable url ${media.url}` };
  }
  if (!mediaHosts().includes(url.host)) return { keep: `host ${url.host}` };
  if (!media.mimeType?.startsWith("video/")) return { keep: `mimeType ${media.mimeType}` };
  return {
    src: url.href,
    title: media.altText?.trim() || media.title?.trim() || fallbackTitle,
  };
}

/** `hero[0]` is the still. A hero has no card, so there is no honest alt to
 *  fall back to: the document's own title ("NID Home") describes the PAGE, not
 *  the photograph, and announcing a forest as "NID Home" is worse than keeping
 *  the static still whose alt is right. */
export function heroStill(api: PublicContentResponse): { media: MediaAsset } | { keep: string } {
  const still = toMediaAsset(api.hero[0]);
  return "rejected" in still ? { keep: still.rejected } : { media: still.asset };
}

/** The KMC tile's shelf from the KMC page's document (§134). Two STRUCTURED
 *  `book` sections, found by title: "Books List", every book in KMC order, is
 *  the set the browser picks from; "Recommended Books" (DYNAMIC, `sort=random`)
 *  gives only its size, the count the editors set in the CMS. Its items are not
 *  shown: the cache freezes a server-side random pick until the next refresh,
 *  which is why the pick happens in the browser (SpineShelf).
 *
 *  Without "Books List" the Recommended items are the set; without
 *  "Recommended Books" the count is what fits. Neither, or no books, is an
 *  empty shelf — never the static titles beside CMS state (§127). Only slug
 *  and title go on: the set is serialised into the page for the client. */
export function kmcBooksFrom(sections: Section[]): { books: SpineBook[]; count: number; notes: string[] } {
  const find = (title: string) =>
    sections.find(
      (s) =>
        s.type === "STRUCTURED" &&
        s.structuredContentType?.key === "book" &&
        normaliseTitle(matchTitle(s)) === normaliseTitle(title),
    );
  const list = find("Books List");
  const recommended = find("Recommended Books");
  const source = list ?? recommended;
  const notes: string[] = [];

  const books: SpineBook[] = [];
  const seen = new Set<string>();
  let dropped = 0;
  for (const item of source?.items ?? []) {
    const title = item.title.trim();
    if (!title || seen.has(item.slug)) {
      dropped++;
      continue;
    }
    seen.add(item.slug);
    books.push({ slug: item.slug, title });
  }

  const asked = recommended ? (recommended.items?.length ?? 0) : MAX_SPINES;
  const count = Math.min(asked, MAX_SPINES);

  if (!source) notes.push('no "Books List" or "Recommended Books", empty shelf');
  else if (!list) notes.push('no "Books List", set from "Recommended Books"');
  if (list && !recommended) notes.push(`no "Recommended Books", count ${MAX_SPINES}`);
  if (asked > MAX_SPINES) notes.push(`count ${asked} capped at ${MAX_SPINES}`);
  if (dropped) notes.push(`${dropped} dropped (blank title or repeated slug)`);
  if (source && !books.length) notes.push("no books, empty shelf");
  else if (source && !count) notes.push("count 0, empty shelf");
  return { books, count, notes: [`set ${books.length}, count ${count}`, ...notes] };
}

/** A portrait tile (Notable Alumni, Pride of NID) from the first record of
 *  its person list (§138): name the card's `title`, bio its `heroText`, photo
 *  its `thumbnail`, all as sent — no honorific added, nothing truncated. The
 *  photo needs its own alt text, as the hero's still does: a person's name is
 *  not a description of the photograph. With no record, or a photo media.ts
 *  refuses, the tile is not drawn. The overline, link and bed are the static
 *  tile's (front-end structure). Whether the photo serves is getHome's check. */
export function portraitFrom(items: readonly CardRef[], tile: Tile<"portrait">): TileFill<"portrait"> {
  const item = items[0];
  if (!item) return { omit: "empty list" };
  if (!item.title.trim()) return { omit: `${item.slug}: no title` };
  const photo = toMediaAsset(item.thumbnail);
  if ("rejected" in photo) return { omit: `${item.slug} photo: ${photo.rejected}` };
  const { copy, put } = bag(tile.id);
  const bio = item.heroText?.trim() ? item.heroText : undefined;
  // The static bio never stands under the CMS's name.
  const next: Tile<"portrait"> = { ...tile, photo: photo.asset, nameKey: put("name", item.title) };
  if (bio) next.bioKey = put("bio", bio);
  else delete next.bioKey;
  return {
    tile: next,
    copy,
    notes: [item.slug, ...(bio ? [] : ["no heroText, no bio"]), ...photo.notes],
  };
}

/** The academic calendar tile's rows from the featured academic-calendar list
 *  (§138, academic-calendar.ts), in the API's order. Every row lands on
 *  /study's list, as the static rows do; the overline and CTA are the static
 *  tile's. No rows, no tile. */
export function academicFrom(items: readonly CardRef[], tile: Tile<"calendar">): TileFill<"calendar"> {
  const { entries, notes } = calendarFromItems(items);
  if (!entries.length) return { omit: notes.length ? `no usable rows (${notes.join("; ")})` : "empty list" };
  return {
    tile: {
      ...tile,
      rows: entries.map(({ title, date }) => ({ label: title, date, href: `/study#${ACADEMIC_CALENDAR_ANCHOR}` })),
    },
    copy: {},
    notes: [`${entries.length} rows`, ...notes],
  };
}

/** The Director's quote from the /about/directors-message document (§138):
 *  the quote its `heroText` as sent (the tile draws no quote glyphs of its
 *  own, so the marks are the editor's), the avatar its `thumbnail`. No
 *  heroText, no tile. A refused avatar leaves the quote without one — the
 *  avatar is optional in the tile, and never the static photo. The
 *  attribution and its link are the static tile's. */
export function directorFrom(api: PublicContentResponse, tile: Tile<"quote">): TileFill<"quote"> {
  const quote = api.heroText?.trim() ? api.heroText : "";
  if (!quote) return { omit: "no heroText" };
  const { copy, put } = bag("director");
  const avatar = toMediaAsset(api.thumbnail);
  const next: Tile<"quote"> = { ...tile, quoteKey: put("quote", quote) };
  if ("asset" in avatar) next.avatar = avatar.asset;
  else delete next.avatar;
  return {
    tile: next,
    copy,
    notes: "rejected" in avatar ? [`avatar: ${avatar.rejected}`] : avatar.notes,
  };
}

/** A media card that is a page's own card (§141): Research & Publications and
 *  Campuses read the document of the page they link to. Title its `title`,
 *  photo its `thumbnail`, as sent. The photo is the card — an overlay card has
 *  no designed state without one — so a refused photo means no tile. The href,
 *  placement and arch are the static tile's. Whether the photo serves is
 *  getHome's check. */
export function pageCardFrom(api: PublicContentResponse, tile: Tile<"mediaCard">): TileFill<"mediaCard"> {
  const title = api.title?.trim() ? api.title : "";
  if (!title) return { omit: "no title" };
  const photo = toMediaAsset(api.thumbnail);
  if ("rejected" in photo) return { omit: `photo: ${photo.rejected}` };
  const { copy, put } = bag(tile.id);
  return { tile: { ...tile, media: photo.asset, titleKey: put("title", title) }, copy, notes: photo.notes };
}

/** A workshop card (the two flip cards) from its place in the featured
 *  workshop list (§141): the first card is the first record, in the API's
 *  order. Title `title`, flip body `heroText`, photo `thumbnail`, overline the
 *  type's `displayName`, all as sent; the card and its flip CTA both link the
 *  record's article. No date: a workshop record has no `eventDates` (asked of
 *  the backend), and the board's date never stands under a CMS title. No
 *  record, or a refused photo, means no tile. With no heroText the card does
 *  not turn over, rather than show the static body under the CMS's title. */
export function workshopCardFrom(item: CardRef | undefined, tile: Tile<"mediaCard">): TileFill<"mediaCard"> {
  if (!item) return { omit: "no record at its place in the list" };
  if (!item.title.trim()) return { omit: `${item.slug}: no title` };
  const photo = toMediaAsset(item.thumbnail);
  if ("rejected" in photo) return { omit: `${item.slug} photo: ${photo.rejected}` };
  const { copy, put } = bag(tile.id);
  const href = itemPath(item.slug);
  const next: Tile<"mediaCard"> = { ...tile, media: photo.asset, titleKey: put("title", item.title), href };
  delete next.date;
  if (item.contentType.displayName.trim()) next.overlineKey = put("overline", item.contentType.displayName);
  else delete next.overlineKey;
  const body = item.heroText?.trim() ? item.heroText : undefined;
  if (body) next.flip = { bodyKey: put("body", body), ...(tile.flip?.cta ? { cta: { ...tile.flip.cta, href } } : {}) };
  else delete next.flip;
  return { tile: next, copy, notes: [item.slug, ...(body ? [] : ["no heroText, no flip"]), ...photo.notes] };
}
