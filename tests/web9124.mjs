// Web 9.1.24 (Russell, 17 December 2026): "for the wizard, dodge spell mode, when you reach a milestone, everything
// should pause for about two seconds. The wizard should speak his line and then reappear somewhere else." He chose
// the order: he vanishes with his crack, two seconds of quiet, his milestone line, then he reappears elsewhere.
// Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/web9124.mjs http://localhost:8790
// It cannot hear: it checks what plays, where he is and when he chants.

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8790';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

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
  const CP = await import('./js/modes/cursedpark.js');
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
  const shots = []; const shot = g._cpShot; g._cpShot = function (name, pos, ...rest) { shots.push([name, pos ? [...pos] : null, g.cp ? g.cp.t || 0 : 0]); return shot.call(this, name, pos, ...rest); };
  const step = async () => { const sp = g.cp && g.cp.speaker; if (sp && !sp.started) await sleep(30); g.frame(0.05); };
  const dodge = () => {
    const f = g.cp && g.cp.fight;
    if (f && f.cast && Math.hypot(f.cast.target[0] - g.playerPos[0], f.cast.target[1] - g.playerPos[1]) < 10) {
      const p = g.playerPos; const t = f.cast.target; const away = p[0] >= 0 ? -1 : 1;
      g.playerPos = [Math.max(-30, Math.min(30, t[0] + away * 12)), t[1]];
    }
  };
  const out = {};
  g.openBattleMenu();
  g.battleMenuIndex = 2; g.input('enter');
  g.input('down'); g.input('enter');
  for (let i = 0; i < 20; i++) await step();
  // Past his opening line and into the fight.
  for (let i = 0; i < 4000 && g.cp.fight.starting; i++) await step();
  g.cp.sd.dodged = 9; g.cp.score = 9;
  for (let i = 0; i < 4000 && g.cp.sd.dodged < 10; i++) { dodge(); await step(); }
  const f = g.cp.fight;
  const crack = CP.CP_CRACK ? g._cpName(CP.CP_CRACK) : null;
  const atMilestone = shots.length;
  out.vanished = shots.slice(-3).some((s) => s[0] === crack) && f.starting && !f.aura;
  out.line = g.cp.speaker && g.cp.speaker.ln.id;
  out.quiet = g.cp.speaker && !g.cp.speaker.started && Math.abs(g.cp.speaker.delay - CP.SD_MILESTONE_QUIET) < 0.06;
  const newPos = [...f.pos];
  // The two quiet seconds and his line: no chant, no aura, no footsteps, no crack, until he has finished.
  let chanted = false; let aura = false; let early = false; let t = 0; let lineStarted = null; const clock0 = g.cp.clock;
  for (let i = 0; i < 4000 && f.starting; i++) {
    await step(); t += 0.05;
    if (f.cast) chanted = true;
    if (f.aura && f.starting) aura = true;
    if (lineStarted === null && g.cp.speaker && g.cp.speaker.started) lineStarted = g.cp.clock - clock0;
    if (shots.length > atMilestone && f.starting) { early = true; out.earlyShot = out.earlyShot || shots[shots.length - 1][0]; }
    if (aura && !out.auraAt) out.auraAt = t;
  }
  out.lineStarted = lineStarted;
  out.noChant = !chanted && !aura && !early;
  out.lineAfterQuiet = lineStarted !== null && lineStarted >= CP.SD_MILESTONE_QUIET - 0.1;
  // He reappears, with his crack, where he was placed: somewhere new.
  const back = shots.slice(atMilestone);
  out.reappeared = back.length >= 1 && back[0][0] === crack && Math.hypot(back[0][1][0] - newPos[0], back[0][1][1] - newPos[1]) < 0.01;
  out.castIn = f.castIn;
  out.openQuiet = Math.abs(f.castIn - CP.CP_OPEN_QUIET) < 0.06;
  // And a second later his next chant.
  for (let i = 0; i < 40 && !f.cast; i++) await step();
  out.chantsAgain = !!f.cast;
  return out;
});
check(r.vanished, 'at the milestone he vanishes with his crack, and his aura stops');
check(r.line && /dodge_milestone/.test(r.line) && r.quiet, `his milestone line waits two seconds (${r.line})`);
check(r.noChant, 'until his line is done: no chant, no aura, no other sound of his');
check(r.lineAfterQuiet, `his line begins after the two quiet seconds (${r.lineStarted} s of the game's clock)`);
check(r.reappeared, 'when his line ends he reappears, with his crack, somewhere else');
check(r.openQuiet && r.chantsAgain, `his next chant begins a second later (${r.castIn})`);
check(errors.length === 0, `no page errors: ${errors.slice(0, 3).join(' | ')}`);
await browser.close();
console.log(failures ? `${failures} FAILED` : 'All passed.');
process.exit(failures ? 1 : 0);
