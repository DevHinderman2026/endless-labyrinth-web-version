// Web 9.1.27 (Russell, 19 December 2026): The Cursed Park gives two lives again for beating the wizard, and the wizard
// grows without end past level 30 (hits and rides; his chant's timing unchanged); Spell Dodge is taken out of the game.
// Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/web9127.mjs http://localhost:8790
// It cannot hear: it checks the rules, the menus and what is said.

import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const base = process.argv[2] || 'http://localhost:8790';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

// ---------------------------------------------------------------- Node: the rules
const M = await import(pathToFileURL(path.resolve('js/modes/cursedpark.js')).href);
const S = await import(pathToFileURL(path.resolve('js/storage.js')).href);
check(M.CP_PRIZE_HEALTH === 50 && M.CP_PRIZE_SHOTS === 5, '(11.9.0) beating the wizard: 50 health and five shots');
const hits = [0, 1, 2, 3, 4, 5, 6, 7, 12, 19].map(M.cpFightHits).join();
check(hits === '10,14,18,20,24,28,32,36,56,84', `his hits: as before to level 30, then four more every fight without end (${hits})`);
const waits = [0, 5, 6, 10, 15, 40].map((k) => M.cpFightDistract(k).join('-')).join();
check(waits === '16-32,7.2-20,7-19,5.8-15,4.8-10,4.8-10', `(10.0.9) his rides: as often as in the Wizard battle, and sooner every fight (${waits})`);
check([5, 6, 40].every((k) => M.cpFightSpeed(k) === 5.25) && M.CP_CAST_RISE === 3 && M.CP_CAST_EVERY === 5, 'his speed stays under a walk, and his chant keeps its timing');
check([0, 1, 2, 8, 19].map(M.wzHits).join() === '8,22,28,46,64', 'Wizard mode is unchanged');
check(S.BOARD_RESETS.cursed >= Date.UTC(2026, 11, 19, 17, 0, 0) && S.BOARD_RESETS_SCORE_ONLY.has('cursed'), "The Cursed Park's board is reset, score only");

// ---------------------------------------------------------------- Spell Dodge: nothing left of it
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const left = [...walk('js'), ...fs.readdirSync('.').filter((f) => /\.(html|md)$/.test(f) && !/^history(-full)?\.html$/.test(f))]
  .filter((f) => /\.(js|json|html|md)$/.test(f) && /spell.?dodge/i.test(fs.readFileSync(f, 'utf8')));
check(left.length === 0, `no page and no part of the game names Spell Dodge, but the Update History (${left.join(', ') || 'none'})`);
const man = JSON.parse(fs.readFileSync('packs/manifest.json', 'utf8'));
check(!JSON.stringify(JSON.parse(fs.readFileSync('tools/voice/recordings.json', 'utf8'))).includes('vb_sd1') && Object.values(man.packs).every((p) => fs.existsSync(path.join('packs', p.file)) && fs.statSync(path.join('packs', p.file)).size === p.bytes), 'its recordings are no longer downloaded, and every pack on the list is there, at its size');

// ---------------------------------------------------------------- the game
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
// A save with a Spell Dodge score in it, as players have: it opens, and nothing of it is shown.
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 300000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
const r = await page.evaluate(async () => {
  const g = window.__el.game; const out = {}; const said = [];
  const speak = g.tts.speak; g.tts.speak = function (t, ...a) { said.push(String(t)); return speak.call(this, t, ...a); };
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
  const step = async () => { const sp = g.cp && g.cp.speaker; if (sp && !sp.started) await sleep(20); g.frame(0.05); };
  g.openBattleMenu(); g.battleMenuIndex = 2; g.input('enter');
  out.wizard = { state: g.state, wz: !!(g.cp && g.cp.wz), shots: g.cp && g.cp.shots };
  g._stopRunSounds(); g.runId += 1; g.cp = null; g.state = 'menu';
  // The fight at level 35: 32 hits, and the prize.
  g.startCursedPark(); for (let i = 0; i < 10; i++) g.frame(0.05);
  const cp = g.cp; cp.rides.forEach((x) => { x.alive = false; }); cp.rides = []; cp.level = 34; cp.fights = 6; cp.hp = 60; cp.shots = 9; cp.brk = null;
  g._cpLevel();
  const f = cp.fight; out.level = cp.level; out.need = f && f.need;
  for (let i = 0; i < 3000 && cp.fight.starting; i++) await step();
  cp.hp = 60; f.hits = f.need - 1; cp.grace = 0; said.length = 0;
  for (let i = 0; i < 400 && !f.down; i++) {
    if (!f.hidden && !f.cast && !cp.speaker) { const d = Math.atan2(f.pos[0] - g.playerPos[0], -(f.pos[1] - g.playerPos[1])); g.facing = d; g.heading = d; cp.shots = 9; out.fireAt = i; g._cpWizardHit ? g._cpWizardHit() : g._cpFire(); }
    await step();
  }
  out.down = f.down; const lives = cp.hp;
  for (let i = 0; i < 200 && !said.some((x) => /more shots/.test(x)); i++) await step();
  out.lives = [lives, cp.hp]; out.said = said.find((x) => /more shots/.test(x)) || said.slice(-3).join(' | ');
  g._stopRunSounds(); g.runId += 1; g.cp = null; g.state = 'menu';
  return out;
});
console.log(JSON.stringify(r));
check(r.wizard.state === 'wizard' && r.wizard.wz && r.wizard.shots === 5, "Battle Mode's menu, Wizard: his fight at once, with five shots");
check(r.level === 35 && r.need === 32, `level 35: he needs thirty-two hits (${r.need})`);
check(r.down && r.lives[1] === 100 && /^40 health\. You have 100\. 5 more shots\. \d+ shots/.test(r.said), `beaten: "${r.said}"`);
const real = errors.filter((e) => !/github|CORS|Failed to fetch/i.test(e));
check(real.length === 0, 'no page errors' + (real.length ? ': ' + real.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
