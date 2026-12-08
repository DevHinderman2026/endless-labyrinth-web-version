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

import { MISSIONS, THEMES, DEFAULTS, checkEvent } from './modes/events/schema.js';
import { NAMES as MORE_NAMES } from './modes/events/more-spec.js';

export const TRIES = 3;
// (8.5.6, Russell, 7 December 2026) A streak earns more tries while it lasts: thirty days in a row
// with a medal, four tries a day; one hundred, five. Miss a day, and it is three again.
export const STREAK_TRIES = [[100, 5], [30, 4]];
export const MOST_TRIES = 5;
export const MEDALS = ['', 'bronze', 'silver', 'gold'];
const KEEP_DAYS = 400;                 // the days of results kept on the device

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
    task: (n) => `Solve ${plural(n, 'music box', 'music boxes')}.`, mistake: 'shooting the wrong enemy', bonus: 'life' },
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
    task: (n) => `Win ${plural(n, 'token', 'tokens')}.`, mistake: 'any mistake at an attraction, the kind that brings the whistle', bonus: 'time' },
  { key: 'cursed', name: 'The Cursed Park', level: 'Hard', range: [8, 15], par: 12,
    task: (n) => `Destroy ${plural(n, 'ride', 'rides')}.`, mistake: 'losing a life', bonus: 'life' },
  { key: 'museum', name: 'The Museum', level: 'Medium', range: [1, 2], par: 160,
    task: (n) => `Free ${plural(n, 'soul', 'souls')}.`, mistake: 'a creature reaching you and knocking you toward a pool', bonus: 'time' },
  { key: 'ultimate', name: 'Ultimate', level: 'Very hard', range: [2, 4], survive: true,
    task: (n) => `Survive ${plural(n, 'minute', 'minutes')}.`, mistake: 'taking any hit', bonus: 'health' },
  { key: 'chaos', name: 'Chaos', level: 'Hardest', range: [4, 6], par: 50,
    task: (n) => `Clear ${plural(n, 'level', 'levels')}.`, mistake: 'losing any health', bonus: 'time' },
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
  silent: [2, 4, 40, (n) => `Escape ${plural(n, 'room', 'rooms')} without waking the creatures`],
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
  count: [4, 6, 15, (n) => `Play ${plural(n, 'round', 'rounds')} of Count the chimes`],
  crossing: [3, 5, 25, (n) => `Cross ${plural(n, 'road', 'roads')}`],
};
export const OWN_GOALS = {
  // Seconds stood in the spot, in all (the engine counts them: mHeld). It moves every twelve seconds.
  hold: [30, 45, 150, 'held', (n) => `Stand in the calling spot for ${timeWords(n)} in all, before the clock runs out. It moves every few seconds.`],
  // Points: one for every second you are not it.
  tag: [40, 60, 150, 'points', (n) => `Score ${words(n)} points before the clock runs out: one for every second you are not it.`],
};
// The item missions whose task has words of its own (the others: "Complete ... before the clock runs out").
const ITEM_TASKS = {
  collect: (n, w) => `Find ${words(n)} ${w}`, sneak: (n, w) => `Take ${words(n)} ${w} from round the sleeping guard`,
  smash: (n, w) => `Smash and grab ${words(n)} ${w}`, echo: (n, w) => `Find ${words(n)} hidden ${w} by their notes`,
  lure: (n, w) => `Collect ${words(n)} ${w}, luring the creatures away`, tables: (n, w) => `Collect ${words(n)} ${w} while the creatures come for you`,
  snake: (n, w) => `Collect ${words(n)} ${w} without stepping on your own tail`, steps: (n, w) => `Collect ${words(n)} ${w} within your step limit`,
  rival: (n, w) => `Take more of the ${words(n)} ${w} than your rival`,
};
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
  hunt: { hazards: { count: 3, lives: 3, behavior: 'hunt', can_be_shot: true }, weapon: { enabled: true, start_shots: 20 } },
  defend: { hazards: { count: 2, lives: 3, can_be_shot: true }, weapon: { enabled: true, start_shots: 20 } },
  sneak: { hazards: { count: 1, lives: 3 } },
  tables: { hazards: { count: 2, lives: 3 } },
  sonar: { walls: { on: true } },
};
// Sorting needs recordings of its own for each kind of item and its bin, which a day's mission
// built by the game does not have: it is the one mission left out.
export const DAILY_MISSIONS = MISSIONS.filter((m) => m !== 'sort');

const THEME_PLURALS = { pumpkin: 'pumpkins', bell: 'bells', gem: 'gems', star: 'stars', snowflake: 'snowflakes', heart: 'hearts' };

// The day's mission, as an event the engine can run (checked as every event is). Null if the
// engine refuses it (the plan then falls back to a mode task).
export function missionEvent(day, mission, rnd) {
  const themes = Object.keys(THEMES);
  const theme = themes[Math.floor(rnd() * themes.length)];
  // How the day's mission is finished (8.6.3): 'total' items taken, 'levels' of its own done, a goal of
  // its 'own', or, where lasting is the whole challenge, 'last' until the clock ends.
  const levels = LEVEL_GOALS[mission]; const own = OWN_GOALS[mission];
  const goal = levels ? 'levels' : own ? 'own' : FINISHING_MISSIONS.includes(mission) ? 'total' : 'last';
  const finishing = goal !== 'last';
  let total = goal === 'total' ? 6 + Math.floor(rnd() * 7) : 0;          // six to twelve targets
  let limit = goal === 'total' ? 150 + 30 * Math.floor(rnd() * 4) : 90 + 30 * Math.floor(rnd() * 3);   // 150 to 240 s; 90 to 150 s
  let n = total;
  if (goal === 'total' && mission === 'rival' && total % 2 === 0) n = total += 1;      // an odd number: no draw
  if (goal === 'levels') {
    n = levels[0] + Math.floor(rnd() * (levels[1] - levels[0] + 1));
    limit = Math.min(360, Math.max(120, 30 * Math.ceil((n * levels[2] * 2.5) / 30)));
  }
  if (goal === 'own') { n = own[0] + 5 * Math.floor(rnd() * (Math.floor((own[1] - own[0]) / 5) + 1)); limit = own[2]; }
  const data = {
    id: `daily-${day}`, name: `Daily Challenge, ${missionTitle(mission)}`, mission,
    start: `${day}T00:00:00Z`, end: `${shiftDay(day, 2)}T00:00:00Z`, time_limit_seconds: limit,
    item: { theme, name: theme, plural: THEME_PLURALS[theme] || theme + 's', total },
  };
  if (goal === 'levels') data.ending = { kind: 'fixed', levels: n, levels_most: n, finish_bonus: 0 };
  // What some missions need that the defaults leave out (the checker says so): creatures, the
  // weapon, walls. A creature's touch costs a life, of three.
  const needs = MISSION_NEEDS[mission];
  if (needs) for (const [k, v] of Object.entries(needs)) data[k] = { ...(data[k] || {}), ...v };
  let ev = null; let errors = [];
  try { [ev, errors] = checkEvent(data); } catch (e) { ev = null; errors = [String(e)]; }
  if (!ev || (errors && errors.length)) return null;
  return { ev, theme, total, limit, finishing, goal, n };
}

// ------------------------------------------------------------------ the day's challenge
// The medals in words, from the challenge's own times (so a twist that changes them is said right).
function medalWordsFor(ch) {
  if (ch.kind === 'mission') {
    return ch.finishing
      ? [`Bronze: complete the mission before the clock runs out, ${timeWords(ch.limit)}.`,
        `Silver: complete it within ${timeWords(ch.silver)}.`,
        `Gold: complete it within ${timeWords(ch.silver)} without losing a life; where nothing can cost you a life, within ${timeWords(ch.goldTime)}.`]
      : ['Bronze: last until the clock ends.', 'Silver: last until the clock ends, losing at most one life.',
        'Gold: last until the clock ends without losing a life.'];
  }
  if (ch.survive) {
    return [`Bronze: survive ${plural(ch.n, 'minute', 'minutes')}.`, 'Silver: survive with at least half your health.',
      'Gold: survive without taking a single hit.'];
  }
  if (!ch.mistake) return ['Bronze: complete the task.', `Silver: complete it within ${timeWords(ch.silver)}.`, `Gold: complete it within ${timeWords(ch.goldTime)}.`];
  return ['Bronze: complete the task.', `Silver: complete it within ${timeWords(ch.silver)}.`,
    `Gold: complete it within ${timeWords(ch.silver)}, without ${ch.mistake}.`];
}

// The day's task, before any twist.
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
      silver: built.finishing ? Math.round(built.limit * 0.6) : null, goldTime: built.finishing ? Math.round(built.limit * 0.45) : null,
      bonus: null,       // a mission's bonus is chosen as it starts: a life if it has lives, else time
      seed: `endless-labyrinth-daily-run|${day}`,
    };
  }
  const t = MODE_TASKS[Math.floor(rnd() * MODE_TASKS.length)];
  const [lo, hi] = t.range;
  const n = lo + Math.floor(rnd() * (hi - lo + 1));
  return {
    day, kind: 'mode', key: t.key, name: t.name, title: t.name, level: t.level, task: t.task(n), n,
    survive: !!t.survive, silver: t.survive ? null : t.par * n, goldTime: t.goldPar ? t.goldPar * n : null,
    mistake: t.mistake, bonus: t.bonus, seed: `endless-labyrinth-daily-run|${day}`,
  };
}

function missionTask(ch) {
  const word = THEME_PLURALS[ch.theme] || 'targets';
  if (!ch.finishing) return `Last until the clock ends: ${timeWords(ch.limit)}.`;
  if (ch.goal === 'levels') return `${LEVEL_GOALS[ch.mission][3](ch.n)} before the clock runs out.`;
  if (ch.goal === 'own') return OWN_GOALS[ch.mission][4](ch.n);
  const own = ITEM_TASKS[ch.mission];
  return own ? `${own(ch.n, word)} before the clock runs out.` : `Complete ${ch.title} before the clock runs out.`;
}

// ------------------------------------------------------------------ the day's twist
// (8.5.4, Russell, 7 December 2026.) About one day in three, from 8 December, a twist: an extra
// rule chosen from those that fit the day's task. Its own random numbers, so the task itself is
// the same with or without it.
export const TWISTS_FROM = '2026-12-08';
export const TWIST_CHANCE = 1 / 3;
export const TWISTS = {
  short: { name: 'Short Clock', words: 'Today\'s twist, Short Clock: a quarter less time on the starting clock.' },
  noreport: { name: 'No Report', words: 'Today\'s twist, No Report: the double tap report, and the clock key, are silent. Keep track yourself.' },
  tight: { name: 'Tight Medals', words: 'Today\'s twist, Tight Medals: silver and gold need a quarter less time.' },
};
// The modes whose run has a clock a twist can shorten (a mission always has one).
export const CLOCK_MODES = ['standard', 'battle', 'drive', 'volcanic', 'tower', 'edge', 'park', 'museum', 'chaos', 'abyss'];

function twistFor(ch) {
  if (ch.day < TWISTS_FROM) return null;
  const rnd = seeded(`endless-labyrinth-daily-twist|${ch.day}`);
  if (rnd() >= TWIST_CHANCE) return null;
  const fits = ['noreport'];
  if (ch.kind === 'mission' || CLOCK_MODES.includes(ch.key)) fits.push('short');
  if (ch.silver) fits.push('tight');
  return fits[Math.floor(rnd() * fits.length)];
}

// Everything the Daily Challenge screen shows and the run needs, for one day.
export function challengeFor(day) {
  const ch = baseChallenge(day);
  ch.twist = twistFor(ch);
  if (ch.twist === 'short' && ch.kind === 'mission') {
    // A mission's clock is the event's own: shortened here, and its medal times with it.
    ch.limit = Math.round(ch.limit * 0.75);
    ch.ev = { ...ch.ev, time_limit_seconds: ch.limit };
    if (ch.finishing) { ch.silver = Math.round(ch.limit * 0.6); ch.goldTime = Math.round(ch.limit * 0.45); }
  }
  if (ch.twist === 'tight') {
    ch.silver = Math.round(ch.silver * 0.75);
    if (ch.goldTime) ch.goldTime = Math.round(ch.goldTime * 0.75);
  }
  if (ch.kind === 'mission') ch.task = missionTask(ch);
  ch.twistWords = ch.twist ? TWISTS[ch.twist].words : '';
  ch.medalWords = medalWordsFor(ch);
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
export function medalFor(ch, { done, secs = 0, mistakes = 0, halfHealth = false, hasLives = false }) {
  if (!done) return 0;
  if (ch.kind === 'mission' && !ch.finishing) return mistakes === 0 ? 3 : mistakes === 1 ? 2 : 1;
  if (ch.survive) return mistakes === 0 ? 3 : halfHealth ? 2 : 1;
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
export const DAY_RESETS = { '2026-12-07': Date.UTC(2026, 11, 8, 4, 40, 0) };

export function dailyData(settings) {
  let d = settings.daily && typeof settings.daily === 'object' ? settings.daily : {};
  if (!d.days || typeof d.days !== 'object') d = { ...d, days: {} };
  const marks = d.marks && typeof d.marks === 'object' ? d.marks : {};
  const stale = Object.entries(DAY_RESETS).filter(([day, at]) => !((Number(marks[day]) || 0) >= at));
  if (stale.length) {
    // (A fresh object: see countTry.)
    const days = { ...d.days }; const newMarks = { ...marks };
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
  const run = streak(settings, shiftDay(day, -1));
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
  for (const k of Object.keys(days)) if (!keep.includes(k)) delete days[k];
  settings.daily = { ...dailyData(settings), days };
}

// A try's medal: the best of the day is kept. Returns whether it beat the day's best.
export function recordMedal(settings, day, medal) {
  const r = dayResult(settings, day);
  const better = medal > r.medal;
  const days = { ...dailyData(settings).days, [day]: { tries: Math.max(1, r.tries), medal: Math.max(r.medal, medal) } };
  settings.daily = { ...dailyData(settings), days };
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
  const days = Object.keys(dailyData(settings).days).sort();
  let best = 0; let run = 0; let prev = null;
  for (const day of days) {
    const ok = dailyData(settings).days[day].medal > 0;
    run = ok ? (prev && shiftDay(prev, 1) === day && run ? run + 1 : 1) : 0;
    best = Math.max(best, run);
    prev = day;
  }
  return best;
}

// Whether today's challenge has the bonus: gold the day before.
export function hasBonus(settings, today) { return dayResult(settings, shiftDay(today, -1)).medal === 3; }

export function medalCounts(settings) {
  const out = { bronze: 0, silver: 0, gold: 0 };
  for (const r of Object.values(dailyData(settings).days)) if (r && r.medal > 0) out[MEDALS[r.medal]] += 1;
  return out;
}

export const BONUS_WORDS = {
  life: 'an extra life', time: 'thirty more seconds on the clock', air: 'thirty more seconds of air on your first dive',
  health: 'twenty-five more health',
};
