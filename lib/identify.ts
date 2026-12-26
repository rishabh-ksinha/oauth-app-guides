// From "procore" or "https://procore.com" to: which provider, which website, and what Composio already offers.
import directory from "../data/directory.json" with { type: "json" };
import { slugify, squash } from "./text.ts";
import type { Web } from "./web.ts";

type Row = [slug: string, name: string, provider: string, category: string, oauth: number, self: number, server: number, key: number, managed: number];
const rows = directory.toolkits as Row[];

export type App = {
  slug: string;
  name: string;
  website: string;
  brand: string;
  known: boolean; // in Composio's catalogue
  managed: boolean; // Composio lends its own approved app
  self?: string; // a toolkit where the client registers itself
  key: boolean; // an API key works too
  toolkits: number;
};

const TWO = /\.(co|com|net|org|gov|ac|edu|ne|or)\.[a-z]{2}$/;
export const rootOf = (host: string) => host.toLowerCase().split(".").slice(TWO.test(host) ? -3 : -2).join(".");
export const brandOf = (host: string) => rootOf(host).split(".")[0];

// Providers whose developer pages live on a sister site.
const SISTERS: Record<string, string[]> = {
  linkedin: ["microsoft"], instagram: ["facebook", "meta"], whatsapp: ["facebook", "meta"], facebook: ["meta"], meta: ["facebook"],
  gmail: ["google"], youtube: ["google"], twitter: ["x"], x: ["twitter"], outlook: ["microsoft"], intuit: ["quickbooks"], quickbooks: ["intuit"], jira: ["atlassian"], trello: ["atlassian"],
};
const HOSTS = /\.(github\.io|readme\.io|readme\.com|stoplight\.io|apiary\.io|zendesk\.com|freshdesk\.com|gitbook\.io|atlassian\.net|notion\.site|document360\.io|helpscoutdocs\.com|intercom\.help|redoc\.ly|mintlify\.app)$/;

/** Is this page written by the provider itself? Forums on their site don't count, because anyone can post there. */
export function isOfficial(url: string, brand: string): boolean {
  const u = new URL(url);
  const host = u.hostname.toLowerCase();
  const names = [brand, ...(SISTERS[brand] ?? [])];
  if (/(^|\.)(community|communities|forum|forums|discuss|ideas|answers|groups)\./.test(host) || /\/(community|forums?|discussions?|questions|ideas)\//i.test(u.pathname)) return false;
  if (host === "github.com" || host === "gist.github.com") return names.some((n) => n !== "github" && squash(u.pathname.split("/")[1] ?? "") === squash(n));
  if (HOSTS.test(host)) return names.some((n) => squash(host.split(".")[0]).includes(squash(n)));
  return names.includes(brandOf(host));
}

const looksLikeSite = (s: string) => /^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(s.trim());

export async function identify(input: string, web: Web): Promise<App | null> {
  const typed = input.trim().replace(/\s+/g, " ").slice(0, 80);
  if (squash(typed).length < 2 && !/^x$/i.test(typed)) return null;
  const site = looksLikeSite(typed) ? new URL(/^https?:/i.test(typed) ? typed : `https://${typed}`).hostname.replace(/^www\./, "") : "";
  const want = squash(site ? brandOf(site) : typed);

  const hits = rows.filter((r) => squash(r[1]) === want || squash(r[0]) === want || squash(r[2]) === want);
  const mine = hits.length ? rows.filter((r) => r[2] === hits[0][2]) : [];
  const exact = hits.find((r) => squash(r[1]) === want);
  const name = exact?.[1] ?? mine[0]?.[2] ?? (site ? brandOf(site).replace(/^./, (c) => c.toUpperCase()) : typed.replace(/^./, (c) => c.toUpperCase()));

  let website = site;
  if (!website) {
    const kind = (exact ?? mine[0])?.[3];
    const pages = await web.search(`${name}${kind ? ` (${kind})` : ""} official API and OAuth documentation for developers`, `The software product called ${name}. Its own website and developer docs come first. Leave out integration platforms, blogs and forums.`);
    const score = new Map<string, number>();
    pages.forEach((p, i) => {
      const root = rootOf(new URL(p.url).hostname);
      const b = squash(brandOf(root));
      const part = b.length >= want.length * 0.6 || b === squash(typed.split(" ")[0]) || mine.length > 0;
      const close = b === want ? 6 : (want.length > 3 ? b.includes(want) : b.startsWith(want)) || (b.length > 2 && want.includes(b) && part) ? 3 : mine.length || squash(p.title).includes(want) ? 0.5 : 0;
      if (!close) return; // a made-up name finds pages too, just not about it
      if (/^(github|medium|reddit|youtube|wikipedia|linkedin|stackoverflow|npmjs|composio|nango|zapier|apideck|merge|pipedream|postman|g2)\./.test(root) && close < 6) return;
      score.set(root, (score.get(root) ?? 0) + close + 1 / (i + 2));
    });
    const ranked = [...score].sort((a, b) => b[1] - a[1]).map(([root]) => root);
    if (!ranked.length) return null;
    website = ranked.find((r) => brandOf(r) === brandOf(ranked[0]) && r.endsWith(".com")) ?? ranked[0].replace(/^(.{4,})\.dev$/, "$1.com"); // slack.com, not slack.dev
  }

  // "procor" finds procore.com, so use the name the catalogue has for it.
  if (!mine.length) {
    const same = rows.find((r) => squash(r[2]) === squash(brandOf(website)));
    if (same && squash(same[2]) !== want) return identify(same[2], web);
  }

  const twin = rows.find((r) => r[5] && (squash(r[1]) === `${want}mcp` || squash(r[0]) === `${want}mcp`));
  return {
    slug: slugify(name),
    name,
    website,
    brand: brandOf(website),
    known: mine.length > 0,
    managed: mine.some((r) => r[8]),
    self: twin?.[1],
    key: mine.some((r) => r[7]),
    toolkits: mine.filter((r) => r[4]).length,
  };
}
