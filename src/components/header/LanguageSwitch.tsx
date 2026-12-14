"use client";

import { useEffect } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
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

  // A switch remounts the whole tree under [locale]/layout.tsx, header and
  // drawer included, so nothing held in a component survives to the new page.
  // The page being left writes down where it is going; the new page's switch
  // reads it once and sends focus to <main>, as a menu link does (MainMenu).
  // Without it focus fell back to <body>, and the next Tab started again at the
  // skip link.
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
    <Link
      href={pathname}
      locale={other}
      hrefLang={other}
      onClick={() => {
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
    </Link>
  );
}
