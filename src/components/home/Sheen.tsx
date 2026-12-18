"use client";

import { useEffect, useRef, useState } from "react";
import { durationMs } from "@/lib/system";

// How much of the disc must be on screen before the light crosses it.
const IN_VIEW = 0.6;

// After the crossing, on a device that reports its tilt (STAGE-0-NOTES §203):
// degrees of tilt from the resting angle that carry the band from the disc's
// centre to off its edge.
const TRAVEL = 24;
// The band is unlit below QUIET degrees of tilt and as strong as the crossing by FULL.
const QUIET = 2;
const FULL = 10;
// The resting angle follows the way the phone is held, with this time constant:
// held still at any angle the light fades, so it never parks behind the text.
const SETTLE_MS = durationMs("sheen-settle");
// A reading this far from the resting angle is a jump (the phone flipped, or
// held upright, where the browser's angles wrap), not a tilt: start again there.
const JUMP = 45;
// The band eases toward each reading with this time constant, smoothing sensor noise.
const FOLLOW_MS = durationMs("sheen-follow");

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function smoothstep(from: number, to: number, v: number) {
  const t = clamp((v - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * A soft band of light that crosses its parent once, the first time most of it
 * is on screen: at load if it is already there, else when the page is
 * scrolled to it (STAGE-0-NOTES §172). After that, on a device that reports
 * its tilt, the band follows it (§203). The parent must be `relative isolate`;
 * the band sits under its content, so text never washes out, and takes the
 * parent's border radius. Drawn by `.nid-sheen` in globals.css.
 *
 * Never under reduced motion: the attributes that start it are not set, and
 * the CSS that moves it is gated as well.
 */
export function Sheen() {
  const ref = useRef<HTMLSpanElement>(null);
  const [run, setRun] = useState(false);
  const [swept, setSwept] = useState(false);
  const [tilt, setTilt] = useState(false);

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

  // Tilt. Listens only while the disc is on screen. A device with no sensor
  // never sends a reading with angles in it, and iOS sends none until the
  // visitor grants motion access, which this deliberately does not ask for (a
  // system prompt for a decorative shine, §203): on both the band stays parked
  // where the crossing left it.
  useEffect(() => {
    const el = ref.current;
    if (!el || !swept || typeof DeviceOrientationEvent === "undefined") return;
    if (typeof IntersectionObserver === "undefined") return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

    let angle: number | null = null; // the latest reading
    let rest: number | null = null; // the angle the phone is being held at
    let x = 0;
    let glow = 0;
    let frame = 0;
    let last = 0;
    let reading = false;

    const write = () => {
      el.style.setProperty("--nid-sheen-x", x.toFixed(4));
      el.style.setProperty("--nid-sheen-glow", glow.toFixed(3));
    };

    // The easing runs per frame, not per reading: a phone held still may stop
    // sending readings, and the light must still fade. The loop ends once the
    // band is unlit and the next reading starts it again.
    const step = (now: number) => {
      frame = 0;
      if (angle === null || rest === null) return;
      const dt = last ? Math.min(100, now - last) : 16;
      last = now;
      rest += (angle - rest) * (1 - Math.exp(-dt / SETTLE_MS));
      const d = angle - rest;
      const k = 1 - Math.exp(-dt / FOLLOW_MS);
      x += (clamp(d / TRAVEL, -1, 1) - x) * k;
      glow += (smoothstep(QUIET, FULL, Math.abs(d)) - glow) * k;
      write();
      if (Math.abs(d) < 0.05 && glow < 0.002) {
        last = 0;
        return;
      }
      frame = requestAnimationFrame(step);
    };

    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null || motion.matches) return;
      if (!reading) {
        reading = true;
        setTilt(true);
      }
      // Left–right tilt counts fully, toward–away half: either moves the light.
      // In landscape the browser's two angles trade places on the screen.
      const turned = Math.abs(window.screen.orientation?.angle ?? 0) % 180 === 90;
      const across = turned ? e.beta : e.gamma;
      const along = turned ? e.gamma : e.beta;
      angle = across + 0.5 * along;
      if (rest === null || Math.abs(angle - rest) > JUMP) rest = angle;
      if (!frame) frame = requestAnimationFrame(step);
    };

    const stop = () => {
      window.removeEventListener("deviceorientation", onTilt);
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
      angle = null;
      rest = null;
      x = 0;
      glow = 0;
      write();
    };

    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) window.addEventListener("deviceorientation", onTilt);
      else stop();
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      stop();
    };
  }, [swept]);

  return (
    <span
      ref={ref}
      aria-hidden="true"
      className="nid-sheen"
      data-run={run ? "" : undefined}
      data-tilt={tilt ? "" : undefined}
      onAnimationEnd={() => setSwept(true)}
    />
  );
}
