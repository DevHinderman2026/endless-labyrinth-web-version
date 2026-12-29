// The Monastery (web 10.0.0, Russell's design, 22 December 2026).
//
// A calm mode: nothing in it can hurt you. You walk a dark monastery with three minutes on the clock. Somewhere a
// ring of keys is shaken, again and again. Find it by ear and step onto it: it unlocks a monk's cell, and he joins
// the chant from where his cell is, so the choir grows with every key. Each key lies a little farther off
// than the last. Time credits of 10, 20 and 30 seconds lie among the keys, one at a time, with the beacons and the
// coins of every mode (chaos-credits.js). Every fifth monk opens a new wing: the great bell tolls, the heavy door
// opens, and you walk through, the choir coming with you, into a bigger place with a background and an echo of its
// own. The clock waits meanwhile. When the time runs out, the run ends. The score is the keys found.
//
// The choir. The monk on Russell's recording sings alone; tools/monastery/ makes five more men of him. Each of the first
// MK_PLACES monks has a place and a voice of his own, which plays from the start of the run, unheard until he is free, so
// that all of them sing the same words. From then on each new monk joins one of the places: it swells as he comes in, and
// the choir as a whole goes on growing.
// (10.0.14, Russell, 23 December 2026: the choir seemed to stop growing "past 10 or 20 keys"; the monks must come in at random
// moments, not "all squashed together"; and the chant must move round you as you turn. All three were so: it stopped at
// sixteen; the first three men sang in the same instant, the next three 47 thousandths of a second on; and eight men evenly
// round you sound the same whichever way you face. Now each man's delay is drawn at random for every run, and the choir stands
// together on one side of the wing, in a bow that widens as it grows, so it has a place to turn toward.)
//
// Chaos Mode plays Monastery levels too (js/modes/chaos.js): a number of monks to free, in one wing, then an exit.
//
// Russell's recordings, all from Pixabay: see credits.html.

import { timeLeftLine } from '../clock.js';     // (10.0.12) one voice for every clock
import { aliasRecording } from './events/sounds.js';
import { AMBIENCE_LEVEL, BACKGROUND_SEND } from './ultimate.js';
import { RULES } from '../sound-rules.js';
import { creditBeacon, creditCoins } from './chaos-credits.js';

export const STATE = 'monastery';
export const BOARD = 'monastery';

// ------------------------------------------------------------------ constants
export const MK_STEP = 3.0;                     // one step, in the game's units
export const MK_REACH = 3.0;                    // one step from a key or a credit is reaching it
export const MK_START_TIME = 180.0;             // Russell: three minutes
export const MK_WING = 5;                       // monks to a wing
export const MK_HALF = [33.0, 7.5];             // a wing: this far each way from its middle, and this much more each wing
export const MK_KEY_DIST = [12.0, 1.5, 6.0];    // a key: at least this far from you, this much more each key, within a span of
export const MK_KEY_GAIN = 1.0;
export const MK_KEY_FLOOR = [0.16, 0.26];       // a key is never quieter than this, however far (10.0.14: more, over a choir that grows)
export const MK_KEY_WAIT = 0.9;                 // seconds after one key is taken before the next is shaken
// (Russell: ten, twenty or thirty seconds.) One lies in the wing at a time, and never disappears.
export const MK_CREDIT_VALUES = [10, 20, 30];
export const MK_CREDIT_WEIGHTS = [50, 33, 17];
export const MK_CREDIT_CHANCE = 0.4;            // as each key appears, when none lies there
export const MK_CREDIT_DIST = [8.0, 18.0];
export const MK_CREDIT_APART = 9.0;             // from the key
export const MK_CREDIT_GAIN = 0.7;
export const MK_CREDIT_FLOOR = 0.12;
// The choir.
export const MK_PLACES = 12;
export const MK_VOICES = ['mk_monk_1', 'mk_monk_2', 'mk_monk_4', 'mk_monk_3', 'mk_monk_6', 'mk_monk_5'];     // (in the order they are freed)
export const MK_BOW = 13 * Math.PI / 180;       // from one monk's place to the next one's, out from the middle of the choir
export const MK_LATE = [0.32, 0.055, 0.022];    // seconds a monk may come in after the first: at most this; the first five at least this far from one another, and the rest this
export const MK_CHOIR_GAIN = 0.42;              // one monk alone, beside his cell
export const MK_CHOIR_FLOOR = 0.35;             // a monk is never quieter than this share, from across the wing
export const MK_CHOIR_GROW = [0.62, 60];         // the whole choir's loudness goes by the number of monks to this power (in halves: 20 monks 8 dB over one), up to this many
export const MK_SWELL = [0.7, 5.0];             // a monk who joins a place already taken: it swells by this share, and settles over this many seconds
export const MK_CHOIR_EASE = 1.2;               // seconds a voice takes to come in
export const MK_CHOIR_SEND = [0.35, 0.55];      // its echo: one monk's, and a full choir's
// (10.0.13, Russell: "the monk chant should always have reverb", the halls as they are.) The choir rings like the great church
// in every wing, even the garden, which has no echo; your steps, the keys and the rest ring as the wing does. In Chaos the
// choir had the echo of whatever wing the level was in, and in the garden none.
export const MK_CHOIR_ROOM = 'cathedral';
export const MK_CELL_AFTER = 0.35;              // the cell's lock, after the key is taken; its monk sings from MK_SING_AFTER
export const MK_SING_AFTER = 1.9;
// The walk into the next wing, in seconds from a second after its key was taken.
// (10.0.14, Russell chose the walk for the low chant, which was the mode's first sound until 10.0.13: the bell, the choir falls
// silent, the low chant rises alone, the door, your steps, and the choir comes back as you arrive. The walk is two seconds longer
// for it: the chant is one swell, loudest from two to six seconds in.)
export const MK_WALK = { bell: 1.6, low: 2.4, door: 3.6, air: 4.3, steps: [5.0, 5.5, 6.0, 6.5, 7.0, 7.5], there: 8.4 };
export const MK_CHOIR_WALK = 0;                 // the choir's share of itself while you walk
export const MK_LOW_GAIN = 0.7;
export const MK_LOW_FADE = 2200;                // ms, from your arrival
// The wings, in order, and round again: a background the game has had for its events, and the room it rings like.
export const MK_WINGS = [
  { say: 'the chapel', air: 'evt_amb_cathedral', room: 'cathedral', level: 0.8 },
  { say: 'the garden', air: 'evt_amb_morning_birds', room: 'open', level: 0.7 },
  { say: 'the library', air: 'evt_amb_library', room: 'hall', level: 0.8 },
  { say: 'the room with the fire', air: 'evt_amb_fireplace', room: 'hall', level: 0.7 },
  { say: 'the crypt', air: 'evt_amb_water_drip', room: 'cathedral', level: 0.8 },
  { say: 'the bell tower', air: 'evt_amb_howling_wind', room: 'tower', level: 0.6 },
];
export const MK_KEY = 'mk_key';
export const MK_KEY_TAKEN = 'mk_key_taken';
export const MK_CELL = 'mk_cell';
export const MK_BELL = 'mk_bell';
export const MK_HIGH = 'mk_high';
export const MK_LOW = 'mk_low';
export const MK_DOOR = 'mu_door_open';          // the Museum's heavy door
const STEPS = ['step_stone_1', 'step_stone_2', 'step_stone_3', 'step_stone_4'];
// Chaos: the exit, and how far off it appears; a key's distance there grows with the level's step, not with the run.
export const MK_EXIT_RANGE = [15.0, 28.0];
export const MK_EXIT_REACH = 3.0;
export const MK_CHAOS_HALF = 36.0;

const ROOMS = ['lab', 'tower', 'battle', 'cathedral', 'hall'];
for (const n of [MK_KEY, MK_KEY_TAKEN, MK_CELL, MK_BELL, MK_LOW, MK_HIGH]) { RULES.ROOMS[n] = ROOMS; RULES.FAMILY[n] = n === MK_KEY ? 'beacon' : 'event'; }

// ------------------------------------------------------------------ helpers
const rand = () => Math.random();   // (read afresh each time, as every mode does)
const uniform = (a, b) => a + (b - a) * rand();
const choice = (arr) => arr[Math.floor(rand() * arr.length)];
const plural = (n, word, many = word + 's') => (n === 1 ? word : many);
const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function weighted(values, weights) {
  let r = rand() * weights.reduce((s, w) => s + w, 0);
  for (let i = 0; i < values.length; i++) { r -= weights[i]; if (r < 0) return values[i]; }
  return values[0];
}

export function halfOf(wing) { return MK_HALF[0] + MK_HALF[1] * wing; }
// The band, in units from you, the nth key of a run lies in (the first is 1).
export function keyBand(n) { const lo = MK_KEY_DIST[0] + MK_KEY_DIST[1] * (Math.max(1, n) - 1); return [lo, lo + MK_KEY_DIST[2]]; }
// How loud each place of the choir is, for so many monks: more men, each a little softer, the whole growing.
export function placeGain(place, monks) {
  if (place >= monks) return 0;
  const full = Math.pow(Math.min(monks, MK_CHOIR_GROW[1]), MK_CHOIR_GROW[0] / 2);      // the whole choir, beside one man
  return MK_CHOIR_GAIN * full / Math.sqrt(Math.min(monks, MK_PLACES));
}
// How far the choir has come: 0 for one monk, 1 for MK_CHOIR_GROW's number of them.
export function choirShare(monks) { return monks < 2 ? 0 : Math.min(1, Math.log(monks) / Math.log(MK_CHOIR_GROW[1])); }
// When each man comes in, in seconds after the first possible moment: at random, and no two together.
export function drawLate(n = MK_PLACES) {
  const out = [];
  for (let i = 0; i < n; i++) {
    let best = 0; let bestGap = -1; const want = i < 5 ? MK_LATE[1] : MK_LATE[2];
    for (let k = 0; k < 60; k++) {
      const d = uniform(0, MK_LATE[0]); const gap = out.reduce((m, x) => Math.min(m, Math.abs(x - d)), Infinity);
      if (gap > bestGap) { best = d; bestGap = gap; }
      if (gap >= want) break;
    }
    out.push(best);
  }
  return out;
}

// ------------------------------------------------------------------ the game's methods
const mixin = {
  startMonastery() {
    this.state = STATE;
    this.resetGameState();
    this.state = STATE;
    this._syncRoom();
    this._wake(true);
    if (this.ambienceChannel) { this.ambienceChannel.stop(); this.ambienceChannel = null; }
    if (this.beatChannel) { this.beatChannel.stop(); this.beatChannel = null; }
    // (11.8.0) A Daily Challenge has a clock of its own (js/daily.js), with yesterday's gold's thirty seconds; every other run, three minutes.
    this.timeLeft = this.daily ? this._dailyClock(this.daily.ch.clock || MK_START_TIME) : MK_START_TIME;
    this.lastBeepSecond = -1;
    this._mkBegin({ chaos: false });
  },

  // A run, or a Chaos level (quota: the monks to free; far: how far its keys lie, as the run's key of that number).
  _mkBegin({ chaos, quota = 0, far = 1, wing = 0, adopt = null }) {
    if (this.mk) this._mkStopAll();
    for (const n of MK_VOICES) this.audio.prepare(n, `monastery:${n}`);
    for (const n of [MK_BELL, MK_LOW, MK_HIGH, MK_DOOR]) if (this.audio.has(n)) this.audio.prepare(n, `monastery:${n}`);
    const mk = this.mk = {
      run: this.runId, chaos, quota, far, wing, keys: 0, monks: 0,
      key: null, credit: null, wait: 0.4, later: [], walk: null, exit: null, amb: null,
      choir: drawLate().map((late) => ({ pos: [0, 0], voice: null, gain: 0, late, swell: 0 })), hush: 1, turnOf: uniform(0, Math.PI * 2),
    };
    this.playerPos = [0.0, 0.0];
    this.stride = null;
    this._mkEnter(wing, 0.6, adopt);
    // Every voice of the choir is started in one moment, unheard, once all are decoded.
    Promise.all(MK_VOICES.map((n) => this.audio.prepare(n))).then(() => { if (this.mk === mk && !mk.stopped) mk.ready = true; });
    // (10.0.13, Russell: no chant before the first key. Until then the low chant, mk_low, was heard here in the regular mode.)
  },

  // You are in a wing: its size, its air and its echo, you in the middle, and the monks you have together on one side of it.
  _mkEnter(wing, fade, adopt = null) {
    const mk = this.mk;
    mk.wing = wing;
    this.playerPos = [0.0, 0.0];
    this.arenaLimit = mk.half = mk.chaos ? MK_CHAOS_HALF : halfOf(wing);
    this._mkRing();
    this._syncRoom();
    this._mkAir(fade, adopt);
  },

  _mkRing() {
    const mk = this.mk;
    mk.choir.forEach((c, i) => {
      const a = mk.turnOf + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * MK_BOW;      // (the first in the middle, the next on either side of him)
      c.pos = [Math.sin(a) * mk.half * 0.8, -Math.cos(a) * mk.half * 0.8];
    });
  },

  _mkWing() { return MK_WINGS[this.mk.wing % MK_WINGS.length]; },

  _mkAir(fade, adopt = null) {
    const mk = this.mk; const w = this._mkWing();
    if (mk.amb && mk.amb.voice) mk.amb.voice.fadeout(fade * 1000);
    const name = aliasRecording(this.audio, w.air, `event_amb_file_${w.air}`);
    const level = AMBIENCE_LEVEL * w.level;
    let voice = null;
    if (adopt && adopt.busy && adopt.name === name) { voice = adopt; voice.setVolume(level); }
    else {
      if (adopt) adopt.fadeout(fade * 1000);
      voice = name ? this.audio.play(name, { loops: -1, volume: level, fadeMs: fade * 1000, send: BACKGROUND_SEND }) : null;
    }
    mk.amb = { name, voice };
    // The next wing's air, decoded ahead.
    if (!mk.chaos) { const nx = MK_WINGS[(mk.wing + 1) % MK_WINGS.length].air; const al = aliasRecording(this.audio, nx, `event_amb_file_${nx}`); if (al) this.audio.prepare(al, 'next:mk'); }
  },

  // ---------------------------------------------------------------- places and loudness
  // A spot lo to hi from you, inside the wing, `apart` from `away`; failing that, the try that came nearest.
  _mkSpot(lo, hi, away = null, apart = 0) {
    const [px, py] = this.playerPos; const lim = this.mk.half - 1.5;
    let best = null; let bestScore = -1e9;
    for (let i = 0; i < 500; i++) {
      const a = uniform(0, Math.PI * 2); const d = uniform(lo, hi) * (i < 300 ? 1 : uniform(0.5, 1));
      const p = [px + Math.sin(a) * d, py - Math.cos(a) * d];
      if (Math.abs(p[0]) > lim || Math.abs(p[1]) > lim) continue;
      const gap = away ? dist2(p, away) : 1e9;
      if (gap >= apart && d >= lo) return p;
      const score = Math.min(gap, apart) + d;
      if (score > bestScore && d > MK_REACH * 1.5) { best = p; bestScore = score; }
    }
    return best || [px > 0 ? -lim / 2 : lim / 2, py > 0 ? -lim / 2 : lim / 2];
  },

  // Levels for a place, panned as Battle pans; from `gain` beside you down to `floor` of it at `range` and beyond.
  _mkLevels(target, gain, range, floor) {
    const dx = target[0] - this.playerPos[0]; const dy = target[1] - this.playerPos[1];
    const d = Math.hypot(dx, dy);
    const pan = d > 0 ? dx / d : 0.0;
    const v = Math.min(1, Math.max(floor, 1.0 - d / range) * gain);
    return [v * (1.0 - Math.max(0.0, pan)), v * (1.0 - Math.max(0.0, -pan)), d];
  },

  _mkLoop(o, name, gain, range, floor) {
    if (o.voice && !o.voice.busy) o.voice = null;
    if (!o.voice && this.audio.has(name)) o.voice = this.audio.play(name, { loops: -1, volume: 0.0 });
    const [l, r, d] = this._mkLevels(o.pos, gain, range, floor);
    if (o.voice) o.voice.setVolume(l, r, this._behind(o.pos));
    return d;
  },

  _mkQuiet(o, fadeMs = 0) { if (o && o.voice) { if (fadeMs) o.voice.fadeout(fadeMs); else o.voice.stop(); o.voice = null; } },

  // ---------------------------------------------------------------- the keys and the credits
  _mkNewKey() {
    const mk = this.mk;
    const [lo, hi] = keyBand(mk.chaos ? mk.far + mk.keys : mk.keys + 1);
    // (10.0.21, the bug hunt) In Chaos the level's credit is Chaos's own (a time credit, or a health credit once it is laid),
    // not mk.credit, so a key kept clear of nothing: about one level in ten had the two beacons within 9 units, now and then on one spot.
    let apartFrom = mk.credit ? mk.credit.pos : null;
    if (mk.chaos) apartFrom = this.chaosCredit && this.chaosCredit.active ? [this.chaosCredit.x, this.chaosCredit.y] : (this.chaosHealth && this.chaosHealth.pos ? this.chaosHealth.pos : null);
    mk.key = { pos: this._mkSpot(Math.min(lo, mk.half), Math.min(hi, mk.half + MK_KEY_DIST[2]), apartFrom, apartFrom ? MK_CREDIT_APART : 0), voice: null };
    if (!mk.chaos && !this.daily && !mk.credit && rand() < MK_CREDIT_CHANCE)     /* (11.8.0: none in a Daily Challenge: nothing adds to its clock) */ this._mkNewCredit(weighted(MK_CREDIT_VALUES, MK_CREDIT_WEIGHTS));
  },

  _mkNewCredit(value) {
    const mk = this.mk;
    mk.credit = { pos: this._mkSpot(MK_CREDIT_DIST[0], MK_CREDIT_DIST[1], mk.key ? mk.key.pos : null, MK_CREDIT_APART), value, beacon: creditBeacon(value, MK_CREDIT_VALUES), voice: null };
  },

  _mkTakeCredit() {
    const c = this.mk.credit;
    this._mkQuiet(c);
    this.mk.credit = null;
    this.audio.play(creditCoins(c.value, MK_CREDIT_VALUES), { keep: true });
    this.timeLeft += c.value;
    this.lastBeepSecond = -1;
  },

  // A key is yours: a cell unlocks somewhere round the wing, and its monk begins to sing.
  _mkTakeKey() {
    const mk = this.mk;
    this._mkQuiet(mk.key);
    mk.key = null;
    mk.keys += 1;
    if (this.audio.has(MK_KEY_TAKEN)) this.audio.play(MK_KEY_TAKEN, { keep: true });
    const place = mk.choir[(mk.keys - 1) % MK_PLACES]; const n = mk.keys;
    mk.later.push({ t: MK_CELL_AFTER, run: () => {
      const [l, r] = this._mkLevels(place.pos, 1.0, 110.0, 0.5);
      if (this.audio.has(MK_CELL)) this.audio.play(MK_CELL, { at: place.pos, volume: Math.max(l, r), keep: true });
    } });
    mk.later.push({ t: MK_SING_AFTER, run: () => { mk.monks = Math.max(mk.monks, n); if (n > MK_PLACES) place.swell = 1; } });
    if (mk.chaos) {
      if (mk.keys >= mk.quota) { mk.later.push({ t: MK_SING_AFTER, run: () => this._mkOpenExit() }); mk.wait = Infinity; }
      else mk.wait = MK_KEY_WAIT;
    } else if (mk.keys % MK_WING === 0) mk.walk = { t: -1.0, at: 0 };
    else mk.wait = MK_KEY_WAIT;
  },

  // ---------------------------------------------------------------- the next wing
  // The bell, the door, your steps, and you are there. Nothing moves and the clock waits; you can turn and listen.
  _mkWalk(dt) {
    const mk = this.mk; const w = mk.walk;
    w.t += dt;
    const marks = [[MK_WALK.bell, () => { if (this.audio.has(MK_BELL)) mk.bell = this.audio.play(MK_BELL, { volume: 0.9, keep: true }); }]     /* (10.0.21: kept, so that a quit can quiet it; _mkStopAll) */,
      [MK_WALK.low, () => { if (this.audio.has(MK_LOW)) mk.low = this.audio.play(MK_LOW, { volume: MK_LOW_GAIN, keep: true, echo: MK_CHOIR_ROOM }); }],
      [MK_WALK.door, () => { this._mkQuiet(mk.credit, 200); if (this.audio.has(MK_DOOR)) this.audio.play(MK_DOOR, { volume: 0.9, keep: true }); }],
      [MK_WALK.air, () => { mk.wing += 1; this._mkAir(1.4); }],
      ...MK_WALK.steps.map((t) => [t, () => this.audio.play(choice(STEPS), { keep: true })]),
      [MK_WALK.there, () => this._mkArrive()]];
    while (this.mk === mk && mk.walk === w && w.at < marks.length && w.t >= marks[w.at][0]) { w.at += 1; marks[w.at - 1][1](); }
  },

  // (10.0.22, Russell, 24 December 2026: "Bell and chant wait too") A pause, the Help or the quit question during the walk
  // holds the bell and the low chant with it; the first frame back in the wing lets them carry on where they stopped.
  // (Until now they played out while the walk stood still, and the rest of it was walked in silence.)
  _mkHoldWalk(on) {
    const mk = this.mk;
    if (!mk || (on && !mk.walk) || !!mk.held === on) return;
    mk.held = on;
    this.audio.holdAll([mk.bell, mk.low], on);
  },

  _mkArrive() {
    const mk = this.mk;
    mk.walk = null;
    mk.wait = 0.8;
    if (mk.low) { mk.low.fadeout(MK_LOW_FADE); mk.low = null; }
    const c = mk.credit;                       // (one not taken comes with you: it never disappears)
    mk.turnOf = uniform(0, Math.PI * 2);
    this.playerPos = [0.0, 0.0];
    this.arenaLimit = mk.half = halfOf(mk.wing);
    this._mkRing();
    this._syncRoom();
    mk.credit = null;
    this._mkQuiet(c);      // (10.0.22: its old beacon, if a frame had started it again at the door)
    if (c) this._mkNewCredit(c.value);
  },

  // ---------------------------------------------------------------- the choir
  _mkChoir(dt) {
    const mk = this.mk;
    if (!mk.ready) return;
    if (!mk.sung) {
      mk.sung = true;
      const t0 = this.audio.ctx.currentTime;     // (10.0.22: all twelve on one reading of the clock, so they are as far apart as they were drawn)
      mk.choir.forEach((c, i) => { c.voice = this._mkSinger(i, t0); });
    }
    const want = mk.walk && mk.walk.t > MK_WALK.bell ? MK_CHOIR_WALK : 1;
    mk.hush += Math.max(-dt / 0.8, Math.min(dt / 2.5, want - mk.hush));
    const send = MK_CHOIR_SEND[0] + (MK_CHOIR_SEND[1] - MK_CHOIR_SEND[0]) * choirShare(mk.monks);
    mk.choir.forEach((c, i) => {
      c.swell = Math.max(0, c.swell - dt / MK_SWELL[1]);
      const g = placeGain(i, mk.monks) * (1 + MK_SWELL[0] * c.swell);
      c.gain += Math.max(-dt / MK_CHOIR_EASE, Math.min(dt * 0.5 / MK_CHOIR_EASE, g - c.gain));
      if (c.voice && !c.voice.busy) c.voice = null;
      if (!c.voice) return;
      c.voice.send = send;
      const [l, r] = this._mkLevels(c.pos, c.gain * mk.hush, mk.half * 2.6, MK_CHOIR_FLOOR);
      c.voice.setVolume(l, r, this._behind(c.pos));
    });
  },

  _mkSinger(i, t0 = this.audio.ctx.currentTime) {
    const name = MK_VOICES[i % MK_VOICES.length];
    return this.audio.has(name) ? this.audio.play(name, { loops: -1, volume: 0.0, send: MK_CHOIR_SEND[0], echo: MK_CHOIR_ROOM, offset: MK_LATE[0] - this.mk.choir[i].late + Math.max(0, this.audio.ctx.currentTime - t0) }) : null;
  },

  // ---------------------------------------------------------------- Chaos: the exit
  _mkOpenExit() {
    const mk = this.mk;
    mk.exit = { pos: this._mkSpot(MK_EXIT_RANGE[0], MK_EXIT_RANGE[1]), voice: null };
    this._mkLevelExit();
  },

  _mkLevelExit() {
    const ex = this.mk.exit;
    if (ex.voice && !ex.voice.busy) ex.voice = null;
    if (!ex.voice) ex.voice = this.audio.play('exit_morse', { loops: -1, volume: 0.0 });
    const [l, r, d] = this._battleLevels(ex.pos, 0.9);
    if (ex.voice) ex.voice.setVolume(l, r, this._behind(ex.pos));
    return d;
  },

  _mkLeave() {
    const mk = this.mk;
    this._mkQuiet(mk.exit);
    mk.exit = null;
    mk.done = true;
    this.nextLevel();
  },

  // ---------------------------------------------------------------- the frame
  updateMonastery(dt) {
    const mk = this.mk;
    if (!mk || this.isPaused || mk.done) return;
    if (mk.held) this._mkHoldWalk(false);
    if (!mk.walk && this._advanceTimer(dt)) return;       // (the clock waits while you walk to the next wing)
    if (this.state !== STATE || this.mk !== mk) return;
    for (const x of [...mk.later]) { x.t -= dt; if (x.t <= 0) { mk.later.splice(mk.later.indexOf(x), 1); x.run(); if (this.mk !== mk) return; } }
    this._mkChoir(dt);
    if (mk.credit && !(mk.walk && mk.walk.t >= MK_WALK.door)) this._mkLoop(mk.credit, mk.credit.beacon, MK_CREDIT_GAIN, mk.half * 1.6, MK_CREDIT_FLOOR);
    if (mk.walk) { this._mkWalk(dt); return; }
    if (mk.key) this._mkLoop(mk.key, MK_KEY, MK_KEY_GAIN, mk.half * 1.6, MK_KEY_FLOOR[0] + (MK_KEY_FLOOR[1] - MK_KEY_FLOOR[0]) * choirShare(mk.monks));
    else if (!mk.exit) { mk.wait -= dt; if (mk.wait <= 0) this._mkNewKey(); }
    this._mkTouch();
  },

  // What you have reached.
  _mkTouch() {
    const mk = this.mk;
    if (!mk || mk.walk || mk.done) return;
    if (mk.credit && dist2(this.playerPos, mk.credit.pos) < MK_REACH) this._mkTakeCredit();
    if (mk.key && dist2(this.playerPos, mk.key.pos) < MK_REACH) this._mkTakeKey();
    if (mk.exit && this._mkLevelExit() < MK_EXIT_REACH) this._mkLeave();
  },

  _mkStep(g) {
    const mk = this.mk;
    if (mk.walk) return;
    const f = this.playerFacing = this._forward();
    if (!this._walkArena(g === 'up' ? f : [-f[0], -f[1]], MK_STEP, mk.half, { sound: false })) return;
    this.audio.play(choice(STEPS));
    this._mkTouch();
  },

  _mkReport() {
    const mk = this.mk;
    if (mk.chaos) { this._report(mk.exit ? `All ${mk.quota} found.` : `${Math.min(mk.keys, mk.quota)} of ${mk.quota} found.`, true); return; }
    this._report(`${mk.keys} ${plural(mk.keys, 'key')}.`, true);
  },

  _mkStopAll() {
    const mk = this.mk;
    if (!mk || mk.stopped) return;
    mk.stopped = true;
    for (const o of [mk.key, mk.credit, mk.exit, mk.amb, ...mk.choir]) this._mkQuiet(o);
    if (mk.low) { mk.low.stop(); mk.low = null; }
    // (10.0.21, the bug hunt) The great bell: after a quit during the walk into a new wing it tolled on in the main menu, for up to ten seconds.
    if (mk.bell) { try { if (mk.bell.busy) mk.bell.fadeout(300); } catch (e) { /* gone */ } mk.bell = null; }
    mk.later = []; mk.walk = null;
    for (const k of [...this.audio.pins.keys()]) if (k.startsWith('monastery:')) this.audio.pins.delete(k);
  },
};

// ------------------------------------------------------------------ help
const HELP_SECTIONS = [
  ['The Monastery', [
    { title: 'The Monastery', sound: null, desc: 'The Monastery is a calm mode under Classic Modes: nothing in it can hurt you. You walk a dark monastery with three minutes on the clock and find as many keys as you can. Every key frees a monk from his cell, and he joins the chant, so the choir grows as you score, for as long as you play. The monks stand together on one side of the wing, so as you turn, the chant moves round you, and each comes in at a moment of his own. Until your first key nobody sings. The choir always rings as in a great church, whichever wing you are in, while everything else sounds as the wing itself does.' },
    { title: 'The Monastery Keys', sound: null, desc: 'One key at a time lies in the monastery, and you hear it as a ring of keys shaken again and again from where it lies: louder as you come closer, and duller when it is behind you. Turn until it is straight ahead, walk to it, and step onto it to take it. A cell unlocks where the choir stands, its monk begins to sing from there, and the next key is shaken a moment later. Each key lies a little farther from you than the last.' },
    { title: 'The Monastery Time and Credits', sound: null, desc: 'You start with three minutes, and the run ends when the time runs out. Time credits lie among the keys, one at a time, worth 10, 20 or 30 seconds. Each is marked by its spinning beacon, the same three as in every other mode, higher and faster for more, and as you take it you hear one coin, two or three. A credit never disappears: it stays until you take it, and comes with you into the next wing.' },
    { title: 'The Monastery Wings', sound: null, desc: 'Every fifth monk opens a new wing. The great bell tolls, the choir falls silent, and a low chant rises by itself as the heavy door opens and you walk through; the choir joins you again as you arrive, and the clock waits until you are there. You can hear which wing you are in: the chapel, the garden with its birds, the library, the room with the fire, the crypt with its dripping water, and the bell tower in the wind, and then the chapel again. Each wing is bigger than the last.' },
    { title: 'The Monastery Score', sound: null, desc: 'Your score is the number of keys you find in one run, and The Monastery has its own high score board. Double tap for the number of keys, the clock and the way you face.' },
    { title: 'The Monastery in Chaos Mode', sound: null, desc: 'Chaos Mode has Monastery levels too: you know one by the keys shaken in the dark over a quiet background, with no creature and no guide. Three monks are to be freed there at the start of a run, one more for every two minutes played, up to five, and then the exit sounds. Double tap for how many you have, such as 1 of 3 found, then your health, the clock and the points.' },
  ]],
];

const HELP_DEMOS = [
  ['Demos, The Monastery', [
    { title: 'The Monastery Demos', sound: null, desc: 'The sounds of The Monastery.' },
    { title: 'A Key', sound: MK_KEY, desc: 'A ring of keys shaken where the key lies. In the monastery it is shaken again and again until you take it.' },
    { title: 'Key Taken', sound: MK_KEY_TAKEN, desc: 'You stepped onto the key and it is yours.' },
    { title: 'A Cell Unlocked', sound: MK_CELL, desc: 'The lock of a monk\'s cell, from where his cell is. He begins to sing a moment later.' },
    { title: 'A Monk', sound: MK_VOICES[0], desc: 'One monk singing alone, as after your first key.' },
    { title: 'The Great Bell', sound: MK_BELL, desc: 'The bell that tolls when a new wing opens.' },
    { title: 'The Low Chant', sound: MK_LOW, desc: 'The chant that rises as you walk into a new wing.' },
    { title: 'The High Chant', sound: MK_HIGH, desc: 'The choir\'s last words, heard as your time runs out if you have freed at least one monk.' },
  ]],
];

// ------------------------------------------------------------------ the mode
function reset(game) {
  if (game.mkHigh) { if (game.mkHigh.busy) game.mkHigh.fadeout(400); game.mkHigh = null; }
  if (game.mk) game._mkStopAll();
  game.mk = null;
}

function input(game, g) {
  const mk = game.mk;
  if (!mk) return;
  if (g === 'clock') { game.tts.speak(timeLeftLine(game.timeLeft), { interrupt: true }); return; }
  if (g === 'enter') { game._mkReport(); return; }
  if (g === 'left' || g === 'right') { game._turnQuick(g === 'right' ? 1 : -1); return; }
  if (g === 'up' || g === 'down') game._mkStep(g);
}

export default {
  menu: [{ key: 'monastery', label: 'The Monastery', select: (game) => game.startMonastery() }],
  playStates: [STATE],
  mixin,
  init(game) { game.mk = null; },
  reset,
  update(game, dt) { game.updateMonastery(dt); },
  input,
  stopAll(game) { if (game.mk) game._mkStopAll(); },
  paused(game, on) { if (on) game._mkHoldWalk(true); },
  hold(game, on) { if (on) game._mkHoldWalk(true); },
  interrupted(game) { game._mkHoldWalk(true); },
  finish(game) {
    const n = game.mk ? game.mk.keys : 0;
    // The choir's last words. (10.0.13: only if there is a choir.)
    // (10.0.22: a first key counts in the two seconds before its monk begins to sing; and a new run ends the last one's words.)
    if (game.mk && game.mk.keys > 0 && game.audio.has(MK_HIGH)) game.mkHigh = game.audio.play(MK_HIGH, { volume: 0.6, keep: true, echo: MK_CHOIR_ROOM });
    return { key: BOARD, score: n, message: `Time's up. You found ${n} ${plural(n, 'key')}, and reached ${game.mk ? MK_WINGS[game.mk.wing % MK_WINGS.length].say : 'the chapel'}. ` };
  },
  room(game) { return game.mk ? MK_WINGS[game.mk.wing % MK_WINGS.length].room : 'cathedral'; },
  turns(game) { return game.state === STATE; },
  blockStride(game) { return !!(game.mk && game.mk.walk); },
  surroundings(game, pos) { return game._arenaSurroundings(pos); },
  strideSig(game) { return game.mk ? `${game.mk.wing}|${!!game.mk.walk}|${!!game.mk.exit}` : ''; },
  status(game) {
    const mk = game.mk;
    if (!mk) return 'The Monastery.';
    return `The Monastery. ${mk.keys} ${plural(mk.keys, 'key')}. ${timeLeftLine(game.timeLeft)}`;
  },
  boards: [{ key: BOARD, label: 'The Monastery', fmt: (v) => `${v} ${v === 1 ? 'key' : 'keys'}` }],
  help: { sections: HELP_SECTIONS, demos: HELP_DEMOS },
};
