# OAuth app guides

Look up an app and see how long until it works for you, how long until any customer can connect, which steps need you, and which ones your coding agent can do. If the app isn't there, an agent reads its docs and writes the guide while you watch.

**Site:** https://oauth-app-guides-roan.vercel.app

Start with [Docusign](https://oauth-app-guides-roan.vercel.app/g/docusign). It looks like a two-day review and it isn't. Then type any app you like.

## Run it

Node 22.18 or newer. No keys, no accounts, no database.

```sh
npm install
npm run dev                  # http://localhost:3000
npm test                     # needs no network
npm run guide -- Jobber      # the agent in your terminal
npm run score                # the agent again, on the eight apps I checked
```

The agent searches with Exa and judges with Parallel, through their free public MCP servers. Parallel limits calls per hour, which comes to a handful of guides from one address. A key in `PARALLEL_API_KEY` lifts that, and the live site has one.

## What I learned first

- **There are two waits.** Docs tell you how to get a client ID. They rarely tell you what has to happen before a stranger can use it. Launches slip on the second one, so every guide leads with it.
- **Usually one thing is in the way.** A limit, a review, a security check, a partner agreement, or each customer's admin. Name it and the plan follows.
- **Most "bring your own" apps don't need one.** Composio lists 930. For 681 the client registers itself. The rest come from 247 providers, and for 93 there's no Composio app to borrow and OAuth is the only way in. Those are the first 100, plus seven that teams outgrow.

## How the agent works

It asks the same 24 questions about every provider, first of the open web and then again with only the provider's own pages in front of it. It picks the line that proves each answer. A second judge reads that line, or the page if there's no line to quote. If a review seems to be in the way, it looks for a way round it first, like a private app. Then the server opens the page to see if the line is really there, and tries the provider's sign-in address.

Forums, resellers, old posts and docs for old API versions don't count as proof. Start reading at `lib/agent.ts`.

## Decisions

- **The model picks, it never writes.** It chooses from fixed answers, and every sentence in a guide lives in `lib/compose.ts`. A bad page can make it pick wrong. It can't put words in the guide.
- **No time without a line.** If the agent can't find a waiting time in the provider's own words, the guide says so and gives you an email that asks.
- **Four levels of sure:** tried, their words, read, not sure.
- **Two places to run.** With a key, like the live site, the agent runs on the server. Without one it runs in the visitor's browser, on their own share of the free limits. Each is the other's spare.
- **A shared link carries its own guide.** Nothing to store and nothing to expire. It can only point at the provider's own site.
- **Raw findings stay next to the fixes** in `data/guides`, so you can see what checking changed.

## What I checked

Eight guides, against the providers' own pages, on 26 December 2026. On its own the agent got 42 of 48 main answers right, 2 wrong and left 4 open. The misses are on [the site](https://oauth-app-guides-roan.vercel.app/checked), with what changed in the agent because of them.

## Limits

- No OAuth app was registered and no review was sent. The create-app forms on GitHub and LinkedIn were opened to see what they ask for, and that's where it stopped. Waiting times are what providers claim.
- Your own time is my estimate.
- Some docs only load in a browser, so the server can't confirm those lines. The guide says which ones it did.
- When a provider's pages disagree, two runs can come out differently. Three more runs of the eight checked apps gave 41 or 42 right and 1 to 4 wrong.
- Six guides in the library are the agent's own drafts, and say so.
- Shared links are long, over a thousand characters. A small database would fix that.

## Next

Let people report how long their review really took. Nobody publishes that number, and it's worth more than anything in the docs.

Built with Next.js. The look follows [Composio's public brand book](https://brand.composio.dev/guidelines), but this isn't an official Composio page.
