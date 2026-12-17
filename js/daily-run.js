// A Daily Challenge run (web 8.5.0; the rules and the day's plan are in js/daily.js). Joins the
// game's own methods, as the modes' do.
//
// The run is the mode's own run, or an event room for a mission, started straight from the play
// page's Daily Challenge screen (js/main.js), with three differences:
// - its random numbers come from the date, so everyone starts the day in the same layout;
// - it ends the moment the task is done (or failed), with the day's medal, not a high score: the
//   mode's own high score boards, its live scores and the Event High Scores are never touched;
// - a gold medal the day before gives a small bonus (_dailyTake).
// Pausing, the help and quitting work as in any run; a try counts from the moment it starts.

import { SLIPS, seeded, medalFor, recordMedal, countTry, triesLeft, streak, titleReached, MEDALS, DONE_REASONS, CLOCK_REASONS,
  words, timeWords, hasBonus, BONUS_WORDS, dayResult, huntSpeed } from './daily.js';
import { kinds, hasCreatures } from './modes/events/schema.js';
import { S_EVENT, S_EVENTS_MENU } from './modes/events/engine.js';
import { STONE_SCALE, STONE_STEP } from './modes/events/more.js';

const BONUS_AMOUNT = { life: 1, time: 30, air: 30, health: 25 };
const HALF_HEALTH = 50;
const HERD_WALL_GAP = 4;                         // (9.1.15) a day's herded animals keep this far off the walls
// (9.1.15) The lasting missions given three lives of the day's own: what ends their run, as a life lost instead.
const DAY_LIVES = { storm: 'storm', tide: 'tide', chairs: 'no_chair' };
// (9.1.16) Memory: a wrong pad replays the tune (js/daily.js) and costs one of three lives of the day's own;
// the third ends the try. Courier: a customer who gives up is the day's mistake (gold), as a life is.
const MEMORY_LIVES = 3;
const CHAOS_WORLD = 'ultimate';                  // Chaos's world stage
const DAY_LIVES_EACH = 3;
const STONES_GROUP = 3;                          // (9.1.23) a day's Stepping Stones path plays this many stones at a time
const LAYOUT_DAY = '2026-12-17';                 // (9.1.16) the sounds leave the day's random numbers alone from this day
// (8.9.7) A Hunt day's closeness beep: one beep every 0.03 s for each unit away (a step is three units),
// between eight a second and one every 1.2 s; the pitch one step of nineteen higher every 2.5 units
// nearer (highest within 2.5 units, lowest from about 48 away); a little quieter than the beast itself.
const HUNT_BEEP_PER_UNIT = 0.03;
const HUNT_BEEP_FASTEST = 0.12;
const HUNT_BEEP_SLOWEST = 1.2;
const HUNT_PITCH_UNITS = 2.5;
const HUNT_BEEP_LEVEL = 0.35;                   // Ultimate's silver: at least half of its hundred to start with

// Each mode task: how far the run has got, and, where the gold mistake shows in a number, the number
// that falling marks one (it is watched every frame). Mistakes that are an event are counted by
// wrapping the method that makes them (MISTAKE_METHODS).
const PROGRESS = {
  standard: (g) => (g.state === 'standard' ? g.level - 1 : 0),
  battle: (g) => g.kills || 0,
  toymemory: (g) => (g.tm ? g.tm.solved : 0),
  wizard: (g) => (g.cp ? g.cp.score : 0),
  drive: (g) => g.driveKills || 0,
  volcanic: (g) => (g.vc ? g.vc.depth : 0),
  // (8.5.17, bug review: this read the floor you stand on, which goes back to one when a tower is
  // topped. A tower is three to ten floors high, so on a day whose first tower was no higher than
  // the task, "climb five floors" was only met five floors up the second tower, or never. Tower's
  // own score counts every floor climbed, across towers.)
  tower: (g) => Math.max(0, g.level || 0),
  island: (g) => g.islandCrossed || 0,
  findvoice: (g) => (g.fv ? g.fv.completed * g.fv.quota + g.fv.finds : 0),
  abyss: (g) => (g.ab ? g.ab.smashed : 0),
  edge: (g) => (g.ed ? g.ed.crossed : 0),
  park: (g) => (g.pk ? g.pk.completed : 0),
  cursed: (g) => (g.cp ? g.cp.destroyed : 0),
  museum: (g) => (g.mu ? g.mu.freed : 0),
  chaos: (g) => Math.max(0, (g.level || 1) - 1),
};
// A number that going down is the day's mistake.
const FALLING = {
  wizard: (g) => (g.cp ? g.cp.lives : null),
  cursed: (g) => (g.cp ? g.cp.lives : null),
  findvoice: (g) => (g.fv ? g.fv.lives : null),
  abyss: (g) => (g.ab ? g.ab.lives : null),
  tower: (g) => g.towerHp,
  // (9.1.15, audit 16 December 2026: during a Chaos world stage the hits come off the world's own health,
  // ut.hp, and towerHp only takes it back when the world ends, so a hit healed by a potion in the world was
  // never seen. Entering a world sets ut.hp = towerHp and leaving sets towerHp = ut.hp + 1, so reading
  // whichever is live never counts a hit that did not happen.)
  chaos: (g) => (g.state === 'ultimate' && g.ut && g.ut.chaos ? g.ut.hp : g.towerHp),
  ultimate: (g) => (g.ut ? g.ut.hp : null),
  // (a wrong shot counts up: watched as falling. 9.1.16, Russell approved: a miss costs a life too, so it
  // loses gold as well.)
  toymemory: (g) => (g.tm ? -(g.tm.wrong + (g.tm.missed || 0)) : null),
};
// A mistake that is a moment: the method that makes it.
const MISTAKE_METHODS = { drive: ['_driveCrash'], park: ['_pkWhistle'], museum: ['_muShove'] };

// (9.1.15, Russell, 16 December 2026: "their own slip counts as a life") On a lasting mission where nothing
// could cost a life, the mission's own slip is the day's mistake: how many so far (js/daily.js SLIPS).
// Follow the Guide: each time it has been out of reach for a second (its lost tick), counted once until you
// are with it again. Shooting gallery: a target that hid before you shot it, or a friend shot (counted by the
// wrapped _x_gallery_fire, d.friends).
const SLIP_COUNT = {
  lamps: (g, d) => d.lampsTotal || 0,
  rhythm: (g) => Number(g.mRhythmMisses) || 0,
  thief: (g) => (g.x && g.x.treasures ? g.x.treasures.filter((t) => t.state === 'gone').length : 0),
  march: (g) => (g.x ? Number(g.x.misses) || 0 : 0),
  follow: (g, d) => d.guideLost || 0,
  gallery: (g, d) => (g.x ? Number(g.x.misses) || 0 : 0) + (d.friends || 0),
};

// The lives an event run keeps, of every kind, added up.
function eventLives(g) {
  let n = Number(g.evLives) || 0;
  for (const k of ['mBombLives', 'mDodgeLives', 'mReflexLives', 'mTreasureLives', 'xLives']) n += Number(g[k]) || 0;
  if (g.x && typeof g.x.lives === 'number') n += g.x.lives;
  return n;
}

export const DailyRun = {
  // ---------------------------------------------------------------- starting
  // Start the day's try (ch: js/daily.js challengeFor). Returns false if no try is left.
  startDaily(ch) {
    const settings = this.scores.settings;
    if (triesLeft(settings, ch.day) <= 0) return false;
    countTry(settings, ch.day);
    this.scores.save();
    this._lbRunStart('daily', { day: ch.day });     // (8.9.0) the Daily Challenge's board: a ticket for this try
    const d = this.daily = {
      ch, over: false, secs: 0, mistakes: 0, last: null, wrapped: [], bonus: hasBonus(settings, ch.day), bonusUsed: false,
      bonusKind: ch.bonus, tryNo: dayResult(settings, ch.day).tries, startLives: null, done: false,
      random: Math.random,
    };
    // The run's random numbers, from the date: the same starting layout for everyone today.
    Math.random = seeded(ch.seed);
    // (9.1.15, audit 16 December 2026: every sound played took numbers from the day's sequence too, for
    // its echo's small variations (js/audio.js Voice), so how many sounds had played moved everything laid
    // out after the first one: Herding's pen could be in another corner on the next try. The sounds now use
    // the game's own random numbers, and the day's sequence is left to the layout.)
    const audio = this.audio;
    // (The event engine keeps a play of its own on the audio object: it is wrapped, and put back after.)
    // (From 17 December 2026: the day being played, 16 December, keeps the room its players have already met.)
    if (audio && typeof audio.play === 'function' && !d.audioWrapped && ch.day >= LAYOUT_DAY) {
      const play = audio.play;
      d.audioOwn = Object.prototype.hasOwnProperty.call(audio, 'play') ? play : null;
      audio.play = function dailyPlay(...args) {
        const day = Math.random;
        Math.random = d.random || day;
        try { return play.apply(this, args); } finally { Math.random = day; }
      };
      d.audioWrapped = true;
    }
    this.menuGroup = null;
    if (ch.kind === 'mission') {
      // (9.1.15, audit 16 December 2026) March in time: the engine always lays out at least one item for
      // March (each one taken quickens the drum), but the day's March has nothing to collect (Russell, 9
      // December: no gems unless collecting is part of the task). No item is laid out during the try, and
      // the double tap reports only the steps out of time.
      if (ch.mission === 'march') {
        this._eventSpawnItem = function noItem() {};
        const status = this._x_march_status;
        this._x_march_status = function marchStatus(c, ...rest) {
          return this.x ? `Out of step ${this.x.misses} of ${c.misses_allowed} times.` : status.call(this, c, ...rest);
        };
        d.wrapped.push('_eventSpawnItem', '_x_march_status');
      }
      // (9.1.15, Russell, 16 December 2026: Storm Chase, Rising tide and Musical Chairs had no slip short of
      // the end, so he chose "three lives each".) Caught by the storm, reached by the water or left without a
      // chair costs a life, with the hit sound, and that round starts again: a new shelter and storm, the tide
      // from the bottom again, the music again. The third ends the try. (A gold bonus adds a fourth.)
      const loss = DAY_LIVES[ch.mission];
      if (loss) {
        d.dayLives = DAY_LIVES_EACH;
        const finish = this._eventFinish;
        this._eventFinish = function dayLife(reason, ...rest) {
          if (reason === loss && d.dayLives > 1 && !d.over) {
            d.dayLives -= 1;
            d.mistakes += 1;
            this.audio.play(this.audio.has('player_hit') ? 'player_hit' : 'event_wrong');
            if (ch.mission === 'storm') this._bStormNext();
            else if (ch.mission === 'tide') this._x_tide_level(this.ev.tide);
            else if (ch.mission === 'chairs') this._mChairsMusic();
            return undefined;
          }
          return finish.call(this, reason, ...rest);
        };
        d.wrapped.push('_eventFinish');
      }
      if (ch.mission === 'memory') {
        d.dayLives = MEMORY_LIVES;
        const play = this._mMemoryPlay;
        this._mMemoryPlay = function memoryPlay(...args) {
          // Played again with no round done since the last time: a wrong pad.
          if (d.memStarted && this.mRoundsDone === d.memRounds && !d.over) {
            d.mistakes += 1;
            d.dayLives -= 1;
            if (d.dayLives <= 0) { this._eventFinish('wrong_pad'); return undefined; }
          }
          d.memStarted = true;
          d.memRounds = this.mRoundsDone;
          return play.apply(this, args);
        };
        d.wrapped.push('_mMemoryPlay');
      }
      // (9.1.15) Shooting gallery: a friend shot is a slip (it only cost points, which a day does not have).
      if (ch.mission === 'gallery') {
        const fire = this._x_gallery_fire;
        this._x_gallery_fire = function galleryFire(...args) {
          const th = this.x ? this.x.target : null;
          const r = fire.apply(this, args);
          if (th && th.role === 'friend' && this.x && this.x.target !== th) d.friends = (d.friends || 0) + 1;
          return r;
        };
        d.wrapped.push('_x_gallery_fire');
      }
      // (9.1.23, Russell, 17 December 2026: "First three stones should only be given at one time, and you have to
      // match those three stones, and then it gives you another three because right now six is way too many".)
      // A day's Stepping Stones plays its path three stones at a time: the first three as the crossing begins,
      // and the next three once you stand on the third, from where they lie. He chose, for every Stepping Stones
      // day: a wrong step puts you back where the three began (the bank, or the stone before them), not on the
      // bank, and only those three play again; each three has its own two replays. The notes, the clock and the
      // lives are the mission's own. (Events' own Stepping Stones is not changed.) (9.1.24: each note from one step away,
      // the way to step.)
      if (ch.mission === 'stones') {
        const group = (at) => Math.floor(at / STONES_GROUP) * STONES_GROUP;
        this._x_stones_play = function stonesThree(c) {
          this.xPending = this.xPending.filter((e) => e[4] !== 'stone');
          const path = this.x.path; const g = group(this.x.at); const end = Math.min(path.length, g + STONES_GROUP);
          // (9.1.24, Russell, 17 December 2026: "if you hear a note in front of you that's one step in front of you,
          // if you hear a note on the left that's one step to the left, if you hear a note on the right that's one
          // step to the right".) Each stone's note is heard one step from where you stand, the way to step onto it
          // from the stone before: ahead (north), left (west) or right (east). Until 9.1.23 it came from where the
          // stone lies, so a stone three ahead and one across sounded almost straight ahead.
          const stand = g > 0 ? path[g - 1] : [Math.round(this.x.home[0] / STONE_STEP), Math.round(this.x.home[1] / STONE_STEP)];
          const here = [stand[0] * STONE_STEP, stand[1] * STONE_STEP];
          for (let k = g; k < end; k++) {
            const prev = k > 0 ? path[k - 1] : stand;
            const di = path[k][0] - prev[0]; const dj = path[k][1] - prev[1];
            this._xSoon(0.8 + (k - g) * c.note_seconds, this._xNote(STONE_SCALE[k % STONE_SCALE.length] - 5),
              [here[0] + di * STONE_STEP, here[1] + dj * STONE_STEP], 1.0, 'stone');
          }
          this.x.until = this.evElapsed + 0.8 + (end - g) * c.note_seconds;
        };
        const step = this._x_stones_step;
        this._x_stones_step = function stonesStep(c, ...rest) {
          const path = this.x.path; const before = this.x.at;
          const r = step.call(this, c, ...rest);
          if (d.over || !this.x || this.x.path !== path) return r;      // the try is over, or a new crossing began
          const at = this.x.at;
          if (at === before + 1 && at < path.length && at % STONES_GROUP === 0) {
            this.x.replays = c.replays;                                  // the next three, with their own replays
            this._x_stones_play(c);
          } else if (at === 0 && group(before) > 0 && this.xLives > 0) {
            const [i, j] = path[group(before) - 1];                      // a splash: back where these three began
            this.playerPos = [i * STONE_STEP, j * STONE_STEP];
            this.x.at = group(before);
            this._x_stones_play(c);
          }
          return r;
        };
        d.wrapped.push('_x_stones_play', '_x_stones_step');
      }
      // An event room, unpacked as the Events menu does (it starts once its sounds are ready).
      this.state = S_EVENTS_MENU;
      this._eventLoadThenStart(ch.ev);
    } else {
      for (const name of MISTAKE_METHODS[ch.key] || []) {
        const own = this[name];
        if (typeof own !== 'function') continue;
        this[name] = function wrapped(...args) { if (d.secs > 0 || d.started) d.mistakes += 1; return own.apply(this, args); };
        d.wrapped.push(name);
      }
      if (ch.key === 'volcanic') {
        const own = this._vcBombCheck;
        this._vcBombCheck = function wrapped(...args) {
          const before = this.vc ? this.vc.bombs.length : 0;
          const r = own.apply(this, args);
          if (this.vc && this.vc.bombs.length < before) d.mistakes += 1;
          return r;
        };
        d.wrapped.push('_vcBombCheck');
      }
      if (ch.key === 'battle') {
        const own = this.fireLaser;
        this.fireLaser = function wrapped(...args) {
          const ammo = this.ammo; const kills = this.kills;
          const r = own.apply(this, args);
          if (this.ammo < ammo && this.kills === kills) d.mistakes += 1;      // a shot that hit nothing
          return r;
        };
        d.wrapped.push('fireLaser');
      }
      // (9.1.16) A Chaos day has no world stages: a world can't be hurried, and took silver away by luck.
      if (ch.key === 'chaos' && typeof this._chaosPickNext === 'function') {
        const pick = this._chaosPickNext;
        this._chaosPickNext = function noWorld(without = null) {
          let st = pick.call(this, without || CHAOS_WORLD);
          for (let i = 0; i < 20 && st === CHAOS_WORLD; i++) st = pick.call(this, without);
          return st;
        };
        d.wrapped.push('_chaosPickNext');
      }
      DAILY_START[ch.key](this);
    }
    d.started = true;
    // (8.5.3, Russell) Nothing is said of the task as the try begins: the screen, read with the screen
    // reader on, has already said it, and the bonus.
    return true;
  },

  // A gold medal's bonus, taken by a mode as its run begins: how much more of `kind` to give
  // (lives, seconds, health), once, and only in a Daily Challenge with the bonus.
  _dailyTake(kind) {
    const d = this.daily;
    // (8.9.0) Outside a Daily Challenge: last week's leaderboard winner's extra life, once a run (only
    // the winner, only the week after; 0 for everyone else). js/leaderboard-menu.js
    if (!d) return kind === 'life' && this._lbLifeOnce ? this._lbLifeOnce() : 0;
    if (!d.bonus || d.bonusUsed || d.ch.kind !== 'mode' || d.bonusKind !== kind) return 0;
    d.bonusUsed = true;
    return BONUS_AMOUNT[kind] || 0;
  },

  // A mode's starting clock, as a Daily Challenge has it: with the gold bonus's thirty seconds. Any other
  // run: unchanged. (8.5.4 to 9.1.10: a quarter less on a Short Clock day. 9.1.11: no twists.)
  _dailyClock(secs) {
    const d = this.daily;
    // (8.9.0) Outside a Daily Challenge: last week's leaderboard winner's 30 extra seconds, on the run's
    // starting clock (only the winner, only the week after; nothing for everyone else).
    if (!d) return secs + (this._lbClockOnce ? this._lbClockOnce() : 0);
    return secs + this._dailyTake('time');
  },

  // ---------------------------------------------------------------- every frame
  _dailyTick(dt) {
    const d = this.daily;
    if (!d || d.over) return;
    const ch = d.ch;
    if (ch.kind === 'mission') {
      if (this.state !== S_EVENT || !this.ev) return;
      if (d.startLives === null) {
        // The room has begun: the bonus, and what counts as a life lost.
        // (9.1.15, audit 16 December 2026) Creatures that come with the mission itself (Escape's rooms,
        // Silent Escape's) count too: their count is 0, so these days judged gold by time and gave thirty
        // seconds for a bonus. And Snake's three lives are never used, since a bite ends the try: they
        // made gold "no life lost", always true, and the bonus a life that could not be spent.
        const ownLives = eventLives(this) > (Number(this.evLives) || 0)
          && !(ch.mission === 'snake' && this.ev.snake && this.ev.snake.on_bite === 'end_run');
        d.hasLives = kinds(this.ev).some((k) => k.count > 0) || hasCreatures(this.ev) || ownLives || !!d.dayLives || !!SLIPS[ch.mission]
          || ch.mission === 'courier';
        if (d.bonus && !d.bonusUsed) {
          d.bonusUsed = true;
          // (8.9.3) The extra life goes to the lives the mission itself counts. It always went to the
          // lives a creature's touch costs, which a mission with lives of its own (Dodge, Defuse,
          // Reflex, Red Light, a minefield...) never reads: the promised life was not there.
          // (9.1.15, Russell, 16 December 2026: "one slip forgiven") On a lasting mission the bonus was thirty
          // more seconds of the clock you must outlast: harder, not easier. Now a mission with a slip forgives
          // the first one, one with the day's three lives has a fourth, and no lasting mission gets time.
          if (d.dayLives) d.dayLives += 1;
          else if (SLIPS[ch.mission]) d.forgive = 1;
          else if (ch.mission === 'courier' && this.ev.courier) { this.ev.courier.misses_allowed += 1; d.courierBonus = this.ev.courier; }     // (9.1.16) one more customer may give up (taken back after the try)
          else if (d.hasLives) {
            const own = ['xLives', 'mDodgeLives', 'mBombLives', 'mReflexLives', 'mTreasureLives'].find((k) => (Number(this[k]) || 0) > 0);
            if (own) this[own] += 1;
            else if (this.x && typeof this.x.lives === 'number' && this.x.lives > 0) this.x.lives += 1;
            else this.evLives = (Number(this.evLives) || 1) + 1;
          } else if (this.evClock && ch.finishing) this.timeLeft += 30;
        }
        d.startLives = eventLives(this);
        d.last = d.startLives;
      }
      if (!this.isPaused) d.secs += dt;
      const lives = eventLives(this);
      if (lives < d.last) d.mistakes += d.last - lives;
      d.last = lives;
      if (ch.mission === 'courier' && this.x) {
        const lost = Number(this.x.misses) || 0;
        if (lost > (d.lost || 0)) d.mistakes += lost - (d.lost || 0);
        d.lost = lost;
      }
      const slips = SLIP_COUNT[ch.mission];
      if (slips) {
        if (ch.mission === 'lamps') {
          // A lamp relit takes one off the engine's count of lamps out; every lamp that goes out is a slip.
          const out = Number(this.mLampsOut) || 0;
          if (out > (d.lampsOut || 0)) d.lampsTotal = (d.lampsTotal || 0) + out - (d.lampsOut || 0);
          d.lampsOut = out;
        }
        if (ch.mission === 'follow') {
          const lost = Number(this.mLost) || 0;
          if (lost >= 1.0 && !d.guideAway) { d.guideAway = true; d.guideLost = (d.guideLost || 0) + 1; }
          if (lost === 0) d.guideAway = false;
        }
        const n = slips(this, d);
        if (n > (d.slips || 0)) {
          let more = n - (d.slips || 0);
          if (d.forgive) { const f = Math.min(d.forgive, more); d.forgive -= f; more -= f; }
          d.mistakes += more;
        }
        d.slips = n;
      }
      if (ch.mission === 'hunt') this._dailyHunt(d, dt);
      // (9.1.15, audit 16 December 2026) Herding: an animal pushed onto one of the two walls away from the pen
      // could never be moved off it again (you can't stand beyond it to drive it back), and the try was lost.
      // The day's animals keep four units off the walls, so you can always get behind one.
      if (ch.mission === 'herd') {
        const lim = (Number(this.arenaLimit) || 50) - HERD_WALL_GAP;
        for (const th of this.evItems || []) {
          th.x = Math.max(-lim, Math.min(lim, th.x));
          th.y = Math.max(-lim, Math.min(lim, th.y));
        }
      }
      // (8.6.3) A mission whose goal is its own count: seconds stood in the spot (Hold the Spot), or
      // points (Tag). Reached, the try is done at once.
      if (ch.own === 'held' && (Number(this.mHeld) || 0) >= ch.n) this._dailyEnd(true);
      else if (ch.own === 'points' && (Number(this.evPoints) || 0) >= ch.n) this._dailyEnd(true);
      return;
    }
    if (!this.playing || this.isPaused) return;
    // (9.1.16, Russell approved the audit's recommendations) The medal time stops where the mode makes you wait
    // and you can do nothing about it: Battle's wave breaks (about fifty seconds each, which put silver out of
    // reach on every Battle day), The Cursed Park's breaks between levels, and The Abyss while its own clock
    // stands still (the report being read, the grace after a catch). And Ultimate counts only the time you
    // spend outside the safe zones (standing in the first one won gold).
    if (!this._dailyWaiting(ch)) d.secs += dt;
    // The day's mistake, where it shows in a number.
    const fall = FALLING[ch.key];
    if (fall) {
      const v = fall(this);
      if (typeof v === 'number') {
        if (typeof d.last === 'number' && v < d.last) d.mistakes += 1;
        d.last = v;
      }
    }
    if (ch.key === 'standard' && this.state === 'standard' && this.timeLeft <= 30 && !d.lowClock) { d.lowClock = this.level; d.mistakes += 1; }
    if (ch.key === 'standard' && d.lowClock && d.lowClock !== this.level) d.lowClock = 0;
    if (ch.key === 'island' && this.islandPhase === 'seabed' && this.islandAir <= 5 && !d.lowAir) { d.lowAir = true; d.mistakes += 1; }
    if (ch.key === 'island' && this.islandPhase !== 'seabed') d.lowAir = false;
    // Done?
    if (ch.survive) {
      if (d.secs >= ch.n * 60) this._dailyEnd(true);
      return;
    }
    const at = PROGRESS[ch.key];
    if (at && at(this) >= ch.n) this._dailyEnd(true);
  },

  // (9.1.16) Whether the day's mode is making the player wait, so the medal time stands still.
  _dailyWaiting(ch) {
    if (ch.key === 'battle') return !!this.inWaveBreak;
    if (ch.key === 'cursed') return !!(this.cp && this.cp.brk);
    if (ch.key === 'abyss') { const ab = this.ab; return !!(ab && (ab.hold || (!ab.chaos && !ab.below && ab.grace > 0))); }
    if (ch.key === 'ultimate') { try { return this.state === 'ultimate' && !!this._utInSafeZone(); } catch (e) { return false; } }
    return false;
  },

  // (8.9.7, Russell, 9 December 2026) A Hunt day: one beast at a time (js/daily.js MISSION_NEEDS),
  // each a little faster than the one before, and a beep that follows it, rising in pitch and repeating
  // faster as it closes in, as the exit's beep does in Standard Mode. Only in the Daily Challenge: an
  // event's own Hunt is unchanged.
  _dailyHunt(d, dt) {
    if (!this.ev || !this.ev.hazards) return;
    this.ev.hazards.speed = huntSpeed(this.evDowns || 0);
    if (this.isPaused || this.evClimbHold > 0) return;
    const th = (this.evHazards || []).find((h) => h.downFor < 0 && !h.kind && !h.role);
    if (!th) { d.huntBeep = 0; return; }           // between beasts: silent until the next one comes
    d.huntBeep = (d.huntBeep || 0) - dt;
    if (d.huntBeep > 0) return;
    const [l, r, dist] = this._battleLevels([th.x, th.y]);
    d.huntBeep = Math.max(HUNT_BEEP_FASTEST, Math.min(HUNT_BEEP_SLOWEST, dist * HUNT_BEEP_PER_UNIT));
    const pitch = Math.max(0, Math.min(19, 19 - Math.trunc(dist / HUNT_PITCH_UNITS)));
    if (this.audio.binaural) {
      const level = Math.max(l, r);
      if (level > 0) this.audio.play('prox_' + pitch, { at: [th.x, th.y], volume: level * HUNT_BEEP_LEVEL });
    } else {
      const chn = this.audio.play('prox_' + pitch);
      if (chn) chn.setVolume(l * HUNT_BEEP_LEVEL, r * HUNT_BEEP_LEVEL, this._behind([th.x, th.y]));
    }
  },

  // The mode or the event ended the run itself (game.js triggerGameOver hands it here).
  _dailyGameOver() {
    const d = this.daily;
    const ch = d.ch;
    if (ch.kind === 'mission') {
      const reason = this._evReason;
      const lives = eventLives(this);
      if (typeof d.last === 'number' && lives < d.last) d.mistakes += d.last - lives;
      // (8.6.3) Race a rival: done by finishing with more than the rival, however the run ended.
      if (ch.mission === 'rival') {
        const won = ['rival_end', 'all', 'time'].includes(reason) && (Number(this.evCollected) || 0) > (this.x && Number(this.x.got) || 0);
        this._dailyEnd(won);
        return;
      }
      if (DONE_REASONS.includes(reason)) { this._dailyEnd(true); return; }
      if (CLOCK_REASONS.includes(reason) && !ch.finishing) { this._dailyEnd(true); return; }
    }
    this._dailyEnd(false);
  },

  // ---------------------------------------------------------------- the end of a try
  _dailyEnd(done) {
    const d = this.daily;
    if (!d || d.over) return;
    d.over = true;
    const ch = d.ch;
    const settings = this.scores.settings;
    const halfHealth = !!(this.ut && this.ut.hp >= HALF_HEALTH);
    d.downs = Number(this.evDowns) || 0;            // (8.9.7) a Hunt day's beasts, said at the end
    // (9.1.15, 9.1.16) Read before the run's sounds and things are let go of below.
    const why = done ? '' : this._dailyWhyFailed(ch);
    const rivalScore = ch.mission === 'rival' ? this._dailyRivalScore() : '';
    this._dailyRestore();
    this.scores.flushStats();
    this._stopRunSounds();
    this.runId += 1;          // anything a mode had waiting for this run is called off
    this.state = 'game_over';
    this._wake(false);
    const medal = medalFor(ch, { done, secs: d.secs, mistakes: d.mistakes, halfHealth, hasLives: !!d.hasLives });
    this._lbDailyEnd(ch, medal, d);     // (8.9.0) the try's medal to the Daily Challenge's board (nothing is said of it)
    const before = dayResult(settings, ch.day).medal;
    recordMedal(settings, ch.day, medal);
    this.scores.save();
    const left = triesLeft(settings, ch.day);
    let msg;
    if (done) {
      this.audio.play('event_toll_end');
      msg = ch.kind === 'mission' && !ch.finishing ? 'Challenge complete: you lasted until the clock ended. '
        : `Challenge complete, in ${timeWords(d.secs)}. `;
      if (ch.mission === 'rival') msg += rivalScore;
      if (ch.mission === 'hunt') msg += `You brought down ${words(d.downs)} ${d.downs === 1 ? 'beast' : 'beasts'}. `;
      msg += medal ? `${MEDALS[medal].charAt(0).toUpperCase() + MEDALS[medal].slice(1)} medal! ` : '';
      if (medal < 3) msg += this._dailyWhyNot(ch, d, medal);
      if (medal === 3) msg += 'Gold gives you a small bonus in tomorrow\'s challenge. ';
    } else {
      // (9.1.15, audit 16 December 2026) A failed try now says why, as the event would have.
      const told = why + rivalScore;
      msg = told ? `Challenge failed. ${told}No medal this try. ` : 'Challenge failed: no medal this try. ';
    }
    if (before && medal <= before) msg += `Your best today is still ${MEDALS[before]}. `;
    else if (before && medal > before) msg += `That beats your ${MEDALS[before]} from earlier today. `;
    const run = streak(settings, ch.day);
    if (run > 1) msg += `Streak: ${words(run)} days in a row. `;
    // (8.5.4) A streak milestone reached today: its title, once, on the try that won the day's first medal.
    const title = before === 0 && medal > 0 ? titleReached(run) : '';
    if (title) msg += `That is ${words(run)} days in a row: you are now a ${title}. `;
    if (medal === 3 || before === 3) msg += 'You have gold today, so the challenge is done until tomorrow. ';
    else msg += left ? `${left === 1 ? 'One try' : `${words(left).charAt(0).toUpperCase() + words(left).slice(1)} tries`} left today. ` : 'No tries left today; a new challenge comes at midnight, Eastern time. ';
    msg += 'Double tap to return to the Daily Challenge.';
    this.tts.speak(msg);
  },

  // What kept a finished try from a better medal, in a few words.
  _dailyWhyNot(ch, d, medal) {
    if (ch.kind === 'mission' && !ch.finishing && SLIPS[ch.mission]) {
      const sl = SLIPS[ch.mission];
      return `You had ${words(d.mistakes)} ${d.mistakes === 1 ? sl.one : sl.many}. `;
    }
    if (ch.kind === 'mission' && !ch.finishing) return `You lost ${words(d.mistakes)} ${d.mistakes === 1 ? 'life' : 'lives'}. `;
    if (ch.survive) return d.mistakes ? 'You took a hit. ' : '';
    if (medal === 1) return `Silver needs ${timeWords(ch.silver)} or less. `;
    if (ch.kind === 'mission') return d.hasLives ? 'Gold needs no life lost. ' : `Gold needs ${timeWords(ch.goldTime)} or less. `;
    if (!ch.mistake) return `Gold needs ${timeWords(ch.goldTime)} or less. `;
    return `Gold was lost by ${ch.mistake}. `;
  },

  // (9.1.16) Race a rival: the score, said at the end of the try.
  _dailyRivalScore() {
    const mine = Number(this.evCollected) || 0; const theirs = this.x ? Number(this.x.got) || 0 : 0;
    return `You took ${words(mine)}, the rival took ${words(theirs)}${mine === theirs ? ': a draw' : ''}. `;
  },

  // (9.1.15) Why a failed mission try ended, in the event's own words ("You stepped on your own tail."),
  // or nothing for a mode, whose own end is not said in a Daily Challenge.
  _dailyWhyFailed(ch) {
    if (ch.kind !== 'mission' || !this.ev) return '';
    const reason = this._evReason;
    const it = this.ev.item || {};
    let why = '';
    try {
      if (reason === 'time') why = 'The clock ran out.';
      else if (reason === 'fake') why = `That was a false ${it.name}.`;
      else if (reason === 'caught') why = `The ${this.evCaughtBy || this.ev.hazards.name} got you.`;
      else why = (this._bReason && this._bReason(reason)) || (this._xReason && this._xReason(reason))
        || (this._mReason && this._mReason(reason)) || '';
    } catch (e) { why = ''; }
    why = String(why || '').trim();
    if (!why) return '';
    if (!/[.!?]$/.test(why)) why += '.';
    return why.charAt(0).toUpperCase() + why.slice(1) + ' ';
  },

  // The game's own random numbers and methods back as they were.
  _dailyRestore() {
    const d = this.daily;
    if (!d) return;
    if (d.random) { Math.random = d.random; d.random = null; }
    if (d.courierBonus) { d.courierBonus.misses_allowed -= 1; d.courierBonus = null; }
    if (d.audioWrapped && this.audio) {
      if (d.audioOwn) this.audio.play = d.audioOwn; else delete this.audio.play;
      d.audioWrapped = false; d.audioOwn = null;
    }
    for (const name of d.wrapped) delete this[name];
    d.wrapped = [];
  },

  // Back to the play page's Daily Challenge screen: after a try's end, or a try quit.
  _dailyLeave(quit = false) {
    this._dailyRestore();
    if (quit) {
      this.scores.flushStats();
      this._stopRunSounds();
      this.runId += 1;
    }
    this.daily = null;
    this.state = 'menu';
    this._wake(false);
    this.tts.speak((quit ? 'Challenge try ended. It still counts as a try. ' : '')
      + 'Back to the Daily Challenge. Turn your screen reader back on to read it.');
    if (this.onDailyDone) this.onDailyDone();
  },
};

// How each mode task starts: the same as choosing it on its menu.
const DAILY_START = {
  standard: (g) => g.startGame('standard'),
  battle: (g) => g.startGame('battle'),
  toymemory: (g) => g.startToyMemory(),
  wizard: (g) => g.startWizard(),
  drive: (g) => g.startDrive(),
  volcanic: (g) => g.startVolcanic(),
  tower: (g) => g.startTower(),
  island: (g) => g.startIsland(),
  findvoice: (g) => g.startFindVoice(),
  abyss: (g) => g.startAbyss(),
  edge: (g) => g.startEdge(),
  park: (g) => g.startPark(),
  cursed: (g) => g.startCursedPark(),
  museum: (g) => g.startMuseum(),
  ultimate: (g) => g.startUltimate(),
  chaos: (g) => g.startChaos(),
};
