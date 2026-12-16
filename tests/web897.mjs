// Web 8.9.7 (9 December 2026): the Daily Challenge's Hunt, one beast at a time until the clock ends.
// Russell: the day's Hunt ended once its three beasts were down, after a few seconds, when the task was
// to last its minute and a half. Now:
// - one beast at a time; brought down, the next comes two seconds later, a little faster each time;
// - no gems or other items in the room: it is hunting only;
// - a closeness beep follows the beast, higher and faster as it closes in;
// - ammo boxes come every fifteen seconds;
// - the try lasts until the clock ends, whatever is brought down, and says how many;
// - 9 December's tries and medals are cleared once, and the day has the developer's note;
// - every challenge says how you move: a mission's swipes left and right are side steps.
//   node --import ./tests/github-stub.mjs tests/web897.mjs http://localhost:8765

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => {
  localStorage.clear();
});
await page.reload();
const screenText = await page.evaluate(() => document.getElementById('daily-info') ? document.getElementById('daily-info').textContent : '');
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 120000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');

const out = await page.evaluate(async () => {
  const g = window.__el.game;
  const D = await import('./js/daily.js');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const said = []; const speak = g.tts.speak.bind(g.tts); g.tts.speak = (t, o) => { said.push(String(t)); return speak(t, o); };
  const played = []; const play = g.audio.play.bind(g.audio);
  g.audio.play = (name, o) => { played.push({ name, t: g.evElapsed || 0 }); return play(name, o); };
  const ch = D.challengeFor('2026-12-09');
  const r = { task: ch.task, moves: ch.moves, note: ch.note, help: ch.missionHelp };
  // The reset: a save with tries and a medal for the day, from before 8.9.7, is cleared once.
  g.scores.settings.daily = { days: { '2026-12-09': { tries: 3, medal: 1 }, '2026-12-08': { tries: 2, medal: 2 } }, marks: { '2026-12-07': D.DAY_RESETS['2026-12-07'] } };
  r.cleared = D.dayResult(g.scores.settings, '2026-12-09');
  r.kept = D.dayResult(g.scores.settings, '2026-12-08');
  D.countTry(g.scores.settings, '2026-12-09');
  r.after = D.dayResult(g.scores.settings, '2026-12-09');     // a try after the reset is not cleared again
  g.scores.settings.daily = { days: {}, marks: g.scores.settings.daily.marks };

  const begin = async () => {
    said.length = 0; played.length = 0;
    g.startDaily(ch);
    for (let i = 0; i < 200 && g.state === 'events_menu'; i++) await sleep(25);
    g.frame(0.05);
  };
  // A try in which every beast is brought down the moment it is up, and nothing ever reaches the player.
  await begin();
  r.items = g.evItems.length;
  const up = () => g.evHazards.filter((h) => h.downFor < 0).length;
  r.most = 0; r.speeds = []; r.approach = [];
  let n = 0; let lastDowns = 0;
  for (let t = 0; t < ch.limit + 10 && g.daily && !g.daily.over; t += 0.05) {
    // Never reached: the player is kept out of reach.
    for (const h of g.evHazards) {
      if (h.downFor >= 0) continue;
      const d = Math.hypot(h.x - g.playerPos[0], h.y - g.playerPos[1]);
      if (d < 4) { h.x = g.playerPos[0] + 30; h.y = g.playerPos[1]; }
    }
    r.most = Math.max(r.most, up());
    const before = played.length;
    g.frame(0.05);
    for (const p of played.slice(before)) {
      if (!/^prox_/.test(p.name)) continue;
      const h = g.evHazards.find((x) => x.downFor < 0);
      if (!h) continue;
      const d = Math.hypot(h.x - g.playerPos[0], h.y - g.playerPos[1]);
      const pitch = Number(p.name.slice(5));
      if (g.evElapsed < 10) r.approach.push([Math.round(d), pitch, Math.round(g.evElapsed * 100) / 100]);
    }
    r.items = Math.max(r.items, g.evItems.length);
    // Every second or so, bring the beast down with three hits, as three shots would.
    if (g.daily && !g.daily.over && Math.round(t * 20) % 40 === 0) {
      const h = g.evHazards.find((x) => x.downFor < 0);
      if (h && g.evElapsed > 10) { for (let k = 0; k < 3; k++) { g.evShots = Math.max(g.evShots, 3); const [x, y] = g.playerPos; h.x = x; h.y = y - 9; g.eventFire(); } }
    }
    if ((g.evDowns || 0) !== lastDowns) { lastDowns = g.evDowns; r.speeds.push(g.ev && g.ev.hazards.speed); }
    if (++n % 400 === 0) await sleep(1);
  }
  r.secs = g.daily ? Math.round(g.daily.secs) : null;
  r.over = !!(g.daily && g.daily.over);
  r.medal = D.dayResult(g.scores.settings, '2026-12-09').medal;
  r.last = said[said.length - 1] || '';
  r.downs = g.daily && g.daily.downs;
  r.ammoBoxes = played.filter((p) => p.name === 'ammo_beacon').length;
  if (g.daily && g.daily.over) g.input('enter');
  for (let i = 0; i < 20 && g.state !== 'menu'; i++) { g.frame(0.05); await sleep(10); }
  r.speedFor = [0, 1, 4, 8, 20].map((k) => D.huntSpeed(k));
  // Every mission and mode day says how you move.
  let day = '2026-12-09'; r.noMoves = []; r.sideStep = true; r.turnWords = true;
  for (let i = 0; i < 400; i++, day = D.shiftDay(day, 1)) {
    const c = D.challengeFor(day);
    if (!c.moves) r.noMoves.push(day);
    // (9.1.0: from 12 December 2026 a mission turns, with a two-finger swipe for the step to the side;
    // Reflex and Dance, and every day before, keep the side step on a swipe.)
    // (9.1.15: Reflex, Dance and Rhythm have moves of their own from 12 December: they never walk.)
    if (c.kind === 'mission' && c.day >= '2026-12-12' && ['reflex', 'dance', 'rhythm'].includes(c.mission)) {
      if (!/do not walk|need not move/.test(c.moves)) r.sideStep = false;
    } else if (c.kind === 'mission' && !(c.day >= '2026-12-12' && !['reflex', 'dance', 'count'].includes(c.mission)
      ? /To step to the side without turning, swipe left or right with two fingers\./.test(c.moves)
      : /a step sideways, not a turn/.test(c.moves))) r.sideStep = false;
    if (c.kind === 'mode' && !['drive', 'volcanic', 'chaos'].includes(c.key) && !/turns with you/.test(c.moves)) r.turnWords = false;
  }
  return r;
});

check(/one beast at a time/.test(out.task) && /one minute and thirty seconds/.test(out.task), `the task says one beast at a time, for the minute and a half: ${out.task}`);
check(/a step sideways, not a turn/.test(out.moves), 'the day says a swipe left or right is a side step');
check(/developer/.test(out.note) && /cleared/.test(out.note), 'the day has the developer\'s note');
check(/one beast hunts you at a time/.test(out.help) && /beep/.test(out.help), 'About the mission describes the day\'s own Hunt');
check(out.cleared.tries === 0 && out.cleared.medal === 0, `9 December's tries and medal are cleared: ${JSON.stringify(out.cleared)}`);
check(out.kept.tries === 2 && out.kept.medal === 2, `8 December's are kept: ${JSON.stringify(out.kept)}`);
check(out.after.tries === 1, `a try after the reset stays counted: ${JSON.stringify(out.after)}`);
check(out.items === 0, `no gems or other items in the room: ${out.items}`);
check(out.most === 1, `never more than one beast at a time: ${out.most}`);
check(out.downs >= 8, `beast after beast is brought down, without end: ${out.downs}`);
check(out.speeds.length >= 3 && out.speeds.every((s, i) => i === 0 || s >= out.speeds[i - 1]) && out.speeds[out.speeds.length - 1] > out.speeds[0], `each beast faster than the one before: ${out.speeds.join(', ')}`);
check(JSON.stringify(out.speedFor) === JSON.stringify([1.5, 1.75, 2.5, 3.5, 3.5]), `speeds 1.5 rising a quarter each, up to 3.5: ${out.speedFor}`);
check(out.over && out.secs >= 89, `the try lasts until the clock ends: ${out.secs} s`);
check(out.medal === 3, `lasting without a life lost is gold: ${out.medal}`);
check(/You brought down/.test(out.last) && /lasted until the clock ended/.test(out.last), `the end says how many were brought down: ${out.last}`);
// The first beast's approach, before any shot: [distance, pitch, time] for each beep.
const ap = out.approach;
const gaps = ap.slice(1).map((b, i) => b[2] - ap[i][2]);
check(ap.length >= 5 && ap.every((b, i) => i === 0 || b[1] >= ap[i - 1][1]) && ap[ap.length - 1][1] > ap[0][1],
  `the beep rises in pitch as the beast closes in: ${ap.map((b) => `${b[0]}:${b[1]}`).join(' ')}`);
check(gaps.length >= 3 && gaps[gaps.length - 1] < gaps[0], `and repeats faster: ${gaps.map((x) => x.toFixed(2)).join(', ')}`);
check(out.ammoBoxes >= 2, `ammo boxes come during the try: ${out.ammoBoxes}`);
check(out.noMoves.length === 0, 'every day for 400 days says how you move');
check(out.sideStep, 'every mission day says its swipes left and right are side steps');
check(out.turnWords, 'every walking mode day explains turning');
check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
