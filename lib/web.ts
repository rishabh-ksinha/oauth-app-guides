// Search, read and judge. Parallel's public MCP server does all three without a key. Exa's is the spare for searching.
import { Mcp } from "./mcp.ts";
import type { Question } from "./questions.ts";

export type Page = { url: string; title: string; text: string; date?: string };
export type Pick = { value: string; confidence: number };

const plain = (u: string) => u.replace(/^http:/, "https:").replace(/#.*$/, "").replace(/\?version=.*$/, "");

export class Web {
  parallel = new Mcp("https://mcp.parallel.ai/mcp");
  exa = new Mcp("https://mcp.exa.ai/mcp");
  session?: string;
  calls = 0;

  async tool(name: string, args: Record<string, unknown>) {
    this.calls++;
    const body = { ...args, ...(this.session && name !== "web_decisions" ? { session_id: this.session } : {}) };
    try {
      const r = await this.parallel.call(name, body);
      this.session ??= r.session_id;
      return r;
    } catch (e) {
      if (/\b4(00|22)\b/.test(String(e))) throw e;
      await new Promise((r) => setTimeout(r, 1200));
      return this.parallel.call(name, body);
    }
  }

  async search(objective: string, queries: string[]): Promise<Page[]> {
    try {
      const r = await this.tool("web_search", { objective, search_queries: queries });
      return (r.results ?? []).map((p: any) => ({ url: plain(p.url), title: p.title ?? "", text: (p.excerpts ?? []).join("\n"), date: p.publish_date ?? undefined }));
    } catch {
      const text = String(await this.exa.call("web_search_exa", { query: queries[0], objective, numResults: 8 }));
      return text.split(/\n(?=Title: )/).map((b) => ({ url: plain(b.match(/URL: (\S+)/)?.[1] ?? ""), title: b.match(/Title: (.*)/)?.[1] ?? "", text: b })).filter((p) => p.url);
    }
  }

  async read(urls: string[], objective: string): Promise<Page[]> {
    if (!urls.length) return [];
    const r = await this.tool("web_fetch", { urls, objective: objective.slice(0, 200) }).catch(() => ({ results: [] }));
    return (r.results ?? []).map((p: any) => ({ url: plain(p.url), title: p.title ?? "", text: (p.excerpts ?? [p.full_content ?? ""]).join("\n") }));
  }

  /** Fixed questions in, one of the fixed answers out. A question the evidence can't answer comes back empty. */
  async decide(state: Record<string, unknown>, questions: Question[], after = "2025-01-01") {
    const ask = Object.fromEntries(questions.map((q) => [q.key, q.options ? { type: "choice", instructions: q.ask, criteria: q.options } : { type: "noul", instructions: q.ask }]));
    const r = await this.tool("web_decisions", { state, questions: ask, advanced_settings: { after_date: after, include_excerpts: true } });
    const picks: Record<string, Pick | null> = {};
    for (const q of questions) {
      const a = r.answers?.[q.key];
      if (!a || a.type === "refusal") picks[q.key] = null;
      else if (a.type === "choice") picks[q.key] = { value: a.choice, confidence: a.confidence ?? 0 };
      else picks[q.key] = { value: a.noul >= 0.75 ? "yes" : a.noul <= 0.25 ? "no" : "unsure", confidence: Math.abs(a.noul - 0.5) * 2 };
    }
    const pages: Page[] = (r.citations ?? []).map((c: any) => ({ url: plain(c.url), title: c.title ?? "", text: (c.excerpts ?? []).join("\n") }));
    return { picks, pages };
  }

  /** Which of these lines proves it? Returns null when none does. */
  async choose(state: Record<string, unknown>, sets: Record<string, { ask: string; lines: string[] }>): Promise<Record<string, { line: string; confidence: number } | null>> {
    const keys = Object.keys(sets).filter((k) => sets[k].lines.length);
    if (!keys.length) return {};
    const questions = Object.fromEntries(keys.map((k) => [k, {
      type: "choice",
      instructions: sets[k].ask,
      criteria: { ...Object.fromEntries(sets[k].lines.map((l, i) => [`line${i + 1}`, l])), none: "None of these lines answers the question" },
    }]));
    const r = await this.tool("web_decisions", { state, questions });
    return Object.fromEntries(keys.map((k) => {
      const a = r.answers?.[k];
      const i = Number(a?.choice?.replace("line", "")) - 1;
      return [k, a?.type === "choice" && sets[k].lines[i] ? { line: sets[k].lines[i], confidence: a.confidence ?? 0 } : null];
    }));
  }
}
