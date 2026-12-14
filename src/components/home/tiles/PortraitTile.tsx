import clsx from "clsx";
import { Link } from "@/i18n/navigation";
import { Tile } from "@/components/home/Tile";
import { Overline, TileHeading, type HeadingLevel } from "@/components/home/parts";
import {
  PatternFieldAlumni,
  PatternScatterAlumni,
  PatternScatterPride,
} from "@/components/home/patterns";
import { TileArrowRow } from "@/components/home/TileArrowRow";
import { TileImage } from "@/components/home/TileImage";
import type { HomeTile, Translate } from "@/lib/home-content";

type PortraitTileData = Extract<HomeTile, { kind: "portrait" }>;

const SCATTER = {
  alumni: PatternScatterAlumni,
  pride: PatternScatterPride,
} as const;

export function PortraitTile({
  tile,
  t,
  headingLevel = 4,
}: {
  tile: PortraitTileData;
  t: Translate;
  headingLevel?: HeadingLevel;
}) {
  const Scatter = tile.bed ? SCATTER[tile.bed] : null;
  return (
    <Tile as="section" surface="page" padding={false}>
      <div className="flex flex-1 items-center">
        {tile.bed && <PatternFieldAlumni className="aspect-square w-1/2 shrink-0" />}
        <div
          className={clsx(
            "relative flex aspect-square w-1/2 shrink-0 items-center justify-center",
            !tile.bed && "ml-auto",
          )}
        >
          {Scatter && <Scatter className="absolute inset-0 size-full" />}
          <TileImage
            media={tile.photo}
            className="relative aspect-square w-4/5 rounded-full"
            sizes="(min-width: 1280px) 132px, 25vw"
          />
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        {tile.overlineKey && (
          <div className="pt-2">
            <Overline shortRule hoverDark={Boolean(tile.href)}>
              {t(tile.overlineKey)}
            </Overline>
          </div>
        )}

        {/* The name, bio and arrow row are one group, centred between the
            overline and the rule (STAGE-0-NOTES §153): at rest the row is
            closed and the name and bio alone are centred; on hover the row
            opens below them and the whole group re-centres, so the name rises
            by half the row (§48's rise). The rise is the slot's own height
            transition, under `motion-safe:`, so reduced motion still opens
            the tile, instantly. `min-h-0` all the way down: a long bio on a
            1024 tile is taller than the room once the row opens, and the
            group then spills instead of growing the tile (it grew 19px on
            hover before this), because a hover must never resize a tile in the
            grid. `my-auto`, not `justify-center`: auto margins stop at 0, so
            the spill goes down into the rule's empty 6px, where it meets only
            the button's padding, and the name never rides up against the
            overline. */}
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="my-auto">
            <div className="flex flex-col gap-2">
              <TileHeading level={headingLevel} className="font-primary text-h5 text-text-primary">
                {tile.href ? (
                  <Link
                    href={tile.href}
                    className="no-underline after:absolute after:inset-0 after:content-['']"
                  >
                    {t(tile.nameKey)}
                  </Link>
                ) : (
                  t(tile.nameKey)
                )}
              </TileHeading>
              {tile.bioKey && (
                <p className="font-primary text-label text-text-tertiary">{t(tile.bioKey)}</p>
              )}
            </div>
            {/* The arrow row every linked tile shares (TileArrowRow, §152). Its
                slot opens from nothing rather than being reserved: the Figma
                Default variant has no arrow and sits its name lower, so
                reserving the slot would spend that room at rest and leave
                nothing to move. The name is the tile's link, so the arrow is
                its redundant twin. */}
            <TileArrowRow href={tile.href} redundant />
          </div>
        </div>

        {/* Bottom rule lights up on hover when linked */}
        <span
          aria-hidden="true"
          className={clsx(
            "block h-2 border-b-2 border-border-subtle",
            tile.href &&
              "transition-colors duration-150 ease-in-out group-hover/tile:border-border-primary",
          )}
        />
      </div>
    </Tile>
  );
}
