// Web 8.7.0 (8 December 2026): the chat's program on Cloudflare (chat-worker/), run here in node.
// No browser and no network: node --no-warnings tests/chat-worker.mjs
import { makeChat, POSTS, RELEASE_POSTS } from './chat-harness.mjs';
import { LIMITS, nameFor } from '../chat-worker/src/room.js';
import { checkMessage } from '../chat-worker/src/filter.js';

let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const KEY = 'correct horse battery staple';
const A = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
const B = 'bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb';
const SEC = 1000;

// ---------------------------------------------------------------- the filter
for (const t of ['hello everyone', 'I reached level 25 in Standard!', 'That class was a classic', 'I scored 455 points', 'as good as it gets', 'Tower floor 3 of 10 at 2:45', 'the cockpit in Driving', 'hello, shell game', 'Sussex']) check(checkMessage(t).ok, `allowed: ${t}`);
for (const [t, why] of [['', 'empty'], ['x'.repeat(301), 'long'], ['visit example.com', 'link'], ['see https://a.b', 'link'], ['mail me at a@b.co', 'personal'], ['call 330 555 1234', 'personal'],
  ['sh1t', 'word'], ['f u c k', 'word'], ['FUUUUCK', 'word'], ['you are an a55', 'word'], ['what the hell', 'word']]) check(checkMessage(t).why === why, `refused as ${why}: ${t.slice(0, 24)}`);
check(checkMessage('  hi   there ‮').text === 'hi there', 'spaces tidied, hidden marks taken out');
check(checkMessage('I saw a zebra', ['zebra']).why === 'word' && checkMessage('I saw a zebra').ok, 'a word the developer added is refused');

// ---------------------------------------------------------------- arriving, names
{
  const c = makeChat();
  const h1 = await c.post('/hello', { d: A }); const h2 = await c.post('/hello', { d: A }); const h3 = await c.post('/hello', { d: B });
  check(h1.status === 200 && /^[A-Z][a-z]+ [A-Z][a-z]+ \d\d$/.test(h1.body.name), `a visitor is given a friendly name: ${h1.body.name}`);
  check(h1.body.name === h2.body.name && h1.body.name !== h3.body.name, 'the same browser keeps its name; another has another');
  check((await c.post('/hello', { d: 'short' })).status === 400 && (await c.post('/hello', {})).status === 400, 'an identifier of the wrong shape is refused');
  check(h1.body.open === true && h1.body.notice === '', 'the chat is open');
  check(nameFor('0'.repeat(32)) === nameFor('0'.repeat(32)), 'a name is worked out, never chosen');

  // ---------------------------------------------------------------- saying and reading
  const s1 = await c.post('/say', { d: A, text: 'Hello from A' });
  check(s1.status === 200 && s1.body.message.name === h1.body.name && s1.body.message.dev === 0 && s1.body.message.id === 1, 'a message is kept under the visitor\'s name');
  c.clock.t += 5 * SEC;
  await c.post('/say', { d: B, text: 'Hello from B' }, { ip: '203.0.113.6' });
  const r0 = await c.get('/chat');
  check(r0.status === 200 && r0.body.messages.length === 2 && r0.body.messages[0].text === 'Hello from A' && r0.body.messages[1].text === 'Hello from B', 'reading gives the messages, oldest first');
  check(!('dh' in r0.body.messages[0]) && !('ih' in r0.body.messages[0]) && !JSON.stringify(r0.body).includes('203.0.113'), 'nothing of a device or an address is ever sent out');
  const r1 = await c.get('/chat?since=1');
  check(r1.body.messages.length === 1 && r1.body.messages[0].id === 2, 'reading since a message gives only the newer ones');
  check(c.db.prepare('SELECT COUNT(*) AS c FROM messages WHERE ih LIKE \'%203.0%\' OR ih LIKE \'%.%\' OR length(ih) != 32').get().c === 0, 'the database holds a scramble of the address, never the address');     // (8.9.3: it looked for "203", which a scramble of 32 hexadecimal characters holds by chance about once in seventy runs)

  // ---------------------------------------------------------------- pace
  const fast = await c.post('/say', { d: B, text: 'again at once' }, { ip: '203.0.113.6' });
  check(fast.status === 429 && fast.body.why === 'fast' && /too quickly/.test(fast.body.say), 'a second message at once is refused, with words to say');
  c.clock.t += 5 * SEC;
  check((await c.post('/say', { d: B, text: 'Hello from B' }, { ip: '203.0.113.6' })).body.why === 'same', 'the same words again within half a minute are refused');
  check((await c.post('/say', { d: B, text: 'go to example.com' }, { ip: '203.0.113.6' })).body.why === 'link', 'a link is refused');
  check((await c.post('/say', { d: B, text: 'what the hell' }, { ip: '203.0.113.6' })).body.why === 'word', 'swearing is refused');
  let sent = 0; let burst = null;
  for (let i = 0; i < 20; i++) { c.clock.t += 5 * SEC; const r = await c.post('/say', { d: B, text: `message ${i}` }, { ip: '203.0.113.6' }); if (r.status === 200) sent += 1; else { burst = r; break; } }
  check(sent === LIMITS.BURST - 1 && burst.status === 429, `no more than ${LIMITS.BURST} from one browser in five minutes (one was sent before): ${sent}`);
  c.clock.t += 6 * 60 * SEC;
  check((await c.post('/say', { d: B, text: 'after a rest' }, { ip: '203.0.113.6' })).status === 200, 'and after a rest it may post again');

  // ---------------------------------------------------------------- the developer
  const wrong = await c.post('/say', { d: A, text: 'I am the developer', key: 'guess' });
  check(wrong.status === 403 && wrong.body.why === 'key', 'a wrong passphrase posts nothing');
  const dev = await c.post('/say', { d: A, text: 'Welcome, everyone. See https://devhinderman2026.github.io', key: KEY });
  check(dev.status === 200 && dev.body.message.dev === 1 && dev.body.message.name === 'Russell Hinderman', 'with the passphrase, the message is the developer\'s, unfiltered');
  check((await c.get('/chat')).body.messages.filter((m) => m.dev).length === 1, 'and only that one is marked');
  check((await c.post('/dev', { key: KEY, action: 'check' })).body.ok === true && (await c.post('/dev', { key: 'no', action: 'check' })).status === 403, 'the passphrase can be checked');
  // Removing a message: every reader is told to read afresh.
  const before = (await c.get('/chat')).body;
  const target = before.messages.find((m) => m.text === 'Hello from A');
  const del = await c.post('/dev', { key: KEY, action: 'delete', id: target.id });
  const after = (await c.get('/chat')).body;
  check(del.status === 200 && !after.messages.some((m) => m.id === target.id) && after.rev === before.rev + 1, 'the developer removes a message, and the revision moves on');
  check((await c.post('/dev', { key: 'no', action: 'delete', id: 2 })).status === 403 && (await c.get('/chat')).body.messages.some((m) => m.id === 2), 'nobody else can');
  // Muting: the person's messages go, and they cannot post; others can.
  const bMsg = after.messages.find((m) => m.text === 'Hello from B');
  await c.post('/dev', { key: KEY, action: 'mute', id: bMsg.id });
  const muted = (await c.get('/chat')).body;
  check(!muted.messages.some((m) => /from B|message \d|after a rest/.test(m.text)) && muted.messages.some((m) => m.dev), 'muting removes everything that person said, and nothing of the developer\'s');
  c.clock.t += 10 * SEC;
  check((await c.post('/say', { d: B, text: 'still here?' }, { ip: '203.0.113.6' })).body.why === 'muted', 'the muted browser cannot post');
  check((await c.post('/say', { d: 'cccccccc-3333-4333-8333-cccccccccccc', text: 'new browser, same address' }, { ip: '203.0.113.6' })).body.why === 'muted', 'nor a new browser at the same address');
  check((await c.post('/say', { d: A, text: 'A is fine' })).status === 200, 'someone else can');
  check((await c.post('/dev', { key: KEY, action: 'mute', id: dev.body.message.id })).status === 400, 'the developer cannot mute the developer');
  c.clock.t += LIMITS.BAN_MS + 60 * SEC; c.room._prune(true);
  check((await c.post('/say', { d: B, text: 'thirty days later' }, { ip: '203.0.113.6' })).status === 200, 'a mute lapses after thirty days');

  // Closing and opening.
  await c.post('/dev', { key: KEY, action: 'close', notice: 'Back tomorrow morning.' });
  const closed = (await c.get('/chat')).body;
  check(closed.open === false && closed.notice === 'Back tomorrow morning.', 'the developer closes the chat, with a notice');
  c.clock.t += 10 * SEC;
  check((await c.post('/say', { d: A, text: 'anyone?' })).body.why === 'closed', 'closed: guests cannot post');
  check((await c.post('/say', { d: A, text: 'I can still speak', key: KEY })).status === 200, 'closed: the developer can');
  await c.post('/dev', { key: KEY, action: 'open' });
  check((await c.get('/chat')).body.open === true, 'and opens it again');

  // Announcements stay; blocked words.
  await c.post('/dev', { key: KEY, action: 'announce', text: 'Version 9 is out.' });
  await c.post('/dev', { key: KEY, action: 'announce', text: 'A new event starts Friday.' });
  let ann = (await c.get('/chat')).body.announcements;
  check(ann.length === 2 && ann[0].text === 'A new event starts Friday.', 'announcements, newest first');
  check((await c.post('/dev', { key: 'no', action: 'announce', text: 'fake' })).status === 403, 'only the developer announces');
  await c.post('/dev', { key: KEY, action: 'unannounce', id: ann[1].id });
  check((await c.get('/chat')).body.announcements.length === 1, 'an announcement can be removed');
  const w = await c.post('/dev', { key: KEY, action: 'word_add', word: 'Zebra' });
  c.clock.t += 10 * SEC;
  check(w.body.words.includes('zebra') && (await c.post('/say', { d: A, text: 'a zebra!' })).body.why === 'word', 'the developer adds a blocked word');
  await c.post('/dev', { key: KEY, action: 'word_remove', word: 'zebra' });
  check((await c.post('/say', { d: A, text: 'a zebra!' })).status === 200, 'and removes it');

  // Asleep and awake again: everything kept is still there.
  const beforeSleep = (await c.get('/chat')).body;
  c.wake();
  const awake = (await c.get('/chat')).body;
  check(JSON.stringify(awake) === JSON.stringify(beforeSleep) && (await c.post('/hello', { d: A })).body.name === h1.body.name, 'the room woken again has the same messages, announcements, state and names');

  // Seven days, and three hundred.
  c.clock.t += LIMITS.KEEP_MS + 60 * SEC;
  check((await c.get('/chat')).body.messages.length === 0 && (await c.get('/chat')).body.announcements.length === 1, 'after seven days the messages are gone; the announcement stays');
  c.room._prune(true);
  check(c.db.prepare('SELECT COUNT(*) AS c FROM messages').get().c === 0, 'and they are deleted from the database, scrambles and all');
  for (let i = 0; i < LIMITS.KEEP_MAX + 20; i++) { c.clock.t += SEC; await c.post('/say', { d: A, text: `note ${i}`, key: KEY }); }
  c.room._prune(true);
  check(c.db.prepare('SELECT COUNT(*) AS c FROM messages').get().c === LIMITS.KEEP_MAX, `never more than ${LIMITS.KEEP_MAX} messages kept`);
  const page = (await c.get('/chat')).body.messages;
  check(page.length === LIMITS.READ_MAX && page[page.length - 1].text === `note ${LIMITS.KEEP_MAX + 19}`, `a reader is sent the newest ${LIMITS.READ_MAX}`);
}

// ---------------------------------------------------------------- wrong passphrases are limited
{
  const c = makeChat();
  let last = null;
  for (let i = 0; i < LIMITS.KEY_TRIES + 1; i++) last = await c.post('/dev', { key: `guess ${i}`, action: 'check' });
  check(last.status === 429 && last.body.why === 'tries', 'after five wrong passphrases, no more tries from that address');
  check((await c.post('/dev', { key: KEY, action: 'check' })).status === 429, 'not even the right one, for ten minutes');
  check((await c.post('/dev', { key: KEY, action: 'check' }, { ip: '198.51.100.9' })).status === 200, 'another address is not held up');
  c.clock.t += LIMITS.KEY_TRIES_MS + SEC;
  check((await c.post('/dev', { key: KEY, action: 'check' })).status === 200, 'and then it works again');
}

// ---------------------------------------------------------------- no passphrase set: closed
{
  const c = makeChat({ devKey: '' });
  const r = (await c.get('/chat')).body;
  check(r.open === false && /not open yet/.test(r.notice), 'with no developer passphrase set in Cloudflare, the chat is closed');
  check((await c.post('/say', { d: A, text: 'hello' })).body.why === 'closed' && (await c.post('/dev', { key: '', action: 'check' })).status === 403, 'nobody can post, and an empty passphrase is nobody\'s');
  check((await c.post('/dev', { key: 'anything', action: 'check' })).body.why === 'unset' && /No developer passphrase is set in Cloudflare/.test((await c.post('/dev', { key: 'x', action: 'check' })).body.say), 'and a sign-in is told plainly that no passphrase is set');
}

// ---------------------------------------------------------------- a passphrase from the Secrets Store
{
  const c = makeChat({ devKey: '' });
  c.env.DEV_KEY = { get: async () => KEY };          // (a Secrets Store binding: get() gives it)
  check((await c.get('/chat')).body.open === true && (await c.post('/dev', { key: KEY, action: 'check' })).status === 200, 'a passphrase bound from the Secrets Store works too');
  check((await c.post('/dev', { key: 'wrong', action: 'check' })).body.why === 'key', 'and a wrong one is still wrong');
}

// ---------------------------------------------------------------- the Worker's own checks
{
  const c = makeChat();
  check((await c.post('/say', { d: A, text: 'from elsewhere' }, { origin: 'https://example.com' })).status === 403, 'a post from another website is refused');
  check((await c.post('/say', { d: A, text: 'no origin' }, { origin: '' })).status === 403, 'and one that does not say where it is from');
  check((await c.post('/say', { d: A, text: 'local test' }, { origin: 'http://localhost:8765' })).status === 200, 'a computer\'s own test pages may post');
  const g = await c.get('/chat');
  check(g.headers.get('Access-Control-Allow-Origin') === 'https://devhinderman2026.github.io' && g.headers.get('Cache-Control') === 'no-store', 'answers are for the website, and are not kept by browsers');
  check((await c.post('/say', null, { raw: 'not json' })).status === 400 && (await c.post('/say', null, { raw: '[1]' })).status === 400, 'a body that is not what is expected is refused');
  check((await c.post('/say', null, { raw: JSON.stringify({ d: A, text: 'x'.repeat(5000) }) })).status === 413, 'a body too big is refused');
  check((await c.get('/nowhere')).status === 404 && (await c.get('/')).body.ok === true, 'an unknown address is nothing; the front door says what this is');
  const o = await c.fetch(new Request('https://chat.test/say', { method: 'OPTIONS', headers: { Origin: 'https://devhinderman2026.github.io' } }));
  check(o.status === 204, 'a browser\'s question beforehand is answered');
  const d = await c.fetch(new Request('https://chat.test/chat', { method: 'DELETE' }));
  check(d.status === 405, 'other methods are refused');
}

// ---------------------------------------------------------------- (8.9.3) the room restarting
// For a moment whenever a new version of the program arrives on Cloudflare, the room cannot answer. A
// request that only reads is asked once more; one that writes is not (it may already have been done).
{
  const c = makeChat();
  await c.post('/dev', { key: KEY, action: 'announce', text: 'Still here.' });
  const real = c.env.ROOM.get;
  let throws = 0; let calls = 0;
  c.env.ROOM.get = (...a) => { const room = real(...a); return { handle: async (req) => { calls += 1; if (throws > 0) { throws -= 1; throw new Error('Durable Object reset because its code was updated.'); } return room.handle(req); } }; };
  throws = 1; calls = 0;
  const n = await c.get('/news');
  check(n.status === 200 && n.body.announcements.length === 1 && calls === 2, 'the room restarting once: a read is asked again and answered');
  throws = 2; calls = 0;
  const n2 = await c.get('/news');
  check(n2.status === 503 && n2.body.why === 'down' && calls === 2, 'restarting still: the page is told the chat cannot be reached (asked twice, no more)');
  throws = 1; calls = 0;
  const p = await c.post('/say', { d: A, text: 'hello' });
  check(p.status === 503 && calls === 1, 'a message is never sent twice: a write is not asked again');
  check((await c.get('/')).body.version === '10.0.22', 'the front door gives the version this program was last changed in');
}

// ------------------------------------------------------------------ (9.1.12) an announcement posted with a release
{
  const KEY = 'correct horse battery staple';
  const post = POSTS.find((p) => p.key === 'no-twists-2026-12-15');
  check(!!post && post.text.length <= LIMITS.ANN_TEXT_MAX && post.head.length <= LIMITS.ANN_HEAD_MAX && post.link === 'daily.html' && post.linkWords.length <= LIMITS.LINK_WORDS_MAX
    && /Twists have been removed from the Daily Challenge altogether/.test(post.text) && /15 December/.test(post.text),
    '(9.1.12) the announcement that the Daily Challenge has no twists is part of the program, within an announcement\'s limits');
  RELEASE_POSTS.push(...POSTS);
  try {
    const c = makeChat({ start: post.from - 3600e3 });        // an hour before its time
    check((await c.get('/news')).body.announcements.length === 0, 'before its time nothing is posted');
    c.clock.t = post.from + 60e3;
    let ann = (await c.get('/news')).body.announcements;
    check(ann.length === 1 && ann[0].head === post.head && ann[0].text === post.text && ann[0].link === 'daily.html' && ann[0].ends === post.ends && ann[0].t === c.clock.t,
      'from its time on, the first reader finds it posted, with its heading, its link and its end');
    await c.get('/news'); await c.get('/chat'); c.wake(); await c.get('/news');
    check((await c.get('/news')).body.announcements.length === 1, 'it is posted once, however often the chat is read or the room woken');
    // The developer's tools find it as any other, and one he removes stays removed.
    const ed = await c.post('/dev', { key: KEY, action: 'edit', id: ann[0].id, text: 'Changed by the developer.', head: 'Changed' });
    check(ed.status === 200 && ed.body.announcements[0].text === 'Changed by the developer.', 'the developer can change it with his tools');
    const rm = await c.post('/dev', { key: KEY, action: 'unannounce', id: ann[0].id });
    c.wake();
    check(rm.status === 200 && (await c.get('/news')).body.announcements.length === 0, 'and once he removes it, it is never posted again');
    // A room that first looks after its end never posts it; and it goes by itself at its end.
    const late = makeChat({ start: post.ends + 1000 });
    check((await late.get('/news')).body.announcements.length === 0, 'a room that first looks after its end does not post it');
    const c2 = makeChat({ start: post.from + 1000 });
    const had = (await c2.get('/news')).body.announcements.length;
    c2.clock.t = post.ends + 1000;
    check(had === 1 && (await c2.get('/news')).body.announcements.length === 0, 'it goes by itself at its end, a week on');
  } finally { RELEASE_POSTS.length = 0; }
}

console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
