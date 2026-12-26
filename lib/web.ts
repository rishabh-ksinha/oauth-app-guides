// Search and read with Exa, judge with Parallel. Both run free public MCP servers, so there's no key to set up.
// Parallel counts calls per hour and per address, so a whole guide is written with seven or eight of them.
import { Busy, call } from "./mcp.ts";

const EXA = "https://mcp.exa.ai/mcp";
const PARALLEL = "https://mcp.parallel.ai/mcp";

export type Page = { url: string; title: string; text: string };
export type Ask = { ask: string; options?: Record<string, string> }; // no options = a yes/no question
export type Reply = { pick: string; sure: number; yes: number }; // yes = how likely a yes is, from 0 to 1

const plain = (u: string) => u.replace(/^http:/, "https:").replace(/(#|%23).*$/, "").replace(/\?version=.*$/, "").replace(/\/$/, "");

/** Carry on without this if it fails, unless we've been told to slow down. */
export const soft = <T>(p: Promise<T>, empty: T) => p.catch((e) => { if (e instanceof Busy) throw e; return empty; });

export class Web {
  key?: string;
  session = crypto.randomUUID();
  calls = { exa: 0, parallel: 0 };
  notes: string[] = [];

  constructor(key?: string) {
    this.key = key;
  }

  private async use(who: "exa" | "parallel", name: string, args: Record<string, unknown>) {
    if (who === "exa") await this.turn();
    try {
      for (let go = 0; ; go++) {
        try {
          this.calls[who]++;
          return await (who === "exa" ? call(EXA, name, args) : call(PARALLEL, name, args, this.key));
        } catch (e) {
          this.notes.push(`${name}: ${String(e).slice(0, 200)}`);
          // Exa's "busy" means a few seconds. Parallel's means up to an hour, so there's no point in waiting for it.
          if (go === 2 || (who === "parallel" && (go || e instanceof Busy || (e as Error).name === "TimeoutError"))) throw e;
          await new Promise((r) => setTimeout(r, 700 * (go + 1)));
        }
      }
    } finally {
      if (who === "exa") { this.busy--; this.queue.shift()?.(); }
    }
  }

  /** Two at a time for Exa. */
  private busy = 0;
  private queue: (() => void)[] = [];
  private async turn() {
    if (this.busy >= 2) await new Promise<void>((go) => this.queue.push(go));
    this.busy++;
  }

  private async viaParallel(name: "web_search" | "web_fetch", args: Record<string, unknown>): Promise<Page[]> {
    const r = await this.use("parallel", name, { ...args, session_id: this.session });
    return (r.results ?? []).map((p: any) => ({ url: plain(p.url), title: p.title ?? "", text: (p.excerpts ?? [p.full_content ?? ""]).join("\n") }));
  }

  async search(query: string, objective: string): Promise<Page[]> {
    try {
      const text = String(await this.use("exa", "web_search_exa", { query, objective, numResults: 8 }));
      const pages = text.split(/\n(?=Title: )/).map((b) => ({ url: plain(b.match(/URL: (\S+)/)?.[1] ?? ""), title: b.match(/Title: (.*)/)?.[1] ?? "", text: b.replace(/^[\s\S]*?Highlights:\n/, "") }));
      return pages.filter((p) => p.url);
    } catch {
      return this.viaParallel("web_search", { objective, search_queries: [query] });
    }
  }

  /** Reads pages. Parallel keeps the links, which is how we find the "create app" page. Exa finds the passages. */
  async read(urls: string[], look: string, links: boolean): Promise<Page[]> {
    if (!urls.length) return [];
    if (links) return this.viaParallel("web_fetch", { urls, objective: look.slice(0, 200) });
    const text = String(await this.use("exa", "web_fetch_exa", { urls, query: look, maxCharacters: 7000 }));
    return text.split(/\n(?=# .*\nURL: )/).map((b) => ({ url: plain(b.match(/URL: (\S+)/)?.[1] ?? ""), title: b.match(/^# (.*)/m)?.[1] ?? "", text: b.replace(/^[\s\S]*?URL: .*\n/, "") })).filter((p) => p.url);
  }

  /** Fixed questions in, one of the fixed answers out, for all of them in one call. A question the evidence can't answer comes back empty. */
  async ask(state: Record<string, unknown>, asks: Record<string, Ask>): Promise<{ replies: Record<string, Reply | null>; pages: Page[] }> {
    const questions = Object.fromEntries(Object.entries(asks).map(([k, a]) => [k, a.options ? { type: "choice", instructions: a.ask, criteria: a.options } : { type: "noul", instructions: a.ask }]));
    const r = await this.use("parallel", "web_decisions", { state, questions, advanced_settings: { after_date: "2025-01-01", include_excerpts: true } });
    const replies = Object.fromEntries(Object.keys(asks).map((k): [string, Reply | null] => {
      const a = r.answers?.[k];
      if (!a || a.type === "refusal") return [k, null];
      if (a.type === "choice") return [k, { pick: a.choice, sure: a.confidence ?? 0, yes: 0 }];
      return [k, { pick: a.noul >= 0.75 ? "yes" : a.noul <= 0.25 ? "no" : "unsure", sure: Math.abs(a.noul - 0.5) * 2, yes: a.noul }];
    }));
    return { replies, pages: (r.citations ?? []).map((c: any) => ({ url: plain(c.url), title: c.title ?? "", text: (c.excerpts ?? []).join("\n") })) };
  }
}
