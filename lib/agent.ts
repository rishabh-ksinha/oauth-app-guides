// The agent. It asks, reads, doubts, asks again, then checks what it can for itself.
//
//   1  work out which provider this is
//   2  ask every question once, and collect pages
//   3  read the provider's own pages
//   4  ask the main questions again using only those pages
//   5  find the line that proves each answer, and open the page to see if it's really there
//   6  try the provider's public addresses
//   7  write the guide, with the gaps left visible
import { onPage, tryProvider } from "./checks.ts";
import { compose } from "./compose.ts";
import { identify, isOfficial, type App } from "./identify.ts";
import { MAIN, QUESTIONS, type Question } from "./questions.ts";
import { shortQuote, toLines } from "./text.ts";
import type { Answer, Guide, LogLine, Source } from "./types.ts";
import { Web, type Page, type Pick } from "./web.ts";

export type Event = { log: LogLine } | { guide: Guide } | { error: string };
const say = (kind: LogLine["kind"], text: string, url?: string): Event => ({ log: { kind, text, ...(url ? { url } : {}) } });
const host = (u: string) => new URL(u).hostname.replace(/^www\./, "");

export async function* investigate(input: string): AsyncGenerator<Event> {
  const web = new Web();
  const app = await identify(input, web);
  if (!app) {
    yield { error: `We couldn't find an app called “${input.slice(0, 60)}”. Try its website instead, like procore.com.` };
    return;
  }
  const n = app.name;
  yield say("find", `Took that to mean ${n}, at ${app.website}`, `https://${app.website}`);
  yield say("find", app.managed ? `Composio already has its own ${n} app` : app.known ? `Composio has ${n} tools, but you bring your own OAuth app` : `${n} isn't in Composio's catalogue, so this starts from its website`);

  // 2. Ask everything once, and look for pages at the same time.
  const state = { provider: n, website: app.website, situation: `A software product made by another company wants its customers, at many different companies, to connect their ${n} accounts with OAuth 2.0.`, today: new Date().toISOString().slice(0, 10) };
  const group = (g: Question["group"]) => QUESTIONS.filter((q) => q.group === g);
  const site = `site:${app.website}`;
  const [rounds, searches] = await Promise.all([
    Promise.all((["start", "live", "review", "tech"] as const).map((g) => web.decide(state, group(g)).catch(() => ({ picks: {}, pages: [] })))),
    Promise.all([
      web.search(`How a developer creates an OAuth app for ${n} and gets a client ID and secret`, [`${n} create OAuth app client ID`, `${site} OAuth client ID create app`, `${n} developer portal register application`]),
      web.search(`${n} app review, verification, certification or go-live: what it takes, limits before approval and how long it takes`, [`${n} app review approval time`, `${site} app review submit approval`, `${n} unverified app limit certification`]),
      web.search(`${n} OAuth refresh token lifetime, scope approval, developer pricing and fees`, [`${site} refresh token expires`, `${n} API pricing developer`, `${n} OAuth scopes approval`]),
    ].map((p) => p.catch(() => [] as Page[]))),
  ]);
  const first: Record<string, Pick | null> = Object.assign({}, ...rounds.map((r) => r.picks));
  if (!Object.values(first).some(Boolean)) {
    yield { error: "The search service we use is busy right now. Give it a minute and try again." };
    return;
  }

  const pages = new Map<string, Page>();
  for (const p of [...searches.flat(), ...rounds.flatMap((r) => r.pages)]) {
    const old = pages.get(p.url);
    pages.set(p.url, old ? { ...old, text: `${old.text}\n${p.text}`, date: old.date ?? p.date } : p);
  }
  const official = () => [...pages.values()].filter((p) => isOfficial(p.url, app.brand));
  yield say("find", `Found ${pages.size} pages, ${official().length} of them written by ${n}`);
  const sure = Object.values(first).filter((p) => p && p.confidence >= 0.75).length;
  yield say("ask", `Asked ${QUESTIONS.length} fixed questions. Sure about ${sure}, not sure about ${QUESTIONS.length - sure}`);

  // 3. Read the provider's own pages properly, the most useful ones first.
  const useful = (p: Page) => MAIN.reduce((s, q) => s + (q.proof!.test(p.text) ? 1 : 0), 0) + (/review|verif|certif|go-?live|oauth|publish|pricing/i.test(p.url) ? 2 : 0);
  const best = official().sort((a, b) => useful(b) - useful(a)).slice(0, 7);
  for (const p of best.slice(0, 5)) yield say("read", `Reading ${p.title.split(/\s[|–—-]\s/)[0].slice(0, 70) || host(p.url)}`, p.url);
  const [how, live] = await Promise.all([
    web.read(best.map((p) => p.url), `Creating an OAuth app, limits before approval, review steps, review time, fees`),
    web.read(best.slice(0, 4).map((p) => p.url), `How long tokens last, refresh tokens, admin approval, scopes that need approval`),
  ]);
  for (const p of [...how, ...live]) {
    const old = pages.get(p.url);
    pages.set(p.url, { ...p, title: old?.title || p.title, date: old?.date, text: `${old?.text ?? ""}\n${p.text}` });
  }

  // 4. Ask the main questions again, this time with only the provider's own words in front of the model.
  const theirs = official().map((p) => ({ url: p.url, lines: toLines(p.text) }));
  const digest = MAIN.map((q) => theirs.flatMap((p) => p.lines.filter((l) => q.proof!.test(l)).slice(0, 4)).slice(0, 14)).flat();
  const second = digest.length ? await web.decide({ ...state, [`lines_from_${app.brand}_own_pages`]: [...new Set(digest)].slice(0, 70) }, MAIN).then((r) => r.picks).catch(() => ({}) as typeof first) : {};
  const settled: Record<string, Pick & { note?: string }> = {};
  const doubts: string[] = [];
  for (const q of QUESTIONS) {
    const a = first[q.key], b = (second as typeof first)[q.key];
    if (!a && !b) settled[q.key] = { value: "unsure", confidence: 0 };
    else if (!a || !b) settled[q.key] = { ...(a ?? b)!, confidence: (a ?? b)!.confidence * (q.main ? 0.85 : 1) };
    else if (a.value === b.value) settled[q.key] = { value: a.value, confidence: Math.max(a.confidence, b.confidence) };
    else {
      const win = b.confidence >= a.confidence - 0.1 ? b : a;
      settled[q.key] = { value: win.value, confidence: win.confidence * (Math.min(a.confidence, b.confidence) > 0.6 ? 0.55 : 0.85), note: "Pages disagree on this one." };
      doubts.push(q.short.toLowerCase().replace(/\?$/, ""));
    }
  }
  yield say("doubt", doubts.length ? `Went back over the main ones using only ${n}'s pages. Changed or doubted: ${doubts.join("; ")}` : `Went back over the main ones using only ${n}'s pages. Nothing changed`);

  // 5. A line for each answer, from the provider's own pages. Where there isn't one, look again for just that.
  const lineFor = async (keys: string[]) => {
    const sets = Object.fromEntries(QUESTIONS.filter((q) => keys.includes(q.key) && q.proof && !["unsure", "no", "unpublished", "no_review"].includes(settled[q.key].value) || (q.key === "wait" && keys.includes("wait"))).map((q) => {
      const about = q.key === "wait" ? /review|approv|verif|certif|process|submi|respon|go[- ]?live/i : /./;
      const lines = [...new Set(theirs.flatMap((p) => p.lines))].filter((l) => q.proof!.test(l) && about.test(l));
      return [q.key, { ask: claim(n, q, settled[q.key].value), lines: lines.sort((x, y) => weight(q, y) - weight(q, x)).slice(0, 18) }];
    }));
    return web.choose({ provider: n }, sets).catch(() => ({}) as Awaited<ReturnType<Web["choose"]>>);
  };
  const chosen = await lineFor(QUESTIONS.map((q) => q.key));
  const thin = MAIN.filter((q) => q.key !== "oauth" && (settled[q.key].confidence < 0.7 || !chosen[q.key] || chosen[q.key]!.confidence < 0.4) && !(q.key === "wait" && settled.gate.value === "none" && settled.gate.confidence > 0.8)).slice(0, 4);
  if (thin.length) {
    yield say("doubt", `Not enough on ${thin.map((q) => TOPIC[q.key]).join(", ")}. Looking again for just that`);
    const again = await Promise.all(thin.map((q) => web.search(`${n}: ${q.ask}`, [`${n} ${WORDS[q.key][0]}`, `${site} ${WORDS[q.key][1]}`]).catch(() => [] as Page[])));
    const fresh = again.flat().filter((p) => isOfficial(p.url, app.brand));
    for (const p of again.flat()) {
      const old = pages.get(p.url);
      pages.set(p.url, old ? { ...old, text: `${old.text}\n${p.text}` } : p);
    }
    for (const p of fresh) {
      const old = theirs.find((t) => t.url === p.url);
      if (old) old.lines = [...new Set([...old.lines, ...toLines(p.text)])]; else theirs.push({ url: p.url, lines: toLines(p.text) });
    }
    const pile = thin.flatMap((q) => theirs.flatMap((p) => p.lines.filter((l) => q.proof!.test(l)).slice(0, 6)).sort((x, y) => weight(q, y) - weight(q, x)).slice(0, 22));
    const third = await web.decide({ ...state, [`lines_from_${app.brand}_own_pages`]: [...new Set(pile)] }, thin).then((r) => r.picks).catch(() => ({}) as typeof first);
    for (const q of thin) {
      const c = (third as typeof first)[q.key], now = settled[q.key];
      if (!c) continue;
      if (c.value === now.value) settled[q.key] = { ...now, confidence: Math.max(now.confidence, c.confidence) };
      else if (c.confidence > now.confidence + 0.1) settled[q.key] = { value: c.value, confidence: c.confidence * 0.85, note: "Pages disagree on this one." };
    }
    Object.assign(chosen, Object.fromEntries(Object.entries(await lineFor(thin.map((q) => q.key))).filter(([, v]) => v)));
  }
  const where = (line: string) => theirs.find((p) => p.lines.includes(line))!.url;
  const proof: Record<string, Source> = {};
  await Promise.all(Object.entries(chosen).map(async ([key, c]) => {
    if (!c || c.confidence < 0.4) return;
    const url = where(c.line);
    const seen = await onPage(url, c.line);
    if (seen === false && key !== "wait" && !pages.get(url)?.text.includes(c.line.slice(0, 30))) return;
    proof[key] = { url, title: pages.get(url)?.title, official: true, quote: shortQuote(c.line, QUESTIONS.find((q) => q.key === key)!.proof), onPage: seen ?? undefined };
  }));
  const proved = Object.values(proof);
  yield say("check", `Found the provider's own line for ${proved.length} answers. Opened the pages and saw ${proved.filter((s) => s.onPage).length} of them there`);

  // 6. Try the public addresses.
  const { checks, settings } = await tryProvider(app.website, theirs.map((p) => pages.get(p.url)!.text).join("\n"));
  for (const c of checks) yield say("check", c.text, c.url);

  // 7. Put it together.
  const fallback = (q: Question): Source | undefined => {
    const p = q.proof ? official().find((x) => q.proof!.test(x.text)) : undefined;
    return p ? { url: p.url, title: p.title, official: true } : undefined;
  };
  const answers: Answer[] = QUESTIONS.map((q) => {
    const s = settled[q.key];
    const known = q.key === "pkce" && settings.some((x) => x.pkce);
    if (known) return { key: q.key, value: s.value === "required" ? "required" : "supported", confidence: 1, level: "tested", source: { url: `https://${settings.find((x) => x.pkce)!.host}/.well-known/oauth-authorization-server`, official: true } };
    const line = proof[q.key];
    const level = line && s.confidence >= 0.35 ? "quoted" : s.confidence >= 0.6 ? "read" : "unsure";
    return { key: q.key, value: s.value, confidence: +s.confidence.toFixed(2), level: s.value === "unsure" ? "unsure" : level, source: line ?? fallback(q), ...(s.note ? { note: s.note } : {}) };
  });
  const waitLine = chosen.wait && proof.wait ? chosen.wait.line : undefined;
  const all = official();
  const pageFor = (re: RegExp, q: string) => proof[q]?.url ?? all.filter((p) => re.test(p.url + p.title)).sort((a, b) => useful(b) - useful(a))[0]?.url;
  const guide = compose({
    app, answers, waitLine, checks, settings,
    links: { portal: portal(app, all), create: pageFor(/oauth|app|auth|register|client/i, "create"), review: pageFor(/review|verif|certif|go-?live|publish|submit|approv/i, "wait") },
    sources: all.sort((a, b) => useful(b) - useful(a)).slice(0, 8).map((p) => ({ url: p.url, title: p.title.split(/\s[|–—]\s/)[0].slice(0, 90), official: true })),
  });
  yield say("done", `Wrote the guide. ${guide.unknown.length ? `${guide.unknown.length} thing${guide.unknown.length > 1 ? "s" : ""} nobody publishes went into an email you can send` : "Nothing left open"}`);
  yield { guide };
}

const TOPIC: Record<string, string> = { create: "how to get a client ID", sandbox: "testing before approval", gate: "what stands in the way of real customers", wait: "how long approval takes", cost: "what it costs" };
const WORDS: Record<string, [string, string]> = {
  create: ["how to register an OAuth application", "create new app client ID secret"],
  sandbox: ["free sandbox or developer test account", "sandbox developer account test"],
  gate: ["unverified app limit before approval production customers", "app approval required publish customers limit"],
  wait: ["app review how many days or weeks", "review takes business days weeks approval"],
  cost: ["developer API pricing fee for apps", "pricing developer plan API access fee"],
};

const claim = (n: string, q: Question, value: string) => q.key === "wait" ? `Which line says how long ${n}'s review, verification, certification or approval of a developer's app takes?`
  : `Which line best shows this about ${n}: “${q.options ? q.options[value] : q.ask}”`;

/** Lines with a number or a rule in them make better proof than marketing. */
const weight = (q: Question, l: string) => (l.match(new RegExp(q.proof!.source, "gi"))?.length ?? 0) + (/\d/.test(l) ? 1 : 0) + (/\b(must|need|required?|only|until|before|limit|maximum|cannot|can't)\b/i.test(l) ? 1 : 0) - (l.length > 260 ? 1 : 0) - (/\?$/.test(l) ? 1 : 0);

/** The page where you'd click "create app": a link on their own site that looks like a developer console. */
function portal(app: App, pages: Page[]): string | undefined {
  const links = pages.flatMap((p) => [...p.text.matchAll(/\[([^\]]{2,60})\]\((https:\/\/[^)\s]+)\)/g)].map((m) => ({ label: m[1], url: m[2].replace(/[?#].*$/, "") })));
  const score = (l: { label: string; url: string }) => {
    if (!isOfficial(l.url, app.brand) || /\.(png|jpg|svg|pdf)$/i.test(l.url)) return -1;
    const u = new URL(l.url);
    return (/^(my apps|app management|developer (portal|console|dashboard|center|hub)|create (an )?app|manage apps?|apps? console|apps & keys|your apps)/i.test(l.label.trim()) ? 4 : 0)
      + (/\/(my-?apps?|apps?(\/(new|create|manage))?|console|dashboard|manage|applications?)\/?$/i.test(u.pathname) ? 3 : 0)
      + (/^(developers?|dev|apps?|console|portal|my|account)\./i.test(u.hostname) ? 1 : 0) - (/docs?|documentation|blog|support|help|legal|terms/i.test(u.href) ? 3 : 0);
  };
  const best = links.map((l) => ({ ...l, s: score(l) })).sort((a, b) => b.s - a.s)[0];
  return best && best.s >= 4 ? best.url : undefined;
}

