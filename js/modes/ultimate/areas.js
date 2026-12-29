// Ultimate Mode: the new kinds of area (web 9.0.0; Russell's decisions of 9 December
// 2026, the project note "Ultimate Mode: every mode's areas").
//
// Each kind is a file of its own in ultimate/areas/, and all of them are joined to
// Ultimate Mode here: the list of them (AREAS), and what they share (areaMixin, laid
// into Ultimate Mode's own methods). Ultimate Mode asks an area's file, when it has
// the method:
//   setup(g, a, air)          its air, floor and contents, as a world is made (before you are set down)
//   ready(g, a)               what waits until the safe zones' characters are known
//   update(g, a, dt, here)    every frame; here: you stand in it, on the ground
//   sounds(g, a, dt)          every frame, wherever you are: its placed sounds
//   beforeStep(g, a, dir, k)  your step from inside it: false for none, or another direction
//   stepped(g, a, from, to)   after your step inside it
//   stepSound(g, a)           its own floor underfoot, or null for the usual
//   silentStep(g, a)          (9.1.4) true when the step just taken makes no footstep (off the Edge)
//   attack(g, a)              the attack inside it; false for the usual laser
//   smashed(g, a, c)          one of its own glass cases, broken
//   telling(g, a)             whether its character is telling you a story line from within three steps
//   dangers(g, a)             [[pos, radius]]: what to keep clear of when you are set down in it
//   nearby(g, a), brief(g, a) for the compass
//   entered(g, a), left(g, a), stop(g, a)
// and, while you are in a place of its own (u.sub: a drive, a cave, a fall, the abyss below):
//   subUpdate(g, sub, dt), subInput(g, sub, key), subStep(g, sub, key), subAttack(g, sub).
//
// (No file here may import js/modes/ultimate.js, which imports this one.)

import { key, posOf, cellOf, routeToward } from './world.js';
import { RULES } from '../../sound-rules.js';
import { ARRIVE_SAFE, choice, shuffle, dist2 } from './areas/common.js';
import road from './areas/road.js';
import cave from './areas/cave.js';
import abyss from './areas/abyss.js';
import edge from './areas/edge.js';
import museum from './areas/museum.js';
import park from './areas/park.js';
import cursed from './areas/cursed.js';
import toys from './areas/toys.js';
import voice from './areas/voice.js';

export const AREAS = { road, cave, abyss, edge, museum, park, cursed, toys, voice };
export const NO_START = ['edge', 'road', 'cave'];   // a later world never sets you down at the Edge, on a road or at a cave (Russell)
export const START_CLEAR = 15.0;                    // units (five steps): and always this far from pools, glass, creatures and rides
const STATE = 'ultimate';

// The sounds the areas make themselves (no recording): made with the game, so Help has them.
export function makeAreaSounds(audio) {
  for (const m of Object.values(AREAS)) { try { if (m.makeSounds) m.makeSounds(audio); } catch (e) { /* made again when a run begins */ } }
}

export const areaMixin = {
  // How far the run has climbed toward its peak, 0 to 1 (a Chaos world reads its own time the same way).
  _uaClimb() { return this._utClimb(); },
  _uaRage() { return this._utRage(); },     // (11.2.0)

  // `air`: { pick (one of a list no other area of this world has), used (those taken), backgrounds (the
  // event backgrounds the packs have) }.
  _uaSetupAll(air) {
    const u = this.ut;
    for (const a of u.world.areas) { const m = AREAS[a.kind]; if (!m) continue; a.x = {}; if (m.setup) m.setup(this, a, air); }
  },
  _uaReadyAll() {
    const u = this.ut;
    for (const a of u.world.areas) { const m = AREAS[a.kind]; if (m && m.ready) m.ready(this, a); }
  },
  _uaUpdate(dt, onGround) {
    const u = this.ut;
    if (!u || !u.world) return;
    for (const a of u.world.areas) {
      const m = AREAS[a.kind];
      if (!m || !m.update) continue;
      m.update(this, a, dt, onGround && a === u.area && u.place === 'world');
      if (this.ut !== u || this.state !== STATE || !u.world) return;
    }
  },
  _uaSounds(dt) {
    const u = this.ut;
    if (!u || !u.world) return;
    for (const a of u.world.areas) { const m = AREAS[a.kind]; if (m && m.sounds) m.sounds(this, a, dt); }
  },
  // The world is ending: an area lets go of what it holds (its sounds stop with the world's own).
  _uaStopAll() {
    const u = this.ut;
    if (!u) return;
    if (u.world) for (const a of u.world.areas) { const m = AREAS[a.kind]; if (m && m.stop) m.stop(this, a); }
    // (Russell: a world that regenerates in the middle of something simply ends, as a seabed or a bus
    // does: the drive, the cave, the crossing or the abyss below stops, and what was earned is kept.)
    u.sub = null;
  },
  _uaCrossed(was, now) {
    const a = was ? AREAS[was.kind] : null; if (a && a.left) a.left(this, was);
    // (9.0.1) Every area remembers the area you walked in from: the Edge's door, a drive's end and a
    // cave's hole take you on, never back there.
    if (now && now.x && was && was !== now) now.x.cameFrom = was;
    const b = now ? AREAS[now.kind] : null; if (b && b.entered) b.entered(this, now, was);
  },
  _uaDangers(a) { const m = AREAS[a.kind]; return m && m.dangers ? m.dangers(this, a) : []; },

  // (9.0.4, Russell, 10 December 2026) The areas of the new kinds whose main goal is not yet done in this
  // world (each module's `finished`), for the compass and the report to lead you to.
  _uaUnfinished() {
    const w = this.ut.world;
    return w ? w.areas.filter((a) => { const m = AREAS[a.kind]; return !!(m && m.finished && !m.finished(this, a)); }) : [];
  },
  // The nearest of them by the walking route, other than the one you stand in: { area, path } or null.
  // Worked out again only when you move to another square or something is finished.
  _uaNearestUnfinished() {
    const u = this.ut;
    if (!u.world || u.place !== 'world' || u.sub) return null;
    const left = this._uaUnfinished().filter((a) => a !== u.area);
    if (!left.length) return null;
    const from = cellOf(this.playerPos);
    const k = `${from[0]},${from[1]}|${left.map((a) => a.id).join(',')}`;
    const m = u.nearMemo;
    if (m && m.w === u.world && m.k === k) return m.v;
    const set = new Set(left);
    const path = routeToward(u.world, from, (a) => set.has(a));
    let v = null;
    if (path && path.length) { const end = path[path.length - 1]; v = { area: u.world.areas[u.world.cellArea.get(key(end[0], end[1]))], path }; }
    u.nearMemo = { w: u.world, k, v };
    return v;
  },

  // The Edge's chasm, platform and path are not floor (nothing is laid there and no route crosses
  // them), but you can step onto them.
  _uaOpenCell(cx, cy) {
    const u = this.ut;
    const id = u.world.cellArea.get(key(cx, cy));
    if (id === undefined) return false;
    const a = u.world.areas[id];
    if (a.kind !== 'edge' || !a.chasm) return false;
    const k = key(cx, cy);
    return a.chasm.has(k) || a.gravel.has(k);
  },

  // Points for something in a new area: once a world for each `id`
  // (Russell: everything in the new areas pays once a world); `again`: every time (a cursed ride).
  _uaPay(id, pay, { fight = false, again = false } = {}) {
    const u = this.ut;
    if (!again) { if (u.paid.has(id)) return false; u.paid.add(id); }
    this._utScore(pay, { safeOk: true, fight });
    return true;
  },

  // A new danger's hit: what any hit costs (5 rising to 15; `cost`: a cost of its own), whatever cover you had.
  // False when it ended the run. The voice says the health left (_utHurt).
  // `quiet` (9.0.1): the health goes, with no hit sound (the Edge's landing).
  _uaHurt(by, { quiet = false, cost = 0 } = {}) {
    const u = this.ut;
    u.safe = 0; u.hitCooldown = 0;
    this._utHurt(by, { quiet, cost });
    return this.ut === u && this.state === STATE;
  },
  // A creature's or a ride's touch: a hit unless something covers you (the safe seconds after you are
  // set down, the moment after another hit). True when it struck; then see whether the run goes on.
  _uaTouch(by) {
    const u = this.ut;
    if (u.safe > 0 || u.hitCooldown > 0) return false;
    this._utHurt(by);
    return true;
  },
  _uaAlive(u) { return this.ut === u && this.state === STATE; },

  // A placed loop of a thing, kept up to date: begun when it can be heard, let go when it cannot.
  _uaLoop(o, k, name, pos, level, { height = 0, fadeMs = 250, send } = {}) {
    const u = this.ut;
    let v = o[k];
    if (v && !v.busy) { u.voices.delete(v); v = o[k] = null; }
    if (!v && level > 0.01 && name && this.audio.has(name)) v = o[k] = this._utPlay(name, pos, { loops: -1, volume: 0.0, fadeMs, ...(send !== undefined ? { send } : {}) });
    else if (v && level <= 0.001) { v.fadeout(200); u.voices.delete(v); o[k] = null; return null; }
    if (v) this._utFollow(v, pos, level, height);
    return v;
  },
  // The same for a loop with no place (your own engine): left and right levels.
  // (`send`: 0, no echo; null, the sound's own, as anywhere: 11.4.0, in a cave.)
  _uaLoopFlat(o, k, name, left, right = left, { fadeMs = 150, send = 0 } = {}) {
    const u = this.ut;
    let v = o[k];
    if (v && (!v.busy || v.name !== name)) { v.fadeout(160); u.voices.delete(v); v = o[k] = null; }
    if (!v && name && this.audio.has(name)) v = o[k] = this._utPlay(name, null, { loops: -1, volume: 0.0, fadeMs, send });
    if (v) v.setVolume(left, right);
    return v;
  },
  _uaQuiet(o, k, ms = 200) {
    const v = o[k];
    if (!v) return;
    if (ms > 0) v.fadeout(ms); else v.stop();
    this.ut.voices.delete(v);
    o[k] = null;
  },
  // (11.5.1, Russell, 29 December 2026: "it's supposed to sound in front of you, not off to the side") Where a thing you have just walked up
  // to is heard: right in front of you, whichever side of you it stands (it is reached from up to a step and more away).
  _uaAhead(d = 1.5) { const f = this._utForward(); return [this.playerPos[0] + f[0] * d, this.playerPos[1] + f[1] * d]; },
  // A one-shot of a thing, where it is (nothing when the packs have no such sound).
  _uaShot(name, pos, volume = 1.0, opts = {}) {
    if (!name || !this.audio.has(name)) return null;
    if (!(volume > 0.005)) return null;     // out of hearing (an attraction of a park far away): nothing is played
    return this._utPlay(name, pos, { volume, ...opts });
  },
  // A recording that arrives as a decoded buffer (a voice's line): given a name the sound engine can play.
  _uaBuffer(name, buf, rooms = ['lab', 'tower', 'battle', 'cathedral', 'hall']) {
    this.audio.entries.set(name, { dry: { frames: 0, made: true } });
    RULES.FAMILY[name] = 'speech';
    RULES.ROOMS[name] = rooms;
    this.audio.buffers.set('dry:' + name, buf);
    return name;
  },

  // A spot of an area clear of its dangers (and of `more`: [[pos, radius]]), or null.
  _uaClearSpotIn(a, more = [], tries = 60) {
    const dangers = [...this._uaDangers(a), ...more];
    const cells = a.floorCells || [];
    if (!cells.length) return null;
    for (let i = 0; i < tries; i++) {
      const [cx, cy] = choice(cells);
      if (a.elevator && cx === a.elevator[0] && cy === a.elevator[1]) continue;
      const p = posOf(cx, cy);
      if (dangers.every(([q, r]) => dist2(p, q) >= (r || 0) + START_CLEAR)) return p;
    }
    return null;
  },
  // Where a later world sets you down (Russell): at random, but never in danger.
  _uaStartSpot() {
    const u = this.ut; const w = u.world;
    for (const a of shuffle(w.areas.filter((x) => !NO_START.includes(x.kind)))) {
      const pos = this._uaClearSpotIn(a);
      if (pos) return { area: a, pos };
    }
    const a = w.areas.find((x) => x.kind === 'event') || w.areas[0];
    const [cx, cy] = choice(a.floorCells);
    return { area: a, pos: posOf(cx, cy) };
  },

  // Into a place of an area's own: nothing of the ground follows you there.
  _uaEnterSub(sub) {
    const u = this.ut;
    this._utTurnStop();
    this._utCompassOff(true);
    for (const s of [...u.projectiles]) this._utDropProjectile(s);
    this.stride = null;
    u.sub = sub;
    u.place = sub.place;
    this._utRefreshRooms();
    this._utListenerMix();
  },
  // Back on the ground where you are (u.area, this.playerPos).
  _uaLeaveSub() {
    const u = this.ut;
    u.sub = null;
    u.place = 'world';
    this.stride = null;
    this._utRefreshRooms();
    this._utListenerMix();
  },
  // A drive's end, a cave's hole and the Edge's door set you down in another part of the world, away
  // from any enemy, with a few safe seconds (the island lift's grace).
  // (9.0.1, Russell, 10 December 2026) `onward`: the Edge's door, a finished drive and a cave's hole take
  // you on, to a random part of the world, never back to a safe zone and not to the area you came to them
  // from, or you would get no further. In a small Chaos world that can leave little: then a road or a cave mouth on foot, then
  // the area you came from; a safe zone only when the world holds nothing else.
  _uaSetDown(from, { onward = false, cameFrom = null } = {}) {
    const u = this.ut; const w = u.world;
    let spot = null;
    const tiers = [(x) => x !== from && !NO_START.includes(x.kind)];
    if (onward) {
      const on = (x) => x !== from && x.kind !== 'edge' && x.kind !== 'event';
      tiers.splice(0, 1, (x) => on(x) && x !== cameFrom && !NO_START.includes(x.kind), (x) => on(x) && x !== cameFrom, on);
    }
    for (const ok of tiers) {
      for (const a of shuffle(w.areas.filter(ok))) {
        const enemies = u.enemies.filter((e) => e.area === a).map((e) => [this._utEnemyPos(e), 0]);
        const pos = this._uaClearSpotIn(a, enemies);
        if (pos) { spot = { area: a, pos }; break; }
      }
      if (spot) break;
    }
    if (!spot) spot = this._uaStartSpot();
    this.playerPos = [...spot.pos];
    u.area = spot.area;
    this._uaLeaveSub();
    u.safe = Math.max(u.safe, ARRIVE_SAFE);
    const m = AREAS[spot.area.kind];
    if (m && m.entered) m.entered(this, spot.area);
    return spot;
  },
};
