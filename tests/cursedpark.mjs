// The Cursed Park (web 8.3.0; 8.4.0 without the confession): its menu place, levels and rides, the
// lightning pistol and its cartridges, lives, the wizard's feats, breaks, fights, free park, the run's end and
// the finale, its board, and its Chaos stage. Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/cursedpark.mjs http://localhost:8790
// It cannot hear: it checks what plays, where, and what the game does.

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8790';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/api\.github|ERR_FAILED|CORS/.test(m.text())) errors.push(m.text()); });
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => { window.__elNoChests = true; });
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 120000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
await page.evaluate(() => {
  const g = window.__el.game; const a = window.__el.audio;
  const t = window.__t = { said: [], played: [], placed: [] };
  const play = a.play.bind(a);
  a.play = (name, opts) => { t.played.push(name); if (opts && opts.at) t.placed.push([name, [...opts.at]]); return play(name, opts); };
  const speak = g.tts.speak.bind(g.tts);
  g.tts.speak = (text, o) => { if (text) t.said.push(text); return speak(text, o); };
  t.frames = async (seconds, dt = 1 / 30) => { for (let i = 0; i < Math.round(seconds / dt); i++) { g.frame(dt); if (i % 15 === 0) await new Promise((r) => setTimeout(r, 1)); } };
  t.start = (key) => { if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); } g.menuIndex = g._menuGoto(key); g.input('enter'); g.frame(1 / 30); };
  t.face = (pos) => { g._turnStop(); g._face(Math.atan2(pos[0] - g.playerPos[0], -(pos[1] - g.playerPos[1])), true); };
  t.clear = () => { const cp = g.cp; for (const r of cp.rides) { r.alive = false; if (r.voice) r.voice.stop(); } cp.rides = []; if (cp.lvl) cp.lvl.queue = []; g._cpLevelCleared(); };
});

// ------------------------------------------------------------------ the menu and a level
const start = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  const keys = g._menuAllKeys();
  out.place = keys.indexOf('cursed') === keys.indexOf('abyss') + 1 && keys.indexOf('museum') === keys.indexOf('cursed') + 1;
  out.inDark = g._menuGroups().dark.keys.includes('cursed');
  t.start('cursed');
  await t.frames(0.5);
  const cp = g.cp;
  out.state = g.state; out.lives = cp.lives; out.shots = cp.shots; out.level = cp.level;
  out.level1 = cp.level === 1 && !t.said.some((x) => /^Level \d+\.$/.test(x));     // (8.3.4: the voice no longer says the level)
  out.rides = cp.rides.length;
  out.noAir = !t.played.includes('wp_park');
  out.room = g._currentRoom();
  out.boards = g._scoreLines().find((l) => /^The Cursed Park/.test(l));
  return out;
});
check(start.place && start.inDark, 'The Cursed Park is in Dark Modes, after The Abyss and before The Museum');
check(start.state === 'cursed' && start.lives === 3 && start.shots === 5 && start.level1 && start.rides === 1, `a run: three lives, five shots, level 1 with one ride hunting, the level not said (${start.rides})`);
check(start.noAir, 'no park air at all: silence, and what hunts you');
check(start.boards === 'The Cursed Park: No score yet', 'it has its own high score board: ' + start.boards);

// ------------------------------------------------------------------ the pistol
const pistol = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  const cp = g.cp; const r = cp.rides[0];
  // A miss: the crackle alone, and the shot is gone.
  g._turnStop(); g._face(Math.atan2(r.pos[0] - g.playerPos[0], -(r.pos[1] - g.playerPos[1])) + Math.PI, true);
  t.played.length = 0; g.input('space');
  out.miss = t.played.includes('cp_crackle') && !t.played.some((n) => /^ab_thunder_/.test(n)) && cp.shots === 4 && r.alive && cp.lvl.missed;
  // A hit: the crackle, then a thunderclap where it stood; one hit is enough.
  t.face(r.pos); t.played.length = 0; t.placed.length = 0; g.input('space');
  // (8.4.1) Its thunderclap close to you, toward the ride, however far away the ride is.
  out.hit = !r.alive && t.placed.some((p) => /^ab_thunder_/.test(p[0]) && Math.hypot(p[1][0] - g.playerPos[0], p[1][1] - g.playerPos[1]) <= 5.01 && Math.hypot(p[1][0] - r.pos[0], p[1][1] - r.pos[1]) < Math.hypot(g.playerPos[0] - r.pos[0], g.playerPos[1] - r.pos[1])) && cp.score === 1;
  // (8.3.2) Level 1 has four rides, one hunting at a time: the next wakes a moment later.
  out.queue = cp.lvl.total === 4 && cp.lvl.atOnce === 1 && cp.lvl.queue.length === 3 && !cp.brk && cp.rides.filter((x) => x.alive).length === 0;
  await t.frames(0.5); out.notYet = cp.rides.filter((x) => x.alive).length === 0;
  await t.frames(1.2); out.next = cp.rides.filter((x) => x.alive).length === 1 && cp.lvl.queue.length === 2;
  t.said.length = 0; g._cpReport(); out.report = t.said.some((x) => /^Level 1\. 1 ride hunting\. 2 to come\. \d+ (life|lives)\. \d+ shots?\. Score 1\./.test(x));
  // The rest of them, one after another, and only then the break.
  cp.shots = 10; cp.lives = 40;
  for (let k = 0; k < 12 && !cp.brk; k++) {
    for (let i = 0; i < 40 && !cp.rides.some((x) => x.alive); i++) await t.frames(0.1);
    const x = cp.rides.find((y) => y.alive); if (!x) break;
    out.oneAtATime = (out.oneAtATime ?? true) && cp.rides.filter((y) => y.alive).length === 1;
    t.face(x.pos); t.played.length = 0; g.input('space');
    if (x.alive) await t.frames(0.1);
  }
  // (10.0.7) No break: he casts the curse again in five seconds, and the pistol charges by itself, four shots; no cartridge laid.
  out.brk = !!cp.brk && cp.brk.t > 4.5 && cp.brk.t <= 5 && cp.carts.length === 0;
  out.brkWhy = JSON.stringify({ brk: cp.brk, carts: cp.carts.length, alive: cp.rides.filter((x) => x.alive).length, queue: cp.lvl && cp.lvl.queue && cp.lvl.queue.length, level: cp.level, shots: cp.shots });
  out.incant = !!(cp.incant && cp.incant.voice) && t.played.some((n) => /ghost_whispers|magic_spell|cp_incantation/.test(n));
  out.noHorn = !t.played.some((n) => /horn/.test(n));
  { cp.speaker = null; const s1 = cp.shots; t.played.length = 0; g.input('space'); out.castClick = cp.shots === s1 && t.played.includes('empty_click'); t.played.length = 0; await t.frames(2); out.charge = [cp.shots - s1, t.played.some((n) => n === 'cp_charge' || /power_up/.test(n))].join(); t.said.length = 0; g._cpReport(); out.castReport = t.said[t.said.length - 1] || ''; }
  // No shots: the click.
  const keep = cp.shots; const brk = cp.brk; cp.brk = null; cp.shots = 0; t.played.length = 0; t.said.length = 0; g.input('space');     // (9.1.32: in a break the pistol is off)
  out.empty = t.played.includes('empty_click') && t.said.includes('No shots.');
  cp.shots = keep; cp.brk = brk;
  cp.speaker = null; for (let i = 0; i < 60 && cp.brk; i++) { cp.speaker = null; await t.frames(0.1); }
  out.level2 = cp.level === 2 && cp.rides.length === 1 && cp.lvl.queue.length === 3 && !cp.brk;
  out.crack = t.played.some((n) => /magic_wand|cp_crack/.test(n));
  // A cartridge, laid while you hold two shots or fewer: walk onto it; the charge-up, not the usual pickup sound. It stays there from one level to the next.
  cp.grace = 9; cp.shots = 2; g._cpClearCarts(); await t.frames(0.1); const c = cp.carts[0]; cp.shots = 9;
  { const lv = cp.level; const q = cp.rides; g._cpLevel(); out.cartStays = cp.carts[0] === c; cp.level = lv; for (const x of cp.rides) if (!q.includes(x)) x.alive = false; cp.rides = q.filter((x) => x.alive); }
  const s0 = cp.shots; cp.grace = 9; g.playerPos = [...c.pos]; t.played.length = 0; t.said.length = 0; await t.frames(0.1);
  out.cart = cp.shots === s0 + c.shots && c.shots >= 1 && c.shots <= 2 && !t.played.includes('ammo') && t.played.some((n) => n === 'cp_charge' || /power_up/.test(n));
  out.cartQuiet = !t.said.some((x) => /shots?\.$/.test(x));     // (8.3.2: the voice no longer says your shots)
  return out;
});
check(pistol.miss, 'a miss: the crackle alone, and the shot is gone');
check(pistol.hit, 'a hit: the crackle, then a thunderclap close to you, toward the ride (8.4.1); one hit destroys it');
check(pistol.queue && pistol.notYet && pistol.next && pistol.oneAtATime, '(8.3.2) level 1 has four rides, one hunting at a time: the next wakes a moment after one is destroyed');
check(pistol.report, '(8.3.2) a double tap says the rides hunting and the rides still to come');
check(pistol.brk && pistol.noHorn, '(10.0.7) every ride down: no break, he casts the curse again in five seconds, no cartridge laid, no war horn' + (pistol.brk ? '' : ' ' + pistol.brkWhy));
check(pistol.castClick && pistol.charge === '4,true', '(10.0.7) as he casts, the pistol only clicks, and charges by itself with four shots: ' + pistol.charge);
check(/^Level 1\. All rides down\. \d+ lives\. \d+ shots\. Score 4\./.test(pistol.castReport), 'and a double tap says all rides are down: ' + pistol.castReport);
check(pistol.cartStays, '(10.0.7) a cartridge still lying there stays as the next level begins');
check(pistol.cartQuiet, '(8.3.2) taking a cartridge, the voice does not say your shots');
check(pistol.cart, 'a cartridge walked onto: its one or two shots, with the charge-up, not the usual pickup sound');
check(pistol.empty, 'no shots: the click, and the voice says so');
check(pistol.level2 && pistol.incant && pistol.crack, 'the wizard\'s incantation over the break, its crack of magic, then level 2');

// ------------------------------------------------------------------ the rides
const rides = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  const { ridesFor, chaosRidesFor, speedFor, bucketFillFor } = await import('./js/modes/cursedpark.js');
  out.table = [1, 4, 5, 6, 10, 11, 15, 16, 21, 26].map(ridesFor).join();     // (10.0.6: one more after each of his fights)
  out.more = [1, 3, 4, 6, 7, 12, 13, 15, 20].map(chaosRidesFor).join();     // (its Chaos levels, as before)
  out.speed = [speedFor(1), speedFor(10)];
  out.fill = bucketFillFor(1);
  const cp = g.cp; cp.lives = 40;
  const only = async (kind) => { for (const r of cp.rides) { r.alive = false; if (r.voice) r.voice.stop(); } cp.rides = []; if (cp.lvl) cp.lvl.queue = []; cp.grace = 0; return g._cpWake(kind, 0); };
  // The bucket: drifts, then counts three bells a second apart, then dumps; under it, a life.
  let r = await only('bucket'); r.pos = [0, -6]; r.t = r.fill - 3.2; t.played.length = 0;
  const lives0 = cp.lives;
  g.playerPos = [0, -6.5]; await t.frames(3.5);
  out.bells = t.played.filter((n) => n === 'evt_bell_real_6' || /bell_real/.test(n)).length;
  out.dumped = t.played.includes('wp_bucket_dump') && cp.lives === lives0 - 1;
  // The slide: closes in, rushes; a step aside and it goes past.
  g.playerPos = [0, 0]; cp.grace = 0;
  r = await only('slide'); r.pos = [0, -13];
  await t.frames(0.2);
  out.windup = r.phase === 'windup' && t.played.includes('ut_slide');
  g.playerPos = [3, 0];
  const l1 = cp.lives; await t.frames(2.0);
  out.sidestep = cp.lives === l1;
  // The ducks: a duck flies straight at you; reaching you, a life.
  cp.grace = 0; r = await only('duck'); const l2 = cp.lives; await t.frames(26);     // (8.4.0: it flies in from its corner first)
  out.duck = cp.lives < l2 && t.played.includes('evt_duck');
  // The wave pool: standing still as the wave breaks costs nothing.
  cp.grace = 0; r = await only('wave'); r.pos = [0, -20]; r.next = 0.05; const l3 = cp.lives; await t.frames(2.0);
  out.waveStill = cp.lives === l3 && t.played.includes('wp_wave');
  // (8.3.5) Caught by a wave: the wave is cut off at once; the splash and the hit are what you hear.
  {
    const { PK_WAVE_BREAK } = await import('./js/modes/park.js');
    cp.grace = 0; r = await only('wave'); r.pos = [0, -20]; r.next = 0.05;
    for (let i = 0; i < 30 && !r.wave; i++) await t.frames(0.05);
    const wv = r.wave && r.wave.voice;
    r.wave.t = PK_WAVE_BREAK - 0.05; const l = cp.lives; t.played.length = 0;
    cp.lastStepAt = cp.clock; g.frame(1 / 30);
    await new Promise((res) => setTimeout(res, 250));
    out.waveCut = !!wv && !wv.busy && cp.lives === l - 1 && t.played.includes('player_hit');
  }
  // The diving pool: its water spreads; reaching you, you are pulled under; out of breath, a life.
  cp.grace = 0; g.playerPos = [0, 0]; r = await only('dive'); r.pos = [0, -10]; r.reach = 9.8; await t.frames(0.5);
  out.under = !!cp.under && t.played.includes('underwater');
  const l4 = cp.lives; await t.frames(16);
  out.drowned = !cp.under && cp.lives === l4 - 1 && r.reach < 6;
  // Pulled under again, and swum up to the bell: no life lost.
  cp.grace = 0; r.reach = Math.hypot(r.pos[0] - g.playerPos[0], r.pos[1] - g.playerPos[1]) + 0.1; await t.frames(0.2);
  const l5 = cp.lives;
  if (cp.under) { g.playerPos = [...cp.under.up]; await t.frames(0.1); }
  out.swum = !cp.under && cp.lives === l5;
  return out;
});
check(rides.table === '1,1,1,2,2,3,3,4,5,6', `(10.0.6) rides hunting at once: one to level 5, then one more after each of the wizard's fights: ${rides.table}`);
check(rides.more === '1,1,2,2,3,4,5,6,7', `its Chaos levels keep their own table: ${rides.more}`);
check(rides.speed[0] === 3 && rides.speed[1] === 5.25, `ride speed: 3 on level 1, a quarter more each level (8.4.14), 5.25 at level 10 (9.1.4; 4.75 at level 8 from 8.4.16) (${rides.speed.join(', ')})`);
check(rides.fill === 12, `the bucket fills at half the regular park's speed at first: ${rides.fill} seconds`);
check(rides.bells === 3 && rides.dumped, `the bucket counts three bells, a second apart, then dumps: under it, a life (${rides.bells} bells)`);
check(rides.windup && rides.sidestep, 'the slide closes in, its rush heard, then rushes; a step aside and it goes past');
check(rides.duck, 'a duck flies at you, quacking; reaching you, a life');
check(rides.waveStill, 'the wave pool\'s wave breaks: standing still, nothing lost');
check(rides.waveCut, '(8.3.5) caught by a wave: the wave is cut off, and the hit is heard');
check(rides.under && rides.drowned && rides.swum, 'the diving pool\'s water reaches you: pulled under; out of breath, a life, and the water draws back; swum up to the bell, nothing lost');

// ------------------------------------------------------------------ lives, the wizard's feats
const feats = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  const cp = g.cp;
  // A feat (a clean level, here): by chance, a life, and his word for it.
  let got = false; let tries = 0; const l0 = cp.lives; t.said.length = 0; t.played.length = 0;
  if (cp.lvl) cp.lvl.lifeGiven = false;
  cp.featLevel = 0;     // (a feat won by chance in the checks above would rightly refuse one now)
  for (; tries < 2000 && !got; tries++) got = g._cpFeat('clean');
  out.feat = got && cp.lives === l0 + 1 && /^cursed\.wizard\.impressed\./.test(cp.speaker ? cp.speaker.ln.id : '') && tries > 0;
  // (8.3.2) As in The Abyss: the heart, and the voice says it with your lives; (8.3.4) only once he
  // has had his word.
  out.featFirst = !t.said.some((x) => /^Extra life/.test(x)) && !t.played.includes('event_pickup_heart');
  for (let i = 0; i < 80 && cp.speaker; i++) { await t.frames(0.1); await new Promise((r) => setTimeout(r, 20)); }
  await t.frames(0.1);
  out.featSaid = !cp.speaker && t.said.includes(`Extra life, ${cp.lives} lives.`) && t.played.includes('event_pickup_heart');
  // ... and rare now: about one clean level in ten.
  const { CP_FEATS, CP_CAST_EVERY, CP_RECAST, CP_RECAST_SHOTS, CP_FIGHT_SHOTS, CP_CART_SHOTS, CP_BONUS_CHANCE, CP_BONUS, levelRidesFor } = await import('./js/modes/cursedpark.js');
  out.odds = JSON.stringify([CP_FEATS.clean, CP_FEATS.nowaste, CP_FEATS.close, CP_FEATS.double]) === JSON.stringify([1 / 50, 1 / 40, 1 / 30, 1 / 30]);
  // (8.3.3) One extra life a level at most: a second feat in the same level gives nothing.
  { const l1 = cp.lives; let more = false; for (let i = 0; i < 300 && !more; i++) more = g._cpFeat('double'); out.onePerLevel = !more && cp.lives === l1; }
  // (8.3.3) The rides stop growing faster at level 12 (Chaos as before).
  { const lv = cp.level; const sp = []; for (const L of [1, 7, 8, 9, 12, 40]) { cp.level = L; sp.push(+g._cpSpeed().toFixed(2)); } cp.level = lv; out.speedCap = sp.join(); }
  out.ammo = JSON.stringify([CP_RECAST, CP_RECAST_SHOTS, CP_FIGHT_SHOTS, CP_CART_SHOTS, CP_BONUS_CHANCE, CP_BONUS]) === JSON.stringify([5, 4, 10, [1, 2], 1 / 5, [1, 2]]);     // (10.0.7)
  out.cast = CP_CAST_EVERY === 5;     // (8.4.28: two quiet seconds, a steady beat; 4 in 8.4.27, 6 from 8.3.2)
  out.levelRides = [1, 3, 4, 7, 10, 13, 30].map(levelRidesFor).join();
  await t.frames(6);
  // Lives run out: the run is over.
  const wv = g._cpPlay('wp_wave', { at: [0, -10], volume: 1.0, keep: true });
  cp.lives = 1; cp.grace = 0; t.played.length = 0; g._cpHurt(null);
  await new Promise((res) => setTimeout(res, 250));
  out.overQuiet = !!wv && !wv.busy && t.played.includes('player_hit');
  out.over = g.state === 'game_over' && t.said.some((s) => /Game Over\. You destroyed \d+ rides? and reached level \d+\. Score \d+\./.test(s));
  return out;
});
check(feats.feat, 'a feat catches the wizard\'s eye: by chance, a life, and he says so');
check(feats.featFirst && feats.featSaid, '(8.3.4) an extra life: the wizard speaks first; then the heart, and the voice says Extra life, with your lives');
check(feats.odds, '(10.0.9) extra lives rarer: 1 in 50, 1 in 40, 1 in 30, 1 in 30');
check(feats.onePerLevel, '(8.3.3) never more than one extra life in a level');
check(feats.speedCap === '3,4.5,4.75,5,5.25,5.25', `(9.1.4) ride speed: from 3, a quarter more each level, no faster from level 10 (level 8 from 8.4.16): ${feats.speedCap}`);
check(feats.ammo, '(10.0.7) ammo: four shots as the curse is cast again, ten before the wizard; one or two in a cartridge; bonus shots 1 or 2, one ride in five');
check(feats.cast, '(8.4.28) the wizard casts every five seconds');
check(feats.levelRides === '4,4,5,6,7,8,13', `(8.3.2) rides in a level: four on level 1, one more every three levels: ${feats.levelRides}`);
check(feats.overQuiet, '(8.3.5) the run over: a wave still on its way is stopped; only the hit is heard');
check(feats.over, 'the last life lost ends the run, with the rides destroyed, the level and the score');

// ------------------------------------------------------------------ the wizard's fight and the free park
const fight = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  t.start('cursed'); await t.frames(0.2);
  const cp = g.cp; cp.lives = 40; cp.shots = 20;
  cp.level = 9; t.clear();
  const s9 = cp.shots; cp.speaker = null; cp.lifeNews = false;
  await t.frames(2); out.richBreak = cp.shots === s9 + 10 && !!cp.brk;     // (10.0.7)
  for (let i = 0; i < 300 && !cp.fight; i++) { cp.speaker = null; await t.frames(0.05); }
  const f = cp.fight;
  if (f) f.distractIn = 1e9;     // (no distracting rides for this part)
  out.fight = cp.level === 10 && !!f && f.need === 10 && f.speed === 3;     // (8.4.48: ten hits; five before)
  out.line = /^cursed\.wizard\.fight\./.test(cp.speaker ? cp.speaker.ln.id : '');
  // (8.4.2) While he speaks: no aura, and the pistol only clicks.
  if (f && f.starting) { const s0 = cp.shots; t.played.length = 0; g.input('space'); out.speaking = cp.shots === s0 && t.played.includes('empty_click') && !t.played.includes('cp_crackle') && !(f.aura && f.aura.busy); } else out.speaking = false;
  t.played.length = 0;
  for (let i = 0; i < 300 && f && f.starting; i++) { await t.frames(0.1); await new Promise((r) => setTimeout(r, 15)); }
  await t.frames(0.3);
  out.aura = t.played.some((n) => /energy_hum|cp_aura/.test(n));
  out.appearSpell = t.played.some((n) => /magic_wand|cp_crack/.test(n));     // (8.4.13)
  // His bolt: the incantation, then where you stood; three steps away is safe.
  for (let i = 0; i < 100 && !f.cast; i++) await t.frames(0.25);
  const target = f.cast ? [...f.cast.target] : [0, 0];
  g.playerPos = [target[0] + 10, target[1]];
  const l0 = cp.lives; await t.frames(3.2);
  out.dodged = cp.lives === l0;
  for (let i = 0; i < 100 && !f.cast; i++) await t.frames(0.25);
  g.playerPos = [...f.cast.target];
  const l1 = cp.lives; await t.frames(3.2);
  out.struck = cp.lives === l1 - 1;
  // Five hits: each one a cry and a vanishing; the last, the scream.
  let lives = 0; let shots = 0;
  // (8.4.28) His spells keep a steady beat, and after a hit mid-spell he stays gone until its bolt:
  // wait for him as long as it takes, and fire until he falls (a peak hit counts twice).
  for (let k = 0; k < 40 && !f.down; k++) {     // (8.4.48: twice the hits)
    for (let i = 0; i < 60 && f.hidden > 0; i++) await t.frames(0.2);
    t.face(f.pos); t.played.length = 0; lives = cp.lives; shots = cp.shots - 1; g.input('space');
  }
  out.down = f.down && t.played.some((n) => /ed_scream|cp_scream/.test(n));
  out.prize = cp.lives === lives && cp.shots === shots + 5;      // (10.0.9: no lives for beating him; 8.4.16: five shots)
  await t.frames(3.5);
  out.free = g.state === 'park' && cp.inPark && !!g.pk && !!g.pk.free && t.played.includes('wp_park') && g.pk.attractions.map((a) => a.kind).join() === 'coaster';
  // (10.0.9) The victory ride: aboard by itself after four seconds; two shots a curve caught; all of them, a life. `skip`: this curve is let go.
  const ride = async (skip) => {
    const o = { aboard: 0, curves: 0, s0: cp.shots, l0: cp.lives, secs: 0 }; let c = null; t.said.length = 0;
    for (let i = 0; i < 1600 && g.state === 'park'; i++) {
      const r = g.pk.ride; if (r && !o.aboard) { o.aboard = +cp.park.t.toFixed(1); o.n = r.c.sides.length; }
      if (r && r.c.curve && r.c.curve !== c && r.c.curve.t > 0.4) { c = r.c.curve; if (o.curves !== skip) g.input(c.side < 0 ? 'left' : 'right'); o.curves += 1; }
      if (cp.incant && cp.park && cp.park.end !== null) o.incant = cp.incant.level;
      if (!o.rep && r) { g._pkReport(); o.rep = t.said[t.said.length - 1]; }
      if (cp.park) o.secs = cp.park.t; await t.frames(0.05);
    }
    o.shots = cp.shots - o.s0; o.lives = cp.lives - o.l0; o.life = t.said.some((x) => /^Extra life, /.test(x)); o.secs = Math.round(o.secs); return o;
  };
  out.ride = await ride(-1);
  out.back = g.state === 'cursed' && !cp.inPark && /^cursed\.wizard\.return\./.test(cp.speaker ? cp.speaker.ln.id : 'x');
  // (8.3.4) The next level begins the moment his line ends.
  for (let i = 0; i < 100 && cp.speaker; i++) { await t.frames(0.1); await new Promise((r) => setTimeout(r, 20)); }
  await t.frames(0.2);
  out.l11 = JSON.stringify([out.back, cp.level, cp.rides.length, g.state, !!cp.speaker, !!cp.wait]);
  out.level11 = cp.level === 11 && cp.rides.length === 3 && !t.said.some((x) => x === 'Level 11.');
  // Again, a curve let go: its shots gone, and no life.
  for (const x of cp.rides) x.alive = false; cp.rides = []; cp.defeats = 3; g._cpVictoryRide(); await t.frames(0.1); out.ride2 = await ride(2);
  return out;
});
check(fight.richBreak, '(10.0.7) before his fight the pistol charges by itself with ten shots');
check(fight.speaking, '(8.4.2) while he speaks before his fight, no aura, and the pistol only clicks');
check(fight.appearSpell, '(8.4.13) when his line ends, he appears with the shimmering spell');
check(fight.fight && fight.line && fight.aura, 'level 10: the wizard himself, ten hits (8.4.48), half a walk; he says so; his aura marks him');
check(fight.dodged && fight.struck, 'his bolt strikes where you stood: three steps away, safe; still there, a life');
check(fight.down && fight.prize, 'his hits: his scream; five shots, and no lives (10.0.9)');
check(fight.free, '(10.0.9) the curse lifts: the Water Park\'s air, and its roller coaster alone');
check(fight.ride.aboard > 3 && fight.ride.aboard < 5 && fight.ride.n === 4 && fight.ride.curves === 4 && fight.ride.shots === 8 && fight.ride.lives === 1 && fight.ride.life, '(10.0.9) the victory ride: aboard after four seconds, four curves, two shots each, and all of them caught, an extra life: ' + JSON.stringify(fight.ride));
check(fight.ride.secs < 50 && fight.ride.incant === 0.64 && /^The curse is lifted\. \d+ lives, \d+ shots\./.test(fight.ride.rep), '(10.0.9) under a minute, his incantation rising at its end, twice as loud as between levels; the report');
check(fight.ride2.n === 6 && fight.ride2.curves === 6 && fight.ride2.shots === 10 && fight.ride2.lives === 0 && !fight.ride2.life, '(10.0.9) after his third fight six curves; one let go, no life: ' + JSON.stringify(fight.ride2));
check(fight.back && fight.level11, 'then he returns, and level 11 begins as soon as his line ends, unsaid: three rides (10.0.6) ' + fight.l11);

// ------------------------------------------------------------------ (8.4.0) no confession; the wizard for good; the run's end
const late = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  const { WIZARD_LINES, cpFightHits, cpFightSpeed, cpFightDistract, CP_FIGHT_EVERY } = await import('./js/modes/cursedpark.js');
  out.noLines = !WIZARD_LINES.confess && !WIZARD_LINES.spared;
  out.grow = [0, 1, 2, 3, 4, 5, 9].map((k) => cpFightHits(k) + '/' + cpFightSpeed(k)).join() + ' ' + [0, 5, 9].map((k) => cpFightDistract(k).join('-')).join() + ' every ' + CP_FIGHT_EVERY;
  t.start('cursed'); await t.frames(0.2);
  let cp = g.cp; cp.lives = 40; cp.shots = 40;
  out.noConfess = cp.confessAt === undefined && cp.wild === undefined;
  // (8.4.0, Russell) A ride wakes in the corner of the park farthest from you.
  const lim = 43;
  out.cornerWhy = JSON.stringify(cp.rides.map((r) => r.pos.map((v) => Math.round(v))));
  out.corner = cp.rides.length > 0 && cp.rides.every((r) => r.kind === 'duck' || Math.hypot(r.pos[0] - g.playerPos[0], r.pos[1] - g.playerPos[1]) <= 34.5);     // (8.4.14: near again; it has had a moment to move)
  // Levels 11 to 39 are ordinary levels: nothing happens in them but the rides.
  cp.level = 23; t.clear(); await t.frames(25.5);
  out.ordinary = cp.level === 24 && !cp.fight && cp.rides.length >= 4 && !cp.confess;
  await t.frames(12); out.stillOrdinary = cp.wizard === 'free' && !cp.confess;
  // (8.4.10) His twelfth fight (level 60): stronger than at any fight before it (9.1.27).
  if (cp.under) g._cpSurface(true);     // (not pulled under by the level before)
  cp.fights = 11; cp.level = 59; t.clear(); await t.frames(40.5);     // (8.4.50)
  out.fifth = cp.level === 60 && !!cp.fight && cp.fight.need === 52 && cp.fight.speed === 5.25;     // (9.1.27: 52, four more a fight past level 30; 28 from 8.4.48)
  out.fifthWhy = JSON.stringify([cp.level, !!cp.fight, cp.fight && cp.fight.need, cp.fight && cp.fight.speed, g.state, cp.lives, cp.done]);
  // (8.4.1, Russell) The lightning reaches across the whole park: the diving pool in the far corner,
  // faced from the opposite one, is destroyed.
  {
    for (const r of cp.rides) { r.alive = false; if (r.voice) r.voice.stop(); } cp.rides = []; if (cp.lvl) cp.lvl.queue = [];
    if (cp.fight && cp.fight.aura) cp.fight.aura.stop(); cp.fight = null; cp.under = null; cp.shots = 10;
    g.playerPos = [-42, -42]; const pool = g._cpWake('dive'); pool.pos = [43, 43];
    t.face(pool.pos); const s0 = cp.score; g.input('space');
    out.farShot = !pool.alive && cp.score === s0 + 1;
  }
  // The run's end in the middle of the rides: a ride takes your last life, and no other ride may
  // start its sound again after everything was stopped.
  t.start('cursed'); await t.frames(0.2);
  cp = g.cp; cp.level = 5; t.clear(); for (let i = 0; i < 300 && cp.brk; i++) { cp.speaker = null; await t.frames(0.05); }
  for (const r of cp.rides) { r.alive = false; if (r.voice) r.voice.stop(); } cp.rides = []; cp.lvl.queue = [];
  const duck = g._cpWake('duck', 0); duck.phase = 'dive'; duck.t = 0; duck.pos = [g.playerPos[0], g.playerPos[1] - 0.5];
  const bucket = g._cpWake('bucket', Math.PI);
  cp.lives = 1; cp.grace = 0; g.frame(1 / 30);
  await new Promise((res) => setTimeout(res, 300));
  out.endState = g.state;
  out.endQuiet = g.state === 'game_over' && !(bucket.voice && bucket.voice.busy) && !(cp.oneShots || []).some((v) => v.busy);
  return out;
});
check(late.noLines && late.noConfess, '(8.4.0) no confession: no sparing, no wild curse, no finale');
check(late.corner, '(8.4.14) a ride wakes 26 to 34 steps away again, not in a far corner: ' + late.cornerWhy);
check(late.ordinary && late.stillOrdinary, '(8.4.0) the levels between his fights are ordinary levels, whatever their number');
check(late.grow === '10/3,14/3.45,18/3.9,20/4.35,24/4.8,28/5.25,44/5.25 16-32,7.2-20,6.2-16 every 5' && late.fifth, `(8.4.20, 8.4.48) every fifth level he fights; he grows over six fights, strongest at level 30 (8.4.48: 10, 14, 18, 20, 24, 28 hits, twice 8.4.20's; 3 to 5.25, distractions as in Wizard since 10.0.9), then four more hits a fight and his rides sooner, without end (9.1.27): ${late.grow} ${late.fifth ? '' : late.fifthWhy}`);
check(late.farShot, '(8.4.1) faced, a ride is hit however far away it is: the diving pool from the opposite corner');
check(late.endQuiet, `(8.4.0) a ride takes the last life: the run ends, and no other ride starts its sound again (${late.endState})`);

// ------------------------------------------------------------------ the voice
const voice = await page.evaluate(() => {
  const b = window.__el.game.tts.bella;
  const lines = ['Level 1.', 'Level 14.', '2 lives left.', '1 life left.', 'No shots.', 'Low air.', '1 more life. 10 more shots. 6 lives, 19 shots.', 'Extra life, 4 lives.', 'Extra life, 12 lives.', 'Level 3. 1 ride hunting. 3 to come. 3 lives. 5 shots. Score 4.', 'Level 13. 5 rides hunting. 3 to come. 3 lives. 5 shots. Score 40.', 'Level 3. 2 rides hunting. 3 lives. 5 shots. Score 4.', 'Break, 12 seconds.', 'No clock here. 3 lives.'];
  return lines.map((l) => [l, b.canSay(l)]);
});
check(voice.every(([, ok]) => ok), 'every line Bella says in the park is a recording: ' + voice.filter(([, ok]) => !ok).map(([l]) => l).join(' | '));
const wizard = await page.evaluate(async () => {
  const { WIZARD_LINES, wizardLine } = await import('./js/modes/cursedpark.js');
  const lib = window.__el.game.tts.bella.library;
  const ids = Object.entries(WIZARD_LINES).flatMap(([type, list]) => list.map((_, i) => wizardLine(type, i + 1).id));
  return { n: ids.length, missing: ids.filter((id) => !lib.has('vc_' + id)), hmm: Object.values(WIZARD_LINES).flat().some((l) => /hmm/i.test(l)) };
});
check(wizard.n === 21 && /* (8.4.39: 13 until then) */ wizard.missing.length === 0 && !wizard.hmm, `the wizard's ${wizard.n} lines are recordings in his own voice (no "Hmm"): ${wizard.missing.join(', ') || 'none missing'}`);

// ------------------------------------------------------------------ Chaos
const chaos = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  t.start('chaos'); await t.frames(0.1);
  const pick = () => { g.chaosNext = 'cursed'; g._chaosClearEverything(); g._setupChaosLevel(); g.frame(1 / 30); };
  pick();
  const cp = g.cp;
  out.stageWhy = JSON.stringify([g.state, cp && cp.chaos, cp && cp.rides.length, cp && cp.shots, cp && cp.wizard, g.chaosNext]);
  out.stage = g.state === 'cursed' && cp.chaos && cp.rides.length === 1 && g._cpToCome() === 2 && cp.shots === 20 && cp.wizard === 'none';
  const hp = g.towerHp; cp.grace = 0; g._cpHurt(null); out.hurt = g.towerHp === hp - 25;
  const r = cp.rides[0]; t.face(r.pos); const tl = g.timeLeft; g.input('space'); g.frame(1 / 30);
  out.time = Math.round(g.timeLeft - tl) === 0 && g.ammo === cp.shots && cp.shots >= 19;     // (a destroyed ride may leave shots; 8.4.32: five seconds, halved)
  // (9.1.47) The next comes a moment later, one at a time, until all three are down.
  out.turns = [];
  for (let i = 0; i < 60 && !cp.exit; i++) { cp.grace = 9; out.turns.push(g._cpAlive().length); const x = g._cpAlive()[0]; if (x) { x.phase = 'held'; x.pos = [g.playerPos[0], g.playerPos[1] - 20]; t.face(x.pos); g.input('space'); } await t.frames(0.2); }
  out.one = Math.max(...out.turns) === 1 && cp.destroyed === 3;
  out.exit = !!cp.exit && g._chaosExitOpen();
  const tl2 = g.timeLeft; await t.frames(1.0); out.waits = Math.abs(g.timeLeft - tl2) < 0.01;
  for (let i = 0; i < 10 && g.cp === cp && g.state === 'cursed'; i++) { if (cp.exit) g.playerPos = [...cp.exit.pos]; await t.frames(0.1); }
  out.next = g.state !== 'cursed' || g.cp !== cp;
  const left = g.ammo; g.chaosPlayed = 121;     // (9.1.32: a step harder after two minutes)
  pick();
  out.second = g.cp.lvl.total === 4 && g.cp.rides.length === 1 && g.cp.shots === left;
  g.chaosPlayed = 361; pick(); out.fourth = [g.cp.lvl.total, g.cp.rides.length].join();
  return out;
});
check(chaos.stage, '(9.1.47) a Chaos stage: silence, three rides the first time, one at a time, the run\'s own twenty shots (9.1.32), no wizard ' + chaos.stageWhy);
check(chaos.hurt, 'a hit costs 25 health');
check(chaos.one && chaos.fourth === '6,2', `(9.1.47) its rides come one after another; from six minutes, two at once (${chaos.one}, ${chaos.fourth})`);
check(chaos.time && chaos.exit && chaos.waits, '(10.0.0) a destroyed ride gives no time; the last one down opens the exit, and the chaos clock waits');
check(chaos.next && chaos.second, 'through the exit: the next level; the next Cursed Park stage has one more ride, and the shots left over');

check(errors.length === 0, 'no errors in the page' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
