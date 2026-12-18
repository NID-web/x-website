"use client";

import { useEffect, useRef, useState } from "react";
import { rgbToHex } from "./ColorChip";
import { SYSTEM } from "./tokens";

// One step of a ramp, read back from the page: what the browser resolved for
// the current theme, so a missing primitive reads UNRESOLVED, not a stale hex.
function Step({ ramp, step }: { ramp: string; step: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [hex, setHex] = useState<string | null | "pending">("pending");

  useEffect(() => {
    if (ref.current) setHex(rgbToHex(getComputedStyle(ref.current).backgroundColor));
  }, []);

  return (
    <div className="flex min-w-0 flex-col gap-1" data-nid-primitive={`${ramp}/${step}`}>
      <div
        ref={ref}
        aria-hidden="true"
        className={`bg-${ramp}-${step} h-chip w-full border border-border-faint`}
      />
      <span className="font-body text-micro text-text-tertiary">{step}</span>
      <span className="truncate font-body text-micro text-text-quaternary">
        {hex === "pending" ? "…" : (hex ?? "UNRESOLVED")}
      </span>
    </div>
  );
}

export function Primitives() {
  const { ramps, steps } = SYSTEM.colour;
  return (
    <div className="flex flex-col gap-6">
      <p className="font-body text-caption text-text-tertiary">
        Layer 1. Every colour the site uses, as a 13-step ramp. The five theme ramps follow the
        theme picked above; neutral is the same in every theme. Components never name these
        (design/SYSTEM.md §1.1).
      </p>
      {ramps.map((ramp) => (
        <div key={ramp} className="flex flex-col gap-2">
          <h3 className="font-primary text-h6 text-text-primary capitalize">{ramp}</h3>
          <div className="grid grid-cols-4 gap-2 tablet:grid-cols-7 laptop:grid-cols-13">
            {steps.map((step) => (
              <Step key={step} ramp={ramp} step={step} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function Alpha() {
  return (
    <div className="flex flex-col gap-4">
      <p className="font-body text-caption text-text-tertiary">
        The only opacities, for opacity-N and a colour&apos;s /N (design/SYSTEM.md §1.4). 1 is the
        header&apos;s wash.
      </p>
      <div className="grid grid-cols-4 gap-2 tablet:grid-cols-6 laptop:grid-cols-12">
        {SYSTEM.colour.alpha.map((a) => (
          <div key={a} className="flex flex-col gap-1">
            <div className="h-chip border border-border-faint">
              <div className={`opacity-${a} size-full bg-text-primary`} />
            </div>
            <span className="font-body text-micro text-text-tertiary">{a}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
