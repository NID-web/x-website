// /about/student-awards — the award records, and the one place they are read:
// the gallery renders all of them and About's Student Awards section the two it
// features, so both show the same record (fixtures/student-awards.ts).
//
// The CMS's `student-awards` document has one CURATED section, "All Awards",
// listing the eight in the board's order. A list item carries only the project
// (title) and the detail (heroText); the award's name and the student are on the
// record's own `detail`, one document per row. Those fetches are cmsFetch's, so
// they are made once per build whichever page asks first.
//
// Content is the backend's, field by field: a field it does not serve is left
// out, never the fixture's, and a row missing its name, award or project is
// dropped (STAGE-0-NOTES §127; this replaced §64's per-field fixture fill). An
// unpublished document means no gallery page. Known limitation: a record has
// no destination page (no award route in sitemap.json), so rows do not link.
// Known limitation: `awardYear` is null on every record, so there is one group,
// not one per year.
import type { MediaAsset, PageResponse } from "@/lib/content-model";
import { logDetail, report } from "@/lib/api/build-mode";
import { cmsFetch, markOwnDocument } from "@/lib/api/client";
import { cardsTag } from "@/lib/api/cms-tags";
import { mediaExists, toMediaAsset } from "@/lib/api/media";
import { awardDetail, isPublicContentResponse, type CardRef } from "@/lib/api/types";
import type { AwardEntry } from "@/lib/content/editorial";
import { plainText } from "@/lib/content/format";
import { PAGE_ID, pathOf } from "@/lib/content/pages";
import { auditSummary, gatePage, logMissingRoutes } from "@/lib/content/route-gate";
import { ABOUT_BAND_PARENT, aboutChildrenBand } from "@/lib/content/sibling-bands";
import { menuBand } from "@/lib/content/menu-band";
import { menuTitleOf } from "@/lib/content/getSiteChrome";
import { AWARDS_SECTION, STUDENT_AWARDS } from "@/lib/content/fixtures/student-awards";
import { routeTitle } from "@/lib/nav-content";
import { markStatic, staticSlotsOf, type StaticSlots } from "@/lib/static-markers";
import { STUDENT_AWARDS_SLUG, pageDocument, publishedIndex } from "@/lib/content/published";
import { parentLink } from "@/lib/content/parent";
import { renderMemo } from "@/lib/content/render-memo";

export { AWARDS_SECTION };

export type AwardGroup = { label: string; items: AwardEntry[] };
export type AwardsResponse = Omit<PageResponse, "groupedItems"> & {
  groupedItems: Record<string, AwardGroup[]>;
  siblingBandParent: string;
  staticSlots: StaticSlots;
};

const PATH = pathOf(PAGE_ID.studentAwards)!;
const ABOUT = pathOf(PAGE_ID.about)!;
const ABOUT_AWARDS_SECTION = "section-about-student-awards";

interface Log {
  dropped: string[];
  standIn: number;
  rejected: string[];
  missing: number;
}

/** Portrait ids used by more than one DIFFERENT recipient: the CMS's stand-in
 *  for "no photo yet" (all eight recipients share one today). Derived from the
 *  data, never the filename. One person winning twice with one photo is not a
 *  stand-in. */
function standIns(recipients: Array<CardRef | null>): Set<string> {
  const slugsById = new Map<string, Set<string>>();
  for (const r of recipients) {
    if (!r?.thumbnail) continue;
    const slugs = slugsById.get(r.thumbnail.id) ?? new Set<string>();
    slugs.add(r.slug);
    slugsById.set(r.thumbnail.id, slugs);
  }
  return new Set([...slugsById].filter(([, slugs]) => slugs.size > 1).map(([id]) => id));
}

async function portraitOf(recipient: CardRef, stand: Set<string>, log: Log): Promise<MediaAsset | undefined> {
  const thumb = recipient.thumbnail;
  if (!thumb) return undefined;
  if (stand.has(thumb.id)) {
    log.standIn++;
    return undefined;
  }
  // Not decorative here: About draws the same portrait as a picture with alt
  // text; the gallery row sets its own alt="" beside the name.
  const media = toMediaAsset(thumb);
  if ("rejected" in media) {
    log.rejected.push(`${recipient.slug}: ${media.rejected}`);
    return undefined;
  }
  if (!(await mediaExists(media.asset))) {
    log.missing++;
    return undefined;
  }
  return media.asset;
}

/** An award record holds its recipient as a `person` card, whose name and
 *  portrait the row draws: a person's event refreshes the records
 *  (STAGE-0-NOTES §191). This is the one reader of award records. */
const AWARD_CARD_TAGS = [cardsTag("person")];

async function liveRows(items: CardRef[], log: Log): Promise<AwardEntry[]> {
  const records = await Promise.all(
    items.map((item) => cmsFetch(`/public/content/${item.slug}`, isPublicContentResponse, undefined, AWARD_CARD_TAGS)),
  );
  const details = records.map((r) => (r ? awardDetail(r) : null));
  const stand = standIns(details.map((d) => d?.recipient ?? null));

  const rows: AwardEntry[] = [];
  for (const [i, item] of items.entries()) {
    const record = records[i];
    const detail = details[i];
    const recipient = detail?.recipient ?? null;
    if (!recipient) {
      log.dropped.push(`${item.slug} (no recipient)`);
      continue;
    }
    const name = recipient.title?.trim() || undefined;
    const award = detail?.awardName?.trim() || undefined;
    const project = (record?.title ?? item.title)?.trim() || undefined;
    const intro = item.heroText ? plainText(item.heroText).text || undefined : undefined;
    if (!name || !award || !project) {
      log.dropped.push(`${item.slug} (no ${!name ? "name" : !award ? "award" : "project"})`);
      continue;
    }
    const portrait = await portraitOf(recipient, stand, log);
    rows.push({
      id: `award-${item.id}`,
      title: name,
      slug: recipient.slug,
      parent: PAGE_ID.studentAwards,
      template: "secondary",
      utility: "back",
      keyInfo: [],
      hero: portrait ? [portrait] : [],
      ...(intro ? { intro } : {}),
      sections: [],
      contacts: [],
      publishedAt: item.publishedAt,
      award,
      project,
    });
  }
  return rows;
}

async function loadAwards(): Promise<AwardsResponse | null> {
  const fixture = STUDENT_AWARDS;
  // publishedIndex(): the gallery's links, and About's, skip unpublished pages.
  const [doc] = await Promise.all([pageDocument(STUDENT_AWARDS_SLUG), publishedIndex()]);
  if ("unpublished" in doc) return null;
  const api = doc.api;
  // The back link: the document's parent (§186; null today), else About.
  const parent = await parentLink(api);
  const log: Log = { dropped: [], standIn: 0, rejected: [], missing: 0 };
  // The band: About NID's children in the header menu (§187), else the fixture's.
  const band = await menuBand("about-nid", PATH);
  const staticSlots: StaticSlots = band ? {} : { "derived.siblingBand": "static:sibling-bands.ts#aboutChildrenBand" };

  let groups: AwardGroup[];
  let sectionTitle: string | undefined;
  let apiLine = "api=none";
  if (api) {
    const section = api.sections.find(
      (s) => s.type === "STRUCTURED" && s.structuredContentType?.key === "student_award",
    );
    const items = section?.items ?? [];
    const rows = await liveRows(items, log);
    sectionTitle = section?.title?.trim() ?? "";
    groups = rows.length ? [{ label: sectionTitle || "All Awards", items: rows }] : [];
    apiLine = `api=title,seo,section "${section?.title ?? "none"}"(${items.length}),records(${rows.length})`;
  } else {
    groups = fixture.groupedItems[AWARDS_SECTION] ?? [];
  }

  const rows = groups.flatMap((g) => g.items);
  // LIVE: the document's title, SEO and section title, or none (§127).
  const response: PageResponse = {
    page: {
      ...fixture.page,
      ...(api
        ? {
            title: api.title!.trim(),
            seoTitle: api.seo?.metaTitle?.trim() || undefined,
            seoDescription: api.seo?.metaDescription?.trim() || undefined,
          }
        : {}),
      sections: fixture.page.sections.map((s) =>
        s.id === AWARDS_SECTION && s.type === "cards" ? { ...s, title: sectionTitle ?? s.title, items: rows } : s,
      ),
    },
    derived: {
      ...fixture.derived,
      backNav: parent ?? { label: (await menuTitleOf(ABOUT)) ?? routeTitle(ABOUT) ?? "About NID", href: ABOUT },
      siblingBand: band?.items ?? aboutChildrenBand(),
    },
  };
  const gated = gatePage(response);

  logDetail(
    `[cms] ${PATH}: ${apiLine}` +
      ` · rows ${rows.length}` +
      (api
        ? ` · portrait stand-in ${log.standIn}, portrait missing ${log.missing}` +
          (log.rejected.length ? `, portrait rejected ${log.rejected.length} (${log.rejected.join("; ")})` : "") +
          ` · dropped ${log.dropped.length}${log.dropped.length ? ` (${log.dropped.join(", ")})` : ""}`
        : "") +
      (parent ? " · backNav←parent" : "") +
      (band ? ` · ${band.note}` : "") +
      ` · static=${[...(parent ? [] : ["backNav"]), ...(band ? [] : ["siblingBand"])].join(",") || "none"} · fixture=${api ? "none" : "all rows"}` +
      ` · no row links (no award route) · ${auditSummary(gated.audit)}`,
  );
  report({ t: "awards", rows: rows.length, live: Boolean(api), standIn: log.standIn });
  logMissingRoutes(PATH, gated.audit);

  return {
    ...gated.response,
    groupedItems: { [AWARDS_SECTION]: groups },
    siblingBandParent: band?.parent || ABOUT_BAND_PARENT,
    staticSlots: staticSlotsOf(PATH, staticSlots, { ...gated.response, parent }),
  };
}

// Memoised like the archive (render-memo.ts): the gallery and About both read it.
const awards = renderMemo(loadAwards);

/** The gallery, or null when its document is not published (§127). */
export function getAwards(): Promise<AwardsResponse | null> {
  return awards();
}

/** getAwards for the gallery's own page, which re-renders on its next load
 *  after its document is edited (§210). About reads getAwards and does not. */
export async function getAwardsPage(): Promise<AwardsResponse | null> {
  const [response] = await Promise.all([awards(), markOwnDocument(STUDENT_AWARDS_SLUG)]);
  return response;
}

/** About's Student Awards section: its own selection (which students), the
 *  gallery's records (who they are). A featured slug with no record keeps the
 *  fixture item it has, which a LIVE build then removes (cms-only.ts, §127). */
export async function withAwardRecords(response: PageResponse, staticSlots: StaticSlots): Promise<PageResponse> {
  const rows = ((await getAwards())?.groupedItems[AWARDS_SECTION] ?? []).flatMap((g) => g.items);
  const sections = response.page.sections.map((s) =>
    s.id === ABOUT_AWARDS_SECTION && s.type === "cards"
      ? { ...s, items: s.items.map((item) => ("slug" in item && rows.find((r) => r.slug === item.slug)) || item) }
      : s,
  );
  // markStatic: About's cards are the gallery's records.
  markStatic(staticSlots, rows.length ? `section:${ABOUT_AWARDS_SECTION}` : [], null);
  return { ...response, page: { ...response.page, sections } };
}
