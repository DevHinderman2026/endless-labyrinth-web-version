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

// (9.0.0) The tests play the week of 6 December 2026 as it was before its Chaos board was made void
// (chat-worker/src/leaderboard.js WEEKLY_VOIDS): the void is set aside here for every test that uses this
// harness, and kept in WEEK_VOIDS for the void's own test (tests/lb-worker.mjs), which puts it back.
const { WEEKLY_VOIDS } = await import('../chat-worker/src/leaderboard.js');
export const WEEK_VOIDS = { ...WEEKLY_VOIDS };
for (const k of Object.keys(WEEKLY_VOIDS)) delete WEEKLY_VOIDS[k];
// (9.1.12) The same for the announcements a release posts by itself (chat-worker/src/room.js RELEASE_POSTS):
// set aside for every test that uses this harness, and kept in POSTS for their own test (tests/chat-worker.mjs),
// which puts them back.
const { RELEASE_POSTS } = await import('../chat-worker/src/room.js');
export const POSTS = [...RELEASE_POSTS];
RELEASE_POSTS.length = 0;
export { RELEASE_POSTS };

// (8.9.0) fetch: a stand-in for the network (GitHub's event files), never the real one; eventKeyHex:
// the public event key the room trusts (a test key).
export function makeChat({ devKey = 'correct horse battery staple', start = Date.UTC(2026, 11, 8, 12, 0, 0), fetch = null, eventKeyHex = null } = {}) {
  const db = new DatabaseSync(':memory:');
  const ctx = { storage: { sql: { exec: (query, ...values) => { const rows = db.prepare(query).all(...values); return { toArray: () => rows.map((r) => ({ ...r })) }; } } } };
  const env = { ROOM: null };
  if (devKey) env.DEV_KEY = devKey;
  const clock = { t: start };
  const noNetwork = async (url) => { throw new Error(`no network in the tests: ${url}`); };
  const fit = (r) => {
    r.room.now = () => clock.t;
    r.room.fetch = (...a) => (fetch || noNetwork)(...a);
    if (eventKeyHex) r.room.eventKeyHex = eventKeyHex;
    return r;
  };
  // (10.0.22: the room reads the time once as it is made, before it can be handed the test's clock; it is made at the test's own time.)
  const make = () => { const real = Date.now; Date.now = () => clock.t; try { return fit(new worker.ChatRoom(ctx, env)); } finally { Date.now = real; } };
  let room = make();
  env.ROOM = { idFromName: (n) => n, get: () => room };
  const SITE = 'https://devhinderman2026.github.io';
  return {
    env, clock, db,
    get room() { return room.room; },
    // The room put to sleep and woken again, as Cloudflare does: its memory gone, its database kept.
    wake() { room = make(); },
    fetch: (request) => worker.default.fetch(request, env),
    setFetch(f) { fetch = f; },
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
