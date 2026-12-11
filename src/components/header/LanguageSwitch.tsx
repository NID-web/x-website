"use client";

import { useEffect } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { MAIN_ID } from "@/components/spine/Main";
import { normalise } from "@/lib/nav-trail";
import { PILL_LINK } from "@/components/header/pill";

/** Each language named in itself. The same word on every page, so not a message. */
const ENDONYM: Record<string, string> = { en: "English", hi: "हिंदी" };

/** The language a switch is on its way to, so the new page can take focus. */
const ARRIVAL_KEY = "nid:language-switch";

/**
 * The same page in the other language (STAGE-0-NOTES §136). A link, since it
 * navigates. Render it only when the build has Hindi (`HINDI`): with one locale
 * there is nothing to switch to and it renders nothing.
 *
 * It sits in Apply's place in the header, at every width, in Apply's pill
 * (decided 11 Dec 2026).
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
      className={PILL_LINK}
    >
      {/* The endonym first, in its own language, so the visible label starts
          the accessible name (WCAG 2.5.3) and a screen reader speaks it in
          the right voice. An aria-label would replace both and could carry
          only one lang. */}
      <span lang={other}>{ENDONYM[other]}</span>
      <span className="sr-only">, {t("name")}</span>
    </Link>
  );
}
