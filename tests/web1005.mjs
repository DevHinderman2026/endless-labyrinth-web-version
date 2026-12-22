// Web 10.0.5 (22 December 2026, Russell: "Reset the daily challenge again. Minimum is 20 seconds before the storm. 12 is
// practically impossible."): Storm Chase never gives under twenty seconds for a shelter, and 22 December begins afresh again.
// Run with the site served (python3 -m http.server 8765):
//   node --import ./tests/github-stub.mjs tests/web1005.mjs http://localhost:8765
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
  const g = window.__el.game; const D = await import('./js/daily.js'); const sleep = (ms) => new Promise((x) => setTimeout(x, ms));
  const out = { days: [] };
  for (let d = '2026-12-22', i = 0; i < 700; i++, d = D.shiftDay(d, 1)) { const c = D.challengeFor(d); if (c.mission === 'storm') out.days.push([d, c.ev.storm.seconds_least]); }
  const ch = D.challengeFor('2026-12-22'); out.help = ch.missionHelp; out.note = ch.note; out.at = D.DAY_RESETS['2026-12-22'];
  g.startEvent(ch.ev); await sleep(200);
  // Shelter after shelter: the seconds given, and how long a player needs who takes three seconds to find it and turn, then two steps a second.
  out.given = []; out.need = [];
  for (let k = 0; k < 600; k++) {
    if (k < 14) out.given.push(g.bStormLeft);
    const s = g.bShelter; out.need.push(3 + Math.max(Math.abs(Math.round((s.x - g.playerPos[0]) / 3)), Math.abs(Math.round((s.y - g.playerPos[1]) / 3))) / 2);
    g.playerPos = [Math.round(s.x / 3) * 3, Math.round(s.y / 3) * 3]; g.evLastStep = [0, -1]; g.evAim = null; g.timeLeft = 100; g.updateEventMode(1 / 60);
    if (k % 50 === 0) await sleep(1);
  }
  out.reached = g.bShelters;
  g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu();
  // A save already cleared once today (10.0.3) is cleared again, once; another day is not touched.
  const set = { daily: { days: { '2026-12-22': { tries: 2, medal: 1 }, '2026-12-21': { tries: 1, medal: 3 } }, marks: { ...D.DAY_RESETS, '2026-12-22': Date.UTC(2026, 11, 22, 21, 53, 0) } } };
  const d = D.dailyData(set); out.fresh = [!('2026-12-22' in d.days), d.days['2026-12-21'].medal === 3].join();
  set.daily.days['2026-12-22'] = { tries: 1, medal: 1 }; out.kept = D.dailyData(set).days['2026-12-22'].tries === 1;
  return out;
});
const within = (t) => r.need.filter((n) => n <= t).length;
console.log(`shelters within reach at two steps a second: ${within(12)} of ${r.need.length} in 12 s, ${within(20)} in 20 s; the farthest needs ${Math.max(...r.need)} s`);
check(r.days.length >= 3 && r.days.every(([, s]) => s === 20), `every Storm Chase day of the next two years: twenty seconds at the least (${r.days.map((d) => d[0])})`);
check(r.given.slice(0, 14).map((x) => Math.round(x)).join() === '40,37,34,31,28,25,22,20,20,20,20,20,20,20', `the seconds given, shelter after shelter: ${r.given.map((x) => Math.round(x))}`);
check(r.reached === 600 && within(20) === 600, 'every shelter is within reach in twenty seconds');
check(/never under twenty\./.test(r.help) && !/twelve/.test(r.help) && /never falls under twenty/.test(r.note), 'the day\'s own words and the developer\'s note say so');
check(r.fresh === 'true,true' && r.kept, 'the day begins afresh again, once, and no other day does');
const LB = await import('../chat-worker/src/leaderboard.js');
check(LB.DAILY_VOIDS['2026-12-22'] === r.at && r.at > Date.UTC(2026, 11, 22, 21, 53, 0), 'the day\'s leaderboard is cleared at the same moment, later than the first time');
check(errors.length === 0, 'no errors: ' + errors.slice(0, 2).join(' | '));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
