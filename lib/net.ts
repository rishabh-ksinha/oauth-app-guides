// Everything our own server opens goes through here. People type in any website, so we only touch public https pages.
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const UA = "Mozilla/5.0 (compatible; oauth-app-guides/1.0; one-off check for a developer)";

export function privateIp(ip: string): boolean {
  if (ip.includes(":")) {
    const v = ip.toLowerCase();
    if (v.startsWith("::ffff:") && v.includes(".")) return privateIp(v.slice(7));
    return !/^[23]/.test(v); // only global unicast
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && (b === 168 || b === 0)) || (a === 198 && (b === 18 || b === 19));
}

export async function publicUrl(raw: string): Promise<URL> {
  const u = new URL(raw);
  const host = u.hostname;
  if (u.protocol !== "https:" || u.username || (u.port && u.port !== "443") || isIP(host.replace(/^\[|\]$/g, "")) || !host.includes(".") || /\.(local|internal|localhost|test|example|invalid)$/i.test(host)) throw new Error("not a public https page");
  const ips = await lookup(host, { all: true });
  if (!ips.length || ips.some((i) => privateIp(i.address))) throw new Error("not a public address");
  return u;
}

/** Opens a page, following at most four redirects and checking each one. Reads at most 1.5 MB. */
export async function open(raw: string, ms = 7000, follow = true, read = true): Promise<{ status: number; url: string; text: string; location?: string }> {
  let url = raw;
  for (let hop = 0; hop < 5; hop++) {
    const u = await publicUrl(url);
    const res = await fetch(u, { redirect: "manual", headers: { "user-agent": UA, accept: "text/html,application/json;q=0.9,*/*;q=0.5" }, signal: AbortSignal.timeout(ms) });
    const to = res.headers.get("location");
    if (to && res.status >= 300 && res.status < 400) {
      const next = new URL(to, u).href;
      if (!follow) return { status: res.status, url, text: "", location: next };
      url = next;
      await res.body?.cancel();
      continue;
    }
    if (!read) { await res.body?.cancel(); return { status: res.status, url, text: "" }; }
    const reader = res.body?.getReader();
    const parts: Uint8Array[] = [];
    let size = 0;
    while (reader && size < 1_500_000) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      size += value.length;
    }
    await reader?.cancel().catch(() => {});
    return { status: res.status, url, text: Buffer.concat(parts).toString("utf8") };
  }
  throw new Error("too many redirects");
}

export function htmlToText(html: string) {
  return html
    .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;|&#34;/g, '"').replace(/&#x27;|&#39;|&rsquo;/g, "'").replace(/&[a-z]+;|&#x?[0-9a-f]+;/gi, " ")
    .replace(/\s+/g, " ");
}
