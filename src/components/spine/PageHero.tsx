// A secondary page's hero in row 2: columns 2–4, then 2–3, then full width
// (NID-CONTEXT §5.3), with the 64px top-left radius §8.6 gives a secondary hero.
// Column 2 is named (`start="2-hero"`), not reached by flow: left to flow, the
// hero only skipped column 1 when a rail had taken it first, and the sixteen
// pages with no rail drew it at columns 1–3 (STAGE-0-NOTES §175).
// The first hero renders; the model draws more than one as a slider, and the
// Slideshow (4862:584301) is not built. Without an asset it draws the boards'
// flat placeholder at the same crop, so nothing moves when one lands.
import { GridItem } from "@/components/layout/GridItem";
import { TileImage } from "@/components/home/TileImage";
import { HideOnImageError } from "@/components/spine/HideOnImageError";
import { ImagePlaceholder } from "@/components/spine/ImagePlaceholder";
import type { MediaAsset } from "@/lib/content-model";
import type { StaticMark } from "@/lib/static-markers";

const HERO_CROP =
  "aspect-[4/3] rounded-tl-hero tablet:aspect-video laptop:aspect-[2/1] desktop:aspect-[2.2/1]";

export function PageHero({
  hero,
  placeholder = true,
  staticMark,
}: {
  hero: MediaAsset[];
  /** False on an article: there the boards' flat box is a stand-in for a photo
   *  that will exist, not a designed empty state, and on a live news story it
   *  reads as a broken image — so no asset, no hero (STAGE-0-NOTES §59).
   *  `"stand-in"` draws the box only while there is no asset; a real hero takes
   *  exactly the `false` path, so a hero that 404s is still removed rather than
   *  left as a broken image (the Study pages, §77). */
  placeholder?: boolean | "stand-in";
  staticMark?: StaticMark;
}) {
  const first = hero[0];
  if (!first && !placeholder) return null;
  const boxed = placeholder === "stand-in" ? !first : placeholder;
  const slot = (
    <GridItem span="hero" start="2-hero" {...staticMark}>
      {first ? (
        <TileImage
          media={first}
          priority
          className={`relative w-full ${HERO_CROP}`}
          sizes="(min-width: 1280px) 1038px, (min-width: 1024px) 64vw, 96vw"
        />
      ) : (
        <ImagePlaceholder className={HERO_CROP} />
      )}
    </GridItem>
  );
  // No placeholder means no box without a photo — including a photo that 404s.
  return boxed ? slot : <HideOnImageError>{slot}</HideOnImageError>;
}
