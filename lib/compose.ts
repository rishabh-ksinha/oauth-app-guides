// Answers in, guide out. Every sentence in a guide is written here, by hand. The agent only decides which ones are true.
import { byKey, QUESTIONS } from "./questions.ts";
import type { App } from "./identify.ts";
import { days, own, sayDays } from "./text.ts";
import type { Answer, Check, Guide, Note, Settings, Source, Speed, Step } from "./types.ts";

export const CALLBACK = "https://backend.composio.dev/api/v3.1/toolkits/auth/callback";
const BUCKET: Record<string, [number, number]> = { days: [1, 7], weeks2: [7, 14], weeks6: [14, 42], longer: [42, 90] };

/** Everything the agent found. This is what travels in a shared link. The words are always written fresh from it. */
export type Found = {
  made: string;
  app: App;
  answers: Answer[];
  waitLine?: string; // the provider's own words about how long it takes
  limits?: { number: string; url: string }[]; // how many customers fit before approval, per page
  skips?: boolean; // their review is only for apps in their marketplace, and a private one can go to any customer
  checks: Check[];
  settings: Settings[];
  links: { portal?: string; create?: string; review?: string };
  sources: Source[];
};

const label = (s: Source) => (s.title || s.url).toLowerCase();

/** One short quote per page is plenty, and the answer that matters most gets it. The others keep their link. */
export function oneQuoteEach(answers: Answer[]): Answer[] {
  const used = new Set<string>(), order = ["gate", "wait", "cost", "create", "sandbox", "oauth"];
  const rank = (a: Answer) => (order.indexOf(a.key) + 1 || order.length + 1);
  for (const a of [...answers].sort((x, y) => rank(x) - rank(y))) {
    if (!a.source?.quote) continue;
    const { quote, ...page } = a.source, free = !used.has(page.url);
    used.add(page.url);
    a.source = free ? { ...page, quote: quote.replace(/ +([.,;:!?)])/g, "$1") } : { url: page.url, title: page.title, official: page.official };
    if (!free && a.level === "quoted") a.level = "read"; // no words to show, so don't claim any
  }
  return answers;
}

export function compose({ made, app, answers: found, waitLine, limits = [], skips, checks, settings, links, sources }: Found): Guide {
  const answers = oneQuoteEach(found.map((a) => ({ ...a, ...(a.value === "unpublished" && !a.source?.quote ? { source: undefined } : {}) }))); // no page can show that nobody wrote it down
  const n = app.name;
  const get = (k: string) => answers.find((a) => a.key === k);
  const is = (k: string, ...v: string[]) => { const a = get(k); return Boolean(a && a.level !== "unsure" && v.includes(a.value)); };
  const yes = (k: string) => is(k, "yes");
  const src = (k: string) => get(k)?.source;

  // "Partner" can also mean a free account anyone can open, so we want to see it in writing before we say "talk to them first".
  const talk = is("create", "request", "partner") && (found.some((a) => a.key === "create" && a.level === "quoted") || is("sandbox", "no"));
  const speed: Speed =
    is("oauth", "key", "server", "none") ? "no-app"
    : talk ? "talk"
    : is("gate", "none") ? "today"
    : is("gate", "admin") ? "admin"
    : is("gate", "cap") ? "capped"
    : is("gate", "security") ? "security"
    : is("gate", "partner") ? "partner"
    : is("gate", "review") ? "review"
    : "unclear";
  const reviewed = ["capped", "review", "security", "partner", "talk"].includes(speed);
  const numbers = [...new Set(limits.map((l) => l.number))]; // the one we quote comes first
  const few = speed === "capped" && numbers.length ? numbers[0] : undefined;

  // How long. The provider's own number wins, then the agent's reading, then an honest blank.
  // A review time says nothing about how long it takes to become a partner, so those two stay blank.
  const told = waitLine ? days(waitLine) : null;
  const guess = get("wait")!.level !== "unsure" ? BUCKET[get("wait")!.value] : undefined;
  const reviewTime = told ? sayDays(told) : guess ? sayDays(guess) : undefined;
  const door = speed === "partner" || speed === "talk";
  if (told) get("wait")!.text = sayDays(told).replace(/^./, (c) => c.toUpperCase()) + (speed === "today" || speed === "admin" ? ", if you want to be in their marketplace" : "");
  const everyone: Guide["everyone"] =
    speed === "today" ? { days: [0, 0], text: "Same day", from: "agent" }
    : speed === "admin" ? { days: [0, 0], text: "Same day, once each admin approves", from: "agent" }
    : speed === "no-app" ? { days: [0, 0], text: "No app needed", from: "agent" }
    : told && !door ? { days: told, text: sayDays(told), from: "provider" }
    : guess && !door ? { days: guess, text: `Around ${sayDays(guess)}`, from: "agent" }
    : { days: null, text: get("wait")!.level === "unsure" ? "No date found" : "They don't say", from: "none" };

  const HEAD: Record<Speed, [string, string]> = {
    today: ["Open to everyone the day you create it.", skips ? `${n} only reviews apps that go in its marketplace. Keep yours private, share the link, and any customer can connect.` : `You don't need ${own(n)} approval for this. Create the app, test it, and any customer can connect.`],
    admin: ["No review, but each customer's admin has to say yes.", `Your app works as soon as you create it. The wait moves to your customers, because an admin at each company approves it first.`],
    capped: [`Live today for ${few ? `up to ${few}` : "a few"} customers. The rest wait for approval.`, `${n} starts a new app with a limit${few ? ` of ${few}` : ""}. To go past it you need their approval${is("cost", "api", "plan") ? " or a higher plan" : ""}.`],
    review: [`Build today. Customers wait until ${n} approves the app.`, `You can create the app and test it yourself. Other companies can't connect until ${n} has approved it.`],
    security: ["Build today. Customers wait for a review and a security check.", `You can create the app and test it yourself. ${n} wants a security assessment before it lets everyone in, and you usually pay for that.`],
    partner: ["Build today. Customers wait for a partner agreement.", `You can create the app and test it yourself. Selling it to other companies means joining ${own(n)} partner programme first.`],
    talk: [`You can't start alone. ${n} has to let you in first.`, is("create", "partner") ? `Client IDs come with a partner agreement, so the first job is a conversation.` : `Client IDs are handed out on request, so the first job is an email.`],
    "no-app": ["No OAuth app to create.", is("oauth", "server") ? `Each customer makes a client ID and secret inside their own ${n} account and gives them to you.` : is("oauth", "none") ? `${n} has no public API that we could find.` : `${n} works with API keys, so customers paste a key instead of signing in.`],
    unclear: ["We couldn't pin this one down.", `The pages we found disagree, or don't say what happens before customers can connect. The email below asks ${n} directly.`],
  };

  if (is("sandbox", "no") && get("sandbox")!.confidence >= 0.6 && ["review", "security", "partner"].includes(speed)) HEAD[speed][1] += " Their pages suggest testing waits for approval too, so create it early and see.";

  const HARD: Record<Speed, string> = { today: "Easy", admin: "Easy", capped: "Easy to start", review: "Medium", security: "Hard", partner: "Hard", talk: "Hard", "no-app": "Nothing to create", unclear: "Can't tell yet" };

  const ASKED: [string, string, [number, number]][] = [
    ["privacy", "privacy policy", [20, 60]], ["domain", "domain check", [10, 20]], ["login", "test login", [10, 20]],
    ["business", "company papers", [30, 60]], ["video", "video", [60, 120]], ["security", "security check", [480, 1920]],
  ];
  const wanted = reviewed ? ASKED.filter(([k]) => yes(k)) : [];
  const needs = reviewed ? QUESTIONS.filter((q) => q.group === "review" && yes(q.key)).map((q) => q.short) : [];
  const parts: [string, [number, number]][] = speed === "no-app" ? [["set up and test", [15, 30]]] : [["create and test the app", [30, 60]], ...(reviewed ? [["review form", [30, 60]] as [string, [number, number]]] : []), ...wanted.map(([, t, m]) => [t, m] as [string, [number, number]])];

  const steps: Step[] = [];
  const add = (who: Step["who"], title: string, body: string, link?: Step["link"]) => steps.push({ who, title, body, ...(link ? { link } : {}) });
  const portal = links.portal ? { label: `Open ${own(n)} developer page`, url: links.portal } : links.create ? { label: "Open their instructions", url: links.create } : undefined;

  if (speed === "no-app") {
    if (is("oauth", "server")) {
      add("agent", "Write the instructions your customers will follow", `They need to know where in ${n} to create the client ID and secret, and which permissions to tick.`, portal);
      add("you", "Try it on your own account", "Follow your own instructions once, word for word.");
      add("agent", "Test one read call", "Get a token with the client ID and secret, then read something small.");
    } else if (is("oauth", "none")) {
      add("you", `Ask ${n} if there's a private or partner API`, "The email below is ready to send.");
    } else {
      add("you", "Create an API key on your own account", "Give it the least access that still works.", portal);
      add("agent", "Test one read call", "Then write the steps your customers will follow to make their own key.");
    }
  } else {
    if (talk) {
      add("agent", `Write to ${n}`, "Say what you're building, which data you need and how many customers are waiting. The email below is a start.");
      add("you", is("create", "partner") ? "Apply to the partner programme" : "Ask for access", "This is the step that takes the time, so do it first.", links.create ? { label: "Open their page", url: links.create } : undefined);
    } else {
      add("you", is("create", "paid") ? `Sign in to a paid ${n} account` : `Sign in to ${own(n)} developer page`, is("create", "paid") ? "The developer page only appears on a paid plan. Ask for a free developer account before you buy one." : "Use a company account you won't lose, because the app will belong to it.", portal);
    }
    add("agent", "Get the form ready", `App name, logo, website, support email and the redirect address. On Composio the redirect address is ${CALLBACK}`);
    add("you", "Create the app and copy the client ID and secret", `${skips ? "If it asks which kind, pick private or unlisted. The public kind waits for their review. " : ""}${yes("scopes") ? "Pick your scopes on this page too, because the app can only ask for the ones set here. " : ""}Put the secret straight into your secret store. Don't paste it into a chat with an agent.`);
    add("agent", "Connect your own account", "Sign in once, refresh the token once and make one read call. That proves the redirect address and the scopes.");
    if (speed === "capped") add("you", "Let your first customers in", "Stay under the limit, and fix what breaks before anyone reviews the app.");
    if (speed === "partner") add("you", "Start the partner application now", "It runs alongside the build, and it's usually the slowest part.", links.review ? { label: "Open their page", url: links.review } : undefined);
    if (["review", "capped", "security", "partner"].includes(speed)) {
      add("agent", "Write the review answers", `One sentence per scope on why you need it.${needs.length ? ` Be ready for ${list(needs)}.` : ""}`);
      if (yes("video")) add("you", "Record the video", "Show the sign-in, the consent screen, and the feature that uses the data.");
      add("you", "Send it for review", reviewTime ? `Plan for ${reviewTime}.` : `${everyone.text === "No date found" ? "There's no date on the pages we read" : "They don't say how long it takes"}, so ask before you promise anyone a date.`, links.review ? { label: "Open the review page", url: links.review } : undefined);
      add("agent", "Keep moving while you wait", app.managed ? `Let customers connect through Composio's own ${n} app now, and move them when yours is approved.` : speed === "capped" ? "Work with the customers inside the limit." : "Keep building against your test account.");
    }
    if (yes("switch")) add("you", "Swap in the live keys", `${n} keeps test and live apart, so change the client ID, the secret and the addresses together.`);
    add("agent", "Add it to Composio", "Make a custom auth config with your client ID and secret, then send one customer through it.");
  }

  const blockers: Note[] = [];
  const stuck = (when: boolean, text: string, fix: string, key?: string) => { if (when) blockers.push({ text, fix, ...(key && src(key) ? { source: src(key) } : {}) }); };
  if (speed !== "no-app") {
    stuck(speed === "capped", "New customers suddenly can't connect.", `You've hit the limit${few ? ` of ${few}` : ""}. Remove connections you don't use, and send the app for review well before you get there.`, "gate");
    stuck(yes("admin") || speed === "admin", "Staff at a customer can't connect.", "Their admin has to approve the app first. Send the admin its name, what it reads and a link.", "admin");
    stuck(reviewed && !everyone.days, "You still don't know how long approval takes.", "Ask before you promise a date. The email below is ready.");
    stuck(yes("special"), "One scope is refused.", `Some ${n} scopes need extra approval. Go live with the basic ones and add the rest later.`, "special");
    stuck(yes("rotates"), "Customers get disconnected for no clear reason.", "Each refresh gives a new token and kills the old one. Save the new one first, and never refresh twice at once.", "rotates");
    stuck(yes("expires"), "Quiet connections stop working.", "Refresh tokens run out here. Refresh on a schedule, and ask people to reconnect when it fails.", "expires");
    stuck(yes("hosts"), "It works for one customer and not the next.", "The address changes with the customer's region or company. Save it for each customer when they connect.", "hosts");
    stuck(true, "“Redirect URI mismatch” on the first try.", "The address in the app and the one you send must match exactly, down to the last slash.");
  }

  const shortcuts: Note[] = [];
  if (app.managed && speed !== "no-app") shortcuts.push({ text: `Composio already has its own ${n} app.`, fix: "You can use it today. Make your own when you want your name on the consent screen, other scopes or your own rate limits." });
  const mcp = settings.find((s) => s.register && s.host.startsWith("mcp."));
  if (mcp || app.self) shortcuts.push({ text: `${own(n)} MCP server needs no OAuth app.`, fix: "The client registers itself when a user connects. Good enough if its tools cover what you need." });
  if (app.key && speed !== "no-app") shortcuts.push({ text: "An API key works too.", fix: "Fine for your own account or one pilot customer. Not for many." });

  const unknown = answers.filter((a) => byKey[a.key]?.email && (a.level === "unsure" || a.value === "unpublished" || (a.key === "wait" && reviewed && !everyone.days))).filter((a) => reviewed || !["wait", "cost"].includes(a.key) || speed === "unclear").map((a) => byKey[a.key].email!);
  const email = speed === "no-app" && !is("oauth", "none") ? undefined : unknown.length || talk ? letter(n, unknown.length ? unknown : [byKey.create.email!, byKey.wait.email!]) : undefined;

  return {
    slug: app.slug, name: n, website: app.website, made, by: "agent",
    speed, headline: HEAD[speed][0], why: HEAD[speed][1], hard: HARD[speed],
    ...(few ? { limit: { text: `${few} before approval`, ...(numbers.length > 1 ? { clash: `Another of their pages says ${numbers.slice(1).join(" or ")}. Check which one applies to you.` } : {}) } } : {}),
    first: talk ? { minutes: null, text: "After they reply" } : { minutes: [20, 40], text: "20 to 40 min" },
    everyone,
    ...(["today", "admin"].includes(speed) && told ? { extra: { text: `Being listed in ${own(n)} marketplace is a separate review: ${sayDays(told)}.`, fix: "Customers can connect without it.", source: src("wait") } } : {}),
    effort: { minutes: [parts.reduce((s, p) => s + p[1][0], 0), parts.reduce((s, p) => s + p[1][1], 0)], parts: parts.map((p) => p[0]) },
    shortcuts, steps, needs, blockers: blockers.slice(0, 6), answers, checks, unknown, email,
    sources: sources.filter((s, i) => sources.findIndex((o) => label(o) === label(s)) === i), // the same page often lives at two addresses
  };
}

export const list = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);

function letter(name: string, asks: string[]) {
  return `Subject: OAuth app for a product that connects to ${name}

Hi ${name} team,

We're building a product that lets customers connect their ${name} accounts with OAuth. Your docs answered most of it. Could you help with ${asks.length === 1 ? "one question" : "these"}?

${asks.map((a, i) => (asks.length === 1 ? a : `${i + 1}. ${a}`)).join("\n")}

Thanks,`;
}
