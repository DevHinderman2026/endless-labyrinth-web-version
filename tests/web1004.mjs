// Web 10.0.4 (22 December 2026, Russell, after Storm Chase's shelter: "Fix the event system to[o]"): whatever you collect or walk
// into in an event is reached by a forward step taken at it, never stepped past. Real events, walked by a player who corrects his
// way only once it is 40 degrees off; and what must not change: the choices that cost you, dangers, standing still, corners.
// Run with the site served (python3 -m http.server 8765):
//   node --import ./tests/github-stub.mjs tests/web1004.mjs http://localhost:8765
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
  const g = window.__el.game; const { checkEvent } = await import('./js/modes/events/schema.js');
  const sleep = (ms) => new Promise((x) => setTimeout(x, ms)); const out = { runs: {} };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); const to = (t) => Math.atan2(t.x - g.playerPos[0], -(t.y - g.playerPos[1]));
  const EXTRA = { sonar: { walls: { on: true } }, sort: { item: { beacon_set: ['evt_chime_clear.ogg', 'evt_energy_hum.ogg'] } } };
  const begin = async (mission, extra = {}) => {
    if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); }
    const [ev, errs] = checkEvent({ format: 4, id: 'web1004', enabled: true, name: 'T', description: 'T.', start: '2026-01-01T00:00:00Z', end: '2026-12-31T00:00:00Z', mission, room_size: 60, ...extra });
    if (!ev || errs.length) return errs.join(' / ') || 'no event';
    g.startEvent(ev); await sleep(150); return '';
  };
  const tick = () => { g.timeLeft = 100; g.evClimbHold = 0; g.bStormLeft = 40; if (g.mBomb) g.mBomb.age = 50; g.evHazards = []; g.evLives = 9; for (const t of g.evItems || []) if (g.ev.mission === 'whack') t.age = 50; g.updateEventMode(1 / 60); };
  // What you are walking at, and how to tell that it was reached.
  const first = () => (g.evItems || [])[0];
  const aims = {
    collect: first, whack: first, relay: first, credits: () => (g.evCredits || [])[0],
    keys: () => (g.mHasKey ? g.mExit : g.mKey), escape: () => g.mExit, silent: () => g.mExit, detector: () => g.mBuried,
    bomb: () => (g.mCarryingBomb ? g.mSafe : g.mBomb), deliver: () => (g.mCarry ? g.mDropoff : first()), rescue: () => { const t = first(); if (t && t.goal === 'follow') { t.x = g.mHome.x; t.y = g.mHome.y; return null; } return t; },      // (home is reached by the one following you, not by a step)
    storm: () => g.bShelter, redlight: () => g.x.goal };
  const walked = g.evWalkedUpTo;
  const walk = async (name, fixed) => {
    const mission = name === 'credits' ? 'collect' : name;
    const err = await begin(mission, name === 'credits' ? { time_credits: { enabled: true } } : EXTRA[name] || {}); if (err) return { err };
    if (!fixed) g.evWalkedUpTo = () => false;
    const res = { n: 0, past: 0, lost: 0 }; let same = null; let steps = 0; let at = [];
    for (let i = 0; i < 9000 && res.n < 200; i++) {
      if (g.state !== 'event') { res.ended = g.state; break; }
      if (name === 'credits' && !(g.evCredits || []).length) g._eventSpawnCredit();
      if (name === 'redlight') { g.x.green = true; g.x.left = 50; }
      const t = aims[name](); if (!t) { tick(); if (i % 50 === 0) await sleep(1); continue; }
      if (t !== same || at[0] !== t.x || at[1] !== t.y) { if (same) res.n += 1; same = t; at = [t.x, t.y]; steps = 0; }
      if (Math.abs(wrap(to(t) - g.tn.face)) > 0.7) g.tn.face = (Math.round(to(t) / (Math.PI / 6)) * (Math.PI / 6) + 2 * Math.PI) % (2 * Math.PI);
      const off = Math.abs(wrap(to(t) - g.tn.face)); const d = Math.hypot(t.x - g.playerPos[0], t.y - g.playerPos[1]); const p = [...g.playerPos];
      g.input('up'); if (p[0] === g.playerPos[0] && p[1] === g.playerPos[1]) g.tn.face = (to(t) + 2 * Math.PI) % (2 * Math.PI);      // (stopped by the edge of the room: he turns)
      tick(); steps += 1;
      const still = g.state === 'event' && aims[name]() === t && t.x === at[0] && t.y === at[1];
      if (still && off <= Math.PI / 4 && d <= 4.5 && (p[0] !== g.playerPos[0] || p[1] !== g.playerPos[1]) && Math.abs(wrap(to(t) - g.tn.face)) > Math.PI / 2) res.past += 1;
      if (steps > 80) { res.lost += 1; g.playerPos = [0, 0]; g.evAim = null; steps = 0; }
      if (i % 50 === 0) await sleep(1);
    }
    g.evWalkedUpTo = walked; return res;
  };
  delete g.evWalkedUpTo;
  for (const name of Object.keys(aims)) out.runs[name] = { before: await walk(name, false), now: await walk(name, true) };
  // The rule itself, in an event that turns.
  await begin('collect'); g.evHazards = []; g.evItems = [];
  const step = (x, y, face = 0) => { g.playerPos = [0, 0]; g.evAim = null; g.tn.face = face; g.input('up'); return [x, y]; };
  const slant = Math.PI / 6 + 0.02;      // (a slanting step, to 3,-3, past a thing nearly straight ahead)
  let t = step(0.3, -3.4, slant); out.at = g.playerPos.join();
  out.rule = { taken: g.evSteppedOnto(t), choose: g.evSteppedOnto(t, undefined, false, true), danger: g.evSteppedOnto(t, 3, true) };
  // Laid down near you a moment after the step: not taken without another.
  // (A step looks at once at what it reached: the first look is the step's own.)
  step(0, 0, slant); out.firstFrame = g.evSteppedOnto([0.3, -3.4]); g.updateEventMode(1 / 60); out.later = g.evSteppedOnto([0.3, -3.4]);
  // Round the corner of two walls that touch: not reached.
  const shut = g._evCornerShut; t = step(2.4, -4.9); out.open = g.evSteppedOnto(t); g._evCornerShut = () => true; out.corner = g.evSteppedOnto(t); g._evCornerShut = shut; delete g._evCornerShut;
  // The missions where the wrong one costs you ask the older question.
  const asked = {}; const real = g.evSteppedOnto;
  for (const m of ['memory', 'pairs', 'order', 'sort', 'odd', 'code', 'courier', 'decoys', 'sonar']) {
    const err = await begin(m, EXTRA[m]); if (err) { asked[m] = err; continue; }
    const seen = new Set(); g.evSteppedOnto = (p, a, exact, choose) => { seen.add(choose ? 'choose' : exact ? 'exact' : 'plain'); return false; };
    if (m === 'sort') g.mHeld = g.mBins[0].beacon;
    for (let i = 0; i < 30; i++) { g.timeLeft = 100; g.evClimbHold = 0; g.updateEventMode(0.3); }
    asked[m] = [...seen].sort().join(); g.evSteppedOnto = real; delete g.evSteppedOnto;
  }
  out.asked = asked;
  return out;
});
for (const [k, v] of Object.entries(r.runs)) console.log(k, JSON.stringify(v));
console.log(JSON.stringify({ ...r, runs: undefined }));
for (const [k, v] of Object.entries(r.runs)) check(!v.now.err && v.now.n >= 20 && v.now.past === 0 && v.now.lost === 0, `${k}: ${v.now.n} walked at, ${v.now.past} stepped past (before: ${v.before.past} of ${v.before.n})`);
check(Object.values(r.runs).reduce((a, v) => a + (v.before.past || 0), 0) > 20, 'and without the fix some were');
check(r.at === '3,-3' && r.rule.taken && !r.rule.choose && !r.rule.danger, 'a slanting step past a thing ahead takes it; a pad that could be the wrong one, or a danger, is not touched by it');
check(r.firstFrame && !r.later, 'only the step itself takes it: nothing laid down near you afterwards');
check(r.open && !r.corner, 'and never round the corner of two walls that touch');
// (10.0.21, the bug hunt: Odd One Out asks first for the thing whose own square you stand in, then by the same rule as before.)
check(['memory', 'pairs', 'code', 'courier'].every((m) => r.asked[m] === 'choose') && /choose/.test(r.asked.odd) && /choose/.test(r.asked.order) && /choose/.test(r.asked.sort) && r.asked.decoys === 'exact,plain' && r.asked.sonar === 'plain', `where the wrong one costs you, nothing has changed (${JSON.stringify(r.asked)})`);
check(errors.length === 0, 'no errors: ' + errors.slice(0, 2).join(' | '));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
