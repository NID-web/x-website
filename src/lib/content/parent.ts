// The back link's second choice (STAGE-0-NOTES §186): the page above this one,
// as the document's `parent` names it. The first is where the visitor came from
// (the per-tab trail, BackNav); the third, a route's hard-coded `backFallback`.
// Resolved by the server loaders and handed down as a prop: BackNav is a client
// component and fetches nothing.
import { getTranslations } from "next-intl/server";
import type { PublicContentResponse } from "@/lib/api/types";
import { builtHref } from "@/lib/content/links";
import { pathOfCmsSlug } from "@/lib/content/pages";
import { publishedIndex } from "@/lib/content/published";

export interface BackLink {
  href: string;
  label: string;
}

const HOME_SLUG = "home";

/** The document's parent as a link, or null when there is none to use: no
 *  document, no `parent` (null or missing), a slug with no route here (the
 *  `yet-to-confirm-*` sections), a page that is not built or not published, or
 *  a blank title. `home` is "/" under our own interface label, never the CMS's
 *  "NID Home". The title is the CMS's, in the page's language. */
export async function parentLink(api: PublicContentResponse | null | undefined): Promise<BackLink | null> {
  const parent = api?.parent;
  if (!parent) return null;
  if (parent.slug === HOME_SLUG) return { href: "/", label: (await getTranslations("Page"))("home") };
  const label = parent.title?.trim();
  const route = pathOfCmsSlug(parent.slug);
  if (!label || !route) return null;
  // The gate knows which pages are unpublished only once the index has
  // registered them (published.ts).
  await publishedIndex();
  const href = builtHref(route);
  return href ? { href, label } : null;
}
