// Resources and its labs (STAGE-0-NOTES §104): the lab list, and the parts of
// their pages that come from it rather than from one document — a lab's band,
// its heading and its Faculty row, and the Sitemap's lab order. getPage calls
// these; the pages themselves still come from getPage, CMS first, like every
// page.
//
// The groups are the CMS's since §195: the STRUCTURED lab lists of the
// `resources` document, in its order, under its titles. In a LIVE build nothing
// here reads the fixture's LAB_GROUPS, which is the FIXTURE build's copy.
import { cmsMode, logDetail } from "@/lib/api/build-mode";
import { cmsFetch } from "@/lib/api/client";
import { isContentItems } from "@/lib/api/types";
import type { PageResponse } from "@/lib/content-model";
import { FACULTY_LABEL, FIXTURE_LABS, LAB_GROUPS, labPage, resourcesLanding } from "@/lib/content/fixtures/resources";
import { registerBuiltParams } from "@/lib/content/links";
import { renderMemo } from "@/lib/content/render-memo";
import { markStatic, type StaticSlots } from "@/lib/static-markers";
import type { PageMergeConfig } from "@/lib/content/page-adapter";
import { labPageId } from "@/lib/content/pages";
import { pageDocument } from "@/lib/content/published";
import {
  LAB_CONTENT_TYPE,
  LAB_ROUTE,
  REFUSED_LAB_HEROES,
  RESOURCES_PATH,
  RESOURCES_SLUG,
  WITHHELD_LABS,
  labPath,
  labSlugOf,
} from "@/lib/content/resources";

const LIST = `/public/content-items?contentType=${LAB_CONTENT_TYPE}&limit=50`;

export interface LabListing {
  slug: string;
  title: string;
}

/** A list of labs as the `resources` document sends it: its section id, its
 *  title, its labs in its order under their item titles. */
export interface LabGroupListing {
  id: string;
  title: string;
  labs: LabListing[];
}

/** The labs that build: the CMS list minus WITHHELD_LABS, in the list's order
 *  (FIXTURE: the fixture's 18). Registered with the route gate, so the
 *  landing's rows and every band link exactly the pages the route renders —
 *  every function that gates a lab link awaits this first (getPage). Memoised
 *  per render, registered on every render (render-memo.ts). */
const index = renderMemo(async (): Promise<LabListing[]> => {
  const list = await cmsFetch(LIST, isContentItems);
  return list
    ? list.items.filter((item) => !WITHHELD_LABS.has(item.slug)).map(({ slug, title }) => ({ slug, title }))
    : FIXTURE_LABS.map(({ slug, title }) => ({ slug, title }));
});

export async function labIndex(): Promise<LabListing[]> {
  const labs = await index();
  registerBuiltParams(LAB_ROUTE, labs.map((lab) => lab.slug));
  return labs;
}

/** The lab lists, every one, in CMS order (§195): the `resources` document's
 *  STRUCTURED sections of labs. Unpublished, none: every lab still builds, with
 *  no band. FIXTURE: the fixture's LAB_GROUPS. A list's labs are as sent,
 *  withheld ones included; the callers keep the labs that build. One document
 *  read per render (pageDocument is client.ts's cached fetch), every render
 *  calling it itself. */
const groups = renderMemo(async (): Promise<LabGroupListing[]> => {
  const doc = await pageDocument(RESOURCES_SLUG);
  if ("unpublished" in doc) return [];
  if (!doc.api) {
    const titles = new Map(FIXTURE_LABS.map((lab) => [lab.slug, lab.title]));
    return LAB_GROUPS.map((group) => ({
      id: group.id,
      title: group.title,
      labs: group.slugs.map((slug) => ({ slug, title: titles.get(slug) ?? slug })),
    }));
  }
  return [...doc.api.sections]
    .filter((s) => s.type === "STRUCTURED" && s.structuredContentType?.key === LAB_CONTENT_TYPE && s.title?.trim())
    .sort((a, b) => a.orderIndex - b.orderIndex)
    .map((s) => ({
      id: String(s.id),
      title: s.title!.trim(),
      labs: (s.items ?? []).map((item) => ({ slug: item.slug, title: item.title?.trim() || item.slug })),
    }));
});

/** The lab lists, each keeping only the labs that build. */
async function builtGroups(): Promise<LabGroupListing[]> {
  const built = new Set((await labIndex()).map((lab) => lab.slug));
  return (await groups()).map((group) => ({ ...group, labs: group.labs.filter((lab) => built.has(lab.slug)) }));
}

/** The labs that build, flat, in the lists' order (the landing's order), each
 *  once: the Sitemap's Resources section (§106). A lab in no list follows, in
 *  the lab list's order: it has a page, so the Sitemap names it. */
export async function labsInGroupOrder(): Promise<LabListing[]> {
  const listed = new Map<string, LabListing>();
  for (const lab of (await builtGroups()).flatMap((group) => group.labs)) {
    if (!listed.has(lab.slug)) listed.set(lab.slug, lab);
  }
  return [...listed.values(), ...(await labIndex()).filter((lab) => !listed.has(lab.slug))];
}

/** The fixture for a Resources path not in FIXTURES: the landing, built from
 *  the lists (its board; in LIVE the document's sections replace it, `body:
 *  "cms"`), or a lab — its fixture copy, or for a lab the CMS added since, an
 *  empty page its document fills. Undefined for any other path, and for a lab
 *  that does not build. */
export async function resourcesFixture(path: string): Promise<PageResponse | undefined> {
  if (path === RESOURCES_PATH) return resourcesLanding(await builtGroups());
  const slug = labSlugOf(path);
  if (!slug) return undefined;
  const listing = (await labIndex()).find((lab) => lab.slug === slug);
  if (!listing) return undefined;
  const copy = FIXTURE_LABS.find((lab) => lab.slug === slug);
  return labPage(copy ?? { slug, id: slug, title: listing.title, blocks: [], contacts: [], people: [] });
}

/** One rule for every lab document (§104): no standfirst (heroText is an
 *  excerpt of block 1, logged unused), About whole, the named person a
 *  key-info row, the small heroes refused, and the document's contacts and
 *  heroes whole — empty means empty, never the fixture's (§127). TODO(review): when RS4 brings a
 *  real heroText, `intro: "heroText"`, CTL's way (§103). */
export function labConfig(path: string): PageMergeConfig | undefined {
  const slug = labSlugOf(path);
  if (!slug) return undefined;
  return {
    slug,
    intro: "static",
    namedContacts: "nameRow",
    rejectMedia: REFUSED_LAB_HEROES,
    sections: { "section-lab-about": { textTitle: "About" } },
  };
}

/** A lab's parts from the lists: its band, the other labs of the first list
 *  that names it, in CMS order, and that list's title, the band's heading
 *  (`bandParent`). A lab in no list gets no band, logged: no group is
 *  invented. In the FIXTURE build only, the Faculty row (none for Other
 *  Resources) ahead of the key info. In LIVE a lab's key info is its
 *  document's `facts` and named contacts (§137, §196): an editor adds
 *  "Faculty" as a fact, and nothing here stands in while none is sent. */
export async function withLabParts(
  path: string,
  response: PageResponse,
  staticSlots: StaticSlots,
): Promise<{ response: PageResponse; bandParent?: string }> {
  const slug = labSlugOf(path);
  if (!slug) return { response };
  const group = (await builtGroups()).find((g) => g.labs.some((lab) => lab.slug === slug));
  if (!group) logDetail(`[cms] ${path}: in no lab list of the ${RESOURCES_SLUG} document, so no band`);
  const siblingBand = (group?.labs ?? [])
    .filter((lab) => lab.slug !== slug)
    .map((lab) => ({ id: labPageId(lab.slug), title: lab.title, href: labPath(lab.slug) }));
  const faculty = cmsMode() === "fixture" ? LAB_GROUPS.find((g) => g.slugs.includes(slug))?.faculty : undefined;
  const keyInfo = faculty ? [{ label: FACULTY_LABEL, value: faculty }, ...response.page.keyInfo] : response.page.keyInfo;
  // markStatic: the band is the CMS's lists. (The FIXTURE build's Faculty row
  // is marked whole with the page, "*".)
  markStatic(staticSlots, "derived.siblingBand", null);
  return {
    response: { ...response, page: { ...response.page, keyInfo }, derived: { ...response.derived, siblingBand } },
    ...(group ? { bandParent: group.title } : {}),
  };
}
