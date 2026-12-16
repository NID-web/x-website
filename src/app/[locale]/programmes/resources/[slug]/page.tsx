import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SecondaryTemplate, secondaryMetadata } from "@/components/sections/SecondaryTemplate";
import { getPage } from "@/lib/content/getPage";
import { labIndex } from "@/lib/content/getResources";
import { RESOURCES_PATH, labPath } from "@/lib/content/resources";
import { withCmsLang } from "@/lib/api/lang";

type Params = { params: Promise<{ slug: string }> };

// The labs the CMS list holds, less the withheld seeds — the slugs labIndex
// registers with the route gate (STAGE-0-NOTES §104). A lab the CMS adds after
// the build renders on its first visit (§133); anything else is a 404 from the
// cached list, before any document is asked for.
export const dynamicParams = true;

// Outside a page render, so the list's language is given (lang.ts, §136).
export function generateStaticParams({ params }: { params: { locale: string } }) {
  return withCmsLang(params.locale, async () => (await labIndex()).map(({ slug }) => ({ slug })));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  return secondaryMetadata(labPath((await params).slug));
}

/** A lab on the secondary template: one route for all of them, one layout rule
 *  from the data, never a branch on which lab this is (§79's pattern). About
 *  clamps at eight lines; the band is the other labs of its list in the
 *  `resources` document, under that list's title (getPage's `bandParent`, §193). */
export default async function LabPage({ params }: Params) {
  const { slug } = await params;
  const path = labPath(slug);
  const response = await getPage(path);
  if (!response) notFound();
  return (
    <SecondaryTemplate
      path={path}
      response={response}
      backFallback={RESOURCES_PATH}
      heroPlaceholder={false}
      clamp={{ "section-lab-about": 8 }}
      backTitles
    />
  );
}
