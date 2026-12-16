// A CMS content document mapped onto a page's board, one field or section at a
// time. The fixture is the board: it decides which slots exist, their order,
// ids, types and presentation. Whatever the document feeds comes from the
// document; a slot it does not feed keeps the fixture's value here, with the
// reason logged, and getPage then removes it (cms-only.ts) — in a LIVE build a
// CMS-owned page shows only what the CMS sends (STAGE-0-NOTES §127). This
// function runs only when a document arrived, so it never touches a FIXTURE
// build. The only per-page knowledge is the PageMergeConfig in page-config.ts.
import { hasMatchTitle, matchTitle } from "@/lib/content/match-titles";
import type { LabelValue, Link, MediaAsset, Page, PageResponse, Person, Section } from "@/lib/content-model";
import {
  campusDetail,
  personDetail,
  type CardRef,
  type MediaRef,
  type NavItem,
  type PublicContentResponse,
  type Section as ApiSection,
  type SectionBlock,
} from "@/lib/api/types";
import { toMediaAsset, type MediaResult } from "@/lib/api/media";
import { joinBlocks, plainText, richParagraphs } from "@/lib/content/format";
import type { CmsFileLink } from "@/lib/content/documents";
import { contactCta } from "@/lib/content/links";
import { NOT_A_DISCIPLINE } from "@/lib/content/not-disciplines";
import { PAGE_ID, labPageId, pageIdOf, pathOf, pathOfCmsSlug } from "@/lib/content/pages";
import { LAB_CONTENT_TYPE } from "@/lib/content/resources";
import { externalOfCmsSlug } from "@/lib/external-sites";
import { markStatic, type StaticSlots } from "@/lib/static-markers";

export interface SectionMergeRule {
  /** The API STRUCTURED section that feeds this fixture section is found by
   *  structuredContentType.key — never by title. */
  structuredKey: string;
  /** 1-based, among the STRUCTURED sections carrying `structuredKey`, in
   *  orderIndex order; default 1. Only needed when one document carries a key
   *  twice (news-events: "Featured" and "Latest News" are both `news`). A
   *  stand-in for a stable machine key on Section — delete it when that lands. */
  nth?: number;
  /** Route an item the slug table does not list as `<parent path>/<slug>`:
   *  right for a collection whose route is its CMS slug (news, under the
   *  /about/news-events/[slug] template), wrong for one whose routes are named
   *  differently (campuses: `ahmedabad-campus` is /about/campuses/ahmedabad). */
  slugUnderParent?: boolean;
  /** The section's body from the SPECIFIC section with this title (matched as
   *  TextMergeRule.textTitle, with its failure mode), so one page section
   *  merges a list and its prose — Research at NID: the centres plus "About"
   *  (§78). The title counts as claimed, so it is never the standfirst. */
  bodyTitle?: string;
  /** The fixture's title stands instead of the API section's: a section merged
   *  from several CMS sections is named by none of them (§78). */
  keepTitle?: true;
  /** Cards that never link (AlumniCard, §100): every item is kept by its CMS
   *  slug, with no route looked up. Without it, toCards drops an item it cannot
   *  route — a person has no page under /people/alumni. */
  unlinked?: true;
  /** Take the matched section only when its title is this (exact, case-
   *  insensitive); any other is treated as absent. A stand-in for a stable
   *  section key (backend ask AL4, §100): the rule matches by order, so a
   *  document that loses this list would feed it the next one of the same type. */
  requireTitle?: string;
  /** The parent every item hangs off, for a fixture section with no items to
   *  inherit one from. With it a fixture `text` section becomes a `cards`
   *  section in LIVE: History's convocation records fill a slot the board
   *  draws as prose (§130). */
  itemParent?: string;
}

/** A SPECIFIC section's TEXT blocks feed a fixture `text` section's body.
 *  Matched on the section's editorial TITLE — exact, case-insensitive, no
 *  fuzzing — because a SPECIFIC section carries no machine key at all. That is
 *  the failure mode: an editor who renames the section in the CMS silently
 *  drops the page back to its fixture body. Safe (it falls back and logs), and
 *  the cheapest thing available until Section carries a stable `key`. Never a
 *  synthetic key made from the title. */
export type TextMergeRule = {
  textTitle: string;
  /** The section's LINK blocks become links: an absolute `url` an external
   *  link, a block with no url but a `media` file a document link (§76). In a
   *  `text` section they replace the fixture's external and document links;
   *  its email, phone and page links stay (§74). In a `links` section they ARE
   *  the items, in CMS order with CMS labels — a list of documents (§76). LINK
   *  is served but not in types.ts's block union (§59), so it is read loosely. */
  linkBlocks?: true;
} & (
  | { blocks?: never; of?: never; afterIntro?: never }
  | {
      /** Only the section's TEXT blocks after the one the standfirst took
       *  (`intro: "firstTextBlock"` from this same section): "About" block 1
       *  is the standfirst, blocks 2… a body below it. Without this rule
       *  those blocks are dropped and logged. If the intro did not come from
       *  this section, or nothing follows it, the fixture body stays. */
      afterIntro: true;
      blocks?: never;
      of?: never;
    }
  | {
      afterIntro?: never;
      /** Only TEXT blocks `from`–`to` (1-based, inclusive) of that section,
       *  for a document that runs several board sections' prose together in
       *  one section. Several rules may slice the same section. Ordinal, so it
       *  breaks silently the moment an editor adds or reorders a block. */
      blocks: [from: number, to: number];
      /** The exact TEXT block count the slices were written against. Any
       *  other count and EVERY slice rule on the section falls back to its
       *  fixture body — loud and whole, never half-merged. Required with
       *  `blocks`, by the type: an unguarded slice is an invalid state. */
      of: number;
    }
);

/** A SPECIFIC section's CONTENT_REFERENCE blocks to person records feed a
 *  fixture `rail` section's people, one per block, in block order. Matched on
 *  the section's editorial TITLE, exactly as TextMergeRule is and with the same
 *  failure mode. The block carries the person as a card; the designation is
 *  only on the record, so getPage fetches each one (referencedSlugs) and passes
 *  them in. Per person, a field the record lacks is left out (§127). */
export interface ReferenceMergeRule {
  referencesTitle: string;
}

/** The records a config's reference rules need, so they can be fetched before
 *  the (synchronous) merge. Person references only. */
export function referencedSlugs(api: PublicContentResponse, config: PageMergeConfig): string[] {
  const slugs = Object.values(config.sections).flatMap((rule) =>
    "referencesTitle" in rule ? personRefs(referenceSection(api, rule)).map((r) => r.slug) : [],
  );
  return [...new Set(slugs)];
}

function referenceSection(api: PublicContentResponse, rule: ReferenceMergeRule) {
  const wanted = rule.referencesTitle.trim().toLowerCase();
  return api.sections.find((s) => s.type === "SPECIFIC" && hasMatchTitle(s, wanted));
}

function personRefs(as: ApiSection | undefined): CardRef[] {
  return [...(as?.blocks ?? [])]
    .sort((a, b) => a.orderIndex - b.orderIndex)
    .flatMap((b) =>
      b.blockType === "CONTENT_REFERENCE" && b.referencedItem?.contentType.key === "person"
        ? [b.referencedItem]
        : [],
    );
}

/** A section's LINK blocks as links (TextMergeRule.linkBlocks): an absolute
 *  `url` is an external link; no url but a `media` file is a document link
 *  carrying the file's URL (documents.ts); neither, but a `referencedItem`
 *  whose slug has a route, a page link (People's "Explore", §130). Any other
 *  block, or one with no label, is counted as unusable. Ids are
 *  `link-cms-<block id>`: getPage checks the files among them before the page
 *  renders (§76). */
function linkBlockLinks(blocks: SectionBlock[]): { links: Link[]; unusable: number } {
  const links: Link[] = [];
  let unusable = 0;
  for (const b of blocks) {
    if ((b.blockType as string) !== "LINK") continue;
    const url = (b as unknown as { url?: unknown }).url;
    const label = b.text?.trim();
    const file = b.media?.url;
    if (label && typeof url === "string" && /^https?:\/\//.test(url)) {
      links.push({ id: `link-cms-${b.id}`, label, targetType: "external", url });
    } else if (label && b.media && file && /^https?:\/\//.test(file)) {
      const link: CmsFileLink = { id: `link-cms-${b.id}`, label, targetType: "document", document: b.media.id, file };
      links.push(link);
    } else {
      // A record that stands for another site opens it (Young Designers, §192).
      const external = b.referencedItem ? externalOfCmsSlug(b.referencedItem.slug) : undefined;
      const path = b.referencedItem ? pathOfCmsSlug(b.referencedItem.slug) : undefined;
      const page = path ? pageIdOf(path) : undefined;
      if (label && external) links.push({ id: `link-cms-${b.id}`, label, targetType: "external", url: external });
      else if (label && page) links.push({ id: `link-cms-${b.id}`, label, targetType: "page", page });
      else unusable++;
    }
  }
  return { links, unusable };
}

/** A STRUCTURED section's items as links, in CMS order under their CMS titles
 *  (`body: "cms"`): a lab by its slug (labPageId, §104), a microsite by its
 *  address (externalOfCmsSlug, as detailLinks), any other item by its route in
 *  PATH_BY_CMS_SLUG. An item with none is dropped, one note each; the route
 *  gate then withholds a link to a page that does not build. */
function cmsItemLinks(as: ApiSection, name: string, notes: string[]): Link[] {
  const links: Link[] = [];
  for (const item of as.items ?? []) {
    const label = item.title?.trim();
    const url = externalOfCmsSlug(item.slug);
    if (label && url) {
      links.push({ id: `link-cms-item-${item.id}`, label, targetType: "external", url });
      continue;
    }
    const path = pathOfCmsSlug(item.slug);
    const page = item.contentType.key === LAB_CONTENT_TYPE ? labPageId(item.slug) : path ? pageIdOf(path) : undefined;
    if (label && page) links.push({ id: `link-cms-item-${item.id}`, label, targetType: "page", page });
    else notes.push(`${name}: dropped item ${item.slug} (${label ? "no route" : "no title"})`);
  }
  return links;
}

export interface PageMergeConfig {
  /** The document at /public/content/{slug}. */
  slug: string;
  /** Where the standfirst comes from. `firstTextBlock` (the default, About's
   *  shape) takes the first TEXT block of the first SPECIFIC section and
   *  consumes that section. `heroText` takes the document's own summary line —
   *  for a page whose first SPECIFIC section is a body, not a standfirst.
   *  `static`: none from the document, so in LIVE the page has no standfirst
   *  (§127). */
  intro?: "firstTextBlock" | "heroText" | "static";
  /** With `firstTextBlock`: the standfirst's section BY TITLE (exact, case-
   *  insensitive, as textTitle) instead of the first section no rule claims.
   *  For a document whose sections tie on orderIndex, where "first" is only
   *  the order the API happened to send (People's About and Overview, §81). */
  introTitle?: string;
  /** CMS media ids never used as the hero or a section image: a file that
   *  cannot serve as one, refused by id so that the next upload — a new id —
   *  shows with no code change (§77). A refused hero leaves the page with none
   *  in LIVE (§127). */
  rejectMedia?: readonly string[];
  /** Every IMAGE block of the document's sections is shown (§201): the first in
   *  a text section as its image, any other as a photo of its own after the
   *  section it came in. `false` turns that off for a page. On by default since
   *  16 Dec 2026: opted in page by page (§77), each photo NID added to another
   *  page vanished with only a log line. */
  sectionImages?: false;
  /** The page field the document's `contacts` feed. `contacts` by default;
   *  `keyInfo` for a page whose rail block beside the hero is the model's
   *  key info rather than a first section's contacts. `sections`: each contact
   *  goes to the section its label names — the label IS the section's title, or
   *  is the title followed by " (…)" ("Integrated Design Services (Direct)") —
   *  and replaces that section's contacts; a contact no section claims is
   *  dropped, one log line each. Exact, like textTitle: no fuzzy matching, so
   *  an editor's renamed label drops the contact, loudly (§80). */
  contactsTo?: "contacts" | "keyInfo" | "sections";
  /** `keyInfo`: a contact with a `personName` goes to the key-info rail instead,
   *  under a row naming the person — label the role, value the name — then that
   *  person's own contacts as sent, grouped by role and name in CMS order. The
   *  rest follow `contactsTo`. For a page that must name its officers (Right to
   *  Information, s.4(1)(b)(xvi), §89). Labels are never rewritten and a name
   *  never moves into a label. `nameRow`: only the name goes to key info, one
   *  row per person (label the CMS's, value the name), and every contact stays
   *  the page's; both lists are the CMS's whole, empty included — the labs,
   *  whose Faculty row is a `facts` row, ahead of the names (§196). Off by default:
   *  `personName` is dropped (§81). */
  namedContacts?: "keyInfo" | "nameRow";
  /** A template's typed `detail` record ("Campus Detail"), turned into
   *  ordinary sections HERE, so nothing past the adapter knows it exists. Key
   *  info is the document's `facts`, never a detail field (§137). */
  detail?: DetailRules;
  /** structuredContentType.key of a section listing the page's children: the
   *  rail before the backend's rule below, adopted only when it reaches every
   *  page the fixture's rail does. Not with subPagesFrom. */
  subPagesKey?: string;
  /** `menu`: the sub-page rail is the page's children in the header menu
   *  (`navigation.header`, which every document carries), whole, in menu
   *  order, under the menu's labels — the backend's rule for a main page's
   *  rail (confirmed 11 Dec 2026). CMS-owned (§127): no fixture link survives
   *  and none is required; a page missing from the menu, or with no children
   *  there, has an empty rail, logged (STAGE-0-NOTES §139). */
  subPagesFrom?: "menu";
  /** `menu`: the sibling band is the page's parent's children in the header
   *  menu, minus the page — the list the parent's rail reads with
   *  `subPagesFrom: "menu"`, from this page's own document, so the two cannot
   *  drift (§139). */
  siblingBandFrom?: "menu";
  /** Keyed by the FIXTURE section's id. */
  sections: Record<string, SectionMergeRule | TextMergeRule | ReferenceMergeRule>;
  /** API sections that become NEW cards sections, in this order. Opt-in on
   *  purpose: rendering every unmatched section would let an editor push
   *  arbitrary sections into a designed page. A named section the API does not
   *  send appends nothing, so a page with no CMS renders its fixture exactly. */
  appendSections?: AppendRule[];
  /** Every titled SPECIFIC section no rule claims becomes a `text` section of
   *  its own — TEXT blocks the body, LINK blocks its links, as `linkBlocks` —
   *  id `section-cms-<api section id>`. Each goes after the page section fed
   *  by the nearest CMS section before it (or before the one fed by the
   *  nearest after it), so a document with more sections than the board has
   *  slots reads in CMS order (§130). The standfirst's own section, when no
   *  rule takes its blocks after the standfirst, opens the page with them
   *  (§132). Opt-in, as appendSections. */
  appendText?: true;
  /** `cms`: the page body is the document's sections, every one, in CMS order
   *  under its own title, and nothing of the fixture's board, which is the
   *  FIXTURE build's only. A SPECIFIC section of LINK blocks alone is a
   *  `links` section, its blocks the rows; any other SPECIFIC section a `text`
   *  section (TEXT the body, LINK blocks its links); a STRUCTURED section a
   *  `links` section of its items that route (cmsItemLinks). Ids
   *  `section-cms-<api section id>`. For a page whose editors add, rename and
   *  remove sections, so no rule may name one (KMC's e-Resources, Resources,
   *  STAGE-0-NOTES §193, §195). `sections` stays empty, and appendSections and
   *  appendText have nothing left to place. */
  body?: "cms";
}

export interface AppendRule extends SectionMergeRule {
  /** The new section's id — the page keys per-section presentation off it. */
  id: string;
  /** Inserted immediately after this FIXTURE section; several naming the same
   *  one keep their config order. */
  after: string;
  /** Required here: a replaced section inherits its fixture items' parent; an
   *  appended one has none to inherit. */
  itemParent: string;
}

type DetailList = "disciplines" | "serviceCentres" | "labAndFacilities";

export interface DetailRules {
  /** The fixture section each list feeds. A `cards` section takes every entry
   *  as a card — unlinked until the record has a route; a `links` section, or a
   *  `text` section's column-4 links, takes only the routable entries, because
   *  a link with nowhere to go is not a link. A list with no slot is logged. */
  lists?: Partial<Record<DetailList, string>>;
}

/** Every fixture section a page's detail rules feed. */
export function detailSections(rules: DetailRules | undefined): Set<string> {
  return new Set(Object.values(rules?.lists ?? {}));
}

export interface SourceLog {
  /** Lines getPage prints on their own, one event each. */
  lines?: string[];
  api: string[];
  appended: string[];
  static: string[];
  notes: string[];
}

/** The rule's API section, or why there is none. Each API section feeds at
 *  most one page section. */
function structured(
  api: PublicContentResponse,
  rule: SectionMergeRule,
  consumed: Set<ApiSection>,
): ApiSection | string {
  const nth = rule.nth ?? 1;
  const same = api.sections
    .filter((s) => s.type === "STRUCTURED" && s.structuredContentType?.key === rule.structuredKey)
    .sort((a, b) => a.orderIndex - b.orderIndex);
  const label = `key=${rule.structuredKey}${nth > 1 ? ` #${nth}` : ""}`;
  const found = same[nth - 1];
  if (!found) {
    return same.length && nth > 1
      ? `api has ${same.length} section${same.length === 1 ? "" : "s"} key=${rule.structuredKey}, no #${nth}`
      : `no api section ${label}`;
  }
  if (consumed.has(found)) return `api section ${label} already used`;
  return found;
}

/** The header-menu node for `slug` and its parent, depth-first in menu order.
 *  The menu can list a slug twice (Shifting Paradigms is under Events and
 *  Industry Connect); the first wins and `count` says how many there were. */
function menuNode(api: PublicContentResponse, slug: string) {
  const hits: Array<{ node: NavItem; parent: NavItem | null }> = [];
  const walk = (items: readonly NavItem[], parent: NavItem | null) => {
    for (const node of items) {
      if (node.slug === slug) hits.push({ node, parent });
      walk(node.children ?? [], node);
    }
  };
  walk(api.navigation?.header ?? [], null);
  const [first] = hits;
  return first ? { ...first, count: hits.length } : null;
}

/** A menu node's children as links, by orderIndex (the API sends them in
 *  order; sorted anyway, stably). A child with no route is dropped, one note
 *  each, never rendered with a guessed href. A child that stands for another
 *  site is its absolute address, which LinkStack opens in a new tab (§192). */
function menuLinks(node: NavItem, unit: string, notes: string[]) {
  const links: Array<{ slug: string; label: string; href: string }> = [];
  for (const child of [...(node.children ?? [])].sort((a, b) => a.orderIndex - b.orderIndex)) {
    const href = externalOfCmsSlug(child.slug) ?? pathOfCmsSlug(child.slug);
    if (href) links.push({ slug: child.slug, label: child.label, href });
    else notes.push(`${unit}: dropped slug ${child.slug} (no path)`);
  }
  return links;
}

/** The item's route, or undefined — an item with no route is dropped, never
 *  rendered with a guessed href. */
function routeOf(item: CardRef, parentPath: string | undefined, rule?: SectionMergeRule) {
  return (
    pathOfCmsSlug(item.slug) ??
    (rule?.slugUnderParent && parentPath ? `${parentPath}/${item.slug}` : undefined)
  );
}

export function toPageResponse(
  api: PublicContentResponse,
  fixture: PageResponse,
  config: PageMergeConfig,
  /** Records referencedSlugs() asked for, by slug; null where the fetch failed. */
  records: ReadonlyMap<string, PublicContentResponse | null> = new Map(),
): {
  response: PageResponse;
  sources: SourceLog;
  staticSlots: StaticSlots;
  cmsBodies: Set<string>;
  /** The menu parent's label, the band's "More in {parent}", when the band was
   *  read from the menu (§187). */
  bandParent?: string;
} {
  const log: SourceLog = { api: [], appended: [], static: [], notes: [] };
  /** Sections whose body is the document's. Any other body a fed section
   *  carries is the fixture's — a lead-in over a CMS list — and getPage removes
   *  it in LIVE (cms-only.ts, §127). A string, so it cannot be told by identity. */
  const cmsBodies = new Set<string>();
  const staticSlots: StaticSlots = {};
  const consumed = new Set<ApiSection>();
  const page: Page = { ...fixture.page };
  let derived = fixture.derived;
  let bandParent: string | undefined;

  const title = api.title?.trim();
  if (title) {
    page.title = title;
    log.api.push("title");
  } else log.static.push("title(api empty)");
  if (!log.api.includes("title")) markStatic(staticSlots, "title", "fixture");

  const refused = new Set(config.rejectMedia ?? []);
  const media = (ref: MediaRef | null): MediaResult =>
    ref && refused.has(ref.id) ? { rejected: `rejectMedia ${ref.id}` } : toMediaAsset(ref);

  const heroes = api.hero.map(media);
  const accepted = heroes.flatMap((h) => ("asset" in h ? [h.asset] : []));
  const rejected = [...new Set(heroes.flatMap((h) => ("rejected" in h ? [h.rejected] : [])))];
  if (accepted.length) {
    // Every accepted image is mapped (the model's >1 is a slider); the page
    // still renders hero[0] only.
    page.hero = accepted;
    log.api.push("hero");
    // Said, so a second photograph an editor uploads is not mistaken for one
    // that shows (§86).
    if (accepted.length > 1) log.notes.push(`hero: ${accepted.length} accepted, hero[0] renders`);
    if (rejected.length) log.notes.push(`hero: ${rejected.length} rejected (${rejected.join("; ")})`);
  } else {
    log.static.push(`hero(${rejected.length ? `media rejected: ${rejected.join("; ")}` : "api empty"})`);
  }

  const introSource = config.intro ?? "firstTextBlock";
  // The section and block the standfirst came from, for `afterIntro` rules.
  let introPick: { section: ApiSection; block: SectionBlock } | undefined;
  if (introSource === "heroText") {
    const intro = api.heroText?.trim() ? plainText(api.heroText) : undefined;
    if (intro?.text) {
      page.intro = intro.text;
      log.api.push("intro(heroText)");
      if (intro.tags.length) log.notes.push(`intro: stripped <${intro.tags.join(">, <")}>`);
    } else log.static.push("intro(api heroText empty)");
  } else if (introSource === "static") {
    log.static.push("intro(config)");
    // Said, so a summary an editor writes is not mistaken for one that shows.
    if (api.heroText?.trim()) log.notes.push("dropped heroText");
  } else {
    // The standfirst is the first TEXT block of the first SPECIFIC section. The
    // model has one intro and no slot for the blocks after it, so they are
    // counted, not rendered — inventing a text section would add one the board
    // does not have. A section a rule claims by title is never the intro:
    // "first" is array order (orderIndex can tie, as on Programmes), and a
    // reordered array must not turn a named section into the standfirst.
    // An `afterIntro` rule names the intro's own section, so it claims nothing.
    const claimed = new Set(
      Object.values(config.sections).flatMap((rule) =>
        "textTitle" in rule
          ? rule.afterIntro ? [] : [rule.textTitle]
          : "referencesTitle" in rule
            ? [rule.referencesTitle]
            : rule.bodyTitle ? [rule.bodyTitle] : [],
      ).map((title) => title.trim().toLowerCase()),
    );
    const introTitle = config.introTitle?.trim().toLowerCase();
    const introSection = api.sections.find((s) =>
      s.type !== "SPECIFIC"
        ? false
        : introTitle
          ? hasMatchTitle(s, introTitle)
          : !claimed.has(matchTitle(s).toLowerCase()),
    );
    const blocks = introSection?.blocks ?? [];
    const introBlock = blocks.find((b) => b.blockType === "TEXT" && b.text?.trim());
    const intro = introBlock?.text ? plainText(introBlock.text) : undefined;
    if (introSection && intro?.text) {
      consumed.add(introSection);
      introPick = { section: introSection, block: introBlock! };
      page.intro = intro.text;
      log.api.push("intro");
      if (intro.tags.length) log.notes.push(`intro: stripped <${intro.tags.join(">, <")}>`);
      const rest = blocks.filter((b) => b !== introBlock);
      const restRuled = Object.values(config.sections).some(
        (rule) =>
          "textTitle" in rule &&
          rule.afterIntro &&
          hasMatchTitle(introSection, rule.textTitle),
      );
      // appendText shows them as a section of their own (below), and logs it.
      if (rest.length && !restRuled && !config.appendText) {
        const types = [...new Set(rest.map((b) => b.blockType))].join("/");
        log.notes.push(`dropped ${rest.length} ${types} block${rest.length === 1 ? "" : "s"}`);
      }
    } else
      log.static.push(
        `intro(${introSection ? "no TEXT block in a SPECIFIC section" : config.introTitle ? `no api section titled "${config.introTitle}"` : "no SPECIFIC section"})`,
      );

    // The document's own summary line. No secondary board draws one, and the
    // standfirst above is the intro when a page has any.
    if (api.heroText?.trim()) log.notes.push("dropped heroText");
  }
  if (!log.api.some((entry) => entry.startsWith("intro"))) markStatic(staticSlots, "intro", "fixture");

  const detail = config.detail ? campusDetail(api) : null;
  if (config.detail && !detail) log.static.push("detail(api has none, or it is malformed)");

  // Key info's fact rows are the document's `facts`, whole and in CMS order: no
  // fixture fact row survives beside or instead of them, and `[]` means none
  // (§127, §137). Labels and values as sent, placeholders included (§130); a
  // wrong fact is corrected in the CMS, never here. The contact rows follow
  // them: the fixture's stay below only for the contacts to replace, or for
  // cms-only.ts to remove — exactly as before §137.
  const isContactRow = (row: LabelValue) => {
    const href = contactCta(row)?.href ?? "";
    return href.startsWith("mailto:") || href.startsWith("tel:");
  };
  const facts: LabelValue[] = (api.facts ?? []).map(({ label, value }) => ({ label, value }));
  const fixtureContacts = page.keyInfo.filter(isContactRow);
  const fixtureFacts = page.keyInfo.filter((row) => !isContactRow(row));
  page.keyInfo = [...facts, ...fixtureContacts];
  if (api.facts) log.api.push(`keyInfo←facts(${facts.length})`);
  else log.static.push("keyInfo(api has no facts)");
  // Printed on every build, so a board row the CMS does not send is reviewed,
  // not lost quietly. Not where the CMS's named contacts are the rail (RTI's
  // officers, the labs' name row, §89, §104): the fixture's rows there name
  // people, and the contacts below replaced them before §137 too.
  const namedRail =
    config.namedContacts === "nameRow" || (config.namedContacts === "keyInfo" && (api.contacts ?? []).length > 0);
  if (fixtureFacts.length && !namedRail) {
    (log.lines ??= []).push(
      `key info: fixture fact row${fixtureFacts.length === 1 ? "" : "s"} not shown (§137) — ${fixtureFacts.map((r) => `"${r.label}" ${r.value}`).join(" · ")}`,
    );
  }

  const sent = api.contacts ?? [];
  const railNames = config.namedContacts === "keyInfo";
  const isNamed = (c: (typeof sent)[number]) => Boolean(railNames && c.personName?.trim());
  if (railNames && sent.length) {
    const people = new Map<string, LabelValue[]>();
    for (const c of sent.filter(isNamed)) {
      const name = c.personName!.trim();
      const key = `${c.label}\u0000${name}`;
      const rows = people.get(key) ?? [{ label: c.label, value: name }];
      rows.push({ label: c.label, value: c.value });
      people.set(key, rows);
    }
    // The CMS's contacts are the rail's contact rows, whole: none named, none.
    page.keyInfo = [...facts, ...[...people.values()].flat()];
    log.api.push(`keyInfo(${people.size} named, ${sent.filter(isNamed).length} contacts)`);
  }
  const contacts = sent.filter((c) => !isNamed(c));
  const contactsTo = config.contactsTo ?? "contacts";
  if (config.namedContacts === "nameRow") {
    // One key-info row per named person, labelled with the CMS's own label;
    // the contacts themselves stay the page's (column 4). The CMS's lists are
    // whole, empty included: a lab document that sends no contacts has no
    // name row and no column 4, never the fixture's (§104).
    const names = new Map<string, LabelValue>();
    for (const c of sent) {
      const name = c.personName?.trim();
      if (name) names.set(`${c.label}\u0000${name}`, { label: c.label, value: name });
    }
    page.keyInfo = [...facts, ...names.values()];
    page.contacts = sent.map(({ label, value }) => ({ label, value }));
    log.api.push(`contacts(${sent.length} contacts, ${names.size} named)`);
  } else if (contactsTo === "sections") {
    // Matched to the sections below, once they are merged.
  } else if (contacts.length || (railNames && sent.length)) {
    // Nothing is de-duplicated: a repeated number is the CMS's to fix.
    const sentRows = contacts.map(({ label, value }) => ({ label, value }));
    if (contactsTo === "contacts") {
      // The page's contacts are the CMS's, whole: they replace the fixture's
      // entirely. (With namedContacts, the CMS's list is whole even when every
      // contact went to a named person, so the page's are then none.)
      // STAGE-0-NOTES §94: this used to keep every fixture row that is not a
      // mailto:/tel: link, and a phone that is plain text (§80: a trunk 0, or
      // several numbers in one value) is not one, so IDS and CEP rendered
      // their phones twice in LIVE.
      page.contacts = sentRows;
    } else {
      // The CMS's contacts replace the fixture's contact rows and follow the
      // facts (§137).
      page.keyInfo = [...page.keyInfo.filter((row) => !fixtureContacts.includes(row)), ...sentRows];
    }
    log.api.push(`${contactsTo}(${contacts.length} contacts)`);
    // LabelValue has no slot for a named person; dropped, not folded into the
    // label, which would change the content.
    const named = contacts.filter((c) => c.personName?.trim()).length;
    if (named) log.notes.push(`contacts: personName dropped (${named})`);
  } else {
    log.static.push(contactsTo === "contacts" ? "contacts(api empty)" : `${contactsTo}(api contacts empty)`);
  }

  const seoTitle = api.seo?.metaTitle?.trim();
  const seoDescription = api.seo?.metaDescription?.trim();
  if (seoTitle) page.seoTitle = seoTitle;
  if (seoDescription) page.seoDescription = seoDescription;
  if (seoTitle || seoDescription) log.api.push("seo");
  else log.static.push("seo(no metaTitle or metaDescription)");

  if (api.publishedAt) {
    page.publishedAt = api.publishedAt;
    log.api.push("publishedAt");
  }

  // The rail and band from the header menu (§139): the menu's list, whole. A
  // new array, so keptByReference does not mark it.
  if (config.subPagesFrom === "menu" || config.siblingBandFrom === "menu") {
    const found = menuNode(api, config.slug);
    if (found && found.count > 1) log.notes.push(`menu lists ${config.slug} ${found.count} times, the first used`);
    if (config.subPagesFrom === "menu") {
      const links = found ? menuLinks(found.node, "subPages", log.notes) : [];
      derived = { ...derived, subPageLinks: links.map(({ label, href }) => ({ label, href })) };
      log.api.push(`subPages←menu(${links.length})`);
      if (!found) log.notes.push(`subPages: ${config.slug} is not in the menu, rail empty`);
      else if (!links.length) log.notes.push(`subPages: no menu children with a path, rail empty`);
    }
    if (config.siblingBandFrom === "menu") {
      const links = found?.parent ? menuLinks(found.parent, "siblingBand", log.notes).filter((l) => l.slug !== config.slug) : [];
      derived = {
        ...derived,
        siblingBand: links.map(({ label, href }) => ({ id: pageIdOf(href) ?? href, title: label, href })),
      };
      log.api.push(`siblingBand←menu(${links.length})`);
      if (!found?.parent) log.notes.push(`siblingBand: ${config.slug} has no parent in the menu, band empty`);
      else bandParent = found.parent.label;
    }
  }

  // The rail is an editorial list — order and labels are decisions — so the two
  // lists are never merged. The API's replaces the fixture's only when it
  // reaches every page the fixture does; otherwise adopting it would silently
  // remove a link.
  if (config.subPagesKey) {
    const section = structured(api, { structuredKey: config.subPagesKey }, consumed);
    if (typeof section === "string") log.static.push(`subPages(${section})`);
    else {
      // Consumed only when adopted: a list the rail turns down is still free
      // for a section rule — Programmes' `static` list is both its children
      // and its programme cards, and the rail refuses it (no Industry & Online).
      const links: Array<{ label: string; href: string }> = [];
      for (const item of section.items ?? []) {
        const href = routeOf(item, undefined);
        if (href) links.push({ label: item.title, href });
        else log.notes.push(`subPages: dropped slug ${item.slug} (no path)`);
      }
      const missing = fixture.derived.subPageLinks
        .map((l) => l.href)
        .filter((href) => !links.some((l) => l.href === href));
      if (missing.length) log.static.push(`subPages(api lacks ${missing.join(",")})`);
      else {
        consumed.add(section);
        derived = { ...derived, subPageLinks: links };
        log.api.push("subPages");
      }
    }
  }

  // `section-about-news` → `section:news`, `section-news-2026` → `section:2026`.
  const sectionName = (id: string) => `section:${id.replace(/^section-[^-]+-/, "")}`;

  /** An API section's items as card stubs; null (with the reason logged) when
   *  none of them can be routed. */
  const toCards = (as: ApiSection, rule: SectionMergeRule, parent: string, name: string) => {
    const parentPath = pathOf(parent);
    if (!parentPath) {
      log.static.push(`${name}(parent ${parent} has no path)`);
      return null;
    }
    const thumbRejects: string[] = [];
    const items: Page[] = [];
    for (const item of as.items ?? []) {
      const path = rule.unlinked ? undefined : routeOf(item, parentPath, rule);
      const slug = rule.unlinked ? item.slug : path?.startsWith(`${parentPath}/`) ? path.slice(parentPath.length + 1) : "";
      if (!slug || slug.includes("/")) {
        log.notes.push(`${name}: dropped slug ${item.slug} (${path ? `route ${path} is not under ${parentPath}` : "no path"})`);
        continue;
      }
      // Not decorative: the photo IS the card; its title is only the caption.
      const thumb = toMediaAsset(item.thumbnail);
      if ("rejected" in thumb) thumbRejects.push(thumb.rejected);
      items.push({
        id: String(item.id),
        title: item.title,
        slug,
        parent,
        template: "secondary",
        utility: "back",
        keyInfo: [],
        hero: "asset" in thumb ? [thumb.asset] : [],
        ...(item.heroText ? { intro: item.heroText } : {}),
        sections: [],
        contacts: [],
        publishedAt: item.publishedAt,
      });
    }
    if (thumbRejects.length) {
      log.notes.push(`${name}: ${thumbRejects.length} thumbnail${thumbRejects.length === 1 ? "" : "s"} rejected (${[...new Set(thumbRejects)].join("; ")})`);
    }
    if (!items.length) {
      log.static.push(`${name}(api section key=${rule.structuredKey} has no routable items)`);
      return null;
    }
    return items;
  };

  /** A fixture text section's body from the SPECIFIC section titled
   *  `rule.textTitle`; the fixture's title, image (unless `sectionImages`)
   *  and links stay. */
  /** Detail entries as cards. Every entry is kept: a discipline links its page
   *  when this build makes one (pagePath, §200), and is an unlinked card
   *  otherwise. */
  const detailCards = (entries: CardRef[], name: string): Page[] => {
    const rejects: string[] = [];
    const items = entries.map((item): Page => {
      const thumb = toMediaAsset(item.thumbnail);
      if ("rejected" in thumb) rejects.push(thumb.rejected);
      return {
        id: String(item.id),
        title: item.title,
        slug: item.slug,
        parent: PAGE_ID.disciplines,
        template: "secondary",
        utility: "back",
        keyInfo: [],
        hero: "asset" in thumb ? [thumb.asset] : [],
        sections: [],
        contacts: [],
        publishedAt: item.publishedAt,
      };
    });
    if (rejects.length) {
      log.notes.push(`${name}: ${rejects.length} thumbnail${rejects.length === 1 ? "" : "s"} rejected (${[...new Set(rejects)].join("; ")})`);
    }
    return items;
  };

  /** Detail entries as links — only those whose slug has a route the site
   *  knows a page id for. */
  const detailLinks = (entries: CardRef[]): Link[] =>
    entries.flatMap((item): Link[] => {
      const url = externalOfCmsSlug(item.slug);
      if (url) return [{ id: `link-${item.slug}`, label: item.title, targetType: "external" as const, url }];
      const path = pathOfCmsSlug(item.slug);
      const page = path ? pageIdOf(path) : undefined;
      return page
        ? [{ id: `link-${item.slug}`, label: item.title, targetType: "page" as const, page }]
        : [];
    });

  const sliced = new Set<ApiSection>();
  const photos = config.sectionImages !== false;
  /** The IMAGE blocks a section drew as its own; the rest follow it (below). */
  const drawn = new Set<SectionBlock>();
  const titled = new Set<ApiSection>();
  /** Which page section each API section fed, so appendText can place the
   *  sections no rule claims in CMS order. */
  const fedBy = new Map<ApiSection, string>();
  const cmsTitle = (as: ApiSection) => as.title?.trim() ?? "";
  /** keepTitle shows the board's (English) heading; over a section the
   *  document translates (its match title, §189, differs) it would sit over
   *  Hindi text, so there the document's own title shows. */
  const boardTitle = (fs: Section, as: ApiSection) =>
    as.matchTitle != null && matchTitle(as) !== cmsTitle(as) ? cmsTitle(as) : fs.title;
  /** `found`: the API section, already chosen (appendText); otherwise the
   *  SPECIFIC section titled `rule.textTitle`. */
  const textBody = (fs: Section, rule: TextMergeRule, name: string, found?: ApiSection): Section => {
    const wanted = rule.textTitle.trim().toLowerCase();
    const as =
      found ?? api.sections.find((s) => s.type === "SPECIFIC" && hasMatchTitle(s, wanted));
    if (!as) {
      log.static.push(`${name}(no api section titled "${rule.textTitle}")`);
      return fs;
    }
    // A slice may share its section with other slices, never with a whole-
    // section rule; an `afterIntro` rule shares it with the standfirst.
    const afterIntro = Boolean(rule.afterIntro);
    if (afterIntro && introPick?.section !== as) {
      log.static.push(`${name}(standfirst did not come from "${rule.textTitle}")`);
      return fs;
    }
    if (consumed.has(as) && !afterIntro && !(rule.blocks && sliced.has(as))) {
      log.static.push(`${name}(api section "${rule.textTitle}" already used)`);
      return fs;
    }
    consumed.add(as);
    if (rule.blocks) sliced.add(as);
    const blocks = (as.blocks ?? []).filter((b) => !afterIntro || b !== introPick?.block);
    const { links: linked, unusable } = rule.linkBlocks ? linkBlockLinks(blocks) : { links: [], unusable: 0 };
    if (unusable) log.notes.push(`${name}: dropped ${unusable} LINK block${unusable === 1 ? "" : "s"} with no url or file`);
    if (fs.type === "links" && rule.linkBlocks) {
      // A list of documents (§76): the LINK blocks are the items, whole. A links
      // section has no body slot, so its TEXT blocks are logged, not rendered.
      if (!linked.length) {
        log.static.push(`${name}(api section "${rule.textTitle}" has no usable LINK block)`);
        return fs;
      }
      const other = blocks.filter((b) => (b.blockType as string) !== "LINK");
      if (other.length) {
        const types = [...new Set(other.map((b) => b.blockType))].join("/");
        log.notes.push(`${name}: dropped ${other.length} ${types} block${other.length === 1 ? "" : "s"} (a list has no body)`);
      }
      log.api.push(`${name}(${linked.length} link block${linked.length === 1 ? "" : "s"})`);
      fedBy.set(as, fs.id);
      return { ...fs, title: cmsTitle(as), items: linked };
    }
    // A cards section takes a body too: the lead-in above its cards (§78).
    if (fs.type !== "text" && fs.type !== "cards") {
      log.static.push(`${name}(fixture section is ${fs.type}, not text)`);
      return fs;
    }
    let texts = blocks.flatMap((b) => (b.blockType === "TEXT" && b.text?.trim() ? [richParagraphs(b.text)] : []));
    if (rule.blocks) {
      if (texts.length !== rule.of) {
        log.static.push(`${name}(block count ${texts.length} ≠ ${rule.of})`);
        return fs;
      }
      const [from, to] = rule.blocks;
      texts = texts.slice(from - 1, to);
    }
    // The body keeps its <strong>/<em> and its <ul>/<ol>, and a run of "- "
    // blocks is a list too (format.ts; Prose.tsx renders them).
    // A section of links alone is still the CMS's section (People's "Explore"):
    // it renders its title and links, and no fixture body.
    const body = joinBlocks(texts.map((t) => t.text).filter(Boolean)).body || undefined;
    // Not for a slice: several rules share its section, and each would take the
    // same photo. Refusals are logged where the other photos are placed.
    let image: MediaAsset | undefined;
    if (photos && !rule.blocks && fs.type === "text") {
      for (const b of blocks) {
        const result = b.blockType === "IMAGE" ? media(b.media) : undefined;
        if (!result || !("asset" in result)) continue;
        image = result.asset;
        drawn.add(b);
        break;
      }
    }
    if (!body && !linked.length && !image) {
      log.static.push(`${name}(api section "${rule.textTitle}" has no TEXT)`);
      return fs;
    }
    // Printed on every build, so the day the CMS copy gains paragraph breaks the
    // log says so rather than the page quietly changing shape.
    const breaks = texts.reduce((n, t) => n + t.breaks, 0);
    if (breaks) log.notes.push(`${name}: ${breaks} authored paragraph break${breaks === 1 ? "" : "s"} kept`);
    // Only what the body loses: p, strong, em and the list tags are kept as
    // paragraphs or markup (richParagraphs).
    const tags = [...new Set(texts.flatMap((t) => t.tags))].filter((t) => !/^(p|strong|em|ul|ol|li)$/.test(t));
    if (tags.length) log.notes.push(`${name}: stripped <${tags.join(">, <")}>`);
    const rest = blocks.filter(
      (b) => b.blockType !== "TEXT" && !(photos && b.blockType === "IMAGE") && !(rule.linkBlocks && (b.blockType as string) === "LINK"),
    );
    if (rest.length && !rule.blocks) {
      const types = [...new Set(rest.map((b) => b.blockType))].join("/");
      log.notes.push(`${name}: dropped ${rest.length} ${types} block${rest.length === 1 ? "" : "s"}`);
    }
    log.api.push(
      (rule.blocks ? `${name}(blocks ${rule.blocks[0]}–${rule.blocks[1]})` : afterIntro ? `${name}(after the standfirst)` : name) +
        (linked.length ? ` + ${linked.length} link block${linked.length === 1 ? "" : "s"}` : "") +
        (image ? " + image" : ""),
    );
    // The section's title is the CMS's own (§127), never the board's — except
    // under a list that merges several CMS sections (`.body`, keepTitle). A
    // slice takes it once: the first slice of a CMS section carries its title,
    // the slices after it continue the same section untitled.
    const title = name.endsWith(".body") ? fs.title : rule.blocks && titled.has(as) ? "" : cmsTitle(as);
    titled.add(as);
    fedBy.set(as, fs.id);
    cmsBodies.add(fs.id);
    // The CMS's links replace the fixture's external and document ones in the
    // same place, in block order; with none, the fixture's stand (getPage then
    // keeps only the fixture's page links, cms-only.ts).
    const merged = linked.length
      ? { ...fs, title, body, links: [...linked, ...fs.links.filter((l) => l.targetType !== "external" && l.targetType !== "document")] }
      : { ...fs, title, body };
    // The CMS's photo or none, never the fixture's (§127).
    return photos && !rule.blocks && fs.type === "text" ? { ...merged, image } : merged;
  };

  /** A fixture rail section's people from a STRUCTURED section: each item's
   *  title, slug, heroText (the designation) and thumbnail, with no per-person
   *  fetch (§96). The CMS section's title, unless the rule keeps the fixture's,
   *  as the cards path below; body and links stay the fixture's. A person keeps
   *  their place without a photo when the photo is rejected. */
  const railItems = (fs: Extract<Section, { type: "rail" }>, as: ApiSection, name: string, keepTitle?: true): Section => {
    const photoRejects: string[] = [];
    const items = (as.items ?? []).map((item): Person => {
      // The person's name is the model's alt rule for a portrait (NID-CONTEXT
      // §12) — a card's own title, which media.ts allows as the fallback.
      const photo = toMediaAsset(item.thumbnail, { altFallback: item.title });
      if ("rejected" in photo) photoRejects.push(photo.rejected);
      const designation = item.heroText?.trim();
      return {
        id: String(item.id),
        name: item.title,
        slug: item.slug,
        // The CMS has no role vocabulary; not rendered (§96).
        role: "faculty",
        ...(designation ? { designation } : {}),
        ...("asset" in photo ? { photo: photo.asset } : {}),
      };
    });
    if (photoRejects.length) {
      log.notes.push(`${name}: ${photoRejects.length} photo${photoRejects.length === 1 ? "" : "s"} rejected (${[...new Set(photoRejects)].join("; ")})`);
    }
    if (!items.length) {
      log.static.push(`${name}(api section has no items)`);
      return fs;
    }
    const title = keepTitle ? boardTitle(fs, as) : cmsTitle(as);
    log.api.push(`${name}${title === fs.title ? "" : `→"${title}"`}(${items.length})`);
    return { ...fs, title, items };
  };

  /** A fixture rail section's people from a SPECIFIC section's person
   *  references (ReferenceMergeRule). */
  const referenceRail = (fs: Section, rule: ReferenceMergeRule, name: string): Section => {
    const as = referenceSection(api, rule);
    if (!as) {
      log.static.push(`${name}(no api section titled "${rule.referencesTitle}")`);
      return fs;
    }
    if (consumed.has(as)) {
      log.static.push(`${name}(api section "${rule.referencesTitle}" already used)`);
      return fs;
    }
    consumed.add(as);
    if (fs.type !== "rail") {
      log.static.push(`${name}(fixture section is ${fs.type}, not rail)`);
      return fs;
    }
    const refs = personRefs(as);
    if (!refs.length) {
      log.static.push(`${name}(api section "${rule.referencesTitle}" has no person reference)`);
      return fs;
    }
    // Each person is the record's, field by field; a field the record lacks is
    // left out, never the fixture person's (§127). A record that did not
    // arrive keeps the fixture person, which getPage removes (only `next dev`
    // gets here: a LIVE build has already failed on the fetch).
    const people: Person[] = [];
    refs.forEach((ref, i) => {
      const fallback = fs.items[i];
      const record = records.get(ref.slug);
      if (!record) {
        if (fallback) people.push(fallback);
        log.static.push(`${name}#${i + 1}(record ${ref.slug} unavailable${fallback ? "" : ", no fixture person"})`);
        return;
      }
      const personName = record.title?.trim() || ref.title;
      const designation = personDetail(record)?.designation?.trim() || undefined;
      // The person's name is the portrait's alt when the record gives none
      // (NID-CONTEXT §12). The record's thumbnail is the portrait; its `hero`
      // is a page banner.
      const media = toMediaAsset(record.thumbnail ?? ref.thumbnail, { altFallback: personName });
      if ("rejected" in media) log.notes.push(`${name}#${i + 1}: photo rejected (${media.rejected})`);
      const photo = "asset" in media ? media.asset : undefined;
      people.push({
        id: String(record.id),
        name: personName,
        slug: record.slug,
        // The CMS has no role vocabulary, and `role` is not rendered (§96).
        role: fallback?.role ?? "staff",
        ...(designation ? { designation } : {}),
        ...(photo ? { photo } : {}),
      });
      const fields = ["name", ...(designation ? ["designation"] : []), ...(photo ? ["photo"] : [])];
      log.api.push(`${name}#${i + 1}(${ref.slug}: ${fields.join(",")})`);
    });
    if (!people.length) return fs;
    fedBy.set(as, fs.id);
    return { ...fs, title: cmsTitle(as), items: people };
  };

  // A section a detail list feeds is logged by the detail block below, once.
  const detailTargets = detailSections(config.detail);
  // `body: "cms"`: the board's sections are the FIXTURE build's; the document's
  // own are placed below.
  const board = config.body === "cms" ? [] : fixture.page.sections;
  const sections: Section[] = board.map((fs): Section => {
    const name = sectionName(fs.id);
    const rule = config.sections[fs.id];
    if (!rule && detailTargets.has(fs.id) && detail) return fs;
    if (!rule) {
      log.static.push(fs.type === "links" ? `${name}(no link model)` : name);
      return fs;
    }
    if ("textTitle" in rule) return textBody(fs, rule, name);
    if ("referencesTitle" in rule) return referenceRail(fs, rule, name);
    const listed = structuredSection(fs, rule, name);
    return rule.bodyTitle ? textBody(listed, { textTitle: rule.bodyTitle }, `${name}.body`) : listed;
  });

  /** A fixture rail or cards section from its STRUCTURED section. */
  function structuredSection(fs: Section, rule: SectionMergeRule, name: string): Section {
    const found = structured(api, rule, consumed);
    const wanted = rule.requireTitle;
    const as =
      typeof found !== "string" && wanted && !hasMatchTitle(found, wanted)
        ? `no api section key=${rule.structuredKey} titled "${wanted}"`
        : found;
    if (typeof as === "string") {
      log.static.push(`${name}(${as})`);
      return fs;
    }
    consumed.add(as);
    if (fs.type === "rail") {
      const rail = railItems(fs, as, name, rule.keepTitle);
      if (rail !== fs) fedBy.set(as, fs.id);
      return rail;
    }
    if (fs.type !== "cards" && !(fs.type === "text" && rule.itemParent)) {
      log.static.push(`${name}(fixture section is ${fs.type}, not cards)`);
      return fs;
    }

    // cardKind() and pagePath() read an item's parent, so an API item takes the
    // parent its fixture siblings hang off, or the rule's.
    const parent =
      rule.itemParent ?? (fs.type === "cards" ? fs.items.find((i): i is Page => "parent" in i)?.parent : undefined) ?? null;
    if (!parent) {
      log.static.push(`${name}(fixture items have no routable parent)`);
      return fs;
    }
    const items = toCards(as, rule, parent, name);
    if (!items) return fs;
    fedBy.set(as, fs.id);

    // An API-fed section takes the API's title, unless the rule keeps the
    // fixture's. The fixture's links stay: the API has no link model for a
    // section. A text slot's body rides along as a lead-in, which getPage
    // removes in LIVE like any other (cms-only.ts).
    const title = rule.keepTitle ? boardTitle(fs, as) : cmsTitle(as);
    log.api.push(`${name}${title === fs.title ? "" : `→"${title}"`}(${items.length})`);
    return fs.type === "cards"
      ? { ...fs, title, items }
      : { id: fs.id, page: fs.page, order: fs.order, type: "cards", title, body: fs.body, items, links: fs.links, contacts: fs.contacts };
  }

  if (detail) {
    const lists = config.detail?.lists ?? {};
    const LISTS: DetailList[] = ["disciplines", "serviceCentres", "labAndFacilities"];
    for (const list of LISTS) {
      // A campus record lists the Foundation Programme among its disciplines;
      // it is not one (not-disciplines.ts).
      const entries = list === "disciplines" ? detail[list].filter((e) => !NOT_A_DISCIPLINE.has(e.slug)) : detail[list];
      const sectionId = lists[list];
      if (!sectionId) {
        if (entries.length) log.notes.push(`detail.${list}: ${entries.length} ${entries.length === 1 ? "entry" : "entries"}, no board slot`);
        continue;
      }
      const at = sections.findIndex((s) => s.id === sectionId);
      const name = sectionName(sectionId);
      const fs = sections[at];
      if (!fs) {
        log.static.push(`${name}(no fixture section ${sectionId})`);
        continue;
      }
      if (!entries.length) {
        log.static.push(`${name}(detail.${list} empty)`);
        continue;
      }
      if (fs.type === "cards") {
        sections[at] = { ...fs, items: detailCards(entries, name) };
        log.api.push(`${name}(${entries.length} from detail.${list})`);
        continue;
      }
      const links = detailLinks(entries);
      if (!links.length) {
        log.static.push(`${name}(detail.${list}: ${entries.length} ${entries.length === 1 ? "entry" : "entries"}, none routable)`);
        continue;
      }
      sections[at] = fs.type === "links" ? { ...fs, items: links } : { ...fs, links };
      log.api.push(`${name}(${links.length} of ${entries.length} from detail.${list})`);
    }
    const unusedFields = (["address", "mapEmbedUrl", "hostelCapacity", "campusSize", "establishedYear"] as const)
      .filter((f) => detail[f] !== null);
    if (unusedFields.length) log.notes.push(`detail unused: ${unusedFields.join(", ")}`);
  }

  markStatic(staticSlots, fixture, { ...fixture, page: { ...page, sections }, derived });
  const fixtureIds = new Set(fixture.page.sections.map((s) => s.id));
  const appendedAfter = new Map<string, Section[]>();
  for (const rule of config.appendSections ?? []) {
    const name = `appended:${rule.structuredKey}${rule.nth && rule.nth > 1 ? `#${rule.nth}` : ""}`;
    if (!fixtureIds.has(rule.after)) {
      log.static.push(`${name}(no fixture section ${rule.after} to follow)`);
      continue;
    }
    const as = structured(api, rule, consumed);
    if (typeof as === "string") {
      log.static.push(`${name}(${as})`);
      continue;
    }
    consumed.add(as);
    const title = as.title?.trim();
    if (!title) {
      // A section title is column 1 of the section's first row; none to show.
      log.static.push(`${name}(api section has no title)`);
      continue;
    }
    const items = toCards(as, rule, rule.itemParent, name);
    if (!items) continue;
    fedBy.set(as, rule.id);
    log.appended.push(`${rule.structuredKey} "${title}"(${items.length})`);
    const list = appendedAfter.get(rule.after) ?? [];
    list.push({
      id: rule.id,
      page: fixture.page.id,
      order: 0,
      type: "cards",
      title,
      items,
      links: [],
      contacts: [],
    });
    appendedAfter.set(rule.after, list);
  }
  // Appended sections arrive with order 0, and nothing is renumbered here:
  // a renumbered fixture section is a new object, which cms-only.ts would read
  // as CMS-fed. It renumbers the page once it has removed the fixture's (§130).
  page.sections = appendedAfter.size
    ? sections.flatMap((s) => [s, ...(appendedAfter.get(s.id) ?? [])])
    : sections;

  if (config.appendText) {
    // Walk the document in CMS order. A section a rule fed moves the anchor; a
    // section nothing claimed follows the anchor, or, before any fed section,
    // waits for the next one and goes in front of it. With none fed after it,
    // it closes the page.
    const after = new Map<string, Section[]>();
    const before = new Map<string, Section[]>();
    let anchor: string | undefined;
    let waiting: Section[] = [];
    // The standfirst's own section, when no rule takes the blocks after the
    // one it used: those blocks open the page, right under the standfirst, so
    // nothing the CMS sends is dropped for want of a slot (About NID's five
    // paragraphs after its first, STAGE-0-NOTES §132).
    let lead: Section | undefined;
    for (const as of [...api.sections].sort((a, b) => a.orderIndex - b.orderIndex)) {
      const fed = fedBy.get(as);
      if (fed) {
        if (waiting.length) before.set(fed, [...(before.get(fed) ?? []), ...waiting]);
        waiting = [];
        anchor = fed;
        continue;
      }
      const isIntro = as === introPick?.section;
      if (as.type !== "SPECIFIC" || (consumed.has(as) && !isIntro)) continue;
      if (isIntro && !(as.blocks ?? []).some((b) => b !== introPick!.block)) continue;
      const title = cmsTitle(as);
      if (!title) {
        // A section title is column 1 of the section's first row; none to show.
        log.static.push(`appended:${as.id}(api section has no title)`);
        continue;
      }
      const blank: Section = { id: `section-cms-${as.id}`, page: fixture.page.id, order: 0, type: "text", title: "", items: [], links: [], contacts: [] };
      const rule: TextMergeRule = isIntro ? { textTitle: title, linkBlocks: true, afterIntro: true } : { textTitle: title, linkBlocks: true };
      const made = textBody(blank, rule, `appended:"${title}"`, as);
      if (made === blank) continue;
      if (isIntro) lead = made;
      else if (anchor) after.set(anchor, [...(after.get(anchor) ?? []), made]);
      else waiting.push(made);
    }
    if (lead || after.size || before.size || waiting.length) {
      page.sections = [
        ...(lead ? [lead] : []),
        ...page.sections.flatMap((s) => [...(before.get(s.id) ?? []), s, ...(after.get(s.id) ?? [])]),
        ...waiting,
      ];
    }
  }

  if (config.body === "cms") {
    // Every section in CMS order, shaped by what it holds, never by its title:
    // the editors rename them. A section the standfirst consumed contributes
    // only the blocks after the one it took.
    const made: Section[] = [];
    for (const as of [...api.sections].sort((a, b) => a.orderIndex - b.orderIndex)) {
      const isIntro = as === introPick?.section;
      if (consumed.has(as) && !isIntro) continue;
      if (isIntro && !(as.blocks ?? []).some((b) => b !== introPick!.block)) continue;
      const title = cmsTitle(as);
      const name = `cms:"${title || as.id}"`;
      if (!title) {
        // A section title is column 1 of the section's first row; none to show.
        log.static.push(`${name}(api section has no title)`);
        continue;
      }
      const id = `section-cms-${as.id}`;
      const blank: Section = { id, page: fixture.page.id, order: 0, type: "text", title: "", items: [], links: [], contacts: [] };
      if (as.type === "STRUCTURED") {
        consumed.add(as);
        const items = cmsItemLinks(as, name, log.notes);
        if (!items.length) {
          log.static.push(`${name}(no item with a route)`);
          continue;
        }
        fedBy.set(as, id);
        log.api.push(`${name}(${items.length} item${items.length === 1 ? "" : "s"})`);
        made.push({ ...blank, type: "links", title, items });
        continue;
      }
      if (as.type !== "SPECIFIC") continue;
      const blocks = (as.blocks ?? []).filter((b) => b !== introPick?.block);
      const linksOnly = blocks.length > 0 && blocks.every((b) => (b.blockType as string) === "LINK");
      const rule: TextMergeRule = isIntro ? { textTitle: title, linkBlocks: true, afterIntro: true } : { textTitle: title, linkBlocks: true };
      const fs: Section = linksOnly && !isIntro ? { ...blank, type: "links" } : blank;
      const section = textBody(fs, rule, name, as);
      if (section !== fs) made.push(section);
    }
    page.sections = made;
  }

  if (photos) {
    // The photos no text section drew as its own: a second one, or one in a
    // section that is cards, links or slices. Each follows the section it came
    // in, untitled. Those of the standfirst's section, when it has no section
    // of its own, open the page.
    const follow = new Map<string, Section[]>();
    const opening: Section[] = [];
    const onPage = new Set(page.sections.map((s) => s.id));
    for (const as of [...api.sections].sort((a, b) => a.orderIndex - b.orderIndex)) {
      const assets: MediaAsset[] = [];
      const refusals: string[] = [];
      for (const b of as.blocks ?? []) {
        if (b.blockType !== "IMAGE" || drawn.has(b)) continue;
        const result = media(b.media);
        if ("asset" in result) assets.push(result.asset);
        else refusals.push(result.rejected);
      }
      const name = `"${cmsTitle(as) || as.id}"`;
      if (refusals.length) log.notes.push(`${name}: image rejected (${refusals.join("; ")})`);
      if (!assets.length) continue;
      const at = fedBy.get(as);
      const placed = at !== undefined && onPage.has(at);
      if (!placed && as !== introPick?.section) {
        log.notes.push(`${name}: ${assets.length} image${assets.length === 1 ? "" : "s"} not shown, the section is not on the page`);
        continue;
      }
      const made = assets.map((image, i): Section => ({
        id: `section-cms-${as.id}-photo-${i + 1}`,
        page: fixture.page.id,
        order: 0,
        type: "text",
        title: "",
        image,
        items: [],
        links: [],
        contacts: [],
      }));
      log.api.push(`${name}: ${made.length} photo${made.length === 1 ? "" : "s"}`);
      if (placed) follow.set(at, made);
      else opening.push(...made);
    }
    if (follow.size || opening.length) {
      page.sections = [...opening, ...page.sections.flatMap((s) => [s, ...(follow.get(s.id) ?? [])])];
    }
  }

  if (contactsTo === "sections") {
    // A contact's label names its section in the document's language, and the
    // CMS translates labels with titles (KMC's are Hindi on /hi), so a label
    // may equal the section's shown title or its English match title (§189).
    const matchOf = new Map([...fedBy].map(([as, id]) => [id, matchTitle(as)]));
    const names = (s: Section) => [s.title, matchOf.get(s.id)].filter((t): t is string => Boolean(t));
    const owner = (label: string) =>
      page.sections.find((s) => names(s).some((title) => label === title || label.startsWith(`${title} (`)));
    const claimed = new Map<string, LabelValue[]>();
    for (const { label, value } of contacts) {
      const section = owner(label.trim());
      if (section) claimed.set(section.id, [...(claimed.get(section.id) ?? []), { label, value }]);
      else (log.lines ??= []).push(`contact dropped — "${label}" ${value}: no section on the page is titled so`);
    }
    if (claimed.size) {
      page.sections = page.sections.map((s) => (claimed.has(s.id) ? { ...s, contacts: claimed.get(s.id)! } : s));
      log.api.push(`contacts(${[...claimed.values()].flat().length} to sections)`);
    } else log.static.push(contacts.length ? "contacts(none claimed by a section)" : "contacts(api empty)");
  }

  // The back link is getPage's to log: it reads the document's parent there
  // (§186). The sibling band is the fixture's unless siblingBandFrom read the
  // menu (§139).
  if (derived.siblingBand.length && derived.siblingBand === fixture.derived.siblingBand) log.static.push("siblingBand");

  // Page order is the fixture's; the API's orderIndex never reorders a slot.
  // A tie is logged because it makes the API's own order ambiguous.
  const byIndex = new Map<number, ApiSection[]>();
  for (const s of api.sections) byIndex.set(s.orderIndex, [...(byIndex.get(s.orderIndex) ?? []), s]);
  for (const [index, tied] of byIndex) {
    if (tied.length > 1) {
      log.notes.push(`orderIndex ${index} tie: ${tied.map((s) => `"${s.title ?? s.id}"`).join(", ")}`);
    }
  }

  const unused = api.sections.filter((s) => !consumed.has(s));
  log.notes.push(
    `unused api sections: ${
      unused.length
        ? unused.map((s) => `"${s.title ?? s.id}" (${s.structuredContentType?.key ?? s.type})`).join(", ")
        : "none"
    }`,
  );

  return { response: { ...fixture, page, derived }, sources: log, staticSlots, cmsBodies, ...(bandParent ? { bandParent } : {}) };
}
