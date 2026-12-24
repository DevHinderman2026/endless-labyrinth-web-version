// Web 10.0.22 (Russell's decisions of 24 December 2026, after the bug hunt): a dodged tower item is harmless once past, the
// cave's car leaves a turn away from the hole alone, one seabed supply a world, three or four health credits, the full number
// of rides from level 31, a Chaos road's credit there from the start, an interrupted toy played again, titles kept.
//   node --import ./tests/github-stub.mjs tests/web1022.mjs http://localhost:8765
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(base + '/play.html?desktop=1');
  await page.evaluate(() => localStorage.clear()); await page.reload(); await page.click('#start');
  await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 300000 });
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
  await page.evaluate(() => {
    const g = window.__el.game; const a = window.__el.audio; const real = g.frame.bind(g); g.frame = () => {};      // (only the script's own frames)
    const t = window.__t = { played: [] };
    const play = a.play.bind(a); a.play = (n, o) => { t.played.push(n); return play(n, o); };
    t.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    t.frames = async (s, dt = 1 / 30, each = null) => { for (let i = 0; i < Math.round(s / dt); i++) { real(dt); if (each) each(); if (i % 15 === 0) await t.sleep(1); } };
    t.menu = () => { g._stopRunSounds(); g.runId += 1; g.isPaused = false; g.state = 'menu'; g._refreshMenu(); };
    t.chaos = async (kind, credit) => { t.menu(); g.startChaos(); await t.frames(0.1); g.chaosPreview = null; g._chaosClearEverything(); g._chaosCreditHere = () => credit; g.chaosNext = kind; g._setupChaosLevel(); g.timeLeft = 1000; g.towerHp = 1e6; };
  });

  // Tower: an item that has gone by.
  let r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const { TowerProjectile } = await import('./js/modes/tower.js'); const out = {};
    t.menu(); g.startTower(); await t.sleep(200); await t.frames(0.1);
    const throwAt = (dodge) => { g.towerProjectiles.length = 0; g.towerHitCooldown = 0; g.towerEnemy = null; g.timeLeft = 500; const p = g.playerPos = [0, 0]; const s = new TowerProjectile(0, -12, p, 10); s.life = 6; g.towerProjectiles.push(s); g.playerPos = dodge ? [3, 0] : [0, 0]; return s; };
    out.made = Object.keys(throwAt(true)).join();
    let hp = g.towerHp; await t.frames(1.6); out.gone = g.towerProjectiles.length === 0; g.playerPos = [0, 6]; await t.frames(1.0); out.dodged = hp - g.towerHp;
    throwAt(false); hp = g.towerHp; await t.frames(1.6); out.hit = hp - g.towerHp;
    return out;
  });
  check(r.gone && r.dodged === 0, `a dodged item is gone once past; stepping into its line costs nothing (${JSON.stringify(r)})`);
  check(r.hit > 0, 'an item you stand still for still hits');

  // The cave's car.
  r = await page.evaluate(async () => {
    const T = await import('./js/turning.js'); const D = Math.PI / 180; const out = {}; const hole = [0, -100];
    const run = (steps) => { const s = {}; let face = 0; const from = [0, 0]; for (const [kind, v, n] of steps) for (let i = 0; i < (n || 1); i++) { if (kind === 'turn') { face = v * D; T.steerToward(s, true, face, from, hole, 1 / 30); } else { const a = T.steerToward(s, false, face, from, hole, v / 30); if (a !== null) face = a; } } let d = face / D; if (d > 180) d -= 360; return +d.toFixed(1); };
    out.lined = run([['go', 1, 1], ['turn', 12, 1], ['go', 0, 1], ['go', 1, 30]]);                         // away from dead ahead: left alone
    out.toward = run([['go', 1, 1], ['turn', 60, 2], ['go', 0, 1], ['turn', 12, 2], ['go', 1, 30]]);        // toward it: the car does the rest
    out.back = run([['go', 1, 1], ['turn', 12, 1], ['go', 1, 30], ['turn', 4, 1], ['go', 1, 30]]);          // away, then back
    const s = {}; let face = 10 * D; for (let i = 0; i < 30; i++) { const a = T.steerToward(s, false, face, [0, 0], hole, 1 / 30); if (a !== null) face = a; } out.start = +(face / D).toFixed(1);
    // In the real cave: a bomb straight on the way, a flick away from it, the throttle held.
    const g = window.__el.game; const t = window.__t; out.booms = 0; out.runs = 0;
    for (const off of [0, 3, 7, 12, 18, 22, 27, 29]) {
      t.menu(); g.startVolcanic(); await t.sleep(30); await t.frames(0.05); const vc = g.vc; const a = off * D;
      vc.bounds = [-500, -500, 500, 500]; vc.hole = [Math.sin(a) * 90, -Math.cos(a) * 90]; vc.bombs = [{ pos: [Math.sin(a) * 30, -Math.cos(a) * 30], t: 1, tock: false }]; g.timeLeft = 500;
      g._face(a); await t.frames(0.1); g._turnQuick(1); await t.frames(0.4); let d = (g.tn.face - a) / D; if (d < 9.6) { g._turnQuick(1); await t.frames(0.4); }
      vc.throttle = true; let boom = false; await t.frames(3, 1 / 30, () => { if (vc.boom) boom = true; }); out.runs += 1; out.booms += boom ? 1 : 0;
    }
    return out;
  });
  check(r.lined === 12 && r.toward === 0 && r.back === 0 && r.start === 0, `the car leaves a turn away alone, and steers again once you turn back (${JSON.stringify(r)})`);
  check(r.runs === 8 && r.booms === 0, `a flick away from a bomb on the way to the hole goes round it (${r.booms} of ${r.runs} blew up)`);

  // World Survival: the seabed and the health credits.
  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const out = { laid: [], health: [], points: [] };
    t.menu(); g.startUltimate(); g.utNoClock = true; await t.sleep(300); const u = g.ut;
    for (let i = 0; i < 40; i++) { g._utStopWorld(); g._utNewWorld(true); out.health.push(u.pickups.filter((p) => p.kind === 'health').length); out.points.push(u.pickups.filter((p) => p.kind === 'credit').length); if (i % 5 === 0) await t.sleep(1); }
    const mk = await import('./js/modes/ultimate/world.js');
    for (let i = 0; i < 60 && !u.world.areas.some((a) => a.elevator); i++) { g._utStopWorld(); g._utNewWorld(true); }
    const a = u.world.areas.find((x) => x.elevator); u.area = a;
    const dive = () => { u.area = a; u.place = 'world'; g._utStartRide('down'); const l = u.seabed.pickups; return l; };
    const first = dive(); out.first = first.length; const ammo = first.filter((p) => p.kind === 'ammo').length; out.ammo = ammo;
    first.splice(0, 1); out.left = first.length; u.ride = null; u.seabed = null;
    const second = dive(); out.second = second.length; second.length = 0; u.ride = null; u.seabed = null; out.third = dive().length; u.ride = null; u.seabed = null; u.place = 'world';
    let fresh = 0; for (let i = 0; i < 60 && !fresh; i++) { g._utStopWorld(); g._utNewWorld(true); const b = u.world.areas.find((x) => x.elevator); if (b) { u.area = b; u.place = 'world'; g._utStartRide('down'); fresh = u.seabed.pickups.length; } } out.fresh = fresh;
    return out;
  });
  check(r.first >= 2 && r.ammo >= 2 && r.second === r.left && r.third === 0 && r.fresh >= 2, `a seabed keeps what was taken until a new world (${JSON.stringify([r.first, r.left, r.second, r.third, r.fresh])})`);
  check(r.health.every((n) => n === 3 || n === 4) && new Set(r.health).size === 2 && r.points.every((n) => n === 2 || n === 3), `three or four health credits a world, two or three of points (${[...new Set(r.health)]}; ${[...new Set(r.points)]})`);

  // The Cursed Park: how many hunt, while rides are still waiting.
  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const out = {};
    for (const L of [26, 31, 36, 41]) {
      t.menu(); g.startCursedPark(); await t.sleep(50); await t.frames(0.05); const cp = g.cp; cp.fight = null; for (const x of cp.rides) x.alive = false; cp.rides = []; cp.wizard = 'done'; cp.level = L - 1; g._cpLevel();
      const l = cp.lvl; if (!l || !l.queue) { out[L] = 'no level'; continue; }
      const total = l.total; let low = 99;
      while (l.queue.length) { const alive = g._cpAlive(); alive[0].alive = false; cp.rides = cp.rides.filter((x) => x.alive); for (let i = 0; i < 400 && g._cpAlive().length < l.atOnce && l.queue.length; i++) g._cpNextRides(0.1); if (l.queue.length) low = Math.min(low, g._cpAlive().length); }
      out[L] = [l.atOnce, low, total].join();
    }
    return out;
  });
  check(['31', '36', '41'].every((k) => { const [n, low] = r[k].split(',').map(Number); return n >= 7 && low === n; }), `from level 31 the full number hunts while rides are waiting (${JSON.stringify(r)})`);
  check(+r[26].split(',')[0] <= 6, 'level 26 has no more than six');

  // Chaos roads.
  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; let time = 0; let health = 0; const N = 12;
    for (let i = 0; i < N; i++) { await t.chaos('drive', true); await t.frames(0.2); if (g.driveThings.some((x) => x.kind === 'credit')) time += 1; }
    for (let i = 0; i < N; i++) { await t.chaos('drive', false); g.chaosHealth = { state: 'drive', value: 10 }; g._driveChaosHealth(g.chaosHealth); if (g.driveThings.some((x) => x.kind === 'health')) health += 1; }
    return { time, health, N };
  });
  check(r.time === r.N && r.health === r.N, `a Chaos road's time credit and health credit are on it from the start (${JSON.stringify(r)})`);

  // The toy.
  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const out = {};
    const go = async (stop, resume, at) => {
      t.menu(); g.startToyMemory(); await t.sleep(50); await t.frames(0.1); const tm = g.tm; g._tmOpen(); const toys = () => tm.toyPlays;
      let n = 0; while (tm.phase !== at && n++ < 300) await t.frames(1 / 30); if (at === 'toy') await t.frames(0.2); else tm.t = 0.1;
      const before = toys(); stop(); await t.frames(2); const during = toys(); resume(); n = 0; let wait = 0; while (tm.phase !== 'round' && n++ < 400) { await t.frames(1 / 30); if (toys() === during) wait += 1 / 30; }
      return [before, during, toys(), +wait.toFixed(1)].join();
    };
    const st = () => g.state; let was;
    out.pause = await go(() => { g.isPaused = true; }, () => { g.isPaused = false; }, 'toy');
    out.help = await go(() => { was = st(); g.state = 'help'; }, () => { g.state = was; }, 'toy');
    out.before = await go(() => { g.isPaused = true; }, () => { g.isPaused = false; }, 'open');
    out.none = await go(() => {}, () => {}, 'round');
    return out;
  });
  check(r.pause.startsWith('1,1,2') && +r.pause.split(',')[3] >= 1.4, `a toy a pause interrupted plays again from its start, after a wait (${r.pause})`);
  check(r.help.startsWith('1,1,2'), `the Help over the toy, the same (${r.help})`);
  check(r.before.startsWith('0,0,1') && +r.before.split(',')[3] >= 1.4, `a pause just before it: it waits for "Game resumed." (${r.before})`);
  check(r.none.startsWith('1,1,1'), `with no pause it plays once (${r.none})`);

  // Titles.
  r = await page.evaluate(async () => {
    const D = await import('./js/daily.js'); const out = {}; const days = (from, n) => { const o = {}; let d = from; for (let i = 0; i < n; i++) { o[d] = { tries: 1, medal: 1 }; d = D.shiftDay(d, 1); } return o; };
    const s = { daily: { days: days('2026-12-10', 6), marks: Object.fromEntries(Object.entries(D.DAY_RESETS)) } };
    D.recordMedal(s, '2026-12-16', 2); out.earned = D.bestStreak(s); s.daily = { ...s.daily, days: { ...s.daily.days } }; delete s.daily.days['2026-12-16']; out.kept = D.bestStreak(s);
    const old = { daily: { days: days('2026-12-10', 8), marks: {} } }; out.reset = D.bestStreak(old); out.gone = Object.keys(old.daily.days).length;
    const junk = { daily: { best: 'x', days: { '2026-12-20': null, '2026-12-21': { medal: 1 } }, marks: Object.fromEntries(Object.entries(D.DAY_RESETS)) } }; out.junk = D.bestStreak(junk);
    out.title = D.titleFor(out.kept);
    return out;
  });
  check(r.earned === 7 && r.kept === 7 && r.title === 'Regular' && r.reset === 8 && r.gone < 8 && r.junk === 1, `the longest streak and its title are kept when a day is cleared (${JSON.stringify(r)})`);
  check(errors.length === 0, `no page errors (${errors.slice(0, 2).join(' | ').slice(0, 300)})`);
} finally { await browser.close(); }
console.log(failures ? `${failures} FAILED` : 'ALL PASSED'); process.exit(failures ? 1 : 0);
