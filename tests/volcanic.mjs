// Volcanic Caves (web 8.2.0): Driving's menu, the cave's layout, driving and turning, walls,
// bombs, the hole, credits, the lava's rise, the board, and the Volcanic levels of Chaos Mode.
// Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/volcanic.mjs http://localhost:8765
// It cannot hear: it checks what plays, where, and what the game does.

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

// ------------------------------------------------------------------ the layout, on its own
{
  const V = await import('../js/modes/volcanic.js');
  let ahead = true; let inside = true; let bombsOk = true; let apart = true; let onWay = true; let creditsOk = true;
  const dists = []; const byDepth = {}; let credits = 0;
  for (const depth of [1, 3, 6, 10, 15, 30]) {
    for (let i = 0; i < 150; i++) {
      const c = V.layCave(depth);
      const d = Math.hypot(c.hole[0], c.hole[1]);
      // The hole: any way from you, 12 units to 1.4 times the depth's distance; you and it inside the edge.
      if (d < 11.999 || d > 130.001) ahead = false;
      dists.push(d); (byDepth[depth] = byDepth[depth] || []).push(d);
      const [x0, y0, x1, y1] = c.bounds;
      const inB = (p, m) => p[0] >= x0 + m && p[0] <= x1 - m && p[1] >= y0 + m && p[1] <= y1 - m;
      if (!inB([0, 0], 11.99) || !inB(c.hole, 11.99)) inside = false;
      // Bombs: as many as the depth asks, never near the start or the hole, never close together, inside the edge.
      if (depth === 1 ? c.bombs.length !== 1 : (c.bombs.length < Math.min(20, depth) || c.bombs.length > Math.min(20, depth + 1))) bombsOk = false;
      let near = 0;
      for (const b of c.bombs) {
        if (Math.hypot(b[0], b[1]) < 12 || Math.hypot(b[0] - c.hole[0], b[1] - c.hole[1]) < 6) bombsOk = false;
        if (!inB(b, 0)) inside = false;
        // distance from the line from you to the hole
        const t = Math.max(0, Math.min(1, (b[0] * c.hole[0] + b[1] * c.hole[1]) / (d * d)));
        if (Math.hypot(b[0] - c.hole[0] * t, b[1] - c.hole[1] * t) <= 5.01) near += 1;
      }
      if (near < Math.min(Math.round(c.bombs.length * 0.6), Math.floor(Math.max(0, d * 0.9 - 18) / 28))) onWay = false;   // (at least half as many as fit 14 apart)
      for (let a = 0; a < c.bombs.length; a++) for (let b = a + 1; b < c.bombs.length; b++) if (Math.hypot(c.bombs[a][0] - c.bombs[b][0], c.bombs[a][1] - c.bombs[b][1]) < 14) apart = false;
      if (c.credit) credits += 1;
      if (c.credit && (!inB(c.credit, 0) || Math.hypot(c.credit[0], c.credit[1]) > 22.001 || Math.hypot(c.credit[0], c.credit[1]) < 9.999)) creditsOk = false;
    }
  }
  check(ahead, 'the hole lies 12 to 130 units away');
  const share = (arr, lo, hi) => arr.filter((x) => x >= lo && x < hi).length / arr.length;
  const even = Object.values(byDepth).every((arr) => [[12, 30], [30, 70], [70, 131]].every(([lo, hi]) => Math.abs(share(arr, lo, hi) - 1 / 3) < 0.13));
  check(even, 'at every level the hole is near, middling or far, each about a third of the time: ' + Object.entries(byDepth).map(([k, arr]) => `${k}: ${[[12, 30], [30, 70], [70, 131]].map(([lo, hi]) => Math.round(share(arr, lo, hi) * 100)).join('/')}%`).join(', '));
  check(V.roomFor(1) === 'lab' && V.roomFor(3) === 'lab' && V.roomFor(4) === 'hall' && V.roomFor(9) === 'hall' && V.roomFor(10) === 'cathedral' && V.roomFor(80) === 'cathedral', 'the echo grows with the caves: a cave\'s to level 3, a hall\'s to 9, then a cathedral\'s');
  check(V.echoFor(1) === 1 && V.echoFor(11) > 1.4 && V.echoFor(21) === 2 && V.echoFor(99) === 2, 'and louder level after level: twice as much echo by level 21');
  check(V.holeDistance(0, 0) === 12 && V.holeDistance(0.5, 0) === 30 && V.holeDistance(0.99, 0.999) > 129, 'the bands: near 12 to 30 units, middling 30 to 70, far 70 to 130');
  check(inside, 'you, the hole and the bombs lie inside the cavern\'s edge, you and the hole with room round you');
  check(bombsOk && apart, 'as many bombs as the depth asks, never near the start or the hole, at least 14 units apart (8.2.5)');
  check(onWay, 'most bombs lie on the way to the hole');
  check(creditsOk && !credits, 'no time credits in any cave (8.2.10)');
  check(V.tickEvery(48) === 0.5 && Math.abs(V.tickEvery(2) - 0.12) < 1e-9 && V.tickEvery(10) < V.tickEvery(30), 'a bomb ticks faster the closer you are: every half second at the edge of hearing, every 0.12 s right before it');
  check(V.holeBonusFor(1) === 5 && V.holeBonusFor(3) === 6 && V.holeBonusFor(11) === 10 && V.holeBonusFor(40) === 10 && V.holeBonusFor(1, true) === 2.5 && V.holeBonusFor(30, true) === 2.5, 'the hole gives 5 seconds, one more every two levels, 10 from level 11; 2.5 in Chaos (8.4.32: halved)');
  check(V.holeDistFor(1) === 40 && V.holeDistFor(6) === 80 && V.holeDistFor(99) === 200, 'the hole farther every level: 40, then 8 more a level, at most 200');
  check(V.bombsFor(1, 0.9) === 1 && V.bombsFor(2, 0.1) === 2 && V.bombsFor(2, 0.9) === 3 && V.bombsFor(5, 0.9) === 6 && V.bombsFor(99, 0.9) === 20, 'one bomb in the first cave, then as many as the level or one more (level 2: two or three), at most twenty');
  const keep = [22, 30, 50, 100, 400].map((n) => V.listenLevel(n) / V.lavaLevel(n));
  check(keep.every((k) => Math.abs(k - keep[0]) < 1e-9) && V.listenLevel(400) > V.listenLevel(22) && V.listenLevel(1000) <= 1, 'past level 22 the hole and the credits rise with the lava, never harder to hear than at 22: ' + [22, 30, 50, 100].map((n) => V.listenLevel(n).toFixed(2)).join(', '));
  check(V.listenLevel(1) === 1 && Math.abs(V.listenLevel(22) - 0.35) < 1e-9 && V.listenLevel(11) < 1 && V.listenLevel(11) > 0.35, 'the hole and the credits grow quieter as the lava rises: full at level 1, 35 percent from 22 (Escape the Cave); the bombs never do (8.2.7)');
  // Escape the Cave's lava curve: faint at 1, full at 22, rising on toward the ceiling.
  const L = V.lavaVolume;
  check(Math.abs(L(1) - 0.05) < 1e-9 && Math.abs(L(22) - 1.0) < 1e-9 && L(30) > 1.0 && L(200) < 2.1 && L(12) > L(11), 'the lava rises level after level, as in Escape the Cave (0.05 at level 1, 1.0 at level 22, toward 2.1)');
  check(V.lavaLevel(1) < V.lavaLevel(10) && V.lavaLevel(10) < V.lavaLevel(40) && V.lavaLevel(500) <= 1.9 && Math.abs(V.lavaLevel(15) - 2 * 0.95 * L(15) / 2.1) < 1e-9 && V.lavaLevel(15) > 0.6 && V.lavaLevel(20) > 0.8 && V.lavaLevel(60) > 1.0, 'and is played twice as strong as 8.2.4, louder the deeper the cave, past full (a second copy) from about level 24: ' + [1, 10, 15, 20, 22, 40].map((n) => V.lavaLevel(n).toFixed(3)).join(', '));
  check(V.chaosHolesFor(1) === 2 && V.chaosHolesFor(2) === 3 && V.chaosHolesFor(9) === 5, 'Chaos asks for two holes, one more each Volcanic level, at most five');
}

// ------------------------------------------------------------------ the recordings
{
  const { readFileSync } = await import('node:fs');
  const root = new URL('..', import.meta.url).pathname;
  const manifest = JSON.parse(readFileSync(root + 'packs/manifest.json', 'utf8'));
  const p = manifest.packs.volcanic;
  const buf = readFileSync(root + 'packs/' + p.file);
  const n = buf.readUInt32LE(8);
  const head = JSON.parse(buf.slice(12, 12 + n).toString('utf8'));
  const want = ['vc_air', 'vc_lava', 'vc_tick', 'vc_tock', 'vc_boom', 'vc_rock', 'vc_pop', 'vc_land'];
  check(buf.length === p.bytes && head.pack === 'volcanic' && head.entries.length === 8 && want.every((w) => head.entries.some((e) => e.name === w)),
    'the volcanic pack holds its eight recordings: ' + head.entries.map((e) => `${e.name} ${(e.frames / head.rate).toFixed(2)} s${e.loop ? ' loop' : ''}`).join(', '));
  const loop = (nm) => (head.entries.find((e) => e.name === nm) || {}).loop;
  check(loop('vc_air') && loop('vc_lava') && !loop('vc_tick'), 'the air and the lava loop; the rest are one-shots');
}

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/api\.github|ERR_FAILED|CORS/.test(m.text())) errors.push(m.text()); });
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => { window.__elNoChests = true; });
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 180000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
await page.evaluate(async () => {
  const g = window.__el.game; const a = window.__el.audio;
  const t = window.__t = { said: [], played: [], placed: [] };
  const step = g.frame.bind(g); g.frame = () => {}; g._f = step;
  const play = a.play.bind(a);
  a.play = (name, opts) => { t.played.push(name); if (opts && opts.at) t.placed.push([name, [...opts.at]]); return play(name, opts); };
  const speak = g.tts.speak.bind(g.tts);
  g.tts.speak = (text, o) => { if (text) t.said.push(text); return speak(text, o); };
  t.frames = (seconds, dt = 1 / 30) => { for (let i = 0; i < Math.round(seconds / dt); i++) g._f(dt); };
  t.menu = () => { if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); } };
  t.face = (k) => { g._turnStop(); g._face(k * Math.PI / 2, true); };
  // A test cave: open, 60 units each way, the hole 48 ahead (north). Bombs and a credit at units.
  t.straight = (bombs = [], credit = null) => {
    const vc = g.vc;
    vc.bounds = [-60, -60, 60, 60]; vc.hole = [0, -48]; vc.bombs = bombs.map((p) => ({ pos: p, t: 0.1, tock: false }));
    vc.credit = credit; g.playerPos = [0, 0]; vc.speed = 0; vc.throttle = false; vc.start = [0, 0]; vc.startFace = 0; t.face(0);
  };
});

// ------------------------------------------------------------------ Driving's menu
const menu = await page.evaluate(() => {
  const g = window.__el.game; const t = window.__t;
  const keys = g.menuKeys.slice();
  g.menuIndex = g._menuGoto('drive'); t.said.length = 0; g.input('enter');
  const st1 = g.state; const s1 = t.said.slice();
  g.input('down'); const s2 = t.said[t.said.length - 1];
  g.input('down'); const s3 = t.said[t.said.length - 1];
  g.input('down'); const s4 = t.said[t.said.length - 1];
  g.input('back'); const st2 = g.state;
  g.menuIndex = g._menuGoto('drive'); g.input('enter'); g.input('enter'); const st3 = g.state;
  t.menu(); g.menuIndex = g._menuGoto('drive'); g.input('enter'); g.input('down'); t.said.length = 0; g.input('enter'); const st4 = g.state;
  return { keys, st1, s1, s2, s3, s4, st2, st3, st4, said4: t.said.slice(), vcKey: keys.includes('volcanic') };
});
check(menu.st1 === 'drive_menu' && /Driving\. Swipe up and down/.test(menu.s1.join(' ')), 'Driving Mode on the main menu opens its own menu: ' + menu.s1.join(' | '));
check(menu.s2 === 'Volcanic Caves' && menu.s3 === 'Back to Classic Modes' && menu.s4 === 'Driving Mode', 'it offers Driving Mode, Volcanic Caves, and Back');
check(menu.st2 === 'menu', 'Back (triple tap) returns to the main menu');
check(menu.st3 === 'drive', 'Driving Mode, chosen there, starts the road as before');
check(menu.st4 === 'volcanic' && menu.said4.length === 0, 'Volcanic Caves, chosen there, starts Volcanic Caves at once, with no announcement: ' + JSON.stringify(menu.said4));
check(!menu.vcKey, 'Volcanic Caves has no main menu entry of its own');

// ------------------------------------------------------------------ the start
const start = await page.evaluate(() => {
  const g = window.__el.game; const vc = g.vc;
  return { state: g.state, depth: vc.depth, pos: g.playerPos, turns: g._turnsNow(), room: g._currentRoom(), gm: g.mode.gestureMode(g),
    air: vc.air && vc.air.name, lava: vc.lava && vc.lava.name, engine: vc.engine && vc.engine.name, clock: g.timeLeft,
    north: Math.hypot(vc.hole[0], vc.hole[1]) >= 12, turnHold: (g._f(1 / 30), g.gestures.turnHold), gmode: g.gestures.mode };
});
check(start.state === 'volcanic' && start.depth === 1 && start.pos.join() === '0,0', 'a run starts in the first cave, at its start');
check(start.turns && start.gm === 'drive' && start.gmode === 'drive' && start.turnHold, 'the cave turns with you, with the driving gestures and turning both on');
check(start.room === 'lab', 'a cave\'s echo');
const deep = await page.evaluate(() => { const g = window.__el.game; const d0 = g.vc.depth; g.vc.depth = 12; const r = g._currentRoom(); const sr = g.mode.surroundings(g, null); g.vc.depth = d0; return { r, gain: sr[0], rules: ['vc_tick', 'engine_3', 'prox_5'].map((n) => (window.__el.rules || null)) }; });
check(deep.r === 'cathedral' && deep.gain > 1.2, `in the twelfth cave, a cathedral's echo, louder (${deep.r}, ${deep.gain.toFixed(2)})`);
check(start.air === 'vc_air' && start.lava === 'vc_lava' && /^engine_\d+$/.test(start.engine || ''), `the cave's air, the lava and the engine play: ${start.air}, ${start.lava}, ${start.engine}`);
check(Math.abs(start.clock - 120) < 0.1, 'two minutes on the clock: ' + start.clock);
check(start.north, 'the hole is somewhere away from you, at least 12 units');

// ------------------------------------------------------------------ driving, turning, walls
const drive = await page.evaluate(() => {
  const g = window.__el.game; const t = window.__t; const vc = g.vc;
  t.straight();
  g.input('accel_on'); t.frames(1.0); const s1 = vc.speed; const y1 = g.playerPos[1];
  g.input('accel_off'); t.frames(0.5); const s2 = vc.speed;
  g.input('down'); const s3 = vc.speed;
  // Turn right a quarter (three flicks), and drive east: open cave, all the way to the edge.
  vc.speed = 0; g.input('right'); t.frames(0.3); g.input('right'); t.frames(0.3); g.input('right'); t.frames(0.3);
  const face = g.tn.face;
  g.playerPos = [0, -10]; t.played.length = 0; g.input('accel_on'); t.frames(3.0);
  const openRun = g.playerPos[0] > 20 && !t.played.includes('vc_rock');
  t.frames(6.0); g.input('accel_off');
  const rock = t.played.filter((n) => n === 'vc_rock').length; const stopped = vc.speed; const x = g.playerPos[0];
  // Turned 30 degrees off the edge, the car slides on along it.
  t.face(1); g.input('left'); t.frames(0.3); const y0 = g.playerPos[1]; vc.speed = 6; g.input('accel_on'); t.frames(0.5); g.input('accel_off');
  const slid = g.playerPos[1] < y0 - 1 && Math.abs(g.playerPos[0] - 60) < 0.5;
  return { s1, y1, s2, s3, face, openRun, rock, stopped, x, slid, clock: g.timeLeft };
});
check(drive.s1 > 5 && drive.y1 < -2, `the throttle accelerates the car the way it faces (speed ${drive.s1.toFixed(1)}, ${(-drive.y1).toFixed(1)} units north)`);
check(drive.s2 < drive.s1 && drive.s2 > 0, 'lifting the finger, the car coasts');
check(drive.s3 < drive.s2, 'a brake slows it');
check(Math.abs(drive.face - Math.PI / 2) < 1e-6, 'three flicks turn it a quarter, to east');
check(drive.openRun, 'no walls inside the cave: the car drives on and on');
check(drive.rock >= 1 && drive.stopped === 0 && Math.abs(drive.x - 60) < 0.5, `the edge is the only wall: a thud of rock, and the car stops there (${drive.rock} thuds)`);
check(drive.slid, 'turned a little off the edge, the car slides on along it');

// ------------------------------------------------------------------ 9.0.9: the car turns toward the hole
// (Russell, 10 December 2026: facing the hole and driving on, the car seemed to drift, its beeping sliding
// off to one side. He chose: within 15 degrees of the hole, the car turns quietly toward it as you drive.)
const aim = await page.evaluate(() => {
  const g = window.__el.game; const t = window.__t; const vc = g.vc;
  const at = (deg, far) => [Math.sin(deg * Math.PI / 180) * far, -Math.cos(deg * Math.PI / 180) * far];
  const out = {};
  // (Put back afterwards: the tests that follow begin in the first cave, on the clock as it was.)
  const keep = { depth: vc.depth, deepest: vc.deepest, time: g.timeLeft, next: g.nextAnnounceTime, thirty: g.thirtySecAnnounced };
  // 14 degrees off, 60 units away: the car closes on it and drops in.
  t.straight(); vc.hole = at(14, 58); vc.speed = 0; const d0 = vc.depth;
  g.input('accel_on'); for (let i = 0; i < 150 && !vc.drop && g.vc === vc; i++) t.frames(1 / 30); g.input('accel_off');
  out.inLeft = !!vc.drop || g.vc.depth > d0; out.faceRight = g.tn.face > 0.1 && g.tn.face < 0.3;
  t.frames(3.0);
  // 14 degrees to the left: the same, the other way.
  t.straight(); g.vc.hole = at(-14, 58); const v2 = g.vc; const d2 = v2.depth;
  g.input('accel_on'); for (let i = 0; i < 150 && !v2.drop && g.vc === v2; i++) t.frames(1 / 30); g.input('accel_off');
  out.inRight = !!v2.drop || g.vc.depth > d2; out.faceLeft = g.tn.face > 2 * Math.PI - 0.3 && g.tn.face < 2 * Math.PI - 0.1;
  t.frames(3.0);
  // 25 degrees off: nothing changes; the car goes straight and passes it.
  t.straight(); g.vc.hole = at(25, 40); const v3 = g.vc;
  g.input('accel_on'); t.frames(2.0); g.input('accel_off');
  out.wideFace = g.tn.face; out.wideX = g.playerPos[0];
  // Standing still, nothing turns either.
  t.straight(); g.vc.hole = at(10, 40); t.frames(1.0); out.stillFace = g.tn.face;
  // While you turn yourself (a held turn), the car leaves the turning to you.
  t.straight(); g.vc.hole = at(10, 40); g.vc.speed = 10; g._turnInput('turn_left_start'); t.frames(0.2); const heldFace = g.tn.face; g._turnInput('turn_end');
  out.heldLeft = heldFace > Math.PI;
  g.vc.depth = keep.depth; g.vc.deepest = keep.deepest; g.timeLeft = keep.time; g.nextAnnounceTime = keep.next; g.thirtySecAnnounced = keep.thirty;
  return out;
});
check(aim.inLeft && aim.faceRight, `facing 14 degrees off the hole to the right, the car turns toward it and drops in (${JSON.stringify(aim)})`);
check(aim.inRight && aim.faceLeft, 'and the same to the left');
check(aim.wideFace === 0 && Math.abs(aim.wideX) < 1e-6, 'facing 25 degrees off, nothing changes: the car drives straight on');
check(aim.stillFace === 0, 'standing still, nothing turns');
check(aim.heldLeft, 'while you turn yourself, the car leaves the turning to you');

// ------------------------------------------------------------------ bombs
const bomb = await page.evaluate(() => {
  const g = window.__el.game; const t = window.__t; const vc = g.vc;
  // (8.2.7) Deep down, the bombs still tick at full loudness.
  const vols = []; const pl = window.__el.audio.play; const ap = window.__el.audio;
  ap.play = (n, o) => { if (/^vc_t/.test(n) && o) vols.push(o.volume); return pl.call(ap, n, o); };
  const d0 = vc.depth; vc.depth = 25; t.straight([[0, -6]]); t.frames(1.0); vc.depth = d0; ap.play = pl;
  const deepVol = Math.max(0, ...vols);
  t.straight([[0, -18]]);
  t.placed.length = 0; t.frames(1.2);
  const ticks = t.placed.filter(([n]) => n === 'vc_tick' || n === 'vc_tock');
  g.playerPos = [0, -14]; t.frames(0.3); t.placed.length = 0; t.frames(1.2);
  const nearTicks = t.placed.filter(([n]) => n === 'vc_tick' || n === 'vc_tock').length;
  g.playerPos = [0, 0];
  const tickTock = ticks.some(([n]) => n === 'vc_tick') && ticks.some(([n]) => n === 'vc_tock');
  const tickAt = ticks.length ? ticks[0][1].join() : null;
  // Brushing past, a few units to one side: nothing.
  t.straight([[0, -18]]); g.playerPos = [3.5, -1]; vc.speed = 4; t.face(0); g.input('accel_on'); t.frames(2.5); g.input('accel_off');
  const passed = vc.bombs.length === 1 && !vc.boom && g.playerPos[1] < -21;
  const brushAt = g.playerPos.map((x) => +x.toFixed(2));
  // Head on: it goes off, and a moment later you are back at the start; the clock ran on.
  t.straight([[0, -18]]); t.played.length = 0; const c0 = g.timeLeft;
  g.input('accel_on'); t.frames(2.6); g.input('accel_off');
  const boomed = t.played.includes('vc_boom'); const gone = vc.bombs.length === 0;
  t.frames(2.0);
  return { deepVol, ticks: ticks.length, nearTicks, tickAt, tickTock, passed, brushAt, boomed, gone, back: g.playerPos.join(), ran: c0 - g.timeLeft };
});
check(bomb.ticks >= 2 && bomb.tickAt === '0,-18' && bomb.tickTock, `a bomb ticks like a clock, tick and tock, twice a second, from where it lies (${bomb.ticks} in 1.2 s at ${bomb.tickAt})`);
check(bomb.nearTicks > bomb.ticks * 1.5, `closer to it, the ticking is faster (${bomb.ticks} ticks in 1.2 s 18 away, ${bomb.nearTicks} 4 away)`);
check(bomb.deepVol > 0.6, `on level 25 a bomb 6 units away still ticks at full loudness (${bomb.deepVol.toFixed(2)})`);
check(bomb.passed, 'brushing past a bomb, a few units to one side, does nothing: ' + bomb.brushAt);
check(bomb.boomed && bomb.gone, 'driving into a bomb head on sets it off, and it is gone');
check(bomb.back === '0,0' && bomb.ran > 3.5, `back at the start of the cave, the clock having run on (${bomb.ran.toFixed(1)} s)`);

// ------------------------------------------------------------------ the hole and the next cave
const hole = await page.evaluate(() => {
  const g = window.__el.game; const t = window.__t; const vc = g.vc;
  t.straight();
  t.placed.length = 0; t.frames(1.0);
  const beeps = t.placed.filter(([n]) => /^prox_/.test(n));
  const far = beeps.length ? +beeps[0][0].slice(5) : -1;
  g.playerPos = [0, -40]; t.placed.length = 0; t.frames(0.6);
  const nb = t.placed.filter(([n]) => /^prox_/.test(n)); const near = nb.length ? +nb[nb.length - 1][0].slice(5) : -1;
  const atHole = nb.length ? nb[nb.length - 1][1].join() : null;
  t.played.length = 0; t.said.length = 0; const c0 = g.timeLeft; const lava0 = vc.lava.l === undefined ? null : vc.lava.l;
  g.playerPos = [0, -44]; vc.speed = 6; g.input('accel_on'); t.frames(0.6); g.input('accel_off');
  const popped = t.played.includes('vc_pop'); const c1 = g.timeLeft; const bonusSaid = t.said.slice();
  t.frames(2.0);
  const v2 = g.vc;
  return { beeps: beeps.length, far, near, atHole, popped, waited: Math.abs(c1 - c0) < 0.4, depth: v2.depth, said: t.said.slice(), land: t.played.includes('vc_land'),
    gained: c1 - c0, bonusSaid, pos: g.playerPos.join(), sameAir: v2.air === vc.air || (v2 === vc), lava: v2.lava && v2.lava.name };
});
check(hole.beeps >= 1 && hole.near > hole.far && hole.atHole === '0,-48', `the hole beeps from where it is, higher the nearer you are (pitch ${hole.far} far, ${hole.near} near)`);
check(hole.popped && hole.land, 'driving into the hole: a pop, then the landing below');
check(hole.gained > 4.5 && hole.bonusSaid.length === 0, `leaving the first cave puts 5 seconds on the clock, silently (${hole.gained.toFixed(1)} s): ${JSON.stringify(hole.bonusSaid)}`);
check(hole.depth === 2 && hole.pos === '0,0', 'and you are at the start of the next cave down, level 2');
check(hole.said.length === 0, 'no voice says anything as you drop into the next cave: ' + JSON.stringify(hole.said));

// ------------------------------------------------------------------ nothing is driven until you have landed (8.2.20, 8.2.21)
// (Russell, 29 November 2026: "the only time the player can drive is when they hear the beacons or
// when the player fully settles into the hole". And, the same day, for 8.2.21: "there's too long of
// a delay before the beacon starts when the user enters the next level. So trim a second off of
// that delay": from the pop to the next cave was 2.37 seconds, and was 1.35 in 8.2.21. And for
// 8.2.22, after playing that: "add about a half second of more delay ... The bang sound should be
// slightly after when you fall into the hole, so push it a little bit forward and then push the
// beacon a teeny teeny tiny bit backward": the landing 0.8 seconds into the drop, the next cave
// 1.05 seconds after the landing begins, 1.85 in all.)
const settle = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const V = await import('./js/modes/volcanic.js');
  t.straight(); t.frames(0.3);
  const vc = g.vc; const depth0 = vc.depth;
  g.playerPos = [0, -44]; vc.speed = 6; g.input('accel_on');
  for (let i = 0; i < 40 && !vc.drop; i++) g._f(1 / 30);
  const pos0 = g.playerPos.join();
  const lasts = g.audio.lasts('vc_land');
  const whole = V.VC_LAND_AT + Math.min(lasts, V.VC_LAND_HEARD);   // from the pop to the next cave
  // The finger stays on the throttle all the way down.
  t.placed.length = 0; t.played.length = 0;
  const clock0 = g.timeLeft;
  t.frames(0.6);
  const early = { landed: t.played.includes('vc_land') };   // (0.6 seconds after the pop: no landing yet)
  t.frames(0.7);                                            // (1.3 seconds after the pop; the landing is sounding)
  const mid = { dropping: g.vc === vc && !!vc.drop, landed: t.played.includes('vc_land'), speed: vc.speed, still: g.playerPos.join() === pos0,
    beeps: t.placed.filter(([n]) => /^prox_/.test(n)).length, clock: g.timeLeft === clock0 };
  // A flick and a brake while still falling do nothing either.
  const face0 = g.tn.face; g.input('right'); g.input('down'); t.frames(0.1);
  mid.turned = g.tn.face !== face0 || !!g.tn.turn;
  let frames = 0;
  while (g.vc === vc && frames < 60) { g._f(1 / 30); frames += 1; }
  const took = 1.4 + frames / 30;
  const v2 = g.vc;
  g._f(1 / 30);                                             // (the new cave's first frame)
  const first = { deeper: v2.depth - depth0, beeps: t.placed.filter(([n]) => /^prox_/.test(n)).length, y: g.playerPos[1], speed: v2.speed, throttle: v2.throttle };
  t.frames(0.5);
  const later = { x: g.playerPos[0], y: g.playerPos[1], speed: v2.speed, beeps: t.placed.filter(([n]) => /^prox_/.test(n)).length };
  g.input('accel_off');
  // (The sections that follow count the caves from where this one began.)
  g.vc.depth -= 1; g.vc.deepest -= 1;
  return { lasts, whole, early, mid, took, first, later, landAt: V.VC_LAND_AT, heard: V.VC_LAND_HEARD, dropTime: V.VC_DROP_TIME };
});
check(settle.lasts > 1.4 && settle.lasts < 1.6 && settle.heard > 0.8 && settle.heard < settle.lasts, `the landing recording lasts ${settle.lasts.toFixed(2)} s, and the next cave waits for the first ${settle.heard} s of it, its thud`);
check(Math.abs(settle.whole - 1.85) < 0.001 && Math.abs(settle.dropTime - settle.whole) < 0.001, `8.2.22: from the pop to the next cave is ${settle.whole.toFixed(2)} s, half a second more than 8.2.21's 1.35 (8.2.20's was 2.37)`);
check(settle.early.landed === false && Math.abs(settle.landAt - 0.8) < 0.001 && Math.abs(settle.heard - 1.05) < 0.001, `8.2.22: the landing comes ${settle.landAt} s after the pop, a sound of its own, and the next cave ${settle.heard} s after the landing begins`);
check(settle.mid.dropping && settle.mid.landed && settle.mid.beeps === 0 && settle.mid.speed === 0 && settle.mid.still && settle.mid.clock,
  `1.3 seconds after the pop, the landing sounding: still falling, no beep from any hole, the car not moving though the finger is down, the clock waiting (${JSON.stringify(settle.mid)})`);
check(settle.mid.turned === false, 'a flick and a brake while falling do nothing');
check(Math.abs(settle.took - settle.whole) < 0.15 && settle.took > 1.75 && settle.took < 2.0, `the next cave begins ${settle.took.toFixed(2)} s after the pop, when the landing's thud has been heard (${settle.whole.toFixed(2)} s)`);
check(settle.first.deeper === 1 && settle.first.beeps >= 1 && settle.first.throttle === true, `and in that same moment the hole's first beep sounds (${settle.first.beeps}) and the finger still down counts`);
check(settle.later.speed > settle.first.speed && (settle.later.y !== settle.first.y || settle.later.speed > 1), `from then on the car drives (speed ${settle.later.speed.toFixed(1)}, at ${settle.later.x.toFixed(1)}, ${settle.later.y.toFixed(1)})`);

// ------------------------------------------------------------------ the facing kept through the drop
const bend = await page.evaluate(() => {
  const g = window.__el.game; const t = window.__t; const vc = g.vc;
  vc.bounds = [-60, -60, 60, 60]; vc.hole = [40, 0]; vc.bombs = []; vc.credit = null;
  g.playerPos = [0, 0]; vc.speed = 0; t.face(1);
  const depth0 = vc.depth;
  g.input('accel_on'); t.frames(5); g.input('accel_off');
  const faceInDrop = g.tn.face; t.frames(2.5);
  return { depth0, depth1: g.vc.depth, faceInDrop, faceAfter: g.tn.face, hole: g.vc.hole, bounds: g.vc.bounds };
});
check(bend.depth1 === bend.depth0 + 1, `driving east into the hole (level ${bend.depth0} to ${bend.depth1})`);
check(Math.abs(bend.faceInDrop - Math.PI / 2) < 1e-6 && Math.abs(bend.faceAfter - Math.PI / 2) < 1e-6, 'the drop keeps the way you faced (east)');
check(Array.isArray(bend.bounds) && bend.bounds[0] < -11 && bend.bounds[2] > 11 && bend.bounds[1] < -11 && bend.bounds[3] > 11, 'and you land somewhere inside the next cave: ' + JSON.stringify(bend.bounds && bend.bounds.map((x) => +x.toFixed(1))));

// ------------------------------------------------------------------ the report, the credit, the lava
const misc = await page.evaluate(() => {
  const g = window.__el.game; const t = window.__t; const vc = g.vc;
  t.said.length = 0; g.input('enter'); const report = t.said.slice();
  t.straight([], { pos: [0, -14], value: 20, pickup: 'credit_20', jingleT: 0 });
  const c0 = g.timeLeft; t.played.length = 0; t.placed.length = 0; g.input('accel_on'); t.frames(2.4); g.input('accel_off');
  const jingles = t.placed.filter(([n]) => /evt_coins/.test(n)).map(([, p]) => p.join());
  const beacon = t.played.some((n) => /credit_beacon/.test(n));
  const took = g.timeLeft - c0;
  const coins = t.played.includes('credit_20');
  return { report, took, coins, credit: vc.credit, jingles, beacon };
});
check(misc.report.length === 1 && /^Level 3\./.test(misc.report[0]) && /seconds/.test(misc.report[0]) && /Facing/.test(misc.report[0]), 'double tap reports the level, the clock and the way you face: ' + misc.report[0]);
check(misc.jingles.length >= 1 && misc.jingles[0] === '0,-14' && !misc.beacon, 'a credit is marked by coins clinking from where it lies, not a credit beacon: ' + JSON.stringify(misc.jingles));
check(misc.coins && misc.took > 17 && misc.took < 20 && !misc.credit, `a credit driven onto adds its time (${misc.took.toFixed(1)} s net) with its coins`);

// ------------------------------------------------------------------ the end of the run, the board
const end = await page.evaluate(() => {
  const g = window.__el.game; const t = window.__t;
  t.said.length = 0; g.timeLeft = 0.05; t.frames(0.2);
  return { state: g.state, said: t.said.join(' '), board: g.scores.scores.volcanic, hs: g._highScoreLines ? null : null };
});
check(end.state === 'game_over' && /reached level 3 of the volcanic caves/.test(end.said) && end.board === 3, 'time up ends the run, scored by the deepest level reached, on its own board: ' + end.said);

// ------------------------------------------------------------------ Chaos
const chaos = await page.evaluate(() => {
  const g = window.__el.game; const t = window.__t;
  t.menu();
  g.startChaos ? g.startChaos() : null;
  g.chaosVolcanicCount = 0; g.chaosNext = 'volcanic'; g._chaosClearEverything(); g.state = 'chaos_gap'; g.chaosGap = 0.01; t.frames(0.5);
  const vc = g.vc;
  const st = g.state; const holes = vc && vc.holes;
  t.straight([[0, -18]]);
  const hp0 = g.towerHp; const c0 = g.timeLeft;
  g.input('accel_on'); t.frames(2.6); g.input('accel_off');
  const hurt = hp0 - g.towerHp; const lost = c0 - g.timeLeft; const stay = !vc.boom && Math.abs(g.playerPos[1]) > 15;
  t.said.length = 0; g.input('enter'); const report = t.said.slice();
  // Reach the hole twice: the level is won.
  let pts0 = g.chaosPoints;
  t.straight(); g.playerPos = [0, -44]; vc.speed = 6; g.input('accel_on'); t.frames(0.6); g.input('accel_off'); t.frames(2.0);
  const second = g.vc; const depth2 = second && second.depth; const reached = second && second.reached;
  t.straight(); g.playerPos = [0, -44]; second.speed = 6; g.input('accel_on'); t.frames(0.6); g.input('accel_off'); t.frames(2.0);
  return { st, holes, hurt, lost, stay, report, depth2, reached, won: g.chaosPoints - pts0, after: g.state };
});
check(chaos.st === 'volcanic' && chaos.holes === 2, 'a Chaos Volcanic level asks for two holes the first time');
check(chaos.hurt === 20 && chaos.lost > 14 && chaos.stay, `a bomb there costs 20 health and 15 seconds, and you drive on (${chaos.hurt} health, ${chaos.lost.toFixed(1)} s)`);
check(chaos.report.length === 1 && /^Level 1 of 2\./.test(chaos.report[0]) && /health/.test(chaos.report[0]) && /points/.test(chaos.report[0]), 'double tap there: the cave of those wanted, health, clock and points: ' + chaos.report[0]);
check(chaos.reached === 1 && chaos.depth2 === 2, 'the first hole drops you into a new cave');
check(chaos.won >= 10, `the second wins the level (${chaos.won} points, now ${chaos.after})`);

// ------------------------------------------------------------------ 8.2.12: the cave below's echo from the fall; the top speed
// (Russell, 28 November 2026: "when the user actually falls through to the next level, if there's a
// reverberation change or if the cave gets bigger, then the transition happens immediately instead of
// when the beeping starts"; and the car's top speed 1.7 times faster, the acceleration as it was.)
const echo = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const a = window.__el.audio; const V = await import('./js/modes/volcanic.js');
  t.menu(); g.menuIndex = g._menuGoto('drive'); g.startVolcanic();
  t.frames(0.5);
  const out = {};
  const into = () => { const vc = g.vc; t.straight(); g.playerPos = [0, -44]; vc.speed = 6; g.input('accel_on'); for (let i = 0; i < 40 && !vc.drop; i++) g._f(1 / 30); g.input('accel_off'); return vc; };
  // Level 1 to 2: the same room, a little more echo, at once; the air, lava and engine play on.
  let vc = into();
  out.dropped = !!vc.drop;
  out.next12 = vc.drop && vc.drop.next ? vc.drop.next.depth : null;
  out.room12 = [g._currentRoom(), a.room];
  out.same12 = !!vc.air && !vc.air.fadingOut && !!vc.lava && !vc.lava.fadingOut;
  const air1 = vc.air; const laid = vc.drop.next.lay;
  const want = g.mode.surroundings(g)[0];
  out.gain12 = [a.roomGain, want, V.echoFor(2)];
  t.frames(2.8);
  out.after12 = { depth: g.vc.depth, air: g.vc.air === air1, laid: g.vc.bounds === laid.bounds && g.vc.hole === laid.hole };
  // Level 3 to 4: a cave's echo to a hall's, from the moment of the fall.
  g.vc.depth = 3; t.frames(0.3);
  out.room3 = [g._currentRoom(), a.room];
  const before = { air: g.vc.air, lava: g.vc.lava, engine: g.vc.engine };
  t.played.length = 0;
  let landRoom = null; const play = a.play; a.play = (name, opts) => { if (name === 'vc_land') landRoom = a.room; return play(name, opts); };
  vc = into();
  out.room34 = [g._currentRoom(), a.room];
  // (The old copy fades out; one whose long recording was still being decoded has nothing to fade and is stopped.)
  const going = (v) => v.fadingOut === true || v.stopped === true;
  out.crossed = { air: vc.air !== before.air && !!vc.air && vc.air.busy && going(before.air),
    lava: vc.lava !== before.lava && !!vc.lava && vc.lava.busy && going(before.lava),
    engine: vc.engine !== before.engine && !!vc.engine && vc.engine.busy && going(before.engine) };
  out.gain34 = [a.roomGain, g.mode.surroundings(g)[0], V.echoFor(4)];
  const during = { air: vc.air, lava: vc.lava };
  t.frames(2.8);
  a.play = play;
  out.landRoom = landRoom;
  out.after34 = { depth: g.vc.depth, room: [g._currentRoom(), a.room], air: g.vc.air === during.air, lava: g.vc.lava === during.lava };
  // The top speed, and the acceleration as it was.
  t.straight(); g.vc.bounds = [-600, -600, 600, 600]; g.vc.hole = [500, 500]; g.vc.speed = 0;
  g.input('accel_on'); t.frames(1.0); out.s1 = g.vc.speed; t.frames(4.0); out.top = g.vc.speed; g.input('accel_off');
  out.max = V.VC_MAX_SPEED; out.accel = V.VC_ACCEL;
  t.menu();
  return out;
});
check(echo.dropped && echo.next12 === 2 && echo.room12.join() === 'lab,lab' && echo.same12, 'falling from the first cave: the cave below is laid out at once; the same kind of echo, so the air and the lava play on');
check(Math.abs(echo.gain12[0] - echo.gain12[1]) < 1e-6 && echo.gain12[1] >= 0.85 * echo.gain12[2] - 1e-6 && echo.gain12[2] > 1, `and the amount of echo is the cave below's from that moment, not eased to (${echo.gain12[0].toFixed(3)}, level 2's ${echo.gain12[1].toFixed(3)})`);
check(echo.after12.depth === 2 && echo.after12.air && echo.after12.laid, 'you land in the very cave that was laid out, the air still the same sound');
check(echo.room3.join() === 'lab,lab' && echo.room34.join() === 'hall,hall', `falling from the third cave: the echo is a hall's from the moment of the fall (${echo.room3[0]} -> ${echo.room34[0]})`);
check(echo.crossed.air && echo.crossed.lava && echo.crossed.engine, 'the air, the lava and the engine cross over to it during the fall: ' + JSON.stringify(echo.crossed));
check(echo.landRoom === 'hall', `the landing rings in the cave below (${echo.landRoom})`);
check(Math.abs(echo.gain34[0] - echo.gain34[1]) < 1e-6, `with its amount of echo (${echo.gain34[0].toFixed(3)})`);
check(echo.after34.depth === 4 && echo.after34.room.join() === 'hall,hall' && echo.after34.air && echo.after34.lava, 'and nothing changes again when the next cave begins: no second switch at the first beep');
check(echo.max === 18.7 && echo.accel === 7 && Math.abs(echo.top - 18.7) < 1e-6 && echo.s1 > 6.5 && echo.s1 < 7.5, `the car's top speed is 18.7 (1.7 times 11); it still gains 7 a second (${echo.s1.toFixed(1)} after one second, ${echo.top.toFixed(1)} flat out)`);

check(errors.length === 0, 'no page errors: ' + errors.slice(0, 5).join(' | '));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
