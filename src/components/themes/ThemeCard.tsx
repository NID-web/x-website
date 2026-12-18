import { ThemeMotif } from "@/components/header/ThemeMotif";
import { GridItem } from "@/components/layout/GridItem";
import type { Theme } from "@/lib/theme-constants";

/**
 * Theme card on the Our Themes page displaying a theme's motif, name, and description.
 * Scoped to its own theme via `data-theme`.
 */
export function ThemeCard({
  theme,
  label,
  body,
}: {
  theme: Theme;
  label: string;
  body?: string;
}) {
  return (
    <GridItem span={4}>
      <article
        data-theme={theme}
        className="flex flex-wrap items-center gap-x-gutter gap-y-4 bg-surface-raised px-margin py-6 desktop:flex-nowrap"
      >
        <span className="flex shrink-0 basis-auto items-center justify-center desktop:grow desktop:shrink desktop:basis-theme-motif">
          <ThemeMotif theme={theme} size="card" />
        </span>
        <h2 className="grow basis-auto font-primary text-h2 text-text-tertiary desktop:grow-0 desktop:basis-theme-title">
          {label}
        </h2>
        {body && (
          <p className="grow basis-full font-body text-body text-text-primary desktop:grow-0 desktop:basis-measure">
            {body}
          </p>
        )}
      </article>
    </GridItem>
  );
}
