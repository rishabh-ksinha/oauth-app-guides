// Runs the agent over a list of apps, slowly, and keeps what it found. Used for the drafts in data/drafts.json.
//   node scripts/batch.ts out.json 25 Procore Jobber ...      (25 seconds between apps)
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { investigate } from "../lib/agent.ts";
import { server } from "../lib/checks.ts";
import type { Found } from "../lib/compose.ts";

const [out, gap, ...names] = process.argv.slice(2);
const done: Record<string, Found> = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : {};
for (const name of names) {
  if (done[name]) continue;
  const t = Date.now();
  for (let go = 0; go < 3 && !done[name]; go++) {
    try {
      for await (const e of investigate(name, server)) {
        if ("found" in e) {
          done[name] = e.found;
          writeFileSync(out, JSON.stringify(done));
          console.log(`${name}: ${e.guide.speed}, ${e.guide.everyone.text}, ${((Date.now() - t) / 1000).toFixed(0)}s`);
        } else if ("error" in e) console.log(`${name}: ${e.error}`);
      }
    } catch (e) { console.log(`${name}: ${String(e).slice(0, 200)}`); }
    if (!done[name]) await new Promise((r) => setTimeout(r, 60_000 * (go + 1)));
  }
  await new Promise((r) => setTimeout(r, Number(gap) * 1000));
}
console.log(`finished, ${Object.keys(done).length} kept`);
