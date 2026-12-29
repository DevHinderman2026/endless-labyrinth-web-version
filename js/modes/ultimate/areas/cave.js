// Ultimate Mode: a cave mouth (web 9.0.0), Volcanic Caves as an area.
//
// Russell's decisions (9 December 2026): its own car stands at the cave mouth; get in,
// and you drive one cave. Find the hole: dropping through it scores, once a world, and
// lands you in another area. Bombs: a head-on hit sends you back to where you entered
// the cave and costs health, as any hit (one or two bombs early in a run, four at its
// peak; the hole at a random distance).
//
// As in Volcanic Caves (js/modes/volcanic.js, whose sounds these are): the cave is a
// wide open cavern with no walls inside it, and it turns with you: slide up and hold to
// accelerate, lift and flick left or right to turn (or slide and hold), swipe down to
// brake. The hole beeps from where it is, faster and higher the nearer you are. The
// bombs tick like clocks, the nearest three; one explodes only if you drive into it
// head on: steer round it. The cavern's edge is its only wall: a thud of rock, and the
// car stops; turn, and drive on. At the cave mouth you walk as anywhere: its air is
// the cave's own, and the car's engine idles where it stands.

import { steerToward } from '../../../turning.js';
import { PAY, REACH, uniform, choice, dist2, lerp, clamp, byClimb, clearSpot, pointToSegment } from './common.js';

export const VC_AIR = 'vc_air';
export const VC_LAVA = 'vc_lava';
export const VC_TICK = 'vc_tick';
export const VC_TOCK = 'vc_tock';
export const VC_BOOM = 'vc_boom';
export const VC_ROCK = 'vc_rock';
export const VC_POP = 'vc_pop';
export const VC_LAND = 'vc_land';
export const CAVE_STEP = 6.0;                   // one stretch of cave: the hole's beeps count them
export const CAVE_MAX_SPEED = 18.7;
export const CAVE_ACCEL = 7.0;
export const CAVE_COAST = 2.5;
export const CAVE_BRAKE = 5.0;
export const CAVE_HOLE = [30.0, 55.0];          // units from where you enter: a random distance (10.1.0, the smaller areas: [40.0, 80.0] until then)
export const CAVE_EDGE_PAST = 18.0;             // units of cavern beyond the hole, and round you (10.1.0, the smaller areas: 24.0 until then)
// (9.1.25) One or two early in a run, four at its peak. It said ten, but the bombs on the way that could not fit
// took every try and none went elsewhere, so a cave had about three at most; Russell chose to keep about that many,
// now that the rest go elsewhere in the cavern (as in Volcanic Caves).
export const CAVE_BOMBS = [[1, 1], 3];     // (10.1.0, the smaller areas: [[1, 2], 4] until then)
export const CAVE_ON_THE_WAY = 0.6;
export const CAVE_WAY_WIDE = 5.0;
export const CAVE_BOMB_APART = 14.0;
export const CAVE_BOMB_CLEAR = 12.0;
export const CAVE_HOLE_CLEAR = 15.0;          // (9.1.25, Russell: no bomb blocks the hole; a clear ring, as Volcanic Caves' VC_HOLE_CLEAR; 6 until now)
export const CAVE_REACH = 3.0;
export const CAVE_BOMB_HIT = 2.0;
export const CAVE_BOMB_MIN_SPEED = 0.5;
export const CAVE_BOOM_HOLD = 1.6;
export const CAVE_TICK_EVERY = [0.5, 0.12];
export const CAVE_TICK_RANGE = 48.0;
export const CAVE_TICK_HEARD = 3;
export const CAVE_TICK_GAIN = 0.8;
export const CAVE_HOLE_GAIN = 0.55;
export const CAVE_HOLE_FLOOR = 0.25;
export const CAVE_HOLE_RANGE = 240.0;
export const CAVE_DROP_TIME = 1.85;
export const CAVE_LAND_AT = 0.8;
export const CAVE_ROCK_GAP = 0.45;
export const CAVE_ENGINE_BANDS = 16;
export const CAVE_ENGINE_LEVEL = [0.3, 0.2];
export const CAVE_LAVA_LEVEL = 0.3;
export const CAVE_AIR_LEVEL = 0.5;
export const CAVE_IDLE = 'engine_0';
export const CAVE_BACKGROUND_SEND = 0.15;       // (11.4.0) the air and the lava ring lightly, as Volcanic Caves' (ultimate.js BACKGROUND_SEND)

export default {
  kind: 'cave',

  // (9.0.4) Its main goal done: the compass and the report no longer lead you here this world.
  finished(g, a) { return g.ut.paid.has(`cave:${a.id}`); },

  setup(g, a) {
    a.ambience = g.audio.has(VC_AIR) ? VC_AIR : null;
    a.room = 'lab'; a.stretch = 1.0; a.airGain = 0.8;
    a.x.car = { pos: clearSpot(a, [], 0, 12.0), voice: null };
    a.x.driven = false;
  },

  sounds(g, a) {
    const u = g.ut; const x = a.x;
    const driving = !!(u.sub && u.sub.mod === this && u.sub.area === a);
    g._uaLoop(x.car, 'voice', CAVE_IDLE, x.car.pos, driving ? 0 : g._utReach(a, x.car.pos, 60.0, 0.2) * 0.8);
    if (driving) this._subSounds(g, u.sub);
  },

  stepped(g, a) {
    const x = a.x;
    if (dist2(x.car.pos, g.playerPos) >= REACH) return;
    // Into the car, and into the cave: an open cavern, the hole somewhere in it, bombs lying about.
    const start = [...g.playerPos];
    const ang = uniform(0, Math.PI * 2); const far = uniform(CAVE_HOLE[0], CAVE_HOLE[1]);
    const hole = [start[0] + Math.sin(ang) * far, start[1] - Math.cos(ang) * far];
    const pad = CAVE_EDGE_PAST;
    const b = { x0: Math.min(start[0], hole[0]) - pad, x1: Math.max(start[0], hole[0]) + pad, y0: Math.min(start[1], hole[1]) - pad, y1: Math.max(start[1], hole[1]) + pad };
    const early = choice(CAVE_BOMBS[0]);
    const want = byClimb(g, early, CAVE_BOMBS[1]);
    const bombs = [];
    const ok = (p) => dist2(p, start) >= CAVE_BOMB_CLEAR && dist2(p, hole) >= CAVE_HOLE_CLEAR && bombs.every((o) => dist2(p, o.pos) >= CAVE_BOMB_APART);
    let wayTries = 0;
    for (let i = 0; bombs.length < want && i < 2000; i++) {
      let p;
      if (bombs.length < Math.round(want * CAVE_ON_THE_WAY) && wayTries++ < 600) { const t = uniform(0.15, 0.9); const off = uniform(-CAVE_WAY_WIDE, CAVE_WAY_WIDE); p = [start[0] + (hole[0] - start[0]) * t + Math.cos(ang) * off, start[1] + (hole[1] - start[1]) * t + Math.sin(ang) * off]; }
      else p = [uniform(b.x0 + 3, b.x1 - 3), uniform(b.y0 + 3, b.y1 - 3)];
      if (ok(p)) bombs.push({ pos: p, tick: uniform(0, 0.5), tock: false });
    }
    g._uaEnterSub({ mod: this, place: 'cave', drive: true, turns: true, walks: false, area: a, start, hole, b, bombs, speed: 0, throttle: false, prox: 0, rockAt: -9, hold: 0, drop: 0, landed: false, pays: !x.driven, engine: null });
    x.driven = true;
  },

  attack(g) { g.audio.play('empty_click'); return true; },

  subInput(g, sub, k) {
    if (k === 'accel_on') sub.throttle = true;
    else if (k === 'accel_off') sub.throttle = false;
    else if (k === 'enter') g._utReport();
    else if (sub.drop > 0 || sub.hold > 0) return;
    else if (k === 'left' || k === 'right') g._utTurnQuick(k === 'right' ? 1 : -1);
    else if (k === 'down') { if (sub.speed > 1.0) g.audio.play('brake'); sub.speed = Math.max(0, sub.speed - CAVE_BRAKE); }
    else if (k === 'space') g.audio.play('empty_click');
  },

  subUpdate(g, sub, dt) {
    const u = g.ut; const b = sub.b;
    // Through the hole: a pop, the drop, the landing; then another part of the world.
    if (sub.drop > 0) {
      sub.drop -= dt;
      if (!sub.landed && sub.drop <= CAVE_DROP_TIME - CAVE_LAND_AT) { sub.landed = true; if (g.audio.has(VC_LAND)) g._utPlay(VC_LAND, null, { keep: true }); }
      if (sub.drop <= 0) { this._quiet(g, sub); g._uaSetDown(sub.area, { onward: true, cameFrom: sub.area.x.cameFrom }); }     // (9.0.1) on, never back
      return;
    }
    // After an explosion: back where you entered the cave.
    if (sub.hold > 0) { sub.hold -= dt; if (sub.hold <= 0) { g.playerPos = [...sub.start]; sub.steer = {}; g._utListenerMix(); } return; }
    sub.speed = sub.throttle ? Math.min(CAVE_MAX_SPEED, sub.speed + CAVE_ACCEL * dt) : Math.max(0, sub.speed - CAVE_COAST * dt);
    // (9.0.9, Russell) Facing within 15 degrees of the hole, the car turns quietly toward it
    // (turning.js aimToward), as in Volcanic Caves. Not while you turn, nor (10.0.22) after you have turned away from it.
    const aim = steerToward(sub.steer || (sub.steer = {}), !!u.turn, u.face, g.playerPos, sub.hole, sub.speed > 0 ? dt : 0);
    if (aim !== null) g._utFace(aim);
    const f = g._utForward(); const from = [...g.playerPos];
    let to = [from[0] + f[0] * sub.speed * dt, from[1] + f[1] * sub.speed * dt];
    // The cavern's edge is its only wall: a thud of rock, and the car stops.
    const kept = [clamp(to[0], b.x0, b.x1), clamp(to[1], b.y0, b.y1)];
    if (kept[0] !== to[0] || kept[1] !== to[1]) {
      const t = performance.now() / 1000;
      if (sub.speed > 1.0 && t - sub.rockAt > CAVE_ROCK_GAP) { sub.rockAt = t; g._uaShot(VC_ROCK, [from[0] + f[0] * 2, from[1] + f[1] * 2], 0.9, { keep: true }); }
      sub.speed = 0; to = kept;
    }
    g.playerPos = to;
    // A bomb, driven into head on: the explosion, what any hit costs, and back to where you entered.
    if (sub.speed >= CAVE_BOMB_MIN_SPEED) {
      for (const o of sub.bombs) {
        if (pointToSegment(o.pos, from, to) >= CAVE_BOMB_HIT) continue;
        sub.bombs.splice(sub.bombs.indexOf(o), 1);
        g._uaShot(VC_BOOM, o.pos, 1.0, { keep: true }) || g._utPlay('explosion', null);
        sub.speed = 0; sub.hold = CAVE_BOOM_HOLD;     // (9.1.48: the throttle stays as the finger or the arrow has it, as in Volcanic Caves)
        if (!g._uaHurt('bomb', { say: true })) return;
        return;
      }
    }
    if (dist2(sub.hole, g.playerPos) <= CAVE_REACH) {
      sub.drop = CAVE_DROP_TIME; sub.speed = 0; sub.throttle = false;
      g._utTurnStop();
      if (g.audio.has(VC_POP)) g._utPlay(VC_POP, null, { keep: true });
      if (sub.pays) g._uaPay(`cave:${sub.area.id}`, PAY.caveHole);     // (10.0.22: as you reach it; paid after the drop, it was lost if the world ended on the way down)
      return;
    }
    // The hole's beep, faster and higher the nearer you are.
    const d = dist2(sub.hole, g.playerPos);
    const t = performance.now() / 1000;
    if (t - sub.prox > clamp(d * 0.02, 0.14, 1.2)) {
      sub.prox = t;
      g._uaShot(`prox_${clamp(19 - Math.trunc(d / CAVE_STEP), 0, 19)}`, sub.hole, Math.max(CAVE_HOLE_FLOOR, 1 - d / CAVE_HOLE_RANGE) * CAVE_HOLE_GAIN);     // (11.4.0: it rings, as in Volcanic Caves)
    }
    // The nearest bombs tick: tick, tock, quicker as you close.
    const near = sub.bombs.map((o) => [o, dist2(o.pos, g.playerPos)]).filter(([, e]) => e < CAVE_TICK_RANGE).sort((p, q) => p[1] - q[1]).slice(0, CAVE_TICK_HEARD);
    for (const [o, e] of near) {
      o.tick -= dt;
      if (o.tick > 0) continue;
      o.tick = lerp(CAVE_TICK_EVERY[1], CAVE_TICK_EVERY[0], e / CAVE_TICK_RANGE);
      o.tock = !o.tock;
      g._uaShot(o.tock ? VC_TOCK : VC_TICK, o.pos, (1 - e / CAVE_TICK_RANGE) * CAVE_TICK_GAIN);
    }
  },

  _quiet(g, sub) { for (const k of ['engine', 'lava', 'air']) g._uaQuiet(sub, k, 300); },

  _subSounds(g, sub) {
    const band = Math.max(0, Math.min(CAVE_ENGINE_BANDS - 1, Math.floor(sub.speed / CAVE_MAX_SPEED * CAVE_ENGINE_BANDS)));
    const vol = sub.drop > 0 ? 0 : CAVE_ENGINE_LEVEL[0] + CAVE_ENGINE_LEVEL[1] * sub.speed / CAVE_MAX_SPEED;
    g._uaLoopFlat(sub, 'engine', `engine_${band}`, vol, vol, { send: null });     // (11.4.0: all three ring in the cave; dry until then)
    g._uaLoopFlat(sub, 'lava', VC_LAVA, CAVE_LAVA_LEVEL, CAVE_LAVA_LEVEL, { send: CAVE_BACKGROUND_SEND });
    g._uaLoopFlat(sub, 'air', VC_AIR, CAVE_AIR_LEVEL, CAVE_AIR_LEVEL, { send: CAVE_BACKGROUND_SEND });
  },

  nearby(g, a) { return [{ name: 'the car', pos: a.x.car.pos }]; },
};
