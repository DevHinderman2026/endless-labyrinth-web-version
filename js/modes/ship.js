// The Ship (web 11.0.0, Russell's design, 24 December 2026).
//
// "You have to gather supplies to prevent the ship from sinking. There's actually no time limit in this mode, so if the ship
// sinks, it's over." A big ship of two decks, joined by stairs. On the upper deck, the open sea, the weather and the wheel;
// below, the engine, the cargo and most of the damage, and the water, which only that deck has.
//
// Damage, each kind with a sound of its own and a supply it needs (his choice: match supplies to damage):
//   a hole in the hull    rushing water, below               planks
//   a burst pipe          hissing steam, below               a clamp
//   a fire                crackling, on either deck          sand      left alone it burns through the hull, and is a hole
//   the engine failing    it slows and grows deep            coal      while it does, nothing is pumped out
// (11.0.1, Russell, the same evening: "only one damage sequence at a time because having multiple I think would make it too
// hard") There is never more than one of them. The next comes a while after a repair, sooner and sooner; what makes a storm
// hard is that the water comes in faster.
// The supplies are in fixed stores, each heard by its own material, and you carry two. Standing at the damage with the right
// one, three blows mend it. The engine pumps the water out while it runs well: with nothing leaking, the water falls.
//
// The sea: a wave is heard rising from one side; stand still as it breaks, or you are knocked down and drop what you carry.
// Rocks: the ship's bell strikes twice, thirty seconds before them, and twice again at fifteen, and surf comes nearer ahead,
// to the left or the right. At the wheel, steer the other way in time, or they tear a hole. On the upper deck the bell
// strikes once a second all the time, so that you can find the wheel. (11.1.1, Russell.)
//
// The storm builds: holes at first, then waves, pipes, rocks, fires and the engine, one after another, all of it faster.
// How full the ship is, is heard: your steps below go from dry to splashing to wading, and the engine grows duller. The
// report says it too. The score is the repairs. Chaos Mode has Ship levels (js/modes/chaos.js): a number of repairs, then an
// exit; should the ship sink first, SH_CHAOS_LOSS seconds are lost and the next level begins. Not in World Survival, whose
// ship is a safe zone.
//
// Its sounds: tools/ship/make_sounds.py. The engine is the captain's ship, as Russell asked.

import { timeLeftLine, spokenTime } from '../clock.js';
import { aliasRecording } from './events/sounds.js';
import { RULES } from '../sound-rules.js';

export const STATE = 'ship';
export const BOARD = 'ship';

// ------------------------------------------------------------------ constants
export const SH_STEP = 3.0;
export const SH_REACH = 3.2;                    // a step from a thing is reaching it
export const SH_HALF = [15.0, 30.0];            // the ship: this far to either side of its middle, and to its bow (north) and its stern
export const LOWER = 0; export const UPPER = 1;
export const SH_STAIRS = [12.0, 0.0];
export const SH_WHEEL = [0.0, -27.0];
export const SH_ENGINE = [0.0, 26.0];
export const SH_CLIMB = 1.0;                    // seconds on the stairs
export const SH_HANDS = 2;
export const SH_CHIME = 'evt_chime_clear';      // (11.0.2, Russell) beside the damage: a glass case's bell, so that you know you can start repairing
export const SH_CHIME_AGAIN = 5.5;              // (once; and again only after you have been this far from it)
export const SH_MENDED_RATE = 0.55;             // the ding of a repair done, ten semitones deeper than it was, so it is never taken for that bell
export const SH_BLOWS = 3;
export const SH_BLOW_GAP = 0.22;                // seconds between two blows, at the least
// Supplies: where each is stored, its sound (heard at the store, as you take it, and at every blow), how loud its store is
// (`call`; 11.0.2, Russell: the planks louder, the coal a little; all 0.6 until then), and what the voice calls it.
export const SH_SUPPLIES = {
  planks: { deck: LOWER, pos: [-12.0, -24.0], sound: 'sh_hammer', call: 1.25, took: 'Planks.', need: 'You need planks.', say: 'planks' },
  clamp: { deck: LOWER, pos: [12.0, -21.0], sound: 'sh_clamp', call: 0.6, took: 'A clamp.', need: 'You need a clamp.', say: 'a clamp' },
  coal: { deck: LOWER, pos: [-12.0, 15.0], sound: 'sh_coal', call: 0.85, took: 'Coal.', need: 'You need coal.', say: 'coal' },
  sand: { deck: UPPER, pos: [-12.0, 12.0], sound: 'sh_sand', call: 0.6, took: 'Sand.', need: 'You need sand.', say: 'sand' },
};
// (11.0.2, Russell: "the supplies should sound every second instead of every couple of seconds") Every store of your deck is heard
// this often, each at a moment of its own. (One of them every 1.2 s until then: each every 3.6.) (11.0.3, Russell found it: with
// both hands full they were silent, so with two loads of coal and a hole in the hull there were no planks to be found.)
export const SH_CALL_EVERY = 1.0;
export const SH_CALL_RATE = 0.85;
export const SH_VOICE = 1.3;                    // (11.0.2, Russell) Bella, this much louder than elsewhere: 2.3 decibels
// Damage: its loop, the supply that mends it, the water it lets in a second (a full ship is 1; more as the storm grows:
// SH_WORSE), and how often it comes against the others.
export const SH_DAMAGE = {
  hole: { loop: 'sh_leak', supply: 'planks', water: 0.0145, weight: 4, from: 0 },
  pipe: { loop: 'sh_steam', supply: 'clamp', water: 0.0130, weight: 2.5, from: 60 },
  fire: { loop: 'sh_fire', supply: 'sand', water: 0, weight: 2, from: 130 },
  engine: { loop: null, supply: 'coal', water: 0.0055, weight: 1.5, from: 210 },
};
export const SH_WORSE = 1.8;                    // at the storm's worst the water comes in this much faster again
// What the engine pumps out a second: against a leak, and with nothing leaking. (11.1.1, Russell: "the engine doesn't pump out
// water fast enough". Until then 0.0092 always: with nothing leaking, a quarter of a full ship took it 27 seconds.)
export const SH_PUMP = 0.0092;
export const SH_PUMP_CLEAR = 0.03;
export const SH_HARD_AT = 600;                  // seconds until the storm is at its worst
export const SH_REST = [9.0, 2.5];              // seconds from a repair to the next damage: in a calm sea, and at its worst
export const SH_FIRE_BURNS = [30.0, 18.0];      // seconds a fire burns before it is through the hull
export const SH_ROCKS_WATER = 0.25;             // what the rocks let in at once (11.1.1: every time; 0.15, and only when something was broken already, until then)
// Waves: from this many seconds on, this often, and the breaking one's sound, slowed, so that you hear it for a second and
// three quarters before it breaks.
export const SH_WAVE = 'sh_wave';                // (Water Park's wave, slowed two and a half times)
export const SH_WAVE_FROM = 45;
export const SH_WAVE_EVERY = [32.0, 15.0];
export const SH_WAVE_BREAK = 1.75;
export const SH_WAVE_HIT = [0.25, 0.25];        // a step this long before it breaks, or after, is a step into it
export const SH_DOWN = 1.6;                     // seconds on the floor
// Rocks: from this many seconds on, this often, and the seconds you have to steer.
export const SH_ROCKS = 'sh_surf';
export const SH_ROCKS_FROM = 95;
export const SH_ROCKS_EVERY = [55.0, 32.0];
export const SH_ROCKS_TIME = 30.0;              // (11.1.1, Russell; 24, falling to 16, until then)
export const SH_ROCKS_AGAIN = 15.0;             // the bell strikes twice as they are sighted, and twice more with this many seconds left
export const SH_ROCKS_STROKES = 2;
export const SH_ROCKS_PASS = 3.0;               // seconds they take to go by, once you have steered clear
export const SH_BELL = 'sh_bell';
export const SH_HORN = 'evt_ship_horn';
export const SH_WHEEL_EVERY = 1.0;              // (11.1.1, Russell) on the upper deck the bell marks the wheel, once a second (softly every 6 until then)
export const SH_WHEEL_GAIN = 0.6;
// The two decks' air: a calm sea, and the storm that grows over it. Below, both are dull and far.
export const SH_SEA = 'island_06_wind_and_waves';
export const SH_STORM = 'evt_amb_storm';
export const SH_BELOW = ['island_06_wind_and_waves_muffled', 'sh_storm_below'];
export const SH_AIR = { sea: 0.5, storm: 0.6, below: [0.3, 0.55] };
export const SH_ENGINE_GAIN = 1.0;
export const SH_ENGINE_FAIL = [0.6, 0.55];      // its speed (and so its pitch), and its loudness, while it fails
export const SH_THROUGH = 0.42;                 // how much of the other deck you hear, dull, from the stairs
export const SH_SINK = 3.2;                     // seconds she takes to go down
// Chaos: repairs to make (first, one more a step, at most), where the storm stands, the water in her, and the time a sunk ship costs.
export const SH_CHAOS_QUOTA = [3, 1, 6];
export const SH_CHAOS_AT = [120, 60];
export const SH_CHAOS_WATER = 0.25;
export const SH_CHAOS_LOSS = 45;
export const SH_EXIT_RANGE = [12.0, 26.0];

const DRY = ['step_stone_1', 'step_stone_2', 'step_stone_3', 'step_stone_4'];
const SPLASH = ['step_water_1', 'step_water_2', 'step_water_3', 'step_water_4'];
const WADE = ['ut_water_step_1', 'ut_water_step_2', 'ut_water_step_3', 'ut_water_step_4'];
export const SH_WET = [0.12, 0.45];             // the water from which your steps splash, and wade
const SOUNDS = ['sh_engine', 'sh_leak', 'sh_steam', 'sh_fire', 'sh_hammer', 'sh_clamp', 'sh_coal', 'sh_sand', 'sh_wheel', 'sh_crash', 'sh_bell', 'sh_surf', 'sh_wave', 'sh_storm_below'];
const ROOMS = ['lab', 'tower', 'battle', 'cathedral', 'hall'];
for (const n of SOUNDS) { RULES.ROOMS[n] = ROOMS; RULES.FAMILY[n] = 'event'; }
const SEND = 0.3;

// ------------------------------------------------------------------ helpers
const rand = () => Math.random();   // (read afresh each time, as every mode does)
const uniform = (a, b) => a + (b - a) * rand();
const choice = (arr) => arr[Math.floor(rand() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = ([a, b], k) => a + (b - a) * k;
const plural = (n, word, many = word + 's') => (n === 1 ? word : many);
const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// How full she is, as the report says it.
export const SH_OVER_HALF = 0.62;               // (11.8.0: named) from here on, more than half; a Daily Challenge's silver is lost (js/daily-run.js)
export function waterWord(w) {
  if (w < 0.03) return 'The ship is dry.';
  if (w < 0.18) return 'A little water.';
  if (w < 0.38) return 'A quarter full.';
  if (w < SH_OVER_HALF) return 'Half full.';
  if (w < 0.85) return 'Three quarters full.';
  return 'Nearly sinking.';
}
export function handsWord(hands) {
  if (!hands.length) return 'Your hands are empty.';
  if (hands.length === 2 && hands[0] === hands[1]) return `You carry two ${{ planks: 'planks', clamp: 'clamps', coal: 'loads of coal', sand: 'buckets of sand' }[hands[0]]}.`;
  const order = Object.keys(SH_SUPPLIES); const h = [...hands].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return `You carry ${h.map((k) => SH_SUPPLIES[k].say).join(' and ')}.`;
}

// ------------------------------------------------------------------ the game's methods
const mixin = {
  startShip() {
    this.state = STATE;
    this.resetGameState();
    this.state = STATE;
    this._wake(true);
    if (this.ambienceChannel) { this.ambienceChannel.stop(); this.ambienceChannel = null; }
    if (this.beatChannel) { this.beatChannel.stop(); this.beatChannel = null; }
    this._shBegin({ chaos: false });
    if (this.audio.has(SH_HORN)) this._shOne(SH_HORN, { volume: 0.45 });     // she sets out
  },

  // A run, or a Chaos level (quota: the repairs; at: how far the storm has come).
  _shBegin({ chaos, quota = 0, at = 0 }) {
    if (this.sh) this._shStopAll();
    const copies = [];      // (each sound, and its copy as heard through a deck: a loop begun before that is decoded would go without it)
    for (const n of SOUNDS) if (this.audio.has(n)) {
      copies.push(this.audio.prepare(n, `ship:${n}`));
      const pair = this.audio.entries.get(n); if (pair.dull) copies.push(this.audio._decode('dull:' + n, pair.dull).catch(() => {}));
    }
    this.sh = {
      run: this.runId, chaos, quota, t: 0, at, deck: LOWER, water: chaos ? SH_CHAOS_WATER : 0, repairs: 0, hands: [],
      rocksHit: 0, damage: [], nextIn: chaos ? 1.0 : 4.0, lastKind: null, engineRest: 0,
      wave: null, waveIn: uniform(10, 18), rocks: null, rocksIn: chaos ? uniform(20, 30) : 6.0, down: 0,
      wheel: false, climb: 0, clock: 0, lastStepAt: -9, lastBlowAt: -9, lastNeedAt: -9,
      armed: { stairs: true, wheel: true, store: null }, callIn: 0.8, callAt: 0, bellIn: 2.0,
      engine: { pos: SH_ENGINE, voice: null, rate: 1 }, stairs: { pos: SH_STAIRS, voice: null }, air: {},
      exit: null, sinking: 0, ones: [], done: false,
    };
    const sh = this.sh;
    Promise.race([Promise.all(copies), new Promise((ok) => setTimeout(ok, 4000))]).then(() => { sh.ready = true; });
    this.playerPos = [0.0, 6.0];
    this.stride = null;
    this.arenaLimit = SH_HALF[0];
    this._syncRoom();
  },

  // ---------------------------------------------------------------- how hard, and how full
  _shTime() { return this.sh.t + this.sh.at; },
  _shHard() { return clamp(this._shTime() / SH_HARD_AT, 0, 1); },
  _shFailing() { return this.sh.damage.some((d) => d.kind === 'engine'); },

  // ---------------------------------------------------------------- hearing
  // Where a thing is heard from, how much of it, and how dull: on the other deck, from the stairs.
  _shHear(pos, deck) { return deck === this.sh.deck ? [pos, 1, 0] : [SH_STAIRS, SH_THROUGH, 1]; },

  _shLevels(pos, gain, range = 60.0, floor = 0.12) {
    const dx = pos[0] - this.playerPos[0]; const dy = pos[1] - this.playerPos[1]; const d = Math.hypot(dx, dy);
    const pan = d > 0 ? dx / d : 0.0; const v = Math.min(1, Math.max(floor, 1 - d / range) * gain);
    return [v * (1 - Math.max(0, pan)), v * (1 - Math.max(0, -pan)), d];
  },

  _shLoop(o, name, deck, gain, range, floor, dull = 0) {
    if (o.voice && !o.voice.busy) o.voice = null;
    if (!o.voice && this.audio.has(name)) o.voice = this.audio.play(name, { loops: -1, volume: 0.0, send: SEND, fadeMs: 250 });
    const [p, k, far] = this._shHear(o.pos, deck);
    const [l, r] = this._shLevels(p, gain * k, range, floor);
    if (o.voice) o.voice.setVolume(l, r, Math.max(this._behind(p), far, dull));
  },

  // A sound of the moment, kept so that the end of the run can end it.
  _shOne(name, opts = {}) {
    const sh = this.sh; const v = this.audio.has(name) ? this.audio.play(name, { send: SEND, keep: true, ...opts }) : null;
    if (v && sh) { sh.ones = sh.ones.filter((x) => x.busy); sh.ones.push(v); }
    return v;
  },
  _shShot(name, pos, deck, gain = 1, opts = {}) {
    const [p, k, far] = this._shHear(pos, deck); const [l, r] = this._shLevels(p, gain * k, 60, 0.2);
    return this._shOne(name, { at: p, levels: [l, r, Math.max(this._behind(p), far)], ...opts });
  },
  _shQuiet(o, ms = 200) { if (o && o.voice) { o.voice.fadeout(ms); o.voice = null; } },

  _shSay(text) { this.tts.speak(text, { interrupt: true }); },

  _shHeard(dt) {
    const sh = this.sh; const h = this._shHard(); const up = sh.deck === UPPER;
    // The engine: slower and deeper while it fails, duller as the water covers it.
    const e = sh.engine; const failing = this._shFailing(); const want = sh.sinking ? 0.35 : failing ? SH_ENGINE_FAIL[0] : 1;
    e.rate += clamp(want - e.rate, -dt * 0.35, dt * 0.35);
    this._shLoop(e, 'sh_engine', LOWER, SH_ENGINE_GAIN * (failing ? SH_ENGINE_FAIL[1] : 1) * (1 - 0.45 * sh.water), 60, 0.22, sh.water);
    if (e.voice && Math.abs((e.voice.rate || 1) - e.rate) > 0.004) e.voice.setRate(e.rate);
    this._shLoop(sh.stairs, 'stairs_beacon', sh.deck, 0.5, 45, 0.1);
    // The sea and the storm; below, a copy of each as it is heard through the deck.
    const air = (key, stem, level) => {
      const o = sh.air[key] || (sh.air[key] = { voice: null });
      if (o.voice && !o.voice.busy) o.voice = null;
      if (level <= 0.01) { this._shQuiet(o, 500); return; }
      const name = stem === SH_STORM ? aliasRecording(this.audio, stem, `event_amb_file_${stem}`) : stem;
      if (!o.voice && name && this.audio.has(name)) o.voice = this.audio.play(name, { loops: -1, volume: 0.0, fadeMs: 500 });
      if (o.voice) o.voice.setVolume(level);
    };
    const sea = 1 - 0.35 * h;
    air('sea', SH_SEA, up ? SH_AIR.sea * sea : 0); air('storm', SH_STORM, up ? SH_AIR.storm * h : 0);
    air('seaBelow', SH_BELOW[0], up ? 0 : SH_AIR.below[0] * sea); air('stormBelow', SH_BELOW[1], up ? 0 : SH_AIR.below[1] * h);
    for (const d of sh.damage) if (SH_DAMAGE[d.kind].loop) this._shLoop(d, SH_DAMAGE[d.kind].loop, d.deck, 0.95, 50, 0.16);
    // Beside the damage, whichever way you face, the bell says that you can start.
    for (const d of sh.damage) {
      const q = d.deck === sh.deck ? dist2(d.pos, this.playerPos) : 1e9;
      if (q < SH_REACH && !d.near && d.age >= 0.4 && !(sh.climb > 0) && !sh.sinking) { d.near = true; this._shOne(SH_CHIME, { at: d.pos, volume: 0.9 }); }
      else if (q > SH_CHIME_AGAIN) d.near = false;
    }
    // The stores of this deck, one after another, whatever you carry.
    sh.callIn -= dt;
    if (sh.callIn <= 0) {
      const here = Object.values(SH_SUPPLIES).filter((s) => s.deck === sh.deck);
      sh.callIn += SH_CALL_EVERY / Math.max(1, here.length);
      if (!sh.exit && here.length) { const s = here[sh.callAt++ % here.length]; this._shShot(s.sound, s.pos, s.deck, s.call, { rate: SH_CALL_RATE, keep: false }); }
    }
    // The bell, marking the wheel while you are on the upper deck and not at it. (The two strokes of a warning are not mixed with it.)
    if (sh.rocks && sh.rocks.rings > 0) sh.bellIn = SH_WHEEL_EVERY;
    sh.bellIn -= dt;
    if (sh.bellIn <= 0) { sh.bellIn += SH_WHEEL_EVERY; if (up && !sh.wheel && !sh.exit && !sh.sinking && !(sh.climb > 0)) this._shShot(SH_BELL, SH_WHEEL, UPPER, SH_WHEEL_GAIN, { keep: false }); }
  },

  // ---------------------------------------------------------------- damage
  _shTaken() { return [SH_STAIRS, SH_WHEEL, SH_ENGINE, ...Object.values(SH_SUPPLIES).map((s) => s.pos)]; },

  _shSpot(deck, side = false) {
    const others = [...this._shTaken(), ...this.sh.damage.filter((d) => d.deck === deck).map((d) => d.pos)];
    let best = null; let bestGap = -1;
    for (let i = 0; i < 200; i++) {
      const p = [side ? (rand() < 0.5 ? -12.5 : 12.5) : uniform(-12, 12), uniform(-27, 27)];
      const gap = Math.min(...others.map((q) => dist2(p, q)), dist2(p, this.playerPos) + 2);
      if (gap >= 7) return p;
      if (gap > bestGap) { best = p; bestGap = gap; }
    }
    return best;
  },

  _shBreak(kind, pos = null, deck = null) {
    const sh = this.sh;
    const dk = deck ?? (kind === 'fire' ? (rand() < 0.5 ? UPPER : LOWER) : LOWER);
    const d = { kind, deck: dk, pos: kind === 'engine' ? SH_ENGINE : pos || this._shSpot(dk, kind === 'hole'), blows: 0, age: 0, voice: null };
    sh.damage.push(d); sh.lastKind = kind;
    if (kind === 'hole') this._shShot('sh_crash', d.pos, dk, 0.5);
    else if (kind === 'pipe') this._shShot('sh_clamp', d.pos, dk, 0.9);
    else if (kind === 'engine') this._shShot('sh_crash', d.pos, dk, 0.35, { rate: 0.8 });
    return d;
  },

  _shPick() {
    const t = this._shTime(); const sh = this.sh;
    const kinds = Object.entries(SH_DAMAGE).filter(([k, d]) => t >= d.from && (k !== 'engine' || (!this._shFailing() && sh.engineRest <= 0)) );
    // The first time a kind may come, it comes.
    const fresh = kinds.find(([k, d]) => d.from > 0 && !sh.met?.has(k));
    let pick = fresh && rand() < 0.7 ? fresh[0] : null;
    if (!pick) { let r = rand() * kinds.reduce((s, [, d]) => s + d.weight, 0); for (const [k, d] of kinds) { r -= d.weight; if (r < 0) { pick = k; break; } } }
    (sh.met = sh.met || new Set()).add(pick || 'hole');
    return pick || 'hole';
  },

  _shTrouble(dt) {
    const sh = this.sh; const h = this._shHard();
    sh.engineRest = Math.max(0, sh.engineRest - dt);
    if (!sh.damage.length) { sh.nextIn -= dt; if (sh.nextIn <= 0) this._shBreak(this._shPick()); }
    const d = sh.damage[0];
    if (d) {
      d.age += dt;
      // A fire left alone burns through the hull, and there is a hole where it was, on the lower deck.
      if (d.kind === 'fire' && d.age >= lerp(SH_FIRE_BURNS, h)) { this._shQuiet(d, 400); sh.damage = []; this._shBreak('hole'); }
    }
    // The water.
    const inflow = sh.damage.reduce((s, x) => s + SH_DAMAGE[x.kind].water, 0) * (1 + SH_WORSE * h);
    sh.water = clamp(sh.water + (inflow - (this._shFailing() ? 0 : inflow > 0 ? SH_PUMP : SH_PUMP_CLEAR)) * dt, 0, 1);
    if (sh.water >= 1) this._shSinks();
  },

  // ---------------------------------------------------------------- the sea
  _shWaves(dt) {
    const sh = this.sh; const w = sh.wave;
    if (w) {
      w.t += dt;
      if (!w.hit && w.t >= SH_WAVE_BREAK - SH_WAVE_HIT[0] && w.t <= SH_WAVE_BREAK + SH_WAVE_HIT[1] && sh.lastStepAt >= sh.clock - dt - 1e-6 && !sh.wheel) { w.hit = true; this._shKnocked(w.side); }
      if (w.t > SH_WAVE_BREAK + 2.0) sh.wave = null;
      return;
    }
    if (this._shTime() < SH_WAVE_FROM || sh.exit) return;
    sh.waveIn -= dt;
    if (sh.waveIn > 0) return;
    sh.waveIn = lerp(SH_WAVE_EVERY, this._shHard()) * uniform(0.75, 1.25);
    const side = rand() < 0.5 ? -1 : 1; const at = [this.playerPos[0] + side * 9, this.playerPos[1]];
    const [l, r] = this._shLevels(at, sh.deck === UPPER ? 1.0 : 0.75, 60, 0.3);
    sh.wave = { t: 0, side, hit: false, voice: this._shOne(SH_WAVE, { at, levels: [l, r, sh.deck === UPPER ? this._behind(at) : 0.8] }) };
  },

  // Off your feet: what you carried is gone, and it is a moment before you stand again.
  _shKnocked(side) {
    const sh = this.sh;
    this._shOne('ed_land', { volume: 0.7 });
    this._shOne(choice(SPLASH), { volume: 0.9 });
    const lost = sh.hands.length > 0;
    sh.hands = []; sh.down = SH_DOWN; this.stride = null;
    this.playerPos = [clamp(this.playerPos[0] - side * 2 * SH_STEP, -SH_HALF[0], SH_HALF[0]), this.playerPos[1]];
    sh.armed.stairs = sh.armed.wheel = false; sh.armed.store = null;
    this._shSay(lost ? 'You dropped everything.' : 'Knocked down.');
  },

  _shRocks(dt) {
    const sh = this.sh; const k = sh.rocks;
    if (k) {
      if (k.gone !== undefined) {
        // Steered clear: they go by on their side, and are astern.
        k.gone += dt; const s = k.gone / SH_ROCKS_PASS;
        k.pos = [k.side * 22, -20 + 60 * s];
        this._shLoop(k, SH_ROCKS, UPPER, 0.9 * (1 - 0.6 * s), 60, 0.1);
        if (s >= 1) { this._shQuiet(k, 900); sh.rocks = null; }
        return;
      }
      k.t += dt; const s = clamp(k.t / k.len, 0, 1);
      k.pos = [k.side * (16 - 8 * s), -75 + 48 * s];
      this._shLoop(k, SH_ROCKS, UPPER, 0.45 + 0.75 * s, 85, 0.16);
      k.bell -= dt;
      if (k.bell <= 0 && k.rings > 0) { k.bell = 0.42; k.rings -= 1; this._shShot(SH_BELL, SH_WHEEL, UPPER, sh.deck === UPPER ? 1.0 : 2.0); }
      else if (k.rings === 0 && !k.again && k.len - k.t <= SH_ROCKS_AGAIN) { k.again = true; k.rings = SH_ROCKS_STROKES; k.bell = 0; }
      if (s >= 1) {
        this._shQuiet(k, 1500); sh.rocks = null; sh.rocksHit += 1;
        this._shOne('sh_crash', { volume: 0.95 });
        sh.water = Math.min(1, sh.water + SH_ROCKS_WATER); this._shOne(choice(SPLASH), { volume: 1.0 });
        if (!sh.damage.length) this._shBreak('hole');
        // (11.1.1, Russell found it: "you actually get knocked down when you get hit with a wave when you're standing still". It was
        // the rocks: they threw you down too, with a wave's splash, whatever you did. Now only a step into a wave does that.)
      }
      return;
    }
    if (this._shTime() < SH_ROCKS_FROM || sh.exit) return;
    sh.rocksIn -= dt;
    if (sh.rocksIn > 0) return;
    sh.rocksIn = lerp(SH_ROCKS_EVERY, this._shHard()) * uniform(0.8, 1.2);
    sh.rocks = { side: rand() < 0.5 ? -1 : 1, t: 0, len: SH_ROCKS_TIME, pos: [0, -75], voice: null, bell: 0, rings: SH_ROCKS_STROKES };
  },

  // ---------------------------------------------------------------- the wheel
  _shTakeWheel() {
    const sh = this.sh;
    sh.wheel = true; sh.armed.wheel = false; this.stride = null;
    this.playerPos = [...SH_WHEEL];
    this._shOne('sh_wheel', { volume: 0.7 });
    this._shSay('The wheel.');
  },
  _shSteer(dir) {
    const sh = this.sh; const k = sh.rocks;
    this._shOne('sh_wheel', { at: [SH_WHEEL[0] + dir * 4, SH_WHEEL[1] - 1], volume: 0.9 });
    if (!k || k.gone !== undefined) return;
    if (dir === -k.side) { k.gone = 0; k.rings = 0; }
    else k.t = Math.min(k.len, k.t + 3.0);      // toward them: they are that much nearer
  },
  _shLeaveWheel() { const sh = this.sh; sh.wheel = false; sh.armed.wheel = false; this.tn.face = 0; },

  // ---------------------------------------------------------------- your hands
  _shStoreHere() { return Object.keys(SH_SUPPLIES).find((k) => SH_SUPPLIES[k].deck === this.sh.deck && dist2(SH_SUPPLIES[k].pos, this.playerPos) < SH_REACH) || null; },

  _shTake(kind) {
    const sh = this.sh; const s = SH_SUPPLIES[kind];
    if (sh.hands.length >= SH_HANDS) sh.hands.shift();     // (asked for with both hands full: the one you have held longest goes back)
    sh.hands.push(kind);
    this._shOne(s.sound, { volume: 0.9 });
    this._shSay(s.took);
  },

  _shAct() {
    const sh = this.sh;
    if (sh.down > 0 || sh.climb > 0 || sh.sinking || sh.exit) { this.audio.play('empty_click'); return; }
    let near = null; let nearD = SH_REACH;
    for (const d of sh.damage) { if (d.deck !== sh.deck) continue; const q = dist2(d.pos, this.playerPos); if (q < nearD) { near = d; nearD = q; } }
    if (near) {
      const s = SH_SUPPLIES[SH_DAMAGE[near.kind].supply];
      if (!sh.hands.includes(SH_DAMAGE[near.kind].supply)) {
        this.audio.play('empty_click');
        if (sh.clock - sh.lastNeedAt > 1.5) { sh.lastNeedAt = sh.clock; this._shSay(s.need); }
        return;
      }
      if (sh.clock - sh.lastBlowAt < SH_BLOW_GAP) return;
      sh.lastBlowAt = sh.clock; near.blows += 1;
      this._shOne(s.sound, { volume: 1.0 });
      if (near.blows >= SH_BLOWS) this._shMended(near);
      return;
    }
    const store = this._shStoreHere();
    if (store) { this._shTake(store); return; }
    this.audio.play('empty_click');
  },

  _shMended(d) {
    const sh = this.sh;
    sh.hands.splice(sh.hands.indexOf(SH_DAMAGE[d.kind].supply), 1);
    this._shQuiet(d, 350);
    sh.damage = sh.damage.filter((x) => x !== d);
    if (d.kind === 'engine') sh.engineRest = 40;
    sh.nextIn = lerp(SH_REST, this._shHard()) * uniform(0.7, 1.3);
    sh.repairs += 1;
    this._shOne('wp_ding', { volume: 0.85, rate: SH_MENDED_RATE });
    if (sh.chaos && sh.repairs >= sh.quota) this._shOpenExit();
  },

  // ---------------------------------------------------------------- walking
  _shStep(g) {
    const sh = this.sh;
    if (sh.down > 0 || sh.climb > 0 || sh.sinking) return;
    if (sh.wheel) { if (g === 'up') return; this._shLeaveWheel(); }     // (at the bow there is no way on; a step back lets go)
    const f = this.playerFacing = this._forward(); const k = g === 'up' ? 1 : -1;
    const from = [...this.playerPos]; const n = [from[0] + f[0] * k * SH_STEP, from[1] + f[1] * k * SH_STEP];
    const to = [Math.abs(n[0]) <= SH_HALF[0] + 1e-9 ? n[0] : from[0], Math.abs(n[1]) <= SH_HALF[1] + 1e-9 ? n[1] : from[1]];
    if (dist2(to, n) > 1e-6 && dist2(to, from) < SH_STEP * 0.25) { this.audio.play('boundary'); return; }
    this.playerPos = to;
    sh.lastStepAt = sh.clock;
    const bank = sh.deck === LOWER ? (sh.water >= SH_WET[1] ? WADE : sh.water >= SH_WET[0] ? SPLASH : DRY) : DRY;
    this.audio.play(choice(this.audio.has(bank[0]) ? bank : DRY));
    this._shTouch();
  },

  // What you have reached.
  _shTouch() {
    const sh = this.sh; const p = this.playerPos; const a = sh.armed;
    if (sh.exit) { if (sh.exit.deck === sh.deck && dist2(p, sh.exit.pos) < SH_REACH) { this._shLeave(); return; } }
    const atStairs = dist2(p, SH_STAIRS) < SH_REACH;
    if (atStairs && a.stairs) { this._shClimb(); return; }
    if (!atStairs) a.stairs = true;
    const atWheel = sh.deck === UPPER && dist2(p, SH_WHEEL) < SH_REACH;
    if (atWheel && a.wheel) { this._shTakeWheel(); return; }
    if (!atWheel) a.wheel = true;
    const store = this._shStoreHere();
    // (11.0.3) With both hands full, only what the damage needs and you do not have is taken: it changes places with the one you
    // have held longest.
    const need = sh.damage.length ? SH_DAMAGE[sh.damage[0].kind].supply : null;
    if (store && a.store !== store && !sh.exit && (sh.hands.length < SH_HANDS || (store === need && !sh.hands.includes(need)))) this._shTake(store);
    a.store = store;
  },

  _shClimb() {
    const sh = this.sh;
    sh.climb = SH_CLIMB; sh.armed.stairs = false; this.stride = null;
    this._shOne('stairs_climb', { volume: 0.9 });
  },
  _shClimbed() {
    const sh = this.sh;
    sh.deck = sh.deck === LOWER ? UPPER : LOWER;
    this.playerPos = [...SH_STAIRS];
    this._syncRoom();
    // Every loop begins again in this deck's echo.
    for (const o of [sh.engine, sh.stairs, sh.rocks, sh.exit, ...sh.damage]) this._shQuiet(o, 180);
    sh.callIn = 0.6; sh.bellIn = 0.3;
    this._shSay(sh.deck === UPPER ? 'Upper deck.' : 'Lower deck.');
  },

  // ---------------------------------------------------------------- the end
  _shSinks() {
    const sh = this.sh;
    if (sh.sinking || sh.done) return;
    sh.sinking = SH_SINK; sh.wheel = false; sh.rocks && this._shQuiet(sh.rocks, 600); sh.rocks = null; this.stride = null;
    this._shOne('sh_crash', { volume: 0.9, rate: 0.7 });
    if (this.audio.has('underwater')) sh.under = this.audio.play('underwater', { loops: -1, volume: 0.7, fadeMs: 1500 });
    if (this.audio.has(SH_HORN)) this._shOne(SH_HORN, { volume: 0.35, rate: 0.7 });
  },
  _shSunk() {
    const sh = this.sh;
    sh.done = true;
    if (!sh.chaos) { this.triggerGameOver(); return; }
    sh.sunk = true;
    this.timeLeft -= SH_CHAOS_LOSS; this.lastBeepSecond = -1;
    if (this.timeLeft <= 0) { this.timeLeft = 0; this.triggerGameOver(); return; }
    this._shSay('The ship sank. Forty-five seconds lost.');
    this.nextLevel();
  },

  // ---------------------------------------------------------------- Chaos: the exit
  _shOpenExit() {
    const sh = this.sh;
    for (const d of sh.damage) this._shQuiet(d, 500);
    sh.damage = [];
    if (sh.rocks) { this._shQuiet(sh.rocks, 800); sh.rocks = null; }
    let pos = null;
    for (let i = 0; i < 200 && !pos; i++) { const p = [uniform(-12, 12), uniform(-27, 27)]; const d = dist2(p, this.playerPos); if (d >= SH_EXIT_RANGE[0] && d <= SH_EXIT_RANGE[1] && dist2(p, SH_STAIRS) > 7 && dist2(p, SH_WHEEL) > 7) pos = p; }
    sh.exit = { pos: pos || [-9, this.playerPos[1] > 0 ? -12 : 12], deck: sh.deck, voice: null };
    this._shExitHeard();
  },
  _shExitHeard() { const ex = this.sh.exit; this._shLoop(ex, 'exit_morse', ex.deck, 0.9, 45, 0.15); },
  _shLeave() { const sh = this.sh; this._shQuiet(sh.exit); sh.exit = null; sh.done = true; this.nextLevel(); },

  // ---------------------------------------------------------------- the frame
  updateShip(dt) {
    const sh = this.sh;
    if (!sh || this.isPaused || sh.done || !sh.ready) return;
    if (sh.held) this._shHold(false);
    if (sh.chaos && !sh.sinking && this._advanceTimer(dt)) return;      // (no clock of its own; Chaos's runs on)
    if (this.state !== STATE || this.sh !== sh) return;
    sh.clock += dt;
    if (sh.sinking) { sh.sinking = Math.max(1e-6, sh.sinking - dt); this._shHeard(dt); if (sh.sinking <= 1e-6) this._shSunk(); return; }
    if (sh.down > 0) sh.down = Math.max(0, sh.down - dt);
    if (sh.climb > 0) { sh.climb -= dt; if (sh.climb <= 0) { sh.climb = 0; this._shClimbed(); } }
    if (!sh.exit) {
      sh.t += dt;
      this._shRocks(dt);
      if (this.sh !== sh || sh.done) return;
      this._shTrouble(dt);
      if (sh.sinking) return;
    }
    this._shWaves(dt);
    this._shHeard(dt);
    if (sh.exit) { this._shExitHeard(); }
  },

  // A pause holds a wave under way, and the bell; the next frame lets them go on.
  _shHold(on) {
    const sh = this.sh;
    if (!sh || !!sh.held === on) return;
    sh.held = on;
    this.audio.holdAll(sh.ones.filter((v) => v.busy), on);
  },

  _shReport() {
    const sh = this.sh;
    const deck = sh.wheel ? 'The wheel.' : sh.deck === UPPER ? 'Upper deck.' : 'Lower deck.';
    const n = sh.chaos ? (sh.exit ? `All ${sh.quota} repairs made.` : `${sh.repairs} of ${sh.quota} repairs.`) : `${sh.repairs} ${plural(sh.repairs, 'repair')}.`;
    this._report(`${waterWord(sh.water)} ${handsWord(sh.hands)} ${n} ${deck}`, sh.chaos);
  },

  _shStopAll() {
    const sh = this.sh;
    if (!sh || sh.stopped) return;
    sh.stopped = true;
    for (const o of [sh.engine, sh.stairs, sh.rocks, sh.exit, ...Object.values(sh.air), ...sh.damage]) if (o && o.voice) { o.voice.fadeout(120); o.voice = null; }
    if (sh.under) { sh.under.fadeout(500); sh.under = null; }
    for (const v of sh.ones) if (v.busy) v.fadeout(200);
    sh.ones = [];
    for (const k of [...this.audio.pins.keys()]) if (k.startsWith('ship:')) this.audio.pins.delete(k);
  },
};

// ------------------------------------------------------------------ help
const HELP_SECTIONS = [
  ['The Ship', [
    { title: 'The Ship', sound: null, desc: 'The Ship is a mode under Classic Modes. You are alone on a big ship in a growing storm, and she is breaking apart. Find the damage by ear, fetch the right supply, and mend it before she fills with water. There is no time limit: the run lasts until the ship sinks. Your score is the number of repairs you make.' },
    { title: 'The Ship The Two Decks', sound: null, desc: 'The ship points north. She has two decks, eleven steps wide and twenty-one steps long, joined by stairs near the middle of the east side; you hear them by their usual chimes. Walk onto the stairs and you change decks. On the upper deck are the open sea, the wheel at the bow, in the north, and the sand. Below are the engine at the stern, in the south, and the planks, the clamps and the coal. Most of the damage is below, and only the lower deck has water in it. From one deck you hear the damage of the other faintly, muffled, from the stairs.' },
    { title: 'The Ship Damage and Supplies', sound: null, desc: 'Only one thing is ever broken at a time, so there is only one damage to listen for. Every kind of damage has its own sound and needs its own supply. Rushing water is a hole in the hull: it needs planks, and it is the most common. Hissing steam is a burst pipe: it needs a clamp. Crackling is a fire, on either deck: it needs sand, and if you leave it for about half a minute, it burns through the hull and becomes a hole. When the engine slows down and grows deep, it is failing: it needs coal.' },
    { title: 'The Ship Finding and Carrying Supplies', sound: null, desc: 'Each supply has one store that never moves and never runs out, and you hear it by its material: wood knocking for the planks, forward on the west side; metal for the clamps, forward on the east side; tumbling coal, aft on the west side; and sand, on the upper deck, a little aft on the west side. Every store of your deck is heard once a second, whatever you carry. Walk onto a store to take one. You can carry two supplies, of the same kind or of different kinds. Tap with two fingers at a store to take another; if both hands are full, it takes the place of the one you have held longest. When the damage needs a supply you do not have, you do not even have to tap: walk onto its store with both hands full, and it changes places by itself.' },
    { title: 'The Ship Repairing', sound: null, desc: 'Walk to the damage. When you are beside it, whichever way you face, you hear a clear bell, the same as beside a glass case: you can start repairing. With the right supply, tap with two fingers three times. You hear every blow, and a deeper ding when it is mended. The water keeps coming in until the last blow. With the wrong supplies in your hands, the voice tells you what you need.' },
    { title: 'The Ship The Water', sound: null, desc: 'Holes let in the most water, and burst pipes less. While the engine runs well it pumps water out all the time. Against a leak it only slows the water down, but as soon as nothing is leaking it pumps more than three times as fast: a quarter of a full ship is out in about eight seconds. When it fails, nothing is pumped out and the ship fills faster. You hear how full she is on the lower deck: your steps are dry, then they splash, then you wade, and the engine grows duller and quieter. Double tap for a report: how full the ship is, what you carry, your repairs, the deck you are on, and the way you face. When the ship is full, she sinks, and the run is over.' },
    { title: 'The Ship Storm Waves', sound: null, desc: 'Before long, storm waves hit the ship, on both decks. You hear each one rising from the left or the right for nearly two seconds before it breaks. Stand still as it breaks and nothing happens. If you take a step just as it breaks, it knocks you down: you drop everything you carry, and it takes you a moment to stand up. Repairing is standing still, and at the wheel you hold on, so you are safe there.' },
    { title: 'The Ship Rocks and the Wheel', sound: null, desc: 'Now and then there are rocks ahead. The ship\'s bell strikes twice, on both decks: you have thirty seconds. It strikes twice again when fifteen seconds are left. You hear surf in front of the ship, to the left or the right, coming closer. Go up to the wheel, at the bow of the upper deck, and walk onto it. On the upper deck the bell strikes once a second all the time, rocks or not, to tell you where the wheel is. You then face north and hold the wheel. Swipe away from the rocks: right if they are on your left, left if they are on your right. The ship turns, and the surf passes by. Swipe down to step back and let go of the wheel. If you are too late, the rocks hit: a quarter of a ship of water comes in at once, and they tear a hole in the hull if nothing else is broken. They do not knock you down, and you keep what you carry. Steering toward them brings them closer.' },
    { title: 'The Ship The Storm', sound: null, desc: 'A run begins in a calm sea with nothing but holes. Then the storm waves come, then burst pipes, rocks, fires, and at last trouble with the engine. There is never more than one damage at a time, but the next one comes sooner after each repair, the water pours in faster, and you hear the wind and the rain grow. After about ten minutes the storm is at its worst, if she is still afloat.' },
    { title: 'The Ship in Chaos Mode', sound: null, desc: 'Chaos Mode has Ship levels too: you know one by the engine and the creaking of the ship. She already has some water in her, and all the storm\'s dangers may come. Make three repairs at the start of a run, one more for every two minutes played, up to six, and then the damage stops and the exit sounds on your deck. The chaos clock runs all the time. If the ship sinks first, you lose forty-five seconds, and the next level begins.' },
  ]],
];

const HELP_DEMOS = [
  ['Demos, The Ship', [
    { title: 'The Ship Demos', sound: null, desc: 'The sounds of The Ship.' },
    { title: 'The Engine', sound: 'sh_engine', desc: 'The ship\'s engine, running well, among the creaking of the ship.' },
    { title: 'The Engine Failing', sound: 'sh_engine', rate: 0.6, desc: 'The engine slowing down: bring it coal.' },
    { title: 'A Hole in the Hull', sound: 'sh_leak', desc: 'Water rushing in: it needs planks.' },
    { title: 'A Burst Pipe', sound: 'sh_steam', desc: 'Steam hissing out: it needs a clamp.' },
    { title: 'A Fire', sound: 'sh_fire', desc: 'A fire crackling: it needs sand.' },
    { title: 'Beside the Damage', sound: SH_CHIME, desc: 'A clear bell, once: you are close enough to start repairing.' },
    { title: 'Mended', sound: 'wp_ding', rate: SH_MENDED_RATE, desc: 'A deeper ding, after your third blow: the damage is mended.' },
    { title: 'Planks', sound: 'sh_hammer', desc: 'Wood: the store of planks, and each blow as you nail one over a hole.' },
    { title: 'Clamps', sound: 'sh_clamp', desc: 'Metal: the store of clamps, and each turn as you fix one to a pipe.' },
    { title: 'Coal', sound: 'sh_coal', desc: 'Coal: its store, and each load as you feed the engine.' },
    { title: 'Sand', sound: 'sh_sand', desc: 'Sand: its store, and each throw as you put out a fire.' },
    { title: 'A Storm Wave', sound: 'sh_wave', desc: 'A wave rising, and breaking over the ship. Stand still as it breaks.' },
    { title: 'The Ship\'s Bell', sound: 'sh_bell', desc: 'The bell by the wheel. Two quick strokes mean rocks ahead; once a second, on the upper deck, it marks the wheel.' },
    { title: 'Rocks Ahead', sound: 'sh_surf', desc: 'Surf breaking on rocks. Steer away from it.' },
    { title: 'The Wheel', sound: 'sh_wheel', desc: 'The ship\'s wheel turning.' },
  ]],
];

// ------------------------------------------------------------------ the mode
function input(game, g) {
  const sh = game.sh;
  if (!sh) return;
  if (g === 'clock') { game.tts.speak(sh.chaos ? timeLeftLine(game.timeLeft) : `No clock here. ${waterWord(sh.water)}`, { interrupt: true }); return; }
  if (g === 'enter') { game._shReport(); return; }
  if (g === 'space') { game._shAct(); return; }
  if (g === 'left' || g === 'right') { const d = g === 'right' ? 1 : -1; if (sh.wheel) game._shSteer(d); else game._turnQuick(d); return; }
  if (g === 'up' || g === 'down') game._shStep(g);
}

export default {
  menu: [{ key: 'ship', label: 'The Ship', select: (game) => game.startShip() }],
  statKey: 'ship',
  playStates: [STATE],
  mixin,
  init(game) { game.sh = null; },
  reset(game) { if (game.sh) game._shStopAll(); game.sh = null; },
  update(game, dt) { game.updateShip(dt); },
  input,
  stopAll(game) { if (game.sh) game._shStopAll(); },
  paused(game, on) { if (on) game._shHold(true); },
  hold(game, on) { if (on) game._shHold(true); },
  interrupted(game) { game._shHold(true); },
  finish(game) {
    const sh = game.sh; const n = sh ? sh.repairs : 0;
    return { key: BOARD, score: n, message: `The ship has sunk. You made ${n} ${plural(n, 'repair')} and kept her afloat for ${spokenTime(Math.floor(sh ? sh.t : 0))}. ` };
  },
  room(game) { return game.sh && game.sh.deck === LOWER ? 'tower' : null; },
  // (At the wheel nothing turns but the ship: you face her bow, north.)
  turns(game) { return game.state === STATE && !(game.sh && game.sh.wheel); },
  voiceLevel() { return SH_VOICE; },
  holdTurn(game) { return !!(game.sh && game.sh.sinking); },
  blockStride(game) { const sh = game.sh; return !!(sh && (sh.wheel || sh.down > 0 || sh.climb > 0 || sh.sinking)); },
  surroundings(game, pos) { return game._arenaSurroundings(pos); },
  strideSig(game) { const sh = game.sh; return sh ? `${sh.deck}|${sh.wheel}|${sh.climb > 0}|${sh.down > 0}|${!!sh.exit}` : ''; },
  liveScore(game) { const sh = game.sh; return sh && !sh.chaos ? { key: BOARD, score: sh.repairs } : null; },
  status(game) {
    const sh = game.sh;
    if (!sh) return 'The Ship.';
    return `The Ship. ${sh.repairs} ${plural(sh.repairs, 'repair')}. ${waterWord(sh.water)} ${handsWord(sh.hands)}`;
  },
  boards: [{ key: BOARD, label: 'The Ship', fmt: (v) => `${v} ${v === 1 ? 'repair' : 'repairs'}` }],
  help: { sections: HELP_SECTIONS, demos: HELP_DEMOS },
};
