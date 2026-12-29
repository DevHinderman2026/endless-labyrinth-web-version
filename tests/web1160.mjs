// Web 11.6.0 (Russell, 29 December 2026): a water park area's attractions, all of them completed, come back at once in World Survival
// and in Chaos's worlds: the same ones, about ten steps from you, paying every time.
//   node --import ./tests/github-stub.mjs tests/web1160.mjs http://localhost:8765
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const errors = []; let page = null;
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
      const speak = g.tts.speak.bind(g.tts); g.tts.speak = (x, o) => { if (x) t.said.push(x); return speak(x, o); };
      t.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      t.frames = async (s, dt = 1 / 30, each = null) => { for (let i = 0; i < Math.round(s / dt); i++) { real(dt); if (each && each(i) === false) return; if (i % 15 === 0) await t.sleep(1); } };
      t.menu = () => { g._stopRunSounds(); g.runId += 1; g.isPaused = false; g.state = 'menu'; g._refreshMenu(); };
      t.start = async (kinds = null) => { t.menu(); g.utKinds = kinds; g.startUltimate(); for (let i = 0; i < 100 && !(g.ut && g.ut.world); i++) { await t.sleep(30); await t.frames(0.05); } return g.ut; };
      t.level = async (kind, start = true) => { if (start) { t.menu(); g.startChaos(); await t.frames(0.1); } g.chaosPreview = null; g._chaosClearEverything(); g.chaosNext = kind; g._setupChaosLevel(); g.timeLeft = 1000; g.towerHp = 100; g.towerLowWarned = false; g.chaosHitGrace = 0; return g; };
      t.chaos = async (kinds = null) => { g.utKinds = kinds; await t.level('ultimate'); return g.ut; };
      t.mute = (on) => { if (on) { t.dec = a._decode; t.sar = a.setAreaRooms; a._decode = () => new Promise(() => {}); a.setAreaRooms = () => {}; } else { a._decode = t.dec; a.setAreaRooms = t.sar; } };
      // Whether a sound placed there is straight ahead of you.
      t.at = {}; const shot = g._uaShot.bind(g); g._uaShot = (n, p, ...r) => { if (p) t.at[n] = [...p]; return shot(n, p, ...r); };
      t.ahead = (p) => { if (!p) return 'nowhere'; const u2 = g.ut && g.state === 'ultimate'; const f = u2 ? g._utForward() : g._forward(); const dx = p[0] - g.playerPos[0]; const dy = p[1] - g.playerPos[1]; const d = Math.hypot(dx, dy); return d > 0.5 && d < 3 && (dx * f[0] + dy * f[1]) / d > 0.999 ? 'ahead' : `at ${dx.toFixed(1)}, ${dy.toFixed(1)}`; };
      t.last = () => t.said[t.said.length - 1];
    });
  };
  await fresh();
  const r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const out = {}; const P = await import('./js/modes/ultimate/areas/park.js'); const M = P.default; const C = await import('./js/modes/ultimate/areas/common.js');
    const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    for (const mode of ['world', 'chaos']) {
      const kinds = ['event', 'park', 'labyrinth', 'event']; const u = mode === 'chaos' ? await t.chaos(kinds) : await t.start(kinds); const o = out[mode] = { off: [], near: 99, apart: 99, inside: true, pays: [], same: true, pool: true, one: 0, two: 0, kinds: {}, waveMe: 99, half: true, onIt: 0, fin: true, sl: true, tokens: 0 };
      const a = u.world.areas.find((x) => x.kind === 'park'); const was = u.area; u.enemies = []; u.busAt = null; u.phase = 'play'; u.area = a; g._uaCrossed(was, a);
      const step = () => { u.enemies = []; u.worldTime = 1000; u.lastWorld = false; M.update(g, a, 1 / 30, true); };
      for (let i = 0; i < 400; i++) {
        if (i % 40 === 0) await t.sleep(3);
        u.slides = []; u.paid.clear(); a.x = {}; M.setup(g, a); const vis = a.x.atts.filter((x) => !x.hidden); if (!vis.length) continue; const pool = a.x.atts.find((x) => x.kind === 'pool'); const pp = pool && [...pool.pos];
        o[vis.length === 1 ? 'one' : 'two'] += 1; const names = vis.map((x) => x.kind).join();
        for (let k = 0; k < 4; k++) {
          for (const [j, at] of vis.entries()) {
            const b = C.boundsOf(a, 1.5); const sl = at.kind === 'slide'; g.playerPos = sl ? [...at.sl.pool] : [C.clamp(at.pos[0], b.x0, b.x1), C.clamp(at.pos[1], b.y0, b.y1)];
            const p0 = u.points; if (sl) M.slid(g, a, at.sl); else M._won(g, a, at); o.pays.push((u.points - p0) / g._utMultiplier());
            step(); if (j < vis.length - 1 && !(at.done && !vis[j + 1].done)) o.half = false;     // one done of two: it waits for the other
          }
          if (!vis.every((x) => !x.done) || a.x.rounds !== k + 1) o.same = false;
          if (a.x.atts.filter((x) => !x.hidden).map((x) => x.kind).join() !== names) o.same = false;
          if (!M.finished(g, a)) o.fin = false;
          const b = C.boundsOf(a, 6); 
          for (const at of vis) {
            o.kinds[at.kind] = 1; const d = D(at.pos, g.playerPos); o.off.push(d); o.near = Math.min(o.near, d); if (at.pos[0] < b.x0 - 0.01 || at.pos[0] > b.x1 + 0.01 || at.pos[1] < b.y0 - 0.01 || at.pos[1] > b.y1 + 0.01) o.inside = false;
            for (const q of a.x.atts) if (q !== at) o.apart = Math.min(o.apart, D(q.pos, at.pos));
            if (at.kind === 'slide' && (at.sl.pos[0] !== at.pos[0] || at.sl.pos[1] !== at.pos[1])) o.sl = false;
            if (at.kind === 'wave') { o.waveMe = Math.min(o.waveMe, C.pointToSegment(g.playerPos, at.pos, at.far)); if (M._inWave(at, g.playerPos)) o.onIt += 1; }
          }
          if (pool && (pool.pos[0] !== pp[0] || pool.pos[1] !== pp[1] || !pool.done)) o.pool = false;
        }
      }
      // Played: each kind alone, completed three times running by its own rules, from where it comes back.
      o.played = {};
      for (const kind of P.PK_KINDS) {
        u.elapsed = 60; u.worldNo = 1; const got = []; const dist = [];
        u.paid.clear(); for (let i = 0; i < 300; i++) { u.slides = []; a.x = {}; M.setup(g, a); const v = a.x.atts.filter((x) => !x.hidden); if (v.length === 1 && v[0].kind === kind) break; }
        const at = a.x.atts.find((x) => !x.hidden); u.place = 'world'; u.sub = null; u.slide = null; u.area = a; u.hitCooldown = 0;
        for (let round = 1; round <= 3; round++) {
          const p0 = u.points; const go = (p) => { g.playerPos = [...p]; };
          if (kind === 'slide') { go(at.sl.pos); g._utStartSlide(at.sl); }
          else if (kind === 'bucket') go(at.pos);
          else if (kind === 'wave') go(at.far);
          else { go(at.pos); M.stepped(g, a); }
          for (let i = 0; i < 1500 && (a.x.rounds || 0) < round; i++) {
            u.enemies = []; u.worldTime = 1000; u.busAt = null; u.hp = 100; g.towerHp = 100; if (g.chaosMode) g.timeLeft = 1000;
            if (kind === 'dive' && u.sub && !(u.sub.hop > 0) && u.sub.mod === M) { const s = u.sub; M._surface(g, s, true); }
            if (kind === 'duck' && at.round) { const dk = at.round.ducks.find((x) => x.pos); if (dk && at.round.reload <= 0) { g._utFace(Math.atan2(dk.pos[0] - g.playerPos[0], -(dk.pos[1] - g.playerPos[1])), true); M.attack(g, a); } }
            await t.frames(1 / 30); if (i % 20 === 0) await t.sleep(1);
          }
          got.push(a.x.rounds >= round && !at.done ? Math.round((u.points - p0) / g._utMultiplier()) : 'none'); dist.push(Math.round(D(at.pos, g.playerPos) / 3 * 10) / 10);
        }
        o.played[kind] = [got.join(), dist];
      }
      const s = o.off.sort((x, y) => x - y); o.q = [s[0], s[Math.floor(s.length / 10)], s[Math.floor(s.length / 2)], s[s.length - 1]].map((x) => +(x / 3).toFixed(1)); o.n = s.length; o.payAll = [...new Set(o.pays.map((x) => Math.round(x)))]; delete o.off; delete o.pays;
    }
    return out;
  });
  for (const [m, o] of Object.entries(r)) {
    check(o.one > 50 && o.two > 50 && o.half, `${m}: one of two completed waits for the other (${o.one} parks with one, ${o.two} with two)`);
    check(o.same && o.fin, `${m}: all of them completed, the same ones are back at once, four times running; the park still counts as finished`);
    check(o.payAll.join() === '15', `${m}: every one pays, every time (${o.payAll})`);
    check(o.near >= 12 && o.q[2] >= 8.5 && o.q[3] <= 17, `${m}: about ten steps from you (least, a tenth, half, most, in steps: ${o.q})`);
    check(o.inside && o.apart >= 15, `${m}: inside the park and apart from one another and the slide's pool (${o.apart.toFixed(1)} at the least)`);
    check(o.onIt === 0, `${m}: you are never in the wave pool when it comes back (${o.waveMe.toFixed(1)} at the least)`);
    check(o.pool && o.sl, `${m}: the slide's beacon moves, its pool does not`);
    check(Object.keys(o.kinds).length === 6, `${m}: all six kinds`);
    for (const [k, [got, d]] of Object.entries(o.played)) check(got === '15,15,15' && d.every((x) => x > 4), `${m}: ${k}, played three times running, pays each time (${got}; steps away: ${d})`);
  }
  check(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
} finally { await browser.close(); }
console.log(failures ? failures + ' FAILED' : 'ALL PASSED');
process.exit(failures ? 1 : 0);
