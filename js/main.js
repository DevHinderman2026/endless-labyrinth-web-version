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
import { Braille } from './braille.js';
import { GameVoice } from './voice.js';
import { easternDay, challengeFor, triesLeft, dayResult, streak, hasBonus, MEDALS, BONUS_WORDS, missionBonusWords, untilWords, secondsToNextDay, TRIES, triesAllowed, words, missionTitle, bestStreak, titleFor } from './daily.js';
import { eventHelp } from './modes/events/help.js';
import { localTestId } from './modes/events/feed.js';
import { board as lbBoard, entryWords as lbWords, api as lbApi } from './leaderboard.js';     // (8.9.0) today's board
import { startVersionReading } from './version-words.js';     // (9.1.46) version numbers read as numbers, not dates
import { prefetchResult as lbPrefetch } from './leaderboard-menu.js';     // (8.9.2) last week's result, looked for while the sounds load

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
// (8.5.0) The Daily Challenge: the day's challenge chosen on its screen, waiting for the swipe up
// (dailyWaiting) or being played (dailyRunning); the screen is open (dailyOpen).
let dailyChosen = null;
let dailyWaiting = false;
let dailyRunning = false;
// (9.1.4, Russell, 14 December 2026: "on the website, the static can appear right when a challenge starts ...
// make sure the same logic is applied throughout the whole game".) Every other run begins some seconds after the
// phone's own voice has read the main menu, in a sound engine that has had time to settle. A Daily Challenge try
// began in the very moment of the swipe that follows the screen reader being switched off, as the phone handed
// the sound back, with nothing said first. Now a try begins as every other run does: the phone's own voice says a
// short line (he chose "Daily Challenge. Starting now."), and the try starts as the line ends. The task itself is
// still not read out (8.5.3). On trial: it can be heard only on an iPhone.
const DAILY_START_LINE = 'Daily Challenge. Starting now.';
const DAILY_START_LATEST_MS = 5000;     // the try begins by then even if the voice never says it has finished
let dailyStarting = false;              // the line is being said: no gesture reaches the game until the try has begun
let dailyOpen = false;

function setText(id, text) { $(id).textContent = text; }

// (9.1.26) The Event Maker's Test on the website (js/modes/events/feed.js localTestId): the page says so.
if (localTestId()) setText('lead', `Local test of the event ${localTestId()}, from the Event Maker. Nothing you do here reaches players. ${$('lead').textContent}`);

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
    // (10.0.22, the bug hunt: with the game's Speech setting Off, the screen reader is what speaks: it must stay on.)
    if (braille.speechMuted) {
      return 'The game\'s own voice is turned off in its settings, so leave your screen reader\'s speech on: it reads each line, and so does your Braille display, '
        + 'through the game area that now has the focus; keep the focus there. Press Enter to begin.';
    }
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
  if (audio) {
    // (8.5.0) After a Daily Challenge try the sounds are loaded and the game is there: Start opens
    // its main menu.
    if (game && !dailyRunning && !$('intro').hidden) toMainMenu();
    return;
  }
  try { lbPrefetch(); } catch (e) { /* the welcome looks again */ }
  $('start').disabled = true;
  document.body.dataset.playing = '1';   // (8.4.19: js/play-guard.js leaves Refresh alone from now on)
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
  audio.voiceBusy = () => !!(speech.bella && speech.bella.playing.size);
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
    delete document.body.dataset.playing;
    return;
  }
  setText('progress', '');
  try { if (speech.bella) speech.bella.attach(); } catch (e) { speech.bella = null; }
  const text = 'Sounds loaded. ' + (dailyChosen ? dailyOffInstructions() : offInstructions());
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
  // (8.5.17, bug review) The button was left switched off once the sounds had loaded, so after a
  // Daily Challenge try "Press Play the Game for the main menu" led nowhere: a button switched off
  // takes no press, and only loading the page again reached the main menu. It is on again from here
  // (pressed before the game has begun, it does nothing: the swipe up begins).
  $('start').disabled = false;
  if (dailyChosen) dailyWaiting = true;     // (8.5.0) a swipe up or Enter now starts the Daily Challenge
  syncReading();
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
  game.onDailyDone = dailyDone;
  audio.wake();
  if (dailyChosen) startDailyRun();
  else if (localTestId()) game.openEventsMenu();      // (9.1.26) the Event Maker's Test on the website: straight to its event
  else game.welcome();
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
  if (dailyStarting) return;     // (9.1.4) a try's opening line is being said
  // (8.5.0) The Daily Challenge screen is open after a try: the game waits; a swipe up or Enter
  // starts the next try once it has been asked for.
  if (started && dailyOpen) {
    if (dailyWaiting && (g === 'up' || g === 'enter')) startDailyRun();
    return;
  }
  // (8.5.0) Start pressed after a Daily Challenge try: the main menu once the screen reader is off.
  if (started && mainMenuWaiting) {
    if (g === 'up' || g === 'enter') {
      mainMenuWaiting = false;
      if (windowsOnly()) { $('console').hidden = false; braille.hold(true); }
      $('intro').hidden = true;
      document.body.classList.add('playing');
      game.welcome();
    }
    return;
  }
  // (8.5.17, bug review) After a Daily Challenge try, back at the play page's own buttons: the game
  // waits behind them. Its main menu used to take every swipe and key there, unheard of on the page:
  // a double tap, or Enter on Play the Game, started whatever the menu stood on, under this screen.
  if (started && !$('intro').hidden) return;
  if (!started) {
    // (8.5.17, bug review) With the sounds already loaded by Play the Game and the Daily Challenge
    // screen then opened, a swipe up or the up arrow on that screen began the try at once, and counted
    // it, before Start the challenge had been pressed. The screen waits for its own button.
    if (dailyOpen && !dailyWaiting) return;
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
  // (8.5.17, bug review) ... and so they are whenever this screen is showing, unless the game is
  // waiting for the key that begins it (after the sounds have loaded, a try asked for, or the main
  // menu asked for). After a try, Enter on Play the Game went to the game's hidden menu instead.
  const beginKey = dailyWaiting || mainMenuWaiting || (ready && !started && !dailyOpen);
  if (!beginKey && (e.key === 'Enter' || e.key === ' ') && e.target && e.target.closest && e.target.closest('button, a')) e.stopPropagation();
});

$('start').addEventListener('click', start);
$('daily').addEventListener('click', () => openDaily());
$('daily-back').addEventListener('click', () => closeDaily());
$('daily-start').addEventListener('click', () => dailyStartPressed());
// (7.1.4) Refresh and check for updates, and (8.4.19) the update check as the page opens, are
// wired up by js/play-guard.js, loaded on its own before this file, so that they work even
// when a file of the game cannot load. This file says when the game is ready to start.
document.body.dataset.ready = '1';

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

// ------------------------------------------------------------------ the Daily Challenge (8.5.0)
// Its screen, read with the screen reader on: the day's task, its medals, how it works, the tries
// left and the streak; then Start the challenge, which loads the sounds (the first time), asks for
// the screen reader to be turned off, and starts the try at the swipe up or Enter, with no main menu.
// After the try, the game comes back here.

function el(tag, text) { const e = document.createElement(tag); if (text) e.textContent = text; return e; }

function missionHelp(ch) {
  const want = ('Events ' + missionTitle(ch.mission)).toLowerCase();
  const item = eventHelp().find((h) => h.title.toLowerCase() === want);
  return item ? item.desc : '';
}

function fillDaily() {
  const day = easternDay();
  const ch = challengeFor(day);
  const settings = store.settings;
  const r = dayResult(settings, day);
  const left = triesLeft(settings, day);
  const info = $('daily-info');
  info.replaceChildren();
  info.append(el('h3', `Today: ${ch.name}`));
  if (ch.kind === 'mode') info.append(el('p', `Difficulty: ${ch.level}.`));
  info.append(el('p', ch.task));
  if (ch.note) info.append(el('p', ch.note));                    // (8.9.7) the developer's note on the day
  // (8.9.7, Russell: "so that each player can come prepared") how you move in today's task.
  info.append(el('h3', 'How you move'));
  info.append(el('p', ch.moves));
  info.append(el('h3', 'Medals'));
  const ul = el('ul');
  for (const line of ch.medalWords) ul.append(el('li', line));
  info.append(ul);
  info.append(el('h3', 'How it works'));
  info.append(el('p', `Everyone gets the same challenge today, starting in the same layout. You have ${words(triesAllowed(settings, day))} tries today, and your best medal counts; a streak of thirty days in a row gives four tries a day, and one hundred gives five, for as long as it lasts. `
    + 'A try counts from the moment it starts, even if you quit it. Earn gold, and the challenge is done for the day. The challenge ends the moment you complete the task, or fail it. '
    + 'Pause, help and quitting work as in any run. A gold medal gives you a small bonus in the next day\'s challenge. '
    + `A new challenge comes at midnight, Eastern time, in ${untilWords(secondsToNextDay())}.`));
  if (ch.kind === 'mission') {
    const how = ch.missionHelp || missionHelp(ch);        // (8.9.7) the day's own version of the mission, where it differs
    if (how) { info.append(el('h3', `About ${ch.title}`)); info.append(el('p', how)); }
  }
  info.append(el('h3', 'You today'));
  info.append(el('p', r.medal === 3 ? 'You earned gold today, so today\'s challenge is done. Come back after midnight, Eastern time, for a new one.'
    : `Tries left: ${words(left)} of ${words(triesAllowed(settings, day))}. `
    + (r.medal ? `Best medal today: ${MEDALS[r.medal]}.` : r.tries ? 'No medal yet today.' : 'Not played yet today.')));
  const run = streak(settings, day);
  const title = titleFor(bestStreak(settings));
  info.append(el('p', `Streak: ${run ? `${words(run)} ${run === 1 ? 'day' : 'days'} in a row with a medal` : 'none yet'}.`
    + (title ? ` Your title: ${title}.` : ' Seven days in a row makes you a Regular, thirty a Devoted, and one hundred a Legend.')));
  info.append(el('p', 'Past days, with your medal for each, are on the Daily Challenge page of the website.'));
  if (lbApi()) showDailyBoard(info, day);
  if (hasBonus(settings, day)) {
    info.append(el('p', ch.kind === 'mode' && ch.bonus ? `Your gold yesterday gives you ${BONUS_WORDS[ch.bonus]} today.`
      : `Your gold yesterday gives you ${missionBonusWords(ch)} today.`));
  }
  const btn = $('daily-start');
  btn.disabled = left <= 0;
  btn.textContent = r.medal === 3 ? 'Gold earned today' : left <= 0 ? 'No tries left today' : 'Start the challenge';
  return ch;
}

// (8.9.0) Today's board on the Daily Challenge screen: the top five and this browser's place, read
// from the leaderboards (js/leaderboard.js) once the screen is showing. Nothing is sent.
function showDailyBoard(info, day) {
  const box = el('div');
  box.className = 'daily-board';
  box.append(el('h3', 'Today\'s board'));
  const note = el('p', 'Loading today\'s board.');
  box.append(note);
  info.append(box);
  lbBoard('daily', day, store.settings).then((b) => {
    if (!box.isConnected) return;
    if (!b) { note.textContent = 'Today\'s board could not be loaded.'; return; }
    note.textContent = b.entries.length ? `The top ${Math.min(5, b.entries.length)} of ${b.count} with a medal today:` : 'Nobody has a medal today yet.';
    if (b.entries.length) {
      const ol = el('ol');
      for (const e of b.entries.slice(0, 5)) ol.append(el('li', `${e.name}: ${lbWords(e, 'daily')}${b.me && b.me.place === e.place ? ' (you)' : ''}`));
      box.append(ol);
    }
    box.append(el('p', b.me ? `Your place today: ${b.me.place} of ${b.count}.` : store.settings.leaderboards === false ? 'Leaderboards are off in the game\'s Settings, so your tries are not sent.' : 'You are not on today\'s board yet: a try that earns a medal puts you on it.'));
  }).catch(() => { note.textContent = 'Today\'s board could not be loaded.'; });
}

// (8.5.17, bug review) The Daily Challenge screen is taller than most screens, and the play page
// never scrolled: without a screen reader, its lower part, with Start the challenge and Back, could
// not be reached by touch or by eye. While the screen is being read (open, and not yet waiting for
// the swipe up that begins the try) the page scrolls, and a touch is the browser's own (js/gestures.js
// leaves alone what is marked data-native). The moment a swipe is the game's again, it is as before.
function syncReading() {
  const reading = dailyOpen && !dailyWaiting;
  document.body.classList.toggle('daily-reading', reading);
  if (reading) $('stage').dataset.native = '1'; else delete $('stage').dataset.native;
  if (!reading) $('stage').scrollTop = 0;
}

function openDaily(fromRun = false) {
  dailyOpen = true;
  dailyWaiting = false;
  $('intro').hidden = false;
  $('home-buttons').hidden = true;
  $('daily-panel').hidden = false;
  document.body.classList.remove('playing');
  // (Windows) The game area lets go of the keyboard focus while the screen is read.
  braille.hold(false);     // (10.0.22: however it is opened; opened from Play the Game's wait, the focus was pulled back out of it)
  if (!fromRun) setText('lead', 'The Daily Challenge: one task a day, the same for everyone.');
  dailyChosen = fillDaily();
  syncReading();
  $('stage').scrollTop = 0;
  $('daily-heading').focus();
}

function closeDaily() {
  dailyOpen = false;
  dailyWaiting = false;
  if (!dailyRunning) dailyChosen = null;
  syncReading();
  $('daily-panel').hidden = true;
  $('home-buttons').hidden = false;
  // (8.5.17, bug review) Sounds loaded but the game not begun yet: the swipe up still begins it, and
  // Play the Game has nothing more to load, so the words say that again.
  setText('lead', game ? 'Press Play the Game for the main menu.' : ready ? 'Sounds loaded. ' + offInstructions()
    : 'Wear headphones. Press Play the Game to load the game\'s sounds. The game will then ask you to turn your screen reader off while you play (on Windows, only its speech).');
  $('daily').focus();
  if (ready && !game) braille.hold(true);     // (10.0.22: Windows, the sounds loaded: Enter is the game's again)
}

function dailyOffInstructions() {
  return offInstructions().replace(/to begin\./, 'to begin the Daily Challenge.');
}

function dailyStartPressed() {
  if (dailyRunning) return;
  const day = easternDay();
  if (!dailyChosen || dailyChosen.day !== day) {     // midnight has passed
    const changed = !!dailyChosen;
    dailyChosen = fillDaily();
    // (10.0.21, the bug hunt) The screen was open over midnight: the new day's challenge is not begun, and no try counted,
    // on a task the player never read. They are told, and press Start again when they have read it.
    if (changed) {
      dailyWaiting = false;
      syncReading();
      const text = 'A new day has begun, so the Daily Challenge has changed. Read the new challenge, then press Start the challenge again.';
      setText('lead', text);
      speech.speak(text);
      return;
    }
  }
  if (triesLeft(store.settings, day) <= 0) { fillDaily(); return; }
  if (!audio) { start(); return; }                // the first time: load the sounds; begin() starts the try
  if (!ready) return;                             // still loading
  if (!dailyWaiting) {
    dailyWaiting = true;
    syncReading();
    const text = dailyOffInstructions();
    setText('lead', text);
    speech.speak(text);
    return;
  }
  startDailyRun();
}

function startDailyRun() {
  if (!game || dailyRunning || dailyStarting) return;
  if (dailyChosen && dailyChosen.day !== easternDay()) { dailyStartPressed(); return; }     // (10.0.21: midnight passed while it waited for the swipe: told, not begun)
  const ch = dailyChosen && dailyChosen.day === easternDay() ? dailyChosen : challengeFor(easternDay());
  dailyOpen = false;
  dailyWaiting = false;
  syncReading();
  $('intro').hidden = true;
  document.body.classList.add('playing');
  if (windowsOnly()) { $('console').hidden = false; braille.hold(true); }
  const begin = () => {
    if (!game.startDaily(ch)) {
      // No try left (another copy of the game used it): back to the screen.
      speech.speak('No tries left today. Turn your screen reader back on to read the Daily Challenge.');
      openDaily(true);
      return;
    }
    dailyRunning = true;
  };
  if (triesLeft(store.settings, ch.day) <= 0) { begin(); return; }
  // (9.1.4) The phone's own voice first, then the try, as its line ends (see DAILY_START_LINE).
  dailyStarting = true;
  let guard = 0;
  const go = () => {
    if (!dailyStarting) return;
    dailyStarting = false;
    clearTimeout(guard);
    begin();
  };
  guard = setTimeout(go, DAILY_START_LATEST_MS);
  speech.speak(DAILY_START_LINE, { interrupt: true, after: go, now: true, device: true });
}

// The try has ended and its result has been said: back to the screen.
function dailyDone() {
  dailyRunning = false;
  openDaily(true);
  setText('lead', 'Your try has ended. Turn your screen reader back on to read your result below.');
}

// Start, after a Daily Challenge try: the game's main menu, as a normal start would give.
function toMainMenu() {
  dailyOpen = false;
  dailyWaiting = false;
  dailyChosen = null;
  syncReading();
  $('daily-panel').hidden = true;
  $('home-buttons').hidden = false;
  const text = offInstructions();
  setText('lead', text);
  speech.speak(text);
  mainMenuWaiting = true;
  braille.hold(true);     // (10.0.22: Windows: the game area has the focus again, for the Enter that begins)
}
let mainMenuWaiting = false;

startVersionReading();     // (9.1.46) the play page too, its Refresh message included
