// The agent can run in a browser or in Node. Opening other people's pages needs a server, so that part is passed in.
import type { Check } from "./types.ts";

export type Settings = { host: string; pkce: boolean; refresh: boolean; register: boolean; authorize?: string };

export type Hands = {
  /** Is this line really on that page? Null when the page can't be read without a browser. */
  onPage(url: string, line: string, others?: string[]): Promise<boolean | null>;
  /** Does the provider answer where its docs say it does? */
  tryProvider(root: string, authorize?: string): Promise<{ checks: Check[]; settings: Settings[] }>;
};

const post = async (body: unknown) => {
  const r = await fetch("/api/look", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`look ${r.status}`);
  return r.json();
};

export const browser: Hands = {
  onPage: (url, line, others = []) => post({ url, line, others: others.slice(0, 12) }).then((r) => r.seen).catch(() => null),
  tryProvider: (root, authorize) => post({ root, authorize }).catch(() => ({ checks: [], settings: [] })),
};

/** The sign-in address the provider's pages mention most. */
export function signInAddress(pages: string, brand: string): string | undefined {
  const urls = (pages.match(/https:\/\/[^\s"'<>()\]|`\\]+/g) ?? []).map((u) => u.replace(/[.,;:*]+$/, "")).filter((u) => !/[{}$[]|your|example|%7B/i.test(u));
  const doors = urls.filter((u) => /\/(authorize|oauth2?\/(v\d\/)?auth|connect\/auth|oauth\/request)\b\/?(\?|$)/i.test(u) && u.includes(brand)).map((u) => u.split("?")[0]);
  const count = (u: string) => doors.filter((x) => x === u).length - (/sandbox|demo|test|staging/i.test(u) ? 100 : 0);
  return doors.sort((a, b) => count(b) - count(a))[0];
}
