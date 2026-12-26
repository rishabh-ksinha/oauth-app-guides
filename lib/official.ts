// Is a page written by the provider itself?
import { squash } from "./text.ts";

const TWO = /\.(co|com|net|org|gov|ac|edu|ne|or)\.[a-z]{2}$/;
export const rootOf = (host: string) => host.toLowerCase().split(".").slice(TWO.test(host) ? -3 : -2).join(".");
export const brandOf = (host: string) => rootOf(host).split(".")[0];

// Providers whose developer pages live on a sister site.
const SISTERS: Record<string, string[]> = {
  linkedin: ["microsoft"], outlook: ["microsoft"], gmail: ["google"], youtube: ["google"], fitbit: ["google"], twitter: ["x"], x: ["twitter"],
  instagram: ["facebook", "meta"], whatsapp: ["facebook", "meta"], threads: ["facebook", "meta"], facebook: ["meta"], meta: ["facebook"],
  jira: ["atlassian"], trello: ["atlassian"], confluence: ["atlassian"], bitbucket: ["atlassian"], intuit: ["quickbooks"], quickbooks: ["intuit"],
  livechat: ["text"], snap: ["snapchat"], snapchat: ["snap"], frame: ["adobe"], nicecxone: ["niceincontact"], manageengine: ["servicedeskplus", "zoho"],
  adroll: ["nextroll"], zettle: ["izettle", "paypal"], d2l: ["brightspace", "desire2learn"], brightspace: ["d2l", "desire2learn"], sage: ["intacct"], intacct: ["sage"],
  lightspeedhq: ["vendhq"], halopsa: ["usehalo"], front: ["frontapp"], keap: ["infusionsoft"], netsuite: ["oracle"], basecamp: ["37signals"], reddit: ["reddithelp"],
};
const HOSTS = /\.(github\.io|readme\.io|readme\.com|stoplight\.io|apiary\.io|zendesk\.com|freshdesk\.com|gitbook\.io|atlassian\.net|notion\.site|document360\.io|helpscoutdocs\.com|intercom\.help|redoc\.ly|mintlify\.app)$/;

/** Docs for an API version, or a post, more than a year old, like /v2024-04-01/ or /blog/2021-05-27-new-limits. The rules in them may be gone. */
export function isOld(url: string, today = new Date()): boolean {
  const m = url.match(/(?<![\d])v?(20\d\d)[-/](0\d|1[0-2])(?:[-/]\d\d)?(?=[-/&#]|$)/);
  return Boolean(m && today.getTime() - Date.UTC(+m[1], +m[2] - 1) > 366 * 864e5);
}

/** Is this page written by the provider itself? Forums on their site don't count, because anyone can post there. */
export function isOfficial(url: string, brand: string): boolean {
  const u = new URL(url);
  const host = u.hostname.toLowerCase();
  const names = [brand, ...(SISTERS[brand] ?? [])];
  if (/(community|communities|forums?|discuss|ideas|answers|groups)\./.test(host.slice(0, -rootOf(host).length)) || /\/(community|forums?|discussions?|questions|ideas)\//i.test(u.pathname)) return false;
  if (host === "github.com" || host === "gist.github.com") return names.some((n) => n !== "github" && squash(u.pathname.split("/")[1] ?? "") === squash(n));
  if (HOSTS.test(host)) {
    const sub = host.split(".")[0];
    return names.some((n) => (n.length > 4 ? squash(sub).includes(squash(n)) : sub.split("-").includes(n))); // metabase.github.io isn't Meta
  }
  return names.includes(brandOf(host));
}
