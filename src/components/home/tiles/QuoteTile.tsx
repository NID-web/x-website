import { Tile } from "@/components/home/Tile";
import { TileImage } from "@/components/home/TileImage";
import { TypedQuote } from "@/components/home/TypedQuote";
import { Cta } from "@/components/spine/Cta";
import type { HomeTile, Translate } from "@/lib/home-content";

type QuoteTileData = Extract<HomeTile, { kind: "quote" }>;

/**
 * Pull-quote tile with attribution and avatar.
 */
export function QuoteTile({ tile, t }: { tile: QuoteTileData; t: Translate }) {
  return (
    <Tile as="figure" surface="page" padding={false}>
      {/* The variants differ in ONE thing: the quote steps from text/quaternary
          to text/secondary on hover (Figma 558:38594, Default vs Variant2).
          Colour only, 150ms, no transform — CLAUDE.md § Icons and motion.
          The quote types itself out when it first scrolls into view (§151). */}
      <blockquote className="flex flex-1 flex-col justify-end font-secondary text-display-quote italic text-text-quaternary transition-colors duration-150 ease-in-out group-hover/tile:text-text-secondary">
        <TypedQuote text={t(tile.quoteKey)} />
      </blockquote>
      <div className="mt-4 flex items-center gap-2">
        {tile.avatar && (
          <TileImage
            media={tile.avatar}
            className="relative size-12 shrink-0 rounded-full"
            sizes="48px"
          />
        )}
        {tile.attribution.href ? (
          // Cta's own trailing arrow, as Faculty Stalwarts' "Learn more"
          // carries it (§154); the board drew this one bare.
          <Cta
            label={t(tile.attribution.labelKey)}
            href={tile.attribution.href}
            external={tile.attribution.external}
            className="min-h-8 border-b-2 border-border-subtle px-2 py-1 hover:border-border-default"
          />
        ) : (
          // Withheld by the route gate. The attribution names the speaker, so
          // it stays — as a caption, without the CTA's rule or hover.
          <span className="inline-flex min-h-8 items-center px-2 py-1 font-primary text-button font-heavy uppercase text-text-secondary">
            {t(tile.attribution.labelKey)}
          </span>
        )}
      </div>
    </Tile>
  );
}
