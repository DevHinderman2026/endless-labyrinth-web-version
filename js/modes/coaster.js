// The roller coaster's ride (web 9.1.28, Russell, 19 December 2026): the same ride in the Water Park (js/modes/park.js),
// Chaos's water parks and The Cursed Park's free park, and in Ultimate Mode's water parks (js/modes/ultimate/areas/
// park.js). Every choice was his, one question at a time (project doc claude/web-9.1.27-...-roller-coaster-design.md).
//
// The train climbs, its chain clacking; the clacking stops; it drops. Then the curves, one after another: the rush of
// the rails swells on your left or on your right for COASTER_SWELL seconds. Flick that way before it is at its loudest
// and you lean into the curve: the rush sweeps through the middle. Flick the other way, or not at all, and it is the
// lifeguard's whistle, and the ride goes on. At the end of the ride the token is yours.
//
// All its sounds are parts of one recording he chose (tools/coaster/make_sounds.py, the coaster pack).

export const COASTER_CHAIN = 'wp_coaster_chain';     // looped: its beacon, its climb, and the cursed coaster circling
export const COASTER_RUN = 'wp_coaster_run';         // looped: the train rolling between the curves
export const COASTER_DROP = 'wp_coaster_drop';
export const COASTER_CURVES = ['wp_coaster_curve_1', 'wp_coaster_curve_2'];
export const COASTER_CLIMB = 4.0;                    // seconds up, the chain clacking
export const COASTER_TOP = 0.6;                      // ... quiet at the top
export const COASTER_FALL = 4.6;                     // ... from the drop to the first curve
export const COASTER_SWELL = 1.5;                    // ... a curve's rush, from its first sound to its loudest
export const COASTER_LATE = 0.2;                     // ... a lean this much after that still counts
export const COASTER_COUNT = [4, 8];                 // curves: the first park, the most (one more every park)
export const COASTER_GAP = [1.7, 0.8];               // seconds from one curve at its loudest to the next one's first sound: first park, least
export const COASTER_GAP_LESS = 0.15;                // ... less every park
export const COASTER_SWEEP = 0.35;                   // seconds for the rush to sweep to the middle once you lean
export const COASTER_OUT = 1.6;                      // seconds from the last curve to the station

export function curvesFor(park) { return Math.min(COASTER_COUNT[1], COASTER_COUNT[0] + Math.max(0, park - 1)); }
export function curveGapFor(park) { return Math.max(COASTER_GAP[1], Math.round((COASTER_GAP[0] - COASTER_GAP_LESS * Math.max(0, park - 1)) * 100) / 100); }

// The sides the curves go: never the same way three times running.
export function dealCurves(n, rand = Math.random) {
  const out = [];
  while (out.length < n) {
    let s = rand() < 0.5 ? -1 : 1; const k = out.length;
    if (k >= 2 && out[k - 1] === s && out[k - 2] === s) s = -s;
    out.push(s);
  }
  return out;
}

export function newRide(curves, gap, rand = Math.random) {
  return { stage: 'climb', t: 0, sides: dealCurves(curves, rand), gap, i: 0, curve: null, leaned: 0, missed: 0 };
}

// How far a cursed coaster's charge can run from here, this way, before the fence (x0, x1, y0, y1): it goes straight, and stops there.
export function straightRun(from, dir, b) {
  let most = Infinity;
  if (dir[0] > 1e-6) most = Math.min(most, (b.x1 - from[0]) / dir[0]); else if (dir[0] < -1e-6) most = Math.min(most, (b.x0 - from[0]) / dir[0]);
  if (dir[1] > 1e-6) most = Math.min(most, (b.y1 - from[1]) / dir[1]); else if (dir[1] < -1e-6) most = Math.min(most, (b.y0 - from[1]) / dir[1]);
  return Math.max(0, most);
}

// One frame of the ride. `on` is what the place does: drop(), curve(side, k), sweep(curve, amount from 0, at the side, to 1, the
// middle), miss(), done().
export function rideTick(r, dt, on) {
  r.t += dt;
  if (r.stage === 'climb') { if (r.t >= COASTER_CLIMB) { r.stage = 'top'; r.t -= COASTER_CLIMB; } return; }
  if (r.stage === 'top') { if (r.t >= COASTER_TOP) { r.stage = 'fall'; r.t -= COASTER_TOP; on.drop(); } return; }
  if (r.stage === 'fall') { if (r.t >= COASTER_FALL) { r.stage = 'curves'; r.t = 0; r.wait = 0; } else return; }
  if (r.stage === 'curves') {
    const c = r.curve;
    if (!c) {
      r.wait -= dt;
      if (r.wait > 0) return;
      r.curve = { side: r.sides[r.i], t: 0, lean: 0, sweep: 0, voice: on.curve(r.sides[r.i], r.i) };
      return;
    }
    c.t += dt;
    if (c.lean === c.side && c.sweep < 1) { c.sweep = Math.min(1, c.sweep + dt / COASTER_SWEEP); on.sweep(c, c.sweep); }
    if (c.t < COASTER_SWELL + COASTER_LATE) return;
    // Past its loudest: leaned into, or missed (a lean the wrong way was the whistle at once).
    if (!c.lean) { r.missed += 1; on.miss(); if (r.over) return; }
    if (c.lean === c.side && c.sweep < 1) on.sweep(c, 1);
    r.curve = null; r.i += 1; r.wait = r.gap - COASTER_LATE;
    if (r.i >= r.sides.length) { r.stage = 'out'; r.t = 0; }
    return;
  }
  if (r.stage === 'out' && r.t >= COASTER_OUT) { r.stage = 'done'; on.done(); }
}

// A flick to a side (-1 left, 1 right): one lean for each curve. True when it did something.
export function rideLean(r, side, on) {
  const c = r.curve;
  if (r.stage !== 'curves' || !c || c.lean) return false;
  c.lean = side;
  if (side === c.side) { r.leaned += 1; return true; }
  r.missed += 1; on.miss();
  return true;
}
