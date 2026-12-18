import clsx from "clsx";
import { BREAKPOINTS, FAMILY_CLASS, SYSTEM } from "./tokens";

type Cell = (typeof SYSTEM.type.styles)[number];

const SAMPLE = "National Institute of Design";

function Readout({ cell }: { cell: Cell }) {
  const sizes = BREAKPOINTS.map(
    (bp) =>
      `${cell.size[bp as keyof typeof cell.size]}/${cell.lineHeight[bp as keyof typeof cell.lineHeight]}`,
  );
  return (
    <span>
      {sizes.join(" · ")} · tracking {cell.tracking}
    </span>
  );
}

// Every size step at every weight of its family (design/SYSTEM.md §2.3). One
// block per step: its values per breakpoint, then a line set in each cell.
export function TypeMatrix() {
  const families = Object.fromEntries(SYSTEM.type.families.map((f) => [f.key, f]));
  return (
    <div className="flex flex-col gap-12">
      <div className="flex flex-col gap-2">
        <p className="font-body text-caption text-text-tertiary">
          Sizes are desktop · laptop · tablet · phone, size/line height in px. text-&lt;step&gt; is
          the step at its own weight; text-&lt;step&gt;-&lt;weight&gt; at any other weight of its
          family. No component sets a font size, line height, tracking or weight.
        </p>
        <dl className="flex flex-col gap-1">
          {SYSTEM.type.families.map((f) => (
            <div key={f.key} className="flex flex-wrap gap-x-4 gap-y-1">
              <dt className="font-body text-caption-heavy text-text-primary">{f.label}</dt>
              <dd className="font-body text-caption text-text-secondary">
                {f.weights.map((w) => `${w.name} ${w.value}`).join(" · ")}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {SYSTEM.type.steps.map((step) => {
        const cells = SYSTEM.type.styles.filter((c) => c.step === step.key);
        const base = cells.find((c) => c.default);
        return (
          <section
            key={step.key}
            className="flex flex-col gap-4 border-t border-border-subtle pt-4"
            data-nid-type-step={step.key}
          >
            <header className="flex flex-col gap-1">
              <h3 className="font-primary text-h6 text-text-primary">text-{step.key}</h3>
              <p className="font-body text-caption text-text-tertiary">
                {step.figma} · {families[step.font]?.label} · {step.default}
                {base && (
                  <>
                    {" · "}
                    <Readout cell={base} />
                  </>
                )}
              </p>
            </header>
            <ul className="flex flex-col gap-3">
              {cells.map((cell) => (
                <li key={cell.class} className="flex flex-col gap-1" data-nid-type-cell={cell.class}>
                  <span className="font-body text-micro text-text-quaternary">
                    {cell.class} · {cell.weight} {cell.weightValue}
                    {cell.figma && cell.figma !== step.figma && (
                      <>
                        {" · "}from {cell.figma}: <Readout cell={cell} />
                      </>
                    )}
                  </span>
                  <span
                    className={clsx(
                      FAMILY_CLASS[cell.font],
                      cell.class,
                      cell.italic && "italic",
                      cell.upper && "uppercase",
                      "text-text-primary",
                    )}
                  >
                    {SAMPLE}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
