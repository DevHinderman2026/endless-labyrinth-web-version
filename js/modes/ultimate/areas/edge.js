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
//
// (9.1.12, Russell, 15 December 2026: "The same logic, and I mean the exact same logic used when you're
// walking on the edge, needs to apply to ultimate mode", in Chaos's worlds too.) Everything here that The
// Edge has a rule for now uses that rule itself (js/modes/edge-rules.js), not a copy of it:
// - each crossing is laid out by The Edge's own layCrossing (ultimate/world.js carveEdge), one from the
//   middle of every side of the rim to the buzzer; the area is walled, and its doorways are in the middle
//   of their sides, so the ledge begins straight ahead of the doorway you come in by, as in The Edge "the
//   ledge leaves from the middle of the side ahead of you";
// - you always stand on the middle of your stone, as in The Edge (until now you stood wherever you had
//   walked in, anywhere in your square, and everything was heard that much to one side);
// - coming in through a doorway you stand on its middle line, as The Edge begins you in the middle of its
//   starting square: straight on is the ledge;
// - the kicked stone is heard straight ahead of the way you walked (kickSpot), the glass straight ahead of
//   you and its breaking below further out, straight ahead (glassSpots);
// - a step back to an edge behind you kicks a stone too, behind you, as in The Edge (until now only a step
//   forward warned).

import { CELL, key, cellOf, posOf, EDGE_RIM, AREA_CELLS, EDGE_DOOR_CELLS } from '../world.js';
import { mainDir, glassSpots, kickSpot, ED_THROW_GAP, ED_DROP_DELAY, ED_DROP_LEVEL, ED_BUZZ_GAIN, ED_BUZZ_RANGE, ED_BUZZ_FLOOR } from '../../edge-rules.js';
import { aliasRecording } from '../../events/sounds.js';
import { facingTo, walkStep } from '../../../turning.js';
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
// (9.1.12: The Edge's own numbers, edge-rules.js, no longer copies of them.)
export const EDGE_THROW_GAP = ED_THROW_GAP;
export const EDGE_DROP_DELAY = ED_DROP_DELAY;   // seconds before glass that went over the edge breaks far below
export const EDGE_DROP_LEVEL = ED_DROP_LEVEL;
export const EDGE_BUZZ_EVERY = 3.4;             // the Museum's buzzer: two seconds of it, then 1.4 of quiet (as The Edge: MU_BUZZ_GAP + MU_BUZZ_LEN)
export const EDGE_BUZZ_GAIN = ED_BUZZ_GAIN;
export const EDGE_BUZZ_RANGE = ED_BUZZ_RANGE;
export const EDGE_BUZZ_FLOOR = ED_BUZZ_FLOOR;
export const EDGE_FALL_SECONDS = 5.0;           // tune: the fall, before you land below (Chaos's Edge levels fall for 8.3)
export const EDGE_BELOW_CASES = 2;
export const EDGE_BELOW_CREATURES = [1, 3];     // early in a run, and at its peak (10.1.0, the smaller areas: [1, 4] until then)
export const EDGE_BELOW_RANGE = 60.0;           // how far the things below carry, never quieter than ...
export const EDGE_BELOW_FLOOR = 0.12;
export const EDGE_LIFT_FROM = [15.0, 30.0];
export const EDGE_LIFT_DING = 1.6;
// (9.0.1) The ride up lasts as long as its recording (Island Mode's elevator_ride, 13.6 seconds: the doors
// closing, the climb, the doors opening), kept between these; 8 when the recording is missing.
export const EDGE_RIDE = [4.0, 16.0];
export const EDGE_RIDE_TIME = 8.0;
export const EDGE_RIDE_LEVEL = 0.7;              // as World Survival's own island elevator (RIDE_LEVEL)
export const EDGE_DOORS_SHUT = 0.34;             // the ride's stages, as fractions of it (island.js)
export const EDGE_DOORS_OPEN = 0.67;
export const EDGE_CHIME_LEAD = 0.5;              // the arrival chime, this long before the doors open
export const EDGE_WIND_BELOW = 0.6;
const OUT = [[0, -1], [1, 0], [0, 1], [-1, 0]];    // north, east, south, west: from a crossing's first stone out to the rim, by its side
const mainOf = (face) => mainDir(face);            // the main direction nearest a facing, as a step (The Edge's own: edge-rules.js)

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
    const d = mainOf(facingTo(g.ut));
    return k === 'up' ? d : [-d[0], -d[1]];
  },

  stepSound(g, a) { const bank = had(g.audio, ED_STEPS); return bank.length ? choice(bank) : null; },
  // (9.1.4) Off the edge: no footstep, only the fall (ultimate.js _utStep).
  silentStep(g, a) { const [cx, cy] = cellOf(g.playerPos); return a.chasm.has(key(cx, cy)); },

  // (9.1.12) Coming in on foot through a doorway (they are in the middle of their sides, three cells wide):
  // you stand on the doorway's middle line, as The Edge begins you in the middle of its starting square, so
  // the ledge, which leaves the rim from the middle of that side, is straight on. (At most one step to the
  // side, in the doorway itself.)
  entered(g, a, was) {
    if (!was || !a.crossings) return;
    const [cx, cy] = cellOf(g.playerPos);
    const mx = a.x0 + (AREA_CELLS - 1) / 2; const my = a.y0 + (AREA_CELLS - 1) / 2;
    const half = Math.floor(EDGE_DOOR_CELLS / 2);
    if ((cy === a.y0 || cy === a.y1 + 1) && Math.abs(cx - mx) <= half) g.playerPos = posOf(mx, cy);
    else if ((cx === a.x0 || cx === a.x1 + 1) && Math.abs(cy - my) <= half) g.playerPos = posOf(cx, my);
  },

  stepped(g, a, from, to, way) {
    const [cx, cy] = cellOf(g.playerPos); const k = key(cx, cy);
    // (9.1.12) On the middle of your stone, as in The Edge: a step here is stone to stone.
    g.playerPos = posOf(cx, cy);
    if (a.chasm.has(k)) { this._fall(g, a, from); return; }
    if (cx === a.buzzer[0] && cy === a.buzzer[1]) { this._door(g, a); return; }
    // Brought to the edge, with the edge straight ahead the way you walked: a loose stone goes over it,
    // heard straight ahead of the way you walked (9.1.12: The Edge's own rule, edge-rules.js kickSpot; until
    // now in the middle of the next square, two units down, and only for a step forward).
    const back = way === 'down';
    const m = mainOf(facingTo(g.ut)); const d = back ? [-m[0], -m[1]] : m;
    if (a.chasm.has(key(cx + d[0], cy + d[1]))) g._uaShot(ED_KICK, kickSpot(g.playerPos, g._utForward(), CELL, back), 0.9, { keep: true });
  },

  // The attack throws a piece of glass one step ahead.
  attack(g, a) {
    const x = a.x;
    const now = performance.now() / 1000;
    if (now - x.thrownAt < EDGE_THROW_GAP) return true;
    x.thrownAt = now;
    const d = mainOf(facingTo(g.ut));
    const [cx, cy] = cellOf(g.playerPos);
    // (9.1.8, Russell, 14 December 2026: in Ultimate's Edge "when you throw the glass, it should always land
    // in front of you. For some reason, it's always landing to the side".) As in The Edge itself since 8.0.2
    // (js/modes/edge.js _edThrow): the glass is heard one step straight ahead the way you face, never left or
    // right. Until now it was played in the middle of the next square in the nearest main direction, so being
    // turned a little off that direction, or standing off the middle of your square (you walk in freely from
    // other areas), put it to the side. Where it lands, safe or not, is still that square. In Chaos's worlds too.
    // (9.1.12) By The Edge's own rule (edge-rules.js glassSpots), no longer a copy of it.
    const { at, below } = glassSpots(g.playerPos, g._utForward(), CELL);
    if (a.chasm.has(key(cx + d[0], cy + d[1]))) {
      g._uaShot(ED_GLASS_WHOOSH, at, 1.0, { keep: true });
      // (9.1.9, Russell, 14 December 2026: "when you throw glass and it goes over the edge, it always needs to
      // sound in front of you because the edge is in front of you, just like the regular abyss".) As in The Edge
      // itself, Chaos's Edge levels and Story Mode's Edge chapter: the glass breaks far below two steps further
      // out, straight ahead, faint. Until now it broke six units straight under the step ahead (height -6), so
      // steeply below you that it could be heard to the side or behind.
      if (g.audio.has(ED_GLASS_BELOW)) g._utLater(uniform(EDGE_DROP_DELAY[0], EDGE_DROP_DELAY[1]), ED_GLASS_BELOW, below, { volume: EDGE_DROP_LEVEL });
    } else g._uaShot(ED_GLASS_STONE, at, 1.0, { keep: true });
    return true;
  },

  // The buzzer reached: its points, once a world, and the door carries you out.
  _door(g, a) {
    g._uaQuiet(a.x, 'buzz', 150);
    g._uaPay(`edge:${a.id}`, PAY.edgeBuzzer);
    if (g.audio.has(MU_DOOR_OPEN)) g._utPlay(MU_DOOR_OPEN, null, { keep: true });
    g._uaSetDown(a, { onward: true, cameFrom: a.x.cameFrom });     // (9.0.1) on, never back
    if (g.audio.has(MU_DOOR_CLOSE)) g._utLater(0.9, MU_DOOR_CLOSE, null, { keep: true });
    a.x.buzzIn = EDGE_BUZZ_EVERY;
  },

  // Off the edge, and down you go. (9.0.1: the fall costs nothing; the landing does.)
  _fall(g, a, from) {
    g._uaQuiet(a.x, 'buzz', 150);
    const sub = { mod: this, place: 'fall', area: a, stage: 'fall', t: 0, walks: false, turns: false, from: this._rimSpot(a, from), voices: [] };
    g._uaEnterSub(sub);
    for (const list of [ED_FALLS, ED_SCREAMS]) { const n = firstHad(g.audio, list); if (n) { const v = g._utPlay(n, null, { keep: true, send: 0 }); if (v) sub.voices.push(v); } }
    if (!sub.voices.length) g.audio.play('boundary');
  },

  // (9.1.12) The crossing nearest a place (in the world's units). On gravel: the one whose stones you are on, or
  // nearest. On the rim: the one whose start is the shortest walk away (the rim is a ring: steps along it).
  crossingNear(a, pos) {
    const [cx, cy] = cellOf(pos);
    const onGravel = a.gravel.has(key(cx, cy));
    let best = null;
    for (const cr of a.crossings) {
      let d = Infinity;
      for (const c of onGravel ? [...cr.ledge, ...cr.patch] : [cr.door]) d = Math.min(d, Math.abs(c[0] - cx) + Math.abs(c[1] - cy));
      if (!best || d < best[0]) best = [d, cr];
    }
    return best[1];
  },
  // The rim's cell where the nearest crossing begins (the compass leads there, and the double tap names it).
  startDoor(a, pos) { return this.crossingNear(a, pos).door; },

  // Where the elevator sets you back down: on the rim, beside where the path leaves it: the path you fell from.
  _rimSpot(a, from = null) {
    const cr = from ? this.crossingNear(a, from) : a.crossings[0];
    const [sx, sy] = cr.ledge[0];
    const u = OUT[cr.side];     // from the path's first cell out to the rim
    return { pos: posOf(sx + u[0] * 2, sy + u[1] * 2), face: cr.side * Math.PI / 2 + Math.PI };   // two steps onto the rim, facing the path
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
    if (g.audio.has(ED_LAND)) g._utPlay(ED_LAND, null, { keep: true, direct: last });
    if (!g._uaHurt('fall', { quiet: true })) return;
    const lo = 1; const hi = AREA_CELLS - 2;     // (10.1.0: under the whole area, so that the smaller one still has room below; it was under the chasm alone)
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
    // (9.1.13, Russell, 15 December 2026: "The elevator shouldn't unlock until you smash all the cases because
    // right now you can just take the elevator straight up", in Chaos's worlds too.) There is no elevator yet:
    // the last case smashed brings it (_openLift), as in Chaos's Edge levels (js/modes/abyss.js _abOpenLift).
    // Until 9.1.13 it stood there calling from the moment you landed.
    sub.spot = spot;
    sub.lift = null; sub.liftCell = null; sub.open = false; sub.ding = 0.8; sub.hum = null; sub.wind = null;
    sub.stage = 'below'; sub.place = 'below'; u.place = 'below'; sub.walks = true; sub.turns = true;
  },

  // (9.1.13) Every case below is smashed: the creatures and the lightning go, as at the same moment in Chaos's
  // Edge levels (he chose that they go), the wind plays on, and an elevator calls you, some way off.
  _openLift(g, sub) {
    fieldQuiet(g, sub.field);
    sub.field.creatures = []; sub.field.smashers = []; sub.field.smashIn = 0; sub.field.cover = 0;
    let lift = null; let far = -1;
    for (let i = 0; i < 80; i++) {
      const p = sub.spot([], 0); const d = dist2(p, g.playerPos);
      if (d >= EDGE_LIFT_FROM[0] && d <= EDGE_LIFT_FROM[1]) { lift = p; break; }
      if (d > far && d <= EDGE_LIFT_FROM[1]) { far = d; lift = p; }
    }
    if (!lift) lift = sub.spot([], 0);
    sub.lift = lift; sub.liftCell = cellOf(lift); sub.open = true; sub.ding = 0;
  },

  // (9.1.13) The double tap below: how many cases are smashed and how many are wanted, said first, in the words
  // Chaos's Edge levels use below (the recorded voice has them).
  subReport(g, sub) {
    if (sub.stage !== 'below' || !sub.cases) return '';
    const n = sub.cases.filter((c) => c.smashed).length; const q = sub.cases.length;
    return n >= q ? `All ${q} glass cases.` : `${n} of ${q} glass cases.`;
  },

  // (10.0.22, the bug hunt) A pause, the Help or the quit question holds the fall's scream and the elevator's recording with
  // their clocks, as The Edge does (edge.js _edHoldFall). They played on, and the rest was silent.
  subHold(g, sub, on) {
    for (const v of sub.stage === 'fall' ? sub.voices : [sub.rideVoice]) {
      if (!v) continue;
      if (on) v.pause(); else if (v.paused && !(g.pausedVoices || []).includes(v)) v.resume();
    }
    sub.held = on;
  },

  subUpdate(g, sub, dt) {
    if (sub.held) this.subHold(g, sub, false);
    const u = g.ut; const a = sub.area;
    sub.t += dt;
    if (sub.stage === 'fall') { if (sub.t >= EDGE_FALL_SECONDS) this._land(g, sub); return; }
    if (sub.stage === 'below') {
      const level = this._belowLevel(g);
      // (9.1.13) The creatures and the lightning, until the last case is smashed; then the elevator.
      if (!sub.open) { if (!fieldUpdate(g, sub.field, dt, level)) return; }
      g._utUpdateCases(dt);
      if (!sub.open) return;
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
      if (!sub.chimed && sub.t >= EDGE_DOORS_OPEN * L - EDGE_CHIME_LEAD) { sub.chimed = true; if (g.audio.has('elevator_arrive_2')) g._utPlay('elevator_arrive_2', null, { keep: true }); }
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
    if (!sub.open) fieldStep(g, sub.field, g.strideStepping === 'up' && !!g.stride);
    g._utUpdateCases();
    // Onto the elevator's square: the ride up. (9.1.13: once every case is smashed; until then there is none.)
    const [cx, cy] = cellOf(g.playerPos);
    if (sub.open && cx === sub.liftCell[0] && cy === sub.liftCell[1]) {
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
    if (c) g._utSmash(c);     // (11.9.0: else nothing, and no click: see ../../abyss.js)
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
    const sub = u.sub && u.sub.mod === this ? u.sub : null;
    if (!sub || !sub.field) return;
    // (9.1.13) The last one: the elevator. Any other: the creatures that hear it.
    if (!sub.open && sub.cases.every((x) => x.smashed)) this._openLift(g, sub);
    else if (!sub.open) fieldSmash(g, sub.field, c.pos, this._belowLevel(g));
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
      if (sub.open) g._uaLoop(sub, 'hum', 'elevator_hum', sub.lift, lv(sub.lift) * 0.4);
      g._uaLoopFlat(sub, 'wind', a.ambience, EDGE_WIND_BELOW);
    }
  },

  // The compass names where the buzzer is, never the path to it.
  // (9.0.5) On the rim: where the path to the buzzer begins (the middle of a side, as in The Edge itself;
  // 9.1.12: the nearest of the four). On the path or the open stone by the buzzer: where the buzzer is.
  brief(g, a) {
    const [cx, cy] = cellOf(g.playerPos);
    const onRim = !a.gravel.has(`${cx},${cy}`);
    const to = onRim && a.pathDoor ? this.startDoor(a, g.playerPos) : a.buzzer;
    const dx = to[0] - cx; const dy = to[1] - cy;
    const parts = [];
    if (dy) parts.push(`${Math.abs(dy)} ${plural(Math.abs(dy), 'step')} ${dy < 0 ? 'north' : 'south'}`);
    if (dx) parts.push(`${Math.abs(dx)} ${plural(Math.abs(dx), 'step')} ${dx > 0 ? 'east' : 'west'}`);
    if (onRim && a.pathDoor) return parts.length ? `The path to the buzzer begins ${parts.join(' and ')} of here.` : 'The path to the buzzer begins here.';
    return parts.length ? `The buzzer is ${parts.join(' and ')} of here.` : 'The buzzer is here.';
  },
};
