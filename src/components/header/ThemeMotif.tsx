import clsx from "clsx";
import { FACULTY_ICONS } from "@/components/faculty/icons";
import { MOTIFS } from "@/components/header/motifs";
import { FACULTY_BY_THEME, type Theme } from "@/lib/theme-constants";

/**
 * A theme's icon, bound to its accent tokens: the faculty stream's icon for a
 * theme the picker offers, the craft motif for a hidden one.
 */
const SIZE = {
  header: "size-icon-lg",
  card: "size-thumb-sm desktop:size-thumb",
} as const;

export function ThemeMotif({
  theme,
  size = "header",
  className,
}: {
  theme: Theme;
  size?: keyof typeof SIZE;
  className?: string;
}) {
  const faculty = FACULTY_BY_THEME[theme];
  const Motif = (faculty && FACULTY_ICONS[faculty.slug]) || MOTIFS[theme];
  return (
    <span
      aria-hidden="true"
      className={clsx("inline-flex shrink-0 items-center justify-center", SIZE[size], className)}
    >
      <Motif className={SIZE[size]} />
    </span>
  );
}
