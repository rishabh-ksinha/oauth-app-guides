// npm run score     runs the agent again on the apps a person checked, and counts how many main answers it gets right
import { investigate } from "../lib/agent.ts";
import { saved, score } from "../lib/library.ts";
import { look } from "../lib/look.ts";
import { Web } from "../lib/web.ts";

const total = { right: 0, wrong: 0, "left open": 0 };
for (const { found: { app }, fix } of saved.filter((s) => s.fix)) {
  try {
    for await (const e of investigate(app.name, look, new Web(process.env.PARALLEL_API_KEY))) {
      if ("error" in e) console.log(`${app.name}: ${e.error}`);
      if (!("guide" in e)) continue;
      const marks = score({ found: e.found, fix });
      for (const m of marks) total[m.result]++;
      console.log(`${app.name.padEnd(10)} ${marks.filter((m) => m.result === "right").length} of ${marks.length}  ${marks.filter((m) => m.result !== "right").map((m) => `${m.key}: said ${m.said}, ${m.result === "wrong" ? `should be ${fix!.truth[m.key].join(" or ")}` : m.result}`).join("; ")}`);
    }
  } catch (e) {
    console.log(`${app.name}: stopped halfway (${(e as Error).message})`);
  }
}
console.log(`${total.right} right, ${total.wrong} wrong, ${total["left open"]} left open`);
