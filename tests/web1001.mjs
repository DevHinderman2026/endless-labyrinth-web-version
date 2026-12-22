// Web 10.0.1 (22 December 2026): each event's whole top ten on the Leaderboards page, and an ended event's board kept there for
// thirty days. The published events are read from a copy of the events repository, with their real signatures; the boards are
// the test's own. Run with the site served (python3 -m http.server 8794):
//   node tests/web1001.mjs http://localhost:8794 [the events repository]
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8794';
const repo = process.argv[3] || '/home/claude/devhinderman2026/endless-labyrinth';
const API = 'https://lb.test';
const RAW = 'https://raw.githubusercontent.com/DevHinderman2026/Endless-Labyrinth/main/events/';
const cors = { 'Access-Control-Allow-Origin': '*' };
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const listing = Object.fromEntries(fs.readdirSync(path.join(repo, 'events')).filter((n) => n.endsWith('.json')).map((n) => [n, fs.readFileSync(path.join(repo, 'events', n), 'utf8')]));
const dev = (points) => ({ place: 1, name: 'Russell Hinderman, the developer', points, medal: null, seconds: 60, dev: 1 });
const boards = {
  'christmas-presents-2026': { players: 0, count: 1, entries: [dev(27)] },
  'call-of-fate-2026': { players: 1, count: 2, entries: [dev(240), { place: 2, name: 'Bold Moose 12', points: 40, medal: 'bronze', seconds: 78, dev: 0 }], me: { place: 2, name: 'Bold Moose 12', points: 40, medal: 'bronze', seconds: 78, dev: 0 } },
  'pumpkin-hunt-2026': { players: 1, count: 1, entries: [{ place: 1, name: 'Old Score 1', points: 5, medal: null, seconds: 9, dev: 0 }] },     // (ended more than thirty days ago)
  'the-music-box-2026': 'fails',
};
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
async function show(nowIso) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errors = []; const posts = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await ctx.route(`${API}/**`, (route) => {
    const u = new URL(route.request().url());
    if (route.request().method() !== 'GET') posts.push(u.pathname);
    const b = u.pathname === '/lb/event' ? boards[u.searchParams.get('event')] : null;
    if (b === 'fails') return route.abort();
    return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ ok: true, players: 0, count: 0, entries: [], ...b }) });
  });
  await ctx.route('https://api.github.com/**', (route) => route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(Object.keys(listing).map((name) => ({ name, type: 'file', download_url: RAW + name }))) }));
  await ctx.route('https://raw.githubusercontent.com/**', (route) => {
    const name = decodeURIComponent(route.request().url().slice(RAW.length));
    return name in listing ? route.fulfill({ status: 200, headers: cors, body: listing[name] }) : route.fulfill({ status: 404, headers: cors, body: '' });
  });
  await ctx.route('**/packs/manifest.json', async (route) => { const res = await route.fetch(); return route.fulfill({ response: res, headers: { ...res.headers(), date: new Date(nowIso).toUTCString() } }); });
  await page.goto(`${base}/leaderboard.html?api=${API}`);
  await page.waitForFunction(() => /loaded|could not/.test(document.getElementById('lb-status').textContent), null, { timeout: 30000 });
  const out = await page.evaluate(() => ({
    top: document.querySelector('#lb-events > p')?.textContent || '',
    events: [...document.querySelectorAll('#lb-events > div')].map((d) => ({ name: d.querySelector('h3').textContent, ps: [...d.querySelectorAll('p')].map((p) => p.textContent), rows: [...d.querySelectorAll('ol > li')].map((l) => l.textContent) })),
  }));
  await ctx.close();
  return { ...out, errors, posts };
}

const a = await show('2026-12-22T20:15:00Z');
console.log(JSON.stringify(a.events, null, 1));
const by = (r, name) => r.events.find((e) => e.name === name);
check(a.events[0].name === 'Christmas Presents' && /^On now\. Ends in 10 days 8 hours\. Only the developer has a score so far\.$/.test(a.events[0].ps[0]), 'the event on now comes first; the developer is not counted as a player');
check(a.events[0].rows.join() === 'Russell Hinderman, the developer: 27 points', 'and his score is on its board');
const fate = by(a, 'Call of Fate');
check(fate && /^Ended on Monday 21 December\. Its scores stay here until Wednesday 20 January\. 1 player has a score\.$/.test(fate.ps[0]), `an event that ended last night keeps its board: ${fate && fate.ps[0]}`);
check(fate && fate.rows.length === 2 && fate.rows[1] === 'Bold Moose 12: 40 points, bronze medal (you, in this browser)' && /place 2 of 2/.test(fate.ps[1]), 'with everyone on it, and the reader\'s own place');
check(!by(a, 'Pumpkin Hunt') && !by(a, 'Shattered Heaven'), 'an event over for more than thirty days, or ended with no scores, is not listed');
check(by(a, 'The Music Box') && /could not be loaded/.test(by(a, 'The Music Box').ps[0]), 'a board that cannot be read says so, and the others still show');
check(!a.errors.length && !a.posts.length, `no error, and nothing is sent ${a.errors.join()}`);
boards['christmas-presents-2026'] = { players: 11, count: 12, entries: Array.from({ length: 12 }, (_, i) => ({ place: i + 1, name: `Brave Otter ${i + 1}`, points: 100 - i, medal: null, seconds: 60, dev: 0 })) };
const b = await show('2027-01-05T12:00:00Z');
check(b.top === 'No event is on right now.' && by(b, 'Christmas Presents').rows.length === 10, 'with nothing on, the page says so; a board shows ten at most');
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
