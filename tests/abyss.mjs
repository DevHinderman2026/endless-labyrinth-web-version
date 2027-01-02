// The Abyss (web 6.2.0), played by script in a real browser engine.
// Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/abyss.mjs http://localhost:8790
// What is checked: the menu, board and help; the start (clock, lives, creatures,
// cases, the glass); creatures moving only while you move (creeping to a walk,
// charging to a run, from their own hearing distances, freezing when you stop);
// the lightning (where it lands, the creatures running to it, five seconds in which
// your steps are not heard, how often it comes); the glass cases (the bell, the
// smash, the time, the charge it brings, the cover, lightning cases, the odds);
// catches, lives, the end of a run and the time running out; one more creature
// every three cases; an endless floor; the report in recorded words; and Chaos's
// Abyss stages (lightning on arrival, the quota, the exit with everything else gone,
// the clock waiting, the points, the lives of their own). It cannot hear.

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8790';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => { window.__elNoChests = true; });   // (7.2.17: no random chaos chests to upset the counts)
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 90000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
await page.evaluate(() => {
  const g = window.__el.game; const a = window.__el.audio;
  const t = window.__t = { said: [], played: [], at: [], seq: [], pick: 0 };
  const play = a.play.bind(a);
  a.play = (name, opts) => { t.played.push(name); if (opts && opts.at) t.at.push([name, opts.at]); return play(name, opts); };
  const speak = g.tts.speak.bind(g.tts);
  g.tts.speak = (text, o) => { if (text) t.said.push(text); return speak(text, o); };
  const pick = g._chaosPickNext.bind(g);
  t.realPick = pick;
  g._chaosPickNext = (w) => (t.seq.length ? t.seq[t.pick++ % t.seq.length] : pick(w));
  t.frames = (seconds, dt = 1 / 30) => { for (let i = 0; i < Math.round(seconds / dt); i++) g.frame(dt); };
  t.menu = () => { if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); } };
  t.start = (key, seq = []) => { t.menu(); t.seq = seq; t.pick = 0; t.said.length = 0; g.menuIndex = g._menuGoto(key); g.input('enter'); if (g.state === 'abyss_menu') { t.said.length = 0; g.input('enter'); } g.frame(1 / 30); };   // (8.0.0: The Abyss's own menu, The Abyss first)
  t.loops = () => [...a.live].filter((v) => v.loop && v.busy && !v.fadingOut).map((v) => v.name);
  // A quiet abyss to test in: no lightning due, every creature and case placed by hand.
  t.calm = () => { const ab = g.ab; ab.nextStrike = 1e9; ab.cover = 0; ab.grace = 0; if (g.timeLeft < 900) g.timeLeft = 999; };
  t.put = (c, x, y) => { c.x = x; c.y = y; c.charge = 0; c.storm = 0; c.move = 0; };
  // Beside a case and facing it (from the south, facing north).
  t.lineUp = (c) => { g.playerPos = [c.x, c.y + 3]; g._turnStop(); g._face(0, true); g.updateAbyss(1 / 30); };
});

// ------------------------------------------------------------------ menu, board, help
const setup = await page.evaluate(async () => {
  const g = window.__el.game;
  const { HELP_RAW: HELP } = await import('./js/game.js');   // (8.3.0: the sections as the modes give them)
  return { menu: g._menuAllKeys().map((k) => g._menuLabel(k)), keys: g._menuAllKeys(), lines: g._scoreLines(), names: HELP.map(([n]) => n),
    demos: (HELP.find(([n]) => n === 'Demos, The Abyss') || [0, []])[1].map((i) => i.sound).filter((s) => s) };
});
const mi = (k) => setup.keys.indexOf(k);
check(mi('abyss') === mi('findvoice') + 1 && mi('cursed') === mi('abyss') + 1 && mi('museum') === mi('cursed') + 1 && mi('story') === 0 && mi('ship') === mi('findvoice') - 1 && mi('ultimate') === mi('museum') + 1 && mi('chaos') === mi('ultimate') + 1, 'The Abyss comes after Find the Voice in Dark Modes (8.3.0): ' + setup.menu.join(', '));
check(setup.lines.some((l) => /^The Abyss: No score yet$/.test(l)), 'The Abyss has its own high score board');
check(setup.names.includes('The Abyss') && setup.names.includes('Demos, The Abyss'), 'help has a section for The Abyss and its demos');
const demoOk = await page.evaluate((sounds) => sounds.map((s) => [s, window.__el.audio.has(s)]), setup.demos);
check(demoOk.length >= 7 && demoOk.every(([, ok]) => ok), 'every demo has its sound: ' + JSON.stringify(demoOk));

// ------------------------------------------------------------------ the start
const start = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t;
  t.start('abyss');
  const ab = g.ab;
  const out = { state: g.state, time: g.timeLeft, lives: ab.lives, creatures: ab.creatures.length, cases: ab.cases.length,
    turns: g._turnsNow(), said: t.said.slice(), next: ab.nextStrike };
  out.creatureD = ab.creatures.map((c) => Math.hypot(c.x - g.playerPos[0], c.y - g.playerPos[1]));
  out.creatureGap = Math.min(...ab.creatures.flatMap((c, i) => ab.creatures.slice(i + 1).map((o) => Math.hypot(c.x - o.x, c.y - o.y))));
  out.caseD = ab.cases.map((c) => Math.hypot(c.x - g.playerPos[0], c.y - g.playerPos[1]));
  t.played.length = 0;
  g.input('up'); g.frame(1 / 30);
  out.step = t.played.filter((n) => /^ut_glass_step_/.test(n)).length;
  out.bg = ab.amb && ab.amb.name;
  return out;
});
check(start.state === 'abyss' && Math.abs(start.time - 15) < 0.1 && start.lives === 3, 'a run begins with fifteen seconds to reach the first case (8.5.9, Russell; forty-five from 6.3.4) and three lives: ' + JSON.stringify([start.time, start.lives]));
check(start.creatures === 10 && start.creatureD.every((d) => d >= 44.9 && d <= 75.1), 'ten creatures (8.4.36), 45 to 75 units (15 to 25 steps) away: ' + start.creatureD.map((d) => d.toFixed(0)).join(', '));
check(start.creatureGap >= 14.9, 'none woke right beside another (five steps or more apart): ' + start.creatureGap.toFixed(1));
check(start.cases === 3 && start.caseD.every((d) => d >= 24.9 && d <= 55.1), 'three glass cases, 25 to 55 units away');
check(start.turns && start.next >= 5.9 && start.next <= 10, 'it turns with you, and the first lightning comes 6 to 10 seconds in: ' + start.next.toFixed(1));
check(start.step === 1 && /howling_wind/.test(start.bg), 'every step is on glass; the air is a howling wind: ' + start.bg);
check(!start.said.length, 'nothing is said as a run begins');

// ------------------------------------------------------------------ creatures move only while you move
const moves = await page.evaluate(() => {
  const g = window.__el.game; const t = window.__t; const ab = g.ab;
  // (8.4.36: ten wake at first now; these checks place three by hand, as they were written.)
  ab.fixedCreatures = 3; ab.creatures.slice(3).forEach((x) => g._abDropCreature(x));
  t.calm();
  g.playerPos = [0, 0]; g._turnStop(); g._face(0, true);
  const [a, b, c] = ab.creatures;
  t.put(a, 0, 24); t.put(b, 0, -45); t.put(c, 200, 0);    // a: in a walk's hearing; b: only a run's; c: neither (and too far: replaced)
  const out = {};
  // While you stand still they only wander: slowly, never toward you.
  const dist = (x) => Math.hypot(x.x - g.playerPos[0], x.y - g.playerPos[1]);
  const d0 = [dist(a), dist(b)]; const p0 = [[a.x, a.y], [b.x, b.y]];
  t.frames(2.0);
  out.wanderSpeed = Math.max(Math.hypot(a.x - p0[0][0], a.y - p0[0][1]), Math.hypot(b.x - p0[1][0], b.y - p0[1][1])) / 2.0;
  out.neverCloser = dist(a) >= d0[0] - 1e-6 && dist(b) >= d0[1] - 1e-6;
  out.notHunting = !a.moving && !b.moving && a.wandering;
  t.put(a, 0, 12); t.put(b, 0, -45);
  // One walking step (8.1.4: heard within four steps): a creeps toward it for 0.4 s, quietly; b does not hear it.
  g.input('down');                                     // a step back, to the south
  const a0 = [a.x, a.y]; const b0 = [b.x, b.y];
  t.frames(0.3); out.aMoving = a.moving; out.creep = Math.hypot(a.x - a0[0], a.y - a0[1]) / 0.3; out.quietCreep = a.creeping && a.note !== g._abName('ab_creature_hunt');
  out.bStayed = !b.moving;
  t.frames(0.5); const a1 = [a.x, a.y]; t.frames(1.0);
  out.aFrozen = !a.moving && Math.hypot(a.x - a1[0], a.y - a1[1]) <= 1.5 + 1e-6;
  // A run's step (as the game marks one: a held run's step after its first): b hears it now, and charges.
  g.stride = { dir: 'up', every: 1e9, t: 0 }; g.strideStepping = 'up'; g.input('up'); g.strideStepping = null; g.stride = null;
  const b1 = [b.x, b.y]; t.frames(0.2);
  out.charge = Math.hypot(b.x - b1[0], b.y - b1[1]) / 0.2;
  t.frames(0.5); const b2 = [b.x, b.y]; t.frames(1.0);
  out.bFrozen = !b.moving && Math.hypot(b.x - b2[0], b.y - b2[1]) <= 1.5 + 1e-6;
  out.replaced = !ab.creatures.includes(c) && ab.creatures.length === 3;
  out.footsteps = t.at.filter(([n]) => /^ut_glass_step_/.test(n)).length;
  return out;
});
check(moves.wanderSpeed > 0.5 && moves.wanderSpeed <= 1.5 + 1e-6 && moves.neverCloser && moves.notHunting, 'while you stand still they only wander, 30 steps a minute, never toward you: ' + moves.wanderSpeed.toFixed(2));
check(moves.aMoving && Math.abs(moves.creep - 4.5) < 0.3 && moves.bStayed && moves.quietCreep, 'a walking step: creatures within four steps creep toward it (90 steps a minute), breathing, not growling (8.1.4); one further off does not hear it: ' + moves.creep.toFixed(2));
check(moves.aFrozen && moves.bFrozen, 'then they stop hunting, and only wander, until they hear you again (6.3.5: back as before 6.3.4)');
check(Math.abs(moves.charge - 11) < 0.3, 'a running step is heard from twenty steps, and they charge, 220 steps a minute (your run is 280): ' + moves.charge.toFixed(2));
check(moves.footsteps >= 2, 'a moving creature makes a footstep on the glass from where it is');
check(moves.replaced, 'a creature far behind is gone, and another appears nearer');

const keep = await page.evaluate(() => {
  const g = window.__el.game; const t = window.__t; const ab = g.ab;
  // (8.4.36: ten wake at first now; the checks below place three by hand, as they were written.)
  ab.fixedCreatures = 3; ab.creatures.slice(3).forEach((c) => g._abDropCreature(c));
  t.calm(); g.playerPos = [0, 0];
  let nearest = 1e9;
  for (let k = 0; k < 40; k++) {
    for (const [i, c] of ab.creatures.entries()) { const a = (i + k) * 1.7; t.put(c, Math.sin(a) * 12, -Math.cos(a) * 12); c.heading = a + Math.PI; c.turnIn = 1e9; }
    for (let f = 0; f < 120; f++) { ab.grace = 0; g.updateAbyss(1 / 30); for (const c of ab.creatures) nearest = Math.min(nearest, Math.hypot(c.x, c.y)); }
  }
  return { nearest, lives: ab.lives };
});
check(keep.nearest >= 9 - 1e-6 && keep.lives === 3, 'a wandering creature turns away before it comes within three steps of you, so it never catches you while you are still: nearest ' + keep.nearest.toFixed(2));

// ------------------------------------------------------------------ apart (6.3.1)
const apart = await page.evaluate(() => {
  const g = window.__el.game; const t = window.__t; const ab = g.ab;
  t.calm(); g.playerPos = [0, 0];
  const cs = ab.creatures;
  // All of them charging you from the same spot: they spread out on the way.
  for (const c of cs) { t.put(c, 0, 40); c.charge = 2; }
  let worst = 1e9;
  for (let f = 0; f < 30; f++) { ab.grace = 1; g.updateAbyss(1 / 30); for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) worst = Math.min(worst, Math.hypot(cs[i].x - cs[j].x, cs[i].y - cs[j].y)); }
  return { worst, n: cs.length };
});
check(apart.n >= 3 && apart.worst >= 8.9, 'creatures keep three steps apart, even charging from one spot: ' + apart.worst.toFixed(2));

// ------------------------------------------------------------------ lightning
const storm = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const ab = g.ab;
  const mod = await import('./js/modes/abyss.js');
  t.calm(); g.playerPos = [0, 0];
  const [a, b, c] = ab.creatures;
  t.put(a, 0, 20); t.put(b, 30, 0); t.put(c, -300, 0);
  t.at.length = 0;
  // (8.2.14: a strike draws only the creatures within 25 steps of it, so this one is put where
  // a and b are near it and c is not: 19 steps from you.)
  g._abStrikeSpot = () => [35, 45];
  ab.nextStrike = 0; g.updateAbyss(1 / 30);
  const out = { cover: ab.cover, strike: ab.strike, d: Math.hypot(ab.strike[0], ab.strike[1]) };
  out.thunder = t.at.filter(([n]) => /thunder/.test(n)).map(([, p]) => p);
  out.ducked = g._abDuckFactor();
  out.pinned = [1, 3, 5].every((k) => [...window.__el.audio.pins.values()].includes(`dry:event_sfx_file_ab_thunder_${k}`))
    && ![...window.__el.audio.pins.values()].some((v) => v.includes('ab_thunder_2'));
  const names = []; for (let k = 0; k < 30; k++) { ab.nextStrike = 0; g.updateAbyss(1 / 30); names.push(ab.lastThunder); }
  out.varied = new Set(names).size === 3 && !names.includes('ab_thunder_2') && names.every((x, i) => i === 0 || x !== names[i - 1]);
  out.storm = [a.storm > 0, b.storm > 0, c.storm > 0];
  out.spots = a.stormSpot && b.stormSpot ? [Math.hypot(a.stormSpot[0] - b.stormSpot[0], a.stormSpot[1] - b.stormSpot[1]), Math.hypot(a.stormSpot[0] - ab.strike[0], a.stormSpot[1] - ab.strike[1])] : null;
  // (8.1.4: one whose way to the strike would bring it nearer to you runs away from you instead.)
  out.aAway = !!a.stormSpot && ((a.stormSpot[0] - a.x) * (a.x - g.playerPos[0]) + (a.stormSpot[1] - a.y) * (a.y - g.playerPos[1])) >= -1e-6;
  const da = Math.hypot(a.x - ab.strike[0], a.y - ab.strike[1]);
  t.frames(1.0);
  out.toward = Math.hypot(a.x - ab.strike[0], a.y - ab.strike[1]) < da;
  delete g._abStrikeSpot;
  // Your steps under the cover are not heard.
  const bm = b.move; g.input('up'); out.coveredStep = b.move === bm || b.storm > 0;
  t.frames(4.5); out.coverAfter = ab.cover;
  // After the cover: heard again.
  t.put(a, g.playerPos[0], g.playerPos[1] + 9); a.storm = 0;   // (8.1.4: a walking step is heard within four steps)
  g.input('up'); out.heardAgain = a.move > 0;
  out.gaps = [mod.strikeGap(0), mod.strikeGap(3), mod.strikeGap(9), mod.strikeGap(30), mod.strikeGap(300)];
  out.next = ab.nextStrike;
  return out;
});
check(storm.cover === 5 && storm.d >= 44.9 && storm.d <= 75.1, 'lightning strikes 45 to 75 units (15 to 25 steps) off, and covers your steps for five seconds: ' + storm.d.toFixed(1));
check(storm.spots && storm.spots[0] >= 8.9 && storm.aAway && ((storm.spots[1] >= 5.9 && storm.spots[1] <= 18.1) || storm.spots[1] > 18.1), 'each creature runs to its own spot around the strike, three steps or more from the others, or away from you if the strike lies beyond you (8.1.4): ' + JSON.stringify(storm.spots));
check(storm.thunder.length === 1 && Math.hypot(storm.thunder[0][0] - storm.strike[0], storm.thunder[0][1] - storm.strike[1]) < 0.01, 'the thunder is heard from where it strikes');
check(storm.ducked < 0.5 && storm.pinned && storm.varied, 'each strike is one of three thunderclaps (the dry one gone, 6.3.3), never the same twice running; the wind and hums dip under it; the claps are held in memory: ' + JSON.stringify([storm.ducked, storm.pinned, storm.varied]));
check(storm.storm[0] && storm.storm[1] && !storm.storm[2] && storm.toward, 'creatures near the strike run toward it; one far off does not: ' + JSON.stringify(storm.storm));
check(storm.coveredStep, 'a step during the cover is not heard');
check(storm.coverAfter === 0 && storm.heardAgain, 'once the five seconds are over, your steps are heard again');
check(JSON.stringify(storm.gaps) === JSON.stringify([[6, 10], [7, 12], [9, 12], [12, 12], [12, 12]]), 'strikes every 6 to 10 seconds, less often every three cases, never more than 12 apart, so one always comes within the fifteen-second case clock (8.5.9, Russell; 25 from 8.1.0; 20 from 6.3.4): ' + JSON.stringify(storm.gaps));

// ------------------------------------------------------------------ glass cases
const cases = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const ab = g.ab;
  const mod = await import('./js/modes/abyss.js');
  const out = {};
  t.calm();
  g.playerPos = [0, 0];
  const c = ab.cases[0];
  c.x = 0; c.y = -40; c.near = false; c.value = 20; c.lightning = false; c.life = false;
  for (const x of ab.creatures) t.put(x, 500, 500);
  g.updateAbyss(1 / 30);
  out.hum = !!(c.voice && c.voice.busy);
  t.played.length = 0; t.frames(2.0);
  out.knock = t.played.filter((n) => n === 'event_case_knock').length;
  // Lined up: the bell, once.
  t.played.length = 0;
  t.lineUp(c);
  out.bell = t.played.filter((n) => n === 'evt_chime_clear').length;
  // Creatures: one within hearing of the smash, one beyond.
  const [a, b] = ab.creatures;
  t.put(a, c.x + 26, c.y + 3); t.put(b, c.x + 300, c.y); ab.grace = 6;   // (8.1.4: a smash is heard within ten steps; the grace keeps its charge from catching you here)
  // (8.5.9, Russell: every smash sets the clock back to fifteen seconds, never more; tried from below and from above.)
  g.timeLeft = 4.0; t.said.length = 0; t.played.length = 0;
  g.input('space');
  out.smash = t.played.includes('ut_glass_smash');
  out.time = +g.timeLeft.toFixed(2);
  out.roar = [a.roarWait, b.roarWait || 0, t.played.includes(mod.AB_ROAR)];

  out.said = t.said.slice();
  out.charge = [a.charge, b.charge];
  out.smashed = ab.smashed;
  out.refilled = ab.cases.filter((x) => !x.smashed).length;
  const a0 = Math.hypot(a.x - g.playerPos[0], a.y - g.playerPos[1]);
  g.timeLeft = 400.0;
  t.frames(0.5); out.roaring = [a.roarWait > 0, a.charge];
  const a05 = Math.hypot(a.x - g.playerPos[0], a.y - g.playerPos[1]);
  t.frames(0.6); out.charging = a.charge;
  t.frames(1.0);
  out.closer = Math.hypot(a.x - g.playerPos[0], a.y - g.playerPos[1]) < a05 - 9;
  out.waited = Math.abs(a05 - a0) < 3;
  t.frames(2.5); out.chargeOver = a.charge <= 0;
  // A smash under the lightning's cover: no charge.
  const d = ab.cases.find((x) => !x.smashed); d.value = 10; d.lightning = false; d.life = false;
  t.put(a, d.x + 20, d.y); ab.cover = 3; ab.grace = 1;
  t.lineUp(d); ab.cover = 3; g.timeLeft = 400.0; g.input('space');
  out.timeFromAbove = +g.timeLeft.toFixed(2);
  out.coveredSmash = a.charge === 0 && !(a.roarWait > 0);
  // A lightning case: a strike instead of a charge.
  const e = ab.cases.find((x) => !x.smashed); e.value = 10; e.lightning = true; e.life = false;
  ab.cover = 0; t.put(a, e.x + 20, e.y); t.lineUp(e);
  g._abStrikeSpot = () => [e.x + 50, e.y];       // (8.2.14: within 25 steps of that creature)
  t.played.length = 0; ab.grace = 1; g.input('space');
  delete g._abStrikeSpot;
  out.lightningCase = t.played.some((n) => /thunder/.test(n)) && a.charge === 0 && a.storm > 0;
  // Nothing in reach: nothing at all (11.9.0; a click until then).
  ab.cover = 0; g.playerPos = [5000, 5000]; g.updateAbyss(1 / 30);
  t.played.length = 0; g.input('space'); out.quiet = !t.played.length;
  // The odds.
  const n = { 5: 0, 7: 0, 10: 0, 20: 0, 30: 0, 60: 0 };
  for (let i = 0; i < 40000; i++) n[mod.rollReward()] += 1;
  out.odds = n;
  const nc = { 5: 0, 8: 0, 10: 0, 20: 0, 30: 0, 60: 0 };
  for (let i = 0; i < 40000; i++) nc[mod.rollReward(Math.random(), mod.AB_CHAOS_REWARDS)] += 1;
  out.chaosOdds = nc;
  out.creaturesFor = [0, 2, 3, 6, 9, 12, 30].map((k) => mod.creaturesFor(k));
  return out;
});
check(cases.hum && cases.knock >= 1, 'a case hums where it stands, and knocks as you close in');
check(cases.bell === 1, 'beside it and facing it, the bell rings once');
check(cases.smash && cases.time === 15 && cases.timeFromAbove === 15 && !cases.said.some((s) => /more seconds/.test(s)), 'the attack smashes it: the clock is set back to fifteen seconds for the next case, never more (8.5.9, Russell), and the voice does not say how much (8.0.4): ' + JSON.stringify([cases.time, cases.timeFromAbove, cases.said]));
check(cases.roar[0] === 1 && cases.roar[1] === 0 && cases.roar[2] && cases.charge[0] === 0 && cases.charge[1] === 0 && cases.roaring[0] && cases.roaring[1] === 0 && cases.waited,
  'the smash is heard by a creature within ten steps, not one beyond: the nearest roars, and for a second none of them moves (8.5.8, Russell): ' + JSON.stringify([cases.roar, cases.roaring]));
check(cases.charging > 0 && cases.charging <= 3 && cases.closer && cases.chargeOver, 'then it charges for three seconds, and its charge ends: ' + JSON.stringify(cases.charging));
check(cases.refilled === 3, 'a new case appears in its place, so three are always around');
check(cases.coveredSmash, 'a smash under the lightning\'s cover brings no charge');
check(cases.lightningCase, 'a lightning case sends a strike, and the creatures run to it instead of you');
check(cases.quiet, 'with nothing in reach, the attack is silent: there is no weapon here (11.9.0)');
const o = cases.odds; const sh = (k) => o[k] / 40000;
check(o[10] === 40000 && o[5] === 0 && o[7] === 0 && o[20] === 0 && o[30] === 0 && o[60] === 0, 'every case starts at 10 seconds (8.2.14; 7 in 8.2.13, 5 in 8.2.11), never 20, 30 or 60: ' + JSON.stringify(o));
{ const oc = cases.chaosOdds; const sc = (k) => oc[k] / 40000;
  check(oc[8] === 40000, '(9.1.34) in Chaos every case gives 8 seconds: ' + JSON.stringify(oc)); }
check(JSON.stringify(cases.creaturesFor) === JSON.stringify([10, 10, 10, 11, 11, 12, 16]), 'ten creatures at first, one more every five cases (8.4.36; 8.1.0 to 8.4.35: three, one more every three): ' + JSON.stringify(cases.creaturesFor));

// ------------------------------------------------------------------ 8.1.0: harder long runs, Chaos's stages unchanged
{
  const M = await import('../js/modes/abyss.js');
  check(M.creaturesFor(50) === 20 && M.creaturesFor(49) === 19 && M.creaturesFor(100) === 30 && M.creaturesFor(300) === 30, 'twenty creatures at case 50 (8.4.36), thirty from case 100 on (9.1.4)');
  check(M.creaturesFor(300, true) === 20 && M.creaturesFor(0, true) === 10 && M.creaturesFor(8, true) === 11, 'in Chaos\'s Abyss stages too: ten at first, at most twenty (8.4.36)');
  check(JSON.stringify([1, 5, 6, 12, 30, 60].map((k) => M.caseReward(k))) === JSON.stringify([10, 10, 11, 12, 15, 20]), 'a case\'s time starts at 10 seconds (8.2.14; 7 in 8.2.13, 5 in 8.2.11 and 8.2.12) and grows gently: one second more every six cases (8.1.4)');
  check(JSON.stringify(M.strikeGap(30, true)) === JSON.stringify(M.strikeGap(30)) && JSON.stringify(M.strikeGap(6, true)) === JSON.stringify([8, 12]), '(9.1.47) in Chaos too, lightning never more than 12 seconds apart');
  check(M.AB_LIGHTNING_CASE === 0.3 && M.lightningCaseOdds(false) === 0.3 && M.lightningCaseOdds(true) === 0.3, 'lightning in three cases in ten, in Chaos too (8.1.4)');
  const ring = [0, 3, 30, 60].map((k) => M.caseRing(k));
  check(JSON.stringify(ring) === JSON.stringify([[25, 55], [25, 55], [25, 55], [25, 55]]), 'in The Abyss itself new cases stay eight to eighteen steps off for the whole run (8.5.11, Russell; a step further every three cases from 8.1.0): ' + JSON.stringify(ring));
  check(JSON.stringify([0, 3, 30, 60].map((k) => M.caseRing(k, true))) === JSON.stringify([[25, 55], [25, 55], [25, 55], [25, 55]]), '(9.1.47) in Chaos\'s Abyss levels, and below the Edge, they never appear further off either');
  const ok = [0, 3, 30, 60, 300].every((k) => { const [, hi] = M.caseRing(k); const range = M.caseRange(k); return range > hi && M.caseFar(k) > range + 30 && Math.abs((1 - hi / range) - (1 - 55 / 70)) < 1e-9; });
  check(ok && M.caseRange(0) === 70 && M.caseFar(0) === 110, 'their hum carries further in step, the furthest as loud as at the start, and they are let go further off');
}


// ------------------------------------------------------------------ endless, the report
const far = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const ab = g.ab;
  t.calm(); g.playerPos = [0, 0]; g._turnStop(); g._face(0, true);
  for (const x of ab.creatures) t.put(x, 9000, 9000);
  t.played.length = 0;
  for (let i = 0; i < 80; i++) { ab.grace = 1; g.input('up'); g.frame(1 / 30); }
  const out = { y: g.playerPos[1], boundary: t.played.includes('boundary') };
  out.creaturesNear = ab.creatures.every((c) => Math.hypot(c.x - g.playerPos[0], c.y - g.playerPos[1]) < 110);
  const caseFar = (await import('./js/modes/abyss.js')).caseFar(ab.smashed);   // (8.1.0: cases are let go further off as the tiers go up)
  out.casesNear = ab.cases.filter((c) => !c.smashed).every((c) => Math.hypot(c.x - g.playerPos[0], c.y - g.playerPos[1]) <= caseFar);
  t.said.length = 0; g.input('enter'); out.report = t.said[t.said.length - 1];
  out.reportHolds = !!g.ab.hold; g.ab.hold = null;     // (9.1.4: everything waits while the report is read; tests/web914.mjs. The test goes on at once.)
  out.canSay = window.__el.speech.bella ? window.__el.speech.bella.canSay(out.report) : null;
  out.canSayCaught = window.__el.speech.bella ? ['Caught. 2 lives left.', '10 more seconds.', '1 more minute.'].every((x) => window.__el.speech.bella.canSay(x)) : null;
  return out;
});
check(Math.abs(far.y + 240) < 0.01 && !far.boundary, 'the abyss has no edge: eighty steps north, and no boundary');
check(far.creaturesNear && far.casesNear, 'creatures and cases are always around you, wherever you go');
check(/^Glass cases: 3\. 3 lives left\. Clock (?:\d+ minutes?(?: \d+ seconds?)?|\d+ seconds?)\. Facing north\.$/.test(far.report), 'the report: ' + far.report);
check(far.canSay !== false && far.canSayCaught !== false, 'the report and the mode\'s lines are all in the recorded voice: ' + JSON.stringify([far.canSay, far.canSayCaught]));

// ------------------------------------------------------------------ catches and the end
const end = await page.evaluate(() => {
  const g = window.__el.game; const t = window.__t; const ab = g.ab;
  const out = {};
  t.calm();
  const c = ab.creatures[0];
  // (The others well apart, so the three steps they keep from one another move no one: 6.3.1.)
  ab.creatures.forEach((x, i) => t.put(x, g.playerPos[0] + 30 * (i + 1), g.playerPos[1] + 40));
  t.put(c, g.playerPos[0], g.playerPos[1] + 1); t.said.length = 0;
  g.updateAbyss(1 / 30);
  out.first = [ab.lives, t.said.slice(), Math.hypot(c.x - g.playerPos[0], c.y - g.playerPos[1])];
  out.allStill = ab.creatures.every((x) => x.charge === 0 && x.storm === 0 && x.move === 0);
  // The grace: no second catch at once.
  for (const x of ab.creatures) if (x !== ab.creatures[1]) t.put(x, x.x + 60, x.y + 60);
  t.put(ab.creatures[1], g.playerPos[0], g.playerPos[1] + 1); g.updateAbyss(1 / 30);
  out.grace = ab.lives;
  ab.grace = 0; g.updateAbyss(1 / 30); out.second = ab.lives;
  ab.grace = 0; for (const x of ab.creatures) if (x !== ab.creatures[2]) t.put(x, x.x + 60, x.y - 60);
  t.put(ab.creatures[2], g.playerPos[0], g.playerPos[1] + 1); g.updateAbyss(1 / 30);
  out.state = g.state; out.over = t.said.slice(-1)[0];
  out.loops = t.loops();
  return out;
});
check(end.first[0] === 2 && end.first[1].includes('Caught. 2 lives left.') && end.first[2] >= 44.9, 'a catch costs a life, and the creature is thrown far off: ' + JSON.stringify(end.first));
check(end.allStill && end.grace === 2 && end.second === 1, 'the others hold still, and there is a moment\'s grace before another catch');
check(end.state === 'game_over' && /^Game Over\. You smashed 3 glass cases\. /.test(end.over), 'the third catch ends the run; the score is the cases smashed: ' + end.over);
check(!end.loops.length, 'nothing is left playing after the run: ' + end.loops.join(', '));

const timeUp = await page.evaluate(() => {
  const g = window.__el.game; const t = window.__t;
  t.start('abyss'); t.calm();
  for (const x of g.ab.creatures) t.put(x, 9000, 9000);
  g.timeLeft = 0.5; t.frames(1.0);
  return [g.state, t.said.slice(-1)[0]];
});
check(timeUp[0] === 'game_over' && /^Time up\. You smashed 0 glass cases\. /.test(timeUp[1]), 'when the clock runs out: ' + timeUp[1]);

// ------------------------------------------------------------------ Chaos
const chaos = await page.evaluate(() => {
  const g = window.__el.game; const t = window.__t;
  t.start('chaos', ['abyss', 'abyss', 'standard']);
  const ab = g.ab;
  const out = { state: g.state, chaos: ab && ab.chaos, quota: ab && ab.quota, lives: ab && ab.lives, cover: ab && ab.cover,
    thunder: t.played.some((n) => /thunder/.test(n)), saidLevel: t.said.some((s) => /Abyss|Level/.test(s)) };
  // The creatures wander here too, never toward you, never within three steps.
  { const c0 = ab.creatures[0]; ab.cover = 0; for (const s of ab.creatures) s.storm = 0;
    t.put(c0, g.playerPos[0], g.playerPos[1] - 12); c0.heading = Math.PI; c0.turnIn = 1e9;
    let nearest = 1e9; const p0 = [c0.x, c0.y];
    for (let f = 0; f < 90; f++) { g.updateAbyss(1 / 30); nearest = Math.min(nearest, Math.hypot(c0.x - g.playerPos[0], c0.y - g.playerPos[1])); }
    out.chaosWander = { moved: Math.hypot(c0.x - p0[0], c0.y - p0[1]), nearest, hunting: c0.moving }; }
  t.calm(); const ticks0 = g.timeLeft; for (const x of ab.creatures) t.put(x, 9000, 9000);
  t.frames(1.0); out.ticks = +(ticks0 - g.timeLeft).toFixed(2);
  // A case adds to the chaos clock.
  const c = ab.cases[0]; c.value = 30; c.lightning = false; t.lineUp(c);
  const tc = g.timeLeft; g.input('space'); out.caseTime = +(g.timeLeft - tc).toFixed(2);
  // The rest of the quota.
  while (!ab.exit) { const d = ab.cases.find((x) => !x.smashed); d.lightning = false; t.lineUp(d); ab.cover = 1; g.input('space'); }
  out.exitLoops = t.loops();
  out.creatures = ab.creatures.length;
  const t1 = g.timeLeft; t.frames(2.0); out.runs = g.timeLeft < t1 - 1.5;
  g.input('enter'); out.report = t.said[t.said.length - 1];
  const pts = g.chaosPoints;
  const ex = ab.exit; g.playerPos = [ex.pos[0], ex.pos[1] + 4.5]; g._turnStop(); g._face(0, true); g.input('up');
  out.gap = g.state; out.points = g.chaosPoints - pts;
  g.chaosPlayed = 8 * 60 + 1;     // (9.1.32: by the time played)
  t.frames(1.0);
  const ab2 = g.ab;
  out.second = { state: g.state, quota: ab2 && ab2.quota, count: g.chaosAbyssCount };
  // A catch costs 25 of the run's one health bar (6.2.0), not a life.
  t.calm(); const hp0 = g.towerHp; ab2.grace = 0; t.put(ab2.creatures[0], g.playerPos[0], g.playerPos[1] + 1); g.updateAbyss(1 / 30);
  out.stageLives = [hp0, g.towerHp, ab2.lives];
  g.towerHp = 30;
  ab2.grace = 0; t.put(ab2.creatures[1], g.playerPos[0], g.playerPos[1] + 1); g.updateAbyss(1 / 30);
  out.low = t.said.slice(-1)[0];
  ab2.grace = 0; t.put(ab2.creatures[2], g.playerPos[0], g.playerPos[1] + 1); g.updateAbyss(1 / 30);
  out.end = [g.state, t.said.slice(-1)[0]];
  return out;
});
check(chaos.state === 'abyss' && chaos.chaos && (chaos.quota === 3 || chaos.quota === 4) && chaos.lives === 3, 'Chaos has Abyss stages: a quota of 3 or 4 the first time, three lives: ' + JSON.stringify([chaos.quota, chaos.lives]));
check(chaos.chaosWander.moved > 1 && chaos.chaosWander.nearest >= 9 - 1e-6 && !chaos.chaosWander.hunting, 'in Chaos too, the creatures wander while you are still, never within three steps: ' + JSON.stringify(chaos.chaosWander));
check(chaos.thunder && chaos.cover > 4.9 && !chaos.saidLevel, 'lightning strikes the moment you arrive, and nothing says which stage it is');
check(chaos.ticks > 0.9 && chaos.caseTime === 0, 'the chaos clock runs, and a case gives no time (10.0.0)');
check(chaos.exitLoops.length === 2 && chaos.exitLoops.includes('exit_morse') && chaos.exitLoops.some((n) => /^event_amb_file_/.test(n)) && chaos.creatures === 0, 'the quota smashed, every creature goes and the exit is heard over the abyss\'s own air, which plays on (6.3.7): ' + chaos.exitLoops.join(', '));
check(chaos.runs && /^All [34] glass cases\. \d+ health\. \d+ shots?\. \d+ items?\. Clock (?:\d+ minutes?(?: \d+ seconds?)?|\d+ seconds?)\. \d+ points total\. Facing north\.$/.test(chaos.report), '(10.0.15) the clock runs on until you reach the exit; the report: ' + chaos.report);
check(chaos.gap === 'chaos_gap' && chaos.points === 20, 'through the exit: twenty points, and the next stage');
check(chaos.second.state === 'abyss' && [7, 8].includes(chaos.second.quota) && chaos.second.count === 5, '(9.1.32) eight minutes in, an Abyss stage wants four cases more: ' + JSON.stringify(chaos.second));
check(chaos.stageLives[1] === chaos.stageLives[0] - 25 && chaos.stageLives[2] === 3, 'in Chaos a catch costs 25 of the run\'s health, not a life: ' + JSON.stringify(chaos.stageLives));
check(chaos.low === 'Health low. 5.', 'falling low, the voice says so: ' + chaos.low);
check(chaos.end[0] === 'game_over' && /^Caught\. You scored \d+ points\. /.test(chaos.end[1]), 'losing all three ends the chaos run: ' + chaos.end[1]);

// ------------------------------------------------------------------ 6.3.2: lightning grows in Chaos too; spacing over time
const grow = await page.evaluate(() => {
  const g = window.__el.game; const t = window.__t; const out = {};
  // A Chaos Abyss level, six cases in (two tiers): the next strike is 8 to 14 seconds off.
  t.start('chaos', ['abyss', 'abyss', 'standard']);
  const ab = g.ab; out.chaos = !!(ab && ab.chaos);
  out.trials = [];
  for (let k = 0; ab && k < 5; k++) { ab.smashed = 6; ab.nextStrike = 0; ab.duck = 0; const st = g.state; g.updateAbyss(1 / 30); out.trials.push([st, g.state, g.ab === ab, ab.smashed, +ab.nextStrike.toFixed(2)]); }
  out.next = out.trials.length ? Math.min(...out.trials.map((x) => x[4])) : null;
  out.nextHi = out.trials.length ? Math.max(...out.trials.map((x) => x[4])) : null;
  // The mode itself, seven creatures, a minute of walking and lightning: they keep
  // three steps apart, none is lost, nothing goes astray.
  t.start('abyss');
  const b = g.ab; b.smashed = 50; g.timeLeft = 999;   // (8.4.36: twenty, the most there are; 8.1.0 to 8.4.35: case 21, ten)
  g._abFillCreatures(); g.updateAbyss(1 / 30);
  let worst = 1e9; let lost = 0; let bad = 0; let tooNear = 0; const n0 = b.creatures.length;
  // Keeping apart, watched: it never moves a creature that is not hunting you nearer
  // to you than three steps.
  const keepApart = g._abKeepApart.bind(g);
  g._abKeepApart = () => {
    const calm = b.creatures.filter((c) => c.charge <= 0 && c.move <= 0).map((c) => [c, Math.hypot(c.x - g.playerPos[0], c.y - g.playerPos[1])]);
    keepApart();
    for (const [c, d0] of calm) { const d1 = Math.hypot(c.x - g.playerPos[0], c.y - g.playerPos[1]); if (d1 < 9 && d1 < d0 - 1e-6) tooNear += 1; }
  };
  for (let f = 0; f < 30 * 60; f++) {
    b.grace = 5; if (g.timeLeft < 900) g.timeLeft = 999;
    if (f % 15 === 0) { g.playerPos = [g.playerPos[0] + 1.5 * Math.sin(f / 200), g.playerPos[1] - 1.5]; g._abHeard(f % 90 === 0); }
    g.updateAbyss(1 / 30);
    const cs = b.creatures;
    if (cs.length < n0) lost += 1;
    for (const c of cs) {
      if (!Number.isFinite(c.x) || !Number.isFinite(c.y)) bad += 1;
    }
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) worst = Math.min(worst, Math.hypot(cs[i].x - cs[j].x, cs[i].y - cs[j].y));
  }
  Object.assign(out, { n0, worst, lost, bad, tooNear });
  g._abKeepApart = keepApart;
  // A creature wandering three steps off, another charging past right beside it:
  // keeping apart moves the charging one, never the wanderer toward you.
  t.calm(); g.playerPos = [0, 0];
  const [w, k] = b.creatures; for (const c of b.creatures.slice(2)) t.put(c, 200, 200);
  t.put(w, 0, -9.2); t.put(k, 0.5, -9.6); k.charge = 1;
  const keep = []; for (let f = 0; f < 3; f++) { b.grace = 1; g.updateAbyss(1 / 30); keep.push(Math.hypot(w.x, w.y)); }
  out.keep = Math.min(...keep);
  t.menu();
  return out;
});
check(grow.chaos && grow.next >= 8 - 0.04 && grow.nextHi <= 12 && grow.trials.every((x) => x[0] === 'abyss'), 'in a Chaos Abyss level too, the lightning comes less often as cases are smashed (six cases in, two tiers: 8 to 12 seconds): ' + JSON.stringify(grow.trials.map((x) => x[4])));
check(grow.n0 === 20 && grow.lost === 0 && grow.bad === 0, 'twenty creatures (8.4.36) through a minute of walking and lightning: none lost, none astray: ' + JSON.stringify([grow.n0, grow.lost, grow.bad]));
check(grow.worst >= 8.9, 'and they keep three steps apart all the while: ' + grow.worst.toFixed(2));
check(grow.tooNear === 0 && grow.keep >= 9 - 0.6, 'keeping apart never eases a creature that is not hunting you in toward you: ' + JSON.stringify([grow.tooNear, +grow.keep.toFixed(2)]));

{
  // Played: a long run's new cases still appear in the ring they began in (8.5.11), and are heard.
  const far81 = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const M = await import('./js/modes/abyss.js');
    t.start('abyss'); const ab = g.ab; ab.smashed = 30; g.timeLeft = 999;
    for (const c of [...ab.cases]) g._abDropCase(c);
    g._abFillCases(); g.updateAbyss(1 / 30);
    const ds = ab.cases.map((c) => Math.hypot(c.x - g.playerPos[0], c.y - g.playerPos[1]));
    const heard = ab.cases.every((c) => !!c.voice);
    let l = 0; for (let i = 0; i < 4000; i++) { const c = g._abNewCase(); if (c.lightning) l += 1; g._abDropCase(c); }
    t.menu();
    return { ds, heard, l: l / 4000 };
  });
  check(far81.ds.every((d) => d >= 24.9 && d <= 55.1) && far81.heard, 'at case 30 the cases still appear 25 to 55 units off (8.5.11), and every one is heard: ' + far81.ds.map((d) => d.toFixed(1)).join(', '));
  check(Math.abs(far81.l - 0.3) < 0.03, 'about three cases in ten hold lightning: ' + far81.l.toFixed(3));
}

{
  // 8.1.3: under the lightning's cover, creatures running to the strike cannot catch you;
  // and a replacement for a creature left far behind appears out of hearing.
  const st = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const M = await import('./js/modes/abyss.js');
    t.start('abyss'); const ab = g.ab; ab.smashed = 21; g._abFillCreatures(); g.timeLeft = 999;
    let caught = 0; const orig = g._abCaught.bind(g); g._abCaught = () => { caught += 1; ab.grace = 99; };
    for (let k = 0; k < 120; k++) {
      ab.grace = 0; ab.cover = 0; g.playerPos = [0, 0];
      for (const c of ab.creatures) { const a = Math.random() * 6.283; const d = 6 + Math.random() * 12; c.x = Math.sin(a) * d; c.y = -Math.cos(a) * d; c.charge = 0; c.storm = 0; c.move = 0; }
      ab.nextStrike = 0; g.updateAbyss(1 / 30);
      g._face(Math.random() * 6.283, true);
      for (let s = 0; s < 19 && ab.cover > 0; s++) { g.stride = { dir: 'up', every: 1e9, t: 0 }; g.strideStepping = 'up'; g.input('up'); g.strideStepping = null; g.stride = null; for (let f = 0; f < 6; f++) g.updateAbyss(1 / 30); }
    }
    // One not running to the lightning still catches you.
    // (8.9.3: the others are stood well away first. Left crowded round you, they now and then pushed this
    // one out of reach before it caught you, since creatures keep three steps apart, and the check failed
    // by chance about one run in four.)
    ab.creatures.slice(1).forEach((c, i) => { c.x = g.playerPos[0] + 60 * Math.sin(i); c.y = g.playerPos[1] + 80 + 12 * i; c.charge = 0; c.storm = 0; c.move = 0; });
    ab.cover = 0; ab.grace = 0; const c0 = ab.creatures[0]; c0.storm = 0; c0.charge = 1; c0.x = g.playerPos[0] + 0.5; c0.y = g.playerPos[1];
    g.updateAbyss(1 / 30); const huntCatch = caught;
    g._abCaught = orig;
    // Replacements: drop every creature far behind, and see where the new ones wake.
    for (const c of ab.creatures) { c.x = 5000; c.y = 5000; }
    g._abFillCreatures();
    const ds = ab.creatures.map((c) => Math.hypot(c.x - g.playerPos[0], c.y - g.playerPos[1]));
    t.menu();
    return { caughtUnderCover: huntCatch - 1, huntCatch, ds, far: M.AB_REPLACE_SPAWN, heard: M.AB_CREATURE_RANGE };
  });
  check(st.caughtUnderCover === 0 && st.huntCatch === 1, 'under the lightning, running among ten crowded creatures 120 times: none running to the strike catches you, and a hunting one still does (8.1.3): ' + JSON.stringify([st.caughtUnderCover, st.huntCatch]));
  check(st.ds.length === 14 && st.ds.every((d) => d >= st.far[0] - 0.1 && d <= st.far[1] + 0.1 && d > st.heard), 'a creature left far behind is replaced out of hearing, 27 to 33 steps off (8.1.3): ' + st.ds.map((d) => d.toFixed(0)).join(', '));
}

{
  // 8.1.4: under the lightning no creature comes any nearer to you; your walking steps are soft.
  const lt = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t;
    t.start('abyss'); const ab = g.ab; ab.smashed = 12; g._abFillCreatures(); g.timeLeft = 999;
    const orig = g._abCaught.bind(g); g._abCaught = () => { ab.grace = 99; };
    let closer = 0; let n = 0;
    for (let k = 0; k < 100; k++) {
      g.playerPos = [0, 0]; ab.cover = 0; ab.grace = 0;
      for (const c of ab.creatures) { const a = Math.random() * 6.283; const d = 9 + Math.random() * 40; c.x = Math.sin(a) * d; c.y = -Math.cos(a) * d; c.charge = 0; c.storm = 0; c.move = 0; }
      const d0 = ab.creatures.map((c) => Math.hypot(c.x, c.y)); const low = d0.slice();
      ab.nextStrike = 0; g.updateAbyss(1 / 30);
      for (let f = 0; f < 150; f++) { g.updateAbyss(1 / 30); ab.creatures.forEach((c, i) => { low[i] = Math.min(low[i], Math.hypot(c.x, c.y)); }); }
      ab.creatures.forEach((c, i) => { n += 1; if (low[i] < d0[i] - 0.05) closer += 1; });
    }
    g._abCaught = orig;
    // Walking and running steps: their loudness.
    const a = window.__el.audio; const vols = []; const play = a.play; a.play = (name, o) => { if (/^ut_glass_step_/.test(name) && !(o && o.at)) vols.push(o && o.volume); return play.call(a, name, o); };
    for (const x of ab.creatures) t.put(x, 900, 900);
    g.input('up'); g.stride = { dir: 'up', every: 1e9, t: 0 }; g.strideStepping = 'up'; g.input('up'); g.strideStepping = null; g.stride = null;
    a.play = play; t.menu();
    return { n, closer, vols };
  });
  check(lt.n === 1200 && lt.closer === 0, `under the lightning, no creature ever comes nearer to you, even one on your far side from the strike (8.1.4): ${lt.closer} of ${lt.n}`);
  check(lt.vols[0] === 0.5 && lt.vols[1] === 1, 'your walking steps on the glass are softer than running ones (8.1.4): ' + JSON.stringify(lt.vols));
}

{
  // 8.1.6: walking away leaves a creature behind, and you hear it fall behind.
  const wk = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const M = await import('./js/modes/abyss.js');
    t.start('abyss'); const ab = g.ab; ab.nextStrike = 999; ab.cover = 0; ab.grace = 0; g.timeLeft = 999;
    for (const c of ab.cases) c.x += 5000;
    const [c, ...rest] = ab.creatures; for (const o of rest) t.put(o, 4000, 4000);
    g.playerPos = [0, 0]; g._face(0, true); t.put(c, 0, 6); c.move = 0; c.charge = 0; c.storm = 0;
    let caught = false; const orig = g._abCaught.bind(g); g._abCaught = () => { caught = true; ab.grace = 99; };
    const lvl = () => { const [l, r] = g._abLevels([c.x, c.y], M.AB_IDLE_GAIN, M.AB_CREATURE_RANGE, true); return Math.max(l, r); };
    let heard = 0; let first = null;
    for (let s = 1; s <= 12; s++) { g.input('up'); if (c.move > 0) heard += 1; for (let f = 0; f < 15; f++) g.updateAbyss(1 / 30); if (s === 1) first = lvl(); }
    const last = lvl(); const apart = Math.hypot(c.x - g.playerPos[0], c.y - g.playerPos[1]) / 3;
    g._abCaught = orig; t.menu();
    return { caught, heard, apart, ratio: last / first, far: M.quietFade(60, 75), q12: M.quietFade(36, 75), q6: M.quietFade(18, 75) };
  });
  // (8.4.36: since 8.4.35 a creature keeps pace with a brisk walk, at four fifths of it, so it hears
  // most of the steps now; it still falls behind, out of a walk's hearing, and never catches you.)
  check(!wk.caught && wk.heard >= 6 && wk.apart > 4, `walking away briskly from a creature two steps behind: it follows most of the way (${wk.heard} of 12 steps heard), but falls behind, ${wk.apart.toFixed(1)} steps after twelve, and never catches you (8.4.35)`);
  check(wk.ratio < 0.45 && Math.abs(wk.q6 - 0.5) < 0.01 && Math.abs(wk.q12 - 0.25) < 0.01 && wk.far > 0.05, `and you hear it fall behind: its breathing half as loud by six steps, a quarter by twelve, still faint at twenty (${wk.ratio.toFixed(2)} of its first level)`);
}

// ------------------------------------------------------------------ 8.2.14: prowling, the strike's reach, no growl under lightning
{
  const pr = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const M = await import('./js/modes/abyss.js');
    t.start('abyss'); const ab = g.ab; t.calm(); g.playerPos = [0, 0];
    const orig = g._abCaught.bind(g); let caught = 0; g._abCaught = () => { caught += 1; ab.grace = 99; };
    const out = { pull: M.AB_STRIKE_PULL, keep: M.AB_PROWL_KEEP, after: M.AB_PROWL_AFTER };
    const [a, b, c] = ab.creatures; const dOf = (o) => Math.hypot(o.x - g.playerPos[0], o.y - g.playerPos[1]);
    // Before the first case: an idle creature never comes nearer.
    t.put(a, 0, -60); t.put(b, 60, 0); t.put(c, -60, 0);
    t.frames(10);
    out.before = Math.min(dOf(a), dOf(b), dOf(c)) >= 59.9;
    // From the first case on: it prowls toward you, slowly, and stops ten steps off.
    // (8.9.3: with ten creatures since 8.4.36, the other seven are stood far to the south for the pace's
    // four seconds; one of them near this one pushed it along now and then, and the check failed by chance.)
    ab.smashed = 1; t.put(a, 0, -60); t.put(b, 60, 0); t.put(c, -60, 0);
    ab.creatures.slice(3).forEach((x, i) => t.put(x, -90 + 30 * i, 95));
    const d0 = dOf(a); t.frames(4.0); const d1 = dOf(a);
    out.pace = (d0 - d1) / 4.0;                       // units a second: the wandering pace, 1.5
    out.quiet = a.wandering === true && a.creeping === false && !/hunt/.test(a.note || '');
    t.frames(40.0);
    out.stops = [dOf(a), dOf(b), dOf(c)];
    out.never = caught === 0;
    // Under the lightning's cover it does not prowl, and one the strike does not draw cannot catch you.
    t.put(a, 0, -60); t.put(b, 0, 1.0); t.put(c, -200, 0);
    g._abStrikeSpot = () => [0, -100];                 // a: 40 from it (drawn); b: 101 (not); c: far
    ab.nextStrike = 0; ab.grace = 0; g.updateAbyss(1 / 30); delete g._abStrikeSpot; ab.nextStrike = 1e9;
    out.drawn = [a.storm > 0, b.storm > 0, c.storm > 0];
    const notes = new Set(); const cb = dOf(c); let nearer = false;
    for (let f = 0; f < 120; f++) { ab.grace = 0; g.updateAbyss(1 / 30); if (a.note) notes.add(a.note.replace(/^.*ab_/, 'ab_')); if (dOf(c) < cb - 0.05) nearer = true; }
    out.stormSound = [...notes];
    out.coverCatch = caught; out.cNotNearer = !nearer; out.coverLeft = ab.cover;
    // The cover over: beside you and not hunting, it has you (as ever).
    t.put(b, 0, 1.0); ab.cover = 0; ab.grace = 0; g.updateAbyss(1 / 30); out.afterCover = caught;
    // A growl still means it has heard you: a running step in hearing.
    ab.grace = 99; t.put(a, 0, 30); t.put(b, 400, 0); t.put(c, -400, 0);
    g._face(0, true); g.stride = { dir: 'up', every: 1e9, t: 0 }; g.strideStepping = 'up'; g.input('up'); g.strideStepping = null; g.stride = null; t.frames(0.2);
    out.huntSound = (a.note || '').replace(/^.*ab_/, 'ab_');
    g._abCaught = orig; t.menu();
    return out;
  });
  check(pr.pull === 75 && pr.keep === 30 && pr.after === 1, '8.2.14: a strike draws the creatures within 25 steps of it; an idle creature prowls to ten steps from you, from the first case on');
  check(pr.before, 'before the first case, no creature comes any nearer to you by itself');
  check(pr.pace > 1.3 && pr.pace < 1.7 && pr.quiet, `from the first case on, one that is not hunting prowls toward you at the wandering pace, breathing, its steps faint (${pr.pace.toFixed(2)} units a second)`);
  check(pr.stops.every((d) => d >= 20.9 && d <= 31) && pr.never, 'it stops ten steps off and wanders there, never nearer by prowling, and never has you by itself: ' + pr.stops.map((d) => d.toFixed(1)).join(', '));
  check(pr.drawn[0] && !pr.drawn[1] && !pr.drawn[2], 'a strike draws only the creatures within 25 steps of where it lands: ' + JSON.stringify(pr.drawn));
  check(pr.stormSound.length > 0 && !pr.stormSound.some((n) => /hunt/.test(n)), 'one running to the lightning does not growl: its breathing and footsteps only (' + pr.stormSound.join(', ') + ')');
  check(pr.coverCatch === 0 && pr.cNotNearer, 'while the cover lasts, one the strike did not draw cannot catch you, even beside you, and does not prowl');
  check(pr.afterCover === 1, 'the cover over, a creature you are standing on has you, as ever');
  check(pr.huntSound === 'ab_creature_hunt', 'a growl still means a creature has heard you: a running step in hearing (' + pr.huntSound + ')');
}

check(!errors.length, 'no page errors ' + errors.join(' | '));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
