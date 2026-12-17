// The Cursed Park (web 8.3.0, Russell's design, 5 December 2026; website only).
//
// The Water Park's dark twin, its own entry under Dark Modes on the main menu. A wizard has cursed the
// park: there is no park air at all, only silence, and the rides have come alive and hunt you, each
// attacking with its own Water Park mechanic. You carry a pistol that shoots lightning: one hit destroys
// a ride (the pistol's crackle, then a thunderclap); a miss is the crackle alone, and the shot is gone.
// There is no clock: you have lives, three to start, and any hit costs one. Endless, in levels.
//
// How each ride hunts you:
//   the water slide    heard by its staircase beacon; it closes in, then rushes at you down its chute
//                      (its rush): sidestep it, a step to either side, or shoot it first.
//   the tipping bucket drifts toward you as it fills, louder as it fills; then stops, and its bell
//                      counts three, two, one, a second apart, and it dumps: be clear of it by then. On
//                      the first levels it fills at about half the regular park's speed.
//   the wave pool      sends waves at you: you hear each rise before it breaks; stand still as it breaks.
//   the ducks          a duck flies straight at you, quacking, as at the Duck Stand; shoot it first.
//   the diving pool    cannot move, so its water spreads toward you, its lapping edge drawing closer. If
//                      it reaches you, you are pulled under: find the way up by its bell before your breath
//                      runs out, or lose a life. Shoot its centre (the diving board) to destroy it.
// Sleeping rides make no sound at all: you hear only what is hunting you. (8.3.2, Russell) A level has
// four rides on level 1 and one more every three levels, with no limit; they wake one after another,
// each as one is destroyed, never more hunting at once than: 1 on levels 1 to 3, 2 on 4 to 6, 3 on 7
// to 9, 4 on 10 to 12, 5 on 13 and 14, then one more every fifth level with no limit (8.4.48): 6 from 15, 7 from 20. Their speed: 3 units a second on level 1, a quarter more each level up
// to level 10 (5.25; a walk is about 6), then no faster (9.1.4; level 8 from 8.4.16; level 15 in 8.4.14). They wake 26 to 34 steps away.
//
// After every ride of a level is down, a break of twenty-five seconds (8.3.6; fifteen until then), with no war horn, to collect lightning
// cartridges (the game's usual cartridge beacon; a new electric charge-up as you take one). During a level
// a cartridge appears only while you hold two shots or fewer, one at a time, so you are never stuck.
//
// The wizard who cast the curse watches you (the mode only, never in Chaos). He gives the extra lives,
// by chance, for play that catches his eye: a clean level (1 in 25), no wasted shots (1 in 20), a close
// call (1 in 15: the slide struck mid-rush, the bucket during its count), a double strike (1 in 15: two
// rides within three seconds). In every break he re-casts the curse: his incantation rises across the
// twenty-five seconds, and ends in a crack of magic as the next rides wake. Every fifth level (8.4.10; tenth until then), while he is
// free, he fights you himself: his magical aura marks where he is; he circles you, and each hit makes
// him vanish with a crack and reappear elsewhere; every six seconds (8.3.2; eight until then) his incantation rises
// for three and a bolt strikes where you stood when it began: be three steps away by then. Now and then a ride
// hunts you too, one at a time. Five hits at level 5, more each time he returns until his sixth fight, at level 30
// (5, 7, 9, 10, 12, 14; 8.4.20), and he is faster each time (3 to 5.25 units a second), his distractions sooner. Each
// defeat: two more lives (8.4.20; one from 8.4.11) and five shots (8.4.16; ten until then), then the curse lifts for a free park of eighty-five seconds (the regular Water Park, nothing can
// hurt you; two shots for each attraction, and a one in fifteen chance of a life, one at most); then he
// returns, and the silence with him.
//
// (8.4.0, Russell, 6 December 2026) There is no confession any more: he cannot be spared, there is no
// wild curse and no finale. He returns every fifth level (8.4.10) for as long as you last, growing over his
// first six fights (10 to 28 hits since 8.4.48, 5 to 14 before; 3 to 5.25 units a second) and the same from then on.
//
// Wizard (8.4.0), Battle's sub mode (js/modes/wizard.js), is played here too (cp.wz): every level is a
// round against him, with a break of twenty-five seconds between rounds; and so is its Chaos stage.
//
// Chaos Mode has Cursed Park stages too (js/modes/chaos.js): no wizard at all, 1 ride the first time in
// a run and one more each time, at most five; a hit costs 25 health; only a destroyed ride adds time,
// ten seconds; lightning shots are kept for the whole Chaos run, five to start.
//
// The new sounds (the pistol's crackle, the charge-up, the wizard's incantation, magic crack, aura,
// footsteps, cries and scream) are Pixabay recordings in the cursed pack (tools/cursed/make_sounds.py,
// credits.html). Should that pack not be there, the nearest sounds the game has stand in for them
// (CP_STAND_INS), and the crackle is made by the game. The wizard's lines are Kokoro recordings
// (vc_<id>, the cursed-voice pack); without them the device's voice says them.

import { apartFrom, nearestOf } from '../ammo-spacing.js';
import { aliasRecording, addMade } from './events/sounds.js';
import { CastVoices } from '../voice.js';
import { RULES } from '../sound-rules.js';
import { AB_THUNDERS, AB_LIFE_SOUND } from './abyss.js';
import {
  PK_STAIRS, PK_RUSH, PK_BUCKET_FILL, PK_BUCKET_DUMP, PK_BUCKET_BELL, PK_WAVES_LOOP, PK_WAVE, PK_QUACK, PK_BOARD,
  PK_PING, PK_SPLASH, PK_WADE, PK_STROKES, PK_BELL, PK_DUCK_AIM, PK_WAVE_BREAK, PK_WAVE_HIT, PK_DRENCH, PK_BREATH,
  PK_BREATH_WARN, PK_TAKE, PK_BOARD_EVERY, PK_ROOM, PK_SEND, PK_DUMP, STATE as PK_STATE, fillFor, waveEveryFor,
} from './park.js';

export const STATE = 'cursed';
export const BOARD = 'cursed';

// ------------------------------------------------------------------ constants
export const CP_STEP = 3.0;
export const CP_LIMIT = 45.0;                   // the fence: this far each way from the middle
export const CP_LIVES = 3;
export const CP_START_SHOTS = 5;
export const CP_KINDS = ['slide', 'bucket', 'wave', 'duck', 'dive'];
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
// crackles (8.2.0). Once more than five hunt at once (from level 15), each ride's own steady sound (its loop, a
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
export const CP_BREAK = 25.0;                  // seconds of break between levels (8.3.6, Russell; 15 until then)
export const CP_FIGHT_BREAK = 40.0;            // (8.4.50, Russell: forty; 35 in 8.4.49, for 8.4.48's six to eight cartridges) the break before the wizard's fight
export const CP_FREE_INCANT = 15.0;            // the free park's last seconds, under his rising incantation
export const CP_BREAK_CARTS = [2, 3];          // cartridges in a break (one at a time, 8.3.1; 2 to 4 until 8.3.2)
export const CP_FIGHT_CARTS = [6, 8];          // ... in the break before the wizard's fight (8.4.48, Russell: twice as many, for his doubled hits; 3 to 4 from 8.3.2, 4 to 6 before)
export const WZ_FIGHT_CARTS = [3, 4];          // (8.4.48) Wizard's breaks: as they were
export const CP_CART_SHOTS = [1, 2];           // (1 to 3 until 8.3.2; Chaos too)
// (8.4.27, Russell) Wizard's own ammo: a cartridge holds three; a destroyed ride's bonus (still 1 in 5) is
// five shots; and every round won gives two shots at once. Not The Cursed Park, not Chaos's stages.
export const WZ_CART_SHOTS = 3;
export const WZ_RIDE_BONUS = 5;
// (8.4.31, Russell: as rare as an extra life) In Wizard only the first ride destroyed in a round may leave
// its five shots, with an extra life's chance, WZ_LIFE (1 in 4): about once every four rounds.
export const WZ_RIDE_BONUS_CHANCE = 1 / 4;
export const WZ_ROUND_SHOTS = 2;
export const CP_CART_NEAR = [9.0, 30.0];       // a break's cartridges: within about ten steps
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
export const CP_FEATS = { clean: 1 / 25, nowaste: 1 / 20, close: 1 / 15, double: 1 / 15 };   // (8.4.11, Russell: 13 lives by level 14; 1/15, 1/12, 1/10, 1/10 in 8.4.0; 1/20, 1/16, 1/12, 1/12 in 8.3.3; 1/10, 1/8, 1/6, 1/6 in 8.3.2; 1/4, 1/3, 1/2, 1/2 before), one life a level at most
// (8.4.48, Russell, 7 December 2026: "move extra lives that the wizard can give to every 2 levels instead of 1".)
// A feat's life at most once in two levels: after one, none on the next level. (One a level from 8.3.3.)
export const CP_FEAT_EVERY = 2;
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
export const CP_PRIZE_LIVES = 0;               // (8.9.12, Russell: a really good player hoarded too many lives; his other extra lives stay) (8.4.20: 2; 1 in 8.4.11 to 8.4.19, 2 before)
export const CP_PRIZE_SHOTS = 5;              // (8.4.16, Russell; 10 until then)
export const CP_FREE_SECONDS = 85.0;           // (8.4.16, Russell: time to go back to an attraction you missed; 60 until then)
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
// Wizard (8.4.0, Battle's sub mode): rounds against him.
export const WZ_STATE = 'wizard';
export const WZ_BOARD = 'wizard';
export const WZ_LIVES = 3;
export const WZ_START_SHOTS = 5;               // (8.4.24, Russell: five; 4 in 8.4.22, 10 until then)
export const WZ_LIFE = 1 / 4;                  // a round won: this chance of an extra life
export const WZ_SPEED_MAX = 5.25;              // (as the rides at their fastest)
export const WZ_DISTRACT_MIN = [6, 15];
export const WZ_DISTRACT_SCALE = 0.8;          // (8.4.28, Russell: a few more rides, a quarter more often; 1.0 from 8.4.12, 0.75 in 8.4.9, 0.5 in 8.4.8)
export const WZ_BREAK = 30.0;                  // (8.4.9, Russell) Wizard's break between rounds (25 until then)
// Its Chaos stage: one quick round, 3 hits the first time and one more each time (at most 9), faster
// by a quarter each time (at most 4), no distractions; each hit gives ten seconds.
export const WZ_CHAOS_HITS = [3, 1, 9];
export const WZ_CHAOS_SPEED = [3.0, 0.25, 4.0];
// Chaos (no wizard).
export const CP_CHAOS_RIDES = [1, 1, 5];
export const CP_CHAOS_HURT = 25;
export const CP_CHAOS_TIME = 5.0;               // (8.4.32: halved; 10)
export const CP_CHAOS_SHOTS = 5;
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
  fight: ['Stand still, and this will be over quickly.', 'Another challenger. How tiresome.', 'You dare to face me alone?', 'Let us see what you are made of.'],
  return: ['Again? Very well. This time I will not hold back.', 'You were lucky. Luck runs out.', 'I am never truly gone.', 'That was only a warm-up.',
    'Back for more? I admire your stubbornness.', 'Round after round, and still you hope.', 'Every time you beat me, I come back stronger.'],
  taunt: ['Is that all?', 'Careful. You only have so many.', 'Too slow.', 'You should have moved.', 'You cannot dodge forever.'],
  // (9.0.7, Russell, 10 December 2026: the run is fifteen minutes now, 9.0.0.)
  ultimate: ['Fifteen minutes in my worlds, and still you stand. Now you face me.', 'You have walked every world I built. This one is mine.',
    'So, the survivor arrives. Let us end this properly.', 'Every world you crossed was a test. I am the last one.'],
  // (9.1.18, Russell chose these in the selector, 16 December 2026) Spell Dodge (js/modes/spelldodge.js): his
  // opening challenge, his milestones (every ten bolts dodged), his gloats when a bolt hits you (with his
  // taunts above: "Too slow." and "You should have moved." are his already), and his final words.
  dodge_open: ['No pistol this time. Just you, and my lightning.', 'Dance for me. Let us see how long your feet last.'],
  dodge_milestone: ['Faster, then. Let us see you keep up.', 'You are beginning to annoy me.', 'Enough games. The storm grows.'],
  dodge_hit: ['Did that sting?', 'One less. How many are left?'],
  dodge_final: ['Everyone stops dancing eventually.', 'The storm always wins.', 'Struck down at last. Come back when your feet are quicker.',
    'You lasted longer than most. Not long enough.'],
};
// (9.1.18, Russell, 16 December 2026) Spell Dodge: the wizard's lightning and nothing else; three lives, endless,
// the score bolts dodged. Every SD_MILESTONE dodged he grows angrier (a line) and harder: his incantation
// shorter (3 s down to 1.5), his bolts closer together (one every 6 s down to 3), and he circles faster
// (3 up to 5.25 units a second), reaching his peak at the fifth milestone (9.1.21; the tenth in 9.1.18 to 9.1.20). Every third milestone an extra
// life, never more than five (at five none is given; lose one and the reward comes back).
// Its Chaos stage: 5 dodges the first time, one more each time, at most 10; a hit costs 25 health; each dodge
// ten seconds on the clock; then the exit opens.
export const SD_STATE = 'spell_dodge';
export const SD_BOARD = 'spelldodge';
export const SD_LIVES = 3;
export const SD_MOST_LIVES = 5;
export const SD_MILESTONE = 10;
export const SD_MILESTONE_QUIET = 2.0;            // (9.1.24) seconds of quiet at a milestone, he gone, before his line
export const SD_LIFE_EVERY = 3;                   // milestones
export const SD_RISE = [3.0, 1.5];                // his incantation, from, to
export const SD_EVERY = [6.0, 3.0];               // one bolt to the next, from, to
export const SD_SPEED = [3.0, 5.25];              // his circling, from, to
// (9.1.21, Russell, 16 December 2026: "the first scaling speed is too slow, so double") Each milestone is twice
// the step: his peak at the fifth milestone, fifty dodged (the tenth until then); then tightening without end.
export const SD_HARDEST = 5;                      // milestones to the peak
export const SD_CHAOS = [5, 1, 10];               // the Chaos stage: first, more each time, most
export const SD_CHAOS_TIME = 10;                  // seconds on the chaos clock for each dodge
// (9.1.20, Russell, 16 December 2026: he reached the wizard's top speed and could keep surviving.) After the
// peak milestone (SD_HARDEST) it keeps tightening, without end: each milestone takes SD_BEYOND of what is left above
// SD_LAST off his incantation and the time between bolts (toward 0.8 and 1.5 seconds), so every run ends.
export const SD_LAST = { rise: 0.8, every: 1.5 };
export const SD_BEYOND = 0.15;
export function sdAt(m) {
  const f = Math.min(1, Math.max(0, m / SD_HARDEST));
  const lerp = ([a, b]) => Math.round((a + (b - a) * f) * 100) / 100;
  const at = { rise: lerp(SD_RISE), every: lerp(SD_EVERY), speed: lerp(SD_SPEED) };
  if (m > SD_HARDEST) {
    const k = (1 - SD_BEYOND) ** (m - SD_HARDEST);
    at.rise = Math.round((SD_LAST.rise + (SD_RISE[1] - SD_LAST.rise) * k) * 100) / 100;
    at.every = Math.round((SD_LAST.every + (SD_EVERY[1] - SD_LAST.every) * k) * 100) / 100;
  }
  return at;
}
// (Ultimate's final round has health, not lives: his taunt about lives is not said there.)
export const WIZARD_ULT_NO_TAUNT = [2];
// (8.4.41, Russell) Ultimate's final round: one more ride at once for every this many seconds in his arena.
export const FINAL_MORE_RIDES_EVERY = 60;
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

export function ridesFor(level) {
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
export function cpFightHits(k) { return CP_GROW_HITS[Math.min(k, CP_GROW_FIGHTS - 1)]; }
export function cpFightSpeed(k) { return Math.round((3.0 + 0.45 * Math.min(k, CP_GROW_FIGHTS - 1)) * 100) / 100; }   // (8.4.20: 3 to 5.25 over six fights)
export function cpFightDistract(k) { const f = Math.min(k, CP_GROW_FIGHTS - 1) / (CP_GROW_FIGHTS - 1); return [20 - 10 * f, 40 - 20 * f]; }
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

export function makeCursedSounds(audio) {
  if (!audio.has(CP_CRACKLE)) addMade(audio, CP_CRACKLE, crackleSound());
}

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
  _cpBegin({ chaos, rides = 1, wz = false, ult = null, sd = false }) {
    try { makeCursedSounds(this.audio); } catch (e) { /* made when the sounds are there */ }
    this.cpNames = new Map(this._cpNames());
    for (const [stem, name] of this.cpNames) if (name) this.audio.prepare(name, `cursed:${stem}`);
    for (const n of [PK_STAIRS, PK_BUCKET_FILL, PK_WAVES_LOOP, PK_RUSH]) if (this.audio.has(n)) this.audio.prepare(n, `cursed:${n}`);
    this.playerPos = [0.0, 0.0];
    this.arenaLimit = CP_LIMIT;
    this.stride = null;
    const prev = this.cp;
    if (prev) this._cpSilence(prev);
    this.cp = {
      run: this.runId, chaos, level: 0, lives: (sd ? SD_LIVES : wz ? WZ_LIVES : CP_LIVES) + (chaos ? 0 : this._dailyTake('life')),
      shots: ult ? (this.ut ? this.ut.ammo : 0) : chaos ? (this.cpChaosShots ?? CP_CHAOS_SHOTS) : sd ? 0 : this._lbAmmo(wz ? WZ_START_SHOTS : CP_START_SHOTS), ult,     /* (8.9.0: _lbAmmo, the weekly winner's reward; unchanged for everyone else) */
      state: sd ? SD_STATE : wz ? WZ_STATE : STATE,
      // (9.1.18) Spell Dodge: milestones reached, bolts dodged, and in Chaos the dodges the stage asks for.
      sd: sd ? { m: 0, dodged: 0, need: chaos ? Math.min(SD_CHAOS[2], SD_CHAOS[0] + SD_CHAOS[1] * Math.max(0, (this.chaosDodgeCount || 1) - 1)) : 0 } : null,
      score: 0, destroyed: 0, rides: [], carts: [], brk: null, fight: null, fights: 0, defeats: 0,
      wizard: chaos && !wz ? 'none' : 'free', wz,
      grace: 0, clock: 0, lastStepAt: -1e9, lastKill: -1e9, under: null, wait: null, inPark: false, park: null,
      lvl: null, mark: '', incant: null, speaker: null, done: false, chaosRides: rides,
    };
    this._cpLevel();
  },

  // (9.1.18) Spell Dodge, Wizard's second mode (js/modes/spelldodge.js): his lightning, nothing else.
  startSpellDodge() {
    this.state = SD_STATE;
    this.resetGameState();
    this.state = SD_STATE;
    this._syncRoom();
    this._wake(true);
    if (this.ambienceChannel) { this.ambienceChannel.stop(); this.ambienceChannel = null; }
    if (this.beatChannel) { this.beatChannel.stop(); this.beatChannel = null; }
    this._cpBegin({ chaos: false, wz: true, sd: true });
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
    this._cpClearCarts();
    cp.lvl = { lost: false, missed: false, kills: 0 };
    if (cp.wz) { this._cpFightBegin(); return; }     // (Wizard: every level is a round against him)
    if (!cp.chaos && cp.wizard === 'free' && isFightLevel(cp.level)) { this._cpFightBegin(); return; }
    // (8.3.2) The level's rides wake one after another, never more hunting at once than its share.
    // (Chaos: its rides all at once, as before.)
    let atOnce = cp.chaos ? cp.chaosRides : ridesFor(cp.level);
    const total = cp.chaos ? atOnce : Math.max(atOnce, levelRidesFor(cp.level));
    cp.lvl.queue = cp.chaos ? dealRides(total) : levelDeck(total);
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
    }
  },

  // (Bug sweep, 6 December 2026) The duck's way round you: one that stays inside the fence for all of its
  // circling, the way it is going if it can, else the other way, else the nearest way that does. (By the
  // fence its circle was pulled in against it, and a duck could fly at you from a step away.)
  _cpDuckWay(r) {
    const lim = CP_LIMIT - 2.0; const arc = 0.4 * CP_DUCK_CIRCLE;
    const inside = (a) => { const p = at(this.playerPos, a, CP_DUCK_FROM); return Math.abs(p[0]) <= lim && Math.abs(p[1]) <= lim; };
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
    if (cp.wz) return cp.chaos ? 10 : Math.min(CP_HARD_CAP, 9 + cp.level);     // (Wizard's distractions: as at level 10, and on)
    // (8.4.10 and 8.4.11 had no limit, with the rides in the far corners; 8.4.14, Russell: with the rides
    // near again, no faster than level 15; 8.4.16, Russell: level 8; 9.1.4, Russell: level 10.)
    return cp.chaos ? 1 + 3 * ((this.chaosCursedCount || 1) - 1) : Math.min(cp.level, CP_SPEED_TOP);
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
    const i = l.queue.findIndex((k) => !hunting.has(k));
    if (i < 0) return;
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
    const loop = { slide: PK_STAIRS, bucket: PK_BUCKET_FILL, wave: PK_WAVES_LOOP }[r.kind];
    if (loop && this.audio.has(loop)) {
      if ((r.rush && r.kind === 'slide') || (r.kind === 'bucket' && r.phase === 'dumped')) { if (r.voice) { r.voice.fadeout(120); r.voice = null; } }     // (8.9.13: the bucket silent while its dump comes down)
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
      r.pos = this._cpInside([r.pos[0] + r.dir[0] * step, r.pos[1] + r.dir[1] * step]);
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
    if (!r.wave.hit && cp.lastStepAt >= cp.clock - dt - 1e-6 && t >= PK_WAVE_BREAK - PK_WAVE_HIT[0] && t <= PK_WAVE_BREAK + PK_WAVE_HIT[1]) {
      r.wave.hit = true;
      // (8.3.5, Russell) Caught: the wave is cut off, and you hear the splash and the hit.
      if (r.wave.voice && r.wave.voice.busy) r.wave.voice.fadeout(60);
      this._cpShot(PK_SPLASH, this.playerPos, 0.8, true);
      this._cpHurt(r);
      if (!this.cp || !r.alive) return;
    }
    if (t > PK_WAVE_BREAK + PK_WAVE_HIT[1]) r.wave = null;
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
      if (x.attack === 'slide' && (x.phase === 'windup' || x.phase === 'rush')) {
        if (x.rush && x.rush.voice) x.rush.voice.fadeout(150);
        x.rush = null; x.rest = CP_SLIDE_REST; this._cpAttackBegin(x);
      }
    }
    // (Bug sweep, 6 December 2026) His aura and the cartridges' beacons wait too: they stayed where
    // they were in your ears while you swam and turned. Silent under the water; back where they are
    // once you surface (_cpAura and the cartridge update start them again).
    if (cp.fight && cp.fight.aura) { cp.fight.aura.fadeout(200); cp.fight.aura = null; }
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
      }
      f.castIn = Math.max(f.castIn, CP_RESUME_QUIET);
    }
  },

  _cpUpdateUnder(dt) {
    const cp = this.cp; const u = cp.under;
    u.breath -= dt;
    if (u.breath <= 0) { this._cpSurface(false); return; }
    if (u.breath <= PK_BREATH_WARN) {
      if (!u.warned) { u.warned = true; this.tts.speak('Low air.'); }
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
    if (cp.chaos) { this._chaosHurt(CP_CHAOS_HURT, 'cursed'); return; }
    cp.lives -= 1;
    // (9.1.18) Spell Dodge: his final words, then the end; a gloat with every life lost.
    if (cp.lives <= 0 && cp.sd) { cp.lives = 0; this._sdFinal(); return; }
    if (cp.lives <= 0) { cp.lives = 0; this._cpEnd(); return; }
    this.tts.speak(`${cp.lives} ${plural(cp.lives, 'life', 'lives')} left.`, { interrupt: true });
    if (cp.sd) {
      const own = WIZARD_DUEL_LINES.dodge_hit.length; const old = WIZARD_DUEL_LINES.taunt.length;
      this._cpWizardSay(rand() < own / (own + old) ? 'dodge_hit' : 'taunt', { delay: 1.2 });
      return;
    }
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

  // (9.1.18) Spell Dodge's last life: his spell and his aura stop, he says his final words, and the run ends
  // when he has finished (at most a few seconds: _cpUpdateSpeaker never waits on a stuck voice).
  _sdFinal() {
    const cp = this.cp; const f = cp.fight;
    cp.sd.ending = true;
    if (f) { f.cast = null; f.down = true; if (f.aura) { f.aura.fadeout(300); f.aura = null; } }
    if (cp.incant && cp.incant.voice) { cp.incant.voice.fadeout(150); cp.incant = null; }
    this._cpWizardSay('dodge_final', { delay: 1.0 });
    cp.speaker.after = () => { if (this.cp === cp && !cp.done) this._cpEnd(); };
  },

  // ---------------------------------------------------------------- the pistol
  _cpFire() {
    const cp = this.cp;
    if (cp.sd) return;     // (9.1.18) Spell Dodge has no pistol
    if (cp.under || cp.inPark || (cp.fight && cp.fight.starting)) { this.audio.play('empty_click'); return; }     // (8.4.2: not while he speaks before his fight)
    if (cp.shots <= 0) {
      this.audio.play('empty_click');
      const now = performance.now();
      if (now - (cp.noShotsAt || 0) > 2500) { cp.noShotsAt = now; this.tts.speak('No shots.', { interrupt: true }); }
      return;
    }
    cp.shots -= 1;
    if (cp.chaos) this.cpChaosShots = cp.shots;
    if (cp.ult && this.ut) this.ut.ammo = cp.shots;
    // (8.4.38) Ultimate's final round: Ultimate's own laser.
    const crackle = cp.ult ? (this.audio.has('laser') ? 'laser' : null) : this._cpName(CP_CRACKLE);
    if (crackle) this.audio.play(crackle, { volume: 0.9, keep: true });
    // What is in the line of fire: the nearest ride, or the wizard, within the aim.
    const targets = this._cpAlive().map((r) => ({ r, pos: r.pos }));
    const wz = cp.fight && !cp.fight.hidden && !cp.fight.down ? cp.fight : null;
    if (wz) targets.push({ wizard: wz, pos: wz.pos });
    let best = null; let bestD = 1e9;
    for (const tg of targets) {
      const [side, ahead] = this._rel(tg.pos);
      const d = Math.hypot(side, ahead);
      if (d <= 0 || ahead <= 0 || d > CP_RANGE) continue;
      if (Math.abs(side / d) < CP_AIM && d < bestD) { best = tg; bestD = d; }
    }
    if (!best) { if (cp.lvl) cp.lvl.missed = true; return; }
    if (best.wizard) { this._cpWizardHit(); return; }
    this._cpDestroy(best.r);
  },

  _cpDestroy(r) {
    const cp = this.cp;
    const close = (r.attack === 'slide' && (r.phase === 'windup' || r.phase === 'rush')) || this._cpBucketCounting(r);
    r.alive = false;
    if (r.voice) { r.voice.fadeout(150); r.voice = null; }
    if (r.rush && r.rush.voice) { r.rush.voice.fadeout(150); r.rush = null; }
    if (r.bell) { try { r.bell.fadeout(200); } catch (e) { /* gone */ } r.bell = null; }
    this._cpThunder(r.pos);
    cp.destroyed += 1;
    if (!cp.wz) cp.score += 1;     // (Wizard's score is rounds won)
    if (cp.lvl) cp.lvl.kills += 1;
    if (cp.chaos) { this._cpChaosDestroyed(); }
    const now = cp.clock;
    const double = now - cp.lastKill <= CP_DOUBLE;
    cp.lastKill = now;
    // A destroyed ride now and then leaves shots behind.
    if (cp.wz && !cp.chaos) {
      const f = cp.fight;
      if (f && !f.bonusRolled) { f.bonusRolled = true; if (rand() < WZ_RIDE_BONUS_CHANCE) this._cpGainShots(WZ_RIDE_BONUS); }
    } else if (rand() < CP_BONUS_CHANCE) this._cpGainShots(randint(...CP_BONUS));
    if (!cp.chaos && cp.wizard === 'free') {
      if (close) this._cpFeat('close');
      else if (double) this._cpFeat('double');
    }
    if (r.distract && cp.fight) { cp.fight.distractIn = uniform(...cp.fight.distractRange); cp.fight.ride = null; }
    cp.rides = cp.rides.filter((x) => x.alive);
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
    if (cp.chaos) this.cpChaosShots = cp.shots;
    if (cp.ult && this.ut) this.ut.ammo = cp.shots;
    const charge = cp.ult ? (this.audio.has('ammo') ? 'ammo' : null) : this._cpName(CP_CHARGE);     // (8.4.38: Ultimate's own pickup)
    if (charge) this.audio.play(charge, { volume: 0.8, keep: true });
  },

  // A feat that catches the wizard's eye: by chance, a life, and his grudging word.
  _cpFeat(kind) {
    const cp = this.cp;
    if (cp.chaos || cp.wz || cp.wizard !== 'free' || cp.done) return false;     // (Wizard: lives from rounds won only)
    if (cp.lvl && cp.lvl.lifeGiven) return false;     // (8.3.3) one extra life a level at most
    if (cp.featLevel && cp.level - cp.featLevel < CP_FEAT_EVERY) return false;     // (8.4.48) and none on the level after
    if (rand() >= CP_FEATS[kind]) return false;
    if (cp.lvl) cp.lvl.lifeGiven = true;
    cp.featLevel = cp.level;     // (8.4.48)
    // (8.3.4, Russell) He speaks first; when his line is done, the heart and the voice.
    cp.lives += 1;
    cp.lifeNews = true;
    this._cpWizardSay('impressed', { delay: 0.6 });
    return true;
  },

  // (8.3.2, Russell) An extra life, as The Abyss gives one: the heart, and the voice says it with
  // your lives. (`given`: the life is already counted, only the news is left.)
  _cpExtraLife(given = false) {
    const cp = this.cp;
    if (!given) cp.lives += 1;
    if (this.audio.has(AB_LIFE_SOUND)) this.audio.play(AB_LIFE_SOUND, { volume: 0.9, keep: true });
    this.tts.speak(`Extra life, ${cp.lives} lives.`, { interrupt: true });
  },

  // Every ride of the level down: the feats of a whole level, then the break.
  _cpLevelCleared() {
    const cp = this.cp;
    if (cp.chaos) { this._cpChaosCleared(); return; }
    if (cp.wizard === 'free' && cp.lvl && cp.lvl.kills > 0) {
      if (!cp.lvl.lost && this._cpFeat('clean')) { /* one life for the level is enough */ }
      else if (!cp.lvl.missed) this._cpFeat('nowaste');
    }
    this._cpBreak();
  },

  // ---------------------------------------------------------------- the break
  _cpBreak() {
    const cp = this.cp;
    const fightNext = cp.wz || (cp.wizard === 'free' && isFightLevel(cp.level + 1));
    // (8.3.1, Russell: several at once were too many to find by ear) One cartridge at a time:
    // the next appears once you take the one before, as many as the break holds.
    const n = randint(...(cp.wz ? WZ_FIGHT_CARTS : fightNext ? CP_FIGHT_CARTS : CP_BREAK_CARTS));     // (8.4.48: Wizard's own)
    const len = cp.wz ? WZ_BREAK : fightNext ? CP_FIGHT_BREAK : CP_BREAK;     // (8.4.50: 40 seconds before his fight; 35 in 8.4.49)
    cp.brk = { t: len, cartsLeft: n - 1 };
    this._cpPlaceCart(CP_CART_NEAR);
    // He re-casts the curse: his incantation rises across the break. (8.4.1, Russell: not in Wizard,
    // where the break is quiet and he simply appears when it ends.)
    if (cp.wizard === 'free' && !cp.wz) this._cpIncantation(len);     // (rising across the whole break, however long)
  },

  _cpUpdateBreak(dt) {
    const cp = this.cp; const b = cp.brk;
    b.t -= dt;
    this._cpLevelIncantation(dt);
    if (b.t > 0) return;
    cp.brk = null;
    if (cp.incant) { cp.incant.voice && cp.incant.voice.fadeout(300); cp.incant = null; if (cp.wizard === 'free') this._cpShot(this._cpName(CP_CRACK), this.playerPos, 0.9, true); }
    this._cpLevel();
  },

  // The incantation, rising from nothing to CP_INCANT_LEVEL over `seconds` (looped while it lasts).
  _cpIncantation(seconds, pos = null, level = CP_INCANT_LEVEL) {
    const cp = this.cp;
    const name = this._cpName(CP_INCANT);
    if (cp.incant && cp.incant.voice) cp.incant.voice.fadeout(200);
    // (9.1.20, Russell, 16 December 2026: "trim the chant beginning up to that end instead of the other way
    // around".) Spell Dodge's shorter chants are the end of his Battle chant: it starts that much into the
    // recording, at the loudness his Battle chant has reached by then, so it always ends where his Battle
    // chant ends, as the bolt strikes. (A shorter chant used to start at the beginning and be cut off.)
    const skip = cp.sd && cp.fight && seconds < CP_CAST_RISE ? CP_CAST_RISE - seconds : 0;
    cp.incant = { t: skip, len: seconds + skip, pos, level, voice: name ? this.audio.play(name, { loops: -1, volume: 0.0, send: PK_SEND, offset: skip }) : null };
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
    if (cp.wz && !cp.chaos && cp.brk) range = CP_WZ_CART_NEAR;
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
    // (8.4.38) Ultimate's final round: Ultimate's cartridges, three to six shots.
    cp.carts.push({ pos, shots: cp.ult ? randint(3, 6) : cp.wz && !cp.chaos ? WZ_CART_SHOTS : randint(...CP_CART_SHOTS), voice: null });
  },

  // (8.4.21) No shots at all, outside a break: the rides hold back until you reload.
  _cpHoldBack() { const cp = this.cp; return !!cp && cp.shots <= 0 && !cp.brk && !cp.under; },

  _cpUpdateCarts() {
    const cp = this.cp;
    // (8.4.21) Out of shots with the cartridge far off (placed while you still held one or two):
    // it moves to within five steps.
    if (this._cpHoldBack() && cp.carts.length === 1 && dist2(cp.carts[0].pos, this.playerPos) > CP_EMPTY_CART[1] + 1) {
      const old = cp.carts[0]; if (old.voice) old.voice.stop(); cp.carts = [];
      this._cpPlaceCart(CP_EMPTY_CART);
      cp.carts[0].shots = old.shots;
    }
    for (const c of cp.carts) {
      const beacon = cp.ult && this.audio.has('ammo_beacon') ? 'ammo_beacon' : CP_CART;     // (8.4.38: Ultimate's own beacon)
      if (!c.voice || !c.voice.busy) c.voice = this.audio.has(beacon) ? this._cpPlay(beacon, { loops: -1, volume: 0.0 }) : null;
      if (c.voice) { const [l, r] = this._cpLevels(c.pos, 0.9, 60, 0.15); c.voice.setVolume(l, r, this._behind(c.pos)); }
      if (dist2(c.pos, this.playerPos) < CP_TAKE) {
        if (c.voice) c.voice.stop();
        c.taken = true;
        this._cpGainShots(c.shots);     // (8.3.2: the voice no longer says your shots; a double tap does)
      }
    }
    cp.carts = cp.carts.filter((c) => !c.taken);
    // In a break, the next of its cartridges once the last is taken.
    // (8.4.3, Russell) In Wizard the break never runs out of them: one at a time for the whole break,
    // so the room is never left silent.
    if (cp.brk && !cp.carts.length && (cp.brk.cartsLeft > 0 || (cp.wz && !cp.chaos))) { cp.brk.cartsLeft -= 1; this._cpPlaceCart(CP_CART_NEAR); }
    // During a level or a fight: never stuck, one cartridge at a time while you hold two shots or fewer.
    if (!cp.brk && !cp.confess && !cp.sd && cp.shots <= CP_LOW && !cp.carts.length && !cp.under) {     // (9.1.18: Spell Dodge has no pistol)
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
    if (!k) { const pool = [...list.keys()].map((i) => i + 1).filter((i) => list.length < 2 || i !== cp.lastLine[seen]); k = choice(pool); }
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
    if (!sp) return;
    if (!sp.started) {
      sp.delay -= dt;
      if (sp.delay > 0) return;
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
          RULES.ROOMS[name] = ['hall', 'lab', 'battle'];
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
    // round; in its Chaos stage, by the stage's count, with no distractions.
    let need = cpFightHits(k); let speed = cpFightSpeed(k); let range = cpFightDistract(k);
    if (cp.wz && cp.chaos) {
      const c = Math.max(0, (this.chaosWizardCount || 1) - 1);
      need = Math.min(WZ_CHAOS_HITS[2], WZ_CHAOS_HITS[0] + WZ_CHAOS_HITS[1] * c);
      speed = Math.min(WZ_CHAOS_SPEED[2], WZ_CHAOS_SPEED[0] + WZ_CHAOS_SPEED[1] * c);
      range = [1e9, 1e9];
    } else if (cp.ult) { need = cp.ult.need; speed = cp.ult.speed; range = cp.ult.range; }
    else if (cp.wz) { need = wzHits(k); speed = wzSpeed(k); range = wzDistract(k); }
    // (9.1.18) Spell Dodge: he cannot be beaten, never throws a ride, and circles at the speed of the milestone.
    if (cp.sd) { need = Infinity; speed = sdAt(cp.sd.m).speed; range = [1e9, 1e9]; }
    cp.fight = {
      k, hits: 0, need, speed, angle: uniform(0, TAU), pos: null, hidden: 0,
      castIn: this._cpGap(), cast: null, distractRange: range, distractIn: uniform(...range), ride: null,
      aura: null, stepIn: 0.5, down: false, starting: true,
    };
    cp.fight.angle = this._cpRingNearest(cp.fight.angle, CP_FIGHT_RADIUS);
    cp.fight.pos = this._cpInside(at(this.playerPos, cp.fight.angle, CP_FIGHT_RADIUS));
    // (8.3.4: no level said; his line alone. Wizard: his return lines from the second round.)
    this._cpWizardSay(cp.sd ? 'dodge_open' : cp.ult ? 'ultimate' : cp.wz && !cp.chaos && k > 0 ? 'return' : 'fight', { delay: 0.6 });     // (8.4.39: his own lines for Ultimate's final round)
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
    }
    // (9.0.7, Russell, 10 December 2026: "if the wizard is also speaking, the wizard should stop chanting")
    // He never chants while he speaks: a chant under way when a line begins is dropped, with no bolt, as a
    // pause drops it (_cpPaused).
    // (9.0.12, Russell, 11 December 2026) His next chant begins the moment his line is done. Until now it
    // waited CP_RESUME_QUIET seconds more, and a shot in those quiet seconds sent him away, to reappear
    // somewhere else, before his chant had ever begun.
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
      // (8.4.25) A hit no longer stops his spell: while he is gone, it goes on to its bolt, and you
      // still hear his chant rising. (8.4.26, Russell) He stays gone until it has struck, and comes
      // back CP_AFTER_BOLT later, so his return and his bolt never land together.
      // (8.4.28, Russell: a fast shooter must not keep him from ever chanting) His spells keep a
      // steady clock: the countdown to the next chant runs on while he is gone, and a chant that
      // falls due then begins from where he vanished.
      if (!f.cast && !talking) {
        f.castIn -= dt;
        if (f.castIn <= 0) {
          const rise = this._cpRise();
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
      if (f.hidden <= 0) {
        f.hidden = 0;
        const rad = CP_FIGHT_RADIUS + uniform(-3, 5);
        f.angle = this._cpRingNearest(uniform(0, TAU), rad);
        f.pos = this._cpInside(at(this.playerPos, f.angle, rad));
        // (8.4.28: the countdown is no longer reset here; it ran on while he was gone.)
        this._cpShot(this._cpName(CP_CRACK), f.pos, 0.8, true);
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
          const rise = this._cpRise();
          f.cast = { t: rise, target: [...this.playerPos] };
          this._cpIncantation(rise, f.pos);
        }
      } else {
        if (this.cp.incant) this.cp.incant.pos = f.pos;
        if (this._cpCastTick(f, dt)) return;
        if (f.starting) return;      // (9.1.24) a Spell Dodge milestone: he has vanished until his line is done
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
    // (8.4.41, Russell) Ultimate's final round: one ride at a time at first, and one more at once for every
    // minute spent in his arena (two from a minute in, three from two minutes ...), never two of one kind,
    // so at most five, every kind of ride he has.
    if (cp.ult) {
      f.time = (f.time || 0) + dt;
      const most = Math.min(CP_KINDS.length, 1 + Math.floor(f.time / FINAL_MORE_RIDES_EVERY));
      const alive = this._cpAlive().filter((r) => r.distract);
      if (alive.length < most) {
        f.distractIn -= dt;
        if (f.distractIn <= 0) {
          const free = CP_KINDS.filter((k) => !alive.some((r) => r.kind === k));
          if (free.length) f.ride = this._cpWake(choice(free), uniform(0, TAU), true);
          f.distractIn = uniform(...f.distractRange);
        }
      }
      return;
    }
    // Now and then a ride hunts you too, never more than one at a time.
    if (!f.ride || !f.ride.alive) {
      f.ride = null;
      f.distractIn -= dt;
      if (f.distractIn <= 0) { f.ride = this._cpWake(choice(CP_KINDS), uniform(0, TAU), true); f.distractIn = uniform(...f.distractRange); }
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
    f.castIn = this._cpGap();
    if (cp.incant && cp.incant.voice) { cp.incant.voice.fadeout(150); cp.incant = null; }
    this._cpShot(this._cpName(CP_CRACK), target, 1.0, true);
    const thunder = AB_THUNDERS.filter((s) => this.audio.has(s));
    if (thunder.length) this._cpShot(thunder[0], target, 0.8, true);
    if (dist2(target, this.playerPos) < CP_BOLT_SAFE) { this._cpHurt(null); if (!this.cp || this.cp.done || (this.cp.sd && this.cp.sd.ending)) return true; }
    else if (cp.sd) return this._sdDodged();
    return false;
  },

  // (9.1.18) His incantation, and the quiet before the next: Spell Dodge's grow shorter with each milestone.
  _cpRise() { const cp = this.cp; return cp && cp.sd ? sdAt(cp.sd.m).rise : CP_CAST_RISE; },
  _cpGap() { const cp = this.cp; if (!cp || !cp.sd) return CP_CAST_EVERY - CP_CAST_RISE; const a = sdAt(cp.sd.m); return Math.max(0.5, a.every - a.rise); },

  // (9.1.18) Spell Dodge: a bolt dodged. True when it ended the stage (Chaos).
  _sdDodged() {
    const cp = this.cp; const sd = cp.sd; const f = cp.fight;
    sd.dodged += 1;
    cp.score = sd.dodged;
    if (cp.chaos) {
      this._chaosAddTime(SD_CHAOS_TIME);
      if (sd.dodged >= sd.need) {
        f.down = true;
        if (cp.incant && cp.incant.voice) { cp.incant.voice.fadeout(150); cp.incant = null; }
        if (f.aura) { f.aura.fadeout(400); f.aura = null; }
        this._cpShot(this._cpName(CP_CRACK), f.pos, 0.9, true);
        cp.wait = { t: 1.5, then: () => { cp.fight = null; this._cpChaosCleared(); } };
        return true;
      }
      return false;
    }
    if (sd.dodged % SD_MILESTONE === 0) {
      sd.m += 1;
      f.speed = sdAt(sd.m).speed;
      f.castIn = this._cpGap();
      const life = sd.m % SD_LIFE_EVERY === 0 && cp.lives < SD_MOST_LIVES;
      if (life) this._cpExtraLife();
      // (9.1.24, Russell, 17 December 2026: "when you reach a milestone, everything should pause for about two
      // seconds. The wizard should speak his line and then reappear somewhere else".) He vanishes with his crack
      // and his aura stops; SD_MILESTONE_QUIET seconds of quiet (no chant, no footsteps); his milestone line;
      // and when it ends he reappears elsewhere with his shimmer, his first chant CP_OPEN_QUIET later, as after
      // his opening line (f.starting, _cpUpdateFight).
      this._cpShot(this._cpName(CP_CRACK), f.pos, 0.9, true);
      if (f.aura) { f.aura.fadeout(100); f.aura = null; }
      const rad = CP_FIGHT_RADIUS + uniform(-3, 5);
      f.angle = this._cpRingNearest(uniform(0, TAU), rad);
      f.pos = this._cpInside(at(this.playerPos, f.angle, rad));
      f.starting = true;
      this._cpWizardSay('dodge_milestone', { delay: SD_MILESTONE_QUIET });
    }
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
    if (!f.aura || !f.aura.busy) f.aura = this._cpPlay(name, { loops: -1, volume: 0.0, fadeMs: 200 });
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

  _cpWizardHit() {
    const cp = this.cp; const f = cp.fight;
    this._cpWizardHush();     // (9.0.7)
    // (8.4.25) At the height of his incantation: the spell breaks.
    const peak = !!(f.cast && f.cast.t <= CP_PEAK);
    // (8.9.10) Three for a first hit at the height; one after a mistake earlier in this chant (f.goAtBolt).
    const worth = peak && !f.goAtBolt ? CP_PEAK_HITS : 1;
    f.hits += worth;
    if (peak) {
      f.cast = null;
      f.goAtBolt = false;     // (8.9.9: the spell is broken, so he vanishes now, as after any other hit at the height)
      // (8.4.29, Russell: the glass broke but the spell went on) A broken spell restarts the beat as a
      // bolt does: two quiet seconds before the next chant. (In 8.4.28 the countdown stayed at zero,
      // so a new chant began the moment he vanished.)
      f.castIn = CP_CAST_EVERY - CP_CAST_RISE;
      if (cp.incant && cp.incant.voice) { cp.incant.voice.fadeout(80); cp.incant = null; }
      const brk = this.audio.has(CP_SPELL_BREAK) ? CP_SPELL_BREAK : aliasRecording(this.audio, 'evt_glass_smash', 'event_sfx_file_evt_glass_smash');
      if (brk && this.audio.has(brk)) this._cpShot(brk, f.pos, 1.0, true);
    }
    if (cp.chaos) this._cpChaosDestroyed();     // (Wizard's Chaos stage: ten seconds for every hit)
    if (cp.ult) this._utFinalHit(worth);     // (8.4.38: points for every hit)
    this._cpThunder(f.pos);     // (8.4.1: every hit on him a thunderclap too)
    if (f.hits >= f.need) { this._cpWizardDefeated(); return; }
    const cries = CP_CRIES.map((s) => this._cpName(s)).filter(Boolean);
    if (cries.length) this._cpShot(choice(cries), f.pos, 1.0, true);
    // (8.9.9, Russell, 9 December 2026: "the wizard is technically still there, so the aura should continue")
    // Hit while his chant is still rising, before its height, he does not vanish: he stays where he is, his
    // aura still playing, still circling, and can be hit again (a hit at the height still breaks the spell).
    // He goes only when his bolt strikes, and reappears elsewhere CP_AFTER_BOLT later (_cpUpdateFight).
    if (f.cast) { f.goAtBolt = true; return; }
    this._cpShot(this._cpName(CP_CRACK), f.pos, 0.9, true);
    f.goAtBolt = false;
    f.hidden = CP_VANISH;
    if (f.aura) { f.aura.fadeout(100); f.aura = null; }
  },

  _cpWizardDefeated() {
    const cp = this.cp; const f = cp.fight;
    f.down = true;
    if (cp.chaos && !cp.ult) this._chaosKillTime('enemy');     // (8.5.16) Chaos's wizard: five seconds on the chaos clock
    // (8.4.28, Russell: beaten mid-chant, his chant went on looping) His spell dies with him.
    f.cast = null;
    if (cp.incant && cp.incant.voice) { cp.incant.voice.fadeout(150); cp.incant = null; }
    if (f.aura) { f.aura.fadeout(400); f.aura = null; }
    const scream = this._cpName(CP_SCREAM);
    const v = scream ? this._cpShot(scream, f.pos, 1.0, true) : null;
    for (const r of cp.rides) if (r.alive) { r.alive = false; if (r.voice) { r.voice.fadeout(300); r.voice = null; } if (r.rush && r.rush.voice) r.rush.voice.fadeout(200); }
    cp.rides = [];
    cp.defeats += 1;
    // (8.4.38) Ultimate's final round: he is beaten, and the run ends in triumph once he has screamed.
    if (cp.ult) { this._cpClearCarts(); cp.wait = { t: 2.5, then: () => { cp.fight = null; this._utFinalWon(); } }; return; }
    // Wizard (8.4.0): a round won. In its Chaos stage the exit opens; in the mode, a break with
    // cartridges, his incantation rising, and the next round; and now and then an extra life.
    if (cp.wz) {
      this._cpClearCarts();
      cp.score += 1;
      if (!cp.chaos) this._cpGainShots(WZ_ROUND_SHOTS);     // (8.4.27, Russell: two shots at once for every round won)
      cp.wait = { t: 2.5, then: () => {
        cp.fight = null;
        if (cp.chaos) { this._cpChaosCleared(); return; }
        if (rand() < WZ_LIFE) this._cpExtraLife();
        this._cpBreak();
      } };
      return;
    }
    cp.lives += CP_PRIZE_LIVES;
    cp.shots += CP_PRIZE_SHOTS;
    this._cpClearCarts();
    cp.wait = { t: 3.0, then: () => {
      this.tts.speak(`${CP_PRIZE_LIVES ? `${CP_PRIZE_LIVES} more ${plural(CP_PRIZE_LIVES, 'life', 'lives')}. ` : ''}${CP_PRIZE_SHOTS} more shots. ${cp.lives} ${plural(cp.lives, 'life', 'lives')}, ${cp.shots} shots.`, { interrupt: true });
      cp.fight = null;
      this._cpFreePark(CP_FREE_SECONDS);
    } };
    void v;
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
        if (!p.lifeGiven && rand() < CP_FREE_LIFE) { p.lifeGiven = true; game._cpExtraLife(); }
      },
      tick(dt) {
        const p = cp.park;
        if (!finale && cp.wizard === 'free' && !p.incanting && game.timeLeft <= CP_FREE_INCANT) { p.incanting = true; game._cpIncantation(Math.max(1, game.timeLeft), null, CP_FREE_INCANT_LEVEL); }
        if (p.incanting) game._cpLevelIncantation(dt);
        if (game.timeLeft <= 0) game._cpFreeParkEnd();
      },
      report() {
        const s = Math.max(0, Math.trunc(game.timeLeft));
        const pk = game.pk;
        // (8.4.47, bug review: "1 second", "1 life", "1 shot"; with one life left the voice said "1 lives".)
        const text = `The curse is lifted. ${pk.won} of ${pk.count} attractions. ${s} ${plural(s, 'second')}. ${cp.lives} ${plural(cp.lives, 'life', 'lives')}, ${cp.shots} ${plural(cp.shots, 'shot')}.`;
        game._report(text);
      },
      status() { return `The Cursed Park. Free park. ${Math.max(0, Math.trunc(game.timeLeft))} seconds.`; },
    };
    this.state = PK_STATE;
    this._syncRoom();
    this._pkBegin({ chaos: false, park: 1 + cp.defeats, count: 5, free });
  },

  _cpFreeParkEnd() {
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
  _cpChaosDestroyed() {
    this.timeLeft += CP_CHAOS_TIME;
    this.thirtySecAnnounced = this.timeLeft <= 30.0;
    const step = this._announceStep();
    this.nextAnnounceTime = Math.floor((this.timeLeft - 1) / step) * step;
    this.lastBeepSecond = -1;
  },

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
    cp.clock += dt;
    cp.grace = Math.max(0, cp.grace - dt);
    if (cp.chaos) {
      // The chaos clock (which waits once the exit is open: chaos.js _chaosExitOpen). (Bug sweep, 6 December
      // 2026: and in the moment between the wizard's fall and his exit sounding, as the level is won; as
      // Toy Memory's hold after its last box.)
      const won = cp.wz && cp.fight && cp.fight.down && !cp.exit;
      // (9.1.22, Russell, 16 December 2026: the clock stops while a character speaks) The wizard's words in a
      // Chaos Wizard or Spell Dodge stage: he never casts while he speaks, so the chaos clock waits for him too.
      const speaking = cp.wz && !!cp.speaker && this._cpWizardTalking();
      if (!won && !speaking && this._advanceTimer(dt)) return;
      if (this.state !== cp.state || this.cp !== cp) return;
      if (cp.exit) { if (this._cpLevelExit() < 3.0) this._cpLeaveByExit(); return; }
    }
    this._cpUpdateSpeaker(dt);
    if (this.cp !== cp) return;
    // (8.3.4) An extra life's news, once the wizard has had his word.
    if (cp.lifeNews && !cp.speaker) { cp.lifeNews = false; this._cpExtraLife(true); }
    if (cp.wait) { cp.wait.t -= dt; if (cp.wait.t <= 0) { const f = cp.wait.then; cp.wait = null; f(); } return; }
    if (cp.under) { this._cpUpdateUnder(dt); return; }
    if (cp.brk) { this._cpUpdateCarts(); this._cpUpdateBreak(dt); return; }
    if (cp.fight) { this._cpUpdateFight(dt); if (this.cp !== cp || cp.done) return; }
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
    const f = cp.fight;
    const toGo = f ? Math.max(0, f.need - f.hits) : 0;
    if (cp.ult) {
      // (8.4.38) Ultimate's final round.
      const u = this.ut || { hp: 0, points: 0 };
      this._report(!f || f.down ? 'The wizard is defeated.' : `The wizard. ${toGo} ${plural(toGo, 'hit')} to go. ${u.hp} health. ${cp.shots} ${plural(cp.shots, 'shot')}. ${u.points} ${plural(u.points, 'point')}.`);
      return;
    }
    // (9.1.18) Spell Dodge: bolts dodged, lives; in Chaos, the dodges still to go.
    if (cp.sd && cp.chaos) {
      const left = Math.max(0, cp.sd.need - cp.sd.dodged);
      this._report(cp.exit || left <= 0 ? 'All dodged.' : `${left} ${plural(left, 'bolt')} to dodge.`, true);
      return;
    }
    if (cp.sd) {
      this._report(`Spell Dodge. ${cp.sd.dodged} ${plural(cp.sd.dodged, 'bolt')} dodged. ${cp.lives} ${plural(cp.lives, 'life', 'lives')}.`);
      return;
    }
    if (cp.wz && cp.chaos) {
      this._report(cp.exit || !f || f.down ? 'The wizard is down.' : `${toGo} ${plural(toGo, 'hit')} to go. ${cp.shots} ${plural(cp.shots, 'shot')}.`, true);
      return;
    }
    if (cp.wz) {
      let text = `Round ${cp.level}.`;
      if (cp.brk) { const s = Math.max(0, Math.ceil(cp.brk.t)); text += ` Break, ${s} ${plural(s, 'second')}.`; }     // (8.4.47: "1 second")
      else if (f && !f.down) text += ` ${toGo} ${plural(toGo, 'hit')} to go.`;
      text += ` ${cp.lives} ${plural(cp.lives, 'life', 'lives')}. ${cp.shots} ${plural(cp.shots, 'shot')}. ${cp.score} ${plural(cp.score, 'round')} won.`;
      this._report(text);
      return;
    }
    if (cp.chaos) {
      const left = this._cpAlive().length;
      this._report(cp.exit ? 'All rides down.' : `${left} ${plural(left, 'ride')} hunting. ${cp.shots} ${plural(cp.shots, 'shot')}.`, true);
      return;
    }
    let text = `Level ${cp.level}.`;
    if (cp.brk) { const s = Math.max(0, Math.ceil(cp.brk.t)); text += ` Break, ${s} ${plural(s, 'second')}.`; }     // (8.4.47: "1 second")
    else if (cp.fight) text += ' The wizard.';
    else { const left = this._cpAlive().length; const more = this._cpToCome(); text += ` ${left} ${plural(left, 'ride')} hunting.`; if (more) text += ` ${more} to come.`; }
    text += ` ${cp.lives} ${plural(cp.lives, 'life', 'lives')}. ${cp.shots} ${plural(cp.shots, 'shot')}. Score ${cp.score}.`;
    this._report(text);
  },

  _cpSilence(cp) {
    for (const r of cp.rides) { if (r.voice) r.voice.stop(); if (r.rush && r.rush.voice) r.rush.voice.stop(); if (r.bell) { try { r.bell.stop(); } catch (e) { /* gone */ } } }
    for (const c of cp.carts) if (c.voice) c.voice.stop();
    if (cp.incant && cp.incant.voice) cp.incant.voice.stop();
    if (cp.fight && cp.fight.aura) cp.fight.aura.stop();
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
    for (const stem of [...CP_RECORDINGS, PK_STAIRS, PK_BUCKET_FILL, PK_WAVES_LOOP, PK_RUSH]) this.audio.pins.delete(`cursed:${stem}`);
  },
};

// ------------------------------------------------------------------ help
const HELP_SECTIONS = [
  ['The Cursed Park', [
    { title: 'The Cursed Park', sound: null, desc: 'The Cursed Park, new in 8.3.0, is the Water Park\'s dark twin, under Dark Modes on the main menu. A wizard has cursed the park. The music, the splashing and the children are gone: there is only silence, and the rides have come alive to hunt you, each attacking the way it works in the Water Park. You carry a pistol that shoots lightning. One hit destroys a ride, with a clap of thunder. There is no clock: you have three lives, and every hit costs one. The park is endless, in levels, with more rides hunting you at once and faster in every level. A ride that is not hunting you makes no sound at all, so everything you hear is after you. A fence runs all around the park, and buzzes if you walk into it. You turn and walk as in every walking mode (see General Turning). Double tap for the level, the rides still hunting, your lives, your shots, your score and the way you are facing.' },
    { title: 'The Cursed Park The Lightning Pistol', sound: null, desc: 'Turn until a ride is centred, and fire with a two-finger tap or Space. A shot takes the nearest ride within about 50 degrees either side of straight ahead, however far away it is. A hit is the pistol\'s crackle, then a thunderclap close by, on the side of the ride, however far away it is: it is destroyed and never comes back. A miss is the crackle alone, and the shot is gone. You begin with five shots, and there is no limit to how many you can hold. Shots come in lightning cartridges, found by the game\'s usual cartridge beacon, each holding one or two shots: walk onto one to take it, and an electric charge-up tells you the shots are yours; the voice does not say how many you have, so double tap when you want to know. A destroyed ride sometimes leaves shots behind too. With no shots, the pistol clicks.' },
    { title: 'The Cursed Park The Rides', sound: null, desc: 'The water slide is heard by its staircase beacon. It closes in, then rushes at you down its chute, straight at the spot where you stood when its rush began, and it gets there just as its sound reaches the bottom and splashes, about three seconds later. Step aside before the splash: one step to either side is enough. Step aside, one step to either side is enough, or shoot it first. The tipping bucket drifts toward you as it fills, louder as it fills. When it is nearly full it stops, and its bell counts down, three bells one second apart, and then it dumps: be well clear of it by then. On the first levels it fills slowly, about half as fast as in the Water Park. The wave pool rolls toward you and sends its waves: you hear each one rise, and then break. Stand still as it breaks, and it washes past; take a step just as it breaks, and it knocks you down. A duck circles you a moment, quacking, then flies straight at you: shoot it before it arrives. The diving pool cannot move, so its water spreads out toward you instead: you hear someone bouncing on its diving board at its centre, and the water lapping at its edge, the edge drawing closer. If it reaches you, you are pulled under. Hold your breath, listen for the bell, and swim up to it before your breath runs out, or lose a life. Shoot the pool\'s centre, its diving board, to destroy it.' },
    { title: 'The Cursed Park Levels and Breaks', sound: null, desc: 'Level one has four rides to destroy, and every third level brings one more, with no limit. They do not all come at once: they wake one after another, the next a moment after you destroy one, each somewhere around you, about ten steps away. Which ride comes next is down to chance, but every kind comes once before any comes again, and never the same kind twice in a row. There are five kinds, so once more than five hunt you at once, two of a kind can hunt you together. On levels one to three one ride hunts you at a time, on levels four to six two at a time, seven to nine three, ten to twelve four, thirteen and fourteen five, and from then on one more every fifth level, after each of the wizard\'s fights, with no limit: six from level fifteen, seven from level twenty, ten from level thirty five. From level fifteen, so that so many at once never grow too loud, the whole park plays a little quieter, and each ride\'s own sound is quieter the more of them hunt you; their warnings, the slide\'s rush, the bucket\'s bells and a wave breaking, are as loud as ever. The voice does not say when a new level begins, so that nothing breaks the silence: a double tap tells you the level, how many rides are hunting and how many are still to come. The rides grow faster every level until level ten, when they are still a little slower than a walk, and keep that speed from then on. The bucket\'s filling and the waves stop tightening at level ten too. When every ride of a level is down, a break of twenty-five seconds follows (forty before the wizard\'s fight), with two or three cartridges, one at a time: a cartridge appears within about ten steps of you, on the open side of you, never against the fence, and when you take it, the next appears, until the break has given all it holds. Collect what you can. There is no war horn. During a level, a cartridge appears only when you hold two shots or fewer, one at a time, somewhere you can reach away from the rides, so you are never left with nothing. And when you have no shots at all, the rides hold back: they stay where they are, and you still hear them, but none of them comes nearer or attacks until you take a cartridge, which is then never more than five steps away. The moment you reload, the hunt goes on.' },
    { title: 'The Cursed Park The Wizard', sound: null, desc: 'The wizard who cast the curse is always watching, and he is impressed by good play, despite himself. When something you do catches his eye, he may give you an extra life: he has a word or two of his own, and when he has finished you hear the heart and the voice says it with your lives, such as Extra life, 4 lives. It is rare, and never more than one in two levels: a level with no life lost, a level with no shot wasted, a close call such as striking the slide in mid rush or the bucket during its countdown, or two rides destroyed within a few seconds of each other. Whether he gives it is down to chance. In every break he casts the curse again: you hear his incantation, quiet at first, rising across the break, and when the crack of magic comes, the next rides wake. Every fifth level he deals with you himself. First he has his say, and while he speaks the pistol only clicks; when he has finished, he appears with a shimmer of magic and his magical aura begins, and one second later his first chant begins; and from then on it marks where he is at all times: aim at it. He circles you, and every five seconds, on a steady beat that hitting him does not delay, his incantation rises for three seconds after two quiet seconds, and a bolt strikes the spot where you stood when it began: be at least three steps away by then. If a chant falls due while he has vanished after a hit, it begins from where he vanished. The height of his incantation is the moment to strike. A hit in the last second of his incantation, when it is at its loudest, breaks the spell: you hear it shatter, and no bolt comes that time. If it is your first hit of that chant, it counts as three hits. A hit earlier in his chant is a mistake: it counts as one, but it does not stop his spell, so you must still get clear. He does not vanish then, but stays where he is, his aura still playing, so you can hit him again; after a mistake every hit counts as one, and one at the height still breaks the spell. When his bolt strikes, his aura stops and he vanishes with a crack, and he appears somewhere else a second later. A hit between his chants counts as one. So the best way to fight him is to hear the incantation begin, walk your three steps away, turn to his aura, and fire as the chant peaks. He never chants while he speaks: a chant under way when he starts a line is dropped, with no bolt, and the next begins the moment his line is done, so he cannot be chased away before it starts. Hit him while he is speaking and the blow cuts his line short. Each hit is a thunderclap close by, and makes him cry out. A hit between his chants, or one that breaks his spell, also makes him vanish with a crack and appear somewhere else, so find him again. Now and then a ride hunts you too, to distract you. The break before his fight is forty seconds long, and has six to eight cartridges, one at a time as in every break. Beat him and he gives you five shots, and the curse lifts for eighty-five seconds: the Water Park comes alive around you, and its attractions are as they always are, though nothing can hurt you: a mistake, such as being caught under the tipping bucket, only brings the whistle, and no time is lost. For its last fifteen seconds you hear his incantation rising over the attractions, louder than in a break. Each attraction you complete gives two shots, with the charge-up, and now and then a life. Then the curse returns, and so does he, every fifth level for as long as you last: stronger each time until his sixth fight, at level thirty, and from then on as strong as he gets: ten hits at level five, then fourteen, eighteen, twenty, twenty four, and twenty eight from level thirty on.' },
    { title: 'The Cursed Park Score', sound: null, desc: 'Your score is the rides you destroy, and The Cursed Park has its own high score board. When your last life is gone, the run is over.' },
    { title: 'The Cursed Park in Chaos Mode', sound: null, desc: 'Chaos Mode has Cursed Park stages too, which you know by the silence and the rides coming at you. There is no wizard there. One ride hunts you the first time in a run, and one more each time the stage comes up, up to five. Each hit costs 25 health. The chaos clock runs, and only a destroyed ride adds time: five seconds each. Your lightning shots are kept for the whole Chaos run, five to start, separate from every other kind of ammo, and cartridges work as in the mode: with no shots at all, the rides hold back until you take one, though the chaos clock keeps running. When the last ride is down, the bell rings, the exit sounds, and the chaos clock waits until you reach it. Double tap for the rides still hunting and your shots, then your health, the clock and the points.' },
  ]],
];

const HELP_DEMOS = [
  ['Demos, The Cursed Park', [
    { title: 'The Cursed Park Demos', sound: null, desc: 'The sounds of The Cursed Park.' },
    { title: 'Lightning Pistol', sound: CP_CRACKLE, desc: 'The pistol\'s crackle: a shot fired.' },
    { title: 'A Ride Destroyed', sound: AB_THUNDERS[0], desc: 'A thunderclap: your lightning hit, and the ride is gone.' },
    { title: 'Lightning Cartridge', sound: CP_CART, desc: 'The cartridge beacon: walk onto it for one or two shots.' },
    { title: 'Charge Up', sound: CP_CHARGE, desc: 'Lightning shots gained.' },
    { title: 'The Slide Rushing', sound: PK_RUSH, desc: 'The water slide rushing at you: step aside.' },
    { title: 'The Bucket\'s Count', sound: PK_BUCKET_BELL, desc: 'The bucket\'s bell, counting three, two, one before it dumps.' },
    { title: 'A Wave Breaking', sound: PK_WAVE, desc: 'A wave rising and breaking: stand still as it breaks.' },
    { title: 'A Duck', sound: PK_QUACK, desc: 'A duck flying at you.' },
    { title: 'The Diving Board', sound: PK_BOARD, desc: 'The diving pool\'s centre: aim here.' },
    { title: 'A Life Lost', sound: CP_HURT, desc: 'A ride caught you.' },
    { title: 'The Wizard\'s Incantation', sound: CP_INCANT, desc: 'The wizard re-casting the curse in a break, and rising before each of his bolts.' },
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
    if (cp.chaos) { const s = Math.trunc(game.timeLeft); game.tts.speak(`${s} second${s === 1 ? '' : 's'} remaining.`, { interrupt: true }); return; }
    if (cp.brk) { const s = Math.max(0, Math.ceil(cp.brk.t)); game.tts.speak(`Break, ${s} ${plural(s, 'second')}.`, { interrupt: true }); return; }     // (8.4.47: "1 second")
    game.tts.speak(`No clock here. ${cp.lives} ${plural(cp.lives, 'life', 'lives')}.`, { interrupt: true });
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
  reset,
  update(game, dt) { game.updateCursed(dt); },
  input: cpInput,
  stopAll(game) { if (game.cp) game._cpStopAll(); },
  paused(game, on) { game._cpPaused(on); },     // (8.4.30)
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
    return `The Cursed Park. Level ${cp.level}. ${cp.lives} ${plural(cp.lives, 'life', 'lives')}. ${cp.shots} ${plural(cp.shots, 'shot')}. Score ${cp.score}.`;     // (8.4.47: "1 life", "1 shot")
  },
  boards: [{ key: BOARD, label: 'The Cursed Park', fmt: (v) => `${v} ${v === 1 ? 'ride' : 'rides'}` }],
  help: { sections: HELP_SECTIONS, demos: HELP_DEMOS },
};
