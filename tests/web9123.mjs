// Web 9.1.23 (Russell, 17 December 2026): "First three stones should only be given at one time, and you have to
// match those three stones, and then it gives you another three". A Daily Challenge Stepping Stones path plays
// three stones at a time; a wrong step puts you back where the three began; each three has its own two replays.
// Events' own Stepping Stones is unchanged. Today (17 December) starts afresh.
// Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/web9123.mjs http://localhost:8790
// It cannot hear: it checks which notes are waiting to play, where you stand and what is counted.

import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const base = process.argv[2] || 'http://localhost:8790';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

// ---------------------------------------------------------------- Node: the plan
const D = await import(pathToFileURL(path.resolve('js/daily.js')).href);
const LB = await import(pathToFileURL(path.resolve('chat-worker/src/leaderboard.js')).href).catch(() => null);
const today = D.challengeFor('2026-12-17');
check(today.mission === 'stones' && today.n === 5 && today.limit === 330 && today.silver === 198 && today.goldTime === 149,
  `17 December is still Stepping Stones, five crossings, with its clock and medal times as before (${today.mission},${today.n},${today.limit},${today.silver},${today.goldTime})`);
check(D.DAILY_RULES >= 7, `the rules number is 7 or more (${D.DAILY_RULES})`);
check(!!D.DAY_RESETS['2026-12-17'] && !!D.DAY_NOTES['2026-12-17'] && /three stones at a time/.test(D.DAY_NOTES['2026-12-17']),
  'the day starts afresh, with a developer\'s note');
check(!LB || LB.DAILY_VOIDS['2026-12-17'] === D.DAY_RESETS['2026-12-17'], 'the day\'s board is cleared at the same moment');
check(/three stones at a time/.test(D.DAILY_MISSION_HELP.stones) && /back where those three stones began/.test(D.DAILY_MISSION_HELP.stones)
  && /twice for each three/.test(D.DAILY_MISSION_HELP.stones), 'the day\'s help says three at a time, back to the three, two replays each');

// ---------------------------------------------------------------- the real game
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 300000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
const r = await page.evaluate(async () => {
  const g = window.__el.game;
  const Dm = await import('./js/daily.js');
  const More = await import('./js/modes/events/more.js');
  const STEP = More.STONE_STEP;
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
  const out = {};
  const stones = () => g.xPending.filter((e) => e[4] === 'stone').map((e) => [Math.round(e[2][0] / STEP), Math.round(e[2][1] / STEP)].join(','));
  // (9.1.24) Each note one step from where you stand, the way to step from the stone before.
  const home = () => [Math.round(g.x.home[0] / STEP), Math.round(g.x.home[1] / STEP)];
  const at = (k) => { const p = g.x.path; const s0 = Math.floor(k / 3) * 3; const stand = s0 > 0 ? p[s0 - 1] : home();
    const prev = k > 0 ? p[k - 1] : stand; return [stand[0] + p[k][0] - prev[0], stand[1] + p[k][1] - prev[1]].join(','); };
  const waitNotes = () => { for (let i = 0; i < 400 && g.evElapsed < g.x.until; i++) g.frame(0.05); };
  const stepTo = (k) => { const [i, j] = g.x.path[k]; g.playerPos = [i * STEP, j * STEP]; g._xOnStep(); };
  const stepWrong = () => { const [i, j] = g.x.path[g.x.at]; g.playerPos = [(i + 5) * STEP, j * STEP]; g._xOnStep(); };
  g.scores.settings.daily = { days: {}, marks: (g.scores.settings.daily || {}).marks };
  const ch = Dm.challengeFor('2026-12-17');
  g.startDaily(ch);
  for (let i = 0; i < 300 && g.state === 'events_menu'; i++) await sleep(25);
  g.frame(0.05);
  const c = g.ev.stones;
  out.len = g.x.path.length;
  out.first = stones().join('|') === [0, 1, 2].map(at).join('|');            // only the first three play
  waitNotes();
  out.refusedDuring = null;
  stepTo(0); stepTo(1);
  g.x.replays = 0;                                                            // replays used up in the first three
  stepTo(2);
  out.second = stones().join('|') === [3, 4].filter((k) => k < out.len).map(at).join('|');   // the next stones play
  out.replaysBack = g.x.replays === c.replays;
  out.waits = g.x.until > g.evElapsed;
  waitNotes();
  const lives = g.xLives;
  stepWrong();                                                                // a splash on the second three
  const [i2, j2] = g.x.path[2];
  out.back = g.x.at === 3 && Math.round(g.playerPos[0]) === Math.round(i2 * STEP) && Math.round(g.playerPos[1]) === Math.round(j2 * STEP);
  out.lifeLost = g.xLives === lives - 1;
  out.splashPlays = stones().join('|') === [3, 4].filter((k) => k < out.len).map(at).join('|');
  waitNotes();
  // A replay plays only the three you are on.
  g._x_stones_fire(c);
  out.replay = stones().join('|') === [3, 4].filter((k) => k < out.len).map(at).join('|') && g.x.replays === c.replays - 1;
  waitNotes();
  // A splash on the first three: back to the bank.
  for (let k = 3; k < out.len; k++) stepTo(k);
  out.crossing2 = g.xDone === 1 && g.x.at === 0 && g.x.path.length === out.len + 1;
  out.newFirst = stones().join('|') === [0, 1, 2].map(at).join('|');
  waitNotes();
  stepTo(0);
  stepWrong();
  out.bank = g.x.at === 0 && Math.round(g.playerPos[0]) === Math.round(g.x.home[0]) && Math.round(g.playerPos[1]) === Math.round(g.x.home[1]);
  // Leave the try, then Events' own Stepping Stones plays the whole path.
  g._stopRunSounds(); g.runId += 1; g._dailyRestore(); g.daily = null; g.state = 'menu';
  out.restored = !Object.prototype.hasOwnProperty.call(g, '_x_stones_play') && !Object.prototype.hasOwnProperty.call(g, '_x_stones_step');
  g.x = { path: [[0, 9], [0, 8], [1, 8], [1, 7], [1, 6], [1, 5]], at: 0 };
  g.xPending = [];
  g._x_stones_play({ note_seconds: 0.6 });
  out.eventsWhole = g.xPending.filter((e) => e[4] === 'stone').length === 6;
  return out;
});
check(r.len === 5, `the first crossing is five stones (${r.len})`);
check(r.first, 'as the crossing begins, only its first three stones play, each one step from you, the way to step');
check(r.second && r.waits, 'standing on the third, the next stones play, and no step is taken until they end');
check(r.replaysBack, 'the next three have their own two replays');
check(r.back && r.lifeLost && r.splashPlays, 'a wrong step costs a life and puts you on the stone before the three, and only they play again');
check(r.replay, 'a replay plays only the three you are on');
check(r.crossing2 && r.newFirst, 'the crossing done, the next crossing is a stone longer and begins with its first three');
check(r.bank, 'a wrong step on the first three puts you back on the bank');
check(r.restored && r.eventsWhole, 'after the try the game is as it was: Events\' own Stepping Stones plays its whole path');
check(errors.length === 0, `no page errors: ${errors.slice(0, 3).join(' | ')}`);
await browser.close();
console.log(failures ? `${failures} FAILED` : 'All passed.');
process.exit(failures ? 1 : 0);
