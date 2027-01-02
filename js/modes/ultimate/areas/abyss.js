// Ultimate Mode: an abyss (web 9.0.0), The Abyss as an area.
//
// Russell's decisions (9 December 2026): three to five glass cases, each scored for
// points when smashed; a catch costs health, as any hit; no case clock; the creatures
// cannot be shot (two early in a run, six at its peak: an abyss here is only 33 steps
// across); lightning as in the mode. Never endless: one bounded area, walled, with
// doorways to its neighbours, so there is always a way out (tests/web900.mjs checks
// that every abyss can be left).
//
// The whole floor is broken glass, the air is the abyss's howling wind with no echo,
// and the creatures and the lightning are The Abyss's (areas/creatures.js). The cases
// hum, knock and chime as Ultimate Mode's cases do; smashing one brings no chasers,
// but it is loud: the nearest creatures that hear it charge. Elsewhere in an abyss the
// attack fires nothing and wastes no ammo.

import { aliasRecording } from '../../events/sounds.js';
import { PAY, randint, choice, byClimb, clearSpot, boundsOf, had } from './common.js';
import { AB_BACKGROUND, AB_STEPS_GLASS, makeField, fieldStep, fieldSmash, fieldUpdate, fieldSounds } from './creatures.js';

export const ABYSS_CASES = [2, 3];     // (10.1.0, the smaller areas: [3, 5] until then)
export const ABYSS_CREATURES = [1, 3];          // early in a run, and at its peak (10.1.0, the smaller areas: [2, 6] until then)
export const ABYSS_CASE_APART = 14.0;     // (10.1.0, the smaller areas: 18.0 until then)

export default {
  kind: 'abyss',

  // (9.0.4) Its main goal done: the compass and the report no longer lead you here this world.
  finished(g, a) { return !!a.x.cases && a.x.cases.every((c) => c.smashed); },

  setup(g, a) {
    const u = g.ut;
    a.ambience = aliasRecording(g.audio, AB_BACKGROUND, `event_amb_file_${AB_BACKGROUND}`);
    a.room = null;                      // open air: nothing bounces back
    a.steps = had(g.audio, AB_STEPS_GLASS).length ? AB_STEPS_GLASS : a.steps;
    const x = a.x;
    x.cases = [];
    const n = randint(ABYSS_CASES[0], ABYSS_CASES[1]);
    for (let i = 0; i < n; i++) {
      const pos = clearSpot(a, x.cases.map((c) => c.pos), ABYSS_CASE_APART, 9.0);
      const c = { area: a, pos, voice: null, near: false, smashed: false, credit: 0, own: true, id: i };
      x.cases.push(c); u.cases.push(c);
    }
    x.field = makeField(boundsOf(a, 1.5), byClimb(g, ABYSS_CREATURES[0], ABYSS_CREATURES[1]), x.cases.map((c) => [c.pos, 15.0]));
  },

  _level(g, a) { return (pos, range, floor = 0) => g._utReach(a, pos, range, floor); },

  update(g, a, dt, here) {
    // The abyss lives only while you are in it: its lightning and its creatures wait for you.
    if (!here) return;
    fieldUpdate(g, a.x.field, dt, this._level(g, a));
  },

  sounds(g, a) {
    const u = g.ut;
    fieldSounds(g, a.x.field, this._level(g, a), u.place === 'world' && u.area === a);
  },

  stepped(g, a) { fieldStep(g, a.x.field, g.strideStepping === 'up' && !!g.stride); },

  // One of its cases, smashed: its points, once; and the creatures that hear it.
  smashed(g, a, c) {
    const paid = g._uaPay(`abyss:${a.id}:${c.id}`, PAY.abyssCase);
    const got = Math.round(PAY.abyssCase * g._utMultiplier());
    g.ut.lastCase = { kind: 'abyss', came: 0 };
    // The voice says what it gave: its points. (9.1.48: in a Chaos world nothing, as in Chaos's abyss levels since 9.1.47.)
    if (paid && !g.ut.chaos) g.tts.speak(`${got} ${got === 1 ? 'point' : 'points'}.`, { interrupt: true });
    fieldSmash(g, a.x.field, c.pos, (pos) => g._utReach(a, pos, 120));
  },

  attack() { return true; },     // (11.9.0: the laser has no use here, and makes no click: see ../../abyss.js)
  dangers(g, a) { return [...a.x.field.creatures.map((c) => [c.pos, 9.0]), ...a.x.cases.filter((c) => !c.smashed).map((c) => [c.pos, 0])]; },
};
