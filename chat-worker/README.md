# The Endless Labyrinth chat (the part that runs on Cloudflare)

The website's Chat page (chat.html, js/chat-page.js) is the chat people see. This folder is the small
program behind it, which keeps the messages, and (from web 8.9.0) the leaderboards: the weekly Chaos
board, the Daily Challenge board of each day and a board for each live event. It runs on Cloudflare's free plan as one Worker with one
Durable Object (the chat room and its own small database). There is no server to run.

- `src/index.js`: the Worker. Checks where a request comes from and hands it to the room.
- `src/room.js`: the room and all of its rules: names, pace, the developer's passphrase and tools,
  how long messages are kept.
- `src/filter.js`: what a guest's message may hold (no links, phone numbers, email addresses, swearing).
- `src/leaderboard.js` (8.9.0): the leaderboards and all of their rules, with every limit in one list
  (LIMITS) at the top. They live inside the chat room, so a player's leaderboard name is their chat name.
- `src/eastern.js`: days and weeks in Eastern time, daylight saving included.
- `src/pyjson.js`, `src/ed25519.js`: reading an event file exactly as Python does and checking its
  signature with the developer's public event key (copied from the website's js/modes/events/sign.js,
  because Cloudflare builds only this folder). The Worker holds no signing key and can sign nothing.
- `wrangler.jsonc`: Cloudflare's settings for it. The Worker's name is `endless-labyrinth-chat`.

Tests (no network, no Cloudflare account needed), from the repository's folder:

    node --no-warnings tests/chat-worker.mjs
    node --no-warnings tests/lb-worker.mjs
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

## The leaderboards (8.9.0)

Everything is sent as plain text holding JSON, as the chat's requests are. The game's requests (POST)
must come from the website, as the chat's must. A browser that scores is known only by its random
identifier (el-chat-id), from which the room works out the same name the chat gives it.

- `POST /lb/start {d, board, day?, event?}`: a run begins. board is `chaos`, `daily` (with `day`,
  today or yesterday in Eastern time) or `event` (with `event`, the id of a signed event that is on now).
  Answer: `{ok, ticket, issued}`.
- `POST /lb/score {d, ticket, board, result, seal, key?}`: the run's result. Chaos: `{points, seconds,
  levels}`. Daily: `{day, medal, seconds, lives_lost, finished}`. Event: `{event, points, medal, seconds}`.
  seal: SHA-256 of `{"board","d","result","ticket"}` written with keys sorted and no spaces, followed by
  `|endless-labyrinth-seal-1`. key: only from the developer's browser, his passphrase. Taken only with
  an unused ticket of the same browser and board, at most three hours old, after at least the run's
  length in real time (less five seconds), with the right seal, within the limits, within the pace
  limits; a daily result for today or yesterday matching its ticket; an event result for an event
  whose file on GitHub (events/<id>.json in DevHinderman2026/Endless-Labyrinth) is signed with the
  developer's key and is on, or ended at most ten minutes ago. A refused score is answered with a
  reason (`why`, `say`). Each browser's best is kept per board.
- `GET /lb/chaos?week=YYYY-MM-DD` (default this week), `GET /lb/daily?day=YYYY-MM-DD` (default today),
  `GET /lb/event?event=<id>`: the top ten, the number of players and entries, and with `&d=<id>` that
  browser's own entry and place (`me`). A Chaos week that has ended gives its top hundred, each with its
  tag (SHA-256 of `el-weekly|<week>|<browser id>`), seconds, and `candidate` (false for the developer),
  for the Windows Event Maker's Leaderboards section. The boards can be read from anywhere.
- Ranking: Chaos by points, then the shorter run, then the earlier. Daily by medal (gold, silver,
  bronze), then the faster finish, or on a day to last until the clock ends, fewer lives lost; then the
  earlier. Events by points, then the earlier.
- The developer's scores show as "Russell Hinderman, the developer", ranked with everyone's, one entry
  per board, never counted as a player and never a candidate to win.
- Kept four weeks after a Chaos week ends, thirty days after a daily board's day, thirty days after an
  event ends; then deleted on the next request (no timer needed). No IP address is kept: only the
  room's one-way scramble of it, for the pace limits.

### The developer's leaderboard tools (the Windows Event Maker)

No passphrase is used for these, and none is kept on Russell's computer for them.

- `GET /lb/list?board=chaos&week=YYYY-MM-DD`, `?board=daily&day=YYYY-MM-DD` or
  `?board=event&event=<id>`: the top hundred of a board, each entry with its entry `id`, `place`,
  `name`, points or medal, `seconds`, `lives_lost` (daily), `dev`, and for Chaos its `tag`; and the
  number of players. Public, like the other boards.
- `POST /lb/remove`: a removal signed on his computer with his event key, exactly as an event is
  signed: `{"format": 1, "kind": "leaderboard-remove", "board": ..., "week" | "day" | "event": ...,
  "id": <entry id>, "at": <seconds since 1970, when signed>, "nonce": <32 hexadecimal characters>,
  "signature": ...}`. The Worker checks the signature with the public key both games carry (it holds
  no secret for this), refuses a removal signed more than ten minutes from its own clock or one whose
  nonce was used before (nonces are kept a day), then takes the entry off and keeps that browser's
  later scores off the same board for that week, day or event. This one POST needs no Origin, because
  the Event Maker is a program, not a web page: the signature guards it.

## Changing the passphrase

Change the secret `DEV_KEY` in Cloudflare. Every device signed in with the old one is signed out
the next time it does anything.

## What it keeps

Leaderboard entries (8.9.0): the name, the score, the run's length, the per-week tag for Chaos, and
the room's scramble of the browser's identifier, until the board's time is up (four weeks after a
Chaos week, thirty days after a daily board's day or an event's end); run tickets for a few hours;
pace marks for an hour. Messages (words, time, the name it gave), each with a one-way scramble of the sender's browser
identifier and of their IP address, for seven days at most and three hundred messages at most; the
announcements, until removed; mutes, for thirty days; the blocked words the developer adds. It never
stores an IP address and keeps no logs. The website's Privacy Policy, section 8, says the same.
