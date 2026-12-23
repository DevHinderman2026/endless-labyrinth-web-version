// The clock's voice, one rule for the whole game (web 10.0.12, Russell, 23 December 2026: Bella "would announce 150
// seconds ... that shouldn't happen, and every time if the clock hits 30 seconds it should say 30 seconds left").
// His choices, one at a time:
//   - every minute, then thirty seconds. The long clocks, Chaos's and World Survival's, keep their fewer calls until the last
//     four minutes.
//   - the last CLOCK_BEEPS seconds beep, and Bella counts the last CLOCK_COUNT of them.
//   - asked, she says "2 minutes 30 seconds left.", the same words in every mode and event.
// The Abyss's fifteen seconds for each glass case keep their own countdown (js/modes/abyss.js _abClockBell).

const plural = (n, word) => (n === 1 ? word : `${word}s`);

export const CLOCK_BEEPS = 15;
export const CLOCK_COUNT = 5;
export const CLOCK_LAST_CALL = 30;
export const CLOCK_CLOSE = 240;            // from here every minute is called, on a long clock too

// Seconds as words: "4 minutes 12 seconds".
export function spokenTime(seconds) {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60); const r = s % 60;
  if (!m) return `${r} ${plural(r, 'second')}`;
  if (!r) return `${m} ${plural(m, 'minute')}`;
  return `${m} ${plural(m, 'minute')} ${r} ${plural(r, 'second')}`;
}

// A clock as it stands, asked for: "2 minutes 30 seconds left."
export function timeLeftLine(seconds) { return `${spokenTime(Math.trunc(Math.max(0, seconds)))} left.`; }

// Time won: "15 more seconds", "1 more minute", "1 minute 30 seconds more".
export function moreTime(seconds) {
  if (seconds < 60) return `${seconds} more ${plural(seconds, 'second')}`;
  if (seconds % 60 === 0) return `${seconds / 60} more ${plural(seconds / 60, 'minute')}`;
  return `${spokenTime(seconds)} more`;
}

// What a clock says as it runs from `before` down to `now` in one frame. `keep` holds what it remembers between frames
// (`clockSeen`, `lastBeepSecond`; a mode that gives or takes time sets lastBeepSecond to -1). `far(m)`: whether minute m is
// called while more than CLOCK_CLOSE is left. A clock lifted over a call by a credit says it again on its way down; one that a
// mistake took straight past thirty says where it stands.
export function clockCalls(game, keep, before, now, { far = () => true, beeps = true, quiet = false } = {}) {
  const from = Math.max(before, keep.clockSeen || 0);
  keep.clockSeen = now;
  if (now <= 0) return;
  if (from > CLOCK_LAST_CALL && now <= CLOCK_LAST_CALL) {
    if (now > CLOCK_LAST_CALL - 2) game.tts.speak(`${CLOCK_LAST_CALL} seconds left.`);
    else if (now > CLOCK_BEEPS + 1) game.tts.speak(timeLeftLine(now), { interrupt: false });     // (behind what the mistake itself says)
  } else if (!quiet) {
    const m = Math.ceil(now / 60);
    if (now > CLOCK_LAST_CALL && before > m * 60 && before - now < 2 && (m * 60 <= CLOCK_CLOSE || far(m))) game.tts.speak(`${m} ${plural(m, 'minute')} left.`);
  }
  if (!beeps) return;
  const s = Math.ceil(now);
  if (s > CLOCK_BEEPS || s === keep.lastBeepSecond) return;
  keep.lastBeepSecond = s;
  game.audio.play('countdown', { keep: true });
  if (s <= CLOCK_COUNT) game.tts.speak(`${s}.`, { interrupt: true });
}
