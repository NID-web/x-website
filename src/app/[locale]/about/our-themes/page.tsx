import { Main } from "@/components/spine/Main";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageGrid } from "@/components/layout/PageGrid";
import { GridItem } from "@/components/layout/GridItem";
import { BackNav } from "@/components/spine/BackNav";
import { BrandStrip } from "@/components/spine/BrandStrip";
import { Footer } from "@/components/spine/Footer";
import { Title } from "@/components/spine/Title";
import { ThemeCard } from "@/components/themes/ThemeCard";
import { getPage } from "@/lib/content/getPage";
import { THEME_LABELS } from "@/lib/nav-content";
import { VISIBLE_THEMES } from "@/lib/theme-constants";

const PATH = "/about/our-themes";

export async function generateMetadata(): Promise<Metadata> {
  const response = await getPage(PATH);
  if (!response) return {};
  const { page } = response;
  return {
    title: page.seoTitle ?? page.title,
    description: page.seoDescription ?? page.intro?.slice(0, 160),
  };
}

/**
 * Our Themes: the themes a visitor can choose, one per faculty stream, each
 * card scoped to its own palette with the stream's icon. The hidden themes are
 * not listed (STAGE-0-NOTES §110).
 *
 * No body copy. Each palette's story in messages/en.json (OurThemes) is about
 * its craft name, and three of those are national symbols, which the site does
 * not use. TODO(review): content — a line per stream, if the page wants one.
 */
export default async function OurThemesPage() {
  const response = await getPage(PATH);
  if (!response) notFound();
  const { page } = response;

  return (
    <div className="min-h-screen bg-surface-page pb-12 text-text-primary">
      <BrandStrip />
      <PageGrid>
        <GridItem as={Main} span={4} subgrid>
          <Title variant="page" subtitle={page.intro}>
            {page.title}
          </Title>

          <BackNav />

          {VISIBLE_THEMES.map((theme) => (
            <ThemeCard key={theme} theme={theme} label={THEME_LABELS[theme]} />
          ))}
        </GridItem>

        <Footer />
      </PageGrid>
      <BrandStrip logo />
    </div>
  );
}
