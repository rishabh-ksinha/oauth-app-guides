import { investigate } from "../../../lib/agent.ts";
import { look } from "../../../lib/look.ts";
import { byKey } from "../../../lib/questions.ts";
import { Web } from "../../../lib/web.ts";
export const maxDuration = 300;
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const out: string[] = [];
  for (const name of (q.get("apps") ?? "Procore").split(",")) {
    const t = Date.now(), web = new Web();
    try {
      for await (const e of investigate(name, look, web)) {
        if ("log" in e) { if (q.has("log")) out.push(`  ${((Date.now() - t) / 1000).toFixed(1)}s ${e.log.text}${e.log.url ? `  ${e.log.url}` : ""}`); }
        else if ("error" in e) out.push(`!! ${name}: ${e.error}`);
        else if (q.has("json")) out.push(JSON.stringify(e.found));
        else {
          const g = e.guide;
          out.push(`== ${g.name} | ${g.website} | ${g.speed} | everyone: ${g.everyone.text} (${g.everyone.from}) | ${((Date.now() - t) / 1000).toFixed(1)}s | calls ${web.calls.parallel}+${web.calls.exa}`);
          for (const a of g.answers.filter((a) => byKey[a.key].main || a.level === "quoted" || (a.level !== "unsure" && a.value !== "no"))) out.push(`   ${a.key.padEnd(9)} ${a.value.padEnd(12)} ${a.confidence.toFixed(2)} ${a.level.padEnd(7)} ${a.source?.quote ? `“${a.source.quote}”${a.source.onPage ? " [seen]" : a.source.onPage === false ? " [NOT on page]" : ""}` : ""} ${a.source?.url ?? ""}${a.note ? " !" : ""}`);
          out.push(`   start: ${g.steps[0]?.link?.url} | checks: ${g.checks.map((c) => `${c.ok ? "ok" : "no"} ${c.url}`).join("; ")} | asks: ${g.unknown.length} | limits: ${JSON.stringify(e.found.limits)} | wait: ${e.found.waitLine ?? "-"}`);
        }
      }
    } catch (e) { out.push(`xx ${name}: ${e instanceof Error ? e.stack?.slice(0, 600) : e}`); }
    if (web.notes.length) out.push(`   notes: ${web.notes.join(" / ")}`);
  }
  return new Response(out.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8" } });
}
