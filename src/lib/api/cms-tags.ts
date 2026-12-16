// Cache tags for CMS responses (STAGE-0-NOTES §133). One module decides them
// for both sides: client.ts tags what it stores, and the webhook
// (src/app/api/revalidate/route.ts) revalidates by the same names, so the two
// cannot drift apart. A page's cached copy carries the tags of every response
// it read, so revalidating a tag refreshes exactly the pages that used it.
//
// Pure: no Node, no React, no Next. The route handler and client.ts both import it.

/** On every CMS entry: revalidating it refreshes everything. */
export const CMS_TAG = "cms";
/** What every page shows: the home document (it carries the menu and footer),
 *  site-config, contact-details, the collaboration logos. */
export const CHROME_TAG = "cms:chrome";
/** The published index (published.ts). Every page reads it through the chrome,
 *  so revalidating it regenerates every page, which is how an unpublished
 *  page's links are withdrawn everywhere, without refetching every document. */
export const PUBLISHED_TAG = "cms:published";
/** media.ts's HEAD checks: whether a file serves. */
export const MEDIA_TAG = "cms:media";
/** Every /public/content-items list, whatever its query. */
export const LIST_TAG = "cms:list:content-items";

export const docTag = (slug: string) => `cms:doc:${slug}`;
export const typeTag = (contentType: string) => `cms:type:${contentType}`;

/** The tags of one GET path: always CMS_TAG, plus what the path names.
 *  `/public/content/<slug>` is every document, a page's or a list record's. */
export function tagsFor(path: string): string[] {
  const url = new URL(path, "http://cms.invalid");
  const tags = [CMS_TAG];
  const doc = /^\/public\/content\/([^/]+)$/.exec(url.pathname);
  if (doc) {
    const slug = decodeURIComponent(doc[1]!);
    tags.push(docTag(slug));
    if (slug === "home") tags.push(CHROME_TAG);
  } else if (url.pathname === "/public/content-items") {
    tags.push(LIST_TAG);
    const type = url.searchParams.get("contentType");
    if (type) tags.push(typeTag(type));
    if (type === "collaboration") tags.push(CHROME_TAG);
  } else if (url.pathname === "/public/site-config" || url.pathname === "/public/contact-details") {
    tags.push(CHROME_TAG);
  }
  return tags;
}

/** Carried by a RECORD document whose loader draws cards of `contentType` from
 *  it (a discipline's faculty members, an award's recipient): an event for a
 *  record of that type expires every such record, since which record holds
 *  which card is only known after the fetch, and a cache entry's tags are given
 *  before it (STAGE-0-NOTES §191). Page documents need no such tag: the
 *  published index knows which of them show a record (CardIndex). */
export const cardsTag = (contentType: string) => `cms:cards:${contentType}`;

const NOW_BUCKETS = 32;

/** The tags that make a PAGE render again on its next visit (STAGE-0-NOTES
 *  §191), for the tags of what it read. They sit on an empty marker entry beside
 *  each response (client.ts, cmsCached), never on the response itself: expiring
 *  a response's own tag throws its stored copy away, and a visitor then gets a
 *  500 if the CMS fails (measured). Expiring the marker re-renders the page
 *  while the response is only stale, so a failed refetch serves the last copy.
 *
 *  Documents share 32 buckets, so a page that reads a hundred records does not
 *  double its tags; a collision costs one extra render. Home is on every page
 *  as the chrome, so it is the chrome's tag and no bucket. */
export function nowTags(tags: readonly string[]): string[] {
  const now = new Set<string>();
  for (const tag of tags) {
    if (tag === CHROME_TAG || tag === docTag("home")) now.add("cms:now:chrome");
    else if (tag.startsWith("cms:doc:")) {
      let hash = 0;
      for (const char of tag) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
      now.add(`cms:now:doc-${hash % NOW_BUCKETS}`);
    } else if (tag.startsWith("cms:type:") || tag.startsWith("cms:cards:")) now.add(`cms:now:${tag.slice(4)}`);
  }
  return [...now];
}

/** What the CMS tells the webhook. The backend contract, in BACKEND-REVALIDATE.md:
 *  - `update`: a published document's content changed (`slug`; `contentType`
 *    for a list record, so the lists showing its card refresh too).
 *  - `status`: published, unpublished, deleted, expired, renamed
 *    (`previousSlug`), or its title changed. Regenerates every page, so links
 *    to the page appear or go everywhere.
 *  - `chrome`: menu, footer, site settings, contact details, partner logos.
 *  - `all`: refresh everything (manual, or when in doubt). */
export interface RevalidateEvent {
  event: "update" | "status" | "chrome" | "all";
  slug?: string;
  previousSlug?: string;
  contentType?: string;
}

/** Which CMS-owned page documents show which records, collected by the
 *  published index (published.ts) from the documents it already fetches, and
 *  stored in its cache entry as plain JSON: per document, the slugs of the
 *  cards it holds and the content types of its STRUCTURED lists and cards. */
export type CardIndex = Array<{ doc: string; cards: string[]; types: string[] }>;

/** The documents that show `slug`, or list `contentType`: the second rule
 *  covers a record just published, which no list holds yet. */
export function documentsShowing(index: CardIndex, slugs: string[], contentType?: string): string[] {
  return index
    .filter((d) => slugs.some((s) => d.cards.includes(s)) || (contentType !== undefined && d.types.includes(contentType)))
    .map((d) => d.doc);
}

/** What an event revalidates, in two groups (STAGE-0-NOTES §191):
 *  - `now`: marked stale, and their pages expired (nowTags), so the first visit
 *    after the event renders the change, waiting on the CMS;
 *  - `background`: marked stale (`"max"`), so the next visit is served the old
 *    page while the new one renders. `cms:published` stays here: it regenerates
 *    every page and re-asks for every page document, and no visitor should wait
 *    on that.
 *  `showing` is the documents that show the record (documentsShowing), when the
 *  index could be read. The route leaves the pages unexpired when the CMS is not
 *  answering, so a visitor does not wait on its timeouts. */
export interface EventTags {
  now: string[];
  background: string[];
}

/** A CMS slug or content type as it can appear in a tag: no whitespace, and
 *  short enough that the tag stays under Next's 256 characters. */
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/;

/** Checks the webhook's body, or says why it is not an event. */
export function parseEvent(body: unknown): { event: RevalidateEvent } | { error: string } {
  if (typeof body !== "object" || body === null) return { error: "body is not a JSON object" };
  const { event, slug, previousSlug, contentType } = body as Record<string, unknown>;
  for (const [field, value] of [["slug", slug], ["previousSlug", previousSlug], ["contentType", contentType]] as const) {
    if (value !== undefined && (typeof value !== "string" || !NAME.test(value))) return { error: `${field} is not a CMS name` };
  }
  const named = {
    ...(typeof slug === "string" ? { slug } : {}),
    ...(typeof previousSlug === "string" ? { previousSlug } : {}),
    ...(typeof contentType === "string" ? { contentType } : {}),
  };
  switch (event) {
    case "update":
    case "status":
      if (typeof slug !== "string") return { error: `${event} needs a slug` };
      return { event: { event, ...named } };
    case "chrome":
    case "all":
      return { event: { event } };
    default:
      return { error: `event must be "update", "status", "chrome" or "all"` };
  }
}

/** The tags an event revalidates. `showing`: the documents that show the record. */
export function tagsForEvent(e: RevalidateEvent, showing: string[] = []): EventTags {
  const unique = (tags: string[]) => [...new Set(tags)];
  const record = (slugs: string[]) =>
    unique([
      ...slugs.map(docTag),
      ...(e.contentType ? [typeTag(e.contentType), cardsTag(e.contentType)] : []),
      ...showing.map(docTag),
    ]);
  switch (e.event) {
    case "update":
      return { now: record([e.slug!]), background: [] };
    case "status":
      return { now: record([e.slug!, ...(e.previousSlug ? [e.previousSlug] : [])]), background: [PUBLISHED_TAG] };
    case "chrome":
      return { now: [CHROME_TAG], background: [] };
    case "all":
      return { now: [], background: [CMS_TAG] };
  }
}
