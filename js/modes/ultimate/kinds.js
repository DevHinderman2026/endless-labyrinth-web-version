// Ultimate Mode: the kinds of area a world is made of (web 9.0.0; Russell's decisions
// of 9 December 2026, project note "Ultimate Mode: every mode's areas").
//
// Until 9.0.0 a world had five kinds of area: labyrinth, island, tower, battle and
// event (the safe zones). Now every other mode of the game is an area too: a road
// (Driving), a volcanic cave, an abyss, the Edge, a museum, a water park, the Cursed
// Park's rides, a toy room (Toy Memory) and a voice area (Find the Voice). The wizard
// is not an area: he stays the final round.
//
// His rules for how a world is put together:
// - a world holds 4 to 6 areas (10.1.0), in Chaos too;
// - one of each new kind at most; the old five may repeat;
// - always a safe zone, and in Ultimate Mode at least two areas with enemies (battle,
//   island, tower or cursed rides);
// - cursed, abyss, museum, voice and toy areas are always walled with doorways, as
//   labyrinths are, so their sounds do not bleed into their neighbours;
// - never a toy room beside a battle area (the same enemy sounds), never a cursed
//   area beside an abyss (the same thunder).
//
// This file has no sound and no DOM in it, so Node can test it (tests/world.mjs).

export const OLD_KINDS = ['labyrinth', 'island', 'tower', 'battle', 'event'];
export const NEW_KINDS = ['road', 'cave', 'abyss', 'edge', 'museum', 'park', 'cursed', 'toys', 'voice'];
export const KINDS = [...OLD_KINDS, ...NEW_KINDS];
export const FIGHTING = ['battle', 'island', 'tower', 'cursed'];
// (9.1.12: the Edge too, so that its doorways, in the middle of their sides, are the only ways in: see
// ultimate/world.js carveEdge.)
export const WALLED = ['labyrinth', 'cursed', 'abyss', 'museum', 'voice', 'toys', 'edge'];
export const NEVER_NEIGHBOURS = [['toys', 'battle'], ['cursed', 'abyss']];
export const AREAS_ULTIMATE = [4, 6];      // (10.1.0, Russell, 24 December 2026; a Chaos world is the same. Eight to twelve from 9.0.0.)
export const AREAS_CHAOS = AREAS_ULTIMATE;
export const FIGHTING_MIN = 2;

// What each kind is called: "a museum", "in a museum" (the compass and the report).
export const KIND_NAMES = {
  labyrinth: ['a labyrinth', 'in a labyrinth'], island: ['an island', 'on an island'], tower: ['a tower area', 'in a tower area'],
  battle: ['a battle area', 'in a battle area'], event: ['a safe zone', 'in a safe zone'],
  road: ['a road area', 'in a road area'], cave: ['a cave mouth', 'at a cave mouth'], abyss: ['an abyss', 'in an abyss'],
  // (9.0.5, Russell: the Edge is "the edge of the abyss", not "the edge", which could be the world's.)
  edge: ['the edge of the abyss', 'at the edge of the abyss'], museum: ['a museum', 'in a museum'], park: ['a water park', 'in a water park'],
  cursed: ['a cursed park', 'in a cursed park'], toys: ['a toy room', 'in a toy room'], voice: ['a voice area', 'in a voice area'],
};

// n kinds for a world's areas: any kind for each, but one of each new kind at most;
// then at least one safe zone, and at least `fighting` areas with enemies (never more
// than the world can hold beside its safe zone).
// (`only`: the kinds to deal from, for the tests of one kind or of the old five.)
// `never` (11.5.0): kinds this world may not have (a toy room in a short one).
export function dealKinds(r, n, { fighting = FIGHTING_MIN, only = null, never = [] } = {}) {
  const pick = (list) => list[Math.floor(r() * list.length)];
  const allowed = (only && only.length ? only : KINDS).filter((k) => !never.includes(k));
  const all = allowed.length ? allowed : only && only.length ? only : KINDS;
  const fighters = FIGHTING.filter((k) => all.includes(k));
  const kinds = [];
  for (let i = 0; i < n; i++) kinds.push(pick(all.filter((k) => OLD_KINDS.includes(k) || !kinds.includes(k))));
  if (!kinds.includes('event')) kinds[Math.floor(r() * n)] = 'event';
  const want = fighters.length ? Math.max(0, Math.min(fighting, n - 1)) : 0;
  const count = () => kinds.filter((k) => FIGHTING.includes(k)).length;
  for (let guard = 0; count() < want && guard < 100; guard++) {
    // An area that is neither the only safe zone nor one with enemies becomes one with enemies.
    const events = kinds.filter((k) => k === 'event').length;
    const free = kinds.map((k, i) => i).filter((i) => !FIGHTING.includes(kinds[i]) && (kinds[i] !== 'event' || events > 1));
    if (!free.length) break;
    const add = fighters.filter((k) => k !== 'cursed' || !kinds.includes('cursed'));
    if (!add.length) break;
    kinds[pick(free)] = pick(add);
  }
  return kinds;
}

// The pairs of neighbours (indexes into kinds) that may not stand side by side.
export function badNeighbours(kinds, pairs) {
  return pairs.filter(([i, j]) => NEVER_NEIGHBOURS.some(([a, b]) => (kinds[i] === a && kinds[j] === b) || (kinds[i] === b && kinds[j] === a)));
}

// The same kinds, dealt out again over the slots until no forbidden pair are
// neighbours; if no order will do, the toy room or the abyss of a pair that is left
// becomes a labyrinth (so the count of areas with enemies never falls).
export function arrangeKinds(r, kinds, pairs) {
  let k = [...kinds];
  for (let t = 0; t < 300 && badNeighbours(k, pairs).length; t++) {
    k = [...kinds];
    for (let i = k.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [k[i], k[j]] = [k[j], k[i]]; }
  }
  for (let guard = 0; guard < 10; guard++) {
    const bad = badNeighbours(k, pairs);
    if (!bad.length) break;
    const [i, j] = bad[0];
    k[k[i] === 'toys' || k[i] === 'abyss' ? i : j] = 'labyrinth';
  }
  return k;
}
