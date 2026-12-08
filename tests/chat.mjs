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
  check((await page.locator('#ann-list h3').count()) === 1, 'the page\'s own announcement shows');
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
await dev.fill('#dev-ann', 'Version 9 arrives on Friday.');
await dev.click('#dev-ann-form button');
await dev.waitForFunction(() => /Version 9 arrives on Friday/.test(document.getElementById('ann-list').textContent));
check((await dev.locator('#ann-list button').count()) === 1 && (await dev.inputValue('#dev-ann')) === '', 'the developer posts an announcement; it shows at once, with its Remove button');
await page.waitForFunction(() => /Version 9 arrives on Friday/.test(document.getElementById('ann-list').textContent), null, { timeout: 12000 });
check((await page.locator('#ann-list button').count()) === 0, 'visitors see it within a few seconds, with no button');

await dev.click('#chat-open');
await dev.waitForFunction(() => document.querySelectorAll('#chat-log .msg').length === 4);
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
await dev.locator('#chat-log .msg', { hasText: 'level 20' }).locator('button', { hasText: 'Remove' }).click();
await dev.waitForFunction(() => !/level 20/.test(document.getElementById('chat-log').textContent));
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
await dev.click('#dev-close');
await page.waitForFunction(() => /Back in the morning\. You can read, but not post\./.test(document.getElementById('chat-notice').textContent), null, { timeout: 12000 });
check(await page.isDisabled('#chat-text') && await page.isDisabled('#chat-send'), 'closed: visitors are told why, and their message field is switched off');
check(!(await dev.isDisabled('#chat-text')) && /closed to everyone but you/.test(await dev.textContent('#dev-state')), 'the developer can still post');
await dev.click('#dev-reopen');
await page.waitForFunction(() => !document.getElementById('chat-text').disabled, null, { timeout: 12000 });
check((await page.textContent('#chat-notice')) === '', 'opened again: visitors can post');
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
check((await dev.locator('#ann-list button').count()) === 1, 'after a reload his device is still signed in');
await dev.click('#dev-out');
check(await dev.isHidden('#dev-tools') && await dev.evaluate(() => !localStorage.getItem('el-chat-dev')), 'Sign out: the tools go, and the device no longer holds the passphrase');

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
