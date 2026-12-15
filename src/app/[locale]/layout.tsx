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
import { getSiteChrome, routeTitlesOf } from "@/lib/content/getSiteChrome";
import { HeadShell } from "../head-shell";
import "../globals.css";
import { STATIC_MARKERS, staticMarkProp } from "@/lib/static-markers";

const HINDI_ONLY = new Set(["LanguageSwitch", "MainMenu", "Header", "ThemeName"]);
const SERVER_ONLY = new Set(["Campus"]);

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

  // The messages are serialized into every page, so a namespace a client
  // component does not read must not reach the client (STAGE-0-NOTES §136).
  // HINDI_ONLY: the switch, the drawer's Apply, the header's labels and the
  // theme picker's names, read only when the build has Hindi (with the flag
  // off the header renders its English literals, src/components/header/
  // labels.ts). SERVER_ONLY: read by server code alone. Filtered, not
  // respread, so every other namespace keeps its order and the English-only
  // payload its bytes.
  const messages = Object.fromEntries(
    Object.entries(await getMessages()).filter(
      ([ns]) => !SERVER_ONLY.has(ns) && (HINDI || !HINDI_ONLY.has(ns)),
    ),
  );
  const t = await getTranslations("Accessibility");
  const tPage = await getTranslations("Page");
  // A fetch in a layout is fine — every route stays static. cookies()/headers()
  // would not be (CLAUDE.md, Rendering).
  const chrome = await getSiteChrome(locale);
  const { menu, staticSlots } = chrome;
  // The back link's names for the routes the visitor came from: the CMS menus',
  // and Home's interface label. Once, here, rather than on every page (§186).
  const routeTitles = { "/": tPage("home"), ...routeTitlesOf(chrome) };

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
        <NextIntlClientProvider messages={messages}>
          <ThemeProvider>
            {/* Records the route on EVERY page so the next page's BackNav can
                name this one — including pages that show no back link
                themselves (src/lib/nav-trail.ts) — and gives BackNav the
                CMS's names for those routes. */}
            <NavTrail titles={routeTitles}>
              {/* Lets a hovered craft sub-pattern finish its shimmer after the
                  pointer leaves. One delegated listener for every pattern tile
                  on the site (src/components/home/PatternShimmer.tsx). */}
              <PatternShimmer />
              {/* The streams' motifs as <symbol>s, which every pattern field tiles
                  (src/styles/faculty-fields.css). */}
              <FacultyMotifDefs />
              <Header menu={menu} {...staticMarkProp(staticSlots.menu)} />
              {children}
            </NavTrail>
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
