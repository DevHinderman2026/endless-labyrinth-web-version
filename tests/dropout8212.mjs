// Web 8.2.12 (Russell, 28 November 2026: "during gameplay the sounds will drop out and I have to
// tap the screen to bring them back. This is affected iPhone and iPad"). Run: serve the site
// folder, then
//   node --import ./tests/github-stub.mjs tests/dropout8212.mjs http://localhost:8768
//
// What was found: an iPhone lets a NEW sound engine start only inside a touch it counts as a
// tap. The lift that ends a swipe or a slide is not one (WebKit bugs 212117 and 248265), and a
// timer is not one either. Since 8.2.0 every run moved into a fresh engine after three minutes
// of play "at the next touch", which in a game played with swipes is nearly always the end of
// a swipe: the new engine could not start, and every sound of the run sat in it, silent, until
// the next real tap. The engine made when the old one had stopped (wake) was made from a timer,
// the same way.
//
// Here the browser is made to behave as an iPhone does: a sound engine made outside a tap stays
// suspended, and will not resume outside one.
//
// Checked:
// - After 180 s of play, a swipe makes no engine at all: the game stays in the one it has, which
//   plays on, and the fresh engine stays due.
// - A tap the phone does not count: the engine made on trial never starts; the game never moves
//   into it; it is closed; the fresh engine is due again after 15 more seconds of play.
// - A real tap: the trial engine starts and the game moves into it, every loop carried on.
// - A real tap with a shot fired straight after it: the move waits for the shot to end.
// - After a run, on the main menu: a swipe changes nothing, a tap makes the fresh engine.
// - The engine stopped by the phone: a swipe only asks it to carry on (no new, silent engine);
//   a tap makes a spare inside the tap and the game moves into it.
// - The engine saying 'running' with its clock stopped is treated the same way.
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
    trial: !!a._trial, spare: !!a._spare,
  };
});
const mark = () => page.evaluate(() => { window.__ctx0 = window.__el.audio.ctx; });

// ------------------------------------------------------------------ in a run, after three minutes of play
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
await quiet();
await page.evaluate(() => { window.__el.game.playSinceFresh = 200; });
await mark();
let b = await look();
await page.evaluate(() => window.__swipe());
await page.waitForTimeout(900);
let r = await look();
check(r.same && r.made === b.made && r.fresh === b.fresh, `a swipe after 180 s of play makes no new engine (engines made: ${b.made} -> ${r.made})`);
check(r.state === 'running' && r.flowing && r.loops > 0 && r.inEngine === r.loops, `the game plays on in the engine it has (${r.state}, ${r.inEngine} of ${r.loops} loops)`);
check(r.since >= 180, `and the fresh engine stays due (${r.since.toFixed(1)} s of play counted)`);

// A tap the phone does not count as one.
await quiet();
await page.evaluate(() => window.__tap(false));
await page.waitForTimeout(150);
r = await look();
check(r.same && r.made === b.made + 1 && r.trial, `a tap makes an engine on trial; the game stays where it is (made ${b.made} -> ${r.made})`);
await page.waitForTimeout(1000);
r = await look();
const trialState = await page.evaluate(() => window.__made[window.__made.length - 1].state);
check(r.same && !r.trial && trialState === 'closed' && r.fresh === b.fresh, `one that will not start is closed, and the game never moved into it (${trialState})`);
check(r.state === 'running' && r.flowing && r.inEngine === r.loops && r.loops > 0, `the sounds never stopped (${r.state}, ${r.inEngine} of ${r.loops} loops)`);
check(r.since >= 164 && r.since < 180, `the fresh engine is due again after 15 more seconds of play (${r.since.toFixed(1)} s counted)`);

// A real tap.
await page.waitForTimeout(3200);     // (three seconds between trials)
await page.evaluate(() => { window.__el.game.playSinceFresh = 200; });
await quiet();
b = await look();
await page.evaluate(() => window.__tap(true));
await page.waitForTimeout(500);
r = await look();
check(!r.same && r.fresh === b.fresh + 1 && r.state === 'running' && r.flowing, `a real tap: the trial engine starts and the game moves into it (${r.state}, fresh ${b.fresh} -> ${r.fresh})`);
check(r.loops === b.loops && r.inEngine === r.loops && r.loops > 0, `every loop carried on there (${r.inEngine} of ${r.loops}; ${b.loops} before)`);
check(r.since < 5, `the play count started again (${r.since.toFixed(1)} s)`);

// A real tap, and a shot fired straight after it: the move waits for the shot.
await page.waitForTimeout(500);
await page.evaluate(() => { window.__el.game.playSinceFresh = 200; });
await quiet();
await mark();
b = await look();
const shot = await page.evaluate(() => {
  const a = window.__el.audio;
  // Any plain recording of one to three seconds.
  let name = null;
  for (const [n, pair] of a.entries) { const e = pair.dry; if (e && !e.lazy && e.frames > 44100 && e.frames < 3 * 44100) { name = n; break; } }
  window.__tap(true);
  window.__shot = name ? a.play(name) : null;
  return { name, played: !!window.__shot };
});
await page.waitForTimeout(350);
r = await look();
const busy = await page.evaluate(() => !!(window.__shot && !window.__shot.ended && !window.__shot.stopped));
check(shot.played && busy && r.same && r.trial, `while a sound of the moment plays (${shot.name}), the started engine waits (still the old engine: ${r.same})`);
await page.waitForFunction(() => !window.__shot || window.__shot.ended || window.__shot.stopped, null, { timeout: 6000 });
await page.waitForTimeout(300);
r = await look();
check(!r.same && r.fresh === b.fresh + 1 && r.inEngine === r.loops && r.loops === b.loops, `once it has ended, the game moves over (${r.inEngine} of ${r.loops} loops)`);

// ------------------------------------------------------------------ the engine stopped by the phone
await page.waitForTimeout(5200);     // (a spare is not made within five seconds of the last change)
await mark();
b = await look();
await page.evaluate(() => window.__el.audio.ctx.hold());
await page.waitForTimeout(800);
r = await look();
check(!r.flowing && r.same, `the phone stops the engine: the game knows the sound is not flowing (${r.state})`);
await page.evaluate(() => window.__swipe());
await page.waitForTimeout(900);
r = await look();
check(r.same && r.made === b.made && !r.spare, `a swipe makes no new engine, which could only have been a silent one (made ${b.made} -> ${r.made})`);
await page.evaluate(() => window.__tap(true));
await page.waitForTimeout(900);
r = await look();
check(!r.same && r.recoveries === b.recoveries + 1 && r.state === 'running' && r.flowing, `a tap: a spare engine made inside it, and the game moved into it (${r.state}, recoveries ${b.recoveries} -> ${r.recoveries})`);
check(r.loops === b.loops && r.inEngine === r.loops && r.loops > 0, `every loop carried on there (${r.inEngine} of ${r.loops})`);

// The engine that comes back by itself keeps the game: the spare is closed.
await page.waitForTimeout(5200);
await mark();
b = await look();
await page.evaluate(async () => { const c = window.__el.audio.ctx; await c.hold(); window.__held = c; });
await page.waitForTimeout(800);
await page.evaluate(() => { window.__held.__stuck = false; window.__tap(true); });
await page.waitForTimeout(1000);
r = await look();
const spareState = await page.evaluate(() => window.__made[window.__made.length - 1].state);
check(r.same && r.state === 'running' && r.flowing && r.made === b.made + 1 && spareState === 'closed' && r.recoveries === b.recoveries, `an engine that carries on at the tap keeps the game; the spare is closed (${spareState})`);

// 'running', with its clock stopped.
await page.waitForTimeout(5200);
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
check(!r.same && r.state === 'running' && r.flowing && r.recoveries === b.recoveries + 1, `a tap moves the game into a spare engine (${r.state})`);

// ------------------------------------------------------------------ after a run, on the main menu
const still = await page.evaluate(() => { const g = window.__el.game; clearInterval(window.__alive); const s = g.state; g.triggerGameOver(); g.input('enter'); return s; });
check(still === 'battle', 'the battle lasted the whole test');
await page.waitForTimeout(5200);
await mark();
b = await look();
const menu = await page.evaluate(() => window.__el.game.state);
check(menu === 'menu' && b.stale === true, 'a run has ended: on the main menu, a fresh engine is due');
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
// Never more than the engine in use, one kept a moment, and one on trial.
check(r.open <= 3, `engines open at once: ${r.open}`);

check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
