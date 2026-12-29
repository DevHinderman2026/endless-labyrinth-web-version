// Web 9.0.0 (Russell's decisions of 9 December 2026; the project note "Ultimate Mode: every mode's areas"):
// every other mode of the game is a kind of area in Ultimate Mode, in Chromium through Playwright.
// Run: serve the site folder (python3 -m http.server 8765), then
//   node --import ./tests/github-stub.mjs tests/web900.mjs http://localhost:8765
// A scripted player goes through each new kind of area and does what scores there and what hurts there.
// It cannot hear: how the areas sound is for a person with headphones. (tests/world.mjs checks how a world
// is put together, in Node alone.)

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
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 120000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The scripted player's hands, in the page.
await page.evaluate(async () => {
  const g = window.__el.game;
  const T = window.__t9 = { played: [] };
  T.mod = await import('./js/modes/ultimate.js');
  T.areas = (await import('./js/modes/ultimate/areas.js')).AREAS;
  T.kinds = await import('./js/modes/ultimate/kinds.js');
  T.frames = (n, dt = 1 / 30) => { for (let i = 0; i < n && g.state === 'ultimate' && g.ut; i++) g.updateUltimateMode(dt); };
  // A world of exactly these kinds, with you set down in the area of the kind named last; health to spare.
  T.world = (kinds, { hp = 100000 } = {}) => {
    g.utKinds = kinds;
    g._utStopWorld(); g._utNewWorld(true);
    const u = g.ut; u.hp = hp; u.safe = 0; u.hitCooldown = 0; u.worldTime = 600;     // (10.1.0: long enough for each part here)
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
  // Stand one step south of a spot, facing north, and step onto it.
  T.stepOnto = (a, pos) => { T.put(a, [pos[0], pos[1] + 3], 0); g.ut.safe = 0; g.input('up'); };
  T.faceTo = (pos) => g._utFace(Math.atan2(pos[0] - g.playerPos[0], -(pos[1] - g.playerPos[1])), true);
  const p1 = g._utPlay.bind(g); g._utPlay = (n, ...r) => { T.played.push(n); return p1(n, ...r); };
  const p2 = g.audio.play.bind(g.audio); g.audio.play = (n, ...r) => { T.played.push(n); return p2(n, ...r); };
  // Every line said during the run (for the recordings: EL_CAPTURE, at the end of this file).
  T.said = [];
  { const sp = window.__el.speech; const orig = sp.speak.bind(sp);
    sp.speak = (text, opts = {}) => { try { const t = text && sp.words ? sp.words(text) : text; if (g.playing && !g.isPaused && t && String(t).trim() && !opts.device) T.said.push({ t: String(t), where: g.state }); } catch (e) { /* not counted */ } return orig(text, opts); }; }
  g.scores.settings.turnTold = true;
  g.menuIndex = g._menuGoto('ultimate');
  g.input('enter');
});
await sleep(500);

// ---------------------------------------------------------------- the frame
const frame = await page.evaluate(() => {
  const g = window.__el.game; const T = window.__t9; const m = T.mod; const u = g.ut;
  const out = { state: g.state, RUN: m.RUN_SECONDS, WORLD: m.WORLD_SECONDS, SAY: m.RUN_SAY_FAR, first: u.area.kind, areas: u.world.areas.length, len: u.worldLen };
  // Danger: the same climb, over seven and a half minutes (10.0.19; fifteen until then).
  const at = (t, f) => { const was = u.elapsed; u.elapsed = t; const v = f(); u.elapsed = was; return v; };
  out.easy = [at(0, () => g._utDamage()), at(143, () => g._utDamage()), at(143, () => g._utEasy()), at(145, () => g._utEasy())];
  out.peak = [at(720, () => g._utDamage()), at(300, () => g._utDamage()), at(720, () => g._utClimb()), at(720, () => g._utThrowerHits()), at(450, () => g._utThrowerHits()), at(900, () => g._utChasersAtOnce()), +at(900, () => g._utSpeedMul()).toFixed(2)];
  // The multiplier, and what counts toward a world done well.
  u.worlds = 2; out.mult = g._utMultiplier(); u.worlds = 0;
  const safeWas = u.area; u.area = u.world.areas.find((x) => x.kind !== 'event') || u.area;
  const p0 = u.points; const w0 = u.worldPoints;
  g._utScore(10); const plain = [u.points - p0, u.worldPoints - w0];
  g._utScore(10, { fight: true }); out.score = [plain, [u.points - p0, u.worldPoints - w0]];
  u.area = safeWas;
  // Forty worlds: how each is made, where you are set down, where the slides are.
  out.worlds = { bad: [], kinds: {}, lens: [], starts: {} };
  g.utKinds = null;
  for (let i = 0; i < 40; i++) {
    g._utStopWorld(); g._utNewWorld(false);
    const w = u.world;
    out.worlds.lens.push(u.worldLen);
    for (const a of w.areas) out.worlds.kinds[a.kind] = (out.worlds.kinds[a.kind] || 0) + 1;
    if (w.areas.length < 4 || w.areas.length > 6) out.worlds.bad.push('areas ' + w.areas.length);
    if (w.areas.filter((a) => T.kinds.FIGHTING.includes(a.kind)).length < 2) out.worlds.bad.push('fewer than two areas with enemies');
    for (const k of T.kinds.NEW_KINDS) if (w.areas.filter((a) => a.kind === k).length > 1) out.worlds.bad.push('two of ' + k);
    out.worlds.starts[u.area.kind] = (out.worlds.starts[u.area.kind] || 0) + 1;
    if (['edge', 'road', 'cave'].includes(u.area.kind)) out.worlds.bad.push('set down in ' + u.area.kind);
    for (const [q, r] of g._uaDangers(u.area)) if (Math.hypot(q[0] - g.playerPos[0], q[1] - g.playerPos[1]) < (r || 0) + 15 - 1e-6) out.worlds.bad.push('set down near a danger in ' + u.area.kind);
    for (const sl of u.slides) if (sl.area.kind !== 'park') out.worlds.bad.push('a slide in ' + sl.area.kind);
    for (const a of w.areas) if (a.kind === 'event' && a.waterPark) out.worlds.bad.push('a safe zone marked as a water park');
    for (const p of u.pickups) if (p.kind !== 'potion' && !p.safe && !m.PICKUP_KINDS.includes(p.area.kind) && p.area.kind !== 'event') out.worlds.bad.push(p.kind + ' in ' + p.area.kind);
    for (const a of w.areas) if (a.kind === 'museum' && a.x.ch && u.castHere.has(a.x.ch.id)) out.worlds.bad.push('a museum of the safe zone\'s own character');
    for (const e of u.enemies) if (!['battle', 'island', 'tower'].includes(e.area.kind)) out.worlds.bad.push('an enemy in ' + e.area.kind);
  }
  return out;
});
check(frame.state === 'ultimate' && frame.first === 'event' && frame.areas >= 4 && frame.areas <= 6, `a run starts in a safe zone of a world of 4 to 6 areas (${frame.areas}, in ${frame.first})`);
check(frame.RUN === 900 && frame.WORLD.join() === '30,60' && frame.SAY.join() === '12,9,6', `a run is fifteen minutes; (10.1.0) worlds thirty seconds to a minute; the time left is said at 12, 9, 6, 4, 3, 2 and 1 minutes`);
check(frame.easy.join() === '5,5,true,false', `(11.5.0) the easy stretch is the first 144 seconds: a hit costs 5 (${frame.easy})`);
check(frame.peak[0] === 25 && frame.peak[1] < 25 && frame.peak[2] === 1 && frame.peak[3] === 4 && frame.peak[4] === 3 && frame.peak[5] === 3 && frame.peak[6] === 1.75, `(11.5.0) a hit costs 25 by twelve minutes (${frame.peak[1]} at five), the thrower takes 4 hits and 3 at seven and a half, three chasers at once at the end, throwers 1.75 times as fast (${frame.peak})`);
check(Math.abs(frame.mult - 1.2) < 1e-9, '(10.1.0) the multiplier: times 1.2 in the third world');
check(JSON.stringify(frame.score) === '[[10,0],[20,10]]', `only fighting points count toward a world done well: ${JSON.stringify(frame.score)}`);
check(frame.worlds.bad.length === 0, 'forty worlds: 8 to 12 areas, two with enemies, one of each new kind at most; later worlds never set you down at the Edge, on a road, at a cave or near a danger; slides only in water parks; pickups only on plain floors; a museum never holds the safe zone\'s own character' + (frame.worlds.bad.length ? ': ' + [...new Set(frame.worlds.bad)].join('; ') : ''));
check(frame.worlds.lens.every((s) => s >= 30 && s <= 60), `(10.1.0) world lengths within thirty seconds to a minute: ${frame.worlds.lens.slice(0, 6).map((s) => s.toFixed(0)).join(', ')}`);
check(Object.keys(frame.worlds.kinds).length === 14, `all fourteen kinds occur over forty worlds: ${JSON.stringify(frame.worlds.kinds)}`);

// The sounds the areas name are the modes' own.
const names = await page.evaluate(async () => {
  const a = window.__el.audio; const bad = [];
  const imp = (f) => import(`./js/modes/${f}.js`);
  const [toy, tm, vo, fv, cr, ab, ed, edge, mu, museum, pk, park, cp, cursed, cv, vc] = await Promise.all(['ultimate/areas/toys', 'toymemory', 'ultimate/areas/voice', 'findvoice', 'ultimate/areas/creatures', 'abyss', 'ultimate/areas/edge', 'edge', 'ultimate/areas/museum', 'museum', 'ultimate/areas/park', 'park', 'ultimate/areas/cursed', 'cursedpark', 'ultimate/areas/cave', 'volcanic'].map(imp));
  const same = (what, x, y) => { if (JSON.stringify(x) !== JSON.stringify(y)) bad.push(what); };
  same('toy ambience', toy.TM_AMBIENCE, tm.TM_AMBIENCE); same('toy beacon', toy.TM_BEACON, tm.TM_BEACON); same('toy open', toy.TM_OPEN, tm.TM_OPEN); same('toy enemies', toy.TM_ENEMY_SOUNDS, tm.TM_ENEMY_SOUNDS);
  same('guide chime', vo.FV_CHIME, fv.FV_CHIME); same('creature growl', vo.FV_GROWL, fv.FV_GROWL); same('creature breath', vo.FV_BREATH, fv.FV_BREATH); same('voice glass', vo.FV_STEPS_GLASS, fv.FV_STEPS_GLASS);
  same('abyss air', cr.AB_BACKGROUND, ab.AB_BACKGROUND); same('thunders', cr.AB_THUNDERS, ab.AB_THUNDERS); same('abyss idle', cr.AB_IDLE, ab.AB_IDLE); same('abyss growl', cr.AB_GROWL, ab.AB_GROWL); same('abyss roar', cr.AB_ROAR, ab.AB_ROAR); same('abyss glass', cr.AB_STEPS_GLASS, ab.AB_STEPS_GLASS);
  same('edge steps', ed.ED_STEPS, edge.ED_STEPS); same('edge stone', ed.ED_GLASS_STONE, edge.ED_GLASS_STONE); same('edge whoosh', ed.ED_GLASS_WHOOSH, edge.ED_GLASS_WHOOSH); same('edge below', ed.ED_GLASS_BELOW, edge.ED_GLASS_BELOW); same('edge kick', ed.ED_KICK, edge.ED_KICK); same('edge land', ed.ED_LAND, edge.ED_LAND); same('buzzer', ed.MU_BUZZER, museum.MU_BUZZER); same('door open', ed.MU_DOOR_OPEN, museum.MU_DOOR_OPEN); same('door close', ed.MU_DOOR_CLOSE, museum.MU_DOOR_CLOSE);
  same('pool', mu.MU_POOL, museum.MU_POOL); same('spark', mu.MU_STAMP, museum.MU_STAMP_SOUND); same('fireworks', mu.MU_FIREWORKS, museum.MU_FIREWORKS); same('museum lines', mu.LINES_URL, museum.LINES_URL);
  for (const k of ['PK_BACKGROUND', 'PK_RIFLE', 'PK_ORGAN', 'PK_DING', 'PK_DUCK_DOWN', 'PK_QUACK', 'PK_BUCKET_FILL', 'PK_BUCKET_DUMP', 'PK_BUCKET_BELL', 'PK_WAVE', 'PK_BOARD', 'PK_WHISTLE', 'PK_TOKEN', 'PK_SPLASH', 'PK_PING', 'PK_WADE', 'PK_STROKES']) same('park ' + k, pk[k], park[k]);
  same('park kinds', [...pk.PK_KINDS].sort(), [...park.PK_KINDS].sort());
  same('crackle', cp.CP_CRACKLE, cursed.CP_CRACKLE); same('cursed kinds', [...cp.CP_KINDS].sort(), [...cursed.CP_KINDS].sort());
  for (const k of ['VC_AIR', 'VC_LAVA', 'VC_TICK', 'VC_TOCK', 'VC_BOOM', 'VC_ROCK', 'VC_POP', 'VC_LAND']) same('cave ' + k, cv[k], vc[k]);
  // And every one of them is in the packs (a list with stand-ins needs one of its names).
  const missing = [];
  for (const [f, m] of Object.entries({ toy, vo, cr, ed, mu, pk, cp, cv })) for (const [k, v] of Object.entries(m)) {
    const list = typeof v === 'string' ? [v] : Array.isArray(v) && v.length && v.every((s) => typeof s === 'string') ? v : Array.isArray(v) && v.length && v.every((s) => Array.isArray(s) && typeof s[0] === 'string') ? v.map((s) => s[0]) : [];
    const sounds = list.filter((n) => /_/.test(n) && /^[a-z][a-z0-9_]+$/.test(n));
    if (!sounds.length) continue;
    const anyOf = /(WRONGS|VANISHES|FALLS|SCREAMS)$/.test(k);
    if (anyOf ? !sounds.some((n) => a.has(n)) : sounds.some((n) => !a.has(n))) missing.push(`${f}.${k}`);
  }
  for (const n of ['engine_0', 'engine_15', 'enemy_car', 'enemy_car_oncoming', 'crash', 'brake', 'elevator_hum', 'elevator_arrive_1', 'elevator_ride', 'underwater', 'prox_0', 'prox_19']) if (!a.has(n)) missing.push(n);
  return { bad, missing };
});
check(names.bad.length === 0, 'the new areas name the modes\' own sounds' + (names.bad.length ? ': differ: ' + names.bad.join(', ') : ''));
check(names.missing.length === 0, 'every sound the new areas play is in the packs' + (names.missing.length ? ': missing ' + names.missing.join(', ') : ''));

// ---------------------------------------------------------------- a toy room
let r = await page.evaluate(async () => {
  const g = window.__el.game; const T = window.__t9; const u = g.ut;
  const a = T.world(['event', 'labyrinth', 'toys']); const x = a.x;
  const out = { boxes: x.boxes.length, doors: a.borders.every((b) => b.type === 'door') };
  const b = T.areas.toys._calling(g, a);
  T.stepOnto(a, b.pos);
  out.opened = !!x.round;
  T.frames(400);
  out.stage = x.round && x.round.stage; out.enemies = x.round ? x.round.enemies.length : 0;
  const at = [...g.playerPos]; g.input('up'); out.stood = at[0] === g.playerPos[0] && at[1] === g.playerPos[1];
  const ammo = u.ammo; const hp = u.hp; const pts = u.points;
  const wrong = x.round.enemies.find((e) => e.sound !== x.round.toy); const right = x.round.enemies.find((e) => e.sound === x.round.toy);
  T.faceTo(wrong.pos); g.input('space');
  out.wrong = [hp - u.hp, u.points - pts, u.ammo - ammo, !!x.round];
  await new Promise((res) => setTimeout(res, 700));
  T.faceTo(right.pos); g.input('space');
  out.right = [u.points - pts, u.ammo - ammo, b.solved, [...u.paid].join()];
  T.frames(120);
  out.after = [x.round === null, T.areas.toys._calling(g, a) !== b];
  return out;
});
check(r.boxes >= 1 && r.boxes <= 2 && r.doors && r.opened && r.stage === 'round' && r.enemies >= 2 && r.stood, `a toy room: ${r.boxes} boxes, walled with doorways; walking into a box opens it, ${r.enemies} enemies sound in turn, and a step only buzzes`);
check(r.wrong[0] === 10 && r.wrong[1] === 0 && r.wrong[2] === 0 && r.wrong[3], `a wrong shot costs 10 health (11.5.0), no ammo, and the round goes on: ${r.wrong}`);
check(r.right[0] === 20 && [0, 5].includes(r.right[1]) && r.right[2] && /^toys:\d+:\d+$/.test(r.right[3]) && r.after[0] && r.after[1], `the right one: 20 points, no ammo spent (5 shots given, or 5 health: 11.5.0), the box solved, and the next box calls: ${r.right}`);

// ---------------------------------------------------------------- a voice area
r = await page.evaluate(() => {
  const g = window.__el.game; const T = window.__t9; const u = g.ut;
  const a = T.world(['event', 'labyrinth', 'voice']); const x = a.x;
  const out = { finds: [], doors: a.borders.every((b) => b.type === 'door') };
  for (let i = 0; i < 2; i++) {
    const pts = u.points;
    T.put(a, [x.guide.pos[0] + 3, x.guide.pos[1]]); u.safe = 9;
    T.frames(2);
    out.finds.push(u.points - pts);
  }
  out.silent = x.silent; out.count = x.finds; out.paid = [...u.paid].length;
  // Glass wakes the creature; its catch costs health and throws it far.
  const cell = [...x.glass][0].split(',').map(Number);
  u.safe = 0; u.hitCooldown = 0;
  T.put(a, [cell[0] * 3, cell[1] * 3]);
  T.frames(2);
  out.charging = x.creature.charging;
  const hp = u.hp;
  x.creature.pos = [g.playerPos[0] + 2, g.playerPos[1]];
  T.frames(10);
  out.catch = [hp - u.hp, Math.hypot(x.creature.pos[0] - g.playerPos[0], x.creature.pos[1] - g.playerPos[1]) > 20];
  const ammo = u.ammo; g.input('space'); out.noShot = u.ammo === ammo;
  return out;
});
check(r.doors && r.finds.join() === '15,55' && r.silent && r.count === 2, `a voice area: each find 15 points, (10.1.0) the second 40 more, and then the guide is silent for that world (${r.finds})`);
check(r.charging && r.catch[0] === 5 && r.catch[1] && r.noShot, `stepping on glass sets the creature charging; its catch costs health as any hit and throws it far; the attack fires nothing (${r.catch})`);

// ---------------------------------------------------------------- a museum
r = await page.evaluate(async () => {
  const g = window.__el.game; const T = window.__t9; const u = g.ut; const M = T.areas.museum;
  const a = T.world(['event', 'labyrinth', 'museum']); const x = a.x;
  const out = { memories: x.memories.length, pools: x.pools.length, creatures: x.creatures.length, doors: a.borders.every((b) => b.type === 'door'), ch: !!x.ch, air: !!a.ambience, own: u.cases.filter((c) => c.own).length === x.memories.filter((m) => m.inCase).length };
  // (Every memory out of its case and none fiery, so the walk below is the same every time.)
  for (const m of x.memories) { m.inCase = false; m.fiery = false; }
  u.cases = u.cases.filter((c) => !c.memory);
  out.got = [];
  let told = false; let heldClocks = null; let ranAway = null;
  for (const m of x.memories) {
    const pts = u.points;
    T.stepOnto(a, m.pos);
    out.got.push(u.points - pts);
    // The story: the clocks wait while it is told and you stand within three steps.
    for (let i = 0; i < 200 && !told; i++) { T.frames(1); if (M.telling(g, a)) told = true; await new Promise((res) => setTimeout(res, 15)); }
    if (told && heldClocks === null) {
      const e0 = u.elapsed; const w0 = u.worldTime; T.frames(10);
      heldClocks = [u.elapsed - e0, w0 - u.worldTime, u.hush];
      T.put(a, [m.pos[0], m.pos[1] + 30]);
      const e1 = u.elapsed; T.frames(10); ranAway = [+(u.elapsed - e1).toFixed(2), u.hush];
    }
    // (The rest of the story is not waited for: what they are saying is cut short until they have nothing more to say.)
    for (let i = 0; i < 300 && (x.sp.cur || x.sp.queue.length); i++) { if (x.sp.voice) { x.sp.voice.stop(); x.sp.voice = null; } x.sp.until = 0; T.frames(2); await new Promise((res) => setTimeout(res, 15)); }
  }
  out.told = told; out.heldClocks = heldClocks; out.ranAway = ranAway;
  out.freed = x.freed; out.paid = [...u.paid].sort().join();
  // A pool: walking straight in costs health, and you are set back two steps from its edge.
  const p = x.pools[0];
  u.safe = 0; const hp = u.hp;
  T.put(a, [p.pos[0], p.pos[1] + p.r + 1.5], 0);
  g.input('up');
  out.fall = [hp - u.hp, +(Math.hypot(g.playerPos[0] - p.pos[0], g.playerPos[1] - p.pos[1]) - p.r).toFixed(1)];
  // A creature: noise wakes it; reaching you it shoves you, and that alone costs nothing.
  const c = x.creatures[0]; const hp2 = u.hp;
  u.safe = 0; x.shoveGrace = 0; x.lost = 0;
  M._wake(g, a, 3);
  out.woke = c.mode;
  c.pos = [g.playerPos[0] + 1, g.playerPos[1]];
  T.frames(2);
  out.shoved = !!x.shove || c.mode === 'calm';
  out.shoveCost = hp2 - u.hp;
  // (It leaves you a step from the nearest pool's edge, facing it.)
  T.frames(20);
  const near = x.pools.map((o) => Math.hypot(g.playerPos[0] - o.pos[0], g.playerPos[1] - o.pos[1]) - o.r).sort((p, q) => p - q)[0];
  out.held = !x.shove && near > 2.5 && near < 3.5 && hp2 === u.hp;
  const ammo = u.ammo; g.input('space'); out.noShot = u.ammo === ammo;
  return out;
});
check(r.memories >= 2 && r.memories <= 3 && r.pools >= 1 && r.creatures === 1 && r.doors && r.ch && r.air && r.own, `a museum: ${r.memories} memories, ${r.pools} pools, one creature early in a run, a character and their world for its air, walled with doorways`);
check(r.got.every((n) => n === 20 || n === 80) && r.freed && /soul/.test(r.paid), `each memory 20 points, and the soul freed with the last, 60 more (${r.got}; ${r.paid})`);
check(r.told && r.heldClocks && r.heldClocks[0] === 0 && r.heldClocks[1] === 0 && r.heldClocks[2] === true && r.ranAway && r.ranAway[0] > 0.3 && r.ranAway[1] === false, `the clocks wait while the character tells a memory and you stand within three steps, and run again when you walk away: ${JSON.stringify([r.heldClocks, r.ranAway])}`);
check(r.fall[0] === 5 && r.fall[1] >= 5.5 && r.fall[1] <= 6.5, `a fall into a pool costs health as any hit and sets you back two steps from its edge (${r.fall})`);
check(r.woke === 'charge' && r.shoved && r.shoveCost === 0 && r.held && r.noShot, `noise wakes the creature; reaching you it knocks you to a step from the nearest pool's edge, at no cost in health; the attack fires nothing (${[r.woke, r.shoved, r.shoveCost, r.noShot, r.held]})`);

// ---------------------------------------------------------------- an abyss
r = await page.evaluate(() => {
  const g = window.__el.game; const T = window.__t9; const u = g.ut;
  const a = T.world(['event', 'battle', 'abyss']); const x = a.x; const f = x.field;
  const out = { cases: x.cases.length, creatures: f.creatures.length, doors: a.borders.every((b) => b.type === 'door'), air: /howling_wind/.test(a.ambience || '') };
  for (const c of f.creatures) c.pos = [a.x0 * 3 + 3, a.y0 * 3 + 3];      // out of the way
  const c0 = x.cases[0]; const enemies = u.enemies.length; const pts = u.points; const ammo = u.ammo;
  T.put(a, [c0.pos[0], c0.pos[1] + 3], 0);
  T.frames(2);
  g.input('space');
  out.smash = [c0.smashed, u.points - pts, u.enemies.length - enemies, u.ammo - ammo, [...u.paid].join()];
  // Lightning covers your steps; without it a running step is heard from twenty steps off, a walking one from four.
  const c = f.creatures[0];
  c.pos = [g.playerPos[0] + 30, g.playerPos[1]]; c.mode = 'wander'; c.move = 0;
  f.cover = 5; g.stride = { dir: 'up' }; g.strideStepping = 'up';
  T.areas.abyss.stepped(g, a); out.covered = c.mode;
  f.cover = 0; g.stride = null; g.strideStepping = null;
  T.areas.abyss.stepped(g, a); out.walked = c.mode;
  g.stride = { dir: 'up' }; g.strideStepping = 'up';
  T.areas.abyss.stepped(g, a); out.ran = c.mode;
  g.stride = null; g.strideStepping = null;
  // A catch costs health, and the creature is thrown far off.
  u.safe = 0; u.hitCooldown = 0; f.strikeIn = 99; const hp = u.hp;
  c.pos = [g.playerPos[0] + 1, g.playerPos[1]]; c.mode = 'charge'; c.move = 1; c.speed = 11;
  T.frames(3);
  out.catch = [hp - u.hp, Math.hypot(c.pos[0] - g.playerPos[0], c.pos[1] - g.playerPos[1]) > 20];
  // The lightning strikes.
  T.played.length = 0; f.strikeIn = 0; T.frames(1);
  out.strike = [f.cover > 4, T.played.some((n) => /^ab_thunder/.test(n))];
  return out;
});
check(r.cases >= 2 && r.cases <= 3 && r.creatures === 1 && r.doors && r.air, `an abyss: ${r.cases} cases, (10.1.0) one creature early in a run, the howling wind, walled with doorways`);
check(r.smash[0] && r.smash[1] === 20 && r.smash[2] === 0 && r.smash[3] === 0 && /^abyss:/.test(r.smash[4]), `a case smashed: 20 points, no chasers, no ammo (${r.smash})`);
check(r.covered === 'wander' && r.walked === 'wander' && r.ran === 'charge', `the creatures hunt by sound: unheard under the lightning's cover, a walking step unheard from ten steps off, a running step heard (${[r.covered, r.walked, r.ran]})`);
check(r.catch[0] === 5 && r.catch[1] && r.strike[0] && r.strike[1], 'a catch costs health as any hit and throws the creature far; lightning strikes with a thunderclap and five seconds of cover');

// ---------------------------------------------------------------- the Edge
r = await page.evaluate(async () => {
  const g = window.__el.game; const T = window.__t9; const u = g.ut;
  const a = T.world(['event', 'battle', 'edge']);
  const out = {};
  const out2rim = [[0, -1], [1, 0], [0, 1], [-1, 0]][a.pathSide];
  const rim = [a.pathStart[0] + out2rim[0], a.pathStart[1] + out2rim[1]];
  const cellNow = () => [Math.round(g.playerPos[0] / 3), Math.round(g.playerPos[1] / 3)];
  const walkTo = (cell) => { const [cx, cy] = cellNow(); const d = [cell[0] - cx, cell[1] - cy]; g._utFace(Math.atan2(d[0], -d[1]), true); g.input('up'); };
  // A throw: glass over the edge whooshes; onto the path it clinks.
  T.put(a, [rim[0] * 3, rim[1] * 3]);
  const side = [-out2rim[1], out2rim[0]];
  walkTo(a.pathStart);
  T.played.length = 0;
  const off = a.path[1] && a.path[1][0] - a.pathStart[0] === side[0] && a.path[1][1] - a.pathStart[1] === side[1] ? [-side[0], -side[1]] : side;   // a side of the path's first cell that is the drop
  g._utFace(Math.atan2(off[0], -off[1]) + 0.3, true); g.input('space');     // (turned a little off: the throw still goes in the main direction)
  out.whoosh = T.played.includes('ed_glass_whoosh');
  // Along the path to the platform, then to the buzzer in its middle.
  const pts = u.points;
  for (const c of a.path.slice(1)) walkTo(c);
  out.onPath = u.place === 'world' && a.gravel.has(cellNow().join(','));
  // (Across the platform: whichever step toward the buzzer is on the gravel.)
  for (let i = 0; i < 8 && u.area === a && u.place === 'world'; i++) {
    const [cx, cy] = cellNow();
    const steps = [[cx + Math.sign(a.buzzer[0] - cx), cy], [cx, cy + Math.sign(a.buzzer[1] - cy)]].filter((c) => (c[0] !== cx || c[1] !== cy) && a.gravel.has(c.join(',')));
    if (!steps.length) break;
    walkTo(steps[0]);
  }
  out.door = [u.points - pts, u.area.kind, ['edge', 'road', 'cave'].includes(u.area.kind), u.safe >= 2.9, u.place, [...u.paid].join()];
  // Off the ledge: the fall costs nothing and sounds like no hit; the landing costs health as any hit,
  // quietly (9.0.1), and you are in the abyss below; its elevator brings you back up.
  T.put(a, [a.pathStart[0] * 3, a.pathStart[1] * 3]);
  u.safe = 0; const hp = u.hp;
  T.played.length = 0;
  walkTo([a.pathStart[0] + off[0], a.pathStart[1] + off[1]]);
  out.fall = [hp - u.hp, u.place, !!u.sub, T.played.includes('player_hit')];
  out.fallStep = T.played.filter((n) => /^ed_step_/.test(n)).length;     // (9.1.4) no footstep before the fall
  T.frames(160);
  out.below = [u.place, u.cases.filter((c) => c.below).length, u.sub && u.sub.field ? u.sub.field.creatures.length : 0];
  out.landed = [hp - u.hp, T.played.includes('ed_land'), T.played.includes('player_hit')];
  const sub = u.sub;
  // A case below: smashed as any case, for its points.
  const c0 = sub.cases[0]; const p2 = u.points;
  for (const c of sub.field.creatures) c.pos = [sub.b.x0, sub.b.y0];
  sub.field.strikeIn = 99;
  g.playerPos = [c0.pos[0], c0.pos[1] + 3]; g._utFace(0, true); T.frames(1); g.input('space');
  out.belowCase = [c0.smashed, u.points - p2];
  sub.field.smashIn = 0; sub.field.smashers = [];
  // (9.1.13, Russell, 15 December 2026) No elevator until every case below is smashed: none stands there, none
  // calls or hums, the creatures and the lightning are still about, and the double tap counts the cases.
  T.played.length = 0; const saidAt = T.said.length;
  T.frames(90);
  g.input('enter');
  out.locked = [sub.open, sub.lift, T.played.includes('elevator_arrive_1'), !!sub.hum, sub.field.creatures.length, sub.stage, T.said.slice(saidAt).map((x) => x.t).join(' ')];
  // The last case: the creatures and the lightning go, and the elevator calls, some way off.
  const c1 = sub.cases[1]; sub.field.strikeIn = 99;
  for (const c of sub.field.creatures) c.pos = [sub.b.x0, sub.b.y0];
  g.playerPos = [c1.pos[0], c1.pos[1] + 3]; g._utFace(0, true); T.frames(1); g.input('space');
  T.played.length = 0; const strikes0 = sub.field.strikes || 0; sub.field.strikeIn = 0.1; const saidAt2 = T.said.length;
  T.frames(120);
  g.input('enter');
  const dLift = sub.lift ? Math.hypot(sub.lift[0] - g.playerPos[0], sub.lift[1] - g.playerPos[1]) : -1;
  out.unlocked = [c1.smashed, sub.open, !!sub.lift, T.played.includes('elevator_arrive_1'), !!sub.hum, sub.field.creatures.length, (sub.field.strikes || 0) - strikes0, dLift >= 3 && dLift <= 30.01, T.said.slice(saidAt2).map((x) => x.t).join(' ')];
  g.playerPos = [sub.lift[0], sub.lift[1] + 3]; g._utFace(0, true); g.input('up');
  out.ride = sub.stage;
  // (9.0.1) A whole elevator ride, as long as its recording (13.6 seconds): the chime before its doors open,
  // and then the rim. (Its recording is long and may still be decoding: the ride waits for it.)
  T.played.length = 0;
  const e0 = u.elapsed; let rideS = 0; let chimeAt = null;     // (10.1.0: no clock runs on the ride, so its frames are counted)
  for (let i = 0; i < 400 && u.sub; i++) { T.frames(3); rideS = Math.max(rideS, sub.t); if (chimeAt === null && T.played.includes('elevator_arrive_2')) chimeAt = rideS; await new Promise((res) => setTimeout(res, 10)); }
  out.rideClock = u.elapsed - e0; out.rideLen = [+rideS.toFixed(1), chimeAt === null ? null : +chimeAt.toFixed(1), +(sub.len || 0).toFixed(1)];
  out.back = [u.place, u.area === a, u.sub === null, u.cases.filter((c) => c.below).length, a.gravel.has(cellNow().join(',')) || a.chasm.has(cellNow().join(','))];
  out.brief = T.areas.edge.brief(g, a);
  // (9.0.1) The door takes you on to a random part of the world: never back to a safe zone, nor to the
  // area you came to the Edge from; in a small world (a Chaos world's three or four areas), what is left.
  const doors = (kinds, from) => {
    const ae = T.world(kinds); const seen = {};
    for (let i = 0; i < 24; i++) {
      T.put(ae, [...ae.x.buzzerPos]); ae.x.cameFrom = from ? u.world.areas.find((x) => x.kind === from) : null;
      T.areas.edge._door(g, ae); seen[u.area.kind] = (seen[u.area.kind] || 0) + 1;
    }
    return Object.keys(seen).sort().join();
  };
  out.doors = [doors(['event', 'labyrinth', 'battle', 'tower', 'edge'], 'labyrinth'), doors(['event', 'island', 'edge'], 'event'), doors(['event', 'cave', 'edge'], 'event'), doors(['event', 'museum', 'edge'], 'museum')];
  // (9.0.1, Russell: the same rule for a finished drive and a cave's hole.)
  const ends = (kind, from) => {
    const ar = T.world(['event', from, 'labyrinth', kind]); const seen = {};
    for (let i = 0; i < 16; i++) {
      T.put(ar, ar.floorCells[0].map((c) => c * 3)); ar.x.cameFrom = u.world.areas.find((x) => x.kind === from);
      g._uaSetDown(ar, { onward: true, cameFrom: ar.x.cameFrom }); seen[u.area.kind] = (seen[u.area.kind] || 0) + 1;
    }
    return Object.keys(seen).sort().join();
  };
  const src = (n) => T.areas[n][n === 'road' ? '_finish' : 'subUpdate'].toString();
  out.ends = [ends('road', 'battle'), ends('cave', 'tower'), /onward: true/.test(src('road')) && /onward: true/.test(src('cave'))];
  // Walking in from an area is what the door remembers.
  const aw = T.world(['event', 'battle', 'edge']); const bt = u.world.areas.find((x) => x.kind === 'battle');
  g._uaCrossed(bt, aw);
  out.came = aw.x.cameFrom === bt;
  // (9.0.5) The path leaves the rim from the middle of a side, as in The Edge itself; on the rim the compass
  // leads round to its start, and a double tap says where it begins.
  const ae = T.world(['event', 'battle', 'edge']); const v = g.ut;
  for (const e of v.enemies) e.hp = 0;
  v.enemies.length = 0;
  const said = () => T.said.map((x) => x.t);
  const mid = [ae.x0 + 8, ae.y0 + 8];
  out.middle = (ae.pathSide % 2 === 0 ? ae.pathStart[0] === mid[0] : ae.pathStart[1] === mid[1]) && Math.abs(ae.pathDoor[0] - ae.pathStart[0]) + Math.abs(ae.pathDoor[1] - ae.pathStart[1]) === 1;
  // A rim cell on the far side from the path.
  const far = ae.floorCells.filter((c) => !ae.gravel.has(c.join(','))).sort((p, q) => (Math.abs(q[0] - ae.pathDoor[0]) + Math.abs(q[1] - ae.pathDoor[1])) - (Math.abs(p[0] - ae.pathDoor[0]) + Math.abs(p[1] - ae.pathDoor[1])))[0];
  T.put(ae, far.map((c) => c * 3)); v.lowWarned = false; v.compass.lock = 99;
  let n0 = T.said.length; g.input('compass');
  out.edgeOn = said().slice(n0).join(' ');
  out.brief = T.areas.edge.brief(g, ae);
  // Walk the compass's route round the rim to the start of the path.
  n0 = T.said.length;
  for (let i = 0; i < 80 && v.compass.on; i++) {
    const { path } = g._utRoute(); if (!path || !path.length) break;
    g.playerPos = [path[0][0] * 3, path[0][1] * 3]; T.frames(2);     // (moved directly: T.put turns the compass off)
  }
  out.startSaid = said().slice(n0).join(' ');
  out.atDoor = (() => { const p = [Math.round(g.playerPos[0] / 3), Math.round(g.playerPos[1] / 3)]; return ae.crossings.some((c) => p[0] === c.door[0] && p[1] === c.door[1]); })();     // (9.1.12: the nearest of the four starts)
  out.briefDoor = T.areas.edge.brief(g, ae);
  // From another area, the compass calls it the edge of the abyss.
  const bt2 = v.world.areas.find((x) => x.kind === 'battle');
  T.put(bt2, bt2.floorCells[Math.floor(bt2.floorCells.length / 2)].map((q) => q * 3)); v.compass.lock = 99;
  if (v.compass.on) g._utCompassOff(true);
  v.compass.lock = 0; v.compass.used = 0;
  n0 = T.said.length; g.input('compass');
  out.fromAway = said().slice(n0).join(' ');
  g._utCompassOff(true);
  return out;
});
check(r.whoosh && r.onPath, 'the Edge: glass thrown over the edge whooshes away, and the path can be walked step by step in the main directions');
check(r.door[0] === 60 && !r.door[2] && r.door[3] && r.door[4] === 'world' && /^edge:/.test(r.door[5]), `reaching the buzzer: 60 points, and the door carries you out into another part of the world, with safe seconds (${r.door})`);
check(r.fallStep === 0, `(9.1.4) a step off the Edge makes no footstep: only the fall, as in The Edge itself (${r.fallStep} footsteps)`);
check(r.fall[0] === 0 && r.fall[1] === 'fall' && !r.fall[3], `(9.0.1) the fall itself costs nothing and sounds like no hit (${r.fall})`);
check(r.landed[0] === 5 && r.landed[1] && !r.landed[2] && r.below[0] === 'below' && r.below[1] === 2 && r.below[2] >= 1, `(9.0.1) the landing costs health as any hit, with its thud and no hit sound, in the abyss below, with cases and creatures (${[r.landed, r.below]})`);
// (The ride waits at its start while its long recording decodes, as an island's does: that wait is r.rideLen[0] - r.rideLen[2].)
check(r.rideClock < 0.2 && r.rideLen[2] >= 13 && r.rideLen[0] >= r.rideLen[2] - 0.2 && r.rideLen[1] !== null && Math.abs(r.rideLen[1] - (r.rideLen[0] - r.rideLen[2]) - (0.67 * r.rideLen[2] - 0.5)) < 0.5, `(9.0.1) the elevator up is a whole ride, the length of its recording, with its chime before the doors open (ride, chime, recording: ${r.rideLen})`);
check(r.door[1] === 'battle', `(9.0.1) the door never takes you back to a safe zone: ${r.door[1]}`);
check(r.ends[0] === 'labyrinth' && r.ends[1] === 'labyrinth' && r.ends[2], `(9.0.1) a finished drive and a cave's hole follow the same rule: never a safe zone nor where you came from (${r.ends})`);
check(r.doors.join(' | ') === 'battle,tower | island | cave | museum' && r.came, `(9.0.1) the door: on to a random part of the world, never a safe zone nor where you came from; in a small world, what is left (${r.doors.join(' | ')})`);
check(r.locked[0] === false && r.locked[1] === null && !r.locked[2] && !r.locked[3] && r.locked[4] >= 1 && r.locked[5] === 'below' && /^1 of 2 glass cases\. /.test(r.locked[6]),
  `(9.1.13) below the Edge there is no elevator until every case is smashed: none stands, calls or hums, the creatures stay, and the double tap counts the cases: "${r.locked[6].slice(0, 60)}" (${r.locked.slice(0, 6)})`);
check(r.unlocked[0] && r.unlocked[1] && r.unlocked[2] && r.unlocked[3] && r.unlocked[4] && r.unlocked[5] === 0 && r.unlocked[6] === 0 && r.unlocked[7] && /^All 2 glass cases\. /.test(r.unlocked[8]),
  `(9.1.13) the last case smashed: the creatures and the lightning go, and the elevator calls and hums, some steps off: "${r.unlocked[8].slice(0, 60)}" (${r.unlocked.slice(0, 8)})`);
check(r.belowCase[0] && r.belowCase[1] === 20 && r.ride === 'ride' && r.back[0] === 'world' && r.back[1] && r.back[2] && r.back[3] === 0 && !r.back[4], `a case below scores 20; the elevator takes you back up onto the rim (${[r.belowCase, r.ride, r.back]})`);
check(r.middle, '(9.0.5) the path leaves the rim from the middle of a side, as in The Edge itself (9.1.12: one from each side; tests/web9112.mjs)');
check(/^Compass on\. The start of the path, \d+ steps?\.$/.test(r.edgeOn) && /^The path to the buzzer begins \d+ steps? (north|south|east|west)/.test(r.brief), `(9.0.5) on the rim the compass leads to the start of the path, and a double tap says where it begins: "${r.edgeOn}" / "${r.brief}"`);
check(r.atDoor && /You are at the start of the path\. Compass off\./.test(r.startSaid) && r.briefDoor === 'The path to the buzzer begins here.', `(9.0.5) following it round the rim: "${r.startSaid}" / "${r.briefDoor}"`);
check(/^Compass on\. The edge of the abyss, \d+ steps?\.$/.test(r.fromAway), `(9.0.5) from another area the compass calls it the edge of the abyss: "${r.fromAway}"`);

// ---------------------------------------------------------------- a road area
r = await page.evaluate(() => {
  const g = window.__el.game; const T = window.__t9; const u = g.ut;
  const a = T.world(['event', 'battle', 'road']); const x = a.x;
  const out = { air: a.ambience === null };
  T.stepOnto(a, x.car.pos);
  const sub = u.sub;
  out.in = [u.place, g.mode && g.mode.gestureMode ? g.mode.gestureMode(g) : null, sub.len >= 480 && sub.len <= 720];
  sub.things = []; sub.spawnAt = 1e9;
  g.input('accel_on'); T.frames(100);     // (9.0.10) past Driving's three seconds of grace
  out.speed = sub.speed > 20;
  // A car your way, ahead in your lane: the attack shoots it, with your own ammo.
  const ammo = u.ammo; const pts = u.points;
  sub.things.push({ n: 99, oncoming: false, lane: sub.lane, pos: sub.dist + 60, speed: 0, trackScale: 9, trackTimer: 9, voice: null });
  g.input('space');
  out.shot = [u.ammo - ammo, u.points - pts, sub.things.length];
  // A crash costs health and stops you dead.
  const hp = u.hp;
  sub.things.push({ n: 100, oncoming: true, lane: sub.lane, pos: sub.dist + 2, speed: 0, trackScale: 9, trackTimer: 9, voice: null });
  T.frames(2);
  out.crash = [hp - u.hp, sub.speed < 5];
  g.input('accel_on'); T.frames(30); g.input('left'); g.input('left'); g.input('left');
  out.lanes = sub.lane === 0;
  // To the end of the road: 30 points, and another part of the world.
  const p2 = u.points;
  for (let i = 0; i < 4000 && u.sub; i++) T.frames(1);
  out.end = [u.points - p2, u.place, u.area.kind, ['edge', 'road', 'cave'].includes(u.area.kind), u.safe > 2];
  // A second drive in the same world pays nothing.
  T.stepOnto(a, x.car.pos);
  const p3 = u.points; u.sub.things = []; u.sub.spawnAt = 1e9; g.input('accel_on');
  for (let i = 0; i < 4000 && u.sub; i++) T.frames(1);
  out.again = u.points - p3;
  return out;
});
check(r.air && r.in[0] === 'drive' && r.in[1] === 'drive' && r.in[2] && r.speed && r.lanes, `a road area: step up to the parked car and you drive, with Driving's own controls, (10.1.0) one stretch of 480 to 720 metres (${r.in})`);
check(r.shot.join() === '-1,10,0' && r.crash[0] === 5 && r.crash[1], `a car shot costs one of your shots and scores 10; a crash costs health as any hit and stops you (${[r.shot, r.crash]})`);
check(r.end[0] === 30 && r.end[1] === 'world' && !r.end[3] && r.end[4] && r.again === 0, `the finished drive scores 30, once a world, and the road ends in another part of the world (${r.end}; again ${r.again})`);

// ---------------------------------------------------------------- a cave mouth
r = await page.evaluate(() => {
  const g = window.__el.game; const T = window.__t9; const u = g.ut;
  u.elapsed = 0;      // (10.0.19: the easy stretch is a minute and a half; the test has played longer)
  const a = T.world(['event', 'battle', 'cave']); const x = a.x;
  const out = { air: a.ambience };
  T.stepOnto(a, x.car.pos);
  const sub = u.sub;
  out.in = [u.place, sub.turns, sub.bombs.length, g._utCanTurn()];
  const far = Math.hypot(sub.hole[0] - sub.start[0], sub.hole[1] - sub.start[1]);
  out.far = far >= 30 && far <= 55;
  // A bomb, head on: health, and back where you entered.
  sub.bombs = [{ pos: [sub.start[0], sub.start[1] - 9], tick: 0, tock: false }];
  sub.hole = [sub.start[0], sub.b.y1 - 6];
  g._utFace(0, true); u.safe = 0; const hp = u.hp;
  g.input('accel_on');
  for (let i = 0; i < 300 && sub.hold <= 0 && sub.bombs.length; i++) T.frames(1);
  out.boom = [hp - u.hp, sub.bombs.length];
  T.frames(60);
  out.backAtStart = Math.hypot(g.playerPos[0] - sub.start[0], g.playerPos[1] - sub.start[1]) < 6;
  // To the hole: 60 points, and another part of the world.
  const pts = u.points;
  for (let i = 0; i < 3000 && u.sub; i++) { T.faceTo(sub.hole); g.input('accel_on'); T.frames(1); }
  out.hole = [u.points - pts, u.place, ['edge', 'road', 'cave'].includes(u.area.kind), [...u.paid].join()];
  return out;
});
check(r.air === 'vc_air' && r.in[0] === 'cave' && r.in[1] === true && r.in[2] === 1 && r.in[3] && r.far, `a cave mouth: into the car and into the cave, which turns with you; (10.1.0) one bomb early in a run, the hole 30 to 55 units off (${r.in})`);
check(r.boom[0] === 5 && r.boom[1] === 0 && r.backAtStart, `a bomb driven into head on costs health as any hit and sends you back to where you entered (${r.boom})`);
check(r.hole[0] === 60 && r.hole[1] === 'world' && !r.hole[2] && /^cave:/.test(r.hole[3]), `the hole: 60 points, and you land in another area (${r.hole})`);

// (9.0.9, Russell, 10 December 2026) Facing within 15 degrees of the hole, the car turns quietly toward it.
r = await page.evaluate(() => {
  const g = window.__el.game; const T = window.__t9; const u = g.ut;
  const out = {};
  const into = (deg) => {
    const a = T.world(['event', 'battle', 'cave']); T.stepOnto(a, a.x.car.pos); const sub = u.sub;
    sub.bombs = []; const ang = deg * Math.PI / 180;
    sub.hole = [sub.start[0] + Math.sin(ang) * 50, sub.start[1] - Math.cos(ang) * 50];
    sub.b = { x0: sub.start[0] - 90, x1: sub.start[0] + 90, y0: sub.start[1] - 90, y1: sub.start[1] + 90 };
    g._utFace(0, true); u.safe = 0;
    return sub;
  };
  let sub = into(14); let turned = false;
  g.input('accel_on');
  for (let i = 0; i < 900 && u.sub === sub && sub.drop <= 0; i++) { T.frames(1); if (u.face > 0.1 && u.face < 0.3) turned = true; }
  g.input('accel_off');
  out.aimed = [u.sub !== sub || sub.drop > 0, turned];
  T.frames(200);
  sub = into(25);
  g.input('accel_on'); T.frames(90); g.input('accel_off');
  out.wide = [u.face, Math.abs(g.playerPos[0] - sub.start[0]) < 1e-6];
  return out;
});
check(r.aimed[0] && r.aimed[1], `(9.0.9) facing 14 degrees off the hole, the car turns toward it and drops in (${r.aimed})`);
check(r.wide[0] === 0 && r.wide[1], `(9.0.9) facing 25 degrees off, the car drives straight on (${r.wide})`);

// ---------------------------------------------------------------- a water park
r = await page.evaluate(() => {
  const g = window.__el.game; const T = window.__t9; const u = g.ut;
  const out = { seen: {}, bad: [], hp: 0 };
  for (let round = 0; round < 60 && Object.keys(out.seen).length < 6; round++) {
    const a = T.world(['event', 'battle', 'park']); const x = a.x;
    const n = x.atts.filter((o) => !o.hidden).length;
    if (n < 1 || n > 2) out.bad.push('attractions ' + n);
    const hp = u.hp;
    for (const at of x.atts.filter((o) => !o.hidden)) {
      if (out.seen[at.kind]) continue;
      const pts = u.points;
      if (at.kind === 'bucket') {
        // Caught under the dump: the whistle, set back, nothing lost.
        T.put(a, at.pos); at.stage = 'fill'; at.t = 5.99; at.bells = 3; T.frames(2);
        const back = Math.hypot(g.playerPos[0] - at.pos[0], g.playerPos[1] - at.pos[1]);
        // Under it for a second between dumps: the token.
        at.stage = 'fill'; at.t = 0; at.under = 0; T.put(a, at.pos); T.frames(40);
        out.seen.bucket = [back > 8, at.done, u.points - pts];
      } else if (at.kind === 'wave') {
        // A step as the wave breaks carries you back; reaching the far side is the token.
        const mid = [(at.pos[0] + at.far[0]) / 2, (at.pos[1] + at.far[1]) / 2];
        T.put(a, mid); at.stepAt = performance.now() / 1000; at.t = 0; at.breakIn = 0.01; T.frames(1);
        const carried = Math.hypot(g.playerPos[0] - mid[0], g.playerPos[1] - mid[1]);
        T.put(a, at.far); T.frames(1);
        out.seen.wave = [carried > 6, at.done, u.points - pts];
      } else if (at.kind === 'dive') {
        T.stepOnto(a, at.pos);
        const place = u.place; T.frames(13);     // (11.5.0: the board bounces first)
        u.sub.breath = 0.01; T.frames(1);
        const whistled = u.place === 'world' && !at.done;
        T.stepOnto(a, at.pos); T.frames(13);
        // (One stroke short of the token, on the side the board is on, so the stroke is inside the pool.)
        { const s = u.sub; const d = Math.hypot(s.from[0] - s.token[0], s.from[1] - s.token[1]) || 1; g.playerPos = [s.token[0] + (s.from[0] - s.token[0]) / d * 3, s.token[1] + (s.from[1] - s.token[1]) / d * 3]; T.faceTo(s.token); g.input('up'); }
        out.seen.dive = [place === 'dive', whistled, at.done, u.points - pts, u.place];
      } else if (at.kind === 'duck') {
        T.stepOnto(a, at.pos);
        const started = !!at.round; const ammo = u.ammo;
        // A duck that reaches you: the whistle.
        T.frames(60); if (at.round && at.round.ducks[0]) { at.round.ducks[0].d = 1; T.frames(1); }
        const whistled = !at.round;
        T.stepOnto(a, at.pos);
        for (let i = 0; i < 4000 && at.round; i++) { T.frames(1); const d = at.round && at.round.ducks.find((o) => o.pos); if (d) { g._utFace(d.ang, true); at.round.reload = 0; g.input('space'); } }
        out.seen.duck = [started, whistled, at.done, u.points - pts, u.ammo - ammo];
      } else if (at.kind === 'coaster') {
        // (9.1.28) Aboard: the first curve missed (the whistle, and the ride goes on), the others leaned into.
        T.stepOnto(a, at.pos);
        const place = u.place; const turns = g._turnsNow ? g._utCanTurn() : null; T.played.length = 0; let curves = 0;
        for (let i = 0; i < 3000 && u.sub; i++) {
          T.frames(1);
          const c = u.sub && u.sub.c.curve;
          if (c && !c.lean && c.t > 0.6 && u.sub.c.i > 0) { g.input(c.side < 0 ? 'left' : 'right'); curves += 1; }
        }
        out.seen.coaster = [place === 'coaster', turns === false, curves, T.played.filter((n) => n === 'wp_whistle').length / 2, T.played.filter((n) => /wp_coaster_curve/.test(n)).length / 2, at.done, u.points - pts, u.place];
      } else if (at.kind === 'slide') {
        T.stepOnto(a, at.pos);
        const place = u.place;
        T.frames(220);
        const first = u.points - pts;
        T.put(a, [at.pos[0], at.pos[1] + 3], 0); g.input('up'); T.frames(220);
        out.seen.slide = [place === 'slide', at.done, first, u.points - pts];
      }
    }
    out.hp += hp - u.hp;
    const ammo = u.ammo; T.put(a, a.centre); g.input('space'); if (u.ammo !== ammo) out.bad.push('the laser fired in a park');
  }
  return out;
});
check(Object.keys(r.seen).length === 6 && r.bad.length === 0 && r.hp === 0, `a water park: (10.1.0) one or two attractions, all six kinds met; a mistake never costs health; the laser does not fire there` + (r.bad.length ? ': ' + r.bad.join('; ') : ''));
check(r.seen.bucket && r.seen.bucket.join() === 'true,true,15', `the tipping bucket: under the dump is the whistle and a set-back; a second under it between dumps is 15 points (${r.seen.bucket})`);
check(r.seen.coaster && r.seen.coaster.join() === 'true,true,3,1,4,true,15,world', `(9.1.28) the roller coaster: four curves; one missed is the whistle and the ride goes on; 15 points at the end (${r.seen.coaster})`);
check(r.seen.wave && r.seen.wave.join() === 'true,true,15', `the wave pool: a step as the wave breaks carries you back; the far side is 15 points (${r.seen.wave})`);
check(r.seen.dive && r.seen.dive.join() === 'true,true,true,15,world', `the diving pool: out of breath is the whistle; the token is 15 points (${r.seen.dive})`);
check(r.seen.duck && r.seen.duck.join() === 'true,true,true,15,0', `the duck stand: a duck that reaches you is the whistle; every duck shot is 15 points, and its shots are free (${r.seen.duck})`);
check(r.seen.slide && r.seen.slide.join() === 'true,true,15,15', `the water slide: the first ride is 15 points, and a second in the same world pays nothing (${r.seen.slide})`);

// ---------------------------------------------------------------- a cursed park
r = await page.evaluate(async () => {
  const g = window.__el.game; const T = window.__t9; const u = g.ut; const C = T.areas.cursed;
  const a = T.world(['event', 'labyrinth', 'cursed']); const x = a.x;
  const out = { air: a.ambience === null, doors: a.borders.every((b) => b.type === 'door') };
  // (9.0.1) The Cursed Park's echo: its hall, and its sounds sent into it.
  const bus = g.audio.areaBuses.get(a.id);
  out.echo = [a.room, !!(bus && bus.conv), (await import('./js/modes/ultimate/areas/cursed.js')).CURSED_SEND];
  u.ammo = 20;
  T.frames(40);
  out.hunting = x.rides.length;
  const kills = [];
  for (let i = 0; i < 3; i++) {
    for (let k = 0; k < 600 && !x.rides.length; k++) { u.safe = 9; T.frames(1); }
    const ride = x.rides[0]; const ammo = u.ammo; const pts = u.points; const wp = u.worldPoints;
    ride.pos = [g.playerPos[0], g.playerPos[1] - 20];
    g._utFace(0, true); T.played.length = 0; g.input('space');
    kills.push([u.ammo - ammo, u.points - pts, u.worldPoints - wp, x.rides.includes(ride), T.played.includes('laser') && !T.played.includes('cp_crackle')]);     // (9.0.11: your laser, not the pistol)
  }
  out.kills = kills;
  // A ride's hit costs health; leave the park and they sleep.
  for (let k = 0; k < 600 && !x.rides.length; k++) { u.safe = 9; T.frames(1); }
  u.safe = 0; u.hitCooldown = 0; const hp = u.hp;
  const ride = x.rides[0]; ride.kind = 'duck'; ride.pos = [g.playerPos[0] + 0.5, g.playerPos[1]];
  T.frames(2);
  out.hit = hp - u.hp; out.costs = g._utDamage();     // (a hit costs 5 at first, and more as the run goes on: whatever it is now)
  C.left(g, a);
  out.asleep = x.rides.length === 0;
  // (9.0.5) The slide reaches where you stood just as its sound reaches the bottom, three seconds into its
  // rush: standing still you are caught then, not before; a step aside two seconds in is still in time.
  const slideRun = (stepAt) => {
    x.rides.length = 0; T.frames(1);
    for (let k = 0; k < 600 && !x.rides.length; k++) { u.safe = 9; T.frames(1); }
    const sl = x.rides[0]; sl.kind = 'slide'; sl.stage = 'come'; sl.t = 0;
    sl.pos = [g.playerPos[0], g.playerPos[1] - 14];
    u.safe = 0; u.hitCooldown = 0; const hp0 = u.hp; const p0 = [...g.playerPos];
    let rushAt = null; let hitAt = null; let t = 0;
    for (let k = 0; k < 200 && hitAt === null; k++) {
      T.frames(1); t += 1 / 30;
      if (rushAt === null && sl.stage === 'rush') rushAt = t;
      if (rushAt !== null && stepAt !== null && t - rushAt >= stepAt && g.playerPos[0] === p0[0]) g.playerPos = [p0[0] + 3, p0[1]];
      if (u.hp < hp0) hitAt = t;
      if (rushAt !== null && t - rushAt > 3.5) break;
      u.hitCooldown = 0; u.safe = 0;
    }
    g.playerPos = p0;
    return [rushAt === null ? -1 : +(hitAt === null ? -1 : hitAt - rushAt).toFixed(2)];
  };
  // (9.1.28) The roller coaster: it circles you, falls quiet, and a second later charges through where you stood.
  const coasterRun = (aside) => {
    x.rides.length = 0; T.frames(1);
    for (let k = 0; k < 600 && !x.rides.length; k++) { u.safe = 9; T.frames(1); }
    const ro = x.rides[0]; ro.kind = 'coaster'; ro.stage = 'come'; ro.t = 0; ro.pos = [g.playerPos[0], g.playerPos[1] - 18];
    const hp0 = u.hp; const p0 = [...g.playerPos]; let quietAt = null; let hitAt = null; let t = 0; let passed = false; T.played.length = 0;
    for (let k = 0; k < 500; k++) {
      u.hitCooldown = 0; u.safe = 0; x.wakeIn = []; T.frames(1); t += 1 / 30;
      if (quietAt === null && ro.stage === 'quiet') { quietAt = t; if (aside) { const d = Math.hypot(ro.pos[0] - p0[0], ro.pos[1] - p0[1]); g.playerPos = [p0[0] - (ro.pos[1] - p0[1]) / d * aside, p0[1] + (ro.pos[0] - p0[0]) / d * aside]; } }
      if (hitAt === null && u.hp < hp0) hitAt = t;
      if (quietAt !== null && ro.stage === 'come') { passed = true; break; }
    }
    g.playerPos = p0;
    return [quietAt !== null && quietAt > 4, +(hitAt === null ? -1 : hitAt - quietAt).toFixed(2), passed, T.played.filter((n) => /wp_coaster_curve/.test(n)).length / 2];     // (T.played has each sound twice: _utPlay and the engine)
  };
  out.coaster = [coasterRun(0), coasterRun(3), coasterRun(6)];
  out.slideStill = slideRun(null);
  out.slideAside = slideRun(2.0);
  return out;
});
check(r.air && r.doors && r.hunting === 1, `a cursed park: no air at all, walled with doorways, one ride hunting early in a run (${r.hunting})`);
check(r.echo[0] === 'hall' && r.echo[1] && r.echo[2] === 0.4, `(9.0.1) a cursed park has The Cursed Park's echo: its hall, with the sounds sent into it as there (${r.echo})`);
check(r.kills.every((k) => k.join() === '-1,15,15,false,true'), `a ride destroyed: one of your shots, your laser (9.0.11), 15 points every time, counted as fighting (${JSON.stringify(r.kills)})`);
check(r.hit === r.costs && r.hit >= 5 && r.asleep, `a ride's hit costs health as any hit; leave the park and the rides sleep (${r.hit} of ${r.costs}, ${r.asleep})`);
check(r.coaster[0][0] && r.coaster[0][1] > 1.8 && r.coaster[0][1] < 2.7 && r.coaster[0][2] && r.coaster[0][3] === 1 && r.coaster[1][1] > 0 && r.coaster[2][1] === -1 && r.coaster[2][2], `(9.1.28) a cursed park's roller coaster: standing still or one step aside you are caught, about two seconds after its chain stops; two steps aside is safe (${JSON.stringify(r.coaster)})`);
check(r.slideStill[0] > 2.8 && r.slideStill[0] < 3.2 && r.slideAside[0] === -1, `(9.0.5) a cursed park's slide catches you as its sound reaches the bottom, about three seconds in; a step aside two seconds in is in time (${r.slideStill}, ${r.slideAside})`);

// ---------------------------------------------------------------- a world that ends in the middle of something
r = await page.evaluate(() => {
  const g = window.__el.game; const T = window.__t9; const u = g.ut;
  const a = T.world(['event', 'battle', 'road']);
  T.stepOnto(a, a.x.car.pos);
  g.input('accel_on'); T.frames(30);
  const pts = u.points; const worldNo = u.worldNo;
  g.utKinds = null;
  u.waited = 30; u.worldTime = 0.01; T.frames(2);     // (10.1.0: it has waited for the drive as long as it will)
  return { newWorld: u.worldNo === worldNo + 1, place: u.place, sub: u.sub, kept: u.points === pts, paid: u.paid.size, gesture: g.mode.gestureMode(g) };
});
check(r.newWorld && r.place === 'world' && r.sub === null && r.kept && r.paid === 0 && r.gesture === null, 'a world that regenerates in the middle of a drive simply ends: a new world, on foot, your points kept, and everything pays afresh');

// ---------------------------------------------------------------- the safe zone's character: the clocks wait
r = await page.evaluate(() => {
  const g = window.__el.game; const T = window.__t9; const u = g.ut;
  let a = null;
  for (let i = 0; i < 30 && !(a && a.who); i++) a = T.world(['battle', 'battle', 'event']);
  const w = a.who;
  T.put(a, [w.pos[0] + 3, w.pos[1]]);
  w.state = 'telling'; w.until = 5; w.voice = null;
  const e0 = u.elapsed; const t0 = u.worldTime; T.frames(10);
  const held = [u.elapsed - e0, t0 - u.worldTime, u.hush];
  T.put(a, [w.pos[0] + 12, w.pos[1]]);
  const e1 = u.elapsed; T.frames(10);
  const away = [+(u.elapsed - e1).toFixed(2), u.hush];
  T.put(a, [w.pos[0] + 6, w.pos[1]]);
  const e2 = u.elapsed; T.frames(3);
  const back = u.elapsed - e2;
  w.state = 'greet'; w.until = 5;
  const e3 = u.elapsed; T.frames(3);
  return { held, away, back, greeting: +(u.elapsed - e3).toFixed(2) };
});
check(r.held.join() === '0,0,true' && r.away[0] > 0.3 && r.away[1] === false && r.back === 0 && r.greeting > 0.05, `the clocks wait only while a character tells the story line and you are within three steps; a greeting never holds them (${JSON.stringify(r)})`);

// ---------------------------------------------------------------- help
r = await page.evaluate(async () => {
  const { HELP_RAW: HELP } = await import('./js/game.js');
  const section = HELP.find(([n]) => n === 'World Survival Mode')[1];
  const text = (t) => (section.find((x) => x.title === t) || { desc: '' }).desc;
  const chaos = HELP.find(([n]) => n === 'Chaos Mode')[1].find((x) => x.title === 'Chaos Worlds').desc;
  return {
    titles: section.map((x) => x.title),
    mode: /fifteen minutes/.test(text('World Survival Mode')) && /fourteen kinds/.test(text('World Survival Mode')),
    world: /four and six/.test(text('World Survival The World')) && /never in danger/.test(text('World Survival The World')),
    clocks: /the clocks wait/.test(text('World Survival Safe Zone Characters')),
    slides: /only in water parks\./.test(text('World Survival Water Parks')),
    once: /once in each world/.test(text('World Survival Points and the Multiplier')),
    chaos: /four to six areas/.test(chaos) && /no multiplier/.test(chaos) && !/fifteen seconds for the first ride/.test(chaos),
  };
});
check(['World Survival Road Areas', 'World Survival Cave Mouths', 'World Survival Abyss Areas', 'World Survival The Edge', 'World Survival Museums', 'World Survival Cursed Parks', 'World Survival Toy Rooms', 'World Survival Voice Areas', 'World Survival Water Parks'].every((t) => r.titles.includes(t)), 'the help has a topic for each new kind of area');
check(r.mode && r.world && r.clocks && r.slides && r.once && r.chaos, `the help says the new rules: fifteen minutes, fourteen kinds, four to six areas, the clocks waiting for a story, slides only in water parks, once in each world, and the Chaos Worlds topic (${JSON.stringify(r)})`);

// ---------------------------------------------------------------- the compass in every new kind of area
r = await page.evaluate(() => {
  const g = window.__el.game; const T = window.__t9;
  const out = { bad: [], near: {} };
  const others = { road: 'museum', cave: 'abyss', abyss: 'toys', edge: 'voice', museum: 'park', park: 'cursed', cursed: 'road', toys: 'cave', voice: 'edge' };
  for (const k of T.kinds.NEW_KINDS) {
    const a = T.world(['event', 'battle', others[k], k]); const u = g.ut; const am = T.areas[k];
    const spots = [[...g.playerPos]];
    for (const t of (am.nearby ? am.nearby(g, a) : [])) {
      const c = [Math.round(t.pos[0] / 3), Math.round(t.pos[1] / 3)];
      spots.push([c[0] * 3, c[1] * 3]);
      const side = a.floorCells.filter((f) => Math.abs(f[0] - c[0]) + Math.abs(f[1] - c[1]) === 2)[0];
      if (side) spots.push([side[0] * 3, side[1] * 3]);
    }
    let named = false; let nearSaid = false;
    for (const pos of spots.slice(0, 5)) {
      for (let d = 0; d < 4; d++) {
        T.put(a, pos, d * Math.PI / 2); u.safe = 9; u.compass.on = false; u.compass.lock = 0; u.compass.used = 0;
        const n0 = T.said.length;
        g.input('compass'); g.input('enter'); g.input('compass'); g.input('enter');
        const said = T.said.slice(n0).map((x) => x.t).join(' ');
        if (said.includes(`You are ${T.kinds.KIND_NAMES[k][1]}.`)) named = true;
        if (/Nearby: /.test(said)) { nearSaid = true; out.near[k] = (said.match(/Nearby: [^.]*\./) || [''])[0]; }
        if (g.state !== 'ultimate' || !g.ut) { out.bad.push(k + ': the run ended'); return out; }
      }
    }
    if (!named) out.bad.push(k + ': not named');
    if (am.nearby && am.nearby(g, a).length && !nearSaid) out.bad.push(k + ': nothing nearby named');
  }
  // In a place of its own (a drive, a cave, a fall) there is no compass.
  const a = T.world(['event', 'battle', 'road']); const n0 = T.said.length;
  T.stepOnto(a, a.x.car.pos); T.frames(5);
  out.sub = g.ut.sub ? g.ut.sub.place : null;
  g.input('compass'); out.subSaid = T.said.slice(n0).map((x) => x.t).join(' ');
  return out;
});
check(r.bad.length === 0, 'the compass names every new kind of area and what is near in it' + (r.bad.length ? ': ' + r.bad.join('; ') : `: ${JSON.stringify(r.near).slice(0, 400)}`));
check(r.sub && /Compass not available here\./.test(r.subSaid), `no compass in a place of an area's own (a drive): "${r.subSaid}"`);

// ---------------------------------------------------------------- 9.0.4: the compass and the report lead to unfinished areas
r = await page.evaluate(() => {
  const g = window.__el.game; const T = window.__t9; const out = {};
  const said = () => T.said.map((x) => x.t);
  const a = T.world(['event', 'museum', 'road', 'abyss', 'battle']); const u = g.ut;
  for (const e of u.enemies) e.hp = 0;
  u.enemies.length = 0;
  const kindOf = (k) => u.world.areas.find((x) => x.kind === k);
  // From a battle area: the compass and the report name the nearest unfinished area, by the walking route.
  T.put(a, a.floorCells[Math.floor(a.floorCells.length / 2)].map((c) => c * 3)); u.lowWarned = false; u.compass.lock = 0; u.compass.used = 0;
  let n0 = T.said.length;
  g.input('compass');
  const on = said().slice(n0).join(' ');
  out.on = [on, u.compass.goalArea ? u.compass.goalArea.kind : null];
  g._utCompassOff(true);
  n0 = T.said.length; g._utReport(); out.report = said().slice(n0).join(' ');
  // Low health: the safe zone; health lifted: the areas again.
  u.lowWarned = true; out.low = g._utRouteTarget().name; u.lowWarned = false;
  // Each kind's main goal: road (the drive), abyss (every case), museum (the soul).
  const fin = (k) => T.areas[k].finished(g, kindOf(k));
  out.before = ['road', 'abyss', 'museum'].map(fin);
  u.paid.add(`road:${kindOf('road').id}:drive`);
  for (const c of kindOf('abyss').x.cases) c.smashed = true;
  out.mid = [fin('road'), fin('abyss'), fin('museum'), g._utRouteTarget().name];
  u.paid.add(`museum:${kindOf('museum').id}:soul`);
  out.done = [fin('museum'), g._utRouteTarget().name];
  n0 = T.said.length; g._utReport(); out.reportDone = said().slice(n0).join(' ');
  // The other kinds' main goals.
  const b = T.world(['event', 'edge', 'park', 'toys', 'voice']);
  const k2 = (k) => g.ut.world.areas.find((x) => x.kind === k);
  const f2 = (k) => T.areas[k].finished(g, k2(k));
  out.others0 = ['edge', 'park', 'toys', 'voice'].map(f2);
  g.ut.paid.add(`edge:${k2('edge').id}`); for (const o of k2('park').x.atts) o.done = true; for (const x of k2('toys').x.boxes) x.solved = true; k2('voice').x.silent = true;
  out.others1 = ['edge', 'park', 'toys', 'voice'].map(f2);
  const c = T.world(['event', 'cave', 'cursed']);
  const k3 = (k) => g.ut.world.areas.find((x) => x.kind === k);
  out.cc0 = [T.areas.cave.finished(g, k3('cave')), T.areas.cursed.finished(g, k3('cursed'))];
  g.ut.paid.add(`cave:${k3('cave').id}`); k3('cursed').x.downed = 1;
  out.cc1 = [T.areas.cave.finished(g, k3('cave')), T.areas.cursed.finished(g, k3('cursed'))];
  // Arriving: "You are in a museum. Compass off."
  const d = T.world(['event', 'battle', 'museum']); const v = g.ut;
  for (const e of v.enemies) e.hp = 0;
  v.enemies.length = 0;
  const bt = v.world.areas.find((x) => x.kind === 'battle');
  T.put(bt, bt.floorCells[Math.floor(bt.floorCells.length / 2)].map((q) => q * 3)); v.lowWarned = false; v.compass.lock = 99;
  g.input('compass');
  out.goal = v.compass.goalArea ? v.compass.goalArea.kind : null;
  n0 = T.said.length;
  const mu = d; T.put(mu, mu.floorCells[Math.floor(mu.floorCells.length / 2)].map((q) => q * 3));
  T.frames(3);
  out.arrived = [said().slice(n0).join(' '), v.compass.on];
  return out;
});
check(/^Compass on\. (A museum|A road area|An abyss), \d+ steps?\./.test(r.on[0]) && ['museum', 'road', 'abyss'].includes(r.on[1]), `(9.0.4) the compass leads to the nearest area from another mode not yet finished: "${r.on[0]}"`);
check(/ Nearest: (a museum|a road area|an abyss), \d+ steps?\. Facing /.test(r.report), `(9.0.4) the report names the nearest unfinished area: "${r.report}"`);
check(r.low === 'the safe zone', `(9.0.4) with your health low the compass leads to a safe zone: ${r.low}`);
check(r.before.join() === 'false,false,false' && r.mid.join() === 'true,true,false,a museum' && r.done.join() === 'true,the safe zone' && !/Nearest:/.test(r.reportDone), `(9.0.4) an area is finished when its main goal is done; when all are, the compass leads to a safe zone and the report names none (${[r.before, r.mid, r.done]})`);
check(r.others0.join() === 'false,false,false,false' && r.others1.join() === 'true,true,true,true' && r.cc0.join() === 'false,false' && r.cc1.join() === 'true,true', `(9.0.4) the Edge's buzzer, every attraction, every toy box, the third find, the cave's hole and one ride destroyed finish their areas (${[r.others0, r.others1, r.cc0, r.cc1]})`);
check(r.goal === 'museum' && r.arrived[0] === 'You are in a museum. Compass off.' && r.arrived[1] === false, `(9.0.4) arriving: "${r.arrived[0]}"`);

// ---------------------------------------------------------------- a Chaos world
r = await page.evaluate(async () => {
  const g = window.__el.game;
  g.utKinds = null;
  g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu();
  g._chaosPickNext = () => 'ultimate';
  g.menuIndex = g._menuGoto('chaos'); g.input('enter');
  for (let i = 0; i < 90 && !(g.ut && g.ut.chaos); i++) g.frame(1 / 30);
  const out = { sizes: {}, lens: [], starts: {}, kinds: new Set(), bad: [] };
  for (let i = 0; i < 30; i++) {
    const u = g.ut;
    if (!u || !u.chaos) { out.bad.push('no world stage'); break; }
    if (i) { g._utStopWorld(); g._utNewWorld(true); }
    g.timeLeft = 9999; g.towerHp = 100;
    out.sizes[u.world.areas.length] = (out.sizes[u.world.areas.length] || 0) + 1;
    out.lens.push(u.worldLen);
    out.starts[u.area.kind] = 1;
    for (const a of u.world.areas) out.kinds.add(a.kind);
    u.worlds = 3;
    if (g._utMultiplier() !== 1) out.bad.push('a multiplier in a Chaos world');
    if (i === 0) {
      const t0 = g.timeLeft; const p0 = g.chaosPoints || 0;
      const was = u.area; u.area = { kind: 'toys', id: 99, borders: [] };
      g._uaPay('test:1', 20); g._uaPay('test:1', 20);
      u.area = was;
      out.pay = [(g.chaosPoints || 0) - p0, +(g.timeLeft - t0).toFixed(1)];
    }
  }
  out.kinds = out.kinds.size;
  return out;
});
check(r.bad.length === 0 && Object.keys(r.sizes).every((n) => n >= 4 && n <= 6) && Object.keys(r.starts).join() === 'event', `(10.1.0) a Chaos world is four to six areas and begins in its safe zone (${JSON.stringify(r.sizes)})` + (r.bad.length ? ': ' + r.bad.join('; ') : ''));
check(r.lens.every((s) => s >= 30 && s <= 60) && r.kinds >= 12, `(10.1.0) Chaos's worlds last thirty seconds to a minute, of any kind of area (${r.kinds} kinds met in thirty)`);
check(r.pay && r.pay[0] === 20 && r.pay[1] === 0, `no multiplier in a Chaos world, and a new area's reward gives its points once a world, and no time (10.0.0) (${r.pay})`);

// (EL_CAPTURE=file: the lines said in this run are added to that file, as tools/voice/capture.mjs writes them,
// for tools/voice/catalog.mjs to record. Used in Claude's workspace.)
if (process.env.EL_CAPTURE) {
  const fs = await import('node:fs');
  const out = process.env.EL_CAPTURE; const lines = new Map();
  if (fs.existsSync(out)) for (const l of JSON.parse(fs.readFileSync(out, 'utf8'))) lines.set(l.text, { n: l.n, where: l.where });
  const got = await page.evaluate(() => window.__t9.said);
  let fresh = 0;
  for (const { t, where } of got) { const have = lines.get(t); if (have) have.n += 1; else { lines.set(t, { n: 1, where: `9.0.0 script (${where})` }); fresh += 1; } }
  fs.writeFileSync(out, JSON.stringify([...lines].map(([t, v]) => ({ text: t, n: v.n, where: v.where })), null, 1));
  console.log(`captured ${got.length} lines said, ${fresh} of them new, in ${out}`);
}

check(errors.length === 0, 'no errors in the page' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
await browser.close();
process.exit(failures ? 1 : 0);
