import { getTranslations } from "next-intl/server";
import { GridItem } from "@/components/layout/GridItem";
import { PatternTile } from "@/components/home/tiles/PatternTile";
import { Spacer } from "@/components/spine/Spacer";
import { Title } from "@/components/spine/Title";
import { LinkStack } from "@/components/sections/parts";
import type { DerivedPageContext } from "@/lib/content-model";
import type { StaticMark } from "@/lib/static-markers";

/**
 * Sibling page navigation band placed before the footer on secondary pages.
 */
export async function SiblingBand({
  items,
  parentTitle,
  title,
  pattern = true,
  staticMark,
}: {
  items: DerivedPageContext["siblingBand"];
  parentTitle: string;
  /** Replaces "More in {parent}" where a board names the band itself —
   *  "Other campuses" on the three campus pages (4315:276798). */
  title?: string;
  /** The craft tile after the links. On by default; see TextSection's
   *  `pattern`. */
  pattern?: boolean;
  staticMark?: StaticMark;
}) {
  if (items.length === 0) return null;
  const t = await getTranslations("Page");
  const headingId = "sibling-band-heading";

  // After a spacer and on rows of its own, as every section (SectionRenderer,
  // §163, §167): otherwise its title flows into a free cell of the section above.
  // Its spacer is three row gaps taller than a section's, so the band stands apart
  // from the page's content (§205).
  return (
    <>
      <Spacer size="band" />
      <GridItem span={4} subgrid>
        <Title variant="section" id={headingId} textStyle="h4">
          {title ?? t("moreIn", { section: parentTitle })}
        </Title>
        <GridItem span={2} start={2} as="nav" aria-labelledby={headingId} {...staticMark}>
          <LinkStack
            links={items.map((sibling) => ({ label: sibling.title, href: sibling.href }))}
            twoUp="tablet-up"
            textStyle="h6"
          />
        </GridItem>
        {pattern && (
          <GridItem span="full-then-1">
            <PatternTile seed={1} band />
          </GridItem>
        )}
      </GridItem>
    </>
  );
}
