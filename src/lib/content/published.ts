// Which CMS-owned pages are published (STAGE-0-NOTES §127). A page document
// that answers 404 is not published — the backend serves one only while it is
// PUBLISHED, not deleted and not expired — and one with no title cannot render
// its <h1>, so it is treated the same. Either way the page is a 404 (its
// page.tsx calls notFound()), nothing links it, the build summary lists it
// under UNPUBLISHED, and the build does not fail. No fixture stands in.
//
// The route gate is synchronous, so it has to know before any page gates a
// link: every loader that gates links awaits publishedIndex() first, as it
// awaits articleFeed() or labIndex(). FIXTURE: no request, everything published.
//
// Pages regenerate one at a time on the server (§133), and the index is what
// keeps them agreeing. It is ONE cached entry, tagged PUBLISHED_TAG, read by
// every page through the chrome, so every page's cached copy carries that tag.
// When the CMS reports a status change (published, unpublished, deleted,
// expired, renamed, retitled), the webhook revalidates the tag and every page
// regenerates on its next visit, withdrawing or restoring its links. Between
// webhooks the index refreshes after CMS_REVALIDATE_SECONDS like any entry.
//
// The documents inside are fetched through cmsFetchPage, nested in the index's
// cached load: Next then skips their cached copy, and their tags stay off the
// index (measured, §133). Were they on it, every page would carry every
// document's tag, and editing one page's body would regenerate the whole site.
// Refreshing the index re-asks for every CMS-owned document, about 40
// requests; at build they are the same requests the pages make, shared through
// the build memo and the build cache. A backend endpoint listing the published
// slugs would make it one request (DEVELOPER-MANUAL, backend asks).
import { routing } from "@/i18n/routing";
import { logDetail, report } from "@/lib/api/build-mode";
import { PUBLISHED_TAG, type CardIndex } from "@/lib/api/cms-tags";
import { NOT_PUBLISHED, cmsCached, cmsFetch, cmsFetchPage } from "@/lib/api/client";
import { isPublicContentResponse, type PublicContentResponse } from "@/lib/api/types";
import { registerUnpublished } from "@/lib/content/links";
import { PAGE_CONFIG } from "@/lib/content/page-config";
import { renderMemo } from "@/lib/content/render-memo";

/** The student awards gallery reads its own document (getAwards.ts), outside
 *  PAGE_CONFIG; it is CMS-owned all the same. */
export const STUDENT_AWARDS_PATH = "/about/student-awards";
export const STUDENT_AWARDS_SLUG = "student-awards";

/** The faculty directory's document (getFaculty.ts): not a page document (it
 *  renders /people/faculty's four views and every member page), but it holds
 *  every person's card, so the card index reads it too. */
export const FACULTY_SLUG = "faculty";

/** Route → the CMS document it renders, for every CMS-owned page. */
const CMS_PAGES: Record<string, string> = {
  ...Object.fromEntries(Object.entries(PAGE_CONFIG).map(([path, config]) => [path, config.slug])),
  [STUDENT_AWARDS_PATH]: STUDENT_AWARDS_SLUG,
};

export type PageDocument =
  | { api: PublicContentResponse }
  | { unpublished: "404" | "no title" }
  /** FIXTURE, or `next dev` with a CMS that did not answer (a LIVE build has
   *  already failed): the caller keeps its fixture. */
  | { api: null };

/** One CMS-owned document, as a page reads it: in the render's language unless
 *  `lang` names one. */
export async function pageDocument(slug: string, lang?: string): Promise<PageDocument> {
  const doc = await cmsFetchPage(`/public/content/${slug}`, isPublicContentResponse, lang);
  if (doc === NOT_PUBLISHED) return { unpublished: "404" };
  if (doc && !doc.title?.trim()) return { unpublished: "no title" };
  return { api: doc };
}

/** The cards a document holds: every record it shows as a card (a STRUCTURED
 *  list's items, a CONTENT_REFERENCE block's record, the cards in its typed
 *  `detail`, a campus's disciplines and labs) and the content types of its
 *  lists and cards. Not `parent` or `navigation`: a changed title reaches
 *  those with the timer (STAGE-0-NOTES §191). */
function cardsIn(doc: PublicContentResponse): CardIndex[number] {
  const cards = new Set<string>();
  const types = new Set<string>();
  const add = (card: { slug: string; contentType?: { key?: string } | null }) => {
    cards.add(card.slug);
    if (typeof card.contentType?.key === "string") types.add(card.contentType.key);
  };
  for (const section of doc.sections) {
    if (section.structuredContentType?.key) types.add(section.structuredContentType.key);
    for (const item of section.items ?? []) add(item);
    for (const block of section.blocks ?? []) if (block.referencedItem) add(block.referencedItem);
  }
  // `detail` is typed per template and unvalidated (types.ts); any object in it
  // with a slug and a content type is a card.
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(walk);
    if (typeof value !== "object" || value === null) return;
    const v = value as Record<string, unknown>;
    if (typeof v.slug === "string" && typeof v.contentType === "object" && v.contentType !== null) {
      add(v as { slug: string; contentType: { key?: string } });
    }
    Object.values(v).forEach(walk);
  };
  walk(doc.detail);
  return { doc: doc.slug, cards: [...cards], types: [...types] };
}

/** What the index stores: plain JSON, one cache entry. */
interface IndexEntry {
  /** [route, why it is not published] for every CMS-owned page that is not.
   *  An array, not a Map: it is stored in the cache as JSON. */
  unpublished: Array<[string, string]>;
  /** Which documents show which records: the webhook reads it (readCardIndex). */
  cards: CardIndex;
}

/** English only, whatever the page's language (§136): publication is per page,
 *  not per language, and a Hindi document with no Hindi text comes back in
 *  English, title included, so it 404s or lacks a title exactly when the English
 *  one does; and a card's slug is the same in both. The language is explicit
 *  because this runs inside a cmsCached load, where the render's root param
 *  cannot be read (lang.ts). */
async function loadIndex(): Promise<IndexEntry> {
  const entries = Object.entries(CMS_PAGES);
  const [docs, faculty] = await Promise.all([
    Promise.all(entries.map(([, slug]) => pageDocument(slug, routing.defaultLocale))),
    cmsFetch(`/public/content/${FACULTY_SLUG}`, isPublicContentResponse, routing.defaultLocale),
  ]);
  const unpublished: Array<[string, string]> = [];
  const cards: CardIndex = [];
  entries.forEach(([path, slug], i) => {
    const doc = docs[i]!;
    if ("unpublished" in doc) {
      unpublished.push([path, doc.unpublished]);
      report({ t: "unpublished", path, slug, reason: doc.unpublished });
    } else if (doc.api) cards.push(cardsIn(doc.api));
  });
  if (faculty) cards.push(cardsIn(faculty));
  if (unpublished.length) {
    logDetail(`[cms] not published, a 404 and linked from nowhere: ${unpublished.map(([p, why]) => `${p} (${why})`).join(", ")}`);
  }
  return { unpublished, cards };
}

const INDEX_KEY = ["published-index"];
const readIndex = () => cmsCached(INDEX_KEY, [PUBLISHED_TAG], loadIndex);
const index = renderMemo(async () => new Map((await readIndex()).unpublished));

/** Route → why it is not published, for every CMS-owned page that is not;
 *  registered with this render's route gate before it resolves. */
export async function publishedIndex(): Promise<ReadonlyMap<string, string>> {
  const unpublished = await index();
  registerUnpublished(unpublished.keys());
  return unpublished;
}

/** The card index, for the webhook (src/app/api/revalidate/route.ts): the
 *  stored entry, or null when it cannot be had within `ms`. A missing or
 *  expired entry would mean refetching every page document (~60 requests),
 *  which the webhook must not wait for: the load goes on in the background
 *  and fills the entry for the next event. */
export async function readCardIndex(ms: number): Promise<CardIndex | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), ms)));
  const read = readIndex().then(
    (entry) => entry.cards,
    (err: unknown) => {
      console.warn(`[cms] revalidate: card index unavailable (${err instanceof Error ? err.message : String(err)})`);
      return null;
    },
  );
  try {
    return await Promise.race([read, late]);
  } finally {
    clearTimeout(timer);
  }
}
