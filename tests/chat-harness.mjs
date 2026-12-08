// The chat's Cloudflare program (chat-worker/) run in node, for the tests: the same files Cloudflare
// runs, with a database in memory (node's own SQLite) standing in for the Durable Object's, and a
// clock the tests can move. tests/chat-worker.mjs uses it directly; tests/chat.mjs answers the
// browser's requests with it.
import { register } from 'node:module';
import { DatabaseSync } from 'node:sqlite';

// Cloudflare's own module, which only exists there: a stand-in with the one class the program extends.
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(specifier, context, next) {
  if (specifier === 'cloudflare:workers') {
    return { url: 'data:text/javascript,' + encodeURIComponent('export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }'), shortCircuit: true };
  }
  return next(specifier, context);
}`), import.meta.url);

const worker = await import('../chat-worker/src/index.js');

export function makeChat({ devKey = 'correct horse battery staple', start = Date.UTC(2026, 11, 8, 12, 0, 0) } = {}) {
  const db = new DatabaseSync(':memory:');
  const ctx = { storage: { sql: { exec: (query, ...values) => { const rows = db.prepare(query).all(...values); return { toArray: () => rows.map((r) => ({ ...r })) }; } } } };
  const env = { ROOM: null };
  if (devKey) env.DEV_KEY = devKey;
  let room = new worker.ChatRoom(ctx, env);
  const clock = { t: start };
  room.room.now = () => clock.t;
  env.ROOM = { idFromName: (n) => n, get: () => room };
  const SITE = 'https://devhinderman2026.github.io';
  return {
    env, clock, db,
    get room() { return room.room; },
    // The room put to sleep and woken again, as Cloudflare does: its memory gone, its database kept.
    wake() { room = new worker.ChatRoom(ctx, env); room.room.now = () => clock.t; },
    fetch: (request) => worker.default.fetch(request, env),
    async get(path, { origin = SITE } = {}) {
      const r = await worker.default.fetch(new Request('https://chat.test' + path, { headers: origin ? { Origin: origin } : {} }), env);
      return { status: r.status, headers: r.headers, body: await r.json() };
    },
    async post(path, body, { origin = SITE, ip = '203.0.113.5', raw = null } = {}) {
      const headers = { 'Content-Type': 'text/plain', 'CF-Connecting-IP': ip };
      if (origin) headers.Origin = origin;
      const r = await worker.default.fetch(new Request('https://chat.test' + path, { method: 'POST', headers, body: raw !== null ? raw : JSON.stringify(body) }), env);
      return { status: r.status, headers: r.headers, body: await r.json() };
    },
  };
}
