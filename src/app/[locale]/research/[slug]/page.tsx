import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SecondaryTemplate, secondaryMetadata } from "@/components/sections/SecondaryTemplate";
import { getPage } from "@/lib/content/getPage";
import { HERO_STAND_IN, imagedSections } from "@/lib/content/placeholders";
import { BUILT_RESEARCH_CENTRES, researchPath } from "@/lib/content/research-centres";

type Params = { params: Promise<{ slug: string }> };

// Exactly the centres research-centres.ts builds — the list links.ts registers
// with the route gate (STAGE-0-NOTES §79). Any other slug is a 404 (isBuilt), as
// is a centre with placeholder copy only (Nation Building, §219).
//
// true, never false: with false, a page the webhook expires (its own document
// was edited, STAGE-0-NOTES §210) answers 404 on its next visit instead of
// rendering again (measured, §191).
export const dynamicParams = true;

const isBuilt = (slug: string) => (BUILT_RESEARCH_CENTRES as readonly string[]).includes(slug);

// Every centre, published or not. One whose CMS document is not published is
// a 404 (getPage returns null, §127) — prerendered as a 404 page that the
// server refreshes like any other, so publishing it later brings the page back
// without a build (§133). Filtering it out here, as before, made it a 404
// until the next build.
export function generateStaticParams() {
  return BUILT_RESEARCH_CENTRES.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  return isBuilt(slug) ? secondaryMetadata(researchPath(slug)) : {};
}

/**
 * A research centre on the secondary template: one route for all of them, one
 * layout rule from the data, never a branch on which centre this is. Every
 * board draws a photo box under every section, and clamps its long bodies:
 * every text section is imaged (§77's placeholder until a CMS image lands) and
 * clamps at eight lines, the /research landing's count, so "See more" shows
 * only where a body overflows them (§79).
 */
export default async function ResearchCentrePage({ params }: Params) {
  const { slug } = await params;
  if (!isBuilt(slug)) notFound();
  const path = researchPath(slug);
  const response = await getPage(path);
  if (!response) notFound();
  const text = response.page.sections.filter((s) => s.type === "text").map((s) => s.id);
  return (
    <SecondaryTemplate
      path={path}
      response={response}
      backFallback="/research"
      heroPlaceholder={HERO_STAND_IN}
      imaged={imagedSections(...text)}
      clamp={Object.fromEntries(text.map((id) => [id, 8]))}
    />
  );
}
