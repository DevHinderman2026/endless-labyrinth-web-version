// The sound engine: the desktop game's mixer, rebuilt on the Web Audio API.
//
// On Windows every sound plays on a pygame channel with a left and a right level,
// and alongside it two more copies: its echo in the room the player is in, and
// its dull "behind you" copy, faded in as the thing goes behind the player. Here
// each playing sound is a Voice that does exactly the same. The levels follow
// the desktop's PairedChannel to the letter (see sound-rules.js, which is made
// from the desktop code). The dull copies come ready made in the sound packs, made
// by the desktop's own code; the echo is made live by a convolver loaded with the
// desktop's own room impulse responses.

import { RULES } from './sound-rules.js';
import { loadPacks } from './packs.js';
import { reverbIsLoop } from './modes/events/sounds.js';

// The rate of the recordings in the packs (their frame counts are at this rate). Since
// web 7.0.0 the engine runs at the device's own rate (see newContext), and every recording
// is converted to it once, when decoded.
const RATE = 44100;
export const SRC_RATE = RATE;
// Ultimate Mode (web 2.0.0) hears the world in binaural 3D: the browser's
// HRTF panner. In that mode (AudioEngine.spatial) every sound played with a
// position goes through a panner, its echo goes to the bus of the area it is in,
// and the whole world passes through one gain and one low-pass filter, so a
// regeneration can fade it out and in and the compass can muffle it. The compass
// beep and the voice's own tones are played 'direct', past that filter. Every
// other mode is untouched: without spatial, nothing below is used.
//
// Web 5.0.0: every mode is heard in binaural 3D (AudioEngine.binaural). The
// modes still work out a left and a right level for each thing exactly as the
// desktop does (one side full, the other lowered by how far to the side the
// thing is) and say how far behind you it is. From those two the engine knows
// which way the thing lies, and places it there with the same HRTF panner
// Ultimate Mode uses, at the loudness the mode gave it. Nothing in a mode's own
// rules changes. In a mode that turns (AudioEngine.turns, js/turning.js), the
// listener turns (setFacing) and every placed sound sweeps round with it; the
// backgrounds turn too (a wide recording: see Voice._branch).
const MUFFLE_OPEN_HZ = 20000;
const MUFFLE_CLOSED_HZ = 650;
// Recordings longer than this are decoded only when they are about to play, and
// let go when they have not been used for a while, so a phone never holds every
// drone in memory at once.
const BIG_FRAMES = RATE * 6;
// A wide recording placed in the world's west and east (Voice._branch, web 4.1.0):
// what the two panners take off it, put back (measured with noise: 0.135 against
// 0.174 plain, facing north; a drone's low notes lose less, so a little under).
const WIDE_GAIN = 1.2;
// (Web 6.1.0, the Fable review; Russell, 19 November 2026: static riding the elevator
// up from Island Mode's seabed.) WIDE_GAIN was set with noise, whose two sides have
// nothing in common. A recording whose two sides are much alike and deep, as the
// seabed's water is, comes out of the two panners far louder than it was made to be:
// "underwater" by 6.8 decibels, more than twice as loud, and at Island Mode's level
// its peaks alone were over the top (1.12 of full scale, before anything else was
// played). So through every dive the limiter was holding the whole game down, and
// with the strokes, the beacons and the elevator on top it could not hold it all.
// Such a recording is trimmed back here to the loudness it has played plain (as it is
// in the Windows game, and was here before backgrounds turned). Outside Ultimate
// Mode only: Ultimate's own levels were set by ear with its backgrounds already wide.
// (Measured: the same recording rendered plain and wide, facing north and east.)
const WIDE_TRIM = { underwater: 0.46 };
// (9.1.6; Russell, 14 December 2026: "Should there also be one speaker in front as well", "I want it
// baked in".) Four speakers, not two. A wide background had its left side in the west and its
// right side in the east, and nothing in the north or south: facing east or west both speakers
// stood straight ahead and straight behind, and the room narrowed to the middle of the head. Now
// the left side is heard from the north as well and the right side from the south, each a moment
// later (WIDE_BACK_DELAYS, seconds: the north, the south), as a room's front and back walls give
// a sound back. The same moment of the recording, not another: a background with a tune, a beat
// or a clock's tick would be heard twice out of step from a copy half a loop on. So short a wait
// is not heard as an echo; it only keeps the two pairs from being one sound.
// The north and south speakers play at half the level of the west and east (WIDE_BACK_LEVEL).
// At the same level the room was widest facing east or west and narrowed facing north, where
// every run begins, more than it gained: the two speakers ahead and behind are heard alike by
// both ears. Measured, how alike the two ears' sound is between 500 and 4000 hertz (1: one
// sound in the middle of the head), facing north, north-east, east, over all 112 looping
// backgrounds: with two speakers 0.15, 0.26, 1.00; with the north and south at half 0.35,
// 0.13, 0.61. (At the same level, on 38 of them: 0.67, 0, 0.14, against 0.25, 0.34, 1.00.)
// So facing north it is nearly as wide as it was, and facing east it is no longer one sound.
// With four speakers playing, what they share is turned down (WIDE_FOUR) so that the
// background is as loud as it was with two (measured: the looping backgrounds of the game
// rendered through two speakers and through four, at three to five facings. At 0.85: the
// whole sound 0.1 decibels under two speakers facing north, the deep part the same to 0.01,
// 500 to 4000 hertz 0.1 under, above 4000 hertz 1.3 under; so a little over, 0.87.
// tests/web916.mjs renders it again with noise).
// The north and south speakers are added a moment after the sound begins (WIDE_BACK_AFTER) and
// brought in over WIDE_BACK_FADE: in a mode that turns every looping sound begins as a wide one
// until the mode gives it a direction (a beacon, an enemy), and those must not each make two
// more panners for one frame. In the 3D worlds a wide background is asked for by name
// (AudioEngine.play's `wide`), so there the four are there from the start.
// The background's dull copy keeps two speakers (it is silent for a sound with no place), and
// its echo, like every looping sound's, is heard all round and does not turn (9.1.7, Voice._branch).
// Only what lies above WIDE_BACK_FROM (hertz) goes to the north and south speakers, and only
// that much of the west and east is turned down (a shelf, `wide.shelf`): the deep part of a
// background plays through its two speakers exactly as it always has. A low note reaches both
// ears alike from every side, so from four speakers, two of them late, it would add up or
// cancel by its pitch (one drone's note twice as strong, another's gone); and a deep recording
// whose two sides are alike, as the seabed's water is, came out louder again and woke the
// limiter (tests/island.mjs caught it; see WIDE_TRIM). The deep part carries no sense of side
// to lose: what tells the ears where a sound is lies above it.
// One north speaker and one south speaker serve every wide background playing (WIDE_BACK, kept
// by the mix they play into, as the pool of panners is): they always stand in the same two
// places, and a panner is linear, so one pair hears them all exactly as a pair each would (as
// 6.3.3's shared panner of a sound's clean and dull copies). An HRTF panner is the costliest
// thing in the game's sound: Battle Mode alone has four wide backgrounds at once (its air, its
// drums and the crowd's two copies), which would have been eight more panners; this way the
// whole game gains two, however many backgrounds play.
// (10.0.20; Russell, 23 December 2026: "can we spread it out a little bit more so the speakers are spread out so when you
// actually turn, you can hear more of the room ambience changing". They already stood as far apart as four can; what kept a turn from being
// heard was that the north played what the west played and the south what the east did. He heard three ways side by side and chose the third.)
// Each side of the room has something of its own now:
// - The north and south play another moment of the same recording, half the loop on (`far`, Voice._widen), at 0.8 of the west and east, not
//   half: they are no longer the same sound, so they no longer narrow the room facing north. A bird, a voice or a drip is on one side of
//   the room, and you turn to it or away from it.
// - The two pairs have a tone of their own (WIDE_TONE: decibels at three pitches): what the west and east have more of, the north and south
//   have less of, so that a steady sound with nothing in it to turn to, water or wind, changes too.
// Music, beats and ticks, and drones whose harmony moves on, would be heard twice out of step: those keep the same moment, a few
// thousandths of a second late, at half level, as they were from 9.1.6 (WIDE_IN_STEP; picked by measuring every background's beat and how well
// its harmony agrees with itself half a loop on). So does any recording not named in WIDE_OWN_MOMENT.
// The levels (WIDE_FOUR, and WIDE_FOUR_STEP for those in step) are set so that a background is as loud as it was: measured on 26 of them.
const WIDE_BACK_DELAYS = [0.011, 0.017];
const WIDE_BACK_FROM = 300;
const WIDE_FOUR = 0.63;
const WIDE_FOUR_STEP = 0.71;
const WIDE_BACK_LEVEL = 0.8;
const WIDE_BACK_STEP = 0.5;
const WIDE_SHIFT = 0.5;              // of the loop: how far on the north and south are
const WIDE_SHIFT_CROWD = 0.25;       // Battle's crowd plays twice already, half a loop apart (game.js BATTLE_CROWD_COPY): a quarter on, all four are different moments
const WIDE_SHIFT_LEAST = 5;          // seconds: a loop shorter than this keeps the same moment
const WIDE_TONE = [[600, 5], [1800, -5], [5000, 5]];     // hertz, decibels for the west and east (the other way about for the north and south)
const WIDE_TONE_Q = 0.9;
const WIDE_OWN_MOMENT = /^(?:lab_\d|tow_\d|island_\d|bat_(?:01|03|06|07|10)_|evt_amb_|event_amb_(?:cathedral|night)|underwater$|wp_park$|tm_ambience$|vc_air$|vc_lava$)/;
const WIDE_IN_STEP = /clock|organ|strings|monastery|witch|choir|graveyard|haunted_space|amb_space$/;
export function ownMoment(name, seconds) {
  const stem = String(name).replace(/^event_(?:amb|sting|sfx)_file_/, '');
  return seconds >= WIDE_SHIFT_LEAST && WIDE_OWN_MOMENT.test(stem) && !WIDE_IN_STEP.test(stem);
}
// A pair's tone: in at the first, out of the last.
function wideTone(ctx, sign) {
  const list = WIDE_TONE.map(([hz, db]) => { const f = ctx.createBiquadFilter(); f.type = 'peaking'; f.frequency.value = hz; f.Q.value = WIDE_TONE_Q; f.gain.value = db * sign; return f; });
  for (let i = 1; i < list.length; i++) list[i - 1].connect(list[i]);
  return { list, first: list[0], last: list[list.length - 1] };
}
const WIDE_BACK_AFTER = 0.25;
const WIDE_BACK_FADE = 0.3;
const WIDE_BACK = new WeakMap();    // the mix -> { north, south, dn, ds, sides, users }
// (9.1.7) A looping sound's echo played all round (Voice._branch), against the same echo through the
// two wide speakers as it had been: the speakers made it louder, by an amount of its own for each echo
// (measured on the 165 echoes of the labyrinth, the arena, the tower and the cathedral: 1.03 to 2.68
// times, the middle one 1.25; the deep ones most, since a low sound reaches both ears from both
// speakers and adds up). Russell's choice: as loud as it was. So each echo is turned up by its own
// amount, worked out from its spectrum as it is made (js/wetworker.js `round`: within a decibel of the
// measured figure for 158 of the 165, half a decibel on the whole); ECHO_ROUND stands in for an echo
// that came without one.
export const ECHO_ROUND = 1.25;
export const WIDE_SPEAKERS = { gain: WIDE_GAIN, four: WIDE_FOUR, back: WIDE_BACK_LEVEL, step: { four: WIDE_FOUR_STEP, back: WIDE_BACK_STEP }, shift: WIDE_SHIFT, tone: WIDE_TONE, q: WIDE_TONE_Q, delays: WIDE_BACK_DELAYS, from: WIDE_BACK_FROM, after: WIDE_BACK_AFTER, fade: WIDE_BACK_FADE };   // (for the tests)
const BIG_KEEP = 3;
// A looping sound's own echoes (see _loopWet) are kept up to this many bytes.
const LOOP_WET_KEEP = 32e6;
// The end of the chain (web 5.1.0, Russell, 12 November 2026: distortion and
// stutter, most of all on a crowded seabed). Everything the game plays passes
// through one gain and then a gentle limiter, so however many sounds come in at
// once the total never goes over the top and clips:
// - MASTER_LEVEL: the whole game a little quieter, so the limiter seldom has
//   anything to do. Ultimate Mode keeps its own level (MASTER_LEVEL_3D, as it
//   was), since it is not part of this update.
// - LIMITER: a compressor set as a soft limiter, only peaks near the top are
//   held down; below its threshold it does nothing at all.
const MASTER_LEVEL = 0.85;
// (Web 6.3.3, Russell, 21 November 2026: the iPhone static, still there after 6.3.1.)
// Measured at the output in a world of Ultimate Mode and Chaos: before the limiter the
// peaks reached 1.4 to 2.2 of full scale, and the limiter was holding the whole game down
// by 4 to 8 decibels much of the time, and still let a few samples out over full scale,
// which clip: a limiter that hard at work crackles on the edges of every sound. And the
// browser's compressor quietly adds a makeup gain of its own (1.1475, about 1.2 decibels,
// measured: the spec's DynamicsCompressor does it), so "below its threshold it does nothing
// at all" was never true: everything came out louder, and nearer the top. Now the makeup
// gain is undone after it (LIMITER_TRIM), and Ultimate Mode's level comes down to every
// other mode's: the game is about 1 decibel quieter, Ultimate and Chaos's worlds about 2.5,
// and the limiter seldom has anything to do (Russell chose this, knowing it is quieter).
const MASTER_LEVEL_3D = 0.85;                     // (was 1.0)
// (Web 8.2.0, Russell, 27 November 2026: "the static still keeps coming back ... I don't know
// if there's too many sounds coming in one channel or if the channel is being overloaded".)
// Measured over five-minute runs: in Battle Mode the game's sounds added together went over the
// top much of the time (peaks 1.3 to 1.6 of full scale, the limiter at work 40 to 85 percent of
// the time), in Driving up to 3.3 (the limiter at work up to all the time, holding the game down
// by up to 10 decibels, and a few samples still over the top). A limiter that quick (2 ms) at
// work that much crackles on loud, deep sounds. Now the modes that overloaded play quieter
// (LOUD_MODE_TRIM), so it seldom works there at all, and it lets go more slowly (a quarter second,
// so it does not pump) and takes hold a little less abruptly (3 ms). (Slower than that was tried
// and measured: 8 ms reaches past the limiter's own 6 ms look-ahead, so the start of a sudden loud
// sound, The Abyss's thunder or glass, got through, and samples went over the top, 19 of them in
// four minutes of The Abyss; at 5 ms a burst 6 decibels over the top still got through. At 3 ms it
// comes out under 0.98 of full scale (0.94 at 2 ms).)
const LIMITER = { threshold: -3, knee: 3, ratio: 20, attack: 0.003, release: 0.25 };   // (8.2.0: was attack 0.002, release 0.15)
const LIMITER_TRIM = 1 / 1.1475;                  // undoes the compressor's own makeup gain
// (8.2.0) Battle Mode, Driving, and their Chaos levels play about 3 decibels quieter: every
// sound of the game passes through one more gain, the mix (AudioEngine.mix), on its way to the
// master, and that gain is LOUD_MODE_TRIM in those modes (every sound alike, so nothing changes
// against anything else). The game says which mode it is in, frame by frame (setLoud); every
// other mode is as it was. Bella's voice goes to the master itself (js/voice.js), past the mix,
// so she is exactly as loud as before, in every mode (Russell set the voice's levels by ear).
export const LOUD_MODE_TRIM = 0.708;
// (8.2.0) A fresh sound engine in the middle of a run (game.js freshSoundDue): the loops
// cross over from the old engine to the new one over this many seconds, instead of being
// cut in one and started in the other, which clicked.
export const FRESH_CROSSFADE = 0.04;
// Outside Ultimate Mode, a one-shot stopped to make room for a newer one is faded
// out over this many milliseconds instead of being cut, which clicked.
const CULL_FADE_MS = 40;
// How far a placed sound's direction must move before its panner is moved again
// (the cosine of about half a degree). Telling a panner again and again where it
// already is kept the browser's audio thread busy for nothing, frame after
// frame, for every sound at once.
const PLACE_SAME = Math.cos(0.5 * Math.PI / 180);
const PLACE_SOON = Math.cos(3 * Math.PI / 180);   // (a turn of the direction smaller than this waits for SEND_GAP)
// (Web 6.2.0, Russell, 20 November 2026: on an iPhone, in any mode, a slight static
// crept onto the edges of every sound the longer he played; pausing cleared it, and
// after resuming it stayed clear for a while, then came back.) A panner's place and
// the listener's facing were glided with setTargetAtTime, a glide that never ends:
// it only ever creeps closer to where it is going. While any glide is open, the
// browser works out that panner's direction afresh for every single sample instead
// of once per slice of sound, the costliest thing an HRTF panner can do; and an
// open glide on the listener does that to every panner at once. Each sound that had
// moved once, and the listener after the first turn, stayed that way for good, so
// the phone's audio thread fell further behind until it began to crackle. Only an
// instant placement closed the glides: resuming from a pause puts the held beacons
// down at once, which is why the static cleared then. Now each move is a short
// straight glide that ends (the same sweep, without a zip), after which the panner
// is back to its cheap, once-a-slice work until it moves again.
const PLACE_GLIDE = 0.06;        // seconds: a placed sound's move (was a 0.02 time constant, about the same sweep)
const FACE_GLIDE = 0.045;        // seconds: the listener's turn (was a 0.015 time constant)
// (Web 6.3.0, Russell, 20 November 2026: the static still came back the longer he
// played, in Chaos mode especially, and pausing the game made it vanish.) Two causes.
// First, a sound's panner was never let go: when a sound ended, the nodes feeding
// its panner were disconnected, but the panner itself stayed connected to the mix,
// so every placed sound ever played stayed in the audio graph for good; a five
// minute Chaos run left about 1,300 of them for the audio thread to visit in every
// slice of sound. A finished sound now lets go of all of it. Second, every sound's
// levels, and in the 3D worlds its place, were sent to the audio thread in every
// frame, sixty times a second: about 8,000 changes a second in a world, each one
// taken under a lock the audio thread also needs. Pausing stopped the frames, which
// is why the static vanished then. A change too small to hear (LEVEL_SAME) is now
// not sent, and a small one waits until a thirtieth of a second has passed since the
// last (SEND_GAP), in every mode, the worlds included.
const LEVEL_SAME = 0.005;        // of a level: a change smaller than this is not sent (about 0.04 decibels)
const SEND_GAP = 1 / 30;         // seconds: the least time between two small changes to one gain or panner
const SEND_BIG = 0.05;           // of a level: a change at least this big is sent at once
// (Web 6.3.7, Russell, 22 November 2026: "static still shows up from time to time, and
// pausing clears it".) A sound's levels were still sent as setTargetAtTime, the kind of
// glide 6.2.0 took off the panners' places: one that never ends. Two costs, for as long
// as the sound lives. A gain with an open glide is worked out afresh for every sample.
// And a level glided to nothing only ever creeps toward it and never is nothing, so the
// browser cannot tell that the branch has gone silent, and everything after it, the
// HRTF panner above all, goes on doing its full work on a sound nobody can hear: a
// beacon out of earshot, and the dull copy of everything in front of you (its own
// panner, outside Ultimate Mode), about half of all the panners in a busy battle.
// Holding those sounds stopped their sources, which is silence the browser can see:
// the static cleared on a pause. Now every level change is a short straight glide that
// ends on the level itself; nothing is left open, and nothing is nothing.
const LEVEL_GLIDE = 0.012;       // seconds: a level's change (was a 0.008 time constant)
const SEND_GLIDE = 0.12;         // seconds: an echo send's, and the master level's (was a 0.05 time constant)
// (Web 7.1.5, Russell, 23 November 2026: "it keeps coming back ... I believe it's because of
// something not being cleared ... the pause menu is always stopping it".) Nothing in the
// game's sound piles up any more: over long runs the nodes the sound thread visits stay a
// few hundred, and no setting's list of scheduled changes grows past a handful, by Safari's
// own rules for keeping them (tested in Chromium, both). What a pause stops is movement. An
// HRTF panner works in one of two ways. While nothing about it is gliding, it works out the
// way its sound lies once a slice of sound (128 samples). While its place is gliding (the
// sound or you walking) or the listener's facing is (you turning: every panner at once), it
// works the way out afresh for every one of the 128 samples, the costliest sum it does, and
// then uses only the first of them: the HRTF itself is chosen once a slice either way (Safari's
// PannerNode and Chromium's alike). Measured in Chromium, sixteen panners: 3.4 percent of a
// core with nothing moving, 22 percent turning or walking. In the game, a pause stops every
// glide at once, which is why the static stopped with it. Now the panners' places and the
// listener's facing are worked out once a slice (their automation rate is 'k-rate'): what is
// heard is the same to within a millionth (tests/web715.mjs renders both). The sixteen panners
// turning or walking: 5.7 percent, a quarter. Battle Mode turning: 24 percent before, 12 now,
// against 8 standing still. (A browser that will not have it keeps the old way.)
const PANNER_PARAMS = ['positionX', 'positionY', 'positionZ', 'orientationX', 'orientationY', 'orientationZ'];
const LISTENER_PARAMS = ['positionX', 'positionY', 'positionZ', 'forwardX', 'forwardY', 'forwardZ', 'upX', 'upY', 'upZ'];
function perSlice(owner, names) {
  if (!owner) return owner;
  for (const k of names) {
    try { if (owner[k] && owner[k].automationRate !== 'k-rate') owner[k].automationRate = 'k-rate'; } catch (e) { /* kept per sample, as before */ }
  }
  return owner;
}

// One speaker of a wide background (Voice._branch, AudioEngine.wideBack): an HRTF panner with
// no roll-off of its own, to be stood a step from the listener.
function widePanner(ctx) {
  const p = ctx.createPanner();
  p.panningModel = 'HRTF';
  p.distanceModel = 'linear';
  p.refDistance = 1;
  p.maxDistance = 10000;
  p.rolloffFactor = 0;
  perSlice(p, PANNER_PARAMS);    // (7.1.5: see PANNER_PARAMS)
  return p;
}

// A glide that ends: from where the parameter is now, straight to v.
const STOP_FADE = 0.008;     // (10.0.21) seconds over which a stopped sound is brought to nothing (Voice._softStop)

function glideTo(p, v, now, secs) {
  p.cancelScheduledValues(now);
  p.setValueAtTime(p.value, now);
  p.linearRampToValueAtTime(v, now + secs);
}

function clamp(v, lo, hi) { return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : (v > hi ? hi : lo); }     // (10.0.22: never NaN, which the browser refuses)

// ---------------------------------------------------------------- one channel for a placed sound
// Web 6.0.0 (Russell, 19 November 2026): every sound heard from a place in the
// world (a beacon, a bell, a credit, an exit, a creature, an enemy, anything the
// game puts somewhere) plays a one-channel copy of its recording. The browser's
// HRTF panner hears a two-channel sound as two: its left side goes to the left ear
// and its right side to the right ear, wherever the thing is, so a recording that
// leans to one side, drifts from side to side, or is wide pulled the thing it
// belonged to off its place. The copy is made here, in memory, the first time the
// sound is placed, as loud as the recording (the power of its two sides), and kept
// for as long as the recording is; the file itself is never changed. A recording
// whose two sides work against each other (added together they lose more than
// MONO_THIN of their power: some of it cancels out, and what is left sounds thin
// and hollow), or that is all on one side, gives the louder side alone instead. Backgrounds, music, menus, the
// player's own footsteps and speech are never placed and stay as they are.
// (This takes in 5.2.0's copies for the events' looping sounds, events/engine.js
// monoCopy, which come here already one channel.)
const MONO_THIN = 0.447;         // a power ratio: three and a half decibels (unrelated sides lose three; more is cancelling)
const MONO_ONE_SIDE = 0.01;      // one side under a hundredth of the other's power (20 decibels): the louder side alone
const MONO_MAX_GAIN = 2.0;
const MONO_PEAK = 0.98;
const MONO_FULL_SCAN = 2 * 44100;    // frames: a recording longer than this is measured on every fourth frame
const MONO_COPIES = new WeakMap();   // recording -> its one-channel copy
const MONO_PLANS = new WeakMap();    // recording -> how the copy was made (for the tests)

// How a recording's one-channel copy is made: { mode: 'same' | 'mix' | 'left' | 'right', gain, lossDb }.
export function monoPlan(buf) {
  if (!buf || buf.numberOfChannels < 2) return { mode: 'same', gain: 1, lossDb: 0 };
  const have = MONO_PLANS.get(buf);
  if (have) return have;
  const l = buf.getChannelData(0); const r = buf.getChannelData(1); const n = buf.length;
  let ll = 0; let rr = 0; let lr = 0; let pm = 0; let pl = 0; let pr = 0;
  // (A long recording is measured on every fourth frame: the same powers, a
  // quarter of the time, so a forty-second background placed for the first time
  // costs a phone as little as it can.)
  const step = n > MONO_FULL_SCAN ? 4 : 1;
  for (let i = 0; i < n; i += step) {
    const a = l[i]; const b = r[i];
    ll += a * a; rr += b * b; lr += a * b;
    const m = a + b > 0 ? a + b : -(a + b); if (m > pm) pm = m;
    const x = a > 0 ? a : -a; if (x > pl) pl = x;
    const y = b > 0 ? b : -b; if (y > pr) pr = y;
  }
  const mean = (ll + rr) / 2;                  // the recording's power, both sides
  const mid = (ll + rr + 2 * lr) / 4;          // the power of the two sides averaged
  let mode = 'mix'; let src = mid; let peak = pm / 2;
  if (mean > 0 && (mid < mean * MONO_THIN || Math.min(ll, rr) < Math.max(ll, rr) * MONO_ONE_SIDE)) {
    mode = ll >= rr ? 'left' : 'right'; src = Math.max(ll, rr); peak = mode === 'left' ? pl : pr;
  }
  let gain = src > 0 ? Math.sqrt(mean / src) : 1;
  gain = Math.min(gain, MONO_MAX_GAIN, peak > 0 ? MONO_PEAK / peak : MONO_MAX_GAIN);
  const plan = { mode, gain, lossDb: mean > 0 && mid > 0 ? 10 * Math.log10(mid / mean) : (mean > 0 ? -99 : 0) };
  MONO_PLANS.set(buf, plan);
  return plan;
}

// A recording's one-channel copy (the recording itself if it is one channel already).
export function monoCopy(ctx, buf) {
  if (!buf || buf.numberOfChannels < 2) return buf;
  const have = MONO_COPIES.get(buf);
  if (have) return have;
  const plan = monoPlan(buf);
  const l = buf.getChannelData(0); const r = buf.getChannelData(1); const n = buf.length;
  const out = new Float32Array(n);
  const g = plan.gain;
  if (plan.mode === 'mix') { const h = 0.5 * g; for (let i = 0; i < n; i++) out[i] = (l[i] + r[i]) * h; }
  else { const c = plan.mode === 'left' ? l : r; for (let i = 0; i < n; i++) out[i] = c[i] * g; }
  const mono = ctx.createBuffer(1, n, buf.sampleRate);
  mono.copyToChannel(out, 0);
  MONO_COPIES.set(buf, mono);
  MONO_PLANS.set(mono, { mode: 'same', gain: 1, lossDb: 0, from: plan.mode });
  monoStats.made += 1;
  return mono;
}
export const monoStats = { made: 0 };

// Recordings with sound on one side only (found in the 6.0.0 mono audit): played
// from a centred one-channel copy everywhere, so both ears hear them.
export const CENTRE_COPY = new Set(['ut_crowd_roar_4', 'ut_crowd_roar_5']);
// (Web 6.3.2, Russell, 20 November 2026: "chimes are basically stereo spread instead
// of at one central point".) A chime, a bell, a ding, a gong or a toll is heard from
// one point, as the Windows game hears its placed ones (its mono_sweep): the
// elevator's, the bus's, every event's pickup (Find the Voice's chime among them),
// an event's bell or gong that starts or ends it, a glass case's chime. Placed, it
// is one point where it rings; played where you stand, one point in the middle;
// until now a stereo recording played where you stood was spread from ear to ear.
// (A background is never made one point: it turns with you, its sides west and east.)
export const CENTRE_CHIMES = ['elevator_ding', 'elevator_arrive', 'ut_bus_chime', 'event_pickup_'];
export const CENTRE_WORDS = /chime|bell|(^|_)ding($|_)|gong|(^|_)toll($|_)/;
const NEVER_CENTRED = /^(event_amb_file_|evt_amb_)/;
export function centred(name) {
  if (!name || NEVER_CENTRED.test(name)) return false;
  return CENTRE_COPY.has(name) || CENTRE_CHIMES.some((k) => name.startsWith(k)) || CENTRE_WORDS.test(name);
}
// (Web 6.3.1, Russell, 20 November 2026: "if the world turns with you, then the
// ambience has to turn".) Every background turns with you in a mode that turns,
// its left side in the world's west and its right side in the east; but these four
// were recorded with their two sides the same, so there was nothing to turn: they
// sounded the same whichever way you faced (three of Standard's eleven labyrinth
// backgrounds among them). Each is given a second side when it is decoded: the same
// recording, a little over a third of the way further on, so the two sides are no
// longer alike and it turns like the rest. (Each is a loop, so starting its second
// side partway through leaves no seam; the files themselves are not changed. The
// Windows game does the same: TWO_SIDED there.)
// (8.2.14, Russell, 28 November 2026: "with the battle toy memory, the ambience does not turn with
// you when you turn".) Toy Memory's fountain (tm_ambience) is a recording with one side only: set
// to turn with you like every background, it had nothing to turn. It is given its second side here
// like the four above.
// (9.1.9, Russell, 14 December 2026: "the park ambience is not two sided, therefore it doesn't work with the four
// speaker model ... in ultimate mode there's a safe zone that has a restaurant-like sound, but it's not two sided ...
// every ambience sound needs to reflect that". He chose to widen them in the game, the files untouched.) Every looping
// background was measured, by how alike its two sides are from 500 to 4000 Hz, where turning is heard (1 is one sound
// in the middle of the head; the game's natural stereo recordings lie between about 0.45 and 0.85). Thirteen more
// had both sides the same (the café and fast-food safe zones, the volcanic cave's air, and others), and seven were
// above 0.9, nearly one-sided: the water park among them. Each now has its right side from further on in the same
// loop, as the five above; a recording with two sides keeps its left side and has its right side moved on. Where a
// recording has a beat or chords, its second side starts where they line up: the clock two seconds on (its tick and
// tock, two seconds a pair), the tribal drums two of their beats on (1.37 seconds each), the ghost choir where its
// sound is most like itself. The value: how far on the right side starts, as a share of the recording's length.
export const TWO_SIDED_SHIFT = 0.37;    // of the recording's length: how far on its second side starts
// (9.1.9) Each is kept as loud as it was: the two sides no longer alike add up a little differently in the four
// speakers (facing north a little louder, facing east a little quieter), so a recording that came out quieter on
// the whole, by its average over the four main ways you can face, is raised by that much (db). Measured through four
// HRTF speakers placed as the game places them, the whole length of each recording (tests/web919.mjs keeps the list).
const S = TWO_SIDED_SHIFT;
export const TWO_SIDED = new Map([
  ['lab_01_cavewind', { at: S }], ['lab_08_waterflow_2', { at: S }], ['lab_09_waterflow_1', { at: S }],
  ['island_06_wind_and_waves', { at: S }], ['tm_ambience', { at: S }],
  // (9.1.9) both sides the same:
  ['vc_air', { at: S }], ['evt_amb_cafe', { at: S }], ['evt_amb_fast_food', { at: S, db: 0.6 }],
  ['evt_amb_cicadas', { at: S, db: 1.7 }], ['evt_amb_forest_night', { at: S, db: 1.3 }], ['evt_amb_marsh_frogs', { at: S, db: 1.1 }],
  ['evt_amb_ship_creak', { at: S, db: 2.5 }], ['evt_amb_spooky', { at: S }], ['evt_amb_summer', { at: S }],
  ['evt_amb_waterfall', { at: S, db: 0.8 }], ['event_amb_cathedral', { at: S, db: 1.6 }], ['event_amb_night', { at: S, db: 0.5 }],
  ['evt_amb_ghost_choir', { at: 0.73 }],
  // (11.9.0, Russell, 1 January 2027: every background two-sided.) The storm as it is heard below the deck of The Ship.
  ['sh_storm_below', { at: S }],
  // (9.1.9) nearly one-sided (above 0.9):
  ['wp_park', { at: S }], ['lab_10_dreary_tunnels', { at: S, db: 0.6 }], ['evt_amb_morning_birds', { at: S, db: 1.4 }],
  ['evt_amb_water_drip', { at: S, db: 0.9 }], ['evt_amb_fireworks', { at: S }],
  ['evt_amb_clock', { seconds: 2.0 }], ['drm_06_tribal_beat', { seconds: 2.745, db: 2.1 }],
]);
export function twoSidedCopy(ctx, buf, how = { at: TWO_SIDED_SHIFT }) {
  if (!buf || buf.numberOfChannels > 2) return buf;
  const n = buf.length;
  const k = how.seconds !== undefined ? Math.round(how.seconds * buf.sampleRate) % n : Math.floor(n * (how.at ?? TWO_SIDED_SHIFT));
  if (k <= 0) return buf;
  const g = how.db ? Math.pow(10, how.db / 20) : 1;
  const out = ctx.createBuffer(2, n, buf.sampleRate);
  const x = buf.getChannelData(0);
  const y = buf.numberOfChannels === 2 ? buf.getChannelData(1) : x;
  const l = new Float32Array(n); const r = new Float32Array(n);
  for (let i = 0; i < n; i++) l[i] = x[i] * g;
  for (let i = 0; i < n; i++) r[i] = y[(i + k) % n] * g;
  out.copyToChannel(l, 0);
  out.copyToChannel(r, 1);
  return out;
}

// (Web 8.2.16, Russell, 28 November 2026: in the Water Park "the carnival music starts out
// extremely loud for about two seconds and it blasts throughout the whole park ... there's also
// about five seconds of pause when the music is done".) Both are in the recording itself
// (wp_organ, the whole of "Carousel Organ" as one loop, 33.7 seconds): after the tune's last
// chord has died away, at 1.4 seconds, come six seconds of the organ's machinery ticking over
// with no music (measured: 30 to 36 decibels down); then the tune's opening, three and a third
// seconds of full organ about 8 decibels louder than everything after it (-11.8 against -19.5);
// then the tune. Heard from across the park, the opening was as loud as the rest is from beside
// the stand. So, as with a one-sided or a two-sided recording, a copy is made when it is decoded,
// and the file itself is not changed:
// - `parts`: the stretches of the recording that are kept, in the order they are played, in
//   seconds of the recording. Here the opening and the tune (7.47 to the end), then the last
//   chord dying away (0 to 1.4): the six seconds without music are left out, so the opening
//   follows the last chord at once, and the loop begins with the opening.
// - `level`: a stretch played at another level: the opening at 0.42 of its own (7.5 decibels
//   down, the level of the tune), coming back up over the breath between it and the tune.
// Where two parts that do not follow on in the recording meet (here only where the loop comes
// round: the chord's end, the opening's start, both near silence), each is faded over `join`.
export const LOOP_CUTS = {
  wp_organ: { parts: [[7.47, 33.697], [0.0, 1.40]], level: { from: 7.47, to: 10.85, gain: 0.42, back: 11.25 }, join: 0.03 },
};
// (Web 8.4.34, Russell, 6 December 2026: "increase the token machine volume by three more decibels,
// so 3 decibels higher than the organ".) In the park both are heard at the same level for the same
// distance (js/modes/park.js PK_MACHINE_GAIN, a level capped at full), so the machine is raised in a
// copy made when it is decoded, as the organ's cut is; the file itself is not changed. In decibels.
export const DECODE_GAIN_DB = { wp_machine: 3 };
export function gainCopy(ctx, buf, db) {
  if (!buf || !db) return buf;
  const k = Math.pow(10, db / 20);
  const out = ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const x = buf.getChannelData(c); const y = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) y[i] = x[i] * k;
    out.copyToChannel(y, c);
  }
  return out;
}
export function loopCutCopy(ctx, buf, cut) {
  if (!buf || !cut || !cut.parts || !cut.parts.length) return buf;
  const sr = buf.sampleRate; const total = buf.length;
  const at = (sec) => Math.max(0, Math.min(total, Math.round(sec * sr)));
  const parts = cut.parts.map(([a, b]) => [at(a), at(b)]).filter(([a, b]) => b > a);
  const n = parts.reduce((sum, [a, b]) => sum + (b - a), 0);
  if (!n) return buf;
  const lv = cut.level || null;
  const l0 = lv ? at(lv.from) : 0; const l1 = lv ? at(lv.to) : 0; const l2 = lv ? Math.max(l1 + 1, at(lv.back)) : 0;
  const gainAt = (i) => {
    if (!lv || i < l0 || i >= l2) return 1;
    if (i < l1) return lv.gain;
    return lv.gain + (1 - lv.gain) * (i - l1) / (l2 - l1);
  };
  const fade = Math.max(1, Math.round((cut.join || 0.03) * sr));
  // Whether one part follows on from the one before it in the recording (a loop's end is
  // followed by its own beginning).
  const follows = (p, q) => q[0] === p[1] || (p[1] >= total && q[0] === 0);
  const out = ctx.createBuffer(buf.numberOfChannels, n, sr);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const x = buf.getChannelData(c);
    const y = new Float32Array(n);
    let o = 0;
    for (let k = 0; k < parts.length; k++) {
      const [a, b] = parts[k];
      const prev = parts[(k + parts.length - 1) % parts.length]; const next = parts[(k + 1) % parts.length];
      const fin = !follows(prev, parts[k]); const fout = !follows(parts[k], next);
      const len = b - a; const f = Math.min(fade, Math.floor(len / 2));
      for (let i = 0; i < len; i++) {
        let g = gainAt(a + i);
        if (fin && i < f) g *= i / f;
        if (fout && i >= len - f) g *= (len - 1 - i) / f;
        y[o++] = x[a + i] * g;
      }
    }
    out.copyToChannel(y, c);
  }
  return out;
}

function sameSides(buf, frames) {
  if (buf.numberOfChannels < 2) return true;
  const l = buf.getChannelData(0); const r = buf.getChannelData(1);
  for (let i = 0; i < frames; i++) if (l[i] !== r[i]) return false;
  return true;
}

// Which sounds a pause holds: every beacon, chime and beep (the desktop's
// PAUSE_BEEP_PARTS and PAUSE_BEEP_NAMES). An event creature's own recording is
// named as a beacon, but it is a creature, and creatures play on.
const PAUSE_BEEP_PARTS = ['beacon', 'prox_', 'elevator_arrive'];
const PAUSE_BEEP_NAMES = new Set(['mk_key',     // (10.0.21: The Monastery's key, the thing you walk to by ear; it went on being shaken through a pause, the Help and the quit question)
  'countdown', 'countdown_high', 'exit_morse', 'health_low', 'diver_tap', 'vent',
  'vent_hint', 'elevator_ding', 'event_pad', 'event_bomb_tick', 'event_falling']);
// (9.1.48, Russell, 22 December 2026: "yes, pause them") What a character is saying waits too, and carries on where it stopped:
// Bella in Story Mode, the museum's characters, the wizard and the characters of World Survival's safe zones.
// And so does an attack or a ride whose sound is all you have to go by, and which stands still with the game: a slide's
// rush, a roller coaster's curve and drop, a wave. (They played out during the pause, and afterwards struck in silence.)
const PAUSE_LINES = ['mu_line_', 'ut_cast_', 'ua_', 'fv_guide_'];     // (10.0.22: Find the Voice's guide too, as in World Survival)
const PAUSE_HELD = new Set(['sm_line', 'cp_wizard_line', 'ut_slide', 'wp_wave', 'wp_coaster_curve_1', 'wp_coaster_curve_2', 'wp_coaster_drop',
  // (10.0.21, the bug hunt) the tower rival's wind-ups, "your only warning": they played out during a pause and the throw then came unwarned
  'enemy_windup', 'enemy_windup_2', 'enemy_windup_3', 'enemy_windup_full',
  // (11.0.0) The Ship: the damage you walk to by ear, the rocks, the wave and the bell
  'sh_leak', 'sh_steam', 'sh_fire', 'sh_surf', 'sh_wave', 'sh_bell']);
export function isPauseBeep(name) {
  if (PAUSE_HELD.has(name) || PAUSE_LINES.some((k) => name.startsWith(k))) return true;
  if (name.startsWith('event_beacon_hazard_')) return false;
  return PAUSE_BEEP_NAMES.has(name) || PAUSE_BEEP_PARTS.some((k) => name.includes(k));
}

function newContext() {
  const AC = window.AudioContext || window.webkitAudioContext;
  try {
    // 'balanced' (web 5.1.0; was 'interactive'): a little more time for each
    // slice of sound, so a phone's audio thread does not fall behind and stutter
    // when many binaural sounds play at once. The difference is a few
    // milliseconds, too little to hear in a gesture.
    // (Web 7.0.0, Russell, 22 November 2026: "it has to be the amount of sounds ... because
    // when you pause, something gets cleared".) Until 7.0.0 the engine was made at 44,100
    // samples a second, the rate of the recordings. An iPhone's speaker and headphones run
    // at 48,000, so every slice of the game's sound was converted to the phone's rate on its
    // way out, by the browser, in real time, for as long as the page was open; and that
    // converter in Safari (which every iPhone browser is) is known to crackle, more and more
    // as it runs (WebKit bugs 219201 and 221553). What a pause clears: the line "Game paused"
    // is said by the phone's own voice (the run is paused, so Bella does not say it), and
    // the phone's voice starting up restarts the phone's sound output, converter and all.
    // Since 6.1.0 nearly everything said in a run is a recording, so nothing else in a run
    // ever restarted it: the static first crept in the day after 6.1.0. Now the engine runs
    // at the device's own rate and nothing is converted on the way out; each recording is
    // converted once, when it is decoded (see SRC_RATE).
    // (7.1.5: the listener's place and facing worked out once a slice, see PANNER_PARAMS.)
    return listenerPerSlice(new AC({ latencyHint: 'balanced' }));
  } catch (e) {
    return listenerPerSlice(new AC());
  }
}

function listenerPerSlice(ctx) {
  try { perSlice(ctx.listener, LISTENER_PARAMS); } catch (e) { /* as before */ }
  // (10.0.21, the bug hunt) One idle 3D panner, made with the engine and kept, joined to nothing: the browser loads its 3D
  // (HRTF) data the first time a page makes such a panner, and until it has, every placed sound passes through unplaced; the
  // moment the data arrived, a second or two into a visit's first run, whatever was sounding dropped out for a few
  // thousandths of a second and jumped to its place. Now the data loads while the sounds do. Nothing is heard through it.
  try { const p = ctx.createPanner(); p.panningModel = 'HRTF'; perSlice(p, PANNER_PARAMS); ctx.hrtfReady = p; } catch (e) { /* loaded with the first placed sound, as before */ }
  return ctx;
}

// The end of the chain: the master gain, then the limiter, then the speakers.
// (8.2.30) On an iPhone and an iPad, how long the sound must have been seen standing still before
// anything is done about it at a touch (AudioEngine._hiccup).
export const STOPPED_FOR_SURE_MS = 750;

export function outChain(ctx, level) {
  const out = ctx.createGain();
  out.gain.value = level;
  fixedStereo(out);
  let lim = null;
  try {
    lim = ctx.createDynamicsCompressor();
    lim.threshold.value = LIMITER.threshold;
    lim.knee.value = LIMITER.knee;
    lim.ratio.value = LIMITER.ratio;
    lim.attack.value = LIMITER.attack;
    lim.release.value = LIMITER.release;
    out.connect(lim);
    const trim = ctx.createGain();
    trim.gain.value = LIMITER_TRIM;
    fixedStereo(trim);
    lim.connect(trim);
    trim.connect(ctx.destination);
  } catch (e) {
    out.connect(ctx.destination);   // (a browser without one: as before)
  }
  return { out, lim };
}

// (6.3.1) A mix always two channels, whatever is plugged into it at the moment, so
// a sound joining or leaving it never changes the shape of everything after it.
function fixedStereo(node) {
  try { node.channelCount = 2; node.channelCountMode = 'explicit'; node.channelInterpretation = 'speakers'; } catch (e) { /* as it was */ }
  return node;
}

// (8.4.47, Russell, 7 December 2026: the static "can still occur, especially during long sessions".) An
// echo (a ConvolverNode) is the heaviest thing in the game's sound: the browser keeps a whole reverb
// engine behind each one, with memory and threads of its own. The game makes new ones all through a long
// session (a labyrinth's variation of its room, each area of a world as you come near it, Bella's own
// echo after every silence) and unplugs the old ones; but an unplugged echo's reverb engine is only
// freed when the browser next clears out its memory, which on a phone can be a long while, so over a
// long session, and in a world most of all, dead echoes could pile up by the hundred. An echo that has
// been unplugged for good now hands its reverb back at once: its impulse is taken out, which frees it
// there and then. Nothing that can be heard changes: it is only ever done to an echo already unplugged.
// On trial: its effect can be heard only on an iPhone.
export function dropEcho(node) {
  if (!node) return;
  try { node.disconnect(); } catch (e) { /* gone */ }
  try { node.buffer = null; } catch (e) { /* a browser that will not have it: freed with the node, as before */ }
}

// Remembered targets of the gains and panners, and when they were sent, so an
// unchanged or barely changed value is not sent to the audio thread again (see
// Voice._set, _place).
const SENT = new WeakMap();
// (Web 6.3.1, Russell, 20 November 2026: in a Standard labyrinth the sound popped
// every few seconds, between the exit's beeps.) 6.3.0 let go of a finished sound's
// panner by unplugging it from the mix, a few seconds after the sound ended; with a
// beep every second or so that meant the mix's inputs changing all the time, and on
// some devices every such change can be heard as a pop. Now a finished sound's
// panner stays plugged in, silent, and is handed to the next sound that needs one:
// the mix's inputs hardly ever change, and their number never grows past the most
// sounds placed at once. (6.3.1 capped the pool at 64 and let one go beyond that; since
// 6.3.4 nothing is ever let go, see below, and 6.3.7 took the unused cap out.)
const PANNERS = new WeakMap();     // mix (a GainNode) -> panners plugged into it, silent, free to take
// (Web 6.3.3, Russell, 21 November 2026: the elevator's chime was "stereo spread instead of
// at one central point", and sometimes the characters' voices were lopsided too.) An HRTF
// panner that is moved does not jump to its new place: it crossfades from where it last
// played to where it is now, over about 45 milliseconds (Chromium's HRTFPanner and Safari's
// alike). A panner handed on from the pool (6.3.1) still pointed wherever its last sound had
// been, so the first 45 milliseconds of the next sound, its onset, the very part the ear
// places a sound by, came from that old place and swept across: a chime on your right began
// on your left (measured in Chromium: the first 10 ms 5.5 dB louder in the wrong ear), a
// voice ahead of you began behind you. Now a sound is given a panner from the pool only if
// that panner last played within PANNER_REUSE_DEG of where the new sound is; otherwise a new
// panner, which starts exactly where it is put. When the pool is full, the panner that goes
// is the one pointing nearest another in the pool, so the pool keeps panners pointing every way.
// (Web 6.3.4, Russell, 21 November 2026: "the popping is back in standard mode".) 6.3.3
// let a full pool drop a panner by unplugging it, and walking a labyrinth, with the exit's
// beep in a new direction every second, made new panners all the time: in a minute's walk,
// 117 made and 42 unplugged, the 6.3.0 pop again. Now no panner is ever unplugged. A mix
// made new panners only until it had 64 of them; after that a sound took the
// free panner pointing nearest its place, even if not within PANNER_REUSE_DEG (with that
// many pointing every way, the nearest is close). Only when every panner is busy is
// another made, and it is kept too.
// (Web 6.3.6, Russell, 21 November 2026: "when you're facing the exit, the beeping can
// still sound like it's on your left or your right ... like the beeping is reflecting off
// of something invisible, instead of coming from one central spot".) Two things a browser
// does with a panner that nothing is playing through, both measured at the game's output
// (tests/web636.mjs: in a Standard labyrinth, facing the exit after a turn, each beep began
// 3 to 6 decibels to one side; in a Chaos labyrinth, 4 to 7 to the other):
// 1. It stops working the panner, and a panner not being worked misses every turn of the
//    listener made meanwhile. Put again in the very same place in the world (you stood
//    still and turned), it is seen not to have moved, and the direction worked out before
//    your turn is used again: the beep comes from where the exit was, relative to your
//    head, the last time that panner played.
// 2. Given a place that is different, it works the direction out afresh, but slides to it
//    from the old one over about 45 milliseconds (6.3.3's finding), a third of a beep.
// The pool's panners last played at different times, facing different ways, so one beep
// came from the left, the next from the middle, the next from the right. Choosing the free
// panner pointing nearest (6.3.3 to 6.3.5) could not help: it compared places in the world,
// and what was stale was the direction from your head. Now a panner is woken whenever it
// is about to play again after a silence (taken from the pool, carried on after being held,
// or heard again after its level was nothing):
// - its HRTF state is made new (the panning model set away and back, which every engine
//   answers with a fresh panner inside the same node: it starts exactly where it is put,
//   as a new panner does, with nothing plugged or unplugged);
// - its place is sent at a different distance from the one before (PANNER_NEAR or
//   PANNER_FAR: the distance is not heard, the roll-off is off), so the place is never
//   "the same as last time" and the direction is always worked out afresh.
// So any free panner is as good as a new one: none is made while one is free, for a chime
// or a voice either, and the pool stays small.
// (11.5.2, Russell, 29 December 2026: "those same clicks are occurring" in the wizard's final round.) A panner that is moved
// while a sound plays through it ticks: the browser's HRTF has a set of ear shapes, one to about every two degrees, and at each
// one the sound passes, a click of its own can be heard over a soft, steady sound (measured in Chromium on his aura alone, six
// thousand hertz and up: nothing over -49 decibels where it stands still, -38 as he circles you). A sound that goes round you
// all the time (`steady`, AudioEngine.play) plays through two panners instead, and only one is heard: the other, silent, is
// put a little further along his way, and once it has settled there the sound goes over to it, and so on, a tenth of a second
// at a time. No panner is ever moved while it is heard, and he is heard from the same places (never over -56 so).
const STEADY = new WeakMap();      // mix -> pairs of panners plugged into it, silent, free to take
const STEADY_SETTLE = 0.045;       // seconds: a panner put in its new place, before it is heard (its own move inside takes about that)
const STEADY_FADE = 0.05;          // seconds: the sound going over to it
const STEADY_SAME = Math.cos(0.7 * Math.PI / 180);     // a move smaller than this waits
const PANNER_COUNT = new WeakMap(); // mix -> how many panners have been made for it
const PANNER_NEAR = 1; const PANNER_FAR = 1.5;
const START_LEAD = 0.009;          // seconds: three slices of sound
// (Web 6.3.7, Russell, 22 November 2026: in Call of Fate a ringing bell lost its echo the
// moment you paused.) A looping sound's echo is baked into a copy of the loop, played in
// step with it, and a pause stopped that copy in the same instant as the sound: the bell
// and the room it rang in went dead together. Now the sound stops and its echo rings
// out: the copy plays on, dying away over RING_OUT seconds (to a thousandth, a room's
// own decay), and is stopped then. Carried on, the echo comes back in step with the
// sound, over RING_BACK seconds instead of at once; and if it is carried on while the
// old echo is still ringing, that one is taken out over RING_CROSS seconds first, so
// there are never two echoes of one sound.
const RING_OUT = 1.2;
const RING_BACK = 0.012;
const RING_CROSS = 0.015;
export const pannerStats = { made: 0, reused: 0, dropped: 0, woken: 0 };
// (8.2.12) A fresh sound engine on trial (AudioEngine.fresh): how long it has to start
// (milliseconds). (8.2.12 to 8.2.14 also waited, once it had started, for a quiet moment in
// the middle of a run; 8.2.15 and later do not: see fresh.)
const FRESH_START_MS = 700;
// (8.2.16) Once started, the game moves into it at once. Should the game no longer want it by
// then (the run ended in that instant), it waits no longer than this, and is closed: an engine
// is never left standing by (8.2.15 did, for minutes, and so the game moved into engines that
// were no longer fresh).
const FRESH_WAIT_MS = 1500;
// An old engine is kept until the sounds of the moment left in it have ended, at most this long.
const OLD_KEEP_MOST_MS = 30000;
// Whether a sound engine has truly started: running, and its clock moving.
function started(ctx) {
  return !!ctx && ctx.state === 'running' && ctx.currentTime > 0;
}

// The way a place lies, as a unit vector (a point underfoot is a step ahead, as _place has it).
function unitDir(x, y, z) {
  const m = Math.hypot(x, y, z);
  return m < 0.05 ? [0, 0, -1] : [x / m, y / m, z / m];
}

export class AudioEngine {
  constructor() {
    this.ctx = newContext();
    ({ out: this.out, lim: this.limiter } = outChain(this.ctx, MASTER_LEVEL));
    this.mix = this._mixInto(this.out);     // (8.2.0: the game's sounds, before the master)
    this.recoveries = 0;
    // (8.2.29) An iPhone and an iPad (set by the page, js/main.js): no fresh engine is made during
    // a run (game.js freshSoundWanted), because starting one there brings the static: see resume.
    // (8.2.30: nor on the main menu, and a hiccup is not answered: see _hiccup.)
    this.keepsEngine = false;
    this._stoppedAt = 0;
    this.madeAt = performance.now();        // (8.2.16) when the engine in use was made: see age
    this.entries = new Map();     // name -> {dry, dull} pack entries
    this.irEntries = new Map();   // room key -> [entry per take]
    this.buffers = new Map();     // 'dry:name' / 'dull:name' -> AudioBuffer
    this.pending = new Map();     // same key -> Promise of the buffer
    this.bigUsed = new Map();     // big buffer key -> last used time
    this.pins = new Map();        // what a recording is held ready for -> its buffer key
    this.irBuffers = new Map();   // 'key#take' -> AudioBuffer
    this.convolvers = new Map();  // 'key#take' -> ConvolverNode
    // A looping sound's own echo, made once per room and sound (the desktop's
    // reverb_apply with loop=True: folded into the loop's length, so it loops with
    // it to the sample and stops, pauses and fades with it).
    this.loopWets = new Map();    // 'roomKey|name' -> AudioBuffer
    this.loopWetPending = new Map();
    this.room = null;
    this.variants = {};           // 'lab' -> 'lab/lab_03_scifi_cave'
    this.roomGain = 1.0;
    this.roomLean = 0.0;
    this.live = new Set();        // every Voice still playing
    // A ceiling on one-shots at once: past it the oldest gives way (see play; a
    // phone's audio thread has limits). In the 3D world it is lower, since every
    // placed sound there has its own panners and echo sends. Loops are never
    // counted against a one-shot: they are the world's own, and the mode that
    // plays them keeps their number down (Ultimate Mode holds the ones nobody can
    // hear: see holdAll).
    this.maxShots = 56;
    this.maxShots3d = 16;
    // Binaural 3D outside Ultimate Mode (web 5.1.0; was the plain 56): every mode
    // but Ultimate, on a phone. Loops are never counted, as above.
    this.maxShotsBin = 32;
    this.culled = 0;              // how many a full house has stopped early (for the tests)
    this.sourceEffect = null;     // set by the game: position -> [gain, lean]
    this.behindOf = null;         // set by the game: position -> 0..1
    this.demoVoice = null;
    // Binaural 3D (Ultimate Mode): see spatialOn / spatialOff.
    // Binaural 3D outside Ultimate Mode (web 5.0.0): see the note at the top.
    this.binaural = false;        // set by the game: every positioned sound goes through an HRTF panner
    this.turns = false;           // set by the game, frame by frame: the mode being played turns with you
    this.turnsNow = null;         // set by the game: the same, asked at the moment a sound starts (a run's first background starts before its first frame)
    this.relOf = null;            // set by the game: a place in the world -> the way it lies from the player, [east, south], or null
    this.maxPlaced = 12;          // placed one-shots at once (each has its panners): past it the oldest placed one gives way (16 until web 5.1.0)
    this.spatial = false;
    this.facing = 0;              // the way the listener faces in the 3D world, radians clockwise from north (setFacing)
    this.worldIn = null;          // GainNode: the world's sounds, before the filter and fade
    this.worldFilter = null;
    this.worldGain = null;
    this.areaBuses = new Map();   // area id -> { gain, conv, room, stretch }
    this.stretched = new Map();   // 'room#take@stretch' -> AudioBuffer
    // The echo mix where the player stands ({ areaId: weight }), kept up to date
    // by the mode: a sound played with no place of its own (a footstep, the
    // countdown, a pickup's chime) rings in the room the player is in.
    this.listenerMix = null;
    // The sound's clock, sampled four times a second (see flowing).
    this._clk = [];
    setInterval(() => {
      this._clk.push([this.ctx, this.ctx.currentTime, performance.now()]);
      if (this._clk.length > 2) this._clk.shift();
      // (8.2.30) Since when the sound has stood still, if it has (see stoppedFor).
      if (this.flowing) this._stoppedAt = 0;
      else if (!this._stoppedAt) this._stoppedAt = performance.now();
    }, 250);
    try { document.addEventListener('visibilitychange', () => { this._awayAt = performance.now(); }); } catch (e) { /* no page */ }
  }

  // (8.2.30) How long the sound has been seen standing still, in milliseconds; 0 while it flows.
  // (It is first seen a quarter second or so after it stops: the clock is sampled four times a
  // second.)
  get stoppedFor() {
    return this._stoppedAt && !this.flowing ? performance.now() - this._stoppedAt : 0;
  }

  // (8.2.30, Russell, 29 November 2026, an iPhone, on 8.2.29, where a run keeps its sound engine:
  // "the static appeared after about 5 to 10 minutes this time"; it had been two or three.) What
  // was left that could still start something in the middle of a run: at any swipe the engine was
  // asked to resume, and at any tap a spare engine was made and started, the moment the sound's
  // clock was seen to have stood still for a quarter second. A hiccup that short mends itself;
  // answering it by starting an engine is the very thing that brings the static on an iPhone. So
  // there (keepsEngine) nothing is asked and nothing is made until the sound has stood still for
  // STOPPED_FOR_SURE_MS: about a second of real silence. Sound a phone has truly taken away (a
  // call, another app, the lock screen) has been stopped far longer than that by the time you
  // touch the screen, and is brought back as before.
  // Never a hiccup: the ten seconds after the page has been out of sight or come back (the lock
  // screen, another app), when the clock has not been watched and the first touch must be able to
  // bring the sound back. (8.2.30 to 8.4.46: nor an engine the phone itself called stopped or
  // interrupted; see below.)
  // (8.4.47, Russell, 7 December 2026: "the fix worked but it can still occur, especially during long
  // sessions, or when there is a lot of voice switching".) One way was left open. Once the phone's own voice
  // has spoken (a menu line, "Game paused", the game over), an iPhone can go on calling the game's sound
  // 'interrupted' while it plays on (see `flowing`), and an engine called that was "never a hiccup": for the
  // rest of that run every moment the sound's clock merely looked stopped, as it does while the phone turns
  // the game down or up again around its own voice, was answered at the next touch as before 8.2.30, with a
  // resume at a swipe and a spare engine made at a tap, the very things that bring the static. Now the rule
  // is the same whatever the phone calls the engine: nothing is asked and nothing is made until the sound
  // has stood still for STOPPED_FOR_SURE_MS. Sound truly taken away has been stopped far longer than that
  // by the next touch, and the ten seconds after the page was out of sight are still answered at once.
  // On trial: it cannot be heard anywhere but on an iPhone.
  get _hiccup() {
    if (!this.keepsEngine) return false;
    if (performance.now() - (this._awayAt || -1e9) < 10000) return false;
    return this.stoppedFor < STOPPED_FOR_SURE_MS;
  }

  // Whether sound is coming out right now, whatever the phone calls its state: the
  // clock moved on over the last quarter second. An iPhone can leave the sound
  // 'interrupted' after the game's voice has spoken while it plays on, and asking
  // it to resume then, on every swipe, made it dip the sounds of that moment
  // (footsteps, while walking).
  get flowing() {
    const [a, b] = this._clk;
    const sampled = a && b && a[0] === this.ctx && b[0] === this.ctx && performance.now() - b[2] < 600;
    const wall = sampled ? (b[2] - a[2]) / 1000 : 0;
    if (this.ctx.state === 'running') {
      // (8.2.12) An iPhone can also say 'running' while nothing comes out and the clock
      // stands still (after another app or the lock screen took the sound). Running, but
      // with a clock that two fresh samples show stopped, is not flowing.
      return !(wall >= 0.2 && (b[1] - a[1]) < wall * 0.1);
    }
    return wall > 0 && (b[1] - a[1]) > wall * 0.5;
  }

  async unlock() {
    // Phones keep audio off until the player touches something. The sound is
    // 'ambient', which mixes with the game's own speech. ('playback' does not mix:
    // on an iPhone the speech then stopped the game's sound altogether.) Ambient
    // sound is muted by an iPhone's silent mode, so the game asks for that off.
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) { /* older Safari */ }
    try { await this.ctx.resume(); } catch (e) { /* tried again on the next touch */ }
    // A moment of silence through the context, which some phones need before the
    // first real sound plays.
    const b = this.ctx.createBuffer(1, 64, this.ctx.sampleRate);
    const s = this.ctx.createBufferSource();
    s.buffer = b; s.connect(this.out); s.start();
  }

  get running() { return this.ctx.state === 'running'; }

  resume() {
    if (this._hiccup) return;               // (8.2.30: an iPhone, and not stopped for sure yet)
    if (!this.flowing) this.ctx.resume().catch(() => {});
  }

  // (Web 8.2.28 and 8.2.29, Russell, 29 November 2026. 8.2.28 tried, on an iPhone and an iPad,
  // stopping this engine and starting it again a third of a second later ("suspend", then
  // "resume") once Bella had finished a line: a pause had always cleared the static, and a pause
  // makes the phone's own voice speak, which stops and starts the phone's sound output for the
  // page. He played Tower Mode on it: "the first line that occurred, right when the voice was
  // done, the gap happened and the static showed up immediately." So a stop and start of the
  // sound in the middle of a run does not clear the static: it BRINGS it. Taken out in 8.2.29.
  // What follows from it: on an iPhone, do not stop, start or make a sound engine during a run
  // unless the sound has truly stopped. That is `keepsEngine` below, and it fits what 8.2.17's
  // silent word did (static within seconds: the phone's voice starting also stops and starts the
  // output) and why the static seemed to come with the voice (until 8.2.22 every recorded line
  // prodded the phone's voice; since 8.2.16 the double tap that asks for the report also made a
  // fresh engine). Do not try a stop and start again.)

  // Called on every touch, tap and key press, which are the moments a phone
  // allows sound to be started. If the phone has stopped the game's sound (a
  // call, another app, the screen reader being turned off, or speech), it is
  // started again; if it will not start again, a fresh sound engine is made.
  //
  // An iPhone can call the sound 'interrupted' while it is still playing (as it
  // turns sounds down under the game's speech), so the engine is replaced only
  // when its clock has truly stopped, and at most once in five seconds.
  //
  // (Web 8.2.12, Russell, 28 November 2026: on an iPhone and an iPad the sounds dropped out
  // during play until he tapped the screen.) The fresh engine used to be made 400
  // milliseconds after the touch, from a timer, and after any touch at all. An iPhone
  // starts a new sound engine only inside a touch that it counts as a tap: the lift that
  // ends a swipe or a slide does not count (WebKit bugs 212117 and 248265), and neither
  // does a timer. Made at any other moment, the new engine sat silent, with the whole
  // game moved into it, until the next real tap. Now a spare engine is made inside the
  // tap itself (`tap`: js/main.js says whether this touch was one), and the game moves
  // into it only if the old engine has not come back and the spare has truly started.
  // After a swipe the old engine is only asked to carry on, which needs no tap.
  wake(tap = false) {
    if (this.flowing) return;
    if (this._hiccup) return;               // (8.2.30: an iPhone, and not stopped for sure yet)
    // (Inside the tap itself the engine there is asked to carry on too, whatever was asked
    // of it a moment ago: the lift of a finger reaches the page twice, and only the second
    // time as a touch that a phone counts.)
    if (tap) { this._spareNow(); this.ctx.resume().catch(() => {}); }
    if (this.waking) return;
    this.waking = true;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    ctx.resume().catch(() => {});
    const settle = () => {
      const spare = this._spare;
      // (8.2.15) A fresh engine on trial (see fresh), made at this same tap, is the spare when
      // there is one.
      const trial = this._trial;
      // A spare made by a later touch of the same moment gets its time to start.
      if (spare && performance.now() - spare.at < 300) { setTimeout(settle, 150); return; }
      if (!spare && trial && !trial.started && performance.now() - trial.born < 300) { setTimeout(settle, 150); return; }
      this.waking = false;
      this._spare = null;
      const back = this.ctx !== ctx || ctx.currentTime - t0 > 0.2;
      if (!back && spare && started(spare.ctx)) {
        this.recoveries += 1;
        this._renew(2000, 0, spare.ctx);
      } else if (spare) {
        try { spare.ctx.close(); } catch (e) { /* closed already */ }
      } else if (!back && trial && this._trial === trial && trial.started && started(trial.ctx)) {
        trial.rescue();
      }
    };
    setTimeout(settle, 400);
  }

  // (8.2.12) A spare sound engine, made and started inside a tap, at most once in five
  // seconds, and never while one is on trial for a fresh start (see fresh).
  _spareNow() {
    const now = performance.now();
    if (this._spare || this._trial) return;
    if (now - (this.recoveredAt || -1e9) < 5000 || now - (this._spareAt || -1e9) < 5000) return;
    let ctx;
    try { ctx = newContext(); } catch (e) { return; }
    this._spareAt = now;
    this._spare = { ctx, at: now };
    try { ctx.resume().catch(() => {}); } catch (e) { /* judged when the wake settles */ }
  }

  // Whether sound is really coming out: running, or its clock still moving.
  get audible() {
    if (this.ctx.state === 'running') return true;
    const now = this.ctx.currentTime;
    const was = this._lastClock;
    this._lastClock = now;
    return was !== undefined && now > was;
  }

  // A fresh sound engine: everything that was looping carries on from where it
  // was (drones, beacons, enemies); a one-shot that was cut off is not replayed.
  // Sounds already decoded are kept: they belong to no engine in particular.
  recover() {
    this.recoveries += 1;
    this._renew(2000);
  }

  // (Web 6.3.7, Russell, 22 November 2026: "static still shows up from time to time ...
  // the channels are not cleared when you go back to the main menu".) Nothing was still
  // playing after a run, but the sound engine itself carried from one run into the
  // next for as long as the page stayed open: its panners, plugged in and silent, their
  // inner state, every room's echo, the limiter. Now each run starts on a fresh engine.
  // It is made at the first touch or key press on the main menu after a run has ended
  // (js/main.js; game.js soundStale), because a phone starts a new sound engine only
  // inside a touch: made at any other moment it would sit silent until the next one,
  // and the game's own voice with it. The old engine is kept eight seconds, longer than
  // in recover(), so the menu line still being said in it finishes; with every sound of
  // the run stopped it is silent otherwise, which costs next to nothing. Everything
  // decoded is kept, as there.
  //
  // (Web 8.2.12, Russell, 28 November 2026: "during gameplay the sounds will drop out and I
  // have to tap the screen to bring them back", on an iPhone and an iPad.) Since 8.2.0 a run
  // gets its fresh engine after three minutes of play, "at the next touch", and the game
  // moved into it at once. But an iPhone lets a new engine start only inside a touch it
  // counts as a tap; the lift at the end of a swipe or a slide is not one (WebKit bugs
  // 212117 and 248265). The game is played with swipes, so most of the time the new engine
  // was made at the end of a swipe and could not start: every sound of the run had been
  // moved into an engine that stayed silent until the next real tap. Now:
  // - a fresh engine is asked for only at a tap or a key press (js/main.js);
  // - it is made on trial: the game stays in the old engine, which plays on, until the
  //   new one has truly started (running, its clock moving). One that has not started
  //   within FRESH_START_MS is closed and forgotten, and the game is told (`done(false)`),
  //   so it asks again later; nothing is ever moved into a silent engine;
  // - in the middle of a run, once started it waits for a quiet moment (`quiet`, asked of
  //   the game: no shot, footstep or line that the crossing would cut short), for at most
  //   FRESH_QUIET_MS, and the loops cross over (8.2.0). That now holds for any fresh engine
  //   that finds a run being played when it has started (`inRun`, asked of the game): one
  //   asked for on the main menu at the first tap of the double tap that starts the run,
  //   and Story Mode's, which used to cut the loops over.
  // Returns whether a trial began.
  //
  // (Web 8.2.15, Russell, 28 November 2026: "the sound engine is not restarting itself during
  // gameplay", and the static was back far more often.) 8.2.12's rules were too hard to meet in
  // play: the fresh engine was asked for only at a tap that came at an instant when no sound of
  // the moment was playing and no line was being said, and then had four seconds to find a
  // second such instant. In a busy mode there is hardly ever one, so a run kept one engine for
  // its whole length. 8.2.15 took the quiet moment away: the loops cross over one by one
  // (Voice.rebind fades each old copy out itself, in FRESH_CROSSFADE), the old engine's output
  // is no longer faded, and a shot, a footstep or a line that is sounding plays out in the old
  // engine, which is kept until they have ended. That part stays.
  //
  // (Web 8.2.16, Russell, 28 November 2026: "the static came back again in chaos mode ... after
  // about the third level of play".) 8.2.15 also made the new engine at ANY tap and left it
  // standing by, running and silent, until the game wanted it, three minutes of play later. So
  // the engine a run moved into was never a fresh one: it had been running for as long as the
  // one it replaced, and whatever builds up in an engine over a few minutes on an iPhone had
  // built up in it too. Since 8.2.0, what kept the static away was an engine made at the very
  // moment it was moved into. So again:
  // - the new engine is made only when the game wants one (js/main.js asks game.freshSoundWanted
  //   at every tap and key press: the engine in use is old enough, or a run has ended), inside
  //   that tap;
  // - the game moves into it the moment it has started, a few hundredths of a second later
  //   (`when` is asked then, and says yes unless the game stopped wanting it in that instant;
  //   it is asked for at most FRESH_WAIT_MS, and an engine not taken by then is closed);
  // - one that will not start within FRESH_START_MS is closed (`done(false, 'unstarted')`), the
  //   game stays in the engine it has, and the next is tried at a later tap, each refusal
  //   doubling the wait, from three seconds to a minute.
  // So a change needs one tap or key press after the engine has grown old: a double tap for the
  // report, a two finger tap to shoot. With no `when`, the game moves as soon as it has started.
  // Returns whether one was made.
  fresh({ when = null, inRun = null, done = null } = {}) {
    if (!this.canFresh()) return false;
    this.nextFreshFade = false;       // (8.2.0 to 8.2.14; no longer used)
    const tell = (ok, why) => { if (done) { try { done(ok, why); } catch (e) { console.error(e); } } };
    const refused = () => { this._trialFails = (this._trialFails || 0) + 1; this._trialFailedAt = performance.now(); };
    let ctx;
    try { ctx = newContext(); } catch (e) { refused(); tell(false, 'unmade'); return false; }
    const born = performance.now();
    const trial = this._trial = { ctx, born, started: false, startedAt: 0 };
    let timer = null;
    const end = (ok, late = 0, why = '') => {
      if (trial.over) return;
      trial.over = true;
      clearInterval(timer);
      if (this._trial === trial) this._trial = null;
      if (ok) {
        if (why === 'rescue') this.recoveries += 1;
        else this.freshened = (this.freshened || 0) + 1;
        // (A stopped engine's sounds never end: it is not waited for.)
        this._renew(why === 'rescue' ? 2000 : 8000, late, ctx, why !== 'rescue');
      } else {
        if (why === 'unstarted') refused();
        try { ctx.close(); } catch (e) { /* closed already */ }
      }
      tell(ok, why);
    };
    // (The engine in use standing still at this same tap: this one takes over. See wake.)
    trial.rescue = () => end(true, 0, 'rescue');
    const look = () => {
      if (trial.over) return;
      const now = performance.now();
      if (!trial.started) {
        if (started(ctx)) { trial.started = true; trial.startedAt = now; this._trialFails = 0; }
        else { if (now - born > FRESH_START_MS) end(false, 0, 'unstarted'); return; }
      }
      let due = !when;
      if (when) { try { due = !!when(); } catch (e) { due = false; } }
      if (!due) { if (now - trial.startedAt > FRESH_WAIT_MS) end(false, 0, 'unwanted'); return; }
      let late = 0;
      if (inRun) { try { if (inRun()) late = FRESH_CROSSFADE; } catch (e) { late = 0; } }
      end(true, late, 'fresh');
    };
    timer = setInterval(look, 25);
    try { ctx.resume().then(look, () => {}); } catch (e) { /* looked at by the timer */ }
    return true;
  }

  // (8.2.12) Whether a fresh engine may be made now: not while one is on trial, nor too soon
  // after one that would not start (8.2.15: three seconds, doubled by each refusal in a row, up
  // to a minute, so a phone that refuses a kind of tap is not asked at every one).
  canFresh() {
    if (this._trial) return false;
    const fails = this._trialFails || 0;
    const wait = fails ? Math.min(60000, 3000 * 2 ** (fails - 1)) : 0;
    return performance.now() - (this._trialFailedAt || -1e9) > wait;
  }

  // (8.2.16) How long the engine in use has been running, in seconds, by the wall clock: the
  // game asks for a fresh one once this is over its limit (game.js FRESH_AFTER).
  get age() { return (performance.now() - (this.madeAt || 0)) / 1000; }

  // (8.2.0) How loud the master is for the mode being played: LOUD_MODE_TRIM in the modes
  // that overloaded (`loud`), 1 everywhere else. Asked for every frame by the game; only a
  // change is sent, glided to (_master).
  setLoud(loud) {
    const k = loud ? LOUD_MODE_TRIM : 1;
    if (Math.abs(k - (this.modeTrim || 1)) < 1e-6) return;
    this.modeTrim = k;
    if (this.mix) glideTo(this.mix.gain, k, this.ctx.currentTime, SEND_GLIDE);
  }

  // (8.2.0) The mix: one gain, at the mode's trim, into the master.
  _mixInto(out) {
    const m = fixedStereo(this.ctx.createGain());
    m.gain.value = this.modeTrim || 1;
    m.connect(out);
    return m;
  }

  // (`late`, 8.2.0: seconds over which the old engine's loops fade out while the new engine's
  // fade in; 0, as before, cuts them over at once.)
  // (`ready`, 8.2.12: an engine already made and started, inside a tap; see fresh and wake.)
  // (`wait`, 8.2.15: the old engine is working, and is kept until what is sounding in it has ended.)
  _renew(keepOld, late = 0, ready = null, wait = false) {
    const old = this.ctx;
    const oldOut = this.out;
    this.recoveredAt = performance.now();
    this.madeAt = this.recoveredAt;
    this.ctx = ready || newContext();
    ({ out: this.out, lim: this.limiter } = outChain(this.ctx, this.spatial ? MASTER_LEVEL_3D : MASTER_LEVEL));
    this.mix = this._mixInto(this.out);     // (8.2.0, at the mode's trim)
    this.convolvers = new Map();
    // The world chain and the area echoes belong to the old engine; made again
    // in the new one, for the same areas, by the mode's next call.
    const areas = [...this.areaBuses.values()].map((b) => ({ id: b.id, room: b.room, stretch: b.stretch }));
    this.areaBuses = new Map();
    this.worldIn = this.worldFilter = this.worldGain = null;
    if (this.spatial) this.spatialOn();
    else this.setFacing(this.facing || 0, true);     // (a mode that turns keeps the way it faces)
    // (8.2.12) The sounds of the moment stay behind in the old engine and play out there
    // (Voice.rebind). When that engine had stopped (the phone took the sound: see wake) they
    // never ended at all, and whatever waited for one to be over waited for good: a
    // character's line, Bella's in Story Mode, a buzzer, the guide's call. Each is over,
    // at the latest, when its engine is closed.
    const behind = [...this.live].filter((v) => !v.loop || v.fadingOut);
    const over = () => { for (const v of behind) if (!v.ended && !v.stopped) v._finish(); };
    for (const v of [...this.live]) v.rebind(old, late);
    // (8.2.0 to 8.2.14: the old engine's whole output faded out under the new one, in `late`.
    // 8.2.15: each loop's old copy fades itself out instead, see Voice.rebind, and the old
    // output is left alone, so whatever else is sounding there plays out.)
    // The echoes come after the voices are in the new engine: setAreaRooms points
    // every voice at its area's new bus, which must not be done to a voice whose
    // nodes still belong to the old one.
    if (this.spatial) this.setAreaRooms(areas);
    // (7.0.0) The new engine runs at the device's rate of the moment, which can differ
    // from the old one's (headphones plugged in or taken out between two runs).
    if (this.ctx.sampleRate !== old.sampleRate) this._rateChanged();
    // The old engine is kept a moment, so a one-shot already sounding there (a
    // footstep, a shot) finishes rather than being cut off. (6.3.7: never more than
    // one old engine at a time: a phone allows only a few.)
    if (this._oldCtx) {
      clearTimeout(this._oldTimer);
      if (this._oldOver) this._oldOver();
      try { this._oldCtx.close(); } catch (e) { /* already closed */ }
    }
    this._oldCtx = old;
    this._oldOver = over;
    // (8.2.15) After a change for a fresh start (`wait`), the old engine is working and may
    // still be playing a long sound of the moment (a ride, a thunderclap, one of Bella's
    // lines, the main menu's first line): it is kept until they have ended, at most
    // OLD_KEEP_MOST_MS.
    const last = performance.now() + OLD_KEEP_MOST_MS;
    const close = () => {
      if (wait && performance.now() < last && (behind.some((v) => !v.ended && !v.stopped) || (this.voiceBusy && this.voiceBusy(old)))) {     // (10.0.22: Bella's line too: her recordings are not among this engine's voices, and a long one was cut off)
        this._oldTimer = setTimeout(close, 1000); return; }
      if (this._oldCtx === old) { this._oldCtx = null; this._oldOver = null; }
      over();
      try { old.close(); } catch (e) { /* already closed */ }
    };
    this._oldTimer = setTimeout(close, keepOld);
    this.ctx.resume().catch(() => {});
  }

  // (7.0.0) Everything decoded at the old rate is let go and decoded again at the new one:
  // the rooms' echoes at once (a convolver takes only an echo at its engine's rate), and
  // the short recordings in the background. A sound still playing keeps the copy it has
  // (the browser converts it as it plays, as it always may); a long recording is decoded
  // again when it is next played. Until a room's echo is in again, a sound plays clean.
  _rateChanged() {
    this.rateChanges = (this.rateChanges || 0) + 1;
    this.irBuffers = new Map();
    this.stretched = new Map();
    this.loopWets = new Map();
    this.convolvers = new Map();
    for (const k of [...this.pending.keys()]) this.pending.delete(k);
    // (8.2.12) A sound the game made itself (a turn's tick, the compass, a tune, a bell: an
    // entry marked `made`) is in no pack and cannot be decoded again, so it is kept, at the
    // rate it was made at (the browser converts it as it plays). Let go with the rest, it
    // was silent from then until the page was opened again.
    const madeHere = new Map();
    for (const [k, buf] of this.buffers) {
      const pair = this.entries.get(k.slice(k.indexOf(':') + 1));
      if (pair && pair.dry && pair.dry.made) madeHere.set(k, buf);
    }
    this.buffers = madeHere;
    this.bigUsed = new Map();
    const rooms = new Set(['lab', 'battle', 'tower', 'tunnel', 'cathedral', 'hall', ...Object.values(this.variants)]);
    for (const b of this.areaBuses.values()) if (b.room) rooms.add(b.room);
    const irs = [];
    for (const key of rooms) {
      for (let t = 0; t < (this.irEntries.get(key) || []).length; t++) irs.push(this._irBuffer(key, t).catch(() => null));
    }
    const ctx = this.ctx;
    Promise.all(irs).then(() => {
      if (this.ctx !== ctx) return;
      // The 3D world's areas get their echoes back.
      for (const b of this.areaBuses.values()) {
        if (b.conv || !b.room) continue;
        const ir = this._stretchedIr(b.room, 0, b.stretch || 1);
        if (!ir || ir.sampleRate !== ctx.sampleRate) continue;
        b.conv = ctx.createConvolver();
        b.conv.normalize = false;
        b.conv.buffer = ir;
        b.conv.key = b.room + '#0';
        b.gain.connect(b.conv);
        b.conv.connect(this.bus);
      }
      if (this.room) this._buildAhead(this.room, this.room);
    });
    const small = [];
    for (const [name, pair] of this.entries) {
      for (const kind of ['dry', 'dull']) {
        const e = pair[kind];
        if (e && e.frames <= BIG_FRAMES && !e.lazy && !e.made) small.push(this._decode(kind + ':' + name, e).catch(() => null));
      }
    }
    // (8.2.12) Until they are all in again, a sound of the moment that has to wait is left
    // out rather than played late (Voice.begin).
    const token = this._redecoding = {};
    Promise.all(small).then(() => { if (this._redecoding === token) this._redecoding = null; });
  }

  // ---------------------------------------------------------------- loading
  async load(onProgress) {
    const packs = await loadPacks(onProgress);
    await this.attach(packs);
    // Everything small is decoded now; the long recordings when first needed.
    const small = [];
    for (const [name, pair] of this.entries) {
      for (const kind of ['dry', 'dull']) {
        const e = pair[kind];
        // (A lazy entry, such as the event library's, is decoded only when an event uses it.)
        if (e && e.frames <= BIG_FRAMES && !e.lazy) small.push(this._decode(kind + ':' + name, e));
      }
    }
    for (const base of ['lab', 'battle', 'tower', 'tunnel', 'cathedral', 'hall']) {
      for (let t = 0; t < (this.irEntries.get(base) || []).length; t++) small.push(this._irBuffer(base, t));
    }
    await Promise.all(small);
  }

  // The packs' entries, known by name; nothing is decoded until it is asked for.
  // The game calls this through load(); the website's Help page calls it with
  // packs read one sound at a time (packs.js openPacks).
  async attach(packs) {
    for (const pack of packs) {
      for (const e of pack.entries) {
        e.pack = pack;
        if (e.kind === 'ir') {
          if (!this.irEntries.has(e.name)) this.irEntries.set(e.name, []);
          this.irEntries.get(e.name)[e.take] = e;
        } else {
          if (!this.entries.has(e.name)) this.entries.set(e.name, {});
          this.entries.get(e.name)[e.kind] = e;
        }
      }
    }
    // The events' warp numbers (data, not a sound), read once now.
    const wd = (this.entries.get('event_warp_draws') || {}).data;
    if (wd && !wd.pack.remote) {
      try { this.warpDraws = JSON.parse(new TextDecoder().decode(await wd.pack.read(wd))); } catch (e) { this.warpDraws = {}; }
    }
  }

  // A room's echo, decoded so a sound can ring in it (the Help page's demos).
  async prepareRoom(base) {
    const takes = (this.irEntries.get(base) || []).length;
    for (let t = 0; t < takes; t++) await this._irBuffer(base, t);
  }

  has(name) { return this.entries.has(name); }

  // (8.2.20) How long a recording lasts, in seconds, by its pack's own count of it (0 when that
  // is not known). For a wait that must outlast a sound (js/modes/volcanic.js VC_SETTLE).
  lasts(name) {
    const e = (this.entries.get(name) || {}).dry;
    return e && e.frames > 0 ? e.frames / SRC_RATE : 0;
  }

  async _decodeEntry(e) {
    const bytes = await e.pack.read(e);
    const decoded = await new Promise((resolve, reject) => {
      const p = this.ctx.decodeAudioData(bytes, resolve, reject);
      if (p && p.catch) p.catch(reject);
    });
    // Cut back to the exact length: a loop was written with its own opening on
    // the end, and some browsers decode a few extra samples at the end of a file.
    // (7.0.0: the pack's count is at the recordings' own rate; the decoded copy is at the
    // engine's, so the count is converted with it.)
    const want = e.frames ? Math.round(e.frames * decoded.sampleRate / SRC_RATE) : decoded.length;
    const frames = Math.min(want, decoded.length);
    // A sound whose two sides are the same is kept once (half the memory): every
    // Voice spreads one channel to both ears, exactly as the desktop's copy does.
    const same = decoded.numberOfChannels === 1 || sameSides(decoded, frames);
    const n = same ? 1 : 2;
    if (decoded.length === frames && decoded.numberOfChannels === n) return decoded;
    const buf = this.ctx.createBuffer(n, frames, decoded.sampleRate);
    for (let c = 0; c < n; c++) buf.copyToChannel(decoded.getChannelData(c).subarray(0, frames), c);
    return buf;
  }

  _decode(key, e) {
    if (this.buffers.has(key)) return Promise.resolve(this.buffers.get(key));
    if (this.pending.has(key)) return this.pending.get(key);
    const p = this._decodeEntry(e).then((buf0) => {
      // A recording with sound on one side only is heard in both ears from a
      // centred copy made here (the file itself is never changed: Russell, 19 Nov).
      // (6.0.0 review fix: the key is 'dry:<name>'; asked by the whole key, the copy was never made.)
      const bare = key.slice(key.indexOf(':') + 1);
      let buf = centred(bare) ? monoCopy(this.ctx, buf0) : buf0;
      // (9.1.9) Asked for by its own name, its muffled twin's, or an alias of it (an event's or a safe zone's background,
      // `event_amb_file_<name>`, js/modes/events/sounds.js aliasRecording): each is given the same second side.
      const twin = bare.replace(/^event_[a-z_]*?_file_/, '').replace(/_muffled$/, '');
      if (TWO_SIDED.has(twin)) buf = twoSidedCopy(this.ctx, buf, TWO_SIDED.get(twin));     // (9.1.9: each its own start)
      // (8.2.16) A loop played from a cut of its recording: the duck stand's organ.
      if (LOOP_CUTS[bare]) buf = loopCutCopy(this.ctx, buf, LOOP_CUTS[bare]);
      // (8.4.34) A recording raised in its copy: the Water Park's token machine (and its muffled copy).
      const lift = DECODE_GAIN_DB[bare.replace(/_muffled$/, '')];
      if (lift) buf = gainCopy(this.ctx, buf, lift);
      this.buffers.set(key, buf);
      this.pending.delete(key);
      if (e.frames > BIG_FRAMES) this._noteBig(key);
      return buf;
    }, (err) => { this.pending.delete(key); throw err; });
    this.pending.set(key, p);
    return p;
  }

  _noteBig(key) {
    this.bigUsed.set(key, performance.now());
    // Pinned recordings (see prepare) are held on top of the BIG_KEEP most
    // recently used others.
    const pinned = new Set(this.pins.values());
    const free = [...this.bigUsed.keys()].filter((k) => !pinned.has(k));
    if (free.length <= BIG_KEEP) return;
    const playing = new Set();
    for (const v of this.live) { playing.add('dry:' + v.name); playing.add('dull:' + v.name); }
    // Nor is anything let go that was decoded or asked for in the last few
    // seconds: it is about to play (a shore and its muffled twin start together).
    const recent = performance.now() - 5000;
    const old = free.filter((k) => !playing.has(k) && k !== key && this.bigUsed.get(k) < recent)
      .sort((a, b) => this.bigUsed.get(a) - this.bigUsed.get(b));
    let n = free.length;
    while (n > BIG_KEEP && old.length) {
      const k = old.shift();
      this.bigUsed.delete(k);
      this.buffers.delete(k);
      if (k.startsWith('dry:')) this._releaseWets(k.slice(4));
      n -= 1;
    }
  }

  // Have a long recording decoded and waiting, so it starts the moment it is asked for.
  // With `pin`, it is held for that purpose (the next labyrinth's drone, say) and
  // never let go to make room, until something else is pinned for it: a chaos run
  // goes through every kind of level, and the desktop has every sound ready.
  prepare(name, pin = null) {
    const pair = this.entries.get(name);
    if (!pair || !pair.dry) return Promise.resolve(null);
    if (pin) this.pins.set(pin, 'dry:' + name);
    if (this.bigUsed.has('dry:' + name)) this.bigUsed.set('dry:' + name, performance.now());
    return this._decode('dry:' + name, pair.dry).catch(() => null);
  }

  // ---------------------------------------------------------------- the room
  _irBuffer(key, take) {
    const k = key + '#' + take;
    if (this.irBuffers.has(k)) return Promise.resolve(this.irBuffers.get(k));
    const e = (this.irEntries.get(key) || [])[take];
    if (!e) return Promise.resolve(null);
    if (this.pending.has('ir:' + k)) return this.pending.get('ir:' + k);
    const p = this._decodeEntry(e).then((buf) => {
      for (let c = 0; c < buf.numberOfChannels; c++) {
        const d = buf.getChannelData(c);
        for (let i = 0; i < d.length; i++) d[i] *= e.scale;
      }
      this.irBuffers.set(k, buf);
      this.pending.delete('ir:' + k);
      return buf;
    }, (err) => {
      // (8.4.47, bug review) An echo that could not be decoded was remembered as still on its way for
      // good, so it was never tried again and its room stayed without that echo until the page was opened
      // afresh. Forgotten now, as a sound's own failed decoding is (_decode): the next asking tries again.
      this.pending.delete('ir:' + k);
      throw err;
    });
    this.pending.set('ir:' + k, p);
    return p;
  }

  setRoom(room) {
    if (room !== this.room && room) {
      // Leaving a room lets go of its loops' own echoes (a sound still playing
      // keeps the one it has).
      for (const k of [...this.loopWets.keys()]) {
        const r = k.split('|')[0].split('/')[0];
        if (r !== room) this.loopWets.delete(k);
      }
      const key = this.variants[room];
      setTimeout(() => {
        if (this.room !== room) return;
        this._buildAhead(room, room);
        if (key && this.variants[room] === key) this._buildAhead(room, key);
      }, 200);
    }
    this.room = room;
  }

  // A drone starting changes the room with it: each drone has its own slight
  // variation of its mode's echo (the desktop's REVERB_VARIANTS). Its impulses
  // are loaded in the background; until then the room's own echo is used.
  setVariant(base, stem) {
    const key = base + '/' + stem;
    if (this.variants[base] === key) return;
    this.variants[base] = key;
    const takes = (this.irEntries.get(key) || []).length;
    for (let t = 0; t < takes; t++) {
      const p = this._irBuffer(key, t).catch(() => {});
      // Once its impulse is in, the loops already heard in this room get their echo
      // in the new variation too, in the background.
      if (t === 0) p.then(() => { if (this.variants[base] === key && this.room === base) this._buildAhead(base, key); });
    }
    // Let go of other variations of this room (their tails ring out first).
    for (const [k, node] of [...this.convolvers]) {
      const rk = k.split('#')[0];
      if (rk.startsWith(base + '/') && rk !== key) {
        this.convolvers.delete(k);
        // A sound already playing keeps the echo it began with, as on the desktop,
        // so the node goes only once nothing live feeds it any more.
        const retire = () => {
          if ([...this.live].some((v) => v.wet && v.wet.conv === node)) setTimeout(retire, 6000);
          else dropEcho(node);     // (8.4.47: and its reverb handed back at once)
        };
        setTimeout(retire, 6000);
      }
    }
    for (const k of [...this.loopWets.keys()]) {
      const rk = k.split('|')[0];
      if (rk.startsWith(base + '/') && rk !== key) this.loopWets.delete(k);
    }
    for (const k of [...this.irBuffers.keys()]) {
      const rk = k.split('#')[0];
      if (rk.startsWith(base + '/') && rk !== key) this.irBuffers.delete(k);
    }
  }

  // The convolver for a room as heard now (its variation if ready), one take.
  _convolver(room, take, baseOnly = false) {
    for (const key of baseOnly ? [room] : [this.variants[room], room]) {
      if (!key) continue;
      const k = key + '#' + take;
      let node = this.convolvers.get(k);
      if (node) return node;
      const buf = this.irBuffers.get(k);
      // (7.0.0: a convolver takes only an echo at the engine's own rate.)
      if (!buf || buf.sampleRate !== this.ctx.sampleRate) continue;
      node = this.ctx.createConvolver();
      node.normalize = false;
      node.buffer = buf;
      node.connect(this.mix);     // (8.2.0: was the master; see LOUD_MODE_TRIM)
      node.key = k;
      this.convolvers.set(k, node);
      return node;
    }
    return null;
  }

  // A looping sound's echo in a room (variation first, if its impulse is ready),
  // or null while it is being made: the desktop builds these ahead, and plays a
  // sound clean until its echo is ready; here the room's shared echo stands in.
  _loopWet(room, name, dry) {
    for (const key of [this.variants[room], room]) {
      if (!key) continue;
      const k = key + '|' + name;
      const have = this.loopWets.get(k);
      if (have) return have;
      const ir = this.irBuffers.get(key + '#0');
      if (!ir) continue;
      this._buildLoopWet(room, key, name, dry, ir);
      // Not made yet: the plain room's echo stands in, if it is ready (the
      // desktop's _pair: the variation's echo if built, or else the room's).
    }
    return null;
  }

  _buildLoopWet(room, key, name, dry, ir) {
    const k = key + '|' + name;
    if (this.loopWets.has(k) || this.loopWetPending.has(k)) return this.loopWetPending.get(k) || Promise.resolve();
    const p = this._renderLoopWet(ir, dry).then((buf) => {
      // Kept only while it is still this room's echo, and while the sound is held.
      if (buf && (this.variants[room] === key || key === room) && this.buffers.get('dry:' + name) === dry) {
        this.loopWets.set(k, buf);
        this._capLoopWets();
      }
    }).catch(() => {}).finally(() => this.loopWetPending.delete(k));
    this.loopWetPending.set(k, p);
    return p;
  }

  // The desktop builds every echo ahead (prepare_reverb, prepare_variant). Here the
  // looping sounds' own echoes for a room are made in the background, one at a
  // time, when the room (or its variation) comes into use: for the room itself,
  // every loop that can echo in it; for a variation, those already used here.
  _buildAhead(room, key) {
    const token = {};
    this._ahead = this._ahead || {};
    this._ahead[key] = token;
    const ir = this.irBuffers.get(key + '#0');
    if (!ir) return;
    const names = [];
    for (const [name, pair] of this.entries) {
      if (!pair.dry || !(pair.dry.loop || reverbIsLoop(name))) continue;
      if (!(RULES.ROOMS[name] || []).includes(room) || !(RULES.REVERB_SEND[RULES.FAMILY[name] || 'event'] > 0)) continue;
      const dry = this.buffers.get('dry:' + name);
      if (!dry || pair.dry.frames > BIG_FRAMES) continue;
      if (key !== room && !this.loopWets.has(room + '|' + name)) continue;
      names.push([name, dry]);
    }
    const next = () => {
      if (this._ahead[key] !== token || !names.length) return;
      if (key !== room && this.variants[room] !== key) return;
      const [name, dry] = names.shift();
      this._buildLoopWet(room, key, name, dry, ir).then(() => setTimeout(next, 30));
    };
    next();
  }

  // The oldest echoes go once they pass LOOP_WET_KEEP (Map keeps them in the
  // order they were made); the one just made stays.
  _capLoopWets() {
    let total = 0;
    for (const b of this.loopWets.values()) total += b.length * b.numberOfChannels * 4;
    for (const [k, b] of this.loopWets) {
      if (total <= LOOP_WET_KEEP || this.loopWets.size <= 1) break;
      total -= b.length * b.numberOfChannels * 4;
      this.loopWets.delete(k);
    }
  }

  // A long recording let go of: its own echoes go with it.
  _releaseWets(name) {
    for (const k of [...this.loopWets.keys()]) if (k.endsWith('|' + name)) this.loopWets.delete(k);
  }

  // The desktop's reverb_apply for a loop: the loop convolved circularly with the
  // room's impulse (the loop played round enough times for the echo to settle,
  // then one turn of it taken), never louder at its peak than 0.9 of full scale.
  // Worked out in a background thread (wetworker.js), one at a time, never with
  // an OfflineAudioContext: an iPhone fails or closes the page after a few dozen.
  _renderLoopWet(ir, dry) {
    if (!this._wetWorker) {
      try {
        // (Its address carries this file's version, as the modules' do: js/version.js.)
        this._wetWorker = new Worker(new URL('./wetworker.js' + new URL(import.meta.url).search, import.meta.url));
      } catch (e) { return Promise.resolve(null); }
      this._wetJobs = new Map();
      this._wetSeq = 0;
      this._wetWorker.onmessage = (ev) => {
        const job = this._wetJobs.get(ev.data.id);
        if (!job) return;
        this._wetJobs.delete(ev.data.id);
        if (ev.data.error || !ev.data.out) { job(null); return; }
        const [l, r] = ev.data.out;
        // (7.0.0: at the rate the loop and the room were decoded at, the engine's own.)
        const buf = this.ctx.createBuffer(2, l.length, job.rate || this.ctx.sampleRate);
        buf.copyToChannel(l, 0);
        buf.copyToChannel(r, 1);
        // (9.1.7: how much to turn it up, played all round; see ECHO_ROUND.)
        if (ev.data.round > 0) buf.__round = ev.data.round;
        job(buf);
      };
      this._wetWorker.onerror = () => {
        for (const job of this._wetJobs.values()) job(null);
        this._wetJobs.clear();
      };
    }
    // (7.0.0) A loop and a room decoded at different rates (the device's rate changed
    // between two runs, see _renew) cannot be folded together: the room's shared echo
    // stands in until both are decoded again at the new rate.
    if (dry.sampleRate !== ir.sampleRate) return Promise.resolve(null);
    const id = ++this._wetSeq;
    const chans = (b) => Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c).slice());
    return new Promise((resolve) => {
      resolve.rate = dry.sampleRate;
      this._wetJobs.set(id, resolve);
      const dryCh = chans(dry);
      const irCh = chans(ir);
      this._wetWorker.postMessage({ id, dry: dryCh, ir: irCh, rate: dry.sampleRate }, [...dryCh, ...irCh].map((c) => c.buffer));
    });
  }

  // Ease the wall effect toward a new setting and re-level every live echo
  // (the desktop's set_surroundings).
  setSurroundings(gain, lean, dt) {
    if (!Number.isFinite(gain) || !Number.isFinite(lean)) return;     // (10.0.22: one bad number silenced every echo for good)
    const a = dt > 0 ? Math.min(1.0, dt / RULES.REVERB_SMOOTH) : 1.0;
    this.roomGain += (gain - this.roomGain) * a;
    this.roomLean += (lean - this.roomLean) * a;
    for (const v of this.live) v.refreshWet();
  }

  // ---------------------------------------------------------------- binaural 3D (Ultimate Mode)
  // Turn the 3D world on: from now on a Voice played with `pos` is placed by the
  // HRTF panner (the listener stays at the origin; the way it faces is setFacing's,
  // north until told otherwise), and everything but a 'direct' sound passes through
  // the world's filter and gain. Idempotent; made again for a fresh engine by
  // recover(), which keeps the facing.
  spatialOn() {
    this.spatial = true;
    this._master(MASTER_LEVEL_3D);
    if (this.worldIn) return;
    const ctx = this.ctx;
    this.worldIn = fixedStereo(ctx.createGain());
    this.worldFilter = ctx.createBiquadFilter();
    this.worldFilter.type = 'lowpass';
    this.worldFilter.Q.value = 0.5;
    this.worldFilter.frequency.value = MUFFLE_OPEN_HZ;
    this.worldGain = ctx.createGain();
    this.worldGain.gain.value = 1.0;
    this.worldIn.connect(this.worldFilter);
    this.worldFilter.connect(this.worldGain);
    this.worldGain.connect(this.mix);     // (8.2.0: was the master; see LOUD_MODE_TRIM)
    const l = ctx.listener;
    try {
      if (l.positionX) { l.positionX.value = 0; l.positionY.value = 0; l.positionZ.value = 0; }
      if (l.upX) { l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0; }
    } catch (e) { /* the defaults are the same */ }
    this.setFacing(this.facing || 0, true);
  }

  // The master level, glided to so it never clicks.
  _master(level) {
    if (!this.out) return;
    const g = this.out.gain;
    const now = this.ctx.currentTime;
    glideTo(g, level, now, SEND_GLIDE);    // (6.3.7: a glide that ends, see LEVEL_GLIDE)
  }

  // The way the listener faces, in radians clockwise from north (web 4.0.0:
  // Ultimate Mode's world turns with you). Every placed sound turns with it at
  // once, those already sounding included; how loud each one is stays the game's
  // own business. A turn is a string of small changes, each glided to, so the
  // world sweeps round without a zip; `instant` is for being put down facing a
  // new way (a fresh run, stepping out of the lift).
  setFacing(theta, instant = false) {
    this.facing = theta;
    if (!this.ctx) return;
    const l = this.ctx.listener;
    const fx = Math.sin(theta); const fz = -Math.cos(theta);
    try {
      if (l.forwardX) {
        const now = this.ctx.currentTime;
        for (const [p, v] of [[l.forwardX, fx], [l.forwardY, 0], [l.forwardZ, fz]]) {
          if (instant) { p.cancelScheduledValues(now); p.setValueAtTime(v, now); } else glideTo(p, v, now, FACE_GLIDE);
        }
      } else if (l.setOrientation) l.setOrientation(fx, 0, fz, 0, 1, 0);   // (browsers without the listener's own parameters)
    } catch (e) { /* the listener stays as it was */ }
  }

  // The 3D world is over: the area echoes go, and sounds play as everywhere else.
  spatialOff({ now = false } = {}) {
    this.spatial = false;
    this._master(MASTER_LEVEL);
    this.listenerMix = null;
    this.setFacing(0, true);     // north again, for whatever comes next
    this.setAreaRooms([], { now });
    if (this.worldGain) {
      const g = this.worldGain; const f = this.worldFilter; const i = this.worldIn;
      this.worldIn = this.worldFilter = this.worldGain = null;
      // Anything still ringing (an explosion's echo) is let finish; at a game over
      // (`now`) every sound of the world has been stopped, so the chain goes at once.
      const drop = () => { for (const n of [i, f, g]) { try { n.disconnect(); } catch (e) { /* gone */ } } };
      if (now) drop(); else setTimeout(drop, 5000);
    }
  }

  // Let go of the long decoded recordings that nothing plays, down to BIG_KEEP
  // (a run of Ultimate Mode can leave twenty of them in memory; a phone minds).
  trimBig() {
    const pinned = new Set(this.pins.values());
    const playing = new Set();
    for (const v of this.live) { playing.add('dry:' + v.name); playing.add('dull:' + v.name); }
    const free = [...this.bigUsed.keys()].filter((k) => !pinned.has(k) && !playing.has(k))
      .sort((a, b) => this.bigUsed.get(a) - this.bigUsed.get(b));
    let n = [...this.bigUsed.keys()].filter((k) => !pinned.has(k)).length;
    for (const k of free) {
      if (n <= BIG_KEEP) break;
      this.bigUsed.delete(k);
      this.buffers.delete(k);
      if (k.startsWith('dry:')) this._releaseWets(k.slice(4));
      n -= 1;
    }
  }

  // Where a Voice's branches go: the world chain in 3D, the output otherwise.
  // (8.2.0: the mix, not the master itself, see LOUD_MODE_TRIM.)
  get bus() { return this.spatial && this.worldIn ? this.worldIn : this.mix; }

  // (9.1.6) The north and south speakers every wide background shares (see WIDE_BACK): made
  // the first time one is wanted for this mix, each behind its short wait. Used again after
  // nothing was sounding through them, they are made new inside first, as a panner from the
  // pool is (wakePanner): the listener may have turned meanwhile.
  wideBack() {
    const bus = this.bus; const ctx = this.ctx;
    let set = WIDE_BACK.get(bus);
    if (!set) {
      const north = widePanner(ctx); const south = widePanner(ctx);
      const dn = ctx.createDelay(0.1); const ds = ctx.createDelay(0.1);
      dn.delayTime.value = WIDE_BACK_DELAYS[0]; ds.delayTime.value = WIDE_BACK_DELAYS[1];
      // (Only what lies above WIDE_BACK_FROM: the deep part keeps to the west and east.)
      const hn = ctx.createBiquadFilter(); const hs = ctx.createBiquadFilter();
      for (const h of [hn, hs]) { h.type = 'highpass'; h.frequency.value = WIDE_BACK_FROM; h.Q.value = Math.SQRT1_2; }
      dn.connect(hn); ds.connect(hs);
      hn.connect(north); hs.connect(south);
      // (10.0.20) Both through their own tone; and the way every wide background's west and east take to theirs.
      const tone = wideTone(ctx, -1); const sides = wideTone(ctx, 1);
      north.connect(tone.first); south.connect(tone.first); tone.last.connect(bus); sides.last.connect(bus);
      Voice._place(north, 0, 0, -1, ctx.currentTime, true);
      Voice._place(south, 0, 0, 1, ctx.currentTime, true);
      set = { north, south, dn, ds, hn, hs, tone, sides, users: 0 };
      WIDE_BACK.set(bus, set);
    } else if (set.users <= 0) {
      for (const [p, z] of [[set.north, -1], [set.south, 1]]) {
        try { p.panningModel = 'equalpower'; p.panningModel = 'HRTF'; } catch (e) { /* as it was */ }
        Voice._place(p, 0, 0, z, ctx.currentTime, true);
      }
    }
    return set;
  }

  // An HRTF panner plugged into the mix, placed at (x, y, z): a free one if there
  // is one (see PANNERS), else a new one.
  // (`to`, web 6.3.3: the mix to plug it into, if not the usual one: the output itself
  // for a placed sound heard clear of the 3D world's muffle and fade, the compass's guide.)
  takePanner(x, y, z, to = null) {
    const bus = to || this.bus; const ctx = this.ctx;
    const free = PANNERS.get(bus);
    let p = null;
    // (6.3.6) Any free panner will do, since it is woken: the one let go of longest ago.
    if (free && free.length) { p = free.shift(); pannerStats.reused += 1; this.wakePanner(p); }
    if (!p) {
      pannerStats.made += 1;
      PANNER_COUNT.set(bus, (PANNER_COUNT.get(bus) || 0) + 1);
      p = ctx.createPanner();
      p.panningModel = 'HRTF';
      p.distanceModel = 'linear';
      p.refDistance = 1;
      p.maxDistance = 10000;
      p.rolloffFactor = 0;
      perSlice(p, PANNER_PARAMS);      // (7.1.5: see PANNER_PARAMS)
      p.connect(bus);
    }
    p.__bus = bus;
    SENT.delete(p);                 // (what was last sent was for the sound before)
    Voice._place(p, x, y, z, ctx.currentTime, true);
    return p;
  }

  // (11.5.2, see STEADY) Two panners behind one way in, one heard at a time. It stands in for a panner everywhere: placed,
  // woken and given back as one is.
  takeSteady(x, y, z) {
    const bus = this.bus; const ctx = this.ctx;
    const free = STEADY.get(bus);
    let way = free && free.length ? free.shift() : null;
    if (way) this.wakePanner(way);
    else {
      way = fixedStereo(ctx.createGain());
      const pair = way.__pair = { p: [], g: [], k: 0, busy: 0 };
      for (let i = 0; i < 2; i++) {
        const p = ctx.createPanner(); const g = fixedStereo(ctx.createGain());
        p.panningModel = 'HRTF'; p.distanceModel = 'linear'; p.refDistance = 1; p.maxDistance = 10000; p.rolloffFactor = 0;
        perSlice(p, PANNER_PARAMS);
        g.gain.value = i ? 0 : 1;
        way.connect(p); p.connect(g); g.connect(bus);
        pair.p.push(p); pair.g.push(g);
      }
      way.__bus = bus;
    }
    Voice._place(way, x, y, z, ctx.currentTime, true);
    return way;
  }

  // (6.3.6, see PANNER_NEAR.) A panner about to play again after a silence: made new
  // inside, and its next place sure to be taken as a new one. Only ever done to a panner
  // nothing is sounding through, so nothing is cut short.
  wakePanner(p) {
    if (!p) return;
    if (p.__pair) { for (const q of p.__pair.p) this.wakePanner(q); return; }
    try { p.panningModel = 'equalpower'; p.panningModel = 'HRTF'; } catch (e) { /* as it was */ }
    p.__r = p.__r === PANNER_FAR ? PANNER_NEAR : PANNER_FAR;
    SENT.delete(p);
    pannerStats.woken += 1;
  }

  // A panner whose sound is done, its input already cut: kept plugged in for the
  // next sound (6.3.4: always; never unplugged).
  givePanner(p) {
    if (!p) return;
    const bus = p.__bus; const pool = p.__pair ? STEADY : PANNERS;
    let free = bus && pool.get(bus);
    if (bus && !free) { free = []; pool.set(bus, free); }
    if (!free || bus.context !== this.ctx || this.ctx.state === 'closed') {
      try { p.disconnect(); if (p.__pair) for (const g of p.__pair.g) g.disconnect(); } catch (e) { /* already */ }
      return;
    }
    if (free.includes(p)) return;
    free.push(p);
    // (6.3.4) Kept, always: a panner unplugged from the mix can be heard as a pop.
  }

  // The world's level (a regeneration fades it out and in) and its muffling (the
  // compass): both glide over `seconds`.
  setWorldLevel(level, seconds = 0) {
    if (!this.worldGain) return;
    const p = this.worldGain.gain; const now = this.ctx.currentTime;
    p.cancelScheduledValues(now);
    p.setValueAtTime(p.value, now);
    p.linearRampToValueAtTime(clamp(level, 0, 1), now + Math.max(0.01, seconds));
  }

  setMuffle(on, seconds = 0.4) {
    if (!this.worldFilter) return;
    const p = this.worldFilter.frequency; const now = this.ctx.currentTime;
    p.cancelScheduledValues(now);
    p.setValueAtTime(p.value, now);
    p.exponentialRampToValueAtTime(on ? MUFFLE_CLOSED_HZ : MUFFLE_OPEN_HZ, now + Math.max(0.01, seconds));
  }

  // A room's impulse response stretched in time, so a bigger area rings longer
  // (the same echo, slowed; its level eased so a long tail is not louder).
  _stretchedIr(room, take, stretch) {
    const src = this.irBuffers.get(room + '#' + take);
    if (!src) return null;
    const s = Math.round(Math.max(0.5, Math.min(2.5, stretch)) * 20) / 20;
    if (Math.abs(s - 1) < 1e-6) return src;
    const k = room + '#' + take + '@' + s;
    const have = this.stretched.get(k);
    if (have) return have;
    const n = Math.floor(src.length * s);
    const out = this.ctx.createBuffer(src.numberOfChannels, n, src.sampleRate);
    const level = 1 / Math.sqrt(s);
    for (let c = 0; c < src.numberOfChannels; c++) {
      const a = src.getChannelData(c); const b = out.getChannelData(c);
      for (let i = 0; i < n; i++) {
        const x = i / s; const j = Math.floor(x); const f = x - j;
        const v0 = a[j] || 0; const v1 = a[j + 1] || 0;
        b[i] = (v0 + (v1 - v0) * f) * level;
      }
    }
    if (this.stretched.size > 24) this.stretched.delete(this.stretched.keys().next().value);
    this.stretched.set(k, out);
    return out;
  }

  // The areas whose echoes are kept ready: [{ id, room, stretch }]. An area that
  // drops off the list keeps ringing for a moment, then its convolver goes. A
  // room with no impulse (null: the open air of an island) gets a bus with no
  // echo, so the sends simply go nowhere.
  setAreaRooms(areas, { now = false } = {}) {
    const keep = new Set(areas.map((a) => a.id));
    for (const [id, b] of [...this.areaBuses]) {
      if (keep.has(id)) continue;
      this.areaBuses.delete(id);
      const retire = () => {
        if (!now && [...this.live].some((v) => v.areaMix && v.areaMix[id])) { setTimeout(retire, 4000); return; }
        try { b.gain.disconnect(); } catch (e) { /* gone */ }
        if (b.conv) dropEcho(b.conv);     // (8.4.47: and its reverb handed back at once)
      };
      // `now`: the world has ended and is muted, so the old rooms go at once
      // instead of ringing on beside the next world's (a convolver each: on a
      // phone, twenty of them at a regeneration is a load it may not carry).
      if (now) retire(); else setTimeout(retire, 5000);
    }
    for (const a of areas) {
      let b = this.areaBuses.get(a.id);
      if (b && b.room === a.room && b.stretch === a.stretch) continue;
      if (b) { try { b.gain.disconnect(); } catch (e) { /* gone */ } }
      b = { id: a.id, room: a.room, stretch: a.stretch, gain: this.ctx.createGain(), conv: null };
      b.gain.gain.value = 1.0;
      if (a.room) {
        const ir = this._stretchedIr(a.room, 0, a.stretch || 1);
        if (ir && ir.sampleRate === this.ctx.sampleRate) {
          b.conv = this.ctx.createConvolver();
          b.conv.normalize = false;
          b.conv.buffer = ir;
          b.conv.key = a.room + '#0';
          b.gain.connect(b.conv);
          b.conv.connect(this.bus);
        }
      }
      this.areaBuses.set(a.id, b);
      // Voices already sending to this area pick the new bus up.
      for (const v of this.live) if (v.areaMix && v.areaMix[a.id]) v.setAreaMix(v.areaMix);
    }
  }

  // ---------------------------------------------------------------- playing
  // Play a sound. `loops` -1 loops it; `at` is where in the world it happens, if
  // not at the player: its echo then comes from that part of the room, and it
  // sounds dull if that spot is behind the player. Returns the Voice, or null.
  // In 3D (spatial): `pos` [x, y] (and `height`) place the sound relative to the
  // player, `areaMix` { areaId: weight } sends its echo to its area's bus, and
  // `direct` plays it past the world's filter and fade (the compass). A sound
  // given no `areaMix` rings where the player is (listenerMix). `send` sets the
  // sound's echo level in place of its family's (a background's light echo).
  // (Web 6.0.0: `send` outside the 3D world too: the sound rings in the room the
  // player is in at that level, whatever its own room list says. Battle Mode's
  // arena crowd, whose recordings have no room list of their own.)
  // `keep`: a cue that must be heard out (a bus's chime, the countdown): it is
  // never the one-shot that gives way to a newer one.
  // `wide` (3D only, web 4.1.0): a recording with no place of its own that still
  // turns with the world: its left side stands in the world's west and its right
  // side in the east (see Voice._branch).
  // `offset` (web 6.1.0): seconds into the recording to start from (a loop carries on
  // round from there): Battle's crowd plays a second copy of its recording half a
  // loop on (game.js BATTLE_CROWD_COPY).
  // `clear` (3D only, web 6.3.3): placed, but heard past the world's filter and fade, as
  // a 'direct' sound is: the compass's guide, which must stand out of the frozen world's muffle.
  play(name, { loops = 0, volume = 1.0, fadeMs = 0, at = null, pos = null, height = 0, areaMix = null, direct = false, send = null, keep = false, wide = false, offset = 0, clear = false, echo = null, levels = null, rate = 1, steady = false } = {}) {
    const pair = this.entries.get(name);
    if (!pair || !pair.dry) return null;
    if (loops === -1) {
      // A drone starting is the room changing with it (the desktop's
      // reverb_ambience_base), even heard ahead through the elevator's walls as
      // its muffled copy. The road's tunnels set theirs themselves.
      const drone = name.endsWith('_muffled') ? name.slice(0, -'_muffled'.length) : name;
      if (drone.startsWith('lab_')) this.setVariant('lab', drone);
      else if (drone.startsWith('bat_')) this.setVariant('battle', drone);
      else if (drone.startsWith('tow_')) this.setVariant('tower', drone);
    }
    let src = null;
    let behind = 0.0;
    if (at && this.sourceEffect) { try { src = this.sourceEffect(at); } catch (e) { src = null; } }
    if (at && this.behindOf) { try { behind = this.behindOf(at); } catch (e) { behind = 0.0; } }
    if (loops !== -1) {
      // A full house of one-shots: the oldest still playing gives way to the new
      // one. One-shots are counted among themselves. Until web 3.3.0 every voice
      // was counted, loops too, and in a crowded world of Ultimate Mode the loops
      // alone (most of them far-off areas, unheard) nearly filled the house: in a
      // fight each new footstep or shot stopped the oldest one-shot still
      // sounding, which was the long ones first, the bus pulling up, its chime,
      // the crowd's roar; and with loops alone at the ceiling, a one-shot was not
      // started at all. A loop no longer costs a one-shot its place, and a cue
      // marked `keep` is never the one to go.
      // (Outside Ultimate Mode one already fading out of the way no longer counts.)
      const soft = !this.spatial;
      let shots = 0; let oldest = null;
      for (const o of this.live) {
        if (o.loop || (soft && o.culling)) continue;
        shots += 1;
        if (!oldest && !o.direct && !o.keep) oldest = o;
      }
      const ceiling = this.spatial ? this.maxShots3d : this.binaural ? this.maxShotsBin : this.maxShots;
      if (shots >= ceiling) {
        if (oldest) { this._cull(oldest); this.culled += 1; }
        else if (!keep) { this.culled += 1; return null; }   // (every one of them a cue: the newcomer gives way)
      }
    }
    const v = new Voice(this, name, pair, { loop: loops === -1, volume, fadeMs, src, behind });
    v.keep = !!keep;
    v.steady = !!steady;     // (11.5.2, see STEADY)
    if (rate > 0) v.rate = rate;     // (10.2.0) played this much slower, and so lower: the false wizard's chant
    if (this.spatial) {
      v.direct = !!direct;
      if (pos) { v.pos3 = [pos[0], height, pos[1]]; v.clear = !!clear && !direct; }
      else v.wide = !!wide && !direct;
      if (send !== null && send !== undefined) { v.send = send; v.sendSet = true; }
      const mix = areaMix || (direct && !v.sendSet ? null : this.listenerMix);     // (10.0.15: a direct sound given a `send` rings too: the turning ticks)
      if (mix) v.areaMix = { ...mix };
      if (echo) v.echo = echo;     // (10.0.13) this room's echo, wherever you are: see begin
    } else {
      if (send !== null && send !== undefined) { v.send = send; v.sendSet = true; }
      if (echo) v.echo = echo;     // (10.0.13) this room's echo, wherever you are: see begin
    }
    if (!this.spatial && this.binaural) {
      // A sound played at a place is heard from that place.
      if (at && this.relOf) { try { v.atRel = this.relOf(at) || null; } catch (e) { v.atRel = null; } }
      if (v.atRel) v.dir = v.atRel;    // (6.3.3: so its panner is chosen for that place from the start)
      // A background in a mode that turns: it turns with the world (see _branch).
      v.wide = loops === -1 && !v.atRel && !!(this.turnsNow ? this.turnsNow() : this.turns);
      if (v.atRel && loops !== -1) {
        let placed = 0; let first = null;
        for (const o of this.live) if (!o.loop && o.atRel && !o.keep && !o.culling) { placed += 1; if (!first) first = o; }
        if (placed >= this.maxPlaced && first) { this._cull(first); this.culled += 1; }
      }
    }
    // (10.0.22, the bug hunt) `levels`: [left, right, behind], known before it begins. Set on the line after play(), the sound's
    // clock could move in between, and a quiet beep to one side began with a burst at full level in the middle of the head.
    if (levels) { v.setVolume(...levels); if (v.posd) v.wide = false; }
    this.live.add(v);
    try { v.begin(Math.max(0, offset || 0)); } catch (e) { console.error(`sound ${name}: ${e && e.message}`); v.stop(); return null; }     // (10.0.22: one that cannot begin is never left counted as playing)
    return v;
  }

  // A one-shot making room for a newer one: in Ultimate Mode stopped as it always
  // was; everywhere else faded out quickly, since a sound cut off in the middle
  // clicks (web 5.1.0).
  _cull(v) {
    if (this.spatial) { v.stop(); return; }
    v.culling = true;
    v.fadeout(CULL_FADE_MS);
  }

  stopAllLoops(keep = []) {
    // (A sound that follows another, web 6.0.0, is spared with it: see Voice.followers.)
    const spared = new Set(keep.filter((k) => k));
    for (const k of [...spared]) for (const f of k.followers || []) spared.add(f);
    for (const v of [...this.live]) {
      if (v.loop && !spared.has(v)) v.stop();
    }
  }

  stopAll() {
    for (const v of [...this.live]) v.stop();
  }

  // Hold several loops where they are, or let them carry on, as one: a single
  // reading of the clock for all of them, so that two copies of one recording
  // (Ultimate Mode's placed and wide backgrounds) are exactly as far apart
  // afterwards as they were before, however often it happens.
  holdAll(voices, held) {
    const now = this.ctx.currentTime;
    for (const v of voices) {
      if (!v) continue;
      if (held) v.pause(now); else v.resume(now);
    }
  }

  pauseBeeps() {
    const held = [];
    for (const v of this.live) {
      if (!v.paused && isPauseBeep(v.name)) { v.pause(); held.push(v); }
    }
    return held;
  }
}

// One playing sound, with its echo and its dull copy: the desktop's PairedChannel.
export class Voice {
  constructor(audio, name, pair, { loop, volume, fadeMs, src, behind }) {
    this.audio = audio;
    this.ctx = audio.ctx;
    this.name = name;
    this.pair = pair;
    this.loop = loop;
    this.l = this.r = clamp(volume, 0, 1);
    this.behind = clamp(behind || 0, 0, 1);
    this.fadeMs = fadeMs;
    this.family = RULES.FAMILY[name] || 'event';
    this.send = RULES.REVERB_SEND[this.family] || 0.0;
    this.srcGain = src ? src[0] : null;
    this.srcLean = src ? src[1] : 0.0;
    this.playGain = 1.0 + (Math.random() * 2 - 1) * RULES.REVERB_PLAY_GAIN;
    this.playLean = (Math.random() * 2 - 1) * RULES.REVERB_PLAY_LEAN;
    this.stopped = false;
    this.paused = false;
    this.ended = false;
    this.sources = [];
    this.far = null;          // (10.0.20) a wide background's other moment, in the north and south (_widen)
    this.offset = 0;
    // Binaural 3D (see AudioEngine.spatialOn): where the sound is, relative to the
    // player ([x, height, z]: z positive is behind), which areas' echoes it rings
    // in, and whether it plays past the world's filter.
    this.pos3 = null;
    this.areaMix = null;
    this.direct = false;
    this.wide = false;        // a recording with no place that still turns with the world (AudioEngine.play, _branch)
    this.keep = false;        // a cue that is never stopped to make room for a newer one-shot (AudioEngine.play)
    this.steady = false;      // it goes round you all the time: through a pair of panners (STEADY), outside the 3D worlds
    this.clear = false;       // placed, but past the 3D world's filter and fade (AudioEngine.play, web 6.3.3)
    this.jump = false;        // its next place is set at once, not glided to (see resume)
    // Web 6.0.0: sounds that go with this one (Battle Mode's crowd goes with its
    // drums): they stop when it stops and fade when it fades, and a stopAllLoops
    // that spares it spares them.
    this.followers = [];
    // Binaural 3D outside Ultimate Mode (web 5.0.0).
    this.atRel = null;        // played at a place: the way it lies from the player ([east, south], a unit vector)
    this.posd = false;        // the mode gives it a left and a right level: it has a direction
    this.dir = [0, -1];       // the way it lies in the world, as last worked out (north: straight ahead)
  }

  // Whether this voice is placed by the engine from its levels (binaural, outside
  // the 3D world): it was played at a place, or the mode pans it.
  get binPlaced() { return this.audio.binaural && !this.audio.spatial && !this.direct && (!!this.atRel || this.posd); }

  // Whether this voice is placed by the panner: the world is 3D and it has a place.
  get placed() { return this.audio.spatial && !!this.pos3 && !this.direct; }

  // (`share`, web 6.3.3: the panner of this voice's clean branch, which its dull branch
  // plays through too. The two are always at the same place, and a panner is linear, so one
  // panner heard both exactly as two did, at half the work for the phone: an HRTF panner is
  // the costliest thing in the game's sound, and a thing behind you kept two of them busy.)
  _branch(buffer, echo = false, share = null) {
    const ctx = this.ctx;
    // A sound heard from a place plays its one-channel copy (web 6.0.0, see monoCopy).
    // (A wide recording is not placed: its two sides are its west and its east.)
    const wideHere = this.wide && !this.direct && (this.audio.spatial || (this.audio.binaural && buffer.numberOfChannels === 2));
    if (!echo && !wideHere && (this.placed || this.binPlaced)) buffer = monoCopy(ctx, buffer);
    const fade = ctx.createGain();
    // A sound kept as one channel is spread to both sides here.
    fade.channelCount = 2;
    fade.channelCountMode = 'explicit';
    fade.channelCountInterpretation = 'speakers';
    const split = ctx.createChannelSplitter(2);
    const gl = ctx.createGain();
    const gr = ctx.createGain();
    const merge = ctx.createChannelMerger(2);
    gl.gain.value = 0; gr.gain.value = 0;
    fade.connect(split);
    split.connect(gl, 0); split.connect(gr, 1);
    gl.connect(merge, 0, 0); gr.connect(merge, 0, 1);
    let panner = null;
    let wide = null;
    if (echo) {
      // (9.1.7; Russell, 14 December 2026: "even though you're in a cathedral some of the reverb was
      // lost".) A looping sound's own echo is heard all round you and never turns: plain, as the room's
      // shared echo of every other sound is. Since 5.0.0 (events: 9.1.0) it had gone through a wide
      // background's west and east speakers, because every loop begins as a wide one: so it turned with
      // the world, and facing east or west, both speakers straight ahead and behind, a cathedral's echo
      // was one sound in the middle of the head (measured in Call of Fate: the two ears' sound alike
      // 1.00 facing east; 0.19 before events turned, whichever way). An echo comes from everywhere. It
      // is as loud as it was through the speakers (see ECHO_ROUND). And each echo no longer has two
      // HRTF panners of its own: a late level of Call of Fate, sixteen bells, had thirty-two.
      merge.connect(this.audio.bus);
      return { buffer, fade, split, gl, gr, merge, panner, wide };
    }
    if (wideHere) {
      // A wide recording in the 3D world (web 4.1.0): until now it was plain
      // stereo, all round you, and stayed put while everything else swept round
      // as you turned. Now its left side stands in the world's west and its right
      // side in the world's east, each through its own HRTF panner, always the
      // same way from you wherever you walk. Facing north it is left and right as
      // it always was; turn, and the recording turns round your head with the
      // rest of the world. (A recording whose two sides are the same has nothing
      // to turn: it sounds the same whichever way you face.)
      const west = this._wideSide(-1, 0); const east = this._wideSide(1, 0);
      // (The panners take a little off a sound straight to the side: put back.)
      const lift = ctx.createGain();
      const level = WIDE_GAIN * (this.audio.spatial ? 1 : (WIDE_TRIM[this.name] || 1));
      lift.gain.value = level;
      gl.connect(west); gr.connect(east);
      west.connect(lift); east.connect(lift);
      // (9.1.6: a shelf on the pair's way out, doing nothing until the north and south
      // speakers are added: then it turns down what lies above WIDE_BACK_FROM to WIDE_FOUR,
      // see _widen. At nothing it passes the sound exactly as it came. In the way from the
      // start, so that nothing is re-plugged while the sound plays.)
      const shelf = ctx.createBiquadFilter();
      shelf.type = 'highshelf'; shelf.frequency.value = WIDE_BACK_FROM; shelf.gain.value = 0;
      lift.connect(shelf);
      // (10.0.20: out plain until the north and south are added, then through the pair's own tone, see _widen.)
      const plain = ctx.createGain();
      shelf.connect(plain); plain.connect(this.audio.bus);
      // (The merged pair is left unconnected: nothing of this sound goes out plain.)
      wide = { west, east, lift, shelf, plain, level };
      return { buffer, fade, split, gl, gr, merge, panner, wide };
    }
    if ((this.placed || this.binPlaced) && share) {
      merge.connect(share);
      return { buffer, fade, split, gl, gr, merge, panner: share, wide, shared: true };
    }
    if (this.placed || this.binPlaced) {
      // The HRTF panner places the sound; the game still sets its loudness by
      // distance itself, so the panner's own distance rolloff is turned off.
      const [x, y, z] = this.placed ? this.pos3 : [this.dir[0], 0, this.dir[1]];
      panner = this.audio.takePanner(x, y, z, this.clear && this.placed ? this.audio.mix : null);   // (8.2.0: the mix, see LOUD_MODE_TRIM)
      merge.connect(panner);
    } else {
      merge.connect(this.direct ? this.audio.mix : this.audio.bus);   // (8.2.0: the mix, see LOUD_MODE_TRIM)
    }
    return { buffer, fade, split, gl, gr, merge, panner, wide };
  }

  // One speaker of a wide background (see _branch): standing a step from the listener, to
  // the east (x) or the south (z), wherever the player walks.
  _wideSide(x, z) {
    const p = widePanner(this.ctx);
    Voice._place(p, x, 0, z, this.ctx.currentTime, true);
    return p;
  }

  // (9.1.6) A wide background's way into the north and south speakers (see WIDE_BACK_DELAYS):
  // its left side to the north and its right side to the south, at WIDE_BACK_LEVEL of its
  // west and east, and what the west and east play above WIDE_BACK_FROM turned down to
  // WIDE_FOUR (its shelf), the north and south with them.
  // `instant`: there from the first sample (the 3D worlds); otherwise brought in over
  // WIDE_BACK_FADE while its west and east come down. Only the sound itself: its dull copy
  // and its echo keep two.
  // (10.0.20) What goes there is another moment of the recording, played by a source of its own (`this.far`, a branch as the others are:
  // it starts, holds, fades and stops with them), except where that would be out of step (ownMoment); and each pair has its tone.
  _widen(instant = false) {
    const br = this.dry;
    const w = br && br.wide;
    if (!w || w.back || this.stopped || this.ended || this.fadingOut || !br.buffer || br.buffer.numberOfChannels < 2) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    try {
      const set = this.audio.wideBack();
      const own = this.loop && ownMoment(this.name, br.buffer.duration);
      const four = own ? WIDE_FOUR : WIDE_FOUR_STEP;
      const back = [ctx.createGain(), ctx.createGain()];
      const toned = ctx.createGain();
      const level = w.level * four * (own ? WIDE_BACK_LEVEL : WIDE_BACK_STEP);
      const to = (param, from, v) => {
        if (instant) param.value = v;
        else { param.value = from; param.setValueAtTime(from, now); param.linearRampToValueAtTime(v, now + WIDE_BACK_FADE); }
      };
      for (const g of back) to(g.gain, 0, level);
      to(w.shelf.gain, 0, 20 * Math.log10(four));      // (decibels, as a shelf is set)
      to(toned.gain, 0, 1); to(w.plain.gain, 1, 0);
      w.shelf.connect(toned); toned.connect(set.sides.first);
      const from = own ? this._farBranch(now) : br;
      from.gl.connect(back[0]); from.gr.connect(back[1]);
      back[0].connect(set.dn); back[1].connect(set.ds);
      set.users += 1;
      w.back = back; w.set = set; w.from = from; w.toned = toned;
    } catch (e) { /* it keeps its two speakers */ }
  }

  // (10.0.20) The other moment of a wide background: its own source, with the levels and the fade that the clean sound has now.
  _farBranch(now) {
    const ctx = this.ctx; const br = this.dry;
    const fade = ctx.createGain(); const split = ctx.createChannelSplitter(2);
    const gl = ctx.createGain(); const gr = ctx.createGain();
    fade.connect(split); split.connect(gl, 0); split.connect(gr, 1);
    for (const [mine, its] of [[gl.gain, br.gl.gain], [gr.gain, br.gr.gain]]) {
      const v = (SENT.get(its) || [0])[0];
      mine.value = v; mine.setValueAtTime(v, now); SENT.set(mine, [v, now]);
    }
    const far = this.far = { buffer: br.buffer, fade, split, gl, gr, shift: (/stadium_crowd/.test(this.name) ? WIDE_SHIFT_CROWD : WIDE_SHIFT) * br.buffer.duration, src: null };
    // Already playing (a sound outside the 3D worlds, a quarter of a second on): it joins in, in step. Otherwise it starts with the rest.
    if (this.sources.length && !this.paused) {
      const in_ = this.fadeMs / 1000; const done = in_ > 0 ? (now - this.begunAt) / in_ : 1;
      if (done < 1) { fade.gain.setValueAtTime(Math.max(0, done), now); fade.gain.linearRampToValueAtTime(1, this.begunAt + in_); }
      const s = ctx.createBufferSource(); s.buffer = far.buffer; s.loop = true; s.connect(fade);
      s.start(now, (Math.max(0, now - this.startedAt) + far.shift) % far.buffer.duration);
      far.src = s; this.sources.push(s);
    }
    return far;
  }

  // It goes: the sound was given a direction, or is over.
  _dropFar() {
    const far = this.far;
    if (!far) return;
    this.far = null;
    if (far.src) {
      const i = this.sources.indexOf(far.src);
      if (i >= 0) this.sources.splice(i, 1);
      try { far.src.stop(); } catch (e) { /* not started */ }
      try { far.src.disconnect(); } catch (e) { /* gone */ }
    }
    for (const n of [far.fade, far.split, far.gl, far.gr]) { try { n.disconnect(); } catch (e) { /* already */ } }
  }

  // A branch's wide speakers let go: its own west and east, and its way into the shared
  // north and south (which stay, for the next background).
  static _wideOff(br) {
    const w = br && br.wide;
    if (!w) return;
    if (w.back) {
      try { w.from.gl.disconnect(w.back[0]); w.from.gr.disconnect(w.back[1]); } catch (e) { /* already */ }
      if (w.set && !w.off) w.set.users = Math.max(0, w.set.users - 1);
      w.off = true;
    }
    for (const n of [w.west, w.east, w.lift, w.shelf, w.plain, w.toned, ...(w.back || [])]) { if (!n) continue; try { n.disconnect(); } catch (e) { /* already */ } }
  }

  static _place(panner, x, y, z, now, instant, same = false) {
    // Never exactly at the listener's own point: the panner's direction would be
    // undefined there. A thing underfoot is a step ahead, centred.
    if (Math.hypot(x, y, z) < 0.05) { x = 0; z = -0.05; }
    if (panner.__pair) { Voice._placePair(panner.__pair, x, y, z, now, instant); return; }
    if (same) {
      // A direction no different from the last one sent is not sent again (web
      // 5.1.0; in the 3D worlds too from 6.3.0, with the panners' distance roll-off
      // turned off only the direction is heard); and a small turn of it waits a
      // thirtieth of a second from the last (SEND_GAP).
      const was = SENT.get(panner);
      if (!instant && was) {
        const m = Math.hypot(x, y, z) * Math.hypot(was[0], was[1], was[2]);
        const cos = m > 0 ? (x * was[0] + y * was[1] + z * was[2]) / m : 1;
        if (cos >= PLACE_SAME) return;
        if (now - was[3] < SEND_GAP && cos >= PLACE_SOON) return;
      }
      SENT.set(panner, [x, y, z, now]);
    }
    panner.__dir = unitDir(x, y, z);     // (where it points now)
    // (6.3.6: the same direction, at this panner's distance of the moment: see wakePanner.)
    const k = panner.__r || 1;
    if (k !== 1) { x *= k; y *= k; z *= k; }
    if (panner.positionX) {
      for (const [p, v] of [[panner.positionX, x], [panner.positionY, y], [panner.positionZ, z]]) {
        if (instant) { p.cancelScheduledValues(now); p.setValueAtTime(v, now); } else glideTo(p, v, now, PLACE_GLIDE);
      }
    } else panner.setPosition(x, y, z);
  }

  // (11.5.2, see STEADY) Put at once, one of the two is there and heard, the other silent. Otherwise the silent one goes where
  // the sound is now, and is heard once it has settled; until that is done, no other move is begun.
  static _placePair(pair, x, y, z, now, instant) {
    const u = unitDir(x, y, z);
    if (instant) {
      for (const g of pair.g) g.gain.cancelScheduledValues(now);
      pair.g[pair.k].gain.setValueAtTime(1, now); pair.g[1 - pair.k].gain.setValueAtTime(0, now);
      for (const p of pair.p) Voice._place(p, x, y, z, now, true);
      pair.busy = 0; pair.dir = u;
      return;
    }
    if (now < pair.busy) return;
    if (pair.dir && u[0] * pair.dir[0] + u[1] * pair.dir[1] + u[2] * pair.dir[2] >= STEADY_SAME) return;
    const from = pair.g[pair.k].gain; pair.k = 1 - pair.k; const to = pair.g[pair.k].gain;
    Voice._place(pair.p[pair.k], x, y, z, now, true);
    const t = now + STEADY_SETTLE;
    from.cancelScheduledValues(now); from.setValueAtTime(1, now); from.setValueAtTime(1, t); from.linearRampToValueAtTime(0, t + STEADY_FADE);
    to.cancelScheduledValues(now); to.setValueAtTime(0, now); to.setValueAtTime(0, t); to.linearRampToValueAtTime(1, t + STEADY_FADE);
    pair.busy = t + STEADY_FADE + 0.005; pair.dir = u;
  }

  // (11.0.0) A sound under way slowed or quickened, and so deeper or higher: the ship's engine as it fails.
  setRate(rate) {
    if (!(rate > 0) || this.ended || this.stopped) return;
    const now = this.ctx.currentTime; const old = this.rate || 1;
    if (this.paused) this.rate = rate;
    else { const at = Math.max(0, now - this.startedAt) * old; this.rate = rate; if (this.dry) this.startedAt = now - at / rate; }
    if (this.ctx === this.audio.ctx) for (const s of this.sources) glideTo(s.playbackRate, rate, now, 0.05);
  }

  // Move a placed sound (3D). Nothing happens outside the 3D world.
  setPosition(x, z, y = 0) {
    this.pos3 = [x, y, z];
    if (!this.dry || !this.audio.spatial) return;
    // (6.3.3) A sound that has ended, or is held, keeps its panner where it last played
    // from: a silent panner does not move inside, whatever it is told, so it is told
    // nothing until it plays again (resume puts it where the sound is then).
    if (this.ended || this.stopped || this.paused) return;
    const now = this.ctx.currentTime;
    // One just carried on after being held (see resume) is put where it now is
    // at once: the player may have come a long way while it was silent.
    const jump = !!this.jump;
    this.jump = false;
    for (const br of [this.dry, this.dull]) if (br && br.panner && !br.shared) Voice._place(br.panner, x, y, z, now, jump, true);
  }

  // Which areas' echoes a placed sound rings in (3D): { areaId: weight }.
  setAreaMix(mix) {
    this.areaMix = mix ? { ...mix } : null;
    const w = this.wet;
    if (!w || !w.taps) return;
    const a = this.audio;
    // (9.1.48) A one-shot still sounding in the engine before this one (a line, a buzzer, a bus) keeps the echo it has: joined to
    // the new engine's areas, every frame failed until it ended, up to eight seconds, and a held run stopped.
    if (this.ctx !== a.ctx) return;
    const now = this.ctx.currentTime;
    // Areas no longer in the mix fade out of it.
    // (6.3.0: a tap's level is sent only when it changes, not in every frame.)
    for (const [id, tap] of w.taps) if (!(this.areaMix && this.areaMix[id]) && tap.want !== 0) { tap.want = 0; glideTo(tap.gain, 0, now, SEND_GLIDE); }
    for (const [key, want] of Object.entries(this.areaMix || {})) {
      // (The mix's keys are strings, as every object key is; the buses are kept
      // by the areas' numbers.)
      const id = Number(key);
      const bus = a.areaBuses.get(id);
      if (!bus) continue;
      let tap = w.taps.get(id);
      if (!tap || tap.bus !== bus) {
        if (tap) { try { tap.disconnect(); } catch (e) { /* gone */ } }
        tap = this.ctx.createGain();
        tap.gain.value = 0;
        tap.bus = bus;
        w.merge.connect(tap);
        tap.connect(bus.gain);
        w.taps.set(id, tap);
      }
      // The desktop's one-shot echo scale for this sound in that area's room. A
      // beacon's beep in a room stretched longer than its own keeps the echo of
      // the plain room: a long tail on a repeating beep sounds like more beeps.
      const OS = RULES.ONCE_SCALE || {};
      let scale = bus.conv ? ((OS[bus.conv.key] || {})[this.name] || 1) : 1;
      if (this.family === 'beacon' && bus.stretch > 1) scale /= bus.stretch;
      const level = clamp(want, 0, 1) * scale;
      if (tap.want !== undefined && Math.abs(tap.want - level) < 1e-3) continue;
      tap.want = level;
      glideTo(tap.gain, level, now, SEND_GLIDE);
    }
  }

  // Level, place and dullness in one call, every frame (3D): the loudness the
  // game worked out for the distance, where the thing is relative to the
  // player, and how far behind.
  setSpatial(level, dx, dz, behind = 0, height = 0) {
    this.setPosition(dx, dz, height);
    this.setVolume(level, level, behind);
  }

  begin(offset = 0) {
    const a = this.audio;
    const dryKey = 'dry:' + this.name;
    const buf = a.buffers.get(dryKey);
    if (!buf) {
      // A long recording not decoded yet: it starts the moment it is ready.
      // (8.2.12) Except a short sound of the moment asked for while everything is being
      // decoded again for an engine at another rate (_rateChanged): by the time it is ready
      // its moment has passed, and every footstep and beep that had waited came out together
      // in one burst. One that waited more than a quarter of a second then is left out.
      const again = a._redecoding;
      const asked = performance.now();
      a._decode(dryKey, this.pair.dry).then(() => {
        if (this.stopped) return;
        if (again && !this.loop && this.pair.dry.frames <= BIG_FRAMES && performance.now() - asked > 250) { this.stop(); return; }
        this.begin(offset);
      }).catch(() => this.stop());
      return;
    }
    if (buf && this.pair.dry.frames > BIG_FRAMES) a._noteBig(dryKey);
    this.dry = this._branch(buf);
    // (9.1.6) A wide background's north and south speakers: at once in the 3D worlds, where it
    // was asked for by name; elsewhere a moment on, if it is still a background then.
    if (this.dry.wide && buf.numberOfChannels === 2) {
      if (a.spatial) this._widen(true);
      else {
        const br = this.dry;
        setTimeout(() => { if (this.dry === br && !this.posd) this._widen(false); }, WIDE_BACK_AFTER * 1000);
      }
    }
    const dullBuf = this.pair.dull ? a.buffers.get('dull:' + this.name) : null;
    if (dullBuf && a.room !== 'tunnel') this.dull = this._branch(dullBuf, false, a.spatial ? (this.dry.panner || null) : null);
    // The echo. A looping sound gets its own (see AudioEngine._loopWet), played in
    // step with it, so it stops, pauses and fades with it as the desktop's does.
    // Anything else sends into the room's convolver; a loop sound played once gets
    // the plain room's first take, as the desktop's one-shot echo of a loop.
    // (10.0.13) `echo`: a sound with a room of its own (the Monastery's choir, always in its church) keeps that room's echo,
    // even where there is none. Not in the 3D worlds, whose echo is each area's.
    const rooms = RULES.ROOMS[this.name] || [];
    const room = this.echo || a.room;
    const loopWet = (a.room && !this.echo && this.send > 0 && rooms.includes(a.room) && this.loop && !a.spatial)
      ? a._loopWet(a.room, this.name, buf) : null;
    // (10.0.15, Russell, 23 December 2026: "the reverb doesn't match some parts of the game".) Every sound with an echo level rings
    // in the areas of a world. Until then only one with a list of rooms did, and that list is of the older modes' sounds: the
    // creatures, the pools, a toy room's beacon, footsteps on grass and more were dry in places where everything else rang.
    if (a.spatial && this.send > 0 && (!this.direct || this.sendSet)) {
      // 3D: the echo is sent to the buses of the areas the sound is in (see
      // setAreaMix), each with that area's own echo. The level is the plain
      // room's one-shot scale, as a one-shot in that room would get.
      const ctx = this.ctx;
      const split = ctx.createChannelSplitter(2);
      const wl = ctx.createGain();
      const wr = ctx.createGain();
      const merge = ctx.createChannelMerger(2);
      wl.gain.value = 0; wr.gain.value = 0;
      this.dry.fade.connect(split);
      split.connect(wl, 0); split.connect(wr, 1);
      wl.connect(merge, 0, 0); wr.connect(merge, 0, 1);
      this.wet = { split, wl, wr, merge, taps: new Map() };
      this.wetScale = 1;
      if (this.areaMix) this.setAreaMix(this.areaMix);
    } else if (loopWet) {
      const br = this._branch(loopWet, true);
      this.wet = { buffer: loopWet, fade: br.fade, split: br.split, wl: br.gl, wr: br.gr, merge: br.merge, panner: br.panner, wide: br.wide };
      this.wetScale = loopWet.__round || ECHO_ROUND;      // (9.1.7: all round, as loud as it was; see ECHO_ROUND)
    } else if (room && this.send > 0 && (rooms.includes(room) || (this.sendSet && !a.spatial))) {
      const takes = RULES.TAKES[this.name] || 1;
      const once = !this.loop && (this.pair.dry.loop || reverbIsLoop(this.name));
      const conv = once ? a._convolver(room, 0, true)
        : (a._convolver(room, Math.floor(Math.random() * takes)) || a._convolver(room, 0));
      if (conv) {
        const ctx = this.ctx;
        const split = ctx.createChannelSplitter(2);
        const wl = ctx.createGain();
        const wr = ctx.createGain();
        const merge = ctx.createChannelMerger(2);
        wl.gain.value = 0; wr.gain.value = 0;
        this.dry.fade.connect(split);
        split.connect(wl, 0); split.connect(wr, 1);
        wl.connect(merge, 0, 0); wr.connect(merge, 0, 1);
        merge.connect(conv);
        this.wet = { split, wl, wr, merge, conv };
        // The desktop's echo of a one-shot is never louder at its peak than 0.9 of
        // full scale (reverb_apply); the factor it scales by comes from the build.
        // A variation's own factor for the game's sounds; an event recording gets
        // its room's (the build works those out for the rooms only).
        const OS = RULES.ONCE_SCALE || {};
        const own = (OS[conv.key] || {})[this.name];
        const base = this.pair.dry.lazy ? (OS[conv.key.replace(/\/[^#]*/, '')] || {})[this.name] : undefined;
        this.wetScale = own || base || 1;
      }
    }
    const now = this.ctx.currentTime;
    // Nothing has sounded yet: the first levels are set outright, not glided to
    // (the desktop sets a channel's volume before it is ever mixed).
    this.begunAt = now;
    for (const br of [this.dry, this.far, this.dull, this.wet && this.wet.buffer ? this.wet : null]) {
      if (!br) continue;
      if (this.fadeMs > 0) {
        br.fade.gain.setValueAtTime(0, now);
        br.fade.gain.linearRampToValueAtTime(1, now + this.fadeMs / 1000);
      }
    }
    this.apply(true);
    this._startSources(offset);
  }

  // Carry a looping sound over to a fresh sound engine (see AudioEngine.recover).
  // (`late`, 8.2.0: the old copy plays on for that many seconds, fading out (8.2.15: by its own
  // fade), and is left to go with the old engine; the new copy fades in over it.)
  rebind(oldCtx, late = 0) {
    if (this.stopped || this.ended) return;
    // A loop still being decoded begins in the new engine when it is ready.
    if (this.loop && !this.dry) { this.ctx = this.audio.ctx; return; }
    // One fading out was on its way out anyway.
    // (8.2.15: in the middle of a run (`late`) the old engine is working and is kept: the
    // fade finishes there, as a one-shot plays out there, and it is just no longer tracked
    // here. Cut dead, a background fading out under the next level's would have clicked.)
    if (this.fadingOut) { if (late > 0) this.audio.live.delete(this); else this.stop(); return; }
    if (!this.loop || !this.dry) {
      // A one-shot plays out where it began (see recover); it is just no longer
      // tracked here. (6.3.7: one that was being held has nowhere to carry on, its
      // engine is going: it is stopped, so nothing waits for it to end.)
      if (this.paused) this.stop();
      this.audio.live.delete(this);
      return;
    }
    const wasPaused = this.paused;
    const offset = wasPaused ? this.offset : Math.max(0, oldCtx.currentTime - this.startedAt) * (this.rate || 1);
    this._endTail(0, oldCtx.currentTime);   // (6.3.7: a ringing echo belongs to the old engine)
    if (late > 0 && !wasPaused) {
      // (8.2.0) Its nodes belong to the old engine and go when it is closed (_renew).
      // (8.2.15) The old copy fades itself out over `late` (it used to go under the old
      // engine's whole output, which took every other sound there with it).
      for (const br of [this.dry, this.far, this.dull, this.wet]) {
        if (br && br.fade) { try { glideTo(br.fade.gain, 0, oldCtx.currentTime, late); } catch (e) { /* closed already */ } }
      }
      for (const s of this.sources) { s.onended = null; try { s.stop(oldCtx.currentTime + late); } catch (e) { /* not started */ } }
      this.sources = [];
    } else {
      this._stopSources();
      this._disconnect();
    }
    this.ctx = this.audio.ctx;
    this.dry = this.dull = this.wet = this.far = null;
    // (8.2.12) A time on the old engine's clock; the new one starts again from nothing, and
    // against it a held loop's echo was taken for "still being brought back" and cut dead.
    this.echoBack = undefined;
    this.fadeMs = late > 0 && !wasPaused ? late * 1000 : 0;
    this.paused = false;
    this.begin(offset);
    if (wasPaused) this.pause(undefined, false);     // (held again in silence: no echo to ring out)
  }

  _startSources(offset, now = this.ctx.currentTime, echoLate = 0) {
    this.sources = [];
    if (!(offset > 0)) offset = 0;       // (6.3.7: never below nothing, nor not a number)
    let first = null;
    // (6.3.6) A placed one-shot starts a few milliseconds on (START_LEAD), so that its
    // panner's new place has surely reached the sound's own thread before its first sample.
    if (!this.loop && this.dry && this.dry.panner) now += START_LEAD;
    for (const br of [this.dry, this.far, this.dull, this.wet && this.wet.buffer ? this.wet : null]) {
      if (!br) continue;
      const s = this.ctx.createBufferSource();
      s.buffer = br.buffer;
      s.loop = this.loop;
      if (this.rate && this.rate !== 1) s.playbackRate.value = this.rate;
      s.connect(br.fade);
      // (6.3.7: a baked echo carried on while its old self still rings starts a moment
      // later, that much further on, so it is still in step: see resume.)
      const late = br === this.wet ? echoLate : 0;
      if (this.loop) s.start(now + late, (offset + late + (br.shift || 0)) % br.buffer.duration);
      else if (offset < br.buffer.duration) s.start(now, offset);
      else continue;
      br.src = s;
      this.sources.push(s);
      if (!first) first = s;
    }
    this.startedAt = now - offset / (this.rate || 1);
    if (first && !this.loop) {
      first.onended = () => { if (!this.paused && !this.stopped) this._finish(); };
    }
    if (!first) this._finish();
  }

  _finish() {
    this.ended = true;
    this.audio.live.delete(this);
    // The echo rings on by itself; the nodes go once it has.
    setTimeout(() => this._disconnect(), 4000);
  }

  _disconnect() {
    this._dropFar();
    for (const br of [this.dry, this.dull]) {
      if (!br) continue;
      try { br.merge.disconnect(); } catch (e) { /* already */ }
      // (6.3.0: the panner too. Left connected to the mix, it stayed in the audio
      // graph for good, one for every placed sound ever played. 6.3.1: handed on to
      // the next sound instead of unplugged, see PANNERS.)
      if (br.panner && !br.shared) this.audio.givePanner(br.panner);
      br.panner = null;
      Voice._wideOff(br);
    }
    if (this.wet) {
      try { this.wet.merge.disconnect(); } catch (e) { /* already */ }
      const w = this.wet;
      if (w.panner) { this.audio.givePanner(w.panner); w.panner = null; }
      Voice._wideOff(w);
      for (const tap of (this.wet.taps || new Map()).values()) { try { tap.disconnect(); } catch (e) { /* already */ } }
    }
  }

  _set(param, v, instant) {
    const now = this.ctx.currentTime;
    // A level no different from the last one sent is not sent again (every sound's
    // levels are set every frame; web 5.1.0, and in the 3D worlds too from 6.3.0);
    // nor one too little different to hear (LEVEL_SAME); and a small change waits a
    // thirtieth of a second from the last (SEND_GAP). A level going to or from
    // nothing is always sent.
    const was = SENT.get(param);
    if (!instant && now > this.begunAt && was !== undefined) {
      const d = Math.abs(was[0] - v);
      const top = Math.max(was[0], v);
      if (d < 1e-4) return;
      if (v > 0 && was[0] > 0) {
        if (d < LEVEL_SAME * top) return;
        if (now - was[1] < SEND_GAP && d < SEND_BIG * top) return;
      }
    }
    SENT.set(param, [v, now]);
    if (instant || now <= this.begunAt) { param.cancelScheduledValues(now); param.setValueAtTime(v, now); }
    // (6.3.7) A straight glide that ends, see LEVEL_GLIDE. The last glide has nearly
    // always ended by now (a level is sent at most once a frame), and then the level is
    // exactly what was last sent: the glide starts from there, with nothing to cancel
    // and nothing asked of the audio thread. Otherwise from wherever the level has got to.
    else if (was !== undefined && now - was[1] > LEVEL_GLIDE + 0.004) {
      param.setValueAtTime(was[0], now);
      param.linearRampToValueAtTime(v, now + LEVEL_GLIDE);
    } else glideTo(param, v, now, LEVEL_GLIDE);
  }

  get busy() { return !this.stopped && !this.ended; }

  setVolume(left, right = left, behind = null) {
    this.l = clamp(left, 0, 1);
    this.r = clamp(right, 0, 1);
    if (behind !== null && behind !== undefined) this.behind = clamp(behind, 0, 1);
    // (Binaural: a sound the mode pans, or says is in front of or behind you, has a direction.)
    if (!this.posd && (this.l !== this.r || (behind !== null && behind !== undefined))) this.posd = true;
    this.apply();
  }

  setBehind(b) { this.setVolume(this.l, this.r, b); }

  // Binaural (web 5.0.0): a branch that began plain, or as a wide background,
  // gets its panner the first time the mode gives the sound a direction.
  _binPanner(br) {
    if (br.panner) return br.panner;
    this._toMono(br);
    const steady = this.steady && !this.audio.spatial;     // (11.5.2)
    const share = (this.audio.spatial || steady) && br === this.dull && this.dry && this.dry.panner ? this.dry.panner : null;
    const p = share || (steady ? this.audio.takeSteady(this.dir[0], 0, this.dir[1]) : this.audio.takePanner(this.dir[0], 0, this.dir[1], null));
    if (share) br.shared = true;
    if (br.wide) {
      try { br.gl.disconnect(br.wide.west); br.gr.disconnect(br.wide.east); } catch (e) { /* already */ }
      // (6.3.0: the wide pair's own panners go too, not only their way out. 9.1.6: and its
      // way into the north and south speakers, if it has one.)
      Voice._wideOff(br);
      if (br === this.dry) this._dropFar();
      br.wide = null;
    } else {
      try { br.merge.disconnect(); } catch (e) { /* already */ }
    }
    br.merge.connect(p);
    br.panner = p;
    return p;
  }

  // A branch that began with the recording's two channels, and is now placed (the
  // mode gave the sound a direction after it began, web 6.0.0; a beacon in a mode
  // that turns begins as a wide loop until its first frame): from here on it plays
  // the one-channel copy, from the same point, in the same instant.
  _toMono(br) {
    if (!br || !br.buffer || br.buffer.numberOfChannels < 2) return;
    const mono = monoCopy(this.ctx, br.buffer);
    if (mono === br.buffer) return;
    br.buffer = mono;
    const old = br.src;
    if (!old || this.paused || this.stopped || this.ended) return;   // (held: it carries on from br.buffer)
    const now = this.ctx.currentTime;
    const offset = Math.max(0, now - this.startedAt);
    if (!this.loop && offset >= mono.duration) return;
    const s = this.ctx.createBufferSource();
    s.buffer = mono;
    s.loop = this.loop;
    s.connect(br.fade);
    s.start(now, this.loop ? offset % mono.duration : offset);
    if (old.onended) { s.onended = old.onended; old.onended = null; }
    try { old.stop(now); } catch (e) { /* not started */ }
    const i = this.sources.indexOf(old);
    if (i >= 0) this.sources[i] = s; else this.sources.push(s);
    br.src = s;
  }

  // The clean sound giving way to its dull copy as the thing goes behind the
  // player, and the echo swelling with it.
  apply(instant = false) {
    if (!this.dry) return;
    let b = this.behind; let l = this.l; let r = this.r;
    // (6.3.6) A placed sound heard again after its level was nothing (a beacon you walked
    // out of earshot of, and back): nothing went through its panners meanwhile, so they
    // are woken, as a panner from the pool is (see AudioEngine.wakePanner).
    const quiet = Math.max(l, r) <= 0;
    const again = this.quiet === true && !quiet && !this.paused && !this.ended && !this.stopped;
    this.quiet = quiet;
    if (again && (this.placed || this.binPlaced)) {
      const at = this.placed ? this.pos3 : null;
      for (const br of [this.dry, this.dull]) {
        if (!br || !br.panner || br.shared) continue;
        this.audio.wakePanner(br.panner);
        if (at) Voice._place(br.panner, at[0], at[1], at[2], this.ctx.currentTime, true);
      }
      // (6.3.7: its level is no longer set outright here. 6.3.6 did, and a beacon
      // walking back into earshot jumped from nothing to its level in one sample, a
      // click at the edge of hearing every time. The panner is new and already in
      // its place, so the level comes in with the usual short glide.)
    }
    if (this.binPlaced) {
      // The way the thing lies in the world, from the levels the mode worked out:
      // one side is full and the other lowered by how far to the side it is (the
      // desktop's pan, east over distance), and `behind` is above nothing only for
      // a thing to the south. Played at a place, the place itself says.
      const level = Math.max(l, r);
      if (this.atRel) this.dir = this.atRel;
      else if (level > 1e-6) {
        const pan = clamp((r - l) / level, -1, 1);
        const c = Math.sqrt(Math.max(0, 1 - pan * pan));
        this.dir = [pan, b > 0 ? c : -c];
      }
      const now = this.ctx.currentTime;
      const first = !this.dry.panner;
      for (const br of [this.dry, this.dull]) {
        if (!br) continue;
        const had = !!br.panner;
        // (6.3.3: an ended or held sound's panner stays where it last played from, as in setPosition.)
        if (this.ended || this.stopped || (had && this.paused)) continue;
        const p = this._binPanner(br);
        if (!br.shared) Voice._place(p, this.dir[0], 0, this.dir[1], now, instant || !had || again, true);
      }
      if (first) instant = true;
      // How far behind you it is heard: by the way you face now.
      const f = this.audio.facing || 0;
      const back = -(this.dir[0] * Math.sin(f) - this.dir[1] * Math.cos(f));
      b = back <= 0 ? 0 : Math.min(1, Math.pow(back, RULES.BEHIND_CURVE || 1.5));
      l = r = level;
    }
    this.heard = [l, r, b];
    let dg;
    if (this.dull) {
      dg = 1.0 - b * (1.0 - RULES.BEHIND_DRY_MIN);
      this._set(this.dull.gl.gain, Math.min(1.0, l * b), instant);
      this._set(this.dull.gr.gain, Math.min(1.0, r * b), instant);
    } else {
      dg = 1.0 - b * RULES.BEHIND_NO_COPY_DROP;
    }
    this._set(this.dry.gl.gain, l * dg, instant);
    this._set(this.dry.gr.gain, r * dg, instant);
    if (this.far) { this._set(this.far.gl.gain, l * dg, instant); this._set(this.far.gr.gain, r * dg, instant); }      // (10.0.20)
    this.refreshWet(instant);
  }

  refreshWet(instant = false) {
    if (!this.wet) return;
    const a = this.audio;
    let send = this.send;
    const [hl, hr, hb] = this.heard || [this.l, this.r, this.behind];
    if (this.family === 'enemy') send *= 1.0 + RULES.REVERB_ENEMY_FAR * (1.0 - Math.min(1.0, Math.max(hl, hr)));
    send *= 1.0 + RULES.BEHIND_WET * hb;
    let g = a.roomGain * this.playGain;
    let lean = a.roomLean;
    if (this.srcGain !== null) {
      g = Math.sqrt(Math.max(0.0, a.roomGain * this.srcGain)) * this.playGain;
      lean = 0.5 * (a.roomLean + this.srcLean);
    }
    // (A wall to the west is on your left facing north, and on your right facing south.)
    if (a.binaural && !a.spatial && a.facing) lean *= Math.cos(a.facing);
    lean = clamp(lean + this.playLean, -1, 1);
    let wl = hl * send * g;
    let wr = hr * send * g;
    if (lean < 0) wr *= 1.0 + lean;
    else if (lean > 0) wl *= 1.0 - lean;
    const k = this.wetScale || 1;
    this._set(this.wet.wl.gain, clamp(wl, 0, 1) * k, instant);
    this._set(this.wet.wr.gain, clamp(wr, 0, 1) * k, instant);
  }

  _stopSources() {
    for (const s of this.sources) {
      s.onended = null;
      try { s.stop(); } catch (e) { /* not started */ }
      try { s.disconnect(); } catch (e) { /* gone */ }
    }
    this.sources = [];
  }

  // (10.0.21, the bug hunt; Russell, 24 December 2026: "Yes, fade every stopped sound".) A sound that is sounding when it is
  // stopped ended on whatever sample it had reached, a step to nothing in one sample: a click, at every one of the modes'
  // stops (a shot enemy's voice, a beacon at a pickup, a buzz that has gone by, the loops of a finished level). Now its level
  // is brought to nothing over STOP_FADE (8 thousandths of a second) and its sources stop at the end of that. Everything
  // else about a stop is as it was, at once: it is `stopped`, it holds no sources, it is no longer live. Not when the engine
  // is not running (a stop scheduled then would sound when the phone gives the sound back), not for a sound that is held
  // or has not begun to sound (played and stopped in the same instant, it stays silent): those stop at once, as before.
  // False if it could not be done, and then the sources are cut as before.
  _softStop() {
    try {
      const ctx = this.ctx;
      if (!ctx || ctx.state !== 'running' || this.paused || this.ended || !this.dry || !this.sources.length) return false;
      const now = ctx.currentTime;
      if (!(now > this.begunAt)) return false;
      for (const br of [this.dry, this.far, this.dull, this.wet && this.wet.buffer ? this.wet : null]) {
        if (br && br.fade) glideTo(br.fade.gain, 0, now, STOP_FADE);
      }
      for (const s of this.sources) {
        s.onended = null;
        try { s.stop(now + STOP_FADE); } catch (e) { /* not started */ }
        setTimeout(() => { try { s.disconnect(); } catch (e) { /* gone */ } }, 250);
      }
      this.sources = [];
      return true;
    } catch (e) { return false; }
  }

  stop() {
    if (this.stopped) return;
    this.stopped = true;
    for (const f of this.followers.splice(0)) f.stop();
    if (!this._softStop()) this._stopSources();
    this._endTail(0.03);
    this.audio.live.delete(this);
    setTimeout(() => this._disconnect(), 4000);
  }

  fadeout(ms) {
    // (Its followers fade with it, and are kept until it stops, so a stopAllLoops
    // that spares it while it fades spares them too.)
    for (const f of this.followers) f.fadeout(ms);
    if (this.stopped || !this.dry) { this.stop(); return; }
    if (!(ms >= 0)) ms = 0;
    // (10.0.22, the bug hunt) A second fade never lengthens one under way: the first one's end cut the sound off in the middle
    // of the longer fade.
    const ends = performance.now() + ms;
    if (this.fadingOut && this.fadeEnds <= ends) return;
    this.fadeEnds = ends;
    this.fadingOut = true;
    const now = this.ctx.currentTime;
    for (const br of [this.dry, this.far, this.dull, this.wet && this.wet.buffer ? this.wet : null]) {
      if (!br) continue;
      const g = br.fade.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(0, now + ms / 1000);
    }
    setTimeout(() => this.stop(), ms + 30);
  }

  // Held where it is, and carrying on from there. (`now` is the clock's reading
  // to go by: AudioEngine.holdAll gives several voices the same one.)
  pause(now = this.ctx.currentTime, ring = true) {
    if (this.paused || this.stopped || this.ended || !this.dry) return;
    // (6.3.7) Never before the sound's own beginning: a placed one-shot starts a few
    // milliseconds on (START_LEAD), and a pause landing in those milliseconds gave an
    // offset below nothing, which the browser refuses to start from when the sound
    // carries on (the resume stopped part-way, and every beacon after it stayed held).
    this.offset = Math.max(0, now - this.startedAt) * (this.rate || 1);
    // (10.0.22: a sound of the moment held in the middle, a line of Bella's most of all, is let down over STOP_FADE and brought
    // back up as gently, not cut and begun on whatever sample it had reached.)
    const soft = !this.loop && !this.fadingOut && this._softStop();
    this.softHeld = soft;
    this.paused = true;
    if (ring) this._ringOut(now);
    if (!soft) this._stopSources();
  }

  resume(now = this.ctx.currentTime) {
    if (!this.paused || this.stopped) return;
    this.paused = false;
    this.jump = true;
    this._reaim(now);
    if (this.softHeld) {
      this.softHeld = false;
      const at = now + (this.dry.panner ? START_LEAD : 0);
      for (const br of [this.dry, this.far, this.dull]) {
        if (!br) continue;
        const g = br.fade.gain; g.cancelScheduledValues(now); g.setValueAtTime(0, now); g.setValueAtTime(0, at); g.linearRampToValueAtTime(1, at + STOP_FADE);
      }
    }
    // (6.3.7) The baked echo comes back in step, over a few milliseconds; if its old
    // self is still ringing out, that is taken away first.
    const w = this.wet && this.wet.buffer ? this.wet : null;
    let late = 0;
    if (w && this.loop && !this.fadingOut) {
      const g = w.fade.gain;
      if (this.tail && now < this.tail.until) {
        late = RING_CROSS;
        this._endTail(RING_CROSS, now);
      } else {
        this._endTail(0, now);
        g.cancelScheduledValues(now);
        g.setValueAtTime(0, now);
      }
      g.setValueAtTime(0, now + late);
      g.linearRampToValueAtTime(1, now + late + RING_BACK);
      this.echoBack = now + late;
    }
    this._startSources(this.offset, now, late);
  }

  // (6.3.7) A held loop's baked echo rings out instead of stopping with it: its source
  // is taken out of the ones a hold stops, and dies away on the echo's own fade.
  _ringOut(now) {
    const w = this.wet && this.wet.buffer ? this.wet : null;
    if (!w || !this.loop || !w.src || this.fadingOut) return;
    const src = w.src;
    const g = w.fade.gain;
    // Where the echo's fade stands, worked out here (not every browser says, of a
    // level in the middle of a glide): full, unless it is still fading in.
    let level = 1;
    if (this.fadeMs > 0 && now < this.begunAt + this.fadeMs / 1000) level = (now - this.begunAt) / (this.fadeMs / 1000);
    if (this.echoBack !== undefined && now < this.echoBack + RING_BACK) level = Math.max(0, (now - this.echoBack) / RING_BACK);
    // (An echo not yet faded in, or one still being brought back: nothing to ring.)
    if (!(level > 0.05)) return;
    const i = this.sources.indexOf(src);
    if (i >= 0) this.sources.splice(i, 1);
    w.src = null;
    this._endTail(0, now);
    g.cancelScheduledValues(now);
    g.setValueAtTime(level, now);
    g.exponentialRampToValueAtTime(level * 0.001, now + RING_OUT);
    g.setValueAtTime(0, now + RING_OUT);
    try { src.stop(now + RING_OUT + 0.02); } catch (e) { /* not started */ }
    const tail = { src, from: now, level, until: now + RING_OUT };
    src.onended = () => { try { src.disconnect(); } catch (e) { /* gone */ } if (this.tail === tail) this.tail = null; };
    this.tail = tail;
  }

  // The ringing echo taken away over `secs` (at once if nothing).
  _endTail(secs = 0, now = this.ctx.currentTime) {
    const t = this.tail;
    if (!t) return;
    this.tail = null;
    const w = this.wet;
    if (secs > 0 && w && w.fade && now < t.until) {
      const g = w.fade.gain;
      // (Where the ring-out has got to, worked out as in _ringOut.)
      const level = t.level * Math.pow(0.001, clamp((now - t.from) / RING_OUT, 0, 1));
      g.cancelScheduledValues(now);
      g.setValueAtTime(level, now);
      g.linearRampToValueAtTime(0, now + secs);
      try { t.src.stop(now + secs); } catch (e) { /* not started */ }
    } else {
      t.src.onended = null;
      try { t.src.stop(); } catch (e) { /* not started */ }
      try { t.src.disconnect(); } catch (e) { /* gone */ }
    }
  }

  // (6.3.3) Before a held sound plays again: each of its panners is put where the sound
  // is now. (6.3.6: and woken, see AudioEngine.wakePanner, so it starts exactly there even
  // if you turned while it was held; until now a panner that last played far from there
  // was swapped for another, which had the same fault.)
  _reaim(now) {
    let at = null;
    if (this.placed && this.pos3) at = this.pos3;
    else if (this.binPlaced) at = [this.dir[0], 0, this.dir[1]];
    if (!at) return;
    for (const br of [this.dry, this.dull]) {
      if (!br || !br.panner) continue;
      if (br.shared) {
        // (It plays through the clean branch's panner: follow it if that one was swapped.)
        if (this.dry && this.dry.panner && br.panner !== this.dry.panner) {
          try { br.merge.disconnect(br.panner); } catch (e) { /* already */ }
          br.panner = this.dry.panner;
          br.merge.connect(br.panner);
        }
        continue;
      }
      this.audio.wakePanner(br.panner);
      Voice._place(br.panner, at[0], at[1], at[2], now, true);
    }
    this.jump = false;
  }
}
