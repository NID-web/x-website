import { useTranslations } from "next-intl";
import { HINDI } from "@/i18n/routing";
import { THEME_LABELS, THEME_NAME_KEY } from "@/lib/nav-content";
import type { Theme } from "@/lib/theme-constants";

type HeaderKey = keyof (typeof import("../../../messages/en.json"))["Header"];

/**
 * The header's own labels, as they were hard-coded before Hindi. With the flag
 * off the Header namespace never reaches the client ([locale]/layout.tsx), so
 * an English-only build renders these, byte for byte what it rendered before.
 * With the flag on every page reads the messages, English ones included, so
 * these must say what en.json's Header group says (STAGE-0-NOTES §136).
 */
const ENGLISH: Record<HeaderKey, string> = {
  home: "National Institute of Design — home",
  theme: "Theme",
  chooseTheme: "Choose a theme",
  light: "Light",
  dark: "Dark",
  learnThemes: "Learn more about the themes",
  search: "Search",
  mainMenu: "Main menu",
  closeMenu: "Close menu",
  menu: "Menu",
};

export function useHeaderLabel(): (key: HeaderKey) => string {
  const t = useTranslations("Header");
  return (key) => (HINDI ? t(key) : ENGLISH[key]);
}

/** A theme's name in the page's language: the ThemeName messages with Hindi,
 *  THEME_LABELS without, for the same reason as the labels above. */
export function useThemeName(): (theme: Theme) => string {
  const t = useTranslations("ThemeName");
  return (theme) => {
    const key = THEME_NAME_KEY[theme];
    return HINDI && key ? t(key) : THEME_LABELS[theme];
  };
}
