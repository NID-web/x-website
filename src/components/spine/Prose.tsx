import clsx from "clsx";
import { Fragment, type ReactNode } from "react";

// THE body-copy renderer: every section body and standfirst on the site goes
// through here, clamped (ClampedProse) or not (SectionBody). A body string is
// paragraphs separated by blank lines, with a closed set of tags — p, ul, ol,
// li, strong, em, and a table (table, caption, thead, tbody, tr, th, td) —
// parsed into React elements. Anything else in the string is text: nothing is
// ever set as HTML (lib/content/format.ts, richParagraphs, tableBlock).
//
// Tables are KMC's (STAGE-0-NOTES §125): rates, timings and issue rules, which
// are tabular data, not a section type. Only th/td take attributes, and only
// scope, colspan and rowspan with a plain value; any other attribute makes the
// tag text, as an unknown tag is.

type Tag =
  | "p" | "ul" | "ol" | "li" | "strong" | "em"
  | "table" | "caption" | "thead" | "tbody" | "tr" | "th" | "td";
type Element = { tag: Tag; attrs: CellAttrs; children: Node[] };
type Node = string | Element;
type CellAttrs = { scope?: "col" | "row" | "colgroup" | "rowgroup"; colSpan?: number; rowSpan?: number };

const TOKEN =
  /<(\/?)(p|ul|ol|li|strong|em|table|caption|thead|tbody|tr|th|td)((?:\s+(?:scope|colspan|rowspan)="[a-z0-9]+")*)>/g;
const BLOCK = new Set<Tag>(["p", "ul", "ol"]);
const CELL = new Set<Tag>(["th", "td"]);

function cellAttrs(tag: Tag, raw: string): CellAttrs {
  const attrs: CellAttrs = {};
  if (!CELL.has(tag)) return attrs;
  for (const [, name, value] of raw.matchAll(/(scope|colspan|rowspan)="([a-z0-9]+)"/g)) {
    if (name === "scope" && /^(col|row|colgroup|rowgroup)$/.test(value!)) attrs.scope = value as CellAttrs["scope"];
    const n = Number(value);
    if (name === "colspan" && Number.isInteger(n) && n > 1) attrs.colSpan = n;
    if (name === "rowspan" && Number.isInteger(n) && n > 1) attrs.rowSpan = n;
  }
  return attrs;
}

/** The three entities the body string escapes, in the order that keeps
 *  "&amp;lt;" a literal "&lt;". */
const decode = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

function parse(chunk: string): Node[] {
  const root: Node[] = [];
  const stack: Element[] = [];
  const top = () => (stack.length ? stack[stack.length - 1]!.children : root);
  let last = 0;
  for (const m of chunk.matchAll(TOKEN)) {
    if (m.index! > last) top().push(decode(chunk.slice(last, m.index)));
    const tag = m[2] as Tag;
    // An attribute on a close tag, or on anything but a cell: not markup.
    if (m[3] && (m[1] || !CELL.has(tag))) {
      top().push(decode(m[0]));
      last = m.index! + m[0].length;
      continue;
    }
    if (!m[1]) {
      const node: Element = { tag, attrs: cellAttrs(tag, m[3] ?? ""), children: [] };
      top().push(node);
      stack.push(node);
    } else {
      // A close with no matching open is ignored; one that skips opens closes
      // them too, so bad nesting degrades to text in the nearest element.
      const at = stack.map((n) => n.tag).lastIndexOf(tag);
      if (at >= 0) stack.length = at;
    }
    last = m.index! + m[0].length;
  }
  if (last < chunk.length) top().push(decode(chunk.slice(last)));
  return root;
}

function inline(nodes: Node[], key = ""): ReactNode {
  // A lone string renders as exactly that text — no fragment, no key — so a
  // plain paragraph's HTML is what it was before lists existed.
  if (nodes.length === 1 && typeof nodes[0] === "string") return nodes[0];
  return nodes.map((n, i) =>
    typeof n === "string" ? (
      <Fragment key={`${key}${i}`}>{n}</Fragment>
    ) : n.tag === "strong" || n.tag === "em" ? (
      <n.tag key={`${key}${i}`}>{inline(n.children, `${key}${i}.`)}</n.tag>
    ) : n.tag === "ul" || n.tag === "ol" ? (
      list(n.tag, n.children, `${key}${i}`)
    ) : (
      // A p or li where only inline content belongs: its text, unwrapped.
      <Fragment key={`${key}${i}`}>{inline(n.children, `${key}${i}.`)}</Fragment>
    ),
  );
}

// Markers inherit the body colour; the 30px indent is the event board's.
const LIST = { ul: "list-disc pl-7.5", ol: "list-decimal pl-7.5" } as const;

function list(tag: "ul" | "ol", items: Node[], key: string, className?: string): ReactNode {
  const Tag = tag;
  return (
    <Tag key={key} className={clsx(LIST[tag], className)}>
      {items.map((item, i) =>
        typeof item === "object" && item.tag === "li" ? (
          <li key={i}>{inline(item.children, `${key}.${i}.`)}</li>
        ) : typeof item === "string" && !item.trim() ? null : (
          // Content between items that is not an item: kept, as an item.
          <li key={i}>{inline([item], `${key}.${i}.`)}</li>
        ),
      )}
    </Tag>
  );
}

// Rows, sections and cells only: whitespace between them is the author's
// layout, and React refuses a text node inside <table>, <tbody> or <tr>.
const elements = (nodes: Node[], tags: ReadonlySet<Tag>) =>
  nodes.filter((n): n is Element => typeof n === "object" && tags.has(n.tag));

const ROW = new Set<Tag>(["tr"]);
const BLOCK_P = new Set<Tag>(["p"]);
const SECTIONS = new Set<Tag>(["caption", "thead", "tbody", "tr"]);

// A cell's own paragraphs (a rate on two lines) stay paragraphs; a cell of
// inline text is that text.
function cell(node: Element, key: string): ReactNode {
  const Tag = node.tag as "th" | "td";
  const paragraphs = elements(node.children, BLOCK_P);
  const content = paragraphs.length
    ? paragraphs.map((p, i) => (
        <p key={i} className="not-first:mt-2">
          {inline(p.children, `${key}.${i}.`)}
        </p>
      ))
    : inline(node.children, `${key}.`);
  // 8px between columns, not 16: KMC's eight-column issue rules fit columns
  // 2–3 at 1440 (684px) with it and not without (STAGE-0-NOTES §125). Every
  // cell, the last included: under a rowspan the last cell of a row is not the
  // last column (the issue rules' second header row), so `last:pr-0` ran
  // "Periodicals" into the next column.
  return (
    <Tag
      key={key}
      {...node.attrs}
      className={clsx(
        "border-b border-border-subtle py-2 pr-2 text-left align-top",
        Tag === "th" ? "text-body-bold" : "text-body",
      )}
    >
      {content}
    </Tag>
  );
}

function rows(nodes: Node[], key: string) {
  return elements(nodes, ROW).map((tr, i) => (
    <tr key={i}>{elements(tr.children, CELL).map((c, j) => cell(c, `${key}.${i}.${j}`))}</tr>
  ));
}

// The wrapper scrolls sideways where the columns outgrow the body's width (an
// eight-column table on a phone), so the page never does. A scroller has to be
// reachable by keyboard to be scrolled by one, hence tabIndex; with a caption
// it is also a named region.
function table(node: Element, key: string, className?: string): ReactNode {
  const parts = elements(node.children, SECTIONS);
  const caption = parts.find((p) => p.tag === "caption");
  const label = caption && textOf(caption.children);
  const bare = rows(parts.filter((p) => p.tag === "tr"), `${key}.r`);
  return (
    <div
      key={key}
      tabIndex={0}
      {...(label ? { role: "region", "aria-label": label } : {})}
      className={clsx("overflow-x-auto", className)}
    >
      <table className="w-full border-collapse font-body text-text-primary">
        {caption && (
          <caption className="pb-2 text-left text-body-lg">{inline(caption.children, `${key}.c.`)}</caption>
        )}
        {parts.map((p, i) =>
          p.tag === "thead" ? (
            <thead key={i}>{rows(p.children, `${key}.h${i}`)}</thead>
          ) : p.tag === "tbody" ? (
            <tbody key={i}>{rows(p.children, `${key}.b${i}`)}</tbody>
          ) : null,
        )}
        {bare.length > 0 && <tbody>{bare}</tbody>}
      </table>
    </div>
  );
}

const textOf = (nodes: Node[]): string =>
  nodes.map((n) => (typeof n === "string" ? n : textOf(n.children))).join("").replace(/\s+/g, " ").trim();

export function Prose({
  text,
  blockClassName,
  spacing = "margin",
}: {
  /** Paragraphs separated by blank lines, as `Section.body` authors them. */
  text: string;
  /** Classes for every block — paragraphs and lists — where the container
   *  does not set the type itself. */
  blockClassName?: string;
  /** `margin`: the container spaces paragraphs with `[&>p+p]:mt-4` (it may be
   *  line-clamped, which drops a flex gap), so a list adds its own margins.
   *  `gap`: the container is a flex column with a gap. */
  spacing?: "margin" | "gap";
}) {
  const listSpacing = spacing === "margin" ? "not-first:mt-4 not-last:mb-4" : undefined;
  return text.split(/\n{2,}/).map((chunk, i) => {
    const nodes = parse(chunk);
    const only = nodes.length === 1 && typeof nodes[0] === "object" ? nodes[0] : undefined;
    if (only && (only.tag === "ul" || only.tag === "ol")) {
      return list(only.tag, only.children, String(i), clsx(blockClassName, listSpacing));
    }
    // The table sets its own type: Body/Base, not the paragraphs' Body/Large,
    // so eight columns fit in columns 2–3 at 1440.
    if (only?.tag === "table") return table(only, String(i), listSpacing);
    const children = only && BLOCK.has(only.tag) ? only.children : nodes;
    return (
      <p key={i} className={blockClassName}>
        {inline(children, `${i}.`)}
      </p>
    );
  });
}
