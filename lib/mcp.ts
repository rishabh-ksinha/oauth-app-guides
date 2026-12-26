// The smallest MCP client that works: one POST per call, to a public server.

/** The server said "slow down". `minutes` is how long it asked us to wait, when it says. */
export class Busy extends Error {
  minutes?: number;
  constructor(host: string, seconds?: number) {
    super(`${host} is busy`);
    if (seconds) this.minutes = Math.ceil(seconds / 60);
  }
}

export async function call(url: string, name: string, args: Record<string, unknown>, key?: string): Promise<any> {
  const { host } = new URL(url);
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(key ? { authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
    signal: AbortSignal.timeout(12_000),
  });
  const body = await res.text();
  if (res.status === 429) throw new Busy(host, Number(res.headers.get("retry-after")) || undefined);
  if (!res.ok) throw new Error(`${host} answered ${res.status}`);

  const data = body.split("\n").filter((l) => l.startsWith("data: ")).map((l) => l.slice(6)).join("");
  const { error, result } = JSON.parse(data || body);
  const text = result?.content?.map((c: { text?: string }) => c.text ?? "").join("\n") ?? "";
  if (error || result?.isError) {
    const why = error?.message ?? text;
    throw /rate.?limit|too many/i.test(why) ? new Busy(host) : new Error(why || `${name} failed`);
  }
  if (result.structuredContent) return result.structuredContent;
  try { return JSON.parse(text); } catch { return text; }
}
