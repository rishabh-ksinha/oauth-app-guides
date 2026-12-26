// Dithered bars, the way Composio draws its charts: a 4x4 Bayer grid of 2px cells, solid at the start and thinning out.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const dots = (level: number, cell = 2) => BAYER.map((v, i) => (v < level ? `M${(i % 4) * cell} ${(i >> 2) * cell}h${cell}v${cell}h-${cell}z` : "")).join("");

/** The parts of a bar, in percent. It's solid up to the shortest wait and thins out to the longest. No date means it never ends. */
export function parts(span: [number, number] | null, max: number) {
  const from = span ? (span[0] / max) * 100 : 0, to = span ? (span[1] / max) * 100 : 100, n = span ? 8 : 14;
  const fade = to > from ? Array.from({ length: n }, (_, i) => ({ x: from + ((to - from) * i) / n, w: (to - from) / n, level: Math.max(1, Math.round((span ? 13 : 11) * (1 - i / n))) })) : [];
  return { from, to, fade, ends: Boolean(span) && to > 0 };
}

export function Bar({ id, span, max }: { id: string; span: [number, number] | null; max: number }) {
  const { from, to, fade, ends } = parts(span, max);
  return (
    <svg className="bar" width="100%" height="16" aria-hidden="true" shapeRendering="crispEdges">
      <defs>
        {[...new Set(fade.map((f) => f.level))].map((l) => (
          <pattern key={l} id={`${id}-${l}`} width="8" height="8" patternUnits="userSpaceOnUse"><path d={dots(l)} fill="currentColor" /></pattern>
        ))}
      </defs>
      <rect width={from ? `${from}%` : 3} height="16" fill="currentColor" />
      {fade.map((f) => <rect key={f.x} x={`${f.x}%`} width={`${f.w}%`} height="16" fill={`url(#${id}-${f.level})`} />)}
      {ends && <rect x={`${to}%`} width="1" height="16" fill="currentColor" transform="translate(-1)" />}
    </svg>
  );
}
