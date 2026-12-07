// (8.4.45, Russell, 7 December 2026: "sometimes ammo is so close together you cannot tell where they are.
// Remember that ammo has to be far enough apart where a player can tell where it is ... battle mode and
// every other mode that uses ammo.") One rule for every mode: two cartridges are never nearer each other
// than AMMO_APART (five steps), and a fallback that cannot find a place far enough away takes the place
// farthest from the others rather than one beside them. On the road (Driving, Chaos's roads) the rule is
// along the road: no cartridge within ROAD_AMMO_APART metres of another one, or of a credit, ahead.
export const AMMO_APART = 15.0;
export const ROAD_AMMO_APART = 40.0;

// The distance from a place to the nearest of some others ([x, y] each): Infinity with none.
export function nearestOf(p, others) {
  let best = Infinity;
  for (const q of others) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < best) best = d; }
  return best;
}

// Whether a place is far enough from every other cartridge.
export function apartFrom(p, others, apart = AMMO_APART) { return nearestOf(p, others) >= apart; }
