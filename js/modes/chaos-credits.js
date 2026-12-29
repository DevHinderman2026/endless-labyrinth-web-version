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

// (10.0.15, Russell, 23 December 2026: "there's too much time still being allotted with the credits": 5, 10 and 15, the 10 the
// common one, he chose. With them the chaos clock no longer stops once an exit is open: see chaos.js _chaosExitOpen.)
// (10.0.17, Russell, the same evening: "having two appear in one level is actually quite annoying ... they distract from the task";
// "set the credits back to 40, 50 or 60 seconds and they should appear every few levels". The 50 the common one.)
// (10.0.18, Russell, the same evening, after a run of 14 levels and 280 points in just under nine minutes that took nearly every credit
// there was: "the time credits need to have higher values". 60, 70 and 80, he chose: about twenty levels at that pace.)
export const CHAOS_CREDIT_VALUES = [60, 70, 80];
export const CHAOS_CREDIT_WEIGHTS = [25, 50, 25];
// (10.0.0, Russell, 22 December 2026: "everything gets a few seconds ... let's just convert it all to time credits ...
// you earn time through time credits in chaos mode".) Nothing else in Chaos Mode gives time any more: not an enemy, a
// car, a case, a ride, a chest or a finished level.
// (10.0.17) One level in every three has one, he chose, and never more than one; until then every level had two or more, heard one after
// another. The three are dealt, not rolled: of each three levels exactly one has it, at random which (chaos.js _chaosCreditDeal), so that
// bad luck can never leave a run more than four levels without time. A world is not counted among the three: it has one or two credits
// of its own, each time or health (10.1.0: ultimate.js CREDITS_A_WORLD).
export const CHAOS_CREDIT_EVERY = 3;
export const CHAOS_CREDIT_NEXT = 1.0;            // seconds of quiet between taking one and hearing the next
// The three spinning beacons, lowest and slowest for the smallest (their names are from their first worth).
// (9.1.50, Russell, 22 December 2026: "have those same sound signatures applied, the same beacons applied to every
// mode that has credits, so that a player can tell the time that they're getting before they find one".) Every mode's
// credits have these three since then: the smallest the mode gives, the middle one and the largest. What each mode's
// credits are worth did not change. Until then Standard Mode had one beacon for all three, and Battle, The Edge,
// Driving and the events had lower ones of their own.
export const CREDIT_BEACONS = ['credit_beacon_40', 'credit_beacon_50', 'credit_beacon_60'];
// The beacon of a credit, from its worth and everything a credit of its mode can be worth (three different values at
// most).
export function creditTier(value, values) {
  const ranks = [...new Set(values)].sort((a, b) => a - b);
  return Math.min(Math.max(0, ranks.indexOf(value)), CREDIT_BEACONS.length - 1);
}
export function creditBeacon(value, values) { return CREDIT_BEACONS[creditTier(value, values)]; }
// (10.0.0, Russell, the same day.) And the same coins as it is taken, in every mode: one for the smallest, two for the
// middle one, three for the largest. Chaos Mode and World Survival Mode had one shower of coins for them all until then;
// the shower is heard now when a treasure chest is opened (CHEST_COINS).
export const CREDIT_COINS = ['credit_10', 'credit_20', 'credit_30'];
export function creditCoins(value, values) { return CREDIT_COINS[creditTier(value, values)]; }
export const CHEST_COINS = 'credit_chaos';
// They ring in the events' two great rooms too, as the beacons they took over from did (js/sound-rules.js is made
// by the pack builder and never edited by hand).
for (const name of CREDIT_BEACONS) RULES.ROOMS[name] = [...new Set([...(RULES.ROOMS[name] || []), 'cathedral', 'hall'])];
export const CHAOS_CREDIT_BEACON = Object.fromEntries(CHAOS_CREDIT_VALUES.map((v) => [v, creditBeacon(v, CHAOS_CREDIT_VALUES)]));
export const chaosCreditCoins = (value) => creditCoins(value, CHAOS_CREDIT_VALUES);

export function pickChaosCredit(roll = Math.random()) {
  const total = CHAOS_CREDIT_WEIGHTS.reduce((s, w) => s + w, 0);
  let r = roll * total;
  for (let i = 0; i < CHAOS_CREDIT_VALUES.length; i++) { r -= CHAOS_CREDIT_WEIGHTS[i]; if (r < 0) return CHAOS_CREDIT_VALUES[i]; }
  return CHAOS_CREDIT_VALUES[0];
}

// ------------------------------------------------------------------ credits that are health (10.0.15)
// (Russell, 23 December 2026: World Survival Mode's point credits and its potions became these, "five health for the lowest credit,
// 10 health for the second, and then 15 health for the third"; and, asked the same day, Tower Mode's potion too: one on every floor,
// once its rival is down.) The same three beacons and coins as every credit; the 10 the common one.
// (10.0.16, Russell, the same day: Chaos has them after all, one level in three, told apart by the old potion's chime and drink: chaos-health.js.)
export const POTION_BEACON = 'potion_beacon';
export const POTION_DRINK = 'potion_drink';
for (const name of [POTION_BEACON, POTION_DRINK]) RULES.ROOMS[name] = [...new Set([...(RULES.ROOMS[name] || []), 'lab', 'tower', 'battle', 'tunnel', 'cathedral', 'hall'])];     // (as the credits' beacons)
export const HEALTH_CREDITS = [5, 10, 15];
export const HEALTH_CREDIT_WEIGHTS = [25, 50, 25];
// (11.5.0, Russell, 29 December 2026: "they would be 10, 20, and 30 health") In World Survival and in all of Chaos Mode; Tower Mode's one
// credit a floor stays as it is.
export const BIG_HEALTH_CREDITS = [10, 20, 30];
export function pickHealthCredit(roll = Math.random(), values = HEALTH_CREDITS) {
  let r = roll * HEALTH_CREDIT_WEIGHTS.reduce((t, w) => t + w, 0);
  for (let i = 0; i < values.length; i++) { r -= HEALTH_CREDIT_WEIGHTS[i]; if (r < 0) return values[i]; }
  return values[0];
}
