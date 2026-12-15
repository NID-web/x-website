import { Fragment } from "react";
import { Tile } from "@/components/home/Tile";
import { StatementHeading } from "@/components/home/StatementHeading";
import type { HomeTile, Translate } from "@/lib/home-content";

type StatementTileData = Extract<HomeTile, { kind: "statement" }>;

function withAccentPeriods(text: string) {
  return text.split(/(\.)/).map((part, i) =>
    part === "." ? (
      <span key={i} className="text-accent-secondary">
        .
      </span>
    ) : (
      part
    ),
  );
}

export function StatementTile({ tile, t }: { tile: StatementTileData; t: Translate }) {
  return (
    // Full width on tablet and mobile; single-column square on laptop and desktop.
    <Tile as="section" surface="page" square="laptop" padding={false}>
      {/* The home page's one <h1>: every page has exactly one (STAGE-0-NOTES
          §107). Styled by text-statement alone, as the <p> it replaced.
          Each CMS block starts a line with a <br>, not an element of its own:
          one heading, one sentence to a screen reader (§181). */}
      <StatementHeading className="font-primary text-statement text-text-primary text-balance">
        {tile.lineKeys.map((key, i) => (
          <Fragment key={key}>
            {i > 0 && <br />}
            {withAccentPeriods(t(key))}
          </Fragment>
        ))}
      </StatementHeading>
    </Tile>
  );
}
