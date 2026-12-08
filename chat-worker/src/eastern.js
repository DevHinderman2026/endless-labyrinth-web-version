// Days and weeks in Eastern time (America/New_York), daylight saving included (web 8.9.0).
// A day begins at midnight Eastern, as the Daily Challenge's does (js/daily.js easternDay). A Chaos
// week runs from Sunday 12:00 AM to Saturday 11:59:59 PM Eastern, and is named by its Sunday.

const FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });

// 'YYYY-MM-DD', the day it is in Eastern time at the moment ms.
export function easternDay(ms) {
  const parts = FMT.formatToParts(new Date(ms));
  const get = (t) => parts.find((p) => p.type === t).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
// Whether text is a real date written YYYY-MM-DD.
export function isDay(text) {
  const m = typeof text === 'string' && DAY_RE.exec(text);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.toISOString().slice(0, 10) === text;
}

// The day `by` days after (or before) day.
export function shiftDay(day, by) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + by)).toISOString().slice(0, 10);
}

// 0 for Sunday ... 6 for Saturday.
export function weekday(day) { const [y, m, d] = day.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); }

// The moment (ms) Eastern midnight begins day. Eastern is 4 hours behind world time in summer and 5 in
// winter; the clocks change at 2 AM, so midnight itself is never skipped or doubled.
export function easternMidnight(day) {
  const [y, m, d] = day.split('-').map(Number);
  for (const h of [4, 5]) {
    const t = Date.UTC(y, m - 1, d, h);
    if (easternDay(t) === day && easternDay(t - 1) !== day) return t;
  }
  return Date.UTC(y, m - 1, d, 5);
}

// The Sunday the week of a day began.
export function weekOfDay(day) { return shiftDay(day, -weekday(day)); }
// The Sunday the week holding the moment ms began.
export function weekOf(ms) { return weekOfDay(easternDay(ms)); }
// The moment that week ends (the next Sunday's midnight, Eastern).
export function weekEndsAt(week) { return easternMidnight(shiftDay(week, 7)); }
