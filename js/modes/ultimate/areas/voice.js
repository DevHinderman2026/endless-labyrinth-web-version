// Ultimate Mode: a voice area (web 9.0.0), Find the Voice as an area.
//
// Russell's decisions (9 December 2026): the guide calls from somewhere in the area
// and keeps calling until you reach her, within two steps: one chime, a find, and she
// calls from somewhere new. Each find scores; after three finds a bonus, and the
// guide falls silent for that world. Always one creature. A catch costs health, as
// any hit.
//
// As in Find the Voice (js/modes/findvoice.js, whose sounds and guide these are): the
// floor is concrete with broken glass over parts of it; the creature is blind and
// hunts by sound: step on glass and it charges you, growling, for as long as you are
// on glass and one second after (9.1.31, as there; three, and never less than five in all, until then); then it stands
// where it is, breathing. After a catch it is thrown back to a far-off spot. A voice
// area is always walled with doorways. The laser has no use here: the attack fires
// nothing and wastes no ammo.

import { CELL, key, cellOf, posOf } from '../world.js';
import { aliasRecording } from '../../events/sounds.js';
import { getGuideCall, guideVoiceReady, guideRunStarts, guideRunEnds, sayLocatable } from '../../findvoice-guide.js';
import { PAY, STEP, uniform, randint, choice, dist2, clamp, perSecond, clearSpot, insideOf, had } from './common.js';

export const FV_CHIME = 'evt_chime_clear';
export const FV_GUIDE_BEACON = 'event_beacon_shimmer';
export const FV_GROWL = 'evt_monster_growl';
export const FV_BREATH = 'evt_beast_breathing';
export const FV_STEPS_GLASS = ['ut_glass_step_1', 'ut_glass_step_2', 'ut_glass_step_3', 'ut_glass_step_4'];
export const FV_STEPS_STONE = ['step_stone_1', 'step_stone_2', 'step_stone_3', 'step_stone_4'];
export const VOICE_FINDS = 2;                   // then the bonus, and she falls silent for that world (10.1.0, the smaller areas: 3 until then)
export const VOICE_REACH = 2 * STEP;            // within two steps of her is reaching her
export const VOICE_FROM = [12.0, 27.0];         // she calls from this far from you (10.1.0, the smaller areas: [15.0, 40.0] until then)
export const VOICE_APART = 12.0;                // and at least this far from the creature (10.1.0, the smaller areas: 15.0 until then)
export const VOICE_LEVEL = 1.0;
export const VOICE_RANGE = 48.0;
export const VOICE_FLOOR = 0.15;
export const VOICE_SEND = 0.22;
export const VOICE_CALL_GAP = [1.0, 2.0];
export const VOICE_FALLBACK_GAP = [2.2, 3.2];
export const VOICE_LOAD_WAIT = 2.0;
export const VOICE_PAUSE = 0.5;                 // the quiet after the chime before she calls again
export const VOICE_CHIME_LEVEL = 0.9;
export const VOICE_CHARGE = perSecond(220);     // the creature, charging (your run is 280 steps a minute)
export const VOICE_CHARGE_TAIL = 1.0;
export const VOICE_CHARGE_MIN = 0.0;
export const VOICE_CATCH = 1.5;
export const VOICE_THROW_FAR = 24.0;     // (10.1.0, the smaller areas: 30.0 until then)
export const VOICE_GLASS_CLEAR = 15.0;          // no glass this near where the creature rests (10.1.0, the smaller areas: 24.0 until then)
export const VOICE_PATCHES = [2, 3];     // (10.1.0, the smaller areas: [4, 6] until then)
export const VOICE_PATCH_SIZE = [2, 6];
export const VOICE_MOAT_CHANCE = 0.3;
export const VOICE_MOAT_RADIUS = 8.3;
export const VOICE_CREATURE_RANGE = 60.0;
export const VOICE_STEP_GAIN = 0.9;

export default {
  kind: 'voice',

  // (9.0.4) Its main goal done: the compass and the report no longer lead you here this world.
  finished(g, a) { return !!a.x.silent; },

  setup(g, a, air) {
    // Its air: an event background no safe zone of this world has, in the battle arena's echo.
    const stem = air.backgrounds.length ? air.pick(air.backgrounds) : null;
    a.ambience = stem ? (aliasRecording(g.audio, stem, `event_amb_file_${stem}`) || null) : null;
    a.room = 'battle'; a.stretch = 1.0;     // (10.0.15: as its own mode; 1.4 until then)
    const x = a.x;
    x.finds = 0; x.silent = false;
    x.creature = { pos: clearSpot(a, [], 0, 9.0), charge: 0, onGlassTail: 0, walked: 0, voice: null, note: null };
    // Broken glass: a few patches of squares, never near where the creature rests.
    x.glass = new Set();
    const n = randint(VOICE_PATCHES[0], VOICE_PATCHES[1]);
    for (let i = 0; i < n; i++) {
      let [cx, cy] = cellOf(clearSpot(a, [[x.creature.pos, VOICE_GLASS_CLEAR]], 0, 6.0));
      for (let k = randint(VOICE_PATCH_SIZE[0], VOICE_PATCH_SIZE[1]); k > 0; k--) {
        if (cx >= a.x0 + 1 && cx <= a.x1 - 1 && cy >= a.y0 + 1 && cy <= a.y1 - 1 && dist2(posOf(cx, cy), x.creature.pos) >= VOICE_GLASS_CLEAR) x.glass.add(key(cx, cy));
        const [dx, dy] = choice([[1, 0], [-1, 0], [0, 1], [0, -1]]);
        cx += dx; cy += dy;
      }
    }
    x.guide = { pos: null, voice: null, beacon: null, wait: 0.8, until: 0, loadWait: 0, last: null };
    this._move(g, a, a.centre);
    try { guideRunStarts(); } catch (e) { /* the device's voice */ }
  },

  // She calls from somewhere new: a way off from `from`, away from the creature; now and then with glass all round her.
  _move(g, a, from) {
    const x = a.x; const gd = x.guide;
    let best = null;
    for (let i = 0; i < 80 && !best; i++) {
      const p = clearSpot(a, [[x.creature.pos, VOICE_APART]], 0, 6.0, 1);
      const d = dist2(p, from);
      if (d >= VOICE_FROM[0] && d <= VOICE_FROM[1] && dist2(p, x.creature.pos) >= VOICE_APART) best = p;
    }
    gd.pos = best || clearSpot(a, [[from, VOICE_FROM[0]]], 0, 6.0);
    if (Math.random() < VOICE_MOAT_CHANCE && dist2(gd.pos, x.creature.pos) >= VOICE_GLASS_CLEAR + VOICE_MOAT_RADIUS) {
      const [gx, gy] = cellOf(gd.pos);
      for (let cx = gx - 3; cx <= gx + 3; cx++) for (let cy = gy - 3; cy <= gy + 3; cy++) {
        if (cx < a.x0 + 1 || cx > a.x1 - 1 || cy < a.y0 + 1 || cy > a.y1 - 1) continue;
        if (dist2(posOf(cx, cy), gd.pos) <= VOICE_MOAT_RADIUS) x.glass.add(key(cx, cy));
      }
    }
  },

  _onGlass(a, pos) { const [cx, cy] = cellOf(pos); return a.x.glass.has(key(cx, cy)); },

  _guideLevel(g, a) { return g._utReach(a, a.x.guide.pos, VOICE_RANGE, VOICE_FLOOR) * VOICE_LEVEL; },

  update(g, a, dt, here) {
    const x = a.x; const gd = x.guide; const c = x.creature; const u = g.ut;
    // The guide: she calls, never the same phrase twice running, while you can hear her.
    if (gd.voice && !gd.voice.busy) gd.voice = null;
    if (gd.until > 0) gd.until -= dt;
    // (From a neighbouring area she is heard near the border, as its air is: she calls you in.)
    const heard = here || (u.place === 'world' && this._guideLevel(g, a) > 0.02);
    if (!x.silent && heard && !gd.voice && gd.until <= 0) {
      gd.wait -= dt;
      if (gd.wait <= 0) {
        const call = getGuideCall();
        if (!call.buffer && guideVoiceReady() && gd.loadWait < VOICE_LOAD_WAIT) { gd.loadWait += 0.05; gd.wait = 0.05; }
        else {
          gd.loadWait = 0;
          if (call.buffer) {
            g._uaQuiet(gd, 'beacon');
            const name = g._uaBuffer(`ua_guide_${call.id !== null && call.id !== undefined ? call.id : 'call'}`, call.buffer);
            // (Only her latest call is kept in the sound engine, as in Find the Voice.)
            if (g.uaGuideLast && g.uaGuideLast !== name) { g.audio.buffers.delete('dry:' + g.uaGuideLast); g.audio.entries.delete(g.uaGuideLast); }
            g.uaGuideLast = name;
            gd.voice = g._utPlay(name, gd.pos, { volume: 0.0, send: VOICE_SEND, keep: true });
            gd.fallback = false;      // (10.0.22: her voice again, so the beacon that stood in for it stops)
            gd.wait = uniform(VOICE_CALL_GAP[0], VOICE_CALL_GAP[1]);
          } else {
            sayLocatable(g.tts, call.text);     // (heard whatever the Speech setting: she is found by it)
            gd.until = 0.6 + call.text.length * 0.065;
            gd.fallback = true;
            gd.wait = uniform(VOICE_FALLBACK_GAP[0], VOICE_FALLBACK_GAP[1]);
          }
        }
      }
    }
    // Reaching her: one chime, a find, and she calls from somewhere new; the third find is the last.
    if (here && !x.silent && dist2(gd.pos, g.playerPos) <= VOICE_REACH) {
      if (gd.voice) { gd.voice.fadeout(120); gd.voice = null; }
      g._uaQuiet(gd, 'beacon');
      g._uaShot(FV_CHIME, gd.pos, VOICE_CHIME_LEVEL, { keep: true });
      x.finds += 1;
      g._uaPay(`voice:${a.id}:${x.finds}`, PAY.find);
      if (x.finds >= VOICE_FINDS) { x.silent = true; g._uaPay(`voice:${a.id}:all`, PAY.thirdFind); }
      else { this._move(g, a, g.playerPos); gd.wait = VOICE_PAUSE; gd.until = 0; gd.fallback = false; }
    }
    // The creature: it charges while you are on glass, and a while after; then it stands, breathing.
    if (here && this._onGlass(a, g.playerPos) && u.safe <= 0) { c.onGlassTail = VOICE_CHARGE_TAIL; if (c.charge <= 0) c.charge = VOICE_CHARGE_MIN; }
    else if (c.onGlassTail > 0) c.onGlassTail -= dt;
    if (c.charge > 0) c.charge -= dt;
    const charging = here && (c.charge > 0 || c.onGlassTail > 0);
    c.charging = charging;
    if (!charging) return;
    const dx = g.playerPos[0] - c.pos[0]; const dy = g.playerPos[1] - c.pos[1]; const d = Math.hypot(dx, dy);
    const go = Math.min(d, VOICE_CHARGE * dt);
    if (d > 1e-6) { c.pos = [c.pos[0] + dx / d * go, c.pos[1] + dy / d * go]; c.walked += go; }
    if (c.walked >= STEP) {
      c.walked -= STEP;
      const bank = had(g.audio, FV_STEPS_STONE);
      if (bank.length) g._uaShot(choice(bank), c.pos, g._utReach(a, c.pos, VOICE_CREATURE_RANGE) * VOICE_STEP_GAIN);
    }
    if (dist2(c.pos, g.playerPos) < VOICE_CATCH && g._uaTouch('creature')) {
      if (!g._uaAlive(u)) return;
      // Thrown back to a far-off spot; it stands there, breathing.
      c.pos = clearSpot(a, [[g.playerPos, VOICE_THROW_FAR]], 0, 6.0);
      c.charge = 0; c.onGlassTail = 0; c.charging = false;
    }
  },

  sounds(g, a) {
    const x = a.x; const gd = x.guide; const c = x.creature;
    if (gd.voice) g._utFollow(gd.voice, gd.pos, this._guideLevel(g, a));
    // Her beacon, only while the device's voice speaks for her.
    g._uaLoop(gd, 'beacon', FV_GUIDE_BEACON, gd.pos, gd.fallback && !x.silent ? this._guideLevel(g, a) * 0.7 : 0);
    const want = c.charging ? FV_GROWL : FV_BREATH;
    const name = aliasRecording(g.audio, want, `event_beacon_hazard_file_${want}`) || want;
    if (c.note !== name) { g._uaQuiet(c, 'voice', 150); c.note = name; }
    g._uaLoop(c, 'voice', name, c.pos, g._utReach(a, c.pos, VOICE_CREATURE_RANGE) * (c.charging ? 1.0 : 0.6));
  },

  stepSound(g, a) {
    if (!this._onGlass(a, g.playerPos)) return null;
    const bank = had(g.audio, FV_STEPS_GLASS);
    return bank.length ? choice(bank) : null;
  },

  attack() { return true; },     // (11.9.0: the laser has no use here, and makes no click: see ../../abyss.js)
  dangers(g, a) { return [[a.x.creature.pos, 9.0], ...[...a.x.glass].map((k) => [posOf(...k.split(',').map(Number)), 0])]; },
  nearby(g, a) { return a.x.silent ? [] : [{ name: 'the voice', pos: a.x.guide.pos }]; },
  stop() { try { guideRunEnds(); } catch (e) { /* nothing held */ } },
};
