// Web 8.2.12 (Russell, 28 November 2026: "during gameplay the sounds will drop out and I have to
// tap the screen to bring them back. This is affected iPhone and iPad"), web 8.2.15 (Russell,
// the same day: "the sound engine is not restarting itself during gameplay", the static back)
// and web 8.2.16 (Russell, that night: "the static came back again in chaos mode").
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
// gave, so the engine was no longer changed during play at all. 8.2.15 took the quiet moment
// away, but made the engine at any tap and kept it standing by for minutes, so the game moved
// into an engine as old as the one it left. 8.2.16: the engine is made only once the one in use
// is old (a minute at a touch, two at a key press), inside a tap, and moved into at once.
//
// Here the browser is made to behave as an iPhone does: a sound engine made outside a tap stays
// suspended, and will not resume outside one.
//
// Checked:
// - A tap while the engine in use is young makes no engine at all (none stands by).
// - With the engine old, a swipe makes no engine: the game stays in the one it has, which plays
//   on, and a fresh one stays wanted.
// - A tap the phone does not count: the engine made never starts; the game never moves into it;
//   it is closed; a fresh one stays wanted, and the next is not tried for three seconds.
// - A real tap with a sound of the moment playing: the engine is made in the tap and the game
//   moves into it at once; the engine is newly made; the sound plays out in the old engine;
//   every loop carried on. A tap straight after makes none.
// - The engine stopped by the phone: a swipe only asks it to carry on (no new, silent engine);
//   a tap makes a spare inside the tap and the game moves into it. The same when the engine is
//   also old: the one made at the tap takes over.
// - An engine that carries on at the tap keeps the game; the spare is closed.
// - The engine saying 'running' with its clock stopped is treated the same way.
// - After a run, on the main menu: a swipe changes nothing, a tap makes the fresh engine. A run
//   begun before that could happen gets its fresh engine at the first tap in the run.
// - On the main menu with an old engine (a long while in the menus): a tap makes a fresh one.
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
    fresh: a.freshened || 0, recoveries: a.recoveries, age: a.age, clock: a.ctx.currentTime, wanted: g.freshSoundWanted(true), stale: g.soundStale,
    loops: loops.length, inEngine: loops.filter((v) => v.dry && v.ctx === a.ctx && (v.sources.length > 0 || v.paused)).length,
    trial: !!a._trial, spare: !!a._spare, can: a.canFresh(), names: loops.map((v) => v.name + (v.fadingOut ? ' (fading out)' : '')).sort().join(', '),
  };
});
const mark = () => page.evaluate(() => { window.__ctx0 = window.__el.audio.ctx; });

// ------------------------------------------------------------------ a young engine: nothing is made
await page.evaluate(() => { window.__el.audio.madeAt = performance.now(); });     // (however long the sounds took to load)
await page.evaluate(() => window.__tap(true));
await page.waitForTimeout(400);
let r = await look();
check(r.made === 1 && !r.trial && !r.wanted, `a tap on the main menu while the engine is young makes no engine: none stands by (8.2.16; engines made: ${r.made})`);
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
await page.evaluate(() => window.__tap(true));
await page.waitForTimeout(400);
let b = await look();
check(b.same && b.made === 1 && !b.trial && !b.wanted && b.age < 60, `nor does a tap in a run (the engine ${b.age.toFixed(0)} s old)`);
// (8.2.16) A minute old: old enough at a touch, not yet at a key press.
{
  const w = await page.evaluate(() => { const a = window.__el.audio; const g = window.__el.game; const at = a.madeAt; a.madeAt = performance.now() - 75000; const out = [g.freshSoundWanted(true), g.freshSoundWanted(false)]; a.madeAt = at; return out; });
  check(w[0] === true && w[1] === false, 'an engine 75 seconds old: a fresh one is wanted at a touch, not yet at a key press');
}

// ------------------------------------------------------------------ in a run, the engine two minutes old
const old = () => page.evaluate(() => { window.__el.audio.madeAt = performance.now() - 200000; });
await old();
b = await look();
check(b.wanted, `the engine in use is ${b.age.toFixed(0)} s old: a fresh one is wanted`);
await page.evaluate(() => window.__swipe());
await page.waitForTimeout(900);
r = await look();
check(r.same && r.made === b.made && r.fresh === b.fresh && !r.trial, `a swipe makes no new engine (engines made: ${b.made} -> ${r.made})`);
check(r.state === 'running' && r.flowing && r.loops > 0 && r.inEngine === r.loops, `the game plays on in the engine it has (${r.state}, ${r.inEngine} of ${r.loops} loops)`);
check(r.wanted, 'and a fresh engine stays wanted');

// A tap the phone does not count as one.
await page.evaluate(() => window.__tap(false));
await page.waitForTimeout(150);
r = await look();
check(r.same && r.made === b.made + 1 && r.trial, `a tap makes an engine on trial; the game stays where it is (made ${b.made} -> ${r.made})`);
await page.waitForTimeout(1000);
r = await look();
const trialState = await page.evaluate(() => window.__made[window.__made.length - 1].state);
check(r.same && !r.trial && trialState === 'closed' && r.fresh === b.fresh, `one that will not start is closed, and the game never moved into it (${trialState})`);
check(r.state === 'running' && r.flowing && r.inEngine === r.loops && r.loops > 0, `the sounds never stopped (${r.state}, ${r.inEngine} of ${r.loops} loops)`);
check(r.wanted && !r.can, 'a fresh engine stays wanted; the next is not tried at once');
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
  return { name, played: !!window.__shot };
});
await page.waitForTimeout(500);
r = await look();
const busy = await page.evaluate(() => ({ live: !!(window.__shot && !window.__shot.ended && !window.__shot.stopped), old: window.__shot.ctx === window.__ctx0, out: window.__out0.gain.value, was: window.__out0Gain }));
check(shot.played && !r.same && r.fresh === b.fresh + 1 && r.made === b.made + 1 && r.state === 'running' && r.flowing, `a real tap while a sound of the moment plays (${shot.name}): the engine is made in the tap and the game moves into it at once (${r.state}, fresh ${b.fresh} -> ${r.fresh})`);
check(r.clock < 2 && r.age < 2 && !r.wanted && !r.trial, `the engine the game moves into is newly made (8.2.16: its own clock at ${r.clock.toFixed(2)} s, its age ${r.age.toFixed(2)} s); none stands by`);
check(busy.live && busy.old && Math.abs(busy.out - busy.was) < 0.001, `the sound is not cut: it plays out in the old engine, left at its level (${busy.out.toFixed(3)})`);
check(r.loops === b.loops && r.inEngine === r.loops && r.loops > 0, `every loop carried on in the new one (${r.inEngine} of ${r.loops}; ${b.loops} before)`);
await page.evaluate(() => window.__tap(true));
await page.waitForTimeout(300);
const again1 = await look();
check(again1.made === r.made && !again1.trial, `a tap straight after makes no other (made ${again1.made})`);
await page.waitForFunction(() => !window.__shot || window.__shot.ended || window.__shot.stopped, null, { timeout: 6000 });
await page.waitForTimeout(9500);
const oldShut = await page.evaluate(() => window.__ctx0.state);
check(oldShut === 'closed', `the old engine is closed once that sound has ended (${oldShut})`);

// ------------------------------------------------------------------ the engine stopped by the phone
await mark();
b = await look();
await page.evaluate(() => window.__el.audio.ctx.hold());
await page.waitForTimeout(800);
r = await look();
check(!r.flowing && r.same, `the phone stops the engine: the game knows the sound is not flowing (${r.state})`);
await page.evaluate(() => window.__swipe());
await page.waitForTimeout(900);
r = await look();
check(r.same && r.made === b.made && !r.spare && !r.trial, `a swipe makes no new engine, which could only have been a silent one (made ${b.made} -> ${r.made})`);
await page.evaluate(() => window.__tap(true));
await page.waitForTimeout(900);
r = await look();
check(!r.same && r.recoveries === b.recoveries + 1 && r.state === 'running' && r.flowing && r.made === b.made + 1, `a tap: a spare engine made inside it, and the game moved into it (${r.state}, recoveries ${b.recoveries} -> ${r.recoveries})`);
// (The battle goes on for the seconds the engine is held: one of its own loops, a pickup's
// beacon, can come or go in that time, so the count may differ by one. What matters is that
// every loop there is plays in the new engine.)
check(Math.abs(r.loops - b.loops) <= 1 && r.inEngine === r.loops && r.loops > 0, `every loop carried on there (${r.inEngine} of ${r.loops}; ${b.loops} before: ${b.names} / ${r.names})`);

// Stopped, and old as well: the engine made at the tap takes over.
await page.waitForTimeout(5200);     // (a spare is not made within five seconds of the last change)
await old();
await mark();
b = await look();
await page.evaluate(() => window.__el.audio.ctx.hold());
await page.waitForTimeout(800);
await page.evaluate(() => window.__tap(true));
await page.waitForTimeout(900);
r = await look();
check(!r.same && r.state === 'running' && r.flowing && r.made === b.made + 1 && (r.recoveries + r.fresh) === (b.recoveries + b.fresh) + 1 && !r.trial && !r.spare,
  `stopped and old at once: one engine is made at the tap and the game moves into it (${r.state}; engines made ${b.made} -> ${r.made})`);
check(Math.abs(r.loops - b.loops) <= 1 && r.inEngine === r.loops && r.loops > 0, `every loop carried on there (${r.inEngine} of ${r.loops}; ${b.loops} before)`);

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
const still = await page.evaluate(() => { const g = window.__el.game; clearInterval(window.__alive); const s = g.state; g.triggerGameOver(); const over = g.state; const wantedOver = g.freshSoundWanted(true); g.input('enter'); return { s, over, wantedOver }; });
check(still.s === 'battle', 'the battle lasted the whole test');
await page.waitForTimeout(5200);
await mark();
b = await look();
const menu = await page.evaluate(() => window.__el.game.state);
check(menu === 'menu' && b.stale === true && b.wanted && !still.wantedOver, `a run has ended: on the main menu, a fresh engine is wanted (not at the game over screen: ${still.over})`);
await page.evaluate(() => window.__swipe());
await page.waitForTimeout(900);
r = await look();
check(r.same && r.made === b.made && r.stale === true && r.state === 'running', `a swipe on the menu makes no new engine; it stays wanted (${r.state})`);
await page.evaluate(() => window.__tap(true));
await page.waitForTimeout(500);
r = await look();
check(!r.same && r.fresh === b.fresh + 1 && r.state === 'running' && r.stale === false && !r.wanted, `a tap makes it, started (${r.state})`);
// The next run plays in it.
const again = await start('standard');
r = await look();
check(again === 'standard' && r.state === 'running' && r.flowing && r.loops > 0 && r.inEngine === r.loops, `the next run plays in it (${r.inEngine} of ${r.loops} loops)`);

// A run begun before the menu's fresh engine could be made (no tap the phone counted): it is
// made at the first tap in the run, the loops crossing over.
await page.evaluate(() => { const g = window.__el.game; g.triggerGameOver(); g.input('enter'); });
await page.waitForTimeout(600);
const again2 = await start('standard');
await mark();
b = await look();
check(again2 === 'standard' && b.stale === true && b.wanted && b.age < 60, `a run begun in the last run's engine still wants a fresh one (the engine only ${b.age.toFixed(0)} s old)`);
await page.evaluate(() => window.__tap(true));
await page.waitForTimeout(500);
r = await look();
check(!r.same && r.fresh === b.fresh + 1 && r.stale === false && r.loops === b.loops && r.inEngine === r.loops && r.loops > 0, `the first tap in the run makes it, every loop carried on (${r.inEngine} of ${r.loops})`);

// On the main menu after a long while there (no run ended): the engine has grown old.
await page.evaluate(() => { const g = window.__el.game; g._toMenu(''); g.soundStale = false; });
await page.waitForTimeout(600);
await old();
await mark();
b = await look();
check(b.wanted && b.stale === false, `on the main menu with the engine ${b.age.toFixed(0)} s old, a fresh one is wanted (8.2.16)`);
await page.evaluate(() => window.__tap(true));
await page.waitForTimeout(500);
r = await look();
check(!r.same && r.fresh === b.fresh + 1 && r.state === 'running' && !r.wanted, `a tap makes it (${r.state})`);
// Never more than the engine in use, one kept a moment, and one on trial.
const most = await page.evaluate(() => window.__mostOpen);
check(r.open <= 3 && most <= 3, `engines open at once: ${r.open} now, ${most} at most`);

check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
