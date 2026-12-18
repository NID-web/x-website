import type { CSSProperties, ReactNode } from "react";
import { SYSTEM } from "./tokens";

// A bar as long as a token. Its length is a custom property, the only thing an
// inline style may set (design/SYSTEM.md §13); `css` is what design/generate.py
// says to write for that token, a tile-scaled one included.
function Bar({ css }: { css: string }) {
  return (
    <div
      aria-hidden="true"
      className="h-icon-xs w-(--nid-bar) max-w-full shrink-0 bg-accent-primary"
      style={{ "--nid-bar": css } as CSSProperties}
    />
  );
}

function Note({ children }: { children: ReactNode }) {
  return <p className="font-body text-caption text-text-tertiary">{children}</p>;
}

function Rows({ rows }: { rows: { name: string; value: ReactNode; note?: string; demo?: ReactNode }[] }) {
  return (
    <ul className="flex flex-col">
      {rows.map((r) => (
        <li
          key={r.name}
          className="grid grid-cols-1 gap-x-6 gap-y-1 border-b border-border-faint py-2 tablet:grid-cols-3"
        >
          <span className="font-body text-caption-heavy text-text-primary">{r.name}</span>
          <span className="font-body text-caption text-text-secondary">{r.value}</span>
          <span className="flex flex-col gap-1">
            {r.note && <span className="font-body text-caption text-text-tertiary">{r.note}</span>}
            {r.demo}
          </span>
        </li>
      ))}
    </ul>
  );
}

function px(v: unknown): string {
  if (v && typeof v === "object") return Object.values(v).join(" / ");
  const s = String(v);
  return s.startsWith("tile:") ? `${s.slice(5)} × tile scale` : s;
}

export function Space() {
  return (
    <div className="flex flex-col gap-6">
      <Note>
        The scale, as Tailwind&apos;s 4px step: p-6 is 24px. Any spacing utility takes a step or a
        name below (design/SYSTEM.md §3).
      </Note>
      <Rows
        rows={SYSTEM.spacing.scale.map((s) => ({
          name: `${s.step}`,
          value: `${s.px}px`,
          demo: <Bar css={`var(--nid-space-${s.px})`} />,
        }))}
      />
      <Rows
        rows={SYSTEM.spacing.named.map((s) => ({
          name: s.name,
          value: px(s.value),
          note: s.note,
          demo: <Bar css={s.css} />,
        }))}
      />
    </div>
  );
}

export function Sizes() {
  return (
    <div className="flex flex-col gap-6">
      <Note>
        Every fixed dimension, by what it is, for w-, h-, size-, min- and max- (design/SYSTEM.md §4).
        Four values are desktop / laptop / tablet / phone. &ldquo;Scales&rdquo; marks a size that
        grows and shrinks with the tile scale inside a home tile or the menu drawer, as the
        spacing does; the rest are the same everywhere.
      </Note>
      <Rows
        rows={SYSTEM.sizes.map((s) => ({
          name: s.name,
          value: s.scales ? `${px(s.value)} · scales` : px(s.value),
          note: s.note,
          demo: <Bar css={s.css} />,
        }))}
      />
      <Rows
        rows={SYSTEM.containers.map((c) => ({
          name: `max-w-${c.name}`,
          value: c.value,
          note: c.note,
        }))}
      />
    </div>
  );
}

const BOX = "size-thumb shrink-0 border border-border-subtle bg-accent-subtle";

export function Radius() {
  return (
    <div className="flex flex-wrap gap-6">
      {SYSTEM.radius.map((r) => (
        <figure key={r.name} className="flex w-thumb-lg flex-col gap-2">
          <div className={`rounded-${r.name} ${BOX}`} />
          <figcaption className="font-body text-micro text-text-tertiary">
            rounded-{r.name} · {r.value}
            <br />
            {r.note}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

export function Strokes() {
  return (
    <div className="flex flex-col gap-6">
      <Note>Widths 0, 1, 2; focus offsets 1, 2, 12 (design/SYSTEM.md §6).</Note>
      <div className="flex flex-wrap gap-8">
        <figure className="flex flex-col gap-2">
          <div className="size-thumb border border-border-strong" />
          <figcaption className="font-body text-micro text-text-tertiary">border · 1</figcaption>
        </figure>
        <figure className="flex flex-col gap-2">
          <div className="size-thumb border-2 border-border-strong" />
          <figcaption className="font-body text-micro text-text-tertiary">border-2 · 2</figcaption>
        </figure>
        <figure className="flex flex-col gap-2">
          <div className="size-thumb outline-2 outline-offset-1 outline-border-primary" />
          <figcaption className="font-body text-micro text-text-tertiary">outline-offset-1</figcaption>
        </figure>
        <figure className="flex flex-col gap-2">
          <div className="size-thumb outline-2 outline-offset-2 outline-border-primary" />
          <figcaption className="font-body text-micro text-text-tertiary">outline-offset-2</figcaption>
        </figure>
        <figure className="flex flex-col gap-2">
          <div className="size-thumb outline-2 outline-offset-12 outline-border-primary" />
          <figcaption className="font-body text-micro text-text-tertiary">outline-offset-12</figcaption>
        </figure>
      </div>
    </div>
  );
}

export function Shadows() {
  return (
    <div className="flex flex-wrap gap-8">
      {SYSTEM.shadows.map((s) => (
        <figure key={s.name} className="flex w-thumb-lg flex-col gap-2">
          <div className={`shadow-${s.name} size-thumb bg-surface-raised`} />
          <figcaption className="font-body text-micro text-text-tertiary">
            shadow-{s.name}
            <br />
            {s.note}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

export function Blur() {
  return (
    <div className="flex flex-wrap gap-8">
      {SYSTEM.blur.map((b) => (
        <figure key={b.name} className="flex w-thumb-lg flex-col gap-2">
          <div className="relative size-thumb overflow-hidden border border-border-subtle">
            <span className="block font-primary text-h2 text-text-primary">NID</span>
            <div className={`backdrop-blur-${b.name} absolute inset-0`} />
          </div>
          <figcaption className="font-body text-micro text-text-tertiary">
            backdrop-blur-{b.name} · {b.value}
            <br />
            {b.note}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

export function Motion() {
  const { durations, easings, animations } = SYSTEM.motion;
  return (
    <div className="flex flex-col gap-6">
      <Note>
        Hover is a colour change, never a transform. Hover a swatch to see its speed or easing
        (design/SYSTEM.md §9).
      </Note>
      <Rows
        rows={durations.map((d) => ({
          name: d.class ? `duration-${d.name}` : d.name,
          value: `${d.ms}ms${d.class ? "" : " · CSS only"}`,
          note: d.note,
          demo: d.class ? (
            <div
              className={`duration-${d.name} h-icon-xs w-full bg-surface-raised transition-colors hover:bg-accent-primary`}
            />
          ) : undefined,
        }))}
      />
      <Rows
        rows={easings.map((e) => ({
          name: `ease-${e.name}`,
          value: e.value,
          note: e.note,
          demo: (
            <div
              className={`ease-${e.name} duration-slow h-icon-xs w-full bg-surface-raised transition-colors hover:bg-accent-primary`}
            />
          ),
        }))}
      />
      <Rows rows={animations.map((a) => ({ name: `animate-${a.name}`, value: a.value, note: a.note }))} />
    </div>
  );
}

export function Layers() {
  return (
    <Rows
      rows={SYSTEM.layers.map((l) => ({ name: `z-${l.name}`, value: String(l.value), note: l.note }))}
    />
  );
}

export function Aspects() {
  return (
    <div className="grid grid-cols-2 gap-6 laptop:grid-cols-4">
      {SYSTEM.aspects.map((a) => (
        <figure key={a.name} className="flex flex-col gap-2">
          <div className={`aspect-${a.name} w-full bg-accent-subtle`} />
          <figcaption className="font-body text-micro text-text-tertiary">
            aspect-{a.name} · {a.value}
            <br />
            {a.note}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

export function Breakpoints() {
  return (
    <Rows
      rows={SYSTEM.breakpoints.map((b) => ({
        name: b.name,
        value: b.name === "mobile" ? "below 668" : `from ${b.minViewport}px`,
        note: `${b.columns} columns, drawn at ${b.referenceWidth}px`,
      }))}
    />
  );
}
