"use client";

import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import clsx from "clsx";
import { Tile } from "@/components/home/Tile";
import { Overline, TileHeading, type HeadingLevel } from "@/components/home/parts";
import { TileArrowRow } from "@/components/home/TileArrowRow";
import { TileImage } from "@/components/home/TileImage";
import { Cta } from "@/components/spine/Cta";
import { IconButton } from "@/components/spine/IconButton";
import type { MediaAsset } from "@/lib/content-model";
import { durationMs, easing, size } from "@/lib/system";

// The two-faced workshop card (Figma 257:12880, variants Default / Variant3 /
// Variant2). Three states, not two: the FRONT has a rest and a hover form, and
// the flip control turns it over to the BACK.
//
//   Default   rest      overline text/quaternary, title text/primary,
//                       closing rule border/subtle, no arrows
//   Variant3  hover     overline text/primary, title text/secondary, rule
//                       icon/tertiary, and an arrow row opens: the event link
//                       (arrow-up-right) left, the flip control right
//   Variant2  flipped   66px thumbnail beside title and date, the body copy,
//                       then "Event link" as a text CTA where the front drew an
//                       arrow — the same destination, named rather than implied
//
// This is the only home tile that ships JS. It is its own client component so
// that the other media cards stay server-rendered: `MediaCardTile` translates
// and hands plain strings over the boundary rather than a `t` function.
//
// The card TURNS OVER when the flip control is pressed (STAGE-0-NOTES §146): it
// rotates edge-on, the faces swap while it is edge-on and shows nothing, and it
// rotates back to face the viewer. Only one face is ever in the DOM, so the
// heading, the focus hand-off and the screen-reader view are what they were
// when the swap was instant. Under reduced motion it still is instant. A
// pointer resting on the card changes colour only; the turn answers a press,
// so CLAUDE.md's no-transform rule for hover states is not what governs it.
// The arrow row is TileArrowRow, shared with every linked tile (§152): the
// slot opens from nothing under `motion-safe:`, so reduced motion still gets
// the arrows, instantly (STAGE-0-NOTES §48).

// Each half of the turn: edge-on and back. 2 × flip-half (200ms), the second
// half easing out so the card settles rather than stops.
const HALF_TURN_MS = durationMs("flip-half");
const EASE_IN = easing("in");
const EASE_OUT = easing("out");
const DEPTH = size("turn-depth");

function halfTurn(card: HTMLElement, from: number, to: number, ease: string) {
  return card.animate(
    [
      { transform: `perspective(${DEPTH}) rotateY(${from}deg)` },
      { transform: `perspective(${DEPTH}) rotateY(${to}deg)` },
    ],
    { duration: HALF_TURN_MS, easing: ease, fill: "forwards" },
  );
}

export interface FlipMediaCardProps {
  media?: MediaAsset;
  overline?: string;
  title: string;
  date?: string;
  body: string;
  /** Both absent when the route gate withheld the event's page: the card still
   *  turns over, and neither face offers a link. */
  ctaLabel?: string;
  ctaHref?: string;
  ctaExternal?: boolean;
  /** Accessible names for the flip control in each direction. */
  showDetailsLabel: string;
  showCoverLabel: string;
  /** The title's level; 4 unless the page says otherwise (Home, §107). */
  headingLevel?: HeadingLevel;
}

export function FlipMediaCard({
  media,
  overline,
  title,
  date,
  body,
  ctaLabel,
  ctaHref,
  ctaExternal,
  showDetailsLabel,
  showCoverLabel,
  headingLevel = 4,
}: FlipMediaCardProps) {
  const [flipped, setFlipped] = useState(false);
  const faceId = useId();
  const flipRef = useRef<HTMLButtonElement>(null);
  const turnedByUser = useRef(false);
  const turning = useRef(false);

  // Each face renders its own copy of the flip control, so turning the card
  // unmounts the button that was just pressed and focus fell to <body>. Hand
  // it to the new face's control instead — only after a turn, never on mount.
  // On the front that control sits in the hover slot, and focus-within is what
  // opens the slot, so the focused button is never in a closed 0px box.
  useEffect(() => {
    if (turnedByUser.current) flipRef.current?.focus();
  }, [flipped]);

  function turnOver() {
    if (turning.current) return;
    turnedByUser.current = true;
    const tile = () => flipRef.current?.closest<HTMLElement>("[data-nid-tile]") ?? null;
    const card = tile();
    if (
      !card ||
      typeof card.animate !== "function" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setFlipped((v) => !v);
      return;
    }
    turning.current = true;
    // To the back one way, to the front the other, as a card in the hand.
    const way = flipped ? -1 : 1;
    // Raised while it turns: the near edge swells past the tile's box, and a
    // later tile in the grid would otherwise paint over it.
    card.classList.add("z-raised");
    const away = halfTurn(card, 0, 90 * way, EASE_IN);
    away.finished
      .then(() => {
        // Swap while edge-on, synchronously, so the second half starts on the
        // new face and the old one never shows at an angle on the way back.
        flushSync(() => setFlipped((v) => !v));
        const turned = tile() ?? card;
        const back = halfTurn(turned, -90 * way, 0, EASE_OUT);
        away.cancel();
        return back.finished.then(() => back.cancel());
      })
      .catch(() => {})
      .finally(() => {
        card.classList.remove("z-raised");
        turning.current = false;
      });
  }

  const flipButton = (
    <IconButton
      ref={flipRef}
      icon="arrow-arc-left"
      // icon/primary, not IconButton's pale quaternary default: the export
      // fills this glyph with the value text/primary resolves to, and the
      // quaternary ramp is near-invisible on the page surface.
      tone="primary"
      label={flipped ? showCoverLabel : showDetailsLabel}
      onClick={turnOver}
      expanded={flipped}
      controls={faceId}
    />
  );

  if (flipped) {
    return (
      <Tile as="article" surface="page" padding={false}>
        <div id={faceId} className="flex h-full flex-col">
          <div className="flex w-full shrink-0 items-center gap-2 pr-4">
            {media && (
              <TileImage
                media={media}
                className="relative size-tile-thumb-flip shrink-0"
                sizes="132px"
              />
            )}
            <div className="flex min-w-0 flex-1 flex-col justify-center pl-4 pr-4">
              <p className="font-primary text-h5 text-text-primary">{title}</p>
              {date && (
                <p className="font-primary text-micro text-text-primary">{date}</p>
              )}
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-2 py-6">
            <p className="min-h-0 flex-1 overflow-hidden px-6 font-primary text-label text-text-tertiary">
              {body}
            </p>
            <div
              className={clsx(
                "flex w-full items-center",
                ctaHref ? "justify-between" : "justify-end",
              )}
            >
              {ctaHref && ctaLabel && (
                <Cta
                  variant="uppercase"
                  icon="none"
                  label={ctaLabel}
                  href={ctaHref}
                  external={ctaExternal}
                  // border/subtle darkening to border/default on the CTA's OWN
                  // hover — the same rule RosterTile and ListTile draw, and both
                  // are border tokens, so this is a rule rather than a decorative
                  // accent. `min-h-control` is the export's 32px box.
                  className="min-h-control border-b-2 border-border-subtle px-2 py-1 hover:border-border-default"
                />
              )}
              {flipButton}
            </div>
          </div>
        </div>
      </Tile>
    );
  }

  return (
    <Tile as="article" surface="page" padding={false}>
      <div id={faceId} className="flex h-full w-full flex-col">
        {media && (
          <TileImage media={media} className="relative min-h-media-min w-full flex-1" />
        )}
        <div className="flex min-h-0 flex-1 flex-col">
          {overline && (
            <div className="pt-2">
              <Overline hoverDark>
                {overline}
              </Overline>
            </div>
          )}

          {/* The title and the arrow row are one group, centred between the
              overline and the rule (STAGE-0-NOTES §148, §153): at rest the
              row is closed and the title alone is centred; on hover it opens
              and the pair is. `min-h-0` all the way down, so a group taller
              than the room spills instead of growing the tile: a hover must
              never resize a tile in the grid. `my-auto`, not
              `justify-center`: auto margins stop at 0, so the spill goes
              down into the rule's empty 6px, where it meets only the button's
              padding, and never up against the overline. */}
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="my-auto">
              <div className="flex min-w-0 flex-col gap-0.5">
                <TileHeading level={headingLevel} className="font-primary text-h5 text-text-primary transition-colors group-hover/tile:text-text-secondary">
                  {title}
                </TileHeading>
                {date && (
                  <p className="font-primary text-label text-text-tertiary">{date}</p>
                )}
              </div>
              {/* The workshop's page left, the flip control right. Every
                  linked tile's row is this one component (§152); here the
                  arrow is the front face's only link, so it carries the name.
                  A keyboard reaches the flip control before any pointer does,
                  and focus opens the row as hover does. */}
              <TileArrowRow href={ctaHref} label={ctaLabel} external={ctaExternal}>
                {flipButton}
              </TileArrowRow>
            </div>
          </div>

          <span
            aria-hidden="true"
            className="block h-rule-row border-b-2 border-border-subtle transition-colors group-hover/tile:border-icon-tertiary"
          />
        </div>
      </div>
    </Tile>
  );
}
