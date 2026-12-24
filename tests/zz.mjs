// The Ship (web 11.0.0).
//   node --import ./tests/github-stub.mjs tests/ship.mjs http://localhost:8765
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const errors = []; let page = null;
  // (A page of its own for each part: the sounds of dozens of worlds are more than one can hold here.)
  const fresh = async () => {
  if (page) await page.close();
  page = await browser.newPage(); page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load|net::/.test(m.text())) errors.push(m.text()); });
  await page.goto(base + '/play.html?desktop=1');
  await page.evaluate(() => localStorage.clear()); await page.reload(); await page.click('#start');
  await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 300000 });
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
  await page.evaluate(async () => {
    const g = window.__el.game; const a = window.__el.audio; const real = g.frame.bind(g); g.frame = () => {};
    const t = window.__t = { played: [], said: [], T: await import('./js/modes/ultimate.js'), W: await import('./js/modes/ultimate/world.js') };
    const play = a.play.bind(a); a.play = (n, o) => { const v = play(n, o); t.played.push([n, v]); return v; };
    const speak = g.tts.speak.bind(g.tts); g.tts.speak = (x, o) => { t.said.push(x); return speak(x, o); };
    t.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    t.frames = async (s, dt = 1 / 30, each = null) => { for (let i = 0; i < Math.round(s / dt); i++) { real(dt); if (each && each() === false) return; if (i % 15 === 0) await t.sleep(1); } };
    t.menu = () => { g._stopRunSounds(); g.runId += 1; g.isPaused = false; g.state = 'menu'; g._refreshMenu(); };
    t.start = async (kinds = null) => { t.menu(); g.utKinds = kinds; g.startUltimate(); for (let i = 0; i < 100 && !(g.ut && g.ut.world); i++) { await t.sleep(30); await t.frames(0.05); } g.ut.hp = 1e6; return g.ut; };
    t.chaos = async () => { t.menu(); g.utKinds = null; g.startChaos(); await t.frames(0.1); g.chaosPreview = null; g._chaosClearEverything(); g.chaosNext = 'ultimate'; g._setupChaosLevel(); g.timeLeft = 1000; g.towerHp = 1e6; if (g.ut) g.ut.hp = 1e6; return g.ut; };
    // (Worlds made by the dozen: nothing is decoded and no echo built for them.)
    t.mute = (on) => { if (on) { t.dec = a._decode; t.sar = a.setAreaRooms; a._decode = () => new Promise(() => {}); a.setAreaRooms = () => {}; } else { a._decode = t.dec; a.setAreaRooms = t.sar; } };
    t.keep = (u) => { u.hp = 1e6; u.lowWarned = false; };
  });
  };
  await fresh();

  await page.evaluate(() => {
    const g = window.__el.game; const t = window.__t; const S = g.constructor;
    t.ship = () => { t.menu(); g.startShip(); return g.sh; };
    // A pretend sailor: walks (two steps a second), knows what he hears, takes `think` seconds before each new errand.
    t.sail = async (o) => {
      const M = await import('./js/modes/ship.js'); const sh = g.sh; const log = { kinds: {}, waves: 0, down: 0, rocks: 0, crashed: 0, water: [], most: 0, bad: [], says: new Set() };
      const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); let step = 0; let think = 0; let goal = null; let lastRocks = null; let lastWave = null; let ringT = 0;
      const go = (p) => { const d = [p[0] - g.playerPos[0], p[1] - g.playerPos[1]]; const L = Math.hypot(...d); if (L < 0.1) return; g.tn.face = Math.atan2(d[0], -d[1]); g.tn.turn = null; g.input('up'); };
      const reach = (p, dk) => { if (sh.deck !== dk) { if (D(g.playerPos, M.SH_STAIRS) < 3.2) { go([M.SH_STAIRS[0] - 9, M.SH_STAIRS[1]]); } else go(M.SH_STAIRS); return false; } if (D(g.playerPos, p) < 3) return true; go(p); return false; };
      for (let k = 0; k < o.max * 30 && g.sh === sh && !sh.done; k++) {
        await t.frames(1 / 30); if (o.keepTime) g.timeLeft = 300; if (sh.sinking || sh.done) continue;
        const T = k / 30; if (k % 900 === 0) log.water.push(+sh.water.toFixed(2)); log.most = Math.max(log.most, sh.damage.length);
        for (const d of sh.damage) if (!d.seen) { d.seen = true; log.kinds[d.kind] = (log.kinds[d.kind] || 0) + 1; if (Math.abs(d.pos[0]) > 15 || Math.abs(d.pos[1]) > 30) log.bad.push('off'); }
        if (sh.rocks && sh.rocks !== lastRocks) { lastRocks = sh.rocks; log.rocks += 1; } if (sh.wave && sh.wave !== lastWave) { lastWave = sh.wave; log.waves += 1; } if (sh.down === M.SH_DOWN) log.down += 1;
        step -= 1 / 30; think -= 1 / 30; if (step > 0 || think > 0) continue;
        if (sh.wave && sh.wave.t < 2.05 && sh.wave.t > (o.sloppy ? 1.6 : 0.9)) { continue; }
        step = 0.5;
        if (sh.exit) { reach(sh.exit.pos, sh.exit.deck); continue; }
        if (sh.rocks && sh.rocks.gone === undefined && o.steer) { if (sh.wheel) { g.input(sh.rocks.side > 0 ? 'left' : 'right'); continue; } if (sh.deck === 1 && D(g.playerPos, M.SH_WHEEL) < 4 && !sh.armed.wheel) { go([0, -18]); continue; } reach(M.SH_WHEEL, 1); continue; }
        if (!goal || !sh.damage.includes(goal)) { const near = [...sh.damage].sort((a, b) => (a.deck === sh.deck ? 0 : 30) + D(a.pos, g.playerPos) - (b.deck === sh.deck ? 0 : 30) - D(b.pos, g.playerPos)); goal = sh.damage.find((d) => d.kind === 'engine') || near.find((d) => sh.hands.includes(M.SH_DAMAGE[d.kind].supply)) || near[0] || null; think = o.think; if (goal) continue; }
        if (!goal) { if (sh.hands.length < 2) { const s = M.SH_SUPPLIES.planks; if (reach(s.pos, s.deck) && !sh.hands.length) g.input('space'); } continue; }
        const need = M.SH_DAMAGE[goal.kind].supply;
        if (!sh.hands.includes(need)) { const s = M.SH_SUPPLIES[need]; if (reach(s.pos, s.deck)) { g.input('space'); if (o.two && sh.hands.length < 2) g.input('space'); } continue; }
        if (reach(goal.pos, goal.deck)) { g.input('space'); step = 0.3; }
      }
      log.t = Math.round(sh.t); log.repairs = sh.repairs; log.state = g.state; return log;
    };
  });
  const r = await page.evaluate(async () => { const g = window.__el.game; const t = window.__t; const out = [];
    for (const o of [{ n: 'good', think: 1.2, steer: true, two: true }, { n: 'good', think: 1.2, steer: true, two: true }, { n: 'fair', think: 3, steer: true }, { n: 'fair', think: 3, steer: true }, { n: 'slow', think: 6, steer: true, sloppy: true }, { n: 'slow', think: 6, steer: false, sloppy: true }]) { t.ship(); g.sh.waveIn = 5; const r = await t.sail({ ...o, max: 1500 }); r.n = o.n; r.says = 0; out.push(r); }
    t.ship(); const sh = g.sh; for (let k = 0; k < 30 * 1500 && !sh.done; k++) await t.frames(1 / 30); out.push({ n: 'idle', t: Math.round(sh.t), state: g.state });
    return out; });
  for (const x of r) console.log(JSON.stringify(x));
  check(!errors.length, `no errors (${errors.slice(0, 3).join(' | ')})`);
} catch (e) { console.log('FAIL ' + (e && e.stack || e)); failures += 1; } finally { await browser.close(); }
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
