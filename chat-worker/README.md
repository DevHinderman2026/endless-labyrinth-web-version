# The Endless Labyrinth chat (the part that runs on Cloudflare)

The website's Chat page (chat.html, js/chat-page.js) is the chat people see. This folder is the small
program behind it, which keeps the messages. It runs on Cloudflare's free plan as one Worker with one
Durable Object (the chat room and its own small database). There is no server to run.

- `src/index.js`: the Worker. Checks where a request comes from and hands it to the room.
- `src/room.js`: the room and all of its rules: names, pace, the developer's passphrase and tools,
  how long messages are kept.
- `src/filter.js`: what a guest's message may hold (no links, phone numbers, email addresses, swearing).
- `wrangler.jsonc`: Cloudflare's settings for it. The Worker's name is `endless-labyrinth-chat`.

Tests (no network, no Cloudflare account needed), from the repository's folder:

    node --no-warnings tests/chat-worker.mjs
    node --no-warnings --import ./tests/github-stub.mjs tests/chat.mjs http://localhost:8765

## Setting it up, once (Russell)

1. In the Cloudflare dashboard, open **Workers & Pages**, choose **Create application**, and choose
   to import a repository from **GitHub**. Allow Cloudflare to see the repository
   `endless-labyrinth-web-version`, and pick it.
2. Set the project's name to exactly `endless-labyrinth-chat`, and its **root directory** to
   `chat-worker`. Leave the build command empty and the deploy command as `npx wrangler deploy`.
   Choose **Save and Deploy**.
3. When it has deployed, Cloudflare shows the Worker's address, ending in `workers.dev`. That
   address goes into `js/chat-config.js` on the website (CHAT_API).
4. In the Worker's **Settings**, under **Variables and Secrets**, add a **Secret** named `DEV_KEY`.
   Its value is the developer passphrase: long, and known to nobody else. Until it is set, the chat
   stays closed. (A secret kept in the account's Secrets Store works too, if it is bound to the Worker
   under Settings, Bindings, with the variable name `DEV_KEY`.)

From then on, every change pushed to this folder is deployed by Cloudflare by itself.

## Changing the passphrase

Change the secret `DEV_KEY` in Cloudflare. Every device signed in with the old one is signed out
the next time it does anything.

## What it keeps

Messages (words, time, the name it gave), each with a one-way scramble of the sender's browser
identifier and of their IP address, for seven days at most and three hundred messages at most; the
announcements, until removed; mutes, for thirty days; the blocked words the developer adds. It never
stores an IP address and keeps no logs. The website's Privacy Policy, section 8, says the same.
