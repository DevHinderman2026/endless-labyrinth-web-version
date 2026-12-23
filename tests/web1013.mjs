// Web 10.0.13 (23 December 2026, Russell): the Monastery's chant. Nobody sings before the first key; the closing chant only if a
// monk is free; the choir rings like the church in every wing, regular and Chaos, while the wing's own sounds keep its echo.
// Run with the site served (python3 -m http.server 8765):
//   node --import ./tests/github-stub.mjs tests/web1013.mjs http://localhost:8765
import { chromium } from 'playwright';
const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 90000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
const r = await page.evaluate(async () => {
  const g = window.__el.game; const a = window.__el.audio; const sleep = (ms) => new Promise((x) => setTimeout(x, ms)); const out = { chaos: [], reg: [] };
  g.scores.settings.turnTold = true;
  const played = []; const play = a.play.bind(a); a.play = (n, o) => { const v = play(n, o); played.push([n, v]); return v; };
  const conv = (v) => (v && v.wet && v.wet.conv ? v.wet.conv.key.split(/[#/]/)[0] : null);
  const step = () => { const s = a.play('step_stone_1'); const c = conv(s); if (s) s.stop(); return c; };
  const go = async (n) => { for (let i = 0; i < n; i++) { g.timeLeft = Math.max(g.timeLeft, 60); g.frame(1 / 30); if (i % 10 === 0) await sleep(20); } };
  const look = () => ({ say: g._mkWing().say, room: a.room, choir: g.mk.choir.map((c) => conv(c.voice)), step: step() });
  // Regular: twenty seconds, no key taken.
  g.startMonastery(); await sleep(300); await go(600);
  out.before = played.map((x) => x[0]).filter((n) => /^mk_(low|high)/.test(n)); out.gains = g.mk.choir.map((c) => c.gain); out.monks = g.mk.monks;
  out.reg.push(look());
  // The time runs out with nobody freed.
  played.length = 0; g.timeLeft = 0.01; g.frame(1 / 30); out.endNone = played.some((x) => x[0] === 'mk_high'); await sleep(50); g._toMenu('');
  // One key, then every wing, then the end in the garden's turn.
  g.startMonastery(); await sleep(300); await go(40);
  for (let i = 0; i < 40 && !g.mk.key; i++) await go(5);
  g._mkTakeKey(); await go(120); out.sings = g.mk.choir[0].gain > 0.05 && g.mk.choir[1].gain === 0;
  for (let w = 0; w < 5; w++) { g.mk.keys = 5 * (w + 1) - 1; g.mk.monks = g.mk.keys; g.mk.key = g.mk.key || { pos: [0, 0], voice: null }; g._mkTakeKey(); await go(260); await sleep(100); out.reg.push(look()); if (w === 0) { played.length = 0; } }
  played.length = 0; g.timeLeft = 0.01; g.frame(1 / 30); const h = played.find((x) => x[0] === 'mk_high'); await sleep(200); out.endSome = h ? conv(h[1]) : null; g._toMenu('');
  for (let w = 0; w < 6; w++) { played.length = 0; g.startChaos(); await sleep(100); g.state = 'monastery'; g.chaosMkWing = w; g._chaosSetupMonastery(); await sleep(300); await go(40); const l = look(); l.chant = played.some((x) => /^mk_(low|high)/.test(x[0])); out.chaos.push(l); g._toMenu(''); await sleep(100); }
  return out;
});
check(!r.before.length && r.monks === 0 && r.gains.every((x) => x === 0), 'the regular mode: twenty seconds without a key, and nobody sings');
check(!r.endNone, 'time up with nobody freed: no closing chant');
check(r.sings, 'one key, one monk');
check(r.endSome === 'cathedral', 'time up with a choir: its last words, in the church: ' + r.endSome);
const same = (l) => l.choir.length === 8 && l.choir.every((c) => c === 'cathedral');
const hall = (l) => l.step === (l.room === 'open' ? null : l.room);
for (const [k, list] of [['regular', r.reg], ['Chaos', r.chaos]]) for (const l of list) check(same(l) && hall(l) && !l.chant, `${k}, ${l.say}: the choir in the church, your steps in the place itself (${l.step || 'no echo'})${same(l) ? '' : ' ' + l.choir}`);
check(r.reg.length === 6 && r.chaos.length === 6, 'all six wings in both');
check(errors.length === 0, 'no errors: ' + errors.slice(0, 2).join(' | '));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
