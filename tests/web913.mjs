// Web 9.1.3 (Russell, 11 December 2026).
// 1. Ultimate Mode's cursed park: the diving pool's edge laps, as in The Cursed Park itself. ("The water
//    lapping is not playing": a looped recording of waves breaking stood in for it.) A water step sounds
//    every DIVE_LAP_EVERY seconds from the point of the edge nearest you; the loop is gone.
// 2. Events: after an event's description the game says the clock a run really has, where turning gives
//    15 percent more than the file's ("With turning, your clock is 3 minutes 27 seconds."), in the Events
//    menu and on the Events page. No event file is changed.
// 3. Help: a Lure stone flies the way you face.
//   node --import ./tests/github-stub.mjs tests/web913.mjs http://localhost:8765
// It cannot hear: how the lapping sounds is for a person with headphones.

import { chromium } from 'playwright';
import fs from 'fs';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

// ---------------------------------------------------------------- the clock told, in Node alone
const clock = await import('../js/modes/events/clock.js');
const engineSrc = fs.readFileSync(new URL('../js/modes/events/engine.js', import.meta.url), 'utf8');
const turnTime = Number(/EVENT_TURN_TIME\s*=\s*([0-9.]+)/.exec(engineSrc)[1]);
const fixed = /EVENT_FIXED_MISSIONS\s*=\s*\[([^\]]*)\]/.exec(engineSrc)[1].match(/'([a-z_]+)'/g).map((s) => s.slice(1, -1));
check(clock.TOLD_TURN_TIME === turnTime && clock.TOLD_FIXED_MISSIONS.join() === fixed.join(), `the clock told uses the engine's own numbers (${turnTime}; ${fixed})`);
const ev = (mission, seconds, on = true) => ({ mission, time_limit_seconds: seconds, clock: { on } });
// (9.1.4: the line itself is gone; every description states the real clock. The clock's own numbers are still checked.)
check(clock.clockLine(ev('smash', 180)) === '' && clock.clockWords(clock.realClock(ev('smash', 180))) === '3 minutes 27 seconds', 'Shattered Heaven, three minutes in its file: a run has 3 minutes 27 seconds; no line is added (9.1.4)');
check(clock.clockWords(clock.realClock(ev('collect', 120))) === '2 minutes 18 seconds', 'two minutes in the file is 2 minutes 18 seconds');
check(clock.clockWords(clock.realClock(ev('smash', 150))) === '2 minutes 53 seconds', 'two and a half minutes is 2 minutes 53 seconds (172.5 rounds up, as the run\'s clock does)');
check(clock.realClock(ev('smash', 150)) === Math.round(150 * turnTime), 'the seconds told are the seconds the run starts with');
check(clock.clockLine(ev('survive', 120)) === '' && clock.clockLine(ev('reflex', 60)) === '' && clock.clockLine(ev('dance', 60)) === '', 'Survive, Reflex and Dance keep the file\'s clock: nothing is added');
check(clock.clockLine(ev('decoys', 0, false)) === '' && clock.clockLine(ev('collect', 120, false)) === '', 'an event with no clock: nothing is added');
check(clock.clockWords(60) === '1 minute' && clock.clockWords(61) === '1 minute 1 second' && clock.clockWords(45) === '45 seconds' && clock.clockWords(120) === '2 minutes', 'a clock in words');
const helpSrc = fs.readFileSync(new URL('../js/modes/events/help.js', import.meta.url), 'utf8');
check(/It flies a few steps the way you face/.test(helpSrc) && !/last stepped/.test(helpSrc), 'Help, Events Lure: the stone flies the way you face');

// ---------------------------------------------------------------- in the browser
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 180000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The Events menu's line for an event: its description, then the real clock, then when it ends.
let r = await page.evaluate(async () => {
  const g = window.__el.game;
  const schema = await import('./js/modes/events/schema.js');
  const iso = (from) => new Date(Date.now() + from * 1000).toISOString().replace(/\.\d+Z$/, 'Z');     // live now, whenever this runs
  const made = (changes, clockOn = true) => { const d = structuredClone(schema.DEFAULTS); Object.assign(d, { id: 'clock-test', name: 'Clock Test', description: 'You have three minutes.', start: iso(-86400), end: iso(30 * 86400) }, changes); d.clock.on = clockOn; if (!clockOn) d.item.total = 5; delete d.signature; const [e, errs] = schema.checkEvent(d); return errs && errs.length ? { errs } : e; };
  const out = {};
  try {
    const a = made({ mission: 'collect', time_limit_seconds: 180 });
    const b = made({ mission: 'collect', time_limit_seconds: 180 }, false);
    if (a.errs || b.errs) throw new Error('the test events did not pass the check: ' + JSON.stringify(a.errs || b.errs));
    out.live = g._eventLine(['event', a]);
    out.noClock = g._eventLine(['event', b]);
  } catch (e) { out.error = String(e); }
  return out;
});
check(!r.error && r.live && !/With turning/.test(r.live) && /^Clock Test\. You have three minutes\. Ends in /.test(r.live), `(9.1.4) the Events menu says the description alone, with no line added (${r.error || r.live})`);
check(!r.error && r.noClock && !/With turning/.test(r.noClock) && /^Clock Test\. You have three minutes\. Ends in /.test(r.noClock), `an event with its clock off: the line is as it was (${r.error || r.noClock})`);

// Ultimate Mode, a cursed park with one diving pool thirty units north of you.
await page.evaluate(async () => {
  const g = window.__el.game;
  const T = window.__t913 = { played: [], at: [] };
  T.areas = (await import('./js/modes/ultimate/areas.js')).AREAS;
  T.frames = (n, dt = 1 / 30) => { for (let i = 0; i < n && g.state === 'ultimate' && g.ut; i++) g.updateUltimateMode(dt); };
  T.put = (a, pos, face = null) => { const u = g.ut; g.playerPos = [...pos]; u.area = a; u.place = 'world'; u.sub = null; if (face !== null) g._utFace(face, true); g._utRefreshRooms(); g._utListenerMix(); };
  T.world = (kinds, { hp = 100000 } = {}) => { g.utKinds = kinds; g._utStopWorld(); g._utNewWorld(true); const u = g.ut; u.hp = hp; u.safe = 0; u.hitCooldown = 0; const a = u.world.areas.find((x) => x.kind === kinds[kinds.length - 1]); T.put(a, a.floorCells[Math.floor(a.floorCells.length / 2)].map((c) => c * 3)); return a; };
  const p1 = g._utPlay.bind(g); g._utPlay = (n, pos, opts, ...rest) => { T.played.push(n); T.at.push([n, pos ? [...pos] : null, opts && opts.volume, opts && opts.loops, opts && opts.send]); return p1(n, pos, opts, ...rest); };
  g.scores.settings.turnTold = true;
  g.menuIndex = g._menuGoto('ultimate');
  g.input('enter');
});
await sleep(500);
r = await page.evaluate(async () => {
  const g = window.__el.game; const T = window.__t913; const u = g.ut;
  const mod = await import('./js/modes/ultimate/areas/cursed.js');
  const cp = await import('./js/modes/cursedpark.js'); const pk = await import('./js/modes/park.js');
  const out = { same: [mod.DIVE_LAP_EVERY === cp.CP_LAP_EVERY, mod.CP_LAPS.join() === pk.PK_WADE.join(), mod.DIVE_LAP_GAIN, 'CP_LAP' in mod] };
  const a = T.world(['event', 'labyrinth', 'cursed']); const x = a.x;
  const p = [...g.playerPos];
  x.rides = [{ kind: 'dive', pos: [p[0], p[1] - 30], t: 0, stage: 'come', r: 0, bells: 0, voice: null, quack: 0, bounce: 0, lap: 0 }]; x.wakeIn = [];
  u.worldTime = 10; u.safe = 9; T.played.length = 0; T.at.length = 0;
  const ride = x.rides[0];
  // Four seconds of play, a thirtieth at a time.
  const laps = [];
  for (let i = 0; i < 120; i++) {
    const n0 = T.at.length; T.frames(1);
    for (const e of T.at.slice(n0)) if (mod.CP_LAPS.includes(e[0])) laps.push({ t: +((i + 1) / 30).toFixed(3), pos: e[1], vol: e[2], loop: e[3], send: e[4], reach: ride.r, d: Math.hypot(ride.pos[0] - p[0], ride.pos[1] - p[1]) });
  }
  out.laps = laps.length;
  out.gaps = laps.slice(1).map((l, i) => +(l.t - laps[i].t).toFixed(2));
  // Each lap sounds from the edge: on the line from the pool to you, as far from its middle as its water has spread.
  out.edge = laps.every((l) => Math.abs(l.pos[0] - p[0]) < 1e-6 && Math.abs((ride.pos[1] + Math.min(l.reach, l.d)) - l.pos[1]) < 0.6);
  out.closer = laps.length > 2 && laps[laps.length - 1].pos[1] > laps[0].pos[1];
  out.vols = [Math.min(...laps.map((l) => l.vol)), Math.max(...laps.map((l) => l.vol))];
  out.once = laps.every((l) => !l.loop) && laps.every((l) => l.send === mod.CURSED_SEND);
  out.loop = T.played.includes('island_09_waves_breaking') || T.played.includes('underwater') || (ride.lap !== undefined && typeof ride.lap !== 'number');
  out.board = T.played.includes(mod.CP_BOARD);
  // Shoot it: the ride is destroyed and nothing is left sounding of it; the next frames run clean.
  u.ammo = 20; g._utFace(0, true); const pts = u.points; g.input('space');
  out.shot = [x.rides.includes(ride), u.points - pts];
  T.frames(30);
  // A pool that reaches you: its water draws back and laps on.
  x.rides = [{ kind: 'dive', pos: [p[0], p[1] - 6], t: 0, stage: 'come', r: 5.9, bells: 0, voice: null, quack: 0, bounce: 0, lap: 0 }]; x.wakeIn = [];
  u.safe = 0; u.hitCooldown = 0; const hp = u.hp; const before = T.at.length;
  let drawn = null;
  for (let i = 0; i < 60; i++) { T.frames(1); if (drawn === null && u.hp < hp) drawn = x.rides[0] ? +x.rides[0].r.toFixed(2) : null; }
  out.hit = [hp - u.hp > 0, drawn, T.at.slice(before).filter((e) => mod.CP_LAPS.includes(e[0])).length];
  // Leave the park: the rides sleep, with no error from a loop that is no longer there.
  T.areas.cursed.left(g, a);
  out.asleep = x.rides.length === 0;
  return out;
});
check(r.same[0] && r.same[1] && r.same[2] === 0.9 && !r.same[3], `the lapping is The Cursed Park's: every 0.7 seconds, its water steps, at 0.9; the waves recording is no longer named (${r.same})`);
check(r.laps >= 5 && r.laps <= 7 && r.gaps.every((g) => g >= 0.66 && g <= 0.74), `in four seconds the edge laps about six times, 0.7 seconds apart (${r.laps}; ${r.gaps})`);
check(r.edge && r.closer, 'each lap sounds from the point of the edge nearest you, and the lapping draws closer as the water spreads');
check(r.vols[0] >= 0.27 && r.vols[1] <= 0.9 + 1e-9 && r.once, `a lap is a single sound sent into the park's echo, never under 0.27 nor over 0.9 (${r.vols})`);
check(!r.loop && r.board, 'no looped waves play for the pool any more; its diving board still bounces');
check(r.shot[0] === false && r.shot[1] === 15, `a shot still destroys the pool, for 15 points (${r.shot})`);
check(r.hit[0] && r.hit[1] === 0 && r.hit[2] >= 2, `water that reaches you costs health, draws back, and laps on (${r.hit})`);
check(r.asleep, 'leave the park and the rides sleep');
check(errors.length === 0, `no errors on the page (${errors.slice(0, 3).join(' | ')})`);

await browser.close();
console.log(failures ? `${failures} FAILED` : 'all passed');
process.exit(failures ? 1 : 0);
