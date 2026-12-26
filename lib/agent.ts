// The agent. It asks, reads, doubts, asks again, then checks what it can for itself.
//
//   1  work out which provider this is
//   2  ask every question once, and collect pages at the same time
//   3  read the provider's own pages
//   4  ask again with only the provider's words in front of it, and pick the line that answers each question
//   5  look again where there isn't enough, and for a way round the review
//   6  let a second judge read every line before we quote it
//   7  open the pages, try the public addresses, write the guide
import { compose, type Found } from "./compose.ts";
import { identify, type App } from "./identify.ts";
import { Busy } from "./mcp.ts";
import { isOfficial, isOld } from "./official.ts";
import { byKey, MAIN, QUESTIONS, type Question } from "./questions.ts";
import { days, own, sayDays, shortQuote, titleOf, toLines, type Line } from "./text.ts";
import type { Answer, Guide, LogLine, Look, Source } from "./types.ts";
import { soft, Web, type Ask, type Page, type Reply } from "./web.ts";

export type Event = { log: LogLine } | { guide: Guide; found: Found } | { error: string; busy?: boolean };
type Replies = Record<string, Reply | null>;

const say = (kind: LogLine["kind"], text: string, url?: string): Event => ({ log: { kind, text, ...(url ? { url } : {}) } });
const uniq = <T>(a: T[]) => [...new Set(a)];
const asksFor = (qs: Question[]): Record<string, Ask> => Object.fromEntries(qs.map((q) => [q.key, { ask: q.ask, options: q.options }]));

export async function* investigate(input: string, look: Look, web = new Web()): AsyncGenerator<Event> {
  try {
    yield* work(input, look, web);
  } catch (e) {
    if (!(e instanceof Busy)) throw e;
    yield { busy: true, error: `The free service that judges pages allows a limited number of guides an hour, and we've used them up. Try again ${e.minutes ? `in ${e.minutes} minutes` : "in a while"}.` };
  }
}

async function* work(input: string, look: Look, web: Web): AsyncGenerator<Event> {
  // 1. Which provider?
  const app = await identify(input, web);
  if (!app) {
    yield { error: `We couldn't find an app called “${input.slice(0, 60)}”. Try its website instead, like procore.com.` };
    return;
  }
  const n = app.name;
  yield say("find", `Took that to mean ${n}`, `https://${app.website}`);
  yield say("find", app.managed ? `Composio already has its own ${n} app` : app.known ? `Composio has ${n} tools, but you bring your own OAuth app` : `${n} isn't in Composio's catalogue, so this starts from its website`);

  // 2. Every question once, against the open web. Pages at the same time.
  const state = { provider: n, website: app.website, situation: `A software product made by another company wants its customers, at many different companies, to connect their ${n} accounts with OAuth 2.0.`, today: new Date().toISOString().slice(0, 10) };
  const first = `Pages written by ${n} itself (${app.website}) come first, above all its developer docs. Leave out other companies' guides to ${n}.`;
  const [business, technical, ...found] = await Promise.all([
    web.ask(state, asksFor(QUESTIONS.filter((q) => q.group === "start" || q.group === "live"))),
    web.ask(state, asksFor(QUESTIONS.filter((q) => q.group === "review" || q.group === "tech"))),
    soft(web.search(`${n} developer documentation: create an OAuth app and get a client ID and client secret`, first), []),
    soft(web.search(`${n} submit an app for review, listing, verification or certification: limits before approval, what they ask for and how long it takes`, first), []),
    soft(web.search(`${n} OAuth refresh token lifetime, scopes that need approval, and what the API costs developers`, first), []),
  ]);
  const early: Replies = { ...business.replies, ...technical.replies };

  const pages = new Map<string, Page>();
  const keep = (list: Page[]) => {
    for (const p of list) {
      const old = pages.get(p.url);
      pages.set(p.url, old ? { url: p.url, title: old.title || p.title, text: `${old.text}\n${p.text}` } : p);
    }
  };
  keep([...found.flat(), ...business.pages, ...technical.pages]);
  const official = () => [...pages.values()].filter((p) => isOfficial(p.url, app.brand) && !isOld(p.url));
  yield say("find", `Found ${pages.size} pages, ${official().length} of them written by ${n}`);
  const sure = Object.values(early).filter((r) => r && r.sure >= 0.75).length;
  yield say("ask", `Asked ${QUESTIONS.length} fixed questions. Sure about ${sure}, not sure about ${QUESTIONS.length - sure}`);

  // 3. The provider's own pages, the most useful ones first.
  const useful = (p: Page) => MAIN.filter((q) => q.proof!.test(p.text)).length + (/review|verif|certif|go-?live|oauth|publish|pricing/i.test(p.url) ? 2 : 0);
  const best = official().sort((a, b) => useful(b) - useful(a)).slice(0, 7);
  for (const p of best.slice(0, 5)) yield say("read", `Reading ${titleOf(p)}`, p.url);
  const urls = best.map((p) => p.url);
  keep((await Promise.all([
    soft(web.read(urls, "Creating an OAuth app, limits before approval, review steps, review time, fees, where to manage apps", true), []),
    soft(web.read(urls, `How ${n} limits, reviews, verifies or certifies apps, how many days or weeks that takes, what it costs, how long refresh tokens last, admin approval`, false), []),
  ])).flat());

  // 4. The same questions, with only the provider's words in front of the model. It also picks the line that answers each one.
  const book = official().map((p) => ({ url: p.url, lines: toLines(p.text) }));
  const linesFor = (q: Question, max = 14) => [...new Map(book.flatMap((p) => p.lines).map((l) => [l.text, l])).values()].filter((l) => q.proof!.test(l.full) && (q.key !== "wait" || ABOUT_REVIEW.test(l.full))).sort((x, y) => weight(q, y.full) - weight(q, x.full)).slice(0, max);
  // Short lists, and never one long one. With forty questions at once the judge gets careless:
  // "you'll be limited to 25 installs" scored 0.42 in a long list and 0.99 in a short one.
  // If one doesn't come back, the run stops and the spare takes over. Half the evidence makes a guide that sounds sure and isn't.
  const askEach = async (about: Record<string, unknown>, lists: Record<string, Ask>[]): Promise<Replies> =>
    Object.assign({}, ...(await Promise.all(lists.filter((x) => Object.keys(x).length).map((x) => web.ask(about, x)))).map((x) => x.replies));
  const askAgain = (qs: Question[], sets: Record<string, Line[]>) =>
    askEach({ ...state, [`lines_from_${app.brand}_own_pages`]: uniq(qs.filter((q) => q.main).flatMap((q) => sets[q.key].map((l) => l.full))).slice(0, 80) }, [
      asksFor(qs), Object.fromEntries(qs.filter((q) => sets[q.key].length).map((q) => [`line_${q.key}`, whichLine(n, q, sets[q.key])])),
    ]);

  const sets = Object.fromEntries(QUESTIONS.map((q) => [q.key, linesFor(q)]));
  const late = await askAgain(QUESTIONS.filter((q) => q.main || sets[q.key].length), sets);
  const line: Record<string, Line> = {};
  const takeLines = (from: Replies, lists: Record<string, Line[]>) => {
    for (const [k, list] of Object.entries(lists)) {
      const r = from[`line_${k}`];
      const l = list[Number(r?.pick.replace("line", "")) - 1];
      if (r && l && r.sure >= 0.25) line[k] = l;
    }
  };
  takeLines(late, sets);

  const settled: Record<string, { value: string; sure: number; torn?: boolean }> = {};
  const doubts: string[] = [];
  for (const q of QUESTIONS) {
    const a = early[q.key], b = late[q.key];
    if (!a || !b) settled[q.key] = a || b ? { value: (a ?? b)!.pick, sure: (a ?? b)!.sure * 0.85 } : { value: "unsure", sure: 0 };
    else if (a.pick === b.pick) settled[q.key] = { value: a.pick, sure: Math.max(a.sure, b.sure) };
    else {
      const win = b.sure >= a.sure - 0.1 ? b : a; // the provider's own words win a close call
      settled[q.key] = { value: win.pick, sure: win.sure * (Math.min(a.sure, b.sure) > 0.6 ? 0.55 : 0.85), torn: true };
      if (q.main) doubts.push(q.short.toLowerCase().replace(/\?$/, ""));
    }
  }
  if (settled.pkce.value === "no" && line.pkce) settled.pkce = { value: "supported", sure: 0.6 }; // they wouldn't write about it otherwise
  // "gate" and "open" are one question asked two ways. When the customer-facing answer is clear, it settles a torn gate.
  const open = settled.open, gate = settled.gate;
  if (open.value === "yes" && open.sure >= 0.7 && (gate.torn || gate.sure < 0.7) && !["none", "admin", "cap"].includes(gate.value)) settled.gate = { value: settled.admin.value === "yes" ? "admin" : "none", sure: open.sure * 0.85, torn: true };
  else if (open.value === "yes" && open.sure >= 0.7 && ["none", "admin"].includes(gate.value)) settled.gate = { ...gate, sure: Math.max(gate.sure, open.sure * 0.85) };
  else if (open.value === "no" && open.sure >= 0.7 && ["none", "admin"].includes(gate.value)) settled.gate = { ...gate, sure: gate.sure * 0.6, torn: true };
  if (settled.gate.value === "admin" && settled.admin.value === "no") settled.admin = { value: "unsure", sure: 0, torn: true };
  yield say("doubt", doubts.length ? `Asked again with only ${own(n)} own words. Changed or doubted: ${doubts.join("; ")}` : `Asked again with only ${own(n)} own words. Nothing changed`);

  // 5. Look again where a main answer has no line behind it. If it looks like a review stands in the way, also look for
  //    a way round it. Many providers only review what goes in their marketplace, and say so on another page.
  const noApp = ["key", "none", "server"].includes(settled.oauth.value) && settled.oauth.sure >= 0.7;
  const thin = noApp ? [] : MAIN.filter((q) => q.key !== "oauth" && (settled[q.key].sure < 0.7 || !line[q.key]) && !(q.key === "wait" && ["none", "admin"].includes(settled.gate.value) && settled.gate.sure > 0.7)).slice(0, 3);
  if (thin.length) yield say("doubt", `Not enough on ${thin.map((q) => TOPIC[q.key][0]).join(", ")}. Looking again for just that`);
  const reviewed = !noApp && ["review", "security"].includes(settled.gate.value);
  if (reviewed) {
    yield say("ask", "It looks like a review. Checking if there's a way round it, like a private app or an install link");
    thin.push(byKey.open);
  }
  if (thin.length) {
    const again = (await Promise.all(thin.map((q) => soft(web.search(`${n} ${TOPIC[q.key][1]}`, first), [])))).flat();
    keep(again);
    for (const p of again.filter((x) => isOfficial(x.url, app.brand) && !isOld(x.url))) {
      const old = book.find((b) => b.url === p.url);
      if (old) old.lines = [...old.lines, ...toLines(p.text)];
      else book.push({ url: p.url, lines: toLines(p.text) });
    }
    const more = Object.fromEntries(thin.map((q) => [q.key, linesFor(q, 16)]));
    const replies = await askAgain(thin, more); // a way round the review only counts if there's a line that says so
    takeLines(replies, more);
    for (const q of thin) {
      const c = replies[q.key], now = settled[q.key];
      if (!c) continue;
      if (c.pick === now.value) settled[q.key] = { ...now, sure: Math.max(now.sure, c.sure) };
      else if (c.sure > now.sure + 0.1 || (q.key === "open" && c.pick === "yes" && /\d/.test(replies.line_open?.pick ?? ""))) settled[q.key] = { value: c.pick, sure: c.sure * 0.85, torn: true };
    }
  }

  // 6. A second judge reads every line we'd like to quote. This is what keeps a Play Store review time out of a
  //    Google OAuth guide. It also finds the "create app" link and the customer limit.
  const pageOf = (l: Line) => book.find((p) => p.lines.some((x) => x.text === l.text))!;
  const holds = (k: string, l: Line) => holdsUp(n, byKey[k], settled[k].value, l.full, titleOf(pages.get(pageOf(l).url) ?? pageOf(l)));
  const pageAbout = (k: string) => official().map((p) => ({ p, s: (ABOUT[k]?.test(p.url + p.title) ? 3 : k === "wait" ? -3 : 0) + Math.min(3, p.text.match(new RegExp(byKey[k].proof!.source, "gi"))?.length ?? 0) - (BESIDE_THE_POINT.test(p.url) ? 3 : 0) })).filter((x) => x.s > 1).sort((a, b) => b.s - a.s)[0]?.p; // "14 days" on a pricing page is a trial, not a review
  const doors = appLinks(official(), app);
  // Where you send the app in. A certificate is often a later step, so its page only counts if their own line says it's what's in the way.
  const later = (p: Page) => /certif/i.test(p.url.split("/").pop()!) && line.gate && !/certif/i.test(line.gate.full);
  const forms = noApp ? [] : official().filter((p) => ABOUT.wait.test(p.url + p.title) && !BESIDE_THE_POINT.test(p.url) && !later(p)).sort((a, b) => useful(b) - useful(a)).slice(0, 14);
  // An answer without a line still gets a page to open, if the judge agrees that the page shows it.
  const about = Object.fromEntries(QUESTIONS.flatMap((q) => {
    const { value } = settled[q.key], p = value === "unsure" || value === "unpublished" || (value === "no" && !q.main) ? undefined : pageAbout(q.key);
    return p ? [[q.key, p]] : [];
  }));
  const wayRound = reviewed && settled.open.value === "yes";
  const limitLines = noApp ? [] : limitCandidates(book);
  const waits = noApp ? [] : linesFor(byKey.wait, 12); // the waiting time matters most, so every line with a time in it gets read
  const verdict = await askEach({ provider: n }, [{
    ...Object.fromEntries(waits.map((l, i) => [`also_${i}`, { ask: holds("wait", l) }])),
    ...Object.fromEntries(Object.entries(line).filter(([k]) => settled[k].value !== "unsure").map(([k, l]) => [`true_${k}`, { ask: holds(k, l) }])),
  }, {
    ...Object.fromEntries(Object.entries(about).map(([k, p]) => [`page_${k}`, { ask: showsIt(n, byKey[k], settled[k].value, titleOf(p), p.url, linesOn(book, p.url, byKey[k])) }])),
    ...(doors.length ? { door: { ask: `Which link opens the page or console where a developer signs in to create and manage their own ${noApp ? "API key" : "OAuth app"} at ${n}? Not a page of instructions.`, options: Object.fromEntries([...doors.map((d, i) => [`line${i + 1}`, `${d.label}: ${d.url}`]), ["none", "None of these"]]) } } : {}),
    ...(forms.length ? { form: { ask: `Which page tells a developer how to send their OAuth app to ${n} for the approval it needs before every customer can connect?${line.gate ? ` ${n} says: “${line.gate.full}”` : ""} Not an award for apps that are already live.`, options: Object.fromEntries([...forms.map((p, i) => [`line${i + 1}`, `${titleOf(p)}: ${p.url}`]), ["none", "None of these"]]) } } : {}),
  }, Object.fromEntries(limitLines.map((l, i) => [`limit_${i}`, { ask: `This line from ${n} says how many customers, users, installs or connections an app can have before ${n} approves, verifies or lists it. Line: “${l.full}”` }]))]);
  // Nothing to quote under "They don't say", unless the line is about the wait. And a "no" needs a line that says no.
  const fits = (k: string) => (settled[k].value !== "unpublished" || k === "wait") && (settled[k].value !== "no" || SAYS_NO.test(line[k].full));
  const good = Object.keys(line).filter((k) => fits(k) && (verdict[`true_${k}`]?.yes ?? 0) >= 0.7);
  const timed = waits.map((l, i) => ({ l, yes: verdict[`also_${i}`]?.yes ?? 0, time: days(l.full) })).filter((x) => x.yes >= 0.7 && x.time).sort((a, b) => b.yes - a.yes);
  if (!good.includes("wait") && timed.length) { line.wait = timed[0].l; good.push("wait"); }
  // Two times on their own pages? Plan for the longer one, and say they disagree.
  const now = good.includes("wait") ? days(line.wait.full) : null;
  const longer = timed.filter((x) => x.yes >= 0.75 && now && x.time![1] > now[1]).sort((a, b) => b.time![1] - a.time![1])[0];
  if (now && longer) {
    line.wait = longer.l;
    settled.wait = { ...settled.wait, torn: true };
    yield say("doubt", `${own(n)} own pages give two waiting times, ${sayDays(now)} and ${sayDays(longer.time!)}. Going with the longer one`);
  }
  if (good.includes("partner") && settled.partner.value === "yes" && settled.partner.sure >= 0.7 && ["review", "security"].includes(settled.gate.value)) {
    settled.gate = { value: "partner", sure: settled.partner.sure * 0.85, torn: true };
    line.gate = line.partner;
    if (!good.includes("gate")) good.push("gate");
  }
  const trust = limitLines.map((l, i) => ({ l, yes: verdict[`limit_${i}`]?.yes ?? 0 })).sort((a, b) => b.yes - a.yes);
  const limits = trust.filter(({ l, yes }) => (yes >= 0.7 && yes >= trust[0].yes - 0.04) || (TABLE_ROW.test(l.text) && /max|limit/i.test(l.text))).map(({ l }) => ({ number: l.number, url: l.url })); // in a table of plans, the first number is the smallest plan
  // "Up to 25 accounts until it's listed" beats whatever the model picked. It's written down, and it's what a developer hits first.
  // A limit on test users is something else, because those aren't customers.
  const cap = trust.find((x) => x.yes >= 0.9 && !/\b(test|sandbox|trial|development)/i.test(x.l.text))?.l;
  if (cap && ["none", "admin", "review", "cap"].includes(settled.gate.value)) {
    if (settled.gate.value !== "cap") {
      settled.gate = { value: "cap", sure: 0.85, torn: true };
      yield say("doubt", `${own(n)} pages put a limit on new apps: ${cap.number}. That comes first`);
    }
    line.gate = cap;
    if (!good.includes("gate")) good.push("gate");
  } else if (settled.gate.value === "cap" && !limits.length) {
    settled.gate = { ...settled.gate, value: "review", torn: true }; // telling someone to wait is safer than promising a few customers today
    yield say("doubt", `It sounded like a limit, but no page of ${own(n)} gives a number. Going with a review`);
  }
  // A strong line settles it. So does one good enough to quote, if both rounds of questions already said yes.
  const said = verdict.true_open?.yes ?? 0, twice = early.open?.pick === "yes" && late.open?.pick === "yes" && settled.open.sure >= 0.8;
  const skips = wayRound && settled.gate.value !== "partner" && (said >= 0.75 || (said >= 0.6 && twice));
  if (skips) {
    settled.gate = { value: limits.length ? "cap" : settled.admin.value === "yes" && settled.admin.sure >= 0.6 ? "admin" : "none", sure: settled.open.sure, torn: true };
    line.gate = cap ?? line.open;
    if (!good.includes("gate")) good.push("gate");
    yield say("doubt", `There is one. ${n} only reviews apps that go in its marketplace`);
  }
  const picked = (k: "door" | "form", from: { url: string }[]) => (verdict[k] && verdict[k].sure >= 0.4 ? from[Number(verdict[k].pick.replace("line", "")) - 1]?.url : undefined);
  const door = picked("door", doors), form = picked("form", forms);

  // 7. Open the pages and see if the lines are there. Try the addresses.
  const lines = good.map((k) => ({ url: pageOf(line[k]).url, line: line[k].text, nearby: pageOf(line[k]).lines.slice(0, 40).map((l) => l.text) }));
  const signIn = signInAddress(official().map((p) => p.text).join("\n"), app.brand);
  const mostUseful = () => official().sort((a, b) => useful(b) - useful(a)).slice(0, 8);
  const shows = Object.fromEntries(Object.entries(about).filter(([k]) => (verdict[`page_${k}`]?.yes ?? 0) >= 0.6));
  const linked = uniq([...[door, form].filter((u) => u !== undefined), ...[...mostUseful(), ...Object.values(shows)].map((p) => p.url)]);
  const tried: Awaited<ReturnType<Look>> = await look({ site: app.website, signIn, lines, pages: linked }).catch(() => ({ seen: [], checks: [], settings: [] }));
  const gone = tried.gone ?? [];
  for (const k of Object.keys(shows)) if (gone.includes(shows[k].url)) delete shows[k];
  for (const u of gone) pages.delete(u); // search engines keep pages the provider took down. We don't send anyone there
  const proof: Record<string, Source> = {};
  good.forEach((k, i) => {
    const seen = tried.seen[i] ?? null, { url } = lines[i];
    if (seen === false || gone.includes(url)) return; // we opened the page and the line isn't there any more
    proof[k] = { url, title: pages.get(url)?.title, official: true, quote: shortQuote(line[k].text, k === "gate" && cap && line.gate === cap ? new RegExp(`\\b${cap.number}\\b`) : byKey[k].proof), ...(seen === null ? {} : { onPage: seen }) };
  });
  const kept = Object.keys(proof).length, dropped = Object.keys(line).length - kept, there = tried.seen.filter(Boolean).length;
  if (kept) {
    yield say("check", `Kept ${kept} line${kept > 1 ? "s" : ""} from ${own(n)} own pages as proof${dropped ? ` and threw out ${dropped} that didn't hold up` : ""}`);
    yield say("check", there ? `Opened the pages ourselves and found ${there} of the ${kept} there` : `Their pages only load in a browser, so the wording comes through the search service`);
  } else yield say("check", `No line on ${own(n)} pages is good enough to quote`);
  for (const k of ["gate", "wait", "cost"]) if (proof[k]) yield say("read", `${n} says: “${proof[k].quote}”`, proof[k].url);
  const numbers = uniq(limits.map((l) => l.number));
  if (numbers.length > 1 && settled.gate.value === "cap") yield say("doubt", `${own(n)} own pages disagree on the limit: ${numbers.join(" or ")}`);
  for (const c of tried.checks) yield say("check", c.text, c.url);

  // The provider's own number beats the range the model picked.
  const told = proof.wait ? days(line.wait.full) : null;
  if (told) settled.wait = { ...settled.wait, value: told[1] <= 7 ? "days" : told[1] <= 14 ? "weeks2" : told[1] <= 42 ? "weeks6" : "longer" };

  const answers: Answer[] = QUESTIONS.map((q) => {
    const s = settled[q.key], published = tried.settings.find((x) => x.pkce && (!x.host.startsWith("mcp.") || (signIn && x.authorize && new URL(x.authorize).host === new URL(signIn).host)));
    if (q.key === "pkce" && published && s.value !== "required") return { key: q.key, value: "supported", confidence: 1, level: "tested", source: { url: published.at ?? `https://${published.host}/.well-known/oauth-authorization-server`, official: true } };
    const page = shows[q.key];
    const guess = q.key === "wait" && !proof.wait && !["unpublished", "no_review"].includes(s.value); // a waiting time without a line is a guess, so we don't show it
    return {
      key: q.key, value: guess ? "unsure" : s.value, confidence: +s.sure.toFixed(2),
      level: guess || s.value === "unsure" ? "unsure"
        : proof[q.key] && s.sure >= 0.35 ? "quoted" : s.sure >= 0.6 ? "read" : "unsure",
      source: proof[q.key] ?? (page && { url: page.url, title: page.title, official: true }),
      ...(s.torn ? { note: "Pages disagree on this one." } : {}),
    };
  });

  const result: Found = {
    made: state.today, app, answers, waitLine: proof.wait ? line.wait.full : undefined, limits: limits.filter((l) => !gone.includes(l.url)), ...(skips ? { skips } : {}), checks: tried.checks, settings: tried.settings,
    links: { portal: door && !gone.includes(door) ? door : undefined, create: (proof.create ?? shows.create)?.url, review: form && !gone.includes(form) ? form : (proof.wait ?? proof.gate ?? shows.gate)?.url },
    sources: mostUseful().map((p) => ({ url: p.url, title: titleOf(p), official: true })),
  };
  const guide = compose(result);
  yield say("done", `Wrote the guide. ${guide.unknown.length ? `${guide.unknown.length} thing${guide.unknown.length > 1 ? "s" : ""} it couldn't find went into an email you can send` : "Nothing left open"}`);
  yield { guide, found: result };
}

const TOPIC: Record<string, [string, string]> = {
  create: ["how to get a client ID", "how to register an OAuth application and get the client ID and secret"],
  sandbox: ["testing before approval", "free sandbox, trial or developer account to test an integration"],
  gate: ["what stands in the way of real customers", "limits for new, unverified or uncertified apps, and the approval needed before production customers connect"],
  wait: ["how long approval takes", "how many business days or weeks app review, certification or approval takes"],
  open: ["a way round the review", "private or unlisted app: share an install link with customers at other companies without app review or a marketplace listing"],
  cost: ["what it costs", "developer pricing: fees for the API, app connections or partner tier"],
};
const ABOUT: Record<string, RegExp> = {
  create: /(creat|regist|new|get|manag).{0,24}(app|client|oauth|key|credential)|quick-?start|getting-?started/i,
  sandbox: /sandbox|test|demo|development/i,
  gate: /review|verif|certif|go-?live|publish|submit|approv|production/i,
  wait: /review|verif|certif|go-?live|publish|submit|approv/i,
  cost: /pric|cost|plan|fee/i,
};
const BESIDE_THE_POINT = /postman|sdk|blog|changelog|news|\/(?:marketplace|app-?store|integrations)\/(?:apps?|listings?)\//i; // a listing of somebody else's app says nothing about yours
const SAYS_NO = /\b(no|not|none|never|without|cannot|optional|unlisted)\b|n[’']t\b/i;
const ABOUT_REVIEW = /review|approv|verif|certif|process|submi|respon|go[- ]?live/i;

/** Short lines with a number or a rule in them make better proof than marketing. */
const weight = (q: Question, l: string) => {
  const words = l.split(" ").length;
  return Math.min(3, l.match(new RegExp(q.proof!.source, "gi"))?.length ?? 0) + (/\d/.test(l) ? 1 : 0) + (/\b(must|need|required?|only|until|before|limit|maximum|cannot|can't)\b/i.test(l) ? 1 : 0) + (words <= 18 ? 1 : words > 50 ? -2 : words > 35 ? -1 : 0) - (/\?$/.test(l) ? 2 : 0);
};

const whichLine = (n: string, q: Question, lines: Line[]): Ask => ({
  ask: q.key === "wait" ? `Which line says how long ${own(n)} review, verification, certification or approval of a developer's app takes?`
    : q.options ? `Which of these lines from ${own(n)} own site best answers this? ${q.ask}` : `Which of these lines from ${own(n)} own site best shows whether this is true? ${q.ask}`,
  options: Object.fromEntries([...lines.map((l, i) => [`line${i + 1}`, l.full]), ["none", "None of these lines answers it"]]),
});

const holdsUp = (n: string, q: Question, value: string, line: string, page: string) => {
  if (q.key === "wait") return `This line, from ${own(n)} page “${page}”, gives the time ${n} takes to review or approve an OAuth app or API integration made by an outside developer. Not a phone app, an ad, an identity check, a payment or a support ticket. Line: “${line}”`;
  // The lines the guide leans on were picked twice already. The rest weren't, so they have to stand on their own.
  const twice = q.main || q.key === "open" || q.key === "partner", truth = value === "no" ? "false" : "true";
  const how = twice ? `This line from ${own(n)} own site shows that the claim is ${truth}.` : `Someone who reads only this line, from ${own(n)} own site, can tell that the claim is ${truth}. Being about the same topic isn't enough.`;
  return `${how} Claim: ${q.options ? `${q.ask} ${q.options[value]}` : q.ask} Line: “${line}”`;
};

const linesOn = (book: { url: string; lines: Line[] }[], url: string, q: Question) => (book.find((p) => p.url === url)?.lines ?? []).filter((l) => q.proof!.test(l.full)).sort((x, y) => weight(q, y.full) - weight(q, x.full)).slice(0, 3).map((l) => l.full);

const showsIt = (n: string, q: Question, value: string, title: string, url: string, lines: string[]) =>
  `A developer opens a page on ${own(n)} own site to check an answer. Question: ${q.ask} Answer: ${q.options ? q.options[value] : value}. The page is about that, and shows the answer. Page: “${title}”, ${url}.${lines.length ? ` Lines on it: ${lines.map((l) => `“${l}”`).join(" ")}` : ""}`;

const WHO = "users?|installs?|installations?|connections?|customers?|tenants?|accounts?|organi[sz]ations?|compan(?:y|ies)|stores?|merchants?|workspaces?|sites?|locations?|athletes?|portals?|teams?";
const BEFORE_NUMBER = /(?:maximum\)?|limit(?:ed)?(?: to| of)?|up to|capped at|cap of|only|first|more than|at most|fewer than|less than)\D{0,40}?(\d[\d,]*)/i;
const AFTER_NUMBER = new RegExp(`(\\d[\\d,]*)\\s+(?:\\w+\\s+){0,3}(?:${WHO})\\b`, "i");
const TABLE_ROW = new RegExp(`^(?:\\w+ ){0,3}(?:${WHO})\\b[^:]{0,30}: *(\\d[\\d,]*),`, "i"); // "Connections: 5, 50, 1,000"

/** Lines that might say how many customers fit before approval. Pages go stale, so we keep every number and who said it. */
function limitCandidates(book: { url: string; lines: Line[] }[]) {
  const seen = [...new Map(book.flatMap((p) => p.lines.map((l) => [l.text, { ...l, url: p.url }] as const))).values()].filter(({ text: l }) => TABLE_ROW.test(l) || (/maximum|limit|up to|cap(ped)?\b|only|first|more than|at most|fewer than|less than|before/i.test(l) && new RegExp(`\\b(${WHO})\\b`, "i").test(l) && !/per (second|minute|hour|day)|requests?\b|calls?\b|rate limit/i.test(l)));
  return seen.flatMap((s) => {
    const number = (s.text.match(TABLE_ROW) ?? s.text.match(BEFORE_NUMBER) ?? s.text.match(AFTER_NUMBER))?.[1].replace(/,/g, "");
    return number && +number > 1 && +number <= 100_000 ? [{ ...s, number }] : [];
  }).sort((a, b) => fit(b.text) - fit(a.text)).slice(0, 16);
}

/** Lines about apps nobody has approved yet come first. Lines about file sizes and seats come last. */
const fit = (l: string) => (/\b(before|until|prior to|un(?:verified|certified|listed|approved)|not (?:been |yet )*(?:verified|approved|listed)|development mode|new apps?|starter|free|testing)\b/i.test(l) ? 2 : 0) + (/\b(app|apps|integration|client)\b/i.test(l) ? 1 : 0) + (/install|connect|authori[sz]/i.test(l) ? 1 : 0) - (/\b(characters?|bytes?|[MK]B|fields?|records?|webhooks?|scopes?|redirect|seats?|per page|test accounts?)\b/i.test(l) ? 2 : 0);

/** Links on the provider's own pages that might open the "create app" page. */
function appLinks(pages: Page[], app: App) {
  const links = pages.flatMap((p) => [...p.text.matchAll(/\[([^\]]{2,60})\]\((https:\/\/[^)\s]+)\)/g)].map((m) => ({ label: m[1].trim(), url: m[2].replace(/[?#].*$/, "") })));
  const likely = links.filter((l) => isOfficial(l.url, app.brand) && /app|console|portal|dashboard|developer|manage|integration|credential|client/i.test(l.label + new URL(l.url).pathname) && !/\.(png|jpe?g|svg|pdf)$|\/(docs?|documentation|blog|legal|terms|support|help|reference|changelog)\/|fwlink/i.test(l.url));
  return [...new Map(likely.map((l) => [l.url, l])).values()].slice(0, 24);
}

/** The sign-in address the provider's pages mention most. */
export function signInAddress(pages: string, brand: string): string | undefined {
  const urls = (pages.match(/https:\/\/[^\s"'<>()\]|`\\]+/g) ?? []).map((u) => u.replace(/[.,;:*]+$/, "")).filter((u) => !/[{}$[]|your|example|%7B/i.test(u));
  const doors = urls.filter((u) => /\/(authorize|oauth2?\/(v\d\/)?auth|connect\/auth|oauth\/request)\b\/?(\?|$)/i.test(u) && u.includes(brand)).map((u) => u.split("?")[0]);
  const count = (u: string) => doors.filter((x) => x === u).length - (/sandbox|demo|test|staging/i.test(u) ? 100 : 0);
  return doors.sort((a, b) => count(b) - count(a))[0];
}
