// The academic calendar rows that Home's tile and /study's Academic
// Notifications list both show — one list, so the two pages cannot drift apart.
//
// LIVE (§138): the rows are the CMS's featured academic-calendar `event`
// records, one content-items request (ACADEMIC_CALENDAR_LIST) that getHome and
// getPage both make, so the two pages read the same cache entry. Row label is
// the record's `title`, its date the `heroText` exactly as sent ("01 June to
// 05 June 2026"): a display string, never parsed. Editors choose the rows with
// the Featured flag and their order with orderIndex.
//
// ACADEMIC_CALENDAR below is the FIXTURE build's copy of the board's four rows
// (calendar-01, -02, -03 and -05; calendar-04, Graduation Jury Week, is on
// neither board). Static content, not UI strings.
// TODO(review): backend — the records carry machine dates (`eventDates`) but
// no page of their own, so a row still links only to /study's list (§73,
// §121). The FIXTURE rows' dates are the board's wording, not the CMS's.
//
// Pure, and imported by home-content.ts, which a client component imports:
// no request is made here, only the path and the row adapter.
import type { CardRef } from "@/lib/api/types";

/** The rows' request (§138). One path, so Home and /study share one cmsFetch
 *  memo and cache entry; it carries the `event` type and content-items list
 *  tags (cms-tags.ts). No `lang`: client.ts adds it, in the page's language
 *  (§136). */
export const ACADEMIC_CALENDAR_LIST =
  "/public/content-items?contentType=event&taxonomyTermSlug=academic-calendar&isFeatured=true&sort=orderIndex:asc&limit=4";

// The id /study's Academic Notifications list carries, so Home's calendar rows
// can land on it. A fixed id, not the section's: the page adapter may swap a
// section's id for the CMS's (STAGE-0-NOTES §121).
export const ACADEMIC_CALENDAR_ANCHOR = "academic-calendar";

export interface CalendarEntry {
  id: string;
  title: string;
  date: string;
}

export const ACADEMIC_CALENDAR: readonly CalendarEntry[] = [
  { id: "calendar-01-placement-week", title: "Placement week", date: "June 1 to June 5 2026" },
  {
    id: "calendar-02-orientation-for-m-des-b-des-batch-2026-2027",
    title: "Orientation for M.Des & B.Des Batch 2026-2027",
    date: "July 9 & 10 2026",
  },
  { id: "calendar-03-first-semester-commences", title: "First Semester Commences", date: "Mon, July 13 2026" },
  { id: "calendar-05-faculty-meetings", title: "Faculty Meetings", date: "Fri, Aug 7 2026  &  Fri, Oct 16 2026" },
];

/** The calendar rows from the CMS list, in the API's order, text as sent. A
 *  record with no title or no heroText has nothing to show in one of the row's
 *  two lines, and is dropped (noted); the rest stay, however few. */
export function calendarFromItems(items: readonly CardRef[]): { entries: CalendarEntry[]; notes: string[] } {
  const notes: string[] = [];
  const entries: CalendarEntry[] = [];
  for (const item of items) {
    if (!item.title.trim() || !item.heroText?.trim()) {
      notes.push(`${item.slug}: no ${item.title.trim() ? "heroText" : "title"}, row dropped`);
      continue;
    }
    entries.push({ id: item.slug, title: item.title, date: item.heroText });
  }
  return { entries, notes };
}
