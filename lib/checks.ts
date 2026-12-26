// Things our server can try for itself, without an account: does the provider really answer where the pages say it does?
import { open, htmlToText } from "./net.ts";
import { squash } from "./text.ts";
import type { Check } from "./types.ts";

/** Opens the page and looks for the line. True or false, or null when we can't read that page ourselves (many docs only load in a browser). */
export async function onPage(url: string, line: string, others: string[] = []): Promise<boolean | null> {
  try {
    const page = await open(url);
    if (page.status !== 200) return null;
    const text = squash(htmlToText(page.text) + " " + page.text.replace(/\\u003[ce]|\\n|\\/g, " "));
    if (text.includes(squash(line))) return true;
    return others.some((o) => o !== line && text.includes(squash(o))) ? false : null;
  } catch {
    return null;
  }
}

export type Settings = { host: string; pkce: boolean; refresh: boolean; register: boolean; authorize?: string };

export async function tryProvider(root: string, pages: string): Promise<{ checks: Check[]; settings: Settings[] }> {
  const urls = [...new Set(pages.match(/https:\/\/[^\s"'<>()\]|`\\]+/g) ?? [])].map((u) => u.replace(/[.,;:*]+$/, "")).filter((u) => !/[{}$[]|your|example|YOUR|%7B/.test(u));
  const authorize = urls.filter((u) => /\/(authorize|oauth2?\/(v\d\/)?auth|connect\/auth|oauth\/request)\b\/?(\?|$)/i.test(u)).map((u) => u.split("?")[0]);
  const best = authorize.sort((a, b) => authorize.filter((x) => x === b).length - authorize.filter((x) => x === a).length).find((u) => u.includes(root.split(".")[0]));

  const hosts = [...new Set([best && new URL(best).host, root, `accounts.${root}`, `login.${root}`, `auth.${root}`, `api.${root}`, `mcp.${root}`].filter(Boolean) as string[])];
  const found = await Promise.all(hosts.flatMap((host) => ["oauth-authorization-server", "openid-configuration"].map(async (file): Promise<Settings | null> => {
    try {
      const r = await open(`https://${host}/.well-known/${file}`, 4000);
      const j = JSON.parse(r.text);
      if (r.status !== 200 || !j.authorization_endpoint) return null;
      return { host, pkce: (j.code_challenge_methods_supported ?? []).includes("S256"), refresh: (j.grant_types_supported ?? []).includes("refresh_token"), register: Boolean(j.registration_endpoint), authorize: j.authorization_endpoint };
    } catch { return null; }
  })));
  const settings = found.filter((s): s is Settings => Boolean(s)).filter((s, i, all) => all.findIndex((x) => x.host === s.host) === i);

  const checks: Check[] = [];
  const door = best ?? settings.find((s) => !s.host.startsWith("mcp."))?.authorize?.split("?")[0];
  if (door) {
    const r = await open(door, 5000, false).catch(() => null);
    const ok = Boolean(r && r.status !== 404 && r.status !== 410 && r.status < 500);
    checks.push({ text: ok ? `The sign-in address answers` : `The sign-in address in the docs didn't answer us`, ok, url: door });
  }
  for (const s of settings) {
    checks.push({
      text: s.register && s.host.startsWith("mcp.") ? `Its MCP server lets a client register itself` : `Publishes its OAuth settings${s.pkce ? ", with PKCE" : ""}`,
      ok: true,
      url: `https://${s.host}`,
    });
  }
  return { checks, settings };
}
