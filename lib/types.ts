// How sure we are about something, strongest first.
//   tested  we did it ourselves, or our server got an answer from the provider
//   quoted  the provider's own page says it, and we kept the line
//   read    pages agree, but we have no single line to show
//   unsure  pages disagree, or say nothing
export type Level = "tested" | "quoted" | "read" | "unsure";

export type Source = {
  url: string;
  title?: string;
  official: boolean;
  quote?: string;
  onPage?: boolean; // we opened the page ourselves and found the line
};

export type Answer = {
  key: string;
  value: string; // the option picked, or yes / no / unsure
  confidence: number; // 0 to 1
  level: Level;
  source?: Source;
  note?: string;
};

export type Step = { who: "you" | "agent"; title: string; body: string; link?: { label: string; url: string } };
export type Note = { text: string; fix?: string; source?: Source };
export type Check = { text: string; ok: boolean; url?: string };

export type Speed = "today" | "admin" | "capped" | "review" | "security" | "partner" | "talk" | "no-app" | "unclear";

export type Guide = {
  slug: string;
  name: string;
  website: string;
  made: string; // ISO date
  by: "agent" | "checked"; // checked = a person went through it against the sources
  speed: Speed;
  headline: string;
  why: string;
  first: { minutes: [number, number] | null; text: string }; // until it works for you
  limit?: { text: string; clash?: string }; // how many customers fit before approval
  everyone: { days: [number, number] | null; text: string; from: "provider" | "agent" | "none" }; // until any customer can connect
  effort: { minutes: [number, number]; parts: string[] }; // your own time. Always our estimate
  shortcuts: Note[];
  steps: Step[];
  needs: string[];
  blockers: Note[];
  answers: Answer[];
  checks: Check[];
  unknown: string[];
  email?: string;
  sources: Source[];
  corrections?: { was: string; now: string; why: string }[];
};

export type Settings = { host: string; pkce: boolean; refresh: boolean; register: boolean; authorize?: string };

/** Opening other people's pages needs a server. Everything else in the agent also runs in a browser, so this part is passed in. */
export type Look = (job: { site: string; signIn?: string; lines: { url: string; line: string; nearby: string[] }[] }) => Promise<{ seen: (boolean | null)[]; checks: Check[]; settings: Settings[] }>;

export type LogLine = { text: string; url?: string; kind?: "find" | "ask" | "read" | "check" | "doubt" | "done" };
