// Which CMS-owned pages are published (STAGE-0-NOTES §127). A page document
// that answers 404 is not published — the backend serves one only while it is
// PUBLISHED, not deleted and not expired — and one with no title cannot render
// its <h1>, so it is treated the same; so is one whose every section is
// placeholder text (§219). Either way the page is a 404 (its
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
// webhooks the index refreshes after INDEX_SECONDS, not CMS_REVALIDATE_SECONDS:
// every page waits on it, and it is the most expensive entry (§198).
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
import { PUBLISHED_TAG } from "@/lib/api/cms-tags";
import { NOT_PUBLISHED, cmsCached, cmsFetchPage } from "@/lib/api/client";
import { isPublicContentResponse, type PublicContentResponse } from "@/lib/api/types";
import { registerUnpublished } from "@/lib/content/links";
import { PAGE_CONFIG } from "@/lib/content/page-config";
import { renderMemo } from "@/lib/content/render-memo";

/** The student awards gallery reads its own document (getAwards.ts), outside
 *  PAGE_CONFIG; it is CMS-owned all the same. */
export const STUDENT_AWARDS_PATH = "/about/student-awards";
export const STUDENT_AWARDS_SLUG = "student-awards";

/** Route → the CMS document it renders, for every CMS-owned page. */
const CMS_PAGES: Record<string, string> = {
  ...Object.fromEntries(Object.entries(PAGE_CONFIG).map(([path, config]) => [path, config.slug])),
  [STUDENT_AWARDS_PATH]: STUDENT_AWARDS_SLUG,
};

/** The CMS document a CMS-owned route renders, else undefined. */
export function cmsPageSlug(route: string): string | undefined {
  return CMS_PAGES[route];
}

export type PageDocument =
  | { api: PublicContentResponse }
  | { unpublished: "404" | "no title" | "placeholder" }
  /** FIXTURE, or `next dev` with a CMS that did not answer (a LIVE build has
   *  already failed): the caller keeps its fixture. */
  | { api: null };

/** One CMS-owned document, as a page reads it: in the render's language unless
 *  `lang` names one. */
export async function pageDocument(slug: string, lang?: string): Promise<PageDocument> {
  const doc = await cmsFetchPage(`/public/content/${slug}`, isPublicContentResponse, lang);
  if (doc === NOT_PUBLISHED) return { unpublished: "404" };
  if (doc && !doc.title?.trim()) return { unpublished: "no title" };
  if (!doc) return { api: doc };
  const written = withoutPlaceholders(doc);
  return written ? { api: written } : { unpublished: "placeholder" };
}

/** Text the backend's import marked as a stand-in ("PLACEHOLDER — …"). */
const isPlaceholder = (text: string | null | undefined) => /^\s*(?:<[^>]+>\s*)*PLACEHOLDER\b/.test(text ?? "");

/** The document without its stand-in texts, or null when no section is left:
 *  such a page is not published until someone writes real text in the CMS, and
 *  is from then on, with no code change (Nation Building, §219). A stand-in
 *  left in another field is never shown. A document with none is returned as
 *  it is. */
function withoutPlaceholders(doc: PublicContentResponse): PublicContentResponse | null {
  const { seo } = doc;
  const found =
    [doc.heroText, seo?.metaDescription, seo?.ogDescription].some(isPlaceholder) ||
    doc.sections.some((s) => s.blocks?.some((b) => isPlaceholder(b.text)));
  if (!found) return doc;
  const real = <T extends string | null>(text: T) => (isPlaceholder(text) ? null : text);
  const sections = doc.sections
    .map((s) => (s.blocks ? { ...s, blocks: s.blocks.filter((b) => !isPlaceholder(b.text)) } : s))
    .filter((s) => s.blocks?.length || s.items?.length);
  if (!sections.length) return null;
  return {
    ...doc,
    heroText: real(doc.heroText),
    seo: seo && { ...seo, metaDescription: real(seo.metaDescription), ogDescription: real(seo.ogDescription) },
    sections,
  };
}

/** [route, why it is not published] for every CMS-owned page that is not.
 *  An array, not a Map: it is stored in the cache as JSON.
 *
 *  English only, whatever the page's language (§136): publication is per page,
 *  not per language, and a Hindi document with no Hindi text comes back in
 *  English, title included, so it 404s or lacks a title exactly when the English
 *  one does. The language is explicit because this runs inside a cmsCached load,
 *  where the render's root param cannot be read (lang.ts). */
async function loadIndex(): Promise<Array<[string, string]>> {
  const entries = Object.entries(CMS_PAGES);
  const docs = await Promise.all(entries.map(([, slug]) => pageDocument(slug, routing.defaultLocale)));
  const unpublished: Array<[string, string]> = [];
  entries.forEach(([path, slug], i) => {
    const doc = docs[i]!;
    if (!("unpublished" in doc)) return;
    unpublished.push([path, doc.unpublished]);
    report({ t: "unpublished", path, slug, reason: doc.unpublished });
  });
  if (unpublished.length) {
    logDetail(`[cms] not published, a 404 and linked from nowhere: ${unpublished.map(([p, why]) => `${p} (${why})`).join(", ")}`);
  }
  return unpublished;
}

/** A missed webhook leaves a withdrawn page's links up for at most this long;
 *  the page itself still 404s after CMS_REVALIDATE_SECONDS. */
const INDEX_SECONDS = 1800;

const index = renderMemo(
  async () => new Map(await cmsCached(["published-index"], [PUBLISHED_TAG], loadIndex, INDEX_SECONDS)),
);

/** Route → why it is not published, for every CMS-owned page that is not;
 *  registered with this render's route gate before it resolves. */
export async function publishedIndex(): Promise<ReadonlyMap<string, string>> {
  const unpublished = await index();
  registerUnpublished(unpublished.keys());
  return unpublished;
}
