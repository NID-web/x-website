// The swatch draws the design system from the generated data, never from a
// list of its own: a token added in design/generate.py appears here with no
// edit (design/SYSTEM.md §0). Class names built from it are safelisted in
// src/styles/system.css, where Tailwind's scanner cannot see them.
import system from "@/lib/design-system.json";

export const SYSTEM = system;

export type SemanticToken = {
  name: string; // "surface/page", as in design/tokens/tokens.json
  className: string; // its bg-* utility
  note?: string;
};

// What a chip cannot say by its colour (NID-CONTEXT §3.3, design/SYSTEM.md §1.2).
const NOTES: Record<string, string> = {
  "text/quaternary": "A11y-exempt: intentionally below WCAG AA, identical in light and dark.",
  "text/quote": "Front-end: pentenary/400 light, accent/pentenary dark.",
  "text/on-photo": "Front-end: neutral/050 in every theme and appearance.",
  "icon/quaternary": "Default icon colour on CTAs; inherits the a11y exemption.",
  "icon/on-photo": "Front-end: neutral/050 in every theme and appearance.",
  "accent/secondary": "Decorative: not guaranteed 3:1 on light surfaces.",
  "accent/tertiary": "Decorative.",
  "accent/quaternary": "Decorative. Icon-button hover fill.",
  "accent/pentenary": "Decorative only: site pattern fields, exempt from contrast rules.",
  "photo/scrim": "Front-end: neutral/650 in every theme and appearance.",
};

export const SEMANTIC_TOKENS: SemanticToken[] = system.colour.semantic.map((t) => ({
  name: t.name,
  className: `bg-${t.name.replace("/", "-")}`,
  note: NOTES[t.name],
}));

// The family a type step is set in. Written out so the scanner sees them.
export const FAMILY_CLASS: Record<string, string> = {
  primary: "font-primary",
  secondary: "font-secondary",
  body: "font-body",
};

export const BREAKPOINTS = system.type.breakpoints as ("desktop" | "laptop" | "tablet" | "mobile")[];
