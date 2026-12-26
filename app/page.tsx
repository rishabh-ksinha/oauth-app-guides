import Link from "next/link";
import { Search } from "../components/Search.tsx";
import { shortWait, Sign } from "../components/Sign.tsx";
import { counts, first100, library } from "../lib/library.ts";

export default function Page() {
  const checked = library.filter((g) => g.by === "checked"), drafts = library.filter((g) => g.by === "agent");
  const written = new Set(library.map((g) => g.name));
  const todo = first100.filter((f) => !written.has(f.name));
  const row = (g: (typeof library)[number]) => ({ to: <Link href={`/g/${g.slug}`}>{g.name}</Link>, ...shortWait(g) });
  return (
    <>
      <section className="hero">
        <div>
          <h1>How far is your OAuth app from live?</h1>
          <p>Some providers take ten minutes. Some take two months and a security review. Type an app, and an agent reads its docs, finds what stands between you and your customers, and writes the steps.</p>
          <Search big names={first100.map((f) => f.name)} />
          <p className="try">Try one that isn&apos;t written yet: {["Jobber", "Attio", "Razorpay"].map((n, i) => <span key={n}>{i > 0 && ", "}<a href={`/live?app=${n}`}>{n}</a></span>)}.</p>
        </div>
        <div id="library">
          <Sign tab="Open to every customer" rows={checked.map(row)} />
          <p className="key"><span>Yellow</span> means you&apos;re waiting for someone else.</p>
        </div>
      </section>

      <section className="what">
        <h2>What a guide tells you</h2>
        <ul className="notes">
          <li><h3>Two waits, not one</h3><p>How long until it works for you, and how long until any customer can connect. Most docs only cover the first.</p></li>
          <li><h3>Who does what</h3><p>Every step is yours or your coding agent&apos;s. Copy the guide into the agent and it knows where to stop and ask you.</p></li>
          <li><h3>How each fact is known</h3><p>Tried, in the provider&apos;s words, read, or not sure. Whatever nobody publishes goes into an email you can send.</p></li>
        </ul>
      </section>

      <section className="hundred">
        <h2>The first 100</h2>
        <p>
          Composio lists {counts.notManaged} apps as “bring your own OAuth app”. For {counts.self} of them nobody has to create one, because the client registers itself. What&apos;s left comes from {counts.providers} providers. In {counts.stuck} cases there&apos;s no Composio app to borrow and OAuth is the only way in, so those come first, plus {100 - counts.stuck} that teams outgrow, like Google and Slack.
        </p>
        {drafts.length > 0 && (
          <>
            <h3>Written by the agent, not checked yet</h3>
            <ul className="names">{drafts.map((g) => <li key={g.slug}><Link href={`/g/${g.slug}`}>{g.name}</Link></li>)}</ul>
          </>
        )}
        <h3>Next up. Pick one and the agent writes it now</h3>
        <ul className="names">{todo.map((f) => <li key={f.name}><a href={`/live?app=${encodeURIComponent(f.name)}`} rel="nofollow">{f.name}</a></li>)}</ul>
        <h3>For agents</h3>
        <p>Add <code>.md</code> to a guide&apos;s address, or call <code>/api/guide?app=procore</code>. Both answer in Markdown.</p>
      </section>
    </>
  );
}
