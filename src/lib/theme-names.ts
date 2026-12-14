import { getTranslations } from "next-intl/server";
import { THEME_LABELS, THEME_NAME_KEY } from "@/lib/nav-content";
import type { Theme } from "@/lib/theme-constants";

export type ThemeNamer = (theme: Theme) => string;

/** The English names, THEME_LABELS. */
export const themeName: ThemeNamer = (theme) => THEME_LABELS[theme];

/** The names in the render's language, from the ThemeName messages (STAGE-0-
 *  NOTES §136); a hidden theme, which has no message, keeps its English name.
 *  Call it as `HINDI ? await themeNames() : themeName`, as campusNames: with
 *  one locale the English names need no await, and an extra await moves a
 *  component's RSC rows (src/i18n/format.ts). The client reads the same
 *  messages through useThemeName (src/components/header/labels.ts). */
export async function themeNames(): Promise<ThemeNamer> {
  const t = await getTranslations("ThemeName");
  return (theme) => {
    const key = THEME_NAME_KEY[theme];
    return key ? t(key) : THEME_LABELS[theme];
  };
}
