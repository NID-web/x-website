import type { Metadata } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { HINDI, routing } from "@/i18n/routing";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { Header } from "@/components/header/Header";
import { PatternShimmer } from "@/components/home/PatternShimmer";
import { FacultyMotifDefs } from "@/components/faculty/icons";
import { NavTrail } from "@/components/spine/NavTrail";
import { SkipLink } from "@/components/spine/SkipLink";
import { getSiteChrome } from "@/lib/content/getSiteChrome";
import { HeadShell } from "../head-shell";
import "../globals.css";
import { STATIC_MARKERS, staticMarkProp } from "@/lib/static-markers";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export const metadata: Metadata = {
  title: "National Institute of Design",
};

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  // The switch's and the drawer's Apply namespaces reach the client only when
  // the build has Hindi: the messages are serialized into every page, so with
  // the flag off their strings would change all of them for controls that are
  // not there (STAGE-0-NOTES §136).
  const { LanguageSwitch, MainMenu, ...messages } = await getMessages();
  const t = await getTranslations("Accessibility");
  // A fetch in a layout is fine — every route stays static. cookies()/headers()
  // would not be (CLAUDE.md, Rendering).
  const { menu, staticSlots } = await getSiteChrome(locale);

  return (
    <html lang={locale} suppressHydrationWarning {...(STATIC_MARKERS ? { "data-static-markers": "" } : {})}>
      <head>
        <HeadShell />
      </head>
      {/* Browser extensions (Grammarly) add attributes to <body>; this covers only its own attributes, not its children. */}
      <body suppressHydrationWarning>
        {/* First in the document, so it is the first tab stop on every page.
            Its target is the page's <Main> (src/components/spine/Main.tsx). */}
        <SkipLink label={t("skip")} />
        <NextIntlClientProvider messages={HINDI ? { ...messages, LanguageSwitch, MainMenu } : messages}>
          <ThemeProvider>
            {/* Records the route on EVERY page so the next page's BackNav can
                name this one — including pages that show no back link
                themselves (src/lib/nav-trail.ts). */}
            <NavTrail />
            {/* Lets a hovered craft sub-pattern finish its shimmer after the
                pointer leaves. One delegated listener for every pattern tile
                on the site (src/components/home/PatternShimmer.tsx). */}
            <PatternShimmer />
            {/* The streams' motifs as <symbol>s, which every pattern field tiles
                (src/styles/faculty-fields.css). */}
            <FacultyMotifDefs />
            <Header menu={menu} {...staticMarkProp(staticSlots.menu)} />
            {children}
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
