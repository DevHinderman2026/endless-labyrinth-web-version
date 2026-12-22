// Web 9.1.50 (Russell, 22 December 2026): the same three credit beacons in every mode that has time credits, so that
// a player can tell what a credit is worth before finding it: the lowest for the smallest, the highest for the largest.
// Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/web9150.mjs http://localhost:8790

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8790';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const LOW = 'credit_beacon_40'; const MID = 'credit_beacon_50'; const HIGH = 'credit_beacon_60';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 120000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');

await page.evaluate(() => {
  const g = window.__el.game; const a = window.__el.audio; const t = window.__t = {};
  t.menu = () => { if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); } };
  t.loops = () => [...a.live].filter((v) => v.loop && !v.stopped && !v.fadingOut && /^credit_beacon/.test(v.name)).map((v) => v.name);
  t.sort = (o) => Object.fromEntries(Object.entries(o).sort((x, y) => x[0] - y[0]));
});

const has = await page.evaluate((names) => names.map((n) => { const e = window.__el.audio.entries.get(n); return !!(e && e.dry && e.dull); }), [LOW, MID, HIGH]);
check(has.every(Boolean), 'the three beacons are there, each with its copy for behind you');

const got = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const S = await import('./js/modes/events/schema.js');
  const out = {}; const loops = {};
  const note = (mode, value, beacon) => { (out[mode] = out[mode] || {})[value] = [...new Set([...((out[mode] || {})[value] || []), beacon])]; };
  for (let i = 0; i < 400 && Object.keys(out.standard || {}).length < 3; i++) {
    t.menu(); g.startGame('standard'); if (g.timeCredit) { note('standard', g.timeCredit.value, g.timeCredit.beaconName); loops.standard = same1(t.loops(), g.timeCredit.beaconName); }
  }
  function same1(l, n) { return l.length === 1 && l[0] === n; }
  t.menu(); g.startGame('battle');
  for (let i = 0; i < 200; i++) { if (g.timeCredit && g.timeCredit.channel) g.timeCredit.channel.stop(); g._battleSpawnCredit(); note('battle', g.timeCredit.value, g.timeCredit.beaconName); }
  loops.battle = same1(t.loops(), g.timeCredit.beaconName);
  for (let i = 0; i < 300 && Object.keys(out.edge || {}).length < 3; i++) {
    t.menu(); g.startEdge(); const c = g.ed.credit; if (c) { g._edUpdateCredit(); note('edge', c.value, c.beacon); loops.edge = same1(t.loops(), c.beacon); }
  }
  // An event with one, two, three and five kinds of credit.
  for (const values of [[20], [10, 30], [30, 60, 90], [5, 10, 15, 20, 30]]) {
    t.menu(); const raw = { id: 't', name: 'T', start: '2026-12-01T00:00:00Z', end: '2027-01-10T00:00:00Z', time_credits: { enabled: true, values, weights: values.map(() => 1) } };
    const [ev, bad] = S.checkEvent(raw); if (bad.length) { out.bad = bad; break; }
    g.state = 'events_menu'; g.startEvent(ev);
    for (let i = 0; i < 80; i++) { g._eventSpawnCredit(); const c = g.evCredits.pop(); note('event' + values.length, c.value, c.beacon); c.channel.stop(); }
  }
  t.menu();
  for (const k of Object.keys(out)) if (k !== 'bad') out[k] = t.sort(out[k]);
  return { out, loops };
});
const o = got.out;
check(same(o.standard, { 20: [LOW], 30: [MID], 40: [HIGH] }) && got.loops.standard, 'Standard Mode: ' + JSON.stringify(o.standard));
check(same(o.battle, { 15: [LOW], 25: [MID], 35: [HIGH] }) && got.loops.battle, 'Battle: ' + JSON.stringify(o.battle));
check(same(o.edge, { 20: [LOW], 30: [MID], 40: [HIGH] }) && got.loops.edge, 'The Edge: ' + JSON.stringify(o.edge));
check(!o.bad && same(o.event1, { 20: [LOW] }) && same(o.event2, { 10: [LOW], 30: [MID] }) && same(o.event3, { 30: [LOW], 60: [MID], 90: [HIGH] }), 'events with up to three kinds: ' + JSON.stringify([o.bad, o.event1, o.event2, o.event3]));
check(o.event5 && new Set(Object.values(o.event5).flat()).size === 5, 'an event with five kinds keeps five beacons of its own: ' + JSON.stringify(o.event5));

const drive = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {}; const { RoadThing: Thing } = await import('./js/modes/driving.js'); t.menu(); g.startDrive();
  for (const v of [10, 20, 30]) {
    for (const x of g.driveThings) if (x.channel) x.channel.stop();
    g.driveThings = [new Thing('credit', 1, g.driveDist + 60, { value: v })];
    g.updateDriveMode(0.016); out[v] = g.driveThings.filter((x) => x.kind === 'credit' && x.channel).map((x) => x.channel.name);
  }
  t.menu(); return out;
});
check(same(drive, { 10: [LOW], 20: [MID], 30: [HIGH] }), 'Driving: ' + JSON.stringify(drive));

// Chaos's volcanic caves: a quiet beacon, stopped with everything that takes you from it.
const cave = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {}; const lay = {};
  const C = await import('./js/modes/chaos-credits.js');
  const put = (v) => { const vc = g.vc; vc.bounds = [-60, -60, 60, 60]; vc.hole = [0, -48]; vc.bombs = []; g.playerPos = [0, 0]; vc.speed = 0; g._vcHushCredit(vc); vc.chaosCredit = v; vc.credit = { pos: [0, -14], value: v, beacon: C.CHAOS_CREDIT_BEACON[v], pickup: C.chaosCreditCoins(v), voice: null }; };
  const start = () => { t.menu(); g.startChaos(); g.chaosPreview = null; g._chaosClearEverything(); g.chaosNext = 'volcanic'; g._setupChaosLevel(); g.timeLeft = 500; };
  start(); for (let i = 0; i < 200 && g.state !== 'volcanic'; i++) await new Promise((r) => setTimeout(r, 20));
  for (const v of [10, 15, 20]) { put(v); g.updateVolcanic(0.016); g.updateVolcanic(0.016); lay[v] = t.loops(); }
  out.lay = lay; out.level = Math.max(...g._vcLevels([0, -14], 0.27, 90, 0.08).slice(0, 2));
  const c = g.vc.credit; out.voice = c.voice && c.voice.name;
  g._vcIntoHole(); out.drop = t.loops().length;
  start(); put(15); g.updateVolcanic(0.016); const before = g.timeLeft; g.playerPos = [0, -13]; g.updateVolcanic(0.016); out.took = Math.round(g.timeLeft - before); out.after = t.loops().length;
  put(20); g.updateVolcanic(0.016); const on = t.loops().length; t.menu(); out.left = [on, t.loops().length];
  // The next cave of the level keeps a credit not taken, with its own beacon.
  start(); put(20); g._vcBegin({ chaos: true, depth: 2, holes: 2 }); const n = g.vc.credit; out.next = n && [n.value, n.beacon]; t.menu();
  return out;
});
check(same(cave.lay, { 10: [LOW], 15: [MID], 20: [HIGH] }), 'Chaos caves, one beacon at a time: ' + JSON.stringify(cave.lay));
check(cave.level < 0.27, `quiet there (${cave.level.toFixed(2)} of full at fourteen units)`);
check(cave.drop === 0 && cave.after === 0 && same(cave.left, [1, 0]), 'it stops down the hole, when taken, and when the cave is left: ' + JSON.stringify([cave.drop, cave.after, cave.left]));
check(cave.took === 15, `and gives its time (${cave.took})`);
check(same(cave.next, [20, HIGH]), 'the next cave keeps it, with its beacon: ' + JSON.stringify(cave.next));

// 10.0.0: one coin, two or three as a credit is taken, in every mode; the shower of coins only as a chest is opened.
const coins = await page.evaluate(async () => {
  const g = window.__el.game; const a = window.__el.audio; const t = window.__t; const out = {}; const play = a.play.bind(a); let heard = [];
  a.play = (n, o) => { heard.push(n); return play(n, o); };
  const took = () => { const l = heard.filter((n) => /^credit_(\d\d|chaos|drive_\d\d|coins_\d)$/.test(n)); heard = []; return l.join(); };
  const { RoadThing } = await import('./js/modes/driving.js'); const E = await import('./js/modes/events/schema.js');
  const kinds = (o, v) => { o[v] = took(); };
  out.standard = {}; for (let i = 0; i < 400 && Object.keys(out.standard).length < 3; i++) { t.menu(); g.startGame('standard'); const c = g.timeCredit; if (c) { g.playerPos = [c.x, c.y]; heard = []; g._updateTimeCredit(); kinds(out.standard, c.value); } }
  t.menu(); g.startGame('battle'); out.battle = {}; for (let i = 0; i < 60; i++) { g._battleSpawnCredit(); const c = g.timeCredit; g.playerPos = [c.x, c.y]; heard = []; g._battleUpdateCredit(); kinds(out.battle, c.value); }
  for (const chaos of [false, true]) {
    const o = out[chaos ? 'chaosRoad' : 'road'] = {}; t.menu(); g.startDrive();
    for (const v of chaos ? [10, 15, 20] : [10, 20, 30]) { const x = new RoadThing('credit', g.driveLane, g.driveDist + 0.5, { value: v }); x.chaos = chaos; g.driveThings = [x]; heard = []; g.updateDriveMode(0.016); kinds(o, v); }
  }
  // A Chaos labyrinth's credit, an island's, and one of a level without credit code of its own (a museum's).
  const chaos = async (kind) => { t.menu(); g.startChaos(); g.chaosPreview = null; g._chaosClearEverything(); g.chaosNext = kind; g._setupChaosLevel(); g.timeLeft = 500; for (let i = 0; i < 100 && kind === 'museum' && !g.mu; i++) await new Promise((r) => setTimeout(r, 20)); };
  await chaos('island'); out.island = {}; for (const v of [10, 15, 20]) { heard = []; { const it = { kind: 'credit', value: v, pos: [...g.playerPos] }; g.islandItems.push(it); g._islandTake(it); } kinds(out.island, v); }
  t.menu(); const [ev] = E.checkEvent({ id: 't', name: 'T', start: '2026-12-01T00:00:00Z', end: '2027-01-10T00:00:00Z', time_credits: { enabled: true, values: [30, 60, 90], weights: [1, 1, 1] } });
  g.state = 'events_menu'; g.startEvent(ev); out.event = {}; for (let i = 0; i < 60; i++) { g._eventSpawnCredit(); const c = g.evCredits.pop(); out.event[c.value] = c.pickup; c.channel.stop(); }
  await chaos('battle'); heard = []; g._chaosChestOpen(); out.chest = took();
  t.menu(); a.play = play; for (const k of Object.keys(out)) if (typeof out[k] === 'object') out[k] = t.sort(out[k]); return out;
});
const three = (o, names) => same(Object.values(o || {}), names); const PLAIN = ['credit_10', 'credit_20', 'credit_30'];
check(three(coins.standard, PLAIN) && three(coins.battle, PLAIN), 'one, two and three coins in Standard Mode and Battle: ' + JSON.stringify([coins.standard, coins.battle]));
check(three(coins.road, ['credit_drive_10', 'credit_drive_20', 'credit_drive_30']) && same(Object.values(coins.road), Object.values(coins.chaosRoad)), 'on the road, and on a Chaos road: ' + JSON.stringify([coins.road, coins.chaosRoad]));
check(three(coins.island, PLAIN), 'on a Chaos island: ' + JSON.stringify(coins.island));
check(three(coins.event, ['credit_coins_1', 'credit_coins_2', 'credit_coins_3']), 'in an event: ' + JSON.stringify(coins.event));
check(coins.chest === 'credit_chaos', 'a treasure chest opens with the shower of coins: ' + coins.chest);

// The help's demos all exist.
const demos = await page.evaluate(() => ['credit_beacon_scale_demo', 'credit_beacon_40', 'credit_beacon_50', 'credit_beacon_60'].every((n) => window.__el.audio.has(n)));
check(demos, 'the help has its demos');
check(errors.length === 0, 'no errors on the page: ' + errors.slice(0, 3).join(' | '));
await browser.close();
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
