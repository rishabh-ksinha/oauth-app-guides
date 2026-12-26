// Runs the agent in the visitor's own browser, so everyone gets their own share of the two free services.
// If the browser can't reach them, or has used up its share, the same agent runs on our server instead.
import { investigate, type Event } from "./agent.ts";
import type { Look } from "./types.ts";

const look: Look = async (job) => {
  const r = await fetch("/api/look", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(job), signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`look ${r.status}`);
  return r.json();
};

export async function* generate(app: string, serverFirst: boolean): AsyncGenerator<Event> {
  if (!serverFirst) {
    let blocked = false;
    try {
      for await (const e of investigate(app, look)) {
        if ("error" in e && e.busy) { blocked = true; break; }
        yield e;
      }
    } catch {
      blocked = true;
    }
    if (!blocked) return;
    yield { log: { kind: "doubt", text: "The search service didn't answer your browser. Starting again from our server" } };
  }

  const res = await fetch(`/api/guide?stream=1&app=${encodeURIComponent(app)}`);
  if (!res.ok || !res.body) {
    yield { error: res.status === 429 ? "That's a lot of guides in a few minutes. Give it ten and try again." : "Our server didn't answer. Try again in a minute." };
    return;
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    const lines = (rest + (value ?? "")).split("\n");
    rest = done ? "" : lines.pop()!;
    for (const l of lines) if (l.trim()) yield JSON.parse(l) as Event;
    if (done) return;
  }
}
