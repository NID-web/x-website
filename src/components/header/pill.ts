/**
 * The header's pill link: Apply with the flag off, the language switch in its
 * place with the flag on, and Apply again at the top of the menu drawer
 * (STAGE-0-NOTES §136). One string, so the three cannot drift apart. With the
 * flag off it must stay exactly the class Apply rendered before §136, or every
 * page's HTML changes.
 */
export const PILL_LINK =
  "inline-flex h-7 items-center rounded-pill bg-surface-page px-3 " +
  "font-primary text-h6 text-text-secondary no-underline " +
  "transition-colors duration-150 ease-in-out hover:bg-surface-raised";
