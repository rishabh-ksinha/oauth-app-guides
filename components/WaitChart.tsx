import { Bar } from "./Bar.tsx";
import { days, sayMinutes } from "../lib/text.ts";
import type { Guide } from "../lib/types.ts";

export type Row = { to: React.ReactNode; far: string; wait?: boolean };

/** How long a row is, in days. Null means nobody gives a date. */
export const spanOf = (r: Row): [number, number] | null => (r.wait ? days(r.far) : [0, 0]);
export const scaleOf = (rows: Row[]) => Math.ceil(Math.max(56, ...rows.map((r) => spanOf(r)?.[1] ?? 0)) / 14) * 14;

/** How long until each thing is live. A bar with no end is a provider that gives no date. */
export function WaitChart({ title, rows, note }: { title: string; rows: Row[]; note?: string }) {
  const max = scaleOf(rows), ticks = Array.from({ length: max / 14 + 1 }, (_, i) => i * 2);
  const blank = rows.some((r) => !spanOf(r));
  return (
    <section className="chart" style={{ "--ticks": max / 14 } as React.CSSProperties}>
      <header><h2>{title}</h2><span>Weeks</span></header>
      <dl>
        {rows.map((r, i) => (
          <div key={i} className={spanOf(r) ? (r.wait ? "wait" : undefined) : "blank"}>
            <dt>{r.to}</dt>
            <dd className="track"><Bar id={`w${i}`} span={spanOf(r)} max={max} /></dd>
            <dd className="far">{r.far}</dd>
          </div>
        ))}
      </dl>
      <div className="axis" aria-hidden="true"><span>{ticks.map((t) => <i key={t}>{t}</i>)}</span></div>
      {(blank || note) && <footer>{note && <p>{note}</p>}{blank && <p className="legend">No end means no date given</p>}</footer>}
    </section>
  );
}

const people = (g: Guide) => g.limit?.text.match(/^[\d,]+/)?.[0];
const undated = (g: Guide) => g.everyone.from === "none" || !g.everyone.days;

export function guideRows(g: Guide): Row[] {
  if (g.sign) return g.sign;
  if (g.speed === "no-app") return [];
  return [
    { to: "Working for you", far: g.first.text, wait: !g.first.minutes },
    ...(people(g) ? [{ to: `Your first ${people(g)} customers`, far: "Same day" }] : []),
    { to: people(g) ? "Every customer after that" : "Any customer", far: undated(g) ? (g.everyone.from === "none" ? g.everyone.text : "They don't say") : g.everyone.text.replace(/^./, (c) => c.toUpperCase()), wait: undated(g) || Boolean(g.everyone.days?.[1]) },
  ];
}
export const ownTime = (g: Guide) => `Your own time: ${sayMinutes(g.effort.minutes)}`;

/** One line for the library. */
export function shortWait(g: Guide): { far: string; wait: boolean } {
  const later = undated(g) ? "no date" : g.everyone.text;
  switch (g.speed) {
    case "no-app": return { far: "No app needed", wait: false };
    case "today": return { far: "Same day", wait: false };
    case "admin": return { far: "Same day, admin approves", wait: false };
    case "capped": return { far: `${people(g) ?? "A few"} today, then ${later}`, wait: true };
    case "partner": return { far: "Partners only", wait: true };
    case "talk": return { far: "Ask them first", wait: true };
    case "unclear": return { far: "Can't tell yet", wait: true };
    default: return { far: undated(g) ? "Review, no date" : g.everyone.text.replace(/^./, (c) => c.toUpperCase()), wait: true };
  }
}
