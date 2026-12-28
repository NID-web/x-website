"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import clsx from "clsx";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { Icon } from "@/components/spine/Icon";
import { IconButton } from "@/components/spine/IconButton";
import { MAIN_ID } from "@/components/spine/Main";
import { PageGrid } from "@/components/layout/PageGrid";
import { GridItem } from "@/components/layout/GridItem";
import { silenceOutside } from "@/components/header/silence-outside";
import { QUERY_MAX, QUERY_MIN, SEARCH_TYPES, type SearchAnswer, type SearchHit, type SearchType } from "@/lib/search-types";

/**
 * The header in search mode (Aditya's "Search — prototype"): the search bar
 * slides in from the right over the whole header, and the search screen covers
 * the page beneath. × and Esc leave search and return focus to the header's
 * search button; following a result sends focus to the new page's <main>, as
 * the menu does. Results come from /api/search after each pause in typing.
 *
 * A sibling of <header>, like MainMenu: the scrolled header's backdrop-filter
 * would anchor a fixed descendant to the header band. Stays mounted so the bar
 * can slide out as well as in.
 */

type Tab = "all" | SearchType;
type Status = "idle" | "loading" | "done" | "error";

/** After this pause in typing a query is sent; about three requests a search. */
const DEBOUNCE_MS = 250;

/** The words of a query, as the backend splits them (punctuation is a space). */
const wordsOf = (query: string) => query.toLowerCase().split(/[\s.,\-/&()|·]+/u).filter(Boolean);
const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** `text` with each query word that starts a word set in `markClass` (the
 *  design's Futura Heavy, text/primary): the backend matches word starts, so
 *  those are the letters that matched. */
function highlight(text: string, words: string[], markClass: string): ReactNode {
  if (!words.length) return text;
  const pattern = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${words.map(escape).join("|")})`, "giu");
  const out: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index;
    if (start > last) out.push(text.slice(last, start));
    out.push(
      <mark key={start} className={clsx("bg-transparent text-text-primary", markClass)}>
        {match[0]}
      </mark>,
    );
    last = start + match[0].length;
  }
  if (!out.length) return text;
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function SearchOverlay({
  id,
  open,
  onClose,
  returnFocusTo,
}: {
  id: string;
  open: boolean;
  onClose: () => void;
  /** The header's search button: focus goes back to it when search closes. */
  returnFocusTo: RefObject<HTMLButtonElement | null>;
}) {
  const t = useTranslations("Search");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const ids = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  // Answers by query for the visit, so deleting back to a query shows it at
  // once; the query whose request failed; the last query answered, shown
  // (dimmed) while the next one loads.
  const [answers, setAnswers] = useState<Record<string, SearchAnswer>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [lastKey, setLastKey] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  // False only when a result closed search: the page is changing, and focus
  // belongs to the new page, not to the search button of the one being left.
  const restoreFocus = useRef(true);
  const focusNextMain = useRef(false);

  // Every visit starts empty.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setQuery("");
      setTab("all");
      setLastKey(null);
    }
  }

  // Modal while open: the rest of the page inert, its scrolling locked, Esc
  // closes, focus in the field.
  useEffect(() => {
    if (!open) return;
    restoreFocus.current = true;
    focusNextMain.current = false;
    const toggle = returnFocusTo.current;
    inputRef.current?.focus();
    const unsilence = silenceOutside(rootRef.current);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      unsilence();
      if (restoreFocus.current) toggle?.focus();
      else document.getElementById(MAIN_ID)?.focus({ preventScroll: true });
    };
  }, [open, onClose, returnFocusTo]);

  useEffect(() => {
    if (!focusNextMain.current) return;
    focusNextMain.current = false;
    document.getElementById(MAIN_ID)?.focus({ preventScroll: true });
  }, [pathname]);

  // Ask after each pause in typing; a newer query cancels the one in flight.
  const trimmed = query.trim().replace(/\s+/g, " ");
  const key = trimmed.length >= QUERY_MIN ? `${locale}\n${trimmed.toLowerCase()}` : null;
  const known = key ? answers[key] : undefined;
  useEffect(() => {
    if (!open || !key || known) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?${new URLSearchParams({ q: trimmed, lang: locale })}`, { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const answer = (await res.json()) as SearchAnswer;
        setAnswers((all) => ({ ...all, [key]: answer }));
        setLastKey(key);
      } catch {
        if (!controller.signal.aborted) setFailed(key);
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, key, known, trimmed, locale]);

  const status: Status = !key ? "idle" : known ? "done" : failed === key ? "error" : "loading";
  const answer = known ?? (status === "loading" && lastKey ? answers[lastKey] : undefined);
  const shown = answer ? (tab === "all" ? answer.items : answer.items.filter((i) => i.type === tab)) : [];
  const words = wordsOf(trimmed);
  const tabs: Tab[] = ["all", ...SEARCH_TYPES];
  const tabId = (key: Tab) => `${ids}-tab-${key}`;
  const panelId = `${ids}-panel`;

  const follow = () => {
    restoreFocus.current = false;
    focusNextMain.current = true;
    onClose();
  };

  // Enter opens the first linked result of the tab shown, but only once the
  // answer is this query's: while the next one loads, the list on screen is
  // the previous query's, and Enter opened its first result.
  const submit = () => {
    if (!known) return;
    const first = shown.find((hit) => hit.href);
    if (!first?.href) return;
    follow();
    router.push(first.href);
  };

  // The tabs as one stop: arrows move between them (ARIA tabs pattern).
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next =
      e.key === "ArrowRight" ? (index + 1) % tabs.length
      : e.key === "ArrowLeft" ? (index - 1 + tabs.length) % tabs.length
      : e.key === "Home" ? 0
      : e.key === "End" ? tabs.length - 1
      : -1;
    if (next < 0) return;
    e.preventDefault();
    setTab(tabs[next]!);
    tabRefs.current[next]?.focus();
  };

  return (
    <div
      ref={rootRef}
      id={id}
      role="dialog"
      aria-modal="true"
      aria-label={t("dialog")}
      className={clsx("fixed inset-0 z-overlay flex flex-col", !open && "pointer-events-none")}
      inert={!open}
    >
      {/* The bar takes the header's place, sliding in from the right where the
          search button is. */}
      <div
        className={clsx(
          "flex h-header shrink-0 items-center gap-3 bg-surface-page px-4 tablet:px-6",
          "border-b-2 border-border-subtle focus-within:border-accent-primary",
          "transition-[translate,border-color] duration-medium ease-out motion-reduce:transition-none",
          open ? "translate-x-0" : "translate-x-full",
        )}
      >
        <form
          role="search"
          className="flex min-w-0 flex-1 items-center gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Icon name="search" className="size-icon-sm shrink-0 text-icon-primary" />
          <span className="relative flex min-w-0 flex-1">
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              maxLength={QUERY_MAX}
              aria-label={t("dialog")}
              aria-controls={panelId}
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="search"
              placeholder={t("placeholderShort")}
              className={clsx(
                // The 2px rule under the bar is the focus indicator.
                "min-w-0 flex-1 bg-transparent font-primary text-h5-medium text-text-primary outline-none",
                "placeholder:text-text-quaternary tablet:placeholder:text-transparent",
                "[&::-webkit-search-cancel-button]:appearance-none",
              )}
            />
            {/* The design's long placeholder from tablet up, the short one
                below it: a placeholder attribute has no breakpoint, so the
                long one is drawn over the empty field. */}
            {!query && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 hidden items-center truncate font-primary text-h5-medium text-text-quaternary tablet:flex"
              >
                {t("placeholder")}
              </span>
            )}
          </span>
        </form>
        <IconButton icon="close" label={t("close")} size="header" tone="primary" onClick={onClose} />
      </div>

      <div
        className={clsx(
          "min-h-0 flex-1 overflow-y-auto bg-surface-page pb-8",
          "transition-opacity duration-medium ease-out motion-reduce:transition-none",
          open ? "opacity-100" : "opacity-0",
        )}
      >
        <PageGrid>
          <GridItem span={2} start={2}>
            <div
              role="tablist"
              aria-label={t("tabs")}
              className="flex gap-6 overflow-x-auto border-b border-border-subtle"
            >
              {tabs.map((key, index) => {
                const selected = tab === key;
                const count = answer?.counts[key];
                return (
                  <button
                    key={key}
                    ref={(el) => {
                      tabRefs.current[index] = el;
                    }}
                    type="button"
                    role="tab"
                    id={tabId(key)}
                    aria-selected={selected}
                    aria-controls={panelId}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => setTab(key)}
                    onKeyDown={(e) => onTabKey(e, index)}
                    className={clsx(
                      "flex shrink-0 items-baseline gap-1 whitespace-nowrap border-b-2 py-3",
                      "font-primary text-label-demi text-text-primary transition-colors",
                      selected ? "border-accent-primary" : "border-transparent hover:border-border-subtle",
                      // Inside the tab: the tablist scrolls sideways, and its
                      // overflow cut off a ring drawn outside.
                      "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-border-strong",
                    )}
                  >
                    {t(key)}
                    {count !== undefined && <span className="text-micro text-text-tertiary">{count}</span>}
                  </button>
                );
              })}
            </div>

            <div
              id={panelId}
              role="tabpanel"
              aria-labelledby={tabId(tab)}
              aria-busy={status === "loading"}
            >
              <p className="sr-only" aria-live="polite" aria-atomic="true">
                {known ? t("count", { count: known.counts.all }) : status === "error" ? t("error") : ""}
              </p>

              {status === "error" && <p className="py-4 font-primary text-label text-text-tertiary">{t("error")}</p>}

              {status === "loading" && !answer && (
                <p className="py-4 font-primary text-label text-text-tertiary">{t("searching")}</p>
              )}

              {known && known.counts.all === 0 && (
                <div className="py-4 font-primary">
                  <p className="text-label text-text-primary">{t("none", { query: trimmed })}</p>
                  <p className="text-label text-text-tertiary">{t("noneHint")}</p>
                </div>
              )}

              {known && known.counts.all > 0 && shown.length === 0 && (
                <p className="py-4 font-primary text-label text-text-tertiary">
                  {t("noneInTab", { type: t(tab).toLocaleLowerCase(locale), query: trimmed })}
                </p>
              )}

              {shown.length > 0 && (
                <ul className={clsx(status === "loading" && "opacity-60")}>
                  {shown.map((hit) => (
                    <Result key={`${hit.type}:${hit.slug}`} hit={hit} words={words} onFollow={follow} />
                  ))}
                </ul>
              )}
            </div>
          </GridItem>
        </PageGrid>
      </div>
    </div>
  );
}

/** One row: the name, then the second line. The whole row is the link, and
 *  hover darkens the name; a record with no built page is the same row,
 *  unlinked. No images, icons or arrows (the design's Search Result). */
function Result({ hit, words, onFollow }: { hit: SearchHit; words: string[]; onFollow: () => void }) {
  const body = (
    <>
      <span
        className={clsx(
          "block font-primary text-h5-medium transition-colors",
          hit.href ? "text-text-secondary group-hover:text-text-primary" : "text-text-secondary",
        )}
      >
        {highlight(hit.title, words, "text-h5")}
      </span>
      <span className="block font-primary text-label text-text-tertiary">{highlight(hit.meta, words, "text-label-heavy")}</span>
    </>
  );
  return (
    <li className="border-b border-border-subtle">
      {hit.href ? (
        <Link
          href={hit.href}
          prefetch={false}
          onClick={onFollow}
          className="group block py-3 no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-strong"
        >
          {body}
        </Link>
      ) : (
        <div className="py-3">{body}</div>
      )}
    </li>
  );
}
