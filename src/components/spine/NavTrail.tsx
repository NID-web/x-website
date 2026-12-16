"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { usePathname } from "@/i18n/navigation";
import { advance, normalise } from "@/lib/nav-trail";

/** Route → the label the CMS's header and footer menus give it, in the page's
 *  language, plus Home under its interface label (§186). Given once, by the
 *  locale layout, from the chrome it already loads; without a CMS menu (FIXTURE)
 *  only Home, so BackNav names every other route from routeTitle there. */
export type RouteTitles = Readonly<Record<string, string>>;

const RouteTitlesContext = createContext<RouteTitles>({});

/** The CMS's name for every route its menus list (NavTrail's `titles`). */
export function useRouteTitles(): RouteTitles {
  return useContext(RouteTitlesContext);
}

// Records every page the visitor lands on, so the back-nav on the NEXT page can
// name this one, and hands BackNav the names the CMS gives those pages.
//
// It is mounted in the locale layout, not per page, because it has to run on
// pages that show no back link themselves — Home above all, which is where most
// visitors come from and which has no title row to put a link in.
export function NavTrail({ titles, children }: { titles: RouteTitles; children: ReactNode }) {
  const pathname = usePathname();
  useEffect(() => {
    advance(normalise(pathname));
  }, [pathname]);
  return <RouteTitlesContext value={titles}>{children}</RouteTitlesContext>;
}
