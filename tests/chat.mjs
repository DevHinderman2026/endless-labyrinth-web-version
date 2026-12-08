// Web 8.7.0 (8 December 2026): the Chat page with the site's own chat, in a real browser engine.
// The chat's Cloudflare program (chat-worker/) answers the page here, run in node by
// tests/chat-harness.mjs: the same files Cloudflare runs. Nothing outside this computer is reached.
//   node --no-warnings --import ./tests/github-stub.mjs tests/chat.mjs http://localhost:8765

import { chromium } from 'playwright';
import { makeChat } from './chat-harness.mjs';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const KEY = 'correct horse battery staple';
const API = 'https://chat.test';

const chat = makeChat({ devKey: KEY, start: Date.now() - 3600e3 });
const asked = [];
const browser = await chromium.launch();
const errors = [];
async function newPage(ctx) {
  const page = await (ctx || browser).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.route(API + '/**', async (route) => {
    const rq = route.request();
    asked.push(`${rq.method()} ${new URL(rq.url()).pathname}`);
    if (page.__fail && page.__fail(`${rq.method()} ${new URL(rq.url()).pathname}`)) { await route.abort(); return; }      // (8.9.3) the chat out of reach
    if (rq.method() === 'POST') chat.clock.t += 6000;       // (the chat's own clock: every message a little later)
    const headers = { ...rq.headers(), 'CF-Connecting-IP': rq.headers()['x-test-ip'] || '203.0.113.5' };
    const r = await chat.fetch(new Request(rq.url(), { method: rq.method(), headers, body: rq.method() === 'POST' ? rq.postData() : undefined }));
    await route.fulfill({ status: r.status, headers: Object.fromEntries(r.headers), body: await r.text() });
  });
  return page;
}
const count = (what) => asked.filter((a) => a === what).length;

// ---------------------------------------------------------------- not switched on: nothing is asked
{
  const page = await newPage();
  await page.goto(base + '/chat.html?api=off');
  await page.waitForSelector('nav.site a');
  await page.waitForTimeout(400);
  check(await page.isDisabled('#chat-open') && /not switched on yet/.test(await page.textContent('#chat-status')), 'with no address set, the page says the chat is not switched on');
  check(await page.isHidden('#dev-section') && asked.length === 0, 'and it shows no developer sign-in and asks nothing of anyone');
  check((await page.locator('#ann-list h3').count()) === 0 && (await page.textContent('#ann-list')).trim() === 'There are no announcements yet.', '(8.9.3) no announcement is written into the page: it says there are none yet');
  await page.close();
}

// ---------------------------------------------------------------- a visitor
const ctxA = await browser.newContext();
const page = await newPage(ctxA);
await page.goto(`${base}/chat.html?api=${API}`);
await page.waitForSelector('nav.site a');
await page.waitForTimeout(500);
check(asked.join() === 'GET /news', `as the page opens, only the announcements are asked for: ${asked.join()}`);
check(await page.isHidden('#chat-area') && !(await page.isDisabled('#chat-open')), 'the chat itself waits for the button');
check((await page.textContent('#chat-open')) === 'I am 13 or older and I accept the rules: open the chat', 'the button says what pressing it confirms');
check((await page.locator('#rules + ol > li').count()) === 8, 'eight rules');
check(await page.evaluate(() => !localStorage.getItem('el-chat-id')), 'no identifier is made before the chat is opened');
check((await page.textContent('#ann-list')).trim() === 'There are no announcements yet.' && (await page.locator('#ann-list h3').count()) === 0, '(8.9.3, Russell) with none posted, the page says "There are no announcements yet.", with no heading and no date');

// Someone else has already said something; and something that looks like page code.
await chat.post('/say', { d: 'eeeeeeee-5555-4555-8555-eeeeeeeeeeee', text: 'Hello, is anyone here?' }, { ip: '198.51.100.7' });
chat.clock.t += 6000;
await chat.post('/say', { d: 'eeeeeeee-5555-4555-8555-eeeeeeeeeeee', text: '<img src=x onerror="window.__x=1"> <b>bold</b>' }, { ip: '198.51.100.7' });

await page.click('#chat-open');
await page.waitForFunction(() => !document.getElementById('chat-area').hidden && document.querySelectorAll('#chat-log .msg').length === 2);
const joined = await page.evaluate(() => ({
  focus: document.activeElement.id, you: document.getElementById('chat-you').textContent, status: document.getElementById('chat-status').textContent,
  result: document.getElementById('chat-result').textContent, role: document.getElementById('chat-log').getAttribute('role'),
  live: document.getElementById('chat-log').getAttribute('aria-live'), id: localStorage.getItem('el-chat-id'),
  first: document.querySelector('#chat-log .msg').textContent, imgs: document.querySelectorAll('#chat-log img, #chat-log b').length, x: window.__x,
}));
check(joined.focus === 'chat-heading', 'the focus lands on the heading The chat');
check(/^In this chat you are [A-Z][a-z]+ [A-Z][a-z]+ \d\d\./.test(joined.you), `the visitor is told their name: ${joined.you.slice(0, 44)}`);
check(/2 messages so far/.test(joined.result) && /open/.test(joined.status), 'and how many messages there are');
check(joined.role === 'log' && joined.live === 'off', 'the messages are a log, filled quietly');
check(/^[A-Z][a-z]+ [A-Z][a-z]+ \d\d, [^:]*\d:\d\d[^:]*: Hello, is anyone here\?$/.test(joined.first), `a message reads name, time, words: ${joined.first}`);
check(joined.imgs === 0 && joined.x === undefined, 'a message that looks like page code is shown as plain words');
check(/^[A-Za-z0-9-]{16,64}$/.test(joined.id), 'the browser\'s identifier is made now');
await page.waitForFunction(() => document.getElementById('chat-log').getAttribute('aria-live') === 'polite');
check(true, 'then the log reads new messages aloud');

// Every control has a name a screen reader says.
const names = await page.evaluate(() => {
  const out = [];
  for (const b of document.querySelectorAll('main button, main input, main textarea')) {
    if (b.closest('[hidden]')) continue;
    let name = b.getAttribute('aria-label') || '';
    if (!name && b.tagName === 'BUTTON') name = b.textContent.trim();
    if (!name && b.id) { const l = document.querySelector(`label[for="${b.id}"]`); if (l) name = l.textContent.trim(); }
    if (!name && b.closest('label')) name = b.closest('label').textContent.trim();
    out.push([b.tagName + '#' + b.id, name]);
  }
  return out;
});
check(names.length >= 6 && names.every(([, n]) => n.length > 0), `every button and field on the page has a name: ${names.filter(([, n]) => !n).map(([t]) => t).join() || 'all ' + names.length}`);
check(names.some(([t, n]) => t === 'INPUT#chat-text' && n === 'Your message') && names.some(([t, n]) => t === 'BUTTON#chat-send' && n === 'Send'), 'the message field is Your message, the button Send');

// Sending.
await page.fill('#chat-text', 'Hello from the test');
await page.keyboard.press('Enter');
await page.waitForFunction(() => document.querySelectorAll('#chat-log .msg').length === 3);
const sent = await page.evaluate(() => ({ value: document.getElementById('chat-text').value, focus: document.activeElement.id, last: document.querySelector('#chat-log .msg:last-child .what').textContent, who: document.querySelector('#chat-log .msg:last-child .who').textContent, you: document.getElementById('chat-you').textContent }));
check(sent.last === 'Hello from the test' && sent.you.includes(sent.who), 'Enter sends; the message appears under the visitor\'s own name');
check(sent.value === '' && sent.focus === 'chat-text', 'the field is emptied and keeps the focus');
// Refusals are said.
await page.fill('#chat-text', 'come to example.com');
await page.click('#chat-send');
await page.waitForFunction(() => /Links and web addresses/.test(document.getElementById('chat-result').textContent));
check((await page.getAttribute('#chat-result', 'role')) === 'status' && (await page.inputValue('#chat-text')) === 'come to example.com', 'a refusal is said in the status line, and the words are left to change');
await page.fill('#chat-text', 'what the hell');
await page.click('#chat-send');
await page.waitForFunction(() => /word that is not allowed/.test(document.getElementById('chat-result').textContent));
check((await page.locator('#chat-log .msg').count()) === 3, 'swearing is refused and nothing is added');
await page.fill('#chat-text', '');
await page.click('#chat-send');
check(/Type a message first/.test(await page.textContent('#chat-result')), 'an empty message is not sent');

// Someone else speaks: it arrives by itself.
chat.clock.t += 6000;
await chat.post('/say', { d: 'ffffffff-6666-4666-8666-ffffffffffff', text: 'I just beat level 20!' }, { ip: '198.51.100.8' });
await page.waitForFunction(() => /level 20/.test(document.getElementById('chat-log').textContent), null, { timeout: 12000 });
check(true, 'a message from someone else arrives within a few seconds');
await page.uncheck('#chat-aloud');
check((await page.getAttribute('#chat-log', 'aria-live')) === 'off', 'Read new messages aloud, unticked: the log is quiet');
await page.check('#chat-aloud');
check((await page.getAttribute('#chat-log', 'aria-live')) === 'polite', 'and ticked again, it reads them');

// ---------------------------------------------------------------- the developer, in another browser
const ctxD = await browser.newContext();
const dev = await newPage(ctxD);
await dev.goto(`${base}/chat.html?api=${API}`);
await dev.waitForSelector('nav.site a');
await dev.fill('#dev-key', 'not the passphrase');
await dev.click('#dev-form button');
await dev.waitForFunction(() => /not the developer passphrase/.test(document.getElementById('dev-status').textContent));
check(await dev.isHidden('#dev-tools'), 'a wrong passphrase signs nobody in');
await dev.fill('#dev-key', KEY);
await dev.click('#dev-form button');
await dev.waitForFunction(() => !document.getElementById('dev-tools').hidden);
check(await dev.isHidden('#dev-form') && (await dev.evaluate(() => document.activeElement.id)) === 'dev-tools-heading' && /Signed in as Russell Hinderman, the developer/.test(await dev.textContent('#dev-status')), 'the right one opens the developer tools');
check((await dev.inputValue('#dev-key')) === '', 'the passphrase field is emptied');
// An announcement, before even opening the chat.
await dev.fill('#dev-ann-head', 'Version 9');
await dev.fill('#dev-ann', 'Version 9 arrives on Friday.');
await dev.fill('#dev-ann-link', 'history.html');
await dev.fill('#dev-ann-link-words', 'What is new');
await dev.click('#dev-ann-submit');
await dev.waitForFunction(() => /Version 9 arrives on Friday/.test(document.getElementById('ann-list').textContent));
check((await dev.textContent('#ann-list h3')) === 'Version 9' && (await dev.getAttribute('#ann-list a', 'href')) === 'history.html' && (await dev.textContent('#ann-list a')) === 'What is new', 'the developer posts an announcement with a heading and a link');
check((await dev.locator('#ann-list button').count()) === 3 && (await dev.inputValue('#dev-ann')) === '', 'it shows at once, with Edit, Pin and Remove (one announcement cannot move)');
// (8.9.3, Russell: "the developer cannot find them in the tools") His tools list it too, with the same buttons.
check((await dev.locator('#dev-ann-posted li').count()) === 1 && (await dev.locator('#dev-ann-posted button').count()) === 3 && /^Version 9 Posted .*Version 9 arrives on Friday\./.test((await dev.textContent('#dev-ann-posted li')).trim()),
  'his tools list the announcement, with its Edit, Pin and Remove');
check(/^You have 1 announcement posted\./.test(await dev.textContent('#dev-ann-count')), `and say how many are posted: ${(await dev.textContent('#dev-ann-count')).slice(0, 40)}`);
const annLabels = await dev.locator('#ann-list button').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label')));
check(annLabels.every((l) => / announcement: Version 9$/.test(l) || /^Pin to the top announcement: Version 9$/.test(l)), `each button names the announcement: ${annLabels.join(' | ')}`);
// A second, a third; reorder, pin, edit, an end.
await dev.fill('#dev-ann', 'Tower Mode is harder now.');
await dev.click('#dev-ann-submit');
await dev.waitForFunction(() => document.querySelectorAll('#ann-list h3').length === 2);
await dev.fill('#dev-ann-head', 'Bad link');
await dev.fill('#dev-ann', 'x');
await dev.fill('#dev-ann-link', 'javascript:alert(1)');
await dev.click('#dev-ann-submit');
await dev.waitForFunction(() => /The link must be a page of this website/.test(document.getElementById('dev-status').textContent));
check((await dev.locator('#ann-list h3').count()) === 2, 'a link that is not a page or an https address is refused');
await dev.fill('#dev-ann-head', 'Short news'); await dev.fill('#dev-ann', 'Gone tomorrow.'); await dev.fill('#dev-ann-link', ''); await dev.selectOption('#dev-ann-ends', '1');
await dev.click('#dev-ann-submit');
await dev.waitForFunction(() => document.querySelectorAll('#ann-list h3').length === 3);
const order1 = await dev.locator('#ann-list h3').allTextContents();
check(order1[0] === 'Short news' && /until /.test(await dev.locator('.ann-when').first().textContent()), `the newest first, with its end said: ${order1.join(' | ')}`);
await dev.click('#ann-list button[aria-label="Move down announcement: Short news"]');
await dev.waitForFunction(() => document.querySelectorAll('#ann-list h3')[1].textContent === 'Short news');
await dev.click('#ann-list button[aria-label="Pin to the top announcement: Version 9"]');
await dev.waitForFunction(() => document.querySelectorAll('#ann-list h3')[0].textContent === 'Version 9');
check(/^Pinned, /.test(await dev.locator('.ann-when').first().textContent()), 'moved down, and Version 9 pinned to the top, said as pinned');
await dev.click('#ann-list button[aria-label="Edit announcement: Version 9"]');
check((await dev.inputValue('#dev-ann')) === 'Version 9 arrives on Friday.' && (await dev.textContent('#dev-ann-submit')) === 'Save the changes' && (await dev.evaluate(() => document.activeElement.id)) === 'dev-ann-form-heading' && (await dev.textContent('#dev-ann-form-heading')) === 'Change the announcement', 'Edit fills the form with it and goes there');
await dev.fill('#dev-ann', 'Version 9 arrives on Saturday instead.');
await dev.click('#dev-ann-submit');
await dev.waitForFunction(() => /Saturday instead/.test(document.getElementById('ann-list').textContent));
check((await dev.locator('#ann-list h3').first().textContent()) === 'Version 9' && /updated /.test(await dev.locator('.ann-when').first().textContent()) && (await dev.textContent('#dev-ann-submit')) === 'Post the announcement', 'the edit keeps its place, says it was updated, and the form is ready for a new one');
chat.clock.t += 2 * 86400e3;
await dev.reload(); await dev.waitForFunction(() => !document.getElementById('dev-tools').hidden && document.querySelectorAll('#ann-list h3').length === 2);
check(!/Short news/.test(await dev.textContent('#ann-list')), 'the one given a day is gone by itself after it');
await dev.click('#ann-list button[aria-label="Remove announcement: Tower Mode is harder now."]').catch(() => {});
await page.waitForFunction(() => /Version 9 arrives on Saturday instead/.test(document.getElementById('ann-list').textContent), null, { timeout: 12000 });
check((await page.locator('#ann-list button').count()) === 0, 'visitors see them within a few seconds, with no buttons');

await dev.click('#chat-open');
await dev.waitForFunction(() => document.querySelectorAll('#chat-log .msg').length === 4);
await dev.waitForFunction(() => document.activeElement.id === 'chat-heading');
// (8.9.3, Russell: an announcement "could disappear") In the chat the page looks for new messages every five
// seconds. The announcements used to be built afresh each time, taking the button a screen reader stood on
// away from under it. Now nothing of theirs is touched unless something has changed.
for (const box of ['ann-list', 'dev-ann-posted']) {
  await dev.evaluate((id) => { const b = document.querySelector(`#${id} button[data-act="remove"]`); b.focus(); window.__b = b; window.__h = document.querySelector('#ann-list h3'); window.__n = 0; }, box);
  const polls = asked.length;
  await dev.waitForTimeout(11500);
  const kept = await dev.evaluate(() => ({ same: window.__h === document.querySelector('#ann-list h3'), there: document.contains(window.__b), focus: document.activeElement === window.__b }));
  check(asked.length - polls >= 2 && kept.same && kept.there && kept.focus, `through ${asked.length - polls} looks for new messages, the announcements are left as they are and the focus stays on Remove (${box})`);
}
// When they do change, the focus goes with the announcement: pinned, its button is now Unpin; removed, the list's heading.
await dev.evaluate(() => document.querySelector('#dev-ann-posted button[data-act="pin"]').focus());
const pinWas = await dev.evaluate(() => document.activeElement.textContent);
await dev.keyboard.press('Enter');
await dev.waitForFunction((was) => document.activeElement.dataset && document.activeElement.dataset.act === 'pin' && document.activeElement.textContent !== was, pinWas);
check(await dev.evaluate(() => !!document.activeElement.closest('#dev-ann-posted')), `after ${pinWas}, the focus is on the same announcement's ${await dev.evaluate(() => document.activeElement.textContent)}`);
await dev.keyboard.press('Enter');
await dev.waitForFunction((was) => document.activeElement.textContent === was, pinWas);

check(/signed in as Russell Hinderman, the developer/.test(await dev.textContent('#chat-you')), 'in the chat, the developer is told he is signed in');
await dev.fill('#chat-text', 'Welcome, everyone.');
await dev.click('#chat-send');
await dev.waitForFunction(() => document.querySelectorAll('#chat-log .msg.dev').length === 1);
check((await dev.textContent('#chat-log .msg.dev .who')) === 'Russell Hinderman, the developer', 'his message is marked Russell Hinderman, the developer');
await page.waitForFunction(() => document.querySelectorAll('#chat-log .msg.dev').length === 1, null, { timeout: 12000 });
check((await page.textContent('#chat-log .msg.dev .who')) === 'Russell Hinderman, the developer' && (await page.locator('#chat-log button').count()) === 0, 'visitors see it marked so, and have no Remove or Mute buttons');
// A visitor cannot be the developer.
await page.evaluate(() => localStorage.setItem('el-chat-dev', 'a guess'));
const guest2 = await newPage(ctxA);
await guest2.goto(`${base}/chat.html?api=${API}`);
await guest2.waitForFunction(() => /no longer accepted/.test(document.getElementById('dev-status').textContent));
check(await guest2.isHidden('#dev-tools') && await guest2.evaluate(() => !localStorage.getItem('el-chat-dev')), 'a passphrase that is not his is thrown away');
await guest2.close();

// Remove and Mute.
const labels = await dev.locator('#chat-log .msg button').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label')));
check(labels.length === 9 && labels.every((l) => /^(Remove|Mute) /.test(l)), `for him every message has Remove, and every visitor's Mute, each named: ${labels.length}`);
await dev.locator('#chat-log .msg', { hasText: 'level 20' }).locator('button', { hasText: 'Remove' }).focus();
await dev.keyboard.press('Enter');
await dev.waitForFunction(() => !/level 20/.test(document.getElementById('chat-log').textContent));
await dev.waitForFunction(() => document.activeElement.id === 'chat-log');
check(true, '(8.9.3) the message removed, the focus stays in the log, not lost');
await page.waitForFunction(() => !/level 20/.test(document.getElementById('chat-log').textContent), null, { timeout: 12000 });
check(true, 'a message he removes disappears for him, and for visitors within seconds');
await dev.locator('#chat-log .msg', { hasText: 'Hello from the test' }).locator('button', { hasText: 'Mute' }).click();
await page.waitForFunction(() => !/Hello from the test/.test(document.getElementById('chat-log').textContent), null, { timeout: 12000 });
await page.fill('#chat-text', 'can I still post?');
await page.click('#chat-send');
await page.waitForFunction(() => /You cannot post in this chat/.test(document.getElementById('chat-result').textContent));
check(true, 'a person he mutes loses their messages and is told they cannot post');
await dev.click('#dev-unmute');
await dev.waitForFunction(() => /can post again/.test(document.getElementById('dev-status').textContent));
await page.click('#chat-send');
await page.waitForFunction(() => /can I still post\?/.test(document.getElementById('chat-log').textContent));
check(true, 'Unmute everyone lets them post again');

// Closing and opening.
await dev.fill('#dev-notice', 'Back in the morning.');
await dev.click('#dev-pause');
await page.waitForFunction(() => /^The chat is paused\. Back in the morning\. You can read, but not post\.$/.test(document.getElementById('chat-notice').textContent), null, { timeout: 12000 });
check(await page.isDisabled('#chat-text') && await page.isDisabled('#chat-send') && (await page.locator('#chat-log .msg').count()) > 0, 'paused: visitors are told why, can still read, and their message field is switched off');
check(!(await dev.isDisabled('#chat-text')) && /paused until you resume it\.$/.test(await dev.textContent('#dev-state')), 'the developer can still post, and is told it is paused until he resumes it');
await dev.click('#dev-resume');
await page.waitForFunction(() => !document.getElementById('chat-text').disabled, null, { timeout: 12000 });
check((await page.textContent('#chat-notice')) === '', 'resumed: visitors can post');
// Paused with the messages hidden, for fifteen minutes: hidden from visitors, not from him; then by itself it resumes.
await dev.fill('#dev-notice', '');
await dev.selectOption('#dev-pause-for', '15');
await dev.check('#dev-hide');
await dev.click('#dev-pause');
await page.waitForFunction(() => document.querySelectorAll('#chat-log .msg').length === 0 && /paused until .*The messages are hidden until it resumes\./.test(document.getElementById('chat-notice').textContent), null, { timeout: 12000 });
check(/hidden while the chat is paused/.test(await page.textContent('#chat-empty')), 'hidden: visitors see no messages, and are told why and until when');
await dev.waitForFunction(() => /for 15 minutes/.test(document.getElementById('dev-status').textContent));
await dev.waitForTimeout(6500);
check((await dev.locator('#chat-log .msg').count()) > 0 && /hidden from everyone but you/.test(await dev.textContent('#dev-state')), 'the developer still sees them');
chat.clock.t += 16 * 60e3;
await page.waitForFunction(() => document.querySelectorAll('#chat-log .msg').length > 0 && !document.getElementById('chat-text').disabled, null, { timeout: 15000 });
check((await page.textContent('#chat-notice')) === '', 'fifteen minutes later the chat resumes by itself, the messages back');
await dev.uncheck('#dev-hide');
await dev.selectOption('#dev-pause-for', '0');
// How long messages are kept.
check(/Messages are kept for 7 days\./.test(await page.textContent('#chat-keep')) && /kept for 7 days/.test(await dev.textContent('#dev-keep-state')), 'everyone is told how long messages are kept: 7 days at first');
await dev.selectOption('#dev-keep', '86400000');
await dev.click('#dev-keep-save');
await dev.waitForFunction(() => /now kept for 1 day/.test(document.getElementById('dev-status').textContent));
await page.waitForFunction(() => /Messages are kept for 1 day\./.test(document.getElementById('chat-keep').textContent), null, { timeout: 12000 });
check(true, 'he sets one day: everyone is told within seconds');
// Blocked words.
await dev.fill('#dev-word', 'Zebra');
await dev.click('#dev-word-add');
await dev.waitForFunction(() => /zebra/.test(document.getElementById('dev-words').textContent));
await page.fill('#chat-text', 'I saw a zebra');
await page.click('#chat-send');
await page.waitForFunction(() => /word that is not allowed/.test(document.getElementById('chat-result').textContent));
check(true, 'a word he blocks is refused from then on');

// His device stays signed in; signing out forgets the passphrase.
await dev.reload();
await dev.waitForFunction(() => !document.getElementById('dev-tools').hidden);
check((await dev.locator('#ann-list button').count()) >= 3, 'after a reload his device is still signed in');
await dev.click('#dev-out');
check(await dev.isHidden('#dev-tools') && await dev.evaluate(() => !localStorage.getItem('el-chat-dev')), 'Sign out: the tools go, and the device no longer holds the passphrase');

// ---------------------------------------------------------------- (8.9.3) announcements that seemed to vanish
// Russell, 8 December: an announcement "could disappear on browsers once they were posted, and then the
// developer cannot find them in the tools or delete them". The chat still had it. The page never asked
// for the announcements when the developer's own check failed as the page opened (the chat restarting,
// a moment without a connection, too many wrong passphrases from the address), and words written into
// the page, with a date, stood in their place.
{
  const ctxE = await browser.newContext();
  const d2 = await newPage(ctxE);
  await d2.goto(`${base}/chat.html?api=${API}`);
  await d2.fill('#dev-key', KEY); await d2.click('#dev-form button');
  await d2.waitForFunction(() => !document.getElementById('dev-tools').hidden && document.querySelectorAll('#dev-ann-posted li').length === 2);
  check((await d2.locator('#ann-list h3').count()) === 2, 'signing in shows the two announcements at once, in his tools and at the top');
  // His check cannot be reached as the page opens.
  d2.__fail = (w) => w === 'POST /dev';
  await d2.reload();
  await d2.waitForFunction(() => document.querySelectorAll('#ann-list h3').length === 2 && /could not be checked just now/.test(document.getElementById('dev-status').textContent));
  check((await d2.locator('#dev-ann-posted li').count()) === 2 && (await d2.locator('#ann-list button[data-act="remove"]').count()) === 2, 'his check out of reach as the page opens: the announcements still show, with their buttons, and he is told why the tools may not answer');
  d2.__fail = null;
  await d2.click('#dev-ann-reload');
  await d2.waitForFunction(() => /^Announcements loaded again: 2 are posted\.$/.test(document.getElementById('dev-status').textContent));
  check(true, 'Load the announcements again says how many are posted');
  // Too many wrong passphrases from his address (anyone on the same connection): locked out for ten minutes.
  for (let i = 0; i < 5; i++) await chat.post('/dev', { key: `wrong ${i}`, action: 'check' });
  await d2.reload();
  await d2.waitForFunction(() => document.querySelectorAll('#ann-list h3').length === 2 && /Too many wrong passphrases/.test(document.getElementById('dev-status').textContent));
  check((await d2.locator('#dev-ann-posted li').count()) === 2, 'locked out: the announcements still show, and the status line says why');
  chat.clock.t += 11 * 60e3;
  // Nothing of the chat can be reached: the page says so, never old words that look like an announcement.
  d2.__fail = () => true;
  await d2.reload();
  await d2.waitForFunction(() => /could not be loaded just now/.test(document.getElementById('ann-list').textContent));
  check((await d2.locator('#ann-list h3').count()) === 0 && (await d2.locator('#ann-again').count()) === 1 && (await d2.getAttribute('#ann-note', 'role')) === 'status', 'the chat out of reach: "The announcements could not be loaded", with a button to try again, and no heading or date');
  await d2.click('#ann-again');
  await d2.waitForFunction(() => /still could not be loaded/.test(document.getElementById('ann-note').textContent));
  check((await d2.evaluate(() => document.activeElement.id)) === 'ann-again', 'pressed while still out of reach, it says so and the button keeps the focus');
  // Back in reach: the page tries again by itself.
  d2.__fail = null;
  await d2.waitForFunction(() => document.querySelectorAll('#ann-list h3').length === 2, null, { timeout: 30000 });
  check(true, 'back in reach, the announcements arrive by themselves, with no reload');
  // A visitor who has not joined, coming back to a page left open: the announcements are read again.
  const v2 = await newPage(ctxA);
  await v2.goto(`${base}/chat.html?api=${API}`);
  await v2.waitForFunction(() => document.querySelectorAll('#ann-list h3').length === 2);
  await d2.reload(); await d2.waitForFunction(() => document.querySelectorAll('#dev-ann-posted li').length === 2);
  // Removing: from his tools; the focus goes to the list's heading; the last one gone, the page says there are none.
  await d2.evaluate(() => document.querySelector('#dev-ann-posted button[data-act="remove"]').focus());
  await d2.keyboard.press('Enter');
  await d2.waitForFunction(() => document.querySelectorAll('#dev-ann-posted li').length === 1 && document.activeElement.id === 'dev-ann-heading');
  await d2.evaluate(() => document.querySelector('#ann-list button[data-act="remove"]').focus());
  await d2.keyboard.press('Enter');
  await d2.waitForFunction(() => document.querySelectorAll('#dev-ann-posted li').length === 0 && document.activeElement.id === 'announcements');
  check((await d2.textContent('#ann-list')).trim() === 'There are no announcements yet.' && (await d2.textContent('#dev-ann-count')) === 'You have no announcements posted.' && (await d2.locator('#ann-list h3').count()) === 0,
    'removed from his tools and from the top, the focus going to each list\'s heading; with none left: "There are no announcements yet."');
  await v2.evaluate(() => { window.__old = Date.now; const t = Date.now() + 2 * 60e3; Date.now = () => t; document.dispatchEvent(new Event('visibilitychange')); });
  await v2.waitForFunction(() => document.getElementById('ann-list').textContent.trim() === 'There are no announcements yet.');
  check(true, 'a visitor returning to a page left open sees the announcements as they are now');
  await d2.click('#dev-out');
  await d2.close(); await v2.close();
}

// Leaving: nothing more is asked.
await page.click('#chat-leave');
check(await page.isHidden('#chat-area') && (await page.evaluate(() => document.activeElement.id)) === 'chat-open', 'Leave the chat closes it and returns to the button');
await dev.close();
const before = asked.length;
await page.waitForTimeout(7000);
check(asked.length === before, 'having left, the page asks the chat nothing more');
check(count('OPTIONS /say') === 0 && count('OPTIONS /hello') === 0 && count('OPTIONS /dev') === 0, 'no request needed a question beforehand (they count against the free plan)');

// At a phone's width everything fits.
await page.setViewportSize({ width: 390, height: 700 });
await page.click('#chat-open');
await page.waitForFunction(() => !document.getElementById('chat-area').hidden);
check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'on a phone nothing is wider than the screen');

check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors[0] : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
