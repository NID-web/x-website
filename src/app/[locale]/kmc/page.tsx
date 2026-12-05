import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PrimaryTemplate } from "@/components/sections/PrimaryTemplate";
import { getPage } from "@/lib/content/getPage";

const PATH = "/kmc";

export async function generateMetadata(): Promise<Metadata> {
  const response = await getPage(PATH);
  if (!response) return {};
  const { page } = response;
  return {
    title: page.seoTitle ?? page.title,
    description: page.seoDescription ?? page.intro?.slice(0, 160),
  };
}

const CONTACT = "section-kmc-contact";
const GUIDELINES = "section-kmc-guidelines";

/**
 * Knowledge Management Centre — sitemap.json §07's primary landing, nid.edu's
 * page as it reads (STAGE-0-NOTES §125). The anchors are what the menu rows,
 * the Home tile and nid.edu's own fragments land on (src/lib/kmc.ts). The
 * page's contacts sit in Contact us, each under its label: three of them are
 * campus addresses the link alone would not name.
 */
export default async function KmcPage() {
  const response = await getPage(PATH);
  if (!response) notFound();
  return (
    <PrimaryTemplate
      response={response}
      contactsIn={CONTACT}
      labelledContacts={new Set([CONTACT, GUIDELINES])}
      anchors={{
        "section-kmc-design-classics": "design-classics",
        "section-kmc-services": "services",
        [CONTACT]: "contact",
        "section-kmc-database": "kmc-database",
        "section-kmc-e-resources": "e-resources",
        [GUIDELINES]: "guidelines",
      }}
    />
  );
}
