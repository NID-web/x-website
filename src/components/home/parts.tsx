import clsx from "clsx";

/** A tile's or card's heading level. Each defaults to the level it has always
 *  had; a page passes another where its outline needs it — Home one higher
 *  under its <h1> statement, Director's Message the director's name as an <h2>
 *  (STAGE-0-NOTES §107). */
export type HeadingLevel = 2 | 3 | 4 | 5 | 6;

/** A heading at a given level; the classes, and so the look, are the caller's
 *  alone. */
export function TileHeading({ level, ...props }: { level: HeadingLevel } & React.ComponentProps<"h2">) {
  const Tag = `h${level}` as const;
  return <Tag {...props} />;
}

/** The overline's trailing rule, as tall as the label's capitals and sitting on
 *  its baseline (STAGE-0-NOTES §168). It takes `1cap` from the font it inherits
 *  from `Overline`; 0.67em is Futura PT's cap height, for a browser without the
 *  `cap` unit, where the rule would otherwise collapse to nothing. */
function GradientRule() {
  return (
    <span
      aria-hidden="true"
      className={clsx(
        "block h-[0.67em] min-w-0 flex-1 bg-overline-rule supports-[height:1cap]:h-[1cap]",
        "opacity-45 transition-opacity duration-150 ease-in-out group-hover/tile:opacity-100",
      )}
    />
  );
}

/**
 * Overline label component with trailing gradient rule.
 */
export function Overline({
  children,
  withRule = true,
  dark = false,
  hoverDark = false,
  wrap = false,
  capTrim = false,
}: {
  children: React.ReactNode;
  withRule?: boolean;
  /** text/tertiary instead of text/quaternary — for an overline that carries
   *  information (an award's name), since quaternary is below AA by design. */
  dark?: boolean;
  hoverDark?: boolean;
  /** Let a long label wrap — at a word, or inside one longer than the column
   *  ("INTERDISCIPLINARY" at 320, §107). Off by default: a tile's overline is
   *  one line. */
  wrap?: boolean;
  /** Trim the line box to cap height and baseline, as the award row's overline
   *  is drawn: its 12px line box on an ~8px cap made each row 4px taller than
   *  the board (100 vs 96). Browsers without `text-box` keep the full box. */
  capTrim?: boolean;
}) {
  return (
    // Baseline, not stretch: the rule's own baseline is its bottom edge, so it
    // sits on the label's and rises to its cap line, not the full line box.
    <div className="flex items-baseline gap-2 font-primary text-overline">
      <span
        className={clsx(
          // `anywhere`, not `break-word`: the span is a flex item, and only
          // `anywhere` lets its minimum width fall below its longest word.
          wrap ? "wrap-anywhere" : "whitespace-nowrap",
          "uppercase",
          capTrim && "[text-box:trim-both_cap_alphabetic]",
          dark ? "text-text-tertiary" : "text-text-quaternary",
          hoverDark &&
            "transition-colors duration-150 ease-in-out group-hover/tile:text-text-primary",
        )}
      >
        {children}
      </span>
      {withRule && <GradientRule />}
    </div>
  );
}

/**
 * Image placeholder for missing or loading photo assets.
 */
export function ImagePlaceholder({ alt, className }: { alt: string; className?: string }) {
  return (
    <div
      role="img"
      aria-label={alt}
      className={clsx(
        "flex items-end overflow-hidden bg-accent-muted p-2 text-text-on-accent",
        className,
      )}
    >
      <span className="line-clamp-2 font-primary text-micro uppercase opacity-60">
        {alt}
      </span>
    </div>
  );
}

/**
 * Seven-stop accent gradient wash overlay.
 */
const WASH = {
  id: "nid-study-wash",
  viewBox: "0 0 330 330",
  path: "M330 0H0L330 330V0Z",
  line: { x1: 0, y1: 165, x2: 325.315, y2: 204.038 },
} as const;

export function GradientWash({ className }: { className?: string }) {
  const { id, viewBox, path, line } = WASH;
  return (
    <svg
      aria-hidden="true"
      viewBox={viewBox}
      preserveAspectRatio="none"
      className={clsx("pointer-events-none absolute inset-0 size-full", className)}
    >
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" {...line}>
          <stop stopColor="var(--nid-accent-tertiary)" />
          <stop offset="0.206731" stopColor="var(--nid-accent-subtle)" />
          <stop offset="0.46" stopColor="var(--nid-accent-primary)" />
          <stop offset="0.6" stopColor="var(--nid-accent-secondary)" />
          <stop offset="0.73" stopColor="var(--nid-accent-tertiary)" />
          <stop offset="0.87" stopColor="var(--nid-accent-quaternary)" />
          <stop offset="1" stopColor="var(--nid-accent-pentenary)" />
        </linearGradient>
      </defs>
      <path d={path} fill={`url(#${id})`} fillOpacity="0.2" />
    </svg>
  );
}
