"use client";

import clsx from "clsx";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/spine/Icon";
import { ICON_SIZE, iconButtonClass } from "@/components/spine/IconButton";
import type { Slide } from "@/components/sections/YearSlideshow";

// Prev and Next sit in the year's row, at its right end — not on the stage's
// edges, where the library Slideshow draws them (NID-CONTEXT §7): the design
// owner moved them (STAGE-0-NOTES §176). Off the photograph they are the
// site's icon buttons, icon/primary, inverting on hover (§145). At either end
// the button stays, aria-disabled rather than disabled, so a keyboard user
// stepping through does not lose focus at 2025; its glyph drops to
// icon/quaternary, which an inactive control may (WCAG 1.4.11).
const ARROW = clsx(
  iconButtonClass("medium", "primary"),
  "aria-disabled:cursor-default aria-disabled:text-icon-quaternary",
  "aria-disabled:hover:bg-transparent aria-disabled:hover:text-icon-quaternary",
);

/** Prev and Next, for the slideshows and the full-screen viewer. The arrow keys
 *  step too, and mark the event handled so the viewer does not step again.
 *  The labels name what a step moves to: a year unless `labels` says else. */
export function StepButtons({
  index,
  last,
  onStep,
  labels,
}: {
  index: number;
  last: number;
  onStep: (by: -1 | 1) => void;
  labels?: { previous: string; next: string };
}) {
  const t = useTranslations("Slideshow");
  if (last < 1) return null;
  return (
    <div
      className="flex shrink-0 items-center gap-2"
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        onStep(e.key === "ArrowLeft" ? -1 : 1);
      }}
    >
      <button
        type="button"
        onClick={() => onStep(-1)}
        aria-disabled={index === 0 || undefined}
        aria-label={labels?.previous ?? t("previous")}
        className={ARROW}
      >
        <Icon name="arrow-left" className={ICON_SIZE.medium} />
      </button>
      <button
        type="button"
        onClick={() => onStep(1)}
        aria-disabled={index === last || undefined}
        aria-label={labels?.next ?? t("next")}
        className={ARROW}
      >
        <Icon name="arrow-right" className={ICON_SIZE.medium} />
      </button>
    </div>
  );
}

/** "1978 • Batch 45", or the year alone when the record has no number. The
 *  bullet is drawn, not spoken. */
export function SlideName({ slide }: { slide: Slide }) {
  const t = useTranslations("Slideshow");
  return (
    <>
      {slide.label}
      {slide.batch !== undefined && (
        <>
          <span aria-hidden="true"> • </span>
          {t("batch", { number: slide.batch })}
        </>
      )}
    </>
  );
}
