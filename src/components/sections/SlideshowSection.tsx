import { GridItem } from "@/components/layout/GridItem";
import { Title } from "@/components/spine/Title";
import { SectionBody } from "@/components/sections/parts";
import { YearSlideshow, type Slide } from "@/components/sections/YearSlideshow";
import type { Page, Section } from "@/lib/content-model";
import { staticMark, type StaticSlots } from "@/lib/static-markers";

// A record's year is in its title ("Convocation 1978"): the record has no year
// field of its own.
const YEAR = /\b(1[89]\d{2}|20\d{2})\b/;

export type SlideshowOptions = {
  /** Each record's batch number, by its slug (getConvocationNumbers). */
  batches?: Readonly<Record<string, number>>;
};

/**
 * A cards section as a year slideshow (STAGE-0-NOTES §175): the title in
 * column 1, the slideshow in the hero's columns — 2–4 at 4 columns, 2–3 at 3,
 * both at 2, the one at 1.
 *
 * Oldest first, which is the slideshow's own order, not an editor's: when every
 * record has a year of its own the records are put in year order, whatever
 * order the CMS sends them in. Without that, they keep the CMS's order and the
 * picker lists their titles.
 */
export function SlideshowSection({
  section,
  batches,
  staticSlots,
}: {
  section: Extract<Section, { type: "cards" }>;
  batches?: SlideshowOptions["batches"];
  staticSlots?: StaticSlots;
}) {
  const items = section.items.filter((item): item is Page => "parent" in item);
  const years = items.map((item) => Number(item.title.match(YEAR)?.[1]) || undefined);
  const dated = years.every(Boolean) && new Set(years).size === years.length;
  const slides: Slide[] = items.map((item, i) => ({
    id: item.id,
    title: item.title,
    image: item.hero[0],
    batch: batches?.[item.slug],
    ...(dated ? { label: String(years[i]), year: years[i] } : { label: item.title }),
  }));
  if (dated) slides.sort((a, b) => (a.year ?? 0) - (b.year ?? 0));

  return (
    <GridItem as="section" span={4} subgrid {...staticMark(staticSlots?.[`section:${section.id}`])}>
      <Title variant="section" staticMark={staticMark(staticSlots?.[`title:${section.id}`])}>
        {section.title}
      </Title>
      {section.body && <SectionBody body={section.body} />}
      <GridItem span="hero" start="2-hero">
        <YearSlideshow slides={slides} name={section.title} />
      </GridItem>
    </GridItem>
  );
}
