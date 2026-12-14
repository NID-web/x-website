import clsx from "clsx";
import { Tile } from "@/components/home/Tile";
import { FlipMediaCard } from "@/components/home/tiles/FlipMediaCard";
import { Overline, TileHeading, type HeadingLevel } from "@/components/home/parts";
import { TileArrowRow } from "@/components/home/TileArrowRow";
import { PHOTO_TEXT, PhotoScrim, TileImage } from "@/components/home/TileImage";
import { Link } from "@/i18n/navigation";
import type { HomeTile, Translate } from "@/lib/home-content";

type MediaCardTileData = Extract<HomeTile, { kind: "mediaCard" }>;

/**
 * Media card tile supporting overlay, below, and inverse layouts.
 */
export function MediaCardTile({
  tile,
  t,
  headingLevel = 4,
}: {
  tile: MediaCardTileData;
  t: Translate;
  headingLevel?: HeadingLevel;
}) {
  const isInverse = tile.surface === "inverse";
  const isOverlay = tile.labelPlacement === "overlay";
  const onDark = isInverse || isOverlay;
  const onPhoto = isOverlay && tile.media;

  // The two-faced workshop card is its own CLIENT component, so translate here
  // and hand plain strings across the boundary — a `t` function is not
  // serialisable, and the other media cards stay server-rendered this way.
  if (tile.flip) {
    return (
      <FlipMediaCard
        media={tile.media}
        overline={tile.overlineKey ? t(tile.overlineKey) : undefined}
        title={t(tile.titleKey)}
        date={tile.date}
        body={t(tile.flip.bodyKey)}
        {...(tile.flip.cta
          ? {
              ctaLabel: t(tile.flip.cta.labelKey),
              ctaHref: tile.flip.cta.href,
              ctaExternal: tile.flip.cta.external,
            }
          : {})}
        showDetailsLabel={t("cta.showDetails")}
        showCoverLabel={t("cta.showCover")}
        headingLevel={headingLevel}
      />
    );
  }

  const label = (
    <div className="flex flex-col gap-1 p-6">
      {tile.overlineKey && (
        <span
          className={clsx(
            "font-primary text-overline uppercase",
            onPhoto ? PHOTO_TEXT : onDark ? "text-text-on-accent" : "text-text-tertiary",
          )}
        >
          {t(tile.overlineKey)}
        </span>
      )}
      <TileHeading
        level={headingLevel}
        className={clsx(
          // Overlay titles are Heading/3 (27/35) in the design, not Heading/5.
          isOverlay ? "font-primary text-h3" : "font-primary text-h5",
          onPhoto ? PHOTO_TEXT : onDark ? "text-text-on-accent" : "text-text-primary",
        )}
      >
        {/* The TITLE is the link and `after:inset-0` stretches its target over
            the whole tile, so the accessible name is the place rather than an
            arrow, while the click target stays the entire card — PortraitTile
            and ListTile's reasoning. The arrow below is its redundant twin. */}
        {isOverlay && tile.href ? (
          <Link
            href={tile.href}
            className="text-inherit no-underline after:absolute after:inset-0 after:content-['']"
          >
            {t(tile.titleKey)}
          </Link>
        ) : (
          t(tile.titleKey)
        )}
      </TileHeading>
      {isOverlay && (
        // The arrow row every linked tile shares (TileArrowRow, §152).
        <TileArrowRow href={tile.href} redundant onPhoto={Boolean(onPhoto)} />
      )}
      {tile.date && (
        <p
          className={clsx(
            "font-body text-caption",
            onPhoto ? PHOTO_TEXT : onDark ? "text-text-on-accent" : "text-text-tertiary",
          )}
        >
          {tile.date}
        </p>
      )}
      {tile.bylineKey && (
        <div className="mt-2 flex items-center gap-2">
          {tile.bylineAvatar && (
            <TileImage
              media={tile.bylineAvatar}
              className="relative size-6 shrink-0 rounded-full"
              sizes="24px"
            />
          )}
          <span className={clsx("font-body text-caption", onPhoto ? PHOTO_TEXT : "text-text-secondary")}>
            {t(tile.bylineKey)}
          </span>
        </div>
      )}
    </div>
  );

  if (isOverlay && tile.media) {
    const isArch = tile.shape === "arch";
    return (
      <Tile
        as="article"
        surface="raised"
        padding={false}
        radius={false}
        className={isArch ? "clip-arch-r" : undefined}
        interactive
      >
        <TileImage media={tile.media} className="absolute inset-0 h-full w-full" />
        <div className="relative mt-auto">
          <PhotoScrim />
          <div className="relative">{label}</div>
        </div>
      </Tile>
    );
  }

  if (isInverse) {
    return (
      <Tile as="article" surface="inverse" padding={false}>
        <div className="mt-auto">{label}</div>
      </Tile>
    );
  }

  return (
    <Tile as="article" surface="page" padding={false}>
      {tile.media && (
        <TileImage media={tile.media} className="relative min-h-40 w-full flex-1" />
      )}
      <div className="flex min-h-0 flex-1 flex-col">
        {tile.overlineKey && (
          <div className="pt-2">
            <Overline shortRule hoverDark={Boolean(tile.href)}>
              {t(tile.overlineKey)}
            </Overline>
          </div>
        )}
        {/* The title and the arrow row are one group, centred between the
            overline and the rule, as on the workshop card (STAGE-0-NOTES
            §153). `justify-between` over the four parts put the title a third
            of the way down, with the closed row's gap and the rule's below it
            (§148's finding). `min-h-0` all the way down and `my-auto`, as on
            the workshop card: a group taller than the room spills down into
            the rule's empty space instead of growing the tile. */}
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="my-auto">
            <div className="flex w-full items-start gap-2">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <TileHeading
                  level={headingLevel}
                  className={clsx(
                    "font-primary text-h5 text-text-primary",
                    tile.href &&
                      "transition-colors duration-150 ease-in-out group-hover/tile:text-text-secondary",
                  )}
                >
                  {/* Title is the link, `after:inset-0` makes the whole tile
                      the target, the arrow below is its redundant twin —
                      PortraitTile's reasoning, and the same shape
                      FlipMediaCard's front face uses. */}
                  {tile.href ? (
                    <Link
                      href={tile.href}
                      className="text-inherit no-underline after:absolute after:inset-0 after:content-['']"
                    >
                      {t(tile.titleKey)}
                    </Link>
                  ) : (
                    t(tile.titleKey)
                  )}
                </TileHeading>
                {tile.date && (
                  <p className="font-primary text-label text-text-tertiary">{tile.date}</p>
                )}
                {tile.bylineKey && (
                  <p className="font-primary text-label text-text-quaternary">
                    {t(tile.bylineKey)}
                  </p>
                )}
              </div>
              {tile.bylineAvatar && (
                <TileImage
                  media={tile.bylineAvatar}
                  className="relative size-14 shrink-0 rounded-full border border-border-strong"
                  sizes="56px"
                />
              )}
            </div>
            {/* The visit arrow: the row FlipMediaCard's front face draws
            (TileArrowRow, §152), without the flip control, since this card
            has no back face. */}
            <TileArrowRow href={tile.href} redundant />
          </div>
        </div>
        {/* 8px over the line, as on every card. The avatar card's was 32px,
            which spaced the old `justify-between` layout; under a centred
            group it is empty room that sits the group 30px nearer the
            overline than the line (§153). */}
        <span
          aria-hidden="true"
          className={clsx(
            "block h-2 border-b-2 border-border-subtle",
            tile.href &&
              "transition-colors duration-150 ease-in-out group-hover/tile:border-icon-tertiary",
          )}
        />
      </div>
    </Tile>
  );
}
