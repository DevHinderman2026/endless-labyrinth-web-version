// Web 11.9.0 (Russell, 1 January 2027): Shattered Heaven's ghosts wait three seconds and are heard one second after the glass; no
// glass is carried to the next room; Dungeon Keys' portal every two seconds, its guards spread out, and standing still is safe.
//   node --import ./tests/github-stub.mjs tests/web1190.mjs http://localhost:8765 [folder of the published events]
import fs from 'node:fs'; import path from 'node:path';
import { chromium } from 'playwright';
const base = process.argv[2] || 'http://localhost:8765'; const dir = process.argv[3] || '../winpub/events';
const load = (n) => JSON.parse(fs.readFileSync(path.join(dir, n + '-2026.json'), 'utf8'));
let failures = 0; const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e.stack || e)));
await page.goto(base + '/play.html?desktop=1'); await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 300000 });
await page.keyboard.press('ArrowUp'); await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
await page.evaluate(async () => {
  const G = window.__el.game; const real = G.frame.bind(G); G.frame = () => {}; const S = await import('./js/modes/events/schema.js');
  const t = window.__t = { S, sleep: (ms) => new Promise((x) => setTimeout(x, ms)), said: [] };
  const speak = G.tts.speak.bind(G.tts); G.tts.speak = (x, o) => { t.said.push(x); return speak(x, o); };
  t.go = async (s, each = null) => { const n = Math.round(s * 60); for (let i = 0; i < n; i++) { real(1 / 60); if (each && each((i + 1) / 60) === false) return; if (i % 60 === 0) await t.sleep(1); } };
  t.begin = async (raw) => { const d = structuredClone(raw); delete d.signature; d.start = '2026-12-01T00:00:00Z'; d.end = '2027-11-01T00:00:00Z'; const [ev, errs] = S.checkEvent(d); if (!ev || errs.length) throw new Error(errs.join());
    if (G.state === 'event') G.triggerGameOver(); G._toMenu(''); G.state = 'events_menu'; G._eventLoadThenStart(ev); for (let i = 0; i < 300 && G.state !== 'event'; i++) await t.sleep(50); await t.climb(); };
  t.climb = async () => { for (let i = 0; i < 200 && G.evClimbHold > 0; i++) await t.go(0.05); };
  t.onto = (th) => { G.playerPos = [Math.round(th.x / 3) * 3, Math.round(th.y / 3) * 3]; G.mOnStep(); };
});

// ---- Shattered Heaven
const h = await page.evaluate(async (raw) => {
  const G = window.__el.game; const t = window.__t; const o = { heard: [], stood: [], reach: [], least: 9, glass: [], carried: [] };
  await t.begin(raw); await t.go(3.2);
  for (let room = 0; room < 3; room++) {
    while (G.evItems.length) {
      const c = G.evItems[0]; G.playerPos = [Math.round(c.x / 3) * 3, Math.round(c.y / 3) * 3]; G.timeLeft = 170;
      for (const g of [...G.evHazards]) { G._mStop(g); } G.evHazards = [];
      const at = [...G.playerPos]; G.eventFire(); if (!G.evHazards.length) continue;
      const g = G.evHazards[0]; const from = [g.x, g.y]; let first = null; let moved = null; let hit = null; const before = G.evHazards.length;
      await t.go(12, (s) => { G.playerPos = [...at]; G.timeLeft = 170; const gain = G._bGain(g, g.kind);
        if (first === null && gain > 0.2) first = s; if (moved === null && Math.hypot(g.x - from[0], g.y - from[1]) > 0.01) moved = s;
        if (s > 1.4) { const d = Math.hypot(g.x - at[0], g.y - at[1]); o.least = Math.min(o.least, Math.max(0.12, 1 - d / 40) * gain); }
        if (hit === null && !G.evHazards.includes(g)) { hit = s; return false; } return true; });
      o.heard.push(first); o.stood.push(moved); if (hit !== null) o.reach.push(hit);
      o.glass.push(G._bFloorAt(at));
    }
    for (const g of [...G.evHazards]) G._mStop(g); G.evHazards = [];
    o.open = G.bExitOpen; t.onto(G.bExit); await t.go(0.1); await t.climb(); o.carried.push(G.bGlassExtra.size); o.level = G.bLevel;
  }
  return o;
}, load('shattered-heaven'));
const mm = (a) => `${Math.min(...a).toFixed(2)} to ${Math.max(...a).toFixed(2)}`;
check(h.heard.length > 6 && h.heard.every((x) => x >= 1 && x <= 1.2), `a ghost is heard one second after the glass (${mm(h.heard)})`);
check(h.stood.every((x) => x >= 3 && x <= 3.1), `and sets out after three (${mm(h.stood)})`);
check(Math.min(...h.reach) >= 6, `so none reaches you in under six seconds (${mm(h.reach)})`);
check(h.least >= 0.399, `and wherever it is, it is never under four tenths of its loudness (${h.least.toFixed(2)})`);
check(h.glass.every((x) => x === 'glass'), 'the broken glass lies where the case stood, and you walk on it');
check(h.level === 4 && h.carried.every((x) => x === 0), `the next room has no glass on its floor (${h.carried}, room ${h.level})`);

// ---- Trapped in Darkness
const d = await page.evaluate(async (raw) => {
  const G = window.__el.game; const t = window.__t; raw.cases.share = 1; raw.ending.levels = 9; const o = { carried: [], woke: null, smash: null };
  await t.begin(raw); await t.go(3.2);
  for (let lv = 0; lv < 3; lv++) {
    let first = true;
    while (G.evItems.length && G.bLevel === lv + 1) {
      const c = G.evItems[0]; const m = G.evHazards[0]; const rest = () => { m.x = c.x + 15; m.y = c.y; if (m.x > 38) m.x = c.x - 15; G._bRest(m, G.ev.hazards, [0, 1]); };
      for (const e of G.evHazards) { e.x = -900; e.y = -900; G._bRest(e, G.ev.hazards, [0, -1]); } rest();
      G.playerPos = [Math.round(c.x / 3) * 3, Math.round(c.y / 3) * 3]; G.eventFire();
      if (first && G.bLevel === lv + 1) { o.smash = m.state; rest(); o.floor = G._bFloorAt(); G.mOnStep(); o.woke = m.state; first = false; }
      for (const e of G.evHazards) { e.x = -900; e.y = -900; if (e.state !== 'rest') G._bRest(e, G.ev.hazards, [0, -1]); }
    }
    o.carried.push(G.bGlassExtra.size); await t.climb();
  }
  o.level = G.bLevel; return o;
}, load('trapped-in-darkness'));
check(d.smash === 'growl' && d.floor === 'glass' && d.woke === 'growl', `Trapped in Darkness: a smash wakes a creature five steps off, and so does a step on the glass (${JSON.stringify(d)})`);
check(d.level === 4 && d.carried.every((x) => x === 0), 'and no glass is carried to the next level');

// ---- Dungeon Keys
const k = await page.evaluate(async (raw) => {
  const G = window.__el.game; const t = window.__t; const o = { gaps: {}, near: 99, facing: 0, goal: 99, n: 0 };
  await t.begin(raw); await t.go(3.2);
  const a = window.__el.audio; const b = a.buffers.get('dry:' + G.mDoorSound); o.door = [G.mDoorSound, b && b.duration];
  const g0 = G.evHazards[0]; const hz = G.ev.hazards; const at = () => [...G.playerPos];
  // It has come to rest facing you, two steps off: standing still is safe; a step wakes it.
  G.playerPos = [0, 0]; G.bLastStepAt = G.evElapsed; await t.go(0.1); g0.x = 0; g0.y = -6; G._bRest(g0, hz, [0, 1]); await t.go(5, () => { if (g0.state !== 'rest') return false; }); o.still = g0.state;
  G.mOnStep(); await t.go(0.1); o.step = g0.state;
  // It charges, and you stand aside: it stops facing away from you.
  o.faced = 0; for (let i = 0; i < 40; i++) { G.playerPos = [0, 0]; g0.x = (i % 3) * 3 - 3; g0.y = 21 - (i % 5) * 3; G._bRest(g0, hz, [0, -1]); g0.state = 'charge'; g0.timer = 1.0; g0.target = null; await t.go(1.1); const dd = Math.hypot(g0.x, g0.y); const ahead = (-g0.x * g0.face[0] - g0.y * g0.face[1]) / dd; if (g0.state !== 'rest' || (dd <= 10.5 && ahead >= 0.707)) o.faced += 1; }
  // It catches you: a life, said, and it is at rest, away from you.
  t.said.length = 0; const lives = G.evLives; G.playerPos = [0, 0]; g0.x = 1; g0.y = 1; g0.state = 'charge'; g0.timer = 6; g0.age = 9; g0.target = null; await t.go(0.05); o.caught = [lives - G.evLives, t.said.join('|'), g0.state, Math.hypot(g0.x, g0.y)];
  await t.go(4); o.after = [lives - G.evLives];
  for (let run = 0; run < 12; run++) {
    await t.begin(raw);
    for (let cell = 1; cell <= 12; cell++) {
      const L = G.evHazards; for (let i = 0; i < L.length; i++) { const e = L[i]; o.n += 1; const dd = Math.hypot(e.x - G.playerPos[0], e.y - G.playerPos[1]); if (cell > 1) o.near = Math.min(o.near, dd);
        if (cell > 1) for (const th of [G.mKey, G.mExit]) o.goal = Math.min(o.goal, Math.hypot(e.x - th.x, e.y - th.y));
        if (cell > 1 && (dd <= 10.5 && ((G.playerPos[0] - e.x) * e.face[0] + (G.playerPos[1] - e.y) * e.face[1]) / dd >= 0.707)) o.facing += 1;
        for (let j = 0; j < i; j++) { const gp = Math.hypot(e.x - L[j].x, e.y - L[j].y); (o.gaps[L.length] ||= []).push(gp); } }
      o.size = G.arenaLimit; const hp = G.evLives;
      t.onto(G.mKey); await t.go(0.02); t.onto(G.mExit); await t.go(0.02); G.evLives = 3; await t.climb();
    }
  }
  const low = {}; for (const [n, x] of Object.entries(o.gaps)) low[n] = +(Math.min(...x) / 3).toFixed(1); o.gaps = low; return o;
}, load('dungeon-keys'));
check(Math.abs(k.door[1] - 2) < 0.01, `the portal calls every two seconds (${k.door})`);
check(k.still === 'rest' && k.step === 'growl', `a guard facing you waits while you stand still (${k.still}), and a step in front of it wakes it (${k.step})`);
check(k.faced === 0, `after a charge a guard never rests facing you (${k.faced} of 40 did)`);
check(k.caught[0] === 1 && /2 lives left/.test(k.caught[1]) && k.caught[2] === 'rest' && k.caught[3] >= 18 && k.after[0] === 1, `caught: one life, said, and the guard is at rest away from you (${JSON.stringify(k.caught)}, ${k.after})`);
check(k.size === 30 && k.near >= 17.9 && k.goal >= 7.5 && k.facing === 0, `the cell stays its size; no guard starts within six steps of you, beside the key or the portal, or facing you (${k.size}, ${k.near.toFixed(1)}, ${k.goal.toFixed(1)}, ${k.facing})`);
console.log('steps between the two nearest guards, by how many there are:', JSON.stringify(k.gaps));
check(k.gaps[2] >= 5.9 && k.gaps[5] >= 3.5, 'guards stand well apart, closer as there are more');
// ---- no weapon, no click; the pistol's click alone; the compass; the voice
const w = await page.evaluate(async () => {
  const G = window.__el.game; const t = window.__t; const a = window.__el.audio; const o = { quiet: {}, loud: {} };
  const played = []; const play = a.play.bind(a); a.play = (n, x) => { played.push([n, x]); return play(n, x); };
  const clicks = () => { played.length = 0; for (let i = 0; i < 3; i++) { G.input('space'); } return played.filter(([n]) => n === 'empty_click').length; };
  for (const m of ['Abyss', 'Museum', 'Park', 'Ship']) { if (G.state !== 'menu') G.triggerGameOver(); G._toMenu(''); G['start' + m](); await t.go(3); o.quiet[m] = [G.state, clicks()]; }
  G.triggerGameOver(); G._toMenu(''); G.startCursedPark(); await t.go(8); { const cp = G.cp; cp.brk = null; cp.lull = false; cp.wait = 0; cp.shots = 0; t.said.length = 0; o.loud.cursed = [clicks(), t.said.filter((x) => /No shots/.test(x)).length]; }
  // The same places in World Survival: the areas' own attack.
  const A = await import('./js/modes/ultimate/areas.js'); o.areas = {};
  for (const k of ['museum', 'abyss', 'voice', 'road', 'cave', 'park']) { const m = A.AREAS[k]; played.length = 0; m.attack(G, { x: { atts: [] } }); o.areas[k] = played.length; }
  const U = await import('./js/modes/ultimate.js'); o.level = U.COMPASS_PEAK * U.GUIDE_LEVEL / (0.3 * 0.6);
  const b = a.buffers.get('dry:ut_compass_8') || null; o.peak = b ? Math.max(...b.getChannelData(0)) : null;
  a.play = play;
  return o;
});
console.log(JSON.stringify(w));
check(Object.values(w.quiet).every((x) => x[1] === 0), 'no click where there is no weapon: The Abyss, The Museum, the Water Park, The Ship');
check(Object.values(w.areas).length === 6 && Object.values(w.areas).every((x) => x === 0), 'nor in those areas of World Survival and Chaos Mode');
check(w.loud.cursed[0] === 3 && w.loud.cursed[1] === 0, 'The Cursed Park with no shots: the click alone, nothing said');
check(Math.abs(w.level - 4) < 0.01, 'the compass beep is four times as strong');
const V = await import('../js/voice-text.js'); const lines = JSON.parse(fs.readFileSync(new URL('../tools/voice/voice-lines.json', import.meta.url), 'utf8')).bella;
const B = await import('../js/voice-text.js');
const entries = lines.map((x) => ({ name: x.name, key: B.sentencesOf(x.text).map((s) => B.keyOf(B.wordsOfSentence(s).words)).join(' '), end: x.end, k: x.kind }));
const index = V.makeIndex(entries); const says = (s) => (V.plan(s, index) || []).flat().map((p) => p.name);
for (const s of ['18 shots.', '2 lives. 18 shots. Score 40.', '12 shots of ammo.', 'Nearby: ammo, 5 steps away, starting east, straight ahead.', '118 health left.']) { const n = says(s); check(n.some((x) => x.startsWith('vb_again_')), `"${s}" uses the new recordings (${n})`); }
check(says('Level 18.').join() && !says('Level 18.').some((x) => x.startsWith('vb_again_')) && says('15 shots.').some((x) => x.startsWith('vb_15_')), 'Level 18 and fifteen stay as they were');
check(!errors.length, 'no errors: ' + errors.slice(0, 2).join(' | '));
await browser.close(); console.log(failures ? failures + ' FAILED' : 'ALL PASSED'); process.exit(failures ? 1 : 0);
