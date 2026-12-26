// The picture people see when a guide is pasted into a chat: the same road sign.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { guideRows, shortWait } from "./Sign.tsx";
import type { Guide } from "../lib/types.ts";

export const size = { width: 1200, height: 630 };
const font = (weight: 600 | 800) => ({ name: "Overpass", weight, style: "normal" as const, data: readFileSync(join(process.cwd(), "assets", `overpass-${weight}.ttf`)) });

export function signImage(title: string, line: string, rows: { to: string; far: string; wait?: boolean }[]) {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#fff", padding: 36, fontFamily: "Overpass" }}>
        <div style={{ flex: 1, display: "flex", background: "#006747", borderRadius: 34, padding: 12 }}>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", border: "6px solid #fff", borderRadius: 24, padding: "36px 48px 22px", color: "#fff" }}>
            <div style={{ fontSize: title.length > 18 ? 56 : 82, fontWeight: 800, lineHeight: 1, letterSpacing: -2 }}>{title}</div>
            <div style={{ fontSize: 30, fontWeight: 600, lineHeight: 1.25, marginTop: 12, marginBottom: "auto" }}>{line}</div>
            {rows.map((r) => (
              <div key={r.to} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "2px solid rgba(255,255,255,0.4)", padding: "11px 0 7px", fontSize: 31, fontWeight: 600 }}>
                <div style={{ display: "flex" }}>{r.to}</div>
                <div style={{ display: "flex", ...(r.wait ? { background: "#ffcd00", color: "#000", borderRadius: 8, padding: "7px 18px 1px" } : {}) }}>{r.far}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: [font(600), font(800)] },
  );
}

export const guideImage = (g: Guide) => signImage(g.name, g.headline, guideRows(g).slice(0, -1).slice(0, 4).map((r) => ({ to: String(r.to), far: r.far, wait: r.wait })));
export const libraryImage = (guides: Guide[]) => signImage("How far is your OAuth app from live?", "", guides.map((g) => ({ to: g.name, ...shortWait(g) })));
