// Web 9.1.25 (Russell, 17 December 2026): "The bombs for some reason are covering the hole ... A bomb should not
// block the hole directly". He chose a clear ring: no bomb within fifteen units of a cave's hole, from any side, in
// Volcanic Caves, Chaos's caves (the same layout), Ultimate's caves and Chaos's worlds (the same area). The boards
// volcanic, chaos and ultimate, and this week's online Chaos board, are reset.
// Run: node tests/web9125.mjs (no browser needed)

import { pathToFileURL } from 'node:url';
import path from 'node:path';

let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const load = (p) => import(pathToFileURL(path.resolve(p)).href);

const V = await load('js/modes/volcanic.js');
const C = await load('js/modes/ultimate/areas/cave.js');
const S = await load('js/storage.js');
const LB = await load('chat-worker/src/leaderboard.js');
const near = (b, h) => Math.hypot(b[0] - h[0], b[1] - h[1]);

check(V.VC_HOLE_CLEAR === 15 && C.CAVE_HOLE_CLEAR === 15, 'no bomb within fifteen units of the hole, in both kinds of cave');

// Volcanic Caves and Chaos's caves: layCave.
let caves = 0; let close = 0; let short = 0; let onWay = 0;
for (let d = 1; d <= 20; d++) {
  for (let k = 0; k < 300; k++) {
    const c = V.layCave(d); caves += 1;
    for (const b of c.bombs) if (near(b, c.hole) < 15) close += 1;
    if (c.bombs.length < V.bombsFor(d, 0)) short += 1;
    const L = Math.hypot(c.hole[0], c.hole[1]);
    for (const b of c.bombs) { const t = (b[0] * c.hole[0] + b[1] * c.hole[1]) / (L * L); if (t > 0 && t < 1 && Math.hypot(b[0] - c.hole[0] * t, b[1] - c.hole[1] * t) < V.VC_WAY_WIDE + 0.01) onWay += 1; }
  }
}
check(close === 0, `Volcanic Caves: in ${caves} caves, no bomb within fifteen units of the hole (${close})`);
check(short === 0, `Volcanic Caves: every cave still has all its bombs (${short} short)`);
check(onWay > caves * 0.5, `Volcanic Caves: bombs still lie on the way to the hole, farther back (${onWay} in ${caves} caves)`);

// Ultimate's caves (and Chaos's worlds): the cave area's own layout, as the car is entered.
let uCaves = 0; let uClose = 0; let uShort = 0; let uTotal = 0;
for (const climb of [0, 0.5, 1]) {
  for (let k = 0; k < 600; k++) {
    let sub = null;
    const g = { playerPos: [0, 0], ut: {}, _uaClimb: () => climb, _uaEnterSub(s) { sub = s; } };
    const a = { x: { car: { pos: [0, 0] }, driven: false } };
    C.default.stepped(g, a);
    if (!sub) continue;
    uCaves += 1;
    for (const o of sub.bombs) if (near(o.pos, sub.hole) < 15) uClose += 1;
    if (sub.bombs.length < Math.round(1 + (C.CAVE_BOMBS[1] - 1) * climb)) uShort += 1;
    uTotal += sub.bombs.length;
  }
}
check(uCaves === 1800 && uClose === 0, `World Survival's caves: in ${uCaves} caves, no bomb within fifteen units of the hole (${uClose})`);
check(uShort === 0 && C.CAVE_BOMBS[1] === 4, `World Survival's caves: every cave has all its bombs, one or two early, up to four at the peak, about as many as before (${uShort} short; ${(uTotal / uCaves).toFixed(2)} a cave)`);

// The resets.
const t = S.BOARD_RESETS.volcanic;
check(t >= Date.UTC(2026, 11, 17, 13, 0, 0) && S.BOARD_RESETS.chaos === t && S.BOARD_RESETS.ultimate === t,
  'the boards volcanic, chaos and ultimate are cleared at the release');
check(!S.BOARD_RESETS_SCORE_ONLY.has('volcanic') && S.BOARD_RESETS_SCORE_ONLY.has('chaos') && S.BOARD_RESETS_SCORE_ONLY.has('ultimate'),
  'Volcanic Caves with its play time and runs, as at its earlier resets; Chaos and World Survival the score only');
check(LB.WEEKLY_VOIDS['2026-12-13'] === t, 'this week\'s online Chaos board is cleared at the same moment');

console.log(failures ? `${failures} FAILED` : 'All passed.');
process.exit(failures ? 1 : 0);
