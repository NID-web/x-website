"use client";

import { useId, useState } from "react";
import clsx from "clsx";
import { useTranslations } from "next-intl";
import { GridItem } from "@/components/layout/GridItem";
import { TileImage } from "@/components/home/TileImage";
import { Icon } from "@/components/spine/Icon";
import { ImagePlaceholder } from "@/components/spine/ImagePlaceholder";
import { StepButtons } from "@/components/sections/SlideControls";
import type { StudentWorkCard } from "@/lib/content/editorial";

// The sticky header (50px, 60px from tablet) and a row gap above it: where a
// scroll back to the stage stops.
const BELOW_HEADER =
  "scroll-mt-[calc(50px_+_var(--nid-grid-row-gap))] tablet:scroll-mt-[calc(60px_+_var(--nid-grid-row-gap))]";

/**
 * A discipline's student works (STAGE-0-NOTES §179). One work at a time: its
 * images on the stage, one at a time, Prev and Next stepping through them
 * where the convocation slideshow has its arrows (§175) — the right end of the
 * row above the stage, which is the title's row when the section has no
 * prose. Column 1 beside the stage: the image's description above the work's
 * title and student. Every work a tile below; a tile puts its work on the
 * stage at its first image, and the work on the stage is framed in the
 * theme's accent. One work is the stage alone, with no tiles; a work of one
 * image has no arrows.
 *
 * Renders cells of the section's subgrid, not a box of its own, so the panel,
 * stage and tiles stay on the page's columns. Below three columns the order
 * is arrows, stage, panel, tiles: the description runs under the picture it
 * describes, so a longer or shorter one never moves the arrows or the
 * picture. From three columns up the source order lets the arrows flow into
 * the title row.
 */
export function StudentWorkDeck({ works }: { works: StudentWorkCard[] }) {
  const t = useTranslations("Slideshow");
  const [workIndex, setWorkIndex] = useState(0);
  const [slideIndex, setSlideIndex] = useState(0);
  const arrowsId = useId();
  const stageId = useId();
  const work = works[workIndex];
  if (!work) return null;

  const slides = work.slides;
  const slide = slides[slideIndex];
  const lastSlide = slides.length - 1;
  const deck = works.length > 1;
  // The arrows' row is there whenever any work has images to step through,
  // so the layout holds still when the reader moves to a work of one image.
  const arrows = works.some((w) => w.slides.length > 1);
  const status =
    slides.length > 1
      ? t("imageStatus", { title: work.title, index: slideIndex + 1, total: slides.length })
      : work.title;

  const stepImage = (by: -1 | 1) => setSlideIndex((i) => Math.min(lastSlide, Math.max(0, i + by)));

  // A tile sits below the stage, so on a phone the one tapped can leave the
  // stage scrolled away and the change unseen. When less than half the stage
  // shows under the sticky header, bring it back — from its arrows' row when
  // it has one — clear of the header by the scroll margin. Smooth unless the
  // reader asks for reduced motion. The arrows sit on the stage and never
  // scroll.
  const pick = (i: number) => {
    setWorkIndex(i);
    setSlideIndex(0);
    const stage = document.getElementById(stageId);
    const target = document.getElementById(arrowsId) ?? stage;
    if (!stage || !target) return;
    const below = parseFloat(getComputedStyle(stage).scrollMarginTop) || 0;
    const { top, bottom, height } = stage.getBoundingClientRect();
    if (Math.min(bottom, window.innerHeight) - Math.max(top, below) >= height / 2) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <>
      {arrows && (
        <GridItem
          id={arrowsId}
          span="hero"
          start="2-hero"
          className={clsx("flex min-h-8 items-center justify-end max-laptop:order-1", BELOW_HEADER)}
        >
          <StepButtons
            index={slideIndex}
            last={lastSlide}
            onStep={stepImage}
            labels={{ previous: t("previousImage"), next: t("nextImage") }}
          />
        </GridItem>
      )}

      <GridItem span="full-then-1" start={1} className="flex flex-col justify-end max-laptop:order-2">
        {slide?.description && (
          <p className="mb-4 font-body text-caption text-text-secondary">{slide.description}</p>
        )}
        <h3 className="font-primary text-h5 text-text-primary">{work.title}</h3>
        {work.student && <p className="mt-2 font-primary text-label text-text-secondary">{work.student}</p>}
        {work.url && (
          <a
            href={work.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={work.title}
            className="mt-4 inline-flex size-6 items-center justify-center text-icon-quaternary transition-colors duration-150 ease-in-out hover:text-icon-secondary"
          >
            <Icon name="arrow-up-right" className="size-4" />
          </a>
        )}
        {(deck || arrows) && (
          <p className="sr-only" aria-live="polite" aria-atomic="true">
            {status}
          </p>
        )}
      </GridItem>

      {/* 1038 × 597 on the board. The image on show, its neighbours either
          side and every other work's first image are here, the rest hidden by
          visibility, not display, so the lazy ones still load once the section
          nears the viewport and a step or a tile shows one already there. */}
      <GridItem
        id={stageId}
        span="hero"
        start="2-hero"
        as="figure"
        className={clsx("relative aspect-[1038/597] max-laptop:order-1", BELOW_HEADER)}
      >
        {works.flatMap((w, wi) =>
          w.slides.map((s, k) => {
            const near = wi === workIndex ? Math.abs(k - slideIndex) <= 1 : k === 0;
            if (!near) return null;
            return (
              <TileImage
                key={`${w.id}:${k}`}
                media={s.image}
                className={clsx("absolute inset-0", (wi !== workIndex || k !== slideIndex) && "invisible")}
                sizes="(min-width: 1280px) 1038px, (min-width: 1024px) 64vw, 96vw"
              />
            );
          }),
        )}
        {!slide && <ImagePlaceholder className="absolute inset-0" />}
      </GridItem>

      {deck && (
        // Its own subgrid on the stage's columns, so the tiles run three
        // across at four columns, two at three and two, one on a phone, with
        // no per-tile column starts. role="list": Safari drops a list's role
        // once its markers are gone.
        <GridItem
          as="ul"
          role="list"
          aria-label={t("works")}
          span="hero"
          start="2-hero"
          subgrid
          className="max-laptop:order-2"
        >
          {works.map((w, i) => {
            const selected = i === workIndex;
            return (
              <li key={w.id}>
                <button
                  type="button"
                  onClick={() => pick(i)}
                  aria-current={selected ? "true" : undefined}
                  className={clsx(
                    "group/work relative flex w-full items-center gap-4 text-left",
                    selected ? "cursor-default" : "cursor-pointer",
                    // The frame: 8px outside the tile, so the image and text
                    // keep their columns. accent/primary, the one accent that
                    // clears 3:1, because it carries the state (WCAG 1.4.11).
                    // Focus draws its ring 4px outside the frame, not over it.
                    "after:pointer-events-none after:absolute after:-inset-2 after:border-2",
                    selected ? "after:border-accent-primary" : "after:border-transparent",
                    "focus-visible:outline-2 focus-visible:outline-offset-[12px] focus-visible:outline-border-strong",
                  )}
                >
                  {w.image ? (
                    <TileImage
                      // The title beside it names the button; the image would
                      // say it twice.
                      media={{ ...w.image, alt: "" }}
                      className="relative aspect-square flex-1"
                      sizes="(min-width: 1280px) 157px, (min-width: 668px) 24vw, 48vw"
                    />
                  ) : (
                    <span aria-hidden="true" className="block aspect-square flex-1 bg-accent-subtle" />
                  )}
                  <span className="flex min-w-0 flex-1 flex-col justify-center gap-1">
                    <span
                      className={clsx(
                        "font-primary text-h6 text-text-primary transition-colors duration-150 ease-in-out",
                        !selected && "group-hover/work:text-text-secondary",
                      )}
                    >
                      {w.title}
                    </span>
                    {w.student && <span className="font-primary text-micro text-text-secondary">{w.student}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </GridItem>
      )}
    </>
  );
}
