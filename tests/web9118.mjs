// Web 9.1.18 (Russell, 16 December 2026): Spell Dodge, Wizard's second mode; its Chaos stage; his new lines.
// Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/web9118.mjs http://localhost:8790
// It cannot hear: it checks what plays, what is counted and what is said.

import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const base = process.argv[2] || 'http://localhost:8790';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

// ---------------------------------------------------------------- Node: the rules and the recordings
const CP = await import(pathToFileURL(path.resolve('js/modes/cursedpark.js')).href);
const a0 = CP.sdAt(0); const a10 = CP.sdAt(5); const a20 = CP.sdAt(15);     // (9.1.21: the peak at the fifth milestone)
check(a0.rise === 3 && a0.every === 6 && a0.speed === 3 && a10.rise === 1.5 && a10.every === 3 && a10.speed === 5.25,
  'Spell Dodge grows harder by milestone: incantation 3 to 1.5 s, bolts 6 to 3 s apart, circling 3 to 5.25, by the fifth (9.1.21)');
// (9.1.20) ... and keeps tightening without end, toward a 0.8 s incantation and a bolt every 1.5 s.
const a50 = CP.sdAt(50);
check(a20.rise < a10.rise && a20.every < a10.every && CP.sdAt(16).rise <= a20.rise && a50.rise >= 0.8 && a50.rise < 0.85 && a50.every >= 1.5 && a50.every < 1.6,
  `(9.1.20) after the tenth milestone it keeps tightening, toward 0.8 and 1.5 seconds (${a20.rise}, ${a20.every}; ${a50.rise}, ${a50.every})`);
const ST = await import(pathToFileURL(path.resolve('js/storage.js')).href);
check(ST.BOARD_RESETS.spelldodge > Date.UTC(2026, 11, 16, 14, 0, 0) && ST.BOARD_RESETS_SCORE_ONLY.has('spelldodge'), '(9.1.20) Spell Dodge\'s board is reset for every player, the score only');
const L = CP.WIZARD_DUEL_LINES;
check(L.dodge_open.length === 2 && L.dodge_milestone.length === 3 && L.dodge_hit.length === 2 && L.dodge_final.length === 4, 'his eleven new lines, as Russell chose them');
const man = JSON.parse(fs.readFileSync('packs/manifest.json', 'utf8'));
const pack = fs.readFileSync(path.join('packs', man.packs['cursed-voice'].file));
const hl = pack.readUInt32LE(8); const header = JSON.parse(pack.subarray(12, 12 + hl).toString('utf8'));
const names = new Set(header.entries.map((e) => e.name));
const want = Object.entries(L).flatMap(([t, list]) => list.map((_, i) => `vc_wizard.duel.${t}.${i + 1}`));
check(want.every((n) => names.has(n)), `every one of his duel lines, the new ones too, is recorded in his voice pack (${header.entries.length} recordings)`);

// ---------------------------------------------------------------- the real game
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 300000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
const r = await page.evaluate(async () => {
  const g = window.__el.game;
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
  const said = []; const speak = g.tts.speak.bind(g.tts); g.tts.speak = (t, o) => { said.push(String(t)); return speak(t, o); };
  const played = []; const play = g.audio.play.bind(g.audio); g.audio.play = (n, o) => { played.push(n); return play(n, o); };
  const out = {};
  // (His recordings are decoded on the device's own time: a line waits for it, up to 2.5 real seconds, and he
  // never chants while a line is waiting. The test's frames run far faster than real time, so it waits too.)
  const step = async () => { const sp = g.cp && g.cp.speaker; if (sp && !sp.started) await sleep(30); g.frame(0.05); };
  const frames = async (secs, each) => { for (let t = 0; t < secs; t += 0.05) { if (each) each(); await step(); } };
  const dodge = () => {
    const f = g.cp && g.cp.fight;
    if (f && f.cast && Math.hypot(f.cast.target[0] - g.playerPos[0], f.cast.target[1] - g.playerPos[1]) < 10) {
      const p = g.playerPos; const t = f.cast.target; const away = p[0] >= 0 ? -1 : 1;
      g.playerPos = [Math.max(-30, Math.min(30, t[0] + away * 12)), t[1]];
    }
  };
  // The menus: Battle Mode > Wizard > Battle / Spell Dodge.
  g.openBattleMenu();
  g.battleMenuIndex = 2; g.input('enter');
  out.wizardMenu = [g.state, said.slice(-1)[0]];
  g.input('down'); out.second = said.slice(-1)[0];
  g.input('enter');
  for (let i = 0; i < 20; i++) await step();
  const cp = g.cp;
  out.start = { state: g.state, sd: !!(cp && cp.sd), lives: cp && cp.lives, shots: cp && cp.shots, line: cp && cp.speaker && cp.speaker.ln.id };
  // No pistol.
  const crackles = played.length; g.input('space'); out.pistol = [g.cp.shots, played.length - crackles];
  // A minute of dodging: bolts dodged counted, no rides, no cartridges.
  await frames(70, dodge);
  out.minute = { dodged: g.cp.sd.dodged, lives: g.cp.lives, rides: g.cp.rides.length, carts: g.cp.carts.length, m: g.cp.sd.m, score: g.cp.score };
  // Ten dodged: a milestone, his line, a shorter incantation.
  if (g.cp.sd.dodged < 10) { g.cp.sd.dodged = 9; g.cp.score = 9; }
  const mBefore = g.cp.sd.m; const target = g.cp.sd.dodged + (10 - (g.cp.sd.dodged % 10));
  for (let i = 0; i < 4000 && g.cp.sd.dodged < target; i++) { dodge(); await step(); }
  out.milestone = { m: g.cp.sd.m - mBefore, line: g.cp.speaker && g.cp.speaker.ln.id, rise: g._cpRise() };
  // (9.1.20) A shorter chant is the end of his Battle chant: it starts that far into the recording, at that loudness.
  g.cp.sd.m = 5;     // (9.1.21: the peak, a 1.5-second chant)
  for (let i = 0; i < 2000 && !(g.cp.fight && g.cp.fight.cast); i++) await step();
  const inc = g.cp.incant;
  out.chant = inc ? { t: Math.round(inc.t * 100) / 100, len: Math.round(inc.len * 100) / 100, rise: g._cpRise() } : null;
  for (let i = 0; i < 200 && g.cp.fight && g.cp.fight.cast; i++) { dodge(); await step(); }
  g.cp.sd.m = 1;
  // The third milestone: an extra life; at five lives none.
  g.cp.sd.m = 2; g.cp.sd.dodged = 29; g.cp.lives = 3;
  for (let i = 0; i < 4000 && g.cp.sd.dodged < 30; i++) { dodge(); await step(); }
  out.life30 = g.cp.lives;
  g.cp.sd.m = 5; g.cp.sd.dodged = 59; g.cp.lives = 5;
  for (let i = 0; i < 4000 && g.cp.sd.dodged < 60; i++) { dodge(); await step(); }
  out.life60 = g.cp.lives;
  // A bolt that hits: a life, and his gloat.
  g.cp.lives = 2; g.cp.grace = 0;
  for (let i = 0; i < 4000 && g.cp.lives === 2; i++) await step();
  for (let i = 0; i < 40; i++) await step();
  out.hit = { lives: g.cp.lives, line: g.cp.speaker && g.cp.speaker.ln.id };
  // The last life: his final words, then Game Over with the score.
  for (let i = 0; i < 60; i++) await step();
  g.cp.grace = 0;
  for (let i = 0; i < 4000 && !(g.cp.sd && g.cp.sd.ending); i++) await step();
  out.finalLine = g.cp.speaker && g.cp.speaker.ln.id;
  for (let i = 0; i < 400 && g.state === 'spell_dodge'; i++) await step();
  out.end = { state: g.state, dodged: g.scores.scores.spelldodge, said: said.slice(-3).join(' | '), board: g.scores.scores.spelldodge };
  if (g.state === 'game_over') g.input('enter');
  for (let i = 0; i < 20; i++) g.frame(0.05);
  // Wizard's Battle is unchanged: its own state, five shots, no Spell Dodge.
  g.state = 'menu'; g.openBattleMenu(); g.battleMenuIndex = 2; g.input('enter'); g.input('enter');
  for (let i = 0; i < 10; i++) g.frame(0.05);
  out.battle = { state: g.state, sd: !!(g.cp && g.cp.sd), shots: g.cp && g.cp.shots, lives: g.cp && g.cp.lives };
  g._stopRunSounds(); g.runId += 1; g.cp = null; g.state = 'menu';
  // Chaos: a Spell Dodge stage, five dodges, ten seconds each, then the exit.
  g.startChaos();
  for (let i = 0; i < 20; i++) g.frame(0.05);
  g._stopRunSounds();
  g.chaosDodgeCount = 0; g.state = 'spell_dodge'; g._chaosSetupDodge();
  for (let i = 0; i < 10; i++) g.frame(0.05);
  out.chaos = { state: g.state, need: g.cp.sd.need, chaos: g.cp.chaos };
  let gained = 0; const add = g._chaosAddTime.bind(g); g._chaosAddTime = (s) => { gained += s; return add(s); };
  g.timeLeft = 300; let dodges = 0;
  for (let i = 0; i < 6000 && !g.cp.exit; i++) { dodge(); await step(); dodges = g.cp.sd.dodged; }
  delete g._chaosAddTime;
  out.chaos.dodged = dodges; out.chaos.exit = !!g.cp.exit; out.chaos.timeGain = gained;
  g._stopRunSounds(); g.runId += 1; g.cp = null; g.chaosMode = false; g.state = 'menu';
  return out;
});
console.log(JSON.stringify(r));
check(r.wizardMenu[0] === 'wizard_menu' && /^Wizard\..*Battle$/.test(r.wizardMenu[1]) && r.second === 'Spell Dodge', `Battle Mode > Wizard offers Battle and Spell Dodge (${r.wizardMenu[1]} / ${r.second})`);
check(r.start.state === 'spell_dodge' && r.start.sd && r.start.lives === 3 && r.start.shots === 0 && /dodge_open/.test(r.start.line || ''), `Spell Dodge starts with three lives, no shots, and his opening challenge (${JSON.stringify(r.start)})`);
check(r.pistol[0] === 0 && r.pistol[1] === 0, 'no pistol: a two-finger tap does nothing');
check(r.minute.dodged >= 8 && r.minute.lives === 3 && r.minute.rides === 0 && r.minute.carts === 0 && r.minute.score === r.minute.dodged,
  `a minute of dodging: bolts counted, no life lost, no rides, no cartridges (${JSON.stringify(r.minute)})`);
check(r.milestone.m === 1 && /dodge_milestone/.test(r.milestone.line || '') && r.milestone.rise < 3, `ten dodged: a milestone, his line, a shorter incantation (${JSON.stringify(r.milestone)})`);
check(r.chant && r.chant.len === 3 && Math.abs(r.chant.t - (3 - r.chant.rise)) < 0.15 && r.chant.rise === 1.5, `(9.1.20) a 1.5-second chant starts 1.5 seconds into his chant, so it ends where his Battle chant ends (${JSON.stringify(r.chant)})`);
check(r.life30 === 4 && r.life60 === 5, `the third milestone gives a life; at five, none (${r.life30}, ${r.life60})`);
check(r.hit.lives === 1 && /dodge_hit|\.taunt\./.test(r.hit.line || ''), `a bolt that hits costs a life, and he gloats (${JSON.stringify(r.hit)})`);
check(/dodge_final/.test(r.finalLine || ''), `the last life: his final words (${r.finalLine})`);
check(r.end.state === 'game_over' && new RegExp(`You dodged ${r.end.dodged} of the wizard's bolts`).test(r.end.said) && r.end.dodged >= 60, `Game Over says the bolts dodged, on its own board (${r.end.said.slice(0, 90)}; board ${r.end.board})`);
check(r.battle.state === 'wizard' && !r.battle.sd && r.battle.shots === 5 && r.battle.lives === 3, `Wizard's Battle is as it was (${JSON.stringify(r.battle)})`);
check(r.chaos.state === 'spell_dodge' && r.chaos.need === 5 && r.chaos.chaos && r.chaos.dodged === 5 && r.chaos.exit && r.chaos.timeGain === 50,
  `Chaos: five dodges, ten seconds each, then the exit (${JSON.stringify(r.chaos)})`);
check(errors.length === 0, `no page errors ${errors.slice(0, 2).join(' | ')}`);
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
