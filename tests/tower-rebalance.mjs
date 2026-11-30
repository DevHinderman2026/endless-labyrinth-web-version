// The Tower rebalance (web 5.1.0, retuned in 5.1.1: Russell, 12 November 2026), for Tower Mode and
// Chaos's tower floors, and that Ultimate Mode's tower-area rivals are untouched.
// And web 8.2.21 (Russell, 29 November 2026): the rival's race speed a true cap, the same for the whole
// climb (6.5 then; 6.0, a steady walk, since 8.2.24: "the enemy speed needs to go down slightly
// more"); the head start never under a second; Tower Mode's clock, a random time for every floor.
//   node tests/tower-rebalance.mjs http://localhost:8771
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8771';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 90000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');

const r = await page.evaluate(async () => {
  const g = window.__el.game;
  const T = await import('./js/modes/tower.js');
  const out = {};
  g.startTower();
  g.towerHeight = 5; g.towerFloor = 1; g.towerNumber = 1; g._setupTowerFloor();
  const tune = () => { const e = g.towerEnemy; return { race: +(e.speed * e.lunge).toFixed(3), throwSpeed: +e.throwSpeed.toFixed(3), every: +e.throwCd.toFixed(3), windup: +e.windupLen.toFixed(3), notice: +e.notice.toFixed(2), guard: e.guard }; };
  out.t1 = tune();
  g.towerNumber = 2; g.towerFloor = 1; g._setupTowerFloor(); out.t2 = tune();
  g.towerNumber = 3; g.towerFloor = 1; g._setupTowerFloor(); out.t3 = tune();
  g.towerNumber = 4; g.towerFloor = 1; g._setupTowerFloor(); out.t4 = tune();
  g.towerNumber = 11; g.towerFloor = 1; g._setupTowerFloor(); out.t11 = tune();
  g.towerNumber = 21; g.towerFloor = 1; g._setupTowerFloor(); out.t21 = tune();
  // Within a tower it rises floor by floor.
  g.towerNumber = 1; g.towerHeight = 5; g.towerFloor = 3; g._setupTowerFloor(); out.t1f3 = tune();
  g.towerFloor = 1; g._setupTowerFloor();
  // Each pickup: 3% faster, up to five times.
  const e = g.towerEnemy; const s0 = e.speed; const c0 = e.throwCd;
  for (let i = 0; i < 9; i++) e.registerPlayerPickup();
  out.boost = { speed: +(e.speed / s0).toFixed(4), every: +(c0 / e.throwCd).toFixed(4), times: e.alert };
  // New items: 12 to 30 units from you, 12 or more from the rival, with a head start.
  const dists = [];
  for (let i = 0; i < 60; i++) {
    g.playerPos = [0, 0]; g.towerEnemy.notice = 0;
    g._towerSpawnItem();
    const it = g.towerItem;
    dists.push([Math.hypot(it.x, it.y), Math.hypot(it.x - g.towerEnemy.x, it.y - g.towerEnemy.y), g.towerEnemy.notice]);
  }
  out.items = { near: Math.min(...dists.map((d) => d[0])), far: Math.max(...dists.map((d) => d[0])), rival: Math.min(...dists.map((d) => d[1])), notice: Math.min(...dists.map((d) => d[2])) };
  // No guard (5.1.1): the rival still races you for an item only a step or two from you.
  {
    const en = g.towerEnemy;
    en.notice = 0; en.recover = 0; en.winding = 0; en.pending = 0; en.items = 0;
    g.playerPos = [0, 0]; g.towerItem.x = 4; g.towerItem.y = 0; en.x = 7; en.y = 0;
    const before = g.towerItem;
    for (let i = 0; i < 60; i++) g.updateTowerMode(1 / 60);
    out.close = { taken: g.towerItem !== before, rivalItems: en.items, guard: en.guard };
  }
  g._toMenu();
  // Ultimate Mode's rival, made straight from the class as Ultimate makes it: as before.
  const u = new T.TowerEnemy([0, 0], 5, 0, 31.5, 1, 0);
  const us = u.speed; const uc = u.throwCd;
  for (let i = 0; i < 9; i++) u.registerPlayerPickup();
  out.ultimate = { lunge: u.lunge, guard: u.guard, boost: u.boost, windup: u.windupLen, throwSpeed: u.throwSpeed,
    speedUp: +(u.speed / us).toFixed(4), expect: +Math.min(8.8 / us, Math.pow(1.09, 8)).toFixed(4), every: +(uc / u.throwCd).toFixed(4), guarded: u.guarded([0, 0], [1, 0]) };
  return out;
});

const near = (a, b, tol = 0.02) => Math.abs(a - b) <= tol;
check(near(r.t1.race, 6.0) && near(r.t1.throwSpeed, 5.0) && near(r.t1.every, 7.0) && near(r.t1.windup, 1.5) && !r.t1.guard && near(r.t1.notice, 1.5), `tower one: race at a steady walk (6.0, web 8.2.24; it was 6.5), throws at 5 units a second every 7 seconds, wind-up 1.5 s, no guard, 1.5 s head start: ${JSON.stringify(r.t1)}`);
check(near(r.t2.race, 6.0) && near(r.t2.throwSpeed, 5.4) && near(r.t2.every, 6.44) && near(r.t2.windup, 1.4) && near(r.t2.notice, 1.3), `tower two: the same race speed (8.2.21), 0.2 s less head start, 8% faster and more often throws, wind-up 0.1 s shorter: ${JSON.stringify(r.t2)}`);
check(r.t11.windup === 0.85 && r.t21.windup === 0.85 && near(r.t11.race, 6.0) && near(r.t21.race, 6.0) && r.t21.throwSpeed > r.t11.throwSpeed && r.t11.throwSpeed > r.t2.throwSpeed,
  `8.2.21: the race speed is a cap, 6 at tower 11 (${r.t11.race}) and tower 21 (${r.t21.race}); the throws still grow without limit (${r.t11.throwSpeed}, ${r.t21.throwSpeed}), and the wind-up never drops below 0.85 s`);
check(near(r.t1f3.race, 6.0), `nor does it rise floor by floor within a tower: ${r.t1f3.race}`);
check(near(r.t11.notice, 1.0) && near(r.t21.notice, 1.0) && near(r.t4.notice, 1.0) && near(r.t3.notice, 1.1), `8.2.21: the head start is never under a second (tower 3 ${r.t3.notice}, tower 4 ${r.t4.notice}, tower 11 ${r.t11.notice}, tower 21 ${r.t21.notice})`);
check(near(r.boost.speed, 1, 0.0001) && near(r.boost.every, Math.pow(1.03, 5), 0.001) && r.boost.times === 5, `each pickup: 3% more often throwing, five times at most, and (8.2.21) no faster on its feet: ${JSON.stringify(r.boost)}`);
check(r.items.near >= 12 && r.items.far <= 30.01 && r.items.rival >= 12 && r.items.notice >= 1.5, `new items 12 to 30 units from you, 12 or more from the rival, each with a head start: ${JSON.stringify(r.items)}`);
check(r.close.taken && r.close.rivalItems === 1 && !r.close.guard, `no guard: the rival still wins an item a step or two from you if it gets there first: ${JSON.stringify(r.close)}`);
check(r.ultimate.lunge === undefined && !r.ultimate.guard && !r.ultimate.boost && r.ultimate.windup === 0.85 && near(r.ultimate.speedUp, r.ultimate.expect, 0.001) && !r.ultimate.guarded,
  `Ultimate Mode's rival is unchanged (old lunge, no guard, old 9% boost, 0.85 s wind-up): ${JSON.stringify(r.ultimate)}`);

// ------------------------------------------------------------------ Tower Mode's clock (8.2.21)
// (Russell, 29 November 2026: "each floor should have a random amount of time assigned to it ...
// the time should be random and it's announced every floor"; spare time is dropped; 45 seconds to
// 2 minutes; the Tower board reset for every player.)
const clock = await page.evaluate(async () => {
  const g = window.__el.game;
  const T = await import('./js/modes/tower.js');
  const S = await import('./js/storage.js');
  const out = { range: T.TOWER_FLOOR_TIME };
  // The draw: every step from the least to the most, nothing outside.
  const seen = new Set();
  for (let i = 0; i < 4000; i++) seen.add(T.towerFloorTime());
  out.seen = [...seen].sort((a, b) => a - b);
  out.ends = [T.towerFloorTime(0), T.towerFloorTime(0.999999)];
  out.words = [T.towerTimeWords(120), T.towerTimeWords(60), T.towerTimeWords(75), T.towerTimeWords(45)];
  // A climb: each floor's time is said with the floor, and is the clock.
  const said = []; const origSpeak = g.tts.speak.bind(g.tts);
  g.tts.speak = (t, o) => { said.push(t); return origSpeak(t, o); };
  const frames = (s) => { for (let i = 0; i < Math.round(s * 30); i++) g.frame(1 / 30); };
  g.startTower();
  const secsOf = (line) => { const m = /^Floor \d+ of \d+\. (?:(\d+) seconds|(\d+) minutes)\.$/.exec(line || ''); return m ? (m[1] ? +m[1] : 60 * +m[2]) : null; };
  out.first = { line: said[1], said: secsOf(said[1]), clock: g.timeLeft, opener: said[0] };
  // It runs while the rival stands...
  const e = g.towerEnemy; e.x = 30; e.y = 30; g.playerPos = [-30, -30]; e.notice = 99;
  const c0 = g.timeLeft; frames(2);
  out.runs = +(c0 - g.timeLeft).toFixed(2);
  // ... is in the report and on T ...
  said.length = 0; g.input('enter'); out.report = said[0]; out.reportClock = Math.trunc(g.timeLeft);
  said.length = 0; g.input('clock'); out.t = said[0];
  // ... not while paused ...
  g.input('pause'); const c1 = g.timeLeft; frames(1); out.pausedHeld = g.timeLeft === c1; g.input('pause');
  // ... and stops when the rival is destroyed and the stairs appear.
  g.towerItems = 50; g._face(Math.atan2(e.x - g.playerPos[0], -(e.y - g.playerPos[1])), true);
  for (let i = 0; i < 40 && g.towerEnemy; i++) g.input('space');
  const c2 = g.timeLeft; frames(3);
  out.stairs = { active: g.towerStairsActive, held: g.timeLeft === c2, left: c2 };
  // Up the stairs: the clock waits during the climb, and the new floor has its own time, whatever was left.
  const times = [];
  for (let n = 0; n < 12; n++) {
    g.timeLeft = n % 2 ? 3 : 119;          // what was left of the floor below: nearly nothing, or nearly all
    g.towerEnemy = null; g.towerStairsActive = true; g.towerStairsPos = [...g.playerPos];
    said.length = 0;
    g.frame(1 / 30);                        // onto the stairs
    const during = g.timeLeft; frames(0.3); const waited = g.climbHold > 0 && g.timeLeft === during;
    for (let i = 0; i < 200 && g.climbHold > 0; i++) g.frame(1 / 30);
    const line = said.find((t) => /^Floor /.test(t));
    times.push({ line, said: secsOf(line), clock: Math.round(g.timeLeft), waited, left: n % 2 ? 3 : 119 });
    g.towerEnemy.notice = 99;
  }
  out.times = times;
  // The first call on the way down is never within ten seconds of the floor's own announcement.
  out.firstCalls = [];
  for (let i = 0; i < 300; i++) { const secs = g._towerStartClock(); out.firstCalls.push([secs, g.nextAnnounceTime, g.thirtySecAnnounced, g.lastBeepSecond]); }
  // The calls on the way down, and the beeps of the last fifteen seconds.
  g.towerEnemy.x = 30; g.towerEnemy.y = 30; g.playerPos = [-30, -30]; g.towerEnemy.notice = 9999; g.towerEnemy.items = 0;
  g.timeLeft = 120; g.thirtySecAnnounced = false; g.nextAnnounceTime = 90; g.lastBeepSecond = -1;
  said.length = 0;
  const a = window.__el.audio; const origPlay = a.play.bind(a); let beeps = 0;
  a.play = (name, o) => { if (name === 'countdown') beeps += 1; return origPlay(name, o); };
  const level0 = g.level;
  for (let i = 0; i < 30 * 125 && g.state === 'tower'; i++) { if (g.towerEnemy) { g.towerEnemy.notice = 9999; g.towerEnemy.items = 0; } g.frame(1 / 30); }
  a.play = origPlay;
  out.calls = said.filter((t) => /left\.$/.test(t));
  out.beeps = beeps;
  out.over = { state: g.state, hp: g.towerHp, time: g.timeLeft, level: g.level, level0, text: document.getElementById('said').textContent,
    loops: [...a.live].filter((v) => v.loop && !v.stopped).map((v) => v.name) };
  g.tts.speak = origSpeak;
  g.input('enter');
  // Out of health with time left: Game Over, not Time up.
  g.startTower(); g.towerHp = 1; g.towerHitCooldown = 0;
  g.towerProjectiles.push(new T.TowerProjectile(g.playerPos[0] + 1, g.playerPos[1], [...g.playerPos], 5));
  for (let i = 0; i < 60 && g.state === 'tower'; i++) g.frame(1 / 30);
  out.dead = { state: g.state, time: g.timeLeft > 0, text: document.getElementById('said').textContent };
  g.input('enter');
  // A Chaos tower floor: no clock of its own (the chaos clock runs; nothing is said; no floor time is drawn).
  g.startChaos();
  g.state = 'tower'; g.timeLeft = 222; said.length = 0;
  g.tts.speak = (t, o) => { said.push(t); return origSpeak(t, o); };
  g._chaosSetupTower();
  out.chaos = { time: g.timeLeft, said: said.slice(), race: +(g.towerEnemy.speed * g.towerEnemy.lunge).toFixed(3), notice: g.towerEnemy.notice, runs: g._towerClockRuns() };
  g.towerNumber = 9; g._setupTowerFloor();
  const ce = g.towerEnemy; const cs = ce.speed; for (let i = 0; i < 9; i++) ce.registerPlayerPickup();
  out.chaosDeep = { race: +(ce.speed * ce.lunge).toFixed(3), notice: ce.notice, boosted: +(ce.speed / cs).toFixed(4), time: g.timeLeft };
  g.tts.speak = origSpeak;
  g._toMenu();
  // The board: reset for every player, the score only.
  out.board = { mark: S.BOARD_RESETS.tower, scoreOnly: S.BOARD_RESETS_SCORE_ONLY.has('tower'),
    stale: S.staleBoards({ boardResets: { abyss: S.BOARD_RESETS.abyss, edge: S.BOARD_RESETS.edge, volcanic: S.BOARD_RESETS.volcanic, standard: S.BOARD_RESETS.standard, chaos: S.BOARD_RESETS.chaos } }) };
  const sc = { tower: 40, battle: 9, island: 300 }; const st = { time: { tower: 900, battle: 100 }, runs: { tower: 5, battle: 4 } };
  S.clearBoards(sc, st, out.board.stale);
  out.board.after = [sc.tower, sc.battle, sc.island, st.time.tower, st.runs.tower, st.time.battle];
  return out;
});
check(JSON.stringify(clock.range) === '[45,120,5]' && clock.seen.length === 16 && clock.seen[0] === 45 && clock.seen[15] === 120 && clock.seen.every((v) => v % 5 === 0) && clock.ends.join() === '45,120',
  `a floor's time is drawn from 45 seconds to 2 minutes, in steps of 5: ${clock.seen.join(', ')}`);
check(clock.words.join(' / ') === '2 minutes / 60 seconds / 75 seconds / 45 seconds', `and said as: ${clock.words.join(' / ')}`);
check(clock.first.opener === 'Tower Mode.' && clock.first.said !== null && clock.first.said === clock.first.clock && clock.first.said >= 45 && clock.first.said <= 120,
  `the first floor is announced with its time, and that is the clock: "${clock.first.line}" (${clock.first.clock} s)`);
check(near(clock.runs, 2.0, 0.05), `the clock runs while the rival stands (${clock.runs} s in 2)`);
check(new RegExp(`^Floor 1 of \\d+, 100 health, 2 items, 1 to go\\. Clock ${clock.reportClock} seconds?\\. Facing `).test(clock.report) && /^\d+ seconds? remaining\.$/.test(clock.t), `the double tap and T say it: "${clock.report}" / "${clock.t}"`);
check(clock.pausedHeld, 'it waits while the game is paused');
check(clock.stairs.active && clock.stairs.held, `it stops when the rival is destroyed and the stairs appear (${clock.stairs.left.toFixed(1)} s left, three seconds on)`);
check(clock.times.every((t) => t.said !== null && t.said === t.clock && t.said >= 45 && t.said <= 120 && t.waited),
  `every floor after it is announced with a time of its own, which is the clock, and the clock waits during the climb: ${clock.times.map((t) => t.said).join(', ')}`);
check(new Set(clock.times.map((t) => t.said)).size >= 4 && clock.times.filter((t) => t.left === 3).every((t) => t.clock >= 45) && clock.times.filter((t) => t.left === 119).some((t) => t.clock < 119),
  'the time is random, and what was left of the floor below is dropped, much or little');
check(clock.firstCalls.every(([secs, next, thirty, beep]) => next % 30 === 0 && next <= secs - 10 && next > secs - 40 && thirty === false && beep === -1)
  && clock.firstCalls.some(([secs, next]) => secs === 95 && next === 60) && clock.firstCalls.some(([secs, next]) => secs === 120 && next === 90),
  'a floor\'s first call is at least ten seconds after its announcement (95 seconds: "1 minute left" is the first; 2 minutes: "90 seconds left")');
check(clock.calls.join(' / ') === '90 seconds left. / 1 minute left. / 30 seconds left.' && clock.beeps === 15, `on a floor of two minutes the voice calls ${clock.calls.join(' / ')} and the last fifteen seconds beep (${clock.beeps})`);
check(clock.over.state === 'game_over' && clock.over.hp > 0 && clock.over.time <= 0 && clock.over.level === clock.over.level0 && /^Time up\. You climbed \d+ floors?\. /.test(clock.over.text) && clock.over.loops.length === 0,
  `when the clock runs out with the rival standing the climb is over: "${clock.over.text.slice(0, 60)}"; nothing left looping (${clock.over.loops.join(', ')})`);
check(clock.dead.state === 'game_over' && clock.dead.time && /^Game Over\. You climbed 0 floors\. /.test(clock.dead.text), `out of health with time left is Game Over, not Time up: "${clock.dead.text.slice(0, 50)}"`);
check(clock.chaos.time === 222 && clock.chaos.said.length === 0 && clock.chaos.runs === false && near(clock.chaos.race, 6.0) && near(clock.chaos.notice, 1.5),
  `a Chaos tower floor has no clock of its own and says nothing; its rival is the same (${JSON.stringify(clock.chaos)})`);
check(near(clock.chaosDeep.race, 6.0) && near(clock.chaosDeep.notice, 1.0) && near(clock.chaosDeep.boosted, 1, 0.0001) && clock.chaosDeep.time === 222,
  `deep in Chaos's climb: the rival still races at 6 after five items taken, behind a head start of a second (${JSON.stringify(clock.chaosDeep)})`);
check(clock.board.mark === Date.UTC(2026, 10, 29, 23, 0, 0) && clock.board.scoreOnly && clock.board.stale.join() === 'tower' && clock.board.after.join() === '0,9,300,900,5,100',
  `the Tower board is reset for every player: its score to 0, its play time and runs and every other board kept (${clock.board.after.join(', ')})`);

check(errors.length === 0, `no page errors: ${errors.join(' | ')}`);

await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
