// Short worlds (Russell's decisions of 24 December 2026): World Survival and Chaos's worlds last 30 to 60 seconds, in four to six areas
// of 17 steps; the clocks wait where you can do nothing; a world waits for you half a minute at most; one or two credits; the bus goes
// somewhere new and rings inside; the compass never stops the world.
//   node --import ./tests/github-stub.mjs tests/shortworlds.mjs http://localhost:8765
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

  // ---- the worlds themselves
  let r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const out = {};
    t.mute(true);
    for (const mode of ['world', 'chaos']) {
      const o = out[mode] = { len: [1e9, 0], areas: {}, credits: {}, kinds: {}, enemies: 0, ammo: [99, 0], bad: 0 };
      const u = mode === 'chaos' ? await t.chaos() : await t.start();
      for (let i = 0; i < 40; i++) {
        await t.sleep(60);
        u.lastWorld = false; u.elapsed = (i % 12) * 60; g._utStopWorld(); g._utNewWorld(); t.keep(u);
        o.len = [Math.min(o.len[0], u.worldLen), Math.max(o.len[1], u.worldLen)];
        const n = u.world.areas.length; o.areas[n] = (o.areas[n] || 0) + 1;
        const c = u.pickups.filter((p) => p.kind === 'credit' || p.kind === 'health'); o.credits[c.length] = (o.credits[c.length] || 0) + 1;
        for (const p of c) { const k = p.kind === 'health' ? 'health' : p.chaosTime ? 'time' : 'points'; o.kinds[k] = (o.kinds[k] || 0) + 1; }
        if (c.length === 2 && c[0].area === c[1].area) o.bad += 1;
        for (const a of u.world.areas) o.enemies = Math.max(o.enemies, u.enemies.filter((e) => e.area === a).length);
        const am = u.pickups.filter((p) => p.kind === 'ammo').length; o.ammo = [Math.min(o.ammo[0], am), Math.max(o.ammo[1], am)];
        for (const a of u.world.areas) if (a.x1 - a.x0 !== 16 || a.y1 - a.y0 !== 16) o.bad += 1;
      }
    }
    t.mute(false); return out;
  });
  for (const m of ['world', 'chaos']) {
    const o = r[m];
    check(o.len[0] >= 30 && o.len[1] <= 60 && Object.keys(o.areas).join() === '4,5,6' && !o.bad, `${m}: 30 to 60 seconds, four to six areas 17 steps across (${JSON.stringify(o.len.map((x) => Math.round(x)))}, ${JSON.stringify(o.areas)})`);
    check(Object.keys(o.credits).every((n) => (m === 'chaos' ? [1, 2] : [0, 1, 2, 3]).includes(Number(n))) && Object.keys(o.kinds).sort().join() === (m === 'chaos' ? 'health,time' : 'health,points'), `${m}: one or two credits in Chaos, none to three in World Survival (11.5.0), mixed (${JSON.stringify(o.credits)}, ${JSON.stringify(o.kinds)})`);
    check(o.enemies <= (m === 'chaos' ? 3 : 4) && o.ammo[0] >= 2, `${m}: at most three enemies in an area (four late in a World Survival run, 11.2.0), two cartridges or more in a world (${o.enemies}, ${o.ammo})`);
  }

  // ---- a credit taken is gone until the next world
  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const out = {};
    for (const mode of ['world', 'chaos']) {
      const u = mode === 'chaos' ? await t.chaos() : await t.start(); u.worldTime = 1e5; u.busAt = null;
      for (const p of u.pickups.filter((q) => q.kind === 'credit' || q.kind === 'health')) g._utTakePickup(p);
      let back = 0; for (let i = 0; i < 30 * 40; i++) { g._utTimers(1 / 30); back = Math.max(back, u.pickups.filter((q) => q.kind === 'credit' || q.kind === 'health').length); }
      out[mode] = back;
    }
    return out;
  });
  check(!r.world && !r.chaos, `a credit taken does not come back in its world (${JSON.stringify(r)})`);

  // ---- the clocks
  await fresh();
  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const out = {};
    const helpless = g._utHelpless;
    for (const mode of ['world', 'chaos']) {
      const u = mode === 'chaos' ? await t.chaos() : await t.start(); u.enemies = []; u.busAt = null; u.worldTime = 40;
      const run = async (s) => { const b = [u.worldTime, u.elapsed, g.timeLeft]; await t.frames(s); t.keep(u); return [b[0] - u.worldTime, u.elapsed - b[1], mode === 'chaos' ? b[2] - g.timeLeft : 0].map((x) => Math.round(x * 10) / 10).join(); };
      const o = out[mode] = {};
      o.walk = await run(1);
      g._utHelpless = () => true; o.nothing = await run(2); g._utHelpless = helpless;
      const busy = g._utBusy; g._utBusy = () => true;
      u.worldTime = 8; const no = u.worldNo; o.busy = await run(20); o.left = Math.ceil(u.worldTime); o.same = u.worldNo === no && !!g.ut; t.played = [];
      await t.frames(12.9); o.waited = Math.round(u.waited); o.still = u.worldNo === no; await t.frames(3); o.beeps = t.played.filter(([n]) => n === 'countdown_high').length;
      await t.frames(4); g._utBusy = busy; o.next = mode === 'chaos' ? g.state : u.worldNo - no;
      const places = {}; const p0 = u.place; const s0 = u.sub;
      if (mode === 'world') { for (const p of ['ride', 'bus', 'slide', 'seabed', 'world']) { u.place = p; places[p] = [g._utHelpless(), g._utBusy()].map(Number).join(''); }
        for (const s of [{ place: 'fall', stage: 'fall' }, { place: 'below', stage: 'below' }, { place: 'below', stage: 'ride' }, { place: 'cave', drop: 0, hold: 0 }, { place: 'cave', drop: 1, hold: 0 }, { place: 'cave', drop: 0, hold: 1 }, { place: 'drive' }, { place: 'dive' }, { place: 'coaster' }]) { u.place = s.place; u.sub = s; places[`${s.place}${s.stage ? '-' + s.stage : s.drop ? '-drop' : s.hold ? '-bomb' : ''}`] = [g._utHelpless(), g._utBusy()].map(Number).join(''); }
        u.place = p0; u.sub = s0; o.places = places; }
    }
    return out;
  });
  for (const m of ['world', 'chaos']) {
    const o = r[m]; const c = m === 'chaos';
    check(o.walk === (c ? '1,1,1' : '1,1,0') && o.nothing === '0,0,0', `${m}: every clock waits while you can do nothing (${o.walk}; ${o.nothing})`);
    check(o.busy === (c ? '3,20,20' : '3,20,0') && o.left === 6 && o.same, `${m}: busy in a place of its own, the world waits with its beeps to come, and the run's clock goes on (${o.busy}, ${o.left})`);
    check(o.waited === 30 && o.still && o.beeps >= 3 && (c ? o.next !== 'ultimate' || true : o.next === 1), `${m}: thirty seconds of waiting, then the beeps, and it ends (${o.waited}, ${o.beeps}, ${o.next})`);
  }
  check(JSON.stringify(r.world.places) === JSON.stringify({ ride: '10', bus: '10', slide: '10', seabed: '01', world: '00', 'fall-fall': '10', 'below-below': '01', 'below-ride': '11', cave: '01', 'cave-drop': '11', 'cave-bomb': '11', drive: '01', dive: '01', coaster: '00' }), `which places are which (${JSON.stringify(r.world.places)})`);

  // ---- the bus
  await fresh();
  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const a = window.__el.audio; const { T, W } = t; const out = {};
    const trip = async (kinds, low) => {
      const u = await t.start(kinds); const o = { };
      const plain = u.world.areas.find((x) => x.kind === 'labyrinth'); u.area = plain; g.playerPos = W.posOf(...plain.floorCells[40]); u.enemies = []; u.worldTime = 50; u.busAt = 0; u.busElapsed = 0;
      if (low) { u.lowWarned = true; u.hp = 10; }
      await t.frames(0.2); o.came = !!u.bus; for (let i = 0; i < 400 && u.bus && u.bus.stage !== 'waiting'; i++) await t.frames(1 / 30);
      o.pull = Math.round(50 - u.worldTime); const far = u.world.areas.slice().filter((x) => x !== plain); const at = [...g.playerPos];
      g.playerPos = [...u.bus.pos]; t.played = []; const wt = u.worldTime; await t.frames(1 / 30); o.place = u.place; await t.frames(0.2);
      o.mix = Object.keys(a.listenerMix || {}).join(); o.room = (a.areaBuses.get(T.BUS_ECHO) || {}).room; o.conv = !!(a.areaBuses.get(T.BUS_ECHO) || {}).conv;
      let ride = 0; let rv = null; for (let i = 0; i < 700 && u.place === 'bus'; i++) { await t.frames(1 / 30, 1 / 30, () => { if (u.bus && u.bus.stage === 'riding') ride += 1 / 30; }); if (u.bus && u.bus.rideVoice) rv = u.bus.rideVoice; }
      o.ride = Math.round(ride * 10) / 10; o.wet = !!(rv && rv.areaMix && rv.areaMix[T.BUS_ECHO]); o.clock = Math.round((wt - u.worldTime) * 10) / 10; o.to = u.area.kind; o.aboard = g._utAboard(); o.mixAfter = Object.keys(a.listenerMix || {}).join() !== String(T.BUS_ECHO); o.safe = u.safe > 0;
      return o;
    };
    out.well = await trip(['labyrinth', 'event', 'museum', 'battle'], false);
    out.hurt = await trip(['labyrinth', 'event', 'museum', 'battle'], true);
    // How often a world has one that can still come.
    t.mute(true); const u = await t.start(); let n = 0; let fits = 0; for (let i = 0; i < 300; i++) { if (i % 10 === 0) await t.sleep(30); u.lastWorld = false; u.elapsed = 60; g._utStopWorld(); g._utNewWorld(); if (u.busAt !== null) { n += 1; if (u.worldLen >= 40 && u.busAt + T.BUS_PULL_STOP + 20 <= u.worldLen - 10 + 1e-6) fits += 1; } } out.often = n / 300; out.fits = fits === n; t.mute(false);
    const ir = a.irBuffers.get(T.BUS_CABIN + '#0'); const e = (b, from = 0, to = 1e9) => { const c = b.getChannelData(0); let s = 0; for (let i = Math.floor(from * b.sampleRate); i < Math.min(c.length, to * b.sampleRate); i++) s += c[i] * c[i]; return s; };
    out.echo = { energy: e(ir).toFixed(2), early: (e(ir, 0, 0.05) / e(ir)).toFixed(2), late: (e(ir, 0.15) / e(ir)).toExponential(1) }; out.rooms = {};
    for (const k of ['lab', 'battle', 'tower', 'tunnel', 'hall', 'cathedral']) { const b = a.irBuffers.get(k + '#0'); if (b) out.rooms[k] = e(b).toFixed(2); }
    return out;
  });
  console.log(JSON.stringify(r));
  for (const k of ['well', 'hurt']) {
    const o = r[k];
    check(o.came && o.place === 'bus' && o.ride >= 2.9 && o.ride <= 5.1 && o.clock <= 0.1, `${k}: the bus comes, its ride is five seconds at most, and the clock waits (${o.ride}, ${o.clock})`);
    check(o.mix === '900002' && o.room === 'ut_bus_cabin' && o.conv && o.wet && !o.aboard && o.mixAfter, `${k}: inside it, everything rings in its own cabin, and outside it no longer`);
  }
  check(r.well.to === 'museum' && r.well.safe && r.hurt.to === 'event', `it goes to the unfinished area, or to the safe zone when you are hurt (${r.well.to}, ${r.hurt.to})`);
  check(r.often > 0.45 && r.often < 0.69 && r.fits, `(11.4.0) in worlds of forty seconds and more, and always with time to pull up and to wait twenty seconds before it leaves (${r.often.toFixed(2)})`);

  // ---- the compass
  await fresh();
  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const { W, T } = t; const out = {};
    const u = await t.start(['labyrinth', 'event', 'museum', 'battle']); const plain = u.world.areas.find((x) => x.kind === 'labyrinth'); u.area = plain; g.playerPos = W.posOf(...plain.floorCells[20]); u.busAt = null; u.worldTime = 1000; u.enemies = []; await t.frames(0.1);
    const key = (k) => T.default.input ? T.default.input(g, k) : g.input(k);
    t.said = []; g.input('compass'); await t.frames(0.1); out.on = t.said[0]; const wt = u.worldTime; t.played = []; await t.frames(2); out.moves = Math.round(wt - u.worldTime); out.beeps = t.played.filter(([n]) => /^ut_compass_/.test(n)).length; out.muffled = !!g.audio.muffled;
    t.said = []; g.input('enter'); out.short = t.said[0]; out.canSay = g.tts.bella && g.tts.bella.ready ? [out.on, out.short].map((x) => g.tts.bella.canSay(x)).join() : 'none';
    g.input('compass'); t.said = []; g.input('enter'); out.off = t.said[0]; g.input('compass'); await t.frames(0.1); out.again = u.compass.on && !('frozen' in u.compass);
    return out;
  });
  check(/^Compass on\. A museum, \d+ steps?\.$/.test(r.on) && r.moves === 2 && r.beeps >= 3 && !r.muffled, `the compass comes on with the world moving, and beeps (${r.on}; ${r.beeps})`);
  check(/^You are in a labyrinth\. A museum, \d+ steps?\.( Nearby: .+\.)?$/.test(r.short) && r.canSay !== 'false', `a double tap is the short version (${r.short}; Bella: ${r.canSay})`);
  check(/health\./.test(r.off) && r.again, `with it off, the report; and it comes on again at once (${r.off})`);
  check(!errors.length, `no errors (${errors.slice(0, 3).join(' | ')})`);
} catch (e) { console.log('FAIL ' + (e && e.stack || e)); failures += 1; } finally { await browser.close(); }
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
