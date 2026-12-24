// Island Mode, played by script in a real browser engine (Chromium, through
// Playwright). Run: serve the site folder (python3 -m http.server 8772), then
//   node tests/island.mjs http://localhost:8772
// A simple bot shoots centred enemies, dives for ammo and the key, and rides the
// elevator up; the test checks the rules that matter. It cannot hear.

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8772';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
// Web 5.0.0: the walking modes turn with you. These bots still think in the
// world's own directions, so `go` takes one step north, east, south or west
// whichever way the player faces, and leaves them facing north, where the old
// rules of thumb (an enemy due north or south is in the line of fire) still hold.
// Turning itself is tested in tests/turning5.mjs.
await page.addInitScript(() => {
  window.go = (d) => {
    const g = window.__el.game;
    const way = { up: 0, right: Math.PI / 2, down: Math.PI, left: 3 * Math.PI / 2 }[d];
    if (way === undefined || !g._turnsNow()) { g.input(d); return; }
    g._turnStop(); g._face(way, true); g.input('up');
    if (g._turnsNow()) g._face(0, true);
  };
  // Turn to face an enemy, fire, and face north again: how a shot is aimed now.
  window.shootAt = (o) => {
    const g = window.__el.game;
    if (!g._turnsNow()) { g.input('space'); return; }
    g._turnStop(); g._face(Math.atan2(o.x - g.playerPos[0], -(o.y - g.playerPos[1])), true);
    g.input('space');
    if (g._turnsNow()) g._face(0, true);
  };
});
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto(base + '/play.html?desktop=1');
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 60000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
const said = () => page.evaluate(() => document.getElementById('said').textContent);

// Menu, help and boards.
const menu = await page.evaluate(() => {
  const g = window.__el.game;
  return { options: g._menuAllKeys().map((k) => g._menuLabel(k)), lines: g._scoreLines() };
});
check(menu.options.includes('Island Mode'), 'the main menu has Island Mode: ' + menu.options.join(' | '));
check(menu.lines.includes('Island Mode: No score yet'), 'the high score list has the Island board');

// Helpers inside the page: start a run, play frames, the bot.
await page.evaluate(() => {
  const g = window.__el.game;
  const a = window.__el.audio;
  window.__t = {
    start() {
      g.state = 'menu';
      g.menuIndex = g._menuGoto('island');
      g.input('enter');
    },
    loops() { return [...a.live].filter((v) => v.loop && !v.stopped).map((v) => v.name); },
    played: [],
  };
  const play = a.play.bind(a);
  a.play = (name, opts) => { window.__t.played.push(name); return play(name, opts); };
  // One bot decision: walk toward a spot (one step on the longer axis).
  window.__t.walk = (tx, ty) => {
    const [px, py] = g.playerPos;
    const dx = tx - px; const dy = ty - py;
    if (Math.abs(dx) < 1.5 && Math.abs(dy) < 1.5) return false;
    if (Math.abs(dx) >= Math.abs(dy)) window.go(dx > 0 ? 'right' : 'left'); else window.go(dy > 0 ? 'down' : 'up');
    return true;
  };
  window.__t.bot = () => {
    const t = window.__t;
    const [px, py] = g.playerPos;
    if (g.islandRide) return;
    if (g.islandPhase === 'seabed') {
      // The key first, then the diver and ammo while the air lasts, then up.
      const key = g.islandItems.find((it) => it.kind === 'key');
      if (key) { t.walk(...key.pos); return; }
      const vent = g.islandItems.find((it) => it.kind === 'vent');
      if (vent && g.islandAir < 20) { t.walk(...vent.pos); return; }
      const diver = g.islandItems.find((it) => it.kind === 'diver');
      if (diver && g.islandAir > 14) { t.walk(...diver.pos); return; }
      const p = g.ammoPickups[0];
      if (p && g.islandAir > 14 && g.ammo < 30) { t.walk(p.x, p.y); return; }
      t.walk(...g.islandElevator);
      return;
    }
    // On the island.
    const guardian = g.obstacles.find((o) => o.guardian);
    const regular = g.obstacles.filter((o) => !o.guardian);
    if (g.islandCleared && !guardian) { t.walk(0, 0); return; }
    if (g.ammo <= 0) { t.walk(0, 0); return; }                 // dive to reload
    const locked = g._battleLocked();
    if (locked && (!locked.guardian || Math.hypot(locked.x - px, locked.y - py) > 8)) { g.input('space'); return; }
    if (regular.length) {
      let near = regular[0];
      for (const o of regular) if (Math.hypot(o.x - px, o.y - py) < Math.hypot(near.x - px, near.y - py)) near = o;
      if (g.ammo > 0) window.shootAt(near); else window.go(near.x > px ? 'right' : 'left');
      return;
    }
    if (guardian) {
      // Stand north or south of its post, out of its reach, and shoot.
      const [gx, gy] = guardian.post;
      const ty = Math.abs(gy + 17) <= 33 ? gy + 17 : gy - 17;
      t.walk(gx, ty);
    }
  };
});

// --------------------------------------------------------------- the start of a run
const st = await page.evaluate(async () => {
  const g = window.__el.game;
  window.__t.start();
  // (7.0.0: long enough for the shore to be decoded at the device's own rate, which takes a little longer.)
  for (let i = 0; i < 40; i++) { g.frame(1 / 30); await new Promise((r) => setTimeout(r, 12)); }
  const amb = g.islandAmb;
  return {
    state: g.state, ammo: g.ammo, n: g.islandNumber, room: window.__el.audio.room,
    shore: g.islandShore, surface: amb.surface && amb.surface.name, muffled: amb.muffled && amb.muffled.name,
    under: amb.under && amb.under.name, levels: [amb.surface && amb.surface.l, amb.muffled && amb.muffled.l, amb.under && amb.under.l],
    lift: g.islandElevator, dist: Math.hypot(g.playerPos[0], g.playerPos[1]), targets: g.islandTargets,
    hum: g.islandHumCh && g.islandHumCh.name,
  };
});
check(st.state === 'island' && st.ammo === 8 && st.n === 1, `island mode starts on island 1 with ${st.ammo} shots`);
check(st.surface === st.shore && st.muffled === st.shore + '_muffled' && st.under === 'underwater',
  `the shore ${st.shore}, its muffled copy and the water all play`);
check(Math.abs(st.levels[0] - 0.8) < 1e-6 && st.levels[1] === 0 && st.levels[2] === 0, 'on the island: shore at 0.8, muffled and water silent');
check(st.room === null, 'no room echo on an island');
check(st.lift[0] === 0 && st.lift[1] === 0 && st.dist > 12 && st.hum === 'elevator_hum', `the elevator hums in the middle; you arrive ${st.dist.toFixed(1)} away`);
check(st.targets === 4, 'island one has four enemies');

// --------------------------------------------------------------- the bot plays
const run = await page.evaluate(async () => {
  const g = window.__el.game;
  const t = window.__t;
  const out = { attempts: 0, crossed: 0, dives: 0, ups: 0, kills: 0, keys: 0, rideChecks: [], seabedSteps: 0, strokes: 0, seabedSand: 0,
    sandSteps: 0, maxIsland: 1, deaths: [], chimes: [], fadeChecks: [] };
  for (let attempt = 0; attempt < 8 && out.crossed < 1; attempt++) {
    out.attempts += 1;
    t.start();
    let phase = g.islandPhase;
    let rideSeen = null;
    for (let i = 0; i < 30 * 600 && g.state === 'island'; i++) {
      t.played.length = 0;
      g.frame(1 / 30);
      if (g.state !== 'island') break;
      if (g.islandRide && !rideSeen) {
        rideSeen = g.islandRide.dir;
        if (rideSeen === 'down') out.dives += 1; else out.ups += 1;
        // During a ride: no walking, no pause, no help.
        const pos = [...g.playerPos];
        t.played.length = 0;
        window.go('up');
        g.input('pause');
        g.input('help');
        out.rideChecks.push({
          moved: pos[0] !== g.playerPos[0] || pos[1] !== g.playerPos[1],
          paused: g.isPaused, state: g.state, buzz: t.played.filter((n) => n === 'boundary').length,
        });
      }
      if (g.islandRide) {
        // The arrival chime, just before the doors open.
        const r = g.islandRide;
        if (t.played.some((n) => n.startsWith('elevator_arrive'))) out.chimes.push([r.dir, t.played.find((n) => n.startsWith('elevator_arrive')), +(r.t / r.len).toFixed(2)]);
      }
      if (!g.islandRide && rideSeen) rideSeen = null;
      if (g.islandPhase !== phase) phase = g.islandPhase;
      out.maxIsland = Math.max(out.maxIsland, g.islandNumber);
      out.crossed = Math.max(out.crossed, g.islandCrossed);
      if (out.crossed >= 1 && g.islandPhase === 'island' && !g.islandRide && g.islandPlaceT > 2) break;
      if (i % 6) continue;
      const before = t.played.length;
      t.bot();
      const steps = t.played.slice(before).filter((n) => n.startsWith('step_'));
      const strokes = t.played.slice(before).filter((n) => n.startsWith('ut_dive_stroke_'));
      if (g.islandPhase === 'seabed') { out.seabedSteps += steps.length; out.strokes += strokes.length; } else out.sandSteps += steps.filter((n) => n.startsWith('step_sand_')).length;
    }
    out.kills += g.kills;
    if (g.state !== 'island') out.deaths.push(g.islandDeath || 'game over');
  }
  out.points = g.islandPoints;
  out.number = g.islandNumber;
  out.state = g.state;
  out.key = g.islandKey;
  out.shoreNow = g.islandShore;
  return out;
});
check(run.crossed >= 1 && run.number >= 2, `the bot crossed ${run.crossed} island(s) in ${run.attempts} attempt(s): ${run.dives} rides down, ${run.ups} up, ${run.kills} kills, deaths: ${run.deaths.join(', ') || 'none'}`);
check(run.state === 'island' && !run.key, `on island ${run.number} the key is to be found again; ${run.points} points so far`);
check(run.rideChecks.length > 0 && run.rideChecks.every((c) => !c.moved && !c.paused && c.state === 'island' && c.buzz === 2),
  `during every ride (${run.rideChecks.length}): no walking, and pause and help give only the buzz`);
const chimeOk = run.chimes.length > 0 && run.chimes.every(([dir, name, frac]) => name === (dir === 'up' ? 'elevator_arrive_2' : 'elevator_arrive_1') && frac > 0.6 && frac < 0.68);
check(chimeOk, 'the arrival chime rings just before the doors open, two notes arriving up, one down: ' + JSON.stringify(run.chimes.slice(0, 3)));
check(run.seabedSteps === 0 && run.sandSteps > 0, `sand footsteps on the island (${run.sandSteps}), none on the seabed`);
check(run.strokes > 0, `web 5.1.0: swimming strokes on the seabed, World Survival Mode's own recordings (${run.strokes})`);

// --------------------------------------------------------------- report and fire
const rep = await page.evaluate(async () => {
  const g = window.__el.game;
  g.input('enter');
  await new Promise((r) => setTimeout(r, 50));
  return document.getElementById('said').textContent;
});
check(/^\d+ shots?\. (\d+ enem(y|ies) left|Island clear)\..*Key not found\. \d+ points\. Facing north\.$/.test(rep), 'double tap reports on the island: ' + rep);

// --------------------------------------------------------------- the ride, the quit question and the pause
const q = await page.evaluate(async () => {
  const g = window.__el.game;
  // Clear the island and walk into the lift.
  for (const o of g.obstacles) if (o.channel) o.channel.stop();
  g.obstacles = [];
  g.islandGuardianHp = 0;
  g.islandKillsHere = g.islandTargets;
  g.frame(1 / 30);
  g.playerPos = [0, 1];
  g.islandGrace = 0;
  g.frame(1 / 30);
  const out = { ride: !!g.islandRide && g.islandRide.dir };
  for (let i = 0; i < 60; i++) { g.frame(1 / 30); await new Promise((r) => setTimeout(r, 2)); }
  const t0 = g.islandRide.t;
  g.input('back');                       // a keyboard's Escape: the quit question
  out.q = g.state;
  out.rideHeld = !!(g.islandRideCh && g.islandRideCh.paused);
  for (let i = 0; i < 30; i++) g.frame(1 / 30);
  out.tStill = g.islandRide.t === t0;
  g.input('no');
  out.back = g.state;
  out.rideGoes = !!(g.islandRideCh && !g.islandRideCh.paused);
  g.frame(1 / 30);
  out.tMoves = g.islandRide.t > t0;
  out.report = '';
  g.input('enter');
  await new Promise((r) => setTimeout(r, 30));
  out.report = document.getElementById('said').textContent;
  // The page hidden mid-ride (autoPause): the ride holds, and three fingers resume it.
  g.autoPause();
  g.frame(1 / 30);
  const t1 = g.islandRide.t;
  out.autoHeld = g.isPaused && !!g.islandRideCh.paused;
  g.frame(1 / 30);
  out.autoStill = g.islandRide.t === t1;
  g.input('pause');
  g.frame(1 / 30);
  out.autoResumed = !g.isPaused && !g.islandRideCh.paused && g.islandRide.t > t1;
  // Let the ride finish: on the seabed. (7.0.0: a moment first for the next shore to be
  // decoded at the device's own rate; the frames below run with no time between them.)
  await new Promise((r) => setTimeout(r, 500));
  for (let i = 0; i < 30 * 20 && g.islandRide; i++) g.frame(1 / 30);
  out.phase = g.islandPhase;
  out.levels = [g.islandAmb.surface.l, g.islandAmb.muffled.l, g.islandAmb.under.l];
  out.air = g.islandAir;
  out.liftDist = Math.hypot(g.islandElevator[0], g.islandElevator[1]);
  out.ammoOnSeabed = g.ammoPickups.length;
  g.input('space');
  out.shotUnderwater = g.ammo;
  return out;
});
check(q.ride === 'down', 'walking into the lift of a clear island starts the ride down');
check(q.q === 'confirm_exit' && q.rideHeld && q.tStill, 'the quit question holds the ride: its sound and its clock');
check(q.back === 'island' && q.rideGoes && q.tMoves, 'No lets the ride go on');
check(q.report === 'Riding the elevator down.', 'double tap during a ride: ' + q.report);
check(q.autoHeld && q.autoStill && q.autoResumed, 'a pause made by the page mid-ride holds the ride, and three fingers resume it');
check(q.phase === 'seabed' && q.levels[0] === 0 && q.levels[1] === 0 && Math.abs(q.levels[2] - 0.8) < 1e-6,
  'the ride ends on the seabed: shore silent, water at 0.8');
check(q.liftDist >= 25 && q.ammoOnSeabed === 1, `the way up is a swim away (${q.liftDist.toFixed(1)}), one cartridge waits`);

// --------------------------------------------------------------- drowning
const dr = await page.evaluate(async () => {
  const g = window.__el.game;
  const t = window.__t;
  const out = { lowAir: false, beeps: 0 };
  for (let i = 0; i < 30 * 40 && g.state === 'island'; i++) {
    t.played.length = 0;
    g.frame(1 / 30);
    out.beeps += t.played.filter((n) => n === 'countdown_high').length;
    if (/Low air/.test(document.getElementById('said').textContent)) out.lowAir = true;
    if (g.state !== 'island') { out.lastPlayed = [...t.played]; break; }
  }
  await new Promise((r) => setTimeout(r, 80));
  out.state = g.state;
  out.death = g.islandDeath;
  out.said = document.getElementById('said').textContent;
  out.loops = t.loops();
  return out;
});
check(dr.state === 'game_over' && dr.death === 'drown' && dr.lastPlayed.includes('drown'), 'the air runs out: you drown and the run ends');
// web 5.2.0: the warning starts at ten seconds left and its beeps come faster and
// faster, from one a second to 0.15 s apart: about two dozen in all.
check(dr.lowAir && dr.beeps >= 20 && dr.beeps <= 32, `Low air is said, and the high countdown beeps ${dr.beeps} times, faster and faster`);
check(/^You drowned\. You crossed \d+ islands?, worth \d+, and gained \d+ points, for a score of \d+\. /.test(dr.said), 'the island message: ' + dr.said);
check(dr.loops.length === 0, 'no loops left after game over: ' + dr.loops.join(', '));
await page.waitForTimeout(3000);
const late = await page.evaluate(() => window.__t.loops());
check(late.length === 0, 'and none a few seconds later: ' + late.join(', '));

// --------------------------------------------------------------- quitting mid-run (and mid-ride)
const quit = await page.evaluate(async () => {
  const g = window.__el.game;
  const t = window.__t;
  g.input('enter');                      // back to the menu
  t.start();
  for (let i = 0; i < 20; i++) g.frame(1 / 30);
  g.obstacles.forEach((o) => o.channel && o.channel.stop());
  g.obstacles = [];
  g.islandGuardianHp = 0;
  g.playerPos = [0, 1];
  g.islandGrace = 0;
  g.frame(1 / 30);
  const riding = !!g.islandRide;
  for (let i = 0; i < 200; i++) g.frame(1 / 30);
  const ride = g.islandRideCh;
  g.input('back');
  g.input('up');                          // to Yes
  g.input('enter');
  await new Promise((r) => setTimeout(r, 60));
  return { riding, state: g.state, loops: t.loops(), rideStopped: !!ride && ride.stopped };
});
check(quit.riding && quit.state === 'menu', 'quitting mid-ride returns to the menu');
check(quit.loops.length === 0 && quit.rideStopped, 'no loops left after quitting, and the ride sound is stopped: ' + quit.loops.join(', '));
await page.waitForTimeout(3000);
const late2 = await page.evaluate(() => window.__t.loops());
check(late2.length === 0, 'and none a few seconds later: ' + late2.join(', '));

// --------------------------------------------------------------- the board, help and demos
const hb = await page.evaluate(async () => {
  const g = window.__el.game;
  const lines = g._scoreLines();
  g.input('help');
  const { HELP_RAW: HELP } = await import('/js/game.js');   // (8.3.0: the sections as the modes give them)
  const names = HELP.map(([n]) => n);
  const demos = HELP.find(([n]) => n === 'Demos, Island Mode')[1].filter((d) => d.sound);
  const missing = demos.filter((d) => !window.__el.audio.has(d.sound)).map((d) => d.sound);
  g.input('back');
  return { line: lines.find((l) => l.startsWith('Island Mode')), names, missing, count: demos.length };
});
check(/^Island Mode: \d+ points?$/.test(hb.line), 'the Island board: ' + hb.line);
check(hb.names.includes('Island Mode') && hb.names.includes('Demos, Island Mode'), 'help has Island Mode and its demos');
check(hb.missing.length === 0, `every island demo sound (${hb.count}) is in the packs` + (hb.missing.length ? ': missing ' + hb.missing.join(', ') : ''));

// --------------------------------------------------------------- an island kept as you left it
const kept = await page.evaluate(async () => {
  const g = window.__el.game;
  const t = window.__t;
  t.start();
  for (let i = 0; i < 30 * 40 && g.obstacles.length < 1; i++) { g.islandGrace = 1; g.frame(1 / 30); }
  const before = g.obstacles.map((o) => o.soundIdx).sort();
  g.playerPos = [0, 1];
  g.frame(1 / 30);                          // into the lift
  for (let i = 0; i < 30 * 20 && g.islandRide; i++) g.frame(1 / 30);
  g.playerPos = [g.islandElevator[0], g.islandElevator[1] + 1];
  g.frame(1 / 30);                          // straight back up
  const onward = g.islandRideOnward;
  for (let i = 0; i < 30 * 20 && g.islandRide; i++) g.frame(1 / 30);
  const after = g.obstacles.map((o) => o.soundIdx).sort();
  const nearest = Math.min(...g.obstacles.map((o) => Math.hypot(o.x - g.playerPos[0], o.y - g.playerPos[1])));
  return { before, after, onward, n: g.islandNumber, nearest, phase: g.islandPhase };
});
check(!kept.onward && kept.n === 1 && kept.phase === 'island', 'without the key the elevator up brings you back to the island you left');
check(JSON.stringify(kept.before) === JSON.stringify(kept.after) && kept.nearest >= 14 - 1e-6,
  `its enemies are still there with the same voices (${kept.after.join(',')}), none within 14 of you (${kept.nearest.toFixed(1)})`);

// --------------------------------------------------------------- a guardian
const gd = await page.evaluate(async () => {
  const g = window.__el.game;
  const t = window.__t;
  const out = {};
  // Island two of a run that draws a guardian there.
  g.islandNumber = 2;
  g.guardianPlan = { 1: false, 2: true };
  g._islandNewIsland();
  const guard = g.obstacles.find((o) => o.guardian);
  out.hp = g.islandGuardianHp;
  out.post = Math.hypot(...guard.post);
  out.arrive = Math.hypot(g.playerPos[0] - guard.post[0], g.playerPos[1] - guard.post[1]);
  g.islandKillsHere = g.islandTargets;      // no ordinary enemies, to watch the guardian alone
  g.islandGrace = 0;
  // Walk into the lift: shut while it lives.
  g.playerPos = [0, 1];
  t.played.length = 0;
  g.frame(1 / 30);
  out.buzz = t.played.includes('boundary') && !g.islandRide;
  // Out of its reach, due south of its post, and fire.
  const [gx, gy] = guard.post;
  guard.x = gx; guard.y = gy;
  g.playerPos = [gx, gy + 17];
  t.played.length = 0;
  const pts = g.islandPoints;
  for (let i = 0; i < 3; i++) { g.input('space'); g.frame(1 / 30); }
  out.hits = t.played.filter((n) => n === 'guardian_hit').length;
  out.gone = !g.obstacles.includes(guard);
  out.points = g.islandPoints - pts;
  await new Promise((r) => setTimeout(r, 600));
  out.down = t.played.includes('guardian_down');
  g.frame(1 / 30);
  out.clear = g.islandCleared && t.played.includes('wave_start');
  // Another guardian island, and no shots: it leaves its post and comes for you.
  g.islandNumber = 4;
  g.guardianPlan = { 1: false, 2: true, 3: false, 4: true };
  g._islandNewIsland();
  out.hp2 = g.islandGuardianHp;
  g.islandKillsHere = g.islandTargets;
  g.ammo = 0;
  g.islandGrace = 0;
  let secs = 0;
  for (let i = 0; i < 30 * 30 && g.state === 'island'; i++) { g.frame(1 / 30); secs += 1 / 30; }
  out.caught = g.state === 'game_over' && g.islandDeath === 'enemy';
  out.secs = secs;
  return out;
});
check(gd.hp === 3 && Math.abs(gd.post - 7) < 1e-6 && gd.arrive > 15, `the first guardian takes 3 hits, keeps its post 7 from the lift, and you arrive ${gd.arrive.toFixed(1)} from it`);
check(gd.buzz, 'the lift is shut while the guardian lives: the buzz');
check(gd.hits === 2 && gd.gone && gd.points === 100 && gd.down && gd.clear, 'two clanks, then it goes down (100 points, the boom), and the island is clear');
check(gd.hp2 === 4, 'the second guardian takes 4 hits');
check(gd.caught, `out of shots, the guardian hunts you down (${gd.secs.toFixed(1)} s)`);

// ------------------------------------------------------------ the seabed's water at the loudness it was made for (web 6.1.0)
// Russell, 19 November 2026: static riding the elevator up from the seabed. Spread
// round you (as every background is in a mode that turns), the deep, alike-sided
// "underwater" came out more than twice as loud as when played plain, over the top by
// itself. It is trimmed to its plain loudness (js/audio.js WIDE_TRIM).
const water = await page.evaluate(async () => {
  const g = window.__el.game; const a = window.__el.audio;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  g._toMenu(''); g.menuIndex = g._menuGoto('island'); g.input('enter');
  await sleep(1500);
  const lift = (v) => (v && v.dry && v.dry.wide ? v.dry.wide.lift.gain.value : null);
  const out = { under: lift(g.islandAmb.under), shore: lift(g.islandAmb.surface), binaural: !!a.binaural, spatial: !!a.spatial };
  // The total at rest on the seabed, before the limiter: well under the top.
  g._islandStartRide('down');
  for (let i = 0; i < 400 && g.islandRide; i++) await sleep(50);
  await sleep(2500);
  const an = a.ctx.createAnalyser(); an.fftSize = 2048; a.out.connect(an);
  const buf = new Float32Array(2048); let peak = 0; let red = 0;
  for (let i = 0; i < 120; i++) { g.islandAir = 40; an.getFloatTimeDomainData(buf); for (let k = 0; k < 2048; k++) peak = Math.max(peak, Math.abs(buf[k])); if (a.limiter) red = Math.min(red, a.limiter.reduction); await sleep(30); }
  out.peak = peak; out.reduction = red; out.phase = g.islandPhase;
  g.triggerGameOver();
  return out;
});
if (water.under === null) console.log('(Backgrounds are not spread round the listener in this browser: the seabed\'s water is not checked.)');
else {
  check(Math.abs(water.under / water.shore - 0.46) < 0.01, `the seabed's water is trimmed to its plain loudness when spread round you, a shore is as it was: ${JSON.stringify([water.under, water.shore])}`);
  check(water.phase === 'seabed' && water.peak < 0.75, `at rest on the seabed the game's sound stays well under the top before the limiter (peak ${water.peak.toFixed(2)}; it was 0.8 to 1.1), and the limiter is all but idle (${water.reduction.toFixed(1)} dB)`);
}

// --------------------------------------------------------------- 6.3.7: the seabed's supply, by need
// (Russell, 22 November 2026: "I once had over 50 shots early in an Island run.")
// The game's own rule (_islandSupply, _islandCartridges), run over thousands of
// pretend runs: a player who takes every cartridge and shoots only what must be shot.
const supply = await page.evaluate(() => {
  const g = window.__el.game;
  const keepPlan = g.guardianPlan;
  const run = (islands, hit) => {
    g.guardianPlan = {};
    let ammo = 8; const o = { carried: [], dry: 0, over: 0, ones: 0, sumBad: 0, guardShort: 0, most: 0 };
    for (let n = 1; n <= islands; n++) {
      const draw = 2 + Math.floor(Math.random() * 3);
      const G = g._guardianHits(n);
      const atOnce = Math.min(6, 1 + Math.floor(n / 2));
      // A guardian's island: what you arrive with must cover it and the enemies at once.
      if (G > 0 && hit === 1 && ammo < G + atOnce) o.guardShort += 1;
      const sup = g._islandSupply(n, ammo, draw);
      const carts = g._islandCartridges(sup.shots);
      if (carts.some((c) => c < 2 || c > 6)) o.ones += 1;
      if (carts.reduce((a, c) => a + c, 0) !== sup.shots) o.sumBad += 1;
      const before = ammo;
      ammo += sup.shots;
      if (ammo > Math.max(sup.need + sup.spare, before + 2)) o.over += 1;
      if (ammo > sup.need + sup.spare + 6) o.over += 1;
      o.carried.push(ammo); o.most = Math.max(o.most, ammo);
      // What the island takes: a hit for every enemy and every hit of the guardian.
      let hits = (3 + n) + G; let fired = 0;
      while (hits > 0 && fired < ammo) { fired += 1; if (hit >= 1 || Math.random() < hit) hits -= 1; }
      if (hits > 0) { o.dry = n; break; }
      ammo -= fired;
    }
    return o;
  };
  const many = (runs, islands, hit) => {
    const r = { runs, dry: 0, over: 0, ones: 0, sumBad: 0, guardShort: 0, most: 0, avg: [], top: [] };
    const sums = Array(islands).fill(0); const cnt = Array(islands).fill(0); const top = Array(islands).fill(0);
    for (let i = 0; i < runs; i++) {
      const o = run(islands, hit);
      if (o.dry) r.dry += 1;
      r.over += o.over; r.ones += o.ones; r.sumBad += o.sumBad; r.guardShort += o.guardShort; r.most = Math.max(r.most, o.most);
      o.carried.forEach((c, k) => { sums[k] += c; cnt[k] += 1; top[k] = Math.max(top[k], c); });
    }
    r.avg = sums.map((x, k) => (cnt[k] ? Math.round(x / cnt[k]) : 0)); r.top = top;
    return r;
  };
  const out = { perfect: many(4000, 12, 1), good: many(4000, 8, 0.8), poor: many(4000, 8, 0.7) };
  g.guardianPlan = keepPlan;
  return out;
});
check(supply.perfect.dry === 0, `every shot a hit: no run of 12 islands in ${supply.perfect.runs} runs dry of ammo`);
check(supply.perfect.guardShort === 0, 'a guardian\'s island is always reached with its hits and a shot for each enemy at once there');
check(supply.perfect.over === 0 && supply.good.over === 0, `ammo carried never passes what the island needs and its spare (most ever carried over 12 islands: ${supply.perfect.most}; by island, average ${supply.perfect.avg.join(', ')}; most ${supply.perfect.top.join(', ')})`);
check(supply.perfect.ones + supply.good.ones + supply.poor.ones === 0 && supply.perfect.sumBad + supply.good.sumBad + supply.poor.sumBad === 0, 'every cartridge holds two to six shots, never one, and together they are the supply');
console.log(`(Runs with enough ammo for 8 islands: every shot a hit 100%, 4 in 5 hit ${Math.round(100 - 100 * supply.good.dry / supply.good.runs)}%, 7 in 10 hit ${Math.round(100 - 100 * supply.poor.dry / supply.poor.runs)}%.)`);
check(supply.good.dry / supply.good.runs < 0.08 && supply.poor.dry / supply.poor.runs > 0.15 && supply.poor.dry / supply.poor.runs < 0.45, 'a careful player has enough (four hits in five: over 92 runs in 100); one who misses a lot runs short (seven in ten: about 69 in 100)');

// In the game itself: the island as made, rich arrivals, reinforcements, and a Chaos island.
const made = await page.evaluate(async () => {
  const g = window.__el.game; const out = {};
  const total = () => g.islandAmmoCartridges.reduce((a, c) => a + c, 0) + (g.islandPhase === 'seabed' ? g.ammoPickups.reduce((a, p) => a + p.shots, 0) : 0);
  const menu = () => { if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); } };
  menu(); g.menuIndex = g._menuGoto('island'); g.input('enter'); g.frame(1 / 30);
  out.first = { ammo: g.ammo, need: g.islandAmmoNeed, spare: g.islandAmmoSpare, shots: total(), carts: [...g.islandAmmoCartridges] };
  // Arriving rich: the seabed holds one small cartridge, no more.
  g.ammo = 60; g.islandNumber = 3; g._islandNewIsland();
  out.rich = { shots: total(), carts: [...g.islandAmmoCartridges] };
  // Arriving with nothing: the whole need and spare.
  g.ammo = 0; g.islandNumber = 4; g._islandNewIsland();
  out.poor = { shots: total(), want: g.islandAmmoNeed + g.islandAmmoSpare };
  // Down to the seabed, and a reinforcement lands: one more shot, exactly.
  g._islandStartRide('down');
  for (let i = 0; i < 30 * 30 && g.islandRide; i++) g.frame(1 / 30);
  out.phase = g.islandPhase;
  const t0 = total(); const e0 = g.islandTargets;
  g.islandCleared = false; g.islandDiveReinforced = 0; g.islandReinforceTimer = 0; g.islandAir = 20;
  g.frame(1 / 30);
  out.reinforced = { enemies: g.islandTargets - e0, shots: total() - t0 };
  // Every cartridge full: the shot makes a cartridge of its own, and the next one joins it (10.0.22).
  g.islandAmmoCartridges = [6]; for (const p of g.ammoPickups) p.shots = 6;
  const t1 = total();
  g._islandOweShot(); out.oneWaits = [total() - t1, g.islandAmmoOwed];
  g._islandOweShot(); out.twoMake = [total() - t1, g.islandAmmoOwed, Math.min(...g.islandAmmoCartridges)];
  menu();
  // A Chaos island: the same rule, on the Chaos islands' own pool.
  const pick = g._chaosPickNext; g._chaosPickNext = () => 'island';
  g.menuIndex = g._menuGoto('chaos'); g.input('enter'); g.frame(1 / 30);
  out.chaos = { state: g.state, ammo: g.ammo, shots: g.islandAmmoCartridges.reduce((a, c) => a + c, 0), want: Math.max(2, g.islandAmmoNeed + g.islandAmmoSpare - g.ammo) };
  g.ammo = 45; g.islandNumber = 2; g._islandNewIsland();
  out.chaosRich = g.islandAmmoCartridges.reduce((a, c) => a + c, 0);
  g._chaosPickNext = pick;
  menu();
  return out;
});
check(made.first.shots === Math.max(2, made.first.need + made.first.spare - made.first.ammo) && made.first.ammo + made.first.shots <= 17,
  `island one: 8 shots carried, a need of ${made.first.need} and ${made.first.spare} spare, so ${made.first.shots} on the seabed (${made.first.carts.join(', ')})`);
check(made.rich.shots === 2 && made.poor.shots === made.poor.want, `arrive with 60 shots and the seabed holds one small cartridge (${made.rich.shots}); arrive with none and it holds the whole need and spare (${made.poor.shots})`);
check(made.phase === 'seabed' && made.reinforced.enemies === 1 && made.reinforced.shots === 1, `a reinforcement that lands adds exactly one shot to the seabed: ${JSON.stringify(made.reinforced)}`);
check(made.oneWaits[0] === 1 && made.oneWaits[1] === 0 && made.twoMake[0] === 2 && made.twoMake[1] === 0 && made.twoMake[2] === 2, `with every cartridge full, one shot makes a cartridge of its own (10.0.22), and a second joins it: ${JSON.stringify([made.oneWaits, made.twoMake])}`);
check(made.chaos.state === 'island' && made.chaos.shots === made.chaos.want && made.chaosRich === 2, `a Chaos island follows the same rule (${made.chaos.ammo} carried, ${made.chaos.shots} on the seabed; 45 carried, ${made.chaosRich})`);

check(errors.length === 0, 'no errors in the page' + (errors.length ? ': ' + errors.join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
