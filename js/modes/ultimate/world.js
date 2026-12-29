// Ultimate Mode: the world (web 2.0.0, Russell's design of 8 November 2026).
//
// One continuous space, built at random every world: five to ten square areas of
// five kinds (labyrinth, island, tower, battle, event), laid side by side on a
// grid of slots. Every border between two neighbouring areas is either open (the
// two floors simply meet) or a doorway (a wall with a gap you have to find); a
// labyrinth always joins its neighbours through doorways, so its way out is found
// by the next area's sounds leaking through the gap. A labyrinth area has walls
// inside it as well. At least one area is an event area, which has no enemies and
// is the safe zone. Every floor cell of the world can be reached from every
// other: a wall is removed wherever that would not otherwise be so.
//
// The world is made of cells CELL units square: a step is one cell, as in the
// arena modes (3.0 units). Positions are cell centres: x = cx * CELL.
//
// This file has no sound and no DOM in it, so Node can test it (tests/world.mjs).
//
// Web 9.0.0 (Russell, 9 December 2026): every other mode of the game is a kind of
// area too (ultimate/kinds.js): four to six areas a world since
// 10.1.0, in Chaos too. The kinds that would bleed into their neighbours are
// always walled with doorways, as labyrinths are, and two pairs of kinds never stand
// side by side. An Edge area is carved here: a solid rim of floor all the way round
// it, a chasm inside, and the buzzer in the middle, reached by a gravel ledge one step
// wide from the middle of each side of the rim (9.1.12: each one a crossing of The Edge
// itself, laid by its own rule, js/modes/edge-rules.js; the area walled, with a doorway
// in the middle of each side that has a neighbour, so the ledge begins straight ahead
// of the doorway you come in by).

import { KINDS as ALL_KINDS, WALLED, AREAS_ULTIMATE, dealKinds, arrangeKinds } from './kinds.js';
import { layCrossing, ED_PLATFORM, ED_EXIT_DEPTH, ED_EXIT_WIDE } from '../edge-rules.js';

export const CELL = 3.0;
// (10.1.0, Russell, 24 December 2026: worlds of 30 to 60 seconds, so "the world areas were much smaller"; his choice of the
// size: 17 steps, about half as wide, and four to six areas. 33 and eight to twelve until then.)
export const AREA_CELLS = 17;          // an area is this many cells square (51 units)
export const PITCH = AREA_CELLS + 1;   // slot to slot: the shared border line takes one cell
export const WORLD_AREAS = AREAS_ULTIMATE;
export const KINDS = ALL_KINDS;
// The Edge (9.0.0): the rim is this many cells wide all the way round, so the chasm
// can always be walked past and never cuts the world in half.
export const EDGE_RIM = 2;             // (10.1.0: four in the larger areas)
// (9.1.12) Each of its four crossings is a crossing of The Edge itself (edge-rules.js layCrossing) with this
// many bends: as a crossing of The Edge's own run a little way in, or of Chaos's Edge levels (six to twelve).
// With the rim four wide the buzzer in the middle is thirteen stones in from the rim, so a ledge has ten
// stones forward, as it has had since 9.0.5, and what it has sideways is The Edge's own.
// (10.1.0) In the smaller areas the rim is two wide and the buzzer six stones in: a ledge of five stones forward, with four
// bends, and the buzzer stands in the middle of the open stone, two stones from the end of the ledge, straight ahead of it.
export const EDGE_BENDS = [4];
export const EDGE_EXIT = 2;            // stones from the ledge's last to the buzzer
// A doorway into an Edge area is this many cells wide, in the exact middle of its side.
export const EDGE_DOOR_CELLS = 3;
// (9.0.0 to 9.1.11: the platform in the middle was this many cells each way from its middle, five across, and
// the path ran straight for one or two cells. Kept for the tests that read them.)
export const EDGE_PLATFORM = 2;
export const EDGE_RUN = [1, 2];
export const LAB_DENSITY = [0.10, 0.16];   // (0.16 to 0.24 at first: too many turns for the compass)
export const DOOR_CELLS = 2;           // a doorway is this many cells wide
export const OPEN_BORDER_CHANCE = 0.45;
export const SEABED_CELLS = 16;        // the seabed under an island: 17 squares each way, eight steps from the lift to its edge (10.1.0, with the smaller areas; 24, Island Mode's own, from web 5.0.0)

// A seeded random source, so a world can be made again (the tests), or
// Math.random when none is given.
export function rng(seed) {
  if (seed === undefined || seed === null) return Math.random;
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const key = (x, y) => x + ',' + y;
const randint = (r, a, b) => a + Math.floor(r() * (b - a + 1));
const choice = (r, arr) => arr[Math.floor(r() * arr.length)];
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];   // north, east, south, west

// A connected set of n slots on the slot grid, grown from (0, 0).
function growSlots(r, n) {
  const slots = [[0, 0]];
  const have = new Set([key(0, 0)]);
  let guard = 0;
  while (slots.length < n && guard++ < 10000) {
    const [sx, sy] = choice(r, slots);
    const [dx, dy] = choice(r, DIRS);
    const k = key(sx + dx, sy + dy);
    if (have.has(k)) continue;
    have.add(k);
    slots.push([sx + dx, sy + dy]);
  }
  return slots;
}

// Make a world. opts: { seed, areas (count), kinds (forced list, tests), fighting
// (how many areas with enemies at least: 2, or 0 for a Chaos world), only (the kinds
// to deal from, tests) }.
export function makeWorld(opts = {}) {
  const r = rng(opts.seed);
  const n = opts.areas || (opts.kinds ? opts.kinds.length : randint(r, WORLD_AREAS[0], WORLD_AREAS[1]));
  const slots = growSlots(r, n);
  // Kinds (9.0.0, ultimate/kinds.js): a random mix, one of each new kind at most,
  // always a safe zone and some areas with enemies; then dealt over the slots so that
  // no forbidden pair are neighbours. (A forced list is taken as it is given.)
  let kinds;
  if (opts.kinds) {
    kinds = [...opts.kinds];
    if (!kinds.includes('event')) kinds[Math.floor(r() * kinds.length)] = 'event';
  } else {
    const at = new Map(slots.map(([ax, ay], i) => [key(ax, ay), i]));
    const pairs = [];
    slots.forEach(([ax, ay], i) => { for (const [dx, dy] of [[1, 0], [0, 1]]) { const j = at.get(key(ax + dx, ay + dy)); if (j !== undefined) pairs.push([i, j]); } });
    kinds = arrangeKinds(r, dealKinds(r, n, { ...(opts.fighting === undefined ? {} : { fighting: opts.fighting }), only: opts.only || null, never: opts.never || [] }), pairs);
  }
  const areas = slots.map(([ax, ay], i) => {
    const x0 = ax * PITCH; const y0 = ay * PITCH;
    return {
      id: i, ax, ay, kind: kinds[i], x0, y0, x1: x0 + AREA_CELLS - 1, y1: y0 + AREA_CELLS - 1,
      centre: [(x0 + (AREA_CELLS - 1) / 2) * CELL, (y0 + (AREA_CELLS - 1) / 2) * CELL],
      borders: [],
    };
  });
  const slotIndex = new Map(slots.map(([ax, ay], i) => [key(ax, ay), i]));
  const floor = new Set();
  const cellArea = new Map();
  for (const a of areas) {
    for (let x = a.x0; x <= a.x1; x++) for (let y = a.y0; y <= a.y1; y++) { floor.add(key(x, y)); cellArea.set(key(x, y), a.id); }
  }
  // Borders between neighbouring slots (east and south of each slot, once each).
  const borders = [];
  for (const a of areas) {
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const j = slotIndex.get(key(a.ax + dx, a.ay + dy));
      if (j === undefined) continue;
      const b = areas[j];
      const lab = WALLED.includes(a.kind) || WALLED.includes(b.kind);   // (9.0.0: every walled kind, not only labyrinths)
      // (9.1.12, Russell, 15 December 2026: the Edge must play by "the exact same logic" as The Edge, where
      // "the ledge leaves from the middle of the side ahead of you".) An Edge area is always walled, and its
      // doorway is in the exact middle of the side, three cells wide: the ledge to the buzzer leaves the rim
      // from the middle of that side, so it begins straight ahead of the doorway. (Until 9.1.12 an Edge could
      // be open along a whole side, or its doorway anywhere along it, and the one path left from the middle
      // of one side of the four: you came to the chasm anywhere, and had to walk round the rim to find it.)
      const atEdge = a.kind === 'edge' || b.kind === 'edge';
      const type = !lab && !atEdge && r() < OPEN_BORDER_CHANCE ? 'open' : 'door';
      // The cells of the border line between them.
      const line = [];
      if (dx) { const x = a.x1 + 1; for (let y = a.y0; y <= a.y1; y++) line.push([x, y]); }
      else { const y = a.y1 + 1; for (let x = a.x0; x <= a.x1; x++) line.push([x, y]); }
      let open;
      if (type === 'open') open = line;
      else if (atEdge) {
        const at = Math.floor(line.length / 2) - Math.floor(EDGE_DOOR_CELLS / 2);
        open = line.slice(at, at + EDGE_DOOR_CELLS);
      } else {
        const at = randint(r, 2, line.length - 1 - DOOR_CELLS - 1);
        open = line.slice(at, at + DOOR_CELLS);
      }
      for (const [x, y] of open) { floor.add(key(x, y)); cellArea.set(key(x, y), a.id); }
      const door = open.length === line.length ? null
        : [(open[0][0] + open[open.length - 1][0]) / 2 * CELL, (open[0][1] + open[open.length - 1][1]) / 2 * CELL];
      const border = { a: a.id, b: b.id, type, cells: open, door, axis: dx ? 'x' : 'y', line: dx ? a.x1 + 1 : a.y1 + 1 };
      borders.push(border);
      a.borders.push(border); b.borders.push(border);
    }
  }
  // Walls inside labyrinth areas, clear of the cells beside their openings.
  const keepClear = new Set();
  for (const bd of borders) {
    for (const [x, y] of bd.cells) for (const [dx, dy] of DIRS) keepClear.add(key(x + dx, y + dy));
  }
  for (const a of areas) {
    if (a.kind !== 'labyrinth') continue;
    const density = LAB_DENSITY[0] + r() * (LAB_DENSITY[1] - LAB_DENSITY[0]);
    a.density = density;
    for (let x = a.x0; x <= a.x1; x++) {
      for (let y = a.y0; y <= a.y1; y++) {
        const k = key(x, y);
        if (keepClear.has(k)) continue;
        if (r() < density) floor.delete(k);
      }
    }
  }
  // The Edge: its chasm, its platform and its path (they are not floor: nothing is
  // placed there and no route runs across; ultimate.js lets you step onto them).
  for (const a of areas) if (a.kind === 'edge') carveEdge(a, floor, r);
  const world = {
    seed: opts.seed, areas, borders, floor, cellArea,
    bounds: {
      x0: Math.min(...areas.map((a) => a.x0)), x1: Math.max(...areas.map((a) => a.x1)),
      y0: Math.min(...areas.map((a) => a.y0)), y1: Math.max(...areas.map((a) => a.y1)),
    },
  };
  world.carved = connectAll(world, r);
  // A labyrinth's floor cells, for placing things off its walls.
  for (const a of areas) a.floorCells = areaFloor(world, a);
  return world;
}

// An Edge area: everything inside its rim comes out of the floor. `a.chasm` is the
// cells you fall from, `a.gravel` the ledges and the open stone round the buzzer (keys),
// `a.buzzer` the area's middle cell, and `a.crossings` its four crossings, one from the
// middle of each side of the rim: { side (0 north, 1 east, 2 south, 3 west: the side of
// the rim it leaves from), door (the rim's cell beside its first stone), ledge (its
// stones in order from the rim), patch (the open stone at its far end), bends }.
// (`a.path`, `a.pathStart`, `a.pathDoor`, `a.pathSide`: the first of them, as before 9.1.12.)
//
// (9.0.5, Russell, 10 December 2026: "on some generations ... you can't find the buzzer ... you can keep going
// around the edge" - "look at how the regular edge mode uses its logic". 9.1.8, 14 December: "make sure that the
// pathway always leads to the buzzer". 9.1.12, 15 December: "You need to really look at the difference of how
// each edge crossing is laid out in the regular edge mode versus the ultimate mode, and match them both. You
// haven't been doing so".) What was different until 9.1.12, with The Edge's own rule beside it:
// - The path was laid by a rule written for this area, not by The Edge's. It kept within two stones of its
//   line, so it doubled back beside itself, and stretches of it were two stones wide with holes in them: glass
//   clinked to several sides and said nothing of the way on. The Edge's ledge never runs beside itself: a
//   stone of it touches only the one before and the one after, so after a stretch forward exactly one side
//   leads on, and after a stretch sideways the way on is forward.
// - Its first stretch could be three stones straight. The Edge's is never more than two.
// - It ended at the side of a square five across with the buzzer in its middle, up to two stones to one side
//   of where you stepped on. The Edge's ledge ends at open stone three wide and three deep with the buzzer at
//   its far end, straight ahead: you walk straight in.
// - There was one path, from the middle of one side of the four, and you came to the chasm wherever you had
//   walked in: the way toward the buzzer was edge, and so was the way round, however far you went. In The Edge
//   the ledge leaves from the middle of the side ahead of you.
// Now each crossing IS a crossing of The Edge: laid by layCrossing itself (the same function The Edge and
// Chaos's Edge levels call), with the rim in the place of its starting square. One leaves from the middle of
// every side, and every doorway into the area is in the middle of its side (makeWorld), so the ledge begins
// straight ahead of the doorway you come in by, with the buzzer straight ahead beyond it. All four end at
// the one buzzer in the middle, each at its own open stone, three wide and three deep.
export function carveEdge(a, floor, r = Math.random) {
  const size = AREA_CELLS - 2 * EDGE_RIM;              // the inner square: 13 cells
  const mid = Math.floor(size / 2);                     // 6: the buzzer, and the middle of each side
  const P = ED_PLATFORM;
  // In The Edge's plan the starting square's north row is y = -P and the ledge's first stone y = -P - 1. Here
  // the rim is the starting square: the ledge's first stone is the inner square's first row (depth 0), and the
  // exit, the buzzer, is at depth `mid`: plan y = -(P + 1 + mid), straight ahead of the start (plan x = 0).
  // (10.1.0: the exit of the plan is the far side of the open stone; the buzzer is EDGE_EXIT stones in, so ED_EXIT_DEPTH - EDGE_EXIT nearer.)
  const want = [0, -(P + 1 + mid + ED_EXIT_DEPTH - EDGE_EXIT)];
  const local = ([x, y]) => [mid + x, -y - P - 1];      // a stone of the plan, in the inner square's cells, coming in from the north
  const ox = a.x0 + EDGE_RIM; const oy = a.y0 + EDGE_RIM;
  const world = ([px, py]) => [ox + px, oy + py];
  const turnTo = (side) => ([px, py]) => (side === 0 ? [px, py] : side === 1 ? [size - 1 - py, px] : side === 2 ? [size - 1 - px, size - 1 - py] : [py, size - 1 - px]);
  // One crossing that ends at the buzzer: The Edge's own rule, asked again until its exit is the buzzer (its
  // forward stones and its sideways stones are its own choice; about one in twenty ends there).
  const oneCrossing = () => {
    for (let t = 0; t < 4000; t++) {
      const bends = EDGE_BENDS[Math.floor(r() * EDGE_BENDS.length)];
      const lay = layCrossing(bends, r);
      if (lay.exit[0] === want[0] && lay.exit[1] === want[1]) return { lay, bends };
    }
    // (Never in practice.) Two forward, one to the side, two forward, back, and one forward: straight to the buzzer.
    const ledge = []; let x = 0; let y = -P;
    for (const [dx, n] of [[0, 2], [1, 1], [0, 2], [-1, 1], [0, 1]]) for (let k = 0; k < n; k++) { if (dx) x += dx; else y -= 1; ledge.push([x, y]); }
    const patch = [];
    for (let d = 1; d <= ED_EXIT_DEPTH; d++) for (let w = -ED_EXIT_WIDE; w <= ED_EXIT_WIDE; w++) patch.push([x + w, y - d]);
    return { lay: { ledge, patch, exit: [x, y - ED_EXIT_DEPTH] }, bends: 4 };
  };
  let crossings = null;
  for (let attempt = 0; attempt < 200; attempt++) {
    crossings = [];
    for (let side = 0; side < 4; side++) {
      const { lay, bends } = oneCrossing();
      const turn = turnTo(side);
      crossings.push({
        side, bends,
        door: world(turn([mid, -1])),
        ledge: lay.ledge.map((c) => world(turn(local(c)))),
        patch: lay.patch.map((c) => world(turn(local(c)))),
      });
    }
    if (edgeFaults(a, crossings, world([mid, mid])).length === 0) break;
  }
  a.chasm = new Set(); a.gravel = new Set();
  for (let px = 0; px < size; px++) for (let py = 0; py < size; py++) { const [cx, cy] = world([px, py]); floor.delete(key(cx, cy)); a.chasm.add(key(cx, cy)); }
  const lay = (c) => { const k = key(c[0], c[1]); a.chasm.delete(k); a.gravel.add(k); };
  for (const cr of crossings) { for (const c of cr.ledge) lay(c); for (const c of cr.patch) lay(c); }
  a.crossings = crossings;
  a.buzzer = world([mid, mid]);
  // (As before 9.1.12, for what reads one path: the first crossing.)
  a.path = crossings[0].ledge;
  a.pathStart = a.path[0];
  a.pathDoor = crossings[0].door;
  a.pathSide = crossings[0].side;
  return a;
}

// What is wrong with an Edge area's crossings, by The Edge's own rule (nothing, when carveEdge made them; the
// tests ask too): each ledge leaves the rim at its door and nowhere else, each of its stones is one straight
// step from the last, runs straight for two stones at most, and touches, side to side, only the stone
// before it and the stone after it (the rim before the first, its own open stone after the last); the open
// stone is three wide and three deep and ends at the buzzer, straight ahead of the last stone.
export function edgeFaults(a, crossings, buzzer) {
  const faults = [];
  const inRim = ([x, y]) => x >= a.x0 && x <= a.x0 + AREA_CELLS - 1 && y >= a.y0 && y <= a.y0 + AREA_CELLS - 1
    && (x < a.x0 + EDGE_RIM || x > a.x0 + AREA_CELLS - 1 - EDGE_RIM || y < a.y0 + EDGE_RIM || y > a.y0 + AREA_CELLS - 1 - EDGE_RIM);
  const stone = new Map();     // key -> what it is: ['ledge', crossing, index] or ['patch', crossing]
  for (const cr of crossings) {
    cr.ledge.forEach((c, i) => { const k = key(c[0], c[1]); if (stone.has(k)) faults.push(`two stones at ${k}`); stone.set(k, ['ledge', cr.side, i]); });
    for (const c of cr.patch) { const k = key(c[0], c[1]); if (!stone.has(k)) stone.set(k, ['patch', cr.side]); else if (stone.get(k)[0] === 'ledge') faults.push(`a ledge through open stone at ${k}`); }
  }
  for (const cr of crossings) {
    const L = cr.ledge;
    if (cr.patch.length !== ED_EXIT_DEPTH * (2 * ED_EXIT_WIDE + 1)) faults.push(`side ${cr.side}: the open stone is not three by three`);
    const last = L[L.length - 1]; const before = L[L.length - 2];
    const dir = [last[0] - before[0], last[1] - before[1]];
    if (last[0] + dir[0] * EDGE_EXIT !== buzzer[0] || last[1] + dir[1] * EDGE_EXIT !== buzzer[1]) faults.push(`side ${cr.side}: the buzzer is not straight ahead of the last stone`);
    if (Math.abs(L[0][0] - cr.door[0]) + Math.abs(L[0][1] - cr.door[1]) !== 1 || !inRim(cr.door)) faults.push(`side ${cr.side}: the ledge does not leave from its door`);
    let run = 1;
    L.forEach((c, i) => {
      if (inRim(c)) faults.push(`side ${cr.side}: a ledge stone on the rim`);
      const prev = i ? L[i - 1] : cr.door; const next = i < L.length - 1 ? L[i + 1] : [last[0] + dir[0], last[1] + dir[1]];
      if (Math.abs(c[0] - prev[0]) + Math.abs(c[1] - prev[1]) !== 1) faults.push(`side ${cr.side}: a gap in the ledge at stone ${i}`);
      if (i >= 2) { const s1 = [c[0] - L[i - 1][0], c[1] - L[i - 1][1]]; const s0 = [L[i - 1][0] - L[i - 2][0], L[i - 1][1] - L[i - 2][1]]; run = s1[0] === s0[0] && s1[1] === s0[1] ? run + 1 : 1; if (run > 2) faults.push(`side ${cr.side}: more than two stones straight at stone ${i}`); }
      for (const [dx, dy] of DIRS) {
        const n = [c[0] + dx, c[1] + dy];
        if ((n[0] === prev[0] && n[1] === prev[1]) || (n[0] === next[0] && n[1] === next[1])) continue;
        if (stone.has(key(n[0], n[1])) || inRim(n)) faults.push(`side ${cr.side}: stone ${i} touches ground that is not the ledge's next or last stone`);
      }
    });
  }
  return faults;
}

// Every floor cell reachable from every other. Where not, a wall cell that
// touches both the reached and the unreached floor is opened, until it is so.
// Returns how many walls were opened (the tests check it stays small).
export function connectAll(world, r = Math.random) {
  let carved = 0;
  for (let round = 0; round < 500; round++) {
    const cells = [...world.floor];
    if (!cells.length) return carved;
    const reached = floodFrom(world, cells[0]);
    if (reached.size === world.floor.size) return carved;
    // Walls (not floor, inside the world's box or a border line) next to both.
    const candidates = [];
    const seen = new Set();
    for (const k of world.floor) {
      if (!reached.has(k)) continue;
      const [x, y] = k.split(',').map(Number);
      for (const [dx, dy] of DIRS) {
        const wx = x + dx; const wy = y + dy; const wk = key(wx, wy);
        if (world.floor.has(wk) || seen.has(wk)) continue;
        seen.add(wk);
        if (!insideWorld(world, wx, wy)) continue;
        if (DIRS.some(([ex, ey]) => { const nk = key(wx + ex, wy + ey); return world.floor.has(nk) && !reached.has(nk); })) candidates.push(wk);
      }
    }
    if (!candidates.length) {
      // Two cells apart (a wall two thick): open a straight run between them.
      const unreached = cells.find((k) => !reached.has(k));
      const [ux, uy] = unreached.split(',').map(Number);
      let best = null;
      for (const k of reached) {
        const [x, y] = k.split(',').map(Number);
        const d = Math.abs(x - ux) + Math.abs(y - uy);
        if (!best || d < best[0]) best = [d, x, y];
      }
      let [, x, y] = best;
      while (x !== ux || y !== uy) {
        if (x !== ux) x += Math.sign(ux - x); else y += Math.sign(uy - y);
        if (!world.floor.has(key(x, y))) { world.floor.add(key(x, y)); carved += 1; }
      }
      continue;
    }
    const pick = candidates[Math.floor(r() * candidates.length)];
    world.floor.add(pick);
    if (!world.cellArea.has(pick)) {
      const [x, y] = pick.split(',').map(Number);
      const near = DIRS.map(([dx, dy]) => world.cellArea.get(key(x + dx, y + dy))).find((v) => v !== undefined);
      if (near !== undefined) world.cellArea.set(pick, near);
    }
    carved += 1;
  }
  return carved;
}

function insideWorld(world, x, y) {
  const b = world.bounds;
  return x >= b.x0 - 1 && x <= b.x1 + 1 && y >= b.y0 - 1 && y <= b.y1 + 1;
}

export function floodFrom(world, startKey) {
  const reached = new Set([startKey]);
  const queue = [startKey];
  let head = 0;
  while (head < queue.length) {
    const [x, y] = queue[head++].split(',').map(Number);
    for (const [dx, dy] of DIRS) {
      const k = key(x + dx, y + dy);
      if (world.floor.has(k) && !reached.has(k)) { reached.add(k); queue.push(k); }
    }
  }
  return reached;
}

export function areaFloor(world, a) {
  const out = [];
  for (let x = a.x0; x <= a.x1; x++) for (let y = a.y0; y <= a.y1; y++) if (world.floor.has(key(x, y))) out.push([x, y]);
  return out;
}

// ---------------------------------------------------------------- positions
export const toCell = (v) => Math.round(v / CELL);
export const cellOf = (pos) => [toCell(pos[0]), toCell(pos[1])];
export const posOf = (cx, cy) => [cx * CELL, cy * CELL];

export function isFloor(world, cx, cy) { return world.floor.has(key(cx, cy)); }

// The area a position is in (border cells count with the area they were given;
// a position off every area, such as a wall, gets the nearest area).
export function areaAt(world, pos) {
  const [cx, cy] = cellOf(pos);
  const id = world.cellArea.get(key(cx, cy));
  if (id !== undefined) return world.areas[id];
  let best = null;
  for (const a of world.areas) {
    const d = Math.hypot(pos[0] - a.centre[0], pos[1] - a.centre[1]);
    if (!best || d < best[0]) best = [d, a];
  }
  return best ? best[1] : null;
}

// The nearest point of an area's square to a position, in world units, and how
// far outside it the position is (0 inside).
export function nearestPointOf(a, pos) {
  const lo = [a.x0 * CELL, a.y0 * CELL]; const hi = [a.x1 * CELL, a.y1 * CELL];
  const px = Math.max(lo[0], Math.min(hi[0], pos[0]));
  const py = Math.max(lo[1], Math.min(hi[1], pos[1]));
  return [[px, py], Math.hypot(pos[0] - px, pos[1] - py)];
}

// Where a neighbouring area's sound reaches a listener from: through the doorway
// when the two areas join through one, else the nearest point of the border.
export function leakPoint(world, listenerArea, area, pos) {
  const bd = area.borders.find((b) => (b.a === listenerArea.id && b.b === area.id) || (b.b === listenerArea.id && b.a === area.id));
  if (bd && bd.door) return bd.door;
  return nearestPointOf(area, pos)[0];
}

// (10.0.2, Russell, 22 December 2026: "when there's a world on the other side of a wall, the world makes its sound. It's not
// supposed to unless you find a doorway".) How far a position is from where a neighbouring area can be heard: from the
// doorway itself where a wall stands between the two, however near that wall is; from the border where it is open; never
// (Infinity) for an area that is no neighbour. (Until then it was the distance to the area's square, so a place was heard
// all along the wall between.)
const borderOf = (la, area) => area.borders.find((b) => (b.a === la.id && b.b === area.id) || (b.b === la.id && b.a === area.id));
function gapBox(bd) {
  const xs = bd.cells.map((c) => c[0]); const ys = bd.cells.map((c) => c[1]);
  return [(Math.min(...xs) - 0.5) * CELL, (Math.min(...ys) - 0.5) * CELL, (Math.max(...xs) + 0.5) * CELL, (Math.max(...ys) + 0.5) * CELL];
}
export function gapDistance(listenerArea, area, pos) {
  const bd = borderOf(listenerArea, area);
  if (!bd) return Infinity;
  if (!bd.door) return nearestPointOf(area, pos)[1];
  const [x0, y0, x1, y1] = gapBox(bd);
  return Math.hypot(Math.max(x0 - pos[0], 0, pos[0] - x1), Math.max(y0 - pos[1], 0, pos[1] - y1));
}
// Where a thing at `to` in a neighbouring area is heard from: itself, where the straight line to it runs through the
// doorway; otherwise as far off as it is, by way of the side of the doorway nearest that line. (Never through the wall.)
export function throughGap(listenerArea, area, from, to) {
  const bd = borderOf(listenerArea, area);
  if (!bd || !bd.door) return to;
  const i = bd.axis === 'x' ? 0 : 1; const j = 1 - i;
  const line = bd.line * CELL;
  const t = (line - from[i]) / ((to[i] - from[i]) || 1e-9);
  if (!(t > 0 && t < 1)) return to;
  const box = gapBox(bd);
  const at = from[j] + t * (to[j] - from[j]);
  const by = Math.max(box[j], Math.min(box[j + 2], at));
  if (by === at) return to;
  const way = [0, 0]; way[i] = line - from[i]; way[j] = by - from[j];
  const far = Math.hypot(to[0] - from[0], to[1] - from[1]) / (Math.hypot(way[0], way[1]) || 1);
  return [from[0] + way[0] * far, from[1] + way[1] * far];
}

// (11.4.0) The way a bus takes from a place in one area to the middle of another: through the doorways and borders of the fewest
// areas between them. [{ area, from, to, length }], one stretch for each area it passes through; null when there is no way.
export function busRoad(world, start, pos, goal) {
  const came = new Map([[start.id, null]]);
  const next = [start];
  while (next.length && !came.has(goal.id)) {
    const a = next.shift();
    for (const bd of a.borders) {
      const id = bd.a === a.id ? bd.b : bd.a;
      if (!came.has(id)) { came.set(id, { from: a, bd }); next.push(world.areas[id]); }
    }
  }
  if (!came.has(goal.id)) return null;
  const hops = [];
  for (let a = goal; came.get(a.id); a = came.get(a.id).from) hops.unshift({ to: a, bd: came.get(a.id).bd });
  const mid = (bd) => bd.door || [bd.cells.reduce((s, c) => s + c[0], 0) / bd.cells.length * CELL, bd.cells.reduce((s, c) => s + c[1], 0) / bd.cells.length * CELL];
  const road = []; let area = start; let at = [...pos];
  const add = (to) => { road.push({ area, from: at, to, length: Math.hypot(to[0] - at[0], to[1] - at[1]) }); at = to; };
  for (const h of hops) { add([...mid(h.bd)]); area = h.to; }
  add([...goal.centre]);
  return road;
}

// The echo weights of a position over the areas near it: its own area, and,
// within BLEND units of a border, the area across that border too.
export const BLEND = 9.0;
export function echoMix(world, pos) {
  const a = areaAt(world, pos);
  if (!a) return {};
  const mix = { [a.id]: 1.0 };
  for (const bd of a.borders) {
    const other = bd.a === a.id ? bd.b : bd.a;
    const linePos = bd.line * CELL;
    const d = Math.abs((bd.axis === 'x' ? pos[0] : pos[1]) - linePos);
    if (d >= BLEND) continue;
    // Through a doorway the other side is heard only near the gap itself.
    if (bd.door) {
      const along = bd.axis === 'x' ? Math.abs(pos[1] - bd.door[1]) : Math.abs(pos[0] - bd.door[0]);
      if (along > BLEND) continue;
    }
    const w = 0.5 * (1 - d / BLEND);
    mix[other] = Math.max(mix[other] || 0, w);
    mix[a.id] = Math.min(mix[a.id], 1 - w);
  }
  return mix;
}

// A random floor cell of an area at least `minDist` units from `from` and from
// everything in `avoid`, or null.
export function randomFloor(world, a, r, { from = null, minDist = 0, maxDist = Infinity, avoid = [], clearance = 9.0, tries = 200 } = {}) {
  const cells = a.floorCells || areaFloor(world, a);
  if (!cells.length) return null;
  for (let i = 0; i < tries; i++) {
    const [cx, cy] = cells[Math.floor(r() * cells.length)];
    const p = posOf(cx, cy);
    if (from) { const d = Math.hypot(p[0] - from[0], p[1] - from[1]); if (d < minDist || d > maxDist) continue; }
    if (avoid.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < clearance)) continue;
    return p;
  }
  return null;
}

// ---------------------------------------------------------------- the compass
// The shortest walk from a cell to any cell of an area that `isGoal(area)`
// accepts, as the cells after the start, or null when already there or no way.
// With `goalCell`, the goal is that one cell instead (the bus, say).
export function routeToward(world, fromCell, isGoal, goalCell = null) {
  const start = key(fromCell[0], fromCell[1]);
  if (!world.floor.has(start)) return null;
  const goalKey = goalCell ? key(goalCell[0], goalCell[1]) : null;
  const atGoal = (k, id) => (goalKey ? k === goalKey : (id !== undefined && isGoal(world.areas[id])));
  if (atGoal(start, world.cellArea.get(start))) return null;
  const prev = new Map([[start, null]]);
  const queue = [start];
  let head = 0;
  while (head < queue.length) {
    const k = queue[head++];
    const [x, y] = k.split(',').map(Number);
    const id = world.cellArea.get(k);
    if (k !== start && atGoal(k, id)) {
      const path = [];
      for (let cur = k; cur && cur !== start; cur = prev.get(cur)) path.push(cur.split(',').map(Number));
      return path.reverse();
    }
    for (const [dx, dy] of DIRS) {
      const nk = key(x + dx, y + dy);
      if (world.floor.has(nk) && !prev.has(nk)) { prev.set(nk, k); queue.push(nk); }
    }
  }
  return null;
}

// The route's first leg: its direction (one of DIRS), how many steps it runs
// straight before the route turns, and whether it reaches the goal without
// turning; null when already there or no way. (The compass speaks this.)
export function firstLegToward(world, fromCell, isGoal, goalCell = null) {
  const path = routeToward(world, fromCell, isGoal, goalCell);
  if (!path || !path.length) return null;
  const dir = [path[0][0] - fromCell[0], path[0][1] - fromCell[1]];
  let steps = 1;
  for (let i = 1; i < path.length; i++) {
    const d = [path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]];
    if (d[0] !== dir[0] || d[1] !== dir[1]) break;
    steps += 1;
  }
  return { dir, steps, arrives: steps === path.length };
}

// The first step alone, or null (see firstLegToward).
export function firstStepToward(world, fromCell, isGoal) {
  const leg = firstLegToward(world, fromCell, isGoal);
  return leg ? leg.dir : null;
}

// Steps from a cell to the nearest goal area (the tests), or Infinity.
export function stepsToward(world, fromCell, isGoal) {
  const start = key(fromCell[0], fromCell[1]);
  const dist = new Map([[start, 0]]);
  const queue = [start];
  let head = 0;
  while (head < queue.length) {
    const k = queue[head++];
    const id = world.cellArea.get(k);
    if (id !== undefined && isGoal(world.areas[id])) return dist.get(k);
    const [x, y] = k.split(',').map(Number);
    for (const [dx, dy] of DIRS) {
      const nk = key(x + dx, y + dy);
      if (world.floor.has(nk) && !dist.has(nk)) { dist.set(nk, dist.get(k) + 1); queue.push(nk); }
    }
  }
  return Infinity;
}

// The seabed under an island: its own square floor, the elevator in the middle.
export function makeSeabed() {
  const half = Math.floor(SEABED_CELLS / 2);
  const floor = new Set();
  for (let x = -half; x <= half; x++) for (let y = -half; y <= half; y++) floor.add(key(x, y));
  return { floor, half, elevator: [0, 0] };
}
