import { Main } from "@/components/spine/Main";
import { getLocale, getTranslations } from "next-intl/server";
import { PageGrid } from "@/components/layout/PageGrid";
import { GridItem, type GridSpan } from "@/components/layout/GridItem";
import type { HomeTile, Translate } from "@/lib/home-content";
import { getHome } from "@/lib/content/getHome";
import { StatementTile } from "@/components/home/tiles/StatementTile";
import { HeroTile } from "@/components/home/tiles/HeroTile";
import { LinkListTile } from "@/components/home/tiles/LinkListTile";
import { ListTile } from "@/components/home/tiles/ListTile";
import { FeatureTile } from "@/components/home/tiles/FeatureTile";
import { PortraitTile } from "@/components/home/tiles/PortraitTile";
import { PatternTile } from "@/components/home/tiles/PatternTile";
import { MediaCardTile } from "@/components/home/tiles/MediaCardTile";
import { QuoteTile } from "@/components/home/tiles/QuoteTile";
import { RosterTile } from "@/components/home/tiles/RosterTile";
import { SpineTile } from "@/components/home/tiles/SpineTile";
import { Footer } from "@/components/spine/Footer";
import { BrandStrip } from "@/components/spine/BrandStrip";
import { FabricReveal } from "@/components/home/FabricReveal";
import { staticMark } from "@/lib/static-markers";

// The statement is Home's <h1> (StatementTile), so every tile heading sits one
// level higher than the tile's own default: a section-like tile's <h3> is an
// <h2>, a card's <h4> an <h3>, and the outline never skips a level (§107).
function renderTile(tile: HomeTile, t: Translate) {
  switch (tile.kind) {
    case "statement":
      return <StatementTile tile={tile} t={t} />;
    case "hero":
      return <HeroTile tile={tile} />;
    case "linkList":
      return <LinkListTile tile={tile} t={t} headingLevel={2} />;
    case "calendar":
    case "news":
      return <ListTile tile={tile} t={t} />;
    case "feature":
      return <FeatureTile tile={tile} t={t} headingLevel={2} />;
    case "portrait":
      return <PortraitTile tile={tile} t={t} headingLevel={3} />;
    case "pattern":
      return <PatternTile seed={tile.seed} />;
    case "mediaCard":
      return <MediaCardTile tile={tile} t={t} headingLevel={3} />;
    case "quote":
      return <QuoteTile tile={tile} t={t} />;
    case "roster":
      return <RosterTile tile={tile} t={t} headingLevel={3} />;
    case "spine":
      return <SpineTile tile={tile} t={t} headingLevel={2} />;
    default:
      return null;
  }
}

const SPAN_BY_KIND: Partial<Record<HomeTile["kind"], GridSpan>> = {
  statement: "full-then-1",
  hero: 2,
};

export async function HomeGrid() {
  const [raw, { tiles, copy, staticSlots }] = await Promise.all([
    getTranslations("Home"),
    getLocale().then(getHome),
  ]);
  // CMS strings arrive under synthetic `api.*` keys (src/lib/content/home-adapters.ts)
  // and must resolve here: next-intl logs a missing-message error for any key
  // it is handed that en.json does not have.
  const t: Translate = (key) => copy[key] ?? raw(key);

  return (
    <div className="min-h-screen bg-surface-page pb-12 text-text-primary">
      <FabricReveal />
      {/* Craft band, full-bleed directly under the header — outside the
          PageGrid shell on purpose: it runs edge to edge, so a GridItem would
          inset it by the shell margin. Its clearance is two grid row-gaps, not a
          flat 48px: those are the same number at 3 and 4 columns, but the row gap
          steps down to 20 and 16 below that while 48 did not, so a flat value
          grew to 2.4x and 3x the page's own rhythm and read as a void
          (docs/STAGE-0-NOTES.md §30). */}
      <BrandStrip />
      <PageGrid>
        <GridItem as={Main} span={4} subgrid>
          {tiles.map((tile) => (
            <GridItem key={tile.id} span={SPAN_BY_KIND[tile.kind] ?? 1} {...staticMark(staticSlots[tile.id])}>
              {renderTile(tile, t)}
            </GridItem>
          ))}
        </GridItem>
        <Footer collaborations="row" />
      </PageGrid>
      {/* The band closes the page as well as opens it — but not identically:
          the opening strip is the export's "Only Pattern" variant, the closing
          one leads with the NID wordmark. */}
      <BrandStrip logo />
    </div>
  );
}
