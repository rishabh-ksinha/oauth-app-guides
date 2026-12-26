"use client";
import { useEffect, useRef, useState } from "react";
import { GuideView } from "./GuideView.tsx";
import { Search } from "./Search.tsx";
import { pack } from "../lib/pack.ts";
import type { Guide, LogLine } from "../lib/types.ts";

type Line = LogLine & { at: number };

export function Live({ app, names, serverFirst }: { app: string; names: string[]; serverFirst: boolean }) {
  const [log, setLog] = useState<Line[]>([]);
  const [guide, setGuide] = useState<Guide>();
  const [link, setLink] = useState<string>();
  const [error, setError] = useState<string>();
  const run = useRef(0);

  useEffect(() => {
    const mine = ++run.current, start = performance.now();
    setLog([]); setGuide(undefined); setError(undefined);
    (async () => {
      try {
        const { generate } = await import("../lib/generate.ts");
        for await (const e of generate(app, serverFirst)) {
          if (mine !== run.current) return;
          if ("log" in e) setLog((l) => [...l, { ...e.log, at: (performance.now() - start) / 1000 }]);
          else if ("error" in e) setError(e.error);
          else {
            const path = `/s/${await pack(e.found)}`;
            setLink(location.origin + path);
            setGuide(e.guide);
            document.title = `${e.guide.name}: ${e.guide.headline}`;
            history.replaceState(null, "", path); // the address bar now holds a link you can share
          }
        }
      } catch {
        if (mine === run.current) setError("Something broke while reading. Try again in a minute.");
      }
    })();
    return () => { run.current++; };
  }, [app, serverFirst]);

  const steps = (
    <div className="log">
      <header><span>Agent</span><span>{log.length} steps, {(log.at(-1)?.at ?? 0).toFixed(1)}s</span></header>
      <ol aria-live="polite">
        {log.map((l, i) => (
          <li key={i} className={l.kind}>
            <time>{l.at.toFixed(1)}s</time>
            <span>{l.text} {l.url && <a href={l.url} target="_blank" rel="noreferrer noopener">{new URL(l.url).hostname.replace(/^www\./, "")}</a>}</span>
          </li>
        ))}
        {!guide && !error && <li className="busy"><time /><span>Reading</span></li>}
      </ol>
    </div>
  );

  if (guide) {
    return (
      <>
        <GuideView guide={guide} link={link} />
        <section className="after">
          <h2>What the agent did</h2>
          {steps}
        </section>
      </>
    );
  }
  return (
    <section>
      <h1>{app}</h1>
      <p className="lede">{error ? "No guide for this one yet." : "The agent is reading the docs. Give it ten to twenty seconds."}</p>
      {(!error || log.length > 0) && steps}
      {error && (
        <div className="failed" role="alert">
          <p>{error}</p>
          <Search names={names} value={app} />
        </div>
      )}
    </section>
  );
}
