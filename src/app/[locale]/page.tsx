import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { HomeGrid } from "@/components/home/HomeGrid";
import { getHome } from "@/lib/content/getHome";
import { localeAlternates } from "@/i18n/alternates";

export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getHome(await getLocale());
  return { ...seo, ...localeAlternates("/") };
}

export default function HomePage() {
  return <HomeGrid />;
}
