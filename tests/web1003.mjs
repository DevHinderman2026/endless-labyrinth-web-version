// Web 10.0.3 (22 December 2026, Russell: "every 60 seconds there should be more rides that come at you. One added every 60
// seconds and that's not there"): World Survival's final round against the wizard, fought by a player who destroys every ride a
// few seconds after it wakes. Run with the site served (python3 -m http.server 8765):
//   node --import ./tests/github-stub.mjs tests/web1003.mjs http://localhost:8765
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
  const g = window.__el.game; const sleep = (ms) => new Promise((x) => setTimeout(x, ms));
  // The fight for `minutes`, every ride destroyed `after` seconds from when it woke (0: none ever is).
  const fight = async (minutes, after) => {
    g.scores.settings.turnTold = true;
    if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); }
    g.menuIndex = g._menuGoto('ultimate'); g.input('enter'); await sleep(200);
    g._utFinalStart(); await sleep(50);
    const cp = g.cp; const f = cp.fight; const u = g.ut;
    const most = []; const woke = []; const kinds = []; let same = 0; const seen = new Map(); let t = 0; let hurt = 0;
    const orig = g._cpHurt; g._cpHurt = () => { hurt += 1; };
    const dt = 1 / 20;
    for (let i = 0; t < minutes * 60 && i < 40000; i++) {
      cp.speaker = null; cp.grace = 9; cp.shots = 50; u.ammo = 50; u.hp = 100; f.castIn = 99; f.cast = null; f.hits = 0;
      g.frame(dt);
      if (!f.starting) t += dt;
      const alive = g._cpAlive(); const m = Math.floor(t / 60);
      most[m] = Math.max(most[m] || 0, alive.length);
      if (new Set(alive.map((x) => x.kind)).size !== alive.length) same += 1;
      for (const x of alive) { if (!seen.has(x)) { seen.set(x, t); woke.push([m, +(t % 60).toFixed(1), x.kind]); } }
      for (const x of alive) if (after && t - seen.get(x) >= after) g._cpDestroy(x);
      if (i % 40 === 0) await sleep(1);
    }
    g._cpHurt = orig;
    const count = []; for (const [m] of woke) count[m] = (count[m] || 0) + 1;
    most.length = Math.min(most.length, minutes);     // (the very last frame begins one more)
    return { most, count, first: woke.filter(([m], i) => i === 0 || woke[i - 1][0] !== m).map((x) => x[1]), wokeAt: woke.map((x) => x[0] * 60 + x[1]), same, clock: t };
  };
  const start = async (n) => { if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); } g.menuIndex = g._menuGoto('ultimate'); g.input('enter'); await sleep(200); g.ut.ammo = n; g._utFinalStart(); return [g.cp.shots, g.ut.ammo].join('/'); };
  return { quick: await fight(6, 4), never: await fight(6, 0), shots: [await start(0), await start(12), await start(40)].join(), storage: JSON.parse(localStorage.getItem('endless-labyrinth-web') || '{}').scores };
});
console.log(JSON.stringify(r).slice(0, 1500));
// (10.0.11, Russell, 23 December 2026: "just have one ride every 10 seconds"; 10.0.3 to 10.0.10 added one more at once every minute.)
check(r.quick.most.every((n) => n === 1) && r.never.most.every((n) => n === 1), `(10.0.11) never more than one ride at once, destroyed or not (${r.quick.most}; ${r.never.most})`);
check(r.quick.count.slice(0, 6).every((n) => n >= 3 && n <= 5), `(10.0.11) about four a minute for a quick shot, and no more as the fight goes on (${r.quick.count})`);
check(r.quick.wokeAt[0] > 8 && r.quick.wokeAt[0] < 11 && r.quick.wokeAt.every((t, i, a) => i === 0 || Math.abs(t - a[i - 1] - 14) < 0.8), `the first after ten seconds, and the next ten seconds after each is destroyed (${r.quick.wokeAt.slice(0, 6)})`);
check(r.shots === '15/15,15/15,40/40', `(10.0.11) at least fifteen shots to begin with, and never fewer than you had (${r.shots})`);
// ------------------------------------------------------------------ Storm Chase's shelter (22 December 2026's Daily Challenge)
const st = await page.evaluate(async () => {
  const g = window.__el.game; const D = await import('./js/daily.js'); const E = await import('./js/modes/events/schema.js');
  const sleep = (ms) => new Promise((x) => setTimeout(x, ms));
  if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); }
  const ch = D.challengeFor('2026-12-22'); const out = { mission: ch.mission, turns: false, past: 0, n: 0, side: 0, sideN: 0, behind: 0, note: ch.note, at: D.DAY_RESETS['2026-12-22'] };
  g.startEvent(ch.ev); await sleep(200);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); const to = () => Math.atan2(g.bShelter.x - g.playerPos[0], -(g.bShelter.y - g.playerPos[1]));
  const tick = () => { g.timeLeft = 100; g.bStormLeft = 40; g.updateEventMode(1 / 60); };
  out.turns = g._evTurns();
  // Walked at by a player who corrects his way only once it is 40 degrees off: never stepped past.
  for (let k = 0; k < 3000; k++) {
    const had = g.bShelters; let steps = 0;
    while (g.bShelters === had && steps < 80 && g.state === 'event') {
      if (Math.abs(wrap(to() - g.tn.face)) > 0.7) g.tn.face = Math.round(to() / (Math.PI / 6)) * (Math.PI / 6);
      const off = Math.abs(wrap(to() - g.tn.face)); const d = Math.hypot(g.bShelter.x - g.playerPos[0], g.bShelter.y - g.playerPos[1]);
      g.input('up'); tick(); steps += 1;
      if (g.bShelters === had && off <= Math.PI / 4 && d <= 4.5 && Math.abs(wrap(to() - g.tn.face)) > Math.PI / 2) out.past += 1;
    }
    out.n += 1; if (k % 25 === 0) await sleep(1);
  }
  // Never taken by standing near it, by turning to it, or by a step that leaves it behind you.
  const put = (x, y) => { g.bShelter.x = g.playerPos[0] + x; g.bShelter.y = g.playerPos[1] + y; };
  g.playerPos = [0, 0]; g.evAim = null; put(0, -3); g.tn.face = 0; let had = g.bShelters; tick(); g.tn.face = 0.3; tick(); out.still = g.bShelters === had;
  g.playerPos = [0, 0]; g.evAim = null; put(0, 5); g.tn.face = 0; had = g.bShelters; g.input('up'); tick(); out.behind = g.bShelters === had;
  g.playerPos = [0, 0]; g.evAim = null; put(-1, -12); g.tn.face = 0; had = g.bShelters; g.input('up'); tick(); out.far = g.bShelters === had;
  g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu();
  // The day begins afresh: a try and a medal from before are gone, another day's stay, and the scores of the modes too.
  const set = { daily: { days: { '2026-12-22': { tries: 3, medal: 2 }, '2026-12-21': { tries: 1, medal: 3 } }, marks: { ...D.DAY_RESETS, '2026-12-22': 0 } } };
  const d = D.dailyData(set); out.fresh = [!('2026-12-22' in d.days), d.days['2026-12-21'].medal === 3].join();
  set.daily.days['2026-12-22'] = { tries: 1, medal: 1 }; out.kept = D.dailyData(set).days['2026-12-22'].tries === 1;
  return out;
});
check(st.mission === 'storm' && st.turns && st.n === 3000 && st.past === 0, `Storm Chase: three thousand shelters walked at, none stepped past (${st.past})`);
check(st.still && st.behind && st.far, 'and none taken by standing by it, by walking away from it, or from far off');
check(st.fresh === 'true,true' && st.kept && /fresh tries today/.test(st.note), `22 December's tries and medals begin again, once; no other day's do (${st.fresh})`);
const LB = await import('../chat-worker/src/leaderboard.js');
check(LB.DAILY_VOIDS['2026-12-22'] === st.at, 'the day\'s leaderboard is cleared at the same moment');
check(errors.length === 0, 'no errors: ' + errors.slice(0, 2).join(' | '));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
