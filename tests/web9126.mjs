// Web 9.1.26 (Russell, 18 December 2026): Stepping Stones in every event as the Daily Challenge's (each note one step
// from where you stand; three stones at a time unless the event says otherwise; a wrong step back to where they began),
// and the Event Maker's Test on the website (play.html?testevent=<id>, at localhost only).
// Run: serve the site folder, with the event to test at local-test/event.json (a signed event file), then
//   node --import ./tests/github-stub.mjs tests/web9126.mjs http://localhost:8790 [the test server's address] [the event's id]
// The second address is the Event Maker's own server (Developer Tools/event_test.py); without it that part is left out.

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8790';
const testBase = process.argv[3]; const testId = process.argv[4];
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
async function open(url) {
  const page = await browser.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url);
  const lead = await page.textContent('#lead');
  await page.click('#start');
  await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 300000 });
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => window.__el.game);
  return [page, lead];
}

const [page] = await open(base + '/play.html?desktop=1');
const r = await page.evaluate(async () => {
  const g = window.__el.game;
  const { DEFAULTS, checkEvent, newerStub, FORMAT } = await import('./js/modes/events/schema.js');
  const { STONE_STEP: STEP } = await import('./js/modes/events/more.js');
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
  const out = { FORMAT };
  const notes = () => g.xPending.filter((e) => e[4] === 'stone').map((e) => [Math.round((e[2][0] - g.playerPos[0]) / STEP), Math.round((e[2][1] - g.playerPos[1]) / STEP)].join(','));
  const steps = (a, b) => { const p = g.x.path; const s = []; for (let k = a; k < b; k++) { const q = k ? p[k - 1] : [Math.round(g.x.home[0] / STEP), Math.round(g.x.home[1] / STEP)]; s.push([p[k][0] - q[0], p[k][1] - q[1]].join(',')); } return s; };
  const same = (a, b) => a.join('|') === b.join('|') && a.length > 0;
  const start = async (stones) => {
    const ev = JSON.parse(JSON.stringify(DEFAULTS));
    Object.assign(ev, { id: 'stones-test', name: 'Stones', mission: 'stones', start: '2026-01-01T00:00:00Z', end: '2026-12-30T00:00:00Z', clock: { ...ev.clock, on: false } });
    if (stones) Object.assign(ev.stones, stones); else delete ev.stones;
    const [ok, errs] = checkEvent(ev);
    if (errs.length) throw new Error(errs.join(' '));
    g.state = 'events_menu'; g._eventLoadThenStart(ok);
    for (let i = 0; i < 300 && g.state === 'events_menu'; i++) await sleep(25);
    g.frame(0.05);
  };
  const wait = () => { for (let i = 0; i < 2000 && g.evElapsed < g.x.until; i++) g.frame(0.05); };
  const stepTo = (k) => { const [i, j] = g.x.path[k]; g.playerPos = [i * STEP, j * STEP]; g._xOnStep(); };
  await start(null);
  out.dflt = g.ev.stones.at_a_time;
  out.first = same(notes(), steps(0, 3));
  wait();
  g._x_stones_fire(g.ev.stones); out.replay = g.x.replays === g.ev.stones.replays - 1 && same(notes(), steps(0, 3));
  wait();
  stepTo(0); stepTo(1); stepTo(2);
  out.next = same(notes(), steps(3, g.x.path.length)) && g.x.replays === g.ev.stones.replays;
  wait();
  const [i, j] = g.x.path[2]; const lives = g.xLives;
  g.playerPos = [(i + 5) * STEP, j * STEP]; g._xOnStep();
  out.back = g.xLives === lives - 1 && g.x.at === 3 && g.playerPos[0] === i * STEP && g.playerPos[1] === j * STEP && same(notes(), steps(3, g.x.path.length));
  wait();
  for (let k = 3, n = g.x.path.length; k < n; k++) { stepTo(k); }
  out.done = g.xDone === 1 && g.x.path.length === 6 && same(notes(), steps(0, 3));
  g.triggerGameOver && (g._stopRunSounds(), g.runId += 1, g.state = 'menu', g.ev = null);
  await start({ first_length: 7, at_a_time: 30 });
  out.whole = notes().length === 7;
  g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g.ev = null;
  // Windows 4.0.0 knows format 3: such an event is newer to it, and it lists it as website only.
  out.stub = !!newerStub({ format: FORMAT + 1, id: 'later', name: 'Later', start: '2026-01-01T00:00:00Z', end: '2026-12-30T00:00:00Z' });
  const t = await import('./js/modes/events/feed.js');
  out.noTest = t.localTestId() === null;
  return out;
});
check(r.FORMAT === 4 && r.stub, 'the event format is 4');
check(r.dflt === 3 && r.first, 'an event that says nothing gives three stones at a time, each note one step from you, the way to step');
check(r.replay, 'a replay plays only those three, and counts');
check(r.next, 'on the third stone the next ones play, with replays of their own');
check(r.back, 'a wrong step costs a life and puts you back on the stone before them, and only they play again');
check(r.done, 'the crossing done, the next is a stone longer and begins with its first three');
check(r.whole, 'thirty at a time plays a path of seven whole');
check(r.noTest, 'without ?testevent the Events menu is the published events\'');
await page.close();

if (testBase) {
  const [p, lead] = await open(`${testBase}/play.html?desktop=1&testevent=${testId}`);
  check(lead.startsWith(`Local test of the event ${testId}, from the Event Maker. Nothing you do here reaches players.`), `the page says it is a local test: ${lead.slice(0, 120)}`);
  const t = await p.evaluate(async () => {
    const g = window.__el.game; const sleep = (ms) => new Promise((res) => setTimeout(res, ms)); const out = {};
    const said = []; const speak = g.tts.speak.bind(g.tts); g.tts.speak = (x, ...a) => { said.push(String(x)); return speak(x, ...a); };
    out.state = g.state;
    for (let i = 0; i < 200 && g.eventMenuWaiting; i++) { await sleep(25); g.frame(0.05); }
    out.menu = g.eventMenu.map(([k, ev]) => (ev ? ev.id : k)).join();
    g._eventSpeakMenu(true); out.line = said[said.length - 1];
    g.input('enter');
    for (let i = 0; i < 400 && g.state === 'events_menu'; i++) { await sleep(25); g.frame(0.05); }
    out.runs = g.state; out.ev = g.ev && g.ev.id;
    const before = JSON.stringify(g.eventScores.data);
    g.triggerGameOver(); for (let i = 0; i < 40; i++) { g.frame(0.05); await sleep(5); }
    out.kept = JSON.stringify(g.eventScores.data) === before;
    out.over = said.some((x) => /This was a local test run, so it is not saved to Event High Scores\./.test(x));
    return out;
  });
  check(t.state === 'events_menu' && t.menu === `${testId},refresh,back`, `after the sounds, the Events menu opens with that one event (${t.state}: ${t.menu})`);
  check(/^Events, local test\. .*Local test event\./.test(t.line), `it is marked as a local test: ${t.line.slice(0, 90)}`);
  check(t.ev === testId, `it plays, though its dates are past (${t.runs})`);
  check(t.kept && t.over, 'the run is not kept, and the game says so');
  await p.close();
}
check(errors.length === 0, `no page errors: ${errors.slice(0, 3).join(' | ')}`);
await browser.close();
console.log(failures ? `${failures} FAILED` : 'All passed.');
process.exit(failures ? 1 : 0);
