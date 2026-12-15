// The Edge's own rules, in one place (web 9.1.12, Russell, 15 December 2026).
//
// "The same logic, and I mean the exact same logic used when you're walking on the edge, needs to
// apply to ultimate mode ... really look at the difference of how each edge crossing is laid out in
// the regular edge mode versus the ultimate mode, and match them both."
//
// Until 9.1.12 the Edge existed twice: The Edge itself (js/modes/edge.js, which Chaos's Edge levels
// play) and a second copy of its rules written for Ultimate Mode's Edge area
// (js/modes/ultimate/world.js carveEdge and ultimate/areas/edge.js), which Chaos's worlds share. The
// copy laid its path out by a rule of its own and placed its sounds its own way, and each time one was
// put right the other was not. Now there is one set of rules, here, and both play by it:
//
//   layCrossing   how a crossing is laid out: the ledge, one stone wide, straight for one or two
//                 stones, then a quarter turn; only ever forward or sideways, never back, so the
//                 buzzer is always ahead; never beside itself; and at the far side the open stone,
//                 three wide and three deep, with the buzzer at its far end.
//   mainOf        a step and a throw go in the main direction nearest the way you face.
//   glassSpots    thrown glass is heard one step straight ahead of you, and glass that goes over the
//                 edge breaks two steps further out, straight ahead.
//   kickSpot      the stone your foot kicks off the edge is heard one step straight ahead of the way
//                 you walked: in front of you when you walk forward (behind you only when you back up
//                 to an edge behind you).
//
// This file has no sound and no DOM in it, so Node can test it (tests/web9112.mjs).

import { wrapAngle, QUARTER, COMPASS_DIRS } from '../turning.js';

export const ED_PLATFORM = 2;                   // the starting square: this many stones each way from its middle (five across)
// (8.0.3, Russell, 25 November 2026: on crossing 2 the way toward the buzzer kept being
// edge, and he could not find a way round. The path could wander off sideways and even
// back, away from the buzzer.) Now it only ever goes forward or sideways, never back:
// forward, then a jog of one or two steps left or right, then forward again, so the
// buzzer is always somewhere ahead, and at every bend after going forward one of the two
// sides leads on; after going sideways, the way on is always forward. Nor does it drift
// more than this many steps to either side of where it began.
export const ED_DRIFT = 4;
export const ED_RUN = [1, 2];                   // stones straight between two bends (never more than two)
export const ED_EXIT_DEPTH = 3;                 // the open stone at the far side: this many steps deep ...
export const ED_EXIT_WIDE = 1;                  // ... and this many stones to each side of the ledge (three across)

// What is heard, and how loud, on any Edge (9.1.12: here, so that no Edge has numbers of its own).
export const ED_THROW_GAP = 0.3;                // seconds between two throws, at least
export const ED_DROP_DELAY = [1.8, 2.4];        // seconds before glass that went over the edge breaks far below
export const ED_DROP_LEVEL = 0.18;              // how loud that is: far below
// The buzzer: as loud as The Museum's door, heard from anywhere on the crossing: never quieter than the
// floor, and full by the time you reach it.
export const ED_BUZZ_GAIN = 1.0;
export const ED_BUZZ_FLOOR = 0.3;
export const ED_BUZZ_RANGE = 90.0;
// How loud the buzzer is from `d` units away.
export function buzzLevel(d) { return Math.min(1.0, Math.max(ED_BUZZ_FLOOR, 1.0 - d / ED_BUZZ_RANGE) * ED_BUZZ_GAIN); }

const key = (x, y) => `${x},${y}`;

// The main direction nearest a facing: 0 north, 1 east, 2 south, 3 west.
export function mainOf(face) { return Math.round(wrapAngle(face) / QUARTER) % 4; }
// The same as a step on the grid ([east, south]).
export function mainDir(face) { return COMPASS_DIRS[mainOf(face)]; }
// A stone of the plan (forward = north), turned k quarter turns clockwise.
export function turnCell([x, y], k) {
  let p = [x, y];
  for (let i = 0; i < ((k % 4) + 4) % 4; i++) p = [-p[1], p[0]];
  return p;
}

// ------------------------------------------------------------------ the crossing
// A crossing laid out, facing north from the middle of the starting square:
//   { stones: Set of 'x,y', exit: [x, y], ledge: [[x, y]...], platform: [[x, y]...], patch: [[x, y]...] }
// The ledge leaves from the middle of the square's north side; it runs ED_RUN stones
// at a time between quarter-turn bends, never beside itself (a stone of the ledge
// touches, side to side, only the stones before and after it), and ends in a patch
// of open stone ED_EXIT_DEPTH deep and three across with the exit at its far end.
// `rand`: numbers from 0 up to 1 (Math.random, read afresh each time, so the Daily Challenge can seed it;
// a world's own seeded numbers in Ultimate Mode).
export function layCrossing(bends, rand = () => Math.random()) {
  const randint = (a, b) => a + Math.floor(rand() * (b - a + 1));
  const choice = (arr) => arr[Math.floor(rand() * arr.length)];
  bends += bends % 2;      // (even: the last stretch, and the exit, straight ahead)
  const P = ED_PLATFORM;
  const platform = [];
  for (let x = -P; x <= P; x++) for (let y = -P; y <= P; y++) platform.push([x, y]);
  for (let attempt = 0; attempt < 400; attempt++) {
    const stones = new Set(platform.map(([x, y]) => key(x, y)));
    const ledge = [];
    let pos = [0, -P]; let dir = [0, -1];
    // Free: not a stone yet, and touching (side to side) no stone but the one it comes from.
    const free = (c, from) => {
      if (stones.has(key(c[0], c[1]))) return false;
      for (const [dx, dy] of COMPASS_DIRS) {
        const n = [c[0] + dx, c[1] + dy];
        if (n[0] === from[0] && n[1] === from[1]) continue;
        if (stones.has(key(n[0], n[1]))) return false;
      }
      return true;
    };
    let ok = true;
    for (let b = 0; b <= bends && ok; b++) {
      const len = randint(ED_RUN[0], ED_RUN[1]);
      for (let i = 0; i < len; i++) {
        const next = [pos[0] + dir[0], pos[1] + dir[1]];
        if (!free(next, pos)) { ok = false; break; }
        stones.add(key(next[0], next[1])); ledge.push(next); pos = next;
      }
      if (!ok || b === bends) break;
      // After going sideways: forward again. After going forward: a jog left or right,
      // whichever the next stone can go (both: either), never further than ED_DRIFT out.
      if (dir[0] !== 0) { dir = [0, -1]; continue; }
      const sides = [[-1, 0], [1, 0]].filter((d) => Math.abs(pos[0] + d[0] * ED_RUN[1]) <= ED_DRIFT || Math.abs(pos[0] + d[0]) < Math.abs(pos[0]));
      const can = sides.filter((d) => free([pos[0] + d[0], pos[1] + d[1]], pos));
      if (!can.length) { ok = false; break; }
      dir = choice(can);
    }
    if (!ok) continue;
    // The open stone at the far side, straight on from the last stone of the ledge.
    const side = [-dir[1], dir[0]];
    const patch = [];
    for (let d = 1; d <= ED_EXIT_DEPTH; d++) {
      for (let s = -ED_EXIT_WIDE; s <= ED_EXIT_WIDE; s++) patch.push([pos[0] + dir[0] * d + side[0] * s, pos[1] + dir[1] * d + side[1] * s]);
    }
    const patchKeys = new Set(patch.map(([x, y]) => key(x, y)));
    const clash = patch.some(([x, y]) => {
      if (stones.has(key(x, y))) return true;
      for (const [dx, dy] of COMPASS_DIRS) {
        const n = key(x + dx, y + dy);
        if (patchKeys.has(n) || n === key(pos[0], pos[1])) continue;
        if (stones.has(n)) return true;
      }
      return false;
    });
    if (clash) continue;
    for (const [x, y] of patch) stones.add(key(x, y));
    const exit = [pos[0] + dir[0] * ED_EXIT_DEPTH, pos[1] + dir[1] * ED_EXIT_DEPTH];
    return { stones, exit, ledge, platform, patch };
  }
  // (Never in practice: a straight ledge always fits.)
  const stones = new Set(platform.map(([x, y]) => key(x, y)));
  const ledge = [];
  for (let i = 1; i <= 4; i++) { ledge.push([0, -P - i]); stones.add(key(0, -P - i)); }
  const patch = [];
  for (let d = 1; d <= ED_EXIT_DEPTH; d++) for (let s = -1; s <= 1; s++) { patch.push([s, -P - 4 - d]); stones.add(key(s, -P - 4 - d)); }
  return { stones, exit: [0, -P - 4 - ED_EXIT_DEPTH], ledge, platform, patch };
}

// ------------------------------------------------------------------ where its sounds are heard
// (8.0.2, Russell, 25 November 2026: the glass is always heard straight in front of you, never off to
// the right or left, even when you face a little off a main direction. Where it lands, safe or not, is
// still the step in the nearest main direction.) `pos`: where you stand; `forward`: the way you face, a
// unit vector ([east, south]); `step`: one step's length. `at`: where the glass is heard, landing on
// the gravel or flying out over the edge; `below`: where glass that went over the edge is heard breaking
// far below, two steps further out, straight ahead (9.1.9).
export function glassSpots(pos, forward, step) {
  const at = [pos[0] + forward[0] * step, pos[1] + forward[1] * step];
  return { at, below: [at[0] + forward[0] * step * 2, at[1] + forward[1] * step * 2] };
}

// (9.1.12, Russell, 15 December 2026: "When you kick pebbles over the edge, they should always sound in
// front of you because that's the whole point.") The stone your foot kicks off the edge is heard one step
// straight ahead of the way you walked, as the glass is: straight in front of you when you walked
// forward, even turned a little off a main direction (`back`: straight behind you, when you backed up to
// an edge behind you). Until 9.1.12 it was played in the middle of the next square in the main direction,
// so turned a little off, or standing off the middle of your square, it was heard to one side.
export function kickSpot(pos, forward, step, back = false) {
  const s = back ? -step : step;
  return [pos[0] + forward[0] * s, pos[1] + forward[1] * s];
}
