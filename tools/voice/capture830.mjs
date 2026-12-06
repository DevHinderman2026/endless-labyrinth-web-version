// The lines web 8.3.0 added to a run, said by script (the Water Park's token machine and its rewards,
// The Cursed Park's levels, lives, shots, breaks, prizes and reports), on a phone and on a computer,
// added to tests/voice-capture.json so tools/voice/catalog.mjs records them. Random play
// (capture.mjs) seldom reaches the machine or the wizard.
//
//   node tools/voice/capture830.mjs <site url> <out.json>
import fs from 'node:fs';
import { chromium } from 'playwright';

const [base, out] = process.argv.slice(2);
const lines = new Map();
if (fs.existsSync(out)) for (const l of JSON.parse(fs.readFileSync(out, 'utf8'))) lines.set(l.text, { n: l.n, where: l.where });
const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
for (const phone of [true, false]) {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext(phone ? { userAgent: PHONE, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : {});
  const page = await ctx.newPage();
  await page.goto(base + '/play.html' + (phone ? '' : '?desktop=1'));
  await page.click('#start');
  await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 120000 });
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
  const got = await page.evaluate(async () => {
    const g = window.__el.game; const sp = window.__el.speech; const said = [];
    const orig = sp.speak.bind(sp);
    sp.speak = (text, opts = {}) => { const run = g.playing && !g.isPaused; const t = text && sp.words ? sp.words(text) : text; if (run && t && String(t).trim() && !opts.device) said.push({ t: String(t), where: g.state }); return orig(text, opts); };
    const frames = async (s) => { for (let i = 0; i < Math.round(s * 30); i++) { g.frame(1 / 30); if (i % 15 === 0) await new Promise((r) => setTimeout(r, 1)); } };
    const start = (k) => { if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); } g.menuIndex = g._menuGoto(k); g.input('enter'); g.frame(1 / 30); };
    // The Water Park's machine.
    for (const held of [37, 12, 3, 1]) {
      start('park'); await frames(0.2);
      const pk = g.pk; pk.held = held; g._pkPlaceMachine(); g.playerPos = [...pk.machine.pos]; await frames(0.1);
      for (let i = 0; i < 5; i++) { g.input('down'); g.input('enter'); }
      for (let i = 0; i < 5; i++) { g.input('enter'); g.input('down'); }
      g.input('back'); g.input('enter');
      g._pkWhistle(); g._pkWhistle(); g.input('enter');
      const d = { kind: 'dive', pos: [...g.playerPos], done: false }; pk.easier = 2; g._pkEnter(d); pk.at = null; g.input('enter');
      const b = { kind: 'bucket', pos: [g.playerPos[0] + 3, g.playerPos[1]], done: false, phase: 'fill', t: 0, under: 0 }; pk.attractions.push(b); g._pkBucket(b, 0.1);
      for (const a of pk.attractions.slice(0, 3)) g._pkToken(a);
      g.input('enter');
    }
    // The Cursed Park.
    start('cursed'); await frames(0.3);
    let cp = g.cp;
    for (let lv = 0; lv < 16; lv++) {
      cp.lives = 3 + (lv % 4); g.input('enter'); g.input('clock');
      cp.grace = 0; g._cpHurt(null); cp.grace = 0; if (cp.lives > 1) g._cpHurt(null);
      cp.shots = lv % 3; g.input('space'); g.input('space');
      for (const r of cp.rides) { r.alive = false; if (r.voice) r.voice.stop(); } cp.rides = [];
      cp.lvl = { lost: lv % 2 === 0, missed: false, kills: 1 }; g._cpLevelCleared();
      g.input('enter'); g.input('clock');
      const c = cp.carts[0]; if (c) { g.playerPos = [...c.pos]; await frames(0.1); }
      cp.lives = 50; await frames(15.6);
      if (cp.fight) { cp.fight.hits = cp.fight.need - 1; g._cpWizardHit(); await frames(3.5); if (g.state === 'park') { g.input('enter'); for (const a of g.pk.attractions.slice(0, 3)) g._pkToken(a); g.input('enter'); await frames(61); await frames(4.5); } }
      cp = g.cp;
    }
    cp.lives = 1; cp.grace = 0; g._cpHurt(null);
    // The spared finale.
    start('cursed'); await frames(0.2); cp = g.cp; cp.lives = 40; cp.level = cp.confessAt - 1;
    for (const r of cp.rides) { r.alive = false; } cp.rides = []; g._cpLevelCleared(); await frames(15.6);
    cp.confessIn = 0.05; await frames(26); await frames(2);
    if (g.state === 'park') { g.input('enter'); for (const a of g.pk.attractions.slice(0, 4)) g._pkToken(a); g.input('enter'); }
    return said;
  });
  for (const { t, where } of got) { const have = lines.get(t); if (have) have.n += 1; else lines.set(t, { n: 1, where: `8.3.0 script (${where})` }); }
  await browser.close();
  console.log(phone ? 'phone' : 'computer', got.length, 'lines said');
}
fs.writeFileSync(out, JSON.stringify([...lines].map(([t, v]) => ({ text: t, n: v.n, where: v.where })), null, 1));
console.log(lines.size, 'different lines');
