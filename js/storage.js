// High scores and settings, kept on this phone in the browser's storage.
//
// Nothing is sent anywhere. The save format carries a version number from the
// first release on, so later updates (new modes, events) add to it and never
// lose what is already there. On an iPhone or iPad, Safari deletes a website's
// saved data after seven days of using Safari without visiting it; a game added
// to the Home Screen is not affected, which is why the game asks for that.

export const KEY = 'endless-labyrinth-web';
// Format 2 (web 1.1.0) adds stats: seconds played and runs started, per mode. A
// format 1 save is read as it is; its stats start at nothing.
export const FORMAT = 2;
const DEFAULT_SCORES = { standard: 0, battle: 0 };
// Web 6.3.5 (Russell, 21 November 2026: "have every single score on the website reset
// back to 0 for all players, since there has been so much refinement"; "Not events").
// Every mode's high score board saved before this moment is set back to 0 the first
// time the game or the site is opened on 6.3.5, on every device, once. Event High
// Scores are kept elsewhere and are not touched; nor are play time and runs (stats).
export const SCORES_RESET_AT = Date.UTC(2026, 10, 21, 19, 0, 0);   // 21 November 2026, 2 PM Eastern
// Web 8.1.0 (Russell, 26 November 2026: "everything of the abyss will be reset for scores and
// backups will not be able to bring them back"; "Reset those too" for its stats). A reset of
// one board at a time: each board named here, with its high score AND its Game Stats (play
// time and runs), is set back to 0 in a save that does not carry this mark for it, once, on
// every device. A save, another tab's save or a backup made before the mark cannot bring them
// back; one made after it can. Every other board, its stats, and the Event High Scores are
// not touched. (A board's key is also its key in the stats.)
// (8.1.3, Russell, 26 November 2026: The Abyss reset again, as replaced creatures were heard
// waking after nearly every case; not The Edge. The mark moved from 4 PM to 6 PM Eastern, so
// every save and backup from before 8.1.3 counts as from before the reset.)
// (8.1.4, Russell, 26 November 2026: The Abyss and The Edge both reset, after the fixes and
// changes of 8.1.4; the marks moved to 8 PM Eastern.)
// (8.2.10, Russell, 27 November 2026: Volcanic Caves' board reset for every player, as the time
// credits are gone and its runs are much shorter now; its mark is 2:30 PM Eastern.)
// (8.2.12, Russell, 28 November 2026: Volcanic Caves' board reset again for every player, as the
// car's top speed is 1.7 times what it was, so its runs go deeper; its mark is 1 PM Eastern.)
// (8.2.13, Russell, 28 November 2026: The Abyss's board reset again, as a glass case now gives 7
// seconds at first, not 5; its mark is 7 PM Eastern. The Edge's is left as it was.)
// (8.2.14, the same evening: and again, with the creatures made more dangerous and a case giving
// 10 seconds; its mark is 8 PM Eastern. The Edge's is still as it was.)
// (8.2.16, Russell, 28 November 2026: "for Web players chaos scores, and standard mode scores must
// be reset", as Standard's labyrinths and Chaos's are laid out anew and take longer to cross.
// Their marks are midnight Eastern, 29 November 2026. He asked for the scores: these two boards'
// play time and runs on the Game Stats page are kept, BOARD_RESETS_SCORE_ONLY, as the reset of
// every board in 6.3.5 kept them.)
// (8.2.21, Russell, 29 November 2026: Tower Mode's board reset for every player, as every floor
// now has a clock and a climb no longer goes on for as long as its player can bear: he had reached
// floor 40, which "should not happen". Its mark is 6 PM Eastern. The score only, as he was asked
// and chose: its play time and runs are kept.)
// (8.4.5, Russell, 6 December 2026: "Reset the scores for Water Park", now that every attraction gives
// one token. Its board, park_attractions, is cleared for every player; its mark is 5 AM Eastern. The
// score only: its play time and runs, under 'park', are kept.)
// (8.4.30, Russell, 6 December 2026: "reset the battle scores for the wizard mode", now that Wizard needs
// half again more hits, keeps a steady beat and gives more ammo. Its board, wizard, is cleared for every
// player; its mark is 7:45 PM Eastern. The score only: its play time and runs are kept.)
// (8.4.34, Russell, 6 December 2026: Ultimate Mode's runs are shorter, its worlds a minute and a half to
// three and its danger building twice as fast, so its board, ultimate, is cleared for every player; its
// mark is 9 PM Eastern. The score only: its play time and runs are kept.)
// (8.4.35, Russell, 6 December 2026: a run of Ultimate Mode now ends after ten minutes at most, so the
// longer runs' scores are cleared again; its mark is 11:30 PM Eastern. The score only, as before.)
// (8.4.36, Russell, 7 December 2026: The Abyss starts with ten creatures, one more every five cases, up
// to twenty, in Chaos's Abyss stages too: The Abyss's board (with its stats, as at every Abyss reset) and
// Chaos's board (the score only) are cleared; their marks are midnight Eastern.)
// (8.5.8, Russell, 8 December 2026: The Abyss is fairer late in a run, with more extra lives, lightning cover growing to
// ten seconds and only the nearest three creatures charging at a smash, after a roar; in Chaos's Abyss levels too. The
// Abyss's board (with its stats, as at every Abyss reset) and Chaos's board (the score only) are cleared again; their
// marks are 12:20 AM Eastern, 8 December.)
// (8.5.9, Russell, 8 December 2026: The Abyss's clock is fifteen seconds to each case, set back by every case, after a
// run of 86 cases ended only on a clock that had banked time. Its board, with its stats, is cleared again; its mark is
// 12:55 AM Eastern, 8 December. Chaos's is not touched: its Abyss levels keep the chaos clock.)
// (8.5.11, Russell, the same night: the cases stay close all run; the board, with its stats, is cleared once more,
// mark 1:10 AM Eastern.)
// (8.5.12, the same night: the lightning's cover back to five seconds, in The Abyss and Chaos's Abyss levels; The
// Abyss's board with its stats and Chaos's board, score only, cleared once more, marks 1:15 AM Eastern.)
// (8.5.13, the same night: in Chaos a kill puts time on the clock and a museum sixty seconds; Chaos's board, score
// only, cleared once more, mark 1:25 AM Eastern.)
// (8.9.11, Russell, 9 December 2026: "reset the scores for Wizard, Ultimate and Cursed Park", now that the
// wizard stays when hit early in his chant, a first hit at the height counts as three, and Ultimate's final
// round needs 100 hits. Their boards, wizard, ultimate and cursed, are cleared for every player; their marks are
// 1:45 PM Eastern. The score only: their play time and runs are kept.)
// (9.0.0, Russell, 9 December 2026: every other mode is a kind of area in Ultimate Mode, whose runs last fifteen
// minutes, and a Chaos world level is a small world of any kinds with no multiplier; both are scored differently, so
// their boards, ultimate and chaos, are cleared for every player; their marks are 7:45 PM Eastern. The score only:
// their play time and runs are kept.)
// (9.0.9, Russell, 10 December 2026: in Volcanic Caves, Chaos's caves and Ultimate's cave areas the car now turns
// toward the hole once you face within 15 degrees of it, so "reset all the scores pertaining to those".) The boards
// volcanic, chaos and ultimate are cleared for every player; their marks are 3:45 PM Eastern. Volcanic Caves with
// its play time and runs, as at its earlier resets; Chaos and Ultimate the score only.
// (9.1.4, Russell, 14 December 2026: up to thirty creatures in The Abyss, and its clock, creatures and lightning wait
// while the report is read, so "that will need to be reset again, the Abyss scores".) The Abyss's board, with its
// stats as at every Abyss reset, is cleared for every player; its mark is 11:00 AM Eastern, 14 December. The Edge
// and Chaos are not touched.
// (9.1.4, Russell, the same day: The Cursed Park's rides, bucket and waves now grow to level 10, not 8; asked, he chose
// to reset its board too. Its board, cursed, is cleared for every player, score only; its mark is the same moment.)
// (9.1.25, Russell, 17 December 2026: no bomb within fifteen units of a cave's hole, in Volcanic Caves, Chaos's caves,
// Ultimate's caves and Chaos's worlds; "reset the scores for all of those things".) The boards volcanic, chaos and
// ultimate are cleared again for every player, at the moment of the release: Volcanic Caves with its play time and
// runs, as at its earlier resets; Chaos and Ultimate the score only. (9.0.9's marks were 3:45 PM Eastern, 10 December.)
const CAVES_RESET = Date.UTC(2026, 11, 17, 14, 7, 0);
// (9.1.27, Russell, 19 December 2026: two lives back for beating the wizard, who now grows without end; asked, he chose
// "Reset them".) The Cursed Park's board is cleared again for every player, score only, at the moment of the release.
// (10.0.9, Russell, 22 December 2026: "we're gonna reset the cursed park scores anyway": no breaks, fewer rides at once, a victory
// ride for the free park, rarer lives.) Cleared again for every player, score only.
// (11.9.0, Russell, 2 January 2027: "reset the cursed park scores, obviously, since this is a whole game rebalance": a health
// bar in place of its lives.) Again, score only, 12:50 AM Eastern.
const CURSED_RESET = Date.UTC(2027, 0, 2, 5, 50, 0);
// (9.1.31, Russell, 20 December 2026: the creature stops a second after you leave the glass, not three, with no five-second
// least.) Find the Voice's board is cleared for every player, score only. Chaos's is kept: asked, he chose "Find the Voice only".
const FINDVOICE_RESET = Date.UTC(2026, 11, 20, 11, 10, 0);
// (9.1.32, Russell, 20 December 2026) Chaos, as it gives far more time and points and grows harder with the time played, and
// Water Park, as one five-minute clock now runs for the whole visit: both boards are cleared for every player, score only.
const REWARDS_RESET = Date.UTC(2026, 11, 20, 12, 27, 0);
// (9.1.34, Russell, the same day: smaller time rewards in Chaos, after its clock climbed past eight minutes.) Chaos alone, score only.
// (9.1.47, Russell, 22 December 2026: Chaos's levels brought in line with the modes; "reset the scores for chaos mode".) Again, score only.
// (10.0.0, Russell, the same day: Chaos earns time only by time credits; asked, he chose "Reset them".) Again, score only.
// (10.0.15, Russell, 23 December 2026: smaller credits, and the clock runs on at an open exit; asked, he chose "Reset them".) Again, score only.
// (10.0.17, Russell, the same evening: credits of 40 to 60 seconds in one level of three; asked, he chose "Reset both", Chaos and World Survival.) Again, score only.
// (10.0.18, Russell, the same evening: credits of 60 to 80 seconds; asked, he chose "Reset them", Chaos alone.) Again, score only.
// (10.1.0, Russell, 24 December 2026: worlds of thirty seconds to a minute, credits of time or health in them; asked, he chose
// "World Survival and Chaos, and this week's board".) Again, score only, World Survival's below too.
const CHAOS_RESET = Date.UTC(2026, 11, 24, 19, 25, 0);
// (10.0.15, Russell, the same day: World Survival's credits are health, not points, and its potions are gone; "we'll have to reset the scores". Tower Mode's too: its potion is a health credit now, and asked, he chose "Reset them".) Score only.
const TOWER_RESET = Date.UTC(2026, 11, 23, 21, 21, 0);
// (10.0.19, Russell, the same evening: twice as hard; asked, he chose "Reset them".) World Survival alone, score only.
// (11.2.0, Russell, 24 December 2026: much harder, and to the very end; asked, he chose "Yes, reset them".) Again, score only.
// (11.5.1, Russell, 29 December 2026: "reset the scores I think in this case for world survival": a hit costs half as much.) Again, score only.
const WORLDS_RESET = Date.UTC(2026, 11, 29, 10, 40, 0);
// (9.1.35, Russell, the same day: no breaks in Wizard any more.) Wizard's board, score only.
const WIZARD_RESET = Date.UTC(2026, 11, 20, 15, 8, 0);
export const BOARD_RESETS = { abyss: Date.UTC(2026, 11, 14, 16, 0, 0), edge: Date.UTC(2026, 10, 27, 1, 0, 0), volcanic: CAVES_RESET,
  standard: Date.UTC(2026, 10, 29, 5, 0, 0), chaos: CHAOS_RESET, tower: TOWER_RESET,
  park_attractions: REWARDS_RESET, wizard: WIZARD_RESET,
  ultimate: WORLDS_RESET, museum: Date.UTC(2026, 11, 7, 9, 10, 0),
  cursed: CURSED_RESET, findvoice: FINDVOICE_RESET };   // (8.4.48, Russell: "we need to reset the score" for The Cursed Park, with more rides at once without end, the wizard twice as strong and feat lives at most every two levels; score only, 9:45 AM Eastern 7 December)   // (8.4.44, Russell: a much tighter clock in every museum; reset again, score only, 4:10 AM Eastern 7 December; 8.4.43: 3:45 AM)
  //   // (8.4.41, Russell: three times harder by ten minutes, tougher throwers; reset again, score only, 2:30 AM Eastern 7 December; 8.4.40: 2 AM)   // edge: 26 November 2026, 8 PM Eastern
export const BOARD_RESETS_SCORE_ONLY = new Set(['standard', 'chaos', 'tower', 'park_attractions', 'wizard', 'ultimate', 'museum', 'cursed', 'findvoice']);

// The boards that a save's own marks say are from before their reset.
export function staleBoards(data) {
  const marks = data && typeof data === 'object' && data.boardResets && typeof data.boardResets === 'object' ? data.boardResets : {};
  return Object.keys(BOARD_RESETS).filter((k) => !((Number(marks[k]) || 0) >= BOARD_RESETS[k]));
}

// Those boards set back to 0 in a set of scores and stats (changed in place).
// (8.2.16: a board in BOARD_RESETS_SCORE_ONLY keeps its stats.)
export function clearBoards(scores, stats, keys) {
  for (const k of keys) {
    if (scores && k in scores) scores[k] = 0;
    if (stats && !BOARD_RESETS_SCORE_ONLY.has(k)) { if (stats.time) stats.time[k] = 0; if (stats.runs) stats.runs[k] = 0; }
  }
}

// The marks to save: the newer of each.
export function newerMarks(...sets) {
  const out = { ...BOARD_RESETS };
  for (const m of sets) {
    if (!m || typeof m !== 'object') continue;
    for (const [k, v] of Object.entries(m)) if (typeof v === 'number' && isFinite(v) && v > (out[k] || 0)) out[k] = v;
  }
  return out;
}
// The modes stats are kept for, by the key the Game Stats page shows them under.
// (8.2.0: Toy Memory, Battle's sub mode, right after Battle.)
export const STAT_MODES = ['standard', 'battle', 'toymemory', 'wizard', 'drive', 'volcanic', 'tower', 'island', 'chaos', 'findvoice', 'abyss', 'edge', 'park', 'monastery', 'cursed', 'museum', 'ship', 'ultimate', 'event'];
const STATS_FLUSH_SECONDS = 15;   // play time is written this often, and at the end of a run

export function emptyStats() {
  const time = {}; const runs = {};
  for (const k of STAT_MODES) { time[k] = 0; runs[k] = 0; }
  return { time, runs };
}

// Stats read from a save of any format: numbers only, never below zero.
export function readStats(data) {
  const out = emptyStats();
  const given = data && typeof data === 'object' && data.stats && typeof data.stats === 'object' ? data.stats : {};
  for (const part of ['time', 'runs']) {
    for (const [k, v] of Object.entries(given[part] || {})) {
      if (typeof v === 'number' && isFinite(v) && v > 0) out[part][k] = part === 'runs' ? Math.floor(v) : v;
    }
  }
  return out;
}

// Two sets of stats as one: the larger total of each, so that two copies of the
// game, or a backup and the phone it is restored on, never count a run twice.
export function mergeStats(a, b) {
  const out = emptyStats();
  for (const part of ['time', 'runs']) {
    for (const k of new Set([...Object.keys(a[part] || {}), ...Object.keys(b[part] || {})])) {
      out[part][k] = Math.max(Number((a[part] || {})[k]) || 0, Number((b[part] || {})[k]) || 0);
    }
  }
  return out;
}

export class Store {
  constructor() {
    this.scores = { ...DEFAULT_SCORES };
    this.settings = { speechRate: 3, practiced: false, homeTipSaid: false, turnTold: false };   // (turnTold, web 4.0.0: World Survival Mode has said once that the world now turns with you)
    this.readFailed = false;   // the save is there but could not be read: never overwrite it
    this.resetAt = SCORES_RESET_AT;   // when the boards were last reset, in any copy of the game (6.3.5: a new save starts after the site-wide reset)
    this.boardResets = { ...BOARD_RESETS };   // (8.1.0) a board reset of its own, per board: a new save starts after it
    this.stats = emptyStats();  // seconds played and runs started, per mode (web 1.1.0)
    this._statsUnsaved = 0;     // seconds of play not yet written
    this.load();
    // The game can be open twice in the same browser (two tabs): what one saves,
    // the other takes in, so neither erases the other's records. (On an iPhone or
    // iPad a Home Screen copy has storage of its own, separate from Safari's.)
    try { window.addEventListener('storage', (e) => { if (e.key === KEY) this._merge(); }); } catch (e) { /* none */ }
  }

  _read() {
    const raw = window.localStorage.getItem(KEY);   // throws when storage is blocked
    if (!raw) return null;
    try {
      const data = JSON.parse(raw);
      return data && typeof data === 'object' ? data : null;
    } catch (e) { return null; }   // unreadable: start fresh, and the next save replaces it
  }

  load() {
    let data = null;
    try { data = this._read(); } catch (e) { this.readFailed = true; return; }
    if (!data) return;
    for (const [k, v] of Object.entries(data.scores || {})) {
      if (typeof v === 'number' && isFinite(v)) this.scores[k] = Math.max(0, Math.floor(v));
    }
    Object.assign(this.settings, data.settings || {});
    this.resetAt = Number(data.resetAt) || 0;
    this.stats = readStats(data);
    this._seen = { ...this.settings };
    let write = false;
    // (6.3.5) The boards from before the site-wide reset go back to 0, once.
    if (this.resetAt < SCORES_RESET_AT) {
      for (const k of Object.keys(this.scores)) this.scores[k] = 0;
      this.resetAt = SCORES_RESET_AT;
      write = true;
    }
    // (8.1.0) A board reset of its own (The Abyss): its score and its stats go back to 0, once.
    const stale = staleBoards(data);
    if (stale.length) { clearBoards(this.scores, this.stats, stale); write = true; }
    this.boardResets = newerMarks(data.boardResets);
    if (write) this._write();
  }

  // What another copy of the game has saved since: the higher score on every
  // board, unless that copy has reset the boards since this one last looked.
  _merge() {
    if (this.readFailed) return;
    let data = null;
    try { data = this._read(); } catch (e) { return; }
    if (!data) return;
    const theirReset = Number(data.resetAt) || 0;
    if (theirReset > this.resetAt) {
      for (const k of Object.keys(this.scores)) this.scores[k] = 0;
      this.resetAt = theirReset;
    }
    // (8.1.0) A board the other copy has from before its reset (an older copy of the game
    // still open) brings nothing back; one it has reset since this copy looked is reset here too.
    const stale = new Set(staleBoards(data));
    const theirMarks = (data.boardResets && typeof data.boardResets === 'object') ? data.boardResets : {};
    for (const [k, v] of Object.entries(theirMarks)) {
      if (typeof v === 'number' && v > (this.boardResets[k] || 0)) clearBoards(this.scores, this.stats, [k]);
    }
    this.boardResets = newerMarks(this.boardResets, theirMarks);
    for (const [k, v] of Object.entries(data.scores || {})) {
      if (stale.has(k)) continue;
      if (typeof v === 'number' && isFinite(v)) this.scores[k] = Math.max(this.scores[k] || 0, Math.floor(v));
    }
    const theirs = readStats(data);
    clearBoards(null, theirs, [...stale]);
    this.stats = mergeStats(this.stats, theirs);
    // A setting the other copy changed, and this one has not, is taken in too.
    const seen = this._seen || {};
    for (const [k, v] of Object.entries(data.settings || {})) {
      if (this.settings[k] === seen[k]) this.settings[k] = v;
    }
    this._seen = { ...this.settings };
  }

  // Take in what another copy of the game has saved (before a score is compared).
  refresh() { this._merge(); }

  save() {
    if (this.readFailed) return false;
    this._merge();
    return this._write();
  }

  _write() {
    try {
      window.localStorage.setItem(KEY, JSON.stringify({ format: FORMAT, scores: this.scores, settings: this.settings, resetAt: this.resetAt, boardResets: this.boardResets, stats: this.stats }));
      this._seen = { ...this.settings };
      this._statsUnsaved = 0;
      // Ask the browser to keep this data even when the phone is short of space.
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      return true;
    } catch (e) {
      return false;
    }
  }

  update(mode, score) {
    if (this.readFailed) return false;   // the real boards are unknown this session: nothing is claimed
    this._merge();
    if (score > (this.scores[mode] || 0)) {
      this.scores[mode] = score;
      this._write();
      return true;
    }
    return false;
  }

  // (8.4.35) A run that saved its score as it went (game.js _liveScoreTick) and was then quit:
  // its board goes back to what it was before the run.
  putBack(mode, score) {
    if (this.readFailed) return;
    this._merge();
    this.scores[mode] = Math.max(0, Math.floor(score) || 0);
    this._write();
  }

  // A run has started in a mode (web 1.1.0). Counted when it starts: a run that
  // is quit was still played.
  runStarted(mode) {
    if (this.readFailed || !mode) return;
    this._merge();
    this.stats.runs[mode] = Math.floor(this.stats.runs[mode] || 0) + 1;
    this._write();
  }

  // Seconds of play in a mode: inside a run, not paused. Written every
  // STATS_FLUSH_SECONDS, and by flushStats() at the end of a run.
  addPlayTime(mode, seconds) {
    if (this.readFailed || !mode || !(seconds > 0)) return;
    this.stats.time[mode] = (this.stats.time[mode] || 0) + seconds;
    this._statsUnsaved += seconds;
    if (this._statsUnsaved >= STATS_FLUSH_SECONDS) this.flushStats();
  }

  flushStats() {
    if (this.readFailed || !(this._statsUnsaved > 0)) return;
    this._merge();
    this._write();
  }

  reset() {
    if (this.readFailed) return;
    this._merge();
    for (const k of Object.keys(this.scores)) this.scores[k] = 0;
    this.resetAt = Date.now();
    this._write();
  }

  // Said once on the main menu (the desktop's take_warning).
  takeWarning() {
    if (this.readFailed && !this.readFailedSaid) {
      this.readFailedSaid = true;
      return 'Your high score file could not be read just now, so this time the game will not save mode high scores, '
        + 'to keep your saved ones safe. Restart the game to try again.';
    }
    return null;
  }
}
