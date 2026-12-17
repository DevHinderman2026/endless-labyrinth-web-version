// Web 9.1.22 (Russell, 16 December 2026): "apply the same rule to chaos mode that when a character is speaking,
// the clock stops". The chaos clock waits while a Chaos museum's character introduces themselves or tells a
// memory's story, and while the wizard speaks in a Chaos Wizard or Spell Dodge stage. No score is reset.
// Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/web9122.mjs http://localhost:8790

import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const base = process.argv[2] || 'http://localhost:8790';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const ST = await import(pathToFileURL(path.resolve('js/storage.js')).href);
check(ST.BOARD_RESETS.chaos >= Date.UTC(2026, 11, 10, 20, 45, 0)     // (9.1.22 reset nothing; 9.1.25 reset Chaos's board for the caves' bombs)
   && ST.BOARD_RESETS.museum === Date.UTC(2026, 11, 7, 9, 10, 0), 'no score is reset: Chaos\'s and The Museum\'s boards keep their marks');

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
  const out = {};
  g.startChaos();
  for (let i = 0; i < 10; i++) g.frame(0.05);
  // A Chaos museum: its character introduces themselves as it begins.
  g._stopRunSounds(); g.state = 'museum'; g._chaosSetupMuseum();
  for (let i = 0; i < 400 && !g._muStoryTalking(); i++) { g.frame(0.05); await sleep(5); }
  out.museumTalking = g._muStoryTalking();
  let t0 = g.timeLeft;
  for (let i = 0; i < 20 && g._muStoryTalking(); i++) { g.frame(0.05); await sleep(5); }
  out.museumHeld = Math.round((t0 - g.timeLeft) * 100) / 100;
  // ... and once the story is done, the chaos clock runs again.
  const sp = g.mu.speaker; sp.queue = []; sp.line = null; if (sp.voice) { try { sp.voice.stop(); } catch (e) { /* gone */ } sp.voice = null; } sp.until = 0;
  t0 = g.timeLeft;
  for (let i = 0; i < 20; i++) g.frame(0.05);
  out.museumRuns = Math.round((t0 - g.timeLeft) * 100) / 100;
  // A Chaos Spell Dodge stage: the wizard's opening words.
  g._stopRunSounds(); g.chaosDodgeCount = 0; g.state = 'spell_dodge'; g._chaosSetupDodge();
  g.frame(0.05);
  out.wizardTalking = g._cpWizardTalking();
  t0 = g.timeLeft;
  for (let i = 0; i < 20 && g._cpWizardTalking(); i++) { g.frame(0.05); await sleep(5); }
  out.wizardHeld = Math.round((t0 - g.timeLeft) * 100) / 100;
  for (let i = 0; i < 400 && g._cpWizardTalking(); i++) { g.frame(0.05); await sleep(10); }
  t0 = g.timeLeft;
  for (let i = 0; i < 20; i++) g.frame(0.05);
  out.wizardRuns = Math.round((t0 - g.timeLeft) * 100) / 100;
  g._stopRunSounds(); g.runId += 1; g.cp = null; g.mu = null; g.chaosMode = false; g.state = 'menu';
  return out;
});
console.log(JSON.stringify(r));
check(r.museumTalking && r.museumHeld === 0, `a Chaos museum: the chaos clock waits while the character introduces themselves (${r.museumHeld} s gone)`);
check(r.museumRuns > 0.9, `... and runs again once the story is done (${r.museumRuns} s in a second)`);
check(r.wizardTalking && r.wizardHeld === 0, `a Chaos Spell Dodge stage: the chaos clock waits while the wizard speaks (${r.wizardHeld} s gone)`);
check(r.wizardRuns > 0.9, `... and runs again once he has finished (${r.wizardRuns} s in a second)`);
check(errors.length === 0, `no page errors ${errors.slice(0, 2).join(' | ')}`);
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
