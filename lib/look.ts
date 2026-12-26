// What our own server tries for itself, without an account: is the line really on that page,
// and does the provider answer where its docs say it does?
import { htmlToText, open } from "./net.ts";
import { squash } from "./text.ts";
import type { Look, Settings } from "./types.ts";

/** True, false, or null when we can't read the page ourselves. Many docs only load in a browser. */
async function onPage(html: string | null, line: string, nearby: string[]): Promise<boolean | null> {
  if (html === null) return null;
  const text = squash(htmlToText(html) + " " + html.replace(/\\u003[ce]|\\n|\\/g, " "));
  if (text.includes(squash(line))) return true;
  return nearby.some((o) => o !== line && text.includes(squash(o))) ? false : null;
}

export const look: Look = async ({ site, signIn, lines }) => {
  const pages = new Map<string, Promise<string | null>>();
  for (const { url } of lines) if (!pages.has(url)) pages.set(url, open(url).then((p) => (p.status === 200 ? p.text : null)).catch(() => null));

  const hosts = [...new Set([...(signIn ? [new URL(signIn).host] : []), site, `accounts.${site}`, `login.${site}`, `auth.${site}`, `api.${site}`, `mcp.${site}`])];
  const [seen, found] = await Promise.all([
    Promise.all(lines.map(async (l) => onPage(await pages.get(l.url)!, l.line, l.nearby))),
    Promise.all(hosts.flatMap((host) => ["oauth-authorization-server", "openid-configuration"].map((file) => published(host, file)))),
  ]);
  const settings = found.filter((s): s is Settings => Boolean(s)).filter((s, i, all) => all.findIndex((x) => x.host === s.host) === i);

  const all = settings.map((s) => ({
    text: s.register && s.host.startsWith("mcp.") ? "Its MCP server lets a client register itself" : `Publishes its OAuth settings${s.pkce ? ", with PKCE" : ""}`,
    ok: true,
    url: `https://${s.host}`,
  }));
  const checks = all.filter((c, i) => all.findIndex((x) => x.text === c.text) === i);
  const door = signIn ?? settings.find((s) => !s.host.startsWith("mcp."))?.authorize;
  if (door) {
    const r = await open(door, 5000, false).catch(() => null);
    const ok = Boolean(r && r.status !== 404 && r.status !== 410 && r.status < 500);
    checks.unshift({ text: ok ? "The sign-in address answers" : "The sign-in address in the docs didn't answer us", ok, url: door });
  }
  return { seen, checks, settings };
};

async function published(host: string, file: string): Promise<Settings | null> {
  try {
    const r = await open(`https://${host}/.well-known/${file}`, 4000);
    const j = JSON.parse(r.text);
    if (r.status !== 200 || !j.authorization_endpoint) return null;
    return { host, pkce: (j.code_challenge_methods_supported ?? []).includes("S256"), refresh: (j.grant_types_supported ?? []).includes("refresh_token"), register: Boolean(j.registration_endpoint), authorize: String(j.authorization_endpoint).split("?")[0] };
  } catch {
    return null;
  }
}
