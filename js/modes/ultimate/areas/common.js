// Ultimate Mode's new kinds of area (web 9.0.0): what they share.
//
// Every area file here is Ultimate Mode's own. None of them reads the code of the mode
// it comes from (Russell, 9 December 2026: "no other mode may be touched"): only that
// mode's sounds are used, by their names, and its rules are written again here, shorter,
// as Ultimate Mode needs them. tests/web900.mjs checks the names against the modes'.
// (They must not import js/modes/ultimate.js either: it imports them.)

import { CELL } from '../world.js';

export const HEAR = 70.0;                       // as far as a thing is heard inside its area (ultimate.js HEAR_RANGE)
export const STEP = CELL;                       // one step
export const REACH = 3.2;                       // walking onto a thing: its square or the next (ultimate.js PICKUP_REACH)
export const ARRIVE_SAFE = 3.0;                 // seconds nothing can touch you after an area sets you down somewhere

// What everything in the new areas pays, times the world's multiplier in Ultimate Mode
// (a starting scale, Russell's to judge by ear), and the Chaos time each gives in a
// Chaos world. Each pays once a world; only a cursed ride keeps paying.
export const PAY = {
  // (9.1.32, Russell, 20 December 2026: the seconds, in a Chaos world, chosen by him one at a time.)
  // (9.1.47, Russell, 22 December 2026) The same act, the same seconds as on every other Chaos level: a case 8, a hole, an
  // attraction, a ride and a box 10, a voice 5, a museum 60 for all of it and nothing a memory. A finished drive has no like there.
  abyssCase: [20, 8], edgeBuzzer: [60, 30], memory: [20, 0], soul: [60, 60], roadCar: [10, 5], drive: [30, 15],
  caveHole: [60, 10], attraction: [15, 10], ride: [15, 10], toyBox: [20, 10], find: [15, 5], thirdFind: [40, 0],
};

export const rand = () => Math.random();        // read afresh each time, so the Daily Challenge can seed it (js/daily.js)
export const uniform = (a, b) => a + (b - a) * rand();
export const randint = (a, b) => a + Math.floor(rand() * (b - a + 1));
export const choice = (arr) => arr[Math.floor(rand() * arr.length)];
export const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
export const plural = (n, word, many = word + 's') => (n === 1 ? word : many);
export const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const lerp = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const perSecond = (stepsPerMinute) => stepsPerMinute / 60 * STEP;   // steps a minute, in units a second

export function pointToSegment(p, a, b) {
  const dx = b[0] - a[0]; const dy = b[1] - a[1];
  const span = dx * dx + dy * dy;
  const t = span <= 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / span));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

// How many of a thing an area holds: `early` in the run's easy stretch, rising in a
// straight line to `peak` at the run's peak (g._utClimb: 0 to 1; a Chaos world reads
// its own time the same way).
export function byClimb(g, early, peak) { return Math.round(lerp(early, peak, g._uaClimb())); }

// The first of these names the sound packs have, or null.
export function firstHad(audio, names) { return names.find((n) => audio.has(n)) || null; }
export function had(audio, names) { return names.filter((n) => audio.has(n)); }

// The world's bounds of an area, in units, `inset` units inside its walls.
export function boundsOf(a, inset = 0) {
  return { x0: a.x0 * CELL + inset, x1: a.x1 * CELL - inset, y0: a.y0 * CELL + inset, y1: a.y1 * CELL - inset };
}
export function insideOf(a, p, inset = 0) { const b = boundsOf(a, inset); return p[0] >= b.x0 && p[0] <= b.x1 && p[1] >= b.y0 && p[1] <= b.y1; }
// A random spot of an area, `inset` units inside its walls, on the middle of a square.
export function randomSpot(a, inset = 6.0) {
  const n = Math.ceil(inset / CELL);
  return [randint(a.x0 + n, a.x1 - n) * CELL, randint(a.y0 + n, a.y1 - n) * CELL];
}
// A random spot at least `apart` from everything in `avoid` ([pos, radius] pairs or
// plain positions), or the best found.
export function clearSpot(a, avoid = [], apart = 9.0, inset = 6.0, tries = 200) {
  let best = null; let bestGap = -Infinity;
  for (let i = 0; i < tries; i++) {
    const p = randomSpot(a, inset);
    let gap = Infinity;
    for (const q of avoid) { const pos = Array.isArray(q[0]) ? q[0] : q; const r = Array.isArray(q[0]) ? q[1] : 0; gap = Math.min(gap, dist2(p, pos) - r); }
    if (gap >= apart) return p;
    if (gap > bestGap) { best = p; bestGap = gap; }
  }
  return best;
}
