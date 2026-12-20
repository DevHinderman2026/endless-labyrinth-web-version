// Web 9.1.9 (Russell, 14 December 2026): (1) at the Edge in Ultimate Mode and Chaos's worlds, glass that goes over
// the edge is heard in front of you all the way, breaking far below two steps further out, as in The Edge itself,
// Chaos's Edge levels and Story Mode's Edge chapter; (2) a museum area whose world was made before the characters'
// lines arrived takes them the moment they do, and its character introduces themselves. No browser needed:
//   node tests/web919.mjs
// (The one second of quiet before the wizard's first chant is checked by tests/web9012.mjs and tests/wizard.mjs.)

import { carveEdge, key, rng, CELL, AREA_CELLS, posOf } from '../js/modes/ultimate/world.js';
import edge, { EDGE_DROP_LEVEL } from '../js/modes/ultimate/areas/edge.js';
import { ED_STEP, ED_DROP_LEVEL } from '../js/modes/edge.js';
import museum, { setLines } from '../js/modes/ultimate/areas/museum.js';
import { CP_OPEN_QUIET } from '../js/modes/cursedpark.js';

let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const QUARTER = Math.PI / 2;
const forwardOf = (face) => [Math.sin(face), -Math.cos(face)];

// ------------------------------------------------------------------ 1. over the edge, in front of you
const area = { id: 0, kind: 'edge', x0: 0, y0: 0, x1: AREA_CELLS - 1, y1: AREA_CELLS - 1, x: {} };
const floor = new Set();
for (let x = 0; x < AREA_CELLS; x++) for (let y = 0; y < AREA_CELLS; y++) floor.add(key(x, y));
carveEdge(area, floor, rng(11));
const shots = []; const later = [];
const g = {
  ut: { face: 0 }, playerPos: [0, 0], audio: { has: () => true },
  _utForward() { return forwardOf(this.ut.face); },
  _uaShot(name, pos) { shots.push({ name, pos }); },
  _utLater(delay, name, pos, opts) { later.push({ delay, name, pos, opts: opts || {} }); },
};
const bearing = (pos) => {
  const dx = pos[0] - g.playerPos[0]; const dy = pos[1] - g.playerPos[1];
  let a = Math.atan2(dx, -dy) - g.ut.face;
  while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI;
  return a * 180 / Math.PI;
};
// On the path's first stone, facing straight off its side, into the chasm.
const start = area.path[0]; const next = area.path[1];
const along = Math.round(Math.atan2(next[0] - start[0], -(next[1] - start[1])) / QUARTER) * QUARTER;
let side = null;
for (const s of [QUARTER, -QUARTER]) { const f = forwardOf(along + s); if (area.chasm.has(key(start[0] + Math.round(f[0]), start[1] + Math.round(f[1])))) { side = along + s; break; } }
let worstWhoosh = 0; let worstBelow = 0; let distOk = true; let noHeight = true; let quiet = true; let all = 0;
for (const turn of [-40, -20, 0, 20, 40]) {
  for (const off of [[0, 0], [1.2, -0.8], [-1.1, 1.0]]) {
    shots.length = 0; later.length = 0; area.x.thrownAt = -9;
    g.ut.face = side + turn * Math.PI / 180;
    const p = posOf(start[0], start[1]); g.playerPos = [p[0] + off[0], p[1] + off[1]];
    edge.attack(g, area);
    const w = shots.find((s) => s.name === 'ed_glass_whoosh'); const b = later.find((s) => s.name === 'ed_glass_below');
    if (!w || !b) { all = -1; continue; }
    all += 1;
    worstWhoosh = Math.max(worstWhoosh, Math.abs(bearing(w.pos)));
    worstBelow = Math.max(worstBelow, Math.abs(bearing(b.pos)));
    const d = Math.hypot(b.pos[0] - g.playerPos[0], b.pos[1] - g.playerPos[1]);
    if (Math.abs(d - (ED_STEP + ED_STEP * 2)) > 1e-9) distOk = false;     // as The Edge: one step out, then two more
    if (b.opts.height) noHeight = false;
    if (b.opts.volume !== EDGE_DROP_LEVEL) quiet = false;
  }
}
check(side !== null && all === 15, `glass thrown off the path goes over the edge every time (${all} of 15)`);
check(worstWhoosh < 0.01 && worstBelow < 0.01, `its whoosh and its breaking far below are both straight in front of you, turned up to 40 degrees off (worst ${worstWhoosh.toFixed(3)} and ${worstBelow.toFixed(3)} degrees)`);
check(distOk && noHeight, 'it breaks three steps straight ahead, as in The Edge itself, and no longer six units straight under the step ahead');
check(quiet && EDGE_DROP_LEVEL === ED_DROP_LEVEL, `as faint as in The Edge itself (${EDGE_DROP_LEVEL})`);
check(CELL === ED_STEP, 'a step at the World Survival Edge is a step at The Edge');

// ------------------------------------------------------------------ 2. a museum whose lines come late
// This module's lines start empty, as for a world made before the fetch returned.
const ma = { x: { ch: { id: 'chef' }, lines: null, introSaid: false, memories: [{ id: 0, pos: [0, 0], taken: false }], sp: { queue: [], cur: null, voice: null, until: 0, waitSince: 0 } } };
const mg = { ut: {}, playerPos: [3, 0] };
museum._ensureLines(mg, ma);
const before = ma.x.lines;
// Before its lines: the introduction is not used up with nothing said.
const intro = () => { if (!ma.x.introSaid && ma.x.lines) { ma.x.introSaid = true; const t = museum._target(mg, ma); if (t) museum._say(mg, ma, museum._line(ma.x, 'intro'), t.pos, { story: true }); } };
intro();
const waited = !ma.x.introSaid && ma.x.sp.queue.length === 0;
setLines({ lines: [{ character: 'chef', type: 'intro', id: 'museum.chef.intro.1', text: 'Hello.', n: 1 }, { character: 'chef', type: 'memory', id: 'museum.chef.memory.1', text: 'A memory.', n: 1 }] });
museum._ensureLines(mg, ma);
intro();
check(before === null && waited, 'with no lines yet, the museum waits and its introduction is not used up');
check(ma.x.ch.id === 'chef' && ma.x.lines && ma.x.lines.intro.length === 1, 'when the lines arrive, its character takes theirs at once, and stays the same character');
check(ma.x.introSaid && ma.x.sp.queue.length === 1 && ma.x.sp.queue[0].ln.id === 'museum.chef.intro.1', 'and they introduce themselves');

// ------------------------------------------------------------------ 3. the wizard's quiet second
check(CP_OPEN_QUIET === 1.0, `one second of quiet after the wizard's opening line before his first chant (${CP_OPEN_QUIET})`);

console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
