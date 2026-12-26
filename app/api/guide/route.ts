// The agent on our side. The site streams from it when a browser can't run the agent itself.
// Agents can call it too:  curl "https://.../api/guide?app=procore"  answers in Markdown.
import { investigate } from "../../../lib/agent.ts";
import { findSaved } from "../../../lib/library.ts";
import { look } from "../../../lib/look.ts";
import { toMarkdown } from "../../../lib/markdown.ts";
import { pack } from "../../../lib/pack.ts";
import { Web } from "../../../lib/web.ts";

export const maxDuration = 60;
const markdown = { "content-type": "text/markdown; charset=utf-8" };

// Twelve guides per visitor every ten minutes. After that the site runs the agent in their browser instead.
// Kept in memory, so it's a speed bump and not a wall.
const visits = new Map<string, number[]>();
function tooMany(ip: string) {
  const recent = (visits.get(ip) ?? []).filter((t) => Date.now() - t < 600_000);
  if (visits.size > 5000) visits.clear();
  visits.set(ip, [...recent, Date.now()]);
  return recent.length >= 12;
}

export async function GET(req: Request) {
  const url = new URL(req.url), app = (url.searchParams.get("app") ?? "").trim().slice(0, 80), stream = url.searchParams.has("stream");
  if (!app) return new Response("Add the app's name or website, like /api/guide?app=procore\n", { status: 400 });

  const ready = stream ? undefined : findSaved(app);
  if (ready && !url.searchParams.has("fresh")) return new Response(toMarkdown(ready, `${url.origin}/g/${ready.slug}`), { headers: markdown });
  if (tooMany(req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local")) return new Response("That's a lot of guides in a few minutes. Give it ten and try again.\n", { status: 429 });

  const run = investigate(app, look, new Web(process.env.PARALLEL_API_KEY));
  if (stream) {
    const out = new ReadableStream<Uint8Array>({
      async pull(c) {
        try {
          const { done, value } = await run.next();
          if (done) c.close();
          else c.enqueue(new TextEncoder().encode(JSON.stringify(value) + "\n"));
        } catch {
          c.enqueue(new TextEncoder().encode(JSON.stringify({ error: "Something broke while reading. Try again in a minute.", busy: true }) + "\n"));
          c.close();
        }
      },
    });
    return new Response(out, { headers: { "content-type": "application/x-ndjson", "cache-control": "no-store" } });
  }
  try {
    for await (const e of run) {
      if ("error" in e) return new Response(`${e.error}\n`, { status: e.busy ? 503 : 404 });
      if ("guide" in e) return new Response(toMarkdown(e.guide, `${url.origin}/s/${await pack(e.found)}`), { headers: markdown });
    }
  } catch { /* said below */ }
  return new Response("The agent stopped without an answer. Try again.\n", { status: 502 });
}
