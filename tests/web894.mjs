// Web 8.9.4 (8 December 2026): the event leaderboards, end to end, with an event played to its end
// by the game itself. From 8.9.0 to 8.9.3 no event run reached an event's board: the game over's
// message let go of the event (this.ev) a moment before the score was to be sent, and the score's hook,
// finding no event, sent nothing. The test of 8.9.0 called the hook by hand with an event still set,
// so it never saw it. Here nothing is called by hand: an event is started as the Events menu starts
// it, its clock runs out, and the score must arrive at the Worker's own code (chat-worker/, run in
// node with tests/chat-harness.mjs) and show on its board, the Leaderboards page and the Events page.
//
// Run with the site served (python3 -m http.server 8794):
//   node tests/web894.mjs http://localhost:8794 [the events repository]
// With the events repository (a copy of DevHinderman2026/Endless-Labyrinth, public), the published
// events are also checked by the Worker's code with the real public key, and one that is on is played.

import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { webcrypto as wc } from 'node:crypto';
import { makeChat } from './chat-harness.mjs';
import { EVENTS_RAW } from '../chat-worker/src/leaderboard.js';
import { pyParse, pyPlain, eventMessage, parseUtc } from '../chat-worker/src/pyjson.js';

const base = process.argv[2] || 'http://localhost:8794';
const repo = process.argv[3] || '/home/claude/devhinderman2026/endless-labyrinth';
const API = 'https://lb.test';
const API_REAL = 'https://lb-real.test';
const GH_API = 'https://api.github.com/repos/DevHinderman2026/Endless-Labyrinth/contents/events?ref=main';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cors = { 'Access-Control-Allow-Origin': '*' };

// ------------------------------------------------------------------ an event of the test's own, signed with the test seed
const SEED = Buffer.from([...Array(32).keys()]);
const TEST_PUB = '03a107bff3ce10be1d70dd18e74bc09967e4d6309ba50d5f1ddc8664125531b8';
const b64u = (b) => Buffer.from(b).toString('base64url');
const testKey = await wc.subtle.importKey('jwk', { kty: 'OKP', crv: 'Ed25519', d: b64u(SEED), x: b64u(Buffer.from(TEST_PUB, 'hex')) }, { name: 'Ed25519' }, false, ['sign']);
async function signedEvent(fields) {
  const tree = pyParse(JSON.stringify({ format: 1, id: 'test-event-2026', enabled: true, protected: false, name: 'Test Event', description: 'A test.', start: '2026-12-01T00:00:00Z', end: '2026-12-31T00:00:00Z', medals: { bronze: 10, silver: 50, gold: 100 }, ...fields }));
  const obj = pyPlain(tree);
  obj.signature = Buffer.from(await wc.subtle.sign({ name: 'Ed25519' }, testKey, eventMessage(tree))).toString('hex');
  return JSON.stringify(obj, null, 2) + '\n';
}
const NOW = Date.parse('2026-12-08T17:00:00Z');
const files = {
  'test-event-2026.json': await signedEvent({}),
  'other-event-2026.json': await signedEvent({ id: 'other-event-2026', name: 'Other Event' }),
};
const serve = (table) => async (url) => {
  const name = String(url).slice(EVENTS_RAW.length);
  return name in table ? new Response(table[name], { status: 200 }) : new Response('404: Not Found', { status: 404 });
};
const c = makeChat({ fetch: serve(files), eventKeyHex: TEST_PUB, start: NOW });

// ------------------------------------------------------------------ the browser
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const asked = [];            // every request to a Worker: { api, method, path, body, answer }
async function open(url, { harness = c, api = API, listing = null, now = NOW } = {}) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(String(e)));
  await ctx.route(`${api}/**`, async (route) => {
    const req = route.request(); const u = new URL(req.url());
    const post = req.method() === 'POST';
    if (u.pathname === '/lb/score') harness.clock.t += 120 * 1000;       // the run took two minutes of real time
    const out = post ? await harness.post(u.pathname + u.search, null, { raw: req.postData() || '' }) : await harness.get(u.pathname + u.search);
    asked.push({ api, method: req.method(), path: u.pathname, query: u.search, body: post ? JSON.parse(req.postData() || '{}') : null, answer: out.body });
    await route.fulfill({ status: out.status, contentType: 'application/json', headers: cors, body: JSON.stringify(out.body) });
  });
  // GitHub is never reached: the events folder is what the test gives (nothing, unless listing is given).
  await ctx.route('https://api.github.com/**', (route) => route.fulfill({ status: 200, headers: cors, contentType: 'application/json',
    body: JSON.stringify(Object.keys(listing || {}).map((name) => ({ name, type: 'file', download_url: EVENTS_RAW + name }))) }));
  await ctx.route('https://raw.githubusercontent.com/**', (route) => {
    const name = decodeURIComponent(route.request().url().slice(EVENTS_RAW.length));
    return listing && name in listing ? route.fulfill({ status: 200, headers: cors, contentType: 'text/plain; charset=utf-8', body: listing[name] })
      : route.fulfill({ status: 404, headers: cors, body: '' });
  });
  // The site's own time (the Date header of packs/manifest.json), which says what is on.
  await ctx.route('**/packs/manifest.json', async (route) => {
    const res = await route.fetch();
    return route.fulfill({ response: res, headers: { ...res.headers(), date: new Date(now).toUTCString() } });
  });
  await page.goto(url);
  return page;
}
const posts = (path, api = API) => asked.filter((a) => a.api === api && a.method === 'POST' && a.path === path);
async function settle(count, api = API, ms = 4000) {
  for (let i = 0; i < ms / 50 && posts('/lb/score', api).length < count; i++) await sleep(50);
}

async function game(api, opts = {}) {
  const page = await open(`${base}/play.html?desktop=1&api=${api}`, { api, ...opts });
  await page.click('#start');
  await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 120000 });
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
  await sleep(300);
  await page.evaluate(() => {
    const g = window.__el.game;
    const t = window.__t = { said: [] };
    const speak = g.tts.speak.bind(g.tts);
    g.tts.speak = (text, o = {}) => { if (text) t.said.push(text); return speak(text, o); };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    t.frames = async (seconds, dt = 1 / 30) => { for (let i = 0; i < Math.round(seconds / dt) && (g.state === 'event' || i === 0); i++) { g.frame(dt); if (i % 15 === 0) await wait(1); } };
    t.stop = () => { if (g.playing || g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); } };
    // An event started as the Events menu starts one that is on (its recordings unpacked, its ticket
    // asked for, then the run), given `points`, and left until its clock runs out by itself; an event
    // with no clock is ended as its own rules end it (the reason 'time').
    t.playEvent = async (d, points, { ticket = true } = {}) => {
      const { checkEvent } = await import('./js/modes/events/schema.js');
      const [ev, errs] = checkEvent(d);
      if (!ev || errs.length) return { skipped: errs.join(' | ') || 'not read' };
      t.stop();
      if (ticket) {
        g._toMenu(''); g.state = 'events_menu';
        g._eventLoadThenStart(ev);
      } else g.startEvent(ev);                  // (started with no ticket of its own: see the check that uses it)
      for (let i = 0; i < 400 && g.state !== 'event'; i++) await wait(50);
      if (g.state !== 'event') return { state: g.state };
      await t.frames(1.0);
      const clock = !!g.evClock;
      g.evPoints = points;
      if (clock) { g.timeLeft = 0.2; await t.frames(3.0); }
      if (g.state === 'event') g._eventFinish('time');
      const rec = (g.eventScores.data.events || {})[ev.id] || {};
      return { state: g.state, clock, points: g.evPoints, best: rec.best, evGone: g.ev === null, last: t.said[t.said.length - 1] || '' };
    };
  });
  return page;
}

// ------------------------------------------------------------------ 1. an event played to its end reaches its board
const page = await game(API);
const event1 = JSON.parse(files['test-event-2026.json']);
const run1 = await page.evaluate((d) => window.__t.playEvent(d, 150), event1);
await settle(1);
const s1 = posts('/lb/start').pop(); const sc1 = posts('/lb/score').pop();
check(run1.state === 'game_over' && run1.clock && run1.evGone, `the event ran until its clock ended by itself: ${JSON.stringify(run1).slice(0, 200)}`);
check(s1 && s1.body.board === 'event' && s1.body.event === 'test-event-2026' && s1.answer.ok, 'the run asked for a ticket for its event as it began');
check(!!sc1 && sc1.answer.ok === true, `at its end the score is sent, and the Worker takes it (it was never sent, 8.9.0 to 8.9.3): ${JSON.stringify(sc1 && sc1.answer).slice(0, 160)}`);
check(!!sc1 && sc1.body.result.event === 'test-event-2026' && sc1.body.result.points === run1.points && run1.points >= 150 && sc1.body.result.points === run1.best,
  `with the points the game itself counted and saved in Event High Scores (${run1.points})`);
check(!!sc1 && sc1.body.result.medal === 'gold' && Number.isInteger(sc1.body.result.seconds), `and its medal and length: ${JSON.stringify(sc1 && sc1.body.result)}`);
const board1 = (await c.get('/lb/event?event=test-event-2026')).body;
check(board1.entries.length === 1 && board1.entries[0].points === run1.points && board1.entries[0].medal === 'gold' && /^[A-Z][a-z]+ [A-Z][a-z]+ \d+$/.test(board1.entries[0].name), `the event's board shows the player by their friendly name: ${JSON.stringify(board1.entries[0])}`);
check(/saved in Event High Scores/.test(run1.last) && !/leaderboard/i.test(run1.last), 'nothing is said of the leaderboard at the end of the run');

// A lower run does not replace it; a higher one does.
const run2 = await page.evaluate((d) => window.__t.playEvent(d, 40), event1);
await settle(2);
const sc2 = posts('/lb/score')[1];
check(run2.state === 'game_over' && !!sc2 && sc2.answer.ok && sc2.answer.improved === false && sc2.answer.best.points === run1.points, 'a lower run is sent too, and the board keeps the better one');
const run3 = await page.evaluate((d) => window.__t.playEvent(d, 300), event1);
await settle(3);
const sc3 = posts('/lb/score')[2];
check(!!sc3 && sc3.answer.ok && sc3.answer.improved === true && sc3.answer.best.points === run3.points && sc3.answer.place === 1, 'a higher run takes its place');

// ------------------------------------------------------------------ 2. a run that is left sends nothing, and its ticket scores no other event
{
  const before = { starts: posts('/lb/start').length, scores: posts('/lb/score').length };
  const out = await page.evaluate(async (d) => {
    const g = window.__el.game; const t = window.__t;
    const { checkEvent } = await import('./js/modes/events/schema.js');
    const [ev] = checkEvent(d);
    t.stop(); g._toMenu(''); g.state = 'events_menu';
    g._eventLoadThenStart(ev);
    for (let i = 0; i < 400 && g.state !== 'event'; i++) await new Promise((r) => setTimeout(r, 50));
    await t.frames(0.5);
    g.evPoints = 999;
    t.stop();                                   // the player leaves the run (its score is not saved)
    await new Promise((r) => setTimeout(r, 400));
    return { state: g.state, held: !!g.lbRun };
  }, event1);
  check(out.state === 'menu' && posts('/lb/start').length === before.starts + 1 && posts('/lb/score').length === before.scores, 'a run the player leaves sends no score');
  // Another event, ended with the left run's ticket still held (as no part of the game does today): never the first event's ticket.
  const other = await page.evaluate((d) => window.__t.playEvent(d, 80, { ticket: false }), JSON.parse(files['other-event-2026.json']));
  await sleep(600);
  check(other.state === 'game_over' && posts('/lb/score').length === before.scores, 'and its ticket never scores a run of another event');
}

// ------------------------------------------------------------------ 3. Leaderboards off: nothing at all
{
  const before = { starts: posts('/lb/start').length, scores: posts('/lb/score').length };
  await page.evaluate(() => { window.__el.game.scores.settings.leaderboards = false; });
  const off = await page.evaluate((d) => window.__t.playEvent(d, 500), event1);
  await sleep(600);
  check(off.state === 'game_over' && posts('/lb/start').length === before.starts && posts('/lb/score').length === before.scores, 'with Leaderboards off in Settings, an event run asks for no ticket and sends no score');
  await page.evaluate(() => { window.__el.game.scores.settings.leaderboards = true; });
}
check(page.errors.length === 0, `no error in the page: ${page.errors.slice(0, 2).join(' | ')}`);
await page.context().close();

// ------------------------------------------------------------------ 4. the published events, with the real key
if (!fs.existsSync(path.join(repo, 'events'))) {
  console.log(`SKIPPED: the published events (no events repository at ${repo})`);
} else {
  const real = {};
  for (const f of fs.readdirSync(path.join(repo, 'events')).filter((n) => n.endsWith('.json')).sort()) real[f] = fs.readFileSync(path.join(repo, 'events', f), 'utf8');
  // The moment the test plays at: the middle of the enabled event that ends last.
  const dated = Object.entries(real).map(([f, text]) => { const d = JSON.parse(text); return { f, id: d.id, name: d.name, enabled: d.enabled !== false, start: parseUtc(d.start), end: parseUtc(d.end) }; });
  const pick = dated.filter((e) => e.enabled && e.start !== null && e.end !== null).sort((a, b) => b.end - a.end)[0];
  const now = pick ? Math.round((pick.start + pick.end) / 2) * 1000 : NOW;
  const w = makeChat({ fetch: serve(real), start: now });          // (the room's own key: the developer's real public key)
  const verdicts = [];
  for (const e of dated) verdicts.push([e.f, await w.room.boards.event(e.f.slice(0, -5))]);
  const refused = verdicts.filter(([, v]) => !v.ok).map(([f, v]) => `${f}: ${v.why}`);
  check(verdicts.length > 0 && refused.length === 0, `the Worker's own check accepts every published event (${verdicts.length}), read as Python reads it and checked with the developer's public key${refused.length ? ': ' + refused.join('; ') : ''}`);
  const live = dated.filter((e) => e.enabled && e.start * 1000 <= now && now < e.end * 1000);
  check(live.length > 0, `at the test's moment ${live.length} published ${live.length === 1 ? 'event is' : 'events are'} on: ${live.map((e) => e.name).join(', ')}`);
  const g2 = await game(API_REAL, { harness: w, listing: real, now });
  let n = 0;
  for (const e of live) {
    const r = await g2.evaluate((d) => window.__t.playEvent(d, 25), JSON.parse(real[e.f]));
    n += 1;
    await settle(n, API_REAL);
    const sc = posts('/lb/score', API_REAL)[n - 1];
    const b = (await w.get(`/lb/event?event=${e.id}`)).body;
    check(r.state === 'game_over' && !!sc && sc.answer.ok === true && b.entries.length === 1 && b.entries[0].points === r.points,
      `${e.name}: played to its end${r.clock ? ' (its clock)' : ''}, its score (${r.points}) is on its board: ${JSON.stringify(sc ? sc.answer : r).slice(0, 140)}`);
  }
  check(g2.errors.length === 0, `no error in the page: ${g2.errors.slice(0, 2).join(' | ')}`);
  await g2.context().close();

  // The Leaderboards page and the Events page show each event's best player.
  asked.length = 0;
  const lp = await open(`${base}/leaderboard.html?api=${API_REAL}`, { harness: w, api: API_REAL, listing: real, now });
  await lp.waitForFunction(() => /loaded|could not/.test(document.getElementById('lb-status').textContent), null, { timeout: 30000 });
  const shown = await lp.evaluate(() => [...document.querySelectorAll('#lb-events > div')].map((d) => `${d.querySelector('h3').textContent}: ${[...d.querySelectorAll('li')].map((li) => li.textContent).join('; ')}`));
  check(shown.length === live.length && live.every((e) => shown.some((line) => line.startsWith(`${e.name}: `) && / points?\b/.test(line))), `the Leaderboards page, Event boards: ${shown.join(' / ').slice(0, 260)}`);
  await lp.context().close();
  const ep = await open(`${base}/events.html?api=${API_REAL}`, { harness: w, api: API_REAL, listing: real, now });
  await ep.waitForFunction((k) => document.querySelectorAll('.event-best').length >= k, live.length, { timeout: 30000 }).catch(() => {});
  const bests = await ep.evaluate(() => [...document.querySelectorAll('.event-best')].map((p) => p.closest('article').querySelector('h3').textContent + ' | ' + p.textContent));
  check(bests.length === live.length && bests.every((line) => /\| Best player: [A-Z][a-z]+ [A-Z][a-z]+ \d+, \d+ points?/.test(line)), `the Events page, under each event on now: ${bests.join(' / ').slice(0, 260)}`);
  const reads = asked.filter((a) => a.api === API_REAL && a.method === 'GET' && a.path === '/lb/event');
  check(reads.length >= 2 * live.length && asked.filter((a) => a.method === 'POST').length === 0, 'both pages only read the boards: they send no score and ask for no ticket');
  check(reads.every((a) => !/[?&]d=/.test(a.query)), 'and, in a browser that has played nothing, no identifier goes with the reads');
  await ep.context().close();
}

await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
