// Runs the agent on our server when it has a key. Without one it runs in the visitor's own browser, so everyone gets
// their own share of the free limits. Each is the other's spare.
import { investigate, type Event } from "./agent.ts";
import type { Look } from "./types.ts";

type Run = AsyncGenerator<Event>;

const look: Look = async (job) => {
  const r = await fetch("/api/look", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(job), signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`look ${r.status}`);
  return r.json();
};

const inBrowser = (app: string): Run => investigate(app, look);

async function* onServer(app: string): Run {
  const res = await fetch(`/api/guide?stream=1&app=${encodeURIComponent(app)}`);
  if (!res.ok || !res.body) throw new Error(`guide ${res.status}`);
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

/** Runs the first. If it breaks, stops halfway or is told to slow down, says so and runs the spare. */
export async function* withSpare(first: () => Run, spare: () => Run, note: string): Run {
  try {
    for await (const e of first()) {
      if ("error" in e && e.busy) break;
      yield e;
      if ("guide" in e || "error" in e) return;
    }
  } catch { /* the spare gets its turn */ }
  yield { log: { kind: "doubt", text: note } };
  try {
    for await (const e of spare()) {
      yield e;
      if ("guide" in e || "error" in e) return;
    }
  } catch { /* said below */ }
  yield { error: "We couldn't finish this one. Try again in a minute." };
}

export const generate = (app: string, serverFirst: boolean): Run => serverFirst
  ? withSpare(() => onServer(app), () => inBrowser(app), "Our server is busy. Starting again in your browser")
  : withSpare(() => inBrowser(app), () => onServer(app), "The search service didn't answer your browser. Starting again from our server");
