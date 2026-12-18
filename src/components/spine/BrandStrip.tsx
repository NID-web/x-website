import clsx from "clsx";

/**
 * Decorative brand strip, below the header and above the footer. Neither band
 * carries the NID wordmark; the closing one did until the review of 1 Dec 2026
 * asked for the logo at the bottom to go (STAGE-0-NOTES §121).
 *
 * Two layers, as the pattern fields have (src/styles/faculty-fields.css): the
 * craft quadrant turned four ways, for a theme with no faculty stream, and the
 * stream's own pinwheel, for the six stream themes (STAGE-0-NOTES §112, §116). A
 * motif unit is 24 cells; at 2px a cell it is exactly the strip's 48px tile.
 * The motif comes from FacultyMotifDefs (the locale layout's sprite), so the
 * nearest [data-theme] picks the stream, as it does in a field.
 */
export function BrandStrip({
  className,
  closing = false,
  flush = false,
  motif = "nid-motif-strip",
}: {
  className?: string;
  /** The band that closes the page, under the footer: clears the footer above,
   *  and is the last thing on the page, with no space below it (§206). */
  closing?: boolean;
  /** Draw the band with no page spacing of its own. */
  flush?: boolean;
  /** The id of the <symbol> the motif layer tiles. */
  motif?: string;
}) {
  // A fill's url(#id) resolves to the FIRST element with that id in the
  // document, and the menu drawer's strip comes before the page's. A strip that
  // tiles another symbol therefore needs a pattern id of its own, or it paints
  // the drawer's pattern: the discipline pages showed the stream's motif (§120).
  const motifTile = motif === "nid-motif-strip" ? "nid-brand-strip-motif" : `nid-brand-strip-${motif}`;
  return (
    <div
      aria-hidden="true"
      className={clsx(
        "flex items-center",
        // The closing band ends the page: nothing under it, not even the
        // page wrapper's padding (STAGE-0-NOTES §206).
        !flush && (closing ? "mt-[calc(1.5*var(--nid-grid-row-gap))]" : "mb-gutter"),
        className,
      )}
    >
      {/* 48px, not h-12: the menu drawer scales its spacing unit (§174), and
          the strip is a fixed band site-wide, its 48-unit pattern shared by id
          with every other strip on the page, so it does not scale with it. */}
      <svg
        className="block h-[48px] w-full min-w-0 flex-1"
        preserveAspectRatio="xMinYMid slice"
      >
        <defs>
          <g id="nid-brand-quadrant">
            <rect x="4" y="4" width="2" height="2" fill="var(--nid-accent-tertiary)" />
            <rect x="18" y="4" width="2" height="2" fill="var(--nid-accent-tertiary)" />
            <rect x="16" y="6" width="2" height="2" fill="var(--nid-accent-tertiary)" />
            <rect x="20" y="6" width="2" height="2" fill="var(--nid-accent-quaternary)" />
            <rect x="8" y="8" width="2" height="2" fill="var(--nid-accent-quaternary)" />
            <rect x="14" y="8" width="2" height="2" fill="var(--nid-accent-tertiary)" />
            <rect x="22" y="8" width="2" height="2" fill="var(--nid-accent-quaternary)" />
            <rect x="8" y="14" width="2" height="2" fill="var(--nid-accent-tertiary)" />
            <rect x="16" y="14" width="2" height="2" fill="var(--nid-accent-pentenary)" />
            <rect x="23" y="14" width="1" height="2" fill="var(--nid-accent-tertiary)" />
            <rect x="6" y="16" width="2" height="2" fill="var(--nid-accent-tertiary)" />
            <rect x="14" y="16" width="2" height="2" fill="var(--nid-accent-pentenary)" />
            <rect x="18" y="16" width="2" height="2" fill="var(--nid-accent-pentenary)" />
            <rect x="4" y="18" width="2" height="2" fill="var(--nid-accent-tertiary)" />
            <rect x="16" y="18" width="2" height="2" fill="var(--nid-accent-pentenary)" />
            <rect x="20" y="18" width="2" height="2" fill="var(--nid-accent-tertiary)" />
            <rect x="6" y="20" width="2" height="2" fill="var(--nid-accent-quaternary)" />
            <rect x="18" y="20" width="2" height="2" fill="var(--nid-accent-tertiary)" />
            <rect x="22" y="20" width="2" height="2" fill="var(--nid-accent-tertiary)" />
            <rect x="8" y="22" width="2" height="2" fill="var(--nid-accent-quaternary)" />
            <rect x="20" y="22" width="2" height="2" fill="var(--nid-accent-tertiary)" />
            <rect x="14" y="23" width="2" height="1" fill="var(--nid-accent-tertiary)" />
          </g>
          <pattern
            id="nid-brand-strip"
            width="48"
            height="48"
            patternUnits="userSpaceOnUse"
          >
            <use href="#nid-brand-quadrant" />
            <use href="#nid-brand-quadrant" transform="translate(24 0) rotate(90 12 12)" />
            <use
              href="#nid-brand-quadrant"
              transform="translate(24 24) rotate(180 12 12)"
            />
            <use href="#nid-brand-quadrant" transform="translate(0 24) rotate(-90 12 12)" />
          </pattern>
          <pattern
            id={motifTile}
            width="48"
            height="48"
            patternUnits="userSpaceOnUse"
          >
            <use href={`#${motif}`} width="48" height="48" className="nid-motif-f0" />
          </pattern>
        </defs>
        <rect className="nid-field-craft" width="100%" height="48" fill="url(#nid-brand-strip)" />
        <rect className="nid-field-motif" width="100%" height="48" fill={`url(#${motifTile})`} />
      </svg>
    </div>
  );
}
