import { getTranslations } from "next-intl/server";
import { GridItem } from "@/components/layout/GridItem";
import { Cta } from "@/components/spine/Cta";
import { menuTitleOf } from "@/lib/content/getSiteChrome";
import type { BackLink } from "@/lib/content/parent";
import { routeTitle } from "@/lib/nav-content";
import { normalise } from "@/lib/nav-trail";
import { backNavMark } from "@/lib/static-markers";

/**
 * The back link in the page utility slot: always the page above this one,
 * however the visitor arrived (STAGE-0-NOTES §209). The browser's own back
 * button is the "previous page"; this link is the tree. In order:
 *  1. the document's `parent`, resolved by the page's loader (parent.ts);
 *  2. the route's hard-coded `fallback`, named by the CMS menus where they
 *     list it, else by nav-content.ts. Marked: it is the only hard-coded case.
 * A server component, so the link is in the static HTML: no pop-in after
 * load, and it works without JavaScript.
 */
export async function BackNav({
  parent,
  fallback,
}: {
  /** The page above this one as its document names it. Absent when the
   *  document has none the site can use. */
  parent?: BackLink;
  /** Where the link goes without a usable parent. Events use News & Events:
   *  there is no /events route (STAGE-0-NOTES §68, §85). */
  fallback?: string;
}) {
  const link = parent ? { href: normalise(parent.href), label: parent.label, hardCoded: false } : await fallbackLink(fallback);
  if (!link) return null;
  return (
    <GridItem span="full-then-1" place="page-utility" {...(link.hardCoded ? backNavMark() : {})}>
      <Cta variant="primary" icon="arrow-left" label={link.label} href={link.href} />
    </GridItem>
  );
}

/** The fallback's name: the CMS menus', in the page's language, then Home's
 *  interface label, then nav-content.ts's route table. A route the site cannot
 *  name gets no link: the label names its destination, never "Back". */
async function fallbackLink(fallback: string | undefined) {
  if (!fallback) return null;
  const href = normalise(fallback);
  const label =
    (await menuTitleOf(href)) ??
    (href === "/" ? (await getTranslations("Page"))("home") : routeTitle(href));
  return label ? { href, label, hardCoded: true } : null;
}
