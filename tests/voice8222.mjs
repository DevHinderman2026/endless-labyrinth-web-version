// The voice's reset (web 8.2.22). Russell, 29 November 2026: "the static keeps coming back and I
// think I know what the cause is: it's when the voice is speaking ... once that voice line is
// done, that voice engine must reset." Bella now leaves nothing plugged into the game's sound
// between her lines (js/voice.js reset()), and a run's recorded lines no longer tell the device's
// voice to stop when it is saying nothing (js/speech.js _cancelDevice).
//   node --import ./tests/github-stub.mjs tests/voice8222.mjs http://localhost:8765
// It cannot hear: it checks what is plugged in and what is unplugged, and when.
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
// Every unplugging of a sound node is counted, by kind, and every order to the device's voice.
await page.addInitScript(() => {
  window.__un = { ConvolverNode: 0, GainNode: 0, AudioBufferSourceNode: 0 };
  for (const kind of Object.keys(window.__un)) {
    const P = window[kind] && window[kind].prototype;
    if (!P) continue;
    const real = P.disconnect;
    P.disconnect = function (...a) { window.__un[kind] += 1; return real.apply(this, a); };
  }
  // A stand-in for the device's voice, so its timing is the same on every machine: a line takes
  // 60 ms a letter, `speaking` is true while one is being said, and cancel() stops it.
  window.__dev = { cancel: 0, speak: [] };
  const fake = {
    speaking: false, pending: false, timers: new Set(), onvoiceschanged: null,
    getVoices: () => [],
    speak(u) {
      window.__dev.speak.push(u.text);
      fake.speaking = true;
      const t = setTimeout(() => { fake.timers.delete(t); fake.speaking = fake.timers.size > 0; if (u.onend) u.onend(); }, 60 * String(u.text).length);
      fake.timers.add(t);
    },
    cancel() { window.__dev.cancel += 1; for (const t of fake.timers) clearTimeout(t); fake.timers.clear(); fake.speaking = false; },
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

const state = () => page.evaluate(() => {
  const b = window.__el.speech.bella;
  return { playing: b.playing.size, lines: b.lines.size, echo: !!b.echo, key: b.echo ? b.echo.key : null, tail: b.echo ? b._tailMs(b.echo) : 0,
    resets: b.resets, made: b.echoesMade, timer: b.resetTimer !== null, un: { ...window.__un }, dev: { cancel: window.__dev.cancel, speak: window.__dev.speak.length },
    bellaLines: window.__el.speech.bellaLines, deviceLines: window.__el.speech.deviceLines, busy: window.__el.speech.deviceBusy, cancels: window.__el.speech.deviceCancels };
});
const waitSilent = () => page.waitForFunction(() => window.__el.speech.bella.playing.size === 0 && !window.__el.speech.speaking, null, { timeout: 20000 });

// ------------------------------------------------------------------ a run: a line, then the reset
// A run of Standard Mode, standing still (the game's own frames are not run: only the voice).
await page.evaluate(() => { const g = window.__el.game; g.menuIndex = g.menuKeys.indexOf('standard'); g.input('enter'); });
await page.waitForFunction(() => window.__el.game.state === 'standard');
await waitSilent();
await page.waitForTimeout(400);
await page.evaluate(() => window.__el.speech.bella.reset());
const s0 = await state();
check(s0.echo === false && s0.lines === 0 && s0.playing === 0, `before a line, nothing of the voice is plugged in: ${JSON.stringify({ echo: s0.echo, lines: s0.lines })}`);

await page.evaluate(() => window.__el.game.tts.speak('Level 2.', { interrupt: true }));
await page.waitForFunction(() => window.__el.speech.bella.playing.size > 0, null, { timeout: 5000 });
const s1 = await state();
check(s1.playing === 1 && s1.lines === 1 && s1.echo && s1.made === s0.made + 1 && !s1.timer && s1.bellaLines === s0.bellaLines + 1,
  `while she says "Level 2.": the line's nodes and her echo for this room (${s1.key}) are plugged in, and no reset is waiting`);
check(s1.tail >= 250 && s1.tail <= 6250, `her echo rings ${s1.tail} ms after her last word (the room's length and a quarter second more)`);
await waitSilent();
const s2 = await state();
check(s2.playing === 0 && s2.timer && s2.echo && s2.resets === s1.resets, 'the line has ended: the reset is waiting for her echo to ring out, and has not come early');
await page.waitForTimeout(250);
const s2b = await state();
check(s2b.lines === 0 && s2b.un.AudioBufferSourceNode > s1.un.AudioBufferSourceNode && s2b.un.GainNode >= s1.un.GainNode + 2,
  `a tenth of a second after the line its own nodes are unplugged (recordings ${s2b.un.AudioBufferSourceNode - s1.un.AudioBufferSourceNode}, gains ${s2b.un.GainNode - s1.un.GainNode}); it was four seconds`);
await page.waitForTimeout(s1.tail + 300);
const s3 = await state();
check(s3.resets === s1.resets + 1 && s3.echo === false && s3.lines === 0 && !s3.timer && s3.un.ConvolverNode === s1.un.ConvolverNode + 1,
  `then the reset: her echo is unplugged and forgotten, nothing of the voice is left (${JSON.stringify({ resets: s3.resets, echo: s3.echo, lines: s3.lines })})`);

// The next line builds everything anew, and is reset again.
await page.evaluate(() => window.__el.game.tts.speak('Level 3.', { interrupt: true }));
await page.waitForFunction(() => window.__el.speech.bella.playing.size > 0, null, { timeout: 5000 });
const s4 = await state();
check(s4.echo && s4.made === s3.made + 1 && s4.lines === 1, 'her next line builds a new echo and new nodes');
await waitSilent();
await page.waitForTimeout(s4.tail + 400);
const s5 = await state();
check(s5.resets === s3.resets + 1 && !s5.echo && s5.lines === 0, 'and when it is done she is reset again: once after every line');

// ------------------------------------------------------------------ sentences of one line, and a line cut off by the next
await page.evaluate(() => window.__el.game.tts.speak('Floor 2 of 5. 75 seconds.', { interrupt: true }));
await page.waitForFunction(() => window.__el.speech.bella.playing.size > 0, null, { timeout: 5000 });
let between = 0; let madeMost = 0;
for (let i = 0; i < 60; i++) {
  const s = await state();
  madeMost = Math.max(madeMost, s.made);
  if (s.resets !== s5.resets) between += 1;
  if (!s.playing && !(await page.evaluate(() => window.__el.speech.speaking))) break;
  await page.waitForTimeout(80);
}
check(between === 0 && madeMost === s5.made + 1, 'the two sentences of one line share one echo, and no reset comes between them');
await page.waitForTimeout(s4.tail + 400);
const s6 = await state();
check(s6.resets === s5.resets + 1 && !s6.echo, 'the reset comes when the whole line has been said');

await page.evaluate(() => window.__el.game.tts.speak('Floor 3 of 7, 100 health, 4 items, 2 to go. Clock 75 seconds. Facing north.', { interrupt: true }));
await page.waitForFunction(() => window.__el.speech.bella.playing.size > 0, null, { timeout: 5000 });
await page.waitForTimeout(300);
await page.evaluate(() => window.__el.game.tts.speak('Level 4.', { interrupt: true }));
await page.waitForFunction(() => window.__el.speech.bella.playing.size > 0, null, { timeout: 5000 });
const s7 = await state();
check(s7.resets === s6.resets && s7.echo && s7.made === s6.made + 1 && !s7.timer, 'a line cut off by the next: she is still speaking, so no reset, and the same echo serves both');
await waitSilent();
await page.waitForTimeout(s7.tail + 400);
const s8 = await state();
check(s8.resets === s6.resets + 1 && !s8.echo && s8.lines === 0, 'one reset once she has fallen silent, and the cut-off line\'s nodes are unplugged too');

// ------------------------------------------------------------------ the device's voice is not prodded by her lines
check(s8.dev.cancel === s0.dev.cancel && s8.dev.speak === s0.dev.speak && s8.cancels === s0.cancels && s8.deviceLines === s0.deviceLines,
  `through all of those lines of a run (${s8.bellaLines - s0.bellaLines} of Bella's, each interrupting) the device's voice was never told to stop, nor to speak (${s8.dev.cancel - s0.dev.cancel} cancels)`);

// A pause: "Game paused." is the device's voice's; Bella is cut off, and reset.
await page.evaluate(() => window.__el.game.tts.speak('Floor 3 of 7, 100 health, 4 items, 2 to go. Clock 75 seconds. Facing north.', { interrupt: true }));
await page.waitForFunction(() => window.__el.speech.bella.playing.size > 0, null, { timeout: 5000 });
await page.evaluate(() => window.__el.game.input('pause'));
await page.waitForTimeout(150);
const p1 = await state();
check(p1.playing === 0 && p1.dev.speak === s8.dev.speak + 1 && p1.busy === true && p1.dev.cancel === s8.dev.cancel,
  `a pause cuts her off and the device's voice says its line; it had nothing to stop, so it was not told to (${JSON.stringify(p1.dev)})`);
// Resuming interrupts the device's voice: now it has something to stop.
await page.evaluate(() => window.__el.game.input('pause'));
const p2 = await state();
check(p2.dev.cancel === p1.dev.cancel + 1 && p2.cancels === p1.cancels + 1, 'resuming while "Game paused." is being said tells the device\'s voice to stop, as before');
// ("Game resumed." is hers, the run being under way again: the reset follows it.)
await waitSilent();
await page.waitForTimeout(s7.tail + 500);
const p3 = await state();
check(p3.resets === s8.resets + 1 && !p3.echo && p3.lines === 0 && !p3.timer, 'and Bella, cut off by the pause and then saying "Game resumed.", is reset once she is silent: ' + JSON.stringify([s8.resets, p3.resets]));
// Once the device's voice has ended, her next line stops nothing.
await page.waitForFunction(() => !window.speechSynthesis.speaking && !window.__el.speech.speaking, null, { timeout: 10000 });
const p4 = await state();
await page.evaluate(() => window.__el.game.tts.speak('Level 5.', { interrupt: true }));
await page.waitForFunction(() => window.__el.speech.bella.playing.size > 0, null, { timeout: 5000 });
const p5 = await state();
check(p4.busy === false && p5.dev.cancel === p4.dev.cancel && p5.bellaLines === p4.bellaLines + 1, 'once the device\'s voice has finished, her next line does not touch it');
// A line of hers that comes while the device's voice is still speaking does stop it.
await page.evaluate(() => { window.__el.game.tts.speak('Game resumed.', { interrupt: true, device: true }); });
await page.waitForTimeout(80);
await page.evaluate(() => window.__el.game.tts.speak('Level 6.', { interrupt: true }));
const p6 = await state();
check(p6.dev.cancel === p5.dev.cancel + 1, 'a line of hers that comes while the device\'s voice is still speaking stops it, as before');
await waitSilent();

// Back at the menu the device's voice says everything, and a new menu line stops the one before.
await page.evaluate(() => { window.__el.game._toMenu(); });
await page.waitForTimeout(200);
const m0 = await state();
await page.evaluate(() => { window.__el.game.input('down'); });
await page.waitForTimeout(100);
await page.evaluate(() => { window.__el.game.input('down'); });
await page.waitForTimeout(100);
const m1 = await state();
check(m1.dev.speak >= m0.dev.speak + 2 && m1.dev.cancel >= m0.dev.cancel + 1 && m1.bellaLines === m0.bellaLines,
  `in the menu the device's voice speaks, and a new line stops the one before it (${m1.dev.speak - m0.dev.speak} lines, ${m1.dev.cancel - m0.dev.cancel} stops)`);

check(errors.length === 0, `no page errors: ${errors.join(' | ')}`);
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
