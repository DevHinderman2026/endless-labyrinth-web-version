// The play page's guard (web 8.4.19, Russell, 6 December 2026: "the game is not checking for
// updates when I click refresh").
//
// Until 8.4.19 the Refresh button and the update check on opening were wired up inside js/main.js,
// which imports the whole game. In 8.4.16 and 8.4.17 one game file had a mistake that stopped it
// from loading, so js/main.js never ran: Start did nothing, and neither did Refresh, the one button
// meant to get a player out of exactly that.
//
// This file is loaded by the play page on its own, before js/main.js, and imports nothing of the
// game: only js/version.js (which needs js/packs.js for the name of the sound packs' store). So
// whatever happens to the game's files:
// - Refresh and check for updates always works on the start screen;
// - a kept copy of an older page always opens itself afresh once (js/version.js freshen);
// - if the game has not loaded, pressing Start says so, and says to press Refresh, instead of
//   doing nothing.
// js/main.js sets document.body.dataset.ready when it has loaded, and dataset.playing once Start
// has started the sound.

import { freshen, refreshNow, LOADED } from './version.js';

const $ = (id) => document.getElementById(id);
const playing = () => !!(document.body && document.body.dataset.playing);
const ready = () => !!(document.body && document.body.dataset.ready);

const refresh = $('refresh');
const note = $('refresh-note');
const say = (text) => { if (note) note.textContent = text; };

if (refresh) {
  if (LOADED) say(`Version ${LOADED}.`);
  refresh.addEventListener('click', () => {
    if (playing()) return;            // (the button is on the start screen only)
    refresh.disabled = true;
    refreshNow(say).then((going) => { if (!going) refresh.disabled = false; });
  });
}

// The game did not load: Start tells you, rather than staying silent. A file of the game that
// cannot be read is reported to the page as an error before js/main.js would run; a game merely
// still arriving on a slow connection is not an error, and Start says to wait a moment.
let failed = false;
// (10.0.21, the bug hunt) In the capture phase: a file that cannot be fetched raises its error on its own script element,
// which never reaches the window otherwise, so Start said "still loading" for ever.
window.addEventListener('error', () => { if (!ready()) failed = true; }, true);
const NOT_LOADED = 'The game could not load. Press Refresh and check for updates, at the top of this page.';
const STILL = 'The game is still loading. Press Play the Game again in a moment.';
const start = $('start');
if (start) {
  start.addEventListener('click', () => {
    if (ready() || playing()) return;
    const text = failed ? NOT_LOADED : STILL;
    say(text);
    const progress = $('progress');
    if (progress) progress.textContent = text;
    try {
      const u = new SpeechSynthesisUtterance(text);
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } catch (e) { /* no speech: the words on the page remain */ }
  });
}

// An old kept copy of the play page opens itself afresh once, and only while Start has not been
// pressed; the saved scores are never touched.
freshen({ stillOk: () => !playing() });
