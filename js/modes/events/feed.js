// The event feed and Event High Scores (the desktop's EventFeed and EventScores,
// from event_engine.py).
//
// Events are the small JSON files in the "events" folder of the game's GitHub
// repository, the very files the Windows game reads. The feed fetches that folder in
// the background, checks every file (its signature, then its settings) and keeps
// the ones that pass.
//
// Live means live by internet time. A browser cannot read the time from GitHub's
// answer (another site's Date header is hidden from scripts), so the time comes from
// the Date header of a request to this game's own website, made at the same moment;
// only if that fails is the device's clock used. From there it counts on with a
// clock the device's date settings cannot move (performance.now).

import { checkEvent, status as eventStatus, newerStub } from './schema.js';
import { checkSignature, pyParse, pyPlain, PyInt } from './sign.js';

export const GITHUB_OWNER = 'DevHinderman2026';
export const GITHUB_REPO = 'Endless-Labyrinth';
export const GITHUB_BRANCH = 'main';
export const EVENTS_API = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/events?ref=${GITHUB_BRANCH}`;
export const EVENTS_REFRESH = 120.0;      // seconds before opening the Events menu checks again
export const EVENT_START_CHECK = 60.0;    // an event is checked again before a run starts if the list is older than this
const TIME_URL = 'packs/manifest.json';   // the game's own site, for the time
export const PROTECTED_KEY = 'endless-labyrinth-web-protected-events';
export const EVENT_SCORES_KEY = 'endless-labyrinth-web-event-scores';
const SCORES_KEY = EVENT_SCORES_KEY;

const monotonic = () => performance.now() / 1000;

// (9.1.26, Russell, 18 December 2026: with the Windows game retired, its local test mode, the one place an event
// could be played before it was published, went with it.) The Event Maker's Test on the website button serves a copy
// of this website from the developer's own computer and opens play.html?testevent=<id>: the Events menu then holds that
// one event, from the Event Maker (LOCAL_TEST_URL), live whatever its dates, and a run of it is not kept. Only ever
// at localhost: on the website itself the address says nothing to the game. Its signature and settings are checked as
// a published event's are, so what plays here is what players would get.
export const LOCAL_TEST_URL = 'local-test/event.json';
export function localTestId() {
  try {
    if (!['localhost', '127.0.0.1'].includes(location.hostname)) return null;
    return new URLSearchParams(location.search).get('testevent') || null;
  } catch (e) { return null; }
}

// [event, problems] like checkEvent, but only for an event the developer signed.
// The file is read from its own text, so the signature is checked against exactly
// what was published.
export async function trusted(text) {
  let tree;
  try {
    tree = pyParse(String(text).replace(/^﻿/, ''));
  } catch (e) {
    return [null, [`Could not read it: ${e.message}`]];
  }
  const [ok, why] = await checkSignature(tree);
  if (!ok) return [null, [why]];
  const fmt = tree instanceof Map ? tree.get('format') : undefined;
  const plain = pyPlain(tree);
  const [ev, errors] = checkEvent(plain, fmt === undefined || fmt instanceof PyInt);
  if (errors.length || !ev) {
    // web 5.0.0: an event made for a newer version of the game is not left out: it
    // is listed, with what to do about it.
    const stub = newerStub(plain);
    if (stub) return [stub, []];
  }
  return [ev, errors];
}

class HttpError extends Error {
  constructor(code) { super(`HTTP ${code}`); this.code = code; }
}

async function get(url, timeout = 10000) {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), timeout) : null;
  try {
    const res = await fetch(url, { cache: 'no-store', headers: { Accept: 'application/vnd.github+json' }, signal: ctl ? ctl.signal : undefined });
    if (!res.ok) throw new HttpError(res.status);
    return await res.text();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// The time now from this game's own website (seconds since 1970), or null.
// (Bug sweep, 6 December 2026: given up after the same ten seconds as GitHub's requests. With no limit,
// a stalled connection held the whole check, and the Events menu said "Checking for events" and took only
// a triple tap until the browser itself gave up, minutes later. The device's clock is used then.)
async function siteTime(timeout = 10000) {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), timeout) : null;
  try {
    const res = await fetch(TIME_URL, { method: 'HEAD', cache: 'no-store', signal: ctl ? ctl.signal : undefined });
    const d = res.headers.get('Date');
    const t = d ? Date.parse(d) : NaN;
    return Number.isFinite(t) ? { t: t / 1000, at: monotonic() } : null;     // (10.0.22: with the moment it came)
  } catch (e) {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// ======================================================================== the feed
export class EventFeed {
  constructor() {
    this.events = {};             // id -> checked event (with _source 'online')
    this.problems = [];           // [file name, [problems]] for files that failed the checks
    this.online = false;
    this.clock = [null, 0.0];     // the time at the last fetch, and monotonic() then
    this.clockFrom = null;        // 'site' or 'device': where that time came from
    this.busy = false;
    this.fetchedAt = null;        // monotonic() of the last finished fetch
    this.fetchedWall = null;      // (8.2.12) and the device's own clock then (see age)
    this.changed = false;         // set when a fetch finishes; the game clears it
    this.refresh();
  }

  // (8.2.12) How long ago the last check finished, in seconds; null if none has. The
  // clock that counts on from internet time (performance.now) stands still while a phone
  // sleeps, so after a night locked with the game left open the last check still looked a
  // few seconds old: the Events menu did not check again, said an event that had ended in
  // the night was live with hours to go, and started it. The device's own clock does not
  // stand still, so the check is as old as the older of the two says. (Only for when to
  // check again: what is live is still judged by internet time alone, and a check sets
  // that anew.)
  age() {
    if (this.fetchedAt === null) return null;
    const wall = this.fetchedWall === null ? 0.0 : Date.now() / 1000 - this.fetchedWall;
    return Math.max(monotonic() - this.fetchedAt, wall);
  }

  refresh(force = true) {
    if (this.busy) return;
    if (!force && this.fetchedAt !== null && this.age() < EVENTS_REFRESH) return;
    this.busy = true;
    this.pending = this._run();   // awaited by the website's Events calendar
  }

  // Resolves when the check under way has finished (the game never waits; the
  // Events calendar page does).
  async wait() { await this.pending; }

  // Whether the last check reached GitHub's events folder: false when the
  // internet was out, and false when GitHub answered with an error (its hourly
  // limit, a fault), in which case only events from an earlier check are known.
  reachedGitHub() { return this.online && !this.problems.some(([name]) => name === 'GitHub'); }

  // (9.1.26) The Event Maker's event, on the developer's own computer (see localTestId). True when this is such a page.
  async _runLocalTest() {
    const id = localTestId();
    if (!id) return false;
    const events = {}; const problems = [];
    const now = Date.now() / 1000;
    try {
      const raw = await get(LOCAL_TEST_URL);
      const [ev, errs] = await trusted(raw);
      if (errs.length || !ev || ev._website_only) problems.push([id, errs.length ? errs : ['This copy of the website is older than the event: it has a setting this copy does not know.']]);
      else {
        Object.assign(ev, { _source: 'test', _file: raw, _name: `${id}.json`, enabled: true, _start: now - 3600, _end: now + 30 * 86400 });
        events[ev.id] = ev;
      }
    } catch (e) { problems.push([id, [`The Event Maker could not be reached (${e.message}). Keep its window open while you test.`]]); }
    this.events = events; this.problems = problems; this.online = true;
    this.clock = [now, monotonic()]; this.clockFrom = 'device';
    this.busy = false; this.fetchedAt = monotonic(); this.fetchedWall = now; this.changed = true;
    return true;
  }

  async _run() {
    if (await this._runLocalTest()) return;
    let events = {}; const problems = [];
    let online = false; let serverTime = null; let serverMono = 0.0; let from = null;
    let keepPrevious = false;
    try {
      let listing = [];
      const timeAsked = siteTime();
      try {
        const body = await get(EVENTS_API);
        listing = JSON.parse(body);
        online = true;
      } catch (e) {
        // The internet answered, so its time is still trustworthy. A 404 means there
        // is no events folder (or no repository) yet: no events. Anything else -
        // GitHub's hourly limit, a fault at GitHub - says nothing about the events,
        // so the ones already known are kept.
        if (e instanceof HttpError) {
          online = true;
          if (e.code !== 404) {
            keepPrevious = true;
            problems.push(['GitHub', [`GitHub answered ${e.code}; the events from the last check are kept.`]]);
          }
        }
        listing = [];
      }
      const t = await timeAsked;
      if (online) {
        // (10.0.22, the bug hunt: the moment the time arrived, not the moment GitHub's list did, which can be ten seconds later.)
        serverMono = t !== null ? t.at : monotonic();
        serverTime = t !== null ? t.t : Date.now() / 1000;
        from = t !== null ? 'site' : 'device';
      }
      for (const item of Array.isArray(listing) ? listing : []) {
        const name = item && typeof item === 'object' ? (item.name || '') : '';
        const url = item && typeof item === 'object' ? item.download_url : null;
        if (!name.toLowerCase().endsWith('.json') || !url) continue;
        let raw;
        try {
          raw = await get(url);
        } catch (e) {
          // The file itself could not be fetched: the copy from the last check is
          // kept, so a live event never vanishes over one lost download.
          const kept = Object.values(this.events).filter((v) => v._source === 'online' && v._name === name);
          for (const v of kept) events[v.id] = v;
          problems.push([name, [`Could not download it: ${e.message}` + (kept.length ? ' The copy from the last check is kept.' : '')]]);
          continue;
        }
        let ev; let errs;
        try {
          [ev, errs] = await trusted(raw);
        } catch (e) {
          [ev, errs] = [null, [`Could not read it: ${e.message}`]];
        }
        if ((errs && errs.length) || !ev) { problems.push([name, errs]); continue; }
        ev._source = 'online';
        ev._file = raw;
        ev._name = name;
        events[ev.id] = ev;
      }
    } catch (e) {
      console.warn('Could not check for events:', e);
    } finally {
      if (keepPrevious) {
        const merged = {};
        for (const [k, v] of Object.entries(this.events)) if (v._source === 'online') merged[k] = v;
        Object.assign(merged, events);
        events = merged;
      }
      // Protected events (built-in ones such as Pumpkin Hunt) are never lost: the
      // last copy seen is kept on this device, and put back if its file ever goes
      // missing from GitHub. Done before the list is handed over.
      try { await this._keepProtected(events); } catch (e) { /* kept as it was */ }
      this.events = events;
      this.problems = problems;
      if (online) {
        this.online = true;
        this.clock = [serverTime, serverMono];
        this.clockFrom = from;
      } else {
        this.online = false;
      }
      this.busy = false;
      this.fetchedAt = monotonic();
      this.fetchedWall = Date.now() / 1000;
      this.changed = true;
    }
  }

  async _keepProtected(events) {
    let kept = {};
    try {
      kept = JSON.parse(window.localStorage.getItem(PROTECTED_KEY) || '{}');
    } catch (e) {
      kept = {};
    }
    if (!kept || typeof kept !== 'object' || Array.isArray(kept)) kept = {};
    let changed = false;
    for (const ev of Object.values(events)) {
      if (ev.protected && ev._source === 'online') {
        // The file exactly as published, signature and all, so it can be checked
        // again whenever it is used.
        if (kept[ev.id] !== ev._file) { kept[ev.id] = ev._file; changed = true; }
      }
    }
    for (const [evId, raw] of Object.entries(kept)) {
      if (evId in events) continue;
      const [ev, errs] = await trusted(raw);
      // Matched by the event's own id, not where it is kept.
      if (ev && !errs.length && ev.protected && !(ev.id in events) && ev.id === evId) {
        ev._source = 'online';
        ev._file = raw;
        events[evId] = ev;
      }
    }
    if (changed) {
      try { window.localStorage.setItem(PROTECTED_KEY, JSON.stringify(kept)); } catch (e) { /* kept next time */ }
    }
  }

  // Internet time now, or null if the internet has not been reached.
  internetNow() {
    const [serverTime, serverMono] = this.clock;
    if (serverTime === null) return null;
    return serverTime + (monotonic() - serverMono);
  }

  // The time an event is judged by.
  nowFor(ev) { return this.internetNow(); }

  // [live, upcoming]: lists of [event, now] pairs, soonest ending first.
  listing() {
    const live = []; const upcoming = [];
    for (const ev of Object.values(this.events)) {
      const now = this.nowFor(ev);
      if (now === null) continue;
      const st = eventStatus(ev, now);
      if (st === 'live') live.push([ev, now]);
      else if (st === 'upcoming') upcoming.push([ev, now]);
    }
    live.sort((a, b) => a[0]._end - b[0]._end);
    upcoming.sort((a, b) => a[0]._start - b[0]._start);
    return [live, upcoming];
  }

  // The developer's local test events that have ended or are stopped: none on the web (a test event is always live).
  testOthers() { return []; }
}

// ===================================================================== the scores
// Event High Scores: the best run in every event played, kept on this device for
// good, with no reset. (Older desktop saves also hold a lifetime total; it is kept
// but no longer grows.)
const MEDAL_RANK = { null: 0, undefined: 0, bronze: 1, silver: 2, gold: 3 };

export class EventScores {
  constructor() {
    this.data = { total: 0, events: {} };
    this.readFailed = false;
    this.saveFailed = false;
    let raw = null;
    try {
      raw = window.localStorage.getItem(SCORES_KEY);
    } catch (e) {
      // Never save over scores that could not be read.
      this.readFailed = true;
      return;
    }
    if (!raw) return;
    try {
      const d = JSON.parse(raw);
      if (d && typeof d === 'object') {
        this.data.total = Math.trunc(Number(d.total) || 0);
        this.data.events = (d.events && typeof d.events === 'object') ? { ...d.events } : {};
      }
    } catch (e) {
      this.readFailed = true;
    }
  }

  get total() { return Math.trunc(this.data.total || 0); }

  best(evId) { return Math.trunc(((this.data.events[evId] || {}).best) || 0); }

  // [[event name, best, runs, when the best was set or '', unit, medal]], the most
  // recently set best first; events with no date last.
  bestRuns() {
    const recs = Object.entries(this.data.events || {}).map(([evId, r]) => [r.name || evId, Math.trunc(r.best || 0),
      Math.trunc(r.runs || 0), r.best_when || '', r.unit || 'point', r.medal || null]);
    return recs.map((r, i) => [r, i]).sort((a, b) => (a[0][3] < b[0][3] ? 1 : a[0][3] > b[0][3] ? -1 : a[1] - b[1])).map(([r]) => r);
  }

  _save() {
    try {
      window.localStorage.setItem(SCORES_KEY, JSON.stringify(this.data));
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      return true;
    } catch (e) {
      return false;
    }
  }

  // Add one run. Returns [new best?, previous best].
  // (Bug sweep, 6 December 2026) What another copy of the game (a second tab) or the Score Backups page
  // has saved since this copy last read or wrote Event High Scores: taken in before a run is added, as
  // the game's own scores are (storage.js refresh), so the save that follows never writes this copy's
  // older list over theirs. Saved here last time: what is stored is the newer, and is taken as it is (a
  // backup that replaced the scores stays replaced). A run this copy could not save: kept, the better of
  // each, as a backup is combined.
  refresh() {
    if (this.readFailed) return;
    let d;
    try {
      const raw = window.localStorage.getItem(SCORES_KEY);
      if (!raw) return;
      d = JSON.parse(raw);
    } catch (e) {
      return;
    }
    if (!d || typeof d !== 'object' || !d.events || typeof d.events !== 'object') return;
    const stored = { ...d.events };
    if (this.saveFailed) {
      const n = (v) => Math.trunc(Number(v) || 0);
      for (const [id, x] of Object.entries(this.data.events)) {
        const y = stored[id];
        if (!y) { stored[id] = x; continue; }
        const better = n(x.best) > n(y.best) ? x : y;
        stored[id] = { ...y, name: better.name || y.name, best: Math.max(n(x.best), n(y.best)),
          runs: Math.max(n(x.runs), n(y.runs)), points: Math.max(n(x.points), n(y.points)),
          collected: Math.max(n(x.collected), n(y.collected)), unit: better.unit || y.unit || 'point',
          best_when: better.best_when || y.best_when || x.best_when || '' };
        const medal = (MEDAL_RANK[x.medal] || 0) > (MEDAL_RANK[y.medal] || 0) ? x.medal : y.medal;
        if (medal) stored[id].medal = medal; else delete stored[id].medal;
      }
    }
    this.data.events = stored;
    this.data.total = Math.max(this.total, Math.trunc(Number(d.total) || 0));
  }

  record(ev, points, collected, unit = 'point') {
    this.refresh();
    if (!this.data.events[ev.id]) this.data.events[ev.id] = { name: ev.name, best: 0, runs: 0, points: 0, collected: 0 };
    const rec = this.data.events[ev.id];
    const prev = Math.trunc(rec.best || 0);
    rec.name = ev.name;
    rec.unit = unit;
    rec.runs = Math.trunc(rec.runs || 0) + 1;
    rec.points = Math.trunc(rec.points || 0) + Math.trunc(points);
    rec.collected = Math.trunc(rec.collected || 0) + Math.trunc(collected);
    if (Math.trunc(points) > prev || !rec.best_when) {
      const d = new Date();
      rec.best_when = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
    rec.best = Math.max(prev, Math.trunc(points));
    this.saveFailed = false;
    if (!this.readFailed) this.saveFailed = this._save() === false;
    return [points > prev, prev];
  }

  // Keep the best medal won in an event. Called after record() for the run.
  recordMedal(ev, medal) {
    const rec = this.data.events[ev.id];
    if (!rec || !medal) return;
    if (MEDAL_RANK[medal] > (MEDAL_RANK[rec.medal] || 0)) {
      rec.medal = medal;
      if (!this.readFailed) this.saveFailed = this._save() === false;
    }
  }

  takeWarning() {
    if (this.readFailed && !this.readFailedSaid) {
      this.readFailedSaid = true;
      return 'Your event score file could not be read just now, so this time the game will not save event points, '
        + 'to keep your Event High Scores safe. Restart the game to try again.';
    }
    return null;
  }
}
