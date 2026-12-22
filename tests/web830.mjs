// Web 8.3.0: the main menu's groups and the help's three levels; the Water Park's ten-second
// mistakes, tokens, token machine and new score; Toy Memory's quieter fountain. (The Cursed Park
// has tests/cursedpark.mjs; Story Mode's changes are in tests/story.mjs.) Run: serve the site
// folder, then
//   node --import ./tests/github-stub.mjs tests/web830.mjs http://localhost:8790

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8790';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/api\.github|ERR_FAILED|CORS/.test(m.text())) errors.push(m.text()); });
await page.goto(base + '/play.html');
await page.evaluate(() => { window.__elNoChests = true; });
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 120000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
await page.evaluate(() => {
  const g = window.__el.game; const a = window.__el.audio;
  const t = window.__t = { said: [], played: [] };
  const play = a.play.bind(a);
  a.play = (name, opts) => { t.played.push(name); return play(name, opts); };
  const speak = g.tts.speak.bind(g.tts);
  g.tts.speak = (text, o) => { if (text) t.said.push(text); return speak(text, o); };
  t.last = () => t.said[t.said.length - 1];
  t.frames = async (seconds, dt = 1 / 30) => { for (let i = 0; i < Math.round(seconds / dt); i++) { g.frame(dt); if (i % 15 === 0) await new Promise((r) => setTimeout(r, 1)); } };
  t.start = (key) => { if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); } g.menuIndex = g._menuGoto(key); g.input('enter'); g.frame(1 / 30); };
});

// ------------------------------------------------------------------ the main menu
const menu = await page.evaluate(() => {
  const g = window.__el.game; const t = window.__t; const out = {};
  g.menuGroup = null; g._refreshMenu();
  out.top = g.menuOptions.slice();
  g.menuIndex = g.menuKeys.indexOf('classic'); g.input('enter');
  out.classicSaid = t.last(); out.classic = g.menuOptions.slice(); out.state = g.state;
  for (let i = 0; i < out.classic.length - 1; i++) g.input('down');
  out.backItem = t.last();
  g.input('enter'); out.backTo = [g.state, g.menuGroup, g.menuKeys[g.menuIndex], t.last()];
  g.menuIndex = g.menuKeys.indexOf('dark'); g.input('enter'); out.dark = g.menuOptions.slice();
  g.input('back'); out.tripleBack = [g.menuGroup, g.menuKeys[g.menuIndex]];
  g.menuIndex = g.menuKeys.indexOf('settings'); g.input('enter'); out.settings = g.menuOptions.slice(); out.settingsSaid = t.last();
  g.input('back');
  // After a run, back to the group it was started from.
  g.menuIndex = g._menuGoto('park'); g.input('enter'); g.frame(1 / 30);
  g.timeLeft = 0.01; g.frame(1 / 30); g.input('enter');
  out.after = [g.state, g.menuGroup, g.menuKeys[g.menuIndex], t.last()];
  // Quitting a run: back to the top of the main menu.
  g.menuIndex = g._menuGoto('park'); g.input('enter'); g.frame(1 / 30);
  g.input('back'); g.input('yes');
  out.quit = [g.state, g.menuGroup, g.menuIndex];
  return out;
});
check(menu.top.join('|').replace(/Events: [^|]*/, 'Events') === 'Story Mode|Classic Modes|Dark Modes|World Survival Mode|Chaos Mode|Events|Event High Scores|High Scores|Weekly Leaderboard|Settings|Leave Game', 'the main menu is grouped (8.3.0; 8.9.0: Weekly Leaderboard after High Scores): ' + menu.top.join(', '));
check(menu.state === 'menu' && /^Classic Modes\. 7 modes\. Swipe up and down to choose, double tap to start\. Triple tap to go back\. Standard Mode$/.test(menu.classicSaid), 'a group opens its own list, and says so: ' + menu.classicSaid);
check(menu.classic.join('|') === 'Standard Mode|Battle Mode|Driving Mode|Tower Mode|Island Mode|Water Park|The Monastery|Back to the main menu', 'Classic Modes: ' + menu.classic.join(', '));
check(menu.dark.join('|') === 'Find the Voice|The Abyss|The Cursed Park|The Museum|Back to the main menu', 'Dark Modes: ' + menu.dark.join(', '));
check(/^Speech Rate/.test(menu.settings[0]) && menu.settings[menu.settings.length - 1] === 'Back to the main menu' && /^Settings\. \d settings?\. Swipe up and down to choose, double tap to select\./.test(menu.settingsSaid), 'Settings: the Speech Rate first (and Gesture Practice on a touch screen): ' + menu.settings.join(', '));
check(menu.backItem === 'Back to the main menu' && menu.backTo[0] === 'menu' && menu.backTo[1] === null && menu.backTo[2] === 'classic' && /^Main Menu\. Classic Modes$/.test(menu.backTo[3]), 'Back to the main menu returns to the group\'s own item');
check(menu.tripleBack[0] === null && menu.tripleBack[1] === 'dark', 'a triple tap in a group goes back too');
check(menu.after[0] === 'menu' && menu.after[1] === 'classic' && menu.after[2] === 'park' && /^Classic Modes\. Water Park$/.test(menu.after[3]), 'after a run you are back in the group it was started from: ' + menu.after[3]);
check(menu.quit[0] === 'menu' && menu.quit[1] === null && menu.quit[2] === 0, 'quitting a run returns to the top of the main menu');

// ------------------------------------------------------------------ the help
const help = await page.evaluate(() => {
  const g = window.__el.game; const t = window.__t; const out = {};
  g.input('help');
  out.open = t.last();
  g.input('down'); g.input('down'); out.classic = t.last();
  g.input('enter'); out.modes = t.last();
  for (let i = 0; i < 8; i++) g.input('down');     // (8.4.0: nine, with Wizard)
  out.park = t.last();
  g.input('enter'); out.topics = t.last();
  const items = g._helpSection()[1];
  out.demoIn = items.some((i) => i.sound === 'wp_park');
  g.input('back'); out.backModes = t.last();
  g.input('back'); out.backGroups = t.last();
  g.input('up'); g.input('enter'); out.story = [g.helpCat, t.last()];
  g.input('back'); g.input('back');
  out.left = g.state;
  return out;
});
check(/^Help menu\. .*General\. \d+ topics\. Section 1 of 7\.$/.test(help.open), 'help opens on the groups: ' + help.open);
check(/^Classic Modes\. 10 modes\. Section 3 of 7\.$/.test(help.classic), 'a group: how many modes: ' + help.classic);
check(/^Classic Modes\. 10 modes\. Standard Mode\. \d+ topics\. 1 of 10\.$/.test(help.modes), 'opened, its modes: ' + help.modes);
check(/^Water Park\. \d+ topics\. 9 of 10\.$/.test(help.park) && /^Water Park\. \d+ topics\. Water Park\./.test(help.topics) && help.demoIn, 'a mode opens onto its topics, its demos among them');
check(/^Classic Modes\. Water Park\./.test(help.backModes) && /^Sections\. Classic Modes\./.test(help.backGroups), 'a triple tap steps back: to the modes, then the groups');
check(help.story[0] && help.story[0][0] === 1 && /^Story Mode\. \d+ topics\. Story Mode\./.test(help.story[1]), 'a group of one mode opens straight onto its topics');
check(help.left === 'menu', 'and out of help');

// ------------------------------------------------------------------ the Water Park
const park = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  const P = await import('./js/modes/park.js');
  out.tokens = ['slide', 'bucket', 'dive', 'wave', 'duck'].map((k) => P.tokensFor(k, 1)).join() + '/' + ['slide', 'bucket', 'dive', 'wave', 'duck'].map((k) => P.tokensFor(k, 5)).join();
  t.start('park'); await t.frames(0.2);
  const pk = g.pk;
  out.machine1 = !!pk.machine; out.startTokens = pk.held; pk.held = 0;
  // Tokens: a click for each.
  const dive = pk.attractions[0]; dive.kind = 'dive';     // (one token since 8.4.4)
  t.played.length = 0; g._pkToken(dive); await new Promise((r) => setTimeout(r, 600));
  out.clicks = t.played.filter((n) => n === 'wp_token').length;
  out.tokenTime = P.PK_TOKEN_TIME; out.held = pk.held; out.completed = pk.completed;
  // A mistake: ten seconds.
  let tl = g.timeLeft; g._pkWhistle(); out.ten = Math.round(tl - g.timeLeft);
  // The machine.
  pk.held = 22; g._pkPlaceMachine();     // (8.4.32: 22, with Mistake forgiven at 7, so the rest goes as before)
  out.machinePlaced = !!pk.machine && pk.attractions.every((a) => Math.hypot(a.pos[0] - pk.machine.pos[0], a.pos[1] - pk.machine.pos[1]) >= P.PK_APART - 0.01);
  await t.frames(0.3);
  out.beacon = !!(pk.machine.voice && pk.machine.voice.busy);
  g.playerPos = [...pk.machine.pos]; await t.frames(0.1);
  out.open = g.state === 'park_machine' && /^Token machine\. You have 22 tokens\. Swipe up and down to choose, double tap to buy, triple tap to leave\. Next attraction easier: 5 tokens\.$/.test(t.last());
  tl = g.timeLeft; await t.frames(2.0); out.clockStops = g.timeLeft === tl;
  g.input('down'); out.item2 = t.last();
  g.input('enter'); out.forgive = [pk.held, pk.forgive, t.last()];
  g.input('down'); g.input('enter'); out.time = [pk.held, Math.round(g.timeLeft - tl), t.last()];
  g.input('enter'); out.poor = [pk.held, t.last()];
  g.input('up'); g.input('up'); g.input('enter'); out.easier = [pk.held, pk.easier];
  g.input('enter'); out.easier2 = pk.easier;
  await new Promise((r) => setTimeout(r, 2500));
  out.coins = t.played.some((n) => /power_up|wp_reward/.test(n)) && t.played.some((n) => /wp_coin|wp_token/.test(n));
  g.input('back'); out.left = [g.state, t.last()];
  g.input('enter'); out.report = t.last();
  // Forgiven: the whistle, no time.
  tl = g.timeLeft; t.played.length = 0; g._pkWhistle(); out.forgiven = [Math.round(tl - g.timeLeft), t.last(), t.played.includes('wp_whistle'), pk.forgive];
  // Easier: the next duck stand has half its ducks; the diving pool more breath.
  const duck = { kind: 'duck', pos: [...g.playerPos], done: false };
  pk.attractions.push(duck); g._pkEnter(duck); out.ducks = [pk.at.total, P.ducksFor(pk.park), pk.easier];
  pk.at = null; g.state = 'park';
  const dv = { kind: 'dive', pos: [...g.playerPos], done: false };
  g._pkEnter(dv); out.breath = [pk.at.breath, pk.easier];
  pk.at = null;
  // (9.1.32) No full reset. Bought time not used goes on to the next park, and no more than that.
  out.rewards = P.PK_MACHINE_REWARDS.map((x) => `${x.key}${x.cost}`).join();
  out.startTime = P.PK_START_TIME;
  g.timeLeft = 123;
  // The score: attractions completed; tokens carry to the next park.
  pk.held = 7; pk.completed = 5; g._pkOpenExit = g._pkOpenExit.bind(g);
  for (const a of pk.attractions) if (!a.done) a.done = true;
  g._pkBegin({ chaos: false, park: 2, count: 4 });
  out.carry = [g.pk.held, g.pk.completed, g.pk.forgive]; out.oneClock = [Math.round(g.timeLeft), !!g.pk.machine].join();
  g.timeLeft = 0.01; await t.frames(0.1);
  out.score = [g.state, g.scores.scores.park_attractions, t.said.filter((s) => /^Closing time\./.test(s)).pop()];
  return out;
});
check(park.tokens === '1,1,1,1,1/1,1,1,1,1', `(8.4.4) one token for every attraction, in every park (${park.tokens})`);
check(park.machine1 && park.startTokens === 5, `(9.1.32, 9.1.33) a token machine in the first park too, and five tokens to start with (${park.startTokens})`);
check(park.clicks === 1 && park.held === 1 && park.completed === 1, `its click (${park.clicks}); held, and the attraction counted`);
check(park.ten === 10, `every mistake costs ten seconds: ${park.ten}`);
check(park.machinePlaced && park.beacon, 'the machine stands apart from the attractions, heard by its own sound');
check(park.open && park.clockStops, 'walked up to: its menu, the tokens held and the first reward; the clock stops');
check(park.item2 === 'Mistake forgiven: 7 tokens.' && park.forgive[0] === 15 && park.forgive[1] === 1 && /^1 mistake forgiven waiting\. 15 tokens left\.$/.test(park.forgive[2]), '(8.4.32) Mistake forgiven, 7 tokens: ' + park.forgive[2]);
check(park.time[0] === 5 && park.time[1] === 60 && /^60 more seconds\. 5 tokens left\.$/.test(park.time[2]), 'Extra time, 10 tokens: sixty seconds: ' + park.time[2]);
check(park.poor[0] === 5 && /^Not enough tokens\. Extra time, 60 seconds needs 10\. You have 5\.$/.test(park.poor[1]), 'too few tokens: it says so: ' + park.poor[1]);
check(park.easier[0] === 0 && park.easier[1] === 1 && park.easier2 === 1, 'Next attraction easier, 5 tokens; with none left, nothing more is bought');
check(park.coins, 'a token going in, and the reward, are heard');
check(park.left[0] === 'park' && park.left[1] === 'Back in the park.', 'a triple tap leaves the machine');
check(/1 mistake forgiven waiting\. 1 easier attraction waiting\./.test(park.report), 'the report names what is waiting: ' + park.report);
check(park.forgiven[0] === 0 && park.forgiven[1] === 'Forgiven.' && park.forgiven[2] && park.forgiven[3] === 0, 'a mistake forgiven: the whistle, Forgiven, no time');
check(park.ducks[0] === Math.ceil(park.ducks[1] / 2) && park.ducks[2] === 0, `easier: the duck stand with half its ducks (${park.ducks[0]} of ${park.ducks[1]})`);
check(park.breath[0] === 15 && park.breath[1] === 0, 'with nothing bought, the diving pool\'s breath is as ever');
check(park.rewards === 'easier5,forgive7,time10', `(9.1.32) three rewards, no full reset (${park.rewards})`);
check(park.tokenTime === 10 && park.startTime === 300 && park.oneClock === '123,true', `(9.1.32) one clock of five minutes for the visit, running on into the next park, which has its own machine (${park.startTime}; ${park.oneClock})`);
check(park.carry[0] === 7 && park.carry[1] === 5 && park.carry[2] === 0, 'tokens held and attractions completed go on to the next park');
check(park.score[0] === 'game_over' && park.score[1] === 5 && /You completed 5 attractions/.test(park.score[2] || ''), 'the score is the attractions completed, on its new board: ' + park.score[2]);

// ------------------------------------------------------------------ Toy Memory's fountain, the voice
const misc = await page.evaluate(async () => {
  const { TM_AMB_LEVEL } = await import('./js/modes/toymemory.js');
  const { AMBIENCE_LEVEL } = await import('./js/modes/ultimate.js');
  const b = window.__el.game.tts.bella;
  const lines = ['Token machine. You have 12 tokens. Swipe up and down to choose, double tap to buy, triple tap to leave. Next attraction easier: 5 tokens.', 'Mistake forgiven: 7 tokens.', 'Extra time, 60 seconds: 10 tokens.', 'Leave the machine.', 'Not enough tokens. Extra time, 60 seconds needs 10. You have 3.', 'Forgiven.', 'Made easier.', 'Back in the park.', '2 mistakes forgiven waiting. 4 tokens left.', '1 easier attraction waiting. 0 tokens left.', '60 more seconds. 5 tokens left.', 'Level 2. 1 of 4 found. 3 tokens. 1 mistake forgiven waiting.'];
  return { tm: TM_AMB_LEVEL, amb: AMBIENCE_LEVEL, voice: lines.map((l) => [l, b.canSay(l)]) };
});
check(misc.tm === 0.68 && misc.amb === 0.8, `Toy Memory's fountain about 15 percent quieter (${misc.tm}), the other backgrounds as they were (${misc.amb})`);
check(misc.voice.every(([, ok]) => ok), 'every line of the token machine is a recording: ' + misc.voice.filter(([, ok]) => !ok).map(([l]) => l).join(' | '));

// ------------------------------------------------------------------ (8.4.7) attractions of a kind out of step; the machine louder
const step = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t;
  const P = await import('./js/modes/park.js');
  t.start('park'); await t.frames(0.3);
  const pk = g.pk;
  for (const a of pk.attractions) if (a.voice) a.voice.stop();
  pk.attractions = [];
  g._pkLayout(['duck', 'duck', 'dive', 'dive', 'wave', 'wave', 'bucket', 'bucket']);
  const of = (k) => pk.attractions.filter((a) => a.kind === k);
  const [d1, d2] = of('duck');
  const len = g.audio.entries.get('wp_organ').dry.frames / 44100;
  const ph = [g._pkLoopPhase(d1, 'wp_organ'), g._pkLoopPhase(d2, 'wp_organ')];
  const gap = Math.abs(((ph[1] - ph[0]) % len + len) % len - len / 2);
  const [v1, v2] = of('dive'); const [w1, w2] = of('wave'); const [b1, b2] = of('bucket');
  return {
    organ: gap < 0.01,
    dive: Math.abs(Math.abs(v2.t - v1.t) - P.PK_BOARD_EVERY / 2) < 0.01,
    wave: Math.abs(Math.abs(w2.call - w1.call) - P.PK_WAVE_CALL / 2) < 0.01,
    bucket: Math.abs(b2.t - b1.t) > 1,
    gain: P.PK_MACHINE_GAIN === 1.0,
  };
});
check(step.organ && step.dive && step.wave && step.bucket, `(8.4.7) two attractions of a kind call out of step: ${JSON.stringify(step)}`);
check(step.gain, '(8.4.7) the token machine is as loud as the duck stand\'s organ');

// ------------------------------------------------------------------ (8.4.5) the Water Park's board reset
const reset = await page.evaluate(async () => {
  const S = await import('./js/storage.js');
  const marks = { ...S.BOARD_RESETS }; delete marks.park_attractions;
  const stale = S.staleBoards({ boardResets: marks });
  const sc = { park_attractions: 14, cursed: 30 }; const st = { time: { park: 600 }, runs: { park: 3 } };
  S.clearBoards(sc, st, stale);
  return { mark: S.BOARD_RESETS.park_attractions, stale: stale.join(), after: [sc.park_attractions, sc.cursed, st.time.park, st.runs.park].join() };
});
check(reset.mark >= Date.UTC(2026, 11, 20, 12, 0, 0) && reset.stale === 'park_attractions' && reset.after === '0,30,600,3', `(8.4.5, 9.1.32) the Water Park's board is reset for every player, the score only (${reset.after})`);

check(errors.length === 0, 'no errors in the page' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
