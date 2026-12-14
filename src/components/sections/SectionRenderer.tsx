import type { Section } from "@/lib/content-model";
import { isDisciplineCard, isNoticeEntry, isStudentWorkCard } from "@/lib/content/editorial";
import type { BodyClamp } from "@/components/sections/parts";
import { CardsSection } from "@/components/sections/CardsSection";
import { GroupedCards } from "@/components/sections/GroupedCards";
import { StudentWorkSection } from "@/components/sections/StudentWorkSection";
import { LinksSection } from "@/components/sections/LinksSection";
import { NoticesSection } from "@/components/sections/NoticesSection";
import { RailSection } from "@/components/sections/RailSection";
import { SlideshowSection, type SlideshowOptions } from "@/components/sections/SlideshowSection";
import { TextSection } from "@/components/sections/TextSection";
import { GridItem } from "@/components/layout/GridItem";
import { Spacer } from "@/components/spine/Spacer";
import { staticMark, type StaticSlots } from "@/lib/static-markers";

/** The model's rule: a section with no body, image, links or items renders
 *  nothing (NID-CONTEXT §8.3). Exported so a template can drop it from its own list. */
export function hasContent(s: Section) {
  return (
    Boolean(s.body?.trim()) || Boolean(s.image) || s.links.length > 0 || s.items.length > 0
  );
}

/**
 * Dispatches a content Section to its appropriate renderer, on rows of its own,
 * after a `Spacer` (STAGE-0-NOTES §167).
 *
 * The wrapper is a full-width subgrid: the page's columns, the section's own
 * rows. Without it a section's cells flow into free cells of the section above
 * (a title landing in column 4 beside the previous body, §163). The subgrid
 * restates the row gap, so nothing inside a section moves.
 */
export function SectionRenderer(props: Parameters<typeof SectionBlock>[0]) {
  // Checked here, not left to SectionBlock's null: an empty wrapper would still
  // take a row, and its row gap.
  const { section } = props;
  if (!hasContent(section) || section.type === "files" || section.type === "mosaic") return null;
  return (
    <>
      <Spacer />
      <GridItem span={4} subgrid>
        <SectionBlock {...props} />
      </GridItem>
    </>
  );
}

function SectionBlock({
  section,
  lead,
  clamp,
  imagePlaceholder,
  pattern,
  patternSeed,
  linksLayout,
  thumbs,
  thumbMeta,
  slideshow,
  groups,
  filledLinks,
  railThreeUp,
  railOverline,
  split,
  utilityLinks,
  anchor,
  labelledContacts,
  staticSlots,
}: {
  section: Section;
  lead?: "wide" | "feature";
  /** Passed straight to TextSection (and `clamp` to RailSection); see the notes
   *  on its props. */
  clamp?: BodyClamp;
  imagePlaceholder?: boolean;
  pattern?: boolean;
  patternSeed?: number;
  /** Passed to LinksSection. */
  linksLayout?: "flow" | "two-up" | "documents";
  /** Passed to CardsSection. */
  thumbs?: "two-up" | "three-up";
  thumbMeta?: boolean;
  /** A cards section's items as a year slideshow, not cards (History's
   *  convocation, STAGE-0-NOTES §176). The model has no field for it, so the
   *  page names it, as it does `thumbs`. */
  slideshow?: SlideshowOptions;
  /** This section's groups from `PageResponse.groupedItems`, already grouped:
   *  a cards section with groups renders as GroupedCards. */
  groups?: Array<{ label: string; sublabel?: string; items: unknown[] }>;
  /** Passed to TextSection. */
  filledLinks?: boolean;
  /** Passed to RailSection (the discipline pages' Faculty). */
  railThreeUp?: boolean;
  railOverline?: boolean;
  /** Passed to TextSection (the discipline pages' Resources). */
  split?: boolean;
  /** Passed to TextSection (the primary template's sections). */
  utilityLinks?: boolean;
  /** Passed to TextSection: the heading's id, and contact labels over links. */
  anchor?: string;
  labelledContacts?: boolean;
  /** The page's static slots (src/lib/static-markers.ts), passed through. */
  staticSlots?: StaticSlots;
}) {
  switch (section.type) {
    case "text":
      return (
        <TextSection
          section={section}
          clamp={clamp}
          imagePlaceholder={imagePlaceholder}
          pattern={pattern}
          patternSeed={patternSeed}
          filledLinks={filledLinks}
          split={split}
          utilityLinks={utilityLinks}
          anchor={anchor}
          labelledContacts={labelledContacts}
          staticSlots={staticSlots}
        />
      );
    case "links":
      return <LinksSection section={section} layout={linksLayout} staticSlots={staticSlots} />;
    case "cards":
      if (slideshow) return <SlideshowSection section={section} batches={slideshow.batches} staticSlots={staticSlots} />;
      // A discipline's student works (editorial.ts): the feature and thumbs.
      {
        const works = (section.items as unknown[]).filter(isStudentWorkCard);
        if (works.length && works.length === section.items.length) {
          return <StudentWorkSection title={section.title} body={section.body} works={works} staticMark={staticMark(staticSlots?.[`section:${section.id}`])} />;
        }
        // A list of notices (editorial.ts), /study's Academic Notifications.
        const notices = (section.items as unknown[]).filter(isNoticeEntry);
        if (notices.length && notices.length === section.items.length) {
          return <NoticesSection title={section.title} notices={notices} links={section.links} staticMark={staticMark(staticSlots?.[`section:${section.id}`])} />;
        }
      }
      if (groups?.length) {
        return (
          <GroupedCards
            title={section.title}
            groups={groups.map((g) => ({ label: g.label, items: g.items.filter(isDisciplineCard) }))}
          />
        );
      }
      return (
        <CardsSection
          section={section}
          lead={lead}
          patternSeed={patternSeed}
          clamp={clamp}
          thumbs={thumbs}
          thumbMeta={thumbMeta}
          staticSlots={staticSlots}
        />
      );
    case "rail":
      return (
        <RailSection section={section} clamp={clamp} threeUp={railThreeUp} overline={railOverline} groups={groups} staticSlots={staticSlots} />
      );
    case "files":
    case "mosaic":
      return null;
  }
}
