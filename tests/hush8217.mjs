// Web 8.2.17 (Russell, 29 November 2026: on 8.2.16 "when double tapping, the static does not
// clear within a second at all. It only clears when pausing"). A trial: on an iPhone or iPad,
// during a run, the device's own voice says a moment of nothing (one short word at no volume)
// whenever it has said nothing for a minute, and after every report, because a pause's own line
// is the one thing in a run that the device's voice says. Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/hush8217.mjs http://localhost:8768
//
// Checked (the device's voice replaced by a stand-in that notes what it is asked to say):
// - on any other device, nothing of the kind is ever said;
// - as on an iPhone: in a run, a minute after the device's voice last spoke, one silent word, at
//   no volume; not again until another minute has passed;
// - never while a line is being said: it comes when the line has ended;
// - a double tap: the report first, in Bella's recordings, then the silent word; two double taps
//   in a row bring one;
// - not while paused (the pause's own line is the device's voice, and counts), not on the main
//   menu, not while the device's voice is busy;
// - a page opened as an iPhone has it turned on by itself, and one opened as a computer has not;
// - no page errors.

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8768';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 180000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
await page.waitForTimeout(400);

// The device's voice, replaced by a stand-in.
await page.evaluate(() => {
  const sp = window.__el.speech;
  window.__dev = [];
  sp.synth = { speaking: false, pending: false, speak(u) { window.__dev.push({ text: u.text, volume: u.volume }); }, cancel() {}, getVoices() { return []; } };
  window.__silent = () => window.__dev.filter((d) => d.volume === 0);
  window.__ago = (seconds) => { sp.deviceAt = performance.now() - seconds * 1000; };
  window.__apart = () => { sp.hushedAt = performance.now() - 6000; };
});
const state = () => page.evaluate(() => { const sp = window.__el.speech; return { on: sp.hushOn, hushes: sp.hushes, silent: window.__silent().length, said: window.__dev.map((d) => d.text + '@' + d.volume), speaking: sp.speaking, state: window.__el.game.state }; });
const start = async () => { await page.evaluate(() => { const g = window.__el.game; g.menuIndex = g.menuKeys.indexOf('standard'); g.input('enter'); }); await page.waitForTimeout(1800); };
const quiet = () => page.waitForFunction(() => !window.__el.speech.speaking, null, { timeout: 15000 });

// ------------------------------------------------------------------ any other device
let r = await state();
check(r.on === false, 'on a computer (and an Android phone) the trial is off');
await start();
await quiet();
await page.evaluate(() => { window.__dev.length = 0; window.__ago(200); });
await page.waitForTimeout(400);
await page.evaluate(() => window.__el.game.input('enter'));
await quiet(); await page.waitForTimeout(400);
r = await state();
check(r.state === 'standard' && r.silent === 0 && r.hushes === 0, `there, in a run, the device's voice is never asked for a silent word, a minute on or after a report (${r.said.join(', ') || 'nothing said by it'})`);

// ------------------------------------------------------------------ as on an iPhone
await page.evaluate(() => { const sp = window.__el.speech; sp.hushOn = true; window.__dev.length = 0; window.__ago(30); window.__apart(); });
await page.waitForTimeout(400);
r = await state();
check(r.silent === 0, 'as on an iPhone: half a minute after the device\'s voice last spoke, nothing yet');
await page.evaluate(() => window.__ago(61));
await page.waitForTimeout(400);
r = await state();
const word = await page.evaluate(() => window.__silent()[0] || null);
check(r.silent === 1 && r.hushes === 1 && word && word.text === 'a' && word.volume === 0, `a minute after it last spoke, it says one short word at no volume at all (${JSON.stringify(word)})`);
await page.waitForTimeout(600);
r = await state();
check(r.silent === 1, 'and not again: the minute starts over');

// Never while a line is being said.
await page.evaluate(() => { window.__dev.length = 0; window.__apart(); window.__el.game.tts.speak('Level 5. 30 seconds left.'); window.__ago(200); });
const during = await page.evaluate(() => ({ speaking: window.__el.speech.speaking, silent: window.__silent().length }));
await page.waitForTimeout(150);
const during2 = await page.evaluate(() => ({ speaking: window.__el.speech.speaking, silent: window.__silent().length }));
await quiet(); await page.waitForTimeout(300);
r = await state();
check(during.speaking && during.silent === 0 && (!during2.speaking || during2.silent === 0) && r.silent === 1, `never while a line is being said; it comes once the line has ended (${r.silent})`);

// A double tap: the report, then the silent word, though the minute is not up.
await page.evaluate(() => { window.__dev.length = 0; window.__apart(); window.__ago(10); window.__lines = window.__el.speech.bellaLines; });
await page.evaluate(() => window.__el.game.input('enter'));
const atTap = await page.evaluate(() => ({ speaking: window.__el.speech.speaking, silent: window.__silent().length }));
await quiet(); await page.waitForTimeout(300);
r = await state();
const bella = await page.evaluate(() => window.__el.speech.bellaLines - window.__lines);
check(atTap.speaking && atTap.silent === 0 && r.silent === 1 && bella === 1 && r.said.length === 1, `a double tap: the report first, in Bella's recordings, then the silent word (${r.said.join(', ')})`);
// Two double taps in a row: one.
await page.evaluate(() => { window.__dev.length = 0; window.__ago(10); });
await page.evaluate(() => window.__el.game.input('enter'));
await quiet(); await page.waitForTimeout(300);
r = await state();
check(r.silent === 0, 'a second double tap straight after brings no second one');

// Not while paused; the pause's own line is the device's voice, and counts.
await page.evaluate(() => { window.__dev.length = 0; window.__apart(); window.__ago(200); window.__el.game.input('pause'); });
await page.waitForTimeout(500);
r = await state();
const pausedSince = await page.evaluate(() => (performance.now() - window.__el.speech.deviceAt) / 1000);
check(r.silent === 0 && r.said.some((s) => /^Game paused/.test(s)) && pausedSince < 2, `not while paused: the pause's own line is said by the device's voice (${r.said[0]}), and the minute starts from it`);
await page.evaluate(() => { window.__el.game.input('pause'); });
await quiet(); await page.waitForTimeout(300);
r = await state();
check(r.silent === 0, 'nor straight after the game is resumed');

// The device's voice busy: not then.
await page.evaluate(() => { window.__dev.length = 0; window.__apart(); window.__el.speech.synth.speaking = true; window.__ago(200); });
await page.waitForTimeout(400);
r = await state();
check(r.silent === 0, 'not while the device\'s voice is saying something of its own');
await page.evaluate(() => { window.__el.speech.synth.speaking = false; });
await page.waitForTimeout(300);
r = await state();
check(r.silent === 1, 'once it is free, it comes');

// Not on the main menu.
await page.evaluate(() => { const g = window.__el.game; g._toMenu(''); });
await page.waitForTimeout(600);
await page.evaluate(() => { window.__dev.length = 0; window.__apart(); window.__ago(200); });
await page.waitForTimeout(400);
r = await state();
check(r.state === 'menu' && r.silent === 0, 'not on the main menu, where the device\'s voice speaks anyway');

// ------------------------------------------------------------------ a page opened as an iPhone, and as a computer
{
  const phone = await browser.newContext({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
    hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 } });
  const p = await phone.newPage();
  await p.goto(base + '/play.html');
  const on = await p.evaluate(async () => { const D = await import('./js/device.js'); const S = await import('./js/speech.js'); const kind = D.deviceKind(); return { kind, apple: D.isApple(kind), made: new S.Speech({ hush: D.isApple(kind) }).hushOn, word: S.HUSH_WORD }; });
  check(on.kind === 'iphone' && on.apple && on.made === true && on.word === 'a', `a page opened as an iPhone has the trial on (${on.kind})`);
  await phone.close();
  const off = await page.evaluate(async () => { const D = await import('./js/device.js'); const S = await import('./js/speech.js'); return { kind: D.deviceKind(), made: new S.Speech({ hush: D.isApple(D.deviceKind()) }).hushOn, plain: new S.Speech({}).hushOn }; });
  check(off.made === false && off.plain === false, `one opened as a computer has not (${off.kind})`);
}

check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
