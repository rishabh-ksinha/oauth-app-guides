import { look } from "../../../lib/look.ts";
import type { Look } from "../../../lib/types.ts";

const str = (v: unknown, max: number): v is string => typeof v === "string" && v.length > 0 && v.length <= max;

/** The browser agent sends the lines it wants to quote. We open the pages and say which lines are really there. */
export async function POST(req: Request) {
  if (req.headers.get("sec-fetch-site") !== "same-origin") return new Response("This one is only for the site itself.", { status: 403 });
  const job = (await req.json().catch(() => null)) as Parameters<Look>[0] | null;
  const fine = job && str(job.site, 100) && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(job.site) && (job.signIn === undefined || (str(job.signIn, 500) && URL.canParse(job.signIn)))
    && Array.isArray(job.lines) && job.lines.length <= 25
    && (job.pages === undefined || (Array.isArray(job.pages) && job.pages.length <= 30 && job.pages.every((u) => str(u, 500) && URL.canParse(u))))
    && job.lines.every((l) => str(l.url, 500) && URL.canParse(l.url) && str(l.line, 450) && Array.isArray(l.nearby) && l.nearby.length <= 40 && l.nearby.every((n) => str(n, 450)));
  if (!fine) return new Response("That isn't something we can look up.", { status: 400 });
  return Response.json(await look(job));
}
