// Web 8.4.35 (Russell, 6 December 2026): Ultimate Mode's ten-minute run clock, its announcements
// and "Time up"; no world ending in the run's last twenty seconds; worlds of 45 to 90 seconds;
// Ultimate's and Island's scores saved as a run goes (a crash keeps them; a quit still does not
// count); and The Abyss's creatures keeping pace with fast walking.
//   node --import ./tests/github-stub.mjs tests/web8435.mjs http://localhost:8765

import { chromium } from 'playwright';
import { walkFollow, AB_CREEP_SPM, AB_CHARGE_SPM, AB_STEP, AB_WALK_MOVE } from '../js/modes/abyss.js';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

// ---------------------------------------------------------------- The Abyss, in Node
const sps = (spm) => spm / 60 * AB_STEP;
const slow = walkFollow(null);
check(Math.abs(slow.speed - sps(AB_CREEP_SPM)) < 1e-9 && slow.move === AB_WALK_MOVE, 'a single walking step (no pace yet): the creature creeps as before');
const leisurely = walkFollow(1.2);     // a step every 1.2 s
check(Math.abs(leisurely.speed - sps(AB_CREEP_SPM)) < 1e-9, `a slow walk keeps the slow creep (${leisurely.speed.toFixed(2)})`);
const brisk = walkFollow(0.5);        // two steps a second
check(brisk.speed > sps(AB_CREEP_SPM) && brisk.speed < AB_STEP / 0.5, `a brisk walk: the creature comes faster than its creep, still slower than you (${brisk.speed.toFixed(2)} against your ${(AB_STEP / 0.5).toFixed(2)})`);
check(brisk.move >= 0.5, `and it keeps moving until your next step is due (${brisk.move.toFixed(2)} s)`);
const fast = walkFollow(0.2);         // as fast as a run
check(Math.abs(fast.speed - sps(AB_CHARGE_SPM)) < 1e-9, `walking as fast as a run: it comes as fast as a charge (${fast.speed.toFixed(2)})`);

// ---------------------------------------------------------------- the browser
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 90000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
await page.evaluate(() => { window.__el.game.utOnly = ['labyrinth', 'island', 'tower', 'battle', 'event']; });   // (9.0.0: this test is of the old five kinds of area; tests/web900.mjs is of the new nine)

const startUltimate = () => page.evaluate(() => { const g = window.__el.game; g.menuIndex = g._menuGoto('ultimate'); g.input('enter'); });

// The run's clock.
await startUltimate();
await page.waitForFunction(() => window.__el.game.ut);
const clock = await page.evaluate(() => {
  const g = window.__el.game; const u = g.ut;
  const said = []; const beeps = [];
  const speak = g.tts.speak.bind(g.tts); g.tts.speak = (t, o) => { said.push(t); return speak(t, o); };
  const play = g.audio.play.bind(g.audio); g.audio.play = (n, o) => { if (n === 'countdown' || n === 'countdown_high') beeps.push([n, +(900 - u.elapsed).toFixed(1)]); return play(n, o); };
  u.hp = 1e6;
  const worldLens = [];
  // Ten minutes and a little, a frame at a time; health kept up so only the clock ends it.
  let frames = 0;
  while (g.state === 'ultimate' && frames < 30 * 940) {
    if (g.ut) { g.ut.hp = 1e6; g.ut.safe = 1; }
    const before = g.ut ? g.ut.worldNo : 0;
    g.updateUltimateMode(1 / 30); frames += 1;
    if (g.ut && g.ut.worldNo !== before) worldLens.push([+(900 - g.ut.elapsed).toFixed(1), +g.ut.worldLen.toFixed(1)]);
  }
  return { said: said.filter((t) => /left\.|Time up/.test(t)), beeps, worldLens, state: g.state, frames, over: said.find((t) => /^Time up\./.test(t)) || null };
});
check(clock.state === 'wizard', `the run's fifteen minutes (9.0.0; ten until then) end on their own, and the wizard's final round begins (8.4.38) (${(clock.frames / 30).toFixed(1)} s)`);
const minutes = clock.said.filter((t) => /minutes? left\./.test(t));
check(JSON.stringify(minutes) === JSON.stringify(['12 minutes left.', '9 minutes left.', '6 minutes left.', '4 minutes left.', '3 minutes left.', '2 minutes left.', '1 minute left.']), '(9.0.0) its time left is said at 12, 9 and 6 minutes, then every minute from four: ' + minutes.join(' / '));
const runBeeps = clock.beeps.filter((b) => b[0] === 'countdown');
check(runBeeps.length === 15 && runBeeps.every((b) => b[1] <= 15 && b[1] > 0), `Battle's beep every second over the last fifteen (${runBeeps.length})`);
const worldBeepsLate = clock.beeps.filter((b) => b[0] === 'countdown_high' && b[1] <= 20);
check(worldBeepsLate.length === 0, `no world's own count in the run's last twenty seconds (${worldBeepsLate.length})`);
const lens = clock.worldLens.map((x) => x[1]);
const ordinary = clock.worldLens.filter(([left, len]) => left - len >= 20).map((x) => x[1]);
check(ordinary.length >= 2 && ordinary.every((l) => l >= 180 && l <= 300), `(9.0.4) worlds last three to five minutes (${clock.worldLens.length + 1} worlds in the run: ${lens.join(', ')})`);
check(clock.worldLens.every(([left, len]) => left - len >= 20 || len >= left), 'a world that would end in the last twenty seconds lasts to the run\'s end');

// The score is on the board while the run goes on, the game over still says "New high score",
// and a quit run is taken back.
await page.evaluate(() => { const g = window.__el.game; g.cp.done = true; g.triggerGameOver(); g.input('enter'); });
await page.waitForFunction(() => window.__el.game.state === 'menu');
await page.evaluate(() => { const g = window.__el.game; g.scores.putBack('ultimate', 50); });
await startUltimate();
await page.waitForFunction(() => window.__el.game.ut);
const live = await page.evaluate(async () => {
  const g = window.__el.game; const u = g.ut;
  const saved = () => JSON.parse(localStorage.getItem('endless-labyrinth-web')).scores.ultimate || 0;
  u.points = 120;
  for (let i = 0; i < 30 * 11; i++) { u.hp = 100; u.safe = 1; g.frame(1 / 30); }
  const during = saved();
  u.points = 150;
  g.autoPause();               // the page hidden: written at once
  const hidden = saved();
  g.input('pause_toggle'); g.isPaused = false;
  const said = [];
  const speak = g.tts.speak.bind(g.tts); g.tts.speak = (t, o) => { said.push(t); return speak(t, o); };
  u.hp = 1; u.safe = 0; u.hitCooldown = 0; u.compass.frozen = false; u.place = 'world';
  g._utHurt();
  return { during, hidden, after: saved(), over: said.find((t) => /^Game Over\./.test(t)) || '' };
});
check(live.during === 120, `ten seconds into the run its score is already on the board (${live.during})`);
check(live.hidden === 150, `and it is written the moment the page is hidden (${live.hidden})`);
check(/New high score! You beat your previous best of 50\./.test(live.over), 'the game over still compares the run with the best from before it: ' + live.over.replace(/.*Game Over\./, '').slice(0, 140));
await page.evaluate(() => { window.__el.game.input('enter'); });
await page.waitForFunction(() => window.__el.game.state === 'menu');

const quit = await page.evaluate(async () => {
  const g = window.__el.game;
  const saved = () => JSON.parse(localStorage.getItem('endless-labyrinth-web')).scores.ultimate || 0;
  const before = saved();
  g.menuIndex = g._menuGoto('ultimate'); g.input('enter');
  const u = g.ut; u.points = before + 500;
  for (let i = 0; i < 30 * 11; i++) { u.hp = 100; u.safe = 1; g.frame(1 / 30); }
  const during = saved();
  g.input('back'); g.input('yes');
  return { before, during, after: saved(), state: g.state };
});
check(quit.during === quit.before + 500 && quit.after === quit.before && quit.state === 'menu', `a quit run does not count: saved ${quit.during} as it went, back to ${quit.after} after the quit (was ${quit.before})`);

// Island Mode: its score saved as it goes too.
const island = await page.evaluate(async () => {
  const g = window.__el.game;
  g.menuIndex = g._menuGoto('island'); g.input('enter');
  await new Promise((r) => setTimeout(r, 300));
  g.islandPoints = 77;
  for (let i = 0; i < 30 * 11; i++) g.frame(1 / 30);
  return { saved: JSON.parse(localStorage.getItem('endless-labyrinth-web')).scores.island || 0, state: g.state };
});
check(island.saved === 77, `Island Mode's score is on the board as the run goes (${island.saved}, ${island.state})`);

// (8.4.47) Time won in a world (a glass case's sixty seconds, say) that moves its end into the run's last
// twenty seconds: the world lasts to the run's end, so its count never sounds over the run's own.
await page.evaluate(() => { const g = window.__el.game; if (g.playing) { g.input('back'); g.input('yes'); } });
await page.waitForFunction(() => window.__el.game.state === 'menu');
const won = await page.evaluate(async () => {
  const g = window.__el.game;
  g.menuIndex = g._menuGoto('ultimate'); g.input('enter');
  const u = g.ut;
  const beeps = [];
  const play = g.audio.play.bind(g.audio); g.audio.play = (n, o) => { if (n === 'countdown_high') beeps.push(+(900 - u.elapsed).toFixed(1)); return play(n, o); };
  u.compass.frozen = false;
  // 75 seconds of the run left, and a world with 5 of its own: a case's sixty seconds would end it with 10 of the run left.
  u.elapsed = 825; u.worldTime = 5.5; u.lastWorld = false; u.lastCount = -1;
  for (let i = 0; i < 10; i++) { u.hp = 100; u.safe = 1; g.frame(1 / 30); }
  const before = { last: u.lastWorld, world: u.worldNo };
  u.worldTime += 60; u.lastCount = -1;
  for (let i = 0; i < 30 * 80 && g.state === 'ultimate'; i++) { u.hp = 100; u.safe = 1; g.frame(1 / 30); }
  g.audio.play = play;
  return { before, last: u.lastWorld, sameWorld: u.worldNo === before.world, late: beeps.filter((t) => t <= 20).length, early: beeps.filter((t) => t > 60).length, state: g.state };
});
check(!won.before.last && won.last && won.sameWorld && won.late === 0 && won.state === 'wizard',
  `(8.4.47) time won in a world that moves its end into the run's last twenty seconds: it lasts to the run's end, with no count of its own there: ${JSON.stringify(won)}`);
await page.evaluate(() => { const g = window.__el.game; if (g.cp) g.cp.done = true; g.triggerGameOver(); g.input('enter'); });

const real = errors.filter((e) => !/github|CORS|Failed to fetch/i.test(e));
check(real.length === 0, 'no page errors' + (real.length ? ': ' + real.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
