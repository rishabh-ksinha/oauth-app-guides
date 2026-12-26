import { investigate } from "../../../lib/agent.ts";
import { server } from "../../../lib/checks.ts";
import { byKey } from "../../../lib/questions.ts";
export const maxDuration = 300;
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  if (q.has("probe")) {
    const H = { "content-type": "application/json", accept: "application/json, text/event-stream" };
    const go = async (url: string, name: string, args: unknown) => {
      const t = Date.now();
      try {
        const r = await fetch(url, { method: "POST", headers: H, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) });
        return `${name} @ ${new URL(url).host}: ${r.status} ${Date.now() - t}ms retry-after=${r.headers.get("retry-after")} ${(await r.text()).slice(0, 420).replace(/\s+/g, " ")}`;
      } catch (e) { return `${name}: ${e}`; }
    };
    const D = { state: { provider: "Strava" }, questions: { a: { type: "noul", instructions: "Strava reviews apps before they can have many athletes" } } };
    const S = { objective: "Strava API athlete limit", search_queries: ["strava api athlete capacity limit"] };
    const ip = await fetch("https://api.ipify.org").then((r) => r.text()).catch(() => "?");
    return new Response([`ip ${ip}`, await go("https://mcp.parallel.ai/mcp", "web_decisions", D), await go("https://mcp.parallel.ai/mcp", "web_search", S), await go("https://search.parallel.ai/mcp", "web_search", { ...S, session_id: crypto.randomUUID() })].join("\n\n"));
  }
  const out: string[] = [];
  const one = async (name: string) => {
    const t = Date.now(); const o: string[] = [];
    try {
      for await (const e of investigate(name, server)) {
        if ("log" in e) { if (q.has("log")) o.push(`  ${((Date.now() - t) / 1000).toFixed(1)}s ${e.log.text}${e.log.url ? `  ${e.log.url}` : ""}`); }
        else if ("error" in e) o.push(`!! ${name}: ${e.error}`);
        else if (q.has("json")) o.push(JSON.stringify(e.guide));
        else {
          const g = e.guide;
          o.push(`== ${g.name} | ${g.website} | ${g.speed} | everyone: ${g.everyone.text} (${g.everyone.from}) | ${((Date.now() - t) / 1000).toFixed(1)}s`);
          for (const a of g.answers.filter((a) => byKey[a.key].main || (a.level !== "unsure" && a.value !== "no"))) o.push(`   ${a.key.padEnd(9)} ${a.value.padEnd(12)} ${a.confidence.toFixed(2)} ${a.level.padEnd(7)} ${a.source?.quote ? `“${a.source.quote}”${a.source.onPage ? " [seen]" : a.source.onPage === false ? " [NOT on page]" : ""}` : ""} ${a.source?.url ?? ""}${a.note ? " !" : ""}`);
          o.push(`   needs: ${g.needs.join(", ") || "-"} | portal: ${g.steps[0]?.link?.url} | shortcuts: ${g.shortcuts.length} | checks: ${g.checks.map((c) => `${c.ok ? "ok" : "no"} ${c.url}`).join("; ")} | asks: ${g.unknown.length} | limit: ${JSON.stringify(g.limit ?? null)}`);
        }
      }
    } catch (e) { o.push(`xx ${name}: ${e instanceof Error ? e.stack?.slice(0, 600) : e}`); }
    out.push(o.join("\n"));
  };
  const names = (q.get("apps") ?? "Procore").split(",");
  for (let i = 0; i < names.length; i += 2) await Promise.all(names.slice(i, i + 2).map(one));
  return new Response(out.join("\n\n"), { headers: { "content-type": "text/plain; charset=utf-8" } });
}
