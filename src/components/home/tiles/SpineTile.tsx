import { Tile } from "@/components/home/Tile";
import { SiteLink } from "@/components/spine/SiteLink";
import type { HomeTile, Translate } from "@/lib/home-content";
import { TileHeading, type HeadingLevel } from "@/components/home/parts";
import { SpineShelf } from "@/components/home/tiles/SpineShelf";
import { TileArrowRow } from "@/components/home/TileArrowRow";

type SpineTileData = Extract<HomeTile, { kind: "spine" }>;

/**
 * "Knowledge Management Centre" — a shelf of vertical book spines above a heading.
 * In LIVE the books are KMC's, a new random set on every load (SpineShelf, §134).
 */
export function SpineTile({
  tile,
  t,
  headingLevel = 3,
}: {
  tile: SpineTileData;
  t: Translate;
  headingLevel?: HeadingLevel;
}) {
  const heading = t(tile.headingKey);

  return (
    <Tile as="section" surface="page" padding={false}>
      {/* The shelf picks its books in the browser (§134); the heading, arrow
          and rule stay server-rendered. */}
      <SpineShelf books={tile.books} count={tile.count} />

      <TileHeading level={headingLevel} className="mt-4 font-primary text-h3 text-text-primary">
        {/* Deliberately NOT the `after:inset-0` whole-tile target the other
            linked tiles use. That overlay would sit on top of the shelf and
            swallow the pointer, so no spine would ever reach its own :hover —
            the two requirements are mutually exclusive, and the board asks for
            the per-spine highlight. The heading and the arrow are the link. */}
        {tile.href ? (
          <SiteLink href={tile.href} className="text-inherit no-underline">
            {heading}
          </SiteLink>
        ) : (
          heading
        )}
      </TileHeading>

      {/* The visit arrow, the row every linked tile shares (TileArrowRow,
          §152). The heading is the link; the arrow is its redundant twin. */}
      <TileArrowRow href={tile.href} redundant />

      {/* A 32px closing rule row, as the media cards carried before §153. */}
      <span
        aria-hidden="true"
        className={
          tile.href
            ? "mt-4 block h-rule-row-lg border-b-2 border-border-subtle transition-colors group-hover/tile:border-icon-tertiary"
            : "mt-4 block h-rule-row-lg border-b-2 border-border-subtle"
        }
      />
    </Tile>
  );
}
