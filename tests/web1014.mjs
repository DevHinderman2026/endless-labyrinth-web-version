// Web 10.0.14 (23 December 2026, Russell): the Monastery's choir. It goes on growing past ten and twenty keys; every monk comes in
// at a random moment of his own; and the chant moves round you as you turn: in the mode, in Chaos, and in the monastery that is a
// safe zone of World Survival. What each ear hears is measured from the game's own mix.
// Run with the site served (python3 -m http.server 8765):
//   node --import ./tests/github-stub.mjs tests/web1014.mjs http://localhost:8765
import { chromium } from 'playwright';
const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const M = await import('../js/modes/monastery.js');
const total = (n) => { let p = 0; for (let i = 0; i < M.MK_PLACES; i++) p += M.placeGain(i, n) ** 2; return 10 * Math.log10(p / M.placeGain(0, 1) ** 2); };
const levels = Array.from({ length: 60 }, (_, i) => total(i + 1));
check(levels.every((v, i) => !i || v > levels[i - 1] + 0.02), `every monk to the sixtieth makes the choir louder: ${[1, 5, 10, 20, 30, 40, 60].map((n) => `${n}: ${total(n).toFixed(1)} dB`).join(', ')}`);
check(total(20) - total(10) > 1.5 && total(40) - total(20) > 1.5, 'and it is plainly bigger at twenty than at ten, and at forty than at twenty');
const gaps = (a) => { const s = [...a].sort((x, y) => x - y); return s.slice(1).map((v, i) => v - s[i]); };
const draws = Array.from({ length: 500 }, () => M.drawLate());
check(draws.every((d) => d.length === 12 && Math.min(...gaps(d.slice(0, 4))) > 0.035 && Math.min(...gaps(d)) > 0.01 && Math.max(...d) <= 0.32), `the first four monks are never closer than 35 thousandths of a second, and none comes in later than a third of one (${Math.round(1000 * Math.min(...draws.map((d) => Math.min(...gaps(d.slice(0, 4))))))} ms at the closest)`);
check(new Set(draws.map((d) => d.map((x) => Math.round(x * 1000)).join())).size === 500, 'and the delays are new in every run');

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 90000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
const r = await page.evaluate(async () => {
  const g = window.__el.game; const a = window.__el.audio; const sleep = (ms) => new Promise((x) => setTimeout(x, ms)); const out = { rows: [] };
  g.scores.settings.turnTold = true;
  const ears = () => { const sp = a.ctx.createChannelSplitter(2); a.mix.connect(sp); return [0, 1].map((c) => { const n = a.ctx.createAnalyser(); n.fftSize = 8192; sp.connect(n, c); return n; }); };
  // (Which ear hears it sooner and louder: the level of each, and the time between them, from the two ears' likeness.)
  const hear = async (an, ms, tick = null) => {
    const L = new Float32Array(8192); const R = new Float32Array(8192); let sl = 0; let sr = 0; const like = new Float64Array(81); const t0 = performance.now();
    while (performance.now() - t0 < ms) { await sleep(120); if (tick) tick(); an[0].getFloatTimeDomainData(L); an[1].getFloatTimeDomainData(R); for (let i = 40; i < 8152; i++) { sl += L[i] * L[i]; sr += R[i] * R[i]; } for (let k = -40; k <= 40; k++) { let q = 0; for (let i = 40; i < 8152; i += 2) q += L[i] * R[i + k]; like[k + 40] += q; } }
    let best = 0; for (let k = 0; k < 81; k++) if (like[k] > like[best]) best = k;
    return { ild: 10 * Math.log10((sl + 1e-12) / (sr + 1e-12)), itd: Math.round((best - 40) / a.ctx.sampleRate * 1e6), like: like[best] * 2 / Math.sqrt(sl * sr), lev: 10 * Math.log10(1e-12 + (sl + sr) / 2) };
  };
  const choir = (monks, face) => { const mk = g.mk; mk.monks = monks; mk.wait = 1e9; g._mkQuiet(mk.key); mk.key = null; g._mkQuiet(mk.credit); mk.credit = null; if (mk.amb && mk.amb.voice) mk.amb.voice.setVolume(0); g._face(face, true); for (let i = 0; i < 120; i++) g._mkChoir(1 / 30); };
  const turnRound = async (name, monks) => {
    const an = ears(); const mk = g.mk; mk.turnOf = Math.PI / 2; g._mkRing(); const row = { name, monks, at: [] };      // (the choir to the east)
    for (const deg of [0, 90, 180, 270]) { choir(monks, deg * Math.PI / 180); await sleep(500); row.at.push(await hear(an, 5000, () => { const keep = new Set(mk.choir.map((c) => c.voice)); g.timeLeft = 100; for (const v of [...a.live]) if (!keep.has(v)) v.stop(); })); }
    out.rows.push(row);
  };
  g.startMonastery(); await sleep(800); for (let i = 0; i < 20; i++) { g.frame(1 / 30); await sleep(10); }
  out.voices = g.mk.choir.map((c) => c.voice && c.voice.name); out.offs = g.mk.choir.map((c) => Math.round(1000 * c.late));
  await turnRound('the regular mode', 3); await turnRound('the regular mode', 12); await turnRound('the regular mode', 30);
  // A new monk past the twelfth is heard to join.
  choir(20, 0); const b0 = g.mk.choir[(21 - 1) % 12].gain; g.mk.keys = 20; g.mk.key = { pos: [0, 0], voice: null }; g._mkTakeKey(); g.mk.walk = null; g.mk.wait = 1e9; for (const x of g.mk.later) if (x.t > 1) x.run(); g.mk.later = []; for (let i = 0; i < 40; i++) g._mkChoir(1 / 30); const b1 = g.mk.choir[(21 - 1) % 12].gain; for (let i = 0; i < 300; i++) g._mkChoir(1 / 30); out.swell = [b1 / b0, g.mk.choir[(21 - 1) % 12].gain / b0];
  g._toMenu(''); await sleep(100);
  g.startChaos(); await sleep(150); g.chaosPreview = null; g._chaosClearEverything(); g.chaosPlayed = 0; g.chaosNext = 'monastery'; g._setupChaosLevel(); for (let i = 0; i < 100 && !g.mk.ready; i++) await sleep(50); await sleep(400); for (let i = 0; i < 20; i++) { g.frame(1 / 30); await sleep(10); }
  await turnRound('Chaos', 3); await turnRound('Chaos', 5); g._toMenu(''); await sleep(100);
  // The safe zone: its background alone, in the 3D world.
  g.startUltimate(); await sleep(300); g.ut.monkFrom = 1; g.ut.monkMet = false; g._utStopWorld(); g._utNewWorld(true); for (let i = 0; i < 40; i++) { g.updateUltimateMode(1 / 30); await sleep(15); }
  const u = g.ut; out.zone = u.area && u.area.stem; const s = u.areaSounds.get(u.area.id); out.wide = !!(s && s.ambIn);
  const alone = () => { for (const v of [...a.live]) if (v !== s.ambIn) v.stop(); u.hp = 100; }; alone();
  await sleep(600); const an = ears(); const row = { name: 'the safe zone', monks: 0, at: [] };
  for (const deg of [0, 45, 90, 180, 225, 270]) { g._face(deg * Math.PI / 180, true); alone(); await sleep(500); row.at.push(await hear(an, 2600, alone)); } out.rows.push(row);
  g._stopRunSounds(); g.runId += 1; g._toMenu('');
  return out;
});
check(new Set(r.voices).size === 6 && r.voices.length === 12 && r.voices.every(Boolean), `twelve voices, six different men; tonight's delays in thousandths: ${r.offs.join(', ')}`);
for (const row of r.rows) {
  console.log(`     ${row.name}${row.monks ? ', ' + row.monks + ' monks' : ''}: left minus right ${row.at.map((x) => x.ild.toFixed(1)).join(', ')} dB; between the ears ${row.at.map((x) => x.itd).join(', ')} millionths of a second; level ${row.at.map((x) => x.lev.toFixed(0)).join(', ')}`);
  if (row.monks) check(row.at[0].itd < -90 && row.at[2].itd > 90, `${row.name}, ${row.monks} monks standing to the east: at your right facing north, at your left facing south`);
  else check(row.at[0].itd > 200 && row.at[3].itd < -200, `${row.name}: the choir stands to the north-west: at your left facing north, at your right facing south`);
}
check(r.swell[0] > 1.4 && r.swell[1] < 1.15, `the twenty-first monk is heard to join: his place swells (${r.swell[0].toFixed(2)}) and settles (${r.swell[1].toFixed(2)})`);
check(r.zone === 'evt_amb_monastery' && r.wide, 'World Survival: standing in the monastery');
check(errors.length === 0, 'no errors: ' + errors.slice(0, 2).join(' | '));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
