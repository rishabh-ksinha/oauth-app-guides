// A shared link carries the guide inside it, so there is no database and nothing to expire.
// It carries only the picked answers, short quotes and addresses. The page writes the words itself, and checks every value first.
import type { Found } from "./compose.ts";
import { brandOf, isOfficial } from "./official.ts";
import { QUESTIONS } from "./questions.ts";
import { TRIED } from "./text.ts";
import type { Answer, Level, Source } from "./types.ts";

const LEVELS: Level[] = ["tested", "quoted", "read", "unsure"];

async function pipe(bytes: Uint8Array<ArrayBuffer>, through: ReadableWritablePair<Uint8Array, BufferSource>, max = Infinity) {
  const reader = new Blob([bytes]).stream().pipeThrough(through).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) throw new Error("too big");
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

export async function pack(f: Found): Promise<string> {
  const urls: string[] = [];
  const u = (url?: string) => { if (!url) return -1; const i = urls.indexOf(url); return i >= 0 ? i : urls.push(url) - 1; };
  const small = {
    v: 1, d: f.made, a: [f.app.slug, f.app.name, f.app.website, f.app.brand, +f.app.known, +f.app.managed, f.app.self ?? "", +f.app.key, f.app.toolkits],
    q: f.answers.map((x) => [x.key, x.value, Math.round(x.confidence * 100), LEVELS.indexOf(x.level), u(x.source?.url), x.source?.quote ?? "", x.source?.onPage === undefined ? 2 : +x.source.onPage, x.note ? 1 : 0]),
    w: f.waitLine ?? "", l: (f.limits ?? []).map((x) => [x.number, u(x.url)]),
    c: f.checks.map((x) => [TRIED.indexOf(x.text), +x.ok, u(x.url)]), s: f.settings.map((x) => [x.host, +x.pkce, +x.refresh, +x.register]),
    ...(f.skips ? { o: 1 } : {}), k: [u(f.links.portal), u(f.links.create), u(f.links.review)], p: f.sources.map((x) => [u(x.url), x.title ?? ""]),
    u: urls,
  };
  const bytes = await pipe(new TextEncoder().encode(JSON.stringify(small)), new CompressionStream("deflate-raw"));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function unpack(link: string): Promise<Found> {
  if (!/^[A-Za-z0-9_-]{40,12000}$/.test(link)) throw new Error("not a guide link");
  const bytes = Uint8Array.from(atob(link.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const j = JSON.parse(new TextDecoder().decode(await pipe(bytes, new DecompressionStream("deflate-raw"), 60_000)));
  if (j.v !== 1) throw new Error("not a guide link");

  const text = (s: unknown, max: number) => String(s ?? "").replace(/[\u0000-\u001f<>]/g, " ").slice(0, max).trim();
  const host = (s: unknown) => (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(String(s)) ? String(s) : (() => { throw new Error("bad address"); })());
  const [slug, name, website, brand, known, managed, self, key, toolkits] = j.a;
  // A link can be made by anyone, so it may only point at the provider's own pages.
  const urls: (string | undefined)[] = j.u.slice(0, 60).map((s: string) => { const x = new URL(s); return x.protocol === "https:" && !x.username && s.length < 500 && isOfficial(s, text(brand, 60)) ? s : undefined; });
  const url = (i: number): string | undefined => urls[i];
  const answers: Answer[] = QUESTIONS.flatMap((q) => {
    const x = j.q.find((r: unknown[]) => r[0] === q.key);
    const fine = x && (x[1] === "unsure" || (q.options ? Object.hasOwn(q.options, x[1]) : x[1] === "yes" || x[1] === "no"));
    if (!fine) return [{ key: q.key, value: "unsure", confidence: 0, level: "unsure" as const }];
    const at = url(x[4]);
    const source: Source | undefined = at ? { url: at, official: true, ...(x[5] ? { quote: text(x[5], 180) } : {}), ...(x[6] === 2 ? {} : { onPage: x[6] === 1 }) } : undefined;
    return [{ key: q.key, value: x[1], confidence: Math.min(100, Math.max(0, Number(x[2]) || 0)) / 100, level: LEVELS[x[3]] === "quoted" && !source?.quote ? "read" : LEVELS[x[3]] ?? "unsure", ...(source ? { source } : {}), ...(x[7] ? { note: "Pages disagree on this one." } : {}) }];
  });
  if (!/^\d{4}-\d\d-\d\d$/.test(j.d) || brandOf(host(website)) !== brand) throw new Error("not a guide link");
  return {
    made: j.d,
    app: { slug: text(slug, 60).replace(/[^a-z0-9-]/g, ""), name: text(name, 60), website: host(website), brand: text(brand, 60), known: !!known, managed: !!managed, ...(self ? { self: text(self, 60) } : {}), key: !!key, toolkits: Number(toolkits) || 0 },
    answers,
    ...(j.w ? { waitLine: text(j.w, 420) } : {}),
    limits: j.l.slice(0, 12).filter((x: unknown[]) => /^\d{1,6}$/.test(String(x[0]))).map((x: [string, number]) => ({ number: String(x[0]), url: url(x[1]) ?? "" })),
    ...(j.o ? { skips: true } : {}),
    checks: j.c.slice(0, 8).filter((x: number[]) => TRIED[x[0]]).map((x: number[]) => ({ text: TRIED[x[0]], ok: !!x[1], url: url(x[2]) })),
    settings: j.s.slice(0, 8).map((x: [string, number, number, number]) => ({ host: host(x[0]), pkce: !!x[1], refresh: !!x[2], register: !!x[3] })),
    links: { portal: url(j.k[0]), create: url(j.k[1]), review: url(j.k[2]) },
    sources: j.p.slice(0, 10).flatMap((x: [number, string]) => (url(x[0]) ? [{ url: url(x[0])!, title: text(x[1], 90), official: true }] : [])),
  };
}
