import type { Metadata } from "next";
import { routing } from "./routing";

/** hreflang for a page at `path` (unprefixed, "/" for Home): every locale, and
 *  x-default on the default locale (STAGE-0-NOTES §136). Nothing while the site
 *  has one locale, so the English-only build's <head> is unchanged.
 *
 *  Relative: there is no metadataBase, so Next leaves them as paths. Search
 *  engines want absolute URLs; setting metadataBase to the launch domain makes
 *  them so, with no change here. */
export function localeAlternates(path: string): Pick<Metadata, "alternates"> {
  if (routing.locales.length < 2) return {};
  const href = (locale: string) => `/${locale}${path === "/" ? "" : path}`;
  return {
    alternates: {
      languages: {
        ...Object.fromEntries(routing.locales.map((locale) => [locale, href(locale)])),
        "x-default": href(routing.defaultLocale),
      },
    },
  };
}
