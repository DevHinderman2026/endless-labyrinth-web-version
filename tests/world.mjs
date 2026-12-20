// Ultimate Mode's world generator (web 2.0.0), in Node alone: over many
// seeds, every world is connected, every area is reachable from every other,
// every world has a safe zone, labyrinths join through doorways, and the compass
// finds a first step from anywhere. Run: node tests/world.mjs
import { makeWorld, floodFrom, firstStepToward, stepsToward, areaAt, echoMix, randomFloor, rng, KINDS, WORLD_AREAS, posOf } from '../js/modes/ultimate/world.js';

let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const SEEDS = 400;
let disconnected = 0; let noSafe = 0; let outOfRange = 0; let noRoute = 0; let openLab = 0; let carvedMax = 0; let bigCarve = 0;
const kinds = Object.fromEntries(KINDS.map((k) => [k, 0]));
const t0 = Date.now();
for (let seed = 1; seed <= SEEDS; seed++) {
  const w = makeWorld({ seed });
  if (w.areas.length < WORLD_AREAS[0] || w.areas.length > WORLD_AREAS[1]) outOfRange++;
  if (!w.areas.some((a) => a.kind === 'event')) noSafe++;
  const cells = [...w.floor];
  if (floodFrom(w, cells[0]).size !== w.floor.size) disconnected++;
  for (const a of w.areas) {
    kinds[a.kind]++;
    const c = a.floorCells[Math.floor(a.floorCells.length / 2)];
    if (!isFinite(stepsToward(w, c, (x) => x.kind === 'event'))) noRoute++;
    if (a.kind !== 'event' && !firstStepToward(w, c, (x) => x.kind === 'event')) noRoute++;
  }
  for (const b of w.borders) {
    const lab = w.areas[b.a].kind === 'labyrinth' || w.areas[b.b].kind === 'labyrinth';
    if (lab && b.type !== 'door') openLab++;
  }
  carvedMax = Math.max(carvedMax, w.carved);
  if (w.carved > 20) bigCarve++;
}
const ms = Date.now() - t0;
check(disconnected === 0, `${SEEDS} worlds: every floor cell reachable from every other (${disconnected} not)`);
check(noSafe === 0, 'every world has at least one event area, the safe zone');
check(outOfRange === 0, `every world has ${WORLD_AREAS[0]} to ${WORLD_AREAS[1]} areas`);
check(noRoute === 0, 'the compass finds a route to a safe zone from the middle of every area');
check(openLab === 0, 'a labyrinth always joins its neighbours through doorways');
check(bigCarve === 0, `connecting the world never opens more than 20 walls (most ${carvedMax})`);
check(Object.values(kinds).every((n) => n > 0), 'every kind of area occurs: ' + JSON.stringify(kinds));
check(ms / SEEDS < 150, `a world is made in ${(ms / SEEDS).toFixed(0)} ms on average`);
// The same seed makes the same world; different seeds differ.
const a1 = makeWorld({ seed: 42 }); const a2 = makeWorld({ seed: 42 }); const b = makeWorld({ seed: 43 });
check(JSON.stringify(a1.areas.map((x) => [x.kind, x.ax, x.ay])) === JSON.stringify(a2.areas.map((x) => [x.kind, x.ax, x.ay])) && a1.floor.size === a2.floor.size, 'a seed makes the same world again');
check(JSON.stringify(a1.areas.map((x) => x.kind)) !== JSON.stringify(b.areas.map((x) => x.kind)) || a1.floor.size !== b.floor.size, 'another seed makes another world');
// Positions, areas and the echo mix.
const w = makeWorld({ seed: 7 });
const area = w.areas[0];
const r = rng(5);
const p = randomFloor(w, area, r, { from: area.centre, minDist: 6 });
check(p && areaAt(w, p) === area, 'a random floor spot of an area is in that area');
const mix = echoMix(w, area.centre);
check(Object.keys(mix).length === 1 && mix[area.id] === 1, 'in the middle of an area the echo is that area\'s alone');
// Near a border the other side comes in (an open border, if the world has one).
const open = w.borders.find((bd) => bd.type === 'open') || w.borders[0];
const near = open.axis === 'x' ? posOf(open.line - 1, open.cells[0][1]) : posOf(open.cells[0][0], open.line - 1);
const m2 = echoMix(w, near);
check(Object.keys(m2).length === 2 && Math.abs(m2[open.a] + m2[open.b] - 1) < 1e-6, `beside a border both echoes are heard, weights summing to one: ${JSON.stringify(m2)}`);

// ---------------------------------------------------------------- web 9.0.0: every mode's areas (Russell, 9 December 2026)
{
  const { NEW_KINDS, OLD_KINDS, FIGHTING, WALLED, NEVER_NEIGHBOURS, AREAS_CHAOS, dealKinds } = await import('../js/modes/ultimate/kinds.js');
  const { key, EDGE_RIM, AREA_CELLS, routeToward } = await import('../js/modes/ultimate/world.js');
  check(WORLD_AREAS[0] === 8 && WORLD_AREAS[1] === 12, `a world from World Survival Mode holds 8 to 12 areas (${WORLD_AREAS})`);
  check(KINDS.length === 14 && NEW_KINDS.length === 9 && OLD_KINDS.length === 5 && !KINDS.includes('wizard'), `fourteen kinds of area, the wizard not among them: ${KINDS.join(', ')}`);
  let twice = 0; let fewFights = 0; let openWalled = 0; let badPair = 0; let edges = 0; let edgeBad = []; let abysses = 0; let abyssShut = 0; let chasmFloor = 0; let rimBroken = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const w = makeWorld({ seed });
    for (const k of NEW_KINDS) if (w.areas.filter((a) => a.kind === k).length > 1) twice++;
    if (w.areas.filter((a) => FIGHTING.includes(a.kind)).length < 2) fewFights++;
    for (const b of w.borders) {
      const ka = w.areas[b.a].kind; const kb = w.areas[b.b].kind;
      if ((WALLED.includes(ka) || WALLED.includes(kb)) && b.type !== 'door') openWalled++;
      if (NEVER_NEIGHBOURS.some(([p, q]) => (ka === p && kb === q) || (ka === q && kb === p))) badPair++;
    }
    for (const a of w.areas) {
      if (a.kind === 'abyss') {
        abysses++;
        // Never endless: from its middle there is a walk out of it, into another area.
        const c = a.floorCells[Math.floor(a.floorCells.length / 2)];
        if (w.areas.length > 1 && !routeToward(w, c, (x) => x !== a)) abyssShut++;
      }
      if (a.kind !== 'edge') continue;
      edges++;
      // The rim is whole: every cell of the outer four rings is floor, so the chasm can be walked past.
      for (let x = a.x0; x <= a.x1; x++) for (let y = a.y0; y <= a.y1; y++) {
        const ring = Math.min(x - a.x0, a.x1 - x, y - a.y0, a.y1 - y);
        const k = key(x, y);
        if (ring < EDGE_RIM) { if (!w.floor.has(k)) rimBroken++; } else if (w.floor.has(k)) chasmFloor++;
        if (ring >= EDGE_RIM && a.chasm.has(k) === a.gravel.has(k)) edgeBad.push('cell neither or both');
      }
      // The path is one step wide, joins the rim to the platform, and never runs straight for more than two cells between bends.
      const p = a.path;
      const first = p[0];
      if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => w.floor.has(key(first[0] + dx, first[1] + dy)))) edgeBad.push('path does not start at the rim');
      for (let i = 1; i < p.length; i++) if (Math.abs(p[i][0] - p[i - 1][0]) + Math.abs(p[i][1] - p[i - 1][1]) !== 1) edgeBad.push('path broken');
      const last = p[p.length - 1];
      if (Math.max(Math.abs(last[0] - a.buzzer[0]), Math.abs(last[1] - a.buzzer[1])) !== 3) edgeBad.push('path does not end beside the platform');
      let run = 1; let longest = 1;
      for (let i = 2; i < p.length; i++) { const same = p[i][0] - p[i - 1][0] === p[i - 1][0] - p[i - 2][0] && p[i][1] - p[i - 1][1] === p[i - 1][1] - p[i - 2][1]; run = same ? run + 1 : 1; longest = Math.max(longest, run); }
      if (longest > 2) edgeBad.push('a straight run of ' + (longest + 1) + ' cells');
      if (a.gravel.size < 25 + p.length - 0 || !a.gravel.has(key(a.buzzer[0], a.buzzer[1]))) edgeBad.push('platform');
    }
  }
  check(twice === 0, 'one of each new kind at most in a world; the old five may repeat');
  check(fewFights === 0, 'every world has at least two areas with enemies (battle, island, tower or cursed rides)');
  check(openWalled === 0, 'labyrinths, cursed parks, abysses, museums, voice areas and toy rooms always join their neighbours through doorways');
  check(badPair === 0, 'never a toy room beside a battle area, never a cursed park beside an abyss');
  check(abysses > 0 && abyssShut === 0, `every abyss can be left: ${abysses} abysses, each with a walk out into another area`);
  check(edges > 0 && rimBroken === 0 && chasmFloor === 0 && edgeBad.length === 0, `${edges} Edge areas: a solid rim four cells wide all the way round, nothing inside it is floor, and a path one cell wide from the rim to the platform, never straight for more than two steps` + (edgeBad.length ? ': ' + [...new Set(edgeBad)].join('; ') : ''));
  // A Chaos world: three or four areas of any kind, a safe zone among them, no need of enemies.
  let small = 0; let unsafe = 0; const seen = new Set();
  for (let seed = 1; seed <= SEEDS; seed++) {
    const r = rng(seed);
    const n = AREAS_CHAOS[0] + Math.floor(r() * (AREAS_CHAOS[1] - AREAS_CHAOS[0] + 1));
    const w = makeWorld({ seed, areas: n, fighting: 0 });
    if (w.areas.length < 3 || w.areas.length > 4) small++;
    if (!w.areas.some((a) => a.kind === 'event')) unsafe++;
    for (const a of w.areas) seen.add(a.kind);
    if (floodFrom(w, [...w.floor][0]).size !== w.floor.size) small++;
  }
  check(small === 0 && unsafe === 0 && seen.size === 14, `a Chaos world is three or four areas of any of the fourteen kinds, a safe zone among them (${seen.size} kinds seen)`);
  // The tests' own worlds: of the kinds named, or dealt from a few.
  const forced = makeWorld({ seed: 3, kinds: ['event', 'museum', 'edge'] });
  check(forced.areas.map((a) => a.kind).join() === 'event,museum,edge', 'a world can be made of exactly the kinds named');
  const old = makeWorld({ seed: 3, only: OLD_KINDS });
  check(old.areas.every((a) => OLD_KINDS.includes(a.kind)), 'a world can be dealt from the old five kinds alone');
  { const r = rng(9); const k = dealKinds(r, 3, { fighting: 0 }); check(k.length === 3 && k.includes('event'), 'three kinds dealt for a Chaos world include a safe zone: ' + k.join(', ')); }
}
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
