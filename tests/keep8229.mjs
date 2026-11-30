// An iPhone and an iPad keep one sound engine for a whole run (web 8.2.29). Russell, 29 November
// 2026, an iPhone, on 8.2.28, which stopped and started the sound after a voice line: "the gap
// happened and the static showed up immediately." So a sound engine stopped, started or made in the
// middle of a run brings the static there. 8.2.28's stop and start is gone, and on an iPhone and an
// iPad no fresh engine is made during a run any more (it was made at a tap once the engine in use
// was a minute old). Other devices are as before, and so is the main menu's fresh engine after a run.
//   node --import ./tests/github-stub.mjs tests/keep8229.mjs http://localhost:8765
// It cannot hear, and it is not an iPhone: it checks when an engine is asked for and that none is
// stopped.
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript(() => {
  // Every sound engine made, and every stop of one, is counted.
  window.__made = 0; window.__stops = 0;
  const AC = window.AudioContext;
  window.AudioContext = class extends AC { constructor(...a) { super(...a); window.__made += 1; } };
  const real = AC.prototype.suspend;
  AC.prototype.suspend = function (...a) { window.__stops += 1; return real.apply(this, a); };
});
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 90000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');

const st = () => page.evaluate(() => {
  const g = window.__el.game; const a = g.audio;
  return { keeps: a.keepsEngine, made: window.__made, stops: window.__stops, fresh: a.freshened || 0, trial: !!a._trial, age: a.age,
    touch: g.freshSoundWanted(true), key: g.freshSoundWanted(false), state: g.state, gone: typeof a.restartOutput };
});
const old = (secs) => page.evaluate((s) => { window.__el.game.audio.madeAt = performance.now() - s * 1000; }, secs);
const waitSilent = () => page.waitForFunction(() => window.__el.speech.bella.playing.size === 0 && !window.__el.speech.speaking, null, { timeout: 20000 });

const m0 = await st();
check(m0.keeps === false, 'on a computer the switch is off (it is set for an iPhone and an iPad only)');
check(m0.gone === 'undefined', '8.2.28\'s stop and start of the sound output is gone from the engine');

// ------------------------------------------------------------------ a run, as an iPhone
await page.evaluate(() => { window.__el.game.audio.keepsEngine = true; });
await page.evaluate(() => { const g = window.__el.game; g.menuIndex = g.menuKeys.indexOf('standard'); g.input('enter'); });
await page.waitForFunction(() => window.__el.game.state === 'standard');
await page.waitForTimeout(1500);
await page.evaluate(() => { window.__el.game.soundStale = false; });
const r0 = await st();
await old(200);
const r1 = await st();
check(r1.touch === false && r1.key === false, `in a run, with the engine ${Math.round(r1.age)} seconds old: no fresh engine is wanted, at a touch or at a key press`);
// Taps and key presses of a run: the report, a step, a turn.
for (const k of ['Enter', 'ArrowUp', 'ArrowLeft', 'Enter', 'ArrowUp']) { await page.keyboard.press(k); await page.waitForTimeout(350); }
await waitSilent();
await page.waitForTimeout(600);
const r2 = await st();
check(r2.made === r0.made && r2.fresh === r0.fresh && !r2.trial, `five key presses later, none has been made (${r2.made - r0.made}): the run keeps the engine it began in`);
// A run that began in the last run's engine does not ask either.
await page.evaluate(() => { window.__el.game.soundStale = true; });
const r3 = await st();
check(r3.touch === false && r3.key === false, 'nor does a run that began in the last run\'s engine');
// A voice line and its reset: nothing is stopped.
await page.evaluate(() => window.__el.game.tts.speak('Level 2.', { interrupt: true }));
await page.waitForFunction(() => window.__el.speech.bella.playing.size > 0, null, { timeout: 5000 });
const before = await page.evaluate(() => window.__el.speech.bella.resets);
await waitSilent();
await page.waitForFunction((n) => window.__el.speech.bella.resets > n, before, { timeout: 15000 });
await page.waitForTimeout(900);
const r4 = await st();
check(r4.stops === 0 && r4.made === r0.made, 'Bella says a line and is reset: the sound output is not stopped, and no engine is made');

// ------------------------------------------------------------------ the main menu after the run: as before
await page.evaluate(() => { window.__el.game.triggerGameOver(); });
await page.waitForTimeout(300);
await page.evaluate(() => { const g = window.__el.game; if (g.state !== 'menu') g._toMenu(); });
await page.waitForFunction(() => window.__el.game.state === 'menu');
const z0 = await st();
check(z0.touch === true || z0.key === true, 'back on the main menu after the run, a fresh engine is wanted, as it has been since 6.3.7');
await page.keyboard.press('ArrowDown');
await page.waitForFunction((n) => (window.__el.game.audio.freshened || 0) > n, z0.fresh, { timeout: 5000 });
const z1 = await st();
check(z1.made === z0.made + 1, 'and the first key press there makes it');

// ------------------------------------------------------------------ a computer: as before
await page.evaluate(() => { window.__el.game.audio.keepsEngine = false; });
await page.evaluate(() => { const g = window.__el.game; g.menuIndex = g.menuKeys.indexOf('standard'); g.input('enter'); });
await page.waitForFunction(() => window.__el.game.state === 'standard');
await page.waitForTimeout(1200);
await page.evaluate(() => { window.__el.game.soundStale = false; });
await old(90);
const c1 = await st();
check(c1.touch === true && c1.key === false, 'on another device, a run with an engine 90 seconds old still wants a fresh one at a touch (a minute), not yet at a key press (two)');
await old(130);
const c2 = await st();
check(c2.key === true, 'and at a key press once it is over two minutes old');
check(c2.stops === 0, 'nothing in all of it stopped a sound engine');
check(errors.length === 0, `no errors in the page (${errors.join(' | ')})`);

await browser.close();
console.log(failures ? `${failures} FAILED` : 'all passed');
process.exit(failures ? 1 : 0);
