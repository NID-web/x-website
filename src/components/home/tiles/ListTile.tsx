import clsx from "clsx";
import { Tile } from "@/components/home/Tile";
import { Overline } from "@/components/home/parts";
import { TileImage } from "@/components/home/TileImage";
import { Cta } from "@/components/spine/Cta";
import { Icon } from "@/components/spine/Icon";
import { Link } from "@/i18n/navigation";
import { shortDate } from "@/lib/content/format";
import type { HomeTile, Translate } from "@/lib/home-content";

type ListTileData = Extract<HomeTile, { kind: "calendar" | "news" }>;

// Every row is one equal share of the space between the overline and the CTA
// (the list is `flex-1`, its rows `1fr`), its content centred above its rule,
// so the rows read as one rhythm and the tile stays square, which is what
// lines the calendar's CTA up with the news tile's beside it. `py-1` is only a
// floor between text and rule; the share supplies the real spacing.
// STAGE-0-NOTES §147.
const rowClass = "flex flex-col justify-center border-b border-border-subtle py-1";

// The rows each tile is drawn with: the calendar asks the CMS for four
// (ACADEMIC_CALENDAR_LIST), the news tile takes three (NEWS_ROWS). A tile sent
// fewer keeps its rows at this share and leaves the space below, rather than
// stretching two rows over the room for four.
const SLOTS = { calendar: 4, news: 3 } as const;

const linkedRow = "group transition-colors duration-150 ease-in-out hover:border-border-default";
const newsThumb = "relative size-[calc(64px*var(--nid-tile-scale))] shrink-0";
const rowArrow =
  "size-4 shrink-0 text-icon-quaternary opacity-0 transition-opacity duration-150 ease-in-out group-hover:opacity-100";

export function ListTile({ tile, t }: { tile: ListTileData; t: Translate }) {
  const cta = tile.cta;
  return (
    <Tile
      as="section"
      surface="page"
      padding={false}
      className={
        tile.kind === "calendar" && !cta ? "border-b-2 border-border-subtle" : undefined
      }
      footer={
        cta ? (
          <div className="flex items-end gap-2">
            <Cta
              label={t(cta.labelKey)}
              href={cta.href}
              external={cta.external}
              className="peer min-h-8 border-b-2 border-border-subtle px-2 py-1 hover:border-border-default"
            />
            <span
              aria-hidden="true"
              className="min-w-0 flex-1 self-stretch border-b-2 border-border-subtle transition-colors duration-150 ease-in-out peer-hover:border-border-default"
            />
          </div>
        ) : undefined
      }
    >
      <Overline hoverDark>{t(tile.overlineKey)}</Overline>

      <ul
        // grid-cols-1 is minmax(0, 1fr): an implicit `auto` column grows to a
        // one-line date's full width, and the ellipsis never comes (a long
        // date pushed a row 145px past its tile).
        className="mt-4 grid min-h-0 flex-1 grid-cols-1"
        style={{ gridTemplateRows: `repeat(${Math.max(tile.rows.length, SLOTS[tile.kind])}, 1fr)` }}
      >
        {tile.kind === "calendar"
          ? tile.rows.map((row) => {
              const body = (
                <>
                  <span className="min-w-0 flex-1">
                    <span
                      className={clsx(
                        "block truncate font-primary text-label text-text-primary",
                        row.href &&
                          "transition-colors duration-150 ease-in-out group-hover:text-accent-primary",
                      )}
                      title={row.label}
                    >
                      {row.label}
                    </span>
                    {/* One line each, so four rows fit the square tile at one
                        height: a two-line date ("Friday, 07 August 2026;
                        Friday, 16 October 2026") made its row 20px taller than
                        the rest and pushed the tile 6px past its column. The
                        ellipsis is visual only; the text stays whole for a
                        screen reader, in the tooltip, and on /study. */}
                    <span className="mt-0.5 block truncate font-primary text-label text-text-tertiary" title={row.date}>
                      {shortDate(row.date)}
                    </span>
                  </span>
                  {row.href && <Icon name="arrow-up-right" className={rowArrow} />}
                </>
              );
              return (
                <li
                  key={row.label}
                  className={clsx(rowClass, row.href && linkedRow)}
                >
                  {row.href ? (
                    <Link
                      href={row.href}
                      className="flex items-start gap-2 no-underline"
                    >
                      {body}
                    </Link>
                  ) : (
                    <span className="flex items-start gap-2">{body}</span>
                  )}
                </li>
              );
            })
          : tile.rows.map((row) => {
              const body = (
                <>
                  {row.thumbnail ? (
                    <TileImage media={row.thumbnail} className={newsThumb} sizes="128px" />
                  ) : (
                    // TileImage's loading backer at the same size: a row without
                    // a usable image keeps its rhythm and its column instead of
                    // pulling the headline left.
                    <span aria-hidden="true" className={clsx("block bg-accent-subtle", newsThumb)} />
                  )}
                  <span className="min-w-0 flex-1">
                    {/* No `block` beside the clamp: `line-clamp-2` works by
                        setting `display: -webkit-box`, and `.block` comes later
                        in the stylesheet, so it wins and the clamp silently
                        stops (a headline ran to three lines). */}
                    <span
                      className={clsx(
                        "line-clamp-2 font-primary text-label text-text-primary",
                        row.href &&
                          "transition-colors duration-150 ease-in-out group-hover:text-accent-primary",
                      )}
                    >
                      {t(row.headlineKey)}
                    </span>
                    <span className="mt-0.5 block font-primary text-micro text-text-tertiary">
                      {shortDate(row.date)}
                    </span>
                  </span>
                  {row.href && <Icon name="arrow-up-right" className={rowArrow} />}
                </>
              );
              // A row whose route the gate withheld stays, unlinked and with no
              // hover — the calendar rows' rule.
              return (
                <li
                  key={row.headlineKey}
                  className={clsx(rowClass, row.href && linkedRow)}
                >
                  {row.href ? (
                    <Link href={row.href} className="flex gap-3 no-underline">
                      {body}
                    </Link>
                  ) : (
                    <span className="flex gap-3">{body}</span>
                  )}
                </li>
              );
            })}
      </ul>
    </Tile>
  );
}
