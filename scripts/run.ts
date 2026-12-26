// npm run guide -- Procore     prints what the agent did and the guide it wrote
//   --short   leaves out the steps       --save out.json   keeps what it found
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { investigate } from "../lib/agent.ts";
import { look } from "../lib/look.ts";
import { byKey } from "../lib/questions.ts";
import { Web } from "../lib/web.ts";

const args = process.argv.slice(2);
const short = args.includes("--short"), save = args.includes("--save") ? args[args.indexOf("--save") + 1] : "";
const names = args.filter((a) => !a.startsWith("--") && a !== save);
const kept = save && existsSync(save) ? JSON.parse(readFileSync(save, "utf8")) : {};

for (const name of names) {
  if (kept[name]) continue;
  const t = Date.now(), web = new Web(process.env.PARALLEL_API_KEY);
  for await (const e of investigate(name, look, web)) {
    if ("log" in e) { if (!short) console.log(`  ${((Date.now() - t) / 1000).toFixed(1).padStart(5)}s ${e.log.text}${e.log.url ? `  ${e.log.url}` : ""}`); continue; }
    if ("error" in e) { console.log(`!! ${name}: ${e.error}`); continue; }
    const g = e.guide;
    console.log(`== ${g.name} | ${g.website} | ${g.speed} | everyone: ${g.everyone.text} (${g.everyone.from}) | ${((Date.now() - t) / 1000).toFixed(1)}s | calls ${web.calls.parallel}+${web.calls.exa}`);
    for (const a of g.answers.filter((a) => byKey[a.key].main || a.level === "quoted" || (a.level !== "unsure" && a.value !== "no")))
      console.log(`   ${a.key.padEnd(9)} ${a.value.padEnd(12)} ${a.confidence.toFixed(2)} ${a.level.padEnd(7)} ${a.source?.quote ? `“${a.source.quote}”${a.source.onPage ? " [seen]" : a.source.onPage === false ? " [NOT on page]" : ""}` : ""} ${a.source?.url ?? ""}${a.note ? " !" : ""}`);
    console.log(`   start: ${g.steps[0]?.link?.url} | checks: ${g.checks.map((c) => `${c.ok ? "ok" : "no"} ${c.url}`).join("; ")} | asks: ${g.unknown.length} | limits: ${JSON.stringify(e.found.limits)} | wait: ${e.found.waitLine ?? "-"}`);
    if (save) { kept[name] = e.found; writeFileSync(save, JSON.stringify(kept)); }
  }
  if (web.notes.length) console.log("   notes:", web.notes.join(" / "));
}
