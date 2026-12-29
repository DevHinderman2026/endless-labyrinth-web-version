// Ultimate Mode: a water park (web 9.0.0), the Water Park as an area.
//
// Russell's decisions (9 December 2026): two or three attractions, of the tipping
// bucket, the wave pool, the diving pool, the duck stand and the water slide. Each one
// completed scores, once a world. A mistake is the lifeguard's whistle and being set
// back at the edge of that attraction; no health is lost. (11.6.0: with every one completed they come back, and pay
// again: _return.) Water slides are here only
// now: they are gone from the safe zones (a slide's points and Chaos time with them).
// The laser has no use in a park: the attack fires nothing and wastes no ammo; the
// duck stand's shots are free.
//
// (9.1.28, Russell, 19 December 2026) And the roller coaster, the same ride as in the Water Park (js/modes/coaster.js):
// walk up to its chain and you are aboard; flick toward each curve in time. A curve missed is the whistle, and the ride
// goes on.
//
// As in the Water Park (js/modes/park.js, whose sounds these are), each attraction is
// found by its own sound:
//   the water slide     its staircase beacon. Reach it: you climb by yourself, ride down, and splash into its pool.
//   the tipping bucket  the water filling it, louder as it fills; over its last three seconds, three bells a second
//                       apart, and a second after the third, the dump; as the last of the water falls, a bell says
//                       run under it, and it fills again (10.0.22: exactly as in the Water Park). Stand under it
//                       for a second, between dumps. Caught under the dump: the whistle.
//   the wave pool       its waves breaking at its edge. Walk in at the edge; the token's bell pings on the far
//                       side. You hear each wave rise before it breaks: stand still as it breaks, or it
//                       carries you three steps back.
//   the diving pool     someone bouncing on its board. Walk onto the board and you dive: under the water you
//                       hold your breath, find the token by its ping, and swim to it. Out of breath: the whistle.
//   the duck stand      its carnival organ. Walk up to its counter: a ding, and ducks fly at you, two at a
//                       time, quacking; turn until one is ahead and shoot it down. One that reaches you:
//                       the whistle. (10.0.22) You stay at the counter, turning only, until then.

import { CELL, cellOf, posOf } from '../world.js';
import { walkStep } from '../../../turning.js';
import { newRide, rideTick, rideLean, COASTER_CHAIN, COASTER_RUN, COASTER_DROP, COASTER_CURVES } from '../../coaster.js';
import { PAY, STEP, uniform, randint, choice, shuffle, dist2, clamp, pointToSegment, clearSpot, insideOf, boundsOf, had } from './common.js';

export const PK_BACKGROUND = 'wp_park';
export const PK_RIFLE = 'wp_rifle';
export const PK_ORGAN = 'wp_organ';
export const PK_DING = 'wp_ding';
export const PK_DUCK_DOWN = 'wp_duck_down';
export const PK_QUACK = 'evt_duck';
export const PK_BUCKET_FILL = 'wp_bucket_fill';
export const PK_BUCKET_DUMP = 'wp_bucket_dump';
export const PK_BUCKET_BELL = 'evt_bell_real_6';
export const PK_WAVE = 'wp_wave';
export const PK_BOARD = 'wp_board';
export const PK_WHISTLE = 'wp_whistle';
export const PK_TOKEN = 'wp_token';
export const PK_SPLASH = 'evt_water_splash';
export const PK_PING = 'event_beacon_bell';
export const PK_WADE = ['ut_water_step_1', 'ut_water_step_2', 'ut_water_step_3', 'ut_water_step_4'];
export const PK_STROKES = ['ut_dive_stroke_1', 'ut_dive_stroke_2', 'ut_dive_stroke_3', 'ut_dive_stroke_4'];
export const PK_KINDS = ['slide', 'dive', 'wave', 'bucket', 'duck', 'coaster'];
export const PARK_CURVES = [4, 1.7];            // (9.1.28) the roller coaster's curves, and the seconds between them: as in the Water Park's first park
export const PARK_CURVE_SIDE = 8.0;             // units to your side that a curve's rush is heard
export const PARK_ATTRACTIONS = [1, 2];     // (10.1.0, the smaller areas: [2, 3] until then)
// (9.1.15, Russell, 16 December 2026: "It kind of sounds like a room. It doesn't sound like a hall.") Every
// attraction here was played with no echo at all: the Water Park sends each of its sounds into its hall
// (park.js _pkPlay, PK_SEND), but here they were played plain, and the park's own recordings have no echo of
// their own in the rules, so only the bells, quacks and splashes rang. Now every sound above the water is sent
// into the hall as much as in the Water Park (under the water nothing rings, as there), and the hall is a
// larger one, his choice: the hall's echo stretched half again as long. The Water Park itself is unchanged.
export const PARK_ROOM = 'hall';
export const PARK_STRETCH = 1.5;
export const PARK_SEND = 0.4;                   // park.js PK_SEND
const S = { send: PARK_SEND };
export const PARK_AIR = 0.7;                    // the park's air, kept low enough to hear every attraction
export const PARK_APART = 18.0;     // (10.1.0, the smaller areas: 24.0 until then)
export const PARK_RETURN = 10 * STEP;           // (11.6.0) units from you to where a completed park's attractions come back: ten steps
export const PARK_RETURN_INSET = 6.0;           // and inside its walls
export const PARK_RANGE = 90.0;
export const PARK_FLOOR = 0.3;
export const PARK_ENTER = 4.0;
export const PARK_BACK = 9.0;                   // three steps: where the whistle sets you back, from the attraction
export const PK_FILL = 6.0;
export const PK_COUNT = 3;                      // bells, a second apart, over the last seconds of the filling
export const PK_DUMP = 1.2;
export const PK_DRENCH = 4.5;
export const PK_UNDER = 4.0;
export const PK_GRAB = 1.0;
export const PK_WAVE_LONG = [15.0, 21.0];     // (10.1.0, the smaller areas: [24.0, 33.0] until then)
export const PK_WAVE_WIDE = 7.5;
export const PK_WAVE_CLEAR = 12.0;              // (10.1.0) units from the line across it to any other attraction
export const PK_WAVE_EVERY = 5.5;
export const PK_WAVE_BREAK = 0.75;
export const PK_WAVE_HIT = [0.45, 0.25];
export const PK_WAVE_BACK = 3;
export const PK_TAKE = 2.5;
export const PK_BOARD_EVERY = 0.9;
export const PARK_HOP = 0.35;                  // seconds from the board under you to the water, as in the Water Park (park.js splashIn)
export const PK_BREATH = 15.0;
export const PK_BREATH_WARN = 6.0;
export const PK_DIVE_TOKEN = [14.0, 20.0];
export const PK_POOL_R = 24.0;
export const PK_DUCKS = 4;
export const PK_DUCK_AIR = 2;
export const PK_DUCK_TIME = 7.0;
export const PK_DUCK_FROM = 24.0;
export const PK_DUCK_START = 1.2;
export const PK_DUCK_GAP = 0.6;
export const PK_DUCK_SPREAD = 0.8;
export const PK_DUCK_QUACK = 1.0;
export const PK_DUCK_AIM = 0.77;                // the sine of the angle: about fifty degrees either side
export const PK_RELOAD = 0.5;
export const PK_DUCK_CATCH = 1.5;

const now = () => performance.now() / 1000;

export default {
  kind: 'park',

  // (9.0.4) Its main goal done: the compass and the report no longer lead you here this world.
  // (11.6.0) Once every attraction has been completed, for the rest of the world, though they come back.
  finished(g, a) { return !!a.x.atts && (a.x.rounds > 0 || a.x.atts.every((o) => o.done)); },

  setup(g, a) {
    a.ambience = g.audio.has(PK_BACKGROUND) ? PK_BACKGROUND : null;
    a.room = PARK_ROOM; a.stretch = PARK_STRETCH; a.airGain = PARK_AIR;     // (9.1.15: a larger hall)
    const x = a.x;
    x.atts = [];
    for (const kind of shuffle([...PK_KINDS]).slice(0, randint(PARK_ATTRACTIONS[0], PARK_ATTRACTIONS[1]))) {
      const at = { kind, done: false, voice: null };
      // (10.1.0) A wave pool's whole crossing is kept clear, not its edge alone: in a small park its far side, or its waves, could
      // reach the next attraction, and you had its token without crossing, or were carried off from the duck stand.
      const avoid = x.atts.flatMap((o) => (o.kind === 'wave' ? [[o.pos, 0], ...[0.35, 0.7, 1].map((k) => [[o.pos[0] + (o.far[0] - o.pos[0]) * k, o.pos[1] + (o.far[1] - o.pos[1]) * k], PK_WAVE_CLEAR - PARK_APART])] : [[o.pos, 0]]));
      if (kind === 'slide') {
        at.sl = g._utAddSlide(a, avoid.map(([p]) => p));
        if (!at.sl) continue;
        at.pos = at.sl.pos;
        x.atts.push(at);
        // (Its pool is kept clear of the others too.)
        x.atts.push({ kind: 'pool', pos: at.sl.pool, done: true, hidden: true });
        continue;
      }
      at.pos = clearSpot(a, avoid, PARK_APART, 9.0);
      if (kind === 'bucket') { at.t = 0; at.stage = 'fill'; at.under = 0; at.bells = 0; }
      if (kind === 'wave') {
        this._layWave(a, at, x.atts, () => clearSpot(a, avoid, PARK_APART, 9.0));
      }
      if (kind === 'dive') { at.bounce = 0; }
      if (kind === 'duck') { at.round = null; }
      x.atts.push(at);
    }
    x.atts = x.atts.filter((o) => !o.hidden).concat(x.atts.filter((o) => o.hidden));
  },

  // A wave pool's way across, from its edge, where you walk in, to the token on the far side.
  // Clear of every other attraction (a slide's pool by its own width too), or as clear as any way across can be; and of `me`,
  // where you stand, when the park's attractions come back.
  _layWave(a, at, others, spot, me = null) {
    const b = boundsOf(a, 6.0); let far = null; let best = -Infinity; at.from = null;
    for (let i = 0; i < 400 && best < 0; i++) {
      if (i && i % 40 === 0) at.pos = spot();
      const ang = uniform(0, Math.PI * 2); const d = uniform(PK_WAVE_LONG[0], PK_WAVE_LONG[1]);
      const p = [at.pos[0] + Math.sin(ang) * d, at.pos[1] - Math.cos(ang) * d];
      if (p[0] < b.x0 || p[0] > b.x1 || p[1] < b.y0 || p[1] > b.y1) continue;
      const gap = Math.min(me ? pointToSegment(me, at.pos, p) - PK_WAVE_CLEAR : Infinity, ...others.map((o) => pointToSegment(o.pos, at.pos, p) - (o.kind === 'pool' ? PK_WAVE_WIDE + 10.6 : PK_WAVE_CLEAR)));
      if (gap > best) { best = gap; far = p; at.from = at.pos; }
    }
    if (at.from) at.pos = at.from;
    at.far = far || [clamp(at.pos[0] + PK_WAVE_LONG[0], b.x0, b.x1), at.pos[1]];
    at.t = uniform(0, PK_WAVE_EVERY); at.broke = -9; at.stepAt = -9; at.wave = null; at.breakIn = 0; at.carriedAt = null;
  },

  // (11.6.0, Russell, 29 December 2026: "as soon as you're done with the two attractions, then they both appear a bit further away from
  // you, so I'd say maybe 10 steps away", and "it will keep paying out every time the user completes it") Every attraction of the park
  // completed, they are all back at once, the same ones and no harder, each in a new place: PARK_RETURN from where you stand, or as
  // near to that as the park has room for, and clear of one another. The slide's pool stays where it is: you may be standing in it.
  _return(g, a) {
    const x = a.x; const me = [...g.playerPos];
    x.rounds = (x.rounds || 0) + 1;
    const laid = x.atts.filter((o) => o.hidden);
    for (const at of x.atts.filter((o) => !o.hidden)) {
      g._uaQuiet(at, 'voice', 200); g._uaQuiet(at, 'ping', 200);
      const avoid = laid.flatMap((o) => (o.kind === 'wave' ? [[o.pos, 0], ...[0.35, 0.7, 1].map((k) => [[o.pos[0] + (o.far[0] - o.pos[0]) * k, o.pos[1] + (o.far[1] - o.pos[1]) * k], PK_WAVE_CLEAR - PARK_APART])] : [[o.pos, 0]]));
      const spot = () => this._returnSpot(a, me, avoid);
      at.pos = spot();
      if (at.kind === 'slide') { g._uaQuiet(at.sl, 'voice', 200); at.sl.pos = at.pos; }
      if (at.kind === 'bucket') { at.t = 0; at.stage = 'fill'; at.under = 0; at.bells = 0; at.caught = false; }
      if (at.kind === 'wave') this._layWave(a, at, laid, spot, me);
      if (at.kind === 'dive') at.bounce = 0;
      if (at.kind === 'duck') at.round = null;
      at.done = false;
      laid.push(at);
    }
  },
  // One square of the park: PARK_RETURN from you, to within a step, clear of what is laid already; or the nearest to that there is.
  _returnSpot(a, me, avoid) {
    const n = Math.ceil(PARK_RETURN_INSET / CELL); const all = [];
    for (let i = a.x0 + n; i <= a.x1 - n; i++) for (let j = a.y0 + n; j <= a.y1 - n; j++) {
      const p = [i * CELL, j * CELL];
      all.push({ p, off: Math.abs(dist2(p, me) - PARK_RETURN), short: Math.max(0, PARK_APART - Math.min(Infinity, ...avoid.map(([q, r]) => dist2(p, q) - r))) });
    }
    const least = Math.min(...all.map((o) => o.short)); const clear = all.filter((o) => o.short <= least + 1e-6);
    const near = Math.min(...clear.map((o) => o.off));
    return choice(clear.filter((o) => o.off <= near + STEP)).p;
  },

  // The bucket's bell, over six seconds long: each new one, and the dump, fades the one before, so the countdown is three
  // clear strokes. (Never below 0.4 in the park itself; from a neighbour as it carries, and not at all from further off.)
  _bell(g, a, at, here) {
    this._bellFade(at);
    const lv = this._beacon(g, a, at);
    at.bell = g._uaShot(PK_BUCKET_BELL, at.pos, here ? Math.max(0.4, lv) : lv, { keep: true, ...S });
  },
  _bellFade(at) { if (at.bell && at.bell.busy) at.bell.fadeout(250); at.bell = null; },

  _beacon(g, a, at) { return g._utReach(a, at.pos, PARK_RANGE, PARK_FLOOR); },
  _won(g, a, at) {
    at.done = true;
    g._uaShot(PK_TOKEN, null, 0.9, { keep: true, ...S });
    g._uaPay(`park:${a.id}:${at.kind}`, PAY.attraction, { again: a.x.rounds > 0 });     // (11.6.0: every time)
  },
  // The slide's splash (ultimate.js _utUpdateSlide): the slide is an attraction, paying each time it is there to complete.
  slid(g, a, sl) { const at = a.x.atts.find((o) => o.sl === sl); if (at && !at.done) this._won(g, a, at); },
  // A mistake: the lifeguard's whistle, and back to the edge of the attraction. No health is lost.
  _whistle(g, a, at) {
    g._uaShot(PK_WHISTLE, null, 0.9, { keep: true, ...S });
    g.stride = null;
    const p = g.playerPos; let dx = p[0] - at.pos[0]; let dy = p[1] - at.pos[1]; let d = Math.hypot(dx, dy);
    if (d < 0.5) { dx = a.centre[0] - at.pos[0]; dy = a.centre[1] - at.pos[1]; d = Math.hypot(dx, dy) || 1; }
    const b = boundsOf(a, 1.5);
    g.playerPos = [clamp(at.pos[0] + dx / d * PARK_BACK, b.x0, b.x1), clamp(at.pos[1] + dy / d * PARK_BACK, b.y0, b.y1)];
    g._utListenerMix();
  },
  _inWave(at, p) { return !at.done && pointToSegment(p, at.pos, at.far) <= PK_WAVE_WIDE && dist2(p, at.pos) > 1.5; },

  update(g, a, dt, here) {
    const x = a.x;
    if (here && x.atts.some((o) => !o.hidden) && x.atts.every((o) => o.done)) this._return(g, a);     // (11.6.0)
    for (const at of x.atts) {
      if (at.kind === 'bucket' && !at.done) {
        // (10.0.22, Russell, 24 December 2026: "Yes, match Water Park") Filling, with the three bells over the end of it; the
        // dump; a bell that says run under it, and filling again at once. (The water used to stop at the first bell, and the
        // silence after the dump was twice as long, with no bell at its end.)
        at.t += dt;
        const under = here && dist2(at.pos, g.playerPos) <= PK_UNDER;
        if (at.stage === 'fill') {
          const due = PK_COUNT - Math.ceil(PK_FILL - at.t - 1e-9) + 1;      // how many bells should have rung by now
          if (due >= 1 && due <= PK_COUNT && at.bells < due) { at.bells = due; this._bell(g, a, at, here); }
          if (at.t >= PK_FILL) {
            at.stage = 'dump'; at.t = 0; at.caught = false;
            this._bellFade(at);
            g._uaShot(PK_BUCKET_DUMP, at.pos, this._beacon(g, a, at), { keep: true, ...S });
          }
        }
        if (at.stage === 'dump') {
          // Under it, or close beside it, as the water comes down: caught.
          if (here && !at.caught && dist2(at.pos, g.playerPos) <= PK_DRENCH) { at.caught = true; this._whistle(g, a, at); }
          if (at.t >= PK_DUMP) { at.stage = 'fill'; at.t = 0; at.bells = 0; this._bell(g, a, at, here); }
        }
        // Under it for a second, between dumps, and the token is yours.
        if (under && at.stage !== 'dump') { at.under += dt; if (at.under >= PK_GRAB) { this._bellFade(at); this._won(g, a, at); } } else at.under = 0;
      } else if (at.kind === 'wave' && !at.done) {
        at.t += dt;
        if (at.t >= PK_WAVE_EVERY) {
          at.t = 0; at.breakIn = PK_WAVE_BREAK;
          // On the deck it breaks at the pool's edge; in the pool it comes at you from the far side.
          const inPool = here && this._inWave(at, g.playerPos);
          const from = inPool ? [g.playerPos[0] + (at.far[0] - at.pos[0]) / (dist2(at.far, at.pos) || 1) * 4.5, g.playerPos[1] + (at.far[1] - at.pos[1]) / (dist2(at.far, at.pos) || 1) * 4.5] : at.pos;
          g._uaShot(PK_WAVE, from, inPool ? 1.0 : this._beacon(g, a, at), { keep: inPool, ...S });
        }
        if (at.breakIn > 0) {
          at.breakIn -= dt;
          if (at.breakIn <= 0) { at.broke = now(); if (here && this._inWave(at, g.playerPos) && at.broke - at.stepAt <= PK_WAVE_HIT[0]) this._carried(g, a, at); }
        }
        if (here && !at.done && dist2(at.far, g.playerPos) <= PK_TAKE) this._won(g, a, at);
      } else if (at.kind === 'duck' && at.round) {
        const r = at.round;
        r.t += dt;
        if (r.reload > 0) r.reload -= dt;
        // Two in the air at once, each straight at you, quacking.
        if (r.sent < PK_DUCKS && r.ducks.length < PK_DUCK_AIR && r.t >= r.nextAt) {
          let ang = uniform(0, Math.PI * 2);
          for (let i = 0; i < 20 && r.ducks.some((d) => Math.abs(Math.atan2(Math.sin(d.ang - ang), Math.cos(d.ang - ang))) < PK_DUCK_SPREAD); i++) ang = uniform(0, Math.PI * 2);
          r.ducks.push({ ang, d: PK_DUCK_FROM, quack: 0 });
          r.sent += 1; r.nextAt = r.t + PK_DUCK_GAP;
        }
        for (const d of [...r.ducks]) {
          d.d -= PK_DUCK_FROM / PK_DUCK_TIME * dt;
          d.pos = [g.playerPos[0] + Math.sin(d.ang) * d.d, g.playerPos[1] - Math.cos(d.ang) * d.d];
          d.quack -= dt;
          if (d.quack <= 0) { d.quack = PK_DUCK_QUACK; g._uaShot(PK_QUACK, d.pos, clamp(1.1 - d.d / PK_DUCK_FROM, 0.3, 1.0), S); }
          if (d.d <= PK_DUCK_CATCH) { at.round = null; this._whistle(g, a, at); break; }
        }
      }
    }
  },

  // A wave broke over you as you stepped: carried three steps back toward the edge.
  _carried(g, a, at) {
    const d = dist2(g.playerPos, at.pos); const go = Math.min(d, PK_WAVE_BACK * STEP);
    if (d > 1e-6) g.playerPos = [g.playerPos[0] + (at.pos[0] - g.playerPos[0]) / d * go, g.playerPos[1] + (at.pos[1] - g.playerPos[1]) / d * go];
    g.stride = null;
    at.carriedAt = at.broke;
    g._uaShot(PK_SPLASH, null, 0.8, S);
    g._utListenerMix();
  },

  sounds(g, a, dt) {
    const u = g.ut; const x = a.x;
    const here = u.place === 'world' && u.area === a;
    for (const at of x.atts) {
      if (at.hidden || at.kind === 'slide') continue;
      const lv = at.done ? 0 : this._beacon(g, a, at);
      if (at.kind === 'bucket') g._uaLoop(at, 'voice', PK_BUCKET_FILL, at.pos, at.stage === 'fill' ? lv * (0.6 + 0.4 * Math.min(1, at.t / PK_FILL)) : 0, S);
      else if (at.kind === 'coaster') g._uaLoop(at, 'voice', COASTER_CHAIN, at.pos, u.sub && u.sub.at === at ? 0 : lv, S);
      else if (at.kind === 'duck') g._uaLoop(at, 'voice', PK_ORGAN, at.pos, at.round ? lv * 0.35 : lv, S);
      else if (at.kind === 'wave') g._uaLoop(at, 'ping', PK_PING, at.far, here && this._inWave(at, g.playerPos) ? Math.max(0.25, 1 - dist2(at.far, g.playerPos) / 60) * 0.8 : 0, S);
      else if (at.kind === 'dive' && lv > 0.01 && !(u.sub && u.sub.at === at)) { at.bounce -= dt; if (at.bounce <= 0) { at.bounce = PK_BOARD_EVERY; g._uaShot(PK_BOARD, at.pos, lv * 0.8, S); } }
    }
    const sub = u.sub && u.sub.mod === this && u.sub.area === a ? u.sub : null;
    if (sub && sub.c) {
      // Aboard the roller coaster: its chain as it climbs, then its rolling under the curves.
      const st = sub.c.stage;
      g._uaLoop(sub, 'chain', COASTER_CHAIN, g.playerPos, st === 'climb' ? 0.9 : 0, S);
      g._uaLoop(sub, 'run', COASTER_RUN, g.playerPos, st === 'fall' || st === 'curves' || st === 'out' ? 0.45 : 0, S);
    } else if (sub && !(sub.hop > 0)) {
      g._uaLoopFlat(sub, 'water', 'underwater', 0.45);
      g._uaLoop(sub, 'ping', PK_PING, sub.token, Math.max(0.2, 1 - dist2(sub.token, g.playerPos) / 45) * 0.9);
    }
  },

  stepSound(g, a) {
    const at = a.x.atts.find((o) => o.kind === 'wave' && this._inWave(o, g.playerPos));
    if (!at) return null;
    const bank = had(g.audio, PK_WADE);
    return bank.length ? choice(bank) : null;
  },

  // (10.0.22, Russell, 24 December 2026: "when you step up to the duck stand, you shouldn't be able to move") At the counter you
  // turn and shoot, as in the Water Park, until every duck is down or one reaches you. (A step used to put the rifle down, and
  // a step that stayed near the counter began the round again from its first duck.)
  beforeStep(g, a) { return a.x.atts.some((o) => o.kind === 'duck' && o.round) ? false : null; },

  stepped(g, a) {
    const p = g.playerPos;
    for (const at of a.x.atts) {
      if (at.done || at.hidden) continue;
      if (at.kind === 'wave' && this._inWave(at, p)) {
        // A step just as a wave breaks, or just after, is a step into it.
        at.stepAt = now();
        if (at.stepAt - at.broke <= PK_WAVE_HIT[1] && at.carriedAt !== at.broke) { this._carried(g, a, at); return; }     // (10.0.22: once for each wave, and nothing else is walked into from where you stood)
      } else if (at.kind === 'duck' && !at.round && dist2(at.pos, p) <= PARK_ENTER) {
        g.stride = null;
        g._uaShot(PK_DING, g._uaAhead(), 1.0, { keep: true, ...S });     // (11.5.1: in front of you, as in the Water Park)
        at.round = { t: 0, nextAt: PK_DUCK_START, sent: 0, down: 0, ducks: [], reload: 0 };
      } else if (at.kind === 'coaster' && dist2(at.pos, p) <= PARK_ENTER) {
        // Aboard: up, the drop, the curves (subUpdate, subInput).
        g._uaQuiet(at, 'voice', 200);
        g._uaEnterSub({ mod: this, place: 'coaster', area: a, at, walks: false, turns: false, from: [...p], c: newRide(PARK_CURVES[0], PARK_CURVES[1]) });
        return;
      } else if (at.kind === 'dive' && dist2(at.pos, p) <= PARK_ENTER) {
        // Off the board: under the water, the token's ping, and your breath.
        // (11.5.0, Russell, 29 December 2026: "you're supposed to bounce on the diving board once you hit it and then jump") The board under
        // you first, and the splash PARK_HOP seconds later, as in the Water Park. Until then you were in the pool at once.
        g._uaShot(PK_BOARD, null, 1.0, { keep: true, ...S });
        const b = boundsOf(a, 3.0); let token = null;
        for (let i = 0; i < 60 && !token; i++) { const ang = uniform(0, Math.PI * 2); const d = uniform(PK_DIVE_TOKEN[0], PK_DIVE_TOKEN[1]); const q = [p[0] + Math.sin(ang) * d, p[1] - Math.cos(ang) * d]; if (q[0] >= b.x0 && q[0] <= b.x1 && q[1] >= b.y0 && q[1] <= b.y1) token = q; }
        g._uaEnterSub({ mod: this, place: 'dive', area: a, at, walks: false, turns: true, hop: PARK_HOP, breath: PK_BREATH, warned: false, token: token || [...a.centre], from: [...p], b });
        return;
      }
    }
  },

  // ---- aboard the roller coaster (9.1.28)
  _rideOn(g, sub) {
    const f = g._utForward(); const p = g.playerPos;
    // A place to your side (-1 left, 1 right), and, as you lean, on round to straight ahead.
    const where = (side, k) => {
      const ang = side * (1 - k) * Math.PI / 2; const s = Math.sin(ang); const c = Math.cos(ang);
      return [p[0] + (f[0] * c - f[1] * s) * PARK_CURVE_SIDE, p[1] + (f[1] * c + f[0] * s) * PARK_CURVE_SIDE];
    };
    return {
      drop() { g._uaShot(COASTER_DROP, null, 1.0, { keep: true, ...S }); },
      curve(side, i) { return g._uaShot(COASTER_CURVES[i % COASTER_CURVES.length], where(side, 0), 1.0, { keep: true, ...S }); },
      sweep(c, k) { if (c.voice && c.voice.busy) g._utFollow(c.voice, where(c.side, k), 1.0); },
      miss() { g._uaShot(PK_WHISTLE, null, 0.9, { keep: true, ...S }); },
      done: () => {
        const a = sub.area; const at = sub.at;
        g._uaQuiet(sub, 'chain', 100); g._uaQuiet(sub, 'run', 400);
        g.ut.area = a;
        g._uaLeaveSub();
        // Off the train, three steps from its station toward the middle of the park.
        const b = boundsOf(a, 1.5); const d = dist2(a.centre, at.pos) || 1;
        g.playerPos = [clamp(at.pos[0] + (a.centre[0] - at.pos[0]) / d * PARK_BACK, b.x0, b.x1), clamp(at.pos[1] + (a.centre[1] - at.pos[1]) / d * PARK_BACK, b.y0, b.y1)];
        g._utListenerMix();
        this._won(g, a, at);
      },
    };
  },

  // ---- under the water of the diving pool
  subUpdate(g, sub, dt) {
    if (sub.c) { rideTick(sub.c, dt, this._rideOn(g, sub)); return; }
    if (sub.hop > 0) {
      if (sub.hop - dt > 0) { sub.hop -= dt; return; }
      g._uaShot(PK_SPLASH, null, 1.0, { keep: true, ...S });     // (it rings in the hall, as the board does; then you are under)
      sub.hop = 0; sub.walks = true;
      g._utRefreshRooms(); g._utListenerMix();
    }
    sub.breath -= dt;
    if (sub.breath <= PK_BREATH_WARN && !sub.warned) { sub.warned = true; g.audio.play('health_low', { keep: true }); }
    if (sub.breath <= 0) this._surface(g, sub, false);
  },
  _surface(g, sub, won) {
    const a = sub.area; const at = sub.at;
    g._uaQuiet(sub, 'water', 300); g._uaQuiet(sub, 'ping', 100);
    g.playerPos = [...sub.from];
    g.ut.area = a;
    g._uaLeaveSub();
    g._uaShot(PK_SPLASH, null, 0.8, S);
    if (won) this._won(g, a, at); else this._whistle(g, a, at);
    if (won) { const b = boundsOf(a, 1.5); const d = dist2(a.centre, at.pos) || 1; g.playerPos = [clamp(at.pos[0] + (a.centre[0] - at.pos[0]) / d * PARK_BACK, b.x0, b.x1), clamp(at.pos[1] + (a.centre[1] - at.pos[1]) / d * PARK_BACK, b.y0, b.y1)]; g._utListenerMix(); }
  },
  subStep(g, sub, k) {
    if (sub.c || sub.hop > 0) return;
    const f = g._utForward(); const dir = k === 'up' ? f : [-f[0], -f[1]]; const b = sub.b;
    const open = (p) => p[0] >= b.x0 && p[0] <= b.x1 && p[1] >= b.y0 && p[1] <= b.y1 && dist2(p, sub.from) <= PK_POOL_R;
    const w = walkStep([...g.playerPos], dir, CELL, open, cellOf, posOf, 1, true);
    if (w.moved <= 0) { g.audio.play('boundary'); return; }
    g.playerPos = w.pos;
    const bank = had(g.audio, PK_STROKES);
    if (bank.length) g.audio.play(choice(bank), { volume: 0.6 });
    if (dist2(sub.token, g.playerPos) <= PK_TAKE) this._surface(g, sub, true);
  },
  subInput(g, sub, k) {
    if (k === 'enter') g._utReport();
    else if (sub.c) { if (k === 'left' || k === 'right') rideLean(sub.c, k === 'left' ? -1 : 1, this._rideOn(g, sub)); }
    else if (k === 'left' || k === 'right') g._utTurnQuick(k === 'right' ? 1 : -1);
    else if (k === 'space') g.audio.play('empty_click');
    else if (k === 'up' || k === 'down') this.subStep(g, sub, k);
  },

  // The duck stand's air rifle: free shots. Anywhere else in the park the attack fires nothing.
  attack(g, a) {
    const at = a.x.atts.find((o) => o.kind === 'duck' && o.round);
    if (!at) { g.audio.play('empty_click'); return true; }
    const r = at.round;
    if (r.reload > 0) return true;
    r.reload = PK_RELOAD;
    g.audio.play(g.audio.has(PK_RIFLE) ? PK_RIFLE : 'laser', S);
    const f = g._utForward(); let best = null;
    for (const d of r.ducks) {
      if (!d.pos) continue;
      const dx = d.pos[0] - g.playerPos[0]; const dy = d.pos[1] - g.playerPos[1]; const len = Math.hypot(dx, dy) || 1;
      const ahead = (dx * f[0] + dy * f[1]) / len; const side = Math.abs(dx * f[1] - dy * f[0]) / len;
      if (ahead > 0 && side < PK_DUCK_AIM && (!best || d.d < best.d)) best = d;
    }
    if (!best) return true;
    r.ducks.splice(r.ducks.indexOf(best), 1);
    r.down += 1;
    g._uaShot(PK_DUCK_DOWN, best.pos, 1.0, { keep: true, ...S });
    if (r.down >= PK_DUCKS) { at.round = null; this._won(g, a, at); }
    return true;
  },

  nearby(g, a) {
    const names = { bucket: 'the tipping bucket', wave: 'the wave pool', dive: 'the diving board', duck: 'the duck stand', coaster: 'the roller coaster' };
    return a.x.atts.filter((o) => !o.done && names[o.kind]).map((o) => ({ name: names[o.kind], pos: o.pos }));
  },
  // (9.1.48) Kept clear of when a new world sets you down: every attraction, the slide's pool, and a wave pool all the way across.
  dangers(g, a) {
    return a.x.atts.flatMap((o) => (o.kind === 'wave' && o.far ? [0, 0.25, 0.5, 0.75, 1].map((k) => [[o.pos[0] + (o.far[0] - o.pos[0]) * k, o.pos[1] + (o.far[1] - o.pos[1]) * k], 2.0]) : [[o.pos, 2.0]]));
  },
  stop(g, a) { for (const at of a.x.atts) at.round = null; },
};
