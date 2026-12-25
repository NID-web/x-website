// The faculty directory (/people/faculty, four views), grouped ONCE, here, at
// build (§66's rule): the page and the cards never sort or bucket.
//
// No single CMS source has the groupings. The `faculty` document lists the
// people (name, role line, portrait); the person records carry no campus or
// design faculty, and the list endpoint sends no detail at all (§81). The
// DISCIPLINE records do: each names its campus, its design faculty and its
// faculty members. So a person's discipline, campus and design faculty are
// read from the disciplines that list them — data the CMS holds, never a
// hand-made table (STAGE-0-NOTES §82). The discipline list and the programme
// records are the programme pages' own requests, shared through the build cache
// (§71); this adds the faculty document and the Foundation Programme's record.
import { logDetail } from "@/lib/api/build-mode";
import { cache } from "react";
import { getTranslations } from "next-intl/server";
import type { LabelValue, MediaAsset, Person, Section, UUID } from "@/lib/content-model";
import { cmsFetch, markOwnDocument } from "@/lib/api/client";
import { hasTranslationOf } from "@/lib/api/lang";
import { PAGES_TAG } from "@/lib/api/cms-tags";
import { toMediaAsset } from "@/lib/api/media";
import { disciplineDetail, isPublicContentResponse, personDetail } from "@/lib/api/types";
import { joinBlocks, plainText, richParagraphs } from "@/lib/content/format";
import { registerBuiltParams } from "@/lib/content/links";
import { renderMemo } from "@/lib/content/render-memo";
import { campusName, campusNames } from "@/lib/content/campus-names";
import { HINDI } from "@/i18n/routing";
import {
  FACULTY_VIEWS,
  facultyMemberPath,
  facultyViewPath,
  type FacultyView,
} from "@/lib/content/faculty-views";
import {
  FACULTY_FIXTURE,
  type FacultyDisciplineSource,
  type FacultyPersonSource,
} from "@/lib/content/fixtures/faculty";
import { disciplineList, disciplineRecord } from "@/lib/content/getDisciplines";
import { NOT_A_DISCIPLINE } from "@/lib/content/not-disciplines";
import { parentLink, type BackLink } from "@/lib/content/parent";
import type { PageData } from "@/lib/content/getPage";
import { PAGE_ID, pageIdOf, pathOfCmsSlug } from "@/lib/content/pages";
import { auditSummary, gatePage, logMissingRoutes } from "@/lib/content/route-gate";
import { staticSlotsOf } from "@/lib/static-markers";
import { publishedIndex } from "@/lib/content/published";
import { matchTitle, withMatchTitles } from "@/lib/content/match-titles";

const DOCUMENT_SLUG = "faculty";
const DOCUMENT = `/public/content/${DOCUMENT_SLUG}`;
/** It holds every person's card, so it refreshes as the page documents do (§191). */
const DOCUMENT_TAGS = [PAGES_TAG];

/** A group as the rail renders it: the model's `{ label, items }` plus the
 *  discipline view's second line (its campus). Front-end only; still the
 *  model's shape where `groupedItems` is typed. */
export interface FacultyGroup {
  label: string;
  sublabel?: string;
  items: Person[];
}

interface Directory {
  title: string;
  people: Person[];
  /** FIXTURE only: each person's copied bio and email (the member pages). */
  sources: Map<string, FacultyPersonSource>;
  disciplines: FacultyDisciplineSource[];
  live: boolean;
  notes: string[];
}

// The site's campus order — the campus pages' and the menu's.
const CAMPUS_ORDER: UUID[] = [PAGE_ID.campusAhmedabad, PAGE_ID.campusGandhinagar, PAGE_ID.campusBengaluru];

/** Sorting only: a leading "Dr"/"Dr." is ignored, never removed from display. */
const sortKey = (name: string) => name.replace(/^dr\.?\s+/i, "").trim();
const byName = (a: Person, b: Person) => sortKey(a.name).localeCompare(sortKey(b.name));

function toPerson(source: FacultyPersonSource): Person {
  return {
    id: source.slug,
    name: source.name,
    slug: source.slug,
    role: "faculty",
    ...(source.role ? { designation: source.role } : {}),
    ...(source.photo ? { photo: source.photo } : {}),
  };
}

/** The people and the disciplines, from the CMS or the fixture — once per
 *  render (render-memo.ts): the directory, the member index and every member
 *  page read the same answer. */
const directoryOnce = renderMemo(readDirectory);
// publishedIndex() rides along, outside the memo so every render registers it:
// every faculty page and every page that awaits facultyIndex() (getPage,
// getDiscipline) then gates links knowing which CMS-owned pages are not
// published (published.ts, §127).
const directory = async () => (await Promise.all([directoryOnce(), publishedIndex()]))[0];

async function readDirectory(): Promise<Directory> {
  const notes: string[] = [];
  const doc = await cmsFetch(DOCUMENT, isPublicContentResponse, undefined, DOCUMENT_TAGS);
  if (!doc) {
    return {
      title: FACULTY_FIXTURE.title,
      people: FACULTY_FIXTURE.people.map(toPerson),
      sources: new Map(FACULTY_FIXTURE.people.map((p) => [p.slug, p])),
      disciplines: FACULTY_FIXTURE.disciplines,
      live: false,
      notes,
    };
  }

  const list = doc.sections.find((s) => s.type === "STRUCTURED" && s.structuredContentType?.key === "person");
  const items = list?.items ?? [];
  const noPhoto: string[] = [];
  const people = items.map((item): Person => {
    // The person's name is the portrait's alt when the CMS gives none (§12).
    const photo = toMediaAsset(item.thumbnail, { altFallback: item.title });
    if ("rejected" in photo) noPhoto.push(item.slug);
    return toPerson({
      slug: item.slug,
      name: item.title,
      ...(item.heroText?.trim() ? { role: item.heroText.trim() } : {}),
      ...("asset" in photo ? { photo: photo.asset } : {}),
    });
  });
  if (noPhoto.length) notes.push(`no portrait ${noPhoto.join(",")}`);

  // The programme records (`-bdes`, `-mdes`), less the Foundation Programme:
  // not a discipline, and its record's faculty is not a design faculty
  // (not-disciplines.ts). The people only it lists fall to "Other faculty".
  // A record with no programme suffix is a stray duplicate ("digital-game-design"
  // filed under the wrong faculty, "film-and-video-communication"; both deleted
  // from the CMS 2 Dec 2026, §109) — skipped, never fetched, should one return.
  const listed = (await disciplineList()) ?? [];
  const isProgramme = (slug: string) => /-(bdes|mdes)$/.test(slug) && !NOT_A_DISCIPLINE.has(slug);
  const programme = listed.filter((i) => isProgramme(i.slug));
  const skipped = listed.filter((i) => !isProgramme(i.slug)).map((i) => i.slug);
  if (skipped.length) notes.push(`skipped ${skipped.join(",")} (no programme suffix, or not a discipline)`);
  const records = await Promise.all(
    programme.map((i) => disciplineRecord(i.slug)),
  );
  const disciplines: FacultyDisciplineSource[] = [];
  records.forEach((record, i) => {
    const slug = programme[i]!.slug;
    const detail = record ? disciplineDetail(record) : null;
    const campus = detail?.campuses.flatMap((c) => {
      const path = pathOfCmsSlug(c.slug);
      const id = path ? pageIdOf(path) : undefined;
      return id ? [id] : [];
    })[0];
    const faculty = detail?.faculty?.title.trim();
    if (!record || !detail || !campus || !faculty) {
      notes.push(`discipline ${slug} unused (${!record ? "unavailable" : !detail ? "no detail" : !campus ? "no known campus" : "no faculty"})`);
      return;
    }
    disciplines.push({
      slug,
      name: detail.shortName?.trim() || record.title?.trim() || slug,
      campus,
      faculty,
      members: detail.facultyMembers.map((m) => m.slug),
    });
  });
  return { title: doc.title?.trim() || FACULTY_FIXTURE.title, people, sources: new Map(), disciplines, live: true, notes };
}

interface Grouped {
  title: string;
  people: Person[];
  views: Record<FacultyView, FacultyGroup[]>;
  /** Each person's design faculties and campuses, from the same merged
   *  disciplines the views group by — a member page and the directory read one
   *  derivation and cannot disagree (§83). Alphabetical / the site's order. */
  memberships: Map<string, { faculties: string[]; campuses: UUID[] }>;
  live: boolean;
}

/** All four views, built once per render (render-memo.ts). */
async function facultyDirectory(): Promise<Grouped> {
  // publishedIndex(): registered on every render, memo or not (render-memo.ts).
  return (await Promise.all([grouped(), publishedIndex()]))[0];
}

const grouped = renderMemo(async (): Promise<Grouped> => {
  const [d, t] = await Promise.all([directory(), getTranslations("Faculty")]);
  // No await for the campus names in an English-only build (campus-names.ts).
  const nameOf = HINDI ? await campusNames() : campusName;
  const notes = [...d.notes];
  const bySlug = new Map(d.people.map((p) => [p.slug, p]));

  // A discipline is its name at a campus: the B.Des and M.Des records of one
  // discipline list the same people, and merge here.
  const merged = new Map<string, { name: string; campus: UUID; faculty: string; members: Set<string> }>();
  for (const dsc of d.disciplines) {
    const key = `${dsc.name}\u0000${dsc.campus}`;
    const at = merged.get(key);
    if (at && at.faculty !== dsc.faculty) notes.push(`${dsc.slug}: design faculty "${dsc.faculty}", its pair says "${at.faculty}" (kept)`);
    const entry = at ?? { name: dsc.name, campus: dsc.campus, faculty: dsc.faculty, members: new Set<string>() };
    dsc.members.forEach((m) => entry.members.add(m));
    merged.set(key, entry);
  }
  const disciplines = [...merged.values()];

  // People a discipline lists who are not in the faculty list are not shown.
  const outside = [...new Set(disciplines.flatMap((x) => [...x.members]).filter((m) => !bySlug.has(m)))];
  if (outside.length) notes.push(`not in the faculty list, not shown: ${outside.sort().join(",")}`);

  const membersOf = (slugs: Iterable<string>) =>
    [...slugs].flatMap((s) => bySlug.get(s) ?? []).sort(byName);
  const grouped = new Set(disciplines.flatMap((x) => [...x.members]));
  const ungrouped = d.people.filter((p) => !grouped.has(p.slug)).sort(byName);
  for (const p of ungrouped) notes.push(`"Other faculty": ${p.slug} (in no discipline)`);
  const other: FacultyGroup[] = ungrouped.length ? [{ label: t("otherFaculty"), items: ungrouped }] : [];

  const discipline: FacultyGroup[] = disciplines
    .sort((a, b) => a.name.localeCompare(b.name) || CAMPUS_ORDER.indexOf(a.campus) - CAMPUS_ORDER.indexOf(b.campus))
    .map((x) => ({ label: x.name, sublabel: nameOf(x.campus), items: membersOf(x.members) }))
    .filter((g) => g.items.length);

  const campus: FacultyGroup[] = CAMPUS_ORDER.map((id) => ({
    label: nameOf(id) ?? id,
    items: membersOf(new Set(disciplines.filter((x) => x.campus === id).flatMap((x) => [...x.members]))),
  })).filter((g) => g.items.length);

  const faculties = [...new Set(disciplines.map((x) => x.faculty))].sort((a, b) => a.localeCompare(b));
  const faculty: FacultyGroup[] = faculties
    .map((f) => ({
      label: f,
      items: membersOf(new Set(disciplines.filter((x) => x.faculty === f).flatMap((x) => [...x.members]))),
    }))
    .filter((g) => g.items.length);

  const letters = new Map<string, Person[]>();
  for (const p of [...d.people].sort(byName)) {
    const letter = sortKey(p.name).charAt(0).toUpperCase();
    letters.set(letter, [...(letters.get(letter) ?? []), p]);
  }
  const name: FacultyGroup[] = [...letters].map(([label, items]) => ({ label, items }));

  const memberships = new Map(
    d.people.map((p) => {
      const mine = disciplines.filter((x) => x.members.has(p.slug));
      return [
        p.slug,
        {
          faculties: [...new Set(mine.map((x) => x.faculty))].sort((a, b) => a.localeCompare(b)),
          campuses: CAMPUS_ORDER.filter((id) => mine.some((x) => x.campus === id)),
        },
      ] as const;
    }),
  );

  if (d.live) {
    const count = discipline.reduce((n, g) => n + g.items.length, 0);
    notes.push(`discipline view ${discipline.length} groups / ${count} cards`);
  }
  // Printed once per build process, not once per view.
  logDetail(
    `[cms] /people/faculty (directory): ${d.live ? "faculty document + discipline records" : "fixture"} · ${d.people.length} people` +
      (notes.length ? ` · ${notes.join(" · ")}` : ""),
  );
  return {
    title: d.title,
    people: d.people,
    views: {
      discipline: [...discipline, ...other],
      name,
      campus: [...campus, ...other],
      faculty: [...faculty, ...other],
    },
    memberships,
    live: d.live,
  };
});

/** One view of the directory as a page, gated, its groups beside it. cache():
 *  generateMetadata and the page both call it; one log line per render. */
export const getFaculty = cache(async (view: FacultyView): Promise<PageData> => {
  // Every view re-renders on its next load after the directory document is
  // edited (§210); its people's records only refresh it in the background.
  const [dir, t] = await Promise.all([facultyDirectory(), getTranslations("Faculty"), facultyIndex(), markOwnDocument(DOCUMENT_SLUG)]);
  // The back link's parent (§186): the directory document's, the request
  // facultyDirectory made.
  const parent = dir.live ? await parentLink(await cmsFetch(DOCUMENT, isPublicContentResponse, undefined, DOCUMENT_TAGS)) : null;
  const spec = FACULTY_VIEWS.find((v) => v.key === view)!;
  const sectionId = `section-faculty-${view}`;
  const groups = dir.views[view];
  const items = [...new Map(groups.flatMap((g) => g.items).map((p) => [p.slug, p])).values()];
  const section: Extract<Section, { type: "rail" }> = {
    id: sectionId,
    page: PAGE_ID.peopleFaculty,
    order: 1,
    type: "rail",
    groupBy: spec.groupBy,
    // The groups are the headings; the page title already says "Faculty".
    title: "",
    items,
    links: [],
    contacts: [],
  };
  const path = facultyViewPath(view);
  const label = t(`views.${view}`);
  const { response, audit } = gatePage({
    page: {
      id: PAGE_ID.peopleFaculty,
      title: dir.title,
      slug: "faculty",
      parent: PAGE_ID.people,
      template: "secondary",
      utility: "filter",
      keyInfo: [],
      hero: [],
      sections: [section],
      contacts: [],
      seoTitle: `${dir.title}: ${label}`,
      publishedAt: "2026-10-03T00:00:00+05:30",
    },
    derived: {
      menuTree: [],
      breadcrumb: [],
      backNav: { label: "People", href: "/people" },
      subPageLinks: [],
      // "Browse faculty by": the other views, then all of People.
      siblingBand: [
        ...FACULTY_VIEWS.filter((v) => v.key !== view).map((v) => ({
          id: `faculty-view-${v.key}`,
          title: t(`views.${v.key}`),
          href: facultyViewPath(v.key),
        })),
        { id: PAGE_ID.people, title: t("allPeople"), href: "/people" },
      ],
    },
  });
  logDetail(
    `[cms] ${path}: ${groups.length} groups · ${groups.reduce((n, g) => n + g.items.length, 0)} cards (${items.length} people)` +
      ` · ${auditSummary(audit)}`,
  );
  logMissingRoutes(path, audit);
  return {
    ...response,
    groupedItems: { [sectionId]: groups },
    ...(parent ? { parent } : {}),
    staticSlots: staticSlotsOf(path, dir.live ? {} : { "*": "fixture" }, { ...response, parent }),
  };
});

// ── Member pages (/people/faculty/[slug], STAGE-0-NOTES §83) ──────────────

/** The faculty list's slugs, registered with the route gate, so a PersonCard
 *  links exactly the member pages generateStaticParams builds. The list comes
 *  from the CMS, so — like the article index (§59) — every function that gates
 *  person cards awaits this first: getPage, getDiscipline, getFaculty. */
export async function facultyIndex(): Promise<string[]> {
  const slugs = (await directory()).people.map((p) => p.slug);
  registerBuiltParams("/people/faculty/[slug]", slugs);
  return slugs;
}

/** A member's posts from the Responsibilities blocks, as the editor wrote them
 *  (STAGE-0-NOTES §211): one per list item and one per paragraph, in order,
 *  a line above or below a list in the same block included (§216). Every post
 *  shows, the role line included, and the same post twice shows once (case and
 *  spacing ignored). Until §211 a block that equalled the role line was hidden,
 *  but the same line inside a list was not, so the section looked random to the
 *  editors and could vanish. */
function postLines(blocks: readonly string[]): string[] {
  const seen = new Set<string>();
  return blocks
    .flatMap((html) => richParagraphs(html).text.split("\n\n"))
    .flatMap((part) => {
      const items = [...part.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => m[1]!);
      return items.length ? items : [part];
    })
    .map((line) => line.trim())
    .filter((line) => {
      const key = plainText(line).text.replace(/\s+/g, " ").trim().toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

/** A member page, with the portrait the template draws beside the key info.
 *  null for a slug not in the faculty list. */
export const getFacultyMember = cache(
  async (slug: string): Promise<(PageData & { portrait?: MediaAsset }) | null> => {
    const [dir, d, tKey] = await Promise.all([
      facultyDirectory(),
      directory(),
      getTranslations("KeyInfo"),
      facultyIndex(),
      // The page re-renders on its next load after the person's record is edited (§210).
      markOwnDocument(slug),
    ]);
    const nameOf = HINDI ? await campusNames() : campusName;
    const person = dir.people.find((p) => p.slug === slug);
    if (!person) return null;
    const path = facultyMemberPath(slug);
    const notes: string[] = [];

    // The record: one request, already made by the discipline page that lists
    // this person (§71 cache) — new only for the four no discipline page names.
    let bio: string | undefined;
    let email: string | undefined;
    let responsibilities: string[] = [];
    // Every other section the record sends ("Areas of Expertise"), in CMS order (§208).
    const extras: Array<{ id: number; title: string; body: string }> = [];
    // Where Responsibilities sits among them: how many came before it (§214).
    // Unset, it goes last (FIXTURE, or a record without one).
    let responsibilitiesAt: number | undefined;
    let hero: MediaAsset[] = [];
    let translated: { hasTranslation?: boolean } = {};
    // The back link's parent (§186): the person record's.
    let parent: BackLink | null = null;
    if (dir.live) {
      const record = await cmsFetch(`/public/content/${slug}`, isPublicContentResponse);
      translated = hasTranslationOf(record);
      parent = await parentLink(record);
      const detail = record ? personDetail(record) : null;
      if (!record || !detail) notes.push(record ? "no person detail" : "record unavailable");
      bio = detail?.bio?.trim() || undefined;
      email = detail?.email?.trim() || undefined;
      // The person's own hero, when an editor gave them one (§199). No alt
      // fallback: it may show a place, which the person's name would misname.
      // One without alt text is skipped and logged.
      hero = (record?.hero ?? []).flatMap((ref) => {
        const media = ref.mimeType?.startsWith("video/") ? { rejected: ref.mimeType } : toMediaAsset(ref);
        if ("asset" in media) return [media.asset];
        notes.push(`hero ${ref.id} not shown (${media.rejected})`);
        return [];
      });
      // "Responsibilities" is the posts, as written (§211). Every other section
      // shows under its own title (§208), except "Profile (Hindi)", which
      // waits for a `hi` locale, logged.
      // Found through its English twin on /hi (§189): the English page's request.
      const matched = await withMatchTitles(record, () => cmsFetch(`/public/content/${slug}`, isPublicContentResponse, "en"), path);
      // The sections in the editors' order, the CMS's up and down arrows (§214).
      for (const section of [...(matched?.sections ?? [])].sort((a, b) => a.orderIndex - b.orderIndex)) {
        const title = (section.title ?? "").trim();
        if (matchTitle(section) === "Responsibilities") {
          responsibilitiesAt = extras.length;
          responsibilities = [...(section.blocks ?? [])]
            .sort((a, b) => a.orderIndex - b.orderIndex)
            .flatMap((b) => (b.blockType === "TEXT" && b.text?.trim() ? [b.text.trim()] : []));
        } else if (/hindi/i.test(matchTitle(section))) {
          notes.push(`section "${title}" not shown`);
        } else {
          const texts = [...(section.blocks ?? [])]
            .sort((a, b) => a.orderIndex - b.orderIndex)
            .flatMap((b) => (b.blockType === "TEXT" && b.text?.trim() ? [richParagraphs(b.text).text] : []))
            .filter(Boolean);
          // One short line per block is how editors write a list of topics:
          // it reads as one. Anything longer keeps its paragraphs and markup.
          const listed = texts.length > 1 && texts.every((t) => !t.includes("\n") && !/<(ul|ol)\b/.test(t) && t.length <= 160);
          const body = listed ? `<ul>${texts.map((t) => `<li>${t}</li>`).join("")}</ul>` : joinBlocks(texts).body;
          if (title && body) extras.push({ id: section.id, title, body });
          else notes.push(`section "${title}" not shown (${title ? "no text" : "no title"})`);
        }
      }
    } else {
      const source = d.sources.get(slug);
      bio = source?.bio;
      email = source?.email;
      responsibilities = source?.responsibilities ?? [];
    }
    if (!bio) notes.push("no bio");
    if (!email) notes.push("no email");

    const membership = dir.memberships.get(slug) ?? { faculties: [], campuses: [] };
    if (!membership.faculties.length) notes.push("in no discipline: no Faculty or Campus row");
    // Board order: Faculty · Designation · Contact · Campus. Contact is the
    // email alone; ContactList draws it as a mailto row, without its label —
    // the site's convention for a link value (TODO(designer)).
    const keyInfo: LabelValue[] = [
      ...(membership.faculties.length ? [{ label: tKey("faculty"), value: membership.faculties.join(", ") }] : []),
      ...(person.designation ? [{ label: tKey("designation"), value: person.designation }] : []),
      ...(email ? [{ label: tKey("contact"), value: email }] : []),
      ...(membership.campuses.length
        ? [{ label: tKey("campus"), value: membership.campuses.flatMap((id) => nameOf(id) ?? []).join(", ") }]
        : []),
    ];

    const posts = postLines(responsibilities);

    const pageId = `page-people-faculty-${slug}`;
    // Bio first: it is a field, not a section. Then the record's sections in
    // CMS order, Responsibilities among them where the editors put it (§214).
    // Until §214 Responsibilities always came last, whatever the CMS said.
    const written: Section[] = extras.map((extra) => ({
      id: `section-member-cms-${extra.id}`,
      page: pageId,
      order: 2,
      type: "text" as const,
      title: extra.title,
      body: extra.body,
      items: [] as [],
      links: [],
      contacts: [],
    }));
    if (posts.length) {
      // The CMS's posts as one list, unclamped. TODO(designer): the board has
      // no Responsibilities section.
      written.splice(responsibilitiesAt ?? written.length, 0, {
        id: "section-member-responsibilities",
        page: pageId,
        order: 2,
        type: "text",
        title: tKey("responsibilities"),
        body: posts.length > 1 ? `<ul>${posts.map((p) => `<li>${p}</li>`).join("")}</ul>` : posts[0]!,
        items: [],
        links: [],
        contacts: [],
      });
    }
    const sections: Section[] = [
      ...(bio
        ? [
            {
              id: "section-member-bio",
              page: pageId,
              order: 1,
              type: "text" as const,
              title: tKey("bio"),
              body: richParagraphs(bio).text,
              items: [] as [],
              links: [],
              contacts: [],
            },
          ]
        : []),
      ...written.map((section, i) => ({ ...section, order: i + 2 })),
    ];
    const { response, audit } = gatePage({
      page: {
        id: pageId,
        title: person.name,
        slug,
        parent: PAGE_ID.peopleFaculty,
        template: "secondary",
        utility: "back",
        keyInfo,
        // Most people have none, and then there is no box (§83, §199).
        hero,
        sections,
        contacts: [],
        seoTitle: person.name,
        ...(person.designation ? { seoDescription: person.designation } : {}),
        publishedAt: "2026-10-04T00:00:00+05:30",
      },
      derived: {
        menuTree: [],
        breadcrumb: [],
        backNav: { label: dir.title, href: "/people/faculty" },
        subPageLinks: [],
        siblingBand: [],
      },
    });
    logDetail(
      `[cms] ${path}: ${dir.live ? "person record" : "fixture"} · key info ${keyInfo.length}` +
        ` · ${parent ? "backNav←parent" : "backNav static"}` +
        (notes.length ? ` · ${notes.join(" · ")}` : "") +
        ` · ${auditSummary(audit)}`,
    );
    logMissingRoutes(path, audit);
    return {
      ...response,
      ...(person.photo ? { portrait: person.photo } : {}),
      ...translated,
      ...(parent ? { parent } : {}),
      staticSlots: staticSlotsOf(path, dir.live ? {} : { "*": "fixture" }, { ...response, parent }),
    };
  },
);
