"use client";

import { useEffect, useRef, useState } from "react";
import { durationMs } from "@/lib/system";

// About 3.4s for the Director's 105 characters.
const MS_PER_CHAR = durationMs("type-char");
// How much of the quote must be on screen before it starts typing.
const IN_VIEW = 0.6;

/**
 * A quote that types itself out the first time it scrolls into view
 * (STAGE-0-NOTES §151).
 *
 * The whole quote is always laid out: the part not yet typed is
 * `visibility: hidden`, so the lines wrap where they will end up and nothing
 * below moves. A screen reader gets the whole quote throughout (the typed and
 * untyped halves are hidden from it, a visually hidden copy is not). The
 * server HTML is the whole quote, so without JavaScript it simply shows.
 *
 * It does not type when it would only hide text someone may be reading: under
 * reduced motion, or when the quote is already on screen as the page loads.
 */
export function TypedQuote({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  // How many characters are showing; null is all of them, untouched.
  const [shown, setShown] = useState<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = el.getBoundingClientRect();
    if (box.top < window.innerHeight && box.bottom > 0) return;

    let frame = 0;
    setShown(0);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        const start = performance.now();
        const tick = (now: number) => {
          const count = Math.floor((now - start) / MS_PER_CHAR);
          if (count >= text.length) {
            setShown(null);
            return;
          }
          setShown(count);
          frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      },
      { threshold: IN_VIEW },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [text]);

  if (shown === null) return <span ref={ref}>{text}</span>;
  return (
    <span ref={ref}>
      <span aria-hidden="true">{text.slice(0, shown)}</span>
      <span aria-hidden="true" className="invisible">
        {text.slice(shown)}
      </span>
      <span className="sr-only">{text}</span>
    </span>
  );
}
