import type { Metadata } from "next";
import Link from "next/link";
import { finish, saved, score } from "../../lib/library.ts";
import { MAIN, say } from "../../lib/questions.ts";

export const metadata: Metadata = { title: "What I checked", description: "How the agent did on eight apps before anything was fixed, and what changed because of it." };

const SHORT: Record<string, string> = { oauth: "OAuth?", create: "Client ID", sandbox: "Testing", gate: "What's in the way", wait: "How long", cost: "Cost" };

const LEARNED: [string, string][] = [
  ["It quoted a page that no longer exists.", "The search engine still had Xero's old limit of 25 connections. Xero took that page down, and the limit is 5. The agent now opens every page it quotes."],
  ["It read old docs.", "Gusto's 2024 docs promise one to two weeks. The current ones don't. Docs and posts dated more than a year ago no longer count."],
  ["It mixed up reviews.", "For Google it quoted a Play Store review time. A second judge now reads each line before it's used."],
  ["It skipped tables.", "Limits, prices and waiting times live in tables. It now reads each row with its column names."],
  ["It missed the partner rule.", "Docusign's two-day review is the easy part. Only partners may launch an app for many customers. That's now a question of its own."],
  ["It told people to wait for a review they could skip.", "Pipedrive only reviews apps that go in its marketplace. A private one can go to any customer the same day. The agent now looks for a way round first."],
  ["It took a waiting time from a summary box.", "Zoom's page says 72 hours in the summary and 5 business days in the text. The agent now reads the text, and if two times disagree it plans for the longer one."],
  ["Some links missed the point.", "It showed a Maps page as proof that you can test Google sign-in. Now the second judge has to agree that a page shows the answer, and dead pages are left out."],
  ["The second judge got careless with long lists.", "Asked 46 things at once, it was 42% sure that HubSpot's “you'll be limited to 25 installs” is a limit. Asked 15, it was 99% sure. It now gets short lists."],
  ["It wrote a guide for an app I made up.", "Now it says it can't find the app and asks for a website."],
];

export default function Page() {
  const checked = saved.filter((s) => s.fix).map((s) => ({ guide: finish(s), marks: score(s) })).sort((a, b) => a.guide.name.localeCompare(b.guide.name));
  const all = checked.flatMap((c) => c.marks), count = (r: string) => all.filter((m) => m.result === r).length;
  const wrong = count("wrong"), open = count("left open");
  return (
    <>
      <section>
        <h1>What I checked</h1>
        <p className="lede">Eight guides, against the providers&apos; own pages, on 26 December 2026. On its own the agent got {count("right")} of {all.length} main answers right, {wrong} wrong, and left {open} open.</p>
        <div className="scroll">
          <table className="grid">
            <thead><tr><th scope="col">App</th>{MAIN.map((q) => <th scope="col" key={q.key}>{SHORT[q.key]}</th>)}</tr></thead>
            <tbody>
              {checked.map(({ guide, marks }) => (
                <tr key={guide.slug}>
                  <th scope="row"><Link href={`/g/${guide.slug}`}>{guide.name}</Link></th>
                  {marks.map((m) => <td key={m.key} className={m.result === "right" ? "right" : m.result === "wrong" ? "wrong" : "open"} title={say(m.key, m.said)}>{m.result === "right" ? "Right" : m.result === "wrong" ? `Wrong: ${say(m.key, m.said).toLowerCase()}` : "Left open"}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2>What it missed</h2>
        <ul className="notes">
          {checked.flatMap(({ guide }) => (guide.corrections ?? []).map((c) => (
            <li key={guide.slug + c.agent}><h3>{guide.name}: {c.agent.replace(/^It /, "it ")}</h3><p>{c.now} <a href={c.url} target="_blank" rel="noreferrer noopener">Source</a></p></li>
          )))}
        </ul>
        <p className="soft">It also beat me once. I had written that Gusto gives no time at all. The agent found “1 to 2 months” on the developer homepage, outside the docs.</p>
      </section>

      <section>
        <h2>What I changed because of it</h2>
        <ul className="notes">{LEARNED.map(([a, b]) => <li key={a}><h3>{a}</h3><p>{b}</p></li>)}</ul>
      </section>

      <section>
        <h2>What was tried</h2>
        <ul className="plain">
          <li>GitHub and LinkedIn: the create-app form was opened in a signed-in account to see what it asks for. Nothing was submitted.</li>
          <li>Slack: the create-app window was opened without signing in.</li>
          <li>Every guide: the server tried the sign-in address and the published OAuth settings.</li>
          <li>Not tried: no OAuth app was registered and no review was sent. Waiting times are what providers say.</li>
          <li>When a provider&apos;s pages disagree, two runs can differ. Those answers carry a note. Three more runs of these eight gave 41 or 42 right, and 1 to 4 wrong.</li>
        </ul>
      </section>
    </>
  );
}
