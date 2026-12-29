// Endless Labyrinth, Standard and Battle modes: the desktop game's rules, timings
// and sounds (endless_labyrinth.py, version 1.0.1), played with touch gestures.
// Names and numbers follow the desktop code so the two can be compared line by line.

import { clockCalls, spokenTime, timeLeftLine } from './clock.js';     // (10.0.12) one voice for every clock
export const WIZARD_VOICE = 1.3;     // (11.0.2; 11.5.0: in every fight with him) Bella over his lightning, 2.3 decibels louder
import { apartFrom, nearestOf } from './ammo-spacing.js';
import { HELP as BASE_HELP } from './help-data.js';
import { MODES } from './modes/index.js';
import { DailyRun } from './daily-run.js';     // (8.5.0) the Daily Challenge's run
import { mixin as LB_MIXIN, LB_STATE, prefetchResult, welcomeWithCeremony } from './leaderboard-menu.js';     // (8.9.0) the leaderboards
import { RATES } from './speech.js';
import { keyboardDevice, windowsOnly } from './device.js';
import { HIT_REACTIONS, HIT_REACT_LEVEL, HIT_REACT_AFTER } from './modes/ultimate.js';
import { crowdedPark } from './modes/cursedpark.js';     // (8.4.48)
import { CHAOS_CREDIT_BEACON, chaosCreditCoins, creditBeacon, creditCoins, pickChaosCredit } from './modes/chaos-credits.js';     // (9.1.32)
import { BATTLE_CROWD, BATTLE_BEACON_BOOST, AMBIENCE_LEVEL, BACKGROUND_SEND, ROARS, ROAR_AFTER,
  CROWD_QUIETER, ARENA_ROAR_LEVEL, ARENA_CROWD_LEVEL, crowdSend } from './modes/ultimate.js';
import { aliasRecording } from './modes/events/sounds.js';

// ------------------------------------------------------------------ constants
import {
  newTurn, turnQuick, turnStart, turnEnd, turnStop, updateTurn, forwardOf, snapFace, facingWord, walkStep, relTo,
  TICK_LEVEL, CLICK_LEVEL, TURN_SEND,
} from './turning.js';

const FPS = 30;
const BATTLE_AIM_PAN = 0.72;
const BATTLE_SPAWN_PAN = 0.55;      // (the desktop's: enemies ahead or behind only; since web 5.0.0 they come from any side)
const BATTLE_AMMO_CLEARANCE = 14.0;
// 2.0.0 (Russell, by ear): 45 seconds at the start, one fewer each wave, never under 30.
const BATTLE_BREAK_START = 52.0;         // a wave break's length at first (5.0.0: 15 percent longer; was 45)
const BATTLE_BREAK_DECAY = 1.0;
const BATTLE_BREAK_MIN = 25.0;           // and its shortest, in the hardest waves (5.0.0; was 30)
const BATTLE_MAX_PICKUPS = 1;
const BATTLE_PICKUP_BANDS = [[8.0, 16.0], [16.0, 26.0], [26.0, 38.0]];
const BATTLE_BEAT_SWAP = [34.0, 62.0];
const BATTLE_AMB_SWAP = [23.0, 41.0];
const BATTLE_TIME_LIMIT = 80.0;          // 5.0.0 (was 60): turning takes time
const BATTLE_CREDIT_VALUES = [15, 25, 35];   // 5.0.0 (were 10, 15, 20): the 35 is the rarest
const BATTLE_BREAK_CREDITS = [3, 6];     // 5.0.0: credits in one wave break; once taken, no more until the next
const BATTLE_FIRST_WAVE = 6;             // 5.0.0: enemies in the first wave, and never fewer in any
const BATTLE_AT_ONCE_MAX = 4;            // 5.0.0: the most enemies after you at once, ever
const BATTLE_AT_ONCE_EVERY = 3;          // one more at once every this many waves (in chaos: battles)
const BATTLE_CREDIT_WEIGHTS = [55, 30, 15];
const BATTLE_EMERGENCY_DIST = [12.0, 26.0];
const BATTLE_EMERGENCY_MIN_SHOTS = 3;   // the emergency cartridge finishes the wave, never fewer than this
const BATTLE_CREDIT_MIN_DIST = 15.0;
const BATTLE_CREDIT_GAIN = 0.7;
// (6.0.3, Russell) Battle has the arena crowd now, as Ultimate Mode's battle areas
// do, so its cartridge and credit beacons are twice as loud, as they are there
// (BATTLE_BEACON_BOOST), to be heard over it. Held to full loudness up close.
const BATTLE_AMMO_GAIN = 0.55 * BATTLE_BEACON_BOOST;
// (6.1.0, Russell) In Battle Mode and Chaos's battles the crowd's cheer for a kill is a
// little quieter than in Ultimate Mode's battle areas (ROAR_LEVEL, unchanged there).
// (8.2.0, Russell, 27 November 2026: the cheering still a bit too loud.) The whole crowd, its
// cheers and its loop, about 20 percent quieter again in Battle Mode and Chaos's battles
// (BATTLE_CROWD_QUIETER); Ultimate Mode's crowd is unchanged. Only how loud it is played
// changes; the recordings are never touched.
// (8.2.14, Russell: both adjustments now hold in Ultimate Mode's battle areas and Chaos's worlds
// too, so the numbers live with the crowd itself, in modes/ultimate.js.)
const BATTLE_CROWD_QUIETER = CROWD_QUIETER;
const BATTLE_ROAR_LEVEL = ARENA_ROAR_LEVEL;
// The crowd goes wild when a wave begins, with the war horn: three of its roars
// at once, a little apart, and its own loop swelling to WAVE_SURGE times its level
// for a few seconds and easing back. (6.1.0, Russell: the roars as loud as a kill's
// cheer, no louder; they were 0.9.)
const WAVE_ROAR_LEVEL = BATTLE_ROAR_LEVEL;
const WAVE_ROAR_AT = [0.0, 0.3, 0.7];
const WAVE_SURGE = 2.0;
const WAVE_SURGE_RISE = 0.4;
const WAVE_SURGE_HOLD = 3.0;
const WAVE_SURGE_END = 5.0;
const BATTLE_BREAK_COUNTDOWN = 5;
// The arena crowd (web 6.0.0, Russell, 19 November 2026): Ultimate Mode's arena
// crowd in every battle, Battle Mode's and Chaos's, exactly as in Ultimate's battle
// areas: the stadium crowd under the drums and a roar when you shoot an enemy down,
// ringing in the arena's echo (the cheers further into it, as Russell asked of
// Ultimate's). (6.1.0: no groan or gasp when one reaches you; see below.)
// No announcer. Its level against the drone is Ultimate's (there the drone is
// AMBIENCE_LEVEL and the crowd CROWD_LEVEL of that; here the drone is 0.8).
const BATTLE_CROWD_LEVEL = ARENA_CROWD_LEVEL * AMBIENCE_LEVEL;   // (8.2.0: 20 percent quieter)
// (6.1.0, Russell: the stadium crowd must be heard everywhere, never silent.) Its
// recording has a long lull, about eleven seconds where it falls to a third of its
// loudness, and under the drums that was heard as no crowd at all. So the crowd is
// two copies of the recording, the second started half a loop later, each at
// 1/sqrt(2) of the level (together as loud as one): one copy's lull always meets the
// other's full crowd. (The recording itself is never changed.)
const BATTLE_CROWD_COPY = Math.SQRT1_2;
const LAB_DENSITY_CAP = 0.25;            // the most of a labyrinth's cells that may be walls (2.0.0; was 0.35)
// (Web 8.2.16, Russell, 28 November 2026: in Standard Mode and Chaos's labyrinths "levels one to
// 10 can be cleared insanely easily. That's not supposed to happen. In fact each level, like the
// volcano caves, should have a random distance from the player to the exit, not just based on
// size; then also the walls should have random placement as well".) How a labyrinth was laid out
// until now: you always began in its very middle; the exit was any square at least half the
// labyrinth's half width away in a straight line (four squares at level 1, six at level 10), so
// about seven and a half steps off at level 1 and eleven at level 10; and the walls, scattered
// squares placed at random, were a fixed share of the squares that grew with the level, 5 in a
// hundred at level 1 and 14 at level 10, so few that the way to the exit was nearly always clear
// (measured: a wall met once in five levels at level 1). Now, as a cave of Volcanic Caves (the
// numbers here are 8.2.16's; 8.2.17 made them a little harder, see below):
// - you begin on any open square of the labyrinth, not always its middle;
// - the exit is near, middling or far, each as likely as the others at every level (labExitBands),
//   and anywhere within that, measured in steps ON FOOT, the shortest way round the walls (a step
//   at a slant counts as one and four tenths): near 5 to 9, middling 10 to 17, far 18 and more.
//   Middling and far reach further in a bigger labyrinth: middling to 1.3 of its half width where
//   that is over 17, far to 2.6 of it (21 steps at level 1, 31 at level 10, 44 at level 20);
// - how many walls a level has is drawn at random too, between two limits that rise with the
//   level (labWalls): 8 to 14 squares in a hundred at level 1, 12 to 19 at level 5, 17 to 25 at
//   level 10, 22 to 25 from level 15, never over a quarter (LAB_DENSITY_CAP, 2.0.0). Where each
//   wall stands is at random, as it always was.
// The labyrinth's size by level is as it was (labSize). Measured with a careful player (one who
// heads for the exit by the shortest way it knows, and learns a wall by walking into it): level 1
// takes about 60 percent longer than before (13 steps and 1.3 walls met, where it was under 8
// steps and 0.2), level 10 about 40 percent longer (3 walls met, where it was 1.4), level 20
// about 15 percent longer, and a level can be anything from a few steps to a long way across.
// The clock is unchanged: 60 seconds, 7 more a level, and the credits.
// (8.2.17, Russell, 29 November 2026, after playing 8.2.16: "for the labyrinths, make it slightly
// harder, but not too much harder".) Every distance a step more, far reaching to 2.7 half widths,
// and two more squares in a hundred are walls at the low levels: near 6 to 10 steps (8.2.16: 5 to
// 9), middling 11 to 18 (10 to 17), far 19 and more (18), to 22 at level 1, 32 at level 10 and 46
// at level 20 (21, 31, 44); walls 10 to 16 in a hundred at level 1 (8 to 14), 14 to 21 at level 5
// (12 to 19), 19 to 25 at level 10 (17 to 25), 22 to 25 from level 13 (from level 15). Measured
// with the same careful player: a level takes 7 to 10 percent longer than in 8.2.16 (level 1:
// 7.6 seconds where it was 6.8; level 10: 10.3 where it was 9.6; level 20: 12.4 where it was 11.4).
export const LAB_EXIT_NEAR = [6, 10];            // steps on foot
export const LAB_EXIT_MIDDLING = [11, 18, 1.3];  // from, to at least, or this many half widths if that is more
export const LAB_EXIT_FAR = [3, 2.7];            // at least this many steps of range past middling, to this many half widths
export const LAB_EXIT_SLACK = 0.75;              // steps: how near the distance drawn an exit square must be
export function labSize(level) {
  // (Its half width: the labyrinth is twice this and one more squares across.) Past level 10
  // it keeps growing, but gently (2.0.0, Russell's choice): one square every two levels.
  return level <= 10 ? 8 + Math.floor(level * 0.4) : 12 + Math.floor((level - 10) / 2);
}
export function labWalls(level) {
  return [Math.min(0.22, 0.09 + 0.01 * level), Math.min(LAB_DENSITY_CAP, 0.15 + 0.012 * level)];     // (8.2.16: 0.07 and 0.13)
}
export function labExitBands(gridSize) {
  const mid = Math.max(LAB_EXIT_MIDDLING[1], Math.round(LAB_EXIT_MIDDLING[2] * gridSize));
  return [LAB_EXIT_NEAR, [LAB_EXIT_MIDDLING[0], mid], [mid + 1, Math.max(mid + LAB_EXIT_FAR[0], Math.round(LAB_EXIT_FAR[1] * gridSize))]];
}
// How far every square that can be reached is from `from`, on foot: square to square is a step,
// at a slant a step and four tenths. (Not through the gap between two walls that touch only at
// their corners, though you can walk through one, 6.3.0: so every square counted can be reached
// square to square, as an exit always could, and no exit is ever one that only such a gap leads
// to.) `walls` is a set of 'x,y'; the labyrinth is `size` squares each way from its middle.
// Returns a Map of 'x,y' to steps.
export function labFootSteps(walls, size, from) {
  const far = new Map([[from[0] + ',' + from[1], 0]]);
  const heap = [[0, from[0], from[1]]];
  const push = (e) => {
    heap.push(e);
    for (let i = heap.length - 1; i > 0;) { const up = (i - 1) >> 1; if (heap[up][0] <= heap[i][0]) break; [heap[up], heap[i]] = [heap[i], heap[up]]; i = up; }
  };
  const pop = () => {
    const top = heap[0]; const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        const l = 2 * i + 1; const r = l + 1; let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
      }
    }
    return top;
  };
  while (heap.length) {
    const [d, cx, cy] = pop();
    if (d > far.get(cx + ',' + cy) + 1e-9) continue;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (!dx && !dy) continue;
        const nx = cx + dx; const ny = cy + dy;
        if (nx < -size || nx > size || ny < -size || ny > size) continue;
        const k = nx + ',' + ny;
        if (walls.has(k)) continue;
        if (dx && dy && walls.has(nx + ',' + cy) && walls.has(cx + ',' + ny)) continue;
        const nd = d + (dx && dy ? Math.SQRT2 : 1);
        const was = far.get(k);
        if (was === undefined || nd < was - 1e-9) { far.set(k, nd); push([nd, nx, ny]); }
      }
    }
  }
  return far;
}
const STANDARD_CREDIT_VALUES = [20, 30, 40];   // 5.0.0 (were 15, 20, 30)
const STANDARD_CREDIT_WEIGHTS = [70, 22, 8];
const STANDARD_CREDIT_CHANCE = 0.35;
const STANDARD_START_TIME = 60.0;        // 5.0.0 (was 45): turning takes time to get used to
const LAB_STEP = 1.0;                    // a step in a labyrinth: one square
const ARENA_STEP = 3.0;                  // a step in the arena
const CREDIT_STEPS = [4, 8];
const AMBIENCE_CROSSFADE = 0.8;
const BATTLE_SWAP_FADE = 1.5;
const CHAOS_AMBIENCE_FADE = 0.4;     // how a run's first drone fades in
const REVERB_GAIN_OPEN = 0.85;
const REVERB_GAIN_WALL = 1.2;
const REVERB_LEAN_MAX = 0.2;
const REVERB_WALL_RANGE = 8.0;
const REVERB_REFRESH = 0.05;
const BEHIND_CURVE = 1.5;
// Chaos mode's branches in Standard and Battle (the rest of Chaos is js/modes/chaos.js).
// Chaos runs on a flat five minutes, with the clock spoken every two minutes.
// (8.1.5, Russell, 26 November 2026: Chaos gave too much time; he got the clock up to eight
// minutes.) Chaos credits are worth 20, 30 or 40 seconds (were 40, 50 or 60); each keeps
// the beacon its place in the scale had (the lowest for 20, the highest for 40).
// (9.1.32: what they are worth, how rare each is, their beacons and how often a level has one:
// modes/chaos-credits.js. A battle's lies there from its start, as every level's does.)

const LABYRINTH_DRONES = ['lab_01_cavewind', 'lab_02_scary_cave', 'lab_03_scifi_cave', 'lab_04_dungeon_air',
  'lab_05_catacombs', 'lab_06_creepy_basement', 'lab_07_horror_basement', 'lab_08_waterflow_2',
  'lab_09_waterflow_1', 'lab_10_dreary_tunnels', 'lab_11_tunnel_fan'];
const BATTLE_DRONES = ['bat_01_deep_drone', 'bat_02_creepy_dark', 'bat_03_dark_ambient', 'bat_04_dark_drone',
  'bat_05_ominous', 'bat_06_grinding', 'bat_07_texture', 'bat_08_eerie', 'bat_09_suspenseful', 'bat_10_static',
  'bat_11_horror_suspense'];
const BATTLE_DRUMS = ['drm_01_tribe_loop', 'drm_02_horde_war', 'drm_03_loop_75', 'drm_04_loop_80',
  'drm_05_ancient_war', 'drm_06_tribal_beat', 'drm_07_tribal_drums', 'drm_08_hybrid_epic', 'drm_09_djembe'];
const BANKS = { lab: LABYRINTH_DRONES, battle_amb: BATTLE_DRONES, battle_beat: BATTLE_DRUMS };
const STEPS = ['step_stone_1', 'step_stone_2', 'step_stone_3', 'step_stone_4'];
// Running and walking backwards on a touch screen (web 1.2.0, Russell's tempos:
// first 190 and 120, then 280 and 200, the same day). Since web 1.4.0 the backward
// walk is a slide down and hold, the mirror of the run; the still-finger walk, its
// tick and its setting are gone.
export const RUN_STEPS_PER_MINUTE = 280;
export const BACK_STEPS_PER_MINUTE = 200;

const S = {
  MENU: 'menu', HELP: 'help', STANDARD: 'standard', BATTLE: 'battle', GAME_OVER: 'game_over',
  HIGH_SCORES: 'high_scores', CONFIRM_EXIT: 'confirm_exit', CONFIRM_RESET: 'confirm_reset', PRACTICE: 'practice',
  KEY_TEST: 'key_test',   // Windows (web 3.0.0): the Braille key test (js/braille.js)
};
const PLAYING = [S.STANDARD, S.BATTLE];
// (Web 8.2.0, Russell, 27 November 2026: the static, "too many sounds coming in one channel".)
// The runs whose sounds added together went over the top most of the time: Battle Mode (Chaos's
// battles too, the same state) and Driving (Chaos's roads too). The whole game is played about
// 3 decibels quieter in them (js/audio.js LOUD_MODE_TRIM), and so in the help and the quit
// question opened from them; every other mode, and the menus, as before.
const LOUD_STATES = new Set([S.BATTLE, 'drive']);
// (8.2.0) A fresh sound engine in the middle of any run, inside a touch, once the engine in use is
// this many seconds old: see freshSoundWanted.
// (8.2.16: 120 seconds since the engine was made, by the clock on the wall, menus and pauses
// counted. 8.2.0 to 8.2.15: 180 seconds of play, pauses and menus not counted. Russell heard the
// static come in "after about the third level" of a Chaos run, so the change comes sooner.)
// On a touch screen, 60 seconds (FRESH_AFTER_TOUCH): a phone starts a new engine only inside a
// tap of one finger, and a game played with swipes has few of those (a double tap for the
// report), so each one that comes is used sooner. A keyboard's every key press counts, so
// there the change simply comes every two minutes.
const FRESH_AFTER = 120;
const FRESH_AFTER_TOUCH = 60;

// The modes in js/modes/: their methods join the game's own, their runs count as
// play, and their help sections go after Battle's (and their demos after Battle's
// demos), all in main menu order.
const isRunState = (st) => PLAYING.includes(st) || MODES.some((m) => (m.playStates || []).includes(st));
const modeOf = (st) => MODES.find((m) => (m.playStates || []).includes(st)) || null;
// A mode whose run passes through other modes' states (Chaos) answers for the whole
// run while ownsRun is true: its finish and status line are used whatever the state.
const LIVE_SCORE_EVERY = 10;   // (8.4.35) seconds of play between saves of a run's score so far (liveScore)
const runOwner = (game) => MODES.find((m) => m.ownsRun && m.ownsRun(game)) || null;
// (8.3.0, Russell, 5 December 2026: "there are so many modes now".) The help is grouped as the
// main menu is: General, Story Mode, Classic Modes, Dark Modes, Ultimate Mode, Chaos Mode, Events.
// Each mode's demos are inside its own section now, after its topics (until 8.3.0 the demos were
// sections of their own at the end), and a sub mode's section comes right after its parent's.
// HELP_GROUPS: [{ name, sections: [[mode, items]...] }], a group of one mode being that mode
// itself; HELP: every section in that order, one list (the website's Help page and the tests).
export const HELP_ORDER = [
  ['General', ['General']],
  ['Story Mode', ['Story Mode']],
  ['Classic Modes', ['Standard Mode', 'Battle Mode', 'Toy Memory', 'Wizard', 'Driving Mode', 'Volcanic Caves', 'Tower Mode', 'Island Mode', 'Water Park', 'The Monastery', 'The Ship']],     // (11.2.0, Russell: The Ship is a Classic Mode; a group of its own until then)
  ['Dark Modes', ['Find the Voice', 'The Abyss', 'The Edge', 'The Cursed Park', 'The Museum']],
  ['World Survival Mode', ['World Survival Mode']],
  ['Chaos Mode', ['Chaos Mode']],
  ['Events', ['Events']],
];
// A demos section belongs to the mode it names ("Demos, Water Park"); the ambience's to General.
const DEMO_HOME = { Ambience: 'General' };
function groupHelp(all) {
  const isDemo = ([name]) => name.startsWith('Demos');
  const sections = new Map();
  for (const [name, items] of all.filter((sec) => !isDemo(sec))) sections.set(name, [...items]);
  for (const [name, items] of all.filter(isDemo)) {
    const of = name.replace(/^Demos, /, '');
    const home = DEMO_HOME[of] || of;
    if (sections.has(home)) sections.get(home).push(...items);
    else sections.set(name, [...items]);
  }
  // (8.4.32, Russell: "all the references about chaos mode in any other mode go to Chaos Mode's
  // section, so that it's all organized") Every mode's "... in Chaos Mode" topic is gathered into
  // Chaos Mode's section, after its own topics and before its demos, in main menu order.
  const chaos = sections.get('Chaos Mode');
  if (chaos) {
    const moved = [];
    for (const [, names] of HELP_ORDER) for (const n of names) {
      if (n === 'Chaos Mode' || !sections.has(n)) continue;
      const items = sections.get(n);
      const keep = items.filter((it) => !/ in Chaos Mode$/.test(it.title));
      if (keep.length !== items.length) { moved.push(...items.filter((it) => / in Chaos Mode$/.test(it.title))); sections.set(n, keep); }
    }
    const demos = chaos.findIndex((it) => it.title === 'Chaos Demos');
    chaos.splice(demos < 0 ? chaos.length : demos, 0, ...moved);
  }
  const placed = new Set();
  const groups = HELP_ORDER.map(([group, names]) => ({
    name: group,
    sections: names.filter((n) => sections.has(n)).map((n) => { placed.add(n); return [n, sections.get(n)]; }),
  })).filter((g) => g.sections.length);
  // (Anything not named above, which should never be: at the end of General, so it is not lost.)
  const rest = [...sections.keys()].filter((n) => !placed.has(n));
  if (rest.length) groups[0].sections.push(...rest.map((n) => [n, sections.get(n)]));
  return groups;
}
const HELP_GROUPS = groupHelp([...BASE_HELP, ...MODES.flatMap((m) => [...((m.help && m.help.sections) || []), ...((m.help && m.help.demos) || [])])]);
const HELP = HELP_GROUPS.flatMap((g) => g.sections);
// Every section as the modes give it, demos sections apart, in the order the help had until 8.3.0
// (General, the modes, Events, then the demos): what each mode's topics and demos are (the tests).
const HELP_RAW = (() => {
  const isDemo = ([name]) => name.startsWith('Demos');
  const base = BASE_HELP.filter((sec) => !isDemo(sec));
  const baseDemos = BASE_HELP.filter(isDemo);
  const extra = MODES.flatMap((m) => (m.help && !m.help.first && m.help.sections) || []);
  const extraDemos = MODES.flatMap((m) => (m.help && m.help.demos) || []);
  const first = MODES.flatMap((m) => (m.help && m.help.first && m.help.sections) || []);
  const g = base.findIndex(([name]) => name === 'General') + 1;
  return [...base.slice(0, g), ...first, ...base.slice(g), ...extra, ...baseDemos, ...extraDemos];
})();
export { HELP, HELP_GROUPS, HELP_RAW, isRunState, modeOf };

// The help the game itself shows. (From web 2.0.0 to 4.1.2 a Windows computer
// played Ultimate Mode alone, and saw only that mode's help. Since 5.0.0 it plays
// every mode and the events, so it sees all of it.)
// Windows only: how the game works with a Braille display and a Braille keyboard
// (js/braille.js), added to the General section.
export const BRAILLE_HELP = { title: 'General Braille Keyboard and Display', sound: null, desc: 'On a Windows computer the game works with a Braille display and a Braille keyboard, through NVDA or JAWS, as the Windows version does. '
  + 'From the moment the sounds are loaded the game keeps the keyboard focus in a game area of its own, so your screen reader stays in focus mode and every key reaches the game. Everything the game says becomes the name of that game area, so your Braille display shows it and it stays there until the next message; a long message can be panned through. '
  + 'Your screen reader would speak each message too, so turn its speech off while you play and let the game speak for itself; or, if you would rather hear your screen reader, turn the game\'s own voice off with the Speech setting, in Settings on the main menu. '
  + 'Escape, which the game uses to go back, can take NVDA and JAWS out of focus mode; the game puts the focus back into its game area at once, so they return to it by themselves. '
  + 'The game area is not a text box, so a Braille keyboard\'s letters reach the game the moment you braille them, with no need to press the space. A Braille notetaker such as the BrailleNote Evolve sends its keys just as a keyboard does. Some screen readers instead type Braille as text, and in contracted Braille a letter on its own then arrives as a word, have for H, that for T, you for Y: the game turns that back into the letter you meant. Enter, Escape, the arrows and the space work as they are. '
  + 'A key held down on a Braille notetaker counts as one press, as on a keyboard, even though the notetaker sends it again and again. '
  + 'Two settings, in Settings on the main menu, are for Windows: Speech, On, or Off, which silences the game\'s own voice, so that your screen reader speaks instead or you read on the display alone; and the Braille Key Test, which names every key or Braille word that arrives, and the letter the game understands, until you press Escape: try it first with a new device.' };
export function gameHelp() {
  if (!windowsOnly()) return HELP_GROUPS;
  const add = ([name, items]) => (name === 'General' ? [name, [...items, BRAILLE_HELP]] : [name, items]);
  return HELP_GROUPS.map((g) => ({ ...g, sections: g.sections.map(add) }));
}

// The room a help section's demos ring in (the website's Help page uses it too).
export function helpRoomFor(name) {
  return (name.includes('Standard') || name.includes('Chaos') || name.includes('World Survival')) ? 'lab'
    : name.includes('Tower') ? 'tower' : name.includes('Battle') ? 'battle' : null;
}

// ------------------------------------------------------------------ helpers
const rand = () => Math.random();   // (8.5.0) read afresh each time, so the Daily Challenge can seed it (js/daily.js)
const uniform = (a, b) => a + (b - a) * rand();
const randint = (a, b) => a + Math.floor(rand() * (b - a + 1));
const choice = (arr) => arr[Math.floor(rand() * arr.length)];
function weighted(values, weights) {
  const total = weights.reduce((s, w) => s + w, 0);
  let r = rand() * total;
  for (let i = 0; i < values.length; i++) { r -= weights[i]; if (r < 0) return values[i]; }
  return values[values.length - 1];
}
const plural = (n, word, many = word + 's') => (n === 1 ? word : many);
const key = (x, y) => x + ',' + y;

function pointToSegment(x, y, a, b) {
  const [ax, ay] = a; const [bx, by] = b;
  const dx = bx - ax; const dy = by - ay;
  const span = dx * dx + dy * dy;
  const t = span <= 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / span));
  return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
}

function perFrameChance(chance, dt) {
  if (chance >= 1.0) return 1.0;
  if (chance <= 0.0 || dt <= 0.0) return 0.0;
  return 1.0 - Math.pow(1.0 - chance, dt * FPS);
}

function calculate3dPanning(player, target, maxDist = 20.0) {
  const dx = target[0] - player[0];
  const dy = target[1] - player[1];
  const dist = Math.hypot(dx, dy);
  if (dist > maxDist) return [0.0, 0.0, dist];
  const base = Math.max(0.02, 1.0 - dist / maxDist);
  const pan = dist > 0 ? dx / dist : 0;
  return [base * (1.0 - Math.max(0, pan)), base * (1.0 - Math.max(0, -pan)), dist];
}

// ------------------------------------------------------------------ things in the world
class Obstacle {
  constructor(player, level, soundIdx, avoid = [], speedCap = 4.6, speedRate = 0.065, box = 39.0) {
    const [px, py] = player;
    this.soundIdx = soundIdx;
    this.soundName = 'obstacle_' + soundIdx;
    this.x = null;
    for (const [clearance, minRange] of [[BATTLE_AMMO_CLEARANCE, 12.0], [8.0, 12.0]]) {
      for (let i = 0; i < 500; i++) {
        // From any side (5.0.0: you turn to face them; until then they came from
        // ahead or behind only, where a shot could reach them without turning).
        const angle = uniform(0.0, Math.PI * 2);
        const dist = uniform(20.0, 32.0);
        const tx = px + Math.sin(angle) * dist;
        const ty = py - Math.cos(angle) * dist;
        if (!(tx >= -box && tx <= box && ty >= -box && ty <= box)) continue;
        if (Math.hypot(tx - px, ty - py) < minRange) continue;
        if (avoid.some(([ax, ay]) => Math.hypot(tx - ax, ty - ay) < clearance)) continue;
        this.x = tx; this.y = ty;
        break;
      }
      if (this.x !== null) break;
    }
    if (this.x === null) {
      const corners = [[-box, -box], [-box, box], [box, -box], [box, box]];
      let best = corners[0]; let bestD = -1;
      for (const c of corners) {
        const d = avoid.length ? Math.min(...avoid.map(([ax, ay]) => Math.hypot(c[0] - ax, c[1] - ay))) : 0.0;
        if (d > bestD) { best = c; bestD = d; }
      }
      [this.x, this.y] = best;
    }
    this.speed = Math.min(speedCap, 1.75 + Math.max(0, level) * speedRate);
    this.channel = null;
  }

  update(player, dt) {
    const dx = player[0] - this.x;
    const dy = player[1] - this.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0) {
      // (10.0.21, the bug hunt) Never past you: within one step of you it overshot, and in a Chaos battle an enemy that
      // arrived during the 1.5 seconds after a hit jumped from one side of you to the other every frame (its voice hard
      // right, hard left) until it could strike. It now waits 0.3 from you on the side it came from, well inside a hit's reach.
      const step = Math.min(this.speed * dt, Math.max(0, dist - 0.3));
      this.x += (dx / dist) * step;
      this.y += (dy / dist) * step;
    }
    return dist;
  }
}

class AmmoCartridge {
  // (8.4.45) ammo: the other cartridges on the floor, which this one is never within AMMO_APART of, even
  // when no place meets the rest (js/ammo-spacing.js); then the place farthest from them is taken.
  constructor(player, avoid = [], maxDist = null, shots = null, minDist = null, ammo = []) {
    const [px, py] = player;
    const near = minDist || 14.0;
    const far = maxDist || 200.0;
    this.x = null;
    for (let i = 0; i < 300; i++) {
      const tx = uniform(-38.0, 38.0);
      const ty = uniform(-38.0, 38.0);
      const d = Math.hypot(tx - px, ty - py);
      if (d < near || d > far) continue;
      if (avoid.some(([ax, ay]) => Math.hypot(tx - ax, ty - ay) < BATTLE_AMMO_CLEARANCE)) continue;
      if (!apartFrom([tx, ty], ammo)) continue;
      this.x = tx; this.y = ty;
      break;
    }
    if (this.x === null) {
      let placed = false;
      for (let i = 0; i < 300; i++) {
        const tx = uniform(-38.0, 38.0);
        const ty = uniform(-38.0, 38.0);
        const d = Math.hypot(tx - px, ty - py);
        if (Math.min(near, 10.0) <= d && d <= far && apartFrom([tx, ty], ammo)) { this.x = tx; this.y = ty; placed = true; break; }
      }
      if (!placed && ammo.length) {
        // (8.4.45) Anywhere on the floor at least ten units from you, as far from the others as can be.
        let best = null; let bestD = -1;
        for (let i = 0; i < 400; i++) {
          const tx = uniform(-38.0, 38.0); const ty = uniform(-38.0, 38.0);
          if (Math.hypot(tx - px, ty - py) < 10.0) continue;
          const d = nearestOf([tx, ty], ammo);
          if (d > bestD) { bestD = d; best = [tx, ty]; }
        }
        if (best) { this.x = best[0]; this.y = best[1]; placed = true; }
      }
      if (!placed) {
        const step = Math.max(10.0, near);
        this.x = Math.max(-38.0, Math.min(38.0, px + (px >= 0 ? -step : step)));
        this.y = Math.max(-38.0, Math.min(38.0, py + (py >= 0 ? -step : step)));
      }
    }
    this.shots = shots !== null ? shots : randint(3, 6);
    this.channel = null;
    this.emergency = false;
  }
}

class TimeCredit {
  constructor(x, y, battle = false, chaos = false) {
    if (battle) {
      this.value = weighted(BATTLE_CREDIT_VALUES, BATTLE_CREDIT_WEIGHTS);
      // (The three coin sounds are the desktop's, lowest to highest. 9.1.50: the beacons are chaos mode's, in every mode.)
      this.soundName = creditCoins(this.value, BATTLE_CREDIT_VALUES);
      this.beaconName = creditBeacon(this.value, BATTLE_CREDIT_VALUES);
    } else if (chaos) {
      // Chaos mode: 20, 30 or 40 seconds (8.1.5), a beacon per value, and since 10.0.0 its own coins.
      this.value = pickChaosCredit(rand());
      this.soundName = chaosCreditCoins(this.value);
      this.beaconName = CHAOS_CREDIT_BEACON[this.value] || ('credit_beacon_' + this.value);
    } else {
      this.value = weighted(STANDARD_CREDIT_VALUES, STANDARD_CREDIT_WEIGHTS);
      this.soundName = creditCoins(this.value, STANDARD_CREDIT_VALUES);
      this.beaconName = creditBeacon(this.value, STANDARD_CREDIT_VALUES);     // (9.1.50: one beacon for all three until then)
    }
    this.x = x; this.y = y;
    this.channel = null;
  }
}

// ------------------------------------------------------------------ the game
export class Game {
  constructor({ audio, speech, store, gestures, view, leave, braille = null }) {
    this.audio = audio;
    this.tts = speech;
    // (11.0.2) How loud Bella speaks here: a mode's voiceLevel, 1 in every mode without one (js/voice.js _raise).
    if (speech && speech.bella) speech.bella.levelNow = () => { const m = this.playing ? this.mode : null; return Math.max(m && m.voiceLevel ? m.voiceLevel(this) : 1, m && (this.state === 'cursed' || this.state === 'wizard') && this._wzLoud() ? WIZARD_VOICE : 1); };
    this.scores = store;
    this.gestures = gestures;
    this.braille = braille;      // Windows: the Braille keyboard and display (js/braille.js)
    this.view = view;
    this.leave = leave;
    this.audio.sourceEffect = (p) => this._sourceEffect(p);
    this.audio.behindOf = (p) => this._behind(p);
    // Web 5.0.0: every mode is heard in binaural 3D (audio.js), and the walking
    // modes turn with you (js/turning.js): the way you face in them is kept here.
    this.audio.binaural = true;
    this.audio.relOf = (p) => this._relDir(p);
    this.audio.turnsNow = () => this._turnsNow();
    this.tn = newTurn();
    this.state = S.MENU;
    this.prevState = S.MENU;
    this.menuIndex = 0;
    this.menuGroup = null;        // (8.3.0) the main menu's open group, or null
    this.helpCat = null;          // the section whose topics are open: [group, section], or null
    this.helpGroup = null;        // the group whose modes are listed (8.3.0), or null: the groups
    this.helpGroupIndex = 0;
    this.helpCatIndex = 0;        // the section chosen within the group
    this.helpIndex = 0;
    this.helpRoom = null;
    this.ambLast = {};
    this.upcoming = {};
    this.runId = 0;
    this.pausedVoices = [];
    this.wakeLock = null;
    this.reverbTick = 0;
    this.helpSavedRoomGain = null;
    this.helpList = gameHelp();
    for (const m of MODES) if (m.init) m.init(this);
    this._refreshMenu();
    this.resetGameState();
    // The first drones, decoded ahead so a run starts with its air at once.
    for (const kind of Object.keys(BANKS)) this._prepareUpcoming(kind, null);
  }

  // -------------------------------------------------------------- menu
  _menuItems() { return MODES.flatMap((m) => m.menu || []); }

  // (8.3.0, Russell, 5 December 2026: "there are so many modes now".) The main menu is grouped:
  // Story Mode; Classic Modes; Dark Modes; Ultimate Mode; Chaos Mode; Events and Event High Scores;
  // High Scores; Settings; Leave Game. A group opens its own list, which ends with Back to the main
  // menu; a triple tap (Escape) goes back too. Battle, Driving and The Abyss still open their own
  // small menus from inside their group. `this.menuGroup` is the open group's key, or null.
  _menuGroups() {
    // Gesture Practice is for touch screens: a computer is played with the keyboard.
    const practice = keyboardDevice() ? [] : ['practice'];
    // A Windows computer's two Braille settings: the game's own voice on or off, and a key test
    // for a new device (js/braille.js).
    const windows = windowsOnly() ? ['speech', 'keytest'] : [];
    return {
      classic: { label: 'Classic Modes', count: 'modes', keys: ['standard', 'battle', 'drive', 'tower', 'island', 'park', 'monastery', 'ship'] },
      dark: { label: 'Dark Modes', count: 'modes', keys: ['findvoice', 'abyss', 'cursed', 'museum'] },
      settings: { label: 'Settings', count: 'settings', keys: ['rate', 'leaderboards', ...practice, ...windows] },     // (8.9.0: Leaderboards, on or off)
    };
  }

  _menuTop() {
    const items = this._menuItems();
    const groups = this._menuGroups();
    const known = new Set(['story', 'ultimate', 'chaos', 'events', 'event_score', ...Object.values(groups).flatMap((g) => g.keys)]);
    // (A mode not placed in a group, should one ever be added without one: before High Scores.)
    const other = items.map((i) => i.key).filter((k) => !known.has(k));
    const has = (k) => items.some((i) => i.key === k);
    return [...['story'].filter(has), 'classic', 'dark', ...['ultimate', 'chaos', 'events', 'event_score'].filter(has), ...other, 'scores', 'weekly', 'settings', 'leave'];     // (8.9.0: the Weekly Leaderboard)
  }

  _menuKeys() {
    const g = this.menuGroup && this._menuGroups()[this.menuGroup];
    if (!g) return this._menuTop();
    const have = new Set(this._menuItems().map((i) => i.key));
    return [...g.keys.filter((k) => have.has(k) || ['standard', 'battle', 'rate', 'leaderboards', 'practice', 'speech', 'keytest'].includes(k)), 'back'];
  }

  // Every item of the main menu in order, each group's items in its place (the tests).
  _menuAllKeys() {
    const groups = this._menuGroups();
    const have = new Set(this._menuItems().map((i) => i.key));
    const own = ['standard', 'battle', 'rate', 'leaderboards', 'practice', 'speech', 'keytest'];
    return this._menuTop().flatMap((k) => (groups[k] ? groups[k].keys.filter((x) => have.has(x) || own.includes(x)) : [k]));
  }

  // Where a menu item lives: a group's key, or null for the main menu itself.
  _menuHome(k) {
    for (const [name, g] of Object.entries(this._menuGroups())) if (g.keys.includes(k)) return name;
    return null;
  }

  // Open the place a menu item lives and return its index there (the tests choose modes this way,
  // and Gesture Practice comes back to its own item).
  _menuGoto(k) {
    this.menuGroup = this._menuHome(k);
    this._refreshMenu();
    return this.menuKeys.indexOf(k);
  }

  // What the menu is called where you are: 'Main Menu. ', or the open group's name.
  _menuPlace() {
    const g = this.menuGroup && this._menuGroups()[this.menuGroup];
    return g ? `${g.label}. ` : 'Main Menu. ';
  }

  _menuLabel(k) {
    const item = this._menuItems().find((i) => i.key === k);
    if (item) return typeof item.label === 'function' ? item.label(this) : item.label;
    const groups = this._menuGroups();
    if (groups[k]) return groups[k].label;
    const br = this.braille;
    return {
      standard: 'Standard Mode', battle: 'Battle Mode', scores: 'High Scores', practice: 'Gesture Practice',
      rate: `Speech Rate: ${this.tts.rateLevel} of ${RATES.length}`, leave: 'Leave Game',
      speech: br ? br.speechLabel() : 'Speech', keytest: 'Braille Key Test', back: 'Back to the main menu',
      weekly: 'Weekly Leaderboard', leaderboards: this._lbLabel(),     // (8.9.0)
    }[k];
  }

  _refreshMenu() {
    this.menuKeys = this._menuKeys();
    this.menuOptions = this.menuKeys.map((k) => this._menuLabel(k));
    if (!(this.menuIndex >= 0 && this.menuIndex < this.menuKeys.length)) this.menuIndex = 0;
  }

  _menuOpenGroup(k) {
    const g = this._menuGroups()[k];
    this.menuGroup = k;
    this.menuIndex = 0;
    this._refreshMenu();
    const n = this.menuKeys.length - 1;
    const how = k === 'settings' ? 'Swipe up and down to choose, double tap to select' : 'Swipe up and down to choose, double tap to start';
    this.tts.speak(`${g.label}. ${n} ${n === 1 ? g.count.replace(/s$/, '') : g.count}. ${how}. Triple tap to go back. ${this.menuOptions[0]}`);
  }

  _menuCloseGroup() {
    const k = this.menuGroup;
    this.menuGroup = null;
    this._refreshMenu();
    this.menuIndex = Math.max(0, this.menuKeys.indexOf(k));
    this.tts.speak('Main Menu. ' + this.menuOptions[this.menuIndex]);
  }

  welcome() {
    const first = 'Welcome to Endless Labyrinth.';     // (8.9.2: then the weekly ceremony, when it is due)
    let line = 'Please wear headphones as this is a 3D audio game. '
      + 'Swipe up and down to navigate. Double tap to select. Tap four times for Help. ';
    if (!this.scores.settings.storyDone2) line += 'New here? Story Mode, first on this menu, shows you how the game works. ';
    if (!this.scores.settings.practiced && !keyboardDevice()) line += 'Try Gesture Practice, in Settings on this menu, to learn the gestures. ';
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const standalone = window.navigator.standalone || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
    if (ios && !standalone && !this.scores.settings.homeTipSaid) {
      line += 'Tip: to keep your high scores safe, add this game to your Home Screen from the Share menu, and play it from there. ';
      this.scores.settings.homeTipSaid = true;
      this.scores.save();
    }
    welcomeWithCeremony(this, first, () => line + this.menuOptions[this.menuIndex]);     // (8.9.2; 8.9.3: the menu's option as it is when it is said)
  }

  // -------------------------------------------------------------- state
  resetGameState() {
    this.runId += 1;
    if (this._lbStopCeremony) this._lbStopCeremony();     // (8.9.0) the weekly ceremony never plays into a run
    this.stride = null;          // a run or backward walk never carries into a new run
    this.strideStepping = null;
    this.battleSteps = [];
    for (const v of this.pausedVoices) v.stop();
    this.pausedVoices = [];
    for (const ch of [this.ambienceChannel, this.beatChannel]) if (ch) ch.stop();
    if (this.timeCredit && this.timeCredit.channel) this.timeCredit.channel.stop();
    if (this.chaosChest && this.chaosChest.channel) this.chaosChest.channel.stop();
    this.chaosChest = null; this.chaosChestRolled = false;
    if (this.chaosCredit && this.chaosCredit.channel) this.chaosCredit.channel.stop();
    this.chaosCredit = null;
    if (this.chaosHealth && this.chaosHealth.channel) this.chaosHealth.channel.stop();
    this.chaosHealth = null;
    for (const group of [this.obstacles, this.ammoPickups]) for (const t of group || []) if (t.channel) t.channel.stop();
    this.level = 1;
    this.playerPos = [0.0, 0.0];
    this.playerFacing = [0, -1];
    // A new run begins facing north.
    this.tn = newTurn();
    if (this.audio && !this.audio.spatial) this.audio.setFacing(0, true);
    this.breakCreditsLeft = 0;
    this.timeLeft = 30.0;
    this.isPaused = false;
    this.arenaLimit = 40.0;
    this.ambienceChannel = null;
    this.beatChannel = null;
    this.grid = new Set();
    this.gridSize = 0;
    this.exitPos = [0, 0];
    this.timeCredit = null;
    this.lastBeepTime = 0;
    this.clockSeen = 0;
    this.lastBeepSecond = -1;
    this.ammo = 3;
    this.obstacles = [];
    this.ammoPickups = [];
    this.kills = 0;
    this.spawnedEnemies = 0;
    this.waveBreakTimer = 0.0;
    this.inWaveBreak = false;
    this.battleEmergencyUsed = false;
    this.battleWaveShots = 0;
    this.battleWave = 1;
    this.waveKills = 0;
    this.battleBeatTimer = uniform(...BATTLE_BEAT_SWAP);
    this.battleAmbTimer = uniform(...BATTLE_AMB_SWAP);
    this.battleBeatIdx = -1;
    this.battleAmbIdx = -1;
    for (const c of [this.battleCrowdChannel, this.battleCrowdTwin]) if (c) c.stop();
    this.battleCrowdChannel = null;
    this.battleCrowdTwin = null;
    this.battleLastRoar = null;
    this.battleCrowdSurge = null;
    this.breakLastBeep = null;
    for (const m of MODES) if (m.reset) m.reset(this);
  }

  get playing() { return isRunState(this.state); }
  get mode() { return modeOf(this.state); }

  // -------------------------------------------------------------- drones
  // A drone is picked at random, never the one just played; the one after it is
  // picked at the same moment and decoded ahead, so a new level's air comes in
  // at once. (The same choice the desktop makes when the level begins.)
  _prepareUpcoming(kind, current) {
    const n = BANKS[kind].length;
    const idx = choice([...Array(n).keys()].filter((i) => i !== current));
    this.upcoming[kind] = idx;
    this.audio.prepare(BANKS[kind][idx], 'next:' + kind);
  }

  _pickAmb(kind) {
    // A drone the chaos elevator already chose and faded in is used instead of a new pick.
    const pending = this.ambPending || {};
    if (kind in pending) { const i = pending[kind]; delete pending[kind]; return i; }
    const last = this.ambLast[kind];
    let idx = this.upcoming[kind];
    if (idx === undefined || idx === last) idx = choice([...Array(BANKS[kind].length).keys()].filter((i) => i !== last));
    this.ambLast[kind] = idx;
    this._prepareUpcoming(kind, idx);
    return idx;
  }

  _battleSwapBeat(fade = BATTLE_SWAP_FADE) {
    let idx = this.upcoming.battle_beat;
    if (idx === undefined || idx === this.battleBeatIdx) {
      idx = choice([...Array(BATTLE_DRUMS.length).keys()].filter((i) => i !== this.battleBeatIdx));
    }
    this.battleBeatIdx = idx;
    this._prepareUpcoming('battle_beat', idx);
    // (The crowd stays when only the drums change.)
    const crowd = this._battleCrowdLetGo();
    if (this.beatChannel) this.beatChannel.fadeout(fade * 1000);
    this.beatChannel = this.audio.play(BATTLE_DRUMS[idx], { loops: -1, volume: 0.7, fadeMs: fade * 1000 });
    this._battleCrowdOn(crowd, fade);
  }

  // The arena crowd's loop goes with the drums (Voice.followers): it fades and
  // stops with them, so a chaos battle's crowd fades out with its drums when the
  // level ends, and a game over or a new run stops it with them. When the drums
  // change partway through a battle the crowd is handed on to the new ones.
  // (Returns the crowd, both copies, if it is still playing: [main, twin], or null.)
  _battleCrowdLetGo() {
    const c = this.battleCrowdChannel; const t = this.battleCrowdTwin;
    if (this.beatChannel) this.beatChannel.followers = this.beatChannel.followers.filter((f) => f !== c && f !== t);
    return c && c.busy && !c.fadingOut ? [c, t && t.busy && !t.fadingOut ? t : null] : null;
  }

  _battleCrowdOn(crowd, fade) {
    let [c, t] = crowd || [null, null];
    if ((!c || !t) && this.audio.has(BATTLE_CROWD)) {
      const name = aliasRecording(this.audio, BATTLE_CROWD, `event_amb_file_${BATTLE_CROWD}`);
      const pair = name ? this.audio.entries.get(name) : null;
      const length = pair && pair.dry && pair.dry.frames ? pair.dry.frames / 44100 : 0;
      const level = BATTLE_CROWD_LEVEL * BATTLE_CROWD_COPY;
      if (name && !c) c = this.audio.play(name, { loops: -1, volume: level, fadeMs: fade * 1000, send: BACKGROUND_SEND });
      if (name && !t) t = this.audio.play(name, { loops: -1, volume: level, fadeMs: fade * 1000, send: BACKGROUND_SEND, offset: length / 2 });
    }
    this.battleCrowdChannel = c || null;
    this.battleCrowdTwin = t || null;
    if (this.beatChannel) for (const x of [c, t]) if (x) this.beatChannel.followers.push(x);
  }

  // One of the crowd's recordings, never the one heard last (Ultimate's _utFresh).
  _battleCrowdPick(list, memo) {
    const have = list.filter((n) => this.audio.has(n));
    if (!have.length) return null;
    const pool = have.length > 1 ? have.filter((n) => n !== this[memo]) : have;
    const n = choice(pool);
    this[memo] = n;
    return n;
  }

  // An enemy shot down: the crowd roars the moment the bang is heard (Ultimate's
  // _utKillEnemy), all round you, in the arena's echo. Only in the battle it was for.
  _battleCheer(bang) {
    const name = this._battleCrowdPick(ROARS, 'battleLastRoar');
    if (name) this._battleCrowdLater(bang + ROAR_AFTER, name, BATTLE_ROAR_LEVEL);
  }

  // One of the crowd's recordings a little later, only in the battle it was for,
  // waiting out a pause.
  _battleCrowdLater(seconds, name, volume) {
    const run = this.runId; const level = this.battleLevel;
    const fire = () => {
      if (this.runId !== run) return;
      if (this.isPaused || this.state === S.CONFIRM_EXIT || this.state === S.HELP) { setTimeout(fire, 250); return; }
      if (this.state !== S.BATTLE || (this.chaosMode && this.battleLevel !== level)) return;
      this.audio.play(name, { volume, send: crowdSend(name) });
    };
    setTimeout(fire, Math.max(0, seconds) * 1000);
  }

  // (6.0.3, Russell) A wave begins, with the war horn: the crowd goes wild.
  _battleWaveRoar() {
    const have = ROARS.filter((n) => this.audio.has(n));
    if (have.length) {
      const pool = have.slice();
      for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
      WAVE_ROAR_AT.forEach((t, i) => this._battleCrowdLater(t, pool[i % pool.length], WAVE_ROAR_LEVEL));
      this.battleLastRoar = pool[(WAVE_ROAR_AT.length - 1) % pool.length];
    }
    this.battleCrowdSurge = 0;
  }

  // The crowd's loop swelling after a wave begins, and easing back.
  _battleCrowdSurgeTick(dt) {
    if (this.battleCrowdSurge === null || this.battleCrowdSurge === undefined) return;
    const t = (this.battleCrowdSurge += dt);
    let k;
    if (t < WAVE_SURGE_RISE) k = 1 + (WAVE_SURGE - 1) * (t / WAVE_SURGE_RISE);
    else if (t < WAVE_SURGE_HOLD) k = WAVE_SURGE;
    else if (t < WAVE_SURGE_END) k = WAVE_SURGE - (WAVE_SURGE - 1) * ((t - WAVE_SURGE_HOLD) / (WAVE_SURGE_END - WAVE_SURGE_HOLD));
    else { k = 1; this.battleCrowdSurge = null; }
    for (const c of [this.battleCrowdChannel, this.battleCrowdTwin]) {
      if (c && c.busy && !c.fadingOut) c.setVolume(BATTLE_CROWD_LEVEL * BATTLE_CROWD_COPY * k);
    }
  }

  // (6.1.0, Russell) No groan or gasp from the crowd when an enemy reaches you in a
  // battle: one hit ends it there. (Ultimate Mode keeps its reactions.) But in chaos's
  // battles a hit now costs health instead of the run (web 6.3.0), so there the crowd
  // groans, gasps or boos again, just after the hit, never the same twice running.
  _battleGroan() {
    const name = this._battleCrowdPick(HIT_REACTIONS, 'battleLastReact');
    if (name) this._battleCrowdLater(HIT_REACT_AFTER, name, HIT_REACT_LEVEL);
  }

  _battleSwapAmb(fade = BATTLE_SWAP_FADE, volume = 0.8) {     // (9.1.35: Wizard plays them too, softer)
    let idx = this.upcoming.battle_amb;
    if (idx === undefined || idx === this.battleAmbIdx) {
      idx = choice([...Array(BATTLE_DRONES.length).keys()].filter((i) => i !== this.battleAmbIdx));
    }
    this.battleAmbIdx = idx;
    this._prepareUpcoming('battle_amb', idx);
    if (this.ambienceChannel) this.ambienceChannel.fadeout(fade * 1000);
    this.ambienceChannel = this.audio.play(BATTLE_DRONES[idx], { loops: -1, volume, fadeMs: fade * 1000 });
  }

  // -------------------------------------------------------------- starting
  startGame(mode) {
    this.state = mode;
    this.resetGameState();
    this._syncRoom();
    this._wake(true);
    if (mode === S.BATTLE) {
      this._battleSwapBeat(CHAOS_AMBIENCE_FADE);
      this._battleSwapAmb(CHAOS_AMBIENCE_FADE);
    } else {
      const amb = this._pickAmb('lab');
      this.ambienceChannel = this.audio.play(LABYRINTH_DRONES[amb], { loops: -1, volume: 0.8, fadeMs: CHAOS_AMBIENCE_FADE * 1000 });
    }
    if (mode === S.STANDARD) {
      this.timeLeft = this._dailyClock(STANDARD_START_TIME);
      this.lastBeepSecond = -1;
      this.generateLabyrinth();
    } else {
      this.ammo = this._lbAmmo(this._battleTargetsNeeded() + 3);     // (8.9.0: the weekly winner's reward; unchanged for everyone else)
      this.timeLeft = this._dailyClock(BATTLE_TIME_LIMIT);
      this.lastBeepSecond = -1;
      this.tts.speak('Battle mode started.');
    }
  }

  generateLabyrinth(announce = true) {
    if (this.timeCredit && this.timeCredit.channel) this.timeCredit.channel.stop();
    this.timeCredit = null;
    this.grid.clear();
    this.playerPos = [0.0, 0.0];
    const diff = this._difficultyLevel();
    // (8.2.16: see LAB_EXIT_NEAR. The size by the level, as always; the walls' share and the
    // exit's distance drawn at random; you begin on any open square.)
    const gridSize = labSize(diff);
    const [wallsLo, wallsHi] = labWalls(diff);
    this.gridSize = gridSize;
    const bands = labExitBands(gridSize);
    const band = bands[Math.min(bands.length - 1, Math.floor(rand() * bands.length))];
    const want = band[0] + rand() * (band[1] - band[0]);
    // A labyrinth is made, and a square to begin on tried, until an exit lies as far from it
    // on foot as was drawn (within LAB_EXIT_SLACK). (Measured over thousands of labyrinths at
    // levels 1 to 40: always found, in a few thousandths of a second. Should it ever not be,
    // the nearest to it that was met is taken.)
    let laid = null;
    for (let attempt = 0; attempt < 80 && !(laid && laid.off === 0); attempt++) {
      const density = wallsLo + rand() * (wallsHi - wallsLo);
      const walls = new Set(); const free = [];
      for (let x = -gridSize; x <= gridSize; x++) {
        for (let y = -gridSize; y <= gridSize; y++) {
          if (rand() < density) walls.add(key(x, y)); else free.push([x, y]);
        }
      }
      for (let s = 0; s < 6 && free.length && !(laid && laid.off === 0); s++) {
        const start = choice(free);
        const far = labFootSteps(walls, gridSize, start);
        if (far.size < 4 * gridSize) continue;       // (walled into a corner of it: not there)
        let pick = null; let off = Infinity; let n = 0;
        for (const [k, d] of far) {
          const o = Math.abs(d - want);
          if (o <= LAB_EXIT_SLACK) { n += 1; if (rand() * n < 1) { pick = k; off = 0; } }     // (any of the squares that far, each as likely)
          else if (n === 0 && o < off) { off = o; pick = k; }
        }
        if (pick && (!laid || off < laid.off)) laid = { walls, start, exit: pick.split(',').map(Number), off, density };
      }
    }
    let start = [0, 0];
    let reachable = [];
    let walk = new Map();
    this.grid.clear();
    if (laid) {
      for (const k of laid.walls) this.grid.add(k);
      start = laid.start;
      this.exitPos = laid.exit;
      // Every square that can be walked to, and how many steps off square to square (the
      // time credit is placed by these).
      walk = new Map([[key(start[0], start[1]), 0]]);
      const queue = [start];
      let head = 0;
      while (head < queue.length) {
        const [cx, cy] = queue[head++];
        reachable.push([cx, cy]);
        for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
          const nx = cx + dx; const ny = cy + dy;
          if (nx >= -gridSize && nx <= gridSize && ny >= -gridSize && ny <= gridSize) {
            const k = key(nx, ny);
            if (!walk.has(k) && !this.grid.has(k)) {
              walk.set(k, walk.get(key(cx, cy)) + 1);
              queue.push([nx, ny]);
            }
          }
        }
      }
    } else {
      // (Never met in any measurement: the old way out, a clear path from the middle to a corner.)
      for (let x = -gridSize; x <= gridSize; x++) {
        for (let y = -gridSize; y <= gridSize; y++) {
          if (x === 0 && y === 0) continue;
          if (rand() < wallsLo) this.grid.add(key(x, y));
        }
      }
      for (let i = 1; i <= gridSize; i++) { this.grid.delete(key(i, 0)); this.grid.delete(key(gridSize, i)); }
      this.exitPos = [gridSize, gridSize];
      for (let i = 0; i <= gridSize; i++) reachable.push([i, 0]);
      for (let i = 1; i <= gridSize; i++) reachable.push([gridSize, i]);
      walk = new Map(reachable.map((p) => [key(p[0], p[1]), Math.abs(p[0]) + Math.abs(p[1])]));
    }
    this.playerPos = [start[0], start[1]];
    this.labLaid = laid ? { band: bands.indexOf(band), want, walls: laid.density, start: [...start] } : null;   // (what was drawn, for the tests)
    const exitK = key(this.exitPos[0], this.exitPos[1]);
    const creditSpots = (lo, hi, slack, openSides) => reachable.filter((p) => {
      const w = walk.get(key(p[0], p[1]));
      if (w === undefined || w < lo || w > hi || key(p[0], p[1]) === exitK) return false;
      if (w > Math.abs(p[0] - start[0]) + Math.abs(p[1] - start[1]) + slack) return false;     // (8.2.16: from where you begin, no longer always the middle)
      const around = [[0, 1], [1, 0], [0, -1], [-1, 0]].filter(([dx, dy]) => this.grid.has(key(p[0] + dx, p[1] + dy))).length;
      return around <= 4 - openSides;
    });
    this.labReach = this.chaosMode ? reachable.filter((p) => key(p[0], p[1]) !== exitK) : null;      // (10.0.0: where the level's next credit may lie)
    let openCredits = [];
    for (const [lo, hi, slack, sides] of [[CREDIT_STEPS[0], CREDIT_STEPS[1], 1, 3], [CREDIT_STEPS[0], CREDIT_STEPS[1], 2, 2],
      [CREDIT_STEPS[0] - 1, CREDIT_STEPS[1] + 3, 3, 2], [CREDIT_STEPS[0] - 1, CREDIT_STEPS[1] + 6, 6, 1]]) {
      openCredits = creditSpots(lo, hi, slack, sides);
      if (openCredits.length) break;
    }
    // Chaos labyrinth levels use rare, high-value credits.
    if (this.chaosMode) {
      if (this._chaosCreditHere()) {
        const valid = openCredits.length ? openCredits
          : reachable.filter((p) => { const w = walk.get(key(p[0], p[1])); return w !== undefined && w >= 3 && w <= 14 && key(p[0], p[1]) !== exitK; });
        if (valid.length) {
          const [cx, cy] = choice(valid);
          this.timeCredit = new TimeCredit(cx, cy, false, true);
          this.timeCredit.channel = this.audio.play(this.timeCredit.beaconName, { loops: -1, volume: 0.0 });     // (10.0.22: silent until it is placed, at once below or in the level's first frame)
        }
      }
    } else if (this.state === S.STANDARD && rand() < STANDARD_CREDIT_CHANCE) {
      const valid = openCredits.length ? openCredits
        : reachable.filter((p) => { const w = walk.get(key(p[0], p[1])); return w !== undefined && w >= 3 && w <= 14 && key(p[0], p[1]) !== exitK; });
      if (valid.length) {
        const [cx, cy] = choice(valid);
        this.timeCredit = new TimeCredit(cx, cy);
        this.timeCredit.channel = this.audio.play(this.timeCredit.beaconName, { loops: -1, volume: 0.0 });     // (10.0.22: silent until it is placed, at once below or in the level's first frame)
      }
    }
    if (announce) this.tts.speak(`Level ${this.level}.`);
  }

  // -------------------------------------------------------------- the clock
  _advanceTimer(dt) {
    if (this.isPaused) return false;
    // The way to a won level's exit: a credit lying there stays, and now and then a treasure chest is by the exit (7.2.17). (10.0.15,
    // Russell: the clock runs on here. Until then it stood still from the moment the exit opened, and every credit of the level
    // could be fetched in no time at all.)
    if (this.chaosMode && this._chaosExitOpen()) this._chaosChestUpdate();
    const before = this.timeLeft;
    this.timeLeft -= dt;
    // (10.0.12) What the clock says, one rule for every mode: js/clock.js. Chaos calls every other minute until its last four.
    // (8.5.9, 8.5.10) The Abyss itself counts its fifteen-second case clock down its own way (abyss.js _abClockBell).
    const ownBell = this.state === 'abyss' && this.ab && !this.ab.chaos && !this.ab.below;
    clockCalls(this, this, before, this.timeLeft, { far: (m) => !this.chaosMode || m % 2 === 0, beeps: !ownBell });
    if (this.timeLeft <= 0) {
      this.triggerGameOver();
      return true;
    }
    return false;
  }

  // (10.0.0) A Chaos labyrinth's next credit: an open cell a short walk from where you stand.
  _labNextCredit() {
    const h = this.chaosHealth && this.chaosHealth.pos;
    const cells = this._labCreditCells().filter((p) => !h || p[0] !== h[0] || p[1] !== h[1]);
    if (!cells.length) return false;
    const [cx, cy] = choice(cells);
    this.timeCredit = new TimeCredit(cx, cy, false, true);
    this.timeCredit.channel = this.audio.play(this.timeCredit.beaconName, { loops: -1, volume: 0.0 });     // (10.0.22: silent until it is placed, at once below or in the level's first frame)
    return true;
  }

  _labCreditCells() {
    const at = [Math.round(this.playerPos[0]), Math.round(this.playerPos[1])];
    const far = labFootSteps(this.grid, this.gridSize, at);
    const steps = (p) => far.get(key(p[0], p[1]));
    return (this.labReach || []).filter((p) => { const w = steps(p); return w !== undefined && w >= CREDIT_STEPS[0] && w <= CREDIT_STEPS[1] + 6 && w <= Math.hypot(p[0] - at[0], p[1] - at[1]) + 4; });
  }

  _updateTimeCredit() {
    // Panning and pickup of an active time credit (standard, chaos labyrinth, chaos
    // battle or chaos tower floor).
    const c = this.timeCredit;
    if (!c) return;
    let [l, r, dist] = this.chaosMode ? this._chaosCreditLevels([c.x, c.y])
      : calculate3dPanning(this.playerPos, [c.x, c.y], Math.max(20.0, 2.5 * (this.gridSize || 8)));
    // (6.0.3) On a chaos battlefield, with the crowd: twice as loud, held to full.
    if (this.state === S.BATTLE) {
      const k = Math.min(BATTLE_BEACON_BOOST, 1 / Math.max(1e-6, l, r));
      l *= k; r *= k;
    }
    if (c.channel) c.channel.setVolume(l, r, this._behind([c.x, c.y]));
    // In a labyrinth, on the grid, from its own cell: never through a wall.
    const taken = this.state === S.STANDARD
      ? Math.round(this.playerPos[0]) === Math.round(c.x) && Math.round(this.playerPos[1]) === Math.round(c.y)
      : dist < 3.0;
    if (taken) {
      this.timeLeft += c.value;
      this.lastBeepSecond = -1;
      this.audio.play(c.soundName);
      if (c.channel) c.channel.stop();
      this.timeCredit = null;
      if (this.chaosMode) this._chaosCreditTook();
      // A chaos tower floor's credit was registered as a tower loop: forget that
      // handle too (the tower's state is 'tower', in js/modes/tower.js).
      if (this.state === 'tower' && this.towerLoops) delete this.towerLoops.credit;
    }
  }

  // -------------------------------------------------------------- standard
  updateStandardMode(dt) {
    if (this.isPaused) return;
    this._updateTimeCredit();     // (10.0.22: before the clock, so a credit reached with the last moment on it counts, as the exit does)
    if (this._advanceTimer(dt)) return;
    const [l, r, dist] = calculate3dPanning(this.playerPos, this.exitPos, 300.0);
    const interval = Math.max(0.15, dist * 0.05);
    const now = performance.now() / 1000;
    if (now - this.lastBeepTime > interval) {
      const pitch = Math.max(0, Math.min(19, 19 - Math.trunc(dist)));
      // (6.3.5, Russell: the exit's beeping was "not in one position".) Played at the
      // exit's own place, as the glass cases' knocks and every other placed sound are, so
      // its direction is known before it starts: before, it began as a sound straight
      // ahead and was moved to the exit's side only after it had started.
      if (this.audio.binaural) {
        const level = Math.max(l, r);
        if (level > 0) this.audio.play('prox_' + pitch, { at: this.exitPos, volume: level * 0.4 });
      } else {
        const ch = this.audio.play('prox_' + pitch);
        if (ch) ch.setVolume(l * 0.4, r * 0.4, this._behind(this.exitPos));
      }
      this.lastBeepTime = now;
    }
  }

  nextLevel() {
    this.level += 1;
    // A chaos level of any kind (the clock is NOT reset): see _chaosNextLevel.
    if (this.chaosMode) { this._chaosNextLevel(); return; }
    if (this.ambienceChannel) this.ambienceChannel.fadeout(AMBIENCE_CROSSFADE * 1000);
    const amb = this._pickAmb('lab');
    this.ambienceChannel = this.audio.play(LABYRINTH_DRONES[amb], { loops: -1, volume: 0.8, fadeMs: AMBIENCE_CROSSFADE * 1000 });
    this.timeLeft += 7.0;
    this.generateLabyrinth();
    this.lastBeepSecond = -1;
  }

  // -------------------------------------------------------------- battle
  _difficultyLevel() {
    // Inside chaos mode each kind of level carries its own count: a battle is as
    // hard as the number of BATTLES played, a labyrinth as the labyrinths.
    if (this.chaosMode) return this.state === S.BATTLE ? this.battleLevel : this.labyrinthLevel;
    return this.state === S.BATTLE ? this.battleWave : this.level;
  }

  // True in standard battle mode, which has no levels and no exit. Chaos battles
  // end, hand you an exit, and keep the old halved scaling.
  _battleEndless() { return this.state === S.BATTLE && !this.chaosMode; }

  _battleTargetsNeeded() {
    // Battle mode's first wave has six (5.0.0), and no wave fewer; a chaos battle keeps its own count.
    // (9.1.47, Russell, 22 December 2026) A Chaos battle as many as Battle Mode's wave of that step: six at first. (3 + 0.6 a step until then.)
    return Math.max(BATTLE_FIRST_WAVE, 3 + Math.trunc(this._difficultyLevel() * 1.2));
  }

  _battleMaxConcurrent() {
    // Enemies come in turns, never all at once (5.0.0, Russell: so many came at
    // once that you could only fire ahead and behind, with no time to turn). How
    // many may be after you at once: one in waves 1 to 3 (the next appears only
    // after you shoot the current one), two in waves 4 to 6, three in 7 to 9,
    // and four, the most there will ever be, from wave 10. In chaos the count is
    // of the battles played in that run.
    return Math.min(BATTLE_AT_ONCE_MAX, 1 + Math.floor((Math.max(1, this._difficultyLevel()) - 1) / BATTLE_AT_ONCE_EVERY));
  }

  // Whether anything is after you right now. While a wave is on and nothing is
  // (the ones so far are shot and the next has not appeared), the clock waits
  // (5.0.0). A wave break's clock runs as it always did.
  _battleClockWaits() {
    if (this.obstacles.length) return false;
    return this._battleEndless() && !this.inWaveBreak;
  }

  _battleOpenBreak() {
    this.breakLastBeep = null;
    this.breakCreditsLeft = randint(...BATTLE_BREAK_CREDITS);
    this.waveBreakTimer = Math.max(BATTLE_BREAK_MIN, BATTLE_BREAK_START - (this.battleWave - 1) * BATTLE_BREAK_DECAY);
    this._battleRestock();
  }

  _battleRestock() {
    while (this.ammoPickups.length < BATTLE_MAX_PICKUPS) {
      const [lo, hi] = choice(BATTLE_PICKUP_BANDS);
      const p = new AmmoCartridge(this.playerPos, this.ammoPickups.map((q) => [q.x, q.y]), hi, null, lo, this.ammoPickups.map((q) => [q.x, q.y]));
      p.channel = this.audio.play('ammo_beacon', { loops: -1 });
      this.ammoPickups.push(p);
    }
  }

  _battleMaybeEmergency() {
    if (!this._battleEndless() || this.inWaveBreak || this.ammo > 0 || this.battleEmergencyUsed) return;
    if (this.battleWaveShots <= 0) return;
    const left = this._battleTargetsNeeded() - this.waveKills;
    if (left <= 0) return;
    this.battleEmergencyUsed = true;
    // (8.4.45: never beside a cartridge already on the floor, the break's one still untaken, say.)
    const p = new AmmoCartridge(this.playerPos, this.obstacles.map((o) => [o.x, o.y]),
      BATTLE_EMERGENCY_DIST[1], null, BATTLE_EMERGENCY_DIST[0], this.ammoPickups.map((q) => [q.x, q.y]));
    // Enough to finish the wave, every enemy still to come included, and never fewer
    // than three (2.0.0): one or two shots against a wave with ten to come was no rescue.
    p.shots = Math.max(BATTLE_EMERGENCY_MIN_SHOTS, left);
    p.emergency = true;
    p.channel = this.audio.play('ammo_beacon', { loops: -1 });
    this.ammoPickups.push(p);
  }

  _battleClearEmergency() {
    for (const p of this.ammoPickups.filter((q) => q.emergency)) {
      if (p.channel) p.channel.stop();
      this.ammoPickups.splice(this.ammoPickups.indexOf(p), 1);
    }
  }

  _battleSpawnCredit() {
    const [px, py] = this.playerPos;
    const enemies = this.obstacles.map((o) => [o.x, o.y]);
    for (let i = 0; i < 200; i++) {
      const tx = uniform(-39.0, 39.0);
      const ty = uniform(-39.0, 39.0);
      if (Math.hypot(tx - px, ty - py) < BATTLE_CREDIT_MIN_DIST) continue;
      if (enemies.some(([ex, ey]) => Math.hypot(tx - ex, ty - ey) < BATTLE_AMMO_CLEARANCE)) continue;
      this.timeCredit = new TimeCredit(tx, ty, true);
      this.timeCredit.channel = this.audio.play(this.timeCredit.beaconName, { loops: -1, volume: 0.0 });     // (10.0.22: silent until it is placed, at once below or in the level's first frame)
      this.breakCreditsLeft -= 1;
      return;
    }
  }

  _battleUpdateCredit() {
    const c = this.timeCredit;
    if (!c) return;
    const [l, r, dist] = this._battleLevels([c.x, c.y], BATTLE_CREDIT_GAIN * BATTLE_BEACON_BOOST);
    if (c.channel) c.channel.setVolume(l, r, this._behind([c.x, c.y]));
    if (dist < 3.0) {
      this.timeLeft += c.value;
      this.lastBeepSecond = -1;
      this.audio.play(c.soundName);
      if (c.channel) c.channel.stop();
      this.timeCredit = null;
    }
  }

  _battleClearCredit() {
    if (this.timeCredit && this.timeCredit.channel) this.timeCredit.channel.stop();
    this.timeCredit = null;
  }

  _battleLevels(target, gain = 1.0) {
    const dx = target[0] - this.playerPos[0];
    const dy = target[1] - this.playerPos[1];
    const dist = Math.hypot(dx, dy);
    const pan = dist > 0 ? dx / dist : 0.0;
    const vol = Math.max(0.12, 1.0 - dist / 40.0) * gain;
    // (6.0.0 review fix) The loudness is held to full, not each side: with a gain above
    // one (the island guardian) both sides reached full when it was near, and the 3D
    // sound, which reads the direction from the two, heard it straight ahead.
    const v = Math.min(1.0, vol);
    return [v * (1.0 - Math.max(0.0, pan)), v * (1.0 - Math.max(0.0, -pan)), dist];
  }

  _battleLocked() {
    let best = null; let bestD = Infinity;
    for (const o of this.obstacles) {
      // Centred ahead of you or directly behind, by the way you face (5.0.0).
      const [side] = this._rel([o.x, o.y]);
      const dist = Math.hypot(o.x - this.playerPos[0], o.y - this.playerPos[1]);
      if (dist <= 0) continue;
      if (Math.abs(side / dist) < BATTLE_AIM_PAN && dist < bestD) { best = o; bestD = dist; }
    }
    return best;
  }

  fireLaser() {
    // Once a chaos battle's exit is live the round is over: the click says there is
    // nothing left to shoot.
    if (this.battleExitActive) {
      this.audio.play('empty_click');
      return;
    }
    if (this.inWaveBreak || this.ammo <= 0) {
      this.audio.play('empty_click');
      return;
    }
    this.ammo -= 1;
    this.battleWaveShots += 1;
    this.audio.play('laser');
    const hit = this._battleLocked();
    if (hit) {
      const minDist = Math.hypot(hit.x - this.playerPos[0], hit.y - this.playerPos[1]);
      if (hit.channel) hit.channel.stop();
      this.obstacles.splice(this.obstacles.indexOf(hit), 1);
      this.kills += 1;
      this._later(minDist * 0.015, 'explosion', [hit.x, hit.y]);
      this._battleCheer(minDist * 0.015);
      this.waveKills += 1;
      // Chaos battles keep the old two second lull between trickled spawns.
      const totalNeeded = this._battleTargetsNeeded();
      if (!this._battleEndless() && !this.obstacles.length && this.kills < totalNeeded) {
        this.inWaveBreak = true;
        this.waveBreakTimer = 2.0;
      }
    }
  }

  updateBattleMode(dt) {
    if (this.isPaused) return;
    if (this.chaosMode && this.chaosHitGrace > 0) this.chaosHitGrace = Math.max(0, this.chaosHitGrace - dt);
    const steps = this.battleSteps;
    this.battleSteps = [];
    // In chaos mode the global run timer keeps ticking during battle levels.
    // (5.0.0: in Battle Mode the clock waits while a wave is on and nothing is after you; in Chaos too, until 10.0.15.)
    if (this.chaosMode) {
      if (this._advanceTimer(dt)) return;     // (10.0.15: between two enemies and on the way to the exit too)
      if (this.state !== S.BATTLE) return;
    }
    // Standard battle's own clock, which runs through the breaks as well.
    if (this._battleEndless()) {
      if (!this._battleClockWaits() && this._advanceTimer(dt)) return;
    }
    this.battleBeatTimer -= dt;
    if (this.battleBeatTimer <= 0) { this.battleBeatTimer = uniform(...BATTLE_BEAT_SWAP); this._battleSwapBeat(); }
    this._battleCrowdSurgeTick(dt);
    this.battleAmbTimer -= dt;
    if (this.battleAmbTimer <= 0) { this.battleAmbTimer = uniform(...BATTLE_AMB_SWAP); this._battleSwapAmb(); }

    let totalNeeded = this._battleTargetsNeeded();
    if (this._battleEndless()) {
      if (this.inWaveBreak) {
        this.waveBreakTimer -= dt;
        const left = Math.ceil(this.waveBreakTimer);
        if (left > 0 && left <= BATTLE_BREAK_COUNTDOWN && left !== this.breakLastBeep) {
          this.breakLastBeep = left;
          this.audio.play('countdown_high');
        }
        if (this.waveBreakTimer > 0) this._battleRestock();
        if (this.waveBreakTimer <= 0) {
          for (const p of this.ammoPickups) if (p.channel) p.channel.stop();
          this.ammoPickups = [];
          this._battleClearCredit();
          this.inWaveBreak = false;
          this.battleWave += 1;
          this.spawnedEnemies = 0;
          this.waveKills = 0;
          this.battleEmergencyUsed = false;
          this.battleWaveShots = 0;
          totalNeeded = this._battleTargetsNeeded();
          this.audio.play('wave_start');
          this._battleWaveRoar();
        }
      } else if (this.spawnedEnemies >= totalNeeded && !this.obstacles.length) {
        this.inWaveBreak = true;
        this._battleClearEmergency();
        this._battleClearCredit();
        this.audio.play('wave_clear');
        this._battleOpenBreak();
      }
    } else if (this.inWaveBreak) {
      // A chaos battle's two second lull.
      this.waveBreakTimer -= dt;
      if (this.waveBreakTimer <= 0) this.inWaveBreak = false;
    }
    const maxConcurrent = this._battleMaxConcurrent();

    // Battle mode credits, during wave breaks only.
    if (this._battleEndless() && this.inWaveBreak && this.waveBreakTimer > 0 && this.timeCredit === null && this.breakCreditsLeft > 0) this._battleSpawnCredit();

    if (!this.inWaveBreak && this.obstacles.length < maxConcurrent && this.spawnedEnemies < totalNeeded) {
      if (rand() < perFrameChance(0.03 + 0.01 * this._difficultyLevel(), dt)) {
        const active = this.obstacles.map((o) => o.soundIdx);
        const available = [...Array(10).keys()].filter((i) => !active.includes(i));
        if (available.length) {
          const o = new Obstacle(this.playerPos, this._difficultyLevel(), choice(available),
            this.ammoPickups.map((p) => [p.x, p.y]),
            this._battleEndless() ? 7.0 : 4.6, this._battleEndless() ? 0.13 : 0.065);
          o.channel = this.audio.play(o.soundName, { loops: -1 });
          // (10.0.21, the bug hunt) Its level and place at once: when another enemy struck in this same frame the loop below was
          // left before reaching it, and it sounded at full level in the middle of the head for a frame.
          if (o.channel) { const [nl, nr] = this._battleLevels([o.x, o.y]); o.channel.setVolume(nl, nr, this._behind([o.x, o.y])); }
          this.obstacles.push(o);
          this.spawnedEnemies += 1;
        }
      }
    }

    // Chaos battles only: one cartridge on the floor at a time, replaced as it is
    // taken, until the level's quota is met.
    if (!this._battleEndless() && this.ammoPickups.length < 1 && this.kills < totalNeeded) {
      const pickup = new AmmoCartridge(this.playerPos, this.obstacles.map((o) => [o.x, o.y]), null, null, null, this.ammoPickups.map((q) => [q.x, q.y]));
      pickup.channel = this.audio.play('ammo_beacon', { loops: -1 });
      this.ammoPickups.push(pickup);
      this.ammoSpawns += 1;
    }

    for (const o of this.obstacles) {
      const was = [o.x, o.y];
      let dist = o.update(this.playerPos, dt);
      for (const [a, b] of steps) dist = Math.min(dist, pointToSegment(was[0], was[1], a, b));
      const [l, r] = this._battleLevels([o.x, o.y]);
      if (o.channel) o.channel.setVolume(l, r, this._behind([o.x, o.y]));
      if (dist < 0.8) {
        // In chaos (web 6.3.0): it costs health instead of the run, and the enemy that
        // reached you is gone (counted as one of the level's), so it cannot hit twice.
        if (this.chaosMode) {
          if (this.chaosHitGrace > 0) continue;
          this.audio.play('player_hit');
          if (o.channel) o.channel.stop();
          this.obstacles.splice(this.obstacles.indexOf(o), 1);
          this.kills += 1;
          this._battleGroan();
          if (this._chaosHurt(this._chaosHitDamage(), 'hit')) return;
          break;
        }
        this.audio.play('player_hit');
        this.triggerGameOver();
        return;
      }
    }

    this._battleMaybeEmergency();

    for (const p of [...this.ammoPickups]) {
      const dist = Math.hypot(p.x - this.playerPos[0], p.y - this.playerPos[1]);
      const [l, r] = this._battleLevels([p.x, p.y], BATTLE_AMMO_GAIN);
      if (p.channel) p.channel.setVolume(l, r, this._behind([p.x, p.y]));
      if (dist < 3.0) {
        this.ammo += p.shots;
        this.audio.play('ammo');
        if (p.channel) p.channel.stop();
        this.ammoPickups.splice(this.ammoPickups.indexOf(p), 1);
      }
    }
    if (this._battleEndless()) this._battleUpdateCredit();
    else this._updateTimeCredit();     // a chaos battlefield credit

    // A chaos battle's exit: the quota shot AND nobody left alive. Standard battle
    // mode has no exit at all.
    if (!this._battleEndless() && this.kills >= totalNeeded && !this.obstacles.length && !this.battleExitActive) {
      this.battleExitActive = true;
      // (6.3.7, Russell, 22 November 2026: a cartridge already out stays until it is
      // taken, as a credit does; a chaos battle's shots carry to the next battle. No
      // new one appears: the quota is met.)
      // Exactly 40 steps away.
      let placed = false;
      for (let i = 0; i < 500; i++) {
        const ex = uniform(-39.0, 39.0);
        const ey = uniform(-39.0, 39.0);
        if (Math.hypot(ex - this.playerPos[0], ey - this.playerPos[1]) >= 40.0) { this.exitPos = [ex, ey]; placed = true; break; }
      }
      if (!placed) this.exitPos = [this.playerPos[0] >= 0 ? -39.0 : 39.0, this.playerPos[1] >= 0 ? -39.0 : 39.0];
      this.battleExitChannel = this.audio.play('exit_morse', { loops: -1 });
    }
    if (this.battleExitActive) {
      // The Morse signal is the exit's whole identity: no proximity beep on top.
      const [l, r, dist] = this._battleLevels(this.exitPos);
      if (this.battleExitChannel) this.battleExitChannel.setVolume(l, r, this._behind(this.exitPos));
      if (dist < 3.0) this.nextLevel();
    }
  }

  // -------------------------------------------------------------- the end of a run
  _stopRunSounds() {
    for (const ch of [this.ambienceChannel, this.beatChannel]) if (ch) ch.stop();
    if (this.timeCredit && this.timeCredit.channel) this.timeCredit.channel.stop();
    for (const o of this.obstacles) if (o.channel) o.channel.stop();
    for (const p of this.ammoPickups) if (p.channel) p.channel.stop();
    this.audio.stopAllLoops();
    this.obstacles = [];
    this.ammoPickups = [];
    this.timeCredit = null;
    this.ambienceChannel = this.beatChannel = null;
    for (const v of this.pausedVoices) v.stop();
    this.pausedVoices = [];
    this.isPaused = false;
    for (const m of MODES) if (m.stopAll) m.stopAll(this);
    // (8.4.47, bug review) A sound a mode was holding when the run ended (a character's line held while
    // they cried out, a ride's rush, a fall's scream) can never carry on now. Each mode lets go of its
    // own; any one that slipped through is stopped here, so that none stays held, silent, for the rest
    // of the visit, taking up a place among the sounds that may play at once.
    if (this.audio.live) for (const v of [...this.audio.live]) if (v.paused) v.stop();
    // (6.3.7) A run has ended: the next one starts on a fresh sound engine, made at
    // the first tap on the main menu (see freshSoundWanted and AudioEngine.fresh).
    this.soundStale = true;
  }

  // Asked by js/main.js at every tap and key press, before anything else hears it: whether the
  // game wants a fresh sound engine now. If it does, one is made inside that tap, and the game
  // moves into it the moment it has started (freshSoundDue, asked by the engine then).
  // (Web 8.2.0, Russell, 27 November 2026: "the static still keeps coming back. It's still
  // clearing when you pause it.") Nothing in the game's sound piles up over a run (measured:
  // sounds, nodes, panners and memory stay level over sixteen minutes of play), and what a pause
  // does that nothing else in a run does is have the phone's own voice speak, which restarts the
  // phone's sound output (7.0.0's finding). So, as Story Mode does in each chapter (7.5.3), every
  // run gets a fresh sound engine of its own once the one it has is FRESH_AFTER seconds old, at
  // the next tap or key press (a phone starts a new engine only inside a tap). The loops cross
  // over to the new engine in 40 milliseconds (js/audio.js FRESH_CROSSFADE); everything decoded
  // is kept.
  // (8.2.0 to 8.2.14 also asked for a quiet moment: no shot, footstep, chime or line sounding, at
  // the very instant of the tap. A busy mode hardly ever has one, and from 8.2.12, when only a
  // tap could ask, runs kept one engine throughout. Nothing is cut short by the change now, so
  // no quiet moment is asked for: each loop crosses over by itself and a sound of the moment
  // plays out in the old engine.)
  // (8.2.15 made the engine at any tap and kept it standing by until wanted, so the game moved
  // into an engine as old as the one it left, and the static stayed. 8.2.16: the engine is made
  // when it is wanted and moved into at once, as from 8.2.0 to 8.2.11.)
  // Wanted:
  // - in Story Mode, at its own moments (once a chapter, when Bella has finished speaking);
  // - in any other run, not paused: once the engine in use is FRESH_AFTER seconds old (at a
  //   touch, `touch`: FRESH_AFTER_TOUCH), or if the run began in the last run's engine (the
  //   menu's change below did not happen);
  // - on the main menu: after a run has ended (6.3.7), or once the engine is that old (8.2.16:
  //   so a run begun after a long while in the menus and the help starts fresh).
  freshSoundWanted(touch = false) {
    const md = this.mode;
    this._freshByTouch = !!touch;
    const old = !!(this.audio && this.audio.age >= (touch ? FRESH_AFTER_TOUCH : FRESH_AFTER));
    if (this.playing) {
      if (this.isPaused) return false;
      // (8.2.29, Russell, 29 November 2026, an iPhone, on 8.2.28's stop and start of the sound
      // after a voice line: "the gap happened and the static showed up immediately.") On an iPhone
      // and an iPad a run keeps the engine it began in, Story Mode's chapters too: a sound engine
      // started in the middle of a run is what brings the static there (js/audio.js resume). An
      // engine that has truly stopped is still replaced (AudioEngine.wake), on every device.
      // (8.2.30: on the main menu too, see below.)
      if (this.audio && this.audio.keepsEngine) return false;
      if (md && md.freshDue) return !!(md.freshWanted && md.freshWanted(this));   // (Story Mode chooses its own moments)
      return old || !!this.soundStale;
    }
    // (8.2.30, Russell, 29 November 2026, an iPhone, on 8.2.29: "We're getting somewhere, the
    // static appeared after about 5 to 10 minutes this time", where it had been two or three.)
    // 8.2.29 left the main menu's fresh engine after a run (6.3.7) in place. Its old engine is
    // closed eight seconds later, which is often in the first seconds of the next run: one more
    // engine made, and one more closed, around a run. On an iPhone and an iPad that is gone too:
    // one engine for as long as the page is open, replaced only if it has truly stopped.
    if (this.audio && this.audio.keepsEngine) return false;
    return this.state === S.MENU && (old || !!this.soundStale);
  }

  // Asked by the sound engine when the fresh engine it made has started: true once, and the
  // game moves into it.
  freshSoundDue() {
    if (!this.freshSoundWanted(this._freshByTouch)) return false;
    const md = this.mode;
    if (this.playing && md && md.freshDue) return !!md.freshDue(this);
    this.soundStale = false;
    return true;
  }

  // (10.0.22, Russell, 24 December 2026: "Fade them out quickly") The arena's cheers still going as a run ends: faded out, not
  // left roaring over the message.
  _battleCheersOut() { for (const v of [...this.audio.live]) if (v.busy && ROARS.includes(v.name)) v.fadeout(300); }

  triggerGameOver() {
    // (8.5.0) A Daily Challenge try ends its own way: a medal, never a high score (js/daily-run.js).
    if (this.daily) this._battleCheersOut();
    if (this.daily) { if (!this.daily.over) this._dailyGameOver(); return; }
    const mode = this.state;
    this.state = S.GAME_OVER;
    this.scores.flushStats();
    this._stopRunSounds();
    this._battleCheersOut();
    this._wake(false);
    let prevHigh; let isHigh; let scoreValue; let msg;
    // Another copy of the game may have set a record meanwhile.
    if (this.scores.refresh) this.scores.refresh();
    const m = runOwner(this) || modeOf(mode);
    if (m && m.finish) {
      // An added mode says what its run scored and opens its own message (r.key
      // and r.score; or r.custom with the whole message). The high score lines
      // below are the same for every mode; r.after is added after them.
      const r = m.finish(this, mode);
      if (r.custom) { this.tts.speak(r.message); return; }
      // (8.4.35) A run whose score was saved as it went is compared with the board from before it.
      const before = this._liveRunId === this.runId && this._liveBefore && (r.key in this._liveBefore) ? this._liveBefore[r.key] : null;
      prevHigh = before !== null ? before : (this.scores.scores[r.key] || 0);
      scoreValue = r.score;
      const wrote = this.scores.update(r.key, r.score);
      isHigh = before !== null ? (!this.scores.readFailed && r.score > before) : wrote;
      this._liveBefore = {};
      msg = r.message;
      this._finishAfter = r.after || '';
    } else if (mode === S.STANDARD) {
      prevHigh = this.scores.scores.standard || 0;
      scoreValue = this.level;
      isHigh = this.scores.update('standard', this.level);
      msg = `Game Over. You reached level ${this.level}. `;
    } else {
      prevHigh = this.scores.scores.battle || 0;
      scoreValue = this.kills;
      isHigh = this.scores.update('battle', this.kills);
      const opener = this.timeLeft <= 0 ? 'Time up.' : 'Game Over.';
      const how = this.inWaveBreak ? 'cleared' : 'reached';
      msg = `${opener} You shot down ${this.kills} ${plural(this.kills, 'enemy', 'enemies')} and ${how} wave ${this.battleWave}. `;
    }
    if (this.scores.readFailed) {
      // The saved boards could not be read this session: nothing is compared or
      // saved, so no record is claimed.
      msg += 'High scores could not be read this session, so this score is not saved. ';
    } else if (isHigh) {
      msg += prevHigh <= 0 ? `Your first high score for this mode: ${scoreValue}! ` : `New high score! You beat your previous best of ${prevHigh}. `;
    } else if (prevHigh <= 0) {
      msg += 'No high score yet for this mode. ';
    } else {
      msg += `Your high score is ${prevHigh}. `;
    }
    if (this._finishAfter) { msg += this._finishAfter; this._finishAfter = ''; }
    msg += 'Double tap to return to the menu.';
    this.tts.speak(msg);
  }

  // -------------------------------------------------------------- pause, help, quitting
  _pauseSounds() { this.pausedVoices = this.audio.pauseBeeps(); }

  _resumeSounds() {
    // (6.3.7) Every held sound carries on, whatever happens to any one of them, and the
    // list is always emptied: one that could not start again must not leave the rest
    // held for the whole level (the next pause holds only what is not held already).
    const held = this.pausedVoices;
    this.pausedVoices = [];
    for (const v of held) {
      try { v.resume(); } catch (e) { try { v.stop(); } catch (e2) { /* gone */ } }
    }
  }

  // Called when the page is hidden: the phone locked, another app, another tab.
  autoPause() {
    this.scores.flushStats();
    this._liveScoreTick(0, true);   // (8.4.35) the run's score so far, in case the page never comes back
    if (this.playing && !this.isPaused) {
      this.isPaused = true;
      this._pauseSounds();
      if (this.mode && this.mode.paused) this.mode.paused(this, true);
      this.tts.speak('Game paused. Tap with three fingers to resume.');
    }
  }

  _later(delay, name, at) {
    const run = this.runId;
    const fire = () => {
      if (this.runId !== run || this.state === S.MENU || this.state === S.GAME_OVER) return;
      if (this.isPaused || this.state === S.CONFIRM_EXIT || this.state === S.HELP) { setTimeout(fire, 250); return; }
      this.audio.play(name, { at });
    };
    setTimeout(fire, Math.max(0, delay) * 1000);
  }

  _openHelp() {
    this.prevState = this.state;
    if (this.playing) {
      this.helpWasPaused = this.isPaused;
      if (!this.isPaused) this._pauseSounds();
      // A mode may put something of its own away for the help (the compass).
      if (this.mode && this.mode.interrupted) this.mode.interrupted(this);
    }
    this.state = S.HELP;
    this.helpCat = null;
    this.helpGroup = null;
    this.helpGroupIndex = 0;
    this.helpCatIndex = 0;
    this.helpIndex = 0;
    this.tts.speak(`Help menu. Swipe up and down to choose a section, double tap to open it, triple tap to leave. ${this._helpGroupLine(0)}`);
  }

  _askQuit() {
    this.prevState = this.state;
    this.state = S.CONFIRM_EXIT;
    this.quitWasPaused = this.isPaused;
    if (!this.isPaused) this._pauseSounds();
    const held = modeOf(this.prevState);    // this.mode is null now: the state is the question
    if (held && held.hold) held.hold(this, true);
    this.confirmYes = false;
    this.tts.speak(this.daily ? 'Are you sure you want to end this Daily Challenge try? It will still count as one of today\'s tries. Swipe up or down to choose, then double tap. No.'
      : 'Are you sure you want to return to the main menu? Your score will not be saved. Swipe up or down to choose, then double tap. No.');
  }

  // (8.3.0) The help's three levels: the groups (General, Story Mode, Classic Modes, Dark Modes,
  // Ultimate Mode, Chaos Mode, Events); a group's modes, for a group of more than one; a mode's
  // topics, its demos among them. A group of one mode opens straight onto its topics.
  _helpGroupLine(i) {
    const g = this.helpList[i];
    const n = this.helpList.length;
    if (g.sections.length === 1) return `${g.name}. ${g.sections[0][1].length} topics. Section ${i + 1} of ${n}.`;
    return `${g.name}. ${g.sections.length} modes. Section ${i + 1} of ${n}.`;
  }

  _helpModeLine(gi, si) {
    const g = this.helpList[gi];
    const [name, items] = g.sections[si];
    return `${name}. ${items.length} topics. ${si + 1} of ${g.sections.length}.`;
  }

  _speakHelpCategory(moveSound = true, prefix = '') {
    if (moveSound) this.audio.play('menu_move');
    if (this.helpGroup !== null) this.tts.speak(prefix + this._helpModeLine(this.helpGroup, this.helpCatIndex));
    else this.tts.speak(prefix + this._helpGroupLine(this.helpGroupIndex));
  }

  // The section whose topics are open: [name, items].
  _helpSection() {
    if (!this.helpCat) return null;
    const [gi, si] = this.helpCat;
    return this.helpList[gi].sections[si];
  }

  _stopDemo() {
    if (this.audio.demoVoice) { this.audio.demoVoice.stop(); this.audio.demoVoice = null; }
  }

  _playHelpItem(prefix = '') {
    this._stopDemo();
    this.audio.play('menu_move');
    const [name, items] = this._helpSection();
    const sec = items[this.helpIndex];
    this.helpRoom = helpRoomFor(name);
    this.audio.setRoom(this._currentRoom());
    const sound = sec.sound;
    // (10.0.21, the bug hunt) A sound the game makes itself and has not made yet this visit (the wizard's wave of magic
    // was silent in the Help until a Wizard, Cursed Park or Story run had begun).
    if (sound && !this.audio.has(sound)) for (const m of MODES) { try { if (m.makeSounds) m.makeSounds(this); } catch (e) { /* made when a run begins */ } }
    if (sound) this.audio.prepare(sound);
    this.tts.speak(`${prefix}${sec.title}. ${sec.desc}`, {
      after: sound ? () => { if (this.state === S.HELP) this.audio.demoVoice = this.audio.play(sound, { rate: sec.rate || 1 }); } : null,
    });
  }

  _scoreLines() {
    const board = (k, label, fmt) => {
      const v = this.scores.scores[k] || 0;
      if (this.scores.readFailed) return `${label}: could not be read this session`;
      return v <= 0 ? `${label}: No score yet` : `${label}: ${fmt(v)}`;
    };
    // In the desktop's _score_lines order; a board it does not list goes after.
    // (8.2.0: Toy Memory, Battle's sub mode, right after Battle's board.)
    const order = ['toymemory', 'wizard', 'chaos', 'tower', 'drive', 'drive_distance', 'volcanic', 'island', 'findvoice', 'abyss', 'edge', 'park_attractions', 'monastery', 'cursed', 'museum', 'ship', 'ultimate'];
    const rank = (b) => (order.includes(b.key) ? order.indexOf(b.key) : order.length);
    const boards = MODES.flatMap((md) => md.boards || []).map((b, i) => [b, i])
      .sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([b]) => b);
    return [
      board('standard', 'Standard Mode', (v) => `Level ${v}`),
      board('battle', 'Battle Mode', (v) => `${v} ${plural(v, 'enemy', 'enemies')}`),
      ...boards.map((b) => board(b.key, b.label, (v) => b.fmt(v, this))),
      'Reset all high scores',
    ];
  }

  // (8.3.0) Back to the menu the run was started from: its group, if it is in one.
  _toMenu(prefix = null) {
    this.state = S.MENU;
    this._wake(false);
    this._refreshMenu();
    this.tts.speak((prefix === null ? this._menuPlace() : prefix) + this.menuOptions[this.menuIndex]);
    this._lbMaybeCeremony();     // (8.9.0) the week's ceremony, once, if it is due
  }

  // -------------------------------------------------------------- input
  input(g) {
    this.audio.resume();
    this.lastInputAt = performance.now();
    this._checkSound();
    // (8.5.0) A Daily Challenge mission's room is being unpacked: nothing to do until it starts.
    if (this.daily && this.state === 'events_menu') return;
    if (this.state === S.PRACTICE) { this._practiceInput(g); return; }
    if (this.state === S.KEY_TEST) { if (g === 'back' && this.braille) this.braille.endKeyTest(); return; }
    if (g === 'run_start' || g === 'back_start' || g === 'stride_end') { this._strideInput(g); return; }
    // A held turn's start and end (web 4.0.0, Ultimate Mode): the mode that turns
    // takes them itself. The end must reach it whatever the state is by then (a
    // finger may lift, or a key be let go, during a pause or the quit question).
    if (g === 'turn_left_start' || g === 'turn_right_start' || g === 'turn_end') {
      for (const md of MODES) if (md.turnInput) md.turnInput(this, g);
      this._turnInput(g);      // (the other modes that turn: the game's own, since 5.0.0)
      return;
    }
    for (const md of MODES) {
      const h = md.inputStates && md.inputStates[this.state];
      // (10.0.22, the bug hunt) The Help opens from the small menus too (Story Mode's chapters, Battle, Driving, The Abyss,
      // Events), as it does from the main menu; until now four taps, or H, did nothing there.
      if (h && g === 'help' && !this.playing && !this.eventPendingStart && !this.evPreparing) { this._openHelp(); return; }
      if (h) { h(this, g); return; }
    }

    // Help from the menu, or from a run (four taps reach here only while paused;
    // a keyboard's H works at any time, as on the computer).
    if (g === 'help' && (this.state === S.MENU || this.playing)) {
      const md0 = this.mode;
      // (8.2.12: never once the game is already paused; see _playInput.)
      if (!this.isPaused && md0 && md0.blockPause && md0.blockPause(this)) { this.audio.play('boundary'); return; }
      this._openHelp();
      return;
    }

    if (this.state === S.CONFIRM_EXIT) {
      const yes = g === 'yes' || (g === 'enter' && this.confirmYes);
      const no = g === 'no' || g === 'back' || (g === 'enter' && !this.confirmYes);
      if (g === 'up' || g === 'down') {
        this.confirmYes = !this.confirmYes;
        this.audio.play('menu_move');
        this.tts.speak(this.confirmYes ? (this.daily ? 'Yes, end this try.' : 'Yes, return to the main menu.') : 'No, go back.');
      } else if (yes && this.daily) {
        this._dailyLeave(true);       // (8.5.0) back to the Daily Challenge screen; the try still counts
      } else if (yes) {
        this.scores.flushStats();
        // (8.4.35) A run that is quit never counted on its board: what it saved as it went is taken back.
        if (this._liveRunId === this.runId && this._liveBefore && this.scores.putBack) {
          for (const [k, v] of Object.entries(this._liveBefore)) this.scores.putBack(k, v);
        }
        this._liveBefore = {};
        this._stopRunSounds();
        this.runId += 1;
        this.menuIndex = 0;
        this.menuGroup = null;
        this._toMenu('Returned to Main Menu. ');
      } else if (no) {
        this.state = this.prevState;
        if (this.mode && this.mode.hold) this.mode.hold(this, false);
        if (!this.quitWasPaused) {
          this._resumeSounds();
          this.tts.speak('Resuming.');
        } else {
          this.tts.speak('Still paused. Tap with three fingers to resume.');
        }
      }
      return;
    }

    if (this.playing && (g === 'back')) {
      // A gesture never sends this mid-run (only while paused); a keyboard's Escape does.
      this._askQuit();
      return;
    }

    switch (this.state) {
      case S.MENU: this._menuInput(g); return;
      case S.HELP: this._helpInput(g); return;
      case S.CONFIRM_RESET: this._resetInput(g); return;
      case S.HIGH_SCORES: this._scoresInput(g); return;
      case LB_STATE: this._lbInput(g); return;     // (8.9.0) the Weekly Leaderboard
      case S.GAME_OVER:
        if ((g === 'enter' || g === 'back') && this.daily) { this._dailyLeave(); return; }
        if (g === 'enter' || g === 'back') this._toMenu();
        return;
      default: break;
    }
    if (this.playing) this._playInput(g);
  }

  // If the phone has stopped the game's sound and it has not come back by the
  // time this gesture is over, say so (once in a while), and how to bring it back.
  // (8.2.12) Told by the sound engine's own sampled clock (`flowing`). It used to compare
  // two readings of the clock, each reading replacing the last: a slide up to run is two
  // gestures in one instant, so two of these checks ran back to back, the second read the
  // very clock value the first had just noted, took the sound for stopped while it played,
  // and the phone's own voice said so in the middle of a run (which itself dips the game's
  // sounds on an iPhone).
  _checkSound() {
    const a = this.audio;
    if (a.flowing) return;
    // (8.4.47) On an iPhone a hiccup is not answered (js/audio.js _hiccup), so this touch asked nothing of
    // the sound: there is nothing yet to have failed, and the phone's own voice must not speak in the
    // middle of a run for a hiccup that mends itself. Sound truly stopped is told at the next touch.
    if (a._hiccup) return;
    setTimeout(() => {
      const now = performance.now();
      if (a.flowing || now - (this.soundNoticeAt || -1e9) < 15000) return;
      this.soundNoticeAt = now;
      this.tts.speak('The game\'s sounds were stopped by your device. Tap the screen once to bring them back.', { interrupt: false });
    }, 900);
  }

  _menuInput(g) {
    const k = this.menuKeys[this.menuIndex];
    if (g === 'back') { if (this.menuGroup) { this.audio.play('menu_move'); this._menuCloseGroup(); } return; }
    if (g === 'up' || g === 'down') {
      const n = this.menuOptions.length;
      this.menuIndex = (this.menuIndex + (g === 'up' ? -1 : 1) + n) % n;
      this.audio.play('menu_move');
      this.tts.speak(this.menuOptions[this.menuIndex]);
    } else if ((g === 'left' || g === 'right') && k === 'rate') {
      this._changeRate(g === 'left' ? -1 : 1, false);
    } else if (g === 'enter') {
      this.audio.play('menu_move');
      if (this._menuGroups()[k]) this._menuOpenGroup(k);
      else if (k === 'back') this._menuCloseGroup();
      else if (k === 'standard') this.startGame(S.STANDARD);
      // (8.2.0, Russell, 27 November 2026: Battle Mode opens a small menu, Battle or Toy
      // Memory, and Back: js/modes/toymemory.js.)
      else if (k === 'battle') this.openBattleMenu();
      else if (k === 'scores') {
        this.state = S.HIGH_SCORES;
        this.scoreIndex = 0;
        this.tts.speak('High Scores Menu. Swipe up and down to hear scores. Double tap or triple tap to go back. ' + this._scoreLines()[0]);
      } else if (k === 'practice') this._startPractice();
      else if (k === 'weekly') this._lbOpen();     // (8.9.0)
      else if (k === 'leaderboards') this._lbToggle();
      else if (this._menuItems().some((i) => i.key === k)) this._menuItems().find((i) => i.key === k).select(this);
      else if (k === 'rate') this._changeRate(1, true);
      else if (k === 'speech' && this.braille) {
        const said = this.braille.toggleSpeech();
        this._refreshMenu();
        // (10.0.21, the bug hunt) "Speech off." is spoken although the voice has just been turned off, as braille.js always
        // meant: it was silenced by the very setting it announces, and a player with no Braille display heard nothing at all.
        this.tts.speak(said, { always: true });
      } else if (k === 'keytest' && this.braille) this._startKeyTest();
      else if (k === 'leave') {
        this.tts.speak('Leaving the game. You can turn your screen reader back on now.', { after: () => this.leave() });
        setTimeout(() => this.leave(), 6000);
      }
    }
  }

  // Windows: the Braille key test. Every key or Braille word that arrives is named,
  // until Escape; the game itself takes nothing meanwhile.
  _startKeyTest() {
    this.state = S.KEY_TEST;
    this.tts.speak('Braille key test. Press any key, or type on your Braille keyboard: the game says what arrives and what it understands. '
      + 'A letter typed in contracted Braille arrives as a word, such as have for H, and is read back with the letter it stands for. '
      + 'A key held down is reported once you let go, with how many times it arrived. Press Escape to finish.');
    this.braille.startKeyTest(() => {
      if (this.state !== S.KEY_TEST) return;
      this.state = S.MENU;
      this._refreshMenu();
      this.tts.speak('Key test finished. ' + this._menuPlace() + this.menuOptions[this.menuIndex]);
    });
  }

  _changeRate(step, wrap) {
    let lvl = this.tts.rateLevel + step;
    if (wrap) lvl = ((lvl - 1 + RATES.length) % RATES.length) + 1;
    lvl = Math.max(1, Math.min(RATES.length, lvl));
    this.tts.rateLevel = lvl;
    this.scores.settings.speechRate = lvl;
    this.scores.save();
    this._refreshMenu();
    this.audio.play('menu_move');
    this.tts.speak(`Speech rate ${lvl} of ${RATES.length}.`);
  }

  _helpInput(g) {
    const leave = () => {
      this._stopDemo();
      this.state = this.prevState;
      this.helpRoom = null;
      if (this.state === S.MENU) this.tts.speak(this._menuPlace() + this.menuOptions[this.menuIndex]);
      else if (!isRunState(this.state)) { const md = MODES.find((m) => m.statusFor && m.statusFor[this.state]); this.tts.speak(md ? md.statusFor[this.state](this) : ''); }     // (10.0.22: a small menu)
      else if (this.helpWasPaused) this.tts.speak('Still paused. Tap with three fingers to resume.');
      else { this._resumeSounds(); this.tts.speak('Resuming.'); }
    };
    const openTopics = (gi, si, prefix) => {
      this.helpCat = [gi, si];
      this.helpIndex = 0;
      const [name, items] = this._helpSection();
      // The desktop's key handler and its _play_help_item each play the click.
      this.audio.play('menu_move');
      this._playHelpItem(`${prefix}${name}. ${items.length} topics. `);
    };
    if (this.helpCat === null && this.helpGroup === null) {
      // The groups.
      const n = this.helpList.length;
      if (g === 'back') leave();
      else if (g === 'up' || g === 'down') {
        this.helpGroupIndex = (this.helpGroupIndex + (g === 'up' ? -1 : 1) + n) % n;
        this._speakHelpCategory();
      } else if (g === 'enter') {
        const grp = this.helpList[this.helpGroupIndex];
        if (grp.sections.length === 1) { openTopics(this.helpGroupIndex, 0, ''); return; }
        this.helpGroup = this.helpGroupIndex;
        this.helpCatIndex = 0;
        this.audio.play('menu_move');
        this.tts.speak(`${grp.name}. ${grp.sections.length} modes. ${this._helpModeLine(this.helpGroup, 0)}`);
      }
      return;
    }
    if (this.helpCat === null) {
      // A group's modes.
      const grp = this.helpList[this.helpGroup];
      const n = grp.sections.length;
      if (g === 'back') {
        this.helpGroup = null;
        this.audio.play('menu_move');
        this._speakHelpCategory(false, 'Sections. ');
      } else if (g === 'up' || g === 'down') {
        this.helpCatIndex = (this.helpCatIndex + (g === 'up' ? -1 : 1) + n) % n;
        this._speakHelpCategory();
      } else if (g === 'enter') openTopics(this.helpGroup, this.helpCatIndex, '');
      return;
    }
    // A mode's topics.
    const items = this._helpSection()[1];
    if (g === 'back') {
      this._stopDemo();
      this.helpCat = null;
      this.helpRoom = null;
      this.audio.play('menu_move');
      this._speakHelpCategory(false, this.helpGroup !== null ? `${this.helpList[this.helpGroup].name}. ` : 'Sections. ');
    } else if (g === 'up' || g === 'down') {
      this.helpIndex = (this.helpIndex + (g === 'up' ? -1 : 1) + items.length) % items.length;
      this._playHelpItem();
    }
  }

  _scoresInput(g) {
    const lines = this._scoreLines();
    if (g === 'enter' && this.scoreIndex === lines.length - 1) {
      this.state = S.CONFIRM_RESET;
      this.confirmYes = false;
      this.tts.speak('Reset all high scores? Every board goes back to the beginning and this cannot be undone. Swipe up or down to choose, then double tap. No.');
    } else if (g === 'enter' || g === 'back') {
      this.menuGroup = null;
      this.menuIndex = Math.max(0, this._menuTop().indexOf('scores'));
      this._toMenu();
    } else if (g === 'up' || g === 'down') {
      this.scoreIndex = g === 'up' ? Math.max(0, this.scoreIndex - 1) : Math.min(lines.length - 1, this.scoreIndex + 1);
      this.audio.play('menu_move');
      this.tts.speak(lines[this.scoreIndex]);
    }
  }

  _resetInput(g) {
    const yes = g === 'yes' || (g === 'enter' && this.confirmYes);
    const no = g === 'no' || g === 'back' || (g === 'enter' && !this.confirmYes);
    if (g === 'up' || g === 'down') {
      this.confirmYes = !this.confirmYes;
      this.audio.play('menu_move');
      this.tts.speak(this.confirmYes ? 'Yes, reset everything.' : 'No, keep my scores.');
    } else if (yes) {
      this.state = S.HIGH_SCORES;
      this.scoreIndex = 0;
      if (this.scores.readFailed) {
        // The file could not be read, so it cannot be written either: the saved
        // scores are kept safe, and nothing is claimed.
        this.tts.speak('High scores cannot be changed this session, because the file could not '
          + 'be read. Nothing was reset. Restart the game to try again.');
        return;
      }
      this.scores.reset();
      this.audio.play('explosion');
      this.tts.speak('All high scores reset. ' + this._scoreLines()[0]);
    } else if (no) {
      this.state = S.HIGH_SCORES;
      this.tts.speak('Cancelled. Nothing was reset.');
    }
  }

  _playInput(g) {
    // A mode can refuse the pause for a moment (the desktop's elevator ride:
    // P and H only give the boundary buzz).
    const blocker = this.mode;
    // (8.2.12) Never once the game is already paused: a ride or a fall that the page itself
    // paused (the phone locked, another app: autoPause asks no mode) could not be resumed,
    // the three-finger tap being refused too, and the run could only be quit.
    if ((g === 'pause' || g === 'help') && !this.isPaused && blocker && blocker.blockPause && blocker.blockPause(this)) {
      this.audio.play('boundary');
      return;
    }
    if (g === 'pause') {
      this.isPaused = !this.isPaused;
      // A mode may hold or restart something of its own with the pause (Ultimate
      // Mode's world fade).
      if (blocker && blocker.paused) blocker.paused(this, this.isPaused);
      if (this.isPaused) this._turnStop();
      if (this.isPaused) {
        this._pauseSounds();
        this.tts.speak('Game paused. Tap with three fingers to resume. Triple tap to quit, or tap four times for help.');
      } else {
        this._resumeSounds();
        this.tts.speak('Game resumed.');
      }
      return;
    }
    if (this.isPaused) return;
    const md = this.mode;
    if (md && md.input) { md.input(this, g); return; }
    if (g === 'clock') {
      this.tts.speak(timeLeftLine(this.timeLeft));
      return;
    }
    if (this.state === S.BATTLE) {
      if (g === 'space') { this.fireLaser(); return; }
      if (g === 'enter') {
        if (!this._battleEndless()) {
          // A chaos battle: the health, shots and items, and the run's points, as on every level there (9.1.32).
          this._report('', true);
          return;
        }
        const left = Math.max(0, this._battleTargetsNeeded() - this.waveKills);
        const shots = `${this.ammo} shot${this.ammo === 1 ? '' : 's'}. ${this.kills} down. `;
        // (Bug sweep, 6 December 2026: "1 second", not "1 seconds"; and the break's seconds as its countdown
        // beeps count them, rounded up: a break opening at 52 said 53.)
        const secs = spokenTime;
        const clock = spokenTime(Math.trunc(Math.max(0, this.timeLeft)));
        if (this.inWaveBreak) this.tts.speak(`${shots}Wave break, ${secs(Math.max(1, Math.ceil(this.waveBreakTimer)))}. Clock ${clock}.${this._facingTail()}`);
        else this.tts.speak(`${shots}Wave ${this.battleWave}, ${left} left. Clock ${clock}.${this._facingTail()}`);
        return;
      }
    }
    if (this.state === S.STANDARD && g === 'enter') {
      // The report: in a labyrinth, the clock (and in chaos, the points).
      this._report(timeLeftLine(this.timeLeft));
      return;
    }

    // 5.0.0: you turn where you stand, and walk the way you face (js/turning.js).
    if (g === 'left' || g === 'right') { this._turnQuick(g === 'right' ? 1 : -1); return; }
    if (g !== 'up' && g !== 'down') return;
    const f = forwardOf(this.tn.face);
    const dir = g === 'up' ? f : [-f[0], -f[1]];
    this.playerFacing = f;
    if (this.state === S.STANDARD) {
      // A labyrinth: squares one step wide. A wall stops you; met at a slant, you
      // slide along it, in silence (as in Ultimate Mode since 4.1.2). Two walls
      // that touch only at their corners, with floor beyond: faced at a slant, you
      // fit through the gap (as in Ultimate Mode since 6.1.0; here from 6.3.0,
      // Russell, 20 November 2026: the walls are scattered squares, as there).
      const gs = this.gridSize;
      const cell = (p) => [Math.round(p[0]), Math.round(p[1])];
      const open = (p) => { const [cx, cy] = cell(p); return !(gs && (Math.abs(cx) > gs || Math.abs(cy) > gs)) && !this.grid.has(key(cx, cy)); };
      const w = walkStep([...this.playerPos], dir, LAB_STEP, open, cell, (cx, cy) => [cx, cy], LAB_STEP / 3, true);
      if (w.moved <= 0) {
        // (The wall is heard where it stands: the middle of the square in your way.)
        this.audio.play('wall', { at: w.hit ? cell(w.hit) : [this.playerPos[0] + dir[0], this.playerPos[1] + dir[1]] });
        return;
      }
      this.playerPos = w.pos;
      this._playStep();
      if (Math.round(w.pos[0]) === this.exitPos[0] && Math.round(w.pos[1]) === this.exitPos[1]) this.nextLevel();
    } else {
      const w = this._walkArena(dir, ARENA_STEP);
      if (w) this.battleSteps.push(w);
    }
  }

  // One step across an open floor (the arena, a tower floor, an island, the
  // seabed), the way `dir` points. The edge stops you: walked straight at, the
  // boundary buzzes and you stay put, as always; met at a slant, the part of the
  // step that runs along the edge carries on, in silence (as a labyrinth's wall
  // does). Returns [from, to], or null when the step went nowhere.
  _walkArena(dir, step, lim = this.arenaLimit, { sound = true } = {}) {
    const from = [...this.playerPos];
    const nx = from[0] + dir[0] * step; const ny = from[1] + dir[1] * step;
    const okx = nx >= -lim && nx <= lim; const oky = ny >= -lim && ny <= lim;
    const to = [okx ? nx : from[0], oky ? ny : from[1]];
    if ((!okx || !oky) && Math.hypot(to[0] - from[0], to[1] - from[1]) < step * 0.25) { this.audio.play('boundary'); return null; }
    this.playerPos = to;
    if (sound) this._playStep();
    return [from, to];
  }

  // (10.2.0: a place of the wizard's final round may have a floor of its own.)
  _playStep() {
    const own = this.state === 'wizard' && this.cp && this.cp.ult && this.cp.place && this.cp.place.steps;
    this.audio.play(choice(own && this.audio.has(own[0]) ? own : STEPS));
  }

  // Phones have no T, so a report in a mode with a clock and no clock of its own in
  // the report (driving, and chaos's battles, roads, towers and islands) ends with it.
  _clockTail() {
    return ` Clock ${spokenTime(Math.trunc(Math.max(0, this.timeLeft)))}.`;
  }

  // Enter's report (the desktop's _report). In chaos mode every report ends with the
  // run's points, since that is the score the run is played for.
  _report(text, clock = false) {
    // Chaos's one health bar (web 6.3.0), in every level that does not already say it.
    if (this.chaosMode && this.state !== S.TOWER && this.state !== 'ultimate') text = text.trimEnd() + ` ${this.towerHp} health. ${this._chaosSupplies()}`;
    if (clock) text = text.trimEnd() + this._clockTail();
    if (this.chaosMode) text = text.trimEnd() + ` ${(this.chaosPoints || 0) + (this.islandPoints || 0)} points total.`;
    this.tts.speak(text.trimEnd() + this._facingTail());
  }

  // -------------------------------------------------------------- turning (web 5.0.0)
  // Standard, Battle, Tower, Island and Chaos's walking levels turn with you, on
  // the code Ultimate Mode has turned on since 4.0.0 (js/turning.js): a flick or
  // one press of an arrow is a quick turn of 30 degrees, a slide or a held arrow
  // turns for as long as it is held, a step goes the way you face, and the
  // listener turns (AudioEngine.setFacing), so every sound sweeps round with you.
  // Driving, chaos's roads and an elevator ride do not turn (events do, since 9.1.0): north
  // stays ahead there. Ultimate Mode keeps the way it faces for itself.
  _turnsNow() {
    if (!this.playing) return false;
    if (this.state === S.STANDARD || this.state === S.BATTLE) return true;
    const md = this.mode;
    return !!(md && md.turns && md.turns(this));
  }

  // Whether turning waits a moment: the pause after a tower climb (5.2.0), and (9.1.0) after an
  // event's climb to its next level, room or round.
  // (9.1.4) And whenever the mode says so (holdTurn): The Abyss, while its report is being read.
  _turnHeld() {
    if (this.climbHold > 0 || (this.state === 'event' && this.evClimbHold > 0)) return true;
    const md = this.mode;
    return !!(md && md.holdTurn && md.holdTurn(this));
  }

  _face(angle, instant = false) {
    this.tn.face = snapFace(angle);
    this.playerFacing = forwardOf(this.tn.face);
    this.audio.setFacing(this.tn.face, instant);
  }

  _turnQuick(dir) {
    if (!this._turnsNow() || this.isPaused || this._turnHeld()) { this.tn.turnWas = null; return; }
    turnQuick(this.tn, dir);
  }

  // The start and the end of a held turn. The end is taken whatever else is going
  // on (a finger may lift during a pause); a start only in play.
  _turnInput(g) {
    if (g === 'turn_end') { turnEnd(this.tn); return; }
    // (5.2.0: no turning during the pause after a tower climb, as no walking.)
    if (!this._turnsNow() || this.isPaused || this._turnHeld()) return;
    turnStart(this.tn, g === 'turn_right_start' ? 1 : -1, (a) => this._face(a));
  }

  _turnStop() { turnStop(this.tn, (a, instant) => this._face(a, instant)); }

  // Every frame: the turn under way, and the listener kept facing the way the
  // mode says (north wherever nothing turns).
  _tickTurn(dt) {
    const a = this.audio;
    if (a.spatial) return;                       // World Survival Mode: its own
    const on = this._turnsNow();
    a.turns = on;
    if (!on) {
      if (this.tn.turn) this._turnStop();
      // In a run where nothing turns (a road, an event), north is ahead, and a
      // walking level that follows begins facing north. An elevator ride keeps
      // the way you faced (the mode says: keepFacing), so the shore does not
      // swing round as the doors close. Outside a run (help, the quit question)
      // nothing is touched: you come back facing as you did.
      const md = this.mode;
      if (this.playing && !this.isPaused && !(md && md.keepFacing && md.keepFacing(this))) {
        this.tn.face = 0;
        if (a.facing !== 0) a.setFacing(0, true);
      }
      return;
    }
    if (this.isPaused) { if (this.tn.turn) this._turnStop(); return; }
    // 5.2.0: during the pause after a tower climb nothing moves, turning included:
    // a turn under way stops where it is (a quick one lands), and a held arrow or
    // finger has to be pressed again once the next floor has begun, as a run does.
    if (this._turnHeld()) { if (this.tn.turn) this._turnStop(); return; }
    if (a.facing !== this.tn.face) a.setFacing(this.tn.face, true);
    updateTurn(this.tn, dt, {
      face: (ang, instant) => this._face(ang, instant),
      // The tick of a main direction as you pass it or land on it (north the
      // higher one), and the softer click of a quick turn landing between two.
      tick: (k) => this.audio.play(((k % 4) + 4) % 4 === 0 ? 'ut_tick_north' : 'ut_tick', { volume: TICK_LEVEL, send: TURN_SEND }),
      click: () => this.audio.play('ut_click', { volume: CLICK_LEVEL, send: TURN_SEND }),
    });
  }

  // The way you face, as a unit vector in the world ([east, south]); north wherever nothing turns.
  // (11.5.1) Where a thing you have just walked onto in an event is heard: right in front of you (it lies anywhere in its square, beside you
  // or behind you as often as not).
  _ahead(d = 1.5) { const f = this._forward(); return [this.playerPos[0] + f[0] * d, this.playerPos[1] + f[1] * d]; }
  _forward() { return forwardOf(this._turnsNow() ? this.tn.face : 0); }

  // A place as you meet it: [to your right, ahead of you], by the way you face
  // (north, wherever nothing turns).
  _rel(pos) { return relTo(this._turnsNow() ? this.tn.face : 0, this.playerPos, pos); }

  // The way a place lies from you in the world ([east, south], a unit vector):
  // what the sound engine places a sound played there by (AudioEngine.relOf).
  _relDir(pos) {
    const dx = pos[0] - this.playerPos[0]; const dy = pos[1] - this.playerPos[1];
    const d = Math.hypot(dx, dy);
    return d > 1e-6 ? [dx / d, dy / d] : null;
  }

  // The end of a report in a mode that turns: the way you face.
  _facingTail() { return this._turnsNow() ? ` Facing ${facingWord(this.tn.face)}.` : ''; }

  // -------------------------------------------------------------- running and walking back
  // On a touch screen (web 1.2.0): slide up and hold to run, forward, at
  // RUN_STEPS_PER_MINUTE; slide down and hold (web 1.4.0) to walk backwards at
  // BACK_STEPS_PER_MINUTE. Each step is the mode's own Up or Down step, exactly as
  // a swipe makes it, so every mode and event treats it as it always has. Only
  // lifting the finger ends it (stride_end); it also stops by itself (Russell's
  // decisions) at a wall or the arena's edge, when a new level, floor, island or
  // room begins, and whenever the run is paused or over. Turning is unchanged.

  // Where the run is, so that a new level can be told from a step.
  _strideSig() {
    const md = this.mode;
    return [this.state, this.chaosMode, this.level, this.towerNumber, this.towerFloor, this.islandNumber,
      this.islandPhase, !!this.islandRide, this.evLevel, this.mRoom, this.runId,
      md && md.strideSig ? md.strideSig(this) : ''].join('|');
  }

  // Whether holding may repeat steps now: in a run, not paused, not driving, and
  // not where Up and Down are answers rather than steps (a reflex event), nor
  // where the mode says not (Ultimate Mode's compass and elevator).
  _canStride() {
    if (!this.playing || this.isPaused) return false;
    const md = this.mode;
    const gm = md && md.gestureMode ? md.gestureMode(this) : null;
    if (gm && gm !== 'run') return false;
    if (this.ev && this.ev.mission === 'reflex') return false;
    if (md && md.blockStride && md.blockStride(this)) return false;
    return true;
  }

  // One step of a run or a backward walk; false when it did not carry on as an
  // ordinary step (a wall, the edge, a new level, the end of the run).
  _strideStep(dir) {
    const before = [...this.playerPos];
    const sig = this._strideSig();
    // (While the step is made, a mode can tell a run's step from a swipe's:
    // Ultimate Mode's pool, where a run is swimming. Web 4.1.0.)
    this.strideStepping = dir;
    try { this.input(dir); } finally { this.strideStepping = null; }
    if (!this.playing || this.isPaused || this._strideSig() !== sig) return false;
    // (A mode where forward is not always north says for itself whether the step
    // carried on: Ultimate Mode, where you walk the way you face.)
    const md = this.mode;
    if (md && md.strideMoved) return md.strideMoved(this, before, dir);
    if (this._turnsNow()) {
      // A step goes the way you face: it carried on if it moved you (sliding
      // along a wall counts; stopped by one, the run ends).
      const d = Math.hypot(this.playerPos[0] - before[0], this.playerPos[1] - before[1]);
      return d > 0.2 && d < 3.5;
    }
    const dx = this.playerPos[0] - before[0];
    const dy = this.playerPos[1] - before[1];
    const moved = dir === 'up' ? -dy : dy;
    return Math.abs(dx) < 1e-6 && moved > 0.5 && moved < 3.5;
  }

  _strideInput(g) {
    if (g === 'stride_end') { this.stride = null; return; }
    const dir = g === 'run_start' ? 'up' : 'down';
    this.stride = null;
    if (!this._canStride()) {
      // A slide is still the swipe it starts with (a reflex answer, say).
      this.input(dir);
      return;
    }
    if (this._strideStep(dir)) {
      this.stride = { dir, every: 60 / (dir === 'up' ? RUN_STEPS_PER_MINUTE : BACK_STEPS_PER_MINUTE), t: 0 };
    }
  }

  _tickStride(dt) {
    const s = this.stride;
    if (!s) return;
    if (!this._canStride()) { this.stride = null; return; }
    s.t += dt;
    if (s.t + 1e-9 < s.every) return;
    s.t -= s.every;
    if (!this._strideStep(s.dir)) this.stride = null;
  }

  // -------------------------------------------------------------- gesture practice
  _startPractice() {
    this.state = S.PRACTICE;
    this.practiceBackAt = 0;
    this.scores.settings.practiced = true;
    this.scores.save();
    this.tts.speak('Gesture practice. Try any gesture and the game says what it felt. '
      + 'Swipe in four directions, slide up and hold, slide down and hold, slide left or right and keep your finger down, hold a finger still, double tap, triple tap, tap four times, tap with two fingers or with three. '
      + 'Triple tap twice in a row to leave, or wait twenty seconds.');
  }

  _practiceInput(g) {
    const names = {
      up: 'Swipe up.', down: 'Swipe down.',
      left: 'Swipe left. In the modes that turn, that is a quick turn to the left.', right: 'Swipe right. In the modes that turn, that is a quick turn to the right.',
      enter: 'Double tap. Choose, like Enter.', help: 'Four taps. Help.', tap: 'One tap. It does nothing.',
      space: 'Two-finger tap. Fire, like Space.', pause: 'Three-finger tap. Pause and resume.',
      clock: 'T. The clock.', yes: 'Y. Yes.', no: 'N. No.',
      hold: 'Held still for one second. In World Survival Mode only, that turns the compass on or off.',
      compass: 'C. The compass, in World Survival Mode.',
      // (9.1.0) The sidestep, in events.
      side_left: 'Two-finger swipe left. In an event, a step to your left without turning.',
      side_right: 'Two-finger swipe right. In an event, a step to your right without turning.',
    };
    if (g === 'back') {
      const now = performance.now();
      if (now - this.practiceBackAt < 4000) {
        this.menuIndex = this._menuGoto('practice');
        this._toMenu('Gesture practice closed. ');
        return;
      }
      this.practiceBackAt = now;
      this.audio.play('menu_move');
      this.tts.speak('Triple tap. Back. Triple tap again to leave practice.');
      return;
    }
    this.practiceBackAt = 0;
    // Slide up and hold, slide down and hold, and lifting (web 1.2.0 and 1.4.0). A
    // slide that lifts within one step is a plain swipe, as it is in a run.
    if (g === 'run_start' || g === 'back_start') {
      const up = g === 'run_start';
      clearTimeout(this.practiceRunTimer);
      this.practiceRunDir = up ? 'up' : 'down';
      this.practiceRunTimer = setTimeout(() => {
        this.practiceRunTimer = null;
        if (this.state !== S.PRACTICE) return;
        this.audio.play('menu_move');
        this.tts.speak(up
          ? 'Slide up and hold. In a run, you run forward until you lift your finger.'
          : 'Slide down and hold. In a run, you walk backwards until you lift your finger.');
      }, 60000 / (up ? RUN_STEPS_PER_MINUTE : BACK_STEPS_PER_MINUTE));
      return;
    }
    if (g === 'stride_end') {
      this.audio.play('menu_move');
      if (this.practiceRunTimer) {
        clearTimeout(this.practiceRunTimer);
        this.practiceRunTimer = null;
        this.tts.speak(names[this.practiceRunDir || 'up']);
      } else this.tts.speak('Lifted. In a run, that stops you.');
      return;
    }
    // Slide left or right and hold (web 4.0.0): the gestures say when a slide has
    // become a hold; a slide that lifts before that is a plain swipe.
    if (g === 'turn_left_start' || g === 'turn_right_start') {
      this.audio.play('menu_move');
      this.tts.speak(`Slide ${g === 'turn_left_start' ? 'left' : 'right'} and keep your finger down. In the modes that turn, you keep turning ${g === 'turn_left_start' ? 'left' : 'right'} until you lift your finger.`);
      return;
    }
    if (g === 'turn_end') {
      this.audio.play('menu_move');
      this.tts.speak('Lifted. In the modes that turn, that stops your turn exactly there.');
      return;
    }
    this.audio.play('menu_move');
    this.tts.speak(names[g] || g);
  }

  // -------------------------------------------------------------- the room
  _syncRoom() { this.audio.setRoom(this._currentRoom()); }

  _currentRoom() {
    const md = this.mode;
    if (md && md.room) return md.room(this, this.state);
    if (this.state === S.STANDARD) return 'lab';
    if (this.state === S.BATTLE) return 'battle';
    if (this.state === S.HELP) return this.helpRoom;
    return null;
  }

  _updateReverb(dt) {
    if (this.state === S.CONFIRM_EXIT) return;
    const inHelpFromGame = this.state === S.HELP && isRunState(this.prevState);
    if (inHelpFromGame && this.helpSavedRoomGain === null) {
      this.helpSavedRoomGain = [this.audio.roomGain, this.audio.roomLean];
      this.audio.roomGain = 1.0; this.audio.roomLean = 0.0;
    } else if (!inHelpFromGame && this.helpSavedRoomGain !== null) {
      [this.audio.roomGain, this.audio.roomLean] = this.helpSavedRoomGain;
      this.helpSavedRoomGain = null;
    }
    const room = this._currentRoom();
    this.audio.setRoom(room);
    this.reverbTick += dt;
    if (this.reverbTick < REVERB_REFRESH) return;
    let tick = this.reverbTick;
    this.reverbTick = 0;
    let gain = 1.0; let lean = 0.0;
    if (room === 'lab') [gain, lean] = this._labSurroundings();
    else if (room === 'battle') [gain, lean] = this._arenaSurroundings();
    if (this.mode && this.mode.surroundings) {
      // A third value, when given, replaces the easing step (the desktop's road
      // uses 1.0: the tunnel's own fade is already smooth, so it applies at once).
      const sr = this.mode.surroundings(this, null, room);
      [gain, lean] = sr;
      if (sr.length > 2) tick = sr[2];
    }
    if (this.state === S.HELP) { gain = 1.0; lean = 0.0; }
    if (this.isPaused || inHelpFromGame) return;
    this.audio.setSurroundings(gain, lean, tick);
  }

  _behind(pos) {
    const md = this.mode;
    if (md && md.behind) { const b = md.behind(this, pos); if (b !== undefined) return b; }
    const dx = pos[0] - this.playerPos[0];
    const dy = pos[1] - this.playerPos[1];
    const dist = Math.hypot(dx, dy);
    if (dist <= 1e-6 || dy <= 0) return 0.0;
    return Math.min(1.0, Math.pow(dy / dist, BEHIND_CURVE));
  }

  _sourceEffect(pos) {
    const room = this._currentRoom();
    if (this.mode && this.mode.surroundings) return this.mode.surroundings(this, pos, room);
    if (room === 'lab') return this._labSurroundings(pos);
    if (room === 'battle') return this._arenaSurroundings(pos);
    return [1.0, 0.0];
  }

  _labSurroundings(pos = null) {
    if (!this.grid.size) return [1.0, 0.0];
    const p = pos || this.playerPos;
    const x = Math.round(p[0]); const y = Math.round(p[1]);
    let around = 0;
    for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) if ((dx || dy) && this.grid.has(key(x + dx, y + dy))) around += 1;
    const near = Math.min(1.0, around / 4.0);
    const gain = REVERB_GAIN_OPEN + (REVERB_GAIN_WALL - REVERB_GAIN_OPEN) * near;
    const wl = this.grid.has(key(x - 1, y));
    const wr = this.grid.has(key(x + 1, y));
    let lean = 0.0;
    if (wl && !wr) lean = -REVERB_LEAN_MAX;
    else if (wr && !wl) lean = REVERB_LEAN_MAX;
    return [gain, lean];
  }

  _arenaSurroundings(pos = null) {
    const limit = this.arenaLimit;
    if (limit <= 0) return [1.0, 0.0];
    const p = pos || this.playerPos;
    const nearX = Math.max(0.0, 1.0 - (limit - Math.abs(p[0])) / REVERB_WALL_RANGE);
    const nearY = Math.max(0.0, 1.0 - (limit - Math.abs(p[1])) / REVERB_WALL_RANGE);
    const near = Math.min(1.0, Math.max(nearX, nearY));
    const gain = REVERB_GAIN_OPEN + (REVERB_GAIN_WALL - REVERB_GAIN_OPEN) * near;
    const lean = nearX > 0 ? REVERB_LEAN_MAX * nearX * (p[0] > 0 ? 1.0 : -1.0) : 0.0;
    return [gain, lean];
  }

  // -------------------------------------------------------------- the screen stays on during a run
  async _wake(on) {
    try {
      if (on && !this.wakeLock && navigator.wakeLock) {
        this.wakeLock = await navigator.wakeLock.request('screen');
        this.wakeLock.addEventListener('release', () => { this.wakeLock = null; });
      } else if (!on && this.wakeLock) {
        await this.wakeLock.release();
        this.wakeLock = null;
      }
    } catch (e) { /* not allowed here: the phone's own sleep setting applies */ }
  }

  // The key the stats (web 1.1.0) count this run under: chaos for the whole of a
  // chaos run, whatever level it is in; otherwise the mode of the state.
  _statsKey() {
    if (this.chaosMode) return 'chaos';
    // (8.3.0) A mode whose run passes through another's state (The Cursed Park's free park).
    const owner = runOwner(this);
    if (owner && owner.statKey) return owner.statKey;
    if (this.state === S.STANDARD) return 'standard';
    if (this.state === S.BATTLE) return 'battle';
    const m = modeOf(this.state);
    if (m && m.statKey) return m.statKey;      // (8.0.0: The Edge, which has no menu entry of its own)
    return m && m.menu && m.menu[0] ? ({ events: 'event' }[m.menu[0].key] || m.menu[0].key) : null;
  }

  // Runs started and seconds played, per mode (web 1.1.0): a run is counted when
  // it starts; time counts inside a run and not while paused.
  _countStats(dt) {
    if (!this.playing) return;
    if (this.runId !== this._statsRunId) {
      this._statsRunId = this.runId;
      this._statsMode = this._statsKey();
      this.scores.runStarted(this._statsMode);
    }
    if (!this.isPaused && this._statsMode) this.scores.addPlayTime(this._statsMode, dt);
    this._liveScoreTick(dt);
  }

  // (8.4.35, Russell, 6 December 2026: a long run of Ultimate Mode crashed the page, and the score
  // he had played for was not saved, since a score was written only at the game over.) A mode
  // with `liveScore(game)` -> { key, score } (Ultimate Mode, Island Mode) has the run's score
  // written to its board as it goes: every LIVE_SCORE_EVERY seconds of play, and when the page is
  // hidden. The board's value from before the run is kept (_liveBefore), so the game over still
  // compares the run with your best from before it, and says "New high score" as it did.
  _liveScoreTick(dt, now = false) {
    if (this.runId !== this._liveRunId) { this._liveRunId = this.runId; this._liveBefore = {}; this._liveWait = LIVE_SCORE_EVERY; }
    if (!this.playing || this.scores.readFailed || this.daily) return;     // (8.5.0: never in a Daily Challenge)
    if (!now) { if (this.isPaused) return; this._liveWait -= dt; if (this._liveWait > 0) return; }
    this._liveWait = LIVE_SCORE_EVERY;
    const m = runOwner(this) || modeOf(this.state === S.HELP || this.state === S.CONFIRM_EXIT ? this.prevState : this.state);
    const r = m && m.liveScore ? m.liveScore(this) : null;
    if (!r || !r.key || !(r.score > 0)) return;
    if (this.scores.refresh) this.scores.refresh();
    if (!(r.key in this._liveBefore)) {
      if (r.score <= (this.scores.scores[r.key] || 0)) return;
      this._liveBefore[r.key] = this.scores.scores[r.key] || 0;
    }
    this.scores.update(r.key, r.score);
  }

  // -------------------------------------------------------------- one frame
  frame(dt) {
    this._countStats(dt);
    // (8.2.0) The level of the game's sounds for the mode being played (LOUD_STATES).
    // (8.2.0 to 8.2.15 also counted the play on this sound engine here; 8.2.16 goes by the
    // engine's own age: freshSoundWanted.)
    const au = this.audio;
    const lead = (this.state === S.HELP || this.state === S.CONFIRM_EXIT) ? this.prevState : this.state;
    // (8.4.48) The Cursed Park too, once more than five rides hunt at once (cursedpark.js crowdedPark).
    // (9.0.8, Russell, 10 December 2026: "the static appears on ultimate mode after a certain amount of time
    // ... look at how static is dealt with with the rest of the code and then apply it to ultimate mode and
    // make sure it's applied to ultimate chaos mode too".) Measured over a whole run played in real time, as
    // 8.2.0 measured Battle Mode: in Ultimate's battle areas the game's sounds added together kept the
    // limiter at work 89 percent of the time (Battle Mode's own, before its trim: 40 to 85), in its toy rooms
    // and the abyss below the Edge about 30, on the drive 23; and over the whole run 9 to 41 percent of the
    // time from the eighth minute, as the danger climbs. With this trim the same minutes measured 0 to 2.
    // So Ultimate Mode plays quieter too, as Battle Mode and Driving do: its worlds, Chaos's worlds (the
    // same state) and its final round (Wizard's state, cp.ult). Bella's voice is not in the mix, so she is
    // exactly as loud as before.
    const ultimateRun = lead === 'ultimate' || (lead === 'wizard' && this.cp && this.cp.ult);
    if (au && au.setLoud) au.setLoud(LOUD_STATES.has(lead) || ultimateRun || (lead === 'cursed' && crowdedPark(this.cp)));
    // (8.2.9, Russell, 27 November 2026: in Volcanic Caves the sound sometimes stopped until he tapped.
    // There a finger may stay on the throttle for a long time, and only a lift (a tap) used to ask the
    // phone for the sound back: AudioEngine.wake.) During a run, sound whose clock has stopped for
    // more than a second is asked to resume at once, at most every two seconds, with no tap needed.
    // (A phone that refuses without a touch is asked again at the next tap, as before.)
    if (au && this.playing && !this.isPaused && au.ctx && !au.flowing) {
      const now = performance.now();
      this._silentSince = this._silentSince || now;
      if (now - this._silentSince > 1000 && now - (this._resumeAskedAt || 0) > 2000) {
        this._resumeAskedAt = now;
        try { au.ctx.resume().catch(() => {}); } catch (e) { /* asked again at the next tap */ }
      }
    } else this._silentSince = 0;
    const md = this.mode;
    const gm = md && md.gestureMode ? md.gestureMode(this) : null;
    this.gestures.setMode(this.playing && !this.isPaused ? (gm || 'run') : this.state === S.PRACTICE ? 'practice' : 'menu');
    // A finger held still is the compass only where the mode asks (Ultimate
    // Mode), and in Gesture Practice, which names it.
    this.gestures.holdCompass = this.state === S.PRACTICE
      || !!(this.playing && !this.isPaused && md && md.holdGesture && md.holdGesture(this));
    // Sliding left or right and holding is a held turn only where the mode asks
    // (Ultimate Mode, web 4.0.0), and in Gesture Practice, which names it. There
    // a keyboard's held arrows turn and run too.
    this.gestures.turnHold = this.state === S.PRACTICE
      || !!(this.playing && !this.isPaused && ((md && md.turnGesture && md.turnGesture(this)) || this._turnsNow()));
    // (9.1.0) A two-finger swipe left or right, or Shift with the left or right arrow, is a step to
    // the side only where the mode asks (an event that turns), and in Gesture Practice.
    this.gestures.sideStep = this.state === S.PRACTICE
      || !!(this.playing && !this.isPaused && md && md.sideStep && md.sideStep(this));
    this._tickTurn(dt);
    if (this.state === S.PRACTICE && performance.now() - (this.lastInputAt || 0) > 20000) {
      this.menuIndex = this._menuGoto('practice');
      this._toMenu('Gesture practice closed. ');
    }
    this._updateReverb(dt);
    if (this.state === S.STANDARD) this.updateStandardMode(dt);
    else if (this.state === S.BATTLE) this.updateBattleMode(dt);
    else if (md && md.update) md.update(this, dt);
    if (this.chaosMode && this.playing && !this.isPaused) this.chaosPlayed = (this.chaosPlayed || 0) + dt;     // (9.1.32) how hard the next level is goes by it (chaos.js _chaosStep)
    if (this.chaosMode) this._chaosCreditFrame(dt);     // (9.1.32) a credit on any kind of level (10.0.0: and the next one)
    for (const m of MODES) if (m.tick) m.tick(this, dt);
    if (this.daily) this._dailyTick(dt);    // (8.5.0) the Daily Challenge: done yet?
    this._tickStride(dt);
    this.view(this._statusLine());
  }

  _statusLine() {
    const md = (this.playing && runOwner(this)) || this.mode;
    if (md && md.status) return md.status(this) + (this.isPaused ? ' Paused.' : '');
    for (const m of MODES) if (m.statusFor && m.statusFor[this.state]) return m.statusFor[this.state](this);
    switch (this.state) {
      case S.STANDARD: return `Standard Mode. Level ${this.level}. ${timeLeftLine(this.timeLeft)}${this.isPaused ? ' Paused.' : ''}`;
      case S.BATTLE: return `Battle Mode. Wave ${this.battleWave}. ${this.kills} down. ${this.ammo} shots. ${timeLeftLine(this.timeLeft)}${this.isPaused ? ' Paused.' : ''}`;
      case S.MENU: return 'Main Menu: ' + this.menuOptions[this.menuIndex];
      case S.HELP: return 'Help';
      case S.HIGH_SCORES: return 'High Scores';
      case S.GAME_OVER: return 'Game Over';
      case S.CONFIRM_EXIT: return 'Return to the main menu?';
      case S.CONFIRM_RESET: return 'Reset all high scores?';
      case S.PRACTICE: return 'Gesture Practice';
      case S.KEY_TEST: return 'Braille Key Test';
      case LB_STATE: return 'Weekly Leaderboard';
      default: return '';
    }
  }
}

export const STATES = S;

// Each added mode's methods become the game's own (written with the desktop's
// names, in camelCase, so they read like the desktop code).
for (const m of MODES) if (m.mixin) Object.assign(Game.prototype, m.mixin);
Object.assign(Game.prototype, DailyRun);
Object.assign(Game.prototype, LB_MIXIN);     // (8.9.0) the leaderboards (js/leaderboard-menu.js)
