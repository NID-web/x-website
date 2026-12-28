// What /api/search answers, shared by the route (src/lib/content/search.ts)
// and the search screen (src/components/header/SearchOverlay.tsx). Its own
// module so the browser bundle never reaches the server code.

/** The design's tabs after All, in their order: Programmes, Campuses,
 *  Disciplines, People. */
export const SEARCH_TYPES = ["programme", "campus", "discipline", "person"] as const;
export type SearchType = (typeof SEARCH_TYPES)[number];

/** The backend's limits on `q` (GET /public/search): 400 outside them. */
export const QUERY_MIN = 2;
export const QUERY_MAX = 100;

export interface SearchHit {
  type: SearchType;
  slug: string;
  title: string;
  /** The second line: what it is, then why it matched. */
  meta: string;
  /** Locale-less site path; absent when the record has no built page. */
  href?: string;
}

export interface SearchAnswer {
  counts: Record<SearchType | "all", number>;
  /** Ranked by the backend: best match first, then campus, programme,
   *  discipline, person. */
  items: SearchHit[];
}
