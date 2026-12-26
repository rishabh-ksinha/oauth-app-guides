// Search, read and judge. Parallel's public MCP server does all three without a key. Exa's is the spare for searching.
import { Mcp } from "./mcp.ts";
import type { Question } from "./questions.ts";

export type Page = { url: string; title: string; text: string; date?: string };
export type Pick = { value: string; confidence: number };
export type Line = { line: string; confidence: number; also: string[] };

const plain = (u: string) => u.replace(/^http:/, "https:").replace(/#.*$/, "").replace(/\?version=.*$/, "");

export class Web {
  parallel = new Mcp("https://mcp.parallel.ai/mcp");
  exa = new Mcp("https://mcp.exa.ai/mcp");
  session?: string;
  busy = 0;
  queue: (() => void)[] = [];
  errors: string[] = [];

  /** Four calls at a time, with a longer pause after each refusal. The service is free, so we're polite to it. */
  async tool(name: string, args: Record<string, unknown>) {
    if (this.busy >= 4) await new Promise<void>((go) => this.queue.push(go));
    this.busy++;
    try {
      for (let turn = 0; ; turn++) {
        try {
          const r = await this.parallel.call(name, { ...args, ...(this.session && name !== "web_decisions" ? { session_id: this.session } : {}) });
          this.session ??= r.session_id;
          return r;
        } catch (e) {
          this.errors.push(`${name}: ${String(e).slice(0, 160)}`);
          if (turn === 3 || /answered 4(00|22)|validation/i.test(String(e))) throw e;
          await new Promise((r) => setTimeout(r, [800, 2500, 6000][turn] * (0.8 + Math.random() * 0.4)));
        }
      }
    } finally {
      this.busy--;
      this.queue.shift()?.();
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

  /** Which of these lines proves it? Null when none does. "also" holds the other lines it took seriously. */
  async choose(state: Record<string, unknown>, sets: Record<string, { ask: string; lines: string[] }>): Promise<Record<string, Line | null>> {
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
      const also = sets[k].lines.filter((_, j) => j !== i && (a?.probabilities?.[`line${j + 1}`] ?? 0) >= 0.1);
      return [k, a?.type === "choice" && sets[k].lines[i] ? { line: sets[k].lines[i], confidence: a.confidence ?? 0, also } : null];
    }));
  }

  /** A second judge: how likely is each statement, from 0 to 1? */
  async judge(state: Record<string, unknown>, statements: Record<string, string>): Promise<Record<string, number>> {
    if (!Object.keys(statements).length) return {};
    const r = await this.tool("web_decisions", { state, questions: Object.fromEntries(Object.entries(statements).map(([k, s]) => [k, { type: "noul", instructions: s }])) });
    return Object.fromEntries(Object.keys(statements).map((k) => [k, r.answers?.[k]?.noul ?? 0]));
  }
}
