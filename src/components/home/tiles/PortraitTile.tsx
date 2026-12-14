import clsx from "clsx";
import { Link } from "@/i18n/navigation";
import { Tile } from "@/components/home/Tile";
import { TileArrowRow } from "@/components/home/TileArrowRow";
import { Overline, TileHeading, type HeadingLevel } from "@/components/home/parts";
import {
  PatternFieldAlumni,
  PatternScatterAlumni,
  PatternScatterPride,
} from "@/components/home/patterns";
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
            <Overline hoverDark={Boolean(tile.href)}>
              {t(tile.overlineKey)}
            </Overline>
          </div>
        )}

        {/* The name and bio, centred between the overline and the rule
            (STAGE-0-NOTES §153). No arrow on hover (§156): the name is the
            tile's link, stretched over the tile, and the hover is colour
            only, the overline darkening and the rule lighting. Where nothing
            hovers, a phone or a touch screen, the arrow row is open at rest
            under the name and centred with it (§149, §157). `my-auto` in a
            `min-h-0` region, not
            `justify-center`: auto margins stop at 0, so a bio taller than the
            room spills down into the rule's empty 6px instead of growing the
            tile or riding up over the overline. */}
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="my-auto">
            <div className="flex flex-col gap-2">
              {/* The same title and hover as the workshop and Young Designers
                  cards (STAGE-0-NOTES §170). */}
              <TileHeading
                level={headingLevel}
                className={clsx(
                  "font-primary text-h5 text-text-primary",
                  tile.href &&
                    "transition-colors duration-150 ease-in-out group-hover/tile:text-text-secondary",
                )}
              >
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
            <TileArrowRow href={tile.href} redundant touchOnly />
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
