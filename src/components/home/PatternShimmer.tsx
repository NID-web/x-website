"use client";

import { useEffect } from "react";
import { durationS } from "@/lib/system";

/**
 * Global document event listener that keeps a hovered pattern unit's run going
 * to its end: the craft units' shimmer, and the stream motifs' shuffle (§122).
 */

const RUNNING = "nid-pattern-unit--running";
const UNIT = ".nid-pattern-unit";
const FRAME = ".nid-pattern-frame";
const NAME = "nid-pattern-shimmer";
const MOTIF = ".nid-field-motif";

// Seconds the outer ring starts after the centre: two ring steps (.nid-mr2 in
// globals.css).
const RING_LAG = 2 * durationS("ring-step");
const LOOP = durationS("shuffle-loop");

interface Run {
  start: number;
  timer: number;
  ending: boolean;
}

const seconds = (unit: Element, name: string, fallback: number) => {
  const value = getComputedStyle(unit).getPropertyValue(name).trim();
  const n = parseFloat(value);
  if (Number.isNaN(n)) return fallback;
  return value.endsWith("ms") ? n / 1000 : n;
};

export function PatternShimmer() {
  useEffect(() => {
    // A stream motif unit's shuffle runs inside its <use>'s shadow tree, and
    // animationend from there is not something to rely on, so its run is
    // timed here (globals.css, the motifs' shuffle; STAGE-0-NOTES §122).
    const runs = new WeakMap<Element, Run>();

    const stop = (unit: HTMLElement | SVGElement) => {
      unit.classList.remove(RUNNING);
      unit.style.removeProperty("--nid-shuffle-count");
      runs.delete(unit);
    };

    const start = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const unit = target.closest<HTMLElement | SVGElement>(UNIT);
      if (!unit || unit.classList.contains(RUNNING)) return;
      unit.classList.add(RUNNING);
      if (!unit.closest(MOTIF)) return;
      const loop = seconds(unit, "--nid-shuffle-loop", LOOP);
      const count = seconds(unit, "--nid-shuffle-count", 30);
      runs.set(unit, {
        start: performance.now(),
        timer: window.setTimeout(() => stop(unit), (RING_LAG + loop * count) * 1000 + 50),
        ending: false,
      });
    };

    // The pointer left: every square finishes the loop it is on and stops at
    // home. A running animation takes a lowered iteration count live.
    const leave = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const unit = target.closest<HTMLElement | SVGElement>(UNIT);
      if (!unit) return;
      if (event.relatedTarget instanceof Node && unit.contains(event.relatedTarget)) return;
      const run = runs.get(unit);
      if (!run || run.ending) return;
      const loop = seconds(unit, "--nid-shuffle-loop", LOOP);
      const count = seconds(unit, "--nid-shuffle-count", 30);
      const elapsed = (performance.now() - run.start) / 1000;
      const loops = Math.min(count, Math.floor(elapsed / loop) + 1);
      unit.style.setProperty("--nid-shuffle-count", String(loops));
      window.clearTimeout(run.timer);
      run.ending = true;
      run.timer = window.setTimeout(() => stop(unit), Math.max(0, RING_LAG + loops * loop - elapsed) * 1000 + 50);
    };

    const finish = (event: AnimationEvent) => {
      if (event.animationName !== NAME) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const unit = target.closest(UNIT);
      if (!unit) return;
      if (target === unit.querySelector(FRAME)) unit.classList.remove(RUNNING);
    };

    document.addEventListener("pointerover", start);
    document.addEventListener("pointerout", leave);
    document.addEventListener("animationend", finish);
    return () => {
      document.removeEventListener("pointerover", start);
      document.removeEventListener("pointerout", leave);
      document.removeEventListener("animationend", finish);
    };
  }, []);

  return null;
}
