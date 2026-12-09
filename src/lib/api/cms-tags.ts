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

/** What the CMS tells the webhook. The backend contract, in DEVELOPER-MANUAL:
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

/** The tags an event revalidates, or why the event is not one. */
export function tagsForEvent(body: unknown): { tags: string[] } | { error: string } {
  if (typeof body !== "object" || body === null) return { error: "body is not a JSON object" };
  const { event, slug, previousSlug, contentType } = body as Record<string, unknown>;
  for (const [field, value] of [["slug", slug], ["previousSlug", previousSlug], ["contentType", contentType]] as const) {
    if (value !== undefined && (typeof value !== "string" || !NAME.test(value))) return { error: `${field} is not a CMS name` };
  }
  const types = typeof contentType === "string" ? [typeTag(contentType)] : [];
  switch (event) {
    case "update":
      if (typeof slug !== "string") return { error: "update needs a slug" };
      return { tags: [docTag(slug), ...types] };
    case "status":
      if (typeof slug !== "string") return { error: "status needs a slug" };
      return {
        tags: [
          PUBLISHED_TAG,
          docTag(slug),
          ...(typeof previousSlug === "string" ? [docTag(previousSlug)] : []),
          ...types,
        ],
      };
    case "chrome":
      return { tags: [CHROME_TAG] };
    case "all":
      return { tags: [CMS_TAG] };
    default:
      return { error: `event must be "update", "status", "chrome" or "all"` };
  }
}
