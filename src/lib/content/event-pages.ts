// The pages the CMS webhook opens after an event (src/app/api/revalidate,
// STAGE-0-NOTES §209), so they render the change in the background before a
// visitor asks: the saved record's own page, the fixed pages that list its
// type, and Home. Worked out from the event alone, with the route maps the site
// already has. Never a CMS lookup of which page shows what: that timed out on
// Vercel and skipped the very pages it was meant to find (§191). Every other
// page that shows the record refreshes in the background on its next visit.
import type { RevalidateEvent } from "@/lib/api/cms-tags";
import { facultyMemberPath } from "@/lib/content/faculty-views";
import { BUILT_ROUTES } from "@/lib/content/links";
import { PAGE_ID, itemPath, pagePath, pathOfCmsSlug } from "@/lib/content/pages";
import { LAB_CONTENT_TYPE, labPath } from "@/lib/content/resources";

/** The fixed pages that list a content type's records, by the type the
 *  backend sends as `contentType`. A record shows on more pages than these (a
 *  person on the discipline pages, a news item on About); those refresh on
 *  their next visit. */
const LISTED_ON: Record<string, readonly string[]> = {
  person: ["/people/faculty", "/people/staff", "/people/senate", "/about/directors-message"],
  news: ["/about/news-events"],
  event: ["/about/news-events"],
  workshop: ["/about/news-events"],
  [LAB_CONTENT_TYPE]: ["/programmes/resources"],
  discipline: ["/programmes/bdes", "/programmes/mdes"],
};

/** A record's own page, by its type; a page document's from the slug table.
 *  A person's is the faculty member template: for anyone else it is a quick
 *  404, which costs no CMS request (§133). */
function ownPage(slug: string, contentType: string | undefined): string | undefined {
  switch (contentType) {
    case "news":
    case "event":
    case "workshop":
      return itemPath(slug);
    case "person":
      return facultyMemberPath(slug);
    case LAB_CONTENT_TYPE:
      return labPath(slug);
    case "discipline":
      return pagePath({ slug, parent: PAGE_ID.disciplines });
    default:
      return pathOfCmsSlug(slug);
  }
}

const SHAPES = BUILT_ROUTES.map((route) => route.split("/").filter(Boolean));

/** Whether a page.tsx serves this path: the table's `contact` has none. */
function served(path: string): boolean {
  const segments = path.split("/").filter(Boolean);
  return SHAPES.some(
    (shape) => shape.length === segments.length && shape.every((part, i) => /^\[.+\]$/.test(part) || part === segments[i]),
  );
}

/** Locale-less paths, the record's own first and Home last. */
export function pagesForEvent(e: RevalidateEvent): string[] {
  const paths: string[] = [];
  for (const slug of [e.slug, e.previousSlug]) {
    const own = slug ? ownPage(slug, e.contentType) : undefined;
    if (own) paths.push(own);
  }
  if (e.contentType) paths.push(...(LISTED_ON[e.contentType] ?? []));
  paths.push("/");
  return [...new Set(paths)].filter(served);
}
