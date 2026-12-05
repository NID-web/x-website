// The Knowledge Management Centre's places on this site, by what links to them:
// the menu rows, the Home tile, Gandhinagar's facilities row. Built here as
// /kmc and /kmc/e-resources since the 4 Dec 2026 meeting with NID, which
// brought KMC into scope and reversed §85's "KMC is nid.edu's" (STAGE-0-NOTES
// §125). The catalogue, e-databases, e-books and journals stay external systems
// the pages link out to.
//
// Every fragment is a section anchor on /kmc, set by the route
// (src/app/[locale]/kmc/page.tsx); renaming one there orphans the link here.
const LANDING = "/kmc";

export const KMC = {
  landing: LANDING,
  designClassics: `${LANDING}#design-classics`,
  database: `${LANDING}#kmc-database`,
  services: `${LANDING}#services`,
  guidelines: `${LANDING}#guidelines`,
  eResources: `${LANDING}/e-resources`,
} as const;
