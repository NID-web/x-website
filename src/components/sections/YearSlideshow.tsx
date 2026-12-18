"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import clsx from "clsx";
import { useTranslations } from "next-intl";
import type { MediaAsset } from "@/lib/content-model";
import { Icon } from "@/components/spine/Icon";
import { SlideName, StepButtons } from "@/components/sections/SlideControls";
import { SlideViewer } from "@/components/sections/SlideViewer";

export type Slide = {
  id: string;
  /** The year, or the record's title when the records do not all carry one. */
  label: string;
  title: string;
  image?: MediaAsset;
  year?: number;
  /** Its batch, from the CMS (getConvocationNumbers): "1978 • Batch 45". */
  batch?: number;
};

// The stage keeps one shape whatever the photograph, so nothing below it jumps
// from year to year. The page hero's (§175) crops at 2:1 and 2.2:1: the
// convocation photographs run 1.5:1 to 4.4:1, median 2.43, and at 2.2:1 they
// fill 81% of the stage on average, contained — near the best any single ratio
// gives (83% at 2.4). Contained, never cropped: a group photograph cropped to
// the stage loses the people at its ends. No fill behind it (the design
// owner's call, §176), so the photograph hangs from the stage's top left: its
// left edge stays on the column line under the year, and what it does not fill
// is page, to its right or below it.
const STAGE = "aspect-wide desktop:aspect-panorama";

/**
 * A run of records, one a year, as a slideshow (STAGE-0-NOTES §176): History's
 * convocation photographs, oldest first. The year sits above the photograph
 * and opens a grid of every year over it; Prev and Next step one year at a
 * time. Switching is instant — no slide or fade — and the photographs either
 * side of the current one are already loaded, so it is instant in fact too.
 * The photograph opens it full screen (SlideViewer, §177).
 */
export function YearSlideshow({ slides, name }: { slides: Slide[]; name: string }) {
  const t = useTranslations("Slideshow");
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const [viewing, setViewing] = useState(false);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const photoRef = useRef<HTMLButtonElement>(null);
  const wasViewing = useRef(false);

  const last = slides.length - 1;
  const current = slides[index];
  const step = (by: -1 | 1) => {
    setOpen(false);
    setIndex((i) => Math.min(last, Math.max(0, i + by)));
  };

  // The theme switcher's disclosure (ThemeSwitcher.tsx): a pointer outside
  // closes the panel; Escape closes it and puts focus back on the year.
  // Opening puts focus on the current year: the panel lies over the stage,
  // after Prev and Next in the source, and a reader would otherwise tab past
  // both to reach it.
  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector<HTMLElement>("[aria-current]")?.focus();
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      if (rootRef.current?.contains(document.activeElement)) triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  // Closing the viewer puts focus back on the photograph that opened it —
  // which, if the viewer stepped, is another year's. Safari focuses nothing on
  // a click, so the browser's own return from the dialog cannot be relied on.
  useEffect(() => {
    if (wasViewing.current && !viewing) photoRef.current?.focus({ preventScroll: true });
    wasViewing.current = viewing;
  }, [viewing]);

  if (!current) return null;

  // "Batch 45", or nothing: a record without a number shows its year alone.
  const batch = current.batch === undefined ? undefined : t("batch", { number: current.batch });
  const named = batch ? `${current.label}, ${batch}` : current.label;
  const status = t("status", {
    title: batch ? `${current.title}, ${batch}` : current.title,
    index: index + 1,
    total: slides.length,
  });

  // Years in decade rows — ten across, five on a phone — so a year is found by
  // its decade and its last digit. Only when every record has a year; a year
  // with no record keeps its cell, empty, or every year after it would shift.
  const dated = slides.every((s) => s.year !== undefined);
  const first = slides[0]?.year ?? 0;
  const byYear = new Map(slides.map((s, i) => [s.year, i]));
  const cells: Array<number | null> = dated
    ? Array.from({ length: (slides[last]?.year ?? first) - first + 1 }, (_, k) => byYear.get(first + k) ?? null)
    : slides.map((_, i) => i);

  const pick = (i: number) => {
    setIndex(i);
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div
      ref={rootRef}
      className="flex flex-col gap-4"
      // Tabbing out of the slideshow closes the panel — only when focus has
      // landed somewhere else (a Safari click focuses nothing; ThemeSwitcher).
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <div className="flex items-center justify-between gap-4">
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls={panelId}
          // Label in name (WCAG 2.5.3): the year a sighted user sees comes first.
          aria-label={t("chooseYear", { year: named })}
          className={clsx(
            "inline-flex items-center gap-1 font-primary text-h4 text-text-primary tabular-nums",
            "transition-colors hover:text-text-secondary",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-strong",
          )}
        >
          <span>
            <SlideName slide={current} />
          </span>
          <Icon name={open ? "caret-up" : "caret-down"} className="size-icon shrink-0" />
        </button>

        <StepButtons index={index} last={last} onStep={step} />
      </div>

      {/* A size container, so a photograph's button can be sized in its units. */}
      <div className={clsx("relative [container-type:size]", STAGE)}>
        {/* The current photograph and its neighbours, loaded; the neighbours
            hidden. Keyed by record, so a step shows one that is already there.
            Each is a button that opens the viewer, drawn at the photograph's
            own ratio and as large as the stage allows — the width or the
            height, whichever runs out first — so the pointer and the focus ring
            are the photograph's, not the empty page beside it. */}
        {slides.map((s, i) => {
          if (Math.abs(i - index) > 1 || !s.image) return null;
          const { width, height } = s.image;
          const ratio = width > 0 && height > 0 ? width / height : undefined;
          return (
            <button
              key={s.id}
              ref={i === index ? photoRef : undefined}
              type="button"
              onClick={() => {
                setOpen(false);
                setViewing(true);
              }}
              aria-label={t("enlarge", { title: s.title })}
              aria-haspopup="dialog"
              className={clsx(
                "absolute top-0 left-0 cursor-zoom-in",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-strong",
                ratio
                  ? "aspect-(--nid-slide-ratio) w-[min(100cqw,calc(var(--nid-slide-ratio-n)*100cqh))]"
                  : "size-full",
                i !== index && "hidden",
              )}
              style={
                {
                  "--nid-slide-ratio": ratio ? `${width} / ${height}` : undefined,
                  "--nid-slide-ratio-n": ratio || undefined,
                } as CSSProperties
              }
            >
              <Image
                src={s.image.file}
                alt={s.image.alt}
                fill
                loading={i === index ? undefined : "eager"}
                sizes="(min-width: 1280px) 1038px, (min-width: 1024px) 64vw, 96vw"
                className={ratio ? "object-cover" : "object-contain object-left-top"}
              />
            </button>
          );
        })}

        {/* The years over the stage, exactly its size, in the page's colour at
            90% so the photograph shows through faintly (the design owner's
            call, §176). The rows share the stage's height. On a phone the
            stage is 144–179px tall, too short for 48 years at a tappable 40px
            a row, so there the panel keeps the stage's width and runs down
            over the page instead — min-height, not height. */}
        {open && (
          <div
            ref={panelRef}
            id={panelId}
            role="group"
            aria-label={t("years")}
            className="absolute inset-x-0 top-0 z-float flex min-h-full flex-col bg-surface-page/90 p-2"
          >
            <div
              className="grid flex-1 auto-rows-[minmax(var(--nid-size-control-lg),1fr)] grid-cols-5 gap-1 tablet:grid-cols-10"
              style={
                {
                  "--start-5": dated ? (first % 5) + 1 : undefined,
                  "--start-10": dated ? (first % 10) + 1 : undefined,
                } as CSSProperties
              }
            >
              {cells.map((i, k) =>
                i === null ? (
                  <span key={`gap-${k}`} aria-hidden="true" />
                ) : (
                  <button
                    key={slides[i]?.id}
                    type="button"
                    onClick={() => pick(i)}
                    aria-current={i === index ? "true" : undefined}
                    className={clsx(
                      "min-w-0 rounded-pill px-1 font-primary text-label text-text-primary tabular-nums tablet:text-h6",
                      "transition-colors hover:bg-surface-raised",
                      "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-border-strong",
                      i === index && "bg-surface-raised",
                      dated && k === 0 && "col-start-(--start-5) tablet:col-start-(--start-10)",
                    )}
                  >
                    {slides[i]?.label}
                  </button>
                ),
              )}
            </div>
          </div>
        )}
      </div>

      {viewing ? (
        <SlideViewer
          slides={slides}
          index={index}
          name={name}
          status={status}
          onStep={step}
          onClose={() => setViewing(false)}
        />
      ) : (
        <p className="sr-only" aria-live="polite" aria-atomic="true">
          {status}
        </p>
      )}
    </div>
  );
}
