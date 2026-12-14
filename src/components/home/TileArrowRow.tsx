import type { ReactNode } from "react";
import clsx from "clsx";
import { PHOTO_ICON } from "@/components/home/TileImage";
import { Icon } from "@/components/spine/Icon";
import { SiteLink } from "@/components/spine/SiteLink";

interface TileArrowRowProps {
  /** The arrow's destination. Absent: no arrow, only `children`. */
  href?: string;
  /** The arrow's accessible name, when it is the tile's own link. */
  label?: string;
  external?: boolean;
  /** The tile's title already links to `href` (stretched over the tile, or
   *  the heading itself). The arrow is then the same link drawn for the
   *  pointer: out of the tab order and hidden from screen readers, so a
   *  keyboard and a screen reader meet each tile's link once. */
  redundant?: boolean;
  /** Over a photograph's scrim: the glyph is white at rest (§150). */
  onPhoto?: boolean;
  /** Only where nothing hovers (a phone, a touch screen), open at rest there;
   *  it never opens on hover or keyboard focus. The tiles whose hover is
   *  colour only, with no arrow (§156, §157). */
  touchOnly?: boolean;
  /** Where a lone arrow sits; "end" for text set to the right. */
  align?: "start" | "end";
  /** Controls at the row's far end: the workshop card's flip control. */
  children?: ReactNode;
}

/**
 * The linked tile's arrow row, one component for every home tile and card
 * that has one (STAGE-0-NOTES §152; the workshop card's row is the model).
 * The portrait tiles and Young Designers show theirs only where nothing
 * hovers (`touchOnly`): their hover is colour only (§156, §157).
 *
 * The slot opens from nothing on hover or keyboard focus, by height, under
 * `motion-safe:` so reduced motion still gets the arrow, instantly (§48). The
 * rest variants have no arrow, so reserving the room would spend it at rest.
 * Where nothing hovers it is open at rest: on a phone (one column) and on any
 * device without hover, or the arrow could never be found by touch (§149).
 *
 * The slot holds the 8px between the title and the row as well as the 32px
 * row, so it opens to 40px. A gap outside it would be there at rest too and
 * push a centred title 4px off centre. Where the title and the row are one
 * group centred in the tile, nothing outside the slot moves when it opens
 * (§153). 8px puts 23px between the text's ink and the glyph's, which is the
 * board's hover variant (§48).
 *
 * The arrow is a real link, a 32px round target with its own hover: the
 * accent/quaternary disc, a colour change only. It is `relative` so it sits
 * above a title's stretched `after:inset-0` and gets that hover. The ring is
 * drawn inside the box: the slot ends at the button's edge and is
 * `overflow: hidden`, which clipped a ring drawn outside it.
 */
export function TileArrowRow({
  href,
  label,
  external,
  redundant = false,
  onPhoto = false,
  touchOnly = false,
  align = "start",
  children,
}: TileArrowRowProps) {
  if (!href && !children) return null;
  const justify =
    href && children
      ? "justify-between"
      : !href || align === "end"
        ? "justify-end"
        : "justify-start";
  return (
    <div
      className={clsx(
        "h-0 self-stretch overflow-hidden",
        !touchOnly && [
          "motion-safe:transition-[height] motion-safe:duration-400 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]",
          "group-hover/tile:h-10 group-focus-within/tile:h-10",
        ],
        "max-tablet:h-10 [@media(hover:none)]:h-10",
      )}
    >
      <div className={clsx("flex w-full items-center pt-2", justify)}>
        {href && (
          <SiteLink
            href={href}
            external={external}
            {...(redundant
              ? { "aria-hidden": true, tabIndex: -1 }
              : { "aria-label": label })}
            className={clsx(
              "relative inline-flex size-8 shrink-0 items-center justify-center rounded-full p-1 no-underline",
              "transition-colors duration-150 ease-in-out hover:bg-accent-quaternary hover:text-icon-quaternary",
              "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-border-strong",
              // icon/quaternary on the page, as the export fills this glyph;
              // white over a photo's scrim. Hovered, every tile's arrow is the
              // same disc and glyph.
              onPhoto ? PHOTO_ICON : "text-icon-quaternary",
            )}
          >
            <Icon name="arrow-up-right" className="size-6" />
          </SiteLink>
        )}
        {children}
      </div>
    </div>
  );
}
