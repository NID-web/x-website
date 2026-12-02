// The single source for everything that must run before first paint,
// shared by every <html> tree in the app (locale layout and the global
// not-found page) so they can never paint a different first frame.

import fontManifestRaw from "@/lib/font-manifest.json";
import {
  A11Y_TOGGLES,
  CONTRAST_APPEARANCE,
  CONTRAST_THEME,
  DEFAULT_THEME,
  VISIBLE_THEMES,
  TEXT_SIZES,
} from "@/lib/theme-constants";

type FontManifest = {
  body: {
    family: string;
    cssFamily: string;
    stylesheetUrl: string | null;
    preconnect: { origin: string; crossOrigin: boolean }[];
    weights: Record<string, number>;
  };
};
const fontManifest = fontManifestRaw as FontManifest;

const BODY_FONT_STYLESHEET_URL = fontManifest.body.stylesheetUrl;
const BODY_FONT_PRECONNECT = fontManifest.body.preconnect;

export const THEME_SCRIPT = `
(function () {
  try {
    // Only the themes the picker offers: a stored hidden theme falls back.
    var THEMES = ${JSON.stringify(VISIBLE_THEMES)};
    var t = localStorage.getItem("nid-theme");
    if (THEMES.indexOf(t) === -1) t = ${JSON.stringify(DEFAULT_THEME)};
    var a = localStorage.getItem("nid-appearance");
    if (a !== "light" && a !== "dark") {
      a = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    var r = document.documentElement;
    // Accessibility panel (theme-constants.ts). Contrast overrides the stored
    // theme without replacing it, so switching it off restores the visitor's own.
    if (localStorage.getItem("nid-contrast") === "on") {
      t = ${JSON.stringify(CONTRAST_THEME)};
      a = ${JSON.stringify(CONTRAST_APPEARANCE)};
      r.setAttribute("data-contrast", "on");
    }
    var TOGGLES = ${JSON.stringify(A11Y_TOGGLES)};
    var on = (localStorage.getItem("nid-a11y") || "").split(" ").filter(function (x) {
      return TOGGLES.indexOf(x) !== -1;
    });
    if (on.length) r.setAttribute("data-a11y", on.join(" "));
    var s = localStorage.getItem("nid-text-size");
    if (s !== "100" && ${JSON.stringify(TEXT_SIZES)}.indexOf(s) !== -1) r.setAttribute("data-text-size", s);
    r.setAttribute("data-theme", t);
    r.setAttribute("data-appearance", a);
    // The home page's motifs weave in on the first visit of a session
    // (FabricReveal, STAGE-0-NOTES §117). Hidden here, before first paint, so
    // they never flash in and then vanish. The home page is the locale root,
    // one path segment (/en). ?fabric replays it. Not under
    // reduced motion, which keeps them as they are.
    if (
      location.pathname.split("/").filter(Boolean).length === 1 &&
      (location.search.indexOf("fabric") !== -1 || !sessionStorage.getItem("nid-fabric")) &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      r.setAttribute("data-fabric", "pending");
    }
  } catch (e) {
    document.documentElement.setAttribute("data-theme", ${JSON.stringify(DEFAULT_THEME)});
    document.documentElement.setAttribute("data-appearance", "light");
  }
})();
`;

export function HeadShell() {
  return (
    <>
      <link rel="preconnect" href="https://use.typekit.net" crossOrigin="anonymous" />
      <link rel="stylesheet" href="https://use.typekit.net/svx1oks.css" />
      {BODY_FONT_STYLESHEET_URL && (
        <>
          {BODY_FONT_PRECONNECT.map((p) => (
            <link
              key={p.origin}
              rel="preconnect"
              href={p.origin}
              crossOrigin={p.crossOrigin ? "anonymous" : undefined}
            />
          ))}
          <link rel="stylesheet" href={BODY_FONT_STYLESHEET_URL} />
        </>
      )}
      <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
    </>
  );
}
