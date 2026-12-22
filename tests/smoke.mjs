// End-to-end checks in a real browser engine (Chromium, through Playwright).
// Run: serve the site folder (python3 -m http.server 8765), then
//   node tests/smoke.mjs http://localhost:8765
// It loads the sound packs, plays both modes by script, and drives the touch
// gestures with synthetic touches. It cannot hear: how things sound is for a person.

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
// Web 5.0.0: the walking modes turn with you. These bots still think in the
// world's own directions, so `go` takes one step north, east, south or west
// whichever way the player faces, and leaves them facing north, where the old
// rules of thumb (an enemy due north or south is in the line of fire) still hold.
// Turning itself is tested in tests/turning5.mjs.
await page.addInitScript(() => {
  window.go = (d) => {
    const g = window.__el.game;
    const way = { up: 0, right: Math.PI / 2, down: Math.PI, left: 3 * Math.PI / 2 }[d];
    if (way === undefined || !g._turnsNow()) { g.input(d); return; }
    g._turnStop(); g._face(way, true); g.input('up');
    if (g._turnsNow()) g._face(0, true);
  };
  // Turn to face an enemy, fire, and face north again: how a shot is aimed now.
  window.shootAt = (o) => {
    const g = window.__el.game;
    if (!g._turnsNow()) { g.input('space'); return; }
    g._turnStop(); g._face(Math.atan2(o.x - g.playerPos[0], -(o.y - g.playerPos[1])), true);
    g.input('space');
    if (g._turnsNow()) g._face(0, true);
  };
});
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

// Home page and the contact address.
await page.goto(base + '/index.html');
const contact = await page.locator('footer a[href^="mailto:russell"]').getAttribute('href');
check(contact === 'mailto:russellhinderman425@gmail.com', 'contact link is written in by script');
check(!(await page.locator('#computer-note').isVisible()), 'a Linux computer is not sent to the Windows version');
{
  const wctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36' });
  const wpage = await wctx.newPage();
  await wpage.goto(base + '/index.html');
  check(await wpage.locator('#computer-note').isVisible() && /World Survival Mode/.test(await wpage.textContent('#computer-note')), 'a Windows computer is told it plays World Survival Mode here and the rest in the Windows version');
  await wctx.close();
}
// Web 1.1.0: every page's site links and footer are built by script from one
// list, and every link they carry leads to a page that exists (an http.server
// answers 404 for a missing one).
const SITE_PAGES = ['index.html', 'about.html', 'credits.html', 'history.html', 'history-full.html', 'story.html', 'events.html', 'stats.html', 'backups.html', 'accessibility.html', 'terms.html', 'privacy.html', 'accessibility-statement.html', 'help.html'];
for (const pg of SITE_PAGES) {
  await page.goto(base + '/' + pg);
  check(await page.locator('nav.site a[href="history.html"]').count() === 1, `${pg} links to the Update History`);
  check(await page.locator('nav.site a[href="story.html"]').count() === 1, `${pg} links to the Story of the Game`);
  check(await page.locator('nav.site a[href="play.html"]').count() === 1, `${pg} links to Play`);
  check(await page.locator('footer.site a[href^="mailto:russell"]').count() === 1, `${pg} has the contact address in its footer`);
  // Web 1.1.1: the footer has no heading over its links; its headings are Contact and Share this site.
  const footHeads = await page.locator('footer.site h2').allTextContents();
  check(footHeads.join('|') === 'Contact|Share this site', `${pg}: the footer's headings are Contact and Share this site only: ${footHeads.join(', ')}`);
  if (pg === 'history-full.html') continue;     // (9.1.39: reached from the Update History, not from the site links)
  const current = await page.locator('nav.site a[aria-current="page"], footer.site nav a[aria-current="page"]').first().getAttribute('href');
  check(current === pg, `${pg} marks itself as the current page: ${current}`);
}
{
  // Every link the site's own menus carry leads somewhere.
  await page.goto(base + '/index.html');
  const hrefs = await page.locator('nav.site a, footer.site nav a').evaluateAll((as) => as.map((a) => a.getAttribute('href')).filter((h) => !/^(https?:|mailto:)/.test(h)));
  const dead = [];
  for (const h of new Set(hrefs)) {
    const r = await page.request.get(base + '/' + h);
    if (r.status() !== 200) dead.push(h + ' ' + r.status());
  }
  check(hrefs.length >= 6 && dead.length === 0, `every site link leads to a page (${hrefs.length} links) ${dead}`);
}
{
  // The site links fold behind a "Site links menu" button on a narrow screen,
  // and show in full on a wide one, by width alone.
  const narrow = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const np = await narrow.newPage();
  await np.goto(base + '/about.html');
  const button = np.locator('nav.site button.menu-toggle');
  check(await button.isVisible() && (await button.textContent()) === 'Site links menu', 'a narrow screen shows the Site links menu button');
  // Web 1.1.1: its name, as a screen reader reads it, is exactly that (no arrow symbol from the style sheet).
  check(await np.getByRole('button', { name: 'Site links menu', exact: true }).count() === 1, 'the button is read as exactly "Site links menu"');
  const generated = await button.evaluate((b) => [getComputedStyle(b, '::before').content, getComputedStyle(b, '::after').content]);
  check(generated.every((c) => c === 'none' || c === 'normal'), `no symbol is added to the button by the style sheet: ${generated}`);
  check((await button.getAttribute('aria-expanded')) === 'false' && !(await np.locator('nav.site a[href="story.html"]').isVisible()), 'the links start folded away');
  await button.click();
  check((await button.getAttribute('aria-expanded')) === 'true' && (await np.locator('nav.site a[href="story.html"]').isVisible()), 'tapping the button expands the links');
  await button.click();
  check((await button.getAttribute('aria-expanded')) === 'false' && !(await np.locator('nav.site a[href="story.html"]').isVisible()), 'tapping it again folds them');
  await np.setViewportSize({ width: 1024, height: 768 });
  check(!(await button.isVisible()) && (await np.locator('nav.site a[href="story.html"]').isVisible()), 'a wide screen shows every link and no button');
  await narrow.close();
}
await page.goto(base + '/credits.html');
{
  const n = await page.locator('ul.credits li').count();
  const heads = await page.locator('main h3').allTextContents();
  const links = await page.locator('ul.contents-list a').evaluateAll((as) => as.map((a) => a.getAttribute('href').slice(1)));
  const missing = [];
  for (const id of links) if (!(await page.locator('#' + id).count())) missing.push(id);
  check(n === 438, `the Credits page lists all 438 recordings (10.0.0: The Monastery's six; 9.1.28: the roller coaster; 9.1.2: the flying bell's laugh and thump, and two spare laughs; 8.9.1: the ceremony's pen and applause; 8.3.0: thirteen for The Cursed Park and the token machine; 8.2.0: Volcanic Caves and Toy Memory, as the check below; 6.2.0: six for The Abyss; 6.3.0: three grass steps; 6.3.3: the new glass; 7.0.0: eight for the Water Park; 7.1.0: four for its duck stand; 7.2.0: six for The Museum and eight tried for it; 8.0.0: six for The Edge; 8.0.1: its gravel steps and glass cup; 8.1.0: a thunderclap, a scream and a wind; 8.1.1: the landing): ${n}`);
  check(heads.includes('Standard mode') && heads.includes('Events') && heads.includes('Downloaded but not used'), `the Credits page has its headings: ${heads.join(', ')}`);
  check(links.length === 35 && missing.length === 0, `every link in the credits contents has its heading ${missing}`);   // (8.3.0: 34, with The Cursed Park; 8.2.0: 33, with Volcanic Caves and Toy Memory; was 31)
}
await page.goto(base + '/story.html');
{
  const ids = await page.locator('nav.contents a').evaluateAll((as) => as.map((a) => a.getAttribute('href').slice(1)));
  const missing = [];
  for (const id of ids) if (!(await page.locator('#' + id).count())) missing.push(id);
  check(ids.length >= 8 && missing.length === 0, `every link in the story's contents has its section (${ids.length}) ${missing}`);
}
// Web 1.3.0: the old questions page forwards to the Help page, opened at the
// frequently asked questions; the footer no longer links to it.
await page.goto(base + '/faq.html');
await page.waitForURL(/help\.html#faq$/);
await page.waitForFunction(() => document.querySelector('#faq button.topic-toggle') && document.querySelector('#faq button.topic-toggle').getAttribute('aria-expanded') === 'true');
{
  const qs = await page.locator('#faq-panel h3').allTextContents();
  check(qs.length === 16 && /difference between the website version and the Windows version/.test(qs[0]), `the old questions page opens Help at the sixteen questions (5.0.0: six about turning; 6.0.0: the game's voice; 6.3.7: the static), the versions question first: ${qs.length}`);
  check(await page.locator('footer.site nav a[href="faq.html"]').count() === 0, 'the footer no longer links to the old questions page');
}
await page.goto(base + '/history-full.html');     // (9.1.39: every version; history.html is the summary)
{ // (8.5.17: the list below ends at 8.4.50 and had to be given every release; the versions since stand before it, the newest being version.json's)
  const heads = (await page.evaluate(() => [...document.querySelectorAll('main h2')].map(((e) => { const c = e.cloneNode(true); c.querySelectorAll('.sr-hint').forEach((x) => x.remove()); return c.textContent; })))).join(' | ');     // (9.1.46: what is shown, not the screen reader's spaced version)
  const newest = (await (await fetch(base + '/version.json')).json()).version;
  check(heads.startsWith(newest + ' (') && heads.includes('8.4.50 (7 December 2026), web only | 8.4.49 (7 December 2026), web only | 8.4.48 (7 December 2026), web only | 8.4.47 (7 December 2026), web only | 8.4.46 (7 December 2026), web only | 8.4.45 (7 December 2026), web only | 8.4.44 (7 December 2026), web only | 8.4.43 (7 December 2026), web only | 8.4.42 (7 December 2026), web only | 8.4.41 (7 December 2026), web only | 8.4.40 (7 December 2026), web only | 8.4.39 (7 December 2026), web only | 8.4.38 (7 December 2026), web only | 8.4.37 (7 December 2026), web only | 8.4.36 (7 December 2026), web only | 8.4.35 (6 December 2026), web only | 8.4.34 (6 December 2026), web only | 8.4.33 (6 December 2026), web only | 8.4.32 (6 December 2026), web only | 8.4.31 (6 December 2026), web only | 8.4.30 (6 December 2026), web only | 8.4.29 (6 December 2026), web only | 8.4.28 (6 December 2026), web only | 8.4.27 (6 December 2026), web only | 8.4.26 (6 December 2026), web only | 8.4.25 (6 December 2026), web only | 8.4.24 (6 December 2026), web only | 8.4.23 (6 December 2026), web only | 8.4.22 (6 December 2026), web only | 8.4.21 (6 December 2026), web only | 8.4.20 (6 December 2026), web only | 8.4.19 (6 December 2026), web only | 8.4.18 (6 December 2026), web only | 8.4.17 (6 December 2026), web only | 8.4.16 (6 December 2026), web only | 8.4.15 (6 December 2026), web only | 8.4.14 (6 December 2026), web only | 8.4.13 (6 December 2026), web only | 8.4.12 (6 December 2026), web only | 8.4.11 (6 December 2026), web only | 8.4.10 (6 December 2026), web only | 8.4.9 (6 December 2026), web only | 8.4.8 (6 December 2026), web only | 8.4.7 (6 December 2026), web only | 8.4.6 (6 December 2026), web only | 8.4.5 (6 December 2026), web only | 8.4.4 (6 December 2026), web only | 8.4.3 (6 December 2026), web only | 8.4.2 (6 December 2026), web only | 8.4.1 (6 December 2026), web only | 8.4.0 (6 December 2026), web only | 8.3.6 (6 December 2026), web only | 8.3.5 (6 December 2026), web only | 8.3.4 (6 December 2026), web only | 8.3.3 (6 December 2026), web only | 8.3.2 (6 December 2026), web only | 8.3.1 (6 December 2026), web only | 8.3.0 (6 December 2026), web only | 8.2.31 (3 December 2026) | 8.2.30 (29 November 2026), web only | 8.2.29 (29 November 2026), web only | 8.2.28 (29 November 2026), web only | 8.2.27 (29 November 2026), web only | 8.2.26 (29 November 2026), web only | 8.2.25 (29 November 2026), web only | 8.2.24 (29 November 2026), web only | 8.2.23 (29 November 2026), web only | 8.2.22 (29 November 2026), web only | 8.2.21 (29 November 2026), web only | 8.2.20 (29 November 2026), web only | 8.2.19 (29 November 2026), web only | 8.2.18 (29 November 2026), web only | 8.2.17 (29 November 2026), web only | 8.2.16 (29 November 2026), web only | 8.2.15 (28 November 2026), web only | 8.2.14 (28 November 2026), web only | 8.2.13 (28 November 2026), web only | 8.2.12 (28 November 2026), web only | 8.2.11 (27 November 2026), web only | 8.2.10 (27 November 2026), web only | 8.2.9 (27 November 2026), web only | 8.2.8 (27 November 2026), web only | 8.2.7 (27 November 2026), web only | 8.2.6 (27 November 2026), web only | 8.2.5 (27 November 2026), web only | 8.2.4 (27 November 2026), web only | 8.2.3 (27 November 2026), web only | 8.2.2 (27 November 2026), web only | 8.2.1 (27 November 2026), web only | 8.2.0 (27 November 2026), web only | 8.1.6 (26 November 2026), web only | 8.1.5 (26 November 2026), web only | 8.1.4 (26 November 2026), web only | 8.1.3 (26 November 2026), web only | 8.1.2 (26 November 2026), web only | 8.1.1 (26 November 2026), web only | 8.1.0 (26 November 2026), web only | 8.0.4 (25 November 2026), web only | 8.0.3 (25 November 2026), web only | 8.0.2 (25 November 2026), web only | 8.0.1 (25 November 2026), web only | 8.0.0 (25 November 2026), web only | 7.5.4 (25 November 2026), web only | 7.5.3 (25 November 2026), web only | 7.5.2 (25 November 2026), web only | 7.5.1 (25 November 2026), web only | 7.5.0 (25 November 2026), web only | 7.4.0 (25 November 2026), web only | 7.3.1 (25 November 2026), web only | 7.3.0 (25 November 2026), web only | 7.2.17 (25 November 2026), web only | 7.2.16 (24 November 2026), web only | 7.2.15 (24 November 2026), web only | 7.2.14 (24 November 2026), web only | 7.2.13 (24 November 2026), web only | 7.2.12 (24 November 2026), web only | 7.2.11 (24 November 2026), web only | 7.2.10 (24 November 2026), web only | 7.2.9 (24 November 2026), web only | 7.2.8 (24 November 2026), web only | 7.2.7 (24 November 2026), web only | 7.2.6 (24 November 2026), web only | 7.2.5 (24 November 2026), web only | 7.2.4 (24 November 2026), web only | 7.2.3 (24 November 2026), web only | 7.2.2 (24 November 2026), web only | 7.2.1 (24 November 2026), web only | 7.2.0 (23 November 2026), web only | 7.1.6 (23 November 2026), web only | 7.1.5 (23 November 2026), web only | 7.1.4 (23 November 2026), web only | 7.1.3 (23 November 2026), web only | 7.1.2 (23 November 2026), web only | 7.1.1 (23 November 2026), web only | 7.1.0 (23 November 2026), web only | 7.0.1 (23 November 2026), web only | 7.0.0 (23 November 2026), web only | 6.3.9 (22 November 2026), web only | 6.3.8 (22 November 2026), web only | 6.3.7 (22 November 2026), web only | 6.3.6 (21 November 2026), web only | 6.3.5 (21 November 2026), web only | 6.3.4 (21 November 2026), web only | 6.3.3 (21 November 2026) | 6.3.2 (20 November 2026) | 6.3.1 (20 November 2026) | 6.3.0 (20 November 2026) | 6.2.0 (20 November 2026), web only | 6.1.0 (19 November 2026) | 6.0.3 (19 November 2026) | 6.0.2 (19 November 2026), web only | 6.0.1 (19 November 2026), web only | 6.0.0 (19 November 2026) | 5.1.2 (12 November 2026), web only | 5.1.1 (12 November 2026), web only | 5.1.0 (12 November 2026), web only | 5.0.0 (12 November 2026) | 4.1.2 (11 November 2026), web only | 4.1.1 (11 November 2026), web only | 4.1.0 (11 November 2026), web only | 4.0.0 (11 November 2026), web only | 3.3.0 (10 November 2026), web only | 3.2.0 (9 November 2026), web only | 3.1.0 (9 November 2026), web only | 3.0.0 (8 November 2026), web only | 2.0.0 (8 November 2026), web only'), 'the Update History lists the newest version first, 2.1.0 then 2.0.0, marked web only');
}
await page.goto(base + '/credits.html');
check((await page.locator('ul.credits li').count()) === 438, 'credits list the recordings (10.0.0: 438; 9.1.28: 432; 9.1.2: 431; 8.9.1: 427; 8.3.0: 425; 8.2.0: 412)');

// The play page on a computer, with the test switch.
await page.goto(base + '/play.html?desktop=1');
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 60000 });
check(true, 'sound packs downloaded and decoded');
const counts = await page.evaluate(() => ({ entries: window.__el.audio.entries.size, buffers: window.__el.audio.buffers.size }));
check(counts.entries > 80, `pack entries: ${counts.entries}, decoded now: ${counts.buffers}`);

// Exact lengths: a loop is cut to its frames (7.0.0: converted to the engine's own rate,
// the device's, from the recordings' 44,100).
const lens = await page.evaluate(async () => {
  const a = window.__el.audio;
  const out = {};
  for (const n of ['obstacle_0', 'ammo_beacon', 'prox_3', 'credit_beacon']) {
    out[n] = [a.buffers.get('dry:' + n).length, Math.round(a.entries.get(n).dry.frames * a.ctx.sampleRate / 44100), !!a.buffers.get('dull:' + n)];
  }
  const drone = await a.prepare('lab_03_scifi_cave');
  out.lab_03 = [drone.length, Math.round(a.entries.get('lab_03_scifi_cave').dry.frames * a.ctx.sampleRate / 44100), false];
  return out;
});
for (const [n, [len, frames, dull]] of Object.entries(lens)) check(len === frames, `${n} decoded to its exact length ${frames}${dull ? ', with its dull copy' : ''}`);

// Swipe up begins (keyboard here).
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
check(true, 'swipe up (ArrowUp) begins the game at the main menu');

// --------------------------------------------------------------- gestures, by touch
const touch = async (kind, points, moves = []) => page.evaluate(({ kind, points, moves }) => {
  const el = document.getElementById('stage');
  const mk = (id, x, y) => new Touch({ identifier: id, target: el, clientX: x, clientY: y });
  const fire = (type, list, changed) => el.dispatchEvent(new TouchEvent(type, {
    touches: list, targetTouches: list, changedTouches: changed, bubbles: true, cancelable: true }));
  const ts = points.map(([x, y], i) => mk(i, x, y));
  fire('touchstart', ts, ts);
  for (const m of moves) { const mt = m.map(([x, y], i) => mk(i, x, y)); fire('touchmove', mt, mt); }
  const last = moves.length ? moves[moves.length - 1].map(([x, y], i) => mk(i, x, y)) : ts;
  fire('touchend', [], last);
}, { kind, points, moves });
const swipe = (dx, dy) => touch('swipe', [[200, 300]], [[[200 + dx / 2, 300 + dy / 2]], [[200 + dx, 300 + dy]]]);
const tap = () => touch('tap', [[200, 300]]);
const taps = async (n) => { for (let i = 0; i < n; i++) { await tap(); await page.waitForTimeout(60); } };
const said = () => page.evaluate(() => document.getElementById('said').textContent);

// (7.5.0: Story Mode is first on the menu; the swipes below begin on Standard Mode.)
await page.evaluate(() => { const g = window.__el.game; g.menuIndex = g._menuGoto('standard'); });
await page.evaluate(() => { window.__g = []; const orig = window.__el.game.input.bind(window.__el.game); window.__el.game.input = (g) => { window.__g.push(g); orig(g); }; });
await swipe(0, 80); await page.waitForTimeout(50);
await swipe(0, -80); await page.waitForTimeout(50);
await swipe(80, 0); await page.waitForTimeout(50);
await swipe(-80, 0); await page.waitForTimeout(50);
await taps(2); await page.waitForTimeout(450);
let got = await page.evaluate(() => window.__g.splice(0));
check(JSON.stringify(got) === '["down","up","right","left","enter"]', 'swipes and a double tap in a menu: ' + got.join(' '));
// We are now in Standard mode (the swipes started at Standard).
check(await page.evaluate(() => window.__el.game.state) === 'standard', 'double tap on Standard Mode starts it');
// During a run a double tap acts at once.
await taps(2); await page.waitForTimeout(30);
got = await page.evaluate(() => window.__g.splice(0));
check(got[0] === 'enter' && /second/.test(await said()), 'mid-run double tap is the clock report at once: ' + (await said()));
// Triple tap mid-run does nothing beyond one report.
await taps(3); await page.waitForTimeout(450);
got = await page.evaluate(() => window.__g.splice(0));
check(!got.includes('back') && await page.evaluate(() => window.__el.game.state) === 'standard', 'a triple tap mid-run never quits: ' + got.join(' '));
// Three fingers pause.
await touch('three', [[100, 300], [200, 300], [300, 300]]);
await page.waitForTimeout(30);
check(await page.evaluate(() => window.__el.game.isPaused), 'three-finger tap pauses');
const held = await page.evaluate(() => window.__el.game.pausedVoices.map((v) => v.name));
check(held.every((n) => n.includes('beacon') || n.startsWith('prox_')), 'the pause holds only beacons and beeps: ' + held.join(', '));
// Paused: triple tap asks to quit; swipe to Yes; double tap.
await taps(3); await page.waitForTimeout(450);
check(await page.evaluate(() => window.__el.game.state) === 'confirm_exit', 'paused, a triple tap asks whether to quit');
await taps(2); await page.waitForTimeout(450);
check(await page.evaluate(() => window.__el.game.state) === 'standard' && /Still paused/.test(await said()), 'No goes back to the paused game');
await touch('three', [[100, 300], [200, 300], [300, 300]]);
await page.waitForTimeout(30);
check(!(await page.evaluate(() => window.__el.game.isPaused)), 'three-finger tap resumes');
// Two fingers: Space.
await touch('two', [[150, 300], [250, 300]]);
await page.waitForTimeout(30);
got = await page.evaluate(() => window.__g.splice(0));
check(got.includes('space'), 'two-finger tap is Space');

// --------------------------------------------------------------- standard mode by script
const std = await page.evaluate(async () => {
  const g = window.__el.game;
  const a = window.__el.audio;
  const out = { walls: 0, steps: 0, levels: 0 };
  // Walk to the exit by the shortest path, three levels.
  const keyOf = (x, y) => x + ',' + y;
  for (let lv = 0; lv < 3; lv++) {
    const start = g.level;
    // (8.2.16: a level begins on any open square, no longer always the labyrinth's middle.)
    const from = [Math.round(g.playerPos[0]), Math.round(g.playerPos[1])];
    const prev = new Map([[keyOf(from[0], from[1]), null]]);
    const q = [from];
    while (q.length) {
      const [x, y] = q.shift();
      if (x === g.exitPos[0] && y === g.exitPos[1]) break;
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const nx = x + dx; const ny = y + dy;
        if (Math.abs(nx) > g.gridSize || Math.abs(ny) > g.gridSize || g.grid.has(keyOf(nx, ny)) || prev.has(keyOf(nx, ny))) continue;
        prev.set(keyOf(nx, ny), [x, y]); q.push([nx, ny]);
      }
    }
    const path = [];
    let cur = [g.exitPos[0], g.exitPos[1]];
    while (cur && !(cur[0] === from[0] && cur[1] === from[1])) { path.unshift(cur); cur = prev.get(keyOf(cur[0], cur[1])); }
    let at = from;
    for (const p of path) {
      const dx = p[0] - at[0]; const dy = p[1] - at[1];
      window.go(dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up');
      g.frame(0.05);
      at = p;
      out.steps += 1;
      if (g.level !== start) break;
    }
    if (g.level === start + 1) out.levels += 1;
    // Bump a wall if one is next to the start.
    const here = [Math.round(g.playerPos[0]), Math.round(g.playerPos[1])];
    for (const [dx, dy, gname] of [[0, -1, 'up'], [0, 1, 'down'], [-1, 0, 'left'], [1, 0, 'right']]) {
      if (g.grid.has(keyOf(here[0] + dx, here[1] + dy))) { window.go(gname); out.walls += 1; break; }
    }
  }
  out.live = [...a.live].map((v) => v.name);
  out.room = a.room;
  out.variant = a.variants.lab;
  out.time = g.timeLeft;
  // Run the clock out.
  for (let i = 0; i < 4000 && g.state === 'standard'; i++) g.frame(0.1);
  out.after = g.state;
  out.score = window.__el.game.scores.scores.standard;
  out.liveAfter = [...a.live].filter((v) => v.loop).map((v) => v.name);
  return out;
});
check(std.levels === 3, `walked three labyrinth levels (${std.steps} steps, ${std.walls} wall bumps)`);
check(std.live.some((n) => n.startsWith('lab_')) && std.room === 'lab' && /^lab\/lab_/.test(std.variant), `a labyrinth drone plays and sets the room: ${std.variant}`);
check(std.after === 'game_over' && std.score === 4, `the clock runs out to game over; high score ${std.score}`);
check(std.liveAfter.length === 0, 'no loops left playing after the run: ' + std.liveAfter.join(', '));
await page.waitForTimeout(100);
check(/reached level 4/.test(await said()), 'game over is spoken: ' + (await said()));

// --------------------------------------------------------------- battle mode by script
const bat = await page.evaluate(async () => {
  const g = window.__el.game;
  g.input('enter');               // back to the menu
  g.menuIndex = g._menuGoto('battle');
  g.input('enter');               // Battle Mode (8.2.0: its own menu, Battle or Toy Memory)
  g.input('enter');               // Battle
  const out = { state: g.state, ammo0: g.ammo, waves: 0, kills: 0, breaks: 0, pickups: 0, credits: 0, maxEnemies: 0 };
  let lastWave = 1;
  // A simple player: walk toward ammo and credits during breaks, otherwise line
  // up with the nearest enemy (step sideways) and fire when it is centred.
  for (let i = 0; i < 20000 && g.state === 'battle'; i++) {
    g.frame(1 / 30);
    if (g.state !== 'battle') break;
    out.maxEnemies = Math.max(out.maxEnemies, g.obstacles.length);
    if (g.battleWave !== lastWave) { out.waves += 1; lastWave = g.battleWave; }
    if (i % 6) continue;
    const [px, py] = g.playerPos;
    if (g.inWaveBreak) {
      const t = g.ammoPickups[0] || g.timeCredit;
      if (t) {
        const dx = t.x - px; const dy = t.y - py;
        if (Math.abs(dx) > Math.abs(dy)) window.go(dx > 0 ? 'right' : 'left'); else window.go(dy > 0 ? 'down' : 'up');
      }
      continue;
    }
    const locked = g._battleLocked();
    if (locked && g.ammo > 0) { g.input('space'); continue; }
    if (g.obstacles.length) {
      let near = g.obstacles[0];
      for (const o of g.obstacles) if (Math.hypot(o.x - px, o.y - py) < Math.hypot(near.x - px, near.y - py)) near = o;
      if (g.ammo > 0) window.shootAt(near); else window.go(near.x > px ? 'right' : 'left');
    } else if (g.ammoPickups.length) {
      const t = g.ammoPickups[0];
      const dx = t.x - px; const dy = t.y - py;
      if (Math.abs(dx) > Math.abs(dy)) window.go(dx > 0 ? 'right' : 'left'); else window.go(dy > 0 ? 'down' : 'up');
    }
  }
  out.end = g.state;
  out.kills = g.kills;
  out.wave = g.battleWave;
  out.score = g.scores.scores.battle;
  out.live = [...window.__el.audio.live].filter((v) => v.loop).map((v) => v.name);
  return out;
});
check(bat.state === 'battle' && bat.ammo0 === 9, `battle starts with ${bat.ammo0} shots (wave one's six plus three: web 5.0.0)`);
check(bat.kills > 0 && bat.waves >= 1, `the scripted player shot ${bat.kills} enemies and reached wave ${bat.wave}, at most ${bat.maxEnemies} at once`);
check(bat.end === 'game_over' && bat.score === bat.kills, `battle ends and saves ${bat.score}`);
check(bat.live.length === 0, 'no loops left after battle: ' + bat.live.join(', '));
await page.waitForTimeout(100);
console.log('  said: ' + (await said()));

// --------------------------------------------------------------- help, and a demo after its text
const help = await page.evaluate(async () => {
  const g = window.__el.game;
  g.input('enter');               // menu
  g.input('help');
  const s1 = g.state;
  // (8.3.0) Down to Classic Modes, open it (Standard Mode first), open Standard Mode, and down to its
  // first demo, after its topics.
  for (let i = 0; i < 10 && g.helpList[g.helpGroupIndex].name !== 'Classic Modes'; i++) g.input('down');
  g.input('enter');
  g.input('enter');
  const items = g._helpSection()[1];
  const first = items.findIndex((it) => it.sound);
  for (let i = 0; i < first; i++) g.input('down');
  return { s1, cat: g._helpSection()[0] === 'Standard Mode' ? 4 : -1, idx: g.helpIndex === first && first > 0 ? 1 : -1 };
});
check(help.s1 === 'help' && help.cat === 4 && help.idx === 1, 'help opens and moves to a demo topic');
await page.waitForFunction(() => window.__el.audio.demoVoice, null, { timeout: 15000 }).then(
  () => check(true, 'the demo plays after its topic is read'), () => check(false, 'the demo plays after its topic is read'));

// --------------------------------------------------------------- high scores kept
await page.reload();
const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('endless-labyrinth-web')).scores);
check(kept.standard === 4 && kept.battle === bat.score, 'scores survive a reload: ' + JSON.stringify(kept));

check(errors.length === 0, 'no errors in the page' + (errors.length ? ': ' + errors.join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
