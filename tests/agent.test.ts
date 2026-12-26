import assert from "node:assert/strict";
import { test } from "node:test";
import { investigate, type Event } from "../lib/agent.ts";
import { Busy } from "../lib/mcp.ts";
import { FakeWeb, look } from "./fake.ts";

const CAPPED = { oauth: "user", create: "self", sandbox: "yes", gate: "cap", wait: "weeks2", cost: "unpublished" };
const LINES = { gate: "limited to 25", wait: "up to 2 weeks", create: "Any developer can create" };

async function run(web: FakeWeb, seen: boolean | null = true, input = "acmecrm.com") {
  const events: Event[] = [];
  for await (const e of investigate(input, look(seen), web)) events.push(e);
  const last = events.at(-1)!;
  return { log: events.flatMap((e) => ("log" in e ? [e.log.text] : [])), guide: "guide" in last ? last.guide : undefined, error: "error" in last ? last : undefined };
}

test("writes a guide from the provider's own lines", async () => {
  const { guide: g } = await run(new FakeWeb(CAPPED, LINES));
  assert.equal(g!.speed, "capped");
  assert.equal(g!.limit?.text, "25 before approval");
  assert.equal(g!.everyone.text, "up to 2 weeks");
  assert.equal(g!.everyone.from, "provider");
  assert.equal(g!.steps[0].link?.url, "https://build.acmecrm.com/apps");
  assert.ok(g!.steps.some((s) => s.who === "you") && g!.steps.some((s) => s.who === "agent"));
});

test("a waiting time nobody wrote down is left open, and goes into the email", async () => {
  const { guide: g } = await run(new FakeWeb(CAPPED, { ...LINES, wait: "" }));
  assert.equal(g!.everyone.text, "They don't say");
  assert.match(g!.email!, /How long does the review usually take/);
});

test("a line the second judge doesn't believe is thrown out", async () => {
  const { guide: g, log } = await run(new FakeWeb(CAPPED, LINES, ["wait"]));
  assert.equal(g!.everyone.from, "none");
  assert.ok(log.some((l) => /threw out 1/.test(l)));
});

test("if the chosen line about waiting is wrong, the next one gets its turn", async () => {
  const { guide: g } = await run(new FakeWeb(CAPPED, { ...LINES, wait: "", spare: "yes" }));
  assert.equal(g!.everyone.text, "up to 2 weeks");
  assert.equal(g!.everyone.from, "provider");
});

test("a line that isn't on the page any more is thrown out", async () => {
  const { guide: g } = await run(new FakeWeb(CAPPED, LINES), false);
  assert.ok(g!.answers.every((a) => !a.source?.quote));
  assert.equal(g!.everyone.text, "They don't say");
});

test("a review you can skip isn't in the way", async () => {
  const web = (distrust: string[] = []) => new FakeWeb({ ...CAPPED, gate: "review", open: "yes" }, { gate: "requires a review", open: "without a review" }, distrust);
  const { guide: g } = await run(web(["limit"]));
  assert.equal(g!.speed, "today");
  assert.match(g!.why, /only reviews apps that go in its marketplace/);
  assert.ok(g!.steps.some((s) => /pick private or unlisted/.test(s.body)));
  assert.equal((await run(web())).guide!.speed, "capped"); // private apps can have a limit too
  const { guide: doubted } = await run(web(["open"])); // no line we believe, so the review stays
  assert.equal(doubted!.speed, "review");
});

test("no OAuth means no app to create", async () => {
  const { guide: g } = await run(new FakeWeb({ ...CAPPED, oauth: "key" }));
  assert.equal(g!.speed, "no-app");
  assert.equal(g!.headline, "No OAuth app to create.");
});

test("a made-up name is refused instead of guessed", async () => {
  const { error, guide } = await run(new FakeWeb(CAPPED), true, "Qwzxblorp Ledger");
  assert.equal(guide, undefined);
  assert.match(error!.error, /couldn't find an app/);
});

test("being told to slow down says so, with the time", async () => {
  const web = new FakeWeb(CAPPED);
  web.ask = async () => { throw new Busy("mcp.parallel.ai", 1500); };
  const { error } = await run(web);
  assert.ok(error!.busy);
  assert.match(error!.error, /25 minutes/);
});
