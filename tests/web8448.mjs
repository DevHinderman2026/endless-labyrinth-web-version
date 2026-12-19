// Web 8.4.48 (7 December 2026): The Cursed Park harder without end (Russell: a score of 1230 with 18 lives left).
// - From level 15, one more ride hunts you at once every fifth level, with no limit (6, 7, ... 17 at level 70).
// - The wizard's hits doubled: 10, 14, 18, 20, 24, then 28 from level 30 on.
// - The break before his fight lays six to eight cartridges (three or four before), and (8.4.50) lasts 40 seconds (35 in 8.4.49).
// - Once more than five hunt at once, the park plays about 3 dB quieter and each ride's steady sound is
//   quieter in step, so the sound is not overloaded; warnings keep their level. Nothing changes up to level 14.
// - A feat's extra life at most once in two levels (once a level before).
// - The Cursed Park's board is reset for every player, the score only.
// - Wizard mode, Chaos's Cursed Park and Wizard stages and Ultimate's final round are unchanged.
//   node --import ./tests/github-stub.mjs tests/web8448.mjs http://localhost:8765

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
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 90000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');

const out = await page.evaluate(async () => {
  const g = window.__el.game; const a = window.__el.audio;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const frames = async (s) => { for (let i = 0; i < Math.round(s / 0.05); i++) g.frame(0.05); await sleep(20); };
  const menu = async () => { for (let i = 0; i < 20 && g.state !== 'menu'; i++) { if (g.playing) { g.input('back'); g.input('yes'); } else g.input('enter'); await sleep(100); } };
  const M = await import('./js/modes/cursedpark.js');
  const r = {};
  r.atOnce = [1, 13, 14, 15, 19, 20, 35, 70].map(M.ridesFor).join();
  r.hits = [0, 1, 2, 3, 4, 5, 9].map(M.cpFightHits).join();
  r.trim = [1, 5, 6, 10, 17].map((n) => +M.crowdTrim(n).toFixed(3)).join();
  // A level the park sets up: level 71, seventeen hunting at once; the park quieter; a ride's loop in step.
  const level = async (L) => {
    g.startCursedPark(); await frames(0.5);
    const cp = g.cp; cp.brk = null; cp.level = L - 1; for (const x of cp.rides) x.alive = false; cp.rides = [];
    g._cpLevel(); await frames(1.0);
    const o = { alive: g._cpAlive().length, atOnce: cp.lvl.atOnce, modeTrim: a.modeTrim || 1 };
    // The loudest a slide's staircase can be, standing on it, at this level.
    const slide = g._cpAlive().find((x) => x.kind === 'slide');
    o.loop = null;
    if (slide) {
      g.playerPos = [...slide.pos];
      g._cpRideSound(slide, 0.05);
      o.loop = slide.voice ? +Math.max(slide.voice.lv || 0, slide.voice.rv || 0, slide.voice.volume || 0, slide.voice.targetL || 0).toFixed(3) : null;
      const lv = g._cpLevels(slide.pos, 1.0); o.loopWas = +Math.max(lv[0], lv[1]).toFixed(3);
    }
    await menu();
    return o;
  };
  r.l14 = await level(14);
  r.l71 = await level(71);
  // The break before his fight.
  g.startCursedPark(); await frames(0.5);
  { const cp = g.cp; cp.brk = null; for (const x of cp.rides) x.alive = false; cp.rides = []; cp.lvl = { lost: true, missed: true, kills: 0, queue: [] }; cp.level = 9; g._cpLevelCleared(); r.fightBreak = cp.brk ? cp.brk.cartsLeft + 1 : 0; r.fightBreakLen = cp.brk ? cp.brk.t : 0; r.incantLen = cp.incant ? cp.incant.len : 0; cp.level = 7; g._cpClearCarts(); g._cpBreak(); r.plainBreak = cp.brk.cartsLeft + 1; r.plainBreakLen = cp.brk.t; }
  await menu();
  // Wizard mode: its own hits and breaks, and its sound as it was.
  g.startWizard(); await frames(0.5);
  r.wizard = { need: g.cp.fight && g.cp.fight.need, modeTrim: a.modeTrim || 1 };
  g.cp.fight = null; g._cpClearCarts(); g._cpBreak(); r.wizard.brk = g.cp.brk.cartsLeft + 1;
  await menu();
  // A feat's life: once in two levels.
  g.startCursedPark(); await frames(0.5);
  { const cp = g.cp; const tryFeat = () => { for (let i = 0; i < 400; i++) if (g._cpFeat('double')) return true; return false; };
    const at = (L) => { cp.level = L; cp.lvl = { lost: false, missed: false, kills: 0 }; return tryFeat(); };
    r.feats = [at(20), at(21), at(22), at(23), at(25)].map((x) => (x ? 'life' : '-')).join(','); cp.speaker = null; cp.lifeNews = false; }
  await menu();
  // The board reset: a save marked before it has its Cursed Park score cleared, its play time and runs kept.
  const S = await import('./js/storage.js');
  const marks = Object.fromEntries(Object.entries(S.BOARD_RESETS).filter(([k]) => k !== 'cursed'));
  r.reset = { stale: S.staleBoards({ boardResets: marks }), when: new Date(S.BOARD_RESETS.cursed).toISOString(), scoreOnly: S.BOARD_RESETS_SCORE_ONLY.has('cursed') };
  { const scores = { cursed: 1230, wizard: 9 }; const stats = { time: { cursed: 3600 }, runs: { cursed: 12 } }; S.clearBoards(scores, stats, ['cursed']); r.cleared = { scores, stats }; }
  // Chaos's Cursed Park stage: the park's own rides, at no trim.
  r.chaosCrowded = M.crowdedPark({ chaos: true, wz: false, level: 99 });
  r.wizCrowded = M.crowdedPark({ chaos: false, wz: true, level: 99 });
  return r;
});

check(out.atOnce === '1,5,5,6,6,7,10,17', `rides at once: five to level 14, then one more every fifth level without end: ${out.atOnce}`);
check(out.hits === '10,14,18,20,24,28,44', `the wizard's hits doubled: 10, 14, 18, 20, 24, 28, then four more every fight (9.1.27): ${out.hits}`);
check(out.trim === '1,1,0.833,0.5,0.294', `a ride's steady sound: as before up to five at once, then five over how many: ${out.trim}`);
check(out.l14.alive === 5 && out.l14.modeTrim === 1, `level 14: five hunting, the park at its usual level: ${JSON.stringify(out.l14)}`);
check(out.l71.alive === 17 && out.l71.atOnce === 17 && Math.abs(out.l71.modeTrim - 0.708) < 0.001, `level 71: seventeen hunting, the park about 3 dB quieter: ${JSON.stringify(out.l71)}`);
check(out.fightBreak >= 6 && out.fightBreak <= 8 && out.plainBreak >= 2 && out.plainBreak <= 3, `the break before his fight lays six to eight cartridges, other breaks two or three: ${out.fightBreak}, ${out.plainBreak}`);
check(out.wizard.need === 8 && out.wizard.modeTrim === 1 && out.wizard.brk >= 3 && out.wizard.brk <= 4, `Wizard mode unchanged: 8 hits in round 1, its usual level, three or four cartridges a break: ${JSON.stringify(out.wizard)}`);
check(!out.chaosCrowded && !out.wizCrowded, 'Chaos stages and Wizard are never made quieter');
check(out.fightBreakLen === 40 && out.incantLen === 40 && out.plainBreakLen === 25, `(8.4.50) the break before his fight lasts 40 seconds, his incantation rising across all of it; other breaks 25: ${out.fightBreakLen}, ${out.incantLen}, ${out.plainBreakLen}`);
check(out.feats === 'life,-,life,-,life', `a feat's life at most once in two levels (levels 20 to 25): ${out.feats}`);
check(out.reset.stale.length === 1 && out.reset.stale[0] === 'cursed' && out.reset.scoreOnly && out.reset.when >= '2026-12-07T14:45:00.000Z', `The Cursed Park's board is reset for a save marked before it, score only: ${JSON.stringify(out.reset)}`);
check(out.cleared.scores.cursed === 0 && out.cleared.scores.wizard === 9 && out.cleared.stats.time.cursed === 3600 && out.cleared.stats.runs.cursed === 12, `its score cleared; its play time and runs kept; no other board touched: ${JSON.stringify(out.cleared)}`);

const real = errors.filter((e) => !/github|CORS|Failed to fetch/i.test(e));
check(real.length === 0, 'no page errors' + (real.length ? ': ' + real.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
