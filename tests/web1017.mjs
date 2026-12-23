// Web 10.0.17 (23 December 2026, Russell): Chaos Mode's time credits are 40, 50 or 60 seconds, in one level of every three, never two in a
// level and never beside a health credit; health credits in one level of five; a Chaos world has time credits of its own, one at a time, and
// nothing is said when you take one. World Survival Mode's credits are points again, with health credits beside them by the same rules.
// Run with the site served (python3 -m http.server 8765):
//   node --import ./tests/github-stub.mjs tests/web1017.mjs http://localhost:8765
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
const r = await page.evaluate(async () => {
  const g = window.__el.game; const a = window.__el.audio; const sleep = (ms) => new Promise((x) => setTimeout(x, ms)); const out = {};
  g.scores.settings.turnTold = true;
  const names = []; const play = a.play.bind(a); a.play = (n, o) => { names.push(n); return play(n, o); };
  const said = []; const speak = g.tts.speak.bind(g.tts); g.tts.speak = (t, o) => { said.push(t); return speak(t, o); };
  const menu = () => { if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g._toMenu(''); } };
  const chaos = async () => { menu(); g.startChaos(); await sleep(40); g.chaosPreview = null; g._chaosClearEverything(); g.chaosPlayed = 0; };
  const level = async (kind) => { g.chaosPreview = null; g.chaosNext = kind; g._setupChaosLevel(); g.timeLeft = 280; g.towerHp = 80; };
  // The dealing: runs of levels.
  await chaos(); const deal = []; for (let run = 0; run < 400; run++) { g.chaosDeck = null; let gap = 0; let most = 0; let n = 0; for (let i = 0; i < 30; i++) { if (g._chaosCreditDeal()) { n += 1; gap = 0; } else { gap += 1; most = Math.max(most, gap); } } deal.push([n, most]); }
  out.deal = [deal.every((d) => d[0] === 10), Math.max(...deal.map((d) => d[1]))];
  // Real levels, one after another, of the quick kinds.
  const KINDS = ['standard', 'battle', 'tower', 'findvoice', 'abyss', 'park', 'museum', 'cursed', 'toymemory', 'monastery', 'island', 'edge', 'volcanic', 'drive'];
  let time = 0; let health = 0; let both = 0; let n = 0; const step3 = []; const seen = {}; g.chaosDeck = null;
  const credits = () => (g.timeCredit ? 1 : 0) + (g.chaosCredit ? 1 : 0) + (g.state === 'island' ? g.islandItems.filter((x) => x.kind === 'credit').length : 0) + (g.state === 'edge' && g.ed.credit ? 1 : 0) + (g.state === 'volcanic' && g.vc.credit ? 1 : 0) + (g.state === 'drive' && g.chaosRoadCredit ? 1 : 0);
  for (let i = 0; i < 210; i++) {
    const k = KINDS[i % KINDS.length]; await level(k); const c = credits(); const h = g.chaosHealth ? 1 : 0; n += 1; time += c ? 1 : 0; health += h; both += c && h ? 1 : 0; out.max = Math.max(out.max || 0, c); step3.push(c);
    if (c) seen[k] = (seen[k] || 0) + 1; if (i % 10 === 0) await sleep(1);
  }
  out.levels = { n, time, health, both, eachThree: step3.every((x, i) => i % 3 !== 2 || step3[i] + step3[i - 1] + step3[i - 2] === 1), seen: Object.keys(seen).length };
  // Health's share, over many more rolls, in the levels as they are dealt.
  let hs = 0; for (let i = 0; i < 30000; i++) { g.chaosCreditsLeft = g._chaosCreditDeal(); g._chaosHealthRoll(); hs += g.chaosHealth ? 1 : 0; } out.health = hs / 30000; g._chaosHealthGone();
  // Taken: its seconds, its coins, no second one.
  window.__elCredits = true; await level('monastery'); delete window.__elCredits; const c = g.chaosCredit; names.length = 0; said.length = 0; const t0 = g.timeLeft; g.playerPos = [c.x, c.y]; g._chaosCreditTick(); for (let i = 0; i < 90; i++) { g.playerPos = [0, 0]; g._chaosCreditFrame(1 / 30); }
  out.take = [c.value, g.timeLeft - t0, names.filter((x) => /^credit_\d+$/.test(x)).join(), g.chaosCredit, said.length];
  // A cave: taken in the first, none in the second; not taken, there again.
  window.__elCredits = true; await level('volcanic'); delete window.__elCredits; const v = g.vc.credit.value; g._vcBegin({ chaos: true, depth: 2, holes: 5 }); const again = g.vc.credit && g.vc.credit.value === v; g.playerPos = [...g.vc.credit.pos]; g._vcCredit(); g._vcBegin({ chaos: true, depth: 3, holes: 5 }); out.cave = [again, g.vc.credit];
  // A seabed: no time credit.
  await level('island'); let sea = 0; for (let i = 0; i < 6; i++) { g.islandItems = []; g._islandSetupSeabed(); sea += g.islandItems.some((x) => x.kind === 'vent') ? 0 : 100; sea += g.islandItems.filter((x) => x.kind === 'credit').length; } out.sea = sea;
  // Chaos worlds.
  out.worlds = [];
  for (let w = 0; w < 6; w++) {
    await chaos(); await level('ultimate'); const u = g.ut; g.utNoClock = true; const R = { len: u.worldLen, start: u.pickups.filter((p) => p.kind === 'credit').length, taken: 0, most: 0, secs: 0, said: 0, near: [], wrong: 0 };
    for (let k = 0; k < 9; k++) {
      let p = null; for (let i = 0; i < 40 && !p; i++) { for (const t of u.timers) if (t.kind === 'chaosTime') t.at = 0; u.timers = u.timers.filter((t) => t.kind !== 'ammo'); u.worldTime = 200; g._utTimers(0.1); p = u.pickups.find((x) => x.kind === 'credit'); }
      R.most = Math.max(R.most, u.pickups.filter((x) => x.kind === 'credit').length); if (!p) break;
      const order = u.world.areas.map((x) => x); void order; R.near.push(p.area === u.area ? 0 : 1); if (![60, 70, 80].includes(p.value) || !p.chaosTime) R.wrong += 1;
      said.length = 0; names.length = 0; const b = g.timeLeft; g._utTakePickup(p); R.secs += g.timeLeft - b; R.said += said.length; R.taken += 1; if (!names.some((x) => /^credit_[123]0$/.test(x))) R.wrong += 1;
      u.area = p.area; g.playerPos = [...p.pos];
    }
    if (w === 0) { const t = g.timeLeft; const kinds = {}; for (let i = 0; i < 200; i++) { const cs = { area: u.world.areas.find((x) => x.kind !== 'event'), pos: [...g.playerPos], voice: null }; g._utSmash(cs); kinds[u.lastCase.kind] = 1; u.enemies = []; u.glass = []; } out.cases = [g.timeLeft - t, Object.keys(kinds).sort().join()]; }
    out.worlds.push(R); g.utNoClock = false;
  }
  // World Survival.
  menu(); g.startUltimate(); g.utNoClock = true; await sleep(200); const u = g.ut; const lie = (k) => u.pickups.filter((p) => p.kind === k);
  const ws = out.ws = { points: lie('credit').map((p) => p.value), health: lie('health').map((p) => p.value), beacons: [...new Set(lie('health').map((p) => p.beacon))].join(), shared: 0, got: [], safe: null, back: {} };
  ws.room = u.world.areas.filter((x) => x.kind === 'event' || ['labyrinth', 'island', 'tower', 'battle', 'cursed', 'road', 'cave'].includes(x.kind)).length;
  ws.shared = u.world.areas.filter((x) => u.pickups.filter((p) => p.area === x && p.kind !== 'ammo').length > 1).length;
  for (const val of [40, 50, 60]) { const p = { kind: 'credit', area: u.area, value: val, pos: [0, 0], voice: null }; u.pickups.push(p); said.length = 0; const p0 = u.points; const h0 = u.hp; g._utTakePickup(p); ws.got.push([u.points - p0, u.hp - h0, said.length].join('/')); }
  ws.safe = u.area.kind; const hp = u.hp; const hc = lie('health')[0]; said.length = 0; names.length = 0; const p1 = u.points; g._utTakePickup(hc); ws.drink = [u.hp - hp === hc.value, names.includes('potion_drink'), said.join(), u.points - p1];
  ws.timers = u.timers.filter((t) => t.kind === 'health').map((t) => +t.at.toFixed(1)); const where = {}; for (let i = 0; i < 300; i++) { u.pickups = u.pickups.filter((p) => p.kind !== 'health'); u.timers = [{ at: 0, kind: 'health' }]; u.worldTime = 200; g._utTimers(0.1); const p = lie('health')[0]; if (p) where[p.area.kind] = (where[p.area.kind] || 0) + 1; } ws.where = where;
  menu(); g.utNoClock = false; return out;
});
check(r.deal[0] && r.deal[1] <= 4, `of every three levels exactly one has a time credit, and never more than four in a row have none (${r.deal})`);
check(r.levels.time === 70 && r.levels.eachThree && r.max === 1 && r.levels.both === 0, `210 real levels: 70 with a time credit, never two, never one beside a health credit (${JSON.stringify(r.levels)}, most ${r.max})`);
check(Math.abs(r.health - 1 / 7) < 0.01, `(10.0.18) a health credit in one level of seven (${r.health.toFixed(3)})`);
check([60, 70, 80].includes(r.take[0]) && r.take[1] === r.take[0] && /^credit_[123]0$/.test(r.take[2]) && !r.take[3] && r.take[4] === 0, `taken: its seconds, its coins, no word and no second one (${r.take})`);
check(r.cave[0] === true && !r.cave[1], `not taken in one cave, it lies in the next; taken, no more (${JSON.stringify(r.cave)})`);
check(r.sea === 0, 'no time credit on a seabed');
for (const w of r.worlds) check(w.start === 1 && w.most === 1 && w.taken === Math.round(w.len / 85) && w.said === 0 && w.wrong === 0, `a Chaos world of ${Math.round(w.len)} seconds: ${w.taken} time credits, one at a time, ${w.secs} seconds in all, nothing said`);
check(r.cases[0] === 0 && r.cases[1] === 'health,items,points,shots', `its glass cases give no time (${r.cases})`);
const ws = r.ws;
check([2, 3].includes(ws.points.length) && ws.points.every((x) => [40, 50, 60].includes(x)) && [2, 3].includes(ws.health.length) && ws.health.every((x) => [5, 10, 15].includes(x)) && ws.beacons === 'potion_beacon' && (ws.shared === 0 || ws.room < 7), `World Survival: point credits ${ws.points}, health credits ${ws.health}, ${ws.shared} areas with two, of ${ws.room} that can have one`);
check(ws.got.join() === '40/0/0,50/0/0,60/0/0', `points, no health and no words, in a safe zone too (${ws.got}, in ${ws.safe})`);
check(ws.drink[0] && ws.drink[1] && /^\d+ health\. You have \d+\.$/.test(ws.drink[2]) && ws.drink[3] === 0, `health: the drink and the words, no points (${ws.drink})`);
check(ws.timers.length === 1 && ws.timers[0] >= 10 && ws.timers[0] <= 20 && Object.keys(ws.where).length >= 2, `another comes 10 to 20 seconds later, anywhere (${ws.timers}; ${JSON.stringify(ws.where)})`);
check(errors.length === 0, 'no errors: ' + errors.slice(0, 2).join(' | '));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
