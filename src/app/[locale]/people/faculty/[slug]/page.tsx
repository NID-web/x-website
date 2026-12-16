import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SecondaryTemplate } from "@/components/sections/SecondaryTemplate";
import { facultyMemberPath } from "@/lib/content/faculty-views";
import { facultyIndex, getFacultyMember } from "@/lib/content/getFaculty";
import { withCmsLang } from "@/lib/api/lang";
import { localeAlternates } from "@/i18n/alternates";

type Params = { params: Promise<{ slug: string }> };

// The faculty list's people — the slugs facultyIndex registers with the route
// gate (STAGE-0-NOTES §83). One the CMS adds after the build renders on its
// first visit (§133); anyone else is a 404 from the cached list, before any
// record is asked for. A static `by` segment beside this keeps the
// directory's views (§82).
export const dynamicParams = true;

// Outside a page render, so the list's language is given (lang.ts, §136).
export function generateStaticParams({ params }: { params: { locale: string } }) {
  return withCmsLang(params.locale, async () => (await facultyIndex()).map((slug) => ({ slug })));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const response = await getFacultyMember(slug);
  if (!response) return {};
  const { page } = response;
  return {
    title: page.seoTitle ?? page.title,
    ...(page.seoDescription ? { description: page.seoDescription } : {}),
    ...localeAlternates(facultyMemberPath(slug)),
  };
}

/** A faculty member on the secondary template: their portrait and key info in
 *  column 1, their own hero beside it when the CMS has one (§199), the CMS's
 *  bio clamped at eight lines, no band. */
export default async function FacultyMemberPage({ params }: Params) {
  const { slug } = await params;
  const response = await getFacultyMember(slug);
  if (!response) notFound();
  return (
    <SecondaryTemplate
      path={facultyMemberPath(slug)}
      response={response}
      backFallback="/people/faculty"
      heroPlaceholder={false}
      portrait={response.portrait}
      clamp={{ "section-member-bio": 8 }}
    />
  );
}
