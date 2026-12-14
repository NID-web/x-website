import { ClampedProse } from "@/components/spine/ClampedProse";

/**
 * Standfirst introductory paragraph with mobile expandable clamp.
 */
export function Standfirst({ text, seeMore }: { text: string; seeMore: string }) {
  return (
    <ClampedProse
      text={text}
      clamp="phone-7"
      seeMore={seeMore}
      // One-way, as shipped: the 390 board (4361:190044) draws "See more" and
      // no way back, and the control is phone-only anyway.
      reCollapse={false}
      // Body/Lead, a step above the Body/Large copy below it (§162), in the
      // section titles' tint, text/tertiary: at least 6.12:1 on the page in all
      // twenty theme × appearance states. One style at every width — the phone
      // no longer switches to Bold in text/primary (§179).
      className="font-body text-body-lead text-text-tertiary"
    />
  );
}
