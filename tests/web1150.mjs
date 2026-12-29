// Web 11.5.0 and 11.5.1 (Russell's decisions of 29 December 2026): in World Survival and Chaos's worlds 15 is the most a hit costs, the
// enemies as in 11.4.0 but for the glass's chasers, who are no faster than the others; what you walk up to sounds in front of you;
// World Survival's board reset; health credits of 10, 20 and 30, by chance; toy rooms small and quick; the diving board bounces; Bella says what you have left after every hit, in every
// mode and event; she is louder in every fight with the wizard, and his lines wait for hers.
//   node --import ./tests/github-stub.mjs tests/web1150.mjs http://localhost:8765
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
  let r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const { T, W } = t; const out = {};
    const Y = await import('./js/modes/ultimate/areas/toys.js');
    for (const mode of ['world', 'chaos']) {
      const o = out[mode] = {};
      t.mute(true); let u = mode === 'chaos' ? await t.chaos() : await t.start();
      // The climb.
      const at = (m) => { u.elapsed = m * 60; const n = []; for (let i = 0; i < 300; i++) n.push(g._utEnemyCount()); return { dmg: g._utDamage(), sp: g._utChaserSpeed(), n: Math.max(...n), once: g._utChasersAtOnce() }; };
      o.at = [0, 3, 7, 10, 14.99].map(at);
      // The credits and the toy rooms, over many worlds.
      const c = o.credits = { n: 0, h: [0, 0, 0, 0], p: 0, safe: 0, all: 0, values: {}, points: {} }; o.toys = { short: 0, long: 0, worldsLong: 0, boxes: [9, 0] };
      for (let i = 0; i < 700; i++) {
        if (i % 10 === 0) await t.sleep(5);
        u.lastWorld = false; u.elapsed = 60; g._utStopWorld(); g._utNewWorld(); c.n += 1;
        const hs = u.pickups.filter((p) => p.kind === 'health'); const ps = u.pickups.filter((p) => p.kind === 'credit');
        c.h[hs.length] += 1; if (ps.length) c.p += 1; for (const p of hs) { c.all += 1; if (p.area.kind === 'event') c.safe += 1; c.values[p.value] = (c.values[p.value] || 0) + 1; }
        for (const p of ps) c.points[p.value] = 1;
        const toy = u.world.areas.find((x) => x.kind === 'toys'); if (u.worldLen >= 40) o.toys.worldsLong += 1; if (toy) { o.toys[u.worldLen < 40 ? 'short' : 'long'] += 1; o.toys.boxes = [Math.min(o.toys.boxes[0], toy.x.boxes.length), Math.max(o.toys.boxes[1], toy.x.boxes.length)]; }
      }
      t.mute(false);
      // A chaser: from setting out to its strike, however near; and after it.
      u = mode === 'chaos' ? await t.chaos(['event', 'battle', 'labyrinth', 'event']) : await t.start(['event', 'battle', 'labyrinth', 'event']);
      const b = u.world.areas.find((x) => x.kind === 'battle'); o.first = []; o.gaps = [];
      for (const minute of [1, 6, 14]) {
        u.elapsed = minute * 60; u.worldTime = 1000; u.lastWorld = false; u.busAt = null; u.safe = 0; u.hitCooldown = 0; u.hp = 1e6; u.lowWarned = false; u.phase = 'play';
        const mid = W.posOf(...b.floorCells[Math.floor(b.floorCells.length / 2)]); const was = u.area; u.area = b; g.playerPos = [...mid]; if (was !== b) g._uaCrossed(was, b);
        u.enemies = []; u.respawn = new Map(); u.timers = []; u.pickups = []; u.cases = [];
        for (const dx of [6, -7, 9]) { const e = g._utSpawnEnemy(b, 1, false); e.x = mid[0] + dx; e.y = mid[1]; }
        const hits = []; let hp = u.hp; let s = 0;
        await t.frames(26, 1 / 30, () => { s += 1 / 30; u.safe = 0; u.busAt = null; if (u.hp < hp) { hits.push(s); hp = u.hp; } });
        o.first.push(hits[0]); for (let i = 1; i < hits.length; i++) o.gaps.push(hits[i] - hits[i - 1]);
      }
      o.said = t.last();
      o.glass = [60, 420, 890].map((s2) => { u.elapsed = s2; u.enemies = []; u.speedBonus = 1; g._utSmash({ area: b, pos: [...g.playerPos], voice: null, near: true, smashed: false }); const v = u.enemies.filter((e) => e.hunter).map((e) => e.speed); u.enemies = []; u.glass = []; return [Math.max(...v), g._utChaserSpeed()]; });
      // The toy room.
      u = mode === 'chaos' ? await t.chaos(['event', 'toys', 'labyrinth', 'event']) : await t.start(['event', 'toys', 'labyrinth', 'event']);
      const y = u.world.areas.find((x) => x.kind === 'toys'); const mod = Y.default; const q = o.toy = { counts: new Set(), gifts: {}, miss: [], heard: [] };
      u.enemies = []; u.pickups = []; u.cases = []; u.busAt = null; u.phase = 'play'; { const was = u.area; u.area = y; g.playerPos = W.posOf(...y.floorCells[Math.floor(y.floorCells.length / 2)]); g._uaCrossed(was, y); }
      for (let i = 0; i < 24; i++) {
        u.elapsed = (i % 2 ? 14 : 1) * 60; u.worldTime = 1000; u.lastWorld = false; u.safe = 0; u.hitCooldown = 0; u.hp = 100; u.lowWarned = false; u.ammo = 10; y.x.round = null; y.x.hold = 0;
        g._utFace((i % 4) * Math.PI / 2, true); const box = y.x.boxes[0]; for (const z of y.x.boxes) z.solved = z !== box; g.playerPos = [box.pos[0] + 2.5, box.pos[1]]; t.at = {}; mod.stepped(g, y); const rd = y.x.round; q.counts.add(rd.enemies.length); q.open = q.open || t.ahead(t.at['tm_box_open']);
        let s = 0; await t.frames(12, 1 / 30, () => { s += 1 / 30; u.elapsed = 60; return !(rd.turn >= rd.enemies.length && rd.t <= Y.TOY_ROUND_PAUSE + 0.01); }); if (rd.enemies.length === 3) q.heard.push(s);
        const right = rd.enemies.find((e) => e.sound === rd.toy); const wrong = rd.enemies.find((e) => e !== right);
        const aim = (e) => { y.x.shotAt = -9; g.ut.turn = null; g._utFace(Math.atan2(e.pos[0] - g.playerPos[0], -(e.pos[1] - g.playerPos[1])), true); mod.attack(g, y); };
        aim(wrong); q.miss.push(100 - u.hp); q.missSaid = t.last(); u.hp = 100; aim(right); const d = u.hp - 100; const am = u.ammo - 10; q.gifts[`${d},${am}`] = t.last();
        await t.frames(1.5);
      }
      q.counts = [...q.counts].sort().join();
    }
    // The duck stand's ding.
    { const u2 = await t.start(['event', 'park', 'labyrinth', 'event']); const PP = (await import('./js/modes/ultimate/areas/park.js')).default; const p2 = u2.world.areas.find((x) => x.kind === 'park'); u2.enemies = []; u2.busAt = null; u2.phase = 'play'; u2.worldTime = 1000; const w2 = u2.area; u2.area = p2; g._uaCrossed(w2, p2);
      let dk = null; for (let i = 0; i < 80 && !dk; i++) { PP.setup(g, p2); dk = p2.x.atts.find((x) => x.kind === 'duck' && !x.done); } p2.x.atts = [dk]; g._utFace(Math.PI / 2, true); g.playerPos = [dk.pos[0], dk.pos[1] + 3]; t.at = {}; PP.stepped(g, p2); out.duck = t.ahead(t.at.wp_ding); }
    // (11.5.2) A found memory's tune, in a world's museum and in The Museum, walked onto from the side.
    { const u2 = await t.start(['event', 'museum', 'labyrinth', 'event']); const MM = (await import('./js/modes/ultimate/areas/museum.js')).default; const a2 = u2.world.areas.find((x) => x.kind === 'museum'); u2.enemies = []; u2.busAt = null; u2.phase = 'play'; u2.worldTime = 1000; const w2 = u2.area; u2.area = a2; g._uaCrossed(w2, a2);
      out.memW = []; for (const [k, m] of a2.x.memories.entries()) { g._utFace(k * Math.PI / 2, true); g.playerPos = [m.pos[0] - 1, m.pos[1] + 0.5]; t.at = {}; MM._take(g, a2, m); out.memW.push(t.ahead(t.at[m.tune])); } }
    { t.menu(); await t.frames(0.2); g._menuStart ? g._menuStart('museum') : g.startMuseum(); for (let i = 0; i < 200 && !(g.mu && g.mu.memories && g.mu.memories.length); i++) { await t.sleep(30); await t.frames(0.05); }
      const at2 = {}; const pl2 = g._muPlay.bind(g); g._muPlay = (n, o = {}) => { if (o.at) at2[n] = [...o.at]; return pl2(n, o); }; const u3 = g.ut; g.ut = null;
      out.memM = []; const m = g.mu.memories[0]; g._face(Math.PI / 2, true); g.playerPos = [m.pos[0] - 1, m.pos[1] + 0.5]; g._muTake(m); out.memM.push(t.ahead(at2[m.tune])); delete g._muPlay; g.ut = u3; }
    // (11.5.2) The wizard's hum goes through two panners, never moved while heard, in all his fights; a glass case's item is heard from the case.
    { out.steady = {}; const sent = []; const AP = AudioParam.prototype; const sv = AP.setValueAtTime;
      const look = async (k) => { for (let i = 0; i < 300 && !(g.cp && g.cp.fight && g.cp.fight.aura && g.cp.fight.aura.dry && g.cp.fight.aura.dry.panner); i++) { if (g.cp && g.cp.fight) { g.cp.fight.hidden = 0; } await t.frames(0.1); await t.sleep(10); }
        const w = g.cp && g.cp.fight && g.cp.fight.aura && g.cp.fight.aura.dry && g.cp.fight.aura.dry.panner; const pr = w && w.__pair; if (!pr) { out.steady[k] = 'none'; return; }
        let moves = 0; let heard = 0; AP.setValueAtTime = function (v, at) { const i = pr.p.findIndex((p) => p.positionX === this); if (i >= 0) { moves += 1; if (pr.g[i].gain.value > 0.01) heard += 1; } return sv.call(this, v, at); };
        for (let i = 0; i < 60 && g.cp && g.cp.fight; i++) { await t.frames(1 / 30); await t.sleep(30); if (!g.cp.fight.aura || !g.cp.fight.aura.dry || g.cp.fight.aura.dry.panner !== w) break; }
        AP.setValueAtTime = sv; out.steady[k] = [moves > 3, heard]; };
      t.menu(); g.startWizard(); await look('wizard'); await t.level('wizard'); await look('chaos'); await t.start(['event', 'battle', 'labyrinth', 'event']); g._utFinalStart(); await look('final');
      t.menu(); g.startCursedPark(); await t.frames(0.5); g.cp.fights = 0; g._cpFightBegin(); await look('cursed'); void sent; }
    // The diving board.
    const u = await t.start(['event', 'park', 'labyrinth', 'event']); const PB = await import('./js/modes/ultimate/areas/park.js'); const P = PB.default;
    const p = u.world.areas.find((x) => x.kind === 'park'); u.enemies = []; u.busAt = null; u.phase = 'play'; u.worldTime = 1000; const was = u.area; u.area = p; g._uaCrossed(was, p); t.played = [];
    let all = []; for (let i = 0; i < 60 && !all.length; i++) { P.setup(g, p); all = p.x.atts.filter((x) => x.kind === 'dive' && !x.done); } t.played = []; out.dive = { n: all.length };
    if (all.length) { g.playerPos = [...all[0].pos]; await t.frames(0.05); P.stepped(g, p); const n1 = t.played.map((x) => x[0]); await t.frames(0.2); const n2 = t.played.map((x) => x[0]); await t.frames(0.4); const n3 = t.played.map((x) => x[0]); await t.sleep(700); const wet = (n) => { const x = t.played.find((q) => q[0] === n); return !!(x && x[1] && x[1].wet && x[1].wet.taps && x[1].wet.taps.size && x[1].send > 0); }; out.dive.wet = [wet(PB.PK_BOARD), wet(PB.PK_SPLASH)]; out.dive.b = [n1.includes(PB.PK_BOARD), n2.includes(PB.PK_SPLASH), n3.includes(PB.PK_SPLASH), !!u.sub]; }
    return out;
  });
  for (const m of ['world', 'chaos']) {
    const o = r[m]; const A = o.at; const c = o.credits;
    check(A[0].dmg === 5 && A[1].dmg < 15 && A[3].dmg === 15 && A[4].dmg === 15 && (m === 'chaos' || A[2].dmg === 15), `${m}: a hit costs 5 at first and 15 at the most (${A.map((x) => x.dmg)})`);
    if (m === 'world') check(A[2].sp === 6.5 && A[4].sp > 10.7 && A[4].n === 4 && A[4].once === 4 && A[2].once === 3, `world: the climb of 11.4.0, to the very end, a fourth chaser with it (${JSON.stringify(A.map((x) => [x.sp, x.n, x.once]))})`);
    else check(A[3].sp === 6.5 && A[4].sp === 6.5 && A.every((x) => x.n <= 3 && x.once <= 3), `chaos: at its hardest at ten minutes, three chasers at the most (${JSON.stringify(A.map((x) => [x.sp, x.n, x.once]))})`);
    check(o.glass.every(([a, b]) => a === b), `${m}: the chasers the glass brings are as fast as the others, never faster (${JSON.stringify(o.glass)})`);
    if (m === 'world') { const s = c.h.map((x) => x / c.n); check(Math.abs(s[0] - 0.25) < 0.06 && Math.abs(s[1] - 0.5) < 0.07 && Math.abs(s[2] - 0.25) < 0.06 && !c.h[3], `world: no health credit in about one world in four, one in half, two in the rest (${s.map((x) => x.toFixed(2))})`); check(Math.abs(c.p / c.n - 0.25) < 0.06, `world: a point credit in about one world in four (${(c.p / c.n).toFixed(2)})`); check(Object.keys(c.points).join() === '100,150,200', 'world: point credits of 100, 150 and 200'); } else check(c.h[0] > 0 && c.h[1] > 0 && c.h[2] > 0, `chaos: one or two credits a world, time or health (${c.h})`);
    check(Object.keys(c.values).join() === '10,20,30' && c.values[20] > c.values[10], `${m}: health credits of 10, 20 and 30, the 20 the most common (${JSON.stringify(c.values)})`);
    check(c.safe > 0 && c.safe < c.all, `${m}: some lie in safe zones (${c.safe} of ${c.all})`);
    check(o.first.every((x) => x > 0) && o.gaps.length > 3 && o.gaps.every((x) => x >= 1.95) && Math.min(...o.gaps) < 4, `${m}: two seconds at least between strikes (${o.first.map((x) => x && x.toFixed(1))}; least gap ${Math.min(...o.gaps).toFixed(1)})`);
    check(/^\d+ health left\.$/.test(o.said), `${m}: Bella says the health left ("${o.said}")`);
    check(o.toys.short === 0 && o.toys.long > 0 && o.toys.boxes[0] >= 1 && o.toys.boxes[1] <= 2, `${m}: no toy room in a world under forty seconds, one or two boxes (${JSON.stringify(o.toys)})`);
    check(o.toy.counts === '2,3' && o.toy.heard.length > 0 && Math.max(...o.toy.heard) < 7.2, `${m}: two or three toys, early and late, three heard in ${Math.max(...o.toy.heard).toFixed(1)} seconds`);
    check(o.toy.open === 'ahead', `${m}: the box opens right in front of you, whichever side of you it stands (${o.toy.open})`);
    check(o.toy.miss.every((x) => x === 10) && o.toy.missSaid === '90 health left.', `${m}: a wrong shot costs 10 (${o.toy.miss.join()}; "${o.toy.missSaid}")`);
    check(Object.keys(o.toy.gifts).sort().join('|') === '0,5|5,0' && o.toy.gifts['0,5'] === '5 shots.' && o.toy.gifts['5,0'] === '5 health. You have 105.', `${m}: the right one gives 5 health or 5 shots, and she says which (${JSON.stringify(o.toy.gifts)})`);
  }
  check(r.duck === 'ahead', `the duck stand dings right in front of you (${r.duck})`);
  check(r.memW.length > 0 && r.memW.every((x) => x === 'ahead'), `a memory found in a world's museum plays its tune right in front of you (${r.memW})`);
  check(r.memM.join() === 'ahead', `and so does one found in The Museum (${r.memM})`);
  for (const [k, v] of Object.entries(r.steady)) check(Array.isArray(v) && v[0] && v[1] === 0, `${k}: the wizard's hum never clicks: no panner is moved while it is heard (${v})`);
  check(r.dive.n > 0 && r.dive.b && r.dive.b.join() === 'true,false,true,true' && r.dive.wet.join() === 'true,true', `the diving board bounces before the splash, and both ring in the hall (${JSON.stringify(r.dive)})`);

  // ---- what is left, everywhere else
  await fresh();
  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const out = {};
    const hit = async (kind, f) => { await t.level(kind); await t.frames(0.2); g.towerHp = 100; g.towerLowWarned = false; g.chaosHitGrace = 0; t.said = []; await f(); out[kind] = [100 - g.towerHp, t.said.join(' / ')]; };
    await hit('battle', async () => { const o = g.obstacles[0]; g.battleGrace = 0; for (let i = 0; i < 40 && g.towerHp === 100; i++) { if (g.obstacles[0]) { g.obstacles[0].x = g.playerPos[0]; g.obstacles[0].y = g.playerPos[1]; } await t.frames(0.1); } });
    await hit('drive', async () => { g._driveCrash ? g._driveCrash() : g.driveCrash(); });
    await hit('toymemory', async () => { g._tmWrong(null); });
    await hit('findvoice', async () => { g._fvCaught(); });
    await hit('abyss', async () => { g._abCaught(g.ab.creatures[0]); });
    await hit('cursed', async () => { g._cpHurt(null, true); });
    await hit('wizard', async () => { g.cp.speaker = null; g._cpHurt(null, true); });
    await hit('volcanic', async () => { const vc = g.vc; vc.speed = 9; vc.bombs = [{ pos: [...g.playerPos] }]; g._vcBombCheck(); });
    await hit('tower', async () => { const s = { x: g.playerPos[0], y: g.playerPos[1], vx: 0, vy: 0, channel: null, update: () => true }; g.towerHitCooldown = 0; g.towerProjectiles = [s]; await t.frames(1 / 30); });
    // Drowning: ten a second, said now and then.
    await t.level('island'); await t.frames(0.2); g.islandPhase = 'seabed'; g.islandAir = 0.01; g.towerHp = 100; t.said = []; const hp0 = g.towerHp;
    for (let i = 0; i < 50; i++) { try { g._islandUpdateSeabed(0.1); } catch (e) { out.err = String(e); break; } if (g.state !== 'island') break; }
    out.drown = [hp0 - g.towerHp, t.said.filter((x) => /health left/.test(x)).join(' / ')];
    t.menu(); g.startTower && g.startTower(); await t.frames(0.5); if (g.state === 'tower') { t.said = []; g.towerHitCooldown = 0; g.towerHp = 100; g.towerProjectiles = [{ x: g.playerPos[0], y: g.playerPos[1], vx: 0, vy: 0, channel: null, update: () => true }]; await t.frames(1 / 30); out.towerMode = [100 - g.towerHp, t.said.join(' / ')]; }
    return out;
  });
  const words = { battle: /^75 health left\.$/, drive: /80 health left\./, toymemory: /^Missed\. 90 health left\.$/, findvoice: /^Caught\. 75 health left\.$/, abyss: /^Caught\. 75 health left\.$/, cursed: /^75 health left\.$/, wizard: /^75 health left\.$/, volcanic: /^80 health left\.$/, tower: /^\d+ health left\.$/, towerMode: /^\d+ health left\.$/ };
  for (const [k, re] of Object.entries(words)) check(r[k] && r[k][0] > 0 && re.test(r[k][1]), `after a hit, ${k}: "${r[k] && r[k][1]}" (${r[k] && r[k][0]} lost)`);
  check(r.drown && r.drown[0] >= 40 && r.drown[1] === '90 health left. / 60 health left.', `out of air: said at the first loss and every third (${JSON.stringify(r.drown)}${r.err || ''})`);

  // ---- the wizard: Bella louder, and first
  await fresh();
  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const out = {}; const lv = () => window.__el.game.tts.bella.levelNow();
    const order = async () => {
      // His taunt always comes: chance is made certain.
      const rnd = Math.random; const o = {};
      g.cp.speaker = null; g.cp.grace = 0; if (g.cp.lives) g.cp.lives = 9; g.towerHp = 200; if (g.ut) g.ut.hp = 200;
      Math.random = () => 0.01; t.said = []; g._cpHurt(null, true); Math.random = rnd; o.said = t.said[0]; o.has = !!g.cp.speaker;
      o.over = 0; o.waited = 0; o.began = false;
      for (let i = 0; i < 160; i++) { const sp = g.cp && g.cp.speaker; const his = !!(sp && sp.voice && sp.voice.busy); const hers = !!g.tts.speaking && !(sp && sp.started && !sp.voice); if (his && hers) o.over += 1; if (his) o.began = true; if (hers && sp && !sp.started) o.waited += 1; g._cpUpdateSpeaker(0.03); if (o.began) break; await t.sleep(30); }
      // And a line of his under way is cut for hers.
      // (A report asked for meanwhile waits until he has finished, and cuts nothing.)
      if (g.cp.speaker && g.cp.speaker.started) {
        t.said = []; g._cpReport(); g._cpReport(); const sp = g.cp.speaker; g._cpUpdateSpeaker(0.03); o.kept = g.cp.speaker === sp && sp.voice.busy && !t.said.length;
        for (let i = 0; i < 260 && !t.said.length; i++) { g._cpUpdateSpeaker(0.03); if (t.said.length) break; await t.sleep(30); } o.report = t.said.length === 1 && !g.cp.speaker;
        g.tts.stop(); g.cp.grace = 0; const m = Math.random; Math.random = () => 0.01; g._cpHurt(null, true); Math.random = m;
        for (let i = 0; i < 200 && !(g.cp.speaker && g.cp.speaker.started); i++) { g._cpUpdateSpeaker(0.03); await t.sleep(30); }
        g.cp.grace = 0; const s2 = g.cp.speaker; t.said = []; Math.random = () => 0.99; g._cpHurt(null, true); Math.random = m; o.cut = !!s2 && g.cp.speaker !== s2 && /left/.test(t.said[0]);
      }
      return o;
    };
    t.menu(); g.startWizard(); await t.frames(1); out.battle = [lv(), await order()];
    await t.level('wizard'); await t.frames(1); out.chaos = [lv(), await order()];
    const u = await t.start(['event', 'battle', 'labyrinth', 'event']); g._utFinalStart(); await t.frames(1); out.finalState = g.state; out.final = [lv(), await order()];
    t.menu(); g.startCursedPark(); await t.frames(1); out.parkCalm = lv(); g.cp.fights = 0; g._cpFightBegin(); out.park = [lv(), await order()];
    t.menu(); g.startBattle && g.startBattle(); await t.frames(0.3); out.plain = lv();
    // An event with lives.
    return out;
  });
  for (const k of ['battle', 'chaos', 'final', 'park']) { const [l, o] = r[k] || []; check(l === 1.3, `${k}: Bella is louder (${l})`); check(o && /left\.$/.test(o.said) && o.has && o.began && o.over === 0 && o.waited > 0 && o.kept && o.report && o.cut, `${k}: she speaks first, and he after her; a report waits for him, a hit does not (${JSON.stringify(o)})`); }
  check(r.parkCalm === 1 && r.plain === 1, `as loud as ever where he is not (${r.parkCalm}, ${r.plain})`);

  // ---- events, and the Daily Challenge's
  await fresh();
  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const out = {}; const D = await import('./js/daily.js');
    g.scores.settings.daily = undefined;
    for (const m of ['survive', 'dodge', 'defend', 'bomb', 'reflex', 'mines', 'boss', 'escort', 'count', 'dance', 'storm', 'tide', 'chairs', 'memory']) {
      try {
        t.menu(); let ok = false;
        for (let i = 0; i < 800 && !ok; i++) { const day = new Date(Date.UTC(2027, 0, 1) + i * 864e5).toISOString().slice(0, 10); const ch = D.challengeFor(day); if (ch.kind === 'mission' && ch.mission === m) { ok = true; g.scores.settings.dailyTries = undefined; g.startDaily(ch); } }
        if (!ok) { out[m] = 'no day'; continue; }
        for (let i = 0; i < 100 && !g.ev; i++) { await t.sleep(50); await t.frames(0.05); } await t.frames(0.5); t.said = [];
        if (m === 'survive') { for (let i = 0; i < 60 && !t.said.some((x) => /left/.test(x)); i++) { const h = g.evHazards.find((z) => z.downFor < 0); h.x = g.playerPos[0]; h.y = g.playerPos[1]; h.age = 9; g.evElapsed += 5; await t.frames(1 / 30); } }
        else if (m === 'dodge') { for (let i = 0; i < 400 && !t.said.length; i++) { for (const f of g.mFalls) { f.x = g.playerPos[0]; f.y = g.playerPos[1]; } await t.frames(1 / 10, 1 / 20); } }
        else if (m === 'defend') { const h = g.evHazards[0]; h.x = 0; h.y = 0; h.downFor = -1; await t.frames(1 / 30); }
        else if (m === 'bomb') { g.mBomb.age = 0.01; g.mCarryingBomb = true; g.playerPos = [9, 9]; await t.frames(0.2); }
        else if (m === 'reflex') g._mReflexMiss();
        else if (['mines', 'boss', 'count', 'dance'].includes(m)) g._xLoseLife({ mines: 'mine', boss: 'boss', count: 'miscount', dance: 'misstep' }[m]);
        else if (m === 'escort') { for (let i = 0; i < 60 && !t.said.length; i++) { const q = g.x.raiders.find((z) => z.downFor < 0); if (q) { q.x = g.x.friend.x; q.y = g.x.friend.y; } await t.frames(1 / 30); } }
        else if (['storm', 'tide', 'chairs'].includes(m)) g._eventFinish({ storm: 'storm', tide: 'tide', chairs: 'no_chair' }[m]);
        else if (m === 'memory') { g.daily.memStarted = true; g.daily.memRounds = g.mRoundsDone; g._mMemoryPlay(); }
        out[m] = t.said.join(' / ');
      } catch (e) { out[m] = 'error ' + e.message; }
    }
    // What you walk onto in an event: heard in front of you, whichever side of you it lay.
    const at = {}; const pl = window.__el.audio.play; window.__el.audio.play = (n, o = {}) => { if (o && o.at) at[n] = [...o.at]; return pl(n, o); };
    const ahead = out.ahead = {};
    for (const m of ['decoys', 'collect', 'sneak', 'lamps', 'order']) { try {
      let ok = false; for (let i = 0; i < 900 && !ok; i++) { const day = new Date(Date.UTC(2027, 0, 1) + i * 864e5).toISOString().slice(0, 10); const ch = D.challengeFor(day); if (ch.kind === 'mission' && ch.mission === m) { ok = true; t.menu(); g.scores.settings.dailyTries = undefined; g.startDaily(ch); } }
      if (!ok) { ahead[m] = 'no day'; continue; }
      for (let i = 0; i < 100 && !g.ev; i++) { await t.sleep(50); await t.frames(0.05); } await t.frames(0.3);
      const th = m === 'lamps' ? g.mPads.find((x) => !x.value) || g.mPads[0] : m === 'order' ? g.evItems.find((x) => x.note === g.mOrderNeed[0]) : g.evItems[0]; if (m === 'lamps') { th.goal = null; th.age = 0.01; }
      g._face(Math.PI / 2, true); g.playerPos = [Math.round(th.x / 3) * 3, Math.round(th.y / 3) * 3]; th.x = g.playerPos[0] - 0.6; th.y = g.playerPos[1] - 1.1; const n = g.evPickup; for (const k of Object.keys(at)) delete at[k];
      await t.frames(1 / 30); ahead[m] = t.ahead(at[m === 'lamps' ? g.mLightSound : n]);
    } catch (e) { ahead[m] = 'error ' + e.message; } }
    window.__el.audio.play = pl;
    const S = await import('./js/storage.js'); out.reset = [S.BOARD_RESETS.ultimate, S.BOARD_RESETS_SCORE_ONLY.has('ultimate')];
    return out;
  });
  const { ahead, reset } = r; delete r.ahead; delete r.reset;
  for (const [m, s] of Object.entries(ahead)) check(s === 'ahead' || s === 'no day', `the day's ${m}: what you walk onto sounds in front of you (${s})`);
  check(ahead.decoys === 'ahead', 'the real bell among them, as in Call of Fate');
  check(reset[0] > Date.UTC(2026, 11, 29) && reset[1], "World Survival's board is reset, its score only");
  for (const [m, s] of Object.entries(r)) check(/(^| )(\d+ lives|1 life) left\./.test(s), `the day's ${m}: "${s}"`);
  check(errors.length === 0, `no page errors ${errors.slice(0, 3).join(' | ')}`);
} catch (e) { console.log('FAIL crashed: ' + (e.stack || e)); failures += 1; } finally { await browser.close(); }
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
