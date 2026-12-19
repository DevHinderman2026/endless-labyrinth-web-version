// The Water Park (web 7.0.0): its parks, its clock, each attraction's token and its
// mistake, the gate to the next park, and the Water Park stage of Chaos Mode. Run:
// serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/park.mjs http://localhost:8790
// It cannot hear: it checks what plays, where, and what the game does.

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8790';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/api\.github|ERR_FAILED|CORS/.test(m.text())) errors.push(m.text()); });
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => { window.__elNoChests = true; });   // (7.2.17: no random chaos chests to upset the counts)
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 120000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
await page.evaluate(async () => {
  const g = window.__el.game; const a = window.__el.audio;
  const t = window.__t = { said: [], played: [], proto: Object.getPrototypeOf(g) };
  const play = a.play.bind(a);
  a.play = (name, opts) => { t.played.push(name); return play(name, opts); };
  const speak = g.tts.speak.bind(g.tts);
  g.tts.speak = (text, o) => { if (text) t.said.push(text); return speak(text, o); };
  t.frames = async (seconds, dt = 1 / 30) => { for (let i = 0; i < Math.round(seconds / dt); i++) { g.frame(dt); if (i % 15 === 0) await new Promise((r) => setTimeout(r, 1)); } };
  t.start = (key) => {
    if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); }
    g.menuIndex = g._menuGoto(key); g.input('enter'); g.frame(1 / 30);
  };
  // Face a place and walk to it, a step at a time (the frames between steps).
  // (inside: keep going inside an attraction, as under the water; otherwise stop on entering one.)
  t.walkTo = async (pos, near = 1.5, inside = false) => {
    const was = !!(g.pk && (g.pk.at || g.pk.ride)); const pk0 = g.pk;
    for (let i = 0; i < 200; i++) {
      const dx = pos[0] - g.playerPos[0]; const dy = pos[1] - g.playerPos[1];
      if (Math.hypot(dx, dy) < near) return true;
      g._turnStop(); g._face(Math.atan2(dx, -dy), true);
      g.input('up');
      g.frame(1 / 30);
      if (!g.pk || g.state !== 'park' || g.pk !== pk0) return true;
      if (!inside && !was && (g.pk.at || g.pk.ride)) return true;
      if (inside && !g.pk.at) return true;
    }
    return false;
  };
});

// ------------------------------------------------------------------ the menu and the start
const menu = await page.evaluate(() => window.__el.game._menuAllKeys());
check(menu.indexOf('park') === menu.indexOf('island') + 1 && menu.indexOf('cursed') === menu.indexOf('abyss') + 1, 'Water Park is last of Classic Modes, The Cursed Park after The Abyss in Dark Modes (8.3.0): ' + menu.join(', '));
const start = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t;
  t.start('park');
  await t.frames(1.0);
  const pk = g.pk;
  return { state: g.state, park: pk.park, count: pk.count, clock: Math.round(g.timeLeft), kinds: pk.attractions.map((x) => x.kind),
    amb: pk.amb && pk.amb.voice && pk.amb.voice.name, said: [...t.said], turns: g._turnsNow(),
    near: Math.min(...pk.attractions.map((x) => Math.hypot(x.pos[0], x.pos[1]))) };
});
check(start.state === 'park' && start.park === 1 && start.count === 3, `a run starts in park 1 with 3 attractions: ${start.kinds.join(', ')}`);
check(new Set(start.kinds).size === 3, 'the first park\'s three attractions are three different kinds');
check(start.clock >= 128 && start.clock <= 130, `park 1's clock is 40 + 3 x 30 = 130 seconds (7.1.1: back from 7.1.0's firmer clock): ${start.clock}`);
check(start.amb === 'wp_park', 'the park\'s own air plays');
check(start.said.includes('Level 1.'), 'the voice says the level: ' + start.said.join(' | '));
check(start.turns, 'the park turns with you');
check(start.near >= 23, 'no attraction is right where you start');

const sizes = await page.evaluate(async () => {
  const m = await import('./js/modes/park.js');
  return { a: [1, 2, 3, 6].map((p) => m.attractionsFor(p)), c: [1, 2, 3, 13, 20].map((p) => m.clockFor(p)),
    deal: [...Array(200)].map(() => m.dealKinds(5)).every((d) => new Set(d).size === 5), deal6: m.dealKinds(6),
    aim: m.PK_DUCK_AIM,
    far: { dive: m.PK_DIVE_TOKEN, pool: m.PK_POOL_R, wave: [1, 2, 20].map((p) => m.waveLongFor(p)) },
    kinds: m.PK_KINDS, ducks: [1, 2, 7, 20].map((p) => m.ducksFor(p)), dt: [1, 2, 9, 20].map((p) => +m.duckTimeFor(p).toFixed(2)) };
});
check(JSON.stringify(sizes.a) === '[3,4,5,8]', 'one more attraction in every park: ' + sizes.a.join(', '));
check(sizes.c[0] === 130 && sizes.c[1] === 40 + 29 * 4 && sizes.c[3] === 40 + 18 * 15 && sizes.c[4] === 40 + 18 * 22, 'the clock: 30 a park\'s attraction, one less each park, never under 18: ' + sizes.c.join(', '));
check(sizes.deal, 'every kind comes once before any comes twice');
check(Math.abs(Math.asin(sizes.aim) * 180 / Math.PI - 50) < 1, `7.1.3: the air rifle takes a duck up to about 50 degrees either side of straight ahead (was 37): ${(Math.asin(sizes.aim) * 180 / Math.PI).toFixed(1)}`);
check(sizes.far.dive[0] === 14 && sizes.far.dive[1] === 20 && sizes.far.pool === 24 && JSON.stringify(sizes.far.wave) === '[36,38,60]', `7.1.2: the tokens further out: the diving pool's 14 to 20 units from where you land (pool 24), the wave pool's 36 across, 2 more each park, at most 60: ${JSON.stringify(sizes.far)}`);
check(sizes.kinds.includes('duck') && sizes.kinds.length === 6 && sizes.kinds.includes('coaster'), 'six kinds of attraction, the duck stand (7.1.0) and the roller coaster (9.1.28) among them: ' + sizes.kinds.join(', '));
check(JSON.stringify(sizes.ducks) === '[4,5,10,10]' && JSON.stringify(sizes.dt) === '[7,7,7,7]', `four ducks in park 1, one more each park, at most ten; seven seconds to reach you in every park (7.2.17): ${sizes.ducks} / ${sizes.dt}`);

// ------------------------------------------------------------------ each attraction
// A park made of one kind at a time, so each can be played on its own.
async function only(kind) {
  return page.evaluate(async (kind) => {
    const g = window.__el.game; const t = window.__t;
    t.start('park');
    await t.frames(0.2);
    const pk = g.pk;
    for (const at of pk.attractions) if (at.voice) { at.voice.stop(); at.voice = null; }
    pk.attractions = [];
    g._pkLayout([kind]);
    pk.count = 1;
    t.played.length = 0; t.said.length = 0;
    return pk.attractions[0].pos;
  }, kind);
}

// ------------------------------------------------------------------ 7.0.1: hearing the park
const hear = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t;
  t.start('park');
  await t.frames(0.3);
  const pk = g.pk;
  for (const at of pk.attractions) if (at.voice) { at.voice.stop(); at.voice = null; }
  pk.attractions = [];
  g._pkLayout(['slide', 'dive', 'wave', 'bucket']);
  pk.count = 4;
  // Far from every one of them.
  g.playerPos = [400, 400];
  t.played.length = 0;
  await t.frames(6.0);
  const at = (k) => pk.attractions.find((a) => a.kind === k);
  const lvl = (v) => (v ? Math.max(v.l, v.r) : 0);
  const out = {
    room: g._currentRoom(), amb: +pk.amb.voice.l.toFixed(2),
    slide: +lvl(at('slide').voice).toFixed(2), waves: +lvl(at('wave').voice).toFixed(2), fill: at('bucket').phase === 'fill' && at('bucket').voice ? +lvl(at('bucket').voice).toFixed(2) : 1,   // (none for the one frame between a dump and the next fill)
    boards: t.played.filter((n) => n === 'wp_board').length, breaking: t.played.filter((n) => n === 'wp_wave').length,
  };
  // The hall's echo on the park's sounds (none under the water).
  const v = at('slide').voice;
  out.echo = !!(v && v.wet && v.wet.conv && v.wet.conv.key && v.wet.conv.key.startsWith('hall'));
  // (The park's air is a long recording, decoded as it is first played: at 48,000 a
  // second that takes a moment longer, so wait for it to begin.)
  for (let i = 0; i < 100 && !pk.amb.voice.dry; i++) await new Promise((r) => setTimeout(r, 50));
  out.ambEcho = !!(pk.amb.voice.wet && pk.amb.voice.wet.conv);
  return out;
});
check(hear.room === 'hall' && hear.echo && hear.ambEcho, `7.0.1: the park rings like a large hall, its attractions and its air in the hall's echo (${hear.room})`);
check(hear.amb === 0.55, `7.0.1: the park's air is lower, 0.55 (was 0.8): ${hear.amb}`);
check(hear.slide >= 0.29 && hear.waves >= 0.29 && hear.fill >= 0.17, `7.0.1: from the far end of the park every attraction is still heard: slide ${hear.slide}, waves ${hear.waves}, bucket ${hear.fill}`);
check(hear.boards >= 5, `7.0.1: the diving board bounces about once a second (${hear.boards} in six seconds)`);
check(hear.breaking >= 2, `7.0.1: the wave pool sounds a breaking wave every few seconds from the deck (${hear.breaking} in six seconds)`);

// ------------------------------------------------------------------ 7.0.1: the fence
const fence = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t;
  const lims = [];
  for (let i = 0; i < 20; i++) {
    t.start('park');
    await t.frames(0.1);
    const pk = g.pk;
    // Everything in the park stands inside the fence, with room to spare.
    let far = 0;
    for (const a of pk.attractions) {
      far = Math.max(far, Math.abs(a.pos[0]), Math.abs(a.pos[1]));
      if (a.token) far = Math.max(far, Math.abs(a.token[0]), Math.abs(a.token[1]));
    }
    lims.push({ lim: pk.limit, arena: g.arenaLimit, far });
  }
  const pk = g.pk;
  // Walk east until the fence stops you.
  g.playerPos = [pk.limit - 4, 0];
  g._face(Math.PI / 2);
  t.played.length = 0;
  for (let i = 0; i < 4; i++) g._pkWalk('up');
  const head = { pos: [...g.playerPos], buzz: t.played.filter((n) => n === 'boundary').length };
  // Met at a slant (north-east), you carry on north along it, in silence.
  g._face(Math.PI / 4);
  t.played.length = 0;
  const y0 = g.playerPos[1];
  g._pkWalk('up');
  const slant = { moved: y0 - g.playerPos[1], x: g.playerPos[0], buzz: t.played.filter((n) => n === 'boundary').length };
  const near = g.mode.surroundings(g, g.playerPos)[0]; const mid = g.mode.surroundings(g, [0, 0])[0];
  return { lims, lim: pk.limit, head, slant, near, mid };
});
check(fence.lims.every((x) => x.lim === x.arena && x.lim >= x.far + 9.9 && x.lim < 200), `7.0.1: every park has a fence round it, beyond its farthest attraction: ${fence.lims.slice(0, 5).map((x) => Math.round(x.lim)).join(', ')}`);
check(fence.head.buzz >= 1 && fence.head.pos[0] <= fence.lim + 1e-6, `7.0.1: walking into the fence buzzes and stops you (${fence.head.buzz} buzzes, ${fence.head.pos[0].toFixed(1)} of ${fence.lim.toFixed(1)})`);
check(fence.slant.moved > 1 && fence.slant.buzz === 0 && fence.slant.x <= fence.lim + 1e-6, `7.0.1: met at a slant, you slide along the fence (${fence.slant.moved.toFixed(1)} along)`);
check(fence.near > fence.mid, `7.0.1: the hall's echo grows near the fence (${fence.near.toFixed(2)} by it, ${fence.mid.toFixed(2)} in the middle)`);

// The slide: climb, straight down, splash, token (7.0.1: no steering).
await only('slide');
const slide = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const pk = g.pk;
  const at = pk.attractions[0];
  const bells0 = t.played.filter((n) => n === 'wp_bell').length;
  g.frame(1 / 30);
  const heard = t.played.includes('stairs_beacon') || (at.voice && at.voice.name === 'stairs_beacon');
  await t.walkTo(at.pos);
  const riding = !!pk.ride;
  const pauseBlocked = g.mode.blockPause(g);
  const clock0 = g.timeLeft;
  // (The last token goes straight on to the next park, with its own clock: the time is read just before.)
  const begin = g._pkBegin.bind(g); let clockAtEnd = null;
  g._pkBegin = (o) => { clockAtEnd = g.timeLeft; return begin(o); };
  let rideTime = 0;
  // Flicks and swipes on the way down do nothing.
  const pos0 = [...g.playerPos];
  let still = true;
  for (let i = 0; i < 30 * 40 && pk.ride; i++) {
    if (i % 10 === 5) { g.input(i % 20 === 5 ? 'left' : 'up'); if (pk.ride && (g.playerPos[0] !== pos0[0] || g.playerPos[1] !== pos0[1])) still = false; }
    g.frame(1 / 30); rideTime += 1 / 30;
  }
  g._pkBegin = begin;
  return { heard, riding, pauseBlocked, still, rideTime: +rideTime.toFixed(1), done: at.done, won: pk.won, exit: !!pk.exit, lost: +(clock0 - (clockAtEnd === null ? g.timeLeft : clockAtEnd) - rideTime).toFixed(1),
    played: [...new Set(t.played)], said: [...t.said], bells: t.played.filter((n) => n === 'wp_bell').length - bells0 };
});
check(slide.heard, 'the slide is heard by its staircase beacon');
check(slide.riding && slide.pauseBlocked, 'walking up to it starts the ride, and a pause waits until it is over');
check(slide.still && slide.rideTime > 5.4 && slide.rideTime < 6.0, `straight down: the climb and the ride take ${slide.rideTime} seconds, and nothing you do moves you`);
check(slide.played.includes('stairs_climb') && slide.played.includes('ut_slide') && slide.played.includes('evt_water_splash') && slide.played.includes('wp_token') && !slide.played.includes('boundary'),
  'the climb, the rush, the splash, the token: ' + slide.played.join(', '));
check(Math.abs(slide.lost) < 0.2, `the ride costs only its own time: ${slide.lost}`);
check(slide.done && slide.won === 1 && !slide.exit, 'the token is won at the splash, and with the park\'s only token there is no gate (7.2.17)');
check(!slide.said.includes('The exit is open.') && slide.bells === 0, 'no bell and nothing said about an exit (7.2.17): ' + slide.said.join(' | '));

// No gate (7.2.17): straight on to the next park, bigger.
const gate = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t;
  const n = g.pk;
  return { park: n.park, count: n.count, clock: Math.round(g.timeLeft), parks: n.parks, exit: !!n.exit, said: [...t.said], amb: n.amb && n.amb.voice && n.amb.voice.busy };
});
check(gate.park === 2 && gate.count === 4 && gate.parks === 1 && !gate.exit, `straight on: park 2, with 4 attractions, and no gate (parks finished: ${gate.parks})`);
check(Math.abs(gate.clock - (40 + 29 * 4)) <= 1, 'park 2\'s own clock, nothing carried on: ' + gate.clock);
check(gate.amb, 'the park\'s air plays on into the next park');
check(gate.said.includes('Level 2.'), 'the voice says level 2');

// The diving pool: out of breath first (the whistle), then the token.
await only('dive');
const dive = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const pk = g.pk;
  const at = pk.attractions[0];
  await t.frames(2.5);
  const board = t.played.includes('wp_board');
  await t.walkTo(at.pos);
  const diving = !!(pk.at && pk.at.kind === 'dive');
  await t.frames(0.6);
  const under = pk.at && pk.at.under && pk.at.under.name;
  const ping = pk.at && pk.at.ping && pk.at.ping.name;
  const c0 = g.timeLeft;
  await t.frames(16);
  const out = { saidD: [...t.said], board, diving, under, ping, back: !pk.at, lowAir: t.said.includes('Low air.'), whistle: t.played.includes('wp_whistle'),
    lost: +(c0 - g.timeLeft).toFixed(1), onBoard: Math.hypot(g.playerPos[0] - at.pos[0], g.playerPos[1] - at.pos[1]) < 0.01, done1: at.done };
  // Again: step off the board, back onto it, and swim to it.
  t.played.length = 0;
  g.frame(1 / 30);
  out.notAgain = !pk.at;
  g.playerPos = [at.pos[0] + 5, at.pos[1]]; g.frame(1 / 30);
  await t.walkTo(at.pos);
  await t.frames(0.6);
  const tok = pk.at && pk.at.token;
  if (tok) await t.walkTo(tok, 0.5, true);
  await t.frames(0.1);
  out.strokes = t.played.filter((n) => n.startsWith('ut_dive_stroke')).length;
  out.done = at.done; out.token = t.played.includes('wp_token');
  return out;
});
check(dive.board, 'the diving pool is heard by its board');
check(dive.diving && dive.under === 'underwater' && dive.ping === 'event_beacon_bell', 'walking onto the board dives in: the water all round, the token\'s bell');
check(dive.lowAir && dive.whistle && dive.back && dive.onBoard && !dive.done1, 'out of breath: Low air, then the whistle, and back up at the board without the token: ' + JSON.stringify([dive.lowAir, dive.whistle, dive.back, dive.onBoard, dive.done1, dive.saidD]));
check(dive.lost > 25 && dive.lost < 28, `the whistle cost 10 seconds besides the 16 played (8.3.0; was 5): ${dive.lost}`);
check(dive.notAgain, 'standing on the board after coming up does not dive again until you step off it');
check(dive.strokes > 0 && dive.done && dive.token, `swimming to the token takes it (${dive.strokes} strokes)`);

// The wave pool: a step into a breaking wave carries you back; standing still holds.
await only('wave');
const wave = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const pk = g.pk;
  const at = pk.attractions[0];
  await t.walkTo(at.pos);
  const inPool = !!(pk.at && pk.at.kind === 'wave');
  const w = pk.at;
  // Wade in three steps, then wait for a wave and step into it as it breaks.
  for (let i = 0; i < 3; i++) { g.input('up'); g.frame(1 / 30); }
  const before = g._pkWaveLocal(w)[0];
  at.next = 0; g.frame(1 / 30);
  const waveSound = t.played.includes('wp_wave');
  for (let i = 0; i < 30 && (!w.wave || w.wave.t < 0.7); i++) g.frame(1 / 30);
  g.input('up'); g.frame(1 / 30);
  const after = pk.at ? g._pkWaveLocal(w)[0] : -99;
  // Then stand still through a wave.
  at.next = 0; g.frame(1 / 30);
  const p0 = [...g.playerPos];
  for (let i = 0; i < 45; i++) g.frame(1 / 30);
  const held = Math.hypot(g.playerPos[0] - p0[0], g.playerPos[1] - p0[1]) < 0.01;
  // Then wade across between the waves.
  for (let i = 0; i < 400 && !at.done; i++) {
    const wv = w.wave;
    if (!(wv && wv.t > 0.2 && wv.t < 1.1)) { g._face(Math.atan2(at.axis[0], -at.axis[1]), true); g.input('up'); }
    g.frame(1 / 30);
  }
  return { inPool, before: +before.toFixed(1), after: +after.toFixed(1), waveSound, held, done: at.done, wades: t.played.filter((n) => n.startsWith('ut_water_step')).length };
});
check(wave.inPool && wave.waveSound, 'walking into the wave pool, and its waves');
check(wave.after < wave.before - 4, `a step into a breaking wave carries you back: ${wave.before} -> ${wave.after}`);
check(wave.held, 'standing still as a wave breaks holds your ground');
check(wave.done && wave.wades > 3, `wading across between the waves takes the token (${wave.wades} steps)`);

// The tipping bucket: caught under the dump (the whistle), then in just after a dump.
await only('bucket');
const bucket = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const pk = g.pk;
  const at = pk.attractions[0];
  at.phase = 'fill'; at.t = 0;
  await t.frames(1.0);
  const fill = at.voice && at.voice.name;
  // Stand under it just before the dump.
  at.t = 5.6; g.playerPos = [at.pos[0] + 3.5, at.pos[1]];
  const c0 = g.timeLeft;
  await t.frames(0.6);
  const caught = { dump: t.played.includes('wp_bucket_dump'), whistle: t.played.includes('wp_whistle'), d: Math.hypot(g.playerPos[0] - at.pos[0], g.playerPos[1] - at.pos[1]), lost: +(c0 - g.timeLeft).toFixed(1), done: at.done };
  // Wait for the next dump, then dash in.
  while (at.phase !== 'dump') g.frame(1 / 30);
  t.played.length = 0;
  while (at.phase === 'dump') g.frame(1 / 30);
  const chime = t.played.includes('evt_bell_real_6');
  // (7.1.2) The countdown: three bells a second apart, and the dump a second after the third.
  const marks = []; let clock = 0; const fillT = (await import('./js/modes/park.js')).fillFor(pk.park);
  const pos = [...g.playerPos]; g.playerPos = [at.pos[0] + 30, at.pos[1]];
  t.played.length = 0;
  while (at.phase !== 'dump' && clock < 20) {
    const n = t.played.length; g.frame(1 / 30); clock += 1 / 30;
    for (const name of t.played.slice(n)) if (name === 'evt_bell_real_6' || name === 'wp_bucket_dump') marks.push([name, +clock.toFixed(2)]);
  }
  g.playerPos = pos;
  const countdown = { marks, fill: fillT, len: (() => { const e = window.__el.audio.entries.get('evt_bell_real_6'); return e && e.dry ? +(e.dry.frames / 44100).toFixed(2) : null; })() };
  // Then wait for the next dump, and dash in.
  while (at.phase === 'dump') g.frame(1 / 30);
  await t.walkTo(at.pos, 0.5);
  await t.frames(1.3);
  return { fill, caught, chime, countdown, done: at.done, token: t.played.includes('wp_token') };
});
check(bucket.fill === 'wp_bucket_fill', 'the bucket is heard filling');
check(bucket.caught.dump && bucket.caught.whistle && bucket.caught.d > 7.9 && !bucket.caught.done, `caught under the dump: the whistle, pushed back (${bucket.caught.d.toFixed(1)} away)`);
check(bucket.caught.lost > 10 && bucket.caught.lost < 11, `the whistle cost 10 seconds (8.3.0; was 5): ${bucket.caught.lost}`);
check(bucket.chime, '7.1.2: as the dump ends, a bell (evt_bell_real_6) says run under it now');
{
  const m = bucket.countdown.marks; const bells = m.filter(([n]) => n === 'evt_bell_real_6').map(([, x]) => x); const dump = (m.find(([n]) => n === 'wp_bucket_dump') || [])[1];
  const gaps = bells.slice(1).map((x, i) => +(x - bells[i]).toFixed(2));
  check(bells.length === 3 && gaps.every((g) => Math.abs(g - 1) < 0.07) && dump !== undefined && Math.abs(dump - bells[2] - 1) < 0.07 && Math.abs(dump - bucket.countdown.fill) < 0.1,
    `7.1.2: before the dump, three bells a second apart, and the dump a second after the third: ${JSON.stringify(m)} (the bell is ${bucket.countdown.len} s long)`);
}
check(bucket.done && bucket.token, 'in just after a dump, and a moment under it: the token');
await only('bucket');
const offCentre = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const at = g.pk.attractions[0];
  at.phase = 'fill'; at.t = 0.2; at.under = 0;
  g.playerPos = [at.pos[0] + 2.4, at.pos[1] + 2.8];        // 3.7 off its middle
  await t.frames(1.3);
  return { done: at.done };
});
check(offCentre.done, 'a step off its middle (3.7 units) still counts as under the bucket (7.2.17)');

// ------------------------------------------------------------------ 7.1.0: the duck stand
await only('duck');
const duck = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const pk = g.pk;
  const at = pk.attractions[0];
  const out = {};
  await t.frames(0.3);
  out.organ = at.voice && at.voice.name;
  // (8.2.16) What it plays: the cut of the recording (see below). (Its recording is a long one: it begins once decoded.)
  for (let i = 0; i < 60 && !(at.voice && at.voice.sources && at.voice.sources.length); i++) await new Promise((res) => setTimeout(res, 50));
  { const src = at.voice && at.voice.sources && at.voice.sources[0]; out.organSecs = src && src.buffer ? src.buffer.duration : null; out.organLoops = !!(src && src.loop); }
  await t.walkTo(at.pos, 0.5);
  const s = pk.at;
  out.at = s && s.kind; out.total = s && s.total; out.ding = t.played.includes('wp_ding');
  out.organAtCounter = !!(at.voice && at.voice.busy);
  // At the counter: a step goes nowhere, and the rifle is not ready before the start.
  const p0 = [...g.playerPos];
  g.input('up'); g.frame(1 / 30);
  out.stayed = Math.hypot(g.playerPos[0] - p0[0], g.playerPos[1] - p0[1]) < 1e-6;
  t.played.length = 0;
  g.input('space');
  out.early = t.played.includes('empty_click') && !t.played.includes('wp_rifle');
  await t.frames(2.0);
  out.inAir = s.ducks.length; out.quack = t.played.includes('evt_duck');
  const face = (pos) => { g._turnStop(); g._face(Math.atan2(pos[0] - g.playerPos[0], -(pos[1] - g.playerPos[1])), true); };
  // Facing away from every duck: the shot misses.
  const d0 = s.ducks[0];
  // (The way furthest from every duck in the air: straight away from one could face the other.)
  let away = 0; let gap = -1;
  for (let k = 0; k < 72; k++) {
    const a = k * Math.PI / 36;
    const m = Math.min(...s.ducks.map((d) => Math.abs(Math.atan2(Math.sin(a - Math.atan2(d.dir[0], -d.dir[1])), Math.cos(a - Math.atan2(d.dir[0], -d.dir[1]))))));
    if (m > gap) { gap = m; away = a; }
  }
  face([g.playerPos[0] + Math.sin(away) * 10, g.playerPos[1] - Math.cos(away) * 10]);
  const others = s.ducks;
  out.awayOk = others.every((d) => { const [side, ahead] = g._rel(d.pos); return ahead <= 0 || Math.abs(side / Math.hypot(side, ahead)) >= 0.77; });
  t.played.length = 0;
  g.input('space');
  out.miss = t.played.includes('wp_rifle') && s.shot === 0 && !t.played.includes('wp_duck_down');
  // At once again: the rifle is still being cocked.
  t.played.length = 0;
  face(d0.pos); g.input('space');
  out.reload = t.played.includes('empty_click') && s.shot === 0;
  await t.frames(0.6);
  face(d0.pos);
  t.played.length = 0;
  g.input('space');
  out.hit = s.shot === 1 && t.played.includes('wp_rifle') && t.played.includes('wp_duck_down') && !s.ducks.includes(d0);
  // Let a duck reach you.
  const c0 = g.timeLeft; const shot = s.shot; let n = 0;
  t.played.length = 0;
  for (; n < 400 && s.hits === 0; n++) g.frame(1 / 30);
  out.reached = { hits: s.hits, whistle: t.played.includes('wp_whistle'), lost: +(c0 - g.timeLeft - n / 30).toFixed(1), shot: s.shot === shot, total: s.total };
  // Then shoot every duck.
  for (let i = 0; i < 2000 && pk.at === s; i++) {
    g.frame(1 / 30);
    if (s.ducks.length && s.reload <= 0) { face(s.ducks[0].pos); g.input('space'); }
  }
  out.done = at.done && pk.at === null && t.played.includes('wp_token');
  out.amb = +pk.amb.voice.l.toFixed(2);
  return out;
});
check(duck.organ === 'wp_organ', '7.1.0: the duck stand is heard by its carnival organ');
// (8.2.16, Russell: the organ "starts out extremely loud for about two seconds" and there were
// "about five seconds of pause when the music is done".) Both were in the recording; the game now
// plays a cut of it: no stretch without music, the opening at the level of the tune.
{
  const organ = await page.evaluate(async () => {
    const a = window.__el.audio;
    const A = await import('./js/audio.js');
    const e = a.entries.get('wp_organ').dry;
    const cut = await a.prepare('wp_organ');
    const whole = await a._decodeEntry(e);
    const look = (buf) => {
      const sr = buf.sampleRate; const n = buf.length; const ch = buf.numberOfChannels;
      const w = Math.round(sr / 2); const levels = []; let all = 0; let peak = 0;
      for (let i = 0; i + w <= n; i += w) {
        let sq = 0;
        for (let c = 0; c < ch; c++) { const d = buf.getChannelData(c); for (let k = i; k < i + w; k++) { sq += d[k] * d[k]; const v = Math.abs(d[k]); if (v > peak) peak = v; } }
        all += sq; levels.push(10 * Math.log10(sq / (w * ch) + 1e-12));
      }
      const mean = 10 * Math.log10(all / (levels.length * w * ch) + 1e-12);
      return { secs: n / sr, mean, loudest: Math.max(...levels) - mean, quietest: Math.min(...levels) - mean, first: levels[0] - mean, peak, ends: [Math.abs(buf.getChannelData(0)[0]), Math.abs(buf.getChannelData(0)[n - 1])] };
    };
    return { cut: look(cut), whole: look(whole), packSecs: e.frames / 44100, spec: A.LOOP_CUTS.wp_organ };
  });
  const c = organ.cut; const w = organ.whole;
  check(Math.abs(w.secs - 33.697) < 0.02 && Math.abs(organ.packSecs - 33.697) < 0.01 && w.loudest > 6 && w.quietest < -10,
    `the organ's recording itself is unchanged (${w.secs.toFixed(1)} s): its loudest half second is ${w.loudest.toFixed(1)} dB over its average (the opening) and its quietest ${(-w.quietest).toFixed(1)} dB under (the seconds with no music)`);
  check(Math.abs(c.secs - 27.627) < 0.03, `8.2.16: the game plays a cut of it, ${c.secs.toFixed(2)} s long: the six seconds with no music are left out`);
  check(c.loudest < 3 && c.quietest > -7 && c.first > -3, `8.2.16: no half second of the cut is much louder than the rest (loudest ${c.loudest.toFixed(1)} dB over the average), none is without music (quietest ${(-c.quietest).toFixed(1)} dB under), and it begins with music (${c.first.toFixed(1)} dB)`);
  check(c.ends[0] < 0.001 && c.ends[1] < 0.001 && c.peak <= w.peak, `8.2.16: the loop comes round through silence, with no click (${c.ends.map((v) => v.toFixed(5)).join(', ')}), and nothing in it is louder than in the recording (peak ${c.peak.toFixed(2)} of ${w.peak.toFixed(2)})`);
  check(duck.organSecs !== null && Math.abs(duck.organSecs - c.secs) < 0.01, `8.2.16: the duck stand plays that cut (${duck.organSecs && duck.organSecs.toFixed(2)} s)`);
}
check(duck.at === 'duck' && duck.total === 4 && duck.ding && duck.organAtCounter, `7.1.0: at its counter, the ding says start, the organ plays on, four ducks in park 1 (${duck.total})`);
check(duck.stayed && duck.early, '7.1.0: at the counter a step goes nowhere, and before the start the rifle only clicks');
check(duck.inAir === 2 && duck.quack, `7.1.0: two ducks in the air at once, quacking (${duck.inAir})`);
check(duck.awayOk && duck.miss, '7.1.0: a shot with no duck straight ahead hits nothing');
check(duck.reload, '7.1.0: straight after a shot the rifle is still being cocked: a click');
check(duck.hit, '7.1.0: facing a duck, the air rifle knocks it down');
check(duck.reached.hits === 1 && duck.reached.whistle && duck.reached.lost >= 9.9 && duck.reached.lost < 11 && duck.reached.shot && duck.reached.total === 4, `7.1.0: a duck that reaches you: the whistle and 10 seconds off (${duck.reached.lost}), and another duck in its place`);
check(duck.done, '7.1.0: every duck down: the token');
check(duck.amb === 0.55, `7.1.0: the park's air comes back up after the stand: ${duck.amb}`);

// ------------------------------------------------------------------ the voice: all recordings
const voice = await page.evaluate(() => {
  const b = window.__el.game.tts.bella;
  const lines = ['Level 1.', 'Level 12.', '2 to go.', '1 to go.', 'Missed.', 'Low air.', 'Level 3. 2 of 5 found.', 'All 4 found.', '0 of 3 found.'];
  return lines.map((l) => [l, b.canSay(l)]);
});
check(voice.every(([, ok]) => ok), 'every line said in a park is a recording: ' + voice.filter(([, ok]) => !ok).map(([l]) => l).join(' | '));

// ------------------------------------------------------------------ closing time
const closing = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t;
  t.start('park');
  await t.frames(0.2);
  g.pk.parks = 2; g.pk.tokens = 9; g.pk.completed = 7;
  g.timeLeft = 0.5; t.played.length = 0; t.said.length = 0;
  await t.frames(1.0);
  return { state: g.state, bell: t.played.includes('wp_bell'), said: t.said.join(' | '), best: g.scores.scores.park_attractions };
});
check(closing.state === 'game_over' && closing.bell, 'closing time ends the visit, with the bell');
check(/Closing time\. You completed 7 attractions, won 9 tokens and finished 2 parks\./.test(closing.said) && closing.best === 7, 'the score is the attractions completed, on the new Water Park board (8.3.0; 7.2.17 to 8.2.31: the tokens won): ' + closing.said);

// ------------------------------------------------------------------ Chaos
const chaos = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t;
  const { CHAOS_STAGE_WEIGHTS } = await import('./js/modes/chaos.js');
  t.start('chaos');
  await t.frames(0.2);
  const out = { weight: CHAOS_STAGE_WEIGHTS.park };
  // A water park comes next.
  g._chaosPickNext = () => 'park';
  g.chaosParkSize = null; g.chaosParkCount = 0;     // (the run's first level may have been a park already)
  g._chaosBeginGap(); await t.frames(0.3);
  delete g._chaosPickNext;
  out.state = g.state; out.count = g.pk && g.pk.count; out.chaos = g.pk && g.pk.chaos;
  out.amb = g.pk && g.pk.amb && g.pk.amb.voice && g.pk.amb.voice.name;
  out.room = g._currentRoom(); out.ambLevel = g.pk && g.pk.amb.voice.l;
  out.locators = g.pk.attractions.map((a) => a.kind);
  // Every token but by the rules: each one won is 15 seconds.
  t.played.length = 0; t.said.length = 0;
  const c0 = g.timeLeft;
  for (const at of [...g.pk.attractions]) { g._pkQuiet(at); g._pkToken(at); }
  out.added = Math.round(g.timeLeft - c0);
  out.exit = !!g.pk.exit; out.won = g.chaosMode && g._chaosExitOpen();
  out.bell = t.played.includes('wp_bell'); out.quiet = !t.said.includes('The exit is open.');
  const c1 = g.timeLeft; await t.frames(2.0); out.waits = g.timeLeft === c1;
  out.ambAtExit = !!(g.pk.amb && g.pk.amb.voice && g.pk.amb.voice.busy && g.pk.amb.voice.l > 0.5);
  const amb = g.pk.amb.voice;
  const pts = g.chaosPoints;
  // (The level after it is any kind, a park one time in nine: here, not a park.)
  g._chaosPickNext = () => 'drive';
  await t.walkTo(g.pk.exit.pos, 0.5);
  await t.frames(0.5);
  delete g._chaosPickNext;
  out.next = g.state; out.points = g.chaosPoints - pts; out.ambFades = !!amb.fadingOut || !amb.busy;
  // The next water park in the run has one more attraction.
  g._chaosPickNext = () => 'park';
  g._chaosBeginGap(); await t.frames(0.3);
  out.count2 = g.pk && g.pk.count;
  g.pk.chaos && (g.chaosParkSize = 6); g._chaosBeginGap(); await t.frames(0.3);
  out.count3 = g.pk && g.pk.count;
  return out;
});
check(chaos.weight === 1, 'a water park comes up in Chaos as often as an abyss');
check(chaos.state === 'park' && chaos.chaos && chaos.count === 3 && chaos.amb === 'wp_park', 'a chaos water park: three attractions, the park\'s air');
check(chaos.room === 'hall' && Math.abs(chaos.ambLevel - 0.55) < 0.01, `7.0.1: a chaos water park is the same: the hall's echo, the park's air at 0.55 (${chaos.room}, ${chaos.ambLevel})`);
check(chaos.added === 15, `(8.4.32) each token is 5 seconds on the chaos clock (halved): ${chaos.added}`);
check(chaos.exit && chaos.won && chaos.waits, 'every token won: the exit, and the chaos clock waits');
check(chaos.bell && chaos.quiet, 'the bell is the sign the exit is open, and nothing is said (7.2.17)');
check(chaos.ambAtExit, 'the park\'s air plays on when the exit opens');
check(chaos.next !== 'park' && chaos.points === 10 && chaos.ambFades, `through the exit: the next level, ten points, the park's air fading under it (now ${chaos.next})`);
check(chaos.count2 === 4 && chaos.count3 === 6, `the next water park has one more attraction, at most six: ${chaos.count2}, ${chaos.count3}`);

check(errors.length === 0, 'no errors in the page' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
