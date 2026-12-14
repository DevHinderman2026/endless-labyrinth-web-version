// The clock a player is told (web 9.1.3; Russell, 11 December 2026).
//
// Since 9.1.0 an event that turns with you starts with 15 percent more time than its file
// gives (engine.js _evTimeScale). An event's description is written in its file, which is
// signed and shared with the Windows game, so it still names the file's clock: Shattered
// Heaven's says three minutes, and a run has 3 minutes 27 seconds. Russell chose that the
// game says the real clock itself, after the description, with no event file changed:
// "With turning, your clock is 3 minutes 27 seconds."
//
// This file has no imports but the schema, so the Events page (calendar.js) can use it
// without loading the game. Its two numbers are the engine's own (tests/web913.mjs checks
// that they are equal).

import { hasClock } from './schema.js';

export const TOLD_FIXED_MISSIONS = ['reflex', 'dance'];   // engine.js EVENT_FIXED_MISSIONS: these do not turn
export const TOLD_TURN_TIME = 1.15;                        // engine.js EVENT_TURN_TIME

// The seconds a run of this event starts with (0: it has no clock). Survive keeps its file's
// clock, since the clock is what you must outlast there; so do Reflex and Dance, which do not turn.
export function realClock(ev) {
  if (!ev || !ev.clock || !hasClock(ev)) return 0;
  const scaled = ev.mission !== 'survive' && !TOLD_FIXED_MISSIONS.includes(ev.mission);
  return scaled ? Math.round(ev.time_limit_seconds * TOLD_TURN_TIME) : ev.time_limit_seconds;
}

// A clock in words: '3 minutes 27 seconds', '2 minutes', '45 seconds', '1 minute 1 second'.
export function clockWords(seconds) {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60); const r = s % 60;
  const parts = [];
  if (m) parts.push(`${m} minute${m === 1 ? '' : 's'}`);
  if (r || !m) parts.push(`${r} second${r === 1 ? '' : 's'}`);
  return parts.join(' ');
}

// The line once said after an event's description ("With turning, your clock is 3 minutes 27 seconds.", 9.1.3).
// (9.1.4, Russell, 14 December 2026: "change every event description so it matches the time you get"; asked what
// should become of this line, he chose to remove it completely.) Every description is rewritten to state the
// clock a run really has, and signed again by him, so the game adds nothing: this is always empty now. realClock
// and clockWords stay: they are how the rewritten descriptions are checked (tests/web914.mjs).
export function clockLine(ev) { return ''; }
