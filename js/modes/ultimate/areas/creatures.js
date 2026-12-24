// Ultimate Mode: the abyss's creatures (web 9.0.0), for an abyss area and for the abyss
// below the Edge. The Abyss's own rules (js/modes/abyss.js), written again for a floor
// with an edge:
//
// The creatures are blind, like you, and hunt by sound; they move only while you move.
// Walk, and the ones within four steps follow at your walking pace; run, and the ones
// within twenty steps charge, a little slower than your run. Stop, and they wander,
// slowly, never toward you, veering off before they come within three steps. Lightning
// is your cover: it strikes somewhere on the floor every few seconds, the creatures
// near it run to it, and for five seconds after it your steps are not heard. Smashing
// a glass case is loud: the nearest creatures that hear it charge you for three
// seconds, the nearest of them roaring first (unless the lightning's cover is on).
// A catch costs health, as any hit, and the creature that caught you is thrown far off.
// They cannot be shot.

import { aliasRecording } from '../../events/sounds.js';
import { STEP, uniform, choice, dist2, clamp, perSecond, had } from './common.js';

export const AB_BACKGROUND = 'evt_amb_howling_wind';
export const AB_THUNDERS = ['ab_thunder_1', 'ab_thunder_3', 'ab_thunder_5'];
export const AB_IDLE = 'ab_creature_still';
export const AB_GROWL = 'ab_creature_hunt';
export const AB_ROAR = 'creature_roar';
export const AB_STEPS_GLASS = ['ut_glass_step_1', 'ut_glass_step_2', 'ut_glass_step_3', 'ut_glass_step_4'];
export const AB_CHARGE = perSecond(220);
export const AB_CREEP = perSecond(90);
export const AB_WANDER = perSecond(30);
export const AB_WALK_HEAR = 12.0;               // four steps: how far a walking step is heard
export const AB_RUN_HEAR = 60.0;                // twenty steps: a running step
export const AB_WALK_FOLLOW = 0.8;              // of your walking pace
export const AB_WALK_MOVE = 0.4;
export const AB_WALK_PACE_GAP = 1.5;
export const AB_RUN_MOVE = 0.3;
export const AB_WANDER_TURN = [3.0, 6.0];
export const AB_WANDER_KEEP = 9.0;              // three steps: it never wanders nearer to you than this
export const AB_CATCH = 1.5;
export const AB_THROW_FAR = 45.0;
export const AB_APART = 9.0;
export const AB_STRIKE_GAP = [6.0, 10.0];
export const AB_STRIKE_FROM = 30.0;             // a strike lands at least this far from you
export const AB_STRIKE_PULL = 75.0;             // creatures this near the strike run to it
export const AB_STRIKE_SPREAD = [6.0, 18.0];
export const AB_COVER = 5.0;
export const AB_SMASH_CHARGE = 3.0;
export const AB_SMASH_CHARGERS = 3;
export const AB_SMASH_ROAR = 1.0;
export const AB_SMASH_HEAR = 30.0;
export const AB_CREATURE_RANGE = 75.0;
export const AB_CREATURE_GAIN = 1.0;
export const AB_IDLE_GAIN = 0.55;
export const AB_QUIET_HALF = 18.0;
export const AB_QUIET_TAIL = 10.0;
export const AB_STEP_GAIN = 0.9;
export const AB_WANDER_STEP_GAIN = 0.45;
export const AB_THUNDER_FLOOR = 0.6;            // a thunderclap is never quieter than this on its own floor

export function quietFade(d, range = AB_CREATURE_RANGE) {
  if (d >= range) return 0;
  return Math.pow(0.5, d / AB_QUIET_HALF) * Math.min(1, (range - d) / AB_QUIET_TAIL);
}
// How a creature follows a walking step it heard, given the seconds since your last one.
export function walkFollow(gap) {
  if (!(gap > 0)) return { speed: AB_CREEP, move: AB_WALK_MOVE };
  const pace = STEP / gap;
  return { speed: clamp(AB_WALK_FOLLOW * pace, AB_CREEP, AB_CHARGE), move: clamp(gap * 1.25, AB_WALK_MOVE, AB_WALK_PACE_GAP) };
}

// A floor of the abyss: `b` its bounds in units ({x0, x1, y0, y1}), `n` creatures, laid
// clear of `avoid` ([[pos, radius]]); `spot()` any spot of the floor.
export function makeField(b, n, avoid = []) {
  const spot = () => [uniform(b.x0, b.x1), uniform(b.y0, b.y1)];
  const f = { b, spot, creatures: [], cover: 0, strikeIn: uniform(1.5, 4.0), lastThunder: null, lastStep: -9, smashIn: 0, smashers: [] };
  for (let i = 0; i < n; i++) {
    let best = null; let gap = -Infinity;     // (10.0.22: the best there is, however crowded the floor)
    for (let t = 0; t < 80; t++) {
      const p = spot();
      const d = Math.min(...[...avoid.map(([q, r]) => dist2(p, q) - r), ...f.creatures.map((c) => dist2(p, c.pos) - 15.0), Infinity]);
      if (d >= 0) { best = p; break; }
      if (d > gap) { best = p; gap = d; }
    }
    f.creatures.push({ pos: best, mode: 'wander', move: 0, speed: 0, to: null, dir: uniform(0, Math.PI * 2), turnIn: uniform(...AB_WANDER_TURN), walked: 0, voice: null, note: null });
  }
  return f;
}

// (10.0.22, the bug hunt; Russell, 26 November 2026: "They should go away from the player") The Abyss's own rule (abyss.js
// _abAwayFromYou): a creature drawn to the lightning that would have to come nearer to you on the way runs off away from
// you instead, bending toward the strike's side. (Here they ran straight past you.)
function awayFrom(me, from, spot) {
  let ux = from[0] - me[0]; let uy = from[1] - me[1]; const ud = Math.hypot(ux, uy);
  if (ud < 1e-6) { const a = uniform(0, Math.PI * 2); ux = Math.sin(a); uy = -Math.cos(a); } else { ux /= ud; uy /= ud; }
  const tx = spot[0] - from[0]; const ty = spot[1] - from[1];
  const along = tx * ux + ty * uy;
  if (along >= 0) return spot;
  const sx = tx - along * ux; const sy = ty - along * uy; const sl = Math.hypot(sx, sy);
  let dx = ux; let dy = uy;
  if (sl > 1e-6) { dx += 0.6 * sx / sl; dy += 0.6 * sy / sl; }
  const dl = Math.hypot(dx, dy); const run = clamp(Math.hypot(tx, ty), 20, 45);
  return [from[0] + dx / dl * run, from[1] + dy / dl * run];
}

const keepIn = (f, p) => [clamp(p[0], f.b.x0, f.b.x1), clamp(p[1], f.b.y0, f.b.y1)];

// Your step on the floor: heard by the creatures near enough, unless the lightning covers it.
export function fieldStep(g, f, running) {
  // (10.0.21, the bug hunt) The floor's own clock, which stands still with the game (the wall clock made the first step after
  // any pause a lone one); and a step further from the last than a pace is no pace at all, as in The Abyss: a single careful
  // step brought a creature for 1.5 seconds, not 0.4, and one two steps away caught you.
  const now = f.clock || 0;
  const since = now - f.lastStep;
  const gap = since > 0.05 && since <= AB_WALK_PACE_GAP ? since : null;
  f.lastStep = now;
  if (f.cover > 0) return;
  const hear = running ? AB_RUN_HEAR : AB_WALK_HEAR;
  const follow = running ? { speed: AB_CHARGE, move: AB_RUN_MOVE } : walkFollow(gap);
  for (const c of f.creatures) {
    if (c.mode === 'strike' || dist2(c.pos, g.playerPos) > hear) continue;
    c.mode = running ? 'charge' : 'creep';
    c.speed = follow.speed; c.move = Math.max(c.move, follow.move);
  }
}

// A glass case smashed at `pos`: the nearest few that hear it charge, after the nearest roars.
export function fieldSmash(g, f, pos, level) {
  if (f.cover > 0) return;
  const near = f.creatures.filter((c) => dist2(c.pos, pos) <= AB_SMASH_HEAR).sort((p, q) => dist2(p.pos, pos) - dist2(q.pos, pos)).slice(0, AB_SMASH_CHARGERS);
  if (!near.length) return;
  g._uaShot(AB_ROAR, near[0].pos, Math.max(0.35, level(near[0].pos)), { keep: true });
  f.smashers = near; f.smashIn = AB_SMASH_ROAR;
}

// Every frame while you are on this floor. `level(pos, range, floor)`: how well a thing
// there is heard. Returns false when a catch ended the run.
export function fieldUpdate(g, f, dt, level) {
  const u = g.ut;
  f.clock = (f.clock || 0) + dt;     // (10.0.21: fieldStep's clock)
  if (f.cover > 0) f.cover -= dt;
  // The lightning: a real thunderclap, somewhere on the floor, away from you.
  f.strikeIn -= dt;
  if (f.strikeIn <= 0) {
    f.strikeIn = uniform(AB_STRIKE_GAP[0], AB_STRIKE_GAP[1]);
    let at = f.spot();
    for (let i = 0; i < 30 && dist2(at, g.playerPos) < AB_STRIKE_FROM; i++) { const p = f.spot(); if (dist2(p, g.playerPos) > dist2(at, g.playerPos)) at = p; }     // (10.0.22: in a small area, the furthest found)
    const bank = had(g.audio, AB_THUNDERS);
    if (bank.length) {
      const pool = bank.length > 1 ? bank.filter((n) => n !== f.lastThunder) : bank;
      f.lastThunder = choice(pool);
      g._uaShot(f.lastThunder, at, Math.max(AB_THUNDER_FLOOR, level(at, 120)), { keep: true });
    }
    f.cover = AB_COVER;
    f.strikes = (f.strikes || 0) + 1;
    // (10.0.21, the bug hunt) The lightning covers you from them all, as in The Abyss (8.2.14): a roar still waiting is called
    // off, and a creature already hunting stops. (They charged a second after a smash's roar, under the cover, and caught you.)
    f.smashIn = 0; f.smashers = [];
    for (const c of f.creatures) {
      if (c.mode === 'charge') { c.mode = 'wander'; c.move = 0; c.to = null; } else if (c.mode !== 'strike') c.move = 0;
      if (dist2(c.pos, at) > AB_STRIKE_PULL) continue;
      const a = uniform(0, Math.PI * 2); const r = uniform(AB_STRIKE_SPREAD[0], AB_STRIKE_SPREAD[1]);
      c.mode = 'strike'; c.to = keepIn(f, awayFrom(g.playerPos, c.pos, [at[0] + Math.sin(a) * r, at[1] - Math.cos(a) * r])); c.move = 0;
    }
  }
  // A smash's chargers set off, a moment after the roar.
  if (f.smashIn > 0) {
    f.smashIn -= dt;
    if (f.smashIn <= 0) for (const c of f.smashers) { c.mode = 'charge'; c.speed = AB_CHARGE; c.move = Math.max(c.move, AB_SMASH_CHARGE); c.to = null; }
  }
  for (const c of f.creatures) {
    const was = c.pos;
    if (c.mode === 'strike') {
      const d = dist2(c.pos, c.to);
      if (d < 1.0) { c.mode = 'wander'; c.to = null; }
      else { const go = Math.min(d, AB_CHARGE * dt); c.pos = [c.pos[0] + (c.to[0] - c.pos[0]) / d * go, c.pos[1] + (c.to[1] - c.pos[1]) / d * go]; }
    } else if (c.move > 0) {
      c.move -= dt;
      const dx = g.playerPos[0] - c.pos[0]; const dy = g.playerPos[1] - c.pos[1]; const d = Math.hypot(dx, dy);
      if (d > 1e-6) { const go = Math.min(d, c.speed * dt); c.pos = [c.pos[0] + dx / d * go, c.pos[1] + dy / d * go]; }
      if (c.move <= 0) c.mode = 'wander';
    } else {
      // Wandering: slowly, a way of its own, never toward you, turning off within three steps of you.
      c.mode = 'wander';
      c.turnIn -= dt;
      const dp = dist2(c.pos, g.playerPos);
      if (dp < AB_WANDER_KEEP) c.dir = Math.atan2(c.pos[0] - g.playerPos[0], -(c.pos[1] - g.playerPos[1]));
      else if (c.turnIn <= 0) { c.dir = uniform(0, Math.PI * 2); c.turnIn = uniform(...AB_WANDER_TURN); }
      const next = [c.pos[0] + Math.sin(c.dir) * AB_WANDER * dt, c.pos[1] - Math.cos(c.dir) * AB_WANDER * dt];
      const kept = keepIn(f, next);
      if (kept[0] !== next[0] || kept[1] !== next[1]) c.dir += Math.PI;      // the floor's edge: it turns back
      if (dist2(kept, g.playerPos) >= AB_WANDER_KEEP || dist2(kept, g.playerPos) > dp) c.pos = kept;
    }
    // Its footsteps on the glass, one for every step it goes.
    c.walked += dist2(was, c.pos);
    if (c.walked >= STEP) {
      c.walked -= STEP;
      const bank = had(g.audio, AB_STEPS_GLASS);
      if (bank.length) g._uaShot(choice(bank), c.pos, level(c.pos, AB_CREATURE_RANGE) * (c.mode === 'wander' ? AB_WANDER_STEP_GAIN : AB_STEP_GAIN));
    }
    // A catch: only one that is hunting you (a wandering one never comes that near).
    if (c.mode !== 'wander' && c.mode !== 'strike' && dist2(c.pos, g.playerPos) < AB_CATCH && g._uaTouch('creature')) {
      if (!g._uaAlive(u)) return false;
      let far = f.spot();
      for (let i = 0; i < 40 && dist2(far, g.playerPos) < AB_THROW_FAR; i++) { const p = f.spot(); if (dist2(p, g.playerPos) > dist2(far, g.playerPos)) far = p; }
      c.pos = far; c.mode = 'wander'; c.move = 0;
    }
  }
  return true;
}

// Their sounds: breathing while they wander (fading steeply), the growl while they hunt.
export function fieldSounds(g, f, level, on = true) {
  for (const c of f.creatures) {
    const hunting = c.mode === 'charge';     // (10.0.22: one running to the lightning is not after you, and does not growl, as in The Abyss)
    const want = hunting ? AB_GROWL : AB_IDLE;
    const name = aliasRecording(g.audio, want, `event_beacon_hazard_file_${want}`) || want;
    if (c.note !== name) { g._uaQuiet(c, 'voice', 150); c.note = name; }
    const d = dist2(c.pos, g.playerPos);
    // (Heard only on their own floor, as every enemy of the world is heard only in its own area.)
    const heard = !on ? 0 : hunting ? level(c.pos, AB_CREATURE_RANGE) * AB_CREATURE_GAIN : quietFade(d) * AB_IDLE_GAIN;
    g._uaLoop(c, 'voice', name, c.pos, heard);
  }
}
export function fieldQuiet(g, f) { for (const c of f.creatures) g._uaQuiet(c, 'voice', 200); }
