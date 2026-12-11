// Web 9.0.11 (Russell, 11 December 2026): in Ultimate Mode's cursed parks (and a Chaos world's) the shot
// is your laser, as in the wizard's final round, not the lightning pistol; and the lightning pistol rings
// in the room's echo as the laser does, in The Cursed Park, Wizard, and both as stages of Chaos.
// Run: serve the site folder (python3 -m http.server 8765), then
//   node --import ./tests/github-stub.mjs tests/web9011.mjs http://localhost:8765
// It cannot hear: whether the echo sounds right is for a person with headphones.

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 120000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');

await page.evaluate(() => {
  const g = window.__el.game;
  const t = window.__t = { played: [], voices: [] };
  const p = g.audio.play.bind(g.audio);
  g.audio.play = (n, ...r) => { const v = p(n, ...r); t.played.push(n); t.voices.push([n, v]); return v; };
  t.start = (key) => { if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); } g.menuIndex = g._menuGoto(key); g.input('enter'); g.frame(1 / 30); };
  // Fire once, ready to: what was played, and whether it rings in the room (an echo branch of its own).
  t.fire = () => {
    const cp = g.cp;
    cp.under = null; cp.inPark = false; if (cp.fight) cp.fight.starting = false; cp.shots = 5;
    t.played.length = 0; t.voices.length = 0;
    g._cpFire();
    const shot = t.voices.find(([n]) => n === 'cp_crackle' || n === 'laser');
    // The laser, played the same way in the same room, for comparison.
    const laser = g.audio.play('laser', { volume: 0.0 });
    const out = { name: shot && shot[0], room: g.audio.room, wet: !!(shot && shot[1] && shot[1].wet), laserWet: !!(laser && laser.wet) };
    if (laser) laser.stop();
    return out;
  };
  g.scores.settings.turnTold = true;
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- the lightning pistol's echo
const pistol = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  g.startCursedPark(); for (let i = 0; i < 10; i++) g.frame(1 / 30);
  out.cursed = g.cp ? t.fire() : 'no run';
  // Without its rule (as before 9.0.11) the same shot was dry.
  const { RULES } = await import('./js/sound-rules.js');
  const keep = [RULES.ROOMS.cp_crackle, RULES.FAMILY.cp_crackle];
  delete RULES.ROOMS.cp_crackle; delete RULES.FAMILY.cp_crackle;
  out.before = t.fire();
  [RULES.ROOMS.cp_crackle, RULES.FAMILY.cp_crackle] = keep;
  t.start('battle'); // Battle's menu: Wizard is its sub mode
  g.startWizard(); for (let i = 0; i < 10; i++) g.frame(1 / 30);
  out.wizard = g.cp ? t.fire() : 'no run';
  t.start('chaos'); for (let i = 0; i < 3; i++) g.frame(1 / 30);
  for (const k of ['cursed', 'wizard']) {
    g.chaosNext = k; g._chaosClearEverything(); g._setupChaosLevel(); g.frame(1 / 30);
    out['chaos_' + k] = g.cp ? t.fire() : 'no stage';
  }
  return out;
});
check(pistol.before && pistol.before.name === 'cp_crackle' && !pistol.before.wet, `without its echo rule the pistol is dry, as it was before (${JSON.stringify(pistol.before)})`);
delete pistol.before;
for (const [where, r] of Object.entries(pistol)) {
  check(r && r.name === 'cp_crackle' && r.room && r.wet && r.laserWet, `${where}: the lightning pistol rings in the room's echo (${r.room}), as the laser does there (${JSON.stringify(r)})`);
}

// ---------------------------------------------------------------- Ultimate's cursed parks: the laser
const ult = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  const play = (chaos) => {
    const u = g.ut;
    const a = u.world.areas.find((x) => x.kind === 'cursed');
    if (!a) return 'no cursed park';
    const [cx, cy] = a.floorCells[Math.floor(a.floorCells.length / 2)];
    g.playerPos = [cx * 3, cy * 3]; u.area = a; u.place = 'world'; u.sub = null; u.ammo = 5;
    for (const c of u.cases) { if (c.voice) c.voice.stop(); } u.cases = [];     // (a glass case beside you takes the attack first)
    g._utRefreshRooms(); g._utListenerMix();
    t.played.length = 0; t.voices.length = 0;
    g.input('space');
    const v = (t.voices.find(([n]) => n === 'laser') || [])[1];
    return { laser: t.played.includes('laser'), pistol: t.played.includes('cp_crackle'), ammo: u.ammo, wet: !!(v && v.wet), chaos, phase: u.phase, state: g.state, heard: t.played.slice(0, 6) };
  };
  g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu();
  g.utKinds = ['event', 'battle', 'cursed'];
  g.menuIndex = g._menuGoto('ultimate'); g.input('enter');
  for (let i = 0; i < 10; i++) g.frame(1 / 30);
  out.ultimate = play(false);
  g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu();
  g.utKinds = ['event', 'cursed'];
  g._chaosPickNext = () => 'ultimate';
  g.menuIndex = g._menuGoto('chaos'); g.input('enter');
  for (let i = 0; i < 90 && !(g.ut && g.ut.chaos); i++) g.frame(1 / 30);
  g.timeLeft = 9999; g.towerHp = 100000;
  out.chaosWorld = g.ut && g.ut.chaos ? play(true) : 'no world';
  return out;
});
for (const [where, r] of Object.entries(ult)) {
  check(r && r.laser && !r.pistol && r.ammo === 4 && r.wet, `${where}: a cursed park's shot is your laser, not the lightning pistol, ringing in the park's echo, and costs one shot (${JSON.stringify(r)})`);
}

check(errors.length === 0, 'no errors in the page' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
await browser.close();
process.exit(failures ? 1 : 0);
