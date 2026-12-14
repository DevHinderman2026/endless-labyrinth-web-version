// Web 9.1.8 (Russell, 14 December 2026): at the Edge in Ultimate Mode (and Chaos's worlds), thrown glass
// is always heard straight in front of you, as in The Edge itself since 8.0.2; and the Edge's path always
// leads from the rim to the buzzer. No browser needed:
//   node tests/web918.mjs

import { carveEdge, makeWorld, key, rng, CELL, AREA_CELLS, EDGE_RIM, posOf } from '../js/modes/ultimate/world.js';
import edge from '../js/modes/ultimate/areas/edge.js';

let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const QUARTER = Math.PI / 2;
const forwardOf = (face) => [Math.sin(face), -Math.cos(face)];     // as js/turning.js: 0 north, clockwise

// ------------------------------------------------------------------ the glass, straight ahead
// An Edge area of its own, a fake game that records where each sound is played.
const area = { id: 0, kind: 'edge', x0: 0, y0: 0, x1: AREA_CELLS - 1, y1: AREA_CELLS - 1, x: {} };
const floor = new Set();
for (let x = 0; x < AREA_CELLS; x++) for (let y = 0; y < AREA_CELLS; y++) floor.add(key(x, y));
carveEdge(area, floor, rng(7));
const played = [];
const g = {
  ut: { face: 0 }, playerPos: [0, 0],
  audio: { has: () => true },
  _utForward() { return forwardOf(this.ut.face); },
  _uaShot(name, pos) { played.push({ name, pos }); },
  _utLater() {},
};
// Where a sound is heard, as an angle from the way you face (degrees, + to the right).
const bearing = (pos) => {
  const dx = pos[0] - g.playerPos[0]; const dy = pos[1] - g.playerPos[1];
  let a = Math.atan2(dx, -dy) - g.ut.face;
  while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI;
  return a * 180 / Math.PI;
};
const throwAt = (cell, face, off = [0, 0]) => {
  played.length = 0; area.x.thrownAt = -9;
  g.ut.face = face;
  const p = posOf(cell[0], cell[1]);
  g.playerPos = [p[0] + off[0], p[1] + off[1]];
  edge.attack(g, area);
  return played[0];
};

// On the path's first stone, facing along it, turned a little off and standing off the middle of the square.
const start = area.path[0]; const next = area.path[1];
const along = Math.round(Math.atan2(next[0] - start[0], -(next[1] - start[1])) / QUARTER) * QUARTER;
let worst = 0; let rightSquare = true;
for (const turn of [-40, -30, -15, 0, 15, 30, 40]) {
  for (const off of [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2], [1.1, -1.1]]) {
    const s = throwAt(start, along + turn * Math.PI / 180, off);
    worst = Math.max(worst, Math.abs(bearing(s.pos)));
    // Safe or not is still decided by the next square in the nearest main direction: the next stone.
    if (s.name !== 'ed_glass_stone') rightSquare = false;
  }
}
check(worst < 0.01, `thrown glass is heard straight ahead whichever way you face and wherever you stand in the square (worst ${worst.toFixed(3)} degrees off; it was up to 40 and more)`);
check(rightSquare, 'turned up to 40 degrees off along the path, the glass still lands on its next stone (a clink, safe)');
const d = throwAt(start, along);
check(Math.abs(Math.hypot(d.pos[0] - g.playerPos[0], d.pos[1] - g.playerPos[1]) - CELL) < 1e-9, 'the glass is heard one step away');
// Facing off the path, into the chasm: it whooshes over the edge, still straight ahead.
const sideways = along + QUARTER;
const sd = [Math.round(Math.sin(sideways)), Math.round(-Math.cos(sideways))];
const intoChasm = area.chasm.has(key(start[0] + sd[0], start[1] + sd[1]));
const w = throwAt(start, sideways + 20 * Math.PI / 180, [0.8, -0.6]);
check(!intoChasm || (w.name === 'ed_glass_whoosh' && Math.abs(bearing(w.pos)) < 0.01), 'glass thrown off the path whooshes over the edge, heard straight ahead');

// ------------------------------------------------------------------ the path always leads to the buzzer
let bad = 0; const n = 5000;
const plat = (a, c) => Math.abs(c[0] - a.buzzer[0]) <= 2 && Math.abs(c[1] - a.buzzer[1]) <= 2;
for (let s = 1; s <= n; s++) {
  const a = { x0: 0, y0: 0, x1: AREA_CELLS - 1, y1: AREA_CELLS - 1 };
  const f = new Set();
  for (let x = 0; x < AREA_CELLS; x++) for (let y = 0; y < AREA_CELLS; y++) f.add(key(x, y));
  carveEdge(a, f, rng(s));
  let ok = f.has(key(...a.pathDoor));
  ok = ok && Math.abs(a.pathDoor[0] - a.path[0][0]) + Math.abs(a.pathDoor[1] - a.path[0][1]) === 1;
  for (let i = 1; i < a.path.length && ok; i++) ok = Math.abs(a.path[i][0] - a.path[i - 1][0]) + Math.abs(a.path[i][1] - a.path[i - 1][1]) === 1;
  const last = a.path[a.path.length - 1];
  ok = ok && [[0, 1], [1, 0], [0, -1], [-1, 0]].some(([dx, dy]) => plat(a, [last[0] + dx, last[1] + dy]));
  // From the rim's door, over gravel alone, to the buzzer.
  const seen = new Set([key(...a.pathDoor)]); const q = [a.pathDoor]; let found = false;
  while (q.length && ok) {
    const [x, y] = q.shift();
    if (x === a.buzzer[0] && y === a.buzzer[1]) { found = true; break; }
    for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) { const k = key(x + dx, y + dy); if (!seen.has(k) && a.gravel.has(k)) { seen.add(k); q.push([x + dx, y + dy]); } }
  }
  ok = ok && found;
  for (let x = 0; x < AREA_CELLS && ok; x++) for (let y = 0; y < AREA_CELLS; y++) {
    const rim = x < EDGE_RIM || y < EDGE_RIM || x >= AREA_CELLS - EDGE_RIM || y >= AREA_CELLS - EDGE_RIM;
    if (rim && !f.has(key(x, y))) { ok = false; break; }
  }
  if (!ok) bad += 1;
}
check(bad === 0, `${n} Edge areas: the path leaves the rim beside its door, each stone one straight step from the next, its last stone beside the platform, and the buzzer reached over gravel (${bad} wrong)`);

let edges = 0; let changed = 0;
for (let s = 1; s <= 600; s++) {
  const wld = makeWorld({ seed: s });
  for (const a of wld.areas) if (a.kind === 'edge') {
    edges += 1;
    if ([...a.chasm, ...a.gravel].some((k) => wld.floor.has(k)) || !wld.floor.has(key(...a.pathDoor))) changed += 1;
  }
}
check(edges > 0 && changed === 0, `in whole worlds nothing made afterwards changes an Edge's chasm, path or door (${edges} Edge areas, ${changed} changed)`);

console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
