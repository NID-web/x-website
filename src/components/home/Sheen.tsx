"use client";

import { useEffect, useRef, useState } from "react";

// How much of the disc must be on screen before the light crosses it.
const IN_VIEW = 0.6;

/**
 * A soft band of light that crosses its parent once, the first time most of it
 * is on screen: at load if it is already there, else when the page is
 * scrolled to it (STAGE-0-NOTES §172). The parent must be `relative isolate`;
 * the band sits under its content, so text never washes out, and takes the
 * parent's border radius. Drawn by `.nid-sheen` in globals.css.
 *
 * Never under reduced motion: the attribute that starts it is not set, and the
 * CSS that animates it is gated as well.
 */
export function Sheen() {
  const ref = useRef<HTMLSpanElement>(null);
  const [run, setRun] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        setRun(true);
      },
      { threshold: IN_VIEW },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return <span ref={ref} aria-hidden="true" className="nid-sheen" data-run={run ? "" : undefined} />;
}
