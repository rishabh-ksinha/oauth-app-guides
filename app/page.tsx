import Link from "next/link";
import { Search } from "../components/Search.tsx";
import { shortWait, WaitChart } from "../components/WaitChart.tsx";
import { counts, first100, library } from "../lib/library.ts";
import { squash } from "../lib/text.ts";

export default function Page() {
  const checked = library.filter((g) => g.by === "checked"), drafts = library.filter((g) => g.by === "agent");
  const written = new Set(library.map((g) => squash(g.name)));
  const todo = first100.filter((f) => !written.has(squash(f.name)));
  return (
    <>
      <section className="hero">
        <div>
          <h1>How far is your OAuth app from live?</h1>
          <p className="lede">Some providers take ten minutes. Some take two months. Type an app, and an agent reads its docs and writes you the steps.</p>
          <Search names={first100.map((f) => f.name)} />
          <p className="try">Not written yet: {["Jobber", "Attio", "Razorpay"].map((n, i) => <span key={n}>{i > 0 && ", "}<a href={`/live?app=${n}`}>{n}</a></span>)}</p>
        </div>
        <div id="library">
          <WaitChart title="Until any customer can connect" rows={checked.map((g) => ({ to: <Link href={`/g/${g.slug}`}>{g.name}</Link>, ...shortWait(g) }))} />
        </div>
      </section>

      <section>
        <h2>What you get</h2>
        <ul className="three">
          <li><h3>Both waits</h3><p>How long until it works for you, and until any customer can connect. Docs usually cover the first.</p></li>
          <li><h3>Who does what</h3><p>Each step is yours or your coding agent&apos;s. Paste the guide into the agent and it stops where it needs you.</p></li>
          <li><h3>Where each fact came from</h3><p>Tried, in their words, read, or not sure. If nobody publishes it, you get an email that asks.</p></li>
        </ul>
      </section>

      <section className="hundred">
        <h2>The first 100</h2>
        <p className="soft">
          Composio lists {counts.notManaged} apps as “bring your own OAuth app”. For {counts.self} the client registers itself, so there&apos;s nothing to create. The rest come from {counts.providers} providers, and {counts.stuck} of those have no other way in. I start there, and add {100 - counts.stuck} that teams outgrow, like Google and Slack.
        </p>
        {drafts.length > 0 && (
          <>
            <h3>Drafts, not checked yet</h3>
            <ul className="names">{drafts.map((g) => <li key={g.slug}><Link href={`/g/${g.slug}`}>{g.name}</Link></li>)}</ul>
          </>
        )}
        <h3>Not written yet. Pick one</h3>
        <ul className="names">{todo.map((f) => <li key={f.name}><a href={`/live?app=${encodeURIComponent(f.name)}`} rel="nofollow">{f.name}</a></li>)}</ul>
        <h3>For agents</h3>
        <p className="soft">Add <code>.md</code> to a guide&apos;s address, or call <code>/api/guide?app=procore</code>.</p>
      </section>
    </>
  );
}
