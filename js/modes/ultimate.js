// Ultimate Mode (web 2.0.0): the hardest mode in the game, made for the web
// alone, from Russell's design of 8 November 2026 (the plan document "Endless
// Labyrinth Web: Ultimate Mode Plan"). Chaos tests switching between modes
// against the clock; this tests survival: how long you can last in one huge,
// mixed world, heard in binaural 3D (the browser's HRTF panning, see audio.js).
//
// The world (ultimate/world.js) is five to ten areas of five kinds, each keeping
// its home mode's sounds: labyrinths (walls, navigation), islands (a shore, sand
// underfoot, an elevator down to the seabed, chasers), tower areas (throwers that
// race you for items and throw them), battle areas (chasers you shoot) and event
// areas (the event backgrounds; no enemies: the safe zones). It regenerates every
// two minutes, with a spoken warning at 15
// seconds and Battle's countdown over the last 5, fading out, and a new world
// there at once, with 5 safe seconds. There is no clock on the run: it ends
// when health runs out. Points come from kills, pickups and credits, times a
// survival multiplier that rises with every world survived. Every number marked
// "tune" is a starting value for Russell to judge by ear.
//
// Enemies never leave their areas. Ammo and tower items are carried everywhere
// and have no limit; an item is thrown only in a tower area (until web 3.3.0 the
// items belonged to the tower area they were found in). A compass (hold a
// finger still for a second; C on a keyboard) points along the walkable route to
// the nearest safe zone with a centred beep, highest toward the way to go, while
// the world is muffled and nothing can move; it says how far the leg runs.
//
// Web 4.0.0 (Russell, 11 November 2026): the world turns with you. Until then
// north was always ahead, and a swipe both faced you and stepped you. Now the
// facing is an angle: a swipe left or right is a quick turn to the next main
// direction, a held turn is free and stops where you let go, a step goes exactly
// where you face (walls stop you; at a slant you slide along them), the aim is
// the front quarter, and the compass turns you for real. The sound engine turns
// the listener (AudioEngine.setFacing), so every placed sound sweeps round with
// the turn. See "turning" below.
//
// Russell's first play test (8 November 2026, night) set: every world three
// minutes; areas one and a half times bigger with neighbours heard only near their
// borders; one rival per tower area; one chaser per battle or island area at first,
// never more than six; slower chasers and two seconds between strikes; the compass
// speaking its leg; the lift's hum silent in the car; and the area echoes, which a
// string-against-number lookup had left silent.
//
// Web 9.0.0 (Russell's decisions of 9 December 2026; the project note "Ultimate Mode:
// every mode's areas"): every other mode of the game is an area of the world now. To
// the five old kinds come nine new ones: a road (Driving), a volcanic cave, an abyss,
// the Edge, a museum, a water park, the Cursed Park's rides, a toy room (Toy Memory)
// and a voice area (Find the Voice); the wizard stays the final round. A world holds
// 8 to 12 areas (ultimate/kinds.js) and lasts three to five minutes (9.0.4); a run is fifteen
// minutes, with the same climb of danger stretched over it. Every new danger costs
// what any hit costs. Everything in the new areas pays once a world; only enemies and
// cursed rides keep paying. Water slides are in water park areas only. The clocks
// wait while a character tells you a story line and you stand within three steps of
// them. A Chaos world is a small world of three or four areas, a minute or two long,
// with no points multiplier. The new areas' own code is in ultimate/areas.js and
// ultimate/areas/: no other mode's code is touched, only its sounds are used.

import { clockCalls, moreTime, spokenTime, timeLeftLine } from '../clock.js';     // (10.0.12) one voice for every clock
import { apartFrom } from '../ammo-spacing.js';
import { TowerEnemy, TowerItem, TowerProjectile, volleySpread, TOWER_DRONES } from './tower.js';
import { addMade, aliasRecording, ensureCopies } from './events/sounds.js';
import { knockSound } from './events/blocks.js';
import { HELP_SECTIONS, HELP_DEMOS } from './ultimate/help.js';
import { loadCast, castFor, CastVoices, pickStory, noteHeard } from './ultimate/cast.js';
import { sayLocatable } from './findvoice-guide.js';
import { RULES } from '../sound-rules.js';
import {
  makeWorld, makeSeabed, CELL, AREA_CELLS, key, cellOf, posOf, isFloor, areaAt, nearestPointOf, leakPoint, gapDistance, throughGap, busRoad, echoMix,
  randomFloor, routeToward,
} from './ultimate/world.js';
import { KIND_NAMES, FIGHTING, OLD_KINDS } from './ultimate/kinds.js';
import { BIG_HEALTH_CREDITS, CHAOS_CREDIT_BEACON, CHEST_COINS, chaosCreditCoins, creditBeacon, creditCoins, pickChaosCredit, pickHealthCredit, POTION_BEACON } from './chaos-credits.js';     // (9.1.32)
import { AREAS, areaMixin, makeAreaSounds } from './ultimate/areas.js';
import { PARK_SEND } from './ultimate/areas/park.js';
import { ARRIVE_SAFE } from './ultimate/areas/common.js';
import { TOY_WORLD_LEAST } from './ultimate/areas/toys.js';
import { healthLeft } from '../left.js';

import {
  DEG, TWO_PI, QUARTER, TURN_SLOW, TURN_FAST, TURN_EASE, TURN_STEP, TURN_STEPS, TURN_QUICK, TURN_LIMIT, TURN_BRIEF,
  TICK_LEVEL, CLICK_LEVEL, TURN_SEND, SLIDE_MIN, STEP_SAMPLE, COMPASS_DIRS, FACING_WORDS, MAIN_WORDS,
  wrapAngle, mainIndex, snapFace, forwardOf, facingWord, turnQuick, turnStart, turnEnd, turnStop, updateTurn,
  walkStep as walkSquares,
} from '../turning.js';
export {
  QUARTER, TURN_SLOW, TURN_FAST, TURN_EASE, TURN_STEP, TURN_STEPS, TURN_QUICK, TURN_LIMIT, TURN_BRIEF,
  TICK_LEVEL, CLICK_LEVEL, SLIDE_MIN, STEP_SAMPLE, FACING_WORDS, MAIN_WORDS,
};

export const STATE = 'ultimate';
export const BOARD = 'ultimate';

// ------------------------------------------------------------------ the numbers (tune)
// How long a world lasts: drawn at random for every world, between these (Russell,
// 8 Nov, web 3.1.0: no fixed length, and nothing says how long is left; the only
// warning is the five-second countdown. Two, three and five minutes were tried).
// Web 6.0.0 (Russell, 19 November 2026): two to five minutes (was one to four).
// Web 8.4.34 (Russell, 6 December 2026: a run lasted over 20 minutes and only four worlds; "20 minutes
// for a game is quite long"): a minute and a half to three, so a run passes through more worlds and its
// multiplier climbs sooner; Chaos's world stages too.
// Web 8.4.35 (Russell, 6 December 2026: a run still went past 20 minutes, and so long that the page
// crashed): a run now has a clock (RUN_SECONDS, below), and with it worlds of 45 to 90 seconds, so a
// full run passes through seven to thirteen worlds rather than the same few. Chaos's world stages too.
// Web 8.4.39 (Russell, 7 December 2026): slightly longer, a minute to two minutes (about five to ten worlds a run).
// Web 9.0.0 (Russell, 9 December 2026): with every mode's areas in a world, two to four minutes in
// Ultimate Mode (about four to seven worlds a run). Chaos's worlds keep a minute to two: the two modes
// have their own lengths now (until 9.0.0 both read WORLD_SECONDS, [60, 120]).
// Web 9.0.4 (Russell, 10 December 2026): too little time to find the areas from the other modes: three to
// five minutes in Ultimate Mode (about three or four worlds in the fifteen minutes, which stay), two to three
// in a Chaos world; and the compass now leads to the nearest area not yet finished (_utRouteTarget).
// (10.1.0, Russell, 24 December 2026: "3 to 5 minutes is way too long for a world regeneration. What if it was 30 seconds to a
// minute and then the world areas were much smaller and then chaos mode would match that") Thirty seconds to a minute, about
// twenty worlds a run, of four to six areas 17 steps across; and two rules of the clocks, both his:
// - every clock waits while there is nothing you can do (_utHelpless): the elevator, the bus, the slide, a fall, a drop;
// - a world does not end while you are busy in a place of its own (_utBusy): the seabed, a drive, a cave, a dive, the abyss
//   below the Edge; the run's clock and the Chaos clock go on. WORLD_WAIT seconds of that a world, all visits together ("if the
//   user stays down on the seabed for the full 15 minutes, then they could cheat"); then the five beeps, and it takes you with it.
export const WORLD_SECONDS = [30, 60];
export const WORLD_WAIT = 30;
const BUSY_SUBS = ['drive', 'cave', 'dive', 'below'];
// (9.1.32, Russell, 20 December 2026: "it can match the regular ultimate worlds exactly") A Chaos world is
// a world of Ultimate Mode now: as long, as large, with the same bus rides and the same rise of danger.
// (9.0.0 to 9.1.31: three or four areas for two to three minutes.)
// The run's clock (8.4.35, Russell): ten minutes, counting down whatever you pick up (nothing adds to
// it; he chose a plain countdown). Its time left is said every three minutes, then every minute from
// four minutes left, with Battle's countdown beep every second over the last fifteen; then "Time up."
// The worlds' own five-beep count (countdown_high) never comes in the run's last RUN_LAST_WORLD
// seconds: a world that would end then lasts to the end of the run, so the two counts never meet.
// Not in Chaos's world stages, which run on the chaos clock.
// Web 9.0.0 (Russell): fifteen minutes (ten until then); the time left is said every three minutes,
// then every minute from four, as his rule of 8.4.35 has it: at 12, 9, 6, 4, 3, 2 and 1 minutes left.
export const RUN_SECONDS = 900;
export const RUN_SAY_FAR = [12, 9, 6];          // minutes; from four down every minute, and then thirty seconds (js/clock.js)
export const RUN_LAST_WORLD = 20;
// The final round (8.4.38, Russell, 7 December 2026): when the run's ten minutes are up, the wizard of The
// Cursed Park appears for one last round, in his own open arena (the world fades away): his fight as in
// Wizard Mode (js/modes/cursedpark.js, cp.ult), with the run's own health, laser and ammo (cartridges of
// three to six when you have none). You begin with FINAL_SHOTS shots at the least (10.0.11). (8.4.39, Russell: no clock at
// all in the fight; 8.4.38 gave it 90 seconds.) His bolt costs FINAL_BOLT health, a ride FINAL_RIDE; no potions. Every hit
// is worth FINAL_HIT_POINTS times your multiplier, and beating him FINAL_WIN_POINTS times it. The run then ends: in triumph,
// or with your health. Not in Chaos's worlds (they end with the chaos clock).
// (10.2.0, Russell, 24 December 2026: "I want to make the battle more intense, cause right now all you're doing is just
// shooting and reloading") He chose three stages, each harder in its own way, in place of a hundred hits all alike; between two
// of them the wizard tears the world down, and the next is fought somewhere else (FINAL_PLACES, two drawn for every run).
// `every`: seconds from one bolt to the next; `rise`: how long his chant rises; `rides`: seconds from one of his rides
// destroyed to the next, never two at once; `twin`: the false wizard (cursedpark.js _cpTwinPlace); `line`: what he says first.
export const FINAL_STAGES = [
  { hits: 20, speed: 5.25, every: 5.0, rise: 3.0, rides: [10, 10] },
  { hits: 20, speed: 5.25, every: 5.0, rise: 3.0, rides: [10, 10], twin: true, line: 'second' },     // (11.0.0, Russell: ten seconds as in the first, "so that way it's predictable"; 14 in 10.2.0)
  { hits: 20, speed: 6.0, every: 5.0, rise: 3.0, rides: [8, 8], line: 'last' },     // (11.2.0, Russell: "the third stage is practically almost impossible ... the length of the chant cannot change in any stage": 2.25 of every 3.75, and rides six seconds apart, until then)
];
export const FINAL_HITS = FINAL_STAGES.reduce((n, s) => n + s.hits, 0);     // 60 (100 from 8.9.10, 50 from 8.4.41, 20 in 8.4.38)
// Where the second and third stages are: a background of the worlds, its echo (audio.js setRoom; null, open air: none), its
// level (each brought to about the same loudness, a little over the Wizard battle's own backgrounds) and its floor. None with
// voices or thunder in it, which could be taken for his chant or his bolt.
export const FINAL_PLACES = [
  { amb: 'evt_amb_cathedral', room: 'cathedral', level: 0.45 },
  { amb: 'evt_amb_ice_cave', room: 'cathedral', level: 1.0, steps: ['step_ice_1', 'step_ice_2', 'step_ice_3', 'step_ice_4'] },
  { amb: 'evt_amb_cave_drips', room: 'cathedral', level: 1.0 },
  { amb: 'vc_air', room: 'lab', level: 0.63 },          // a volcanic cave
  { amb: 'evt_amb_howling_wind', room: null, level: 1.0 },          // the edge of an abyss
  { amb: 'evt_amb_haunted_house', room: 'hall', level: 0.55 },
  { amb: 'evt_amb_space', room: 'hall', level: 0.4 },
];
export const FINAL_SHOTS = 15;                  // (10.0.11, Russell, 23 December 2026: his choice; what the run left you, until then, which could be none)
export const FINAL_BOLT = 25;
export const FINAL_RIDE = 15;
export const FINAL_HIT_POINTS = 40;              // (10.2.0: 25 until then; sixty hits and his fall come to what a hundred did, 3000 times your multiplier)
export const FINAL_WIN_POINTS = 600;
export const FINAL_TAUNT = 0.35;                // (8.4.39) a hit on you: this chance of a taunt from him
export const COUNT_FROM = 5;                    // Battle's countdown over the last seconds
export const NO_SPAWN_FROM = 3;                 // nothing new appears in the last seconds
export const FADE_OUT = 2.0;                    // the old world fades over its last two seconds
export const SILENCE = 0;                       // between worlds: none, the next world fills in the moment the count reaches zero (was 0.6)
export const FADE_IN = 0.5;                     // the new world's rise (was 1.0)
export const SAFE_SECONDS = 3.0;                // after a new world fades in (10.1.0: with worlds of half a minute; 5.0 until then)
export const EASY_SECONDS = 120;                // the easy stretch
export const START_HP = 100;
// What a run begins with in hand, drawn afresh for every run (Russell, 10 Nov:
// about ten shots and about three items, so you can defend yourself from the
// first moment; picked at random, close to those). Until web 3.3.0 a run began
// with neither.
export const START_AMMO = [8, 12];
export const START_ITEMS = [2, 4];
export const DAMAGE_START = 5;                  // a hit in the easy stretch
export const DAMAGE_CAP = 15;                   // (11.5.1, Russell, 29 December 2026: "the maximum health that anything can take is 15 instead of 25, because ... a player that's new to this mode needs to be able to adapt to it", in Chaos's worlds too; the wizard's bolt keeps its 25, FINAL_BOLT, he chose; 25 in 11.5.0, 30 before) death takes at least seven hits
export const DAMAGE_PER_MINUTE = 4 / 3;         // after the easy stretch, of the run's time as the danger reads it (_utT): 5 to 15 over 7.5 of those minutes, full by about six and a half minutes of a run
export const ENEMIES_EASY = [1, 2];             // chasers per battle or island area in the easy stretch (1 to 1 until 9 Nov; Russell: a bit more)
export const ENEMIES_MAX = 3;                  // (8.4.39, Russell: full at about nine and a half minutes; 8 until then)                   // chasers in one area (10, then 6 until 9 Nov); a tower area always has one thrower (10.1.0: an area has a quarter of the floor it had, so as crowded as before; 10 until then)
export const ENEMIES_PER_MINUTE = 0.3;          // (8.4.39: 1 to 10 over 7.5 minutes) 2.0 in 8.4.34;          // the base count rises this fast after the easy stretch (8.4.34, Russell: twice as fast; 1.0 until then) (10.1.0: 1 to 3 over the same time; 1.2 until then)
export const SPEED_RISE = 0.25;                 // speed multiplier added over SPEED_RISE_MINUTES
export const SPEED_RISE_MINUTES = 10;
export const SPEED_WELL = 1.02;                 // a world done well: enemies this much faster (10.1.0: about twenty worlds a run, not four; 1.10 until then)
export const SPEED_CAP = 1.5;
export const WELL_POINTS = 20;                  // doing well in a world: at least this many base points... (10.1.0: a shorter world; 60 until then)
export const WELL_DAMAGE = 5;                  // ...with no more damage than this (10.1.0: a shorter world; 25 until then)
export const CHASER_TOUCH = 1.6;
export const CHASER_PUSH = 12.0;                // a chaser that struck is set back this far (10.1.0: a smaller area; 15.0 until then)
// Web 6.3.3 (Russell, 21 November 2026: late in a run, "there's so many enemies, I can't
// even get around them, I'm always stuck at a wall"). With up to ENEMIES_MAX chasers
// in an area all coming straight at you, they closed in from every side and pinned you.
// Now at most CHASERS_AT_ONCE of an area's chasers come for you at once (hunters woken
// by glass count among them), the nearest waiting ones first; the rest wait their turn,
// wandering their area at least CHASER_KEEP_OFF from you, and never strike. Shoot one
// and the next comes, as Battle Mode's waves do. They still get faster and hit harder.
export const CHASERS_AT_ONCE = 2;     // (10.1.0: fewer of them, in a smaller place; 3 until then)
// (8.4.40, Russell, 7 December 2026: "still fairly easy" by ten minutes; he asked for it 2.5 times harder, and
// chose two levers for it: more chasers at once and faster enemies. Ultimate Mode only: Chaos's world stages
// keep CHASERS_AT_ONCE, SPEED_RISE and SPEED_CAP.) After the easy stretch, the chasers that may come for you
// at once grow from three to ULT_CHASERS_AT_ONCE_MAX, and enemy speed rises by up to ULT_SPEED_RISE, both
// in a straight line to ULT_PEAK_SECONDS; the speed ceiling (worlds done well included) is ULT_SPEED_CAP.
// (8.4.41, Russell: three times, not 2.5: nine at once by ten minutes (was 7), 75% faster (was 60%),
// ceiling 2.1 (was 1.9); and the tower thrower takes ULT_THROWER_HITS_MAX hits by ten minutes.)
export const ULT_CHASERS_AT_ONCE_MAX = 3;     // (10.1.0: every one there is, at the peak; 9 until then)
export const ULT_SPEED_RISE = 0.75;
export const ULT_SPEED_CAP = 2.1;
// (8.4.41, Russell: "by eight or nine minutes ... the enemy is only taking three hits until it's dead. It
// should probably take like 11 or 12.") In Ultimate Mode a tower thrower takes one hit in the easy stretch,
// then more in a straight line to ULT_THROWER_HITS_MAX at ten minutes: 4 at four minutes, 7 at six, 9 at
// eight, 11 at about nine and a quarter, 12 at ten. Chaos's worlds keep THROWER_HITS_MINUTES.
export const ULT_THROWER_HITS_MAX = 4;     // (10.1.0: one that takes twelve could never be brought down before the world ended; 12 until then)
export const ULT_PEAK_SECONDS = 600;
// Web 9.0.0 (Russell: "the same climb stretched over the longer run", the same peak as before). In
// Ultimate Mode every measure of danger reads the run's time divided by this (_utT): the easy stretch is
// three minutes, a hit costs the most and the areas hold the most enemies at about 14:15, and the speed,
// the chasers at once and the thrower's hits peak at fifteen minutes. Chaos's worlds read the time as it is.
// (10.0.19, Russell, 23 December 2026: "make the survival mode two times harder with these health credits added in". What a hit costs,
// the chasers at once and their speed, multiplied and averaged over the whole run, come to 2.1 times what they were when the climb is
// twice as fast, he chose: easy for a minute and a half, a hit costs the most at about 7:08, everything is at its peak by seven and a half
// minutes, and it stays there. No single number is higher than before.)
// (11.2.0, Russell, 24 December 2026: "it does need to be two times harder ... the enemies, they're too slow ... when there are at
// least four minutes on the clock, it should be insanely difficult, and it should only keep getting tighter and tighter until you
// fight the wizard".) The climb above is done by seven minutes, not seven and a half; and it no longer stops there: _utRage goes from
// 0 at seven minutes to 1 at the end. What had made it easy: since 10.1.0's small worlds three chasers come at once at the most, not
// nine, as slow as ever. Now they have a speed of their own (ULT_CHASER_SPEEDS), a fourth comes, and one shot is sooner replaced.
// What a hit costs, times the chasers at once, times their speed, averaged over the run, is two and a half times what it was. No hit costs more than 30, still.
// (11.5.0, Russell, 29 December 2026: "by minute 7, it is way too brutal ... that should be at the 12-minute mark"; "the enemies are way
// too fast. You don't even have enough time to turn and shoot before health is taken"; and, asked how fast: "you have to turn and center
// the enemy in your ears like that's the thing".) One climb, done at twelve minutes, and level from there to the wizard: the easy stretch is
// two minutes and twenty-four seconds, and 11.2.0's second climb past the peak (_utRage) is gone, with the fourth chaser it brought at
// eleven minutes. And time is the rule now, not speed: from the moment a chaser sets out for you it needs five seconds at least to
// reach you, however near it was, and after a hit nothing strikes for HIT_COOLDOWN. A Chaos world is the same, by the minutes of its run.
// (11.5.1, Russell, the same day, having played it: "revert it back to how it was originally", the enemies alone.) The climb, the speeds, the
// fourth chaser, how soon one shot is replaced and the two seconds between strikes are 11.4.0's again, here and in Chaos's worlds. What a
// hit costs is not: DAMAGE_CAP. And the credits, the toy rooms and the rest of 11.5.0 stay.
export const ULT_STRETCH = 0.7;
export const RAGE_FROM = 420;
// The run's time, and a chaser's speed then, in units a second; straight lines between them.
export const ULT_CHASER_SPEEDS = [[84, 3.2], [420, 6.5], [660, 8.8], [900, 10.8]];
export const ULT_CHASER_FASTEST = 11.5;         // worlds done well included; your run is 14
export const ULT_MORE_FROM = 660;               // from here an area may hold four chasers, and all four come for you
export const ULT_RESPAWN = [[84, 8, 15], [420, 6, 11], [660, 4, 8], [900, 3, 6]];     // seconds from a kill to the next chaser there
export const RAGE_THROWER = 0.6;                // a tower's thrower, on top of ULT_SPEED_RISE
// (11.3.0, Russell, 24 December 2026: "go ahead and update that for chaos mode") Of World Survival's climb a Chaos world has a
// middle measure: easy for two minutes, at its hardest at ten, and chasers with a speed of their own. Three at once at the most, one
// shot replaced no sooner, and no climb past the peak: Chaos has one health bar for all its levels.
export const CHAOS_STRETCH = 1.0;
export const CHAOS_CHASER_SPEEDS = [[120, 3.0], [600, 6.5]];     // by the minutes played in the whole Chaos run
export const CHASER_KEEP_OFF = 9.0;            // units: four steps (10.1.0: a smaller area; 12.0 until then)
export const HIT_COOLDOWN = 2.0;                // between strikes (was 1.0; 5.0 in 11.5.0 alone)
export const RESPAWN_ENEMY = [8, 15];           // seconds after a kill, in a Chaos world
export const RESPAWN_PICKUP = [10, 20];         // ammo and credits, out in the world
export const SAFE_AMMO_EVERY = 15;              // a safe zone's one cartridge comes back after this long
export const AMMO_SHOTS = [3, 6];               // shots in every cartridge, the whole run (Russell, 9 Nov: they grew with the minutes and ammo piled up past 400)
export const BATTLE_BEACON_BOOST = 2.0;         // cartridge and credit beacons in a battle area, over the drums, drone and crowd (Russell, 9 Nov: hard to hear)
export const AMMO_PER_ENEMY = 0.6;              // cartridges in the world per enemy, never under AMMO_MIN
export const AMMO_MIN = 2;     // (10.1.0: a smaller world; 3 until then)
// (10.1.0, Russell, 24 December 2026: "Mixed at random") One or two credits a world, each of them points or health; in a Chaos
// world, time or health. You never know which until you hear its beacon. Taken, it is gone until the next world. (Until then two or
// three of points and three or four of health at a time, coming back after ten to twenty seconds; in Chaos time credits, one at a time.)
export const CREDITS_A_WORLD = [1, 2];
export const CREDIT_HEALTH_SHARE = 0.5;
// (11.5.0, Russell, 29 December 2026: "more health credits need to appear, and they would be 10, 20, and 30 health"; "completely random ...
// you want some worlds where the player doesn't find one at all", and he chose about one world in four with none.) How many a World
// Survival world has: of health none, one or two, by HEALTH_CHANCES; and one of points in CREDIT_POINTS of the worlds, whatever it
// has of health. Each lies in any area with a plain floor, safe zones included. A Chaos world still has one or two, each time or health.
export const HEALTH_CHANCES = [0.25, 0.5, 0.25];
export const CREDIT_POINTS = 0.25;
export const CREDIT_VALUES = [100, 150, 200];   // points, times the multiplier (11.5.0; 40, 50 and 60 until then)
// (10.0.15, Russell, 23 December 2026: "get rid of all of the potions and those point credits ... convert them into health",
// "five for the lowest, 10 for the second, 15 for the third", "and then points are given when you actually do things in the world".)
// A credit in World Survival Mode is health, added on top of what you have; the 10 the common one, as in Chaos. Potions are gone from
// the worlds; until then one stood in every safe zone while your health was under 75, and filled you to 100, and the credits were
// 40, 50 or 60 points. In Chaos's worlds the credits are still time (he chose that).
// (10.0.17, Russell, the same evening: "credits for points it's those spinning beacons and the health credits should just use the same logic
// as chaos"; "so they could appear alongside the points ... wherever you're at in a world like points".) So the spinning beacons are points
// again, and beside them lie as many health credits (5, 10 or 15), by the same rules, with Chaos's chime, drink and words (chaos-health.js).
export const LOW_AMMO_FROM = 5;
export const POINTS = { chaser: 10, thrower: 20, ammo: 5 };
export const MULTIPLIER_STEP = 0.1;             // times 1, 1.5, 2 ... by world (10.1.0: about twenty worlds a run, not four, so it climbs to about the same; 0.5 until then)
export const HEAR_RANGE = 70.0;                 // enemies and pickups fade to nothing by here, inside their area
export const AMBIENCE_RANGE = 15.0;             // a neighbouring area's air, and its pickups, reach this far past its border or doorway (was 45)
export const AMBIENCE_LEVEL = 0.8;
// (Web 6.3.1, Russell, 20 November 2026: static on an island, during the elevator
// ride and after it.) Measured at the end of the chain, an island area stood about
// twice as loud as any other area (its shores are recorded hot, and play with no
// echo to soften them), with peaks over full scale, and the seabed's water half as
// loud again: so on an island, on the seabed and in the car between, the limiter
// was holding the whole game down by several decibels all the time, and a limiter
// worked that hard is heard as crackle. The island's air and the seabed's water
// are brought down to the level of the rest of the world.
export const ISLAND_AIR_TRIM = 0.5;
export const SEABED_WATER_TRIM = 0.46;     // (as Island Mode's underwater, WIDE_TRIM)
// The lift's hum was the loudest thing of all on the seabed (you arrive standing at
// the lift, and it played at full there): it alone took the seabed from about the
// level of the world to half as loud again, over full scale. Now well under half.
export const HUM_LEVEL = 0.4;
// And the ride itself: its recording alone came close to full scale, so with the
// island's air and the hum still above you the car went over it. A little lower.
export const RIDE_LEVEL = 0.7;
export const DOOR_LEAK = 0.85;                  // through a doorway, against an open border
export const KEEP_SLOTS = 2;                    // an area's air keeps running while within this many slots of yours
export const PARK_BELOW = 0.0005;               // an area's air quieter than this is unheard ...
export const PARK_AFTER = 1.5;                  // ... and after this many seconds unheard its loops are held where they are (see _utUpdateSounds)
const AREA_LOOPS = ['amb', 'ambIn', 'drums', 'drumsIn', 'crowd', 'crowdIn'];   // an area's air: each background's placed copy and its wide one
export const REACH = 1.6;                       // (until web 4.0.0: walking into the elevator was coming this near its middle; now it is stepping onto its square)
export const PICKUP_REACH = 3.2;                // a cartridge, credit or tower item: its cell or the next (Battle, Tower and Island take theirs within 3 units)
export const ITEM_NEAR = [9.0, 24.0];          // a tower item lies this far from you when it appears, as on a tower floor (was anywhere in the area) (10.1.0: a smaller area; [12.0, 30.0] until then)
export const THROWER_SECONDS = 120;             // a tower rival's difficulty rises one point this often (30, then 45 until 9 Nov: Russell, even 5 to 10 minutes in it should not be that hard)
export const THROWER_HITS_MINUTES = 4;          // and the hits it takes never exceed 1 + minutes played / this (was 2)
export const THROWER_MAX = 20;                  // its difficulty never goes above this here (tower mode's own cap is 40)
export const COMPASS_HOLD_MS = 1000;
export const COMPASS_BEEP_EVERY = 0.45;
export const COMPASS_BEEP_TURNING = 0.16;       // while you turn with the compass on, so the pitch follows the turn
// Web 6.3.3 (Russell, 21 November 2026: the compass's descriptions were "way too long"
// to get you to the safe zone; "there needs to be a better direct way"). The compass is
// a guide now: a soft beep from the next turn of the walking route, which you walk to;
// reach that turn and it beeps from the one after, until you are there. It says only the
// goal and how many steps: "Compass on. Safe zone, 23 steps."
// (10.1.0, Russell, 24 December 2026: it "freezes the player for about 30 seconds that can obviously be removed".) It never
// stops the world now, nor muffles it, and can be turned on again at once: while it was frozen the regeneration's clock ran on,
// and half a minute of that is a whole world now. From 6.0.0 it froze the world for up to thirty seconds, then rested fifteen.
// (11.9.0, Russell, 1 January 2027: the compass's beeping "needs to be louder ... way louder. You need to be able to hear it
// over the sound of the enemies charging you", but not so loud that it hurts.) Four times as strong, twelve decibels: it was
// about ten quieter than an enemy beside you, and is now about level with one. (A tone of 0.3 at a level of 0.6 until then.)
export const COMPASS_PEAK = 0.9;
export const GUIDE_LEVEL = 0.8;                 // the guide's beep (the compass beep's old level)
const GOAL_WORDS = { 'the safe zone': 'Safe zone', 'the way out': 'The way out', 'the bus': 'The bus', 'the way up': 'The way up' };
// ---- turning (web 4.0.0; shared with every mode that turns since 5.0.0: js/turning.js).
// The facing is an angle, clockwise from north.
export const AIM_HALF = 30.5 * DEG;              // the aim: this far either side of straight ahead (web 4.1.0: 30 degrees, and the half over so that one exactly on the line is in; it was 45.5, the front quarter. A quick turn's steps are 30 degrees, so some step always has an enemy within 15)
export const WALL_TOUCH = 0.45;                 // the wall's level when you slide along it instead of stopping at it
// (Web 4.0.0 to 4.1.2 said once, on a device's first run, that turning had changed.
// Since 5.0.0 nothing is announced inside the game: the Update History says it.)
export const COMPASS_NEAR_RANGE = 60;           // units: how far the compass briefing looks for things to pick up
export const COMPASS_NEAR_COUNT = 1;            // how many it names (10.1.0: three until then)
export const ARENA = (AREA_CELLS - 1) / 2 * CELL;   // an area, as a tower floor sees it: 31.5 each way
export const SEABED_RANGE = 60.0;               // how far the seabed's things carry (web 5.0.0, with the bigger seabed; was 30)
export const SEABED_FLOOR = 0.12;               // and they are never quieter than this, however far (Island Mode's own floor): everything down there can be found by ear
const seaLevel = (d) => Math.max(SEABED_FLOOR, 1 - d / SEABED_RANGE);
// Treasure chests (web 5.0.0, Russell, 11 November 2026): about one seabed in
// three has one, far from the lift. Swim onto it and it opens: an assortment,
// worth more than a glass case, and the voice says only what was inside.
export const CHEST_CHANCE = 1 / 3;
export const CHEST_FAR = 5;                     // squares: at least this far from the lift (10.1.0: a smaller seabed; 7 until then)
export const CHEST_GAIN = 0.7;
export const CHEST_REWARDS = [2, 3];            // how many different things are inside
export const CHEST_SHOTS = [6, 10];
export const CHEST_POINTS = 100;                // times the multiplier
export const CHEST_HEALTH = 40;
export const CHEST_FULL_HEAL = 0.1;             // the chance its health is a full heal instead
export const CHEST_ITEMS = [4, 6];              // a bundle of tower items
export const CHEST_TIME = 20;                   // seconds more in the world above (10.1.0: a shorter world; 90 until then)
export const CHEST_TIME_CHANCE = 0.1;           // and how often a chest holds them
// Its sounds, and the strokes of swimming along the seabed (recordings from
// Pixabay, in the ultimate pack since 5.0.0): the chest calls with a sparkling
// chime, about four seconds long, again and again; it opens with the events'
// own chest opening; and each step along the seabed is one of four underwater
// strokes. (The names after the first are what is used if a pack is missing one.)
export const CHEST_SOUNDS = ['ut_chest', 'treasure_beacon'];
export const CHEST_OPEN_SOUNDS = ['evt_chest_open', 'treasure_pickup'];
export const DIVE_STROKES = ['ut_dive_stroke_1', 'ut_dive_stroke_2', 'ut_dive_stroke_3', 'ut_dive_stroke_4'];
export const DIVE_STROKE_LEVEL = 0.6;
export const DIVE_STROKE_EVERY = 0.35;          // seconds: no stroke starts sooner than this after the last, so a run along the seabed is a string of strokes, not a blur of them
export const RIDE_MIN = 4.0;
export const RIDE_MAX = 16.0;
export const RIDE_TIME = 8.0;
const DOORS_SHUT = 0.34; const DOORS_OPEN = 0.67; const DOORS_WIDE = 0.93;   // the ride's stages (island.js)
const ARRIVE_CHIME_LEAD = 0.5;
const ARRIVAL_GRACE = 3.0;             // Island Mode: seconds nothing can touch you after stepping out of the lift
export const ARRIVE_STEPS = [4, 6];    // Island Mode: back up on the island you step out this many steps from the lift (Island's own minimum is 12 units, four steps)
const ARRIVE_CLEAR = 12.0;             // and, where the island allows, at least this far (units) from every chaser
const BUBBLES_EVERY = [3.0, 5.0];     // Island Mode: your own bubbles on the seabed
const BUBBLES_FIRST = [2.0, 4.0];
const BREATHING_LEVEL = 0.85;         // the diver's breathing on the seabed (a web-only recording, in the ultimate pack)
const FPS = 30;
const RATE = 44100;

const LABYRINTH_DRONES = ['lab_01_cavewind', 'lab_02_scary_cave', 'lab_03_scifi_cave', 'lab_04_dungeon_air',
  'lab_05_catacombs', 'lab_06_creepy_basement', 'lab_07_horror_basement', 'lab_08_waterflow_2',
  'lab_09_waterflow_1', 'lab_10_dreary_tunnels', 'lab_11_tunnel_fan'];
const BATTLE_DRONES = ['bat_01_deep_drone', 'bat_02_creepy_dark', 'bat_03_dark_ambient', 'bat_04_dark_drone',
  'bat_05_ominous', 'bat_06_grinding', 'bat_07_texture', 'bat_08_eerie', 'bat_09_suspenseful', 'bat_10_static',
  'bat_11_horror_suspense'];
const BATTLE_DRUMS = ['drm_01_tribe_loop', 'drm_02_horde_war', 'drm_03_loop_75', 'drm_04_loop_80',
  'drm_05_ancient_war', 'drm_06_tribal_beat', 'drm_07_tribal_drums', 'drm_08_hybrid_epic', 'drm_09_djembe'];
const ISLAND_SHORES = ['island_01_maldives_beach', 'island_02_sandy_beach_calm', 'island_03_waves_birdsong_gull',
  'island_04_sea_and_seagull', 'island_05_lapping_far_gulls', 'island_06_wind_and_waves', 'island_07_rock_beach',
  'island_08_gentle_shore', 'island_09_waves_breaking', 'island_10_beach_ambiance'];
// The event backgrounds an event area may have (the event library's ambiences;
// the Event Maker's own list). Each is a place in its own right.
export const EVENT_BACKGROUNDS = ['evt_amb_bees', 'evt_amb_blizzard', 'evt_amb_cafe', 'evt_amb_campfire', 'evt_amb_cathedral',
  'evt_amb_cathedral_organ', 'evt_amb_cave_drips', 'evt_amb_cicadas', 'evt_amb_city_night', 'evt_amb_clock', 'evt_amb_crickets',
  'evt_amb_dark_choir', 'evt_amb_desert', 'evt_amb_fast_food', 'evt_amb_fireplace', 'evt_amb_fireworks', 'evt_amb_forest_night',
  'evt_amb_ghost_choir', 'evt_amb_graveyard', 'evt_amb_halloween_strings', 'evt_amb_haunted_house', 'evt_amb_haunted_space',
  'evt_amb_howling_wind', 'evt_amb_ice_cave', 'evt_amb_industrial', 'evt_amb_jungle', 'evt_amb_kitchen', 'evt_amb_lava',
  'evt_amb_library', 'evt_amb_market', 'evt_amb_marsh_frogs', 'evt_amb_medieval_village', 'evt_amb_morning_birds',
  'evt_amb_ocean_night', 'evt_amb_organ', 'evt_amb_rain', 'evt_amb_restaurant_kitchen', 'evt_amb_river', 'evt_amb_ship_creak',
  'evt_amb_sizzling_oil', 'evt_amb_space', 'evt_amb_spaceship', 'evt_amb_spooky', 'evt_amb_spring_birds',
  'evt_amb_storm', 'evt_amb_summer', 'evt_amb_tavern', 'evt_amb_train_station', 'evt_amb_underwater', 'evt_amb_water_drip',
  'evt_amb_waterfall', 'evt_amb_wind_trees', 'evt_amb_winter_wind', 'evt_amb_witch'];
// (10.0.2, Russell, 22 December 2026) The Monastery is a safe zone too, in World Survival Mode and in Chaos's worlds: the
// monks' chant all round you in a great stone church, with Brother Anselm. It is no event background, and no other mode
// that draws on those has it. "More often": it is three times as likely as any other place.
export const MONASTERY_ZONE = 'evt_amb_monastery';     // (tools/monastery/make_zone.py)
export const MONASTERY_TIMES = 3;
export const SAFE_ZONE_BACKGROUNDS = [...EVENT_BACKGROUNDS, ...Array(MONASTERY_TIMES).fill(MONASTERY_ZONE)];
// The arena crowd (Russell, 8 Nov): the stadium crowd is a battle area's, under its
// drone and drums, not a safe zone's.
export const BATTLE_CROWD = 'evt_amb_stadium_crowd';
export const CROWD_LEVEL = 0.55;                // against the drone's 1 and the drums' 0.85
export const ROARS = ['ut_crowd_roar_1', 'ut_crowd_roar_2', 'ut_crowd_roar_3', 'ut_crowd_roar_4', 'ut_crowd_roar_5', 'ut_crowd_roar_6', 'ut_crowd_roar_7'];   // the crowd erupting when a chaser goes down (web-only recordings, the ultimate pack; seven, never the same twice running: Russell, 8 Nov, two were repetitive)
export const ROAR_LEVEL = 0.6;
export const ROAR_AFTER = 0.35;                 // seconds after the bang
// (8.2.14, Russell, 28 November 2026: "have every volume adjustment for the crowd be applied to
// ultimate mode and the chaos worlds".) Battle Mode and Chaos's battles had two that Ultimate
// Mode's battle areas never got: the cheer for a kill a little quieter (6.1.0: 0.8 of ROAR_LEVEL)
// and the whole crowd, cheers and loop, 20 percent quieter again (8.2.0). Both now hold wherever
// the arena crowd is heard: Battle Mode, Chaos's battles, Ultimate Mode's battle areas and Chaos's
// worlds. So a cheer plays at 0.384 (was 0.6 in Ultimate) and the crowd's loop at 0.44 of the
// drone (was 0.55). The reactions to a hit were never changed in Battle, so they are as they
// were. Only how loud the recordings are played changes.
export const CROWD_QUIETER = 0.8;               // (8.2.0) the whole crowd
export const ARENA_ROAR_LEVEL = ROAR_LEVEL * 0.8 * CROWD_QUIETER;   // a kill's cheer (6.1.0: 0.8)
export const ARENA_CROWD_LEVEL = CROWD_LEVEL * CROWD_QUIETER;       // the crowd's loop, against the drone's 1
// When a chaser strikes you in a battle area the crowd reacts (Russell, 8 Nov):
// a groan or a gasp, all round you, in the arena's room. Universfield's "Crowd
// Disappointment Reaction" and "Crowd Shocked Reaction" (Pixabay).
export const HIT_REACTIONS = ['ut_crowd_hit_1', 'ut_crowd_hit_2', 'ut_crowd_hit_3', 'ut_crowd_hit_4', 'ut_crowd_hit_5', 'ut_crowd_hit_6'];   // groans, gasps, awws and boos; never the same twice running
export const HIT_REACT_LEVEL = 0.6;
// (8.4.32, Russell: the crowds too loud in Ultimate Mode's battle areas, and so Chaos's worlds.) Its loop
// down to Battle Mode's level (AMBIENCE_LEVEL, as BATTLE_CROWD_LEVEL), and its cheers and its reactions
// to your being hit a fifth quieter, as they ring further into the arena's echo here than in Battle Mode.
export const UT_CROWD_TRIM = 0.8;
// The crowd's roars and reactions ring in the arena's room (Russell, 8 Nov: some
// sounded dry). The web-only recordings have no room list in the sound rules, so
// without a send of their own they had no echo at all. The two roars cut from a
// live stadium recording carry the stadium's own echo and get less; the close-up
// recordings get more. The stadium crowd loop in the background is unchanged.
// Web 5.1.0 (Russell, 12 November 2026): the cheers and every reaction sent
// further into the arena's echo: 0.8 and 0.5 (were 0.5 and 0.3).
export const CROWD_SEND = 0.8;
export const CROWD_SEND_LIVE = 0.5;
export const CROWD_LIVE_RECORDED = ['ut_crowd_roar_1', 'ut_crowd_roar_2'];
export const HIT_REACT_AFTER = 0.15;            // seconds after the hit sound
// The water park (Russell, 8 Nov): a safe zone whose background is water has a
// water slide. Its beacon is Tower Mode's staircase; reach it and you climb by
// yourself (Tower's stairs), slide down (a rush made by the game) and splash into
// the water, for points, landing somewhere else in the park.
export const WATER_PARK = /ocean|river|waterfall|rain|marsh|underwater|water_drip/;
export const SLIDE_POINTS = 15;                 // a ride, times the multiplier (the one thing a safe zone pays for)
export const SLIDE_CLIMB = 2.6;                 // seconds up the stairs
export const SLIDE_DOWN = 3.0;                  // seconds down the slide
export const SLIDE_LAND_AWAY = 12.0;            // you come up at least this far from the slide (10.1.0: a smaller park; 15.0 until then)
export const SLIDE_BEACON_GAIN = 0.8;
// (9.1.15, Russell, 16 December 2026: a water park must sound like a hall.) A slide stands in a water park
// area, so its beacon, the climb, the rush and the splash ring in the park's hall as much as every other
// sound of the park (ultimate/areas/park.js PARK_SEND), as in the Water Park. Until now the rush and the
// splash were dry.
function slideEcho(sl) { return sl && sl.area && sl.area.kind === 'park' ? { send: PARK_SEND } : {}; }
// The buses (Russell, 8 Nov): when a safe zone is a long walk away, a bus may be
// standing near you, engine idling, with a chime to say it has come, and the
// compass points to it while it waits. Reach it and the doors open, you climb in
// and sit, the doors close, and it carries you to the nearest safe zone: a quarter
// of a minute from nearby, half a minute from the far end of the world. The doors
// open, you climb down, they close, and it drives off. At most one a world, never
// in a world's last minute, so the ride is never cut short by the regeneration.
export const BUS_CHANCE = 0.85;                 // of a world having a bus at all (10.1.0: in most worlds; 0.67 until then)
// (10.1.0, Russell, 24 December 2026: "they would appear a lot more often, but the rides I'd say would only be five seconds at
// most", and where it goes: "Safe zone if hurt, otherwise something new".) It comes to any plain floor, a water park or a safe
// zone, however near a safe zone is; until then only 45 steps or more from one, and the ride was ten to twenty seconds.
// (11.4.0, Russell, 28 December 2026) It does not wait for ever: with BUS_LEAVES seconds left in the world it drives off without
// you. And it is worth walking to: it waits BUS_WAITS seconds at least, so a world too short for that (under forty seconds, with
// the ten it takes to pull up) has none. Until then it stood there until the world ended, and could come with six seconds left.
export const BUS_LEAVES = 10;
export const BUS_WAITS = 20;
export const BUS_RIDE = [3, 5];                 // seconds on the road, by how far it goes
export const BUS_FAREST = 150.0;                // units: that far, or further, is the longest ride
export const BUS_NEAR = [9, 21];                // it stands this far from you
export const BUS_RETRY = 2;                     // seconds before it looks again, when it could not pull up where you were
// Getting on and off is brisk (Russell, 8 Nov: it was too slow): each door
// recording is cut short with a fade, the steps come as the doors open, and the
// bus is away as soon as its doors have shut.
export const BUS_STEP_AT = 0.8;                 // the first step up or down, after the doors start opening
export const BUS_STEP_GAP = 0.35;               // three steps
export const BUS_CLOSE_AT = 1.9;                // the doors start closing
export const BUS_DOOR_CUT = 2.0;                // a door recording plays this long, then fades out
export const BUS_GO_AT = 3.1;                   // the ride begins, or the bus drives off
// The bus pulling up (Russell, 8 Nov): derrickmckinnon's "Bus at bus stop"
// (Pixabay), the pull-in ending on the air brakes, where it stands; then the chime.
export const BUS_PULL_STOP = 9.8;               // the air brakes, in the recording: the bus has stopped
export const BUS_PULL_GAIN = 0.9;
export const BUS_APPEARS = [0.2, BUS_PULL_STOP + BUS_WAITS + BUS_LEAVES];     // from this many seconds in, to this many before the regeneration (11.4.0: [4, 16] until then)
export const BUS_IDLE_GAIN = 0.9;
// The bus's own echo (10.1.0): a cabin eleven metres long, two and a half wide and two high, of glass, metal and seats. Made by
// the game: the first reflections off the windows and the roof come within a few thousandths of a second, and all of it is gone
// in a quarter of one. BUS_ECHO: its place among the areas' echoes (areas/road.js ROAD_ECHO is 900001).
export const BUS_CABIN = 'ut_bus_cabin';
export const BUS_ECHO = 900002;
export const BUS_INSIDE_SEND = 0.3;             // how much of the ride goes into it (its steps and doors as much as anywhere)
export const BUS_WINDOWS = 0.25;                // how much of the world comes through the windows on the ride
// Sheltered (Russell, 8 Nov): on the bus the whole world, and in a safe zone the
// world beyond its borders, sounds further off: quieter and dulled, as if through
// walls or windows. The change eases in and out as you cross.
export const SAFE_OUTSIDE = 0.45;               // the level of what lies outside a safe zone, heard from inside it
export const SHELTER_DULL = 0.85;               // how dulled (the "behind you" copy's share)
export const SHELTER_EASE = 0.6;                // seconds
export const BUS_CHIME_HZ = [659, 880];         // the bus's chime, made by the game: two notes
// Each safe zone's echo is sized to its background: a cathedral, a cave or an ice
// cave ring long (the cathedral's echo, stretched); a kitchen, a library or a
// tavern are small rooms (the tower's short echo); the open air has a short,
// light tail (the hall's echo, shortened). [room, stretch]
const LARGE = ['cathedral', 1.2]; const BIG = ['cathedral', 0.9]; const HALL = ['hall', 1.0];
const MEDIUM = ['battle', 1.0]; const SMALL = ['tower', 0.9]; const TINY = ['tower', 0.7]; const OPEN = ['hall', 0.5];
const BACKGROUND_ROOMS = {
  evt_amb_cathedral: LARGE, evt_amb_cathedral_organ: LARGE, evt_amb_organ: LARGE, evt_amb_dark_choir: LARGE, evt_amb_ghost_choir: LARGE,
  evt_amb_monastery: LARGE,
  evt_amb_cave_drips: BIG, evt_amb_ice_cave: BIG, evt_amb_water_drip: BIG, evt_amb_lava: BIG, evt_amb_train_station: BIG,
  evt_amb_haunted_house: HALL, evt_amb_haunted_space: HALL, evt_amb_space: HALL, evt_amb_industrial: HALL, evt_amb_stadium_crowd: HALL,
  evt_amb_spooky: MEDIUM, evt_amb_halloween_strings: MEDIUM, evt_amb_spaceship: MEDIUM, evt_amb_underwater: MEDIUM, evt_amb_witch: MEDIUM,
  evt_amb_library: SMALL, evt_amb_clock: SMALL, evt_amb_ship_creak: SMALL, evt_amb_fireplace: SMALL,
  evt_amb_kitchen: TINY, evt_amb_restaurant_kitchen: TINY, evt_amb_sizzling_oil: TINY, evt_amb_cafe: TINY, evt_amb_fast_food: TINY, evt_amb_tavern: TINY,
};
// Any other background is the open air.
export function backgroundRoom(stem) { return BACKGROUND_ROOMS[stem] || OPEN; }
// A background's own echo: light (every world has one but an island's shore and
// the seabed); the walls of a safe zone ring softer than its room would have them.
export const BACKGROUND_SEND = 0.15;
export const SAFE_WALL_SEND = 0.05;
const STEPS_STONE = ['step_stone_1', 'step_stone_2', 'step_stone_3', 'step_stone_4'];
const STEPS_SAND = ['step_sand_1', 'step_sand_2', 'step_sand_3', 'step_sand_4'];
// Footsteps in the open air (web 6.3.0, Russell, 20 November 2026): a safe zone
// out of doors is walked on what its sound says it is, in Ultimate Mode and in a
// chaos world stage alike. Any other safe zone, and every other area but an
// island, is stone. (A surface whose recordings are missing falls back to stone.)
const STEPS_GRASS = ['step_grass_1', 'step_grass_2', 'step_grass_3'];   // (three recordings, in the outdoor pack)
const STEPS_SNOW = ['step_snow_1', 'step_snow_2', 'step_snow_3', 'step_snow_4'];
const STEPS_MUD = ['step_mud_1', 'step_mud_2', 'step_mud_3', 'step_mud_4'];
export const SAFE_ZONE_STEPS = {
  evt_amb_bees: STEPS_GRASS, evt_amb_cicadas: STEPS_GRASS, evt_amb_crickets: STEPS_GRASS, evt_amb_forest_night: STEPS_GRASS,
  evt_amb_jungle: STEPS_GRASS, evt_amb_morning_birds: STEPS_GRASS, evt_amb_spring_birds: STEPS_GRASS, evt_amb_summer: STEPS_GRASS,
  evt_amb_wind_trees: STEPS_GRASS, evt_amb_campfire: STEPS_GRASS, evt_amb_graveyard: STEPS_GRASS,
  evt_amb_blizzard: STEPS_SNOW, evt_amb_winter_wind: STEPS_SNOW,
  evt_amb_marsh_frogs: STEPS_MUD, evt_amb_rain: STEPS_MUD, evt_amb_storm: STEPS_MUD, evt_amb_river: STEPS_MUD,
  evt_amb_desert: STEPS_SAND, evt_amb_ocean_night: STEPS_SAND,
};
// ---- the pool at the foot of a water slide (web 4.1.0; Russell, 11 November
// 2026): you splash down in the middle of a pool and have to get out of it, a few
// steps whichever way you go. A step in it is a wading step; a run in it is
// swimming, a stroke for each step. Walk back into it and you are in the water
// again. (Recordings from Pixabay, in the ultimate pack.)
export const POOL_RADIUS = 10.6;                // units: from its middle three steps are in the water, and the fourth is out of it
export const STEPS_WATER = ['ut_water_step_1', 'ut_water_step_2', 'ut_water_step_3', 'ut_water_step_4'];
export const SWIM_STROKES = ['ut_swim_1', 'ut_swim_2', 'ut_swim_3', 'ut_swim_4'];
// ---- the glass cases (web 4.1.0; Russell, 11 November 2026): here and there in
// battle areas, on islands and in labyrinths stands a case made of glass, humming.
// Come within a step of it and it chimes; your attack then smashes it, at no cost
// in shots. What was in it is yours at once, and the voice says what. But the
// enemies hear glass break: two to five chasers come from far off, fast, and the
// voice does not say how many. Shoot them, or get out of the area: they do not
// follow you out of it. The broken glass lies round where the case stood, and
// crunches underfoot.
export const CASE_KINDS = ['battle', 'island', 'labyrinth'];   // never a safe zone (nothing can hurt you there), never a tower area (no laser there)
export const PICKUP_KINDS = ['labyrinth', 'island', 'tower', 'battle', 'cursed', 'road', 'cave'];   // (9.0.0) where cartridges and credits may lie: a plain floor
export const CASE_CHANCE = 0.5;                 // each such area, until the world has CASE_MAX
export const CASE_MAX = 2;     // (10.1.0: a smaller world; 3 until then)
// The most health a chaos run can hold (7.2.16, Russell: there was no cap); here, not in
// chaos.js, so this file need not import chaos.js (which would make a loop of imports).
export const CHAOS_HEALTH_MAX = Infinity;       // (8.4.32, Russell: no cap on Chaos health; 150 from 7.2.16)
export const CASE_SOUND = 'evt_crystal_hum';    // its own sound: a humming crystal (already in the game, for events)
export const CASE_CHIME = 'evt_chime_clear';    // within reach of it: a clear bell (already in the game too)
export const CASE_SMASH = 'ut_glass_smash';
export const CASE_GAIN = 0.75;
export const CASE_REACH = 4.5;                  // units: the squares beside it and the ones at its corners
export const CASE_REARM = 9.0;                  // go this far from it and it will chime again when you come back
// The ping (web 4.1.1; Russell, 11 November 2026: the hum alone is not enough to
// centre a case). On top of the hum, a short glassy ping from where the case
// stands, made by the game itself. Its pitch says how squarely you face the case:
// highest when it is straight ahead, a step lower for every 15 degrees it is off
// to either side, lowest behind you. It repeats faster as you come closer.
// The knock (web 5.0.0, Russell, 11 November 2026; it replaces 4.1.1's ping): two
// quick raps on glass, made by the game, from where the case stands. It starts
// within fifteen steps, faster and louder as you close, so you can turn until it
// is centred between your ears. The numbers are the events' display cases' own
// (js/modes/events/blocks.js), so a case sounds the same wherever you meet one.
export const CASE_KNOCK = 'event_case_knock';
export const CASE_KNOCK_RANGE = 45.0;           // units: fifteen steps; no knock from further off, nor from another area (the hum leads you in from there)
export const CASE_KNOCK_EVERY = [0.35, 1.1];    // seconds between knocks: beside the case, and at the edge of the range
export const CASE_KNOCK_LEVEL = [0.35, 0.9];    // its level: at the edge of the range, and beside the case
// Lined up (web 5.0.0): beside the case and facing it. The bell says so, once, and
// then your attack smashes it. (Until then the bell rang as you came beside it,
// whichever way you faced, and the attack smashed it from there.)
export const CASE_LINED = 30.5 * DEG;           // this far either side of straight ahead (the aim's own width)
export const CASE_UNLINED = 45 * DEG;           // turned further off than this, the bell will ring again when you come back
// Protection while you line up (web 5.0.0): within three steps of a case not yet
// broken, nothing can hit you, for at most this long in all at any one case.
export const CASE_GUARD_RANGE = 9.0;            // units: three steps
export const CASE_GUARD_SECONDS = 8;     // (10.1.0: a shorter world; 15 until then)
export const CASE_HUNTERS = [[1, 0.35], [2, 0.45], [3, 0.20]];   // how many come, and how often: mostly two or three, five if you are very unlucky (10.1.0: a smaller area; [[2, 0.35], [3, 0.40], [4, 0.15], [5, 0.10]] until then)
export const HUNTER_FROM = [60, 50, 40, 30, 20, 14];   // units: they start as far from you as the area has floor, trying the furthest first (70 is out of earshot)
export const HUNTER_QUIET = 1.2;                // seconds before one can be heard at all, wherever it started ...
export const HUNTER_RISE = 2.0;                 // ... and seconds over which its sound then comes up to what the distance gives
export const GLASS_RADIUS = 6.5;                // units: the broken glass lies two steps round where the case stood
export const STEPS_GLASS = ['ut_glass_step_1', 'ut_glass_step_2', 'ut_glass_step_3', 'ut_glass_step_4'];
export const CASE_POINTS = 60;                  // times the multiplier, as everything you earn
export const CASE_SHOTS_OVER = [1, 3];          // shots: this many more than the chasers that are coming
export const CASE_TIME = 15;                    // seconds put back on the world's clock (web 5.0.0; was 30) (10.1.0: a shorter world; 60 until then)
export const CASE_HEALTH = 30;
export const CASE_ITEMS = [2, 3];
// Chaos Mode's world stage (web 6.0.0, website only; Russell, 19 Nov): a random
// world of this mode, for the world's own random length, inside a chaos run.
// Its credits are chaos TIME credits: those lying in the world (9.1.32: as many as this mode's point credits,
// in the same places), and one in every glass case; everything else pays points as here,
// toward the chaos score. A water slide adds chaos time the moment you splash in:
// CHAOS_SLIDE_TIME on the world's first ride, less on each one after (chaosSlideTime). Its ammo and items are its own, carried from
// one world stage to the next. Enemies and buses come along unchanged (Russell's
// decision); the two switches are here in case that is ever revisited.
export const CHAOS_WORLD_ENEMIES = true;
export const CHAOS_WORLD_BUSES = true;
// (8.4.34) A Chaos world's seabed credit sounds as the chaos credits of its worth do everywhere (game.js CHAOS_CREDIT_BEACON).
// (9.1.32: their values and their beacons are in chaos-credits.js, for every kind of level.)
// (10.0.0, Russell, 22 December 2026: "you earn time through time credits in chaos mode".) In a chaos world only the time
// credits give time: those lying about, which come back elsewhere as World Survival Mode's do, and one in every glass
// case. Points are earned as ever. (From 6.3.0 everything that scored points there gave seconds too.)
// The safe zones' characters (web 6.0.0, Russell, 19 Nov; the cast and their lines
// in js/data, see ultimate/cast.js). Each safe zone has its character standing
// somewhere in it. While you are in the zone they greet you now and then, from
// where they stand, in their own Kokoro voice (recorded, web 6.1.0) with the world's echo. Walk to them
// (within two steps) and they tell you one story line, then give you a gift. Walk
// away while they talk and they talk on; the gift waits for you, and they call you
// back now and then. One gift a character, each world. Their lines are always
// heard, whatever the Speech setting: they are found by ear.
// Web 6.3.3 (Russell, 21 November 2026): a character begins their story and gives the
// gift when you step onto their square or the one beside it, as you pick up an item
// (PICKUP_REACH). Until then it was two steps away (6.0), so you never stood with them.
export const CAST_REACH = 3.2;
export const STORY_NEAR = 9.0;                  // (9.0.0, Russell) units: three steps. The clocks wait while a character tells a story line and you are this near
export const CAST_GREET_EVERY = [4.0, 7.0];     // seconds between greetings
export const CAST_CALLBACK_EVERY = [5.0, 8.0];  // between call-backs, while the gift waits
export const CAST_LEVEL = 1.0;                  // beside them: the in-run voice's level
export const CAST_RANGE = 45.0;                 // they fade over this many units
export const CAST_FLOOR = 0.15;                 // and are never quieter than this inside their zone
export const CAST_WAIT_VOICE = 2.5;             // seconds a line may wait for its recording to be decoded (a moment) before the device's voice says it
export const CAST_BEACON = 'event_beacon_shimmer';   // where they stand, while the device's voice speaks for them
// The gifts, by Russell's eight groups: supplies only. Health is added on top, even
// over 100 (only potions never give more than 100).
export const GIFT_SPOOKY_AMMO = [8, 12];
export const GIFT_SPOOKY_HEALTH = [20, 30];
export const GIFT_SPOOKY_LUCKY = 0.15;          // the lucky one: health over 100, a random amount
export const GIFT_SPOOKY_SURPLUS = [15, 40];
export const GIFT_FULL_CARTRIDGE = AMMO_SHOTS[1];
export const GIFT_MEAL = [25, 35];
export const GIFT_BIG_CARTRIDGE = [12, 15];
export const GIFT_HOLY_HEALTH = [20, 30];
export const GIFT_HOLY_SURPLUS = 0.3;           // sometimes a little over 100
export const GIFT_HOLY_OVER = [5, 15];
export const GIFT_WATER = { shots: [2, 4], health: [10, 15] };
export const GIFT_ITEMS = [3, 5];
export const GIFT_BUNDLE = { shots: [3, 5], health: [10, 15], items: [1, 2] };
export const GIFT_RARE_CHANCE = 0.1;            // in every group: sixty more seconds in this world, or a treasure chest (half each)
export const GIFT_MINUTES = 20;                 // (8.4.34, Russell: with the shorter worlds; two minutes until then) (10.1.0: a shorter world; 60 until then)
// The world's mercy: only after a story line that is a hint, by luck, once the
// character has finished talking.
export const MERCY_CHANCE = 0.3;
export const MERCY_SECONDS = 10;     // (10.1.0: a shorter world; 35 until then)
export const MERCY_SOUND = 'evt_magic_twinkle';
// The gifts' chances are rolled here (the tests roll their own).
export const GIFT_DICE = { roll: () => Math.random() };

// ------------------------------------------------------------------ helpers
const rand = () => Math.random();   // (8.5.0) read afresh each time, so the Daily Challenge can seed it (js/daily.js)
const uniform = (a, b) => a + (b - a) * rand();
const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
const randint = (a, b) => a + Math.floor(rand() * (b - a + 1));
const choice = (arr) => arr[Math.floor(rand() * arr.length)];
const plural = (n, word, many = word + 's') => (n === 1 ? word : many);
const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const levelAt = (d, range = HEAR_RANGE) => Math.max(0, 1 - d / range);
// Aiming. Until web 4.0.0 a shot took what sat centred between the ears, in
// front or behind, within about 58 degrees (Russell, 9 Nov: a kinder aim than
// battle mode's). Now that you turn to face an enemy, a shot or a throw takes the
// nearest one in the front quarter (AIM_HALF either side of straight ahead) and
// nothing behind you; a chaser within two steps is still hit wherever it is.
export const AIM_CLOSE = 6.0;                   // units: two steps

// One step's walk over the floor (js/turning.js: stopped by a wall, sliding along
// it at a slant), on this mode's squares. (6.1.0, Russell: here you fit between two
// wall squares that touch only at their corners, so a gap you face at a slant, with
// a wall to your left and your right, lets you through. See js/turning.js walkStep.)
export function walkStep(from, dir, len, open) { return walkSquares(from, dir, len, open, cellOf, posOf, 1, true); }

function pointToSegment(x, y, a, b) {
  const [ax, ay] = a; const [bx, by] = b;
  const dx = bx - ax; const dy = by - ay;
  const span = dx * dx + dy * dy;
  const t = span <= 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / span));
  return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
}

export { spokenTime };     // (10.0.12: js/clock.js; the museum takes it from here)

// ------------------------------------------------------------------ the bus's cabin
// Its echo, laid where the areas' echoes are kept, at the sound engine's own rate (made again when that changes).
export function busCabin(audio) {
  const ctx = audio.ctx; const k = BUS_CABIN + '#0';
  if (!ctx || !audio.irBuffers) return null;
  const have = audio.irBuffers.get(k);
  if (have && have.sampleRate === ctx.sampleRate) return have;
  const rate = ctx.sampleRate; const n = Math.floor(rate * 0.3);
  const buf = ctx.createBuffer(2, n, rate);
  // The mirror images of you in its six sides: you sit left of the middle, toward the front.
  const size = [2.5, 2.0, 11.0]; const at = [0.8, 1.2, 4.0]; const ear = [0.09, 0, 0]; const keeps = [0.86, 0.80, 0.80];
  const L = buf.getChannelData(0); const R = buf.getChannelData(1);
  let seed = 4711; const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
  for (let i = -34; i <= 34; i++) for (let j = -42; j <= 42; j++) for (let m = -8; m <= 8; m++) {
    const bounces = Math.abs(i) + Math.abs(j) + Math.abs(m);
    if (!bounces || Math.hypot(i * size[0], j * size[1], m * size[2]) > 100) continue;
    const img = [i, j, m].map((q, a) => q * size[a] + (q % 2 ? size[a] - at[a] : at[a]));
    // (The sound itself is a little in front of you, so that no two ways round are the same length.)
    const g = Math.pow(keeps[0], Math.abs(i)) * Math.pow(keeps[1], Math.abs(j)) * Math.pow(keeps[2], Math.abs(m)) * (noise() < 0 ? -1 : 1);
    for (const [ch, side] of [[L, -1], [R, 1]]) {
      const d = Math.hypot(img[0] - at[0] - side * ear[0], img[1] - at[1] - 0.15, img[2] - at[2] + 0.6);
      const s = Math.floor(d / 343 * rate);
      if (s < n) ch[s] += g / Math.max(0.6, d);
    }
  }
  // Each reflection loses its highs on the seats and the roof lining, the later ones more; and the last of it dies to nothing.
  for (const ch of [L, R]) {
    let lp = 0; let hp = 0; let x1 = 0; let sum = 0;
    for (let i = 0; i < n; i++) {
      const t = i / rate; const hz = 1800 + 6500 * Math.exp(-t / 0.05); const c = 1 - Math.exp(-2 * Math.PI * hz / rate);
      lp += c * (ch[i] - lp);
      hp = 0.985 * (hp + lp - x1); x1 = lp;
      ch[i] = hp * Math.min(1, (n - i) / (rate * 0.05));
      sum += ch[i] * ch[i];
    }
    const k2 = BUS_CABIN_LEVEL / Math.sqrt(sum || 1);
    for (let i = 0; i < n; i++) ch[i] *= k2;
  }
  audio.irBuffers.set(k, buf);
  return buf;
}
const BUS_CABIN_LEVEL = 1.0;

// ------------------------------------------------------------------ the game's own sounds
// Made by the game itself (no recording, no credit): the low-ammo tones, highest
// at five shots left and lowest at one, and the compass beep.
const LOW_AMMO_HZ = [0, 554, 622, 698, 784, 880];     // index = shots left
function tone(hz, seconds, peak = 0.35, decay = 0.012) {
  const n = Math.floor(RATE * seconds);
  const L = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const env = Math.min(1, t / 0.004) * Math.exp(-t / (seconds * 0.35));
    L[i] = Math.sin(2 * Math.PI * hz * t) * env * peak * 32768;
  }
  return [L, Float64Array.from(L)];
}
function joined(parts, gapSeconds) {
  const gap = Math.floor(RATE * gapSeconds);
  const n = parts.reduce((s, p) => s + p[0].length + gap, 0);
  const L = new Float64Array(n); let at = 0;
  for (const p of parts) { L.set(p[0], at); at += p[0].length + gap; }
  return [L, Float64Array.from(L)];
}
export const COMPASS_HZ = [392, 1046];   // the beep, lowest away from the route, highest toward it
export const TICK_HZ = [1320, 1980];     // the tick of a turn at east, south and west, and at north
export const CLICK_HZ = 880;             // the softer click of a quick turn landing between two of them (web 4.1.0)
export function compassName(step) { return `ut_compass_${step}`; }   // step 0..8
export function makeSounds(audio) {
  if (audio.has('ut_low_ammo_1')) return;
  for (let n = 1; n <= LOW_AMMO_FROM; n++) addMade(audio, `ut_low_ammo_${n}`, tone(LOW_AMMO_HZ[n], 0.22));
  addMade(audio, 'ut_low_ammo_demo', joined([5, 4, 3, 2, 1].map((n) => tone(LOW_AMMO_HZ[n], 0.22)), 0.3));
  for (let s = 0; s <= 8; s++) {
    const hz = COMPASS_HZ[0] * Math.pow(COMPASS_HZ[1] / COMPASS_HZ[0], s / 8);
    addMade(audio, compassName(s), tone(hz, 0.16, COMPASS_PEAK));
  }
  addMade(audio, 'ut_compass_demo', joined([0, 2, 4, 6, 8, 6, 4, 2, 0].map((s) => {
    const hz = COMPASS_HZ[0] * Math.pow(COMPASS_HZ[1] / COMPASS_HZ[0], s / 8);
    return tone(hz, 0.16, 0.3);
  }), 0.3));
  addMade(audio, 'ut_slide', slideRush(SLIDE_DOWN));
  addMade(audio, 'ut_bus_chime', joined([tone(BUS_CHIME_HZ[0], 0.5, 0.4), tone(BUS_CHIME_HZ[1], 0.7, 0.4)], 0.05));
  // A glass case's knock (web 5.0.0): the events' own, made here too so that Help
  // has it before any event is played; and its demo, three knocks closing in.
  if (!audio.has(CASE_KNOCK)) addMade(audio, CASE_KNOCK, knockSound());
  { const k = knockSound(); addMade(audio, 'ut_case_knock_demo', joined([k, k, k, k], 0.5)); }
  // The ticks of a turn (web 4.0.0): one as you pass east, south or west, a
  // higher one for north.
  addMade(audio, 'ut_tick', tone(TICK_HZ[0], 0.07, 0.3));
  addMade(audio, 'ut_tick_north', tone(TICK_HZ[1], 0.07, 0.3));
  // The click of a quick turn that lands between two main directions (web 4.1.0).
  addMade(audio, 'ut_click', tone(CLICK_HZ, 0.05, 0.3));
  // The demo: six quick turns, half way round to north: click, click, a main
  // direction's tick, click, click, and north's higher tick.
  { const c = () => tone(CLICK_HZ, 0.05, 0.3 * CLICK_LEVEL / TICK_LEVEL);
    addMade(audio, 'ut_tick_demo', joined([c(), c(), tone(TICK_HZ[0], 0.07, 0.3), c(), c(), tone(TICK_HZ[1], 0.07, 0.3)], 0.4)); }
  for (const n of ['ut_low_ammo_demo', 'ut_compass_demo', 'ut_slide', 'ut_bus_chime', 'ut_tick_demo', 'ut_case_knock_demo']) ensureCopies(audio, n);
}

// The rush of a water slide: noise through a resonant band that falls from a
// hiss to a roar as you pick up speed, swelling to the splash at the bottom.
function slideRush(seconds) {
  const n = Math.floor(RATE * seconds);
  const L = new Float64Array(n); const R = new Float64Array(n);
  let seed = 12345;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 - 0.5; };
  // Two band-pass filters (state variable), one per ear, slightly apart.
  const mk = () => ({ lp: 0, bp: 0 });
  const fl = mk(); const fr = mk();
  const run = (f, x, hz, q) => {
    const w = 2 * Math.sin(Math.PI * Math.min(hz, RATE / 6) / RATE);
    const hp = x - f.lp - f.bp / q;
    f.bp += w * hp; f.lp += w * f.bp;
    return f.bp;
  };
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const hz = 2600 * Math.pow(0.12, t);                   // 2600 Hz down to about 310
    const env = Math.min(1, i / (RATE * 0.25)) * (0.35 + 0.65 * t) * Math.min(1, (n - i) / (RATE * 0.08));
    const x = rnd();
    L[i] = run(fl, x, hz, 2.2) * env * 0.9 * 32768;
    R[i] = run(fr, rnd() * 0.5 + x * 0.5, hz * 1.06, 2.2) * env * 0.9 * 32768;
  }
  // Keep the peak in range.
  let peak = 1; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const g = 0.8 * 32767 / peak;
  for (let i = 0; i < n; i++) { L[i] *= g; R[i] *= g; }
  return [L, R];
}

// ------------------------------------------------------------------ things in the world
// A chaser (Battle's enemy, in a battle or island area): it comes at you while you
// are in its area, wanders when you are not, and never leaves the area.
// (11.2.0) Rows of [time, value, ...]: the values at this time, in a straight line from one row to the next.
function along(rows, t) {
  let k = 0;
  while (k < rows.length - 2 && t > rows[k + 1][0]) k += 1;
  const [a, b] = [rows[k], rows[k + 1]]; const f = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0])));
  return a.slice(1).map((v, i) => v + (b[i + 1] - v) * f);
}

class Chaser {
  constructor(area, pos, speed, soundIdx) {
    this.kind = 'chaser';
    this.area = area;
    [this.x, this.y] = pos;
    this.speed = speed;
    this.soundIdx = soundIdx;
    this.soundName = 'obstacle_' + soundIdx;
    this.voice = null;
    this.goal = null;
    this.goalTimer = 0;
  }
}

// ------------------------------------------------------------------ the mode
const mixin = {
  ...areaMixin,     // (9.0.0) the new kinds of area: ultimate/areas.js
  startUltimate() {
    this.state = STATE;
    this.resetGameState();
    this.state = STATE;
    this._wake(true);
    if (this.ambienceChannel) { this.ambienceChannel.stop(); this.ambienceChannel = null; }
    if (this.beatChannel) { this.beatChannel.stop(); this.beatChannel = null; }
    makeSounds(this.audio);
    makeAreaSounds(this.audio);
    this.audio.spatialOn();
    this.audio.setWorldLevel(1, 0.01);
    this.audio.setMuffle(false, 0.01);
    this.audio.prepare('elevator_ride');
    this.ut = this._utRunState();
    // The menu's words stop; the world says the rest. (Nothing is announced: the
    // one-time notice of 4.0.0 is gone since 5.0.0.)
    this.tts.speak('', { interrupt: true });
    this._utNewWorld(true);
  },

  // A run's state, fresh (`more` is laid over it: a chaos world stage's).
  _utRunState(more = {}) {
    return {
      run: this.runId,
      worldNo: 0, worlds: 0, elapsed: 0.0, worldTime: 0.0, worldLen: 0.0, phase: 'play', gap: 0.0, safe: 0.0, lastCount: -1,
      hp: (this._lbHealth ? this._lbHealth(START_HP) : START_HP) + (this._dailyTake ? this._dailyTake('health') : 0), ammo: this._lbAmmo ? this._lbAmmo(randint(START_AMMO[0], START_AMMO[1])) : randint(START_AMMO[0], START_AMMO[1]), items: randint(START_ITEMS[0], START_ITEMS[1]),
      points: 0, worldPoints: 0, worldDamage: 0, kills: 0, speedBonus: 1.0,
      world: null, area: null, areaSounds: new Map(), enemies: [], projectiles: [], towerItems: new Map(),
      pickups: [], timers: [], respawn: new Map(), hitCooldown: 0, lowWarned: false,
      place: 'world', ride: null, seabed: null, lift: null, liftArmed: false, dingTimer: 0,
      compass: { on: false, t: 0, goal: null }, prox: 0, steps: [],
      face: 0, turn: null, turnWas: null,   // the way you face (radians clockwise from north), the turn in progress, if any, and a held turn only just let go (_utTurnEnd)
      voices: new Set(), shots: new Set(),
      chaos: false,
      ...more,
    };
  },

  // ---------------------------------------------------------------- Chaos Mode's world stage (web 6.0.0)
  // A chaos stage that is one world of this mode (chaos.js picks it, rarest of all).
  // Nothing says it is a world: you are dropped in, as here, and work it out by ear.
  // Ammo, items, the enemies' pace (the minutes played in worlds) and the points
  // multiplier (worlds survived) carry from one world stage to the next in the run;
  // health starts full in each. You face as you did in the stage before.
  _utChaosStart() {
    this.state = STATE;
    makeSounds(this.audio);
    makeAreaSounds(this.audio);
    this.audio.spatialOn();
    this.audio.setWorldLevel(1, 0.01);
    this.audio.setMuffle(false, 0.01);
    this.audio.prepare('elevator_ride');
    const c = this.chaosWorld || {};
    this.ut = this._utRunState({
      chaos: true, face: this.tn ? this.tn.face : 0,
      worlds: c.worlds || 0, elapsed: this.chaosPlayed || 0,     // (9.1.32: as dangerous as the run's own minutes make it; until then the minutes played in worlds)
      // Chaos's one health bar (web 6.3.0): the world starts from it, not from 100.
      hp: this.towerHp, lowWarned: !!this.towerLowWarned,
      ammo: this.ammo, items: this.towerItems,     // (9.1.32: the run's one supply of each)
      speedBonus: c.speedBonus || 1.0,
    });
    this._utNewWorld(true);
  },

  // The world stage is over (its count reached zero, and you are alive): what it
  // carries is kept for the next one, and chaos goes straight on to its next stage.
  _utChaosWorldDone() {
    const u = this.ut;
    u.worlds += 1;
    this.chaosWorld = { worlds: u.worlds, speedBonus: u.speedBonus };
    this.ammo = u.ammo; this.towerItems = u.items;     // (9.1.32: the run's own)
    this.towerHp = u.hp;                 // what is left goes on with the run
    this.towerLowWarned = u.lowWarned;
    this.nextLevel();
  },

  // Chaos leaves the world (chaos.js _chaosClearEverything): every sound of it
  // stops, the 3D world closes, and the way you faced carries into the next stage.
  _utChaosLeave() {
    const u = this.ut;
    if (!u || !u.chaos) return;
    this._uaStopAll();     // (10.0.22: each area lets go of what it holds, as at a world's end)
    if (this.tn) { this.tn.face = u.face; this.tn.turn = null; }
    for (const v of [...u.voices]) v.stop();
    u.voices.clear();
    for (const v of [...u.shots]) v.stop();
    u.shots.clear();
    if (u.ride && u.ride.voice) u.ride.voice.stop();
    if (u.bus && u.bus.pullVoice) u.bus.pullVoice.stop();
    if (u.compass.on) u.compass.on = false;
    this.audio.listenerMix = null;
    if (this.audio.spatial) this.audio.spatialOff({ now: true });
    if (this.audio.trimBig) this.audio.trimBig();
    this.ut = null;
  },

  // Health in a chaos world stage stops at CHAOS_HEALTH_MAX (7.2.16, Russell); in
  // Ultimate Mode itself there is no ceiling.
  _utHpRoom(u) { return u.chaos ? Math.max(0, CHAOS_HEALTH_MAX - u.hp) : Infinity; },
  _utHpCap(u, hp) { return u.chaos ? Math.min(hp, Math.max(CHAOS_HEALTH_MAX, u.hp)) : hp; },

  // A chaos time credit (from a glass case in a world stage): onto the chaos clock,
  // its announcements put right as every chaos credit does.
  _utChaosTime(seconds) {
    this.timeLeft += seconds;
    this.lastBeepSecond = -1;
  },

  // ---------------------------------------------------------------- the safe zones' characters (web 6.0.0)
  _utCastVoices() {
    if (!this.castVoices) this.castVoices = new CastVoices(this.tts && this.tts.bella ? this.tts.bella.library : null);
    return this.castVoices;
  },

  // How loud a character is from where you are: by distance, never under the floor
  // in their own zone; from outside it, as the world outside a safe zone is heard.
  _utCastLevel(a, d) {
    const u = this.ut;
    const near = Math.max(0, 1 - d / CAST_RANGE);
    if (u.area === a && u.place === 'world') return CAST_LEVEL * Math.max(CAST_FLOOR, near);
    // (10.0.2) From the next area, by the way their voice comes: through the doorway, where a wall stands between.
    if (u.area && u.area !== a && u.place === 'world') {
      const gap = gapDistance(u.area, a, this.playerPos);
      if (gap === Infinity) return 0;
      const bd = a.borders.find((b) => b.a === u.area.id || b.b === u.area.id);
      const way = bd.door ? gap + dist2(bd.door, a.who.pos) : d;
      return CAST_LEVEL * Math.max(0, 1 - way / CAST_RANGE) * SAFE_OUTSIDE;
    }
    return CAST_LEVEL * near * SAFE_OUTSIDE;
  },

  // One of a character's lines, never the one they said last of that kind.
  _utCastLine(w, kind) {
    const list = w.ch.lines[kind] || [];
    if (!list.length) return null;
    const pool = list.length > 1 ? list.filter((l) => l !== w['last_' + kind]) : list;
    const ln = pool[Math.floor(rand() * pool.length)];
    w['last_' + kind] = ln;
    return ln;
  },

  // Their lines decoded ahead while you are near: the next greeting, the story, a
  // call-back and a gift line.
  _utCastPrepare(w) {
    const cv = this._utCastVoices();
    if (!w.story) w.story = pickStory(w.ch, this.scores && this.scores.settings);
    w.nextGreet = w.nextGreet || this._utCastLine(w, 'greeting');
    w.nextCallback = w.nextCallback || this._utCastLine(w, 'callback');
    w.nextGift = w.nextGift || this._utCastLine(w, 'gift');
    for (const ln of [w.nextGreet, w.story, w.nextCallback, w.nextGift]) if (ln) cv.peek(ln);
  },

  // Say a line from where they stand: its recording, in their own voice; the device's
  // voice (and their beacon) only if the recording cannot be played. Returns false
  // when the recording is not decoded yet (a moment: asked again next frame).
  _utCastSay(a, ln) {
    const w = a.who;
    if (!ln) return true;
    const cv = this._utCastVoices();
    if (cv.has(ln)) {
      const buf = cv.peek(ln);
      if (buf) {
        const name = `ut_cast_${ln.id}`;
        // Each character's last line is all the sound engine keeps of theirs: the one
        // before is let go now (it has been heard out). Kept for good, an evening's
        // lines would fill a phone's memory.
        if (!this.castLast) this.castLast = new Map();
        const prev = this.castLast.get(w.ch.id);
        if (prev && prev !== name) { this.audio.buffers.delete('dry:' + prev); this.audio.entries.delete(prev); }
        this.castLast.set(w.ch.id, name);
        if (!this.audio.buffers.has('dry:' + name)) {
          this.audio.entries.set(name, { dry: { frames: 0, made: true } });
          RULES.FAMILY[name] = 'speech';
          RULES.ROOMS[name] = ['lab', 'tower', 'battle', 'cathedral', 'hall'];
        }
        this.audio.buffers.set('dry:' + name, buf);
        w.voice = this._utPlay(name, w.pos, { volume: 0.0, keep: true });     // (10.0.22: never the sound cut off when too many play at once)
        w.until = 0; w.waitSince = 0;
        if (w.beacon) { w.beacon.stop(); this.ut.voices.delete(w.beacon); w.beacon = null; }
        return true;
      }
      // (The wait is for this line, asked for frame after frame: a wait begun for
      // another line, or one left off a while ago, starts again.)
      const now = performance.now();
      if (!w.waitSince || w.waitFor !== ln.id || now - (w.waitAsked || 0) > 500) { w.waitSince = now; w.waitFor = ln.id; }
      w.waitAsked = now;
      if (!cv.failed(ln) && now - w.waitSince < CAST_WAIT_VOICE * 1000) return false;
    }
    w.waitSince = 0;
    // The device's voice (heard whatever the Speech setting), not placed; the
    // shimmering beacon marks where they stand.
    sayLocatable(this.tts, ln.text);
    w.until = 0.6 + ln.text.length * 0.065;
    if (!w.beacon && this.audio.has(CAST_BEACON)) w.beacon = this._utPlay(CAST_BEACON, w.pos, { loops: -1, volume: 0.0 });
    return true;
  },

  _utUpdateCast(dt) {
    const u = this.ut;
    if (!u.world) return;
    for (const a of u.world.areas) {
      const w = a.who;
      if (!w) continue;
      const here = u.place === 'world' && u.area === a;
      const d = dist2(w.pos, this.playerPos);
      const level = this._utCastLevel(a, d);
      // (8.2.12) A line cut off by the sound engine being replaced (js/audio.js rebind: a
      // one-shot is left behind in the old engine, no longer counted among the sounds that
      // play, and never ends there) is over too. It was taken for still being said, for
      // good: the character never spoke again in that world, and never gave the gift.
      if (w.voice && (!w.voice.busy || !this.audio.live.has(w.voice))) w.voice = null;
      if (w.voice) this._utFollow(w.voice, w.pos, level);
      if (w.beacon) {
        if (w.state === 'done' && !(w.until > 0)) { w.beacon.stop(); u.voices.delete(w.beacon); w.beacon = null; }
        else this._utFollow(w.beacon, w.pos, level * 0.7);
      }
      if (w.until > 0) w.until -= dt;
      const talking = !!w.voice || w.until > 0;
      if (here || d < CAST_RANGE) this._utCastPrepare(w);
      if (w.state === 'greet') {
        if (!here) continue;
        if (d <= CAST_REACH && !talking) {
          if (!w.story) w.story = pickStory(w.ch, this.scores && this.scores.settings);
          if (this._utCastSay(a, w.story)) { w.state = 'telling'; w.told = w.story; }
          continue;
        }
        w.timer -= dt;
        if (w.timer <= 0 && !talking) {
          const ln = w.nextGreet || this._utCastLine(w, 'greeting');
          if (this._utCastSay(a, ln)) { w.nextGreet = null; w.timer = uniform(CAST_GREET_EVERY[0], CAST_GREET_EVERY[1]); }
        }
      } else if (w.state === 'telling') {
        if (talking) continue;
        noteHeard(this.scores && this.scores.settings, w.told);
        try { this.scores.save(); } catch (e) { /* the heard list waits for the next save */ }
        if (here && d <= CAST_REACH) w.state = 'gift';
        else { w.state = 'waiting'; w.timer = 1.5; }
      } else if (w.state === 'waiting') {
        if (here && d <= CAST_REACH && !talking) { w.state = 'gift'; continue; }
        w.timer -= dt;
        if (w.timer <= 0 && !talking && d < HEAR_RANGE && level > 0.01) {     // (10.0.2: they call only where you can hear them)
          const ln = w.nextCallback || this._utCastLine(w, 'callback');
          if (this._utCastSay(a, ln)) { w.nextCallback = null; w.timer = uniform(CAST_CALLBACK_EVERY[0], CAST_CALLBACK_EVERY[1]); }
        }
      } else if (w.state === 'gift') {
        // Their gift line, then the gift.
        const ln = w.nextGift || this._utCastLine(w, 'gift');
        if (this._utCastSay(a, ln)) { w.nextGift = null; w.state = 'giving'; }
      } else if (w.state === 'giving') {
        if (talking) continue;
        this._utCastGive(a);
        w.state = 'done';
      }
    }
  },

  // The gift: its own sound, and the in-run voice says what it is. Then, after a
  // hint and by luck, the world's mercy.
  _utCastGive(a) {
    const u = this.ut; const w = a.who;
    const rint = (r) => randint(r[0], r[1]);
    // (8.1.5, Russell, 26 November 2026: in a chaos world at 150 health a health gift was
    // wasted.) In chaos, health that does not fit becomes chaos points, one for each.
    let spare = 0;
    const toPoints = (n) => { if (u.chaos && n > 0) { spare += n; this.chaosPoints = (this.chaosPoints || 0) + n; } };
    const health = (n) => { const got = Math.min(n, this._utHpRoom(u)); u.hp += got; if (u.hp > 35) u.lowWarned = false; toPoints(n - got); return got; };
    const gotWords = (n) => (n > 0 ? `You've just received ${n} health.` : 'Your health is already full.');
    // Health and the points it turned into, as the voice says them (in chaos).
    const hpWords = (n) => {
      if (!spare) return gotWords(n);
      if (n > 0) return `You've just received ${n} health and ${spare} ${plural(spare, 'point')}.`;
      return `You've just received ${spare} ${plural(spare, 'point')}.`;
    };
    let words = null; let sound = 'ammo'; let chestNow = false;
    const roll = () => GIFT_DICE.roll();
    if (roll() < GIFT_RARE_CHANCE) {
      if (roll() < 0.5) {
        u.worldTime += GIFT_MINUTES;
        u.lastCount = -1;
        sound = 'credit_chaos';
        words = `You've just received ${moreTime(GIFT_MINUTES)} in this world.`;
      } else {
        // A treasure chest, put straight into your hands and opened there (7.2.17,
        // Russell: until then it was placed nearby, to walk to).
        sound = null;
        words = 'You\'ve just received a treasure chest.';
        chestNow = true;
      }
    }
    if (!words) {
      const g = w.ch.group;
      if (g === 1) {
        const r = roll();
        if (r < GIFT_SPOOKY_LUCKY) { const before = u.hp; const want = Math.max(u.hp, START_HP) + rint(GIFT_SPOOKY_SURPLUS); u.hp = this._utHpCap(u, want); toPoints(want - u.hp); u.lowWarned = false; sound = 'potion_drink'; words = hpWords(u.hp - before); }
        else if (r < 0.5 + GIFT_SPOOKY_LUCKY / 2) { const n = rint(GIFT_SPOOKY_AMMO); u.ammo += n; words = `You've just received ${n} shots of ammo.`; }
        else { const n = health(rint(GIFT_SPOOKY_HEALTH)); sound = 'potion_drink'; words = hpWords(n); }
      } else if (g === 2) { const n = GIFT_FULL_CARTRIDGE; u.ammo += n; words = `You've just received ${n} shots of ammo.`; }
      else if (g === 3) { const n = health(rint(GIFT_MEAL)); sound = 'potion_drink'; words = hpWords(n); }
      else if (g === 4) { const n = rint(GIFT_BIG_CARTRIDGE); u.ammo += n; words = `You've just received ${n} shots of ammo.`; }
      else if (g === 5) {
        const before = u.hp; health(rint(GIFT_HOLY_HEALTH));
        if (roll() < GIFT_HOLY_SURPLUS) { const want = Math.max(u.hp, START_HP + rint(GIFT_HOLY_OVER)); u.hp = this._utHpCap(u, want); toPoints(want - u.hp); }
        sound = 'potion_drink'; words = hpWords(u.hp - before);
      } else if (g === 6) {
        const s = rint(GIFT_WATER.shots); const h = rint(GIFT_WATER.health);
        u.ammo += s; const got = health(h);
        if (!spare) words = `You've just received ${s} shots of ammo and ${h} health.`;
        else if (got > 0) words = `You've just received ${s} shots of ammo, ${got} health and ${spare} ${plural(spare, 'point')}.`;
        else words = `You've just received ${s} shots of ammo and ${spare} ${plural(spare, 'point')}.`;
      } else if (g === 7) { const n = rint(GIFT_ITEMS); u.items += n; sound = 'item_throw'; words = `You've just received ${n} tower items.`; }
      else {
        const s = rint(GIFT_BUNDLE.shots); const h = rint(GIFT_BUNDLE.health); const i = rint(GIFT_BUNDLE.items);
        u.ammo += s; const got = health(h); u.items += i;
        if (!spare) words = `You've just received ${s} shots of ammo, ${h} health and ${i} tower ${plural(i, 'item')}.`;
        else if (got > 0) words = `You've just received ${s} shots of ammo, ${got} health, ${i} tower ${plural(i, 'item')} and ${spare} ${plural(spare, 'point')}.`;
        else words = `You've just received ${s} shots of ammo, ${spare} ${plural(spare, 'point')} and ${i} tower ${plural(i, 'item')}.`;
      }
    }
    if (sound && this.audio.has(sound)) this.audio.play(sound, { keep: true });
    u.lastGift = { group: w.ch.group, words };
    this.tts.speak(words, { interrupt: true });
    if (chestNow) this._utOpenChest({ interrupt: false });     // its sound now, its rewards said next
    // The world's mercy.
    if (w.told && w.told.hint && roll() < MERCY_CHANCE) {
      u.worldTime += MERCY_SECONDS;
      u.lastCount = -1;
      u.mercies = (u.mercies || 0) + 1;
      const s = aliasRecording(this.audio, MERCY_SOUND, `event_sting_file_${MERCY_SOUND}`);
      if (s) this._utLater(1.2, s, null, { keep: true });
      this.tts.speak(`The world shows you mercy. ${moreTime(MERCY_SECONDS)}.`, { interrupt: false });
    }
  },

  // ---------------------------------------------------------------- difficulty (tune)
  // (9.0.0) The run's time as the danger reads it: stretched in Ultimate Mode (ULT_STRETCH), as it is in a Chaos world.
  // (9.1.32: a Chaos world's is stretched too, as its worlds are as long as Ultimate Mode's; the minutes are
  // those of the whole run.)
  // (10.0.19: a Chaos world's by its own, CHAOS_STRETCH.)
  _utT() { return this.ut.elapsed / (this.ut.chaos ? CHAOS_STRETCH : ULT_STRETCH); },
  _utEasy() { return this._utT() < EASY_SECONDS; },

  _utDamage() {
    const t = this._utT();
    if (t < EASY_SECONDS) return DAMAGE_START;
    return Math.min(DAMAGE_CAP, Math.round(DAMAGE_START + (t - EASY_SECONDS) / 60 * DAMAGE_PER_MINUTE));
  },

  // How many enemies an enemy area gets, drawn when the world is made.
  _utEnemyCount() {
    const t = this._utT();
    if (t < EASY_SECONDS) return randint(ENEMIES_EASY[0], ENEMIES_EASY[1]);
    const base = Math.min(ENEMIES_MAX, 1 + Math.floor((t - EASY_SECONDS) / 60 * ENEMIES_PER_MINUTE));
    if (this._utMore()) return ENEMIES_MAX + 1;     // (11.2.0)
    return randint(base, Math.min(ENEMIES_MAX, base + 2));
  },

  // Enemy speed against the start: slowly up with time after the easy stretch,
  // and a little more for every world done well, never above SPEED_CAP.
  _utSpeedMul() {
    // (8.4.40) Up to 60% faster by the peak. (9.1.32: in Chaos's worlds too.)
    const time = ULT_SPEED_RISE * this._utClimb() + RAGE_THROWER * this._utRage();
    return Math.min(this._utSpeedCap(), (1 + time) * this.ut.speedBonus);
  },
  // (11.2.0) From seven minutes to the end of a World Survival run, 0 to 1: past its climb, it goes on getting harder. Never in a Chaos world.
  _utRage() { const u = this.ut; return u.chaos ? 0 : Math.max(0, Math.min(1, (u.elapsed - RAGE_FROM) / (RUN_SECONDS - RAGE_FROM))); },
  _utMore() { const u = this.ut; return !u.chaos && u.elapsed >= ULT_MORE_FROM; },
  _utChaserSpeed() {
    const u = this.ut;
    return Math.min(ULT_CHASER_FASTEST, along(u.chaos ? CHAOS_CHASER_SPEEDS : ULT_CHASER_SPEEDS, u.elapsed)[0] * u.speedBonus);
  },
  // (8.4.40) How far the run has climbed from the easy stretch to its peak at ten minutes: 0 to 1.
  _utClimb() { const t = this._utT(); return Math.max(0, Math.min(1, (t - EASY_SECONDS) / (ULT_PEAK_SECONDS - EASY_SECONDS))); },
  _utThrowerHits() { return 1 + Math.round((ULT_THROWER_HITS_MAX - 1) * this._utClimb()); },
  _utSpeedCap() { return ULT_SPEED_CAP + (this.ut.chaos ? 0 : RAGE_THROWER * this._utRage()); },
  // (8.4.40) How many of an area's chasers may come for you at once.
  _utChasersAtOnce() { return CHASERS_AT_ONCE + Math.round((ULT_CHASERS_AT_ONCE_MAX - CHASERS_AT_ONCE) * this._utClimb()) + (this._utMore() ? 1 : 0); },

  // A thrower's difficulty for TowerEnemy: tower one's first floors at the start,
  // tower three's deep into a run (its hits needed and throws follow).
  _utThrowerDifficulty() {
    return Math.max(1, Math.min(THROWER_MAX, 1 + Math.floor(this._utT() / THROWER_SECONDS)));
  },

  // (9.0.0, Russell) No multiplier in a Chaos world: every point there is worth its plain value.
  // (Until then a Chaos world's points were multiplied by the worlds already come through in the run.)
  _utMultiplier() { return this.ut.chaos ? 1 : 1 + MULTIPLIER_STEP * this.ut.worlds; },

  // Every cartridge holds AMMO_SHOTS, early or late: the number of cartridges
  // already rises with the enemies (AMMO_PER_ENEMY), so growing each one as well
  // counted the rise twice and ammo piled up without end.
  _utShotsPerCartridge() {
    return randint(AMMO_SHOTS[0], AMMO_SHOTS[1]);
  },

  // Points earned now: nothing in a safe zone.
  // (9.0.0, Russell) `fight`: points from an enemy or a cursed ride. Only those count toward a world
  // done well (WELL_POINTS); until then every point did.
  _utScore(base, { safeOk = false, fight = false } = {}) {
    const u = this.ut;
    if (this._utInSafeZone() && !safeOk) return;
    const got = Math.round(base * this._utMultiplier());
    u.points += got;
    if (fight) u.worldPoints += base;
    if (u.chaos) this.chaosPoints = (this.chaosPoints || 0) + got;
  },

  _utInSafeZone() {
    const u = this.ut;
    return (u.place === 'world' || u.place === 'slide' || u.place === 'bus') && u.area && u.area.kind === 'event';
  },

  // ---------------------------------------------------------------- a world
  _utNewWorld(first = false) {
    const u = this.ut;
    u.worldNo += 1;
    // A world of Ultimate Mode: 8 to 12 areas, three to five minutes. (9.1.32, Russell: a Chaos world is the
    // same; from 9.0.0 it was three or four areas of any kind.)
    // (utKinds: the tests' worlds, made of exactly the kinds they name; utOnly: of those kinds alone, at random.)
    // (11.5.0: how long it lasts is drawn before what is in it, as a short one has no toy room.)
    u.worldLen = uniform(WORLD_SECONDS[0], WORLD_SECONDS[1]);
    // (8.4.35) A world that would end in the run's last seconds lasts to the run's end instead.
    if (!u.chaos && !this.utNoClock) {
      const runLeft = RUN_SECONDS - u.elapsed;
      u.lastWorld = runLeft - u.worldLen < RUN_LAST_WORLD;
      if (u.lastWorld) u.worldLen = Math.max(1, runLeft + COUNT_FROM + FADE_OUT + 1);   // (its own count and fade never come)
    }
    u.worldTime = u.worldLen;
    const only = this.utOnly || null;
    const never = this._utWorldLeft() < TOY_WORLD_LEAST ? ['toys'] : [];
    u.world = this.utKinds ? makeWorld({ kinds: this.utKinds }) : makeWorld({ only, never });
    const w = u.world;
    u.lastCount = -1;
    u.phase = first ? 'play' : 'fadein';
    u.gap = first ? 0 : FADE_IN;
    u.safe = SAFE_SECONDS + (first ? 0 : FADE_IN);
    u.enemies = []; u.projectiles = []; u.pickups = []; u.timers = []; u.respawn = new Map();
    u.towerItems = new Map();    // (the items in your hands stay there: they are carried like ammo)
    u.place = 'world'; u.ride = null; u.rideMix = null; u.seabed = null; u.lift = null; u.liftArmed = false; u.dingTimer = 0; u.slide = null; u.slides = []; u.slideRides = 0; u.cases = []; u.glass = []; u.bus = null; u.busAt = null; u.shSafe = 0; u.shBus = 0;
    u.paid = new Set(); u.sub = null; u.hush = false; u.waited = 0;     // (9.0.0) what has paid in this world; the place of an area's own you are in (a drive, a fall, the abyss below); the clocks waiting for a story
    this._utCompassOff(true);
    u.worldPoints = 0; u.worldDamage = 0;
    u.steps = [];
    this.battleSteps = [];
    this.stride = null;
    // Each area's own air: a drone of its home mode, a shore, or an event background.
    const used = new Set();
    const pick = (list) => { const free = list.filter((n) => !used.has(n)); const n = choice(free.length ? free : list); used.add(n); return n; };
    // (9.0.0) An abyss and the Edge have the howling wind for their air: no safe zone of that world has it too.
    if (w.areas.some((a) => a.kind === 'abyss' || a.kind === 'edge')) used.add('evt_amb_howling_wind');
    // (10.0.12, Russell, 23 December 2026: "I don't even run into them at all"; he chose once in every run, guaranteed.) The
    // monastery is one of the safe zones of the first world, where you start, or of the second; and if you have not stood in it by
    // the end of that world, of every world after it, until you have. By chance alone (MONASTERY_TIMES) one run in six had one.
    if (!u.chaos && u.monkFrom === undefined) u.monkFrom = rand() < 0.5 ? 1 : 2;
    const zones = w.areas.filter((a) => a.kind === 'event');
    const monastery = !u.chaos && !u.monkMet && u.worldNo >= u.monkFrom && zones.length && this.audio.has(MONASTERY_ZONE) ? choice(zones) : null;
    // (10.0.22, the bug hunt) Every safe zone has someone in it, as the Help says: no two of a world get backgrounds of the same
    // character, who can stand in only one, and the monastery's place is kept for it.
    const living = new Set();
    if (monastery) { used.add(MONASTERY_ZONE); const c = castFor(MONASTERY_ZONE); if (c) living.add(c.id); }
    const zoneList = () => { const all = SAFE_ZONE_BACKGROUNDS.filter((n) => this.audio.has(n)); const free = all.filter((n) => { const c = castFor(n); return !used.has(n) && c && !living.has(c.id); }); return free.length ? free : all; };
    for (const a of w.areas) {
      a.room = { labyrinth: 'lab', battle: 'battle', tower: 'tower', island: null, event: null }[a.kind] || null;
      // (10.0.15, Russell: a place in a world must ring as the same place does in its own mode. Until then a labyrinth's echo was a
      // tenth shorter than Standard Mode's here, a tower's a sixth longer and a battle's nearly half as long again.)
      a.stretch = a.kind === 'event' ? 1 : uniform(0.95, 1.05);
      a.steps = a.kind === 'island' ? STEPS_SAND : STEPS_STONE;
      if (a.kind === 'labyrinth') a.ambience = pick(LABYRINTH_DRONES);
      else if (a.kind === 'battle') {
        a.ambience = pick(BATTLE_DRONES); a.drums = pick(BATTLE_DRUMS);
        if (this.audio.has(BATTLE_CROWD)) a.crowd = aliasRecording(this.audio, BATTLE_CROWD, `event_amb_file_${BATTLE_CROWD}`);
      }
      else if (a.kind === 'tower') a.ambience = pick(TOWER_DRONES);
      else if (a.kind === 'island') {
        a.ambience = pick(ISLAND_SHORES.filter((n) => this.audio.has(n)));
        a.elevator = [a.x0 + Math.floor(AREA_CELLS / 2), a.y0 + Math.floor(AREA_CELLS / 2)];   // the middle of the island
      }
      else if (a.kind === 'event') {
        const stem = pick(a === monastery ? [MONASTERY_ZONE] : zoneList());
        if (castFor(stem)) living.add(castFor(stem).id);
        a.ambience = aliasRecording(this.audio, stem, `event_amb_file_${stem}`) || 'event_amb_cathedral';
        [a.room, a.stretch] = backgroundRoom(stem);
        a.stretch *= uniform(0.95, 1.08);
        // (9.0.0, Russell: water slides are in water park areas only. Until then a safe zone whose
        // background was water had a slide and its pool: WATER_PARK.)
        a.stem = stem;
        const ground = (SAFE_ZONE_STEPS[stem] || []).filter((n) => this.audio.has(n));
        if (ground.length) a.steps = ground;
      }
    }
    // (9.0.0) The new kinds of area: each one's air, floor and contents (ultimate/areas.js). Laid before
    // you are set down, so that where you are set down can keep clear of them.
    this._uaSetupAll({ pick, used, backgrounds: EVENT_BACKGROUNDS.filter((n) => this.audio.has(n)) });
    // Dropped in silently, somewhere at random. (8.4.34, Russell, 6 December 2026: a run's first world, and
    // every world stage of Chaos, starts you in a safe zone, for a calm first moment; dropped into a battle
    // area, it felt like Battle Mode, and in Chaos a world's battle area sounds just like a battle level.
    // Every world has at least one. A rebuild in a run of Ultimate Mode still drops you anywhere.)
    // (9.0.0, Russell) From the second world on: random, but never in danger. Never at the Edge, on a road
    // or at a cave, and always several steps from pools, glass, creatures and rides (_uaStartSpot).
    const safeZones = w.areas.filter((a) => a.kind === 'event');
    let startArea = first && safeZones.length ? monastery || choice(safeZones) : null;
    if (startArea) {
      const startCell = choice(startArea.floorCells.filter(([cx, cy]) => !(startArea.elevator && cx === startArea.elevator[0] && cy === startArea.elevator[1])));
      this.playerPos = posOf(startCell[0], startCell[1]);
    } else {
      const spot = this._uaStartSpot();
      startArea = spot.area; this.playerPos = spot.pos;
    }
    // (You face as you did: nothing turns you. A new run begins facing north.)
    this._utFace(u.face, true);
    this.arenaLimit = 0;
    u.area = startArea;
    this._utListenerMix();
    // Enemies, by area; ammo, credits; the safe zones' own cartridges.
    const mul = this._utSpeedMul();
    let total = 0;
    for (const a of w.areas) {
      if (!['battle', 'island', 'tower'].includes(a.kind)) continue;
      if (u.chaos && !CHAOS_WORLD_ENEMIES) { a.enemyCount = 0; continue; }
      // A tower area has one rival, as a tower floor does; chasers go by the ramp.
      a.enemyCount = a.kind === 'tower' ? 1 : this._utEnemyCount();
      total += a.enemyCount;
      for (let i = 0; i < a.enemyCount; i++) this._utSpawnEnemy(a, mul, true);
      if (a.kind === 'tower') this._utSpawnTowerItem(a);
    }
    total += 2 * w.areas.filter((a) => a.kind === 'cursed').length;     // (9.0.0: the cursed rides are shot with the same ammo)
    const cartridges = Math.max(AMMO_MIN, Math.ceil(total * AMMO_PER_ENEMY));
    // Spread across the areas: every dangerous area gets one before any gets two,
    // so one cartridge is never mistaken for several beeping together.
    // (9.0.0) Cartridges and credits lie only where the floor is plain: the old kinds of area, a cursed
    // park (its rides are shot), a road area and a cave mouth. Never among a museum's pools, on an abyss's
    // glass, at the Edge, or among a park's attractions.
    const dangerous = w.areas.filter((a) => PICKUP_KINDS.includes(a.kind));
    // (8.2.12) A world can be made of safe zones alone (every area's kind is drawn freely:
    // about one world in fifteen thousand). It then has no dangerous area, and this loop
    // never ended: the game stopped dead at the regeneration. Such a world has only its
    // safe zones' own cartridges.
    const order = []; while (dangerous.length && order.length < cartridges) order.push(...shuffle(dangerous.slice()));
    // (8.4.45) A cartridge with no room five steps from the others in its area goes to another area.
    for (let i = 0; i < cartridges && i < order.length; i++) {
      if (this._utSpawnPickup('ammo', order[i])) continue;
      for (const a of shuffle(dangerous.filter((x) => x !== order[i]))) if (this._utSpawnPickup('ammo', a)) break;
    }
    for (const a of w.areas.filter((x) => x.kind === 'event')) this._utSpawnPickup('ammo', a, { safe: true });
    // The world's credits (CREDITS_A_WORLD): no two in one area while there is another.
    const holds = w.areas.filter((x) => x.kind === 'event' || PICKUP_KINDS.includes(x.kind));
    for (const kind of holds.length ? this._utDealCredits() : []) {
      const first = this._utCreditArea(holds);
      for (const a of [first, ...shuffle(holds.filter((x) => x !== first))]) if (this._utSpawnPickup(kind, a)) break;
    }
    // (9.0.0: the water slides are the water park areas' own now, laid by _uaSetupAll through _utAddSlide.)
    u.slide = null;
    // The glass cases: one in some of the battle areas, islands and labyrinths.
    // (9.0.0: an abyss's and a museum's own cases are laid already, by _uaSetupAll.)
    if (this.audio.has(CASE_SOUND)) {
      // (A chaos world stage has as many, in the same places; until 10.0.17 each held a chaos time credit there.)
      const kinds = w.areas.filter((x) => CASE_KINDS.includes(x.kind));
      for (const a of shuffle(kinds)) {
        if ((u.cases.filter((c) => !c.own).length >= CASE_MAX || rand() >= CASE_CHANCE)) continue;     // (9.0.0: an abyss's or a museum's own cases are not counted)
        const avoid = [...u.pickups.map((p) => p.pos), ...u.cases.map((x) => x.pos), ...u.enemies.filter((e) => e.area === a).map((e) => [e.x, e.y]), ...(a.elevator ? [posOf(a.elevator[0], a.elevator[1])] : [])];
        const pos = randomFloor(u.world, a, rand, { from: this.playerPos, minDist: 15.0, avoid, clearance: 6.0 });
        if (pos) u.cases.push({ area: a, pos, voice: null, near: false, smashed: false });
      }
    }
    // The bus, if this world has one: due at a random moment; it comes the first time, from then, that you are where it can stop.
    u.bus = null;
    const ba = BUS_APPEARS;
    const lasts = this._utWorldLeft();
    u.busAt = (rand() < BUS_CHANCE && lasts >= ba[0] + ba[1]) ? uniform(ba[0], lasts - ba[1]) : null;
    if (u.chaos && !CHAOS_WORLD_BUSES) u.busAt = null;
    u.busElapsed = 0;
    // The safe zones' characters (each character in one zone a world).
    u.castHere = new Set();
    for (const a of w.areas.filter((x) => x.kind === 'event' && x.stem)) {
      const ch = castFor(a.stem);
      a.who = null;
      if (!ch || u.castHere.has(ch.id)) continue;
      const avoid = [...u.pickups.map((p) => p.pos), ...u.slides.filter((s) => s.area === a).flatMap((s) => [s.pos, s.pool].filter((q) => q))];
      const pos = randomFloor(u.world, a, rand, { from: this.playerPos, minDist: 8.0, avoid, clearance: 6.0 }) || randomFloor(u.world, a, rand, {});
      if (!pos) continue;
      u.castHere.add(ch.id);
      a.who = { ch, pos, state: 'greet', timer: uniform(1.0, 3.0), voice: null, beacon: null, until: 0, waitSince: 0, line: null, story: null };
    }
    this._uaReadyAll();        // (9.0.0) what an area lays once the safe zones' characters are known (a museum's own character)
    this._utRefreshRooms();
    if (!first) this.audio.setWorldLevel(1, FADE_IN);
  },

  // A water slide and its pool, in a water park area (9.0.0: until then in a safe zone whose background
  // was water). Its pool: somewhere else in the park, where you splash down; all of it inside the park
  // where there is room, so that every way out of it is the same few steps, and never so near the slide
  // that it reaches it. `avoid`: the park's other attractions.
  _utAddSlide(a, avoid = []) {
    const u = this.ut;
    const pos = randomFloor(u.world, a, rand, { avoid, clearance: 12.0 }) || randomFloor(u.world, a, rand, {});
    if (!pos) return null;
    let pool = null;
    const inside = (p) => p[0] - a.x0 * CELL >= POOL_RADIUS && a.x1 * CELL - p[0] >= POOL_RADIUS && p[1] - a.y0 * CELL >= POOL_RADIUS && a.y1 * CELL - p[1] >= POOL_RADIUS;
    for (let i = 0; i < 40 && !pool; i++) {
      const p = randomFloor(u.world, a, rand, { from: pos, minDist: SLIDE_LAND_AWAY, avoid, clearance: POOL_RADIUS + 6.0 });
      if (p && inside(p)) pool = p;
    }
    if (!pool) pool = randomFloor(u.world, a, rand, { from: pos, minDist: SLIDE_LAND_AWAY }) || randomFloor(u.world, a, rand, { from: pos, minDist: 8.0 });
    const sl = { area: a, pos, voice: null, pool };
    u.slides.push(sl);
    return sl;
  },

  // Stop and forget every sound of the world that is ending.
  _utStopWorld(fadeMs = 0) {
    const u = this.ut;
    this._uaStopAll();
    for (const v of [...u.voices]) { if (fadeMs > 0) v.fadeout(fadeMs); else v.stop(); }
    u.voices.clear();
    // The world's one-shots too (a crowd's roar, a door, the slide): a sound of the
    // old world must not fade back in with the new one (Russell, 8 Nov).
    for (const v of [...u.shots]) { if (fadeMs > 0) v.fadeout(fadeMs); else v.stop(); }
    u.shots.clear();
    u.areaSounds.clear();
    for (const e of u.enemies) e.voice = null;
    for (const p of u.pickups) p.voice = null;
    for (const s of u.projectiles) s.channel = null;
    for (const it of u.towerItems.values()) it.channel = null;
    for (const sl of u.slides || []) sl.voice = null;
    for (const c of u.cases || []) c.voice = null;
    if (u.bus) { if (u.bus.pullVoice) u.bus.pullVoice.stop(); u.bus.voice = null; u.bus.rideVoice = null; u.bus.pullVoice = null; u.bus.doorVoice = null; }
    u.lift = null;
    if (u.ride && u.ride.voice) { u.ride.voice.stop(); u.ride.voice = null; }
    u.rideMix = null;
    this.audio.listenerMix = null;
    if (u.compass.on) this._utCompassOff(true);
    this.stride = null;
  },

  // A sound of this world: played, remembered, and placed.
  // (`keep`: a cue that is never stopped to make room for newer one-shots; see
  // AudioEngine.play.)
  // (`wide`: a recording with no place that still turns with the world as you turn.)
  // (`clear`, web 6.3.3: placed, but heard past the world's muffle and fade: the compass's guide.)
  _utPlay(name, pos, { loops = 0, volume = 1.0, fadeMs = 0, height = 0, direct = false, send = null, keep = false, wide = false, clear = false } = {}) {
    const u = this.ut;
    const rel = this._utRel(pos);
    const v = this.audio.play(name, { loops, volume: 0.0, fadeMs, pos: pos ? rel : null, height, areaMix: pos && !clear ? this._utMixAt(pos) : null, direct, send, keep, wide, clear });
    if (!v) return null;
    if (pos) v.setSpatial(volume, rel[0], rel[1], this._behind(pos), height); else v.setVolume(volume, volume);
    if (loops === -1) u.voices.add(v); else u.shots.add(v);
    return v;
  },

  // One of a list, never the one heard last (so a crowd of seven roars is not
  // heard to repeat itself).
  _utFresh(list, memo) {
    const u = this.ut;
    const pool = list.length > 1 ? list.filter((n) => n !== u[memo]) : list;
    const n = choice(pool);
    u[memo] = n;
    return n;
  },

  // The world's one-shots that have finished are forgotten (a few at a time).
  _utPruneShots() {
    const u = this.ut;
    if (u.shots.size === 0) return;
    for (const v of u.shots) if (!v.busy) u.shots.delete(v);
  },

  // Where a position is, relative to the player (x east, z south).
  // Where a thing is from where you stand, in the world's own directions (east,
  // south): the listener's turning (AudioEngine.setFacing) does the rest.
  _utRel(pos) { return pos ? [pos[0] - this.playerPos[0], pos[1] - this.playerPos[1]] : [0, 0]; },

  // ---------------------------------------------------------------- turning (web 4.0.0)
  // The way you face, as a unit vector in the world ([east, south]). Squared up it
  // is exact, so a step is cell to cell with nothing left over.
  _utForward() { return forwardOf(this.ut.face); },

  // Face a new way: the listener turns, and every placed sound with it.
  _utFace(angle, instant = false) {
    const u = this.ut;
    u.face = snapFace(angle);
    this.playerFacing = this._utForward();
    this.audio.setFacing(u.face, instant);
  },

  // Whether a place is in front of you: within AIM_HALF of the way you face.
  _utInFront(pos) {
    const f = this._utForward();
    const dx = pos[0] - this.playerPos[0]; const dy = pos[1] - this.playerPos[1];
    const d = Math.hypot(dx, dy);
    return d > 0 && (dx * f[0] + dy * f[1]) / d >= Math.cos(AIM_HALF);
  },

  // Which way a direction of the world lies from the way you face: 'ahead',
  // 'right', 'behind' or 'left', whichever is nearest.
  _utSide(dir) {
    const rel = wrapAngle(Math.atan2(dir[0], -dir[1]) - this.ut.face);
    return ['ahead', 'right', 'behind', 'left'][Math.round(rel / QUARTER) % 4];
  },

  // Where a main direction of the world lies from the way you face, in words that
  // name it: "north, straight ahead", "east, to your right", "south, behind you",
  // "west, 30 degrees to your left" (to the nearest five degrees).
  _utBearing(dir) {
    const name = MAIN_WORDS[COMPASS_DIRS.findIndex((d) => d[0] === dir[0] && d[1] === dir[1])];
    let off = wrapAngle(Math.atan2(dir[0], -dir[1]) - this.ut.face);
    if (off > Math.PI) off -= TWO_PI;          // (to your right when it is more than nothing)
    const deg = Math.round(Math.abs(off) / DEG / 5) * 5;
    const side = off > 0 ? 'right' : 'left';
    if (deg < 5) return `${name}, straight ahead`;
    if (deg > 175) return `${name}, behind you`;
    if (deg === 90) return `${name}, to your ${side}`;
    return `${name}, ${deg} degrees to your ${side}`;
  },

  // You can turn on the ground and on the seabed: not on a ride, and not between worlds.
  _utCanTurn() {
    const u = this.ut;
    return !!u && u.phase !== 'silence' && (u.place === 'world' || u.place === 'seabed' || !!(u.sub && u.sub.turns));
  },

  // A quick turn (a swipe, one press of an arrow): to the next step of 30 degrees
  // that way, so three of them from a main direction reach the next one. Stopped
  // in between two steps by a held turn, it takes you onto the next step.
  _utTurnQuick(dir) {
    const u = this.ut;
    if (!this._utCanTurn()) { u.turnWas = null; return; }
    turnQuick(u, dir);
  },

  // A held turn: free until it is let go; you stop exactly there.
  _utTurnStart(dir) {
    if (!this._utCanTurn()) return;
    turnStart(this.ut, dir, (a) => this._utFace(a));
  },

  _utTurnEnd() { turnEnd(this.ut); },

  // Whatever turn is under way ends now (a pause, help, a ride): a quick turn
  // lands where it was going, a held one stops where it is.
  _utTurnStop() { turnStop(this.ut, (a, instant) => this._utFace(a, instant)); },

  // The tick of a main direction, as you pass it or land on it: north the higher one.
  _utTick(k) {
    this.audio.play(((k % 4) + 4) % 4 === 0 ? 'ut_tick_north' : 'ut_tick', { direct: true, volume: TICK_LEVEL, send: TURN_SEND });
  },

  // The softer, lower click of a quick turn that lands between two main directions.
  _utClick() {
    this.audio.play('ut_click', { direct: true, volume: CLICK_LEVEL, send: TURN_SEND });
  },

  // The turn, every frame.
  _utUpdateTurn(dt) {
    const u = this.ut;
    if (u.turn && !this._utCanTurn()) { this._utTurnStop(); return; }
    updateTurn(u, dt, {
      face: (a, instant) => this._utFace(a, instant),
      tick: (k) => this._utTick(k),
      click: () => this._utClick(),
      // Landed on its step: with the compass on, the guide beeps at once for the new way.
      landed: () => {
        if (!u.compass.on) return;
        u.compass.t = COMPASS_BEEP_EVERY;
      },
    });
  },

  _utMixAt(pos) {
    const u = this.ut;
    if (u.sub && u.place === 'cave') return { [u.sub.area.id]: 1 };     // (11.4.0) in a cave everything rings in it
    if (u.sub && u.sub.hop > 0) return echoMix(u.world, pos);     // (11.5.0) on the diving board, and as you go in, you are in the hall still
    if ((u.place !== 'world' && u.place !== 'slide' && u.place !== 'bus' && u.place !== 'coaster') || !u.world) return {};     // (9.1.28: the roller coaster rides in the park's hall)
    return echoMix(u.world, pos);
  },

  // The echo where the player stands, for every sound played with no place of its
  // own (a footstep, the countdown, a pickup's chime, the laser): set whenever the
  // player moves or the world changes under them.
  _utListenerMix() {
    this.audio.listenerMix = this._utAboard() ? { [BUS_ECHO]: 1 } : this._utMixAt(this.playerPos);
  },
  // (10.1.0) Inside the bus: from its doors opening for you until it has brought you there.
  _utAboard() { const u = this.ut; return !!u && u.place === 'bus' && !!u.bus && (u.bus.stage === 'boarding' || u.bus.stage === 'riding'); },

  // Keep a placed loop up to date: level by distance, place, behind, echo mix.
  // (10.0.2) A thing in the next area is heard by way of the doorway, never through the wall between (_utHeardAt).
  _utFollow(v, pos, level, height = 0, dull = 0, asIs = false) {     // (asIs: a thrown item, which flies where it flies)
    if (!v) return;
    const at = asIs ? pos : this._utHeardAt(pos);
    const rel = this._utRel(at);
    v.setSpatial(level, rel[0], rel[1], Math.max(this._behind(at), dull), height);
    v.setAreaMix(this._utMixAt(pos));
  },

  _utHeardAt(pos) {
    const u = this.ut;
    if (!pos || !u.world || !u.area || u.place !== 'world') return pos;
    const id = u.world.cellArea.get(key(...cellOf(pos)));
    if (id === undefined || id === u.area.id) return pos;
    return throughGap(u.area, u.world.areas[id], this.playerPos, pos);
  },

  // (9.0.0) How well a thing at `pos` in `area` is heard from where you stand: as far as the ear carries
  // in your own area (never under `floor` there); a neighbour's only within AMBIENCE_RANGE of its border,
  // as its air; nothing from further off, nor while you are not on the ground.
  _utReach(area, pos, range = HEAR_RANGE, floor = 0) {
    const u = this.ut;
    if ((u.place !== 'world' && u.place !== 'slide') || !u.area) return 0;
    const d = dist2(pos, this.playerPos);
    if (area === u.area) return Math.max(floor, levelAt(d, range));
    // (10.0.2: a neighbour behind a wall only within that of its doorway; no neighbour, not at all.)
    return levelAt(d, range) * levelAt(gapDistance(u.area, area, this.playerPos), AMBIENCE_RANGE) * (1 - (1 - SAFE_OUTSIDE) * (u.shSafe || 0));
  },

  // The echoes kept ready: the player's area and its neighbours.
  _utRefreshRooms() {
    const u = this.ut;
    // (Bug sweep, 6 December 2026: on the bus too, as _utMixAt has it. Arriving, you are set down in the
    // safe zone while still aboard, and no later refresh came when you stepped off, so the safe zone had
    // no echo until you crossed a border.)
    // (9.1.15: and on a water slide, which is above the water in a water park's hall: the climb, the rush
    // and the splash ring in it, as in the Water Park.)
    // (11.4.0, Russell, 28 December 2026: "the caves do not have reverb".) Inside a cave its echo is the cave mouth's, that of
    // Volcanic Caves' first caves. Every echo was let go as you drove in, and the whole cave was dry.
    // (11.5.0: and the park's hall is kept ready while you are in its diving pool, for the board and the splash to ring in; under the
    // water nothing else does, _utMixAt.)
    if (u.sub && (u.place === 'cave' || u.place === 'dive')) { const a = u.sub.area; this.audio.setAreaRooms([{ id: a.id, room: a.room, stretch: a.stretch }]); return; }
    if (u.place !== 'world' && u.place !== 'bus' && u.place !== 'slide' && u.place !== 'coaster') { this.audio.setAreaRooms([]); return; }
    const near = this._utNearAreas();
    this.audio.setAreaRooms([...near.map((a) => ({ id: a.id, room: a.room, stretch: a.stretch })), ...(this._utAboard() ? [{ id: BUS_ECHO, room: BUS_CABIN, stretch: 1 }] : [])]);
  },

  _utNearAreas() {
    const u = this.ut;
    const a = u.area;
    if (!a) return [];
    const ids = new Set([a.id]);
    for (const b of a.borders) ids.add(b.a === a.id ? b.b : b.a);
    return u.world.areas.filter((x) => ids.has(x.id));
  },

  // ---------------------------------------------------------------- enemies
  _utSpawnEnemy(a, mul = this._utSpeedMul(), atStart = false) {
    const u = this.ut;
    const avoid = u.enemies.filter((e) => e.area === a).map((e) => [e.x, e.y]);
    const pos = randomFloor(u.world, a, rand, { from: this.playerPos, minDist: 14.0, avoid, clearance: 6.0 })
      || randomFloor(u.world, a, rand, { from: this.playerPos, minDist: 10.0 });
    if (!pos) return null;
    let e;
    if (a.kind === 'tower') {
      const diff = this._utThrowerDifficulty();
      e = new TowerEnemy([0, 0], diff, randint(0, 9), ARENA, 1, 0);
      // The hits it takes grow with the minutes, not the square root of the difficulty
      // alone: items are won one race at a time here (tower one caps them by floor).
      e.hitsNeeded = this._utThrowerHits();     // (8.4.41; 9.1.32: in Chaos's worlds too)
      e.kind = 'thrower';
      e.area = a;
      [e.x, e.y] = [pos[0] - a.centre[0], pos[1] - a.centre[1]];
      e.baseSpeed = e.speed = e.speed * mul;
      e.throwCd = e.baseThrowCd = e.throwCd / mul;
      e.cooldown = e.throwCd;
      e.notice = atStart ? 2.5 : 1.0;
      e.voice = null;
    } else {
      e = new Chaser(a, pos, this._utChaserSpeed(), randint(0, 9));
    }
    u.enemies.push(e);
    return e;
  },

  _utEnemyPos(e) { return e.kind === 'thrower' ? [e.x + e.area.centre[0], e.y + e.area.centre[1]] : [e.x, e.y]; },

  _utKillEnemy(e, hitBy) {
    const u = this.ut;
    const pos = this._utEnemyPos(e);
    if (e.voice) { e.voice.stop(); u.voices.delete(e.voice); e.voice = null; }
    u.enemies.splice(u.enemies.indexOf(e), 1);
    u.kills += 1;
    this._utScore(POINTS[e.kind], { fight: true });
    const d = dist2(pos, this.playerPos);
    const bang = Math.min(0.5, d * 0.015);
    this._utLater(bang, 'explosion', pos);
    // In a battle area the crowd erupts the moment the bang is heard (Russell, 8
    // Nov): all round you, in the area's room.
    if (e.area && e.area.crowd && e.area === u.area) {
      const roar = ROARS.filter((n) => this.audio.has(n));
      if (roar.length) { const name = this._utFresh(roar, 'lastRoar'); this._utLater(bang + ROAR_AFTER, name, null, { volume: ARENA_ROAR_LEVEL * UT_CROWD_TRIM, send: crowdSend(name) }); }
    }
    if (e.kind === 'thrower') {
      // Its throws in the air go with it.
      for (const s of [...u.projectiles]) if (s.owner === e) this._utDropProjectile(s);
    }
    // Another comes, in a while (not for one that came for the glass: those are
    // only as many as came).
    if (e.hunter) return;
    const a = e.area;
    const t = u.respawn.get(a.id) || [];
    t.push(uniform(...(u.chaos ? RESPAWN_ENEMY : along(ULT_RESPAWN, u.elapsed))));
    u.respawn.set(a.id, t);
  },

  _utDropProjectile(s) {
    const u = this.ut;
    if (s.channel) { s.channel.stop(); u.voices.delete(s.channel); s.channel = null; }
    const i = u.projectiles.indexOf(s);
    if (i >= 0) u.projectiles.splice(i, 1);
  },

  // Struck: the damage of the moment, never over the cap; the run ends at zero.
  // (9.0.1) `quiet`: no blow and no crowd, the health only (the Edge's landing, whose thud is the cue).
  // (11.5.0) `cost`: a cost of its own, not the moment's (a toy room's). And after every hit the voice says the health left.
  _utHurt(by, { quiet = false, cost = 0 } = {}) {
    const u = this.ut;
    if (u.safe > 0 || u.hitCooldown > 0) return;
    if (u.place === 'bus' || u.place === 'slide' || u.place === 'coaster') return;   // aboard the bus, on the slide or on the roller coaster, nothing reaches you
    const dmg = cost || this._utDamage();
    u.hp = Math.max(0, u.hp - dmg);
    u.worldDamage += dmg;
    u.hitCooldown = HIT_COOLDOWN;
    // (8.2.12) The blow that ends the run is played past the 3D world's own chain (`direct`).
    // That chain is taken away the moment the run ends (stopAll: spatialOff, now), in this
    // same instant, so the last hit was cut off before any of it was heard.
    if (!quiet) this.audio.play('player_hit', { keep: true, direct: u.hp <= 0 });
    // In a battle area the crowd reacts to the blow (the last one too).
    const crowd = !quiet && !!(u.area && u.area.crowd && u.place === 'world');
    const react = HIT_REACTIONS.filter((n) => this.audio.has(n));
    if (u.hp <= 0) {
      // (Bug sweep, 6 December 2026: the last reaction is played as the last hit is, past the 3D chain
      // and outside the world's one-shots: _utGameOver stops those at once, and the run's end takes the
      // 3D chain away in this same instant, so it was cut off before any of it was heard.)
      if (crowd && react.length) { const name = this._utFresh(react, 'lastReact'); this.audio.play(name, { volume: HIT_REACT_LEVEL * UT_CROWD_TRIM, keep: true, direct: true }); }
      this._utGameOver();
      return;
    }
    if (crowd && react.length) { const name = this._utFresh(react, 'lastReact'); this._utLater(HIT_REACT_AFTER, name, null, { volume: HIT_REACT_LEVEL * UT_CROWD_TRIM, send: crowdSend(name) }); }
    // Tower's low-health warning, with its words and its threshold.
    const low = Math.max(35, 2 * dmg);
    if (u.hp <= low && !u.lowWarned) {
      u.lowWarned = true;
      this.audio.play('health_low', { keep: true });
      this.tts.speak(`Health low. ${u.hp}.`, { interrupt: true });
    } else this.tts.speak(healthLeft(u.hp), { interrupt: true });
  },

  _utRemovePickup(p) {
    const u = this.ut;
    if (p.voice) { p.voice.stop(); u.voices.delete(p.voice); p.voice = null; }
    const i = u.pickups.indexOf(p);
    if (i >= 0) u.pickups.splice(i, 1);
  },

  // ---------------------------------------------------------------- pickups
  _utSpawnPickup(kind, area, { safe = false, pos = null } = {}) {
    const u = this.ut;
    const taken = u.pickups.map((p) => p.pos);
    // (8.4.45) A cartridge is never within AMMO_APART (five steps) of another, whatever area either lies in
    // (js/ammo-spacing.js); other pickups keep their own seven units. With no such place, none is laid now
    // (a timer tries again; a new world lays it in another area).
    const ammo = kind === 'ammo' ? u.pickups.filter((q) => q.kind === 'ammo').map((q) => q.pos) : [];
    let at = pos;
    for (let i = 0; i < 8 && !at; i++) {
      const c = randomFloor(u.world, area, rand, { from: this.playerPos, minDist: 10.0, avoid: taken, clearance: 7.0 });
      if (!c) break;
      if (apartFrom(c, ammo)) at = c;
    }
    const p = { kind, area, safe, pos: at };
    if (!p.pos) return null;
    if (area.elevator && cellOf(p.pos)[0] === area.elevator[0] && cellOf(p.pos)[1] === area.elevator[1]) return null;
    if (kind === 'ammo') { p.shots = this._utShotsPerCartridge(); p.beacon = 'ammo_beacon'; p.gain = 0.55; }
    else if (kind === 'credit' && u.chaos) { p.value = pickChaosCredit(rand()); p.chaosTime = true; p.beacon = CHAOS_CREDIT_BEACON[p.value]; p.gain = 0.7; }     // (9.1.32)
    else if (kind === 'health') { p.value = pickHealthCredit(rand(), BIG_HEALTH_CREDITS); p.beacon = POTION_BEACON; p.gain = 0.8; }
    else { p.value = choice(CREDIT_VALUES); p.beacon = creditBeacon(p.value, CREDIT_VALUES); p.gain = 0.7; }
    u.pickups.push(p);
    return p;
  },

  // (10.0.17) An area for a credit: one that has none yet, of points, time or health, while there is one, so that two seldom call at once.
  _utCreditArea(list) {
    const free = list.filter((a) => !this.ut.pickups.some((p) => p.area === a && (p.kind === 'credit' || p.kind === 'health')));
    return choice(free.length > 1 || (free.length && list.length < 3) ? free : list);      // (with one left free, all would come there)
  },

  _utTakePickup(p) {
    const u = this.ut;
    const safe = this._utInSafeZone();
    if (p.voice) { p.voice.stop(); u.voices.delete(p.voice); p.voice = null; }
    u.pickups.splice(u.pickups.indexOf(p), 1);
    if (p.kind === 'ammo') {
      u.ammo += p.shots;
      this.audio.play('ammo');
      if (!safe) this._utScore(POINTS.ammo);
      if (p.safe) u.timers.push({ at: SAFE_AMMO_EVERY, kind: 'ammo', area: p.area, safe: true });
      else u.timers.push({ at: uniform(RESPAWN_PICKUP[0], RESPAWN_PICKUP[1]), kind: 'ammo' });
    } else if (p.kind === 'chest') {
      this._utOpenChest();
    } else if (p.kind === 'health') {
      this._chaosHealthTake(p.value);
    } else if (p.kind === 'credit') {
      this.audio.play(p.chaosTime ? chaosCreditCoins(p.value) : creditCoins(p.value, CREDIT_VALUES));     // (10.0.0: one, two or three coins)
      // (9.1.32) In a Chaos world, its seconds, wherever it lay. (10.0.17, Russell: "it shouldn't be saying the time you get out loud";
      // the beacon and the coins say it, as in every level.)
      if (p.chaosTime) { this._utChaosTime(p.value); return; }
      this._utScore(p.value, { safeOk: true });      // (10.0.17: in a safe zone too; until 10.0.14 one taken there paid nothing, though its coins rang)
    }
  },

  // What credits a new world has, by chance: 'health' or 'credit' for each.
  _utDealCredits() {
    if (this.ut.chaos) return Array.from({ length: randint(CREDITS_A_WORLD[0], CREDITS_A_WORLD[1]) }, () => (rand() < CREDIT_HEALTH_SHARE ? 'health' : 'credit'));
    const roll = rand();
    const n = roll < HEALTH_CHANCES[0] ? 0 : roll < HEALTH_CHANCES[0] + HEALTH_CHANCES[1] ? 1 : 2;
    const deals = Array(n).fill('health');
    if (rand() < CREDIT_POINTS) deals.push('credit');
    return deals;
  },

  _utSpawnTowerItem(a) {
    const u = this.ut;
    const old = u.towerItems.get(a.id);
    if (old && old.channel) { old.channel.stop(); u.voices.delete(old.channel); }
    // Where a tower floor puts it: 12 to 30 units from you (from the area's middle
    // while you are elsewhere), clear of the rival; failing that, anywhere in the area.
    const from = u.area === a ? this.playerPos : a.centre;
    const avoid = u.enemies.filter((e) => e.area === a).map((e) => this._utEnemyPos(e));
    const pos = randomFloor(u.world, a, rand, { from, minDist: ITEM_NEAR[0], maxDist: ITEM_NEAR[1], avoid, clearance: 10.0 })
      || randomFloor(u.world, a, rand, { from, minDist: ITEM_NEAR[0], maxDist: ITEM_NEAR[1] * 1.5, avoid, clearance: 6.0 })
      || randomFloor(u.world, a, rand, { from, minDist: 10.0, avoid, clearance: 10.0 });
    if (!pos) { u.towerItems.delete(a.id); return; }
    const item = new TowerItem([0, 0], ARENA);
    [item.x, item.y] = [pos[0] - a.centre[0], pos[1] - a.centre[1]];
    item.area = a;
    item.channel = null;
    u.towerItems.set(a.id, item);
  },

  _utItemPos(item) { return [item.x + item.area.centre[0], item.y + item.area.centre[1]]; },

  // How many tower items the player holds. They are carried like ammo, from area
  // to area and from world to world, and thrown only in a tower area (Russell,
  // 10 Nov: so that the player is not hunting for items all the time. Until web
  // 3.3.0 they belonged to the tower area they were picked up in, and were gone
  // on leaving it).
  _utItemsHeld() { return this.ut.items; },

  // ---------------------------------------------------------------- timing
  _utLater(delay, name, pos, opts = {}) {
    const u = this.ut; const worldNo = u.worldNo;
    const fire = () => {
      // Only in the run and the world it was meant for: a roar due as the world
      // ends is not heard in the next one.
      // (8.2.12) Told by the run's own state, not its number: two chaos world stages one
      // after the other are the same run and both world 1, so a bang or a roar due as the
      // first ended was heard in the second.
      if (this.ut !== u || u.worldNo !== worldNo) return;
      // (8.2.12) Help or the quit question opened from the run holds the sound, as a pause
      // does. The state was looked at first, so these two were never reached and a sound
      // due then was lost: a kill's bang or the crowd's roar, with Help opened that instant.
      const held = (this.state === 'confirm_exit' || this.state === 'help') && this.prevState === STATE;
      if (this.state !== STATE && !held) return;
      if (this.isPaused || held) { setTimeout(fire, 250); return; }
      this._utPlay(name, pos, opts);
    };
    setTimeout(fire, Math.max(0, delay) * 1000);
  },

  // ---------------------------------------------------------------- the frame
  updateUltimateMode(dt) {
    const u = this.ut;
    if (!u || this.isPaused) return;
    // (8.2.12) A fresh sound engine in the middle of a run (js/audio.js _renew) makes the 3D
    // world's chain anew, open and at full level. So a regeneration's fade-out was gone; it is put
    // back in the first frame on the new engine.
    if (u.engine !== this.audio.ctx) {
      if (u.engine) {
        if (u.phase === 'fading') this.audio.setWorldLevel(0, Math.max(0.05, u.worldTime));
      }
      u.engine = this.audio.ctx;
    }
    if (u.phase === 'silence' || u.phase === 'fadein') {
      u.gap -= dt;
      if (u.phase === 'silence' && u.gap <= 0) {
        this._utNewWorld();
        return;
      }
      if (u.phase === 'fadein' && u.gap <= 0) u.phase = 'play';
    }
    if (u.phase === 'silence') return;
    // (9.0.0, Russell, in his own words of the limit) The clocks wait only while a character is actually
    // telling the story line and you are within three steps of them: a safe zone's character, or a
    // museum's. Walk further away and the clocks run again; come back while they still talk and the clocks
    // wait again. Greetings and call-backs never hold anything. In Ultimate Mode the run's clock and the
    // world's; in a Chaos world the world's clock and the chaos clock. (A deliberate exception to the
    // clock rule of 7 December 2026.)
    // (10.1.0, Russell, 24 December 2026) And while there is nothing you can do: the elevator, the bus, the slide, a fall, a drop.
    const hush = this._utStoryNear() || this._utHelpless();
    u.hush = hush;
    const ct = hush ? 0 : dt;
    // A chaos world stage runs on the chaos clock too (its end is the run's end).
    if (u.chaos && !hush) {
      if (this._advanceTimer(dt)) return;
      if (this.state !== STATE || this.ut !== u) return;
    }
    u.elapsed += ct;
    if (!u.monkMet && u.place === 'world' && u.area && u.area.stem === MONASTERY_ZONE) u.monkMet = true;     // (10.0.12)
    if (!u.chaos && !this.utNoClock && this._utRunClock()) return;   // (utNoClock: the long tests' runs, which play for far more than ten minutes)
    if (u.safe > 0) u.safe -= dt;
    if (u.hitCooldown > 0) u.hitCooldown -= dt;
    // (10.1.0, Russell, 24 December 2026) It does not end while you are busy in a place of its own: WORLD_WAIT seconds of that in
    // each world, all visits together; then it ends all the same, and the next one takes you with it.
    const holds = !hush && !u.lastWorld && u.waited < WORLD_WAIT && u.worldTime - ct <= COUNT_FROM && this._utBusy();
    if (holds) u.waited += ct; else u.worldTime -= ct;
    // (8.4.47, bug review) Time won in a world (a glass case, a chest, a gift, the world's mercy) could move
    // its end into the run's last RUN_LAST_WORLD seconds, where a world is not to end (8.4.35): its five-beep
    // count then sounded over the run's own, and a new world began for a few seconds. Such a world now lasts
    // to the end of the run, as one that began that late always has (_utBeginWorld).
    if (!u.chaos && !this.utNoClock && !u.lastWorld && (RUN_SECONDS - u.elapsed) - u.worldTime < RUN_LAST_WORLD) {
      u.lastWorld = true;
      u.worldTime = Math.max(u.worldTime, RUN_SECONDS - u.elapsed + COUNT_FROM + FADE_OUT + 1);
    }
    // Nothing says how long is left: the five-second count is the only warning.
    const left = Math.ceil(u.worldTime);
    if (left >= 1 && left <= COUNT_FROM && left !== u.lastCount && !u.lastWorld) {
      u.lastCount = left;
      this.audio.play('countdown_high', { keep: true });   // the only warning there is: never crowded out
    }
    // (6.0.0 review fix) Time won during the fade (a case smashed, a chest, a gift, the
    // world's mercy, in the world's last two seconds) brings the world back: it had
    // stayed faded out, silent, for all the time just won.
    if (u.phase === 'fading' && u.worldTime > FADE_OUT) {
      u.phase = 'play';
      u.lastCount = -1;
      this.audio.setWorldLevel(1, 0.3);
    }
    if (u.phase === 'play' && u.worldTime <= FADE_OUT) {
      u.phase = 'fading';
      this.audio.setWorldLevel(0, FADE_OUT);
      u.fadeHeld = false;
    }
    // (10.0.22, the bug hunt) The fade waits wherever the world's clock does: a character telling their story is heard, and the
    // Help or the quit question leaves it where it stood. (It ran on, and you came back to a silent world with enemies in it.)
    if (u.phase === 'fading') {
      if ((hush || holds) && u.fadeHeld !== 'story') { u.fadeHeld = 'story'; this.audio.setWorldLevel(1, 0.3); }
      else if (!hush && !holds && u.fadeHeld) { u.fadeHeld = false; this.audio.setWorldLevel(0, Math.max(0.05, u.worldTime)); }
    }
    if (u.worldTime <= 0) {
      this._utEndWorld();
      return;
    }
    this._utBusClock(dt);
    this._utUpdateTurn(dt);
    // (10.1.0: the guide beeps while you play; the compass no longer freezes the world.)
    if (u.compass.on) this._utGuideTick(dt);
    if (u.sub) {
      // (9.0.0) In a place of an area's own (a drive, a cave, a fall, the abyss below): the world goes on
      // around you, as on the slide.
      u.sub.mod.subUpdate(this, u.sub, dt);
      if (this.state !== STATE || this.ut !== u) return;
      if (u.sub) { this._utTimers(dt); this._utUpdateEnemies(dt); if (this.state !== STATE) return; this._utUpdateProjectiles(dt); if (this.state !== STATE) return; this._uaUpdate(dt, false); this._utUpdateSounds(dt); return; }
    }
    if (u.place === 'ride') { this._utUpdateRide(dt); return; }
    if (u.place === 'slide') {
      // On the water slide: the world goes on around you, you cannot act.
      this._utUpdateSlide(dt);
      if (u.place === 'slide') { this._utTimers(dt); this._utUpdateEnemies(dt); if (this.state !== STATE) return; this._utUpdateProjectiles(dt); this._utUpdateSounds(dt); return; }
    }
    this._utUpdateBus(dt);
    if (u.place === 'bus') { this._utTimers(dt); this._utUpdateEnemies(dt); if (this.state !== STATE) return; this._utUpdateSounds(dt); return; }
    if (u.place === 'seabed') { this._utUpdateSeabed(dt); this._utUpdateSounds(dt); return; }
    this._utTimers(dt);
    this._utUpdateEnemies(dt);
    if (this.state !== STATE) return;
    this._utUpdatePickups();
    this._utUpdateCases(dt);
    this._utUpdateTower(dt);
    this._utUpdateLift(dt);
    this._utUpdateCast(dt);
    this._uaUpdate(dt, true);     // (9.0.0) the new kinds of area
    if (this.state !== STATE || this.ut !== u) return;
    this._utUpdateSounds(dt);
  },

  // (10.1.0) Nothing you can do: in the elevator, either way; on the bus, from its doors opening until you step off; on the water
  // slide; falling off the Edge, and in the elevator up from below it; dropping through a cave's hole; the seconds after a bomb.
  _utHelpless() {
    const u = this.ut; const s = u && u.sub;
    return !!u && (u.place === 'ride' || u.place === 'bus' || u.place === 'slide' || (!!s && (s.stage === 'fall' || s.stage === 'ride' || s.drop > 0 || s.hold > 0)));
  },
  // (10.1.0) Busy in a place of its own: the seabed, a drive, a cave, the diving pool, the abyss below the Edge.
  _utBusy() {
    const u = this.ut;
    return u.place === 'seabed' || (!!u.sub && BUSY_SUBS.includes(u.sub.place));
  },

  // (9.0.0) Whether a character is telling you a story line now, from within three steps. (9.1.48: a line heard out is over,
  // also when nothing else noticed it, and the clocks stood still.)
  _utStoryNear() {
    const u = this.ut;
    if (!u.world || u.place !== 'world' || !u.area) return false;
    const w = u.area.who;
    if (w && w.state === 'telling' && ((w.voice && w.voice.busy) || w.until > 0) && dist2(w.pos, this.playerPos) <= STORY_NEAR) return true;
    const m = AREAS[u.area.kind];
    return !!(m && m.telling && m.telling(this, u.area));
  },

  // (8.4.35) The run's clock: its time left said as js/clock.js has it (RUN_SAY_FAR), and the final round at zero. True when the run is over.
  _utRunClock() {
    const u = this.ut;
    const left = RUN_SECONDS - u.elapsed;
    // (10.0.12: the game's one rule, js/clock.js: thirty seconds is said too, and the last five are counted. RUN_SAY_FAR: his
    // calls of 8.4.35 above four minutes.)
    clockCalls(this, u, u.runLeft === undefined ? left : u.runLeft, left, { far: (m) => RUN_SAY_FAR.includes(m) });
    u.runLeft = left;
    if (left <= 0) {
      u.timeUp = true;
      this._utFinalStart();
      return true;
    }
    return false;
  },

  // ---------------------------------------------------------------- the final round (8.4.38)
  _utFinalStart() {
    const u = this.ut;
    // (10.0.22, the bug hunt: the world fades away, as the Help says. It was cut off at its loudest.)
    this._utStopWorld(400);
    if (this.audio.spatial) this.audio.spatialOff();
    else this.audio.setAreaRooms([]);
    if (this.audio.trimBig) this.audio.trimBig();
    u.final = { hits: 0, mult: this._utMultiplier(), won: false };
    const filled = u.ammo < FINAL_SHOTS; if (filled) u.ammo = FINAL_SHOTS;     // (10.0.11)
    u.place = 'final';
    this.state = 'wizard';     // (js/modes/cursedpark.js WZ_STATE: his fight plays in Wizard's state; this mode still owns the run, ownsRun)
    this._syncRoom();
    this._cpBegin({ chaos: false, wz: true, ult: { stages: FINAL_STAGES, places: shuffle([...FINAL_PLACES]).slice(0, FINAL_STAGES.length - 1) } });
    if (filled && this.audio.has('ammo')) this.audio.play('ammo');     // (the pickup's own sound)
  },

  _utFinalHit(n) {
    const u = this.ut;
    if (!u || !u.final) return;
    u.final.hits += n;
    u.points += Math.round(FINAL_HIT_POINTS * n * u.final.mult);
  },

  _utFinalWon() {
    const u = this.ut;
    if (!u || !u.final) return;
    u.final.won = true;
    u.points += Math.round(FINAL_WIN_POINTS * u.final.mult);
    if (this.cp) this.cp.done = true;
    this.triggerGameOver();
  },

  _utFinalHurt(kind) {
    const u = this.ut; const cp = this.cp;
    if (!u || !cp) return;
    const dmg = kind === 'ride' ? FINAL_RIDE : FINAL_BOLT;
    u.hp = Math.max(0, u.hp - dmg);
    if (u.hp <= 0) { u.final.died = true; cp.done = true; this.triggerGameOver(); return; }
    this._cpBellaFirst();     // (10.0.22)
    this.tts.speak(healthLeft(u.hp), { interrupt: true });
    // (8.4.39) Now and then his taunt, once the voice has said your health.
    if (!cp.speaker && rand() < FINAL_TAUNT) this._cpUltTaunt();
  },

  _utEndWorld() {
    const u = this.ut;
    const base = u.worldPoints;
    const well = base >= WELL_POINTS && u.worldDamage <= WELL_DAMAGE;
    if (well) u.speedBonus = Math.min(this._utSpeedCap(), u.speedBonus * SPEED_WELL);
    // A chaos world stage ends here: no new world, straight on to chaos's next stage.
    if (u.chaos) { this._utChaosWorldDone(); return; }
    u.worlds += 1;
    this._utStopWorld();
    this.audio.setWorldLevel(0, 0.01);
    this.audio.setAreaRooms([], { now: true });   // the old rooms go at once: nothing of them is heard again
    u.phase = 'silence';
    u.gap = SILENCE;
    u.worldTime = 0;
    // No gap: the next world is there the moment the count reaches zero.
    if (SILENCE <= 0) this._utNewWorld();
  },

  _utTimers(dt) {
    const u = this.ut;
    const noSpawn = u.worldTime <= NO_SPAWN_FROM;
    // Pickups coming back.
    for (const t of [...u.timers]) {
      t.at -= dt;
      if (t.at > 0 || noSpawn) continue;
      u.timers.splice(u.timers.indexOf(t), 1);
      const w = u.world;
      let area = t.area;
      if (!area) {
        const plain = (a) => PICKUP_KINDS.includes(a.kind);     // (9.0.0)
        let pool = w.areas.filter(plain);
        if (!pool.length) pool = w.areas.filter((a) => a.kind === 'event');
        // A cartridge comes back in an area without one, while there is such an area;
        // first of all the battle or island area you are fighting in, if it has none
        // (web 6.3.3, Russell, 21 November 2026: late in a run he "couldn't even find a
        // single shot of ammo" there). It still lies away from you, as every cartridge does.
        const yours = u.place === 'world' ? u.area : null;
        const none = (a) => !u.pickups.some((p) => p.kind === 'ammo' && p.area === a);
        if (t.kind === 'ammo' && yours && (yours.kind === 'battle' || yours.kind === 'island' || yours.kind === 'cursed') && none(yours)) area = yours;
        else if (t.kind === 'ammo') { const empty = pool.filter(none); if (empty.length) pool = empty; }
        if (!area) area = choice(pool.length ? pool : w.areas);
      }
      // No spot found this time (a crowded area): tried again in a moment.
      if (!this._utSpawnPickup(t.kind, area, { safe: !!t.safe })) { t.at = 2.0; u.timers.push(t); }
    }
    // Enemies coming back.
    for (const [id, list] of u.respawn) {
      for (let i = list.length - 1; i >= 0; i--) {
        list[i] -= dt;
        if (list[i] > 0 || noSpawn) continue;
        list.splice(i, 1);
        this._utSpawnEnemy(u.world.areas[id]);
      }
    }
  },

  // ---------------------------------------------------------------- enemies, every frame
  // Which of your area's chasers come for you now (6.3.3, see CHASERS_AT_ONCE): those
  // already coming, and hunters, and while there is room, the nearest of those waiting.
  _utPickComing(a) {
    const u = this.ut;
    const mine = u.enemies.filter((e) => e.kind !== 'thrower' && e.area === a);
    let n = mine.filter((e) => e.hunter || e.coming).length;
    const most = this._utChasersAtOnce();
    if (n >= most) return;
    const waiting = mine.filter((e) => !e.hunter && !e.coming)
      .sort((p, q) => dist2([p.x, p.y], this.playerPos) - dist2([q.x, q.y], this.playerPos));
    for (const e of waiting) {
      if (n >= most) break;
      e.coming = true;
      n += 1;
    }
  },

  _utUpdateEnemies(dt) {
    const u = this.ut;
    const steps = u.steps; u.steps = [];
    // On the bus or the slide you are out of their reach and out of their minds:
    // a thrower only races for items, a chaser wanders (Russell, 8 Nov: on the bus
    // the throwers kept throwing).
    const here = u.place === 'world' ? u.area : null;
    if (here) this._utPickComing(here);
    for (const e of [...u.enemies]) {
      if (e.kind === 'thrower') { this._utUpdateThrower(e, dt, e.area === here); continue; }
      const a = e.area;
      const was = [e.x, e.y];
      if (a !== here) e.coming = false;     // (you left: it waits its turn again)
      // A chaser woken by breaking glass hunts you only while you are on the ground
      // in its area: get out of the area (or onto a bus, or down the lift) and it
      // gives up and is gone.
      if (e.hunter && a !== here) { this._utDropHunter(e); continue; }
      if (e.hunter) e.age += dt;
      if (a === here && !e.hunter && !e.coming) {
        // Waiting its turn (6.3.3): it wanders its area, never toward you, and backs
        // away if you come within CHASER_KEEP_OFF of it.
        const ax = e.x - this.playerPos[0]; const ay = e.y - this.playerPos[1];
        const ad = Math.hypot(ax, ay);
        if (ad < CHASER_KEEP_OFF && ad > 1e-6) {
          const go = e.speed * 0.6 * dt;
          e.x += ax / ad * go; e.y += ay / ad * go;
          e.goal = null;
        } else {
          e.goalTimer -= dt;
          if (!e.goal || e.goalTimer <= 0 || dist2(e.goal, this.playerPos) < CHASER_KEEP_OFF) {
            e.goal = randomFloor(u.world, a, rand, { from: this.playerPos, minDist: CHASER_KEEP_OFF + 3.0 }) || [e.x, e.y];
            e.goalTimer = uniform(4, 9);
          }
          const dx = e.goal[0] - e.x; const dy = e.goal[1] - e.y;
          const d = Math.hypot(dx, dy);
          if (d > 0.5) { e.x += dx / d * e.speed * 0.4 * dt; e.y += dy / d * e.speed * 0.4 * dt; }
        }
      } else if (a === here) {
        // Straight at you; but in a labyrinth a hunter cannot come through the
        // walls, so it follows the corridors, square by square, the shortest way.
        let to = this.playerPos;
        if (e.hunter && a.kind === 'labyrinth') {
          const mine = cellOf([e.x, e.y]); const yours = cellOf(this.playerPos);
          e.pathT = (e.pathT || 0) - dt;
          if (!e.path || e.pathT <= 0 || !e.pathGoal || e.pathGoal[0] !== yours[0] || e.pathGoal[1] !== yours[1]) {
            e.path = routeToward(u.world, mine, null, yours) || [];
            e.pathGoal = yours; e.pathT = 0.6;
          }
          while (e.path.length && e.path[0][0] === mine[0] && e.path[0][1] === mine[1]) e.path.shift();
          if (e.path.length) to = posOf(e.path[0][0], e.path[0][1]);
        }
        const dx = to[0] - e.x; const dy = to[1] - e.y;
        const d = Math.hypot(dx, dy);
        if (d > 0) { const go = Math.min(d, e.speed * dt); e.x += dx / d * go; e.y += dy / d * go; }
      } else {
        // Not in its area: it wanders slowly between spots of its own area.
        e.goalTimer -= dt;
        if (!e.goal || e.goalTimer <= 0) { e.goal = randomFloor(u.world, a, rand) || [e.x, e.y]; e.goalTimer = uniform(4, 9); }
        const dx = e.goal[0] - e.x; const dy = e.goal[1] - e.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.5) { e.x += dx / d * e.speed * 0.4 * dt; e.y += dy / d * e.speed * 0.4 * dt; }
      }
      // Never out of its area.
      e.x = Math.max(a.x0 * CELL, Math.min(a.x1 * CELL, e.x));
      e.y = Math.max(a.y0 * CELL, Math.min(a.y1 * CELL, e.y));
      if (a !== here) continue;
      if (!e.hunter && !e.coming) continue;   // (6.3.3: one waiting its turn never strikes)
      // (10.0.21, the bug hunt) Measured to where you stand pulled back into the area's own square: an area's border line
      // (a doorway, an open border) counts as the area, yet its chasers may go no further than its last row, one step short
      // of you, so they lined up there to be shot and none could ever touch you. Now one beside you on the line strikes.
      const inArea = this._utInArea(a);
      let d = Math.min(dist2([e.x, e.y], this.playerPos), dist2([e.x, e.y], inArea));
      for (const [p, q] of steps) d = Math.min(d, pointToSegment(was[0], was[1], p, q));
      if (d < CHASER_TOUCH && u.safe <= 0 && u.hitCooldown <= 0) {
        this._utHurt(e);
        if (this.state !== STATE) return;
        // It struck: set back, and it comes again.
        const back = randomFloor(u.world, a, rand, { from: this.playerPos, minDist: CHASER_PUSH });
        if (back) { [e.x, e.y] = back; e.path = null; }
      }
    }
  },

  // A thrower: Tower Mode's rival, in its own area (local coordinates about the
  // area's centre). It contests the area's item and throws only while you are in
  // the area; the wind-up is the warning, and a throw is committed to where you
  // stood, as in Tower Mode.
  _utUpdateThrower(e, dt, playerHere) {
    const u = this.ut;
    const a = e.area;
    const local = [this.playerPos[0] - a.centre[0], this.playerPos[1] - a.centre[1]];
    const item = u.towerItems.get(a.id) || null;
    const itemPos = item ? [item.x, item.y] : null;
    if (playerHere) e.update(local, itemPos, ARENA, dt);
    else {
      // You are elsewhere: it only races for items, calmly, and holds what it has.
      // (Bug sweep, 6 December 2026: a wind-up or a volley you walked away from is dropped, the items
      // kept: it was frozen part done and went off when you came back, with no wind-up heard, at where
      // you had stood.)
      if (e.winding > 0 || e.pending > 0) { e.winding = 0; e.pending = 0; e.aim = null; e.volleySize = 0; e.dumping = false; }
      e.floorTime += dt; e.sinceThrow += dt;
      if (e.notice > 0) e.notice -= dt;
      if (e.recover > 0) e.recover -= dt;
      if (itemPos && e.items < e.capacity) {
        const mx = itemPos[0] - e.x; const my = itemPos[1] - e.y; const md = Math.hypot(mx, my);
        if (md > 0.4) { e.x += mx / md * e.speed * dt; e.y += my / md * e.speed * dt; }
      }
    }
    // Only where the floor is (a tower area has no walls, but the square has edges).
    e.x = Math.max(-ARENA, Math.min(ARENA, e.x));
    e.y = Math.max(-ARENA, Math.min(ARENA, e.y));
    const pos = this._utEnemyPos(e);
    // The race for the item.
    if (item && e.items < e.capacity && e.winding <= 0 && e.recover <= 0 && e.notice <= 0 && e.pending <= 0) {
      if (Math.hypot(item.x - e.x, item.y - e.y) < 1.2) {
        e.items += 1;
        e.sinceThrow = 0.0;
        const gp = this._utItemPos(item);
        if (item.channel) { item.channel.stop(); u.voices.delete(item.channel); }
        u.towerItems.delete(a.id);
        { const lv = this._utReach(a, gp); if (lv > 0.01) this._utPlay('enemy_grab', this._utHeardAt(gp), { volume: lv }); }     // (10.0.2: never through a wall, from a tower area you are not in)
        this._utSpawnTowerItem(a);
      }
    }
    if (!playerHere || u.safe > 0) return;
    const level = levelAt(dist2(pos, this.playerPos));
    if (e.winding > 0) {
      e.winding -= dt;
      if (e.winding <= 0) { e.pending = Math.max(1, Math.min(e.volleySize, e.items)); e.shotTimer = 0.0; }
    } else if (e.pending > 0) {
      e.shotTimer -= dt;
      if (e.shotTimer <= 0) {
        e.items -= 1; e.pending -= 1;
        let target = e.aim !== null ? e.aim : [...local];
        const total = Math.max(1, e.volleySize);
        const offsets = volleySpread(total);
        const ang = offsets[Math.min(offsets.length - 1, total - 1 - e.pending)];
        const tdx = target[0] - e.x; const tdy = target[1] - e.y;
        const ca = Math.cos(ang); const sa = Math.sin(ang);
        target = [e.x + tdx * ca - tdy * sa, e.y + tdx * sa + tdy * ca];
        const shot = new TowerProjectile(e.x, e.y, target, e.throwSpeed * this._utSpeedMul());
        shot.owner = e; shot.area = a;
        this._utPlay('item_throw', pos, { volume: level });
        shot.channel = this._utPlay('item_buzz', pos, { loops: -1, volume: 0.0 });
        u.projectiles.push(shot);
        e.shotTimer = e.burstGap;
        if (e.pending <= 0) {
          const wasDump = e.dumping;
          e.aim = null; e.volleySize = 0; e.dumping = false;
          e.cooldown = e.throwCd * (wasDump ? 2.2 : 1.0);
          e.recover = wasDump ? 2.6 : 1.2;
          e.sinceThrow = 0.0;
        }
      }
    } else if (e.items > 0 && e.hoarding && e.items < e.capacity && e.sinceThrow < 12.0) {
      // Hoarding (Tower's TOWER_HOARD_PATIENCE): it holds what it has.
    } else if (e.items > 0) {
      e.cooldown -= dt;
      if (e.hoarding) e.cooldown = 0.0;
      if (e.cooldown <= 0) {
        e.dumping = (e.capacity > 1 && e.items >= e.capacity) || (e.hoarding && e.items > 1);
        e.winding = e.windupLen * (e.dumping ? 1.9 : 1.0);
        if (e.dumping) e.winding = Math.max(0.9, e.winding);
        e.aim = [...local];
        e.volleySize = e.dumping ? e.items : Math.min(e.volley, e.items);
        let name;
        if (e.dumping && e.volleySize >= 3) name = 'enemy_windup_full';
        else if (e.volleySize <= 1) name = 'enemy_windup';
        else name = `enemy_windup_${Math.min(3, e.volleySize)}`;
        this._utPlay(name, pos, { volume: level, keep: true });   // the wind-up is the only warning of a throw
      }
    }
  },

  // Thrown items in flight, the tower items and the proximity beep.
  _utUpdateTower(dt) {
    this._utUpdateProjectiles(dt);
    if (this.state !== STATE) return;
    this._utUpdateTowerItem();
  },

  _utHoldFade() { const u = this.ut; if (u.phase === 'fading' && u.fadeHeld !== 'story' && this.audio.worldGain) { u.fadeHeld = 'held'; this.audio.setWorldLevel(this.audio.worldGain.gain.value, 0.01); } },

  // A place inside an area (the Edge's fall and its elevator) holds its own sounds; its next frame lets them go.
  _utHoldSub() { const s = this.ut.sub; if (s && s.mod && s.mod.subHold) s.mod.subHold(this, s, true); },

  // Where you stand, pulled back into an area's own square (on its border line you are one step outside it).
  _utInArea(a) { return [Math.max(a.x0 * CELL, Math.min(a.x1 * CELL, this.playerPos[0])), Math.max(a.y0 * CELL, Math.min(a.y1 * CELL, this.playerPos[1]))]; },

  // Throws in the air fly on wherever you are (on the slide too, so none hangs
  // buzzing in mid-air); a hit lands only on the floor (_utHurt).
  _utUpdateProjectiles(dt) {
    const u = this.ut;
    for (const s of [...u.projectiles]) {
      const a = s.area;
      const was = [s.x + a.centre[0], s.y + a.centre[1]];
      const alive = s.update(dt);
      const now = [s.x + a.centre[0], s.y + a.centre[1]];
      const here = u.area === a;
      // (10.0.22, Russell, 24 December 2026: "Yes, the same rule") Measured to you pulled back into the tower's own square too,
      // as its chasers are since 10.0.21: a throw ends at the tower's edge, a step short of someone in the doorway.
      const q = this._utInArea(a);
      const d = here ? Math.min(dist2(now, this.playerPos), pointToSegment(this.playerPos[0], this.playerPos[1], was, now), pointToSegment(q[0], q[1], was, now)) : Infinity;
      const passed = here && (this.playerPos[0] - now[0]) * s.vx + (this.playerPos[1] - now[1]) * s.vy < 0;
      if (s.channel) {
        if (passed) { s.channel.stop(); u.voices.delete(s.channel); s.channel = null; }
        else this._utFollow(s.channel, now, levelAt(dist2(now, this.playerPos)) * 0.75, 0, 0, true);
      }
      const hit = d < 2.2 && u.hitCooldown <= 0 && u.safe <= 0;
      const atWall = Math.abs(s.x) > ARENA + 0.5 || Math.abs(s.y) > ARENA + 0.5;
      if (hit || atWall || !alive || passed) {     // (10.0.22: passed, harmless once its buzz has gone by, as in Tower Mode)
        this._utDropProjectile(s);
        if (hit) { this._utHurt(s); if (this.state !== STATE) return; }
      }
    }
  },

  _utUpdateTowerItem() {
    const u = this.ut;
    // The item in the player's own tower area: walked onto, it is yours.
    const a = u.area;
    if (a && a.kind === 'tower') {
      const item = u.towerItems.get(a.id);
      if (item) {
        const pos = this._utItemPos(item);
        if (dist2(pos, this.playerPos) < PICKUP_REACH) {
          u.items += 1;
          this.audio.play('ammo');
          if (item.channel) { item.channel.stop(); u.voices.delete(item.channel); }
          u.towerItems.delete(a.id);
          for (const e of u.enemies) if (e.area === a && e.kind === 'thrower') e.registerPlayerPickup();
          this._utSpawnTowerItem(a);
        } else {
          // Tower's proximity beep for the item, rising and quickening as you close.
          const d = dist2(pos, this.playerPos);
          const interval = Math.max(0.14, Math.min(1.2, d * 0.035));
          const now = performance.now() / 1000;
          if (now - u.prox > interval) {
            u.prox = now;
            const idx = Math.max(0, Math.min(19, 19 - Math.trunc(d / 3.0)));
            this._utPlay(`prox_${idx}`, pos, { volume: levelAt(d) * 0.45 });
          }
        }
      }
    }
  },

  _utUpdatePickups() {
    const u = this.ut;
    for (const p of [...u.pickups]) {
      if (p.area !== u.area) continue;
      if (dist2(p.pos, this.playerPos) < PICKUP_REACH) this._utTakePickup(p);
    }
    if (u.place === 'world') {
      for (const sl of u.slides || []) {
        if (sl.area === u.area && dist2(sl.pos, this.playerPos) < PICKUP_REACH) { this._utStartSlide(sl); break; }
      }
      const b = this._utBusWaiting();
      if (b && dist2(b.pos, this.playerPos) < PICKUP_REACH) this._utBoardBus();
    }
  },

  // ---------------------------------------------------------------- the bus
  // (10.1.0) Where it takes you: with your health low, the nearest safe zone; otherwise the farthest area not yet finished, or,
  // with none left, a safe zone. Never the area you are in; null when there is nowhere.
  _utBusGoal() {
    const u = this.ut;
    const far = (a) => dist2(a.centre, this.playerPos);
    const safe = u.world.areas.filter((a) => a.kind === 'event' && a !== u.area).sort((x, y) => far(x) - far(y))[0] || null;
    if (u.lowWarned) return safe;
    return this._uaUnfinished().filter((a) => a !== u.area).sort((x, y) => far(y) - far(x))[0] || safe;
  },

  // (11.4.0) Seconds until this world ends: in a run's last world, until the run does (its own clock runs past it: _utBeginWorld).
  _utWorldLeft() {
    const u = this.ut;
    return u.lastWorld && !u.chaos && !this.utNoClock ? Math.min(u.worldTime, RUN_SECONDS - u.elapsed) : u.worldTime;
  },

  // (11.4.0, Russell, 28 December 2026) A bus still waiting with BUS_LEAVES seconds left drives off, wherever you are; one you are
  // already getting on takes you. While you are in a place of an area's own, or in an elevator or on a slide, one that is
  // pulling up goes on pulling up, and its chime waits until you are back on the ground to hear it.
  _utBusClock(dt) {
    const u = this.ut; const b = u.bus;
    if (!b || (b.stage !== 'coming' && b.stage !== 'waiting')) return;
    if (b.stage === 'coming' && (u.sub || u.place === 'ride' || u.place === 'slide')) {
      b.t += dt;
      if (b.t >= BUS_PULL_STOP) { b.stage = 'waiting'; b.t = 0; b.pullVoice = null; b.chimeOwed = true; }
    }
    if (this._utWorldLeft() <= BUS_LEAVES) {
      if (b.pullVoice) { b.pullVoice.fadeout(600); b.pullVoice = null; }
      if (b.voice) { b.voice.fadeout(600); u.voices.delete(b.voice); b.voice = null; }
      // As loud as its engine was from there: nothing of it on the seabed or in a cave.
      const near = this._utReach(b.area, b.pos, HEAR_RANGE, b.area === u.area ? 0.35 : 0);
      if (near > 0.005 && this.audio.has('ut_bus_leave')) this._utPlay('ut_bus_leave', b.pos, { volume: near * BUS_IDLE_GAIN, keep: true });
      u.bus = null;
      return;
    }
    if (b.chimeOwed && u.place === 'world') { b.chimeOwed = false; this._utBusChime(); }
  },

  _utUpdateBus(dt) {
    const u = this.ut;
    u.busElapsed += dt;
    // Due: the bus comes, near you, with its chime, wherever you are that it can stop; else it looks again in a moment.
    if (!u.bus && u.busAt !== null && u.busElapsed >= u.busAt && u.place === 'world' && this.audio.has('ut_bus_idle')) {
      const here = u.area;
      if (this._utWorldLeft() < BUS_APPEARS[1] - 0.15) u.busAt = null;     // (a few frames' grace: it is due at the last moment in a world of forty seconds)
      else if (!(PICKUP_KINDS.includes(here.kind) || here.kind === 'park' || here.kind === 'event') || !this._utBusGoal()) u.busAt = u.busElapsed + BUS_RETRY;
      else {
        const pos = randomFloor(u.world, here, rand, { from: this.playerPos, minDist: BUS_NEAR[0], maxDist: BUS_NEAR[1], avoid: u.pickups.map((p) => p.pos), clearance: 4.0 })
          || randomFloor(u.world, here, rand, { from: this.playerPos, minDist: 6.0, maxDist: BUS_NEAR[1] * 1.6 });
        u.busAt = null;
        if (pos) {
          u.bus = { area: here, pos, stage: 'coming', t: 0, voice: null, rideVoice: null, pullVoice: null, doorVoice: null, ride: BUS_RIDE[1], goal: null };
          busCabin(this.audio);     // (its echo, ready by the time you board)
          // It pulls up where it will stand, then the chime says it has come.
          if (this.audio.has('ut_bus_arrive')) u.bus.pullVoice = this._utPlay('ut_bus_arrive', pos, { volume: 0.0, keep: true });
          else { u.bus.stage = 'waiting'; this._utBusChime(); }
        }
      }
    }
    const b = u.bus;
    if (!b || b.stage === 'waiting') return;
    b.t += dt;
    if (b.stage === 'coming') {
      if (b.t >= BUS_PULL_STOP) { b.stage = 'waiting'; b.t = 0; b.pullVoice = null; this._utBusChime(); }
      return;
    }
    const steps = () => { for (let i = 0; i < 3; i++) this._utLater(i * BUS_STEP_GAP, choice(STEPS_STONE), null); };
    const door = (name, pos) => {
      if (b.doorVoice) b.doorVoice.fadeout(200);
      b.doorVoice = this._utPlay(name, pos || null, { keep: true });
      b.doorAt = b.t;
    };
    if (b.doorVoice && b.t - b.doorAt >= BUS_DOOR_CUT) { b.doorVoice.fadeout(400); b.doorVoice = null; }
    if (b.stage === 'boarding') {
      if (!b.stepped && b.t >= BUS_STEP_AT) { b.stepped = true; steps(); }
      if (!b.closed && b.t >= BUS_CLOSE_AT) { b.closed = true; door('ut_bus_doors_close'); }
      if (b.t >= BUS_GO_AT) {
        // Off we go: the idling engine gives way to the ride, heard from your seat.
        // (8.2.12) The doors are still closing, and the ride's time starts again from
        // nothing: the moment they began goes back with it. It did not, so their recording
        // was never cut short after BUS_DOOR_CUT seconds, and ran on for five into the ride.
        if (b.doorVoice) b.doorAt -= b.t;
        b.stage = 'riding'; b.t = 0;
        if (b.voice) { b.voice.fadeout(800); u.voices.delete(b.voice); b.voice = null; }
        if (this.audio.has('ut_bus_ride')) b.rideVoice = this._utPlay('ut_bus_ride', null, { loops: -1, volume: 0.9, fadeMs: 700, send: BUS_INSIDE_SEND });
        // Where to, and so for how long.
        b.goal = this._utBusGoal() || u.area;
        b.ride = BUS_RIDE[0] + (BUS_RIDE[1] - BUS_RIDE[0]) * Math.min(1, dist2(b.goal.centre, b.pos) / BUS_FAREST);
        b.from = u.area; b.road = busRoad(u.world, u.area, this.playerPos, b.goal);
      }
    } else if (b.stage === 'riding') {
      this._utBusAlong(b);
      if (b.t >= b.ride) {
        // Arrived: the engine idles at the stop, the doors open. Never set down among an area's dangers.
        b.stage = 'arriving'; b.t = 0; b.stepped = false; b.closed = false;
        if (b.rideVoice) { b.rideVoice.fadeout(700); u.voices.delete(b.rideVoice); b.rideVoice = null; }
        const was = b.from || u.area; const near = b.goal;     // (11.4.0: the area you got on in, not the last one passed)
        const spot = this._uaClearSpotIn(near, u.enemies.filter((e) => e.area === near).map((e) => [this._utEnemyPos(e), 0]))
          || randomFloor(u.world, near, rand, { avoid: u.pickups.map((p) => p.pos), clearance: 3.0 }) || posOf(...near.floorCells[0]);
        b.pos = spot; b.area = near;
        this.playerPos = [...spot]; u.area = near;
        if (was !== near) this._uaCrossed(was, near);
        if (near.kind !== 'event') u.safe = Math.max(u.safe, BUS_STEP_AT + 2 * BUS_STEP_GAP + ARRIVE_SAFE);
        this._utRefreshRooms(); this._utListenerMix();
        door('ut_bus_doors_open');
      }
    } else if (b.stage === 'arriving') {
      if (!b.stepped && b.t >= BUS_STEP_AT) { b.stepped = true; steps(); }
      if (u.place === 'bus' && b.t >= BUS_STEP_AT + 2 * BUS_STEP_GAP) {
        // Down the last step, onto the floor: yours to walk again.
        u.place = 'world';
      }
      if (!b.closed && b.t >= BUS_CLOSE_AT) { b.closed = true; door('ut_bus_doors_close', b.pos); }
      if (b.t >= BUS_GO_AT) {
        // And away: the engine goes with it.
        b.stage = 'gone';
        if (b.doorVoice) { b.doorVoice.fadeout(400); b.doorVoice = null; }
        if (b.voice) { b.voice.fadeout(600); u.voices.delete(b.voice); b.voice = null; }
        if (this.audio.has('ut_bus_leave')) this._utPlay('ut_bus_leave', b.pos);
        u.bus = null;
      }
    }
  },

  // (11.4.0, Russell, 28 December 2026: "when you pass by certain worlds ... you don't hear it changing".) Your seat goes along the
  // bus's road, gathering speed and slowing down again, so each area it passes through rises and falls away outside the windows.
  // Until then you stood where you got on until the ride was over. Passing through an area is not entering it (_uaCrossed).
  _utBusAlong(b) {
    const u = this.ut;
    if (!b.road) return;
    const t = Math.max(0, Math.min(1, b.t / b.ride));
    let left = b.road.reduce((s, p) => s + p.length, 0) * t * t * (3 - 2 * t);
    let part = b.road[0];
    for (const p of b.road) { part = p; if (left <= p.length) break; if (p !== b.road[b.road.length - 1]) left -= p.length; }
    const k = part.length > 0 ? Math.min(1, left / part.length) : 1;
    this.playerPos = [part.from[0] + (part.to[0] - part.from[0]) * k, part.from[1] + (part.to[1] - part.from[1]) * k];
    if (u.area !== part.area) { u.area = part.area; this._utRefreshRooms(); }
  },

  // The two notes that say a bus has come. A cue: nothing is allowed to push it
  // out (Russell, 10 Nov: in certain cases the chime did not sound. In a crowded
  // world the sound engine's full house stopped it for the next footstep or
  // shot; see AudioEngine.play).
  _utBusChime() { return this.audio.play('ut_bus_chime', { volume: 0.7, keep: true }); },

  _utBoardBus() {
    const u = this.ut; const b = u.bus;
    u.place = 'bus';
    this._utTurnStop();
    // Whatever was in the air for you falls short: the bus is leaving.
    for (const s of [...u.projectiles]) this._utDropProjectile(s);
    b.stage = 'boarding'; b.t = 0; b.stepped = false; b.closed = false;
    this.stride = null;
    if (b.doorVoice) b.doorVoice.fadeout(200);
    // (10.1.0, Russell, 24 December 2026: "there should be its own reverberation when you're inside a bus") From here until you are
    // set down, all you hear of the bus rings in its own small cabin; the steps rang in the place outside, the ride not at all.
    busCabin(this.audio);
    this._utRefreshRooms(); this._utListenerMix();
    b.doorVoice = this._utPlay('ut_bus_doors_open', null, { keep: true }); b.doorAt = 0;
  },

  // ---------------------------------------------------------------- the water park
  // Reaching the slide: you climb by yourself (Tower's stairs), slide down (the
  // rush, made by the game), splash into the water for points, and come up
  // somewhere else in the park; the slide is where it was, to be found again.
  _utStartSlide(sl) {
    const u = this.ut;
    this._utTurnStop();
    u.place = 'slide';
    u.slide = { sl, t: 0, stage: 'climb' };
    if (sl.voice) { sl.voice.stop(); u.voices.delete(sl.voice); sl.voice = null; }
    this.stride = null;
    this._utPlay('stairs_climb', null, { keep: true, ...slideEcho(sl) });
  },

  _utUpdateSlide(dt) {
    const u = this.ut;
    const r = u.slide;
    if (!r) { u.place = 'world'; return; }
    r.t += dt;
    if (r.stage === 'climb' && r.t >= SLIDE_CLIMB) {
      r.stage = 'down';
      r.t = 0;
      if (this.audio.has('ut_slide')) this._utPlay('ut_slide', null, { volume: 0.9, keep: true, ...slideEcho(r.sl) });
    } else if (r.stage === 'down' && r.t >= SLIDE_DOWN) {
      // The splash, the points, and up somewhere else in the park.
      if (this.audio.has('evt_water_splash')) this._utPlay('evt_water_splash', null, { keep: true, ...slideEcho(r.sl) });
      // (Since web 4.1.0 you come up in the middle of the park's pool, and have to
      // wade or swim out of it; until then, on dry floor somewhere at random.)
      const a = r.sl.area;
      const spot = r.sl.pool
        || randomFloor(u.world, a, rand, { from: r.sl.pos, minDist: SLIDE_LAND_AWAY, avoid: u.pickups.map((p) => p.pos), clearance: 3.0 })
        || randomFloor(u.world, a, rand, { from: r.sl.pos, minDist: 8.0 });
      if (spot) { this.playerPos = [spot[0], spot[1]]; u.area = a; }
      u.place = 'world';
      u.slide = null;
      // (9.0.0, Russell) The slide is a water park's attraction now: it pays as one, once a world
      // (ultimate/areas/park.js). Until then every ride paid SLIDE_POINTS, and Chaos time (chaosSlideTime).
      u.slideRides = (u.slideRides || 0) + 1;
      if (AREAS.park && a.kind === 'park') AREAS.park.slid(this, a, r.sl);
      this._utRefreshRooms();
      this._utListenerMix();
    }
  },

  // ---------------------------------------------------------------- the island's elevator and the seabed
  _utUpdateLift(dt) {
    const u = this.ut;
    const a = u.area;
    if (!a || a.kind !== 'island') { u.liftArmed = false; return; }
    const lp = posOf(a.elevator[0], a.elevator[1]);
    const d = dist2(lp, this.playerPos);
    // Walking into the elevator is stepping onto its square, anywhere on it (web
    // 4.0.0: you walk at any angle, so you may cross the square off its middle;
    // until then it was coming within REACH of the middle).
    const [cx, cy] = cellOf(this.playerPos);
    if (cx !== a.elevator[0] || cy !== a.elevator[1]) u.liftArmed = true;
    else if (u.liftArmed) { this._utStartRide('down'); return; }
    u.dingTimer -= dt;
    if (u.dingTimer <= 0) {
      u.dingTimer = 1.6;
      this._utPlay('elevator_ding', lp, { volume: levelAt(d) });
    }
  },

  _utStartRide(dir) {
    const u = this.ut;
    const a = u.place === 'seabed' ? u.seabed.area : u.area;
    const e = this.audio.entries.get('elevator_ride');
    const own = e && e.dry ? e.dry.frames / RATE : RIDE_TIME;
    const len = Math.max(RIDE_MIN, Math.min(RIDE_MAX, own));
    // (6.0.0 review fix) Going down, the hunters a smashed case let out give up, as
    // the help says (they were only dropped while the enemies were being moved, which
    // they are not during a ride or on the seabed, so they were waiting at the top).
    if (dir === 'down') for (const en of [...u.enemies]) if (en.hunter) this._utDropHunter(en);
    u.place = 'ride';
    u.liftArmed = false;
    this._utTurnStop();
    // (Island Mode: a recording far longer than a ride should be is capped and
    // eased out over its last second.)
    u.ride = { dir, t: 0, len, area: a, chimed: false, capped: len < own - 0.05, faded: false, voice: this.audio.play('elevator_ride', { direct: false, keep: true, volume: RIDE_LEVEL }) };
    // (8.2.12) The ride's mix as it is at its first moment (_utUpdateRide, at no time gone).
    // It was left empty until the ride's first frame, and the sounds are placed once more in
    // the frame the ride begins: with no mix they took the island for unheard, so it fell
    // silent as you stepped onto the lift, and stayed silent for as long as the ride's
    // recording took to decode (it is a long one, seldom still in memory), then came back.
    u.rideMix = dir === 'down' ? { above: 1, water: 0, height: -6 } : { above: 0, water: 1, height: 6 };
    if (dir === 'down') {
      // The seabed lies straight under the island's elevator, in the world's own
      // coordinates: its cell (0, 0) is the elevator's cell, so every position in
      // the mode stays in one system and nothing above is misplaced.
      const [ex, ey] = a.elevator;
      u.seabed = { area: a, grid: makeSeabed(), origin: [ex, ey], pickups: [], under: null, bubbleTimer: uniform(BUBBLES_FIRST[0], BUBBLES_FIRST[1]), hum: null, breath: null };
      // The seabed's own supply: two or three cartridges.
      // (10.0.22, Russell, 24 December 2026: "One supply for each world".) It is laid the first time you ride down from this
      // island; what you take stays taken until the world regenerates. (Every dive laid it all afresh: four dives in one
      // world gave some 55 shots and 205 points, in complete safety.)
      const laid = !!a.seabedLeft;
      if (laid) u.seabed.pickups = a.seabedLeft; else a.seabedLeft = u.seabed.pickups;
      if (laid && u.seabed.pickups.some((p) => p.kind === 'chest')) this.audio.prepare(CHEST_OPEN_SOUNDS[0]);
      const g = u.seabed.grid;
      const spot = () => {
        for (let i = 0; i < 50; i++) {
          const cx = randint(-g.half, g.half); const cy = randint(-g.half, g.half);
          if (Math.hypot(cx, cy) >= 3) return posOf(ex + cx, ey + cy);
        }
        return posOf(ex + g.half, ey);
      };
      if (!laid) for (let i = 0; i < randint(2, 3); i++) u.seabed.pickups.push({ kind: 'ammo', pos: spot(), shots: this._utShotsPerCartridge(), beacon: 'ammo_beacon', gain: 0.55 });
      // (10.1.0: no credit lies down here now. A world has one or two, up where you walk: CREDITS_A_WORLD.)
      // A treasure chest, on about one seabed in three: far from the lift.
      if (!laid && rand() < CHEST_CHANCE) {
        let at = null;
        for (let i = 0; i < 80 && !at; i++) {
          const cx = randint(-g.half, g.half); const cy = randint(-g.half, g.half);
          if (Math.hypot(cx, cy) >= CHEST_FAR) at = posOf(ex + cx, ey + cy);
        }
        const beacon = CHEST_SOUNDS.find((n) => this.audio.has(n));
        if (at && beacon) {
          u.seabed.pickups.push({ kind: 'chest', pos: at, beacon, gain: CHEST_GAIN });
          // (Its opening is a recording from the events' library, decoded now so it sounds the moment the chest opens.)
          this.audio.prepare(CHEST_OPEN_SOUNDS[0]);
        }
      }
      // The water, placed so it can rise from below you on the way down.
      u.seabed.under = this._utPlay('underwater', this.playerPos, { loops: -1, volume: 0.0, height: -6 });
      // And a wide copy, in step, for when it is all round you (see _utPlaceWater).
      u.seabed.underWide = this._utPlay('underwater', null, { loops: -1, volume: 0.0, wide: true });
    } else {
      for (const p of u.seabed.pickups) if (p.voice) { p.voice.stop(); u.voices.delete(p.voice); p.voice = null; }
      if (u.seabed.hum) { u.seabed.hum.stop(); u.voices.delete(u.seabed.hum); u.seabed.hum = null; }
      // Your breathing stops with the doors closing: the car has air.
      if (u.seabed.breath) { u.seabed.breath.fadeout(600); u.voices.delete(u.seabed.breath); u.seabed.breath = null; }
    }
    this.stride = null;
  },

  // The ride (Island Mode's stages): going down, the island goes muffled and the
  // water rises from below you; coming up, the reverse. Height is what the ear
  // gets from it in 3D.
  _utUpdateRide(dt) {
    const u = this.ut;
    const r = u.ride;
    if (r.voice && r.voice.busy && !r.voice.dry) return;    // the recording still decoding
    r.t += dt;
    const L = r.len;
    const stage = (p, q) => Math.min(1, Math.max(0, (r.t - p * L) / ((q - p) * L)));
    const shut = stage(0, DOORS_SHUT); const move = stage(DOORS_SHUT, DOORS_OPEN); const wide = stage(DOORS_OPEN, DOORS_WIDE);
    let above; let water; let height;
    if (r.dir === 'down') { above = (1 - shut * 0.7) * (1 - move); water = move * (0.75 + 0.25 * wide); height = -6 * (1 - move); }
    else { water = (1 - shut * 0.7) * (1 - move); above = move * (0.75 + 0.25 * wide); height = 6 * (1 - move); }
    u.rideMix = { above, water, height };
    if (u.seabed && u.seabed.under) this._utPlaceWater(0.8 * water, height);
    this._utUpdateSounds(dt);
    if (!r.chimed && r.t >= DOORS_OPEN * L - ARRIVE_CHIME_LEAD) {
      r.chimed = true;
      this.audio.play(r.dir === 'down' ? 'elevator_arrive_1' : 'elevator_arrive_2', { keep: true });
    }
    if (r.capped && !r.faded && r.t >= L - 1.0) { r.faded = true; if (r.voice) r.voice.fadeout(1000); }
    if (r.t < L) return;
    // Arrived. (The ride recording, if somehow still going, goes with the ride.)
    if (r.voice && r.voice.busy) r.voice.fadeout(200);
    u.ride = null;
    u.rideMix = null;
    if (r.dir === 'down') {
      u.place = 'seabed';
      this.playerPos = posOf(r.area.elevator[0], r.area.elevator[1]);   // in the car, under the lift
      u.liftArmed = false;
      u.area = r.area;
      if (u.seabed.under) this._utPlaceWater(0.8, 0);
      // Under the water you hear yourself breathe through the regulator, in and
      // out with the bubbles: all round you, no echo (the open sea), for as long
      // as you are down here; there is no limit on your air in this mode.
      if (this.audio.has('ut_diver_breathing')) u.seabed.breath = this._utPlay('ut_diver_breathing', null, { loops: -1, volume: BREATHING_LEVEL, fadeMs: 600, send: 0 });
      this._utRefreshRooms();
    } else {
      // The water is left behind (it was already down to nothing with the ride).
      if (u.seabed && u.seabed.under) { u.seabed.under.stop(); u.voices.delete(u.seabed.under); }
      if (u.seabed && u.seabed.underWide) { u.seabed.underWide.stop(); u.voices.delete(u.seabed.underWide); }
      // (8.2.12) And the seabed's beacons with it. They are stopped as the ride up begins,
      // but come back on its first frame, to fade with the water (_utUpdateSounds); then
      // the seabed was let go with them still playing, unheard, until the world ended:
      // two to five loops more, with their panners, after every dive.
      if (u.seabed) for (const p of u.seabed.pickups) if (p.voice) { p.voice.stop(); u.voices.delete(p.voice); p.voice = null; }
      u.place = 'world';
      u.seabed = null;
      u.area = r.area;
      // Island Mode: you step out a few steps from the lift, never onto it, so a
      // stray swipe cannot send you straight back down.
      this.playerPos = this._utArrivalPos(r.area);
      // You step out with your back to the lift, squared up, so walking on takes
      // you away from it.
      const lift = posOf(r.area.elevator[0], r.area.elevator[1]);
      if (dist2(lift, this.playerPos) > 0.1) this._utFace(Math.round(Math.atan2(this.playerPos[0] - lift[0], lift[1] - this.playerPos[1]) / QUARTER) * QUARTER, true);
      u.liftArmed = false;
      // Island Mode's arrival grace: nothing can touch you for a moment after
      // stepping out of the lift.
      u.safe = Math.max(u.safe, ARRIVAL_GRACE);
      this._utRefreshRooms();
      this._utListenerMix();
    }
  },

  // Where you step out on an island after the ride up: a sand square ARRIVE_STEPS
  // from the elevator, never a pickup's square, and away from the chasers where
  // the island allows it (else the square farthest from them).
  _utArrivalPos(a) {
    const u = this.ut;
    const [ex, ey] = a.elevator;
    const chasers = u.enemies.filter((e) => e.area === a).map((e) => this._utEnemyPos(e));
    const things = u.pickups.filter((p) => p.area === a).map((p) => p.pos);
    const far = (pos) => (chasers.length ? Math.min(...chasers.map((c) => dist2(c, pos))) : Infinity);
    const pick = (lo, hi) => a.floorCells
      .filter(([cx, cy]) => { const d = Math.hypot(cx - ex, cy - ey); return d >= lo && d <= hi; })
      .map(([cx, cy]) => posOf(cx, cy))
      .filter((pos) => !things.some((t) => dist2(t, pos) < PICKUP_REACH));
    let spots = pick(ARRIVE_STEPS[0], ARRIVE_STEPS[1]);
    if (!spots.length) spots = pick(2, AREA_CELLS);   // (a tiny island: anywhere off the lift)
    if (!spots.length) return posOf(ex, ey);
    const clear = spots.filter((pos) => far(pos) >= ARRIVE_CLEAR);
    if (clear.length) return choice(clear);
    return spots.reduce((best, pos) => (far(pos) > far(best) ? pos : best));
  },

  // The water. On the ride it is a thing in a place, below you and rising (or
  // sinking away under you on the way up). Round you, on the seabed, it is its
  // wide copy: the recording's left side in the world's west and its right side
  // in the east, so it turns round you as you turn (web 4.1.0; in 4.0.0 it was
  // kept in front of your face and did not turn). The two cross over as it
  // reaches you.
  _utPlaceWater(level, height) {
    const s = this.ut.seabed;
    const around = s.underWide ? Math.max(0, 1 - Math.abs(height) / 6) : 0;
    level *= SEABED_WATER_TRIM;
    if (s.under) s.under.setSpatial(level * (1 - around), 0, -0.05, 0, height);
    if (s.underWide) s.underWide.setVolume(level * around, level * around);
  },

  _utUpdateSeabed(dt) {
    const u = this.ut;
    const s = u.seabed;
    if (s.under) this._utPlaceWater(0.8, 0);
    for (const p of [...s.pickups]) {
      if (dist2(p.pos, this.playerPos) < PICKUP_REACH) {
        if (p.voice) { p.voice.stop(); u.voices.delete(p.voice); }
        s.pickups.splice(s.pickups.indexOf(p), 1);
        if (p.kind === 'ammo') { u.ammo += p.shots; this.audio.play('ammo'); this._utScore(POINTS.ammo); }
        else if (p.kind === 'chest') this._utOpenChest();
        else if (p.chaosTime) {
          // (8.4.34) A Chaos world's seabed credit: its seconds onto the chaos clock. (10.0.17: nothing said.)
          this.audio.play(chaosCreditCoins(p.value));
          this._utChaosTime(p.value);
        }
        else { this.audio.play(creditCoins(p.value, CREDIT_VALUES)); this._utScore(p.value); }
      }
    }
    const lp = posOf(s.origin[0], s.origin[1]);
    const d = dist2(lp, this.playerPos);
    const [sx, sy] = this._utSeabedCell(this.playerPos);     // (the lift's own square, as above)
    if (sx !== 0 || sy !== 0) u.liftArmed = true;
    else if (u.liftArmed) { this._utStartRide('up'); return; }
    // The way up calls with one tone every 1.6 seconds and hums where it stands
    // (Island Mode's seabed); the hum is a seabed thing here, never heard from above.
    u.dingTimer -= dt;
    if (u.dingTimer <= 0) {
      u.dingTimer = 1.6;
      this._utPlay('elevator_arrive_1', lp, { volume: seaLevel(d) });
    }
    if (!s.hum) s.hum = this._utPlay('elevator_hum', lp, { loops: -1, volume: 0.0 });
    this._utFollow(s.hum, lp, seaLevel(d) * HUM_LEVEL);
    // Your own bubbles now and then, as on Island Mode's seabed.
    s.bubbleTimer -= dt;
    if (s.bubbleTimer <= 0) {
      s.bubbleTimer = uniform(BUBBLES_EVERY[0], BUBBLES_EVERY[1]);
      this.audio.play('bubbles', { volume: 0.5 });
    }
  },

  // A treasure chest opens (web 5.0.0): two or three different things at once,
  // and the voice says only what they are, never "treasure chest".
  _utOpenChest({ interrupt = true } = {}) {
    const u = this.ut;
    const open = CHEST_OPEN_SOUNDS.find((n) => this.audio.has(n));
    if (open) this.audio.play(open, { keep: true });
    this.audio.play(CHEST_COINS, { keep: true });      // (10.0.0, Russell: the shower of coins, every credit's here until then)
    // (Web 6.0.0: health whatever you have, added on top, even over 100.)
    const kinds = shuffle(['shots', 'points', 'items', 'health']);
    const take = kinds.slice(0, randint(CHEST_REWARDS[0], CHEST_REWARDS[1]));
    if (rand() < CHEST_TIME_CHANCE) take.push('time');
    const words = [];
    for (const kind of take) {
      if (kind === 'shots') { const got = randint(CHEST_SHOTS[0], CHEST_SHOTS[1]); u.ammo += got; words.push(`${got} shots`); }
      else if (kind === 'points') {
        const got = Math.round(CHEST_POINTS * this._utMultiplier());
        u.points += got;
        if (u.chaos) this.chaosPoints = (this.chaosPoints || 0) + got;
        words.push(`${got} points`);
      } else if (kind === 'items') { const got = randint(CHEST_ITEMS[0], CHEST_ITEMS[1]); u.items += got; words.push(`${got} tower items`); }
      else if (kind === 'health') {
        // CHEST_HEALTH on top of what you have, with no ceiling (web 6.0.0: health
        // over 100 is yours until hits take it down). A full heal, now and then,
        // only where it is worth more than that: from under 60, up to 100.
        const full = rand() < CHEST_FULL_HEAL && u.hp < START_HP - CHEST_HEALTH;
        const got = Math.min(full ? START_HP - u.hp : CHEST_HEALTH, this._utHpRoom(u));
        u.hp += got;
        if (u.hp > 35) u.lowWarned = false;
        words.push(full || got <= 0 ? 'full health' : `${got} health`);
      } else { u.worldTime += CHEST_TIME; u.lastCount = -1; words.push(`${moreTime(CHEST_TIME)} in this world`); }
    }
    u.chests = (u.chests || 0) + 1;
    u.lastChest = take;
    const said = words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}` : words[0];
    this.tts.speak(`${said[0].toUpperCase()}${said.slice(1)}.`, { interrupt });
  },

  // A seabed position's cell, counted from the elevator.
  _utSeabedCell(pos) {
    const [cx, cy] = cellOf(pos);
    const [ex, ey] = this.ut.seabed.origin;
    return [cx - ex, cy - ey];
  },

  // ---------------------------------------------------------------- every sound, every frame
  _utUpdateSounds(dt) {
    const u = this.ut;
    const w = u.world;
    if (!w) return;
    this._utPruneShots();
    const onWorld = u.place === 'world' || u.place === 'slide' || u.place === 'coaster';     // (9.1.48: aboard the roller coaster the park is heard, as on the slide)
    const ride = u.rideMix;
    const seabed = u.place === 'seabed';
    const inBus = u.place === 'bus';
    // How much of the world above is heard: all of it on the ground, through the
    // elevator's stages on a ride, faintly from above on the seabed.
    const aboveLevel = onWorld ? 1 : ride ? ride.above : inBus ? BUS_WINDOWS : 0.0;
    const aboveHeight = onWorld ? 0 : ride ? ride.height : inBus ? 0 : 8;
    // Sheltered: in a safe zone what lies beyond it, on the bus everything, sounds
    // further off (eased, so a border crossing is a gentle change).
    const inSafe = onWorld && !!u.area && u.area.kind === 'event';
    const ease = Math.min(1, dt / SHELTER_EASE);
    u.shSafe = (u.shSafe || 0) + ((inSafe ? 1 : 0) - (u.shSafe || 0)) * ease;
    u.shBus = (u.shBus || 0) + ((inBus ? 1 : 0) - (u.shBus || 0)) * ease;
    const outsideGain = 1 - (1 - SAFE_OUTSIDE) * u.shSafe;
    const dullOf = (area) => SHELTER_DULL * (area === u.area ? u.shBus : Math.max(u.shSafe, u.shBus));
    const near = this._utNearAreas();
    const nearIds = new Set(near.map((a) => a.id));
    // Each area's air: its own area at full, a neighbour's from its border or its
    // doorway, fading with the distance to it. An area further off is silent, but
    // its sounds are kept running while it is anywhere near (within two slots of
    // the player's area), so crossing a border never stops and restarts a
    // neighbour's air: an area's sound is only let go once it is well away.
    const keep = (a) => nearIds.has(a.id) || (u.area && Math.max(Math.abs(a.ax - u.area.ax), Math.abs(a.ay - u.area.ay)) <= KEEP_SLOTS);
    for (const a of w.areas) {
      let s = u.areaSounds.get(a.id);
      if (!keep(a)) {
        if (s) { for (const k of [...AREA_LOOPS, 'hum']) { const v = s[k]; if (v) { v.fadeout(800); u.voices.delete(v); } } u.areaSounds.delete(a.id); }
        continue;
      }
      if (!s) {
        // Each background twice, in step: a wide copy for standing inside the area
        // (all round you: its left side in the world's west, its right side in the
        // east, so since web 4.1.0 it turns round you as you turn, like everything
        // else), and a placed copy for hearing it from outside, through its doorway
        // or across its border. Every background but an island's shore rings
        // lightly in its own room.
        const send = a.kind === 'island' ? 0 : BACKGROUND_SEND;
        // (9.0.0: a cursed park has no air at all, only silence; nor has a road area any but its cars.)
        s = a.ambience && this.audio.has(a.ambience) ? {
          amb: this._utPlay(a.ambience, a.centre, { loops: -1, volume: 0.0, fadeMs: 600, send }),
          ambIn: this._utPlay(a.ambience, null, { loops: -1, volume: 0.0, fadeMs: 600, send, wide: true }),
        } : {};
        if (a.drums) {
          s.drums = this._utPlay(a.drums, a.centre, { loops: -1, volume: 0.0, fadeMs: 600, send });
          s.drumsIn = this._utPlay(a.drums, null, { loops: -1, volume: 0.0, fadeMs: 600, send, wide: true });
        }
        if (a.crowd) {
          s.crowd = this._utPlay(a.crowd, a.centre, { loops: -1, volume: 0.0, fadeMs: 600, send });
          s.crowdIn = this._utPlay(a.crowd, null, { loops: -1, volume: 0.0, fadeMs: 600, send, wide: true });
        }
        if (a.kind === 'island') s.hum = this._utPlay('elevator_hum', posOf(a.elevator[0], a.elevator[1]), { loops: -1, volume: 0.0 });
        u.areaSounds.set(a.id, s);
      }
      let level; let from; let inside = 0; const height = aboveHeight;
      if (a === u.area) {
        level = AMBIENCE_LEVEL;
        if (seabed) level = 0.22;
        // On the seabed and in the car the island is straight above you.
        if (seabed || ride) from = this.playerPos; else { from = null; inside = 1; }
      } else if (seabed || !nearIds.has(a.id)) {
        // From the seabed, or not a neighbour: kept running, unheard.
        level = 0; from = a.centre;
      } else {
        const outside = gapDistance(u.area, a, this.playerPos);     // (10.0.2: from the doorway, where a wall stands between)
        from = leakPoint(w, u.area, a, this.playerPos);
        const bd = a.borders.find((b) => (b.a === u.area.id && b.b === a.id) || (b.b === u.area.id && b.a === a.id));
        level = AMBIENCE_LEVEL * levelAt(outside, AMBIENCE_RANGE) * (bd && bd.door ? DOOR_LEAK : 1) * outsideGain;
        if (!onWorld) level *= 0.3;
      }
      level *= aboveLevel || (seabed ? 1 : 0);
      // An area nobody can hear costs the phone nothing: after a moment unheard,
      // its loops are held where they are, and they carry on from there the moment
      // the area is heard again. All of an area's loops are held and let go in the
      // same frame, so each background's two copies stay in step, and its drums
      // stay with its drone. (Until web 3.3.0 every kept area's loops played on at
      // no volume: thirty and more of them late in a run, each with its panners.)
      s.quiet = level > PARK_BELOW ? 0 : (s.quiet || 0) + dt;
      const parked = s.quiet > PARK_AFTER;
      // (One still being decoded cannot be held yet: it is, the frame it begins.)
      if (AREA_LOOPS.some((k) => s[k] && s[k].busy && s[k].paused !== parked && (!parked || s[k].dry))) {
        this.audio.holdAll(AREA_LOOPS.map((k) => s[k]), parked);
      }
      if (!parked) {
        const mixHere = this._utMixAt(this.playerPos);
        const dull = dullOf(a);
        const pair = (placed, wide, gain) => {
          if (placed) {
            if (from) this._utFollow(placed, from, level * gain * (1 - inside), height, dull);
            else { placed.setSpatial(0, 0, -0.05, 0, height); placed.setAreaMix(mixHere); }
          }
          if (wide) { wide.setVolume(level * gain * inside, level * gain * inside, dull); wide.setAreaMix(mixHere); }
        };
        pair(s.amb, s.ambIn, a.kind === 'island' ? ISLAND_AIR_TRIM : (a.airGain || 1));
        pair(s.drums, s.drumsIn, 0.85);
        pair(s.crowd, s.crowdIn, ARENA_CROWD_LEVEL * AMBIENCE_LEVEL);   // (8.2.14: as Battle Mode's; 8.4.32: at Battle Mode's level)
      }
      if (s.hum) {
        const lp = posOf(a.elevator[0], a.elevator[1]);
        // The lift's hum is a thing of the ground: silent in the car and on the
        // seabed, as Island Mode stops it when the ride begins. Like its chime, it
        // belongs to its own island: silent from any other area, however near.
        // Unheard, it is held like the island's air, by its own level.
        const hl = onWorld && u.area === a ? levelAt(dist2(lp, this.playerPos)) : 0;
        s.humQuiet = hl > PARK_BELOW ? 0 : (s.humQuiet || 0) + dt;
        if (s.humQuiet > PARK_AFTER) s.hum.pause();
        else { s.hum.resume(); this._utFollow(s.hum, lp, hl * HUM_LEVEL, aboveHeight); }
      }
    }
    // Enemies: heard only in the area you are in (a neighbour's wait, unheard,
    // until you cross its border), fading with distance, never from the seabed.
    for (const e of u.enemies) {
      const pos = this._utEnemyPos(e);
      const d = dist2(pos, this.playerPos);
      // (One that came for broken glass is not heard at once: silent at first, then rising.)
      const woke = e.hunter ? Math.max(0, Math.min(1, (e.age - HUNTER_QUIET) / HUNTER_RISE)) : 1;
      const level = e.area !== u.area ? 0 : levelAt(d) * woke * (onWorld ? 1 : (ride ? ride.above * 0.6 : 0));
      if (!e.voice && level > 0.01) e.voice = this._utPlay(e.soundName, pos, { loops: -1, volume: 0.0 });
      // (One in another area is let go at once: it would only play on unheard, and
      // its sound starts afresh when you come back into its area.)
      else if (e.voice && level <= 0.001 && (d > HEAR_RANGE + 10 || e.area !== u.area)) { e.voice.fadeout(80); u.voices.delete(e.voice); e.voice = null; }
      if (e.voice) this._utFollow(e.voice, pos, level, aboveHeight);
    }
    // Pickups and tower items: beacons, as far as the ear carries in your own
    // area; a neighbour's only within AMBIENCE_RANGE of its border, as its air.
    const reach = (area, pos) => {
      if (area === u.area) return levelAt(dist2(pos, this.playerPos));
      if (!onWorld) return 0;
      return levelAt(dist2(pos, this.playerPos)) * levelAt(gapDistance(u.area, area, this.playerPos), AMBIENCE_RANGE) * outsideGain;
    };
    for (const p of u.pickups) {
      const d = dist2(p.pos, this.playerPos);
      const level = reach(p.area, p.pos) * p.gain * (p.area.kind === 'battle' ? BATTLE_BEACON_BOOST : 1) * (onWorld ? 1 : (ride ? ride.above * 0.6 : 0));
      if (!p.voice && level > 0.01) p.voice = this._utPlay(p.beacon, p.pos, { loops: -1, volume: 0.0 });
      else if (p.voice && level <= 0.001 && d > HEAR_RANGE + 10) { p.voice.stop(); u.voices.delete(p.voice); p.voice = null; }
      if (p.voice) this._utFollow(p.voice, p.pos, level, aboveHeight, dullOf(p.area));
    }
    const bus = u.bus;
    if (bus && (bus.stage === 'waiting' || bus.stage === 'arriving' || bus.stage === 'boarding')) {
      const d = dist2(bus.pos, this.playerPos);
      const level = bus.stage === 'waiting' ? reach(bus.area, bus.pos) * BUS_IDLE_GAIN * (onWorld ? 1 : 0) : BUS_IDLE_GAIN;
      if (!bus.voice && level > 0.01) bus.voice = this._utPlay('ut_bus_idle', bus.pos, { loops: -1, volume: 0.0, fadeMs: 400 });
      else if (bus.voice && level <= 0.001 && d > HEAR_RANGE + 10) { bus.voice.stop(); u.voices.delete(bus.voice); bus.voice = null; }
      if (bus.voice) {
        if (bus.stage === 'waiting') this._utFollow(bus.voice, bus.pos, level, aboveHeight, dullOf(bus.area));
        else { const f = this._utForward(); bus.voice.setSpatial(level, f[0] * 1.5, f[1] * 1.5, 0, 0); }    // at the door, right in front of you
      }
    }
    if (bus && bus.stage === 'coming' && bus.pullVoice) {
      // Pulling up: heard wherever you are in its area (it is meant to be noticed).
      const r = reach(bus.area, bus.pos);
      this._utFollow(bus.pullVoice, bus.pos, (bus.area === u.area ? Math.max(0.35, r) : r) * BUS_PULL_GAIN * (onWorld ? 1 : 0), aboveHeight, dullOf(bus.area));
    }
    for (const sl of u.slides || []) {
      if (u.slide && u.slide.sl === sl) continue;     // riding it: no beacon
      const d = dist2(sl.pos, this.playerPos);
      const level = reach(sl.area, sl.pos) * SLIDE_BEACON_GAIN * (onWorld ? 1 : 0);
      if (!sl.voice && level > 0.01) sl.voice = this._utPlay('stairs_beacon', sl.pos, { loops: -1, volume: 0.0, ...slideEcho(sl) });
      else if (sl.voice && level <= 0.001 && d > HEAR_RANGE + 10) { sl.voice.stop(); u.voices.delete(sl.voice); sl.voice = null; }
      if (sl.voice) this._utFollow(sl.voice, sl.pos, level, aboveHeight, dullOf(sl.area));
    }
    // The glass cases: each hums where it stands, until it is smashed.
    for (const c of u.cases || []) {
      if (c.smashed) continue;
      const d = dist2(c.pos, this.playerPos);
      // (9.0.0) A case of the abyss below the Edge is heard only down there, and from anywhere on that floor.
      const there = c.below ? u.place === 'below' : onWorld;
      const level = c.below ? (there ? Math.max(0.12, levelAt(d, 60)) * CASE_GAIN : 0) : reach(c.area, c.pos) * CASE_GAIN * (onWorld ? 1 : 0);
      if (!c.voice && level > 0.01) c.voice = this._utPlay(CASE_SOUND, c.pos, { loops: -1, volume: 0.0, fadeMs: 300 });
      else if (c.voice && level <= 0.001 && d > HEAR_RANGE + 10) { c.voice.stop(); u.voices.delete(c.voice); c.voice = null; }
      if (c.voice) this._utFollow(c.voice, c.pos, level, aboveHeight, dullOf(c.area));
      // Its knock (web 5.0.0), in your own area and within fifteen steps: from
      // where the case stands, faster and louder as you close.
      c.knockT = Math.max(0, (c.knockT || 0) - dt);
      if (there && c.area === u.area && d < CASE_KNOCK_RANGE && c.knockT <= 0) {
        const near = 1 - d / CASE_KNOCK_RANGE;
        c.knockT = CASE_KNOCK_EVERY[1] + (CASE_KNOCK_EVERY[0] - CASE_KNOCK_EVERY[1]) * near;
        this._utPlay(CASE_KNOCK, c.pos, { volume: CASE_KNOCK_LEVEL[0] + (CASE_KNOCK_LEVEL[1] - CASE_KNOCK_LEVEL[0]) * near });
      }
    }
    for (const it of u.towerItems.values()) {
      const pos = this._utItemPos(it);
      const d = dist2(pos, this.playerPos);
      const level = reach(it.area, pos) * (onWorld ? 1 : 0);
      if (!it.channel && level > 0.01) it.channel = this._utPlay('item_beacon', pos, { loops: -1, volume: 0.0 });
      else if (it.channel && level <= 0.001 && d > HEAR_RANGE + 10) { it.channel.stop(); u.voices.delete(it.channel); it.channel = null; }
      if (it.channel) this._utFollow(it.channel, pos, level, aboveHeight, dullOf(it.area));
    }
    // The seabed's own things.
    if (u.seabed) {
      const waterLevel = seabed ? 1 : (ride ? ride.water : 0);
      const h = seabed ? 0 : (ride ? -ride.height : -6);
      for (const p of u.seabed.pickups) {
        const d = dist2(p.pos, this.playerPos);
        const level = seaLevel(d) * p.gain * waterLevel;
        if (!p.voice && level > 0.01) p.voice = this._utPlay(p.beacon, p.pos, { loops: -1, volume: 0.0 });
        if (p.voice) { const rel = this._utRel(p.pos); p.voice.setSpatial(level, rel[0], rel[1], this._behind(p.pos), h); }
      }
    }
    this._uaSounds(dt);     // (9.0.0) the new kinds of area
  },

  // ---------------------------------------------------------------- the pool, the glass, the cases
  // Whether a place is in a water park's pool.
  _utInPool(pos) {
    const u = this.ut;
    if (u.place !== 'world') return false;
    for (const sl of u.slides || []) if (sl.pool && sl.area === u.area && dist2(sl.pool, pos) < POOL_RADIUS) return true;
    return false;
  },

  // Whether broken glass lies there (round a smashed case, until the world ends).
  _utOnGlass(pos) {
    const u = this.ut;
    for (const g of u.glass || []) if (g.area === u.area && dist2(g.pos, pos) < GLASS_RADIUS) return true;
    return false;
  },

  // What a step sounds like where you now stand: in the pool a wading step, or a
  // swimming stroke when the step is a run's (game.js marks those); on broken glass its crunch; otherwise
  // the area's own floor. (A missing recording falls back to the floor.)
  _utStepSound(a) {
    const pick = (list) => { const have = list.filter((n) => this.audio.has(n)); return have.length ? choice(have) : null; };
    let name = null;
    const am = AREAS[a.kind];     // (9.0.0) an area's own floor: an abyss's glass, the Edge's gravel
    if (am && am.stepSound) { const n = am.stepSound(this, a); if (n) return n; }
    if (this._utInPool(this.playerPos)) name = pick(this.strideStepping === 'up' ? SWIM_STROKES : STEPS_WATER);
    else if (this._utOnGlass(this.playerPos)) name = pick(STEPS_GLASS);
    return name || choice(a.steps);
  },

  // How far off straight ahead a case is, in radians (0 when you stand on it).
  _utCaseOff(c) {
    const f = this._utForward();
    const dx = c.pos[0] - this.playerPos[0]; const dy = c.pos[1] - this.playerPos[1];
    const d = Math.hypot(dx, dy);
    if (d < 0.5) return 0;
    return Math.acos(Math.max(-1, Math.min(1, (dx * f[0] + dy * f[1]) / d)));
  },

  // The glass case you are lined up with, if there is one: in your area, not yet
  // smashed, beside you, and in front of you.
  _utCaseInReach() {
    const u = this.ut;
    // (9.0.0) The abyss below the Edge has cases of its own (c.below): they are there only while you are.
    const below = u.place === 'below';
    if (u.place !== 'world' && !below) return null;
    for (const c of u.cases || []) {
      if (!!c.below !== below) continue;
      if (!c.smashed && c.area === u.area && dist2(c.pos, this.playerPos) < CASE_REACH && this._utCaseOff(c) <= CASE_LINED) return c;
    }
    return null;
  },

  // Every frame, and on every step (web 5.0.0). The bell, once, the moment you are
  // lined up with a case: beside it and facing it (again, if you have turned well
  // away or walked off and come back). And the protection: within three steps
  // of a case not yet broken nothing can hit you, for CASE_GUARD_SECONDS in all
  // at that case, so there is time to line up by ear.
  _utUpdateCases(dt = 0) {
    const u = this.ut;
    const below = u.place === 'below';
    if (u.place !== 'world' && !below) return;
    for (const c of u.cases || []) {
      if (c.smashed || c.area !== u.area || !!c.below !== below) continue;
      const d = dist2(c.pos, this.playerPos);
      const off = this._utCaseOff(c);
      if (d < CASE_REACH && off <= CASE_LINED) {
        if (!c.near) { c.near = true; if (this.audio.has(CASE_CHIME)) this._utPlay(CASE_CHIME, c.pos, { volume: 0.8, keep: true }); }
      } else if (d > CASE_REARM || off > CASE_UNLINED) c.near = false;
      if (dt > 0 && !c.own && d < CASE_GUARD_RANGE && (c.guard || 0) < CASE_GUARD_SECONDS) {     // (9.0.0: an abyss's or a museum's own case gives no such cover, as in those modes)
        c.guard = (c.guard || 0) + dt;
        u.safe = Math.max(u.safe, 0.25);
      }
    }
  },

  // Smash it. The reward is yours at once and the voice says what it is; the
  // chasers that heard the glass are on their way, and the voice does not say so.
  _utSmash(c) {
    const u = this.ut;
    c.smashed = true;
    if (c.voice) { c.voice.stop(); u.voices.delete(c.voice); c.voice = null; }
    if (this.audio.has(CASE_SMASH)) this._utPlay(CASE_SMASH, c.pos, { keep: true }); else this._utPlay('explosion', c.pos, { keep: true });
    u.glass.push({ area: c.area, pos: [c.pos[0], c.pos[1]] });
    u.smashed = (u.smashed || 0) + 1;
    // (9.0.0) An abyss's or a museum's own case: what breaking it does is that area's (no chasers come).
    if (c.own) { AREAS[c.area.kind].smashed(this, c.area, c); return; }
    // The chasers: mostly two or three, from as far off as the area allows.
    let roll = rand(); let count = CASE_HUNTERS[0][0];
    for (const [n, share] of CASE_HUNTERS) { count = n; roll -= share; if (roll < 0) break; }
    // Their speed: every other chaser's at that moment. (11.5.1, Russell, 29 December 2026: "chasers can only be as fast as the top speed of
    // the world survival mode ... aren't those two times faster than the enemies themselves"; asked, he chose the same speed. They had a
    // speed of their own until then, 6.5 units a second at first, twice an area's own chasers', to 12 at the end.)
    const speed = this._utChaserSpeed();
    let came = 0;
    for (let i = 0; i < count; i++) {
      const avoid = u.enemies.filter((e) => e.area === c.area).map((e) => [e.x, e.y]);
      let pos = null;
      for (const far of HUNTER_FROM) { pos = randomFloor(u.world, c.area, rand, { from: this.playerPos, minDist: far, avoid, clearance: 4.0, tries: 80 }); if (pos) break; }
      if (!pos) continue;
      const e = new Chaser(c.area, pos, speed, randint(0, 9));
      e.hunter = true; e.age = 0;
      u.enemies.push(e);
      came += 1;
    }
    // (10.0.17) A chaos world stage's case holds what one here does, all but time: that is for the credits. (Until then, a chaos time
    // credit and nothing else; now that a credit is worth a minute or more, a world's cases would give far too much.)
    // The reward, one of five (web 6.0.0: health whatever you have, on top, even over 100).
    const kinds = [...(u.chaos ? ['shots', 'items'] : ['shots', 'time', 'items']), 'points', 'health'];
    const kind = choice(kinds);
    let words;
    if (kind === 'points') {
      const got = Math.round(CASE_POINTS * this._utMultiplier());
      u.points += got;
      if (u.chaos) this.chaosPoints = (this.chaosPoints || 0) + got;      // (10.0.17)
      words = `${got} ${plural(got, 'point')}`;
    } else if (kind === 'shots') {
      const got = came + randint(CASE_SHOTS_OVER[0], CASE_SHOTS_OVER[1]);
      u.ammo += got;
      words = `${got} ${plural(got, 'shot')}`;
    } else if (kind === 'time') {
      u.worldTime += CASE_TIME;
      u.lastCount = -1;      // (bug sweep, 6 December 2026: the countdown starts again from five, as after a gift's minutes)
      words = `${moreTime(CASE_TIME)} in this world`;
    } else if (kind === 'items') {
      const got = randint(CASE_ITEMS[0], CASE_ITEMS[1]);
      u.items += got;
      words = `${got} tower ${plural(got, 'item')}`;
    } else {
      const got = Math.min(CASE_HEALTH, this._utHpRoom(u));
      u.hp += got;
      if (u.hp > 35) u.lowWarned = false;
      words = got > 0 ? `${got} health` : 'full health';
    }
    u.lastCase = { kind, came };
    this.tts.speak(`${words[0].toUpperCase()}${words.slice(1)}.`, { interrupt: true });   // (the reward alone: web 4.1.2, Russell)
  },

  // A hunter that has lost you: gone, with no bang and no points, and no other in its place.
  _utDropHunter(e) {
    const u = this.ut;
    if (e.voice) { e.voice.stop(); u.voices.delete(e.voice); e.voice = null; }
    const i = u.enemies.indexOf(e);
    if (i >= 0) u.enemies.splice(i, 1);
  },

  // ---------------------------------------------------------------- walking and shooting
  // One step: three units exactly where you face, or straight back (web 4.0.0;
  // until then a swipe stepped north, east, south or west and faced you that
  // way). What is in the way stops you, or at a slant lets you slide along it
  // (walkStep).
  _utStep(g) {
    const u = this.ut;
    if (u.place === 'ride' || u.place === 'slide' || u.place === 'bus') return;   // no walking in the elevator (Island Mode: a swipe does nothing), on the slide or on the bus
    if (g !== 'up' && g !== 'down') return;
    if (u.sub) { if (u.sub.mod.subStep) u.sub.mod.subStep(this, u.sub, g); return; }     // (9.0.0) a place of an area's own
    const f = this._utForward();
    let dir = g === 'up' ? f : [-f[0], -f[1]];
    const seabed = u.place === 'seabed';
    // (9.0.0) The area you stand in may have its say first: no step at all (a toy room while its enemies
    // are out), or the step turned to a main direction (the Edge).
    const am = !seabed && u.area ? AREAS[u.area.kind] : null;
    if (am && am.beforeStep) { const r = am.beforeStep(this, u.area, dir, g); if (r === false) return; if (r) dir = r; }
    const open = seabed
      ? (p) => { const [sx, sy] = this._utSeabedCell(p); return u.seabed.grid.floor.has(key(sx, sy)); }
      : (p) => { const [cx, cy] = cellOf(p); return isFloor(u.world, cx, cy) || this._uaOpenCell(cx, cy); };
    const from = [this.playerPos[0], this.playerPos[1]];
    const w = walkStep(from, dir, CELL, open);
    if (w.hit && w.moved <= 0) {
      // Stopped by it. (Sliding along a wall is silent since web 4.1.2, Russell:
      // a footstep and a wall at once on every step in a corridor was confusing.
      // Until then the wall sounded beside you, quieter, at WALL_TOUCH.) The seabed has no walls:
      // its edge is the boundary buzz, as in Island Mode; so is an island's edge
      // (Russell, 8 Nov: no labyrinth wall on an island). Elsewhere a wall, where
      // it is (the world's edge is a wall too); a safe zone's walls ring softer
      // than the room would have them.
      // The wall is heard where it stands: the middle of the square that was in
      // your way, so one you slide along is to that side of you, not ahead.
      const level = w.moved > 0 ? WALL_TOUCH : 1.0;
      if (seabed || (u.area && u.area.kind === 'island')) this.audio.play('boundary', { volume: level });
      else this._utPlay('wall', posOf(...cellOf(w.hit)), { volume: level, ...(u.area && u.area.kind === 'event' ? { send: SAFE_WALL_SEND } : {}) });
    }
    if (w.moved <= 0) return;
    u.steps.push([from, w.pos]);
    this.playerPos = w.pos;
    if (u.place === 'world') {
      const a = areaAt(u.world, this.playerPos);
      if (a !== u.area) {
        const was = u.area;
        u.area = a;
        this._utRefreshRooms();
        this._uaCrossed(was, a);     // (9.0.0)
      }
      this._utListenerMix();
      // Pickups are taken the moment you step onto them, not a frame later.
      this._utUpdatePickups();
      this._utUpdateCases();
      // (9.0.0) What the step does in an area of a new kind: heard by an abyss's creatures, onto a
      // memory, into a pool, off the Edge.
      const sm = AREAS[a.kind];
      // (9.1.4, Russell, 14 December 2026: at the Edge "you hear the player take a step and then fall in ...
      // the player just falls in if they step off the edge".) A step that carries you off the Edge makes no
      // footstep: only the fall, as in The Edge itself (js/modes/edge.js _edStep). In Chaos's worlds too.
      // (9.1.15) A wading step in a water park's pool rings in its hall, as in the Water Park (park.js _pkStep);
      // a swimming stroke stays dry.
      if (!(sm && sm.silentStep && sm.silentStep(this, a))) { const step = this._utStepSound(a); this.audio.play(step, a.kind === 'park' && STEPS_WATER.includes(step) ? { send: PARK_SEND } : {}); }
      if (sm && sm.stepped && this.ut === u && u.place === 'world') sm.stepped(this, a, from, w.pos, g);
    }
    // (Until web 5.0.0 the seabed made no sound underfoot, as in Island Mode. Now
    // each step along it is a swimming stroke under water.)
    if (seabed) {
      const st = DIVE_STROKES.filter((n) => this.audio.has(n));
      const now = this.audio.ctx.currentTime;
      // (8.2.12) A fresh sound engine in the middle of a run (js/audio.js _renew) starts its
      // clock again from nothing, so the last stroke's time lay minutes ahead of it and no
      // stroke sounded until the new clock had caught up. A time behind the last one is a
      // new clock: the stroke plays.
      const since = now - (u.strokeAt ?? -9);
      if (st.length && !(since >= 0 && since < DIVE_STROKE_EVERY)) { u.strokeAt = now; this.audio.play(this._utFresh(st, 'lastStroke'), { volume: DIVE_STROKE_LEVEL }); }
    }
  },

  _utAttack() {
    const u = this.ut;
    if (u.place === 'ride' || u.place === 'slide' || u.place === 'bus') return;   // nothing fires in the car (Island Mode), on the slide or on the bus
    if (u.sub) { if (u.sub.mod.subAttack) u.sub.mod.subAttack(this, u.sub); return; }     // (9.0.0) a place of an area's own
    if (u.place !== 'world') { this.audio.play('empty_click'); return; }   // the seabed: Island Mode's click
    const a = u.area;
    // Within a step of a glass case, the attack smashes it, and no shot is spent.
    const glassCase = this._utCaseInReach();
    if (glassCase) { this._utSmash(glassCase); return; }
    // (9.0.0, Russell) In an area of a new kind the attack is that area's: lightning in a cursed park, a
    // free shot in a toy room, a piece of glass thrown at the Edge; and where the laser has no use (a
    // museum, an abyss, a voice area, a water park outside its duck stand) it fires nothing and wastes no ammo.
    const am = AREAS[a.kind];
    if (am && am.attack && am.attack(this, a) !== false) return;
    // In a tower area only items are thrown, as on a tower floor: with none held
    // the attack is the empty click, never the laser (Russell, 8 Nov: ammo is no
    // fallback there; get more items or leave the area).
    if (a.kind === 'tower') {
      if (this._utItemsHeld() > 0) this._utThrow(); else this.audio.play('empty_click');
      return;
    }
    if (u.ammo <= 0) { this.audio.play('empty_click'); return; }
    u.ammo -= 1;
    this.audio.play('laser');
    if (u.ammo <= LOW_AMMO_FROM && u.ammo >= 1) this.audio.play(`ut_low_ammo_${u.ammo}`, { areaMix: this._utMixAt(this.playerPos) });
    const hit = this._utLocked();
    if (!hit) return;
    if (hit.kind === 'thrower') {
      hit.hitsTaken += 1;
      if (hit.hitsTaken >= hit.hitsNeeded) this._utKillEnemy(hit, 'laser');
      else this._utLater(Math.min(0.4, dist2(this._utEnemyPos(hit), this.playerPos) * 0.012), 'enemy_hit', this._utEnemyPos(hit));
    } else this._utKillEnemy(hit, 'laser');
  },

  _utThrow() {
    const u = this.ut;
    const a = u.area;
    const throwers = u.enemies.filter((e) => e.kind === 'thrower' && e.area === a);
    if (!throwers.length) { this.audio.play('empty_click'); return; }
    u.items -= 1;
    this.audio.play('item_throw');
    // The aim: the nearest thrower in front of you (or within two steps).
    let best = null; let bestD = Infinity;
    for (const e of throwers) {
      const pos = this._utEnemyPos(e);
      const d = dist2(pos, this.playerPos);
      if (d > 0 && (this._utInFront(pos) || d <= AIM_CLOSE) && d < bestD) { best = e; bestD = d; }
    }
    if (!best) return;
    best.hitsTaken += 1;
    if (best.hitsTaken >= best.hitsNeeded) this._utKillEnemy(best, 'item');
    else this._utLater(Math.min(0.4, bestD * 0.012), 'enemy_hit', this._utEnemyPos(best));
  },

  // What a shot takes: the nearest enemy of the player's own area that is in
  // front of you (within AIM_HALF of the way you face) and within hearing, or any
  // within AIM_CLOSE whatever side it is on.
  _utLocked() {
    const u = this.ut;
    let best = null; let bestD = Infinity;
    for (const e of u.enemies) {
      if (e.area !== u.area) continue;
      const pos = this._utEnemyPos(e);
      const dx = pos[0] - this.playerPos[0]; const dy = pos[1] - this.playerPos[1];
      const d = Math.hypot(dx, dy);
      if (d <= 0 || d > HEAR_RANGE) continue;
      if ((this._utInFront(pos) || d <= AIM_CLOSE) && d < bestD) { best = e; bestD = d; }
    }
    return best;
  },

  _utReport() {
    const u = this.ut;
    // (9.1.13) In a place of an area's own that has something to count (the cases below the Edge): said first.
    const first = u.sub && u.sub.mod && u.sub.mod.subReport ? u.sub.mod.subReport(this, u.sub) : '';
    if (first) { this._utReportSay(`${first} `); return; }
    this._utReportSay('');
  },
  _utReportSay(first) {
    const u = this.ut;
    if (u.chaos) {
      // In chaos: no points of the world's own, the chaos clock and the run's points instead.
      const pts = (this.chaosPoints || 0) + (this.islandPoints || 0);
      this.tts.speak(`${first}${u.hp} health. ${u.ammo} ${plural(u.ammo, 'shot')}. ${u.items} ${plural(u.items, 'item')}.${this._clockTail()} ${pts} points total.${this._utNearestWords()} Facing ${this._utFacingWord()}.`, { interrupt: true });
      return;
    }
    // (Shots, then items: what the attack has to work with, wherever you are.)
    // Last, the way you face, as one of eight words (web 4.0.0: you can stop at any angle).
    // (8.4.35) Then the run's time left.
    this.tts.speak(`${first}${u.hp} health. ${u.points} ${plural(u.points, 'point')}. ${u.ammo} ${plural(u.ammo, 'shot')}. ${u.items} ${plural(u.items, 'item')}. ${spokenTime(Math.ceil(RUN_SECONDS - u.elapsed))} left.${this._utNearestWords()} Facing ${this._utFacingWord()}.`, { interrupt: true });
  },

  // (9.0.4, Russell: "Report names the nearest") The nearest area from another mode not yet finished in
  // this world, and how far by the walking route: " Nearest: a museum, 40 steps." ('' when none, or in a
  // place of an area's own.)
  _utNearestWords() {
    const n = this._uaNearestUnfinished();
    return n ? ` Nearest: ${KIND_NAMES[n.area.kind][0]}, ${n.path.length} ${plural(n.path.length, 'step')}.` : '';
  },

  // The way you face, to the nearest of eight.
  _utFacingWord() { return facingWord(this.ut.face); },

  // ---------------------------------------------------------------- the compass
  // (Russell, 8 Nov, fourth and fifth reports: the compass costs time to use, so
  // every use should earn it. It now works in a safe zone too, where it leads to
  // the way out; turning it on gives a briefing, and each turn says the leg with
  // its turn, or what lies that way: walls, the border, the areas beyond.)
  // Web 4.0.0: the compass turns you for real. With it on, a turn is your own
  // turn: the beep rises as you face the way to go, and landing on a main
  // direction says what lies ahead of you now. Turn it off and you are already
  // facing the way you chose. (Until then it had a pointer of its own with four
  // positions, and the world never turned.)
  _utCompassToggle() {
    const u = this.ut; const c = u.compass;
    if (c.on) { this._utCompassOff(); return; }
    if (u.place === 'ride') { this.tts.speak('Compass not available in the elevator.', { interrupt: true }); return; }
    if (u.place === 'slide') { this.tts.speak('Compass not available on the slide.', { interrupt: true }); return; }
    if (u.place === 'bus') { this.tts.speak('Compass not available on the bus.', { interrupt: true }); return; }
    if (u.sub) { this.tts.speak('Compass not available here.', { interrupt: true }); return; }     // (9.0.0)
    c.on = true;
    c.t = 0;
    // The goal and how far, and nothing more (Russell, 21 Nov: "Goal and steps only").
    const goal = this._utCompassGoal();
    c.goal = goal.name;
    { const t = this._utRouteTarget(); c.goalArea = t.area || null; c.goalCell = t.goalCell || null; }     // (9.0.4, 9.0.5)
    this.tts.speak(`Compass on. ${goal.words}`, { interrupt: true });
  },

  _utCompassOff(quiet = false) {
    const u = this.ut;
    if (!u.compass.on) return;
    u.compass.on = false;
    u.compass.goal = null; u.compass.goalArea = null; u.compass.goalCell = null;
    if (!quiet) this.tts.speak('Compass off.', { interrupt: true });
  },

  // What the compass says as it comes on (web 6.3.3): the goal and how many steps away
  // by the walking route, "Safe zone, 23 steps." Returns { name, words }.
  _utCompassGoal() {
    const u = this.ut;
    const { target, path, leg } = this._utRoute();
    const label = GOAL_WORDS[target.name] || (target.name[0].toUpperCase() + target.name.slice(1));
    if (u.place === 'seabed') {
      const [sx, sy] = this._utSeabedCell(this.playerPos);
      if (!sx && !sy) return { name: target.name, words: `${label} is here.` };
      // (Open water, no walls: the guide leads straight there, so the steps are straight there.)
      const n = Math.max(1, Math.round(Math.hypot(sx, sy)));
      return { name: target.name, words: `${label}, ${n} ${plural(n, 'step')}.` };
    }
    if (leg && path) return { name: target.name, words: `${label}, ${path.length} ${plural(path.length, 'step')}.` };
    const from = cellOf(this.playerPos);
    const a = u.area;
    const here = target.goalCell ? (target.goalCell[0] === from[0] && target.goalCell[1] === from[1]) : (a && target.isGoal && target.isGoal(a));
    return { name: target.name, words: here ? `${label} is here.` : `No way to ${target.name} from here.` };
  },

  // Where the guide beeps from (web 6.3.3): the end of the route's first leg, which is
  // the next turn, or the goal itself on the last leg; on the seabed the way up itself
  // (open water: straight there). null when there is no way, or you are there.
  _utGuidePoint() {
    const u = this.ut;
    if (u.place === 'seabed') {
      const [sx, sy] = this._utSeabedCell(this.playerPos);
      if (!sx && !sy) return null;
      return posOf(u.seabed.origin[0], u.seabed.origin[1]);
    }
    if (u.place !== 'world') return null;
    const { leg } = this._utRoute();
    if (!leg) return null;
    const [cx, cy] = cellOf(this.playerPos);
    return posOf(cx + leg.dir[0] * leg.steps, cy + leg.dir[1] * leg.steps);
  },

  // Whether the guide has brought you to the safe zone, or out of it. (A bus and the
  // way up end with their rides: the compass goes off as you board.)
  _utGuideArrived() {
    const c = this.ut.compass;
    if (c.goalArea) return this.ut.area === c.goalArea && this.ut.place === 'world';     // (9.0.4) an area from another mode
    if (c.goal === 'the start of the path' && c.goalCell) { const p = cellOf(this.playerPos); return p[0] === c.goalCell[0] && p[1] === c.goalCell[1]; }     // (9.0.5)
    if (c.goal === 'the safe zone') return this._utInSafeZone();
    if (c.goal === 'the way out') return !this._utInSafeZone();
    return false;
  },

  // The guide, every frame while the compass is on (web 6.3.3): the compass beep from
  // the next turn of the route, its pitch highest when you face it, lowest with your
  // back to it, and quicker while you turn. Arrived, it says so and goes off.
  _utGuideTick(dt) {
    const u = this.ut; const c = u.compass;
    if (u.place === 'ride' || u.place === 'slide' || u.place === 'bus' || u.sub) { this._utCompassOff(true); return; }
    if (this._utGuideArrived()) {
      const there = c.goalArea && KIND_NAMES[c.goalArea.kind] ? `You are ${KIND_NAMES[c.goalArea.kind][1]}.` : c.goal === 'the start of the path' ? 'You are at the start of the path.' : null;
      this.tts.speak(there ? `${there} Compass off.` : c.goal === 'the way out' ? 'Out of the safe zone. Compass off.' : 'You are in the safe zone. Compass off.', { interrupt: true });
      this._utCompassOff(true);
      return;
    }
    // The goal can change on the way: a bus pulls up for you, or leaves.
    if (u.place === 'world') {
      const t = this._utRouteTarget();
      if (t.name !== c.goal) {
        c.goal = t.name; c.goalArea = t.area || null; c.goalCell = t.goalCell || null;
        this.tts.speak(this._utCompassGoal().words, { interrupt: true });
      }
      c.goalCell = t.goalCell || null;     // (9.1.48: the Edge has four paths of one name, and the nearest can change on the way)
    }
    c.t += dt;
    if (c.t < (u.turn ? COMPASS_BEEP_TURNING : COMPASS_BEEP_EVERY)) return;
    c.t = 0;
    const pos = this._utGuidePoint();
    if (!pos) return;
    const f = this._utForward();
    const dx = pos[0] - this.playerPos[0]; const dy = pos[1] - this.playerPos[1];
    const d = Math.hypot(dx, dy);
    const dot = d > 1e-6 ? (f[0] * dx + f[1] * dy) / d : 1;   // 1 toward it, 0 across, -1 away
    const step = Math.round((dot + 1) / 2 * 8);
    // Placed where the turn is, and with no echo,
    // and never crowded out by the world's one-shots.
    this._utPlay(compassName(step), pos, { volume: GUIDE_LEVEL, send: 0, keep: true, clear: true });
  },

  // A double tap with the compass on (10.1.0, Russell: "A short version"): where you are, the goal and how far, and the nearest
  // thing worth picking up. (With it off, a double tap is the report, as ever.)
  _utCompassDescribe() {
    const u = this.ut;
    const parts = [];
    if (u.place === 'seabed') parts.push('You are on the seabed.');
    else { const a = u.area; parts.push(`You are ${(a && KIND_NAMES[a.kind] ? KIND_NAMES[a.kind][1] : null) || 'in the world'}.`); }
    parts.push(this._utCompassGoal().words);
    if (u.place === 'world') { const near = this._utCompassNearby(); if (near.length) parts.push(`Nearby: ${near[0]}.`); }
    this.tts.speak(parts.join(' '), { interrupt: true });
  },

  // Where the compass leads: a waiting bus; from inside a safe zone, the way out
  // of it; otherwise the nearest safe zone. (On the seabed, the way up: below.)
  // (9.0.4, Russell, 10 December 2026: "By your health") Unless your health is low (the Health low warning
  // has sounded and no potion or gift has lifted it), the nearest area from another mode whose main goal
  // is not yet done in this world, by the walking route ("A museum, 40 steps."); a safe zone once your
  // health is low, or once every such area is finished. A waiting bus still comes first.
  _utRouteTarget() {
    const u = this.ut;
    const bus = this._utBusWaiting();
    if (bus) return { name: 'the bus', isGoal: null, goalCell: cellOf(bus.pos) };
    // (9.0.5, Russell, 10 December 2026) On the rim of an Edge not yet finished: the start of its path, the rim's
    // cell beside its first stone, in the middle of one side, as in The Edge itself.
    if (!u.lowWarned && u.area && u.area.kind === 'edge' && u.place === 'world' && !u.sub && u.area.pathDoor && AREAS.edge.finished && !AREAS.edge.finished(this, u.area)) {
      const [cx, cy] = cellOf(this.playerPos);
      // (9.1.12: the nearest of its four paths, one from the middle of each side.)
      if (!u.area.gravel.has(`${cx},${cy}`)) return { name: 'the start of the path', isGoal: null, goalCell: [...AREAS.edge.startDoor(u.area, this.playerPos)] };
    }
    if (!u.lowWarned) {
      const n = this._uaNearestUnfinished();
      if (n) { const ar = n.area; return { name: KIND_NAMES[ar.kind][0], isGoal: (a) => a === ar, goalCell: null, area: ar }; }
    }
    if (this._utInSafeZone()) { const here = u.area; return { name: 'the way out', isGoal: (a) => a !== here, goalCell: null }; }
    return { name: 'the safe zone', isGoal: (a) => a.kind === 'event', goalCell: null };
  },

  // The route and its first leg: { target, path, leg }, leg = { dir, steps,
  // arrives, next (the direction of the leg after, or null) }, or leg null when
  // already there or there is no way.
  _utRoute() {
    const u = this.ut;
    if (u.place === 'seabed') {
      const [cx, cy] = this._utSeabedCell(this.playerPos);
      const target = { name: 'the way up' };
      if (!cx && !cy) return { target, path: null, leg: null };
      const along = Math.abs(cx) >= Math.abs(cy);
      const dir = along ? [-Math.sign(cx), 0] : [0, -Math.sign(cy)];
      const steps = along ? Math.abs(cx) : Math.abs(cy);
      const arrives = along ? cy === 0 : cx === 0;
      const next = arrives ? null : (along ? [0, -Math.sign(cy)] : [-Math.sign(cx), 0]);
      return { target, path: null, leg: { dir, steps, arrives, next } };
    }
    const target = this._utRouteTarget();
    const from = cellOf(this.playerPos);
    const path = routeToward(u.world, from, target.isGoal, target.goalCell);
    return { target, path, leg: legOf(path, from) };
  },

  _utRouteLeg() { return this._utRoute().leg; },

  _utBusWaiting() { const b = this.ut.bus; return b && b.stage === 'waiting' ? b : null; },

  _utRouteStep() { const leg = this._utRouteLeg(); return leg ? leg.dir : null; },

  // The nearest things worth walking to, by the walking route: cartridges,
  // credits, a tower item, the water slide, the island's elevator, up to
  // COMPASS_NEAR_COUNT, each with its route length and the way to start.
  _utCompassNearby() {
    const u = this.ut; const w = u.world; const a = u.area;
    if (!w || !a) return [];
    const from = cellOf(this.playerPos);
    const things = [];
    for (const p of u.pickups) {
      const name = p.kind === 'ammo' ? 'ammo' : p.kind === 'credit' ? `a ${p.value} credit` : p.kind === 'health' ? `${p.value} health` : null;
      if (name) things.push({ name, pos: p.pos });
    }
    const item = a.kind === 'tower' ? u.towerItems.get(a.id) : null;
    if (item) things.push({ name: 'a tower item', pos: this._utItemPos(item) });
    for (const sl of u.slides || []) if (sl.area === a) things.push({ name: 'the water slide', pos: sl.pos });
    for (const c of u.cases || []) if (c.area === a && !c.smashed && !c.below) things.push({ name: 'a glass case', pos: c.pos });
    if (a.kind === 'island' && a.elevator && u.place === 'world') things.push({ name: 'the elevator', pos: posOf(a.elevator[0], a.elevator[1]) });
    { const am = AREAS[a.kind]; if (am && am.nearby && u.place === 'world') things.push(...am.nearby(this, a)); }     // (9.0.0)
    // The six nearest as the crow flies, then the three shortest walks among them.
    const byAir = things.map((t) => ({ ...t, d: dist2(t.pos, this.playerPos) })).filter((t) => t.d < COMPASS_NEAR_RANGE)
      .sort((x, y) => x.d - y.d).slice(0, 6);
    const walked = [];
    for (const t of byAir) {
      const goal = cellOf(t.pos);
      if (goal[0] === from[0] && goal[1] === from[1]) { walked.push({ ...t, steps: 0, leg: null }); continue; }
      const path = routeToward(w, from, null, goal);
      if (!path) continue;
      walked.push({ ...t, steps: path.length, leg: legOf(path, from) });
    }
    walked.sort((x, y) => x.steps - y.steps);
    return walked.slice(0, COMPASS_NEAR_COUNT).map((t) => t.steps === 0 ? `${t.name}, right here` : `${t.name}, ${this._utDistanceWords(t)}`);
  },

  // "6 steps away, starting west, to your left" for a route of that many steps
  // whose first leg goes that way: the direction by name, and where it is from
  // the way you face.
  _utDistanceWords(t) {
    const steps = t.steps !== undefined ? t.steps : t.path ? t.path.length : null;
    const leg = t.leg || t;
    const n = steps !== null && steps !== undefined ? steps : leg.steps;
    return `${n} ${plural(n, 'step')} away, starting ${this._utBearing(leg.dir)}`;
  },

  // ---------------------------------------------------------------- the end
  _utGameOver() {
    this._utStopWorld();
    this.triggerGameOver();
  },
};

// (Exported for Battle Mode's crowd, web 6.0.0: game.js.)
export function crowdSend(name) { return CROWD_LIVE_RECORDED.includes(name) ? CROWD_SEND_LIVE : CROWD_SEND; }

// The first leg of a route: how far it runs straight, and which way it turns.
function legOf(path, fromCell) {
  if (!path || !path.length) return null;
  const dir = [path[0][0] - fromCell[0], path[0][1] - fromCell[1]];
  let steps = 1;
  for (let i = 1; i < path.length; i++) {
    const d = [path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]];
    if (d[0] !== dir[0] || d[1] !== dir[1]) break;
    steps += 1;
  }
  const next = steps < path.length ? [path[steps][0] - path[steps - 1][0], path[steps][1] - path[steps - 1][1]] : null;
  return { dir, steps, arrives: steps === path.length, next };
}

// ------------------------------------------------------------------ the mode
function reset(game) {
  if (game.ut) {
    for (const v of [...game.ut.voices]) v.stop();
    game.ut.voices.clear();
    for (const v of [...game.ut.shots]) v.stop();
    game.ut.shots.clear();
  }
  if (game.audio && game.audio.spatial) game.audio.spatialOff();
  game.ut = null;
}

// The run is over (or quit): its sounds stop and the 3D world closes. What the run
// scored is kept for finish(); the next run's reset clears it.
function stopAll(game) {
  const u = game.ut;
  if (u) {
    for (const v of [...u.voices]) v.stop();
    u.voices.clear();
    for (const v of [...u.shots]) v.stop();
    u.shots.clear();
    if (u.ride && u.ride.voice) u.ride.voice.stop();
    if (u.bus && u.bus.pullVoice) u.bus.pullVoice.stop();
    if (u.compass.on) u.compass.on = false;
    // The finished run's world is let go of at once, not kept until the next
    // run replaces it (Russell, 8 Nov: the game crashed after three games). Every
    // placed sound of a world holds two HRTF panners and the areas' sounds held
    // some thirty voices; the run's score and times stay for the Game Over words.
    u.areaSounds.clear(); u.enemies = []; u.projectiles = []; u.pickups = []; u.slides = []; u.slide = null;
    u.bus = null; u.towerItems.clear(); u.ride = null; u.seabed = null; u.lift = null;
    u.world = null; u.area = null;
  }
  if (game.audio && game.audio.spatial) game.audio.spatialOff({ now: true });
  // The long recordings this run decoded (the areas' backgrounds, up to twenty of
  // them) are released now that nothing plays, down to the engine's usual few.
  if (game.audio && game.audio.trimBig) game.audio.trimBig();
}

function input(game, g) {
  const u = game.ut;
  if (!u) return;
  if (g === 'clock') {   // the run's clock (10.0.22: it was silent, though a run has had one since 8.4.35); in a chaos world, the chaos clock
    game.tts.speak(timeLeftLine(u.chaos ? game.timeLeft : RUN_SECONDS - u.elapsed), { interrupt: true });
    return;
  }
  if (u.phase === 'silence') return;   // between worlds nothing answers
  // (9.0.0) In a place of an area's own (a drive, a cave, the abyss below) the controls are that place's.
  if (u.sub && g !== 'hold' && g !== 'compass') { u.sub.mod.subInput(game, u.sub, g); return; }
  if (g === 'accel_on' || g === 'accel_off') return;
  if (g === 'hold' || g === 'compass') { game._utCompassToggle(); return; }
  // A swipe left or right, or one press of an arrow: a quick turn (the compass
  // on or off; a held turn arrives through turnInput, below).
  if (g === 'left' || g === 'right') { game._utTurnQuick(g === 'right' ? 1 : -1); return; }
  // (10.1.0) A double tap with the compass on: where you are, where it leads, the nearest thing to pick up. Off: the report.
  if (g === 'enter') { if (u.compass.on) game._utCompassDescribe(); else game._utReport(); return; }
  if (g === 'space') { game._utAttack(); return; }
  if (g === 'up' || g === 'down') game._utStep(g);
}

export default {
  menu: [{ key: 'ultimate', label: 'World Survival Mode', select: (game) => game.startUltimate() }],
  playStates: [STATE],
  mixin,
  init(game) {
    game.ut = null;
    loadCast();
    // The mode's own tones (the compass, the low-ammo tones, the slide, the bus
    // chime) are made now, with the game, so Help's demos have them before any run
    // (they were made only when a run began, and the demos were silent until then).
    try { if (game.audio && game.audio.ctx) makeSounds(game.audio); } catch (e) { /* made again when a run begins */ }
    // (9.1.9) The museum characters' lines are fetched now, with the game, so the first world of a run has
    // them; until now they were first asked for as a run began, too late for its first world's museum.
    try { AREAS.museum.makeSounds(); } catch (e) { /* asked for again when a run begins */ }
  },
  reset,
  update(game, dt) { game.updateUltimateMode(dt); },
  input,
  stopAll,
  // (9.0.0) Driving a road or a cave, the gestures are Driving's: a finger slid up and held accelerates.
  gestureMode(game) { const u = game.ut; return u && u.sub && u.sub.drive ? 'drive' : null; },
  // Whenever the run is not being played (paused, help, the quit question) the gestures let go of the
  // throttle without a word, so the car lets go of it too (as Driving).
  tick(game) {
    const u = game.ut;
    if (!u || (game.state === STATE && !game.isPaused)) return;
    if (u.sub && u.sub.drive) u.sub.throttle = false;
    const m = u.area && u.area.x ? AREAS[u.area.kind] : null;
    if (m && m.held) m.held(game, u.area);     // (10.0.22: a toy room's toy, interrupted)
  },
  // No pause during an elevator ride, as in Island Mode.
  blockPause(game) { return !!(game.ut && (game.ut.place === 'ride' || game.ut.place === 'slide' || game.ut.place === 'bus' || (game.ut.sub && ['fall', 'ride'].includes(game.ut.sub.stage)))) && !game.isPaused; },     // (10.0.22: nor in the Edge area's fall or on its elevator, as in The Edge)
  // A finger held still turns the compass (gestures.js emits 'hold' only when asked).
  holdGesture(game) { return !!(game.ut && game.ut.place !== 'ride'); },
  // Sliding left or right and holding, or holding an arrow key, turns you until
  // it is let go; on a keyboard, holding up or down runs or walks back (web
  // 4.0.0; gestures.js does these only when asked).
  // (9.1.48: not on a road or the roller coaster, which do not turn: a slide or an arrow held a moment too long was taken
  // for a held turn, refused, and the lane change or the lean never came. As in Driving, it counts at once now.)
  turnGesture(game) { const u = game.ut; return !!u && !(u.sub && !u.sub.turns); },
  // The start and the end of a held turn. The end is taken whatever else is
  // going on (a finger may lift during a pause); a start only in play.
  turnInput(game, g) {
    const u = game.ut;
    if (!u) return;
    if (g === 'turn_end') { game._utTurnEnd(); return; }
    if (game.state !== STATE || game.isPaused) return;
    game._utTurnStart(g === 'turn_right_start' ? 1 : -1);
  },
  // A run carries on for as long as a step moves you, wherever you are facing
  // (sliding along a wall counts; stopped by one, the run ends).
  strideMoved(game, before) { const d = dist2(before, game.playerPos); return d > 0.5 && d < 3.5; },
  // How far behind you a place is (0 in front, 1 straight behind), for its dull
  // copy: by the way you face.
  behind(game, pos) {
    if (!game.ut) return undefined;
    const f = game._utForward();
    const dx = pos[0] - game.playerPos[0]; const dy = pos[1] - game.playerPos[1];
    const d = Math.hypot(dx, dy);
    if (d <= 1e-6) return 0.0;
    const back = -(dx * f[0] + dy * f[1]) / d;
    return back <= 0 ? 0.0 : Math.min(1.0, Math.pow(back, RULES.BEHIND_CURVE));   // (the curve every mode uses)
  },
  // The quit question holds the run: a turn under way ends.
  hold(game, on) { if (on && game.ut) { game._utTurnStop(); game._utHoldSub(); game._utHoldFade(); } },
  // Help opens: the compass goes off, so the help's demos are not heard muffled.
  interrupted(game) { if (game.ut) { game._utTurnStop(); game._utCompassOff(true); game._utHoldSub(); game._utHoldFade(); } },
  // A pause ends a turn under way. A pause in the last two seconds of a world
  // holds the fade where it is; the fade carries on from there when the run resumes.
  paused(game, on) {
    if (game.ut && on) { game._utTurnStop(); game._utHoldSub(); game._utHoldFade(); }     // (10.0.22: the next frame of the run lets them go)
  },
  // A run or a backward walk never carries across a regeneration or a ride, and
  // never happens on a ride, or between worlds.
  strideSig(game) { return game.ut ? `${game.ut.worldNo}|${game.ut.place}` : ''; },
  blockStride(game) { const u = game.ut; return !u || u.place === 'ride' || u.place === 'slide' || u.place === 'bus' || u.phase === 'silence' || !!(u.sub && !u.sub.walks); },
  // (8.4.38) The final round plays in Wizard's state; the run, its score and its end are still this mode's.
  ownsRun(game) { return !!(game.ut && game.ut.final && !game.ut.chaos && !game.chaosMode && game.cp && game.cp.ult); },
  // (8.4.35) The run's score so far, saved as it goes (game.js _liveScoreTick); not in a chaos world.
  liveScore(game) { const u = game.ut; return u && !u.chaos ? { key: BOARD, score: u.points } : null; },
  finish(game) {
    const u = game.ut || { points: 0, elapsed: 0, worlds: 0 };
    const worlds = u.worlds;
    // (8.4.38) The final round's outcome first.
    const fin = u.final;
    let opener = u.timeUp ? 'Time up.' : 'Game Over.';
    if (fin) {
      const hits = Math.min(fin.hits, FINAL_HITS);
      opener = fin.won ? 'You defeated the wizard!' : `The wizard has won. ${hits} of ${FINAL_HITS} hits.`;
    }
    return {
      key: BOARD, score: u.points,
      message: `${opener} You scored ${u.points} ${plural(u.points, 'point')}, survived ${spokenTime(u.elapsed)}, `
        + `and made it through ${worlds} ${plural(worlds, 'world')}. `,
    };
  },
  // The echo is the area's own (audio.js buses); the room is never set here.
  room() { return null; },
  surroundings() { return [1.0, 0.0]; },
  status(game) {
    const u = game.ut;
    if (!u) return 'World Survival Mode.';
    if (u.final) {
      const f = game.cp && game.cp.fight; const shots = game.cp ? game.cp.shots : u.ammo;
      return `World Survival Mode. The wizard. ${f ? `Stage ${f.stage + 1} of ${FINAL_STAGES.length}. ` : ''}${Math.min(u.final.hits, FINAL_HITS)} of ${FINAL_HITS} hits. Health ${u.hp}. ${u.points} ${plural(u.points, 'point')}. ${shots} ${plural(shots, 'shot')}.${f && f.down ? ' The wizard is down.' : ''}`;
    }
    const bits = [`World Survival Mode. World ${u.worldNo}.`, ...(u.chaos ? [] : [`${spokenTime(Math.ceil(RUN_SECONDS - u.elapsed))} left.`]), `Health ${u.hp}.`, `${u.points} ${plural(u.points, 'point')}.`, `${u.ammo} ${plural(u.ammo, 'shot')}.`, `${u.items} ${plural(u.items, 'item')}.`, `Facing ${game._utFacingWord()}.`];
    if (u.place === 'seabed') bits.push('Seabed.');
    { const where = { drive: 'Driving.', cave: 'In the cave.', fall: 'Falling.', below: 'The abyss below.', dive: 'Under the water.' }[u.place]; if (where) bits.push(where); }     // (9.0.0)
    if (u.compass.on) bits.push('Compass on.');
    return bits.join(' ');
  },
  boards: [{ key: BOARD, label: 'World Survival Mode', fmt: (v) => `${v} ${v === 1 ? 'point' : 'points'}` }],
  help: { sections: HELP_SECTIONS, demos: HELP_DEMOS },
};
