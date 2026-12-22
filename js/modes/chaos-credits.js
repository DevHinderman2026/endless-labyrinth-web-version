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
import { RULES } from '../sound-rules.js';

export const CHAOS_CREDIT_VALUES = [10, 15, 20];
export const CHAOS_CREDIT_WEIGHTS = [40, 40, 20];
export const CHAOS_CREDIT_CHANCE = 1 / 6;
// The three spinning beacons, lowest and slowest for the smallest (their names are from their first worth).
// (9.1.50, Russell, 22 December 2026: "have those same sound signatures applied, the same beacons applied to every
// mode that has credits, so that a player can tell the time that they're getting before they find one".) Every mode's
// credits have these three since then: the smallest the mode gives, the middle one and the largest. What each mode's
// credits are worth did not change. Until then Standard Mode had one beacon for all three, and Battle, The Edge,
// Driving and the events had lower ones of their own.
export const CREDIT_BEACONS = ['credit_beacon_40', 'credit_beacon_50', 'credit_beacon_60'];
// The beacon of a credit, from its worth and everything a credit of its mode can be worth (three different values at
// most). With two, the lowest and the highest; with one, the lowest.
export function creditBeacon(value, values) {
  const ranks = [...new Set(values)].sort((a, b) => a - b);
  const i = Math.max(0, ranks.indexOf(value));
  return CREDIT_BEACONS[i > 0 && i === ranks.length - 1 ? CREDIT_BEACONS.length - 1 : Math.min(i, CREDIT_BEACONS.length - 1)];
}
// They ring in the events' two great rooms too, as the beacons they took over from did (js/sound-rules.js is made
// by the pack builder and never edited by hand).
for (const name of CREDIT_BEACONS) RULES.ROOMS[name] = [...new Set([...(RULES.ROOMS[name] || []), 'cathedral', 'hall'])];
export const CHAOS_CREDIT_BEACON = Object.fromEntries(CHAOS_CREDIT_VALUES.map((v) => [v, creditBeacon(v, CHAOS_CREDIT_VALUES)]));
export const CHAOS_CREDIT_PICKUP = 'credit_chaos';

export function pickChaosCredit(roll = Math.random()) {
  const total = CHAOS_CREDIT_WEIGHTS.reduce((s, w) => s + w, 0);
  let r = roll * total;
  for (let i = 0; i < CHAOS_CREDIT_VALUES.length; i++) { r -= CHAOS_CREDIT_WEIGHTS[i]; if (r < 0) return CHAOS_CREDIT_VALUES[i]; }
  return CHAOS_CREDIT_VALUES[0];
}
