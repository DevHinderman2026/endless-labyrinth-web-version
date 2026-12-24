// The game's own voice, through the browser's speech (the phone's own voices).
//
// Like the desktop game's TTSManager: a line can interrupt whatever is being
// said, a line can be queued after it, and a help topic can play its demo sound
// once the topic has been read to the end. Long lines are spoken sentence by
// sentence, so an interrupt stops the voice at once. Everything said is also put
// on the screen.
//
// During a run, a line is said by Bella's recordings (js/voice.js, web 6.1.0: made
// once with Kokoro's af_bella, heard in the room's echo) when the recordings can say
// the whole of it; any other line, and every line outside a run (menus, help,
// settings, the Events menu, event descriptions, Game Over and the final score), is
// said by the device's voice, as before. `inRun()` says whether a run is being played
// (set by the game: playing and not paused); speak(text, { device: true }) keeps a
// line on the device's voice whatever the moment. When the Speech setting has
// silenced the voice (Braille only), Bella is silent too. Bella keeps one speed of her
// own: the Speech Rate setting is the device voice's only.

// (Web 8.2.17, Russell, 29 November 2026: on 8.2.16 "when double tapping, the static does not
// clear within a second at all. It only clears when pausing".) 8.2.17 tried having the device's
// voice say one silent word during a run on an iPhone, once a minute and after every report,
// because "Game paused" is the one line of a run the device's voice says. (8.2.18, Russell, the
// same day, after playing it: "It did absolutely nothing. The only time it stopped was when it
// was paused"; and an iPhone turns the game's sounds down under its own voice, WebKit bug
// 278598.) Taken out again. (8.2.19, Russell, the same day, on 8.2.18 opened the usual way: "I
// played standard mode for about four levels. There is absolutely no static right now." So the
// static that came within seconds on 8.2.17 was most likely the silent word's own doing. Do not
// have the device's voice speak during a run on an iPhone for the sake of the sound.)

import { VERSION } from './version-words.js';
export const RATES = [0.7, 0.85, 1.0, 1.15, 1.3, 1.5, 1.7, 2.0];
export const DEFAULT_RATE = 3;   // 1-based: 1.0, the voice's own speed

export class Speech {
  constructor({ show = () => {}, rateLevel = DEFAULT_RATE, words = null, muted = () => false, bella = null, inRun = () => false } = {}) {
    this.words = words;   // on a computer: gestures turned into keys (keywords.js)
    this.muted = muted;   // Windows, Braille only: the voice is silent, the text still shows (js/braille.js)
    this.bella = bella;   // the voice of a run (js/voice.js GameVoice), or null
    this.inRun = inRun;   // web 6.0.0: whether a run is being played now
    this.bellaLines = 0;  // lines Bella said (for the tests)
    this.deviceLines = 0; // lines the device voice said
    this.synth = window.speechSynthesis || null;
    this.show = show;
    this.gen = 0;
    this.rateLevel = rateLevel;
    this.voice = null;
    this.current = '';
    this.completed = '';
    this.queue = [];
    this.speaking = false;
    // (Web 8.2.22) Whether the device's voice has been given something to say that it may still
    // be saying. Until now every line that interrupts, Bella's included, told the device's voice
    // to stop (cancel) whether or not it was saying anything: the device's speech was prodded at
    // every "Level 2." of a run. (Russell, 29 November 2026: the static is "when the voice is
    // speaking"; and 8.2.17's trial showed that the device's voice, set going during a run for
    // nothing, brought the static within seconds on his iPhone.) Now it is told to stop only when
    // it has something to stop, so a run's recorded lines never touch it.
    this.deviceBusy = false;
    this.deviceCancels = 0;         // times the device's voice was told to stop (for the tests)
    if (this.synth) {
      const pick = () => {
        const voices = this.synth.getVoices() || [];
        const lang = (navigator.language || 'en-US').toLowerCase();
        this.voice = voices.find((v) => v.default && v.lang.toLowerCase().startsWith('en'))
          || voices.find((v) => v.lang.toLowerCase() === lang)
          || voices.find((v) => v.lang.toLowerCase().startsWith('en')) || null;
      };
      pick();
      if ('onvoiceschanged' in this.synth) this.synth.onvoiceschanged = pick;
    }
  }

  get rate() { return RATES[Math.max(0, Math.min(RATES.length - 1, this.rateLevel - 1))]; }

  static sentences(text) {
    const parts = String(text).trim().split(/(?<=[.!?])\s+/).map((p) => p.trim()).filter((p) => /\w/.test(p));
    return parts.length ? parts : [String(text)];
  }

  // interrupt: stop what is being said and say this instead.
  // after: a function to run once this line has been said to its end.
  // now: start speaking within this very call. Phones allow speech to begin only
  // straight from a touch, so the first line, said as Start is pressed, uses it.
  speak(text, { interrupt = true, after = null, now = false, device = false, bella = false, always = false } = {}) {
    if (text && this.words) text = this.words(text);
    if (text && (interrupt || !this.speaking)) this.show(text);     // (10.0.22: one that must wait its turn is shown when its turn comes; it took the line being said off the Braille display)
    if (interrupt) {
      this.gen += 1;
      this.queue = [];
      this._cancelDevice();
      if (this.bella) this.bella.stop();
      this.speaking = false;
    }
    if (!text || !String(text).trim()) return;
    this.queue.push({ waited: !interrupt && this.speaking, text: String(text), after, gen: this.gen, device, bella, always });     // (10.0.21: always, said even with Speech Off: the line that announces Speech Off)     // (8.9.1: bella, Bella even on the menus)
    if (!this.speaking) this._next(now);
  }

  stop() {
    this.gen += 1;
    this.queue = [];
    this._cancelDevice();
    if (this.bella) this.bella.stop();
    this.speaking = false;
  }

  // (8.2.22) The device's voice is told to stop only when it has, or may have, something to
  // stop: a line of its own under way or waiting. (If the browser will not say, it is told.)
  _cancelDevice() {
    if (!this.synth) return;
    let busy = this.deviceBusy;
    try { busy = busy || !!this.synth.speaking || !!this.synth.pending; } catch (e) { busy = true; }
    this.deviceBusy = false;
    if (!busy) return;
    this.deviceCancels += 1;
    this.synth.cancel();
  }

  // Whether this line is Bella's to say (web 6.0.0).
  _forBella(item) {
    if (item.device || !this.bella) return false;
    let run = false;
    try { run = !!this.inRun(); } catch (e) { run = false; }
    return (run || !!item.bella) && this.bella.canSay(item.text);
  }

  _next(now = false) {
    const item = this.queue.shift();
    if (!item) { this.speaking = false; return; }
    if (item.gen !== this.gen) { this._next(); return; }
    this.speaking = true;
    this.current = item.text;
    if (item.waited) this.show(item.text);
    const done = () => {
      if (item.gen !== this.gen) return;
      this.completed = item.text;
      this.current = '';
      // (10.0.21, the bug hunt) The line is over before its `after` runs, and the queue moves on only if `after` has not
      // itself begun a line. (A Daily Challenge try begins inside its start line's `after`: the mode's first line was then
      // overtaken by the one queued behind it, so on a Tower day "Tower Mode." was never said, and the queue believed nobody
      // was speaking while Bella spoke, so a later line could talk over her.)
      this.speaking = false;
      if (item.after) { try { item.after(); } catch (e) { /* a demo that could not play */ } }
      if (!this.speaking) this._next();
    };
    // The voice silenced for Braille: the line is on the screen and the display;
    // what follows it (a help demo) comes after a reading pause. Bella is silent too.
    if (this.muted() && !item.always) { setTimeout(done, Math.min(2500, 300 + item.text.length * 20)); return; }
    // During a run: Bella, if her recordings can say the whole line. Anything she
    // cannot say (a recording that will not play) goes to the device voice.
    if (this._forBella(item)) {
      this.bellaLines += 1;
      this.bella.say(item.text, { isCurrent: () => item.gen === this.gen }).then((r) => {
        if (item.gen !== this.gen) return;
        if (r && r.fallback) this._device(r.fallback, item, done, false);
        else done();
      }, () => { if (item.gen === this.gen) this._device(item.text, item, done, false); });
      return;
    }
    this._device(item.text, item, done, now);
  }

  // A line (or the rest of one) said by the device's own voice.
  _device(text, item, done, now = false) {
    this.deviceLines += 1;
    // No voice: the line is on the screen and the display; what follows it (a help
    // demo) comes after a moment.
    if (!this.synth) { setTimeout(done, 50); return; }
    const parts = Speech.sentences(text);
    let i = 0;
    this.deviceBusy = true;       // (8.2.22: until its last part has ended, or it is cancelled)
    const sayPart = () => {
      if (item.gen !== this.gen) return;
      if (i >= parts.length) { this.deviceBusy = false; done(); return; }
      // (9.1.46, Russell: version numbers were read as dates) The phone's voice says 9.1.45 as 9 point 1 point 45.
      const u = new SpeechSynthesisUtterance(parts[i].replace(VERSION, (m) => m.split('.').join(' point ')));
      i += 1;
      u.rate = this.rate;
      if (this.voice) u.voice = this.voice;
      let moved = false;
      const go = () => { if (moved) return; moved = true; clearTimeout(guard); sayPart(); };
      u.onend = go;
      u.onerror = go;
      // Some phones never report the end of an utterance; never wait forever.
      const guard = setTimeout(go, 1500 + parts[i - 1].length * 140 / this.rate);
      this.synth.speak(u);
    };
    // Safari can drop a line spoken in the same moment as a cancel; a breath first.
    if (now) sayPart(); else setTimeout(sayPart, 30);
  }
}
