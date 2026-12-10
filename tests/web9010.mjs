// Web 9.0.10 (Russell, 10 December 2026): Ultimate Mode's road areas, and Chaos worlds' road areas,
// drive exactly as Driving Mode does; nothing on the road moves until you drive; no traffic passes the
// area's edge; the road's difficulty follows the run; Driving's tunnels and overpasses.
// Run: serve the site folder (python3 -m http.server 8765), then
//   node --import ./tests/github-stub.mjs tests/web9010.mjs http://localhost:8765
// It cannot hear: how the road sounds is for a person with headphones.

import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

// ---------------------------------------------------------------- the numbers are Driving's own
{
  const src = readFileSync(new URL('../js/modes/driving.js', import.meta.url), 'utf8');
  const road = await import('../js/modes/ultimate/areas/road.js').catch(() => null);
  const num = (name) => { const m = src.match(new RegExp(`const ${name} = ([^;]+);`)); return m ? Function('return ' + m[1])() : undefined; };
  if (road) {
    const pairs = ['LANES', 'MAX_SPEED', 'ACCEL', 'COAST', 'BRAKE', 'HORIZON', 'MIN_SPAWN', 'ONCOMING_HORIZON', 'RAMP_KNEE', 'RAMP_EARLY', 'RAMP_LATE_SQ', 'RAMP_LATE_LIN', 'RAMP_PACE',
      'ENGINE_BANDS', 'ENGINE_BLEND', 'MIN_WARNING', 'WALL_WINDOW', 'MIN_FREE_LANES', 'MIN_TRACK_TIME', 'LANE_PAN', 'MIN_LANE_SPEED', 'SWERVE_PAN', 'SWERVE_TIME', 'SKID_SPEED',
      'TUNNEL_VARIANTS', 'TUNNEL_GAP', 'TUNNEL_LEN', 'OVERPASS_GAP', 'OVERPASS_TIME', 'OVERPASS_LEVEL', 'FEATURE_FADE', 'FIRST_FEATURE', 'SKIDS'];
    const bad = pairs.filter((k) => JSON.stringify(num('DRIVE_' + k)) !== JSON.stringify(road['ROAD_' + k]));
    check(bad.length === 0, `every number of the road area is Driving's own (${bad.length ? 'differ: ' + bad.map((k) => `${k} ${JSON.stringify(num('DRIVE_' + k))} / ${JSON.stringify(road['ROAD_' + k])}`).join('; ') : pairs.length + ' compared'})`);
    // The ramp: Driving's at its start, and three minutes in at the run's peak.
    check(road.roadRamp(0) === 0 && Math.abs(road.roadRamp(120) - 9.9) < 1e-9 && Math.abs(road.roadRamp(180) - 22.95) < 1e-9, `Driving's ramp: 0 at the start, 9.9 at two minutes, 22.95 at three (${road.roadRamp(120)}, ${road.roadRamp(180)})`);
    // And the rules written in it: the spawn's mix, the spacing, the hunting, the crash.
    const rs = readFileSync(new URL('../js/modes/ultimate/areas/road.js', import.meta.url), 'utf8');
    const same = ['roll >= 0.645', 'Math.min(0.52, 0.33 + ramp * 0.02)', 'uniform(12.0, 26.0) + ramp * 3.2', 'uniform(1.02, 1.3)', 'Math.min(26.0, 9.0 + heat * 0.45)', 'Math.min(36.0, 20.0 + heat * 0.55)',
      'Math.max(0.18, 1.0 - heat * 0.022)', 'Math.max(30.0, 70.0 - r * 1.1)', 'Math.max(55.0, 130.0 - r * 2.0)', 'gap < 130.0', 'uniform(1.2, 2.2)', 'loGap < 4.0 && hiGap > -4.0', 'gap < -18.0 && prevGap < -5.0', '< 30.0', '0.42 + 0.58 * near', '0.44 + 0.26 * frac', 'ROAD_BRAKE * 0.35', 'rand() < 0.3'];
    const dsame = same.map((x) => x.replace('roll >= 0.645', 'roll < 0.645').replace(/ROAD_/g, 'DRIVE_').replace('rand() < 0.3', "rand() < 0.3 ? 'tunnel'"));
    const missing = same.filter((x, i) => !rs.includes(x) || !src.includes(dsame[i]));
    check(missing.length === 0, `the road's rules are written as Driving has them (${missing.length ? 'missing: ' + missing.join(' | ') : same.length + ' rules'})`);
  } else check(false, 'the road area can be read in Node');
}

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 120000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await page.evaluate(async () => {
  const g = window.__el.game;
  const T = window.__t = { played: [] };
  T.road = await import('./js/modes/ultimate/areas/road.js');
  T.frames = (n, dt = 1 / 30) => { for (let i = 0; i < n && g.state === 'ultimate' && g.ut; i++) g.updateUltimateMode(dt); };
  T.world = (kinds, { hp = 100000 } = {}) => {
    g.utKinds = kinds;
    g._utStopWorld(); g._utNewWorld(true);
    const u = g.ut; u.hp = hp; u.safe = 0; u.hitCooldown = 0;
    const a = u.world.areas.find((x) => x.kind === kinds[kinds.length - 1]);
    T.put(a, a.floorCells[Math.floor(a.floorCells.length / 2)].map((c) => c * 3));
    return a;
  };
  T.put = (a, pos, face = null) => {
    const u = g.ut;
    g.playerPos = [...pos]; u.area = a; u.place = 'world'; u.sub = null;
    if (face !== null) g._utFace(face, true);
    g._utRefreshRooms(); g._utListenerMix();
  };
  T.stepOnto = (a, pos) => { T.put(a, [pos[0], pos[1] + 3], 0); g.ut.safe = 0; g.input('up'); };
  const p2 = g.audio.play.bind(g.audio); g.audio.play = (n, ...r) => { T.played.push(n); return p2(n, ...r); };
  g.scores.settings.turnTold = true;
  g.menuIndex = g._menuGoto('ultimate');
  g.input('enter');
});
await sleep(500);

// ---------------------------------------------------------------- on foot: the idle car alone
let r = await page.evaluate(() => {
  const g = window.__el.game; const T = window.__t; const u = g.ut;
  const a = T.world(['event', 'battle', 'road']);
  T.put(a, [a.x.car.pos[0] + 12, a.x.car.pos[1]]);
  T.played = [];
  const was = g._utPlay.bind(g); const loops = [];
  g._utPlay = (n, ...rest) => { loops.push(n); return was(n, ...rest); };
  T.frames(30 * 20);
  g._utPlay = was;
  return { pass: 'pass' in a.x, oncoming: loops.includes('enemy_car_oncoming') || T.played.includes('enemy_car_oncoming'), idle: !!(a.x.car.voice && a.x.car.voice.busy) };
});
check(!r.pass && !r.oncoming && r.idle, `on foot in a road area: no traffic passes its edge in twenty seconds; the parked car idles (${JSON.stringify(r)})`);

// ---------------------------------------------------------------- nothing moves until you drive
r = await page.evaluate(() => {
  const g = window.__el.game; const T = window.__t; const u = g.ut;
  const a = T.world(['event', 'battle', 'road']);
  T.stepOnto(a, a.x.car.pos);
  const sub = u.sub; const out = { place: u.place };
  // A car coming at you, right in your lane, before you have driven.
  sub.things.push({ n: 500, oncoming: true, lane: sub.lane, pos: 30, speed: -30, trackScale: 1, trackTimer: 1, voice: null });
  sub.things.push({ n: 501, oncoming: true, lane: (sub.lane + 1) % 3, pos: 300, speed: -30, trackScale: 1, trackTimer: 1, voice: null });
  const before = sub.things.map((t) => [t.lane, t.pos].join()).join(';');
  const hp = u.hp;
  T.frames(30 * 10);
  out.still = sub.things.map((t) => [t.lane, t.pos].join()).join(';') === before;
  out.unhurt = u.hp === hp && sub.dist === 0 && sub.speed === 0;
  out.traffic = sub.things.length > 1;
  // Accelerate: the traffic moves, and for Driving's three seconds nothing touches you.
  g.input('accel_on');
  T.frames(30 * 1.5);
  const c = sub.things.find((t) => t.n === 501);
  out.moved = !!c && c.pos < 300 - 40;
  out.grace = u.hp === hp;
  return out;
});
check(r.place === 'drive' && r.still && r.unhurt && r.traffic, `in the car, nothing on the road moves for ten seconds until you drive, and nothing hits you (${JSON.stringify(r)})`);
check(r.moved && r.grace, `once you accelerate the traffic moves, and for three seconds a car in your lane cannot hit you (${JSON.stringify(r)})`);

// ---------------------------------------------------------------- the crash, as Driving's
r = await page.evaluate(() => {
  const g = window.__el.game; const T = window.__t; const u = g.ut;
  const a = T.world(['event', 'battle', 'road']);
  T.stepOnto(a, a.x.car.pos);
  const sub = u.sub;
  sub.spawnAt = 1e9; sub.things = [];
  g.input('accel_on'); T.frames(30 * 4);
  const out = {};
  // A fast car coming at you that would step clean over you between two frames.
  const hp = u.hp; const d = sub.dist;
  sub.things.push({ n: 600, oncoming: true, lane: sub.lane, pos: d + 3.5, speed: -400, trackScale: 1, trackTimer: 1, voice: null });
  sub.things.push({ n: 601, oncoming: false, lane: (sub.lane + 1) % 3, pos: d + 20, speed: 0, trackScale: 9, trackTimer: 9, voice: null });
  sub.things.push({ n: 602, oncoming: false, lane: sub.lane, pos: d + 90, speed: 0, trackScale: 9, trackTimer: 9, voice: null });
  T.frames(1);
  out.hit = hp - u.hp > 0;
  out.stopped = sub.speed === 0 || sub.speed < 1;
  out.cleared = !sub.things.some((t) => t.n === 600 || t.n === 601) && sub.things.some((t) => t.n === 602);
  out.grace = sub.grace > 2.9;
  out.sounds = ['crash', 'brake'].every((n) => T.played.includes(n));
  // Within the grace, another car in your lane does nothing.
  const hp2 = u.hp;
  sub.things.push({ n: 603, oncoming: true, lane: sub.lane, pos: sub.dist + 2, speed: 0, trackScale: 1, trackTimer: 1, voice: null });
  T.frames(30);
  out.graceHolds = u.hp === hp2;
  return out;
});
check(r.hit && r.stopped && r.cleared && r.grace && r.sounds && r.graceHolds, `a crash: a car fast enough to cross you between two frames still hits; it costs health, stops you, clears the cars within thirty metres, crash and brake are heard, and three seconds pass before another can (${JSON.stringify(r)})`);

// ---------------------------------------------------------------- the road itself: warning, open lane, shots, ramp
r = await page.evaluate(() => {
  const g = window.__el.game; const T = window.__t; const u = g.ut; const R = T.road;
  const a = T.world(['event', 'battle', 'road']);
  const mod = R.default;
  const out = { warnBad: 0, walls: 0, oncoming: 0, ways: 0, spawned: 0 };
  // The run at its peak: Driving three minutes in.
  const was = g._utClimb; g._utClimb = () => 1;
  T.stepOnto(a, a.x.car.pos);
  const sub = u.sub;
  out.rampPeak = +mod._ramp(g, sub).toFixed(2);
  g._utClimb = () => 0; out.rampStart = mod._ramp(g, sub);
  g._utClimb = () => 1;
  // Lay down a long road at the peak and look at every oncoming car.
  sub.things = []; sub.spawnAt = 40;
  for (let k = 0; k < 400; k++) {
    sub.dist += 20;
    const n0 = sub.things.length;
    mod._populate(g, sub);
    for (const t of sub.things.slice(n0)) {
      out.spawned += 1;
      if (t.oncoming) {
        out.oncoming += 1;
        const reach = Math.max(R.ROAD_ONCOMING_HORIZON, (Math.abs(t.speed) + R.ROAD_MAX_SPEED) * R.ROAD_MIN_WARNING);
        if (t.pos - sub.dist < reach * 1.02 - 1e-6) out.warnBad += 1;
      } else out.ways += 1;
    }
    // As tests/driving.mjs checks Driving's own road: each car coming at you, as it is laid down.
    for (const t of sub.things.slice(n0)) if (t.oncoming) { const lanes = new Set(sub.things.filter((o) => o.oncoming && Math.abs(o.pos - t.pos) < R.ROAD_WALL_WINDOW - 5).map((o) => o.lane)); if (lanes.size > R.ROAD_LANES - R.ROAD_MIN_FREE_LANES) out.walls += 1; }
    sub.things = sub.things.filter((t) => t.pos > sub.dist - 20);
  }
  // A shot reaches two hundred metres down your lane, and not past.
  sub.things = []; sub.spawnAt = 1e9; u.ammo = 10; const pts = u.points;
  sub.things.push({ n: 700, oncoming: false, lane: sub.lane, pos: sub.dist + 190, speed: 0, trackScale: 9, trackTimer: 9, voice: null });
  g.input('space'); out.far = !sub.things.some((t) => t.n === 700);
  sub.things.push({ n: 701, oncoming: false, lane: sub.lane, pos: sub.dist + 210, speed: 0, trackScale: 9, trackTimer: 9, voice: null });
  g.input('space'); out.tooFar = sub.things.some((t) => t.n === 701);
  out.paid = u.points - pts;
  g._utClimb = was;
  return out;
});
check(r.rampStart === 0 && Math.abs(r.rampPeak - 22.95) < 0.01, `the road's difficulty follows the run: Driving's start at the run's start, Driving three minutes in at its peak (${r.rampStart}, ${r.rampPeak})`);
check(r.spawned > 60 && r.oncoming > 20 && r.ways > 20 && r.warnBad === 0 && r.walls === 0, `at the peak, every car coming at you is laid down beyond two seconds' warning, and three never come abreast (${JSON.stringify(r)})`);
check(r.far && r.tooFar && r.paid === 10, `a shot takes a car 190 metres down your lane, and not one at 210 (${JSON.stringify(r)})`);

// ---------------------------------------------------------------- tunnels and overpasses
r = await page.evaluate(async () => {
  const g = window.__el.game; const T = window.__t; const u = g.ut; const R = T.road;
  const a = T.world(['event', 'battle', 'road']);
  T.stepOnto(a, a.x.car.pos);
  const sub = u.sub;
  sub.things = []; sub.spawnAt = 1e9; sub.len = 1e9;
  sub.nextFeature = 50; sub.nextKind = 'tunnel';
  g.input('accel_on');
  const out = { env: 0, bus: null, engineMix: 0 };
  for (let i = 0; i < 30 * 12; i++) {
    T.frames(1); sub.things = [];
    out.env = Math.max(out.env, sub.env);
    if (sub.feature && sub.env > 0.9 && !out.bus) {
      const b = g.audio.areaBuses.get(R.ROAD_ECHO);
      out.bus = b ? b.room : 'none';
      out.engineMix = sub.engine && sub.engine.areaMix ? sub.engine.areaMix[R.ROAD_ECHO] || 0 : 0;
    }
  }
  out.after = sub.feature === null ? 'ended' : sub.feature.kind;
  out.said = false;
  // Out of the car: the road's echo goes with it.
  sub.len = 0; T.frames(2);
  out.place = u.place;
  return out;
});
check(r.env >= 0.99 && /^tunnel/.test(r.bus || '') && r.engineMix > 0.9, `a tunnel's echo fades in on the road, your engine ringing in it (${JSON.stringify(r)})`);
check(r.place === 'world', `the drive ends and you are back on foot (${r.place})`);

// ---------------------------------------------------------------- a Chaos world's road is the same road
r = await page.evaluate(async () => {
  const g = window.__el.game; const T = window.__t;
  g.utKinds = ['event', 'road'];
  g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu();
  g._chaosPickNext = () => 'ultimate';
  g.menuIndex = g._menuGoto('chaos'); g.input('enter');
  for (let i = 0; i < 90 && !(g.ut && g.ut.chaos); i++) g.frame(1 / 30);
  const u = g.ut; const out = { chaos: !!(u && u.chaos) };
  if (!out.chaos) return out;
  g.timeLeft = 9999; g.towerHp = 100000;
  const a = u.world.areas.find((x) => x.kind === 'road');
  out.road = !!a;
  if (!a) return out;
  out.pass = 'pass' in a.x;
  T.stepOnto(a, a.x.car.pos);
  const sub = u.sub;
  out.place = u.place;
  const before = sub.things.map((t) => t.pos).join();
  for (let i = 0; i < 90; i++) g.frame(1 / 30);
  out.still = sub.things.map((t) => t.pos).join() === before && sub.dist === 0;
  out.same = sub.mod === T.road.default;
  return out;
});
check(r.chaos && r.road && !r.pass && r.place === 'drive' && r.still && r.same, `a Chaos world's road area is the same road: no edge traffic, and nothing moves until you drive (${JSON.stringify(r)})`);

check(errors.length === 0, 'no errors in the page' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
await browser.close();
process.exit(failures ? 1 : 0);
