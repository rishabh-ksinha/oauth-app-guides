// The smallest MCP client that works. It talks to free public servers, so there are no keys anywhere.

type Json = Record<string, any>;

async function post(url: string, body: Json, session?: string, ms = 25_000) {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(session ? { "mcp-session-id": session } : {}),
    },
    body: JSON.stringify({ jsonrpc: "2.0", ...body }),
    signal: AbortSignal.timeout(ms),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  const data = text.split("\n").filter((l) => l.startsWith("data: ")).map((l) => l.slice(6)).join("");
  const raw = data || text;
  return { json: raw.trim() ? JSON.parse(raw) : {}, session: res.headers.get("mcp-session-id") ?? session };
}

export class Mcp {
  url: string;
  session?: string;
  ready?: Promise<void>;

  constructor(url: string) {
    this.url = url;
  }

  start() {
    this.ready ??= post(this.url, {
      id: 0,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "oauth-app-guides", version: "1.0" } },
    })
      .then((r) => { this.session = r.session; })
      .catch((e) => { this.ready = undefined; throw e; });
    return this.ready;
  }

  async call(name: string, args: Json): Promise<any> {
    await this.start();
    const { json } = await post(this.url, { id: 1, method: "tools/call", params: { name, arguments: args } }, this.session);
    if (json.error) throw new Error(json.error.message);
    const r = json.result ?? {};
    const text = r.content?.[0]?.text ?? "";
    if (r.isError) throw new Error(text || `${name} failed`);
    if (r.structuredContent) return r.structuredContent;
    try { return JSON.parse(text); } catch { return text; }
  }
}
