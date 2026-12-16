// The public CMS API's response shapes, typed from the live
// GET /public/content/{slug} response and its OpenAPI document (/api/docs-json).
// Hand-written, not generated: the guards check only the fields the front end
// reads and let anything else through, because the backend keeps adding fields
// and an unknown one must never cost us a page.
//
// One generic document model serves every page, Home included: sections are
// SPECIFIC (blocks) or STRUCTURED (items of one content type). There is no
// per-page shape and no machine key on a SPECIFIC section — see getHome.ts.

export interface ContentTypeRef {
  key: string;
  displayName: string;
}

export interface FocalPoint {
  x: number;
  y: number;
}

export interface MediaRef {
  id: string;
  url: string;
  altText: string | null;
  /** The uploaded FILE's name much of the time ("news-1.jpg") — never alt text. */
  title: string | null;
  caption: string | null;
  mimeType: string;
  /** Pixels; null for a video, a PDF or a file the backend has not measured
   *  (NID-backend `MediaRefDto`, frontend-api-guide §3 "IMAGE / VIDEO"). */
  width?: number | null;
  height?: number | null;
  /** 0–1 from the top left; null means centre. */
  focal?: FocalPoint | null;
}

export interface CardRef {
  id: number;
  /** Flat and globally unique (`convocation-2026`) — not a path. */
  slug: string;
  /** Not served today — routes come from pathOfCmsSlug(). Nothing may depend
   *  on it; it is typed so a future `path` is used rather than ignored. */
  path?: string | null;
  title: string;
  heroText: string | null;
  thumbnail: MediaRef | null;
  contentType: ContentTypeRef;
  publishedAt: string | null;
  /** A `book` record's own fields (KMC's book lists, §134); absent on every
   *  other type. */
  book?: { author: string | null; discipline: string | null } | null;
}

export interface SectionBlock {
  id: number;
  blockType: "TEXT" | "IMAGE" | "VIDEO" | "CONTENT_REFERENCE";
  orderIndex: number;
  /** HTML, not plain text — about-nid's sixth block carries a <strong>. */
  text: string | null;
  /** The file of an IMAGE or VIDEO block. */
  media: MediaRef | null;
  /** The record a CONTENT_REFERENCE block points at, as a card: title,
   *  thumbnail and content type inline, but not the record's typed `detail`
   *  (a person's designation) — that takes a fetch of the record itself. */
  referencedItem?: CardRef | null;
}

export interface Section {
  id: number;
  title: string | null;
  orderIndex: number;
  type: "SPECIFIC" | "STRUCTURED";
  blocks: SectionBlock[] | null;
  structuredContentType: ContentTypeRef | null;
  structuredMode: "CURATED" | "DYNAMIC" | null;
  items: CardRef[] | null;
  /** Never sent by the API: on a non-English page, the English title of the
   *  section with the same id, which by-title rules match on (match-titles.ts,
   *  STAGE-0-NOTES §189). */
  matchTitle?: string | null;
}

export interface Seo {
  metaTitle: string | null;
  metaDescription: string | null;
  keywords: string | null;
  canonicalUrl: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  ogImage: MediaRef | null;
  isIndexed: boolean;
  isFollowed: boolean;
}

/** EMAIL | PHONE only: the DTO has no way to say "a link to a page". */
export interface ContactRef {
  label: string;
  type: "EMAIL" | "PHONE";
  value: string;
  personName: string | null;
}

export interface NavItem {
  id: number;
  label: string;
  slug: string;
  /** Not served today — getSiteChrome derives it with pathOfCmsSlug(). */
  path?: string | null;
  orderIndex: number;
  children: NavItem[];
}

/** `detail` on a "Campus Detail" document — a typed record beside the generic
 *  sections, so it is read ONLY by the page adapter, which turns it into
 *  ordinary Sections and key-info rows. Nothing downstream sees this shape. */
export interface CampusDetail {
  address: string | null;
  mapEmbedUrl: string | null;
  hostelCapacity: number | null;
  campusSize: string | null;
  establishedYear: number | null;
  disciplines: CardRef[];
  serviceCentres: CardRef[];
  labAndFacilities: CardRef[];
}

export interface Fact {
  label: string;
  value: string;
}

/** `parent` on a document: the page above it in the site's tree, in the
 *  language asked for. `slug` is a CMS slug, not a URL (pathOfCmsSlug). */
export interface ParentRef {
  id: number;
  slug: string;
  title: string | null;
}

export interface PublicContentResponse {
  id: number;
  slug: string;
  /** The language asked for (`?lang=`, frontend-api-guide §2.10). Text with no
   *  Hindi comes back in English, so this says what was asked, not what came. */
  language?: "en" | "hi";
  /** Whether the page has any Hindi text. With `lang=hi` and false, the whole
   *  page is English (§136). Optional, like every field the guard does not
   *  need: a document without it still renders. */
  hasTranslation?: boolean;
  title: string | null;
  heroText: string | null;
  thumbnail: MediaRef | null;
  hero: MediaRef[];
  publishedAt: string | null;
  seo: Seo | null;
  contacts?: ContactRef[];
  /** The key-info rail's facts, in display order, both plain editable text; `[]`
   *  when none (backend frontend-api-guide §3, STAGE-0-NOTES §137). */
  facts?: Fact[];
  sections: Section[];
  /** A template's typed record — `CampusDetail` on "Campus Detail", null on a
   *  generic page. Unvalidated here on purpose: a malformed detail must cost
   *  the page its detail-fed units, not the whole document. Read it through
   *  campusDetail(). */
  detail?: unknown;
  /** `footer` is ONE flat list; getSiteChrome splits it into two columns. */
  navigation: { header: NavItem[]; footer: NavItem[] } | null;
  /** The page above this one; null at the top (home) and where the CMS has
   *  none. Optional: a document without it still renders (§186). */
  parent?: ParentRef | null;
}

/** GET /public/site-config. `value` is already-parsed JSON for a JSON setting. */
export interface SiteSetting {
  key: string;
  group: string;
  valueType: string;
  value: unknown;
}
export interface SiteConfig {
  settings: SiteSetting[];
  /** The languages the CMS serves (`["en", "hi"]`), for a language switch. The
   *  routes come from the build flag (src/i18n/routing.ts), not from this. */
  languages?: string[];
}

/** GET /public/contact-details. */
export interface ContactDetail {
  id: number;
  label: string;
  type: "EMAIL" | "PHONE";
  value: string;
  orderIndex: number;
}

/** GET /public/content-items?… */
export interface ContentItems {
  items: CardRef[];
  pagination?: { page: number; limit: number; total: number; totalPages: number };
}

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string";
const isStrOrNull = (v: unknown) => v === null || v === undefined || isStr(v);

export function isMediaRef(v: unknown): v is MediaRef {
  return isObj(v) && isStr(v.id) && isStr(v.url) && isStrOrNull(v.altText);
}

export function isCardRef(v: unknown): v is CardRef {
  return (
    isObj(v) &&
    typeof v.id === "number" &&
    isStr(v.slug) &&
    isStr(v.title) &&
    isStrOrNull(v.publishedAt) &&
    isStrOrNull(v.path) &&
    (v.thumbnail === null || v.thumbnail === undefined || isMediaRef(v.thumbnail)) &&
    (v.book === null || v.book === undefined || (isObj(v.book) && isStrOrNull(v.book.author) && isStrOrNull(v.book.discipline)))
  );
}

function isBlock(v: unknown): v is SectionBlock {
  return (
    isObj(v) &&
    isStr(v.blockType) &&
    isStrOrNull(v.text) &&
    (v.media === null || v.media === undefined || isMediaRef(v.media)) &&
    (v.referencedItem === null || v.referencedItem === undefined || isCardRef(v.referencedItem))
  );
}

function isContactRef(v: unknown): v is ContactRef {
  return isObj(v) && isStr(v.label) && isStr(v.value);
}

function isFact(v: unknown): v is Fact {
  return isObj(v) && isStr(v.label) && isStr(v.value);
}

function isSection(v: unknown): v is Section {
  if (!isObj(v)) return false;
  const ct = v.structuredContentType;
  return (
    isStrOrNull(v.title) &&
    (ct === null || ct === undefined || (isObj(ct) && isStr(ct.key))) &&
    (v.blocks === null || v.blocks === undefined || (Array.isArray(v.blocks) && v.blocks.every(isBlock))) &&
    (v.items === null || v.items === undefined || (Array.isArray(v.items) && v.items.every(isCardRef)))
  );
}

function isSeo(v: unknown): v is Seo {
  return isObj(v) && isStrOrNull(v.metaTitle) && isStrOrNull(v.metaDescription);
}

const isNumOrNull = (v: unknown) => v === null || v === undefined || typeof v === "number";
const isCardList = (v: unknown) => Array.isArray(v) && v.every(isCardRef);

/** The document's campus detail, or null when it has none or it is malformed. */
export function campusDetail(api: PublicContentResponse): CampusDetail | null {
  const d = api.detail;
  if (!isObj(d)) return null;
  const ok =
    isStrOrNull(d.address ?? null) &&
    isStrOrNull(d.mapEmbedUrl ?? null) &&
    isStrOrNull(d.campusSize ?? null) &&
    isNumOrNull(d.hostelCapacity) &&
    isNumOrNull(d.establishedYear) &&
    isCardList(d.disciplines ?? []) &&
    isCardList(d.serviceCentres ?? []) &&
    isCardList(d.labAndFacilities ?? []);
  if (!ok) return null;
  return {
    address: (d.address as string | null | undefined) ?? null,
    mapEmbedUrl: (d.mapEmbedUrl as string | null | undefined) ?? null,
    hostelCapacity: (d.hostelCapacity as number | null | undefined) ?? null,
    campusSize: (d.campusSize as string | null | undefined) ?? null,
    establishedYear: (d.establishedYear as number | null | undefined) ?? null,
    disciplines: (d.disciplines as CardRef[] | undefined) ?? [],
    serviceCentres: (d.serviceCentres as CardRef[] | undefined) ?? [],
    labAndFacilities: (d.labAndFacilities as CardRef[] | undefined) ?? [],
  };
}

/** `detail` on a "person" record — only the fields the site renders. */
export interface PersonDetail {
  designation: string | null;
  email: string | null;
  /** Plain text, paragraphs split by blank lines (a member page's Bio, §83). */
  bio: string | null;
}

/** The record's person detail, or null when it has none or it is malformed. */
export function personDetail(api: PublicContentResponse): PersonDetail | null {
  const d = api.detail;
  if (!isObj(d) || !isStrOrNull(d.designation ?? null) || !isStrOrNull(d.email ?? null) || !isStrOrNull(d.bio ?? null)) {
    return null;
  }
  return {
    designation: (d.designation as string | null | undefined) ?? null,
    email: (d.email as string | null | undefined) ?? null,
    bio: (d.bio as string | null | undefined) ?? null,
  };
}

/** `detail` on a "discipline" record (probed 30 Sep 2026). `seats` arrives as a
 *  string ("19"); the faculty is a card (`academic_faculty`), the campuses a card
 *  list. Only the fields the programme pages read are typed; facultyMembers and
 *  studentWorks are for the discipline pages. */
export interface DisciplineDetail {
  seats: string | null;
  shortName: string | null;
  faculty: CardRef | null;
  campuses: CardRef[];
  /** People as cards: the role line is the card's heroText. */
  facultyMembers: CardRef[];
  /** Works as cards; the student's name is only on each work's record. */
  studentWorks: CardRef[];
  studentWorkDescription: string | null;
}

/** The record's discipline detail, or null when it has none or it is malformed. */
export function disciplineDetail(api: PublicContentResponse): DisciplineDetail | null {
  const d = api.detail;
  if (!isObj(d)) return null;
  const seats = d.seats ?? null;
  const faculty = d.faculty ?? null;
  const ok =
    (seats === null || isStr(seats) || typeof seats === "number") &&
    isStrOrNull(d.shortName ?? null) &&
    (faculty === null || isCardRef(faculty)) &&
    isCardList(d.campuses ?? []) &&
    isCardList(d.facultyMembers ?? []) &&
    isCardList(d.studentWorks ?? []) &&
    isStrOrNull(d.studentWorkDescription ?? null);
  if (!ok) return null;
  return {
    seats: seats === null ? null : String(seats),
    shortName: (d.shortName as string | null | undefined) ?? null,
    faculty: faculty as CardRef | null,
    campuses: (d.campuses as CardRef[] | undefined) ?? [],
    facultyMembers: (d.facultyMembers as CardRef[] | undefined) ?? [],
    studentWorks: (d.studentWorks as CardRef[] | undefined) ?? [],
    studentWorkDescription: (d.studentWorkDescription as string | null | undefined) ?? null,
  };
}

/** `detail` on a "student_work" record: the student, named only here. */
export function studentWorkDetail(api: PublicContentResponse): { studentName: string | null } | null {
  const d = api.detail;
  if (!isObj(d) || !isStrOrNull(d.studentName ?? null)) return null;
  return { studentName: (d.studentName as string | null | undefined) ?? null };
}

/** `detail` on a "convocation" record (probed 14 Dec 2026): `convocationNumber`
 *  is null on all 48, so its type is unseen. A whole number, or a string of
 *  digits, is read; anything else is no number, not a malformed record. */
export function convocationNumber(api: PublicContentResponse): number | null {
  const d = api.detail;
  if (!isObj(d)) return null;
  const v = d.convocationNumber;
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d+$/.test(v.trim()) ? Number(v) : NaN;
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** `detail` on a "student_award" record. The recipient arrives as a card (name,
 *  slug, thumbnail inline). `awardYear` is null on every record (28 Sep 2026). */
export interface AwardDetail {
  awardName: string | null;
  awardYear: number | null;
  recipient: CardRef | null;
}

/** The record's award detail, or null when it has none or it is malformed. */
export function awardDetail(api: PublicContentResponse): AwardDetail | null {
  const d = api.detail;
  if (!isObj(d) || !isStrOrNull(d.awardName ?? null) || !isNumOrNull(d.awardYear)) return null;
  const recipient = d.recipient ?? null;
  if (recipient !== null && !isCardRef(recipient)) return null;
  return {
    awardName: (d.awardName as string | null | undefined) ?? null,
    awardYear: (d.awardYear as number | null | undefined) ?? null,
    recipient,
  };
}

const isParentRef = (v: unknown): v is ParentRef => isObj(v) && isStr(v.slug) && isStrOrNull(v.title);

export function isPublicContentResponse(v: unknown): v is PublicContentResponse {
  return (
    isObj(v) &&
    isStr(v.slug) &&
    isStrOrNull(v.title) &&
    isStrOrNull(v.heroText) &&
    Array.isArray(v.hero) &&
    v.hero.every(isMediaRef) &&
    (v.seo === null || v.seo === undefined || isSeo(v.seo)) &&
    (v.contacts === undefined || (Array.isArray(v.contacts) && v.contacts.every(isContactRef))) &&
    (v.language === undefined || v.language === "en" || v.language === "hi") &&
    (v.hasTranslation === undefined || typeof v.hasTranslation === "boolean") &&
    (v.facts === undefined || (Array.isArray(v.facts) && v.facts.every(isFact))) &&
    (v.parent === undefined || v.parent === null || isParentRef(v.parent)) &&
    Array.isArray(v.sections) &&
    v.sections.every(isSection)
  );
}

export function isSiteConfig(v: unknown): v is SiteConfig {
  return (
    isObj(v) &&
    Array.isArray(v.settings) &&
    v.settings.every((s) => isObj(s) && isStr(s.key))
  );
}

export function isContactDetails(v: unknown): v is ContactDetail[] {
  return (
    Array.isArray(v) &&
    v.every((c) => isObj(c) && isStr(c.label) && isStr(c.value) && isStr(c.type))
  );
}

export function isContentItems(v: unknown): v is ContentItems {
  return isObj(v) && Array.isArray(v.items) && v.items.every(isCardRef);
}
