// Web 8.4.45 (Russell, 7 December 2026): ammo far enough apart to tell where each cartridge is, in every
// mode (js/ammo-spacing.js: five steps on a floor, forty metres along a road); and, in Ultimate Mode's
// final round, the rides holding back while you have no shots.
//   node --import ./tests/github-stub.mjs tests/web8445.mjs http://localhost:8765

import { chromium } from 'playwright';
import { AMMO_APART, ROAD_AMMO_APART } from '../js/ammo-spacing.js';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
check(AMMO_APART === 15 && ROAD_AMMO_APART === 40, 'the rule: five steps (15 units) on a floor, 40 metres along a road');

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 90000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');

const closest = (ps) => { let m = Infinity; for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) m = Math.min(m, Math.hypot(ps[i][0] - ps[j][0], ps[i][1] - ps[j][1])); return m; };

const r = await page.evaluate(async (closestSrc) => {
  const closest = eval(closestSrc);
  const g = window.__el.game; const out = {};
  const toMenu = () => { if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); } };
  // Ultimate Mode: thirty worlds, and the cartridges as their times come round.
  toMenu(); g.menuIndex = g._menuGoto('ultimate'); g.input('enter');
  const u = g.ut; let worst = Infinity; let counts = [];
  for (let w = 0; w < 30; w++) {
    g._utNewWorld();
    const ammo = () => g.ut.pickups.filter((p) => p.kind === 'ammo').map((p) => p.pos);
    counts.push(ammo().length);
    worst = Math.min(worst, closest(ammo()));
    // More come as timers bring them back.
    for (let k = 0; k < 4; k++) { const a = choice(g.ut.world.areas.filter((x) => x.kind !== 'event')); g._utSpawnPickup('ammo', a); }
    worst = Math.min(worst, closest(ammo()));
  }
  function choice(a) { return a[Math.floor(Math.random() * a.length)]; }
  out.ult = { worst, fewest: Math.min(...counts), most: Math.max(...counts) };

  // The wizard's arena (Wizard, the Cursed Park and Ultimate's final round): several cartridges laid in turn.
  // (9.0.0: a run lasts fifteen minutes, so the final round begins at 900 seconds; 600 until then.)
  toMenu(); u.elapsed = 898; u.worlds = 4; u.hp = 100; u.ammo = 12;
  g.menuIndex = g._menuGoto('ultimate'); g.input('enter');
  g.ut.elapsed = 898; g.ut.hp = 100; g.ut.ammo = 12;
  for (let i = 0; i < 30 * 5 && g.state === 'ultimate'; i++) { if (g.ut) { g.ut.safe = 1; g.ut.hp = 100; } g.frame(1 / 30); }
  const cp = g.cp;
  let cworst = Infinity;
  for (let k = 0; k < 40; k++) {
    g._cpClearCarts();
    for (let n = 0; n < 4; n++) g._cpPlaceCart([9.0, 30.0]);
    cworst = Math.min(cworst, closest(cp.carts.map((c) => c.pos)));
  }
  g._cpClearCarts();
  out.arena = { worst: cworst, state: g.state, ult: !!cp.ult };

  // Ultimate's final round: out of shots, the rides hold back until you reload.
  const f = cp.fight;
  for (let i = 0; i < 200 && cp.speaker; i++) { g.frame(1 / 30); await new Promise((res) => setTimeout(res, 5)); }
  f.places[0].wait = 0;     // (10.0.3: each ride has its own countdown)
  for (let i = 0; i < 30 * 8 && !g._cpAlive().length; i++) { g.ut.hp = 100; g.frame(1 / 30); }
  cp.shots = 0; g.ut.ammo = 0;
  g._cpClearCarts();
  g.frame(1 / 30);
  const rides = g._cpAlive();
  const before = rides.map((x) => [...x.pos]);
  const hp0 = g.ut.hp;
  for (let i = 0; i < 30 * 6; i++) { f.cast = null; f.castIn = 99; g.frame(1 / 30); }
  out.hold = { rides: rides.length, holding: g._cpHoldBack(), still: rides.every((x, i) => Math.hypot(x.pos[0] - before[i][0], x.pos[1] - before[i][1]) < 0.01),
    hp: g.ut.hp === hp0, cart: cp.carts.length === 1, near: cp.carts.length ? +Math.hypot(cp.carts[0].pos[0] - g.playerPos[0], cp.carts[0].pos[1] - g.playerPos[1]).toFixed(1) : null };
  // Reloaded: they come on again.
  if (cp.carts.length) g.playerPos = [...cp.carts[0].pos];
  for (let i = 0; i < 30 * 2; i++) { f.cast = null; f.castIn = 99; g.ut.hp = 100; g.frame(1 / 30); }
  out.hold.reloaded = cp.shots > 0 && g.ut.ammo === cp.shots && !g._cpHoldBack();
  const mid = rides.map((x) => [...x.pos]);
  for (let i = 0; i < 30 * 2; i++) { f.cast = null; f.castIn = 99; g.ut.hp = 100; g.frame(1 / 30); }
  out.hold.moving = rides.some((x, i) => !x.alive || Math.hypot(x.pos[0] - mid[i][0], x.pos[1] - mid[i][1]) > 0.1);

  // Battle Mode: the break's cartridge still on the floor, then the emergency cartridge mid-wave.
  toMenu(); g.menuIndex = g._menuGoto('battle'); g.input('enter'); g.input('enter');
  let bworst = Infinity;
  for (let k = 0; k < 60; k++) {
    for (const p of g.ammoPickups) if (p.channel) p.channel.stop();
    g.ammoPickups = []; g.inWaveBreak = false;
    g._battleRestock();
    g.ammo = 0; g.battleEmergencyUsed = false; g.battleWaveShots = 3; g.waveKills = 0;
    g.playerPos = [Math.random() * 60 - 30, Math.random() * 60 - 30];
    g._battleMaybeEmergency();
    bworst = Math.min(bworst, closest(g.ammoPickups.map((p) => [p.x, p.y])));
    out.bcount = g.ammoPickups.length;
  }
  out.battle = bworst;

  // Driving: many cartridges laid on the road ahead.
  toMenu(); g.menuIndex = g._menuGoto('drive'); g.input('enter'); g.input('enter');
  g.driveThings = g.driveThings.filter((t) => t.kind === 'car');
  for (let k = 0; k < 80; k++) g._drivePlaceItem('ammo');
  const ds = g.driveThings.filter((t) => t.kind === 'ammo').map((t) => t.dist).sort((a, b) => a - b);
  let dworst = Infinity; for (let i = 1; i < ds.length; i++) dworst = Math.min(dworst, ds[i] - ds[i - 1]);
  out.road = { n: ds.length, worst: dworst };
  toMenu();
  return out;
}, `(${closest.toString()})`);

check(r.ult.worst >= AMMO_APART && r.ult.fewest >= 3, `World Survival Mode: across thirty worlds, no two cartridges nearer than five steps (closest ${r.ult.worst.toFixed(1)} units; ${r.ult.fewest} to ${r.ult.most} a world)`);
check(r.arena.ult && r.arena.worst >= AMMO_APART, `the wizard's arena: cartridges five steps apart (closest ${r.arena.worst.toFixed(1)})`);
check(r.hold.rides >= 1 && r.hold.holding && r.hold.still && r.hold.hp, `World Survival's final round, out of shots: the rides hold back and cannot hurt you (${r.hold.rides} riding)`);
check(r.hold.cart && r.hold.near !== null && r.hold.near <= 16, `and a cartridge lies within about five steps (${r.hold.near} units)`);
check(r.hold.reloaded && r.hold.moving, 'reloaded, the rides come on again');
check(r.bcount === 2 && r.battle >= AMMO_APART, `Battle Mode: the emergency cartridge never lies beside the one already on the floor (closest ${r.battle.toFixed(1)})`);
check(r.road.n >= 2 && r.road.worst >= ROAD_AMMO_APART, `Driving: cartridges on the road at least forty metres apart (${r.road.n} laid, closest ${r.road.worst.toFixed(1)} m)`);
check(errors.length === 0, 'no errors: ' + errors.slice(0, 5).join(' | '));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
