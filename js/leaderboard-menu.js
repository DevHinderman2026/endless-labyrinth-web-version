// The leaderboards inside the game (web 8.9.0): the Weekly Leaderboard on the main menu, the
// ceremony, the Leaderboards setting, each run's ticket and score, and the weekly winner's reward on a
// run's starting values. The rules and the talking to the Worker are in js/leaderboard.js; these
// methods join the game's own (js/game.js), as a mode's do. Modelled on web 7.2.0's.
//
// Nothing here changes how the game plays, except the winner's reward (only the winner's runs, only
// in the week after the result's week, never in a Daily Challenge): the score hooks only read what
// the game already has.

import * as lb from './leaderboard.js';

const ORDINALS = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'];
const TOP = 5;
export const LB_STATE = 'leaderboard';
// The ceremony's sounds: the developer's pen signing, then applause. The Pixabay recordings are to be
// chosen with Russell; until they are in the game, the arena crowd's roar stands in for the applause
// (as in 7.2.0), and with no pen the applause follows the words straight away.
export const LB_PEN = 'lb_pen';
export const LB_APPLAUSE = 'lb_applause';
export const APPLAUSE_STANDIN = 'ut_crowd_roar_1';
export const PEN_GAP = 0.4;          // seconds from the end of the words to the pen
export const APPLAUSE_GAP = 0.3;     // seconds from the end of the pen to the applause

export const LB_HOW = 'How it works. Every Chaos Mode score counts. Each week runs from Sunday to Saturday, Eastern time, '
  + 'and each player\'s best score of the week is on the board, under the friendly name the game gives your browser, such as Brave Otter 27: the same name as in the website\'s chat. '
  + 'After the week, the developer checks the best score and signs the result. The winner\'s reward is not only for Chaos Mode: it works in every mode, at the start of every run, for the whole of the next week, '
  + 'except in the Daily Challenge, events and Story Mode. The rewards take turns, week by week, and each reaches only the modes it names: the next three lines say which. '
  + 'Everyone hears the winner announced, once, the first time on the main menu after the result is signed. '
  + 'Each finished Chaos Mode run, Daily Challenge try and event run sends its score, how long it lasted and a random number that stands for your browser, and nothing else about you. '
  + 'To send nothing, turn Leaderboards off in Settings. Scores are kept for four weeks, or thirty days for the Daily Challenge and events. '
  + 'The Leaderboards page and the Privacy Policy on the website say more.';

// (8.9.6, Russell: "it's very vague") Exactly where each reward reaches, said after How it works.
export const LB_REWARD_LINES = [
  'Extra health weeks: 25 percent more health at the start in Tower Mode, World Survival Mode and Chaos Mode, and one extra life in Find the Voice, The Abyss, The Cursed Park, Wizard and Toy Memory. Other modes play as usual that week.',
  'Extra ammo weeks: 50 percent more ammo at the start in Battle Mode, Driving Mode, Island Mode, World Survival Mode and Chaos Mode, and 50 percent more lightning shots in The Cursed Park and Wizard. Other modes play as usual that week.',
  'Extra time weeks: 30 extra seconds on the starting clock in Standard Mode, Battle Mode, Driving Mode, Volcanic Caves, The Edge and Chaos Mode, and on the first clock of a run in Tower Mode (its first floor), Water Park (the one clock of your visit), The Abyss (its first case) and The Museum (its first museum). Other modes play as usual that week.',
];

export const mixin = {
  // ---------------------------------------------------------------- the setting
  _lbOn() { return lb.enabled(this.scores.settings); },
  _lbLabel() { return `Leaderboards: ${this._lbOn() ? 'On' : 'Off'}`; },
  _lbToggle() {
    this.scores.settings.leaderboards = !this._lbOn();
    this.scores.save();
    this._refreshMenu();
    this.tts.speak(this._lbOn()
      ? 'Leaderboards on. Your Chaos Mode, Daily Challenge and event scores are sent to the leaderboards. ' + this._lbLabel()
      : 'Leaderboards off. Nothing is sent, and your runs are not on the leaderboards. ' + this._lbLabel());
  },

  // ---------------------------------------------------------------- a run's ticket and score
  // Asked as a run begins: Chaos Mode (not a Daily Challenge's Chaos task), a Daily Challenge try,
  // an event run (not a Daily Challenge's mission).
  _lbRunStart(board, extra = {}) {
    if (board !== 'daily' && this.daily) return;
    let stat0 = null;
    try { stat0 = Number((this.scores.stats.time || {})[board === 'chaos' ? 'chaos' : 'event']) || 0; } catch (e) { stat0 = null; }
    const run = lb.startRun(board, extra, this.scores.settings);
    if (run) { run.stat0 = stat0; run.gameRun = this.runId; }
    this.lbRun = run;
  },

  // How long the run lasted, in whole seconds: the play time the game's stats counted for it (pauses
  // left out), or the time since it began where that cannot be read.
  _lbSeconds(run, key) {
    const wall = (Date.now() - run.t0) / 1000;
    let play = null;
    try { if (run.stat0 !== null) play = (Number((this.scores.stats.time || {})[key]) || 0) - run.stat0; } catch (e) { play = null; }
    // (When the game's own play time cannot be kept, storage blocked, it does not grow: the wall clock then.)
    const secs = play !== null && play >= 0 && play <= wall + 1 && !(this.scores && this.scores.readFailed) && !(play < 1 && wall > 5) ? play : wall;
    // (10.0.22, the bug hunt) Never more than has passed since the ticket came: on a slow connection the board's clock starts
    // when the request reaches it, and a run that seemed longer than that was refused.
    return Math.max(0, Math.round(run.t1 ? Math.min(secs, (Date.now() - run.t1) / 1000 + 4) : secs));
  },

  _lbTake(board) {
    const run = this.lbRun;
    if (!run || run.board !== board) return null;
    this.lbRun = null;
    return run;
  },

  // Chaos Mode's game over (chaos.js finish): its points, its length, the levels finished.
  _lbChaosEnd(points) {
    if (this.daily) return;
    const run = this._lbTake('chaos');
    if (!run) return;
    points = Math.max(0, Math.floor(Number(points) || 0));
    if (points <= 0) return;                 // (a run with no points has nothing to put on the board)
    const result = { points, seconds: this._lbSeconds(run, 'chaos'), levels: Math.max(0, Math.floor((Number(this.level) || 1) - 1)) };
    lb.finishRun(run, result, this.scores.settings).catch(() => {});
  },

  // A Daily Challenge try has ended (daily-run.js _dailyEnd): its medal (0 to 3), with what it took.
  _lbDailyEnd(ch, medal, d) {
    const run = this._lbTake('daily');
    if (!run || !(medal > 0)) return;        // (a failed try has no medal to put on the board)
    const lasting = !!(ch.survive || (ch.kind === 'mission' && !ch.finishing));
    const seconds = lasting ? Math.round(ch.survive ? ch.n * 60 : Number(ch.limit) || d.secs) : Math.round(d.secs);
    const result = { day: ch.day, medal: ['', 'bronze', 'silver', 'gold'][medal], seconds: Math.max(0, seconds), lives_lost: Math.max(0, Math.floor(d.mistakes || 0)), finished: !lasting };
    // (8.9.7, Russell: beasts brought down break ties on a Hunt day.)
    if (ch.mission === 'hunt') result.downs = Math.max(0, Math.floor(Number(d.downs) || 0));
    lb.finishRun(run, result, this.scores.settings).catch(() => {});
  },

  // An event run has ended (events/engine.js _eventFinish), its points counted. ev: the event that was
  // played ((8.9.4) given by the engine, which has let go of this.ev by now).
  _lbEventEnd(ev = this.ev) {
    if (this.daily) return;
    const run = this._lbTake('event');
    if (!run || !ev || ev.id !== run.extra.event) return;
    const points = Math.max(0, Math.floor(Number(this.evPoints) || 0));
    if (points <= 0) return;
    const medal = this._eventMedal ? this._eventMedal(ev, this.evPoints) : null;
    const result = { event: run.extra.event, points, medal: medal || null, seconds: this._lbSeconds(run, 'event') };
    lb.finishRun(run, result, this.scores.settings).catch(() => {});
  },

  // ---------------------------------------------------------------- the winner's reward
  // On the starting values of a run, only for last week's winner, in the week after, and never in a
  // Daily Challenge (everyone's try there starts the same). Health and ammo where a mode sets them;
  // lives and the clock through the Daily Challenge's own starting hooks (daily-run.js), once a run.
  _lbOk() { return !this.daily && lb.reward() !== null; },
  _lbHealth(hp) { if (!this._lbOk()) return hp; const v = lb.health(hp); if (v !== hp) this._lbGiven = this.runId; return v; },
  _lbLives(n) { return this._lbOk() ? lb.lives(n) : n; },
  _lbAmmo(n) { return this._lbOk() ? lb.ammo(n) : n; },
  _lbClockOnce() {
    if (!this._lbOk() || lb.reward() !== 'time' || this._lbGiven === this.runId) return 0;
    this._lbGiven = this.runId;
    return lb.REWARD_TIME;
  },
  _lbLifeOnce() {
    if (!this._lbOk() || lb.reward() !== 'health' || this._lbGiven === this.runId) return 0;
    this._lbGiven = this.runId;
    return lb.REWARD_LIVES;
  },

  // ---------------------------------------------------------------- the menu
  _lbOpen() {
    this.state = LB_STATE;
    this.lbIndex = 0;
    this.lbLines = ['Loading the scores.'];
    this.lbItems = [null];
    const gen = this.lbGen = (this.lbGen || 0) + 1;
    this.tts.speak('Weekly Leaderboard. Swipe up and down to hear them. Double tap to choose. Triple tap to go back. Loading the scores.');
    this._lbLoad().then(() => {
      if (this.lbGen !== gen || this.state !== LB_STATE) return;
      this.tts.speak(this.lbLines[0], { interrupt: false });
    });
  },

  async _lbLoad() {
    const week = lb.weekOf();
    const last = lb.addWeeks(week, -1);
    const lines = []; const items = [];
    const add = (text, item = null) => { lines.push(text); items.push(item); };
    const settings = this.scores.settings;
    const [now, r] = await Promise.all([
      lb.board('chaos', week, settings).catch(() => null),
      lb.loadResult().catch(() => null),
    ]);
    const place = (e, i, mine) => `${ORDINALS[i] || `Place ${e.place}`} place: ${e.name}, ${lb.pts(e.points || 0)}.${mine && mine.place === e.place ? ' That is you.' : ''}`;
    if (!lb.api()) add('The leaderboards are not switched on yet.');
    else if (now === null) add('The scores could not be loaded. Check your connection, and open this menu again.');
    else if (!now.entries.length) add(`This week, from ${lb.weekWords(week)}: no Chaos Mode scores yet.`);
    else {
      add(`This week, from ${lb.weekWords(week)}: ${now.players ? `${now.players} ${now.players === 1 ? 'player' : 'players'}` : 'only the developer has a score so far'}.`);
      now.entries.slice(0, TOP).forEach((e, i) => add(place(e, i, now.me)));
      if (now.me) add(`Your best this week: ${lb.pts(now.me.points || 0)}, place ${now.me.place} of ${now.count}.`);
      else add('You have no Chaos Mode score this week yet. Play Chaos Mode to be on the board.');
    }
    if (!this._lbOn()) add('Leaderboards are off in Settings, so your scores are not sent.');
    if (r) {
      add(this._lbResultLine(r));
      add('Replay the ceremony.', 'ceremony');
    } else if (lb.api()) {
      const prev = await lb.board('chaos', last, settings).catch(() => null);
      let line = `Last week's winner is not announced yet. ${lb.PENDING_WORDS}`;
      if (prev && prev.entries.length) line += ` Last week's final board: ${prev.entries.slice(0, 3).map((e, i) => `${ORDINALS[i].toLowerCase()}, ${e.name}, ${lb.pts(e.points || 0)}`).join('; ')}.`;
      else if (prev) line += ' Last week had no Chaos Mode scores.';
      add(line);
    }
    add(LB_HOW);
    for (const line of LB_REWARD_LINES) add(line);
    add('Back to the main menu.', 'back');
    this.lbLines = lines; this.lbItems = items;
    if (this.lbIndex >= lines.length) this.lbIndex = 0;
  },

  _lbResultLine(r) {
    if (!r.winner) return `Last week, from ${lb.dayWords(r.week)}, had no winner, so there is no reward this week.`;
    const yours = r.mine && lb.won();
    return `Last week's winner: ${r.winner.name}, with ${lb.pts(r.winner.points)}. Their reward this week: ${lb.REWARD_WORDS[r.reward]}.`
      + (yours ? ' That is you! Your reward is on in every run until Saturday at midnight, Eastern time.' : '');
  },

  _lbInput(g) {
    const n = this.lbLines.length;
    if (g === 'up' || g === 'down') {
      this.lbIndex = g === 'up' ? Math.max(0, this.lbIndex - 1) : Math.min(n - 1, this.lbIndex + 1);
      this.audio.play('menu_move');
      this.tts.speak(this.lbLines[this.lbIndex]);
    } else if (g === 'enter') {
      const item = this.lbItems[this.lbIndex];
      if (item === 'ceremony') { this.audio.play('menu_move'); this._lbCeremony(); }
      else if (item === 'back') this._lbClose();
      else this.tts.speak(this.lbLines[this.lbIndex]);
    } else if (g === 'back') this._lbClose();
  },

  _lbClose() {
    this.lbGen = (this.lbGen || 0) + 1;
    this._lbStopCeremony();
    this.audio.play('menu_move');
    this.menuIndex = Math.max(0, this._menuTop().indexOf('weekly'));
    this.menuGroup = null;
    this._toMenu();
  },

  // ---------------------------------------------------------------- the ceremony
  // Bella's words of 7.2.0, now naming the winner. (8.9.1, Russell: Bella says the ceremony, pieced
  // together from her recordings: each word of the friendly names (chat-worker/src/room.js), the
  // numbers, and the ceremony's own phrases; any line she cannot say is the device voice's.)
  _lbCeremonyWords(r) {
    if (!r.winner) {
      return 'A note from the developer: last week had no winner, so there is no reward this week. '
        + 'Play Chaos Mode this week for your chance to win.';
    }
    const reward = lb.REWARD_WORDS[r.reward];
    if (r.mine && lb.won()) {
      return `Congratulations! You are last week's winner, ${r.winner.name}, with ${lb.pts(r.winner.points)}. `
        + `Your reward, in every run all this week: ${reward}. The developer signs your win.`;
    }
    return `Last week's winner, ${r.winner.name}, scored ${lb.pts(r.winner.points)}. Their reward, all this week: ${reward}. The developer signs the win.`;
  },

  // done(): called once the ceremony has played to its end (not if it is stopped or cut off).
  _lbCeremony(auto = false, done = null) {
    const r = lb.result();
    if (!r) return false;
    this._lbStopCeremony();
    const cer = this.lbCer = { voices: [], timers: [], played: [] };
    const finish = () => { if (this.lbCer !== cer) return; this.lbCer = null; if (done) { try { done(); } catch (e) { /* nothing more */ } } };
    const later = (secs, fn) => cer.timers.push(setTimeout(() => { if (this.lbCer === cer && (this.state === 'menu' || this.state === LB_STATE)) fn(); }, secs * 1000));     // (only while on the menus: never into a run)
    const length = (name) => (this.audio.lasts && this.audio.lasts(name)) || 2.0;
    const sound = (name, volume) => {
      if (!this.audio.has(name)) return;
      cer.played.push(name);
      cer.voices.push(this.audio.play(name, { volume }));
    };
    const applause = () => {
      const name = this.audio.has(LB_APPLAUSE) ? LB_APPLAUSE : APPLAUSE_STANDIN;
      sound(name, 0.9);
      later(length(name), finish);
    };
    // With no winner, the developer's note is signed with the pen, without applause.
    const pen = () => {
      if (!this.audio.has(LB_PEN)) { if (r.winner) applause(); else finish(); return; }
      sound(LB_PEN, 1.0);
      if (r.winner) later(length(LB_PEN) + APPLAUSE_GAP, applause);
      else later(length(LB_PEN), finish);
    };
    for (const n of [LB_PEN, LB_APPLAUSE, APPLAUSE_STANDIN]) if (this.audio.has(n) && this.audio.prepare) this.audio.prepare(n);
    this.tts.speak(this._lbCeremonyWords(r), { interrupt: !auto, bella: true, after: () => { if (this.lbCer === cer) later(PEN_GAP, pen); } });
    return true;
  },

  _lbStopCeremony() {
    const cer = this.lbCer;
    this.lbCer = null;
    if (!cer) return;
    for (const t of cer.timers) clearTimeout(t);
    for (const v of cer.voices) { try { if (v) v.fadeout(300); } catch (e) { /* gone */ } }
  },

  // Everyone hears the ceremony by itself once a week, the first time on the main menu after the
  // result is signed.
  // (8.9.2) On a return to the main menu, a result not signed when it was last looked for is looked
  // for again, at most every five minutes, so a player who keeps the game open on Sunday still hears
  // the ceremony once the developer signs.
  _lbMaybeCeremony(done = null) {
    if (this.state !== 'menu') return false;
    if (!lb.ceremonyDue()) {
      // (8.9.3) ...and so is a result read for a week that is no longer last week: a game left open
      // over Saturday midnight looks for the new week's result (it never did, until the page was opened
      // again, so its player heard no ceremony and a winner had no reward).
      if ((lb.pendingNow() || lb.stale()) && Date.now() - lbLooked > RECHECK_MS) {
        lbLooked = Date.now();
        lb.loadResult().then(() => { if (lb.ceremonyDue() && this.state === 'menu' && !this.lbCer) this._lbMaybeCeremony(); }).catch(() => {});
      }
      return false;
    }
    lb.ceremonySeen();
    return this._lbCeremony(true, done);
  },
};

const RECHECK_MS = 5 * 60 * 1000;
let lbLooked = 0;
let early = null;
// (8.9.2) Last week's result is looked for as soon as the game is made, while its sounds load, so it
// is known by the time the player is welcomed.
export function prefetchResult() {
  if (!early) { lbLooked = Date.now(); early = lb.loadResult().catch(() => null).finally(() => { earlyKnown = true; }); }
  return early;
}
let earlyKnown = false;

// (8.9.2, Russell) The welcome. When this week's ceremony is due and last week's result is already
// known (it is looked for while the sounds load): "Welcome to Endless Labyrinth.", the ceremony straight
// away, then the rest of the welcome and the menu. Otherwise the welcome is said whole, as before, and
// the ceremony, if it turns out to be due, follows it.
// (8.9.3) rest: a function giving the rest of the welcome as it stands when it is said. It is said only
// if the player has done nothing meanwhile: a swipe during the pen or the applause has already named
// the menu's option, and the rest of the welcome, coming after it, ended by naming the option the menu
// stood on before the swipe.
export function welcomeWithCeremony(game, first, rest) {
  prefetchResult();
  const words = typeof rest === 'function' ? rest : () => rest;
  if (earlyKnown && lb.ceremonyDue()) {
    game.tts.speak(first, { after: () => {
      const gen = game.tts.gen;
      const goOn = () => { if (game.state === 'menu' && game.tts.gen === gen) game.tts.speak(words(), { interrupt: false }); };
      if (!(game.state === 'menu' && game._lbMaybeCeremony(goOn))) goOn();
    } });
    return;
  }
  game.tts.speak(first + ' ' + words());
  startLeaderboard(game);
}

// Started once the game is on the main menu: last week's result is read, and the ceremony plays if
// it is due.
export function startLeaderboard(game) {
  return prefetchResult().then(() => { game._lbMaybeCeremony(); }).catch(() => {});
}
