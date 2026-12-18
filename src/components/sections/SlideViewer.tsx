"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import clsx from "clsx";
import { useTranslations } from "next-intl";
import { IconButton } from "@/components/spine/IconButton";
import { SlideName, StepButtons } from "@/components/sections/SlideControls";
import type { Slide } from "@/components/sections/YearSlideshow";

// A swipe is a sideways drag of at least this far, and more sideways than down.
const SWIPE_PX = 48;

/**
 * The slideshow full screen (STAGE-0-NOTES §177): the photograph as large as
 * the screen allows, the year in a bar above it with Prev, Next and Close. It
 * steps the slideshow's own index, so closing it leaves the page on the last
 * year seen. Arrow keys step anywhere in it; on a touch screen a swipe does.
 *
 * A native <dialog>, opened modal: the top layer puts it over the header with
 * no z-index to outrank, the page under it goes inert, and Escape closes it.
 * The menu builds its own modal (MainMenu.tsx) only because it stays mounted
 * to slide in and out; this one mounts when opened and unmounts when closed.
 */
export function SlideViewer({
  slides,
  index,
  name,
  status,
  onStep,
  onClose,
}: {
  slides: Slide[];
  index: number;
  /** The dialog's name: the section's title, which does not change as it steps. */
  name: string;
  /** The live region's line, as the slideshow's (the page's is inert behind this). */
  status: string;
  onStep: (by: -1 | 1) => void;
  onClose: () => void;
}) {
  const t = useTranslations("Slideshow");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);

  useEffect(() => {
    // Guarded: in development React runs this twice, and the second
    // showModal() would find the dialog already open.
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
    closeRef.current?.focus();
    // A modal dialog stops clicks reaching the page, not the wheel: without
    // this the page scrolled behind the photograph. As the menu does (Header.tsx).
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  const current = slides[index];
  if (!current) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-label={name}
      // Escape: the browser closes the dialog, and this unmounts it.
      onClose={onClose}
      onKeyDown={(e) => {
        if (e.defaultPrevented || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
        e.preventDefault();
        onStep(e.key === "ArrowLeft" ? -1 : 1);
      }}
      // open:flex, not flex: a class display overrides the closed dialog's
      // display: none, and it would show before showModal().
      className="fixed inset-0 m-0 size-full max-h-none max-w-none flex-col border-0 bg-surface-page p-0 text-text-primary open:flex"
    >
      <div className="flex h-bar shrink-0 items-center justify-between gap-4 px-margin">
        <p className="min-w-0 truncate font-primary text-h4 tabular-nums">
          <SlideName slide={current} />
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <StepButtons index={index} last={slides.length - 1} onStep={onStep} />
          <IconButton ref={closeRef} icon="close" label={t("close")} size="medium" tone="primary" onClick={onClose} />
        </div>
      </div>

      {/* Contained and centred, never cropped. One finger swipes; two still
          pinch-zoom the page, to look at a face (touch-action: pinch-zoom). */}
      <div
        className="relative mx-margin mb-margin min-h-0 flex-1 touch-pinch-zoom"
        onPointerDown={(e) => {
          if (e.pointerType !== "mouse") swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          const start = swipe.current;
          swipe.current = null;
          if (!start || start.id !== e.pointerId) return;
          const dx = e.clientX - start.x;
          const dy = e.clientY - start.y;
          if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > 2 * Math.abs(dy)) onStep(dx < 0 ? 1 : -1);
        }}
        onPointerCancel={() => {
          swipe.current = null;
        }}
      >
        {slides.map((s, i) =>
          Math.abs(i - index) > 1 || !s.image ? null : (
            <Image
              key={s.id}
              src={s.image.file}
              alt={s.image.alt}
              fill
              loading={i === index ? undefined : "eager"}
              sizes="100vw"
              className={clsx("object-contain", i !== index && "hidden")}
            />
          ),
        )}
      </div>

      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {status}
      </p>
    </dialog>
  );
}
