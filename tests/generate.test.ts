import assert from "node:assert/strict";
import { test } from "node:test";
import type { Event } from "../lib/agent.ts";
import { withSpare } from "../lib/generate.ts";

const guide = { guide: { name: "Acme" }, found: {} } as unknown as Event;
async function* gives(...events: (Event | Error)[]) { for (const e of events) { if (e instanceof Error) throw e; yield e; } }
const step = { log: { text: "Reading" } };

async function run(first: (Event | Error)[], spare: (Event | Error)[]) {
  const out: Event[] = [];
  for await (const e of withSpare(() => gives(...first), () => gives(...spare), "Trying the other way")) out.push(e);
  return out;
}

test("one way is enough when it works", async () => {
  assert.deepEqual(await run([step, guide], [{ error: "never asked" }]), [step, guide]);
});

test("a busy, broken or half-finished run hands over to the spare", async () => {
  for (const bad of [[{ error: "slow down", busy: true }], [step, new Error("429")], [step]]) {
    const out = await run(bad, [guide]);
    assert.equal(out.at(-1), guide);
    assert.ok(out.some((e) => "log" in e && e.log.text === "Trying the other way"));
  }
});

test("an app that doesn't exist isn't looked up twice", async () => {
  const out = await run([{ error: "We couldn't find it" }], [guide]);
  assert.deepEqual(out, [{ error: "We couldn't find it" }]);
});

test("if both fail, it says so", async () => {
  for (const spare of [[new Error("b")], [step, new Error("b")], [step], []]) { // broken, or stopped halfway without a word
    const out = await run([new Error("a")], spare);
    assert.ok("error" in out.at(-1)!);
    assert.equal(out.filter((e) => "error" in e).length, 1);
  }
});
