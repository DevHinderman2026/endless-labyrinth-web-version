// Web 8.6.0 (8 December 2026): the Chat page (Russell's design).
// - A public chat provided by Minnit Chat, a ready-made service, for ages 13 and over; no private
//   messages, no accounts or usernames needed. The developer is the chat's Owner.
// - Nothing of Minnit's loads until a button is pressed: the frame is made then, with a name a screen
//   reader says, under a heading that takes the focus; Close the chat takes it away again.
// - A link opens the same chat in its own page.
// - Announcements from Russell Hinderman, the developer: plain words of the page itself.
// - In the site menu on every page; the home page lists it; never on the play page.
// (The chat itself is not reached here: every request to Minnit is answered by a stand-in.)
//   node --import ./tests/github-stub.mjs tests/web860.mjs http://localhost:8765

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const asked = [];
await page.route(/minnit\.chat/, (route) => { asked.push(route.request().url()); route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>stand-in</title><p>chat</p>' }); });

await page.goto(base + '/chat.html');
await page.waitForSelector('nav.site a');
check((await page.locator('header.site h1').textContent()) === 'Chat', 'the Chat page has its heading');
check((await page.locator('nav.site a[aria-current="page"]').textContent()) === 'Chat', 'the site menu marks Chat as this page');
const text = await page.locator('main').textContent();
check(/Announcements from Russell Hinderman, the developer/.test(await page.locator('#announcements').textContent()), 'the announcements section, named for the developer');
check((await page.locator('section[aria-labelledby="announcements"] h3').count()) >= 1, 'an announcement, under its date');
check(/Ages 13 and over/.test(text) && /parent's or guardian's permission/.test(text), 'the rules: ages 13 and over, under 18 with permission');
check(/There are no private messages/.test(text) && /no account and no username/.test(text) && /Owner rank/.test(text), 'the rules: public only, no username, the developer is the Owner');
check((await page.locator('#rules + ol > li').count()) === 8, 'eight rules, as a numbered list');
const hrefs = await page.locator('main a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
check(hrefs.includes('https://minnit.chat/terms') && hrefs.includes('https://minnit.chat/privacy') && hrefs.includes('terms.html#s24') && hrefs.includes('privacy.html#p8'), 'links to Minnit\'s terms and privacy policy, and to this site\'s sections');
check((await page.getAttribute('#chat-link', 'href')) === 'https://organizations.minnit.chat/709017278305487/Main', 'a link opens the chat in its own page');

// Nothing of Minnit's until the button.
await page.waitForTimeout(500);
check(asked.length === 0 && (await page.locator('iframe').count()) === 0, 'nothing is asked of Minnit as the page opens');
check(await page.locator('#chat-area').isHidden(), 'the chat area is hidden until asked for');
await page.click('#chat-open');
await page.waitForSelector('#chat-frame iframe');
const frame = await page.evaluate(() => { const f = document.querySelector('#chat-frame iframe'); return { src: f.src, title: f.title, focus: document.activeElement.id, open: document.getElementById('chat-open').disabled, status: document.getElementById('chat-status').textContent }; });
check(frame.src === 'https://organizations.minnit.chat/709017278305487/Main?embed&&nickname=', `the frame is Minnit's embed address: ${frame.src}`);
check(frame.title === 'Endless Labyrinth chat, provided by Minnit', 'the frame has a name a screen reader says');
check(frame.focus === 'chat-heading' && frame.open && /open below/.test(frame.status), 'the focus lands on the heading The chat, and the page says the chat is open');
await page.waitForTimeout(300);
check(asked.length >= 1, 'Minnit is asked only now');
await page.click('#chat-open', { force: true }).catch(() => {});
check((await page.locator('#chat-frame iframe').count()) === 1, 'never two frames');
await page.click('#chat-close');
const closed = await page.evaluate(() => ({ frames: document.querySelectorAll('iframe').length, hidden: document.getElementById('chat-area').hidden, focus: document.activeElement.id, open: document.getElementById('chat-open').disabled }));
check(closed.frames === 0 && closed.hidden && closed.focus === 'chat-open' && !closed.open, 'Close the chat takes the frame away and returns to the button');

// At a phone's width the frame fits the screen.
await page.setViewportSize({ width: 390, height: 700 });
await page.click('#chat-open');
const fit = await page.evaluate(() => { const r = document.querySelector('#chat-frame iframe').getBoundingClientRect(); return r.width <= window.innerWidth && r.width > 250 && r.height <= window.innerHeight; });
check(fit, 'on a phone the frame fits the screen');
await page.setViewportSize({ width: 1280, height: 720 });

// In the site menu everywhere, on the home page's list, and never on the play page.
for (const pg of ['index.html', 'about.html', 'daily.html', 'terms.html']) {
  await page.goto(base + '/' + pg);
  await page.waitForSelector('nav.site a');
  const nav = await page.locator('nav.site a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  check(nav.includes('chat.html') && nav.indexOf('chat.html') === nav.indexOf('daily.html') + 1, `${pg}: Chat is in the site menu, after Daily Challenge`);
}
await page.goto(base + '/index.html');
check((await page.locator('main a[href="chat.html"]').count()) >= 1, 'the home page lists the Chat page');
const before = asked.length;
await page.goto(base + '/play.html?desktop=1');
await page.waitForTimeout(800);
check((await page.locator('a[href="chat.html"], iframe').count()) === 0 && asked.length === before, 'the play page has no chat and asks nothing of Minnit');
await page.goto(base + '/history.html');
check((await page.locator('main h2').first().textContent()).startsWith('8.6.'), 'the Update History has the chat\'s version first');

check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors[0] : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
