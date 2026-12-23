import { Main } from "@/components/spine/Main";
import { Fragment } from "react";
import { getTranslations } from "next-intl/server";
import { PageGrid } from "@/components/layout/PageGrid";
import { GridItem } from "@/components/layout/GridItem";
import { TileImage } from "@/components/home/TileImage";
import { BackNav } from "@/components/spine/BackNav";
import { BrandStrip } from "@/components/spine/BrandStrip";
import type { Clamp } from "@/components/spine/ClampedProse";
import { Footer } from "@/components/spine/Footer";
import { Standfirst } from "@/components/spine/Standfirst";
import { Title } from "@/components/spine/Title";
import { Spacer } from "@/components/spine/Spacer";
import { ContactList, LinkStack } from "@/components/sections/parts";
import { SectionRenderer, hasContent } from "@/components/sections/SectionRenderer";
import type { PageResponse } from "@/lib/content-model";
import { staticMark, type StaticSlots } from "@/lib/static-markers";

/**
 * The primary template (sitemap.json's `"template": "primary"`): a section
 * landing — title, the sub-page rail in column 1 beside the hero, the
 * standfirst, then separated sections. /about, /programmes, /study and
 * /research render it; every difference is data or a prop (STAGE-0-NOTES §69,
 * §73, §78).
 */
export async function PrimaryTemplate({
  response,
  thumbs,
  thumbMeta,
  clamp = {},
  contactsIn,
  subPages = "beside-hero",
  anchors = {},
  labelledContacts,
}: {
  response: PageResponse & { staticSlots: StaticSlots };
  /** How a cards section lays out Thumb cards; see CardsSection. */
  thumbs?: "two-up" | "three-up";
  /** False: Thumb cards without the meta line; see CardsSection. */
  thumbMeta?: boolean;
  /** Which section bodies clamp behind "See more", and at how many lines —
   *  SecondaryTemplate's prop. */
  clamp?: Record<string, Clamp>;
  /** The section whose column 4 holds the page's contacts, instead of the slot
   *  under the standfirst — the board's place for them on Research (§78), the
   *  model's on every secondary page. */
  contactsIn?: string;
  /** Where the sub-page links go: the rail in column 1 beside the hero (every
   *  primary board but one), or three across in columns 2–4 under the
   *  standfirst with column 1 left empty beside the hero (People, §81). */
  subPages?: "beside-hero" | "below-intro";
  /** Section id → its heading's DOM id, for the sections the menu and other
   *  pages link into by fragment (KMC, §125). */
  anchors?: Record<string, string>;
  /** Sections whose contacts show their label over a link too (§125). */
  labelledContacts?: ReadonlySet<string>;
}) {
  const { page, derived, staticSlots: slots } = response;
  const t = await getTranslations("Page");
  const hero = page.hero[0];
  const moved = contactsIn !== undefined && page.sections.some((s) => s.id === contactsIn);
  // Empty sections are dropped here as well as in SectionRenderer (NID-CONTEXT §8.3).
  const sections = page.sections
    .map((s) => (moved && s.id === contactsIn ? { ...s, contacts: [...s.contacts, ...page.contacts] } : s))
    .filter(hasContent);
  // With no hero, "beside-hero" has nothing to sit beside: the rail stood alone
  // in column 1 with columns 2–4 empty for its whole height (/research in LIVE,
  // where the CMS's heroes are refused, §127). The page then takes People's
  // layout, links three-up in columns 2–4 below the standfirst (§81). A page
  // with a hero, every fixture among them, is unchanged.
  const below = subPages === "below-intro" || (!hero && derived.subPageLinks.length > 0);
  const contactSlot = !moved && page.contacts.length > 0 && (
    <GridItem span={1} start="2-laptop" {...staticMark(slots.contacts)}>
      <ContactList contacts={page.contacts} />
    </GridItem>
  );

  return (
    <div className="min-h-screen bg-surface-page text-text-primary">
      <BrandStrip />
      <PageGrid>
        <GridItem as={Main} span={4} subgrid>
          <Title variant="page" staticMark={staticMark(slots.title)}>{page.title}</Title>

          {/* A main landing's page above is Home, under the interface's own
              label, as a document whose parent is `home` (§186, §209). */}
          <BackNav parent={{ href: "/", label: t("home") }} />

          <Spacer />

          {derived.subPageLinks.length > 0 && !below && (
            <GridItem span="full-then-1" start={1} as="nav" aria-label={t("subPages")} {...staticMark(slots["derived.subPageLinks"])}>
              <LinkStack links={derived.subPageLinks} twoUp="tablet-only" />
            </GridItem>
          )}

          {/* Not PageHero: a primary page draws nothing without an asset (no
              placeholder box), and the rail and standfirst close up. */}
          {hero && (
            // Column 2 named, as PageHero does: with no rail to hold column 1
            // (below-intro, or a page with no sub-pages) the hero would otherwise
            // flow into it (STAGE-0-NOTES §175).
            <GridItem span="hero" start="2-hero" {...staticMark(slots.hero)}>
              <TileImage
                media={hero}
                priority
                className="relative aspect-photo w-full rounded-tl-hero tablet:aspect-video laptop:aspect-wide desktop:aspect-panorama"
                sizes="(min-width: 1280px) 1038px, (min-width: 1024px) 64vw, 96vw"
              />
            </GridItem>
          )}

          {/* TODO(review): designer — the Programmes board sets the standfirst in
              Body/Large/Bold; Standfirst is Body/Lead Regular from 768 up (Bold on
              phones only, §162), as About has always shipped. The template wins. */}
          {page.intro && (
            <GridItem span={2} start={2} {...staticMark(slots.intro)}>
              <Standfirst text={page.intro} seeMore={t("seeMore")} />
            </GridItem>
          )}
          {/* Beside-hero, the slot holds exactly the element it always did: an
              extra child, even an empty one, reaches the RSC payload of every
              primary page (§76). */}
          {below && derived.subPageLinks.length > 0
            ? [
                <Fragment key="contacts">{contactSlot}</Fragment>,
                <GridItem key="sub-pages" span="hero" start="2-hero" as="nav" aria-label={t("subPages")} {...staticMark(slots["derived.subPageLinks"])}>
                  <LinkStack links={derived.subPageLinks} twoUp="three-up" />
                </GridItem>,
              ]
            : contactSlot}

          {/* TODO(review): designer — the Programmes board sets the Curriculum
              Objectives body in text/secondary; SectionBody uses text/primary
              for every section body (see its note). The template wins.
              No craft tile beside a section photo: /study's Life at NID, the
              first primary page with one, draws none. A text section's links
              go by the utility rule, not into a free cell beside it (§73). */}
          {sections.map((section) => (
            <SectionRenderer
              key={section.id}
              section={section}
              thumbs={thumbs}
              thumbMeta={thumbMeta}
              clamp={clamp[section.id] && { seeMore: t("seeMore"), seeLess: t("seeLess"), clamp: clamp[section.id] }}
              pattern={false}
              utilityLinks
              anchor={anchors[section.id]}
              labelledContacts={labelledContacts?.has(section.id)}
              staticSlots={slots}
            />
          ))}
        </GridItem>
        <Footer />
      </PageGrid>
      <BrandStrip closing />
    </div>
  );
}
