import clsx from "clsx";
import { Tile } from "@/components/home/Tile";
import { TileArrowRow } from "@/components/home/TileArrowRow";
import { PHOTO_TEXT, PhotoScrim, TileImage } from "@/components/home/TileImage";
import { Link } from "@/i18n/navigation";
import type { Page } from "@/lib/content-model";
import { cardHref } from "@/lib/content/links";

/**
 * Campus card featuring an arched photograph and overlay title.
 */
export type ArchSide = "top" | "left" | "right";

const ARCH: Record<ArchSide, string> = {
  top: "clip-arch-t",
  left: "clip-arch-l",
  right: "clip-arch-r",
};

export function CampusCard({ item, arch }: { item: Page; arch: ArchSide }) {
  const image = item.hero[0];
  // Unlinked, not dropped, when the campus page is not built (links.ts).
  const href = cardHref(item);
  // With no photo the card is the flat accent/subtle box and needs no scrim:
  // text/primary on it clears 9.79:1 in all twenty states. A photo that 404s
  // is not knowable here, so it keeps the scrim (PhotoScrim's bound covers it).
  const text = image ? PHOTO_TEXT : "text-text-primary";
  const name = <span className={clsx("font-primary text-h3", text)}>{item.title}</span>;
  return (
    <Tile as="article" surface="raised" padding={false} radius={false} className={ARCH[arch]}>
      {image ? (
        <TileImage
          media={image}
          className="absolute inset-0 size-full"
          sizes="(min-width: 1280px) 24vw, (min-width: 668px) 48vw, 96vw"
        />
      ) : (
        <span aria-hidden="true" className="absolute inset-0 block size-full bg-accent-subtle" />
      )}
      <div className="relative mt-auto">
        {image && <PhotoScrim />}
        <div className={clsx("relative flex flex-col p-6", arch === "left" && "items-end")}>
          {href ? (
            <Link href={href} className="no-underline after:absolute after:inset-0">
              {name}
            </Link>
          ) : (
            name
          )}
          {/* The arrow the HOME campuses tile draws: the same arch, the same
              overlay title on a photo, so the same affordance, and the row
              every linked tile shares (TileArrowRow, §152). It sits under
              the name, so on the left arch, where the name is set right, so
              is the arrow. */}
          <TileArrowRow
            href={href}
            redundant
            onPhoto={Boolean(image)}
            align={arch === "left" ? "end" : "start"}
          />
        </div>
      </div>
    </Tile>
  );
}
