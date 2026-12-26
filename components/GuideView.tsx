import { Copy } from "./Copy.tsx";
import { guideRows, Sign } from "./Sign.tsx";
import { HOW, matters, toMarkdown } from "../lib/markdown.ts";
import { byKey, say } from "../lib/questions.ts";
import type { Answer, Guide, Note, Source } from "../lib/types.ts";

const where = (s: Source) => new URL(s.url).hostname.replace(/^www\./, "");
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const Out = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} target="_blank" rel="noreferrer noopener">{children}</a>;

function Notes({ notes }: { notes: Note[] }) {
  return (
    <ul className="notes">
      {notes.map((n) => (
        <li key={n.text}>
          <h3>{n.text}</h3>
          <p>{n.fix} {n.source && <Out href={n.source.url}>{where(n.source)}</Out>}</p>
        </li>
      ))}
    </ul>
  );
}

function Proof({ a }: { a: Answer }) {
  const q = byKey[a.key];
  return (
    <tr>
      <th scope="row">{q.group === "review" ? `They ask for ${q.short}` : q.short}</th>
      <td>
        <b>{say(a.key, a.value)}</b>
        {a.source?.quote && <q>{a.source.quote}</q>}
        {a.note && <span className="torn">{a.note}</span>}
      </td>
      <td>
        <span className={`how ${a.level}`}>{HOW[a.level].replace(/^./, (c) => c.toUpperCase())}</span>
        {a.source && <Out href={a.source.url}>{where(a.source)}</Out>}
        {a.level === "quoted" && a.source?.onPage && <small>We opened the page and it&apos;s there</small>}
      </td>
    </tr>
  );
}

export function GuideView({ guide: g, link }: { guide: Guide; link?: string }) {
  const asked = g.answers.filter((a) => matters(g, a.key));
  const known = asked.filter((a) => a.level !== "unsure");
  const main = asked.filter((a) => byKey[a.key].main);
  const rest = known.filter((a) => !byKey[a.key].main && !(byKey[a.key].group === "review" && a.value === "no"));
  const tried = [...(g.tried ?? []).map((text) => ({ text, url: undefined })), ...g.checks];
  return (
    <article className="guide">
      <Sign name={<h1>{g.name}</h1>} line={g.headline} tab={g.hard} rows={guideRows(g)} />

      <div className="intro">
        <p>{g.why}</p>
        {g.limit?.clash && <p>{g.limit.clash}</p>}
        <p className="stamp">
          {g.by === "checked" ? <>Written by the agent, then checked against {g.name}&apos;s own pages on {day(g.made)}.</> : <>Written by the agent on {day(g.made)}. Nobody has checked it, so open the sources before you plan around it.</>}
          {(g.by === "checked" || g.everyone.from === "provider") && ` Waiting times come from ${g.name}'s pages.`} Your own hours are an estimate.
        </p>
        <div className="actions">
          <Copy label="Copy link" text={link} />
          <Copy label="Copy for your coding agent" text={toMarkdown(g, link)} />
          <a href={`/live?fresh=1&app=${encodeURIComponent(g.website)}`}>Run the agent again</a>
        </div>
      </div>

      {g.shortcuts.length > 0 && (
        <section>
          <h2>You may not need your own app</h2>
          <Notes notes={g.shortcuts} />
        </section>
      )}

      <section>
        <h2>The steps</h2>
        <p>Some of these need you. Your coding agent can do the rest.</p>
        <ol className="road">
          <li className="lanes" aria-hidden="true"><span>You</span><span>Your agent</span></li>
          {g.steps.map((s, i) => (
            <li key={i} className={s.who}>
              <h3><span className="n">{i + 1}</span> {s.title}</h3>
              <p><span className="who">{s.who === "you" ? "You" : "Your agent"}</span>{s.body}</p>
              {s.link && <p><Out href={s.link.url}>{s.link.label}</Out></p>}
            </li>
          ))}
        </ol>
      </section>

      {g.needs.length > 0 && (
        <section>
          <h2>Have these ready for {g.name}</h2>
          <ul className="plain">{g.needs.map((n) => <li key={n}>{n.replace(/^./, (c) => c.toUpperCase())}</li>)}</ul>
        </section>
      )}

      {g.blockers.length > 0 && (
        <section>
          <h2>If you get stuck</h2>
          <Notes notes={g.blockers} />
        </section>
      )}

      {g.extra && (
        <section>
          <h2>If you want a marketplace listing</h2>
          <Notes notes={[g.extra]} />
        </section>
      )}

      {g.corrections && g.corrections.length > 0 && (
        <section>
          <h2>What the agent got wrong or missed</h2>
          <ul className="notes">
            {g.corrections.map((c) => <li key={c.agent}><h3>{c.agent}</h3><p>{c.now} <Out href={c.url}>{new URL(c.url).hostname.replace(/^www\./, "")}</Out></p></li>)}
          </ul>
        </section>
      )}

      <section>
        <h2>What this is based on</h2>
        <div className="scroll">
          <table>
            <thead className="vh"><tr><th>Question</th><th>Answer</th><th>How we know</th></tr></thead>
            <tbody>{main.map((a) => <Proof key={a.key} a={a} />)}</tbody>
          </table>
          {rest.length > 0 && (
            <details>
              <summary>{rest.length} smaller {rest.length === 1 ? "question" : "questions"}</summary>
              <table><thead className="vh"><tr><th>Question</th><th>Answer</th><th>How we know</th></tr></thead><tbody>{rest.map((a) => <Proof key={a.key} a={a} />)}</tbody></table>
            </details>
          )}
        </div>
        {tried.length > 0 && (
          <>
            <h3>What was tried, not just read</h3>
            <ul className="plain">{tried.map((c) => <li key={c.text}>{c.text}{c.url && <> <Out href={c.url}>{new URL(c.url).hostname}</Out></>}</li>)}</ul>
          </>
        )}
      </section>

      {(g.email || (g.open?.length ?? 0) > 0) && (
        <section>
          <h2>Still open</h2>
          {(g.open ?? []).length > 0 && <ul className="plain">{g.open!.map((o) => <li key={o}>{o}</li>)}</ul>}
          {g.email && (
            <>
              <p>Nobody publishes this, so here&apos;s an email that asks for it.</p>
              <pre className="email">{g.email}</pre>
              <Copy label="Copy the email" text={g.email} />
            </>
          )}
        </section>
      )}

      {g.sources.length > 0 && (
        <section>
          <h2>Pages the agent used</h2>
          <ul className="plain">{g.sources.map((s) => <li key={s.url}><Out href={s.url}>{s.title || s.url}</Out></li>)}</ul>
        </section>
      )}
    </article>
  );
}
