// Web 10.0.15 (23 December 2026, Russell): Chaos's time credits are 5, 10 and 15 seconds, the 10 the common one, and its clock runs
// on when an exit is open; it waits only while somebody speaks or when there is nothing you can do.
// Run with the site served (python3 -m http.server 8765):
//   node --import ./tests/github-stub.mjs tests/web1015.mjs http://localhost:8765
import { chromium } from 'playwright';
const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const C = await import('../js/modes/chaos-credits.js');
const n = {}; for (let i = 0; i < 40000; i++) { const v = C.pickChaosCredit(Math.random()); n[v] = (n[v] || 0) + 1; }
check(Object.keys(n).join() === '40,50,60' && Math.abs(n[50] / 40000 - 0.5) < 0.02 && Math.abs(n[40] / 40000 - 0.25) < 0.02, `(10.0.17) credits of 40, 50 and 60, half of them 50: ${JSON.stringify(n)}`);
check(new Set([40, 50, 60].map((v) => C.CHAOS_CREDIT_BEACON[v])).size === 3 && new Set([40, 50, 60].map((v) => C.chaosCreditCoins(v))).size === 3, 'three beacons, and one, two or three coins, as before');
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 90000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
const r = await page.evaluate(async () => {
  const g = window.__el.game; const sleep = (ms) => new Promise((x) => setTimeout(x, ms)); const out = { exits: {}, waits: {} };
  g.scores.settings.turnTold = true; window.__elCredits = true;
  const level = async (kind) => { if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g._toMenu(''); } g.startChaos(); await sleep(60); g.chaosPreview = null; g._chaosClearEverything(); g.chaosPlayed = 0; g.chaosNext = kind; g._setupChaosLevel(); g.timeLeft = 200; g.towerHp = 1e6; await sleep(150); };
  // Two seconds of play, and what the clock lost. (The page's own frames are left out.)
  const raf = window.requestAnimationFrame; void raf;
  const run = (s = 2) => { const st = g.state; const t = g.timeLeft; let k = 0; for (; k < s * 30 && g.state === st; k++) g.frame(1 / 30); return +((t - g.timeLeft) / (k / 30)).toFixed(2); };
  const exits = {
    battle: () => { g.obstacles = []; g.battleExitActive = true; g.exitPos = [30, 30]; g.enemiesToSpawn = 0; },
    tower: () => { g.towerStairsActive = true; if (g.towerEnemy) g.towerEnemy.notice = 1e9; },
    findvoice: () => g._fvOpenExit ? g._fvOpenExit() : null, abyss: () => g._abOpenExit ? g._abOpenExit() : null, park: () => g._pkOpenExit ? g._pkOpenExit() : null,
    monastery: () => { g._mkQuiet(g.mk.key); g.mk.key = null; g._mkOpenExit(); }, cursed: () => { g.cp.exit = { pos: [30, 30], voice: null }; }, wizard: () => { g.cp.speaker = null; g.cp.exit = { pos: [30, 30], voice: null }; },
    drive: () => { g.chaosDriveExitSeen = true; g.driveThings = []; }, museum: () => { g._muStoryTalking = () => false; g.mu.door = { pos: [0, -30], voice: null, t: 0 }; },
  };
  for (const [k, open] of Object.entries(exits)) { try { await level(k); g.timeCredit = null; g.chaosCreditsLeft = 0; g._chaosCreditGone && g._chaosCreditGone(); open(); out.exits[k] = [g._chaosExitOpen(), run(0.7)]; } catch (e) { out.exits[k] = ['error ' + e.message, 0]; } }
  // A battle with nothing after you.
  await level('battle'); g.obstacles = []; const t0 = g.timeLeft; g.obstacles = []; const spawn = g._battleClockWaits(); g.frame(1 / 30); out.between = [spawn, +(t0 - g.timeLeft).toFixed(3)];
  // And in Battle Mode it waits, as ever.
  g._stopRunSounds(); g.runId += 1; g._toMenu(''); g.startGame('battle'); g.inWaveBreak = false; g.obstacles = []; out.battleMode = g._battleClockWaits();
  // Between levels, and an island's elevator.
  await level('standard'); g.nextLevel(); const t1 = g.timeLeft; if (g.state === 'chaos_gap') g.frame(1 / 60); out.waits.gap = +(t1 - g.timeLeft).toFixed(3);
  await level('island'); g.islandRide = g.islandRide || null; const upd = g._islandUpdateRide; g._islandUpdateRide = () => {}; g.islandRide = { t: 0 }; const t2 = g.timeLeft; g.updateIslandMode(1 / 30); out.waits.elevator = +(t2 - g.timeLeft).toFixed(3); g._islandUpdateRide = upd; g.islandRide = null;
  // A character speaking in a museum.
  await level('museum'); const talk = g._muStoryTalking; g._muStoryTalking = () => true; const t3 = g.timeLeft; g.updateMuseum(1 / 30); out.waits.story = +(t3 - g.timeLeft).toFixed(3); g._muStoryTalking = talk;
  // A credit taken at an open exit: its seconds, less the time it took.
  await level('monastery'); g._mkQuiet(g.mk.key); g.mk.key = null; g._mkOpenExit(); g.mk.exit.pos = [33, 33]; const c = g.chaosCredit; if (c) { const b = g.timeLeft; for (let i = 0; i < 60; i++) g.frame(1 / 30); g.playerPos = [c.x, c.y]; g.frame(1 / 30); out.credit = [c.value, +(g.timeLeft - b).toFixed(2)]; }
  // World Survival: health credits, no potions, and the turning ticks ring where you stand.
  g._stopRunSounds(); g.runId += 1; g._toMenu(''); g.startUltimate(); g.utNoClock = true; await sleep(300); const u = g.ut; const a = window.__el.audio;
  out.ws = { said: [], hp: [], points: 0 }; const speak = g.tts.speak.bind(g.tts); g.tts.speak = (t, o) => { out.ws.said.push(t); return speak(t, o); };
  for (const v of [5, 10, 15]) { const p = { kind: 'health', area: u.area, value: v, pos: [0, 0], voice: null }; u.pickups.push(p); u.hp = 95; const p0 = u.points; g._utTakePickup(p); out.ws.hp.push(u.hp - 95); out.ws.points += u.points - p0; }
  u.hp = 10; for (let i = 0; i < 30; i++) { u.hp = 10; g.frame(1 / 30); } out.ws.potions = u.pickups.filter((p) => p.kind === 'potion').length; out.ws.say = ['5 health.', '10 health.', '15 health.', '10 health, 12 steps.'].every((x) => window.__el.speech.bella.canSay(x));
  const play = a.play.bind(a); let tick = null; a.play = (nm, o) => { const v = play(nm, o); if (/^ut_(tick|click)/.test(nm)) tick = v; return v; };
  g._utTick(1); await sleep(80); const taps = tick && tick.wet ? [...tick.wet.taps.values()].filter((t) => t.want > 0.05).map((t) => t.bus.room) : []; out.ws.tick = [u.area.room, taps.join(), !!(tick && tick.direct)];
  g.utNoClock = false; g._stopRunSounds(); g.runId += 1; g._toMenu('');
  // Tower Mode: a health credit on every won floor. Chaos's towers: none.
  out.tower = { n: 0, vals: {}, chaos: null };
  for (let i = 0; i < 40; i++) { g.startTower(); g.towerStairsActive = false; g._towerSpawnStairs(); if (g.towerCredit) { out.tower.n += 1; out.tower.vals[g.towerCredit.value] = g.towerCredit.channel && g.towerCredit.channel.name; } if (i === 39) { g.towerHp = 95; const v = g.towerCredit.value; out.ws.said.length = 0; g.towerCredit.x = g.playerPos[0]; g.towerCredit.y = g.playerPos[1] + 1; g.towerProjectiles = []; g.updateTowerMode(1 / 30); out.tower.took = [g.towerHp - 95 - v, g.towerCredit, out.ws.said.join()]; } g._stopRunSounds(); g.runId += 1; g._toMenu(''); }
  await level('tower'); g._towerSpawnStairs(); out.tower.chaos = g.towerCredit;
  // The Water Park's turning ticks ring in its hall.
  g._stopRunSounds(); g.runId += 1; g._toMenu(''); g.startPark(); await sleep(300); tick = null; g._turnQuick(1); for (let i = 0; i < 15; i++) { g.frame(1 / 30); await sleep(5); } out.park = tick && tick.wet && tick.wet.conv ? tick.wet.conv.key : null;
  g._stopRunSounds(); g.runId += 1; g._toMenu(''); return out;
});
for (const [k, [open, lost]] of Object.entries(r.exits)) check(open === true && Math.abs(lost - 1) < 0.08, `${k}: the exit is open and the clock runs on (${open}, ${lost} s a second)`);
check(r.between[0] === false && r.between[1] > 0.02, `a Chaos battle with nothing after you: the clock runs (${r.between})`);
check(r.battleMode === true, 'Battle Mode itself: it waits, as before');
check(Object.values(r.waits).every((v) => v === 0), `it waits between levels, in an elevator and while a character speaks: ${JSON.stringify(r.waits)}`);
check(r.credit && [40, 50, 60].includes(r.credit[0]) && r.credit[1] < r.credit[0] - 1.5, `a credit fetched with the exit open costs the time it takes (${r.credit})`);
check(r.ws.hp.join() === '5,10,15' && r.ws.points === 0 && r.ws.potions === 0 && r.ws.say, `World Survival: health credits give 5, 10 and 15 and no points; no potion with 10 health left (${JSON.stringify(r.ws)})`);
check(r.ws.tick[1].split(',').includes(r.ws.tick[0]), `a turning tick rings in the place you stand in (${r.ws.tick})`);
check(r.tower.n === 40 && Object.keys(r.tower.vals).join() === '5,10,15' && new Set(Object.values(r.tower.vals)).size === 3, `Tower Mode: a credit on every won floor (${JSON.stringify(r.tower.vals)})`);
check(r.tower.took[0] === 0 && !r.tower.took[1] && /health\./.test(r.tower.took[2]), `taken: its health on top, and said (${r.tower.took})`);
check(!r.tower.chaos, 'none in a Chaos tower');
check(/^hall/.test(r.park || ''), `the Water Park's turning ticks ring in its hall (${r.park})`);
check(errors.length === 0, 'no errors: ' + errors.slice(0, 2).join(' | '));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
