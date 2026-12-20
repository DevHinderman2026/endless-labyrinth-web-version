// Ultimate Mode (web 2.0.0), end to end in Chromium through Playwright.
// Run: serve the site folder (python3 -m http.server 8765), then
//   node --import ./tests/github-stub.mjs tests/ultimate.mjs http://localhost:8765
// A scripted player starts a run, walks, shoots, meets the compass, rides an
// island elevator, lives through a regeneration (hurried along) and dies. It
// cannot hear: how the world sounds is for a person with headphones.

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 90000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
await page.evaluate(() => { window.__el.game.utOnly = ['labyrinth', 'island', 'tower', 'battle', 'event']; });   // (9.0.0: this test is of the old five kinds of area; tests/web900.mjs is of the new nine)
const said = () => page.evaluate(() => document.getElementById('said').textContent);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --------------------------------------------------------------- menu, help, sounds, boards
const setup = await page.evaluate(async () => {
  const g = window.__el.game; const a = window.__el.audio;
  const { HELP_RAW: HELP } = await import('./js/game.js');   // (8.3.0: the sections as the modes give them)
  const mod = await import('./js/modes/ultimate.js');
  const names = HELP.map(([n]) => n);
  const section = HELP.find(([n]) => n === 'World Survival Mode');
  const demos = HELP.find(([n]) => n === 'Demos, World Survival Mode');
  const demoSounds = demos[1].map((i) => i.sound).filter(Boolean);
  // Before any run, from the main menu's Help, every demo must be there (the
  // made tones were once only made when a run began).
  const missingBeforeRun = demoSounds.filter((n) => !a.has(n));
  // ...and each one plays, through Help itself: open the section, step to the demo,
  // and the sound starts when its words have been read.
  const silentBeforeRun = [];
  for (const n of demoSounds) {
    await a.prepare(n);
    const v = a.play(n, { volume: 0.01 });
    await new Promise((r) => setTimeout(r, 120));
    if (!v || v.stopped || (!v.dry && !v.busy)) silentBeforeRun.push(n);
    if (v) v.stop();
  }
  g.scores.settings.turnTold = true;   // (the first run's notice, web 4.0.0, is ultimate-turn.mjs's to check: here it has been said)
  g.menuIndex = g._menuGoto('ultimate');
  g.input('enter');
  const missing = demoSounds.filter((n) => !a.has(n));
  const bgMissing = mod.EVENT_BACKGROUNDS.filter((n) => !a.has(n));
  return {
    menu: g._menuAllKeys().map((k) => g._menuLabel(k)), names, topics: section[1].length, demos: demoSounds.length, missing, missingBeforeRun, silentBeforeRun, bgMissing,
    boards: g._scoreLines(), state: g.state, spatial: a.spatial, hasWorld: !!(a.worldIn && a.worldGain && a.worldFilter),
    stats: Object.keys(g.scores.stats.time),
  };
});
// Web 6.0.0: Find the Voice, then Ultimate Mode, then Chaos Mode, the last mode (6.2.0: The Abyss after Find the Voice).
check(setup.menu[0] === 'Story Mode' && setup.menu.indexOf('World Survival Mode') === setup.menu.indexOf('The Museum') + 1 && setup.menu.indexOf('Chaos Mode') === setup.menu.indexOf('World Survival Mode') + 1, 'main menu: Story Mode first (7.5.0); World Survival Mode between The Museum and Chaos: ' + setup.menu.join(', '));
check(setup.names.indexOf('Story Mode') === setup.names.indexOf('General') + 1 && setup.names.indexOf('World Survival Mode') === setup.names.indexOf('The Museum') + 1 && setup.names.indexOf('Chaos Mode') === setup.names.indexOf('World Survival Mode') + 1
  && setup.names.indexOf('Demos, World Survival Mode') === setup.names.indexOf('Demos, The Museum') + 1 && setup.names.indexOf('Demos, Chaos Mode') === setup.names.indexOf('Demos, World Survival Mode') + 1, 'help sections in order: ' + setup.names.join(' | '));
check(setup.topics === 29 && setup.demos === 25, `help: ${setup.topics} topics, ${setup.demos} demos`);
check(setup.silentBeforeRun.length === 0, 'every demo plays before any run' + (setup.silentBeforeRun.length ? ': silent ' + setup.silentBeforeRun.join(', ') : ''));
check(setup.missingBeforeRun.length === 0, 'every demo sound exists before any run, for Help from the main menu' + (setup.missingBeforeRun.length ? ': missing ' + setup.missingBeforeRun.join(', ') : ''));
check(setup.missing.length === 0, 'every demo sound exists' + (setup.missing.length ? ': missing ' + setup.missing.join(', ') : ''));
check(setup.bgMissing.length === 0, 'every event background is in the packs' + (setup.bgMissing.length ? ': missing ' + setup.bgMissing.join(', ') : ''));
check(setup.boards.includes('World Survival Mode: No score yet'), 'high scores list the board: ' + setup.boards.join(' | '));
check(setup.stats.includes('ultimate'), 'stats keep an ultimate line');
check(setup.state === 'ultimate' && setup.spatial && setup.hasWorld, 'a run starts in the 3D world (spatial on, world chain made)');

// Since web 4.0.0 the world turns with you: a swipe left or right is a turn and a
// swipe up is a step the way you face. The checks below still walk north, east,
// south and west, so they face that way first (tests/ultimate-turn.mjs is where
// turning itself is checked).
await page.evaluate(() => {
  const g = window.__el.game;
  const K = { north: 0, east: 1, south: 2, west: 3 };
  window.__t = {
    // Face a main direction at once.
    face(way) { g._utTurnStop(); g._utFace(K[way] * Math.PI / 2, true); },
    // Face it and take one step.
    go(way) { this.face(way); g.input('up'); },
    // The frames a quick turn takes to land.
    land() { for (let i = 0; i < 60 && g.ut.turn; i++) g.updateUltimateMode(1 / 60); },
    // A quick turn, landed: thirty degrees (web 4.1.0; a quarter turn before).
    turn(side) { g.input(side); this.land(); },
    // Three of them: a quarter turn.
    quarter(side) { for (let i = 0; i < 3; i++) this.turn(side); },
  };
});

// --------------------------------------------------------------- the first world
await sleep(700);
const w0 = await page.evaluate(async () => {
  const g = window.__el.game; const a = window.__el.audio; const u = g.ut;
  const kinds = u.world.areas.map((x) => x.kind);
  const enemyAreas = u.world.areas.filter((x) => ['battle', 'island', 'tower'].includes(x.kind));
  const perArea = {};
  for (const e of u.enemies) perArea[e.area.id] = (perArea[e.area.id] || 0) + 1;
  const near = [...a.live].filter((v) => v.loop).map((v) => v.name);
  const placed = [...a.live].filter((v) => v.loop && v.placed).length;
  // (Looked at here, where the run began: the echo check below moves the player
  // into another area, where an enemy may well be near. It used to be looked at
  // after that, and failed now and then.)
  const farFromEnemies = u.enemies.every((e) => Math.hypot(g._utEnemyPos(e)[0] - g.playerPos[0], g._utEnemyPos(e)[1] - g.playerPos[1]) >= 10);
  return {
    worldNo: u.worldNo, areas: kinds, hp: u.hp, ammo: u.ammo, items: u.items, points: u.points, worldTime: u.worldTime, safe: u.safe,
    enemies: u.enemies.length, enemyAreas: enemyAreas.length, perArea, easyOk: enemyAreas.every((x) => { const n = perArea[x.id] || 0; return x.kind === 'tower' ? n === 1 : n >= 1 && n <= 2; }), labsQuiet: u.enemies.every((e) => e.area.kind !== 'labyrinth' && e.area.kind !== 'event'),
    kindsRight: u.enemies.every((e) => (e.kind === 'thrower') === (e.area.kind === 'tower')),
    pickups: u.pickups.map((p) => p.kind), safeAmmo: u.pickups.filter((p) => p.safe).length, eventAreas: kinds.filter((k) => k === 'event').length,
    loops: near.length, placed, buses: a.areaBuses.size, said: document.getElementById('said').textContent,
    // The area echo: a beacon placed beside the player sends into the area's bus
    // (the first build's bug: a string key against the buses' numbers, so no sound
    // ever reached an echo).
    echo: await (async () => {
      const area = u.area.room ? u.area : u.world.areas.find((x) => x.room);
      if (!area) return { skipped: true };
      // (On a floor square of that area, the nearest to this spot: in a labyrinth
      // the spot itself may be a wall, where no player ever stands.)
      const spot = area.floorCells.reduce((best, c) => (Math.hypot(c[0] - area.x0 - 11, c[1] - area.y0 - 11) < Math.hypot(best[0] - area.x0 - 11, best[1] - area.y0 - 11) ? c : best));
      u.area = area; g.playerPos = [spot[0] * 3, spot[1] * 3]; g._utRefreshRooms();
      const c = { kind: 'credit', area, pos: [g.playerPos[0] + 6, g.playerPos[1]], value: 40, beacon: 'credit_beacon_40', gain: 0.7 };
      u.pickups.push(c);
      g.updateUltimateMode(1 / 30);
      await new Promise((r) => setTimeout(r, 500));
      const v = c.voice;
      if (!v || !v.wet || !v.wet.taps || !v.wet.taps.size) return { name: v && v.name, taps: 0 };
      const t = [...v.wet.taps.values()][0];
      return { name: v.name, taps: v.wet.taps.size, gain: t.gain.value, wl: v.wet.wl.gain.value, conv: !!(t.bus && t.bus.conv && t.bus.conv.buffer), room: area.room };
    })(),
    farFromEnemies,
    towerItems: u.towerItems.size, towers: kinds.filter((k) => k === 'tower').length,
  };
});
check(w0.worldNo === 1 && w0.areas.length >= 8 && w0.areas.length <= 12, `world 1 has ${w0.areas.length} areas (9.0.0: eight to twelve): ${w0.areas.join(', ')}`);
check(w0.eventAreas >= 1, 'at least one event area (the safe zone)');
check(w0.hp === 100 && w0.points === 0, 'starts with 100 health and no points');
check(Number.isInteger(w0.ammo) && w0.ammo >= 8 && w0.ammo <= 12 && Number.isInteger(w0.items) && w0.items >= 2 && w0.items <= 4, `and with a few shots and a few tower items in hand, eight to twelve and two to four (web 3.3.0): ${w0.ammo} shots, ${w0.items} items`);
check(w0.worldTime > 179 && w0.worldTime <= 300, `the first world lasts somewhere between three and five minutes (9.0.4; two to four from 9.0.0) (${w0.worldTime.toFixed(1)} left)`);
check(w0.labsQuiet && w0.kindsRight, 'enemies only in battle, island and tower areas; throwers in tower areas only');
check(w0.easyOk, `easy stretch: ${w0.enemies} enemies in ${w0.enemyAreas} enemy areas (one or two chasers in each battle or island area, one rival in each tower area): ` + JSON.stringify(w0.perArea));
check(w0.farFromEnemies, 'no enemy within 10 units of the player at the start');
check(w0.pickups.filter((k) => k === 'ammo').length >= 3 && w0.safeAmmo === w0.eventAreas, `ammo scattered (${w0.pickups.filter((k) => k === 'ammo').length}), one in each safe zone`);
check(w0.pickups.filter((k) => k === 'credit').length >= 2 && w0.pickups.filter((k) => k === 'credit').length <= 3, 'two or three credits');
check(w0.towerItems === w0.towers, 'one item lying in each tower area');
check(w0.placed >= 1 && w0.loops >= 1 && w0.buses >= 1, `${w0.loops} loops, ${w0.placed} placed in 3D, ${w0.buses} area echo buses`);
check(w0.echo && (w0.echo.skipped || (w0.echo.taps >= 1 && w0.echo.gain > 0.2 && w0.echo.wl > 0.02 && w0.echo.conv)), 'a placed sound sends into its area\'s echo: ' + JSON.stringify(w0.echo));
check(w0.said === '' || !/World Survival/.test(w0.said), 'dropped in silently (nothing said: "' + w0.said + '")');

// --------------------------------------------------------------- walking, walls, the report
const walk = await page.evaluate(async () => {
  const g = window.__el.game; const u = g.ut; const T = window.__t;
  const before = [...g.playerPos];
  const faced0 = u.face;
  let moved = 0; let walls = 0;
  const dirs = ['north', 'east', 'south', 'west'];
  for (let i = 0; i < 40; i++) {
    const p0 = [...g.playerPos];
    T.go(dirs[i % 4]);
    if (g.playerPos[0] !== p0[0] || g.playerPos[1] !== p0[1]) moved += 1; else walls += 1;
  }
  T.face('north');
  g.input('enter');
  const report = document.getElementById('said').textContent;
  const left = (() => { const t = Math.max(0, Math.round(Math.ceil(900 - u.elapsed))); const m = Math.floor(t / 60); const r = t % 60; const w = (n, x) => `${n} ${x}${n === 1 ? '' : 's'}`; return !m ? w(r, 'second') : !r ? w(m, 'minute') : `${w(m, 'minute')} ${w(r, 'second')}`; })();
  const wanted = `${u.hp} health. ${u.points} ${u.points === 1 ? 'point' : 'points'}. ${u.ammo} ${u.ammo === 1 ? 'shot' : 'shots'}. ${u.items} ${u.items === 1 ? 'item' : 'items'}. ${left} left. Facing north.`;
  // One of each is said as one: 1 shot, 1 item.
  const had = [u.ammo, u.items];
  u.ammo = 1; u.items = 1; g.input('enter');
  const reportOne = document.getElementById('said').textContent;
  // With nothing loaded (and, in a tower area, nothing to throw) the attack spends nothing.
  // (Not beside a glass case, web 4.1.0: there the attack smashes it, and what is in it may be shots.)
  u.ammo = 0; u.items = 0;
  const cases = u.cases; u.cases = [];
  g.input('space');
  u.cases = cases;
  const empty = u.ammo;
  [u.ammo, u.items] = had;
  return { moved, walls, report, wanted, reportOne, empty, faced0, area: u.area.kind, same: before[0] === g.playerPos[0] && before[1] === g.playerPos[1],
    where: { place: u.place, phase: u.phase, state: g.state, paused: g.isPaused, compass: u.compass.on, pos: g.playerPos.map((x) => +x.toFixed(2)), started: before.map((x) => +x.toFixed(2)) } };
});
check(walk.faced0 === 0, 'a run begins facing north');
check(walk.moved >= 1, `steps move (${walk.moved} moved, ${walk.walls} walls)` + (walk.moved >= 1 ? '' : ': ' + JSON.stringify(walk.where)));
check(/^\d+ health\. \d+ points?\. \d+ shots?\. \d+ items?\. (?:\d+ minutes?(?: \d+ seconds?)?|\d+ seconds?) left\. Facing north\.$/.test(walk.report) && walk.report === walk.wanted && !/world|area|labyrinth|island|tower|battle|event/i.test(walk.report), 'the report says health, points, shots, items, the run\'s time left (8.4.35) and the way you face, in that order, and nothing else: ' + walk.report);
check(/ 1 shot\. 1 item\. (?:\d+ minutes?(?: \d+ seconds?)?|\d+ seconds?) left\. Facing north\.$/.test(walk.reportOne), 'one of each is said as one: ' + walk.reportOne);
check(walk.empty === 0, 'firing with no ammo spends nothing (the empty click)');

// --------------------------------------------------------------- ammo, shooting a chaser, points, the low-ammo tone
const shoot = await page.evaluate(async () => {
  const g = window.__el.game; const u = g.ut; const a = window.__el.audio;
  // Give the player ammo as a cartridge would, and put a chaser straight ahead.
  const battle = u.world.areas.find((x) => x.kind === 'battle' || x.kind === 'island');
  if (!battle) return { skipped: true };
  const cell = battle.floorCells[Math.floor(battle.floorCells.length / 2)];
  g.playerPos = [cell[0] * 3, cell[1] * 3];
  u.area = battle; g._utRefreshRooms();
  u.safe = 0;
  // (No glass case within reach here, web 4.1.0: the attack would smash it instead of firing.)
  for (const c of u.cases || []) if (c.voice) { c.voice.stop(); u.voices.delete(c.voice); }
  u.cases = [];
  const chaser = u.enemies.find((e) => e.area === battle && e.kind === 'chaser');
  if (!chaser) return { skipped: true };
  chaser.x = g.playerPos[0]; chaser.y = g.playerPos[1] - 12;
  u.ammo = 6;
  const played = [];
  const orig = a.play.bind(a);
  a.play = (name, opts) => { played.push(name); return orig(name, opts); };
  const kills0 = u.kills; const points0 = u.points; const enemies0 = u.enemies.length;
  g.input('space');
  const afterShot = { kills: u.kills, points: u.points, ammo: u.ammo, enemies: u.enemies.length };
  // Five more shots at nothing: the low-ammo tones follow each (5, 4, 3, 2, 1 left);
  // then one more, at zero: the empty click.
  for (let i = 0; i < 6; i++) g.input('space');
  a.play = orig;
  return {
    skipped: false, kills0, points0, enemies0, afterShot, ammo: u.ammo,
    played, lowTones: played.filter((n) => /^ut_low_ammo_\d$/.test(n)), laser: played.filter((n) => n === 'laser').length, clicks: played.filter((n) => n === 'empty_click').length,
  };
});
if (shoot.skipped) console.log('SKIP no chaser to shoot in this world');
else {
  check(shoot.afterShot.kills === shoot.kills0 + 1 && shoot.afterShot.enemies === shoot.enemies0 - 1, 'a shot at a centred chaser kills it');
  check(shoot.afterShot.points === shoot.points0 + 10, `a chaser is worth 10 points in world 1 (${shoot.afterShot.points - shoot.points0})`);
  check(shoot.afterShot.ammo === 5, 'the shot cost one round');
  check(JSON.stringify(shoot.lowTones) === JSON.stringify(['ut_low_ammo_5', 'ut_low_ammo_4', 'ut_low_ammo_3', 'ut_low_ammo_2', 'ut_low_ammo_1']), 'low-ammo tones from five shots left down to one: ' + shoot.lowTones.join(', '));
  check(shoot.laser === 6 && shoot.clicks === 1 && shoot.ammo === 0, `six shots fired, then the empty click (${shoot.laser} lasers, ${shoot.clicks} clicks)`);
}

// --------------------------------------------------------------- a chaser strikes: health, the cap, the warning
const hit = await page.evaluate(async () => {
  const g = window.__el.game; const u = g.ut;
  const battle = u.world.areas.find((x) => x.kind === 'battle' || x.kind === 'island');
  if (!battle) return { skipped: true };
  const cell = battle.floorCells[Math.floor(battle.floorCells.length / 2)];
  g.playerPos = [cell[0] * 3, cell[1] * 3];
  u.area = battle;
  u.safe = 0; u.hitCooldown = 0;
  let chaser = u.enemies.find((e) => e.area === battle && e.kind === 'chaser');
  if (!chaser) chaser = g._utSpawnEnemy(battle);
  chaser.x = g.playerPos[0]; chaser.y = g.playerPos[1] + 0.5;
  const hp0 = u.hp;
  g.updateUltimateMode(1 / 30);
  const hp1 = u.hp;
  const far = Math.hypot(chaser.x - g.playerPos[0], chaser.y - g.playerPos[1]);
  // Deep into a run the damage reaches the cap and never passes it.
  const dmgEasy = g._utDamage();
  const saved = u.elapsed; u.elapsed = 3600; const dmgLate = g._utDamage(); u.elapsed = saved;
  return { skipped: false, hp0, hp1, far, dmgEasy, dmgLate, cooldown: u.hitCooldown };
});
if (!hit.skipped) {
  check(hit.hp1 === hit.hp0 - 5, `a touch in the easy stretch costs 5 health (${hit.hp0} to ${hit.hp1})`);
  check(hit.far >= 14, `the chaser that struck is set back (${hit.far.toFixed(1)} units)`);
  check(hit.dmgEasy === 5 && hit.dmgLate === 30, `(8.4.39: cap 30) damage: ${hit.dmgEasy} early, ${hit.dmgLate} an hour in (the cap)`);
  check(hit.cooldown > 0, 'hits cannot chain (cooldown set)');
}

// --------------------------------------------------------------- the compass
// Web 6.3.3 (Russell, 21 November 2026): the compass is a guide. It comes on with the
// world frozen and says only the goal and how far; a beep from the next turn of the
// route leads you; a double tap while frozen describes the world; the first step lets
// the world move, and the guide carries on; arrived, it says so and goes off.
const compass = await page.evaluate(async () => {
  const g = window.__el.game; const u = g.ut; const a = window.__el.audio; const T = window.__t;
  const W = await import('./js/modes/ultimate/world.js');
  const said = () => document.getElementById('said').textContent;
  // Stand somewhere outside a safe zone, facing north: in a labyrinth area if there is
  // one (no enemies there, and the attack is the laser), else a battle area, on the floor
  // cell farthest from every safe zone, so the guide cannot arrive while the test waits.
  const away = u.world.areas.find((x) => x.kind === 'labyrinth') || u.world.areas.find((x) => x.kind === 'battle') || u.world.areas.find((x) => x.kind !== 'event');
  const safeCells = u.world.areas.filter((x) => x.kind === 'event').map((x) => x.floorCells[0]);
  const far = (c) => Math.min(...safeCells.map((s) => Math.hypot(c[0] - s[0], c[1] - s[1])));
  const cell = away.floorCells.reduce((best, c) => (far(c) > far(best) ? c : best), away.floorCells[0]);
  g.playerPos = [cell[0] * 3, cell[1] * 3]; u.area = away;
  T.face('north');
  const pos0 = [...g.playerPos];
  const f0 = a.worldFilter.frequency.value;
  g.input('hold');
  const on = u.compass.on; const frozen = u.compass.frozen;
  const saidOn = said();
  // Turning says nothing now: the guide beeps.
  T.turn('right'); const saidStep = said();
  const facedStep = Math.abs(u.face - Math.PI / 6) < 1e-9;
  T.turn('right'); T.turn('right'); const saidRight = said();
  const facedEast = u.face === Math.PI / 2 && g.playerPos[0] === pos0[0] && g.playerPos[1] === pos0[1];
  // A double tap while frozen: the world described.
  g.input('enter'); const saidDescribe = said();
  const played = [];
  const orig = a.play.bind(a);
  a.play = (name, opts) => { played.push([name, opts]); return orig(name, opts); };
  for (let i = 0; i < 60; i++) g.updateUltimateMode(1 / 30);   // two seconds: beeps
  a.play = orig;
  const gp = g._utGuidePoint();
  const rel = gp ? [gp[0] - g.playerPos[0], gp[1] - g.playerPos[1]] : null;
  await new Promise((r) => setTimeout(r, 600));
  const fOn = a.worldFilter.frequency.value;
  const ammo0 = u.ammo; g.input('space'); const ammoAfter = u.ammo;
  const stillFrozen = u.compass.frozen && g.playerPos[0] === pos0[0] && g.playerPos[1] === pos0[1];
  const route = g._utRouteStep();
  // The first step (the way the route starts, so it is open): the world moves again,
  // the guide stays on, and the weapon fires.
  if (route) { g._utTurnStop(); g._utFace(Math.atan2(route[0], -route[1]), true); }
  const before = [...g.playerPos];
  g.input('up');
  const moved = g.playerPos[0] !== before[0] || g.playerPos[1] !== before[1];
  const thawed = !u.compass.frozen && u.compass.on;
  await new Promise((r) => setTimeout(r, 600));
  const fThaw = a.worldFilter.frequency.value;
  u.ammo = Math.max(u.ammo, 3); const ammoT = u.ammo; g.input('space'); const firedThawed = u.ammo === ammoT - 1;
  g.input('compass');
  const off = u.compass.on; const saidOff = said();
  // In a safe zone it works, and leads to the way out (Russell, 8 Nov; it used to refuse).
  const safe = u.world.areas.find((x) => x.kind === 'event');
  const sc = safe.floorCells[Math.floor(safe.floorCells.length / 2)];
  g.playerPos = [sc[0] * 3, sc[1] * 3]; u.area = safe;
  T.face('north');
  g.input('hold');
  const saidSafe = said();
  const onInSafe = u.compass.on;
  const outRoute = g._utRoute();
  const outLands = outRoute.path ? W.areaAt(u.world, W.posOf(...outRoute.path[outRoute.path.length - 1])) !== safe : null;
  // Out of it: arrived, it says so and goes off.
  g.playerPos = [cell[0] * 3, cell[1] * 3]; u.area = away;
  g.updateUltimateMode(1 / 30);
  const saidOut = said(); const offOut = !u.compass.on;
  // And into the safe zone from outside: arrived there.
  g.input('hold');
  const goalIn = u.compass.goal;
  g.playerPos = [sc[0] * 3, sc[1] * 3]; u.area = safe;
  g.updateUltimateMode(1 / 30);
  const saidIn = said(); const offIn = !u.compass.on;
  await new Promise((r) => setTimeout(r, 600));
  const fEnd = a.worldFilter.frequency.value;
  const beeps = played.filter(([n]) => /^ut_compass_\d$/.test(n));
  const lastBeep = beeps.length ? beeps[beeps.length - 1][1] : null;
  return { on, frozen, saidOn, saidStep, facedStep, saidRight, facedEast, saidDescribe, beeps: beeps.length,
    clear: beeps.every(([, o]) => o && o.clear && Array.isArray(o.pos) && !o.direct), lastPos: lastBeep && lastBeep.pos, rel,
    f0, fOn, fThaw, fEnd, ammo0, ammoAfter, stillFrozen, route, moved, thawed, firedThawed, off, saidOff,
    saidSafe, onInSafe, outTarget: outRoute.target.name, outLands, saidOut, offOut, goalIn, saidIn, offIn };
});
check(compass.on && compass.frozen && /^Compass on\. (Safe zone|The bus), \d+ steps?\.$/.test(compass.saidOn), 'a held finger turns the compass on, with the world frozen, and it says only the goal and how far: ' + compass.saidOn);
check(compass.facedStep && compass.saidStep === compass.saidOn && compass.saidRight === compass.saidOn, 'with the compass on, a swipe right is a real turn of thirty degrees, and turning says nothing (the guide beeps)');
check(compass.facedEast, 'two more, and you face east, where you stood');
// What the double tap describes (the briefing and the way you face, as the compass used to say coming on).
const LIES = String.raw`(A wall|The island's edge|Open for \d+ steps?, then (a wall|the island's edge)|Open to the border, \d+ steps?, into .*)[.;].*`;
const WAYNAME = String.raw`(the way to the safe zone|the way to the bus|the way out)`;
const THEWAY = String.raw`(North|East|South|West), ${WAYNAME}\. ${LIES}Walk \d+ steps? this way(, and you are there|, then turn (right|left), to face (north|east|south|west))\.`;
const OTHER = String.raw`(North|East|South|West)\. ${LIES}`;
const tail = (compass.saidDescribe.match(/(?:Nearby: [^.]*\.|Nothing to pick up nearby\.) (.*)$/) || [])[1] || '';
check(new RegExp(String.raw`^You are (in|on) (a labyrinth|an island|a tower area|a battle area|a safe zone)\. (The safe zone|The bus|The way out) is \d+ steps? away, starting (north|east|south|west), (straight ahead|to your right|to your left|behind you)\. (Nearby: .*|Nothing to pick up nearby\.) ` + `(${THEWAY}|${OTHER})` + '$').test(compass.saidDescribe) && /^East/.test(tail),
  'a double tap while frozen describes the world: where you are, the goal and the way to start, what is nearby, then the way you face (east): ' + compass.saidDescribe);
check(compass.beeps >= 3 && compass.clear, `the guide beeps (${compass.beeps} in two seconds), placed, and heard clear of the muffle`);
check(compass.rel && compass.lastPos && Math.abs(compass.lastPos[0] - compass.rel[0]) < 1e-6 && Math.abs(compass.lastPos[1] - compass.rel[1]) < 1e-6, `the beep comes from the end of the route's first leg: ${JSON.stringify(compass.lastPos)} ${JSON.stringify(compass.rel)}`);
check(compass.f0 >= 19000 && compass.fOn < 2000, `the world is muffled while the compass has it frozen (${Math.round(compass.f0)} Hz, ${Math.round(compass.fOn)})`);
check(compass.ammo0 === compass.ammoAfter && compass.stillFrozen, 'the weapon does not fire while the world is frozen, and nothing moves you');
check(Array.isArray(compass.route) && compass.route.length === 2, 'the route to the nearest safe zone has a first step: ' + JSON.stringify(compass.route));
check(compass.moved && compass.thawed && compass.fThaw >= 19000, `the first step moves you and lets the world move again, unmuffled (${Math.round(compass.fThaw)} Hz), the guide still on`);
check(compass.firedThawed, 'with the world moving again, the weapon fires, the compass still on');
check(!compass.off && compass.saidOff === 'Compass off.', 'C turns the compass off');
check(compass.onInSafe && compass.outTarget === 'the way out' && compass.outLands === true && /^Compass on\. The way out, \d+ steps?\.$/.test(compass.saidSafe), 'in a safe zone the compass works and leads out of it, to a cell of another area: ' + compass.saidSafe);
check(compass.offOut && compass.saidOut === 'Out of the safe zone. Compass off.', 'out of the safe zone, it says so and goes off: ' + compass.saidOut);
check(compass.goalIn === 'the safe zone' && compass.offIn && compass.saidIn === 'You are in the safe zone. Compass off.' && compass.fEnd >= 19000, 'into the safe zone from outside, it says so and goes off, the world open again: ' + compass.saidIn);

// --------------------------------------------------------------- the island elevator and the seabed
const island = await page.evaluate(async () => {
  const g = window.__el.game; const u = g.ut; const a = window.__el.audio;
  const isl = u.world.areas.find((x) => x.kind === 'island');
  if (!isl) return { skipped: true };
  // Step onto the elevator from beside it (from the south, facing north).
  u.area = isl;
  g.playerPos = [isl.elevator[0] * 3, (isl.elevator[1] + 1) * 3];
  window.__t.face('north');
  u.liftArmed = false;
  g.updateUltimateMode(1 / 30);   // arms the lift (we are a step away)
  g.input('up');
  g.updateUltimateMode(1 / 30);
  const riding = u.place;
  const blocked = g.mode.blockPause(g);
  const pos0 = [...g.playerPos];
  g.input('up');   // nothing moves on a ride
  const held = g.playerPos[0] === pos0[0] && g.playerPos[1] === pos0[1];
  // Let the ride run its length (its clock waits for the recording to decode).
  for (let i = 0; i < 30 * 20 && u.place === 'ride'; i++) {
    g.updateUltimateMode(1 / 30);
    if (i % 30 === 0) await new Promise((r) => setTimeout(r, 20));
  }
  const place = u.place;
  const under = u.seabed && u.seabed.under ? u.seabed.under.name : null;
  const pickups = u.seabed ? u.seabed.pickups.map((p) => p.kind) : [];
  const routeSeabed = g._utRouteStep();
  // Walk out and back: the elevator up.
  g.input('up'); g.input('up');
  g.updateUltimateMode(1 / 30);
  const route2 = g._utRouteStep();
  // (6.3.3) The compass on the seabed: the way up, its beep from the elevator itself.
  g.input('hold');
  const seabedSaid = document.getElementById('said').textContent;
  const gpSea = g._utGuidePoint();
  const liftPos = [u.seabed.origin[0] * 3, u.seabed.origin[1] * 3];
  const guideAtLift = !!gpSea && Math.abs(gpSea[0] - liftPos[0]) < 1e-6 && Math.abs(gpSea[1] - liftPos[1]) < 1e-6;
  g.input('hold');
  g.input('down'); g.input('down');
  g.updateUltimateMode(1 / 30);
  const upRide = u.place;
  for (let i = 0; i < 30 * 20 && u.place === 'ride'; i++) {
    g.updateUltimateMode(1 / 30);
    if (i % 30 === 0) await new Promise((r) => setTimeout(r, 20));
  }
  const atCell = [Math.round(g.playerPos[0] / 3), Math.round(g.playerPos[1] / 3)];
  return { skipped: false, riding, blocked, held, place, under, pickups, routeSeabed, route2, seabedSaid, guideAtLift, upRide, back: u.place, area: u.area.kind, at: g.playerPos, lift: isl.elevator.map((c) => c * 3), steps: Math.hypot(atCell[0] - isl.elevator[0], atCell[1] - isl.elevator[1]), onSand: isl.floorCells.some(([x, y]) => x === atCell[0] && y === atCell[1]), armed: u.liftArmed, buses: a.areaBuses.size };
});
if (island.skipped) console.log('SKIP no island in this world');
else {
  check(island.riding === 'ride' && island.blocked && island.held, 'walking into the elevator starts a ride; no pause and no steps during it');
  check(island.place === 'seabed' && island.under === 'underwater', 'the ride arrives on the seabed, with the water');
  check(island.pickups.filter((k) => k === 'ammo').length >= 1, 'the seabed holds ammo: ' + island.pickups.join(', '));
  check(island.routeSeabed === null && JSON.stringify(island.route2) === JSON.stringify([0, 1]), 'on the seabed the compass points to the elevator');
  check(/^Compass on\. The way up, \d+ steps?\.$/.test(island.seabedSaid) && island.guideAtLift, 'on the seabed the compass says the way up and its beep comes from the elevator: ' + island.seabedSaid);
  check(island.upRide === 'ride' && island.back === 'world' && island.area === 'island' && island.onSand && island.steps >= 4 && island.steps <= 6, `the elevator up brings you back onto the island, on the sand a few steps from the lift, as in Island Mode (${island.steps.toFixed(1)} steps)`);
}

// --------------------------------------------------------------- a tower area: items only, never the laser
// (Regenerate, hurried along, until the world has a tower area with its thrower.)
await page.evaluate(async () => {
  const g = window.__el.game; const u = g.ut;
  for (let n = 0; n < 12 && !u.enemies.some((e) => e.kind === 'thrower'); n++) {
    u.worldTime = 0.05;
    for (let i = 0; i < 60; i++) g.updateUltimateMode(1 / 30);
    await new Promise((r) => setTimeout(r, 40));
  }
});
const tower = await page.evaluate(() => {
  const g = window.__el.game; const u = g.ut; const a = window.__el.audio;
  const tw = u.world.areas.find((x) => x.kind === 'tower');
  if (!tw) return { skipped: true };
  const thrower = u.enemies.find((e) => e.area === tw && e.kind === 'thrower');
  if (!thrower) return { skipped: true };
  const item = u.towerItems.get(tw.id);
  u.area = tw; u.safe = 0;
  u.items = 0;    // (a run begins with a few in hand: put down here, so that the one picked up is the one counted)
  const ip = g._utItemPos(item);
  g.playerPos = [ip[0], ip[1] + 3];
  window.__t.face('north');
  g.input('up');
  g.updateUltimateMode(1 / 30);
  const held = g._utItemsHeld();
  const fresh = u.towerItems.has(tw.id);
  // The thrower straight ahead: the attack throws the item (ammo untouched).
  thrower.x = g.playerPos[0] - tw.centre[0]; thrower.y = g.playerPos[1] - tw.centre[1] - 10;
  u.ammo = 3;
  const hits0 = thrower.hitsTaken;
  g.input('space');
  const afterThrow = { held: g._utItemsHeld(), ammo: u.ammo, hits: thrower.hitsTaken, needed: thrower.hitsNeeded, alive: u.enemies.includes(thrower) };
  const played = []; const orig = a.play.bind(a); a.play = (n, o) => { played.push(n); return orig(n, o); };
  g.input('space');   // nothing held: the empty click, not the laser (ammo is no fallback in a tower area)
  a.play = orig;
  const afterShot = { ammo: u.ammo, hits: thrower.hitsTaken, alive: u.enemies.includes(thrower), played };
  // Leaving the area, the items go with you (web 3.3.0: carried like ammo; until
  // then they were gone at the border).
  u.items = 3;
  const other = u.world.areas.find((x) => x.kind !== 'tower');
  const oc = other.floorCells[0];
  const from = [...g.playerPos];
  g.playerPos = [oc[0] * 3, (oc[1] + 1) * 3];
  window.__t.face('north');
  g.input('up');
  const after = g._utItemsHeld();
  const leftTower = u.area !== tw && u.area.kind !== 'tower';
  g.input('enter');
  const report = document.getElementById('said').textContent;
  // Out here the attack is the laser, never a throw: the items wait in your hands.
  u.ammo = 2;
  const played2 = []; a.play = (n, o) => { played2.push(n); return orig(n, o); };
  g.input('space');
  a.play = orig;
  const outside = { ammo: u.ammo, items: g._utItemsHeld(), played: played2 };
  // The line on the screen says the items too, after the shots.
  const line = g._statusLine();
  u.items = 1; const lineOne = g._statusLine(); u.items = 3;
  return { skipped: false, held, fresh, afterThrow, afterShot, after, leftTower, report, outside, line, lineOne, from };
});
if (tower.skipped) console.log('SKIP no tower area with a thrower in this world');
else {
  check(tower.held === 1 && tower.fresh, 'walking into a tower item takes it, and a fresh one appears');
  check(tower.afterThrow.held === 0 && tower.afterThrow.ammo === 3 && (tower.afterThrow.hits === 1 || !tower.afterThrow.alive), 'the attack throws the held item at the centred thrower, spending no ammo');
  check(tower.afterShot.ammo === 3 && tower.afterShot.played.includes('empty_click') && !tower.afterShot.played.includes('laser') && (!tower.afterShot.alive || tower.afterShot.hits === tower.afterThrow.hits), 'with no item held, the attack in a tower area is the empty click: no laser, no ammo spent: ' + JSON.stringify(tower.afterShot.played));
  check(tower.leftTower && tower.after === 3, `the items you hold go with you when you leave the tower area (${tower.after} of 3 still held)`);
  check(/ 3 items\. (?:\d+ minutes?(?: \d+ seconds?)?|\d+ seconds?) left\. Facing north\.$/.test(tower.report), 'and the report says how many, wherever you are: ' + tower.report);
  check(tower.outside.ammo === 1 && tower.outside.items === 3 && tower.outside.played.includes('laser') && !tower.outside.played.includes('item_throw'), 'outside a tower area the attack is the laser, never a throw: ' + JSON.stringify(tower.outside));
  check(/^World Survival Mode\. World \d+\. (?:\d+ minutes?(?: \d+ seconds?)?|\d+ seconds?) left\. Health \d+\. \d+ points?\. 1 shot\. 3 items\. Facing north\.( Compass on\.)?$/.test(tower.line) && / 1 shot\. 1 item\. Facing north\./.test(tower.lineOne), 'the line on the screen says the items after the shots, then the way you face: ' + tower.line + ' / ' + tower.lineOne);
}

// --------------------------------------------------------------- regeneration
const regen = await page.evaluate(async () => {
  const g = window.__el.game; const u = g.ut; const a = window.__el.audio;
  const world1 = u.world; const no1 = u.worldNo; const worlds1 = u.worlds;
  u.worldTime = 15.5;
  const played = [];
  const orig = a.play.bind(a);
  a.play = (name, opts) => { played.push(name); return orig(name, opts); };
  const spoken = [];
  const origSpeak = g.tts.speak.bind(g.tts);
  g.tts.speak = (t, o) => { if (t) spoken.push(t); return origSpeak(t, o); };
  const levels = [];
  const origLevel = a.setWorldLevel.bind(a);
  a.setWorldLevel = (l, s) => { levels.push([l, s]); return origLevel(l, s); };
  let phases = new Set(); let atEnd = null; let atStart = null; let firstTime = null;
  u.ammo = 7; u.items = 5;
  for (let i = 0; i < 30 * 20; i++) {
    g.updateUltimateMode(1 / 30);
    phases.add(u.phase);
    if (u.worldNo === no1) atEnd = { hp: u.hp, ammo: u.ammo };   // the last values of the old world (a chaser may still strike during the fade)
    if (u.worldNo === no1 + 1 && !atStart) { atStart = { hp: u.hp, ammo: u.ammo }; firstTime = u.worldTime; }
    if (u.worldNo === no1 + 1 && u.phase === 'play') break;
    if (i % 15 === 0) await new Promise((r) => setTimeout(r, 15));
  }
  a.play = orig; g.tts.speak = origSpeak; a.setWorldLevel = origLevel;
  await new Promise((r) => setTimeout(r, 1200));
  return {
    worldNo: u.worldNo, no1, worlds: u.worlds, worlds1, newWorld: u.world !== world1, phases: [...phases], spoken, counts: played.filter((n) => n === 'countdown_high').length, worldLen: u.worldLen,
    levels, safe: u.safe, atEnd, atStart, worldTime: firstTime, mult: g._utMultiplier(),
    compassOff: !u.compass.on, place: u.place, items: u.items, areas: u.world.areas.length, loops: [...a.live].filter((v) => v.loop).length,
  };
});
check(regen.worldNo === regen.no1 + 1 && regen.newWorld && regen.worlds === regen.worlds1 + 1, `the world regenerates into world ${regen.no1 + 1}`);
check(!regen.spoken.some((t) => /regenerat/i.test(t)), 'nothing is said about the time left or the regeneration (web 3.1.0): ' + JSON.stringify(regen.spoken));
check(regen.counts === 5, `Battle's countdown over the last five seconds (${regen.counts} beeps)`);
check(regen.phases.includes('fading') && !regen.phases.includes('silence') && regen.phases.includes('fadein'), 'fade out, then the new world at once, no silence: ' + regen.phases.join(', '));
check(regen.levels.some(([l, s]) => l === 0 && s === 2) && regen.levels.some(([l, s]) => l === 1 && s === 0.5), 'the world fades out over two seconds and the new one rises in half a second: ' + JSON.stringify(regen.levels));
check(regen.worldTime > 179 && regen.worldTime <= 300 && Math.abs(regen.worldTime - regen.worldLen) < 1.5, `the next world's length is drawn afresh between three and five minutes (9.0.4) (${regen.worldTime && regen.worldTime.toFixed(1)} of ${regen.worldLen && regen.worldLen.toFixed(1)})`);
// Many worlds: the lengths vary, all within the range, and the status report never tells the time left.
const lengths = await page.evaluate(async () => {
  const g = window.__el.game; const u = g.ut;
  const out = { lens: [], statusLeaks: 0 };
  for (let n = 0; n < 8; n++) {
    u.worldTime = 0.05;
    for (let i = 0; i < 40; i++) g.updateUltimateMode(1 / 30);
    out.lens.push(+u.worldLen.toFixed(1));
    u.worldTime = 12;
    u.elapsed = Math.min(u.elapsed, 300);   // (8.4.35: the run's clock is said; keep it far from its end)
    if (/regenerat|\b12 seconds/i.test(g.mode.status(g))) out.statusLeaks += 1;
    await new Promise((r) => setTimeout(r, 30));
  }
  return out;
});
check(lengths.lens.every((l) => l >= 180 && l <= 300) && new Set(lengths.lens).size >= 5 && Math.max(...lengths.lens) - Math.min(...lengths.lens) > 15, 'world lengths are random within two to four minutes (9.0.0; 60 to 120 seconds from 8.4.39): ' + lengths.lens.join(', '));
check(lengths.statusLeaks === 0, 'the status report does not tell how long the world has left');
check(regen.atEnd && regen.atStart && regen.atEnd.hp === regen.atStart.hp && regen.atEnd.ammo === regen.atStart.ammo && regen.atStart.ammo === 7, 'health and ammo carry over: ' + JSON.stringify([regen.atEnd, regen.atStart]));
check(Math.abs(regen.mult - (1 + 0.5 * regen.worlds)) < 1e-9, `the multiplier is now ${regen.mult} (${regen.worlds} worlds survived)`);
check(regen.place === 'world' && regen.compassOff, 'on the ground, compass off');
check(regen.items === 5, `the tower items in your hands carry over into the new world, as ammo does (${regen.items} of 5)`);
check(regen.loops >= 1, `the new world sounds (${regen.loops} loops)`);

// --------------------------------------------------------------- scoring with the multiplier, no points in a safe zone
const score = await page.evaluate(() => {
  const g = window.__el.game; const u = g.ut;
  const safe = u.world.areas.find((x) => x.kind === 'event');
  // (Not an island if there is anything else: the middle of an island is its lift,
  // and standing there would be a ride down, during which nothing below applies.)
  const danger = u.world.areas.find((x) => x.kind !== 'event' && x.kind !== 'island') || u.world.areas.find((x) => x.kind !== 'event');
  const sc = safe.floorCells[Math.floor(safe.floorCells.length / 2)];
  g.playerPos = [sc[0] * 3, sc[1] * 3]; u.area = safe;
  const p0 = u.points;
  const ammoP = g._utSpawnPickup('ammo', safe, { pos: [...g.playerPos], safe: true });
  const a0 = u.ammo;
  g._utTakePickup(ammoP);
  const safePoints = u.points - p0; const gotAmmo = u.ammo - a0;
  const dc = danger.floorCells[Math.floor(danger.floorCells.length / 2)];
  g.playerPos = [dc[0] * 3, dc[1] * 3]; u.area = danger;
  const p1 = u.points;
  const credit = { kind: 'credit', area: danger, pos: [...g.playerPos], value: 40, beacon: 'credit_beacon_40', gain: 0.7 };
  u.pickups.push(credit);
  g._utTakePickup(credit);
  const creditPoints = u.points - p1;
  const timers = u.timers.map((t) => t.kind + (t.danger ? ':danger' : '') + (t.safe ? ':safe' : ''));
  return { safePoints, gotAmmo, creditPoints, timers, mult: g._utMultiplier() };
});
check(score.safePoints === 0 && score.gotAmmo > 0, 'a cartridge taken in the safe zone gives ammo but no points');
check(score.creditPoints === Math.round(40 * score.mult), `a 40 credit is worth ${Math.round(40 * score.mult)} now (times ${score.mult}): ${score.creditPoints}`);
check(score.timers.includes('ammo:safe') && score.timers.includes('credit:danger'), 'the safe zone\'s cartridge comes back there; the credit comes back in a dangerous area: ' + score.timers.join(', '));

// --------------------------------------------------------------- pause freezes the countdown; game over
const end = await page.evaluate(async () => {
  const g = window.__el.game; const u = g.ut;
  // (The safe zone above may have put us within reach of its water slide, which refuses the pause.)
  if (u.place === 'slide') { u.slide = null; u.place = 'world'; }
  // (And a world of islands and safe zones only leaves the score check on a lift, mid-ride.)
  if (u.place === 'ride') { if (u.ride && u.ride.voice) u.ride.voice.stop(); if (u.seabed && u.seabed.under) u.seabed.under.stop(); u.ride = null; u.rideMix = null; u.seabed = null; u.place = 'world'; }
  const t0 = u.worldTime;
  g.input('pause');
  for (let i = 0; i < 30; i++) g.updateUltimateMode(1 / 30);
  const frozen = u.worldTime === t0 && g.isPaused;
  const dbg = { t0, t1: u.worldTime, paused: g.isPaused, place: u.place, phase: u.phase, state: g.state, said: document.getElementById('said').textContent.slice(0, 60) };
  g.input('pause');
  u.hp = 5; u.safe = 0; u.hitCooldown = 0;
  g._utHurt(null);
  const state = g.state;
  await new Promise((r) => setTimeout(r, 300));
  const said = document.getElementById('said').textContent;
  const spatial = window.__el.audio.spatial;
  const score = g.scores.scores.ultimate;
  return { frozen, dbg, state, said, spatial, score, points: u.points };
});
check(end.frozen, 'the pause freezes the regeneration countdown: ' + JSON.stringify(end.dbg));
check(end.state === 'game_over', 'health at zero ends the run');
check(/^Game Over\. You scored \d+ points?, survived .+, and made it through \d+ worlds?\./.test(end.said), 'the end says points, time survived and worlds: ' + end.said);
check(!end.spatial, 'the 3D world closes with the run');
check(end.score === end.points && end.points > 0, `the score is saved to the board (${end.score})`);

// --------------------------------------------------------------- back to the menu; errors
await page.evaluate(() => { window.__el.game.input('enter'); });
const after = await page.evaluate(() => ({ state: window.__el.game.state, live: [...window.__el.audio.live].filter((v) => v.loop).length }));
check(after.state === 'menu' && after.live === 0, 'back at the menu with nothing looping');
check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));

await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
