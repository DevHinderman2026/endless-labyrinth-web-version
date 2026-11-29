// Web 8.2.18 (Russell, 29 November 2026, on 8.2.17: "the static appeared within five seconds of
// me playing ... It did absolutely nothing. The only time it stopped was when it was paused").
// The silent word of 8.2.17 is gone, and the play page can be opened with one part of its sound
// left out (js/trial.js), so that his ears can find the part the static comes from.
// Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/trial8218.mjs http://localhost:8768
//
// Checked:
// - opened the usual way: nothing is left out, the limiter is there, a run's report is Bella's,
//   a run asks for a fresh engine once its engine is old, and nothing of 8.2.17's silent word
//   remains;
// - ?without=limiter: no limiter, the whole game at half level, and sound still flows;
// - ?without=echo: every echo the engine makes passes nothing on, and a run still plays;
// - ?without=hrtf: every panner is the simple kind and stays so when asked for the other;
// - ?without=recordings: a run's report is said by the device's voice, none of it by Bella;
// - ?without=renewal: a run never asks for a fresh engine, the main menu still does;
// - ?without=lowdelay: the engine is made with the 'playback' hint; ?without=ambient: the page
//   does not set the phone's kind of sound;
// - several at once, and a word that is not one of them changes nothing;
// - no page errors anywhere.

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8768';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });

// Opens the play page with this ending to its address, starts Standard Mode, walks a step, asks
// for the report, and says what it found.
async function play(ending) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // What the engine is made with, and what the page tells the phone its sound is.
  await page.addInitScript(() => {
    window.__hints = [];
    const AC = window.AudioContext;
    window.AudioContext = class extends AC { constructor(o) { super(o); window.__hints.push(o && o.latencyHint ? o.latencyHint : null); } };
    window.__session = { set: 0 };
    try { Object.defineProperty(navigator, 'audioSession', { value: { set type(v) { window.__session.set += 1; window.__session.type = v; } }, configurable: true }); } catch (e) { /* none */ }
  });
  await page.goto(base + '/play.html?desktop=1' + ending);
  await page.click('#start');
  await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 180000 });
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
  await page.waitForTimeout(400);
  const menuWants = await page.evaluate(() => { const g = window.__el.game; g.soundStale = true; const w = g.freshSoundWanted(true); g.soundStale = false; return w; });
  await page.evaluate(() => { const g = window.__el.game; g.menuIndex = g.menuKeys.indexOf('standard'); g.input('enter'); });
  await page.waitForTimeout(1800);
  await page.waitForFunction(() => !window.__el.speech.speaking, null, { timeout: 15000 });
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(500);
  const before = await page.evaluate(() => ({ b: window.__el.speech.bellaLines, d: window.__el.speech.deviceLines }));
  await page.evaluate(() => window.__el.game.input('enter'));
  await page.waitForTimeout(900);
  const found = await page.evaluate(async ({ before }) => {
    const T = await import('./js/trial.js');
    const g = window.__el.game; const a = g.audio; const sp = window.__el.speech;
    const conv = a.ctx.createConvolver();
    const pan = a.ctx.createPanner();
    try { pan.panningModel = 'HRTF'; } catch (e) { /* refused */ }
    // A run whose engine is two minutes old: does it ask for a fresh one?
    const made = a.madeAt; a.madeAt = performance.now() - 130000;
    const runWants = g.freshSoundWanted(true);
    a.madeAt = made;
    const t0 = a.ctx.currentTime;
    await new Promise((r) => setTimeout(r, 300));
    return {
      out: [...T.WITHOUT].sort().join(','),
      state: g.state, playing: !!g.playing,
      limiter: a.limiter ? a.limiter.constructor.name : null,
      conv: conv.constructor.name, convGain: conv.gain ? conv.gain.value : null,
      pan: pan.panningModel,
      bella: sp.bellaLines - before.b, device: sp.deviceLines - before.d,
      runWants,
      flows: a.ctx.state === 'running' && a.ctx.currentTime > t0,
      voices: a.live ? (a.live.size ?? a.live.length) : -1,
      hints: [...new Set(window.__hints)].join(','), session: window.__session.type || null,
      hush: 'hush' in sp || 'hushOn' in sp || '_voiceHush' in g,
    };
  }, { before });
  found.menuWants = menuWants;
  found.errors = errors;
  await page.close();
  return found;
}

// ------------------------------------------------------------------ the usual way
let r = await play('');
check(r.out === '' && r.limiter === 'DynamicsCompressorNode' && r.conv === 'ConvolverNode' && r.pan === 'HRTF', `opened the usual way, nothing is left out: limiter, echoes and placing round the head as always (${r.limiter}, ${r.conv}, ${r.pan})`);
check(r.playing && r.bella >= 1 && r.device === 0, `there a run's report is said by Bella's recordings (${r.bella} of hers, ${r.device} of the device's)`);
check(r.runWants === true && r.menuWants === true, 'and a run whose engine is old asks for a fresh one, as the main menu does after a run');
check(r.hush === false, 'nothing of 8.2.17\'s silent word remains');
check(r.hints === 'balanced' && r.session === 'ambient', `the engine is made with the middling hint and the page calls its sound ambient (${r.hints}, ${r.session})`);
check(r.errors.length === 0, 'no page errors' + (r.errors.length ? ': ' + r.errors.slice(0, 2).join(' | ') : ''));

// ------------------------------------------------------------------ one part left out
r = await play('&without=limiter');
check(r.out === 'limiter' && r.limiter === null && r.flows && r.playing && r.voices > 0, `without=limiter: no limiter, and the run plays on (${r.voices} sounds)`);
check(r.conv === 'ConvolverNode' && r.pan === 'HRTF' && r.bella >= 1, 'and nothing else is left out');
check(r.errors.length === 0, 'no page errors' + (r.errors.length ? ': ' + r.errors.slice(0, 2).join(' | ') : ''));

r = await play('&without=echo');
check(r.out === 'echo' && r.conv === 'GainNode' && r.convGain === 0, `without=echo: every echo the engine makes passes nothing on (${r.conv}, ${r.convGain})`);
check(r.playing && r.flows && r.voices > 0 && r.limiter === 'DynamicsCompressorNode' && r.bella >= 1, 'and the run plays on, limiter and Bella as always');
check(r.errors.length === 0, 'no page errors' + (r.errors.length ? ': ' + r.errors.slice(0, 2).join(' | ') : ''));

r = await play('&without=hrtf');
check(r.out === 'hrtf' && r.pan === 'equalpower', `without=hrtf: a panner is the simple kind, and stays so when asked for the other (${r.pan})`);
check(r.playing && r.flows && r.voices > 0 && r.conv === 'ConvolverNode', 'and the run plays on');
check(r.errors.length === 0, 'no page errors' + (r.errors.length ? ': ' + r.errors.slice(0, 2).join(' | ') : ''));

r = await play('&without=recordings');
check(r.out === 'recordings' && r.bella === 0 && r.device >= 1, `without=recordings: a run's report is said by the device's voice, none of it by Bella (${r.bella} of hers, ${r.device} of the device's)`);
check(r.errors.length === 0, 'no page errors' + (r.errors.length ? ': ' + r.errors.slice(0, 2).join(' | ') : ''));

r = await play('&without=renewal');
check(r.out === 'renewal' && r.runWants === false && r.menuWants === true, 'without=renewal: a run never asks for a fresh engine; the main menu after a run still does');
check(r.errors.length === 0, 'no page errors' + (r.errors.length ? ': ' + r.errors.slice(0, 2).join(' | ') : ''));

r = await play('&without=lowdelay');
check(r.out === 'lowdelay' && r.hints === 'playback' && r.playing && r.flows && r.session === 'ambient', `without=lowdelay: every engine is made with the 'playback' hint, and the run plays on (${r.hints})`);
r = await play('&without=ambient');
check(r.out === 'ambient' && r.session === null && r.hints === 'balanced' && r.playing && r.flows, `without=ambient: the page does not say what kind its sound is (${r.session})`);
check(r.errors.length === 0, 'no page errors' + (r.errors.length ? ': ' + r.errors.slice(0, 2).join(' | ') : ''));

// ------------------------------------------------------------------ several, and a wrong word
r = await play('&without=limiter,echo');
check(r.out === 'echo,limiter' && r.limiter === null && r.conv === 'GainNode' && r.pan === 'HRTF' && r.playing, 'several at once, with a comma: both are left out and nothing else');
r = await play('&without=everything');
check(r.out === '' && r.limiter === 'DynamicsCompressorNode' && r.conv === 'ConvolverNode' && r.pan === 'HRTF' && r.bella >= 1, 'a word that is not one of them leaves the game as it is');
check(r.errors.length === 0, 'no page errors' + (r.errors.length ? ': ' + r.errors.slice(0, 2).join(' | ') : ''));

await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
