import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { SecondaryTemplate } from "@/components/sections/SecondaryTemplate";
import { disciplineSlugs, getDiscipline, splitSections } from "@/lib/content/getDiscipline";
import { withCmsLang } from "@/lib/api/lang";
import { localeAlternates } from "@/i18n/alternates";

type Params = { params: Promise<{ discipline: string }> };

const LEVEL = "mdes";

// The disciplines getDiscipline lists — the same list the route gate links
// (STAGE-0-NOTES §72). One the CMS adds after the build renders on its first
// visit (§133); anything else is a 404 from the cached list, before any record
// is asked for.
export const dynamicParams = true;

// Outside a page render, so the list's language is given (lang.ts, §136).
export function generateStaticParams({ params }: { params: { locale: string } }) {
  return withCmsLang(params.locale, async () => (await disciplineSlugs(LEVEL)).map((discipline) => ({ discipline })));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { discipline } = await params;
  const response = await getDiscipline(LEVEL, discipline);
  if (!response) return {};
  const { page } = response;
  return {
    title: page.seoTitle ?? page.title,
    description: page.seoDescription ?? page.intro?.slice(0, 160),
    ...localeAlternates(`/programmes/${LEVEL}/${discipline}`),
  };
}

/** A discipline page on the secondary template (the Animation Film Design board). */
export default async function DisciplinePage({ params }: Params) {
  const { discipline } = await params;
  const response = await getDiscipline(LEVEL, discipline);
  if (!response) notFound();
  const t = await getTranslations("Discipline");
  return (
    <SecondaryTemplate
      path={`/programmes/${LEVEL}/${discipline}`}
      response={response}
      // The back link follows the visitor, else goes to the programme page.
      backFallback="/programmes/mdes"
      heroPlaceholder={false}
      introTitle={t("overview")}
      railThreeUp
      discipline={discipline}
      split={splitSections(response)}
    />
  );
}
