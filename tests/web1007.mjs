// Web 10.0.7 (22 December 2026, Russell: no wave breaks in The Cursed Park, "but the player has enough ammo to keep fighting"): the
// park played by a player who hits three shots in four, through the levels between the wizard's fights.
// Run with the site served (python3 -m http.server 8765):
//   node --import ./tests/github-stub.mjs tests/web1007.mjs http://localhost:8765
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
  const g = window.__el.game; const sleep = (ms) => new Promise((x) => setTimeout(x, ms)); const out = { levels: {}, gaps: [], charges: {} };
  g.scores.settings.turnTold = true;
  const face = (p) => { const a = Math.atan2(p[0] - g.playerPos[0], -(p[1] - g.playerPos[1])); g._turnStop && g._turnStop(); g._face(((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), true); };
  for (let run = 0; run < 4; run++) {
    g.startCursedPark(); await sleep(100); const cp = g.cp; let last = -9; let brkAt = null; let taken = 0; let level = 1;
    const note = () => { const o = out.levels[level] ||= { carts: 0, n: 0, start: 0 }; o.carts += taken; o.n += 1; taken = 0; };
    for (let i = 0; i < 40000 && cp.level < 30 && g.cp === cp; i++) {
      cp.lives = 40; cp.grace = 9;
      if (cp.fight) {     // (his fight left out: about ten hits' worth of shots, his five, and the free park's twelve)
        note(); cp.fight = null; cp.speaker = null; cp.shots = Math.max(0, cp.shots - 10) + 17; for (const x of cp.rides) x.alive = false; cp.rides = []; g._cpLevel(); level = cp.level; out.levels[level] ||= { carts: 0, n: 0, start: 0 }; out.levels[level].start += cp.shots; continue;
      }
      const s0 = cp.shots; const wasBrk = cp.brk; const c0 = cp.carts[0];
      if (!cp.brk && cp.shots > 0 && cp.clock - last > 1.5) {
        const x = cp.rides.find((y) => y.alive); if (x) { last = cp.clock; face(x.pos); if (Math.random() > 0.75) g._face((g.tn.face + Math.PI) % (2 * Math.PI), true); g._cpFire(); }
      } else if (!cp.brk && cp.shots <= 2 && c0 && cp.clock - (c0.seen ||= cp.clock) > 4) g.playerPos = [...c0.pos];
      if (cp.brk && !wasBrk) brkAt = cp.clock;
      const s1 = cp.shots; g.frame(0.05); if (c0 && !cp.carts.includes(c0) && cp.shots > s1) taken += 1;
      if (wasBrk && cp.brk && cp.shots - s1 >= 4) out.charges[(cp.level + 1) % 5 === 0 ? 'fight' : 'level'] = cp.shots - s1;
      if (wasBrk && !cp.brk) { out.gaps.push(+(cp.clock - brkAt).toFixed(1)); note(); level = cp.level; out.levels[level] ||= { carts: 0, n: 0, start: 0 }; out.levels[level].start += cp.shots; }
      void s0; if (i % 100 === 0) await sleep(0);
    }
    out.reached = cp.level;
    for (let i = 0; i < 20 && g.state !== 'menu'; i++) { if (g.playing) { g.input('back'); g.input('yes'); } else g.input('enter'); await sleep(50); }
  }
  return out;
});
const avg = (a, b) => { let c = 0; let n = 0; for (const [l, o] of Object.entries(r.levels)) if (+l >= a && +l <= b && l % 5) { c += o.carts; n += o.n; } return c / n; };
const start = (a, b) => { let c = 0; let n = 0; for (const [l, o] of Object.entries(r.levels)) if (+l >= a && +l <= b && +l > 1 && l % 5) { c += o.start; n += o.n; } return c / n; };
console.log(`cartridges walked to in a level: ${avg(1, 9).toFixed(1)} (1 to 9), ${avg(11, 19).toFixed(1)} (11 to 19), ${avg(21, 29).toFixed(1)} (21 to 29); shots as a level begins: ${start(1, 9).toFixed(1)}, ${start(11, 19).toFixed(1)}, ${start(21, 29).toFixed(1)}; between levels ${Math.min(...r.gaps)} to ${Math.max(...r.gaps)} s`);
check(r.reached === 30, `a player who hits three shots in four is never stuck, to level 30 (${r.reached})`);
check(r.gaps.length > 60 && Math.min(...r.gaps) >= 4.9 && r.gaps.filter((x) => x <= 5.2).length > r.gaps.length * 0.6 && Math.max(...r.gaps) <= 14.2, 'five seconds between levels, longer only when he has a word to finish');
check(r.charges.level === 4 && r.charges.fight === 10, `the pistol charges by itself: four shots, ten before his fight (${JSON.stringify(r.charges)})`);
check(avg(1, 9) < 1.5 && avg(11, 19) < 2 && avg(21, 29) < 5, 'and enough of them that few cartridges have to be fetched');
check(errors.length === 0, 'no errors: ' + errors.slice(0, 2).join(' | '));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
