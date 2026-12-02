// The Foundation Programme is the common first year every B.Des student takes.
// The CMS stores it as a discipline record under a faculty of its own
// ("Foundation Programme", 128 seats), but it is neither: NID has six faculty
// streams (§110), and their disciplines are the whole list (STAGE-0-NOTES §109).
// Every place that lists or groups disciplines, or the faculties they sit in,
// drops it through this set: the B.Des cards, the faculty directory, the campus
// pages.
export const NOT_A_DISCIPLINE: ReadonlySet<string> = new Set(["foundation-programme-bdes"]);
