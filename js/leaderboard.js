// The leaderboards (web 8.9.0, Russell's design, 8 December 2026): the weekly Chaos Mode board, the
// Daily Challenge's board and each event's board. The rules every part of the site shares; the game's
// menu and ceremony are in js/leaderboard-menu.js, the website's page in js/leaderboard-page.js.
//
// The model is the weekly leaderboard of web 7.2.0 (built, then taken out). What is different now:
// - The scores go to the chat's own small program on Cloudflare (CHAT_API, js/chat-config.js), which
//   keeps each browser's best per board with the friendly name the chat gives it ("Brave Otter 27"),
//   so a player's name on the boards is their chat name. The developer's entries show as "Russell
//   Hinderman, the developer", ranked with everyone, and never win.
// - The browser's identifier is the chat's own, localStorage el-chat-id. It is made only when the
//   first Chaos run, Daily Challenge try or event run is finished and sent, never on visiting the site.
//   (A run's ticket is asked for as it starts: a browser with no identifier yet has one made for the
//   run, held in memory only, and kept only if the run is finished.)
// - A week runs Sunday 12:00 AM to Saturday 11:59:59 PM, Eastern time.
// - A Leaderboards setting in the game's Settings, on by default: off, nothing is sent.
// - Each run asks for a ticket as it begins (POST /lb/start) and sends its result with a seal as it
//   ends (POST /lb/score), as the specification's Format 3 says. Nothing about sending is ever said
//   to the player.
// - The developer signs each week's result with the event key (Format 1), as a file in the events
//   repository: events/weekly/<the Sunday>.json. The game believes it only with that signature, and
//   knows whether it is the winner by working out its own per-week tag from its identifier. Until the
//   file exists, last week's final board shows with "The winner will be announced when the developer
//   signs the result."
// - The winner's reward, in every run of the week after the result's week (the one deliberate change
//   to play, only for the winner): one extra life where there are lives, otherwise 25 percent more
//   starting health; 50 percent more starting ammo, rounded up; 30 extra seconds on the starting clock.
// - Everyone hears the ceremony once a week, the first time on the main menu after the result is
//   signed.

import { chatApi } from './chat-config.js';
import { pyParse, pyPlain, checkSignature, EVENT_KEY_HEX } from './modes/events/sign.js';
import { GITHUB_OWNER, GITHUB_REPO, GITHUB_BRANCH } from './modes/events/feed.js';

export const ID_KEY = 'el-chat-id';                 // the chat's own identifier for this browser
export const DEV_KEY = 'el-chat-dev';               // the developer's passphrase, on his own devices only
export const DEV_LABEL = 'Russell Hinderman, the developer';
export const RESULTS_RAW = `https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/${GITHUB_BRANCH}/events/weekly/`;
export const TIME_ZONE = 'America/New_York';
export const KEEP_WEEKS = 4;                        // a weekly board is deleted four weeks after its week ends
export const KEEP_DAYS = 30;                        // a daily or event board, thirty days after its day or event
export const SEAL_TAIL = '|endless-labyrinth-seal-1';
export const TAG_HEAD = 'el-weekly|';
export const PENDING_WORDS = 'The winner will be announced when the developer signs the result.';
export const FIRST_WEEK = '2026-12-06';             // the rotation of rewards counts weeks from this Sunday

// The rewards, in the order they rotate (the Event Maker fills in the week's; the game believes it).
export const REWARDS = ['health', 'ammo', 'time'];
export const REWARD_HEALTH = 1.25;                  // 25 percent more starting health where there is health...
export const REWARD_LIVES = 1;                      // ...and one extra life where there are lives
export const REWARD_AMMO = 1.5;                     // 50 percent more starting ammo, rounded up
export const REWARD_TIME = 30;                      // 30 extra seconds on the starting clock
export const REWARD_WORDS = {
  health: 'one extra life, or 25 percent more health where there are no lives',
  ammo: '50 percent more ammo',
  time: '30 extra seconds on every starting clock',
};

const RESULT_KEY = 'el-lb-result';                  // last week's signed result, kept for when the game is offline
const SEEN_KEY = 'el-lb-ceremony';                  // the week whose ceremony this browser has heard

const store = {
  get(k) { try { return window.localStorage.getItem(k) || ''; } catch (e) { return ''; } },
  set(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* storage blocked: kept for this visit only */ } },
  del(k) { try { window.localStorage.removeItem(k); } catch (e) { /* storage blocked */ } },
};

// ------------------------------------------------------------------ days and weeks, Eastern time
function easternParts(ms) {
  const parts = {};
  try {
    for (const p of new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short' }).formatToParts(new Date(ms))) parts[p.type] = p.value;
  } catch (e) {
    // No time zone data: Eastern standard time, five hours behind world time.
    const d = new Date(ms - 5 * 3600e3);
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()] };
  }
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day), weekday: parts.weekday };
}
const iso = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);

// The day a moment falls in, as 'YYYY-MM-DD', by Eastern time.
export function dayOf(ms = Date.now()) { const p = easternParts(ms); return iso(p.year, p.month, p.day); }

// The Sunday a moment's week began, as 'YYYY-MM-DD', by Eastern time.
export function weekOf(ms = Date.now()) {
  const p = easternParts(ms);
  const back = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[p.weekday] || 0;
  return iso(p.year, p.month, p.day - back);
}
export function addDays(day, n) { const [y, m, d] = day.split('-').map(Number); return iso(y, m, d + n); }
export const addWeeks = (week, n) => addDays(week, 7 * n);
export const weekEnd = (week) => addDays(week, 6);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
// 'Sunday 6 December'
export function dayWords(day) {
  const [y, m, d] = day.split('-').map(Number);
  return `${DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} ${MONTHS[m - 1]}`;
}
export const weekWords = (week) => `${dayWords(week)} to ${dayWords(weekEnd(week))}`;
// The reward a week's winner gets, by the rotation (the Event Maker's; the game believes the signed one).
export function rotation(week) {
  const n = Math.round((Date.parse(week + 'T12:00:00Z') - Date.parse(FIRST_WEEK + 'T12:00:00Z')) / (7 * 86400e3));
  return REWARDS[((n % 3) + 3) % 3];
}

// ------------------------------------------------------------------ the browser's identifier
const ID_RE = /^[A-Za-z0-9-]{16,64}$/;
let memId = '';             // made for a run before the identifier exists; kept only once a run is finished
// The identifier, if this browser has one (never made here).
export function existingId() {
  const id = store.get(ID_KEY);
  return ID_RE.test(id) ? id : '';
}
function newId() {
  return crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
// The identifier for a run starting: the stored one, or one made for it and held in memory.
function runId() {
  const id = existingId();
  if (id) return id;
  if (!memId) memId = newId();
  return memId;
}
// A run was finished with `id`: if that is the one held in memory, it becomes this browser's own.
function keepId(id) {
  if (existingId()) return existingId();
  store.set(ID_KEY, id);
  // (Storage blocked: the identifier is kept in memory for the rest of the visit, so every run of the
  // visit has the same name.)
  if (store.get(ID_KEY) !== id) { memId = id; return id; }
  memId = '';
  return id;
}
export const devKey = () => store.get(DEV_KEY);

// ------------------------------------------------------------------ the seal and the tag
// JSON with keys sorted at every level and no spaces (integers, strings, booleans and null only).
export function canonical(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
}
export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
// The seal on a score (Format 3): SHA-256 of {"board","d","result","ticket"} and the tail.
export function seal({ board, d, result, ticket }) {
  return sha256Hex(canonical({ board, d, result, ticket }) + SEAL_TAIL);
}
// A browser's tag for a week (Format 1): how a signed result names its winner.
export function weeklyTag(week, id) { return sha256Hex(TAG_HEAD + week + '|' + id); }

// ------------------------------------------------------------------ talking to the Worker
// (A copy of the site served from the computer itself, localhost, as the developer's tests do, uses no
// leaderboard unless its address says which (?api=...), so a test run never sends a score to the real
// boards, and never waits on them.)
function localWithout() {
  try {
    const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    return local && !new URLSearchParams(location.search).get('api');
  } catch (e) { return false; }
}
let apiBase = null;
export const api = () => (apiBase !== null ? apiBase : localWithout() ? '' : chatApi());
export function _setApi(url) { apiBase = url === null ? null : String(url).replace(/\/+$/, ''); }     // (for the tests)

async function ask(path, body) {
  const base = api();
  if (!base) return null;
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), 15000) : null;
  try {
    const r = await fetch(base + path, body === undefined ? { cache: 'no-store', signal: ctl && ctl.signal }
      : { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body), cache: 'no-store', signal: ctl && ctl.signal });
    const out = await r.json();
    return out && typeof out === 'object' ? out : null;
  } catch (e) {
    return null;            // offline, or the Worker is away: nothing is said
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// ------------------------------------------------------------------ a run: ticket, then score
// The setting: on unless turned off (settings.leaderboards === false).
export const enabled = (settings) => !(settings && settings.leaderboards === false);

// Ask for a run's ticket as it begins. board: 'chaos', 'daily' or 'event'; extra: { day } or
// { event }. Returns the run (its ticket arrives in the background), or null if nothing is to be sent.
export function startRun(board, extra = {}, settings = null) {
  if (!enabled(settings) || !api()) return null;
  const d = runId();
  const run = { board, d, extra: { ...extra }, ticket: null, issued: 0, t0: Date.now(), sent: false };
  const body = { d, board };
  if (board === 'daily') body.day = extra.day;
  if (board === 'event') body.event = extra.event;
  run.ready = ask('/lb/start', body).then((out) => {
    if (out && out.ok && /^[0-9a-f]{32}$/.test(out.ticket || '')) { run.ticket = out.ticket; run.issued = Number(out.issued) || 0; run.t1 = Date.now(); }
    return run.ticket;
  });
  return run;
}

// Send a finished run's result (Format 3). Resolves to the Worker's answer, or null if nothing was sent.
export async function finishRun(run, result, settings = null) {
  if (!run || run.sent || !enabled(settings)) return null;
  run.sent = true;
  const ticket = await run.ready;
  if (!ticket) return null;                    // no ticket (offline as the run began): not sent
  const d = keepId(run.d);
  if (d !== run.d) return null;                // (another copy of the game made the identifier meanwhile)
  const body = { d, ticket, board: run.board, result, seal: await seal({ board: run.board, d, result, ticket }) };
  const key = devKey();
  if (key) body.key = key;
  return ask('/lb/score', body);
}

// ------------------------------------------------------------------ reading the boards
// Each entry as the menu and the page show it.
function entryOf(e, i) {
  if (!e || typeof e !== 'object') return null;
  const int = (v) => (Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : null);
  return {
    place: int(e.place) || i + 1, name: e.dev ? DEV_LABEL : String(e.name || 'A player'), dev: !!e.dev,
    points: int(e.points), seconds: int(e.seconds), medal: typeof e.medal === 'string' ? e.medal : null,
    lives_lost: int(e.lives_lost), finished: e.finished !== false, id: e.id ?? null, tag: e.tag || null, levels: int(e.levels),
    downs: int(e.downs),
  };
}
function boardOf(out) {
  if (!out || out.ok === false) return null;
  const list = out.entries || out.top || out.board || out.list || [];
  const entries = (Array.isArray(list) ? list : []).map(entryOf).filter(Boolean);
  const meRaw = out.me || out.mine || out.you || null;
  const me = meRaw ? entryOf(meRaw, (Number(meRaw.place) || 1) - 1) : null;
  const players = Number.isFinite(Number(out.players)) ? Math.trunc(Number(out.players)) : (Number.isFinite(Number(out.count)) ? Math.trunc(Number(out.count)) : entries.length);
  // (9.1.48) `count`: everyone who has a place, the developer too, who is ranked but not counted as a player. A place is said
  // out of these ("place 2 of 1" until then, for the only player below him).
  const count = Math.max(players, Number.isFinite(Number(out.count)) ? Math.trunc(Number(out.count)) : 0, me ? me.place : 0, entries.length);
  return { entries, me, players, count };
}
// GET /lb/chaos?week=, /lb/daily?day=, /lb/event?event=. With this browser's identifier, if it has
// one and the setting is on, to find its own entry. Returns { entries, me, players, count }, or null.
export async function board(kind, value, settings = null) {
  const q = new URLSearchParams();
  if (kind === 'chaos' && value) q.set('week', value);
  if (kind === 'daily' && value) q.set('day', value);
  if (kind === 'event') q.set('event', value);
  const id = enabled(settings) ? existingId() : '';
  if (id) q.set('d', id);
  const b = boardOf(await ask(`/lb/${kind}?${q}`));
  // (9.1.48) The developer's scores are kept under his own name, not this browser's: his browser finds him there.
  if (b && !b.me && devKey()) b.me = b.entries.find((e) => e.dev) || null;
  return b;
}

// '240 points', 'gold, 2 minutes 5 seconds'
export const pts = (n) => `${n} ${n === 1 ? 'point' : 'points'}`;
export function timeWords(s) {
  s = Math.max(0, Math.round(Number(s) || 0));
  const m = Math.floor(s / 60); const r = s % 60;
  const parts = [];
  if (m) parts.push(`${m} ${m === 1 ? 'minute' : 'minutes'}`);
  if (r || !m) parts.push(`${r} ${r === 1 ? 'second' : 'seconds'}`);
  return parts.join(' ');
}
export function entryWords(e, kind) {
  if (kind === 'daily') {
    const medal = e.medal ? e.medal.charAt(0).toUpperCase() + e.medal.slice(1) : 'No medal';
    // (8.9.7) A Hunt day: the beasts brought down, which rank before lives lost.
    const downs = e.downs ? `, ${e.downs} ${e.downs === 1 ? 'beast' : 'beasts'} brought down` : '';
    if (!e.finished) return `${medal}, lasted ${timeWords(e.seconds)}${downs}, ${e.lives_lost === 1 ? '1 life lost' : `${e.lives_lost || 0} lives lost`}`;
    return `${medal}, in ${timeWords(e.seconds)}`;
  }
  const p = pts(e.points || 0);
  return e.medal ? `${p}, ${e.medal} medal` : p;
}

// ------------------------------------------------------------------ the signed weekly result
let pubKey = EVENT_KEY_HEX;
export function _setPubKey(hex) { pubKey = hex || EVENT_KEY_HEX; }    // (for the tests: their own key)

// A week's result, believed only with the developer's signature, the right kind and a well made
// winner. Returns the result ({ week, week_end, winner, reward, players, signed }) or null.
export async function readResult(text, pubHex = pubKey) {
  let tree;
  try { tree = pyParse(String(text).replace(/^﻿/, '')); } catch (e) { return null; }
  let ok = false;
  try { [ok] = await checkSignature(tree, pubHex); } catch (e) { ok = false; }
  if (!ok) return null;
  const r = pyPlain(tree);
  const day = /^\d{4}-\d{2}-\d{2}$/;
  if (!r || r.format !== 1 || r.kind !== 'weekly-chaos-result' || !day.test(r.week || '')) return null;
  const whole = (v) => Number.isInteger(v) && v >= 0;
  let winner = null;
  if (r.winner !== null) {
    const w = r.winner;
    if (!w || typeof w !== 'object' || typeof w.name !== 'string' || !/^[0-9a-f]{64}$/.test(w.tag || '') || !whole(w.points) || !whole(w.seconds)) return null;
    if (!REWARDS.includes(r.reward)) return null;
    winner = { name: w.name, tag: w.tag, points: w.points, seconds: w.seconds };
  }
  return { week: r.week, week_end: r.week_end || weekEnd(r.week), winner, reward: winner ? r.reward : null, players: whole(r.players) ? r.players : 0, signed: r.signed || '' };
}

let current = null;            // last week's result, read and believed (with mine: this browser won it)
let currentFor = null;         // the week it was looked up for
let pending = false;           // last week's file does not exist yet: the developer has not signed

// Last week's result: the published file (or the copy kept from last time, offline). Resolves to it,
// or null (not signed yet, or not to be believed); pendingNow() then says whether it is awaited.
export async function loadResult(now = Date.now()) {
  const last = addWeeks(weekOf(now), -1);
  if (!api()) { current = null; currentFor = last; pending = false; return null; }     // (the leaderboards not switched on here)
  if (currentFor === last && current) return current;
  let text = null; let missing = false;
  try {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), 15000) : null;
    const res = await fetch(RESULTS_RAW + last + '.json', { cache: 'no-store', signal: ctl && ctl.signal }).finally(() => { if (timer) clearTimeout(timer); });
    if (res.ok) text = await res.text();
    else if (res.status === 404) missing = true;
  } catch (e) { /* offline: the kept copy */ }
  if (text === null && !missing) text = store.get(RESULT_KEY) || null;
  const r = text ? await readResult(text) : null;
  currentFor = last;
  current = r && r.week === last ? r : null;
  pending = !current;
  if (current) {
    store.set(RESULT_KEY, text);
    const id = existingId();
    current.mine = !!(current.winner && id && (await weeklyTag(current.week, id)) === current.winner.tag);
  }
  return current;
}
export const result = () => current;
export const pendingNow = () => pending;
// (8.9.3) Whether what was read is for a week that is no longer last week: the game was left open over
// Saturday midnight (a game on a phone's Home Screen can stay open for days). It is then looked for
// afresh, and until it has been, nothing of the older week is announced.
export const stale = (now = Date.now()) => currentFor !== addWeeks(weekOf(now), -1);

// The reward this browser has now, if it won last week: 'health', 'ammo', 'time' or null. Only in
// the week straight after the result's week.
export function reward(now = Date.now()) {
  const r = current;
  if (!r || !r.mine || !r.winner) return null;
  return addWeeks(r.week, 1) === weekOf(now) ? r.reward : null;
}
export const won = () => reward() !== null;

// The reward on a run's starting values (the game's _lb* methods call these).
export const health = (hp) => (reward() === 'health' ? Math.round(hp * REWARD_HEALTH) : hp);
export const lives = (n) => (reward() === 'health' ? n + REWARD_LIVES : n);
export const ammo = (n) => (reward() === 'ammo' ? Math.ceil(n * REWARD_AMMO) : n);
export const time = (s) => (reward() === 'time' ? s + REWARD_TIME : s);

// Everyone hears the ceremony by itself once a week, once the result is signed.
let seenWeek = '';            // (also kept here, for a browser whose storage is blocked: heard once a visit at most)
export function ceremonyDue(now = Date.now()) { return !!(current && !stale(now) && store.get(SEEN_KEY) !== current.week && seenWeek !== current.week); }
export function ceremonySeen() { if (current) { seenWeek = current.week; store.set(SEEN_KEY, current.week); } }

// For the tests: forget what was read, or set it.
export function _reset() { current = null; currentFor = null; pending = false; memId = ''; seenWeek = ''; }
export function _setResult(r, now = Date.now()) { current = r; currentFor = r ? addWeeks(weekOf(now), -1) : null; pending = !r; }
