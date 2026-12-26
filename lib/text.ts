// Plain text work: splitting pages into lines, trimming a quote, reading a waiting time out of a sentence.

/** Everything our server can say about a provider's addresses. */
export const TRIED = [
  "The sign-in address answers",
  "The sign-in address in the docs didn't answer",
  "The MCP server lets a client register itself",
  "The OAuth settings are published",
  "The OAuth settings are published, with PKCE",
];

export const squash = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "");

export function clean(s: string) {
  return s
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/[*`#\\]+|(?<![\w])_+|_+(?![\w])/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** "Xero" becomes "Xero's", and "QuickBooks" becomes "QuickBooks'". */
export const own = (name: string) => (/s$/i.test(name) ? `${name}'` : `${name}'s`);

/** What to call a page. Some come back with no title, or "N/A", so the end of the address has to do. */
export function titleOf(page: { url: string; title?: string }): string {
  const { hostname, pathname } = new URL(page.url);
  const repo = hostname === "github.com" ? pathname.split("/").filter(Boolean).slice(0, 2) : [];
  if (repo.length === 2) return `${repo.join("/")} on GitHub`;
  const title = (page.title ?? "").split(/\s[|–—-]\s/)[0].trim();
  if (title && !/^(n\/?a|none|null|undefined|untitled|index)$/i.test(title)) return title.slice(0, 90);
  const last = decodeURIComponent(pathname).split("/").filter(Boolean).at(-1)?.replace(/\.\w{2,5}$/, "").replace(/[-_]+/g, " ").trim();
  return last ? last.replace(/^./, (c) => c.toUpperCase()).slice(0, 90) : hostname.replace(/^www\./, "");
}

export type Line = { text: string; full: string }; // full = what the model reads. For a table row it has the column names in it

const cellsOf = (raw: string) => raw.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split("|").map((c) => clean(c));

/** Sentences and table rows worth quoting. "| Connections | 5 | 50 |" becomes "Connections: 5, 50",
 *  and the model reads it as "Connections: Starter 5, Core 50". */
export function toLines(page: string): Line[] {
  const out = new Map<string, Line>();
  const add = (text: string, full = text) => {
    const code = /^https?:|https?:\/\/(\S{40,}|\s)|[{}<>]|=>|\w=\w+&/.test(text);
    if (full.length >= 24 && full.length <= 420 && !code) out.set(text, { text, full });
  };
  let head: string[] = [];
  const rows = page.split(/\n+|\s\.\.\.\s/);
  rows.forEach((raw, i) => {
    if ((raw.match(/\|/g)?.length ?? 0) >= 2) {
      const cells = cellsOf(raw);
      if (cells.every((c) => /^[-: ]*$/.test(c))) return;
      if (/^[\s|:-]+$/.test(rows[i + 1] ?? "x") && rows[i + 1].includes("-")) { head = cells; return; }
      const [name, ...rest] = cells, label = (j: number) => (head[j + 1] && head[j + 1] !== rest[j] ? `${head[j + 1]} ` : "");
      if (rest.some(Boolean)) add(`${name}: ${rest.filter(Boolean).join(", ")}`, `${name}: ${rest.map((c, j) => c && `${label(j)}${c}`).filter(Boolean).join(", ")}`);
      return;
    }
    head = [];
    const text = clean(raw.replace(/^\s*[-+>|]+\s*/, ""));
    if (/^(summary|tl;?dr|abstract)\s*:/i.test(text)) return; // the text under it is what the provider stands by
    for (const s of text.split(/(?<=[.!?])\s+(?=[A-Z“"'(])/)) add(s.replace(/^[\s|•:.-]+|[\s|]+$/g, ""));
  });
  return [...out.values()];
}

/** At most 14 words, centred on the part that matters. Links carry people to the rest. */
export function shortQuote(line: string, hit?: RegExp, max = 14): string {
  const words = line.split(" ");
  if (words.length <= max) return /\b(you|the|an?|to|of|and|or|for|with|in|on|is|are|your|that|which|by|from|must)$/i.test(line) ? `${line}…` : line; // a page can break a sentence in half
  const at = hit ? line.slice(0, Math.max(0, line.search(hit))).split(" ").length - 1 : 0;
  const start = Math.max(0, Math.min(at - 4, words.length - max));
  const cut = words.slice(start, start + max).join(" ").replace(/:\d+\.$|[,;:(–-]+$/, ""); // "steps:1." is where a list began
  return `${start ? "…" : ""}${cut}${start + max < words.length ? "…" : ""}`;
}

const NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, ten: 10, twelve: 12 };
const VAGUE: Record<string, [number, number]> = { couple: [2, 3], few: [2, 4], several: [3, 6] };
const UNIT: Record<string, number> = { hour: 1 / 24, day: 1, week: 7, month: 30 };
const N = "(\\d+(?:\\.\\d+)?|one|two|three|four|five|six|seven|eight|ten|twelve|few|several|couple)";

const SPAN = new RegExp(`(up to|no more than|no longer than|at most|within|less than|under|at least|minimum of|around|about)?\\s*(?:an?\\s+)?${N}(?:\\s*(?:-|–|—|to|or|and)\\s*${N})?\\s*(?:of\\s+)?(business|working)?[\\s-]*(hour|day|week|month)s?\\b`, "i");

/** Waiting time in a sentence, in days. "24–48 hours" gives [1, 2]. With several in one line, the longest one counts:
 *  "10 business days for feedback, then up to 10 weeks" gives [0, 70], and a 0 reads as "up to". */
export function days(line: string): [number, number] | null {
  const all = [...line.toLowerCase().matchAll(new RegExp(SPAN.source, "gi"))].map((m): [number, number] => {
    const each = UNIT[m[5]] * (m[4] && m[5] === "day" ? 1.4 : 1);
    if (VAGUE[m[2]]) return [VAGUE[m[2]][0] * each, VAGUE[m[2]][1] * each];
    const n = (s: string) => NUM[s] ?? Number(s);
    const lo = n(m[2]) * each, hi = n(m[3] ?? m[2]) * each;
    const week = (d: number) => (each === 1.4 && d > 5 && d < 7 ? 7 : d); // four working days always fit in a week, and "6 days" next to them looks wrong
    return [/up to|no more|no longer|at most|within|less than|under/.test(m[1] ?? "") && !m[3] ? 0 : Math.max(1, week(lo)), week(hi)];
  });
  if (!all.length) return null;
  return [Math.round(Math.min(...all.map((x) => x[0]))), Math.max(1, Math.round(Math.max(...all.map((x) => x[1]))))];
}

/** [28, 42] gives "4 to 6 weeks". */
export function sayDays([a, b]: [number, number]): string {
  const unit = (d: number): [number, string] => (d < 14 && d !== 7 ? [d, "day"] : d > 84 || d % 30 === 0 ? [Math.round(d / 30), "month"] : [Math.round(d / 7), "week"]);
  const s = (n: number, u: string) => `${n} ${u}${n === 1 ? "" : "s"}`;
  const [y, uy] = unit(b);
  if (!a) return `up to ${s(y, uy)}`;
  if (a === b) return s(y, uy);
  const [x, ux] = b < 14 ? [a, "day"] : unit(a);
  if (b < 14) return `${a} to ${s(b, "day")}`;
  if (ux === uy) return x === y ? s(y, uy) : `${x} to ${s(y, uy)}`;
  return `${s(x, ux)} to ${s(y, uy)}`;
}

export function sayMinutes([a, b]: [number, number]): string {
  const one = (m: number) => (m < 60 ? `${m} min` : m < 480 ? `${+(m / 60).toFixed(m % 60 ? 1 : 0)} hour${m === 60 ? "" : "s"}` : `${+(m / 480).toFixed(m % 480 ? 1 : 0)} day${m === 480 ? "" : "s"}`);
  if (a === b) return one(a);
  const [x, y] = [one(a), one(b)];
  const [n, u] = x.split(" "), v = y.split(" ")[1];
  return u.replace(/s$/, "") === v.replace(/s$/, "") ? `${n} to ${y}` : `${x} to ${y}`;
}

export const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
