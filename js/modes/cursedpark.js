// The Cursed Park (web 8.3.0, Russell's design, 5 December 2026; website only).
//
// The Water Park's dark twin, its own entry under Dark Modes on the main menu. A wizard has cursed the
// park: there is no park air at all, only silence, and the rides have come alive and hunt you, each
// attacking with its own Water Park mechanic. You carry a pistol that shoots lightning: one hit destroys
// a ride (the pistol's crackle, then a thunderclap); a miss is the crackle alone, and the shot is gone.
// There is no clock: you have one health bar of 100 (11.9.0; three lives until then), and a hit takes more the further you get. Endless, in levels.
//
// How each ride hunts you:
//   the water slide    heard by its staircase beacon; it closes in, then rushes at you down its chute
//                      (its rush): sidestep it, a step to either side, or shoot it first.
//   the tipping bucket drifts toward you as it fills, louder as it fills; then stops, and its bell
//                      counts three, two, one, a second apart, and it dumps: be clear of it by then. On
//                      the first levels it fills at about half the regular park's speed.
//   the wave pool      sends waves at you: you hear each rise before it breaks; stand still as it breaks.
//   the ducks          a duck flies straight at you, quacking, as at the Duck Stand; shoot it first.
//   the roller coaster (9.1.28) circles you, its chain climbing; the clacking stops; a second later it rushes
//                      through the spot where you stood and out the other side. Two steps aside, or shoot it first.
//   the diving pool    cannot move, so its water spreads toward you, its lapping edge drawing closer. If
//                      it reaches you, you are pulled under: find the way up by its bell before your breath
//                      runs out, or lose a life. Shoot its centre (the diving board) to destroy it.
// Sleeping rides make no sound at all: you hear only what is hunting you. (8.3.2, Russell) A level has
// four rides on level 1 and one more every three levels, with no limit; they wake one after another,
// each as one is destroyed, never more hunting at once than: 1 until you beat the wizard on level 5,
// then one more after each of his fights, with no limit (10.0.6): 2 from level 6, 3 from 11, 6 from 26. Their speed: 3 units a second on level 1, a quarter more each level up
// to level 10 (5.25; a walk is about 6), then no faster (9.1.4; level 8 from 8.4.16; level 15 in 8.4.14). They wake 26 to 34 steps away.
//
// After every ride of a level is down, the wizard casts the curse again in five seconds and the pistol charges by itself (10.0.7; a
// break of twenty-five seconds with cartridges until then). Lightning cartridges: the game's usual cartridge beacon. During a level
// a cartridge appears only while you hold two shots or fewer, one at a time, so you are never stuck.
//
// The wizard who cast the curse watches you (the mode only, never in Chaos). He gives health back,
// by chance, for play that catches his eye: a clean level (1 in 25), no wasted shots (1 in 20), a close
// call (1 in 15: the slide struck mid-rush, the bucket during its count), a double strike (1 in 15: two
// rides within three seconds). After every level he re-casts the curse: his incantation rises across the
// twenty-five seconds, and ends in a crack of magic as the next rides wake. Every fifth level (8.4.10; tenth until then), while he is
// free, he fights you himself: his magical aura marks where he is; he circles you, and each hit makes
// him vanish with a crack and reappear elsewhere; every six seconds (8.3.2; eight until then) his incantation rises
// for three and a bolt strikes where you stood when it began: be three steps away by then. Now and then a ride
// hunts you too, one at a time. Five hits at level 5, more each time he returns until his sixth fight, at level 30
// (5, 7, 9, 10, 12, 14; 8.4.20), and he is faster each time (3 to 5.25 units a second), his distractions sooner. Each
// defeat: 50 health (11.9.0; one life from 10.0.10) and five shots (8.4.16), then the curse lifts for a free park of 145 seconds (10.0.10), the regular Water
// Park, where nothing can hurt you: two shots for each attraction, and a one in fifteen chance of 10 health, once at most; then he
// returns, and the silence with him.
//
// (8.4.0, Russell, 6 December 2026) There is no confession any more: he cannot be spared, there is no
// wild curse and no finale. He returns every fifth level (8.4.10) for as long as you last, growing over his
// first six fights (10 to 28 hits since 8.4.48, 5 to 14 before; 3 to 5.25 units a second); since 9.1.27 his hits and his rides grow on
// after that, without end.
//
// Wizard (8.4.0), Battle's sub mode (js/modes/wizard.js), is played here too (cp.wz): every level is a
// round against him, with a break of twenty-five seconds between rounds; and so is its Chaos stage.
//
// Chaos Mode has Cursed Park stages too (js/modes/chaos.js): no wizard at all, 1 ride the first time in
// a run and one more each time, at most five; a hit costs 25 health; only a destroyed ride adds time,
// ten seconds; lightning shots are the Chaos run's own (9.1.32; five of their own until then).
//
// The new sounds (the pistol's crackle, the charge-up, the wizard's incantation, magic crack, aura,
// footsteps, cries and scream) are Pixabay recordings in the cursed pack (tools/cursed/make_sounds.py,
// credits.html). Should that pack not be there, the nearest sounds the game has stand in for them
// (CP_STAND_INS), and the crackle is made by the game. The wizard's lines are Kokoro recordings
// (vc_<id>, the cursed-voice pack); without them the device's voice says them.

import { healthLeft, livesLeft } from '../left.js';
import { timeLeftLine } from '../clock.js';     // (10.0.12) one voice for every clock
import { apartFrom, nearestOf } from '../ammo-spacing.js';
import { aliasRecording, addMade } from './events/sounds.js';
import { CastVoices } from '../voice.js';
import { RULES } from '../sound-rules.js';
import { AB_THUNDERS, AB_LIFE_SOUND } from './abyss.js';
import { COASTER_CHAIN, COASTER_CURVES, straightRun } from './coaster.js';
import { CASE_SOUND, CASE_CHIME, CASE_SMASH, CASE_REACH, CASE_REARM, CASE_LINED, CASE_UNLINED, CASE_KNOCK, CASE_KNOCK_RANGE, CASE_KNOCK_EVERY, CASE_KNOCK_LEVEL } from './ultimate.js';     // (9.1.35: Wizard's glass cases)
import {
  PK_STAIRS, PK_RUSH, PK_BUCKET_FILL, PK_BUCKET_DUMP, PK_BUCKET_BELL, PK_WAVES_LOOP, PK_WAVE, PK_QUACK, PK_BOARD,
  PK_PING, PK_SPLASH, PK_WADE, PK_STROKES, PK_BELL, PK_DUCK_AIM, PK_WAVE_BREAK, PK_DRENCH, PK_BREATH,
  PK_BREATH_WARN, PK_TAKE, PK_BOARD_EVERY, PK_ROOM, PK_SEND, PK_DUMP, STATE as PK_STATE, fillFor, waveEveryFor,
} from './park.js';

export const STATE = 'cursed';
export const BOARD = 'cursed';

// ------------------------------------------------------------------ constants
export const CP_STEP = 3.0;
export const CP_LIMIT = 45.0;                   // the fence: this far each way from the middle
// (11.9.0, Russell, 1 January 2027: "at one point I got 12 lives again. So I'm thinking we should do a health bar ... you start out
// with 100 health, and then when it gets harder and harder, the rides can take more health away, and then obviously the wizard can
// still give extra health as a gift") The Cursed Park alone has a health bar where it had three lives; Wizard keeps its lives. Nothing
// fills it past CP_HEALTH. A hit, a ride's or his bolt, takes CP_HIT[0] on levels 1 to 5, CP_HIT[1] more after each of his fights, and
// never more than CP_HIT[2]: 20, 22 from level 6, 24 from 11, 26 from 16, 28 from 21, and 30 from level 26 on, when six rides hunt at
// once (Russell: "if you're at ... level 30, you should be taking maximum damage"; "there would be so many rides coming at you").
export const CP_HEALTH = 100;
export const CP_HIT = [20, 2, 30];
export const CP_GIFT_HEALTH = 10;              // a feat that catches his eye, or now and then an attraction of the free park
export const CP_PRIZE_HEALTH = 50;             // beating him (Russell asked 20, 50 or 60: about two hits' worth)
export function cpHit(level) { return Math.min(CP_HIT[2], CP_HIT[0] + CP_HIT[1] * Math.floor((Math.max(1, level) - 1) / CP_FIGHT_EVERY)); }
export const CP_START_SHOTS = 5;
export const CP_KINDS = ['slide', 'bucket', 'wave', 'duck', 'dive', 'coaster'];     // (9.1.28: the roller coaster)
export const WZ_KINDS = ['slide', 'bucket', 'wave', 'duck', 'dive', 'coaster'];      // the rides he throws in Wizard and World Survival's final round (9.1.47, Russell, 22 December 2026: the roller coaster too; the five until then). (His Chaos levels too, since then.)
// (10.0.6, Russell, 22 December 2026: "every time you beat the wizard, then an extra ride hunts you at once, so it always
// starts out with one, but once you beat the wizard at level five, and you go onto level six, then it's two rides and so
// on") The Cursed Park itself: one ride hunts you at once, and one more after each of his fights, every CP_FIGHT_EVERY
// levels, with no limit: two from level 6, three from 11, six from 26 (ridesFor). Its Chaos levels keep the table below
// (chaosRidesFor), which was the mode's own until then.
export const CP_RIDES = [[1, 1], [4, 2], [7, 3], [10, 4], [13, 5]];   // from level, rides hunting at once
// (8.4.48, Russell, 7 December 2026: "the rides that come at you should just keep growing infinitely"; he reached
// a score of 1230 with 18 lives left, the park no harder after level 30.) From level 15 one more hunts you at once
// every fifth level, after each of the wizard's fights, with no limit: 6 from level 15, 7 from 20, 10 from 35,
// 17 from 70. Their speed is unchanged.
export const CP_RIDES_MORE = [15, 5];
export const CP_LEVEL_RIDES = [4, 3];          // (8.3.2) rides in a level: 4 on level 1, one more every 3 levels
export const CP_NEXT_RIDE = 1.5;               // seconds after a ride is destroyed before the next wakes
export const CP_SPEED = [3.0, 0.25];           // units a second on level 1, and more each level up to CP_SPEED_TOP (8.4.14, Russell; 3.5 and 0.3 uncapped in 8.4.11, 3.0 and 0.25 uncapped in 8.4.10, 2.5 and 0.25 before)
// (9.1.4, Russell, 14 December 2026: "the ride speeds are now capped at level 10 instead of 8"; he chose The Cursed
// Park only: Chaos's stages, Wizard and Ultimate's cursed areas keep their own speeds.)
export const CP_SPEED_TOP = 10;                // the rides, the bucket and the waves stop growing at this level (5.25 units a second, under a walk of about six; 8.4.16 to 9.1.3: level 8, 4.75; 15 in 8.4.14)
export const CP_SPEED_OTHER = [2.5, 0.25];     // (Chaos's Cursed Park stages and Wizard's rides keep 2.5 and a quarter)
export const CP_HARD_CAP = 12;                 // (8.3.3 to 8.4.9 the mode's rides stopped growing here; now Wizard's alone)
// (8.4.48, Russell, 7 December 2026) More rides at once, more sound at once: at 17 (level 71) the limiter was
// holding the game down about 94% of the time, against about 20% at level 14, and a limiter that hard at work
// crackles (8.2.0). Once more than five hunt at once (from level 26 since 10.0.6, 15 until then), each ride's own steady sound (its loop, a
// duck's quacks, the diving board) is quieter in step, five over how many hunt (half at 10, under a third at
// 17), and the whole park plays about 3 dB quieter, as Battle and Driving do (LOUD_MODE_TRIM, crowdedPark):
// measured, the limiter then works about 5% of the time at level 36 and about 20% at level 71. Their warnings
// (the slide's rush, the bucket's bells, a wave breaking) keep their level, and nothing changes up to level 14.
export const CP_CROWD = 5;
export function crowdTrim(n) { return n > CP_CROWD ? CP_CROWD / n : 1; }
export function crowdedPark(cp) { return !!cp && !cp.chaos && !cp.wz && ridesFor(cp.level) > CP_CROWD; }
export const CP_SPAWN = [26.0, 34.0];          // a ride wakes this far from you
export const CP_AIM = PK_DUCK_AIM;             // a shot takes what is within about 50 degrees of straight ahead
export const CP_THUNDER_NEAR = 5.0;           // (8.4.1) a hit's thunderclap: this near you, toward what you hit
export const CP_RANGE = 200.0;                 // ... at any distance in the park (8.4.1, Russell: with rides in the far corners, 75 left the far ones out of reach)
export const CP_HURT_GRACE = 2.0;              // seconds after a hit before another can land
// (10.0.7, Russell, 22 December 2026: "I just don't think the wave breaks need to be there ... that's a waste of time", while "the
// player has enough ammo to keep fighting") No break between levels: when the last ride falls the wizard casts the curse again
// in CP_RECAST seconds (longer only if he has a word to finish), and CP_RECAST_CHARGE seconds in the pistol charges by itself, his
// choice: CP_RECAST_SHOTS shots, or CP_FIGHT_SHOTS before the wizard's fight, about what a break's cartridges gave. (Breaks of 25
// seconds with two or three cartridges, and of 40 with six to eight before his fight, until then.)
export const CP_RECAST = 5.0;
export const CP_RECAST_MOST = 14.0;            // never longer than this, whatever he has to say
export const CP_RECAST_CHARGE = 1.5;           // seconds after the last thunderclap, so that the charge-up is heard
export const CP_RECAST_SHOTS = 4;
export const CP_FIGHT_SHOTS = 10;
export const CP_CART_SHOTS = [1, 2];           // (1 to 3 until 8.3.2; Chaos too)
// (8.4.27, Russell) Wizard's own ammo: a cartridge holds three; a destroyed ride's bonus (still 1 in 5) is
// five shots; and every round won gives two shots at once. Not The Cursed Park, not Chaos's stages.
export const WZ_RIDE_BONUS = 5;
// (8.4.31, Russell: as rare as an extra life) In Wizard only the first ride destroyed in a round may leave
// its five shots, one time in four: about once every four rounds.
export const WZ_RIDE_BONUS_CHANCE = 1 / 4;
export const WZ_HOLD_MAX = 6.0;       // (9.1.44) the longest he stays gone for a line of his
export const WZ_ROUND_SHOTS = 10;     // (10.0.6, Russell, 22 December 2026: "you get 10 shots every time you defeat the wizard"; the Wizard battle only) (none from 9.1.43, Russell: no shots for beating him any more; two from 8.4.27)
export const CP_WZ_CART_NEAR = [9.0, 21.0];    // (8.4.6) Wizard's: three to seven steps
export const CP_LOW = 2;                       // shots or fewer: a cartridge appears during a level
// (8.4.21, Russell: chasing a cartridge for over a minute with the rides on him) With no shots at all you
// cannot defend yourself, so the rides hold back: they stay where they are, still heard, and nothing they do
// moves on until you take a cartridge; and that cartridge is never more than five steps away. In The Cursed
// Park, its Chaos stages and Wizard alike. (Only at none: near a cartridge with shots in hand, they hunt on.)
export const CP_EMPTY_CART = [9.0, 15.0];       // units: the cartridge when you hold no shots (three to five steps)
export const CP_TAKE = 3.0;                    // units: near enough to take a cartridge
export const CP_BONUS_CHANCE = 1 / 5;          // a destroyed ride drops shots (1 in 3 until 8.3.2; Chaos too)
export const CP_BONUS = [1, 2];                // (2 to 3 until 8.3.2)
export const CP_DOUBLE = 3.0;                  // seconds: two rides this close together are a double strike
export const CP_FEATS = { clean: 1 / 50, nowaste: 1 / 40, close: 1 / 30, double: 1 / 30 };   // (10.0.9, Russell: "make the extra lives rarer": half as often; 1/25, 1/20, 1/15, 1/15 from 8.4.11) (8.4.11, Russell: 13 lives by level 14; 1/15, 1/12, 1/10, 1/10 in 8.4.0; 1/20, 1/16, 1/12, 1/12 in 8.3.3; 1/10, 1/8, 1/6, 1/6 in 8.3.2; 1/4, 1/3, 1/2, 1/2 before), one life a level at most
// (8.4.48, Russell, 7 December 2026: "move extra lives that the wizard can give to every 2 levels instead of 1".)
// A feat's life at most once in two levels: after one, none on the next level. (One a level from 8.3.3.)
export const CP_FEAT_EVERY = 2;
export const CP_WAIT_BELLA = 12;               // (11.5.0) seconds at most that a line of his waits for Bella to finish
export const CP_TAUNT = 1 / 3;                 // a taunt on about one lost life in three
// The slide.
export const CP_SLIDE_CHARGE = 14.0;           // units: it rushes from this near
export const CP_SLIDE_WINDUP = 0.7;            // seconds of its rush heard before it moves
export const CP_SLIDE_RUSH = 18.0;             // units a second down its chute
export const CP_SLIDE_PAST = 10.0;             // it rushes on this far past where you stood
export const CP_SLIDE_HIT = 2.5;               // units: caught by it
// (8.9.12, Russell, 9 December 2026: "it actually doesn't even reach the bottom") Its rush sound (ut_slide,
// Ultimate's SLIDE_DOWN) sweeps down for three seconds, from its first hiss with the windup to its low end, but
// the rush stopped ten units past you, about two seconds in, cutting the sound off before the bottom. Now it
// keeps its speed and rushes on, further past where you stood, until the sound has reached the bottom; anyone
// still in its way is caught.
export const CP_SLIDE_SOUND = 3.0;
// (9.0.5, Russell, 10 December 2026: "the slide does not finish and then it hits you ... you can't move out of
// the way in time") At 18 units a second it reached you about 1.3 seconds into its three-second sound. Now it
// comes down its chute at whatever speed brings it to where you stood exactly as its sound reaches the
// bottom (CP_SLIDE_SOUND after its rush is first heard), and only there does it catch you, if you are still
// within CP_SLIDE_HIT of it: about two seconds to step aside. In every mode with the slide: The Cursed Park,
// Wizard Mode, and Ultimate's final round. (CP_SLIDE_RUSH and CP_SLIDE_PAST are no longer used.)
export const CP_SLIDE_REST = 2.5;              // seconds before it can rush again
// The bucket.
export const CP_BUCKET_DRIFT = 0.6;            // of the ride speed
export const CP_COUNT = 3;                     // its bell's count before the dump
// The wave pool.
export const CP_WAVE_KEEP = 8.0;               // it comes no nearer than this
export const CP_WAVE_REACH = 35.0;             // its waves reach you from this near
// The ducks.
export const CP_DUCK_FROM = 24.0;
export const CP_DUCK_CIRCLE = 2.0;             // seconds circling before it flies at you
export const CP_DUCK_QUACK = 1.0;
export const CP_DUCK_HIT = 1.5;
// (9.1.28, Russell, 19 December 2026) The cursed roller coaster: "it circles, then charges through". Its chain
// clacks as it climbs, circling you; the clacking stops, and it marks the spot where you stand; a second later it
// rushes straight through that spot and out the other side, its rush at its loudest as it gets there. Two steps
// aside is safe; or shoot it while it climbs.
export const CP_COASTER_FROM = 18.0;           // units: it circles you this far off
export const CP_COASTER_CLIMB = [5.0, 3.5];    // seconds it circles: on level 1, and at the rides' top level
export const CP_COASTER_TURN = 0.25;           // radians a second round you
export const CP_COASTER_QUIET = 1.0;           // seconds of quiet before it comes
export const CP_COASTER_ARRIVE = 1.5;          // seconds of its rush until it is where you stood (coaster.js COASTER_SWELL)
export const CP_COASTER_PAST = 18.0;           // units it runs on beyond that spot
export const CP_COASTER_HIT = 4.0;             // units: caught by it (one step is three, so two are safe)
// The diving pool.
export const CP_POOL_START = 3.0;              // its water's reach as it wakes, and again after you surface
export const CP_POOL_RATE = 0.35;              // of the ride speed: how fast its water spreads
export const CP_LAP_EVERY = 0.7;               // seconds between the laps of its edge
export const CP_UP_FROM = [12.0, 18.0];        // under the water: the way up is this far off
// The wizard.
export const CP_FIGHT_EVERY = 5;               // (8.4.10, Russell: every fifth level; 10 until then)
export const CP_FIGHT_HITS = [5, 2];           // hits to defeat him: at level 10, and more each return
export const CP_FIGHT_SPEED = [3.0, 0.5];
export const CP_FIGHT_RADIUS = 15.0;
export const CP_CAST_EVERY = 5.0;              // (8.4.28, Russell: two quiet seconds before each chant, on a steady clock; 4 in 8.4.27, 6 from 8.3.2, 8 before)              // seconds from one cast to the next (8.3.2, Russell; 8 until then)
export const CP_CAST_RISE = 3.0;               // his incantation before the bolt
export const CP_BOLT_SAFE = 3 * CP_STEP;       // three steps away from the bolt is safe
export const CP_VANISH = 1.5;                  // seconds gone after a hit
// (10.2.0, Russell, 24 December 2026) A step this long before a wave breaks, or after, is a step into it, for the rides that
// hunt you: half a second from the rise to stop in. (Water Park's own, PK_WAVE_HIT, 0.45 before, until then: three tenths of
// a second, no time at all for someone on the move. Water Park's crossing is unchanged.)
export const CP_WAVE_HIT = [0.25, 0.25];
// (10.2.0) World Survival's final round in three stages, its numbers in js/modes/ultimate.js FINAL_STAGES. Between two of them
// he tears the world down, and the next stage is somewhere else at once. (11.2.0, Russell, 24 December 2026: "instead of the five
// beeps for the world changing, just have the world change, and then the rules will change when the wizard is fighting". Five quick
// beeps came between, until then.)
export const CP_SHIFT_QUIET = 0.6;              // seconds from his crack of magic to the new place, while the old one fades
export const CP_SHIFT_FADE = 1.2;               // seconds the new place's background comes up over
// The false wizard: the same aura, the same steps, and his chant with every one of the real wizard's, a little lower.
export const CP_TWIN_RATE = 0.82;               // his chant's speed, and so its pitch: a little over three semitones lower
export const CP_TWIN_APART = 1.5;               // radians round you from the real one, at the least, wherever there is room
export const CP_TWIN_LAUGH = 'evt_evil_laugh';
// (8.4.25, Russell: "right now all you're doing is just shooting the wizard"; he chose to make the height of
// his incantation the moment that matters.) A hit at any time still counts, but no longer stops his spell:
// the bolt still comes where you stood, so you still have to move. Only a hit in the last CP_PEAK seconds
// of his incantation breaks the spell (no bolt that time), with the sound of it shattering, and counts as
// CP_PEAK_HITS hits. The Cursed Park's fights, Wizard and Chaos's Wizard stage alike.
export const CP_PEAK = 1.0;
// (8.9.9, Russell, 9 December 2026: "every hit should count as one hit"; 2 from 8.4.25.) (8.9.10, Russell, the
// same day) A hit at the height breaks the spell and takes CP_PEAK_HITS hits off him, but only when it is the
// first hit of that chant. After a hit earlier in the same chant (a mistake), every hit counts as one, and one
// at the height still breaks the spell.
export const CP_PEAK_HITS = 3;
export const CP_SPELL_BREAK = 'ut_glass_smash';   // (8.4.26, Russell: the Abyss's glass smash, its glass cases'; evt_glass_smash in 8.4.25)
export const CP_RESUME_QUIET = 3.0;             // (8.4.30, Russell) after a pause, seconds of quiet before his next chant
// (9.1.9, Russell, 14 December 2026: "when the wizard speaks a line for the first time ... when the fight is starting or
// when a new round initiates. The chant I think there's no one second wait".) After his opening line, this many seconds
// of quiet before his first chant, in every fight against him: The Cursed Park, Wizard and its Chaos stage, and
// Ultimate's final round. (His shimmer as he appears still comes the moment the line ends.)
export const CP_OPEN_QUIET = 1.0;
export const CP_AFTER_BOLT = 1.0;                // (8.9.9, Russell; 0.75 from 8.4.26) seconds after his bolt before he reappears, when he was hit mid-spell
export const CP_DISTRACT = [[20, 40], [15, 35], [10, 30]];
export const CP_PRIZE_SHOTS = 5;              // (8.4.16, Russell; 10 until then)
export const CP_FREE_INCANT = 15.0;            // the free park's last seconds, under his rising incantation
// (10.0.10, Russell, 22 December 2026: "I want the water park back for the free park", with twenty seconds more. For an hour, in
// 10.0.9, a ride on the roller coaster stood in its place.)
export const CP_FREE_SECONDS = 145.0;          // (10.0.10; 125 in 10.0.6 to 10.0.8) (10.0.6, Russell, 22 December 2026: thirty seconds less, "it's a bit too high") (9.1.29, Russell, 19 December 2026: "from 85 seconds to 155 seconds") (85 from 8.4.16, Russell: time to go back to an attraction you missed; 60 until then)
export const CP_FREE_ATTRACTIONS = 6;          // (9.1.30, Russell, 19 December 2026: the five and the roller coaster, every kind once; 5 until then)
export const CP_FREE_SHOTS = 2;
export const CP_FREE_LIFE = 1 / 15;           // (8.4.11; 1 in 12 in 8.4.0, 1 in 16 in 8.3.3, 1 in 8 in 8.3.2, 1 in 4 before)
export const CP_INCANT_LEVEL = 0.32;           // the incantation at its loudest: quiet, never over a beacon
export const CP_FREE_INCANT_LEVEL = 0.64;      // (8.4.16, Russell) in the free park, over the attractions: twice as loud
export const CP_FIGHT_GROW = 2;                // (Wizard's rounds: his Cursed Park fights' first three steps, below)
// (8.4.10, Russell) In The Cursed Park he grows over his first fights and is at his strongest from then
// on: more hits each fight (5 to 14), faster (3 to 5.25), his distractions sooner (every 20 to 40 seconds,
// down to every 10 to 20). (8.4.20, Russell: strongest at level 30, his sixth fight; ten fights, level 50,
// from 8.4.10, one more hit and a quarter faster each fight.)
export const CP_GROW_FIGHTS = 6;
// (8.4.48, Russell, 7 December 2026: "the wizard is too weak ... he needs double the strength".) His hits doubled
// in The Cursed Park: 10, 14, 18, 20, 24, then 28 from level 30 on (5, 7, 9, 10, 12 and 14 from 8.4.20). His speed,
// his chants and his distractions are unchanged. Wizard, Chaos's Wizard stages and Ultimate's final round have
// their own hits and are unchanged.
export const CP_GROW_HITS = [10, 14, 18, 20, 24, 28];
// (9.1.27, Russell, 19 December 2026: "the wizard can get infinitely stronger past level 30"; he chose hits and rides,
// his chant's timing unchanged, so every bolt can still be dodged.) 32 hits at level 35, 36 at 40, 56 at 65.
export const CP_GROW_MORE = 4;
export const CP_DISTRACT_LESS = [0.5, 1];        // seconds sooner each fight past level 30
export const CP_DISTRACT_LEAST = [5, 10];        // ... never closer together than this
// Wizard (8.4.0, Battle's sub mode): rounds against him.
export const WZ_STATE = 'wizard';
export const WZ_BOARD = 'wizard';
export const WZ_LIVES = 3;
export const WZ_START_SHOTS = 5;               // (8.4.24, Russell: five; 4 in 8.4.22, 10 until then)
// (9.1.37, Russell: "for the extra lives, put them in the glass cases") A glass case smashed: this chance of an extra life in
// it, as in The Abyss, one a round at most. (Until then, a round won: one in four. About as many as before.)
// (9.1.40: one in ten, as there are half as many cases; one in twenty until then.)
// (9.1.41, Russell: "the chances are too few at this point": one in four; one in ten in 9.1.40.)
// (10.0.6, Russell, 22 December 2026: "a bit more rare. Right now there's too many of them": one in six, and the eighth case
// running without one holds it; about one case in five in all, where it was about one in three. Chaos keeps WZ_CHAOS_LIFE.)
export const WZ_LIFE = 1 / 6;
// (9.1.42, Russell: "in my last two runs, I never got one extra life") And never more than seven cases running without one
// (four until 10.0.6): the eighth always holds it.
export const WZ_LIFE_BY = 8;
export const WZ_CHAOS_LIFE = [1 / 4, 5];     // (Chaos's Wizard levels: the health in a case, as from 9.1.47)
export const WZ_SPEED_MAX = 5.25;              // (as the rides at their fastest)
export const WZ_DISTRACT_MIN = [6, 15];
export const WZ_DISTRACT_SCALE = 0.8;          // (8.4.28, Russell: a few more rides, a quarter more often; 1.0 from 8.4.12, 0.75 in 8.4.9, 0.5 in 8.4.8)
// (9.1.35, Russell, 20 December 2026: "I'm kind of not a fan of the wave break ... I'm kind of wishing the battle could
// just keep going and going".) No break in Wizard: the last hit of a round, his scream, and he is back WZ_RETURN seconds
// later, stronger. A ride hunting you goes on hunting, and he waits for you to destroy it, but no longer than
// WZ_RIDE_WAIT. Glass cases, one at a time, the next WZ_CART_NEXT seconds after one is smashed. (A break of thirty
// seconds, its pistol off, from 8.4.9 to 9.1.34.) And Battle's dark drones play softly behind it, a new one every round.
export const WZ_RETURN = 3.0;
export const WZ_RIDE_WAIT = 15.0;
// (9.1.40, Russell: "it's better to focus on battling the wizard than trying to smash all the cases because there's a lot of
// different sounds going on at once": thirty seconds, the first one too; three until then. Out of shots, one comes at once.)
export const WZ_CART_NEXT = 30.0;
// (9.1.35, Russell, the same day: "instead of collecting ammo cartridges, you should smash the cases") In Wizard the shots
// are in glass cases: one at a time hums a few steps away, a bell rings once you are beside it and facing it, and the attack
// then smashes it, using no shot, for WZ_CASE_SHOTS shots. One in four is a magic case, with a shimmering hum of its own:
// smashed, it also blasts a wave of magic outward, which shatters his spell with no bolt, destroys any ride hunting you
// and hits him WZ_WAVE_HITS times, wherever he is.
export const WZ_CASE_SHOTS = 5;          // (9.1.45, Russell: ten made almost a hundred shots by round 14; ten in 9.1.40 to 9.1.44)
export const WZ_MAGIC_CHANCE = 1 / 3;       // after an ordinary one; never two running, so one in four in all
export const WZ_WAVE_HITS = 5;
export const WZ_MAGIC_HUM = 'evt_energy_hum';
export const WZ_MAGIC_SHIMMER = 'evt_magic_twinkle';
export const WZ_MAGIC_EVERY = 2.4;             // seconds between a magic case's shimmers
export const WZ_WAVE = 'wz_magic_wave';        // the wave: made by the game (waveSound)
export const WZ_AMBIENCE = 0.35;
export const WZ_AMBIENCE_FADE = 2.0;
// Its Chaos stage: one round. (9.1.47, Russell, 22 December 2026: Chaos brought in line with the modes) Eight hits, as round one here, and
// two more a step (chaos.js _chaosStep), at most 16; it was three and one more, at most nine, and as a first hit at the height
// of his chant counts three, one shot could end it. His rides too, one at a time: the first WZ_CHAOS_FIRST_RIDE seconds in,
// then as in the round of that step. And glass cases, magic ones among them, in place of cartridges: the first at
// WZ_CHAOS_CASE_FIRST seconds; where one here holds an extra life, there it holds WZ_CHAOS_CASE_HEALTH health.
// Faster by a quarter each step (at most 4), as before.
export const WZ_CHAOS_HITS = [8, 2, 16];
export const WZ_CHAOS_FIRST_RIDE = [5, 10];
export const WZ_CHAOS_CASE_FIRST = 15.0;
export const WZ_CHAOS_CASE_HEALTH = 25;
export const WZ_CHAOS_SPEED = [3.0, 0.25, 4.0];
// Chaos (no wizard).
// (9.1.47, Russell, 22 December 2026) The rides of a level come one after another, as in the mode, and as many hunt at once as on the mode's level of
// that step: one at first, two from the fourth step (six minutes played). Three in all, one more a step, at most seven.
// (Until then one, one more a step, at most five, all at once.)
export const CP_CHAOS_RIDES = [3, 1, 7];
export const CP_CHAOS_HURT = 25;
// (9.1.32: no shots of its own in Chaos: the run's one supply, this.ammo. Five until then.)
// Sounds.
export const CP_CRACKLE = 'cp_crackle';        // the pistol (the cursed pack; made by the game without it)
export const CP_CHARGE = 'cp_charge';          // a lightning shot gained
export const CP_INCANT = 'cp_incantation';     // the wizard re-casting the curse, and before each bolt
export const CP_CRACK = 'cp_crack';            // a crack of magic
export const CP_AURA = 'cp_aura';              // the wizard, where he stands (looped)
export const CP_STEPS = ['cp_step_1', 'cp_step_2', 'cp_step_3'];
export const CP_CRIES = ['cp_cry_1', 'cp_cry_2', 'cp_cry_3'];
export const CP_SCREAM = 'cp_scream';
export const CP_CART = 'ammo_beacon';          // the game's usual cartridge beacon
export const CP_HURT = 'player_hit';
export const CP_STAND_INS = {
  [CP_CHARGE]: ['evt_power_up', 'ammo'],
  [CP_INCANT]: ['evt_ghost_whispers', 'evt_magic_spell'],
  [CP_CRACK]: ['evt_magic_wand', 'evt_magic_twinkle'],
  [CP_AURA]: ['evt_energy_hum', 'evt_crystal_hum'],
  cp_step_1: ['step_stone_1'], cp_step_2: ['step_stone_2'], cp_step_3: ['step_stone_3'],
  cp_cry_1: ['evt_ghost_moan'], cp_cry_2: ['evt_zombie_groan'], cp_cry_3: ['evt_ghost_moan'],
  [CP_SCREAM]: ['ed_scream', 'evt_ghost_moan'],
};
export const CP_RECORDINGS = [CP_CHARGE, CP_INCANT, CP_CRACK, CP_AURA, ...CP_STEPS, ...CP_CRIES, CP_SCREAM];

// The wizard's lines (Russell chose each one in the selector, 5 December 2026). Recorded in his own
// Kokoro voice (bm_lewis, at 0.88), in the cursed-voice pack; the device's voice without it.
export const WIZARD_LINES = {
  // (8.4.39, Russell chose the added lines in the selector, 7 December 2026: more of him everywhere.)
  impressed: ['Not bad. Take this, before I change my mind.', 'Impressive. Annoyingly so.', 'Clever. Very clever.',
    'A gift. Do not get used to it.', 'Fine. Have it. You earned it.'],
  taunt: ['Is that all?', 'The rides are hungry tonight.', 'Careful. You only have so many.',
    'Please keep your arms inside the ride at all times.', 'One more ride? I insist.'],
  fight: ['Enough. I will deal with you myself.', 'You have broken my rides. Now face their maker.', 'So, you have come this far. Let us see how far you fall.', 'My rides have failed me. I shall not.',
    'Nobody leaves my park. Nobody.', 'That was my favourite ride. You will pay for it.'],
  return: ['Did you think it would last? The curse returns.', 'I am never truly gone.', 'Silence, once more.',
    'Playtime is over.', 'Did you enjoy the music? It was the last you will hear.'],
};
// (Russell chose voice 6 of the samples by ear, 5 December 2026: Lewis, British, a little slower.)
export const WIZARD_VOICE = 'bm_lewis';
export const WIZARD_SPEED = 0.88;
export function wizardLine(type, n) { const t = WIZARD_LINES[type]; return t && t[n - 1] ? { id: `cursed.wizard.${type}.${n}`, text: t[n - 1] } : null; }
// (8.4.1, Russell chose these in the selector, 6 December 2026) His lines in Wizard, Battle's sub mode
// and its Chaos stage: nothing of the park in them. Same voice, recorded under their own ids.
// (8.4.39, Russell chose the added lines in the selector, 7 December 2026.) `ultimate`: his lines as Ultimate
// Mode's final round begins (8.4.38's final round, js/modes/ultimate.js).
export const WIZARD_DUEL_LINES = {
  fight: ['Stand still, and this will be over quickly.', 'Another challenger. How tiresome.', 'You dare to face me alone?', 'Let us see what you are made of.',
    // (9.1.38, Russell, 20 December 2026: more lines for the Wizard battle, every one chosen in the selector, here and below)
    'No end, no mercy. Only you and me.', 'Listen closely. My voice is the last thing you will hear.', 'They all start out brave. Let us see how long it lasts.'],
  return: ['Again? Very well. This time I will not hold back.', 'You were lucky. Luck runs out.', 'I am never truly gone.', 'That was only a warm-up.',
    'Back for more? I admire your stubbornness.', 'Round after round, and still you hope.', 'Every time you beat me, I come back stronger.',
    'Did you think I would give you time to rest?', 'Three seconds. That is all the peace you get.', 'Catch your breath? I think not.', 'You only made me angrier.'],
  taunt: ['Is that all?', 'Careful. You only have so many.', 'Too slow.', 'You should have moved.', 'You cannot dodge forever.',
    'You heard it coming, and still you stood there.', 'That one was for the glass.', 'Stay down. It is easier that way.', 'Listen harder next time.'],
  // A magic case's wave strikes him; you destroy his ride; a few hits to go.
  wave: ['My own magic! You dare?', 'That power was never meant for you.', 'Who left that case within your reach?'],
  ride: ['I have plenty more where that came from.', 'Do you know how long that took to conjure?'],
  near: ['No. Not again. Not to you.', 'You think you are winning? I am only getting angry.', 'Finish it, then. I will only come back worse.'],
  // (9.0.7, Russell, 10 December 2026: the run is fifteen minutes now, 9.0.0.)
  ultimate: ['Fifteen minutes in my worlds, and still you stand. Now you face me.', 'You have walked every world I built. This one is mine.',
    'So, the survivor arrives. Let us end this properly.', 'Every world you crossed was a test. I am the last one.',
    // (10.0.12, Russell chose three more, 23 December 2026.)
    'The worlds are gone. There is only you, and me.', 'I watched you hide in my safe zones. There are none here.',
    'You outlived my creatures. You will not outlive their master.'],
  // (10.2.0, Russell chose all eight in the selector, 24 December 2026) As the final round's second stage begins, and its last.
  second: ['You have found the real me. Find me again.', 'Which of us is real? Listen carefully.',
    'One world was not enough for you. Try this one.', 'Two voices. One lie. Choose.'],
  last: ['Enough tricks. I will finish this myself.', 'This is the last world you will ever hear.',
    'I will tear down everything before I let you win.', 'No more worlds. No more mercy.'],
};
// (Ultimate's final round has health, not lives: his taunt about lives is not said there.)
export const WIZARD_ULT_NO_TAUNT = [2, 7];
// (11.9.0) Nor in The Cursed Park, which has a health bar now: of its own taunts the third, of his duel's the second.
export const WIZARD_PARK_NO_TAUNT = { park: 3, duel: 2 };
// (9.1.38) Lines true only in the Wizard battle: no end (opening 5), and the glass (taunt 7, once you have smashed a case).
export const WIZARD_BATTLE_ONLY = { fight: 5, taunt: 7 };
export const WZ_RIDE_LINE = 1 / 3;             // a ride of his destroyed: this chance he says something
export const WZ_NEAR = 4;                      // this many hits to go, or fewer: once a round he says so
// (10.0.12) The lines that open his fights: none is said again until all have been.
export const WIZARD_OPENINGS = ['fight', 'ultimate', 'second', 'last'];
export function duelLine(type, n) { const t = WIZARD_DUEL_LINES[type]; return t && t[n - 1] ? { id: `wizard.duel.${type}.${n}`, text: t[n - 1] } : null; }

const RATE = 44100;

// ------------------------------------------------------------------ helpers
const rand = () => Math.random();   // (8.5.0) read afresh each time, so the Daily Challenge can seed it (js/daily.js)
const uniform = (a, b) => a + (b - a) * rand();
const randint = (a, b) => a + Math.floor(rand() * (b - a + 1));
const choice = (arr) => arr[Math.floor(rand() * arr.length)];
const plural = (n, word, many = word + 's') => (n === 1 ? word : many);
const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const TAU = Math.PI * 2;
const at = (from, bearing, d) => [from[0] + Math.sin(bearing) * d, from[1] - Math.cos(bearing) * d];

export function ridesFor(level) { return 1 + Math.floor(Math.max(0, level - 1) / CP_FIGHT_EVERY); }     // (10.0.6)
export function chaosRidesFor(level) {
  let n = 1; for (const [from, k] of CP_RIDES) if (level >= from) n = k;
  if (level >= CP_RIDES_MORE[0]) n += 1 + Math.floor((level - CP_RIDES_MORE[0]) / CP_RIDES_MORE[1]);     // (8.4.48)
  return n;
}
export function levelRidesFor(level) { return CP_LEVEL_RIDES[0] + Math.floor((level - 1) / CP_LEVEL_RIDES[1]); }
export function speedFor(level, [start, step] = CP_SPEED) { return start + step * Math.max(0, level - 1); }
// The bucket: about half the regular park's speed at first (12 seconds), quicker each level.
export function bucketFillFor(level) { return Math.max(CP_COUNT + 1.5, 2 * fillFor(1) - 0.5 * Math.max(0, level - 1)); }
export function waveGapFor(level) { return waveEveryFor(level); }
export function isFightLevel(level) { return level > 0 && level % CP_FIGHT_EVERY === 0; }
export function fightHits(k) { return CP_FIGHT_HITS[0] + CP_FIGHT_HITS[1] * Math.min(k, CP_FIGHT_GROW); }
export function fightSpeed(k) { return CP_FIGHT_SPEED[0] + CP_FIGHT_SPEED[1] * Math.min(k, CP_FIGHT_GROW); }
// Wizard's rounds (k from 0): rounds 1 to 3 as his Cursed Park fights; then one more hit a round, a
// quarter faster a round up to 5.25, and his distractions sooner, down to every 6 to 15 seconds.
// (9.1.27) Past his sixth fight: CP_GROW_MORE hits more each fight, without end, and his rides sooner, CP_DISTRACT_LESS
// off the shortest and longest wait each fight, down to CP_DISTRACT_LEAST (from level 80).
export function cpFightHits(k) { const top = CP_GROW_FIGHTS - 1; return CP_GROW_HITS[Math.min(k, top)] + CP_GROW_MORE * Math.max(0, k - top); }
export function cpFightSpeed(k) { return Math.round((3.0 + 0.45 * Math.min(k, CP_GROW_FIGHTS - 1)) * 100) / 100; }   // (8.4.20: 3 to 5.25 over six fights)
export function cpFightDistract(k) {
  const top = CP_GROW_FIGHTS - 1; const f = Math.min(k, top) / top; const past = Math.max(0, k - top);
  // (10.0.9, Russell: "have the rides come a little bit more often ... match wizard battle mode") As often as in Wizard's round of
  // the same number, until his own, which grow without end, are sooner (from about his twelfth fight).
  const wz = wzDistract(k);
  return [20 - 10 * f, 40 - 20 * f].map((s, i) => Math.min(wz[i], Math.max(CP_DISTRACT_LEAST[i], s - CP_DISTRACT_LESS[i] * past)));
}
// (8.4.24, Russell: a very fast player stopped at round 9; he should reach about round 15, and
// others further than now.) Rounds 1 to 3 as before (5, 7, 9 hits; 3, 3.5, 4; every 20-40, 15-35,
// 10-30 seconds). Then a longer, gentler climb to his peak at round 15 (WZ_PEAK, k = 14): his speed
// and his distractions grow evenly from round 3 to round 15 (to 5.25, and every 6 to 15 seconds);
// his hits grow one a round to 15 at round 9, then one every two rounds, without end
// (16 at round 10, 18 at round 15, 21 at round 20). Until 8.4.24 he peaked at round 8 and grew a hit
// every round.
export const WZ_PEAK = 14;                       // k: round 15
export const WZ_HITS_STEADY = 8;                 // k: round 9, after which one hit every two rounds
export const WZ_HITS_SCALE = 1.5;                // (8.4.28, Russell: he needs many more hits; half again more, rounded)
// (8.4.38, Russell, 7 December 2026: a break's cartridges give far more shots than he needs hits.) From
// round 2 on he needs twice as many: 22 in round 2, 28 in round 3, 46 in round 9, 64 in round 20. Round 1
// stays at 8, as you begin it with five shots.
export const WZ_HITS_DOUBLE = 2;
export function wzHits(k) { const n = Math.round(wzHitsBase(k) * WZ_HITS_SCALE); return k >= 1 ? n * WZ_HITS_DOUBLE : n; }
function wzHitsBase(k) {
  if (k <= CP_FIGHT_GROW) return fightHits(k);
  const at9 = fightHits(CP_FIGHT_GROW) + (WZ_HITS_STEADY - CP_FIGHT_GROW);
  if (k <= WZ_HITS_STEADY) return fightHits(CP_FIGHT_GROW) + (k - CP_FIGHT_GROW);
  return at9 + Math.floor((k - WZ_HITS_STEADY + 1) / 2);
}
const wzClimb = (k) => Math.min(1, Math.max(0, (k - CP_FIGHT_GROW) / (WZ_PEAK - CP_FIGHT_GROW)));
export function wzSpeed(k) {
  if (k <= CP_FIGHT_GROW) return fightSpeed(k);
  const s0 = fightSpeed(CP_FIGHT_GROW);
  return Math.round((s0 + (WZ_SPEED_MAX - s0) * wzClimb(k)) * 100) / 100;
}
// (8.4.12, Russell) His distractions as at first: every 20 to 40 seconds in round 1, 15 to 35, 10 to 30,
// then sooner, down to every 6 to 15 (8.4.24: reached at round 15, evenly; it was round 8).
export function wzDistract(k) {
  let r;
  if (k <= CP_FIGHT_GROW) r = CP_DISTRACT[k];
  else {
    const [a, b] = CP_DISTRACT[CP_FIGHT_GROW]; const f = wzClimb(k);
    r = [Math.round((a + (WZ_DISTRACT_MIN[0] - a) * f) * 10) / 10, Math.round((b + (WZ_DISTRACT_MIN[1] - b) * f) * 10) / 10];
  }
  return [Math.round(r[0] * WZ_DISTRACT_SCALE * 10) / 10, Math.round(r[1] * WZ_DISTRACT_SCALE * 10) / 10];
}
// The kinds for a level: never the same kind twice at once.
export function dealRides(n) {
  const deck = [...CP_KINDS];
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  return deck.slice(0, Math.min(n, deck.length));
}

// (8.3.2) A level's rides, in the order they wake: every kind once before any comes again, and never
// the same kind twice in a row.
export function levelDeck(n) {
  const out = [];
  while (out.length < n) {
    let d = dealRides(CP_KINDS.length);
    if (out.length && d[0] === out[out.length - 1]) d = [...d.slice(1), d[0]];
    out.push(...d);
  }
  return out.slice(0, n);
}

// (9.0.11, Russell, 11 December 2026: the lightning pistol had no echo at all; it must ring in the
// room as the laser does.) Its crackle had no room of its own in the rules (made by the desktop's
// pack builder, which never knew the pistol), so it was heard dry in every room: now it has the
// laser's rooms and the laser's kind of echo, in The Cursed Park, Wizard, and both in Chaos.
export function pistolEcho() {
  RULES.ROOMS[CP_CRACKLE] = [...new Set([...(RULES.ROOMS[CP_CRACKLE] || []), ...(RULES.ROOMS.laser || [])])];
  RULES.FAMILY[CP_CRACKLE] = RULES.FAMILY.laser || 'event';
}
pistolEcho();

// ------------------------------------------------------------------ the game's own sound
// The pistol's crackle, should its Pixabay recording not be there: a short burst of electric
// snaps over a fizzing hiss, brighter than any thunder.
export function crackleSound() {
  const n = Math.floor(RATE * 0.45);
  const L = new Float64Array(n); const Rr = new Float64Array(n);
  let seed = 11;
  const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
  let hp = 0; let last = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const x = noise();
    hp = 0.6 * (hp + x - last); last = x;
    const env = Math.exp(-t / 0.12) * Math.min(1, t / 0.004);
    const v = hp * 0.35 * env;
    L[i] = v; Rr[i] = v;
  }
  for (let k = 0; k < 14; k++) {
    const start = Math.floor(RATE * (0.002 + Math.pow(rand(), 1.6) * 0.32));
    const len = Math.floor(RATE * uniform(0.002, 0.008));
    const amp = uniform(0.4, 0.9) * Math.exp(-start / RATE / 0.2);
    const pan = uniform(0.6, 1.0);
    for (let j = 0; j < len && start + j < n; j++) {
      const s = noise() * amp * (1 - j / len);
      L[start + j] += s * (k % 2 ? pan : 1); Rr[start + j] += s * (k % 2 ? 1 : pan);
    }
  }
  for (let i = 0; i < n; i++) { L[i] = clamp(L[i], -1, 1) * 30000; Rr[i] = clamp(Rr[i], -1, 1) * 30000; }
  return [L, Rr];
}

// (9.1.35) The wave of magic: a deep thump, and a rush of air that opens out to both sides and dies away.
export function waveSound() {
  const n = Math.floor(RATE * 2.2);
  const L = new Float64Array(n); const R = new Float64Array(n);
  let seed = 77;
  const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
  let l1 = 0; let l2 = 0; let r1 = 0; let r2 = 0; let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const open = Math.min(1, t / 0.35); const cut = 180 + 2600 * open * Math.exp(-t / 0.7);     // the rush: bright, then darker as it goes away
    const a = 1 - Math.exp(-2 * Math.PI * cut / RATE);
    const mid = noise(); const wide = Math.min(0.9, t / 0.5);
    l1 += a * (mid * (1 - wide) + noise() * wide - l1); l2 += a * (l1 - l2);
    r1 += a * (mid * (1 - wide) + noise() * wide - r1); r2 += a * (r1 - r2);
    const env = Math.min(1, t / 0.06) * Math.exp(-t / 0.55) * Math.min(1, (n - i) / (RATE * 0.2));
    ph += 2 * Math.PI * (38 + 70 * Math.exp(-t / 0.12)) / RATE;
    const thump = Math.sin(ph) * Math.exp(-t / 0.28) * Math.min(1, t / 0.005) * 0.75;
    L[i] = l2 * 2.6 * env + thump; R[i] = r2 * 2.6 * env + thump;
  }
  let top = 0; for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(L[i]), Math.abs(R[i]));
  const k = 0.85 * 32767 / top;
  for (let i = 0; i < n; i++) { L[i] *= k; R[i] *= k; }
  return [L, R];
}

export function makeCursedSounds(audio) {
  if (!audio.has(CP_CRACKLE)) addMade(audio, CP_CRACKLE, crackleSound());
  if (!audio.has(WZ_WAVE)) addMade(audio, WZ_WAVE, waveSound());
}

const WZ_CASE_SOUNDS = [CASE_SOUND, CASE_KNOCK, CASE_CHIME, CASE_SMASH, WZ_MAGIC_HUM, WZ_MAGIC_SHIMMER];

// ------------------------------------------------------------------ the game's methods
const mixin = {
  startCursedPark() {
    this.state = STATE;
    this.resetGameState();
    this.state = STATE;
    this._syncRoom();
    this._wake(true);
    if (this.ambienceChannel) { this.ambienceChannel.stop(); this.ambienceChannel = null; }
    if (this.beatChannel) { this.beatChannel.stop(); this.beatChannel = null; }
    this._cpBegin({ chaos: false });
  },

  // A run (or, with chaos, a Chaos stage: cpChaos says how many rides).
  // (8.4.38: `ult`, Ultimate Mode's final round against the wizard: { need, speed, range }, set by
  // ultimate.js _utFinalStart; his fight with the run's own health, laser and ammo.)
  _cpBegin({ chaos, rides = 1, wz = false, ult = null }) {
    try { makeCursedSounds(this.audio); } catch (e) { /* made when the sounds are there */ }
    this.cpNames = new Map(this._cpNames());
    for (const [stem, name] of this.cpNames) if (name) this.audio.prepare(name, `cursed:${stem}`);
    for (const n of [PK_STAIRS, PK_BUCKET_FILL, PK_WAVES_LOOP, PK_RUSH, COASTER_CHAIN, ...(wz && !ult ? WZ_CASE_SOUNDS : []), ...(ult ? [CP_TWIN_LAUGH] : [])]) if (this.audio.has(n)) this.audio.prepare(n, `cursed:${n}`);
    this.playerPos = [0.0, 0.0];
    this.arenaLimit = CP_LIMIT;
    this.stride = null;
    const prev = this.cp;
    if (prev) this._cpSilence(prev);
    const bar = !chaos && !wz && !ult;     // (11.9.0) The Cursed Park itself: a health bar, no lives
    this.cp = {
      run: this.runId, chaos, level: 0, lives: bar ? 0 : WZ_LIVES + (chaos ? 0 : this._dailyTake('life')),
      bar, hp: bar ? this._lbHealth(CP_HEALTH) + this._dailyTake('health') : 0,     /* (_lbHealth, the weekly winner's reward; unchanged for everyone else) */
      shots: ult ? (this.ut ? this.ut.ammo : 0) : chaos ? this.ammo : this._lbAmmo(wz ? WZ_START_SHOTS : CP_START_SHOTS), ult,     /* (8.9.0: _lbAmmo, the weekly winner's reward; unchanged for everyone else) */
      state: wz ? WZ_STATE : STATE,
      score: 0, destroyed: 0, rides: [], carts: [], brk: null, fight: null, fights: 0, defeats: 0,
      wizard: chaos && !wz ? 'none' : 'free', wz,
      grace: 0, clock: 0, lastStepAt: -1e9, lastKill: -1e9, under: null, wait: null, inPark: false, park: null,
      lvl: null, mark: '', incant: null, speaker: null, done: false, chaosRides: rides,
    };
    this._cpLevel();
  },

  // Wizard (8.4.0), Battle's sub mode: rounds against the wizard (js/modes/wizard.js).
  startWizard() {
    this.state = WZ_STATE;
    this.resetGameState();
    this.state = WZ_STATE;
    this._syncRoom();
    this._wake(true);
    if (this.ambienceChannel) { this.ambienceChannel.stop(); this.ambienceChannel = null; }
    if (this.beatChannel) { this.beatChannel.stop(); this.beatChannel = null; }
    this._cpBegin({ chaos: false, wz: true });
  },

  _cpNames() {
    const a = this.audio;
    pistolEcho();
    const pick = (name) => {
      if (a.has(name)) return name;
      for (const s of CP_STAND_INS[name] || []) {
        if (a.has(s)) return s;
        const al = aliasRecording(a, s, `event_sfx_file_${s}`);
        if (al) return al;
      }
      return null;
    };
    return [[CP_CRACKLE, a.has(CP_CRACKLE) ? CP_CRACKLE : null], ...CP_RECORDINGS.map((n) => [n, pick(n)])];
  },

  _cpName(stem) {
    if (!this.cpNames) this.cpNames = new Map(this._cpNames());
    return this.cpNames.get(stem) || null;
  },

  // A sound of the park (in its hall's echo, as the Water Park's), from a place if given.
  // (8.3.5, Russell: at the end of a run a wave played on over Game Over) Every one-shot of the run
  // is kept, so that the run's end can stop it; only the hit itself, played straight, carries on.
  _cpPlay(name, opts = {}) {
    const cp = this.cp;
    if (cp && (cp.done || cp.stopped)) return null;     // (8.4.0) nothing of the run after its end
    const v = name && this.audio.has(name) ? this.audio.play(name, { send: PK_SEND, ...opts }) : null;
    if (v && cp && !(opts.loops < 0)) {
      if (!cp.oneShots) cp.oneShots = [];
      if (cp.oneShots.length > 48) cp.oneShots = cp.oneShots.filter((x) => x.busy);
      cp.oneShots.push(v);
    }
    return v;
  },

  // How loud a thing is from where you are: [left, right, distance], never under `floor`.
  _cpLevels(pos, gain, range = 70.0, floor = 0.12) {
    const dx = pos[0] - this.playerPos[0]; const dy = pos[1] - this.playerPos[1];
    const d = Math.hypot(dx, dy);
    const pan = d > 0 ? dx / d : 0.0;
    const v = Math.min(1.0, Math.max(floor, 1.0 - d / range) * gain);
    return [v * (1.0 - Math.max(0.0, pan)), v * (1.0 - Math.max(0.0, -pan)), d];
  },

  _cpShot(name, pos, gain = 1.0, keep = true) {
    if (!name) return null;
    const [l, r] = this._cpLevels(pos, gain);
    return this._cpPlay(name, { at: pos, volume: Math.max(l, r), keep });
  },

  // ---------------------------------------------------------------- levels
  _cpLevel() {
    const cp = this.cp;
    cp.level += 1;
    cp.brk = null;
    // (9.1.35: Wizard's battle goes on, its cartridge still there; 10.0.7: the park's too, now that there is no break)
    cp.lvl = { lost: false, missed: false, kills: 0 };
    // (9.1.35, Russell: ambience; 9.1.36: in Chaos's Wizard stages too)
    if (cp.wz && !cp.ult) this._battleSwapAmb(cp.level > 1 || cp.chaos ? WZ_AMBIENCE_FADE : 1.0, WZ_AMBIENCE);
    if (cp.wz) { this._cpFightBegin(); return; }     // (Wizard: every level is a round against him)
    if (!cp.chaos && cp.wizard === 'free' && isFightLevel(cp.level)) { this._cpFightBegin(); return; }
    // (8.3.2) The level's rides wake one after another, never more hunting at once than its share.
    // (9.1.47: in Chaos too; until then all its rides came at once.)
    const atOnce = cp.chaos ? chaosRidesFor(this.chaosCursedCount || 1) : ridesFor(cp.level);
    const total = cp.chaos ? cp.chaosRides : Math.max(atOnce, levelRidesFor(cp.level));
    cp.lvl.queue = levelDeck(total);
    cp.lvl.atOnce = atOnce; cp.lvl.total = total; cp.lvl.nextIn = 0;
    const base = uniform(0, TAU);
    const first = cp.lvl.queue.splice(0, atOnce);
    first.forEach((kind, i) => this._cpWake(kind, base + i * TAU / first.length + uniform(-0.4, 0.4)));
    // (8.3.4, Russell: as immersive as can be) The voice no longer says the level: a double tap does.
  },

  // A ride wakes and hunts you, from this bearing.
  _cpWake(kind, bearing = uniform(0, TAU), distract = false) {
    const cp = this.cp;
    // (8.4.11, Russell: in Wizard a distracting ride, waking in a far corner, was still on its way when
    // the round ended, and was gone before it ever reached you.) A distracting ride in his fights wakes
    // 26 to 34 steps away, as all rides did until 8.4.0; so do Chaos's.
    // (8.4.14, Russell: from the far corners every ride could be shot long before it came near) Every
    // ride wakes 26 to 34 steps away again, as until 8.4.0. (_cpFarCorner, 8.4.0 to 8.4.13, is kept.)
    // (Bug sweep, 6 December 2026) Near the fence, a place 26 to 34 units off was pulled back inside it,
    // and a ride could wake a step or two from you (in a corner, one in four on top of you). Another way
    // is tried until it is really that far off; else the farthest found. The first try keeps the bearing.
    let pos = null; let far = null; let farD = -1;
    for (let i = 0; i < 24 && !pos; i++) {
      const p = this._cpInside(at(this.playerPos, i === 0 ? bearing : uniform(0, TAU), uniform(...CP_SPAWN)));
      const d = dist2(p, this.playerPos);
      if (d >= CP_SPAWN[0] - 1.0) pos = p;
      else if (d > farD) { far = p; farD = d; }
    }
    pos = pos || far;
    const r = { kind, attack: kind, pos, alive: true, voice: null, t: 0, phase: 'approach', distract, frozen: false };
    if (kind === 'dive') { r.reach = CP_POOL_START; r.lap = 0; r.bounce = uniform(0, PK_BOARD_EVERY); r.attack = 'dive'; }
    this._cpAttackBegin(r);
    cp.rides.push(r);
    return r;
  },

  _cpInside(p) { const lim = CP_LIMIT - 2.0; return [clamp(p[0], -lim, lim), clamp(p[1], -lim, lim)]; },

  // (8.4.0, Russell) Where a ride wakes in the mode: the corner of the park farthest from you that no
  // ride already holds, or else a place along the far fence; so you have time to hear it and turn
  // before it reaches you. (Chaos keeps 26 to 34 steps away, any way.)
  _cpFarCorner() {
    const lim = CP_LIMIT - 2.0;
    const held = (p) => this._cpAlive().some((r) => dist2(r.pos, p) < 12.0);
    const corners = [[-lim, -lim], [lim, -lim], [lim, lim], [-lim, lim]]
      .sort((a, b) => dist2(b, this.playerPos) - dist2(a, this.playerPos));
    for (const c of corners.slice(0, 3)) if (!held(c) && dist2(c, this.playerPos) >= CP_SPAWN[0]) return [...c];
    // Along the fence on the far side from you, somewhere no ride holds.
    for (let i = 0; i < 20; i++) {
      const side = Math.abs(this.playerPos[0]) > Math.abs(this.playerPos[1])
        ? [-Math.sign(this.playerPos[0] || 1) * lim, uniform(-lim, lim)]
        : [uniform(-lim, lim), -Math.sign(this.playerPos[1] || 1) * lim];
      if (!held(side) || i === 19) return side;
    }
    return [...corners[0]];
  },

  // A ride's next attack: its own. (8.3.0 to 8.3.6 the wild curse let rides borrow one another's.)
  _cpAttackBegin(r) {
    const cp = this.cp;
    if (r.kind !== 'dive') r.attack = r.kind;
    r.t = 0;
    if (r.attack === 'slide') { r.phase = 'approach'; r.rest = r.rest || 0; }
    else if (r.attack === 'bucket') { r.phase = 'fill'; r.counted = 0; r.fill = bucketFillFor(this._cpHardness()); }
    else if (r.attack === 'wave') { r.phase = 'roll'; r.next = uniform(1.5, waveGapFor(this._cpHardness())); r.wave = null; }
    else if (r.attack === 'duck') {
      // (8.4.0) From its far corner it flies in first, then circles you.
      r.phase = dist2(r.pos, this.playerPos) > CP_DUCK_FROM + 1 ? 'flyin' : 'circle';
      r.angle = Math.atan2(r.pos[0] - this.playerPos[0], -(r.pos[1] - this.playerPos[1])); r.quack = 0;
      if (r.phase === 'circle') this._cpDuckWay(r);
    } else if (r.attack === 'coaster') {
      // (9.1.28) It comes to its distance, then circles you, climbing.
      const far = dist2(r.pos, this.playerPos);
      r.phase = Math.abs(far - CP_COASTER_FROM) > 1 ? 'flyin' : 'climb';
      r.angle = Math.atan2(r.pos[0] - this.playerPos[0], -(r.pos[1] - this.playerPos[1]));
      const [a, b] = CP_COASTER_CLIMB;
      r.climb = a + (b - a) * clamp((this._cpHardness() - 1) / (CP_SPEED_TOP - 1), 0, 1);
      if (r.phase === 'climb') this._cpDuckWay(r, CP_COASTER_FROM, CP_COASTER_TURN * r.climb);
    }
  },

  // (Bug sweep, 6 December 2026) The duck's way round you: one that stays inside the fence for all of its
  // circling, the way it is going if it can, else the other way, else the nearest way that does. (By the
  // fence its circle was pulled in against it, and a duck could fly at you from a step away.)
  // (9.1.28: the roller coaster's way too, at its own distance and for its own arc.)
  _cpDuckWay(r, from = CP_DUCK_FROM, arc = 0.4 * CP_DUCK_CIRCLE) {
    const lim = CP_LIMIT - 2.0;
    const inside = (a) => { const p = at(this.playerPos, a, from); return Math.abs(p[0]) <= lim && Math.abs(p[1]) <= lim; };
    const fits = (a, s) => inside(a) && inside(a + s * arc / 2) && inside(a + s * arc);
    for (let k = 0; k <= 126; k++) {
      const off = Math.ceil(k / 2) * 0.05 * (k % 2 ? 1 : -1);
      for (const s of [1, -1]) if (fits(r.angle + off, s)) { r.angle += off; r.spin = s; return; }
    }
    r.spin = 1;
  },

  // How hard the rides are: the level (in Chaos, by the stage, as a level three apart each time).
  // (8.3.3) In the mode, no harder than level 12. (Chaos as before.)
  _cpHardness() {
    const cp = this.cp;
    if (cp.wz) return Math.min(CP_HARD_CAP, 9 + (cp.chaos ? this.chaosWizardCount || 1 : cp.level));     // (Wizard's distractions: as at level 10, and on)
    // (8.4.10 and 8.4.11 had no limit, with the rides in the far corners; 8.4.14, Russell: with the rides
    // near again, no faster than level 15; 8.4.16, Russell: level 8; 9.1.4, Russell: level 10.)
    return cp.chaos ? 1 + 3 * Math.min(4, (this.chaosCursedCount || 1) - 1) :     /* (9.1.32: no faster than at the fifth step, when all five rides hunt) */ Math.min(cp.level, CP_SPEED_TOP);
  },
  _cpSpeed() { const cp = this.cp; return speedFor(this._cpHardness(), cp.chaos || cp.wz ? CP_SPEED_OTHER : CP_SPEED); },

  _cpAlive() { return this.cp.rides.filter((r) => r.alive); },
  // (8.3.2) Rides of this level still to wake.
  _cpToCome() { const l = this.cp.lvl; return l && l.queue ? l.queue.length : 0; },

  // The next of the level's rides wakes, a moment after one is destroyed, while fewer than its share
  // hunt you; a kind already hunting waits its turn.
  _cpNextRides(dt) {
    const cp = this.cp; const l = cp.lvl;
    if (!l || !l.queue || !l.queue.length || cp.fight) return;
    if (this._cpAlive().length >= l.atOnce) return;
    if (l.nextIn > 0) { l.nextIn -= dt; if (l.nextIn > 0) return; }
    const hunting = new Set(this._cpAlive().map((r) => r.kind));
    let i = l.queue.findIndex((k) => !hunting.has(k));
    if (i < 0) {
      // (10.0.22, Russell, 24 December 2026: "Keep the full number hunting".) More than six at once (level 31 on) means two of
      // a kind: every kind left to come hunts already, so the one with the fewest hunting wakes. Until then the count fell
      // to six after the level's first moment, and went on falling, with rides still waiting.
      if (l.atOnce <= CP_KINDS.length) return;
      const many = (k) => this._cpAlive().filter((r) => r.kind === k).length;
      i = l.queue.reduce((best, k, j) => (many(k) < many(l.queue[best]) ? j : best), 0);
    }
    const [kind] = l.queue.splice(i, 1);
    this._cpWake(kind);
    l.nextIn = this._cpAlive().length < l.atOnce && l.queue.length ? CP_NEXT_RIDE : 0;
  },

  // ---------------------------------------------------------------- the rides
  _cpUpdateRides(dt) {
    const cp = this.cp;
    const v = this._cpSpeed();
    const holding = this._cpHoldBack();
    for (const r of cp.rides) {
      if (!r.alive) continue;
      if (r.frozen) { this._cpRideSound(r, 0); continue; }
      if (holding) {     // (8.4.21) no shots: they wait, still heard (the duck quacks, the board bounces)
        // (Bug sweep, 6 December 2026) A wave already rising, or the slide's rush already begun, is a
        // sound that plays on to its end: called off, so that it cannot land unheard once you reload.
        if (r.wave) { if (r.wave.voice && r.wave.voice.busy) r.wave.voice.fadeout(150); r.wave = null; }
        if (r.attack === 'slide' && (r.phase === 'windup' || r.phase === 'rush')) {
          if (r.rush && r.rush.voice) r.rush.voice.fadeout(150);
          r.rush = null; r.rest = CP_SLIDE_REST; this._cpAttackBegin(r);
        }
        if (r.attack === 'coaster' && r.phase !== 'flyin' && r.phase !== 'climb') this._cpCoasterOff(r);     // (9.1.28: its charge called off; it climbs again)
        if (r.attack === 'bucket' && r.phase === 'dumped') this._cpAttackBegin(r);     // (8.9.13: waiting, it is heard filling, as before)
        this._cpRideSound(r, dt); continue;
      }
      r.t += dt;
      const towards = (speed, keep = 0) => {
        const d = dist2(r.pos, this.playerPos);
        if (d <= keep + 0.01) return d;
        const k = Math.min(speed * dt, d - keep) / d;
        r.pos = this._cpInside([r.pos[0] + (this.playerPos[0] - r.pos[0]) * k, r.pos[1] + (this.playerPos[1] - r.pos[1]) * k]);
        return dist2(r.pos, this.playerPos);
      };
      if (r.attack === 'slide') this._cpSlide(r, dt, v, towards);
      else if (r.attack === 'bucket') this._cpBucket(r, dt, v, towards);
      else if (r.attack === 'wave') this._cpWave(r, dt, v, towards);
      else if (r.attack === 'duck') this._cpDuck(r, dt, v);
      else if (r.attack === 'dive') this._cpPool(r, dt, v);
      else if (r.attack === 'coaster') this._cpCoaster(r, dt, v, towards);
      // (8.4.0, Russell: in the wild curse the sounds went on after Game Over) The run over, no other
      // ride may go on this frame and start its sound again.
      if (this.cp !== cp || cp.done || this.state !== cp.state) return;
      if (!r.alive) continue;
      this._cpRideSound(r, dt);
    }
  },

  // A ride's own sound, from where it is: the slide's staircase beacon, the bucket filling, the wave
  // pool's waves, a duck's quacks, the diving board's bounces. Frozen: silent.
  _cpRideSound(r, dt) {
    if (r.frozen || !r.alive) { if (r.voice) { r.voice.fadeout(200); r.voice = null; } return; }
    const trim = this.cp.chaos || !this.cp.lvl ? 1 : crowdTrim(this.cp.lvl.atOnce || 0);     // (8.4.48: by the level's rides at once)
    const loop = { slide: PK_STAIRS, bucket: PK_BUCKET_FILL, wave: PK_WAVES_LOOP, coaster: COASTER_CHAIN }[r.kind];
    if (loop && this.audio.has(loop)) {
      if ((r.rush && r.kind === 'slide') || (r.kind === 'bucket' && r.phase === 'dumped') || (r.kind === 'coaster' && (r.phase === 'quiet' || r.phase === 'charge'))) { if (r.voice) { r.voice.fadeout(120); r.voice = null; } }     // (8.9.13: the bucket silent while its dump comes down)
      else {
        if (!r.voice || !r.voice.busy) r.voice = this._cpPlay(loop, { loops: -1, volume: 0.0, fadeMs: 200 });
        let gain = 1.0;
        if (r.kind === 'bucket') gain = r.attack === 'bucket' && r.phase === 'fill' ? 0.6 + 0.4 * clamp(r.t / r.fill, 0, 1) : 0.75;
        const [l, rr] = this._cpLevels(r.pos, gain * trim);
        if (r.voice) r.voice.setVolume(l, rr, this._behind(r.pos));
      }
    }
    if (r.rush && r.rush.voice) { const [l, rr] = this._cpLevels(r.pos, 1.0, 60, 0.3); r.rush.voice.setVolume(l, rr, this._behind(r.pos)); }
    if (r.kind === 'duck') {
      r.quack -= dt;
      if (r.quack <= 0) { r.quack = CP_DUCK_QUACK * uniform(0.85, 1.15); this._cpShot(PK_QUACK, r.pos, trim, false); }
    }
    if (r.kind === 'dive') {
      r.bounce -= dt;
      if (r.bounce <= 0) { r.bounce = PK_BOARD_EVERY; this._cpShot(PK_BOARD, r.pos, trim, false); }
    }
  },

  // The slide: closes in, then rushes down its chute at where you stood.
  _cpSlide(r, dt, v, towards) {
    r.rest = Math.max(0, (r.rest || 0) - dt);
    if (r.phase === 'approach') {
      const d = towards(v, 2.0);
      if (d <= CP_SLIDE_CHARGE && r.rest <= 0) {
        r.phase = 'windup'; r.t = 0;
        r.target = [...this.playerPos];
        const voice = this.audio.has(PK_RUSH) ? this._cpPlay(PK_RUSH, { volume: 0.0, keep: true }) : null;
        r.rush = { voice };
      }
      return;
    }
    if (r.phase === 'windup') {
      if (r.t < CP_SLIDE_WINDUP) return;
      r.phase = 'rush'; r.t = Math.max(0, r.t - CP_SLIDE_WINDUP);
      const dx = r.target[0] - r.pos[0]; const dy = r.target[1] - r.pos[1];
      const d = Math.hypot(dx, dy);
      r.dir = d > 1e-6 ? [dx / d, dy / d] : [0, 0];
      r.left = d;                                                                  // (9.0.5) to where you stood ...
      r.speed = d / (CP_SLIDE_SOUND - CP_SLIDE_WINDUP);                            // ... as its sound reaches the bottom
      r.caught = false;
      return;
    }
    if (r.phase === 'rush') {
      const step = Math.min(r.left, r.speed * dt);
      r.left -= step;
      // (10.0.21, the bug hunt) Not kept inside the rides' margin while it rushes: you may stand two units beyond that
      // margin, and in a corner of the fence the slide stopped 2.83 away, out of its reach, and could never catch you.
      r.pos = [r.pos[0] + r.dir[0] * step, r.pos[1] + r.dir[1] * step];
      // (9.1.4, Russell, 14 December 2026: "if you don't move and the slide comes down again ... it hits you
      // before it hits the bottom of the chute") The rush ended when the slide had covered its distance. After
      // a rush it stands where you stood: if you had not moved, its next rush had no distance to cover, so it
      // "arrived" in its first moment and caught you 0.7 seconds into its three-second sound. Now the rush ends
      // by the clock, as its sound reaches the bottom, however near the slide stood when it began.
      if (r.t >= CP_SLIDE_SOUND - CP_SLIDE_WINDUP) {
        if (!r.caught && dist2(r.pos, this.playerPos) < CP_SLIDE_HIT) { r.caught = true; this._cpHurt(r); if (!r.alive || !this.cp) return; }
        if (r.rush && r.rush.voice) r.rush.voice.fadeout(200);
        r.rush = null;
        this._cpShot(PK_SPLASH, r.pos, 0.7, false);
        r.rest = CP_SLIDE_REST;
        this._cpAttackBegin(r);
      }
    }
  },

  // The bucket: drifts toward you as it fills; at three seconds to go it stops and counts; then dumps.
  _cpBucket(r, dt, v, towards) {
    if (r.phase === 'fill') {
      if (r.t < r.fill - CP_COUNT) towards(v * CP_BUCKET_DRIFT, 0.5);
      const due = CP_COUNT - Math.ceil(r.fill - r.t - 1e-9) + 1;
      if (due >= 1 && due <= CP_COUNT && r.counted < due) {
        r.counted = due;
        if (r.bell) { try { r.bell.fadeout(250); } catch (e) { /* gone */ } }
        r.bell = this._cpShot(PK_BUCKET_BELL, r.pos, 1.0, true);
      }
      if (r.t >= r.fill) {
        if (r.bell) { try { r.bell.fadeout(250); } catch (e) { /* gone */ } r.bell = null; }
        this._cpShot(PK_BUCKET_DUMP, r.pos, 1.0, true);
        const d = dist2(r.pos, this.playerPos);
        if (d < PK_DRENCH) this._cpHurt(r);
        // (8.9.13, Russell, 9 December 2026: "there should be a moment of silence before it refills again,
        // similar to water park mode") Its filling falls silent while the dump comes down, PK_DUMP seconds
        // as in the Water Park, and only then does it start filling again.
        if (this.cp && r.alive) { r.phase = 'dumped'; r.t = 0; }
      }
      return;
    }
    if (r.phase === 'dumped' && r.t >= PK_DUMP) this._cpAttackBegin(r);
  },

  _cpBucketCounting(r) { return r.attack === 'bucket' && r.phase === 'fill' && r.t >= r.fill - CP_COUNT; },

  // The wave pool: rolls toward you, keeping its distance, and sends its waves.
  _cpWave(r, dt, v, towards) {
    const d = towards(v * 0.5, CP_WAVE_KEEP);
    if (!r.wave) {
      r.next -= dt;
      if (r.next <= 0 && d <= CP_WAVE_REACH) {
        r.next = waveGapFor(this._cpHardness());
        const toward = d > 0 ? [(r.pos[0] - this.playerPos[0]) / d, (r.pos[1] - this.playerPos[1]) / d] : [0, -1];
        const from = [this.playerPos[0] + toward[0] * Math.min(6.0, d), this.playerPos[1] + toward[1] * Math.min(6.0, d)];
        r.wave = { t: 0, hit: false, voice: this._cpPlay(PK_WAVE, { at: from, volume: 1.0, keep: true }) };
      }
      return;
    }
    r.wave.t += dt;
    const t = r.wave.t; const cp = this.cp;
    if (!r.wave.hit && cp.lastStepAt >= cp.clock - dt - 1e-6 && t >= PK_WAVE_BREAK - CP_WAVE_HIT[0] && t <= PK_WAVE_BREAK + CP_WAVE_HIT[1]) {
      r.wave.hit = true;
      // (8.3.5, Russell) Caught: the wave is cut off, and you hear the splash and the hit.
      if (r.wave.voice && r.wave.voice.busy) r.wave.voice.fadeout(60);
      this._cpShot(PK_SPLASH, this.playerPos, 0.8, true);
      this._cpHurt(r);
      if (!this.cp || !r.alive) return;
    }
    if (t > PK_WAVE_BREAK + CP_WAVE_HIT[1]) r.wave = null;
  },

  // A duck: circles a moment, then flies straight at you.
  _cpDuck(r, dt, v) {
    if (r.phase === 'flyin') {
      const d = dist2(r.pos, this.playerPos);
      const k = Math.min(v * dt, Math.max(0, d - CP_DUCK_FROM)) / Math.max(d, 1e-6);
      r.pos = [r.pos[0] + (this.playerPos[0] - r.pos[0]) * k, r.pos[1] + (this.playerPos[1] - r.pos[1]) * k];
      if (dist2(r.pos, this.playerPos) <= CP_DUCK_FROM + 0.05) {
        r.phase = 'circle'; r.t = 0;
        r.angle = Math.atan2(r.pos[0] - this.playerPos[0], -(r.pos[1] - this.playerPos[1]));
        this._cpDuckWay(r);
      }
      return;
    }
    if (r.phase === 'circle') {
      r.angle += 0.4 * dt * (r.spin || 1);
      r.pos = this._cpInside(at(this.playerPos, r.angle, CP_DUCK_FROM));
      if (r.t >= CP_DUCK_CIRCLE) {
        r.phase = 'dive'; r.t = 0; r.from = [...r.pos];
        if (r.kind !== 'duck') this._cpShot(PK_QUACK, r.pos, 1.0, false);     // (a borrowed flight still quacks as it sets off)
      }
      return;
    }
    if (r.phase === 'dive') {
      const speed = v + 1.0;
      const d = dist2(r.pos, this.playerPos);
      const k = Math.min(speed * dt, d) / Math.max(d, 1e-6);
      r.pos = [r.pos[0] + (this.playerPos[0] - r.pos[0]) * k, r.pos[1] + (this.playerPos[1] - r.pos[1]) * k];
      if (dist2(r.pos, this.playerPos) < CP_DUCK_HIT) {
        this._cpHurt(r);
        if (!this.cp || !r.alive) return;
        r.angle = uniform(0, TAU);
        this._cpDuckWay(r);
        r.pos = this._cpInside(at(this.playerPos, r.angle, CP_DUCK_FROM));
        this._cpAttackBegin(r);
      }
    }
  },

  // (9.1.28) The roller coaster: circles you, its chain climbing; a second of quiet; then straight through the spot
  // where you stood as the clacking stopped, and out the other side.
  _cpCoaster(r, dt, v, towards) {
    if (r.phase === 'flyin') {
      const d = dist2(r.pos, this.playerPos);
      if (d > CP_COASTER_FROM) towards(v, CP_COASTER_FROM);
      else {     // (nearer than its circle, after a charge by the fence: it draws off first)
        const out = this._cpInside(at(this.playerPos, r.angle, Math.min(CP_COASTER_FROM, d + (v + 3.0) * dt)));
        if (dist2(out, r.pos) < 0.2 * v * dt) r.t = Math.max(r.t, 2.0);
        r.pos = out;
      }
      if (Math.abs(dist2(r.pos, this.playerPos) - CP_COASTER_FROM) <= 0.1 || r.t >= 8.0 || (d <= CP_COASTER_FROM && r.t >= 2.0)) {
        r.phase = 'climb'; r.t = 0;
        r.angle = Math.atan2(r.pos[0] - this.playerPos[0], -(r.pos[1] - this.playerPos[1]));
        this._cpDuckWay(r, CP_COASTER_FROM, CP_COASTER_TURN * r.climb);
      }
      return;
    }
    if (r.phase === 'climb') {
      r.angle += CP_COASTER_TURN * dt * (r.spin || 1);
      const to = this._cpInside(at(this.playerPos, r.angle, CP_COASTER_FROM));
      const d = dist2(r.pos, to); const k = d > 1e-6 ? Math.min(1, (v + 6.0) * dt / d) : 1;     // (never a jump in your ears)
      r.pos = [r.pos[0] + (to[0] - r.pos[0]) * k, r.pos[1] + (to[1] - r.pos[1]) * k];
      if (r.t >= r.climb) { r.phase = 'quiet'; r.t = 0; r.target = [...this.playerPos]; }
      return;
    }
    if (r.phase === 'quiet') {
      if (r.t < CP_COASTER_QUIET) return;
      r.phase = 'charge'; r.t -= CP_COASTER_QUIET; r.from = [...r.pos]; r.caught = false;
      const d = dist2(r.target, r.from);
      r.dir = d > 1e-6 ? [(r.target[0] - r.from[0]) / d, (r.target[1] - r.from[1]) / d] : [0, 1];
      r.speed = Math.max(d, 1.0) / CP_COASTER_ARRIVE;
      // (Straight on past the spot, to the fence at most: never along it.)
      const lim = CP_LIMIT - 2.0;
      const most = Math.min(d + CP_COASTER_PAST, straightRun(r.from, r.dir, { x0: -lim, x1: lim, y0: -lim, y1: lim }));
      r.ends = Math.max(CP_COASTER_ARRIVE, most / r.speed); r.most = most;
      const name = COASTER_CURVES[r.runs = ((r.runs || 0) + 1) % COASTER_CURVES.length];
      r.rush = { voice: this.audio.has(name) ? this._cpPlay(name, { volume: 0.0, keep: true }) : null };
      return;
    }
    // The charge.
    const run = Math.min(r.speed * r.t, r.most);
    r.pos = [r.from[0] + r.dir[0] * run, r.from[1] + r.dir[1] * run];
    if (!r.caught && dist2(r.pos, this.playerPos) < CP_COASTER_HIT) {
      r.caught = true;
      this._cpHurt(r);
      if (!this.cp || !r.alive) return;
    }
    if (r.t >= r.ends) this._cpCoasterOff(r);
  },
  // Its charge done, or called off: its rush fades, and it climbs again from where it is.
  _cpCoasterOff(r) {
    if (r.rush && r.rush.voice && r.rush.voice.busy) r.rush.voice.fadeout(400);
    r.rush = null;
    this._cpAttackBegin(r);
  },

  // The diving pool: its water spreads toward you; its edge laps at the spot nearest you.
  _cpPool(r, dt, v) {
    const cp = this.cp;
    r.reach += v * CP_POOL_RATE * dt;
    const d = dist2(r.pos, this.playerPos);
    r.lap -= dt;
    if (r.lap <= 0) {
      r.lap = CP_LAP_EVERY;
      const dir = d > 0 ? [(this.playerPos[0] - r.pos[0]) / d, (this.playerPos[1] - r.pos[1]) / d] : [0, 1];
      const edge = [r.pos[0] + dir[0] * r.reach, r.pos[1] + dir[1] * r.reach];
      const bank = PK_WADE.filter((n) => this.audio.has(n));
      if (bank.length) this._cpShot(choice(bank), edge, 0.9, false);
    }
    if (d <= r.reach && !cp.under && cp.grace <= 0) this._cpPulledUnder(r);
  },

  // Pulled under: hold your breath and find the way up, by its bell. Everything else waits.
  _cpPulledUnder(r) {
    const cp = this.cp;
    this.stride = null;
    this._cpShot(PK_SPLASH, this.playerPos, 1.0, true);
    const a = uniform(0, TAU);
    let up = at(this.playerPos, a, uniform(...CP_UP_FROM));
    if (dist2(up, r.pos) < CP_POOL_START + 6) up = at(r.pos, Math.atan2(up[0] - r.pos[0], -(up[1] - r.pos[1])), CP_POOL_START + 8 + uniform(0, 6));
    cp.under = { pool: r, breath: PK_BREATH, warned: false, beepIn: 0, up: this._cpInside(up), ping: null,
      water: this.audio.has('underwater') ? this.audio.play('underwater', { loops: -1, volume: 0.7, fadeMs: 300 }) : null };
    for (const x of cp.rides) {
      if (x.voice) { x.voice.fadeout(200); x.voice = null; }
      // (Bug sweep, 6 December 2026, as when the rides hold back) a wave rising or a rush begun is called
      // off: its sound would play out while everything waits, and it would land unheard after you surface.
      if (x.wave) { if (x.wave.voice && x.wave.voice.busy) x.wave.voice.fadeout(150); x.wave = null; }
      if (x.attack === 'coaster' && (x.phase === 'quiet' || x.phase === 'charge')) this._cpCoasterOff(x);     // (9.1.28)
      if (x.attack === 'slide' && (x.phase === 'windup' || x.phase === 'rush')) {
        if (x.rush && x.rush.voice) x.rush.voice.fadeout(150);
        x.rush = null; x.rest = CP_SLIDE_REST; this._cpAttackBegin(x);
      }
    }
    // (Bug sweep, 6 December 2026) His aura and the cartridges' beacons wait too: they stayed where
    // they were in your ears while you swam and turned. Silent under the water; back where they are
    // once you surface (_cpAura and the cartridge update start them again).
    if (cp.fight && cp.fight.aura) { cp.fight.aura.fadeout(200); cp.fight.aura = null; }
    if (cp.fight && cp.fight.twin && cp.fight.twin.aura) { cp.fight.twin.aura.fadeout(200); cp.fight.twin.aura = null; }     // (10.2.0)
    for (const c of cp.carts || []) if (c.voice) { c.voice.fadeout(200); c.voice = null; }
    // (8.5.0, Russell, 7 December 2026: in a wizard fight, pulled under by a diving pool, his chant
    // went on looping all the while you swam, and on surfacing its bolt struck where you had stood.)
    // As a pause does (_cpPaused): a spell in progress is cancelled, no bolt, and his chant falls
    // silent; once you surface, CP_RESUME_QUIET seconds before his next chant begins.
    const f = cp.fight;
    if (f && !f.down) {
      if (f.cast) {
        f.cast = null;
        if (cp.incant && cp.incant.voice) { cp.incant.voice.fadeout(120); cp.incant = null; }
        if (f.hidden > 0) f.hidden = Math.min(f.hidden, CP_VANISH);
        f.goAtBolt = false;     // (8.9.9: no bolt now, so a wizard hit early in this chant simply stays)
        if (f.twin && f.twin.chant) { f.twin.chant.fadeout(120); f.twin.chant = null; }     // (10.2.0)
      }
      f.castIn = Math.max(f.castIn, CP_RESUME_QUIET);
    }
  },

  _cpUpdateUnder(dt) {
    const cp = this.cp; const u = cp.under;
    u.breath -= dt;
    if (u.breath <= 0) { this._cpSurface(false); return; }
    if (u.breath <= PK_BREATH_WARN) {
      if (!u.warned) { u.warned = true; this._cpBellaFirst(); this.tts.speak('Low air.'); }
      u.beepIn -= dt;
      if (u.beepIn <= 0) { u.beepIn = Math.max(0.15, 1.0 * u.breath / PK_BREATH_WARN); this.audio.play('countdown_high'); }
    }
    if (this.audio.has(PK_PING)) {
      if (!u.ping || !u.ping.busy) u.ping = this.audio.play(PK_PING, { loops: -1, volume: 0.0 });
      const [l, r] = this._cpLevels(u.up, 1.0, 30.0, 0.15);
      if (u.ping) u.ping.setVolume(l, r, this._behind(u.up));
    }
    if (dist2(u.up, this.playerPos) < PK_TAKE + 0.5) this._cpSurface(true);
  },

  _cpSurface(made) {
    const cp = this.cp; const u = cp.under;
    if (u.water) u.water.fadeout(300);
    if (u.ping) u.ping.stop();
    cp.under = null;
    this._cpShot(PK_SPLASH, this.playerPos, 0.8, true);
    if (u.pool) u.pool.reach = CP_POOL_START;     // its water draws back
    cp.grace = Math.max(cp.grace, 1.0);
    if (!made) this._cpHurt(u.pool, true);
  },

  // ---------------------------------------------------------------- hits
  _cpHurt(r, force = false) {
    const cp = this.cp;
    if (!cp || cp.done) return;
    if (cp.grace > 0 && !force) return;
    cp.grace = CP_HURT_GRACE;
    this.stride = null;
    this.audio.play(CP_HURT, { keep: true });
    if (cp.lvl) cp.lvl.lost = true;
    if (cp.ult) { this._utFinalHurt(r ? 'ride' : 'bolt'); return; }     // (8.4.38: the run's health)
    if (cp.chaos) {
      this._cpBellaFirst();
      if (this._chaosHurt(CP_CHAOS_HURT, 'cursed')) return;
      // (11.5.0) In Chaos's Wizard levels he taunts you too, once Bella has said your health, as in the battle itself.
      if (cp.wz && !cp.speaker && rand() < CP_TAUNT) this._cpUltTaunt();
      return;
    }
    if (cp.bar) cp.hp = Math.max(0, cp.hp - cpHit(cp.level)); else cp.lives = Math.max(0, cp.lives - 1);
    if (!(cp.bar ? cp.hp : cp.lives)) { this._cpEnd(); return; }
    this._cpBellaFirst();
    this.tts.speak(cp.bar ? healthLeft(cp.hp) : livesLeft(cp.lives), { interrupt: true });
    // (9.0.6, Russell, 10 December 2026: "the wizard uses ride lines like keep your arms inside the ride at all
    // times. That should only be if a ride hits you ... if you fail to dodge the wizard, then the wizard should
    // use its own lines. For example, you can't dodge forever".) A ride's hit: his park taunts, the ride lines
    // among them. His own bolt (no ride): his duel taunts, as in Wizard Mode ("You cannot dodge forever.").
    if (cp.wizard === 'free' && !cp.chaos && !cp.speaker && rand() < CP_TAUNT) this._cpWizardSay('taunt', { delay: 1.2, duel: !r });
  },

  _cpEnd() {
    const cp = this.cp;
    cp.done = true;
    this.triggerGameOver();
  },

  // ---------------------------------------------------------------- the pistol
  _cpFire() {
    const cp = this.cp;
    const glass = this._wzCaseInReach();     // (9.1.35) beside a glass case and facing it: smashed, and no shot used
    if (glass) { this._wzSmash(glass); return; }
    // (9.1.32, Russell: in a break there is nothing to shoot, so the pistol is off, as Battle's laser is: a click, and
    // no shot used. So too once a Chaos level's exit is open.)
    if (cp.under || cp.inPark || cp.brk || cp.exit || (cp.lull && !this._cpAlive().length) || cp.wait || cp.shift || (cp.fight && cp.fight.starting && !(this._wzMode() && this._cpAlive().length))) { this.audio.play('empty_click'); return; }     // (10.0.8: in Wizard a ride still hunting you can be shot as he speaks)     // (9.1.48: nor in cp.wait, as he falls, or while he speaks as the curse returns)     // (8.4.2: not while he speaks before his fight)
    if (cp.shots <= 0) {
      this.audio.play('empty_click');     // (11.9.0, Russell: the click alone; the voice said "No shots." too until then)
      return;
    }
    cp.shots -= 1;
    if (cp.chaos) this.ammo = cp.shots;
    if (cp.ult && this.ut) this.ut.ammo = cp.shots;
    // (8.4.38) Ultimate's final round: Ultimate's own laser.
    const crackle = cp.ult ? (this.audio.has('laser') ? 'laser' : null) : this._cpName(CP_CRACKLE);
    if (crackle) this.audio.play(crackle, { volume: 0.9, keep: true });
    // What is in the line of fire: the nearest ride, or the wizard, within the aim.
    const targets = this._cpAlive().map((r) => ({ r, pos: r.pos }));
    const wz = cp.fight && !cp.fight.hidden && !cp.fight.down && !cp.fight.starting ? cp.fight : null;
    if (wz) targets.push({ wizard: wz, pos: wz.pos });
    // (10.2.0) The false wizard too. Should both be within the aim, the shot takes the one you face the more squarely.
    if (wz && wz.twin) {
      const wide = (q) => { const [s, h] = this._rel(q); return Math.abs(Math.atan2(s, h)); };
      if (wide(wz.twin.pos) < wide(wz.pos)) targets.pop();
      if (targets[targets.length - 1]?.wizard !== wz) targets.push({ twin: true, pos: wz.twin.pos });
    }
    let best = null; let bestD = 1e9;
    for (const tg of targets) {
      const [side, ahead] = this._rel(tg.pos);
      const d = Math.hypot(side, ahead);
      // (10.0.21, the bug hunt) A ride standing on your own spot (a slide ends its rush where you stood, so one that
      // has caught you is at no distance at all) has no direction: whichever way you faced, every shot at it missed.
      // It now counts as straight ahead. Rides only: the wizard keeps his distance.
      const onYou = !tg.wizard && d < 1.0;
      if (!onYou && (d <= 0 || ahead <= 0 || d > CP_RANGE)) continue;
      if ((onYou || Math.abs(side / d) < CP_AIM) && d < bestD) { best = tg; bestD = d; }
    }
    if (!best) { if (cp.lvl) cp.lvl.missed = true; return; }
    if (best.wizard) { this._cpWizardHit(); return; }
    if (best.twin) { this._cpTwinHit(); return; }
    this._cpDestroy(best.r);
  },

  _cpDestroy(r) {
    const cp = this.cp;
    const close = (r.attack === 'slide' && (r.phase === 'windup' || r.phase === 'rush')) || (r.attack === 'coaster' && r.phase === 'charge') || this._cpBucketCounting(r);
    r.alive = false;
    if (r.voice) { r.voice.fadeout(150); r.voice = null; }
    if (r.rush && r.rush.voice) { r.rush.voice.fadeout(150); r.rush = null; }
    if (r.bell) { try { r.bell.fadeout(200); } catch (e) { /* gone */ } r.bell = null; }
    // (10.0.21, the bug hunt) A wave already rising went on and broke beside you a second after its pool was destroyed.
    if (r.wave) { if (r.wave.voice && r.wave.voice.busy) r.wave.voice.fadeout(150); r.wave = null; }
    this._cpThunder(r.pos);
    cp.destroyed += 1;
    if (!cp.wz) cp.score += 1;     // (Wizard's score is rounds won)
    if (cp.lvl) cp.lvl.kills += 1;
    const now = cp.clock;
    const double = now - cp.lastKill <= CP_DOUBLE;
    cp.lastKill = now;
    // A destroyed ride now and then leaves shots behind.
    if (cp.wz) {
      const f = cp.fight;
      if (f && !f.bonusRolled) { f.bonusRolled = true; if (rand() < WZ_RIDE_BONUS_CHANCE) this._cpGainShots(WZ_RIDE_BONUS); }
    } else if (rand() < CP_BONUS_CHANCE) this._cpGainShots(randint(...CP_BONUS));
    if (!cp.chaos && cp.wizard === 'free') {
      if (close) this._cpFeat('close');
      else if (double) this._cpFeat('double');
    }
    if (r.distract && cp.fight) { cp.fight.distractIn = uniform(...cp.fight.distractRange); cp.fight.ride = null; }
    cp.rides = cp.rides.filter((x) => x.alive);
    if (this._wzCases()) {     // (9.1.35: between his rounds too: _wzLull; 9.1.47: in Chaos as well)
      // (9.1.38) Now and then he has a word for it; never over his own chant, which a line would stop.
      const f = cp.fight;
      if (f && !f.down && !f.starting && !f.cast && !cp.speaker && !cp.waving && rand() < WZ_RIDE_LINE) this._cpWizardSay('ride', { delay: 1.2 });
      return;
    }
    if (!cp.fight && !this._cpAlive().length && !this._cpToCome()) this._cpLevelCleared();
    else if (this._cpToCome() && cp.lvl.nextIn <= 0) cp.lvl.nextIn = CP_NEXT_RIDE;
  },

  // (8.4.1, Russell) Every lightning hit, on a ride or on the wizard, is a thunderclap heard close to
  // you, on the side of what you hit, however far away it is.
  _cpThunder(target) {
    const thunder = AB_THUNDERS.filter((s) => this.audio.has(s));
    if (!thunder.length) return;
    const d = dist2(target, this.playerPos);
    const k = d > CP_THUNDER_NEAR ? CP_THUNDER_NEAR / d : 1;
    const pos = [this.playerPos[0] + (target[0] - this.playerPos[0]) * k, this.playerPos[1] + (target[1] - this.playerPos[1]) * k];
    this._cpShot(choice(thunder), pos, 1.0, true);
  },

  _cpGainShots(n) {
    const cp = this.cp;
    cp.shots += n;
    if (cp.chaos) this.ammo = cp.shots;
    if (cp.ult && this.ut) this.ut.ammo = cp.shots;
    const charge = cp.ult ? (this.audio.has('ammo') ? 'ammo' : null) : this._cpName(CP_CHARGE);     // (8.4.38: World Survival's own pickup)
    if (charge) this.audio.play(charge, { volume: 0.8, keep: true });
  },

  // (11.9.0) What you have left, for a report: "85 health", or in Wizard "2 lives".
  _cpLeft() { const cp = this.cp; return cp.bar ? `${cp.hp} health` : `${cp.lives} ${plural(cp.lives, 'life', 'lives')}`; },

  // (11.9.0) Health given in The Cursed Park, never past a full bar. Returns how much it really was.
  _cpHeal(n) {
    const cp = this.cp;
    const got = Math.min(n, Math.max(0, CP_HEALTH - cp.hp));
    cp.hp += got;
    return got;
  },

  // A feat that catches the wizard's eye: by chance, some health (a life until 11.9.0), and his grudging word. Never with a full
  // bar, where it would give nothing: the chance is kept for when you need it.
  _cpFeat(kind) {
    const cp = this.cp;
    if (cp.chaos || cp.wz || cp.wizard !== 'free' || cp.done) return false;     // (Wizard: lives from rounds won only)
    if (cp.lvl && cp.lvl.lifeGiven) return false;     // (8.3.3) one extra life a level at most
    if (cp.featLevel && cp.level - cp.featLevel < CP_FEAT_EVERY) return false;     // (8.4.48) and none on the level after
    if (cp.hp >= CP_HEALTH) return false;
    if (rand() >= CP_FEATS[kind]) return false;
    if (cp.lvl) cp.lvl.lifeGiven = true;
    cp.featLevel = cp.level;     // (8.4.48)
    // (8.3.4, Russell) He speaks first; when his line is done, the heart and the voice.
    cp.lifeNews = this._cpHeal(CP_GIFT_HEALTH);
    this._cpWizardSay('impressed', { delay: 0.6 });
    return true;
  },

  // (8.3.2, Russell) An extra life, as The Abyss gives one: the heart, and the voice says it with
  // your lives. (11.9.0: Wizard's alone; The Cursed Park gives health, _cpGiftNews.)
  _cpExtraLife() {
    const cp = this.cp;
    cp.lives += 1;
    if (this.audio.has(AB_LIFE_SOUND)) this.audio.play(AB_LIFE_SOUND, { volume: 0.9, keep: true });
    this._cpBellaFirst();
    this.tts.speak(`Extra life, ${cp.lives} ${plural(cp.lives, 'life', 'lives')}.`, { interrupt: true });     // (10.0.21: "1 lives" was said when a ride caught you while he spoke)
  },

  // (11.9.0) Health given: the same heart, and the voice says how much, and how much you have now.
  _cpGiftNews(got) {
    const cp = this.cp;
    if (this.audio.has(AB_LIFE_SOUND)) this.audio.play(AB_LIFE_SOUND, { volume: 0.9, keep: true });
    this._cpBellaFirst();
    this.tts.speak(`${got} health. You have ${cp.hp}.`, { interrupt: true });
  },

  // Every ride of the level down: the feats of a whole level, then the break.
  _cpLevelCleared() {
    const cp = this.cp;
    if (cp.chaos) { this._cpChaosCleared(); return; }
    if (cp.wizard === 'free' && cp.lvl && cp.lvl.kills > 0) {
      if (!cp.lvl.lost && this._cpFeat('clean')) { /* one gift for the level is enough */ }
      else if (!cp.lvl.missed) this._cpFeat('nowaste');
    }
    this._cpBreak();
  },

  // ---------------------------------------------------------------- the curse cast again (10.0.7; a break until then)
  _cpBreak() {
    const cp = this.cp;
    const fightNext = (cp.wizard === 'free' && isFightLevel(cp.level + 1));
    cp.brk = { t: CP_RECAST, gone: 0, charge: fightNext ? CP_FIGHT_SHOTS : CP_RECAST_SHOTS };
    // He re-casts the curse: his incantation rises until it cracks. (8.4.1, Russell: not in Wizard.)
    if (cp.wizard === 'free') this._cpIncantation(CP_RECAST);
  },

  _cpUpdateBreak(dt) {
    const cp = this.cp; const b = cp.brk;
    b.t -= dt; b.gone += dt;
    if (b.charge && b.gone >= CP_RECAST_CHARGE) { const n = b.charge; b.charge = 0; this._cpGainShots(n); }
    this._cpLevelIncantation(dt);
    // (A word of his, as when he gives a life, is finished first: the next rides never wake under it.)
    if (b.t > 0 || (cp.speaker && b.gone < CP_RECAST_MOST)) return;
    cp.brk = null;
    if (cp.incant) { cp.incant.voice && cp.incant.voice.fadeout(300); cp.incant = null; if (cp.wizard === 'free') this._cpShot(this._cpName(CP_CRACK), this.playerPos, 0.9, true); }
    this._cpLevel();
  },

  // The incantation, rising from nothing to CP_INCANT_LEVEL over `seconds` (looped while it lasts).
  _cpIncantation(seconds, pos = null, level = CP_INCANT_LEVEL) {
    const cp = this.cp;
    const name = this._cpName(CP_INCANT);
    if (cp.incant && cp.incant.voice) cp.incant.voice.fadeout(200);
    cp.incant = { t: 0, len: seconds, pos, level, voice: name ? this.audio.play(name, { loops: -1, volume: 0.0, send: PK_SEND, fadeMs: 40, steady: true }) : null };     // (10.0.21: fadeMs, its first sample is not at nothing)
  },

  _cpLevelIncantation(dt = 1 / 30) {
    const inc = this.cp.incant;
    if (!inc || !inc.voice) return;
    inc.t += dt;
    const top = inc.level || CP_INCANT_LEVEL;
    const v = top * clamp(inc.t / inc.len, 0.05, 1);
    if (inc.pos) { const [l, r] = this._cpLevels(inc.pos, v / top * 0.9); inc.voice.setVolume(l, r, this._behind(inc.pos)); }
    else inc.voice.setVolume(v);
  },

  // ---------------------------------------------------------------- cartridges
  // (8.4.6, Russell: in later rounds of Wizard he collected fewer cartridges in a break. The break was
  // its full 25 seconds; but by then you have often been drawn toward the fence, and a cartridge placed
  // at random was pushed up against it.) A cartridge lies on the open side of you, never beyond the
  // fence; and in Wizard's breaks a little nearer, three to seven steps away.
  _cpPlaceCart(range, avoid = []) {
    const cp = this.cp;
    if (this._wzCases() && cp.shots > 0) range = CP_WZ_CART_NEAR;
    const lim = CP_LIMIT - 4.0;
    const toCentre = Math.atan2(-this.playerPos[0], this.playerPos[1]);
    const offCentre = Math.hypot(this.playerPos[0], this.playerPos[1]) > 15.0;
    let pos = null;
    for (let i = 0; i < 80 && !pos; i++) {
      const bearing = offCentre && i < 60 ? toCentre + uniform(-1.2, 1.2) : uniform(0, TAU);
      const raw = at(this.playerPos, bearing, uniform(...range));
      if (i < 70 && (Math.abs(raw[0]) > lim || Math.abs(raw[1]) > lim)) continue;     // (beyond the fence: not there)
      const p = this._cpInside(raw);
      if (dist2(p, this.playerPos) < range[0] * 0.8) continue;
      if (this._cpAlive().some((r) => dist2(r.pos, p) < 10.0)) continue;
      if (avoid.some((q) => dist2(q, p) < CP_BOLT_SAFE + 3)) continue;
      if (!apartFrom(p, cp.carts.map((c) => c.pos))) continue;     // (8.4.45: five steps apart, js/ammo-spacing.js; two until then)
      pos = p;
    }
    if (!pos) {
      // (8.4.45) Nowhere meets every wish: the place in reach farthest from any other cartridge.
      const others = cp.carts.map((c) => c.pos);
      let best = null; let bestD = -1;
      for (let i = 0; i < 24; i++) {
        const p = this._cpInside(at(this.playerPos, i / 24 * TAU, range[0]));
        const d = nearestOf(p, others);
        if (d > bestD) { bestD = d; best = p; }
      }
      pos = best;
    }
    // (8.4.38) Ultimate's final round: Ultimate's cartridges, three to six shots. (9.1.32, Russell: in Chaos too,
    // as in every level there, as the shots are the run's own.)
    // (9.1.35) In Wizard, a glass case; one in four a magic one, never two running. (9.1.47: in Chaos too.)
    if (this._wzCases()) {
      // (Nor while he says his first words, when a wave could not touch him.)
      const magic = !cp.lastMagic && !(cp.fight && cp.fight.starting) && rand() < WZ_MAGIC_CHANCE; cp.lastMagic = magic;
      cp.carts.push({ pos, shots: WZ_CASE_SHOTS, glass: true, magic, near: false, shimmer: 0.4, voice: null });
      return;
    }
    cp.carts.push({ pos, shots: cp.ult || cp.chaos ? randint(3, 6) : randint(...CP_CART_SHOTS), voice: null });
  },

  // (8.4.21) No shots at all, outside a break: the rides hold back until you reload.
  _cpHoldBack() { const cp = this.cp; return !!cp && cp.shots <= 0 && !cp.brk && !cp.under; },

  _cpUpdateCarts() {
    const cp = this.cp;
    // (8.4.21) Out of shots with the cartridge far off (placed while you still held one or two):
    // it moves to within five steps.
    if (this._cpHoldBack() && cp.carts.length === 1 && dist2(cp.carts[0].pos, this.playerPos) > CP_EMPTY_CART[1] + 1) {
      const old = cp.carts[0]; if (old.voice) old.voice.fadeout(60); cp.carts = [];     // (10.0.21: faded, not cut dead in the middle of its wave)
      // (10.0.21, the bug hunt) Never onto the spot his bolt is about to strike, as for a new one (it drew you back into the bolt).
      this._cpPlaceCart(CP_EMPTY_CART, cp.fight && cp.fight.cast ? [cp.fight.cast.target] : []);
      cp.carts[0].shots = old.shots; if (old.glass) { cp.carts[0].magic = old.magic; cp.lastMagic = old.magic; }
    }
    for (const c of cp.carts) {
      if (c.glass) { this._wzCase(c); continue; }
      const beacon = cp.ult && this.audio.has('ammo_beacon') ? 'ammo_beacon' : CP_CART;     // (8.4.38: World Survival's own beacon)
      if (!c.voice || !c.voice.busy) c.voice = this.audio.has(beacon) ? this._cpPlay(beacon, { loops: -1, volume: 0.0 }) : null;
      if (c.voice) { const [l, r] = this._cpLevels(c.pos, 0.9, 60, 0.15); c.voice.setVolume(l, r, this._behind(c.pos)); }
      if (dist2(c.pos, this.playerPos) < CP_TAKE) {
        if (c.voice) c.voice.stop();
        c.taken = true;
        cp.cartAt = cp.clock + WZ_CART_NEXT;
        this._cpGainShots(c.shots);     // (8.3.2: the voice no longer says your shots; a double tap does)
      }
    }
    cp.carts = cp.carts.filter((c) => !c.taken);
    // (9.1.35, Russell) Wizard, all through the battle: one cartridge always lies there, the next a moment after it.
    if (this._wzCases() && !(cp.fight && cp.fight.down) && !cp.carts.length && !cp.under && (cp.shots <= 0 || cp.clock >= (cp.cartAt ?? (cp.chaos ? WZ_CHAOS_CASE_FIRST : WZ_CART_NEXT)))) {
      this._cpPlaceCart(cp.shots <= 0 ? CP_EMPTY_CART : CP_WZ_CART_NEAR, cp.fight && cp.fight.cast ? [cp.fight.cast.target] : []);
      return;
    }
    // During a level or a fight: never stuck, one cartridge at a time while you hold two shots or fewer.
    if (!this._wzCases() && !cp.brk && !cp.confess && cp.shots <= CP_LOW && !cp.carts.length && !cp.under) {     // (11.3.0: World Survival's final round too, as before 10.2.0)
      const avoid = cp.fight && cp.fight.cast ? [cp.fight.cast.target] : [];
      this._cpPlaceCart(cp.shots <= 0 ? CP_EMPTY_CART : [12.0, 25.0], avoid);
    }
  },

  _cpClearCarts() {
    const cp = this.cp;
    for (const c of cp.carts) if (c.voice) c.voice.stop();
    cp.carts = [];
  },

  // ---------------------------------------------------------------- the wizard's voice
  _cpVoices() {
    if (!this.castVoices) this.castVoices = new CastVoices(this.tts && this.tts.bella ? this.tts.bella.library : null);
    return this.castVoices;
  },

  // (8.4.39) A taunt in Ultimate's final round: any of his duel taunts but the one about lives.
  _cpUltTaunt() {
    const cp = this.cp;
    const last = cp.lastLine && cp.lastLine.taunt;
    const pool = WIZARD_DUEL_LINES.taunt.map((_, i) => i + 1).filter((n) => !WIZARD_ULT_NO_TAUNT.includes(n) && n !== last);
    if (pool.length) this._cpWizardSay('taunt', { n: choice(pool), delay: 1.4 });
  },

  // One of his lines, picked at random (never the same twice running), unplaced unless `pos`.
  // (9.0.6) `duel`: one of his own duel lines (WIZARD_DUEL_LINES) even in the park, as when his bolt hits you.
  _cpWizardSay(type, { n = null, delay = 0, pos = null, duel = false } = {}) {
    const cp = this.cp;
    const asDuel = !!cp.wz || duel;
    const list = (asDuel ? WIZARD_DUEL_LINES : WIZARD_LINES)[type] || [];
    if (!list.length) return null;
    cp.lastLine = cp.lastLine || {};
    const seen = asDuel && !cp.wz ? `duel.${type}` : type;
    let k = n;
    if (!k) {
      // (9.1.38) Not a line that would be untrue just now: WIZARD_BATTLE_ONLY, and "Three seconds" when a ride kept him away longer.
      const untrue = (i) => (asDuel && ((i === WIZARD_BATTLE_ONLY[type] && !(this._wzMode() && (type !== 'taunt' || cp.smashes))) || (type === 'return' && i === 9 && cp.waited)))
        || (cp.bar && type === 'taunt' && i === WIZARD_PARK_NO_TAUNT[asDuel ? 'duel' : 'park']);
      const pool = [...list.keys()].map((i) => i + 1).filter((i) => (list.length < 2 || i !== cp.lastLine[seen]) && !untrue(i));
      // (10.0.12, Russell: "every time it says 15 minutes in my world ... there's no randomness to it".) His opening lines go
      // through all of them before one is said again, from run to run: what has been said is kept with the settings.
      if (WIZARD_OPENINGS.includes(type)) {
        const kept = { ...this.scores.settings.wizardSaid };     // (a new object: saving takes a setting whose value is still the same one for unchanged)
        // (10.0.21, the bug hunt) The Cursed Park's opening lines and the duel's are two lists: each keeps its own record
        // of what has been said (they shared the name `fight`, so one mode wiped or filled the other's).
        const keptKey = asDuel && type === 'fight' ? 'duel.fight' : seen;     // (only `fight` is in both lists; the others keep the names they are already saved under)
        const said = (Array.isArray(kept[keptKey]) ? kept[keptKey] : []).filter((i) => list[i - 1]);
        const left = pool.filter((i) => !said.includes(i));
        const last = said[said.length - 1];
        k = choice(left.length ? left : pool.filter((i) => pool.length < 2 || i !== last));
        kept[keptKey] = left.length ? [...said, k] : [k];
        this.scores.settings.wizardSaid = kept;
        this.scores.save();
      } else k = choice(pool);
    }
    cp.lastLine[seen] = k;
    const ln = asDuel ? duelLine(type, k) : wizardLine(type, k);
    // (Bug sweep, 6 December 2026) A line still playing is cut off by the new one, never left playing under
    // it, and its recording released; what was to follow it still follows.
    const old = cp.speaker;
    if (old) {
      if (old.voice && old.voice.busy) old.voice.fadeout(150);
      try { this._cpVoices().done(old.ln); } catch (e) { /* nothing held */ }
    }
    cp.speaker = { ln, delay, pos, voice: null, until: 0, started: false, waitSince: 0 };
    if (old && old.after) cp.speaker.after = old.after;
    return ln;
  },

  // Whether he is still speaking (a line waiting to start counts).
  _cpWizardTalking() { const sp = this.cp.speaker; return !!sp && (!sp.started || (sp.voice && sp.voice.busy && sp.left > 0) || sp.until > 0); },

  _cpUpdateSpeaker(dt) {
    const cp = this.cp; const sp = cp.speaker;
    if (cp.due && !(sp && sp.started) && !(this.tts && this.tts.speaking)) { const f = cp.due; cp.due = null; f(); }
    if (!sp) return;
    // (11.5.0, Russell, 29 December 2026: in "any battle with the wizard", Bella speaks, "then the wizard speaks after that".)
    // A line of his due while she speaks waits until she has finished. One under way is cut off only for your lives or your
    // health after a hit (_cpBellaFirst); what you ask her for waits for him instead (_cpAfterHim).
    // (CP_WAIT_BELLA: never held up for good by a voice that does not say it is done.)
    const bella = !!(this.tts && this.tts.speaking);
    if (!sp.started) {
      sp.delay -= dt;
      if (sp.delay > 0) return;
      if (bella && (sp.held = (sp.held || 0) + dt) < CP_WAIT_BELLA) return;
      let silent = false; try { silent = !!(this.tts && this.tts.muted && this.tts.muted()); } catch (e) { /* no */ }
      const cv = this._cpVoices();
      if (!silent && cv.has(sp.ln)) {
        const buf = cv.peek(sp.ln);
        if (!buf) {
          const now = performance.now();
          if (!sp.waitSince) sp.waitSince = now;
          if (!cv.failed(sp.ln) && now - sp.waitSince < 2500) return;
        } else {
          const name = 'cp_wizard_line';
          this.audio.entries.set(name, { dry: { frames: 0, made: true } });
          RULES.FAMILY[name] = 'speech';
          RULES.ROOMS[name] = ['hall', 'lab', 'battle', 'cathedral', 'tower'];
          this.audio.buffers.set('dry:' + name, buf);
          this.audio.buffers.delete('dull:' + name);
          sp.voice = this.audio.play(name, { volume: sp.pos ? 0.0 : 1.0, send: 0.15, keep: true });
          sp.left = (buf.duration || 4) + 0.5;     // (on the game's clock: never waits on a stuck voice)
          sp.started = true;
          return;
        }
      }
      this.tts.speak(sp.ln.text, { interrupt: true });
      sp.until = 0.6 + sp.ln.text.length * 0.065;
      sp.started = true;
      return;
    }
    if (sp.voice && sp.voice.busy && sp.pos) { const [l, r] = this._cpLevels(sp.pos, 1.0, 50, 0.4); sp.voice.setVolume(l, r, this._behind(sp.pos)); }
    if (sp.until > 0) sp.until -= dt;
    if (sp.left > 0) sp.left -= dt;
    if ((!sp.voice || !sp.voice.busy || !(sp.left > 0)) && sp.until <= 0) {
      if (sp.voice && sp.voice.busy) sp.voice.fadeout(150);
      try { this._cpVoices().done(sp.ln); } catch (e) { /* nothing held */ }
      cp.speaker = null;
      if (sp.after) sp.after();
    }
  },

  // ---------------------------------------------------------------- the wizard's fight
  _cpFightBegin() {
    const cp = this.cp;
    const k = cp.fights;
    cp.fights += 1;
    // His hits, speed and distractions: in the Cursed Park, growing over ten fights; in Wizard, round by
    // round; in its Chaos stage, by the step, his rides as in the round of that step (9.1.47).
    let need = cpFightHits(k); let speed = cpFightSpeed(k); let range = cpFightDistract(k);
    if (cp.wz && cp.chaos) {
      const c = Math.max(0, (this.chaosWizardCount || 1) - 1);
      need = Math.min(WZ_CHAOS_HITS[2], WZ_CHAOS_HITS[0] + WZ_CHAOS_HITS[1] * c);
      speed = Math.min(WZ_CHAOS_SPEED[2], WZ_CHAOS_SPEED[0] + WZ_CHAOS_SPEED[1] * c);
      range = wzDistract(c);
    } else if (cp.ult) { need = cp.ult.stages.reduce((n, s) => n + s.hits, 0); speed = cp.ult.stages[0].speed; range = cp.ult.stages[0].rides; }     // (10.2.0: stages)
    else if (cp.wz) { need = wzHits(k); speed = wzSpeed(k); range = wzDistract(k); }
    cp.fight = {
      k, hits: 0, need, speed, angle: uniform(0, TAU), pos: null, hidden: 0,
      castIn: CP_CAST_EVERY - CP_CAST_RISE, cast: null, distractRange: range, distractIn: uniform(...range), ride: null,
      aura: null, stepIn: 0.5, down: false, starting: true,
      every: CP_CAST_EVERY, rise: CP_CAST_RISE, stage: 0, till: need, twin: null, twins: false, sealed: false,
    };
    if (cp.ult) this._cpStage(0);
    if (cp.wz && cp.chaos) cp.fight.distractIn = uniform(...WZ_CHAOS_FIRST_RIDE);     // (9.1.47)
    cp.fight.angle = this._cpRingNearest(cp.fight.angle, CP_FIGHT_RADIUS);
    cp.fight.pos = this._cpInside(at(this.playerPos, cp.fight.angle, CP_FIGHT_RADIUS));
    // (8.3.4: no level said; his line alone. Wizard: his return lines from the second round.)
    this._cpWizardSay(cp.ult ? 'ultimate' : cp.wz && !cp.chaos && k > 0 ? 'return' : 'fight', { delay: 0.6 });     // (8.4.39: his own lines for World Survival's final round)
    // (9.1.35, Russell) From Wizard's second round, a ride that was still hunting you is the one he has.
    // (10.0.8, Russell, 22 December 2026: he "speaks the line first and then appears"; he appeared, then spoke, from 9.1.35.)
    if (this._wzMode() && k > 0) cp.fight.ride = this._cpAlive()[0] || null;
  },

  _cpUpdateFight(dt) {
    const cp = this.cp; const f = cp.fight;
    if (f.down) return;
    // He speaks first; then the fight is on.
    // (8.4.2, Russell) While he speaks, his aura is silent and the pistol only clicks; his aura begins,
    // and the fight with it, when his line is done.
    if (f.starting) {
      if (this._cpWizardTalking()) { if (f.aura) { f.aura.fadeout(100); f.aura = null; } return; }
      f.starting = false;     // (8.4.8 began his incantation here at once in Wizard; 8.4.9, Russell: back to three quiet seconds first)
      // (8.4.13, Russell) His line done, he appears with the shimmering spell he reappears with after a hit.
      this._cpShot(this._cpName(CP_CRACK), f.pos, 0.8, true);
      // (9.0.12, Russell, 11 December 2026: as in 8.4.8 again) and his first chant begins at once.
      // (9.1.9, Russell, 14 December 2026) One second after his opening line, not at once: CP_OPEN_QUIET.
      f.castIn = CP_OPEN_QUIET;
      this._cpTwinPlace(f);     // (10.2.0)
    }
    // (9.0.7, Russell, 10 December 2026: "if the wizard is also speaking, the wizard should stop chanting")
    // He never chants while he speaks: a chant under way when a line begins is dropped, with no bolt, as a
    // pause drops it (_cpPaused).
    // (9.0.12, Russell, 11 December 2026) His next chant begins the moment his line is done. Until now it
    // waited CP_RESUME_QUIET seconds more, and a shot in those quiet seconds sent him away, to reappear
    // somewhere else, before his chant had ever begun.
    // (9.1.38) In the Wizard battle, once a round, with a few hits to go; never over his own chant, which a line would stop.
    if (this._wzMode() && !f.nearSaid && f.need - f.hits <= WZ_NEAR && !f.cast && !cp.speaker) { f.nearSaid = true; this._cpWizardSay('near', { delay: 0.8 }); }
    const talking = this._cpWizardTalking();
    if (talking) {
      if (f.cast) {
        f.cast = null;
        if (cp.incant && cp.incant.voice) { cp.incant.voice.fadeout(120); cp.incant = null; }
        if (f.hidden > 0) f.hidden = Math.min(f.hidden, CP_VANISH);
        f.goAtBolt = false;
      }
      f.castIn = 0;
    }
    if (f.hidden > 0) {
      f.hidden -= dt;
      if (f.heldFor > 0 && !talking) f.hidden = 0;     // (9.1.44) his words done: back at once, and his chant begins from there
      // (8.4.25) A hit no longer stops his spell: while he is gone, it goes on to its bolt, and you
      // still hear his chant rising. (8.4.26, Russell) He stays gone until it has struck, and comes
      // back CP_AFTER_BOLT later, so his return and his bolt never land together.
      // (8.4.28, Russell: a fast shooter must not keep him from ever chanting) His spells keep a
      // steady clock: the countdown to the next chant runs on while he is gone, and a chant that
      // falls due then begins from where he vanished.
      if (!f.cast && !talking && f.hidden > 0) {
        f.castIn -= dt;
        if (f.castIn <= 0) {
          const rise = f.rise;
          f.cast = { t: rise, target: [...this.playerPos] };
          this._cpIncantation(rise, f.pos);
        }
      }
      if (f.cast) {
        const bolt = f.cast.t;
        if (this._cpCastTick(f, dt)) return;
        this._cpLevelIncantation(dt);
        if (!f.cast) f.hidden = Math.max(f.hidden, CP_AFTER_BOLT);
        else f.hidden = Math.max(f.hidden, bolt - dt + CP_AFTER_BOLT);
      }
      // (9.1.44, Russell: "when the wizard disappears and speaks the line, the wizard then reappears after the line is
      // spoken") In the Wizard battle he stays gone until his words are done, six seconds longer at most.
      if (f.hidden <= 0 && this._wzCases() && talking && (f.heldFor || 0) < WZ_HOLD_MAX) { f.heldFor = (f.heldFor || 0) + dt; f.hidden = 0.01; }
      if (f.hidden <= 0) {
        f.hidden = 0; f.heldFor = 0;
        const rad = CP_FIGHT_RADIUS + uniform(-3, 5);
        f.angle = this._cpRingNearest(uniform(0, TAU), rad);
        f.pos = this._cpInside(at(this.playerPos, f.angle, rad));
        // (8.4.28: the countdown is no longer reset here; it ran on while he was gone.)
        this._cpShot(this._cpName(CP_CRACK), f.pos, 0.8, true);
        this._cpTwinPlace(f);     // (10.2.0)
      }
    } else {
      // He circles you at a distance.
      // (Bug sweep, 6 December 2026) By the fence his circle was pulled in against it, and he slid past a
      // step from you, his aura swinging from one side to the other. Now he keeps his distance: where his
      // way runs into the fence he turns back, and from beyond it he heads for the nearest place inside.
      const turn = (f.speed / CP_FIGHT_RADIUS) * dt;
      if (!f.spin) f.spin = 1;
      if (!this._cpRingInside(f.angle, CP_FIGHT_RADIUS)) f.angle = this._cpRingNearest(f.angle, CP_FIGHT_RADIUS);
      else if (!this._cpRingInside(f.angle + turn * f.spin, CP_FIGHT_RADIUS)) f.spin = -f.spin;
      f.angle += turn * f.spin;
      const want = this._cpInside(at(this.playerPos, f.angle, CP_FIGHT_RADIUS));
      const d = dist2(want, f.pos);
      const k = d > 0 ? Math.min(1, (f.speed * 1.6 * dt) / d) : 1;
      f.pos = [f.pos[0] + (want[0] - f.pos[0]) * k, f.pos[1] + (want[1] - f.pos[1]) * k];
      f.stepIn -= dt;
      if (f.stepIn <= 0) {
        f.stepIn = clamp(1.8 / f.speed, 0.35, 0.8);
        const steps = CP_STEPS.map((s) => this._cpName(s)).filter(Boolean);
        if (steps.length) this._cpShot(choice(steps), f.pos, 0.55, false);
      }
      // His spell: every six seconds (8.3.2), three of them rising, then the bolt where you stood.
      if (!f.cast) {
        if (!talking) f.castIn -= dt;
        if (f.castIn <= 0 && !talking) {
          const rise = f.rise;
          f.cast = { t: rise, target: [...this.playerPos] };
          this._cpIncantation(rise, f.pos);
        }
      } else {
        if (this.cp.incant) this.cp.incant.pos = f.pos;
        if (this._cpCastTick(f, dt)) return;
        // (8.9.9, Russell) Hit before the height of this chant: his bolt has struck, so now he goes, his
        // aura stopping with a crack, and he reappears elsewhere CP_AFTER_BOLT later.
        if (!f.cast && f.goAtBolt) {
          f.goAtBolt = false;
          this._cpShot(this._cpName(CP_CRACK), f.pos, 0.9, true);
          f.hidden = CP_AFTER_BOLT;
          if (f.aura) { f.aura.fadeout(100); f.aura = null; }
        }
      }
      this._cpLevelIncantation(dt);
    }
    this._cpAura(f);
    this._cpTwin(f, dt);     // (10.2.0)
    // (10.0.11, Russell, 23 December 2026: "just have one ride every 10 seconds ... if there are way too many rides, you have to
    // dodge the bolts trying to reload shots") World Survival's final round too: one ride at a time, the next `rides` (FINAL_STAGES)
    // seconds after it is destroyed. (One more at once for every minute, up to five, from 8.4.41; it only truly grew in 10.0.3 to 10.0.10.)
    // Now and then a ride hunts you too, never more than one at a time.
    if (!f.ride || !f.ride.alive) {
      f.ride = null;
      f.distractIn -= dt;
      if (f.distractIn <= 0) { f.ride = this._cpWake(choice(cp.wz ? WZ_KINDS : CP_KINDS), uniform(0, TAU), true); f.distractIn = uniform(...f.distractRange); }
    }
  },

  // (8.4.30, Russell: paused, the wizard went on chanting, and on resuming a life was gone at once.)
  // Pausing cancels a spell in progress (no bolt) and silences his chant; on resuming you have
  // CP_RESUME_QUIET seconds before his next chant begins, six before any bolt. Any other incantation
  // (a break's, the free park's) is held with the pause and carries on after it.
  _cpPaused(on) {
    const cp = this.cp;
    if (!cp) return;
    const f = cp.fight;
    if (on) {
      if (f && !f.down && f.cast) {
        f.cast = null;
        if (cp.incant && cp.incant.voice) { cp.incant.voice.fadeout(120); cp.incant = null; }
        // (Bug sweep, 6 December 2026: gone after a hit, he waited for that bolt; with it cancelled, he
        // returns as after any hit, so the three quiet seconds end with him there to be hit.)
        if (f.hidden > 0) f.hidden = Math.min(f.hidden, CP_VANISH);
        f.goAtBolt = false;     // (8.9.9: no bolt now, so a wizard hit early in this chant simply stays)
        if (f.twin && f.twin.chant) { f.twin.chant.fadeout(120); f.twin.chant = null; }     // (10.2.0)
      }
      if (f && !f.down) f.castIn = Math.max(f.castIn, CP_RESUME_QUIET);
      if (cp.incant && cp.incant.voice && !cp.incant.voice.paused) { try { cp.incant.voice.pause(); cp.incant.held = true; } catch (e) { /* gone */ } }
    } else if (cp.incant && cp.incant.held) {
      cp.incant.held = false;
      try { cp.incant.voice.resume(); } catch (e) { /* gone */ }
    }
  },

  // His spell counting down to its bolt (from _cpUpdateFight, also while he is gone since 8.4.25).
  // True when the bolt ended the run.
  _cpCastTick(f, dt) {
    const cp = this.cp;
    f.cast.t -= dt;
    if (f.cast.t > 0) return false;
    const target = f.cast.target;
    f.cast = null;
    // (10.2.0) The spell you could not break, having shot at the false wizard, has struck: he goes too, and both appear anew.
    if (f.sealed) { f.sealed = false; if (!(f.hidden > 0)) f.goAtBolt = true; }
    f.castIn = f.every - f.rise;
    if (cp.incant && cp.incant.voice) { cp.incant.voice.fadeout(150); cp.incant = null; }
    this._cpShot(this._cpName(CP_CRACK), target, 1.0, true);
    const thunder = AB_THUNDERS.filter((s) => this.audio.has(s));
    if (thunder.length) this._cpShot(thunder[0], target, 0.8, true);
    // (10.0.21, the bug hunt) Exactly three steps away is safe, as the Help says: on a slanted facing three steps of 3.0
    // add up to 8.999999999999998, and "nearer than 9" cost a life (22 of 144 tries). A hair of tolerance.
    if (dist2(target, this.playerPos) < CP_BOLT_SAFE - 0.01) { this._cpHurt(null); if (!this.cp || this.cp.done) return true; }
    return false;
  },

  // (Bug sweep, 6 December 2026) Whether the place this far from you, this way, is inside the fence; and
  // the nearest way that is.
  _cpRingInside(a, radius) {
    const lim = CP_LIMIT - 2.0; const p = at(this.playerPos, a, radius);
    return Math.abs(p[0]) <= lim && Math.abs(p[1]) <= lim;
  },
  _cpRingNearest(a, radius) {
    for (let k = 0; k <= 126; k++) {
      const b = a + Math.ceil(k / 2) * 0.05 * (k % 2 ? 1 : -1);
      if (this._cpRingInside(b, radius)) return b;
    }
    return a;
  },

  _cpAura(f) {
    const name = this._cpName(CP_AURA);
    if (!name) return;
    if (f.hidden > 0 || f.down) { if (f.aura) { f.aura.fadeout(150); f.aura = null; } return; }
    if (!f.aura || !f.aura.busy) f.aura = this._cpPlay(name, { loops: -1, volume: 0.0, fadeMs: 200, steady: true });     // (11.5.2, Russell: clicks as he circles you; js/audio.js STEADY)
    const [l, r] = this._cpLevels(f.pos, 0.9, 60, 0.2);
    if (f.aura) f.aura.setVolume(l, r, this._behind(f.pos));
  },

  // (9.0.7, Russell, 10 December 2026: "if you hit the wizard during speech, the wizard should stop speaking
  // because the lightning bolt hit him") Struck while he speaks, or with a line about to begin, his line is
  // cut off there and then; what was to follow it still follows.
  _cpWizardHush() {
    const cp = this.cp; const sp = cp.speaker;
    if (!sp) return;
    if (sp.voice && sp.voice.busy) sp.voice.fadeout(60);
    if (sp.started && sp.until > 0) { try { this.tts.stop(); } catch (e) { /* the device's voice */ } }
    try { this._cpVoices().done(sp.ln); } catch (e) { /* nothing held */ }
    cp.speaker = null;
    if (sp.after) sp.after();
  },

  // (10.0.22, Russell, 24 December 2026: "Cut his line for Bella") What Bella has to say about your lives or your health is
  // never said over him: a line of his under way is cut off there. (One still waiting to begin keeps its place.)
  // (11.5.0, Russell, 29 December 2026: "if the wizard is speaking and the player double tapped the screen and Bella speaks the
  // report, the wizard shouldn't be cut off for that".) What she is asked for while he speaks is said once he has finished, as
  // things stand then. True if it waits. (Asked twice, it is said once.)
  _cpAfterHim(say) {
    const cp = this.cp; const sp = cp && cp.speaker;
    if (!sp || !sp.started) return false;
    cp.due = () => { if (this.cp === cp && !cp.done) say(); };
    return true;
  },
  _cpBellaFirst() { if (this.cp && this.cp.speaker && this.cp.speaker.started) this._cpWizardHush(); },

  _cpWizardHit() {
    const cp = this.cp; const f = cp.fight;
    this._cpWizardHush();     // (9.0.7)
    // (8.4.25) At the height of his incantation: the spell breaks.
    const peak = !!(f.cast && f.cast.t <= CP_PEAK) && !f.sealed;     // (10.2.0: `sealed`, see _cpTwinHit)
    // (8.9.10) Three for a first hit at the height; one after a mistake earlier in this chant (f.goAtBolt).
    // (10.2.0: in World Survival's final round never more than the stage has left.)
    const worth = Math.min(peak && !f.goAtBolt ? CP_PEAK_HITS : 1, Math.max(1, f.till - f.hits));
    f.hits += worth;
    if (peak) {
      f.cast = null;
      f.goAtBolt = false;     // (8.9.9: the spell is broken, so he vanishes now, as after any other hit at the height)
      // (8.4.29, Russell: the glass broke but the spell went on) A broken spell restarts the beat as a
      // bolt does: two quiet seconds before the next chant. (In 8.4.28 the countdown stayed at zero,
      // so a new chant began the moment he vanished.)
      f.castIn = f.every - f.rise;
      if (cp.incant && cp.incant.voice) { cp.incant.voice.fadeout(80); cp.incant = null; }
      const brk = this.audio.has(CP_SPELL_BREAK) ? CP_SPELL_BREAK : aliasRecording(this.audio, 'evt_glass_smash', 'event_sfx_file_evt_glass_smash');
      if (brk && this.audio.has(brk)) this._cpShot(brk, f.pos, 1.0, true);
    }
    if (cp.ult) this._utFinalHit(worth);     // (8.4.38: points for every hit)
    this._cpThunder(f.pos);     // (8.4.1: every hit on him a thunderclap too)
    if (f.hits >= f.need) { this._cpWizardDefeated(); return; }
    const cries = CP_CRIES.map((s) => this._cpName(s)).filter(Boolean);
    if (cries.length) this._cpShot(choice(cries), f.pos, 1.0, true);
    if (cp.ult && f.hits >= f.till) { this._cpShiftBegin(); return; }     // (10.2.0) the stage won: he tears the world down
    // (8.9.9, Russell, 9 December 2026: "the wizard is technically still there, so the aura should continue")
    // Hit while his chant is still rising, before its height, he does not vanish: he stays where he is, his
    // aura still playing, still circling, and can be hit again (a hit at the height still breaks the spell).
    // He goes only when his bolt strikes, and reappears elsewhere CP_AFTER_BOLT later (_cpUpdateFight).
    if (f.cast) { f.goAtBolt = true; return; }
    this._cpShot(this._cpName(CP_CRACK), f.pos, 0.9, true);
    f.goAtBolt = false;
    f.hidden = peak ? Math.min(CP_VANISH, f.every - f.rise - 0.25) : CP_VANISH;     // (10.2.0: always back before his next chant begins, in his quick last stand too)
    if (f.aura) { f.aura.fadeout(100); f.aura = null; }
  },

  // Every ride hunting you gone at once, and quiet: he has fallen, or tears the world down.
  _cpRidesGone() {
    const cp = this.cp;
    for (const r of cp.rides) if (r.alive) {
      r.alive = false;
      if (r.voice) { r.voice.fadeout(300); r.voice = null; }
      if (r.rush && r.rush.voice) r.rush.voice.fadeout(200);
      // (10.0.21, the bug hunt) and a wave already rising, or a bucket's bell counting, which played on after he fell
      if (r.wave) { if (r.wave.voice && r.wave.voice.busy) r.wave.voice.fadeout(150); r.wave = null; }
      if (r.bell) { try { r.bell.fadeout(200); } catch (e) { /* gone */ } r.bell = null; }
    }
    cp.rides = [];
  },

  // ---------------------------------------------------------------- World Survival's final round, stage by stage (10.2.0)
  // (Russell, 24 December 2026: "I want to make the battle more intense, cause right now all you're doing is just shooting and
  // reloading". He chose three stages: his fight as it was; then a false wizard beside him, whose chant is a little lower; then
  // his last stand, his rides sooner. (11.3.0, Russell: "get rid of the
  // two shots for extra reload when you break the wizard spell". A spell broken gave three shots from 10.2.0, which he never asked for.)
  // Between two stages the world changes, and the next is in another place, drawn at random. 11.2.0: his chant is as long in
  // every stage, and as long as in the Wizard battle: three seconds of every five.)
  _cpStage(n) {
    const cp = this.cp; const f = cp.fight; const st = cp.ult.stages[n];
    f.stage = n;
    f.till = cp.ult.stages.slice(0, n + 1).reduce((k, s) => k + s.hits, 0);
    f.speed = st.speed; f.every = st.every; f.rise = st.rise; f.twins = !!st.twin;
    f.distractRange = st.rides; f.distractIn = uniform(...st.rides);
  },

  _cpShiftBegin() {
    const cp = this.cp; const f = cp.fight;
    f.cast = null; f.goAtBolt = false; f.sealed = false;
    if (cp.incant && cp.incant.voice) cp.incant.voice.fadeout(150);
    cp.incant = null;
    this._cpShot(this._cpName(CP_CRACK), f.pos, 0.9, true);
    if (f.aura) { f.aura.fadeout(150); f.aura = null; }
    this._cpTwinGone(f);
    this._cpRidesGone(); f.ride = null;
    this._cpClearCarts();
    f.hidden = 1;     // (nothing of him to hit until he stands in the next place)
    cp.shift = { t: 0 };
    if (this.ambienceChannel) { this.ambienceChannel.fadeout(CP_SHIFT_QUIET * 1000); this.ambienceChannel = null; }
  },

  _cpShift(dt) {
    const cp = this.cp; const f = cp.fight; const sh = cp.shift;
    sh.t += dt;
    if (sh.t < CP_SHIFT_QUIET) return;
    cp.shift = null;
    this._cpStage(f.stage + 1);
    const pl = cp.place = cp.ult.places[f.stage - 1] || null;
    this.playerPos = [0.0, 0.0]; this.stride = null;     // (a new place: you stand in the middle of it, facing as you were)
    this._syncRoom();
    const amb = pl && pl.amb ? aliasRecording(this.audio, pl.amb, `event_amb_file_${pl.amb}`) : null;
    if (amb) this.ambienceChannel = this.audio.play(amb, { loops: -1, volume: pl.level, fadeMs: CP_SHIFT_FADE * 1000 });
    f.hidden = 0; f.heldFor = 0; f.starting = true;
    f.angle = uniform(0, TAU);
    f.pos = this._cpInside(at(this.playerPos, f.angle, CP_FIGHT_RADIUS));
    this._cpWizardSay(cp.ult.stages[f.stage].line, { delay: 0.5 });
  },

  // The false wizard, wherever the real one appears: as far off, but another way from you, with the same crack of magic.
  // While he is `sealed` (you shot the false one), there is none until that spell has struck.
  _cpTwinPlace(f) {
    this._cpTwinGone(f);
    if (!f.twins || f.sealed || f.down) return;
    const apart = (a) => Math.abs(Math.atan2(Math.sin(a - f.angle), Math.cos(a - f.angle)));
    let best = f.angle + Math.PI; let most = -1;
    for (let i = 0; i < 40; i++) {
      const a = f.angle + (rand() < 0.5 ? -1 : 1) * uniform(CP_TWIN_APART + 0.1, Math.PI);
      const b = this._cpRingInside(a, CP_FIGHT_RADIUS) ? a : this._cpRingNearest(a, CP_FIGHT_RADIUS);
      if (a === b) { best = a; break; }
      if (apart(b) > most) { most = apart(b); best = b; }
    }
    f.twin = { angle: best, pos: this._cpInside(at(this.playerPos, best, CP_FIGHT_RADIUS)), spin: f.spin || 1, stepIn: uniform(0.2, 0.6), aura: null, chant: null };
    this._cpShot(this._cpName(CP_CRACK), f.twin.pos, 0.8, true);
  },

  _cpTwinGone(f) {
    const tw = f && f.twin;
    if (!tw) return;
    f.twin = null;
    for (const v of [tw.aura, tw.chant]) if (v && v.busy) v.fadeout(100);
  },

  _cpTwin(f, dt) {
    const tw = f.twin;
    if (!tw) return;
    if (f.hidden > 0 || f.down) { this._cpTwinGone(f); return; }
    // He circles you as the real one does, and turns away from him rather than meet him.
    const turn = (f.speed / CP_FIGHT_RADIUS) * dt;
    const off = Math.atan2(Math.sin(tw.angle - f.angle), Math.cos(tw.angle - f.angle));
    if (Math.abs(off) < CP_TWIN_APART) tw.spin = off >= 0 ? 1 : -1;
    if (!this._cpRingInside(tw.angle, CP_FIGHT_RADIUS)) tw.angle = this._cpRingNearest(tw.angle, CP_FIGHT_RADIUS);
    else if (this._cpRingInside(tw.angle + turn * tw.spin, CP_FIGHT_RADIUS)) tw.angle += turn * tw.spin;
    else if (Math.abs(off) >= CP_TWIN_APART) tw.spin = -tw.spin;
    const want = this._cpInside(at(this.playerPos, tw.angle, CP_FIGHT_RADIUS));
    const d = dist2(want, tw.pos); const k = d > 0 ? Math.min(1, (f.speed * 1.6 * dt) / d) : 1;
    tw.pos = [tw.pos[0] + (want[0] - tw.pos[0]) * k, tw.pos[1] + (want[1] - tw.pos[1]) * k];
    tw.stepIn -= dt;
    if (tw.stepIn <= 0) {
      tw.stepIn = clamp(1.8 / f.speed, 0.35, 0.8);
      const steps = CP_STEPS.map((s) => this._cpName(s)).filter(Boolean);
      if (steps.length) this._cpShot(choice(steps), tw.pos, 0.55, false);
    }
    this._cpAura(tw);
    // His chant rises with the real one, exactly as loud for its distance; only lower.
    if (f.cast) {
      const name = this._cpName(CP_INCANT);
      if (!tw.chant && name) tw.chant = this.audio.play(name, { loops: -1, volume: 0.0, send: PK_SEND, fadeMs: 40, rate: CP_TWIN_RATE, steady: true });
      if (tw.chant) { const v = clamp((f.rise - f.cast.t) / f.rise, 0.05, 1) * 0.9; const [l, r] = this._cpLevels(tw.pos, v); tw.chant.setVolume(l, r, this._behind(tw.pos)); }
    } else if (tw.chant) { tw.chant.fadeout(150); tw.chant = null; }
  },

  // (Russell's choice, 24 December 2026: "The real spell can't be broken") You shot the false one: he laughs and is gone, and
  // the real wizard's spell, this one or the next, cannot be broken: its bolt will strike.
  _cpTwinHit() {
    const cp = this.cp; const f = cp.fight; const pos = [...f.twin.pos];
    this._cpTwinGone(f);
    f.sealed = true;
    this._cpShot(this._cpName(CP_CRACK), pos, 0.9, true);
    const laugh = aliasRecording(this.audio, CP_TWIN_LAUGH, `event_sfx_file_${CP_TWIN_LAUGH}`);
    if (laugh) this._cpShot(laugh, pos, 0.9, true);
    if (cp.lvl) cp.lvl.missed = true;
  },

  _cpWizardDefeated() {
    const cp = this.cp; const f = cp.fight;
    f.down = true;
    this._cpTwinGone(f);
    // (8.4.28, Russell: beaten mid-chant, his chant went on looping) His spell dies with him.
    f.cast = null;
    if (cp.incant && cp.incant.voice) { cp.incant.voice.fadeout(150); cp.incant = null; }
    if (f.aura) { f.aura.fadeout(400); f.aura = null; }
    const scream = this._cpName(CP_SCREAM);
    const v = scream ? this._cpShot(scream, f.pos, 1.0, true) : null;
    cp.defeats += 1;
    // (9.1.35, Russell) In Wizard the battle goes on: a ride hunting you is still hunting you.
    if (this._wzMode()) {
      cp.score += 1;
      if (WZ_ROUND_SHOTS) this._cpGainShots(WZ_ROUND_SHOTS);     // (10.0.6: ten shots for a round won; none from 9.1.43, two from 8.4.27)
      cp.fight = null;
      cp.lull = { t: WZ_RETURN, max: WZ_RIDE_WAIT };
      return;
    }
    this._cpRidesGone();
    // (8.4.38) Ultimate's final round: he is beaten, and the run ends in triumph once he has screamed.
    if (cp.ult) { this._cpClearCarts(); cp.wait = { t: 2.5, then: () => { cp.fight = null; this._utFinalWon(); } }; return; }
    // Wizard's Chaos stage (8.4.0): the round won, the exit opens.
    if (cp.wz) {
      this._cpClearCarts();
      cp.score += 1;
      cp.wait = { t: 2.5, then: () => { cp.fight = null; this._cpChaosCleared(); } };
      return;
    }
    const got = this._cpHeal(CP_PRIZE_HEALTH);     // (11.9.0; a life from 10.0.10)
    cp.shots += CP_PRIZE_SHOTS;
    this._cpClearCarts();
    cp.wait = { t: 3.0, then: () => {
      this.tts.speak(`${got ? `${got} health. You have ${cp.hp}.` : `${cp.hp} health.`} ${CP_PRIZE_SHOTS} more shots. ${cp.shots} shots.`, { interrupt: true });
      cp.fight = null;
      this._cpFreePark(CP_FREE_SECONDS);
    } };
    void v;
  },

  // A glass case's sounds (9.1.35): its hum, a magic one's with a shimmer now and then, and the bell once you are beside it
  // and facing it.
  _wzCase(c) {
    const cp = this.cp;
    const hum = c.magic && this.audio.has(WZ_MAGIC_HUM) ? WZ_MAGIC_HUM : CASE_SOUND;
    if (!c.voice || !c.voice.busy) c.voice = this.audio.has(hum) ? this._cpPlay(hum, { loops: -1, volume: 0.0, fadeMs: 200 }) : null;     // (10.0.21: brought in over a fifth of a second, as his aura is; it began in the middle of a wave)
    const [l, r, d] = this._cpLevels(c.pos, 0.8, 60, 0.15);
    if (c.voice) c.voice.setVolume(l, r, this._behind(c.pos));
    if (c.magic && cp.clock >= (c.shimmerAt || 0)) { c.shimmerAt = cp.clock + WZ_MAGIC_EVERY; if (this.audio.has(WZ_MAGIC_SHIMMER)) this._cpShot(WZ_MAGIC_SHIMMER, c.pos, 0.6, false); }
    // (9.1.36, Russell) And it knocks, as The Abyss's nearest case does: sooner and louder the nearer you are.
    if (d < CASE_KNOCK_RANGE && cp.clock >= (c.knockAt || 0) && this.audio.has(CASE_KNOCK)) {
      const close = 1 - d / CASE_KNOCK_RANGE;
      c.knockAt = cp.clock + CASE_KNOCK_EVERY[1] + (CASE_KNOCK_EVERY[0] - CASE_KNOCK_EVERY[1]) * close;
      this._cpPlay(CASE_KNOCK, { at: [...c.pos], volume: CASE_KNOCK_LEVEL[0] + (CASE_KNOCK_LEVEL[1] - CASE_KNOCK_LEVEL[0]) * close });
    }
    const off = this._wzCaseOff(c);
    if (d < CASE_REACH && off <= CASE_LINED) {
      if (!c.near) { c.near = true; if (this.audio.has(CASE_CHIME)) this._cpShot(CASE_CHIME, c.pos, 0.9, true); }
    } else if (d > CASE_REARM || off > CASE_UNLINED) c.near = false;
  },
  _wzCaseOff(c) {
    const [side, ahead] = this._rel(c.pos);
    return Math.hypot(side, ahead) < 0.5 ? 0 : Math.abs(Math.atan2(side, ahead));
  },
  _wzCaseInReach() {
    if (!this._wzCases() || this.cp.under) return null;
    return this.cp.carts.find((c) => c.glass && dist2(c.pos, this.playerPos) < CASE_REACH && this._wzCaseOff(c) <= CASE_LINED) || null;
  },

  _wzSmash(c) {
    const cp = this.cp;
    if (c.voice) { c.voice.fadeout(60); c.voice = null; }     // (10.0.21: the hum was cut dead at its loudest, a click just before the smash)
    cp.carts = cp.carts.filter((x) => x !== c);
    cp.cartAt = cp.clock + WZ_CART_NEXT;
    cp.smashes = (cp.smashes || 0) + 1;
    const smash = this.audio.has(CASE_SMASH) ? CASE_SMASH : aliasRecording(this.audio, 'evt_glass_smash', 'event_sfx_file_evt_glass_smash');
    if (smash) this._cpShot(smash, c.pos, 1.0, true);
    this._cpGainShots(c.shots);
    const lvl = cp.lvl;     // (the round it was smashed in)
    if (c.magic) this._wzWave();
    cp.noLife = (cp.noLife || 0) + 1;
    const [chance, by] = cp.chaos ? WZ_CHAOS_LIFE : [WZ_LIFE, WZ_LIFE_BY];     // (10.0.6)
    if (!lvl.lifeGiven && (rand() < chance || cp.noLife >= by)) { lvl.lifeGiven = true; cp.noLife = 0; if (cp.chaos) this._wzCaseHealth(); else this._cpExtraLife(); if (cp.speaker && !cp.speaker.started) cp.speaker.delay = 2.4; }     // (9.1.37)
  },

  // The wave of magic (9.1.35, Russell): outward from where you stand.
  // (9.1.47) In Chaos, with its one health bar, health where the Wizard battle gives a life.
  _wzCaseHealth() {
    this.towerHp = Math.round(this.towerHp + WZ_CHAOS_CASE_HEALTH);
    this._chaosLowCheck();
    if (this.audio.has(AB_LIFE_SOUND)) this.audio.play(AB_LIFE_SOUND, { volume: 0.9, keep: true });
    this._cpBellaFirst();
    this.tts.speak(`${WZ_CHAOS_CASE_HEALTH} health.`, { interrupt: true });
  },

  _wzWave() {
    const cp = this.cp; const f = cp.fight;
    if (this.audio.has(WZ_WAVE)) this._cpPlay(WZ_WAVE, { volume: 0.95, keep: true });
    if (this.audio.has(WZ_MAGIC_SHIMMER)) this._cpPlay(WZ_MAGIC_SHIMMER, { volume: 0.7, keep: true });
    cp.waving = true; for (const r of this._cpAlive()) this._cpDestroy(r); cp.waving = false;
    if (!f || f.down || f.starting) return;
    this._cpWizardHush();
    // His spell is gone, with no bolt; the beat starts again, as after a hit at its height.
    if (f.cast) { f.cast = null; if (cp.incant && cp.incant.voice) cp.incant.voice.fadeout(80); cp.incant = null; }
    f.goAtBolt = false;
    f.castIn = f.every - f.rise;
    f.hits += WZ_WAVE_HITS;
    if (f.hits >= f.need) { this._cpWizardDefeated(); return; }
    const cries = CP_CRIES.map((s) => this._cpName(s)).filter(Boolean);
    if (cries.length) this._cpShot(choice(cries), f.pos, 1.0, true);
    if (!(f.hidden > 0)) this._cpShot(this._cpName(CP_CRACK), f.pos, 0.9, true);
    f.hidden = Math.max(f.hidden, CP_VANISH);
    if (f.aura) { f.aura.fadeout(100); f.aura = null; }
    if (this._wzMode() && f.need - f.hits <= WZ_NEAR && !f.nearSaid) { f.nearSaid = true; this._cpWizardSay('near', { delay: 1.2 }); }
    else this._cpWizardSay('wave', { delay: 1.2 });     // (9.1.38)
  },

  // Wizard as Battle's sub mode: not its Chaos stage, nor World Survival's final round.
  // (11.5.0, Russell, 29 December 2026: "so you can hear Bella's voice clearly" over his lightning) Bella is louder in every fight
  // against him: the Wizard battle, Chaos's Wizard levels, World Survival's final round, and when he comes in The Cursed Park.
  _wzLoud() { const cp = this.cp; return !!cp && (!!cp.wz || !!cp.ult || !!cp.fight); },
  _wzMode() { const cp = this.cp; return !!cp && !!cp.wz && !cp.chaos && !cp.ult; },
  // (9.1.47) The Wizard battle and his Chaos levels: glass cases in place of cartridges, and what he says of them.
  _wzCases() { const cp = this.cp; return !!cp && !!cp.wz && !cp.ult; },

  // (9.1.35, Russell) Between two rounds: he is gone, for a moment. An extra life, now and then, once his scream is over;
  // a ride still hunting you first has to be destroyed, for WZ_RIDE_WAIT at most; then he is back.
  _wzLull(dt) {
    const cp = this.cp; const l = cp.lull;
    // (9.1.38, Russell) Only his scream as he goes; the crack of magic a second after it is gone.
    if (this._cpAlive().length) { l.max -= dt; l.waited = true; if (l.max > 0) return; } else { l.t -= dt; if (l.t > 0) return; }
    // (10.0.21, the bug hunt) He waits for his own words: a taunt after a ride caught you was cut off by his return line
    // ("if he speaks while he is gone, he comes back only when his words are done").
    if (cp.speaker && cp.speaker.started && this._cpWizardTalking()) return;
    cp.waited = !!l.waited;     // (a ride kept him away longer: not "Three seconds")
    cp.lull = null;
    this._cpLevel();
  },

  // ---------------------------------------------------------------- the free park
  // The curse lifts: the regular Water Park, exactly as it plays (js/modes/park.js, with `free`), its
  // air fading in; nothing can hurt you. Each attraction gives two shots and a small chance of a life
  // (one at most). (The finale went with the confession, 8.4.0.)
  _cpFreePark(seconds) {
    const cp = this.cp;
    const finale = false;
    cp.inPark = true;
    cp.park = { finale, lifeGiven: false, done: 0, incanting: false };
    const game = this;
    const free = {
      seconds,
      onDone() {
        const p = cp.park;
        p.done += 1;
        game._cpGainShots(CP_FREE_SHOTS);     // (8.3.2: the charge-up alone; the voice no longer says the shots)
        if (!p.lifeGiven && cp.hp < CP_HEALTH && rand() < CP_FREE_LIFE) { p.lifeGiven = true; game._cpGiftNews(game._cpHeal(CP_GIFT_HEALTH)); }
      },
      tick(dt) {
        const p = cp.park;
        if (!finale && cp.wizard === 'free' && !p.incanting && game.timeLeft <= CP_FREE_INCANT) { p.incanting = true; game._cpIncantation(Math.max(1, game.timeLeft), null, CP_FREE_INCANT_LEVEL); }
        if (p.incanting) game._cpLevelIncantation(dt);
        if (game.timeLeft <= 0) game._cpFreeParkEnd();
      },
      report() {
        const pk = game.pk;
        // (8.4.47, bug review: "1 second", "1 life", "1 shot"; with one life left the voice said "1 lives".)
        const text = `The curse is lifted. ${pk.won} of ${pk.count} attractions. ${timeLeftLine(game.timeLeft)} ${game._cpLeft()}, ${cp.shots} ${plural(cp.shots, 'shot')}.`;
        game._report(text);
      },
      status() { return `The Cursed Park. Free park. ${timeLeftLine(game.timeLeft)}`; },
    };
    this.state = PK_STATE;
    this._syncRoom();
    this._pkBegin({ chaos: false, park: 1 + cp.defeats, count: CP_FREE_ATTRACTIONS, free });
  },

  _cpFreeParkEnd() {
    const ride = this.pk && this.pk.ride; if (ride && ride.kind === 'coaster' && Number.isFinite(ride.face)) this._face(ride.face, true);     // (10.0.22: ended aboard the roller coaster, you keep the way you faced)
    const cp = this.cp;
    const p = cp.park;
    if (this.pk) { this._pkStopAll(); this.pk = null; }
    this.state = STATE;
    this._syncRoom();
    cp.inPark = false;
    cp.park = null;
    this.playerPos = [0.0, 0.0];
    this.arenaLimit = CP_LIMIT;
    this.stride = null;
    void p;
    // He returns, the crack of magic, and the silence falls again.
    if (cp.incant && cp.incant.voice) { cp.incant.voice.fadeout(300); cp.incant = null; }
    this._cpShot(this._cpName(CP_CRACK), this.playerPos, 0.9, true);
    // (8.3.4, Russell: the wait was too long) The next level begins the moment his line ends.
    this._cpWizardSay('return', { delay: 0.5 });
    cp.wait = { t: 30.0, then: () => this._cpLevel() };     // (only should his line never end)
    if (cp.speaker) cp.speaker.after = () => { if (this.cp === cp && cp.wait) cp.wait.t = 0; };
  },

  // ---------------------------------------------------------------- Chaos (no wizard)
  _cpChaosCleared() {
    const cp = this.cp;
    this._cpClearCarts();
    cp.exit = this._cpOpenExit();
  },

  _cpOpenExit() {
    if (this.audio.has(PK_BELL)) this._cpPlay(PK_BELL, { keep: true });
    let pos = null;
    for (let i = 0; i < 40 && !pos; i++) {
      const p = this._cpInside(at(this.playerPos, uniform(0, TAU), uniform(15, 28)));
      if (dist2(p, this.playerPos) >= 15 || i === 39) pos = p;
    }
    return { pos, voice: this._cpPlay('exit_morse', { loops: -1, volume: 0.0 }) };
  },

  _cpLevelExit() {
    const ex = this.cp.exit;
    if (!ex || !ex.voice) return 1e9;
    const [l, r, d] = this._battleLevels(ex.pos, 0.9);
    ex.voice.setVolume(l, r, this._behind(ex.pos));
    return d;
  },

  // ---------------------------------------------------------------- the frame
  updateCursed(dt) {
    const cp = this.cp;
    if (!cp || this.isPaused || cp.done || this.state !== cp.state) return;
    // (10.0.21, the bug hunt) The game is running, so nothing is held: the Help opened with a key while he cast the curse again
    // held his incantation, and leaving the Help let nothing go (only a pause and the quit question did), so the rest of it was silent.
    if (cp.incant && cp.incant.held) { cp.incant.held = false; try { cp.incant.voice.resume(); } catch (e) { /* gone */ } }
    cp.clock += dt;
    cp.grace = Math.max(0, cp.grace - dt);
    if (cp.chaos) {
      // The chaos clock (which runs on when the exit is open: chaos.js _chaosExitOpen). (Bug sweep, 6 December
      // 2026: and in the moment between the wizard's fall and his exit sounding, as the level is won; as
      // Toy Memory's hold after its last box.)
      const won = cp.wz && cp.fight && cp.fight.down && !cp.exit;
      // (9.1.22, Russell, 16 December 2026: the clock stops while a character speaks) The wizard's words in a
      // Chaos Wizard stage: he never casts while he speaks, so the chaos clock waits for him too.
      const speaking = cp.wz && !!cp.speaker && this._cpWizardTalking();
      if (!won && !speaking && this._advanceTimer(dt)) return;
      if (this.state !== cp.state || this.cp !== cp) return;
      if (cp.exit) { if (this._cpLevelExit() < 3.0) this._cpLeaveByExit(); return; }
    }
    this._cpUpdateSpeaker(dt);
    if (this.cp !== cp) return;
    // (8.3.4) A gift's news, once the wizard has had his word.
    if (cp.lifeNews && !cp.speaker) { const got = cp.lifeNews; cp.lifeNews = 0; this._cpGiftNews(got); }
    if (cp.wait) { cp.wait.t -= dt; if (cp.wait.t <= 0) { const f = cp.wait.then; cp.wait = null; f(); } return; }
    // (10.2.0) World Survival's final round: the shots of a spell you broke, and the way from one stage to the next.
    if (cp.shift) { this._cpShift(dt); return; }
    if (cp.under) { this._cpUpdateUnder(dt); return; }
    if (cp.brk) { this._cpUpdateCarts(); this._cpUpdateBreak(dt); return; }
    if (cp.fight) { this._cpUpdateFight(dt); if (this.cp !== cp || cp.done) return; }
    if (cp.lull) this._wzLull(dt);     // (9.1.35)
    this._cpUpdateRides(dt);
    if (this.cp !== cp || cp.done || this.state !== cp.state) return;
    this._cpNextRides(dt);
    this._cpUpdateCarts();
  },

  _cpLeaveByExit() {
    const cp = this.cp;
    if (cp.exit && cp.exit.voice) cp.exit.voice.stop();
    cp.exit = null;
    cp.done = true;
    this.nextLevel();
  },

  // A step: the fence stops you, buzzing; under the water, a swimming stroke.
  _cpWalk(g) {
    const cp = this.cp;
    const f = this.playerFacing = this._forward();
    const dir = g === 'up' ? f : [-f[0], -f[1]];
    if (cp.under) {
      const to = this._cpInside([this.playerPos[0] + dir[0] * CP_STEP, this.playerPos[1] + dir[1] * CP_STEP]);
      this.playerPos = to;
      const bank = PK_STROKES.filter((n) => this.audio.has(n));
      if (bank.length) this.audio.play(choice(bank));
      return;
    }
    if (!this._walkArena(dir, CP_STEP, CP_LIMIT)) { this.stride = null; return; }
    cp.lastStepAt = cp.clock;
    if (cp.exit && this._cpLevelExit() < 3.0) this._cpLeaveByExit();
  },

  _cpReport() {
    const cp = this.cp;
    if (this._cpAfterHim(() => this._cpReport())) return;
    const f = cp.fight;
    const toGo = f ? Math.max(0, f.need - f.hits) : 0;
    if (cp.ult) {
      // (8.4.38) Ultimate's final round.
      const u = this.ut || { hp: 0, points: 0 };
      this._report(!f || f.down ? 'The wizard is defeated.' : `The wizard. Stage ${f.stage + 1}. ${toGo} ${plural(toGo, 'hit')} to go. ${u.hp} health. ${cp.shots} ${plural(cp.shots, 'shot')}. ${u.points} ${plural(u.points, 'point')}.`);
      return;
    }
    if (cp.wz && cp.chaos) {
      this._report(cp.exit || !f || f.down ? 'The wizard is down.' : `${toGo} ${plural(toGo, 'hit')} to go.`, true);
      return;
    }
    if (cp.wz) {
      let text = `Round ${cp.level}.`;
      if (f && !f.down) text += ` ${toGo} ${plural(toGo, 'hit')} to go.`;
      text += ` ${cp.lives} ${plural(cp.lives, 'life', 'lives')}. ${cp.shots} ${plural(cp.shots, 'shot')}. ${cp.score} ${plural(cp.score, 'round')} won.`;
      this._report(text);
      return;
    }
    if (cp.chaos) {
      const left = this._cpAlive().length;
      const more = this._cpToCome();     // (9.1.47: they come one after another)
      this._report(cp.exit ? 'All rides down.' : `${left} ${plural(left, 'ride')} hunting.${more ? ` ${more} to come.` : ''}`, true);
      return;
    }
    let text = `Level ${cp.level}.`;
    if (cp.brk) text += ' All rides down.';     // (10.0.7)
    else if (cp.fight) text += ' The wizard.';
    else { const left = this._cpAlive().length; const more = this._cpToCome(); text += ` ${left} ${plural(left, 'ride')} hunting.`; if (more) text += ` ${more} to come.`; }
    text += ` ${this._cpLeft()}. ${cp.shots} ${plural(cp.shots, 'shot')}. Score ${cp.score}.`;
    this._report(text);
  },

  _cpSilence(cp) {
    for (const r of cp.rides) { if (r.voice) r.voice.stop(); if (r.rush && r.rush.voice) r.rush.voice.stop(); if (r.bell) { try { r.bell.stop(); } catch (e) { /* gone */ } } }
    for (const c of cp.carts) if (c.voice) c.voice.stop();
    if (cp.incant && cp.incant.voice) cp.incant.voice.stop();
    if (cp.fight && cp.fight.aura) cp.fight.aura.stop();
    if (cp.fight && cp.fight.twin) for (const v of [cp.fight.twin.aura, cp.fight.twin.chant]) if (v) v.stop();     // (10.2.0)
    if (cp.speaker && cp.speaker.voice) cp.speaker.voice.stop();
    if (cp.under) { if (cp.under.water) cp.under.water.stop(); if (cp.under.ping) cp.under.ping.stop(); }
    if (cp.exit && cp.exit.voice) cp.exit.voice.stop();
    for (const v of cp.oneShots || []) if (v.busy) v.stop();
    cp.oneShots = [];
  },

  _cpStopAll() {
    const cp = this.cp;
    if (!cp) return;
    this._cpSilence(cp);
    cp.stopped = true;
    for (const stem of [...this.cpNames ? this.cpNames.keys() : [], ...CP_RECORDINGS, PK_STAIRS, PK_BUCKET_FILL, PK_WAVES_LOOP, PK_RUSH, COASTER_CHAIN, ...WZ_CASE_SOUNDS, CP_TWIN_LAUGH]) this.audio.pins.delete(`cursed:${stem}`);     // (10.0.21: every stem _cpBegin pinned, the pistol's crackle too)
  },
};

// ------------------------------------------------------------------ help
const HELP_SECTIONS = [
  ['The Cursed Park', [
    { title: 'The Cursed Park', sound: null, desc: 'The Cursed Park is the Water Park\'s dark twin, under Dark Modes on the main menu. A wizard has cursed the park. The music, the splashing and the children are gone: there is only silence, and the rides have come alive to hunt you, each attacking the way it works in the Water Park. You carry a pistol that shoots lightning. One hit destroys a ride, with a clap of thunder. There is no clock: you have one health bar, which starts at 100 and never goes above it, and every hit takes some of it. A hit takes 20 on levels one to five, and two more each time you have got past the wizard, until from level twenty-six on it takes 30, the most it ever does. After a hit the voice says how much health you have left. The park is endless, in levels, with more rides hunting you at once and faster in every level. A ride that is not hunting you makes no sound at all, so everything you hear is after you. A fence runs all around the park, and buzzes if you walk into it. You turn and walk as in every walking mode (see General Turning). Double tap for the level, the rides still hunting, your health, your shots, your score and the way you are facing.' },
    { title: 'The Cursed Park The Lightning Pistol', sound: null, desc: 'Turn until a ride is centred, and fire with a two-finger tap or Space. A shot takes the nearest ride within about 50 degrees either side of straight ahead, however far away it is. A hit is the pistol\'s crackle, then a thunderclap close by, on the side of the ride, however far away it is: it is destroyed and never comes back. A miss is the crackle alone, and the shot is gone. You begin with five shots, and there is no limit to how many you can hold. Shots come in lightning cartridges, found by the game\'s usual cartridge beacon, each holding one or two shots: walk onto one to take it, and an electric charge-up tells you the shots are yours; the voice does not say how many you have, so double tap when you want to know. A destroyed ride sometimes leaves shots behind too. With no shots, the pistol clicks.' },
    { title: 'The Cursed Park The Rides', sound: null, desc: 'The water slide is heard by its staircase beacon. It closes in, then rushes at you down its chute, straight at the spot where you stood when its rush began, and it gets there just as its sound reaches the bottom and splashes, about three seconds later. Step aside before the splash: one step to either side is enough. Or shoot it first. The tipping bucket drifts toward you as it fills, louder as it fills. When it is nearly full it stops, and its bell counts down, three bells one second apart, and then it dumps: be well clear of it by then. On the first levels it fills slowly, about half as fast as in the Water Park. The wave pool rolls toward you and sends its waves: you hear each one rise, and then break. Stand still as it breaks, and it washes past; take a step just as it breaks, and it knocks you down. A duck circles you a moment, quacking, then flies straight at you: shoot it before it arrives. The diving pool cannot move, so its water spreads out toward you instead: you hear someone bouncing on its diving board at its centre, and the water lapping at its edge, the edge drawing closer. If it reaches you, you are pulled under. Hold your breath, listen for the bell, and swim up to it before your breath runs out, or it takes health as any hit does. Shoot the pool\'s centre, its diving board, to destroy it. The roller coaster circles you about six steps away, its chain clacking as it climbs. Then the clacking stops. One second later the train rushes straight through the spot where you stood when it stopped, and out the other side, its rush at its loudest as it gets there. So the moment the clacking stops, walk two steps aside: one is not enough. Or shoot it while it climbs.' },
    { title: 'The Cursed Park Levels', sound: null, desc: 'Level one has four rides to destroy, and every third level brings one more, with no limit. They do not all come at once: they wake one after another, the next a moment after you destroy one, each somewhere around you, about ten steps away. Which ride comes next is down to chance, but every kind comes once before any comes again, and never the same kind twice in a row. There are six kinds, so once more than six hunt you at once, two of a kind can hunt you together. One ride hunts you at a time until you beat the wizard on level five, and every time you beat him one more hunts you at once, with no limit: two from level six, three from level eleven, four from level sixteen, five from level twenty-one, six from level twenty-six. From level twenty-six, so that so many at once never grow too loud, the whole park plays a little quieter, and each ride\'s own sound is quieter the more of them hunt you; their warnings, the slide\'s rush, the roller coaster\'s rush, the bucket\'s bells and a wave breaking, are as loud as ever. The voice does not say when a new level begins, so that nothing breaks the silence: a double tap tells you the level, how many rides are hunting and how many are still to come. The rides grow faster every level until level ten, when they are still a little slower than a walk, and keep that speed from then on. The bucket\'s filling and the waves stop tightening at level ten too. There is no break between levels. When every ride of a level is down, the wizard casts the curse again: his incantation rises for about five seconds, and in that time your pistol charges by itself, with the electric charge-up: four shots, or ten before the wizard\'s fight. While he casts there is nothing to shoot, so the pistol only clicks, and no shot is used. Then the crack of magic comes, and the next rides wake. There is no war horn. During a level, a cartridge appears only when you hold two shots or fewer, one at a time, somewhere you can reach away from the rides, so you are never left with nothing. And when you have no shots at all, the rides hold back: they stay where they are, and you still hear them, but none of them comes nearer or attacks until you take a cartridge, which is then never more than five steps away. The moment you reload, the hunt goes on.' },
    { title: 'The Cursed Park The Wizard', sound: null, desc: 'The wizard who cast the curse is always watching, and he is impressed by good play, despite himself. When something you do catches his eye, he may give you 10 health: he has a word or two of his own, and when he has finished you hear the heart, and the voice says what you gained and what you have, such as 10 health. You have 75. It is very rare, and never more than once in two levels, and never while your health is full: a level with no hit taken, a level with no shot wasted, a close call such as striking the slide or the roller coaster in mid rush or the bucket during its countdown, or two rides destroyed within a few seconds of each other. Whether he gives it is down to chance. After every level he casts the curse again: you hear his incantation, quiet at first, rising for about five seconds, and when the crack of magic comes, the next rides wake. Every fifth level he deals with you himself. First he has his say, and while he speaks the pistol only clicks; when he has finished, he appears with a shimmer of magic and his magical aura begins, and one second later his first chant begins; and from then on it marks where he is at all times: aim at it. He circles you, and every five seconds, on a steady beat that hitting him does not delay, his incantation rises for three seconds after two quiet seconds, and a bolt strikes the spot where you stood when it began: be at least three steps away by then. If a chant falls due while he has vanished after a hit, it begins from where he vanished. The height of his incantation is the moment to strike. A hit in the last second of his incantation, when it is at its loudest, breaks the spell: you hear it shatter, and no bolt comes that time. If it is your first hit of that chant, it counts as three hits. A hit earlier in his chant is a mistake: it counts as one, but it does not stop his spell, so you must still get clear. He does not vanish then, but stays where he is, his aura still playing, so you can hit him again; after a mistake every hit counts as one, and one at the height still breaks the spell. When his bolt strikes, his aura stops and he vanishes with a crack, and he appears somewhere else a second later. A hit between his chants counts as one. So the best way to fight him is to hear the incantation begin, walk your three steps away, turn to his aura, and fire as the chant peaks. He never chants while he speaks: a chant under way when he starts a line is dropped, with no bolt, and the next begins the moment his line is done, so he cannot be chased away before it starts. Hit him while he is speaking and the blow cuts his line short. Each hit is a thunderclap close by, and makes him cry out. A hit between his chants, or one that breaks his spell, also makes him vanish with a crack and appear somewhere else, so find him again. Now and then a ride hunts you too, to distract you. He throws them as often as in the Wizard battle. Before his fight your pistol charges by itself with ten shots. Beat him and you get 50 health, though never past 100, and five more shots, and the curse lifts for 145 seconds, nearly two and a half minutes: the Water Park comes alive around you, with all six of its attractions, one of each kind, as they always are, though nothing can hurt you: a mistake, such as being caught under the tipping bucket, only brings the whistle, and no time is lost. For its last fifteen seconds you hear his incantation rising over the attractions, louder than between levels. Each attraction you complete gives two shots, with the charge-up, and now and then 10 health. Then the curse returns, and so does he, every fifth level for as long as you last: stronger each time, without end: ten hits at level five, then fourteen, eighteen, twenty, twenty four, and twenty eight at level thirty, and from then on four more every time, thirty two at level thirty five, thirty six at level forty. He circles you faster each time until level thirty, and throws his rides sooner each time until level eighty. His chant keeps the same timing however strong he grows, so a bolt can always be dodged.' },
    { title: 'The Cursed Park Score', sound: null, desc: 'Your score is the rides you destroy, and The Cursed Park has its own high score board. When your health is gone, the run is over.' },
    { title: 'The Cursed Park in Chaos Mode', sound: null, desc: 'Chaos Mode has Cursed Park stages too, which you know by the silence and the rides coming at you. There is no wizard there. Its rides come one after another, as in the mode: three in all in the first two minutes of a run, and one more for every two minutes played, up to seven. One hunts you at a time at first, and from six minutes played two hunt you together, from twelve three. Each hit costs 25 health. The chaos clock runs, and only time credits put time on it. Your lightning shots are the run\'s own shots, the same supply as on every other level (see Chaos Supplies), and a cartridge holds three to six; otherwise cartridges work as in the mode: with no shots at all, the rides hold back until you take one, though the chaos clock keeps running. When the last ride is down, the bell rings, the exit sounds, and the chaos clock keeps running until you reach it. Double tap for the rides hunting you and how many are still to come, then your health, the clock and the points.' },
  ]],
];

const HELP_DEMOS = [
  ['Demos, The Cursed Park', [
    { title: 'The Cursed Park Demos', sound: null, desc: 'The sounds of The Cursed Park.' },
    { title: 'Lightning Pistol', sound: CP_CRACKLE, desc: 'The pistol\'s crackle: a shot fired.' },
    { title: 'A Ride Destroyed', sound: AB_THUNDERS[0], desc: 'A thunderclap: your lightning hit, and the ride is gone.' },
    { title: 'Lightning Cartridge', sound: CP_CART, desc: 'The cartridge beacon: walk onto it for one or two shots.' },
    { title: 'Charge Up', sound: CP_CHARGE, desc: 'Lightning shots gained.' },
    { title: 'The Roller Coaster Climbing', sound: COASTER_CHAIN, desc: 'The roller coaster circling you, its chain clacking. When it stops, step two steps aside.' },
    { title: 'The Roller Coaster Charging', sound: COASTER_CURVES[0], desc: 'The roller coaster rushing through the spot where you stood.' },
    { title: 'The Slide Rushing', sound: PK_RUSH, desc: 'The water slide rushing at you: step aside.' },
    { title: 'The Bucket\'s Count', sound: PK_BUCKET_BELL, desc: 'The bucket\'s bell, counting three, two, one before it dumps.' },
    { title: 'A Wave Breaking', sound: PK_WAVE, desc: 'A wave rising and breaking: stand still as it breaks.' },
    { title: 'A Duck', sound: PK_QUACK, desc: 'A duck flying at you.' },
    { title: 'The Diving Board', sound: PK_BOARD, desc: 'The diving pool\'s centre: aim here.' },
    { title: 'A Hit', sound: CP_HURT, desc: 'A ride caught you.' },
    { title: 'The Wizard\'s Incantation', sound: CP_INCANT, desc: 'The wizard re-casting the curse after a level, and rising before each of his bolts.' },
    { title: 'A Crack of Magic', sound: CP_CRACK, desc: 'His bolt striking, and the wizard vanishing or coming back.' },
    { title: 'The Wizard\'s Aura', sound: CP_AURA, desc: 'The wizard himself, where he stands in his fight: aim at it.' },
    { title: 'The Wizard\'s Steps', sound: CP_STEPS[0], desc: 'His footsteps as he circles you.' },
    { title: 'The Wizard Hit', sound: CP_CRIES[0], desc: 'Your lightning hit him: his cry, then he vanishes.' },
    { title: 'The Wizard Defeated', sound: CP_SCREAM, desc: 'His scream at the last hit.' },
  ]],
];

// ------------------------------------------------------------------ the mode
function reset(game) {
  if (game.cp) game._cpStopAll();
  game.cp = null;
}

export function cpInput(game, g) {
  const cp = game.cp;
  if (!cp) return;
  if (g === 'clock') {
    if (game._cpAfterHim(() => cpInput(game, 'clock'))) return;
    if (cp.chaos) { game.tts.speak(timeLeftLine(game.timeLeft), { interrupt: true }); return; }
    if (cp.ult && game.ut) { game.tts.speak(healthLeft(game.ut.hp), { interrupt: true }); return; }     // (10.0.22: the final round has the run's health, not lives)
    game.tts.speak(`No clock here. ${game._cpLeft()}.`, { interrupt: true });
    return;
  }
  if (g === 'enter') { game._cpReport(); return; }
  if (g === 'space') { game._cpFire(); return; }
  if (g === 'left' || g === 'right') { game._turnQuick(g === 'right' ? 1 : -1); return; }
  if (g === 'up' || g === 'down') game._cpWalk(g);
}

export default {
  menu: [{ key: 'cursed', label: 'The Cursed Park', select: (game) => game.startCursedPark() }],
  statKey: 'cursed',
  playStates: [STATE],
  mixin,
  init(game) { game.cp = null; },
  makeSounds(game) { makeCursedSounds(game.audio); },     // (10.0.21: for the Help's demos before any run; game.js _playHelpItem)
  reset,
  update(game, dt) { game.updateCursed(dt); },
  input: cpInput,
  stopAll(game) { if (game.cp) game._cpStopAll(); },
  paused(game, on) { game._cpPaused(on); },     // (8.4.30)
  // (9.1.48) The quit question and the Help, on a keyboard, do as a pause does: his spell is cancelled and his chant silenced.
  // (It went on, and the bolt struck just after you came back.) What was held carries on once the game does.
  hold(game, on) { if (on || !game.isPaused) game._cpPaused(on); },
  interrupted(game) { game._cpPaused(true); },
  // (The free park and the finale are the Water Park's own state: the run is still this mode's.)
  ownsRun(game) { return !!(game.cp && game.cp.inPark && !game.cp.chaos); },
  finish(game) {
    const cp = game.cp;
    const n = cp ? cp.score : 0;
    return { key: BOARD, score: n, message: `Game Over. You destroyed ${cp ? cp.destroyed : 0} ${plural(cp ? cp.destroyed : 0, 'ride')} and reached level ${cp ? cp.level : 0}. Score ${n}. ` };
  },
  room() { return PK_ROOM; },
  turns(game) { return game.state === STATE; },
  blockStride(game) { return !!(game.cp && (game.cp.wait || game.cp.done)); },
  surroundings(game, pos) { return game._arenaSurroundings(pos); },
  strideSig(game) { const cp = game.cp; return cp ? `${cp.level}|${!!cp.brk}|${!!cp.under}|${!!cp.fight}` : ''; },
  status(game) {
    const cp = game.cp;
    if (!cp) return 'The Cursed Park.';
    if (cp.inPark && game.pk && game.pk.free) return game.pk.free.status.call(game);
    return `The Cursed Park. Level ${cp.level}. ${cp.hp} health. ${cp.shots} ${plural(cp.shots, 'shot')}. Score ${cp.score}.`;     // (8.4.47: "1 life", "1 shot")
  },
  boards: [{ key: BOARD, label: 'The Cursed Park', fmt: (v) => `${v} ${v === 1 ? 'ride' : 'rides'}` }],
  help: { sections: HELP_SECTIONS, demos: HELP_DEMOS },
};
