// Ultimate Mode: the Edge (web 9.0.0), The Edge as an area.
//
// Russell's decisions (9 December 2026). Its shape: a solid rim all the way round the
// area, so the chasm can always be walked past and never cuts the world in half; the
// buzzer on a platform in the middle, reached only by a gravel path one step wide,
// found by throwing glass; every step that brings you to the edge kicks a stone, as in
// the mode. Reaching the buzzer: the door carries you out into another part of the
// world. A fall costs health, as any hit, and lands you in an abyss below, with cases
// and creatures; an elevator there takes you back up. The compass names the area and
// where the buzzer is, but never guides the path across.
//
// (9.0.1, Russell, 10 December 2026) The fall itself costs nothing and sounds like no
// hit: the health goes as you land, with the landing's thud and Bella's health for its
// cue. The elevator's ride up is a whole ride: the doors close, the car climbs and the
// doors open, the length of its recording, as an island's elevator, while the clocks run
// on. The buzzer's door takes you on to a random part of the world, never back to a safe
// zone nor to the area you came to the Edge from.
//
// As in The Edge (js/modes/edge.js, whose sounds these are): a step always goes in the
// main direction (north, east, south or west) nearest the way you face, and so does a
// throw, so being turned a little off never sends you over the side. Glass that lands
// with a clink, like a cup set down, lands on ground: that step is safe. Glass that
// whooshes away and breaks far below went over the edge. The path runs straight for
// one or two steps, then bends a quarter turn (ultimate/world.js carveEdge).
// The abyss below is The Abyss's own floor (areas/creatures.js); its cases score as an
// abyss area's do.

import { CELL, key, cellOf, posOf, EDGE_RIM, AREA_CELLS } from '../world.js';
import { aliasRecording } from '../../events/sounds.js';
import { walkStep } from '../../../turning.js';
import { PAY, ARRIVE_SAFE, uniform, choice, dist2, byClimb, plural, firstHad, had } from './common.js';
import { AB_BACKGROUND, AB_STEPS_GLASS, makeField, fieldStep, fieldSmash, fieldUpdate, fieldSounds, fieldQuiet } from './creatures.js';

export const ED_STEPS = ['ed_step_1', 'ed_step_2', 'ed_step_3', 'ed_step_4'];
export const ED_GLASS_STONE = 'ed_glass_stone';
export const ED_GLASS_WHOOSH = 'ed_glass_whoosh';
export const ED_GLASS_BELOW = 'ed_glass_below';
export const ED_KICK = 'ed_kick';
export const ED_FALLS = ['ed_fall_whole', 'ed_fall'];
export const ED_SCREAMS = ['ed_scream_whole', 'ed_scream'];
export const ED_LAND = 'ed_land';
export const MU_BUZZER = 'mu_buzzer';
export const MU_DOOR_OPEN = 'mu_door_open';
export const MU_DOOR_CLOSE = 'mu_door_close';
export const EDGE_THROW_GAP = 0.3;
export const EDGE_DROP_DELAY = [1.8, 2.4];      // seconds before glass that went over the edge breaks far below
export const EDGE_DROP_LEVEL = 0.18;
export const EDGE_BUZZ_EVERY = 3.4;             // the Museum's buzzer: two seconds of it, then 1.4 of quiet
export const EDGE_BUZZ_GAIN = 1.0;
export const EDGE_BUZZ_RANGE = 90.0;
export const EDGE_BUZZ_FLOOR = 0.3;
export const EDGE_FALL_SECONDS = 5.0;           // tune: the fall, before you land below (Chaos's Edge levels fall for 8.3)
export const EDGE_BELOW_CASES = 2;
export const EDGE_BELOW_CREATURES = [1, 4];     // early in a run, and at its peak
export const EDGE_BELOW_RANGE = 60.0;           // how far the things below carry, never quieter than ...
export const EDGE_BELOW_FLOOR = 0.12;
export const EDGE_LIFT_FROM = [15.0, 30.0];
export const EDGE_LIFT_DING = 1.6;
// (9.0.1) The ride up lasts as long as its recording (Island Mode's elevator_ride, 13.6 seconds: the doors
// closing, the climb, the doors opening), kept between these; 8 when the recording is missing.
export const EDGE_RIDE = [4.0, 16.0];
export const EDGE_RIDE_TIME = 8.0;
export const EDGE_RIDE_LEVEL = 0.7;              // as Ultimate's own island elevator (RIDE_LEVEL)
export const EDGE_DOORS_SHUT = 0.34;             // the ride's stages, as fractions of it (island.js)
export const EDGE_DOORS_OPEN = 0.67;
export const EDGE_CHIME_LEAD = 0.5;              // the arrival chime, this long before the doors open
export const EDGE_WIND_BELOW = 0.6;
const MAIN = [[0, -1], [1, 0], [0, 1], [-1, 0]];   // north, east, south, west
const mainOf = (face) => MAIN[((Math.round(face / (Math.PI / 2)) % 4) + 4) % 4];

export default {
  kind: 'edge',

  // (9.0.4) Its main goal done: the compass and the report no longer lead you here this world.
  finished(g, a) { return g.ut.paid.has(`edge:${a.id}`); },

  setup(g, a) {
    a.ambience = aliasRecording(g.audio, AB_BACKGROUND, `event_amb_file_${AB_BACKGROUND}`);
    a.room = null;
    const x = a.x;
    x.buzzIn = 1.0; x.buzz = null; x.thrownAt = -9;
    x.buzzerPos = posOf(a.buzzer[0], a.buzzer[1]);
  },

  // A step, and a throw, go in the main direction nearest the way you face.
  beforeStep(g, a, dir, k) {
    const d = mainOf(g.ut.face);
    return k === 'up' ? d : [-d[0], -d[1]];
  },

  stepSound(g, a) { const bank = had(g.audio, ED_STEPS); return bank.length ? choice(bank) : null; },
  // (9.1.4) Off the edge: no footstep, only the fall (ultimate.js _utStep).
  silentStep(g, a) { const [cx, cy] = cellOf(g.playerPos); return a.chasm.has(key(cx, cy)); },

  stepped(g, a, from) {
    const [cx, cy] = cellOf(g.playerPos); const k = key(cx, cy);
    if (a.chasm.has(k)) { this._fall(g, a, from); return; }
    if (cx === a.buzzer[0] && cy === a.buzzer[1]) { this._door(g, a); return; }
    // Brought to the edge, with the edge straight ahead: a loose stone goes over it.
    const d = mainOf(g.ut.face);
    if (a.chasm.has(key(cx + d[0], cy + d[1]))) g._uaShot(ED_KICK, posOf(cx + d[0], cy + d[1]), 0.9, { height: -2 });
  },

  // The attack throws a piece of glass one step ahead.
  attack(g, a) {
    const x = a.x;
    const now = performance.now() / 1000;
    if (now - x.thrownAt < EDGE_THROW_GAP) return true;
    x.thrownAt = now;
    const d = mainOf(g.ut.face);
    const [cx, cy] = cellOf(g.playerPos);
    // (9.1.8, Russell, 14 December 2026: in Ultimate's Edge "when you throw the glass, it should always land
    // in front of you. For some reason, it's always landing to the side".) As in The Edge itself since 8.0.2
    // (js/modes/edge.js _edThrow): the glass is heard one step straight ahead the way you face, never left or
    // right. Until now it was played in the middle of the next square in the nearest main direction, so being
    // turned a little off that direction, or standing off the middle of your square (you walk in freely from
    // other areas), put it to the side. Where it lands, safe or not, is still that square. In Chaos's worlds too.
    const f = g._utForward();
    const at = [g.playerPos[0] + f[0] * CELL, g.playerPos[1] + f[1] * CELL];
    if (a.chasm.has(key(cx + d[0], cy + d[1]))) {
      g._uaShot(ED_GLASS_WHOOSH, at, 1.0, { keep: true });
      // (9.1.9, Russell, 14 December 2026: "when you throw glass and it goes over the edge, it always needs to
      // sound in front of you because the edge is in front of you, just like the regular abyss".) As in The Edge
      // itself, Chaos's Edge levels and Story Mode's Edge chapter: the glass breaks far below two steps further
      // out, straight ahead, faint. Until now it broke six units straight under the step ahead (height -6), so
      // steeply below you that it could be heard to the side or behind.
      const below = [at[0] + f[0] * CELL * 2, at[1] + f[1] * CELL * 2];
      if (g.audio.has(ED_GLASS_BELOW)) g._utLater(uniform(EDGE_DROP_DELAY[0], EDGE_DROP_DELAY[1]), ED_GLASS_BELOW, below, { volume: EDGE_DROP_LEVEL });
    } else g._uaShot(ED_GLASS_STONE, at, 1.0, { keep: true });
    return true;
  },

  // The buzzer reached: its points, once a world, and the door carries you out.
  _door(g, a) {
    g._uaQuiet(a.x, 'buzz', 150);
    g._uaPay(`edge:${a.id}`, PAY.edgeBuzzer);
    if (g.audio.has(MU_DOOR_OPEN)) g.audio.play(MU_DOOR_OPEN, { keep: true });
    g._uaSetDown(a, { onward: true, cameFrom: a.x.cameFrom });     // (9.0.1) on, never back
    if (g.audio.has(MU_DOOR_CLOSE)) g._utLater(0.9, MU_DOOR_CLOSE, null, { keep: true });
    a.x.buzzIn = EDGE_BUZZ_EVERY;
  },

  // Off the edge, and down you go. (9.0.1: the fall costs nothing; the landing does.)
  _fall(g, a, from) {
    g._uaQuiet(a.x, 'buzz', 150);
    const sub = { mod: this, place: 'fall', area: a, stage: 'fall', t: 0, walks: false, turns: false, from: this._rimSpot(a), voices: [] };
    g._uaEnterSub(sub);
    for (const list of [ED_FALLS, ED_SCREAMS]) { const n = firstHad(g.audio, list); if (n) { const v = g._utPlay(n, null, { keep: true, send: 0 }); if (v) sub.voices.push(v); } }
    if (!sub.voices.length) g.audio.play('boundary');
  },

  // Where the elevator sets you back down: on the rim, beside where the path leaves it.
  _rimSpot(a) {
    const [sx, sy] = a.pathStart;
    const u = [[0, -1], [1, 0], [0, 1], [-1, 0]][a.pathSide];     // from the path's first cell out to the rim
    return { pos: posOf(sx + u[0] * 2, sy + u[1] * 2), face: a.pathSide * Math.PI / 2 + Math.PI };   // two steps onto the rim, facing the path
  },

  _belowLevel(g) { return (pos, range = EDGE_BELOW_RANGE, floor = EDGE_BELOW_FLOOR) => Math.max(floor, 1 - dist2(pos, g.playerPos) / range); },

  // Landed on the abyss's glass floor, under the Edge: its creatures, its cases, and the elevator.
  _land(g, sub) {
    const u = g.ut; const a = sub.area;
    for (const v of sub.voices) v.fadeout(250);
    sub.voices = [];
    // (9.0.1) The landing costs what any hit costs, with no hit sound: the thud is the cue. A landing
    // that ends the run is played past the 3D chain, which goes with the run in this same instant.
    const last = u.hp - g._utDamage() <= 0;
    if (g.audio.has(ED_LAND)) g.audio.play(ED_LAND, { keep: true, direct: last });
    if (!g._uaHurt('fall', { quiet: true, say: true })) return;
    const lo = EDGE_RIM + 1; const hi = AREA_CELLS - EDGE_RIM - 2;
    const b = { x0: (a.x0 + lo) * CELL, x1: (a.x0 + hi) * CELL, y0: (a.y0 + lo) * CELL, y1: (a.y0 + hi) * CELL };
    sub.b = b;
    g.playerPos = [...a.x.buzzerPos];
    sub.cases = [];
    const spot = (avoid, apart) => { let p = null; for (let i = 0; i < 80; i++) { p = posOf(...cellOf([uniform(b.x0, b.x1), uniform(b.y0, b.y1)])); if (avoid.every(([q, r]) => dist2(p, q) >= r + apart)) break; } return p; };
    for (let i = 0; i < EDGE_BELOW_CASES; i++) {
      const c = { area: a, pos: spot([[g.playerPos, 12.0], ...sub.cases.map((o) => [o.pos, 12.0])], 0), voice: null, near: false, smashed: false, credit: 0, own: true, below: true, id: i };
      sub.cases.push(c); u.cases.push(c);
    }
    sub.field = makeField(b, byClimb(g, EDGE_BELOW_CREATURES[0], EDGE_BELOW_CREATURES[1]), [[g.playerPos, 24.0], ...sub.cases.map((c) => [c.pos, 12.0])]);
    sub.field.strikeIn = 1.5;
    let lift = null;
    for (let i = 0; i < 80; i++) { lift = spot(sub.cases.map((c) => [c.pos, 6.0]), 0); const d = dist2(lift, g.playerPos); if (d >= EDGE_LIFT_FROM[0] && d <= EDGE_LIFT_FROM[1]) break; }
    sub.lift = lift; sub.liftCell = cellOf(lift); sub.ding = 0.8; sub.hum = null; sub.wind = null;
    sub.stage = 'below'; sub.place = 'below'; u.place = 'below'; sub.walks = true; sub.turns = true;
  },

  subUpdate(g, sub, dt) {
    const u = g.ut; const a = sub.area;
    sub.t += dt;
    if (sub.stage === 'fall') { if (sub.t >= EDGE_FALL_SECONDS) this._land(g, sub); return; }
    if (sub.stage === 'below') {
      const level = this._belowLevel(g);
      if (!fieldUpdate(g, sub.field, dt, level)) return;
      g._utUpdateCases(dt);
      // The elevator: one note every 1.6 seconds, and its hum where it stands, as on a seabed.
      sub.ding -= dt;
      if (sub.ding <= 0) { sub.ding = EDGE_LIFT_DING; g._uaShot('elevator_arrive_1', sub.lift, level(sub.lift)); }
      return;
    }
    if (sub.stage === 'ride') {
      // (9.0.1) The whole ride, as an island's elevator: the doors close and the wind below goes
      // muffled, the car climbs and it fades away, the chime, and the doors open on the rim. The
      // ride waits for its recording to be ready, so the doors open as you arrive.
      const v = sub.rideVoice;
      if (v && v.busy && !v.dry) { sub.t -= dt; return; }
      const L = sub.len;
      const stage = (p, q) => Math.min(1, Math.max(0, (sub.t - p * L) / ((q - p) * L)));
      const shut = stage(0, EDGE_DOORS_SHUT); const move = stage(EDGE_DOORS_SHUT, EDGE_DOORS_OPEN);
      if (sub.wind) { const w = EDGE_WIND_BELOW * (1 - shut * 0.7) * (1 - move); sub.wind.setVolume(w, w); }
      if (!sub.chimed && sub.t >= EDGE_DOORS_OPEN * L - EDGE_CHIME_LEAD) { sub.chimed = true; if (g.audio.has('elevator_arrive_2')) g.audio.play('elevator_arrive_2', { keep: true }); }
      if (sub.capped && !sub.faded && sub.t >= L - 1.0) { sub.faded = true; if (v && v.busy) v.fadeout(1000); }
      if (sub.t < L) return;
      // Back up on the rim, beside the path, facing it; a few safe seconds.
      if (v && v.busy) v.fadeout(200);
      g._uaQuiet(sub, 'wind', 300);
      g.playerPos = [...sub.from.pos];
      g._utFace(sub.from.face, true);
      u.area = a;
      g._uaLeaveSub();
      u.safe = Math.max(u.safe, ARRIVE_SAFE);
    }
  },

  // The cases and creatures below go when you leave them.
  _leaveBelow(g, sub) {
    const u = g.ut;
    for (const c of sub.cases) { if (c.voice) { c.voice.stop(); u.voices.delete(c.voice); c.voice = null; } const i = u.cases.indexOf(c); if (i >= 0) u.cases.splice(i, 1); }
    fieldQuiet(g, sub.field);
    g._uaQuiet(sub, 'hum', 200);
  },

  subStep(g, sub, k) {
    if (sub.stage !== 'below') return;
    const u = g.ut; const b = sub.b;
    const f = g._utForward();
    const dir = k === 'up' ? f : [-f[0], -f[1]];
    const open = (p) => p[0] >= b.x0 - 0.01 && p[0] <= b.x1 + 0.01 && p[1] >= b.y0 - 0.01 && p[1] <= b.y1 + 0.01;
    const w = walkStep([...g.playerPos], dir, CELL, open, cellOf, posOf, 1, true);
    if (w.hit && w.moved <= 0) g.audio.play('boundary');
    if (w.moved <= 0) return;
    g.playerPos = w.pos;
    const bank = had(g.audio, AB_STEPS_GLASS);
    if (bank.length) g.audio.play(choice(bank));
    fieldStep(g, sub.field, g.strideStepping === 'up' && !!g.stride);
    g._utUpdateCases();
    // Onto the elevator's square: the ride up.
    const [cx, cy] = cellOf(g.playerPos);
    if (cx === sub.liftCell[0] && cy === sub.liftCell[1]) {
      this._leaveBelow(g, sub);
      sub.stage = 'ride'; sub.t = 0; sub.walks = false; sub.turns = false; sub.chimed = false; sub.faded = false;
      g._utTurnStop(); g.stride = null;
      // (9.0.1) As long as its recording (Island Mode's ride), not five seconds.
      const e = g.audio.entries && g.audio.entries.get('elevator_ride');
      const own = e && e.dry && e.dry.frames ? e.dry.frames / 44100 : EDGE_RIDE_TIME;
      sub.len = Math.max(EDGE_RIDE[0], Math.min(EDGE_RIDE[1], own)); sub.capped = sub.len < own - 0.05;
      sub.rideVoice = g.audio.has('elevator_ride') ? g._utPlay('elevator_ride', null, { keep: true, volume: EDGE_RIDE_LEVEL, send: 0 }) : null;
    }
  },

  subAttack(g, sub) {
    if (sub.stage !== 'below') return;
    const c = g._utCaseInReach();
    if (c) g._utSmash(c); else g.audio.play('empty_click');
  },

  subInput(g, sub, k) {
    if (k === 'enter') { g._utReport(); return; }
    if (sub.stage !== 'below') return;
    if (k === 'left' || k === 'right') g._utTurnQuick(k === 'right' ? 1 : -1);
    else if (k === 'space') this.subAttack(g, sub);
    else if (k === 'up' || k === 'down') this.subStep(g, sub, k);
  },

  // A case below, smashed: its points, once a world; and the creatures that hear it.
  smashed(g, a, c) {
    const u = g.ut;
    g._uaPay(`below:${a.id}:${c.id}`, PAY.abyssCase);
    u.lastCase = { kind: 'abyss', came: 0 };
    if (u.sub && u.sub.field) fieldSmash(g, u.sub.field, c.pos, this._belowLevel(g));
  },

  sounds(g, a, dt) {
    const u = g.ut; const x = a.x;
    // The buzzer, from the platform: heard all over the area, and near its borders.
    x.buzzIn -= dt;
    const level = g._utReach(a, x.buzzerPos, EDGE_BUZZ_RANGE, EDGE_BUZZ_FLOOR) * EDGE_BUZZ_GAIN;
    if (x.buzz && !x.buzz.busy) x.buzz = null;
    if (x.buzzIn <= 0 && level > 0.01 && g.audio.has(MU_BUZZER)) { x.buzz = g._utPlay(MU_BUZZER, x.buzzerPos, { volume: 0.0, keep: true }); x.buzzIn = EDGE_BUZZ_EVERY; }
    if (x.buzz) g._utFollow(x.buzz, x.buzzerPos, level);
    const sub = u.sub && u.sub.mod === this && u.sub.area === a ? u.sub : null;
    if (sub && sub.stage === 'below') {
      const lv = this._belowLevel(g);
      fieldSounds(g, sub.field, lv, true);
      g._uaLoop(sub, 'hum', 'elevator_hum', sub.lift, lv(sub.lift) * 0.4);
      g._uaLoopFlat(sub, 'wind', a.ambience, EDGE_WIND_BELOW);
    }
  },

  // The compass names where the buzzer is, never the path to it.
  // (9.0.5) On the rim: where the path to the buzzer begins (the middle of one side, as in The Edge itself).
  // On the path or the platform: where the buzzer is.
  brief(g, a) {
    const [cx, cy] = cellOf(g.playerPos);
    const onRim = !a.gravel.has(`${cx},${cy}`);
    const to = onRim && a.pathDoor ? a.pathDoor : a.buzzer;
    const dx = to[0] - cx; const dy = to[1] - cy;
    const parts = [];
    if (dy) parts.push(`${Math.abs(dy)} ${plural(Math.abs(dy), 'step')} ${dy < 0 ? 'north' : 'south'}`);
    if (dx) parts.push(`${Math.abs(dx)} ${plural(Math.abs(dx), 'step')} ${dx > 0 ? 'east' : 'west'}`);
    if (onRim && a.pathDoor) return parts.length ? `The path to the buzzer begins ${parts.join(' and ')} of here.` : 'The path to the buzzer begins here.';
    return parts.length ? `The buzzer is ${parts.join(' and ')} of here.` : 'The buzzer is here.';
  },
};
