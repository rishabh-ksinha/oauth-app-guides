// npm run guide -- "Procore"     prints what the agent did and the guide it wrote
import { investigate } from "../lib/agent.ts";
import { server } from "../lib/checks.ts";
import { byKey } from "../lib/questions.ts";

const short = process.argv.includes("--short");
for (const name of process.argv.slice(2).filter((a) => !a.startsWith("--"))) {
  const t = Date.now();
  for await (const e of investigate(name, server)) {
    if ("log" in e) { if (!short) console.log(`  ${e.log.text}${e.log.url ? `  ${e.log.url}` : ""}`); }
    else if ("error" in e) console.log(`!! ${name}: ${e.error}`);
    else {
      const g = e.guide;
      console.log(`== ${g.name} | ${g.website} | ${g.speed} | ${g.headline} | everyone: ${g.everyone.text} (${g.everyone.from}) | ${((Date.now() - t) / 1000).toFixed(1)}s`);
      for (const a of g.answers.filter((a) => byKey[a.key].main || (a.level !== "unsure" && a.value !== "no"))) console.log(`   ${a.key.padEnd(9)} ${a.value.padEnd(12)} ${a.confidence.toFixed(2)} ${a.level.padEnd(7)} ${a.source?.quote ? `“${a.source.quote}”${a.source.onPage ? " [seen]" : a.source.onPage === false ? " [NOT on page]" : ""}` : ""} ${a.source?.url ?? ""}${a.note ? " !" : ""}`);
      console.log(`   needs: ${g.needs.join(", ") || "-"} | portal: ${g.answers && g.steps[0]?.link?.url} | shortcuts: ${g.shortcuts.length} | checks: ${g.checks.map((c) => `${c.ok ? "ok" : "no"} ${c.url}`).join("; ")} | asks: ${g.unknown.length}`);
    }
  }
}
