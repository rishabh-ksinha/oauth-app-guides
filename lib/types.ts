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
  text?: string; // the same answer with the provider's own numbers in it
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
  hard: string; // how hard it is, in a few words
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
  sign?: { to: string; far: string; wait?: boolean }[]; // for a checked guide whose answer needs its own wording
  extra?: Note; // a wait you only have if you want to be listed in their marketplace
  tried?: string[]; // what we did ourselves, beyond reading
  corrections?: { agent: string; now: string; url: string }[]; // what the agent got wrong or missed
  open?: string[]; // what we still couldn't confirm
};

export type Settings = { host: string; pkce: boolean; refresh: boolean; register: boolean; authorize?: string; at?: string }; // at = where the file is

/** Opening other people's pages needs a server. Everything else in the agent also runs in a browser, so this part is passed in. */
export type Look = (job: { site: string; signIn?: string; lines: { url: string; line: string; nearby: string[] }[]; pages?: string[] }) => Promise<{ seen: (boolean | null)[]; checks: Check[]; settings: Settings[]; gone?: string[] }>; // pages = what we want to link to, gone = the ones that aren't there any more

export type LogLine = { text: string; url?: string; kind?: "find" | "ask" | "read" | "check" | "doubt" | "done" };
