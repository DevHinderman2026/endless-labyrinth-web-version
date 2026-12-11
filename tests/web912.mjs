// Web 9.1.2 (11 December 2026): in Call of Fate, and every decoys event, the real bell flies.
// Russell's design, after Papa Sangre: a rung real bell does not jump to its new place in silence.
// A high laugh travels through the air from where it was to where it lands, over BELL_FLIGHT
// seconds; it lands with a thump; then, after the ring pause, it rings from its new place with its
// new note. On its last ring it flies off the same way, and the way out opens at the thump.
// Nothing can ring it in the air, and a pause holds it where it is.
//   node --import ./tests/github-stub.mjs tests/web912.mjs http://localhost:8771 [Call of Fate's file]
// Without the file, a decoys event made from the defaults is played.

import { chromium } from 'playwright';
import fs from 'fs';

const base = process.argv[2] || 'http://localhost:8765';
const cof = process.argv[3] || null;
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 180000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
check(true, 'game started');

// Start an event: the defaults with changes by path, or a whole event's data (as tests/web910.mjs).
async function start(mission, changes = {}, data = null) {
  return page.evaluate(async ({ mission, changes, data }) => {
    const { DEFAULTS, checkEvent } = await import('./js/modes/events/schema.js');
    const G = window.__el.game;
    let d = data;
    if (!d) {
      d = structuredClone(DEFAULTS);
      Object.assign(d, { id: 'test-event', name: 'Test', mission, start: '2026-01-01T00:00:00Z', end: '2027-01-01T00:00:00Z' });
      for (const [p, v] of Object.entries(changes)) {
        const parts = p.split('.'); let o = d;
        for (const k of parts.slice(0, -1)) o = o[k];
        o[parts[parts.length - 1]] = v;
      }
    }
    delete d.signature;
    const [ev, errs] = checkEvent(d);
    if (errs.length || !ev) return { errs };
    if (G.state === 'event') G.triggerGameOver();
    G._toMenu('');
    G.state = 'events_menu';
    G._eventLoadThenStart(ev);
    for (let i = 0; i < 300 && G.state !== 'event'; i++) await new Promise((res) => setTimeout(res, 50));
    for (let i = 0; i < 100 && G.evClimbHold > 0; i++) G.frame(0.1);
    return { state: G.state, errs: [] };
  }, { mission, changes, data });
}

// Runs in the page with: G, the game; T, the test's own state (kept between calls); and helpers.
const inGame = (src) => page.evaluate((src) => {
  const G = window.__el.game;
  const T = window.__t912 || (window.__t912 = { now: 0, plays: [] });
  if (!T.spy) {
    // Every sound played from here on is noted with the game's own time (the frames run here).
    T.spy = true;
    const was = G.audio.play;
    G.audio.play = (name, opts) => { T.plays.push({ name, at: opts && opts.at ? [...opts.at] : null, t: T.now }); return was(name, opts); };
  }
  const frame = (dt = 1 / 60) => { G.frame(dt); if (!G.isPaused) T.now += dt; };
  // Stand in a thing's square, as a step onto it leaves you.
  const standOn = (x, y) => { G.playerPos = [Math.round(x / 3) * 3, Math.round(y / 3) * 3]; G.evLastStep = [0, -1]; };
  return new Function('G', 'T', 'frame', 'standOn', src)(G, T, frame, standOn);
}, src);

let st;
if (cof && fs.existsSync(cof)) {
  const data = JSON.parse(fs.readFileSync(cof, 'utf8'));
  data.start = '2026-01-01T00:00:00Z'; data.end = '2027-01-01T00:00:00Z';
  st = await start(null, {}, data);
  check(st.state === 'event', `Call of Fate starts: ${JSON.stringify(st)}`);
} else {
  st = await start('decoys', { 'decoys.rings_first_level': 2, 'decoys.real_first_level': 1, 'decoys.real_per_level': 0, 'decoys.real_most': 1 });
  check(st.state === 'event', `a decoys event starts: ${JSON.stringify(st)}`);
}

const consts = await page.evaluate(async () => (await import('./js/modes/events/engine.js')).BELL_FLIGHT);
check(consts === 1.5, `BELL_FLIGHT is 1.5 seconds: ${consts}`);

// ------------------------------------------------------------ a ring that is not the last
let r = await inGame(`
  // The false bells are set aside (stepping on one ends the run); the real one is to be rung twice.
  for (const f of G.evFakes) { if (f.channel) f.channel.stop(); }
  G.evFakes = [];
  const bell = G.evItems[0];
  if (!bell) return { none: true };
  bell.hits = 2;
  for (let i = 0; i < 400 && !bell.channel; i++) frame();          // until it is ringing
  T.bell = bell;
  const out = { laugh: G.evBellLaugh, thump: G.evBellThump, pickup: G.evPickup, ringing: !!bell.channel, exitBefore: !!G.evExit };
  // Both sounds were unpacked with the event, so neither is late or left out when first played.
  out.laughReady = G.audio.buffers.has('dry:' + G.evBellLaugh); out.thumpReady = G.audio.buffers.has('dry:' + G.evBellThump);
  out.pack = G.audio.has('evt_bell_laugh') && G.audio.has('evt_bell_thump');
  const old = [bell.x, bell.y];
  const before = G.evCollected;
  standOn(bell.x, bell.y);
  T.plays.length = 0;
  frame();                                                          // the ring
  T.rungAt = T.now;
  out.rang = G.evCollected - before;
  out.flights = G.evFlights.length;
  const fl = G.evFlights[0];
  if (!fl) return out;
  T.fl = fl;
  out.old = old; out.to = [...fl.to]; out.from = [...fl.from];
  out.bellAtNew = bell.x === fl.to[0] && bell.y === fl.to[1];
  out.moved = Math.hypot(fl.to[0] - old[0], fl.to[1] - old[1]);
  out.flying = bell.flying === true;
  out.silent = bell.channel === null;
  out.voice = !!fl.channel && !fl.channel.stopped;
  out.played = T.plays.map((p) => p.name);
  out.pickupAt = (T.plays.find((p) => p.name === G.evPickup) || {}).at;
  out.note = bell.note;
  // In the air: where the laugh is, a few times on the way.
  out.path = [];
  const along = () => {
    const d = Math.hypot(fl.to[0] - fl.from[0], fl.to[1] - fl.from[1]) || 1;
    const a = Math.hypot(fl.pos[0] - fl.from[0], fl.pos[1] - fl.from[1]);
    const b = Math.hypot(fl.pos[0] - fl.to[0], fl.pos[1] - fl.to[1]);
    return { t: +fl.t.toFixed(3), gone: +(a / d).toFixed(3), onLine: Math.abs(a + b - d) < 1e-6 };
  };
  out.path.push(along());
  for (let i = 0; i < 30; i++) frame();                             // half a second
  out.path.push(along());
  // Mid-flight, nothing can be rung: not where it was, not where it is going, not where it is now.
  const c0 = G.evCollected;
  standOn(old[0], old[1]); frame();
  standOn(bell.x, bell.y); frame();
  standOn(fl.pos[0], fl.pos[1]); frame();
  out.rungInAir = G.evCollected - c0;
  out.hitsInAir = bell.hits;
  out.flightsInAir = G.evFlights.length;
  // A turn in the air: the laugh goes on, and swings with you.
  standOn(old[0], old[1]);
  const vol = () => { const v = fl.channel; return v ? [v.left, v.right, v.l, v.r, v.volL, v.volR].filter((x) => typeof x === 'number') : []; };
  out.levelsBefore = vol();
  G.input('right'); for (let i = 0; i < 12; i++) frame();
  out.levelsAfter = vol();
  out.face = Math.round(G.tn.face * 180 / Math.PI);
  out.voiceAfterTurn = !!fl.channel && !fl.channel.stopped;
  out.path.push(along());
  out.thumpEarly = T.plays.some((p) => p.name === G.evBellThump);
  out.stateMid = G.state;
  return out;
`);
check(!r.none && r.ringing && r.rang === 1, `stepping onto the real bell rings it: ${JSON.stringify({ rang: r.rang, ringing: r.ringing })}`);
check(r.played && r.played.includes(r.pickup) && r.pickupAt && r.pickupAt[0] === r.old[0] && r.pickupAt[1] === r.old[1], `its ring sounds where it was, as before: ${JSON.stringify(r.played)}`);
check(r.flights === 1 && r.flying && r.silent && r.bellAtNew && r.moved > 3, `the bell stops ringing and is in the air, bound for a new place ${r.moved && r.moved.toFixed(1)} away`);
check(r.voice && r.played.includes(r.laugh) && !!r.laugh, `the laugh is playing: ${r.laugh}`);
check(r.laughReady && r.thumpReady && !!r.thump, `the laugh and the thump are unpacked and ready: ${r.laugh}, ${r.thump}`);
check(!r.pack || (r.laugh === 'event_beacon_file_evt_bell_laugh' && r.thump === 'event_pickup_file_evt_bell_thump'),
  r.pack ? 'the events4 pack is there, and its two recordings are the ones used' : 'the events4 pack is not there: the event library stands in');
check(r.from && r.from[0] === r.old[0] && r.from[1] === r.old[1], 'the laugh starts where the bell was');
check(r.path && r.path.every((p) => p.onLine) && r.path[0].gone < r.path[1].gone && r.path[1].gone < r.path[2].gone && r.path[1].gone > 0.3 && r.path[1].gone < 0.4,
  `the laugh moves smoothly from the old place toward the new one: ${JSON.stringify(r.path)}`);
check(r.rungInAir === 0 && r.hitsInAir === 1 && r.flightsInAir === 1, `nothing can be rung while it is in the air: ${JSON.stringify({ rung: r.rungInAir, hits: r.hitsInAir })}`);
check(r.voiceAfterTurn && r.face === 30 && r.stateMid === 'event', `the laugh goes on while you turn (facing ${r.face}): levels ${JSON.stringify(r.levelsBefore)} then ${JSON.stringify(r.levelsAfter)}`);
check(!r.thumpEarly, 'no thump before it lands');

// It lands: the thump at the new place after BELL_FLIGHT, then the ring pause, then it rings again.
r = await inGame(`
  const bell = T.bell; const fl = T.fl; const out = {};
  // (The flight's own clock is read: between two of these calls the page's own frames run too.)
  out.thumpTooSoon = false;
  for (let i = 0; i < 200 && G.evFlights.length; i++) {
    const was = fl.t;
    frame();
    if (T.plays.some((p) => p.name === G.evBellThump) && was + 1 / 60 < 1.5 - 1e-9) out.thumpTooSoon = true;
  }
  out.landedAfter = +fl.t.toFixed(3);
  const th = T.plays.filter((p) => p.name === G.evBellThump);
  out.thumps = th.length; out.thumpAt = th[0] && th[0].at;
  out.to = [...fl.to];
  out.flying = !!bell.flying; out.silentAtThump = bell.channel === null; out.age = bell.age;
  out.bellAt = [bell.x, bell.y];
  out.laughEnding = !fl.channel || fl.channel.stopped || fl.channel.fadingOut || fl.channel.ended;
  T.landedAt = T.now;
  let quiet = 0;
  for (; quiet < 400 && !bell.channel; quiet++) frame();
  out.rangAgainAfter = +(T.now - T.landedAt).toFixed(3);
  out.ringing = !!bell.channel;
  out.exit = !!G.evExit;
  out.hits = bell.hits;
  return out;
`);
check(r.thumps === 1 && r.thumpAt && r.thumpAt[0] === r.to[0] && r.thumpAt[1] === r.to[1] && r.bellAt[0] === r.to[0] && r.bellAt[1] === r.to[1],
  `one thump, at the new place, where the bell now is: ${JSON.stringify(r.thumpAt)}`);
check(r.landedAfter >= 1.5 && r.landedAfter < 1.6 && !r.thumpTooSoon, `it lands BELL_FLIGHT after the ring, and the thump is not early: ${r.landedAfter} s in the air`);
check(!r.flying && r.silentAtThump && r.laughEnding, `landed, it is still silent and the laugh is over: ${JSON.stringify({ age: r.age })}`);
check(r.ringing && r.rangAgainAfter >= 1.45 && r.rangAgainAfter < 1.6, `it rings again only after the ring pause: ${r.rangAgainAfter} s after the thump`);
check(!r.exit && r.hits === 1, 'no way out yet: one ring is left');

// ------------------------------------------------------------ the last ring, and a pause in the air
r = await inGame(`
  const bell = T.bell; const out = {};
  const old = [bell.x, bell.y];
  const before = G.evCollected;
  standOn(bell.x, bell.y);
  T.plays.length = 0;
  frame();
  T.rungAt = T.now;
  out.rang = G.evCollected - before;
  out.items = G.evItems.length;
  out.flights = G.evFlights.length;
  const fl = G.evFlights[0];
  if (!fl) return out;
  T.fl = fl;
  out.from = [...fl.from]; out.old = old; out.to = [...fl.to];
  out.far = Math.hypot(fl.to[0] - old[0], fl.to[1] - old[1]);
  out.exitAtRing = !!G.evExit;
  out.voice = !!fl.channel && !fl.channel.stopped;
  G.playerPos = [0, 0];
  for (let i = 0; i < 30; i++) frame();
  out.exitMid = !!G.evExit;
  // The game's own pause: the bell hangs in the air, and its laugh is held with every other sound.
  const t0 = fl.t; const p0 = [...fl.pos];
  G.input('pause');
  out.paused = G.isPaused;
  for (let i = 0; i < 180; i++) frame();                            // three seconds, paused
  out.heldT = fl.t === t0; out.heldPos = fl.pos[0] === p0[0] && fl.pos[1] === p0[1];
  out.voicePaused = !!fl.channel && fl.channel.paused === true;
  out.exitPaused = !!G.evExit; out.flightsPaused = G.evFlights.length;
  out.thumpPaused = T.plays.some((p) => p.name === G.evBellThump);
  G.input('pause');
  out.resumed = !G.isPaused;
  out.voiceResumed = !!fl.channel && fl.channel.paused !== true;
  // On to the landing, a frame at a time: the way out must open on the very frame of the thump.
  out.exitBeforeThump = false; out.openedWithThump = false;
  for (let i = 0; i < 200 && G.evFlights.length; i++) {
    frame();
    const thumped = T.plays.some((p) => p.name === G.evBellThump);
    if (G.evExit && !thumped) out.exitBeforeThump = true;
    if (thumped && G.evExit && !out.openedWithThump) out.openedWithThump = true;
  }
  out.landedAfter = +(T.now - T.rungAt).toFixed(3);
  const th = T.plays.filter((p) => p.name === G.evBellThump);
  out.thumps = th.length; out.thumpAt = th[0] && th[0].at;
  out.exit = !!G.evExit;
  out.exitRinging = !!(G.evExit && G.evExit.channel);
  out.exitGap = G.evExit ? Math.hypot(G.evExit.x - G.playerPos[0], G.evExit.y - G.playerPos[1]) : null;
  out.state = G.state;
  return out;
`);
check(r.rang === 1 && r.items === 0 && r.flights === 1 && r.voice, `the last ring: the bell is gone, and flies off laughing: ${JSON.stringify({ rang: r.rang, items: r.items, flights: r.flights })}`);
check(!r.exitAtRing && !r.exitMid, 'the way out does not open at the ring, nor while the bell is in the air');
check(r.paused && r.heldT && r.heldPos && r.voicePaused && !r.exitPaused && r.flightsPaused === 1 && !r.thumpPaused,
  `a pause holds the bell in the air and its laugh with it: ${JSON.stringify({ paused: r.paused, heldT: r.heldT, heldPos: r.heldPos, voicePaused: r.voicePaused })}`);
check(r.resumed && r.voiceResumed, 'resumed, the laugh carries on');
check(!r.exitBeforeThump && r.openedWithThump && r.exit && r.exitRinging && r.thumps === 1, `the way out opens at the thump, not before: ${JSON.stringify({ thumps: r.thumps, exit: r.exit })}`);
check(r.landedAfter >= 1.5 && r.landedAfter < 1.6, `it lands BELL_FLIGHT of playing time after the ring, the pause not counted: ${r.landedAfter} s`);
check(r.thumpAt && r.thumpAt[0] === r.to[0] && r.thumpAt[1] === r.to[1] && r.far > 3, `the thump is where it came down, ${r.far && r.far.toFixed(1)} from where it was rung`);
check(r.exitGap !== null && r.exitGap >= 7.4 && r.state === 'event', `the way out is in a place of its own, chosen as before (${r.exitGap && r.exitGap.toFixed(1)} from you)`);

// ------------------------------------------------------------ walking out starts the next level, with nothing left in the air
r = await inGame(`
  const out = { level: G.evLevel };
  standOn(G.evExit.x, G.evExit.y);
  frame();
  for (let i = 0; i < 100 && G.evClimbHold > 0; i++) G.frame(0.1);
  out.next = G.evLevel; out.flights = G.evFlights.length; out.bells = G.evItems.length; out.flying = G.evItems.some((t) => t.flying);
  out.state = G.state;
  G.triggerGameOver();
  return out;
`);
check(r.next === r.level + 1 && r.flights === 0 && r.bells >= 1 && !r.flying && r.state === 'event', `walking out starts the next level, its bell on the ground: ${JSON.stringify(r)}`);

check(errors.length === 0, `no page errors: ${errors.slice(0, 3).join(' | ')}`);
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
