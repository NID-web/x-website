import clsx from "clsx";
import type { ReactNode } from "react";
import { GridItem, type GridStart } from "@/components/layout/GridItem";
import type { StaticMark } from "@/lib/static-markers";

/**
 * Page title (H1) or section heading (H2) component.
 */
export function Title({
  variant,
  id,
  subtitle,
  anchored = false,
  start,
  textStyle = "h2",
  staticMark,
  children,
}: {
  variant: "page" | "section";
  /** Optional italic sub-line beneath an H1. */
  subtitle?: string;
  /** Heading element ID for landmark labelling. */
  id?: string;
  /** A section heading that is a link target (a year anchor): it lands 24px below
   *  the sticky header (50px, 60px from tablet) instead of under it. */
  anchored?: boolean;
  /** A section title that must open a row: with a page utility slot pinned to
   *  row 1's last column, an unpinned first title flows into the free cell
   *  between the page title and the slot. */
  start?: GridStart;
  /** A section title's type style. `h4` is two steps down the scale, for the
   *  sibling band, which closes the page and should not out-shout its sections
   *  (STAGE-0-NOTES §205). The element stays an h2 either way: this changes
   *  the size, not the outline. */
  textStyle?: "h2" | "h4";
  staticMark?: StaticMark;
  children: ReactNode;
}) {
  if (variant === "page") {
    return (
      <GridItem
        span={2}
        className="tablet:flex tablet:min-h-[150px] tablet:flex-col tablet:justify-center tablet:gap-1"
        {...staticMark}
      >
        <h1 id={id} className="font-primary text-h1 text-text-tertiary">
          {children}
        </h1>
        {subtitle && (
          <p className="font-secondary text-display-quote italic text-text-secondary">
            {subtitle}
          </p>
        )}
      </GridItem>
    );
  }
  return (
    <GridItem span="full-then-1" start={start} {...staticMark}>
      <h2
        id={id}
        className={clsx(
          "font-primary text-text-tertiary",
          textStyle === "h4" ? "text-h4" : "text-h2",
          anchored && "scroll-mt-[74px] tablet:scroll-mt-[84px]",
        )}
      >
        {children}
      </h2>
    </GridItem>
  );
}
