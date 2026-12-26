# OAuth app guides

You're building an agent. A customer asks for Xero, or Gusto, or Docusign. How long until any customer can connect?

This site answers that. Look up an app and you get a guide: how long until it works for you, how long until it works for everyone, which steps need you, which your coding agent can do, and what to do when you're stuck. If the app isn't there, an agent reads its docs and writes the guide while you watch, in about ten seconds.

**Live:** https://oauth-app-guides-roan.vercel.app

Try [Docusign](https://oauth-app-guides-roan.vercel.app/g/docusign) for one that looks easy and isn't, then type any app you like.

## Run it

Node 22.18 or newer. No keys, no accounts, no database.

```sh
npm install
npm run dev                  # http://localhost:3000
npm test                     # needs no network
npm run guide -- Jobber      # the agent in your terminal
```

The agent searches with Exa and judges with Parallel, through their free public MCP servers. Parallel limits calls per hour, which is a handful of guides from one address. To lift that, put a key in `PARALLEL_API_KEY`.

## What I learned first

- **There are two waits.** Docs tell you how to get a client ID. They rarely tell you what happens before a stranger can use it. That second wait is where launches slip, so every guide leads with it.
- **Most apps on the "bring your own" list don't need one.** Composio lists 930. For 681 the client registers itself, so there's nothing to create. That leaves 247 providers. In 93 cases there's no Composio app to borrow and OAuth is the only way in. Those are the first 100, plus seven that teams outgrow.
- **The answer is usually one gate.** A limit, a review, a security check, a partner agreement, each customer's admin, or nothing. Name the gate and the plan follows.

## How the agent works

1. Finds the provider and its website.
2. Asks 24 fixed questions and collects pages at the same time.
3. Reads the provider's own pages. Forums, resellers and docs for old API versions don't count.
4. Asks again with only the provider's words in front of it, and picks the line that proves each answer.
5. Looks again where that left a hole.
6. A second judge reads every line before it's quoted.
7. Opens the pages to see if the lines are there, and tries the sign-in address and the published OAuth settings.

## Decisions

- **The model picks, it never writes.** It chooses from fixed answers. Every sentence in a guide is in `lib/compose.ts`. A hostile page can make it pick wrong, but it can't put words in the guide.
- **No time without a line.** If nobody wrote down how long a review takes, the guide says "They don't say" and gives you an email that asks.
- **Four levels of sure:** tried, their words, read, not sure. If two pages disagree, it says so.
- **It runs in the visitor's browser.** Everyone gets their own share of the free limits. If that fails, the same code runs on the server.
- **A shared link carries its guide.** No database, nothing expires. The link can only point at the provider's own site.
- **Saved guides keep the agent's raw findings next to my fixes,** in `data/guides`, so you can see what changed.

## What I checked

Eight guides against the providers' own pages, on 26 December 2026. Before any fixes the agent had 42 of 48 main answers right, 2 wrong and 4 left open. The misses, and what I changed because of them, are on [/checked](https://oauth-app-guides-roan.vercel.app/checked).

## Limits

- No OAuth app was registered and no review was sent. I opened the create-app forms on GitHub and LinkedIn to see what they ask for, and stopped there. Waiting times are what providers claim.
- Your own hours are my estimate. Nothing measures them yet.
- Some docs only load in a browser, so our server can't confirm those lines. The guide shows which ones it did confirm.
- When a provider's pages disagree, two runs can come out differently.
- Six guides in the library are the agent's own drafts, and say so.
- Shared links are long, around 1,500 characters. A small database would fix that.

## Next

Keep the date of every fact and check again when a page changes. Let people report how long their review really took. That number is worth more than anything in the docs, and nobody publishes it.

## Built with

Next.js. No code was copied from anywhere else.
