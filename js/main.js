// The play page: start the sound, load the packs, ask for the screen reader to be
// turned off, then hand every gesture to the game.

import { AudioEngine } from './audio.js';
import { Speech } from './speech.js';
import { Store } from './storage.js';
import { Gestures } from './gestures.js';
import { Game } from './game.js';
import { deviceKind, isApple, isComputer, keyboardDevice, screenReaderName, deviceWord, windowsOnly } from './device.js';
import { keyWords } from './keywords.js';
import { applyDisplay, followDisplay } from './display.js';
import { freshen, refreshNow, LOADED } from './version.js';
import { Braille } from './braille.js';
import { GameVoice } from './voice.js';

const $ = (id) => document.getElementById(id);
const kind = deviceKind();
document.documentElement.dataset.device = kind;
applyDisplay();   // the display options chosen on the Accessibility page (web 1.1.0)
followDisplay();

const shown = $('said');
const statusLine = $('status');
const store = new Store();
const keyboard = keyboardDevice();
// Windows (web 3.0.0): the Braille keyboard translator and the Braille display's
// view of the game (js/braille.js); on every other device it does nothing.
const braille = new Braille({ field: $('console'), store, enabled: windowsOnly(), emit: (g) => onGesture(g), speak: (t) => speech.speak(t) });
const speech = new Speech({ show: (t) => { shown.textContent = t; braille.show(t); }, rateLevel: store.settings.speechRate, words: keyboard ? keyWords : null, muted: () => braille.speechMuted,
  // During a run the game speaks with Bella's recordings (js/voice.js, web 6.1.0), set up once the sound starts.
  inRun: () => !!(game && game.playing && !game.isPaused) });
let audio = null;
let game = null;
let ready = false;      // sounds loaded, waiting for the swipe up
let started = false;

function setText(id, text) { $(id).textContent = text; }

if (windowsOnly()) {
  // Web 5.0.0: a Windows computer plays every mode and the events here, as every
  // other computer does (from 2.0.0 to 4.1.2 it played Ultimate Mode alone). The
  // Windows version stays the game to download; the note under Start links to it.
  if (/Firefox\//.test(navigator.userAgent)) setText('lead', $('lead').textContent + ' Firefox should work, but Chrome, Edge or Safari is recommended: those are the browsers the game is tested with.');
  const note = document.getElementById('windows-note');
  if (note) note.hidden = false;
} else if (/Firefox\//.test(navigator.userAgent) && isComputer(kind)) {
  setText('lead', $('lead').textContent + ' Firefox should work, but Chrome, Edge or Safari is recommended: those are the browsers the game is tested with.');
}

function offInstructions() {
  const sr = screenReaderName(kind);
  if (isApple(kind)) {
    // (7.1.4) An iPad's button is the top button; an iPhone's is the side button; older
    // models of both have a Home button.
    const button = kind === 'ipad' ? 'the top button' : 'the side button';
    return `Make sure your ${deviceWord(kind)} is not in silent mode, or the game's sounds will be muted. `
      + `Now turn ${sr} off: triple-click ${button}, or the Home button on older models, `
      + `if your Accessibility Shortcut is set up, or ask Siri to turn ${sr} off. `
      + `The game speaks for itself. When ${sr} is off, swipe up anywhere on the screen to begin. `
      + `When you leave the game, turn ${sr} back on the same way.`;
  }
  if (kind.startsWith('android')) {
    return `Now turn ${sr} off: hold both volume keys for three seconds, if that shortcut is set up, `
      + `or ask your assistant to turn ${sr} off. The game speaks for itself. `
      + `When ${sr} is off, swipe up anywhere on the screen to begin. When you leave the game, turn ${sr} back on the same way.`;
  }
  if (kind === 'mac') {
    return 'Now turn VoiceOver off with Command F5. The game speaks for itself, with your Mac\'s own voice. '
      + 'When VoiceOver is off, press Enter to begin. When you leave the game, turn VoiceOver back on the same way.';
  }
  if (kind === 'chromebook') {
    return 'Now turn ChromeVox off with Control Alt Z. The game speaks for itself. '
      + 'When ChromeVox is off, press Enter to begin. When you leave the game, turn ChromeVox back on the same way.';
  }
  if (kind === 'windows') {
    // The keys confirmed on 8 November 2026 in NV Access's NVDA User Guide and
    // Freedom Scientific's JAWS keystroke list.
    return 'Now turn your screen reader\'s speech off. With NVDA, press the NVDA key plus S, which cycles the speech mode off and back on. '
      + 'With JAWS, press Insert plus Space, then S, which switches between full speech and speech on demand (Caps Lock plus Space, then S, in the laptop layout); the same again turns full speech back on. '
      + 'The game speaks for itself, with your computer\'s own voice, and everything it says also appears on your Braille display, through the game area that now has the focus; keep the focus there. '
      + 'When your screen reader is quiet, press Enter to begin. When you leave the game, turn its speech back on the same way.';
  }
  if (keyboard) {
    return 'Now turn your screen reader off; with Orca, press Super Alt S. The game speaks for itself. '
      + 'When your screen reader is off, press Enter to begin. When you leave the game, turn it back on the same way.';
  }
  return 'The game speaks for itself. Turn your screen reader off, then swipe up anywhere on the screen, or press Enter, to begin.';
}

async function start() {
  if (audio) return;
  $('start').disabled = true;
  // Sound and speech are both started inside the press itself: phones allow them
  // to begin only straight from a touch.
  speech.speak('Endless Labyrinth. Loading sounds.', { now: true });
  audio = new AudioEngine();
  // (8.2.29) An iPhone and an iPad: the sound engine is never renewed during a run, because a
  // sound engine started in the middle of a run brings the static only they have (audio.js resume).
  audio.keepsEngine = isApple(kind);
  await audio.unlock();
  // The game's voices are recordings in the sound packs (web 6.1.0): known once the
  // packs have loaded. Until then, the device's voice speaks.
  try { speech.bella = new GameVoice({ audio }); } catch (e) { speech.bella = null; }
  setText('lead', 'Loading sounds. The first time takes a moment; after that they are kept on your ' + deviceWord(kind) + '.');
  let lastSaid = 0;
  try {
    await audio.load((frac, cached) => {
      const pct = Math.floor(frac * 100);
      setText('progress', cached ? 'Sounds ready.' : `Loading sounds: ${pct} percent.`);
      const now = performance.now();
      if (!cached && now - lastSaid > 4000 && pct > 0 && pct < 100) {
        lastSaid = now;
        speech.speak(`${pct} percent.`, { interrupt: false });
      }
    });
  } catch (e) {
    console.error(e);
    const msg = /decode|Decod|EncodingError|Unable/.test(String(e && (e.name + e.message)))
      ? (keyboard
        ? 'Your browser cannot play the game\'s sounds. Update your browser; on a Mac, update to macOS with Safari 18.4 or newer, or use Chrome.'
        : 'Your browser cannot play the game\'s sounds. On an iPhone or iPad, update to iOS 18.4 or newer. On Android, update Chrome.')
      : 'The sounds could not be loaded. Check your internet connection and try again.';
    setText('lead', msg);
    setText('progress', '');   // (6.0.0 review fix: it went on saying "Loading sounds: 91 percent.")
    speech.speak(msg);
    $('start').disabled = false;
    // (8.2.12) The sound engine made for this try is closed: each failed try used to leave
    // one running, and a phone allows only a few.
    try { audio.ctx.close(); } catch (err) { /* closed already */ }
    audio = null;
    return;
  }
  setText('progress', '');
  try { if (speech.bella) speech.bella.attach(); } catch (e) { speech.bella = null; }
  const text = 'Sounds loaded. ' + offInstructions();
  setText('lead', text);
  if (windowsOnly()) {
    // From here the keyboard focus lives in the game area: NVDA and JAWS go to
    // focus mode there, so Enter and every key reach the game, and a Braille
    // display shows what the game says (its name is each message).
    $('console').hidden = false;
    braille.hold(true);
  }
  speech.speak(text);
  ready = true;
}

// An earlier version kept a list of problems on the phone, for testing; it is no
// longer kept, so any left behind is cleared.
try { localStorage.removeItem('endless-labyrinth-web-errors'); } catch (e) { /* storage blocked */ }

function begin() {
  if (!ready || started) return;
  started = true;
  document.body.classList.add('playing');
  $('intro').hidden = true;
  game = new Game({
    audio, speech, store, gestures, braille,
    view: (s) => { if (statusLine.textContent !== s) statusLine.textContent = s; },
    leave: () => { braille.hold(false); location.href = 'index.html'; },
  });
  audio.wake();
  game.welcome();
  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    try { game.frame(dt); } catch (e) { console.error(e); }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// Every touch, tap and key press wakes the sound if the phone has stopped it:
// these are the moments a phone allows sound to start again.
//
// (Web 8.2.12, Russell, 28 November 2026: on an iPhone and an iPad the sounds dropped out
// during play until he tapped the screen.) An iPhone lets a NEW sound engine start only
// inside a touch that it counts as a tap: a finger put down and lifted again without
// moving. The lift that ends a swipe or a slide does not count (WebKit bugs 212117 and
// 248265), and the game is played with swipes. So each touch is watched from its start:
// `tap` is true for a key press, a click, and a touch whose fingers all lifted within
// TAP_MS without any of them moving more than TAP_PX. Only then is a new engine made (a
// fresh one for the run, or a spare if the old one has stopped: js/audio.js fresh and
// wake); after any other touch the engine there is only asked to carry on.
// (8.2.15: as the game's own taps, js/gestures.js TAP_MOVE, a little more time allowed. What the
// phone itself counts as a tap is its own affair: an engine made at a touch it does not count
// simply does not start, and is closed; js/audio.js fresh.)
const TAP_PX = 22;
const TAP_MS = 600;
const fingers = new Map();    // finger -> where and when it came down
let touchMoved = false;       // some finger of this touch has moved, or stayed down too long
let touchMost = 0;            // the most fingers down at once in this touch
let manyRefused = false;      // (8.2.15) this phone would not start an engine at a tap of several fingers
const passive = { capture: true, passive: true };
document.addEventListener('touchstart', (e) => {
  if (e.touches.length === e.changedTouches.length) { fingers.clear(); touchMoved = false; touchMost = 0; }   // the first fingers of a new touch
  touchMost = Math.max(touchMost, e.touches.length);
  for (const t of e.changedTouches) fingers.set(t.identifier, [t.clientX, t.clientY, performance.now()]);
}, passive);
document.addEventListener('touchmove', (e) => {
  for (const t of e.changedTouches) {
    const f = fingers.get(t.identifier);
    if (f && Math.hypot(t.clientX - f[0], t.clientY - f[1]) > TAP_PX) touchMoved = true;
  }
}, passive);
document.addEventListener('touchcancel', () => { fingers.clear(); touchMoved = true; }, passive);
function isTap(e) {
  if (e.type === 'keydown') return !e.repeat;
  if (e.type === 'click') return true;
  if (e.type === 'pointerup') return e.pointerType !== 'touch';   // (a finger's lift is judged at its touchend)
  // touchend
  const now = performance.now();
  for (const t of e.changedTouches) {
    const f = fingers.get(t.identifier);
    if (!f || now - f[2] > TAP_MS) touchMoved = true;
    fingers.delete(t.identifier);
  }
  return e.touches.length === 0 && !touchMoved;
}
for (const type of ['touchend', 'pointerup', 'click', 'keydown']) {
  document.addEventListener(type, (e) => {
    if (!audio) return;
    let tap = false;
    try { tap = isTap(e); } catch (err) { tap = false; }
    // (6.3.7) After a run, the first touch on the main menu makes a fresh sound engine
    // for the next one: here, inside the touch, the only place a phone lets one start.
    // (8.2.12: inside a tap, and on trial.)
    // (8.2.15, Russell, 28 November 2026: during play the engine was no longer being changed,
    // and the static was back.) No quiet moment is asked for any more: nothing is cut short by
    // the change.
    // (8.2.16, Russell, the same day: the static was still there in Chaos.) 8.2.15 made the
    // next engine at any tap and kept it standing by, so it was no longer fresh when the game
    // moved into it. Now one is made only when the game wants one (game.freshSoundWanted: the
    // engine in use is old enough, or a run has ended), here, inside the tap, and the game
    // moves into it the moment it has started. (Old enough: two minutes at a key press, one
    // minute at a touch, as a phone counts few of a player's touches as taps.) A tap of several
    // fingers that this phone will not start an engine for is not tried again.
    try {
      const many = e.type === 'touchend' && touchMost > 1;
      if (tap && game && game.freshSoundWanted && !(many && manyRefused) && audio.canFresh() && game.freshSoundWanted(e.type !== 'keydown')) {
        audio.fresh({ when: () => game.freshSoundDue(), inRun: () => !!(game.playing && !game.isPaused),
          done: (ok, why) => { if (!ok && why === 'unstarted' && many) manyRefused = true; } });
      }
    } catch (err) { console.error(err); }
    audio.wake(tap);
  }, passive);
}

function onGesture(g) {
  if (audio) audio.resume();
  if (!started) {
    if (g === 'up' || (g === 'enter' && ready)) begin();
    return;
  }
  game.input(g);
}
const gestures = new Gestures($('stage'), onGesture);
gestures.braille = braille;
// (8.2.12) Before Start has been pressed, Enter and Space on a button or a link of this page
// are that control's own. The game's keys are listened for from the moment the page opens,
// and took them: on a computer, Enter on the Start button did nothing.
$('intro').addEventListener('keydown', (e) => {
  if (!audio && (e.key === 'Enter' || e.key === ' ') && e.target && e.target.closest && e.target.closest('button, a')) e.stopPropagation();
});

$('start').addEventListener('click', start);
// (7.1.4) Refresh and check for updates, at the top of the play page.
if ($('refresh')) {
  if (LOADED) $('refresh-note').textContent = `Version ${LOADED}.`;
  $('refresh').addEventListener('click', () => {
    if (audio) return;            // (the button is on the start screen only)
    $('refresh').disabled = true;
    refreshNow((text) => { $('refresh-note').textContent = text; }).then((going) => { if (!going) $('refresh').disabled = false; });
  });
}

// An old kept copy of the play page opens itself afresh once, and only while Start
// has not been pressed (js/version.js); the saved scores are never touched.
freshen({ stillOk: () => !audio });

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (game) game.autoPause(); }
  else {
    if (audio) audio.resume();
    // (8.2.12) The browser lets go of the screen's wake lock whenever the page is hidden; a
    // run still going asks for it again, or the phone could lock itself during a long listen.
    if (game && game.playing) game._wake(true);
  }
});

// For the tests: the running game, when there is one.
window.__el = { get game() { return game; }, get audio() { return audio; }, speech, braille, gestures };
