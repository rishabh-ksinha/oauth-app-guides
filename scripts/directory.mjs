// Turns Composio's public toolkit catalogue into the small file the app uses.
// npm run directory            downloads it
// npm run directory <file>     reads a local copy
import { readFileSync, writeFileSync } from "node:fs";

const from = process.argv[2];
const all = JSON.parse(from ? readFileSync(from, "utf8") : await (await fetch("https://docs.composio.dev/data/toolkits.json")).text());

// One OAuth app covers a whole family. 38 Google toolkits need one Google app, not 38.
const FAMILY = [
  ["Google", /^(google|gmail|youtube|notebooklm|gemini notebook|dialogflow)/],
  ["Microsoft", /^(microsoft|outlook|excel|one ?drive|onenote|share ?point|azure|dynamics)/],
  ["Zoho", /^zoho/], ["Procore", /^procore/], ["Zoom", /^zoom( |$)/], ["Webex", /^webex/], ["Salesforce", /^salesforce/],
  ["Atlassian", /^(jira|confluence|bitbucket|trello|atlassian)/], ["Meta", /^(facebook|instagram|whatsapp|threads|meta ads)/], ["HighLevel", /^(highlevel|gohighlevel)/],
  ["TikTok", /^tiktok/], ["Reddit", /^reddit/], ["Pinterest", /^pinterest/], ["Slack", /^slack/], ["Discord", /^discord/], ["Workday", /^workday/],
  ["GoTo", /^goto/], ["X", /^(twitter|x( |$))/], ["LinkedIn", /^linkedin/], ["Square", /^square/], ["QuickBooks", /^(quickbooks|intuit)/],
  ["Box", /^box( |$)/], ["Railway", /^railway/], ["Gainsight", /^gainsight/], ["Vercel", /^vercel/], ["Zendesk", /^zendesk/], ["Oracle", /^(oracle|netsuite)/],
];
const family = (name) => FAMILY.find(([, re]) => re.test(name.trim().toLowerCase()))?.[0] ?? name.trim();

const rows = all.map((t) => {
  const a = t.authSchemes ?? [];
  return {
    slug: t.slug,
    name: t.name.trim(),
    provider: family(t.name),
    category: t.category ?? "",
    oauth: a.some((s) => s === "OAUTH2" || s === "OAUTH1"), // a person has to create an app
    self: a.includes("DCR_OAUTH"), // the client registers itself, nobody creates an app
    server: a.includes("S2S_OAUTH2"),
    key: a.some((s) => /API_KEY|BEARER|BASIC|NO_AUTH/.test(s)),
    managed: (t.composioManagedAuthSchemes ?? []).length > 0, // Composio lends you its app
    tools: t.toolCount ?? 0,
  };
});

const oauth = rows.filter((t) => t.oauth || t.self || t.server);
const own = oauth.filter((t) => t.oauth && !t.self);
const by = Map.groupBy(own, (t) => t.provider);
const providers = [...by].map(([name, list]) => ({
  name,
  toolkits: list.length,
  managed: list.some((t) => t.managed),
  stuck: !list.some((t) => t.managed) && list.some((t) => !t.key), // no Composio app, and OAuth is the only way in
  tools: Math.max(...list.map((t) => t.tools)),
  category: list.toSorted((a, b) => b.tools - a.tools)[0].category,
}));

// The first 100: every provider where you're stuck without your own app, then the ones people outgrow.
const outgrown = ["Google", "Microsoft", "Slack", "HubSpot", "Salesforce", "LinkedIn", "Meta", "Notion", "Atlassian", "GitHub", "Zoom", "Stripe", "QuickBooks", "TikTok", "Zendesk", "Intercom"];
const stuck = providers.filter((p) => p.stuck).sort((a, b) => b.tools - a.tools);
const first = [...stuck.map((p) => ({ ...p, why: "stuck" })), ...outgrown.map((n) => providers.find((p) => p.name === n)).filter(Boolean).map((p) => ({ ...p, why: "outgrown" }))].slice(0, 100);

const counts = {
  read: new Date().toISOString().slice(0, 10),
  toolkits: rows.length,
  oauth: oauth.length,
  managed: oauth.filter((t) => t.managed).length,
  notManaged: oauth.filter((t) => !t.managed).length,
  self: oauth.filter((t) => t.self).length,
  server: oauth.filter((t) => !t.oauth && !t.self).length,
  own: own.length,
  providers: providers.length,
  noManaged: providers.filter((p) => !p.managed).length,
  stuck: stuck.length,
};
writeFileSync("data/directory.json", JSON.stringify({ counts, first: first.map(({ name, toolkits, why, category }) => ({ name, toolkits, why, category })), toolkits: rows.map((t) => [t.slug, t.name, t.provider, t.category, +t.oauth, +t.self, +t.server, +t.key, +t.managed]) }));
console.log(counts, first.length);
console.log(first.map((f) => f.name + (f.why === "outgrown" ? "*" : "")).join(", "));
