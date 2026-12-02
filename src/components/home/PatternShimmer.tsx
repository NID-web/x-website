"use client";

import { useEffect } from "react";

/**
 * Global document event listener that keeps a hovered pattern unit's run going
 * to its end: the craft units' shimmer, and the stream motifs' shuffle (§121).
 */

const RUNNING = "nid-pattern-unit--running";
const UNIT = ".nid-pattern-unit";
const FRAME = ".nid-pattern-frame";
const NAME = "nid-pattern-shimmer";
const MOTIF = ".nid-field-motif";

export function PatternShimmer() {
  useEffect(() => {
    const start = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const unit = target.closest(UNIT);
      if (!unit || unit.classList.contains(RUNNING)) return;
      unit.classList.add(RUNNING);
      // A stream motif unit's shuffle runs inside its <use>s' shadow trees, and
      // animationend from there is not something to rely on, so it ends on a timer
      // (--nid-shuffle-total, globals.css; STAGE-0-NOTES §121).
      if (unit.closest(MOTIF)) {
        const total = parseFloat(getComputedStyle(unit).getPropertyValue("--nid-shuffle-total")) || 2300;
        window.setTimeout(() => unit.classList.remove(RUNNING), total);
      }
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
    document.addEventListener("animationend", finish);
    return () => {
      document.removeEventListener("pointerover", start);
      document.removeEventListener("animationend", finish);
    };
  }, []);

  return null;
}
