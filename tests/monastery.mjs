// The Monastery (web 10.0.0) and its Chaos level. Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/monastery.mjs http://localhost:8790

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8790';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => { window.__elNoChests = true; });
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 120000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
await page.evaluate(() => {
  const g = window.__el.game; const a = window.__el.audio; const t = window.__t = { said: [], played: [] };
  const speak = g.tts.speak.bind(g.tts); g.tts.speak = (x, o) => { if (x) t.said.push(x); return speak(x, o); };
  const play = a.play.bind(a); a.play = (n, o) => { const v = play(n, o); t.played.push(n); return v; };
  t.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  t.menu = () => { if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); } };
  t.go = (s) => { for (let i = 0; i < Math.round(s / 0.02); i++) g.updateMonastery(0.02); };
  t.loops = (re) => [...a.live].filter((v) => v.loop && !v.stopped && !v.fadingOut && re.test(v.name));
  t.key = () => { for (let i = 0; i < 1000 && !(g.mk && g.mk.key); i++) g.updateMonastery(0.02); return g.mk.key; };
  t.take = () => { const k = t.key(); const from = [...g.playerPos]; const d = Math.hypot(k.pos[0] - from[0], k.pos[1] - from[1]); g.playerPos = [...k.pos]; g.updateMonastery(0.001); return d; };
});

const menu = await page.evaluate(() => { const g = window.__el.game; const k = g._menuGroups().classic.keys; return [k.indexOf('monastery') === k.indexOf('park') + 1, g._menuItems().some((i) => i.key === 'monastery')]; });
check(menu.every(Boolean), 'under Classic Modes, after the Water Park');

const run = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  g.startMonastery(); out.start = Math.round(g.timeLeft); out.low = t.played.includes('mk_low');
  await t.sleep(1500); t.go(0.1);
  out.voices = t.loops(/^mk_monk/).length; out.silent = g.mk.choir.every((c) => c.gain === 0);
  t.key(); g.updateMonastery(0.02); out.keySounds = t.loops(/^mk_key$/).length; out.inside = Math.max(...g.mk.key.pos.map(Math.abs)) <= g.mk.half;
  const c0 = g.timeLeft; const b = g.playerPos; out.d = [];
  for (let i = 0; i < 4; i++) { g._mkQuiet(g.mk.credit); g.mk.credit = null; out.d.push(t.take()); t.go(2.2); }
  out.monks = g.mk.monks; t.go(3); out.singing = g.mk.choir.filter((c) => c.gain > 0.05).length;
  t.said.length = 0; g.input('enter'); out.report = t.said.slice(); t.said.length = 0; g.input('clock'); out.clock = t.said.slice();
  // The fifth: the next wing, the clock waiting, a credit coming along.
  t.key(); g._mkQuiet(g.mk.credit); g.mk.credit = null; g._mkNewCredit(30); t.played.length = 0; g.playerPos = [...g.mk.key.pos]; g._mkTouch();
  const t0 = g.timeLeft; const half0 = g.mk.half; g.updateMonastery(0.02); const p0 = [...g.playerPos]; g._mkStep('up'); out.held = p0.join() === g.playerPos.join();
  t.go(10.6); out.waited = Math.abs(t0 - g.timeLeft) < 1.5; out.wing = g.mk.wing; out.bigger = g.mk.half > half0; out.walk = t.played.filter((n) => /mk_bell|mu_door_open|step_stone/.test(n)).map((n) => n.replace(/_\d$/, ''));
  out.credit = g.mk.credit && g.mk.credit.value; out.air = g.mk.amb.name; out.airs = t.loops(/amb_file/).length;
  // Taking the credit.
  g.updateMonastery(0.02); out.beacon = t.loops(/^credit_beacon/).map((v) => v.name); const b4 = g.timeLeft; t.played.length = 0; g.playerPos = [...g.mk.credit.pos]; if (g.mk.key) g.mk.key.pos = [g.mk.credit.pos[0] + 12, g.mk.credit.pos[1]]; g.updateMonastery(0.001);
  out.gain = Math.round(g.timeLeft - b4); out.coins = t.played.filter((n) => /^credit_\d/.test(n)); out.gone = t.loops(/^credit_beacon/).length;
  return out;
});
check(run.start === 180, `three minutes to begin with (${run.start})`);
check(!run.low, '(10.0.13) no chant before the first key');
check(run.voices === 12 && run.silent, `twelve voices wait, unheard (${run.voices})`);
check(run.keySounds === 1 && run.inside, 'one key is shaken, inside the wing');
check(run.monks === 4 && run.singing === 4, `four keys, four monks singing (${run.monks}, ${run.singing})`);
check(run.d.every((d, i) => d >= 11.9 + 1.5 * i && d <= 18.1 + 1.5 * i), 'each key a little farther: ' + run.d.map((d) => d.toFixed(1)).join(', '));
check(/^4 keys\. Clock (?:\d+ minutes?(?: \d+ seconds?)?|\d+ seconds?)\./.test(run.report[0] || '') && /Facing/.test(run.report[0]), 'the report: ' + run.report[0]);
check(/^(?:\d+ minutes?(?: \d+ seconds?)?|\d+ seconds?) left\.$/.test(run.clock[0] || ''), 'T says the clock: ' + run.clock[0]);
check(run.held && run.waited && run.wing === 1 && run.bigger, 'the fifth monk opens the next wing, bigger, the clock waiting');
check(run.walk[0] === 'mk_bell' && run.walk[1] === 'mu_door_open' && run.walk.filter((n) => n === 'step_stone').length === 6, 'bell, door, six steps: ' + run.walk.join());
check(run.credit === 30 && same(run.beacon, ['credit_beacon_60']), 'a credit not taken comes along, with its beacon: ' + JSON.stringify([run.credit, run.beacon]));
check(/morning_birds/.test(run.air) && run.airs === 1, 'the garden, and only its air: ' + run.air);
check(run.gain === 30 && same(run.coins, ['credit_30']) && run.gone === 0, 'thirty seconds and three coins: ' + JSON.stringify([run.gain, run.coins]));

const later = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const M = await import('./js/modes/monastery.js'); const out = {}; const vals = {};
  g.timeLeft = 5000; const wings = new Set();
  for (let i = 0; i < 26; i++) { t.take(); t.go(9.5); wings.add(g.mk.amb.name); if (g.mk.credit) vals[g.mk.credit.value] = g.mk.credit.beacon; if (g.mk.credit && i % 2) { g._mkQuiet(g.mk.credit); g.mk.credit = null; } }
  out.keys = g.mk.keys; out.wing = g.mk.wing; out.wings = wings.size; out.sing = g.mk.choir.filter((c) => c.gain > 0.05).length; out.vals = vals;
  out.gains = [1, 2, 4, 8, 16, 40].map((n) => { let s = 0; for (let i = 0; i < M.MK_PLACES; i++) s += M.placeGain(i, n) ** 2; return +Math.sqrt(s).toFixed(2); });
  // Paused: nothing moves, nothing sounds. Resumed: the choir together.
  g.input('pause'); out.paused = g.isPaused; const k = g.mk.wait; out.pausedClock = g.timeLeft; await t.sleep(300); out.still = Math.abs(out.pausedClock - g.timeLeft) < 1e-6; g.input('pause'); await t.sleep(200);
  out.back = t.loops(/^mk_monk/).filter((v) => v.busy).length;
  g.timeLeft = 0.01; t.said.length = 0; g.updateMonastery(0.05); out.over = g.state; out.said = t.said.join(' '); out.board = g.scores.scores.monastery; await t.sleep(300); out.left = t.loops(/./).map((v) => v.name);
  return out;
});
check(later.keys === 31, `thirty-one keys (${later.keys})`);
check(later.wing === 6 && later.wings === 6, `six wings and round again (${later.wing}, ${later.wings})`);
check(later.sing === 12 && later.gains.every((g, i, a) => !i || g >= a[i - 1]) && later.gains[5] < 1.5, 'the choir only grows, and is held: ' + later.gains.join(', '));
check(Object.entries(later.vals).every(([v, b]) => ({ 10: 'credit_beacon_40', 20: 'credit_beacon_50', 30: 'credit_beacon_60' })[v] === b), 'credits of ten, twenty and thirty: ' + JSON.stringify(later.vals));
check(later.paused && later.still && later.back === 12, `a pause holds it all, and the choir comes back whole (${later.back})`);
check(later.over === 'game_over' && /You found 31 keys, and reached the chapel/.test(later.said) && later.board === 31, 'the end: ' + later.said.slice(0, 160));
check(later.left.length === 0, 'nothing left sounding: ' + later.left.join());

const chaos = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  const start = (played) => { t.menu(); g.startChaos(); g.chaosPreview = null; g._chaosClearEverything(); g.chaosPlayed = played; g.chaosNext = 'monastery'; g._setupChaosLevel(); g.timeLeft = 500; };
  start(1000); out.most = g.mk.quota; start(0); out.quota = g.mk.quota; await t.sleep(400); out.state = g.state;
  t.take(); t.go(2.5); t.said.length = 0; g.input('enter'); out.report = t.said[0]; const c = g.timeLeft; t.take(); t.go(2.5); t.take(); t.go(2.5);
  out.exit = !!g.mk.exit; out.open = g._chaosExitOpen(); out.morse = t.loops(/^exit_morse$/).length; out.monks = g.mk.monks; const p = g.chaosPoints; const e = g.timeLeft; t.go(1); out.runs = g.timeLeft < e - 0.7;
  g.playerPos = [...g.mk.exit.pos]; g.updateMonastery(0.01); out.points = g.chaosPoints - p; out.after = g.state; out.gone = g.mk === null; out.left = t.loops(/^mk_|exit_morse/).length;
  let n = 0; for (let i = 0; i < 1600; i++) if (g._chaosPickNext() === 'monastery') n += 1; out.often = n / 1600; t.menu();
  return out;
});
check(chaos.state === 'monastery' && chaos.quota === 3 && chaos.most === 5, `a Chaos level: three monks, five at most (${chaos.quota}, ${chaos.most})`);
check(/^1 of 3 found\. .*health\..*Clock/.test(chaos.report || ''), 'its report: ' + chaos.report);
check(chaos.exit && chaos.open && chaos.morse === 1 && chaos.monks === 3 && chaos.runs, 'then the exit sounds, and (10.0.15) the clock runs on');
check(chaos.points === 20 && chaos.gone && chaos.left === 0, 'the exit ends it: ' + JSON.stringify([chaos.points, chaos.after, chaos.left]));
check(chaos.often > 0.03 && chaos.often < 0.11, `about as often as the others (${(chaos.often * 100).toFixed(1)}%)`);
check(errors.length === 0, 'no errors on the page: ' + errors.slice(0, 3).join(' | '));
await browser.close();
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
