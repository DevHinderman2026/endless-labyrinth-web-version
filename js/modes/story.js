// Story Mode (web 7.3.0, Russell's design, 25 November 2026; website only).
//
// A walk through how Endless Labyrinth works, told by Bella, the game's own recorded
// voice: twenty-three chapters (web 7.5.0; 7.4.0 had twenty; 7.3.0's ten told how the
// game was made, which the website's Story page already tells). The first eight are the basics: headphones and
// centring a sound, turning, in front and behind, distance and walking, walls, echo and
// the report. Then a chapter for every mode, each a small room with one task. Bella
// tells the chapter and gives the task; only the room's background plays while she
// talks, and its own sounds (and the door) start once she has finished (7.3.1, Russell).
// When the task is done a door opens: find it by ear and walk through it. Nothing can
// hurt you, there is no clock, and no task can be failed.
//
// Midway, once, after chapter 13, Volcanic Caves (until 8.2.27: Driving) (Russell: "but not everything is so easy"), you are
// dropped into one practice area at random: a battle whose three enemies stand still, an
// island's guardian that never moves, or the abyss with a glass case to smash. Bella says
// what it is, you finish its one task, and you are pulled back into the story.
//
// The first time through, the chapters come in order. Once the story has been walked to
// its end (the setting storyDone2: 7.4.0 started everyone afresh), Story Mode opens with
// a list of the chapters; the story carries on from the chapter chosen to the end.
//
// Bella's lines are js/storymode-lines.js, recorded (packs/story-voice-*.elpack, played
// by their ids as the characters' lines are: js/voice.js CastVoices). Without their
// recordings, or with the Speech setting Off, the device's voice (or the Braille
// display) says them instead.

import { aliasRecording, addMade } from './events/sounds.js';
import { CastVoices } from './ultimate/cast.js';
import { CASE_SOUND, CASE_CHIME, CASE_SMASH, CASE_REACH, AMBIENCE_LEVEL, BACKGROUND_SEND } from './ultimate.js';
import { AB_IDLE, AB_BACKGROUND, AB_STEPS_GLASS, AB_THUNDERS } from './abyss.js';
import { tuneSound } from './museum.js';
import { makeSounds as makeUltimateSounds, compassName, COMPASS_BEEP_EVERY, COMPASS_BEEP_TURNING, GUIDE_LEVEL } from './ultimate.js';
import { TM_AMBIENCE, TM_BEACON, TM_OPEN, TM_WRONG, TM_VANISH, TM_AIM_DEG, TM_ENEMY_DIST, TM_TURN_GAP, TM_ROUND_PAUSE, TM_BOX_REACH, TM_ENEMY_SOUNDS, slotPos } from './toymemory.js';
import { VC_AIR, VC_LAVA, VC_TICK, VC_TOCK, VC_ROCK, VC_POP, VC_LAND, VC_ACCEL, VC_COAST, VC_ENGINE_BANDS, VC_ENGINE_BLEND, VC_ENGINE_LEVEL, VC_TICK_EVERY, VC_LAND_AT, VC_AIR_LEVEL, lavaLevel } from './volcanic.js';
import { ED_STEPS, ED_GLASS_STONE, ED_GLASS_WHOOSH, ED_GLASS_BELOW, ED_KICK, ED_DROP_DELAY, ED_DROP_LEVEL, ED_THROW_GAP, ED_BACKGROUND, ED_BUZZ_GAIN, ED_BUZZ_RANGE, ED_BUZZ_FLOOR, mainOf } from './edge.js';
import { glassSpots, kickSpot } from './edge-rules.js';
import { MU_BUZZER, MU_BUZZ_GAP, MU_BUZZ_LEN } from './museum.js';
import { CP_CRACKLE, CP_AIM, makeCursedSounds } from './cursedpark.js';
import { SH_CALL_EVERY, SH_CALL_RATE, SH_CHIME, SH_BLOWS, SH_BLOW_GAP, SH_REACH } from './ship.js';
import { COMPASS_DIRS, wrapAngle } from '../turning.js';
import { STORY_LINES } from '../storymode-lines.js';
import { RULES } from '../sound-rules.js';

export const STATE = 'story';
export const MENU_STATE = 'story_menu';

// ------------------------------------------------------------------ constants
export const SM_STEP = 3.0;                     // one step, in the game's units
export const SM_HALF = 30.0;                    // a room: this far each way from its middle (20 steps across)
const SM_NEAR8 = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];   // (9.1.2) north, then clockwise, as events step
export const SM_DOOR_REACH = 3.5;               // units: this near the door is walking through it
export const SM_DOOR_RANGE = [15.0, 24.0];      // how far from you the door appears
export const SM_DOOR_AWAY = 12.0;               // and never nearer than this (four steps: you always walk to it)
export const SM_DOOR = 'exit_morse';            // the door, sounding: the battle exit's Morse signal
export const SM_DOOR_LEVEL = 0.9;
export const SM_DOOR_OPEN = 'mu_door_open';     // (the Museum's door)
export const SM_DOOR_CLOSE = 'mu_door_close';
export const SM_DONE = 'evt_chime_clear';       // a task done
export const SM_VOICE_LEVEL = 1.0;              // Bella, telling the story (not placed: she is the narrator)
export const SM_VOICE_SEND = 0.12;
export const SM_WAIT_VOICE = 2.5;               // seconds a line waits for its recording to be decoded
export const SM_STEPS_STONE = ['step_stone_1', 'step_stone_2', 'step_stone_3', 'step_stone_4'];
export const SM_REACH = 3.0;                    // units: this near a goal (the stairs, the elevator, a corridor's end) is reaching it
// Chapter 1: the bell is centred within this share of its distance, for this long.
export const SM_CENTRED = 0.17;                 // about 10 degrees either side
export const SM_CENTRED_FOR = 0.5;
// Chapter 2: facing north, held this long (a turn that has landed).
export const SM_NORTH_FOR = 0.3;
// Chapter 2: the held slide's full circle, give or take this much.
export const SM_ROUND_SLACK = 0.35;             // about 20 degrees
// Chapter 5: the run and the walk backwards.
export const SM_RUN_FROM = 24.0;                // you begin this far south of the middle, the bell as far north (16 steps apart)
export const SM_RUN_STEPS = 5;                  // run steps for the run to count
export const SM_BACK_STEPS = 4;                 // steps walked backwards, by a held slide down
// Chapter 19: the compass leads to a safe zone this far away.
export const SM_COMPASS_DIST = 24.0;
// Chapter 20: Mother Hazel stands this far away, greets every so often, and is met this near.
export const SM_HAZEL_DIST = 18.0;
export const SM_HAZEL_REACH = 4.5;
export const SM_GREET_GAP = [3.5, 5.5];
// Chapter 3: the circling enemy, and how long it must be behind you, then in front.
export const SM_CIRCLE_R = 12.0;
export const SM_CIRCLE_LAP = 24.0;              // seconds a lap
export const SM_BEHIND_FOR = 1.2;
export const SM_FRONT_FOR = 0.8;
// Chapter 4: the fountain is reached this near; it fades over this far.
export const SM_FOUNTAIN_REACH = 5.0;
export const SM_FOUNTAIN_RANGE = 34.0;
// Chapter 6: the small room, and where the great hall begins.
export const SM_SMALL_HALF = 6.0;               // the small room: this far each side
export const SM_SMALL_BACK = 6.0;               // ... its back wall (you begin a step in front of it)
export const SM_HALL_FROM = -3.0;               // the opening: the hall is north of this (two steps ahead)
export const SM_HALL_DONE = -12.0;              // three steps into the hall
export const SM_HALL_FAR = -48.0;               // the hall's far wall (15 steps on)
// Chapter 10: the road's three lanes, and the car coming at you.
export const SM_LANES = [-4.0, 0.0, 4.0];
export const SM_CAR_FROM = 60.0;                // it starts this far ahead
export const SM_CAR_SPEED = 12.0;               // units a second
export const SM_CAR_WAIT = 8.0;                 // in your lane, it waits this far ahead until you move
export const SM_CAR_GONE = 30.0;                // and is gone this far behind you
// Chapter 13: Bella calls from here, and is reached this near.
export const SM_BELLA_DIST = [20.0, 26.0];
export const SM_BELLA_REACH = 6.0;
export const SM_CALL_GAP = [1.0, 2.0];
export const SM_CALLS = 5;
// Chapter 17: two places, the border between them at the room's middle.
export const SM_AREA_START = 12.0;              // you begin four steps south of the border
export const SM_AREA_BLEND = 6.0;               // the next place is heard from two steps before the border
export const SM_AREA_DONE = -9.0;               // three steps past it
// Chapter 19: the items of the collecting mission.
export const SM_ITEMS = 3;
// The practice areas (the twist), and chapter 9's battle.
export const SM_ENEMIES = 3;
export const SM_AIM = 0.3;                      // a shot hits what is centred within this share of its distance
export const SM_GUARDIAN_HITS = 3;
export const SM_GUARDIAN_GAIN = 1.3;
// (8.2.27) Toy Memory's chapter: the music box four steps away, on one of the quick turn's steps
// (never straight ahead or behind, so you turn to it); the toy a moment after the box opens; two
// enemies, as in the mode's first rounds.
export const SM_TOY_BOX_STEPS = 4;
export const SM_TOY_BOX_SLOTS = [2, 3, 4, 8, 9, 10];
export const SM_TOY_AFTER_OPEN = 0.9;           // seconds from the box opening to the toy
export const SM_TOY_AFTER_TOY = 0.6;            // and from the toy's end to Bella's second line
export const SM_TOY_SHOT_GAP = 0.6;
// Volcanic Caves' chapter: the hole this far away, any way but ahead; a bomb ticking off to one
// side of the way to it (it cannot go off here); the car gentler than the mode's own (18.7).
export const SM_CAVE_HOLE = 24.0;
export const SM_CAVE_BOMB = 15.0;
export const SM_CAVE_SPEED = 10.0;
export const SM_CAVE_REACH = 3.0;
export const SM_CAVE_LAVA_DEPTH = 4;            // the lava as loud as in the mode's fourth cave
export const SM_CAVE_EDGE = SM_HALF - 1.0;
// The Edge's chapter: the stone under the buzzer, and the door beyond it at the far side's end.
export const SM_EDGE_GOAL = [6.0, -27.0];
export const SM_EDGE_DOOR = [6.0, -39.0];        // (four steps past the buzzer: a door never opens nearer)
// The Cursed Park's chapter (8.3.0): the slide closes in this slowly, and stops two steps away.
export const SM_CURSED_SPEED = 1.2;

const RATE = 44100;
// Chapter 20's Mother Hazel: lines she already says in Ultimate Mode (js/data/story-lines.json),
// recorded in her own voice.
const HAZEL = {
  greet: [
    { id: 'witch.greet.001', text: 'Over here, dearie. Follow the bubbling.' },
    { id: 'witch.greet.005', text: "I'm by the pot. Follow your ears." },
    { id: 'witch.greet.006', text: 'Hello there. Over here, by the steam.' },
    { id: 'witch.greet.010', text: "Follow my voice. That's it. A little closer." },
    { id: 'witch.greet.011', text: 'Psst. Here. By the bubbling pot.' },
  ],
  story: { id: 'witch.story.001', text: "Ah, a visitor. Sit a while. The world won't wait, but I will." },
  gift: { id: 'witch.gift.001', text: 'Here you are, dearie. Fresh from the pot.' },
};
const VOICE_ROOMS = ['lab', 'tower', 'battle', 'cathedral', 'hall'];

// The chapters, as the chapter list names them, and each room's echo (web 7.4.0: the
// new Story Mode, about how the game works; Russell, 25 November 2026).
// (8.3.0, Russell, 5 December 2026) Walking comes right after Turning, at the very beginning, and
// The Cursed Park has a chapter right after Water Park's, and (11.1.0) The Ship one after The Museum's: twenty-eight chapters. A chapter's `key`
// names its room (SETUP) and its lines (story.<key>.story, ...), so the lines already recorded keep
// their names when a chapter moves; `n` is its place in the story.
export const CHAPTERS = [
  { n: 1, key: 1, title: 'Welcome', room: 'lab' },
  { n: 2, key: 2, title: 'Turning', room: 'lab' },
  { n: 3, key: 4, title: 'Walking', room: 'battle' },
  { n: 4, key: 3, title: 'In front and behind', room: 'battle' },
  { n: 5, key: 5, title: 'Running and walking backwards', room: 'battle' },
  { n: 6, key: 6, title: 'Walls and edges', room: 'lab' },
  { n: 7, key: 7, title: 'Echo', room: 'lab' },
  { n: 8, key: 8, title: 'The report', room: 'lab' },
  { n: 9, key: 9, title: 'Standard Mode', room: 'lab' },
  { n: 10, key: 10, title: 'Battle Mode', room: 'battle' },
  // (8.2.27, Russell, 29 November 2026: "for story mode, make sure you add the new modes like the
  // volcanic cave and so on": Toy Memory, Volcanic Caves and The Edge, each after the mode it is
  // found inside.)
  { n: 11, key: 11, title: 'Toy Memory', room: 'battle' },
  { n: 12, key: 12, title: 'Driving Mode', room: null },
  { n: 13, key: 13, title: 'Volcanic Caves', room: 'lab' },
  { n: 14, key: 14, title: 'Tower Mode', room: 'tower' },
  { n: 15, key: 15, title: 'Island Mode', room: null },
  { n: 16, key: 16, title: 'Find the Voice', room: 'battle' },
  { n: 17, key: 17, title: 'The Abyss', room: 'battle' },
  { n: 18, key: 18, title: 'The Edge', room: null },
  { n: 19, key: 19, title: 'Water Park', room: 'hall' },
  { n: 20, key: 'cursed', title: 'The Cursed Park', room: 'hall' },
  { n: 21, key: 20, title: 'The Museum', room: 'hall' },
  { n: 22, key: 'ship', title: 'The Ship', room: 'tower' },     // (11.1.0, Russell)
  { n: 23, key: 21, title: 'World Survival Mode', room: 'lab' },
  { n: 24, key: 22, title: 'The compass', room: 'battle' },
  { n: 25, key: 23, title: 'Safe zones and characters', room: 'lab' },
  { n: 26, key: 24, title: 'Chaos Mode', room: 'battle' },
  { n: 27, key: 25, title: 'Events', room: 'battle' },
  { n: 28, key: 26, title: 'Help and settings', room: 'lab' },
];
export const chapterOf = (key) => CHAPTERS.find((c) => c.key === key) || null;
// (8.3.0) Seconds from a task's door opening to Bella saying the task is done, and of quiet after a
// door closes behind you before the next chapter begins (Russell: the door opened only after her
// line, which said it was already open).
export const SM_SAY_AFTER_DOOR = 2.0;
export const SM_QUIET_AFTER_DOOR = 3.0;
// (8.3.0) Lines rewritten since they were recorded have new names, so the old recording is not
// played over the new words (the device's voice says them until they are recorded).
export const LINE_IDS = { 'story.1.story': 'story.1.story.c', 'story.4.story': 'story.4.story.b', 'story.19.story': 'story.19.story.c', 'story.24.story': 'story.24.story.c', 'story.26.story': 'story.26.story.b' };
export const SM_CHAPTERS = CHAPTERS.length;
export const SM_TWIST_AFTER = 13;               // the twist comes after this chapter's door (Volcanic Caves, midway; until 8.2.27, Driving's): its place in the story
// The setting that says the story has been walked to its end. (7.4.0: a new one, so
// every player walks the new, longer story in order before the chapter list opens.)
export const SM_DONE_KEY = 'storyDone2';
export const SM_AT_KEY = 'storyAt';       // (10.0.22) the furthest chapter a first walk has reached, saved as each begins
export const TWISTS = ['battle', 'guardian', 'abyss'];

// ------------------------------------------------------------------ helpers
const rand = () => Math.random();   // (8.5.0) read afresh each time, so the Daily Challenge can seed it (js/daily.js)
const uniform = (a, b) => a + (b - a) * rand();
const choice = (arr) => arr[Math.floor(rand() * arr.length)];
const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const TAU = Math.PI * 2;
const wrapPi = (a) => { let x = a % TAU; if (x > Math.PI) x -= TAU; if (x < -Math.PI) x += TAU; return x; };
// A spot at this bearing (radians, clockwise from north) and distance from a place.
const at = (from, bearing, d) => [from[0] + Math.sin(bearing) * d, from[1] - Math.cos(bearing) * d];

export function storyLine(id) { return STORY_LINES[id] ? { id, text: STORY_LINES[id] } : null; }

// The lines a chapter says as you arrive, and when its task is done.
// (By the chapter's key.)
function linesOf(key) {
  const id = (x) => LINE_IDS[x] || x;
  if (key === CHAPTERS[CHAPTERS.length - 1].key) return { arrive: [id(`story.${key}.story`), id(`story.${key}.end`)], done: [] };
  return { arrive: [id(`story.${key}.story`), id(`story.${key}.task`)], done: [id(`story.${key}.done`)] };
}

// ------------------------------------------------------------------ the game's methods
const mixin = {
  // Story Mode from the main menu: the first time, chapter 1; after the story has been
  // walked to its end, the chapter list.
  openStoryMode() {
    if (this.scores && this.scores.settings && this.scores.settings[SM_DONE_KEY]) {
      this.state = MENU_STATE;
      this.storyMenuIndex = 0;
      this.tts.speak('Story Mode. Choose a chapter. ' + this._smMenuLine(0));
      return;
    }
    // (10.0.22, Russell, 24 December 2026: "Yes, remember the place") A first walk that was left part-way: the list, up to
    // the furthest chapter reached, opening on that one.
    const reached = this._smReached();
    if (reached > 1) {
      this.state = MENU_STATE;
      this.storyMenuIndex = reached - 1;
      this.tts.speak('Story Mode. Carry on from where you were, or choose an earlier chapter. ' + this._smMenuLine(reached - 1));
      return;
    }
    this.startStory(1);
  },

  // The furthest chapter a first walk has reached (all of them once the story has been walked to its end).
  _smReached() {
    const set = (this.scores && this.scores.settings) || {};
    return set[SM_DONE_KEY] ? SM_CHAPTERS : Math.max(1, Math.min(SM_CHAPTERS, Math.trunc(Number(set[SM_AT_KEY])) || 1));
  },

  _smMenuItems() { return [...CHAPTERS.slice(0, this._smReached()).map((c) => c.n), 'back']; },

  _smMenuLine(i) {
    const k = this._smMenuItems()[i];
    if (k === 'back') return 'Back to the main menu';
    return `Chapter ${k}, ${CHAPTERS[k - 1].title}`;
  },

  storyMenuInput(g) {
    const items = this._smMenuItems();
    if (g === 'back') { this._toMenu(); return; }
    if (g === 'up' || g === 'down') {
      this.storyMenuIndex = (this.storyMenuIndex + (g === 'up' ? -1 : 1) + items.length) % items.length;
      this.audio.play('menu_move');
      this.tts.speak(this._smMenuLine(this.storyMenuIndex));
    } else if (g === 'enter') {
      this.audio.play('menu_move');
      const k = items[this.storyMenuIndex];
      if (k === 'back') this._toMenu();
      else this.startStory(k);
    }
  },

  // A walk through the story, from chapter `n` to the end.
  startStory(n = 1) {
    this.state = STATE;
    this.resetGameState();
    this.state = STATE;
    this._wake(true);
    if (this.ambienceChannel) { this.ambienceChannel.stop(); this.ambienceChannel = null; }
    if (this.beatChannel) { this.beatChannel.stop(); this.beatChannel = null; }
    this.sm = { run: this.runId, chapter: 0, later: null, twistDone: n > SM_TWIST_AFTER, room: null, say: { queue: [], voice: null, until: 0, line: null, waitSince: 0 }, sounds: [], extra: [], phase: 'story', door: null };
    this._smChapter(n);
  },

  _smVoices() {
    if (!this.castVoices) this.castVoices = new CastVoices(this.tts && this.tts.bella ? this.tts.bella.library : null);
    return this.castVoices;
  },

  _smSilent() { try { return !!(this.tts && this.tts.muted && this.tts.muted()); } catch (e) { return false; } },

  // ---------------------------------------------------------------- Bella
  // Lines wait their turn; `after` runs once the line has been heard out. `pos`: said
  // from there (chapter 6's calls), placed; otherwise she is the narrator, unplaced.
  _smQueue(id, { after = null, pos = null } = {}) {
    const ln = storyLine(id);
    if (!ln) { if (after) after(); return; }
    const say = this.sm.say;
    say.queue.push({ ln, after, pos });
    this._smPrefetch(id);
  },

  // A line's recording decoded ahead, so it is ready when its turn comes.
  _smPrefetch(id) {
    const ln = storyLine(id);
    try { const cv = this._smVoices(); if (ln && cv.has(ln)) cv.peek(ln); } catch (e) { /* said by the device */ }
  },

  _smTalking() {
    const say = this.sm.say;
    return !!(say.voice && say.voice.busy) || say.until > 0 || !!say.line || say.queue.length > 0 || !!this.sm.later;
  },

  _smHush() {
    const say = this.sm && this.sm.say;
    if (!say) return;
    if (say.voice) { say.voice.stop(); say.voice = null; }
    say.until = 0; say.line = null; say.queue = [];
  },

  // Say the item now: its recording; the device's voice if it has none (or it cannot be
  // decoded in time); the Braille display alone with the Speech setting Off. False
  // while its recording is still being decoded.
  _smSay(item) {
    const say = this.sm.say; const ln = item.ln;
    if (this._smSilent()) {
      this.tts.speak(ln.text, { interrupt: false }); say.byDevice = this.tts.current || ln.text;
      say.until = 0.6 + ln.text.length * 0.065;
      say.line = item;
      return true;
    }
    const cv = this._smVoices();
    if (cv.has(ln)) {
      const buf = cv.peek(ln);
      if (buf) {
        const name = 'sm_line';
        this.audio.entries.set(name, { dry: { frames: 0, made: true } });
        RULES.FAMILY[name] = 'speech';
        RULES.ROOMS[name] = VOICE_ROOMS;
        this.audio.buffers.set('dry:' + name, buf);
        this.audio.buffers.delete('dull:' + name);
        // keep: a line is never the sound cut off when too many play at once.
        say.voice = this.audio.play(name, { volume: item.pos ? 0.0 : SM_VOICE_LEVEL, send: SM_VOICE_SEND, keep: true });
        say.until = 0; say.waitSince = 0; say.line = item;
        this._smLevelVoice();
        return true;
      }
      const now = performance.now();
      if (!say.waitSince || say.waitFor !== ln.id) { say.waitSince = now; say.waitFor = ln.id; }
      if (!cv.failed(ln) && now - say.waitSince < SM_WAIT_VOICE * 1000) return false;
    }
    say.waitSince = 0;
    this.tts.speak(ln.text, { interrupt: false }); say.byDevice = this.tts.current || ln.text;
    say.until = 0.6 + ln.text.length * 0.065;
    say.line = item;
    return true;
  },

  _smLevelVoice() {
    const say = this.sm.say;
    const item = say.line;
    if (!item || !item.pos || !say.voice || !say.voice.busy) return;
    const [l, r] = this._smLevels(item.pos, 1.0, 48.0, 0.18);
    say.voice.setVolume(l, r, this._behind(item.pos));
  },

  _smUpdateSay(dt) {
    const sm = this.sm; const say = sm.say;
    // (8.2.12) A line whose sound engine was replaced under it (the phone had stopped the
    // sound and a new engine was made: js/audio.js wake, fresh) is said again from its
    // start, in the new one. It was left behind in the old engine, which is closed a few
    // seconds later, and it never counted as ended: the story waited for it for good,
    // with no task and no door.
    // (10.0.21, the bug hunt) And a line that a pause was holding when the engine went: it is stopped there, not busy, and
    // was taken as heard out, so the rest of Bella's line (31 of 33 seconds in the test) was never said. Not ended, and left
    // behind in an engine that is gone: said again too.
    if (say.voice && !say.voice.ended && (say.voice.busy || say.voice.stopped) && say.voice.ctx !== this.audio.ctx) {
      const cut = say.line;
      say.voice.stop();
      say.voice = null; say.line = null;
      if (cut) say.queue.unshift(cut);
    }
    if (say.voice && !say.voice.busy) say.voice = null;
    if (say.until > 0) say.until -= dt;
    // (10.0.22, the bug hunt) A line without its recording (the device's voice, or the Braille display with Speech Off) that
    // something else was said over, such as "Game paused.", is said again from its start: the rest of it was lost.
    if (say.byDevice && say.line && say.until > 0) {
      const c = this.tts.current || this.tts.completed;
      if (!this._smSilent() && c === say.byDevice && !this.tts.speaking) say.byDevice = null;
      else if (c && c !== say.byDevice) { say.queue.unshift(say.line); say.line = null; say.until = 0; say.byDevice = null; }
    }
    if (say.voice) {
      // (10.0.22, Russell, 24 December 2026: "Stop, answer, carry on") One Bella at a time: while the report, the clock's
      // answer, the compass or "Game resumed." is being said, her narration waits, and it carries on where it stopped.
      // (Until now both were heard at once.)
      if (this.tts.speaking) { if (!say.voice.paused) say.voice.pause(); say.held = true; } else if (say.held) { say.held = false; say.voice.resume(); }
      this._smLevelVoice();
      return;
    }
    say.held = false;
    if (say.until > 0) return;
    if (say.line) {
      const item = say.line;
      say.line = null;
      try { this._smVoices().done(item.ln); } catch (e) { /* nothing held */ }
      if (item.after) { item.after(); if (this.sm !== sm) return; }
    }
    if (this.tts.speaking) return;      // (10.0.22: nor does her next line begin over an answer)
    if (say.queue.length && this._smSay(say.queue[0])) say.queue.shift();
  },

  // ---------------------------------------------------------------- sounds of a room
  // Levels for a place, panned as Battle pans: `gain` beside you, falling to `floor`
  // at `range` and beyond.
  _smLevels(pos, gain, range, floor) {
    const dx = pos[0] - this.playerPos[0]; const dy = pos[1] - this.playerPos[1];
    const d = Math.hypot(dx, dy);
    const pan = d > 0 ? dx / d : 0;
    const v = Math.min(1, Math.max(floor, 1 - d / range) * gain);
    return [v * (1 - Math.max(0, pan)), v * (1 - Math.max(0, -pan)), d];
  },

  // An event's recording under a name that sounds from a place (a beacon: its echo,
  // and the dull copy behind you), or as a room's background.
  _smEventName(stem, role = 'beacon') {
    const name = role === 'amb' ? `event_amb_file_${stem}` : `event_beacon_file_${stem}`;
    return aliasRecording(this.audio, stem, name) || (this.audio.has(stem) ? stem : null);
  },

  // A sound that loops at a place, kept level every frame. gain/range/floor: its
  // loudness as you come near (`floor` keeps it heard across the room).
  _smPlace(name, pos, { gain = 0.9, range = 40.0, floor = 0.12, tag = null, always = false } = {}) {
    if (!name || !this.audio.has(name)) return null;
    // (7.3.1, Russell: a room's own sounds start only once Bella has said what to do;
    // until then only its background plays. sm.live: they may sound.)
    // (`always`: part of the room's air, like chapter 4's fountain, it plays from the
    // moment you arrive, while Bella talks. 7.5.1, Russell.)
    const s = { name, pos, gain, range, floor, tag, always, voice: this.sm.live || always ? this.audio.play(name, { loops: -1, volume: 0.0, fadeMs: 300 }) : null };
    this.sm.sounds.push(s);
    this._smLevelSound(s);
    return s;
  },

  _smLevelSound(s) {
    if (!s.voice && (this.sm.live || s.always)) s.voice = this.audio.play(s.name, { loops: -1, volume: 0.0, fadeMs: 300 });
    if (!s.voice || !s.voice.busy) return;
    const [l, r] = this._smLevels(s.pos, s.gain, s.range, s.floor);
    s.voice.setVolume(l, r, this._behind(s.pos));
  },

  _smUnplace(s, fadeMs = 300) {
    if (!s) return;
    if (s.voice) { s.voice.fadeout(fadeMs); s.voice = null; }
    this.sm.sounds = this.sm.sounds.filter((x) => x !== s);
  },

  // A one-shot from a place.
  _smShot(name, pos, volume = 0.9, keep = false) {
    if (!name || !this.audio.has(name)) return null;
    const [l, r] = this._smLevels(pos, volume, 40.0, 0.15);
    return this.audio.play(name, { at: pos, volume: Math.max(l, r), keep });
  },

  // The room's background: wide, all round you.
  _smBackground(stem, level = AMBIENCE_LEVEL) {
    const sm = this.sm;
    if (sm.bg) { sm.bg.fadeout(600); sm.bg = null; }
    if (!stem) return;
    const name = stem.startsWith('evt_') ? this._smEventName(stem, 'amb') : stem;
    if (name && this.audio.has(name)) sm.bg = this.audio.play(name, { loops: -1, volume: level, fadeMs: 800, send: BACKGROUND_SEND });
  },

  // Everything of the room stopped (between chapters, quitting).
  _smClearRoom(fadeMs = 300) {
    const sm = this.sm;
    if (!sm) return;
    for (const s of sm.sounds) if (s.voice) { if (fadeMs > 0) s.voice.fadeout(fadeMs); else s.voice.stop(); }
    sm.sounds = [];
    if (sm.bg) { if (fadeMs > 0) sm.bg.fadeout(fadeMs); else sm.bg.stop(); sm.bg = null; }
    if (sm.door && sm.door.voice) { if (fadeMs > 0) sm.door.voice.fadeout(fadeMs); else sm.door.voice.stop(); }
    for (const v of sm.extra) if (v) { if (fadeMs > 0) v.fadeout(fadeMs); else v.stop(); }
    sm.extra = [];
    if (sm.room && sm.room.engine) { sm.room.engine.stop(); sm.room.engine = null; }
    if (sm.room && sm.room.stopRoom) sm.room.stopRoom.call(this, sm.room);
    sm.door = null;
    sm.room = null;
  },

  // ---------------------------------------------------------------- chapters
  // A chapter: you at the room's start, facing north (chapter 2: any way but north), the
  // room's background, the places of its sounds (which start only once Bella has told you
  // what to do: sm.live), and Bella's lines.
  _smChapter(n) {
    const sm = this.sm;
    this._smClearRoom();
    this._smHush();
    sm.chapter = n;
    if (n > this._smReached() && this.scores && this.scores.settings) { this.scores.settings[SM_AT_KEY] = n; try { this.scores.save(); } catch (e) { /* kept next time */ } }
    sm.twist = null;
    sm.phase = 'story';
    sm.live = false;
    sm.waitFor = null;
    sm.freshDue = true;
    this.level = n;
    this.playerPos = [0.0, 0.0];
    this.arenaLimit = SM_HALF;
    this.stride = null;
    this._face(0, true);
    const key = CHAPTERS[n - 1].key;
    const room = sm.room = { n: key, held: 0, step: 0, ok: null, steps: SM_STEPS_STONE };
    this._syncRoom();
    const p0 = [0, 0];
    const set = SETUP[key];
    if (set) set.call(this, room, p0);
    this._syncRoom();
    const { arrive } = linesOf(key);
    arrive.forEach((id, i) => this._smQueue(id, { after: i === arrive.length - 1 ? () => this._smTaskBegins() : null }));
    for (const id of [...linesOf(key).done, `story.${key}.task2`]) this._smPrefetch(id);
  },

  // A task in two parts (chapters 2 and 5): the first part done, a soft click; Bella's
  // second line; the second part counts once she has said it.
  _smNextPart(r) {
    if (r.step !== 0) return;
    r.step = 1;
    this.audio.play('ut_click', { volume: 0.6 });
    const sm = this.sm;
    this._smQueue(`story.${r.n}.task2`, { after: () => { if (sm.room === r) { r.step = 2; r.face = this.tn.face; r.turned = 0; } } });
  },

  // A line that is not Bella's (chapter 20's Mother Hazel), said as hers are.
  _smQueueLine(ln, { after = null, pos = null } = {}) {
    this.sm.say.queue.push({ ln, after, pos });
    try { const cv = this._smVoices(); if (cv.has(ln)) cv.peek(ln); } catch (e) { /* said by the device */ }
  },

  // Chapter 19's compass: on (it names the goal and how far, and its
  // beep guides you), or off.
  _smCompass(on, quiet = false) {
    const room = this.sm.room;
    if (!room || !room.compass || room.arrived) return;
    if (on === undefined) on = !room.on;
    room.on = on;
    if (on) {
      room.used = true;
      room.beep = 0.3;
      const steps = Math.max(1, Math.round(dist2(room.goal, this.playerPos) / SM_STEP));
      this.tts.speak(`Compass on. Safe zone, ${steps} ${steps === 1 ? 'step' : 'steps'}.`, { interrupt: true });
    } else if (!quiet) this.tts.speak('Compass off.', { interrupt: true });
  },

  // The task line heard out: the room's sounds start, and the task counts from now. The
  // last chapter has none: its door opens.
  _smTaskBegins() {
    const sm = this.sm; const room = sm.room;
    sm.live = true;
    if (sm.chapter === SM_CHAPTERS) { sm.phase = 'done'; this._smOpenDoor(); return; }
    sm.phase = 'task';
    if (room && room.onLive) room.onLive.call(this, room);
  },

  // A task done: the chime, and the door opens; about two seconds later Bella says it is done (8.3.0,
  // Russell, 5 December 2026: until then the door opened only once her line was over, and most of
  // those lines say the door is open). A room whose goal was its door (The Abyss's chapter) opens
  // it again farther away, so you still walk to it (until 8.3.0 it opened where you stood).
  _smTaskDone() {
    const sm = this.sm; const room = sm.room;
    if (sm.phase !== 'task') return;
    sm.phase = 'done';
    if (sm.chapter < SM_CHAPTERS) this._smPrefetch(linesOf(CHAPTERS[sm.chapter].key).arrive[0]);     // (10.0.22: the next chapter's first line, decoded ahead)
    if (sm.twist) { this._smTwistDone(); return; }
    this.audio.play(SM_DONE, { volume: 0.8, keep: true });
    if (room.onDone) room.onDone.call(this, room);
    this._smOpenDoor(room.doorHere ? null : (room.doorAt || null));
    const { done } = linesOf(room.n);
    const chapter = sm.chapter;
    sm.later = { t: SM_SAY_AFTER_DOOR, then: () => { if (this.sm === sm && sm.chapter === chapter) for (const id of done) this._smQueue(id); } };
  },

  // The door: it opens, and sounds where it stands until you walk through it.
  // (`sound: false`: a door that is the task's goal, sounding from the task's start, shut.)
  _smOpenDoor(pos = null, { sound = true } = {}) {
    const sm = this.sm; const room = sm.room;
    if (sm.door && sm.door.open) return;
    if (!pos) {
      const lim = SM_HALF - 2;
      for (let i = 0; i < 400 && !pos; i++) {
        const p = at(this.playerPos, uniform(0, TAU), uniform(...SM_DOOR_RANGE));
        if (room && room.events) { p[0] = Math.round(p[0] / SM_STEP) * SM_STEP; p[1] = Math.round(p[1] / SM_STEP) * SM_STEP; }
        const fits = room && (room.doorOk || room.ok);
        if (dist2(p, this.playerPos) < SM_DOOR_AWAY) continue;
        if (fits ? fits(p) : Math.abs(p[0]) <= lim && Math.abs(p[1]) <= lim) pos = p;
      }
      if (!pos) pos = [0, -SM_HALF + 3];
    }
    if (sm.door && sm.door.voice && dist2(sm.door.pos, pos) > 0.01) { sm.door.voice.fadeout(300); sm.door.voice = null; }
    if (!sm.door || dist2(sm.door.pos, pos) > 0.01) sm.door = { pos, voice: null };
    sm.door.open = sound;
    if (sound) this._smShot(SM_DOOR_OPEN, pos, 0.9, true);
    this._smLevelDoor();
  },

  _smLevelDoor() {
    const door = this.sm.door;
    if (door && !door.voice && this.sm.live) door.voice = this.audio.play(SM_DOOR, { loops: -1, volume: 0.0, fadeMs: 400 });
    if (!door || !door.voice) return 1e9;
    const [l, r, d] = this._smLevels(door.pos, SM_DOOR_LEVEL, 45.0, 0.2);
    door.voice.setVolume(l, r, this._behind(door.pos));
    return d;
  },

  // Through the door: it closes behind you, the room goes quiet, and after three seconds of quiet
  // (8.3.0, Russell) the next chapter begins (after chapter 13, the twist, once); after the last, the
  // menu.
  _smThroughDoor() {
    const sm = this.sm;
    this.audio.play(SM_DOOR_CLOSE, { volume: 0.8, keep: true });
    const n = sm.chapter;
    if (n >= SM_CHAPTERS) { this._smFinish(); return; }
    this._smClearRoom(400);
    this._smHush();
    sm.phase = 'between';
    sm.later = { t: SM_QUIET_AFTER_DOOR, then: () => {
      if (this.sm !== sm) return;
      if (n === SM_TWIST_AFTER && !sm.twistDone) { this._smTwist(); return; }
      this._smChapter(n + 1);
    } };
  },

  _smFinish() {
    if (this.scores && this.scores.settings) { this.scores.settings[SM_DONE_KEY] = true; try { this.scores.save(); } catch (e) { /* kept next time */ } }
    this._smStopAll();
    this._stopRunSounds();
    this.runId += 1;
    this._toMenu('Story Mode finished. From now on, Story Mode opens with a list of the chapters. Main Menu. ');
  },

  // ---------------------------------------------------------------- the twist
  _smTwist(kind = null) {
    const sm = this.sm;
    this._smClearRoom(80);
    this._smHush();
    sm.twistDone = true;
    sm.phase = 'story';
    sm.live = false;
    sm.freshDue = true;
    const t = sm.twist = { kind: kind || choice(TWISTS), hp: SM_GUARDIAN_HITS, targets: [] };
    sm.room = { n: 'twist', steps: t.kind === 'abyss' ? AB_STEPS_GLASS : SM_STEPS_STONE };
    this.playerPos = [0.0, 0.0];
    this.arenaLimit = SM_HALF;
    this.stride = null;
    this._face(0, true);
    this._syncRoom();
    // (7.3.1, Russell: the thunder cut her line off. She says it first, in silence; then
    // the thunder, heard out; then the practice area.)
    this._smQueue('story.twist.twist', {
      after: () => {
        if (this.sm !== sm || sm.twist !== t) return;
        const thunder = AB_THUNDERS.find((s) => this.audio.has(s));
        const v = thunder ? this.audio.play(thunder, { volume: 0.9, keep: true }) : null;
        sm.waitFor = { voice: v, then: () => this._smTwistArea() };
      },
    });
  },

  _smTwistArea() {
    const sm = this.sm; const t = sm.twist;
    if (!t) return;
    const p0 = this.playerPos;
    if (t.kind === 'battle') {
      this._smEnemies(t.targets, p0);
      this._smBackground('drm_06_tribal_beat', 0.3);
    } else if (t.kind === 'guardian') {
      const s = this._smPlace('guardian', at(p0, uniform(0, TAU), 15.0), { gain: SM_GUARDIAN_GAIN, range: 40, floor: 0.2, tag: 'guardian' });
      if (s) t.targets.push(s);
      this._smBackground('island_06_wind_and_waves', AMBIENCE_LEVEL);
    } else {
      const s = this._smPlace(this._smEventName(CASE_SOUND), at(p0, uniform(0, TAU), 20.0), { gain: 0.75, range: 50, floor: 0.2, tag: 'case' });
      if (s) t.targets.push(s);
      this._smBackground(AB_BACKGROUND, AMBIENCE_LEVEL);
    }
    this._syncRoom();
    this._smQueue(`story.twist.${t.kind}`, { after: () => { if (this.sm === sm && sm.twist === t) { sm.phase = 'task'; sm.live = true; } } });
  },

  _smTwistDone() {
    const sm = this.sm; const t = sm.twist;
    this.audio.play(SM_DONE, { volume: 0.8, keep: true });
    this._smQueue(`story.twist.${t.kind}.done`);
    this._smQueue('story.twist.back', {
      after: () => {
        if (this.sm !== sm) return;
        const warp = this._smEventName('evt_exit_warp', 'pickup');
        if (warp) this.audio.play(warp, { volume: 0.7, keep: true });
        this._smChapter(SM_TWIST_AFTER + 1);
      },
    });
  },

  // Three battle enemies standing still around a place, a third of a circle apart.
  _smEnemies(into, p0) {
    const b = uniform(0, TAU);
    const names = ['obstacle_0', 'obstacle_3', 'obstacle_6'];
    for (let i = 0; i < SM_ENEMIES; i++) {
      const s = this._smPlace(names[i], at(p0, b + i * TAU / SM_ENEMIES + uniform(-0.3, 0.3), uniform(12.0, 18.0)), { gain: 0.9, range: 40, floor: 0.2, tag: 'enemy' });
      if (s) into.push(s);
    }
  },

  // A glass case within reach and faced, as The Abyss's and The Museum's are.
  _smCaseReady(c) {
    if (!c) return false;
    const [side, ahead] = this._rel(c.pos);
    const d = dist2(c.pos, this.playerPos);
    return d < CASE_REACH + 1.5 && (d < 1.0 || (ahead > 0 && Math.abs(side) / d < 0.5));
  },

  // The attack (a two-finger tap, or the spacebar): in the practice areas, chapter 9's
  // battle and chapter 16's glass case.
  _smFire() {
    const sm = this.sm; const t = sm.twist; const room = sm.room;
    // (8.2.27) The Edge's chapter: glass, thrown at any time once the room is live.
    if (room && room.edge && sm.live && !t) { this._smGlass(room); return; }
    if (sm.phase !== 'task' || !room) return;
    if (!t && room.fire === 'toy') { this._smToyShot(room); return; }
    if (!t && room.fire === 'cursed') { this._smLightning(room); return; }
    if (!t && room.fire === 'ship') { this._smShipBlow(room); return; }
    let kind = t ? t.kind : room.fire;
    if (!kind) return;
    const list = t ? t.targets : (room.targets || []);
    const live = list.filter((s) => sm.sounds.includes(s));
    if (kind === 'abyss' || kind === 'case') {
      const c = live[0];
      if (this._smCaseReady(c)) {
        this._smShot(CASE_SMASH, c.pos, 1.0, true);
        this._smUnplace(c, 80);
        this._smTaskDone();
      }     // (11.9.0: no weapon, no click: see abyss.js)
      return;
    }
    this.audio.play('laser');
    let best = null; let bestD = Infinity;
    for (const s of live) {
      const [side, ahead] = this._rel(s.pos);
      const d = dist2(s.pos, this.playerPos);
      if (d > 0 && (ahead > 0 || kind === 'battle' || kind === 'guardian') && Math.abs(side) / d < SM_AIM && d < bestD) { best = s; bestD = d; }
    }
    if (!best) return;
    if (kind === 'guardian') {
      t.hp -= 1;
      if (t.hp > 0) { this._smShot('guardian_hit', best.pos, 1.0, true); return; }
      this._smUnplace(best, 80);
      this._smShot('guardian_down', best.pos, 1.0, true);
      this._smTaskDone();
      return;
    }
    // Down: Battle Mode's explosion from where it stood, a moment after the shot (the
    // farther it was, the later), as in Battle (7.5.1, Russell).
    this._smUnplace(best, 60);
    this._later(bestD * 0.015, 'explosion', [...best.pos]);
    if (!list.some((s) => sm.sounds.includes(s))) this._smTaskDone();
  },

  // ---------------------------------------------------------------- the new modes' rooms (8.2.27)
  // Toy Memory's chapter: the narrow laser. The enemy almost straight ahead: the toy's goes down
  // and the other vanishes; another, or none, only buzzes (no life is lost here).
  _smToyShot(room) {
    if (room.step !== 2 || !room.enemies.length || room.shotT > 0) { this.audio.play('empty_click'); return; }
    room.shotT = SM_TOY_SHOT_GAP;
    this.audio.play('laser');
    let best = null; let bestA = Infinity;
    for (const e of room.enemies) {
      const [side, ahead] = this._rel(e.pos);
      if (ahead <= 0) continue;
      const a = Math.abs(Math.atan2(side, ahead)) * 180 / Math.PI;
      if (a <= TM_AIM_DEG && a < bestA) { best = e; bestA = a; }
    }
    if (best && best.match) {
      this._later(TM_ENEMY_DIST * 0.015, 'explosion', [...best.pos]);
      const other = room.enemies.find((e) => e !== best);
      const vanish = this._tmName(TM_VANISH);
      if (other && vanish) this._smShot(vanish, other.pos, 0.8, true);
      room.enemies = [];
      room.stand = false;
      this._smTaskDone();
      return;
    }
    const wrong = this._tmName(TM_WRONG);
    const f = this._forward();
    if (wrong) this._smShot(wrong, best ? best.pos : [this.playerPos[0] + f[0] * SM_STEP, this.playerPos[1] + f[1] * SM_STEP], 0.8, true);
  },

  // (8.3.0) The Cursed Park's chapter: the lightning pistol, with no shots to count. A hit is the
  // crackle, then a thunderclap where the ride stood; a miss, the crackle alone.
  _smLightning(room) {
    this.audio.play(this.audio.has(CP_CRACKLE) ? CP_CRACKLE : 'laser', { keep: true });
    const ride = room.ride && this.sm.sounds.includes(room.ride) ? room.ride : null;
    if (!ride) return;
    const [side, ahead] = this._rel(ride.pos);
    const d = dist2(ride.pos, this.playerPos);
    if (!(d > 0 && ahead > 0 && Math.abs(side) / d < CP_AIM)) return;
    const thunder = AB_THUNDERS.find((n) => this.audio.has(n));
    if (thunder) this._smShot(thunder, ride.pos, 1.0, true);
    this._smUnplace(ride, 80);
    room.ride = null;
    this._smTaskDone();
  },

  // (11.1.0) The Ship's chapter: a blow on a plank, beside the hole and once you have the planks; the third closes it.
  _smShipBlow(room) {
    if (room.step !== 2 || !room.hole || dist2(room.hole.pos, this.playerPos) >= SH_REACH) return;     // (11.9.0: no weapon, no click)
    if (room.blowGap > 0) return;
    room.blowGap = SH_BLOW_GAP; room.blows += 1;
    this.audio.play('sh_hammer', { volume: 1.0, keep: true });
    if (room.blows < SH_BLOWS) return;
    this._smUnplace(room.hole, 350); room.hole = null;
    this._smTaskDone();
  },

  // Volcanic Caves' chapter: the engine's note, by the car's speed.
  _smCaveEngine(room) {
    const frac = Math.max(0, Math.min(1, room.speed / SM_CAVE_SPEED));
    const last = VC_ENGINE_BANDS - 1;
    // (Half the engine's range: the car here reaches about half the mode's top speed.)
    const pos = frac * last * 0.55;
    let band = room.band;
    if (band < 0 || pos > band + 0.75 || pos < band - 0.75) band = Math.max(0, Math.min(last, Math.round(pos)));
    const vol = VC_ENGINE_LEVEL[0] + VC_ENGINE_LEVEL[1] * frac;
    if (band !== room.band || !(room.engine && room.engine.busy)) {
      const old = room.engine;
      if (old) old.fadeout(VC_ENGINE_BLEND);
      room.band = band;
      room.engine = this.audio.has(`engine_${band}`) ? this.audio.play(`engine_${band}`, { loops: -1, volume: vol, fadeMs: old ? 0 : 600 }) : null;
    } else if (room.engine) room.engine.setVolume(vol);
  },

  // The Edge's chapter: a piece of glass, one step ahead in the main direction nearest the way
  // you face, heard straight in front of you (as in The Edge, edge.js _edThrow).
  _smGlass(room) {
    if (room.throwT > 0) return;
    room.throwT = ED_THROW_GAP;
    const d = COMPASS_DIRS[mainOf(this.tn ? this.tn.face : 0)];
    const cell = [this.playerPos[0] + d[0] * SM_STEP, this.playerPos[1] + d[1] * SM_STEP];
    const { at: pos, below } = glassSpots(this.playerPos, this._forward(), SM_STEP);     // (9.1.12: the Edge's one rule, edge-rules.js)
    room.throws = (room.throws || 0) + 1;
    if (room.ok(cell)) {
      const n = this._edName(ED_GLASS_STONE);
      if (n) this.audio.play(n, { at: pos, volume: 0.9, keep: true });
      return;
    }
    const w = this._edName(ED_GLASS_WHOOSH);
    if (w) this.audio.play(w, { at: pos, volume: 0.9, keep: true });
    room.drops.push({ t: uniform(...ED_DROP_DELAY), pos: below });
  },

  // ---------------------------------------------------------------- the frame
  updateStory(dt) {
    const sm = this.sm;
    if (!sm || this.isPaused || this.state !== STATE) return;
    this._smUpdateSay(dt);
    if (this.sm !== sm || this.state !== STATE) return;
    // (8.3.0) What waits a moment: Bella's line after a door opens, the next chapter after one closes.
    if (sm.later) {
      sm.later.t -= dt;
      if (sm.later.t <= 0) { const f = sm.later.then; sm.later = null; f(); if (this.sm !== sm) return; }
    }
    // A sound heard out before what comes next (the twist's thunder).
    if (sm.waitFor && !(sm.waitFor.voice && sm.waitFor.voice.busy)) { const f = sm.waitFor.then; sm.waitFor = null; f(); if (this.sm !== sm) return; }
    const room = sm.room;
    if (!room) return;
    if (room.frame && sm.live) room.frame.call(this, room, dt);
    if (this.sm !== sm) return;
    for (const s of sm.sounds) this._smLevelSound(s);
    // (Bug sweep, 6 December 2026) A glass case's bell as you come to face it, turning as well as
    // stepping, as The Abyss and The Museum check it every frame: the twist's abyss practice area, and
    // The Museum's chapter once its case hums (the same conditions as the step's own calls; the bell
    // still rings once, holder.chimed).
    if (sm.twist && sm.twist.kind === 'abyss') this._smCaseChime(sm.twist.targets.find((s) => sm.sounds.includes(s)), sm.twist);
    else if (!sm.twist && sm.live && room.fire === 'case' && room.step === 1 && room.targets) this._smCaseChime(room.targets.find((s) => sm.sounds.includes(s)), room);
    const d = this._smLevelDoor();
    if (sm.phase === 'task' && !sm.twist && room.check) room.check.call(this, room, dt);
    if (this.sm !== sm) return;
    if (sm.phase === 'tune') {
      room.tuneWait -= dt;
      if (room.tuneWait <= 0 && !(room.tuneVoice && room.tuneVoice.busy)) { room.tuneVoice = null; sm.phase = 'task'; if (room.afterTune) room.afterTune.call(this, room); }
    }
    if (sm.phase === 'done' && sm.door && sm.door.open && d < SM_DOOR_REACH && !this._smTalking()) this._smThroughDoor();
  },

  // ---------------------------------------------------------------- walking
  _smStep(g) {
    const sm = this.sm; const room = sm && sm.room;
    if (!room || sm.phase === 'tune') return;
    let from = [...this.playerPos];
    if (room.drive || room.cave) return;
    // (8.2.27, Toy Memory's chapter: while the enemies are out you stand where you are, as in
    // the mode: a step only buzzes.)
    if (room.stand) { this.audio.play('boundary'); return; }
    if (room.events) {
      // An event's step (9.1.2, as events since 9.1.0): to the square next to yours nearest the
      // way you face, diagonals included; down, straight back; a sidestep, to your side.
      const face = this.tn ? this.tn.face : 0;
      const dir = SM_NEAR8[Math.round(wrapAngle(face + { up: 0, down: Math.PI, side_left: -Math.PI / 2, side_right: Math.PI / 2 }[g]) / (Math.PI / 4)) % 8];
      const to = [from[0] + dir[0] * SM_STEP, from[1] + dir[1] * SM_STEP];
      if (Math.abs(to[0]) > SM_HALF || Math.abs(to[1]) > SM_HALF) { this.audio.play('boundary'); return; }
      this.playerPos = to;
    } else {
      const f = this.playerFacing = this._forward();
      const dir = g === 'up' ? f : [-f[0], -f[1]];
      if (room.edge) {
        // (8.2.27, The Edge's chapter: a step goes in the main direction nearest the way you
        // face, as in The Edge. Off the path there is no step: a loose stone goes over, and you
        // stay where you are. Nobody falls in Story Mode.)
        const m = COMPASS_DIRS[mainOf(this.tn ? this.tn.face : 0)];
        const d = g === 'up' ? m : [-m[0], -m[1]];
        const to = [from[0] + d[0] * SM_STEP, from[1] + d[1] * SM_STEP];
        if (!room.ok(to)) {
          // (9.1.12) Heard straight ahead of the way you walked, as in The Edge (edge-rules.js kickSpot).
          const k = this._edName(ED_KICK);
          if (k) this.audio.play(k, { at: kickSpot(from, f, SM_STEP, g !== 'up'), volume: 0.9, keep: true });
          room.kicks = (room.kicks || 0) + 1;
          return;
        }
        this.playerPos = to;
      } else if (room.ok) {
        // A room with walls of its own: straight into one, its knock from where it
        // stands; at a slant, you slide along it.
        const to = [from[0] + dir[0] * SM_STEP, from[1] + dir[1] * SM_STEP];
        let dest = null;
        if (room.ok(to)) dest = to;
        else if (room.ok([to[0], from[1]]) && Math.abs(to[0] - from[0]) >= SM_STEP * 0.25) dest = [to[0], from[1]];
        else if (room.ok([from[0], to[1]]) && Math.abs(to[1] - from[1]) >= SM_STEP * 0.25) dest = [from[0], to[1]];
        if (!dest) {
          // The wall: the first spot along the step that is not floor.
          let hit = to;
          for (let k = 1; k <= 6; k++) { const q = [from[0] + dir[0] * SM_STEP * k / 6, from[1] + dir[1] * SM_STEP * k / 6]; if (!room.ok(q)) { hit = q; break; } }
          this.audio.play('wall', { at: hit });
          return;
        }
        this.playerPos = dest;
      } else if (!this._walkArena(dir, SM_STEP, SM_HALF, { sound: false })) return;
    }
    this._syncRoom();
    const steps = typeof room.steps === 'function' ? room.steps.call(this, room) : room.steps;
    const bank = (steps || SM_STEPS_STONE).filter((nm) => this.audio.has(nm));
    if (bank.length) this.audio.play(choice(bank));
    if (room.onStep && sm.live) room.onStep.call(this, room);
    if (sm.twist && sm.twist.kind === 'abyss') this._smCaseChime(sm.twist.targets.find((s) => sm.sounds.includes(s)), sm.twist);
    if (sm.phase === 'task' && !sm.twist && room.check) room.check.call(this, room, 0);
    if (this.sm === sm && sm.phase === 'done' && sm.door && sm.door.open && this._smLevelDoor() < SM_DOOR_REACH && !this._smTalking()) this._smThroughDoor();
  },

  // A glass case's chime as you come within reach of it, facing it.
  _smCaseChime(c, holder) {
    if (!c) return;
    const ready = this._smCaseReady(c);
    if (ready && !holder.chimed) { holder.chimed = true; this._smShot(CASE_CHIME, c.pos, 0.8, true); } else if (!ready) holder.chimed = false;
  },

  // Left and right: a turn; on chapter 10's road, a change of lane.
  _smSide(g) {
    const sm = this.sm; const room = sm && sm.room;
    if (room && room.drive) {
      if (sm.phase !== 'task') return;
      const lane = room.lane + (g === 'right' ? 1 : -1);
      if (lane < 0 || lane > 2) { this.audio.play('boundary'); return; }
      room.lane = lane;
      this.playerPos = [SM_LANES[lane], 0];
      return;
    }
    this._turnQuick(g === 'right' ? 1 : -1);
  },

  // The room's echo.
  _smRoom() {
    const sm = this.sm;
    if (!sm || !sm.room) return 'lab';
    if (sm.twist) return sm.twist.kind === 'guardian' ? null : 'battle';
    const room = sm.room;
    if (room.roomAt) return room.roomAt.call(this, room);
    const c = chapterOf(room.n);
    return c ? c.room : 'lab';
  },

  // Enter's report: the chapter, and whether its door is open. (Chapter 7's task.)
  _smReport() {
    const sm = this.sm;
    if (!sm) return;
    let text;
    if (sm.twist) text = 'Story Mode. A practice area.' + (sm.phase === 'task' ? ' Nothing here can hurt you.' : '');
    else {
      const c = CHAPTERS[sm.chapter - 1];
      const open = sm.door && sm.door.open ? ' The door is open.' : '';
      text = `Story Mode. Chapter ${c.n} of ${SM_CHAPTERS}, ${c.title}.${open}`;
    }
    this._report(text);
    const room = sm.room;
    if (room && room.onReport && sm.phase === 'task') room.onReport.call(this, room, text);
  },

  // Chapter 14: Bella calls from where she stands until you reach her.
  _smBellaCalls(dt) {
    const room = this.sm.room;
    if (this._smTalking()) return;
    room.wait -= dt;
    if (room.wait > 0) return;
    room.wait = uniform(...SM_CALL_GAP);
    room.calls = (room.calls % SM_CALLS) + 1;
    const id = `story.16.call.${room.calls}`;
    // With the Speech setting Off, or no recording of her call, a soft shimmering
    // beacon sounds where she stands instead (as Find the Voice's guide's).
    let cv = null; try { cv = this._smVoices(); } catch (e) { /* none */ }
    if (this._smSilent() || !cv || !cv.has(storyLine(id))) {
      if (!room.beacon) room.beacon = this._smPlace('event_beacon_shimmer', room.bella, { gain: 0.7, range: 48, floor: 0.18 });
      return;
    }
    this._smQueue(id, { pos: room.bella });
  },

  _smStopAll() {
    const sm = this.sm;
    if (!sm) return;
    this._smHush();
    this._smClearRoom(0);
    sm.stopped = true;
  },
};

// ------------------------------------------------------------------ the rooms
// Each chapter's room: SETUP[n] lays it out (`this` is the game). A room may give:
//   ok(p)      its own walls (a spot is floor); otherwise the open floor of SM_HALF
//   check()    whether the task is done (each frame, and after each step)
//   frame()    what moves, once its sounds are live
//   onLive()   what starts when Bella has given the task
//   onDone()   what stops when it is done
//   doorAt, doorHere   where its door opens (doorHere: where the task's goal is)
//   roomAt()   its echo, if it changes with where you stand
//   steps      its footsteps
const rect = (x0, x1, y0, y1) => (p) => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1;
const any = (...fs) => (p) => fs.some((f) => f(p));

const SETUP = {
  // 1. Welcome: centre the bell.
  1(room, p0) {
    room.bell = this._smPlace('event_beacon_bell', at(p0, uniform(70, 290) * Math.PI / 180, 22.0), { gain: 0.9, range: 50, floor: 0.25 });
    this._smBackground('evt_amb_water_drip', AMBIENCE_LEVEL * 0.7);
    room.check = function (r, dt) {
      const [side, ahead] = this._rel(r.bell.pos);
      const d = dist2(r.bell.pos, this.playerPos);
      r.held = ahead > 0 && Math.abs(side) / d < SM_CENTRED ? r.held + dt : 0;
      if (r.held >= SM_CENTRED_FOR) this._smTaskDone();
    };
    room.onDone = function (r) { this._smUnplace(r.bell, 1200); };
  },
  // 2. Turning: you begin facing any way but north. First, flick to north; then (once
  // her second line is heard) a held slide all the way round, past north and back.
  2(room) {
    this._face(choice([3, 4, 5, 6, 7, 8, 9]) * Math.PI / 6, true);
    this._smBackground('lab_04_dungeon_air', 0.5);
    room.turned = 0;
    room.check = function (r, dt) {
      if (r.step === 0) {
        const north = Math.abs(wrapPi(this.tn.face)) < 0.01 && !this.tn.turn;
        r.held = north ? r.held + dt : 0;
        if (r.held >= SM_NORTH_FOR) this._smNextPart(r);
      } else if (r.step === 2) {
        // Turned all the way round with a held slide, and the finger lifted.
        if (Math.abs(r.turned) >= TAU - SM_ROUND_SLACK && !this.sm.holding) this._smTaskDone();
      }
    };
    room.frame = function (r) {
      if (r.step === 2 && this.sm.holding) r.turned += wrapPi(this.tn.face - r.face);
      r.face = this.tn.face;
    };
  },
  // 3. In front and behind: the circling enemy.
  3(room, p0) {
    room.angle = uniform(0, TAU);
    room.circler = this._smPlace(choice(['obstacle_3', 'obstacle_5', 'obstacle_1']), at(p0, room.angle, SM_CIRCLE_R), { gain: 0.9, range: 40, floor: 0.2 });
    this._smBackground('drm_06_tribal_beat', 0.3);
    room.frame = function (r, dt) {
      r.angle = (r.angle + TAU / SM_CIRCLE_LAP * dt) % TAU;
      r.circler.pos = at([0, 0], r.angle, SM_CIRCLE_R);
    };
    room.check = function (r, dt) {
      const [, ahead] = this._rel(r.circler.pos);
      const d = dist2(r.circler.pos, this.playerPos);
      if (r.step === 0) {
        r.held = ahead < -0.75 * d ? r.held + dt : 0;
        if (r.held >= SM_BEHIND_FOR) { r.step = 1; r.held = 0; this.audio.play('ut_click', { volume: 0.6 }); }
      } else {
        r.held = ahead > 0.9 * d ? r.held + dt : 0;
        if (r.held >= SM_FRONT_FOR) this._smTaskDone();
      }
    };
    room.onDone = function (r) { this._smUnplace(r.circler, 1200); };
  },
  // 4. Distance and walking: the fountain.
  4(room, p0) {
    room.fountain = this._smPlace(this._smEventName('evt_amb_waterfall'), at(p0, uniform(0, TAU), 26.0), { gain: 1.0, range: SM_FOUNTAIN_RANGE, floor: 0.04, always: true });
    this._smBackground('evt_amb_morning_birds', AMBIENCE_LEVEL * 0.8);
    room.check = function (r) { if (dist2(r.fountain.pos, this.playerPos) <= SM_FOUNTAIN_REACH) this._smTaskDone(); };
  },
  // 5. Running and walking backwards: run to a far bell (a held slide up); then back
  // away from it (a held slide down).
  5(room) {
    this.playerPos = [0.0, SM_RUN_FROM];
    room.goal = [0.0, -SM_RUN_FROM];
    room.bell = this._smPlace('event_beacon_bell', room.goal, { gain: 0.9, range: 60, floor: 0.25 });
    room.runs = 0; room.backs = 0;
    this._smBackground('evt_amb_morning_birds', AMBIENCE_LEVEL * 0.6);
    room.onStep = function (r) {
      const s = this.stride;
      if (r.step === 0 && s && s.dir === 'up') r.runs += 1;
      if (r.step === 2 && s && s.dir === 'down') r.backs += 1;
    };
    room.check = function (r) {
      if (r.step === 0 && (r.runs >= SM_RUN_STEPS || (r.runs >= 2 && dist2(r.goal, this.playerPos) < SM_REACH + 1))) this._smNextPart(r);
      else if (r.step === 2 && r.backs >= SM_BACK_STEPS) this._smTaskDone();
    };
    room.onDone = function (r) { this._smUnplace(r.bell, 1200); };
  },
  // 6. Walls and edges: an L-shaped corridor, north and then east, a chime at its end.
  6(room) {
    // (7.5.1, Russell: the door never opens where you stand. The corridor runs on five
    // steps past the chime, to the door.)
    room.ok = any(rect(-1.6, 1.6, -16.6, 1.6), rect(-1.6, 31.6, -16.6, -13.4));
    room.end = [15.0, -15.0];
    room.chime = this._smPlace('event_beacon_shimmer', room.end, { gain: 0.8, range: 40, floor: 0.2 });
    this._smBackground('lab_01_cavewind', 0.6);
    room.doorAt = [30.0, -15.0];
    room.check = function (r) { if (dist2(r.end, this.playerPos) < SM_REACH) this._smTaskDone(); };
    room.onDone = function (r) { this._smUnplace(r.chime, 600); };
  },
  // 7. Echo: the small room, and the great hall two steps ahead.
  7(room) {
    this.playerPos = [0.0, SM_SMALL_BACK - SM_STEP];
    const small = rect(-SM_SMALL_HALF, SM_SMALL_HALF, SM_HALL_FROM + 0.01, SM_SMALL_BACK);
    const hall = rect(-SM_HALF, SM_HALF, SM_HALL_FAR, SM_HALL_FROM);
    room.ok = any(small, hall);
    room.doorOk = (p) => hall(p) && p[1] < SM_HALL_FROM - 6;
    room.roomAt = function () { return this.playerPos[1] > SM_HALL_FROM ? 'lab' : 'cathedral'; };
    room.check = function () { if (this.playerPos[1] <= SM_HALL_DONE) this._smTaskDone(); };
  },
  // 8. The report: double tap, and listen.
  8(room) {
    this._smBackground('lab_03_scifi_cave', 0.5);
    room.onReport = function (r, text) { if (r.reported === undefined) r.reported = 0.8 + String(text).length * 0.065; };
    room.check = function (r, dt) {
      if (r.reported === undefined) return;
      r.reported -= dt;
      if (r.reported <= 0) this._smTaskDone();
    };
  },
  // 9. Standard Mode: a tiny labyrinth, and its exit's beep.
  9(room) {
    // (The labyrinth runs on five steps past its exit, to the door. 7.5.1.)
    room.ok = any(rect(-1.6, 1.6, -13.6, 1.6), rect(-1.6, 13.6, -13.6, -10.4), rect(10.4, 13.6, -40.6, -10.4));
    room.exit = [12.0, -24.0];
    room.beep = 0;
    room.doorAt = [12.0, -39.0];
    this._smBackground('lab_02_scary_cave', 0.6);
    room.frame = function (r, dt) {
      if (this.sm.phase !== 'task') return;
      const d = dist2(r.exit, this.playerPos) / SM_STEP;    // (the labyrinth's own steps)
      r.beep -= dt;
      if (r.beep > 0) return;
      r.beep = Math.max(0.15, d * 0.05 * SM_STEP);
      const pitch = Math.max(0, Math.min(19, 19 - Math.trunc(d)));
      const level = Math.max(0.2, 1 - d * SM_STEP / 300);
      this.audio.play('prox_' + pitch, { at: r.exit, volume: level * 0.4 });
    };
    room.check = function (r) { if (dist2(r.exit, this.playerPos) < SM_REACH) this._smTaskDone(); };
  },
  // 10. Battle Mode: three enemies standing still.
  10(room, p0) {
    room.targets = [];
    room.fire = 'battle';
    this._smEnemies(room.targets, p0);
    this._smBackground('drm_06_tribal_beat', 0.3);
  },
  // 11. Toy Memory (8.2.27): the fountain; a music box to walk into; the toy, once; then two
  // enemies sounding in turn, and the narrow laser for the one that matches.
  11(room, p0) {
    const amb = this._tmName(TM_AMBIENCE);
    if (amb && this.audio.has(amb)) this.sm.bg = this.audio.play(amb, { loops: -1, volume: AMBIENCE_LEVEL, fadeMs: 800, send: BACKGROUND_SEND });
    room.fire = 'toy';
    room.boxPos = slotPos(p0, choice(SM_TOY_BOX_SLOTS), SM_TOY_BOX_STEPS * SM_STEP);
    room.box = this._smPlace(this._tmName(TM_BEACON), room.boxPos, { gain: 0.7, range: 60, floor: 0.2 });
    room.enemies = []; room.turn = 0; room.t = 0; room.shotT = 0; room.toyT = null; room.afterToy = null; room.stand = false;
    room.check = function (r) {
      if (r.step !== 0 || r.toyT !== null || dist2(r.boxPos, this.playerPos) > TM_BOX_REACH) return;
      // Walked into the box: it opens, and a moment later the toy plays, once.
      this._smUnplace(r.box, 80); r.box = null;
      const open = this._tmName(TM_OPEN);
      if (open) this.audio.play(open, { volume: 0.9, keep: true });
      const pool = TM_ENEMY_SOUNDS.filter((n) => this.audio.has(n));
      r.toy = choice(pool);
      r.other = choice(pool.filter((n) => n !== r.toy));
      r.toyT = SM_TOY_AFTER_OPEN;
    };
    room.frame = function (r, dt) {
      r.shotT = Math.max(0, r.shotT - dt);
      if (r.toyT !== null && r.toyT > 0) {
        r.toyT -= dt;
        if (r.toyT <= 0) {
          const v = r.toy ? this.audio.play(r.toy, { volume: 1.0, keep: true }) : null;
          r.toyPlays = (r.toyPlays || 0) + 1;
          const e = r.toy ? this.audio.entries.get(r.toy) : null;
          r.afterToy = (e && e.dry && e.dry.frames ? e.dry.frames / 44100 : 1.0) + SM_TOY_AFTER_TOY;
          r.toyVoice = v;
        }
        return;
      }
      if (r.afterToy !== null && r.afterToy > 0) {
        r.afterToy -= dt;
        if (r.afterToy <= 0) this._smNextPart(r);
        return;
      }
      if (r.step !== 2 || this.sm.phase !== 'task') return;
      if (!r.enemies.length && !r.made) {
        // Two enemies, five steps away, on the quick turn's steps, a third of a circle apart or
        // more, in clockwise order; one of them has the toy's sound.
        r.made = true;
        const first = Math.floor(rand() * 12);
        const slots = [first, (first + choice([4, 5, 6, 7, 8])) % 12].sort((a, b) => a - b);
        const match = rand() < 0.5 ? 0 : 1;
        r.enemies = slots.map((slot, i) => ({ slot, pos: slotPos(this.playerPos, slot, TM_ENEMY_DIST), sound: i === match ? r.toy : r.other, match: i === match }));
        r.stand = true;
        r.turn = 0; r.t = 0.3;
      }
      if (!r.enemies.length) return;
      r.t -= dt;
      if (r.t > 0) return;
      const i = r.turn % r.enemies.length;
      const e = r.enemies[i];
      this.audio.play(e.sound, { at: e.pos, volume: 0.9 });
      const pair = this.audio.entries.get(e.sound);
      const len = pair && pair.dry && pair.dry.frames ? pair.dry.frames / 44100 : 1.0;
      const last = i === r.enemies.length - 1;
      r.t = len + (last ? TM_ROUND_PAUSE : TM_TURN_GAP);
      r.turn = i + 1;
    };
    room.onDone = function (r) { r.stand = false; };
  },
  // 12. Driving Mode: the middle lane, a car coming straight at you; change lanes.
  12(room) {
    room.drive = true;
    room.lane = 1;
    this.playerPos = [SM_LANES[1], 0];
    room.car = { pos: [SM_LANES[1], -SM_CAR_FROM], lane: 1, passed: false };
    room.carSound = this._smPlace('enemy_car_oncoming', room.car.pos, { gain: 1.0, range: 70, floor: 0.08 });
    // Your engine runs from the moment you arrive, while Bella talks (7.5.1, Russell).
    room.engine = this.audio.play('engine_8', { loops: -1, volume: 0.45, fadeMs: 600 });
    room.frame = function (r, dt) {
      const c = r.car;
      if (!r.carSound) return;
      // It comes on until it is close; in your lane, it waits there for you to move.
      const stop = c.lane === r.lane && !c.passed ? -SM_CAR_WAIT : Infinity;
      c.pos[1] = Math.min(stop, c.pos[1] + SM_CAR_SPEED * dt);
      if (c.lane !== r.lane && c.pos[1] > -SM_CAR_WAIT) c.passed = true;
      r.carSound.pos = c.pos;
      if (c.pos[1] > SM_CAR_GONE) { this._smUnplace(r.carSound, 800); r.carSound = null; }
    };
    room.check = function (r) { if (r.car.passed && r.car.pos[1] > 4.0) this._smTaskDone(); };
    room.onDone = function (r) {
      // Off the road: on foot again, for the door.
      r.drive = false;
      if (r.engine) { r.engine.fadeout(1200); r.engine = null; }
      this._face(0, true);
    };
  },
  // 13. Volcanic Caves (8.2.27): the cave's air and lava, the engine idling, a bomb ticking off to
  // one side (it cannot go off here), and the hole, beeping: turn to it, hold the throttle, drive in.
  13(room, p0) {
    room.cave = true;
    room.steps = [];
    room.speed = 0; room.throttle = false; room.band = -1; room.rockT = 0; room.beep = 0; room.drop = null;
    const air = this._vcName(VC_AIR); const lava = this._vcName(VC_LAVA);
    if (air && this.audio.has(air)) this.sm.bg = this.audio.play(air, { loops: -1, volume: VC_AIR_LEVEL, fadeMs: 800, send: BACKGROUND_SEND });
    if (lava && this.audio.has(lava)) this.sm.extra.push(this.audio.play(lava, { loops: -1, volume: lavaLevel(SM_CAVE_LAVA_DEPTH), fadeMs: 800 }));
    // The hole: any way but ahead (two to ten flicks round), so there is a turn to make.
    const bearing = choice([2, 3, 4, 5, 6, 7, 8, 9, 10]) * (TAU / 12);
    room.hole = at(p0, bearing, SM_CAVE_HOLE);
    // The bomb: well off the line to the hole.
    room.bomb = { pos: at(p0, bearing + choice([-1, 1]) * uniform(1.6, 2.4), SM_CAVE_BOMB), t: 0.2, tock: false };
    // Your engine runs from the moment you arrive, while Bella talks (as on the road).
    this._smCaveEngine(room);
    room.frame = function (r, dt) {
      r.rockT = Math.max(0, r.rockT - dt);
      if (r.drop) {
        // Into the hole: the pop, then the landing, then the chapter's chime.
        r.drop.t -= dt;
        if (!r.drop.landed && r.drop.t <= 0) {
          r.drop.landed = true;
          const land = this._vcName(VC_LAND);
          if (land) this.audio.play(land, { volume: 0.9, keep: true });
          r.drop.t = 0.9;
        } else if (r.drop.landed && r.drop.t <= 0) { r.drop = null; r.cave = false; this._smTaskDone(); }
        return;
      }
      if (!r.cave) return;
      const task = this.sm.phase === 'task';
      if (!task) r.throttle = false;
      if (r.throttle) r.speed = Math.min(SM_CAVE_SPEED, r.speed + VC_ACCEL * dt);
      else r.speed = Math.max(0, r.speed - VC_COAST * dt);
      if (r.speed > 0) {
        const f = this._forward();
        const to = [this.playerPos[0] + f[0] * r.speed * dt, this.playerPos[1] + f[1] * r.speed * dt];
        const cl = [Math.max(-SM_CAVE_EDGE, Math.min(SM_CAVE_EDGE, to[0])), Math.max(-SM_CAVE_EDGE, Math.min(SM_CAVE_EDGE, to[1]))];
        if (cl[0] !== to[0] || cl[1] !== to[1]) {
          // The cave's edge: a thud of rock, and the car stops.
          if (r.rockT <= 0) { const rock = this._vcName(VC_ROCK); if (rock) this._smShot(rock, [to[0] + f[0] * 2, to[1] + f[1] * 2], 0.9, true); r.rockT = 0.8; }
          r.speed = 0;
        }
        this.playerPos = cl;
        this._syncRoom();
      }
      this._smCaveEngine(r);
      if (!task) return;
      // The bomb, ticking like a clock: tick, tock.
      r.bomb.t -= dt;
      if (r.bomb.t <= 0) {
        r.bomb.t += VC_TICK_EVERY;
        r.bomb.tock = !r.bomb.tock;
        const nm = this._vcName(r.bomb.tock ? VC_TOCK : VC_TICK) || this._vcName(VC_TICK);
        if (nm) this._smShot(nm, r.bomb.pos, 0.8);
      }
      // The hole's beep: faster and higher the nearer you are.
      const d = dist2(r.hole, this.playerPos);
      r.beep -= dt;
      if (r.beep <= 0) {
        const cells = d / SM_STEP;
        r.beep = Math.max(0.15, cells * 0.05);
        const pitch = Math.max(0, Math.min(19, 19 - Math.trunc(cells)));
        this.audio.play('prox_' + pitch, { at: r.hole, volume: Math.max(0.2, 1 - d / 300) * 0.45 });
      }
      if (d <= SM_CAVE_REACH) {
        const pop = this._vcName(VC_POP);
        if (pop) this.audio.play(pop, { at: r.hole, volume: 1.0, keep: true });
        r.speed = 0; r.throttle = false;
        this._smCaveEngine(r);
        r.drop = { t: VC_LAND_AT, landed: false };
      }
    };
    room.onDone = function (r) {
      // Out of the car: on foot again, for the door. (Bug sweep, 6 December 2026: with footsteps; the
      // cave's are none while driving, and every step to the door was silent.)
      r.cave = false;
      r.steps = SM_STEPS_STONE;
      if (r.engine) { r.engine.fadeout(1200); r.engine = null; }
    };
  },
  // 14. Tower Mode: the stairs.
  14(room, p0) {
    room.goal = at(p0, uniform(0, TAU), 20.0);
    room.stairs = this._smPlace('stairs_beacon', room.goal, { gain: 0.9, range: 45, floor: 0.2 });
    this._smBackground('tow_01_night_castle', 0.6);
    room.check = function (r) { if (dist2(r.goal, this.playerPos) < SM_REACH) this._smTaskDone(); };
    room.onDone = function (r) { this._smUnplace(r.stairs, 800); };
  },
  // 15. Island Mode: the elevator, its hum and its chime.
  15(room, p0) {
    room.goal = at(p0, uniform(0, TAU), 20.0);
    room.hum = this._smPlace('elevator_hum', room.goal, { gain: 0.8, range: 45, floor: 0.2 });
    room.chimeT = 0.5;
    room.steps = ['step_sand_1', 'step_sand_2', 'step_sand_3', 'step_sand_4'];
    this._smBackground('island_02_sandy_beach_calm', 0.7);
    room.frame = function (r, dt) {
      if (!r.hum) return;
      r.chimeT -= dt;
      if (r.chimeT <= 0) { r.chimeT = 1.6; this._smShot('elevator_ding', r.goal, 0.8); }
    };
    room.check = function (r) { if (dist2(r.goal, this.playerPos) < SM_REACH) this._smTaskDone(); };
    room.onDone = function (r) { this._smUnplace(r.hum, 800); r.hum = null; };
  },
  // 16. Find the Voice: Bella calls from where she stands.
  16(room, p0) {
    room.bella = at(p0, uniform(0, TAU), uniform(...SM_BELLA_DIST));
    room.calls = 0; room.wait = 0.8;
    room.frame = function (r, dt) { if (this.sm.phase === 'task') this._smBellaCalls(dt); };
    room.check = function (r) { if (dist2(r.bella, this.playerPos) <= SM_BELLA_REACH) this._smTaskDone(); };
    room.onDone = function (r) { if (r.beacon) this._smUnplace(r.beacon, 300); };
  },
  // 17. The Abyss: glass underfoot, a sleeping creature, the door the goal.
  17(room, p0) {
    const b = uniform(-0.7, 0.7);
    const door = at(p0, b, 27.0);
    const mid = at(p0, b, 13.5);
    const side = choice([-1, 1]) * uniform(4.0, 6.0);
    room.creature = this._smPlace(this._smEventName(AB_IDLE), [mid[0] + Math.cos(b) * side, mid[1] + Math.sin(b) * side], { gain: 0.9, range: 36, floor: 0.12 });
    room.steps = AB_STEPS_GLASS;
    this._smBackground(AB_BACKGROUND, AMBIENCE_LEVEL);
    this._smOpenDoor(door, { sound: false });
    room.doorHere = true;
    room.check = function () { const dr = this.sm.door; if (dr && dist2(dr.pos, this.playerPos) < SM_DOOR_REACH) this._smTaskDone(); };
  },
  // 18. The Edge (8.2.27): gravel underfoot, the wind of the abyss, the buzzer at the far side. A
  // square of gravel five steps across; the ledge leaves the middle of its north side, runs two
  // steps, bends east for two, north again for two, and opens out, three wide. Glass tells the
  // way; a step off the path is not taken (nobody falls here).
  18(room) {
    room.edge = true;
    room.fire = 'glass';
    room.steps = ED_STEPS;
    room.drops = []; room.throwT = 0;
    room.ok = any(rect(-7.6, 7.6, -7.6, 7.6), rect(-1.6, 1.6, -13.6, -7.6), rect(-1.6, 7.6, -13.6, -10.4),
      rect(4.4, 7.6, -19.6, -10.4), rect(1.4, 10.6, -40.6, -19.6));
    room.goal = [...SM_EDGE_GOAL];
    room.doorAt = [...SM_EDGE_DOOR];
    room.buzz = { voice: null, t: 0.4 };
    const wind = this._edName(ED_BACKGROUND);
    if (wind && this.audio.has(wind)) this.sm.bg = this.audio.play(wind, { loops: -1, volume: AMBIENCE_LEVEL, fadeMs: 800, send: BACKGROUND_SEND });
    room.frame = function (r, dt) {
      r.throwT = Math.max(0, r.throwT - dt);
      for (const dr of r.drops) {
        dr.t -= dt;
        if (dr.t > 0) continue;
        const n = this._edName(ED_GLASS_BELOW);
        if (n) this.audio.play(n, { at: dr.pos, volume: ED_DROP_LEVEL, keep: true });
      }
      r.drops = r.drops.filter((dr) => dr.t > 0);
      // The buzzer, from the far side, until you reach it.
      const bz = r.buzz;
      if (!bz) return;
      bz.t -= dt;
      if (bz.voice && !bz.voice.busy) bz.voice = null;
      if (!bz.voice && bz.t <= 0 && this.sm.phase === 'task' && this.audio.has(MU_BUZZER)) {
        bz.voice = this.audio.play(MU_BUZZER, { volume: 0.0, keep: true });
        bz.t = MU_BUZZ_GAP + MU_BUZZ_LEN;
      }
      if (bz.voice) {
        const [l, r2] = this._smLevels(r.goal, ED_BUZZ_GAIN, ED_BUZZ_RANGE, ED_BUZZ_FLOOR);
        bz.voice.setVolume(l, r2, this._behind(r.goal));
      }
    };
    room.check = function (r) { if (dist2(r.goal, this.playerPos) < 1.0) this._smTaskDone(); };
    room.onDone = function (r) { if (r.buzz && r.buzz.voice) r.buzz.voice.fadeout(200); r.buzz = null; };
    room.stopRoom = function (r) { if (r.buzz && r.buzz.voice) r.buzz.voice.stop(); };
  },
  // 19. Water Park: the diving board among the attractions.
  19(room, p0) {
    const b = uniform(0, TAU);
    room.board = at(p0, b, 24.0);
    room.shots = [
      { name: 'wp_board', pos: room.board, every: 1.3, t: 0.4, volume: 0.95 },
      { name: 'wp_wave', pos: at(p0, b + 1.3, 20.0), every: 3.2, t: 1.2, volume: 0.8 },
      { name: this._smEventName('evt_water_splash'), pos: at(p0, b - 1.4, 22.0), every: 4.1, t: 2.3, volume: 0.8 },
    ];
    this._smPlace('wp_bucket_fill', at(p0, b + 2.6, 18.0), { gain: 0.6, range: 40, floor: 0.12 });
    this._smPlace('wp_organ', at(p0, b - 2.6, 18.0), { gain: 0.45, range: 40, floor: 0.12 });
    this._smBackground('wp_park', 0.35);
    room.frame = function (r, dt) { for (const s of r.shots) { s.t -= dt; if (s.t <= 0) { s.t += s.every; this._smShot(s.name, s.pos, s.volume); } } };
    room.check = function (r) { if (dist2(r.board, this.playerPos) <= 5.0) this._smTaskDone(); };
  },
  // The Cursed Park (8.3.0, Russell, 5 December 2026): silence, and one slow ride hunting you, the
  // water slide by its staircase beacon. It cannot hurt you here: it stops a couple of steps away. Shoot
  // it down with the lightning pistol: its crackle, and a thunderclap where it stood.
  cursed(room, p0) {
    try { makeCursedSounds(this.audio); } catch (e) { /* the laser stands in */ }
    room.fire = 'cursed';
    room.ride = this._smPlace('stairs_beacon', at(p0, uniform(0, TAU), 24.0), { gain: 1.0, range: 50, floor: 0.2 });
    room.targets = room.ride ? [room.ride] : [];
    room.frame = function (r, dt) {
      if (!r.ride || this.sm.phase !== 'task') return;
      const d = dist2(r.ride.pos, this.playerPos);
      if (d <= 6.0) return;
      const k = Math.min(SM_CURSED_SPEED * dt, d - 6.0) / d;
      r.ride.pos = [r.ride.pos[0] + (this.playerPos[0] - r.ride.pos[0]) * k, r.ride.pos[1] + (this.playerPos[1] - r.ride.pos[1]) * k];
    };
  },
  // 22. The Ship (11.1.0): the lower deck, the engine astern. The planks knock, as in the mode; then the hole, its bell, three blows.
  ship(room, p0) {
    this._smBackground('island_06_wind_and_waves_muffled', 0.3);
    room.fire = 'ship'; room.blows = 0; room.blowGap = 0; room.call = 0.3;
    room.steps = ['step_water_1', 'step_water_2', 'step_water_3', 'step_water_4'].filter((n) => this.audio.has(n));
    if (!room.steps.length) room.steps = SM_STEPS_STONE;
    this._smPlace('sh_engine', at(p0, Math.PI, 26.0), { gain: 0.7, range: 60, floor: 0.25, always: true });
    const b = uniform(-60, 60) * Math.PI / 180;
    room.planks = at(p0, b, 15.0);
    room.hole = this._smPlace('sh_leak', at(p0, b + uniform(110, 250) * Math.PI / 180, 18.0), { gain: 0.9, range: 50, floor: 0.16 });
    room.check = function (r) {
      if (r.step !== 0 || dist2(r.planks, this.playerPos) >= SH_REACH) return;
      this.audio.play('sh_hammer', { volume: 0.9, keep: true });
      this._smNextPart(r);
    };
    room.frame = function (r, dt) {
      r.blowGap = Math.max(0, r.blowGap - dt);
      if (this.sm.phase !== 'task') return;
      if (r.step === 0) { r.call -= dt; if (r.call <= 0) { r.call += SH_CALL_EVERY; const [l, q] = this._smLevels(r.planks, 1.0, 50, 0.2); this.audio.play('sh_hammer', { at: r.planks, volume: Math.max(l, q), rate: SH_CALL_RATE }); } }
      if (r.step === 2 && r.hole) { const d = dist2(r.hole.pos, this.playerPos); if (d < SH_REACH && !r.near) { r.near = true; this._smShot(SH_CHIME, r.hole.pos, 0.9, true); } else if (d > SH_REACH + 2) r.near = false; }
    };
  },
  // 20. The Museum: follow the memory's tune; then a glass case hums: smash it.
  20(room, p0) {
    if (!this.audio.has('event_beacon_story_tune')) addMade(this.audio, 'event_beacon_story_tune', tuneSound([0, 2, 4, 5, 4, 2]));
    room.memory = at(p0, uniform(0, TAU), 22.0);
    room.tune = this._smPlace('event_beacon_story_tune', room.memory, { gain: 0.75, range: 60, floor: 0.25 });
    room.targets = [];
    room.check = function (r) {
      if (r.step === 0 && r.tune && dist2(r.memory, this.playerPos) <= 3.5) {
        // The memory found: its tune plays once, whole; then the case starts to hum.
        this._smUnplace(r.tune, 100);
        r.tune = null;
        this.sm.phase = 'tune';
        r.tuneVoice = this.audio.play('event_beacon_story_tune', { volume: 0.8, keep: true });
        r.tuneWait = 0.2;
      }
    };
    room.afterTune = function (r) {
      r.step = 1;
      r.fire = 'case';
      const c = this._smPlace(this._smEventName(CASE_SOUND), at(this.playerPos, uniform(0, TAU), 18.0), { gain: 0.75, range: 50, floor: 0.2 });
      if (c) { c.pos[0] = Math.max(-SM_HALF + 3, Math.min(SM_HALF - 3, c.pos[0])); c.pos[1] = Math.max(-SM_HALF + 3, Math.min(SM_HALF - 3, c.pos[1])); r.targets.push(c); }
    };
    room.onStep = function (r) { if (r.step === 1) this._smCaseChime(r.targets.find((s) => this.sm.sounds.includes(s)), r); };
  },
  // 21. Ultimate Mode: one place's background gives way to the next across a border.
  21(room) {
    this.playerPos = [0.0, SM_AREA_START];
    room.a = this._smEventName('evt_amb_forest_night', 'amb');
    room.b = this._smEventName('evt_amb_market', 'amb');
    room.va = room.a ? this.audio.play(room.a, { loops: -1, volume: AMBIENCE_LEVEL, fadeMs: 800, send: BACKGROUND_SEND }) : null;
    room.vb = null;
    this.sm.extra.push(room.va);
    room.steps = function (r) { return this.playerPos[1] > 0 ? ['step_grass_1', 'step_grass_2', 'step_grass_3', 'step_grass_4'] : SM_STEPS_STONE; };
    room.onLive = function (r) { r.vb = r.b ? this.audio.play(r.b, { loops: -1, volume: 0.0, fadeMs: 300, send: BACKGROUND_SEND }) : null; this.sm.extra.push(r.vb); };
    room.frame = function (r) {
      // Heard only near the border: within two steps of it, the next place rises.
      const t = Math.max(0, Math.min(1, (SM_AREA_BLEND - this.playerPos[1]) / (2 * SM_AREA_BLEND)));
      if (r.va) r.va.setVolume(AMBIENCE_LEVEL * (1 - t));
      if (r.vb) r.vb.setVolume(AMBIENCE_LEVEL * t);
    };
    room.check = function () { if (this.playerPos[1] <= SM_AREA_DONE) this._smTaskDone(); };
    room.roomAt = function () { return this.playerPos[1] > 0 ? 'lab' : 'hall'; };
  },
  // 22. The compass: turn it on; follow its beep to a safe zone you cannot otherwise hear.
  22(room, p0) {
    makeUltimateSounds(this.audio);
    room.goal = at(p0, uniform(0.5, TAU - 0.5), SM_COMPASS_DIST);
    room.compass = true;
    room.beep = 0;
    this._smBackground('lab_02_scary_cave', 0.6);
    room.frame = function (r, dt) {
      if (!r.on) return;
      r.beep -= dt;
      if (r.beep > 0) return;
      r.beep = this.tn.turn ? COMPASS_BEEP_TURNING : COMPASS_BEEP_EVERY;
      const f = this._forward();
      const dx = r.goal[0] - this.playerPos[0]; const dy = r.goal[1] - this.playerPos[1];
      const d = Math.hypot(dx, dy);
      const dot = d > 1e-6 ? (f[0] * dx + f[1] * dy) / d : 1;
      this.audio.play(compassName(Math.round((dot + 1) / 2 * 8)), { at: r.goal, volume: GUIDE_LEVEL, send: 0, keep: true });
    };
    room.check = function (r, dt) {
      if (r.arrived) { r.saidFor -= dt; if (r.saidFor <= 0) this._smTaskDone(); return; }
      if (!r.used || dist2(r.goal, this.playerPos) >= SM_REACH) return;
      if (r.on) this._smCompass(false, true);
      // Arrived: the compass says so, and the safe zone's own air comes in.
      this.tts.speak('You are in the safe zone. Compass off.', { interrupt: true });
      this._smBackground('evt_amb_ocean_night', AMBIENCE_LEVEL);
      r.saidFor = 2.5;
      r.arrived = true;
    };
  },
  // 23. Safe zones and characters: Mother Hazel greets you from where she stands; step
  // up beside her, and she tells you something and gives you her gift.
  23(room, p0) {
    room.hazel = at(p0, uniform(0, TAU), SM_HAZEL_DIST);
    room.greet = 0; room.wait = 0.6;
    room.steps = ['step_grass_1', 'step_grass_2', 'step_grass_3', 'step_grass_4'];
    this._smBackground('evt_amb_witch', AMBIENCE_LEVEL);
    room.frame = function (r, dt) {
      if (this.sm.phase !== 'task' || r.met || this._smTalking()) return;
      r.wait -= dt;
      if (r.wait > 0) return;
      r.wait = uniform(...SM_GREET_GAP);
      r.greet = (r.greet % HAZEL.greet.length) + 1;
      const ln = HAZEL.greet[r.greet - 1];
      // With the Speech setting Off, or no recording of her greeting, a soft shimmering
      // beacon sounds where she stands instead, as for Bella in chapter 14 (7.5.2).
      let cv = null; try { cv = this._smVoices(); } catch (e) { /* none */ }
      if (this._smSilent() || !cv || !cv.has(ln)) {
        if (!r.beacon) r.beacon = this._smPlace('event_beacon_shimmer', r.hazel, { gain: 0.7, range: 48, floor: 0.18 });
        return;
      }
      this._smQueueLine(ln, { pos: r.hazel });
    };
    room.check = function (r) {
      if (r.met || dist2(r.hazel, this.playerPos) > SM_HAZEL_REACH) return;
      r.met = true;
      if (r.beacon) { this._smUnplace(r.beacon, 300); r.beacon = null; }
      this.sm.say.queue = [];
      this._smQueueLine(HAZEL.story, { pos: r.hazel });
      this._smQueueLine(HAZEL.gift, {
        pos: r.hazel,
        after: () => { if (this.sm.room !== r) return; this._smShot('potion_drink', r.hazel, 0.9, true); this._smTaskDone(); },
      });
    };
  },
  // 24. Chaos Mode: a level's exit, the Morse signal.
  24(room, p0) {
    this._smBackground('drm_03_loop_75', 0.25);
    // The level's exit, the Morse signal, is the goal; reached, it falls silent and the
    // door opens somewhere else in the room, to walk to (7.5.1, Russell: the door never
    // opens where you stand).
    room.exit = at(p0, uniform(0, TAU), 22.0);
    room.exitSound = this._smPlace(SM_DOOR, room.exit, { gain: SM_DOOR_LEVEL, range: 45, floor: 0.2 });
    room.onLive = function () { const th = AB_THUNDERS.find((s) => this.audio.has(s)); if (th) this.audio.play(th, { volume: 0.6 }); };
    room.check = function (r) { if (dist2(r.exit, this.playerPos) < SM_DOOR_REACH) this._smTaskDone(); };
    room.onDone = function (r) { this._smUnplace(r.exitSound, 200); r.exitSound = null; };
  },
  // 25. Events: a collecting mission, stepped square to square the way you face (9.1.2).
  25(room) {
    room.events = true;
    room.items = 0;
    this._smBackground('evt_amb_campfire', AMBIENCE_LEVEL);
    room.next = function (r) {
      const spots = [];
      for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
        const p = [this.playerPos[0] + i * SM_STEP, this.playerPos[1] + j * SM_STEP];
        const d = Math.abs(i) + Math.abs(j);
        if (d >= 3 && d <= 5 && Math.abs(p[0]) <= SM_HALF - 3 && Math.abs(p[1]) <= SM_HALF - 3) spots.push(p);
      }
      r.item = this._smPlace('event_beacon_bell', choice(spots), { gain: 0.9, range: 40, floor: 0.2 });
    };
    room.onLive = function (r) { r.next.call(this, r); };
    room.check = function (r) {
      if (!r.item || dist2(r.item.pos, this.playerPos) > 1.0) return;
      this._smShot('event_pickup_bell', this._ahead(), 0.9, true);     // (11.5.2: in front of you, as in the events)
      this._smUnplace(r.item, 80);
      r.item = null;
      r.items += 1;
      if (r.items >= SM_ITEMS) this._smTaskDone(); else r.next.call(this, r);
    };
  },
  // 26. Help and settings: no task.
  26() {
    this._smBackground('evt_amb_fireplace', AMBIENCE_LEVEL * 0.8);
  },
};

// ------------------------------------------------------------------ help
const HELP_SECTIONS = [
  ['Story Mode', [
    { title: 'Story Mode', sound: null, desc: 'Story Mode is a walk through how Endless Labyrinth works, in twenty-eight chapters, told by Bella, the game\'s own voice. The first chapters are the basics: headphones and centring a sound, turning with a flick and with a held slide, walking, telling in front from behind, running and walking backwards, walls and edges, echo, and the report. Then there is a chapter for nearly every mode, from Standard Mode to Chaos Mode (The Monastery and Wizard have none), the modes found inside others among them, each after the mode it is inside (Toy Memory after Battle, Volcanic Caves after Driving and The Edge after The Abyss), The Cursed Park right after Water Park, and The Ship after The Museum, with three for World Survival Mode: the world, the compass, and the safe zones and their characters. Then Events, and last of all help and settings. Each chapter is a room with one small task: as you arrive, Bella tells you about it, then gives you the task. Only the room\'s background plays while she talks; everything you play with starts once she has finished. Nothing can hurt you, there is no clock, and no task can be failed: take as long as you like. You turn and walk as in every walking mode (see General Turning), except on the road in the Driving chapter, where north stays ahead, as it does in that mode. In the Events chapter you turn as in an event: a step goes to the square nearest the way you face, and a two-finger swipe left or right, or Shift with the left or right arrow on a computer, is a step to the side without turning. In the Volcanic Caves chapter you drive as in that mode: slide a finger up and hold it, or hold the up arrow, to accelerate, lift it and flick left or right to turn, and swipe down to brake. In The Edge\'s chapter a tap with two fingers, or the spacebar, throws glass, and no step can take you over the edge. In The Cursed Park\'s chapter the same tap, or the spacebar, fires the lightning pistol, and the ride hunting you cannot hurt you. About 40 minutes from start to finish. Double tap for the chapter you are in and whether its door is open, and the way you are facing. If Bella is speaking, she stops while you are answered, and then carries on.' },
    { title: 'Story Mode Doors', sound: null, desc: 'When a chapter\'s task is done you hear a chime, and a door opens somewhere in the room, always a few steps away: it sounds like a battle exit\'s Morse signal. About two seconds later Bella tells you the task is done. Find the door by ear and walk through it: it closes behind you, everything goes quiet for about three seconds, and then the next chapter begins. You can stay in a room as long as you like first. Through the last door, after chapter 28, you are back at the main menu.' },
    { title: 'Story Mode The Twist', sound: null, desc: 'Once, midway through the story, not everything is so easy. You will find out when you get there. Whatever happens, nothing there can hurt you either.' },
    { title: 'Story Mode Chapters', sound: null, desc: 'The first time, the chapters come in order. If you leave part-way, Story Mode remembers the furthest chapter you reached: next time it opens with a list of the chapters up to that one, starting on it. Once you have walked the story to its end, Story Mode opens with a list of the chapters: choose one and the story carries on from there to the end. With the Speech setting turned Off, Bella\'s lines go to your Braille display.' },
  ]],
];

// ------------------------------------------------------------------ the mode
function reset(game) {
  if (game.sm) game._smStopAll();
  game.sm = null;
}

function input(game, g) {
  const sm = game.sm;
  if (!sm) return;
  if (g === 'clock') { game.tts.speak('There is no clock in Story Mode.', { interrupt: true }); return; }
  if (g === 'enter') { game._smReport(); return; }
  if (g === 'space') { game._smFire(); return; }
  if (g === 'hold' || g === 'compass') {
    // (Bug sweep, 6 December 2026: in the compass's own chapter, before its task and after it, nothing;
    // never "no compass here", which also cut Bella's line short.)
    if (sm.room && sm.room.compass) { if (sm.phase === 'task') game._smCompass(); }
    else if (g === 'compass') game.tts.speak(`There is no compass here. It is in World Survival Mode, and in chapter ${chapterOf(22).n}.`, { interrupt: true });
    return;
  }
  // (8.2.27, Volcanic Caves' chapter: the throttle, held; a swipe down brakes.)
  if (g === 'accel_on' || g === 'accel_off') { if (sm.room && sm.room.cave) sm.room.throttle = g === 'accel_on'; return; }
  if (g === 'down' && sm.room && sm.room.cave) { sm.room.speed = 0; sm.room.throttle = false; return; }
  if (g === 'left' || g === 'right') { game._smSide(g); return; }
  if (g === 'side_left' || g === 'side_right') { if (sm.room && sm.room.events) game._smStep(g); return; }
  if (g === 'up' || g === 'down') game._smStep(g);
}

export default {
  // (7.5.0, Russell) First on the main menu, above Standard Mode, and first in Help.
  menu: [{ key: 'story', label: 'Story Mode', first: true, select: (game) => game.openStoryMode() }],
  playStates: [STATE],
  mixin,
  init(game) { game.sm = null; game.storyMenuIndex = 0; },
  reset,
  update(game, dt) { game.updateStory(dt); },
  // (10.0.21, the bug hunt) Whenever the cave of the Volcanic Caves chapter is not being driven (paused, the Help, the quit
  // question, the page hidden) the gestures let go of the throttle without a word, so the game lets go of it too, as Volcanic
  // Caves and Driving do: let go during a pause, the car drove on by itself afterwards.
  tick(game) { const r = game.sm && game.sm.room; if (r && r.cave && (game.state !== STATE || game.isPaused)) r.throttle = false; },
  input,
  stopAll(game) { if (game.sm) game._smStopAll(); },
  finish() { return { custom: true, message: 'Story Mode. ' }; },
  room(game) { return game._smRoom(); },
  // A held slide's turn, start to end (chapter 2 counts it).
  // (7.5.3, Russell: in Story Mode the static came back after a while, and a pause
  // cleared it. A run of half an hour kept one sound engine all that time, where every
  // other mode's runs get a fresh one each time (6.3.7). Now each chapter gets a fresh
  // engine too, at your first touch or key press once Bella has finished speaking (a
  // phone starts a new engine only inside a touch, and a recording still playing would
  // be cut off with the old engine). The room's sounds carry on in the new one.)
  // (8.2.16: made when wanted, at a tap or key press at the chapter's moment, and moved into at
  // once: freshWanted says whether this is the moment, freshDue takes it.)
  freshWanted(game) {
    const sm = game.sm;
    if (!sm || !sm.freshDue || game.state !== STATE) return false;
    return (sm.phase === 'task' || sm.phase === 'done') && !sm.waitFor && !game._smTalking();
  },
  freshDue(game) {
    if (!this.freshWanted(game)) return false;
    game.sm.freshDue = false;
    return true;
  },
  // (8.2.12 to 8.2.14: freshMissed, which made the chapter's request due again when the engine
  // asked for would not start. 8.2.15: the request is only used up by an engine that has
  // started, so nothing is missed.)
  // (Bug sweep, 6 December 2026: a held turn's end clears the hold in any state; let go during Help or
  // the quit question, it stayed held, and chapter 2's circle counted quick flicks as the held slide.)
  turnInput(game, g) { if (game.sm && (game.state === STATE || g === 'turn_end')) game.sm.holding = g !== 'turn_end'; },
  // (8.2.27) Volcanic Caves' chapter is driven: a finger slid up and held is the throttle there,
  // as in the mode (js/gestures.js 'drive'). Every other room is walked.
  gestureMode(game) { return game.sm && game.sm.room && game.sm.room.cave ? 'drive' : null; },
  // A finger held still: the compass, in The compass's chapter only.
  holdGesture(game) { return !!(game.sm && game.sm.room && game.sm.room.compass); },
  // (Chapter 10's road does not turn: north is ahead there. The Events chapter turns, as events do since 9.1.0.)
  turns(game) { return game.state === STATE && !(game.sm && game.sm.room && game.sm.room.drive); },
  // (9.1.2) In the Events chapter, a two-finger swipe left or right, or Shift with the arrow, is a sidestep.
  sideStep(game) { return game.state === STATE && !!(game.sm && game.sm.room && game.sm.room.events); },
  surroundings(game, pos, room) {
    if (room === 'cathedral') return [1.0, 0.0];
    return game._arenaSurroundings(pos);
  },
  strideSig(game) { return game.sm ? `${game.sm.chapter}|${game.sm.twist ? game.sm.twist.kind : ''}` : ''; },
  status(game) {
    const sm = game.sm;
    if (!sm) return 'Story Mode.';
    if (sm.twist) return 'Story Mode. A practice area.';
    return `Story Mode. Chapter ${sm.chapter} of ${SM_CHAPTERS}.`;
  },
  inputStates: { [MENU_STATE]: (game, g) => game.storyMenuInput(g) },
  statusFor: { [MENU_STATE]: (game) => 'Story Mode: ' + game._smMenuLine(game.storyMenuIndex || 0) },
  help: { sections: HELP_SECTIONS, demos: [], first: true },
};
