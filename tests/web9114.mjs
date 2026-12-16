// Web 9.1.14 (Russell, 16 December 2026): "in today's challenge in the lure mission there are no creatures
// that are actually in the area with you. It's just the stones and the gems".
//  - A Daily Challenge Lure has three creatures that listen, anywhere in the room (he chose "anywhere among the
//    gems"), with three lives; a thrown stone draws them to where it lands.
//  - 16 December starts afresh (DAY_RESETS, DAILY_VOIDS, DAY_NOTES); the rules number is 4.
//  - No other day's challenge changed.
// Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/web9114.mjs http://localhost:8790
// It cannot hear: it checks what is in the room and what the creatures do.

import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const base = process.argv[2] || 'http://localhost:8790';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

// ---------------------------------------------------------------- Node: the plan
const D = await import(pathToFileURL(path.resolve('js/daily.js')).href);
const LB = await import(pathToFileURL(path.resolve('chat-worker/src/leaderboard.js')).href).catch(() => null);
const today = D.challengeFor('2026-12-16');
const hz = today.ev.hazards;
check(today.mission === 'lure' && today.n === 10 && today.limit === 300 && today.silver === 180,     // (9.1.17: five minutes, gold within three)
  `16 December is still Lure, ten gems, its clock and medal times as before (${today.mission},${today.n},${today.limit},${today.silver},${today.goldTime})`);
check(hz.count === 3 && hz.behavior === 'listen' && hz.home === 'anywhere' && hz.lives === 3,
  `a Lure day has three creatures that listen, anywhere in the room, with three lives (${hz.count},${hz.behavior},${hz.home},${hz.lives})`);
check(!!today.note && /Lure/.test(today.note) && D.DAY_RESETS['2026-12-16'] > Date.UTC(2026, 11, 16, 0, 0, 0),
  '16 December has a developer\'s note and starts afresh for everyone');
if (LB) check(LB.DAILY_VOIDS && LB.DAILY_VOIDS['2026-12-16'] === D.DAY_RESETS['2026-12-16'], 'the day\'s leaderboard is cleared at the same moment');
check(D.DAILY_RULES >= 4, `the rules number is 4 or more (${D.DAILY_RULES})`);
check(!!D.DAILY_MISSION_HELP.lure && /spacebar/.test(D.DAILY_MISSION_HELP.lure) && /three/.test(D.DAILY_MISSION_HELP.lure),
  'the challenge screen explains the day\'s Lure: the creatures, the throw on a computer, the three lives');
let lureDays = 0; let otherOk = true;
for (let i = 0; i < 800; i++) {
  const day = D.shiftDay('2026-12-01', i); const ch = D.challengeFor(day);
  if (ch.mission === 'lure') { lureDays += 1; if (ch.ev.hazards.count !== 3) otherOk = false; }
  else if (ch.kind === 'mission' && ch.ev.hazards.count === 3 && ch.ev.hazards.behavior === 'listen') otherOk = false;
}
check(lureDays >= 2 && otherOk, `every Lure day has its creatures, and no other mission was given them (${lureDays} Lure days in 800)`);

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
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
  const ch = Dm.challengeFor('2026-12-16');
  g.scores.settings.daily = { days: {}, marks: (g.scores.settings.daily || {}).marks };
  g.startDaily(ch);
  for (let i = 0; i < 200 && g.state === 'events_menu'; i++) await sleep(25);
  g.frame(0.05);
  const out = { creatures: g.evHazards.length, beh: g.evHazards.map((h) => (h.kind || g.ev.hazards).behavior),
    hasLives: g.daily.hasLives, lives: g.evLives, items: g.evItems.length, stones: (g.bStones || []).length, carry: g.bCarry };
  const P = g.playerPos;
  out.spread = g.evHazards.map((h) => Math.round(Math.hypot(h.x - P[0], h.y - P[1])));
  // Put one creature near where a stone thrown ahead will land, the others far off, and throw.
  const [dx, dy] = g._evTurns() ? g._evStepDir('up') : [0, -1];
  const land = [P[0] + dx * 15, P[1] + dy * 15];
  const near = g.evHazards[0]; near.x = land[0] + 6; near.y = land[1]; near.state = 'rest';
  for (const h of g.evHazards.slice(1)) { h.x = P[0] - dx * 45; h.y = P[1] - dy * 45 + 20; }
  const before = Math.hypot(near.x - land[0], near.y - land[1]);
  g.eventFire();
  const states = [];
  for (let i = 0; i < 80; i++) { g.frame(0.05); if (i % 10 === 9) states.push(near.state); }
  out.carryAfter = g.bCarry; out.states = states;
  out.closer = [Math.round(before * 10) / 10, Math.round(Math.hypot(near.x - land[0], near.y - land[1]) * 10) / 10];
  out.livesAfter = g.evLives;
  // A charging creature that reaches the player costs a life, and the try goes on.
  // (Woken with no stone, as walking into a resting one does, it comes at you.)
  near.x = g.playerPos[0] + 6; near.y = g.playerPos[1]; near.state = 'rest';
  g._bWake(near, near.kind || g.ev.hazards);
  for (let i = 0; i < 100 && g.evLives === out.livesAfter; i++) g.frame(0.05);
  out.livesHit = g.evLives; out.over = g.daily && g.daily.over;
  g._stopRunSounds(); g.runId += 1; g.daily = null; g.state = 'menu';
  return out;
});
console.log(JSON.stringify(r));
check(r.creatures === 3 && r.beh.every((b) => b === 'listen'), `today's Lure try has three listening creatures in the room (${r.creatures})`);
check(r.hasLives === true, 'gold on a Lure day is now a Lure with no life lost');
check(r.items >= 1 && r.stones === 2 && r.carry === 1, `the gems and stones are still there (${r.items} gem, ${r.stones} stones, ${r.carry} in hand)`);
check(new Set(r.spread).size > 1 || r.spread.some((d) => d < 60), `the creatures are spread about, not all in far corners (${r.spread})`);
check(r.carryAfter === 0 && r.states.some((s) => s && s !== 'rest') && r.closer[1] < r.closer[0],
  `a thrown stone wakes the creature near it and it goes to the noise (${r.states.join(',')}; ${r.closer})`);
check(r.livesHit < r.livesAfter && !r.over, `a creature that reaches you costs a life, and the try goes on (${r.livesAfter} -> ${r.livesHit})`);
check(errors.length === 0, `no page errors ${errors.slice(0, 2).join(' | ')}`);
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
