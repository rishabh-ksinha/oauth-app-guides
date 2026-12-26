// The picture people see when a guide is pasted into a chat: the same chart.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { dots, parts } from "./Bar.tsx";
import { guideRows, scaleOf, shortWait, spanOf, type Row } from "./WaitChart.tsx";
import type { Guide } from "../lib/types.ts";

export const size = { width: 1200, height: 630 };
const file = (name: string) => readFileSync(join(process.cwd(), "assets", name));
const fonts = () => [
  { name: "Geist", weight: 400 as const, style: "normal" as const, data: file("geist-400.ttf") },
  { name: "JetBrains Mono", weight: 400 as const, style: "normal" as const, data: file("jetbrains-mono-400.ttf") },
];
const W = 440, H = 27, CELL = 3, AMBER = "#f59f0a", SOFT = "rgba(255,255,255,0.64)";

function bar(id: string, span: [number, number] | null, max: number) {
  const { from, to, fade, ends } = parts(span, max), px = (p: number) => Math.round((p * W) / 100), color = span ? "#bdbdbd" : AMBER;
  const defs = [...new Set(fade.map((f) => f.level))].map((l) => `<pattern id="${id}${l}" width="${CELL * 4}" height="${CELL * 4}" patternUnits="userSpaceOnUse"><path d="${dots(l, CELL)}" fill="${color}"/></pattern>`).join("");
  const body = fade.map((f) => `<rect x="${px(f.x)}" width="${px(f.x + f.w) - px(f.x)}" height="${H}" fill="url(#${id}${f.level})"/>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" shape-rendering="crispEdges"><defs>${defs}</defs><rect width="${from ? px(from) : 4}" height="${H}" fill="${color}"/>${body}${ends ? `<rect x="${px(to) - 2}" width="2" height="${H}" fill="${color}"/>` : ""}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

export function chartImage(title: string, line: string, rows: Row[]) {
  const max = scaleOf(rows);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#0f0f0f", color: "#fff", padding: "56px 64px 48px", fontFamily: "Geist" }}>
        <div style={{ fontSize: title.length > 18 ? 58 : 84, lineHeight: 1.1, letterSpacing: "-0.025em" }}>{title}</div>
        <div style={{ fontSize: 29, lineHeight: 1.35, marginTop: 12, marginBottom: "auto", color: SOFT, letterSpacing: "-0.011em" }}>{line}</div>
        <div style={{ display: "flex", flexDirection: "column", borderTop: "2px solid #2c2c2c", paddingTop: 18 }}>
          {rows.map((r, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", padding: "9px 0", fontSize: 26, letterSpacing: "-0.011em" }}>
              <div style={{ display: "flex", width: 270 }}>{r.to}</div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img alt="" width={W} height={H} src={bar(`p${i}l`, spanOf(r), max)} />
              <div style={{ display: "flex", flex: 1, paddingLeft: 28, color: spanOf(r) ? "#fff" : AMBER }}>{r.far}</div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 22, fontFamily: "JetBrains Mono", fontSize: 18, letterSpacing: "0.05em", color: SOFT }}><span>OAUTH APP GUIDES</span><span>{`0 TO ${max / 7} WEEKS`}</span></div>
      </div>
    ),
    { ...size, fonts: fonts() },
  );
}

export const guideImage = (g: Guide) => chartImage(g.name, g.headline, guideRows(g).slice(0, 4));
export const libraryImage = (guides: Guide[]) => chartImage("How far is your OAuth app from live?", "Some providers take ten minutes. Some take two months.", guides.map((g) => ({ to: g.name, ...shortWait(g) })));
