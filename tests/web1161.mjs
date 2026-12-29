// Web 11.6.1 (Russell, 29 December 2026): the day's Catch the Runaways asks for four gems, not seven, with the same clock and medal times;
// the day starts afresh, its tries, medals and board with it; no other day changes.
//   node --import ./tests/github-stub.mjs tests/web1161.mjs http://localhost:8765
import { chromium } from 'playwright';
const base = process.argv[2] || 'http://localhost:8765';
let failures = 0; const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1'); await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 300000 });
await page.keyboard.press('ArrowUp'); await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
const r = await page.evaluate(async () => {
  const g = window.__el.game; const D = await import('./js/daily.js'); const LB = await import('./chat-worker/src/leaderboard.js'); const real = g.frame.bind(g); g.frame = () => {}; const sleep = (ms) => new Promise((x) => setTimeout(x, ms)); const out = {};
  const day = '2026-12-29'; const ch = D.challengeFor(day);
  out.day = [ch.mission, ch.n, ch.ev.item.total, ch.limit, ch.silver, ch.goldTime].join(); out.task = ch.task; out.note = ch.note; out.at = [D.DAY_RESETS[day], LB.DAILY_VOIDS[day]];
  out.others = []; for (let i = 1; i < 400; i++) { const c = D.challengeFor(D.shiftDay(day, i)); if (c.mission === 'catch') out.others.push(c.n); }
  const s = { daily: { days: { [day]: { tries: 3, medal: 2 }, '2026-12-28': { tries: 1, medal: 3 } }, marks: { ...D.DAY_RESETS, [day]: 0 } } };
  const d = D.dailyData(s); out.fresh = [!(day in d.days), D.triesLeft(s, day) >= 3, d.days['2026-12-28'].medal === 3].join();
  s.daily.days[day] = { tries: 1, medal: 0 }; out.once = D.dailyData(s).days[day].tries;
  // Played: four caught, and the try is done, in time for gold.
  const st = g.scores.settings; st.daily = { days: {}, marks: { ...D.DAY_RESETS } }; g.startDaily(ch); for (let i = 0; i < 300 && !(g.evItems && g.evItems.length); i++) { await sleep(25); real(1 / 30); }
  let n = 0; for (let i = 0; i < 6000 && g.playing && D.dayResult(g.scores.settings, day).medal === 0; i++) { const it = g.evItems[0]; if (it && i % 30 === 0) { const l = g.evCollected; g.playerPos = [it.x, it.y]; n += 1; void l; } real(1 / 30); if (i % 30 === 0) await sleep(2); }
  await sleep(300); out.res = D.dayResult(g.scores.settings, day); out.n = n; return out;
});
check(r.day === 'catch,4,4,150,90,68', `29 December: four to catch, two and a half minutes, silver and gold as they were (${r.day})`);
check(/Catch four gems/.test(r.task) && /four to catch/.test(r.note), `the task and the developer's note say so (${r.task})`);
check(r.others.length > 2 && r.others.every((n) => n >= 6), `every other Catch the Runaways day keeps its number (${r.others})`);
check(r.at[0] === r.at[1] && r.at[0] > Date.UTC(2026, 11, 29, 19, 0, 0), "the day's leaderboard is cleared at the same moment");
check(r.fresh === 'true,true,true' && r.once === 1, 'its tries and medal are cleared, once; the day before keeps its medal');
check(r.res.medal === 3 && r.res.tries === 1, `played: four caught finish it, gold in time (${JSON.stringify(r.res)}, ${r.n})`);
check(!errors.length, 'no errors: ' + errors.slice(0, 2).join(' | '));
await browser.close(); console.log(failures ? failures + ' FAILED' : 'ALL PASSED'); process.exit(failures ? 1 : 0);
