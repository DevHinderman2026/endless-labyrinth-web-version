// Web 9.1.6 (Russell, 14 December 2026: "Should there also be one speaker in front as well", "I want it
// baked in"): a background that turns with you has four speakers, not two.
//  - Its left side stands in the west and, a moment late, in the north; its right side in the east and,
//    a moment late, in the south (js/audio.js WIDE_BACK_DELAYS). (10.0.20: there, another moment of the same recording, half the loop
//    on, at 0.8 of the level, except music, beats and drones that would be out of step; and each pair has a tone of its own.) What the four share is turned down
//    (WIDE_FOUR) so that it is as loud as it was with two. The deep part (below WIDE_BACK_FROM) keeps to
//    the west and east, exactly as it was.
//  - Outside the 3D worlds the north and south speakers come a quarter of a second after the sound
//    begins, and only if it is still a background then: a beacon or an enemy's loop, which begins wide
//    and is given a direction on its first frame, never makes them.
//  - In the 3D worlds (Ultimate Mode) a wide background has all four from its first sample.
//  - One north and one south speaker serve every background playing, so the whole game gains two
//    panners, however many backgrounds play.
//  - Facing east or west the two ears no longer hear one and the same thing (rendered here).
// Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/web916.mjs http://localhost:8790
// It cannot hear: it checks what is built, at what level, and renders the speakers to measure them.

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8790';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const near = (a, b, tol = 1e-3) => Math.abs(a - b) <= tol;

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
await page.evaluate(async () => {
  const g = window.__el.game; const a = window.__el.audio;
  const W = (await import('./js/audio.js')).WIDE_SPEAKERS;
  window.T = {
    W,
    start: (key) => { if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); } g.menuIndex = g._menuGoto(key); g.input('enter'); if (g.state === 'battle_menu' || g.state === 'drive_menu') g.input('enter'); g.frame(1 / 30); },
    // What a wide voice is made of.
    look: (v) => {
      const w = v && v.dry && v.dry.wide;
      if (!w) return { name: v ? v.name : null, wide: false };
      const at = (p) => p ? [p.positionX.value, p.positionZ.value].map((x) => Math.round(x * 100) / 100) : null;
      const set = w.set || null;
      return { name: v.name, wide: true, own: !!v.far, moment: v.far && v.far.src ? [v.far.shift / v.far.buffer.duration, v.sources.includes(v.far.src), v.far.gl.gain.value - v.dry.gl.gain.value, v.far.fade.gain.value - v.dry.fade.gain.value] : null, tone: set ? [set.sides.list.map((f) => [f.type, f.frequency.value, f.gain.value]).join(';'), set.tone.list.map((f) => [f.type, f.frequency.value, f.gain.value]).join(';'), w.plain.gain.value, w.toned.gain.value] : null, four: !!w.back, level: w.level, lift: w.lift.gain.value, shelf: w.shelf ? [w.shelf.type, w.shelf.frequency.value, w.shelf.gain.value] : null, pass: set ? [set.hn.type, set.hn.frequency.value, set.hs.frequency.value] : null, back: w.back ? w.back[0].gain.value : null, backs: w.back ? w.back.map((g) => g.gain.value) : null,
        west: at(w.west), east: at(w.east), north: set && at(set.north), south: set && at(set.south), users: set ? set.users : null,
        delays: set ? [set.dn.delayTime.value, set.ds.delayTime.value] : null,
        dull: v.dull && v.dull.wide ? !!v.dull.wide.back : null, wet: v.wet && v.wet.wide ? !!v.wet.wide.back : null };
    },
    wides: () => [...a.live].filter((v) => v.loop && v.dry && v.dry.wide),
  };
});
const W = await page.evaluate(() => window.T.W);
check(W.from >= 150 && W.from <= 600 && W.delays.length === 2 && W.delays.every((d) => d > 0.004 && d < 0.03) && W.delays[0] !== W.delays[1] && W.four > 0.5 && W.four < 0.95 && W.back > 0.2 && W.back <= 1 && W.after >= 0.1,
  `the settings: the north speaker ${W.delays[0] * 1000} ms late, the south ${W.delays[1] * 1000} ms, above ${W.from} Hz, at ${W.back} of the west and east, all four at ${W.four}, added ${W.after} s after the sound begins`);

// ------------------------------------------------------------------ 1. Standard: the labyrinth's background
const first = await page.evaluate(async () => {
  const g = window.__el.game; const a = window.__el.audio; const T = window.T;
  T.start('standard');
  const v = [...a.live].find((x) => x.loop && /^lab_/.test(x.name));
  window.__bg = v;
  // (A long recording is decoded as it is first wanted: it begins the moment it is ready.)
  for (let i = 0; i < 3000 && !(v && v.dry); i++) await new Promise((r) => setTimeout(r, 5));
  return { turns: g._turnsNow(), bin: a.binaural && !a.spatial, look: T.look(v), channels: v && v.dry ? v.dry.buffer.numberOfChannels : 0 };
});
check(first.turns && first.bin && first.look.wide && !first.look.four && near(first.look.lift, first.look.level) && first.look.shelf && first.look.shelf[2] === 0,
  `Standard: as its background (${first.look.name}) begins it has its west and east speakers only, at their own level (${first.look.lift}), nothing turned down (${first.look.shelf && first.look.shelf[2]} dB)`);
await page.waitForTimeout(Math.round((W.after + W.fade) * 1000) + 400);
const then = await page.evaluate(() => window.T.look(window.__bg));
check(then.four && then.north && then.south && then.north.join() === '0,-1' && then.south.join() === '0,1' && then.west.join() === '-1,0' && then.east.join() === '1,0',
  `a moment later it has four: west ${then.west}, east ${then.east}, north ${then.north}, south ${then.south} (east, south of you)`);
check(then.four && near(then.delays[0], W.delays[0], 1e-6) && near(then.delays[1], W.delays[1], 1e-6), `the north and south speakers are late by ${then.delays && then.delays.map((d) => Math.round(d * 1000))} ms`);
const F = (w) => w.own ? W.four : W.step.four; const B = (w) => w.own ? W.back : W.step.back; const DOWN = (w) => 20 * Math.log10(F(w));
check(then.four && then.own && near(then.back, then.level * W.four * W.back, 0.002) && then.backs.every((b) => near(b, then.level * W.four * W.back, 0.002)),
  `the north and south speakers play at ${W.back} of the west and east, ${W.four} of the level with them: ${then.back && then.back.toFixed(3)} (two alone: ${then.level})`);
check(then.four && near(then.lift, then.level, 1e-6) && then.shelf[0] === 'highshelf' && then.shelf[1] === W.from && near(then.shelf[2], DOWN(then), 0.02),
  `the west and east keep their level (${then.lift}) for the deep part, and above ${W.from} Hz are turned down to the same ${W.four} (${then.shelf && then.shelf[2].toFixed(2)} dB)`);
check(then.four && then.pass[0] === 'highpass' && then.pass[1] === W.from && then.pass[2] === W.from, `only what lies above ${W.from} Hz goes to the north and south speakers`);
check(then.dull !== true && then.wet !== true, `its dull copy and its echo keep two speakers (${then.dull}, ${then.wet})`);

check(then.moment && then.moment[0] === W.shift && then.moment[1] && Math.abs(then.moment[2]) < 1e-4 && Math.abs(then.moment[3]) < 1e-3, `(10.0.20) the north and south play the same recording half its loop on, from a source of their own, at the same level and fade (${then.moment})`);
check(then.tone && then.tone[0] === W.tone.map(([hz, d]) => ['peaking', hz, d]).join(';') && then.tone[1] === W.tone.map(([hz, d]) => ['peaking', hz, -d]).join(';') && near(then.tone[2], 0) && near(then.tone[3], 1),
  `(10.0.20) the west and east have a tone of their own, and the north and south the opposite (${then.tone && then.tone[0]} / ${then.tone && then.tone[1]})`);
const which = await page.evaluate(async () => { const m = await import('./js/audio.js'); const yes = ['lab_08_waterflow_2', 'tow_02_castle_storm', 'island_03_waves_birdsong_gull', 'evt_amb_cafe', 'event_amb_file_evt_amb_forest_night', 'bat_07_texture', 'wp_park', 'tm_ambience', 'underwater'];
  const no = ['drm_01_tribe_loop', 'evt_amb_clock', 'evt_amb_organ', 'event_amb_file_evt_amb_cathedral_organ', 'wp_organ', 'evt_amb_monastery', 'evt_amb_ghost_choir', 'evt_amb_witch', 'bat_09_suspenseful', 'beacon', 'coaster_x', 'evt_amb_space'];
  return [yes.filter((n) => !m.ownMoment(n, 30)), no.filter((n) => m.ownMoment(n, 30)), m.ownMoment('evt_amb_cafe', 3)]; });
check(!which[0].length && !which[1].length && which[2] === false, `(10.0.20) backgrounds of a place have it; drums, clocks, organs, choirs and moving drones keep the same moment (${JSON.stringify(which)})`);

// A loop the mode gives a direction never gets them; one that had them loses them when it is placed.
const placed = await page.evaluate(async () => {
  const a = window.__el.audio; const T = window.T; const out = {};
  const b = a.play('beacon', { loops: -1, volume: 0.5 }) || a.play(window.__bg.name, { loops: -1, volume: 0.5 });
  out.name = b.name; out.began = T.look(b).wide;
  b.setVolume(0.5, 0.2);
  out.afterLevels = T.look(b).wide;
  await new Promise((r) => setTimeout(r, 600));
  out.later = T.look(b); out.panner = !!(b.dry && b.dry.panner);
  b.stop();
  const v = window.__bg;
  v.setVolume(0.4, 0.1);
  out.bg = T.look(v); out.bgPanner = !!(v.dry && v.dry.panner); out.bgFar = [v.far, v.sources.length];
  v.stop();
  return out;
});
check(placed.began === true && placed.afterLevels === false && placed.later.wide === false && placed.panner,
  `a loop the mode gives a direction (${placed.name}) begins wide, is placed at once, and never gets a north or south speaker`);
check(placed.bg.wide === false && placed.bgPanner && !placed.bgFar[0] && placed.bgFar[1] <= 3, 'a background with four speakers that is given a direction is placed, and all four are let go');

// ------------------------------------------------------------------ 2. Battle: the drums, and holding the game
const bat = await page.evaluate(async () => {
  const g = window.__el.game; const a = window.__el.audio; const T = window.T; const out = {};
  T.start('battle');
  await new Promise((r) => setTimeout(r, 900));
  out.wides = T.wides().map(T.look);
  out.other = [...a.live].filter((v) => v.loop && v.dry && !v.dry.wide && v.dry.panner).length;
  const v = T.wides()[0];
  if (v) { v.pause(); const p = T.look(v); v.resume(); await new Promise((r) => setTimeout(r, 100)); out.held = [p.four, T.look(v).four, T.look(v).lift]; }
  const o = T.wides().find((x) => x.far); if (o) { const n = o.sources.length; o.pause(); const quiet = o.sources.length; o.resume(); await new Promise((r) => setTimeout(r, 100)); out.farHeld = [quiet, o.sources.length === n, o.sources.includes(o.far.src)]; }
  const sets = new Set(T.wides().map((x) => x.dry.wide.set));
  const set = [...sets][0];
  out.shared = { one: sets.size === 1 && !!set, users: set ? set.users : null };
  const last = T.wides()[T.wides().length - 1];
  if (last) { last.stop(); await new Promise((r) => setTimeout(r, 4300)); out.after = { users: set.users }; }
  return out;
});
check(bat.wides.length >= 1 && bat.wides.every((w) => w.four && near(w.back, w.level * F(w) * B(w), 0.002) && near(w.shelf[2], DOWN(w), 0.02) && w.own === !/^drm_|^bat_(02|04|05|08|09|11)/.test(w.name)),
  `Battle: every background still wide after a moment has four speakers (${bat.wides.map((w) => w.name).join(', ')})`);
check(bat.held && bat.held[0] && bat.held[1] && (!bat.farHeld || bat.farHeld.join() === '0,true,true'), `held and carried on, a background keeps its four speakers, its other moment held and carried on with it (${bat.farHeld})`);
check(bat.shared && bat.shared.one && bat.shared.users === bat.wides.length, `one north and one south speaker serve them all (${bat.shared && bat.shared.users} backgrounds on the one pair)`);
check(bat.after && bat.after.users === bat.wides.length - 1, `a background that has stopped, its echo rung out, leaves the pair to the others (${bat.after && bat.after.users} left on it)`);

// ------------------------------------------------------------------ 3. Ultimate: four from the first sample
const ult = await page.evaluate(async () => {
  const g = window.__el.game; const a = window.__el.audio; const T = window.T; const out = {};
  T.start('ultimate');
  for (let i = 0; i < 20; i++) g.frame(1 / 30);
  out.spatial = a.spatial;
  // (A recording already decoded, so it begins at once: one of the world's own backgrounds.)
  const have = T.wides()[0];
  const v = a.play(have ? have.name : 'lab_02_scary_cave', { loops: -1, volume: 0.3, wide: true });
  // (If it must be decoded first it begins a moment on: looked at the instant it has begun.)
  for (let i = 0; i < 2000 && !(v && v.dry); i++) await new Promise((r) => setTimeout(r, 3));
  out.at_once = T.look(v);
  v.stop();
  out.wides = T.wides().map(T.look);
  g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu();
  return out;
});
check(ult.spatial && ult.at_once.four && near(ult.at_once.shelf[2], DOWN(ult.at_once), 1e-4) && near(ult.at_once.back, ult.at_once.level * F(ult.at_once) * B(ult.at_once), 1e-6),
  `World Survival Mode: a wide background has all four speakers from its first sample (north and south at ${ult.at_once.back})`);
check(ult.wides.every((w) => w.four), `World Survival Mode: every wide background of the world has four (${ult.wides.length}: ${ult.wides.map((w) => w.name).slice(0, 6).join(', ')})`);

// ------------------------------------------------------------------ 4. Rendered: as loud as two, and never one sound in both ears
const ren = await page.evaluate(async () => {
  const W = window.T.W; const RATE = 48000; const T = 6;
  // Two sides with nothing in common, as a recording made in stereo has: noise.
  const noise = (ctx) => { const b = ctx.createBuffer(2, RATE * 4, RATE); let s = 12345; for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = (s / 0x7fffffff - 0.5) * 0.5; } } return b; };
  const side = (ctx, x, z) => { const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'linear'; p.refDistance = 1; p.maxDistance = 10000; p.rolloffFactor = 0; p.positionX.value = x; p.positionY.value = 0; p.positionZ.value = z; return p; };
  const render = async (four, deg) => {
    const th = deg * Math.PI / 180;
    const ctx = new OfflineAudioContext(2, RATE * T, RATE);
    const l = ctx.listener; l.forwardX.value = Math.sin(th); l.forwardY.value = 0; l.forwardZ.value = -Math.cos(th);
    const s = ctx.createBufferSource(); s.buffer = noise(ctx); s.loop = true;
    const sp = ctx.createChannelSplitter(2); s.connect(sp);
    const lift = ctx.createGain(); lift.gain.value = W.gain;
    const w = side(ctx, -1, 0); const e = side(ctx, 1, 0); sp.connect(w, 0); sp.connect(e, 1); w.connect(lift); e.connect(lift);
    if (!four) lift.connect(ctx.destination);
    else {
      const shelf = ctx.createBiquadFilter(); shelf.type = 'highshelf'; shelf.frequency.value = W.from; shelf.gain.value = 20 * Math.log10(W.four);
      const tone = (sg) => { const l = W.tone.map(([hz, d]) => { const f = ctx.createBiquadFilter(); f.type = 'peaking'; f.frequency.value = hz; f.Q.value = W.q; f.gain.value = d * sg; return f; }); l[0].connect(l[1]); l[1].connect(l[2]); l[2].connect(ctx.destination); return l[0]; };
      lift.connect(shelf); shelf.connect(tone(1));
      const s2 = ctx.createBufferSource(); s2.buffer = s.buffer; s2.loop = true; const sp2 = ctx.createChannelSplitter(2); s2.connect(sp2); s2.start(0, 2);
      const n = side(ctx, 0, -1); const so = side(ctx, 0, 1); const dn = ctx.createDelay(0.1); const ds = ctx.createDelay(0.1);
      dn.delayTime.value = W.delays[0]; ds.delayTime.value = W.delays[1];
      const hn = ctx.createBiquadFilter(); const hs = ctx.createBiquadFilter();
      for (const h of [hn, hs]) { h.type = 'highpass'; h.frequency.value = W.from; h.Q.value = Math.SQRT1_2; }
      const back = ctx.createGain(); back.gain.value = W.gain * W.four * W.back; back.connect(tone(-1));
      sp2.connect(dn, 0); sp2.connect(ds, 1); dn.connect(hn); ds.connect(hs); hn.connect(n); hs.connect(so); n.connect(back); so.connect(back);
    }
    s.start(0);
    const o = await ctx.startRendering();
    const L = o.getChannelData(0); const R = o.getChannelData(1);
    let pl = 0; let pr = 0; let x = 0;
    for (let i = RATE / 2; i < L.length; i++) { pl += L[i] * L[i]; pr += R[i] * R[i]; x += L[i] * R[i]; }
    return { p: pl + pr, corr: x / Math.sqrt(pl * pr) };
  };
  const out = { two: [], four: [] };
  for (const deg of [0, 45, 90, 135, 180]) { out.two.push(await render(false, deg)); out.four.push(await render(true, deg)); }
  return out;
});
const db = (x) => 10 * Math.log10(x);
const fourAvg = ren.four.reduce((s, r) => s + r.p, 0) / ren.four.length;
const spread4 = db(Math.max(...ren.four.map((r) => r.p)) / Math.min(...ren.four.map((r) => r.p)));
const spread2 = db(Math.max(...ren.two.map((r) => r.p)) / Math.min(...ren.two.map((r) => r.p)));
// (White noise has most of its power above 4000 hertz, where four speakers come out a decibel under two;
// the game's recordings, measured band by band when the level was set, come out within a tenth.)
check(Math.abs(db(fourAvg / ren.two[0].p)) < 2.5, `rendered with noise: four speakers are as loud as two facing north, to within two decibels and a half (10.0.20; the game's own recordings, which have less above 4000 Hz, come out within half a decibel of what they were) (${db(fourAvg / ren.two[0].p).toFixed(2)} dB)`);
check(spread4 <= spread2 + 0.5, `the loudness changes no more as you turn than it did (${spread4.toFixed(2)} dB round the circle with four, ${spread2.toFixed(2)} with two)`);
check(Math.abs(ren.two[2].corr) > 0.6 && Math.abs(ren.four[2].corr) < Math.abs(ren.two[2].corr) - 0.2,
  `facing east the two ears heard nearly one sound with two speakers (alike ${ren.two[2].corr.toFixed(2)}); with four they do not (${ren.four[2].corr.toFixed(2)})`);

check(errors.length === 0, 'no page errors: ' + errors.join(' | '));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
