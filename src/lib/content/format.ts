import { NUMBERING_SYSTEM, formatterFor } from "@/i18n/format";

// Every date goes through next-intl's formatter (src/i18n/format.ts): India's
// zone, the page's language for the month (Hindi: जुलाई), the site's digits.
// Each part is formatted on its own and assembled here, because the boards set
// an order no locale's default gives ("July 23 2026", no comma).
function dateParts(iso: string, locale: string, day: "numeric" | "2-digit" = "numeric") {
  const format = formatterFor(locale);
  const date = new Date(iso);
  return {
    day: format.dateTime(date, { day, numberingSystem: NUMBERING_SYSTEM }),
    month: format.dateTime(date, { month: "long" }),
    year: format.dateTime(date, { year: "numeric", numberingSystem: NUMBERING_SYSTEM }),
  };
}

/** The card date. English as the boards set it, month first: "July 23 2026".
 *  Hindi day first, as NID's own Hindi writes dates ("7 अप्रैल 1958", the
 *  history page): "23 जुलाई 2026". */
export function formatDate(iso: string, locale: string): string {
  const { day, month, year } = dateParts(iso, locale);
  return locale === "en" ? `${month} ${day} ${year}` : `${day} ${month} ${year}`;
}

/** "04 February 2026" — an archive row's date as its board sets it: the article
 *  rail's order with a two-digit day. */
export function formatArchiveDate(iso: string, locale: string): string {
  const { day, month, year } = dateParts(iso, locale, "2-digit");
  return `${day} ${month} ${year}`;
}

// English day and month names, written out or already short ("Aug", "Sept.").
const DAY_NAME =
  /\b(Mon(?:day)?|Tue(?:s(?:day)?)?|Wed(?:nesday)?|Thu(?:r(?:s(?:day)?)?)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?)\b\.?/gi;
const MONTH_NAME =
  /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\b\.?/gi;

const titleCase = (word: string) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

// A day number's leading zero ("07"), but not a time's minutes ("10:05").
const PADDED_DAY = /(?<![\d:.])0(\d)(?!\d)/g;

/** A date as the home page's list tiles show it (STAGE-0-NOTES §147): days and
 *  months cut to three letters and no leading zero, "Friday, 07 August 2026" →
 *  "Fri, 7 Aug 2026". Works on the text, because the calendar's dates are the
 *  CMS's own wording (`heroText`, never parsed) and the FIXTURE's are the
 *  board's. Only English names match; any other language keeps its words. */
export function shortDate(text: string): string {
  const short = (name: string) => titleCase(name.slice(0, 3));
  return text.replace(DAY_NAME, short).replace(MONTH_NAME, short).replace(PADDED_DAY, "$1");
}

/** The year an NID reader sees for this instant — the year formatArchiveDate
 *  prints, so a row never sits under a year its own date contradicts. Latin
 *  digits whatever NUMBERING_SYSTEM says: it is the archive's grouping key,
 *  built without a locale, and also its heading. Devanagari digits would need
 *  the heading formatted where the locale is known. */
export function yearInIndia(iso: string): string {
  return formatterFor("en").dateTime(new Date(iso), { year: "numeric", numberingSystem: "latn" });
}

/** "22 January 2026", or a range — "30–31 October 2026", "30 October – 2
 *  November 2026" — the article rail's Date row as both boards set it: day
 *  first, which is not the cards' "July 23 2026". Hindi the same order. */
export function formatEventDate(start: string, locale: string, end?: string | null): string {
  const a = dateParts(start, locale);
  const one = `${a.day} ${a.month} ${a.year}`;
  if (!end) return one;
  const b = dateParts(end, locale);
  if (a.year !== b.year) return `${one} – ${b.day} ${b.month} ${b.year}`;
  if (a.month !== b.month) return `${a.day} ${a.month} – ${b.day} ${b.month} ${b.year}`;
  return a.day === b.day ? one : `${a.day}–${b.day} ${b.month} ${b.year}`;
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** TEXT blocks are HTML. A Standfirst renders plain text, so tags go and
 *  entities are decoded; the tag names come back so the log can say what went. */
export function plainText(html: string): { text: string; tags: string[] } {
  const tags = [
    ...new Set([...html.matchAll(/<\/?([a-z][a-z0-9]*)\b[^>]*>/gi)].map((m) => m[1]!.toLowerCase())),
  ];
  const text = html
    // A block boundary becomes a space; an inline tag (<strong>) goes without
    // one, or "<strong>NID</strong>." would read "NID ."
    .replace(/<\/?(p|div|br|li|ul|ol|h[1-6]|blockquote)\b[^>]*>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&([a-z]+);/gi, (m, e: string) => ENTITIES[e.toLowerCase()] ?? m)
    .replace(/\s+/g, " ")
    .trim();
  return { text, tags };
}

// An authored paragraph break, and nothing else:
//   a blank line          — two or more newlines with only whitespace between
//   `</p>` then `<p>`     — whitespace between allowed
//   two or more `<br>`s   — whitespace between allowed
// A LONE `<br>` stays a space, as in plainText: a section body renders
// paragraphs only, with no in-paragraph line break to carry it to, and turning
// it into a paragraph would invent a boundary the author did not write. Single
// newlines, other block tags and every inline tag are plainText's, unchanged.
const PARAGRAPH_BREAK = /\n[^\S\n]*\n\s*|<\/p\s*>\s*<p\b[^>]*>|(?:<br\s*\/?>\s*){2,}/gi;

// ── Rich section bodies ────────────────────────────────────────────────────
// A section body may carry a closed set of tags, rendered by Prose.tsx and
// nothing else: p, ul, ol, li, strong, em, and a table (tableBlock below). We
// set the list ourselves (the backend is frozen). The CMS sends only <strong>
// and <em> inline. It authors a list two ways: a TEXT block that is a <ul>/<ol>
// (International's "How We Collaborate", Ph.D's About — kept by richText, and
// each list made a body block of its own by richParagraphs; STAGE-0-NOTES
// §131), or a run of "- " TEXT blocks (joinBlocks below). Tables are
// fixture-only: richText drops a CMS document's table tags as it drops every
// tag outside this set, so the day the CMS sends KMC's tables it needs a rule
// of its own (STAGE-0-NOTES §125).
//
// The body STRING is markup-safe: text between allowed tags is entity-escaped
// (&, <, >), so a literal "<strong>" typed as text stays text. Prose decodes
// exactly those entities after it has parsed the tags.

const INLINE = new Set(["strong", "em"]);
const LIST_TAG = new Set(["ul", "ol", "li"]);
const escapeText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** One authored paragraph of CMS HTML as body markup: <strong>/<em> and
 *  ul/ol/li kept (attributes dropped), every other tag dropped, script and
 *  style with their content, text decoded then re-escaped. Whitespace as
 *  plainText. */
function richText(html: string): { text: string; tags: string[] } {
  const tags = new Set<string>();
  const cleaned = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, (_, t: string) => {
    tags.add(t.toLowerCase());
    return " ";
  });
  let out = "";
  let last = 0;
  for (const m of cleaned.matchAll(/<(\/?)([a-z][a-z0-9]*)\b[^>]*>/gi)) {
    out += escapeText(decodeRaw(cleaned.slice(last, m.index)));
    const name = m[2]!.toLowerCase();
    tags.add(name);
    if (INLINE.has(name) || LIST_TAG.has(name)) out += `<${m[1]}${name}>`;
    else out += /^(p|div|br|li|ul|ol|h[1-6]|blockquote)$/.test(name) ? " " : "";
    last = m.index! + m[0].length;
  }
  out += escapeText(decodeRaw(cleaned.slice(last)));
  // Collapse whitespace as plainText does, then pull it out of the tag edges
  // ("<strong> NID</strong>" reads the same, and keeps the output stable).
  const text = out
    .replace(/\s+/g, " ")
    .replace(/<(strong|em)> /g, " <$1>")
    .replace(/ <\/(strong|em)>/g, "</$1> ")
    .replace(/\s+/g, " ")
    .replace(/<(strong|em)><\/\1>/g, "")
    // List tags take no whitespace at their edges: Prose reads the space
    // between items as nothing, but inside an item it would lead the text.
    .replace(/ ?(<\/?(?:ul|ol|li)>) ?/g, "$1")
    .replace(/<li><\/li>/g, "")
    .trim();
  return { text, tags: [...tags] };
}

/** Entities decoded, tags untouched (there are none in a text run). */
function decodeRaw(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&([a-z]+);/gi, (m, e: string) => ENTITIES[e.toLowerCase()] ?? m);
}

/** A section body: each authored paragraph (PARAGRAPH_BREAK) as body markup,
 *  <strong>/<em> kept, joined by the blank line Prose splits on. Carries
 *  across the breaks an editor wrote and invents none — never a sentence
 *  splitter. Single-paragraph fields (a standfirst, a tile's statement) stay
 *  on plainText. */
export function richParagraphs(html: string): { text: string; tags: string[]; breaks: number } {
  // A list is a block of its own: Prose draws a chunk as a list only when the
  // list is the whole chunk, so "<p>Intro</p><ul>…</ul>" splits in two. Flat
  // lists only: the lazy match ends at the first close tag, so a nested list
  // would be split mid-list. No CMS document sends one (9 Dec 2026).
  const parts = html
    .replace(/<(ul|ol)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "\n\n$&\n\n")
    .split(PARAGRAPH_BREAK)
    .map(richText);
  const kept = parts.filter((p) => p.text);
  return {
    text: kept.map((p) => p.text).join("\n\n"),
    tags: [...new Set(parts.flatMap((p) => p.tags))],
    breaks: kept.length - 1,
  };
}

const LIST_ITEM = /^(?:-|•)\s+/;

/** TEXT blocks (each already richParagraphs'd) joined into one body. A run of
 *  TWO or more consecutive single-paragraph blocks led by "- " or "• " is one
 *  <ul>, markers stripped: that is how the CMS authors a list. A lone dash-led
 *  block stays a paragraph — one is not a list, and it may be a dash. No
 *  numbering is ever inferred. */
export function joinBlocks(texts: string[]): { body: string; lists: number } {
  const out: string[] = [];
  let lists = 0;
  for (let i = 0; i < texts.length; ) {
    let j = i;
    while (j < texts.length && LIST_ITEM.test(texts[j]!) && !texts[j]!.includes("\n\n")) j++;
    if (j - i >= 2) {
      out.push(`<ul>${texts.slice(i, j).map((t) => `<li>${t.replace(LIST_ITEM, "")}</li>`).join("")}</ul>`);
      lists++;
      i = j;
    } else {
      out.push(texts[i]!);
      i++;
    }
  }
  return { body: out.filter(Boolean).join("\n\n"), lists };
}

/** A table cell: plain text (escaped here), or several lines as paragraphs. */
export interface TableCell {
  text: string | string[];
  /** A header cell (`th`) and what it heads. */
  scope?: "col" | "row";
  colspan?: number;
  rowspan?: number;
}

/** A table as one body block, in Prose's table tags: one line, so the blank
 *  line Prose splits paragraphs on never falls inside it. A caption is the
 *  table's name, shown above it, and names its scroll region (Prose). */
export function tableBlock({ caption, head, body }: { caption?: string; head: TableCell[][]; body: TableCell[][] }): string {
  const cellOf = (c: TableCell) => {
    const tag = c.scope ? "th" : "td";
    const attrs =
      (c.scope ? ` scope="${c.scope}"` : "") +
      (c.colspan ? ` colspan="${c.colspan}"` : "") +
      (c.rowspan ? ` rowspan="${c.rowspan}"` : "");
    const text = Array.isArray(c.text) ? c.text.map((t) => `<p>${escapeText(t)}</p>`).join("") : escapeText(c.text);
    return `<${tag}${attrs}>${text}</${tag}>`;
  };
  const rows = (rs: TableCell[][]) => rs.map((r) => `<tr>${r.map(cellOf).join("")}</tr>`).join("");
  return (
    "<table>" +
    (caption ? `<caption><strong>${escapeText(caption)}</strong></caption>` : "") +
    `<thead>${rows(head)}</thead><tbody>${rows(body)}</tbody></table>`
  );
}
