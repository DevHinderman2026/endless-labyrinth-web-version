// Web 8.2.12 (Russell, 28 November 2026: "during gameplay the sounds will drop out and I have to
// tap the screen to bring them back. This is affected iPhone and iPad"), and web 8.2.15 (Russell,
// the same day: "the sound engine is not restarting itself during gameplay", the static back).
// Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/dropout8212.mjs http://localhost:8768
//
// What was found (8.2.12): an iPhone lets a NEW sound engine start only inside a touch it counts
// as a tap. The lift that ends a swipe or a slide is not one (WebKit bugs 212117 and 248265), and
// a timer is not one either. Since 8.2.0 every run moved into a fresh engine after three minutes
// of play "at the next touch", which in a game played with swipes is nearly always the end of a
// swipe: the new engine could not start, and every sound of the run sat in it, silent, until the
// next real tap. 8.2.12 made the engine only inside a tap, on trial; but it also asked for a
// quiet moment at the tap and again within four seconds of it, which a busy run hardly ever
// gave, so the engine was no longer changed during play at all (8.2.15).
//
// 8.2.15: the engine made inside any tap stands by, started and silent, and the game moves into
// it when it is time, with no tap at that moment and whatever is sounding.
//
// Here the browser is made to behave as an iPhone does: a sound engine made outside a tap stays
// suspended, and will not resume outside one.
//
// Checked:
// - A tap on the main menu leaves an engine standing by; a run begun from there moves into it
//   after 180 s of play with no touch at all.
// - With none standing by, a swipe makes no engine: the game stays in the one it has, which plays
//   on, and the fresh engine stays due.
// - A tap the phone does not count: the engine made never starts; the game never moves into it;
//   it is closed; the fresh engine stays due, and the next is not tried for three seconds.
// - A real tap with a sound of the moment playing: the game moves at once; the sound plays out
//   in the old engine; every loop carried on.
// - A real tap long before it is time: the engine stands by; when it is time the game moves into
//   it with no touch.
// - The engine stopped by the phone, with one standing by: the game moves into the standby with
//   no touch at all. With none standing by: a swipe only asks the engine to carry on (no new,
//   silent engine); a tap makes one inside the tap and the game moves into it.
// - An engine that carries on at the tap keeps the game; the engine made at the tap stands by.
// - The engine saying 'running' with its clock stopped is treated the same way.
// - After a run, on the main menu: the game moves into a standby engine by itself; with none, a
//   swipe changes nothing and a tap makes the fresh engine.
// - Never more than three engines open at once.
// - No page errors.

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8768';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: '[]' }));
// An iPhone's rule for sound engines, and a way to hold one stopped.
await page.addInitScript(() => {
  const Real = window.AudioContext;
  window.__tapNow = true;        // (until the game has begun: Start is a real press)
  window.__made = [];
  class PhoneContext extends Real {
    constructor(o) {
      super(o);
      this.__locked = !window.__tapNow;
      this.__stuck = false;
      window.__made.push(this);
      window.__mostOpen = Math.max(window.__mostOpen || 0, window.__made.filter((c) => c.state !== 'closed').length);
      if (this.__locked) super.suspend();
    }
    resume() {
      if (this.__stuck) return Promise.reject(new Error('stopped by the phone'));
      if (this.__locked && !window.__tapNow) return Promise.reject(new Error('not inside a tap'));
      this.__locked = false;
      return super.resume();
    }
    hold() { this.__stuck = true; return super.suspend(); }
  }
  window.AudioContext = PhoneContext;
  // Touches, as the page's own listeners see them (sent to the document, so the game's
  // gestures, which listen on the stage, play no part).
  const send = (type, touches, changed) => {
    const e = new Event(type, { bubbles: true });
    Object.defineProperty(e, 'touches', { value: touches });
    Object.defineProperty(e, 'changedTouches', { value: changed });
    document.dispatchEvent(e);
  };
  window.__swipe = () => {
    const a = { identifier: 1, clientX: 100, clientY: 300 };
    send('touchstart', [a], [a]);
    const b = { identifier: 1, clientX: 100, clientY: 180 };
    send('touchmove', [b], [b]);
    send('touchend', [], [b]);
  };
  // (`counted`: whether the phone counts it as a tap.)
  window.__tap = (counted = true) => {
    const a = { identifier: 1, clientX: 100, clientY: 300 };
    send('touchstart', [a], [a]);
    window.__tapNow = counted;
    try { send('touchend', [], [a]); } finally { window.__tapNow = false; }
  };
});
await page.goto(base + '/play.html?desktop=1');
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 180000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
await page.waitForTimeout(600);
// From here on the phone's rule holds: no key is pressed again, only touches are sent.
await page.evaluate(() => { window.__tapNow = false; });

const start = async (mode, ms = 2500) => {
  await page.evaluate((mode) => {
    const g = window.__el.game;
    g.menuIndex = g.menuKeys.indexOf(mode); g.input('enter');
    for (let i = 0; i < 3 && /_menu$/.test(g.state); i++) g.input('enter');
  }, mode);
  await page.waitForTimeout(ms);
  return page.evaluate(() => window.__el.game.state);
};
const quiet = () => page.evaluate(async () => {
  const g = window.__el.game; const a = window.__el.audio;
  g.tts.stop();
  for (let i = 0; i < 100; i++) {
    if (![...a.live].some((v) => !v.loop && !v.ended && !v.stopped)) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return false;
});
const look = () => page.evaluate(() => {
  const a = window.__el.audio; const g = window.__el.game;
  const loops = [...a.live].filter((v) => v.loop);
  return {
    same: a.ctx === window.__ctx0, state: a.ctx.state, flowing: a.flowing, made: window.__made.length,
    open: window.__made.filter((c) => c.state !== 'closed').length,
    fresh: a.freshened || 0, recoveries: a.recoveries, since: g.playSinceFresh, stale: g.soundStale,
    loops: loops.length, inEngine: loops.filter((v) => v.dry && v.ctx === a.ctx && (v.sources.length > 0 || v.paused)).length,
    trial: !!a._trial, spare: !!a._spare, can: a.canFresh(), names: loops.map((v) => v.name + (v.fadingOut ? ' (fading out)' : '')).sort().join(', '),
  };
});
const mark = () => page.evaluate(() => { window.__ctx0 = window.__el.audio.ctx; });

// ------------------------------------------------------------------ in a run, after three minutes of play
// A tap on the main menu (the double tap that starts a run is two) leaves an engine standing by.
await page.evaluate(() => window.__tap(true));
await page.waitForTimeout(400);
let r = await look();
check(r.trial && r.made === 2, `a tap on the main menu leaves an engine standing by (engines made: ${r.made})`);
const st = await start('battle');
check(st === 'battle', 'a battle is being played');
// The run is kept going for the length of the test: the clock held up, the enemies held still.
await page.evaluate(() => {
  window.__alive = setInterval(() => {
    const g = window.__el.game;
    if (g.state !== 'battle') return;
    g.timeLeft = Math.max(g.timeLeft, 300);
    for (const o of g.obstacles) o.speed = 0;
  }, 50);
});
await mark();
let b = await look();
check(b.trial && b.fresh === 0 && b.since < 180, `the run begins in the engine it has; the other stands by (${b.since.toFixed(1)} s of play)`);
await page.evaluate(() => { window.__el.game.playSinceFresh = 200; });
await page.waitForTimeout(500);
r = await look();
check(!r.same && r.fresh === b.fresh + 1 && r.made === b.made && !r.trial && r.state === 'running' && r.flowing,
  `after 180 s of play the game moves into the standby engine with no touch at all (8.2.15: ${r.state}, fresh ${b.fresh} -> ${r.fresh})`);
check(r.loops === b.loops && r.inEngine === r.loops && r.loops > 0, `every loop carried on there (${r.inEngine} of ${r.loops}; ${b.loops} before)`);
check(r.since < 5, `the play count started again (${r.since.toFixed(1)} s)`);

// None standing by now. A swipe makes none.
await page.evaluate(() => { window.__el.game.playSinceFresh = 200; });
await mark();
b = await look();
await page.evaluate(() => window.__swipe());
await page.waitForTimeout(900);
r = await look();
check(r.same && r.made === b.made && r.fresh === b.fresh && !r.trial, `a swipe after 180 s of play makes no new engine (engines made: ${b.made} -> ${r.made})`);
check(r.state === 'running' && r.flowing && r.loops > 0 && r.inEngine === r.loops, `the game plays on in the engine it has (${r.state}, ${r.inEngine} of ${r.loops} loops)`);
check(r.since >= 180, `and the fresh engine stays due (${r.since.toFixed(1)} s of play counted)`);

// A tap the phone does not count as one.
await page.evaluate(() => window.__tap(false));
await page.waitForTimeout(150);
r = await look();
check(r.same && r.made === b.made + 1 && r.trial, `a tap makes an engine; the game stays where it is (made ${b.made} -> ${r.made})`);
await page.waitForTimeout(1000);
r = await look();
const trialState = await page.evaluate(() => window.__made[window.__made.length - 1].state);
check(r.same && !r.trial && trialState === 'closed' && r.fresh === b.fresh, `one that will not start is closed, and the game never moved into it (${trialState})`);
check(r.state === 'running' && r.flowing && r.inEngine === r.loops && r.loops > 0, `the sounds never stopped (${r.state}, ${r.inEngine} of ${r.loops} loops)`);
check(r.since >= 180 && !r.can, `the fresh engine stays due (${r.since.toFixed(1)} s counted); the next is not tried at once`);
await page.evaluate(() => window.__tap(false));
await page.waitForTimeout(100);
r = await look();
check(r.made === b.made + 1 && !r.trial, `a tap straight after makes none (made ${r.made})`);

// A real tap, with a sound of the moment playing: the game moves at once, the sound plays out.
await page.waitForTimeout(3200);     // (three seconds after an engine that would not start)
await mark();
b = await look();
const shot = await page.evaluate(() => {
  const a = window.__el.audio;
  // Any plain recording of one to three seconds.
  let name = null;
  for (const [n, pair] of a.entries) { const e = pair.dry; if (e && !e.lazy && e.frames > 44100 && e.frames < 3 * 44100) { name = n; break; } }
  window.__shot = name ? a.play(name) : null;
  window.__out0 = a.out; window.__out0Gain = a.out.gain.value;
  window.__tap(true);
  return { name, played: !!window.__shot, can: a.canFresh() };
});
await page.waitForTimeout(500);
r = await look();
const busy = await page.evaluate(() => ({ live: !!(window.__shot && !window.__shot.ended && !window.__shot.stopped), old: window.__shot.ctx === window.__ctx0, out: window.__out0.gain.value, was: window.__out0Gain }));
check(shot.played && !r.same && r.fresh === b.fresh + 1 && r.state === 'running' && r.flowing, `a real tap while a sound of the moment plays (${shot.name}): the engine starts and the game moves into it at once (8.2.15: ${r.state}, fresh ${b.fresh} -> ${r.fresh})`);
check(busy.live && busy.old && Math.abs(busy.out - busy.was) < 0.001, `the sound is not cut: it plays out in the old engine, left at its level (${busy.out.toFixed(3)})`);
check(r.loops === b.loops && r.inEngine === r.loops && r.loops > 0, `every loop carried on in the new one (${r.inEngine} of ${r.loops}; ${b.loops} before)`);
check(r.since < 5, `the play count started again (${r.since.toFixed(1)} s)`);
await page.waitForFunction(() => !window.__shot || window.__shot.ended || window.__shot.stopped, null, { timeout: 6000 });
await page.waitForTimeout(9500);
const oldShut = await page.evaluate(() => window.__ctx0.state);
check(oldShut === 'closed', `the old engine is closed once that sound has ended (${oldShut})`);

// A real tap long before it is time: the engine stands by.
await mark();
b = await look();
await page.evaluate(() => { window.__el.game.playSinceFresh = 20; window.__tap(true); });
await page.waitForTimeout(1500);
r = await look();
const standing = await page.evaluate(() => { const t = window.__el.audio._trial; return t ? { state: t.ctx.state, started: t.started, moving: t.ctx.currentTime > 0.5 } : null; });
check(r.same && r.trial && r.made === b.made + 1 && standing && standing.started && standing.state === 'running' && standing.moving, `a tap long before it is time: the engine made stands by, started (${standing && standing.state}); the game stays where it is`);
await page.evaluate(() => window.__tap(true));
await page.waitForTimeout(200);
r = await look();
check(r.made === b.made + 1 && r.same, `a second tap makes no second one (made ${r.made})`);
await page.evaluate(() => { window.__el.game.playSinceFresh = 200; });
await page.waitForTimeout(500);
r = await look();
check(!r.same && r.fresh === b.fresh + 1 && r.made === b.made + 1 && r.inEngine === r.loops && r.loops === b.loops, `when it is time, the game moves into it with no touch (${r.inEngine} of ${r.loops} loops)`);

// ------------------------------------------------------------------ the engine stopped by the phone
// With an engine standing by: it takes over with no touch at all.
await page.evaluate(() => { window.__el.game.playSinceFresh = 20; window.__tap(true); });
await page.waitForTimeout(1200);
await mark();
b = await look();
await page.evaluate(() => window.__el.audio.ctx.hold());
await page.waitForTimeout(700);
r = await look();
check(!r.flowing && r.same && b.trial, `the phone stops the engine: the game knows the sound is not flowing (${r.state})`);
await page.waitForTimeout(2200);
r = await look();
check(!r.same && r.recoveries === b.recoveries + 1 && r.fresh === b.fresh && r.state === 'running' && r.flowing && r.made === b.made,
  `with an engine standing by, the game moves into it with no touch at all (8.2.15: ${r.state}, recoveries ${b.recoveries} -> ${r.recoveries})`);
// (The battle goes on for the three seconds the engine is held: one of its own loops, a pickup's
// beacon, can come or go in that time, so the count may differ by one. What matters is that
// every loop there is plays in the new engine.)
check(Math.abs(r.loops - b.loops) <= 1 && r.inEngine === r.loops && r.loops > 0, `every loop carried on there (${r.inEngine} of ${r.loops}; ${b.loops} before: ${b.names} / ${r.names})`);

// With none standing by.
await page.waitForTimeout(1000);
await mark();
b = await look();
await page.evaluate(() => window.__el.audio.ctx.hold());
await page.waitForTimeout(800);
await page.evaluate(() => window.__swipe());
await page.waitForTimeout(900);
r = await look();
check(r.same && !r.flowing && r.made === b.made && !r.spare && !r.trial, `with none standing by, a swipe makes no new engine, which could only have been a silent one (made ${b.made} -> ${r.made})`);
await page.evaluate(() => window.__tap(true));
await page.waitForTimeout(900);
r = await look();
check(!r.same && r.recoveries === b.recoveries + 1 && r.state === 'running' && r.flowing && r.made === b.made + 1, `a tap: an engine made inside it, and the game moved into it (${r.state}, recoveries ${b.recoveries} -> ${r.recoveries})`);
check(Math.abs(r.loops - b.loops) <= 1 && r.inEngine === r.loops && r.loops > 0, `every loop carried on there (${r.inEngine} of ${r.loops}; ${b.loops} before: ${b.names} / ${r.names})`);

// The engine that comes back by itself keeps the game: the engine made at the tap stands by.
await page.waitForTimeout(1000);
await mark();
b = await look();
await page.evaluate(async () => { const c = window.__el.audio.ctx; await c.hold(); window.__held = c; });
await page.waitForTimeout(800);
await page.evaluate(() => { window.__held.__stuck = false; window.__tap(true); });
await page.waitForTimeout(1000);
r = await look();
check(r.same && r.state === 'running' && r.flowing && r.made === b.made + 1 && r.trial && r.recoveries === b.recoveries, `an engine that carries on at the tap keeps the game; the one made at the tap stands by (${r.state})`);

// 'running', with its clock stopped: the standby takes over.
await mark();
b = await look();
await page.evaluate(() => {
  const c = window.__el.audio.ctx; const at = c.currentTime;
  Object.defineProperty(c, 'currentTime', { get: () => at, configurable: true });
});
await page.waitForTimeout(800);
r = await look();
check(r.state === 'running' && !r.flowing, `an engine that says 'running' with its clock stopped is not counted as flowing`);
await page.evaluate(() => window.__tap(true));
await page.waitForTimeout(900);
r = await look();
check(!r.same && r.state === 'running' && r.flowing && r.recoveries === b.recoveries + 1, `a tap moves the game into the engine standing by (${r.state})`);

// ------------------------------------------------------------------ after a run, on the main menu
// With an engine standing by, the game moves into it on the menu, by itself.
await page.evaluate(() => { window.__el.game.playSinceFresh = 20; window.__tap(true); });
await page.waitForTimeout(1200);
await mark();
b = await look();
const still = await page.evaluate(() => { const g = window.__el.game; clearInterval(window.__alive); const s = g.state; g.triggerGameOver(); return { s, stale: g.soundStale, over: g.state }; });
check(still.s === 'battle', 'the battle lasted the whole test');
await page.waitForTimeout(600);
r = await look();
check(still.stale === true && r.same && r.trial, `a run has ended: a fresh engine is due, but not at the game over screen (${still.over})`);
await page.evaluate(() => window.__el.game.input('enter'));
await page.waitForTimeout(600);
r = await look();
const menu = await page.evaluate(() => window.__el.game.state);
check(menu === 'menu' && !r.same && r.fresh === b.fresh + 1 && r.stale === false && r.state === 'running' && r.made === b.made, `on the main menu the game moves into the engine standing by, with no touch (8.2.15: ${r.state})`);
// With none standing by: a swipe changes nothing; a tap makes it.
const again0 = await start('standard');
await page.evaluate(() => { const g = window.__el.game; g.triggerGameOver(); g.input('enter'); });
await page.waitForTimeout(600);
await mark();
b = await look();
check(again0 === 'standard' && b.stale === true && !b.trial, 'another run has ended, with no engine standing by: on the main menu, a fresh engine is due');
await page.evaluate(() => window.__swipe());
await page.waitForTimeout(900);
r = await look();
check(r.same && r.made === b.made && r.stale === true && r.state === 'running', `a swipe on the menu makes no new engine; it stays due (${r.state})`);
await page.evaluate(() => window.__tap(true));
await page.waitForTimeout(500);
r = await look();
check(!r.same && r.fresh === b.fresh + 1 && r.state === 'running' && r.stale === false, `a tap makes it, started (${r.state})`);
// The next run plays in it.
const again = await start('standard');
r = await look();
check(again === 'standard' && r.state === 'running' && r.flowing && r.loops > 0 && r.inEngine === r.loops, `the next run plays in it (${r.inEngine} of ${r.loops} loops)`);
// Never more than the engine in use, one kept a moment, and one standing by.
const most = await page.evaluate(() => window.__mostOpen);
check(r.open <= 3 && most <= 3, `engines open at once: ${r.open} now, ${most} at most`);

check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
