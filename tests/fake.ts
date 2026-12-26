// A provider that doesn't exist, and a web that only knows about it.
import { QUESTIONS } from "../lib/questions.ts";
import type { Look } from "../lib/types.ts";
import { Web, type Ask, type Page, type Reply } from "../lib/web.ts";

export const PAGES: Page[] = [
  { url: "https://docs.acmecrm.com/oauth/create-app", title: "Create an OAuth app", text: "Any developer can create an OAuth app in the developer portal.\nSee [the developer portal](https://build.acmecrm.com/apps) for your apps.\nConnect your users with the OAuth 2.0 authorization code flow." },
  { url: "https://docs.acmecrm.com/publish/review", title: "App review", text: "Before review your app is limited to 25 workspaces.\nPublishing requires a review from our team, which can take up to 2 weeks.\nA private app can be shared with any company through an install link, without a review." },
];
/** The same provider, with a second page that gives another waiting time. */
export const SLOWER: Page = { url: "https://docs.acmecrm.com/publish/faq", title: "Review questions", text: "Most apps get an answer from our review team within 6 weeks.\nReviews of payment apps take 9 weeks." };
/** Lines that touch a question without answering it. */
export const BESIDE: Page = { url: "https://docs.acmecrm.com/marketplace/selling", title: "Selling", text: "We charge a commission fee on marketplace sales.\nShare the direct link with any workspace.\nAn unlisted app can't be shared by link." };

/** Answers from a script. Lines are "chosen" when they contain the words given for that question. */
export class FakeWeb extends Web {
  answers: Record<string, string>;
  lines: Record<string, string>;
  distrust: string[];
  pages: Page[];
  constructor(answers: Record<string, string>, lines: Record<string, string> = {}, distrust: string[] = [], pages = PAGES) {
    super();
    this.answers = answers; this.lines = lines; this.distrust = distrust; this.pages = pages;
  }
  override async search() { return this.pages; }
  override async read() { return this.pages; }
  override async ask(_: Record<string, unknown>, asks: Record<string, Ask>) {
    const replies = Object.fromEntries(Object.entries(asks).map(([k, a]): [string, Reply | null] => {
      const [kind, key] = k.split(/_(.*)/s);
      if (kind === "line" && key) {
        const hit = Object.entries(a.options!).find(([o, l]) => o !== "none" && this.lines[key] && l.includes(this.lines[key]));
        return [k, { pick: hit?.[0] ?? "none", sure: hit ? 0.9 : 0, yes: 0 }];
      }
      if (kind === "true") return [k, { pick: "yes", sure: 1, yes: this.distrust.includes(key) ? 0.1 : this.distrust.includes(`${key}?`) ? 0.65 : 0.95 }];
      if (kind === "page") return [k, { pick: "yes", sure: 1, yes: this.distrust.includes("pages") ? 0.1 : 0.95 }];
      if (kind === "also") return [k, { pick: "no", sure: 1, yes: (/up to 2 weeks/.test(a.ask) && this.lines.spare) || /within 6 weeks/.test(a.ask) ? 0.9 : 0.05 }];
      if (kind === "limit") return [k, { pick: "yes", sure: 1, yes: /limited to/.test(a.ask) && !this.distrust.includes("limit") ? 0.95 : 0.1 }];
      if (k === "door") return [k, { pick: "line1", sure: 0.9, yes: 0 }];
      const v = this.answers[k] ?? (QUESTIONS.find((q) => q.key === k)?.options ? undefined : "no");
      return [k, v ? { pick: v, sure: 0.95, yes: v === "yes" ? 0.97 : 0.03 } : null];
    }));
    return { replies, pages: [] };
  }
}

export const look = (seen: boolean | null): Look => async ({ lines }) => ({ seen: lines.map(() => seen), checks: [], settings: [] });
