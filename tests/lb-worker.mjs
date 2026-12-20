// Web 8.9.0 (8 December 2026): the leaderboards in the chat's program on Cloudflare (chat-worker/),
// run here in node with tests/chat-harness.mjs. No browser and no network: node --no-warnings tests/lb-worker.mjs
import { makeChat, WEEK_VOIDS } from './chat-harness.mjs';     // (9.0.0: WEEK_VOIDS, the week's void the harness sets aside)
import { LIMITS, DAILY_VOIDS, WEEKLY_VOIDS, LB_DEV_NAME, canon, sealOf, weeklyTag, better, EVENTS_RAW } from '../chat-worker/src/leaderboard.js';
import { easternDay, weekOf, weekEndsAt, easternMidnight, shiftDay } from '../chat-worker/src/eastern.js';
import { pyParse, pyPlain, eventMessage } from '../chat-worker/src/pyjson.js';
import { verify, toHex, fromHex, engine } from '../chat-worker/src/ed25519.js';

let failures = 0; let passes = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (ok) passes += 1; else failures += 1; };
const KEY = 'correct horse battery staple';
const SEC = 1000; const MIN = 60e3; const HOUR = 3600e3; const DAY = 86400e3;
const A = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
const B = 'bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb';
const C = 'cccccccc-3333-4333-8333-cccccccccccc';
const V = '3f2a9c1e-7b4d-4e8a-9f60-1c2d3e4f5a6b';     // the specification's browser identifier
const TEST_SEED = Uint8Array.from({ length: 32 }, (_, i) => i);
const TEST_PUB = '03a107bff3ce10be1d70dd18e74bc09967e4d6309ba50d5f1ddc8664125531b8';

// Signing belongs to the tests alone (the Worker holds no signing key and cannot sign): node's own
// WebCrypto, from a raw 32-byte seed (PKCS#8 for Ed25519 is a fixed prefix and the seed).
const PKCS8 = fromHex('302e020100300506032b657004220420');
async function testKey(seed) { return crypto.subtle.importKey('pkcs8', new Uint8Array([...PKCS8, ...seed]), { name: 'Ed25519' }, true, ['sign']); }
async function sign(seed, message) { return new Uint8Array(await crypto.subtle.sign({ name: 'Ed25519' }, await testKey(seed), message)); }
async function publicKeyOf(seed) { const jwk = await crypto.subtle.exportKey('jwk', await testKey(seed)); return new Uint8Array(Buffer.from(jwk.x, 'base64url')); }

// ---------------------------------------------------------------- the specification's test vectors
{
  check(await weeklyTag('2026-12-06', V) === '137b74c297e93e58e84cb8edc182a75d4f5aabe4ccdd4144056a8c7c1ceb10c7', 'Format 1 test vector: the per-week tag');
  const result = { points: 240, seconds: 612, levels: 9 };
  check(canon({ board: 'chaos', d: V, result, ticket: '0123456789abcdef0123456789abcdef' }) === '{"board":"chaos","d":"3f2a9c1e-7b4d-4e8a-9f60-1c2d3e4f5a6b","result":{"levels":9,"points":240,"seconds":612},"ticket":"0123456789abcdef0123456789abcdef"}', 'Format 3 test vector: the sealed text, keys sorted at every level');
  check(await sealOf('chaos', V, result, '0123456789abcdef0123456789abcdef') === '54756b975270ee9fcc04a12f78d638f8f64842f2cfa8d11a56b312a8ed83c773', 'Format 3 test vector: the seal');
  const doc = { format: 1, kind: 'weekly-chaos-result', week: '2026-12-06', week_end: '2026-12-12', winner: { name: 'Brave Otter 27', tag: await weeklyTag('2026-12-06', V), points: 240, seconds: 612 }, reward: 'health', players: 17, signed: '2026-12-13' };
  const tree = pyParse(JSON.stringify(doc));
  const msg = eventMessage(tree);
  check(new TextDecoder().decode(msg) === '{"format":1,"kind":"weekly-chaos-result","players":17,"reward":"health","signed":"2026-12-13","week":"2026-12-06","week_end":"2026-12-12","winner":{"name":"Brave Otter 27","points":240,"seconds":612,"tag":"137b74c297e93e58e84cb8edc182a75d4f5aabe4ccdd4144056a8c7c1ceb10c7"}}', 'Format 1 test vector: the signed message');
  const SIG = '49e9a0994bb1cf7c3c8d33bb5f5f31db2907ccbeb0f67c6d50c3ea97f03718fb17cfbaa2614a59b396d3c3e8359403244d98bbc13af7f5bd484cc96ff8666f0e';
  check(toHex(await publicKeyOf(TEST_SEED)) === TEST_PUB && toHex(await sign(TEST_SEED, msg)) === SIG, 'Format 1 test vector: the public key and signature from the test seed');
  for (const plain of [false, true]) {
    engine.forcePlain = plain;
    const good = await verify(fromHex(TEST_PUB), msg, fromHex(SIG));
    const engineUsed = engine.last;
    const tampered = msg.slice(); tampered[10] ^= 1;
    const bad = await verify(fromHex(TEST_PUB), tampered, fromHex(SIG));
    const otherKey = await verify(fromHex('2fb86e6bd546ec0cc320041a1aaa3e4510a018f206241c54b6178aeb11001a98'), msg, fromHex(SIG));
    check(good && !bad && !otherKey, `the Worker's signature check (${engineUsed}) accepts the test vector's signature, and refuses a changed message or another key`);
  }
  engine.forcePlain = false;
  // The signed removal's test vector.
  const rmDoc = { format: 1, kind: 'leaderboard-remove', board: 'chaos', week: '2026-12-06', id: 42, at: 1796723400, nonce: '00112233445566778899aabbccddeeff' };
  const rmMsg = eventMessage(pyParse(JSON.stringify(rmDoc)));
  const RM_SIG = '5914b15502877366908fddce4b0b6dc4f4584b7d055ff3bd5c5185092c671a8a251570e87ac0fab3b2edcf53b24abbaadf7bfffef21b8e17e7b77dd214c43207';
  check(new TextDecoder().decode(rmMsg) === '{"at":1796723400,"board":"chaos","format":1,"id":42,"kind":"leaderboard-remove","nonce":"00112233445566778899aabbccddeeff","week":"2026-12-06"}' && toHex(await sign(TEST_SEED, rmMsg)) === RM_SIG && await verify(fromHex(TEST_PUB), rmMsg, fromHex(RM_SIG)), 'removal test vector: the signed message and its signature, and the Worker\'s check accepts it');
  let threw = false; try { canon({ a: 1.5 }); } catch (e) { threw = true; }
  check(threw, 'a decimal cannot be sealed (integers, strings, booleans and null only)');
}

// ---------------------------------------------------------------- Eastern days and weeks, daylight saving
{
  const at = (iso) => Date.parse(iso);
  check(weekOf(at('2026-12-08T12:00:00Z')) === '2026-12-06', 'Tuesday 8 December 2026 is in the week of Sunday 6 December');
  check(weekOf(at('2026-12-13T04:59:59Z')) === '2026-12-06' && weekOf(at('2026-12-13T05:00:00Z')) === '2026-12-13', 'a winter week ends at Saturday 11:59:59 PM Eastern (5 hours behind)');
  check(weekEndsAt('2026-12-06') === at('2026-12-13T05:00:00Z'), 'the winter week ends at the next Sunday\'s midnight, Eastern standard time');
  check(weekEndsAt('2026-03-01') === at('2026-03-08T05:00:00Z') && weekEndsAt('2026-03-08') === at('2026-03-15T04:00:00Z'), 'the week the clocks go forward (8 March 2026) begins at 5 AM world time and ends at 4 AM');
  check(weekEndsAt('2026-10-25') === at('2026-11-01T04:00:00Z') && weekEndsAt('2026-11-01') === at('2026-11-08T05:00:00Z'), 'the week the clocks go back (1 November 2026) begins at 4 AM world time and ends at 5 AM');
  check(weekOf(at('2026-11-01T03:59:59Z')) === '2026-10-25' && weekOf(at('2026-11-01T04:00:00Z')) === '2026-11-01' && weekOf(at('2026-11-01T06:30:00Z')) === '2026-11-01', 'around the autumn change, Saturday night and Sunday morning fall in the right weeks');
  check(weekOf(at('2026-03-08T04:59:59Z')) === '2026-03-01' && weekOf(at('2026-03-08T05:00:00Z')) === '2026-03-08', 'around the spring change too');
  check(easternDay(at('2026-12-09T04:59:00Z')) === '2026-12-08' && easternMidnight('2026-07-04') === at('2026-07-04T04:00:00Z'), 'an Eastern day and its midnight, summer and winter');
  check(weekOf(at('2027-01-01T12:00:00Z')) === '2026-12-27', 'a week running across the new year is named by its Sunday');
}

// ---------------------------------------------------------------- helpers
async function start(c, d, board, more = {}, opts = {}) { return (await c.post('/lb/start', { d, board, ...more }, opts)).body; }
async function score(c, d, board, result, { ticket, key, wait = true, seal = null, opts = {}, start: more = {} } = {}) {
  let tk = ticket;
  if (!tk) { const s = await start(c, d, board, more, opts); if (!s.ok) return s; tk = s.ticket; }
  if (wait) c.clock.t += result.seconds * SEC;
  let sl = seal;
  if (!sl) { try { sl = await sealOf(board, d, result, tk); } catch (e) { sl = '0'.repeat(64); } }     // (a decimal cannot be sealed)
  const body = { d, ticket: tk, board, result, seal: sl };
  if (key) body.key = key;
  return (await c.post('/lb/score', body, opts)).body;
}
const chaos = (points, seconds = 300, levels = 8) => ({ points, seconds, levels });
// The developer's leaderboard tools, as the Windows Event Maker (Python) uses them: no Origin at all.
// GET /lb/list, and POST /lb/remove with a removal signed with the event key (here the test seed; the
// room is told to trust the test public key).
const lbList = async (c, q) => (await c.get(`/lb/list?${new URLSearchParams(q)}`, { origin: '' })).body;
let nonceN = 0;
async function removal(c, fields, { seed = TEST_SEED, at = Math.floor(c.clock.t / 1000), nonce = null } = {}) {
  nonceN += 1;
  const doc = { format: 1, kind: 'leaderboard-remove', ...fields, at, nonce: nonce || nonceN.toString(16).padStart(32, '0') };
  doc.signature = toHex(await sign(seed, eventMessage(pyParse(JSON.stringify(doc)))));
  return JSON.stringify(doc);
}
const lbRemove = async (c, fields, opts) => c.post('/lb/remove', null, { origin: '', raw: await removal(c, fields, opts) });

// ---------------------------------------------------------------- the weekly Chaos board: the whole flow
{
  const c = makeChat();
  const s = await start(c, A, 'chaos');
  check(s.ok && /^[0-9a-f]{32}$/.test(s.ticket) && s.issued === c.clock.t, 'a run begins: a ticket of 32 hexadecimal characters, and when it was issued');
  c.clock.t += 300 * SEC;
  const r = (await c.post('/lb/score', { d: A, ticket: s.ticket, board: 'chaos', result: chaos(240, 300, 8), seal: await sealOf('chaos', A, chaos(240, 300, 8), s.ticket) })).body;
  const hello = (await c.post('/hello', { d: A })).body;
  check(r.ok && r.place === 1 && r.improved && r.week === '2026-12-06' && r.week_end === '2026-12-12' && r.best.points === 240 && r.best.seconds === 300, 'a run\'s score is taken, first place on this week\'s board');
  check(r.best.name === hello.name, `the leaderboard name is the chat name: ${hello.name}`);
  const board = await c.get('/lb/chaos');
  check(board.status === 200 && board.body.week === '2026-12-06' && board.body.closed === false && board.body.players === 1 && board.body.entries.length === 1, 'GET /lb/chaos gives this week\'s board');
  check(JSON.stringify(Object.keys(board.body.entries[0]).sort()) === JSON.stringify(['dev', 'name', 'place', 'points', 'seconds']), 'an open week\'s entries hold place, name, points, seconds and dev, nothing more (no tag until the week closes)');
  check(board.headers.get('Access-Control-Allow-Origin') === 'https://devhinderman2026.github.io' && board.headers.get('Cache-Control') === 'no-store', 'the boards answer the website as the chat does');
  check(!JSON.stringify(board.body).includes(A) && !JSON.stringify(board.body).includes('203.0.113'), 'no browser identifier or address is ever sent out');
  const me = (await c.get(`/lb/chaos?d=${A}`)).body;
  check(me.me && me.me.place === 1 && me.me.points === 240, 'with ?d=, the browser\'s own entry and place');
  check((await c.get(`/lb/chaos?d=${B}`)).body.me === null, 'and null for a browser not on the board');
  // Keeping the best.
  check((await score(c, A, 'chaos', chaos(200))).improved === false && (await c.get('/lb/chaos')).body.entries[0].points === 240, 'a lower score does not replace the best');
  check((await score(c, A, 'chaos', chaos(240, 400))).improved === false, 'nor the same points in a longer run');
  check((await score(c, A, 'chaos', chaos(240, 250))).improved === true && (await c.get('/lb/chaos')).body.entries[0].seconds === 250, 'the same points in a shorter run does');
  check((await score(c, A, 'chaos', chaos(300))).improved === true && (await c.get('/lb/chaos')).body.count === 1, 'a higher score replaces it: one entry per browser per week');
  check(c.db.prepare('SELECT tag FROM lb_entries').get().tag === await weeklyTag('2026-12-06', A), 'the per-week tag is worked out from the raw identifier and kept');
  // Ranking.
  await score(c, B, 'chaos', chaos(300, 280), { opts: { ip: '198.51.100.7' } });
  c.clock.t += MIN;
  await score(c, C, 'chaos', chaos(300, 280), { opts: { ip: '198.51.100.8' } });
  const ranked = (await c.get(`/lb/chaos?d=${C}`)).body;
  check(ranked.entries.map((e) => e.seconds).join() === '280,280,300' && ranked.entries[0].name === (await c.post('/hello', { d: B })).body.name && ranked.me.place === 2, 'ranked by points, then the shorter run, then the earlier');
  // Asleep and awake again.
  c.wake();
  check(JSON.stringify((await c.get('/lb/chaos')).body) === JSON.stringify((await c.get('/lb/chaos')).body) && (await c.get('/lb/chaos')).body.count === 3, 'the room woken again keeps the boards');
  // A week later, a new board.
  c.clock.t = Date.parse('2026-12-13T05:00:01Z');
  check((await c.get('/lb/chaos')).body.week === '2026-12-13' && (await c.get('/lb/chaos')).body.count === 0, 'Sunday at midnight Eastern, a new week and an empty board');
  const closed = (await c.get('/lb/chaos?week=2026-12-06')).body;
  check(closed.closed === true && closed.entries.length === 3 && closed.entries.every((e) => /^[0-9a-f]{64}$/.test(e.tag) && e.candidate === true && Number.isInteger(e.seconds)), 'a closed week gives each entry\'s tag and seconds, for the Event Maker');
  check(closed.entries[2].tag === await weeklyTag('2026-12-06', A), 'and the tag is the one the browser can work out for itself');
  check((await c.get('/lb/chaos?week=2026-12-09')).body.week === '2026-12-06', 'a date in the week names its Sunday');
  check((await c.get('/lb/chaos?week=2026-13-01')).status === 400 && (await c.get('/lb/event')).status === 400, 'a week or event that is no date or id is refused');
}

// ---------------------------------------------------------------- every refusal
{
  const c = makeChat();
  check((await start(c, 'short', 'chaos')).why === 'device', 'start: an identifier of the wrong shape');
  check((await start(c, A, 'tetris')).why === 'board', 'start: no such board');
  check((await start(c, A, 'daily', { day: '2026-12-05' })).why === 'day', 'start: a daily ticket for a day that is not today or yesterday');
  check((await start(c, A, 'event', { event: 'Not An Id' })).why === 'event', 'start: an event id of the wrong shape');
  check((await c.post('/lb/start', { d: A, board: 'chaos' }, { origin: 'https://example.com' })).status === 403, 'start: from another website');
  check((await score(c, A, 'chaos', chaos(10), { ticket: 'f'.repeat(32) })).why === 'ticket', 'score: a ticket that was never issued');
  check((await score(c, A, 'chaos', chaos(10), { ticket: 'nope' })).why === 'ticket', 'score: no ticket');
  const tB = (await start(c, B, 'chaos')).ticket;
  check((await score(c, A, 'chaos', chaos(10), { ticket: tB })).why === 'ticket', 'score: another browser\'s ticket');
  const tA = (await start(c, A, 'chaos')).ticket;
  check((await score(c, A, 'daily', { day: '2026-12-08', medal: 'gold', seconds: 60, lives_lost: 0, finished: true }, { ticket: tA })).why === 'ticket', 'score: a ticket for another board');
  const ok1 = await score(c, A, 'chaos', chaos(50, 100, 3), { ticket: tA });
  check(ok1.ok, '(that same ticket still works for its own board)');
  check((await score(c, A, 'chaos', chaos(60, 100, 3), { ticket: tA })).why === 'used', 'score: a ticket already used');
  const tOld = (await start(c, A, 'chaos')).ticket;
  c.clock.t += LIMITS.TICKET_MS + SEC;
  check((await score(c, A, 'chaos', chaos(50, 100, 3), { ticket: tOld, wait: false })).why === 'old', 'score: a ticket more than three hours old');
  const tFast = (await start(c, A, 'chaos')).ticket;
  c.clock.t += 290 * SEC;
  check((await score(c, A, 'chaos', chaos(50, 300, 3), { ticket: tFast, wait: false })).why === 'time', 'score: a run longer than the real time since its start (290 s for a run of 300)');
  const tSlack = (await start(c, A, 'chaos')).ticket;
  c.clock.t += 295 * SEC;
  check((await score(c, A, 'chaos', chaos(50, 300, 3), { ticket: tSlack, wait: false })).ok, 'but five seconds under is allowed');
  check((await score(c, A, 'chaos', chaos(50, 100, 3), { seal: 'a'.repeat(64) })).why === 'seal', 'score: a seal that does not match');
  const tSeal = (await start(c, A, 'chaos')).ticket;
  c.clock.t += 100 * SEC;
  const sealed = await sealOf('chaos', A, chaos(50, 100, 3), tSeal);
  check((await c.post('/lb/score', { d: A, ticket: tSeal, board: 'chaos', result: chaos(5000, 100, 3), seal: sealed })).body.why === 'seal', 'score: a result changed after sealing');
  check((await c.post('/lb/score', { d: A, ticket: tSeal, board: 'chaos', result: chaos(50, 100, 3), seal: sealed })).body.why === 'used', 'and the ticket is spent by the refused try');
  check((await score(c, A, 'chaos', { points: 50.5, seconds: 100, levels: 3 })).why === 'result', 'score: a decimal');
  check((await score(c, A, 'chaos', { points: 50, seconds: 100 })).why === 'result', 'score: a result missing a value');
  check((await score(c, A, 'chaos', chaos(LIMITS.CHAOS_POINTS_BASE + LIMITS.CHAOS_POINTS_PER_MINUTE * 5 + 1, 300, 40))).why === 'implausible', 'score: more points than a five-minute run could earn');
  check((await score(c, A, 'chaos', chaos(LIMITS.CHAOS_POINTS_PER_LEVEL * 2 + 1, 600, 1))).why === 'implausible', 'score: more points than its levels could earn');
  check((await score(c, A, 'chaos', chaos(100, 60, 14))).why === 'implausible', 'score: more levels than the time allows');
  check((await score(c, A, 'chaos', chaos(LIMITS.CHAOS_POINTS_BASE + LIMITS.CHAOS_POINTS_PER_MINUTE * 5, 300, 40))).ok, 'a score at the very limit is taken');
  check((await score(c, A, 'chaos', chaos(10), { key: 'not the passphrase' })).why === 'key', 'score: a wrong passphrase');
  // Pace.
  const p = makeChat();
  let last = null; let n = 0;
  for (let i = 0; i < LIMITS.STARTS + 1; i++) { last = await start(p, A, 'chaos'); if (last.ok) n += 1; }
  check(n === LIMITS.STARTS && last.why === 'fast', `at most ${LIMITS.STARTS} runs started in an hour by one browser`);
  check((await start(p, B, 'chaos')).ok, 'another browser is not held up');
  let m = 0;
  for (let i = 0; i < LIMITS.IP_STARTS + 5; i++) { const d = `dddddddd-${String(i).padStart(4, '0')}-4444-8444-dddddddddddd`; if ((await start(p, d, 'chaos', {}, { ip: '192.0.2.1' })).ok) m += 1; }
  check(m === LIMITS.IP_STARTS, `at most ${LIMITS.IP_STARTS} from one address scramble`);
  p.clock.t += LIMITS.PACE_MS + SEC;
  check((await start(p, A, 'chaos')).ok, 'and after an hour it may start again');
  const q = makeChat();
  let k = 0; let lastScore = null;
  for (let i = 0; i < LIMITS.SCORES + 1; i++) { lastScore = await score(q, A, 'chaos', chaos(1, 0, 0)); if (lastScore.ok) k += 1; }
  check(k === LIMITS.SCORES && lastScore.why === 'fast', `at most ${LIMITS.SCORES} scores an hour from one browser`);
}

// ---------------------------------------------------------------- the Daily Challenge board
{
  const c = makeChat();      // Tuesday 8 December 2026, 7 AM Eastern
  const day = '2026-12-08';
  const res = (medal, seconds, lives_lost = 0, finished = true) => ({ day, medal, seconds, lives_lost, finished });
  const r = await score(c, A, 'daily', res('silver', 200), { start: { day } });
  check(r.ok && r.day === day && r.best.medal === 'silver' && r.best.seconds === 200, 'a Daily Challenge try is taken');
  await score(c, B, 'daily', res('gold', 300), { start: { day } });
  await score(c, C, 'daily', res('silver', 150), { start: { day }, opts: { ip: '198.51.100.8' } });
  let b = (await c.get('/lb/daily')).body;
  check(b.day === day && b.entries.map((e) => `${e.medal}${e.seconds}`).join() === 'gold300,silver150,silver200', 'ranked by medal (gold above silver), then the faster finish');
  check(JSON.stringify(Object.keys(b.entries[0]).sort()) === JSON.stringify(['dev', 'finished', 'lives_lost', 'medal', 'name', 'place', 'seconds']), 'a daily entry holds its medal, seconds, lives lost and whether it finished');
  check((await score(c, A, 'daily', res('bronze', 50), { start: { day } })).improved === false, 'a lower medal, however fast, does not replace the best');
  check((await score(c, A, 'daily', res('gold', 280), { start: { day } })).improved === true && (await c.get(`/lb/daily?day=${day}&d=${A}`)).body.me.place === 1, 'a better medal does');
  // "Last until the clock ends": fewer lives lost, then the earlier.
  const L = makeChat();
  const last = (medal, lives) => ({ day, medal, seconds: 150, lives_lost: lives, finished: false });
  await score(L, A, 'daily', last('bronze', 3), { start: { day } });
  await score(L, B, 'daily', last('bronze', 2), { start: { day } });
  await score(L, C, 'daily', last('bronze', 2), { start: { day }, opts: { ip: '198.51.100.8' } });
  b = (await L.get(`/lb/daily?d=${C}`)).body;
  check(b.entries.map((e) => e.lives_lost).join() === '2,2,3' && b.me.place === 2 && b.entries[0].finished === false, 'a day to last: the same medal ranks by fewer lives lost, then the earlier try');
  check((await score(L, C, 'daily', last('silver', 3), { start: { day }, opts: { ip: '198.51.100.9' } })).ok === true, 'a World Survival survive day\'s honest silver, with several hits taken, is taken (review 8 December)');
  check((await score(L, A, 'daily', { ...last('bronze', 0), seconds: 30 }, { start: { day } })).why === 'implausible', 'a clock to last of half a minute is impossible');
  check((await score(L, A, 'daily', { ...res('gold', 2) }, { start: { day } })).why === 'implausible', 'a finish in two seconds is impossible');
  check((await score(L, A, 'daily', { ...res('gold', 100), medal: 'platinum' }, { start: { day } })).why === 'result', 'an unknown medal is refused');
  // The day must match the ticket, and be today or yesterday.
  const D = makeChat({ start: Date.parse('2026-12-09T04:00:00Z') });     // Tuesday 11 PM Eastern
  const tY = (await start(D, A, 'daily', { day: '2026-12-07' })).ticket;
  const tT = (await start(D, A, 'daily', { day: '2026-12-08' })).ticket;
  check(!!tY && !!tT, 'late on Tuesday, tickets for Monday (yesterday) and Tuesday');
  check((await score(D, A, 'daily', { day: '2026-12-08', medal: 'gold', seconds: 60, lives_lost: 0, finished: true }, { ticket: tY })).why === 'day', 'a result for another day than its ticket\'s is refused');
  const tY2 = (await start(D, A, 'daily', { day: '2026-12-07' })).ticket;
  D.clock.t += 90 * MIN;     // half past midnight on Wednesday
  check((await score(D, A, 'daily', { day: '2026-12-07', medal: 'gold', seconds: 60, lives_lost: 0, finished: true }, { ticket: tY2, wait: false })).why === 'day', 'after midnight, Monday is two days ago and is refused');
  const tT2 = (await start(D, B, 'daily', { day: '2026-12-08' })).ticket;
  D.clock.t += 2 * MIN;
  check((await score(D, B, 'daily', { day: '2026-12-08', medal: 'gold', seconds: 100, lives_lost: 0, finished: true }, { ticket: tT2, wait: false })).ok, 'but a try begun on Tuesday and finished after midnight counts for Tuesday');
}

// ---------------------------------------------------------------- the developer
{
  const c = makeChat();
  const dv = await score(c, A, 'chaos', chaos(400), { key: KEY });
  check(dv.ok && dv.best.name === LB_DEV_NAME && dv.best.dev === 1, 'the developer\'s score shows as "Russell Hinderman, the developer"');
  await score(c, B, 'chaos', chaos(300));
  await score(c, C, 'chaos', chaos(500), { opts: { ip: '198.51.100.8' } });
  let b = (await c.get('/lb/chaos')).body;
  check(b.entries.map((e) => e.points).join() === '500,400,300' && b.entries[1].dev === 1, 'ranked with everyone, so players can try to beat him');
  check(b.players === 2 && b.count === 3, 'never counted as a player');
  await score(c, B, 'chaos', chaos(450), { key: KEY });
  b = (await c.get('/lb/chaos')).body;
  check(b.entries.filter((e) => e.dev).length === 1 && b.entries.find((e) => e.dev).points === 450, 'one developer entry per board, whichever browser he plays on');
  c.clock.t = weekEndsAt('2026-12-06') + SEC;
  const closed = (await c.get('/lb/chaos?week=2026-12-06')).body;
  const devRow = closed.entries.find((e) => e.dev);
  check(devRow.candidate === false && closed.entries.filter((e) => e.candidate).length === 2, 'in a closed week\'s board his entry is marked dev 1 and candidate false: never the winner');
  const list = await lbList(c, { board: 'chaos', week: '2026-12-06' });
  check(list.ok && list.entries.length === 3 && list.players === 2 && list.entries.every((e) => Number.isInteger(e.id) && Number.isInteger(e.place) && Number.isInteger(e.seconds) && /^[0-9a-f]{64}$/.test(e.tag)) && list.entries.find((e) => e.dev).dev === 1, 'GET /lb/list (no Origin, no key): the top hundred with entry ids, places, seconds, tags and the developer marked');
  check((await lbList(c, { board: 'nope' })).why === 'board' && (await lbList(c, { board: 'daily', day: 'today' })).why === 'scope' && (await lbList(c, { board: 'event' })).why === 'scope', 'GET /lb/list: no such board, or no date or id');
  check((await c.post('/dev', { key: KEY, action: 'lb_list', board: 'chaos' })).body.why === 'action' && (await c.post('/lb/dev', { key: KEY, action: 'lb_list', board: 'chaos' }, { origin: '' })).status === 403, 'no leaderboard tools on the chat\'s door, and no passphrase door for them');
  check((await c.post('/say', { d: A, text: 'no origin' }, { origin: '' })).status === 403 && (await c.post('/lb/start', { d: A, board: 'chaos' }, { origin: '' })).status === 403, 'every other POST still needs the website\'s Origin');
}

// ---------------------------------------------------------------- remove: signed with the event key
{
  const c = makeChat({ eventKeyHex: TEST_PUB });
  await score(c, A, 'chaos', chaos(500));
  await score(c, B, 'chaos', chaos(300));
  const top = (await lbList(c, { board: 'chaos', week: '2026-12-06' })).entries[0];
  check(top.points === 500 && top.place === 1, '(the entry to remove, from GET /lb/list)');
  const where = { board: 'chaos', week: '2026-12-06', id: top.id };
  check((await lbRemove(c, where, { seed: Uint8Array.from({ length: 32 }, () => 9) })).body.why === 'signature', 'a removal signed with another key is refused');
  const forged = JSON.parse(await removal(c, where)); forged.id = 2;
  check((await c.post('/lb/remove', null, { origin: '', raw: JSON.stringify(forged) })).body.why === 'signature', 'a removal changed after signing is refused');
  const unsigned = JSON.parse(await removal(c, where)); delete unsigned.signature;
  check((await c.post('/lb/remove', null, { origin: '', raw: JSON.stringify(unsigned) })).body.why === 'signature', 'an unsigned removal is refused');
  check((await lbRemove(c, where, { at: Math.floor(c.clock.t / 1000) - 11 * 60 })).body.why === 'time' && (await lbRemove(c, where, { at: Math.floor(c.clock.t / 1000) + 11 * 60 })).body.why === 'time', 'a removal signed more than ten minutes before or after the Worker\'s clock is refused');
  check((await lbRemove(c, { ...where, board: 'daily', day: '2026-12-08', week: undefined })).body.why === 'gone', 'an entry id on another board is not removed');
  check((await lbRemove(c, { ...where, kind: 'something-else' })).body.why === 'kind' && (await lbRemove(c, { ...where, week: '2026-12-08' })).body.why === 'scope', 'a document of another kind, or a week that is not its Sunday, is refused');
  const rm = await c.post('/lb/remove', null, { origin: '', raw: await removal(c, where, { at: Math.floor(c.clock.t / 1000) - 9 * 60, nonce: 'ab'.repeat(16) }) });
  check(rm.status === 200 && rm.body.ok && rm.body.removed.id === top.id, 'a removal signed with the event key, nine minutes ago, with no Origin and no passphrase: the entry is taken off');
  check((await c.get('/lb/chaos')).body.entries.length === 1 && (await c.get('/lb/chaos')).body.entries[0].points === 300, 'and the board shows it gone');
  check((await c.post('/lb/remove', null, { origin: '', raw: await removal(c, { ...where, id: 999 }, { nonce: 'ab'.repeat(16) }) })).body.why === 'nonce', 'a nonce used before is refused');
  c.clock.t += 25 * HOUR;
  check((await lbRemove(c, { ...where, week: '2026-12-06', id: 999 }, { nonce: 'ab'.repeat(16) })).body.why === 'gone' && c.db.prepare('SELECT COUNT(*) AS c FROM lb_nonces').get().c === 1, 'nonces are kept one day, then forgotten');
  c.clock.t -= 25 * HOUR;
  check((await score(c, A, 'chaos', chaos(600))).why === 'removed' && (await c.get('/lb/chaos')).body.entries.length === 1, 'that browser\'s later scores are kept off the same board for that week');
  const daily = await score(c, A, 'daily', { day: '2026-12-08', medal: 'gold', seconds: 60, lives_lost: 0, finished: true }, { start: { day: '2026-12-08' } });
  check(daily.ok, 'but not off another board');
  const id = (await lbList(c, { board: 'daily', day: '2026-12-08' })).entries[0].id;
  check((await lbRemove(c, { board: 'daily', day: '2026-12-08', id })).body.ok && (await c.get('/lb/daily')).body.count === 0, 'a removal from the daily board');
  check((await c.post('/lb/remove', null, { origin: '', raw: 'not json' })).body.why === 'body' && (await c.post('/lb/remove', null, { origin: '', raw: '{"format": 1.0, "kind": "leaderboard-remove"}' })).body.why === 'kind', 'text that is not a removal is refused');
  c.clock.t = weekEndsAt('2026-12-06') + MIN;
  check((await score(c, A, 'chaos', chaos(100))).ok, 'and the next week the browser is on the board again');
}

// ---------------------------------------------------------------- deletion after 4 weeks / 30 days
{
  const c = makeChat();
  await score(c, A, 'chaos', chaos(100));
  await score(c, A, 'daily', { day: '2026-12-08', medal: 'gold', seconds: 60, lives_lost: 0, finished: true }, { start: { day: '2026-12-08' } });
  c.room.eventKeyHex = TEST_PUB;
  await lbRemove(c, { board: 'daily', day: '2026-12-08', id: (await lbList(c, { board: 'daily', day: '2026-12-08' })).entries[0].id });
  await score(c, B, 'daily', { day: '2026-12-08', medal: 'gold', seconds: 60, lives_lost: 0, finished: true }, { start: { day: '2026-12-08' } });
  const count = (board) => c.db.prepare('SELECT COUNT(*) AS c FROM lb_entries WHERE board = ?').get(board).c;
  const weekGone = weekEndsAt('2026-12-06') + 28 * DAY;
  const dayGone = easternMidnight('2026-12-09') + 30 * DAY;
  c.clock.t = dayGone - SEC; c.room.boards.prune(true);
  check(count('daily') === 1 && c.db.prepare('SELECT COUNT(*) AS c FROM lb_blocked').get().c === 1, 'a daily board is kept until thirty days after its day (with its removals)');
  c.clock.t = dayGone; c.room.boards.lastPrune = 0; await c.get('/lb/daily');
  check(count('daily') === 0 && c.db.prepare('SELECT COUNT(*) AS c FROM lb_blocked').get().c === 0, 'thirty days after the day, deleted, its removals too');
  c.clock.t = weekGone - SEC; await c.get('/lb/chaos'); c.room.boards.prune(true);
  check(count('chaos') === 1 && (await c.get('/lb/chaos?week=2026-12-06')).body.count === 1, 'a Chaos week is still kept just before four weeks after its end');
  c.clock.t = weekGone; c.room.boards.lastPrune = 0; await c.get('/lb/chaos');
  check(count('chaos') === 0, 'four weeks after the week ends, it is deleted from the database (on the next request, no timer)');
  check(c.db.prepare('SELECT COUNT(*) AS c FROM lb_tickets').get().c === 0 && c.db.prepare('SELECT COUNT(*) AS c FROM lb_pace').get().c === 0, 'old tickets and pace marks are deleted too');
  check(c.db.prepare('SELECT COUNT(*) AS c FROM lb_entries WHERE length(dh) != 32 AND dh != \'dev\'').get().c === 0, 'only the room\'s scramble of a browser is kept, never its identifier');
}

// ---------------------------------------------------------------- events: only a real, signed, live event
async function signedEvent(fields, seed = TEST_SEED) {
  const tree = pyParse(JSON.stringify({ format: 1, id: 'test-event-2026', enabled: true, protected: false, name: 'Test Event', description: '', start: '2026-12-08T00:00:00Z', end: '2026-12-10T00:00:00Z', ...fields, signature: '' }));
  const obj = pyPlain(tree);
  obj.signature = toHex(await sign(seed, eventMessage(tree)));
  return JSON.stringify(obj, null, 2) + '\n';
}
{
  const files = {};
  let fetches = 0;
  const fake = async (url) => {
    fetches += 1;
    if (!String(url).startsWith(EVENTS_RAW)) throw new Error('unexpected ' + url);
    const name = String(url).slice(EVENTS_RAW.length);
    if (files[name] === 'down') return new Response('', { status: 503 });
    return files[name] ? new Response(files[name], { status: 200 }) : new Response('404: Not Found', { status: 404 });
  };
  files['test-event-2026.json'] = await signedEvent({});
  files['stopped-2026.json'] = await signedEvent({ id: 'stopped-2026', enabled: false });
  files['later-2026.json'] = await signedEvent({ id: 'later-2026', start: '2026-12-20T00:00:00Z', end: '2026-12-21T00:00:00Z' });
  files['forged-2026.json'] = (await signedEvent({ id: 'forged-2026' })).replace('"Test Event"', '"Changed Event"');
  files['other-key-2026.json'] = await signedEvent({ id: 'other-key-2026' }, Uint8Array.from({ length: 32 }, () => 7));
  files['wrong-id-2026.json'] = await signedEvent({ id: 'something-else' });
  const c = makeChat({ fetch: fake, eventKeyHex: TEST_PUB });
  const ev = (event, points, seconds = 120, medal = 'gold') => ({ event, points, medal, seconds });
  const r = await score(c, A, 'event', ev('test-event-2026', 75), { start: { event: 'test-event-2026' } });
  check(r.ok && r.event === 'test-event-2026' && r.best.points === 75 && r.best.medal === 'gold', 'a score for a signed, live event is taken');
  const before = fetches;
  await score(c, B, 'event', ev('test-event-2026', 90, 100, null), { start: { event: 'test-event-2026' } });
  check(fetches === before, 'the event file is read from GitHub once and kept (ten minutes)');
  await score(c, C, 'event', ev('test-event-2026', 90, 50, 'bronze'), { start: { event: 'test-event-2026' }, opts: { ip: '198.51.100.8' } });
  const b = (await c.get(`/lb/event?event=test-event-2026&d=${A}`)).body;
  check(b.entries.map((e) => e.points).join() === '90,90,75' && b.entries[0].medal === null && b.entries[1].medal === 'bronze' && b.me.place === 3, 'an event board ranks by points, then the earlier; its best player is shown at once');
  c.clock.t += 11 * MIN;
  await c.post('/lb/start', { d: A, board: 'event', event: 'test-event-2026' });
  check(fetches === before + 1, 'after ten minutes it is read again');
  for (const [id, words] of [['missing-2026', 'missing'], ['forged-2026', 'changed after signing'], ['other-key-2026', 'signed with another key'], ['wrong-id-2026', 'holding another id'], ['stopped-2026', 'stopped'], ['later-2026', 'not begun']]) {
    check((await start(c, A, 'event', { event: id })).why === 'event', `start refused for an event ${words}`);
  }
  // A ticket for one event cannot score another; the end.
  const tk = (await start(c, A, 'event', { event: 'test-event-2026' })).ticket;
  check((await score(c, A, 'event', ev('stopped-2026', 10), { ticket: tk })).why === 'event', 'a ticket for one event cannot score another');
  const late = makeChat({ fetch: fake, eventKeyHex: TEST_PUB, start: Date.parse('2026-12-09T23:58:00Z') });
  const t1 = (await start(late, A, 'event', { event: 'test-event-2026' })).ticket;
  const t2 = (await start(late, B, 'event', { event: 'test-event-2026' })).ticket;
  late.clock.t = Date.parse('2026-12-10T00:09:00Z');
  check((await score(late, A, 'event', ev('test-event-2026', 30, 500), { ticket: t1, wait: false })).ok, 'a run finishing nine minutes after the event\'s end still counts');
  // (8.9.4) A run that began while the event was on counts whenever it ends (within its ticket's three
  // hours), as the game's own Event High Scores count it: it used to be refused from ten minutes after.
  late.clock.t = Date.parse('2026-12-10T00:41:00Z');
  check((await score(late, B, 'event', ev('test-event-2026', 30, 2500), { ticket: t2, wait: false })).ok, 'and so does one finishing forty-one minutes after it: it began while the event was on');
  check((await start(late, C, 'event', { event: 'test-event-2026' })).why === 'event', 'but no run can begin after the end');
  {
    // An event stopped while a run is on takes no score; one started again is known within two minutes;
    // a board's deletion follows the event's end as it is now.
    const mine = { ...files };
    const own = async (url) => { const name = String(url).slice(EVENTS_RAW.length); return mine[name] ? new Response(mine[name], { status: 200 }) : new Response('404: Not Found', { status: 404 }); };
    const s = makeChat({ fetch: own, eventKeyHex: TEST_PUB });
    const tkS = (await start(s, A, 'event', { event: 'test-event-2026' })).ticket;
    mine['test-event-2026.json'] = await signedEvent({ enabled: false });
    s.clock.t += 11 * MIN;
    const stopped = await score(s, A, 'event', ev('test-event-2026', 20, 300), { ticket: tkS, wait: false });
    check(stopped.why === 'event' && /stopped/.test(stopped.say), 'an event the developer stops while a run is on takes no score from it');
    // Started again (the same id, on once more): the stopped copy is believed for two minutes only.
    mine['test-event-2026.json'] = await signedEvent({});
    s.clock.t += 2 * MIN + SEC;
    check((await start(s, B, 'event', { event: 'test-event-2026' })).ok, 'an event started again is known two minutes later (not ten)');
    mine['ended-2026.json'] = await signedEvent({ id: 'ended-2026', start: '2026-12-01T00:00:00Z', end: '2026-12-08T00:00:00Z' });
    check((await start(s, B, 'event', { event: 'ended-2026' })).why === 'event', 'an event that has ended gives no ticket');
    mine['ended-2026.json'] = await signedEvent({ id: 'ended-2026', start: '2026-12-01T00:00:00Z', end: '2026-12-20T00:00:00Z' });
    s.clock.t += MIN;
    check((await start(s, B, 'event', { event: 'ended-2026' })).why === 'event', 'given a later end, it is still refused for the two minutes its old copy is believed');
    s.clock.t += MIN + SEC;
    check((await score(s, B, 'event', ev('ended-2026', 40, 60), { start: { event: 'ended-2026' } })).ok, 'and after them its runs are taken');
    // The board's deletion: thirty days after the event's end, as the end is now.
    const exp = () => s.db.prepare('SELECT DISTINCT expires FROM lb_entries WHERE board = \'event\' AND scope = \'ended-2026\'').all().map((r) => r.expires);
    check(exp().join() === String(Date.parse('2026-12-20T00:00:00Z') + 30 * DAY), 'its entries are to be deleted thirty days after its end');
    mine['ended-2026.json'] = await signedEvent({ id: 'ended-2026', start: '2026-12-01T00:00:00Z', end: '2026-12-27T00:00:00Z' });
    s.clock.t += 11 * MIN;
    check((await score(s, C, 'event', ev('ended-2026', 50, 60), { start: { event: 'ended-2026' }, opts: { ip: '198.51.100.9' } })).ok && exp().join() === String(Date.parse('2026-12-27T00:00:00Z') + 30 * DAY), 'an event given a later end: every entry on its board, old and new, is kept until thirty days after the new end');
    mine['ended-2026.json'] = await signedEvent({ id: 'ended-2026', start: '2026-12-01T00:00:00Z', end: '2026-12-09T00:00:00Z' });
    s.clock.t += 11 * MIN;
    await start(s, A, 'event', { event: 'ended-2026' });
    check(exp().join() === String(Date.parse('2026-12-09T00:00:00Z') + 30 * DAY), 'an event ended early: its board is deleted thirty days after the end it has now');
    // The developer's tools on an event's board, as the Windows Event Maker uses them: the list with
    // entry ids, and a removal signed with the event key, naming the event.
    const listed = await lbList(s, { board: 'event', event: 'ended-2026' });
    check(listed.ok && listed.event === 'ended-2026' && listed.entries.length === 2 && listed.entries[0].points === 50 && listed.entries.every((e) => Number.isInteger(e.id) && e.medal === 'gold'), 'GET /lb/list gives an event\'s board with entry ids');
    check((await lbRemove(s, { board: 'event', event: 'test-event-2026', id: listed.entries[0].id })).body.why === 'gone', 'an event removal naming another event removes nothing');
    const gone = await lbRemove(s, { board: 'event', event: 'ended-2026', id: listed.entries[0].id });
    check(gone.body.ok && (await s.get('/lb/event?event=ended-2026')).body.entries.map((e) => e.points).join() === '40', 'a signed removal takes an entry off an event\'s board');
    check((await score(s, C, 'event', ev('ended-2026', 90, 60), { start: { event: 'ended-2026' }, opts: { ip: '198.51.100.9' } })).why === 'removed'
      && (await score(s, C, 'event', ev('test-event-2026', 90, 60), { start: { event: 'test-event-2026' }, opts: { ip: '198.51.100.9' } })).ok, 'that browser\'s later runs are kept off that event\'s board, and not off another event\'s');
    check(s.db.prepare('SELECT expires FROM lb_blocked WHERE board = \'event\'').get().expires === Date.parse('2026-12-09T00:00:00Z') + 30 * DAY, 'the removal is kept as long as the board: thirty days after the event ends');
  }
  check((await score(c, A, 'event', ev('test-event-2026', LIMITS.EVENT_POINTS_BASE + LIMITS.EVENT_POINTS_PER_SECOND * 10 + 1, 10), { start: { event: 'test-event-2026' } })).why === 'implausible', 'an event score beyond the limits is refused');
  // Unreachable GitHub: what was known is used; nothing known, refused for now.
  files['test-event-2026.json'] = 'down';
  c.clock.t += 11 * MIN;
  check((await start(c, A, 'event', { event: 'test-event-2026' })).ok, 'GitHub down: an event already checked is still known');
  check((await start(c, A, 'event', { event: 'never-seen-2026' })).ok === false, 'an event never seen is refused');
  // Deleted thirty days after the event's end.
  const gone = Date.parse('2026-12-10T00:00:00Z') + 30 * DAY;
  c.clock.t = gone - SEC; c.room.boards.prune(true);
  check(c.db.prepare('SELECT COUNT(*) AS c FROM lb_entries WHERE board = \'event\'').get().c === 3, 'an event board is kept until thirty days after the event ends');
  c.clock.t = gone; c.room.boards.lastPrune = 0; await c.get('/lb/event?event=test-event-2026');
  check(c.db.prepare('SELECT COUNT(*) AS c FROM lb_entries WHERE board = \'event\'').get().c === 0, 'then deleted');
  // No network at all (the default in these tests): refused, never thrown.
  const n = makeChat();
  check((await start(n, A, 'event', { event: 'test-event-2026' })).why === 'event', 'with GitHub unreachable and nothing known, an event run gets no ticket');
}

// ---------------------------------------------------------------- 8.9.7: a day's board made void
{
  // 9 December 2026: the day's Hunt was changed during the day; its scores from before were made void.
  const day = '2026-12-09'; const at = DAILY_VOIDS[day];
  check(typeof at === 'number', '9 December has a moment from which its board starts afresh');
  const V = makeChat({ start: at - 2 * HOUR });
  const last = (medal, lives) => ({ day, medal, seconds: 90, lives_lost: lives, finished: false });
  check((await score(V, A, 'daily', last('gold', 0), { start: { day } })).ok === true, 'before the change, a score is taken');
  const early = (await start(V, B, 'daily', { day })).ticket;
  V.clock.t = at + MIN;
  V.room.boards.lastPrune = 0;
  let b = (await V.get(`/lb/daily?day=${day}&d=${A}`)).body;
  check(b.entries.length === 0 && !b.me, 'after the change, every score from before it is gone from the board');
  check((await score(V, B, 'daily', last('gold', 0), { ticket: early, wait: false })).why === 'void', 'a try begun before the change is refused');
  check((await score(V, C, 'daily', last('silver', 1), { start: { day } })).ok === true, 'a try begun after it is taken');
  V.room.boards.lastPrune = 0;
  b = (await V.get(`/lb/daily?day=${day}`)).body;
  check(b.entries.length === 1 && b.entries[0].medal === 'silver', 'and stays on the board');
  // Beasts brought down break ties on a Hunt day: more first, then fewer lives lost.
  const H = makeChat({ start: at + HOUR });
  const hunt = (medal, lives, downs) => ({ day, medal, seconds: 90, lives_lost: lives, finished: false, downs });
  await score(H, A, 'daily', hunt('silver', 1, 12), { start: { day } });
  await score(H, B, 'daily', hunt('silver', 1, 20), { start: { day } });
  await score(H, C, 'daily', hunt('silver', 0, 20), { start: { day }, opts: { ip: '198.51.100.8' } });
  b = (await H.get(`/lb/daily?day=${day}`)).body;
  check(b.entries.map((e) => `${e.downs}/${e.lives_lost}`).join() === '20/0,20/1,12/1', `a Hunt day ranks the same medal by more beasts, then fewer lives: ${b.entries.map((e) => `${e.downs}/${e.lives_lost}`).join()}`);
  check((await score(H, A, 'daily', hunt('silver', 1, 30), { start: { day } })).improved === true, 'more beasts with the same medal is better');
  check((await score(H, A, 'daily', hunt('silver', 1, 200), { start: { day } })).why === 'implausible', 'more beasts than seconds is impossible');
  check((await score(H, A, 'daily', { ...hunt('gold', 0, 5), finished: true, seconds: 60 }, { start: { day } })).why === 'result', 'a finished try has no beasts count');
}

// ---------------------------------------------------------------- 9.0.0: a week's Chaos board made void
{
  // The week of 6 December 2026: web 9.0.0 changed Chaos's world levels during the week; Russell chose to clear its board.
  Object.assign(WEEKLY_VOIDS, WEEK_VOIDS);
  const week = '2026-12-06'; const at = WEEKLY_VOIDS[week];
  check(typeof at === 'number' && weekOf(at) === week && weekOf(at - 1) === week, 'the week of 6 December has a moment, within it, from which its Chaos board starts afresh');
  const V = makeChat({ start: at - 3 * HOUR });
  check((await score(V, A, 'chaos', chaos(400))).ok === true, 'before the change, a Chaos score is taken');
  const early = (await start(V, B, 'chaos')).ticket;
  V.clock.t = at + MIN;
  V.room.boards.lastPrune = 0;
  let b = (await V.get(`/lb/chaos?d=${A}`)).body;
  check(b.week === week && b.entries.length === 0 && !b.me, 'after the change, every score from before it is gone from the week\'s board');
  check((await score(V, B, 'chaos', chaos(300, 30, 2), { ticket: early, wait: false })).why === 'void', 'a run begun before the change is refused');
  check((await score(V, C, 'chaos', chaos(200))).ok === true, 'a run begun after it is taken');
  V.room.boards.lastPrune = 0;
  b = (await V.get('/lb/chaos')).body;
  check(b.entries.length === 1 && b.entries[0].points === 200, 'and stays on the board');
  // Another week is untouched.
  const N = makeChat({ start: Date.parse('2026-12-14T15:00:00Z') });
  const old = (await start(N, A, 'chaos')).ticket;
  N.clock.t += 10 * MIN;
  check((await score(N, A, 'chaos', chaos(100, 300, 4), { ticket: old, wait: false })).ok === true, 'the next week is not void');
}

check(better('chaos', { points: 2, seconds: 9 }, { points: 1, seconds: 1 }) && !better('chaos', { points: 1, seconds: 5 }, { points: 1, seconds: 5 }), 'a tie is not better: the earlier entry keeps its place');

console.log(failures ? `${failures} FAILED (${passes} passed)` : `ALL PASSED (${passes})`);
process.exit(failures ? 1 : 0);
