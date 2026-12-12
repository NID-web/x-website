import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PrimaryTemplate } from "@/components/sections/PrimaryTemplate";
import { getPage } from "@/lib/content/getPage";
import { localeAlternates } from "@/i18n/alternates";

const PATH = "/about";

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
 * About NID primary landing page.
 */
export default async function AboutPage() {
  const response = await getPage(PATH);
  if (!response) notFound();
  return <PrimaryTemplate response={response} />;
}
