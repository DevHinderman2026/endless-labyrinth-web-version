// The alerts on the home page (web 1.4.0, Russell's design; a region named Alert since the evening of
// 6 November 2026), and the Update History's own (at the end of the file).
//
// Each is a REGION NAMED "Alert" (role="region", aria-label="Alert"), the way Google's
// sites do it: a screen reader says "Alert, region" on entering it and "end of
// region" on leaving, and lists it among the page's landmarks. It is deliberately
// not role="alert": a live alert speaks over whatever the screen reader is already
// reading, which cut the player off (Russell, testing with VoiceOver). None of them
// can be dismissed.
//
// Each appears by itself and goes away by itself, like an event, judged by internet
// time from this site's own Date header, never by the device's clock; if the internet
// time cannot be read, none is shown. The region is added by script at the very top of
// the page, so it is the first thing a screen reader reaches; being a plain region, not
// a live one, it never interrupts.
//
// The Windows version was retired on 18 December 2026 (web 9.1.26): the home page says so
// for ALERT_DAYS (30), whether or not GitHub answers. The ordinary alert for a new Windows
// release stays, only for a release newer than 4.0.0, the latest version, in case Windows
// returns one day. (Until then there were also an alert of 4.0.0's own, spoken over the
// screen reader, and one saying that 4.0.0 was coming: web 5.2.0 to 9.1.25.)

import { el } from './site.js';
import { SCORES_RESET_AT } from './storage.js';

export const RELEASE_API = 'https://api.github.com/repos/DevHinderman2026/Endless-Labyrinth/releases/latest';
export const RELEASE_PAGE = 'https://github.com/DevHinderman2026/Endless-Labyrinth/releases/latest';
export const ALERT_DAYS = 30;
export const FINAL_WINDOWS_VERSION = '4.0.0';
const TIME_URL = 'packs/manifest.json';   // the game's own site, for the time

// The time now from this site (seconds since 1970), or null.
async function siteTime() {
  try {
    const res = await fetch(TIME_URL, { method: 'HEAD', cache: 'no-store' });
    const d = res.headers.get('Date');
    const t = d ? Date.parse(d) : NaN;
    return Number.isFinite(t) ? t / 1000 : null;
  } catch (e) {
    return null;
  }
}

// The latest release: { version, published (seconds since 1970), url }, or null.
async function latestRelease() {
  try {
    const res = await fetch(RELEASE_API, { cache: 'no-store', headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) return null;
    const info = await res.json();
    const m = /^[vV]?(\d+(?:\.\d+){0,3})$/.exec(String(info.tag_name || '').trim());
    const published = Date.parse(info.published_at || '');
    if (!m || !Number.isFinite(published)) return null;
    return { version: m[1], published: published / 1000, url: String(info.html_url || RELEASE_PAGE) };
  } catch (e) {
    return null;
  }
}

// Whether an alert that began at `published` is shown, now being `now`.
export function alertDue(published, now, days = ALERT_DAYS) {
  if (published === null || now === null) return false;
  return now >= published && now < published + days * 86400;
}

export function alertText(version) {
  return `Update available for Windows: Endless Labyrinth ${version} includes important bug fixes and `
    + 'stability improvements that make gameplay considerably easier. For the best experience, we strongly '
    + 'recommend downloading the update.';
}

export function buildAlert(release) {
  return el('section', { role: 'region', 'aria-label': 'Alert', class: 'site-alert', id: 'windows-update-alert' }, [
    el('p', {}, [
      el('strong', { text: 'Update available for Windows: ' }),
      `Endless Labyrinth ${release.version} includes important bug fixes and stability improvements that make `
      + 'gameplay considerably easier. For the best experience, we strongly recommend downloading the update. ',
      el('a', { href: release.url, text: `Download Endless Labyrinth ${release.version} for Windows` }),
      '.',
    ]),
  ]);
}

// ------------------------------------------------------------------ the Windows version retired (web 9.1.26)
// Russell, 18 December 2026: the Windows version is retired. (28 December 2026: retired for now, and an update may come.) The
// home page says so, in words he approved, for thirty days from that day, judged by internet time,
// and then it goes by itself. A plain region, not spoken over the screen reader. It does not wait
// for GitHub. It takes the place of every older Windows alert.
export const RETIRED_ALERT = {
  from: Date.UTC(2026, 11, 18, 16, 0, 0) / 1000,
  days: ALERT_DAYS,
  heading: 'The Windows version of Endless Labyrinth is retired for now.',
  text: ' Version 4.0.0 is the latest version, and an update may come in the future. You can keep playing it, '
    + 'and it can still be downloaded, but new events may need the website. The website has every mode and all new '
    + 'updates, and it plays on Windows computers in your browser, with nothing to install.',
};

export function retiredAlertDue(now, a = RETIRED_ALERT) { return alertDue(a.from, now, a.days); }

export function buildRetiredAlert(a = RETIRED_ALERT) {
  return el('section', { role: 'region', 'aria-label': 'Alert', class: 'site-alert', id: 'windows-retired-alert' }, [
    el('p', {}, [el('strong', { text: a.heading }), a.text]),
  ]);
}

// [major, minor, patch] of a version such as '4.0.0', for comparing.
function versionParts(v) { return String(v).split('.').map((x) => parseInt(x, 10) || 0).concat([0, 0, 0]).slice(0, 3); }
export function isNewerVersion(a, b) {
  const x = versionParts(a); const y = versionParts(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

// ------------------------------------------------------------------ the high scores reset (web 6.3.5)
// Russell, 21 November 2026: every mode's high score board was set back to 0 for all
// players (see SCORES_RESET_AT in storage.js; not the Event High Scores). The home page
// says so in a region named Alert, above the Windows alert, for six hours from the
// reset, judged by internet time, and then it goes by itself. It is a plain region,
// not spoken over the screen reader.
export const SCORES_ALERT = {
  from: SCORES_RESET_AT / 1000,
  hours: 6,
  heading: 'High scores reset: ',
  text: 'with so much refined in the game over the last few updates, every high score board on the website has been '
    + 'set back to zero for all players, so everyone starts fresh. Event High Scores, play time and runs are not affected.',
};

export function scoresAlertDue(now, a = SCORES_ALERT) {
  return now !== null && now >= a.from && now < a.from + a.hours * 3600;
}

export function buildScoresAlert(a = SCORES_ALERT) {
  return el('section', { role: 'region', 'aria-label': 'Alert', class: 'site-alert', id: 'scores-reset-alert' }, [
    el('p', {}, [el('strong', { text: a.heading }), a.text]),
  ]);
}

// ------------------------------------------------------------------ the Daily Challenge's twists removed (web 9.1.12)
// Russell, 15 December 2026: "remove the daily twists from the challenges altogether and post a new developer
// announcement in the chat as well as an alert on the homepage of the actual site". The day's twist, No Report,
// was not valid; twists are gone from the Daily Challenge (9.1.11), and that day's tries, medals and board were
// cleared for everyone. The home page says so in a region named Alert, at the very top, from the moment of the
// reset until the end of the next day in Eastern time, judged by internet time, and then it goes by itself. A
// plain region, as the high scores alert was: not spoken over the screen reader.
export const DAILY_ALERT = {
  from: Date.UTC(2026, 11, 15, 13, 6, 0) / 1000,      // 8:06 AM Eastern, 15 December 2026: when the day began again
  until: Date.UTC(2026, 11, 17, 5, 0, 0) / 1000,      // midnight Eastern at the end of 16 December
  heading: 'Daily Challenge: ',
  text: 'twists have been removed from the Daily Challenge altogether. The twist on Tuesday, 15 December, was No Report, '
    + 'which made the double tap report and the clock key silent, and it was not valid for that challenge. From now on '
    + 'every day is its task, its clock and its medals, and nothing more. The challenge of 15 December began again for '
    + 'everyone: every try, medal and leaderboard score of that day from before the change was cleared, so everyone got '
    + 'fresh tries and a fresh board. Streaks from earlier days were kept. ',
  link: ['daily.html', 'The Daily Challenge page'],
};

export function dailyAlertDue(now, a = DAILY_ALERT) {
  return now !== null && now >= a.from && now < a.until;
}

export function buildDailyAlert(a = DAILY_ALERT) {
  return el('section', { role: 'region', 'aria-label': 'Alert', class: 'site-alert', id: 'daily-twists-alert' }, [
    el('p', {}, [el('strong', { text: a.heading }), a.text, el('a', { href: a.link[0], text: a.link[1] }), '.']),
  ]);
}

// A Windows alert goes just below the high scores alert or the Daily Challenge's, if one is showing.
function placeAlert(alert) {
  const first = document.getElementById('scores-reset-alert') || document.getElementById('daily-twists-alert');
  if (first) { first.after(alert); return; }
  const header = document.querySelector('header.site');
  if (header) header.before(alert); else document.body.prepend(alert);
}

export async function showUpdateAlert() {
  const github = latestRelease();                // asked at once, but nothing below the time waits for it
  const now = await siteTime();
  if (scoresAlertDue(now)) {
    const header = document.querySelector('header.site');
    if (header) header.before(buildScoresAlert()); else document.body.prepend(buildScoresAlert());
  }
  // (9.1.12) The Daily Challenge's twists removed: the first thing on the page, while it is due.
  if (dailyAlertDue(now)) {
    const header = document.querySelector('header.site');
    if (header) header.before(buildDailyAlert()); else document.body.prepend(buildDailyAlert());
  }
  // (9.1.26) The Windows version retired: by the time alone.
  const retired = retiredAlertDue(now) ? buildRetiredAlert() : null;
  if (retired) placeAlert(retired);
  // A Windows release newer than the final one, should there ever be one: its own alert, and the
  // words that Windows is retired would no longer be true.
  const release = await github;
  if (!release || !isNewerVersion(release.version, FINAL_WINDOWS_VERSION)) return !!retired;
  if (retired) retired.remove();
  if (!alertDue(release.published, now)) return false;
  placeAlert(buildAlert(release));
  return true;
}

// ------------------------------------------------------------------ the Update History's alert (web 5.0.0)
// Nothing is announced inside the game (Russell, 11 November 2026: no one-time
// notices there). What a player must know about a version is said here instead:
// a region named Alert at the top of the Update History page, the same kind of
// region as the home page's, shown for ALERT_DAYS from the day the version came
// out, judged by internet time, and gone by itself after that. If the internet
// time cannot be read it is not shown.
export const HISTORY_ALERT = {
  version: '5.0.0',
  from: Date.UTC(2026, 10, 12) / 1000,        // 12 November 2026, the day 5.0.0 came out
  heading: 'New in version 5: ',
  text: 'the walking modes now turn with you. In Standard, Battle, Tower, Island and the walking levels of Chaos you '
    + 'turn where you stand and walk the way you face, as in World Survival Mode: flick or press left or right to turn, and '
    + 'swipe or press up to walk. Driving and the events keep their controls, with north always ahead. The whole game is '
    + 'now heard in binaural 3D sound, and Windows computers can play all of it here. The Windows version and this web '
    + 'version are developed side by side: compatibility between them, the events included, will be maintained to the '
    + 'highest extent that both can allow. ',
  link: ['help.html#faq-turning', 'How turning works, in the frequently asked questions'],
};

export function buildHistoryAlert(a = HISTORY_ALERT) {
  return el('section', { role: 'region', 'aria-label': 'Alert', class: 'site-alert', id: 'history-alert' }, [
    el('p', {}, [el('strong', { text: a.heading }), a.text, el('a', { href: a.link[0], text: a.link[1] }), '.']),
  ]);
}

export async function showHistoryAlert(a = HISTORY_ALERT) {
  const now = await siteTime();
  if (!alertDue(a.from, now)) return false;
  const alert = buildHistoryAlert(a);
  const header = document.querySelector('header.site');
  if (header) header.before(alert); else document.body.prepend(alert);
  return true;
}

if (typeof document !== 'undefined' && document.body && document.body.dataset.updateAlert === 'home') {
  showUpdateAlert().catch((e) => console.error(e));
}
if (typeof document !== 'undefined' && document.body && document.body.dataset.updateAlert === 'history') {
  showHistoryAlert().catch((e) => console.error(e));
}
