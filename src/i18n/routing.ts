import { defineRouting } from "next-intl/routing";

/** Hindi is behind a build flag (STAGE-0-NOTES §136): NEXT_PUBLIC_HINDI=on adds
 *  "hi" to the locales. Inlined at build, so changing it takes a rebuild. Off or
 *  unset builds exactly the English-only site. */
export const HINDI = process.env.NEXT_PUBLIC_HINDI === "on";

// No Devanagari web font: no site face covers the script (Futura PT, which
// sets body text too since STAGE-0-NOTES §161, nor Bodoni PT), and Hindi text
// renders in the device's own face (decided 14 Dec 2026, §136).
export const routing = defineRouting({
  locales: HINDI ? ["en", "hi"] : ["en"],
  defaultLocale: "en",
  // The URL decides the language. No Accept-Language or cookie redirect: an
  // unprefixed path always goes to English.
  localeDetection: false,
  // hreflang comes from page metadata (src/i18n/alternates.ts), with x-default
  // on /en. next-intl's own Link header would name the unprefixed path instead.
  alternateLinks: false,
});
