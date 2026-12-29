// Web 8.4.38 (Russell, 7 December 2026): Ultimate Mode's final round against the wizard when the run's
// ten minutes are up (his open arena, 20 hits in 90 seconds, Ultimate's laser and ammo, rides every 3 to 6
// seconds, bolt 25 and ride 15 health, 25 points a hit and 500 for beating him, both times the multiplier),
// never in Chaos; and Wizard Mode's doubled hits from round 2.
//   node --import ./tests/github-stub.mjs tests/web8438.mjs http://localhost:8765

import { chromium } from 'playwright';
import { wzHits } from '../js/modes/cursedpark.js';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

check(wzHits(0) === 8 && wzHits(1) === 22 && wzHits(2) === 28 && wzHits(8) === 46 && wzHits(19) === 64, `Wizard Mode: round 1 stays 8 hits, then twice as many (${[0, 1, 2, 8, 19].map(wzHits).join(', ')})`);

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
await page.evaluate(() => { window.__el.game.utOnly = ['labyrinth', 'island', 'tower', 'battle', 'event']; });   // (9.0.0: this test is of the old five kinds of area; tests/web900.mjs is of the new nine)

// To the final round: a run, its clock nearly out, played on to zero.
const toFinal = () => page.evaluate(async () => {
  const g = window.__el.game;
  if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); }
  g.menuIndex = g._menuGoto('ultimate'); g.input('enter');
  const u = g.ut; u.elapsed = 898; u.worlds = 4; u.hp = 100; u.ammo = 12; u.points = 300;
  const said = window.__said = [];
  const speak = g.tts.speak.bind(g.tts); g.tts.speak = (t, o) => { if (t) said.push(t); return speak(t, o); };
  for (let i = 0; i < 30 * 5 && g.state === 'ultimate'; i++) { if (g.ut) g.ut.safe = 1; g.frame(1 / 30); }
  const cp = g.cp;
  const opening = cp && cp.speaker ? cp.speaker.ln.id : '';
  // His opening line: waited out.
  for (let i = 0; i < 200 && cp && cp.speaker; i++) { g.frame(1 / 30); await new Promise((r) => setTimeout(r, 10)); }
  for (let i = 0; i < 3; i++) g.frame(1 / 30);
  const f = cp && cp.fight;
  return { state: g.state, ult: !!(cp && cp.ult), shots: cp && cp.shots, ammo: u.ammo, need: f && f.need, speed: f && f.speed, range: f && f.distractRange,
    started: !!f && !f.starting, spatial: window.__el.audio.spatial, clock: !!(u.final && 't' in u.final), mult: u.final && u.final.mult, place: u.place, opening };
});

const a = await toFinal();
check(a.state === 'wizard' && a.ult && a.place === 'final', 'at fifteen minutes (9.0.0; ten until then) the world fades away and the wizard\'s final round begins in his arena');
check(a.shots === 15 && a.ammo === 15, `with the run's own ammo, filled up to fifteen (10.0.11) (${a.shots} shots)`);
check(a.need === 60 && a.speed === 5.25 && JSON.stringify(a.range) === '[10,10]', `(10.2.0) 60 hits, his top speed, (9.0.5) a ride every ten seconds: ${a.need}, ${a.speed}, ${JSON.stringify(a.range)}`);
check(a.started && !a.spatial && !a.clock && a.mult === 1.4, `(8.4.39) no clock in his fight; the multiplier as earned (×${a.mult})`);
check(/^wizard\.duel\.ultimate\.[1-7]$/.test(a.opening), '(8.4.39) he greets you with one of his seven World Survival lines: ' + a.opening);

const fight = await page.evaluate(async () => {
  const g = window.__el.game; const cp = g.cp; const u = g.ut; const f = cp.fight; const out = {};
  // A laser shot: Ultimate's own sound and ammo.
  const played = []; const a = window.__el.audio; const play = a.play.bind(a); a.play = (n, o) => { played.push(n); return play(n, o); };
  f.distractIn = 1e9;     // (no ride comes during these checks)
  g._cpFire();
  out.laser = played.includes('laser') && cp.shots === 14 && u.ammo === 14;
  // Five hits: 25 points each, times the multiplier.
  const p0 = u.points; const h0 = u.final.hits;     // (the laser shot above may have hit him too)
  for (let i = 0; i < 5; i++) { f.hidden = 0; f.cast = null; g._cpWizardHit(); }
  out.points = u.points - p0; out.hits = u.final.hits - h0; out.total = u.final.hits;
  // His bolt, then a ride.
  cp.grace = 0; g._cpHurt(null); out.afterBolt = u.hp;
  cp.grace = 0; g._cpHurt({ kind: 'duck' }); out.afterRide = u.hp;
  // A cartridge once you have no shots (10.2.0; from two until then): Ultimate's three to six shots.
  cp.shots = 1; u.ammo = 1; cp.carts = []; g._cpUpdateCarts(); out.none = !cp.carts.length; cp.shots = 0; for (const c of cp.carts) if (c.voice) c.voice.stop(); cp.carts = []; g._cpUpdateCarts();
  cp.shots = 1; out.cart = out.none && cp.carts.length === 1 && cp.carts[0].shots >= 3 && cp.carts[0].shots <= 6;
  // Enter's report and the status line.
  g._cpReport(); out.report = window.__said[window.__said.length - 1] || '';
  out.status = g._statusLine();
  // (8.4.39) No clock: two minutes on, the fight is still on, with nothing said of time and no beeps.
  const beeps = []; a.play = (n, o) => { if (n === 'countdown') beeps.push(n); return play(n, o); };
  window.__said.length = 0;
  for (let i = 0; i < 30 * 120 && g.state === 'wizard'; i++) { cp.grace = 1; f.distractIn = 1e9; g.frame(1 / 30); }
  a.play = play;
  out.saidLeft = window.__said.filter((t) => /left\.$/.test(t));
  out.beeps = beeps.length;
  out.stillOn = g.state === 'wizard';
  // His taunts in this round: never the one about lives.
  { const said = []; const orig = g._cpWizardSay.bind(g); g._cpWizardSay = (type, o) => { said.push([type, o && o.n]); return null; };
    for (let i = 0; i < 60; i++) { u.hp = 100; cp.speaker = null; cp.grace = 0; g._utFinalHurt('ride'); }
    g._cpWizardSay = orig; out.taunts = said; }
  u.hp = 1; cp.grace = 0; g._cpHurt(null);
  out.state = g.state;
  out.over = window.__said.find((t) => /^The wizard has won\./.test(t)) || '';
  out.board = JSON.parse(localStorage.getItem('endless-labyrinth-web')).scores.ultimate || 0;
  out.score = u.points;
  return out;
});
check(fight.laser, 'the laser fires with World Survival\'s sound and spends the run\'s ammo');
check(fight.hits === 5 && fight.points === 5 * Math.round(40 * 1.4), `(10.2.0) every hit is worth 40 points times the multiplier (${fight.points} for five)`);
check(fight.afterBolt === 75 && fight.afterRide === 60, `his bolt costs 25 health, a ride 15 (${fight.afterBolt}, ${fight.afterRide})`);
check(fight.cart, '(10.2.0) with no shots left, and only then, a cartridge of three to six shots appears');
check(new RegExp(`^The wizard\\. Stage 1\\. ${60 - fight.total} hits to go\\. 60 health\\. 1 shot\\. \\d+ points\\. Facing`).test(fight.report), 'the report: ' + fight.report);
check(/^World Survival Mode\. The wizard\./.test(fight.status), 'the status line: ' + fight.status);
check(fight.stillOn && fight.saidLeft.length === 0 && fight.beeps === 0, `(8.4.39) no clock: two minutes on the fight goes on, with no time said (${fight.saidLeft.length}) and no beeps (${fight.beeps})`);
check(fight.taunts.length >= 8 && fight.taunts.every(([t, n]) => t === 'taunt' && n !== 2), `(8.4.39) he taunts now and then (${fight.taunts.length} of 60 hits), never about lives`);
check(fight.state === 'game_over' && new RegExp(`^The wizard has won\\. ${fight.total} of 60 hits\\. You scored \\d+ points, survived 15 minutes`).test(fight.over), 'health gone: ' + fight.over.slice(0, 120));
check(fight.board === fight.score, `the score is on the World Survival board (${fight.board})`);

// (8.4.41) His rides grow with the fight: one at once at first, then one more each minute, up to five kinds.
await toFinal();
const rides = await page.evaluate(() => {
  const g = window.__el.game; const cp = g.cp; const f = cp.fight; const out = [];
  const count = () => g._cpAlive().filter((r) => r.distract).length;
  for (const minute of [0, 1, 2, 6]) {
    f.time = minute * 60 + 1;
    for (let i = 0; i < 30 * 40; i++) { cp.grace = 1; f.cast = null; f.castIn = 99; for (const r of cp.rides) { r.t = 0; r.pos = [60, 60]; } g._cpUpdateFight(1 / 30); f.time = minute * 60 + 1; }
    out.push(count());
  }
  const kinds = new Set(g._cpAlive().filter((r) => r.distract).map((r) => r.kind)).size;
  return { out, kinds };
});
check(JSON.stringify(rides.out) === '[1,1,1,1]', `(10.0.11) his rides: one at a time, however long the fight goes on: ${JSON.stringify(rides.out)}`);

// Beating him.
await toFinal();
const win = await page.evaluate(async () => {
  const g = window.__el.game; const cp = g.cp; const u = g.ut; const f = cp.fight;
  const p0 = u.points;
  for (let i = 0; i < 120 && !f.down; i++) { f.hidden = 0; f.cast = null; g._cpWizardHit(); }
  for (let i = 0; i < 30 * 4 && g.state === 'wizard'; i++) g.frame(1 / 30);
  return { state: g.state, gained: u.points - p0, over: window.__said.find((t) => /^You defeated the wizard!/.test(t)) || '' };
});
check(win.state === 'game_over' && win.gained === Math.round((60 * 40 + 600) * 1.4) && /^You defeated the wizard! You scored/.test(win.over), `beating him: 600 times the multiplier on top of the hits (${win.gained}), and the run ends in triumph`);

// Losing to him.
await toFinal();
const lose = await page.evaluate(async () => {
  const g = window.__el.game; const cp = g.cp; const u = g.ut;
  u.hp = 20; cp.grace = 0; g._cpHurt(null);
  return { state: g.state, over: window.__said.find((t) => /^The wizard has won\./.test(t)) || '' };
});
check(lose.state === 'game_over' && /^The wizard has won\. 0 of 60 hits\. You scored/.test(lose.over), 'his bolt takes your last health: ' + lose.over.slice(0, 80));

// (8.4.40) Ultimate 2.5 times harder by ten minutes: chasers at once 3 to 7, speed up to 60%; Chaos unchanged.
const harder = await page.evaluate(() => {
  const g = window.__el.game;
  if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); }
  g.utNoClock = true;
  g.menuIndex = g._menuGoto('ultimate'); g.input('enter');
  const u = g.ut; u.speedBonus = 1;
  const at = (t, chaos) => { u.elapsed = t; u.chaos = chaos; return chaos ? [g._utChasersAtOnce(), +g._utSpeedMul().toFixed(3)] : [g._utChasersAtOnce(), +g._utSpeedMul().toFixed(3), g._utThrowerHits()]; };
  const out = { ult: [45, 270, 450, 900].map((t) => at(t, false)), chaos: [60, 600, 900].map((t) => at(t, true)) };     // (9.0.0: World Survival Mode's danger is stretched over fifteen minutes; a Chaos world reads the time as it is)
  out.chaosChaser = [60, 120, 360, 600, 900].map((s2) => { u.elapsed = s2; return +g._utChaserSpeed().toFixed(2); }); out.chaosHit = [120, 570, 900].map((s2) => { u.elapsed = s2; return g._utDamage(); });
  u.chaos = false; u.speedBonus = 9; out.cap = +g._utSpeedMul().toFixed(3); out.fastest = g._utChaserSpeed(); u.speedBonus = 1;
  { const ar = u.world.areas.find((x) => x.kind === 'battle' || x.kind === 'island') || u.world.areas[0]; const rnd = Math.random; Math.random = () => 0;
    out.chasers = [45, 420, 660, 780, 900].map((s2) => { u.elapsed = s2; Math.random = rnd; const e = g._utSpawnEnemy({ ...ar, kind: 'battle' }); u.respawn.clear(); Math.random = () => 0; g._utKillEnemy(e); const w = Math.floor([...u.respawn.values()][0][0]); return [s2, +e.speed.toFixed(1), w]; }); Math.random = rnd; }
  g.utNoClock = false; g._stopRunSounds(); g.runId += 1; g.state = 'menu';
  return out;
});
check(JSON.stringify(harder.ult) === JSON.stringify([[2, 1, 1], [2, 1.164, 2], [3, 1.398, 3], [3, 1.75, 4]]) && harder.cap === 2.1 && JSON.stringify(harder.chasers) === JSON.stringify([[45, 3.2, 8], [420, 3.8, 7], [660, 4.4, 6], [780, 4.5, 6], [900, 4.5, 6]]) && harder.fastest === 4.8 && harder.chaosChaser.join() === '3.2,3.2,3.69,4.23,4.5' && harder.chaosHit.join() === '5,21,25', `(11.5.0) World Survival climbs to twelve minutes, then is level: chasers at once, a thrower's speed and hits at 45, 270, 450 and 900 seconds ${JSON.stringify(harder.ult)}; a chaser's units a second, and the soonest one is replaced ${JSON.stringify(harder.chasers)}, never above ${harder.fastest}; (11.3.0) in a Chaos world ${harder.chaosChaser}, a hit costing ${harder.chaosHit}`);
check(JSON.stringify(harder.chaos) === JSON.stringify([[2, 1], [3, 1.594], [3, 1.75]]), `(11.5.0) Chaos's worlds the same, at their hardest at twelve, three chasers at once at the most, and stay there: ${JSON.stringify(harder.chaos)}`);

// Never in Chaos: a world stage has no run clock of its own.
const chaos = await page.evaluate(() => {
  const g = window.__el.game;
  if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); }
  g.menuIndex = g._menuGoto('ultimate'); g.input('enter');
  const u = g.ut; u.chaos = true; u.elapsed = 700; u.hp = 1e6;
  g._advanceTimer = () => false;
  for (let i = 0; i < 30; i++) { u.safe = 1; g.updateUltimateMode(1 / 30); }
  const out = { state: g.state, final: !!u.final };
  u.chaos = false; g._stopRunSounds(); g.runId += 1; g.state = 'menu';
  return out;
});
check(chaos.state === 'ultimate' && !chaos.final, 'a Chaos world never brings the wizard\'s final round');

const real = errors.filter((e) => !/github|CORS|Failed to fetch/i.test(e));
check(real.length === 0, 'no page errors' + (real.length ? ': ' + real.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
