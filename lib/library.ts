// The saved guides. A file keeps what the agent found, untouched, and next to it what changed once the sources were checked.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import directory from "../data/directory.json" with { type: "json" };
import { compose, oneQuoteEach, type Found } from "./compose.ts";
import { MAIN } from "./questions.ts";
import { slugify, squash } from "./text.ts";
import type { Answer, Guide } from "./types.ts";

export type Fix = Omit<Partial<Guide>, "answers"> & {
  on: string; // the day it was checked
  truth: Record<string, string[]>; // for each main question, the answers the sources support
  answers?: (Partial<Answer> & { key: string })[];
};
export type Saved = { found: Found; fix?: Fix };

const dir = join(process.cwd(), "data", "guides");
export const saved: Saved[] = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")));

export function finish({ found, fix }: Saved): Guide {
  const guide = compose(found);
  if (!fix) return guide;
  const { on, truth: _, answers = [], ...rest } = fix;
  for (const k of Object.keys(rest) as (keyof typeof rest)[]) if (rest[k] === null) rest[k] = undefined; // null = take the agent's version out
  return { ...guide, ...rest, made: on, by: "checked", answers: oneQuoteEach(guide.answers.map((a) => { const now = answers.find((x) => x.key === a.key); return now ? { ...a, note: undefined, ...now } : a; })) };
}

/** Nearest first: how long until any customer can connect. Unpublished waits come last. */
export const distance = (g: Guide) => (g.speed === "no-app" ? -1 : g.speed === "capped" ? 0.5 : g.everyone.days ? g.everyone.days[1] : 1000) + (g.speed === "partner" || g.speed === "talk" ? 500 : 0) ;
export const library: Guide[] = saved.map(finish).sort((a, b) => distance(a) - distance(b) || a.name.localeCompare(b.name));

/** "Gmail" and "Google Calendar" both lead to the Google guide, because one OAuth app covers the family. */
export function findSaved(input: string): Guide | undefined {
  const want = squash(input.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/.*$/, ""));
  if (!want) return;
  const row = directory.toolkits.find((r) => squash(String(r[1])) === want || squash(String(r[0])) === want);
  return library.find((g) => squash(g.name) === want || squash(g.website) === want || g.slug === slugify(input)) ?? (row && library.find((g) => squash(g.name) === squash(String(row[2]))));
}

/** How the agent did on the main questions, before anything was fixed. */
export function score({ found, fix }: Saved) {
  return MAIN.map((q) => {
    const a = found.answers.find((x) => x.key === q.key)!;
    const result = a.level === "unsure" ? "left open" : fix!.truth[q.key].includes(a.value) ? "right" : "wrong";
    return { key: q.key, said: a.value, result } as const;
  });
}

export const counts = directory.counts;
export const first100 = directory.first;
