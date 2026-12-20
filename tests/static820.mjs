// Web 8.2.0 (Russell, 27 November 2026: "The static still keeps coming back. It's still clearing
// when you pause it. I don't know if there's too many sounds coming in one channel or if the
// channel is being overloaded."). Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/static820.mjs http://localhost:8768
//
// What was found (five-minute runs measured in Chromium): nothing in the game's sound piles up
// over a run, but in Battle Mode and Driving the sounds added together went over the top most of
// the time, and the limiter, quick and hard at work, can crackle. What a pause does that nothing
// else in a run does is have the phone's own voice speak, which restarts the phone's sound output.
//
// Checked:
// - The limiter: attack 3 ms, release a quarter second (was 2 ms and 0.15 s), in a fresh engine too.
// - The master level per mode: Battle, Driving, and Chaos's battles and roads about 3 dB quieter
//   (the game's mix at 0.708); (9.0.8) Ultimate Mode, its final round and Chaos's worlds too; Standard, The Abyss and the menus as before (1); the
//   help opened from a battle keeps the battle's level; the master itself, where Bella plays, stays
//   at 0.85 everywhere, so her loudness never changes.
// - A fresh sound engine in the middle of a run: not before the engine in use is a minute old at
//   a touch, two minutes at a key press (8.2.16; 180 seconds of play until then), not while
//   paused, and none made ahead of time.
//   Then, at a touch, the engine is made and the game moves into it at once, whatever is sounding
//   (8.2.15: a shot plays out in the old engine); every loop carries on in the new one (same
//   count, same names, playing), crossing over in 40 ms, the new engine keeps the mode's level,
//   and the old engine is closed eight seconds later.
// - No page errors.

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8768';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const near = (a, b, tol = 0.01) => Math.abs(a - b) <= tol;

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: '[]' }));
await page.goto(base + '/play.html?desktop=1');
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 180000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
await page.evaluate(() => { window.__el.game.utOnly = ['labyrinth', 'island', 'tower', 'battle', 'event']; });   // (9.0.0: this test is of the old five kinds of area; tests/web900.mjs is of the new nine)

const MASTER = 1; const LOUD = 0.708;
// The game's sounds pass through the mix (js/audio.js AudioEngine.mix) into the master, which
// stays at 0.85 (Bella goes to the master itself, so her loudness never changes).
const master = () => page.evaluate(() => window.__el.audio.mix.gain.value);
const bella = () => page.evaluate(() => window.__el.audio.out.gain.value);
const toMenu = async () => { await page.evaluate(() => { const g = window.__el.game; if (g.state === 'help') { g.state = g.prevState; g.isPaused = false; } if (g.playing) g._toMenu(''); g.chaosMode = false; }); await page.waitForTimeout(500); };
const start = async (mode, ms = 1500) => {
  await page.evaluate((mode) => {
    const g = window.__el.game;
    g.menuIndex = g._menuGoto(mode); g.input('enter');
    for (let i = 0; i < 3 && /_menu$/.test(g.state); i++) g.input('enter');   // (Battle's and Driving's own menus: their first item)
  }, mode);
  await page.waitForTimeout(ms);
  return page.evaluate(() => window.__el.game.state);
};

// ------------------------------------------------------------------ the limiter
const lim = await page.evaluate(() => { const l = window.__el.audio.limiter; return { attack: l.attack.value, release: l.release.value, threshold: l.threshold.value, ratio: l.ratio.value }; });
check(near(lim.attack, 0.003, 1e-4) && near(lim.release, 0.25, 1e-4) && lim.threshold === -3 && lim.ratio === 20, 'the limiter: attack 3 ms, release 0.25 s, threshold -3, ratio 20: ' + JSON.stringify(lim));

// ------------------------------------------------------------------ the master level per mode
let m = await master();
check(near(m, MASTER), `the main menu at the usual level (${m.toFixed(3)})`);
for (const [mode, loud] of [['battle', true], ['drive', true], ['standard', false], ['abyss', false], ['ultimate', true]]) {     // (9.0.8: World Survival quieter too)
  const st = await start(mode);
  m = await master();
  const b = await bella();
  check(near(m, loud ? LOUD : MASTER) && near(b, 0.85), `${mode} (${st}): the game's sounds at ${m.toFixed(3)}, ${loud ? 'about 3 dB quieter' : 'as before'}; the master (Bella's level) ${b.toFixed(3)}`);
  if (mode === 'battle') {
    const bm = await page.evaluate(() => { const v = window.__el.speech.bella; return v && v._master ? v._master() : null; });
    check(bm === null || near(bm, 1 / 0.85), `Bella is levelled as before in a battle (${bm && bm.toFixed(3)}, 1/0.85)`);
    await page.evaluate(() => window.__el.game.input('help'));      // (four taps reach the help only while paused: pause first)
    await page.evaluate(() => { const g = window.__el.game; if (g.state !== 'help') { g.input('pause'); g.input('help'); } });
    await page.waitForTimeout(400);
    const hs = await page.evaluate(() => window.__el.game.state);
    m = await master();
    check(hs !== 'help' || near(m, LOUD), `the help opened from a battle (${hs}) keeps the battle's level: ${m.toFixed(3)}`);
  }
  await toMenu();
}
m = await master();
check(near(m, MASTER), `back on the main menu, the usual level again (${m.toFixed(3)})`);
// (9.0.8) Ultimate's final round, in Wizard's state, quieter as Ultimate is; Wizard Mode itself as before.
{
  const st = await start('ultimate');
  await page.evaluate(() => { const g = window.__el.game; g._utFinalStart(); });
  await page.waitForFunction(() => window.__el.game.state === 'wizard', null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(400);
  const fs = await page.evaluate(() => [window.__el.game.state, !!(window.__el.game.cp && window.__el.game.cp.ult)]);
  m = await master();
  check(fs[0] === 'wizard' && fs[1] && near(m, LOUD), `(9.0.8) World Survival's final round (${fs}) is quieter as World Survival is: ${m.toFixed(3)}`);
  await toMenu();
  await page.evaluate(() => { const g = window.__el.game; g.menuIndex = g._menuGoto('battle'); g.input('enter'); g.input('down'); g.input('down'); g.input('enter'); });
  await page.waitForTimeout(1500);
  const ws = await page.evaluate(() => [window.__el.game.state, !!(window.__el.game.cp && window.__el.game.cp.ult)].join());
  m = await master();
  check(ws === 'wizard,false' && near(m, MASTER), `(9.0.8) Wizard Mode itself (${ws}) as before: ${m.toFixed(3)}`);
  await toMenu();
}

// Chaos: a battle and a road in a Chaos run are quieter too; its labyrinth is not.
for (const [stage, loud] of [['battle', true], ['drive', true], ['standard', false], ['ultimate', true]]) {     // (9.0.8: Chaos's worlds too)
  await page.evaluate((stage) => { const g = window.__el.game; g._chaosPickNext = () => stage; }, stage);
  const st = await start('chaos', 2500);
  const cm = await page.evaluate(() => window.__el.game.chaosMode);
  m = await master();
  check(st === stage && cm && near(m, loud ? LOUD : MASTER), `Chaos ${stage} (state ${st}, chaos ${cm}): master ${m.toFixed(3)}`);
  await toMenu();
}
await page.evaluate(() => { delete window.__el.game._chaosPickNext; });

// ------------------------------------------------------------------ a fresh engine in the middle of a run
await start('battle', 2500);
const touch = () => page.evaluate(() => document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })));
const quiet = () => page.evaluate(async () => {
  const g = window.__el.game; const a = window.__el.audio;
  g.tts.stop();
  for (let i = 0; i < 100; i++) {
    if (![...a.live].some((v) => !v.loop && !v.ended && !v.stopped)) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return false;
});
// Not yet: the engine in use is under a minute old (8.2.16: by the engine's own age, on the
// wall clock: a minute at a touch, two at a key press; until then, 180 seconds of play). A
// touch makes no engine at all.
await page.evaluate(() => { const a = window.__el.audio; window.__ctx0 = a.ctx; a.madeAt = performance.now() - 40000; });   // (40 seconds old)
await quiet(); await touch();
await page.waitForTimeout(300);
let r = await page.evaluate(() => { const a = window.__el.audio; const g = window.__el.game; return { same: a.ctx === window.__ctx0, age: a.age, trial: !!a._trial, wanted: g.freshSoundWanted(true) || g.freshSoundWanted(false) }; });
check(r.same && r.age < 60 && !r.wanted, `no fresh engine while the one in use is under a minute old (${r.age.toFixed(1)} s)`);
// (8.2.16) Between one and two minutes old: at a touch, yes; at a key press, not yet.
r = await page.evaluate(() => { const a = window.__el.audio; const g = window.__el.game; a.madeAt = performance.now() - 90000; const out = { touch: g.freshSoundWanted(true), key: g.freshSoundWanted(false) }; a.madeAt = performance.now() - 150000; out.key2 = g.freshSoundWanted(false); a.madeAt = performance.now() - 40000; return out; });
check(r.touch && !r.key && r.key2, 'an engine a minute old is renewed at a touch (a phone counts few touches as taps); at a key press, once it is two minutes old (8.2.16)');
r = await page.evaluate(() => { const a = window.__el.audio; return { same: a.ctx === window.__ctx0, trial: !!a._trial }; });
check(!r.trial, 'and none is made ahead to stand by (8.2.16; 8.2.15 kept one standing by, which was no longer fresh when the game moved into it)');
// Not while paused.
await page.evaluate(() => { const g = window.__el.game; const a = window.__el.audio; a.madeAt = performance.now() - 200000; g.input('pause'); });
await touch();
await page.waitForTimeout(500);
r = await page.evaluate(() => ({ same: window.__el.audio.ctx === window.__ctx0, trial: !!window.__el.audio._trial }));
check(r.same && !r.trial, 'no fresh engine while paused');
// (8.2.15, Russell: "the sound engine is not restarting itself during gameplay".) Play goes on,
// the engine 200 seconds old: at a touch the fresh engine is made and the game moves into it at
// once, and whatever is sounding (a shot here), which up to 8.2.14 put the change off, plays out
// in the old engine.
const before = await page.evaluate(() => {
  const g = window.__el.game; const a = window.__el.audio;
  g.tts.stop();
  window.__ctx0 = a.ctx; window.__out0 = a.out; window.__out0Gain = a.out.gain.value;
  const loops = [...a.live].filter((v) => v.loop).map((v) => v.name).sort();
  const fresh = a.freshened || 0;
  g.input('pause');                       // (play goes on)
  window.__shot = a.play('laser');
  // A background on its way out (as under the next level's) at the moment of the change.
  const some = [...a.live].find((v) => v.loop && v.dry);
  window.__fading = some ? a.play(some.name, { loops: -1, volume: 0.05 }) : null;
  if (window.__fading) window.__fading.fadeout(1500);
  return { loops, fresh, shot: !!window.__shot, due: g.freshSoundWanted(), age: a.age };
});
const ok = before.shot && before.due;
await touch();
await page.waitForTimeout(120);
const mid = await page.evaluate(() => ({ shotLive: !!window.__shot && !window.__shot.stopped && !window.__shot.ended }));
await page.waitForTimeout(400);
const after = await page.evaluate(() => {
  const a = window.__el.audio; const g = window.__el.game;
  const loops = [...a.live].filter((v) => v.loop);
  return {
    changed: a.ctx !== window.__ctx0, fresh: a.freshened || 0, since: a.age, wanted: g.freshSoundWanted(), newTime: a.ctx.currentTime,
    loops: loops.map((v) => v.name).sort(),
    playing: loops.filter((v) => v.dry && v.ctx === a.ctx && (v.sources.length > 0 || v.paused)).length,
    faded: loops.filter((v) => v.fadeMs === 40).length,
    oldState: window.__ctx0.state, master: a.mix.gain.value, bellaMaster: a.out.gain.value, attack: a.limiter.attack.value, pending: !!a.nextFreshFade,
    shotCut: !!window.__shot.stopped, shotOld: window.__shot.ctx === window.__ctx0, oldOut: window.__out0.gain.value, oldOutWas: window.__out0Gain, standby: !!a._trial,
    fading: window.__fading ? { cut: window.__fading.stopped, old: window.__fading.ctx === window.__ctx0, tracked: a.live.has(window.__fading) } : null,
  };
});
await page.waitForTimeout(1300);
const faded = await page.evaluate(() => !!(window.__fading && window.__fading.stopped));
check(ok && after.changed && after.fresh === before.fresh + 1 && !after.standby, `at a touch once the engine is old enough (${before.age.toFixed(0)} s), a fresh sound engine, with a shot sounding (made ${before.fresh} -> ${after.fresh})`);
check(after.newTime < 2 && after.since < 2 && !after.wanted, `the engine the game moves into is newly made (8.2.16): its own clock at ${after.newTime.toFixed(2)} s, its age ${after.since.toFixed(2)} s`);
check(mid.shotLive && !after.shotCut && after.shotOld && near(after.oldOut, after.oldOutWas), `the shot is not cut: it plays out in the old engine, whose output is left as it was (8.2.15: ${after.oldOut.toFixed(3)})`);
check(after.fading && !after.fading.cut && after.fading.old && !after.fading.tracked && faded, `a background that was fading out finishes its fade in the old engine, and is not cut (8.2.15): ${JSON.stringify(after.fading)}, then stopped ${faded}`);
check(after.loops.length === before.loops.length && after.loops.join() === before.loops.join() && after.loops.length > 0, `every loop carried on: ${before.loops.length} before, ${after.loops.length} after (${after.loops.join(', ')})`);
check(after.playing === after.loops.length, `each one playing in the new engine (${after.playing} of ${after.loops.length})`);
check(after.faded === after.loops.length && !after.pending, `each one crossing over in 40 ms (${after.faded} of ${after.loops.length})`);
check(near(after.master, LOUD) && near(after.bellaMaster, 0.85) && near(after.attack, 0.003, 1e-4), `the new engine keeps Battle's level (${after.master.toFixed(3)}, master ${after.bellaMaster.toFixed(3)}) and the gentler limiter`);
check(after.oldState !== 'closed' && after.since < 5, `the old engine still open a moment (${after.oldState}); the new one's age counts from nothing (${after.since.toFixed(1)} s)`);
await page.waitForTimeout(8500);
const closed = await page.evaluate(() => window.__ctx0.state);
check(closed === 'closed', `the old engine closed eight seconds later (${closed})`);
// The run goes on in the new engine: a shot is heard there.
r = await page.evaluate(() => { const a = window.__el.audio; const v = a.play('laser'); return { inNew: !!v && v.ctx === a.ctx && v.ctx !== window.__ctx0, ctxRunning: a.ctx.state }; });
check(r.inNew && r.ctxRunning === 'running', `a shot after it plays in the new engine (${r.ctxRunning})`);
await toMenu();

check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
