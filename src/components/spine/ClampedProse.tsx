"use client";

// Clamped body copy behind a "See more" disclosure — the one implementation of
// that control on the site. Extracted from `Standfirst`, which had it for the
// phone standfirst only (STAGE-0-NOTES §33), so the Charter body (4361:189634)
// and the standfirst share it instead of forking.
import clsx from "clsx";
import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/spine/Icon";
import { Prose } from "@/components/spine/Prose";

// Complete class strings, because Tailwind scans source text and never sees a
// name that was assembled at runtime. `body` clamps, `fade` fades its end,
// `room` makes space under it for the button, `button` hides the control
// outside the range the clamp applies to. Every
// clamp is `scripting:`-gated: the server HTML is clamped from the first paint
// where JavaScript runs, and full, with no button, where it does not — a clip
// behind a button that cannot open it hides the text from that reader for good
// (STAGE-0-NOTES §74).
//
// Each clamp is one line more than the lines it shows: the last line is the
// fade's clear line, under "See more" (globals.css `fade-clamp`, §178). The
// names and keys below stay the lines shown, as the boards count them.
//   phone-7    the standfirst: clamped on phones only (4361:190044)
//   always-9   a section body: clamped at every width. Nine lines of
//              Body/Large/Regular at 30px is the board's 270px "Focus body".
const CLAMP = {
  "phone-7": {
    body: "scripting:max-tablet:line-clamp-[8]",
    fade: "scripting:max-tablet:fade-clamp",
    room: "scripting:max-tablet:pb-2",
    button: "scripting:tablet:hidden",
  },
  "always-9": {
    body: "scripting:line-clamp-[10]",
    fade: "scripting:fade-clamp",
    room: "scripting:pb-2",
    button: "",
  },
} as const;

// A section body clamped at every width, by TEXT line count. Count the lines of
// copy the board shows, not its height ÷ line-height: the boards separate
// paragraphs with a blank 30px line, this component with a 16px margin, and
// `line-clamp` counts neither — History's 300px "Focus body" is nine lines of
// text, not ten (STAGE-0-NOTES §55). Same constraint as above: one complete
// class string per count, never `line-clamp-[${n}]`. Keyed by the lines
// shown; each clamps one more, the fade's clear line (above).
const LINES = {
  4: "scripting:line-clamp-[5]",
  6: "scripting:line-clamp-[7]",
  7: "scripting:line-clamp-[8]",
  8: "scripting:line-clamp-[9]",
  9: "scripting:line-clamp-[10]",
  10: "scripting:line-clamp-[11]",
  // The Senate's member list, with its profile cards below (§96).
  12: "scripting:line-clamp-[13]",
} as const;

export type ClampLines = keyof typeof LINES;

// Copy can rewrap inside a clamped box without the box changing size: the box
// is N lines tall whatever the copy does. A reader's own styles do exactly that
// — a text-spacing bookmarklet, an extension like Stylus (which injects outside
// <head>), a changed class — so every mounted clamp re-measures when a
// stylesheet or a style/class attribute changes anywhere in the document. One
// observer for all of them, at most one re-measure per frame (STAGE-0-NOTES
// §107). Observing the box's paragraphs instead does nothing in Chromium,
// which clamps their boxes too: 168px, the seven clamped lines, before and
// after a spacing change. A max-height clamp that leaves an inner box free
// was measured and rejected: it counts the paragraph gaps that line-clamp does
// not, changing 28 pages. (It also dropped line-clamp's ellipsis, then a loss;
// the fade has replaced the ellipsis since, §178.)
const remeasures = new Set<() => void>();
let watcher: MutationObserver | null = null;
let frame = 0;

const isStylesheet = (node: Node) =>
  node instanceof HTMLStyleElement || (node instanceof HTMLLinkElement && node.rel === "stylesheet");

function changesStyles(record: MutationRecord) {
  if (record.type === "attributes") return true; // filtered to style/class, and media/href/disabled
  if (record.type === "characterData") return record.target.parentNode instanceof HTMLStyleElement;
  return (
    record.target instanceof HTMLStyleElement ||
    [...record.addedNodes, ...record.removedNodes].some(isStylesheet)
  );
}

function onStyleChange(measure: () => void) {
  remeasures.add(measure);
  if (!watcher) {
    watcher = new MutationObserver((records) => {
      if (frame || !records.some(changesStyles)) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        for (const remeasure of remeasures) remeasure();
      });
    });
    watcher.observe(document.documentElement, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["style", "class", "media", "href", "disabled"],
    });
  }
  return () => {
    remeasures.delete(measure);
    if (remeasures.size) return;
    watcher?.disconnect();
    watcher = null;
    cancelAnimationFrame(frame);
    frame = 0;
  };
}
/** A named preset or a line count — everything `clamp` accepts. */
export type Clamp = keyof typeof CLAMP | ClampLines;

export function ClampedProse({
  text,
  clamp,
  seeMore,
  seeLess,
  reCollapse = true,
  className,
}: {
  /** Paragraphs separated by blank lines, as `Section.body` authors them. */
  text: string;
  /** A named preset, or a line count clamped at every width. */
  clamp: Clamp;
  seeMore: string;
  /** Only read when `reCollapse` is true. */
  seeLess?: string;
  /** False = one-way expand, the button unmounts once open. The standfirst's
   *  shipped behaviour, kept so /en/about is unchanged. */
  reCollapse?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  // Whether the clamp is hiding anything. A fixed line count fits short copy at
  // some widths — History's Origins is nine lines at 1440 and fewer at 768 —
  // and a "See more" that reveals nothing is a dead control. True until
  // measured, so the server HTML is the clamped-with-button state it always was.
  const [clips, setClips] = useState(true);
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const { body, fade, room, button } =
    typeof clamp === "number"
      ? { body: LINES[clamp], fade: "scripting:fade-clamp", room: "scripting:pb-2", button: "" }
      : CLAMP[clamp];
  useEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    // Clipped means more than half a line hidden: scrollHeight runs a few px
    // over clientHeight even when nothing is cut (measured 4px), and a real
    // clip hides at least one whole line.
    const measure = () => {
      const line = parseFloat(getComputedStyle(el).lineHeight) || 24;
      setClips(el.scrollHeight - el.clientHeight > line / 2);
    };
    // The box's own size covers a width change, and the panel's text size,
    // which changes its line height. fonts.ready covers the web font arriving
    // after the first measure; onStyleChange a reader's styles (above).
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    const unwatch = onStyleChange(measure);
    let live = true;
    document.fonts.ready.then(() => live && measure());
    return () => {
      live = false;
      observer.disconnect();
      unwatch();
    };
  }, [open]);
  const showButton = (reCollapse || !open) && (open || clips);
  // Closed and cutting something: the text fades and the button lies on its
  // clear last line. Copy that fits is drawn whole, unfaded, with no button.
  const faded = !open && clips;

  return (
    // 8px of room under the box when it fades, and the button at the bottom of
    // it: 8px under the clear line's foot, which centres its label on that
    // line (the button is 46px on a 32px line). Room, not overflow, so the
    // button never lies over whatever follows (§178).
    <div className={clsx("relative", faded && room)}>
      <div
        ref={ref}
        id={id}
        // Paragraph spacing is a margin, not a flex `gap`: `line-clamp` sets
        // `display: -webkit-box`, which drops the flex layout and with it any
        // gap, so a gap-spaced stack loses its rhythm the moment it clamps.
        className={clsx("[&>p+p]:mt-4", className, !open && body, faded && fade)}
      >
        <Prose text={text} />
      </div>
      {showButton && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((was) => !was)}
          // Hover: a pill of surface/raised behind it, the label to
          // text/primary and the glyph to icon/secondary, all colour (§160).
          // The pill's 12px of side padding is pulled back by `-ml-3`, so at
          // rest the glyph still lines up with the prose above. Closed, it
          // lies over the fade's clear last line (§178); open, "See less"
          // follows the text.
          className={clsx(
            "group -ml-3 hidden items-center gap-2 rounded-pill px-3 py-2 scripting:inline-flex font-primary text-body font-medium text-text-secondary transition-colors duration-150 ease-in-out hover:bg-surface-raised hover:text-text-primary",
            faded ? "absolute bottom-0 left-0" : "mt-4",
            button,
          )}
        >
          <Icon
            name={open ? "minus" : "plus"}
            className="size-4 shrink-0 text-icon-quaternary transition-colors duration-150 ease-in-out group-hover:text-icon-secondary"
          />
          {open ? seeLess : seeMore}
        </button>
      )}
    </div>
  );
}
