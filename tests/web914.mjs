// Web 9.1.4 (Russell, 14 December 2026):
//  - The Cursed Park: the slide's repeat rush catches you as its sound reaches the bottom, however near
//    it stood when the rush began; ride speed, the bucket and the waves grow to level 10 (was 8).
//  - The Abyss: at most thirty creatures; everything holds still while the report is read; a case
//    smashed while the countdown speaks cuts its line off; the board is reset (The Cursed Park's too).
//  - Events: the game no longer adds "With turning, your clock is ..." after a description.
// Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/web914.mjs http://localhost:8790
// It cannot hear: it checks what plays, when, and what the game does.

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8790';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => { window.__elNoChests = true; });
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 180000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
await page.evaluate(() => {
  const g = window.__el.game; const a = window.__el.audio;
  const t = window.__t = { said: [], played: [], clock: 0 };
  const play = a.play.bind(a);
  // (Timed on the run's own clock: the page's own frames run on between the test's.)
  a.play = (name, opts) => { t.played.push([name, g.cp ? g.cp.clock : t.clock]); return play(name, opts); };
  const speak = g.tts.speak.bind(g.tts);
  g.tts.speak = (text, o) => { if (text) t.said.push(text); return speak(text, o); };
  // Frames of uneven length, as a real screen gives them, so nothing lands on a round number by luck.
  let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  t.frames = async (seconds) => { let left = seconds; let i = 0; while (left > 1e-9) { const dt = Math.min(left, 1 / 60 * (0.7 + 0.6 * rnd())); g.frame(dt); t.clock += dt; left -= dt; if (++i % 30 === 0) await new Promise((r) => setTimeout(r, 1)); } };
  t.start = (key) => { if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); } g.menuIndex = g._menuGoto(key); g.input('enter'); g.frame(1 / 30); };
});

// ------------------------------------------------------------------ The Cursed Park
let r = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  const cp0 = await import('./js/modes/cursedpark.js');
  t.start('cursed');
  const cp = g.cp; cp.lives = 40;
  for (const x of cp.rides) { x.alive = false; if (x.voice) x.voice.stop(); } cp.rides = []; cp.lvl.queue = []; cp.grace = 0;
  const ride = g._cpWake('slide', 0); ride.pos = [0.4, -20]; g.playerPos = [0, 0];
  t.played.length = 0;
  await t.frames(22);
  const ev = t.played.filter(([n]) => n === 'ut_slide' || n === 'player_hit');
  out.gaps = [];
  for (let i = 0; i + 1 < ev.length; i++) if (ev[i][0] === 'ut_slide' && ev[i + 1][0] === 'player_hit') out.gaps.push(+(ev[i + 1][1] - ev[i][1]).toFixed(2));
  out.stood = Math.hypot(ride.pos[0], ride.pos[1]) < 0.01;
  out.lives = cp.lives;
  // A step aside during the rush still saves you.
  cp.grace = 0; ride.phase = 'approach'; ride.rest = 0; ride.rush = null; ride.pos = [0, -10]; g.playerPos = [0, 0];
  await t.frames(0.3); const l = cp.lives; g.playerPos = [6, 0]; await t.frames(3.2);
  out.aside = cp.lives === l;
  // The speed limit: level 10.
  out.top = cp0.CP_SPEED_TOP;
  out.speeds = [8, 9, 10, 11, 25].map((lv) => { cp.level = lv; return g._cpSpeed(); }).join(',');
  out.hard = [8, 10, 14].map((lv) => { cp.level = lv; return g._cpHardness(); }).join(',');
  g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu();
  return out;
});
check(r.gaps.length >= 3 && r.gaps.every((x) => x >= 2.9 && x <= 3.1), `the slide, with you standing still: every rush catches you as its three-second sound reaches the bottom, the repeat rushes too (${r.gaps.join(', ')} seconds; ${40 - r.lives} hits)`);
check(r.stood, 'after a rush the slide stands where you stood (the case that used to catch you at once)');
check(r.aside, 'a step aside during the rush still saves you');
check(r.top === 10 && r.speeds === '4.75,5,5.25,5.25,5.25' && r.hard === '8,10,10', `ride speed grows to level 10: 4.75 at level 8, 5 at 9, 5.25 from 10 on (${r.speeds}); the bucket and waves with it (${r.hard})`);

// ------------------------------------------------------------------ The Abyss
r = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  const ab0 = await import('./js/modes/abyss.js');
  out.creatures = [0, 49, 50, 60, 99, 100, 150].map((n) => ab0.creaturesFor(n)).join(',');
  out.chaos = [0, 8, 100].map((n) => ab0.creaturesFor(n, true)).join(',');
  t.start('abyss'); g.input('enter');     // (The Abyss's own small menu: The Abyss is its first entry)
  await t.frames(0.5);
  const ab = g.ab;
  // The report: everything waits.
  const c = ab.creatures[0]; c.x = g.playerPos[0] + 9; c.y = g.playerPos[1]; c.charge = 5; c.move = 5;
  await t.frames(0.2);
  const before = { time: g.timeLeft, cx: c.x, cy: c.y, strike: ab.nextStrike, pos: [...g.playerPos], face: g.tn.face, smashed: ab.smashed };
  t.said.length = 0;
  g.input('enter');
  out.reportSaid = t.said.some((x) => /^Glass cases: 0\. 3 lives left\. Clock (?:\d+ minutes?(?: \d+ seconds?)?|\d+ seconds?)\./.test(x));
  out.held = !!ab.hold;
  // (The test holds the voice "speaking" itself, so the length of the hold does not depend on the machine.)
  const tts = g.tts;
  Object.defineProperty(tts, 'speaking', { get: () => true, set: () => {}, configurable: true });
  g.input('up'); g.input('left'); g.input('space'); g.input('down');
  g._turnInput('turn_right_start'); 
  await t.frames(3.0);
  g._turnInput('turn_end');
  out.frozen = g.timeLeft === before.time && c.x === before.cx && c.y === before.cy && ab.nextStrike === before.strike;
  out.still = g.playerPos[0] === before.pos[0] && g.playerPos[1] === before.pos[1] && g.tn.face === before.face && ab.smashed === before.smashed;
  out.noStride = g._canStride() === false;
  // Another line (here, a pause's or any interrupting line) ends the hold.
  tts.stop();
  await t.frames(0.1);
  out.released = !ab.hold && g.timeLeft < before.time;
  // The voice finished: the hold ends.
  g.input('enter');
  Object.defineProperty(tts, 'speaking', { get: () => false, set: () => {}, configurable: true });
  await t.frames(0.05);
  out.endsWithVoice = !ab.hold;
  // Never longer than twelve seconds.
  Object.defineProperty(tts, 'speaking', { get: () => true, set: () => {}, configurable: true });
  g.input('enter'); ab.lives = 99;
  const t0 = g.timeLeft; await t.frames(11.5); const midHeld = !!ab.hold && g.timeLeft === t0; await t.frames(1.0);
  out.cap = midHeld && !ab.hold && ab0.AB_REPORT_HOLD_MOST === 12;
  // T's readout holds the same way.
  g.timeLeft = 15; g.input('clock'); out.clockHeld = !!ab.hold; tts.stop(); await t.frames(0.05);
  delete tts.speaking; tts.speaking = false; tts.stop();     // (the voice's own flag back, and silent)
  // A case smashed while the countdown speaks: its line stops at once.
  ab.grace = 0; ab.creatures.forEach((x) => { x.x = g.playerPos[0] + 400; x.y = g.playerPos[1] + 400; });
  ab.bellSec = 11; g.timeLeft = 10.01; t.said.length = 0;
  g.frame(1 / 60);
  out.tenSaid = t.said.includes("10 seconds left.") && tts.current === "10 seconds left.";
  const cs = ab.cases.find((x) => !x.smashed); cs.life = false; cs.lightning = false;
  g._abSmash(cs);
  out.cut = !tts.speaking && !tts.queue.length && g.timeLeft === 15;
  // Any other line is left alone.
  tts.speak('2 lives left.', { interrupt: true });
  const cs2 = ab.cases.find((x) => !x.smashed); cs2.life = false; cs2.lightning = false;
  g._abSmash(cs2);
  out.kept = tts.current === '2 lives left.' && tts.speaking;
  g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu();
  return out;
});
check(r.creatures === '10,19,20,22,29,30,30' && r.chaos === '10,11,20', `creatures: ten at first, one more every five cases, up to thirty (${r.creatures}); Chaos's limit as it was (${r.chaos})`);
check(r.reportSaid && r.held, 'the report is said, and the hold begins');
check(r.frozen, 'while the report is read the case clock, the creatures and the lightning all wait');
check(r.still && r.noStride, 'and you cannot step, turn, hold a turn, run or smash');
check(r.released, 'another line cutting the report short ends the hold, and the clock runs again');
check(r.endsWithVoice, 'the hold ends when the voice has finished');
check(r.cap, 'it never lasts longer than twelve seconds');
check(r.clockHeld, "T's readout of the clock holds the same way");
check(r.tenSaid && r.cut, 'a case smashed while "10 seconds left." is being said cuts it off, the clock back at fifteen');
check(r.kept, 'another line (your lives after a catch) is not cut off by a smash');

// In Chaos's Abyss levels the report holds nothing (Russell: The Abyss only).
r = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  t.start('chaos');
  await t.frames(0.3);
  g._stopRunSounds();
  g._abBegin({ chaos: true, quota: 4, lives: 3 });
  g.state = 'abyss';
  const t0 = g.timeLeft;
  g.input('enter'); out.hold = !!g.ab.hold;
  await t.frames(0.5); out.runs = g.timeLeft < t0;
  g._stopRunSounds(); g.runId += 1; g.chaosMode = false; g.state = 'menu'; g._refreshMenu();
  return out;
});
check(!r.hold && r.runs, "in Chaos's Abyss levels the report holds nothing: the chaos clock runs on");

// ------------------------------------------------------------------ the boards, and the event clock line
r = await page.evaluate(async () => {
  const st = await import('./js/storage.js'); const ck = await import('./js/modes/events/clock.js');
  const mark = Date.UTC(2026, 11, 14, 16, 0, 0);
  const old = { boardResets: { abyss: Date.UTC(2026, 11, 8, 6, 15, 0), cursed: Date.UTC(2026, 11, 9, 18, 45, 0), edge: st.BOARD_RESETS.edge, chaos: st.BOARD_RESETS.chaos, volcanic: st.BOARD_RESETS.volcanic, standard: st.BOARD_RESETS.standard, tower: st.BOARD_RESETS.tower, park_attractions: st.BOARD_RESETS.park_attractions, wizard: st.BOARD_RESETS.wizard, ultimate: st.BOARD_RESETS.ultimate, museum: st.BOARD_RESETS.museum } };
  const ev = (mission, secs) => ({ mission, time_limit_seconds: secs, clock: { on: true } });
  return {
    marks: st.BOARD_RESETS.abyss === mark && st.BOARD_RESETS.cursed >= mark,     // (9.1.27 reset The Cursed Park's again)
    stale: st.staleBoards(old).sort().join(','),
    scoreOnly: st.BOARD_RESETS_SCORE_ONLY.has('cursed') && !st.BOARD_RESETS_SCORE_ONLY.has('abyss'),
    line: [ck.clockLine(ev('smash', 180)), ck.clockLine(ev('collect', 120)), ck.clockLine(ev('survive', 120))].join('|'),
    real: [ck.realClock(ev('smash', 180)), ck.realClock(ev('smash', 150)), ck.realClock(ev('survive', 120)), ck.realClock(ev('reflex', 60))].join(','),
    words: [ck.clockWords(207), ck.clockWords(173), ck.clockWords(138), ck.clockWords(103)].join('; '),
  };
});
check(r.marks && r.stale === 'abyss,cursed' && r.scoreOnly, `The Abyss's board (with its stats) and The Cursed Park's (score only) are reset, and nothing else (${r.stale})`);
check(r.line === '||', 'the game adds no line of its own after an event\'s description any more');
{
  const rules = await page.evaluate(async () => {
    const d = await import('./js/daily.js');
    const file = await (await fetch('./daily-rules.json', { cache: 'no-store' })).json();
    return [d.DAILY_RULES, file.rules, Object.keys(file).join()];
  });
  check(Number.isInteger(rules[0]) && rules[0] === 19 && rules[0] === rules[1] && rules[2] === 'rules', `the Daily Challenge's rules number, which the Windows game reads, is the same in daily-rules.json and in the code: 19 since 10.0.12 (${rules})`);
  const dly = await page.evaluate(async () => {
    const d = await import('./js/daily.js'); const e = await import('./js/modes/events/engine.js');
    const c = d.challengeFor('2026-12-15'); const t = d.challengeFor('2026-12-14');
    return { limit: c.limit, ev: c.ev.time_limit_seconds, silver: c.silver, gold: c.goldTime, turns: d.missionTurns(c), time: [d.MISSION_TURN_TIME, e.EVENT_TURN_TIME], today: [t.kind, t.key], reset: d.DAY_RESETS['2026-12-14'] };
  });
  check(dly.limit === 210 && dly.ev === 210 && dly.silver === 126 && dly.gold === 95 && dly.turns && dly.time.join() === '1,1', `(9.1.5) no 15 percent anywhere: a Daily Challenge mission's clock and medal times are its own (15 December: ${dly.limit} seconds, silver ${dly.silver}, gold ${dly.gold}), and it still turns`);
  check(dly.today.join() === 'mode,abyss' && Number.isFinite(dly.reset) && dly.reset >= Date.UTC(2026, 11, 14, 16, 0, 0), `today's challenge (The Abyss, changed by 9.1.4) has its tries and medals reset for everyone (${dly.reset})`);
}
check(r.real === '180,150,120,60' && r.words === '3 minutes 27 seconds; 2 minutes 53 seconds; 2 minutes 18 seconds; 1 minute 43 seconds', `(9.1.5) a run's clock is its file's own, with no 15 percent added (${r.real})`);

// ------------------------------------------------------------------ every event and template given: turning
// node ... tests/web914.mjs <site> <a folder of event files> [another folder]
// For each: the background turns with you where the event turns (as in every mode that turns), the run
// starts with the clock a player is told, a step goes to the square nearest the way you face from each
// of eight ways, a sidestep goes to your side and never turns you, and the description states the real clock.
import fs from 'fs';
const folders = process.argv.slice(3);
for (const dir0 of folders) {
  const dir = dir0.endsWith('/') ? dir0 : dir0 + '/';
  const stats = { n: 0, turning: 0, fixed: 0, clocks: 0, air: 0 }; const bad = [];
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json')).sort()) {
    const data = JSON.parse(fs.readFileSync(dir + f, 'utf8'));
    data.start = '2026-01-01T00:00:00Z'; data.end = '2027-01-01T00:00:00Z';
    const before = errors.length;
    const x = await page.evaluate(async (d) => {
      const { checkEvent } = await import('./js/modes/events/schema.js');
      const ck = await import('./js/modes/events/clock.js');
      const { near8 } = await import('./js/modes/events/engine.js');
      const G = window.__el.game;
      delete d.signature;
      const [ev, errs] = checkEvent(d);
      if (errs.length || !ev) return { errs };
      if (G.state === 'event') G.triggerGameOver();
      G._toMenu(''); G.state = 'events_menu';
      G._eventLoadThenStart(ev);
      for (let i = 0; i < 300 && G.state !== 'event'; i++) await new Promise((res) => setTimeout(res, 50));
      if (G.state !== 'event') return { errs: ['did not start'] };
      const out = { errs: [], turns: G._evTurns(), mission: G.ev.mission };
      out.clockOn = !!G.evClock; out.start = G.timeLeft; out.real = ck.realClock(G.ev);
      out.words = out.real ? ck.clockWords(out.real) : '';
      out.fileWords = G.ev.time_limit_seconds ? ck.clockWords(G.ev.time_limit_seconds) : '';
      out.states = out.real && G.ev.description.includes(out.words);
      for (let i = 0; i < 100 && G.evClimbHold > 0; i++) G.frame(0.1);
      // The report: in an event that turns it ends with the way you face.
      { const said = []; const sp = G.tts.speak.bind(G.tts); G.tts.speak = (t, o) => { if (t) said.push(t); return sp(t, o); };
        G._turnStop(); G._face(Math.PI / 2, true); G.input('enter'); G.tts.speak = sp;
        out.reportSaid = (said[said.length - 1] || '').slice(-40); out.report = said.length ? /Facing east\.$/.test(said[said.length - 1]) : null;
        // (Bella says a run's lines: with the way you face added, her recordings must still be able to say the whole report.)
        const line = said[said.length - 1] || ''; const bella = G.tts.bella;
        out.bella = bella && line ? [bella.canSay(line.replace(/ Facing east\.$/, '')), bella.canSay(line)] : null; out.line = line.slice(0, 160); }
      const amb = G.ambienceChannel;
      out.air = amb ? !!amb.wide : null;
      out.turnsNow = G._turnsNow();
      // A step from each of eight ways (where the room lets you), then a sidestep.
      out.steps = []; out.sides = [];
      if (out.turns && G.state === 'event') {
        for (let k = 0; k < 8 && G.state === 'event'; k++) {
          const ang = k * Math.PI / 4;
          G._turnStop(); G._face(ang, true);
          const p0 = [...G.playerPos]; G.input('up');
          if (G.state !== 'event') break;
          const d = [(G.playerPos[0] - p0[0]) / 3, (G.playerPos[1] - p0[1]) / 3]; const want = near8(ang);
          const moved = Math.abs(d[0]) > 1e-6 || Math.abs(d[1]) > 1e-6;
          // (ice slides a second square the same way; a teleport or a new room moves you elsewhere: only a plain step is judged)
          const plain = Math.abs(d[0]) <= 1.01 && Math.abs(d[1]) <= 1.01;     // (a car that sends you back, too)
          if (moved && plain && !(Math.sign(d[0]) === want[0] && Math.sign(d[1]) === want[1])) out.steps.push([k, d, want]);
          const face0 = G.tn.face; const p1 = [...G.playerPos]; G.input('side_right');
          if (G.state !== 'event') break;
          const e = [(G.playerPos[0] - p1[0]) / 3, (G.playerPos[1] - p1[1]) / 3]; const wantS = near8(ang + Math.PI / 2);
          const movedS = Math.abs(e[0]) > 1e-6 || Math.abs(e[1]) > 1e-6; const plainS = Math.abs(e[0]) <= 1.01 && Math.abs(e[1]) <= 1.01;
          if (G.tn.face !== face0 || (movedS && plainS && !(Math.sign(e[0]) === wantS[0] && Math.sign(e[1]) === wantS[1]))) out.sides.push([k, e, wantS, G.tn.face - face0]);
        }
      }
      if (G.state === 'event') G.triggerGameOver();
      G._toMenu('');
      return out;
    }, data);
    stats.n += 1;
    if (x.errs && x.errs.length) { bad.push(`${f}: ${x.errs.join(' | ').slice(0, 160)}`); continue; }
    if (x.turns) stats.turning += 1; else stats.fixed += 1;
    if (x.turns !== x.turnsNow) bad.push(`${f}: the game does not turn where the event says it does`);
    if (x.air !== null) { stats.air += 1; if (x.air !== x.turns) bad.push(`${f}: its background ${x.air ? 'turns' : 'does not turn'} though the event ${x.turns ? 'turns' : 'does not'}`); }
    // (The page's own frames run on while the test looks: the clock may already be a fraction of a second down.)
    if (x.clockOn) { stats.clocks += 1; if (!(x.start <= x.real && x.start > x.real - 1.5)) bad.push(`${f}: starts with ${x.start} seconds, told ${x.real}`); }
    if (x.report !== null && x.report !== x.turns) bad.push(`${f}: its report ${x.report ? 'ends' : 'does not end'} with the way you face (${x.reportSaid})`);
    if (x.bella && x.bella[0] && !x.bella[1]) bad.push(`${f}: Bella could say its report, but not with the way you face: ${x.line}`);
    if (x.bella && x.bella[1]) stats.bella = (stats.bella || 0) + 1;
    // (One odd step can be a mission's own doing: a car that carries you off in Crossing the Road. A wrong rule shows from several ways.)
    if (x.steps.length >= 2) bad.push(`${f}: a step did not go the way you face: ${JSON.stringify(x.steps).slice(0, 200)}`);
    if (x.sides.length >= 2 || x.sides.some((q) => q[3] !== 0)) bad.push(`${f}: a sidestep went wrong: ${JSON.stringify(x.sides).slice(0, 200)}`);
    if (errors.length !== before) bad.push(`${f}: a page error: ${errors.slice(before).join(' | ').slice(0, 200)}`);
    // The description: once it names its clock, it must be the real one (never the file's, where they differ).
    if (x.clockOn && x.real && !x.states && x.fileWords !== x.words) {
      const desc = data.description || '';
      const naming = /\b(two|three|four|five|ninety|\d+) (and a half )?(minutes?|seconds)\b/i.test(desc) && /clock|You have|You start with|minutes\.|limit|in (two|three|four|five|ninety) /i.test(desc);
      if (naming && process.env.EL_DESCRIPTIONS === 'strict') bad.push(`${f}: its description does not state the real clock, ${x.words}`);
    }
  }
  check(bad.length === 0, `${dir0}: ${stats.n} events (${stats.turning} turn, ${stats.fixed} keep north ahead; ${stats.air} with a background; ${stats.clocks} with a clock; ${stats.bella || 0} reports Bella says whole): the background turns with you, the clock is the one told, the report ends with the way you face, steps and sidesteps go where you face${bad.length ? ': ' + bad.slice(0, 12).join(' || ') : ''}`);
}

// ------------------------------------------------------------------ (9.1.5) The Abyss as a day's task: one clock
r = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  const d = await import('./js/daily.js'); const ab0 = await import('./js/modes/abyss.js');
  const ch = d.challengeFor('2026-12-14');
  out.words = [ch.task, ch.twistWords, ch.clock, ch.silver, ch.twist];
  // (9.1.11) No day has a twist any more: not a field of one, in a year of days.
  out.noTwists = true; out.exports = ['TWISTS', 'TWIST_CHANCE', 'TWISTS_FROM'].filter((k) => k in d);
  for (let i = 0; i < 400; i++) { const c = d.challengeFor(new Date(Date.UTC(2026, 11, 7 + i)).toISOString().slice(0, 10)); if (c.twist || c.twistWords) out.noTwists = false; }
  const snake = d.challengeFor('2026-12-15');
  out.today = [snake.mission, snake.limit, snake.silver, snake.goldTime, !!snake.note, d.DAY_RESETS['2026-12-15'] > 0, d.DAILY_RULES];
  out.quiet = typeof g._dailyQuiet;
  // Another Abyss day.
  let plain = null;
  for (let i = 0; i < 400 && !plain; i++) { const day = new Date(Date.UTC(2026, 11, 15 + i)).toISOString().slice(0, 10); const c = d.challengeFor(day); if (c.kind === 'mode' && c.key === 'abyss' && !c.twist) plain = c; }
  out.plain = plain ? [plain.task, plain.twistWords, plain.clock === d.ABYSS_DAILY_CASE * plain.n] : null;
  if (g.state === 'event') g.triggerGameOver();
  g._toMenu('');
  g.scores.settings.daily = { days: {}, marks: (g.scores.settings.daily || {}).marks };
  out.started = g.startDaily(ch);
  await t.frames(0.2);
  out.clock = Math.round(g.timeLeft); out.one = !!(g.ab && g.ab.oneClock);
  const before = g.timeLeft;
  const cs = g.ab.cases.find((x) => !x.smashed); cs.life = false; cs.lightning = false;
  g._abSmash(cs);
  out.kept = g.timeLeft === before && g.ab.smashed === 1;
  g._askQuit(); g.input('yes');
  await t.frames(0.2);
  // The Abyss itself, outside a Daily Challenge: fifteen seconds to each case, set back by a smash.
  if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.daily = null; g.state = 'menu'; g._refreshMenu(); }
  t.start('abyss'); g.input('enter');
  await t.frames(0.2);
  out.own = [Math.round(g.timeLeft), !!g.ab.oneClock];
  g.timeLeft = 4; const c2 = g.ab.cases.find((x) => !x.smashed); c2.life = false; c2.lightning = false; g._abSmash(c2);
  out.ownBack = g.timeLeft === ab0.AB_CASE_CLOCK;
  g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu();
  return out;
});
check(r.words[0] === 'Smash nine glass cases before the clock runs out. There is one clock for the whole challenge, two minutes and fifteen seconds, and nothing adds to it.'
  && r.words[1] == null && r.words[2] === 135 && r.words[3] === 90 && r.words[4] == null,
  `(9.1.5) The Abyss as a day's task says its one clock: ${r.words[0]}`);
check(r.plain && /one clock for the whole challenge/.test(r.plain[0]) && r.plain[1] == null && r.plain[2], 'on another Abyss day the task says the whole clock, fifteen seconds for each case');
check(r.started && r.clock === 135 && r.one && r.kept, `the try starts on the one clock (${r.clock} seconds: no Short Clock any more), and a smash does not set it back`);
check(r.noTwists && r.exports.length === 0 && r.quiet === 'undefined', '(9.1.11) no day of the next 400 has a twist, the twists are gone from the rules, and nothing silences the report in a Daily Challenge');
check(r.today.join() === 'snake,210,126,95,true,true,19', `(9.1.11) today's challenge (15 December, Snake) is its task alone, with its own clock and medal times, a developer's note, a reset of the day, and rules number 19 since 10.0.12 (${r.today.join()})`);
check(r.own.join() === '15,false' && r.ownBack, 'The Abyss itself, outside the Daily Challenge, keeps fifteen seconds to each case, set back by every smash');

check(errors.length === 0, `no page errors: ${errors.slice(0, 3).join(' | ')}`);
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
