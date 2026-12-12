import { useTranslations } from "next-intl";
import { HINDI } from "@/i18n/routing";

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
