/**
 * The Apply pill: in the header with the flag off, at the top of the menu
 * drawer with it on (STAGE-0-NOTES §136). One string, so the two cannot drift
 * apart. It must stay exactly the class the header's Apply rendered before
 * §136, or every flag-off page's HTML changes.
 */
export const PILL_LINK =
  "inline-flex h-7 items-center rounded-pill bg-surface-page px-3 " +
  "font-primary text-h6 text-text-secondary no-underline " +
  "transition-colors duration-150 ease-in-out hover:bg-surface-raised";
