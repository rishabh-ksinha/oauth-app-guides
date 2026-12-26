import assert from "node:assert/strict";
import { test } from "node:test";
import { byKey } from "../lib/questions.ts";
import { days, own, sayDays, shortQuote, titleOf, toLines } from "../lib/text.ts";

const wait = (line: string) => { const d = days(line); return d && sayDays(d); };

test("reads a waiting time the way a person would", () => {
  assert.equal(wait("Publishing requires a review, which can take up to 1 week."), "up to 1 week");
  assert.equal(wait("Manual reviews are typically completed within 24–48 hours."), "1 to 2 days");
  assert.equal(wait("we usually estimate about 1 to 2 months"), "1 to 2 months");
  assert.equal(wait("Restricted scope: 6 weeks"), "6 weeks");
  assert.equal(wait("you’ll receive an email in 4 business days"), "1 week");
  assert.equal(wait("The entire process should take no more than 60 days"), "up to 2 months");
  assert.equal(wait("Apps must have a privacy policy"), null);
});

test("with two times in one line, the longer one counts", () => {
  assert.equal(wait("up to 10 business days for feedback, then up to 10 weeks for the functional review"), "up to 10 weeks");
});

test("a table row keeps its own words, and the model gets the column names", () => {
  const [row] = toLines("| | Starter | Core |\n|---|---|---|\n| Connections (maximum) | 5 | 50 |");
  assert.equal(row.text, "Connections (maximum): 5, 50");
  assert.equal(row.full, "Connections (maximum): Starter 5, Core 50");
});

test("code and long addresses never become quotes", () => {
  assert.deepEqual(toLines("GET https://example.com/oauth/authorize?response_type=code&client_id={KEY}&scope=read"), []);
  assert.deepEqual(toLines("| https:// hostname /services/oauth2/authorize | The authorization endpoint of the instance |"), []);
});

test("quotes stay under fifteen words", () => {
  const long = "Until a production access request is submitted and approved, your app cannot be installed in any customer's production account at all";
  assert.ok(shortQuote(long, /approved/).split(" ").length <= 14);
});

test("a page with no title is named after its address", () => {
  assert.equal(titleOf({ url: "https://docs.attio.com/rest-api/how-to/rate-limiting", title: "N/A" }), "Rate limiting");
  assert.equal(titleOf({ url: "https://docs.attio.com/oauth", title: "Token - Attio Docs" }), "Token");
  assert.equal(titleOf({ url: "https://www.attio.com/" }), "attio.com");
  assert.equal(shortQuote("Before your application can use OAuth for user login, you"), "Before your application can use OAuth for user login, you…");
  assert.equal(titleOf({ url: "https://github.com/livechat/lc-sdk-go/blob/master/examples/echo/README.md", title: "examples/echo/README.md" }), "livechat/lc-sdk-go on GitHub");
});

test("a page's summary box isn't its text", () => {
  const lines = toLines("Summary: App review explained. A 72-hour SLA and a checklist.\n\nThe response time is within 5 business days.").map((l) => l.text);
  assert.ok(!lines.some((l) => /72-hour/.test(l)));
  assert.ok(lines.includes("The response time is within 5 business days."));
});

test("whose page it is", () => {
  assert.equal(own("Xero"), "Xero's");
  assert.equal(own("QuickBooks"), "QuickBooks'");
});

test("an admin is a person, not a page", () => {
  assert.ok(!byKey.admin.proof!.test("Use token exchange if it runs inside the Shopify admin, or the authorization code grant if it runs outside."));
  assert.ok(byKey.admin.proof!.test("A user who is not an admin can send an install request."));
});
