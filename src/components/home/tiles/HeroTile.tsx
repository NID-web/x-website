import { getTranslations } from "next-intl/server";
import { Tile } from "@/components/home/Tile";
import { TileImage } from "@/components/home/TileImage";
import { VideoPlayer } from "@/components/home/VideoPlayer";
import type { HomeTile } from "@/lib/home-content";

type HeroTileData = Extract<HomeTile, { kind: "hero" }>;

/**
 * Home hero tile displaying an eager still image or looped video player across responsive grid spans.
 */
export async function HeroTile({ tile }: { tile: HeroTileData }) {
  const t = await getTranslations("Home");
  // No still (LIVE, when the CMS sends none, §127): the film plays over the
  // tile's own surface.
  const still = tile.media ? (
    <TileImage
      media={tile.media}
      className="relative h-full w-full"
      sizes="(min-width: 1280px) 48vw, (min-width: 1024px) 64vw, 96vw"
      priority
    />
  ) : null;

  // One grid row tall from tablet up, never the row's height. It used to
  // stretch to row 1 at 3 and 4 columns, so anything that made the statement
  // taller than its square dragged the hero with it: Safari's text-only zoom
  // turned the 2.07:1 strip into 1.08:1 (STAGE-0-NOTES §128).
  return (
    <Tile
      as="figure"
      surface="raised"
      square="max-tablet"
      className="tablet:h-grid-column"
      padding={false}
      radius={false}
    >
      {tile.video ? (
        <VideoPlayer
          video={tile.video}
          playLabel={t("video.play", { title: tile.video.title })}
          pauseLabel={t("video.pause", { title: tile.video.title })}
        >
          {still}
        </VideoPlayer>
      ) : (
        still
      )}
    </Tile>
  );
}
