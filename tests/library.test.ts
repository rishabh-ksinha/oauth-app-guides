import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { findSaved, first100, library, saved, score } from "../lib/library.ts";
import { toMarkdown } from "../lib/markdown.ts";
import { MAIN } from "../lib/questions.ts";

test("every saved guide is complete", () => {
  for (const g of library) {
    const md = toMarkdown(g);
    assert.ok(g.headline && g.why && g.steps.length >= 3, g.name);
    assert.ok(!/undefined|null|NaN/.test(md), `${g.name}: ${md.match(/.{30}(undefined|null|NaN).{30}/)?.[0]}`);
    for (const url of md.match(/https?:\/\/[^\s)]+/g) ?? []) assert.ok(url.startsWith("https://"), `${g.name}: ${url}`);
  }
});

test("quotes are short, and there's one per page", () => {
  for (const g of library) {
    const quoted = g.answers.filter((a) => a.source?.quote);
    for (const a of quoted) assert.ok(a.source!.quote!.split(/\s+/).length <= 14, `${g.name} ${a.key}`);
    assert.equal(new Set(quoted.map((a) => a.source!.url)).size, quoted.length, g.name);
  }
});

test("checked guides say what the right answers are, and where they come from", () => {
  const checked = saved.filter((s) => s.fix);
  assert.ok(checked.length >= 8);
  for (const s of checked) {
    assert.deepEqual(Object.keys(s.fix!.truth).sort(), MAIN.map((q) => q.key).sort(), s.found.app.name);
    assert.equal(score(s).length, MAIN.length);
  }
});

test("a product name leads to its family's guide", () => {
  assert.equal(findSaved("Gmail")?.slug, "google");
  assert.equal(findSaved("google calendar")?.slug, "google");
  assert.equal(findSaved("https://www.xero.com/au/")?.slug, "xero");
  assert.equal(findSaved("DocuSign")?.name, "Docusign");
  assert.equal(findSaved("an app nobody has heard of"), undefined);
});

test("the first hundred is a hundred", () => assert.equal(new Set(first100.map((f) => f.name)).size, 100));

test("the README tells the same score as the site", () => {
  const marks = saved.filter((s) => s.fix).flatMap(score), n = (r: string) => marks.filter((m) => m.result === r).length;
  assert.ok(readFileSync("README.md", "utf8").includes(`${n("right")} of ${marks.length} main answers right, ${n("wrong")} wrong and left ${n("left open")} open`));
});
