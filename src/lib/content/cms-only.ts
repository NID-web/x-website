// In a LIVE build a CMS-owned page shows only what the CMS sends (STAGE-0-NOTES
// §127, decided 7 Dec 2026). The merge (page-adapter.ts) and the steps after it
// keep the fixture's value in every slot the document does not feed; this pass
// removes those values, so no fixture copy stands in for content the CMS owns.
// It runs only for a page whose document arrived — never in a FIXTURE build,
// which keeps every fixture exactly as before.
//
// Fixture content is found by IDENTITY, as the static markers find it: a value
// the merge replaced is a new object, one it kept is the fixture's own (the
// fixtures are snapshots of the CMS and often equal it word for word, so
// equality would call CMS text static). Two strings cannot be told that way:
// the standfirst, read from the markers' record, and a section's body, read
// from the adapter's record of the bodies the document fed — any other body on
// a fed section is a fixture lead-in over a CMS list.
//
// What stays, by category (§127's table):
//   B — no CMS source yet, kept and still marked static: a key-info row that
//       states a fact (a contact row is the CMS's `contacts`), pull quotes,
//       the Apply button, and the rows getPage adds from static modules.
//   C — front-end structure: links to pages this site builds (a section's
//       page links, RTI's "On this website", News & Events' "Older"),
//       re-marked "structure" so they count with the navigation, not as
//       content.
import type { LabelValue, Link, PageResponse, Section } from "@/lib/content-model";
import type { PublicContentResponse } from "@/lib/api/types";
import { contactCta } from "@/lib/content/links";
import type { PageMergeConfig } from "@/lib/content/page-adapter";
import type { StaticSlots } from "@/lib/static-markers";

/** The model's rule: a section with no body, image, links or items renders
 *  nothing (NID-CONTEXT §8.3; SectionRenderer's). */
export const hasContent = (s: Section) =>
  Boolean(s.body?.trim()) || Boolean(s.image) || s.links.length > 0 || s.items.length > 0;

/** Fixture sections that are links to built routes (C): kept whole. */
const STRUCTURE_SECTIONS = new Set(["section-rti-on-this-website", "section-news-archive"]);

const isContact = (row: LabelValue) => {
  const href = contactCta(row)?.href ?? "";
  return href.startsWith("mailto:") || href.startsWith("tel:");
};

/** A link to a page of this site: front-end structure, not content (C). */
const isPageLink = (link: Link) => link.targetType === "page";

export interface CmsOnly {
  response: PageResponse;
  /** What was removed, one entry per unit, for the build log and summary. */
  removed: string[];
}

export function cmsOnly(
  response: PageResponse,
  fixture: PageResponse,
  api: PublicContentResponse,
  config: PageMergeConfig | undefined,
  slots: StaticSlots,
  /** Sections whose body the document fed (page-adapter.ts). */
  cmsBodies: ReadonlySet<string>,
  /** Whether a section would have shown, the route gate applied — so the log
   *  names only units a visitor would have seen. Made on first use. */
  wouldShow: () => (sectionId: string) => boolean,
): CmsOnly {
  const removed: string[] = [];
  let shows: ((sectionId: string) => boolean) | undefined;
  const shown = (id: string) => (shows ??= wouldShow())(id);
  const f = fixture.page;
  const page = { ...response.page };

  if (page.hero.length && page.hero === f.hero) {
    page.hero = [];
    removed.push("hero");
  }
  if (page.intro && slots.intro) {
    page.intro = undefined;
    removed.push("standfirst");
    delete slots.intro;
  }
  if (page.contacts.length && page.contacts === f.contacts) {
    removed.push(`page contacts (${page.contacts.map((c) => c.label).join(", ")})`);
    page.contacts = [];
    delete slots.contacts;
  }

  // Key info: a static row (the fixture's own, or one getPage added) goes when
  // it is a contact, or a value the CMS has a field for (a campus detail
  // field); a fact row with no CMS field stays (B, F5).
  const detailLabels = new Set(Object.keys(config?.detail?.keyInfo ?? {}));
  const staticRow = (row: LabelValue) =>
    f.keyInfo.includes(row) || Boolean(slots.keyInfo) || Boolean(slots[`keyInfo:${row.label}`]);
  const gone = page.keyInfo.filter((row) => staticRow(row) && (isContact(row) || detailLabels.has(row.label)));
  if (gone.length) {
    page.keyInfo = page.keyInfo.filter((row) => !gone.includes(row));
    for (const row of gone) {
      removed.push(`key info "${row.label}"`);
      delete slots[`keyInfo:${row.label}`];
    }
    if (!page.keyInfo.length) delete slots.keyInfo;
  }

  // SEO: the CMS's, or none — metadata then falls back to the title and the
  // standfirst, both the CMS's.
  if (!api.seo?.metaTitle?.trim() && page.seoTitle) {
    page.seoTitle = undefined;
    removed.push("SEO title");
  }
  if (!api.seo?.metaDescription?.trim() && page.seoDescription) {
    page.seoDescription = undefined;
    removed.push("SEO description");
  }

  page.sections = page.sections.flatMap((s): Section[] => {
    const fs = f.sections.find((x) => x.id === s.id);
    if (!fs) return [s];
    const label = `section "${s.title || s.id}"`;
    if (STRUCTURE_SECTIONS.has(s.id)) {
      if (slots[`section:${s.id}`]) slots[`section:${s.id}`] = "structure";
      for (const item of s.items) if (slots[`item:${s.id}:${item.id}`]) slots[`item:${s.id}:${item.id}`] = "structure";
      return [s];
    }
    if (f.sections.includes(s)) {
      if (shown(s.id)) removed.push(label);
      delete slots[`section:${s.id}`];
      return [];
    }
    // A CMS-fed section: drop the fixture's items, external and document links,
    // and contacts kept beside the CMS's.
    let out: Section = s;
    const fixtureItems = (fs.items as readonly unknown[]).filter((item) => (s.items as readonly unknown[]).includes(item));
    if (fixtureItems.length) {
      out = { ...out, items: (s.items as unknown[]).filter((item) => !fixtureItems.includes(item)) } as Section;
      for (const item of fixtureItems as Array<{ id: string; title?: string; name?: string; label?: string }>) {
        removed.push(`${label}: item "${item.title ?? item.name ?? item.label ?? item.id}"`);
        delete slots[`item:${s.id}:${item.id}`];
      }
    }
    const fixtureLinks = s.links.filter((l) => fs.links.includes(l));
    const droppedLinks = fixtureLinks.filter((l) => !isPageLink(l));
    if (droppedLinks.length) {
      out = { ...out, links: s.links.filter((l) => !droppedLinks.includes(l)) };
      for (const l of droppedLinks) removed.push(`${label}: link "${l.label}"`);
    }
    if (slots[`links:${s.id}`]) {
      if (fixtureLinks.some(isPageLink)) slots[`links:${s.id}`] = "structure";
      else delete slots[`links:${s.id}`];
    }
    const fixtureContacts = s.contacts.filter((c) => fs.contacts.includes(c));
    if (fixtureContacts.length) {
      out = { ...out, contacts: s.contacts.filter((c) => !fixtureContacts.includes(c)) };
      for (const c of fixtureContacts) removed.push(`${label}: contact "${c.label}"`);
    }
    delete slots[`contacts:${s.id}`];
    if (fs.body && out.body === fs.body && !cmsBodies.has(s.id)) {
      out = { ...out, body: undefined };
      removed.push(`${label}: lead-in text`);
    }
    const empty = !out.body?.trim() && !out.image && !out.items.length && !out.links.length;
    if (empty && out !== s) {
      // Every unit it had was the fixture's: the section goes whole.
      delete slots[`section:${s.id}`];
      return [];
    }
    return [out];
  });

  // Renumbered here, after the identity checks above and never before them:
  // the adapter leaves its appended sections at order 0 so that every fixture
  // section it kept is still the fixture's own object (STAGE-0-NOTES §130).
  page.sections = page.sections.map((s, i) => (s.order === i + 1 ? s : { ...s, order: i + 1 }));

  return { response: { ...response, page }, removed };
}
