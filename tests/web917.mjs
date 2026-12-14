// Web 9.1.7 (Russell, 14 December 2026: in events "the turning is very finicky. It's hard to pick up items
// or ring a bell", and "even though you're in a cathedral some of the reverb was lost"):
//  - Reaching. Where an event turns, a forward step taken at a thing reaches it when the step ends within
//    EVENT_NEAR of it, if it lay within EVENT_NEAR_CONE of the way you faced as the step began. Until now
//    only its own square counted, and a step straight at a bell near its square's corner went past it.
//    A danger (a false bell, the exit of the dead) keeps its exact square; so does a step back or to the
//    side, a thing merely passed, and a step that was stopped.
//  - The echo of a looping sound is heard all round you and never turns (it had gone through the two wide
//    speakers, and facing east or west was one sound in the middle of the head), as loud as it was: each
//    echo turned up by its own amount (js/wetworker.js `round`, js/audio.js ECHO_ROUND).
// Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/web917.mjs http://localhost:8790
// It cannot hear: it checks what the game does, and renders or measures the sound.

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8790';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => { window.__elNoChests = true; });
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 180000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');

// An event of bells in a cathedral, as Call of Fate is: one real bell, two false ones.
const started = await page.evaluate(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const { checkEvent } = await import('./js/modes/events/schema.js');
  const eng = await import('./js/modes/events/engine.js');
  const G = window.__el.game;
  const [ev, errs] = checkEvent({ format: 1, id: 'web917-bells', enabled: true, name: 'Bells', description: 'Ring the true bell.',
    start: '2026-01-01T00:00:00Z', end: '2027-01-01T00:00:00Z', mission: 'decoys', room: 'cathedral', room_size: 55, ambience: 'cathedral',
    item: { theme: 'bell', name: 'bell', plural: 'bells', points: 5, min_distance: 10 },
    decoys: { real_first_level: 1, fakes_first_level: 2, rings_first_level: 3, rings_random: false, ring_every_seconds: 1.0, fake_closest: 8 } });
  if (errs.length || !ev) return { errs };
  G._toMenu(''); G.state = 'events_menu';
  G._eventLoadThenStart(ev);
  for (let i = 0; i < 400 && G.state !== 'event'; i++) await sleep(50);
  for (let i = 0; i < 100 && G.evClimbHold > 0; i++) G.frame(0.1);
  window.T = { NEAR: eng.EVENT_NEAR, CONE: eng.EVENT_NEAR_CONE, sleep,
    // Everything of the event far away, so only what a check places is near.
    clear: () => { [...G.evItems, ...G.evFakes].forEach((t, i) => { t.x = 4000 + 40 * i; t.y = 4000; }); for (const ex of [G.evExit, G.evDarkExit]) if (ex) { ex.x = -4000; ex.y = -4000; } },
    face: (rad) => { G._turnStop(); G._face(rad, true); },
    bearing: (dx, dy) => Math.atan2(dx, -dy) };
  return { errs: [], state: G.state, turns: G._evTurns(), items: G.evItems.length, fakes: G.evFakes.length, near: eng.EVENT_NEAR, cone: eng.EVENT_NEAR_CONE };
});
check(started.errs.length === 0 && started.state === 'event' && started.turns && started.items === 1 && started.fakes === 2, `an event of bells begins and turns (${JSON.stringify(started.errs)})`);
check(started.near > 2.13 && started.near < 3.0 && Math.abs(started.cone - Math.PI / 4) < 1e-9, `the rule: within ${started.near} units (less than one step of 3, more than a square's corner at 2.12), within ${Math.round(started.cone * 180 / Math.PI)} degrees of the way you faced`);

// ------------------------------------------------------------------ 1. the step that went past
const reach = await page.evaluate(async () => {
  const G = window.__el.game; const T = window.T; const out = {};
  const real = G.evItems[0]; const fake = G.evFakes[0];
  const at = (x, y) => { G.playerPos = [x, y]; G.evAim = null; G.evLastStep = [0, -1]; };
  // The real bell in the square to the east, near its north-west corner: you face it and step.
  T.clear(); at(0, 0); real.x = 1.6; real.y = -1.4;
  T.face(T.bearing(1.6, -1.4));
  const before = G.evCollected;
  G.input('up'); out.pos = [...G.playerPos]; out.inSquare = Math.abs(1.6 - G.playerPos[0]) <= 1.5 && Math.abs(-1.4 - G.playerPos[1]) <= 1.5;
  out.dist = Math.hypot(1.6 - G.playerPos[0], -1.4 - G.playerPos[1]);      // (from where the bell stood: once rung it flies off)
  G.frame(1 / 30);
  out.rung = G.evCollected - before; out.state1 = G.state;
  // (It flies off; brought down at once for the next checks.)
  for (let i = 0; i < 80 && (real.flying || (G.evFlights || []).length); i++) G.frame(0.1);
  // The same step taken at a false bell: nothing. Then into its own square: the run would end, so only looked at.
  T.clear(); at(0, 0); fake.x = 1.6; fake.y = -1.4; T.face(T.bearing(1.6, -1.4));
  G.input('up'); G.frame(1 / 30);
  out.fakeNear = { state: G.state, wanted: G.evSteppedOnto([fake.x, fake.y]), danger: G.evSteppedOnto([fake.x, fake.y], 3.0, true) };
  T.clear(); at(0, 0); T.face(0); G.input('up');
  out.fakeSquare = G.evSteppedOnto([G.playerPos[0] + 1.2, G.playerPos[1] - 1.2], 3.0, true);
  // A step back toward it, and a sidestep toward it: only its own square counts.
  T.clear(); at(0, 0); T.face(T.bearing(-1.6, 1.4)); G.input('down');
  out.back = { pos: [...G.playerPos], reached: G.evSteppedOnto([1.6, -1.4]) };
  T.clear(); at(0, 0); T.face(T.bearing(1.6, -1.4) - Math.PI / 2); G.input('side_right');
  out.side = { pos: [...G.playerPos], reached: G.evSteppedOnto([1.6, -1.4]) };
  // A thing you pass, outside the cone of the way you face: not reached, though it is as near.
  T.clear(); at(0, 0); T.face(0); G.input('up');
  out.passed = { ahead: G.evSteppedOnto([2.2, -3.5]), aside: G.evSteppedOnto([2.2, -1.9]), asideDist: Math.hypot(2.2 - G.playerPos[0], -1.9 - G.playerPos[1]) };
  // A step the room's edge stops: taken at nothing.
  T.clear(); at(0, -54); T.face(0); G.input('up');
  out.stopped = { pos: [...G.playerPos], reached: G.evSteppedOnto([1.2, -55.9]), aim: G.evAim };
  // Moved since by something else (a slide, a teleport): the step no longer counts.
  T.clear(); at(0, 0); real.x = 4000; T.face(T.bearing(1.6, -1.4)); G.input('up');
  const had = G.evSteppedOnto([1.6, -1.4]); G.playerPos = [G.playerPos[0] + 0.5, G.playerPos[1]];
  out.moved = { had, after: G.evSteppedOnto([1.6 + 0.5, -1.4]) };
  T.clear(); at(0, 0);
  return out;
});
check(reach.pos.join() === '3,-3' && !reach.inSquare && reach.dist < 2.5 && reach.rung === 1 && reach.state1 === 'event',
  `the bell in the square beside you, near its corner: you face it and step, the step goes past its square (${reach.dist.toFixed(2)} units from it), and it is rung all the same`);
check(reach.fakeNear.state === 'event' && reach.fakeNear.wanted === true && reach.fakeNear.danger === false, 'the same step taken at a false bell does nothing: a danger is reached only in its own square');
check(reach.fakeSquare === true, 'in its own square a danger is reached, as it always was');
check(reach.back.reached === false && reach.side.reached === false, `a step back or a sidestep toward a thing reaches it only in its own square (back to ${reach.back.pos}, side to ${reach.side.pos})`);
check(reach.passed.ahead === true && reach.passed.aside === false && reach.passed.asideDist < 2.5, `a thing ahead of the way you face is reached; one as near but off to the side (${reach.passed.asideDist.toFixed(2)} units) is only passed`);
check(reach.stopped.pos.join() === '0,-54' && reach.stopped.reached === false && reach.stopped.aim === null, 'a step the edge of the room stops reaches nothing');
check(reach.moved.had === true && reach.moved.after === false, 'moved on since by something other than the step, the step no longer counts');

// ------------------------------------------------------------------ 2. a player who faces the bell and steps, 600 bells
const walk = await page.evaluate(async () => {
  const G = window.__el.game; const T = window.T;
  T.clear();
  let seed = 917; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const stepSound = G.audio.play.bind(G.audio); G.audio.play = () => null;       // (silent: thousands of steps)
  const run = (exact, quick) => {
    let never = 0; let extra = 0; let n = 0;
    for (let b = 0; b < 600; b++) {
      const d = 10 + 30 * rnd(); const a = 2 * Math.PI * rnd();
      const tx = d * Math.sin(a); const ty = -d * Math.cos(a);
      G.playerPos = [0, 0]; G.evAim = null;
      const best = Math.max(Math.abs(Math.round(tx / 3)), Math.abs(Math.round(ty / 3)));
      let got = false; let steps = 0;
      for (; steps < 60 && !got;) {
        let f = T.bearing(tx - G.playerPos[0], ty - G.playerPos[1]);
        if (quick) f = Math.round(f / (Math.PI / 6)) * (Math.PI / 6);
        G.tn.face = ((f % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        G.input('up'); steps += 1;
        got = G.evSteppedOnto([tx, ty], 3.0, exact);
      }
      if (!got) never += 1; else { extra += steps - best; n += 1; }
    }
    return { never, extra: n ? extra / n : 0 };
  };
  const out = { oldSlide: run(true, false), oldQuick: run(true, true), slide: run(false, false), quick: run(false, true) };
  G.audio.play = stepSound; G.playerPos = [0, 0]; G.evAim = null; T.face(0);
  return out;
});
check(walk.oldSlide.never > 20 && walk.oldQuick.never > 60, `by its own square alone (the rule until now), a player who faces the bell and steps never reaches ${walk.oldSlide.never} of 600 bells turning freely, ${walk.oldQuick.never} of 600 with quick turns`);
check(walk.slide.never === 0 && walk.quick.never === 0 && walk.slide.extra < 0.3 && walk.quick.extra < 0.3, `now the same player reaches every one (${walk.slide.never} and ${walk.quick.never} missed), in the fewest steps (${walk.slide.extra.toFixed(2)} and ${walk.quick.extra.toFixed(2)} more on average)`);

// ------------------------------------------------------------------ 3. the echo all round
const echo = await page.evaluate(async () => {
  const G = window.__el.game; const a = window.__el.audio; const T = window.T; const out = {};
  const au = await import('./js/audio.js');
  out.default = au.ECHO_ROUND;
  const real = G.evItems[0];
  T.clear(); G.playerPos = [0, 0]; T.face(0);
  const hold = () => { G.playerPos = [0, 0]; real.x = 0; real.y = -15; real.flying = false; };
  // Its echo is made in the background: started again until it has its own.
  for (let tries = 0; tries < 12; tries++) {
    hold(); if (real.channel) real.channel.stop(); real.channel = null; real.age = 0;
    for (let i = 0; i < 10; i++) { hold(); await T.sleep(100); }
    if (real.channel && real.channel.wet && real.channel.wet.buffer) break;
    await T.sleep(1500);
  }
  const v = real.channel;
  out.bell = v && v.wet ? { baked: !!v.wet.buffer, wide: !!v.wet.wide, panner: !!v.wet.panner, scale: v.wetScale, own: v.wet.buffer ? v.wet.buffer.__round : null, dryPanner: !!(v.dry && v.dry.panner) } : null;
  // Heard: the echo's two ears, facing north and facing east.
  const listen = async () => {
    const ctx = a.ctx; const g = ctx.createGain(); g.channelCount = 2; g.channelCountMode = 'explicit'; const sp = ctx.createChannelSplitter(2); g.connect(sp);
    const an = [ctx.createAnalyser(), ctx.createAnalyser()]; an.forEach((x, i) => { x.fftSize = 2048; sp.connect(x, i); });
    const w = real.channel.wet; const node = w.wide ? (w.wide.shelf || w.wide.lift) : (w.panner || w.merge);
    node.connect(g);
    const bl = new Float32Array(2048); const br = new Float32Array(2048); let ll = 0; let rr = 0; let lr = 0;
    for (let i = 0; i < 70; i++) { hold(); an[0].getFloatTimeDomainData(bl); an[1].getFloatTimeDomainData(br); for (let k = 0; k < 2048; k++) { ll += bl[k] * bl[k]; rr += br[k] * br[k]; lr += bl[k] * br[k]; } await T.sleep(43); }
    try { node.disconnect(g); } catch (e) { /* gone */ }
    return { level: Math.sqrt((ll + rr) / (70 * 2048)), alike: lr / Math.sqrt(ll * rr + 1e-30) };
  };
  if (out.bell && out.bell.baked) {
    T.face(0); await T.sleep(400); out.north = await listen();
    T.face(Math.PI / 2); await T.sleep(400); out.east = await listen();
    T.face(0);
  }
  // Every echo made so far: played all round at its own level, against the two speakers it used to have.
  const RATE = a.ctx.sampleRate;
  const side = (ctx, x, z) => { const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'linear'; p.refDistance = 1; p.maxDistance = 10000; p.rolloffFactor = 0; p.positionX.value = x; p.positionY.value = 0; p.positionZ.value = z; return p; };
  const power = async (buf, wide, th, gain) => {
    const ctx = new OfflineAudioContext(2, Math.round(RATE * Math.min(6, Math.max(3, buf.duration * 2))), RATE);
    const l = ctx.listener; l.forwardX.value = Math.sin(th); l.forwardY.value = 0; l.forwardZ.value = -Math.cos(th);
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; const g = ctx.createGain(); g.gain.value = gain; g.connect(ctx.destination);
    if (!wide) s.connect(g);
    else { const sp = ctx.createChannelSplitter(2); s.connect(sp); const w = side(ctx, -1, 0); const e = side(ctx, 1, 0); sp.connect(w, 0); sp.connect(e, 1); w.connect(g); e.connect(g); }
    s.start(0);
    const o = await ctx.startRendering(); const L = o.getChannelData(0); const R = o.getChannelData(1); let p = 0; const a0 = Math.floor(0.3 * RATE);
    for (let i = a0; i < L.length; i++) p += L[i] * L[i] + R[i] * R[i];
    return p / (L.length - a0);
  };
  out.echoes = [];
  for (const [key, buf] of [...a.loopWets].slice(0, 14)) {
    if (buf.numberOfChannels < 2 || !(buf.__round > 0)) { out.echoes.push({ key, round: buf.__round || null }); continue; }
    const round = await power(buf, false, 0, buf.__round);
    let wide = 0; for (const deg of [0, 45, 90, 135, 180]) wide += await power(buf, true, deg * Math.PI / 180, 1.2) / 5;
    out.echoes.push({ key, round: buf.__round, db: 10 * Math.log10(round / wide) });
  }
  return out;
});
check(echo.bell && echo.bell.baked && !echo.bell.wide && !echo.bell.panner && echo.bell.dryPanner, `a ringing bell's own echo is played plain, all round, through no speaker of its own (${JSON.stringify(echo.bell)}); the bell itself is still placed`);
check(echo.bell && echo.bell.own >= 1 && echo.bell.own <= 2.4 && Math.abs(echo.bell.scale - echo.bell.own) < 1e-9, `it is turned up by its own amount, worked out as it was made: ${echo.bell && echo.bell.own && echo.bell.own.toFixed(2)} (${echo.default} stands in for an echo without one)`);
check(echo.north && echo.east && Math.abs(echo.east.alike) < 0.6 && Math.abs(echo.east.alike - echo.north.alike) < 0.15 && Math.abs(20 * Math.log10(echo.east.level / echo.north.level)) < 1.5,
  `heard: facing east the echo is no longer one sound in the middle of the head (the two ears alike ${echo.east && echo.east.alike.toFixed(2)}; it was 1.00), and it is the same facing north (${echo.north && echo.north.alike.toFixed(2)}), as loud both ways`);
const dbs = echo.echoes.filter((e) => typeof e.db === 'number').map((e) => e.db).sort((x, y) => x - y);
const mid = dbs.length ? dbs[Math.floor(dbs.length / 2)] : 99;
check(dbs.length >= 5 && dbs.every((d) => Math.abs(d) < 2.0) && Math.abs(mid) < 1.0,
  `as loud as it was: ${dbs.length} echoes rendered all round at their own level against the two speakers they had, heard from five facings: ${dbs.map((d) => d.toFixed(1)).join(', ')} dB`);

// ------------------------------------------------------------------ 4. the same in a walking mode
const std = await page.evaluate(async () => {
  const G = window.__el.game; const a = window.__el.audio; const T = window.T;
  G._stopRunSounds(); G.runId += 1; G.state = 'menu'; G._refreshMenu();
  G.menuIndex = G._menuGoto('standard'); G.input('enter'); G.frame(1 / 30);
  const seen = [];
  for (let i = 0; i < 60; i++) {
    await T.sleep(250);
    for (const v of a.live) if (v.loop && v.wet && v.wet.buffer && !seen.some((s) => s.name === v.name)) seen.push({ name: v.name, wide: !!v.wet.wide, panner: !!v.wet.panner, scale: v.wetScale });
    if (seen.length >= 1 && i > 12) break;
    // (An echo is made in the background; a new level starts its sounds again with it.)
    if (i % 12 === 11 && !seen.length) { G._stopRunSounds(); G.runId += 1; G.state = 'menu'; G._refreshMenu(); G.menuIndex = G._menuGoto('standard'); G.input('enter'); G.frame(1 / 30); }
  }
  const any = [...a.live].filter((v) => v.wet && v.wet.wide).length;
  G._stopRunSounds(); G.runId += 1; G.state = 'menu'; G._refreshMenu();
  return { seen, any };
});
check(std.seen.length >= 1 && std.seen.every((s) => !s.wide && !s.panner && s.scale >= 1 && s.scale <= 2.4) && std.any === 0,
  `Standard: a looping sound's echo is all round too, through no speaker (${std.seen.map((s) => s.name + ' x' + s.scale.toFixed(2)).join(', ')})`);

check(errors.length === 0, 'no page errors: ' + errors.join(' | '));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
