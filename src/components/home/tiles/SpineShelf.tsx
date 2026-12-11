"use client";

import { useEffect, useState } from "react";
import type { SpineBook } from "@/lib/home-content";
import { pickRandom } from "@/lib/random-pick";

/**
 * The KMC tile's shelf: `count` spines from `books`, a new random set on every
 * page load (STAGE-0-NOTES §134). The pick is made here, in the browser,
 * because the server's page is prerendered and refreshed by ISR (§133): a
 * random pick there would be the same for every visitor until the next refresh.
 *
 * The server HTML holds the first `count` books, so the shelf works without
 * JavaScript and hydration matches; the random set replaces it after mount.
 * Until then the titles are transparent, only under `scripting:` (a browser
 * with scripting off shows the first set at once), so the first set never
 * flashes before the random one; the picked titles fade in (`nid-spine-in`,
 * an animation because most of them are new elements, which a transition
 * would not fade), at once under reduced motion. If this never runs,
 * `nid-spine-failsafe` shows the titles after a short wait, as the fabric's
 * pending rule does: a failed script delays them, never hides them. Both
 * keyframes are in globals.css. Only the titles go transparent: the spines and
 * their hairlines render throughout, so nothing moves.
 *
 * With no more books than `count` there is nothing to choose: no pick, nothing
 * hidden, the server's order stands (the static shelf).
 */
export function SpineShelf({ books, count }: { books: SpineBook[]; count: number }) {
  const choosing = books.length > count;
  // null until the browser has picked: the server's first `count` show.
  const [picked, setPicked] = useState<SpineBook[] | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the pick must differ from the server HTML, so it can only happen after hydration
    if (choosing) setPicked(pickRandom(books, count));
  }, [books, count, choosing]);

  const shown = picked ?? books.slice(0, count);
  const reveal = !choosing
    ? ""
    : picked
      ? "motion-safe:animate-[nid-spine-in_300ms_ease-out]"
      : "scripting:animate-[nid-spine-failsafe_0s_3s_forwards] scripting:opacity-0";

  return (
    // No gap between spines: each carries its own left hairline, so a gap
    // would double the gutter the rules are meant to be.
    <div className="flex flex-1 items-stretch overflow-hidden">
      {shown.map((book) => (
        // Each spine lights on its OWN hover — surface/raised behind it and the
        // title stepping quaternary -> secondary (the board's Book Default vs
        // Variant2). Per-spine, not per-tile, so `group/spine` rather than the
        // tile's `group/tile`.
        <span
          key={book.slug}
          className="group/spine flex w-[calc(28px*var(--nid-tile-scale))] shrink-0 flex-col items-center border-l border-border-subtle pt-1 transition-colors duration-150 ease-in-out hover:bg-surface-raised"
        >
          <span
            className={`min-h-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap font-primary text-micro text-text-quaternary transition-colors duration-150 ease-in-out group-hover/spine:text-text-secondary [writing-mode:vertical-rl] ${reveal}`}
          >
            {book.title}
          </span>
        </span>
      ))}
    </div>
  );
}
