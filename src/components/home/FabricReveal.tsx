"use client";

import { useEffect } from "react";

/**
 * The home page's motifs weave in on the first visit of a session, as if a cloth
 * were being woven over the page (STAGE-0-NOTES §117).
 *
 * THEME_SCRIPT marks <html data-fabric="pending"> before first paint, which
 * clips every motif shut (globals.css). This times each piece by where it sits
 * in the viewport, top to bottom, then a little left to right, as a weft runs,
 * and starts the weave. Each motif unit then fills row by row and each brand
 * strip unrolls left to right. Text and photographs are never held back.
 *
 * If this never runs, the pending rule opens everything after a short wait on
 * its own, so a failed script can only delay the motifs, never hide them.
 */
const TARGETS = [
  ".nid-field-motif .nid-pattern-unit",
  "g.nid-field-motif > use",
  "use.nid-field-motif",
  "rect.nid-field-motif",
].join(",");

// Seconds. The sweep down the viewport, its lean across it, and one piece's own weave.
const DOWN = 1.1;
const ACROSS = 0.35;
const WEAVE = 0.45;

export function FabricReveal() {
  useEffect(() => {
    const root = document.documentElement;
    if (root.getAttribute("data-fabric") !== "pending") return;

    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    let last = 0;
    for (const el of document.querySelectorAll<SVGElement>(TARGETS)) {
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      const down = Math.min(Math.max(r.top / vh, 0), 1);
      const across = Math.min(Math.max(r.left / vw, 0), 1);
      const delay = down * DOWN + across * ACROSS;
      el.style.setProperty("--nid-weave-delay", `${delay.toFixed(3)}s`);
      last = Math.max(last, delay);
    }

    root.style.setProperty("--nid-weave-duration", `${WEAVE}s`);
    root.setAttribute("data-fabric", "weaving");
    try {
      sessionStorage.setItem("nid-fabric", "1");
    } catch {
      // private mode: the weave simply plays again next time
    }

    // Not cleared on unmount: the weave is the document's, not this
    // component's, and a cleared timer (React runs effects twice in
    // development) would leave the page in "weaving" for good.
    window.setTimeout(() => {
      root.removeAttribute("data-fabric");
      root.style.removeProperty("--nid-weave-duration");
    }, (last + WEAVE) * 1000 + 150);
  }, []);

  return null;
}
