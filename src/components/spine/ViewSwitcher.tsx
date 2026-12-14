"use client";

// The faculty directory's view switcher (the board's Call-to-actions button and
// its Faculty Menu, STAGE-0-NOTES §82): the current view's name over a caret,
// opening the list of views. A native <details>, so it works with JavaScript
// off — the summary toggles, every view is a plain link — as "See more" does
// (§74). JavaScript only adds what <details> lacks: Escape closes it and
// returns focus to the summary, a click outside or on a view closes it, the
// other views are prefetched on intent, and a pending view shows in the summary
// (§159).
import clsx from "clsx";
import { useLinkStatus } from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/spine/Icon";
import { Link, useRouter } from "@/i18n/navigation";

export interface SwitcherView {
  label: string;
  href: string;
  current: boolean;
}

/** Reports its link's pending state up: `useLinkStatus` only works inside the
 *  `<Link>`, but the feedback belongs in the summary, outside it. */
function PendingReport({
  href,
  onChange,
}: {
  href: string;
  onChange: (href: string, pending: boolean) => void;
}) {
  const { pending } = useLinkStatus();
  useEffect(() => onChange(href, pending), [href, pending, onChange]);
  return null;
}

export function ViewSwitcher({ label, views }: { label: string; views: SwitcherView[] }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const router = useRouter();
  const prefetched = useRef(new Set<string>());
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const pendingView = views.find((v) => v.href === pendingHref);
  const shown = pendingView ?? views.find((v) => v.current);

  // The views sit in a closed <details>, which has no box, so <Link>'s viewport
  // prefetch cannot see them until it opens: by the click it may not have
  // landed. Prefetch every other view on the first sign of intent instead —
  // pointer or focus on the summary, or the panel opening — through
  // next-intl's router, so the href keeps the locale. Once per view per page.
  const prefetch = useCallback(() => {
    for (const view of views) {
      if (view.current || prefetched.current.has(view.href)) continue;
      prefetched.current.add(view.href);
      router.prefetch(view.href);
    }
  }, [router, views]);

  const onPending = useCallback((href: string, pending: boolean) => {
    setPendingHref((cur) => (pending ? href : cur === href ? null : cur));
  }, []);

  const close = useCallback((focus: boolean) => {
    const details = ref.current;
    if (!details?.open) return;
    details.open = false;
    if (focus) details.querySelector("summary")?.focus();
  }, []);

  useEffect(() => {
    const details = ref.current;
    if (!details) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close(true);
    };
    const onPointer = (e: PointerEvent) => {
      if (!details.contains(e.target as Node)) close(false);
    };
    details.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      details.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [close]);

  return (
    <details
      ref={ref}
      className="relative"
      aria-busy={pendingView ? true : undefined}
      onToggle={(e) => {
        if (e.currentTarget.open) prefetch();
      }}
    >
      {/* The Call-to-actions row (Cta's primary box: Heading/5, the rule
          below), naming the current view, or the one being opened. The
          visually hidden prefix makes the button read "View faculty by:
          Discipline". */}
      <summary
        onPointerEnter={prefetch}
        onFocus={prefetch}
        className={clsx(
          "flex w-full cursor-pointer list-none items-center gap-2 border-b-2 border-border-subtle pt-2 pb-1.5",
          "font-primary text-h5 text-text-secondary transition-colors duration-150 ease-in-out",
          "hover:border-border-default hover:text-text-primary [&::-webkit-details-marker]:hidden",
        )}
      >
        <span className="flex-1">
          <span className="sr-only">{label}: </span>
          {shown?.label}
        </span>
        {/* Pending: always in the row, so showing it moves nothing; opacity
            only, and the pulse only where motion is allowed (CLAUDE.md "Icons
            and motion"). With the view prefetched it rarely shows at all. */}
        <span
          aria-hidden="true"
          className={clsx(
            "size-2 shrink-0 bg-accent-primary",
            pendingView ? "opacity-100 motion-safe:animate-pulse" : "opacity-0",
          )}
        />
        {/* The board's CaretDown, open or closed: no transform (CLAUDE.md). */}
        <Icon name="caret-down" className="size-6 shrink-0 text-icon-quaternary" />
      </summary>
      {/* Over the content, not in flow: opening it moves nothing on the page. */}
      <ul className="absolute inset-x-0 top-full z-10 mt-2 flex flex-col border border-border-subtle bg-surface-raised">
        {views.map((view) => (
          <li key={view.href}>
            <Link
              href={view.href}
              aria-current={view.current ? "page" : undefined}
              onClick={() => close(true)}
              className={clsx(
                "block px-4 py-3 font-primary text-h6 no-underline transition-colors duration-150 ease-in-out",
                view.current ? "text-text-primary" : "text-text-secondary hover:text-text-primary",
              )}
            >
              {view.label}
              <PendingReport href={view.href} onChange={onPending} />
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
