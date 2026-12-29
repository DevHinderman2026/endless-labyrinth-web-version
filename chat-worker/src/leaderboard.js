// The leaderboards (web 8.9.0, Russell's design, 8 December 2026): the weekly Chaos board, the Daily
// Challenge board of each day, and a board for each live event. They live inside the chat room (the
// same database, the same secret salt), so a player's name on a board is exactly their chat name.
//
// What the game sends (all plain text holding JSON, as the chat's requests):
//   POST /lb/start  { d, board, day | event }      -> { ok, ticket, issued }      when a run begins
//   POST /lb/score  { d, ticket, board, result, seal, key? }                       when it ends
//   GET  /lb/chaos?week=YYYY-MM-DD&d=...   GET /lb/daily?day=...&d=...   GET /lb/event?event=...&d=...
//   GET  /lb/list?board=&week= | day= | event=     the top hundred with entry ids (the Windows Event Maker)
//   POST /lb/remove  a removal signed with the developer's event key on his computer (no passphrase)
//
// - Each browser keeps its best per board: Chaos per week, the daily board per day, an event per event.
// - A score is taken only with an unused ticket from the start of the same run, no more than three
//   hours old, after at least the run's length in real time, sealed as the game seals it, within the
//   limits below, and (events) for a real, signed event that was on when the run began.
// - The developer's own scores (sent with his passphrase) show as "Russell Hinderman, the developer",
//   ranked with everyone's so players can try to beat him, but never counted as a player and never
//   the week's winner.
// - Kept four weeks after a Chaos week ends, thirty days after a daily board's day, thirty days after
//   an event ends; then deleted (checked at every request, so no timer is needed).
// - No IP address is kept: only the room's one-way scramble of it, for pace, as in the chat.

import { nameFor } from './room.js';
import { easternDay, isDay, shiftDay, easternMidnight, weekOf, weekOfDay, weekEndsAt } from './eastern.js';
import { pyParse, pyPlain, eventMessage, parseUtc, PyInt } from './pyjson.js';
import { verify, fromHex } from './ed25519.js';

const MIN = 60e3; const HOUR = 3600e3; const DAY = 86400e3;

// Every limit in one place. The plausibility limits are generous on purpose: they are worked out from
// the game's own scoring (js/modes/chaos.js, island.js, ultimate.js; js/daily.js) and only stop a
// score no honest run could reach. Change them here if a real run is ever refused.
export const LIMITS = {
  TICKET_MS: 3 * HOUR,          // a ticket is good for three hours after its run begins
  CLOCK_SLACK_S: 5,             // the real time since the start may be up to five seconds under the run's length
  SECONDS_MAX: 3 * 3600,        // no run is longer than its ticket's life
  // Pace, per browser and per address scramble, each in one hour.
  // (10.0.22, Russell, 24 December 2026: "Raise it to 600 an hour". An hour of quick retries passed 60, and that browser's
  // scores then silently stopped reaching the boards. An address may hold several browsers.)
  STARTS: 600, IP_STARTS: 1500,
  SCORES: 60, IP_SCORES: 300,
  PACE_MS: HOUR,
  // Chaos. A finished level pays ten; the richest are an island (100 for the island, 10 an enemy, 50 a
  // treasure, 150 a rescued diver, 100 the guardian) and a world (Ultimate's points times a multiplier
  // that grows by a half each world: 10 a chaser, 20 a thrower, 60 a case, 100 a chest), plus 50 for a
  // chest. Real runs score a few hundred in five to ten minutes.
  CHAOS_POINTS_BASE: 200,       // points allowed at any length (10.0.22, Russell: "Yes, tighten it"; 1000 until then, which a made-up run of no seconds could claim) ...
  CHAOS_POINTS_PER_MINUTE: 2000, // ... plus this many for every minute the run lasted
  CHAOS_POINTS_PER_LEVEL: 3000, // and at most this many for each level finished, and the one it ended in
  CHAOS_LEVEL_MIN_SECONDS: 5,   // no level is finished in under five seconds (levels <= 1 + seconds / 5)
  // Daily Challenge. The quickest tasks take tens of seconds (four labyrinths in 46 s was Russell's
  // own); a task to last until its clock ends has a clock of two minutes or more (90 s with Short Clock).
  DAILY_FINISH_MIN_SECONDS: 5,  // a finished try takes at least this long
  DAILY_LAST_MIN_SECONDS: 60,   // a "last until the clock ends" try's clock is at least this long
  DAILY_LIVES_MAX: 99,
  // Events. An event's points per thing are the Event Maker's choice, so the limits are wide.
  EVENT_POINTS_BASE: 1000,      // points allowed at any length ...
  EVENT_POINTS_PER_SECOND: 200, // ... plus this many for every second
  EVENT_POINTS_MAX: 1000000,
  EVENT_GRACE_MS: 10 * MIN,     // a run finishing up to ten minutes after the event's end counts, whenever it began
  EVENT_CACHE_MS: 10 * MIN,     // an event file read from GitHub is kept this long while it says the event is on
  EVENT_MISS_CACHE_MS: 2 * MIN, // a missing or unsigned one, or one not on (stopped, not begun, ended), this long
  // Keeping.
  CHAOS_KEEP_MS: 28 * DAY,      // after the week ends
  DAILY_KEEP_MS: 30 * DAY,      // after the day ends
  EVENT_KEEP_MS: 30 * DAY,      // after the event ends
  REMOVE_SKEW_MS: 10 * MIN,     // a signed removal: at most this far from the Worker's clock
  NONCE_KEEP_MS: DAY,           // and its nonce kept this long, so it cannot be used twice
  TOP: 10,                      // entries in a public board
  DEV_TOP: 100,                 // in GET /lb/list, and in a closed week's board (for the Event Maker)
};

export const LB_DEV_NAME = 'Russell Hinderman, the developer';
export const SEAL_SUFFIX = '|endless-labyrinth-seal-1';
export const EVENTS_RAW = 'https://raw.githubusercontent.com/DevHinderman2026/Endless-Labyrinth/main/events/';
export const EVENT_ID_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;
const BOARDS = ['chaos', 'daily', 'event'];
// (8.9.7, Russell, 9 December 2026: "all scores are void".) A day's Daily Challenge whose task was
// changed during the day: every score sent for it from a try begun before the moment given is taken off
// its board, and such a try's score is refused, so the day starts afresh for everyone (as js/daily.js
// DAY_RESETS clears the day's tries and medals in each browser). The day's Hunt ended once three beasts
// were down; it now lasts until the clock ends.
// (9.1.5, Russell, 14 December 2026: "reset tries".) The day's task is The Abyss, which changed that morning
// (web 9.1.4): the day's board starts afresh, as js/daily.js DAY_RESETS clears its tries and medals.
// (9.1.11, Russell, 15 December 2026: "every board gets a fresh reset, so everybody gets three tries again".) The day
// began with the No Report twist, which he found invalid; twists are gone from the Daily Challenge, and the day's
// board starts afresh.
export const DAILY_VOIDS = { '2026-12-09': Date.UTC(2026, 11, 9, 11, 58, 0), '2026-12-14': Date.UTC(2026, 11, 14, 17, 0, 0),
  '2026-12-15': Date.UTC(2026, 11, 15, 13, 6, 0), '2026-12-16': Date.UTC(2026, 11, 16, 13, 21, 0),
  '2026-12-17': Date.UTC(2026, 11, 17, 13, 43, 0),
  '2026-12-22': Date.UTC(2026, 11, 22, 22, 56, 0), '2026-12-24': Date.UTC(2026, 11, 24, 19, 43, 0),
  '2026-12-29': Date.UTC(2026, 11, 29, 20, 15, 0) };     // (11.6.1, Russell: four runaways, not seven; "reset everything, including tries")
      // (10.1.1, Russell: Whack-a-Mole's items stay six seconds at first, never under three; "Reset it")
      // (10.0.3, Russell: Storm Chase's shelter fixed; "reset all the tries"; 10.0.5: never under twenty seconds, "reset the daily challenge again")
// (9.0.0, Russell, 9 December 2026: "Clear this week's board".) A week's Chaos board whose scoring changed
// during the week, named by its Sunday: every score sent for it before the moment given is taken off the
// board, and the score of a run begun before that moment is refused, so the week's winner is decided under
// the new rules only (as js/storage.js BOARD_RESETS clears each player's own Chaos high score). Web 9.0.0
// made a Chaos world level a small world of three or four areas of any kind, with no multiplier.
// (9.0.9, Russell, 10 December 2026: the same week cleared again, as a Chaos cave's car now turns toward the hole once
// you face within 15 degrees of it.) The later moment takes in the earlier one.
// (9.1.25, Russell, 17 December 2026: no bomb within fifteen units of a cave's hole, Chaos's caves and worlds
// included; "reset the scores".) This week's board, the week of Sunday 13 December, is cleared from the release.
// (9.1.32, Russell, 20 December 2026: far more time and points in Chaos, and harder with the time played.) The week of
// Sunday 20 December, begun that night, is cleared from the release.
// (9.1.47, Russell, 22 December 2026: Chaos's levels brought in line with the modes.) The same week cleared again.
// (10.1.0, Russell, 24 December 2026: short worlds.) The same week cleared again.
export const WEEKLY_VOIDS = { '2026-12-06': Date.UTC(2026, 11, 10, 20, 45, 0), '2026-12-13': Date.UTC(2026, 11, 17, 14, 7, 0), '2026-12-20': Date.UTC(2026, 11, 24, 19, 25, 0) };    // 3:45 PM Eastern, 10 December (9.0.0: 7:45 PM Eastern, 9 December)
const MEDALS = ['', 'bronze', 'silver', 'gold'];

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS lb_tickets (ticket TEXT PRIMARY KEY, dh TEXT NOT NULL, board TEXT NOT NULL, scope TEXT NOT NULL, issued INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS lb_entries (id INTEGER PRIMARY KEY AUTOINCREMENT, board TEXT NOT NULL, scope TEXT NOT NULL, dh TEXT NOT NULL, dev INTEGER NOT NULL DEFAULT 0, name TEXT NOT NULL, tag TEXT NOT NULL DEFAULT \'\', points INTEGER NOT NULL DEFAULT 0, medal INTEGER NOT NULL DEFAULT 0, seconds INTEGER NOT NULL DEFAULT 0, lives INTEGER NOT NULL DEFAULT 0, finished INTEGER NOT NULL DEFAULT 0, levels INTEGER NOT NULL DEFAULT 0, t INTEGER NOT NULL, expires INTEGER NOT NULL, UNIQUE (board, scope, dh))',
  'CREATE TABLE IF NOT EXISTS lb_blocked (board TEXT NOT NULL, scope TEXT NOT NULL, dh TEXT NOT NULL, expires INTEGER NOT NULL, PRIMARY KEY (board, scope, dh))',
  'CREATE TABLE IF NOT EXISTS lb_pace (kind TEXT NOT NULL, h TEXT NOT NULL, t INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS lb_nonces (nonce TEXT PRIMARY KEY, t INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS lb_events (id TEXT PRIMARY KEY, ok INTEGER NOT NULL, why TEXT NOT NULL, name TEXT NOT NULL, enabled INTEGER NOT NULL, start REAL NOT NULL, end REAL NOT NULL, fetched INTEGER NOT NULL)',
];

const ORDER = {
  chaos: 'points DESC, seconds ASC, t ASC, id ASC',
  // (8.9.7, Russell, 9 December 2026) On a day to last, the beasts brought down (a Hunt day's, kept in
  // points; 0 on every other day) come before lives lost: more is better.
  daily: 'medal DESC, finished DESC, CASE WHEN finished = 1 THEN seconds ELSE -points END ASC, CASE WHEN finished = 1 THEN 0 ELSE lives END ASC, t ASC, id ASC',
  event: 'points DESC, t ASC, id ASC',
};
// What ranks an entry, best first (the earlier entry wins a tie, so a new score must be strictly better).
const RANK = {
  chaos: (e) => [-e.points, e.seconds],
  daily: (e) => [-e.medal, -e.finished, e.finished ? e.seconds : -(e.points || 0), e.finished ? 0 : e.lives],
  event: (e) => [-e.points],
};
export function better(board, a, b) {
  const x = RANK[board](a); const y = RANK[board](b);
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] < y[i];
  return false;
}

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export async function sha256(text) { return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))); }

// The seal's text: keys sorted at every level, no spaces; integers, strings, booleans and null only.
export function canon(v) {
  if (v === null || typeof v === 'boolean') return String(v);
  if (typeof v === 'number') { if (!Number.isSafeInteger(v)) throw new TypeError('number'); return String(v); }
  if (typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'object' && !Array.isArray(v)) {
    return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  }
  throw new TypeError('value');
}
export async function sealOf(board, d, result, ticket) { return sha256(canon({ board, d, result, ticket }) + SEAL_SUFFIX); }
// The per-week tag that names a browser in a signed weekly result (Format 1).
export async function weeklyTag(week, d) { return sha256(`el-weekly|${week}|${d}`); }

const reply = (status, body) => ({ status, body });
const refuse = (status, why, say) => reply(status, { ok: false, why, say });
const whole = (v, lo = 0, hi = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(v) && v >= lo && v <= hi;

export class Boards {
  // room: the chat room (src/room.js), for its database, clock, salt, scrambles and passphrase check.
  constructor(room) {
    this.room = room;
    for (const q of SCHEMA) room.sql(q);
    this.lastPrune = 0;
  }

  get sql() { return this.room.sql; }
  now() { return this.room.now(); }

  // Boards past their keeping time, used tickets and old pace marks: deleted (at most once a minute).
  prune(force = false) {
    const now = this.now();
    if (!force && now - this.lastPrune < MIN) return;
    this.lastPrune = now;
    this.sql('DELETE FROM lb_entries WHERE expires <= ?', now);
    for (const [day, at] of Object.entries(DAILY_VOIDS)) this.sql('DELETE FROM lb_entries WHERE board = ? AND scope = ? AND t < ?', 'daily', day, at);
    for (const [week, at] of Object.entries(WEEKLY_VOIDS)) this.sql('DELETE FROM lb_entries WHERE board = ? AND scope = ? AND t < ?', 'chaos', week, at);     // (9.0.0)
    this.sql('DELETE FROM lb_blocked WHERE expires <= ?', now);
    this.sql('DELETE FROM lb_tickets WHERE issued < ?', now - LIMITS.TICKET_MS - HOUR);
    this.sql('DELETE FROM lb_pace WHERE t < ?', now - LIMITS.PACE_MS);
    this.sql('DELETE FROM lb_nonces WHERE t < ?', now - LIMITS.NONCE_KEEP_MS);
    this.sql('DELETE FROM lb_events WHERE fetched < ?', now - DAY);
  }

  // When a board's entries are deleted. eventEnd: the event's end, in seconds since 1970.
  expiresFor(board, scope, eventEnd = 0) {
    if (board === 'chaos') return weekEndsAt(scope) + LIMITS.CHAOS_KEEP_MS;
    if (board === 'daily') return easternMidnight(shiftDay(scope, 1)) + LIMITS.DAILY_KEEP_MS;
    return Math.round(eventEnd * 1000) + LIMITS.EVENT_KEEP_MS;
  }

  // ---------------------------------------------------------------- events, as GitHub has them
  // { ok, why, name, enabled, start, end } for an event id: read from the events repository, its
  // signature checked with the developer's public key; kept for ten minutes while it says the event is on.
  // (8.9.4) A copy that says the event is not on (stopped, not begun yet, ended) is believed for two
  // minutes only: an event the developer has just started again, or given a later end, was refused for
  // up to ten minutes after the game itself had it, and those runs never reached its board.
  async event(id) {
    const now = this.now();
    const row = this.sql('SELECT * FROM lb_events WHERE id = ?', id)[0];
    if (row && now - row.fetched < (Boards.live(row, now) ? LIMITS.EVENT_CACHE_MS : LIMITS.EVENT_MISS_CACHE_MS)) return row;
    let res; let text = '';
    try {
      res = await this.room.fetch(EVENTS_RAW + id + '.json', { headers: { 'User-Agent': 'endless-labyrinth-chat' } });
      if (res.status === 200) text = await res.text();
    } catch (e) { res = null; }
    if (!res || (res.status !== 200 && res.status !== 404)) {
      // GitHub could not be reached: what was known before, if anything, else nothing (not kept).
      return row || { ok: 0, why: 'unreachable', name: '', enabled: 0, start: 0, end: 0 };
    }
    const out = { ok: 0, why: '', name: '', enabled: 0, start: 0, end: 0 };
    if (res.status === 404) out.why = 'missing';
    else {
      try {
        const tree = pyParse(text);
        const sig = tree instanceof Map ? fromHex(tree.get('signature')) : null;
        const plain = tree instanceof Map ? pyPlain(tree) : {};
        const start = parseUtc(plain.start); const end = parseUtc(plain.end);
        if (!sig || sig.length !== 64) out.why = 'unsigned';
        else if (!(await verify(fromHex(this.room.eventKeyHex), eventMessage(tree), sig))) out.why = 'unsigned';
        else if (plain.id !== id || start === null || end === null) out.why = 'broken';
        else Object.assign(out, { ok: 1, why: '', name: String(plain.name || id), enabled: plain.enabled === false ? 0 : 1, start, end });
      } catch (e) { out.why = 'broken'; }
    }
    this.sql('INSERT INTO lb_events (id, ok, why, name, enabled, start, end, fetched) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET ok = excluded.ok, why = excluded.why, name = excluded.name, enabled = excluded.enabled, start = excluded.start, end = excluded.end, fetched = excluded.fetched',
      id, out.ok, out.why, out.name, out.enabled, out.start, out.end, this.now());
    // (8.9.4) The event's end as it is now decides when its board is deleted: thirty days after it. (An
    // entry kept the date worked out when it was sent, so the scores of an event given a later end were
    // deleted too early, some before others, and those of one ended early were kept too long.)
    if (out.ok) {
      const expires = this.expiresFor('event', id, out.end);
      this.sql('UPDATE lb_entries SET expires = ? WHERE board = ? AND scope = ? AND expires <> ?', expires, 'event', id, expires);
      this.sql('UPDATE lb_blocked SET expires = ? WHERE board = ? AND scope = ? AND expires <> ?', expires, 'event', id, expires);
    }
    return out;
  }

  // Whether an event (as event() gives it) is on at the moment now, with grace ms after its end.
  static live(ev, now, grace = 0) { return !!(ev && ev.ok && ev.enabled && ev.start * 1000 <= now && now < ev.end * 1000 + grace); }

  static eventRefusal(ev) {
    const say = !ev.ok ? ({ missing: 'There is no such event.', unsigned: 'That event is not signed by the developer.', unreachable: 'The events could not be reached. Try again shortly.' }[ev.why] || 'That event could not be read.')
      : !ev.enabled ? 'That event is stopped.' : 'That event is not on now.';
    return refuse(ev.why === 'unreachable' ? 503 : 403, 'event', say);
  }

  _pace(kind, dh, ih, most, ipMost) {
    const since = this.now() - LIMITS.PACE_MS;
    const mine = this.sql('SELECT COUNT(*) AS c FROM lb_pace WHERE kind = ? AND h = ? AND t > ?', kind, 'd' + dh, since)[0].c;
    const theirs = this.sql('SELECT COUNT(*) AS c FROM lb_pace WHERE kind = ? AND h = ? AND t > ?', kind, 'i' + ih, since)[0].c;
    if (mine >= most || theirs >= ipMost) return false;
    this.sql('INSERT INTO lb_pace (kind, h, t) VALUES (?, ?, ?), (?, ?, ?)', kind, 'd' + dh, this.now(), kind, 'i' + ih, this.now());
    return true;
  }

  // ---------------------------------------------------------------- one request
  async handle(req) {
    const { method, path } = req;
    const q = req.query || {};
    if (method === 'POST' && path === '/lb/start') return this.start(req.body || {}, req.ip || '');
    if (method === 'POST' && path === '/lb/score') return this.score(req.body || {}, req.ip || '');
    if (method === 'GET' && path === '/lb/chaos') return this.read('chaos', q);
    if (method === 'GET' && path === '/lb/daily') return this.read('daily', q);
    if (method === 'GET' && path === '/lb/event') return this.read('event', q);
    if (method === 'GET' && path === '/lb/list') return this.list(q);
    if (method === 'POST' && path === '/lb/remove') return this.remove(req.raw);
    return refuse(404, 'nothing', 'There is nothing at that address.');
  }

  // A run begins: its ticket.
  async start(body, ip) {
    const dh = await this.room._device(body.d);
    const ih = await this.room._ip(ip);
    if (!dh) return refuse(400, 'device', 'The leaderboard could not start in this browser.');
    const board = body.board;
    if (!BOARDS.includes(board)) return refuse(400, 'board', 'There is no such leaderboard.');
    const now = this.now();
    // (9.1.48: the pace first, before an event is looked up: every unknown name costs a fetch from GitHub.)
    if (!this._pace('start', dh, ih, LIMITS.STARTS, LIMITS.IP_STARTS)) return refuse(429, 'fast', 'A lot of runs have been started from here. Wait a while.');
    let scope = '';
    if (board === 'daily') {
      const today = easternDay(now);
      if (!isDay(body.day) || (body.day !== today && body.day !== shiftDay(today, -1))) return refuse(400, 'day', 'That is not today\'s challenge.');
      scope = body.day;
    } else if (board === 'event') {
      if (typeof body.event !== 'string' || !EVENT_ID_RE.test(body.event)) return refuse(400, 'event', 'There is no such event.');
      const ev = await this.event(body.event);
      if (!Boards.live(ev, this.now())) return Boards.eventRefusal(ev);
      scope = body.event;
    }
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    const ticket = hex(bytes);
    // (Nothing is awaited from here on.)
    this.prune();
    const issued = now;     // (the moment the start arrived: a slow look at an event's file never shortens a run)
    this.sql('INSERT INTO lb_tickets (ticket, dh, board, scope, issued) VALUES (?, ?, ?, ?, ?)', ticket, dh, board, scope, issued);
    return reply(200, { ok: true, ticket, issued });
  }

  // The result's own words checked: null if it is right, else [why, say].
  static checkResult(board, r) {
    const bad = ['result', 'The result is not in the right form.'];
    const odd = ['implausible', 'That score is not possible.'];
    if (!r || typeof r !== 'object' || Array.isArray(r)) return bad;
    if (!whole(r.seconds, 0, LIMITS.SECONDS_MAX)) return bad;
    const minutes = r.seconds / 60;
    if (board === 'chaos') {
      if (!whole(r.points) || !whole(r.levels)) return bad;
      if (r.levels > 1 + r.seconds / LIMITS.CHAOS_LEVEL_MIN_SECONDS) return odd;
      if (r.points > LIMITS.CHAOS_POINTS_BASE + LIMITS.CHAOS_POINTS_PER_MINUTE * minutes) return odd;
      if (r.points > LIMITS.CHAOS_POINTS_PER_LEVEL * (r.levels + 1)) return odd;
      return null;
    }
    if (board === 'daily') {
      if (!isDay(r.day) || !MEDALS.includes(r.medal) || !r.medal || typeof r.finished !== 'boolean' || !whole(r.lives_lost)) return bad;
      if (r.lives_lost > LIMITS.DAILY_LIVES_MAX) return odd;
      // (8.9.7) A Hunt day's beasts brought down: optional; at most one a second (each takes three shots
      // and comes two seconds after the last).
      if (r.downs !== undefined && (!whole(r.downs) || r.finished)) return bad;
      if (r.downs > r.seconds) return odd;
      if (r.finished && r.seconds < LIMITS.DAILY_FINISH_MIN_SECONDS) return odd;
      if (!r.finished) {
        if (r.seconds < LIMITS.DAILY_LAST_MIN_SECONDS) return odd;
        // (No medal is checked against lives lost: on an Ultimate survive day, lives_lost counts every hit,
        // and silver there is at least half health, so an honest silver can have several.)
      }
      return null;
    }
    if (typeof r.event !== 'string' || !whole(r.points) || !(r.medal === null || (MEDALS.includes(r.medal) && r.medal))) return bad;
    if (r.points > LIMITS.EVENT_POINTS_MAX || r.points > LIMITS.EVENT_POINTS_BASE + LIMITS.EVENT_POINTS_PER_SECOND * r.seconds) return odd;
    return null;
  }

  // A run's result.
  async score(body, ip) {
    const dh = await this.room._device(body.d);
    const ih = await this.room._ip(ip);
    if (!dh) return refuse(400, 'device', 'The leaderboard could not start in this browser.');
    const { board, ticket, result } = body;
    if (!BOARDS.includes(board)) return refuse(400, 'board', 'There is no such leaderboard.');
    if (typeof ticket !== 'string' || !/^[0-9a-f]{32}$/.test(ticket)) return refuse(400, 'ticket', 'That run has no ticket.');
    if (typeof body.seal !== 'string') return refuse(400, 'seal', 'That score is not sealed.');
    let seal;
    try { seal = await sealOf(board, body.d, result, ticket); } catch (e) { return refuse(400, 'result', 'The result is not in the right form.'); }
    let dev = false;
    if (body.key) {
      const k = await this.room._isDev(body.key, ih);
      if (!k.ok) return this.room._keyRefusal(k.why);
      dev = true;
    }
    if (!this._pace('score', dh, ih, LIMITS.SCORES, LIMITS.IP_SCORES)) return refuse(429, 'fast', 'A lot of scores have come from here. Wait a while.');     // (9.1.48: before an event is looked up)
    const now0 = this.now();
    const week = weekOf(now0);
    const tag = board === 'chaos' ? await weeklyTag(week, body.d) : '';
    let ev = null;
    if (board === 'event' && result && typeof result.event === 'string' && EVENT_ID_RE.test(result.event)) ev = await this.event(result.event);

    // (Nothing is awaited from here on: what is read and what is written belong together.)
    const now = this.now();
    this.prune();
    const t = this.sql('SELECT * FROM lb_tickets WHERE ticket = ?', ticket)[0];
    if (!t || t.dh !== dh || t.board !== board) return refuse(403, 'ticket', 'That ticket is not for this run.');
    if (t.used) return refuse(403, 'used', 'That run has already been scored.');
    // From here a ticket is spent, whatever the answer: a refused score cannot be tried again.
    this.sql('UPDATE lb_tickets SET used = ? WHERE ticket = ?', now, ticket);
    if (now - t.issued > LIMITS.TICKET_MS) return refuse(403, 'old', 'That run began too long ago.');
    if (seal !== body.seal) return refuse(403, 'seal', 'That score was changed after the run.');
    const wrong = Boards.checkResult(board, result);
    if (wrong) return refuse(400, wrong[0], wrong[1]);
    if ((now - t.issued) / 1000 < result.seconds - LIMITS.CLOCK_SLACK_S) return refuse(403, 'time', 'That run is longer than the time since it began.');
    let scope; let expires;
    if (board === 'chaos') {
      if (WEEKLY_VOIDS[week] && now >= WEEKLY_VOIDS[week] && t.issued < WEEKLY_VOIDS[week]) return refuse(403, 'void', 'That run began before Chaos Mode was changed this week, so it does not count on the leaderboard.');     // (9.0.0)
      scope = week; expires = this.expiresFor('chaos', week);
    } else if (board === 'daily') {
      const today = easternDay(now);
      if (result.day !== t.scope || (result.day !== today && result.day !== shiftDay(today, -1))) return refuse(403, 'day', 'That is not today\'s challenge.');
      if (DAILY_VOIDS[result.day] && now >= DAILY_VOIDS[result.day] && t.issued < DAILY_VOIDS[result.day]) return refuse(403, 'void', 'That try began before today\'s challenge was changed, so it does not count.');
      scope = result.day; expires = this.expiresFor('daily', scope);
    } else {
      if (result.event !== t.scope || !ev) return refuse(403, 'event', 'That ticket is for another event.');
      // (8.9.4) A run that began while the event was on counts whenever it ends, as it does in the game's
      // own Event High Scores (the game looks at the dates only as a run starts; several events have no
      // clock, and a run in an event's last minutes can outlast it by more than the ten minutes' grace).
      // The ticket is from its start, and is good for three hours. An event stopped meanwhile takes no score.
      if (!Boards.live(ev, now, LIMITS.EVENT_GRACE_MS) && !Boards.live(ev, t.issued)) return Boards.eventRefusal(ev);
      scope = result.event; expires = this.expiresFor('event', scope, ev.end);
    }
    const key = dev ? 'dev' : dh;
    if (this.sql('SELECT COUNT(*) AS c FROM lb_blocked WHERE board = ? AND scope = ? AND dh = ?', board, scope, key)[0].c) {
      return refuse(403, 'removed', 'Your scores on this board were removed by the developer.');
    }
    const entry = {
      dev: dev ? 1 : 0, name: dev ? LB_DEV_NAME : nameFor(dh), tag,
      points: board === 'daily' ? (Number(result.downs) || 0) : result.points,
      medal: board === 'chaos' ? 0 : Math.max(0, MEDALS.indexOf(result.medal)),
      seconds: result.seconds,
      lives: board === 'daily' ? result.lives_lost : 0,
      finished: board === 'daily' && result.finished ? 1 : 0,
      levels: board === 'chaos' ? result.levels : 0,
    };
    const old = this.sql('SELECT * FROM lb_entries WHERE board = ? AND scope = ? AND dh = ?', board, scope, key)[0];
    const improved = !old || better(board, entry, old);
    if (!old) {
      this.sql('INSERT INTO lb_entries (board, scope, dh, dev, name, tag, points, medal, seconds, lives, finished, levels, t, expires) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        board, scope, key, entry.dev, entry.name, entry.tag, entry.points, entry.medal, entry.seconds, entry.lives, entry.finished, entry.levels, now, expires);
    } else if (improved) {
      this.sql('UPDATE lb_entries SET name = ?, tag = ?, points = ?, medal = ?, seconds = ?, lives = ?, finished = ?, levels = ?, t = ?, expires = ? WHERE id = ?',
        entry.name, entry.tag, entry.points, entry.medal, entry.seconds, entry.lives, entry.finished, entry.levels, now, expires, old.id);
    }
    const rows = this._rows(board, scope);
    const i = rows.findIndex((r) => r.dh === key);
    return reply(200, { ok: true, board, ...this._scopeWords(board, scope), improved, place: i + 1, best: this._public(board, rows[i], i + 1) });
  }

  _rows(board, scope) { return this.sql(`SELECT * FROM lb_entries WHERE board = ? AND scope = ? ORDER BY ${ORDER[board]}`, board, scope); }

  _scopeWords(board, scope) {
    if (board === 'chaos') return { week: scope, week_end: shiftDay(scope, 6) };
    return board === 'daily' ? { day: scope } : { event: scope };
  }

  // One entry as everyone may see it.
  _public(board, r, place, extra = false) {
    const out = { place, name: r.name };
    if (board === 'chaos') Object.assign(out, { points: r.points, seconds: r.seconds });
    else if (board === 'daily') {
      Object.assign(out, { medal: MEDALS[r.medal] || null, seconds: r.seconds, lives_lost: r.lives, finished: !!r.finished });
      if (r.points) out.downs = r.points;           // (8.9.7) a Hunt day's beasts brought down
    }
    else Object.assign(out, { points: r.points, medal: MEDALS[r.medal] || null, seconds: r.seconds });
    out.dev = r.dev ? 1 : 0;
    if (extra) { out.tag = r.tag; out.candidate = !r.dev; }       // a closed week, for the Event Maker
    return out;
  }

  // The scope a request names (or this week, today), or null if it names none rightly.
  _scope(board, given) {
    const now = this.now();
    if (board === 'chaos') return given === undefined || given === '' ? weekOf(now) : isDay(given) ? weekOfDay(given) : null;
    if (board === 'daily') return given === undefined || given === '' ? easternDay(now) : isDay(given) ? given : null;
    return typeof given === 'string' && EVENT_ID_RE.test(given) ? given : null;
  }

  // A board, as everyone sees it; with d, that browser's own entry and place.
  async read(board, q) {
    const given = board === 'chaos' ? q.week : board === 'daily' ? q.day : q.event;
    const scope = this._scope(board, given);
    if (!scope) return refuse(400, board === 'event' ? 'event' : board === 'chaos' ? 'week' : 'day', 'There is no such leaderboard.');
    const dh = q.d ? await this.room._device(q.d) : null;
    this.prune();
    const rows = this._rows(board, scope);
    const closed = board === 'chaos' && this.now() >= weekEndsAt(scope);
    const top = closed ? LIMITS.DEV_TOP : LIMITS.TOP;
    const out = { ok: true, board, ...this._scopeWords(board, scope) };
    if (board === 'chaos') out.closed = closed;
    out.players = rows.filter((r) => !r.dev).length;
    out.count = rows.length;
    out.entries = rows.slice(0, top).map((r, i) => this._public(board, r, i + 1, closed));
    if (q.d !== undefined) {
      const i = dh ? rows.findIndex((r) => r.dh === dh) : -1;
      out.me = i < 0 ? null : this._public(board, rows[i], i + 1, closed);
    }
    return reply(200, out);
  }

  // ---------------------------------------------------------------- the developer's tools
  // GET /lb/list?board=chaos&week= | board=daily&day= | board=event&event=: the top hundred, each with its
  // entry id (for removing it), for the Windows Event Maker. Public: no key.
  list(q) {
    const board = q.board;
    if (!BOARDS.includes(board)) return refuse(400, 'board', 'Choose the Chaos, Daily Challenge or event board.');
    const scope = this._scope(board, board === 'chaos' ? q.week : board === 'daily' ? q.day : q.event);
    if (!scope) return refuse(400, 'scope', board === 'event' ? 'Give the event\'s id.' : 'Give the date as YYYY-MM-DD.');
    this.prune();
    const rows = this._rows(board, scope);
    const entries = rows.slice(0, LIMITS.DEV_TOP).map((r, i) => ({
      id: r.id, ...this._public(board, r, i + 1, board === 'chaos'), levels: r.levels, t: r.t,
    }));
    const out = { ok: true, board, ...this._scopeWords(board, scope), players: rows.filter((r) => !r.dev).length, count: rows.length, entries };
    if (board === 'chaos') out.closed = this.now() >= weekEndsAt(scope);
    return reply(200, out);
  }

  // POST /lb/remove: a document signed with the developer's event key on his computer (the Windows Event
  // Maker), { format: 1, kind: 'leaderboard-remove', board, week | day | event, id, at, nonce, signature },
  // signed exactly as an event is. Checked with the public key both games carry: the Worker holds no
  // secret for this. Refused if signed more than ten minutes from the Worker's clock, or if its nonce
  // was used before. The entry is taken off, and that browser's later scores kept off the same board.
  async remove(raw) {
    let tree;
    try { tree = pyParse(String(raw || '')); } catch (e) { tree = null; }
    if (!(tree instanceof Map)) return refuse(400, 'body', 'That is not a removal.');
    const doc = pyPlain(tree);
    const intOf = (k) => (tree.get(k) instanceof PyInt ? doc[k] : NaN);
    const board = doc.board;
    if (intOf('format') !== 1 || doc.kind !== 'leaderboard-remove') return refuse(400, 'kind', 'That is not a removal.');
    if (!BOARDS.includes(board)) return refuse(400, 'board', 'There is no such leaderboard.');
    const given = board === 'chaos' ? doc.week : board === 'daily' ? doc.day : doc.event;
    const scope = typeof given === 'string' && given ? this._scope(board, given) : null;
    if (!scope || (board !== 'event' && scope !== given)) return refuse(400, 'scope', board === 'chaos' ? 'The week must be its Sunday, YYYY-MM-DD.' : board === 'daily' ? 'The day must be YYYY-MM-DD.' : 'The event\'s id is not right.');
    const id = intOf('id'); const at = intOf('at');
    if (!whole(id, 1) || !whole(at, 0)) return refuse(400, 'body', 'The removal\'s entry id or time is not a whole number.');
    if (typeof doc.nonce !== 'string' || !/^[0-9a-f]{32}$/.test(doc.nonce)) return refuse(400, 'nonce', 'The removal has no nonce.');
    const sig = typeof doc.signature === 'string' && /^[0-9a-f]{128}$/.test(doc.signature) ? fromHex(doc.signature) : null;
    if (!sig) return refuse(403, 'signature', 'The removal is not signed.');
    if (!(await verify(fromHex(this.room.eventKeyHex), eventMessage(tree), sig))) return refuse(403, 'signature', 'The removal\'s signature does not match the developer\'s event key.');
    // (Nothing is awaited from here on.)
    const now = this.now();
    this.prune();
    if (Math.abs(at * 1000 - now) > LIMITS.REMOVE_SKEW_MS) return refuse(403, 'time', 'The removal was signed more than ten minutes from now. Check the computer\'s clock and sign it again.');
    if (this.sql('SELECT COUNT(*) AS c FROM lb_nonces WHERE nonce = ?', doc.nonce)[0].c) return refuse(403, 'nonce', 'That removal has been used already.');
    this.sql('INSERT INTO lb_nonces (nonce, t) VALUES (?, ?)', doc.nonce, now);
    const r = this.sql('SELECT * FROM lb_entries WHERE id = ? AND board = ? AND scope = ?', id, board, scope)[0];
    if (!r) return refuse(404, 'gone', 'That entry is no longer on that board.');
    const ev = board === 'event' ? this.sql('SELECT end FROM lb_events WHERE id = ?', scope)[0] : null;
    const expires = board === 'event' ? (ev ? this.expiresFor('event', scope, ev.end) : r.expires) : this.expiresFor(board, scope);
    this.sql('INSERT INTO lb_blocked (board, scope, dh, expires) VALUES (?, ?, ?, ?) ON CONFLICT(board, scope, dh) DO UPDATE SET expires = excluded.expires', board, scope, r.dh, Math.max(expires, r.expires));
    this.sql('DELETE FROM lb_entries WHERE id = ?', r.id);
    return reply(200, { ok: true, removed: { id: r.id, name: r.name, dev: r.dev ? 1 : 0 } });
  }
}
