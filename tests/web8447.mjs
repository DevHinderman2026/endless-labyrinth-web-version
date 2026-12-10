// Web 8.4.47 (7 December 2026): the bug review's fixes that have no test of their own elsewhere.
// - A character's line held after a fall in a Chaos museum (8.4.42) is let go when the museum ends
//   before it carries on; and no sound of a run stays held once the run is over.
// - An echo unplugged for good hands its reverb back at once (its impulse taken out): Bella's own
//   after she falls silent, and an area's in a world.
// - An echo that could not be decoded is tried again the next time it is asked for.
// - The screen's status line in Wizard and The Cursed Park: "1 life", "1 shot", "1 round won"; and the
//   voice's "1 second" in a break's last second and of the seabed's air.
// - On a computer, the Museum's Bottomless Pools topic names a key, not a swipe.
// (The Museum's edge and a swipe: tests/museum.mjs. A world's end in the run's last seconds:
// tests/web8435.mjs. An iPhone's sound called interrupted: tests/keep8229.mjs.)
//   node --import ./tests/github-stub.mjs tests/web8447.mjs http://localhost:8765

import { chromium } from 'playwright';
import { keyWords, LEFTOVER } from '../js/keywords.js';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

// ---------------------------------------------------------------- the wording, in Node
const pools = keyWords('Walk into a pool, one swipe at a time, and you fall in. But when you are running, the edge stops you once.');
check(!LEFTOVER.test(pools) && /one press of the up arrow at a time/.test(pools), `on a computer the Museum's pools topic names the key: ${pools}`);

// ---------------------------------------------------------------- the browser
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 90000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
await page.evaluate(() => { window.__el.game.utOnly = ['labyrinth', 'island', 'tower', 'battle', 'event']; });   // (9.0.0: this test is of the old five kinds of area; tests/web900.mjs is of the new nine)
await page.evaluate(() => {
  const g = window.__el.game;
  window.__frames = async (seconds) => { for (let i = 0; i < Math.round(seconds * 30); i++) { g.frame(1 / 30); await new Promise((r) => setTimeout(r, 1000 / 30)); } };
  window.__menu = async () => { for (let i = 0; i < 20 && g.state !== 'menu'; i++) { if (g.playing) { g.input('back'); g.input('yes'); } else g.input('enter'); await new Promise((r) => setTimeout(r, 100)); } };
});

// ---------------------------------------------------------------- a held line is let go
const held = await page.evaluate(async () => {
  const g = window.__el.game; const a = window.__el.audio; const frames = window.__frames;
  g.startChaos();
  await frames(0.3);
  g._chaosClearEverything(); g.chaosMuseumCount = 0; g.chaosNext = 'museum'; g._setupChaosLevel();
  await frames(1.0);
  const mu = g.mu; const r = { state: g.state, chaos: !!(mu && mu.chaos) };
  if (!mu) return r;
  for (const c of mu.creatures) { c.x = 38; c.y = 38; c.mode = 'sleep'; }
  mu.pools = [{ pos: [0, 0], r: 3, voice: null }];
  g.playerPos = [0, 5]; g._face(0, true);
  g.towerHp = 120; g.timeLeft = 200;
  // The character is in the middle of a memory.
  const sp = mu.speaker; const story = g._muLine('memory', 1);
  for (let i = 0; i < 60 && g._muTalking(); i++) await frames(0.1);
  sp.queue = []; mu.warnCool = 99;
  for (let i = 0; i < 80 && !(sp.voice && sp.voice.busy && sp.line === story); i++) { if (!sp.voice) g._muSay(story); await frames(0.1); }
  const voice = sp.voice;
  await frames(0.3);
  g.input('up');                       // a walking step, straight into the pool
  await frames(0.2);
  r.held = !!voice && !!sp.held && sp.held.voice === voice && voice.paused && a.live.has(voice);
  // The run is quit before the memory carries on.
  g.input('back'); g.input('yes');
  await frames(0.2);
  r.menu = g.state;
  r.stopped = !!voice && voice.stopped && !a.live.has(voice);
  r.noneHeld = [...a.live].filter((v) => v.paused).length;
  // And whatever a mode might leave held is stopped when a run ends (game.js _stopRunSounds).
  g.startGame('standard');
  await frames(0.3);
  const stray = a.play('ammo_beacon', { loops: 0, volume: 0.2, keep: true });
  if (stray) stray.pause();
  r.strayHeld = !!stray && stray.paused && a.live.has(stray);
  g.triggerGameOver();
  r.strayStopped = !!stray && stray.stopped && !a.live.has(stray);
  g.input('enter');
  return r;
});
check(held.state === 'museum' && held.chaos, 'a Chaos museum to test with: ' + JSON.stringify({ state: held.state, chaos: held.chaos }));
check(held.held, 'a fall while the character tells a memory: the memory is held (8.4.42)');
check(held.menu === 'menu' && held.stopped && held.noneHeld === 0, `the run quit before it carries on: the held memory is stopped, and nothing is left held: ${JSON.stringify(held)}`);
check(held.strayHeld && held.strayStopped, 'a sound of a run that is still held when the run ends is stopped with it');

// ---------------------------------------------------------------- an unplugged echo hands its reverb back
const echo = await page.evaluate(async () => {
  const g = window.__el.game; const a = window.__el.audio; const sp = window.__el.speech; const frames = window.__frames;
  await window.__menu();
  const r = {};
  // Bella's own echo, once she has fallen silent and it has rung out.
  g.startGame('standard');
  await frames(0.5);
  const b = sp.bella;
  await b.say('Level 2.');
  const node = b.echo ? b.echo.node : null;
  r.had = !!node && !!node.buffer;
  const resets = b.resets;
  for (let i = 0; i < 100 && b.echo; i++) await frames(0.1);
  r.reset = b.resets > resets && !b.echo;
  r.bella = node ? node.buffer : 'none';
  // And she speaks in a new one afterwards, as before.
  await b.say('Level 3.');
  r.again = !!b.echo && b.echo.node !== node && !!b.echo.node.buffer;
  await window.__menu();
  // An area of a world: its echo unplugged when the world's rooms go.
  g.startUltimate();
  await frames(0.5);
  const buses = [...a.areaBuses.values()].filter((x) => x.conv);
  r.areas = buses.length;
  const convs = buses.map((x) => x.conv);
  r.live = convs.every((c) => !!c.buffer);
  a.setAreaRooms([], { now: true });
  r.dropped = convs.every((c) => c.buffer === null);
  g.triggerGameOver(); g.input('enter');
  // An echo that could not be decoded is asked for again.
  await window.__menu();
  const key = 'lab'; const k = key + '#0';
  const kept = a.irBuffers.get(k);
  a.irBuffers.delete(k);
  const real = a._decodeEntry.bind(a);
  let calls = 0;
  a._decodeEntry = (e) => { calls += 1; return calls === 1 ? Promise.reject(new Error('could not decode')) : real(e); };
  let first = 'resolved';
  try { await a._irBuffer(key, 0); } catch (e) { first = 'rejected'; }
  r.first = first; r.forgotten = !a.pending.has('ir:' + k);
  let second = null;
  try { second = await a._irBuffer(key, 0); } catch (e) { second = null; }
  a._decodeEntry = real;
  r.second = !!second && second.length > 0 && a.irBuffers.get(k) === second && calls === 2;
  if (!a.irBuffers.get(k) && kept) a.irBuffers.set(k, kept);
  return r;
});
check(echo.had && echo.reset && echo.bella === null, `Bella's echo, unplugged at her reset, has its impulse taken out: ${JSON.stringify({ had: echo.had, reset: echo.reset, buffer: echo.bella })}`);
check(echo.again, 'and her next line is heard in a new echo, as before');
check(echo.areas > 0 && echo.live && echo.dropped, `a world's areas: each echo unplugged with the world has its impulse taken out (${echo.areas} of them)`);
check(echo.first === 'rejected' && echo.forgotten && echo.second, `an echo that could not be decoded is not remembered as on its way: asked for again, it is decoded: ${JSON.stringify({ first: echo.first, forgotten: echo.forgotten, second: echo.second })}`);

// ---------------------------------------------------------------- the screen's status line
const status = await page.evaluate(async () => {
  const g = window.__el.game; const frames = window.__frames;
  const { default: wizard } = await import('./js/modes/wizard.js');
  const { default: cursed } = await import('./js/modes/cursedpark.js');
  await window.__menu();
  g.startWizard();
  await frames(0.3);
  g.cp.lives = 1; g.cp.shots = 1; g.cp.score = 1;
  const w1 = wizard.status(g);
  g.cp.lives = 3; g.cp.shots = 5; g.cp.score = 0;
  const w2 = wizard.status(g);
  await window.__menu();
  g.startCursedPark();
  await frames(0.3);
  g.cp.lives = 1; g.cp.shots = 1;
  const c1 = cursed.status(g);
  g.cp.lives = 2; g.cp.shots = 0;
  const c2 = cursed.status(g);
  await window.__menu();
  return { w1, w2, c1, c2 };
});
check(/ 1 life\. 1 shot\. 1 round won\.$/.test(status.w1) && / 3 lives\. 5 shots\. 0 rounds won\.$/.test(status.w2), `Wizard's status line: ${status.w1} | ${status.w2}`);
check(/ 1 life\. 1 shot\. Score /.test(status.c1) && / 2 lives\. 0 shots\. Score /.test(status.c2), `The Cursed Park's status line: ${status.c1} | ${status.c2}`);

// ---------------------------------------------------------------- what the voice says of one second
const one = await page.evaluate(async () => {
  const g = window.__el.game; const frames = window.__frames;
  const said = [];
  const speak = g.tts.speak.bind(g.tts); g.tts.speak = (t, o) => { said.push(String(t)); return speak(t, o); };
  const last = () => said[said.length - 1] || '';
  const r = {};
  await window.__menu();
  g.startWizard();
  await frames(0.3);
  const brk = g.cp.brk;
  g.cp.brk = { t: 0.4 }; g._cpReport(); r.wizard = last();
  g.input('clock'); r.clock = last();
  g.cp.brk = { t: 17.2 }; g._cpReport(); r.wizardMany = last();
  g.cp.brk = brk;
  await window.__menu();
  g.startCursedPark();
  await frames(0.3);
  const brk2 = g.cp.brk;
  g.cp.brk = { t: 0.4 }; g._cpReport(); r.cursed = last();
  g.cp.brk = brk2;
  await window.__menu();
  g.startIsland();
  await frames(0.3);
  const phase = g.islandPhase; const air = g.islandAir;
  g.islandPhase = 'seabed'; g.islandAir = 1.4; g.input('enter'); r.island = last();
  g.islandAir = 12.9; g.input('enter'); r.islandMany = last();
  g.islandPhase = phase; g.islandAir = air;
  g.tts.speak = speak;
  await window.__menu();
  r.sayable = [r.wizard, r.clock, r.cursed, r.island].every((t) => window.__el.speech.bella.canSay(t));
  return r;
});
check(/ Break, 1 second\. /.test(one.wizard) && /^Break, 1 second\.$/.test(one.clock) && / Break, 18 seconds\. /.test(one.wizardMany) && / Break, 1 second\. /.test(one.cursed),
  `a break's last second is "1 second", in the report and on the clock key: ${one.wizard} | ${one.clock} | ${one.cursed}`);
check(/^1 second of air\. /.test(one.island) && /^12 seconds of air\. /.test(one.islandMany), `the seabed's last second of air is "1 second of air": ${one.island} | ${one.islandMany}`);
check(one.sayable, 'and Bella has the recordings to say each of them');

const real = errors.filter((e) => !/github|CORS|Failed to fetch/i.test(e));
check(real.length === 0, 'no page errors' + (real.length ? ': ' + real.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
