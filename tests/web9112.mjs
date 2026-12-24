// Web 9.1.12 (Russell, 15 December 2026): the Edge in Ultimate Mode, and in Chaos's worlds, plays by the exact
// same rules as The Edge itself: there is one set of rules (js/modes/edge-rules.js), and both use it.
//   "The same logic, and I mean the exact same logic used when you're walking on the edge, needs to apply to
//    ultimate mode ... When you kick pebbles over the edge, they should always sound in front of you ... really
//    look at the difference of how each edge crossing is laid out in the regular edge mode versus the ultimate
//    mode, and match them both."
// No browser needed:
//   node tests/web9112.mjs
// (tests/web9112b.mjs plays it in the real game, in a browser.)

import { readFileSync } from 'node:fs';
import * as rules from '../js/modes/edge-rules.js';
import * as theEdge from '../js/modes/edge.js';
import { carveEdge, edgeFaults, makeWorld, floodFrom, key, rng, CELL, AREA_CELLS, EDGE_RIM, EDGE_BENDS, EDGE_EXIT, EDGE_DOOR_CELLS, posOf, cellOf } from '../js/modes/ultimate/world.js';
import { WALLED } from '../js/modes/ultimate/kinds.js';
import edge from '../js/modes/ultimate/areas/edge.js';

let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const QUARTER = Math.PI / 2;
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];      // north, east, south, west
const forwardOf = (face) => [Math.sin(face), -Math.cos(face)];
const src = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// ------------------------------------------------------------------ 1. one set of rules
check(theEdge.mainOf === rules.mainOf && theEdge.turnCell === rules.turnCell && theEdge.ED_DRIFT === rules.ED_DRIFT && theEdge.ED_RUN === rules.ED_RUN
  && theEdge.ED_EXIT_DEPTH === rules.ED_EXIT_DEPTH && theEdge.ED_PLATFORM === rules.ED_PLATFORM,
  'The Edge takes its rules (the main direction of a step, the drift, the runs, the open stone) from js/modes/edge-rules.js');
{
  // The Edge's own layCrossing is the rule's, with the mode's random numbers: the same numbers, the same crossing.
  const seq = (seed) => { const r = rng(seed); return r; };
  let same = true;
  for (let s = 1; s <= 200 && same; s++) {
    const was = Math.random; Math.random = seq(s);
    const a = theEdge.layCrossing(6 + 2 * (s % 13));
    Math.random = was;
    const b = rules.layCrossing(6 + 2 * (s % 13), seq(s));
    same = JSON.stringify([a.ledge, a.patch, a.exit]) === JSON.stringify([b.ledge, b.patch, b.exit]);
  }
  check(same, 'a crossing of The Edge (and of a Chaos Edge level, which is the same code) is laid out by that rule: the same numbers give the same crossing, for six to thirty bends');
}
{
  const world = src('../js/modes/ultimate/world.js'); const area = src('../js/modes/ultimate/areas/edge.js'); const mode = src('../js/modes/edge.js'); const story = src('../js/modes/story.js');
  check(/import \{[^}]*layCrossing[^}]*\} from '\.\.\/edge-rules\.js'/.test(world) && /layCrossing\(bends, r\)/.test(world),
    'World Survival Mode lays each crossing of its Edge area with that very function (ultimate/world.js carveEdge calls layCrossing)');
  check(/import \{[^}]*glassSpots[^}]*kickSpot[^}]*\} from '\.\.\/\.\.\/edge-rules\.js'/.test(area) && /glassSpots\(g\.playerPos, g\._utForward\(\), CELL\)/.test(area) && /kickSpot\(g\.playerPos, g\._utForward\(\), CELL, back\)/.test(area)
    && /glassSpots\(this\.playerPos, this\._forward\(\), ED_STEP\)/.test(mode) && /kickSpot\(this\.playerPos, this\._forward\(\), ED_STEP, back\)/.test(mode)
    && /glassSpots\(this\.playerPos, this\._forward\(\), SM_STEP\)/.test(story) && /kickSpot\(from, f, SM_STEP/.test(story),
    'where the glass and the kicked stone are heard is one rule too: The Edge, Chaos\'s Edge levels, Story Mode\'s Edge chapter and World Survival\'s Edge area all call glassSpots and kickSpot');
  check(CELL === theEdge.ED_STEP && edge.kind === 'edge', 'a step at the World Survival Edge is a step at The Edge');
}

// ------------------------------------------------------------------ 2. the same layout, by one checker
// A checker of its own (not the game's), for a ledge given as its stones in order with the ground it leaves
// from (`ground(cell)`: the starting square, or the rim) and its forward direction. What The Edge promises:
//   - the first stone is one step forward from the middle of the starting side;
//   - every stone is one straight step from the last: forward or sideways, never back;
//   - never more than two stones straight;
//   - never more than ED_DRIFT stones to either side of where it began;
//   - never beside itself: a stone touches, side to side, only the stone before it and the stone after it;
//   - after a stretch forward the way on is to one side, after a stretch sideways it is forward;
//   - it ends at open stone three wide and three deep, straight on, with the exit at its far end.
function faultsOf({ ledge, patch, exit, startCell, fwd, ground, deep = 3 }) {
  const out = [];
  const side = [-fwd[1], fwd[0]];
  const along = (c) => (c[0] - startCell[0]) * fwd[0] + (c[1] - startCell[1]) * fwd[1];
  const across = (c) => (c[0] - startCell[0]) * side[0] + (c[1] - startCell[1]) * side[1];
  const stones = new Set(ledge.map((c) => key(c[0], c[1])));
  const patchSet = new Set(patch.map((c) => key(c[0], c[1])));
  if (along(ledge[0]) !== 1 || across(ledge[0]) !== 0) out.push('does not leave from the middle, straight ahead');
  let run = 0; let prevStep = null;
  ledge.forEach((c, i) => {
    const prev = i ? ledge[i - 1] : startCell;
    const st = [c[0] - prev[0], c[1] - prev[1]];
    if (Math.abs(st[0]) + Math.abs(st[1]) !== 1) out.push(`gap at ${i}`);
    if (st[0] === -fwd[0] && st[1] === -fwd[1]) out.push(`goes back at ${i}`);
    run = prevStep && prevStep[0] === st[0] && prevStep[1] === st[1] ? run + 1 : 1;
    if (run > 2) out.push(`three straight at ${i}`);
    if (prevStep && (prevStep[0] !== st[0] || prevStep[1] !== st[1])) {
      const wasFwd = prevStep[0] === fwd[0] && prevStep[1] === fwd[1]; const isFwd = st[0] === fwd[0] && st[1] === fwd[1];
      if (wasFwd === isFwd) out.push(`a turn right round at ${i}`);      // sideways to the other side: never
    }
    prevStep = st;
    if (Math.abs(across(c)) > rules.ED_DRIFT) out.push(`drifts ${across(c)} at ${i}`);
    const next = i < ledge.length - 1 ? ledge[i + 1] : [c[0] + fwd[0], c[1] + fwd[1]];
    for (const [dx, dy] of DIRS) {
      const n = [c[0] + dx, c[1] + dy];
      if ((n[0] === prev[0] && n[1] === prev[1]) || (n[0] === next[0] && n[1] === next[1])) continue;
      if (stones.has(key(n[0], n[1])) || patchSet.has(key(n[0], n[1])) || ground(n)) out.push(`stone ${i} beside other ground`);
    }
  });
  const last = ledge[ledge.length - 1];
  if (prevStep[0] !== fwd[0] || prevStep[1] !== fwd[1]) out.push('the last stretch is not forward');
  if (patch.length !== 9) out.push('open stone not three by three');
  for (let d = 1; d <= 3; d++) for (let w = -1; w <= 1; w++) if (!patchSet.has(key(last[0] + fwd[0] * d + side[0] * w, last[1] + fwd[1] * d + side[1] * w))) out.push('open stone not straight on');
  if (exit[0] !== last[0] + fwd[0] * deep || exit[1] !== last[1] + fwd[1] * deep) out.push('exit not where it should be, straight ahead');
  return out;
}

// The Edge itself: crossings of six to thirty bends.
{
  let bad = 0; let n = 0; let example = '';
  for (let s = 1; s <= 3000; s++) {
    const bends = 6 + 2 * (s % 13);
    const lay = rules.layCrossing(bends, rng(s));
    const P = rules.ED_PLATFORM;
    const f = faultsOf({ ledge: lay.ledge, patch: lay.patch, exit: lay.exit, startCell: [0, -P], fwd: [0, -1], ground: ([x, y]) => Math.abs(x) <= P && Math.abs(y) <= P });
    n += 1; if (f.length) { bad += 1; example = example || f[0]; }
  }
  check(bad === 0, `The Edge: ${n} crossings of six to thirty bends keep every one of its promises (${bad} wrong${example ? ': ' + example : ''})`);
}

// Ultimate's Edge area: each of its four crossings, by the very same checker.
const carve = (seed) => {
  const a = { id: 0, kind: 'edge', x0: 0, y0: 0, x1: AREA_CELLS - 1, y1: AREA_CELLS - 1, x: {} };
  const floor = new Set();
  for (let x = 0; x < AREA_CELLS; x++) for (let y = 0; y < AREA_CELLS; y++) floor.add(key(x, y));
  carveEdge(a, floor, rng(seed));
  return { a, floor };
};
const INWARD = [[0, 1], [-1, 0], [0, -1], [1, 0]];     // from a side of the rim (0 north, 1 east, 2 south, 3 west) toward the buzzer
const inRim = (a, [x, y]) => x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1 && (x < a.x0 + EDGE_RIM || x > a.x1 - EDGE_RIM || y < a.y0 + EDGE_RIM || y > a.y1 - EDGE_RIM);
{
  let bad = 0; let n = 0; let example = ''; let own = 0; const lens = []; const bends = new Set(); let mids = true; let rims = true; let four = true;
  const N = 3000;
  for (let s = 1; s <= N; s++) {
    const { a, floor } = carve(s);
    if (a.crossings.length !== 4 || new Set(a.crossings.map((c) => c.side)).size !== 4) four = false;
    if (edgeFaults(a, a.crossings, a.buzzer).length) own += 1;
    const mid = [a.x0 + 8, a.y0 + 8];
    for (const cr of a.crossings) {
      const fwd = INWARD[cr.side];
      // Every other crossing's stones are ground this ledge must keep clear of, as the rim is.
      const others = new Set(); for (const o of a.crossings) if (o !== cr) for (const c of [...o.ledge, ...o.patch]) others.add(key(c[0], c[1]));
      const mine = new Set(cr.patch.map((c) => key(c[0], c[1])));
      const f = faultsOf({ ledge: cr.ledge, patch: cr.patch, exit: a.buzzer, deep: EDGE_EXIT, startCell: cr.door, fwd, ground: (c) => inRim(a, c) || (others.has(key(c[0], c[1])) && !mine.has(key(c[0], c[1]))) });
      n += 1; if (f.length) { bad += 1; example = example || `seed ${s} side ${cr.side}: ${f[0]}`; }
      lens.push(cr.ledge.length); bends.add(cr.bends);
      if (cr.side % 2 === 0 ? cr.door[0] !== mid[0] : cr.door[1] !== mid[1]) mids = false;
      if (!inRim(a, cr.door) || !floor.has(key(cr.door[0], cr.door[1]))) rims = false;
    }
    // The rim is whole, and nothing inside it is floor.
    for (let x = 0; x < AREA_CELLS && rims; x++) for (let y = 0; y < AREA_CELLS; y++) {
      const rim = inRim(a, [x, y]);
      if (rim !== floor.has(key(x, y))) { rims = false; break; }
    }
    if (a.buzzer[0] !== mid[0] || a.buzzer[1] !== mid[1]) mids = false;
  }
  check(four, `an Edge area of World Survival Mode has four crossings, one from each side of the rim (${N} areas)`);
  check(bad === 0 && own === 0, `each one keeps every promise The Edge's own crossings keep, by the same checker: never beside itself, never back, two straight at most, within four of its line, the open stone three by three straight on (${n} crossings, ${bad} wrong${example ? ': ' + example : ''})`);
  check(mids && rims, 'each leaves the rim from the exact middle of its side, the buzzer is in the exact middle of the area, and the rim is whole all the way round');
  check(Math.min(...lens) >= 7 && Math.max(...lens) <= 9 && [...bends].every((b) => EDGE_BENDS.includes(b)),
    `a ledge is ${Math.min(...lens)} to ${Math.max(...lens)} stones (10.1.0; 14 to 24 in the larger areas), with ${[...bends].sort((p, q) => p - q).join(', ')} bends: as a crossing of The Edge or of a Chaos Edge level`);
}

// ------------------------------------------------------------------ 3. the same way across, by ear
// A player who goes by The Edge's own help: throw glass ahead, toward the buzzer; a clink, step; a whoosh, try
// one side, then the other; after a step to the side, try ahead again, and keep to that side until ahead is safe.
function byEar({ stone, start, fwd, exit, limit = 400 }) {
  let at = [...start]; let steps = 0; let throws = 0; let side = null;
  const left = [fwd[1], -fwd[0]]; const right = [-fwd[1], fwd[0]];
  const ok = (d) => { throws += 1; return stone([at[0] + d[0], at[1] + d[1]]); };
  for (let i = 0; i < limit; i++) {
    if (at[0] === exit[0] && at[1] === exit[1]) return { done: true, steps, throws };
    if (ok(fwd)) { at = [at[0] + fwd[0], at[1] + fwd[1]]; steps += 1; side = null; continue; }
    let moved = false;
    for (const d of side ? [side] : [left, right]) if (ok(d)) { at = [at[0] + d[0], at[1] + d[1]]; steps += 1; side = d; moved = true; break; }
    if (!moved) return { done: false, steps, throws, stuck: at };
  }
  return { done: false, steps, throws, lost: at };
}
{
  let crossed = 0; const n = 2000;
  for (let s = 1; s <= n; s++) {
    const lay = rules.layCrossing(6 + 2 * (s % 13), rng(s));
    if (byEar({ stone: ([x, y]) => lay.stones.has(key(x, y)), start: [0, 0], fwd: [0, -1], exit: lay.exit }).done) crossed += 1;
  }
  check(crossed === n, `The Edge: from the middle of the starting square, going by ear alone reaches the buzzer on every crossing (${crossed} of ${n})`);
}
// In Ultimate: walk in through a doorway (any of its three cells, anywhere in the square, turned a little off),
// with the area's own code moving you (entered, stepped), then go by ear in the same way.
const walker = (a, floor) => {
  const sounds = []; const g = {
    ut: { face: 0, paid: new Set() }, playerPos: [0, 0], audio: { has: () => true },
    _utForward() { return forwardOf(this.ut.face); },
    _uaShot(name, pos, volume, opts) { sounds.push({ name, pos, from: [...this.playerPos], face: this.ut.face, opts: opts || {} }); },
    _utLater(delay, name, pos, opts) { sounds.push({ name, pos, from: [...this.playerPos], face: this.ut.face, later: true, opts: opts || {} }); },
  };
  const e = Object.create(edge);
  const state = { fell: null, door: false };
  e._fall = (gg, aa, from) => { state.fell = from; };
  e._door = () => { state.door = true; };
  const inArea = (c) => c[0] >= a.x0 && c[0] <= a.x1 + 1 && c[1] >= a.y0 && c[1] <= a.y1 + 1;      // (with the border lines it owns, to the east and south)
  const open = (c) => floor.has(key(c[0], c[1])) || a.chasm.has(key(c[0], c[1])) || a.gravel.has(key(c[0], c[1]));
  // One step, as js/modes/ultimate.js _utStep takes it: where you face outside the Edge, the main direction inside it.
  const step = (way) => {
    const was = inArea(cellOf(g.playerPos));
    const f = g._utForward();
    let dir = way === 'up' ? f : [-f[0], -f[1]];
    if (was) dir = e.beforeStep(g, a, dir, way);
    const from = [...g.playerPos];
    const to = [from[0] + dir[0] * CELL, from[1] + dir[1] * CELL];
    if (!open(cellOf(to)) && !inArea(cellOf(to)) === false && !open(cellOf(to))) return false;
    g.playerPos = to;
    const now = inArea(cellOf(to));
    if (now && !was) e.entered(g, a, { kind: 'battle' });
    if (now) e.stepped(g, a, from, to, way);
    return true;
  };
  const throwGlass = () => { a.x.thrownAt = -9; const n = sounds.length; e.attack(g, a); return sounds.slice(n); };
  return { g, e, sounds, state, step, throwGlass };
};
const bearing = (s) => { let b = Math.atan2(s.pos[0] - s.from[0], -(s.pos[1] - s.from[1])) - s.face; while (b > Math.PI) b -= 2 * Math.PI; while (b < -Math.PI) b += 2 * Math.PI; return b * 180 / Math.PI; };
{
  let crossed = 0; let tried = 0; let onLine = true; let centred = true; let worstGlass = 0; let worstKick = 0; let kicks = 0; let fell = 0; const stepsTaken = [];
  for (let s = 1; s <= 300; s++) {
    const { a, floor } = carve(s);
    // The doorways (as makeWorld cuts them): three cells in the middle of each side's border line.
    const lines = { 0: [a.x0 + 8, a.y0 - 1], 1: [a.x1 + 1, a.y0 + 8], 2: [a.x0 + 8, a.y1 + 1], 3: [a.x0 - 1, a.y0 + 8] };
    for (const cr of a.crossings) {
      const fwd = INWARD[cr.side]; const along = [-fwd[1], fwd[0]];
      for (const off of [-1, 0, 1]) {
        const door = [lines[cr.side][0] + along[0] * off, lines[cr.side][1] + along[1] * off];
        floor.add(key(door[0], door[1]));
        const w = walker(a, floor);
        // Outside the doorway, in line with this cell of it, off the middle of the square, turned a little off.
        const p = posOf(door[0] - fwd[0], door[1] - fwd[1]);
        const wob = [(s % 3 - 1) * 1.2, ((s + off) % 3 - 1) * 1.1];
        w.g.playerPos = [p[0] + along[0] * wob[0], p[1] + along[1] * wob[0]];
        const face0 = Math.atan2(fwd[0], -fwd[1]);
        w.g.ut.face = face0;
        for (let i = 0; i < 3; i++) w.step('up');           // through the doorway and onto the rim
        tried += 1;
        const c0 = cellOf(w.g.playerPos); const mid = [a.x0 + 8, a.y0 + 8];
        if (cr.side % 2 === 0 ? c0[0] !== mid[0] : c0[1] !== mid[1]) onLine = false;
        const pc = posOf(c0[0], c0[1]); if (Math.abs(pc[0] - w.g.playerPos[0]) > 1e-9 || Math.abs(pc[1] - w.g.playerPos[1]) > 1e-9) centred = false;
        // By ear, turned up to 40 degrees off the way each time.
        const left = [fwd[1], -fwd[0]]; const right = [-fwd[1], fwd[0]];
        const turnTo = (d, i) => { w.g.ut.face = Math.atan2(d[0], -d[1]) + ((i * 7 + s) % 9 - 4) * 10 * Math.PI / 180; };
        const safe = (d, i) => { turnTo(d, i); const got = w.throwGlass(); const first = got.find((x) => !x.later); worstGlass = Math.max(worstGlass, ...got.map((x) => Math.abs(bearing(x)))); return first && first.name === 'ed_glass_stone'; };
        const go = (d, i) => { turnTo(d, i); const n = w.sounds.length; w.step('up'); for (const k of w.sounds.slice(n)) if (k.name === 'ed_kick') { kicks += 1; worstKick = Math.max(worstKick, Math.abs(bearing(k))); } };
        let side = null; let steps = 0;
        for (let i = 0; i < 400 && !w.state.door && !w.state.fell; i++) {
          if (safe(fwd, i)) { go(fwd, i); steps += 1; side = null; continue; }
          let moved = false;
          for (const d of side ? [side] : [left, right]) if (safe(d, i)) { go(d, i); steps += 1; side = d; moved = true; break; }
          if (!moved) break;
        }
        if (w.state.fell) fell += 1;
        if (w.state.door) { crossed += 1; stepsTaken.push(steps); }
        floor.delete(key(door[0], door[1]));
      }
    }
  }
  check(onLine && centred, `World Survival: walking in through a doorway, by any of its three cells, from anywhere in the square, you stand on the doorway's middle line and on the middle of your stone (${tried} ways in)`);
  check(crossed === tried && fell === 0, `and from there, going by ear in the very same way, straight on, reaches the buzzer every time, with no fall (${crossed} of ${tried}; ${Math.min(...stepsTaken)} to ${Math.max(...stepsTaken)} steps from the doorway)`);
  check(worstGlass < 0.01, `every piece of glass on the way, and its breaking below, was heard straight in front, turned up to 40 degrees off (worst ${worstGlass.toFixed(3)} degrees)`);
  check(kicks > 1000 && worstKick < 0.01, `every stone kicked off the edge was heard straight in front of you (${kicks} kicks, worst ${worstKick.toFixed(3)} degrees off; it was heard in the middle of the next square, to one side when you were turned or off the middle of your own)`);
}

// ------------------------------------------------------------------ 4. the kicked stone
{
  const { a, floor } = carve(7);
  const cr = a.crossings[0]; const fwd = INWARD[cr.side];
  const w = walker(a, floor);
  const stone0 = cr.ledge[0];
  // Onto the first stone from the rim, turned off: if the stone after is not straight on, a kick; find a stone
  // of the ledge whose way on is to the side (the end of a forward stretch).
  let at = -1;
  for (let i = 1; i < cr.ledge.length - 1; i++) {
    const c = cr.ledge[i]; const p = cr.ledge[i - 1];
    if (c[0] - p[0] === fwd[0] && c[1] - p[1] === fwd[1] && a.chasm.has(key(c[0] + fwd[0], c[1] + fwd[1]))) { at = i; break; }
  }
  const c = cr.ledge[at]; const p = cr.ledge[at - 1];
  let worst = 0; let heard = 0; let levels = true; let flat = true;
  for (const turn of [-40, -30, -15, 0, 15, 30, 40]) {
    w.sounds.length = 0;
    w.g.playerPos = posOf(p[0], p[1]);
    w.g.ut.face = Math.atan2(fwd[0], -fwd[1]) + turn * Math.PI / 180;
    w.step('up');
    const k = w.sounds.find((x) => x.name === 'ed_kick');
    if (!k) continue;
    heard += 1; worst = Math.max(worst, Math.abs(bearing(k)));
    if (Math.abs(Math.hypot(k.pos[0] - k.from[0], k.pos[1] - k.from[1]) - CELL) > 1e-9) levels = false;
    if (k.opts.height) flat = false;
  }
  check(at > 0 && heard === 7 && worst < 0.01 && levels && flat, `a step that brings you to the edge kicks a stone, heard one step straight in front of you, turned up to 40 degrees off, at your own height (${heard} of 7, worst ${worst.toFixed(3)} degrees)`);
  // Backing up to an edge behind you: the stone goes behind you, as in The Edge.
  w.sounds.length = 0;
  w.g.playerPos = posOf(c[0], c[1]);
  w.g.ut.face = Math.atan2(-fwd[0], fwd[1]) + 20 * Math.PI / 180;      // facing back the way you came, turned a little
  w.step('down');                                                        // a step back: away from the way you face, onto... the edge side
  const kb = w.sounds.find((x) => x.name === 'ed_kick');
  const backOk = w.state.fell ? null : kb;
  // (From the stretch's last stone, a step back goes forward along the crossing, off the ledge: a fall. So back
  // up from the stone before it instead, onto the last stone, where the edge is then behind you.)
  w.state.fell = null; w.sounds.length = 0;
  w.g.playerPos = posOf(p[0], p[1]);
  w.step('down');
  const kb2 = w.sounds.find((x) => x.name === 'ed_kick');
  check(!!kb2 && Math.abs(Math.abs(bearing(kb2)) - 180) < 0.01, `backing up to an edge behind you kicks a stone too, heard straight behind you, as in The Edge (${kb2 ? bearing(kb2).toFixed(1) : 'none'} degrees; until now a step back gave no warning here)`);
  void backOk; void stone0;
}
// The Edge's own kick is the same rule: straight ahead of the way you walked.
{
  const pos = [6, -9];
  let worst = 0;
  for (const deg of [-40, -20, 0, 20, 40, 130, 220]) {
    const f = forwardOf(deg * Math.PI / 180);
    const k = rules.kickSpot(pos, f, 3.0, false); const b = rules.kickSpot(pos, f, 3.0, true); const gl = rules.glassSpots(pos, f, 3.0);
    const off = (q) => { let x = Math.atan2(q[0] - pos[0], -(q[1] - pos[1])) - deg * Math.PI / 180; while (x > Math.PI) x -= 2 * Math.PI; while (x < -Math.PI) x += 2 * Math.PI; return Math.abs(x * 180 / Math.PI); };
    worst = Math.max(worst, off(k), Math.abs(off(b) - 180), off(gl.at), off(gl.below));
    if (Math.abs(Math.hypot(gl.below[0] - pos[0], gl.below[1] - pos[1]) - 9) > 1e-9 || Math.abs(Math.hypot(k[0] - pos[0], k[1] - pos[1]) - 3) > 1e-9) worst = 99;
  }
  check(worst < 0.01, 'the rule itself: the kicked stone one step straight ahead of the way you walked, the glass one step straight ahead, its breaking below three steps straight ahead, whichever way you face');
}

// ------------------------------------------------------------------ 5. in whole worlds
{
  let edges = 0; let changed = 0; let doorsWrong = 0; let borders = 0; let cut = 0; let neighbours = 0; let notWalled = 0; let split = 0; let worlds = 0;
  for (let s = 1; s <= 700; s++) {
    for (const opts of [{ seed: s }, { seed: s, areas: 3 + (s % 2), fighting: 0 }]) {       // a World Survival world, and a Chaos world's size
      const w = makeWorld(opts);
      worlds += 1;
      if (floodFrom(w, [...w.floor][0]).size !== w.floor.size) split += 1;
      for (const a of w.areas) if (a.kind === 'edge') {
        edges += 1;
        if ([...a.chasm, ...a.gravel].some((k) => w.floor.has(k)) || a.crossings.some((c) => !w.floor.has(key(...c.door)))) changed += 1;
        if (edgeFaults(a, a.crossings, a.buzzer).length) changed += 1;
        // The rim, and nothing cut into or out of it.
        for (let x = a.x0; x <= a.x1 && !cut; x++) for (let y = a.y0; y <= a.y1; y++) if (inRim(a, [x, y]) !== w.floor.has(key(x, y))) { cut += 1; break; }
        for (const bd of a.borders) {
          borders += 1; neighbours += 1;
          if (bd.type !== 'door') notWalled += 1;
          const mid = bd.axis === 'x' ? a.y0 + 8 : a.x0 + 8;
          const cells = bd.cells.map((c) => (bd.axis === 'x' ? c[1] : c[0])).sort((p, q) => p - q);
          if (cells.length !== EDGE_DOOR_CELLS || cells[0] !== mid - 1 || cells[2] !== mid + 1) doorsWrong += 1;
          // Straight in from the doorway's middle: the rim, then that side's ledge.
          const side = bd.axis === 'x' ? (bd.line > a.x0 ? 1 : 3) : (bd.line > a.y0 ? 2 : 0);
          const cr = a.crossings.find((c) => c.side === side); const fwd = INWARD[side];
          const lineCell = bd.axis === 'x' ? [bd.line, mid] : [mid, bd.line];
          let c = lineCell; let n = 0;
          while (n < 8 && !(c[0] === cr.ledge[0][0] && c[1] === cr.ledge[0][1])) { c = [c[0] + fwd[0], c[1] + fwd[1]]; n += 1; if (!w.floor.has(key(c[0], c[1])) && !a.gravel.has(key(c[0], c[1]))) { doorsWrong += 1; break; } }
          if (n !== EDGE_RIM + 1) doorsWrong += 1;
        }
      }
    }
  }
  check(edges > 200 && changed === 0 && cut === 0, `in ${worlds} whole worlds (World Survival's and Chaos's sizes) nothing made afterwards changes an Edge's chasm, ledges, doors or rim (${edges} Edge areas)`);
  check(WALLED.includes('edge') && notWalled === 0 && doorsWrong === 0, `an Edge area is always walled, each neighbour reached by a doorway three cells wide in the exact middle of the side, and straight in from it lie the rim's four steps and then that side's ledge (${borders} doorways)`);
  check(split === 0, 'and every world is still in one piece: every floor cell can be reached from every other');
}

// ------------------------------------------------------------------ 6. the compass, the double tap, the elevator
{
  const { a } = carve(21);
  const g = { playerPos: [0, 0] };
  let nearest = true; let words = true; let back = true;
  for (const cr of a.crossings) {
    // On the rim near this side's door: that door is the one named and led to.
    const out = DIRS[cr.side];
    const spot = [cr.door[0] + out[0] * 2 + (cr.side % 2 ? 0 : 3), cr.door[1] + out[1] * 2 + (cr.side % 2 ? 3 : 0)];
    g.playerPos = posOf(spot[0], spot[1]);
    const d = edge.startDoor(a, g.playerPos);
    if (d[0] !== cr.door[0] || d[1] !== cr.door[1]) nearest = false;
    if (!/^The path to the buzzer begins \d+ steps? (north|south|east|west)( and \d+ steps? (east|west))? of here\.$/.test(edge.brief(g, a))) words = false;
    g.playerPos = posOf(cr.door[0], cr.door[1]);
    if (edge.brief(g, a) !== 'The path to the buzzer begins here.') words = false;
    // A fall from this crossing: the elevator sets you back on the rim beside this crossing, facing it.
    const stone = cr.ledge[5];
    const r = edge._rimSpot(a, posOf(stone[0], stone[1]));
    const want = posOf(cr.ledge[0][0] + out[0] * 2, cr.ledge[0][1] + out[1] * 2);
    const f = forwardOf(r.face); const inw = INWARD[cr.side];
    if (r.pos[0] !== want[0] || r.pos[1] !== want[1] || Math.abs(f[0] - inw[0]) > 1e-9 || Math.abs(f[1] - inw[1]) > 1e-9) back = false;
  }
  g.playerPos = posOf(a.crossings[2].ledge[3][0], a.crossings[2].ledge[3][1]);
  const onPath = edge.brief(g, a);
  check(nearest && words && /^The buzzer is /.test(onPath), 'on the rim the compass and the double tap name the nearest of the four starts, in the words they have always used; on a ledge, where the buzzer is');
  check(back, 'after a fall the elevator sets you back on the rim beside the ledge you fell from, facing it');
}

console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
