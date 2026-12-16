// A rule finds a CMS section by its English title ("Apply", "Hostel"). The
// Hindi documents translate section titles, so on /hi those rules found
// nothing (STAGE-0-NOTES §188). A section keeps its `id` in every language, so
// a non-English document's sections carry the English title of their twin as
// a MATCH title: every by-title lookup reads `matchTitle()`, and everything
// shown reads the section's own title, so a heading on /hi is the Hindi
// document's, never an English one over Hindi text (§189).
import { getLocale } from "next-intl/server";
import { logDetail } from "@/lib/api/build-mode";
import type { PublicContentResponse, Section } from "@/lib/api/types";

/** The title a rule matches a section by: its English twin's on a non-English
 *  page, its own otherwise. */
export function matchTitle(section: Pick<Section, "title" | "matchTitle">): string {
  return (section.matchTitle ?? section.title ?? "").trim();
}

/** Case-insensitive, as every rule always compared. */
export function hasMatchTitle(section: Pick<Section, "title" | "matchTitle">, wanted: string): boolean {
  return matchTitle(section).toLowerCase() === wanted.trim().toLowerCase();
}

/**
 * `api` with each section's match title taken from `english`, the same
 * document in English, by section id. A new object: `api` is a cached response
 * and is never written to. On /en the document is returned as it is and
 * `english` is never called, so English pages make no second lookup.
 *
 * `english` must be a request the build already makes: the English page's own
 * document (pageDocument, cmsFetch with "en"), which the published index or the
 * English render fetches anyway. A section with no English twin keeps its own
 * title for matching, logged; so does every section when the English document
 * did not arrive.
 */
export async function withMatchTitles(
  api: PublicContentResponse,
  english: () => Promise<PublicContentResponse | null | undefined>,
  where: string,
): Promise<PublicContentResponse>;
export async function withMatchTitles(
  api: PublicContentResponse | null,
  english: () => Promise<PublicContentResponse | null | undefined>,
  where: string,
): Promise<PublicContentResponse | null>;
export async function withMatchTitles(
  api: PublicContentResponse | null,
  english: () => Promise<PublicContentResponse | null | undefined>,
  where: string,
): Promise<PublicContentResponse | null> {
  if (!api || (await getLocale()) === "en") return api;
  const en = await english();
  if (!en) {
    logDetail(`[cms] ${where}: no English document, sections matched by their own titles`);
    return api;
  }
  const byId = new Map(en.sections.map((s) => [s.id, s.title]));
  const alone: string[] = [];
  const sections = api.sections.map((s) => {
    if (!byId.has(s.id)) {
      alone.push(`${s.id} "${s.title ?? ""}"`);
      return s;
    }
    return { ...s, matchTitle: byId.get(s.id) ?? "" };
  });
  if (alone.length) logDetail(`[cms] ${where}: no English twin for section ${alone.join(", ")}, matched by its own title`);
  return { ...api, sections };
}
