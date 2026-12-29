// Ultimate Mode: a toy room (web 9.0.0), Toy Memory as an area.
//
// Russell's decisions (9 December 2026): two or three boxes in the room. Walk into a
// box and it opens: a toy plays the sound of one of Battle's enemies, once only. Then
// enemies sound around you, one at a time, in a round; shoot the one that matches.
// Each box solved scores. Shots in a toy room use no ammo. While the enemies are out you
// stand where you are: a step only buzzes.
//
// (11.5.0, Russell, 29 December 2026: "it takes way too much time ... it feels like you waste time, especially in like
// a 30 second world".) One or two boxes with two or three enemies each, the whole run long: it never gets harder. The
// quiet between the sounds is shorter, so three are heard about six and a half seconds after the box is opened. A box
// solved gives five health or five shots too, by chance, and the voice says which. A wrong shot or a miss costs ten
// health, never more. And no world under TOY_WORLD_LEAST seconds has a toy room (ultimate.js _utNewWorld), as with the buses.
//
// As in Toy Memory (js/modes/toymemory.js, whose sounds these are): the enemies stand
// on the quick turn's thirty degree steps, never two side by side, the laser is narrow
// (twelve degrees either side), and the round goes clockwise, always in the same order.
// A toy room is always walled with doorways, and never stands beside a battle area.

import { PAY, REACH, rand, randint, choice, shuffle, dist2, clearSpot, had, firstHad } from './common.js';
import { forwardOf } from '../../../turning.js';

export const TM_AMBIENCE = 'tm_ambience';       // a zen fountain, looped
export const TM_BEACON = 'tm_beacon';           // a music box, where a box stands
export const TM_OPEN = 'tm_box_open';
export const TM_WRONGS = ['tm_wrong', 'event_wrong', 'evt_error_beep', 'boundary'];     // the events' wrong buzz, or what stands in for it (as Toy Memory's own stand-ins)
export const TM_VANISHES = ['tm_vanish', 'evt_magic_twinkle', 'evt_harp_glissando'];
export const TM_ENEMY_SOUNDS = [...Array(10).keys()].map((i) => 'obstacle_' + i);
export const TOY_BOXES = [1, 2];     // (10.1.0, the smaller areas: [2, 3] until then)
export const TOY_ENEMIES = [2, 3];              // by chance (11.5.0; two rising to four with the run until then)
export const TOY_WORLD_LEAST = 40;              // seconds: no toy room in a shorter world
export const TOY_GIFT = 5;                      // health, or shots, for a box solved
export const TOY_MISS = 10;                     // health, for a wrong shot or a miss
export const TOY_BEACON_GAIN = 0.7;
export const TOY_BEACON_RANGE = 60.0;
export const TOY_BEACON_FLOOR = 0.2;
export const TOY_OPEN_WAIT = 0.6;               // seconds from the box opening to the toy
export const TOY_AGAIN = 1.5;                   // (10.0.22) seconds after a pause before an interrupted toy plays
export const TOY_AFTER_TOY = 0.6;               // seconds after the toy before the first enemy sounds
export const TOY_ENEMY_DIST = 12.0;     // (10.1.0, the smaller areas: 15.0 until then)
export const TOY_ENEMY_LEVEL = 0.9;
export const TOY_TURN_GAP = 0.4;                // (11.5.0: 0.9 until then)
export const TOY_ROUND_PAUSE = 1.2;             // (2.0 until then)
export const TOY_SOUND_LEN = [0.8, 3.0];        // the toy is waited for as long as its recording, within these
export const TOY_TURN = 1.0;                    // (11.5.0) an enemy's turn: its sound, which only repeats itself after that, fades there
export const TOY_AIM = 12 * Math.PI / 180;
export const TOY_SHOT_GAP = 0.6;
export const TOY_WRONG_AFTER = 0.25;
export const TOY_VANISH_AFTER = 0.4;
export const TOY_NEXT_HOLD = 1.0;               // seconds after the right shot before the next box sounds
const SLOTS = 12; const SLOT = Math.PI / 6;

// Where the enemy on a thirty degree step stands: `dist` from `from`, that way (clockwise from north).
export function slotPos(from, slot, dist) { const a = slot * SLOT; return [from[0] + Math.sin(a) * dist, from[1] - Math.cos(a) * dist]; }

const lenOf = (g, name) => {
  const e = g.audio.entries.get(name);
  const s = e && e.dry && e.dry.frames ? e.dry.frames / 44100 : 1.5;
  return Math.max(TOY_SOUND_LEN[0], Math.min(TOY_SOUND_LEN[1], s));
};

export default {
  kind: 'toys',

  // (9.0.4) Its main goal done: the compass and the report no longer lead you here this world.
  finished(g, a) { return !!a.x.boxes && a.x.boxes.every((b) => b.solved); },

  setup(g, a) {
    a.ambience = g.audio.has(TM_AMBIENCE) ? TM_AMBIENCE : null;
    a.room = 'battle'; a.stretch = 1.0;     // (10.0.15: as its own mode; 1.4 until then)
    const x = a.x;
    x.boxes = [];
    const n = randint(TOY_BOXES[0], TOY_BOXES[1]);
    for (let i = 0; i < n; i++) x.boxes.push({ id: i, pos: clearSpot(a, x.boxes.map((b) => b.pos), 15.0, TOY_ENEMY_DIST), solved: false, voice: null });
    x.round = null;       // the box opened and its enemies, until the right one is shot
    x.hold = 0;           // the quiet before the next box sounds
    x.shotAt = -9;
  },

  // The box that sounds: the nearest not yet solved, one at a time.
  _calling(g, a) {
    const x = a.x;
    if (x.round || x.hold > 0) return null;
    let best = null;
    for (const b of x.boxes) if (!b.solved && (!best || dist2(b.pos, g.playerPos) < dist2(best.pos, g.playerPos))) best = b;
    return best;
  },

  update(g, a, dt, here) {
    const x = a.x; const r = x.round;
    if (x.hold > 0) x.hold -= dt;
    if (!r) return;
    r.t -= dt;
    if (r.cut > 0) { r.cut -= dt; if (r.cut <= 0 && r.voice && r.voice.busy) r.voice.fadeout(120); }
    if (r.t > 0) return;
    if (r.stage === 'open') {
      // The toy: one of Battle's enemies, once only, right in front of you.
      r.stage = 'toy';
      r.toyVoice = g._uaShot(r.toy, g._uaAhead(), 1.0, { keep: true });
      r.t = lenOf(g, r.toy) + TOY_AFTER_TOY;
    } else if (r.stage === 'toy' || r.stage === 'round') {
      // The enemies, one at a time, clockwise, again and again.
      r.stage = 'round';
      const e = r.enemies[r.turn % r.enemies.length];
      const last = (r.turn % r.enemies.length) === r.enemies.length - 1;
      r.turn += 1;
      if (r.voice && r.voice.busy) r.voice.fadeout(120);
      r.voice = g._uaShot(e.sound, e.pos, TOY_ENEMY_LEVEL);
      r.cut = TOY_TURN;
      r.t = TOY_TURN + (last ? TOY_ROUND_PAUSE : TOY_TURN_GAP);
    } else if (r.stage === 'won') {
      x.round = null;
      x.hold = TOY_NEXT_HOLD;
    }
  },

  // (10.0.22) A pause, the Help or the quit question over the toy: it plays again from its start afterwards, as in Toy Memory
  // (called every frame that the game stands still; ultimate.js tick).
  held(g, a) {
    const r = a.x.round;
    if (!r) return;
    if (r.stage === 'toy' && r.t > TOY_AFTER_TOY) {
      if (r.toyVoice && r.toyVoice.busy) r.toyVoice.fadeout(60);
      r.toyVoice = null; r.stage = 'open'; r.t = TOY_AGAIN;
    } else if (r.stage === 'open') r.t = Math.max(r.t, TOY_AGAIN);
  },

  sounds(g, a) {
    const x = a.x;
    const call = this._calling(g, a);
    for (const b of x.boxes) {
      const level = b === call ? g._utReach(a, b.pos, TOY_BEACON_RANGE, TOY_BEACON_FLOOR) * TOY_BEACON_GAIN : 0;
      g._uaLoop(b, 'voice', TM_BEACON, b.pos, level);
    }
  },

  // While the enemies are out you stand where you are: a step only buzzes.
  beforeStep(g, a) {
    if (!a.x.round) return null;
    g.audio.play('boundary');
    return false;
  },

  stepped(g, a) {
    const x = a.x;
    if (x.round) return;
    const b = this._calling(g, a);
    if (!b || dist2(b.pos, g.playerPos) >= REACH) return;
    // Walking into it opens it.
    g.stride = null;
    g._uaQuiet(b, 'voice', 150);
    g._uaShot(TM_OPEN, g._uaAhead(), 1.0, { keep: true });     // (11.5.1: in front of you, as the toy is; it was heard at the box's own spot, beside you as often as not)
    const sounds = shuffle(had(g.audio, TM_ENEMY_SOUNDS)).slice(0, randint(TOY_ENEMIES[0], TOY_ENEMIES[1]));
    // On the thirty degree steps, never two side by side, going round clockwise.
    let slots = [];
    for (let k = 0; k < 40 && slots.length < sounds.length; k++) {     // (10.0.22: again if they did not all find a place: about one box in 27 had four enemies, not five)
      slots = [];
      for (const s of shuffle([...Array(SLOTS).keys()])) { if (slots.length >= sounds.length) break; if (slots.every((o) => { const d = Math.abs(o - s) % SLOTS; return Math.min(d, SLOTS - d) >= 2; })) slots.push(s); }
    }
    slots.sort((p, q) => p - q);
    const enemies = slots.map((s, i) => ({ slot: s, pos: slotPos(g.playerPos, s, TOY_ENEMY_DIST), sound: sounds[i] }));
    x.round = { box: b, stage: 'open', t: TOY_OPEN_WAIT, toy: choice(enemies).sound, enemies, turn: 0, voice: null };
  },

  // A shot in a toy room uses no ammo.
  attack(g, a) {
    const x = a.x; const r = x.round;
    if (!r || r.stage !== 'round') { g.audio.play('empty_click'); return true; }
    const now = performance.now() / 1000;
    if (now - x.shotAt < TOY_SHOT_GAP) return true;
    x.shotAt = now;
    g.audio.play('laser');
    // The enemy within twelve degrees of straight ahead, if there is one.
    // (10.0.21, the bug hunt: a quick turn still sweeping aims where it lands, as in Toy Memory since 6 December; a shot within
    // about 80 ms of a flick missed and cost health.)
    const sweep = g.ut.turn; const f = forwardOf(sweep && sweep.quick ? sweep.target : g.ut.face);
    let hit = null;
    for (const e of r.enemies) {
      const dx = e.pos[0] - g.playerPos[0]; const dy = e.pos[1] - g.playerPos[1]; const d = Math.hypot(dx, dy) || 1;
      if (Math.acos(Math.max(-1, Math.min(1, (dx * f[0] + dy * f[1]) / d))) <= TOY_AIM) hit = e;
    }
    if (hit && hit.sound === r.toy) {
      // The right one: shot down, the others vanish, and the box is solved.
      if (r.voice && r.voice.busy) r.voice.fadeout(100);
      g._utLater(0.15, 'explosion', hit.pos);
      { const n = firstHad(g.audio, TM_VANISHES); if (n) g._utLater(TOY_VANISH_AFTER, n, null, { keep: true }); }
      r.box.solved = true;
      r.stage = 'won'; r.t = TOY_VANISH_AFTER + 0.2;
      g._uaPay(`toys:${a.id}:${r.box.id}`, PAY.toyBox);
      this._gift(g);
      return true;
    }
    // A wrong shot or a miss: the buzz, and TOY_MISS health; the round goes on.
    { const n = firstHad(g.audio, TM_WRONGS); if (n) g._utLater(TOY_WRONG_AFTER, n, null, { keep: true }); }
    g._uaHurt('toy', { cost: TOY_MISS });
    return true;
  },

  // (11.5.0) What the toy gives: health or shots, by chance. Bella says which.
  _gift(g) {
    const u = g.ut;
    if (rand() < 0.5) {
      u.hp += TOY_GIFT; if (u.hp > 35) u.lowWarned = false;     // (as a health credit: chaos-health.js LOW)
      g.tts.speak(`${TOY_GIFT} health. You have ${u.hp}.`, { interrupt: true });
    } else {
      u.ammo += TOY_GIFT;
      g.audio.play('ammo');
      g.tts.speak(`${TOY_GIFT} shots.`, { interrupt: true });
    }
  },

  nearby(g, a) { const b = this._calling(g, a); return b ? [{ name: 'a toy box', pos: b.pos }] : []; },
  stop(g, a) { a.x.round = null; },
};
