// The web version on computers, in every browser it may meet: a Chromebook, Linux
// with Chrome and with Firefox, a Mac with Safari and with Chrome, and Windows
// (refused). Each one is played with the keyboard from the play page: the sounds
// load, Enter begins, the menu, a Standard run, a Battle run with Space, pause,
// resume and quitting, with nothing said that names a gesture. A phone is checked
// to keep its gesture wording. Run with the site served:
//   node tests/computers.mjs http://localhost:8765
import { chromium } from 'playwright';
import { LEFTOVER } from '../js/keywords.js';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });

const UA = {
  'Chromebook (Chrome)': ['Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', 'chromebook', /Control Alt Z/],
  'Linux (Chrome)': ['Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', 'linux', /Orca/],
  'Linux (Firefox)': ['Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0', 'linux', /Orca/],
  'Mac (Safari)': ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Safari/605.1.15', 'mac', /Command F5/],
  'Mac (Chrome)': ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', 'mac', /Command F5/],
};

async function computer(name, [ua, kind, srHint]) {
  const ctx = await browser.newContext({ userAgent: ua, viewport: { width: 1366, height: 768 } });
  // My workspace cannot reach GitHub from a page (no CORS headers through its
  // proxy): answer an empty events folder, as tests/github-stub.mjs does.
  await ctx.route('https://api.github.com/**', (route) => route.fulfill({
    status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: '[]' }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '/play.html');
  const said = [];
  await page.exposeFunction('__said', (t) => said.push(t));
  await page.evaluate(() => { const s = window.__el.speech; const o = s.show; s.show = (t) => { window.__said(t); o(t); }; });
  check(await page.evaluate(async () => (await import('./js/device.js')).deviceKind()) === kind, `${name}: recognised as ${kind}`);
  check(await page.locator('#start').isVisible(), `${name}: may play`);
  const lead = await page.textContent('#lead');
  check(/Firefox/.test(name) === /Chrome, Edge or Safari is recommended/.test(lead), `${name}: Firefox note only on Firefox`);
  await page.click('#start');
  await page.waitForFunction(() => /press Enter to begin/.test(document.getElementById('lead').textContent), null, { timeout: 180000 });
  check(srHint.test(await page.textContent('#lead')), `${name}: told how to turn its screen reader off`);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  const g = () => page.evaluate(() => { const x = window.__el.game; return { state: x.state, playing: x.playing, paused: x.isPaused, menu: x.menuOptions, idx: x.menuIndex }; });
  let st = await g();
  check(st.state === 'menu' && !st.menu.includes('Gesture Practice'), `${name}: main menu, no Gesture Practice`);
  check(!st.menu.some((m) => m.startsWith('Walk Backwards')), `${name}: no Walk Backwards by Holding setting (a touch gesture)`);
  // Standard: walk a little, report, pause, resume, quit with Escape and N, then Y.
  await page.keyboard.press('Enter'); await page.waitForTimeout(500);
  st = await g();
  check(st.playing, `${name}: Enter starts Standard mode`);
  for (const k of ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'Enter', 't']) { await page.keyboard.press(k); await page.waitForTimeout(120); }
  await page.keyboard.press('p'); await page.waitForTimeout(150);
  check((await g()).paused, `${name}: P pauses`);
  await page.keyboard.press('p'); await page.waitForTimeout(150);
  check(!(await g()).paused, `${name}: P resumes`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  await page.keyboard.press('n'); await page.waitForTimeout(150);
  check((await g()).playing, `${name}: Escape then N keeps playing`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  await page.keyboard.press('y'); await page.waitForTimeout(400);
  st = await g();
  check(!st.playing && st.state === 'menu', `${name}: Escape then Y returns to the menu`);
  // Battle: (8.3.0) down one to Classic Modes, Enter, down to Battle Mode, Enter, Enter (Battle, in its own
  // menu), fire with Space, report with Enter.
  for (const k of ['ArrowDown', 'Enter', 'ArrowDown', 'Enter']) { await page.keyboard.press(k); await page.waitForTimeout(150); }
  await page.keyboard.press('Enter'); await page.waitForTimeout(600);
  st = await g();
  check(st.playing, `${name}: Battle mode starts`);
  for (const k of [' ', 'ArrowLeft', ' ', 'Enter']) { await page.keyboard.press(k); await page.waitForTimeout(150); }
  // Help from the menu.
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  await page.keyboard.press('y'); await page.waitForTimeout(400);
  await page.keyboard.press('h'); await page.waitForTimeout(200);
  await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  const bad = said.filter((t) => LEFTOVER.test(t));
  for (const b of bad) console.log('   said: ' + b.slice(0, 160));
  check(said.length > 10 && bad.length === 0, `${name}: ${said.length} lines said, none names a gesture`);
  check(errors.length === 0, `${name}: no page errors ${errors.join(' | ').slice(0, 300)}`);
  await ctx.close();
}

for (const [name, spec] of Object.entries(UA)) await computer(name, spec);

// Windows: from web 2.0.0 to 4.1.2 Ultimate Mode only; since 5.0.0 every mode and
// the events, with the keyboard. The Windows version stays the game to download.
{
  const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(base + '/play.html');
  check((await page.locator('#start').isVisible()) && !/World Survival Mode/.test(await page.textContent('#lead')) && (await page.locator('#windows-note').isVisible()) && /Windows version/.test(await page.textContent('#windows-note')), 'Windows (Edge): let in for the whole game (5.0.0), with a link to the Windows version under Start');
  check(await page.locator('#windows-note a[href*="releases/latest"]').isVisible(), 'Windows: the play page links to the Windows download');
  await page.click('#start');
  await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 90000 });
  const lead = await page.textContent('#lead');
  check(/NVDA key plus S/.test(lead) && /Insert plus Space, then S/.test(lead) && /press Enter to begin/.test(lead), 'Windows: told how to quiet NVDA and JAWS, then Enter to begin');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
  await page.waitForTimeout(300);
  const w = await page.evaluate(async () => {
    const g = window.__el.game;
    const { gameHelp, HELP } = await import('./js/game.js');
    // (8.3.0: the menu and the help are grouped; every item, every section, in order.)
    const sections = gameHelp().flatMap((gr) => gr.sections);
    return { menu: g._menuAllKeys().map((k) => g._menuLabel(k)), said: document.getElementById('said').textContent, help: sections.map(([n]) => n), all: HELP.length, brailleTopic: sections[0][1].some((t) => /Braille Keyboard and Display/.test(t.title)) && !HELP[0][1].some((t) => /Braille Keyboard and Display/.test(t.title)) };
  });
  check(JSON.stringify(w.menu.map((m) => m.replace(/:.*/, ''))) === JSON.stringify(['Story Mode', 'Standard Mode', 'Battle Mode', 'Driving Mode', 'Tower Mode', 'Island Mode', 'Water Park', 'Find the Voice', 'The Abyss', 'The Cursed Park', 'The Museum', 'World Survival Mode', 'Chaos Mode', 'Events', 'Event High Scores', 'High Scores', 'Weekly Leaderboard', 'Speech Rate', 'Leaderboards', 'Speech', 'Braille Key Test', 'Leave Game']), 'Windows: the menu is every mode and the events (5.0.0), then High Scores, the Weekly Leaderboard (8.9.0), Speech Rate, Leaderboards, Speech, the Braille Key Test, Leave Game: ' + w.menu.join(', '));
  check(!/Windows version/.test(w.said) && !/World Survival Mode/.test(w.said) && /arrow/.test(w.said) && !/Swipe/.test(w.said), 'Windows: the welcome is the one every computer hears, in the keyboard\'s words (5.0.0: nothing sends you elsewhere)');
  check(w.help.length === w.all && w.all > 3 && w.brailleTopic, 'Windows: the game\'s help is all of it (5.0.0), with the Braille topic in General');
  // Enter on Ultimate Mode starts it; the compass is C; Escape then Y quits.
  await page.evaluate(() => { const g = window.__el.game; g.menuIndex = g._menuGoto('ultimate'); });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(800);
  const run = await page.evaluate(() => ({ state: window.__el.game.state, spatial: window.__el.audio.spatial }));
  check(run.state === 'ultimate' && run.spatial, 'Windows: Enter starts World Survival Mode in 3D');
  await page.keyboard.press('c'); await page.waitForTimeout(200);
  const comp = await page.evaluate(() => ({ on: window.__el.game.ut.compass.on, said: document.getElementById('said').textContent }));
  check(comp.on || /Compass not available/.test(comp.said), 'Windows: C is the compass: ' + comp.said);
  await page.keyboard.press('c'); await page.waitForTimeout(200);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.keyboard.press('y'); await page.waitForTimeout(300);
  check((await page.evaluate(() => window.__el.game.state)) === 'menu', 'Windows: Escape then Y returns to the menu');
  await page.goto(base + '/index.html');
  check(await page.locator('#computer-note').isVisible() && /World Survival Mode/.test(await page.textContent('#computer-note')), 'Windows: the home page says so');
  check(errors.length === 0, 'Windows: no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await ctx.close();
}

// A phone keeps its gestures.
{
  const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Mobile/15E148 Safari/604.1', hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto(base + '/play.html');
  const words = await page.evaluate(async () => (await import('./js/device.js')).keyboardDevice());
  check(words === false, 'iPhone: keeps the gesture wording');
  await ctx.close();
}

await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
