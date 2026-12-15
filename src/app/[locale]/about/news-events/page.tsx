import { Main } from "@/components/spine/Main";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageGrid } from "@/components/layout/PageGrid";
import { GridItem } from "@/components/layout/GridItem";
import { BackNav } from "@/components/spine/BackNav";
import { BrandStrip } from "@/components/spine/BrandStrip";
import { Footer } from "@/components/spine/Footer";
import { Title } from "@/components/spine/Title";
import { Spacer } from "@/components/spine/Spacer";
import { SectionRenderer } from "@/components/sections/SectionRenderer";
import { SiblingBand } from "@/components/sections/SiblingBand";
import { getPage } from "@/lib/content/getPage";
import { backNavMarkProp, staticMark } from "@/lib/static-markers";
import { localeAlternates } from "@/i18n/alternates";

const PATH = "/about/news-events";

/** The section whose lead card is drawn at feature size. */
const FEATURED_SECTION = "section-news-featured";

// TODO(review): designer — the rail field for the two sections the CMS appends
// (Events, Workshops), which no board draws. Seeds index PatternTile FIELDS and
// continue Charter's 1 / 3 / 2 order without repeating a neighbour: Latest News
// draws PatternField1 (seed 0), so Events takes PatternField3 and Workshops
// PatternField2. Featured and Latest News both keep seed 0 — changing it would
// change the page with no CMS — which is itself an adjacent repeat to settle.
const SECTION_PATTERN: Record<string, number> = {
  "section-news-events": 2,
  "section-news-workshops": 1,
};

export async function generateMetadata(): Promise<Metadata> {
  const response = await getPage(PATH);
  if (!response) return {};
  const { page } = response;
  return {
    title: page.seoTitle ?? page.title,
    description: page.seoDescription ?? page.intro?.slice(0, 160),
    ...localeAlternates(PATH),
  };
}

/**
 * News & Events secondary landing page.
 */
export default async function NewsEventsPage() {
  const response = await getPage(PATH);
  if (!response) notFound();
  const { page, derived, staticSlots: slots } = response;

  return (
    <div className="min-h-screen bg-surface-page pb-12 text-text-primary">
      <BrandStrip />
      <PageGrid>
        <GridItem as={Main} span={4} subgrid>
          <Title variant="page" staticMark={staticMark(slots.title)}>{page.title}</Title>

          <BackNav {...(response.parent ? { parent: response.parent } : {})} {...backNavMarkProp()} />

          <Spacer />

          {page.sections.map((section) => (
            <SectionRenderer
              key={section.id}
              section={section}
              staticSlots={slots}
              lead={section.id === FEATURED_SECTION ? "feature" : "wide"}
              patternSeed={SECTION_PATTERN[section.id]}
            />
          ))}

          <SiblingBand
            staticMark={staticMark(slots["derived.siblingBand"])}
            items={derived.siblingBand}
            parentTitle={response.bandParent ?? response.parent?.label ?? derived.backNav?.label ?? page.title}
          />
        </GridItem>
        <Footer />
      </PageGrid>
      <BrandStrip closing />
    </div>
  );
}
