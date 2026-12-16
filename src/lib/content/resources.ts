// Resources and its labs (STAGE-0-NOTES §104): the routes, the build set's
// exclusions and the legacy ids. Data only; the list and the pages are
// getResources.ts's. The labs' grouping and order are the CMS's, the lists in
// the `resources` document (§195); the FIXTURE build's copy is
// fixtures/resources.ts's LAB_GROUPS.

export const RESOURCES_PATH = "/programmes/resources";
/** The landing's CMS document: its STRUCTURED lab lists are the groups. */
export const RESOURCES_SLUG = "resources";
export const LAB_ROUTE = "/programmes/resources/[slug]";
/** The labs' content type in the CMS. */
export const LAB_CONTENT_TYPE = "lab_and_facilities";

/** A lab's route is its CMS slug under /programmes/resources: one rule, no
 *  table, so a lab the CMS adds builds with no code change (the articles'
 *  precedent, §59). */
export const labPath = (slug: string) => `${RESOURCES_PATH}/${slug}`;

/** The slug of a lab path, or undefined for any other path. */
export function labSlugOf(path: string): string | undefined {
  const match = /^\/programmes\/resources\/([^/]+)$/.exec(path);
  return match?.[1];
}

/** `lab_and_facilities` items never built: seed records (generic text, contacts
 *  nid.edu does not list, heroes with no alt text), published with the 21 Sep
 *  seed batch. Named, never guessed by publish date: the list keeps them out,
 *  so a seed un-withheld would build. TODO(review): backend — unpublish them
 *  (RS1). */
export const WITHHELD_LABS: ReadonlySet<string> = new Set(["photography-studio", "wood-workshop"]);

/** nid.edu's lab ids (academics/resource/<id>.html) → the lab's CMS slug, its
 *  route here. The Academics redirects read this table. */
export const LEGACY_LAB_IDS: Readonly<Record<number, string>> = {
  4: "design-vision-centre",
  9: "apparel-design-workshop",
  10: "information-technology-it-centre",
  11: "animation-film-design-lab",
  12: "ceramic-and-glass-design-labs",
  13: "exhibition-design-studio-and-lab",
  14: "film-and-video-communication-fvc-labs",
  15: "user-centered-design-lab",
  16: "textile-design-weaving-labs",
  17: "lifestyle-accessory-design-workshop-studio",
  18: "toy-and-game-design-studio",
  19: "clay-studio-cintiq-lab-studio",
  20: "physical-computing-lab",
  21: "skill-development-lab-ahmedabad",
  22: "skill-development-lab-nid-bangalore",
  23: "photography-lab-ahmedabad",
  24: "dyeing-and-printing-studio-and-lab",
  25: "av-lab-nid-bengaluru",
};

/** Lab heroes refused by media id (§77): the card photos under 400px wide,
 *  which the 1038px hero crop at 1440 enlarges past legibility (measured: AV
 *  Lab's 225px reads as blocks). A new upload has a new id and shows with no
 *  code change. TODO(review): backend — originals at least 1600px wide (RS6). */
export const REFUSED_LAB_HEROES = [
  "cmuaoouw300007bpdy9eodj2p", // lab-av-lab-nid-bengaluru.png, 225 × 168
  "cmuaoo7eh000020pdvegir163", // lab-physical-computing-lab.png, 369 × 277
  "cmuaon0vl0000rlpd1qhjeipt", // lab-information-technology-it-centre.png, 393 × 295
] as const;
