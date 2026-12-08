// The Endless Labyrinth chat room (web 8.7.0, Russell's design, 8 December 2026).
//
// A public chat for the website's Chat page: no accounts, no usernames, no private messages. Built
// for the site itself after a ready-made chat service proved unusable with a screen reader (8.6.1).
// This file is the whole of its rules, and runs anywhere: on Cloudflare inside the Durable Object
// of src/index.js, and in node for the tests (tests/chat-worker.mjs), which give it a database of
// their own.
//
// - A visitor is known only by a random identifier their own browser makes. From it the room works
//   out a friendly name (Brave Otter 27): nobody types a name, so nobody can take the developer's
//   or an offensive one.
// - The developer is whoever sends the passphrase kept as the secret DEV_KEY in Cloudflare. Only
//   such a message is marked as the developer's, and only the passphrase removes messages, mutes
//   a person, closes the chat, posts an announcement or adds a blocked word. Wrong tries are
//   limited. Without DEV_KEY set, the chat stays closed.
// - Guests' messages are filtered (src/filter.js) and limited in pace.
// - Messages are kept seven days at most, and three hundred at most. An announcement stays until
//   the developer removes it.
// - No IP address is ever stored: only a one-way scramble of it, made with a secret the room made
//   for itself, used to limit pace and to mute; it goes with the message it came with. A mute
//   lapses after thirty days.

import { checkMessage, wordsOf } from './filter.js';

export const LIMITS = {
  KEEP_MS: 7 * 86400e3,        // a message's life
  KEEP_MAX: 300,               // the most messages kept
  READ_MAX: 100,               // the most sent in one answer
  GAP_MS: 4000,                // one device: this long between messages
  BURST: 15, BURST_MS: 5 * 60e3,       // one device: this many in this long
  IP_BURST: 30,                // one address (a household, a school): this many in BURST_MS
  DUP_MS: 30e3,                // the same words again from one device, within this
  FLOOD: 60, FLOOD_MS: 60e3,   // everyone together: this many in this long
  ANN_MAX: 10, ANN_TEXT_MAX: 600,
  NOTICE_MAX: 200,
  BAN_MS: 30 * 86400e3,
  KEY_TRIES: 5, KEY_TRIES_MS: 10 * 60e3,
  WORDS_MAX: 200,
};

export const DEV_NAME = 'Russell Hinderman';

const ADJECTIVES = ['Brave', 'Clever', 'Swift', 'Quiet', 'Bright', 'Gentle', 'Bold', 'Calm', 'Merry', 'Lucky', 'Kind', 'Steady', 'Nimble',
  'Sunny', 'Daring', 'Friendly', 'Curious', 'Patient', 'Cheerful', 'Mighty', 'Noble', 'Jolly', 'Keen', 'Wise', 'Eager', 'Hardy', 'Lively',
  'Plucky', 'Sturdy', 'Trusty', 'Witty', 'Zesty', 'Golden', 'Silver', 'Crimson', 'Amber', 'Misty', 'Starry', 'Northern', 'Roaming'];
const ANIMALS = ['Otter', 'Falcon', 'Badger', 'Heron', 'Lynx', 'Dolphin', 'Robin', 'Fox', 'Owl', 'Wolf', 'Hare', 'Seal', 'Raven', 'Stag',
  'Wren', 'Panda', 'Tiger', 'Koala', 'Bison', 'Finch', 'Gecko', 'Moose', 'Puffin', 'Beaver', 'Eagle', 'Turtle', 'Lark', 'Pony', 'Swan',
  'Marten', 'Osprey', 'Walrus', 'Bat', 'Hedgehog', 'Kestrel', 'Lemur', 'Narwhal', 'Penguin', 'Sparrow', 'Yak'];

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function sha(text) { return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))); }
// Two scrambles compared in the same time whatever they hold.
function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export function nameFor(deviceHash) {
  const n = (i) => parseInt(deviceHash.slice(i, i + 6), 16);
  return `${ADJECTIVES[n(0) % ADJECTIVES.length]} ${ANIMALS[n(6) % ANIMALS.length]} ${10 + (n(12) % 90)}`;
}

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, name TEXT NOT NULL, text TEXT NOT NULL, dev INTEGER NOT NULL DEFAULT 0, dh TEXT NOT NULL, ih TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS announcements (id INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, text TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS bans (h TEXT PRIMARY KEY, t INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS tries (ih TEXT NOT NULL, t INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS words (w TEXT PRIMARY KEY)',
];

const reply = (status, body) => ({ status, body });
const refuse = (status, why, say) => reply(status, { ok: false, why, say });

export class Room {
  // sql(query, ...values): runs one statement and returns its rows, as objects (none for a change).
  // devKey(): the developer's passphrase as Cloudflare holds it, or '' if it has not been set.
  constructor({ sql, devKey, now = () => Date.now() }) {
    this.sql = sql;
    this.devKey = devKey;
    this.now = now;
    for (const q of SCHEMA) sql(q);
    // What every answer needs, kept in memory while the room is awake (read once from the database).
    this.meta = Object.fromEntries(sql('SELECT k, v FROM meta').map((r) => [r.k, r.v]));
    if (!this.meta.salt) {
      const bytes = new Uint8Array(24);
      crypto.getRandomValues(bytes);
      this._set('salt', hex(bytes));
    }
    if (this.meta.open === undefined) this._set('open', '1');
    if (this.meta.rev === undefined) this._set('rev', '1');
    this.words = sql('SELECT w FROM words').map((r) => r.w);
    this.announcements = sql('SELECT id, t, text FROM announcements ORDER BY id DESC');
    this.lastPrune = 0;
  }

  _set(k, v) {
    this.meta[k] = String(v);
    this.sql('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, String(v));
  }

  // Something every reader must see afresh (a message removed, the chat closed, an announcement).
  _bump() { this._set('rev', String((Number(this.meta.rev) || 1) + 1)); }

  get ready() { return !!this.devKey(); }
  get open() { return this.ready && this.meta.open === '1'; }

  _state() {
    return {
      open: this.open,
      notice: !this.ready ? 'The chat is not open yet.' : this.meta.open === '1' ? '' : (this.meta.notice || 'The chat is closed at the moment.'),
      rev: Number(this.meta.rev) || 1,
    };
  }

  _prune(force = false) {
    const now = this.now();
    if (!force && now - this.lastPrune < 60e3) return;
    this.lastPrune = now;
    this.sql('DELETE FROM messages WHERE t < ?', now - LIMITS.KEEP_MS);
    this.sql('DELETE FROM messages WHERE id <= (SELECT id FROM messages ORDER BY id DESC LIMIT 1 OFFSET ?)', LIMITS.KEEP_MAX);
    this.sql('DELETE FROM bans WHERE t < ?', now - LIMITS.BAN_MS);
    this.sql('DELETE FROM tries WHERE t < ?', now - LIMITS.KEY_TRIES_MS);
  }

  // ---------------------------------------------------------------- one request
  // req: { method, path, since, body, ip }. Returns { status, body }.
  async handle(req) {
    try {
      const { method, path } = req;
      if (method === 'GET' && path === '/chat') return this.read(req.since);
      if (method === 'GET' && path === '/news') return reply(200, { ok: true, ...this._state(), announcements: this.announcements });
      if (method === 'POST' && path === '/hello') return await this.hello(req.body || {});
      if (method === 'POST' && path === '/say') return await this.say(req.body || {}, req.ip || '');
      if (method === 'POST' && path === '/dev') return await this.dev(req.body || {}, req.ip || '');
      return refuse(404, 'nothing', 'There is nothing at that address.');
    } catch (e) {
      return refuse(500, 'error', 'The chat had a problem. Please try again.');
    }
  }

  // The messages after `since` (0 or nothing: the newest READ_MAX), oldest first, with the chat's state.
  read(since) {
    const from = Math.max(0, Math.floor(Number(since) || 0));
    const cut = this.now() - LIMITS.KEEP_MS;
    let rows;
    if (from > 0) rows = this.sql('SELECT id, t, name, text, dev FROM messages WHERE id > ? AND t >= ? ORDER BY id ASC LIMIT ?', from, cut, LIMITS.READ_MAX);
    else rows = this.sql('SELECT id, t, name, text, dev FROM messages WHERE t >= ? ORDER BY id DESC LIMIT ?', cut, LIMITS.READ_MAX).reverse();
    const messages = rows.map((r) => ({ id: r.id, t: r.t, name: r.name, text: r.text, dev: r.dev ? 1 : 0 }));
    return reply(200, { ok: true, ...this._state(), messages, announcements: this.announcements });
  }

  async _device(d) {
    const id = String(d || '');
    if (!/^[A-Za-z0-9-]{16,64}$/.test(id)) return null;
    return (await sha(`${this.meta.salt}|d|${id}`)).slice(0, 32);
  }

  async _ip(ip) { return (await sha(`${this.meta.salt}|i|${ip || 'none'}`)).slice(0, 32); }

  // Whether the passphrase sent is the developer's. Wrong tries from one address are limited.
  async _isDev(key, ih) {
    const real = this.devKey();
    if (!real) return { ok: false, why: 'unset' };
    if (typeof key !== 'string' || !key) return { ok: false, why: 'key' };
    const [a, b] = [await sha('k|' + key), await sha('k|' + real)];
    const now = this.now();
    const tries = this.sql('SELECT COUNT(*) AS c FROM tries WHERE ih = ? AND t > ?', ih, now - LIMITS.KEY_TRIES_MS)[0].c;
    if (tries >= LIMITS.KEY_TRIES) return { ok: false, why: 'tries' };
    if (same(a, b)) return { ok: true };
    this.sql('INSERT INTO tries (ih, t) VALUES (?, ?)', ih, now);
    return { ok: false, why: 'key' };
  }

  _keyRefusal(why) {
    if (why === 'unset') return refuse(403, 'unset', 'No developer passphrase is set in Cloudflare yet. Add the secret DEV_KEY to the chat Worker, under Settings, Variables and Secrets, and press Deploy.');
    return why === 'tries' ? refuse(429, 'tries', 'Too many wrong passphrases. Wait ten minutes and try again.')
      : refuse(403, 'key', 'That is not the developer passphrase.');
  }

  // A visitor arrives: the name they will have.
  async hello(body) {
    const dh = await this._device(body.d);
    if (!dh) return refuse(400, 'device', 'The chat could not start in this browser. Reload the page and try again.');
    return reply(200, { ok: true, name: nameFor(dh), ...this._state() });
  }

  // A message. With the developer's passphrase it is the developer's, unfiltered and unlimited.
  async say(body, ip) {
    const dh = await this._device(body.d);
    const ih = await this._ip(ip);
    if (!dh) return refuse(400, 'device', 'The chat could not start in this browser. Reload the page and try again.');
    let dev = false;
    if (body.key) {
      const k = await this._isDev(body.key, ih);
      if (!k.ok) return this._keyRefusal(k.why);
      dev = true;
    }
    // (Nothing is awaited from here on: what is read and what is written belong together.)
    const now = this.now();
    this._prune();
    let text;
    if (dev) {
      text = String(body.text == null ? '' : body.text).replace(/\s+/g, ' ').trim().slice(0, LIMITS.ANN_TEXT_MAX);
      if (!text) return refuse(400, 'empty', 'Type a message first.');
    } else {
      if (!this.open) return refuse(403, 'closed', this._state().notice);
      if (this.sql('SELECT COUNT(*) AS c FROM bans WHERE h = ? OR h = ?', dh, ih)[0].c) return refuse(403, 'muted', 'You cannot post in this chat.');
      const checked = checkMessage(body.text, this.words);
      if (!checked.ok) return refuse(400, checked.why, checked.say);
      text = checked.text;
      const mine = this.sql('SELECT t, text FROM messages WHERE dh = ? AND t > ? ORDER BY id DESC', dh, now - LIMITS.BURST_MS);
      if (mine.length && now - mine[0].t < LIMITS.GAP_MS) return refuse(429, 'fast', 'You are sending messages too quickly. Wait a few seconds.');
      if (mine.length >= LIMITS.BURST) return refuse(429, 'fast', 'You have sent a lot of messages. Wait a few minutes before the next.');
      if (mine.some((m) => m.text === text && now - m.t < LIMITS.DUP_MS)) return refuse(400, 'same', 'You have just said that.');
      if (this.sql('SELECT COUNT(*) AS c FROM messages WHERE ih = ? AND t > ?', ih, now - LIMITS.BURST_MS)[0].c >= LIMITS.IP_BURST) return refuse(429, 'fast', 'A lot of messages have come from your connection. Wait a few minutes before the next.');
      if (this.sql('SELECT COUNT(*) AS c FROM messages WHERE t > ?', now - LIMITS.FLOOD_MS)[0].c >= LIMITS.FLOOD) return refuse(429, 'busy', 'The chat is very busy. Try again in a moment.');
    }
    const name = dev ? DEV_NAME : nameFor(dh);
    this.sql('INSERT INTO messages (t, name, text, dev, dh, ih) VALUES (?, ?, ?, ?, ?, ?)', now, name, text, dev ? 1 : 0, dh, ih);
    const id = this.sql('SELECT MAX(id) AS id FROM messages')[0].id;
    return reply(200, { ok: true, message: { id, t: now, name, text, dev: dev ? 1 : 0 } });
  }

  // The developer's tools. body: { key, action, ... }.
  async dev(body, ip) {
    const ih = await this._ip(ip);
    const k = await this._isDev(body.key, ih);
    if (!k.ok) return this._keyRefusal(k.why);
    const now = this.now();
    const done = (more = {}) => reply(200, { ok: true, ...this._state(), words: this.words, ...more });
    switch (body.action) {
      case 'check': return done();
      case 'delete': {
        this.sql('DELETE FROM messages WHERE id = ?', Math.floor(Number(body.id) || 0));
        this._bump();
        return done();
      }
      case 'mute': {
        // The person who sent that message: muted (by their browser's scramble and their address's),
        // and everything of theirs removed.
        const m = this.sql('SELECT dh, ih, dev FROM messages WHERE id = ?', Math.floor(Number(body.id) || 0))[0];
        if (!m) return refuse(404, 'gone', 'That message is no longer there.');
        if (m.dev) return refuse(400, 'dev', 'That is one of your own messages.');
        for (const h of [m.dh, m.ih]) this.sql('INSERT INTO bans (h, t) VALUES (?, ?) ON CONFLICT(h) DO UPDATE SET t = excluded.t', h, now);
        this.sql('DELETE FROM messages WHERE dev = 0 AND (dh = ? OR ih = ?)', m.dh, m.ih);
        this._bump();
        return done();
      }
      case 'unmute': { this.sql('DELETE FROM bans'); return done(); }
      case 'close': {
        this._set('open', '0');
        this._set('notice', String(body.notice || '').replace(/\s+/g, ' ').trim().slice(0, LIMITS.NOTICE_MAX));
        this._bump();
        return done();
      }
      case 'open': { this._set('open', '1'); this._set('notice', ''); this._bump(); return done(); }
      case 'clear': { this.sql('DELETE FROM messages'); this._bump(); return done(); }
      case 'announce': {
        const text = String(body.text || '').replace(/\s+/g, ' ').trim().slice(0, LIMITS.ANN_TEXT_MAX);
        if (!text) return refuse(400, 'empty', 'Type the announcement first.');
        this.sql('INSERT INTO announcements (t, text) VALUES (?, ?)', now, text);
        this.sql('DELETE FROM announcements WHERE id <= (SELECT id FROM announcements ORDER BY id DESC LIMIT 1 OFFSET ?)', LIMITS.ANN_MAX);
        this.announcements = this.sql('SELECT id, t, text FROM announcements ORDER BY id DESC');
        this._bump();
        return done();
      }
      case 'unannounce': {
        this.sql('DELETE FROM announcements WHERE id = ?', Math.floor(Number(body.id) || 0));
        this.announcements = this.sql('SELECT id, t, text FROM announcements ORDER BY id DESC');
        this._bump();
        return done();
      }
      case 'word_add': {
        const w = wordsOf(String(body.word || '')).join('');
        if (!w || w.length > 40) return refuse(400, 'word', 'Type one word, in letters.');
        if (this.words.length >= LIMITS.WORDS_MAX && !this.words.includes(w)) return refuse(400, 'full', 'The list of blocked words is full.');
        this.sql('INSERT INTO words (w) VALUES (?) ON CONFLICT(w) DO NOTHING', w);
        this.words = this.sql('SELECT w FROM words').map((r) => r.w);
        return done();
      }
      case 'word_remove': {
        this.sql('DELETE FROM words WHERE w = ?', wordsOf(String(body.word || '')).join(''));
        this.words = this.sql('SELECT w FROM words').map((r) => r.w);
        return done();
      }
      default: return refuse(400, 'action', 'That is not something the chat can do.');
    }
  }
}
