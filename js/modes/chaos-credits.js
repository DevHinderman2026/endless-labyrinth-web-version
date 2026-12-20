// Chaos Mode's time credits (web 9.1.32, Russell, 20 December 2026), in one place for every kind of level:
// js/game.js (labyrinths, battles), chaos.js (towers, and every level that has no credit code of its own),
// driving.js, island.js, edge.js, volcanic.js and ultimate.js (Chaos's worlds).
// "15, 25, and then 45, and make the 45 a bit more rare": one credit in five is worth 45 seconds, the rest
// are 15 or 25 alike. "Have credits appear anywhere", on any kind of level: about one level in three has one
// (he chose that). "They can never ever disappear": once it is there it goes only when it is taken, or when
// you leave the level. Until then they were 10, 15 or 20 seconds, in five kinds of level.
// (This file imports nothing from the modes, so that game.js and every mode may import it.)
// (9.1.34, Russell, the same day: the chaos clock climbed past eight minutes. "Let's cut the credits down to 10 seconds,
// 15 seconds, and then 20 seconds, and then make them more rarer": one level in six, he chose, and the 20 is the rare one.)
export const CHAOS_CREDIT_VALUES = [10, 15, 20];
export const CHAOS_CREDIT_WEIGHTS = [40, 40, 20];
export const CHAOS_CREDIT_CHANCE = 1 / 6;
// The three spinning beacons, lowest and slowest for the smallest (their names are from their first worth).
export const CHAOS_CREDIT_BEACON = { 10: 'credit_beacon_40', 15: 'credit_beacon_50', 20: 'credit_beacon_60' };
export const CHAOS_CREDIT_PICKUP = 'credit_chaos';

export function pickChaosCredit(roll = Math.random()) {
  const total = CHAOS_CREDIT_WEIGHTS.reduce((s, w) => s + w, 0);
  let r = roll * total;
  for (let i = 0; i < CHAOS_CREDIT_VALUES.length; i++) { r -= CHAOS_CREDIT_WEIGHTS[i]; if (r < 0) return CHAOS_CREDIT_VALUES[i]; }
  return CHAOS_CREDIT_VALUES[0];
}
