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

import { seeded, medalFor, recordMedal, countTry, triesLeft, streak, titleReached, MEDALS, DONE_REASONS, CLOCK_REASONS,
  words, timeWords, hasBonus, BONUS_WORDS, dayResult, huntSpeed } from './daily.js';
import { kinds } from './modes/events/schema.js';
import { S_EVENT, S_EVENTS_MENU } from './modes/events/engine.js';

const BONUS_AMOUNT = { life: 1, time: 30, air: 30, health: 25 };
const HALF_HEALTH = 50;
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
  chaos: (g) => g.towerHp,
  ultimate: (g) => (g.ut ? g.ut.hp : null),
  toymemory: (g) => (g.tm ? -g.tm.wrong : null),          // (a wrong shot counts up: watched as falling)
};
// A mistake that is a moment: the method that makes it.
const MISTAKE_METHODS = { drive: ['_driveCrash'], park: ['_pkWhistle'], museum: ['_muShove'] };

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
    this.menuGroup = null;
    if (ch.kind === 'mission') {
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

  // A mode's starting clock, as a Daily Challenge has it: a quarter less on a Short Clock day (8.5.4,
  // the first clock of the run only), and the gold bonus's thirty seconds. Any other run: unchanged.
  _dailyClock(secs) {
    const d = this.daily;
    // (8.9.0) Outside a Daily Challenge: last week's leaderboard winner's 30 extra seconds, on the run's
    // starting clock (only the winner, only the week after; nothing for everyone else).
    if (!d) return secs + (this._lbClockOnce ? this._lbClockOnce() : 0);
    let out = secs;
    if (d.ch.twist === 'short' && d.ch.kind === 'mode' && !d.shortUsed) { d.shortUsed = true; out = Math.round(secs * 0.75); }
    return out + this._dailyTake('time');
  },

  // (8.5.4) The No Report twist: the double tap's report and the clock key say nothing during the
  // try (a click instead). Ultimate's compass, whose double tap describes the way, is left alone.
  _dailyQuiet(g) {
    const d = this.daily;
    if (!d || d.over || d.ch.twist !== 'noreport' || !this.playing || this.isPaused) return false;
    if (g !== 'enter' && g !== 'clock') return false;
    if (this.ut && this.ut.compass && this.ut.compass.on) return false;
    this.audio.play('empty_click');
    return true;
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
        d.hasLives = kinds(this.ev).some((k) => k.count > 0) || eventLives(this) > (Number(this.evLives) || 0);
        if (d.bonus && !d.bonusUsed) {
          d.bonusUsed = true;
          // (8.9.3) The extra life goes to the lives the mission itself counts. It always went to the
          // lives a creature's touch costs, which a mission with lives of its own (Dodge, Defuse,
          // Reflex, Red Light, a minefield...) never reads: the promised life was not there.
          if (d.hasLives) {
            const own = ['xLives', 'mDodgeLives', 'mBombLives', 'mReflexLives', 'mTreasureLives'].find((k) => (Number(this[k]) || 0) > 0);
            if (own) this[own] += 1;
            else if (this.x && typeof this.x.lives === 'number' && this.x.lives > 0) this.x.lives += 1;
            else this.evLives = (Number(this.evLives) || 1) + 1;
          } else if (this.evClock) this.timeLeft += 30;
        }
        d.startLives = eventLives(this);
        d.last = d.startLives;
      }
      if (!this.isPaused) d.secs += dt;
      const lives = eventLives(this);
      if (lives < d.last) d.mistakes += d.last - lives;
      d.last = lives;
      if (ch.mission === 'hunt') this._dailyHunt(d, dt);
      // (8.6.3) A mission whose goal is its own count: seconds stood in the spot (Hold the Spot), or
      // points (Tag). Reached, the try is done at once.
      if (ch.own === 'held' && (Number(this.mHeld) || 0) >= ch.n) this._dailyEnd(true);
      else if (ch.own === 'points' && (Number(this.evPoints) || 0) >= ch.n) this._dailyEnd(true);
      return;
    }
    if (!this.playing || this.isPaused) return;
    d.secs += dt;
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
      if (ch.mission === 'hunt') msg += `You brought down ${words(d.downs)} ${d.downs === 1 ? 'beast' : 'beasts'}. `;
      msg += medal ? `${MEDALS[medal].charAt(0).toUpperCase() + MEDALS[medal].slice(1)} medal! ` : '';
      if (medal < 3) msg += this._dailyWhyNot(ch, d, medal);
      if (medal === 3) msg += 'Gold gives you a small bonus in tomorrow\'s challenge. ';
    } else {
      msg = 'Challenge failed: no medal this try. ';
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
    if (ch.kind === 'mission' && !ch.finishing) return `You lost ${words(d.mistakes)} ${d.mistakes === 1 ? 'life' : 'lives'}. `;
    if (ch.survive) return d.mistakes ? 'You took a hit. ' : '';
    if (medal === 1) return `Silver needs ${timeWords(ch.silver)} or less. `;
    if (ch.kind === 'mission') return d.hasLives ? 'Gold needs no life lost. ' : `Gold needs ${timeWords(ch.goldTime)} or less. `;
    if (!ch.mistake) return `Gold needs ${timeWords(ch.goldTime)} or less. `;
    return `Gold was lost by ${ch.mistake}. `;
  },

  // The game's own random numbers and methods back as they were.
  _dailyRestore() {
    const d = this.daily;
    if (!d) return;
    if (d.random) { Math.random = d.random; d.random = null; }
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
