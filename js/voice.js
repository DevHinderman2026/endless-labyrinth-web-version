// The game's recorded voices (web 6.1.0): Bella during a run, the Find the Voice
// guide, and Ultimate Mode's safe zone characters.
//
// Russell (19 November 2026): the voice made live on the player's device (Kokoro
// run in the browser, web 6.0.0 to 6.0.3) still fell back to the device's own voice
// now and then, and the characters' voices must always work. So nothing is made on
// the device any more: every line is a recording, made once with the same Kokoro
// voices in Claude's workspace (tools/voice/) and shipped in the sound packs
// (voice-bella, voice-guide, voice-cast), downloaded with the other sounds and kept
// on the device. There is no model, no download from another site and no wait.
//
// - Bella (af_bella) says every line of a run. A line the game builds itself is
//   said by joining recordings, the fixed words and the numbers each recorded on
//   their own (js/voice-text.js plan()). A line it cannot cover (only text typed into
//   an event made after these recordings, or before the sounds have loaded) is said
//   by the device's voice: never silence. Menus, help, settings, the Events menu,
//   event descriptions, Game Over and the final score keep the device's voice
//   (js/speech.js decides). One fixed speed; centred; heard with the echo of the
//   room or area the player is in, and never through Ultimate Mode's muffle or fade.
//   A new line cuts off whatever she is saying.
// - The guide (Heart, af_heart): her calling phrases, js/data/guide_phrases.json,
//   one recording each (the same files as the Windows game's).
// - The characters: every line of js/data/story-lines.json, one recording each, in
//   the character's own voice.
//
// Recordings are decoded when first needed (a few milliseconds each) and kept, up to
// a limit, so a line said again plays at once.

import { plan, makeIndex, sentenceParts } from './voice-text.js';
import { RULES } from './sound-rules.js';

export const ENTRY_KIND = 'voice';                 // the packs' entries of recordings
export const PREFIX = { bella: 'vb_', guide: 'vg_', cast: 'vc_' };
export const KEEP_BYTES = 24e6;                    // decoded recordings kept (about 2 minutes of speech)
export const KEEP_FRESH_MS = 3000;                 // ... but never let go within this long of being used
export const GUIDE_READY = 6;                      // the guide's calls kept decoded, ready to play
export const SAY_WAIT_MS = 6000;                   // (10.0.22) the longest a line waits for its recordings to be decoded; then the device's voice says it

// (Web 8.2.22, Russell, 29 November 2026: "the static keeps coming back and I think I know what
// the cause is: it's when the voice is speaking ... After the voice is done speaking, the game
// voice, the voice part needs to reset after it's done speaking. So for example, when it says
// level one or level two, if it has any voice line, once that voice line is done, that voice
// engine must reset.") Until now Bella left things plugged into the game's sound between her
// lines: each line's two gains for four seconds after it, the played-out recordings behind them,
// and her echo for good, one echo for each of the last three rooms she had spoken in, every one
// wired into the master whether she was speaking or not. Now nothing of hers stays:
// - a line's own nodes (its recordings, its gain, its echo send) are unplugged VOICE_CLEAR
//   seconds after the line ends or is cut off;
// - once she is saying nothing, and the echo of her last word has rung out (the room's own
//   length and VOICE_TAIL_PAD more, VOICE_TAIL_MOST at the most), her echo is unplugged and
//   forgotten too (reset()). Her next line builds everything anew.
// Lines that follow one another without a gap, the sentences of one line among them, share the
// echo while she speaks; the reset comes when she falls silent. The decoded recordings are kept:
// they are memory, not part of the sound that is playing. Unheard on an iPhone when built: his
// reading of the static, carried out; whether it is the cause only his ears can say.
export const VOICE_CLEAR = 0.1;
export const VOICE_TAIL_PAD = 0.25;
export const VOICE_TAIL_MOST = 6.0;

const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

// (8.4.47) An echo unplugged for good hands its reverb back to the browser at once, rather than whenever
// the browser next clears out its memory (js/audio.js dropEcho has the whole of it; the same few lines
// here, so this file needs nothing of the sound engine's).
function dropEcho(node) {
  if (!node) return;
  try { node.disconnect(); } catch (e) { /* gone */ }
  try { node.buffer = null; } catch (e) { /* a browser that will not have it: freed with the node, as before */ }
}

// ------------------------------------------------------------------ the recordings
// The voice packs' entries, decoded when asked for and kept within KEEP_BYTES.
export class VoiceLibrary {
  constructor(audio) {
    this.audio = audio;
    this.entries = new Map();     // name -> pack entry
    this.index = null;            // Bella's recordings by the words they say
    this.kept = new Map();        // name -> { buffer, bytes, pinned, used }
    this.pending = new Map();     // name -> Promise<AudioBuffer|null>
    this.bytes = 0;
    this.failed = new Set();
    this.counts = { bella: 0, guide: 0, cast: 0 };
  }

  // Read the recordings' entries from the sound engine's packs (once they are
  // attached). Returns how many there are.
  attach() {
    const a = this.audio;
    if (!a || !a.entries) return 0;
    const bella = [];
    this.entries.clear();
    this.counts = { bella: 0, guide: 0, cast: 0 };
    for (const [name, pair] of a.entries) {
      const e = pair && pair[ENTRY_KIND];
      if (!e) continue;
      this.entries.set(name, e);
      if (name.startsWith(PREFIX.bella)) { bella.push(e); this.counts.bella += 1; }
      else if (name.startsWith(PREFIX.guide)) this.counts.guide += 1;
      else if (name.startsWith(PREFIX.cast)) this.counts.cast += 1;
    }
    this.index = makeIndex(bella);
    return this.entries.size;
  }

  has(name) { return this.entries.has(name); }

  // The decoded recording now, or null (and it is decoded, for next time).
  peek(name) {
    const k = this.kept.get(name);
    if (k) { this._touch(name, k); return k.buffer; }
    this.get(name);
    return null;
  }

  // Used now: last in line to be let go.
  _touch(name, k) {
    k.used = now();
    this.kept.delete(name);
    this.kept.set(name, k);
  }

  // The decoded recording: a Promise of an AudioBuffer, or of null if it cannot be.
  get(name, { pin = false } = {}) {
    const k = this.kept.get(name);
    if (k) { if (pin) k.pinned = true; this._touch(name, k); return Promise.resolve(k.buffer); }
    if (this.pending.has(name)) return this.pending.get(name);
    const e = this.entries.get(name);
    if (!e || this.failed.has(name) || !this.audio || !this.audio._decodeEntry) return Promise.resolve(null);
    const p = this.audio._decodeEntry(e).then((buffer) => {
      this.pending.delete(name);
      const bytes = buffer.length * buffer.numberOfChannels * 4;
      this.kept.set(name, { buffer, bytes, pinned: pin, used: now() });
      this.bytes += bytes;
      this._trim(name);
      return buffer;
    }, () => { this.pending.delete(name); this.failed.add(name); setTimeout(() => this.failed.delete(name), 30000); return null; });     // (10.0.22: tried again after half a minute, not never)
    this.pending.set(name, p);
    return p;
  }

  // Over the limit, the recordings used longest ago are let go. Never one used in the
  // last few seconds: several characters near you each keep four lines ready and ask
  // for them on every frame, and on a device whose sound runs at a high rate those can
  // be more than the limit; letting one go only to decode it again on the next frame,
  // over and over, would cost far more than the memory (the Fable review, 6.1.0).
  _trim(keep) {
    if (this.bytes <= KEEP_BYTES) return;
    const fresh = now() - KEEP_FRESH_MS;
    for (const [k, v] of this.kept) {
      if (this.bytes <= KEEP_BYTES) break;
      if (v.pinned || k === keep || v.used > fresh) continue;
      this.kept.delete(k);
      this.bytes -= v.bytes;
    }
  }

  // A recording no longer needed soon (a character's line heard out) is let go.
  release(name) {
    const k = this.kept.get(name);
    if (!k || k.pinned) return;
    this.kept.delete(name);
    this.bytes -= k.bytes;
  }
}

// ------------------------------------------------------------------ Bella
export class GameVoice {
  constructor({ audio = null, library = null } = {}) {
    this.audio = audio;
    this.library = library || new VoiceLibrary(audio);
    this.playing = new Set();       // sources sounding now
    this.gen = 0;                   // bumped by stop(): a line being said stops
    this.echo = null;               // her echo while she speaks: { ctx, key, ir, node }; none between lines (8.2.22)
    this.lines = new Set();         // each line's own nodes still plugged in: { srcs, dry, wet }
    this.resetTimer = null;         // the reset that follows her falling silent
    this.resets = 0;                // how many times she has been reset (for the tests)
    this.echoesMade = 0;            // echoes built (for the tests)
    this.plans = new Map();         // text -> plan (or null), the last few hundred
    this.missing = new Set();       // lines said by the device voice instead (for the tests)
    this.guide = new GuideVoice({ library: this.library });
  }

  // The sounds have loaded: the recordings are known from now on. (Nothing is decoded
  // ahead here: a recording takes a moment to decode when first said, and decoding a
  // great many at once would hold up the game's own sounds as a run begins. The guide
  // decodes a few of her calls when Find the Voice begins.)
  attach() {
    this.library.attach();
    this.guide.load();
  }

  get ready() { return !!(this.library.index && this.library.counts.bella > 0); }

  _plan(text) {
    if (this.plans.has(text)) return this.plans.get(text);
    const p = this.ready ? plan(text, this.library.index) : null;
    if (this.plans.size > 400) this.plans.delete(this.plans.keys().next().value);
    this.plans.set(text, p);
    if (!p && this.ready && sentenceParts(text)) this.missing.add(text);
    return p;
  }

  // Whether Bella can say the whole of this line.
  canSay(text) { return this.ready && !!this._plan(text); }

  // Say a line. Resolves with 'done' (said to the end), 'stopped' (cut off by a new
  // line or stop()), or { fallback: text }: the part of the line she could not say,
  // for the device voice (the whole line if nothing was said). isCurrent(): false
  // once the line is no longer wanted.
  async say(text, { isCurrent = () => true } = {}) {
    const p = this._plan(text);
    if (!p) return { fallback: text };
    const gen = ++this.gen;
    const live = () => gen === this.gen && isCurrent();
    // Every recording of the line is asked for at once (most are kept already).
    const bufs = p.map((sent) => sent.map((pc) => this.library.get(pc.name)));
    const sentences = sentenceTexts(text);
    for (let s = 0; s < p.length; s++) {
      // (10.0.22, the bug hunt: a recording that never finishes decoding left the line unsaid and every later one waiting.)
      const got = await Promise.race([Promise.all(bufs[s]), new Promise((r) => setTimeout(() => r([null]), SAY_WAIT_MS))]);
      if (!live()) return 'stopped';
      if (got.some((b) => !b)) return { fallback: s === 0 ? text : sentences.slice(s).join(' ') };
      const ended = await this._play(got, p[s].map((pc) => pc.gapBefore), live);
      if (!ended || !live()) return 'stopped';
    }
    return 'done';
  }

  // Cut off whatever she is saying.
  stop() {
    this.gen += 1;
    for (const h of [...this.playing]) h.stop();
  }

  // Where her echo comes from: the room the player is in (its variation, as the
  // game's own sounds hear it), or in the 3D world the area the player stands in
  // most. Returns { key, ir } or null.
  _room() {
    const a = this.audio;
    if (!a) return null;
    try {
      if (a.spatial && a.listenerMix && a.areaBuses) {
        let best = null; let w = 0;
        for (const [id, weight] of Object.entries(a.listenerMix)) if (weight > w) { w = weight; best = id; }
        const bus = best !== null ? a.areaBuses.get(best) || a.areaBuses.get(Number(best)) : null;
        if (!bus || !bus.room) return null;
        const stretch = bus.stretch || 1;
        const ir = a._stretchedIr(bus.room, 0, stretch);
        return ir ? { key: `${bus.room}@${stretch}`, ir } : null;
      }
      if (!a.room || !a.irBuffers) return null;
      for (const k of [a.variants && a.variants[a.room], a.room]) {
        if (!k) continue;
        const ir = a.irBuffers.get(k + '#0');
        if (ir) return { key: k, ir };
      }
    } catch (e) { /* no echo this time */ }
    return null;
  }

  // The bus she plays into: the game's master (so the limiter keeps the total under
  // the top), never the 3D world's filter and fade.
  _out() {
    const a = this.audio;
    return a && a.out ? a.out : (a && a.ctx ? a.ctx.destination : null);
  }

  // Her echo for this line: the one she is already speaking in, if it is this room's and this
  // sound engine's; otherwise a new one, the old one unplugged once its tail has rung out.
  // (8.2.22: there is one while she speaks and none between her lines: see reset().)
  _conv(ctx, room) {
    const have = this.echo;
    if (have && have.ctx === ctx && have.ir === room.ir) return have.node;
    if (have) this._retire(have);
    const node = ctx.createConvolver();
    node.normalize = false;
    node.buffer = room.ir;
    node.connect(this._out());
    this.echo = { ctx, key: room.key, ir: room.ir, node };
    this.echoesMade += 1;
    return node;
  }

  // How long an echo rings after its last word, in milliseconds.
  _tailMs(echo) {
    const d = echo && echo.ir && echo.ir.duration > 0 ? echo.ir.duration : 0;
    return Math.round((Math.min(VOICE_TAIL_MOST, d) + VOICE_TAIL_PAD) * 1000);
  }

  // An echo she no longer speaks in (another room, another sound engine): unplugged when its
  // tail is over.
  _retire(echo) {
    setTimeout(() => dropEcho(echo.node), this._tailMs(echo));     // (8.4.47: and its reverb handed back at once, dropEcho above)
  }

  // A line's own nodes, unplugged.
  _clearLine(line) {
    if (!this.lines.delete(line)) return;
    for (const s of line.srcs) {
      try { s.onended = null; } catch (e) { /* gone */ }
      try { s.stop(); } catch (e) { /* ended, or never started */ }
      try { s.disconnect(); } catch (e) { /* gone */ }
    }
    try { line.dry.disconnect(); } catch (e) { /* gone */ }
    if (line.wet) { try { line.wet.disconnect(); } catch (e) { /* gone */ } }
  }

  // A line has ended: if she is saying nothing now, the reset follows once her echo has rung out.
  _idle() {
    if (this.playing.size) return;
    clearTimeout(this.resetTimer);
    this.resetTimer = setTimeout(() => { this.resetTimer = null; this.reset(); }, this.echo ? this._tailMs(this.echo) : Math.round(VOICE_CLEAR * 1000) + 50);
  }

  // (8.2.22) The reset: nothing of hers is left in the game's sound. Never while she is speaking.
  reset() {
    if (this.playing.size) return false;
    clearTimeout(this.resetTimer);
    this.resetTimer = null;
    for (const line of [...this.lines]) this._clearLine(line);
    // (8.4.47: the echo's reverb is handed back to the browser at once too, rather than whenever it next
    // clears out its memory: dropEcho above. When and how she resets is unchanged.)
    if (this.echo) dropEcho(this.echo.node);
    this.echo = null;
    this.resets += 1;
    return true;
  }

  // Play one sentence's recordings one after another, each starting exactly where
  // the one before ends (and the quiet given before it), centred, with the room's
  // echo. Resolves true when it has played to its end, false if stopped.
  _play(buffers, gaps, live) {
    const a = this.audio;
    const ctx = a && a.ctx;
    const out = this._out();
    if (!ctx || !out) return Promise.resolve(false);
    try { if (a.wake) a.wake(); } catch (e) { /* the sound wakes on the next touch */ }
    // (8.2.22) She is speaking again: no reset until she has fallen silent.
    clearTimeout(this.resetTimer);
    this.resetTimer = null;
    return new Promise((resolve) => {
      const dry = ctx.createGain();
      const level = this._master() * this._raise(buffers);
      dry.gain.value = level;
      dry.connect(out);
      let wet = null;
      const room = this._room();
      if (room) {
        const send = (RULES.REVERB_SEND && RULES.REVERB_SEND.speech !== undefined) ? RULES.REVERB_SEND.speech : 0.22;
        const g = Math.max(0, Math.min(1.5, a.roomGain === undefined ? 1 : a.roomGain));
        wet = ctx.createGain();
        wet.gain.value = send * g * level;
        try { wet.connect(this._conv(ctx, room)); } catch (e) { wet = null; }
      }
      const start = ctx.currentTime + 0.02;
      let at = start;
      const srcs = [];
      buffers.forEach((buffer, i) => {
        at += (gaps[i] || 0) / 1000;
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(dry);
        if (wet) src.connect(wet);
        src.start(at);
        at += buffer.duration;
        srcs.push(src);
      });
      const length = at - ctx.currentTime;
      const line = { srcs, dry, wet };
      this.lines.add(line);
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        clearTimeout(guard);
        this.playing.delete(handle);
        // (8.2.22: the line's own nodes are unplugged as soon as it is over, a cut-off line's
        // after its breath of a fade; until now they stayed four seconds. Then the reset, if
        // she is saying nothing more.)
        setTimeout(() => this._clearLine(line), Math.round(VOICE_CLEAR * 1000));
        this._idle();
        resolve(ok);
      };
      // A phone that has stopped the sound (locked, a call) never ends the line:
      // never wait for it longer than it lasts and a moment more.
      const guard = setTimeout(() => { for (const s of srcs) { try { s.stop(); } catch (e) { /* ended */ } } finish(live()); }, length * 1000 + 1500);
      const handle = {
        stop: () => {
          if (done) return;
          // A breath of a fade, so a cut-off line does not click.
          const now = ctx.currentTime;
          // (6.3.7: glides that end, as every level's now: js/audio.js LEVEL_GLIDE.)
          try {
            for (const g of [dry.gain, wet ? wet.gain : null]) {
              if (!g) continue;
              g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0, now + 0.04);
            }
          } catch (e) { /* gone */ }
          for (const s of srcs) { try { s.stop(now + 0.05); } catch (e) { /* never started */ } }
          finish(false);
        },
      };
      srcs[srcs.length - 1].onended = () => finish(live());
      this.playing.add(handle);
    });
  }

  // (11.0.2, Russell, 24 December 2026: Bella "slightly louder" in The Ship and "a little bit louder" in the Wizard battle)
  // How much louder than usual she speaks where the game is now: levelNow, which the game sets, asks the mode (its voiceLevel).
  // A line with a sharp peak is raised less, so that no line is pushed hard into the limiter.
  _raise(buffers) {
    let want = 1;
    try { want = (this.levelNow && this.levelNow()) || 1; } catch (e) { want = 1; }
    if (want <= 1) return want;
    let peak = 0;
    for (const b of buffers) {
      let p = PEAKS.get(b);
      if (p === undefined) { p = 0; const x = b.getChannelData(0); for (let i = 0; i < x.length; i++) { const v = x[i] < 0 ? -x[i] : x[i]; if (v > p) p = v; } PEAKS.set(b, p); }
      if (p > peak) peak = p;
    }
    return Math.max(1, Math.min(want, peak > 0 ? VOICE_PEAK / peak : want));
  }

  // The game's master level differs between the 3D world and the other modes
  // (js/audio.js MASTER_LEVEL, MASTER_LEVEL_3D): she is levelled against it so she is
  // the same loudness in every mode.
  _master() {
    const a = this.audio;
    const m = a && a.out && a.out.gain ? a.out.gain.value : 1;
    return m > 0.05 ? 1 / m : 1;
  }
}

const PEAKS = new WeakMap();      // (a recording's highest point, found once)
const VOICE_PEAK = 1.12;          // a raised line's highest point, at the most

function sentenceTexts(text) {
  return String(text).trim().split(/(?<=[.!?])\s+/).map((p) => p.trim()).filter((p) => /\w/.test(p));
}

// ------------------------------------------------------------------ the guide
// The Find the Voice guide (Heart): her calling phrases, hundreds of them, so she
// never sounds the same twice running. A few are kept decoded and ready to play.
//
// For the mode (js/modes/findvoice-guide.js):
//   g.available            true once the recordings are known
//   g.prepare(n)           keep about n ready (a run begins)
//   g.next()               { id, text, buffer } (buffer null only if none is ready)
//   g.release()            the run is over
export class GuideVoice {
  constructor({ library, url = null } = {}) {
    this.library = library;
    this.url = url || new URL('./data/guide_phrases.json' + (typeof import.meta !== 'undefined' ? new URL(import.meta.url).search : ''), import.meta.url).href;
    this.all = null;                // every phrase of the list
    this.phrases = null;            // [{ id, text }] that have a recording
    this.loading = null;
    this.ready = new Map();         // id -> AudioBuffer, decoded and waiting
    this.making = new Set();
    this.want = 0;
    this.recent = [];
  }

  get available() { this._known(); return !!(this.phrases && this.phrases.length); }

  load() {
    if (this.all) { this._known(); return Promise.resolve(this.phrases); }
    if (!this.loading) {
      this.loading = fetch(this.url).then((r) => r.json()).then((data) => {
        this.all = (data.phrases || []).filter((p) => p.text);
        this._known();
        this._top();
        return this.phrases;
      }).catch(() => { this.loading = null; return null; });
    }
    return this.loading;
  }

  // Which phrases have a recording. (Asked again until some do: the list may be read
  // before the sound packs are known, and must not be left empty for good.)
  _known() {
    if (!this.all || (this.phrases && this.phrases.length)) return;
    this.phrases = this.all.filter((p) => this.library.has(PREFIX.guide + p.id));
  }

  prepare(count = GUIDE_READY) {
    this.want = Math.max(this.want, Math.min(40, count | 0));
    this.load().then(() => this._top());
  }

  standBy() { this.prepare(GUIDE_READY); }

  _top() {
    this._known();
    if (!this.phrases || !this.phrases.length) return;
    while (this.ready.size + this.making.size < this.want) {
      const p = this._pick(new Set([...this.ready.keys(), ...this.making, ...this.recent]));
      if (!p) break;
      this.making.add(p.id);
      this.library.get(PREFIX.guide + p.id).then((buf) => {
        this.making.delete(p.id);
        if (buf) this.ready.set(p.id, buf);
      });
    }
  }

  _pick(avoid) {
    const list = this.phrases.filter((p) => !avoid.has(p.id));
    if (!list.length) return null;
    return list[Math.floor(Math.random() * list.length)];
  }

  next() {
    if (!this.available) return { id: 0, text: 'Over here!', buffer: null };
    let id = null;
    for (const k of this.ready.keys()) { id = k; break; }
    let p; let buffer = null;
    if (id !== null) {
      buffer = this.ready.get(id);
      this.ready.delete(id);
      p = this.phrases.find((q) => q.id === id);
    } else {
      p = this._pick(new Set(this.recent)) || this.phrases[0];
      buffer = this.library.peek(PREFIX.guide + p.id);
    }
    this.recent.push(p.id);
    if (this.recent.length > 8) this.recent.shift();
    this.library.release(PREFIX.guide + p.id);
    this._top();
    return { id: p.id, text: p.text, buffer };
  }

  // How many calls are decoded and waiting.
  stock() { return this.ready.size; }
  get busy() { return this.making.size > 0; }

  release() { this.want = GUIDE_READY; }
}

// ------------------------------------------------------------------ the characters
// A safe zone character's line: its recording, by the line's id (vc_<id>).
export class CastVoices {
  constructor(library) {
    this.library = library;
  }

  _name(ln) { return PREFIX.cast + ln.id; }

  // Whether this line has a recording (false: the device's voice says it).
  has(ln) { return !!(ln && this.library && this.library.has(this._name(ln))); }

  // The line's sound if it is decoded, else null (and it is decoded now, for the
  // next frame).
  peek(ln) { return this.has(ln) ? this.library.peek(this._name(ln)) : null; }

  // Whether its recording could not be decoded (the device's voice says it).
  failed(ln) { return !this.has(ln) || this.library.failed.has(this._name(ln)); }

  // A line heard out is let go.
  done(ln) { if (ln) this.library.release(this._name(ln)); }
}
