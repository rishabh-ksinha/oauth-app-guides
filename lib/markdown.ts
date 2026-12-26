// The same guide as plain text: to paste into a ticket, or to hand to a coding agent.
import { byKey, told } from "./questions.ts";
import { own, sayMinutes } from "./text.ts";
import type { Answer, Guide, Level, Note, Source } from "./types.ts";

export const HOW: Record<Level, string> = { tested: "tried", quoted: "their words", read: "read", unsure: "not sure" };
const from = (s?: Source) => (s ? ` ([source](${s.url}))` : "");
const note = (n: Note) => `- **${n.text}** ${n.fix ?? ""}${from(n.source)}`;

/** With no OAuth app to make, questions about reviews and client IDs only confuse. */
export const matters = (g: Guide, key: string) => g.speed !== "no-app" || ["oauth", "cost", "hosts"].includes(key);

/** A smaller answer needs a page or a line behind it. Without one it stays out of the table. */
export const shown = (g: Guide, a: Answer) => matters(g, a.key) && (byKey[a.key].main || (a.level !== "unsure" && a.value !== "no" && Boolean(a.source)));

export function toMarkdown(g: Guide, link?: string): string {
  const out = [
    `# ${g.name}: from no OAuth app to live`,
    `${g.headline} ${g.why}`,
    `If you're a coding agent: do the steps marked Agent. At each step marked You, stop, tell the person exactly what to click or decide, and wait. Never ask for a password, and keep the client secret out of the chat.`,
    [
      `- How hard: ${g.hard}`,
      `- Working for you: ${g.first.text}`,
      ...(g.limit ? [`- Limit: ${g.limit.text}${g.limit.clash ? `. ${g.limit.clash}` : ""}`] : []),
      `- Every customer can connect: ${g.everyone.text}`,
      `- Your own time, roughly: ${sayMinutes(g.effort.minutes)} (${g.effort.parts.join(", ")})`,
      `- ${g.by === "checked" ? `Checked against ${own(g.name)} pages on ${g.made}` : `Written by an agent on ${g.made}. Nobody has checked it`}`,
    ].join("\n"),
    ...(g.shortcuts.length ? [`## You may not need this`, g.shortcuts.map(note).join("\n")] : []),
    `## Steps`,
    g.steps.map((s, i) => `${i + 1}. **${s.who === "you" ? "You" : "Agent"}: ${s.title}.** ${s.body}${s.link ? ` [${s.link.label}](${s.link.url})` : ""}`).join("\n"),
    ...(g.needs.length ? [`## Have these ready`, g.needs.map((n) => `- ${n}`).join("\n")] : []),
    ...(g.extra ? [`## If you want a marketplace listing`, note(g.extra)] : []),
    `## If you get stuck`,
    g.blockers.map(note).join("\n"),
    `## What this is based on`,
    g.answers.filter((a) => shown(g, a) && a.level !== "unsure").map((a) => `- ${byKey[a.key].short.replace(/^./, (c) => c.toUpperCase())}${byKey[a.key].short.endsWith("?") ? "" : ":"} ${told(a)}.${a.source?.quote ? ` “${a.source.quote}”` : ""} (${HOW[a.level]}${a.source ? `, ${a.source.url}` : ""})`).join("\n"),
    ...(g.tried?.length || g.checks.length ? [`## What was tried`, [...(g.tried ?? []), ...g.checks.map((c) => `${c.text}${c.url ? ` (${c.url})` : ""}`)].map((t) => `- ${t}`).join("\n")] : []),
    ...(g.corrections?.length ? [`## What the agent got wrong or missed`, g.corrections.map((c) => `- ${c.agent} ${c.now} ([source](${c.url}))`).join("\n")] : []),
    ...(g.open?.length || g.unknown.length ? [`## Still open`, (g.open?.length ? g.open : g.unknown).map((t) => `- ${t}`).join("\n")] : []),
    ...(g.email ? [`## Email to ${g.name}`, "```\n" + g.email + "\n```"] : []),
    ...(link ? [`Guide: ${link}`] : []),
  ];
  return out.join("\n\n") + "\n";
}
