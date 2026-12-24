// The Endless Labyrinth chat on Cloudflare (web 8.7.0; leaderboards, 8.9.0): the Worker that answers the website, and the
// one Durable Object that is the chat room. The room's rules are all in src/room.js.
//
// The Worker itself does very little: it checks where a request comes from and how big it is, hands
// it to the room, and sends the room's answer back. It keeps no logs and stores nothing.
//
// What the website asks (all as plain text holding JSON, so a browser sends it without a question
// of its own first, which would use up the free plan's daily requests twice as fast):
//   GET  /news                the developer's announcements, and whether the chat is open
//   GET  /chat?since=N        the messages after N (or the newest), with the same
//   POST /hello  { d }        a visitor arrives: the name the room gives them
//   POST /say    { d, text }  a message (with key: the developer's)
//   POST /dev    { key, action, ... }   the developer's tools
// (8.9.0) The leaderboards (src/leaderboard.js):
//   POST /lb/start  { d, board, day | event }                  a run begins: its ticket
//   POST /lb/score  { d, ticket, board, result, seal, key? }   a run's result
//   GET  /lb/chaos?week=  /lb/daily?day=  /lb/event?event=     a board (with &d=, that browser's place)
//   GET  /lb/list?board=...                                    the top hundred with entry ids
//   POST /lb/remove  a removal signed with the developer's event key (the Windows Event Maker, on his
//                    computer: a program sends no Origin; the signature guards it, not a passphrase)
// The developer's passphrase is the secret DEV_KEY, set in Cloudflare by Russell alone. The Worker holds
// no other secret: it checks event signatures with the public key both games carry.

import { DurableObject } from 'cloudflare:workers';
import { Room } from './room.js';

// The website's own address, and a computer's own for the tests.
const SITE = 'https://devhinderman2026.github.io';
const BODY_MAX = 4000;       // bytes of a request's body
const VERSION = '10.0.22';      // the website version this program was last changed in

export class ChatRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.key = ''; this.keyAt = 0;
    this.room = new Room({
      sql: (query, ...values) => ctx.storage.sql.exec(query, ...values).toArray(),
      devKey: () => this.key,
    });
  }

  // The developer's passphrase, however it was given to the Worker: a secret of the Worker's own
  // (Settings, Variables and Secrets: a string), or a secret of the account's Secrets Store bound to
  // the Worker under the same name (Settings, Bindings: an object whose get() gives it; read again
  // at most once a minute).
  async _loadKey() {
    const k = this.env.DEV_KEY;
    if (typeof k === 'string') { this.key = k; return; }
    if (k && typeof k.get === 'function') {
      if (this.key && Date.now() - this.keyAt < 60e3) return;
      try { this.key = String((await k.get()) || ''); this.keyAt = Date.now(); } catch (e) { /* kept as it was */ }
      return;
    }
    this.key = '';
  }

  // One request, as src/room.js takes it; its answer, { status, body }.
  async handle(req) { await this._loadKey(); return this.room.handle(req); }
}

function allowed(origin, env) {
  if (!origin) return false;
  if (origin === SITE) return true;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  // More addresses, if ever needed (a test server): the variable MORE_ORIGINS, separated by commas.
  const more = typeof env.MORE_ORIGINS === 'string' ? env.MORE_ORIGINS.split(',').map((s) => s.trim()) : [];
  return more.includes(origin);
}

function answer(status, body, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': origin || SITE,
      Vary: 'Origin',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const from = allowed(origin, env) ? origin : SITE;
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': from, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' } });
    }
    if (url.pathname === '/' && request.method === 'GET') {
      // The front door: what this is, which version of it is running, and whether the developer's
      // passphrase reaches it (never the passphrase itself): for setting it up.
      const k = env.DEV_KEY;
      const passphrase = typeof k === 'string' ? (k ? 'set, as a secret of this Worker' : 'empty')
        : k && typeof k.get === 'function' ? 'set, from the Secrets Store' : k === undefined ? 'not set' : `given, but as ${typeof k}, not text`;
      return answer(200, { ok: true, what: 'The Endless Labyrinth chat. See the Chat page of the website.', version: VERSION, passphrase }, from);
    }
    // Only the website's own pages may post (a browser says where a request comes from). (8.9.0) The one
    // exception is a signed removal from the leaderboards, sent by the Windows Event Maker, which sends no
    // Origin: its signature with the developer's event key guards it.
    if (request.method === 'POST' && !allowed(origin, env) && url.pathname !== '/lb/remove') return answer(403, { ok: false, why: 'origin', say: 'The chat can only be used from the Endless Labyrinth website.' }, from);
    if (request.method !== 'GET' && request.method !== 'POST') return answer(405, { ok: false, why: 'method', say: 'That is not something the chat can do.' }, from);

    let body = null; let raw = '';
    if (request.method === 'POST') {
      raw = await request.text();
      if (raw.length > BODY_MAX) return answer(413, { ok: false, why: 'long', say: 'That is too long.' }, from);
      try { body = JSON.parse(raw); } catch (e) { body = null; }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return answer(400, { ok: false, why: 'body', say: 'The chat could not read that.' }, from);
    }
    let out;
    const ask = () => env.ROOM.get(env.ROOM.idFromName('main')).handle({
      method: request.method,
      path: url.pathname,
      since: url.searchParams.get('since') || '0',
      query: Object.fromEntries(url.searchParams),
      raw: url.pathname === '/lb/remove' ? raw : undefined,     // (8.9.0) the signed text, read as Python reads it
      body,
      ip: request.headers.get('CF-Connecting-IP') || '',
    });
    try {
      out = await ask();
    } catch (e) {
      // (8.9.3) The room was restarting (as it does for a moment whenever a new version of this program
      // arrives): a request that only reads is asked once more, of the room afresh, before giving up.
      // One that writes is not, since it may already have been done.
      out = null;
      if (request.method === 'GET') { try { out = await ask(); } catch (e2) { out = null; } }
      if (!out) out = { status: 503, body: { ok: false, why: 'down', say: 'The chat cannot be reached at the moment. Please try again shortly.' } };
    }
    return answer(out.status, out.body, from);
  },
};
