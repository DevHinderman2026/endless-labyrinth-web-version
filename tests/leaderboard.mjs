// The leaderboards (web 8.9.0), in a real browser engine: no identifier made by visiting; a run's
// ticket, then its score with the right seal (Format 3); nothing sent with the setting off; the
// developer's key sent from his browser; the Daily Challenge's and an event's results; the signed
// weekly result (Format 1) believed only with a valid signature, the winner known by its tag, the
// reward only for the winner and only in the week after, and never in a Daily Challenge; the pending
// note before the developer signs; the ceremony once a week for everyone; the Weekly Leaderboard menu;
// the Leaderboards page. Run with the site served (python3 -m http.server 8791):
//   node --import ./tests/github-stub.mjs tests/leaderboard.mjs http://localhost:8791
// The chat's Worker and raw.githubusercontent.com are played by stand-ins here (page.route), and
// results are signed with the specification's test seed 000102...1f, whose public key the game is
// told to trust for the test (js/leaderboard.js _setPubKey), as 7.2.0's test did.

import { chromium } from 'playwright';
import { webcrypto as wc, createHash } from 'node:crypto';

const base = process.argv[2] || 'http://localhost:8791';
const API = 'https://lb.test';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------ signing, as the Event Maker does
const SEED = Buffer.from([...Array(32).keys()]);
const TEST_PUB = '03a107bff3ce10be1d70dd18e74bc09967e4d6309ba50d5f1ddc8664125531b8';
const b64u = (b) => Buffer.from(b).toString('base64url');
const testKey = await wc.subtle.importKey('jwk', { kty: 'OKP', crv: 'Ed25519', d: b64u(SEED), x: b64u(Buffer.from(TEST_PUB, 'hex')) }, { name: 'Ed25519' }, false, ['sign']);
const otherKey = (await wc.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])).privateKey;
const canon = (v) => (v === null || typeof v !== 'object' ? JSON.stringify(v)
  : '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}');
async function signed(body, key = testKey) {
  const sig = Buffer.from(await wc.subtle.sign({ name: 'Ed25519' }, key, Buffer.from(canon(body)))).toString('hex');
  return JSON.stringify({ ...body, signature: sig }, null, 2) + '\n';
}
const sha = (t) => createHash('sha256').update(t, 'utf8').digest('hex');
// The specification's test vector, first (the same code the stand-in uses below).
{
  const body = { format: 1, kind: 'weekly-chaos-result', week: '2026-12-06', week_end: '2026-12-12', winner: { name: 'Brave Otter 27', tag: sha('el-weekly|2026-12-06|3f2a9c1e-7b4d-4e8a-9f60-1c2d3e4f5a6b'), points: 240, seconds: 612 }, reward: 'health', players: 17, signed: '2026-12-13' };
  check(body.winner.tag === '137b74c297e93e58e84cb8edc182a75d4f5aabe4ccdd4144056a8c7c1ceb10c7', 'the test vector\'s tag');
  check(JSON.parse(await signed(body)).signature === '49e9a0994bb1cf7c3c8d33bb5f5f31db2907ccbeb0f67c6d50c3ea97f03718fb17cfbaa2614a59b396d3c3e8359403244d98bbc13af7f5bd484cc96ff8666f0e', 'the test vector\'s signature, from the test seed');
}

// ------------------------------------------------------------------ the stand-ins
const asked = [];            // every request to the Worker: { method, path, body }
const tickets = new Map();
let boards = {};             // 'chaos:2026-12-06' -> answer body
let resultText = null;       // the weekly result served from raw.githubusercontent.com (null: 404)
let rawAsked = 0;
async function worker(route) {
  const rq = route.request();
  const url = new URL(rq.url());
  const body = rq.method() === 'POST' ? JSON.parse(rq.postData() || '{}') : null;
  asked.push({ method: rq.method(), path: url.pathname, query: url.search, body, type: rq.headers()['content-type'] });
  let out = { ok: false, why: 'unknown' };
  if (url.pathname === '/lb/start') {
    const ticket = sha(String(Math.random())).slice(0, 32);
    tickets.set(ticket, body);
    out = { ok: true, ticket, issued: Date.now() };
  } else if (url.pathname === '/lb/score') {
    const t = tickets.get(body.ticket);
    const want = sha(canon({ board: body.board, d: body.d, result: body.result, ticket: body.ticket }) + '|endless-labyrinth-seal-1');
    out = t && t.d === body.d && t.board === body.board && want === body.seal ? { ok: true } : { ok: false, why: 'seal' };
    asked[asked.length - 1].sealOk = want === body.seal && !!t;
  } else if (url.pathname.startsWith('/lb/')) {
    const kind = url.pathname.slice(4);
    const value = url.searchParams.get('week') || url.searchParams.get('day') || url.searchParams.get('event') || '';
    out = boards[`${kind}:${value}`] || { ok: true, entries: [], players: 0 };
  }
  await route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: JSON.stringify(out) });
}
const posts = (path) => asked.filter((a) => a.method === 'POST' && a.path === path);

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.route(API + '/**', worker);
await page.route('https://raw.githubusercontent.com/**/events/weekly/**', (route) => {
  rawAsked += 1;
  if (resultText === null) return route.fulfill({ status: 404, headers: { 'Access-Control-Allow-Origin': '*' }, body: '404: Not Found' });
  return route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'text/plain', body: resultText });
});

// ------------------------------------------------------------------ visiting makes nothing
await page.goto(`${base}/leaderboard.html?api=${API}`);
await page.waitForFunction(() => /loaded|could not/.test(document.getElementById('lb-status').textContent), null, { timeout: 30000 });
const visit = await page.evaluate(() => ({
  id: localStorage.getItem('el-chat-id'), status: document.getElementById('lb-status').textContent,
  h2: [...document.querySelectorAll('main h2')].map((h) => h.textContent), tables: document.querySelectorAll('table').length,
  winner: document.getElementById('lb-winner').textContent, nav: !!document.querySelector('nav.site a[href="leaderboard.html"][aria-current="page"]'),
  navOrder: [...document.querySelectorAll('nav.site a')].map((a) => a.getAttribute('href')),
}));
check(visit.id === null && asked.every((a) => a.method === 'GET'), 'visiting the Leaderboards page makes no identifier and sends nothing');
check(visit.status === 'The boards are loaded.' && visit.tables === 0, `the page renders, with no tables: ${visit.status}`);
check(['This week\'s Chaos Mode board', 'Last week', 'Today\'s Daily Challenge board', 'Events on now', 'How it works'].every((h) => visit.h2.includes(h)), 'the page\'s headings: ' + visit.h2.join(', '));
check(visit.winner === 'The winner will be announced when the developer signs the result.', 'before the result is signed, the page says the winner is to be announced');
check(visit.nav && visit.navOrder.indexOf('leaderboard.html') === visit.navOrder.indexOf('chat.html') + 1, 'Leaderboards is in the site links, after Chat, marked current');

// ------------------------------------------------------------------ the game
asked.length = 0;
await page.goto(`${base}/play.html?desktop=1&api=${API}`);
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 120000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
await sleep(500);
await page.evaluate(async () => {
  const g = window.__el.game; const a = window.__el.audio;
  const t = window.__t = { said: [], played: [] };
  const play = a.play.bind(a);
  a.play = (name, opts) => { t.played.push(name); return play(name, opts); };
  const speak = g.tts.speak.bind(g.tts);
  g.tts.speak = (text, o = {}) => { if (text) t.said.push(text); return speak(text, o); };
  t.lb = await import('./js/leaderboard.js');
  t.daily = await import('./js/daily.js');
  t.frames = async (seconds, dt = 1 / 30) => { for (let i = 0; i < Math.round(seconds / dt); i++) { g.frame(dt); if (i % 15 === 0) await new Promise((r) => setTimeout(r, 1)); } };
  t.stop = () => { if (g.playing || g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); } };
  t.chaosRun = async (points) => {
    t.stop(); g.startChaos(); await t.frames(2.0);
    const during = localStorage.getItem('el-chat-id');
    g.chaosPoints = points; g.islandPoints = 0;
    g.triggerGameOver();
    for (let i = 0; i < 40; i++) await new Promise((r) => setTimeout(r, 25));
    return during;
  };
});
const startup = await page.evaluate(() => ({ id: localStorage.getItem('el-chat-id'), top: window.__el.game._menuTop(), all: window.__el.game._menuAllKeys(), label: window.__el.game._menuLabel('leaderboards') }));
check(startup.id === null && posts('/lb/start').length === 0 && posts('/lb/score').length === 0, 'opening the game makes no identifier and sends nothing');
check(startup.top.indexOf('weekly') === startup.top.indexOf('scores') + 1, `Weekly Leaderboard is on the main menu after High Scores: ${startup.top.join(', ')}`);
check(startup.all.indexOf('leaderboards') === startup.all.indexOf('rate') + 1 && startup.label === 'Leaderboards: On', `Settings has Leaderboards, on by default: ${startup.label}`);

// ------------------------------------------------------------------ a Chaos run: ticket, then score
const during = await page.evaluate(() => window.__t.chaosRun(240));
const s1 = posts('/lb/start'); const c1 = posts('/lb/score');
const id = await page.evaluate(() => localStorage.getItem('el-chat-id'));
check(during === null, 'no identifier is stored while the first run is still going');
check(/^[A-Za-z0-9-]{16,64}$/.test(id || ''), `the identifier is made when the first run is finished: ${id}`);
check(s1.length === 1 && s1[0].body.board === 'chaos' && s1[0].body.d === id && Object.keys(s1[0].body).sort().join() === 'board,d' && s1[0].type.startsWith('text/plain'), `the run asked for a ticket as it began, as plain text: ${JSON.stringify(s1[0] && s1[0].body)}`);
check(c1.length === 1 && c1[0].sealOk && c1[0].body.d === id && c1[0].body.board === 'chaos', 'its score came with the right seal for its ticket');
check(c1.length === 1 && Object.keys(c1[0].body).sort().join() === 'board,d,result,seal,ticket', `nothing else is sent, and no key from a player's browser: ${Object.keys((c1[0] || {}).body || {}).join(',')}`);
check(c1.length === 1 && c1[0].body.result.points === 240 && c1[0].body.result.levels === 0 && c1[0].body.result.seconds >= 0 && c1[0].body.result.seconds <= 4 && Object.keys(c1[0].body.result).sort().join() === 'levels,points,seconds',
  `the result: points, seconds and levels: ${JSON.stringify(c1[0] && c1[0].body.result)}`);
const spoke = await page.evaluate(() => window.__t.said.filter((s) => /leaderboard|sent/i.test(s)));
check(spoke.length === 0, 'nothing about sending is said to the player');

// A run quit is not sent, nor a run of another mode, nor a Chaos run with no points.
await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t;
  t.stop(); g.startChaos(); await t.frames(1.0); t.stop();
  g.startGame('standard'); await t.frames(0.5); g.triggerGameOver();
  await t.chaosRun(0);
});
check(posts('/lb/score').length === 1, 'a quit run, a Standard run and a Chaos run with no points send no score');

// ------------------------------------------------------------------ the setting off: nothing at all
let before = asked.filter((a) => a.method === 'POST').length;
const off = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t;
  t.stop(); g.menuIndex = g._menuGoto('leaderboards'); g.input('enter');
  const label = g._menuLabel('leaderboards'); const said = t.said[t.said.length - 1];
  await t.chaosRun(300);
  t.stop(); g.menuIndex = g._menuGoto('leaderboards'); g.input('enter');
  return { label, said, back: g._menuLabel('leaderboards'), saved: g.scores.settings.leaderboards };
});
check(off.label === 'Leaderboards: Off' && /^Leaderboards off\. Nothing is sent/.test(off.said), `turned off from Settings: ${off.said}`);
check(asked.filter((a) => a.method === 'POST').length === before, 'with Leaderboards off, nothing is sent: no ticket, no score');
check(off.back === 'Leaderboards: On' && off.saved === true, 'and on again');

// ------------------------------------------------------------------ the developer's browser
await page.evaluate(async () => { localStorage.setItem('el-chat-dev', 'correct horse'); await window.__t.chaosRun(120); localStorage.removeItem('el-chat-dev'); });
const dev = posts('/lb/score').pop();
check(dev && dev.body.key === 'correct horse' && dev.sealOk && dev.body.result.points === 120, 'on the developer\'s browser the passphrase goes with the score');

// ------------------------------------------------------------------ a Daily Challenge try, and an event run
const dailyOut = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const D = t.daily;
  t.stop();
  let day = D.easternDay(); let ch = null;
  for (let i = 0; i < 60; i++) { const c = D.challengeFor(day); if (c.kind === 'mode' && !c.survive && c.key === 'standard') { ch = c; break; } day = D.shiftDay(day, 1); }
  if (!ch) return null;
  const done = g.onDailyDone; g.onDailyDone = null;
  g.startDaily(ch);
  const startedInChaos = g.lbRun && g.lbRun.board;
  await t.frames(1.0);
  g._dailyEnd(true);
  for (let i = 0; i < 40; i++) await new Promise((r) => setTimeout(r, 25));
  g._dailyLeave(); g.onDailyDone = done;
  return { day: ch.day, startedInChaos };
});
const dStart = posts('/lb/start').pop(); const dScore = posts('/lb/score').pop();
check(dailyOut && dStart.body.board === 'daily' && dStart.body.day === dailyOut.day, `a Daily Challenge try asks for a daily ticket for its day: ${JSON.stringify(dStart.body)}`);
check(dailyOut && dScore.body.board === 'daily' && dScore.sealOk && dScore.body.result.day === dailyOut.day && ['gold', 'silver', 'bronze'].includes(dScore.body.result.medal)
  && dScore.body.result.finished === true && Number.isInteger(dScore.body.result.seconds) && Number.isInteger(dScore.body.result.lives_lost), `and sends its medal, time, lives lost and finished: ${JSON.stringify(dScore.body.result)}`);
before = posts('/lb/start').length;
await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const D = t.daily;
  // A Daily Challenge's Chaos task asks for no weekly ticket.
  let day = D.easternDay(); let ch = null;
  for (let i = 0; i < 400; i++) { const c = D.challengeFor(day); if (c.kind === 'mode' && c.key === 'chaos') { ch = c; break; } day = D.shiftDay(day, 1); }
  if (ch) { const done = g.onDailyDone; g.onDailyDone = null; g.startDaily(ch); await t.frames(0.3); g._dailyRestore(); t.stop(); g.daily = null; g.onDailyDone = done; }
  // An event run (its hooks, with a stand-in event).
  t.stop(); g._lbRunStart('event', { event: 'test-event-2026' });
  g.ev = { id: 'test-event-2026', medals: { bronze: 10, silver: 50, gold: 100 } }; g.evPoints = 150;
  await new Promise((r) => setTimeout(r, 200));
  g._lbEventEnd(); g.ev = null;
  for (let i = 0; i < 40; i++) await new Promise((r) => setTimeout(r, 25));
});
const evStarts = posts('/lb/start').slice(before);
const eScore = posts('/lb/score').pop();
check(evStarts.filter((a) => a.body.board === 'chaos').length === 0, 'a Daily Challenge\'s Chaos task asks for no weekly ticket');
check(evStarts.some((a) => a.body.board === 'event' && a.body.event === 'test-event-2026') && eScore.body.board === 'event' && eScore.sealOk
  && eScore.body.result.event === 'test-event-2026' && eScore.body.result.points === 150 && eScore.body.result.medal === 'gold', `an event run: its ticket, then points and medal: ${JSON.stringify(eScore.body.result)}`);

// ------------------------------------------------------------------ the signed weekly result
const weeks = await page.evaluate(() => { const lb = window.__t.lb; const w = lb.weekOf(); return { now: w, last: lb.addWeeks(w, -1), older: lb.addWeeks(w, -2) }; });
const myTag = sha(`el-weekly|${weeks.last}|${id}`);
const resultBody = (over = {}) => ({ format: 1, kind: 'weekly-chaos-result', week: weeks.last, week_end: '', winner: { name: 'Brave Otter 27', tag: myTag, points: 2345, seconds: 600 }, reward: 'time', players: 7, signed: weeks.now, ...over });
const good = await signed({ ...resultBody(), week_end: (await page.evaluate((w) => window.__t.lb.weekEnd(w), weeks.last)) });
const forged = good.replace('"points": 2345', '"points": 9999');
const reads = await page.evaluate(async ({ good, forged, foreign, wrongKind, pub }) => {
  const lb = window.__t.lb;
  const r = async (x, k) => JSON.stringify(await lb.readResult(x, k));
  return { good: await lb.readResult(good, pub), forged: await r(forged, pub), foreign: await r(foreign, pub), kind: await r(wrongKind, pub), realKey: await r(good) };
}, { good, forged, foreign: await signed(resultBody(), otherKey), wrongKind: await signed(resultBody({ kind: 'weekly leaderboard' })), pub: TEST_PUB });
check(reads.good && reads.good.winner.points === 2345 && reads.good.reward === 'time' && reads.good.players === 7, 'a result signed with the key is believed');
check(reads.forged === 'null' && reads.foreign === 'null' && reads.kind === 'null', 'one changed after signing, signed with another key, or of another kind, is not');
check(reads.realKey === 'null', 'and the game believes only the developer\'s own key unless told otherwise');

// Pending: no file yet.
resultText = null;
boards[`chaos:${weeks.last}`] = { ok: true, entries: [{ place: 1, name: 'Calm Heron 12', points: 700, seconds: 300 }, { place: 2, name: 'Brave Otter 27', points: 500, seconds: 280 }], players: 2 };
const pend = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const lb = t.lb;
  lb._reset(); t.stop();
  const r = await lb.loadResult();
  t.said.length = 0;
  g._toMenu();
  const cer = t.said.length;
  g.menuIndex = g._menuTop().indexOf('weekly'); g.menuGroup = null; g._refreshMenu(); g.input('enter');
  for (let i = 0; i < 80 && g.lbLines.length < 3; i++) await new Promise((res) => setTimeout(res, 50));
  const lines = [...g.lbLines]; g.input('back');
  return { r, pending: lb.pendingNow(), lines, cer, reward: lb.reward() };
});
check(pend.r === null && pend.pending && pend.reward === null, 'before the result is signed: no result, no reward');
check(pend.lines.some((l) => l.includes('The winner will be announced when the developer signs the result.') && l.includes('Calm Heron 12, 700 points')), 'the menu gives last week\'s final board and the pending note: ' + pend.lines.find((l) => /announced/.test(l)));
check(pend.lines.every((l) => l !== 'Replay the ceremony.') && pend.cer === 1, 'and no ceremony until it is signed');

// Signed, for someone else: everyone hears the ceremony, once.
resultText = await signed({ ...resultBody({ winner: { name: 'Calm Heron 12', tag: sha(`el-weekly|${weeks.last}|someone-else-entirely`), points: 700, seconds: 300 } }), week_end: '' });
const other = await page.evaluate(async (pub) => {
  const g = window.__el.game; const t = window.__t; const lb = t.lb;
  lb._reset(); lb._setPubKey(pub); localStorage.removeItem('el-lb-ceremony'); t.stop();
  const r = await lb.loadResult();
  t.said.length = 0; t.played.length = 0;
  g._toMenu();
  for (let i = 0; i < 400 && !t.played.some((n) => n === 'lb_applause' || n === 'ut_crowd_roar_1'); i++) await new Promise((res) => setTimeout(res, 50));
  const order = t.played.filter((n) => ['lb_pen', 'lb_applause', 'ut_crowd_roar_1'].includes(n));
  g._lbStopCeremony();
  g._toMenu();
  const words = t.said.filter((s) => /winner/.test(s));
  return { mine: r && r.mine, words, order, reward: lb.reward() };
}, TEST_PUB);
check(other.mine === false && other.reward === null, 'another browser\'s win: not this one, and no reward');
check(other.words.length === 1 && /^Last week's winner, Calm Heron 12, scored 700 points\. Their reward, all this week: 30 extra seconds/.test(other.words[0]), `everyone hears the ceremony, once, naming the winner: ${other.words[0]}`);
check(other.order.length >= 1 && ['lb_applause', 'ut_crowd_roar_1'].includes(other.order[other.order.length - 1]) && (other.order.length === 1 || other.order[0] === 'lb_pen'), 'after the words, the pen (when it is in the game), then the applause: ' + other.order.join(', '));

// Signed for this browser: the winner, known by its tag.
resultText = good;
const now = { ok: true, entries: [{ place: 1, name: 'Quick Fox 40', points: 900, seconds: 300 }, { place: 2, name: 'Brave Otter 27', points: 500, seconds: 290 }, { place: 3, name: 'Russell Hinderman', dev: true, points: 120, seconds: 200 }], me: { place: 2, name: 'Brave Otter 27', points: 500, seconds: 290 }, players: 3 };
boards[`chaos:${weeks.now}`] = now;
const win = await page.evaluate(async (pub) => {
  const g = window.__el.game; const t = window.__t; const lb = t.lb;
  lb._reset(); lb._setPubKey(pub); localStorage.removeItem('el-lb-ceremony'); t.stop();
  const r = await lb.loadResult();
  t.said.length = 0;
  g._toMenu();
  const words = t.said.filter((s) => /winner/.test(s));
  g._lbStopCeremony();
  g.menuIndex = g._menuTop().indexOf('weekly'); g.menuGroup = null; g._refreshMenu(); g.input('enter');
  for (let i = 0; i < 80 && g.lbLines.length < 3; i++) await new Promise((res) => setTimeout(res, 50));
  const lines = [...g.lbLines];
  g.lbIndex = g.lbItems.indexOf('ceremony'); t.said.length = 0; g.input('enter');
  const replay = t.said.slice();
  g._lbStopCeremony();
  g.lbIndex = g.lbItems.indexOf('back'); g.input('enter');
  return { mine: r.mine, reward: lb.reward(), words, lines, replay, state: g.state, at: g.menuKeys[g.menuIndex] };
}, TEST_PUB);
check(win.mine === true && win.reward === 'time', 'this browser is recognised as the winner by its own tag, with the reward');
check(win.words.length === 1 && /^Congratulations! You are last week's winner, Brave Otter 27, with 2345 points\./.test(win.words[0]), `the winner's ceremony: ${win.words[0]}`);
check(/^This week, from Sunday \d+ \w+ to Saturday \d+ \w+: 3 players\.$/.test(win.lines[0]), 'the menu: this week, and how many players: ' + win.lines[0]);
check(win.lines[1] === 'First place: Quick Fox 40, 900 points.' && win.lines[2] === 'Second place: Brave Otter 27, 500 points. That is you.' && win.lines[3] === 'Third place: Russell Hinderman, the developer, 120 points.', 'the top places, with names, yours and the developer\'s: ' + win.lines.slice(1, 4).join(' | '));
check(win.lines.includes('Your best this week: 500 points, place 2 of 3.'), 'your own best this week, and your place');
check(win.lines.some((l) => l.startsWith('Last week\'s winner: Brave Otter 27, with 2345 points.') && l.includes('30 extra seconds') && l.includes('That is you!')), 'last week\'s signed winner, the reward, and that it is you');
check(['Extra health weeks: 25 percent more health at the start in Tower Mode', 'Extra ammo weeks: 50 percent more ammo at the start in Battle Mode', 'Extra time weeks: 30 extra seconds on the starting clock in Standard Mode'].every((s, i) => win.lines[win.lines.findIndex((l) => l.startsWith('How it works.')) + 1 + i].startsWith(s))
  && win.lines.some((l) => /not only for Chaos Mode: it works in every mode/.test(l)), 'How it works says the reward is for every mode, then one line for each reward naming its modes (8.9.6)');
check(win.lines.includes('Replay the ceremony.') && win.lines.some((l) => l.startsWith('How it works.')) && win.lines[win.lines.length - 1] === 'Back to the main menu.', 'Replay the ceremony, how it works, and the way back');
check(win.replay.some((s) => /^Congratulations!/.test(s)), 'Replay the ceremony plays it again');
check(win.state === 'menu' && win.at === 'weekly', 'Back returns to the main menu, on Weekly Leaderboard');

// (8.9.2, Russell) The welcome, when the ceremony is due: "Welcome to Endless Labyrinth.", the ceremony
// straight away, then the rest of the welcome and the menu.
const wel = await page.evaluate(async (pub) => {
  const g = window.__el.game; const t = window.__t; const lb = t.lb;
  lb._reset(); lb._setPubKey(pub); localStorage.removeItem('el-lb-ceremony'); t.stop();
  await lb.loadResult();
  t.said.length = 0; t.played.length = 0;
  g.welcome();
  for (let i = 0; i < 900 && !t.said.some((s) => /^Please wear headphones/.test(s)); i++) await new Promise((res) => setTimeout(res, 50));
  const order = t.said.slice(0, 3);
  const sounds = t.played.filter((n) => ['lb_pen', 'lb_applause', 'ut_crowd_roar_1'].includes(n));
  g._lbStopCeremony();
  return { order, sounds };
}, TEST_PUB);
check(wel.order[0] === 'Welcome to Endless Labyrinth.' && /^Congratulations!/.test(wel.order[1] || '') && /^Please wear headphones/.test(wel.order[2] || ''),
  `the welcome, then the ceremony at once, then the rest of the welcome: ${wel.order.map((s) => s.slice(0, 40)).join(' | ')}`);
check(wel.sounds.length >= 1, 'the ceremony\'s pen and applause play before the rest of the welcome: ' + wel.sounds.join(', '));

// (8.9.3) A swipe during the pen or the applause has already named the menu's option: the rest of the
// welcome is not said after it. (It ended by naming the option the menu stood on before the swipe, so a
// player heard the wrong option last.)
const wel2 = await page.evaluate(async (pub) => {
  const g = window.__el.game; const t = window.__t; const lb = t.lb;
  lb._reset(); lb._setPubKey(pub); localStorage.removeItem('el-lb-ceremony'); t.stop();
  await lb.loadResult();
  t.said.length = 0; t.played.length = 0;
  g.menuIndex = 0; g._refreshMenu();
  g.welcome();
  for (let i = 0; i < 900 && !t.played.includes('lb_pen'); i++) await new Promise((res) => setTimeout(res, 50));
  const pen = t.played.includes('lb_pen');
  g.input('down');
  const option = g.menuOptions[g.menuIndex];
  for (let i = 0; i < 260; i++) await new Promise((res) => setTimeout(res, 50));      // (thirteen seconds: past the applause)
  const after = t.said.slice();
  g._lbStopCeremony(); g.menuIndex = 0; g._refreshMenu();
  return { pen, option, after, last: after[after.length - 1] };
}, TEST_PUB);
check(wel2.pen && !wel2.after.some((s) => /^Please wear headphones/.test(s)) && String(wel2.last).includes(wel2.option),
  `a swipe during the pen: the rest of the welcome is not said over it, and the last thing heard is the option the menu is on (${wel2.option}): ${String(wel2.last).slice(0, 50)}`);

// (8.9.3) A game left open over Saturday midnight: what it read is for a week that is no longer last
// week. Nothing of the older week is announced, and the new week's result is looked for on the next
// return to the main menu (it never was, until the page was opened again).
const staleWeek = await page.evaluate(async (pub) => {
  const g = window.__el.game; const t = window.__t; const lb = t.lb;
  lb._reset(); lb._setPubKey(pub); localStorage.removeItem('el-lb-ceremony'); t.stop();
  await lb.loadResult();
  const o = { freshDue: lb.ceremonyDue(), freshStale: lb.stale(), reward: lb.reward() };
  const real = Date.now; const later = real() + 7 * 86400e3;
  Date.now = () => later + (real() - (later - 7 * 86400e3));
  o.stale = lb.stale(); o.due = lb.ceremonyDue(); o.rewardLater = lb.reward();
  t.said.length = 0;
  window.__rawBefore = performance.getEntriesByType('resource').filter((e) => /events\/weekly\//.test(e.name)).length;
  o.played = g._lbMaybeCeremony();
  for (let i = 0; i < 40; i++) await new Promise((res) => setTimeout(res, 50));
  o.asked = performance.getEntriesByType('resource').filter((e) => /events\/weekly\//.test(e.name)).map((e) => e.name.split('/').pop());
  o.newLast = lb.addWeeks(lb.weekOf(), -1) + '.json';
  o.said = t.said.slice();
  Date.now = real;
  lb._reset(); await lb.loadResult();
  return o;
}, TEST_PUB);
check(staleWeek.freshDue && !staleWeek.freshStale && staleWeek.reward === 'time', 'this week: the result is last week\'s, its ceremony is due and the winner has the reward');
check(staleWeek.stale && !staleWeek.due && staleWeek.rewardLater === null && staleWeek.played === false && !staleWeek.said.some((s) => /winner/.test(s)),
  'a week later, the game still open: it is known to be out of date, its ceremony is not played, and its reward is over');
check(staleWeek.asked[staleWeek.asked.length - 1] === staleWeek.newLast, `and the new week's result is looked for on the return to the menu: ${staleWeek.asked.slice(-1)[0]}`);

// ------------------------------------------------------------------ the reward: only the winner, only the week after
const rw = await page.evaluate(async ({ id, last }) => {
  const g = window.__el.game; const t = window.__t; const lb = t.lb;
  const real = lb.result();
  const as = (reward, mine = true, week = last) => lb._setResult(reward === null ? null : { ...real, week, reward, mine });
  const runs = async () => {
    const o = {};
    t.stop(); g.startGame('standard'); o.standard = Math.round(g.timeLeft);
    t.stop(); g.startGame('battle'); o.battleT = Math.round(g.timeLeft); o.battleA = g.ammo;
    t.stop(); g.startChaos(); o.chaosT = Math.round(g.timeLeft); o.chaosA = g.ammo; o.pools = JSON.stringify(g.chaosAmmo); o.chaosHp = g.towerHp; o.fv = g.chaosFvLives; o.ab = g.chaosAbyssLives; o.cpShots = g.cpChaosShots;
    t.stop(); g.startDrive(); o.drive = g.ammo; o.driveT = Math.round(g.timeLeft);
    t.stop(); g.startIsland(); o.island = g.ammo;
    t.stop(); g.startTower(); o.tower = g.towerHp;
    t.stop(); g.startAbyss(); o.abyss = g.ab && g.ab.lives; o.abyssT = Math.round(g.timeLeft);
    t.stop(); g.startCursedPark(); o.cursed = g.cp && g.cp.lives; o.cursedShots = g.cp && g.cp.shots;
    t.stop();
    return o;
  };
  const out = {};
  as(null); out.plain = await runs();
  as('time'); out.time = await runs();
  as('ammo'); out.ammo = await runs();
  as('health'); out.health = await runs();
  as('time', false); out.other = await runs();
  as('time', true, lb.addWeeks(last, -1)); out.old = await runs();
  // Never in a Daily Challenge.
  as('time');
  const D = t.daily; let day = D.easternDay(); let ch = null;
  for (let i = 0; i < 60; i++) { const c = D.challengeFor(day); if (c.kind === 'mode' && c.key === 'standard' && !c.twist) { ch = c; break; } day = D.shiftDay(day, 1); }
  // (Review, 8 December: startDaily returns nothing, so the try is seen by g.daily; the same day's try is
  // measured with this browser the winner and with another browser the winner, and must be the same.)
  const dailyClock = (winnerIsMe) => {
    as('time', winnerIsMe);
    const settings = g.scores.settings;
    if (settings.daily && settings.daily.days) delete settings.daily.days[ch.day];
    const done = g.onDailyDone; g.onDailyDone = null;
    g.startDaily(ch);
    const v = g.daily ? Math.round(g.timeLeft) : undefined;
    if (g.daily) { g._dailyRestore(); t.stop(); g.daily = null; }
    g.onDailyDone = done;
    return v;
  };
  if (ch) { out.daily = dailyClock(true); out.dailyOther = dailyClock(false); }
  lb._setResult(real);
  return out;
}, { id, last: weeks.last });
const P = rw.plain;
const same = (o, keys) => keys.every((k) => o[k] === P[k]);
check(rw.time.standard === P.standard + 30 && rw.time.battleT === P.battleT + 30 && rw.time.chaosT === P.chaosT + 30 && rw.time.driveT === P.driveT + 30 && rw.time.abyssT === P.abyssT + 30,
  `time: 30 extra seconds on each starting clock: Standard ${P.standard} -> ${rw.time.standard}, Battle ${P.battleT} -> ${rw.time.battleT}, Chaos ${P.chaosT} -> ${rw.time.chaosT}, Driving ${P.driveT} -> ${rw.time.driveT}, Abyss ${P.abyssT} -> ${rw.time.abyssT}`);
check(same(rw.time, ['battleA', 'chaosA', 'drive', 'island', 'tower', 'abyss', 'cursed', 'chaosHp']), '...and nothing else');
const up = (n) => Math.ceil(n * 1.5);
check(rw.ammo.battleA === up(P.battleA) && rw.ammo.chaosA === up(P.chaosA) && rw.ammo.drive === up(P.drive) && rw.ammo.island === up(P.island) && rw.ammo.cursedShots === up(P.cursedShots) && rw.ammo.cpShots === up(P.cpShots)
  && rw.ammo.pools === JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(P.pools)).map(([k, v]) => [k, up(v)]))),
  `ammo: 50 percent more, rounded up: Battle ${P.battleA} -> ${rw.ammo.battleA}, Driving ${P.drive} -> ${rw.ammo.drive}, Island ${P.island} -> ${rw.ammo.island}, Chaos ${P.pools} -> ${rw.ammo.pools}, Cursed Park ${P.cursedShots} -> ${rw.ammo.cursedShots}`);
check(same(rw.ammo, ['standard', 'battleT', 'chaosT', 'tower', 'abyss', 'cursed', 'chaosHp']), '...and nothing else');
check(rw.health.tower === Math.round(P.tower * 1.25) && rw.health.chaosHp === Math.round(P.chaosHp * 1.25) && rw.health.fv === P.fv && rw.health.ab === P.ab && rw.health.abyss === P.abyss + 1 && rw.health.cursed === P.cursed + 1,
  `health: 25 percent more where there is health, one more life where there are lives (Chaos: its health only, Russell 8 December): Tower ${P.tower} -> ${rw.health.tower}, Chaos ${P.chaosHp} -> ${rw.health.chaosHp}, The Abyss ${P.abyss} -> ${rw.health.abyss}, The Cursed Park ${P.cursed} -> ${rw.health.cursed}`);
check(same(rw.health, ['standard', 'battleT', 'battleA', 'drive', 'island']), '...and nothing else');
check(same(rw.other, Object.keys(P)) && same(rw.old, Object.keys(P)), 'another browser\'s win, or a win from an older week, gives nothing');
check(Number.isFinite(rw.daily) && rw.daily === rw.dailyOther, `never in a Daily Challenge: the winner's try starts with ${rw.daily} seconds, another browser's with ${rw.dailyOther}`);

// ------------------------------------------------------------------ the page, with a signed result
const page2 = await browser.newPage();
page2.on('pageerror', (e) => errors.push(String(e)));
await page2.route(API + '/**', worker);
await page2.route('https://raw.githubusercontent.com/**/events/weekly/**', (route) => route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'text/plain', body: resultText }));
await page2.goto(`${base}/leaderboard.html?api=${API}`);
await page2.waitForFunction(() => /loaded|could not/.test(document.getElementById('lb-status').textContent), null, { timeout: 30000 });
const pg = await page2.evaluate(() => ({ list: [...document.querySelectorAll('#lb-week-list li')].map((l) => l.textContent), mine: document.getElementById('lb-week-mine').textContent, winner: document.getElementById('lb-winner').textContent }));
check(pg.list.length === 3 && pg.list[1] === 'Brave Otter 27: 500 points (you, in this browser)' && pg.list[2].startsWith('Russell Hinderman, the developer'), 'the page lists this week\'s board with names: ' + pg.list.join(' | '));
check(/place 2 of 3/.test(pg.mine), 'and this browser\'s place');
check(/^The winner, signed by the developer: Brave Otter 27/.test(pg.winner) || /^The winner will be announced/.test(pg.winner), `the page's last week (the stand-in key is the game's only in the game's own page here): ${pg.winner}`);

check(errors.length === 0, 'no errors in the pages' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
