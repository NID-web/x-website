import { Main } from "@/components/spine/Main";
import type { Metadata } from "next";
import { Fragment } from "react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { PersonCard } from "@/components/cards/PersonCard";
import { GridItem } from "@/components/layout/GridItem";
import { PageGrid } from "@/components/layout/PageGrid";
import { BackNav } from "@/components/spine/BackNav";
import { Blockquote } from "@/components/spine/Blockquote";
import { BrandStrip } from "@/components/spine/BrandStrip";
import { Footer } from "@/components/spine/Footer";
import { Title } from "@/components/spine/Title";
import { Spacer } from "@/components/spine/Spacer";
import { SectionBody } from "@/components/sections/parts";
import { SectionRenderer } from "@/components/sections/SectionRenderer";
import { SiblingBand } from "@/components/sections/SiblingBand";
import { pullQuoteOf } from "@/lib/content/editorial";
import { getPage } from "@/lib/content/getPage";
import { backNavMarkProp, staticMark } from "@/lib/static-markers";
import { localeAlternates } from "@/i18n/alternates";

const PATH = "/about/directors-message";

// TODO(review): which bodies clamp is named here, as on Charter and History
// (STAGE-0-NOTES §52) — the model has no field for it. Both use ClampedProse's
// existing nine lines; the board draws 270px over full texts of 990 and 1590,
// which is the same nine lines and not taken as a separate spec. The opening
// paragraph never clamps.
const CLAMPED = new Set(["section-dm-body-1", "section-dm-body-2"]);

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
 * Director's Message — a long-read essay in columns 2–3 (STAGE-0-NOTES §60).
 * Column 1 below the title and column 4 throughout are empty by design: no
 * hero, no key-info rail, no pattern tiles.
 */
export default async function DirectorsMessagePage() {
  const response = await getPage(PATH);
  if (!response) notFound();
  const { page, derived, staticSlots: slots } = response;
  const t = await getTranslations("Page");

  // The Person card: the rail section's one person, from the CMS's person
  // record when it arrives (getPage.ts), the fixture's otherwise.
  const director = page.sections.find((s) => s.type === "rail")?.items[0];
  // The essay's slices, and any photo the CMS sends with them (§201).
  const sections = page.sections.filter((s) => s.body?.trim() || (s.type === "text" && s.image));

  return (
    <div className="min-h-screen bg-surface-page pb-12 text-text-primary">
      <BrandStrip />
      <PageGrid>
        <GridItem as={Main} span={4} subgrid>
          <Title variant="page" staticMark={staticMark(slots.title)}>{page.title}</Title>

          {/* TODO(review): designer — every other About NID child has "About NID"
              in column 4 of row 1; this board draws nothing there. Rendered as on
              the siblings (the session back link, which only appears when the
              visitor arrived from another page) until the board says otherwise. */}
          <BackNav {...(response.parent ? { parent: response.parent } : {})} {...backNavMarkProp()} />

          <Spacer />

          {/* One subgrid on the page's own tracks, so the essay is a single
              <article> without a second grid or a second margin (§33, §40). */}
          <GridItem subgrid span={4} as="article">
            {director && (
              <GridItem span={1} start={2} {...staticMark(slots[`section:${page.sections.find((s) => s.type === "rail")?.id}`])}>
                {/* An <h2>: the name sits directly under the page's <h1>, and an
                    <h3> there skipped a level (STAGE-0-NOTES §107). */}
                <PersonCard
                  person={director}
                  priority
                  overline
                  placeholder={false}
                  headingLevel={2}
                />
              </GridItem>
            )}

            {sections.map((section) => {
              if (!section.body?.trim()) return <SectionRenderer key={section.id} section={section} pattern={false} />;
              const quote = pullQuoteOf(section);
              return (
                <Fragment key={section.id}>
                  {quote && <Blockquote quote={quote} staticMark={staticMark(slots[`quote:${section.id}`])} />}
                  <SectionBody
                    staticMark={staticMark(slots[`section:${section.id}`])}
                    body={section.body!}
                    clamp={
                      CLAMPED.has(section.id)
                        ? { seeMore: t("seeMore"), seeLess: t("seeLess") }
                        : undefined
                    }
                  />
                </Fragment>
              );
            })}
          </GridItem>

          <SiblingBand
            staticMark={staticMark(slots["derived.siblingBand"])}
            items={derived.siblingBand}
            parentTitle={response.bandParent ?? response.parent?.label ?? derived.backNav?.label ?? page.title}
            pattern={false}
          />
        </GridItem>
        <Footer />
      </PageGrid>
      <BrandStrip closing />
    </div>
  );
}
