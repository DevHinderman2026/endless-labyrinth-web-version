// Web 9.1.32 (Russell, 20 December 2026): every Chaos Mode reward as he chose it, time credits of 15, 25 and 45
// seconds on any kind of Chaos level, never gone until taken or the level is left, and Chaos's worlds the same as
// Ultimate Mode's. Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/web9132.mjs http://localhost:8790


import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8790';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 300000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
await page.evaluate(() => {
  const g = window.__el.game; const a = window.__el.audio;
  const t = window.__t = { said: [], played: [] };
  const play = a.play.bind(a); a.play = (n, o) => { t.played.push(n); return play(n, o); };
  const speak = g.tts.speak.bind(g.tts); g.tts.speak = (x, o) => { if (x) t.said.push(x); return speak(x, o); };
  t.frames = async (s, dt = 1 / 30) => { for (let i = 0; i < Math.round(s / dt); i++) { g.frame(dt); if (i % 15 === 0) await new Promise((r) => setTimeout(r, 1)); } };
  t.menu = () => { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); };
  // A Chaos run, at a level of this kind; `credit`: whether it has a time credit.
  t.level = async (kind, credit) => {
    t.menu(); g.startChaos(); await t.frames(0.1);
    g.chaosPreview = null; g._chaosClearEverything(); g._chaosCreditHere = () => credit;
    g.timeLeft = 1000; g.chaosNext = kind; g._setupChaosLevel(); g.timeLeft = 1000; g.towerHp = 1e6;
  };
});

// ---------------------------------------------------------------- what each reward gives
let r = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  const C = await import('./js/modes/chaos-credits.js'); const K = await import('./js/modes/chaos.js');
  const P = (await import('./js/modes/ultimate/areas/common.js')).PAY; const U = await import('./js/modes/ultimate.js');
  const ab = await import('./js/modes/abyss.js'); const ed = await import('./js/modes/edge.js'); const pk = await import('./js/modes/park.js');
  const mu = await import('./js/modes/museum.js'); const vc = await import('./js/modes/volcanic.js'); const cp = await import('./js/modes/cursedpark.js');
  out.levels = [pk.PK_CHAOS_TOKEN, ed.ED_CHAOS_DONE_TIME, ed.ED_CHAOS_DONE_AFTER_FALL, mu.MU_CHAOS_DONE_TIME, ab.AB_CHAOS_REWARDS[0][0], cp.CP_CHAOS_TIME, cp.CP_CHAOS_HIT_TIME, vc.holeBonusFor(3, true)].join();
  out.kills = JSON.stringify(K.CHAOS_KILL_SECONDS);
  out.chest = [K.CHAOS_CHEST_TIME, K.CHAOS_CHEST_HEALTH, K.CHAOS_CHEST_POINTS, K.CHAOS_HEALTH_LEVEL].join();
  out.pay = Object.entries(P).map(([k, v]) => `${k}:${v[1]}`).join(' ');
  out.world = [U.CHAOS_KILL_TIME.chaser, U.CHAOS_KILL_TIME.thrower, U.CHAOS_PICKUP_TIME, U.CHAOS_CHEST_TIME, U.GIFT_CHAOS_CLOCK].join();
  const n = { 10: 0, 15: 0, 20: 0 }; for (let i = 0; i < 20000; i++) n[C.pickChaosCredit((i + 0.5) / 20000)] += 1;
  out.share = [n[10], n[15], n[20]].join(); out.beacons = [10, 15, 20].map((v) => window.__el.audio.has(C.CHAOS_CREDIT_BEACON[v])).join();
  out.chance = C.CHAOS_CREDIT_CHANCE;
  // A level finished: 20 points, 5 health; a labyrinth 15 seconds more, another kind none.
  const fin = async (kind) => { await t.level(kind, false); const b = [g.chaosPoints, g.towerHp, g.timeLeft]; g.nextLevel(); return [g.chaosPoints - b[0], g.towerHp - b[1], Math.round(g.timeLeft - b[2])].join(); };
  out.lab = await fin('standard'); out.battle = await fin('battle');
  // A voice found.
  await t.level('findvoice', false); let c = g.timeLeft; g._fvFound(); out.voice = Math.round(g.timeLeft - c);
  // The wizard: a hit, and his fall on top of the last one.
  await t.level('wizard', false); await t.frames(0.2);
  c = g.timeLeft; g._cpChaosDestroyed(5); out.hit = Math.round(g.timeLeft - c);
  return out;
});
check(r.levels === '10,30,60,60,8,10,2,10', `(9.1.47) water park 10, the Edge 30 or 60 after a fall, museum 60, abyss case 8, cursed ride 10, wizard hit 2, cave hole 10 (${r.levels})`);
check(r.kills === '{"enemy":3,"car":5,"rival":15,"toy":10,"wizard":15,"guardian":30,"voice":5,"labyrinth":15}', `(9.1.47) enemy 3, car 5, rival 15, toy box 10, wizard beaten 15, guardian 30, voice 5, labyrinth 15 (${r.kills})`);
check(r.chest === '30,25,50,5', `the chest: 30 seconds, 25 health, 50 points; 5 health a level (${r.chest})`);
check(r.pay === 'abyssCase:8 edgeBuzzer:30 memory:0 soul:60 roadCar:5 drive:15 caveHole:10 attraction:10 ride:10 toyBox:10 find:5 thirdFind:0', `a world's areas (${r.pay})`);
check(r.world === '3,15,0,30,30', `(9.1.47) a world's chaser 3, thrower 15, pickup nothing, chest 30, gift 30 (${r.world})`);
check(r.share === '8000,8000,4000' && r.beacons === 'true,true,true' && Math.abs(r.chance - 1 / 6) < 1e-9, `(9.1.34) credits of 10, 15 and 20, the 20 one in five; one level in six (${r.share}; ${r.chance})`);
check(r.lab === '20,5,15' && r.battle === '20,5,0', `a finished labyrinth 20 points, 5 health and 15 seconds; a battle no seconds (${r.lab}; ${r.battle})`);
check(r.voice === 5 && r.hit === 5, `a voice found 5, a hit on the wizard 5 (${r.voice}, ${r.hit})`);

// ---------------------------------------------------------------- a credit on every kind of level, there until taken
for (const kind of ['standard', 'battle', 'tower', 'findvoice', 'abyss', 'park', 'museum', 'cursed', 'wizard', 'toymemory', 'edge', 'volcanic', 'island', 'drive']) {
  r = await page.evaluate(async (k) => {
    const g = window.__el.game; const t = window.__t; const out = {};
    await t.level(k, false);
    const any = () => g.timeCredit || g.chaosCredit || (g.ed && g.ed.credit) || (g.vc && g.vc.credit) || (g.islandItems || []).find((i) => i.kind === 'credit') || (g.driveThings || []).find((i) => i.kind === 'credit') || null;
    out.none = !any() && !g.chaosRoadCredit;
    let bad = 0; let seen = 0;
    for (let i = 0; i < (k === 'drive' ? 1 : 12); i++) {
      await t.level(k, true);
      if (k === 'drive') { g.driveNextCredit = g.driveDist; g._driveScheduleCredit(); }
      const c = any(); if (!c) { bad += 1; continue; }
      seen += 1;
      const p = c.pos || (c.cell ? g._edPos(c.cell) : [c.x, c.y]);
      if (k === 'museum' && !g.mu.pools.every((q) => Math.hypot(p[0] - q.pos[0], p[1] - q.pos[1]) > q.r + 3)) bad += 1;
      if (k === 'park' && !g.pk.attractions.every((q) => Math.hypot(p[0] - q.pos[0], p[1] - q.pos[1]) > 4)) bad += 1;
      if (![10, 15, 20].includes(c.value)) bad += 1;
    }
    out.bad = bad; out.seen = seen;
    const c = any(); if (!c) return out;
    if (k === 'drive') {
      // Driven past in another lane: it comes again, of the same worth, even once the road is won.
      const v = c.value; g.driveThings = g.driveThings.filter((x) => x === c); g.driveSpawnAt = 1e12; g.driveGrace = 1e9;
      g.driveLane = c.lane === 0 ? 1 : 0; g.driveDist = c.dist - 1; g.driveKills = 99;
      for (let i = 0; i < 4; i++) { g.driveDist += 12; g.frame(1 / 30); }
      out.passed = !g.driveThings.includes(c) && g.chaosRoadCredit === v;
      g.driveThings = []; g.driveDist = g.driveNextCredit; g._driveScheduleCredit();
      const c2 = g.driveThings.find((x) => x.kind === 'credit'); out.again = !!c2 && c2.value === v;
      if (!c2) return out;
      g.driveLane = c2.lane; g.driveDist = c2.dist - 2; const b = g.timeLeft; g.frame(1 / 30); out.gain = Math.round(g.timeLeft - b) - v; out.gone = !any() && !g.chaosRoadCredit;
      return out;
    }
    // Twenty seconds on: still there, and (where it has one) its beacon sounding.
    if (['battle', 'cursed', 'wizard', 'island', 'museum', 'findvoice', 'abyss'].includes(k)) { for (let i = 0; i < 40 && any(); i++) { g.timeLeft = 1000; g.towerHp = 1e6; await t.frames(0.5); } }
    else await t.frames(8);
    out.stays = any() === c && (k === 'volcanic' || !!((c.channel || c.voice || c.ch) && (c.channel || c.voice || c.ch).busy));
    if (k === 'volcanic') {
      // Not taken in the first cave: it lies in the next cave too.
      const v = c.value; g._vcBegin({ chaos: true, depth: g.vc.depth + 1, holes: g.vc.holes }); out.next = !!g.vc.credit && g.vc.credit.value === v;
    }
    const now = any(); const v = now.value;
    const b = g.timeLeft; t.played.length = 0;
    const p = now.pos || (now.cell ? g._edPos(now.cell) : [now.x, now.y]);
    if (k === 'edge') g._edTakeCredit(); else { g.playerPos = [...p]; g.frame(1 / 30); }
    out.gain = Math.round(g.timeLeft - b) - v; out.gone = !any(); out.sound = t.played.some((n) => /^credit_(10|20|30|drive_10|drive_20|drive_30)$/.test(n));
    // Left without it: gone with the level.
    await t.level(k, true); if (any() && g.chaosCredit) { const ch = g.chaosCredit.channel; g.nextLevel(); out.left = !g.chaosCredit && !(ch && ch.busy); }
    return out;
  }, kind);
  const good = r.none && r.bad === 0 && r.gain === 0 && r.gone && (kind === 'drive' ? r.passed && r.again : r.stays && r.sound) && r.next !== false && r.left !== false;
  check(good, `${kind}: a credit, there until it is taken (${JSON.stringify(r)})`);
}

// ---------------------------------------------------------------- harder with the time played, every kind alike
r = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  t.menu(); g.startChaos(); out.start = [g.chaosPlayed, g._chaosStep()].join(); await t.frames(3); out.runs = g.chaosPlayed > 2.5;
  g.isPaused = true; const p = g.chaosPlayed; await t.frames(1); out.pause = g.chaosPlayed === p; g.isPaused = false;
  const go = (kind, secs) => { g.chaosPlayed = secs; g.chaosPreview = null; g._chaosClearEverything(); g.chaosNext = kind; g._setupChaosLevel(); g.timeLeft = 1000; };
  const read = { standard: () => g.gridSize, battle: () => g._battleTargetsNeeded(), tower: () => g.towerEnemy.hitsNeeded, drive: () => g.chaosDriveQuota, island: () => g.islandTargets,
    findvoice: () => g.fv.quota, abyss: () => g.ab.quota, edge: () => g.ed.bends, park: () => g.pk.count, museum: () => g.mu.memories.length, volcanic: () => g.vc.holes, toymemory: () => g.tm.quota,
    cursed: () => g.cp.lvl.total, wizard: () => g.cp.fight.need, ultimate: () => g._utDamage() };
  out.kinds = {};
  for (const k of Object.keys(read)) out.kinds[k] = [0, 119, 121, 8 * 60 + 1, 20 * 60 + 1].map((s) => { go(k, s); return read[k](); });
  return out;
});
const K = r.kinds; const J = (k) => K[k].join();
check(r.start === '0,1' && r.runs && r.pause, `the run's own time, counted only while it is played (${r.start})`);
check(J('drive') === '3,3,4,7,13' && J('island') === '4,4,5,8,14' && J('edge') === '6,6,8,12,12' && J('park') === '3,3,4,6,6' && J('museum') === '3,3,4,7,8' && J('volcanic') === '2,2,3,5,5' && J('toymemory') === '2,2,3,5,5' && J('cursed') === '3,3,4,7,7' && J('wizard') === '8,8,10,16,16' && J('battle') === '6,6,6,9,16' && J('findvoice') === '3,3,4,5,5',
  `a step harder every two minutes, whatever came before (${JSON.stringify(K)})`);
check([0, 1].every((i) => [3, 4].includes(K.abyss[i])) && K.abyss[4] === 8 && K.tower[0] === 1 && K.tower[4] > K.tower[2] && K.standard[4] > K.standard[0] && K.battle[4] > K.battle[0] && K.ultimate[0] === 5 && K.ultimate[4] > 20, 'the rest as well, a world among them');

// ---------------------------------------------------------------- The Cursed Park's pistol is off in a break
r = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  t.menu(); g.startCursedPark(); await t.frames(0.2); const cp = g.cp;
  if (!cp) return { none: true };
  cp.speaker = null; cp.wait = null; cp.shots = 5; cp.brk = cp.brk || { t: 20, cartsLeft: 0 }; t.played.length = 0; g._cpFire(); out.brk = [cp.shots, t.played.join()].join('|');
  cp.brk = null; cp.fight = null; t.played.length = 0; g._cpFire(); out.after = cp.shots;
  await t.level('cursed', false); g.cp.rides.forEach((x) => { x.alive = false; }); g._cpChaosCleared(); const n = g.ammo; g._cpFire(); out.exit = g.ammo === n;
  return out;
});
check(r.brk === '5|empty_click' && r.after === 4 && r.exit, `in a break, or with a Chaos exit open, the pistol only clicks and no shot is used (${JSON.stringify(r)})`);

// ---------------------------------------------------------------- one supply of shots, one of tower items
r = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = { bad: [] };
  t.menu(); g.startChaos(); out.start = [g.ammo, g.towerItems].join();
  await t.level('battle', false); g.ammo = 33; g.towerItems = 6;
  const go = (kind) => { g.chaosPreview = null; g._chaosClearEverything(); g.chaosNext = kind; g._setupChaosLevel(); g.timeLeft = 1000; g.frame(1 / 30); };
  for (const k of ['island', 'cursed', 'drive', 'tower', 'wizard', 'standard', 'findvoice', 'abyss', 'edge', 'park', 'museum', 'volcanic', 'toymemory', 'ultimate', 'battle']) {
    go(k); t.said.length = 0; if (g.mu) g.mu.storyIn = 0;
    const n = g.ut ? g.ut.ammo : g.cp ? g.cp.shots : g.ammo; const i = g.ut ? g.ut.items : g.towerItems;
    if (n !== 33 || i !== 6) out.bad.push([k, n, i]);
    g.input('enter');
    const said = t.said.filter((s) => /points total/.test(s)).pop() || '';
    if (!/33 shots[.,] 6 items[.,]/.test(said) || (said.match(/shots/g) || []).length !== 1 || !/health/.test(said) || !/Clock|left/.test(said)) out.bad.push([k, said]);
    const b = g.tts.bella; if (said && !b.canSay(said.replace(/Facing.*/, '').trim())) out.bad.push([k, 'not recorded', said]);
  }
  // A shot anywhere is a shot less everywhere; a world's shots and items go on with the run.
  go('cursed'); const r0 = g.cp.rides[0]; g.cp.grace = 99; r0.pos = [g.playerPos[0] + 40, g.playerPos[1]]; g._face(-Math.PI / 2, true); g.input('space'); g.cp.shots = 32; g.ammo = 32; g.input('space'); out.fired = g.ammo;
  for (let i = 0; i < 30; i++) { g._cpPlaceCart([12, 25]); } out.carts = g.cp.carts.map((c) => c.shots).every((n) => n >= 3 && n <= 6);
  go('ultimate'); const u0 = g.ut; out.inWorld = [u0.ammo, u0.items].join(); u0.ammo = 50; u0.items = 1; g._utChaosWorldDone(); out.after = [g.ammo, g.towerItems].join();
  go('tower'); g.climbHold = 0; g.throwTowerItem(); out.thrown = g.towerItems;
  return out;
});
check(r.start === '20,4', `a run starts with 20 shots and 4 tower items (${r.start})`);
check(r.bad.length === 0, `every level has the same supplies, and its report says health, shots, items, clock and points (${JSON.stringify(r.bad)})`);
check(r.fired === 31 && r.carts && r.inWorld === '31,6' && r.after === '50,1' && r.thrown === 0, `what is fired, found or thrown on any level counts on all (${r.fired}; ${r.carts}; ${r.inWorld}; ${r.after}; ${r.thrown})`);

// ---------------------------------------------------------------- a Chaos world is a world of Ultimate Mode
r = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = { len: [], areas: [], credits: [], cases: [] };
  for (let i = 0; i < 8; i++) {
    await t.level('ultimate', false); const u = g.ut;
    out.len.push(Math.round(u.worldLen)); out.areas.push(u.world.areas.length);
    const cr = u.pickups.filter((p) => p.kind === 'credit'); out.credits.push(cr.length);
    if (cr.some((p) => !p.chaosTime || ![10, 15, 20].includes(p.value))) out.bad = true;
    out.cases.push(u.cases.filter((c) => !c.own && c.credit).length); out.start = u.area.kind;
  }
  const u = g.ut; const p = u.pickups.find((x) => x.kind === 'credit'); const b = g.timeLeft; const pts = u.points; t.said.length = 0;
  g._utTakePickup(p); out.back = u.timers.some((x) => x.kind === 'credit'); out.took = [Math.round(g.timeLeft - b) - p.value, u.points - pts, t.said.join('|') === `${p.value} more seconds.`].join();
  u.elapsed = 900; out.danger = [g._utChasersAtOnce(), g._utSpeedMul() > 1.5, g._utMultiplier()].join();
  return out;
});
check(r.len.every((x) => x >= 179 && x <= 301) && r.areas.every((x) => x >= 8 && x <= 12) && r.start === 'event', `three to five minutes, 8 to 12 areas, begun in a safe zone (${r.len}; ${r.areas})`);
check(!r.bad && r.credits.some((x) => x > 0) && r.credits.every((x) => x <= 1) && !r.back && r.took === '0,0,true', `its point credits are time credits (${r.credits}; ${r.took}; cases ${r.cases})`);
check(r.danger === '9,true,1', `its danger rises as World Survival Mode's, with no multiplier (${r.danger})`);

check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
