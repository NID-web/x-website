"use client";

import { useEffect } from "react";
import { useLocale, useTranslations } from "next-intl";
import { getPathname, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { MAIN_ID } from "@/components/spine/Main";
import { normalise } from "@/lib/nav-trail";
import { Icon } from "@/components/spine/Icon";
import { ICON_SIZE, iconButtonClass } from "@/components/spine/IconButton";

/** Each language named in itself. The same word on every page, so not a message. */
const ENDONYM: Record<string, string> = { en: "English", hi: "हिंदी" };

/** The language a switch is on its way to, so the new page can take focus. */
const ARRIVAL_KEY = "nid:language-switch";

/**
 * The same page in the other language (STAGE-0-NOTES §136). A link, since it
 * navigates. Render it only when the build has Hindi (`HINDI`): with one locale
 * there is nothing to switch to and it renders nothing.
 *
 * A plain <a>, not next-intl's Link: the switch must be a full page load.
 * Changing the locale changes the root layout, so React replaces <html>, and
 * the new element has none of what THEME_SCRIPT set on the old one before first
 * paint — data-theme, data-appearance, data-contrast, data-a11y,
 * data-text-size. As a soft navigation the page came up unthemed, Accessibility
 * settings off, until a reload (production, 14 Dec 2026). A full load runs the
 * head script again. Every other link stays a soft navigation: within a locale
 * the root layout, and so <html>, persists.
 *
 * It sits in the header at every width, where Apply was (decided 11 Dec
 * 2026; the header lost Apply altogether in §143): the अ/A icon, the same in
 * both languages, drawn as an icon button size="header" beside Accessibility
 * and Search.
 */
export function LanguageSwitch() {
  const locale = useLocale();
  const t = useTranslations("LanguageSwitch");
  // next-intl's pathname has no locale segment: "/about" on /en/about and on
  // /hi/about alike, so the same path under the other locale is the same page.
  const pathname = normalise(usePathname());
  const other = routing.locales.find((l) => l !== locale);

  // A switch loads a new document, so nothing held in a component survives to
  // the new page. The page being left writes down where it is going; the new
  // page's switch reads it once and sends focus to <main>, as a menu link does
  // (MainMenu). Without it focus fell back to <body>, and the next Tab started
  // again at the skip link.
  useEffect(() => {
    let arrived = false;
    try {
      arrived = sessionStorage.getItem(ARRIVAL_KEY) === locale;
      if (arrived) sessionStorage.removeItem(ARRIVAL_KEY);
    } catch {
      // Blocked storage: focus stays where the browser puts it.
    }
    if (arrived) document.getElementById(MAIN_ID)?.focus({ preventScroll: true });
  }, [locale]);

  if (!other) return null;

  return (
    <a
      href={getPathname({ href: pathname, locale: other })}
      hrefLang={other}
      onClick={(event) => {
        // A click that opens a new tab or window leaves this tab where it is,
        // and a note left behind would pull focus on a later visit.
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        try {
          sessionStorage.setItem(ARRIVAL_KEY, other);
        } catch {
          // As above.
        }
      }}
      title={ENDONYM[other]}
      className={iconButtonClass("header", "primary")}
    >
      <Icon name="language" className={ICON_SIZE.header} />
      {/* Visually hidden text, not an aria-label: the endonym first, in its
          own language so a screen reader speaks it in the right voice, then
          the sentence in the page's. An aria-label could carry only one lang. */}
      <span className="sr-only">
        <span lang={other}>{ENDONYM[other]}</span>, {t("name")}
      </span>
    </a>
  );
}
