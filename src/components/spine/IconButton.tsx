import type { Ref } from "react";
import clsx from "clsx";
import { Icon, type IconName } from "@/components/spine/Icon";

// "header" is the header's own controls (Accessibility, Search, the menu, the
// language switch): a step up from "small" and in icon/primary, the logo's
// colour (STAGE-0-NOTES §145). "small" stays 24 for the menu's +/- toggles.
type Size = "medium" | "header" | "small";
type Tone = "quaternary" | "primary";

/**
 * The button's look, for a control that must look like one but is not a
 * <button>: the header's language switch is a link, since it navigates
 * (STAGE-0-NOTES §136). Put the icon in at `ICON_SIZE[size]`.
 */
export function iconButtonClass(size: Size = "medium", tone: Tone = "quaternary") {
  return clsx(
    "inline-flex shrink-0 items-center justify-center rounded-circle p-1",
    tone === "primary" ? "text-icon-primary" : "text-icon-quaternary",
    "transition-colors",
    // An icon/primary button inverts on hover: the fill takes its own colour
    // and the icon the page's. In dark mode accent/quaternary under an
    // icon/primary glyph measured 1.3:1 and the icon vanished; inverted, at
    // least 13:1 in every theme (STAGE-0-NOTES §145).
    tone === "primary" ? "hover:bg-icon-primary hover:text-surface-page" : "hover:bg-accent-quaternary",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-strong",
    size === "medium" ? "size-control" : size === "header" ? "size-control-header" : "size-control-sm",
  );
}

export const ICON_SIZE: Record<Size, string> = { medium: "size-icon", header: "size-icon-sm", small: "size-icon-xs" };

/**
 * Circular icon-only button with hover and active states.
 */
export interface IconButtonProps {
  icon: IconName;
  label: string;
  size?: Size;
  tone?: Tone;
  onClick?: () => void;
  expanded?: boolean;
  controls?: string;
  haspopup?: "dialog" | "menu";
  /** Id of a [popover] this button toggles natively (light dismiss, Esc). */
  popoverTarget?: string;
  className?: string;
  ref?: Ref<HTMLButtonElement>;
}

export function IconButton({
  icon,
  label,
  size = "medium",
  tone = "quaternary",
  onClick,
  expanded,
  controls,
  haspopup,
  popoverTarget,
  className,
  ref,
}: IconButtonProps) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-expanded={expanded}
      aria-controls={controls}
      aria-haspopup={haspopup}
      popoverTarget={popoverTarget}
      className={clsx(iconButtonClass(size, tone), className)}
    >
      <Icon name={icon} className={ICON_SIZE[size]} />
    </button>
  );
}
