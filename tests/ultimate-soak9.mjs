// Ultimate Mode soak for web 9.0.0: a bot plays one whole run of fifteen minutes, at the game's own
// pace (nothing hurried), through worlds of all fourteen kinds of area, and then a string of Chaos's
// small worlds, while errors, the number of live sounds, memory and where it stands are watched. It
// is set down beside the things of the new areas now and then, so that drives, caves, falls, dives,
// rounds and rides really begin, and worlds regenerate in the middle of them. Not part of the quick
// suite (it takes about twenty minutes):
//   node --import ./tests/github-stub.mjs tests/ultimate-soak9.mjs http://localhost:8765 [pause]
// It cannot hear: how a run sounds is for a person with headphones.

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8765';
// [pause]: real milliseconds between rounds of three played seconds. 2900 (the default) is the game's own pace, about
// twenty minutes in all; a smaller number hurries it for a quick look, and then sounds that end in real time pile up,
// so the count of one-shots is only printed, not checked.
const pauseMs = Number(process.argv[3] || 2900);
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 120000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');

// The bot, in the page: three seconds of play a round, then a pause of real time (sounds end in real time).
await page.evaluate(async (pause) => {
  const g = window.__el.game;
  const B = window.__bot = { kinds: {}, places: {}, paid: {}, subs: 0, pause };
  B.areas = (await import('./js/modes/ultimate/areas.js')).AREAS;
  B.new = (await import('./js/modes/ultimate/kinds.js')).NEW_KINDS;
  const pay = g._uaPay.bind(g);
  g._uaPay = (id, ...r) => { const ok = pay(id, ...r); if (ok) { const k = String(id).split(':')[0]; B.paid[k] = (B.paid[k] || 0) + 1; } return ok; };
  B.round = async (frameOf) => {
    const u = g.ut; const a = window.__el.audio;
    if (!u || g.state !== 'ultimate') return { over: true, state: g.state };
    if (u.final) return { final: true, elapsed: u.elapsed, worldNo: u.worldNo, points: u.points };
    u.hp = 100; u.ammo = Math.max(u.ammo, 20);
    let frames = 0;
    const run = (n) => { for (let i = 0; i < n && g.ut === u && !u.final; i++) frameOf(1 / 30); frames += n; };
    // Now and then, set down two steps from something of a new area of this world (a car, a box, a
    // memory, an attraction, the voice), facing it, to walk onto it.
    if (!u.sub && u.place === 'world' && u.phase === 'play' && Math.random() < 0.12) {
      const as = u.world.areas.filter((x) => B.new.includes(x.kind));
      const ar = as[Math.floor(Math.random() * as.length)];
      const things = ar && B.areas[ar.kind].nearby ? B.areas[ar.kind].nearby(g, ar) : [];
      const t = things[Math.floor(Math.random() * things.length)];
      const cells = ar ? ar.floorCells : [];
      let spot = cells.length ? cells[Math.floor(Math.random() * cells.length)].map((c) => c * 3) : null;
      if (t) {
        const c = [Math.round(t.pos[0] / 3), Math.round(t.pos[1] / 3)];
        const near = cells.filter((f) => Math.abs(f[0] - c[0]) + Math.abs(f[1] - c[1]) === 2 && (f[0] === c[0] || f[1] === c[1]));
        if (near.length) spot = near[Math.floor(Math.random() * near.length)].map((x) => x * 3);
      }
      if (spot) {
        g.playerPos = [...spot]; u.area = ar; u.safe = 0;
        if (t) g._utFace(Math.atan2(t.pos[0] - spot[0], -(t.pos[1] - spot[1])), true);
        g._utRefreshRooms(); g._utListenerMix();
        if (t) { g.input('up'); run(6); g.input('up'); run(6); }
      }
    }
    for (let i = 0; i < 6 && g.ut === u && !u.final; i++) {
      if (u.sub && u.sub.drive) {
        // A drive or a cave: the pedal down mostly, lanes or turns, a shot, a brake now and then.
        g.input(Math.random() < 0.85 ? 'accel_on' : 'accel_off');
        const pick = Math.random();
        if (pick < 0.3) g.input(Math.random() < 0.5 ? 'left' : 'right');
        else if (pick < 0.5) g.input('space');
        else if (pick < 0.55) g.input('down');
        else if (pick < 0.6) g.input('enter');
        run(12);
        continue;
      }
      const pick = Math.random();
      if (pick < 0.35) g.input(Math.random() < 0.5 ? 'left' : 'right');
      else if (pick < 0.6) { g.input(Math.random() < 0.5 ? 'turn_left_start' : 'turn_right_start'); run(3 + Math.floor(Math.random() * 30)); g.input('turn_end'); }
      run(9);
      for (let k = 0; k < 3; k++) {
        g.input(Math.random() < 0.8 ? 'up' : 'down');
        if (Math.random() < 0.3) g.input('space');
      }
    }
    if (g.ut === u && !u.final) {
      if (Math.random() < 0.05) g.input('hold');
      if (u.compass.on && Math.random() < 0.5) g.input('compass');
      if (Math.random() < 0.1) g.input('enter');
      run(Math.max(0, 90 - frames));
    }
    if (g.ut !== u) return { over: true, state: g.state };
    const cell = (pos) => [Math.round(pos[0] / 3), Math.round(pos[1] / 3)];
    let onFloor = true;
    if (u.place === 'world' && u.world && !u.sub) { const [cx, cy] = cell(g.playerPos); onFloor = u.world.floor.has(cx + ',' + cy); }
    if (u.area) B.kinds[u.area.kind] = (B.kinds[u.area.kind] || 0) + 1;
    B.places[u.place] = (B.places[u.place] || 0) + 1;
    if (u.sub) B.subs += 1;
    const finite = [g.playerPos[0], g.playerPos[1], u.hp, u.points, u.face, u.worldTime, u.elapsed].every(Number.isFinite);
    await new Promise((res) => setTimeout(res, B.pause));
    const names = (list) => { const n = {}; for (const v of list) n[v.name] = (n[v.name] || 0) + 1; return Object.entries(n).sort((x, y) => y[1] - x[1]).slice(0, 12).map(([k, c]) => `${k}:${c}`).join(' '); };
    const lp = [...a.live].filter((v) => v.loop); const sh = [...a.live].filter((v) => !v.loop);
    return {
      loopNames: lp.length > 40 ? names(lp) : '', runNames: lp.filter((v) => !v.paused && v.dry).length > 24 ? names(lp.filter((v) => !v.paused && v.dry)) : '', shotNames: sh.length > a.maxShots3d + 6 ? names(sh) : '',
      over: false, worldNo: u.worldNo, elapsed: Math.round(u.elapsed), live: a.live.size, loops: [...a.live].filter((v) => v.loop).length,
      running: [...a.live].filter((v) => v.loop && !v.paused && v.dry).length, shots: [...a.live].filter((v) => !v.loop).length, maxShots: a.maxShots3d,
      buffers: a.buffers.size, buses: a.areaBuses.size, enemies: u.enemies.length, mem: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null,
      place: u.place, kind: u.area ? u.area.kind : null, areas: u.world ? u.world.areas.length : 0, onFloor, finite, pos: g.playerPos.map((x) => +x.toFixed(2)),
      points: u.points, final: !!u.final,
    };
  };
  g.menuIndex = g._menuGoto('ultimate'); g.input('enter');
}, pauseMs);

// ---------------------------------------------------------------- one whole run of Ultimate Mode
const samples = []; const every = [];
const seenNames = {};
let worlds = 0; let last = null; let final = null;
const t0 = Date.now();
for (let round = 0; round < 900; round++) {
  const r = await page.evaluate(() => window.__bot.round((dt) => window.__el.game.updateUltimateMode(dt)));
  if (r.over) { console.log('run over:', r.state); break; }
  if (r.final && !r.place) { final = r; break; }
  every.push(r); last = r;
  if (r.final) { final = r; break; }
  if (r.loopNames && !seenNames.loops) { seenNames.loops = `${r.loops} loops in ${r.kind} (${r.place}): ${r.loopNames}`; }
  if (r.runNames && (!seenNames.run || r.running > seenNames.runN)) { seenNames.runN = r.running; seenNames.run = `${r.running} running in ${r.kind} (${r.place}): ${r.runNames}`; }
  if (r.shotNames && (!seenNames.shots || r.shots > seenNames.shotN)) { seenNames.shotN = r.shots; seenNames.shots = `${r.shots} one-shots in ${r.kind} (${r.place}): ${r.shotNames}`; }
  if (r.worldNo > worlds) {
    worlds = r.worldNo; samples.push(r);
    console.log(`world ${r.worldNo} at ${r.elapsed}s: ${r.areas} areas; live ${r.live} (loops ${r.loops}, ${r.running} running; one-shots ${r.shots}), buffers ${r.buffers}, buses ${r.buses}, enemies ${r.enemies}, heap ${r.mem} MB, ${r.points} points, in ${r.kind} (${r.place})`);
  }
}
for (const k of ['loops', 'run', 'shots']) if (seenNames[k]) console.log('most ' + k + ': ' + seenNames[k]);
const seen = await page.evaluate(() => { const B = window.__bot; return { kinds: B.kinds, places: B.places, paid: B.paid, subs: B.subs }; });
console.log(`the run took ${Math.round((Date.now() - t0) / 1000)} s of real time; areas stood in: ${JSON.stringify(seen.kinds)}; places: ${JSON.stringify(seen.places)}; rewards of the new areas: ${JSON.stringify(seen.paid)}`);
check(!!final && final.elapsed >= 899.5 && final.elapsed < 903, `the run lasts fifteen minutes and ends in the wizard's final round (${final ? final.elapsed.toFixed(1) + ' s, ' + final.worldNo + ' worlds, ' + final.points + ' points' : 'never reached; last ' + JSON.stringify(last && [last.elapsed, last.place])})`);
check(worlds >= 4 && worlds <= 8, `worlds of two to four minutes: ${worlds} in the run`);
check(samples.every((s) => s.areas >= 8 && s.areas <= 12), `every world has eight to twelve areas (${samples.map((s) => s.areas).join(', ')})`);
// (What a random bot earns is luck: one kind of reward is enough to show the new areas were really played.)
check(Object.keys(seen.kinds).length >= 8 && seen.subs > 0 && Object.keys(seen.paid).length >= 1, `the bot stood in ${Object.keys(seen.kinds).length} kinds of area, was in a place of an area's own for ${seen.subs} looks, and earned rewards in ${Object.keys(seen.paid).length} kinds of new area`);
const offFloor = every.filter((s) => !s.onFloor);
check(offFloor.length === 0, `it always stands on the floor (${every.length} looks)` + (offFloor.length ? ': ' + JSON.stringify(offFloor.slice(0, 4).map((s) => [s.kind, s.place, s.pos])) : ''));
check(every.every((s) => s.finite), 'where it stands, its health, points and clocks are always numbers');
check(Math.max(...every.map((s) => s.loops)) < 60, `looping sounds stay bounded (most ${Math.max(...every.map((s) => s.loops))}; live at most ${Math.max(...every.map((s) => s.live))})`);
check(Math.max(...every.map((s) => s.running)) < 30, `the loops actually running stay few (most ${Math.max(...every.map((s) => s.running))})`);
if (pauseMs >= 2500) check(every.every((s) => s.shots <= s.maxShots + 6), `one-shots stay near their ceiling of ${every.length ? every[0].maxShots : '?'} (most ${Math.max(...every.map((s) => s.shots))})`);
else console.log(`(hurried: one-shots at once, most ${Math.max(...every.map((s) => s.shots))}, not checked)`);
{
  const heaps = samples.map((s) => s.mem).filter((m) => m !== null);
  if (heaps.length >= 3) check(Math.max(...heaps.slice(-2)) < Math.max(...heaps.slice(0, 2)) * 1.8 + 80, `heap levels off: ${heaps.join(' -> ')} MB`);
}

// ---------------------------------------------------------------- Chaos's small worlds
const chaos = await page.evaluate(async () => {
  const g = window.__el.game; const B = window.__bot;
  g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu();
  g._chaosPickNext = () => 'ultimate';
  g.menuIndex = g._menuGoto('chaos'); g.input('enter');
  for (let i = 0; i < 90 && !(g.ut && g.ut.chaos); i++) g.frame(1 / 30);
  const out = { started: !!(g.ut && g.ut.chaos), looks: 0, worlds: 0, sizes: {}, bad: [], kinds: {}, loops: 0, mem: [] };
  let seenWorld = null;
  for (let round = 0; round < 260 && out.worlds < 9; round++) {
    g.timeLeft = 900; g.towerHp = 100;
    // (Between two levels the game counts down; the next level is a world again.)
    for (let i = 0; i < 600 && !(g.ut && g.ut.chaos && g.state === 'ultimate'); i++) g.frame(1 / 30);
    const u = g.ut;
    if (!(u && u.chaos && g.state === 'ultimate')) { out.bad.push('no world stage: ' + g.state); break; }
    if (u.world !== seenWorld) { seenWorld = u.world; out.worlds += 1; out.sizes[u.world.areas.length] = (out.sizes[u.world.areas.length] || 0) + 1; if (performance.memory) out.mem.push(Math.round(performance.memory.usedJSHeapSize / 1e6)); }
    const r = await B.round((dt) => g.frame(dt));
    if (r.over) { if (/^chaos/.test(r.state)) continue; out.bad.push('over: ' + r.state); break; }     // (the level ended: on to the next)
    out.looks += 1;
    if (!r.onFloor) out.bad.push('off the floor in ' + r.kind);
    if (!r.finite) out.bad.push('not a number');
    out.loops = Math.max(out.loops, r.loops);
    if (r.kind) out.kinds[r.kind] = 1;
    // (Hurried: a Chaos world is a minute or two; ten seconds off its clock a round.)
    if (g.ut === u && u.phase === 'play' && u.worldTime > 12) u.worldTime -= 10;
  }
  out.kinds = Object.keys(out.kinds).length;
  return out;
});
check(chaos.started && chaos.worlds >= 9 && chaos.bad.length === 0, `Chaos: nine small worlds played (${chaos.looks} looks, ${chaos.kinds} kinds of area stood in; sizes ${JSON.stringify(chaos.sizes)})` + (chaos.bad.length ? ': ' + chaos.bad.slice(0, 4).join('; ') : ''));
check(Object.keys(chaos.sizes).every((n) => Number(n) >= 8 && Number(n) <= 12) && chaos.loops < 60, `Chaos's worlds are eight to twelve areas (9.1.32), and their looping sounds stay bounded (most ${chaos.loops}; heap ${chaos.mem.join(' -> ')} MB)`);

check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 6).join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
