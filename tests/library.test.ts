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

test("no saved guide links to a page we know is dead, or to a bare host as proof", () => {
  for (const g of library) {
    const all = JSON.stringify(g);
    assert.ok(!all.includes("%23"), g.name);
    for (const dead of ["procore.github.io/documentation/oauth-keys", "developers.facebook.com/docs/apps/review/faqs"]) assert.ok(!all.includes(dead), `${g.name} ${dead}`);
    for (const c of g.checks.filter((c) => /^The OAuth settings/.test(c.text))) assert.match(c.url!, /\/\.well-known\//, g.name);
  }
});

test("in a checked guide every main answer has a page behind it, unless nobody publishes it", () => {
  for (const g of library.filter((g) => g.by === "checked")) for (const { key } of MAIN) {
    const a = g.answers.find((x) => x.key === key)!;
    assert.notEqual(a.level, "unsure", `${g.name} ${key}`);
    if (a.value !== "unpublished") assert.ok(a.source, `${g.name} ${key}`);
    if (a.level === "quoted") assert.ok(a.source!.quote, `${g.name} ${key}`);
  }
});

test("open questions are listed once", () => {
  for (const g of library) {
    const open = toMarkdown(g).split("## Still open")[1]?.split("##")[0] ?? "";
    if (g.open?.length) for (const q of g.unknown) assert.ok(!open.includes(q), `${g.name}: ${q}`);
  }
});
