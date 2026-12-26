import type { Metadata } from "next";
import Link from "next/link";
import { finish, saved, score } from "../../lib/library.ts";
import { MAIN, say } from "../../lib/questions.ts";

export const metadata: Metadata = { title: "What I checked", description: "How the agent did on eight apps before anything was fixed, and what changed because of it." };

const SHORT: Record<string, string> = { oauth: "OAuth?", create: "Client ID", sandbox: "Testing", gate: "What's in the way", wait: "How long", cost: "Cost" };

const LEARNED: [string, string][] = [
  ["It quoted a limit from a page that no longer exists.", "For Xero it said 25 connections. The search engine still had the old page, but Xero took it down and the limit is 5. The agent now opens every page it quotes, and a page that has moved stops counting."],
  ["It read old docs.", "Gusto's 2024 docs promise an answer in one to two weeks. The current ones don't. Pages for an API version more than a year old no longer count."],
  ["It mixed up reviews.", "In the Google guide it quoted a Play Store review time. A second judge now reads each line and asks whether it's really about approving an OAuth app."],
  ["It skipped tables.", "Limits, prices and waiting times live in tables. It now reads each row together with its column names."],
  ["It missed the partner rule.", "Docusign's two-day review is the easy part. Only partners may launch an app for many customers. Partner programmes now get a question of their own."],
  ["It told people to wait for a review they could skip.", "Pipedrive only reviews apps that go in its marketplace. A private one can go to any customer the same day. The agent now looks for a way round before it says wait."],
  ["It wrote a guide for an app I made up.", "It found a site with a similar name and carried on. Now it says it can't find the app and asks for a website."],
];

export default function Page() {
  const checked = saved.filter((s) => s.fix).map((s) => ({ guide: finish(s), marks: score(s) })).sort((a, b) => a.guide.name.localeCompare(b.guide.name));
  const all = checked.flatMap((c) => c.marks), count = (r: string) => all.filter((m) => m.result === r).length;
  const wrong = count("wrong"), open = count("left open");
  return (
    <div className="report">
      <h1>What I checked</h1>
      <p>Eight guides were compared with the providers&apos; own pages on 26 December 2026. This is how the agent did before anything was fixed: {count("right")} of {all.length} main answers right, {wrong} wrong and {open} left open.</p>

      <section>
        <h2>The agent on its own</h2>
        <div className="scroll">
          <table className="grid">
            <thead><tr><th scope="col">App</th>{MAIN.map((q) => <th scope="col" key={q.key}>{SHORT[q.key]}</th>)}</tr></thead>
            <tbody>
              {checked.map(({ guide, marks }) => (
                <tr key={guide.slug}>
                  <th scope="row"><Link href={`/g/${guide.slug}`}>{guide.name}</Link></th>
                  {marks.map((m) => <td key={m.key} className={m.result === "right" ? "right" : "wrong"} title={say(m.key, m.said)}><span>{m.result === "right" ? "Right" : m.result === "wrong" ? `Wrong: ${say(m.key, m.said).toLowerCase()}` : "Left open"}</span></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>“Left open” means it said it wasn&apos;t sure. That&apos;s the right answer when the pages disagree, but it still leaves you with work.</p>
      </section>

      <section>
        <h2>What it missed, app by app</h2>
        <ul className="notes">
          {checked.flatMap(({ guide }) => (guide.corrections ?? []).map((c) => (
            <li key={guide.slug + c.agent}><h3>{guide.name}: {c.agent.replace(/^It /, "it ")}</h3><p>{c.now} <a href={c.url} target="_blank" rel="noreferrer noopener">Source</a></p></li>
          )))}
        </ul>
        <p>It also beat me once. I had written that Gusto gives no time at all. The agent found “1 to 2 months” on the developer homepage, outside the docs.</p>
      </section>

      <section>
        <h2>What I changed in the agent because of it</h2>
        <ul className="notes">{LEARNED.map(([a, b]) => <li key={a}><h3>{a}</h3><p>{b}</p></li>)}</ul>
      </section>

      <section>
        <h2>What was tried, and what wasn&apos;t</h2>
        <ul className="plain">
          <li>GitHub and LinkedIn: the create-app form was opened in a signed-in account, to see what it really asks for. Nothing was submitted.</li>
          <li>Slack: the create-app window was opened without signing in.</li>
          <li>Every guide: the server tried the provider&apos;s sign-in address and its published OAuth settings.</li>
          <li>Not tried: no OAuth app was registered and no review was sent. Waiting times are what providers say, not what I measured.</li>
          <li>Two runs on the same app can differ when a provider&apos;s pages disagree. Those answers carry a note.</li>
        </ul>
      </section>
    </div>
  );
}
