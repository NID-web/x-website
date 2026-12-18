import clsx from "clsx";
import { GridItem, type GridStart } from "@/components/layout/GridItem";
import { ClampedProse, type Clamp } from "@/components/spine/ClampedProse";
import { Prose } from "@/components/spine/Prose";
import { Cta } from "@/components/spine/Cta";
import { Overline } from "@/components/home/parts";
import type { LabelValue, Link } from "@/lib/content-model";
import { builtHref, contactCta, ctaProps } from "@/lib/content/links";
import { isOffSite } from "@/lib/external-sites";
import { staticMark as staticMarkOf, type StaticMark, type StaticSlots } from "@/lib/static-markers";

// Column 1 is the rail wherever there is one, and no card may land in it. Where
// the rail exists, the content columns beside it — measured on the rendered
// page, 330 × 4 at 1440 and 309 × 3 at 1024. Below laptop (350 × 2 at 768,
// 358 × 1 at 390) there is no rail: the title is a full-row band, cards flow,
// and nothing is pinned, which every START entry already guarantees by being
// laptop:/desktop:-scoped.
const CONTENT_COLUMNS = { laptop: 2, desktop: 3 } as const;
type RailRange = keyof typeof CONTENT_COLUMNS;

/** The shape of a section's card field, per range that has a rail. */
export interface CardField {
  /** Content cells row 1 leaves open beside the title once its neighbours — a
   *  lead card, a pinned utility slot — are placed. Cards before this index
   *  share the title's row and need no pin: the title holds column 1. */
  open: Record<RailRange, number>;
  /** The first row whose opening card is pinned to column 2. 2 when column 1
   *  of row 2 is free; 3 where a rail tile already holds it. */
  pinFrom: Record<RailRange, number>;
}

/** Cards in a section's title row with no lead and no utility slot. */
export const TITLE_ROW_FIELD: CardField = {
  open: { laptop: CONTENT_COLUMNS.laptop, desktop: CONTENT_COLUMNS.desktop },
  pinFrom: { laptop: 2, desktop: 2 },
};

/** Whether card `index` opens a row that must be pinned at this range. A
 *  function of position, not a list of indices: an editor-set DYNAMIC limit of
 *  7 wraps exactly as one of 4 does. */
function opensPinnedRow(index: number, field: CardField, range: RailRange) {
  const columns = CONTENT_COLUMNS[range];
  const open = Math.max(0, field.open[range]);
  if (index < open) return false;
  const k = index - open;
  return k % columns === 0 && 2 + k / columns >= field.pinFrom[range];
}

/** Explicit column start for card `index` of a section, or undefined to flow. */
export function startIn(index: number, field: CardField): GridStart | undefined {
  const laptop = opensPinnedRow(index, field, "laptop");
  const desktop = opensPinnedRow(index, field, "desktop");
  if (laptop && desktop) return 2;
  if (laptop) return "2-laptop";
  if (desktop) return "2-desktop";
  return undefined;
}

/** Explicit column start for cells in a section's title row. */
export function startOf(index: number): GridStart | undefined {
  return startIn(index, TITLE_ROW_FIELD);
}

/** A link resolved to a site path, or an authored Link. */
export interface ResolvedLink {
  label: string;
  href: string;
}

// `items-end` sits every row on the bottom of its grid row, so where one label
// wraps and its neighbour doesn't, their rules still line up (STAGE-0-NOTES
// §164). It carries the grid's own breakpoint prefix: on the one-column flex
// stack below it, `items-end` would push every row to the right edge.
const TWO_UP = {
  "tablet-only":
    "tablet:max-laptop:grid tablet:max-laptop:grid-cols-2 tablet:max-laptop:items-end tablet:max-laptop:gap-x-gutter tablet:max-laptop:gap-y-rowgutter",
  "tablet-up": "tablet:grid tablet:grid-cols-2 tablet:items-end tablet:gap-x-gutter tablet:gap-y-rowgutter",
  /** Two across from tablet, three at desktop — inside a `span="hero"` cell
   *  (columns 2–3, then 2–4) the gutters are the page's, so the rows sit on
   *  real columns. People's sub-page grid (§81). */
  "three-up": "tablet:grid tablet:grid-cols-2 tablet:items-end tablet:gap-x-gutter tablet:gap-y-rowgutter desktop:grid-cols-3",
} as const;

/**
 * Vertical or two-up stack of CTA links.
 */
export function LinkStack({
  links,
  twoUp,
  textStyle = "h5",
}: {
  links: Array<Link | ResolvedLink>;
  twoUp?: keyof typeof TWO_UP;
  /** The rows' type style; `h6` for the sibling band (STAGE-0-NOTES §205). */
  textStyle?: "h5" | "h6";
}) {
  return (
    <ul className={clsx("flex flex-col gap-6", twoUp && TWO_UP[twoUp])}>
      {links.map((link, i) => {
        // A resolved href may be another site's (Young Designers in the Study
        // rail and band, §192): it opens in a new tab, as an external Link does.
        const cta = "href" in link ? { ...link, external: isOffSite(link.href) } : ctaProps(link);
        return (
          cta && (
            // By position, not href: two resolved links can share a
            // destination, and the list is never reordered on the client.
            <li key={i}>
              {!("external" in cta && cta.external) && cta.href.startsWith("/") && !builtHref(cta.href) ? (
                // A record whose page is designed but not built — reachable
                // only through the gate's keepUnbuilt exemption. Plain text in
                // the linked row's exact box (the transparent rule holds its
                // 2px), so the list's pitch does not move; no anchor, arrow,
                // rule or hover, so it does not read as a dead control.
                <p
                  className={clsx(
                    "border-b-2 border-transparent pt-2 pb-under-rule font-primary text-text-primary",
                    textStyle === "h6" ? "text-h6" : "text-h5",
                  )}
                >
                  {cta.label}
                </p>
              ) : (
                <Cta variant="primary" textStyle={textStyle} {...cta} />
              )}
            </li>
          )
        );
      })}
    </ul>
  );
}

/**
 * Contact or key-value rail list. A value that resolves to a link renders as a
 * CTA row; anything else renders as the label over plain text. `labelled`
 * puts the label over a link row as well — off everywhere the label is only a
 * kind ("Email", "Contact"), on where it says whose address it is (KMC's
 * campuses, §125).
 */
export function ContactList({
  contacts,
  labelled = false,
  staticMark,
  staticSlots,
}: {
  contacts: LabelValue[];
  labelled?: boolean;
  staticMark?: StaticMark;
  staticSlots?: StaticSlots;
}) {
  return (
    <ul className="flex flex-col gap-6" {...staticMark}>
      {contacts.map((contact, i) => {
        const cta = contactCta(contact);
        return (
          // By position, not label: the CMS repeats labels (and whole pairs —
          // Ahmedabad sends "Campus Office" twice), and the list is never
          // reordered on the client after gatePage.
          <li key={i} {...staticMarkOf(staticSlots?.[`keyInfo:${contact.label}`])}>
            {cta && labelled ? (
              <>
                <Overline withRule={false} wrap>
                  {contact.label}
                </Overline>
                <Cta variant="primary" {...cta} />
              </>
            ) : cta ? (
              <Cta variant="primary" {...cta} />
            ) : (
              // NOT a fallback to tidy away: a contact that is not a link at all
              // — a postal address, an office name — belongs here, and rendering
              // it as an anchor would ship a dead one.
              <>
                {/* Wrapping: a label like "Departmental Appellate Authority"
                    outgrows its column at the panel's 150% text and pushed the
                    page into a sideways scroll (STAGE-0-NOTES §107). */}
                <Overline withRule={false} wrap>
                  {contact.label}
                </Overline>
                {/* The library's Information row (Important · Vertical,
                    NID-CONTEXT §7.7): the value is Heading/5, as the campus
                    boards' key info draws it (4119:224223). */}
                <p className="mt-2 font-primary text-h5 text-text-primary wrap-break-word">{contact.value}</p>
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** A section body behind "See more": the two labels, and how it clamps — a
 *  ClampedProse preset or a line count; nine lines at every width if omitted. */
export interface BodyClamp {
  seeMore: string;
  seeLess: string;
  clamp?: Clamp;
}

/** A section's body in columns 2–3, clamped when the page asks for it. Shared
 *  by `text` and `rail` sections. */
export function SectionBody({ body, clamp, staticMark }: { body: string; clamp?: BodyClamp; staticMark?: StaticMark }) {
  // Section bodies are Body/Large/Regular (20/30), not Body/Base: both Charter
  // bodies say so on the board (4118:205433, 4118:205439) and it is the first
  // page to render a text section, so nothing was relying on the old 16/28. The
  // COLOUR stays text/primary — the board sets the visible body text/secondary
  // and the hidden full text text/primary, so it contradicts itself, and body
  // copy takes the legible one.
  return clamp ? (
    <GridItem span={2} start={2} className="font-body text-body-lg text-text-primary" {...staticMark}>
      <ClampedProse
        text={body}
        clamp={clamp.clamp ?? "always-9"}
        seeMore={clamp.seeMore}
        seeLess={clamp.seeLess}
      />
    </GridItem>
  ) : (
    <GridItem span={2} start={2} className="flex flex-col gap-4" {...staticMark}>
      <Prose text={body} blockClassName="font-body text-body-lg text-text-primary" spacing="gap" />
    </GridItem>
  );
}
