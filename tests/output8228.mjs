// The sound output's stop and start after the game's voice has spoken (web 8.2.28). Russell, 29
// November 2026, on an iPhone: "the static is still back and I believe it's still triggered by the
// voice ... there needs to be another fix for this static." On an iPhone and an iPad the game now
// stops and starts its own sound output once Bella has said a line of a run and been reset
// (js/audio.js restartOutput, js/game.js _restartOutputAfterVoice).
//   node --import ./tests/github-stub.mjs tests/output8228.mjs http://localhost:8765
// It cannot hear, and it is not an iPhone: it checks that the engine is stopped and started, when,
// how often, that every sound carries on, and that no other device does it.
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript(() => {
  // Every stop and start of a sound engine is written down, with the time.
  window.__io = [];
  const AC = window.AudioContext;
  for (const what of ['suspend', 'resume']) {
    const real = AC.prototype[what];
    AC.prototype[what] = function (...a) { window.__io.push([what, Math.round(performance.now()), this.state]); return real.apply(this, a); };
  }
  // A stand-in for the device's voice, so its timing is the same on every machine.
  const fake = {
    speaking: false, pending: false, timers: new Set(), onvoiceschanged: null,
    getVoices: () => [],
    speak(u) {
      fake.speaking = true;
      const t = setTimeout(() => { fake.timers.delete(t); fake.speaking = fake.timers.size > 0; if (u.onend) u.onend(); }, 60 * String(u.text).length);
      fake.timers.add(t);
    },
    cancel() { for (const t of fake.timers) clearTimeout(t); fake.timers.clear(); fake.speaking = false; },
    pause() {}, resume() {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
});
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 90000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');

const st = () => page.evaluate(() => {
  const g = window.__el.game; const a = g.audio; const b = window.__el.speech.bella;
  return { restarts: a.restartsOutput, n: a.outputRestarts, busy: a.restarting, state: a.ctx.state, flowing: a.flowing, clock: a.ctx.currentTime,
    trim: a.trim ? a.trim.gain.value : null, resets: b.resets, due: !!g._outputRestartDue, io: window.__io.length, old: !!a._oldCtx, live: a.live.size };
});
const stops = () => page.evaluate(() => window.__io.filter((e) => e[0] === 'suspend'));
const waitSilent = () => page.waitForFunction(() => window.__el.speech.bella.playing.size === 0 && !window.__el.speech.speaking, null, { timeout: 20000 });
const say = async (line) => {
  await page.evaluate((l) => window.__el.game.tts.speak(l, { interrupt: true }), line);
  await page.waitForFunction(() => window.__el.speech.bella.playing.size > 0, null, { timeout: 5000 });
};
const waitReset = (from) => page.waitForFunction((n) => window.__el.speech.bella.resets > n, from, { timeout: 15000 });
const TRIM = 1 / 1.1475;

// ------------------------------------------------------------------ a computer: never
const m0 = await st();
check(m0.restarts === false, 'on a computer the switch is off (it is set for an iPhone and an iPad only)');
await page.evaluate(() => { const g = window.__el.game; g.menuIndex = g.menuKeys.indexOf('standard'); g.input('enter'); });
await page.waitForFunction(() => window.__el.game.state === 'standard');
await waitSilent();
let s = await st();
await waitReset(s.resets - 1).catch(() => {});
await page.waitForTimeout(600);
await say('Level 2.');
s = await st();
await waitSilent();
await waitReset(s.resets);
await page.waitForTimeout(900);
const c1 = await st();
check(c1.n === 0 && (await stops()).length === 0 && c1.due === false, 'a line of a run on a computer: Bella is reset, and the sound output is not stopped');

// ------------------------------------------------------------------ as an iPhone: after her line, once
await page.evaluate(() => { window.__el.game.audio.restartsOutput = true; });
await page.waitForTimeout(300);
const a0 = await st();
check(a0.n === 0 && (await stops()).length === 0, 'switched on between lines: nothing happens until she has spoken');
// A beacon is sounding through it all: a loop that must carry on from where it was.
await say('Level 3.');
const a1 = await st();
check(a1.n === 0 && a1.state === 'running', 'while she says "Level 3." the output is left alone');
await waitSilent();
const a2 = await st();
check(a2.n === 0 && a2.resets === a1.resets, 'her last word has ended and her echo is still ringing: not yet');
await waitReset(a1.resets);
// The fade out (30 ms), the stop, 300 ms stopped, the start, the fade in: watched 20 times a second.
const seen = [];
for (let i = 0; i < 40; i++) {
  const x = await st();
  seen.push(x);
  if (x.n === 1 && !x.busy && i > 4) break;
  await page.waitForTimeout(50);
}
const a3 = await st();
const io = await stops();
check(a3.n === 1 && io.length === 1, `once she has been reset the output is stopped, once (${io.length} stop)`);
check(seen.some((x) => x.state === 'suspended'), 'the engine is truly stopped for a moment');
check(seen.some((x) => x.busy), 'and says so while it is (restarting), so nothing else tries to wake it');
check(a3.state === 'running' && a3.busy === false, `then it is running again (${a3.state})`);
await page.waitForTimeout(400);
const a4 = await st();
check(Math.abs(a4.trim - TRIM) < 1e-4, `the output is back at its own level (${a4.trim.toFixed(4)} of ${TRIM.toFixed(4)})`);
check(a4.flowing && a4.clock > a3.clock, 'and sound is coming out');
const gap = await page.evaluate(() => {
  const e = window.__io; const i = e.findIndex((x) => x[0] === 'suspend');
  const r = e.slice(i + 1).find((x) => x[0] === 'resume');
  return r ? r[1] - e[i][1] : -1;
});
check(gap >= 280 && gap <= 800, `it stays stopped about a third of a second (${gap} ms between the stop and the start)`);
check(a4.live >= 0 && errors.length === 0, 'nothing went wrong in the page');

// ------------------------------------------------------------------ not again within thirty seconds; then at once
await say('Level 4.');
s = await st();
await waitSilent();
await waitReset(s.resets);
await page.waitForTimeout(800);
const b1 = await st();
check(b1.n === 1 && b1.due === true, 'a line a few seconds later: not stopped again (at most once in thirty seconds), but remembered');
// Thirty seconds on (the last stop is set back, not waited for).
await page.evaluate(() => { window.__el.game.audio.restartedAt -= 31000; });
await page.waitForFunction(() => window.__el.game.audio.outputRestarts === 2, null, { timeout: 5000 });
await page.waitForFunction(() => !window.__el.game.audio.restarting, null, { timeout: 5000 });
const b2 = await st();
check(b2.n === 2 && b2.due === false && b2.state === 'running', 'when the thirty seconds are over the remembered one is done, with no new line needed');

// ------------------------------------------------------------------ never while she speaks, while paused, or with a second engine
await page.evaluate(() => { window.__el.game.audio.restartedAt -= 31000; });
await say('Floor 3 of 7, 100 health, 4 items, 2 to go. Clock 50 seconds. Facing north.');
await page.waitForTimeout(500);
await page.evaluate(() => { window.__el.game._outputRestartDue = true; });
await page.waitForTimeout(400);
const d1 = await st();
check(d1.n === 2 && d1.state === 'running', 'one that is due while she is speaking waits for her to finish');
await page.evaluate(() => window.__el.game.input('pause'));
await page.waitForTimeout(2500);
const d2 = await st();
check(d2.n === 2, 'paused: nothing is stopped (the pause is the phone\'s own voice\'s)');
await page.evaluate(() => window.__el.game.input('pause'));
await waitSilent();
await page.waitForFunction(() => window.__el.game.audio.outputRestarts === 3, null, { timeout: 15000 });
await page.waitForFunction(() => !window.__el.game.audio.restarting, null, { timeout: 5000 });
check(true, 'resumed, and once "Game resumed." has been said and she is reset, it is done');

// With the last engine still playing its sounds out, one engine stopping would not stop the page's output.
await page.evaluate(() => { const a = window.__el.game.audio; a.restartedAt -= 31000; a._oldCtx = a.ctx; window.__el.game._outputRestartDue = true; });
await page.waitForTimeout(500);
const e1 = await st();
check(e1.n === 3 && e1.due === true, 'while the last engine is still alive it waits');
await page.evaluate(() => { window.__el.game.audio._oldCtx = null; });
await page.waitForFunction(() => window.__el.game.audio.outputRestarts === 4, null, { timeout: 5000 });
await page.waitForFunction(() => !window.__el.game.audio.restarting, null, { timeout: 5000 });
check(true, 'and is done when that engine has gone');

// ------------------------------------------------------------------ a touch in the stopped moment does not fight it
await page.evaluate(() => { const a = window.__el.game.audio; a.restartedAt -= 31000; window.__el.game._outputRestartDue = true; });
await page.waitForFunction(() => window.__el.game.audio.restarting, null, { timeout: 5000 });
await page.waitForFunction(() => window.__el.game.audio.ctx.state === 'suspended', null, { timeout: 5000 });
const f0 = await page.evaluate(() => {
  const a = window.__el.game.audio; const before = window.__io.length;
  a.resume(); a.wake(true);
  return { asked: window.__io.length - before, spare: !!a._spare, waking: !!a.waking, fresh: a.canFresh() };
});
check(f0.asked === 0 && !f0.spare && !f0.waking && f0.fresh === false, 'a swipe or a tap in the stopped moment starts nothing early, makes no spare engine and no fresh one');
await page.waitForFunction(() => !window.__el.game.audio.restarting, null, { timeout: 5000 });
const f1 = await st();
check(f1.state === 'running' && f1.n === 5, 'and the output comes back by itself');
await page.waitForTimeout(500);
const f2 = await st();
check(f2.flowing && Math.abs(f2.trim - TRIM) < 1e-4, 'flowing, at its own level');

// ------------------------------------------------------------------ a phone that refuses the start: the game's own recovery takes over
await page.evaluate(() => {
  const a = window.__el.game.audio;
  a.restartedAt -= 31000;
  const real = a.ctx.resume.bind(a.ctx);
  let refused = 0;
  a.ctx.resume = () => { if (refused < 1) { refused += 1; window.__refused = refused; return Promise.reject(new Error('not now')); } return real(); };
  window.__el.game._outputRestartDue = true;
});
await page.waitForFunction(() => window.__refused === 1, null, { timeout: 5000 });
await page.waitForFunction(() => !window.__el.game.audio.restarting, null, { timeout: 5000 });
await page.waitForFunction(() => window.__el.game.audio.ctx.state === 'running', null, { timeout: 8000 });
await page.waitForTimeout(600);
const h1 = await st();
check(h1.state === 'running' && h1.flowing && Math.abs(h1.trim - TRIM) < 1e-4, 'a start the phone refuses once: the game asks again by itself within seconds, and the sound returns at its own level');

// ------------------------------------------------------------------ the menus: never
await page.evaluate(() => { const g = window.__el.game; g.audio.restartedAt -= 31000; g._outputRestartDue = true; g.triggerGameOver(); });
await page.waitForTimeout(700);
const z = await st();
check(z.n === h1.n && z.due === false, 'out of a run nothing is stopped, and nothing is left owing');
check(errors.length === 0, `no errors in the page (${errors.join(' | ')})`);

await browser.close();
console.log(failures ? `${failures} FAILED` : 'all passed');
process.exit(failures ? 1 : 0);
