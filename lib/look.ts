// What our own server tries for itself, without an account: is the line really on that page,
// and does the provider answer where its docs say it does?
import { htmlToText, open } from "./net.ts";
import { squash, TRIED } from "./text.ts";
import type { Look, Settings } from "./types.ts";

type Seen = { text: string; moved: boolean; gone?: boolean } | null;
const GONE = (status?: number) => status === 404 || status === 410;
const path = (u: string) => new URL(u).pathname.toLowerCase().replace(/\/(en|en-us|en-gb)(?=\/|$)|\.(html?|md)$|\/+$/g, "");

/** True, false, or null when we can't read the page ourselves. Many docs only load in a browser.
 *  False also covers a page that now lands somewhere else: search engines keep serving pages the provider took down. */
function onPage(page: Seen, line: string, nearby: string[]): boolean | null {
  if (!page) return null;
  if (page.text.includes(squash(line))) return true;
  return page.moved || nearby.some((o) => o !== line && page.text.includes(squash(o))) ? false : null;
}

async function visit(url: string): Promise<Seen> {
  const p = await open(url).catch(() => null);
  if (GONE(p?.status)) return { text: "", moved: true, gone: true };
  if (p?.status !== 200) return null;
  return { text: squash(htmlToText(p.text) + " " + p.text.replace(/\\u003[ce]|\\n|\\/g, " ")), moved: path(p.url) !== path(url) };
}

export const look: Look = async ({ site, signIn, lines, pages: others = [] }) => {
  const pages = new Map<string, Promise<Seen>>();
  for (const { url } of lines) if (!pages.has(url)) pages.set(url, visit(url));

  const hosts = [...new Set([...(signIn ? [new URL(signIn).host] : []), site, `accounts.${site}`, `login.${site}`, `auth.${site}`, `api.${site}`, `mcp.${site}`])];
  const [seen, found, missing] = await Promise.all([
    Promise.all(lines.map(async (l) => onPage((await pages.get(l.url)) ?? null, l.line, l.nearby))),
    Promise.all(hosts.flatMap((host) => ["oauth-authorization-server", "openid-configuration"].map((file) => published(host, file)))),
    Promise.all(others.map(async (u) => (pages.has(u) ? (await pages.get(u))?.gone : GONE((await open(u, 5000, true, false).catch(() => null))?.status)))),
  ]);
  const settings = found.filter((s): s is Settings => Boolean(s)).filter((s, i, all) => all.findIndex((x) => x.host === s.host) === i);

  const all = settings.map((s) => ({
    text: s.register && s.host.startsWith("mcp.") ? TRIED[2] : s.pkce ? TRIED[4] : TRIED[3],
    ok: true,
    url: s.at,
  }));
  const checks = all.filter((c, i) => all.findIndex((x) => x.text === c.text) === i);
  const door = signIn ?? settings.find((s) => !s.host.startsWith("mcp."))?.authorize;
  if (door) {
    const r = await open(door, 5000, false).catch(() => null);
    const ok = Boolean(r && !GONE(r.status) && r.status < 500);
    checks.unshift({ text: ok ? TRIED[0] : TRIED[1], ok, url: door });
  }
  return { seen, checks, settings, gone: others.filter((_, i) => missing[i]) };
};

async function published(host: string, file: string): Promise<Settings | null> {
  try {
    const at = `https://${host}/.well-known/${file}`, r = await open(at, 4000);
    const j = JSON.parse(r.text);
    if (r.status !== 200 || !j.authorization_endpoint) return null;
    return { host, pkce: (j.code_challenge_methods_supported ?? []).includes("S256"), refresh: (j.grant_types_supported ?? []).includes("refresh_token"), register: Boolean(j.registration_endpoint), authorize: String(j.authorization_endpoint).split("?")[0], at };
  } catch {
    return null;
  }
}
