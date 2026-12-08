// The whole leaderboard chain, end to end, with each part's real code (web 8.9.0): the website's
// leaderboard client in a real browser engine, the Worker's own code (chat-worker/, run in node with
// tests/chat-harness.mjs), and the Windows Event Maker's own Python (Developer Tools/leaderboards.py,
// from a copy of the developer's tools). A Chaos run's ticket and sealed score are taken by the real
// Worker; the board names the player by their chat name; the week closes; the Event Maker reads the
// closed board and signs the winner; the browser believes the signed result and knows it won by its
// tag, and gets its reward only in the week after; a removal signed by the Event Maker takes the
// entry off. Signing uses the specification's test seed, whose public key both sides are told to trust.
// Run with the site served (python3 -m http.server 8795) and the Event Maker's tools at WIN:
//   node tests/lb-integration.mjs http://localhost:8795 /home/claude/win
// (Needs the Windows tools copy; skipped, with a note, without it.)

import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { makeChat } from './chat-harness.mjs';

const base = process.argv[2] || 'http://localhost:8795';
const WIN = process.argv[3] || '/home/claude/win';
const TOOLS = `${WIN}/Developer Tools`;
const TEST_PUB = '03a107bff3ce10be1d70dd18e74bc09967e4d6309ba50d5f1ddc8664125531b8';
const API = 'https://lb.test';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

if (!existsSync(`${TOOLS}/leaderboards.py`)) {
  console.log(`SKIPPED: the Windows Event Maker's tools are not at ${TOOLS}`);
  process.exit(0);
}

const c = makeChat({ eventKeyHex: TEST_PUB });
const python = (code, input = '') => execFileSync('python3', ['-c',
  `import sys, json; sys.path.insert(0, ${JSON.stringify(TOOLS)}); sys.path.insert(0, ${JSON.stringify(WIN + '/Dev Builds')})\nimport leaderboards as lb\n` + code],
  { cwd: TOOLS, input }).toString().trim();

const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => check(false, `no page error: ${e.message}`));
let resultFile = null;
// The browser's requests to the Worker go to the Worker's own code; the weekly result file comes from here.
await page.route(`${API}/**`, async (route) => {
  const req = route.request();
  const u = new URL(req.url());
  const path = u.pathname + u.search;
  if (u.pathname === '/lb/score') c.clock.t += 90 * 1000;          // the run took a minute and a half of real time
  const out = req.method() === 'POST' ? await c.post(path, null, { raw: req.postData() || '' }) : await c.get(path);
  await route.fulfill({ status: out.status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(out.body) });
});
await page.route('https://raw.githubusercontent.com/**', (route) => (resultFile
  ? route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: resultFile })
  : route.fulfill({ status: 404, headers: { 'Access-Control-Allow-Origin': '*' }, body: '' })));
await page.route('https://api.github.com/**', (route) => route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: '[]' }));
await page.goto(`${base}/leaderboard.html`);

// 1. A Chaos run: ticket, then the sealed score, taken by the real Worker.
const sent = await page.evaluate(async (API) => {
  const lb = await import('./js/leaderboard.js');
  lb._setApi(API);
  const run = lb.startRun('chaos');
  const answer = await lb.finishRun(run, { points: 240, seconds: 60, levels: 8 });
  return { answer, id: localStorage.getItem('el-chat-id') };
}, API);
check(sent.answer && sent.answer.ok === true && sent.answer.place === 1, `the real Worker takes the browser's sealed score: ${JSON.stringify(sent.answer)}`);
const hello = (await c.post('/hello', { d: sent.id })).body;
const shown = await page.evaluate(async () => (await import('./js/leaderboard.js')).board('chaos'));
check(shown && shown.entries.length === 1 && shown.entries[0].name === hello.name && shown.entries[0].points === 240, `the board names the player by their chat name (${hello.name})`);
check(shown && shown.me && shown.me.place === 1, 'and finds the browser\'s own place');

// A second player, lower, so the Event Maker has a choice.
{
  const d2 = 'bbbbbbbb-1111-4222-8333-444444444444';
  const s = (await c.post('/lb/start', { d: d2, board: 'chaos' })).body;
  c.clock.t += 90 * 1000;
  const { sealOf } = await import('../chat-worker/src/leaderboard.js');
  const res = { points: 180, seconds: 60, levels: 6 };
  check((await c.post('/lb/score', { d: d2, ticket: s.ticket, board: 'chaos', result: res, seal: await sealOf('chaos', d2, res, s.ticket) })).body.ok, 'a second player\'s score is taken');
}

// 2. The week closes; the Event Maker reads the closed board and signs the winner.
c.clock.t += 7 * 86400 * 1000;
const closed = (await c.get('/lb/chaos?week=2026-12-06', { origin: '' })).body;
check(closed.closed === true && closed.entries.length === 2 && closed.entries.every((e) => /^[0-9a-f]{64}$/.test(e.tag)), 'the closed week gives each entry\'s tag, for the Event Maker');
resultFile = python(`ans = json.loads(sys.stdin.read())
b = lb.load_board('2026-12-06', fetch=lambda url, timeout=15: json.dumps(ans).encode())
d = lb.make_result(b, (), bytes(range(32)))
print(json.dumps(d, indent=2, ensure_ascii=False))`, JSON.stringify(closed)) + '\n';
check(JSON.parse(resultFile).winner.name === hello.name, 'the Event Maker signs the higher score as the winner');

// 3. The browser believes the signed result, knows it won, and gets the reward only in the week after.
const seen = await page.evaluate(async (pub) => {
  const lb = await import('./js/leaderboard.js');
  lb._setPubKey(pub);
  const nextWeek = Date.UTC(2026, 11, 15, 17, 0, 0);
  const r = await lb.loadResult(nextWeek);
  return { winner: r && r.winner && r.winner.name, mine: r && r.mine, rewardNext: lb.reward(nextWeek), rewardLater: lb.reward(Date.UTC(2026, 11, 22, 17, 0, 0)) };
}, TEST_PUB);
check(seen.winner === hello.name && seen.mine === true, 'the browser believes the Event Maker\'s signed result and knows by its tag that it won');
check(seen.rewardNext === 'health' && seen.rewardLater === null, 'the reward (health, the first week of the rotation) only in the week after');
const forged = await page.evaluate(async (text) => (await import('./js/leaderboard.js')).readResult(text.replace('"points": 240', '"points": 999')), resultFile);
check(forged === null, 'a result changed after signing is not believed');

// 4. A removal signed by the Event Maker takes the entry off.
const list = (await c.get('/lb/list?board=chaos&week=2026-12-06', { origin: '' })).body;
const top = list.entries.find((e) => e.name === hello.name);
const doc = python(`print(json.dumps(lb.removal({'board': 'chaos', 'week': '2026-12-06'}, ${top.id}, bytes(range(32)), now=${Math.floor(c.clock.t / 1000)}), ensure_ascii=False, separators=(',', ':')))`);
const removed = (await c.post('/lb/remove', null, { origin: '', raw: doc })).body;
check(removed.ok === true, `the Worker accepts the Event Maker's signed removal: ${JSON.stringify(removed)}`);
check((await c.get('/lb/list?board=chaos&week=2026-12-06', { origin: '' })).body.entries.every((e) => e.name !== hello.name), 'and the entry is gone');
check((await c.post('/lb/remove', null, { origin: '', raw: doc })).body.ok === false, 'the same removal sent again is refused');

await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
