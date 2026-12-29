// Web 8.2.16 (Russell, 28 November 2026: in Standard Mode and Chaos's labyrinths "levels one to
// 10 can be cleared insanely easily ... each level, like the volcano caves, should have a random
// distance from the player to the exit, not just based on size; then also the walls should have
// random placement as well"). Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/labyrinth8216.mjs http://localhost:8768
//
// Checked, over hundreds of labyrinths made by the game itself at levels 1, 5, 10, 20 and 30:
// - the size by level is as it always was;
// - you begin on an open square that is not always the middle (hardly ever);
// - the exit is near (6 to 10 steps on foot; 8.2.16: 5 to 9), middling (11 to 18, more in a big
//   labyrinth) or far (to 2.7 of the half width), each about a third of the time at every level,
//   and within its band; it can always be walked to, square to square; never the square you
//   begin on. (8.2.17, Russell: "make it slightly harder, but not too much harder": every
//   distance a step more, and two more squares in a hundred are walls at the low levels.)
// - the walls' share is drawn between the level's two limits, and differs from labyrinth to
//   labyrinth; never over a quarter is asked for;
// - on average the exit is far further than before at levels 1 to 10 (over 11 steps at level 1,
//   where it was under 8);
// - a time credit, when there is one, lies a short walk from where you begin;
// - a walk to the exit by the game's own steps ends the level, in Standard and in Chaos;
// - the report, the beeps and the walls work from the new beginning (a wall knocks, the edge
//   stops you);
// - no page errors.

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8768';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 180000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');

// ------------------------------------------------------------------ the numbers
const nums = await page.evaluate(async () => {
  const G = await import('./js/game.js');
  return {
    sizes: [1, 2, 3, 5, 10, 11, 12, 20, 30].map((L) => G.labSize(L)),
    walls: [1, 5, 10, 15, 30].map((L) => G.labWalls(L).map((v) => Math.round(v * 1000) / 1000)),
    bands: [8, 10, 12, 17, 22].map((s) => G.labExitBands(s)),
  };
});
check(JSON.stringify(nums.sizes) === JSON.stringify([8, 8, 9, 10, 12, 12, 13, 17, 22]), 'the labyrinth\'s size by level is as it always was (half widths ' + nums.sizes.join(', ') + ')');
check(JSON.stringify(nums.walls) === JSON.stringify([[0.1, 0.162], [0.14, 0.21], [0.19, 0.25], [0.22, 0.25], [0.22, 0.25]]), 'the walls\' share is drawn between two limits that rise with the level, never over a quarter (8.2.17: two in a hundred more at the low levels): ' + JSON.stringify(nums.walls));
check(JSON.stringify(nums.bands) === JSON.stringify([[[6, 10], [11, 18], [19, 22]], [[6, 10], [11, 18], [19, 27]], [[6, 10], [11, 18], [19, 32]], [[6, 10], [11, 22], [23, 46]], [[6, 10], [11, 29], [30, 59]]]),
  'the exit\'s distance (8.2.17: a step more): near 6 to 10 steps, middling 11 to 18, far 19 and more, middling and far reaching further in a bigger labyrinth: ' + JSON.stringify(nums.bands));

// ------------------------------------------------------------------ hundreds of labyrinths
const made = await page.evaluate(async () => {
  const g = window.__el.game; const G = await import('./js/game.js');
  g.menuIndex = g._menuGoto('standard'); g.input('enter');
  const out = [];
  for (const L of [1, 5, 10, 20, 30]) {
    g.level = L;
    const n = 360;
    const o = { L, n, size: 0, bands: [0, 0, 0], offBand: 0, middle: 0, none: 0, unreachable: 0, sameSquare: 0, startWall: 0, exitWall: 0, outside: 0, foot: [], dens: [], credits: 0, creditFar: 0, ms: 0, starts: new Set() };
    const want = G.labExitBands(G.labSize(L));
    for (let i = 0; i < n; i++) {
      const t0 = performance.now();
      g.generateLabyrinth(false);
      o.ms += performance.now() - t0;
      o.size = g.gridSize;
      const laid = g.labLaid; if (!laid) { o.none += 1; continue; }
      o.bands[laid.band] += 1;
      const start = [...g.playerPos]; const exit = g.exitPos;
      o.starts.add(start.join());
      if (start[0] === 0 && start[1] === 0) o.middle += 1;
      if (g.grid.has(start.join())) o.startWall += 1;
      if (g.grid.has(exit.join())) o.exitWall += 1;
      if (Math.max(Math.abs(start[0]), Math.abs(start[1]), Math.abs(exit[0]), Math.abs(exit[1])) > g.gridSize) o.outside += 1;
      if (start[0] === exit[0] && start[1] === exit[1]) o.sameSquare += 1;
      const far = G.labFootSteps(g.grid, g.gridSize, start);
      const d = far.get(exit.join());
      // Square to square: a plain flood fill, no slants at all.
      const seen = new Set([start.join()]); const q = [start];
      for (let h = 0; h < q.length; h++) for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
        const nx = q[h][0] + dx; const ny = q[h][1] + dy; const k = nx + ',' + ny;
        if (Math.abs(nx) > g.gridSize || Math.abs(ny) > g.gridSize || seen.has(k) || g.grid.has(k)) continue;
        seen.add(k); q.push([nx, ny]);
      }
      if (d === undefined || !seen.has(exit.join())) { o.unreachable += 1; continue; }
      o.foot.push(d);
      const b = want[laid.band]; if (d < b[0] - G.LAB_EXIT_SLACK - 0.01 || d > b[1] + G.LAB_EXIT_SLACK + 0.01) o.offBand += 1;
      o.dens.push(g.grid.size / ((2 * g.gridSize + 1) ** 2));
      if (g.timeCredit) {
        o.credits += 1; const c = g.timeCredit; const cd = far.get(Math.round(c.x) + ',' + Math.round(c.y));
        if (cd === undefined || cd > 14.5) o.creditFar += 1;
        if (c.channel) c.channel.stop(); g.timeCredit = null;
      }
    }
    const mean = (a) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
    o.footMean = mean(o.foot); o.footMin = Math.min(...o.foot); o.footMax = Math.max(...o.foot);
    o.densMean = mean(o.dens); o.densMin = Math.min(...o.dens); o.densMax = Math.max(...o.dens);
    o.starts = o.starts.size; o.ms /= n; delete o.foot; delete o.dens;
    out.push(o);
  }
  return out;
});
const was = { 1: 7.7, 5: 9.3, 10: 11.3, 20: 16.2, 30: 21.4 };     // (the exit on foot, on average, as released in 8.2.15: measured)
for (const o of made) {
  const third = o.n / 3;
  check(o.none === 0 && o.unreachable === 0 && o.sameSquare === 0 && o.startWall === 0 && o.exitWall === 0 && o.outside === 0,
    `level ${o.L}: ${o.n} labyrinths made, every one with a beginning and an exit on open squares inside it, the exit able to be walked to square to square (${(o.ms).toFixed(1)} ms each)`);
  check(o.middle <= o.n * 0.05 && o.starts > o.n * 0.5, `level ${o.L}: you begin on any open square, not always the middle (the middle ${o.middle} times of ${o.n}; ${o.starts} different squares)`);
  check(o.bands.every((b) => b > third * 0.7 && b < third * 1.3) && o.offBand === 0, `level ${o.L}: the exit near, middling or far, each about a third of the time (${o.bands.join(', ')}), always within what was drawn`);
  check(o.footMin >= 5.2 && o.footMean > was[o.L] * 1.05, `level ${o.L}: the exit is ${o.footMean.toFixed(1)} steps off on foot on average (it was ${was[o.L]}), from ${o.footMin.toFixed(1)} to ${o.footMax.toFixed(1)}`);
  check(o.densMax - o.densMin > 0.05, `level ${o.L}: the walls differ from one labyrinth to the next: ${(o.densMin * 100).toFixed(0)} to ${(o.densMax * 100).toFixed(0)} squares in a hundred (${(o.densMean * 100).toFixed(0)} on average)`);
  check(o.credits > o.n * 0.2 && o.credits < o.n * 0.5 && o.creditFar === 0, `level ${o.L}: a time credit in about a third of them (${o.credits}), always a short walk from where you begin`);
}
const l1 = made.find((o) => o.L === 1); const l10 = made.find((o) => o.L === 10);
check(l1.footMean > 12 && l10.footMean > 14, `levels 1 to 10 are no longer a few steps: ${l1.footMean.toFixed(1)} steps on average at level 1 and ${l10.footMean.toFixed(1)} at level 10 (7.7 and 11.3 before 8.2.16)`);
check(l1.densMean > 0.11 && l1.densMean < 0.15 && l10.densMean > 0.20 && l10.densMean < 0.24, `and more of their squares are walls: ${(l1.densMean * 100).toFixed(0)} in a hundred at level 1 (it was 5 before 8.2.16), ${(l10.densMean * 100).toFixed(0)} at level 10 (it was 14)`);

// ------------------------------------------------------------------ walking it, by the game's own steps
const walked = await page.evaluate(async () => {
  const g = window.__el.game; const G = await import('./js/game.js');
  const out = { standard: [], said: [] };
  const speak = g.tts.speak.bind(g.tts); g.tts.speak = (t, o) => { if (t) out.said.push(t); return speak(t, o); };
  // The way to the exit, square to square, by a flood fill back from the exit; walked with the
  // game's own steps, facing each next square.
  const route = () => {
    const from = new Map([[g.exitPos.join(), null]]); const q = [g.exitPos];
    for (let h = 0; h < q.length; h++) for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      const nx = q[h][0] + dx; const ny = q[h][1] + dy; const k = nx + ',' + ny;
      if (Math.abs(nx) > g.gridSize || Math.abs(ny) > g.gridSize || from.has(k) || g.grid.has(k)) continue;
      from.set(k, q[h]); q.push([nx, ny]);
    }
    return from;
  };
  const walk = () => {
    const from = route(); let steps = 0; const level = g.level; const lab = g.labyrinthLevel; const state = g.state;
    for (let i = 0; i < 400 && g.level === level && g.labyrinthLevel === lab && g.state === state; i++) {
      const here = [Math.round(g.playerPos[0]), Math.round(g.playerPos[1])];
      const next = from.get(here.join());
      if (!next) break;
      const dx = next[0] - here[0]; const dy = next[1] - here[1];
      g._turnStop(); g._face(dx === 1 ? Math.PI / 2 : dx === -1 ? -Math.PI / 2 : dy === 1 ? Math.PI : 0, true);
      g.playerPos = [here[0], here[1]];      // (squared up, as a player facing a main direction is)
      g.input('up'); steps += 1;
    }
    return steps;
  };
  for (let k = 0; k < 6; k++) {
    const level = g.level; const start = [...g.playerPos];
    const foot = G.labFootSteps(g.grid, g.gridSize, start).get(g.exitPos.join());
    const steps = walk();
    out.standard.push({ level, next: g.level, steps, foot, state: g.state });
  }
  // The report, a wall and the edge, from wherever the level began.
  g.level = 3; g.generateLabyrinth(false);
  const p0 = [...g.playerPos];
  out.said.length = 0; g.input('enter'); out.report = out.said[out.said.length - 1];
  // The edge: walk west to the edge of the labyrinth along a row cleared for it.
  for (let x = -g.gridSize; x <= g.gridSize; x++) g.grid.delete(x + ',' + Math.round(p0[1]));
  g._turnStop(); g._face(-Math.PI / 2, true);
  for (let i = 0; i < 60; i++) g.input('up');
  out.edge = [Math.round(g.playerPos[0]), -g.gridSize];
  // A wall straight ahead knocks and does not move you.
  g.grid.add((Math.round(g.playerPos[0]) + 1) + ',' + Math.round(g.playerPos[1]));
  g._face(Math.PI / 2, true); const before = [...g.playerPos]; g.input('up');
  out.wall = before[0] === g.playerPos[0] && before[1] === g.playerPos[1];
  g._toMenu('');
  return out;
});
check(walked.standard.every((w) => w.next === w.level + 1 && w.state === 'standard'), 'Standard: walked square to square by the game\'s own steps, every exit ends its level: ' + walked.standard.map((w) => `level ${w.level} in ${w.steps} steps`).join(', '));
check(/^(?:\d+ minutes? )?(?:\d+ seconds? )?left\. Facing [a-z-]+\.$/.test(walked.report), 'the double tap reports as before: ' + walked.report);
check(walked.edge[0] === walked.edge[1] && walked.wall, `the labyrinth's edge stops you where it always did (${walked.edge[0]}), and a wall still knocks`);

// Chaos's labyrinths are laid out the same way.
const chaos = await page.evaluate(async () => {
  const g = window.__el.game; const G = await import('./js/game.js');
  g._chaosPickNext = () => 'standard';
  g.menuIndex = g._menuGoto('chaos'); g.input('enter'); g.frame(1 / 30);
  const out = { state: g.state, chaos: !!g.chaosMode, labs: [] };
  for (let k = 0; k < 5; k++) {
    for (let i = 0; i < 400 && g.state !== 'standard'; i++) g.frame(1 / 30);      // (the wait between levels)
    const start = [...g.playerPos]; const laid = g.labLaid;
    const foot = G.labFootSteps(g.grid, g.gridSize, start).get(g.exitPos.join());
    const band = laid ? G.labExitBands(g.gridSize)[laid.band] : null;
    const lab = g.labyrinthLevel;
    // Walk it.
    const from = new Map([[g.exitPos.join(), null]]); const q = [g.exitPos];
    for (let h = 0; h < q.length; h++) for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      const nx = q[h][0] + dx; const ny = q[h][1] + dy; const key = nx + ',' + ny;
      if (Math.abs(nx) > g.gridSize || Math.abs(ny) > g.gridSize || from.has(key) || g.grid.has(key)) continue;
      from.set(key, q[h]); q.push([nx, ny]);
    }
    let steps = 0;
    for (let i = 0; i < 400 && g.state === 'standard' && g.labyrinthLevel === lab; i++) {
      const here = [Math.round(g.playerPos[0]), Math.round(g.playerPos[1])];
      const next = from.get(here.join()); if (!next) break;
      const dx = next[0] - here[0]; const dy = next[1] - here[1];
      g._turnStop(); g._face(dx === 1 ? Math.PI / 2 : dx === -1 ? -Math.PI / 2 : dy === 1 ? Math.PI : 0, true);
      g.playerPos = [here[0], here[1]];
      g.input('up'); steps += 1;
    }
    out.labs.push({ lab, start, foot, band, inBand: !!band && foot >= band[0] - 0.76 && foot <= band[1] + 0.76, left: g.state !== 'standard' || g.labyrinthLevel !== lab, steps });
  }
  delete g._chaosPickNext; g._toMenu(''); g.chaosMode = false;
  return out;
});
check(chaos.state === 'standard' && chaos.chaos && chaos.labs.length === 5 && chaos.labs.every((l) => l.inBand && l.left),
  'Chaos\'s labyrinths are laid out the same way, and walking to the exit ends each: ' + chaos.labs.map((l) => `labyrinth ${l.lab} from ${l.start.join(' ')}, ${l.foot.toFixed(1)} steps`).join('; '));
check(chaos.labs.some((l) => l.start[0] !== 0 || l.start[1] !== 0), 'there too you begin somewhere other than the middle');

check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
