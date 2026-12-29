// Web 8.9.9 (Russell, 9 December 2026): the wizard hit early in his chant stays, his aura still playing,
// until his bolt strikes; then he goes, and reappears elsewhere one second later. A hit at the height
// still breaks the spell. (8.9.10) A first hit at the height counts as three; after a mistake every hit counts
// as one. Ultimate's final round needs 100. Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/web899.mjs http://localhost:8790
// (CHROME=/path/to/chrome uses that browser.) It cannot hear: it checks what plays and what the game does.

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8790';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'], ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}) });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/api\.github|ERR_FAILED|CORS/.test(m.text())) errors.push(m.text()); });
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => { window.__elNoChests = true; });
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 180000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');

const r = await page.evaluate(async () => {
  const g = window.__el.game; const a = window.__el.audio;
  const played = [];
  const play = a.play.bind(a);
  a.play = (name, opts) => { played.push(name); return play(name, opts); };
  const frames = async (seconds, dt = 1 / 30) => { for (let i = 0; i < Math.round(seconds / dt); i++) { g.frame(dt); if (i % 15 === 0) await new Promise((res) => setTimeout(res, 1)); } };
  const face = (pos) => { g._turnStop(); g._face(Math.atan2(pos[0] - g.playerPos[0], -(pos[1] - g.playerPos[1])), true); };
  const out = {};
  g.menuIndex = g._menuGoto('battle'); g.input('enter');
  g.input('down'); g.input('down'); g.input('enter'); g.frame(1 / 30);
  Object.defineProperty(g.tts, 'speaking', { configurable: true, get: () => false, set() {} });     // (11.5.0: his lines wait for Bella, who speaks in real time while these frames fly by)
  const cp = g.cp; cp.lives = 40; cp.shots = 40;
  for (let i = 0; i < 100 && cp.speaker; i++) { await frames(0.1); await new Promise((res) => setTimeout(res, 10)); }
  await frames(0.1);
  const f = cp.fight; f.need = 999; f.distractIn = 1e9;
  const auraOn = () => !!(f.aura && f.aura.busy);
  // A chant begins; a second in (two left, before the height), he is hit.
  await frames(0.2); f.castIn = 0.01; await frames(1 / 15);
  await frames(1.0);
  out.chanting = !!f.cast && f.cast.t > 1.2;
  let h0 = f.hits; face(f.pos); g.input('space');
  out.early = f.hits === h0 + 1 && f.hidden === 0 && !!f.cast;
  await frames(0.1);
  out.auraStays = auraOn() && f.hidden === 0;
  // Hit again, still before the height: one more, still there.
  h0 = f.hits; face(f.pos); g.input('space');
  out.again = f.hits === h0 + 1 && f.hidden === 0 && !!f.cast;
  // The bolt strikes: now he goes, his aura stopping.
  for (let i = 0; i < 200 && f.cast; i++) await frames(1 / 30);
  out.goneAtBolt = !f.cast && f.hidden > 0.9 && f.hidden <= 1.0 && !f.goAtBolt;
  await frames(1 / 30);
  out.auraOffAtBolt = !auraOn();
  // One second later he is back, somewhere else, before his next chant.
  const before = [...f.pos];
  await frames(1.05);
  out.back = f.hidden === 0 && !f.cast && (before[0] !== f.pos[0] || before[1] !== f.pos[1]);
  // A first hit at the height: the spell shatters, one hit, and he vanishes as before (1.5 s).
  for (let i = 0; i < 200 && !f.cast; i++) await frames(1 / 30);
  for (let i = 0; i < 200 && f.cast && f.cast.t > 0.6; i++) await frames(1 / 30);
  played.length = 0; h0 = f.hits; face(f.pos); g.input('space');
  out.peak = f.hits === h0 + 3 && !f.cast && f.hidden === 1.5 && played.some((n) => /glass_smash/.test(n));
  // Early, then at the height of the same chant: one hit each, and the height still shatters the spell.
  for (let i = 0; i < 200 && (f.hidden > 0 || !f.cast); i++) await frames(1 / 30);
  await frames(0.4);
  h0 = f.hits; face(f.pos); g.input('space');
  const earlyOk = f.hits === h0 + 1 && f.hidden === 0 && !!f.cast;
  for (let i = 0; i < 200 && f.cast && f.cast.t > 0.6; i++) await frames(1 / 30);
  played.length = 0; h0 = f.hits; face(f.pos); g.input('space');
  out.earlyThenPeak = earlyOk && f.hits === h0 + 1 && !f.cast && f.hidden === 1.5 && !f.goAtBolt && played.some((n) => /glass_smash/.test(n));
  // A hit between chants: he vanishes at once, as before.
  for (let i = 0; i < 200 && f.hidden > 0; i++) await frames(1 / 30);
  if (!f.cast && f.castIn > 0.3) { h0 = f.hits; face(f.pos); g.input('space'); out.between = f.hits === h0 + 1 && f.hidden === 1.5; }
  else out.between = 'skipped';
  const m = await import('./js/modes/ultimate.js');
  out.final = m.FINAL_HITS;
  return out;
});
check(r.chanting, 'a chant is under way, before its height');
check(r.early, 'hit before the height: one hit, and he does not vanish');
check(r.auraStays, 'his aura keeps playing after the early hit');
check(r.again, 'hit again before the height: one more hit, still there');
check(r.goneAtBolt, 'when the bolt strikes he goes, for one second');
check(r.auraOffAtBolt, 'his aura stops with the bolt');
check(r.back, 'he reappears elsewhere one second later');
check(r.peak, 'a first hit at the height shatters the spell and counts as three');
check(r.earlyThenPeak, 'early then at the height of the same chant: one hit each, and the spell still shatters');
check(r.between === true || r.between === 'skipped', 'a hit between chants still vanishes him at once' + (r.between === 'skipped' ? ' (not reached)' : ''));
check(r.final === 60, 'World Survival final round needs 60 hits, twenty a stage (10.2.0; 100 until then): ' + r.final);
check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
process.exit(failures ? 1 : 0);
