// Which CMS-owned pages are published in this build (STAGE-0-NOTES §127). A page
// document that answers 404 is not published — the backend serves one only
// while it is PUBLISHED, not deleted and not expired — and one with no title
// cannot render its <h1>, so it is treated the same. Either way the route is not
// generated (its page.tsx calls notFound()), nothing links it, the build summary
// lists it under UNPUBLISHED, and the build does not fail. No fixture stands in.
//
// The route gate is synchronous and per build worker, so it has to know before
// any page gates a link: every loader that gates links awaits publishedIndex()
// first, as it awaits articleFeed() or labIndex(). The index asks for every
// CMS-owned document once; each one is the same request its page makes, shared
// through cmsFetchPage's memo and the build cache, so a build makes no extra
// requests. FIXTURE: no request, everything published.
import { report } from "@/lib/api/build-mode";
import { NOT_PUBLISHED, cmsFetchPage } from "@/lib/api/client";
import { isPublicContentResponse, type PublicContentResponse } from "@/lib/api/types";
import { registerUnpublished } from "@/lib/content/links";
import { PAGE_CONFIG } from "@/lib/content/page-config";

/** The student awards gallery reads its own document (getAwards.ts), outside
 *  PAGE_CONFIG; it is CMS-owned all the same. */
export const STUDENT_AWARDS_PATH = "/about/student-awards";
export const STUDENT_AWARDS_SLUG = "student-awards";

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

/** One CMS-owned document, as a page reads it. */
export async function pageDocument(slug: string): Promise<PageDocument> {
  const doc = await cmsFetchPage(`/public/content/${slug}`, isPublicContentResponse);
  if (doc === NOT_PUBLISHED) return { unpublished: "404" };
  if (doc && !doc.title?.trim()) return { unpublished: "no title" };
  return { api: doc };
}

let index: Promise<ReadonlyMap<string, string>> | undefined;

/** Route → why it is not published, for every CMS-owned page that is not;
 *  registered with the route gate before it resolves. */
export function publishedIndex(): Promise<ReadonlyMap<string, string>> {
  return (index ??= (async () => {
    const entries = Object.entries(CMS_PAGES);
    const docs = await Promise.all(entries.map(([, slug]) => pageDocument(slug)));
    const unpublished = new Map<string, string>();
    entries.forEach(([path, slug], i) => {
      const doc = docs[i]!;
      if (!("unpublished" in doc)) return;
      unpublished.set(path, doc.unpublished);
      report({ t: "unpublished", path, slug, reason: doc.unpublished });
    });
    registerUnpublished(unpublished.keys());
    if (unpublished.size) {
      console.info(
        `[cms] not published, not generated: ${[...unpublished].map(([p, why]) => `${p} (${why})`).join(", ")}`,
      );
    }
    return unpublished;
  })());
}
