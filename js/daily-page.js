// The Daily Challenge page (web 8.5.4, Russell's design, 7 December 2026): today's challenge, your
// streak and title, and a calendar of the past thirty days, each day's task and twist with your
// medal. Read from this browser alone, like Game Stats; nothing is sent anywhere. Tomorrow's
// challenge is never shown.

import { KEY } from './storage.js';
import { easternDay, shiftDay, challengeFor, dayResult, triesLeft, streak, bestStreak, titleFor, medalCounts, MEDALS, triesAllowed,
  timeWords, secondsToNextDay } from './daily.js';

const $ = (id) => document.getElementById(id);
const FIRST_DAY = '2026-12-07';        // the first Daily Challenge (web 8.5.0)
const DAYS_SHOWN = 30;

function el(tag, text, attrs = {}) {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}

function settings() {
  try {
    const raw = window.localStorage.getItem(KEY);
    const data = raw ? JSON.parse(raw) : null;
    return { ...((data && data.settings) || {}) };
  } catch (e) { return null; }
}

function dayWords(day) {
  const [y, m, d] = day.split('-').map(Number);
  try { return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }); } catch (e) { return day; }
}

function medalWords(r) {
  if (r.medal) return `your medal: ${MEDALS[r.medal]}`;
  if (r.tries) return 'played, no medal';
  return 'not played';
}

export function showDaily() {
  const st = settings();
  const note = $('daily-note');
  if (st === null) { note.textContent = 'Your Daily Challenge results could not be read from this browser just now. Try again later.'; return; }
  const today = easternDay();
  const ch = challengeFor(today);
  const r = dayResult(st, today);

  // Today.
  const box = $('daily-today');
  box.replaceChildren();
  box.append(el('h3', `${dayWords(today)}: ${ch.name}`));
  if (ch.kind === 'mode') box.append(el('p', `Difficulty: ${ch.level}.`));
  box.append(el('p', ch.task));
  if (ch.twistWords) box.append(el('p', ch.twistWords));
  if (ch.note) box.append(el('p', ch.note));                     // (8.9.7) the developer's note on the day
  box.append(el('p', `How you move: ${ch.moves}`));            // (8.9.7)
  const ul = el('ul');
  for (const line of ch.medalWords) ul.append(el('li', line));
  box.append(ul);
  const left = triesLeft(st, today);
  box.append(el('p', r.medal === 3 ? 'You earned gold today, so today\'s challenge is done.'
    : `${r.medal ? `Your best today: ${MEDALS[r.medal]}. ` : r.tries ? 'No medal yet today. ' : ''}Tries left: ${left} of ${triesAllowed(st, today)}.`));
  box.append(el('p', `A new challenge comes at midnight, Eastern time, in ${timeWords(Math.round(secondsToNextDay() / 60) * 60)}.`));

  // Streak and title.
  const run = streak(st, today); const best = bestStreak(st); const title = titleFor(best); const mc = medalCounts(st);
  const sl = el('ul');
  sl.append(el('li', `Current streak: ${run} ${run === 1 ? 'day' : 'days'} in a row with a medal.`));
  sl.append(el('li', `Longest streak: ${best} ${best === 1 ? 'day' : 'days'}.`));
  sl.append(el('li', title ? `Your title: ${title}.` : 'Title: none yet.'));
  sl.append(el('li', `Medals earned: ${mc.gold} gold, ${mc.silver} silver, ${mc.bronze} bronze.`));
  $('daily-streak').replaceChildren(sl);

  // The past days, newest first, back to the first Daily Challenge.
  const list = el('ul');
  for (let i = 1; i <= DAYS_SHOWN; i++) {
    const day = shiftDay(today, -i);
    if (day < FIRST_DAY) break;
    const c = challengeFor(day);
    const res = dayResult(st, day);
    const twist = c.twist ? ` Twist: ${c.twistWords.replace(/^Today's twist, /, '')}` : '';
    // (8.9.7) A day the developer changed during the day says so.
    const changed = c.note ? ' Changed by the developer during the day: its tries, medals and leaderboard were cleared.' : '';
    list.append(el('li', `${dayWords(day)}: ${c.name}. ${c.task}${twist}${changed} ${medalWords(res).charAt(0).toUpperCase() + medalWords(res).slice(1)}.`));
  }
  const past = $('daily-past');
  past.replaceChildren(list.children.length ? list : el('p', 'No past days yet: the first Daily Challenge was on Monday, December 7, 2026.'));
  note.textContent = 'Everything here comes from this browser alone. Play the Daily Challenge from its button on the play page, above Play the Game.';
}

if (typeof document !== 'undefined' && $('daily-note')) {
  try { showDaily(); } catch (e) { console.error(e); $('daily-note').textContent = 'The Daily Challenge could not be shown just now. Please try again later.'; }
}
