// A programme's disciplines, grouped by faculty ONCE, here, at build (the
// archive's rule, STAGE-0-NOTES §66): the page and the card never sort or bucket.
//
// No document lists them. The records come from the list endpoint, and the
// faculty, campuses and seats are only on each record's own `detail`, so every
// record is one request. Both go through cmsFetch, memoised per worker for the
// whole build, so a record is fetched once however many pages read it — and a
// programme reads only its own records.
import type { UUID } from "@/lib/content-model";
import { cmsFetch } from "@/lib/api/client";
import { cardsTag } from "@/lib/api/cms-tags";
import { toMediaAsset } from "@/lib/api/media";
import { disciplineDetail, isContentItems, isPublicContentResponse, type CardRef } from "@/lib/api/types";
import { NOT_A_DISCIPLINE } from "@/lib/content/not-disciplines";
import type { DisciplineCard } from "@/lib/content/editorial";
import { PAGE_ID, pageIdOf, pathOfCmsSlug } from "@/lib/content/pages";

export type ProgrammeLevel = "bdes" | "mdes";

const LIST = "/public/content-items?contentType=discipline&limit=50";

/** The card types a discipline record holds whose cards a page draws: the
 *  discipline page's faculty members, student works and labs, and every
 *  reader's faculty name (types probed 16 Dec 2026; campuses and programme are
 *  read by slug only). Their events refresh every discipline record
 *  (STAGE-0-NOTES §191). */
const DISCIPLINE_CARD_TAGS = ["person", "student_work", "lab_and_facilities", "academic_faculty"].map(cardsTag);

/** A discipline record. Every reader fetches it through here, so every request
 *  for the path carries the same tags (cmsFetch's `extraTags`). */
export function disciplineRecord(slug: string, lang?: string) {
  return cmsFetch(`/public/content/${slug}`, isPublicContentResponse, lang, DISCIPLINE_CARD_TAGS);
}

// sitemap.json's disciplineSlugPattern, `{discipline-slug}-{bdes|mdes}`: the
// record carries no programme field, and this suffix is the stated contract.
const PROGRAMME_PAGE: Record<ProgrammeLevel, UUID> = {
  bdes: PAGE_ID.programmeBdes,
  mdes: PAGE_ID.programmeMdes,
};

// The Foundation Programme is not a card among the disciplines
// (not-disciplines.ts). TODO(review): content — whether the B.Des page mentions
// it at all, and where, is an editorial call.

export interface DisciplineGroup {
  label: string;
  items: DisciplineCard[];
}

/** Every discipline record in the list, or null when it did not arrive. The
 *  faculty directory reads the same list (getFaculty.ts, §82): one request,
 *  shared through the build cache. */
export async function disciplineList(): Promise<CardRef[] | null> {
  return listAll();
}

async function listAll(): Promise<CardRef[] | null> {
  const bySlug = new Map<string, CardRef>();
  for (let page = 1; ; page++) {
    const res = await cmsFetch(`${LIST}&page=${page}`, isContentItems);
    if (!res) return null;
    for (const item of res.items) bySlug.set(item.slug, item);
    const total = res.pagination?.total ?? res.items.length;
    if (!res.items.length || bySlug.size >= total || page >= (res.pagination?.totalPages ?? page)) break;
  }
  return [...bySlug.values()];
}

/** The programme's disciplines grouped by faculty, faculties and disciplines
 *  alphabetical, or null when the list did not arrive (no CMS). */
export async function programmeDisciplines(
  level: ProgrammeLevel,
): Promise<{ groups: DisciplineGroup[]; notes: string[] } | null> {
  const listed = await listAll();
  if (!listed) return null;
  const notes: string[] = [];
  const mine = listed.filter((item) => item.slug.endsWith(`-${level}`) && !NOT_A_DISCIPLINE.has(item.slug));
  const excluded = listed.filter((item) => NOT_A_DISCIPLINE.has(item.slug) && item.slug.endsWith(`-${level}`));
  if (excluded.length) notes.push(`excluded ${excluded.map((e) => e.slug).join(",")}`);

  const records = await Promise.all(
    mine.map((item) => disciplineRecord(item.slug)),
  );
  const byFaculty = new Map<string, DisciplineCard[]>();
  const noImage: string[] = [];
  records.forEach((record, i) => {
    const slug = mine[i]!.slug;
    const detail = record ? disciplineDetail(record) : null;
    if (!record || !detail) {
      notes.push(`dropped ${slug} (${record ? "no detail" : "record unavailable"})`);
      return;
    }
    const faculty = detail.faculty?.title.trim();
    const campuses = detail.campuses.flatMap((c) => {
      const path = pathOfCmsSlug(c.slug);
      const id = path ? pageIdOf(path) : undefined;
      return id ? [id] : [];
    });
    if (!faculty || !campuses.length) {
      notes.push(`dropped ${slug} (${faculty ? "no known campus" : "no faculty"})`);
      return;
    }
    const seats = Number(detail.seats);
    const image = toMediaAsset(record.thumbnail);
    if ("rejected" in image) noImage.push(slug);
    const card: DisciplineCard = {
      id: String(record.id),
      name: detail.shortName?.trim() || (record.title ?? mine[i]!.title),
      slug,
      programme: PROGRAMME_PAGE[level],
      campus: campuses[0]!,
      campuses,
      ...(Number.isFinite(seats) && seats > 0 ? { seats } : {}),
      ...("asset" in image ? { image: image.asset } : {}),
    };
    byFaculty.set(faculty, [...(byFaculty.get(faculty) ?? []), card]);
  });
  if (noImage.length) notes.push(`no image ${noImage.join(",")}`);

  // TODO(review): content — the CMS has no order field for faculties or
  // disciplines, so both are alphabetical (the B.Des board's faculty order is
  // too; its disciplines within a faculty are not).
  const groups = [...byFaculty]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, items]) => ({ label, items: items.sort((a, b) => a.name.localeCompare(b.name)) }));
  return { groups, notes };
}
