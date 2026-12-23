// Web 10.0.16 (23 December 2026, Russell): Chaos Mode has health credits too, in one level in three: the old potion's chime, its drink when
// you take it, and the voice says the health it gives and what you have now. Beside the time credits, never in place of one.
// Run with the site served (python3 -m http.server 8765):
//   node --import ./tests/github-stub.mjs tests/web1016.mjs http://localhost:8765
import { chromium } from 'playwright';
const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 90000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
const KINDS = ['standard', 'battle', 'tower', 'findvoice', 'abyss', 'park', 'museum', 'cursed', 'wizard', 'toymemory', 'monastery', 'island', 'edge', 'volcanic', 'drive', 'ultimate'];
const r = await page.evaluate(async (KINDS) => {
  const g = window.__el.game; const a = window.__el.audio; const sleep = (ms) => new Promise((x) => setTimeout(x, ms)); const out = { kinds: {} };
  g.scores.settings.turnTold = true;
  window.__elCredits = true;      // (10.0.17: only one level in three has a time credit, and none has both; here every level does)
  const raf = window.requestAnimationFrame.bind(window); void raf;
  let want = null; const roll = g._chaosHealthRoll;
  g._chaosHealthRoll = function f() { if (want === null) return roll.call(this); const n = Math.random; if (want) { let i = 0; Math.random = () => (i++ === 0 ? 0 : n()); } else Math.random = () => 0.99; try { roll.call(this); } finally { Math.random = n; } };
  const level = async (kind) => { if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g._toMenu(''); } g.startChaos(); await sleep(40); g.chaosPreview = null; g._chaosClearEverything(); g.chaosPlayed = 0; g.chaosNext = kind; g._setupChaosLevel(); g.timeLeft = 280; g.towerHp = 80; };
  const names = []; const play = a.play.bind(a); a.play = (n, o) => { names.push(n); return play(n, o); };
  const said = []; const speak = g.tts.speak.bind(g.tts); g.tts.speak = (t, o) => { said.push(t); return speak(t, o); };
  const step = (n) => { for (let i = 0; i < n; i++) g.frame(1 / 30); };
  const only = () => { g.obstacles = []; };
  for (const k of KINDS) {
    const res = out.kinds[k] = { ok: 0, tries: 0, gaps: [], err: null };
    for (let t = 0; t < (k === 'ultimate' ? 3 : 6); t++) {
      try {
        want = true; await level(k); res.tries += 1; res.state = g.state;
        const h = g.chaosHealth; if (!h) { res.err = 'none rolled'; continue; }
        const value = h.value; let hpOf = () => g.towerHp; let sounding = false; const tc = g.timeCredit || g.chaosCredit;
        const t0 = g.timeLeft;
        if (k === 'drive') {
          g.driveGrace = 1e9; const lane0 = g.driveLane; void lane0; let thing = null; g.driveSpawnAt = Infinity;
          for (let i = 0; i < 4000 && !thing; i++) { g.driveUpHeld = true; g.driveAccelerating = true; g.frame(1 / 30); g.timeLeft = 280; thing = g.driveThings.find((x) => x.kind === 'health') || null; }
          if (!thing) { res.err = 'no health on the road'; continue; }
          // Driven past: it comes again.
          g.driveLane = thing.lane === 0 ? 1 : 0; for (let i = 0; i < 600 && g.driveThings.includes(thing); i++) { g.driveLane = thing.lane === 0 ? 1 : 0; g.driveThings = g.driveThings.filter((x) => x.kind !== 'car'); g.frame(1 / 30); }
          const passed = thing; thing = null; for (let i = 0; i < 4000 && !thing; i++) { g.driveUpHeld = true; g.driveThings = g.driveThings.filter((x) => x.kind !== 'car'); g.frame(1 / 30); g.timeLeft = 280; thing = g.driveThings.find((x) => x.kind === 'health') || null; }
          res.again = !!thing && thing !== passed; if (!thing) { res.err = 'not again'; continue; }
          names.length = 0; said.length = 0; const hp = g.towerHp;
          for (let i = 0; i < 900 && g.chaosHealth; i++) { g.driveLane = thing.lane; g.driveThings = g.driveThings.filter((x) => x.kind !== 'car'); g.frame(1 / 30); sounding = sounding || !!(thing.channel && thing.channel.name === 'potion_beacon'); }
          if (sounding && g.towerHp === hp + value && names.includes('potion_drink') && said.includes(`${value} health. You have ${hp + value}.`)) res.ok += 1; else res.err = [sounding, g.towerHp - hp, value, said.join('|')].join();
          continue;
        }
        if (k === 'ultimate') {
          g.utNoClock = true; let p = null; for (let i = 0; i < 200 && !p; i++) { g.frame(1 / 30); await sleep(1); p = g.ut.pickups.find((x) => x.kind === 'health'); }
          if (!p) { res.err = 'no health in the world'; continue; }
          const u = g.ut; u.hp = 60; names.length = 0; said.length = 0; const n0 = u.pickups.filter((x) => x.kind === 'credit').length; g._utTakePickup(p);
          if (u.hp === 60 + value && p.beacon === 'potion_beacon' && names.includes('potion_drink') && said.includes(`${value} health. You have ${60 + value}.`) && n0 >= 1 && !g.chaosHealth && !u.timers.some((x) => x.kind === 'health')) res.ok += 1; else res.err = [u.hp, n0, said.join('|')].join();
          continue;
        }
        only(); names.length = 0; step(2);
        const hh = g.chaosHealth; if (!hh || !hh.laid) { res.err = 'not laid'; continue; }
        sounding = names.includes('potion_beacon') && !!hh.channel && hh.channel.name === 'potion_beacon';
        const c = k === 'volcanic' ? (g.vc.credit && { x: g.vc.credit.pos[0], y: g.vc.credit.pos[1] }) : k === 'edge' ? (g.ed.credit && { x: g._edPos(g.ed.credit.cell)[0], y: g._edPos(g.ed.credit.cell)[1] }) : k === 'island' ? (() => { const it = g.islandItems.find((x) => x.kind === 'credit'); return it && { x: it.pos[0], y: it.pos[1] }; })() : tc;
        if (!c) { res.err = 'no time credit beside it'; continue; }
        res.gaps.push(+Math.hypot(c.x - hh.pos[0], c.y - hh.pos[1]).toFixed(1));
        if (k === 'volcanic') { // the next cave has it too
          const was = g.vc; g._vcBegin({ chaos: true, depth: 2, holes: g.vc.holes }); step(1); res.next = g.vc !== was && g.chaosHealth === hh && hh.vc === g.vc && hh.laid; }
        if (k === 'island') { // silent below
          const ph = g.islandPhase; const upd = g.updateIslandMode; g.updateIslandMode = () => {}; g.islandPhase = 'seabed'; g._chaosHealthFrame(0.03); res.hushed = !hh.channel; g.islandPhase = ph; g._chaosHealthFrame(0.03); res.back = !!hh.channel; g.updateIslandMode = upd; }
        if (k === 'edge') g.ed.cell = [...hh.cell];
        g.playerPos = [hh.pos[0], hh.pos[1]]; names.length = 0; said.length = 0; const hp = g.towerHp; const t1 = g.timeLeft;
        g._chaosHealthFrame(1 / 30);
        const gone = !g.chaosHealth; const right = g.towerHp === hp + value && names.includes('potion_drink') && !names.some((n) => /^credit_/.test(n)) && said.includes(`${value} health. You have ${hp + value}.`) && g.timeLeft === t1;
        if (sounding && gone && right) res.ok += 1; else res.err = [sounding, gone, right, g.towerHp - hp, value, said.join('|')].join();
        void t0;
      } catch (e) { res.err = String(e && e.stack || e).slice(0, 300); }
    }
  }
  // How often, and what it is worth.
  want = null; await level('monastery'); const vals = {}; let n = 0; for (let i = 0; i < 6000; i++) { g._chaosHealthRoll(); if (g.chaosHealth) { n += 1; vals[g.chaosHealth.value] = (vals[g.chaosHealth.value] || 0) + 1; } } out.share = n / 6000; out.vals = vals;
  // Leaving the level ends it; no level after it gets a leftover beacon.
  want = true; await level('battle'); step(2); const ch = g.chaosHealth && g.chaosHealth.channel; want = false; g.chaosNext = 'monastery'; g._setupChaosLevel(); await sleep(400); out.left = [!!ch, g.chaosHealth, !!(ch && ch.busy)];
  // The menu.
  want = true; await level('abyss'); step(2); const c2 = g.chaosHealth && g.chaosHealth.channel; g._stopRunSounds(); g.runId += 1; g._toMenu(''); await sleep(500); out.menu = [!!c2, !!(c2 && c2.busy)];
  // Tests' own switch, Tower Mode and World Survival Mode: none.
  window.__elNoChests = true; want = null; await level('monastery'); let off = 0; for (let i = 0; i < 100; i++) { g._chaosHealthRoll(); off += g.chaosHealth ? 1 : 0; } out.off = off; delete window.__elNoChests;
  g._stopRunSounds(); g.runId += 1; g._toMenu(''); g.startTower(); step(2); out.tower = g.chaosHealth; g._stopRunSounds(); g.runId += 1; g._toMenu('');
  // The low-health warning can come again after it lifts you above the line.
  await level('monastery'); g.towerHp = 30; g.towerLowWarned = true; g._chaosHealthTake(10); out.low = [g.towerHp, g.towerLowWarned]; g._chaosHealthGone();
  out.say = []; for (const v of [5, 10, 15]) for (const h of [15, 35, 85, 100, 105, 245]) if (!window.__el.speech.bella.canSay(`${v} health. You have ${h}.`)) out.say.push([v, h]);
  // Loudness, beside a time credit's beacon.
  const rms = (nm) => { const b = a.buffers && (a.buffers.get ? a.buffers.get(nm) : a.buffers[nm]); if (!b || !b.getChannelData) return null; const d = b.getChannelData(0); let s = 0; for (const x of d) s += x * x; return +(20 * Math.log10(Math.sqrt(s / d.length))).toFixed(1); };
  out.rms = ['potion_beacon', 'credit_beacon_40', 'credit_beacon_50', 'credit_beacon_60', 'potion_drink', 'credit_20'].map((x) => [x, rms(x)]);
  g._stopRunSounds(); g.runId += 1; g._toMenu(''); return out;
}, KINDS);
for (const [k, v] of Object.entries(r.kinds)) check(v.ok === v.tries && v.tries > 0, `${k}: chime, drink, health and the voice (${v.ok} of ${v.tries}; from the time credit ${v.gaps.join(' ')}${v.err ? '; ' + v.err : ''})`);
check(Object.entries(r.kinds).every(([k, v]) => ['standard', 'edge'].includes(k) || v.gaps.every((x) => x >= 6)), 'never beside a time credit');
check(r.kinds.drive.again, 'driven past on a road, it comes again');
check(r.kinds.volcanic.next, 'not taken in one cave, it lies in the next');
check(r.kinds.island.hushed && r.kinds.island.back, 'silent while you are down on a seabed, and there again after');
check(Math.abs(r.share - 1 / 7) < 0.03, `in one level in seven since 10.0.18 (${r.share.toFixed(3)})`);
check(Object.keys(r.vals).join() === '5,10,15' && r.vals[10] > 1.6 * r.vals[5] && r.vals[10] > 1.6 * r.vals[15], `5, 10 or 15, the 10 the common one (${JSON.stringify(r.vals)})`);
check(r.left[0] && !r.left[1] && !r.left[2], `the level left, it is gone (${r.left})`);
check(r.menu[0] && !r.menu[1], `and with the run (${r.menu})`);
check(r.off === 0 && !r.tower, 'none in Tower Mode, nor when tests turn credits off');
check(r.low[0] === 40 && r.low[1] === false, `lifted above 35, Health low can warn again (${r.low})`);
check(r.say.length === 0, `Bella can say every report (${JSON.stringify(r.say)})`);
console.log('levels', JSON.stringify(r.rms));
check(errors.length === 0, 'no errors: ' + errors.slice(0, 2).join(' | '));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
