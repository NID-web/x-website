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
import { ThemeCard } from "@/components/themes/ThemeCard";
import { getPage } from "@/lib/content/getPage";
import { themeName, themeNames } from "@/lib/theme-names";
import { HINDI } from "@/i18n/routing";
import { FACULTY_BY_THEME, VISIBLE_THEMES } from "@/lib/theme-constants";
import { backNavMarkProp, staticMark } from "@/lib/static-markers";
import { localeAlternates } from "@/i18n/alternates";

const PATH = "/about/our-themes";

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
 * Our Themes: the themes a visitor can choose, one per faculty stream, each
 * card scoped to its own palette with the stream's icon. The hidden themes are
 * not listed (STAGE-0-NOTES §110).
 *
 * Each card names the theme (Kiln) and, under it, its faculty stream (Industrial
 * Design). The old palette stories were about craft names, three of them
 * national symbols, which the site does not use (§110). TODO(review): content —
 * a line per theme, if the page wants one.
 */
export default async function OurThemesPage() {
  const response = await getPage(PATH);
  if (!response) notFound();
  const { page, staticSlots: slots } = response;
  const nameOf = HINDI ? await themeNames() : themeName;

  return (
    <div className="min-h-screen bg-surface-page pb-12 text-text-primary">
      <BrandStrip />
      <PageGrid>
        <GridItem as={Main} span={4} subgrid>
          <Title variant="page" subtitle={page.intro} staticMark={staticMark(slots.title ?? slots.intro)}>
            {page.title}
          </Title>

          <BackNav {...(response.parent ? { parent: response.parent } : {})} {...backNavMarkProp()} />

          <Spacer />

          {/* The theme's name, and under it the faculty stream it belongs to,
              so the link is not lost (§118). */}
          {VISIBLE_THEMES.map((theme) => (
            <ThemeCard
              key={theme}
              theme={theme}
              label={nameOf(theme)}
              body={FACULTY_BY_THEME[theme]?.name}
            />
          ))}
        </GridItem>

        <Footer />
      </PageGrid>
      <BrandStrip closing />
    </div>
  );
}
