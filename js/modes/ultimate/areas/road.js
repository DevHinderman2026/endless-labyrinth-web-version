// Ultimate Mode: a road area (web 9.0.0), Driving as an area.
//
// Russell's decisions (9 December 2026): find a parked car by its sound, get in, and
// drive one stretch of road with Driving's own controls, scoring on the cars you shoot;
// the road ends in another part of the world. Shooting cars uses Ultimate Mode's ammo;
// a crash costs health, as any hit. One drive of twenty to thirty seconds; few cars
// early in a run, more at its peak. A car shot and a finished drive pay once a world.
//
// As in Driving (js/modes/driving.js, whose sounds these are): three lanes; slide a
// finger up and hold to accelerate (the up arrow), swipe down to brake, swipe left or
// right to change lanes, two fingers or the spacebar to shoot. Your engine is your
// speedometer. Traffic running your way is slower than you and hunts your lane: shoot
// it. A car coming at you cannot be shot in time: change lanes. In the road area itself
// you walk as anywhere: its only sounds are the parked car's engine, idling where it
// stands, and the traffic passing along its edge. The laser has no use on foot there.

import { PAY, REACH, uniform, randint, choice, dist2, lerp, clamp, clearSpot, boundsOf, had } from './common.js';

export const ROAD_LANES = 3;
export const ROAD_MAX_SPEED = 52.0;             // metres a second
export const ROAD_ACCEL = 17.0;
export const ROAD_COAST = 7.0;
export const ROAD_BRAKE = 11.9;                 // each brake takes this off (Driving's: 34 times 0.35)
export const ROAD_SECONDS = [20, 30];           // one drive, at a good pace ...
export const ROAD_PACE = 40.0;                  // ... of this many metres a second: 800 to 1200 metres of road
export const ROAD_HORIZON = 200.0;
export const ROAD_ONCOMING_HORIZON = 360.0;
export const ROAD_GAP = [260.0, 120.0];         // metres between cars: early in a run, and at its peak
export const ROAD_ONCOMING = [0.3, 0.5];        // the share of them coming at you: early, and at the peak
export const ROAD_CAR_SPEED = [14.0, 26.0];     // traffic your way (slower than you)
export const ROAD_ONCOMING_SPEED = [20.0, 34.0];
export const ROAD_TRACK_EVERY = 2.5;            // seconds between a car's moves toward your lane
export const ROAD_CRASH = 4.0;                  // metres: this close in your lane is a crash
export const ROAD_SHOT = 140.0;                 // metres: how far ahead a shot reaches
export const ROAD_LANE_PAN = 0.75;
export const ROAD_SWERVE = 0.4;                 // seconds your engine leans toward the lane you moved into
export const ROAD_SKID_FROM = 0.7;              // of top speed
export const ROAD_ENGINE_BANDS = 16;
export const ROAD_SKIDS = ['drv_skid_1', 'drv_skid_2', 'drv_skid_3'];
export const ROAD_IDLE = 'engine_0';
export const ROAD_IDLE_RANGE = 60.0;
export const ROAD_IDLE_FLOOR = 0.2;
export const ROAD_PASS_EVERY = [5.0, 9.0];      // the traffic passing along the area's edge
export const ROAD_PASS_SECONDS = 3.5;

export default {
  kind: 'road',

  // (9.0.4) Its main goal done: the compass and the report no longer lead you here this world.
  finished(g, a) { return g.ut.paid.has(`road:${a.id}:drive`); },

  setup(g, a) {
    a.ambience = null;      // no air of its own: the parked car, and the traffic passing
    a.room = null;
    const x = a.x;
    x.car = { pos: clearSpot(a, [], 0, 12.0), voice: null };
    x.pass = { in: uniform(2.0, 5.0), t: 0, on: false, voice: null, from: null, to: null };
    x.driven = false;
  },

  update(g, a, dt) {
    // A car passes along the far edge of the area, now and then.
    const p = a.x.pass;
    if (!p.on) {
      p.in -= dt;
      if (p.in > 0) return;
      const b = boundsOf(a, 1.5); const side = randint(0, 3); const flip = Math.random() < 0.5;
      const ends = side === 0 ? [[b.x0, b.y0], [b.x1, b.y0]] : side === 1 ? [[b.x1, b.y0], [b.x1, b.y1]] : side === 2 ? [[b.x0, b.y1], [b.x1, b.y1]] : [[b.x0, b.y0], [b.x0, b.y1]];
      [p.from, p.to] = flip ? [ends[1], ends[0]] : ends;
      p.on = true; p.t = 0;
    } else {
      p.t += dt;
      if (p.t >= ROAD_PASS_SECONDS) { p.on = false; p.in = uniform(ROAD_PASS_EVERY[0], ROAD_PASS_EVERY[1]); }
    }
  },

  sounds(g, a) {
    const u = g.ut; const x = a.x; const p = x.pass;
    const driving = !!(u.sub && u.sub.mod === this && u.sub.area === a);
    g._uaLoop(x.car, 'voice', ROAD_IDLE, x.car.pos, driving ? 0 : g._utReach(a, x.car.pos, ROAD_IDLE_RANGE, ROAD_IDLE_FLOOR) * 0.8);
    const k = p.on ? p.t / ROAD_PASS_SECONDS : 0;
    const at = p.on ? [lerp(p.from[0], p.to[0], k), lerp(p.from[1], p.to[1], k)] : (p.to || a.centre);
    g._uaLoop(p, 'voice', 'enemy_car_oncoming', at, p.on ? g._utReach(a, at, 90, 0.1) * 0.6 * Math.sin(Math.PI * k) : 0);
    if (driving) this._subSounds(g, u.sub);
  },

  stepped(g, a) {
    const x = a.x;
    if (dist2(x.car.pos, g.playerPos) >= REACH) return;
    // Into the car: the road ahead, one stretch of it.
    g._uaEnterSub({
      mod: this, place: 'drive', drive: true, area: a, walks: false, turns: false,
      speed: 0, lane: 1, dist: 0, len: uniform(ROAD_SECONDS[0], ROAD_SECONDS[1]) * ROAD_PACE, things: [], spawned: 120, n: 0,
      throttle: false, lean: 0, leanT: 0, engine: null, pays: !x.driven,
    });
    x.driven = true;
  },

  attack(g) { g.audio.play('empty_click'); return true; },

  // ---------------------------------------------------------------- the drive
  subInput(g, sub, k) {
    if (k === 'accel_on') sub.throttle = true;
    else if (k === 'accel_off') sub.throttle = false;
    else if (k === 'enter') g._utReport();
    else if (k === 'space') this.subAttack(g, sub);
    else if (k === 'left' || k === 'right') this._lane(g, sub, k === 'right' ? 1 : -1);
    else if (k === 'down') { if (sub.speed > 1.0) g.audio.play('brake'); sub.speed = Math.max(0, sub.speed - ROAD_BRAKE); }
  },

  _lane(g, sub, delta) {
    const to = sub.lane + delta;
    if (to < 0 || to >= ROAD_LANES || sub.speed < 1.0) { g.audio.play('boundary'); return; }
    sub.lane = to;
    sub.lean = delta * ROAD_LANE_PAN; sub.leanT = ROAD_SWERVE;
    if (sub.speed >= ROAD_SKID_FROM * ROAD_MAX_SPEED) {
      const skids = had(g.audio, ROAD_SKIDS);
      const v = skids.length ? g.audio.play(choice(skids)) : null;
      if (v) { if (delta < 0) v.setVolume(0.7, 0.2); else v.setVolume(0.2, 0.7); }
    }
  },

  subAttack(g, sub) {
    const u = g.ut;
    if (u.ammo <= 0) { g.audio.play('empty_click'); return; }
    u.ammo -= 1;
    g.audio.play('laser');
    if (u.ammo <= 5 && u.ammo >= 1 && g.audio.has(`ut_low_ammo_${u.ammo}`)) g.audio.play(`ut_low_ammo_${u.ammo}`);
    // The nearest car running your way, in your lane, ahead.
    let best = null;
    for (const t of sub.things) { const gap = t.pos - sub.dist; if (!t.oncoming && t.lane === sub.lane && gap > 0 && gap <= ROAD_SHOT && (!best || gap < best.pos - sub.dist)) best = t; }
    if (!best) return;
    g._uaQuiet(best, 'voice', 60);
    sub.things.splice(sub.things.indexOf(best), 1);
    g.audio.play('explosion');
    u.kills += 1;
    if (sub.pays) g._uaPay(`road:${sub.area.id}:car:${best.n}`, PAY.roadCar);
  },

  subUpdate(g, sub, dt) {
    const u = g.ut;
    sub.speed = sub.throttle ? Math.min(ROAD_MAX_SPEED, sub.speed + ROAD_ACCEL * dt) : Math.max(0, sub.speed - ROAD_COAST * dt);
    sub.dist += sub.speed * dt;
    if (sub.leanT > 0) { sub.leanT -= dt; if (sub.leanT <= 0) sub.lean = 0; }
    // The road ahead: cars your way, and cars coming at you, never two abreast.
    const climb = g._uaClimb();
    while (sub.spawned < sub.dist + ROAD_ONCOMING_HORIZON && sub.spawned < sub.len - 60) {
      const oncoming = Math.random() < lerp(ROAD_ONCOMING[0], ROAD_ONCOMING[1], climb);
      sub.things.push({ n: sub.n++, oncoming, lane: randint(0, ROAD_LANES - 1), pos: sub.spawned, speed: oncoming ? -uniform(ROAD_ONCOMING_SPEED[0], ROAD_ONCOMING_SPEED[1]) : uniform(ROAD_CAR_SPEED[0], ROAD_CAR_SPEED[1]), track: ROAD_TRACK_EVERY, voice: null });
      sub.spawned += lerp(ROAD_GAP[0], ROAD_GAP[1], climb) * uniform(0.7, 1.3);
    }
    for (const t of [...sub.things]) {
      t.pos += t.speed * dt;
      const gap = t.pos - sub.dist;
      if (!t.oncoming && gap > 0 && gap < ROAD_HORIZON) { t.track -= dt; if (t.track <= 0) { t.track = ROAD_TRACK_EVERY; if (t.lane !== sub.lane) t.lane += Math.sign(sub.lane - t.lane); } }
      if (Math.abs(gap) < ROAD_CRASH && t.lane === sub.lane) {
        // A crash: brought to a dead stop, and it costs health as any hit.
        g._uaQuiet(t, 'voice', 60);
        sub.things.splice(sub.things.indexOf(t), 1);
        g.audio.play('crash', { keep: true });
        sub.speed = 0; sub.throttle = false;
        if (!g._uaHurt('crash', { say: true })) return;
      } else if (gap < -40) { g._uaQuiet(t, 'voice', 100); sub.things.splice(sub.things.indexOf(t), 1); }
    }
    if (sub.dist >= sub.len) this._finish(g, sub);
  },

  // The road ends in another part of the world.
  _finish(g, sub) {
    for (const t of sub.things) g._uaQuiet(t, 'voice', 150);
    g._uaQuiet(sub, 'engine', 300);
    g.audio.play('brake');
    if (sub.pays) g._uaPay(`road:${sub.area.id}:drive`, PAY.drive);
    g._uaSetDown(sub.area, { onward: true, cameFrom: sub.area.x.cameFrom });     // (9.0.1) on, never back
  },

  _subSounds(g, sub) {
    // Your engine: one loop for each step of speed, leaning toward the lane you moved into.
    const band = Math.max(0, Math.min(ROAD_ENGINE_BANDS - 1, Math.floor(sub.speed / ROAD_MAX_SPEED * ROAD_ENGINE_BANDS)));
    const vol = 0.55 + 0.25 * sub.speed / ROAD_MAX_SPEED;
    g._uaLoopFlat(sub, 'engine', `engine_${band}`, vol * (1 - Math.max(0, sub.lean)), vol * (1 - Math.max(0, -sub.lean)));
    for (const t of sub.things) {
      const gap = t.pos - sub.dist; const far = t.oncoming ? ROAD_ONCOMING_HORIZON : ROAD_HORIZON;
      if (gap > far || gap < -40) { g._uaQuiet(t, 'voice', 100); continue; }
      const near = gap >= 0 ? 1 - gap / far : Math.max(0, 1 + gap / 40) * 0.6;
      const pan = clamp((t.lane - sub.lane) * ROAD_LANE_PAN, -1, 1);
      g._uaLoopFlat(t, 'voice', t.oncoming ? 'enemy_car_oncoming' : 'enemy_car', near * (1 - Math.max(0, pan)), near * (1 - Math.max(0, -pan)));
    }
  },

  nearby(g, a) { return [{ name: 'the car', pos: a.x.car.pos }]; },
};
