"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * Home's position statement, the page's one <h1>, kept from growing past its
 * column under zoom the CSS cannot see (STAGE-0-NOTES §128).
 *
 * The statement's size is capped at 125% of the panel's text size in
 * globals.css, because past that "tomorrow." is wider than its column and a
 * word cannot wrap. Safari's text-only zoom (View > Make Text Bigger, ⌥⌘+)
 * is applied after that calc, so the cap never sees it: two steps broke the
 * last word in two, wrapped the statement to 8 lines and stretched the hero
 * to 1.08:1. This measures instead of predicting: with word-breaking off, if
 * any word is wider than the heading, the size comes down by exactly the
 * overflow, through --nid-statement-fit. Text zoom scales the corrected size
 * by the same factor, so one pass lands; the loop is a guard against rounding.
 *
 * Starts from 1 on every run, so it also lets go when the zoom is undone.
 * Without JavaScript nothing changes: the heading breaks the word, as before.
 */
const MIN_FIT = 0.5;

export function StatementHeading({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    const h1 = ref.current;
    if (!h1) return;

    let frame = 0;
    const fit = () => {
      frame = 0;
      h1.style.removeProperty("--nid-statement-fit");
      // `normal`, so an over-wide word overflows (and shows in scrollWidth)
      // instead of being broken by the headings' `break-word` (§107).
      h1.style.overflowWrap = "normal";
      let factor = 1;
      for (let i = 0; i < 4 && h1.scrollWidth > h1.clientWidth; i++) {
        factor = Math.max(MIN_FIT, factor * (h1.clientWidth / h1.scrollWidth));
        h1.style.setProperty("--nid-statement-fit", factor.toFixed(4));
      }
      h1.style.removeProperty("overflow-wrap");
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(fit);
    };

    fit();
    // The heading's own box, not the window: text zoom changes its height
    // and fires no resize event; the column changes its width; the panel's
    // text size and the web font arriving change both.
    const observer = new ResizeObserver(schedule);
    observer.observe(h1);
    document.fonts?.ready.then(schedule);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <h1 ref={ref} className={className}>
      {children}
    </h1>
  );
}
