// A campus's display name by its page id, from the campus pages' own fixtures —
// the one place the site names a campus ("Ahmedabad", not the CMS's
// "Ahmedabad Campus"). A card's meta line reads it; nothing types the name.
import { getTranslations } from "next-intl/server";
import type { UUID } from "@/lib/content-model";
import { CAMPUS_AHMEDABAD } from "@/lib/content/fixtures/campus-ahmedabad";
import { CAMPUS_BENGALURU } from "@/lib/content/fixtures/campus-bengaluru";
import { CAMPUS_GANDHINAGAR } from "@/lib/content/fixtures/campus-gandhinagar";

export type CampusNamer = (id: UUID) => string | undefined;

const CAMPUSES = [
  [CAMPUS_AHMEDABAD, "ahmedabad"],
  [CAMPUS_GANDHINAGAR, "gandhinagar"],
  [CAMPUS_BENGALURU, "bengaluru"],
] as const;

const NAME: Record<UUID, string> = Object.fromEntries(CAMPUSES.map(([c]) => [c.page.id, c.page.title]));
const KEY: Record<UUID, (typeof CAMPUSES)[number][1]> = Object.fromEntries(
  CAMPUSES.map(([c, key]) => [c.page.id, key]),
);

/** The English name. */
export const campusName: CampusNamer = (id) => NAME[id];

/** The names in the render's language, from the Campus messages (server only:
 *  [locale]/layout.tsx keeps the namespace off the client). Call it as
 *  `HINDI ? await campusNames() : campusName`: with one locale the English
 *  names need no await, and an extra await moves a component's RSC rows
 *  (src/i18n/format.ts). */
export async function campusNames(): Promise<CampusNamer> {
  const t = await getTranslations("Campus");
  return (id) => {
    const key = KEY[id];
    return key ? t(key) : undefined;
  };
}
