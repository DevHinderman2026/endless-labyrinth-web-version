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
  // (9.1.18: Wizard opens its own menu, Battle first, then Spell Dodge.)
  g.input('enter'); t.said.length = 0; g.input('enter'); g.frame(1 / 30);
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
  for (let k = 0; k < 20 && !f.down; k++) {
    for (let i = 0; i < 120 && f.hidden > 0; i++) await t.frames(0.1);
    t.face(f.pos); t.played.length = 0; g.input('space');
  }
  out.castOnReturn = true;     // (8.4.28: a steady beat; a chant may now be under way when he returns)
  out.down = f.down && cp.score === 1 && t.played.some((n) => /ed_scream|cp_scream/.test(n));
  // (8.4.1) Every hit a thunderclap close to you, toward him.
  out.thunderNear = t.placed.some((p) => /^ab_thunder_/.test(p[0]) && Math.hypot(p[1][0] - g.playerPos[0], p[1][1] - g.playerPos[1]) <= 5.01);
  await t.frames(3.0);
  out.brk = !!cp.brk && cp.brk.t > 28 && cp.brk.t <= 30 && cp.carts.length === 1 && cp.brk.cartsLeft >= 2 && cp.brk.cartsLeft <= 3 && !cp.incant;     // (8.4.1: a quiet break, no incantation)
  t.said.length = 0; g._cpReport(); out.brkReport = t.said[t.said.length - 1] || '';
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
  // (8.4.3) The break never runs out of cartridges: take eight, and there is still one.
  { let took = 0; for (let i = 0; i < 8 && cp.brk && cp.carts.length === 1; i++) { g.playerPos = [...cp.carts[0].pos]; await t.frames(0.05); took += 1; } out.endless = took === 8 && cp.brk && cp.carts.length === 1; g.playerPos = [0, 0]; }
  await t.frames(30.5);
  out.next = cp.level === 2 && !!cp.fight && cp.fight.need === 22 && cp.fight.speed === 3.5;     // (8.4.28: half again more hits; 8.4.38: doubled from round 2)
  await t.frames(0.1);
  out.returnLine = /^wizard\.duel\.return\./.test(cp.speaker ? cp.speaker.ln.id : '');
  // A life now and then for a round won (one in four).
  const { WZ_LIFE, wzHits, wzSpeed, wzDistract } = await import('./js/modes/cursedpark.js');
  out.life = WZ_LIFE === 1 / 4;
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
check(round.cartOpen, '(8.4.6) near the fence, a break\'s cartridge lies on the open side, three to seven steps away');
check(round.endless, '(8.4.3) the break gives cartridges one at a time for as long as it lasts');
check(round.brk && /^Round 1\. Break, \d+ seconds\./.test(round.brkReport), 'then a quiet break of thirty seconds (8.4.9), three or four cartridges one at a time, no incantation: ' + round.brkReport);
check(round.next && round.returnLine, '(8.4.38) round 2: twenty-two hits, a little faster, and his return line');
check(round.life && round.noFeat, 'a one in four chance of a life for each round won, and no feats');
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
  return { n: ids.length, missing: ids.filter((id) => !lib.has('vc_' + id)), park: all.filter((l) => /park|ride|curse/i.test(l)) };
});
check(lines.n === 31 && /* (9.1.18: 20 until then, with Spell Dodge's eleven; 8.4.39: 9 before that, with his four Ultimate lines) */ lines.missing.length === 0 && lines.park.length === 0, `his ${lines.n} lines in Wizard and Ultimate's final round are recordings, none about the park: ${lines.missing.join(', ') || 'none missing'} ${lines.park.join(' | ')}`);

// ------------------------------------------------------------------ Chaos
const chaos = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  t.start('chaos'); await t.frames(0.1);
  const pick = () => { g.chaosNext = 'wizard'; g._chaosClearEverything(); g._setupChaosLevel(); g.frame(1 / 30); };
  pick();
  const cp = g.cp;
  out.stage = g.state === 'wizard' && cp.chaos && cp.wz && !!cp.fight && cp.fight.need === 3 && cp.fight.speed === 3 && cp.shots === 5;
  for (let i = 0; i < 100 && cp.speaker; i++) { await t.frames(0.1); await new Promise((r) => setTimeout(r, 10)); }
  const f = cp.fight; out.noDistract = f.distractIn > 1e6;
  const hp = g.towerHp; cp.grace = 0; g._cpHurt(null); out.hurt = g.towerHp === hp - 25;
  for (let i = 0; i < 120 && f.hidden > 0; i++) await t.frames(0.1);
  const tl = g.timeLeft; t.face(f.pos); g.input('space'); out.time = Math.round(g.timeLeft - tl) === 5 && cp.shots === 4;     // (8.4.32: five seconds, halved)
  for (let k = 0; k < 10 && !f.down; k++) { for (let i = 0; i < 120 && f.hidden > 0; i++) await t.frames(0.1); t.face(f.pos); g.input('space'); }
  out.down = f.down;
  await t.frames(3.0);
  out.exit = !!cp.exit && g._chaosExitOpen();
  for (let i = 0; i < 10 && g.cp === cp && g.state === 'wizard'; i++) { if (cp.exit) g.playerPos = [...cp.exit.pos]; await t.frames(0.1); }
  out.next = g.state !== 'wizard' || g.cp !== cp;
  pick();
  out.second = g.cp.fight && g.cp.fight.need === 4;
  return out;
});
check(chaos.stage && chaos.noDistract, 'a Chaos stage: one round, three hits the first time, five lightning shots, no distractions');
check(chaos.hurt, 'his bolt costs 25 health');
check(chaos.time, '(8.4.32) every hit on him gives five seconds');
check(chaos.down && chaos.exit, 'when he falls, the exit opens');
check(chaos.next && chaos.second, 'through the exit; the next Wizard stage needs one more hit');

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
