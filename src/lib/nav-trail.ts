/**
 * The route form everything downstream is keyed by: no trailing slash, and "/"
 * for the locale root, which `usePathname` reports as "".
 *
 * The trailing slash is not cosmetic. Under `trailingSlash` (the old GitHub
 * Pages export had it on) `usePathname` returns "/about/" while every authored
 * href — and so every ROUTE_TITLE key — is "/about". Left alone, a lookup keyed
 * by route finds nothing: the back link was missing on the whole deployed
 * site, while dev (no trailing slash) looked fine (docs/STAGE-0-NOTES.md §49).
 *
 * The module once held the per-tab trail the back link followed (§45). Since
 * §209 the back link is the page above, and this is all that is left.
 */
export function normalise(pathname: string): string {
  const path = pathname.replace(/\/+$/, "");
  return path === "" ? "/" : path;
}
