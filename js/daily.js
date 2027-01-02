// The Daily Challenge (web 8.5.0, Russell's design, 7 December 2026).
//
// One task a day, the same for everyone, with a finish line: a task inside one of the modes, or a
// mission from the event engine, half and half, chosen from the date. A new day begins at midnight
// Eastern time. Three tries a day; the best medal counts:
//   bronze  the task completed;
//   silver  completed within its target time;
//   gold    completed within that time without the day's mistake (where nothing counts as a
//           mistake, as in The Edge, within a tighter time).
// A mission with no finish line of its own, where lasting is itself the challenge (Dodge, Lamplighter,
// Musical Chairs, Rhythm...), is a task to last until its clock ends: bronze for lasting, silver for
// losing at most one life, gold for losing none. Every other mission is given a finish line (8.6.3).
// Gold earns a small bonus in the next day's challenge: an extra life where it has lives, otherwise
// thirty more seconds on its clock (Island: thirty more seconds of air on the first dive), otherwise
// twenty five more health. A streak counts the days in a row with at least bronze.
//
// This file holds the rules and the day's plan only; it runs anywhere (the tests import it). The run
// itself is js/daily-run.js, and the play page's Daily Challenge screen is in js/main.js.

import { MISSIONS, THEMES, DEFAULTS, checkEvent, kinds, hasCreatures } from './modes/events/schema.js';
import { NAMES as MORE_NAMES } from './modes/events/more-spec.js';

// (9.1.4, Russell, 14 December 2026: "the Windows game needs to read the website for the daily challenges".)
// The day's challenge is worked out from the date alone, here and in the Windows game (daily_mode.py), by the
// same rules, so both give the same challenge with nothing downloaded. This is the number of those rules. RAISE
// IT BY ONE, here and in daily-rules.json at the site's root, whenever challengeFor(day) can give a different
// challenge for any day from then on (a new mission, mode task, number or wording that changes the task).
// The Windows game reads daily-rules.json when its Daily Challenge menu opens; if the website's number is higher
// than its own, it tells its player that today's challenge there may differ and to update the game.
// (tests/web914.mjs checks that the file and this number agree.)
export const DAILY_RULES = 36;     // (36, 11.9.0: The Cursed Park has a health bar, so a gold medal there means no hit, and the bonus is health; and a creature that listens wakes only for a step in front of it, rests facing away from you, and goes elsewhere once it has caught you: Silent Escape and Lure)     // (35, 11.8.0: a background of its own and its echo for each mission day, and The Monastery and The Ship among the modes, from 30 December)     // (34, 11.7.0: Real and False's false ones keep out of step with the real ones, and four steps from them)     // (33, 11.6.1: four runaways on 29 December, not seven)     // (32, 11.6.0: a world's water park attractions come back and pay every time)     // (31, 11.5.1: World Survival's enemies as in 11.4.0 again, a hit fifteen at most, the glass's chasers no faster)     // (30, 11.5.0: World Survival's climb, chasers, credits and toy rooms, in its worlds and Chaos's)     // (29, 11.4.0: World Survival's bus, in its worlds and Chaos's, leaves ten seconds before the world ends)     // (28, 11.3.1: the real ones of Real and False no longer fly away)     // (27, 11.3.0: Chaos's worlds climb faster)     // (26, 11.2.0: World Survival's danger climbs higher and to the end)     // (25, 10.1.1: Whack-a-Mole, the Shooting Gallery and Musical Chairs give six seconds at first and never under three)     // (24, 10.0.19: World Survival's danger climbs twice as fast)     // (23, 10.0.18: Chaos's time credits are 60, 70 or 80 seconds, its health credits in one level of seven, and a finished level gives no health)     // (22, 10.0.17: Chaos's time credits are 40, 50 or 60 seconds in one level of three, health in one of five; World Survival's credits are points again, with health credits beside them)     // (21, 10.0.16: one Chaos level in three has a health credit)     // (20, 10.0.15: Chaos's credits are 5, 10 and 15 seconds, and its clock runs while an exit is open; World Survival's credits are health and so are Tower's, and potions are gone)     // (19, 10.0.12: a World Survival day has the monastery, and every clock one voice)     // (18, 10.0.11: a thing a step and a half away is not stepped past either)     // (17, 10.0.10: The Cursed Park's free park is back)     // (16, 10.0.9: The Cursed Park's extra lives are rarer)     // (15, 10.0.8: the wizard speaks before he returns)     // (14, 10.0.7: no breaks in The Cursed Park)     // (13, 10.0.6: Wizard gives ten shots for a round won, and its extra lives are rarer)     // (12, 10.0.5: Storm Chase never gives under twenty seconds for a shelter)     // (11, 10.0.4: nor is anything else in front of you in an event's mission)     // (10, 10.0.3: a Storm Chase shelter in front of you is never stepped past)     // (9, 9.1.48: a Chaos day's silver time 65 seconds a level)     // (8, 9.1.24: each Stepping Stones note one step away, the way to step)
                                  // 7, 9.1.23: a Stepping Stones path three stones at a time, back to where the three began
                                  // 6, 9.1.17: a Lure day's clock thirty seconds a gem, its target eighteen
                                  // 5, 9.1.16: the audit's fixes (creatures that do what the task says, Herding's
                                  // three to five animals, no treasures in Rising tide, the day's own words);
                                  // 4, 9.1.14: Lure has its three listening creatures; 3, 9.1.11: no twists; 2, 9.1.5: a mission's clock and medal times without the 15 percent, and The Abyss's one clock; 1: 9.1.4)
// (9.1.5) The Abyss as a day's task: one clock for the whole challenge from this day on (see challengeFor).
export const ABYSS_ONE_CLOCK_DAY = '2026-12-14';
export const ABYSS_DAILY_CASE = 15;

export const TRIES = 3;
// (8.5.6, Russell, 7 December 2026) A streak earns more tries while it lasts: thirty days in a row
// with a medal, four tries a day; one hundred, five. Miss a day, and it is three again.
export const STREAK_TRIES = [[100, 5], [30, 4]];
export const MOST_TRIES = 5;
export const MEDALS = ['', 'bronze', 'silver', 'gold'];
export const KEEP_DAYS = 400;                 // the days of results kept on the device

// ------------------------------------------------------------------ days, Eastern time
// 'YYYY-MM-DD' for the day it is in Eastern time (New York), whatever the device's own zone.
export function easternDay(date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
    const get = (t) => parts.find((p) => p.type === t).value;
    return `${get('year')}-${get('month')}-${get('day')}`;
  } catch (e) {
    // No time zone data: Eastern standard time, five hours behind world time.
    return new Date(date.getTime() - 5 * 3600 * 1000).toISOString().slice(0, 10);
  }
}

// The day before or after, as a 'YYYY-MM-DD'.
export function shiftDay(day, by) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + by)).toISOString().slice(0, 10);
}

// Seconds until the next Eastern midnight, roughly (for "a new challenge in ...").
export function secondsToNextDay(date = new Date()) {
  const today = easternDay(date);
  let lo = 0; let hi = 26 * 3600;
  while (hi - lo > 30) { const mid = (lo + hi) / 2; if (easternDay(new Date(date.getTime() + mid * 1000)) === today) lo = mid; else hi = mid; }
  return Math.round(hi);
}

// ------------------------------------------------------------------ the day's random numbers
function hash(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}

// A generator of numbers from 0 up to 1, the same series for the same seed text, on every device.
export function seeded(text) {
  let a = hash(text) || 1;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------ numbers in words
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
export function words(n) {
  n = Math.max(0, Math.round(n));
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
  if (n < 1000) return ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' and ' + words(n % 100) : '');
  return String(n);
}
const plural = (n, one, many) => `${words(n)} ${n === 1 ? one : many}`;

// A time in words: "two minutes", "one minute and thirty seconds", "forty-five seconds".
export function timeWords(secs) {
  secs = Math.max(0, Math.round(secs));
  const m = Math.floor(secs / 60); const s = secs % 60;
  if (!m) return plural(s, 'second', 'seconds');
  if (!s) return plural(m, 'minute', 'minutes');
  return `${plural(m, 'minute', 'minutes')} and ${plural(s, 'second', 'seconds')}`;
}

// The time until the next challenge: hours and minutes (10.0.22; it was read out as "1380 minutes").
export function untilWords(secs) {
  const m = Math.round(Math.max(0, secs) / 60);
  if (!m) return 'less than a minute';
  const h = Math.floor(m / 60); const r = m % 60;
  if (!h) return plural(r, 'minute', 'minutes');
  return plural(h, 'hour', 'hours') + (r ? ` and ${plural(r, 'minute', 'minutes')}` : '');
}

// (11.8.0) The first day with a background of its own for a mission, and with The Monastery and The Ship among the modes. The days
// before keep the challenge they had.
export const PLACES_DAY = '2026-12-30';

// ------------------------------------------------------------------ the mode tasks
// Each: the mode, its difficulty word (as on the home page), the range of the day's number, the
// task in words, the target time for silver (seconds for each one of the number), the gold mistake
// in words, and the kind of bonus a gold medal the day before gives it.
// (Russell approved each task and its gold mistake, 7 December 2026. The target times are first
// estimates, to be tuned once he has played them.)
export const MODE_TASKS = [
  // (8.5.2, Russell, 7 December 2026: four labyrinths took him forty-six seconds, against a silver
  // target of four minutes and forty. Bronze, at any pace, is the new player's medal; silver thirty
  // seconds a labyrinth; gold fifteen, near his pace, as a tighter time, since a fast player never
  // reaches the thirty-second warning that was gold's mistake.)
  { key: 'standard', name: 'Standard', level: 'Medium', range: [3, 5], par: 30, goldPar: 15,
    task: (n) => `Reach the exit of ${plural(n, 'labyrinth', 'labyrinths')}.`, mistake: null, bonus: 'time' },
  { key: 'battle', name: 'Battle', level: 'Medium', range: [15, 25], par: 7,
    task: (n) => `Shoot ${plural(n, 'enemy', 'enemies')}.`, mistake: 'a single missed shot', bonus: 'time' },
  { key: 'toymemory', name: 'Toy Memory', level: 'Gentle', range: [5, 8], par: 30,
    task: (n) => `Solve ${plural(n, 'music box', 'music boxes')}.`, mistake: 'losing a life', bonus: 'life' },     // (9.1.16: a miss costs a life too, and gold)
  { key: 'wizard', name: 'Wizard', level: 'Hard', range: [1, 2], par: 100,
    task: (n) => `Win ${plural(n, 'round', 'rounds')} against the wizard.`, mistake: 'losing a life', bonus: 'life' },
  { key: 'drive', name: 'Driving', level: 'Easy', range: [10, 20], par: 6,
    task: (n) => `Shoot ${plural(n, 'car', 'cars')}.`, mistake: 'a single crash', bonus: 'time' },
  { key: 'volcanic', name: 'Volcanic Caves', level: 'Medium', range: [5, 8], par: 22,
    task: (n) => `Reach cave ${words(n)}.`, mistake: 'hitting a bomb', bonus: 'time' },
  { key: 'tower', name: 'Tower', level: 'Medium', range: [3, 5], par: 45,
    task: (n) => `Climb ${plural(n, 'floor', 'floors')}.`, mistake: 'being hit by an item the rival throws', bonus: 'time' },
  { key: 'island', name: 'Island', level: 'Medium', range: [1, 2], par: 170,
    task: (n) => `Clear ${plural(n, 'island', 'islands')}.`, mistake: 'your air getting down to five seconds', bonus: 'air' },
  { key: 'findvoice', name: 'Find the Voice', level: 'Medium', range: [5, 8], par: 25,
    task: (n) => `Find ${plural(n, 'voice', 'voices')}.`, mistake: 'losing a life', bonus: 'life' },
  { key: 'abyss', name: 'The Abyss', level: 'Hard', range: [6, 10], par: 10,     // (8.5.9: 10 s a case; each case now has its own fifteen-second clock)
    task: (n) => `Smash ${plural(n, 'glass case', 'glass cases')}.`, mistake: 'being caught by a creature', bonus: 'life' },
  { key: 'edge', name: 'The Edge', level: 'Hard', range: [1, 2], par: 100, goldPar: 70,
    task: (n) => `Make ${plural(n, 'crossing', 'crossings')}.`, mistake: null, bonus: 'time' },
  { key: 'park', name: 'Water Park', level: 'Easy', range: [3, 5], par: 50,
    task: (n) => `Win ${plural(n, 'token', 'tokens')} at the attractions. The five you start with do not count.`, mistake: 'any mistake at an attraction, the kind that brings the whistle', bonus: 'time' },
  { key: 'cursed', name: 'The Cursed Park', level: 'Hard', range: [8, 15], par: 12,
    task: (n) => `Destroy ${plural(n, 'ride', 'rides')}.`, mistake: 'taking any hit', bonus: 'health' },
  { key: 'museum', name: 'The Museum', level: 'Medium', range: [1, 2], par: 160,
    task: (n) => `Free ${plural(n, 'soul', 'souls')}.`, mistake: 'a creature reaching you and knocking you toward a pool', bonus: 'time' },
  { key: 'ultimate', name: 'World Survival', level: 'Very hard', range: [2, 4], survive: true,
    task: (n) => `Survive ${plural(n, 'minute', 'minutes')} outside the safe zones.`, mistake: 'taking any hit', bonus: 'health' },     // (9.1.16: time in a safe zone does not count)
  // (9.1.48, Russell: 65 seconds a level, 50 until then: its battles, cursed park and wizard take longer since 9.1.47.)
  { key: 'chaos', name: 'Chaos', level: 'Hardest', range: [4, 6], par: 65,
    task: (n) => `Clear ${plural(n, 'level', 'levels')}.`, mistake: 'losing any health', bonus: 'time' },
  // (11.8.0, Russell, 29 December 2026) The Monastery: his numbers, "8 to 12 is good, but the clock would be four minutes": silver
  // within three, gold within two, whatever the number. No time credits on such a day (js/modes/monastery.js), so four are four.
  { key: 'monastery', name: 'The Monastery', level: 'Easy', range: [8, 12], from: PLACES_DAY, clock: 240, silver: 180, gold: 120,
    task: (n) => `Free ${plural(n, 'monk', 'monks')} before the clock runs out: every key you find frees one. There is one clock, four minutes, and nothing adds to it.`,
    mistake: null, bonus: 'time' },
  // The Ship: no clock, and the damage comes one at a time, so how well you sail is judged, not how fast. A wave that knocks you
  // down does not count ("if you hit a rock, it should").
  { key: 'ship', name: 'The Ship', level: 'Hard', range: [6, 10], from: PLACES_DAY, afloat: true,
    task: (n) => `Make ${plural(n, 'repair', 'repairs')} before the ship sinks. There is no clock.`, mistake: 'hitting rocks', bonus: 'rocks' },
];

// ------------------------------------------------------------------ the missions
// Every mission the event engine runs (Russell: "include all the missions ... to make the daily
// challenge as random as possible"). These end by themselves once their targets are done; every
// other mission is a task to last until its clock ends.
export const FINISHING_MISSIONS = ['collect', 'deliver', 'catch', 'relay', 'seek', 'detector', 'bomb', 'rescue',
  'fishing', 'whack', 'herd', 'cover',
  // (8.6.3) ... and these, which also end once the day's number of items is taken (see below).
  'sneak', 'smash', 'echo', 'lure', 'tables', 'snake', 'steps', 'rival'];

// (8.6.3, bug review of 8 December 2026, Russell's choice: "give each a real goal".) A mission day
// with no finish line was "last until the clock ends, gold for losing no life". In thirty-one of the
// sixty-one missions nothing comes for you, so a player who stood still for the whole clock earned
// gold (found by playing every mission with a player who does nothing). Each of those now has a goal
// of its own, by the engine's own means, and is a finishing mission with a clock:
// - the eight above take the day's number of items (Race a rival: more of them than the rival);
// - the twenty-one below end after a number of their own rounds, rooms, mazes or crossings (the
//   event engine's ending block, as the Event Maker sets "how the run ends");
// - Hold the Spot and Tag, which only ever score by the second, are done at a number of seconds held,
//   or of points (OWN_GOALS; watched by js/daily-run.js).
// The eighteen left to "last until the clock ends" all end the run of a player who does nothing.
// Each: the fewest and the most of the day's number, the seconds one is expected to take (the clock is
// two and a half times that for them all, never under two minutes; first estimates, to be tuned from
// real play), and the task in words.
export const LEVEL_GOALS = {
  decoys: [2, 4, 35, (n) => `Clear ${plural(n, 'level', 'levels')} of Real and False`],
  order: [3, 5, 25, (n) => `Clear ${plural(n, 'round', 'rounds')} of In Order`],
  escape: [3, 5, 25, (n) => `Escape ${plural(n, 'room', 'rooms')}`],
  memory: [3, 5, 20, (n) => `Repeat ${plural(n, 'tune', 'tunes')} on the pads`],
  pairs: [2, 3, 50, (n) => `Clear ${plural(n, 'round', 'rounds')} of Find the Pairs`],
  keys: [3, 5, 30, (n) => `Find the key and go through the door of ${plural(n, 'room', 'rooms')}`],
  memories: [2, 4, 40, (n) => `Find every memory on ${plural(n, 'level', 'levels')}`],
  silent: [2, 4, 40, (n) => `Escape ${plural(n, 'room', 'rooms')} past the sleeping creatures`],
  song: [2, 3, 45, (n) => `Rebuild ${plural(n, 'song', 'songs')}`],
  odd: [4, 6, 15, (n) => `Find the odd one out in ${plural(n, 'round', 'rounds')}`],
  sonar: [2, 3, 50, (n) => `Escape ${plural(n, 'maze', 'mazes')}`],
  courier: [3, 5, 30, (n) => `Serve ${plural(n, 'customer', 'customers')}`],
  mirror: [3, 5, 30, (n) => `Steer the twin onto ${plural(n, 'spot', 'spots')}`],
  push: [2, 4, 40, (n) => `Push ${plural(n, 'crate', 'crates')} home`],
  code: [2, 4, 35, (n) => `Crack ${plural(n, 'code', 'codes')}`],
  map: [3, 5, 25, (n) => `Dig up ${plural(n, 'treasure', 'treasures')}`],
  redlight: [3, 5, 25, (n) => `Reach ${plural(n, 'goal', 'goals')}`],
  mines: [2, 4, 35, (n) => `Cross ${plural(n, 'minefield', 'minefields')}`],
  stones: [3, 5, 25, (n) => `Make ${plural(n, 'crossing', 'crossings')} of the stepping stones`],
  count: [4, 6, 15, (n) => `Count the chimes right in ${plural(n, 'round', 'rounds')}`],
  crossing: [3, 5, 25, (n) => `Cross ${plural(n, 'road', 'roads')}`],
};
export const OWN_GOALS = {
  // Seconds stood in the spot, in all (the engine counts them: mHeld). It moves every twelve seconds.
  hold: [30, 45, 150, 'held', (n) => `Stand in the calling spot, which moves every twelve seconds, for ${timeWords(n)} in all, before the clock runs out.`],
  // Points: one for every second you are not it.
  tag: [40, 60, 150, 'points', (n) => `Score ${words(n)} points before the clock runs out: one for every second you are not it.`],
};
// The item missions whose task has words of its own (the others: "Complete ... before the clock runs out").
const ITEM_TASKS = {
  collect: (n, w) => `Find ${words(n)} ${w}`, sneak: (n, w) => `Take ${words(n)} ${w} from round the sleeping guard`,
  smash: (n, w) => `Smash ${words(n)} glass cases and grab the ${w} inside`, echo: (n, w) => `Find ${words(n)} hidden ${w} by their notes`,
  lure: (n, w) => `Collect ${words(n)} ${w}, luring the creatures away`, tables: (n, w) => `Collect ${words(n)} ${w} while the creatures come for you`,
  snake: (n, w) => `Collect ${words(n)} ${w} without ever stepping on your own tail`, steps: (n, w) => `Collect ${words(n)} ${w} within your step limit`,
  rival: (n, w) => `Take more of the ${words(n)} ${w} than your rival`,
  // (8.9.7, Russell, 9 December 2026: "the challenge also has to be specific to the player of what to
  // collect".) These said only "Complete Fishing before the clock runs out", and the like.
  catch: (n, w) => `Catch ${words(n)} ${w}, which run away from you`,
  deliver: (n, w) => `Carry ${words(n)} ${w}, one at a time, to the drop-off`,
  seek: (n, w) => `Find ${words(n)} silent ${w}, which answer only your ping`,
  detector: (n, w) => `Dig up ${words(n)} buried ${w} with the treasure detector`,
  rescue: (n) => `Lead ${plural(n, 'lost friend', 'lost friends')} home, one at a time`,
  fishing: (n) => `Catch ${plural(n, 'fish', 'fish')}`,
  whack: (n, w) => `Reach ${words(n)} ${w} as they pop up near you`,
  herd: (n, w) => `Drive ${words(n)} ${w}, which run from you, into the pen`,
  bomb: (n) => `Defuse ${plural(n, 'bomb', 'bombs')} by carrying each one to the safe spot in the middle of the room`,
  relay: (n) => `Reach ${plural(n, 'checkpoint', 'checkpoints')}, one after another, each on its own countdown`,
  cover: (n) => `Step on ${words(n)} different squares of the ground`,
};
// (8.9.7) What a day's thing to find sounds like, said after the task where the event's item sound is it
// (rescue: the friends; fishing: the fish; herding: the animals).
const ITEM_SOUND_WHO = { rescue: 'Each friend calls with', fishing: 'Each fish swims with', herd: 'Each one calls with' };
// (9.1.15) Not Smash and Grab: its cases hum, and the item's own sound is never heard.
const ITEM_SOUND_MISSIONS = ['collect', 'sneak', 'lure', 'tables', 'snake', 'steps', 'rival', 'catch', 'deliver',
  'whack', 'herd', 'rescue', 'fishing'];
// (8.9.7, Russell: "for all hunting challenges that don't require gems, like today's, then don't do gems".)
// The missions whose things are not the event's items, but which lay one out anyway, for points only,
// unless it is set to none: on a Daily Challenge day there are no points, so nothing to collect.
const NO_ITEMS = ['hunt', 'survive', 'defend', 'escape', 'march'];
// (8.9.7) Cover the ground: the squares to cover. A day's number of six to twelve, ten squares each.
const COVER_SQUARES_EACH = 10;
// The reasons an event run gives for ending that mean its targets were done.
export const DONE_REASONS = ['all', 'covered', 'finished', 'all_down'];
// The reasons that mean its clock ran out (or, in Surviving, that you lasted).
export const CLOCK_REASONS = ['time', 'survived'];

const MISSION_TITLES = {
  collect: 'Collecting', survive: 'Surviving', decoys: 'Real and False', deliver: 'Carry and Deliver',
  catch: 'Catch the Runaways', relay: 'Checkpoints', follow: 'Follow the Guide', hunt: 'Hunt', seek: 'Silent Search',
  order: 'In Order', escape: 'Escape', memory: 'Memory', pairs: 'Find the Pairs', detector: 'Treasure Detector',
  dodge: 'Dodge', defend: 'Defend the Treasure', hold: 'Hold the Spot', sneak: 'Sneak', bomb: 'Defuse', rescue: 'Rescue',
  reflex: 'Reflex', chairs: 'Musical Chairs', fishing: 'Fishing', steps: 'Step Limit', keys: 'Key and Door',
  whack: 'Whack-a-Mole', herd: 'Herding', rhythm: 'Rhythm', sort: 'Sorting', lamps: 'Lamplighter',
  memories: 'Memories', smash: 'Smash and Grab', silent: 'Silent Escape', echo: 'Echo Hunt', lure: 'Lure',
  song: 'Rebuild the Song', storm: 'Storm Chase',
};
export function missionTitle(m) {
  const t = MISSION_TITLES[m] || MORE_NAMES[m] || m;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const MISSION_NEEDS = {
  survive: { hazards: { count: 2, lives: 3, behavior: 'hunt' } },
  // (8.9.7, Russell, 9 December 2026: the day's Hunt ended once its three beasts were down, after a
  // few seconds, when the task was to last the whole clock.) One beast at a time: bring it down and
  // the next comes two seconds later from a far corner, a little faster each time (HUNT_SPEED, watched
  // by js/daily-run.js, which also gives the beast its closeness beep). Never all down, so the try
  // lasts until the clock ends. Fewer shots to start, and an ammo box every fifteen seconds.
  hunt: { hazards: { count: 1, lives: 3, behavior: 'hunt', can_be_shot: true, respawn_seconds: 2, home: 'corner' },
    weapon: { enabled: true, start_shots: 15 }, hunt: { ammo_every_seconds: 15, ammo_amount: 6 },
    // (8.9.7, Russell: "this is specifically about hunting only") no items to collect: before, a chiming
    // gem lay in the room too, as every event's item does unless it has none out at once.
    item: { at_once: 0 } },
  // (9.1.16, Russell, 16 December 2026: approved the audit's recommendations.) Defend: twenty shots and no
  // more, three a raider, against raiders without end: even a perfect defender ran dry. Now unlimited.
  defend: { hazards: { count: 2, lives: 3, can_be_shot: true }, weapon: { enabled: true, start_shots: 20, unlimited_shots: true } },
  // (9.1.15, audit 16 December 2026, Russell: "Yes, make them all") The creatures do what the task and the
  // About text say. Sneak: the guard slept in a corner, most items far from it; now it sleeps in the middle
  // with the items round it. Turn the Tables: corner guards never came for you; now they hunt you. Escape:
  // "creatures hunting you", which were corner guards; now they hunt, and a touch costs a life, of three.
  // Silent Escape: "without waking the creatures", which were guards that never slept; now they listen.
  sneak: { hazards: { count: 1, lives: 3, home: 'center' } },
  tables: { hazards: { count: 2, lives: 3, behavior: 'hunt' } },
  escape: { hazards: { behavior: 'hunt', lives: 3 } },
  // (9.1.16) Silent Escape: a creature that catches you costs a life, of three, as in every creature mission.
  silent: { hazards: { behavior: 'listen', lives: 3 } },
  // (9.1.16) Musical Chairs in a smaller room: in the 33-square room the late rounds' chairs (2.5 s) were out
  // of reach of any player. Step Limit: items within about twelve steps, fifteen steps each (half the days
  // could not be done even by a perfect player). Checkpoints: a fixed thirty seconds each (a new player
  // failed every day). Defuse: the fuse starts when you pick the bomb up, twenty-five seconds each. Courier:
  // customers wait twice as long. Memory: a wrong pad replays the tune (and costs a life, of three:
  // js/daily-run.js). Treasure Detector: the beep leans toward the treasure, as events allow.
  chairs: { room_size: 24 },
  steps: { item: { max_distance: 36 }, steps: { per_item: 15 } },
  relay: { relay: { seconds_first: 30, seconds_less_each: 0, seconds_least: 30 } },
  bomb: { bomb: { fuse_starts: 'picked_up', shorter_each: 0 } },
  courier: { courier: { patience_seconds: 90, patience_least: 30 } },
  memory: { memory: { wrong: 'lose_points' } },
  detector: { detector: { directional: true } },
  sonar: { walls: { on: true } },
  // (9.1.14, Russell, 16 December 2026: "in today's challenge in the lure mission there are no creatures that
  // are actually in the area with you. It's just the stones and the gems".) Lure was never given creatures, so
  // a day's Lure had nothing to lure. Now three creatures that listen rest anywhere in the room, among the gems
  // (he chose "anywhere among the gems"): a thrown stone wakes those within hearing and they go to the noise.
  // A charging creature that reaches you costs a life, of three, so gold is a Lure with no life lost.
  lure: { hazards: { count: 3, lives: 3, behavior: 'listen', home: 'anywhere' } },
};
// Sorting needs recordings of its own for each kind of item and its bin, which a day's mission
// built by the game does not have: it is the one mission left out.
export const DAILY_MISSIONS = MISSIONS.filter((m) => m !== 'sort');

// (8.9.7) A Hunt day's beast, in steps a second: the first as fast as an event's creature, each one
// after a quarter of a step a second faster than the one before, up to three and a half (from the
// ninth). Its closeness beep rises in pitch and repeats faster as it closes in.
export const HUNT_SPEED = { first: 1.5, each: 0.25, most: 3.5 };
export function huntSpeed(downs) { return Math.min(HUNT_SPEED.most, HUNT_SPEED.first + HUNT_SPEED.each * Math.max(0, downs || 0)); }

// (8.9.7) What a mission is on a Daily Challenge day, where it differs from the event of the same name
// (the help's topic for it describes the event). Shown on the challenge's screen as About the mission.
export const DAILY_MISSION_HELP = {
  hunt: 'In today\'s Hunt, one beast hunts you at a time, and you last until the clock ends. Bring it down '
    + 'with three shots of the laser, on a tap with two fingers, or the spacebar on a computer, and two seconds '
    + 'later the next one comes for you from a far corner of the room, a little faster than the one before. '
    + 'There is no end to them: the more you bring down, the faster they come. Besides the beast\'s own sound, '
    + 'a beep follows it, rising in pitch and repeating faster as it closes in, so you always know how near it is. '
    + 'You start with fifteen shots. An ammo box appears every fifteen seconds, at most two at a time, with its '
    + 'own calling sound: walk onto it for six more shots. A beast that reaches you '
    + 'costs a life and is thrown back to its corner; lose all three and the try is over. The laser takes '
    + 'whatever is centred between your ears, straight ahead of you or straight behind you, nearest first: '
    + 'turn until the beast is centred, then shoot. A double tap tells '
    + 'you your shots, and the clock.',
  // (9.1.14) The day's Lure, with its creatures.
  lure: 'In today\'s Lure, three creatures that listen rest here and there in the room, among the gems, and you '
    + 'collect the gems one at a time. Stones lie about, knocking softly on the floor: walk onto one to pick it up. '
    + 'You start with one in hand and can carry five. A tap with two fingers, or the spacebar on a computer, throws '
    + 'a stone five steps the way you face; a wall stops it short. Where it lands, every creature within hearing '
    + 'wakes, growls, and goes to the noise, not to you, then rests where it stopped. Use your stones to draw the '
    + 'creatures away from the gem you want. A creature that comes at you and reaches you costs a life, of three; '
    + 'lose all three and the try is over. A double tap tells you how many stones you hold.',
  // (9.1.15, audit 16 December 2026, Russell: "Yes, make them all") Every mission's own day, in place of the
  // Events help: what is in the room and how it sounds, the gesture and the key, what ends the try early,
  // and nothing about points (a day has none). Drafted against the engine's code by three writers.
  bomb: "In today's Defuse, one bomb at a time ticks somewhere in the room, at least four steps from you. Its fuse starts the moment you pick it up, and gives you twenty-five seconds. Step onto the bomb to pick it up; it ticks in your hands, and the safe spot in the middle of the room calls with a soft shimmering sound. Carry it there and step onto the safe spot to defuse it, and the next bomb appears. In the last three seconds of a fuse, a beep sounds every half second. A bomb that goes off costs a life, of three, and the next bomb appears; lose all three and the try is over. A double tap, or Enter on a computer, tells you how many you have defused, whether you are carrying one, the seconds left on the fuse, and your lives.",
  boss: "In today's Boss, one great creature, with a hum, stalks you slowly. After six seconds of stalking it roars, and a moment later charges in a straight line at the spot where you stood, fast, and three steps beyond it: step to the side as soon as you hear the roar. After a charge it is tired for four seconds, panting softly, and only then do your shots hurt it; a shot at it any other time only knocks. Shoot with a tap with two fingers, or the spacebar on a computer, with the boss in front of you or behind you; your shots never run out. The first boss takes ten hits; when it falls a stronger one comes, needing four more each time, and the voice says its number. Its touch costs a life and sends it far off; lose all three lives and the try is over. A double tap, or Enter on a computer, tells you the hits still to go, whether it is tired, your lives, and the clock.",
  catch: "In today's Catch the Runaways, one of the day's items at a time is loose in the room, calling with the day's item sound, and it runs from you. While you are more than six steps away it wanders slowly about; come within six steps and it runs straight away from you, at two steps a second. It cannot get past the edge of the room, so drive it into a corner or against the edge, then step onto it to catch it, with the day's collecting sound. Then the next one appears somewhere else. Nothing ends the try early but the clock. A double tap, or Enter on a computer, tells you how many you have caught and how many are left.",
  chairs: "In today's Musical Chairs, the music plays while you walk about: the day's item sound, all round you, for four to twelve seconds. Today's room is small, sixteen steps across. When the music stops, three chairs knock softly from different places, each at least four steps from you: walk onto one before the time runs out. You have six seconds in the first round, then a little less each round, but never less than three. Reaching a chair plays the day's collected sound and the music starts again, and each round has one chair fewer, down to one. If the time runs out before you reach a chair, it costs a life, of three, and the music starts again; lose all three and the try is over. A double tap, or Enter on a computer, tells you the round and whether the music is playing, and the clock.",
  code: "In today's Crack the Code, pads stand in a ring three steps out round the middle of the room, where you start, the first straight north: three pads at first. Each hums softly, the day's item sound on a note of its own. The order to step on them is secret. Walk onto a pad: if it is the next in the code, it plays its note; if not, you hear the wrong sound and start the code again from its first pad, in the same order. To use a pad again, step off it and back on. Step on every pad in the right order and the code is cracked: you are put back in the middle, and the next code has one pad more, up to six. Wrong pads never end the try. A double tap, or Enter on a computer, tells you the code, how many pads you have right, your wrong tries and the clock.",
  collect: "In today's Collecting, the day's items appear one at a time somewhere in the room, each calling with the day's item sound, over and over: left and right tell you which way it is, loudness how near, and it sounds duller when it is behind you. Turn until it is centred straight ahead, walk to it and step onto it to collect it, with the day's collecting sound, and the next one appears somewhere else. There are no creatures, and nothing ends the try early but the clock. A double tap, or Enter on a computer, tells you how many you have and how many are left to find.",
  count: "In today's Count the Chimes, you stand on the south edge of the room, and a bright bell chord rings a number of times, from once up to five times at first. Count them, then walk that many steps north: north is always straight ahead in today's Count the Chimes, so swipe up once for each chime, or press the up arrow on a computer. Only how far north you are counts; a step to the side does not. Then tap with two fingers, or press the spacebar, to give your answer; a tap while the chimes still ring does nothing. Right, and you are put back on the south edge for the next round, which can ring once more at most, a little faster. Wrong, and the voice says the number; that costs a life, of three, and you start again from the south edge, after a moment longer. Lose all three and the try is over. A double tap, or Enter on a computer, tells you the round, your lives and the clock.",
  courier: "In today's Courier, four shelves stand in a row along the north edge of the room, two steps apart, each humming the day's item sound at a pitch of its own. A customer calls with a soft shimmering sound in the south half of the room. Step onto the customer to hear the order, one shelf's note, once; step off and on to hear it again. Step onto the shelf that sounds the same to take what it holds, then bring it back and step onto the customer. The right one is served with a chime, and a new customer calls. A wrong one buzzes and leaves your hands empty: fetch the right one. The first customer waits ninety seconds, each one after two seconds less, never under thirty; one whose patience runs out leaves with a buzz, and three lost customers end the try. A double tap, or Enter on a computer, tells you how many you have served and lost, whether you carry something, and the patience left.",
  cover: "In today's Cover the Ground, the room is a grid of squares one step across, and you walk it, stepping on squares you have not stepped on before. Each new square gives a short beep; a square you have already stepped on gives none, and your starting square does not count. There is nothing to find. Walk in long rows, back and forth, so you never cross the same ground twice. Nothing in the room can hurt you, and only the clock can end the try. A double tap, or Enter on a computer, tells you how many squares you have covered, how many are still to go, and the clock.",
  crossing: "In today's Crossing the Road, you start on the south verge, and lanes of traffic lie ahead of you, three lanes at first, with one car in each, driving east or west. Each lane has its own direction and speed, and you hear every car pass from side to side, louder as it nears. The far side calls with a shimmering sound, straight ahead, just beyond the last lane. Step north across the lanes between cars. A car that reaches your square runs you over: it costs a life, of three, and puts you back on the verge. Lose all three and the try is over. Reach the far side and a new road begins, with one lane more, up to eight, and the cars a little faster. A double tap, or Enter on a computer, tells you the road, the lanes, your lives and the clock.",
  dance: "In today's Dance Steps you stand still, with north always straight ahead. A caller plays a row of steps, each a note of the day's item sound from two steps away: ahead is the highest note, then right, then behind, and left is the lowest. A soft tick after the last means it is your turn: swipe the same steps in the same order, up for ahead, right, down for behind, left; on a computer, the arrow keys. Each right swipe plays its note, and you have two and a half seconds for each. The first row has three steps; finish a row for a chime, and the next is one step longer, up to eight. A wrong or late swipe sounds a buzz and costs a life, and the caller plays the same row again; lose all three lives and the try is over. While the caller plays, swipes do nothing. A double tap, or Enter on a computer, tells you the round, the steps in the row, your lives, and the clock.",
  decoys: "In today's Real and False, each level holds real items and false ones, all calling with the day's item sound. The false ones are warped: a wobbling, distorted version of the same sound, just as loud, so only your ears can tell them apart. As far as the room allows, a false one is never closer to a real one than four steps. Step onto a real one to take it: you hear the day's collecting sound, and it is gone. Step into a false one and the try is over at once. When the last real one on the level has gone, the way out opens with nothing said: listen for its Morse signal, walk into it, and the next level begins. The first level has three real ones and two false; each level after has one more of each, and the voice says how many real ones to find. A double tap, or Enter on a computer, tells you the level, how many real ones you have found, and whether the way out is open.",
  defend: "In today's Defend the Treasure, the treasure sits in the middle of the room with a crystal sparkle, and you start two steps south of it. Two beasts, each with a hum, come in from the edges, straight for the treasure, never for you. Shoot them with the laser, on a tap with two fingers, or the spacebar on a computer: it takes whatever is centred between your ears, straight ahead or straight behind you, nearest first. Three hits bring a beast down, and three seconds later it comes back from an edge. Your shots never run out. Every time a beast comes back, they all get a little faster. A beast that reaches the treasure takes one of its three lives; when it has none left the try is over. A double tap, or Enter on a computer, tells you the treasure's lives, your shots, and the clock.",
  deliver: "In today's Carry and Deliver, the day's items appear one at a time, each calling with the day's item sound. Step onto one to pick it up; you can carry only one at a time. While you carry it, the drop-off in the middle of the room calls with a soft shimmering sound: walk onto it to deliver what you carry. The next item is already waiting somewhere in the room, silent until your hands are empty again. There are no creatures, so nothing can knock it from your hands, and nothing ends the try early but the clock. A double tap, or Enter on a computer, tells you how many you have delivered, whether you are carrying one, and how many are left to deliver.",
  detector: "In today's Treasure Detector, the day's items are buried one at a time, at least five steps from where you stand, and make no sound. Your detector beeps all the time: slowly, about once every second and a half, when you are twenty steps away or more, and faster and faster as you get closer, until it beeps rapidly right beside the treasure. The beep also leans toward the treasure: it is louder in the ear nearer to it, so turn until it is even in both ears and the treasure is straight ahead or straight behind; walk, and if the beeps slow down, turn round. Step onto the square where the treasure lies to dig it up, with the day's collecting sound, and the next one is buried somewhere else. Nothing ends the try early but the clock. A double tap, or Enter on a computer, tells you how many you have dug up and how many are left.",
  dodge: "In today's Dodge, things fall from the sky near you, one after another. Each gives a falling whistle from the spot where it will land, somewhere within three steps of you, two seconds before it lands with an explosion. Get more than two steps away from that spot before it lands: if you are within two steps of it, it hits you and costs a life. The first falls two seconds in, then one every four seconds, each a little sooner than the last, down to one every second and a half, so later on several whistle at once. Lose all three lives and the try is over. A double tap, or Enter on a computer, tells you how many you have dodged, your lives, and the clock.",
  echo: "In today's Echo Hunt, the things you are looking for hide one at a time somewhere in the room and make no steady sound; the day's item sound is never heard. Every four seconds or so, the hidden one plays a few notes of a tune on a music box, from one to four notes, from where it hides, then falls silent again. Turn toward the notes and walk to them, and step onto the hidden thing to collect it: it plays its notes once more as you take it. Then the next one hides somewhere else, and its notes carry the same tune on from where the last one stopped. Nothing ends the try early but the clock. A double tap, or Enter on a computer, tells you how many you have found and how many are left to find.",
  escape: "In today's Escape, each room has a way out, a Morse signal calling from at least ten steps away, and creatures that hunt you, each with a deep, throbbing growl: one in the first room, and one more in each room after. Walk onto the way out and the next room begins, with the way out somewhere new. For two seconds as each room begins, nothing can reach you. The creatures come from the corners straight at you, a step and a half a second, so keep moving and go round them. A creature that reaches you costs a life, of three, and is thrown back to its corner; lose all three and the try is over. There is nothing to collect and nothing to shoot. A double tap, or Enter on a computer, tells you the room, how many creatures are about, your lives and the clock.",
  escort: "In today's Escort, a friend, with the day's item sound, waits at the east or west edge of the room, and its home calls from the opposite edge with a shimmering bell. The friend walks slowly home, half a step a second, but only while you are within five steps of it: stay close. Raiders, each with an enemy's sound, come in from the edges and head for the friend, one step a second, never for you. Shoot them with a tap with two fingers, or the spacebar on a computer, with the raider in front of you or behind you; one hit brings it down, your shots never run out, and it comes back from an edge three seconds later. A raider that reaches the friend costs it one of its three lives; when it has none left the try is over. Once the friend is home a new trip begins, with one more raider every second trip. A double tap, or Enter on a computer, tells you the trip, the friend's lives, and the clock.",
  fishing: "In today's Fishing, one fish at a time swims slowly about the room, wandering from place to place, calling with the day's item sound. Turn until it is centred straight ahead of you, within ten steps, then tap with two fingers, or press the spacebar on a computer, to cast. If the fish is in front of you and no more than about twenty degrees to either side, the line catches it: you hear the plop of the cast, then the day's collecting sound, and the next fish appears somewhere else. A fish behind you, too far to the side or more than ten steps away is never caught, and a cast into empty water is just a plop. After every cast, wait a second and a half before the next: a cast sooner only clicks. Nothing ends the try early but the clock. A double tap, or Enter on a computer, tells you how many you have caught and how many are left.",
  follow: "In today's Follow the Guide, the guide, with the day's item sound, starts two steps ahead of you and walks about the room, now and then stopping for a moment. Stay within five steps of it. It walks a little over one step a second at first, and a little faster every fifteen seconds. When you are more than five steps from it, a soft tick sounds once a second until you close in again. Stay too far away for eight seconds in a row and the guide is lost, and the try is over. A double tap, or Enter on a computer, tells you whether you are with the guide, and the clock.",
  gallery: "In today's Shooting Gallery, targets pop up one at a time, five steps north of you and up to four steps east or west of the room's middle, each staying up six seconds at first, then a little less each time, but never less than three. A target has an enemy's sound; about one in four is a friend instead, with the day's item sound. Turn until a target is centred in front of you, within about fifteen degrees, then shoot it with a tap with two fingers, or the spacebar on a computer; your shots never run out. A target that gets away is a miss, with a buzz; five misses end the try. Spare the friends: shooting one sounds a buzz and counts against you, as a miss does, though it never ends the try; a friend that goes is not a miss. A double tap, or Enter on a computer, tells you your hits and misses, and the clock.",
  herd: "In today's Herding, the animals come one at a time, each calling with the day's item sound, and the pen, in one corner of the room, calls all the time with a soft shimmering sound. An animal stands still until you come within four steps of it; then it runs straight away from you, at a little over a step and a half a second. So walk round it until it is between you and the pen, then walk toward it, and it runs ahead of you into the pen. Once it is within about four steps of the pen's middle it is penned, with the day's collecting sound, and the next animal appears somewhere else. The animals keep a little way off the walls, so you can always get behind one. Nothing ends the try early but the clock. A double tap, or Enter on a computer, tells you how many are in the pen and how many are left.",
  hold: "In today's Hold the Spot, a spot in the room calls with the day's item sound. Stand in it: anywhere within three steps of where it calls counts, and every second you spend there adds to your time held. Every twelve seconds the spot moves somewhere else in the room, well away from where it was, and a chime warns you three seconds before it moves. Follow it and stand in it again. The try is done the moment your time held, added up, reaches the day's total. Nothing ends it early but the clock. A double tap, or Enter on a computer, tells you whether you are in the spot or outside it.",
  keys: "In today's Key and Door, each room has a key, three small bright clinks, calling from at least four steps away. Walk onto it to take it, and the locked door begins to call, a Morse signal, usually at least eight steps from the key. Walk onto the door and the next room begins, with a new key and door. Nothing in the room can hurt you, and only the clock can end the try. A double tap, or Enter on a computer, tells you the room, whether you have the key, and the clock.",
  lamps: "In today's Lamplighter, four lamps stand ten steps from the middle of the room, north, east, south and west of where you start, each burning with the day's item sound. As a lamp runs low its sound fades, over eight seconds, then it goes out with a buzz from where it stands. Walk onto a lamp to light it again, with a chime: a lamp can be lit once it has burned past half its time, or once it is out. Each lighting burns a little shorter, from twenty seconds down to six, before it starts to fade. One lamp may be out at a time: if a second goes out while one is still dark, the try is over, so light a dark lamp again quickly. A double tap, or Enter on a computer, tells you how many lamps are lit, and the clock.",
  map: "In today's Treasure map, nothing in the room calls to you: the voice gives directions from where you stand, such as 6 steps north, then 3 steps east. Walk them, counting your own steps. Before each leg, turn until you are exactly on the compass tick for that direction, a higher tick for north and a soft one for east, south and west, so that every step goes straight that way. When you think you are on the spot, tap with two fingers, or press the spacebar on a computer, to dig. The right square opens a treasure chest, and new directions follow from there. A wrong square buzzes, and you get fresh directions from where you now stand; nothing ends the try early but the clock. The first three treasures take two legs, any after that three, each leg up to eight steps. A double tap, or Enter on a computer, tells you the directions again, and how many you have dug up.",
  march: "In today's March in Time, a drum beats steadily, a little under once a second, and the room is empty: your task is to keep in step. Take one step on every beat, within a third of a second of it: any step, a swipe up or down, or a two-finger swipe left or right; on a computer, the up and down arrows, or Shift with the left or right arrow. The first four beats are a count-in. After that, a beat with no step, a step off the beat, or a second step on one beat is out of step, with a soft buzz; eight times out of step and the try is over. A step into the edge of the room is stopped and does not count, so turn before you reach it: a turn is never a step. A double tap, or Enter on a computer, tells you how many times you have been out of step, and the clock.",
  memories: "In today's Memories, three memories lie about each level, all out at once, each calling with the day's item sound: left and right tell you its bearing, and loudness how near it is. Walk onto one to take it, and in place of the usual collect sound it plays the next few notes of a music-box tune. Take all three and the next level begins, in a new layout, and the voice says its number. Nothing in the room can hurt you, and only the clock can end the try. A double tap, or Enter on a computer, tells you how many you have found, how many are left on this level, the level and the clock.",
  memory: "In today's Memory, four pads stand in a ring six steps out from the middle of the room, where you start: north, east, south and west. Each plays the day's item sound on a note of its own. The game plays a tune on them, each note from its pad; then it is your turn, and the pads hum their notes softly so you can find them. Walk onto the pads in the same order: each plays its note as you land. To play the same pad twice, step off it and back on. Get the tune right and the next round plays it again with one note added at the end; the first tune has two notes. A wrong pad sounds a buzz and costs a life, of three, and the same tune plays again; lose all three and the try is over. A double tap, or Enter on a computer, tells you the round, whether to listen or which note you are on, and the clock.",
  mines: "In today's Minefield, you start at the south edge of the room, and the goal calls with a shimmering sound from the north edge, straight ahead. Hidden mines lie on some of the squares, but there is always a safe way through. As each field begins, and after every step, you hear a soft tick for each mine in the eight squares round you; silence means none. Step on a mine and it explodes: it costs a life, of three, the mine is gone, and you stay where you are. Lose all three and the try is over. Reach the goal and a new field is laid, with more mines. A double tap, or Enter on a computer, tells you the field, how many mines are beside you, your lives and the clock.",
  mirror: "In today's Mirror Twin, a twin calls with the day's item sound somewhere in the room, and a spot calls with a shimmering sound, at least four steps from the twin. Every step you take, the twin takes one the opposite way: step north and it steps south, step east and it steps west, and a diagonal step sends it along the opposite diagonal. At the edge of the room it stays where it is while you move, which helps you line it up. Steer the twin onto the spot, and a new spot calls. You never have to reach anything yourself. Nothing in the room can hurt you, and only the clock can end the try. A double tap, or Enter on a computer, tells you how many spots you have reached, and the clock.",
  odd: "In today's Odd One Out, a few things stand about the room, three at first, each at least three steps from you. They sound in turn, about one a second, each from where it stands: all play the day's item sound on one note, except one, which is higher or lower. Walk onto the odd one to finish the round. The next round has one thing more, up to seven, and its odd one is closer in pitch, from four semitones apart down to half a semitone. Walking onto any other costs a life, of three, and the round is laid out afresh; lose all three and the try is over. A double tap, or Enter on a computer, tells you the round, how many things there are, your lives and the clock.",
  order: "In today's In Order, several of the day's items call at once, each with the day's item sound on a note of its own, at least a whole tone apart. Collect them from the lowest note to the highest: step onto the lowest first, and each right one gives the day's collecting sound and falls silent. Stepping onto one out of turn sounds a buzz and ends the try. Take the last one of a round and, after a short climb, the next round begins somewhere new with one more note: the first round has three. A double tap, or Enter on a computer, tells you the round and how many notes are left in it.",
  pairs: "In today's Find the Pairs, pads knock softly all round the room. Each hides the day's item sound on a note of its own, and every note is on two pads. Walk onto a pad to hear its note, then walk onto the other pad with the same note, next, and the pair is yours: both fall silent and leave the room, and you hear the collect sound. Walk onto a different pad instead and that one becomes the first of your next try; nothing is lost. Clear every pair and a new round begins, with one pair more: three pairs at first. Nothing in the room can hurt you, and only the clock can end the try. A double tap, or Enter on a computer, tells you the round, the pairs left and the clock.",
  pong: "In today's Bat and Ball, a ball, with the sound of a bouncing ball, comes down the room toward you from the north wall, three steps a second at first, often drifting to one side and bouncing off the east and west walls. To hit it back, be in its line, in the same column as the ball, as it reaches the row you stand in, and stand in the near half of the room, from the middle row to the south wall: in the far half the ball goes past you. The easiest way: face north, at the higher tick, and step sideways with a two-finger swipe left or right, or Shift with the left or right arrow on a computer. A hit gives a chime, and the ball goes back north, bounces off the north wall and comes again, a little faster each time. A miss sounds a buzz and costs a life, and a new ball comes from the north wall a moment later; lose all three lives and the try is over. A double tap, or Enter on a computer, tells you your hits, your lives, and the clock.",
  push: "In today's Push the Crate, a crate calls with the day's item sound, at least three steps from you, and its home calls with a shimmering sound, at least five steps from the crate. Walk into the crate to push it one square the way you stepped, diagonals included. It will not go past the edge of the room: then it knocks, and you stay where you are. Get behind it, facing the way you want it to go, and push it onto its home: a new crate and home are then laid out. If a crate is stuck, a tap with two fingers, or the spacebar, puts it somewhere new. Nothing in the room can hurt you, and only the clock can end the try. A double tap, or Enter on a computer, tells you how many crates are home, and the clock.",
  redlight: "In today's Red Light, Green Light, a goal calls with a shimmering sound at least twelve steps away, and music plays: Ode to Joy on a music box. Walk only while the music plays. When it stops, the light is red: stand still until it starts again. Turning is not a step, so you may turn on red. A step taken on red, after a third of a second's grace, costs a life, of three; lose all three and the try is over. The music plays for two to five seconds at a time, and each silence lasts one and a half to four. Walk onto the goal and a new one calls from somewhere else, and the music's turns get a little shorter. A double tap, or Enter on a computer, tells you the round, whether the light is green or red, your lives and the clock.",
  reflex: "In today's Reflex you stand still in the middle of the room, with north always straight ahead. A short sound comes from ahead, behind, your left or your right. Swipe toward it as fast as you can: up for ahead, down for behind, left or right for that side; on a computer, the arrow keys. The right swipe gives a chime, and the next sound comes a second later. You have a second and a half to answer the first, and a little less with every right answer, down to half a second. The wrong swipe, or none in time, sounds a buzz and costs a life; lose all three and the try is over. Between sounds a swipe does nothing. A double tap, or Enter on a computer, tells you how many you have answered, your lives, and the clock.",
  relay: "In today's Checkpoints, one checkpoint calls at a time, with the day's item sound, somewhere in the room. Reach it before its own countdown runs out: step onto it, a chime sounds, and the next one calls from somewhere new. Each checkpoint gives you thirty seconds. The last three seconds of each countdown beep. Miss one, and the try is over. A double tap, or Enter on a computer, tells you how many you have reached, the seconds left to reach this one, and how many are left to reach.",
  rescue: "In today's Rescue, lost friends call for help one at a time, each with the day's item sound. Step onto a friend and it follows you, a step behind and more quietly. While a friend follows you, home, in the middle of the room, calls with a soft shimmering sound: lead the friend there, and once it is within about a step and a half of home it is safe, and the next friend calls from somewhere else. Get more than eight steps ahead of a friend and it is left behind: it stops and calls for help again where it is, and you must go back for it. Nothing ends the try early but the clock. A double tap, or Enter on a computer, tells you how many you have rescued, whether one is following you, and how many are left.",
  rhythm: "In today's Rhythm a drum beats steadily, once a second at first, and you tap along. Tap with two fingers, or press the spacebar on a computer, on every beat, just as you hear it: within about a sixth of a second of the beat, before or after. Every eight beats the drum quickens a little, up to more than two and a half beats a second. A beat with no tap, or a tap off the beat, is a miss, with the empty click; five misses end the try. There is nothing to walk to. A double tap, or Enter on a computer, tells you how many beats you have hit and missed, and the clock.",
  rival: "In today's Race a rival, the day's items appear one at a time, each calling with the day's item sound, and a rival hunts them too. You hear the rival by its deep, throbbing growl. It starts in a far corner of the room and walks straight for whichever item is nearest it, a little under one step a second, and a little faster with every one it takes. Step onto an item before the rival reaches it and it is yours; when the rival takes one, you hear the day's collecting sound, softer, from where it was. Either way the next one appears somewhere else. The try ends when all the day's items are gone, and you win it if you have taken more than the rival; if the clock runs out first, you win if you are ahead. A double tap, or Enter on a computer, tells you how many you have and how many the rival has.",
  seek: "In today's Silent Search, the day's items hide one at a time somewhere in the room, and make no sound at all until you ping. Tap with two fingers, or press the spacebar on a computer, to send a ping: the hidden one answers once with the day's item sound, from where it is, and the farther away it is, the longer the pause before it answers. Remember where you heard it, turn toward it and walk there; step onto it to collect it, and the next one hides somewhere else. Pings never run out, but each needs three seconds to recharge: a ping sent sooner only clicks. Nothing ends the try early but the clock. A double tap, or Enter on a computer, tells you how many you have found and how many are left to find.",
  silent: "In today's Silent Escape, each room has a way out, a Morse signal calling from at least ten steps away, and creatures that listen, asleep: two in the first room, and one more in each room after. A sleeping creature breathes, and faces one way: it sounds clearer from in front of it and quieter from beside or behind. Take a step within about three steps in front of one and it wakes; walking into one wakes it too. Standing still never does. Beside and behind are safe, so go round. A woken creature growls first, which is your warning, then charges at you, its footsteps running, for up to ten seconds, and falls asleep again where it stops, facing away from you. A creature that reaches you while it charges costs a life, of three, and goes to sleep somewhere else; lose all three and the try is over. Walk onto the way out and the next room begins, laid out afresh. A double tap, or Enter on a computer, tells you the room and the clock.",
  smash: "In today's Smash and Grab, each of the day's items is locked in a glass case, one case at a time, somewhere in the room, and the day's item sound is never heard. The case hums with a crystal hum where it stands, and within fifteen steps it also knocks, faster and louder the closer you are. When you stand in one of the eight squares round it, a clear chime rings once: now tap with two fingers, or press the spacebar on a computer, to smash it. Walking onto a case does nothing. The glass breaks, the item is yours at once, with the day's collecting sound, and the next case hums somewhere else. Broken glass is left on the floor round where the case stood and crunches underfoot, but nothing in the room is listening. Nothing ends the try early but the clock. A double tap, or Enter on a computer, tells you how many you have and how many are left to find.",
  snake: "In today's Snake, the day's items appear one at a time, each calling with the day's item sound, and you grow a tail as you go. The tail follows you through the squares you have just left: it starts two squares long and grows two squares longer with every item you collect. Stepping onto your own tail ends the try, so never step straight back, and plan a path that does not cross where you have just been. After every step, a piece of tail in a square right next to you, north, east, south or west, hisses from its side. Turning where you stand is always safe. A double tap, or Enter on a computer, tells you how many you have and how long your tail is.",
  sneak: "In today's Sneak, a guard sleeps in the middle of the room, about a step from where you start, and the day's items lie about the room round it, one at a time: walk onto one to take it, and the next appears. Asleep, the guard's deep, throbbing growl is soft. Every step you take within five steps of it makes noise, more the nearer you are; the noise dies away as you keep still or move off. Make too much and it wakes, its growl turns loud, and it hunts you for ten seconds, then falls asleep again where it stands. Walking into the sleeping guard wakes it at once, but does not hurt you. While it is awake, its touch costs a life, of three; lose all three and the try is over. A double tap, or Enter on a computer, tells you how many you have taken, whether the guard is asleep, stirring or awake, your lives and the clock.",
  sonar: "In today's Sonar Maze, the room is a maze of walls, and its way out makes no sound until you ping. Tap with two fingers, or press the spacebar, to ping: the walls within four steps of you answer with soft ticks from where they stand, the nearest first, and then the way out answers once from wherever it is. You can ping again after a second and a half, as often as you like. Walking into a wall gives the wall knock, and you stay where you are. Walk onto the way out, at least eight steps from where you begin, and a new maze is laid. Nothing in the room can hurt you, and only the clock can end the try. A double tap, or Enter on a computer, tells you the maze and the clock.",
  song: "In today's Rebuild the Song, a tune has been cut into three pieces, hidden about the room. A piece makes no steady sound: every four seconds or so it plays its own few notes on a music box, from where it hides, then falls silent. Walk toward the notes and onto the piece to take it. Find all three, in any order, and the whole tune plays; then a new tune is cut into three and hidden, in a new layout. Nothing in the room can hurt you, and only the clock can end the try. A double tap, or Enter on a computer, tells you how many pieces you have found, how many are left of this song, the level, which is the song's number, and the clock.",
  steps: "In today's Step Limit, the day's items appear one at a time, each calling with the day's item sound, never more than about twelve steps from you, but you have only so many steps. You start with sixty, and each item you collect gives you fifteen more. Every step counts, forward, back or to the side, and running spends one for every square; turning where you stand is free, so turn until the item is straight ahead before you walk. Once you are down to your last five steps, every step beeps. Run out and the try is over, though a last step that lands on an item still collects it, and the steps it brings. A double tap, or Enter on a computer, tells you how many you have and the steps you have left.",
  stones: "In today's Stepping Stones, you stand on the south bank of a river. The path is given three stones at a time: as each crossing begins, its first three stones play once, stone by stone, each a note of the day's item sound; you cannot step until they end. Each note tells you one step: a note in front of you is a step forward, north; a note on your left, a step left, west; a note on your right, a step right, east. So three notes, in front, then left, then right, mean step forward, then left, then right. When you stand on the third stone, the next three play the same way. Step onto them in order: each plays its note as you land. Face north, on the higher tick: swipe up to step north, or swipe left or right with two fingers to step east or west; on a computer, the up arrow, or Shift with the left or right arrow. Any other step is a splash: it costs a life, of three, puts you back where those three stones began, and they play again; lose all three lives and the try is over. A tap with two fingers, or the spacebar, replays the stones of the three that are still to come, each one step from where you stand, twice for each three. Each crossing is a stone longer, from five up to fourteen. A double tap, or Enter, tells you the crossing, the stones passed, your lives, replays and the clock.",
  storm: "In today's Storm Chase, a shelter calls with a shimmering bell, at least ten steps from you, and a storm is coming. Its thunder, from one side, tells you how long you have: it comes nearer, louder and more often as your time runs out. Walk onto the shelter before the storm arrives: you have forty seconds for the first. Reach it and a chime sounds, the voice says the next shelter's number, and the next one calls from somewhere new, with the storm from a new side and three seconds less each time, never under twenty. If the storm arrives before you reach the shelter, it costs a life, of three, and a new shelter calls, with the storm from a new side; lose all three and the try is over. A double tap, or Enter on a computer, tells you the shelter's number, the seconds before the storm, and the clock.",
  survive: "In today's Surviving, two beasts hunt you, each with a hum. They start in corners of the room and come straight for you, one and a half steps a second, and you have no weapon: keep moving and keep away from them. For the first three seconds nothing can reach you. A beast that reaches you costs a life and is thrown back to its corner; lose all three lives and the try is over. A double tap, or Enter on a computer, tells you how many beasts are about, your lives, and the clock.",
  tables: "In today's Turn the Tables, two creatures hunt you, each with a deep, throbbing growl, coming straight at you from the corners, while you collect the day's items one at a time: walk onto one to take it, and the next appears. Twenty seconds in, and twenty seconds after each one is taken or gone, a power appears, with the star's shimmering rising sweep. It waits twelve seconds. Walk onto it and for eight seconds the tables turn: the creatures run from you, and any that you walk into, or that touches you, is brought down. The power's last three seconds beep. When it ends, those brought down come back. Without the power, a creature that reaches you costs a life, of three, and is thrown back to its corner; lose all three and the try is over. A double tap, or Enter on a computer, tells you your items, the creatures brought down, the power left, your lives and the clock.",
  tag: "In today's Tag, three other players are in the room with you, and one of them is it: it has a deep, throbbing growl, and the other two share a sound of their own. Three seconds in, it starts chasing you, a little faster than a step a second, while the other two wander. Every second you are not it counts toward the day's goal. If it gets near enough to touch you, you are tagged: the voice says You are it, and now all three run from you. Chase one down and touch it: the voice says Tagged, that one takes the growl and is it, and two seconds later it comes for you. Being tagged never ends the try. A double tap, or Enter on a computer, tells you whether you are it, how many times you have been tagged, your seconds so far, which it calls points, and the clock.",
  thief: "In today's Catch the Thief, five treasures lie about the room, each with the day's item sound. A thief, with an enemy's sound, comes in from an edge and goes for the nearest treasure, one step a second. When it takes one, the treasure falls silent and a buzz sounds where it lay, and the thief runs for the nearest edge, a little faster. Get to it before it gets out: once it is less than a step from you it is caught, with a chime, and any treasure it held goes back where it was. Three seconds later the thief comes again from an edge, a little faster each time it is caught. If it gets out with a treasure, a buzz sounds and that treasure is gone for good; when all five are gone the try is over. There is no laser. A double tap, or Enter on a computer, tells you your catches, the treasures left, and the clock.",
  tide: "In today's Rising Tide, you start at the middle of the south edge of the room, and the high ground calls from the north edge with a shimmering bell, thirty-two steps ahead. Water rises behind you a row at a time, and you hear its edge following you, the sound of a river. It starts two steps behind you and rises a step every two and a half seconds. Walk north and onto the high ground before it catches you. Reach it and the next tide begins, back at the south edge, with the water a little faster each time, down to a step every eight tenths of a second. There are no treasures on the way: only the water and the high ground. If the water reaches the row you stand in, it costs a life, of three, and that tide starts again from the south edge; lose all three and the try is over. A double tap, or Enter on a computer, tells you the tide, how many steps behind you the water is, and the clock.",
  whack: "In today's Whack-a-Mole, the day's items pop up near you, one every second and a half, between one and a half and five steps away, with at most three up at once. Each calls with the day's item sound while it is up. Turn toward it and step onto it to catch it, with the day's collecting sound, before it hides again. The first stays up for six seconds, and each one after a little less, but never less than three seconds. One that hides simply falls silent and counts as missed, but misses never end the try: only the clock does. A double tap, or Enter on a computer, tells you how many you have caught and missed, and how many are left.",
};

// (8.9.7, Russell, 9 December 2026: "so that each player can come prepared".) How you move in the day's
// task, said on the challenge's screen before the try, and on the Daily Challenge page. A mission never
// turns: each swipe is one step that way. Most modes turn with you.
const TURN_WORDS = 'This mode turns with you. Flick left or right for a quick turn of thirty degrees, or slide left '
  + 'or right and keep your finger down to keep turning, and lift to stop. Swipe up to take one step the way you '
  + 'are facing, and down to take one step straight back; slide up and hold to run. A soft tick marks east, south '
  + 'and west as you turn, and a higher tick marks north. On a computer, the left and right arrows turn you and '
  + 'the up and down arrows step.';
const MODE_MOVES = {
  // (9.1.15, audit) Ultimate's worlds have had roads and caves since 9.0.0, and the compass; it was given
  // only the general turning text.
  ultimate: 'World Survival turns with you as you walk: flick left or right for a turn of thirty degrees, or slide and '
    + 'hold to keep turning; swipe up to step the way you face and down to step back, and slide up and hold to run. '
    + 'On a road you drive and north stays ahead: slide up and hold to accelerate, swipe down to brake, and swipe '
    + 'left or right to change lanes. In a cave you drive and turn, as in Volcanic Caves: lift the accelerating '
    + 'finger before you flick to turn. Hold a finger still on the screen for about a second to turn the compass on '
    + 'or off, and tap with two fingers to shoot. On a computer, the arrows turn, step and drive, the spacebar '
    + 'shoots, and C turns the compass on or off.',
  drive: 'Driving does not turn: north is always straight ahead. Slide a finger up and keep it down to '
    + 'accelerate, and lift it to coast. Swipe down to brake. Lift your finger and swipe left or right to change '
    + 'lanes. On a computer, hold the up arrow to accelerate, press the down arrow to brake, and the left and '
    + 'right arrows to change lanes.',
  volcanic: 'Volcanic Caves turns with you as you drive. Slide a finger up and keep it down to accelerate, and '
    + 'swipe down to brake. To turn, lift the accelerating finger first, then flick left or right for a turn of '
    + 'thirty degrees, or slide and hold to keep turning. On a computer, hold the up arrow to accelerate, the left '
    + 'and right arrows turn you, and the down arrow brakes.',
  ship: TURN_WORDS + ' Walk onto the stairs to change decks. At the wheel, on the upper deck, flick left or right to steer, or press '
    + 'the left or right arrow on a computer.',
  chaos: 'Chaos mixes both ways of moving. Its walking levels turn with you: flick left or right for a turn of '
    + 'thirty degrees, or slide and hold to keep turning, then swipe up to step the way you face and down to step '
    + 'back. Its roads do not turn: north stays ahead, slide up and hold to accelerate, swipe down to brake, and '
    + 'swipe left or right to change lanes. On a computer, the arrow keys do the same.',
};
const MISSION_MOVES = 'In a mission you never turn: north is always straight ahead of you. Swipe up to take one '
  + 'step forward, north, and down to take one step back, south. Swipe left or right to take one step to that side, '
  + 'west or east: a step sideways, not a turn, so you keep facing north. To face something, step left or right '
  + 'until it is centred between your ears, straight ahead of you or straight behind you, then step forward or back '
  + 'to it. You take or touch something only by stepping forward or back onto it; a step to the side never does. '
  + 'On a computer, the arrow keys do the same, one step each.';
// (9.1.0, Russell, 11 December 2026) Events turn with you on the website now, and so does a
// Daily Challenge mission, from the challenge of 12 December 2026 (so the day already being played
// stays as it began). Reflex and Dance keep north ahead: their swipes are answers, not steps. A
// mission that turns has 15 percent more time on its clock, as events do (not one where lasting
// until the clock ends is the task).
export const MISSION_TURN_DAY = '2026-12-12';
const OWN_MOVES_DAY = '2026-12-12';     // (9.1.15) the turning days: older Reflex days kept their words
export const MISSION_FIXED = ['reflex', 'dance', 'count'];     // (9.1.16: Count the chimes too: it counts rows north)
// (9.1.5, Russell, 14 December 2026: the 15 percent is gone from events, and from the Daily Challenge "for
// today's and future challenges".) A mission's clock and medal times are its own again, turning or not. (It had
// reached no finished day: 12 and 14 December were mode tasks, and on the 13th lasting to the clock's end was
// the task.) The number stays, at 1, for the tests that read it.
export const MISSION_TURN_TIME = 1.0;
export function missionTurns(ch) {
  if (!ch || ch.kind !== 'mission') return true;
  return ch.day >= MISSION_TURN_DAY && !MISSION_FIXED.includes(ch.mission);
}
const MISSION_TURN_MOVES = 'A mission turns with you, as the walking modes do. Flick left or right for a quick turn of '
  + 'thirty degrees, or slide left or right and keep your finger down to keep turning, and lift to stop. Swipe up to '
  + 'take one step the way you are facing and down to take one step straight back; slide up and hold to run. To step '
  + 'to the side without turning, swipe left or right with two fingers. Everything in the room sits in a square one '
  + 'step across, so a step takes you to the next square nearest the way you face, diagonals included, and any step '
  + 'onto something takes or touches it. A soft tick marks east, south and west as you turn, and a higher tick marks '
  + 'north. On a computer, the left and right arrows turn you, the up and down arrows step, and Shift with the left '
  + 'or right arrow steps to the side.';
// (9.1.15, audit) Missions with moves of their own: Reflex and Dance answer with swipes and never walk; Rhythm
// needs only the tap. (They were given the walking text.)
const MISSION_OWN_MOVES = {
  dance: "Dance Steps does not turn, and you do not walk: you stand still with north always straight ahead. Your swipes are the dance steps, not steps across the room: swipe up for a step ahead, down for a step behind, and left or right for a step to that side. On a computer, the up, down, left and right arrows do the same. While the caller plays, a swipe does nothing.",
  reflex: "Reflex does not turn, and you do not walk: you stand in the middle of the room with north always straight ahead. Your swipes are answers, not steps: swipe up for a sound ahead, down for a sound behind, and left or right for a sound on that side. On a computer, the up, down, left and right arrows do the same. Between sounds a swipe does nothing.",
  rhythm: "In Rhythm you need not move at all: stand where you start and keep the beat with a tap with two fingers, or the spacebar on a computer. Nothing in the room needs reaching. The mission still turns with you if you swipe, as every mission does: flick left or right to turn, swipe up or down to step, and swipe left or right with two fingers to step to the side; on a computer, the arrow keys, and Shift with the left or right arrow. None of that helps or harms you here.",
};
export function movesFor(ch) {
  if (ch.kind === 'mission' && MISSION_OWN_MOVES[ch.mission] && ch.day >= OWN_MOVES_DAY) return MISSION_OWN_MOVES[ch.mission];
  if (ch.kind === 'mission' && missionTurns(ch)) return MISSION_TURN_MOVES;
  if (ch.kind === 'mission') {
    if (ch.mission === 'reflex') return MISSION_MOVES + ' In Reflex itself you stand still, and the swipes answer the sounds: see About the mission.';
    return MISSION_MOVES;
  }
  const words = MODE_MOVES[ch.key] || TURN_WORDS;
  // (9.1.15, audit) A task that needs the laser says how to fire it.
  return SHOOTING_TASKS.includes(ch.key) ? words + SHOOT_WORDS : words + (ATTACK_WORDS[ch.key] || '');
}
const SHOOTING_TASKS = ['battle', 'toymemory', 'wizard', 'drive', 'tower', 'island', 'cursed', 'chaos'];     // (9.1.48: the last two)
// (9.1.48) What the same tap does where there is nothing to shoot, or not only.
const ATTACK_WORDS = {
  abyss: ' Beside a glass case and facing it, tap with two fingers to smash it, or press the spacebar on a computer.',
  ship: ' Beside the damage, with the right supply in your hands, tap with two fingers three times to repair it, or press the spacebar on a computer.',
  park: ' At the duck stand, tap with two fingers to shoot, or press the spacebar on a computer.',
};
const SHOOT_WORDS = ' Tap with two fingers to shoot, or press the spacebar on a computer.';

// (8.9.7) A note from the developer on a day, shown with that day's challenge on its screen and on the
// Daily Challenge page.
export const DAY_NOTES = {
  '2026-12-09': 'A note from the developer: today\'s challenge has been changed. When the developer tested it, '
    + 'the Hunt ended as soon as three beasts were down, after only a few seconds, though the task was to last '
    + 'until the clock ends, and its description did not make clear how it was meant to work. Now one beast hunts '
    + 'you at a time, each a little faster than the last, with ammo boxes to collect, until the clock runs out at '
    + 'one minute and thirty seconds. Every try, medal and leaderboard score from before the change has been '
    + 'cleared, so everyone has fresh tries today.',
  // (9.1.11) The day began with the No Report twist; twists are gone, and the day began again.
  '2026-12-15': 'A note from the developer: today\'s challenge has been changed. It began with a twist, No Report, '
    + 'which made the double tap report and the clock key silent. The developer found that twist invalid, and twists '
    + 'have been removed from the Daily Challenge altogether: from now on a day is its task, its clock and its medals, '
    + 'and nothing more. Every try, medal and leaderboard score from before the change has been cleared, so everyone '
    + 'has fresh tries today.',
  // (9.1.14) Lure had no creatures; the day began again with them.
  '2026-12-16': 'A note from the developer: today\'s challenge has been changed. The Lure mission had no creatures '
    + 'in it, only the stones and the gems, so there was nothing to lure. Now three creatures that listen rest among '
    + 'the gems: throw stones to draw them away, and a creature that reaches you costs a life, of three. Every try, '
    + 'medal and leaderboard score from before the change has been cleared, so everyone has fresh tries today. '
    + 'Later in the morning the developer found the day\'s times invalid, and changed them: you now have five minutes '
    + 'to collect all ten gems, and gold is all ten within three minutes without losing a life; silver, within three '
    + 'minutes with a life lost. The tries, medals and leaderboard were cleared again, so everyone has fresh tries.',
  // (9.1.23) Stepping Stones played its whole path at once; it now gives three stones at a time.
  '2026-12-17': 'A note from the developer: today\'s challenge has been changed. Stepping Stones played each whole '
    + 'path at once, up to nine stones, which was too many to remember. Now the path is given three stones at a time: '
    + 'step onto those three, and the next three play. A wrong step costs a life and puts you back where those three '
    + 'began, not on the bank, and each three has its own two replays. Every try, medal and leaderboard score from '
    + 'before the change has been cleared, so everyone has fresh tries today. Shortly after, the developer found how '
    + 'the notes were heard still wrong, and changed it: each note now tells you one step, from where you stand. A '
    + 'note in front of you is a step forward, a note on your left a step left, and a note on your right a step right. '
    + 'The tries, medals and leaderboard were cleared again, so everyone has fresh tries.',
  // (10.0.3) A shelter in front of you could be stepped past.
  '2026-12-22': 'A note from the developer: today\'s challenge has been fixed. In Storm Chase, a shelter right in front '
    + 'of you was sometimes stepped past without counting. Now a step forward at a shelter always reaches it. Every try, '
    + 'medal and leaderboard score from before the fix has been cleared, so everyone has fresh tries today. Later in the '
    + 'day the developer found the storm too fast: the time for each shelter fell to twelve seconds, which was next to '
    + 'impossible. Now it never falls under twenty. The tries, medals and leaderboard were cleared again, so everyone '
    + 'has fresh tries.',
  '2026-12-24': 'A note from the developer: today\'s challenge has been fixed. In Whack-a-Mole the snowflakes hid again after '
    + 'three seconds or less, which was too little time to reach them. Now the first stays up for six seconds, and none ever '
    + 'stays up for less than three. Every try, medal and leaderboard score from before the fix has been cleared, so everyone '
    + 'has fresh tries today.',
  '2026-12-29': 'A note from the developer: today\'s challenge has been changed. Catch the Runaways asked for seven gems, which was '
    + 'too many. Now there are four to catch, and the clock and the medal times are the same as before. Every try, medal and '
    + 'leaderboard score from before the change has been cleared, so everyone has fresh tries today.',
};

// (9.1.15) A target's seconds at a good pace, by mission (the clock is two and a half times the day's total).
// Missions where you carry something back (Defuse, Rescue, Carry and Deliver) have the most; Cover the ground
// counts each square.
const CLOCK_DAY = '2026-12-17';
// (9.1.17, Russell, 16 December 2026: "Today's daily challenge time limits are invalid ... the gold medal should be
// adjusted to three minutes, and then the time you get to collect all 10 gems is five minutes. If you could do it in
// three minutes, you get gold, but you can't lose a life".) A Lure day, scaled to its gems (he chose "every Lure
// day, scaled"): thirty seconds a gem on the clock, and the target eighteen seconds a gem. Gold: every gem within
// the target with no life lost; silver: within the target with a life lost (his choice); bronze: before the clock
// runs out. From 16 December, which started afresh.
const LURE_CLOCK_EACH = 30;
const LURE_TARGET_EACH = 18;
const LURE_TIMES = (mission, day) => mission === 'lure' && day >= '2026-12-16';
const NO_HEART = ['relay', 'memory', 'odd', 'memories', 'lamps', 'order', 'decoys'];
const TARGET_SECONDS_ANY = 8;
const TARGET_SECONDS = {
  collect: 8, catch: 8, fishing: 8, whack: 6, smash: 10, snake: 8, steps: 10, rival: 8, lure: 10, tables: 10,
  sneak: 10, seek: 10, echo: 10, detector: 16, relay: 8, deliver: 14, rescue: 14, bomb: 14, herd: 16, cover: 0.8,
};
// Tag: seconds a point (one point a second at best); Hold the Spot: seconds for each second held.
const OWN_SECONDS = { tag: 1.6, hold: 1.8 };
function clockFor(goodPace) { return Math.min(420, Math.max(120, 30 * Math.ceil((goodPace * 2.5) / 30))); }

// (11.6.1, Russell, 29 December 2026: "In today's challenge, decrease the catch the runaways count to four".) A day whose number of
// targets is set by hand. Its clock and its medal times stay as the number drawn gave them; no other day changes.
const DAY_TOTALS = { '2026-12-29': 4 };

const THEME_PLURALS = { pumpkin: 'pumpkins', bell: 'bells', gem: 'gems', star: 'stars', snowflake: 'snowflakes', heart: 'hearts' };

// (11.8.0, Russell, 29 December 2026: "for missions, it always uses the default cathedral sound"; he chose "one background a day with
// the echoes matching it, so not the random option".) Each mission day has one of the events' backgrounds, the same for everyone,
// and the event room that rings as that place does: the same pairs as World Survival's safe zones (js/modes/ultimate.js
// BACKGROUND_ROOMS), with no echo in the open air. `calm`: steady, with no music, voices, drips, ticks or bangs in it. A
// mission that is won by careful listening (CAREFUL) has only those, and none has a background that sounds like its own danger.
const calm = true;
export const DAILY_PLACES = [
  { amb: 'cathedral', room: 'cathedral', calm }, { amb: 'evt_amb_cathedral', room: 'cathedral', calm },
  { amb: 'evt_amb_cathedral_organ', room: 'cathedral' }, { amb: 'evt_amb_organ', room: 'cathedral' },
  { amb: 'evt_amb_dark_choir', room: 'cathedral' }, { amb: 'evt_amb_ghost_choir', room: 'cathedral' },
  { amb: 'evt_amb_cave_drips', room: 'cathedral' }, { amb: 'evt_amb_ice_cave', room: 'cathedral' }, { amb: 'evt_amb_water_drip', room: 'cathedral' },
  { amb: 'evt_amb_lava', room: 'cathedral', calm }, { amb: 'evt_amb_train_station', room: 'cathedral' },
  { amb: 'evt_amb_haunted_house', room: 'hall' }, { amb: 'evt_amb_haunted_space', room: 'hall' }, { amb: 'evt_amb_space', room: 'hall', calm },
  { amb: 'evt_amb_industrial', room: 'hall' },
  { amb: 'evt_amb_spooky', room: 'battle' }, { amb: 'evt_amb_halloween_strings', room: 'battle' }, { amb: 'evt_amb_witch', room: 'battle' },
  { amb: 'evt_amb_spaceship', room: 'battle', calm }, { amb: 'evt_amb_underwater', room: 'battle', calm },
  { amb: 'evt_amb_library', room: 'tower' }, { amb: 'evt_amb_clock', room: 'tower' }, { amb: 'evt_amb_ship_creak', room: 'tower' },
  { amb: 'evt_amb_fireplace', room: 'tower' }, { amb: 'evt_amb_kitchen', room: 'tower' }, { amb: 'evt_amb_restaurant_kitchen', room: 'tower' },
  { amb: 'evt_amb_sizzling_oil', room: 'tower' }, { amb: 'evt_amb_cafe', room: 'tower' }, { amb: 'evt_amb_fast_food', room: 'tower' },
  { amb: 'evt_amb_tavern', room: 'tower' },
  { amb: 'night', room: 'open', calm }, { amb: 'evt_amb_blizzard', room: 'open', calm }, { amb: 'evt_amb_cicadas', room: 'open', calm },
  { amb: 'evt_amb_crickets', room: 'open', calm }, { amb: 'evt_amb_desert', room: 'open', calm }, { amb: 'evt_amb_forest_night', room: 'open', calm },
  { amb: 'evt_amb_howling_wind', room: 'open', calm }, { amb: 'evt_amb_ocean_night', room: 'open', calm }, { amb: 'evt_amb_rain', room: 'open', calm },
  { amb: 'evt_amb_river', room: 'open', calm }, { amb: 'evt_amb_waterfall', room: 'open', calm }, { amb: 'evt_amb_wind_trees', room: 'open', calm },
  { amb: 'evt_amb_winter_wind', room: 'open', calm },
  { amb: 'evt_amb_bees', room: 'open' }, { amb: 'evt_amb_campfire', room: 'open' }, { amb: 'evt_amb_city_night', room: 'open' },
  { amb: 'evt_amb_fireworks', room: 'open' }, { amb: 'evt_amb_graveyard', room: 'open' }, { amb: 'evt_amb_jungle', room: 'open' },
  { amb: 'evt_amb_market', room: 'open' }, { amb: 'evt_amb_marsh_frogs', room: 'open' }, { amb: 'evt_amb_medieval_village', room: 'open' },
  { amb: 'evt_amb_morning_birds', room: 'open' }, { amb: 'evt_amb_spring_birds', room: 'open' }, { amb: 'evt_amb_storm', room: 'open' },
  { amb: 'evt_amb_summer', room: 'open' },
];
// Notes and tunes to know again, a beat to keep, a false one to tell from a real one, or something soft to find.
export const CAREFUL = ['memory', 'pairs', 'memories', 'echo', 'song', 'order', 'code', 'stones', 'count', 'dance', 'courier', 'odd', 'lamps', 'mirror',
  'rhythm', 'march', 'chairs', 'decoys', 'sneak', 'silent', 'lure', 'sonar', 'detector', 'seek', 'map', 'mines', 'redlight', 'reflex'];
// The missions whose own danger a background could be taken for: thunder, falling things, a fuse, cars, rising water.
export const PLACE_CLASHES = {
  storm: ['evt_amb_storm', 'evt_amb_fireworks'], dodge: ['evt_amb_fireworks', 'evt_amb_storm'], bomb: ['evt_amb_clock', 'evt_amb_fireworks'],
  crossing: ['evt_amb_city_night'], tide: ['evt_amb_river', 'evt_amb_waterfall', 'evt_amb_ocean_night', 'evt_amb_rain', 'evt_amb_storm', 'evt_amb_underwater'],
};
// (Drawn from a sequence of its own, so nothing else in the day's challenge is moved by it.)
export function placeFor(day, mission) {
  const list = DAILY_PLACES.filter((p) => (p.calm || !CAREFUL.includes(mission)) && !(PLACE_CLASHES[mission] || []).includes(p.amb));
  return list[Math.floor(seeded(`endless-labyrinth-daily-place|${day}`)() * list.length)];
}

// The day's mission, as an event the engine can run (checked as every event is). Null if the
// engine refuses it (the plan then falls back to a mode task).
export function missionEvent(day, mission, rnd) {
  const themes = Object.keys(THEMES);
  let theme = themes[Math.floor(rnd() * themes.length)];
  // (9.1.16) The heartbeat, "heard only from close by", is kept out of missions with a countdown or a pitch
  // puzzle; those days ring the bell instead (no extra draw, so no other day changes; from 17 December).
  if (theme === 'heart' && NO_HEART.includes(mission) && day >= CLOCK_DAY) theme = 'bell';
  // How the day's mission is finished (8.6.3): 'total' items taken, 'levels' of its own done, a goal of
  // its 'own', or, where lasting is the whole challenge, 'last' until the clock ends.
  const levels = LEVEL_GOALS[mission]; const own = OWN_GOALS[mission];
  const goal = levels ? 'levels' : own ? 'own' : FINISHING_MISSIONS.includes(mission) ? 'total' : 'last';
  const finishing = goal !== 'last';
  // Six to twelve targets. (9.1.15, Russell, 16 December 2026: Herding three to five; six to twelve could
  // almost never be penned in time. The same draw, so no other day changes.)
  const draw = goal === 'total' ? rnd() : 0;
  let total = goal === 'total' ? (mission === 'herd' ? 3 + Math.floor(draw * 3) : 6 + Math.floor(draw * 7)) : 0;
  let limit = goal === 'total' ? 150 + 30 * Math.floor(rnd() * 4) : 90 + 30 * Math.floor(rnd() * 3);   // 150 to 240 s; 90 to 150 s
  let n = total;
  if (goal === 'total' && mission === 'rival' && total % 2 === 0) n = total += 1;      // an odd number: no draw
  if (goal === 'levels') {
    n = levels[0] + Math.floor(rnd() * (levels[1] - levels[0] + 1));
    limit = Math.min(360, Math.max(120, 30 * Math.ceil((n * levels[2] * 2.5) / 30)));
  }
  if (goal === 'own') { n = own[0] + 5 * Math.floor(rnd() * (Math.floor((own[1] - own[0]) / 5) + 1)); limit = own[2]; }
  // (9.1.15, Russell, 16 December 2026: the clock "grows with the number".) The clock was drawn apart from the
  // number of targets, so one day gave thirteen seconds a bomb carried home and another thirty-four. Now it is
  // the day's number times the mission's seconds a target (TARGET_SECONDS), two and a half times over, in
  // half minutes, from two minutes to seven; silver and gold are still sixty and forty-five percent of it. The
  // old draw is still made above, so no other day changes. Tag and Hold the Spot grow with their number too.
  // (From 17 December 2026, so the day being played, and every day already played, keeps its clock.)
  if (goal === 'total' && day >= CLOCK_DAY) limit = clockFor((mission === 'cover' ? n * COVER_SQUARES_EACH : n) * (TARGET_SECONDS[mission] || TARGET_SECONDS_ANY));
  if (LURE_TIMES(mission, day)) limit = n * LURE_CLOCK_EACH;
  if (goal === 'own' && OWN_SECONDS[mission] && day >= CLOCK_DAY) limit = Math.max(own[2], clockFor(n * OWN_SECONDS[mission]));
  if (goal === 'total' && DAY_TOTALS[day]) n = total = DAY_TOTALS[day];     // (11.6.1)
  const data = {
    id: `daily-${day}`, name: `Daily Challenge, ${missionTitle(mission)}`, mission,
    start: `${day}T00:00:00Z`, end: `${shiftDay(day, 2)}T00:00:00Z`, time_limit_seconds: limit,
    item: { theme, name: theme, plural: THEME_PLURALS[theme] || theme + 's', total },
  };
  if (goal === 'levels') data.ending = { kind: 'fixed', levels: n, levels_most: n, finish_bonus: 0 };
  // What some missions need that the defaults leave out (the checker says so): creatures, the
  // weapon, walls. A creature's touch costs a life, of three.
  const needs = MISSION_NEEDS[mission];
  // (A plain value, such as a room size, is set as it is; a block of settings is merged.)
  if (needs) for (const [k, v] of Object.entries(needs)) data[k] = v && typeof v === 'object' ? { ...(data[k] || {}), ...v } : v;
  if (day >= PLACES_DAY) {     // (11.8.0)
    const place = placeFor(day, mission);
    data.ambience = place.amb.startsWith('evt_') ? `${place.amb}.ogg` : place.amb;
    data.room = place.room;
  }
  if (NO_ITEMS.includes(mission)) data.item = { ...data.item, at_once: 0 };       // (8.9.7) nothing to collect
  // (9.1.15, audit) Rising tide laid four treasures on the way, worth only points (a day has none), with the
  // day's item sound: something lying about to collect where collecting is not the task.
  if (mission === 'tide') data.tide = { ...(data.tide || {}), treasures: 0 };
  // (8.9.7) Cover the ground never ended by itself: it had no number of squares to cover, so its day
  // could only end by the clock, with no medal. Now it is done at the day's number of squares.
  if (mission === 'cover') data.cover = { ...(data.cover || {}), squares_to_cover: n * COVER_SQUARES_EACH };
  let ev = null; let errors = [];
  try { [ev, errors] = checkEvent(data); } catch (e) { ev = null; errors = [String(e)]; }
  if (!ev || (errors && errors.length)) return null;
  return { ev, theme, total, limit, finishing, goal, n };
}

// ------------------------------------------------------------------ the day's challenge
// The medals in words, from the challenge's own times.
function medalWordsFor(ch) {
  if (ch.kind === 'mission') {
    // (9.1.15, audit) Only the gold rule that applies today: no life lost where something can cost one,
    // otherwise the tighter time (it said both, and left the player to work out which).
    const lives = missionHasLives(ch.ev);
    const whose = ch.mission === 'defend' ? 'without the treasure losing a life' : ch.mission === 'escort' ? 'without your friend losing a life'
      : ch.mission === 'courier' ? 'without losing a customer' : 'without losing a life';
    return ch.finishing
      ? [`Bronze: complete the mission before the clock runs out, ${timeWords(ch.limit)}.`,
        `Silver: complete it within ${timeWords(ch.silver)}.`,
        lives ? `Gold: complete it within ${timeWords(ch.silver)} ${whose}.` : `Gold: complete it within ${timeWords(ch.goldTime)}.`]
      : SLIPS[ch.mission]
        ? ['Bronze: last until the clock ends.', `Silver: last until the clock ends, ${SLIPS[ch.mission].silver}.`,
          `Gold: last until the clock ends, ${SLIPS[ch.mission].gold}.`]
        : ['Bronze: last until the clock ends.', 'Silver: last until the clock ends, losing at most one life.',
          'Gold: last until the clock ends without losing a life.'];
  }
  if (ch.survive) {
    return [`Bronze: survive ${plural(ch.n, 'minute', 'minutes')}.`, 'Silver: survive with at least half your health.',
      'Gold: survive without taking a single hit.'];
  }
  if (ch.afloat) {
    return ['Bronze: make all the repairs before the ship sinks.', 'Silver: make them all without the ship ever getting more than half full of water.',
      'Gold: the same, without hitting any rocks. Being knocked down by a wave does not count against you.'];
  }
  if (!ch.mistake) return ['Bronze: complete the task.', `Silver: complete it within ${timeWords(ch.silver)}.`, `Gold: complete it within ${timeWords(ch.goldTime)}.`];
  return ['Bronze: complete the task.', `Silver: complete it within ${timeWords(ch.silver)}.`,
    `Gold: complete it within ${timeWords(ch.silver)}, without ${ch.mistake}.`];
}

// (9.1.15, Russell, 16 December 2026: on these lasting missions nothing could cost a life, so anyone who lasted
// had gold, and bronze and silver could never be earned. He chose "their own slip counts as a life".) The slip
// each one counts, as js/daily-run.js watches it: one is silver, more is bronze. What still ends the try early
// is the mission's own rule (the fifth missed beat, the second lamp out at once, ...).
export const SLIPS = {
  lamps: { one: 'lamp going out', many: 'lamps going out', silver: 'with at most one lamp going out', gold: 'without a lamp going out' },
  rhythm: { one: 'missed beat', many: 'missed beats', silver: 'with at most one missed beat', gold: 'without missing a beat' },
  thief: { one: 'treasure stolen', many: 'treasures stolen', silver: 'with at most one treasure stolen', gold: 'without a treasure stolen' },
  march: { one: 'step out of time', many: 'steps out of time', silver: 'with at most one step out of time', gold: 'without a step out of time' },
  follow: { one: 'time the guide got away from you', many: 'times the guide got away from you', silver: 'letting the guide get away from you at most once', gold: 'without the guide ever getting away from you' },
  gallery: { one: 'miss or friend shot', many: 'misses and friends shot', silver: 'with at most one target missed or friend shot', gold: 'without missing a target or shooting a friend' },
};

// (9.1.15, Russell: "three lives each") Storm Chase, Rising tide and Musical Chairs: caught by the storm,
// reached by the water or left without a chair costs one of three lives and the round starts again
// (js/daily-run.js DAY_LIVES).
export const DAY_LIVES_MISSIONS = ['storm', 'tide', 'chairs'];

// (9.1.15, audit) Whether something can cost a life in the day's mission, as js/daily-run.js judges it as the
// room begins: creatures (the room's, or the mission's own), or lives of the mission's own. Snake's three are
// never used: a bite ends the try.
export function missionHasLives(ev) {
  if (!ev) return false;
  if (kinds(ev).some((k) => k.count > 0) || hasCreatures(ev)) return true;
  const own = ev[ev.mission] || {};
  if (ev.mission === 'snake' && own.on_bite === 'end_run') return false;
  if (SLIPS[ev.mission] || DAY_LIVES_MISSIONS.includes(ev.mission) || ['memory', 'courier'].includes(ev.mission)) return true;
  return (Number(own.lives) || 0) > 0 || (Number(own.treasure_lives) || 0) > 0 || (Number(own.friend_lives) || 0) > 0;
}

// The day's task.
function baseChallenge(day, attempt = 0) {
  const rnd = seeded(`endless-labyrinth-daily|${day}|${attempt}`);
  const isMission = attempt < 3 ? rnd() < 0.5 : false;     // (after three refused missions, a mode task)
  if (isMission) {
    const list = DAILY_MISSIONS;
    const mission = list[Math.floor(rnd() * list.length)];
    const built = missionEvent(day, mission, rnd);
    if (!built) return baseChallenge(day, attempt + 1);
    const title = missionTitle(mission);
    return {
      day, kind: 'mission', key: 'mission', mission, name: `Mission: ${title}`, title, level: 'Mission',
      theme: built.theme, n: built.n, limit: built.limit, finishing: built.finishing, goal: built.goal, ev: built.ev,
      own: built.goal === 'own' ? OWN_GOALS[mission][3] : null,       // 'held' (seconds in the spot) or 'points',
      silver: built.finishing ? (LURE_TIMES(mission, day) ? built.n * LURE_TARGET_EACH : Math.round(built.limit * 0.6)) : null,
      goldTime: built.finishing ? (LURE_TIMES(mission, day) ? built.n * LURE_TARGET_EACH : Math.round(built.limit * 0.45)) : null,
      bonus: null,       // a mission's bonus is chosen as it starts: a life if it has lives, else time
      seed: `endless-labyrinth-daily-run|${day}`,
    };
  }
  const tasks = MODE_TASKS.filter((x) => !x.from || day >= x.from);
  const t = tasks[Math.floor(rnd() * tasks.length)];
  const [lo, hi] = t.range;
  const n = lo + Math.floor(rnd() * (hi - lo + 1));
  return {
    day, kind: 'mode', key: t.key, name: t.name, title: t.name, level: t.level, task: t.task(n), n,
    survive: !!t.survive, afloat: !!t.afloat, silver: t.survive || t.afloat ? null : t.silver || t.par * n, goldTime: t.gold || (t.goldPar ? t.goldPar * n : null), ownClock: t.clock || null,
    mistake: t.mistake, bonus: t.bonus, seed: `endless-labyrinth-daily-run|${day}`,
  };
}

// (9.1.15, audit) A lasting mission's task says what you face, as the Hunt's does (it said only "Last until the clock ends").
const LASTING_TASKS = {
  boss: (c) => `Last until the clock ends, ${c}, while a great boss stalks you and charges: step aside from each charge, and shoot it while it is tired.`,
  chairs: (c) => `Last until the clock ends, ${c}, reaching a chair each time the music stops, before its time runs out.`,
  dance: (c) => `Last until the clock ends, ${c}, repeating the caller's dance steps, a longer row each round.`,
  defend: (c) => `Last until the clock ends, ${c}, while beasts come from the walls for the treasure in the middle of the room: shoot them before they reach it.`,
  dodge: (c) => `Last until the clock ends, ${c}, while things fall from the sky round you: get away from each falling whistle before it lands.`,
  escort: (c) => `Last until the clock ends, ${c}, leading a friend across the room to its home, and shooting the raiders that come for it.`,
  follow: (c) => `Last until the clock ends, ${c}, keeping within five steps of the guide as it walks the room, a little faster as time goes on.`,
  gallery: (c) => `Last until the clock ends, ${c}, shooting the targets before they get away.`,
  lamps: (c) => `Last until the clock ends, ${c}, keeping the lamps lit as they burn down.`,
  march: (c) => `Last until the clock ends, ${c}, taking one step on every beat of the drum.`,
  pong: (c) => `Last until the clock ends, ${c}, hitting the ball back each time it reaches you, by being in its line.`,
  reflex: (c) => `Last until the clock ends, ${c}, swiping toward each sound as fast as you can.`,
  rhythm: (c) => `Last until the clock ends, ${c}, tapping on every beat of the drum as it quickens.`,
  storm: (c) => `Last until the clock ends, ${c}, reaching each shelter before the storm does.`,
  survive: (c) => `Last until the clock ends, ${c}, while two beasts hunt you, with no weapon to stop them.`,
  thief: (c) => `Last until the clock ends, ${c}, catching the thief before it carries every treasure out of the room.`,
  tide: (c) => `Last until the clock ends, ${c}, outrunning the rising water to the high ground, tide after tide.`,
};

const lower = (t) => t.charAt(0).toLowerCase() + t.slice(1);

function missionTask(ch) {
  const word = THEME_PLURALS[ch.theme] || 'targets';
  // (8.9.7) The Hunt says what lasting means: one beast at a time, without end.
  if (!ch.finishing && ch.mission === 'hunt') return `Last until the clock ends, ${timeWords(ch.limit)}, while one beast at a time hunts you, each a little faster than the last. Bring down as many as you can.`;
  if (!ch.finishing && LASTING_TASKS[ch.mission]) return LASTING_TASKS[ch.mission](timeWords(ch.limit));
  if (!ch.finishing) return `Last until the clock ends: ${timeWords(ch.limit)}.`;
  if (ch.goal === 'levels') return `${LEVEL_GOALS[ch.mission][3](ch.n)} before the clock runs out.`;
  if (ch.goal === 'own') return OWN_GOALS[ch.mission][4](ch.n);
  const own = ITEM_TASKS[ch.mission];
  const n = ch.mission === 'cover' ? ch.n * COVER_SQUARES_EACH : ch.n;
  const what = own ? own(n, word) : '';
  // (A task that ends in a clause of its own takes a comma before the clock.)
  let task = own ? `${what}${/[,;:]/.test(what) ? ',' : ''} before the clock runs out.` : `Complete ${ch.title} before the clock runs out.`;
  if (ITEM_SOUND_MISSIONS.includes(ch.mission) && THEMES[ch.theme]) {
    const one = ch.theme;
    task += ITEM_SOUND_WHO[ch.mission] ? ` ${ITEM_SOUND_WHO[ch.mission]} the ${one}'s sound: ${lower(THEMES[one])}`
      : ` What to listen for: ${lower(THEMES[one])}`;
  }
  return task;
}

// ------------------------------------------------------------------ no twists (9.1.11)
// (8.5.4 to 9.1.10: about one day in three, from 8 December 2026, had a twist, an extra rule: Short Clock,
// No Report or Tight Medals.) (9.1.11, Russell, 15 December 2026: "today's twist, the double tap report being
// silent is invalid. In fact, remove the daily twists from the challenge completely".) There are no twists any
// more, on any day: a day's challenge is its task, its clock and its medal times, and nothing else.

// Everything the Daily Challenge screen shows and the run needs, for one day.
export function challengeFor(day) {
  const ch = baseChallenge(day);
  // (9.1.0 to 9.1.4: a mission that turned had 15 percent more on its clock, and its medal times with it.
  // 9.1.5: its own clock and medal times again; see MISSION_TURN_TIME.)
  // (9.1.11: no twists; see above.)
  if (ch.kind === 'mission') ch.task = missionTask(ch);
  // (9.1.5, Russell, 14 December 2026: the day's Abyss was "confusing": nothing on the screen said that every
  // case has a clock of its own. He chose one clock for the whole challenge, with room: ABYSS_DAILY_CASE seconds
  // for each case to smash, on one clock that nothing adds to. The task says it.
  // Medals as they were: bronze for all the cases in time, silver within the target, gold without a catch.)
  ch.clock = ch.ownClock || null;     // (11.8.0: The Monastery's four minutes)
  if (ch.kind === 'mode' && ch.key === 'abyss' && ch.day >= ABYSS_ONE_CLOCK_DAY) {
    ch.clock = ABYSS_DAILY_CASE * ch.n;
    ch.task = `Smash ${plural(ch.n, 'glass case', 'glass cases')} before the clock runs out. There is one clock for the whole challenge, ${timeWords(ch.clock)}, and nothing adds to it.`;
  }
  ch.medalWords = medalWordsFor(ch);
  ch.moves = movesFor(ch);                       // (8.9.7) how you move, said before the try
  ch.note = DAY_NOTES[day] || '';                // (8.9.7) the developer's note on the day, if any
  ch.missionHelp = ch.kind === 'mission' ? (DAILY_MISSION_HELP[ch.mission] || '') : '';
  return ch;
}

// ------------------------------------------------------------------ streak titles
// (8.5.4, Russell) Shown on Game Stats and the Daily Challenge page, by the longest streak reached,
// and kept once earned.
export const TITLES = [[100, 'Legend'], [30, 'Devoted'], [7, 'Regular']];
export function titleFor(days) { const t = TITLES.find(([n]) => days >= n); return t ? t[1] : ''; }
// The title a streak of exactly this many days has just reached, or ''.
export function titleReached(days) { const t = TITLES.find(([n]) => days === n); return t ? t[1] : ''; }

// The medal a finished try earns: 0 none, 1 bronze, 2 silver, 3 gold.
//   done: the task was completed (or, for a mission to last, the clock ended with you still in it);
//   secs: how long it took; mistakes: how many of the day's mistakes (or lives lost) there were;
//   halfHealth: (Ultimate) you ended with at least half your health; hasLives: (missions) something
//   could cost you a life.
export function medalFor(ch, { done, secs = 0, mistakes = 0, halfHealth = false, hasLives = false, tooFull = false }) {
  if (!done) return 0;
  if (ch.kind === 'mission' && !ch.finishing) return mistakes === 0 ? 3 : mistakes === 1 ? 2 : 1;
  if (ch.survive) return mistakes === 0 ? 3 : halfHealth ? 2 : 1;
  if (ch.afloat) return tooFull ? 1 : mistakes === 0 ? 3 : 2;     // (11.8.0) The Ship
  if (!(secs <= ch.silver)) return 1;
  if (ch.kind === 'mission') return hasLives ? (mistakes === 0 ? 3 : 2) : (secs <= ch.goldTime ? 3 : 2);
  if (!ch.mistake) return secs <= ch.goldTime ? 3 : 2;      // The Edge: a tighter time
  return mistakes === 0 ? 3 : 2;
}

// ------------------------------------------------------------------ results kept on the device
// Kept in the game's own settings (js/storage.js), so they live with the other scores and go into
// Score Backups with them: { days: { 'YYYY-MM-DD': { tries, medal } } }.
// A day's results cleared for every player, once (as js/storage.js resets a board): the day, and the
// moment of the reset. A save whose own mark for that day is older has that day's tries and medal
// cleared, and is marked, so it happens once.
// (8.5.5, Russell, 7 December 2026: the first day's Standard targets changed in 8.5.2, so everyone's
// tries and medals for that day are cleared: three fresh tries under the new targets.)
// (8.9.7, Russell, 9 December 2026: "all scores are void ... all tries are reset as well".) The day's
// Hunt ended once three beasts were down; it now lasts until the clock ends, so the day starts afresh.
// The leaderboard's board for the day is cleared the same way (chat-worker/src/leaderboard.js DAILY_VOIDS).
// (9.1.5, Russell, 14 December 2026: "reset tries".) The day's task is The Abyss, nine glass cases, and The Abyss
// itself changed that morning (9.1.4: everything waits while the report is read, a smash cuts the countdown's
// line off), so the day starts afresh for everyone: its mark is 12 noon Eastern. The day's board is cleared
// the same way (DAILY_VOIDS).
// (9.1.11, Russell, 15 December 2026: "remove the daily twists from the challenge completely and every board gets
// a fresh reset, so everybody gets three tries again".) The day began with the No Report twist, which he found
// invalid; with twists gone the day starts afresh for everyone. Its board is cleared the same way (DAILY_VOIDS).
export const DAY_RESETS = { '2026-12-07': Date.UTC(2026, 11, 8, 4, 40, 0), '2026-12-09': Date.UTC(2026, 11, 9, 11, 58, 0),
  '2026-12-14': Date.UTC(2026, 11, 14, 17, 0, 0), '2026-12-15': Date.UTC(2026, 11, 15, 13, 6, 0),
  '2026-12-16': Date.UTC(2026, 11, 16, 13, 21, 0), '2026-12-17': Date.UTC(2026, 11, 17, 13, 43, 0),
  '2026-12-22': Date.UTC(2026, 11, 22, 22, 56, 0), '2026-12-24': Date.UTC(2026, 11, 24, 19, 43, 0),
  '2026-12-29': Date.UTC(2026, 11, 29, 20, 15, 0) };
// (11.6.1, Russell, 29 December 2026: "decrease the catch the runaways count to four and then reset everything, including tries".) Every try,
// medal and board score of 29 December from before the change is cleared (DAILY_VOIDS too).
// (10.1.1, Russell, 24 December 2026: "Today's challenge is invalid. Reset it".) Whack-a-Mole's items hid after three seconds or less; now
// six at first and never under three. Every try, medal and board score of 24 December from before the fix is cleared (DAILY_VOIDS too).
// (10.0.3, Russell, 22 December 2026: Storm Chase's shelter was sometimes stepped past; "reset all the tries back to
// zero".) Every try, medal and board score of 22 December from before the fix is cleared (DAILY_VOIDS too).
// 10.0.5: the time for a shelter fell to twelve seconds, now never under twenty, and the day starts afresh again.
// (9.1.23, Russell, 17 December 2026: Stepping Stones played its whole path at once, too many stones; it now gives
// three at a time, and "we're gonna have to reset all the tries too".) Every try and medal of 17 December from before
// the change is cleared (DAILY_VOIDS too). 9.1.24: how the notes were heard was still wrong (each now one step
// away, the way to step), and the day starts afresh again.
// (9.1.14, Russell, 16 December 2026: Lure had no creatures; asked whether the day should start afresh, he chose
// "Yes, reset today". 9.1.17: the day's times were invalid, and it starts afresh again.) Every try and medal of 16 December from before the fix is cleared (DAILY_VOIDS too).

// (10.0.22, Russell, 24 December 2026: "Keep titles from now on".) The longest streak is kept in the save (`best`), so the
// title it earned stays when a day is cleared for everyone or leaves the 400 kept. It was counted afresh each time.
function savedBest(d) { const n = Math.floor(Number(d && d.best)); return Number.isFinite(n) && n > 0 ? n : 0; }
function longestRun(all) {
  let best = 0; let run = 0; let prev = null;
  for (const day of Object.keys(all).sort()) {
    const rec = all[day]; const ok = !!(rec && rec.medal > 0);     // (10.0.21: one damaged day in the save threw here and shut the Daily screen, its page, Game Stats and Achievements)
    run = ok ? (prev && shiftDay(prev, 1) === day && run ? run + 1 : 1) : 0;
    best = Math.max(best, run);
    prev = day;
  }
  return best;
}

export function dailyData(settings) {
  let d = settings.daily && typeof settings.daily === 'object' ? settings.daily : {};
  if (!d.days || typeof d.days !== 'object') d = { ...d, days: {} };
  const marks = d.marks && typeof d.marks === 'object' ? d.marks : {};
  const stale = Object.entries(DAY_RESETS).filter(([day, at]) => !((Number(marks[day]) || 0) >= at));
  if (stale.length) {
    // (A fresh object: see countTry.)
    const days = { ...d.days }; const newMarks = { ...marks };
    d = { ...d, best: Math.max(savedBest(d), longestRun(d.days)) };     // (10.0.22: a day cleared for everyone takes no title away)
    for (const [day, at] of stale) { delete days[day]; newMarks[day] = at; }
    d = { ...d, days, marks: newMarks };
  }
  settings.daily = d;
  return d;
}

export function dayResult(settings, day) {
  const r = dailyData(settings).days[day];
  return { tries: Math.max(0, Math.min(MOST_TRIES, Number(r && r.tries) || 0)), medal: Math.max(0, Math.min(3, Number(r && r.medal) || 0)) };
}

// (8.5.3, Russell: gold is the top medal, so a day with gold has no more tries; it also keeps the
// next day's bonus from being won by replaying the same layout.)
// The tries a day allows: three, or more for a streak that reached the day unbroken (counted up to
// the day before, so a streak earns them from the day after it reaches thirty or one hundred).
export function triesAllowed(settings, day) {
  // (9.1.48: only when the day before has a medal. streak() passes over a day without one, which is right for a day still
  // going on, but here it kept the extra tries for one day after the streak was broken.)
  const before = shiftDay(day, -1);
  const run = dayResult(settings, before).medal > 0 ? streak(settings, before) : 0;
  const extra = STREAK_TRIES.find(([n]) => run >= n);
  return extra ? extra[1] : TRIES;
}

export function triesLeft(settings, day) {
  const r = dayResult(settings, day);
  return r.medal === 3 ? 0 : Math.max(0, triesAllowed(settings, day) - r.tries);
}

// A try begins: counted at once, so quitting it still uses it.
export function countTry(settings, day) {
  // (A fresh object each time: js/storage.js takes in another copy's setting whenever this copy's
  // is still the very object it last saw, so a change made in place would be undone on saving.)
  const r = dayResult(settings, day);
  const days = { ...dailyData(settings).days, [day]: { tries: Math.min(MOST_TRIES, r.tries + 1), medal: r.medal } };
  const keep = Object.keys(days).sort().slice(-KEEP_DAYS);
  const best = bestStreak(settings);     // (10.0.22: before the oldest day goes)
  for (const k of Object.keys(days)) if (!keep.includes(k)) delete days[k];
  settings.daily = { ...dailyData(settings), days, best };
}

// A try's medal: the best of the day is kept. Returns whether it beat the day's best.
export function recordMedal(settings, day, medal) {
  const r = dayResult(settings, day);
  const better = medal > r.medal;
  const days = { ...dailyData(settings).days, [day]: { tries: Math.max(1, r.tries), medal: Math.max(r.medal, medal) } };
  settings.daily = { ...dailyData(settings), days, best: Math.max(bestStreak(settings), longestRun(days)) };
  return better;
}

// Days in a row with at least bronze, ending today (or yesterday, if today has none yet).
export function streak(settings, today) {
  const days = dailyData(settings).days;
  let day = (days[today] && days[today].medal > 0) ? today : shiftDay(today, -1);
  let n = 0;
  while (days[day] && days[day].medal > 0) { n += 1; day = shiftDay(day, -1); }
  return n;
}

export function bestStreak(settings) {
  const d = dailyData(settings);
  return Math.max(savedBest(d), longestRun(d.days));
}

// Whether today's challenge has the bonus: gold the day before.
export function hasBonus(settings, today) { return dayResult(settings, shiftDay(today, -1)).medal === 3; }

export function medalCounts(settings) {
  const out = { bronze: 0, silver: 0, gold: 0 };
  for (const r of Object.values(dailyData(settings).days)) if (r && r.medal > 0) out[MEDALS[r.medal]] += 1;
  return out;
}

// (9.1.15) What yesterday's gold gives on the day's mission, for its screen.
export function missionBonusWords(ch) {
  if (SLIPS[ch.mission]) return `your first ${SLIPS[ch.mission].one} forgiven`;
  if (DAY_LIVES_MISSIONS.includes(ch.mission) || ch.mission === 'memory') return 'a fourth life';
  if (ch.mission === 'courier') return 'one more customer allowed to give up';
  if (missionHasLives(ch.ev)) return 'an extra life';
  return ch.finishing ? 'thirty more seconds on the clock' : 'nothing extra';
}
export const BONUS_WORDS = {
  life: 'an extra life', time: 'thirty more seconds on the clock', air: 'thirty more seconds of air on your first dive',
  health: 'twenty-five more health', rocks: 'your first hit on the rocks forgiven',     // (11.8.0) The Ship: it does not cost gold

};
