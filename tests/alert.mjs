// The alerts on the home page, each a region named Alert (web 1.4.0; never a live alert since the evening of
// 6 November 2026), with no way to dismiss it, on the home page only, judged by the site's own internet time:
// the Windows version retired (web 9.1.26), for 30 days from 18 December 2026, whether or not GitHub answers;
// the ordinary alert for a Windows release newer than 4.0.0, the latest version, for 30 days after it, should
// there ever be one; and the high scores' and the Daily Challenge's, long over.
//   node tests/alert.mjs http://localhost:8765
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch();
const day = 86400 * 1000;
const FROM = Date.UTC(2026, 11, 18, 16, 0, 0);          // when the Windows version's retirement is first told
const AFTER = FROM + 60 * day;                          // a day long after its alert
const rel = (version, published) => ({ tag_name: 'v' + version, published_at: new Date(published).toISOString(), html_url: `https://github.com/DevHinderman2026/Endless-Labyrinth/releases/tag/v${version}` });

// A page opened at the site's time `at` (the Date header of packs/manifest.json; null: no time to be had),
// with `release` as GitHub's latest ('down': GitHub cannot be reached; 'hangs': it never answers).
async function open(path, release, at, { init } = {}) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  if (init) await page.addInitScript(init);
  await page.route('https://api.github.com/**', (route) => {
    if (release === 'hangs') return undefined;
    if (release === 'down') return route.abort();
    return route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: JSON.stringify(release || []) });
  });
  await page.route('**/packs/manifest.json', (route) => (at === null ? route.abort()
    : route.fulfill({ status: 200, headers: { Date: new Date(at).toUTCString() }, contentType: 'application/json', body: '{}' })));
  await page.goto(base + path, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  const alerts = await page.evaluate(() => [...document.querySelectorAll('.site-alert')].map((a) => ({
    id: a.id, tag: a.tagName, role: a.getAttribute('role'), label: a.getAttribute('aria-label'), live: a.getAttribute('aria-live'),
    text: ((e) => { const c = e.cloneNode(true); c.querySelectorAll('.sr-hint').forEach((x) => x.remove()); return c.textContent; })(a).trim(), first: document.body.firstElementChild === a, strong: a.querySelector('strong') ? a.querySelector('strong').textContent : null,
    link: a.querySelector('a') ? a.querySelector('a').getAttribute('href') : null, buttons: a.querySelectorAll('button').length,
  })));
  const live = await page.evaluate(() => document.querySelectorAll('[role="alert"], body > [aria-live], .site-alert [aria-live]').length);
  await page.close();
  return { alerts, live, errors };
}
const only = (r, id) => r.alerts.length === 1 && r.alerts[0].id === id;
const none = (r) => r.alerts.length === 0;

// ------------------------------------------------------------------ the Windows version retired (web 9.1.26)
const WORDS = 'The Windows version of Endless Labyrinth is retired for now. Version 4.0.0 is the latest version, and an update may come in the future. You can keep playing it, and it can still be downloaded, but new events may need the website. The website has every mode and all new updates, and it plays on Windows computers in your browser, with nothing to install.';
const w400 = rel('4.0.0', Date.UTC(2026, 11, 3, 16, 0, 0));
{
  const r = await open('/index.html', w400, FROM + 60000);
  const a = r.alerts[0];
  check(only(r, 'windows-retired-alert'), `from 18 December 2026, 16:00 UTC, the home page has one alert, the Windows version retired: ${r.alerts.map((x) => x.id)}`);
  check(a && a.text === WORDS, `its words, exactly as approved: ${a && a.text}`);
  check(a && a.role === 'region' && a.label === 'Alert' && a.tag === 'SECTION' && a.first, `it is a region named Alert, the first thing on the page: ${a && [a.tag, a.role, a.label, a.first]}`);
  check(a && !a.live && r.live === 0, 'it is not a live alert, and the page has no live region to speak through, so it never interrupts the screen reader');
  check(a && a.strong === 'The Windows version of Endless Labyrinth is retired for now.' && a.link === null && a.buttons === 0, 'its first sentence is strong, with no link and nothing to dismiss it with');
  check(r.errors.length === 0, `no page errors: ${r.errors}`);
}
for (const [release, label] of [['down', 'GitHub out of reach'], ['hangs', 'GitHub never answering'], [null, 'no release from GitHub'], [rel('3.0.1', Date.UTC(2026, 10, 12)), 'GitHub on an older release, 3.0.1'], [rel('4.0.0', FROM - day), '4.0.0 published only the day before']]) {
  const r = await open('/index.html', release, FROM + 5 * day);
  check(only(r, 'windows-retired-alert') && r.alerts[0].text === WORDS && r.errors.length === 0, `${label}: the same alert, and no other: ${r.alerts.map((x) => x.id)} ${r.errors}`);
}
{
  const early = await open('/index.html', w400, FROM - 60000);
  const last = await open('/index.html', w400, FROM + 30 * day - 60000);
  const over = await open('/index.html', w400, FROM + 30 * day + 60000);
  check(none(early), 'a minute before it begins there is no Windows alert at all (4.0.0\'s own alert never shows again)');
  check(only(last, 'windows-retired-alert') && none(over), 'it is there to the last minute of its thirty days, and gone by itself after them');
  check(none(await open('/index.html', w400, null)), 'the internet time out of reach: no alert');
  const clock = await open('/index.html', w400, FROM + day, { init: () => { const real = Date.now; Date.now = () => real() + 400 * 86400 * 1000; } });
  check(only(clock, 'windows-retired-alert'), 'a device clock a year ahead does not hide it (internet time decides)');
}
for (const path of ['/about.html', '/play.html', '/help.html', '/events.html', '/history.html']) {
  check(none(await open(path, w400, FROM + day)), `${path}: no alert, the home page only`);
}

// ------------------------------------------------------------------ a Windows release, should there ever be one after 4.0.0
for (const [release, label] of [[rel('4.0.0', AFTER - 2 * day), '4.0.0'], [rel('3.0.1', AFTER - 2 * day), '3.0.1']]) {
  check(none(await open('/index.html', release, AFTER)), `a release no newer than 4.0.0 (${label}) never shows an alert, however fresh`);
}
{
  const fresh = rel('9.0.0', AFTER - 2 * day);
  const r = await open('/index.html', fresh, AFTER);
  const a = r.alerts[0];
  check(only(r, 'windows-update-alert') && a.first && a.role === 'region' && a.label === 'Alert' && a.tag === 'SECTION' && !a.live && r.live === 0, 'a newer release two days old shows its alert: a region named Alert, first on the page, never interrupting');
  check(a && a.text === 'Update available for Windows: Endless Labyrinth 9.0.0 includes important bug fixes and stability improvements that make gameplay considerably easier. For the best experience, we strongly recommend downloading the update. Download Endless Labyrinth 9.0.0 for Windows.', `its wording, with the version number: ${a && a.text}`);
  check(a && a.link === fresh.html_url && a.buttons === 0, 'it links to the release and cannot be dismissed');
  check(r.errors.length === 0, `no page errors: ${r.errors}`);
  check(only(await open('/index.html', rel('9.0.0', AFTER - 29 * day), AFTER), 'windows-update-alert'), 'a newer release 29 days old still shows it');
  check(none(await open('/index.html', rel('9.0.0', AFTER - 31 * day), AFTER)), 'a newer release 31 days old does not');
  check(none(await open('/about.html', fresh, AFTER)), 'on the home page only');
  check(only(await open('/index.html', rel('9.0.0', FROM + day), FROM + 2 * day), 'windows-update-alert'), 'a newer release inside the thirty days takes the place of the words that Windows is retired');
}

// ------------------------------------------------------------------ the high scores reset alert (web 6.3.5)
{
  const RESET = Date.UTC(2026, 10, 21, 19, 0, 0);
  // (A release fresh at the time of the reset: dated from the run's own day, it would
  // lie in the future of the page's clock once the test is a few days old.)
  const freshThen = rel('9.0.0', RESET - 1 * day);
  const at = async (ms) => {
    const page = await browser.newPage();
    await page.route('https://api.github.com/**', (route) => route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: JSON.stringify(freshThen) }));
    await page.route('**/packs/manifest.json', async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, headers: { ...res.headers(), date: new Date(ms).toUTCString() } });
    });
    await page.goto(base + '/index.html');
    await page.waitForTimeout(1200);
    const r = await page.evaluate(() => {
      const kids = [...document.body.children];
      const s = document.getElementById('scores-reset-alert');
      return { shown: !!s, first: kids[0] === s, windowsNext: !!s && !!s.nextElementSibling && /windows/.test(s.nextElementSibling.id),
        role: s && s.getAttribute('role'), label: s && s.getAttribute('aria-label'), text: s ? s.textContent : '' };
    });
    await page.close();
    return r;
  };
  const during = await at(RESET + 2 * 3600 * 1000);
  check(during.shown && during.first && during.windowsNext && during.role === 'region' && during.label === 'Alert' && /set back to zero/.test(during.text) && /Event High Scores/.test(during.text),
    'two hours after the reset, the high scores alert is the first region on the home page, named Alert, with the Windows alert right below it: ' + JSON.stringify(during));
  const after = await at(RESET + 6 * 3600 * 1000 + 60000);
  const before = await at(RESET - 60000);
  check(!after.shown && !before.shown, 'it is gone six hours after the reset, and was not there before it');
}

// ------------------------------------------------------------------ the Daily Challenge's twists removed (web 9.1.12)
{
  const FROM = Date.UTC(2026, 11, 15, 13, 6, 0); const UNTIL = Date.UTC(2026, 11, 17, 5, 0, 0);
  const freshThen = rel('9.0.0', FROM - 1 * day);
  const at = async (ms) => {
    const page = await browser.newPage();
    await page.route('https://api.github.com/**', (route) => route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: JSON.stringify(freshThen) }));
    await page.route('**/packs/manifest.json', async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, headers: { ...res.headers(), date: new Date(ms).toUTCString() } });
    });
    await page.goto(base + '/index.html');
    await page.waitForTimeout(1200);
    const r = await page.evaluate(() => {
      const kids = [...document.body.children];
      const s = document.getElementById('daily-twists-alert');
      const link = s && s.querySelector('a');
      return { shown: !!s, first: kids[0] === s, windowsNext: !!s && !!s.nextElementSibling && /windows/.test(s.nextElementSibling.id),
        role: s && s.getAttribute('role'), label: s && s.getAttribute('aria-label'), text: s ? s.textContent : '', link: link ? [link.getAttribute('href'), link.textContent] : null, live: s && s.getAttribute('aria-live') };
    });
    await page.close();
    return r;
  };
  const during = await at(FROM + 2 * 3600 * 1000);
  check(during.shown && during.first && during.windowsNext && during.role === 'region' && during.label === 'Alert' && !during.live
    && /^Daily Challenge: twists have been removed from the Daily Challenge altogether\./.test(during.text) && /No Report/.test(during.text) && /every try, medal and leaderboard score of that day/.test(during.text)
    && during.link && during.link[0] === 'daily.html' && during.link[1] === 'The Daily Challenge page',
    '(9.1.12) after the Daily Challenge\'s twists were removed, the home page says so in the first region on the page, named Alert, with a link to the Daily Challenge page and the Windows alert right below it: ' + JSON.stringify(during));
  const nextDay = await at(Date.UTC(2026, 11, 16, 20, 0, 0));
  const after = await at(UNTIL + 60000);
  const before = await at(FROM - 60000);
  check(nextDay.shown && !after.shown && !before.shown, 'it is still there the next day, gone at midnight Eastern at the end of 16 December, and was not there before the change');
}

await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
