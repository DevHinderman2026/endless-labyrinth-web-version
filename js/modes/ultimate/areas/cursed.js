// Ultimate Mode: a cursed park (web 9.0.0), The Cursed Park's rides as an area. No wizard:
// he is the final round.
//
// Russell's decisions (9 December 2026): a silent area where the rides hunt you. Shots
// become lightning there, but use Ultimate Mode's one ammo supply. One hit destroys a
// ride; a destroyed ride comes back later, as chasers do. A ride's hit costs health, as
// any hit. One ride hunts at once early in a run, five at its peak. Rides keep paying,
// as enemies do, and count toward a world done well.
//
// As in The Cursed Park (js/modes/cursedpark.js, whose sounds these are), a sleeping
// ride makes no sound at all: you hear only what is hunting you, and each hunts in its
// own way:
//   the water slide     its staircase beacon closes in, then it rushes at you down its chute: sidestep it, or shoot it first.
//   the tipping bucket  drifts toward you as it fills, louder as it fills; then stops, its bell counts three,
//                       and it dumps: be clear of it by then.
//   the wave pool       rolls toward you, its water always heard, keeping a little distance, and sends waves at you: you
//                       hear each rise before it breaks; stand still as it breaks. (10.2.0: until then it stood where it
//                       woke, silent but for a wave every seven seconds, so there was nothing to find it by.)
//   the ducks           a duck flies straight at you, quacking; shoot it first.
//   the diving pool     cannot move, so its water spreads toward you, its lapping edge drawing closer; shoot
//                       its middle, where the board bounces, before the water reaches you.
//   the roller coaster  (9.1.28) circles you, its chain climbing; the clacking stops; a second later it rushes through the
//                       spot where you stood and out the other side: two steps aside, or shoot it first.
// They hunt only while you are in the park: leave it, and they sleep again. A cursed
// park is always walled with doorways, and never stands beside an abyss.
//
// (9.0.1, Russell, 10 December 2026) It has The Cursed Park's echo: the same hall, and
// every sound of a ride, the lightning and its thunder sent into it as much as there.

import { PAY, STEP, uniform, choice, shuffle, dist2, lerp, clamp, byClimb, boundsOf, had } from './common.js';
import { AB_THUNDERS } from './creatures.js';
import { COASTER_CHAIN, COASTER_CURVES, straightRun } from '../../coaster.js';

export const CP_CRACKLE = 'cp_crackle';
export const CP_KINDS = ['slide', 'bucket', 'wave', 'duck', 'dive', 'coaster'];
export const CP_STAIRS = 'stairs_beacon';
export const CP_RUSH = 'ut_slide';
export const CP_FILL = 'wp_bucket_fill';
export const CP_DUMP = 'wp_bucket_dump';
export const CP_BELL = 'evt_bell_real_6';
export const CP_WAVE = 'wp_wave';
export const CP_QUACK = 'evt_duck';
export const CP_BOARD = 'wp_board';
// (9.1.3, Russell, 11 December 2026) "The water lapping is not playing": here the pool's edge was a looped
// recording of waves breaking, not The Cursed Park's lapping. Now it laps as there (cursedpark.js _cpPool):
// a water step every DIVE_LAP_EVERY seconds from the point of its edge nearest you. The loop is gone.
export const CP_LAPS = ['ut_water_step_1', 'ut_water_step_2', 'ut_water_step_3', 'ut_water_step_4'];   // park.js PK_WADE
export const CURSED_AT_ONCE = [1, 3];           // rides hunting at once: early in a run, and at its peak (10.1.0, the smaller areas: [1, 5] until then)
export const CURSED_SPEED = [3.0, 4.75];        // units a second (a walk is about six)
export const CURSED_RAGE = 2.5;                 // (11.2.0) and this much more by the end of a World Survival run
export const CURSED_WAKE_FROM = 24.0;           // a ride wakes at least this far from you (10.1.0, the smaller areas: 40.0 until then)
export const CURSED_RESPAWN = [4, 8];          // seconds after one is destroyed before another wakes (10.1.0, the smaller areas: [8, 15] until then)
export const CURSED_AIM = 0.77;                 // a shot takes what is within about fifty degrees of straight ahead
export const CURSED_RANGE = 80.0;               // how far a ride is heard
// (9.1.15, Russell, 16 December 2026: shooting the diving pool from far off missed, "that same bug that we
// found a long time ago" in The Cursed Park, fixed there in 8.4.1.) A shot took nothing beyond CURSED_RANGE,
// and the diving pool cannot move, so from the far side of the park it was out of reach. Now a shot reaches
// any distance in the park, as in The Cursed Park (cursedpark.js CP_RANGE).
export const CURSED_SHOT_RANGE = 200.0;
export const CURSED_TOUCH = 1.6;
export const SLIDE_RUSH_FROM = 15.0;
export const SLIDE_RUSH_SPEED = 15.0;
export const SLIDE_RUSH_SECONDS = 3.0;          // the rush goes to the bottom of its sound (8.9.12)
// (9.0.5, Russell, 10 December 2026) It reached you after about 0.9 seconds of its three-second sound: too
// soon to step aside. Now it comes at whatever speed brings it to where you stood exactly as its sound ends,
// and catches you there only if you are still within SLIDE_RUSH_HIT, as The Cursed Park's slide now does.
// (SLIDE_RUSH_SPEED is no longer used.)
export const SLIDE_RUSH_HIT = 2.2;
export const SLIDE_REST = 1.5;
export const BUCKET_FILL = 7.0;
export const BUCKET_COUNT = 3;
export const BUCKET_DRENCH = 6.0;
export const BUCKET_SILENT = 1.2;               // (8.9.13)
export const WAVE_EVERY = 6.0;
export const WAVE_BREAK = 0.75;
// (10.2.0, Russell, 24 December 2026: "Can you look at the wave pool when you're in the cursed park worlds") As The Cursed
// Park's: its water loops where it is, and it rolls toward you at half a ride's speed, no nearer than WAVE_KEEP. And half a
// second from the rise to stop in, not three tenths ([0.45, 0.25] until then).
export const WAVE_HIT = [0.25, 0.25];
export const WAVE_WATER = 'island_09_waves_breaking';     // (park.js PK_WAVES_LOOP)
export const WAVE_ROLL = 0.5;                   // of a ride's speed (cursedpark.js _cpWave)
export const WAVE_KEEP = 8.0;                   // (cursedpark.js CP_WAVE_KEEP)
export const DUCK_FASTER = 1.3;
export const DUCK_QUACK = 1.0;
export const DIVE_SPREAD = 0.8;                 // of a ride's speed
export const DIVE_BOARD_EVERY = 0.9;
export const DIVE_LAP_EVERY = 0.7;              // (9.1.3) seconds between the laps of its edge (cursedpark.js CP_LAP_EVERY)
export const DIVE_LAP_GAIN = 0.9;               // (9.1.3) a lap's level, as The Cursed Park's
// (9.1.28, Russell, 19 December 2026) The roller coaster, as The Cursed Park's (cursedpark.js CP_COASTER_*).
export const COASTER_FROM = 18.0;
export const COASTER_CLIMBS = [5.0, 3.5];      // seconds it circles: early in a run, and at its peak
export const COASTER_TURN = 0.25;
export const COASTER_QUIET = 1.0;
export const COASTER_ARRIVE = 1.5;
export const COASTER_PAST = 18.0;
export const COASTER_HIT = 4.0;
export const CURSED_ROOM = 'hall';             // (9.0.1) The Cursed Park's room (park.js PK_ROOM) ...
export const CURSED_SEND = 0.4;                // ... and how much of each sound goes into its echo (PK_SEND)
// (9.1.15, Russell, 16 December 2026: "It kind of sounds like a room. It doesn't sound like a hall.") The
// echo measured the same as The Cursed Park's, so it needed a bigger one: he chose a larger hall than the
// regular parks', the hall's echo stretched half again as long (as a safe zone's cathedral is stretched).
// The Cursed Park and Water Park themselves are unchanged.
export const CURSED_STRETCH = 1.5;
const S = { send: CURSED_SEND };

export default {
  kind: 'cursed',

  // (9.0.4) Its main goal done: the compass and the report no longer lead you here this world.
  finished(g, a) { return (a.x.downed || 0) >= 1; },     // one ride destroyed

  setup(g, a) {
    a.ambience = null;      // no park air at all: only silence
    a.room = CURSED_ROOM; a.stretch = CURSED_STRETCH;     // (9.0.1: it had no room, so no echo; 9.1.15: a larger hall)
    const x = a.x;
    x.rides = []; x.wakeIn = [0.5]; x.deck = []; x.clock = 0; x.stepAt = -9; x.lastThunder = null;
  },

  _speed(g) { return lerp(CURSED_SPEED[0], CURSED_SPEED[1], g._uaClimb()) + CURSED_RAGE * g._uaRage(); },
  _wake(g, a) {
    const x = a.x; const b = boundsOf(a, 4.5);
    if (!x.deck.length) x.deck = shuffle(CP_KINDS.filter((k) => !x.rides.some((r) => r.kind === k)));
    const kind = x.deck.pop() || choice(CP_KINDS);
    let pos = null; let far = -1;
    for (let i = 0; i < 60; i++) { const p = [uniform(b.x0, b.x1), uniform(b.y0, b.y1)]; const d = dist2(p, g.playerPos); if (d >= CURSED_WAKE_FROM) { pos = p; break; } if (d > far) { pos = p; far = d; } }
    x.rides.push({ kind, pos, t: 0, stage: 'come', r: 0, bells: 0, voice: null, quack: 0, bounce: 0, lap: 0 });
  },
  _sleep(g, a) { for (const r of a.x.rides) { g._uaQuiet(r, 'voice', 200); if (r.rush && r.rush.busy) r.rush.fadeout(200); if (r.wave && r.wave.busy) r.wave.fadeout(200);     /* (10.0.21) the slide's rush too, not only the roller coaster's */ } a.x.rides = []; a.x.wakeIn = [1.0]; },

  left(g, a) { this._sleep(g, a); },
  stop(g, a) { a.x.rides = []; },

  update(g, a, dt, here) {
    const u = g.ut; const x = a.x;
    if (!here) { if (x.rides.length && u.area !== a) this._sleep(g, a); return; }
    x.clock = (x.clock || 0) + dt;     // (10.2.0: your steps against a wave are timed by the game's own clock, which a pause holds)
    // They wake one after another, never more hunting at once than the run allows.
    const most = byClimb(g, CURSED_AT_ONCE[0], CURSED_AT_ONCE[1]);
    while (x.rides.length + x.wakeIn.length < most) x.wakeIn.push(uniform(1.0, 4.0));
    x.wakeIn = x.wakeIn.map((t) => t - dt);
    for (const t of [...x.wakeIn]) if (t <= 0) { x.wakeIn.splice(x.wakeIn.indexOf(t), 1); if (x.rides.length < most && u.worldTime > 3) this._wake(g, a); }
    const speed = this._speed(g); const p = g.playerPos; const b = boundsOf(a, 1.5);
    // (10.0.22, Russell, 24 December 2026: "Yes, the same rule") A ride goes no further than the park's own square, so in a
    // doorway, on its border line, you were out of every ride's reach but still in the park. A catch is measured to where
    // you stand pulled back into that square, as the world's chasers' is since 10.0.21; the duck, which must touch you, has
    // you when it is as near as it can come.
    const f = boundsOf(a); const inPark = [clamp(p[0], f.x0, f.x1), clamp(p[1], f.y0, f.y1)];
    const off = (r) => Math.min(dist2(r.pos, p), dist2(r.pos, inPark));
    const nearest = [clamp(p[0], b.x0, b.x1), clamp(p[1], b.y0, b.y1)];
    const toward = (r, v) => { const d = dist2(r.pos, p); if (d > 1e-6) { const go = Math.min(d, v * dt); r.pos = [clamp(r.pos[0] + (p[0] - r.pos[0]) / d * go, b.x0, b.x1), clamp(r.pos[1] + (p[1] - r.pos[1]) / d * go, b.y0, b.y1)]; } };
    for (const r of x.rides) {
      r.t += dt;
      let hit = false;
      if (r.kind === 'slide') {
        if (r.stage === 'come') { toward(r, speed); if (dist2(r.pos, p) <= SLIDE_RUSH_FROM) { r.stage = 'rush'; r.t = 0; const d = dist2(r.pos, p) || 1; r.dir = [(p[0] - r.pos[0]) / d, (p[1] - r.pos[1]) / d]; r.speed = d / SLIDE_RUSH_SECONDS; r.target = [...p]; g._uaQuiet(r, 'voice', 100); r.rush = g._uaShot(CP_RUSH, r.pos, 1.0, { keep: true, ...S }); } }
        else if (r.stage === 'rush') {
          const go = Math.min(r.speed * dt, dist2(r.pos, r.target));
          r.pos = [clamp(r.pos[0] + r.dir[0] * go, b.x0, b.x1), clamp(r.pos[1] + r.dir[1] * go, b.y0, b.y1)];
          if (r.rush) g._utFollow(r.rush, r.pos, g._utReach(a, r.pos, CURSED_RANGE, 0.3));
          if (r.t >= SLIDE_RUSH_SECONDS) {     // (9.0.5) there as its sound ends: caught only if still within reach
            if (off(r) <= SLIDE_RUSH_HIT && !r.struck) { hit = true; r.struck = true; }
            r.stage = 'rest'; r.t = 0; r.struck = false;
          }
        } else if (r.t >= SLIDE_REST) r.stage = 'come';
      } else if (r.kind === 'bucket') {
        if (r.stage === 'come') { toward(r, speed); if (r.t >= BUCKET_FILL) { r.stage = 'count'; r.t = 0; r.bells = 0; } }
        else if (r.stage === 'count') {
          if (r.bells < BUCKET_COUNT && r.t >= r.bells) { r.bells += 1; g._uaShot(CP_BELL, r.pos, Math.max(0.4, g._utReach(a, r.pos, CURSED_RANGE)), { keep: true, ...S }); }
          if (r.t >= BUCKET_COUNT) { r.stage = 'dump'; r.t = 0; g._uaShot(CP_DUMP, r.pos, Math.max(0.4, g._utReach(a, r.pos, CURSED_RANGE)), { keep: true, ...S }); if (off(r) <= BUCKET_DRENCH) hit = true; }
        } else if (r.t >= 1.2 + BUCKET_SILENT) { r.stage = 'come'; r.t = 0; }
      } else if (r.kind === 'wave') {
        // It sends a wave at you: the rise, then the break. Stand still as it breaks.
        { const d = dist2(r.pos, p); if (d > WAVE_KEEP) toward(r, Math.min(speed * WAVE_ROLL, (d - WAVE_KEEP) / Math.max(dt, 1e-6))); }
        if (r.stage === 'come' && r.t >= WAVE_EVERY) { r.stage = 'rise'; r.t = 0; const d = dist2(r.pos, p) || 1; r.wave = g._uaShot(CP_WAVE, [p[0] + (r.pos[0] - p[0]) / d * Math.min(d, 6.0), p[1] + (r.pos[1] - p[1]) / d * Math.min(d, 6.0)], 1.0, { keep: true, ...S }); }
        else if (r.stage === 'rise' && r.t >= WAVE_BREAK) { r.stage = 'broke'; r.t = 0; if (x.clock - x.stepAt <= WAVE_HIT[0]) hit = true; }
        else if (r.stage === 'broke') { if (r.t <= WAVE_HIT[1] && x.clock - x.stepAt < r.t) { hit = true; r.stage = 'come'; r.t = 0; } else if (r.t > WAVE_HIT[1]) { r.stage = 'come'; r.t = 0; } }
      } else if (r.kind === 'duck') {
        toward(r, speed * DUCK_FASTER);
        r.quack -= dt;
        if (r.quack <= 0) { r.quack = DUCK_QUACK; g._uaShot(CP_QUACK, r.pos, Math.max(0.3, g._utReach(a, r.pos, CURSED_RANGE)), S); }
        if (dist2(r.pos, p) <= CURSED_TOUCH || dist2(r.pos, nearest) < 0.05) { hit = true; let q = null; for (let i = 0; i < 40; i++) { q = [uniform(b.x0, b.x1), uniform(b.y0, b.y1)]; if (dist2(q, p) >= CURSED_WAKE_FROM * 0.75) break; } r.pos = q; }
      } else if (r.kind === 'coaster') {
        // Comes to its distance, circles you as its chain climbs, falls quiet, and charges through where you stood.
        const round = (ang) => [clamp(p[0] + Math.sin(ang) * COASTER_FROM, b.x0, b.x1), clamp(p[1] - Math.cos(ang) * COASTER_FROM, b.y0, b.y1)];
        const go = (to, v) => { const d = dist2(r.pos, to); const k = d > 1e-6 ? Math.min(1, v * dt / d) : 1; r.pos = [r.pos[0] + (to[0] - r.pos[0]) * k, r.pos[1] + (to[1] - r.pos[1]) * k]; };
        if (r.stage === 'come') {
          const d = dist2(r.pos, p);
          if (d > COASTER_FROM) toward(r, speed);
          if (d <= COASTER_FROM + 0.5) {
            r.stage = 'climb'; r.t = 0; r.climb = lerp(COASTER_CLIMBS[0], COASTER_CLIMBS[1], g._uaClimb());
            r.angle = Math.atan2(r.pos[0] - p[0], -(r.pos[1] - p[1]));
            // Round whichever way keeps it further from you (by the park's edge its circle is cut short).
            const room = (s) => Math.min(...[0.5, 1].map((k) => dist2(round(r.angle + s * COASTER_TURN * r.climb * k), p)));
            r.spin = room(1) >= room(-1) ? 1 : -1;
          }
        } else if (r.stage === 'climb') {
          r.angle += COASTER_TURN * dt * r.spin;
          go(round(r.angle), speed + 6.0);
          if (r.t >= r.climb) { r.stage = 'quiet'; r.t = 0; r.target = [...p]; }
        } else if (r.stage === 'quiet') {
          if (r.t >= COASTER_QUIET) {
            r.stage = 'charge'; r.t = 0; r.from = [...r.pos]; r.struck = false;
            const d = dist2(r.target, r.from);
            r.dir = d > 1e-6 ? [(r.target[0] - r.from[0]) / d, (r.target[1] - r.from[1]) / d] : [0, 1];
            r.speed = Math.max(d, 1.0) / COASTER_ARRIVE;
            r.most = Math.min(d + COASTER_PAST, straightRun(r.from, r.dir, b));     // (straight on, to the park's edge at most)
            r.ends = Math.max(COASTER_ARRIVE, r.most / r.speed);
            r.runs = ((r.runs || 0) + 1) % COASTER_CURVES.length;
            r.rush = g._uaShot(COASTER_CURVES[r.runs], r.pos, 0.9, { keep: true, ...S });
          }
        } else {
          const run = Math.min(r.speed * r.t, r.most);
          r.pos = [r.from[0] + r.dir[0] * run, r.from[1] + r.dir[1] * run];
          if (r.rush && r.rush.busy) g._utFollow(r.rush, r.pos, g._utReach(a, r.pos, CURSED_RANGE, 0.3));
          if (!r.struck && off(r) < COASTER_HIT) { r.struck = true; hit = true; }
          if (r.t >= r.ends) { if (r.rush && r.rush.busy) r.rush.fadeout(400); r.rush = null; r.stage = 'come'; r.t = 0; }
        }
      } else if (r.kind === 'dive') {
        // Its water spreads toward you; if the lapping edge reaches you, it has you, and draws back.
        r.r += speed * DIVE_SPREAD * dt;
        r.bounce -= dt;
        if (r.bounce <= 0) { r.bounce = DIVE_BOARD_EVERY; g._uaShot(CP_BOARD, r.pos, Math.max(0.3, g._utReach(a, r.pos, CURSED_RANGE)) * 0.8, S); }
        // (9.1.3) Its edge laps at the spot nearest you, as in The Cursed Park.
        r.lap = (r.lap || 0) - dt;
        if (r.lap <= 0) {
          r.lap = DIVE_LAP_EVERY;
          const d = dist2(r.pos, p) || 1; const k = Math.min(r.r, d) / d;
          const edge = [r.pos[0] + (p[0] - r.pos[0]) * k, r.pos[1] + (p[1] - r.pos[1]) * k];
          const bank = had(g.audio, CP_LAPS);
          if (bank.length) g._uaShot(choice(bank), edge, Math.max(0.3, g._utReach(a, edge, CURSED_RANGE)) * DIVE_LAP_GAIN, S);
        }
        if (r.r >= dist2(r.pos, p)) { hit = true; r.r = 0; }
      }
      if (hit && g._uaTouch(r)) { if (!g._uaAlive(u)) return; }
    }
  },

  sounds(g, a) {
    const u = g.ut; const x = a.x;
    const here = u.place === 'world' && u.area === a;
    for (const r of x.rides) {
      const lv = here ? g._utReach(a, r.pos, CURSED_RANGE, 0.15) : 0;
      if (r.kind === 'slide') g._uaLoop(r, 'voice', CP_STAIRS, r.pos, r.stage === 'come' ? lv : 0, S);
      else if (r.kind === 'coaster') g._uaLoop(r, 'voice', COASTER_CHAIN, r.pos, r.stage === 'come' || r.stage === 'climb' ? Math.max(here ? 0.3 : 0, lv) : 0, S);
      else if (r.kind === 'bucket') g._uaLoop(r, 'voice', CP_FILL, r.pos, r.stage === 'come' ? lv * (0.3 + 0.7 * Math.min(1, r.t / BUCKET_FILL)) : 0, S);
      else if (r.kind === 'wave') g._uaLoop(r, 'voice', WAVE_WATER, r.pos, lv, S);
      // (9.1.3) The diving pool has no loop: its edge laps, and its board bounces (update).
    }
  },

  stepped(g, a) { a.x.stepAt = a.x.clock || 0; },

  // The attack here: your laser, and a thunderclap for a ride destroyed. It uses your ammo.
  // (9.0.11, Russell, 11 December 2026: the shot was the Cursed Park's lightning pistol, but here you
  // carry Ultimate Mode's laser, not the pistol. Now it is the laser as Ultimate's wizard final round
  // plays it (cursedpark.js _cpFire), ringing in the park's echo.)
  attack(g, a) {
    const u = g.ut; const x = a.x;
    if (u.ammo <= 0) { g.audio.play('empty_click'); return true; }
    u.ammo -= 1;
    g.audio.play('laser', { volume: 0.9, keep: true, ...S });
    if (u.ammo <= 5 && u.ammo >= 1 && g.audio.has(`ut_low_ammo_${u.ammo}`)) g.audio.play(`ut_low_ammo_${u.ammo}`);
    const f = g._utForward(); let best = null; let bestD = Infinity;
    for (const r of x.rides) {
      const dx = r.pos[0] - g.playerPos[0]; const dy = r.pos[1] - g.playerPos[1]; const d = Math.hypot(dx, dy);
      if (d <= 0 || d > CURSED_SHOT_RANGE) continue;     // (9.1.15: any distance in the park)
      const ahead = (dx * f[0] + dy * f[1]) / d; const side = Math.abs(dx * f[1] - dy * f[0]) / d;
      if (((ahead > 0 && side < CURSED_AIM) || d <= 2 * STEP) && d < bestD) { best = r; bestD = d; }
    }
    if (!best) return true;
    g._uaQuiet(best, 'voice', 80);
    if (best.rush && best.rush.busy) best.rush.fadeout(80);
    if (best.wave && best.wave.busy) best.wave.fadeout(150);     // (10.2.0: a wave already rising went on and broke after its pool was destroyed)
    x.rides.splice(x.rides.indexOf(best), 1);
    const bank = had(g.audio, AB_THUNDERS);
    if (bank.length) { const pool = bank.length > 1 ? bank.filter((n) => n !== x.lastThunder) : bank; x.lastThunder = choice(pool); g._utLater(0.15, x.lastThunder, best.pos, { volume: Math.max(0.6, g._utReach(a, best.pos, 120)), keep: true, ...S }); }
    else g._utLater(0.15, 'explosion', best.pos);
    u.kills += 1;
    x.downed = (x.downed || 0) + 1;     // (9.0.4)
    g._uaPay(`cursed:${a.id}`, PAY.ride, { fight: true, again: true });
    x.wakeIn.push(uniform(CURSED_RESPAWN[0], CURSED_RESPAWN[1]));
    return true;
  },

  dangers(g, a) { return a.x.rides.map((r) => [r.pos, 9.0]); },
};
