import type { CSSProperties } from "react";
import Image from "next/image";
import clsx from "clsx";
import type { MediaAsset } from "@/lib/content-model";

// The progressive blur: four backdrop blurs (blur step-1 to step-4, 1/2/4/8px),
// each revealed further down than the one before (its mask runs from clear to
// solid over its quarter), so the photo softens toward the text instead of at
// an edge. The layers are the scrim-* utilities in globals.css.
const BLUR_STEPS = ["scrim-blur-1", "scrim-blur-2", "scrim-blur-3", "scrim-blur-4"] as const;

/**
 * The scrim behind text drawn over a photograph (STAGE-0-NOTES §150): a
 * photo/scrim gradient over a progressive blur, from nothing 64px above the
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
      // -top-16: the scrim fades in from nothing 64px above the text block.
      className="pointer-events-none absolute inset-x-0 -top-16 bottom-0"
    >
      {BLUR_STEPS.map((step) => (
        <span key={step} className={clsx(step, "absolute inset-0")} />
      ))}
      <span className="absolute inset-0 scrim-shade" />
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
        className={clsx(fit === "cover" ? "object-cover" : "object-contain", "object-(--nid-focal)")}
        style={
          {
            "--nid-focal": `${(media.focal?.x ?? 0.5) * 100}% ${(media.focal?.y ?? 0.5) * 100}%`,
          } as CSSProperties
        }
      />
    </span>
  );
}
