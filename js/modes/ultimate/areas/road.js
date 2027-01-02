// Ultimate Mode: a road area (web 9.0.0), Driving as an area.
//
// Russell's decisions (9 December 2026): find a parked car by its sound, get in, and
// drive one stretch of road with Driving's own controls, scoring on the cars you shoot;
// the road ends in another part of the world. Shooting cars uses Ultimate Mode's ammo;
// a crash costs health, as any hit. One drive of twenty to thirty seconds; few cars
// early in a run, more at its peak. A car shot and a finished drive pay once a world.
//
// (9.0.10, Russell, 10 December 2026: "It needs to feel like exactly the regular classic
// driving mode." The road here had been written again in a shorter form of its own, and it
// played differently: traffic came at you the moment you sat down, before you could move to
// dodge it; no warning was promised on a car coming at you and nothing kept a lane open;
// cars hunted your lane on a slower clock of their own; a crash had no moment of grace and a
// fast car could pass clean through you between two frames; cars faded up from silence.)
// Now the road is Driving's own road, rule for rule (js/modes/driving.js: _driveSpawn,
// updateDriveMode, _driveLevels, _driveEngine, driveChangeLane, _driveBrake, _driveCrash,
// driveShoot, _driveUpdateFeatures), written again here as this folder's rule has it (see
// common.js), with the same numbers; tests/web9010.mjs checks every number against
// driving.js. What stays Ultimate Mode's own, as Russell decided on 9 December: your ammo is
// the ammo you carry everywhere (so the road has no cartridges and no time credits: their
// slots are left empty, and the traffic is exactly as dense as Driving's); a crash costs
// health as any hit, not thirty seconds; one drive is one stretch of 20 to 30 seconds.
// He chose, the same day:
// - nothing on the road moves until you drive: the cars wait where they are until you first
//   accelerate, and Driving's three seconds of grace begin then;
// - no traffic passing along the area's edge while you walk: the parked car's idle alone;
// - how hard the road is follows the run: at its start, Driving's first seconds; at its peak
//   (ultimate.js _utClimb), Driving as it is three minutes into a run; and it climbs as you
//   drive, as Driving's does;
// - Driving's unannounced tunnels and overpasses, their echo coming and going.
// A Chaos world's road areas are these same areas.

import { RULES } from '../../../sound-rules.js';
import { PAY, REACH, rand, uniform, randint, choice, dist2, clamp, clearSpot, had } from './common.js';

// ------------------------------------------------------------------ Driving's numbers (driving.js)
export const ROAD_LANES = 3;
export const ROAD_MAX_SPEED = 52.0;             // metres a second
export const ROAD_ACCEL = 17.0;
export const ROAD_COAST = 7.0;
export const ROAD_BRAKE = 34.0;                 // each brake takes 0.35 of this off (Driving's _driveBrake)
export const ROAD_HORIZON = 200.0;
export const ROAD_MIN_SPAWN = 95.0;
export const ROAD_ONCOMING_HORIZON = 360.0;
export const ROAD_RAMP_KNEE = 3.0;
export const ROAD_RAMP_EARLY = 3.3;
export const ROAD_RAMP_LATE_SQ = 3.0;
export const ROAD_RAMP_LATE_LIN = 4.2;
export const ROAD_RAMP_PACE = 1.5;
export const ROAD_ENGINE_BANDS = 16;
export const ROAD_ENGINE_BLEND = 160;           // ms the old engine loop takes to fade out
export const ROAD_MIN_WARNING = 2.0;
export const ROAD_WALL_WINDOW = 55.0;
export const ROAD_MIN_FREE_LANES = 1;
export const ROAD_MIN_TRACK_TIME = 0.45;
export const ROAD_LANE_PAN = 0.75;
export const ROAD_MIN_LANE_SPEED = 1.0;
export const ROAD_SWERVE_PAN = 0.75;
export const ROAD_SWERVE_TIME = 0.4;
export const ROAD_SKID_SPEED = 0.7;
export const ROAD_GRACE = 3.0;                  // Driving's driveGrace: at the start and after a crash
export const ROAD_TUNNEL_VARIANTS = 6;
export const ROAD_TUNNEL_GAP = [1200.0, 2400.0];
export const ROAD_TUNNEL_LEN = [180.0, 420.0];
export const ROAD_OVERPASS_GAP = [450.0, 900.0];
export const ROAD_OVERPASS_TIME = 0.35;
export const ROAD_OVERPASS_LEVEL = 0.8;
export const ROAD_FEATURE_FADE = 0.5;
export const ROAD_FIRST_FEATURE = [300.0, 900.0];
export const ROAD_SKIDS = ['drv_skid_1', 'drv_skid_2', 'drv_skid_3'];

// ------------------------------------------------------------------ Ultimate Mode's own
export const ROAD_SECONDS = [12, 18];           // one drive, at a good pace ... (10.1.0, the smaller areas: [20, 30] until then)
export const ROAD_PACE = 40.0;                  // ... of this many metres a second: 480 to 720 metres of road
export const ROAD_RAGE_SECONDS = 120;           // (11.2.0) and by the end of a World Survival run, five minutes in
export const ROAD_PEAK_SECONDS = 180;           // (9.0.10) the run's peak drives as Driving does three minutes in
export const ROAD_IDLE = 'engine_0';
export const ROAD_IDLE_RANGE = 60.0;
export const ROAD_IDLE_FLOOR = 0.2;
export const ROAD_ECHO = 900001;                // the tunnel's echo, kept as an area of its own while you drive

// Python's round(), as Driving has it: halves go to the even number.
function roundHalfEven(x) {
  const r = Math.round(x);
  return (Math.abs(x % 1) === 0.5 && r % 2 !== 0) ? r - 1 : r;
}

// Driving's ramp, from seconds driven (_driveRamp).
export function roadRamp(seconds) {
  const mins = seconds / 60.0 * ROAD_RAMP_PACE;
  if (mins <= ROAD_RAMP_KNEE) return mins * ROAD_RAMP_EARLY;
  const over = mins - ROAD_RAMP_KNEE;
  return ROAD_RAMP_KNEE * ROAD_RAMP_EARLY + over * over * ROAD_RAMP_LATE_SQ + over * ROAD_RAMP_LATE_LIN;
}

// How far out an oncoming car becomes audible (_driveReach).
const reachOf = (closing) => Math.max(ROAD_ONCOMING_HORIZON, (Math.abs(closing) + ROAD_MAX_SPEED) * ROAD_MIN_WARNING);

// A car on the road (Driving's RoadThing, cars only). `pos` is along the road, as your `dist` is.
function roadCar(n, lane, pos, { speed = 0, track = 1.0, oncoming = false } = {}) {
  const trackScale = Math.max(0.12, track);
  return { n, lane, pos, speed, oncoming, trackScale, trackTimer: Math.max(ROAD_MIN_TRACK_TIME, uniform(1.2, 2.2) * trackScale), voice: null };
}

export default {
  kind: 'road',

  // (9.0.4) Its main goal done: the compass and the report no longer lead you here this world.
  finished(g, a) { return g.ut.paid.has(`road:${a.id}:drive`); },

  setup(g, a) {
    a.ambience = null;      // no air of its own: only the parked car, idling (9.0.10: no passing traffic)
    a.room = null;
    const x = a.x;
    x.car = { pos: clearSpot(a, [], 0, 12.0), voice: null };
    x.driven = false;
  },

  sounds(g, a) {
    const u = g.ut; const x = a.x;
    const driving = !!(u.sub && u.sub.mod === this && u.sub.area === a);
    g._uaLoop(x.car, 'voice', ROAD_IDLE, x.car.pos, driving ? 0 : g._utReach(a, x.car.pos, ROAD_IDLE_RANGE, ROAD_IDLE_FLOOR) * 0.8);
    if (driving) this._subSounds(g, u.sub);
  },

  stepped(g, a) {
    const x = a.x;
    if (dist2(x.car.pos, g.playerPos) >= REACH) return;
    // Into the car: the road ahead, one stretch of it, its traffic waiting until you drive.
    const sub = {
      mod: this, place: 'drive', drive: true, area: a, walks: false, turns: false,
      lane: Math.floor(ROAD_LANES / 2), speed: 0, dist: 0, len: uniform(ROAD_SECONDS[0], ROAD_SECONDS[1]) * ROAD_PACE,
      things: [], spawnAt: 40.0, n: 0, kills: 0, elapsed: 0, grace: ROAD_GRACE, started: false,
      throttle: false, swerve: 0, band: -1, engine: null, pays: !x.driven,
      feature: null, env: 0, target: 0, nextFeature: uniform(...ROAD_FIRST_FEATURE), nextKind: 'overpass', echo: null,
    };
    this._pickTunnel(g, sub);
    g._uaEnterSub(sub);
    x.driven = true;
    this._populate(g, sub);
  },

  attack() { return true; },     // (11.9.0: the laser has no use here, and makes no click: see ../../abyss.js)

  // ---------------------------------------------------------------- the drive
  subInput(g, sub, k) {
    if (k === 'accel_on') { sub.throttle = true; sub.started = true; }
    else if (k === 'accel_off') sub.throttle = false;
    else if (k === 'enter') g._utReport();
    else if (k === 'space') this.subAttack(g, sub);
    else if (k === 'left' || k === 'right') this._lane(g, sub, k === 'right' ? 1 : -1);
    else if (k === 'down') {
      // Driving's brake: a discrete action.
      if (sub.speed > 1.0) this._shot(g, sub, 'brake');
      sub.speed = Math.max(0, sub.speed - ROAD_BRAKE * 0.35);
    }
  },

  // Driving's driveChangeLane.
  _lane(g, sub, delta) {
    const to = sub.lane + delta;
    if (to < 0 || to >= ROAD_LANES || sub.speed < ROAD_MIN_LANE_SPEED) { g.audio.play('boundary'); return; }
    sub.lane = to;
    // Your own engine swings toward the lane you moved into and settles back.
    sub.swerve = delta < 0 ? -ROAD_SWERVE_PAN : ROAD_SWERVE_PAN;
    // At high speed the tyres skid as well, from that side, louder the faster.
    const frac = sub.speed / ROAD_MAX_SPEED;
    if (frac >= ROAD_SKID_SPEED) {
      const vol = 0.6 + 0.4 * Math.min(1.0, (frac - ROAD_SKID_SPEED) / (1.0 - ROAD_SKID_SPEED));
      const skids = had(g.audio, ROAD_SKIDS);
      const v = this._shot(g, sub, choice(skids.length ? skids : ['drv_skid_1']));
      if (v) { if (delta < 0) v.setVolume(vol, vol * 0.3); else v.setVolume(vol * 0.3, vol); }
    }
  },

  // Driving's driveShoot, with Ultimate Mode's ammo and pay.
  subAttack(g, sub) {
    const u = g.ut;
    if (u.ammo <= 0) { g.audio.play('empty_click'); return; }
    u.ammo -= 1;
    this._shot(g, sub, 'laser');
    if (u.ammo <= 5 && u.ammo >= 1 && g.audio.has(`ut_low_ammo_${u.ammo}`)) g.audio.play(`ut_low_ammo_${u.ammo}`);
    // The nearest car running your way, in your lane, near enough to hear. Oncoming cars cannot be shot.
    let best = null;
    for (const t of sub.things) {
      if (t.oncoming || t.lane !== sub.lane) continue;
      const gap = t.pos - sub.dist;
      if (gap < 0 || gap > ROAD_HORIZON) continue;
      if (!best || gap < best.pos - sub.dist) best = t;
    }
    if (!best) return;
    g._uaQuiet(best, 'voice', 0);
    sub.things.splice(sub.things.indexOf(best), 1);
    this._shot(g, sub, 'explosion');
    sub.kills += 1;
    u.kills += 1;
    if (sub.pays) g._uaPay(`road:${sub.area.id}:car:${best.n}`, PAY.roadCar);
  },

  // How hard the road is: Driving's ramp, at the run's place on its climb plus the seconds of this drive.
  _ramp(g, sub) { return roadRamp(g._uaClimb() * ROAD_PEAK_SECONDS + g._uaRage() * ROAD_RAGE_SECONDS + sub.elapsed); },

  // Driving's _driveFreeLane: a lane for an oncoming car that still leaves you somewhere to go.
  _freeLane(sub, where) {
    const taken = new Set();
    for (const t of sub.things) if (t.oncoming && Math.abs(t.pos - where) < ROAD_WALL_WINDOW) taken.add(t.lane);
    const free = [...Array(ROAD_LANES).keys()].filter((i) => !taken.has(i));
    if (free.length <= ROAD_MIN_FREE_LANES) return null;
    return choice(free);
  },

  // Driving's _driveSpawn, cars only.
  _spawn(g, sub) {
    const roll = rand();
    let lane = randint(0, ROAD_LANES - 1);
    const at = sub.dist + uniform(ROAD_MIN_SPAWN, ROAD_HORIZON);
    if (roll >= 0.645) return;     // Driving's cartridge and credit slots: left empty here, so the traffic is as dense
    const ramp = this._ramp(g, sub);
    const heat = sub.kills + ramp * 6.0;
    if (rand() < Math.min(0.52, 0.33 + ramp * 0.02)) {
      // Coming the other way: no ceiling on its speed, it never changes lane, spawned beyond hearing.
      const closing = uniform(12.0, 26.0) + ramp * 3.2;
      const where = sub.dist + reachOf(closing) * uniform(1.02, 1.3);
      lane = this._freeLane(sub, where);
      if (lane === null) return;
      sub.things.push(roadCar(sub.n++, lane, where, { speed: -closing, oncoming: true }));
    } else {
      // Running your way: below your top speed, so it can always be caught. It hunts your lane.
      const lo = Math.min(26.0, 9.0 + heat * 0.45);
      const hi = Math.min(36.0, 20.0 + heat * 0.55);
      sub.things.push(roadCar(sub.n++, lane, at, { speed: uniform(lo, hi), track: Math.max(0.18, 1.0 - heat * 0.022) }));
    }
  },

  // Keep the road populated, spacing tightening as the ramp climbs (updateDriveMode).
  _populate(g, sub) {
    while (sub.dist + ROAD_HORIZON > sub.spawnAt) {
      this._spawn(g, sub);
      const r = this._ramp(g, sub);
      sub.spawnAt += uniform(Math.max(30.0, 70.0 - r * 1.1), Math.max(55.0, 130.0 - r * 2.0));
    }
  },

  subUpdate(g, sub, dt) {
    // Until you first drive, nothing on the road moves.
    if (!sub.started) return;
    // ---- the car ----
    sub.speed = sub.throttle ? Math.min(ROAD_MAX_SPEED, sub.speed + ROAD_ACCEL * dt) : Math.max(0, sub.speed - ROAD_COAST * dt);
    const prevDist = sub.dist;
    sub.dist += sub.speed * dt;
    sub.elapsed += dt;
    if (sub.grace > 0) sub.grace -= dt;
    if (sub.swerve) {
      const step = ROAD_SWERVE_PAN * dt / ROAD_SWERVE_TIME;
      sub.swerve = Math.abs(sub.swerve) <= step ? 0 : sub.swerve - Math.sign(sub.swerve) * step;
    }
    this._features(g, sub, dt);
    this._populate(g, sub);
    // ---- everything on it ----
    for (const t of [...sub.things]) {
      // Contact is judged across the whole frame, so a fast head-on car can never step clean over you.
      const prevGap = t.pos - prevDist;
      if (t.speed) t.pos += t.speed * dt;
      const gap = t.pos - sub.dist;
      const loGap = Math.min(prevGap, gap);
      const hiGap = Math.max(prevGap, gap);
      if (t.lane === sub.lane && sub.grace <= 0 && loGap < 4.0 && hiGap > -4.0) { this._crash(g, sub); return; }
      // Behind and gone (only once it was already behind you at the start of the frame).
      if (gap < -18.0 && prevGap < -5.0) { g._uaQuiet(t, 'voice', 100); sub.things.splice(sub.things.indexOf(t), 1); continue; }
      // Pulled away ahead of you and gone over the horizon.
      if (!t.oncoming && gap > ROAD_HORIZON * 1.5) { g._uaQuiet(t, 'voice', 100); sub.things.splice(sub.things.indexOf(t), 1); continue; }
      // Only traffic running your way hunts your lane, and only once close enough to have noticed.
      if (!t.oncoming && gap > 0 && gap < 130.0 && sub.grace <= 0) {
        t.trackTimer -= dt;
        if (t.trackTimer <= 0) {
          if (t.lane < sub.lane) t.lane += 1;
          else if (t.lane > sub.lane) t.lane -= 1;
          t.trackTimer = Math.max(ROAD_MIN_TRACK_TIME, uniform(1.2, 2.2) * t.trackScale);
        }
      }
    }
    if (sub.dist >= sub.len) this._finish(g, sub);
  },

  // Driving's _driveCrash: stopped dead, the pile-up you sit in cleared, three seconds before
  // traffic can touch you again; here it costs health, as any hit, in place of thirty seconds.
  _crash(g, sub) {
    for (const t of [...sub.things]) {
      if (Math.abs(t.pos - sub.dist) < 30.0) { g._uaQuiet(t, 'voice', 0); sub.things.splice(sub.things.indexOf(t), 1); }
    }
    this._shot(g, sub, 'crash', { keep: true });
    this._shot(g, sub, 'brake');
    sub.speed = 0;
    sub.band = -1;
    sub.grace = ROAD_GRACE;
    g._uaHurt('crash');
  },

  // Tunnels and overpasses (_driveUpdateFeatures). Nothing is said about them: the echo comes and goes.
  _features(g, sub, dt) {
    const d = sub.dist;
    const f = sub.feature;
    if (!f) {
      if (d >= sub.nextFeature) {
        sub.feature = sub.nextKind === 'tunnel' ? { kind: 'tunnel', end: d + uniform(...ROAD_TUNNEL_LEN) } : { kind: 'overpass', until: ROAD_OVERPASS_TIME };
        sub.target = sub.nextKind === 'tunnel' ? 1.0 : ROAD_OVERPASS_LEVEL;
      }
    } else {
      let done = false;
      if (f.kind === 'tunnel') done = d >= f.end;
      else { if (sub.env >= ROAD_OVERPASS_LEVEL - 1e-6) f.until -= dt; done = f.until <= 0; }
      if (done) {
        sub.feature = null;
        sub.target = 0.0;
        sub.nextKind = rand() < 0.3 ? 'tunnel' : 'overpass';
        sub.nextFeature = d + uniform(...(sub.nextKind === 'tunnel' ? ROAD_TUNNEL_GAP : ROAD_OVERPASS_GAP));
        if (sub.nextKind === 'tunnel') this._pickTunnel(g, sub);
      }
    }
    const step = dt / ROAD_FEATURE_FADE;
    if (sub.env < sub.target) sub.env = Math.min(sub.target, sub.env + step);
    else if (sub.env > sub.target) sub.env = Math.max(sub.target, sub.env - step);
  },

  // The next tunnel's own slight variation of the tunnel echo, loaded now so it is ready in time.
  _pickTunnel(g, sub) {
    const key = `tunnel/tunnel_${randint(0, ROAD_TUNNEL_VARIANTS - 1)}`;
    sub.echoNext = key;
    const a = g.audio;
    if (a.irEntries && (a.irEntries.get(key) || []).length && a._irBuffer) a._irBuffer(key, 0).catch(() => {});
  },

  // The echo of the road where you are, at its level now: { area: level }, for a sound that rings in a tunnel.
  _echoMix(sub, name) {
    if (!(sub.env > 0.001)) return null;
    const rooms = RULES.ROOMS[name] || [];
    return rooms.includes('tunnel') ? { [ROAD_ECHO]: sub.env } : null;
  },

  // A one-shot of the road, ringing in a tunnel as Driving's do.
  _shot(g, sub, name, opts = {}) {
    if (!g.audio.has(name)) return null;
    const v = g._utPlay(name, null, opts);     // (10.0.22: one of the world's sounds, so it ends with its world)
    const mix = v && this._echoMix(sub, name);
    if (mix) v.setAreaMix(mix);
    return v;
  },

  // A loop of the road with no place of its own: left and right levels, and the tunnel's echo.
  _flat(g, sub, o, k, name, left, right, fadeMs = 150) {
    const u = g.ut;
    let v = o[k];
    if (v && (!v.busy || v.name !== name)) { v.fadeout(ROAD_ENGINE_BLEND); u.voices.delete(v); v = o[k] = null; }
    if (!v && name && g.audio.has(name)) v = o[k] = g._utPlay(name, null, { loops: -1, volume: 0.0, fadeMs });
    if (v) {
      v.setVolume(left, right);
      const mix = this._echoMix(sub, name);
      if (mix || v.areaMix) v.setAreaMix(mix || {});
    }
    return v;
  },

  // Stereo position and loudness for something `gap` metres ahead in `lane` (_driveLevels).
  _levels(sub, lane, gap, ref = ROAD_HORIZON) {
    const pan = clamp((lane - sub.lane) * ROAD_LANE_PAN, -1, 1);
    const near = Math.max(0, 1 - Math.max(0, gap) / ref);
    const vol = 0.42 + 0.58 * near;
    return [vol * (1 - Math.max(0, pan)), vol * (1 - Math.max(0, -pan))];
  },

  // The road ends in another part of the world.
  _finish(g, sub) {
    for (const t of sub.things) g._uaQuiet(t, 'voice', 150);
    g._uaQuiet(sub, 'engine', 300);
    this._shot(g, sub, 'brake');
    if (sub.pays) g._uaPay(`road:${sub.area.id}:drive`, PAY.drive);
    g._uaSetDown(sub.area, { onward: true, cameFrom: sub.area.x.cameFrom });     // (9.0.1) on, never back
  },

  _subSounds(g, sub) {
    // The tunnel's echo, kept ready while you drive (its variation once loaded, else the plain tunnel).
    const a = g.audio;
    if (sub.feature && sub.feature.kind === 'tunnel' && !sub.echo) sub.echo = sub.echoNext;
    if (!sub.feature && sub.env <= 0.001) sub.echo = null;
    const key = sub.echo || sub.echoNext;
    const room = a.irBuffers && a.irBuffers.has(key + '#0') ? key : 'tunnel';
    const bus = a.areaBuses && a.areaBuses.get(ROAD_ECHO);
    if (a.setAreaRooms && (!bus || bus.room !== room)) a.setAreaRooms([{ id: ROAD_ECHO, room, stretch: 1 }]);
    // Your engine (_driveEngine): one loop for each step of speed, changing step only once the speed is
    // clearly into the next one, leaning toward the lane you moved into.
    const frac = sub.speed / ROAD_MAX_SPEED;
    const last = ROAD_ENGINE_BANDS - 1;
    const pos = frac * last;
    if (sub.band < 0 || pos > sub.band + 0.75 || pos < sub.band - 0.75) sub.band = Math.max(0, Math.min(last, roundHalfEven(pos)));
    const vol = 0.44 + 0.26 * frac;
    const pan = sub.swerve || 0;
    this._flat(g, sub, sub, 'engine', `engine_${sub.band}`, vol * (1 - Math.max(0, pan)), vol * (1 - Math.max(0, -pan)), 0);
    // The cars: heard once within reach (an oncoming car from further out, the faster it closes);
    // a car running your way that pulls away out of hearing falls silent until back within reach.
    for (const t of sub.things) {
      const gap = t.pos - sub.dist;
      const reach = t.oncoming ? reachOf(t.speed) : ROAD_HORIZON;
      if (!t.oncoming && gap > ROAD_HORIZON) { g._uaQuiet(t, 'voice', 0); continue; }
      if (!t.voice && gap >= reach) continue;
      const [left, right] = this._levels(sub, t.lane, gap, reach);
      this._flat(g, sub, t, 'voice', t.oncoming ? 'enemy_car_oncoming' : 'enemy_car', left, right, 0);
    }
  },

  nearby(g, a) { return [{ name: 'the car', pos: a.x.car.pos }]; },
};
