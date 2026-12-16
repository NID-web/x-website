// TEMPORARY — the static-content markers (STAGE-0-NOTES §119). A red dot in the
// top-right corner of every box whose content did not come from the CMS in
// this build. Remove the whole feature with the recipe in DEVELOPER-MANUAL,
// "Removing the static-content markers", once the build summary reads
// `STATIC 0` and `NAV 0`.
//
// Everything lives behind these names, so one grep finds all of it: this
// module, `markStatic` (the loaders record a slot), `staticSlots` (the record a
// loader returns), `staticMark` (a component's attributes) and `data-static`
// (the attribute, and `data-static-markers` on <html>).
//
// Provenance is computed in every build, flag on or off, so the summary counts
// are always right. Only the attributes depend on the flag: off, `staticMark`
// returns `{}` and the built pages are what they were before the markers.
import type { Page, PageResponse, Section } from "@/lib/content-model";
import { cmsMode, report } from "@/lib/api/build-mode";

/** The one place the flag is read: "on" turns the dots on; anything else, or
 *  unset, is off. Inlined at build time (NEXT_PUBLIC_), so a changed value
 *  takes effect at the next build — on Vercel, the next deploy. No client
 *  component imports this module: they receive `staticMark` as a prop. */
export const STATIC_MARKERS: boolean = process.env.NEXT_PUBLIC_STATIC_MARKERS === "on";

/** Slot id → where its content comes from ("fixture:history.ts#…",
 *  "static:home-content.ts#pride", "static:programme-parts.ts#ADMISSIONS_URL", "public:/…").
 *  A source starting "structure" is front-end structure — links to pages this
 *  site builds, kept in LIVE (STAGE-0-NOTES §127) — and counts with NAV.
 *
 *  Slot ids: "title", "hero", "intro", "keyInfo", "keyInfo:<row label>",
 *  "contacts", "railLinks", "backNav", "derived.subPageLinks",
 *  "derived.siblingBand", "section:<id>", "title:<sectionId>" (a board title
 *  over a CMS body), "column:<sectionId>" (a section's links/contacts column),
 *  "quote:<sectionId>", "item:<sectionId>:<itemId>". Home: tile ids. Site
 *  chrome: "menu", "footer.<unit>". */
export type StaticSlots = Record<string, string>;

export type StaticMark = { "data-static"?: string };

/** markStatic's source for a box the CMS fills on a page that otherwise has no
 *  document (`"*"`): staticSlotsOf leaves it unmarked. */
export const FROM_CMS = "";

/** The navigation boxes, counted on their own line: they stay static until the
 *  CMS sends the page tree (parent and children, NID-CONTEXT §8.1). Any slot
 *  whose source is "structure…" joins them. */
const NAV_SLOTS = new Set(["backNav", "derived.subPageLinks", "derived.siblingBand"]);
const isNav = (slot: string, source: string) => NAV_SLOTS.has(slot) || source.startsWith("structure");

/** A back link is hard-coded when it shows a route's `backFallback`, or a trail
 *  label from nav-content.ts's route table (BackNav's routeTitle). The
 *  document's `parent` and a label the CMS menus give are the CMS's (§186). */
const BACK_NAV_SOURCE = "static:nav-content.ts";

/** Record slot(s) as static, with their source; `null` records that a later
 *  step made the slot the CMS's. "fixture" is expanded to the page's fixture
 *  file by `staticSlotsOf`. The four-argument form records what the merge kept
 *  BY REFERENCE from the fixture (page-adapter.ts): a value the adapter
 *  replaced is a new object, so identity, not equality, says it is static —
 *  the fixtures are snapshots of the CMS and often equal it word for word. */
export function markStatic(slots: StaticSlots, slot: string | readonly string[], source: string | null): void;
export function markStatic(slots: StaticSlots, fixture: PageResponse, merged: PageResponse): void;
export function markStatic(
  slots: StaticSlots,
  slot: string | readonly string[] | PageResponse,
  source: string | null | PageResponse,
): void {
  if (typeof slot === "object" && !Array.isArray(slot)) {
    keptByReference(slots, slot as PageResponse, source as PageResponse);
    return;
  }
  for (const id of typeof slot === "string" ? [slot] : (slot as readonly string[])) {
    if (source === null) delete slots[id];
    else slots[id] = source as string;
  }
}

function keptByReference(slots: StaticSlots, fixture: PageResponse, merged: PageResponse) {
  const f = fixture.page;
  const p = merged.page;
  const mark = (slot: string) => {
    slots[slot] ??= "fixture";
  };
  if (p.hero.length && p.hero === f.hero) mark("hero");
  const rows = p.keyInfo.filter((row) => f.keyInfo.includes(row));
  if (rows.length && rows.length === p.keyInfo.length) mark("keyInfo");
  else for (const row of rows) mark(`keyInfo:${row.label}`);
  if (p.contacts.length && p.contacts === f.contacts) mark("contacts");
  if (merged.derived.subPageLinks === fixture.derived.subPageLinks) mark("derived.subPageLinks");
  if (merged.derived.siblingBand === fixture.derived.siblingBand) mark("derived.siblingBand");
  for (const s of p.sections) {
    if (f.sections.includes(s)) {
      mark(`section:${s.id}`);
      continue;
    }
    const fs = f.sections.find((x) => x.id === s.id);
    if (!fs) continue;
    for (const item of s.items) if ((fs.items as readonly unknown[]).includes(item)) mark(`item:${s.id}:${item.id}`);
    if (s.links.length && s.links === fs.links) mark(`links:${s.id}`);
    if (s.contacts.length && s.contacts === fs.contacts) mark(`contacts:${s.id}`);
  }
}

/** A page as a template renders it: the model's response, its groups, its
 *  rail buttons and its usable `parent` (parent.ts). */
type Rendered = Pick<PageResponse, "page" | "derived"> & { railLinks?: readonly unknown[]; parent?: unknown };

const hasContent = (s: Section) =>
  Boolean(s.body?.trim()) || Boolean(s.image) || s.links.length > 0 || s.items.length > 0;

/** Pages whose template draws the page contacts in their own cell rather than
 *  in column 4 of the first text section (SecondaryTemplate, Campuses): the
 *  primary template (by `template`), Charter and the articles. */
const ownContactsCell = (path: string, page: Page) =>
  page.template !== "secondary" || path === "/about/charter" || path.startsWith("/about/news-events/");

/** The record a loader returns, ONLY for boxes that render: a slot whose box is
 *  empty or absent is dropped, a whole static section takes no other dot, and
 *  the page contacts a template moves into a section's column become that
 *  column. In a FIXTURE build, or for a fixture-only page (`"*"`), every box is
 *  static. Reported for the build summary. Without a response (Home, the site
 *  chrome), the slots as recorded. */
export function staticSlotsOf(path: string, slots: StaticSlots, response?: Rendered): StaticSlots {
  const out: StaticSlots = response ? rendered(path, slots, response) : { ...slots };
  for (const [slot, source] of Object.entries(out)) {
    if (source === "fixture" || source === "structure") out[slot] = `${source}:${fixtureFile(path)}#${slot.replace(/^section:/, "")}`;
  }
  const entries = Object.entries(out);
  report({
    t: "static",
    path,
    markers: STATIC_MARKERS,
    content: entries.filter(([s, src]) => !isNav(s, src)).length,
    nav: entries.filter(([s, src]) => isNav(s, src)).length,
    slots: entries.filter(([s, src]) => !isNav(s, src)).map(([s]) => s),
    navSlots: entries.filter(([s, src]) => isNav(s, src)).map(([s]) => s),
  });
  return out;
}

function rendered(path: string, slots: StaticSlots, { page, derived, railLinks, parent }: Rendered): StaticSlots {
  const whole = cmsMode() === "fixture" || "*" in slots;
  const out: StaticSlots = {};
  const take = (slot: string, renders: unknown) => {
    // FROM_CMS: a box a page with no document still fills from the CMS (a band
    // from the header menu, §187), which "*" would otherwise mark.
    const source = slots[slot] === FROM_CMS ? undefined : whole ? (slots["*"] ?? "fixture") : slots[slot];
    if (renders && source) out[slot] = source;
  };
  take("title", page.title);
  take("hero", page.hero.length);
  take("intro", page.intro);
  take("keyInfo", page.keyInfo.length);
  if (!out.keyInfo) for (const row of page.keyInfo) take(`keyInfo:${row.label}`, true);
  take("contacts", page.contacts.length);
  take("railLinks", railLinks?.length);
  // A route that draws a back link with no `derived.backNav` (an event's
  // session-trail link) records the slot itself. With a usable `parent` the
  // link a direct visit shows is the CMS's; only BackNav can tell whether a
  // trail label is hard-coded, so the count leaves it out (§186).
  if (!parent && (derived.backNav || slots.backNav)) out.backNav = BACK_NAV_SOURCE;
  take("derived.subPageLinks", derived.subPageLinks.length);
  take("derived.siblingBand", derived.siblingBand.length);
  for (const s of page.sections) {
    if (!hasContent(s)) continue;
    take(`section:${s.id}`, true);
    if (out[`section:${s.id}`]) continue;
    take(`title:${s.id}`, s.title);
    for (const item of s.items) take(`item:${s.id}:${item.id}`, true);
    const parts = [
      ...(s.links.length ? [slots[`links:${s.id}`]] : []),
      ...(s.contacts.length ? [slots[`contacts:${s.id}`]] : []),
    ];
    if (parts.length && parts.every(Boolean)) out[`column:${s.id}`] = parts.every((p) => p!.startsWith("structure")) ? "structure" : "fixture";
    // Pull quotes exist only on fixtures (EditorialSection), beside a CMS body.
    if ((s as { pullQuote?: string }).pullQuote) out[`quote:${s.id}`] = "fixture";
  }
  // The page contacts in column 4 of the first text section (SecondaryTemplate,
  // Campuses): part of that section's box, or of its column.
  const first = page.sections[0];
  if (out.contacts && !ownContactsCell(path, page) && first?.type === "text") {
    const column = `column:${first.id}`;
    const ownParts = Boolean(first.links.length || first.contacts.length);
    if (hasContent(first) && !out[`section:${first.id}`] && (!ownParts || out[column])) out[column] = out.contacts;
    else if (out[column]) delete out[column];
    delete out.contacts;
  } else if (!out.contacts && page.contacts.length && !ownContactsCell(path, page) && first?.type === "text") {
    // CMS page contacts make the first section's column mixed.
    delete out[`column:${first.id}`];
  }
  return out;
}

// The fixtures not named after their route.
const FIXTURE_FILES: Record<string, string> = {
  "/about": "about.ts",
  "/about/campuses/ahmedabad": "campus-ahmedabad.ts",
  "/about/campuses/gandhinagar": "campus-gandhinagar.ts",
  "/about/campuses/bengaluru": "campus-bengaluru.ts",
  "/about/news-events/archive": "news-archive.ts",
  "/about/student-awards": "student-awards.ts",
  "/programmes/bdes": "programme-bdes.ts",
  "/programmes/integrated-masters": "programme-integrated-masters.ts",
  "/programmes/mdes": "programme-mdes.ts",
  "/programmes/phd": "programme-phd.ts",
  "/programmes/fdp": "programme-fdp.ts",
  "/programmes/ctl": "programme-ctl.ts",
  "/programmes/industry-online": "programme-industry-online.ts",
  "/programmes/international": "programme-international.ts",
  "/programmes/curriculum-objectives": "programme-curriculum-objectives.ts",
};

/** The fixture file a page's static boxes come from, for the dot's label. The
 *  other fixtures are named after their route ("/study/admission" →
 *  study-admission.ts); a route that matches nothing reads as itself. */
function fixtureFile(path: string): string {
  if (FIXTURE_FILES[path]) return FIXTURE_FILES[path];
  if (path.startsWith("/about/news-events/")) return "articles.ts";
  if (path.startsWith("/research/")) return "research-centres.ts";
  if (path.startsWith("/programmes/resources")) return "resources.ts";
  if (path.startsWith("/people/faculty")) return "faculty.ts";
  if (/^\/programmes\/(bdes|mdes)\//.test(path)) return "discipline-afd.ts";
  // About's children drop the section ("history.ts"); the rest join it
  // ("study-admission.ts", "people-senate.ts").
  const name = path.replace(/^\/about\//, "/").slice(1).replace(/\//g, "-");
  return name ? `${name}.ts` : path;
}

/** A component's attributes for one box: `{ "data-static": source }` when the
 *  markers are on and the box is static, otherwise `{}` — spread onto an
 *  element the component already renders, never a wrapper. */
export function staticMark(source?: string): StaticMark {
  return STATIC_MARKERS && source ? { "data-static": source } : {};
}

/** BackNav's mark, on every back link: BackNav spreads it only when what it
 *  shows is hard-coded (§186). The page's `backNav` slot is the build's count,
 *  not this. */
export function backNavMarkProp(): { staticMark?: StaticMark } {
  return staticMarkProp(BACK_NAV_SOURCE);
}

/** The same, as a `staticMark` prop for a CLIENT component (BackNav, Header):
 *  off, no prop at all — an empty one would still reach the RSC payload. */
export function staticMarkProp(source?: string): { staticMark?: StaticMark } {
  return STATIC_MARKERS && source ? { staticMark: { "data-static": source } } : {};
}
