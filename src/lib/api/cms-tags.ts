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

/** On every page document and the faculty directory's (cmsFetchPage, getFaculty):
 *  any of them can show another record's card, so every `update` and `status`
 *  refreshes them all, about 60 single requests spread over the next visits.
 *  Not a lookup of which page shows what: the webhook timed out building that on
 *  Vercel, and skipped the pages (STAGE-0-NOTES §191). */
export const PAGES_TAG = "cms:pages";

export const docTag = (slug: string) => `cms:doc:${slug}`;

/** One document's marker (STAGE-0-NOTES §210). The loader of the page that
 *  renders the document as its own page reads an empty entry with this tag
 *  (client.ts, markOwnDocument): the page document's route, the article, the
 *  faculty member, the lab, the discipline. Not cmsCached for every read: the
 *  faculty document and every discipline record are read on 340 of the 374
 *  pages (facultyIndex), so a marker there would make almost every page wait.
 *  The webhook expires the marker, never the response's own tag: an expired
 *  response is thrown away, and a CMS failure then answers 500 (§191). An
 *  expired marker makes the page render again on its next load while the
 *  response is only stale, so a failed refetch serves the stored copy. */
export const nowTag = (slug: string) => `cms:now:${slug}`;

/** The documents whose own page an event re-renders on its next load: the
 *  record of an `update` or `status`, and its previous slug. */
export function ownSlugs(e: RevalidateEvent): string[] {
  if (e.event !== "update" && e.event !== "status") return [];
  return [e.slug, e.previousSlug].filter((slug): slug is string => !!slug);
}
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
 *  record of that type refreshes every such record, since which record holds
 *  which card is only known after the fetch, and a cache entry's tags are given
 *  before it (STAGE-0-NOTES §191). Page documents carry PAGES_TAG instead. */
export const cardsTag = (contentType: string) => `cms:cards:${contentType}`;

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

/** The tags an event revalidates, every one with `"max"`: what they mark is
 *  served once more while it renders again (STAGE-0-NOTES §210). The webhook
 *  then opens the pages that show the change (event-pages.ts), so that render
 *  happens before a visitor asks; only the edited record's own page is expired,
 *  through its marker (ownSlugs, nowTag). */
export function tagsForEvent(e: RevalidateEvent): string[] {
  const record = (slugs: string[]) => [
    ...slugs.map(docTag),
    PAGES_TAG,
    ...(e.contentType ? [typeTag(e.contentType), cardsTag(e.contentType)] : []),
  ];
  switch (e.event) {
    case "update":
      return record([e.slug!]);
    case "status":
      return [...record([e.slug!, ...(e.previousSlug ? [e.previousSlug] : [])]), PUBLISHED_TAG];
    case "chrome":
      return [CHROME_TAG];
    case "all":
      return [CMS_TAG];
  }
}
