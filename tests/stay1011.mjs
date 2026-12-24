// Web 10.1.1 (Russell, 24 December 2026): "start out with 6 seconds per item. The minimum is three seconds." Whack-a-Mole, the Shooting
// Gallery and Musical Chairs, in the Daily Challenge and in every event, whatever the event's own file says; 24 December starts afresh.
//   node --import ./tests/github-stub.mjs tests/stay1011.mjs http://localhost:8765
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const base = process.argv[2] || 'http://localhost:8765';
let failures = 0; const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const D = await import(pathToFileURL(path.resolve('js/daily.js')).href); const LB = await import(pathToFileURL(path.resolve('chat-worker/src/leaderboard.js')).href); const S = await import(pathToFileURL(path.resolve('js/modes/events/schema.js')).href);
const day = D.challengeFor('2026-12-24');
check(day.mission === 'whack' && day.n === 7 && day.limit === 120 && day.ev.whack.up_seconds === 6 && day.ev.whack.shortest === 3, `24 December is still Whack-a-Mole, seven to catch in two minutes, now six seconds down to three (${day.n}, ${day.limit})`);
check(/six seconds/.test(D.DAY_NOTES['2026-12-24']) && D.DAY_RESETS['2026-12-24'] === LB.DAILY_VOIDS['2026-12-24'] && D.DAY_RESETS['2026-12-24'] > 0, 'the day starts afresh with a note, its board cleared at the same moment');
check(['whack', 'chairs', 'gallery'].every((m) => /six seconds/.test(D.DAILY_MISSION_HELP[m]) && /never less than three/.test(D.DAILY_MISSION_HELP[m])), 'the three missions\' daily words say six, and never less than three');
check(S.staySeconds(1, 0.5, 0.3, 0) === 6 && S.staySeconds(1, 0.5, 0.3, 99) === 3 && S.staySeconds(10, 1, 5, 0) === 10 && S.staySeconds(10, 1, 5, 99) === 5, 'an event may give longer, never shorter');
{ const cleared = { days: { '2026-12-24': { tries: 3, medal: 2 }, '2026-12-23': { tries: 1, medal: 3 } }, marks: {} }; const s = { daily: cleared }; const d = D.dailyData(s); check(!(d.days['2026-12-24'] || {}).tries && !(d.days['2026-12-24'] || {}).medal && d.days['2026-12-23'].medal === 3, 'a save with three tries used today has them back; yesterday\'s medal stays'); }

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1'); await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 300000 });
await page.keyboard.press('ArrowUp'); await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
const r = await page.evaluate(async () => {
  const g = window.__el.game; const Dm = await import('./js/daily.js'); const real = g.frame.bind(g); g.frame = () => {}; const sleep = (ms) => new Promise((x) => setTimeout(x, ms)); const out = {};
  const find = (m) => { for (let i = 0; i < 900; i++) { const c = Dm.challengeFor(Dm.shiftDay('2026-12-24', i)); if (c.mission === m) return c; } return null; };
  const begin = async (ch) => { if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.isPaused = false; g.state = 'menu'; g._refreshMenu(); } g.scores.settings.daily = { days: {}, marks: (g.scores.settings.daily || {}).marks }; g.startDaily(ch); for (let i = 0; i < 300 && g.state === 'events_menu'; i++) await sleep(25); };
  // How long each thing really stays, by the game's own frames, when nobody reaches it. (`old`: the numbers of an event made before.)
  for (const old of [false, true]) for (const m of ['whack', 'gallery', 'chairs']) {
    const ch = structuredClone(find(m)); if (old) Object.assign(ch.ev[m], m === 'chairs' ? { seconds_first: 3, shortest: 1, less_each: 1 } : m === 'whack' ? { up_seconds: 2, shortest: 0.5, less_each: 0.5 } : { up_seconds: 2, shortest: 0.5, shorter_each: 0.5 });
    await begin(ch); const seen = new Map(); const stay = []; let t = 0; let left = 0;
    for (let i = 0; i < 30 * 400 && stay.length < 9; i++) {
      real(1 / 30); t += 1 / 30; if (i % 60 === 0) await sleep(0); g.timeLeft = 100; g.evLives = 9; g.mMisses = 0; if (g.x) g.x.misses = 0; if (!g.playing) break;
      if (m === 'chairs') { if (g.mMusicLeft > 0) { g.mMusicLeft = 0.01; left = 0; } else if (!left && g.mChairLeft > 0) { left = 1; stay.push(g.mChairLeft); g.mRoundsDone += 1; g._mChairsMusic(); } continue; }
      const now = new Set(m === 'whack' ? g.evItems : g.x.target ? [g.x.target] : []);
      for (const th of now) if (!seen.has(th)) seen.set(th, t);
      for (const [th, at] of [...seen]) if (!now.has(th)) { stay.push(t - at); seen.delete(th); }
    }
    out[m + (old ? '-old' : '')] = stay.map((x) => Math.round(x * 10) / 10);
  }
  return out;
});
console.log(JSON.stringify(r));
for (const [k, v] of Object.entries(r)) check(v.length >= 6 && Math.abs(v[0] - 6) < 0.25 && v.every((x) => x >= 2.9) && v[v.length - 1] <= v[0], `${k}: six seconds at first, never under three (${v[0]} to ${v[v.length - 1]})`);
check(!errors.length, `no page errors ${errors.slice(0, 2).join(' | ')}`);
await browser.close(); console.log(failures ? `${failures} FAILED` : 'ALL PASSED'); process.exit(failures ? 1 : 0);
