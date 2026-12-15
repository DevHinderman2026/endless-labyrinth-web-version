// Web 9.0.12 (Russell, 11 December 2026): in a fight with the wizard, his chant begins the moment he has
// finished a line, after his opening line and after any line mid-fight, with no quiet seconds between in
// which a shot could send him away before it began. Wizard, The Cursed Park, both in Chaos, and Ultimate's
// final round all fight him with the same code (cursedpark.js _cpUpdateFight); Wizard and a Chaos Wizard
// stage are checked here.
// Run: serve the site folder (python3 -m http.server 8765), then
//   node --import ./tests/github-stub.mjs tests/web9012.mjs http://localhost:8765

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

const r = await page.evaluate(async () => {
  const g = window.__el.game;
  const frames = async (sec) => { for (let i = 0; i < Math.round(sec * 30); i++) { g.frame(1 / 30); if (i % 15 === 14) await new Promise((res) => setTimeout(res, 0)); } };
  // Frames until his line is over (it may be a recording, heard in real time), then the frames until his chant.
  const afterLine = async (f) => {
    for (let i = 0; i < 400 && g._cpWizardTalking(); i++) { g.frame(1 / 30); await new Promise((res) => setTimeout(res, 10)); }
    let n = 0;
    while (!f.cast && n < 120 && !g._cpWizardTalking() && !(f.hidden > 0)) { g.frame(1 / 30); n += 1; }
    return { talking: g._cpWizardTalking(), frames: f.cast ? n : -1, hidden: f.hidden };
  };
  const fight = async (label) => {
    const cp = g.cp; const f = cp && cp.fight;
    if (!f) return { label, none: true };
    f.distractIn = 1e9;
    const out = { label };
    // His opening line: the frame it ends, he appears and his chant begins.
    out.opening = await afterLine(f);
    out.openingCast = !!f.cast;
    // Clear that chant away, and have him speak mid-fight, a chant due all the while.
    f.cast = null; if (cp.incant && cp.incant.voice) { cp.incant.voice.stop(); cp.incant = null; }
    f.hidden = 0; f.castIn = 2.0;
    g._cpWizardSay('taunt', { delay: 0 });     // (his duel lines: Wizard's taunts)
    await frames(0.2);
    out.heldWhileTalking = g._cpWizardTalking() ? !f.cast : 'no line';
    out.mid = await afterLine(f);
    return out;
  };
  const res = {};
  g.startWizard(); await frames(0.1);
  res.wizard = await fight('Wizard');
  g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu();
  g.menuIndex = g._menuGoto('chaos'); g.input('enter'); await frames(0.1);
  g.chaosNext = 'wizard'; g._chaosClearEverything(); g._setupChaosLevel(); g.frame(1 / 30);
  res.chaos = await fight('Chaos wizard stage');
  return res;
});
for (const k of ['wizard', 'chaos']) {
  const x = r[k];
  // (9.1.9, Russell, 14 December 2026) After his opening line, one second of quiet first (CP_OPEN_QUIET): 30 frames.
  check(x && x.openingCast && x.opening.frames >= 28 && x.opening.frames <= 31, `${x && x.label}: his opening line done, his first chant begins one second later (9.1.9; at once until then) (${JSON.stringify(x && x.opening)})`);
  check(x && x.heldWhileTalking === true && x.mid.frames >= 0 && x.mid.frames <= 1, `${x && x.label}: no chant while he speaks mid-fight, and it begins the moment his line is done (${JSON.stringify(x && { held: x.heldWhileTalking, mid: x.mid })})`);
}
check(errors.length === 0, 'no errors in the page' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
await browser.close();
process.exit(failures ? 1 : 0);
