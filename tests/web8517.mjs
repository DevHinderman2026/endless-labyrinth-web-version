// Web 8.5.17 (8 December 2026): bug review of the Daily Challenge.
// - Tower days: the task counts every floor climbed, across towers (it read the floor stood on,
//   which goes back to one at a tower's top, so a short first tower left the task unmet).
// - The Daily Challenge screen, opened with the sounds already loaded by Play the Game: a swipe up
//   or the up arrow does not begin a try before Start the challenge is pressed.
// - Back from that screen with the sounds loaded: the page says how to begin again.
//   node --import ./tests/github-stub.mjs tests/web8517.mjs http://localhost:8765

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => localStorage.clear());
await page.reload();

// The sounds loaded by Play the Game; then the Daily Challenge screen, before the game has begun.
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 120000 });
await page.click('#daily');
await page.keyboard.press('ArrowUp');
await page.waitForTimeout(400);
check(await page.evaluate(() => !window.__el.game), 'the up arrow on the Daily Challenge screen begins nothing');
check(await page.evaluate(() => !document.getElementById('daily-panel').hidden), 'the Daily Challenge screen is still open');
check(await page.evaluate(() => !/"tries":\s*[1-9]/.test(localStorage.getItem(Object.keys(localStorage)[0] || '') || '')), 'no try was counted');
// While it is being read the page scrolls, on a phone's screen too, and a touch is the browser's own.
await page.setViewportSize({ width: 390, height: 700 });
const reading = await page.evaluate(() => {
  const st = document.getElementById('stage'); const b = document.getElementById('daily-start');
  const o = { cls: document.body.classList.contains('daily-reading'), native: st.dataset.native === '1',
    taller: st.scrollHeight > st.clientHeight + 50, top: document.getElementById('intro').getBoundingClientRect().top >= 0 };
  st.scrollTop = st.scrollHeight;
  const r = b.getBoundingClientRect();
  o.reached = st.scrollTop > 0 && r.top >= 0 && r.bottom <= window.innerHeight;
  return o;
});
check(reading.cls && reading.native, 'the screen being read: the page is marked as scrolling, touches the browser\'s own');
check(reading.taller && reading.top, 'the screen is taller than a phone and begins at the top, not cut off');
check(reading.reached, 'scrolled to its end, Start the challenge is on the screen');
const touch = (points, moves = []) => page.evaluate(({ points, moves }) => {
  const el = document.getElementById('stage');
  const mk = (i, x, y) => new Touch({ identifier: i, target: el, clientX: x, clientY: y });
  const fire = (type, touches, changed) => el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches, targetTouches: touches, changedTouches: changed }));
  const ts = points.map(([x, y], i) => mk(i, x, y));
  fire('touchstart', ts, ts);
  for (const m of moves) { const mt = m.map(([x, y], i) => mk(i, x, y)); fire('touchmove', mt, mt); }
  const last = moves.length ? moves[moves.length - 1].map(([x, y], i) => mk(i, x, y)) : ts;
  fire('touchend', [], last);
}, { points, moves });
const swipeUp = () => touch([[200, 400]], [[[200, 360]], [[200, 320]]]);
await swipeUp(); await page.waitForTimeout(300);
check(await page.evaluate(() => !window.__el.game), 'a swipe up while reading begins nothing');
await page.click('#daily-back');
check(/^Sounds loaded\. /.test(await page.textContent('#lead')), 'back from the screen, the page says how to begin again');
check(await page.evaluate(() => !document.body.classList.contains('daily-reading') && !document.getElementById('stage').dataset.native), 'and the play page stays still again');
// Start the challenge: the swipe up is the game's again, and begins the try.
await page.click('#daily');
await page.click('#daily-start');
check(await page.evaluate(() => !document.body.classList.contains('daily-reading') && !document.getElementById('stage').dataset.native), 'Start the challenge pressed: the page is still, waiting for the swipe');
await swipeUp();
await page.waitForFunction(() => window.__el.game && window.__el.game.daily, null, { timeout: 15000 });
check(true, 'the swipe up begins the try');
check(await page.evaluate(() => /"tries":\s*1/.test(JSON.stringify(window.__el.game.scores.settings.daily))), 'one try is counted');
// Quit it: back at the screen, read by scrolling again; then Play the Game for the main menu.
await page.waitForFunction(() => window.__el.game.playing, null, { timeout: 30000 });
await page.evaluate(() => { const g = window.__el.game; g._askQuit(); g.input('yes'); });
check(await page.evaluate(() => document.body.classList.contains('daily-reading') && !document.getElementById('daily-panel').hidden), 'after the try, the screen is back and scrolls');
await page.click('#daily-back');
// At the play page's own buttons the game waits: no swipe or key reaches its hidden main menu.
await page.evaluate(() => { window.__in = []; const g = window.__el.game; const o = g.input.bind(g); g.input = (x) => { window.__in.push(x); o(x); }; });
await swipeUp(); await page.waitForTimeout(200);
await page.focus('#start');
check(await page.evaluate(() => !document.getElementById('start').disabled), 'Play the Game can be pressed after a try');
await page.keyboard.press('Enter');
await page.waitForTimeout(300);
check(await page.evaluate(() => window.__in.length === 0 && window.__el.game.state === 'menu'), 'a swipe and Enter on Play the Game are not the hidden menu\'s');
check(/turn|Turn|screen reader|begin/.test(await page.textContent('#lead')) && await page.evaluate(() => !document.body.classList.contains('daily-reading')), 'Enter on Play the Game asks for the swipe that opens the main menu');
await swipeUp();
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu' && document.getElementById('intro').hidden);
check(true, 'the swipe up then opens the game at its main menu');
await page.setViewportSize({ width: 1280, height: 720 });

// Tower days: the task is met after exactly its floors, however high the first tower.
const out = await page.evaluate(async () => {
  const g = window.__el.game; const D = await import('./js/daily.js'); const r = [];
  let day = '2026-12-08'; let n = 0;
  for (let i = 0; i < 3000 && n < 14; i++, day = D.shiftDay(day, 1)) {
    const ch = D.challengeFor(day); if (ch.key !== 'tower') continue; n += 1;
    g.scores.settings.daily = { days: {}, marks: (g.scores.settings.daily || {}).marks };
    g.startDaily(ch);
    const o = { day, n: ch.n, height: g.towerHeight, floors: 0 };
    for (let k = 0; k < 14 && g.daily && !g.daily.over; k++) { g._towerNextFloor(); o.floors += 1; g.frame(0.05); }
    o.over = !!(g.daily && g.daily.over);
    if (g.daily && !g.daily.over) { g._askQuit(); g.input('yes'); } else g.input('enter');
    r.push(o);
  }
  return r;
});
check(out.length === 14, 'fourteen Tower days found');
check(out.some((o) => o.height <= o.n), 'some of them begin in a tower no higher than the task');
check(out.every((o) => o.over && o.floors === o.n), 'every one is complete after exactly its floors: ' + out.map((o) => `${o.n}/${o.height}:${o.floors}`).join(' '));
check(await page.evaluate(() => window.__el.game.state === 'menu' && !window.__el.game.daily), 'the game is back at rest after them');

check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors[0] : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
