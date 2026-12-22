// Web 9.1.47 (Russell, 22 December 2026): the roller coaster among the rides the wizard throws, in the Wizard battle and in
// World Survival's final round; and Chaos brought in line with the modes: the wizard's rides and glass cases there. Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/web9147.mjs http://localhost:8790

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8790';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/api\.github|ERR_FAILED|CORS/.test(m.text())) errors.push(m.text()); });
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => { window.__elNoChests = true; });
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 120000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
await page.evaluate(() => {
  const g = window.__el.game; const a = window.__el.audio;
  const t = window.__t = { said: [], played: [], placed: [] };
  const play = a.play.bind(a);
  a.play = (name, opts) => { t.played.push(name); if (opts && opts.at) t.placed.push([name, [...opts.at]]); return play(name, opts); };
  const speak = g.tts.speak.bind(g.tts);
  g.tts.speak = (text, o) => { if (text) t.said.push(text); return speak(text, o); };
  t.frames = async (seconds, dt = 1 / 30) => { for (let i = 0; i < Math.round(seconds / dt); i++) { g.frame(dt); if (i % 15 === 0) await new Promise((r) => setTimeout(r, 1)); } };
  t.start = (key) => { if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); } g.menuIndex = g._menuGoto(key); g.input('enter'); g.frame(1 / 30); };
  t.face = (pos) => { g._turnStop(); g._face(Math.atan2(pos[0] - g.playerPos[0], -(pos[1] - g.playerPos[1])), true); };
  t.clear = () => { const cp = g.cp; for (const r of cp.rides) { r.alive = false; if (r.voice) r.voice.stop(); } cp.rides = []; if (cp.lvl) cp.lvl.queue = []; g._cpLevelCleared(); };
});

const r = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  // The Wizard battle: his bolts held back, one roller coaster, and you stand still, or step aside as the clacking stops.
  const run = async (aside, act = null) => {
    if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); }
    g.startWizard(); g.frame(1 / 30); const cp = g.cp; const f = cp.fight; f.starting = false; cp.speaker = null; cp.lives = 9; cp.shots = 9; g.playerPos = [0, 0];
    cp.rides = []; const ro = g._cpWake('coaster', 0, true); f.ride = ro; let quiet = null; let time = 0; const lives = cp.lives; let climb = 0; let res = null;
    for (let i = 0; i < 30 * 30; i++) {
      f.cast = null; f.castIn = 99; f.distractIn = 99; cp.grace = 0; cp.speaker = null; g.frame(1 / 30); time += 1 / 30; if (i % 20 === 0) await new Promise((x) => setTimeout(x, 1));
      if (ro.phase === 'climb' && quiet === null) climb += 1 / 30;
      if (ro.phase === 'quiet' && quiet === null) { quiet = time; const d = Math.hypot(...ro.pos); g.playerPos = [-ro.pos[1] / d * aside, ro.pos[0] / d * aside]; }
      if (act && ro.phase === 'charge') { const v = ro.rush && ro.rush.voice; act(cp); res = [!ro.alive, ro.rush === null, !!v, cp.rides.length]; break; }
      if (quiet !== null && (ro.phase === 'flyin' || ro.phase === 'climb')) break;
    }
    return { lost: lives - cp.lives, climb: +climb.toFixed(1), res };
  };
  out.still = await run(0); out.two = await run(6);
  out.wave = await run(6, () => g._wzWave());
  // His Chaos level: rides, glass cases, a wave of magic, health in a case; played by standing about, safe from everything.
  const level = async (secs) => {
    g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu();
    g.startChaos(); g.frame(1 / 30); g._chaosCreditHere = () => false; g.chaosPlayed = secs; g.chaosPreview = null; g._chaosClearEverything(); g.chaosNext = 'wizard'; g._setupChaosLevel(); g.timeLeft = 500;
    for (let i = 0; i < 400 && g.cp.fight.starting; i++) { g.frame(1 / 30); if (i % 5 === 0) await new Promise((x) => setTimeout(x, 10)); }
    return g.cp;
  };
  out.first = []; out.cases = []; out.magic = 0; out.range = [];
  for (let n = 0; n < 6; n++) {
    let cp = await level(n < 5 ? 0 : 121); const f = cp.fight; const from = cp.clock; let ride = null; let kase = null;
    for (let i = 0; i < 30 * 25 && (ride === null || kase === null); i++) { cp.grace = 9; cp.under = null; g.towerHp = 100; g.timeLeft = 500; g.frame(1 / 30); if (ride === null && f.ride) ride = cp.clock - from; if (kase === null && cp.carts.length) { kase = cp.clock; out.glass = cp.carts.every((c) => c.glass && c.shots === 5) && out.glass !== false; } if (i % 60 === 0) await new Promise((x) => setTimeout(x, 1)); }
    out.first.push(+(ride === null ? -1 : ride).toFixed(1)); out.cases.push(+(kase === null ? -1 : kase).toFixed(1)); out.range.push(f.distractRange.join('-'));
  }
  // A case smashed: five shots, no shot used; a magic one hits him five times, two seconds each; health in one, said.
  let cp = await level(0); cp.rides = []; cp.carts = [{ pos: [g.playerPos[0], g.playerPos[1] - 2], shots: 5, glass: true, magic: true, near: false, voice: null }]; g._face(0, true);
  cp.fight.distractIn = 99; cp.speaker = null; let n0 = cp.shots; let t0 = g.timeLeft; const need = cp.fight.need; const ride = g._cpWake('duck', 0, true); cp.fight.ride = ride; const rnd = Math.random; Math.random = () => 0.99; g.input('space'); Math.random = rnd;
  out.smash = [cp.shots - n0, g.ammo === cp.shots, cp.fight.hits, Math.round(g.timeLeft - t0), !ride.alive, cp.carts.length].join();
  // Beaten by the wave: never more time than the hits he had left.
  cp.fight.hits = need - 2; t0 = g.timeLeft; g._wzWave(); out.last = [Math.round(g.timeLeft - t0), cp.fight.down].join(); for (let i = 0; i < 120; i++) g.frame(1 / 30); out.exit = !!cp.exit && !cp.carts.length && !g._cpAlive().length;
  cp = await level(0); g.towerHp = 90; cp.noLife = 9; t.said.length = 0; g._wzSmash({ pos: [0, -2], shots: 5, magic: false, voice: null }); out.health = [g.towerHp, t.said.join(' '), cp.lives, g.tts.bella ? g.tts.bella.canSay('25 health.') : 'none'].join('|');
  // Out of shots: one comes at once, close by.
  cp = await level(0); cp.carts = []; cp.shots = 0; g.ammo = 0; g.frame(1 / 30); out.empty = cp.carts.length === 1 && Math.hypot(cp.carts[0].pos[0] - g.playerPos[0], cp.carts[0].pos[1] - g.playerPos[1]) <= 16;
  // The cursed park's report.
  g.chaosPreview = null; g._chaosClearEverything(); g.chaosNext = 'cursed'; g._setupChaosLevel(); g.timeLeft = 500; g.frame(1 / 30); t.said.length = 0; g.input('enter'); out.report = t.said.join(' '); out.canSay = g.tts.bella ? g.tts.bella.canSay(out.report.replace(/Facing.*/, '').trim()) : null;
  const M = await import('./js/modes/cursedpark.js'); out.most = M.FINAL_RIDES_MOST;
  g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu();
  return out;
});
check(r.still.lost === 1 && r.still.climb > 2.6 && r.still.climb < 3.9, `the Wizard battle: it climbs three and a half seconds, and standing still is a life (${JSON.stringify(r.still)})`);
check(r.two.lost === 0, 'two steps aside is safe');
check(r.wave.res && r.wave.res.join() === 'true,true,true,0', `a magic case's wave destroys it in mid charge, its rush with it (${r.wave.res})`);
check(r.first.every((x) => x >= 4.9 && x <= 10.2), `in Chaos his first ride comes five to ten seconds into the fight (${r.first})`);
check(r.range[0] === '16-32' && r.range[5] === '12-28', `then as in Wizard's round of that step (${r.range[0]}, ${r.range[5]})`);
check(r.glass && r.cases.every((x) => x > 13 && x < 17), `glass cases there, five shots each, the first about fifteen seconds in (${r.cases})`);
check(r.smash === '5,true,5,20,true,0', `a magic case: five shots, five hits for ten seconds, and his ride destroyed for ten more (${r.smash})`);
check(r.last === '19,true' && r.exit, `his last two hits by a wave: four seconds and no more, fifteen for his fall, and the exit (${r.last}, ${r.exit})`);
check(r.health === '115|25 health.|3|true', `a case can hold 25 health, said in Bella's own voice (${r.health})`);
check(r.empty, 'out of shots, a case comes at once, within five steps');
check(/^1 ride hunting\. 2 to come\./.test(r.report) && r.canSay, `the cursed park's report: ${r.report}`);
check(r.most === 5, 'the final round: never more than five rides at once');
const real = errors.filter((e) => !/github|CORS|Failed to fetch/i.test(e));
check(real.length === 0, 'no page errors' + (real.length ? ': ' + real.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
