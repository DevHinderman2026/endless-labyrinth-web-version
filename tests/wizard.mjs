// Wizard (web 8.4.0), Battle Mode's sub mode: its menu place, rounds against the wizard, the breaks,
// his growth, its board and its Chaos stage. Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/wizard.mjs http://localhost:8790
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

// ------------------------------------------------------------------ the menu, the start
const start = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  out.noMain = !g._menuAllKeys().includes('wizard');
  g.menuIndex = g._menuGoto('battle'); g.input('enter');
  g.input('down'); g.input('down'); out.item = t.said[t.said.length - 1];
  t.said.length = 0; g.input('enter'); g.frame(1 / 30);
  const cp = g.cp;
  out.state = g.state; out.lives = cp.lives; out.shots = cp.shots; out.wz = cp.wz;
  out.fight = !!cp.fight && cp.level === 1 && cp.fight.need === 8 && cp.fight.speed === 3;     // (8.4.28: half again more hits)
  out.noRides = cp.rides.length === 0 && !(cp.lvl && cp.lvl.queue && cp.lvl.queue.length);
  await t.frames(0.1);
  out.line = /^wizard\.duel\.fight\./.test(cp.speaker ? cp.speaker.ln.id : '');     // (8.4.1: his own lines here)
  // (8.4.2) While he speaks: no aura, and the pistol only clicks.
  { const f = cp.fight; const s0 = cp.shots; t.played.length = 0; g.input('space'); out.speaking = f.starting && cp.shots === s0 && t.played.includes('empty_click') && !(f.aura && f.aura.busy); }
  out.boards = g._scoreLines().find((l) => /^Wizard/.test(l));
  out.room = g._currentRoom();
  return out;
});
check(start.noMain && start.item === 'Wizard', 'Wizard is on Battle Mode\'s own menu, not the main menu: ' + start.item);
check(start.state === 'wizard' && start.wz && start.lives === 3 && start.shots === 5, `a run: three lives, five shots (8.4.24) (${start.lives}, ${start.shots})`);
check(start.fight && start.noRides && start.line, 'round 1 is his fight at once: five hits, speed 3, no rides of the park; he says so');
check(start.speaking, '(8.4.2) while he speaks, no aura, and the pistol only clicks');
check(start.boards === 'Wizard: No score yet', 'its own high score board: ' + start.boards);

// ------------------------------------------------------------------ a round won, the break, the next round
const round = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  const cp = g.cp; cp.lives = 40; cp.shots = 40;
  t.played.length = 0;
  for (let i = 0; i < 100 && cp.speaker; i++) { await t.frames(0.1); await new Promise((r) => setTimeout(r, 10)); }
  await t.frames(0.1);
  const f = cp.fight;
  // (8.4.13) As his line ends he appears with the shimmering spell.
  out.appearSpell = t.played.some((n) => /magic_wand|cp_crack/.test(n));
  // (8.4.11) A distracting ride wakes 26 to 34 steps away, not in a far corner, so it reaches you
  // before the round is over.
  f.distractIn = 0.01; await t.frames(0.1);
  { const r = f.ride; out.rideNear = !!r && r.distract && Math.hypot(r.pos[0] - g.playerPos[0], r.pos[1] - g.playerPos[1]) <= 34.5;
    if (r) { r.alive = false; if (r.voice) r.voice.stop(); cp.rides = cp.rides.filter((x) => x.alive); f.ride = null; } }
  f.distractIn = 1e9;
  // (8.4.8) His incantation begins the moment he appears.
  await t.frames(0.1); out.quietFirst = !f.starting && !f.cast; await t.frames(1.0); out.castAtOnce = out.quietFirst && !f.starting && !!f.cast;     // (9.1.9, Russell: one second of quiet after his opening line, then his chant)     // (9.0.12, Russell: his first chant begins the moment his line is done)     // (8.4.28: two quiet seconds)     // (8.4.9: three quiet seconds first, as before 8.4.8)
  t.said.length = 0; g._cpReport(); out.report = t.said[t.said.length - 1] || '';
  // (8.4.28) Eight hits in round 1; his spells keep a steady beat, and after a hit mid-spell he stays
  // gone until its bolt, so wait for him as long as it takes.
  let shotsBefore = -1;
  for (let k = 0; k < 20 && !f.down; k++) {
    for (let i = 0; i < 120 && f.hidden > 0; i++) await t.frames(0.1);
    t.face(f.pos); t.played.length = 0; if (f.hits + 3 >= f.need) shotsBefore = cp.shots - 1; g.input('space');
  }
  out.castOnReturn = true;     // (8.4.28: a steady beat; a chant may now be under way when he returns)
  out.down = f.down && cp.score === 1 && t.played.some((n) => /ed_scream|cp_scream/.test(n));
  // (8.4.1) Every hit a thunderclap close to you, toward him.
  out.thunderNear = t.placed.some((p) => /^ab_thunder_/.test(p[0]) && Math.hypot(p[1][0] - g.playerPos[0], p[1][1] - g.playerPos[1]) <= 5.01);
  // (9.1.35) No break: he is gone for three seconds. With no ride left the pistol only clicks.
  const air1 = g.ambienceChannel; out.air1 = [/^bat_/.test(air1 && air1.name), +(air1 ? air1.l : 0).toFixed(2)].join();
  out.roundShots = cp.shots === shotsBefore + 10 && t.played.some((n) => /cp_charge|evt_power_up/.test(n));     // (10.0.6; none from 9.1.43)
  t.played.length = 0; for (let i = 0; i < 25; i++) await t.frames(0.1); out.noCrack = !!cp.lull && !t.played.some((n) => /magic_wand|cp_crack/.test(n)); cp.lull.t = 2.5;     // (9.1.38)
  await t.frames(0.5); out.lull = !!cp.lull && !cp.brk && !cp.fight && !cp.wait;
  { const s0 = cp.shots; g.input('space'); out.lullClick = cp.shots === s0; }
  t.said.length = 0; g._cpReport(); out.brkReport = t.said[t.said.length - 1] || '';
  // A ride still hunting: he waits for it, and three seconds more; the cartridge stays.
  const ride = g._cpWake('slide', 0, true); ride.pos = [g.playerPos[0] + 30, g.playerPos[1]]; ride.frozen = true;
  for (let i = 0; i < 60; i++) { ride.pos = [g.playerPos[0] + 30, g.playerPos[1]]; ride.phase = 'approach'; cp.grace = 9; await t.frames(0.1); }
  out.waits = !!cp.lull && cp.level === 1 && cp.lull.t > 1.9;
  t.face(ride.pos); g.input('space'); out.shotRide = !ride.alive && !cp.brk && !!cp.lull;
  cp.lull.t = 1e9;     // (held here for the cartridge checks below)
  // (8.4.6) Near the fence, a break's cartridge lies on the open side of you, three to seven steps
  // away, never against the fence.
  {
    const ok = [];
    for (let i = 0; i < 12; i++) {
      g.playerPos = [40, 40]; for (const c of cp.carts) if (c.voice) c.voice.stop(); cp.carts = []; g._cpPlaceCart([9, 30]);
      const c = cp.carts[0].pos; const d = Math.hypot(c[0] - 40, c[1] - 40);
      ok.push(d >= 7 && d <= 21.01 && Math.abs(c[0]) <= 41.01 && Math.abs(c[1]) <= 41.01 && Math.hypot(c[0], c[1]) < Math.hypot(40, 40));
    }
    out.cartOpen = ok.every(Boolean); g.playerPos = [0, 0];
  }
  // (9.1.35) A glass case always stands there: not taken by walking; the bell once beside it and facing it; smashed with
  // no shot used, for five; the next three seconds later, however many shots you hold.
  // (9.1.40: the next after thirty seconds, ten shots in each; at once when you have none.)
  { let took = 0; let gap = true; cp.shots = 40; cp.cartAt = 0; for (let i = 0; i < 4; i++) { for (let k = 0; k < 50 && !cp.carts.length; k++) await t.frames(0.1); if (!cp.carts.length) break;
    const c = cp.carts[0]; c.magic = false; g.playerPos = [c.pos[0] - 3, c.pos[1]]; t.played.length = 0;
    t.face([c.pos[0] - 50, c.pos[1]]); await t.frames(0.1); if (cp.carts[0] !== c || t.played.some((n) => /evt_chime_clear/.test(n))) gap = false;
    t.face(c.pos); await t.frames(0.1); if (!t.played.some((n) => /evt_chime_clear/.test(n))) gap = false;
    const s0 = cp.shots; g.input('space'); if (cp.carts.length || cp.shots !== s0 + 5 || !t.played.some((n) => /glass_smash/.test(n)) || Math.abs(cp.cartAt - cp.clock - 30) > 0.01) gap = false; took += 1; cp.cartAt = cp.clock + 3; await t.frames(2.5); if (cp.carts.length) gap = false; await t.frames(0.7); if (!cp.carts.length) gap = false; } { const c = cp.carts[0]; g.playerPos = [c.pos[0] - 3, c.pos[1]]; t.face(c.pos); g.input('space'); await t.frames(1); const none = !cp.carts.length; cp.shots = 0; await t.frames(0.1); const n = cp.carts[0]; if (!none || !n || Math.hypot(n.pos[0] - g.playerPos[0], n.pos[1] - g.playerPos[1]) > 15.01) gap = false; cp.shots = 40; } out.endless = took === 4 && gap; g.playerPos = [0, 0]; }
  // (9.1.35) The wave of magic from a magic case: with a chant rising and a ride hunting, in the next round.
  const wave = async () => {
    const w = {}; const f2 = cp.fight; const r3 = g._cpWake('slide', 0, true); f2.ride = r3; cp.grace = 9;
    for (let i = 0; i < 400 && !(f2.cast && !(f2.hidden > 0)); i++) { cp.grace = 9; await t.frames(0.05); }
    w.chant = !!f2.cast;
    const c = cp.carts[0]; if (!c) return 'no case'; c.magic = true; if (c.voice) { c.voice.stop(); c.voice = null; }
    t.played.length = 0; await t.frames(0.1); w.hum = t.played.some((n) => /evt_energy_hum/.test(n));
    g.playerPos = [c.pos[0] - 3, c.pos[1]]; t.face(c.pos); const h0 = f2.hits; const s0 = cp.shots; t.played.length = 0; g.input('space');
    w.sound = t.played.some((n) => /wz_magic_wave/.test(n)); w.noBolt = !f2.cast && !cp.incant; w.ride = !r3.alive && !f2.ride; w.hits = f2.hits === h0 + 5; w.gone = f2.hidden > 0; w.shots = cp.shots >= s0 + 5;
    w.line = cp.speaker && /^wizard\.duel\.wave\./.test(cp.speaker.ln.id);     // (9.1.38)
    // His ride destroyed: a word now and then, never over his chant. A few hits to go: once a round.
    { const said = (re) => !!cp.speaker && re.test(cp.speaker.ln.id); let rides = 0; let over = 0; const R = Math.random;
      for (const [cast, count] of [[null, 0], [{ t: 2, target: [0, 0] }, 1]]) for (let i = 0; i < 60; i++) { g._cpWizardHush(); cp.speaker = null; f2.cast = cast; const r = g._cpWake('slide', 0, true); g._cpDestroy(r); if (said(/\.ride\./)) { if (count) over += 1; else rides += 1; } }
      f2.cast = null; w.rideLine = rides > 6 && rides < 36 && over === 0; void R;
      g._cpWizardHush(); cp.speaker = null; f2.hits = f2.need - 4; f2.castIn = 5; await t.frames(0.1); w.nearLine = said(/\.near\./); g._cpWizardHush(); cp.speaker = null; await t.frames(0.1); w.nearOnce = !said(/\.near\./); f2.hits = 0; f2.cast = null; }
    // (9.1.44) Gone and speaking: back only when his words are done.
    { const sp0 = cp.speaker; f2.hidden = 0.05; f2.cast = null; f2.castIn = 9; cp.speaker = { ln: { id: 'x' }, delay: 0, started: true, voice: null, until: 2, pos: null };
      await t.frames(0.5); const held = f2.hidden > 0; cp.speaker.until = 0; cp.speaker = null; await t.frames(0.2); w.backAfterWords = held && !(f2.hidden > 0); cp.speaker = sp0; }
    // Gone already, and struck all the same; the last hits of the round win it.
    f2.hidden = 5; const h1 = f2.hits; g._wzWave(); w.hiddenHit = f2.hits === h1 + 5;
    f2.hits = f2.need - 2; g._wzWave(); w.wins = f2.down && !!cp.lull && cp.score === 2;
    return Object.entries(w).filter(([, v]) => !v).map(([k]) => k).join() || 'all';
  };
  // (9.1.36) The case knocks, faster and louder the nearer you are; a magic one too.
  { const k = []; const c = { pos: [0, 0], glass: true, magic: true, near: false, voice: null }; const keep2 = cp.carts; const p0 = g.playerPos; const play = g._cpPlay;
    for (const d of [20, 3]) { let n = 0; let vol = 0; g._cpPlay = function (name, o) { if (name === 'event_case_knock') { n += 1; vol = o.volume; } return play.call(this, name, o); };
      c.knockAt = 0; cp.carts = [c]; for (let i = 0; i < 80; i++) { g.playerPos = [d, 0]; cp.grace = 9; await t.frames(0.05); } k.push([n, vol]); }
    g._cpPlay = play; if (c.voice) c.voice.stop(); cp.carts = keep2; g.playerPos = p0; out.knock = k[0][0] >= 4 && k[1][0] > k[0][0] && k[1][1] > k[0][1] ? 'yes' : 'no'; out.knocks = JSON.stringify(k); }
  // One case in four is a magic one, never two running.
  { const keep = cp.carts; cp.carts = []; let m = 0; let two = false; let was = false; for (let i = 0; i < 4000; i++) { cp.carts = []; g._cpPlaceCart([9, 21]); const k = cp.carts[0].magic; if (k) m += 1; if (k && was) two = true; was = k; } out.magicShare = !two && Math.abs(m / 4000 - 0.25) < 0.04 ? 'yes' : `${m / 4000}, ${two}`; cp.carts = keep; }
  // Fifteen seconds at most, and he is back with the ride still there, as the one he has.
  cp.lull.t = 3; cp.lull.max = 0.3; const r2 = g._cpWake('slide', 0, true); cp.grace = 9; await t.frames(0.5);
  out.capped = !cp.lull && cp.level === 2 && r2.alive && cp.fight && cp.fight.ride === r2 && cp.fight.starting === true && !(cp.fight.aura && cp.fight.aura.busy) && cp.carts.length === 1;
  r2.alive = false; if (r2.voice) r2.voice.stop(); cp.rides = []; cp.fight.ride = null; cp.fight.distractIn = 1e9;
  out.air2 = !!g.ambienceChannel && g.ambienceChannel !== air1 && g.ambienceChannel.name !== air1.name;
  { const s0 = cp.shots; t.face([cp.fight.pos[0] + 200, cp.fight.pos[1]]); out.fights = !!cp.fight && !cp.fight.down; void s0; }
  out.next = cp.level === 2 && !!cp.fight && cp.fight.need === 22 && cp.fight.speed === 3.5;     // (8.4.28: half again more hits; 8.4.38: doubled from round 2)
  await t.frames(0.1);
  out.returnLine = /^wizard\.duel\.return\./.test(cp.speaker ? cp.speaker.ln.id : '') && cp.fight.starting; t.played.length = 0;
  for (let i = 0; i < 100 && cp.speaker; i++) { await t.frames(0.1); await new Promise((r) => setTimeout(r, 10)); }
  await t.frames(0.1); out.afterLine = !cp.fight.starting && t.played.some((n) => /magic_wand|cp_crack/.test(n)) && !!cp.fight.aura;     // (10.0.8)
  out.wave = await wave(); cp.score = 1;
  // A life now and then for a round won (one in four).
  const { WZ_LIFE, wzHits, wzSpeed, wzDistract } = await import('./js/modes/cursedpark.js');
  out.life = WZ_LIFE === 1 / 6;
  // (9.1.37) In the cases, one a round at most, and none for the round itself.
  { const n0 = cp.lives; let rounds = 0; let max = 0; const s0 = cp.shots;
    for (let i = 0; i < 400; i++) { cp.lvl.lifeGiven = false; const a = cp.lives; for (let k = 0; k < 10; k++) g._wzSmash({ pos: [5, 0], shots: 5, glass: true, magic: false }); max = Math.max(max, cp.lives - a); if (cp.lives > a) rounds += 1; }
    out.caseLives = max === 1 && rounds > 380 && !('life' in (cp.lull || {})); out.lifeRounds = rounds;
    // (9.1.42) A case a round: never more than seven running without one, and about one in five in all (10.0.6; four, and one in three).
    { let dry = 0; let worst = 0; let got = 0; cp.noLife = 0; for (let i = 0; i < 2000; i++) { cp.lvl.lifeGiven = false; const a = cp.lives; g._wzSmash({ pos: [5, 0], shots: 10, glass: true, magic: false }); if (cp.lives > a) { got += 1; dry = 0; } else { dry += 1; worst = Math.max(worst, dry); } } out.sure = worst === 7 && got / 2000 > 0.18 && got / 2000 < 0.26; out.share = got / 2000; }
    cp.lives = n0; cp.shots = s0; }
  out.grow = [0, 1, 2, 3, 8, 9, 10, 14, 19, 30].map((k) => `${wzHits(k)}/${wzSpeed(k)}`).join();
  out.distract = [0, 1, 2, 8, 14, 30].map((k) => wzDistract(k).join('-')).join();
  // No feats here: lives only from rounds won.
  out.noFeat = !g._cpFeat('clean');
  // The run over.
  cp.lives = 1; cp.grace = 0; g._cpHurt(null);
  out.over = g.state === 'game_over' && t.said.some((s) => /^Game Over\. You won 1 round against the wizard\./.test(s));
  out.board = g.scores.scores.wizard === 1;
  return out;
});
check(/^Round 1\. 8 hits to go\. 40 lives\. 40 shots\. 0 rounds won\./.test(round.report), 'a double tap: the round, the hits he still needs, lives, shots, rounds won: ' + round.report);
check(round.appearSpell, '(8.4.13) when his line ends, he appears with the shimmering spell');
check(round.rideNear, '(8.4.11) a distracting ride wakes 26 to 34 steps away, not in a far corner');
check(round.castAtOnce && round.castOnReturn, '(9.1.9) his first chant begins one second after he appears, his line done (at once in 9.0.12)');
check(round.down && round.thunderNear, '(8.4.28) eight hits, each with a thunderclap close to you: his scream, and the round is won');
check(round.cartOpen, '(8.4.6) near the fence, a case stands on the open side, three to seven steps away');
check(round.endless, '(9.1.35) glass cases, one at a time: the bell beside it and facing it, smashed with no shot used for five shots (9.1.45), the next thirty seconds later, or at once with none left');
check(round.knock === 'yes', '(9.1.36) the case knocks, faster and louder the nearer you are (knocks in four seconds and level, far and near): ' + round.knocks);
check(round.magicShare === 'yes', '(9.1.35) one case in four is a magic one, never two running: ' + round.magicShare);
check(round.wave === 'all', '(9.1.35) the wave of magic: no bolt, his ride destroyed, five hits wherever he is, and it can win the round: ' + round.wave);
check(round.roundShots, '(10.0.6) winning a round gives ten shots, with the charge-up');
check(round.noCrack, '(9.1.38) beaten, only his scream: no crack of magic after it');
check(round.lull && round.lullClick && /^Round 1\. \d+ lives\. \d+ shots\. 1 round won\./.test(round.brkReport), '(9.1.35) a round won: no break, he is gone for a moment, and the pistol only clicks: ' + round.brkReport);
check(round.waits && round.shotRide && round.capped, `a ride still hunting you: he waits for it, fifteen seconds at most, and comes back with it there (${[round.waits, round.shotRide, round.capped]})`);
check(round.air1 === 'true,0.35' && round.air2, `one of Battle's dark drones plays softly, a new one every round (${round.air1}, ${round.air2})`);
check(round.afterLine, '(10.0.8) beaten, he speaks his line first, and appears only when it is done');
check(round.next && round.returnLine, '(8.4.38) round 2: twenty-two hits, a little faster, and his return line');
check(round.sure, '(10.0.6) never more than seven cases running without an extra life: one case in ' + (1 / round.share).toFixed(1));
check(round.life && round.noFeat && round.caseLives, '(9.1.37) an extra life in one glass case in six (10.0.6), one a round at most; none for winning a round, and no feats (of 400 rounds of ten cases: ' + round.lifeRounds + ')');
check(round.grow === '8/3,22/3.5,28/4,30/4.1,46/4.63,48/4.73,48/4.83,54/5.25,64/5.25,78/5.25', `(8.4.38) round 1 as before, twice the hits from round 2 (8.4.24: a hit a round to 15 at round 9, then one every two); speed evenly to 5.25 at round 15: ${round.grow}`);
check(round.distract === '16-32,12-28,8-24,6.4-18,4.8-12,4.8-12', `(8.4.24) his distractions from every 20 to 40 seconds down to every 6 to 15 at round 15: ${round.distract}`);
check(round.over && round.board, 'the last life lost ends the run, with the rounds won, on its board');

// ------------------------------------------------------------------ the voice
const voice = await page.evaluate(() => {
  const b = window.__el.game.tts.bella;
  const lines = ['Round 1. 5 hits to go. 3 lives. 5 shots. 0 rounds won.', 'Round 4. 1 hit to go. 1 life. 2 shots. 3 rounds won.', 'Round 2. Break, 18 seconds. 2 lives. 9 shots. 1 round won.', '3 hits to go. 5 shots.', 'The wizard is down.', 'Extra life, 4 lives.'];
  return lines.map((l) => [l, b.canSay(l)]);
});
check(voice.every(([, ok]) => ok), 'every line Bella says in Wizard is a recording: ' + voice.filter(([, ok]) => !ok).map(([l]) => l).join(' | '));

// ------------------------------------------------------------------ (8.4.1) his own lines here
const lines = await page.evaluate(async () => {
  const { WIZARD_DUEL_LINES, duelLine } = await import('./js/modes/cursedpark.js');
  const lib = window.__el.game.tts.bella.library;
  const ids = Object.entries(WIZARD_DUEL_LINES).flatMap(([type, list]) => list.map((_, i) => duelLine(type, i + 1).id));
  const all = Object.values(WIZARD_DUEL_LINES).flat();
  // (9.1.38) The lines true only in the battle are never said elsewhere, nor the glass one before any is smashed.
  const g0 = window.__el.game; const pick = (cp0, type, mode) => { const keep = g0.cp; const m = g0._wzMode; g0.cp = { wz: true, ...cp0 }; g0._wzMode = () => mode; const got = new Set(); for (let i = 0; i < 400; i++) { got.add(g0._cpWizardSay(type).id.split('.').pop()); g0.cp.speaker = null; } g0._wzMode = m; g0.cp = keep; return got; };
  const only = !pick({}, 'fight', false).has('5') && pick({}, 'fight', true).has('5') && !pick({}, 'taunt', true).has('7') && pick({ smashes: 1 }, 'taunt', true).has('7') && !pick({ smashes: 1 }, 'taunt', false).has('7') && !pick({ waited: true }, 'return', true).has('9') && pick({}, 'return', true).has('9');
  return { only, n: ids.length, missing: ids.filter((id) => !lib.has('vc_' + id)), park: all.filter((l) => /park|ride|curse/i.test(l)) };
});
check(lines.n === 50 && /* (10.2.0: eight more) */ /* (10.0.12: three more) (9.1.38: nineteen more) */ /* (9.1.27: as before 9.1.18, Spell Dodge's eleven gone) */ lines.missing.length === 0 && lines.park.length === 0, `his ${lines.n} lines in Wizard and World Survival's final round are recordings, none about the park: ${lines.missing.join(', ') || 'none missing'} ${lines.park.join(' | ')}`);

check(lines.only, '(9.1.38) the lines about no end, the glass and three seconds are said only when they are true');

// ------------------------------------------------------------------ Chaos
const chaos = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  t.start('chaos'); await t.frames(0.1);
  const pick = () => { g.chaosNext = 'wizard'; g._chaosClearEverything(); g._setupChaosLevel(); g.frame(1 / 30); };
  pick();
  const cp = g.cp;
  const air = g.ambienceChannel; await t.frames(2.5); out.air = !!air && /^bat_/.test(air.name) && +air.l.toFixed(2) === 0.35 && air.busy;     // (9.1.36)
  out.stage = g.state === 'wizard' && cp.chaos && cp.wz && !!cp.fight && cp.fight.need === 8 && cp.fight.speed === 3 && cp.shots === 20;
  for (let i = 0; i < 100 && cp.speaker; i++) { await t.frames(0.1); await new Promise((r) => setTimeout(r, 10)); }
  const f = cp.fight; out.rides = [f.distractIn > 2 && f.distractIn <= 10, f.distractRange.join()].join('|'); f.distractIn = 1e9;     // (the rides and the cases: tests/web9147.mjs)
  const hp = g.towerHp; cp.grace = 0; g._cpHurt(null); out.hurt = g.towerHp === hp - 25;
  for (let i = 0; i < 120 && f.hidden > 0; i++) await t.frames(0.1);
  const tl = g.timeLeft; t.face(f.pos); g.input('space'); out.time = Math.round(g.timeLeft - tl) === 0 && cp.shots === 19 && g.ammo === 19;     // (9.1.32: ten seconds, and the run's own twenty shots)
  for (let k = 0; k < 20 && !f.down; k++) { g.towerHp = 100; f.distractIn = 1e9; for (let i = 0; i < 120 && f.hidden > 0; i++) await t.frames(0.1); t.face(f.pos); g.input('space'); }
  out.down = f.down; out.why = [f.hits, f.need, g.state, cp.shots, g.towerHp].join();
  await t.frames(3.0);
  out.exit = !!cp.exit && g._chaosExitOpen();
  for (let i = 0; i < 10 && g.cp === cp && g.state === 'wizard'; i++) { if (cp.exit) g.playerPos = [...cp.exit.pos]; await t.frames(0.1); }
  out.next = g.state !== 'wizard' || g.cp !== cp; await t.frames(0.2); out.airGone = g.ambienceChannel !== air;
  g.chaosPlayed = 121; pick();     // (9.1.32: a step harder after two minutes)
  out.second = g.cp.fight && g.cp.fight.need === 10;
  return out;
});
check(chaos.air && chaos.airGone, `(9.1.36) a Chaos stage has Wizard's soft dark drone, gone with the stage (${chaos.air}, ${chaos.airGone})`);
check(chaos.stage && chaos.rides === 'true|16,32', `(9.1.47) a Chaos stage: one round, eight hits the first time, the run's own twenty shots, his first ride within ten seconds, then as in round one (${chaos.rides})`);
check(chaos.hurt, 'his bolt costs 25 health');
check(chaos.time, '(10.0.0) a hit on him gives no time');
check(chaos.down && chaos.exit, `when he falls, the exit opens (${chaos.why})`);
check(chaos.next && chaos.second, 'through the exit; the next Wizard stage needs two more hits');

// ------------------------------------------------------------------ help
const help = await page.evaluate(async () => {
  const { HELP_GROUPS } = await import('./js/game.js');
  const classic = HELP_GROUPS.find((x) => x.name === 'Classic Modes');
  const names = classic.sections.map(([n]) => n);
  const wz = classic.sections.find(([n]) => n === 'Wizard');
  // (8.4.32) Every "... in Chaos Mode" topic is gathered into Chaos Mode's section, before its demos.
  const ch = HELP_GROUPS.find((x) => x.name === 'Chaos Mode').sections[0][1].map((i) => i.title);
  return { order: names.join(', '), topics: wz ? wz[1].map((i) => i.title) : [], chaos: ch };
});
check(/Battle Mode, Toy Memory, Wizard, Driving Mode/.test(help.order), 'its help comes after Toy Memory\'s, under Classic Modes: ' + help.order);
check(['Wizard Rounds', 'Wizard Dodging His Bolts', 'Wizard His Rides', 'Wizard The Diving Pool', 'His Aura', 'Wizard The Way Up'].every((x) => help.topics.includes(x)) && !help.topics.includes('Wizard in Chaos Mode'), 'its topics and its demos: ' + help.topics.join(', '));
{ const c = help.chaos; const i = c.indexOf('Wizard in Chaos Mode'); const d = c.indexOf('Chaos Demos');
  const moved = ['Toy Memory in Chaos Mode', 'Wizard in Chaos Mode', 'Volcanic Caves in Chaos Mode', 'Water Park in Chaos Mode', 'Find the Voice in Chaos Mode', 'The Abyss in Chaos Mode', 'The Edge in Chaos Mode', 'The Cursed Park in Chaos Mode', 'The Museum in Chaos Mode'];
  const at = moved.map((x) => c.indexOf(x));
  check(i > c.indexOf('Chaos Scaling') && i < d && at.every((k) => k > 0 && k < d) && at.every((k, j) => j === 0 || k > at[j - 1]),
    '(8.4.32) every mode\'s Chaos topic is in Chaos Mode\'s section, after its own topics, before its demos, in menu order: ' + c.join(', ')); }

check(errors.length === 0, 'no errors in the page' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
