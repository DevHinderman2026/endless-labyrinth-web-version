// The event mode itself (the desktop's EventModeMixin in event_engine.py): the
// Events menu, Event High Scores, and a run of an event in its event room, using the
// game's own sound, movement, pause and help. Names follow the desktop in camelCase
// (start_event is startEvent, self.ev_items is this.evItems) so the two can be read
// side by side. Inside these methods `this` is the game.

import { livesLeft } from '../../left.js';
import { clockCalls, timeLeftLine } from '../../clock.js';     // (10.0.12) one voice for every clock
import { EventFeed, EventScores, EVENT_START_CHECK, localTestId } from './feed.js';
import { saysLives, status as eventStatus, describeDuration, hasClock, ITEMS_NEEDED, canEndWithoutClock, TOTAL_UNUSED,
  soundFiles, pyRound, BEHAVIORS_3, MISSIONS_3, kinds } from './schema.js';
import { aliasRecording, addMade, fromBuffer, ringPeriodCopy, warpCopy, padded, ensureCopies } from './sounds.js';
// 6.0.0: the one mono copy every placed sound uses (audio.js); events no longer keep their
// own averaged copy, so a recording is folded the same way here as everywhere else.
import { monoCopy, centred, ownMoment } from '../../audio.js';
import { uniform, randint, randrange, choice, sample, choices, random, shuffle } from './py.js';

import { gestureWords } from './wording.js';
import { clockLine } from './clock.js';
import { X_OWN } from './more.js';
import { CREDIT_BEACONS, creditBeacon } from '../chaos-credits.js';     // (9.1.50; the pickup is one coin for each rank, as in every mode)
import { wrapAngle, forwardOf } from '../../turning.js';
import { missionTurns } from '../../daily.js';
export { gestureWords };

// Web 9.1.0 (Russell, 11 December 2026: "it's time for the event system to have the same turning
// dynamics as all the other modes ... that make Call of Fate easier since you'd be able to actually
// turn and listen for the bell"). On the website an event turns with you, as the walking modes have
// since 5.0.0 (js/turning.js): a flick left or right is a quick turn of 30 degrees, a slide or a held
// arrow turns for as long as it is held, and every sound swings round with you. The Windows game and
// the event files are unchanged: there north stays ahead. His choices:
//   - A step goes to the next square nearest the way you face, diagonals included (within 22.5
//     degrees), so everything built on squares (walls, crates, traps, mines, stepping stones, every
//     item in its square) works as before and nothing can be stepped past.
//   - Any step collects, forward, back or to the side (until now only Up or Down did).
//   - A sidestep keeps the old step to the side: a two-finger swipe left or right, or Shift with the
//     left or right arrow on a computer. It goes to the square nearest your side.
//   - An event with a clock has 15 percent more time (turning takes time), as the walking modes got;
//     not Survive, where lasting the clock is the challenge itself.
//   - The laser takes what is centred straight ahead or straight behind you, as in Battle Mode.
// Reflex and Dance keep the old controls (the swipes are answers there, not steps), and a Daily
// Challenge mission turns from the challenge of 12 December 2026 (daily.js MISSION_TURN_DAY), so a
// day already being played stays fair.
export const EVENT_FIXED_MISSIONS = ['reflex', 'dance'];
// (9.1.5, Russell, 14 December 2026: "I don't think the 15% adjustment is a good idea ... that would disturb
// the balance".) From 9.1.0 to 9.1.4 an event that turns began with 15 percent more time than its file's clock.
// That is gone: an event's clock is the clock written in its file, on the website, in the Windows game that
// turns and in the one that does not, so its description is right everywhere and its medals, which are set in
// points, are as hard as they were made. An event that feels tight with turning gets a longer clock of its own
// in the Event Maker. (The number stays, at 1, for the code and tests that read it.)
export const EVENT_TURN_TIME = 1.0;
const NEAR8_DIRS = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];   // north, then clockwise
// The square next to yours nearest a facing: [east, south], each -1, 0 or 1.
export function near8(angle) { return NEAR8_DIRS[Math.round(wrapAngle(angle) / (Math.PI / 4)) % 8]; }

export const S_EVENT = 'event';

export const S_EVENTS_MENU = 'events_menu';
export const S_EVENT_SCORES = 'event_scores';
const S_MENU = 'menu';
const S_GAME_OVER = 'game_over';

const EVENT_REACH = 3.0;              // one step: the size of the square a thing sits in
// Missions that never use the ordinary items: none are laid out when the run starts.
const NO_ORDINARY_ITEMS = ['memory', 'pairs', 'detector', 'dodge', 'hold', 'bomb', 'reflex', 'chairs', 'keys', 'rhythm', 'lamps', 'whack', 'silent', 'storm', ...X_OWN];
// Walking into things, in events only: a thing is reached only on an Up or Down step
// that lands the player in its square.
export const EVENT_SQUARE_HALF = 1.5;
// (9.1.7; Russell, 14 December 2026: "the turning is very finicky. It's hard to pick up items or ring a
// bell.") Where an event turns, a thing sits anywhere in the room but was reached only in its own square,
// and a step goes to the square nearest the way you face: so a bell in the square beside you, near that
// square's corner, was stepped past by the very step taken straight at it, and then lay behind you; turn,
// step, and you were back where you began. A player who faces the bell and steps forward, again and again,
// never reached one bell in ten that way (one in four with quick turns alone; 20,000 bells each). Now a
// forward step taken at a thing reaches it when it ends within EVENT_NEAR of it (less than one step), if
// the thing lay within EVENT_NEAR_CONE of the way you faced as the step began. With that the same player
// reaches every bell, and no sooner than the fewest steps allow by more than a fraction of a step.
// His choice: only for what is walked at; a danger keeps its exact square (evSteppedOnto's `exact`: a
// false bell, the exit of the dead), and so does anything you merely pass, a step back or a sidestep.
export const EVENT_NEAR = 2.5;
export const EVENT_NEAR_CONE = Math.PI / 4;
// (10.0.3) A forward step taken at a thing reaches it if it passes this near it: see evWalkedUpTo.
export const EVENT_PASS_NEAR = 3.5;
const EVENT_CREDIT_GAIN = 0.7;        // credits a little quieter than the items, like battle mode
const EVENT_ITEM_SPACING = 8.0;       // items and credits never appear closer than this to each other
// How much louder the echo is in each event room than the game's usual slight echo.
export const EVENT_ROOM_GAIN = { cathedral: 2.2, hall: 1.5 };
const EVENT_AMBIENCE_SOUND = { cathedral: 'event_amb_cathedral', night: 'event_amb_night' };
const CREDIT_TIERS = 6;
const BATTLE_AIM_PAN = 0.72;

const EVENT_STEP = 3.0;
const DECOY_GAPS = [0.9, 2.2];        // silence after each ring: two rhythms per bell, so they never ring in step
const DECOY_START_SPREAD = 2.5;       // the bells of a new level start ringing within this many seconds
const DECOY_EXIT_GAP = 15.0;          // the exit appears at least this far from you
const DECOY_DARK_GUARD = 6.0;         // the exit of the dead opens this far in front of the way out (2 steps)
// (11.7.0, Russell, 29 December 2026: "there are certain cases where the false [bells] can be so close to the original one that the player
// can never actually tell what the note is") Bells of one length keep step for as long as they ring: a false one that happened to start
// with the real one struck with it every time. Now each starts at a moment of its own, this far from the real one's strike or more (a
// quarter of a short bell's length); and the real one is never laid closer to a false one than four steps, as far as
// the room allows: his standing rule for every Real and False event, with no setting ("four steps minimum").
const DECOY_STRIKE_APART = 0.25;
const DECOY_FAKE_APART = 12.0;        // four steps
const DECOY_RING_PAUSE = 1.5;         // after a ring, the real bell is quiet this long before ringing from its new place
// (Russell, 28 December 2026: "remove the bell laughing ... you just hear the chord and then the bell appears somewhere
// else like before".) From 9.1.2 to 11.3.0 a rung real bell flew to its new place: a laugh crossed the room for a second
// and a half and it landed with a thump, and only then did the pause above begin or the way out open. Now, as before
// 9.1.2, it is at its new place at once, silent for the pause, and the way out opens the moment the last ring is rung.
// Web 6.1.0 (Russell): a level's "Ring N times" is said this long before the climb up to
// it ends (it was said as the climb began), and the level begins as the climb ends.
const CLIMB_SAY_BEFORE = 0.5;
const ZONE_LEVEL = 0.75;              // the background zones together, at their loudest
const ZONE_BASE_LEVEL = 0.45;         // the event's main background, when it has zones over it
const ZONE_REACH = 1.1;               // a zone fades out this many half-widths of the room from its spot
// (10.0.20; Russell, 23 December 2026: "Make sure this is built into background zones too".) A zone is a stretch of the room, not a point:
// its recording is heard from both edges of it, another moment at each (half the loop on), the edges as far apart as a stretch this wide is
// from where you stand: narrow across the room, all round you in its middle. So as you turn, its own sounds pass you one by one.
// Music and ticks, which would be out of step, and any zone past the fourth, keep the one spot (each edge is an HRTF panner more).
const ZONE_WIDE = 0.4;               // half its width, in half-widths of the room
const ZONE_SPREAD = [0.44, 1.4];     // radians either side of its middle: the least (25 degrees) and the most (80)
const ZONE_TWINS = 4;
const ZONE_TWIN_LEVEL = Math.SQRT1_2;
const ZONE_NEAR = 3.0;                // units: this close to a zone's spot its way from you is held (10.0.0)
const ZONE_SMOOTH = 0.6;              // seconds the air takes to settle after a step
// (11.9.0, Russell, 1 January 2027: "the portal should sound every 2 seconds. Right now, it's sounding every 5, and it's way
// too long".) The magic portal's recording is a second of sound and five of silence. Where it calls you to a way out, in any
// event, it is heard every two seconds.
export const CALLS_EVERY = { evt_exit_warp: 2.0 };
const EVENT_HAZARD_REACH = 2.5;       // a hazard this close has reached you
const EVENT_HAZARD_COOLDOWN = 2.0;    // after reaching you, a creature cannot again for this long
const EVENT_HAZARD_GRACE = 3.0;       // seconds at the start of a run nothing can reach you
const EVENT_HAZARD_START_GAP = 18.0;  // a hazard never starts closer than this to you

// The game's drone banks, for an event whose background is one of them.
const LABYRINTH_DRONES = ['lab_01_cavewind', 'lab_02_scary_cave', 'lab_03_scifi_cave', 'lab_04_dungeon_air',
  'lab_05_catacombs', 'lab_06_creepy_basement', 'lab_07_horror_basement', 'lab_08_waterflow_2',
  'lab_09_waterflow_1', 'lab_10_dreary_tunnels', 'lab_11_tunnel_fan'];
const TOWER_DRONES = ['tow_01_night_castle', 'tow_02_castle_storm', 'tow_03_howling_wind', 'tow_04_wind_lake',
  'tow_05_stormy_wind', 'tow_06_hissy_blizzard', 'tow_07_wind_underground', 'tow_08_polar_wind',
  'tow_09_concrete_hallway', 'tow_10_metallic', 'tow_11_wind_room_tone'];
const BATTLE_DRONES = ['bat_01_deep_drone', 'bat_02_creepy_dark', 'bat_03_dark_ambient', 'bat_04_dark_drone',
  'bat_05_ominous', 'bat_06_grinding', 'bat_07_texture', 'bat_08_eerie', 'bat_09_suspenseful', 'bat_10_static',
  'bat_11_horror_suspense'];

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October',
  'November', 'December'];

// '1 floor', '5 floors', '2 enemies'.
export function count(n, unit) {
  const many = { enemy: 'enemies' }[unit] || unit + 's';
  return `${n} ${n === 1 ? unit : many}`;
}
// '2 minutes 5 seconds', '40 seconds'.
function minsSecs(seconds) {
  let s = Math.trunc(Math.max(0, seconds));
  const m = Math.floor(s / 60); s %= 60;
  const parts = (m ? [`${m} minute` + (m === 1 ? '' : 's')] : []).concat(s || !m ? [`${s} second` + (s === 1 ? '' : 's')] : []);
  return parts.join(' ');
}
// Whether a spot this far east (dx) and south (dy) of the player is in the given direction.
function inDirection(dx, dy, direction) {
  if (direction === 'anywhere' || (dx === 0 && dy === 0)) return true;
  const ang = Math.atan2(dx, -dy) * 180 / Math.PI;   // 0 ahead, 90 right, -90 left, 180 behind
  if (direction === 'ahead') return Math.abs(ang) <= 60;
  if (direction === 'behind') return Math.abs(ang) >= 120;
  if (direction === 'left') return ang >= -150 && ang <= -30;
  if (direction === 'right') return ang >= 30 && ang <= 150;
  if (direction === 'sides') return Math.abs(ang) >= 45 && Math.abs(ang) <= 135;
  if (direction === 'not_behind') return Math.abs(ang) <= 110;
  return true;
}
export const pts = (n) => `${n} point` + (n === 1 ? '' : 's');
const stemOf = (f) => f.replace(/\.[^.]*$/, '');
const sq = (x, y) => pyRound(x / EVENT_REACH) + ',' + pyRound(y / EVENT_REACH);

export class Thing {
  constructor(x, y) {
    this.x = x; this.y = y;
    this.channel = null;
    this.value = 0;
    this.beacon = this.pickup = null;
    this.age = 0.0;
    this.home = [x, y];
    this.goal = null;
    this.hits = 0;
    this.downFor = -1.0;      // a hazard: -1 while up, else seconds it has been down
    this.extra = null;        // a second sound played with it (the light's shimmer)
    this.note = null;         // a decoys bell: which recording it is ringing now
    this.wait = null;         // ...and, until its moment is chosen, the least it waits and how much more it may (_decoyTimes)
    this.from = 0.0;          // ...and that moment, on the bells' own clock
    this.full = null;
    // web 5.0.0, for the building blocks (blocks.js)
    this.kind = null;         // a creature of the second or third kind, or a chaser: its settings
    this.state = null;        // a listener: 'rest', 'growl' or 'charge'; a thrower: 'idle' or 'windup'
    this.timer = 0.0;
    this.face = null;         // a listener: the way it faces
    this.target = null;       // where a woken listener is going, a thrower is aiming, a teleport leads
    this.cased = false;       // an item locked in a glass case
    this.near = false;        // a case whose bell has rung
    this.knock = 0.0;         // seconds to a case's next knock, or a fragment's next call
    this.frag = null;         // an item's own fragment of the tune
    this.role = null;         // 'chaser', or which supply it is
    this.fade = null;         // a chaser: seconds since it came
    this.path = null; this.pathGoal = null; this.pathAt = -99.0;     // a creature's way round walls
  }
}

export const EngineMixin = {
  _Thing: Thing,              // for blocks.js, which cannot import this file (it is imported here)

  // ------------------------------------------------------------ setting up
  _eventSetup() {
    // The desktop makes a sound's dull copy just before it first plays if it is not
    // ready (_copies_now); the sounds made here during a run get theirs the same way.
    const audio = this.audio;
    if (!audio._eventsPlay) {
      const play = audio.play.bind(audio);
      audio._eventsPlay = play;
      audio.play = (name, opts) => { try { ensureCopies(audio, name); } catch (e) { /* plays without it */ } return play(name, opts); };
    }
    this.eventFeed = new EventFeed();
    this.eventScores = new EventScores();
    this.eventMenu = [];
    this.eventMenuIndex = 0;
    this.eventMenuWaiting = false;
    this.eventWarned = false;
    this.ev = null;
    this.evItems = []; this.evCredits = []; this.evHazards = []; this.evFakes = []; this.evZones = [];
    this.evHeld = [];
  },

  // ------------------------------------------------------------ every frame
  _eventTick(dt) {
    const feed = this.eventFeed;
    if (feed && feed.changed) {
      feed.changed = false;
      if (this.state === S_MENU) this._refreshMenu();
      if (this.state === S_EVENTS_MENU && this.eventMenuWaiting) {
        this.eventMenuWaiting = false;
        const pending = this.eventPendingStart;
        this.eventPendingStart = null;
        if (pending) {
          // A double tap on an event, and its file was checked again first, so a
          // stopped, moved or ended event is caught before the run starts.
          this._eventTryStart(this.eventFeed.events[pending] || null, pending);
        } else {
          this._eventBuildMenu();
          this._eventSpeakMenu(true);
        }
      }
    }
    // Keep the menu's Events entry true as events open and close while it sits there.
    this.eventMenuClock = (this.eventMenuClock || 0) + dt;
    if (this.eventMenuClock >= 2.0) {
      this.eventMenuClock = 0.0;
      if (this.state === S_MENU) this._refreshMenu();
    }
    if (!this.eventWarned && this.state === S_MENU) {
      this.eventWarned = true;
      for (const warn of [this.scores.takeWarning ? this.scores.takeWarning() : null, this.eventScores.takeWarning()]) {
        if (warn) this.tts.speak(warn, { interrupt: false });
      }
    }
  },

  // ------------------------------------------------------------ main menu
  _eventMenuLabel(key) {
    if (key === 'event_score') {
      if (this.eventScores.readFailed) return 'Event High Scores';
      const n = Object.keys(this.eventScores.data.events || {}).length;
      return n ? `Event High Scores: ${n} event${n === 1 ? '' : 's'}` : 'Event High Scores';
    }
    const feed = this.eventFeed;
    const [live] = feed.listing();
    const offline = !feed.online && feed.fetchedAt !== null;
    if (live.length) return offline ? `Events: offline, ${live.length} live` : `Events: ${live.length} live`;
    if (feed.busy && feed.fetchedAt === null) return 'Events: checking';
    if (!feed.online) return 'Events: offline';
    if (feed.fetchedAt !== null && !feed.reachedGitHub()) return 'Events: could not be checked';
    return 'Events';
  },

  // Open Event High Scores: the best run in every event played.
  _eventSpeakScore() {
    this.state = S_EVENT_SCORES;
    this.eventScoreIndex = 0;
    this.eventScores.refresh();     // (bug sweep, 6 December 2026) what another tab or a restored backup has saved since
    const lines = this._eventScoreLines();
    const n = this.eventScores.readFailed ? 0 : this.eventScores.bestRuns().length;
    const intro = n ? `Event High Scores. Your best run in ${n} event${n === 1 ? '' : 's'}. `
      + 'Swipe up and down to hear them. Triple tap goes back. ' : 'Event High Scores. ';
    this.tts.speak(intro + lines[0]);
  },

  _eventScoreLines() {
    if (this.eventScores.readFailed) {
      return ['Event High Scores could not be read this session, so no runs are shown and none are '
        + 'saved. They are read again the next time the game starts.', 'Back to the main menu'];
    }
    const out = [];
    for (const [name, best, runs, when, unit, medal] of this.eventScores.bestRuns()) {
      const played = `${runs} run${runs === 1 ? '' : 's'} played`;
      let day = '';
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(when || '');
      if (m) day = ` Best set on ${MONTHS[+m[2] - 1]} ${+m[3]}, ${+m[1]}.`;
      const won = medal ? ` Best medal: ${medal}.` : '';
      out.push(`${name}: best run ${count(best, unit)}, ${played}.${won}${day}`);
    }
    if (!out.length) out.push('No event runs yet. Play an event from the Events menu, and your best run in it is kept here.');
    return [...out, 'Back to the main menu'];
  },

  eventScoresInput(g) {
    const lines = this._eventScoreLines();
    const i = Math.min(this.eventScoreIndex || 0, lines.length - 1);
    if (g === 'up' || g === 'down') {
      const j = (i + (g === 'up' ? -1 : 1) + lines.length) % lines.length;
      this.eventScoreIndex = j;
      this.audio.play('menu_move');
      this.tts.speak(lines[j]);
    } else if (g === 'back' || (g === 'enter' && i === lines.length - 1)) {
      this.audio.play('menu_move');
      this.state = S_MENU;
      this._refreshMenu();
      this.tts.speak('Main Menu. ' + this.menuOptions[this.menuIndex]);
    } else if (g === 'enter') {
      this.tts.speak(lines[i]);
    }
  },

  // ------------------------------------------------------------ events menu
  openEventsMenu() {
    this.state = S_EVENTS_MENU;
    this.eventMenuIndex = 0;
    this.eventMenuWaiting = false;
    this.eventPendingStart = null;
    this.eventFeed.refresh(false);
    if (this.eventFeed.busy) {
      this.eventMenuWaiting = true;
      this.eventMenu = [['back', null]];
      this.tts.speak('Events. Checking for events, one moment.');
      return;
    }
    this._eventBuildMenu();
    this._eventSpeakMenu(true);
  },

  _eventBuildMenu() {
    const [live, upcoming] = this.eventFeed.listing();
    this.eventMenu = [...live.map(([ev]) => ['event', ev]), ...upcoming.map(([ev]) => ['event', ev]),
      ...this.eventFeed.testOthers().map((ev) => ['event', ev]), ['refresh', null], ['back', null]];
    this.eventMenuIndex = Math.min(this.eventMenuIndex, this.eventMenu.length - 1);
  },

  _eventLine([kind, ev]) {
    if (kind === 'refresh') return 'Check for new events';
    if (kind === 'back') return 'Back to the main menu';
    // Worked out now, every time it is said, so "ends in" is never out of date.
    const nowFor = this.eventFeed.nowFor(ev);
    const now = nowFor === null ? ev._start : nowFor;
    // (9.1.3) After the description, the clock a run really has, where turning gives more than the file's.
    const told = clockLine(ev);
    const desc = (ev.description.trim() ? ' ' + gestureWords(ev.description.trim()) : '') + (told ? ' ' + told : '');
    const st = eventStatus(ev, now);
    if (ev._website_only) {
      // Made for a newer version of the game than the one this device is holding.
      if (st !== 'live' && st !== 'upcoming') return `${ev.name} has ended.`;
      const when = st === 'live' ? `Ends in ${describeDuration(ev._end - now)}.` : `Starts in ${describeDuration(ev._start - now)}.`;
      return `${ev.name}. This event needs a newer version of the game than the one open here. Close the game and open it again to update. ${when}`;
    }
    if (st === 'ended') return `${ev.name} has ended.`;
    if (st === 'stopped') return `${ev.name} has been stopped for now.`;
    if (st === 'upcoming') return `${ev.name}, coming soon: starts in ${describeDuration(ev._start - now)}.${desc}`;
    if (ev._source === 'test') return `${ev.name}. Local test event.${desc}`;     // (9.1.26: the Event Maker's, see feed.js localTestId)
    return `${ev.name}.${desc} Ends in ${describeDuration(ev._end - now)}.`;
  },

  _eventSpeakMenu(intro = false) {
    const feed = this.eventFeed;
    const [live, upcoming] = feed.listing();
    let pre = '';
    if (intro && localTestId()) {
      // (9.1.26) The Event Maker's Test on the website: its event, or why it cannot be played.
      pre = live.length ? 'Events, local test. ' : `Events, local test. The event cannot be played. ${(feed.problems[0] || ['', []])[1].join(' ')} `;
    } else if (intro) {
      if (!feed.online && !live.length && !upcoming.length) pre = 'Events. The internet could not be reached, so no events can be shown. ';
      else if (!feed.online) pre = `Events. The internet could not be reached, so only the built-in events are shown. ${live.length} live. `;
      // (10.0.22, the bug hunt: GitHub allows a shared connection only so many checks an hour; refused, the menu said that no events were on.)
      else if (!live.length && !upcoming.length && !feed.reachedGitHub()) pre = 'Events. The events could not be checked just now. Try Check for new events in a few minutes. ';
      else if (!live.length && !upcoming.length && !feed.testOthers().length) pre = 'Events. No events are on right now. ';
      else pre = `Events. ${live.length} live. `;
    }
    this.tts.speak(pre + this._eventLine(this.eventMenu[this.eventMenuIndex]));
  },

  eventsMenuInput(g) {
    if (g === 'back') {
      this.eventMenuWaiting = false;
      this.eventPendingStart = null;
      this.evPreparing = null;
      this.state = S_MENU;
      this._refreshMenu();
      this.tts.speak('Main Menu. ' + this.menuOptions[this.menuIndex]);
      return;
    }
    if (this.eventMenuWaiting || this.evPreparing) return;
    if (g === 'up' || g === 'down') {
      const step = g === 'up' ? -1 : 1;
      this.eventMenuIndex = (this.eventMenuIndex + step + this.eventMenu.length) % this.eventMenu.length;
      this.audio.play('menu_move');
      this._eventSpeakMenu();
    } else if (g === 'enter') {
      const [kind, pair] = this.eventMenu[this.eventMenuIndex];
      this.audio.play('menu_move');
      if (kind === 'back') {
        this.state = S_MENU;
        this._refreshMenu();
        this.tts.speak('Main Menu. ' + this.menuOptions[this.menuIndex]);
      } else if (kind === 'refresh') {
        this.eventFeed.refresh(true);
        this.eventMenuWaiting = true;
        this.tts.speak('Checking for events, one moment.');
      } else {
        const ev = pair;
        const feed = this.eventFeed;
        // (8.2.12: by the feed's own count, which a phone's sleep does not hold back.)
        const fresh = feed.fetchedAt !== null && feed.age() < EVENT_START_CHECK;
        if (!fresh) {
          // Check the event's file again before a run starts, so one the developer
          // has stopped or changed is never played from an old copy.
          this.eventPendingStart = ev.id;
          this.eventMenuWaiting = true;
          feed.refresh(true);
          this.tts.speak(`${ev.name}. One moment.`);
          return;
        }
        this._eventTryStart(ev);
      }
    }
  },

  // Start an event if it is live right now; otherwise say why not.
  _eventTryStart(ev, pendingName = null) {
    if (ev === null) {
      this._eventBuildMenu();
      const why = this.eventFeed.online ? 'That event is no longer available. '
        : 'The internet could not be reached, so that event cannot be checked right now. ';
      this.tts.speak(why + this._eventLine(this.eventMenu[this.eventMenuIndex]));
      return;
    }
    if (ev._website_only) {
      this._eventBuildMenu();
      this.tts.speak(`${ev.name} needs a newer version of the game: close the game and open it again to update. `
        + this._eventLine(this.eventMenu[this.eventMenuIndex]));
      return;
    }
    const cur = this.eventFeed.nowFor(ev);
    const st = cur !== null ? eventStatus(ev, cur) : 'offline';
    if (st === 'live') {
      this._eventLoadThenStart(ev);
      return;
    }
    this._eventBuildMenu();
    let msg;
    if (st === 'upcoming') msg = `${ev.name} has not started yet. It starts in ${describeDuration(ev._start - cur)}. `;
    else if (st === 'stopped') msg = `${ev.name} has been stopped for now. `;
    else if (st === 'offline') msg = 'The internet could not be reached, so events cannot be checked. ';
    else msg = `${ev.name} has ended. `;
    this.tts.speak(msg + this._eventLine(this.eventMenu[this.eventMenuIndex]));
  },

  // Web only: the desktop reads an event's recordings from disk the moment the run
  // starts. Here they are unpacked first (a moment, silently, still on the Events
  // menu), so the run then starts exactly as the desktop's does.
  _eventLoadThenStart(ev) {
    const token = {};
    this.evPreparing = token;
    const files = [...new Set([...soundFiles(ev), ev.item.bonus_file].filter((f) => f))];
    const audio = this.audio;
    // (8.2.12) Each unpacking fills a table of its own. They all filled, and emptied,
    // this.evRecordings: back out of an event still being unpacked and double tap one
    // again, and the first, finishing, threw away the table the second was still
    // filling. The second then failed, its event never started, and the Events menu
    // took no swipes until a triple tap.
    const recs = {};
    this.evRecordings = recs;
    // The background drone of a battle or tower room is picked now and decoded with
    // the rest, so it starts the moment the run does, as on the desktop.
    this.evPrepicked = null;
    if (ev.ambience === 'battle') this.evPrepicked = BATTLE_DRONES[randrange(BATTLE_DRONES.length)];
    else if (ev.ambience === 'tower') this.evPrepicked = TOWER_DRONES[this._eventPickTower()];
    const drone = this.evPrepicked ? audio.prepare(this.evPrepicked) : Promise.resolve();
    Promise.all([drone, ...files.map(async (f) => {
      let pair = null;
      try { pair = audio.entries.get(stemOf(f)); } catch (e) { return; }   // not a file name: the theme's own sound
      if (!pair || !pair.dry || pair.dry.made) return;
      const got = {};
      for (const kind of ['dry', 'dull', 'dull1']) {
        try { if (pair[kind]) got[kind] = await audio._decodeEntry(pair[kind]); } catch (e) { /* the theme's own sound is used */ }
      }
      if (got.dry) recs[stemOf(f)] = got;
    })]).then(() => {
      if (this.evPreparing !== token || this.state !== S_EVENTS_MENU) {
        if (this.evPreparing === token) this.evPreparing = null;
        if (this.state !== S_EVENT && this.evRecordings === recs) this.evRecordings = null;
        return;
      }
      this.evPreparing = null;
      if (!this.daily && this._lbRunStart) this._lbRunStart('event', { event: ev.id });     // (8.9.0) the event's board: a ticket for this run
      this.startEvent(ev);
    });
  },

  // A recording for an event, under its event name (load_event_recording). Returns
  // the name, or null if it is not in the event pack (the theme's own sound is used).
  loadEventRecording(fname, role) {
    if (!fname) return null;
    const stem = stemOf(fname);
    const name = aliasRecording(this.audio, stem, `event_${role}_file_${stem}`);
    if (!name) return null;
    const got = this.evRecordings && this.evRecordings[stem];
    if (got && !this.audio.buffers.has('dry:' + name)) {
      // 6.0.0: a looping sound the player finds by ear (an item, an exit, a creature)
      // plays a mono copy made here, so only the game's own panning says where it is.
      // Some recordings drift from side to side by themselves (the fairy dust swings
      // about ten decibels each way) and could never be centred. The file is untouched.
      // (6.3.2) And a chime, a bell or a gong, whatever it is for (see centred).
      const mono = role === 'beacon' || role === 'beacon_hazard' || centred(name);
      const fold = (b) => (mono ? monoCopy(this.audio.ctx, b) : b);
      this.audio.buffers.set('dry:' + name, fold(got.dry));
      const pair = this.audio.entries.get(name);
      const dull = pair.dull && (pair.dull === this.audio.entries.get(stem).dull ? got.dull : got.dull1);
      if (dull) this.audio.buffers.set('dull:' + name, fold(dull));
      // (6.0.0 fix) The mono copy is held for the whole run: let go as a big recording
      // not playing, it was decoded again from the file, in stereo, from level 2 on.
      if (mono) {
        this.audio.pins.set('event:' + name, 'dry:' + name);
        if (dull) this.audio.pins.set('event-dull:' + name, 'dull:' + name);
      }
      this.evHeld.push(name);
    }
    return role === 'beacon' && CALLS_EVERY[stem] ? this._evEvery(name, CALLS_EVERY[stem]) : name;
  },

  // A copy of a way out's recording that calls once every `secs` seconds as it loops (the recording itself is untouched).
  _evEvery(name, secs) {
    const copy = `${name}_every${Math.round(secs * 100)}`;
    if (!this.audio.has(copy)) {
      const src = this.audio.buffers.get('dry:' + name);
      if (!src) return name;
      addMade(this.audio, copy, ringPeriodCopy(fromBuffer(src), secs));
    }
    return copy;
  },

  // ------------------------------------------------------------ a run
  _eventMedal(ev, score) {
    const md = ev.medals || {};
    for (const k of ['gold', 'silver', 'bronze']) if (md[k] && score >= md[k]) return k;
    return null;
  },

  _eventMedalText(ev, score) {
    const medal = this._eventMedal(ev, score);
    if (!Object.values(ev.medals || {}).some((v) => v)) return '';
    if (ev._source !== 'test') this.eventScores.recordMedal(ev, medal);     // (10.0.22: a local test run is never kept, its medal neither)
    if (medal) return `${medal.charAt(0).toUpperCase() + medal.slice(1)} medal! `;
    const first = ['bronze', 'silver', 'gold'].find((k) => ev.medals[k]);
    return `No medal this time: ${count(ev.medals[first], 'point')} wins ${first}. `;
  },

  // ------------------------------------------------------------ turning (web 9.1.0)
  // Whether this event turns with you (see EVENT_FIXED_MISSIONS above).
  _evTurns() {
    const ev = this.ev;
    if (!ev || this.state !== S_EVENT) return false;
    if (EVENT_FIXED_MISSIONS.includes(ev.mission)) return false;
    if (this.daily && this.daily.ch && !missionTurns(this.daily.ch)) return false;
    return true;
  },

  // The clock an event starts with, against its file's: the same (9.1.5; 15 percent more where it turned,
  // from 9.1.0 to 9.1.4: see EVENT_TURN_TIME).
  _evTimeScale(ev) {
    if (this.daily || ev.mission === 'survive') return 1.0;
    return this._evTurns() ? EVENT_TURN_TIME : 1.0;
  },

  // A spot as [east, south] from the player, turned so that "ahead" is the way the player faces
  // (north, wherever nothing turns): what inDirection reads.
  _evRelDelta(x, y) {
    const [right, ahead] = this._rel([x, y]);
    return [right, -ahead];
  },

  // One step in an event that turns: to the square next to yours nearest the way you face
  // ('up'), straight back from it ('down'), or to your side ('side_left', 'side_right').
  // Returns [east, south], each -1, 0 or 1.
  _evStepDir(g) {
    const face = this.tn.face;
    if (g === 'up') return near8(face);
    if (g === 'down') return near8(face + Math.PI);
    return near8(face + (g === 'side_right' ? 1 : -1) * Math.PI / 2);
  },

  // Whether a step from where you stand by [dx, dy] squares runs between two walls that touch
  // only at their corners (a diagonal step never squeezes through such a gap).
  _evCornerShut(dx, dy) {
    if (!dx || !dy || !this.bWalls || !this.bWalls.size) return false;
    const [px, py] = this.playerPos;
    return this.bWalls.has(sq(px + dx * EVENT_STEP, py)) && this.bWalls.has(sq(px, py + dy * EVENT_STEP));
  },

  // Whether the player has walked into something at pos in an event: the last step
  // was Up or Down (Left and Right never touch anything), and it is in the square the
  // player stands in.
  // (9.1.0: in an event that turns, any step does: forward, back or to the side.)
  // (9.1.7: or, where it turns, the forward step just taken was taken at it and ended within
  // EVENT_NEAR of it; see EVENT_NEAR. `exact`: a danger, reached only in its own square.)
  // (10.0.4, Russell: "Fix the event system to[o]") Or that step passed close by it on its way (evWalkedUpTo). Not with
  // `choose`: where the wrong one of several things costs you, a thing is reached only as it was before.
  evSteppedOnto(pos, reach = EVENT_REACH, exact = false, choose = false) {
    const step = this.evLastStep || [0, -1];
    const turns = this._evTurns();
    if (step[0] !== 0 && !turns) return false;
    const half = EVENT_SQUARE_HALF * reach / EVENT_REACH;
    const dx = pos[0] - this.playerPos[0]; const dy = pos[1] - this.playerPos[1];
    if (Math.abs(dx) <= half && Math.abs(dy) <= half) return true;
    const aim = this.evAim;
    if (exact || !turns || !aim) return false;
    if (!choose && this.evWalkedUpTo(pos, reach)) return true;
    // The step must be the one that brought you here (not a slide, a teleport or a new room since).
    if (aim.at[0] !== this.playerPos[0] || aim.at[1] !== this.playerPos[1]) return false;
    if (Math.hypot(dx, dy) > EVENT_NEAR * reach / EVENT_REACH) return false;
    const fx = pos[0] - aim.from[0]; const fy = pos[1] - aim.from[1];
    if (Math.hypot(fx, fy) < 1e-6) return true;
    const off = Math.abs(wrapAngle(Math.atan2(fx, -fy) - aim.face + Math.PI) - Math.PI);
    return off <= EVENT_NEAR_CONE;
  },

  // (10.0.3, Russell, 22 December 2026: in Storm Chase "sometimes the shelter does not collect if you're facing it".)
  // evSteppedOnto asks only where a step ends. A step goes one of eight ways, not exactly the way you face, and a slanting
  // one is longer (four and a quarter units, not three), so with a shelter close by and in front of you, a little to one
  // side, a forward step could go past it: it was not taken, and then lay behind you (about one shelter in ten for a
  // player who faces it roughly). Whether the forward step just taken, with the thing within EVENT_NEAR_CONE of the way
  // you faced, came within EVENT_PASS_NEAR of it anywhere on its way.
  // (10.0.4: for everything collected or walked into in an event, Storm Chase's shelter alone until then.) Asked only in
  // the first frame after the step (aim.past), so that nothing laid down near you later is taken without a step; and
  // never round the corner of two walls that touch.
  evWalkedUpTo(pos, reach = EVENT_REACH) {
    const aim = this.evAim;
    if (!aim || aim.past || !this._evTurns() || aim.at[0] !== this.playerPos[0] || aim.at[1] !== this.playerPos[1]) return false;
    const fx = pos[0] - aim.from[0]; const fy = pos[1] - aim.from[1];
    if (Math.hypot(fx, fy) < 1e-6) return true;
    if (Math.abs(wrapAngle(Math.atan2(fx, -fy) - aim.face + Math.PI) - Math.PI) > EVENT_NEAR_CONE) return false;
    const vx = aim.at[0] - aim.from[0]; const vy = aim.at[1] - aim.from[1];
    const k = Math.max(0, Math.min(1, (fx * vx + fy * vy) / (vx * vx + vy * vy || 1)));
    // Or it was no farther off than a step and a half (10.0.11; the longest step, a slanting one, until then), and that step
    // left it behind you.
    const left = Math.hypot(fx, fy) <= EVENT_STEP * 1.5 * reach / EVENT_REACH && (pos[0] - aim.at[0]) * Math.sin(aim.face) - (pos[1] - aim.at[1]) * Math.cos(aim.face) < 0;
    if (!left && Math.hypot(fx - k * vx, fy - k * vy) > EVENT_PASS_NEAR * reach / EVENT_REACH) return false;
    const cx = Math.round(pos[0] / EVENT_STEP) - Math.round(aim.at[0] / EVENT_STEP); const cy = Math.round(pos[1] / EVENT_STEP) - Math.round(aim.at[1] / EVENT_STEP);
    return !(Math.abs(cx) === 1 && Math.abs(cy) === 1 && this._evCornerShut(cx, cy));
  },

  startEvent(ev, _carry = null) {
    // web 5.0.0: an event in stages plays the stage it has reached, and an event in
    // levels a copy of itself (_carry: what the run has earned, into a new stage).
    ev = this._bRunCopy(ev, _carry);
    this.state = S_EVENT;
    this.resetGameState();
    this.evLastStep = [0, -1];      // as if facing north: nothing is near at the start
    this.evAim = null;              // (9.1.7) the forward step just taken, where it turns: see evSteppedOnto
    this.evUpdatedAt = null;
    // An event's own ambience never picks a room variation, so the plain room is used.
    delete this.audio.variants[ev.room];
    // A random total: each run picks its own number of items. The run plays a copy,
    // so the event itself, and its signature, are never changed.
    const [lo, hi] = ev._total_range || [ev.item.total, ev.item.total_max || 0];
    if (hi > lo && lo > 0) {
      ev = structuredClone(ev);
      ev._total_range = [lo, hi];
      ev.item.total = randint(lo, hi);
    }
    this.ev = ev;
    this.evItems = []; this.evCredits = []; this.evHazards = [];
    this.evCollected = this.evPoints = this.evSpawned = 0;
    this.evElapsed = 0.0;
    this.evAlivePoints = 0.0;
    this.evDowns = 0;
    // (6.0.0 fix) what was brought down, by its own name and points, and what caught
    // the player, for the end of the run.
    this.evDownPoints = 0; this.evDownNames = {}; this.evCaughtBy = null;
    this.evLivesShown = false;          // (6.0.0 fix) lives went above one in this run
    const tc = ev.time_credits;
    this.evCreditTimer = tc.first_after_seconds;
    this.playerPos = [0.0, 0.0];
    this.playerFacing = [0, -1];
    this.grid = new Set();
    this.arenaLimit = ev.room_size;
    this.evClock = hasClock(ev);
    this.timeLeft = this.evClock ? Math.round(ev.time_limit_seconds * this._evTimeScale(ev)) : 0.0;
    this.clockSeen = 0;     // (js/clock.js)
    this.evFakes = []; this.evExit = null; this.evDarkExit = null;
    this.evLevel = 1; this.evLevelsDone = 0;
    this.evRingsLevel = null;
    this.evBonuses = 0;
    this.lastBeepSecond = -1;
    if (_carry) this._bCarryIn(_carry);
    this._bPrepare(ev);             // web 5.0.0: walls, floor, the level's items, the ending
    this._syncRoom();
    this._wake(true);
    if (this.ambienceChannel) this.ambienceChannel.stop();
    if (this.beatChannel) { this.beatChannel.stop(); this.beatChannel = null; }
    const amb = ev.ambience;
    let name = EVENT_AMBIENCE_SOUND[amb] || null;
    if (amb === 'labyrinth') name = LABYRINTH_DRONES[this._pickAmb('lab')];
    else if (amb === 'tower') name = this.evPrepicked || TOWER_DRONES[this._eventPickTower()];
    else if (amb === 'battle') name = this.evPrepicked || BATTLE_DRONES[randrange(BATTLE_DRONES.length)];
    this.evPrepicked = null;
    if (!(amb in EVENT_AMBIENCE_SOUND) && !['labyrinth', 'tower', 'battle', 'none'].includes(amb)) {
      // A recording from the library; the cathedral air if it is missing.
      name = this.loadEventRecording(amb, 'amb') || 'event_amb_cathedral';
    }
    const zones = ev.ambience_zones || [];
    const level = Math.min(1.0, (zones.length ? ZONE_BASE_LEVEL : 0.8) * ev.ambience_volume);
    this.ambienceChannel = name && level > 0 ? this.audio.play(name, { loops: -1, volume: level, fadeMs: 400 }) : null;
    this._eventStartZones(zones);
    const it = ev.item;
    this.evBeacon = this.loadEventRecording(it.beacon_file, 'beacon') || `event_beacon_${it.theme}`;
    // Several recordings: each item picks one of them at random.
    const set = (it.beacon_set || []).map((f) => this.loadEventRecording(f, 'beacon')).filter((n) => n);
    this.evBeacons = set.length ? set : [this.evBeacon];
    this.evPickup = this.loadEventRecording(it.pickup_file, 'pickup') || `event_pickup_${it.theme}`;
    this.evBonusBeacon = this.loadEventRecording(it.bonus_file, 'beacon') || `event_beacon_${it.bonus_theme}`;
    this.evBonusPickup = `event_pickup_${it.bonus_theme}`;
    this.evLives = ev.hazards.lives;
    this.evEndSound = this.loadEventRecording(ev.messages.end_sound, 'sting') || 'event_toll_end';
    this.evClimbHold = 0;
    this.evClimbSay = null;
    if (_carry) this._evClimb();                 // 6.0.0: a new stage waits for its climb too
    else this.audio.play(this.loadEventRecording(ev.messages.start_sound, 'sting') || 'event_toll');
    // No spoken intro: the event's description, read in the Events menu, already said
    // what to do. This only cuts off the menu's speech.
    this.tts.speak('', { interrupt: true });
    this.evTimeBonus = 0;
    let ownItems = false;
    if (ev.mission === 'decoys') {
      [this.evRealPool, this.evFakePool] = this._decoyPool(ev);
      this._decoyLevel();
      ownItems = true;
    } else if (['relay', 'follow', 'order'].includes(ev.mission)) {
      ownItems = true;
    } else if (NO_ORDINARY_ITEMS.includes(ev.mission)) {
      ownItems = true;
    }
    if (!ownItems) {
      const n = ITEMS_NEEDED.includes(ev.mission) ? Math.max(1, it.at_once) : it.at_once;
      for (let i = 0; i < n; i++) this._eventSpawnItem();
    }
    // Hazards and the weapon.
    this.evHazards = [];
    this.evShots = ev.weapon.enabled ? ev.weapon.start_shots : 0;
    const hz = ev.hazards;
    // With no clock, an event whose only ending is a creature's touch could never end
    // once every creature is shot down for good: then the run ends there.
    try {
      // (6.0.0 review fix) Every kind of creature counts, not only the first: with the
      // laser on, a second or third kind whose touch was the run's only ending could be
      // shot down for good, and the run then never ended. The run ends once every
      // creature whose touch ends it is down, if none of those comes back.
      const enders = kinds(ev).filter((k) => k.count > 0 && k.on_touch === 'end_run');
      const quiet = { ...ev, hazards: { ...hz, count: 0 }, hazards2: { ...ev.hazards2, count: 0 },
        hazards3: { ...ev.hazards3, count: 0 } };
      const freshRooms = ev.mission === 'escape' || (ev.mission === 'keys' && (ev.keys || {}).more_creatures_each_room);
      const dc = ev.decoys || {};
      const decoysOnlyCreatures = ev.mission === 'decoys' && !dc.fakes_first_level && !dc.fakes_per_level && !dc.dark_exit_chance;
      this.evEndsByCreaturesOnly = Boolean(!this.evClock && enders.length
        && !enders.some((k) => k.respawn_seconds) && ev.mission !== 'hunt'
        && !freshRooms && (decoysOnlyCreatures || canEndWithoutClock(quiet) !== null));
    } catch (e) {
      this.evEndsByCreaturesOnly = false;
    }
    const snd = hz.sound;
    if (snd === 'guardian') this.evHazardSounds = ['guardian'];
    else if (snd === 'enemy') this.evHazardSounds = sample([...Array(10).keys()], 10).map((i) => `obstacle_${i}`);
    else this.evHazardSounds = [this.loadEventRecording(snd, 'beacon_hazard') || 'guardian'];
    if (!['escape', 'silent'].includes(ev.mission)) for (let i = 0; i < hz.count; i++) this._eventSpawnHazard(i);
    // The mission's own set-up.
    this._mStart(ev);
    // web 5.0.0: the other kinds of creature, the things in the room, the new missions.
    this._bStart(ev, Boolean(_carry));
    // web 5.0.0: the 25 further missions (more.js), last, so that whatever one says
    // first (a treasure map's directions) comes after the stage's number.
    this._xStart(ev);
  },

  // A tower drone for an event's background, never the one just played (_pick_amb).
  _eventPickTower() {
    const last = this.ambLast.tower;
    const idx = choice([...Array(TOWER_DRONES.length).keys()].filter((i) => i !== last));
    this.ambLast.tower = idx;
    return idx;
  },

  // `apart`: places it is kept further from than the rest, [x, y, how far] each (11.7.0).
  _eventSpot(minD, maxD, direction = 'anywhere', apart = []) {
    const lim = this.arenaLimit - 2.0;
    const [px, py] = this.playerPos;
    // Kept clear: everything already out, the pads of this round as they are laid,
    // and the ways out.
    const taken = [...this.evItems, ...this.evCredits, ...(this.evFakes || []), ...(this.mPads || [])].map((t) => [t.x, t.y]);
    for (const ex of [this.evExit, this.evDarkExit]) if (ex) taken.push([ex.x, ex.y]);
    // And a mission's own things.
    for (const th of [this.mKey, this.mExit, this.mSpot, this.mBomb, this.mBuried, this.mDropoff]) {
      if (th && th.x !== undefined) taken.push([th.x, th.y]);
    }
    for (const t of this.mAmmo || []) taken.push([t.x, t.y]);
    taken.push(...this._bTaken());          // web 5.0.0: traps, safe spots, teleports, chests, supplies, stones
    // Never in the player's own square, nor where the mission would take it at once.
    const clear = EVENT_SQUARE_HALF * 1.5;
    const zones = [...this._eventClearZones(), ...this._bClearZones()];
    const used = new Set([...taken.map(([a, b]) => sq(a, b)), ...this._bBlockedSquares()]);     // (web 5.0.0: never in a wall)
    for (let attempt = 0; attempt < 300; attempt++) {
      const relax = attempt < 200 ? 1.0 : 0.5;
      const x = uniform(-lim, lim); const y = uniform(-lim, lim);
      const d = Math.hypot(x - px, y - py);
      if (d < Math.max(minD * relax, clear) || (maxD && d > maxD)) continue;
      if (used.has(sq(x, y))) continue;
      if (zones.some(([zx, zy, zr]) => Math.hypot(x - zx, y - zy) < zr)) continue;
      // (9.1.0: ahead, behind and the sides are the way you face, in an event that turns.)
      if (attempt < 250 && !inDirection(...this._evRelDelta(x, y), direction)) continue;
      if (taken.some(([a, b]) => Math.hypot(x - a, y - b) < EVENT_ITEM_SPACING * relax)) continue;
      if (apart.some(([a, b, far]) => Math.hypot(x - a, y - b) < far * relax)) continue;
      return [x, y];
    }
    // A crowded room: the spot, out of a few dozen tried, farthest from everything
    // already there and outside the player's square.
    let best = null; let bestGap = -1.0;
    let least = this._eventFarSpot(); let leastIn = null;
    for (let i = 0; i < 200; i++) {
      const x = uniform(-lim, lim); const y = uniform(-lim, lim);
      if (Math.hypot(x - px, y - py) < clear || used.has(sq(x, y))) continue;
      const out = zones.length ? Math.min(...zones.map(([zx, zy, zr]) => Math.hypot(x - zx, y - zy) - zr)) : 99.0;
      if (out < 0) {
        if (leastIn === null || out > leastIn) { least = [x, y]; leastIn = out; }
        continue;
      }
      const gap = Math.min(99.0, ...taken.map(([a, b]) => Math.hypot(x - a, y - b)), ...apart.map(([a, b, far]) => Math.hypot(x - a, y - b) - far + EVENT_ITEM_SPACING));
      if (gap > bestGap) { best = [x, y]; bestGap = gap; }
    }
    // (10.0.22: the last resort is never inside a wall)
    return best !== null ? best : used.has(sq(...least)) && this._bOpenNear ? this._bOpenNear(...least) : least;
  },

  // The calling sound of a new item. With several recordings, each item picks one at
  // random; in the missions web 5.0.0 added, one that the fewest items out now are
  // using, so that as far as the recordings go round every item has a sound of its own.
  _eventPickBeacon() {
    let pool = [...(this.evBeacons && this.evBeacons.length ? this.evBeacons : [this.evBeacon])];
    if (pool.length > 1 && MISSIONS_3.includes(this.ev.mission)) {
      const count = (b) => this.evItems.filter((t) => t.beacon === b).length;
      const fewest = Math.min(...pool.map(count));
      pool = pool.filter((b) => count(b) === fewest);
    }
    return choice(pool);
  },

  _eventSpawnItem() {
    const it = this.ev.item;
    if (it.total && this.evSpawned >= it.total) return;
    const [x, y] = this._eventSpot(it.min_distance, it.max_distance, it.direction || 'anywhere');
    const th = new Thing(x, y);
    // Now and then a rare bonus item (never in sorting: no bin takes it).
    th.value = (it.bonus_chance && this.ev.mission !== 'sort' && random() < it.bonus_chance) ? 1 : 0;
    th.beacon = th.value ? this.evBonusBeacon : this._eventPickBeacon();
    if (this.ev.mission !== 'seek') th.channel = this.audio.play(th.beacon, { loops: -1, volume: 0.0 });
    this.evItems.push(th);
    this.evSpawned += 1;
    this._bItemSpawned(th);             // web 5.0.0: its fragment of the tune, and its glass case
  },

  // The corner farthest from the player: the one spot always well clear.
  _eventFarSpot() {
    const lim = this.arenaLimit - 3.0;
    const [px, py] = this.playerPos;
    return [px > 0 ? -lim : lim, py > 0 ? -lim : lim];
  },

  _eventHazardHome(respawn = false, hz = null) {
    const lim = this.arenaLimit - 3.0;
    const home = this.ev.mission === 'defend' ? 'edge' : (hz || this.ev.hazards).home;
    const [px, py] = this.playerPos;
    for (let i = 0; i < 100; i++) {
      let x; let y;
      if (home === 'corner') { x = choice([-lim, lim]); y = choice([-lim, lim]); }
      else if (home === 'edge') { const v = uniform(-lim, lim); [x, y] = choice([[v, -lim], [v, lim], [-lim, v], [lim, v]]); }
      else if (home === 'center') { x = uniform(-3, 3); y = uniform(-3, 3); }
      else { x = uniform(-lim, lim); y = uniform(-lim, lim); }
      // A middle start keeps no gap at the start of a run, but one coming back after
      // being shot down never lands on top of the player.
      const d = Math.hypot(x - px, y - py);
      if (d >= Math.min(EVENT_HAZARD_START_GAP, lim)) return [x, y];
      if (home === 'center' && !respawn) {
        // A sleeping guard in the middle starts just out of reach.
        if (this.ev && this.ev.mission === 'sneak' && d < EVENT_HAZARD_REACH + 0.5) continue;
        return [x, y];
      }
    }
    return this._eventFarSpot();
  },

  // kind: the settings of a second or third kind of creature (web 5.0.0); null for the
  // first kind. sounds: that kind's voices.
  _eventSpawnHazard(i = 0, th = null, kind = null, sounds = null) {
    const respawn = th !== null;
    if (respawn) kind = th.kind;
    let [x, y] = this._eventHazardHome(respawn || (this.evElapsed || 0.0) > 0.0, kind);
    [x, y] = this._bOpenNear(x, y);       // (web 5.0.0: never inside a wall)
    for (let n = 0; n < 40; n++) {
      // web 5.0.0: a creature that listens never settles on an item or beside one.
      if (!this._bCrowdsAnItem(x, y, kind)) break;
      [x, y] = this._eventHazardHome(true, kind);
      [x, y] = this._bOpenNear(x, y);
    }
    if (th === null) {
      th = new Thing(x, y);
      th.kind = kind;
      const voices = sounds || this.evHazardSounds;
      th.beacon = voices[i % voices.length];
      this.evHazards.push(th);
    }
    th.x = x; th.y = y; th.home = [x, y];
    th.age = 0.0;
    th.hits = 0; th.downFor = -1.0; th.goal = null;
    if (th.channel) th.channel.stop();
    th.channel = this.audio.play(th.beacon, { loops: -1, volume: 0.0 });
    th.note = null;
    if (respawn && this.ev && this.ev.mission === 'sneak') this._mSneakSound(th, this.mGuardAsleep());
    this._bCreatureReady(th);           // web 5.0.0: a listener settles, a thrower waits
    return th;
  },

  _eventMoveHazard(th, dt) {
    if (this._xMoves(th, dt)) return;           // web 5.0.0, turn the tables: with the power, they run from you
    const hz = th.kind || this.ev.hazards;      // (web 5.0.0: each kind of creature has its own settings)
    const [px, py] = this.playerPos;
    const lim = this.arenaLimit - 1.0;
    let beh = hz.behavior;
    if (th.kind || th.role) {
      // a second or third kind, or a chaser: never the mission's own
    } else if (this.ev.mission === 'sneak') {
      if (this.mGuardAsleep()) return;
      beh = 'hunt';
    } else if (this.ev.mission === 'defend') {
      // Straight for the treasure in the middle, a little faster each time one comes back.
      const dx = -th.x; const dy = -th.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.05) {
        const stepd = Math.min(d, (hz.speed + (this.mSpeedBonus || 0.0)) * EVENT_STEP * dt);
        th.x += dx / d * stepd;
        th.y += dy / d * stepd;
      }
      return;
    }
    if (th.role || BEHAVIORS_3.includes(beh)) {
      this._bMove(th, dt, hz, lim);           // web 5.0.0: a chaser, listener, runner, statue or thrower
      return;
    }
    let gx; let gy;
    if (beh === 'hunt') { gx = px; gy = py; }
    else if (beh === 'guard') {
      if (Math.hypot(px - th.home[0], py - th.home[1]) <= hz.react_distance) { gx = px; gy = py; }
      else [gx, gy] = th.home;
    } else {
      if (th.goal === null || Math.hypot(th.goal[0] - th.x, th.goal[1] - th.y) < 1.0) th.goal = [uniform(-lim, lim), uniform(-lim, lim)];
      [gx, gy] = th.goal;
    }
    // (speed is in steps a second. web 5.0.0: straight there in an open room, as it
    // always was, and by the passages in a walled one.)
    if (!this._bMoveToward(th, gx, gy, hz.speed * EVENT_STEP * dt, lim) && beh === 'wander') th.goal = null;
  },

  // Whether this event's laser never runs out (web 5.0.0, Windows 3.0.0).
  evUnlimited() {
    const wp = (this.ev && this.ev.weapon) || {};
    return !!(wp.enabled && wp.unlimited_shots);
  },

  // The shots as the voice says them: 5 shots, 1 shot, or unlimited shots.
  evShotsWords() {
    if (this.evUnlimited()) return 'Unlimited shots.';
    return `${this.evShots} shot${this.evShots === 1 ? '' : 's'}.`;
  },

  // Space: the laser, aimed exactly as in battle mode - whatever is centred between
  // your ears, nearest first, in front or behind.
  eventFire() {
    const ev = this.ev;
    if (ev && ev.mission === 'seek') { this.mPing(); return; }
    if (ev && ev.mission === 'fishing') { this.mCast(); return; }
    if (ev && ev.mission === 'rhythm') { this.mTap(); return; }
    if (ev && this._xFire()) return;        // web 5.0.0: the attack is the mission's own (a replay, a ping, a dig, its own shot)
    if (ev && this._bFire()) return;        // web 5.0.0: it smashed the glass case beside you, or threw a stone
    if (!ev || !ev.weapon.enabled) return;     // (11.9.0: no weapon, no click: see ../abyss.js)
    if (!this.evUnlimited()) {
      if (this.evShots <= 0) { this.audio.play('empty_click'); return; }
      this.evShots -= 1;
    }
    this.audio.play('laser');
    this._bNoise('shots', [...this.playerPos]);       // web 5.0.0: creatures that listen may hear it
    let best = null;
    for (const th of this.evHazards) {
      if (th.downFor >= 0) continue;
      // (9.1.0: across the way you face, in an event that turns; north wherever nothing turns.)
      const [dx, ahead] = this._rel([th.x, th.y]);
      const dist = Math.hypot(dx, ahead);
      const pan = dist > 0 ? dx / dist : 0.0;
      if (Math.abs(pan) < BATTLE_AIM_PAN || dist < 1.0) {
        if (best === null || dist < best[0]) best = [dist, th];
      }
    }
    // 6.0.0 (unified): with the laser on, every creature and every chaser can be shot,
    // whatever its own "can be shot" box says, because the laser is there to shoot them.
    if (best === null) return;
    const th = best[1];
    th.hits += 1;
    const hz = th.kind || ev.hazards;
    if (th.hits >= hz.hits_to_down) {
      th.downFor = 0.0;
      if (th.channel) { th.channel.stop(); th.channel = null; }
      if (!hz.respawn_seconds && this.evHazards.every((h) => h.downFor >= 0)) {
        // The last one down, and none comes back: the run may end at once, so the
        // explosion is heard now.
        this.audio.play('explosion', { at: [th.x, th.y] });
      } else {
        this._later(Math.min(0.4, best[0] / 60.0), 'explosion', [th.x, th.y]);
      }
      this._evDowned(hz);
    } else {
      this._later(Math.min(0.4, best[0] / 60.0), this.audio.has('guardian_hit') ? 'guardian_hit' : 'enemy_hit', [th.x, th.y]);
    }
  },

  // Whether Enter says the lives left. Russell's rule: whenever the player can lose a
  // life. 6.0.0 fix: the event's own rule (saysLives) only looked at creatures and at
  // the lives the run starts with; a trap that costs a life counts too, and so does an
  // extra life handed out in a one-life event.
  _evSaysLives() {
    const ev = this.ev;
    if (saysLives(ev)) return true;
    const lv = this.evLives === undefined ? 1 : this.evLives;
    if (lv > 1) this.evLivesShown = true;
    if ((ev.hazards.lives ?? 1) <= 1 && !this.evLivesShown) return false;
    const tr = ev.traps || {};
    if ((tr.count || 0) > 0 && tr.cost === 'life') return true;
    // A creature whose touch costs a life: the event's own rule, as if it had lives.
    return saysLives(Object.assign({}, ev, { hazards: Object.assign({}, ev.hazards, { lives: 2 }) }));
  },

  // One creature brought down: its points, and its own name for the end of the run
  // (6.0.0 fix: a ghost was counted and priced as the first kind).
  // (6.0.0 review fix) Whether every creature whose touch ends the run has been brought
  // down (the first, second and third kinds; a chaser comes afresh with the next smash,
  // so it is not counted). False if the run has none.
  _evEndersAllDown() {
    const first = this.ev.hazards;
    const enders = this.evHazards.filter((h) => h.role !== 'chaser' && (h.kind || first).on_touch === 'end_run');
    return enders.length > 0 && enders.every((h) => h.downFor >= 0);
  },

  _evDowned(hz) {
    this.evPoints += hz.points_for_down;
    this.evDowns = (this.evDowns || 0) + 1;
    this.evDownPoints = (this.evDownPoints || 0) + hz.points_for_down;
    const names = Object.assign({}, this.evDownNames || {});
    names[hz.name] = (names[hz.name] || 0) + 1;
    this.evDownNames = names;
  },

  // What the creatures brought down were worth, each at its own points.
  _evDownWorth() {
    if (this.evDownNames && Object.keys(this.evDownNames).length) return this.evDownPoints || 0;
    return (this.evDowns || 0) * this.ev.hazards.points_for_down;
  },

  // (11.5.0) A life lost and the run goes on: the voice says what is left, `whose` before it when they are not your own
  // ("Your friend has").
  _evSayLeft(n, whose = '') {
    if (!(n > 0)) return;
    this.tts.speak(whose ? `${whose} ${livesLeft(n)}` : livesLeft(n), { interrupt: true });
  },

  // '6 ghosts', or '2 beasts and 6 ghosts'.
  _evDownsWords() {
    const names = (this.evDownNames && Object.keys(this.evDownNames).length)
      ? this.evDownNames : { [this.ev.hazards.name]: this.evDowns || 0 };
    const bits = Object.entries(names).map(([name, n]) => `${n} ${name}${n === 1 ? '' : 's'}`);
    return bits.length === 1 ? bits[0] : bits.slice(0, -1).join(', ') + ' and ' + bits[bits.length - 1];
  },

  _eventUpdateHazards(dt) {
    const first = this.ev.hazards;
    for (const th of [...this.evHazards]) {
      const hz = th.kind || first;            // (web 5.0.0: each kind of creature has its own settings)
      if (th.downFor >= 0) {
        th.downFor += dt;
        if (this.ev.mission !== 'defend' && hz.respawn_seconds && th.downFor >= hz.respawn_seconds) this._eventSpawnHazard(0, th);
        continue;
      }
      this._eventMoveHazard(th, dt);
      const [left, right, dist] = this._battleLevels([th.x, th.y], hz.volume * this.mSleepingGain() * this._bGain(th, hz));
      if (th.channel) th.channel.setVolume(Math.min(1.0, left), Math.min(1.0, right), this._behind([th.x, th.y]));
      th.age += dt;
      if (dist < EVENT_HAZARD_REACH && this.evElapsed > EVENT_HAZARD_GRACE && th.age >= EVENT_HAZARD_COOLDOWN && !this.mHazardsHeld()
        && !this._bSafe()) {
        th.age = 0.0;
        if (this._xTouchHandled(th) || this.mTouchHandled(th) || this._bTouchHandled(th)) continue;
        this.audio.play('player_hit');
        this._mTouched();
        if (hz.on_touch === 'end_run') {
          this.evLives = (this.evLives === undefined ? 1 : this.evLives) - 1;
          if (this.evLives <= 0) {
            this.evCaughtBy = hz.name;
            this._eventFinish('caught');
            return true;
          }
          this._evSayLeft(this.evLives);     // (11.5.0: nothing was said until then)
        } else if (hz.on_touch === 'lose_time') {
          this.timeLeft -= hz.penalty;
          this.lastBeepSecond = -1;
        } else {
          // Taken from the points for items first, then from the points for staying alive.
          const take = Math.min(hz.penalty, this.evPoints);
          this.evPoints -= take;
          this.evAlivePoints = Math.max(0.0, this.evAlivePoints - (hz.penalty - take));
        }
        if (th.role === 'chaser' && hz.own_chaser) {
          // 6.0.0: a chaser with its own settings vanishes once it reaches you.
          if (th.channel) { th.channel.stop(); th.channel = null; }
          this.evHazards.splice(this.evHazards.indexOf(th), 1);
          continue;
        }
        // (11.9.0) A listener that has caught you rests again, somewhere away from you and the others. (Until then it was
        // thrown back still charging, and came for you again from there.)
        if (hz.behavior === 'listen' && !th.role && th.state) { this._bMoveListener(th, hz); continue; }
        // Thrown back, well clear of you, so one touch never becomes two.
        [th.x, th.y] = th.home;
        if (Math.hypot(th.x - this.playerPos[0], th.y - this.playerPos[1]) < EVENT_HAZARD_START_GAP) [th.x, th.y] = this._eventFarSpot();
      }
    }
    return false;
  },

  // ------------------------------------------------------------ background zones
  // Each zone's recording at its own spot: evenly round the room, and with five or
  // more, the last one in the middle.
  _eventStartZones(files) {
    this.evZones = [];
    const lim = this.arenaLimit;
    const ring = files.length <= 4 ? files : files.slice(0, -1);
    files.forEach((f) => {
      const name = this.loadEventRecording(f, 'amb');
      if (!name) return;
      let x; let y;
      if (ring.includes(f) && files.length > 1) {
        const ang = 2 * Math.PI * ring.indexOf(f) / ring.length + Math.PI / 4;
        x = 0.65 * lim * Math.cos(ang); y = 0.65 * lim * Math.sin(ang);
      } else { x = 0.0; y = 0.0; }
      const th = new Thing(x, y);
      th.channel = this.audio.play(name, { loops: -1, volume: 0.0, fadeMs: 400 });
      th.value = 0.0;
      const pair = this.audio.entries.get(name); const secs = pair && pair.dry && pair.dry.frames ? pair.dry.frames / 44100 : 0;
      if (th.channel && this.evZones.length < ZONE_TWINS && ownMoment(name, secs)) th.extra = this.audio.play(name, { loops: -1, volume: 0.0, fadeMs: 400, offset: secs / 2 });
      this.evZones.push(th);
    });
    this._eventUpdateZones(10.0);
  },

  _eventUpdateZones(dt) {
    const zones = this.evZones || [];
    if (!zones.length) return;
    const [px, py] = this.playerPos;
    const reach = ZONE_REACH * this.arenaLimit;
    const weights = zones.map((th) => Math.max(0.0, 1.0 - Math.hypot(th.x - px, th.y - py) / reach));
    const norm = Math.sqrt(weights.reduce((s, w) => s + w * w, 0)) || 1.0;
    const a = Math.min(1.0, dt / ZONE_SMOOTH);
    zones.forEach((th, i) => {
      const target = Math.min(1.0, ZONE_LEVEL * (this.ev.zones_volume === undefined ? 1.0 : this.ev.zones_volume) * weights[i] / norm);
      th.value += (target - th.value) * a;
      // (10.0.0, Russell, 22 December 2026) A zone is heard from its own spot in the room, all the way round you, and
      // sweeps round as you turn. Until then it always sounded in front of you, leaning a little to its side. Its way from
      // you is eased, so that walking through the middle of one does not make it jump from one side to the other.
      const dx = th.x - px; const dy = th.y - py;
      const d = Math.hypot(dx, dy);
      if (d > ZONE_NEAR || !th.way) {
        const to = d > 1e-6 ? [dx / d, dy / d] : [0, -1];
        const w = th.way ? [th.way[0] + (to[0] - th.way[0]) * a, th.way[1] + (to[1] - th.way[1]) * a] : to;
        const n = Math.hypot(w[0], w[1]);
        th.way = n > 0.05 ? [w[0] / n, w[1] / n] : to;
      }
      if (!th.channel) return;
      if (!th.extra) { th.channel.atRel = th.way; th.channel.setVolume(th.value, th.value); return; }
      th.half = Math.max(ZONE_SPREAD[0], Math.min(ZONE_SPREAD[1], Math.atan2(ZONE_WIDE * this.arenaLimit, d)));
      const c = Math.cos(th.half); const s = Math.sin(th.half); const [wx, wy] = th.way; const v = th.value * ZONE_TWIN_LEVEL;
      th.channel.atRel = [wx * c + wy * s, wy * c - wx * s]; th.channel.setVolume(v, v);
      th.extra.atRel = [wx * c - wy * s, wy * c + wx * s]; th.extra.setVolume(v, v);
    });
  },

  // ------------------------------------------------------------ the decoys mission
  // The real and fake sounds of a decoys event, made once and kept: for every
  // recording in the item's set, real copies and a warped fake of each, named for the
  // event's room. The recordings themselves are never changed.
  _decoyPool(ev) {
    const it = ev.item;
    const room = ['cathedral', 'hall', 'lab', 'tower', 'battle'].includes(ev.room) ? ev.room : 'open';
    const files = (it.beacon_set && it.beacon_set.length) ? [...it.beacon_set] : (it.beacon_file ? [it.beacon_file] : []);
    const sources = [];
    for (const f of files) {
      const got = this.evRecordings && this.evRecordings[stemOf(f)];
      // (6.0.0 fix) a mono copy, like every other looping event sound, so a bell can be centred
      if (got) sources.push([stemOf(f), monoCopy(this.audio.ctx, got.dry)]);
    }
    if (!sources.length) {
      // No recordings: the item theme's own sound.
      const base = this.audio.buffers.get(`dry:event_beacon_${it.theme}`) || this.audio.buffers.get('dry:event_beacon_bell');
      if (base) sources.push([`theme_${it.theme}`, base]);
    }
    const strength = ev.decoys.distortion;
    const every = ev.decoys.ring_every_seconds;
    const real = []; const fake = [];
    this.evNotes = {}; this.evBellLong = {};     // (11.7.0) each copy's length, from strike to strike
    const draws = this._eventWarpDraws();
    for (const [stem, buf] of sources) {
      this.evNotes[stem] = [[], []];
      let arr = null;
      const src = () => (arr || (arr = fromBuffer(buf)));
      const seed = draws[stem] || [105, 425, 5.5, 8.0];
      if (every) {
        // Every bell strikes once a period, real and false alike.
        let one = null;
        for (const kind of ['real', 'fake']) {
          const name = `event_room_${room}_beacon_${kind}_${stem}_every${Math.trunc(every * 100)}` + (kind === 'fake' ? `_${Math.trunc(strength * 100)}` : '');
          if (!this.audio.has(name)) {
            one = one || ringPeriodCopy(src(), every);
            addMade(this.audio, name, kind === 'real' ? one : warpCopy(one, strength, seed));
          }
          this.evBellLong[name] = every;
          (kind === 'real' ? real : fake).push(name);
          this.evNotes[stem][kind === 'real' ? 0 : 1].push(name);
        }
        continue;
      }
      DECOY_GAPS.forEach((gap, gi) => {
        for (const kind of ['real', 'fake']) {
          const name = `event_room_${room}_beacon_${kind}_${stem}_${gi}` + (kind === 'fake' ? `_${Math.trunc(strength * 100)}` : '');
          if (!this.audio.has(name)) {
            const a = kind === 'real' ? src() : warpCopy(src(), strength, seed);
            addMade(this.audio, name, padded(a, gap));
          }
          this.evBellLong[name] = buf.duration + gap;
          (kind === 'real' ? real : fake).push(name);
          this.evNotes[stem][kind === 'real' ? 0 : 1].push(name);
        }
      });
    }
    return [real, fake];
  },

  // The four numbers the desktop's warp_copy draws for each recording, from the pack.
  _eventWarpDraws() {
    if (this._warpDraws) return this._warpDraws;
    // Read from the pack when the sounds were loaded (AudioEngine.load).
    this._warpDraws = this.audio.warpDraws || {};
    return this._warpDraws;
  },

  _decoyCounts() {
    const dc = this.ev.decoys;
    const n = this.evLevel - 1;
    return [Math.min(dc.real_most, dc.real_first_level + dc.real_per_level * n),
      Math.min(dc.fakes_most, dc.fakes_first_level + dc.fakes_per_level * n)];
  },

  // How many times each real one must be rung on this level.
  _decoyRings() {
    const dc = this.ev.decoys;
    if (this.evRingsLevel === this.evLevel) return this.evRingsNow;
    let n;
    if (this.evLevel <= 1) n = dc.rings_first_level;
    else if (dc.rings_random) n = (this.evRingsNow === undefined ? dc.rings_first_level : this.evRingsNow) + randint(0, dc.rings_per_level);
    else n = dc.rings_first_level + dc.rings_per_level * (this.evLevel - 1);
    this.evRingsNow = Math.max(1, Math.min(dc.rings_most, n));
    this.evRingsLevel = this.evLevel;
    return this.evRingsNow;
  },

  // A real bell takes a recording (a note) of its own, never the one in `avoid`.
  _decoyGiveNote(th, avoid = null) {
    const notes = Object.keys(this.evNotes || {});
    const pool = notes.filter((n) => n !== avoid);
    const options = pool.length ? pool : notes;
    if (options.length) {
      th.note = choice(options);
      th.beacon = choice(this.evNotes[th.note][0]);
    } else {
      th.beacon = choice(this.evRealPool);
    }
  },

  // With fakes_match_real, the fakes become warped copies of the notes the real bells
  // are ringing now, shared out among them.
  _decoyFakesFollow(delay = true) {
    if (!(this.ev.decoys.fakes_match_real && this.evItems.length)) return;
    const notes = [];
    for (const th of this.evItems) {
      if (th.note && !notes.includes(th.note) && ((this.evNotes[th.note] || [[], []])[1]).length) notes.push(th.note);
    }
    if (!notes.length) return;
    const owner = new Map();
    for (const note of notes) for (const name of this.evNotes[note][1]) owner.set(name, note);
    const cnt = Object.fromEntries(notes.map((n) => [n, 0]));
    const moving = [];
    const on = new Map();                 // fake -> the note it copies
    for (const th of this.evFakes) {
      const note = owner.get(th.beacon);
      if (note !== undefined && note in cnt) { cnt[note] += 1; on.set(th, note); }
      else moving.push(th);
    }
    const minBy = (arr, key) => arr.reduce((b, x) => (key(x) < key(b) ? x : b));
    const cmp = (nn) => cnt[nn] * 1000 + notes.indexOf(nn);
    for (const th of moving) {
      const note = minBy(notes, cmp);
      cnt[note] += 1;
      on.set(th, note);
    }
    // Shared out: while a rung note has no look-alike and another has two or more,
    // one of those moves over.
    for (;;) {
      const empty = notes.filter((nn) => cnt[nn] === 0);
      const rich = notes.reduce((b, x) => (cnt[x] > cnt[b] ? x : b));
      if (!empty.length || cnt[rich] < 2) break;
      const th = [...this.evFakes].reverse().find((f) => on.get(f) === rich);
      cnt[rich] -= 1;
      cnt[empty[0]] += 1;
      on.set(th, empty[0]);
      if (!moving.includes(th)) moving.push(th);
    }
    for (const th of moving) {
      const note = on.get(th);
      const nw = choice(this.evNotes[note][1]);
      if (th.channel) { th.channel.stop(); th.channel = null; }
      th.beacon = nw;
      th.wait = [delay ? DECOY_RING_PAUSE : 0.0, DECOY_START_SPREAD];
    }
  },

  // (11.7.0) The moment each waiting bell starts (its `wait`): the real ones first, clear of the false ones that ring on, then the false
  // ones, each clear of every real one. Only bells of the same length matter: others drift past one another. With more real ones than
  // there is room for, the moment farthest from them all.
  _decoyTimes() {
    const now = this.evBellClock || 0.0;
    const start = (th, others) => {
      const [least, more] = th.wait; const long = this.evBellLong[th.beacon] || 0;
      const same = long ? others.filter((o) => Math.abs((this.evBellLong[o.beacon] || 0) - long) < 0.02) : [];
      const want = Math.min(DECOY_STRIKE_APART, long / 4);
      let best = 0.0; let bestGap = -1.0;
      for (let i = 0; i < 60; i++) {
        // (A real one rung starts as its pause ends, or, if that would be with a false one, a moment later.)
        const wait = least + (more ? uniform(0.0, more) : i ? uniform(0.0, long) : 0.0);
        const gap = Math.min(long, ...same.map((o) => { const d = (((now + wait - o.from) % long) + long) % long; return Math.min(d, long - d); }));
        if (gap > bestGap) { best = wait; bestGap = gap; }
        if (gap >= want) break;
      }
      th.wait = null; th.age = -best; th.from = now + best;
    };
    for (const th of this.evItems) if (th.wait) start(th, this.evFakes.filter((f) => !f.wait));
    for (const th of this.evFakes) if (th.wait) start(th, this.evItems);
  },
  // (11.7.0) Where the real ones may not be: near a false one.
  _decoyApart() { return this.evFakes.map((f) => [f.x, f.y, DECOY_FAKE_APART]); },

  _decoyClear() {
    const exits = [this.evExit, this.evDarkExit].filter((e) => e);
    for (const th of [...this.evItems, ...this.evFakes, ...exits]) {
      for (const ch of [th.channel, th.extra]) { try { if (ch) ch.stop(); } catch (e) { /* gone */ } }
    }
    this.evItems = []; this.evFakes = []; this.evExit = null; this.evDarkExit = null;
  },

  // Lay out a level: the real ones and the fakes, ringing in their own time.
  _decoyLevel() {
    const it = this.ev.item; const dc = this.ev.decoys;
    this._decoyClear();
    const [realN, fakeN] = this._decoyCounts();
    const rings = this._decoyRings();
    this.evLevelNeed = realN * rings;
    this.evLevelFound = 0;
    for (let i = 0; i < fakeN; i++) {
      const th = new Thing(...this._eventSpot(dc.fake_closest, 0));
      th.beacon = choice(this.evFakePool);
      th.wait = [0.0, DECOY_START_SPREAD];
      this.evFakes.push(th);
    }
    for (let i = 0; i < realN; i++) {
      const th = new Thing(...this._eventSpot(it.min_distance, it.max_distance, it.direction || 'anywhere', this._decoyApart()));
      this._decoyGiveNote(th);
      th.hits = rings;
      th.wait = [0.0, DECOY_START_SPREAD];
      this.evItems.push(th);
    }
    this._decoyFakesFollow(false);
    this._decoyTimes();
    // Level 1 is described in the Events menu, so the run starts in silence. Each level
    // after says only how many rings (or real ones) it asks for.
    if (dc.announce_levels && this.evLevel > 1) {
      let said;
      if (rings > 1 || (dc.rings_random && realN === 1)) said = rings === 1 ? 'Ring once.' : `Ring ${rings} times.`;
      else said = `Find ${realN} real ${realN === 1 ? it.name : it.plural}.`;
      // (6.1.0) During the climb up to this level it waits, to be said just before the
      // climb ends (see updateEventMode).
      if (this.evClimbHold > CLIMB_SAY_BEFORE) this.evClimbSay = said;
      else this.tts.speak(said);
    }
  },

  // Start a bell when its moment comes, and keep its place in the room.
  _decoySound(th, gain) {
    if (th.channel === null) {
      th.age += this._evDt;
      if (th.age >= 0) th.channel = this.audio.play(th.beacon, { loops: -1, volume: 0.0 });
    }
    const [left, right, dist] = this._battleLevels([th.x, th.y], gain);
    if (th.channel) th.channel.setVolume(left, right, this._behind([th.x, th.y]));
    return dist;
  },

  // Returns true if the run has ended.
  _decoyUpdate(dt) {
    const it = this.ev.item; const dc = this.ev.decoys;
    this._evDt = dt; this.evBellClock = (this.evBellClock || 0.0) + dt;
    for (const th of [...this.evFakes]) {
      this._decoySound(th, it.volume);
      if (this.evSteppedOnto([th.x, th.y], EVENT_REACH, true)) {      // (9.1.7: a danger, only in its own square)
        // A false one: the run is over. Its own warped ring sounds once more, right
        // beside you, under the hit.
        this._eventFinish('fake');
        this.audio.play(th.beacon, { volume: 1.0 });
        this.audio.play('player_hit');
        return true;
      }
    }
    for (const th of [...this.evItems]) {
      this._decoySound(th, it.volume);
      if (this.evSteppedOnto([th.x, th.y], EVENT_REACH)) {
        if (th.channel) { th.channel.stop(); th.channel = null; }
        this.audio.play(this.evPickup, { at: this._ahead() });     // (11.5.1, Russell: the bell's chord "in front of you")
        this.evCollected += 1;
        this.evLevelFound += 1;
        this.evPoints += it.points;
        th.hits -= 1;
        if (th.hits > 0) {
          // Rung, but not done: it falls quiet, then rings from somewhere new with
          // another note, and the fakes take up that note too.
          [th.x, th.y] = this._eventSpot(it.min_distance, it.max_distance, 'anywhere', this._decoyApart());
          this._decoyGiveNote(th, th.note);
          th.wait = [DECOY_RING_PAUSE, 0.0];
          this._decoyFakesFollow();
          this._decoyTimes();
          continue;
        }
        this.evItems.splice(this.evItems.indexOf(th), 1);
        if (this.evItems.length) { this._decoyFakesFollow(); this._decoyTimes(); }
        else this._decoyOpenExit();
      }
    }
    const dark = this.evDarkExit;
    if (dark) {
      const [left, right] = this._battleLevels([dark.x, dark.y], 0.9 * (dc.dark_exit_volume === undefined ? 1.0 : dc.dark_exit_volume));
      if (dark.channel) dark.channel.setVolume(left, right, this._behind([dark.x, dark.y]));
      if (this.evSteppedOnto([dark.x, dark.y], EVENT_REACH, true)) {      // (9.1.7: a danger, only in its own square)
        this._eventFinish('dark');
        return true;
      }
    }
    const ex = this.evExit;
    if (ex) {
      const [left, right] = this._battleLevels([ex.x, ex.y], 0.9);
      for (const [ch, g] of [[ex.channel, 1.0], [ex.extra, 0.8]]) if (ch) ch.setVolume(left * g, right * g, this._behind([ex.x, ex.y]));
      if (this.evSteppedOnto([ex.x, ex.y], EVENT_REACH)) {
        this.evPoints += dc.points_per_level;
        this.evLevelsDone += 1;
        if (this._bEndingReached(this.evLevelsDone)) return true;      // web 5.0.0: the run's last one, by its ending (blocks.js)
        this.evLevel += 1;
        this._evClimb();
        this._decoyLevel();
      }
    }
    return false;
  },

  // Every real one found: the way out opens. On some levels a second, false way
  // opens too, with its own sound, and walking through it ends the run.
  _decoyOpenExit() {
    const dc = this.ev.decoys;
    const th = new Thing(...this._eventSpot(DECOY_EXIT_GAP, 0));
    let sound = 'exit_morse';
    if (dc.exit_sound !== 'exit_morse') sound = this.loadEventRecording(dc.exit_sound, 'beacon') || 'exit_morse';
    th.channel = this.audio.play(sound, { loops: -1, volume: 0.0 });
    if (dc.exit_shimmer) th.extra = this.audio.play('event_beacon_shimmer', { loops: -1, volume: 0.0 });
    this.evExit = th;
    this.evDarkExit = null;
    if (dc.dark_exit_chance > 0 && this.evLevel >= dc.dark_exit_first_level && random() < dc.dark_exit_chance) {
      const darkSound = this.loadEventRecording(dc.dark_exit_sound, 'beacon');
      if (darkSound) {
        // Right beside the way out, on the player's side of it: two steps in front of
        // it, toward where the player stands as the exits open.
        const [px, py] = this.playerPos;
        const dx = px - th.x; const dy = py - th.y;
        const d = Math.hypot(dx, dy) || 1.0;
        const lim = Math.max(3.0, this.arenaLimit - 1.0);
        let gx = Math.max(-lim, Math.min(lim, th.x + dx / d * DECOY_DARK_GUARD));
        let gy = Math.max(-lim, Math.min(lim, th.y + dy / d * DECOY_DARK_GUARD));
        [gx, gy] = this._eventFreeSquareNear(gx, gy, lim);
        const dark = new Thing(gx, gy);
        dark.channel = this.audio.play(darkSound, { loops: -1, volume: 0.0 });
        this.evDarkExit = dark;
      }
    }
    // Nothing is said: the player hears the way out open.
  },

  // The nearest spot to (x, y) whose square holds nothing yet and is not the player's own.
  _eventFreeSquareNear(x, y, lim) {
    const things = [...this.evItems, ...this.evCredits, ...(this.evFakes || []), ...[this.evExit].filter((t) => t)];
    const used = new Set(things.map((t) => sq(t.x, t.y)));
    const [px, py] = this.playerPos;
    let best = null;
    for (let i = -4; i <= 4; i++) {
      for (let j = -4; j <= 4; j++) {
        const cx = Math.max(-lim, Math.min(lim, x + i * EVENT_REACH));
        const cy = Math.max(-lim, Math.min(lim, y + j * EVENT_REACH));
        if (used.has(sq(cx, cy))) continue;
        if (Math.abs(cx - px) <= EVENT_SQUARE_HALF * 1.5 && Math.abs(cy - py) <= EVENT_SQUARE_HALF * 1.5) continue;
        const d = Math.hypot(cx - x, cy - y);
        if (best === null || d < best[2]) best = [cx, cy, d];
      }
    }
    return best ? [best[0], best[1]] : [x, y];
  },

  // T in an event: the clock, or that there is none.
  eventClockReport() {
    if (this.evClock === undefined || this.evClock) this.tts.speak(timeLeftLine(this.timeLeft));
    else this.tts.speak('There is no clock in this event.');
  },

  _eventSpawnCredit() {
    const tc = this.ev.time_credits;
    const value = choices(tc.values, tc.weights);
    const ranks = [...new Set(tc.values)].sort((a, b) => a - b);
    const i = ranks.indexOf(value);
    const tier = Math.min(i, CREDIT_TIERS - 1) + 1;
    const [x, y] = this._eventSpot(tc.min_distance, 0);
    const th = new Thing(x, y);
    th.value = value;
    // (9.1.50) The three beacons of every mode, unless the event has more values than three: then the events' own six.
    th.beacon = ranks.length <= CREDIT_BEACONS.length ? creditBeacon(value, ranks) : `credit_beacon_event_${tier}`; th.pickup = `credit_coins_${tier}`;
    th.channel = this.audio.play(th.beacon, { loops: -1, volume: 0.0 });
    this.evCredits.push(th);
  },

  // 6.0.0: the climb up the stairs to the next level, room or round. The next one is
  // laid out at once, but heard only when the climb has finished and a moment more:
  // until then every creature, item and thing in the room is silent (each is levelled
  // again on the first update after the pause), the clock waits and the player cannot
  // move. The air keeps playing throughout.
  _evClimb() {
    this.audio.play('stairs_climb');
    const e = this.audio.entries && this.audio.entries.get('stairs_climb');
    this.evClimbHold = Math.min(1.5, e && e.dry ? e.dry.frames / 44100 : 0.8) + 0.5;
    this._evHush();
  },

  // Every creature, item and thing in the room falls silent; the air plays on. (6.0.0
  // fix: also the time credits and the further missions' things, and it is done on
  // every update of the pause, so nothing laid out after the climb began, the next
  // room's cases and creatures, is heard through it.)
  _evHush() {
    let things = [...(this.evHazards || []), ...(this.evItems || []), ...(this.evCredits || []),
      ...(this.xThings || [])];
    try { things = things.concat(this._mAllThings()); } catch (err) { /* not set up */ }
    things = things.concat(this.bTraps || [], this.bSafes || [], this.bPorts || [], this.bChests || [],
      this.bSupplies || [], this.bRefills || [], this.bStones || [],
      [this.bShelter, this.bExit, this.evExit].filter((t) => t));
    for (const th of things) {
      for (const ch of [th.channel, th.extra]) {
        if (ch && ch.setVolume) { try { ch.setVolume(0, 0); } catch (err) { /* stopped */ } }
      }
    }
  },

  // A climb began in this update: the rest of it waits, and what was laid out for the
  // next room is silent (6.0.0 fix).
  _evClimbing() {
    if (this.ev && this.state === 'event' && this.evClimbHold > 0) {
      this._evHush();
      return true;
    }
    return false;
  },

  updateEventMode(dt) {
    if (this.isPaused || !this.ev) return;
    const ev = this.ev;
    if (this.evClimbHold > 0) {
      // 6.0.0: the pause after a climb. The air keeps playing; everything else waits.
      this.evClimbHold -= dt;
      if (this.evClimbSay && this.evClimbHold <= CLIMB_SAY_BEFORE) {
        const said = this.evClimbSay;
        this.evClimbSay = null;
        this.tts.speak(said);
      }
      this._eventUpdateZones(dt);
      this._evHush();
      return;
    }
    if (this.evAim) { if (this.evAim.seen) this.evAim.past = true; this.evAim.seen = true; }     // (10.0.4: evWalkedUpTo)
    this.evElapsed += dt;
    if (dt > 0) this.evUpdatedAt = performance.now() / 1000;
    this._eventUpdateZones(dt);
    // The clock, if the event has one.
    // (10.0.12, Russell: the game's one rule for every clock, js/clock.js. Every minute is called, unless the event is set to
    // call none, and thirty seconds always; the last fifteen beep, and five are counted, unless its countdown is set to none.)
    if (this.evClock) {
      const before = this.timeLeft; this.timeLeft -= dt;
      clockCalls(this, this, before, this.timeLeft, { quiet: !ev.clock.announce_every_seconds, beeps: !!ev.clock.countdown_seconds });
    }
    if (this.evClock && this.timeLeft <= 0) {
      this._eventFinish(ev.mission === 'survive' ? 'survived' : 'time');
      return;
    }
    if (this._bUpdate(dt)) return;          // web 5.0.0: the building blocks' own work (blocks.js) ended the run
    if (this._evClimbing()) return;         // (6.0.0 fix) a climb began: the next room waits, silent and still
    if (ev.mission === 'survive') this.evAlivePoints += ev.survive.points_per_second * dt;
    if (this.evHazards.length && this._eventUpdateHazards(dt)) return;
    if (this.evEndsByCreaturesOnly && this._evEndersAllDown()) {
      this._eventFinish('all_down');
      return;
    }
    if (this.evClock && this.timeLeft <= 0) {
      this._eventFinish(ev.mission === 'survive' ? 'survived' : 'time');
      return;
    }
    if (ev.mission === 'decoys') {
      if (this._decoyUpdate(dt) || this._evClimbing()) return;
      this._eventUpdateCredits(dt);
      return;
    }
    if (this.NEW_MISSIONS.includes(ev.mission)) {
      if (this._mUpdate(dt) || this._evClimbing() || !this.ev) return;     // (10.0.21: !this.ev, a Daily Memory day's third wrong pad ended the run inside _mUpdate, and the next line threw)
      if (this._mUsesOwnItems()) {
        this._eventUpdateCredits(dt);
        return;
      }
    }
    if (this.MORE.includes(ev.mission)) {
      if (this._xUpdate(dt) || this._evClimbing()) return;   // web 5.0.0: one of the 25 further missions ended the run
      if (this.X_OWN.includes(ev.mission)) {
        this._eventUpdateCredits(dt);
        return;
      }
    }
    // The items.
    const it = ev.item;
    for (const th of [...this.evItems]) {
      const [left, right] = this._battleLevels([th.x, th.y], it.volume);
      if (th.channel) th.channel.setVolume(left, right, this._behind([th.x, th.y]));
      // (web 5.0.0: an item locked in a glass case is not taken by walking onto it;
      // the case is smashed with the attack. See blocks.js.)
      if (!th.cased && this.evSteppedOnto([th.x, th.y], EVENT_REACH)) {
        if (this._eventTakeItem(th)) return;
      }
    }
    if (ev.mission === 'steps' && this.mStepsLeft <= 0) {
      // Out of steps: judged here, after the items, so a last step that lands on one
      // still collects it (and the steps it brings).
      this._eventFinish('no_steps');
      return;
    }
    this._eventUpdateCredits(dt);
  },

  // Collect an ordinary item: walked onto, or (web 5.0.0) in a glass case that has
  // just been smashed. True if that was the last one, so the run has ended or a new
  // level has begun.
  _eventTakeItem(th, smashed = false) {
    const ev = this.ev; const it = ev.item;
    if (th.channel) th.channel.stop();
    if (this.evItems.includes(th)) this.evItems.splice(this.evItems.indexOf(th), 1);
    // (web 5.0.0: an item that is a musical fragment plays its own notes.)
    this.audio.play(th.frag || (th.value ? this.evBonusPickup : this.evPickup), { at: smashed ? [th.x, th.y] : this._ahead() });     // (11.5.1; 11.5.2, Russell: "don't modify glass cases": from a smashed one, where it was)
    this.evCollected += 1;
    this.evPoints += th.value ? it.bonus_points : it.points;
    this.evBonuses = (this.evBonuses || 0) + (th.value ? 1 : 0);
    if (ev.mission === 'steps') this._mStepsCollected();
    this._bItemTaken(th);
    if (this._xItemTaken(th)) return true;
    if (it.total && this.evCollected >= it.total) {
      this.evPoints += it.all_found_bonus;
      this.evTimeBonus = Math.trunc(Math.max(0, this.timeLeft)) * it.time_bonus;
      this.evPoints += this.evTimeBonus;
      this._eventFinish('all');
      return true;
    }
    this._eventSpawnItem();
    return false;
  },

  // The time credits: laid out, collected, and gone again if they wait too long.
  _eventUpdateCredits(dt) {
    const tc = this.ev.time_credits;
    if (!tc.enabled) return;
    this.evCreditTimer -= dt;
    if (this.evCreditTimer <= 0) {
      this.evCreditTimer = tc.every_seconds;
      if (this.evCredits.length < tc.max_at_once) this._eventSpawnCredit();
    }
    for (const th of [...this.evCredits]) {
      th.age += dt;
      if (tc.lasts_seconds && th.age >= tc.lasts_seconds) {
        if (th.channel) th.channel.stop();
        this.evCredits.splice(this.evCredits.indexOf(th), 1);
        continue;
      }
      const [left, right] = this._battleLevels([th.x, th.y], EVENT_CREDIT_GAIN);
      if (th.channel) th.channel.setVolume(left, right, this._behind([th.x, th.y]));
      if (this.evSteppedOnto([th.x, th.y], EVENT_REACH)) {
        if (th.channel) th.channel.stop();
        this.evCredits.splice(this.evCredits.indexOf(th), 1);
        this.timeLeft += th.value;
        this.audio.play(th.pickup);
        this.lastBeepSecond = -1;
      }
    }
  },

  // (9.1.4, Russell, 14 December 2026) The end of an event's report: the event's own last words, then, in an
  // event that turns, the way you face ("Facing north."), as the walking modes' reports end. Some missions speak
  // in compass directions (the Treasure Map: "three steps north, two east"), and events have turned since 9.1.0.
  // Reflex and Dance do not turn: nothing is added there.
  _evReportTail() { return this._bStatusExtra() + this._facingTail(); },

  eventStatusReport() {
    const it = this.ev.item;
    if (this.MORE.includes(this.ev.mission)) {
      let msg = this._xStatus();
      if (this._evSaysLives()) {
        // These missions may have lives of their own: tell the two apart.
        const lv = this.evLives === undefined ? 1 : this.evLives;
        msg = msg.trimEnd() + ` ${lv} li${lv === 1 ? 'fe' : 'ves'} left against the ${this.ev.hazards.name}s.`;
      }
      if (this.evClock) msg += ` ${timeLeftLine(this.timeLeft)}`;
      this.tts.speak((msg + this._evReportTail()).trim(), { interrupt: true });
      return;
    }
    if (this.NEW_MISSIONS.includes(this.ev.mission)) {
      let msg = this._mStatus() || '';
      // How many are left, in the missions that end at a set total and whose own
      // report does not already say so (unless the event keeps it secret).
      const m = this.ev.mission;
      const done = { bomb: this.mDefused || 0, relay: this.mCheckpoints || 0 }[m] ?? this.evCollected;
      if (['sneak', 'rescue', 'herd', 'fishing', 'steps', 'sort', 'whack', 'bomb', 'relay', 'hunt', 'escape', 'defend'].includes(m)
          && it.total && !it.hide_left && !msg.includes('left to find')
          && (it.at_once || !['hunt', 'escape', 'defend'].includes(m))) {
        const what = m === 'relay' ? 'left to reach' : 'left to find';
        msg = msg.trimEnd() + ` ${Math.max(0, it.total - done)} ${what}.`;
      }
      if (this.evClock) msg += ` ${timeLeftLine(this.timeLeft)}`;
      this.tts.speak((msg + this._evReportTail()).trim());
      return;
    }
    if (this.ev.mission === 'decoys') {
      let msg;
      if (this._decoyRings() > 1) {
        msg = `Level ${this.evLevel}. ${this.evLevelFound} of ${this.evLevelNeed} rings of the real ${it.name}.`;
      } else {
        const word = this.evLevelNeed === 1 ? it.name : it.plural;
        msg = `Level ${this.evLevel}. ${this.evLevelFound} of ${this.evLevelNeed} real ${word} found.`;
      }
      msg += ` ${pts(this.evPoints)}.`;
      if (this.evExit) msg += ' The way out is open.';
      if (this.ev.weapon.enabled) msg += ' ' + this.evShotsWords();
      if (this._evSaysLives()) {
        const lv = this.evLives === undefined ? 1 : this.evLives;
        msg += ` ${lv} li${lv === 1 ? 'fe' : 'ves'} left.`;
      }
      if (this.evClock) msg += ` ${timeLeftLine(this.timeLeft)}`;
      this.tts.speak(msg + this._evReportTail());
      return;
    }
    const n = this.evCollected;
    const word = n === 1 ? it.name : it.plural;
    const p = this.evPoints + Math.trunc(this.evAlivePoints);
    let msg = it.at_once ? `${n} ${word}, ${pts(p)}.` : `${pts(p)}.`;
    if (it.total && it.at_once && !it.hide_left) msg += ` ${it.total - n} left to find.`;
    if (this.ev.weapon.enabled) msg += ' ' + this.evShotsWords();
    const up = this.evHazards.filter((h) => h.downFor < 0);
    if (this.ev.hazards.count) {
      const name = this.ev.hazards.name;
      msg += ` ${up.length} ${name}${up.length === 1 ? '' : 's'} about.`;
    }
    if (this._evSaysLives()) {
      // 6.0.0: said whenever a touch can cost a life, even when every creature
      // comes from a smashed case (The Jewel Heist), from the start of the run.
      const lv = this.evLives === undefined ? 1 : this.evLives;
      msg += ` ${lv} li${lv === 1 ? 'fe' : 'ves'} left.`;
    }
    if (this.evClock) msg += ` ${timeLeftLine(this.timeLeft)}`;
    this.tts.speak(msg + this._evReportTail());
  },

  _eventStopAll() {
    const all = [...(this.evItems || []), ...(this.evCredits || []), ...(this.evHazards || []), ...(this.evFakes || []),
      ...(this.evZones || []), ...(this.evDarkExit ? [this.evDarkExit] : []), ...(this.evExit ? [this.evExit] : [])];
    for (const th of all) {
      try {
        if (th.channel) th.channel.stop();
        if (th.extra) th.extra.stop();
      } catch (e) { /* gone */ }
    }
    this.evItems = []; this.evCredits = []; this.evHazards = [];
    this.evFakes = []; this.evExit = null; this.evDarkExit = null;
    this.evZones = [];
    this._mStopAll();
    this._bStopAll();
    this._xStopAll();
    if (this._bStageTurn) return;       // web 5.0.0: a new stage of the same run keeps its recordings
    // Web only: let go of the long recordings unpacked for this run.
    // The end sound is about to play (the game over's message plays it), so it is
    // kept until it has started; then it goes too.
    const endName = this._evFinishing ? this.evEndSound : null;
    for (const name of this.evHeld || []) {
      this.audio.pins.delete('event:' + name);
      this.audio.pins.delete('event-dull:' + name);
      if (name === endName) continue;
      this.audio._releaseWets(name);
      const pair = this.audio.entries.get(name);
      if (pair && pair.dry && pair.dry.frames > 44100 * 6) {
        this.audio.buffers.delete('dry:' + name);
        if (pair.dull && !pair.dull.made) this.audio.buffers.delete('dull:' + name);
      }
    }
    this.evHeld = [];
    this.evRecordings = null;
  },

  // The run is over: the game's own game over (which stops every sound, and calls
  // the mode's finish for the message, _eventFinishMessage).
  _eventFinish(reason) {
    // web 5.0.0: finding a level's last item starts the next level, and finishing a
    // stage starts the next stage: the run goes on (blocks.js).
    this._xClosing(reason);             // web 5.0.0: a mission's last bonus, before anything is counted
    if (this._bInterceptFinish(reason)) return;
    this.bLastReason = reason;
    this._evReason = reason;
    this._evFinishing = true;
    // (8.9.4) The event is kept here for its board: the game over's message (_eventFinishMessage) counts
    // the run's last points and then lets go of this.ev, so the score, sent after it, found no event and
    // was never sent. No event run reached an event's board from 8.9.0 to 8.9.3.
    const ev = this.ev;
    const daily = this.daily;
    this.triggerGameOver();
    this._evFinishing = false;
    if (!daily && !this.daily && this._lbEventEnd) this._lbEventEnd(ev);     // (8.9.0) the run's points to the event's board (nothing is said of it)
  },

  _eventFinishMessage() {
    const ev = this.ev;
    const reason = this._evReason;
    const endName = this.evEndSound || 'event_toll_end';
    this.audio.play(endName);
    // Web only: a long end sound kept for this moment (see _eventStopAll) is let go
    // of now it is playing.
    const pairEnd = this.audio.entries.get(endName);
    if (pairEnd && pairEnd.dry && pairEnd.dry.frames > 44100 * 6 && (this.evHeld || []).length === 0) {
      setTimeout(() => {
        if (this.state === S_EVENT || (this.evHeld || []).includes(endName)) return;
        this.audio.buffers.delete('dry:' + endName);
        this.audio._releaseWets(endName);
        if (pairEnd.dull && !pairEnd.dull.made) this.audio.buffers.delete('dull:' + endName);
      }, 0);
    }
    const it = ev.item;
    const n = this.evCollected + (this.bCollectedBefore || 0);   // every stage's finds
    const word = n === 1 ? it.name : it.plural;
    const alive = Math.trunc(this.evAlivePoints);
    this.evPoints += alive;
    this.evPoints = pyRound(this.evPoints);
    const test = ev._source === 'test';        // (9.1.26) a local test run is never kept
    const [isBest, prev] = test ? [false, 0] : this.eventScores.record(ev, this.evPoints, n);
    this._refreshMenu();        // the Event High Scores entry counts the events played
    let msg = ev.messages.end.trim() ? ev.messages.end.trim() + ' ' : '';
    if (reason === 'all' && ['deliver', 'catch', 'relay', 'bomb'].includes(ev.mission)) {
      const verb = { deliver: 'delivered all', catch: 'caught all', relay: 'reached all', bomb: 'made safe all' }[ev.mission];
      const what = ev.mission === 'relay' ? 'checkpoints' : ev.mission === 'bomb' ? (it.total === 1 ? 'bomb' : 'bombs') : it.plural;
      msg += `You ${verb} ${it.total} ${what}!`;
      if (it.all_found_bonus) msg += ` Bonus ${pts(it.all_found_bonus)}.`;
      if (this.evTimeBonus) msg += ` Time bonus ${pts(this.evTimeBonus)}.`;
      msg += ' ';
    } else if (reason === 'all') {
      const verb = { whack: 'caught', fishing: 'caught', herd: 'penned', rescue: 'rescued', sort: 'sorted' }[ev.mission] || 'found';
      msg += it.total === 1 ? `You ${verb} the only ${it.name}!` : `You ${verb} all ${it.total} ${it.plural}!`;
      if (it.all_found_bonus) msg += ` Bonus ${pts(it.all_found_bonus)}.`;
      if (this.evTimeBonus) msg += ` Time bonus ${pts(this.evTimeBonus)}.`;
      msg += ' ';
    } else if (reason === 'fake') {
      msg += `That was a false ${it.name}. `;
    } else if (reason === 'dark') {
      msg += 'You walked through the exit of the dead. ';
    } else if (reason === 'survived') {
      msg += 'Time up. You survived! ';
    } else if (reason === 'caught') {
      msg += `The ${this.evCaughtBy || ev.hazards.name} got you. `;
    } else if (this._bReason(reason)) {
      msg += this._bReason(reason);
    } else if (this._xReason(reason)) {
      msg += this._xReason(reason);
    } else if (this._mReason(reason)) {
      msg += this._mReason(reason);
    } else {
      msg += 'Time up. ';
    }
    const missionResult = this._bResult() || this._xResult() || (this.NEW_MISSIONS.includes(ev.mission) ? this._mResult() : null);
    if (missionResult) {
      msg += missionResult;
      const downs = this.evDowns || 0;
      if (downs && !['hunt', 'defend'].includes(ev.mission)) {
        // The total above includes the creatures shot down: say so.
        const worthN = this._evDownWorth();
        const worth = pts(worthN);
        msg += this.evPoints >= worthN
          ? `Bringing down ${this._evDownsWords()} was worth ${worth} of that. `
          : `Bringing down ${this._evDownsWords()} was worth ${worth}, before what you lost. `;
      }
    } else if (ev.mission === 'decoys') {
      const lv = this.evLevelsDone;
      const dc = ev.decoys;
      const one = dc.real_first_level === 1 && (dc.real_per_level === 0 || dc.real_most === 1);
      const found = (dc.rings_per_level || dc.rings_first_level > 1)
        ? `rang the real ${one ? it.name : it.plural} ${n} time${n === 1 ? '' : 's'}`
        : `found ${n} real ${word}`;
      msg += `You reached level ${this.evLevel}, ${found} and walked out of ${lv} level${lv === 1 ? '' : 's'}. ${pts(this.evPoints)} in all. `;
    } else if (ev.mission === 'survive') {
      const downs = this.evDowns || 0;
      if (downs) msg += `You brought down ${this._evDownsWords()}, worth ${pts(this._evDownWorth())}. `;
      msg += `${pts(alive)} for staying alive`;
      msg += it.at_once ? `, and ${n} ${word} collected. ` : '. ';
      msg += `${pts(this.evPoints)} in all. `;
    } else {
      const downs = this.evDowns || 0;
      if (downs) {
        msg += `You collected ${n} ${word} and brought down ${this._evDownsWords()}, `
          + `worth ${pts(this._evDownWorth())}. ${pts(this.evPoints)} in all. `;
      } else {
        msg += `You collected ${n} ${word} for ${pts(this.evPoints)}. `;
      }
    }
    if (it.hide_left && it.total && reason !== 'all' && !TOTAL_UNUSED.includes(ev.mission)
        && (it.at_once || !['hunt', 'escape', 'defend', 'survive', 'collect'].includes(ev.mission))) {
      // The total was kept secret while playing; the end of the run tells it.
      const tot = it.total;
      const what = { relay: ['checkpoint', 'checkpoints'], bomb: ['bomb', 'bombs'] }[ev.mission] || [it.name, it.plural];
      msg += `There ${tot === 1 ? 'was' : 'were'} ${tot} ${tot === 1 ? what[0] : what[1]} in all. `;
    }
    if (!this.evClock) msg += `The run lasted ${minsSecs(this.evElapsed + (this.bElapsedBefore || 0.0))}. `;
    const bonuses = this.evBonuses || 0;
    if (bonuses) msg += `${bonuses} of them ${bonuses === 1 ? 'was a bonus' : 'were bonuses'}. `;
    msg += this._eventMedalText(ev, this.evPoints);
    const unsaved = this.eventScores.readFailed;
    const failed = this.eventScores.saveFailed;
    const where = unsaved ? 'Event High Scores could not be read this session, so it is not saved. '
      : failed ? 'Event High Scores could not be written just now. This run is kept until the game closes, and saved with the next run that can be written. '
        : 'It is saved in Event High Scores. ';
    if (test) msg += 'This was a local test run, so it is not saved to Event High Scores. ';
    else if (unsaved) msg += where;
    else if (isBest && prev) msg += `A new best run in ${ev.name}, beating ${pts(prev)}! ${where}`;
    else if (isBest || !prev) msg += failed ? `Your best run in ${ev.name}. ${where}` : `Your best run in ${ev.name} is saved in Event High Scores. `;
    else msg += `Your best run in ${ev.name} is still ${pts(prev)}. ` + (failed ? where : '');
    msg += 'Double tap to return to the menu.';
    this.ev = null;
    return msg;
  },
};

export { LABYRINTH_DRONES, TOWER_DRONES, BATTLE_DRONES, EVENT_REACH, shuffle };
