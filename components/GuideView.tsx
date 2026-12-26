import { Copy } from "./Copy.tsx";
import { guideRows, ownTime, WaitChart } from "./WaitChart.tsx";
import { matters, toMarkdown } from "../lib/markdown.ts";
import { byKey, say } from "../lib/questions.ts";
import type { Answer, Guide, Note, Source } from "../lib/types.ts";

const HOW: Record<Answer["level"], string> = { tested: "Tried", quoted: "Their words", read: "Read", unsure: "Not sure" };
const HEADS = <thead><tr><th scope="col">Question</th><th scope="col">Answer</th><th scope="col">How we know</th></tr></thead>;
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
        <span className={`how ${a.level}`}>{HOW[a.level]}</span>
        {a.source && <Out href={a.source.url}>{where(a.source)}</Out>}
        {a.level === "quoted" && a.source?.onPage && <small>Found on the page</small>}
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
  const rows = guideRows(g);
  return (
    <article className="guide">
      <section className="head">
        <div className="title"><h1>{g.name}</h1><span className="chip">{g.hard}</span></div>
        <p className="lede">{g.headline}</p>
        {rows.length > 0 && <WaitChart title="How long it takes" rows={rows} note={ownTime(g)} />}
      </section>

      <section className="about">
        <p>{g.why}</p>
        {g.limit?.clash && <p>{g.limit.clash}</p>}
        <p className="soft">
          {g.by === "checked" ? <>Written by the agent, then checked against {g.name}&apos;s pages on {day(g.made)}.</> : <>Written by the agent on {day(g.made)}. Nobody has checked it, so open the sources before you plan around it.</>}
          {(g.by === "checked" || g.everyone.from === "provider") && ` Waiting times are what ${g.name} says.`} Your own time is an estimate{rows.length ? "" : `: ${ownTime(g).split(": ")[1]}`}.
        </p>
        <div className="actions">
          <Copy main label="Copy for your coding agent" text={toMarkdown(g, link)} />
          <Copy label="Copy link" text={link} />
          <a className="button" href={`/live?fresh=1&app=${encodeURIComponent(g.website)}`}>Run it again</a>
        </div>
      </section>

      {g.shortcuts.length > 0 && (
        <section>
          <h2>You may not need your own app</h2>
          <Notes notes={g.shortcuts} />
        </section>
      )}

      <section>
        <h2>Steps</h2>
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
          <h2>Have these ready</h2>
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
          <h2>What the agent missed</h2>
          <ul className="notes">
            {g.corrections.map((c) => <li key={c.agent}><h3>{c.agent}</h3><p>{c.now} <Out href={c.url}>{new URL(c.url).hostname.replace(/^www\./, "")}</Out></p></li>)}
          </ul>
        </section>
      )}

      <section>
        <h2>Where this comes from</h2>
        <div className="scroll">
          <table>
            {HEADS}
            <tbody>{main.map((a) => <Proof key={a.key} a={a} />)}</tbody>
          </table>
          {rest.length > 0 && (
            <details>
              <summary>{rest.length} smaller {rest.length === 1 ? "question" : "questions"}</summary>
              <table>{HEADS}<tbody>{rest.map((a) => <Proof key={a.key} a={a} />)}</tbody></table>
            </details>
          )}
        </div>
        {tried.length > 0 && (
          <>
            <h3>What was tried</h3>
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
              <p className="soft">{g.by === "checked" ? "Their pages don't say." : "The agent couldn't find these on their pages."} Here&apos;s an email that asks.</p>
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
