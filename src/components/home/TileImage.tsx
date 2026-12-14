import Image from "next/image";
import clsx from "clsx";
import type { MediaAsset } from "@/lib/content-model";

// How far the scrim reaches above the text block, fading in from nothing.
const FEATHER = "4rem";

// The progressive blur: four backdrop blurs, each revealed further down than
// the one before (its mask runs from clear to solid over its quarter), so the
// photo softens toward the text instead of at an edge.
const BLUR_STEPS = [
  { blur: 1, from: 0, to: 25 },
  { blur: 2, from: 25, to: 50 },
  { blur: 4, from: 50, to: 75 },
  { blur: 8, from: 75, to: 100 },
] as const;

const scrimAt = (percent: number) =>
  `color-mix(in srgb, var(--color-photo-scrim) ${percent}%, transparent)`;

/**
 * The scrim behind text drawn over a photograph (STAGE-0-NOTES §150): a
 * neutral black gradient over a progressive blur, from nothing 4rem above the
 * text block to 60% at its top and 80% at its bottom, under PHOTO_TEXT. The
 * same in every theme and appearance, because the photo does not change.
 *
 * The block's container must be `relative`, with this as its first child and
 * the text in a `relative` element after it: the blur layers are stacking
 * contexts and would otherwise paint over the text. An arched tile is cut
 * with `clip-arch-*`, not a rounded overflow clip: under one, Chrome draws the
 * masked blurs unmasked, as a hard-edged band.
 *
 * 60% is computed, not tuned: under white text the worst photograph is pure
 * white, and 54% is the floor for 4.5:1. The text starts 24px into the block,
 * where the scrim is already past 60%, so the least contrast under any text
 * is 5.7:1 over a white photo; over a 404's backer or the "hide images"
 * surface it is higher. The blur helps reading and is not counted.
 */
export function PhotoScrim() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0"
      style={{ top: `calc(-1 * ${FEATHER})` }}
    >
      {BLUR_STEPS.map(({ blur, from, to }) => {
        const mask = `linear-gradient(to bottom, transparent ${from}%, black ${to}%)`;
        return (
          <span
            key={blur}
            className="absolute inset-0"
            style={{
              backdropFilter: `blur(${blur}px)`,
              WebkitBackdropFilter: `blur(${blur}px)`,
              maskImage: mask,
              WebkitMaskImage: mask,
            }}
          />
        );
      })}
      <span
        className="absolute inset-0"
        style={{
          backgroundImage: `linear-gradient(to bottom, transparent, ${scrimAt(60)} ${FEATHER}, ${scrimAt(80)})`,
        }}
      />
    </span>
  );
}

export const PHOTO_TEXT = "text-text-on-photo";
export const PHOTO_ICON = "text-icon-on-photo";

/**
 * Responsive image wrapper around next/image in fill mode.
 * Supports focal-point object position, contain/cover fits, and optional background tint.
 */
export function TileImage({
  media,
  className,
  sizes = "(min-width: 1280px) 24vw, (min-width: 668px) 48vw, 96vw",
  fit = "cover",
  priority = false,
  backer = true,
}: {
  media: MediaAsset;
  className?: string;
  sizes?: string;
  fit?: "cover" | "contain";
  priority?: boolean;
  backer?: boolean;
}) {
  return (
    <span className={clsx("block overflow-hidden", backer && "bg-accent-subtle", className)}>
      <Image
        src={media.file}
        alt={media.alt}
        fill
        sizes={sizes}
        priority={priority}
        className={fit === "cover" ? "object-cover" : "object-contain"}
        style={{
          objectPosition: `${(media.focal?.x ?? 0.5) * 100}% ${(media.focal?.y ?? 0.5) * 100}%`,
        }}
      />
    </span>
  );
}
