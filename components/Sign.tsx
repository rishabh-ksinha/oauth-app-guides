import type { Guide } from "../lib/types.ts";
import { sayMinutes } from "../lib/text.ts";

export type Row = { to: React.ReactNode; far: string; wait?: boolean };

/** A road sign: places on the left, how far on the right. Yellow means you're waiting for somebody else. */
export function Sign({ name, line, tab, rows, children }: { name?: React.ReactNode; line?: string; tab?: string; rows: Row[]; children?: React.ReactNode }) {
  return (
    <section className="sign">
      {tab && <p className="tab">{tab}</p>}
      <div className="board">
        {name}
        {line && <p className="line">{line}</p>}
        {children}
        {rows.length > 0 && (
          <dl>
            {rows.map((r, i) => (
              <div key={i}>
                <dt>{r.to}</dt>
                <dd className={r.wait ? "wait" : undefined}>{r.far}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}

const people = (g: Guide) => g.limit?.text.match(/^[\d,]+/)?.[0];

export function guideRows(g: Guide): Row[] {
  if (g.sign) return [...g.sign, { to: "Your own time in all", far: sayMinutes(g.effort.minutes) }];
  if (g.speed === "no-app") return [{ to: "Your own time", far: sayMinutes(g.effort.minutes) }];
  return [
    { to: "Working for you", far: g.first.text, wait: !g.first.minutes },
    ...(people(g) ? [{ to: `Your first ${people(g)} customers`, far: "Same day" }] : []),
    { to: people(g) ? "Every customer after that" : "Any customer can connect", far: g.everyone.from === "none" ? "They don't say" : g.everyone.text, wait: g.everyone.from === "none" || Boolean(g.everyone.days?.[1]) },
    { to: "Your own time in all", far: sayMinutes(g.effort.minutes) },
  ];
}

/** One line for the library board. */
export function shortWait(g: Guide): { far: string; wait: boolean } {
  switch (g.speed) {
    case "no-app": return { far: "No app needed", wait: false };
    case "today": return { far: "Same day", wait: false };
    case "admin": return { far: "Same day, admin approves", wait: false };
    case "capped": return { far: people(g) ? `${people(g)} customers today` : "A few customers today", wait: false };
    case "partner": return { far: "Partners only", wait: true };
    case "talk": return { far: "Ask them first", wait: true };
    case "unclear": return { far: "Can't tell yet", wait: true };
    default: return { far: g.everyone.from === "none" ? "Review, no time given" : g.everyone.text.replace(/^./, (c) => c.toUpperCase()), wait: true };
  }
}
