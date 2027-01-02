// Ultimate Mode: a museum (web 9.0.0), The Museum as an area.
//
// Russell's decisions (9 December 2026): a short museum of two or three memories. It
// holds the soul of one of the safe zones' characters (never the one whose safe zone
// is in the same world), and plays that character's own world, softly, in a great
// hall's echo. Each memory scores; finding them all frees the soul, for a bonus. You
// may walk out at any time. A fall into a pool costs health, as any hit: the character
// cries out, the voice says the health left, you are set back beside the pool, and the
// museum goes on. The creatures are exactly the Museum's: they wake on noise, shove
// you, and calm down; the laser does nothing to them (one early in a run, two at its
// peak). The clocks wait while the character tells you a story line and you stand
// within three steps of where they speak from.
//
// As in The Museum (js/modes/museum.js, whose sounds and lines these are): each memory
// is a little tune of a music box that loops where it lies, one at a time, the nearest
// first; some are locked in glass cases (smashing one is noise: the creatures charge
// for three seconds, and its broken glass wakes them again underfoot); about one in
// four is fiery: a firework bursts on your left or right, and every step you then take
// pops a spark just ahead of you, the creatures charging until the last has popped.
// The pools bubble where they lie, the nearest two; the character warns you when the
// step straight ahead would take you in; a running step stops once at the edge. A
// creature that reaches you knocks you toward the nearest pool and leaves you a step
// from its edge, facing it; then it calms down and walks off, and the others lose your
// trail for a moment. A museum is always walled with doorways.

import { CELL, posOf } from '../world.js';
import { aliasRecording, addMade } from '../../events/sounds.js';
import { castList } from '../cast.js';
import { sayLocatable } from '../../findvoice-guide.js';
import { RULES } from '../../../sound-rules.js';
import { PAY, STEP, rand, uniform, randint, choice, dist2, lerp, clamp, perSecond, pointToSegment, byClimb, clearSpot, boundsOf, insideOf, had } from './common.js';
import { AB_IDLE, AB_GROWL, AB_ROAR } from './creatures.js';

export const LINES_URL = 'js/data/museum-lines.json';
export const MU_POOL = 'mu_pool';
export const MU_STAMP = 'mu_stamp';
export const MU_FIREWORKS = [['mu_firework_1', 0.15], ['mu_firework_2', 0.30], ['mu_firework_3', 0.17], ['mu_firework_4', 0.82]];
export const MU_SPLASH = 'evt_water_splash';
export const MU_STEPS = ['step_stone_1', 'step_stone_2', 'step_stone_3', 'step_stone_4'];
export const MUSEUM_MEMORIES = [2, 2];     // (10.1.0, the smaller areas: [2, 3] until then)
export const MUSEUM_CREATURES = [1, 1];         // early in a run, and at its peak (10.1.0, the smaller areas: [1, 2] until then)
export const MUSEUM_POOLS = 2;     // (10.1.0, the smaller areas: 3 until then)
export const MUSEUM_AIR = 0.6;                  // the character's world, softly
export const MU_CASE_SHARE = 1 / 3;
export const MU_FIERY_SHARE = 1 / 4;
export const MU_TAKE = 3.5;
export const MU_MEMORY_APART = 15.0;     // (10.1.0, the smaller areas: 18.0 until then)
export const MU_TUNE_RANGE = 90.0;
export const MU_TUNE_GAIN = 0.7;
export const MU_TUNE_FLOOR = 0.25;
export const MU_POOL_R = [3.0, 4.5];
export const MU_POOL_NEAR_MEMORY = [6.0, 9.0];
export const MU_GUARD_CHANCE = 0.35;
export const MU_PATH = 2.5;
export const MU_POOL_RANGE = 30.0;
export const MU_POOL_GAIN = 0.45;
export const MU_POOLS_HEARD = 2;
export const MU_WARN = STEP + 0.5;
export const MU_WARN_AGAIN = 6.0;
export const MU_STRAIGHT_ON = 30 * Math.PI / 180;
export const MU_POOL_OUT = 6.0;                 // two steps from the edge: where a fall sets you back
export const MU_POOL_SAFE = 3.0;
export const MU_CHARGE = perSecond(220);
export const MU_CALM = perSecond(60);
export const MU_SMASH_CHARGE = 3.0;
export const MU_GLASS_CHARGE = 2.0;
export const MU_CATCH = 1.5;
export const MU_SHOVE_STEPS = 3;
export const MU_SHOVE_EVERY = 0.14;
export const MU_KNOCK_FROM_EDGE = 3.0;
export const MU_LOST = 3.0;
export const MU_CALM_AWAY = 30.0;
export const MU_CREATURE_RANGE = 54.0;
export const MU_IDLE_GAIN = 0.5;
export const MU_STEP_GAIN = 0.9;
export const MU_FIRE_SIDE = 3.0;
export const MU_SPARKS = [4, 12];
export const MU_POP_AHEAD = 1.5;
export const MU_WARN_AFTER = 0.5;
export const MU_STORY_AFTER = 3.0;
export const MU_VOICE_RANGE = 90.0;
export const MU_VOICE_FLOOR = 0.45;
export const MU_VOICE_SEND = 0.25;
export const MU_WAIT_VOICE = 2.0;
export const MUSEUM_STORY_NEAR = 9.0;           // three steps (ultimate.js STORY_NEAR)
const RATE = 44100;

// ---- the characters' lines (the Museum's own file, read here once more)
let lines = null; let loading = null;
export function setLines(doc) {
  lines = new Map();
  for (const l of (doc && doc.lines) || []) {
    if (!lines.has(l.character)) lines.set(l.character, {});
    const k = lines.get(l.character);
    (k[l.type] = k[l.type] || []).push({ id: l.id, text: l.text, phonemes: l.phonemes, n: l.n });
  }
  for (const k of lines.values()) if (k.memory) k.memory.sort((p, q) => p.n - q.n);
  return lines;
}
export function loadLines() {
  if (!loading) loading = fetch(LINES_URL).then((r) => (r.ok ? r.json() : null)).then((d) => (d ? setLines(d) : null)).catch(() => null);
  return loading;
}

// ---- the tunes: a few notes of a music box, made by the game, as the Museum makes them
const SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
export function dealTunes(n) {
  const seen = new Set(); const out = [];
  for (let tries = 0; out.length < n && tries < 500; tries++) {
    const notes = [randint(0, 4)];
    const len = randint(3, 5);
    while (notes.length < len) notes.push(clamp(notes[notes.length - 1] + choice([-2, -1, 1, 2, 3]), 0, SCALE.length - 1));
    const k = notes.join(',');
    if (seen.has(k)) continue;
    seen.add(k); out.push(notes);
  }
  return out;
}
export function tuneSound(notes, gap = 0.26, rest = 1.1) {
  const n = Math.floor(RATE * (gap * notes.length + rest));
  const L = new Float64Array(n);
  notes.forEach((k, i) => {
    const hz = SCALE[k]; const at = Math.floor(RATE * gap * i);
    const m = Math.min(n - at, Math.floor(RATE * 0.9));
    for (let j = 0; j < m; j++) {
      const t = j / RATE;
      const env = Math.min(1, t / 0.003) * Math.exp(-t / 0.28);
      L[at + j] += (Math.sin(2 * Math.PI * hz * t) + 0.3 * Math.sin(4 * Math.PI * hz * t) * Math.exp(-t / 0.08) + 0.12 * Math.sin(6 * Math.PI * hz * t)) * env * 0.28 * 32768;
    }
  });
  return [L, Float64Array.from(L)];
}

const tuneName = (i) => `ua_tune_${i}`;

export default {
  kind: 'museum',

  // (9.0.4) Its main goal done: the compass and the report no longer lead you here this world.
  finished(g, a) { return g.ut.paid.has(`museum:${a.id}:soul`); },
  makeSounds() { if (typeof fetch === 'function' && typeof window !== 'undefined') loadLines(); },

  setup(g, a) {
    const u = g.ut; const x = a.x;
    a.room = 'hall'; a.stretch = 1.0; a.airGain = MUSEUM_AIR; a.ambience = null;
    // The memories, the pools round them, and where the creatures sleep.
    x.memories = [];
    const n = randint(MUSEUM_MEMORIES[0], MUSEUM_MEMORIES[1]);
    for (let i = 0; i < n; i++) x.memories.push({ id: i, pos: clearSpot(a, x.memories.map((m) => m.pos), MU_MEMORY_APART, 9.0), inCase: rand() < MU_CASE_SHARE, fiery: rand() < MU_FIERY_SHARE, taken: false, voice: null });
    x.pools = [];
    const fits = (pos, r) => insideOf(a, pos, r + 9.0) && x.pools.every((q) => dist2(pos, q.pos) > q.r + r + 2 * MU_PATH + 1) && x.memories.every((m) => dist2(pos, m.pos) > r + MU_PATH + 0.5);
    for (const m of x.memories) {
      if (x.pools.length >= MUSEUM_POOLS || rand() > MU_GUARD_CHANCE) continue;
      for (let i = 0; i < 40; i++) {
        const r = uniform(...MU_POOL_R); const ang = uniform(0, Math.PI * 2); const d = r + uniform(...MU_POOL_NEAR_MEMORY);
        const pos = [m.pos[0] + Math.sin(ang) * d, m.pos[1] - Math.cos(ang) * d];
        if (fits(pos, r)) { x.pools.push({ pos, r, voice: null }); break; }
      }
    }
    for (let i = 0; x.pools.length < MUSEUM_POOLS && i < 600; i++) {
      const r = uniform(...MU_POOL_R); const b = boundsOf(a, r + 9.0);
      const pos = [uniform(b.x0, b.x1), uniform(b.y0, b.y1)];
      if (fits(pos, r) && x.memories.every((m) => dist2(pos, m.pos) > r + MU_POOL_NEAR_MEMORY[0])) x.pools.push({ pos, r, voice: null });
    }
    x.creatures = [];
    for (let k = byClimb(g, MUSEUM_CREATURES[0], MUSEUM_CREATURES[1]); k > 0; k--) {
      const pos = clearSpot(a, [...x.memories.map((m) => [m.pos, 12.0]), ...x.pools.map((p) => [p.pos, p.r + 5.0]), ...x.creatures.map((c) => [c.pos, 15.0])], 0, 6.0);
      x.creatures.push({ pos, mode: 'sleep', charge: 0, dir: [0, 1], calmTo: null, walked: 0, voice: null, note: null });
    }
    // A memory in a glass case: one of Ultimate Mode's cases, the museum's own.
    for (const m of x.memories) if (m.inCase) { m.box = { area: a, pos: m.pos, voice: null, near: false, smashed: false, credit: 0, own: true, memory: m }; u.cases.push(m.box); }
    x.sp = { queue: [], cur: null, voice: null, until: 0, waitSince: 0 };
    x.found = 0; x.freed = false; x.introSaid = false;
    x.firework = null; x.sparksLeft = 0; x.pendingStory = null; x.storyIn = 0; x.storyLater = null; x.warnIn = 0; x.warnLine = null;
    x.lost = 0; x.shove = null; x.shoveGrace = 0; x.warnCool = 0; x.warnNear = false; x.edgeStop = null; x.takenTune = null;
    x.ch = null; x.lines = null;
  },

  // Its character: any who is not this world's safe zone character; their world is its air.
  ready(g, a) {
    const u = g.ut; const x = a.x;
    const all = (castList() || []).filter((c) => !lines || lines.has(c.id));
    const pool = all.filter((c) => !(u.castHere && u.castHere.has(c.id)));
    x.ch = (pool.length ? choice(pool) : all[0]) || null;
    x.lines = x.ch && lines ? lines.get(x.ch.id) || null : null;
    const stems = ((x.ch && x.ch.backgrounds) || []).filter((s) => g.audio.has(s));
    const stem = stems.length ? choice(stems) : (g.audio.has('evt_amb_cathedral') ? 'evt_amb_cathedral' : null);
    a.ambience = stem ? aliasRecording(g.audio, stem, `event_amb_file_${stem}`) : null;
    const tunes = dealTunes(x.memories.length);
    x.memories.forEach((m, i) => {
      m.tune = tuneName(i);
      addMade(g.audio, m.tune, tuneSound(tunes[i] || [0, 2, 4]));
      if (g.audio._releaseWets) g.audio._releaseWets(m.tune);
      RULES.ROOMS[m.tune] = ['hall', 'battle', 'cathedral'];
    });
  },

  // ---------------------------------------------------------------- the character
  _line(x, kind, n = null) {
    const list = (x.lines && x.lines[kind]) || [];
    if (!list.length) return null;
    if (n !== null) return list[Math.min(list.length, Math.max(1, n)) - 1];
    const pool = list.length > 1 ? list.filter((l) => l !== x.sp['last_' + kind]) : list;
    const ln = choice(pool);
    x.sp['last_' + kind] = ln;
    return ln;
  },
  // A line for them to say from `pos`: in its turn, or `now` (what they were saying stops; a story cut short is told again after).
  _say(g, a, ln, pos, { now = false, story = false, after = null } = {}) {
    if (!ln) { if (after) after(); return; }
    const sp = a.x.sp;
    const item = { ln, pos: [...pos], story, after };
    if (!now) { sp.queue.push(item); return; }
    const cut = sp.cur && sp.cur.story && (sp.voice || sp.until > 0) ? sp.cur : null;
    if (sp.voice) { sp.voice.fadeout(80); sp.voice = null; }
    // (10.0.22: what was to follow a line cut short, such as your health after a cry, follows this one instead)
    const owed = !cut && sp.cur ? sp.cur.after : null;
    if (owed) item.after = () => { owed(); if (after) after(); };
    sp.until = 0; sp.cur = null;
    sp.queue.unshift(item);
    if (cut) sp.queue.splice(1, 0, cut);
  },
  _talking(x) { return !!(x.sp.voice && x.sp.voice.busy) || x.sp.until > 0; },
  _storyHeld(x) { const sp = x.sp; return (sp.cur && sp.cur.story && this._talking(x)) || sp.queue.some((q) => q.story) || x.storyIn > 0 || !!x.pendingStory || !!(x.takenTune && x.takenTune.busy); },
  telling(g, a) { const sp = a.x.sp; return !!(sp.cur && sp.cur.story && this._talking(a.x) && dist2(sp.cur.pos, g.playerPos) <= MUSEUM_STORY_NEAR); },

  _speak(g, a, dt, here) {
    const x = a.x; const sp = x.sp;
    if (sp.voice && !sp.voice.busy) sp.voice = null;
    if (sp.until > 0) sp.until -= dt;
    if (this._talking(x)) return;
    if (sp.cur) { const it = sp.cur; sp.cur = null; try { g._utCastVoices().done(it.ln); } catch (e) { /* nothing held */ } if (it.after) it.after(); }
    if (!here || !sp.queue.length) return;
    const it = sp.queue[0]; const ln = it.ln;
    let muted = false;
    try { muted = !!(g.tts && g.tts.muted && g.tts.muted()); } catch (e) { muted = false; }
    const cv = g._utCastVoices();
    if (!muted && cv.has(ln)) {
      const buf = cv.peek(ln);
      if (buf) {
        const name = g._uaBuffer(`ua_mu_${ln.id}`, buf);
        if (g.uaMuLast && g.uaMuLast !== name) { g.audio.buffers.delete('dry:' + g.uaMuLast); g.audio.entries.delete(g.uaMuLast); }
        g.uaMuLast = name;
        sp.voice = g._utPlay(name, it.pos, { volume: 0.0, send: MU_VOICE_SEND, keep: true });
        sp.waitSince = 0; sp.queue.shift(); sp.cur = it;
        return;
      }
      const now = performance.now();
      if (!sp.waitSince || sp.waitFor !== ln.id) { sp.waitSince = now; sp.waitFor = ln.id; }
      if (!cv.failed(ln) && now - sp.waitSince < MU_WAIT_VOICE * 1000) return;
    }
    sp.waitSince = 0;
    if (muted) g.tts.speak(ln.text, { interrupt: false }); else sayLocatable(g.tts, ln.text);
    sp.until = 0.6 + ln.text.length * 0.065;
    sp.queue.shift(); sp.cur = it;
  },

  // ---------------------------------------------------------------- the memories
  _target(g, a) {
    let best = null;
    for (const m of a.x.memories) if (!m.taken && (!best || dist2(m.pos, g.playerPos) < dist2(best.pos, g.playerPos))) best = m;
    return best;
  },

  // A memory found: its tune once, whole; its points; and the character remembers.
  _take(g, a, m, smashed = false) {
    const x = a.x;
    m.taken = true;
    g._uaQuiet(m, 'voice', 150);
    x.found += 1;
    x.takenTune = g._uaShot(m.tune, smashed ? m.pos : g._uaAhead(), 1.0, { keep: true });     // (11.5.2: in front of you, as in The Museum)
    g._uaPay(`museum:${a.id}:${m.id}`, PAY.memory);
    const story = this._line(x, 'memory', x.found);
    const tell = () => this._say(g, a, story, m.pos, { story: true, after: () => this._afterStory(g, a, m) });
    if (m.fiery) {
      // The firework, bursting on your left or right; its sparks wait for your steps.
      const [name, burst] = choice(MU_FIREWORKS);
      const side = rand() < 0.5 ? -1 : 1; const f = g._utForward();
      g._uaShot(name, [g.playerPos[0] - f[1] * side * MU_FIRE_SIDE, g.playerPos[1] + f[0] * side * MU_FIRE_SIDE], 1.0, { keep: true });
      x.firework = { t: 0, burst };
      const before = x.pendingStory; x.pendingStory = before ? () => { before(); tell(); } : tell;     // (10.0.22: a second fiery memory does not lose the first one's story)
      g.stride = null;
      x.warnLine = this._line(x, 'fiery'); x.warnIn = x.warnLine ? MU_WARN_AFTER : 0;
      return;
    }
    if (smashed) { const before = x.storyLater; x.storyLater = before ? () => { before(); tell(); } : tell; x.storyIn = MU_STORY_AFTER; return; }
    tell();
  },

  // Once a memory's story is told: with the last one, the soul is freed.
  _afterStory(g, a, m) {
    const x = a.x;
    if (x.freed || x.found < x.memories.length) return;
    x.freed = true;
    g._uaPay(`museum:${a.id}:soul`, PAY.soul);
    this._say(g, a, this._line(x, 'goodbye'), m.pos);
  },

  // ---------------------------------------------------------------- the pools
  // Whether a step from p to q goes into a pool: the pool, or null. `straight`: only one you head straight at.
  _poolOn(x, p, q, straight = false) {
    const sx = q[0] - p[0]; const sy = q[1] - p[1]; const sl = Math.hypot(sx, sy) || 1;
    for (const o of x.pools) {
      if (pointToSegment(o.pos, p, q) >= o.r) continue;
      if (straight) { const cx = o.pos[0] - p[0]; const cy = o.pos[1] - p[1]; const cl = Math.hypot(cx, cy) || 1; if ((sx * cx + sy * cy) / (sl * cl) < Math.cos(MU_STRAIGHT_ON)) continue; }
      return o;
    }
    return null;
  },
  _warn(g, a) { const x = a.x; this._say(g, a, this._line(x, 'pool'), (this._target(g, a) || { pos: g.playerPos }).pos, { now: true }); x.warnCool = MU_WARN_AGAIN; x.warnNear = true; },

  // Into a pool: what any hit costs; set back two steps from its edge on the side you came from, facing away.
  _fall(g, a, pool, from) {
    const u = g.ut; const x = a.x;
    g.stride = null; x.shove = null; x.edgeStop = null;
    if (g.audio.has(MU_SPLASH)) g.audio.play(MU_SPLASH, { keep: true });
    if (!g._uaHurt('pool')) return;
    let ang = Math.atan2(from[1] - pool.pos[1], from[0] - pool.pos[0]);
    if (dist2(from, pool.pos) < 0.1) { const f = g._utForward(); ang = Math.atan2(-f[1], -f[0]); }
    let spot = null;
    for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) {
      const t = ang + k * Math.PI / 6;
      const p = [pool.pos[0] + Math.cos(t) * (pool.r + MU_POOL_OUT), pool.pos[1] + Math.sin(t) * (pool.r + MU_POOL_OUT)];
      if (!insideOf(a, p, 1.5) || x.pools.some((o) => dist2(p, o.pos) < o.r + 2.0)) continue;
      spot = p; break;
    }
    if (spot) { g.playerPos = spot; g._utFace(Math.atan2(spot[0] - pool.pos[0], -(spot[1] - pool.pos[1])), true); g._utListenerMix(); }
    x.lost = Math.max(x.lost, MU_POOL_SAFE); x.shoveGrace = Math.max(x.shoveGrace, MU_POOL_SAFE); x.warnCool = MU_WARN_AGAIN;
    u.safe = Math.max(u.safe, MU_POOL_SAFE);
    const words = `${u.hp} health.`;
    this._say(g, a, this._line(x, 'fell'), g.playerPos, { now: true, after: () => { if (g._uaAlive(u)) g.tts.speak(words, { interrupt: true }); } });
  },

  // ---------------------------------------------------------------- the creatures
  _wake(g, a, secs) {
    for (const c of a.x.creatures) {
      if (c.mode === 'calm') continue;
      if (c.mode !== 'charge') g._uaShot(AB_ROAR, c.pos, Math.max(0.35, g._utReach(a, c.pos, 120)), { keep: true });
      c.mode = 'charge';
      c.charge = Math.max(c.charge, secs);
    }
  },
  // Its next move toward a spot, going round any pool in its way; how far it went.
  _move(a, c, to, speed, dt) {
    const dx = to[0] - c.pos[0]; const dy = to[1] - c.pos[1]; const d = Math.hypot(dx, dy);
    if (d < 1e-6) return 0;
    const step = Math.min(d, speed * dt); const base = Math.atan2(dx, -dy);
    for (const turn of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6]) {
      const t = base + turn; const p = [c.pos[0] + Math.sin(t) * step, c.pos[1] - Math.cos(t) * step];
      if (!insideOf(a, p, 1.0) || a.x.pools.some((o) => dist2(p, o.pos) < o.r + 1.0)) continue;
      c.dir = [Math.sin(t), -Math.cos(t)]; c.pos = p;
      return step;
    }
    return 0;
  },
  // A creature that reaches you knocks you toward the nearest pool, to a step from its edge; with no
  // clear way to any pool, three steps the way it ran. Then it calms down and walks off.
  _shove(g, a, c) {
    const x = a.x; const p = g.playerPos;
    g.audio.play('player_hit', { keep: true });
    g.stride = null;
    let knock = null;
    for (const q of x.pools.slice().sort((m, n) => (dist2(p, m.pos) - m.r) - (dist2(p, n.pos) - n.r))) {
      const dx = p[0] - q.pos[0]; const dy = p[1] - q.pos[1]; const d = Math.hypot(dx, dy) || 1;
      const to = [q.pos[0] + dx / d * (q.r + MU_KNOCK_FROM_EDGE), q.pos[1] + dy / d * (q.r + MU_KNOCK_FROM_EDGE)];
      if (!insideOf(a, to, 1.0) || this._poolOn(x, p, to) || x.pools.some((o) => o !== q && dist2(to, o.pos) < o.r + MU_KNOCK_FROM_EDGE - 0.01)) continue;
      knock = { to, pool: q, t: 0 }; break;
    }
    x.shove = knock || { dir: [...c.dir], left: MU_SHOVE_STEPS, t: 0 };
    c.mode = 'calm'; c.charge = 0;
    c.calmTo = clearSpot(a, [[p, MU_CALM_AWAY], ...x.pools.map((o) => [o.pos, o.r + 4.0])], 0, 6.0);
    x.lost = MU_LOST; x.shoveGrace = MU_LOST;
  },
  _shoveStep(g, a, dt) {
    const x = a.x; const s = x.shove;
    s.t -= dt;
    if (s.t > 0) return;
    s.t = MU_SHOVE_EVERY;
    const from = [...g.playerPos];
    let to;
    if (s.to) { const d = dist2(from, s.to); const step = Math.min(STEP, d); to = d < 1e-6 ? [...s.to] : [from[0] + (s.to[0] - from[0]) / d * step, from[1] + (s.to[1] - from[1]) / d * step]; }
    else { const b = boundsOf(a, 1.5); to = [clamp(from[0] + s.dir[0] * STEP, b.x0, b.x1), clamp(from[1] + s.dir[1] * STEP, b.y0, b.y1)]; }
    const pool = this._poolOn(x, from, to);
    if (pool) { this._fall(g, a, pool, from); return; }
    if (dist2(from, to) > 0.2) { g.playerPos = to; g._utListenerMix(); const bank = had(g.audio, MU_STEPS); if (bank.length) g.audio.play(choice(bank)); this._underfoot(g, a, from); }
    if (s.to ? dist2(to, s.to) < 0.01 : (s.left -= 1) <= 0 || dist2(from, to) <= 0.2) {
      x.shove = null;
      // Left facing the pool it knocked you toward, with the character's cry.
      if (s.pool) { g._utFace(Math.atan2(s.pool.pos[0] - to[0], -(s.pool.pos[1] - to[1])), true); this._warn(g, a); }
    }
  },

  _underfoot(g, a, from) {
    const x = a.x;
    if (x.firework) return;
    for (const m of x.memories) {
      if (m.taken || m.inCase) continue;
      if (dist2(m.pos, g.playerPos) < MU_TAKE || pointToSegment(m.pos, from, g.playerPos) < MU_TAKE * 0.7) { this._take(g, a, m); return; }
    }
  },

  // ---------------------------------------------------------------- every frame
  // (9.1.9, Russell, 14 December 2026: "if you drop into the museum from the cave, there is no narrator".)
  // The characters' lines are fetched as the game opens (ultimate.js init) and again as a run begins; a world
  // made before they had arrived (the run's first world, at once) gave its museum a character with no lines,
  // and that museum stayed silent all world, however you came in. Its character's lines are taken the moment
  // they arrive (the character and the museum's air stay the ones chosen, unless that character has none).
  _ensureLines(g, a) {
    const x = a.x;
    if (x.lines || !lines) return;
    if (!(x.ch && lines.has(x.ch.id))) {
      const u = g.ut;
      const all = (castList() || []).filter((c) => lines.has(c.id));
      const pool = all.filter((c) => !(u.castHere && u.castHere.has(c.id)));
      x.ch = (pool.length ? choice(pool) : all[0]) || null;
    }
    x.lines = x.ch ? lines.get(x.ch.id) || null : null;
  },

  update(g, a, dt, here) {
    const u = g.ut; const x = a.x;
    this._ensureLines(g, a);
    this._speak(g, a, dt, here);
    if (!here) return;
    // (9.1.9) The introduction waits for a line to say; until now it was used up with nothing said.
    if (!x.introSaid && x.lines) { x.introSaid = true; const t = this._target(g, a); if (t) this._say(g, a, this._line(x, 'intro'), t.pos, { story: true }); }
    // A fiery memory's firework, the warning half a second into it, and a story that waits its few seconds.
    if (x.firework) { x.firework.t += dt; if (x.firework.t >= x.firework.burst) { x.firework = null; x.sparksLeft = randint(MU_SPARKS[0], MU_SPARKS[1]); } }
    if (x.warnIn > 0) { x.warnIn -= dt; if (x.warnIn <= 0 && x.warnLine) { this._say(g, a, x.warnLine, g.playerPos, { now: true }); x.warnLine = null; } }
    if (x.storyIn > 0) { x.storyIn -= dt; if (x.storyIn <= 0 && x.storyLater) { const f = x.storyLater; x.storyLater = null; f(); } }
    // The warning, when the step straight ahead would take you into a pool.
    x.warnCool = Math.max(0, x.warnCool - dt);
    const f = g._utForward(); const p = g.playerPos;
    const ahead = !!this._poolOn(x, p, [p[0] + f[0] * MU_WARN, p[1] + f[1] * MU_WARN], true);
    if (ahead && (!x.warnNear || x.warnCool <= 0) && !x.shove) this._warn(g, a);
    x.warnNear = ahead;
    if (x.shove) { this._shoveStep(g, a, dt); if (!g._uaAlive(u)) return; }
    // The creatures.
    x.lost = Math.max(0, x.lost - dt); x.shoveGrace = Math.max(0, x.shoveGrace - dt);
    const sparks = x.sparksLeft > 0 || !!x.firework;
    for (const c of x.creatures) {
      let moved = 0;
      if (c.mode === 'charge') {
        if (c.charge === Infinity) { if (!sparks) c.charge = 0; } else c.charge -= dt;
        if (c.charge <= 0) { c.mode = 'sleep'; c.charge = 0; }
        else if (x.lost <= 0 && !x.shove) moved = this._move(a, c, g.playerPos, MU_CHARGE, dt);
      } else if (c.mode === 'calm') {
        moved = c.calmTo ? this._move(a, c, c.calmTo, MU_CALM, dt) : 0;
        if (!c.calmTo || dist2(c.pos, c.calmTo) < 1.0 || moved === 0) { c.mode = 'sleep'; c.calmTo = null; }
      }
      c.walked += moved;
      if (c.walked >= STEP) { c.walked -= STEP; const bank = had(g.audio, MU_STEPS); if (bank.length) g._uaShot(choice(bank), c.pos, g._utReach(a, c.pos, MU_CREATURE_RANGE) * MU_STEP_GAIN * (c.mode === 'calm' ? 0.45 : 1)); }
    }
    if (!x.shove && x.shoveGrace <= 0 && u.safe <= 0) for (const c of x.creatures) if (c.mode === 'charge' && dist2(c.pos, g.playerPos) < MU_CATCH) { this._shove(g, a, c); break; }
  },

  sounds(g, a) {
    const u = g.ut; const x = a.x; const sp = x.sp;
    const here = u.place === 'world' && u.area === a;
    if (sp.voice && sp.cur) g._utFollow(sp.voice, sp.cur.pos, g._utReach(a, sp.cur.pos, MU_VOICE_RANGE, MU_VOICE_FLOOR));
    // One memory sounds at a time, the nearest still to find, and never over a story.
    const target = here && !this._storyHeld(x) ? this._target(g, a) : null;
    for (const m of x.memories) {
      if (m.taken || m.inCase) continue;
      g._uaLoop(m, 'voice', m.tune, m.pos, m === target ? g._utReach(a, m.pos, MU_TUNE_RANGE, MU_TUNE_FLOOR) * MU_TUNE_GAIN : 0);
    }
    // The pools: the nearest two bubble, each from its nearest edge.
    const order = x.pools.map((o) => [o, dist2(o.pos, g.playerPos) - o.r]).sort((m, n) => m[1] - n[1]);
    order.forEach(([o, edge], i) => {
      const dx = g.playerPos[0] - o.pos[0]; const dy = g.playerPos[1] - o.pos[1]; const d = Math.hypot(dx, dy) || 1;
      const at = [o.pos[0] + dx / d * Math.min(o.r, d), o.pos[1] + dy / d * Math.min(o.r, d)];
      g._uaLoop(o, 'voice', MU_POOL, at, here && i < MU_POOLS_HEARD && edge < MU_POOL_RANGE ? g._utReach(a, at, MU_POOL_RANGE) * MU_POOL_GAIN : 0);
    });
    for (const c of x.creatures) {
      const want = c.mode === 'charge' ? AB_GROWL : AB_IDLE;
      const name = aliasRecording(g.audio, want, `event_beacon_hazard_file_${want}`) || want;
      if (c.note !== name) { g._uaQuiet(c, 'voice', 150); c.note = name; }
      g._uaLoop(c, 'voice', name, c.pos, here ? g._utReach(a, c.pos, MU_CREATURE_RANGE) * (c.mode === 'charge' ? 1.0 : MU_IDLE_GAIN) : 0);
    }
  },

  // A running step that would take you into a pool stops you once at its edge; while a creature shoves you, you cannot walk.
  beforeStep(g, a, dir, k) {
    const x = a.x;
    if (x.shove) return false;
    if (k !== 'up' || !(g.strideStepping === 'up' && g.stride)) return null;
    const p = g.playerPos;
    const pool = this._poolOn(x, p, [p[0] + dir[0] * STEP, p[1] + dir[1] * STEP], true);
    if (!pool || x.edgeStop === pool) return null;
    x.edgeStop = pool;
    g.stride = null;
    g._uaShot(MU_SPLASH, [p[0] + dir[0] * 1.5, p[1] + dir[1] * 1.5], 0.8, { keep: true });
    this._warn(g, a);
    return false;
  },

  stepped(g, a, from) {
    const u = g.ut; const x = a.x;
    // Straight into a pool, you fall; one off to a side you walk round.
    const pool = this._poolOn(x, from, g.playerPos, true);
    if (pool) { this._fall(g, a, pool, from); return; }
    for (const o of x.pools) { const d = dist2(g.playerPos, o.pos); if (d < o.r + 0.3) { const k = (o.r + 0.35) / (d || 1); g.playerPos = d > 1e-6 ? [o.pos[0] + (g.playerPos[0] - o.pos[0]) * k, o.pos[1] + (g.playerPos[1] - o.pos[1]) * k] : [o.pos[0] + o.r + 0.35, o.pos[1]]; g._utListenerMix(); } }
    // A step while sparks are out pops the next one, just ahead of you: that is the noise.
    if (x.firework) { x.firework = null; x.sparksLeft = randint(MU_SPARKS[0], MU_SPARKS[1]); }
    if (x.sparksLeft > 0) {
      this._wake(g, a, Infinity);
      const f = g._utForward();
      g._uaShot(MU_STAMP, [g.playerPos[0] + f[0] * MU_POP_AHEAD, g.playerPos[1] + f[1] * MU_POP_AHEAD], 1.0, { keep: true });
      x.sparksLeft -= 1;
      if (x.sparksLeft <= 0) { for (const c of x.creatures) if (c.mode === 'charge' && c.charge === Infinity) { c.mode = 'sleep'; c.charge = 0; } { const p = x.pendingStory; const l = x.storyLater; x.storyLater = p && l ? () => { l(); p(); } : p || l; } x.pendingStory = null; x.storyIn = MU_STORY_AFTER; }
    }
    // Broken glass underfoot wakes them, if none is charging already.
    else if (g._utOnGlass(g.playerPos) && !x.creatures.some((c) => c.mode === 'charge')) this._wake(g, a, MU_GLASS_CHARGE);
    if (g._uaAlive(u)) this._underfoot(g, a, from);
  },

  // A case of its own, smashed: that is noise, and the memory inside is found.
  smashed(g, a, c) {
    g.ut.lastCase = { kind: 'memory', came: 0 };
    this._wake(g, a, MU_SMASH_CHARGE);
    this._take(g, a, c.memory, true);
  },

  attack() { return true; },     // (11.9.0: the laser has no use here, and makes no click: see ../../abyss.js)
  dangers(g, a) { return [...a.x.pools.map((o) => [o.pos, o.r]), ...a.x.creatures.map((c) => [c.pos, 6.0])]; },
  nearby(g, a) { const t = this._target(g, a); return t && !t.inCase ? [{ name: 'a memory', pos: t.pos }] : []; },
};
