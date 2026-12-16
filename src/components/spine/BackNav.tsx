"use client";

import { useSyncExternalStore } from "react";
import { GridItem } from "@/components/layout/GridItem";
import { Cta } from "@/components/spine/Cta";
import { useRouteTitles } from "@/components/spine/NavTrail";
import { usePathname } from "@/i18n/navigation";
import { routeTitle } from "@/lib/nav-content";
import { noPreviousRoute, normalise, previousRoute, subscribe } from "@/lib/nav-trail";
import type { StaticMark } from "@/lib/static-markers";

/**
 * Back navigation link rendered in the page utility slot. Three choices, in
 * order (STAGE-0-NOTES §186):
 *  1. the page the visitor came from (the per-tab trail, §45), when the site
 *     can name it;
 *  2. the document's `parent`, resolved by the page's loader (parent.ts);
 *  3. the route's hard-coded `fallback`.
 */
export function BackNav({
  parent,
  fallback,
  titles,
  staticMark,
}: {
  /** The page above this one as its document names it: the route and the CMS's
   *  title. Absent when the document has none the site can use. */
  parent?: { href: string; label: string };
  /** Where the link goes with no trail and no usable parent (a direct visit, a
   *  new tab, an outside referrer). Events use News & Events, their parent:
   *  there is no /events route (STAGE-0-NOTES §68, §85). With neither, no
   *  previous page renders no link, as §45 decided (the main landings). */
  fallback?: string;
  /** Names for routes the menus cannot name, by route: a lab page's band
   *  (§104), whose labs come from the CMS. A lab reached from a band row is in
   *  that page's own band, so its name is here. */
  titles?: Readonly<Record<string, string>>;
  /** Spread only when what the link shows is hard-coded: the fallback, or a
   *  trail label from routeTitle (§186). */
  staticMark?: StaticMark;
} = {}) {
  const here = normalise(usePathname());
  const cms = useRouteTitles();
  const known = useSyncExternalStore(subscribe, () => previousRoute(here), noPreviousRoute);
  // Not worked out yet: render nothing, so the static HTML carries no label
  // and the first frame never shows the fallback before the real link.
  if (known === null) return null;

  let link: { route: string; label: string; hardCoded: boolean } | null = null;
  const trail = known ? normalise(known) : undefined;
  if (trail) {
    const named = cms[trail] ?? titles?.[trail];
    const label = named ?? routeTitle(trail);
    if (label) link = { route: trail, label, hardCoded: !named };
  }
  if (!link && parent) link = { route: normalise(parent.href), label: parent.label, hardCoded: false };
  if (!link && fallback) {
    const route = normalise(fallback);
    const label = cms[route] ?? routeTitle(route);
    if (label) link = { route, label, hardCoded: true };
  }
  if (!link) return null;

  return (
    <GridItem span="full-then-1" place="page-utility" {...(link.hardCoded ? staticMark : {})}>
      <Cta variant="primary" icon="arrow-left" label={link.label} href={link.route} />
    </GridItem>
  );
}
