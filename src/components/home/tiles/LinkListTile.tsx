import { Tile } from "@/components/home/Tile";
import { GradientWash, Overline, TileHeading, type HeadingLevel } from "@/components/home/parts";
import { Icon } from "@/components/spine/Icon";
import { Link } from "@/i18n/navigation";
import type { HomeTile, Translate } from "@/lib/home-content";

type LinkListTileData = Extract<HomeTile, { kind: "linkList" }>;

/**
 * "Study at NID" — heading over a list of links with labels, subtle underlines, and meta lines.
 */
export function LinkListTile({
  tile,
  t,
  headingLevel = 3,
}: {
  tile: LinkListTileData;
  t: Translate;
  headingLevel?: HeadingLevel;
}) {
  return (
    <Tile as="section" surface="page" padding={false} className="justify-center">
      {tile.gradient && <GradientWash />}
      {tile.overlineKey && <Overline>{t(tile.overlineKey)}</Overline>}
      {tile.headingKey && (
        // text/primary, as KMC and Faculty Stalwarts: one treatment for the home
        // page's section titles (STAGE-0-NOTES §170).
        <TileHeading level={headingLevel} className="relative font-primary text-h3 text-text-primary">
          {t(tile.headingKey)}
        </TileHeading>
      )}
      <ul className="relative mt-3 flex flex-col gap-3">
        {tile.links.map((link) => (
          <li key={link.labelKey} className={link.href ? "group" : undefined}>
            {link.href ? (
              <Link
                href={link.href}
                className="inline-flex items-center gap-2.5 font-primary text-h6 uppercase text-text-secondary no-underline transition-colors duration-150 ease-in-out group-hover:text-text-primary"
              >
                {t(link.labelKey)}
                <Icon
                  name="arrow-up-right"
                  className="size-4 shrink-0 text-icon-quaternary transition-colors duration-150 ease-in-out group-hover:text-icon-secondary"
                />
              </Link>
            ) : (
              // Withheld by the route gate: the label stays as information,
              // with no arrow — an arrow to nowhere is a lie (CalendarRow).
              <span className="inline-flex items-center font-primary text-h6 uppercase text-text-secondary">
                {t(link.labelKey)}
              </span>
            )}
            <span
              aria-hidden="true"
              className="block h-0.5 max-w-28 bg-border-subtle transition-colors duration-150 ease-in-out group-hover:bg-border-default"
            />
            {link.metaKey && (
              <p className="mt-1.5 font-primary text-micro text-text-tertiary">
                {t(link.metaKey)}
              </p>
            )}
          </li>
        ))}
      </ul>
    </Tile>
  );
}
