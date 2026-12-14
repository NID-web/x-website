import { GridItem } from "@/components/layout/GridItem";

/**
 * An empty full-width row (STAGE-0-NOTES §163, §167). It stands between the
 * title row and the content, before every section and the sibling band
 * (`SectionRenderer` and `SiblingBand` draw their own), between the archive's
 * years and the faculty groups, and before the footer (`Footer` draws it).
 * Either side of it is a row gap, so blocks it parts stand two gaps apart
 * (48px on a desktop).
 *
 * A spacer that directly follows another is hidden (`display: none` takes it
 * out of the grid, gap and all), so two never stack: the title row's spacer
 * meets the first section's on any page with no intro between them (News &
 * Events, or a CMS page that sends no hero or standfirst).
 *
 * Under the title, place it after the title AND its utility slot in source
 * order. From 3 columns the back link is pinned into row 1 beside the title,
 * but at 2 and 1 it takes a row of its own, and a spacer placed between them
 * would push the back link away from its title.
 */
export function Spacer() {
  return <GridItem span={4} aria-hidden data-spacer="" className="[[data-spacer]+&]:hidden" />;
}
