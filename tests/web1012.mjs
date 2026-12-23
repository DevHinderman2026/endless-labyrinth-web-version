// Web 10.0.12 (23 December 2026, Russell): one voice for every clock (every minute, thirty seconds, fifteen beeps, "5." to "1.";
// asked, "2 minutes 30 seconds left."), a monastery in every run of World Survival, the wizard's opening lines in turn.
// Run with the site served (python3 -m http.server 8765):
//   node --import ./tests/github-stub.mjs tests/web1012.mjs http://localhost:8765 [the Windows repository, for its events]
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
const base = process.argv[2] || 'http://localhost:8765'; const desk = process.argv[3] || '/home/claude/devhinderman2026/endless-labyrinth';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext(); const page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 90000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
await page.evaluate(() => {
  const g = window.__el.game; g.scores.settings.turnTold = true;
  const w = window.__c = { said: [], beeps: 0, unsaid: new Set() };
  const speak = g.tts.speak.bind(g.tts); g.tts.speak = (t, o) => { w.said.push(t); if (!window.__el.speech.bella.canSay(t)) w.unsaid.add(t); return speak(t, o); };
  const play = g.audio.play.bind(g.audio); g.audio.play = (n, o) => { if (n === 'countdown') w.beeps += 1; return play(n, o); };
  const over = g.triggerGameOver.bind(g); w.stop = false; g.triggerGameOver = (...a) => { if (w.stop) { w.ended = true; return; } over(...a); };
  // What a clock said of time.
  w.clock = () => w.said.filter((t) => /^(\d+ minutes?( \d+ seconds?)?|\d+ seconds?) left\.$|^\d\.$/.test(t));
  w.menu = async () => { for (let i = 0; i < 40 && g.state !== 'menu'; i++) { if (g.playing) { g.input('back'); g.input('yes'); } else g.input('enter'); await new Promise((r) => setTimeout(r, 30)); } if (g.state !== 'menu') g._toMenu(''); };
});
const COUNT = ['5.', '4.', '3.', '2.', '1.'];
const WHOLE = ['3 minutes left.', '2 minutes left.', '1 minute left.', '30 seconds left.', ...COUNT];

// ---------------------------------------------------------------- every mode with a clock of its own, from 200 seconds down
const modes = await page.evaluate(async () => {
  const g = window.__el.game; const w = window.__c; const out = {};
  const starts = { standard: () => g.startGame('standard'), battle: () => g.startGame('battle'), tower: () => g.startTower(), drive: () => g.startDrive(), volcanic: () => g.startVolcanic(), findvoice: () => g.startFindVoice(), park: () => g.startPark(), monastery: () => g.startMonastery(), edge: () => g.startEdge(), chaos: () => g.startChaos() };
  for (const [k, start] of Object.entries(starts)) {
    try {
      start(); await new Promise((r) => setTimeout(r, 200));
      const open = g._chaosExitOpen; g._chaosExitOpen = () => false;
      g.timeLeft = 200; g.clockSeen = 0; g.lastBeepSecond = -1; w.said = []; w.beeps = 0; w.stop = true; w.ended = false;
      const o = out[k] = { asked: [] };
      if (g.state !== 'findvoice') for (const t of [150, 90, 61, 12]) { const n = w.said.length; const s = g.timeLeft; g.timeLeft = t; g.input('clock'); o.asked.push(w.said[n]); g.timeLeft = s; }
      w.said = [];
      for (let i = 0; i < 30 * 210 && !w.ended; i++) { g._advanceTimer(1 / 30); if (i % 200 === 0) await new Promise((r) => setTimeout(r, 0)); }
      o.said = w.clock(); o.beeps = w.beeps; o.ended = w.ended; w.stop = false; g._chaosExitOpen = open;
    } catch (e) { out[k] = { error: String(e.stack || e).slice(0, 300) }; w.stop = false; }
    await w.menu();
  }
  return out;
});
for (const [k, o] of Object.entries(modes)) {
  const want = WHOLE;
  check(!o.error && o.ended && JSON.stringify(o.said) === JSON.stringify(want) && o.beeps === 15, `${k}: the minutes, thirty seconds, fifteen beeps, five to one: ${o.error || o.said.join(' ')} ${o.beeps}`);
  if (o.asked && o.asked.length) check(JSON.stringify(o.asked) === JSON.stringify(['2 minutes 30 seconds left.', '1 minute 30 seconds left.', '1 minute 1 second left.', '12 seconds left.']), `${k}, asked: ${o.asked.join(' ')}`);
}

// ---------------------------------------------------------------- a clock lifted, a mistake, and Chaos's fewer calls
const odd = await page.evaluate(async () => {
  const m = await import('./js/clock.js'); const out = {};
  const run = (from, to, change = {}, o = {}) => {
    const said = []; const g = { tts: { speak: (t) => said.push(t) }, audio: { play() {} } }; const keep = {}; let t = from; let n = 0;
    while (t > to && n < 1e5) { if (change[n]) { t += change[n]; keep.lastBeepSecond = -1; } const b = t; t -= 1 / 30; m.clockCalls(g, keep, b, t, o); n += 1; }
    return said;
  };
  out.sixty = run(60, 50); out.credit = run(35, 25, { 240: 20 }); out.crash = run(50, 5, { 30: -30 }); out.far = run(900, 0.1, {}, { far: (x) => [12, 9, 6].includes(x) }); out.chaos = run(480, 200, {}, { far: (x) => x % 2 === 0 });
  return out;
});
check(!odd.sixty.length, 'a clock that starts at sixty seconds does not say so again');
check(odd.credit.join() === '30 seconds left.,30 seconds left.', 'time won lifts a clock over thirty: said again on the way down');
check(/^19 seconds left\.$/.test(odd.crash[0]) || /^1[89] seconds left\.$/.test(odd.crash[0]), 'a mistake that jumps past thirty: ' + odd.crash[0]);
check(odd.far.join(' ') === '12 minutes left. 9 minutes left. 6 minutes left. 4 minutes left. 3 minutes left. 2 minutes left. 1 minute left. 30 seconds left. 5. 4. 3. 2. 1.', 'World Survival: ' + odd.far.join(' '));
check(odd.chaos.join(' ') === '6 minutes left. 4 minutes left.', 'Chaos above four minutes: every other minute: ' + odd.chaos.join(' '));

// ---------------------------------------------------------------- The Museum and World Survival, in their own frames
const own = await page.evaluate(async () => {
  const g = window.__el.game; const w = window.__c; const out = {};
  g.startMuseum(); await new Promise((r) => setTimeout(r, 300));
  g.muNoClock = false; const held = g._muClockHeld; g._muClockHeld = () => false; g.mu.clock = 95; w.said = []; w.beeps = 0; w.stop = true; w.ended = false;
  for (let i = 0; i < 30 * 94.5; i++) g._muUpdateClock(1 / 30);
  out.museum = [w.clock(), w.beeps]; g._muClockHeld = held; w.stop = false; await w.menu();
  g.startUltimate(); await new Promise((r) => setTimeout(r, 300));
  const u = g.ut; w.said = []; w.beeps = 0; const fin = g._utFinalStart; let ended = false; g._utFinalStart = () => { ended = true; };
  for (let t = 700; t < 901 && !ended; t += 1 / 30) { u.elapsed = t; g._utRunClock(); }
  out.ult = [w.clock(), w.beeps]; g._utFinalStart = fin; u.timeUp = false; await w.menu();
  return out;
});
check(own.museum[0].join(' ') === '1 minute left. 30 seconds left. 5. 4. 3. 2. 1.' && own.museum[1] === 15, `The Museum: ${own.museum[0].join(' ')} ${own.museum[1]}`);
check(own.ult[0].join(' ') === WHOLE.join(' ') && own.ult[1] === 15, `World Survival: ${own.ult[0].join(' ')} ${own.ult[1]}`);

// ---------------------------------------------------------------- the events
const dir = path.join(desk, 'events'); const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')) : [];
check(files.length > 0, `${files.length} events to play`);
for (const f of files) {
  const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  const r = await page.evaluate(async (d) => {
    const g = window.__el.game; const w = window.__c; const sleep = (ms) => new Promise((x) => setTimeout(x, ms));
    const { checkEvent } = await import('./js/modes/events/schema.js'); const [ev, errs] = checkEvent(d); if (!ev || errs.length) return { skipped: errs.join() };
    g._toMenu(''); g.state = 'events_menu'; g._eventLoadThenStart(ev);
    for (let i = 0; i < 300 && g.state !== 'event'; i++) await sleep(50);
    if (g.state !== 'event') return { skipped: g.state };
    const out = { clock: g.evClock, cfg: ev.clock };
    if (g.evClock) {
      const fin = g._eventFinish; let ended = false; g._eventFinish = () => { ended = true; };
      const names = ['_bUpdate', '_evClimbing', '_eventUpdateHazards', '_eventUpdateCredits']; const kept = names.map((n) => g[n]);
      const m = await import('./js/clock.js'); void m;
      // (The clock alone: what comes after it in a frame is cut short by _bUpdate saying the frame is done.)
      g._bUpdate = () => true;
      g.timeLeft = 200; g.clockSeen = 0; g.lastBeepSecond = -1; w.said = []; w.beeps = 0;
      const tick = Object.getOwnPropertyNames(Object.getPrototypeOf(g)).concat(Object.keys(g)).find((n) => n === 'updateEventMode' || n === '_eventUpdate' || n === 'updateEvent'); out.tick = tick;
      for (let i = 0; i < 30 * 260 && !ended; i++) { if (g.state === 'event') g[tick](1 / 30); if (i % 300 === 0) await sleep(0); }
      out.said = w.clock(); out.beeps = w.beeps; out.ended = ended;
      names.forEach((n, i) => { g[n] = kept[i]; }); g._eventFinish = fin;
      g.timeLeft = 150; w.said = []; g.input('clock'); out.asked = w.said[0];
    }
    g._stopRunSounds(); g.runId += 1; g._toMenu('');
    return out;
  }, d);
  if (r.skipped || !r.clock) { console.log(`     ${f}: ${r.skipped || 'no clock'}`); continue; }
  const want = r.cfg.announce_every_seconds ? WHOLE : WHOLE.slice(3);
  check(r.ended && r.said.join(' ') === (r.cfg.countdown_seconds ? want : want.filter((t) => !/^\d\.$/.test(t))).join(' ') && r.beeps === (r.cfg.countdown_seconds ? 15 : 0) && r.asked === '2 minutes 30 seconds left.', `${f}: ${(r.said || []).join(' ')} ${r.beeps}; asked: ${r.asked} (${r.tick})`);
}

// ---------------------------------------------------------------- a monastery in every run
const monks = await page.evaluate(async () => {
  const g = window.__el.game; const w = window.__c; const out = { runs: [], other: {}, after: [] };
  for (let run = 0; run < 24; run++) {
    g.startUltimate(); await new Promise((r) => setTimeout(r, 10)); const u = g.ut; const has = () => u.world.areas.filter((a) => a.stem === 'evt_amb_monastery').length;
    const first = has(); const met1 = u.area && u.area.stem === 'evt_amb_monastery';
    for (const a of u.world.areas) if (a.stem) out.other[a.stem] = 1;
    g.updateUltimateMode(1 / 30); const known = !!u.monkMet;
    g._utNewWorld(); const second = has(); for (const a of u.world.areas) if (a.stem) out.other[a.stem] = 1;
    // not visited: the next world has it too
    u.monkMet = false; g._utNewWorld(); const third = has();
    out.runs.push([first, second, third, met1 === known, first && u.monkFrom === 1 ? met1 : null]);
    await w.menu();
  }
  out.kinds = Object.keys(out.other).length;
  return out;
});
check(monks.runs.every((r) => r[0] + r[1] >= 1), `24 runs, each with the monastery in its first world or its second (${monks.runs.filter((r) => r[0]).length} in the first)`);
check(monks.runs.every((r) => r[2] >= 1), 'and in the world after, for a player who has not been in it');
check(monks.runs.every((r) => r[3] && r[4] !== false), 'in the first world, you start in it, and that counts as met');
check(monks.kinds > 15, `the other safe zones keep their variety (${monks.kinds} backgrounds)`);

// ---------------------------------------------------------------- his opening lines, none again until all are used
const lines = await page.evaluate(async () => {
  const g = window.__el.game; const m = await import('./js/modes/cursedpark.js'); const out = { n: m.WIZARD_DUEL_LINES.ultimate.length, seq: [] };
  delete g.scores.settings.wizardSaid;
  for (let i = 0; i < 28; i++) { g.startWizard(); g.cp.ult = true; g.cp.lastLine = {}; g.cp.speaker = null; const ln = g._cpWizardSay('ultimate'); out.seq.push(ln ? +ln.id.split('.').pop() : 0); await window.__c.menu(); }
  out.kept = JSON.stringify(JSON.parse(JSON.stringify(g.scores.settings.wizardSaid)));
  const cv = (g.startWizard(), g._cpVoices()); out.has = m.WIZARD_DUEL_LINES.ultimate.map((_, i) => cv.has(m.duelLine('ultimate', i + 1))); await window.__c.menu();
  return out;
}).catch((e) => ({ error: String(e) }));
if (lines.error) check(false, lines.error); else {
  const sets = [0, 7, 14, 21].map((i) => new Set(lines.seq.slice(i, i + 7)).size);
  check(lines.n === 7 && sets.every((s) => s === 7), `seven lines, each once before any again: ${lines.seq.join(' ')}`);
  check(lines.seq.every((x, i) => !i || x !== lines.seq[i - 1]), 'and never the same twice running');
  check(lines.has.every(Boolean), 'all seven recorded in his voice');
}
await page.evaluate(() => { const g = window.__el.game; delete g.scores.settings.wizardSaid; g.scores.settings.wizardSaid = { ultimate: [1, 2, 3, 4, 5, 6] }; g.scores.save(); });
const again = await ctx.newPage(); again.on('pageerror', (e) => errors.push(String(e)));
await again.goto(base + '/play.html?desktop=1'); await again.click('#start');
await again.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 90000 });
await again.keyboard.press('ArrowUp'); await again.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
const next = await again.evaluate(() => { const g = window.__el.game; g.startWizard(); g.cp.lastLine = {}; const ln = g._cpWizardSay('ultimate'); return ln.id; });
check(next === 'wizard.duel.ultimate.7', 'remembered after the page is opened again: ' + next);
await again.close();
const chest = await page.evaluate(() => ['Twelve', '12 shots and 1 minute 30 seconds more in this world.', '1 minute 30 seconds more in this world.', '3 tower items, 40 health and 1 minute 30 seconds more in this world.'].slice(1).map((t) => window.__el.speech.bella.canSay(t)));
check(chest.every(Boolean), 'the chest\'s words are in her voice: ' + chest);
const unsaid = await page.evaluate(() => [...window.__c.unsaid].filter((t) => /second|minute|^\d\.$/.test(t)));
check(!unsaid.length, 'every word of time in Bella\'s voice: ' + unsaid.slice(0, 4).join(' | '));
check(errors.length === 0, 'no errors: ' + errors.slice(0, 2).join(' | '));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
