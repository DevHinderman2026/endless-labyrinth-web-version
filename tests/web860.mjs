// Web 8.6.0 and 8.6.1 (8 December 2026): the Chat page.
// 8.6.0 put a ready-made chat service's widget on it. Russell tried it by ear the same night: five
// buttons at its top and its Send button had no names for a screen reader. 8.6.1 took it out at once:
// the page stays, with the developer's announcements, and contacts no chat service at all.
// (The chat built for the site itself, 8.7.0, has its own tests: tests/chat.mjs and tests/chat-worker.mjs.)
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
page.on('request', (r) => { if (/minnit/i.test(r.url())) asked.push(r.url()); });

await page.goto(base + '/chat.html');
await page.waitForSelector('nav.site a');
check((await page.locator('header.site h1').textContent()) === 'Chat', 'the Chat page has its heading');
check((await page.locator('nav.site a[aria-current="page"]').textContent()) === 'Chat', 'the site menu marks Chat as this page');
check(/Announcements from Russell Hinderman, the developer/.test(await page.locator('#announcements').textContent()), 'the announcements section, named for the developer');
// (8.9.3) No announcement is written into the page itself any more (it read as one nobody could remove):
// with the chat out of reach, as here, the page says so, with a button to try again.
await page.waitForFunction(() => /could not be loaded just now/.test(document.getElementById('ann-list').textContent), null, { timeout: 15000 });
check((await page.locator('section[aria-labelledby="announcements"] h3').count()) === 0 && (await page.locator('#ann-again').count()) === 1, 'with the chat out of reach: no made-up announcement, and a button to load them again');
const html = await page.content();
check(!/minnit/i.test(html) && (await page.locator('iframe').count()) === 0 && asked.length === 0, 'nothing of the withdrawn chat service is on the page, or asked for');

for (const pg of ['index.html', 'about.html', 'daily.html', 'terms.html']) {
  await page.goto(base + '/' + pg);
  await page.waitForSelector('nav.site a');
  const nav = await page.locator('nav.site a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  check(nav.includes('chat.html') && nav.indexOf('chat.html') === nav.indexOf('daily.html') + 1, `${pg}: Chat is in the site menu, after Daily Challenge`);
}
await page.goto(base + '/index.html');
check((await page.locator('main a[href="chat.html"]').count()) >= 1, 'the home page lists the Chat page');
for (const pg of ['terms.html', 'privacy.html']) {
  await page.goto(base + '/' + pg);
  check(!/minnit/i.test(await page.locator('main').textContent()), `${pg}: the withdrawn service is not named`);
}
await page.goto(base + '/play.html?desktop=1');
await page.waitForTimeout(500);
check((await page.locator('a[href="chat.html"], iframe').count()) === 0, 'the play page has no chat');

check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors[0] : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
