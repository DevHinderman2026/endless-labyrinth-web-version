// Web 11.4.0 (Russell's decisions of 28 December 2026): the bus drives off with ten seconds left in the world, having waited twenty at
// least; aboard it you hear the areas you pass through; and inside a World Survival cave everything rings, as in Volcanic Caves.
// All three in World Survival and in Chaos's worlds.
//   node --import ./tests/github-stub.mjs tests/web1140.mjs http://localhost:8765
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const errors = []; let page = null;
  // (A page of its own for each part: the sounds of dozens of worlds are more than one can hold here.)
  const fresh = async () => {
  if (page) await page.close();
  page = await browser.newPage(); page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load|net::/.test(m.text())) errors.push(m.text()); });
  await page.goto(base + '/play.html?desktop=1');
  await page.evaluate(() => localStorage.clear()); await page.reload(); await page.click('#start');
  await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 300000 });
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
  await page.evaluate(async () => {
    const g = window.__el.game; const a = window.__el.audio; const real = g.frame.bind(g); g.frame = () => {};
    const t = window.__t = { played: [], said: [], T: await import('./js/modes/ultimate.js'), W: await import('./js/modes/ultimate/world.js') };
    const play = a.play.bind(a); a.play = (n, o) => { const v = play(n, o); t.played.push([n, v]); return v; };
    const speak = g.tts.speak.bind(g.tts); g.tts.speak = (x, o) => { t.said.push(x); return speak(x, o); };
    t.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    t.frames = async (s, dt = 1 / 30, each = null) => { for (let i = 0; i < Math.round(s / dt); i++) { real(dt); if (each && each() === false) return; if (i % 15 === 0) await t.sleep(1); } };
    t.menu = () => { g._stopRunSounds(); g.runId += 1; g.isPaused = false; g.state = 'menu'; g._refreshMenu(); };
    t.start = async (kinds = null) => { t.menu(); g.utKinds = kinds; g.startUltimate(); for (let i = 0; i < 100 && !(g.ut && g.ut.world); i++) { await t.sleep(30); await t.frames(0.05); } g.ut.hp = 1e6; return g.ut; };
    t.chaos = async () => { t.menu(); g.utKinds = null; g.startChaos(); await t.frames(0.1); g.chaosPreview = null; g._chaosClearEverything(); g.chaosNext = 'ultimate'; g._setupChaosLevel(); g.timeLeft = 1000; g.towerHp = 1e6; if (g.ut) g.ut.hp = 1e6; return g.ut; };
    // (Worlds made by the dozen: nothing is decoded and no echo built for them.)
    t.mute = (on) => { if (on) { t.dec = a._decode; t.sar = a.setAreaRooms; a._decode = () => new Promise(() => {}); a.setAreaRooms = () => {}; } else { a._decode = t.dec; a.setAreaRooms = t.sar; } };
    t.keep = (u) => { u.hp = 1e6; u.lowWarned = false; };
  });
  };
  await fresh();


  // ---- the cave
  let r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const a = window.__el.audio; const out = {};
    const cave = (await import('./js/modes/ultimate/areas/cave.js')).default;
    const rings = (v) => !!(v && v.wet && v.wet.taps && [...v.wet.taps.values()].some((x) => x.want > 0) && v.send > 0);
    for (const mode of ['world', 'chaos']) {
      const o = out[mode] = {}; let u;
      if (mode === 'chaos') { g.utOnly = ['cave']; for (let i = 0; i < 12; i++) { u = await t.chaos(); if (u.world.areas.some((x) => x.kind === 'cave')) break; } } else u = await t.start(['event', 'cave', 'battle', 'labyrinth']);
      const c = u.world.areas.find((x) => x.kind === 'cave'); o.has = !!c; if (!c) continue;
      u.enemies = []; u.busAt = null; u.worldTime = 1000; const was = u.area; u.area = c; g.playerPos = [...c.x.car.pos]; g._uaCrossed(was, c); g._utRefreshRooms(); g._utListenerMix(); await t.frames(0.5); await t.sleep(800);
      cave.stepped(g, c); const sub = u.sub; o.in = u.place; sub.bombs.length = 0; sub.bombs.push({ pos: [sub.start[0] + 9, sub.start[1]], tick: 0, tock: false });
      t.played = []; await t.frames(1.5); await t.sleep(900); t.played = []; for (let i = 0; i < 40; i++) { await t.frames(1 / 30); await t.sleep(30); }     // (the beep keeps real time)
      o.room = [...a.areaBuses.keys()].join() === String(c.id) && a.areaBuses.get(c.id).room === 'lab' && !!a.areaBuses.get(c.id).conv;
      o.loops = ['engine', 'lava', 'air'].map((k) => rings(sub[k])).join();
      o.beep = t.played.filter(([n]) => /^prox_/.test(n)).length > 0 && t.played.filter(([n]) => /^prox_/.test(n)).every(([, v]) => rings(v));
      o.tick = t.played.filter(([n]) => /^vc_(tick|tock)$/.test(n)).length > 0 && t.played.filter(([n]) => /^vc_(tick|tock)$/.test(n)).every(([, v]) => rings(v));
      t.played = []; g.playerPos = [sub.bombs[0].pos[0] - 1, sub.bombs[0].pos[1]]; u.face = Math.PI / 2; g._utFace(Math.PI / 2, true); sub.speed = 5; await t.frames(0.1);
      const boom = t.played.find(([n]) => n === 'vc_boom' || n === 'explosion'); o.boom = !!boom && rings(boom[1]);
      await t.frames(2); if (u.sub) { g.playerPos = [...sub.hole]; t.played = []; await t.frames(0.05); const pop = t.played.find(([n]) => n === 'vc_pop'); o.pop = !!pop && rings(pop[1]); await t.frames(1.4); const land = t.played.find(([n]) => n === 'vc_land'); o.land = !!land && rings(land[1]); await t.frames(1.2); }
      o.out = !u.sub && u.place === 'world' && a.areaBuses.has(u.area.id);
      g.utOnly = null;
    }
    return out;
  });
  for (const m of ['world', 'chaos']) { const o = r[m]; if (m === 'chaos' && !o.has) { check(false, 'chaos: no cave made'); continue; }
    check(o.in === 'cave' && o.room, `${m}: inside a cave its echo is the cave mouth's, the first Volcanic Caves'`);
    check(o.loops === 'true,true,true' && o.beep && o.tick && o.boom && o.pop && o.land, `${m}: the engine, the lava, the air, the hole's beep, the bombs, the explosion, the pop and the landing all ring (${JSON.stringify(o)})`);
    check(o.out, `${m}: and on the ground again the areas ring as before`); }

  // ---- the bus: when it comes, how long it waits, when it leaves
  await fresh();
  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const { T, W } = t; const out = {};
    for (const mode of ['world', 'chaos']) {
      const o = out[mode] = { n: 0, long: 0, bus: 0, short: 0, wait: [1e9, 0], left: [] };
      t.mute(true); const u = mode === 'chaos' ? await t.chaos() : await t.start();
      for (let i = 0; i < 400; i++) { if (i % 10 === 0) await t.sleep(20); u.lastWorld = false; u.elapsed = 60; g._utStopWorld(); g._utNewWorld(); o.n += 1; if (u.worldLen >= 40) o.long += 1; if (u.busAt !== null) { o.bus += 1; if (u.worldLen < 40) o.short += 1; } }
      t.mute(false);
      // Whole waits, in worlds of forty seconds and more, you standing still.
      const u2 = mode === 'chaos' ? await t.chaos() : await t.start(['labyrinth', 'event', 'museum', 'battle']);
      for (const len of [40, 47, 60]) {
        const plain = u2.world.areas.find((x) => ['labyrinth', 'battle', 'event', 'island', 'tower'].includes(x.kind)); u2.area = plain; g.playerPos = W.posOf(...plain.floorCells[Math.floor(plain.floorCells.length / 2)]); u2.enemies = []; u2.pickups = []; u2.cases = []; u2.bus = null; u2.phase = 'play';
        u2.worldTime = len; u2.lastWorld = false; u2.busElapsed = 0; u2.busAt = len - T.BUS_APPEARS[1]; t.played = []; let from = null; let gone = null;
        await t.frames(len - 6, 1 / 30, () => { t.keep(u2); u2.enemies = []; const b = u2.bus; if (b && b.stage === 'waiting' && from === null) from = u2.worldTime; if (from !== null && !u2.bus && gone === null) { gone = u2.worldTime; return false; } });
        if (from !== null && gone !== null) { o.wait = [Math.min(o.wait[0], from - gone), Math.max(o.wait[1], from - gone)]; o.left.push(Math.round(gone * 10) / 10); }
        o.sound = t.played.filter(([n]) => n === 'ut_bus_leave').length;
      }
      // One you are getting on takes you; one gone is gone, whatever time you win.
      const put = (left) => { const plain = u2.area; u2.worldTime = left; u2.bus = { area: plain, pos: [g.playerPos[0] + 9, g.playerPos[1]], stage: 'waiting', t: 0, voice: null, rideVoice: null, pullVoice: null, doorVoice: null, ride: 5, goal: null }; };
      put(10.2); g.playerPos = [...u2.bus.pos]; await t.frames(1 / 30); o.aboard = u2.place; await t.frames(1); o.still = u2.place === 'bus' && !!u2.bus; for (let i = 0; i < 400 && u2.place === 'bus'; i++) await t.frames(1 / 30); await t.frames(4); o.off = u2.place;
      put(10.1); await t.frames(0.3); o.left10 = u2.bus === null; u2.worldTime += 30; await t.frames(1); o.notBack = u2.bus === null;
      put(10.1); t.played = []; const pl = u2.place; u2.place = 'seabed'; g._utBusClock(0.2); u2.worldTime = 9; g._utBusClock(0.03); o.seabed = u2.bus === null && !t.played.some(([n]) => n === 'ut_bus_leave'); u2.place = pl;
      // Pulling up while you are in a cave: it goes on, and the chime waits for you.
      const plain = u2.area; u2.worldTime = 50; u2.bus = { area: plain, pos: [...g.playerPos], stage: 'coming', t: 9, voice: null, rideVoice: null, pullVoice: null, doorVoice: null }; t.played = []; u2.sub = { place: 'cave' }; u2.place = 'cave'; for (let i = 0; i < 60; i++) g._utBusClock(1 / 30); const ch = () => t.played.filter(([n]) => n === 'ut_bus_chime').length; const before = [u2.bus.stage, ch()]; u2.sub = null; u2.place = 'world'; g._utBusClock(1 / 30); g._utBusClock(1 / 30); o.cave = before.join() === 'waiting,0' && ch() === 1; u2.bus = null;
      if (mode === 'world') { u2.lastWorld = true; u2.elapsed = T.RUN_SECONDS - 10.1; put(18); await t.frames(0.3); o.last = u2.bus === null; u2.lastWorld = false; }
    }
    return out;
  });
  for (const m of ['world', 'chaos']) { const o = r[m];
    check(o.short === 0 && o.bus > 0.7 * o.long && o.bus < o.long, `${m}: no bus in a world under forty seconds; one in most of the longer ones (${o.bus} in ${o.long} of ${o.n})`);
    check(o.left.length === 3 && o.left.every((x) => x > 9.8 && x <= 10) && o.wait[0] >= 19.8 && o.sound === 1, `${m}: it waits twenty seconds at least, and drives off with ten left (${o.wait.map((x) => x.toFixed(1))}; ${o.left})`);
    check(o.aboard === 'bus' && o.still && o.off === 'world', `${m}: getting on just before, you have your ride`);
    check(o.left10 && o.notBack && o.seabed && o.cave, `${m}: gone, it stays gone; nothing of it is heard on the seabed; its chime waits while you are in a cave (${[o.left10, o.notBack, o.seabed, o.cave]})`); }
  check(r.world.last, "in a run's last world it leaves ten seconds before the run ends");

  // ---- the ride
  await fresh();
  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const { T, W } = t; const out = {};
    for (const mode of ['world', 'chaos']) {
      const o = out[mode] = { rides: 0, passed: [], jump: 0, wrong: 0, heard: 0, areas: 0, loud: 0, hurt: 0, len: [9, 0], crossed: 0 };
      for (let k = 0; k < 4; k++) {
        const u = mode === 'chaos' ? await t.chaos() : await t.start(['labyrinth', 'event', 'battle', 'museum', 'tower', 'island']);
        const start = u.world.areas.find((x) => ['labyrinth', 'battle', 'event', 'tower'].includes(x.kind)); u.area = start; g.playerPos = W.posOf(...start.floorCells[30]); g._utRefreshRooms(); g._utListenerMix(); u.busAt = null; u.worldTime = 500; u.safe = 0; u.pickups = []; await t.frames(1); await t.sleep(700);
        const far = u.world.areas.slice().sort((x, y) => Math.hypot(y.centre[0] - start.centre[0], y.centre[1] - start.centre[1]) - Math.hypot(x.centre[0] - start.centre[0], x.centre[1] - start.centre[1]))[0];
        const goal = g._utBusGoal; g._utBusGoal = () => far; const cr = g._uaCrossed; let crossed = 0; g._uaCrossed = function (x, y) { crossed += 1; o.pair = x === start && y === far; return cr.call(this, x, y); };
        u.bus = { area: start, pos: [...g.playerPos], stage: 'waiting', t: 0, voice: null, rideVoice: null, pullVoice: null, doorVoice: null, ride: 5, goal: null }; g._utBoardBus();
        const seq = [start.id]; let last = [...g.playerPos]; let secs = 0; const best = new Map(); const hp = u.hp; const w0 = u.worldTime;
        for (let i = 0; i < 400 && u.place === 'bus'; i++) { await t.frames(1 / 30, 1 / 30); await t.sleep(4); if (u.bus && u.bus.stage === 'riding') { secs += 1 / 30; if (seq[seq.length - 1] !== u.area.id) seq.push(u.area.id); o.jump = Math.max(o.jump, Math.hypot(g.playerPos[0] - last[0], g.playerPos[1] - last[1]));
          for (const [id, s] of u.areaSounds) { const v = s.ambIn; if (v && v.busy) { const l = Math.max(v.l || 0, v.r || 0); if (id === u.area.id) best.set(id, Math.max(best.get(id) || 0, l)); else if (l > 0.01) o.wrong += 1; o.loud = Math.max(o.loud, l); } } } last = [...g.playerPos]; }
        g._utBusGoal = goal; g._uaCrossed = cr; o.rides += 1; o.passed.push(seq.length); o.len = [Math.min(o.len[0], secs), Math.max(o.len[1], secs)]; o.crossed = Math.max(o.crossed, crossed); if (u.hp < hp || u.worldTime < w0 - 0.2) o.hurt += 1;
        const adj = seq.every((id, i) => !i || u.world.areas[id].borders.some((b) => b.a === seq[i - 1] || b.b === seq[i - 1])); if (!adj || u.area !== far) o.wrong += 1;
        for (const id of seq) { if (u.world.areas[id].ambience) { o.areas += 1; if ((best.get(id) || 0) > 0.01) o.heard += 1; } }
      }
    }
    return out;
  });
  for (const m of ['world', 'chaos']) { const o = r[m];
    check(o.passed.some((n) => n >= 3) && o.wrong === 0 && o.jump < 12, `${m}: your seat goes from area to neighbouring area, all the way, with no jump (${o.passed} areas; ${o.jump.toFixed(1)} units in a frame at most; ${o.wrong})`);
    check(o.heard === o.areas && o.loud < 0.3, `${m}: each area with an air of its own is heard as you pass through it, as muffled as before (${o.heard} of ${o.areas}; ${o.loud.toFixed(2)})`);
    check(o.crossed <= 1 && o.pair && !o.hurt && o.len[0] >= 2.9 && o.len[1] <= 5.1, `${m}: passing through is not entering, nothing reaches you, the clock waits, three to five seconds (${o.crossed}, ${o.len.map((x) => x.toFixed(1))})`); }
  check(!errors.length, `no errors (${errors.slice(0, 3).join(' | ')})`);
} catch (e) { console.log('FAIL ' + (e && e.stack || e)); failures += 1; } finally { await browser.close(); }
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
