import system from "@/lib/design-system.json";

// Motion that runs in script (the Web Animations API) reads the same tokens the
// CSS does, from the generated design-system.json, so a value is still set in
// one place: design/generate.py (design/SYSTEM.md §9).

export function durationMs(name: string): number {
  const d = system.motion.durations.find((x) => x.name === name);
  if (!d) throw new Error(`No duration token "${name}"`);
  return d.ms;
}

export const durationS = (name: string): number => durationMs(name) / 1000;

export function easing(name: string): string {
  const e = system.motion.easings.find((x) => x.name === name);
  if (!e) throw new Error(`No easing token "${name}"`);
  return e.value;
}

export function size(name: string): string {
  const s = system.sizes.find((x) => x.name === name);
  if (!s) throw new Error(`No size token "${name}"`);
  if (typeof s.value !== "string") throw new Error(`Size "${name}" is responsive: read it in CSS`);
  return s.value;
}

/** A size in px, for script that positions or measures. */
export function sizePx(name: string): number {
  const v = size(name);
  if (!v.endsWith("px")) throw new Error(`Size "${name}" is not in px`);
  return parseFloat(v);
}

/** A step of the spacing scale in px: space(4) is 16, as p-4 is. */
export function space(step: number): number {
  const s = system.spacing.scale.find((x) => Number(x.step) === step);
  if (!s) throw new Error(`No spacing step ${step}`);
  return s.px;
}
