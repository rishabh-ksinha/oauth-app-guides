import assert from "node:assert/strict";
import { test } from "node:test";
import { investigate, type Event } from "../lib/agent.ts";
import { compose } from "../lib/compose.ts";
import { Busy } from "../lib/mcp.ts";
import { told } from "../lib/questions.ts";
import { BESIDE, FakeWeb, look, PAGES, SLOWER } from "./fake.ts";

const CAPPED = { oauth: "user", create: "self", sandbox: "yes", gate: "cap", wait: "weeks2", cost: "unpublished" };
const LINES = { gate: "limited to 25", wait: "up to 2 weeks", create: "Any developer can create" };

async function run(web: FakeWeb, seen: boolean | null = true, input = "acmecrm.com") {
  const events: Event[] = [];
  for await (const e of investigate(input, look(seen), web)) events.push(e);
  const last = events.at(-1)!;
  return { log: events.flatMap((e) => ("log" in e ? [e.log.text] : [])), guide: "guide" in last ? last.guide : undefined, found: "guide" in last ? last.found : undefined, error: "error" in last ? last : undefined };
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
  assert.equal(g!.everyone.text, "No date found");
  assert.equal(g!.answers.find((a) => a.key === "wait")!.value, "unsure"); // the guess stays out of the guide
  assert.equal((await run(new FakeWeb({ ...CAPPED, wait: "unpublished" }, { ...LINES, wait: "" }))).guide!.everyone.text, "They don't say");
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

test("two waiting times on their own pages: plan for the longer one, and say they disagree", async () => {
  const { guide: g, log } = await run(new FakeWeb(CAPPED, LINES, [], [...PAGES, SLOWER]));
  assert.equal(g!.everyone.text, "up to 6 weeks"); // not the 9 weeks, which the second judge says is about something else
  assert.match(g!.answers.find((a) => a.key === "wait")!.note!, /disagree/);
  assert.ok(log.some((l) => /two waiting times, up to 2 weeks and up to 6 weeks/.test(l)));
});

test("a quote has to say what it's there to prove", async () => {
  const quote = async (key: string, value: string, line: string) => (await run(new FakeWeb({ ...CAPPED, [key]: value }, { ...LINES, [key]: line }, [], [...PAGES, BESIDE]))).guide!.answers.find((a) => a.key === key)!.source?.quote;
  assert.equal(await quote("cost", "unpublished", "commission fee"), undefined); // "They don't say" has nothing to show
  assert.match((await quote("cost", "review", "commission fee"))!, /commission fee/);
  assert.equal(await quote("open", "no", "direct link"), undefined); // that line doesn't say no
  assert.match((await quote("open", "no", "can't be shared"))!, /can't be shared/);
});

test("it doesn't point at a page that's about something else", async () => {
  const beside = [
    { url: "https://www.acmecrm.com/pricing", title: "Pricing", text: "Start with a 14-day trial of any plan.\nRefunds take 5 business days.\nInvoices are due in 30 days." },
    { url: "https://www.acmecrm.com/marketplace/apps/facebook", title: "Facebook for Acme", text: "Reviewed and approved by Acme.\nPublished in the marketplace after review.\nVerified app, 4.8 from 20 reviews." },
  ];
  const { guide: g } = await run(new FakeWeb({ ...CAPPED, gate: "review", wait: "unpublished" }, {}, [], beside));
  assert.equal(g!.everyone.text, "They don't say");
  for (const key of ["wait", "gate"]) assert.equal(g!.answers.find((a) => a.key === key)!.source, undefined);
});

test("a page is only linked if the judge agrees it shows the answer, and nothing is linked for “They don't say”", async () => {
  const row = async (distrust: string[], key: string, answers = {}) => (await run(new FakeWeb({ ...CAPPED, ...answers }, {}, distrust))).guide!.answers.find((a) => a.key === key)!;
  assert.ok((await row(["limit"], "gate")).source);
  assert.equal((await row(["limit", "pages"], "gate")).source, undefined);
  assert.equal((await row([], "wait", { wait: "unpublished" })).source, undefined);
});

test("the table gives the same waiting time as the chart, and never claims words it doesn't show", async () => {
  const { guide: g } = await run(new FakeWeb(CAPPED, LINES, [], [...PAGES, SLOWER]));
  assert.equal(told(g!.answers.find((a) => a.key === "wait")!), "Up to 6 weeks");
  assert.equal(g!.everyone.text, "up to 6 weeks");
  for (const a of g!.answers) if (a.level === "quoted") assert.ok(a.source?.quote, a.key);
});

test("a page the provider took down isn't linked anywhere", async () => {
  const dead = "https://docs.acmecrm.com/publish/faq";
  const run2 = async (gone: string[]) => {
    for await (const e of investigate("acmecrm.com", async (job) => ({ ...(await look(true)(job)), gone: gone.filter((u) => job.pages!.includes(u)) }), new FakeWeb(CAPPED, LINES, ["wait"], [...PAGES, SLOWER]))) if ("guide" in e) return JSON.stringify(e.guide);
  };
  assert.ok((await run2([]))!.includes(dead));
  assert.ok(!(await run2([dead]))!.includes(dead));
});

test("a line that isn't on the page any more is thrown out", async () => {
  const { guide: g } = await run(new FakeWeb(CAPPED, LINES), false);
  assert.ok(g!.answers.every((a) => !a.source?.quote));
  assert.equal(g!.everyone.text, "No date found");
});

test("a review you can skip isn't in the way", async () => {
  const web = (distrust: string[] = []) => new FakeWeb({ ...CAPPED, gate: "review", open: "yes" }, { gate: "requires a review", open: "without a review" }, distrust);
  const { guide: g } = await run(web(["limit"]));
  assert.equal(g!.speed, "today");
  assert.match(g!.why, /only reviews apps that go in its marketplace/);
  assert.ok(g!.steps.some((s) => /pick private or unlisted/.test(s.body)));
  assert.equal((await run(web())).guide!.speed, "capped"); // private apps can have a limit too
  const { guide: doubted } = await run(web(["open", "limit"])); // no line we believe, so the review stays
  assert.equal(doubted!.speed, "review");
  assert.equal((await run(web(["limit", "open?"]))).guide!.speed, "today"); // half a doubt about the line, but both rounds said yes
});

test("a written limit beats the model's guess about what's in the way", async () => {
  const speed = async (gate: string, distrust: string[] = []) => (await run(new FakeWeb({ ...CAPPED, gate, open: "no" }, {}, distrust))).guide!;
  for (const gate of ["none", "admin", "review"]) {
    const g = await speed(gate);
    assert.equal(g.speed, "capped", gate);
    assert.equal(g.limit?.text, "25 before approval");
    assert.match(g.answers.find((x) => x.key === "gate")!.source!.quote!, /limited to 25/);
  }
  assert.equal((await speed("admin", ["limit"])).speed, "admin"); // no line we believe
  assert.equal((await speed("cap", ["limit"])).speed, "review"); // a limit nobody puts a number on is a review
  assert.equal((await speed("partner")).speed, "partner"); // a partner agreement is still the bigger step
  const testers = [{ url: "https://docs.acmecrm.com/publish/review", title: "App review", text: "Before review your app is limited to 25 test users.\nPublishing requires a review from our team." }];
  assert.equal((await run(new FakeWeb({ ...CAPPED, gate: "review", open: "no" }, {}, [], testers))).guide!.speed, "review"); // test users aren't customers
});

test("two limits: the headline uses the one it quotes, and mentions the other", async () => {
  const { found } = await run(new FakeWeb(CAPPED, LINES));
  const { limit } = compose({ ...found!, limits: [{ number: "25", url: PAGES[1].url }, { number: "10", url: PAGES[0].url }] });
  assert.equal(limit!.text, "25 before approval");
  assert.match(limit!.clash!, /says 10\./);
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
  // somebody's profile page has the word in its title, and that isn't the app
  const profile = [{ url: "https://statsite.app/creator/blorptastic.ferret", title: "@blorptastic.ferret Analytics", text: "0 followers." }];
  assert.match((await run(new FakeWeb(CAPPED, {}, [], profile), true, "blorptastic")).error!.error, /couldn't find an app/);
  const named = [{ url: "https://blorptastic.bigcorp.com/docs", title: "Blorptastic docs", text: "Create an OAuth app." }];
  assert.ok((await run(new FakeWeb(CAPPED, {}, [], named), true, "blorptastic")).guide);
});

test("if the judge goes away halfway, no guide goes out", async () => {
  const web = new FakeWeb(CAPPED, LINES), ask = web.ask.bind(web);
  let calls = 0;
  web.ask = async (about, asks) => { if (++calls > 2) throw new TypeError("Failed to fetch"); return ask(about, asks); };
  await assert.rejects(run(web), TypeError); // and the spare gets its turn
});

test("being told to slow down says so, with the time", async () => {
  const web = new FakeWeb(CAPPED);
  web.ask = async () => { throw new Busy("mcp.parallel.ai", 1500); };
  const { error } = await run(web);
  assert.ok(error!.busy);
  assert.match(error!.error, /25 minutes/);
});
