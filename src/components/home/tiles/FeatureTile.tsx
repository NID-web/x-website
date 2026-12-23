import clsx from "clsx";
import { Tile } from "@/components/home/Tile";
import { Cta } from "@/components/spine/Cta";
import type { HomeTile, Translate } from "@/lib/home-content";
import { TileHeading, type HeadingLevel } from "@/components/home/parts";
import { Sheen } from "@/components/home/Sheen";

type FeatureTileData = Extract<HomeTile, { kind: "feature" }>;

/** The board sets a lowercase Latin word ("of") italic and grey. Only Latin:
 *  Devanagari has no case, so every Hindi word equals its own lowercase, and
 *  testing case alone set the whole /hi lockup italic (§213). */
const isLowercaseLatin = (word: string) => /\p{Script=Latin}/u.test(word) && word === word.toLowerCase();

function SerifLockup({ text, level }: { text: string; level: HeadingLevel }) {
  return (
    <TileHeading level={level} className="font-secondary text-display-serif text-text-primary">
      {text.split(/\s+/).map((word, i) => (
        <span
          key={`${i}-${word}`}
          className={clsx(
            "block",
            isLowercaseLatin(word) && "italic text-text-tertiary",
          )}
        >
          {word}
        </span>
      ))}
    </TileHeading>
  );
}

export function FeatureTile({
  tile,
  t,
  headingLevel = 3,
}: {
  tile: FeatureTileData;
  t: Translate;
  headingLevel?: HeadingLevel;
}) {
  return (
    <Tile as="section" surface="page" padding={false}>
      <div className="relative isolate flex aspect-square w-full flex-col items-center justify-center gap-3 rounded-circle bg-feature-disc p-4 text-center">
        <Sheen />
        <SerifLockup text={t(tile.serifKey)} level={headingLevel} />
        {tile.subKey && (
          <p className="text-balance font-primary text-label text-text-tertiary">
            {t(tile.subKey)}
          </p>
        )}
        {tile.cta && (
          <Cta
            className="min-h-control border-b-2 border-surface-page px-2 py-1 hover:border-border-default"
            label={t(tile.cta.labelKey)}
            href={tile.cta.href}
            external={tile.cta.external}
          />
        )}
      </div>
    </Tile>
  );
}
