// Pages that live on another NID site, not this one (STAGE-0-NOTES §192).
// No imports: next.config.ts loads this for the redirects, and
// scripts/verify-redirects.mjs reads the address out of the file's text.

/** Young Designers is its own microsite; this site has no page for it. */
export const YOUNG_DESIGNERS_URL = "https://youngdesigners.nid.edu/";

/** The route the page had, and the redirect's source (§192). */
const YOUNG_DESIGNERS_OLD_PATH = "/study/young-designers";

/** CMS slug → the other site its record stands for: read wherever a CMS slug
 *  becomes a link (the header menu and footer in getSiteChrome, the rail and
 *  band in page-adapter's menuLinks, a LINK block or detail entry), ahead of
 *  pathOfCmsSlug(). A NavItem has no URL field, so this is the only way the
 *  CMS menu can send an off-site row.
 *  The `young-designers` record must stay PUBLISHED in the CMS: the header
 *  menu's and the footer's Young Designers items point at it, and they are
 *  what carries this link. Its document is never fetched. */
const EXTERNAL_BY_CMS_SLUG: Record<string, string> = {
  "young-designers": YOUNG_DESIGNERS_URL,
};

export function externalOfCmsSlug(slug: string): string | undefined {
  return EXTERNAL_BY_CMS_SLUG[slug];
}

/** An absolute http(s) address: another site, opened in a new tab. */
export const isOffSite = (href: string) => /^https?:\/\//.test(href);

/** The old Young Designers addresses → the microsite: bare, and under each
 *  locale. 307, so no browser keeps it for good if the page ever comes back. */
export function offSiteRedirects(locales: readonly string[]) {
  return [
    { source: YOUNG_DESIGNERS_OLD_PATH, destination: YOUNG_DESIGNERS_URL, permanent: false },
    {
      source: `/:locale(${locales.join("|")})${YOUNG_DESIGNERS_OLD_PATH}`,
      destination: YOUNG_DESIGNERS_URL,
      permanent: false,
    },
  ];
}
