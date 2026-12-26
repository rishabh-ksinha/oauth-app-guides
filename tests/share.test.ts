import assert from "node:assert/strict";
import { test } from "node:test";
import { investigate } from "../lib/agent.ts";
import { compose, type Found } from "../lib/compose.ts";
import { toMarkdown } from "../lib/markdown.ts";
import { pack, unpack } from "../lib/pack.ts";
import { FakeWeb, look } from "./fake.ts";

async function sample(): Promise<Found> {
  for await (const e of investigate("acmecrm.com", look(true), new FakeWeb({ oauth: "user", create: "self", sandbox: "yes", gate: "cap", wait: "weeks2", cost: "free" }, { gate: "limited to 25", wait: "up to 2 weeks" }))) if ("found" in e) return e.found;
  throw new Error("no guide");
}

test("a shared link brings back the same guide", async () => {
  for (const found of [await sample(), { ...(await sample()), skips: true }]) {
    const link = await pack(found);
    assert.ok(link.length < 2500, `${link.length} characters`);
    assert.equal(toMarkdown(compose(await unpack(link))), toMarkdown(compose(found)));
  }
});

test("a doctored link can't point anywhere but the provider, or bring its own markup", async () => {
  const found = await sample();
  found.links.portal = "https://evil.example/login";
  found.app.name = "Acme <script>alert(1)</script>";
  const back = await unpack(await pack(found));
  assert.equal(back.links.portal, undefined);
  assert.ok(!/[<>]/.test(back.app.name));
});

test("anything else in the address is refused", async () => {
  for (const bad of ["", "short", "../../etc/passwd", "A".repeat(200), `${await pack(await sample())}!`]) await assert.rejects(unpack(bad), Error, bad.slice(0, 20));
});

test("a page that lives at two addresses is listed once, and quotes are tidy", async () => {
  const found = await sample();
  found.sources = [{ url: "https://docs.acmecrm.com/go-live", title: "Go-live" }, { url: "https://docs.acmecrm.com/fees", title: "Fees" }, { url: "https://docs.acmecrm.com/go-live.md", title: "Go-Live" }] as Found["sources"];
  found.answers.find((a) => a.source?.quote)!.source!.quote = "Create an app in the portal .";
  const g = compose(found);
  assert.deepEqual(g.sources.map((s) => s.title), ["Go-live", "Fees"]);
  assert.ok(g.answers.some((a) => a.source?.quote === "Create an app in the portal."));
});
