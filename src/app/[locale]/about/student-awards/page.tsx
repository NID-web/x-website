import { Main } from "@/components/spine/Main";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AwardRow } from "@/components/cards/AwardRow";
import { RowGroup } from "@/components/cards/RowGroup";
import { GridItem } from "@/components/layout/GridItem";
import { PageGrid } from "@/components/layout/PageGrid";
import { BrandStrip } from "@/components/spine/BrandStrip";
import { Cta } from "@/components/spine/Cta";
import { Footer } from "@/components/spine/Footer";
import { Separator } from "@/components/spine/Separator";
import { Title } from "@/components/spine/Title";
import { SiblingBand } from "@/components/sections/SiblingBand";
import { AWARDS_SECTION, getAwards } from "@/lib/content/getAwards";
import { staticMark } from "@/lib/static-markers";
import { localeAlternates } from "@/i18n/alternates";
import { STUDENT_AWARDS_PATH } from "@/lib/content/published";

export async function generateMetadata(): Promise<Metadata> {
  const awards = await getAwards();
  if (!awards) return {};
  const { page } = awards;
  return {
    title: page.seoTitle ?? page.title,
    description: page.seoDescription,
    ...localeAlternates(STUDENT_AWARDS_PATH),
  };
}

/**
 * Student Awards Gallery — the archive's template with award rows, from the
 * four gallery boards (NID-CONTEXT §5.5). The records arrive grouped
 * (getAwards.ts); nothing here sorts or buckets.
 */
export default async function StudentAwardsPage() {
  // Not published in the CMS: no page (STAGE-0-NOTES §127).
  const awards = await getAwards();
  if (!awards) notFound();
  const { page, derived, groupedItems, siblingBandParent, staticSlots: slots } = awards;
  const groups = groupedItems[AWARDS_SECTION] ?? [];

  return (
    <div className="min-h-screen bg-surface-page pb-12 text-text-primary">
      <BrandStrip />
      <PageGrid>
        <GridItem as={Main} span={4} subgrid>
          {/* Before the title in the DOM, as on the archive (STAGE-0-NOTES §66). */}
          {derived.backNav && (
            <GridItem span="full-then-1" place="page-utility" {...staticMark(slots.backNav)}>
              <Cta variant="primary" icon="arrow-left" label={derived.backNav.label} href={derived.backNav.href} />
            </GridItem>
          )}

          <Title variant="page" staticMark={staticMark(slots.title)}>{page.title}</Title>

          {groups.map((group, i) => (
            <RowGroup key={group.label} title={group.label} id={`awards-${i + 1}`} staticMark={staticMark(i === 0 ? slots[`section:${AWARDS_SECTION}`] : undefined)}>
              {group.items.map((item) => (
                <AwardRow key={item.id} item={item} staticMark={staticMark(slots[`item:${AWARDS_SECTION}:${item.id}`])} />
              ))}
            </RowGroup>
          ))}

          {derived.siblingBand.length > 0 && (
            <>
              <Separator />
              {/* TODO(review): SiblingBand is two-up from 2 columns; the 1024
                  board stacks these one per row. Shared component, left alone. */}
              <SiblingBand items={derived.siblingBand} parentTitle={siblingBandParent} pattern={false} staticMark={staticMark(slots["derived.siblingBand"])} />
            </>
          )}

          <Separator />
        </GridItem>
        <Footer />
      </PageGrid>
      <BrandStrip closing />
    </div>
  );
}
