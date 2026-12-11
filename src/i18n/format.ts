import { createFormatter } from "next-intl";

/**
 * The digits the site prints, in both languages: Latin, pending NID's answer on
 * Devanagari numerals for Hindi (STAGE-0-NOTES §136). "deva" switches every date
 * and number formatted below, and nothing else needs to change. Digits typed
 * into messages or CMS text are not formatted and stay as written.
 */
export const NUMBERING_SYSTEM = "latn" as const;

/** The date an NID reader sees is the date in India, wherever it is built: the
 *  build runs in UTC on CI, and an article the CMS stamps 00:30 IST (19:00 UTC
 *  the day before) would otherwise print the wrong day. */
export const TIME_ZONE = "Asia/Kolkata";

/** next-intl's formatter for a locale, pinned to India's zone. Not the
 *  request config's: a time zone or formats set there are serialized into every
 *  page's client provider, so the English pages would change. */
export function formatterFor(locale: string) {
  return createFormatter({ locale, timeZone: TIME_ZONE });
}

/** A number in the page's language and the site's digits.
 *
 *  A server component that needs the locale only for this reads it as
 *  `HINDI ? await getLocale() : routing.defaultLocale`. With one locale it can
 *  only be the default, and an extra await moves the component's RSC rows: an
 *  `await getLocale()` added to GroupedCards and getDiscipline reordered the
 *  B.Des and discipline pages' payloads in the English-only build, the same
 *  text in a different row order (STAGE-0-NOTES §136). */
export function formatNumber(value: number, locale: string): string {
  return formatterFor(locale).number(value, { numberingSystem: NUMBERING_SYSTEM });
}
