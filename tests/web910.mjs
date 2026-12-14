// Web 9.1.0 (11 December 2026): events turn with you on the website.
// Russell: "it's time for the event system to have the same turning dynamics as all the other modes",
// with a sidestep on a two-finger swipe (Shift with an arrow on a computer). His choices:
// - a step goes to the next square nearest the way you face, diagonals included;
// - any step collects, forward, back or to the side;
// - an event with a clock has 15 percent more time (not Survive);
// - the laser takes what is centred ahead of you or behind you, as in Battle;
// - Reflex and Dance keep north ahead;
// - a Daily Challenge mission turns from the challenge of 12 December 2026;
// - and (Shattered Heaven) a new room starts with no broken glass on the floor.
//   node --import ./tests/github-stub.mjs tests/web910.mjs http://localhost:8765 [Shattered Heaven's file]

import { chromium } from 'playwright';
import fs from 'fs';

const base = process.argv[2] || 'http://localhost:8765';
const shattered = process.argv[3] || null;
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 180000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
check(true, 'game started');

// Start an event: the defaults with changes by path, or a whole event's data.
async function start(mission, changes = {}, data = null) {
  return page.evaluate(async ({ mission, changes, data }) => {
    const { DEFAULTS, checkEvent } = await import('./js/modes/events/schema.js');
    const G = window.__el.game;
    let d = data;
    if (!d) {
      d = structuredClone(DEFAULTS);
      Object.assign(d, { id: 'test-event', name: 'Test', mission, start: '2026-01-01T00:00:00Z', end: '2027-01-01T00:00:00Z' });
      for (const [p, v] of Object.entries(changes)) {
        const parts = p.split('.'); let o = d;
        for (const k of parts.slice(0, -1)) o = o[k];
        o[parts[parts.length - 1]] = v;
      }
    }
    delete d.signature;
    const [ev, errs] = checkEvent(d);
    if (errs.length || !ev) return { errs };
    if (G.state === 'event') G.triggerGameOver();
    G._toMenu('');
    G.state = 'events_menu';
    G._eventLoadThenStart(ev);
    for (let i = 0; i < 300 && G.state !== 'event'; i++) await new Promise((res) => setTimeout(res, 50));
    for (let i = 0; i < 100 && G.evClimbHold > 0; i++) G.frame(0.1);
    return { state: G.state, errs: [] };
  }, { mission, changes, data });
}

const inGame = (src) => page.evaluate((src) => {
  const G = window.__el.game;
  // A quick turn, landed (a quick turn sweeps over an eighth of a second).
  const turn = (dir, n = 1) => { for (let i = 0; i < n; i++) { G.input(dir); for (let f = 0; f < 12; f++) G.frame(1 / 60); } };
  return new Function('G', 'turn', src)(G, turn);
}, src);

// ------------------------------------------------------------ turning and steps
let st = await start('collect', { time_limit_seconds: 120, 'item.total': 0 });
check(st.state === 'event' && !st.errs.length, `a collecting event starts: ${JSON.stringify(st)}`);
let r = await inGame(`
  const out = { turns: G._turnsNow(), hold: G.gestures.turnHold, side: G.gestures.sideStep, clock: G.timeLeft };
  for (const th of G.evItems) G._mStop(th);
  G.evItems = [];
  G.playerPos = [0, 0];
  G.input('up'); out.north = [...G.playerPos];
  turn('right'); out.face30 = Math.round(G.tn.face * 180 / Math.PI);
  G.input('up'); out.ne = [...G.playerPos];
  turn('right', 2); out.face90 = Math.round(G.tn.face * 180 / Math.PI);
  G.input('up'); out.east = [...G.playerPos];
  G.input('down'); out.back = [...G.playerPos];
  G.input('side_left'); out.sideL = [...G.playerPos];
  G.input('side_right'); out.sideR = [...G.playerPos];
  turn('left', 3);
  G.input('side_right'); out.northSideR = [...G.playerPos];
  out.report = (G._facingTail());
  return out;
`);
check(r.turns && r.hold && r.side, `an event turns, and asks for held turns and sidesteps: ${JSON.stringify(r)}`);
check(r.clock > 118 && r.clock <= 120, `(9.1.5) the clock is the file's own, with no 15 percent added: 120 stays 120 (${r.clock.toFixed(1)} after a few frames)`);
check(r.north[0] === 0 && r.north[1] === -3, `facing north, a step goes one square north: ${r.north}`);
check(r.face30 === 30 && r.ne[0] === 3 && r.ne[1] === -6, `turned 30 degrees, a step goes to the nearest square, north-east: ${r.ne}`);
check(r.face90 === 90 && r.east[0] === 6 && r.east[1] === -6, `facing east, a step goes east: ${r.east}`);
check(r.back[0] === 3 && r.back[1] === -6, `a step back goes west, straight back: ${r.back}`);
check(r.sideL[0] === 3 && r.sideL[1] === -9, `facing east, a sidestep left goes north: ${r.sideL}`);
check(r.sideR[0] === 3 && r.sideR[1] === -6, `and a sidestep right comes back south: ${r.sideR}`);
check(r.northSideR[0] === 6 && r.northSideR[1] === -6, `facing north again, a sidestep right goes east: ${r.northSideR}`);
check(/Facing north/.test(r.report), `the report ends with the way you face: ${r.report}`);

// Any step collects: a sidestep onto an item takes it.
r = await inGame(`
  G.playerPos = [0, 0]; G._face(0, true);
  G.evCollected = 0;
  const th = new G._Thing(3.4, 0.6); th.value = 0;
  th.channel = G.audio.play(G.evBeacon, { loops: -1, volume: 0.2 });
  G.evItems = [th];
  G.input('side_right'); G.frame(1 / 30);
  return { collected: G.evCollected, pos: [...G.playerPos] };
`);
check(r.collected === 1, `a sidestep onto an item collects it: ${JSON.stringify(r)}`);

// A diagonal step between two walls that meet only at their corners is stopped.
r = await inGame(`
  G.playerPos = [0, 0]; G._face(Math.PI / 4, true);
  G.bWalls = new Set(['1,0', '0,-1']);
  G.input('up');
  const shut = [...G.playerPos];
  G.bWalls = new Set(['1,0']);
  G.input('up');
  const open = [...G.playerPos];
  G.bWalls = new Set();
  return { shut, open };
`);
check(r.shut[0] === 0 && r.shut[1] === 0, `a diagonal step between two corners is stopped: ${r.shut}`);
check(r.open[0] === 3 && r.open[1] === -3, `with one of them open, it goes through: ${r.open}`);

// Shift with the right arrow is a sidestep on a computer; Shift is not a turn.
r = await inGame(`
  G.playerPos = [0, 0]; G._face(0, true);
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true }));
  document.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight', shiftKey: true }));
  for (let f = 0; f < 12; f++) G.frame(1 / 60);
  return { pos: [...G.playerPos], face: G.tn.face };
`);
check(r.pos[0] === 3 && r.pos[1] === 0 && r.face === 0, `Shift with the right arrow steps east without turning: ${JSON.stringify(r)}`);

// A two-finger swipe right is a sidestep; a two-finger tap is still the attack.
r = await inGame(`
  G.playerPos = [0, 0]; G._face(0, true);
  const gs = G.gestures; const got = [];
  const was = gs.emit; gs.emit = (g, o) => { got.push(g); was(g, o); };
  const T = (id, x, y) => ({ identifier: id, clientX: x, clientY: y });
  const ev = (changed, all) => ({ changedTouches: changed, touches: all, preventDefault() {} });
  gs._start(ev([T(1, 100, 300)], [T(1, 100, 300)]));
  gs._move(ev([T(1, 125, 302)], [T(1, 125, 302)]));
  gs._start(ev([T(2, 160, 300)], [T(1, 125, 302), T(2, 160, 300)]));
  gs._move(ev([T(1, 150, 303), T(2, 200, 302)], [T(1, 150, 303), T(2, 200, 302)]));
  gs._end(ev([T(1, 150, 303), T(2, 200, 302)], []));
  const pos = [...G.playerPos];
  for (let f = 0; f < 20; f++) G.frame(1 / 60);
  gs._start(ev([T(3, 100, 300), T(4, 160, 300)], [T(3, 100, 300), T(4, 160, 300)]));
  gs._end(ev([T(3, 100, 300), T(4, 160, 300)], []));
  gs.emit = was;
  return { got, pos, face: G.tn.face };
`);
check(r.got[0] === 'side_right' && r.pos[0] === 3 && r.pos[1] === 0 && r.face === 0, `a two-finger swipe right is a sidestep, even when one finger sets off first: ${JSON.stringify(r)}`);
check(r.got.includes('space'), `a two-finger tap is still the attack: ${JSON.stringify(r.got)}`);

// ------------------------------------------------------------ the laser, by the way you face
st = await start('hunt', { 'hazards.count': 1, 'hazards.can_be_shot': true, 'hazards.behavior': 'guard', 'weapon.enabled': true, 'weapon.start_shots': 5 });
check(st.state === 'event', `a hunt starts: ${JSON.stringify(st)}`);
r = await inGame(`
  G.evHazards.forEach((h) => { h.x = 15; h.y = 0; h.hits = 0; });
  G.playerPos = [0, 0]; G._face(0, true);
  G.input('space');
  const northHits = G.evHazards[0].hits;
  turn('right', 3);
  G.input('space');
  const eastHits = G.evHazards[0].hits + (G.evHazards[0].downFor >= 0 ? 1 : 0);
  return { northHits, eastHits, face: Math.round(G.tn.face * 180 / Math.PI) };
`);
check(r.northHits === 0 && r.eastHits >= 1 && r.face === 90, `the laser takes what you face, not what is north: ${JSON.stringify(r)}`);

// ------------------------------------------------------------ Survive keeps its clock; Reflex keeps north
st = await start('survive', { time_limit_seconds: 120, 'hazards.count': 1 });
r = await inGame(`return { clock: G.timeLeft, turns: G._turnsNow() };`);
check(r.turns && r.clock > 118 && r.clock <= 120, `Survive turns, and keeps its clock: ${JSON.stringify(r)}`);

st = await start('reflex', { time_limit_seconds: 120 });
r = await inGame(`
  const out = { turns: G._turnsNow(), side: G.gestures.sideStep, clock: G.timeLeft };
  G.input('right');
  out.face = G.tn.face;
  return out;
`);
check(!r.turns && !r.side && r.face === 0 && r.clock > 118 && r.clock <= 120, `Reflex keeps north ahead, its swipes and its clock: ${JSON.stringify(r)}`);

// ------------------------------------------------------------ fishing casts the way you face
st = await start('fishing', { time_limit_seconds: 120 });
if (st.state === 'event') {
  r = await inGame(`
    G.playerPos = [0, 0];
    const fish = G.evItems[0];
    if (!fish) return { none: true };
    G.evItems = [fish]; fish.x = 6; fish.y = 0; fish.goal = [6, 0];
    G._face(Math.PI / 2, true);
    const before = G.evCollected;
    G.mCastReady = 0;
    G.input('space');
    return { caught: G.evCollected - before };
  `);
  check(r.none || r.caught === 1, `a cast goes out the way you face: ${JSON.stringify(r)}`);
}

// ------------------------------------------------------------ the Daily Challenge
r = await page.evaluate(async () => {
  const d = await import('./js/daily.js');
  const out = {};
  for (const day of ['2026-12-09', '2026-12-13', '2026-12-15']) {
    const ch = d.challengeFor(day);
    out[day] = { kind: ch.kind, mission: ch.mission, turns: d.missionTurns(ch), limit: ch.limit, evLimit: ch.ev && ch.ev.time_limit_seconds, moves: ch.moves.slice(0, 40) };
  }
  return out;
});
check(r['2026-12-09'].kind === 'mission' && !r['2026-12-09'].turns && /never turn/.test(r['2026-12-09'].moves), `a mission before 12 December keeps north ahead: ${JSON.stringify(r['2026-12-09'])}`);
check(r['2026-12-13'].turns && r['2026-12-13'].limit === 120, `a mission to last until the clock ends turns, with its clock unchanged: ${JSON.stringify(r['2026-12-13'])}`);
check(r['2026-12-15'].turns && r['2026-12-15'].limit === 210 && r['2026-12-15'].evLimit === 210 && /turns with you/.test(r['2026-12-15'].moves),
  `a mission from 12 December turns, on its own clock (9.1.5: no 15 percent): ${JSON.stringify(r['2026-12-15'])}`);

// ------------------------------------------------------------ Shattered Heaven: no glass in a new room
if (shattered) {
  const data = JSON.parse(fs.readFileSync(shattered, 'utf8'));
  data.start = '2026-01-01T00:00:00Z'; data.end = '2027-01-01T00:00:00Z';
  st = await start(null, {}, data);
  check(st.state === 'event', `Shattered Heaven starts: ${JSON.stringify(st)}`);
  r = await inGame(`
    const out = { first: G.bGlassExtra.size + [...G.bPatch].length };
    const cased = G.evItems.filter((t) => t.cased);
    out.cases = cased.length;
    for (const th of cased) { G.playerPos = [Math.round(th.x / 3) * 3, Math.round(th.y / 3) * 3]; G._bSmash(th); if (G.state !== 'event') break; }
    out.glassAfterSmash = G.bGlassExtra.size;
    out.open = G.bExitOpen;
    const level = G.bLevel;
    if (G.bExit) { G.playerPos = [Math.round(G.bExit.x / 3) * 3, Math.round(G.bExit.y / 3) * 3]; G.evLastStep = [0, -1]; G.frame(1 / 30); }
    for (let i = 0; i < 100 && G.evClimbHold > 0; i++) G.frame(0.1);
    out.levelUp = G.bLevel > level;
    out.glassNewRoom = G.bGlassExtra.size;
    out.patch = [...G.bPatch].length;
    out.floorAtFeet = G._bFloorAt();
    return out;
  `);
  check(r.cases > 0 && r.glassAfterSmash > 0, `smashing the cases leaves glass round them: ${JSON.stringify(r)}`);
  check(r.levelUp && r.glassNewRoom === 0 && r.patch === 0 && r.floorAtFeet !== 'glass', `the next room has no glass on the floor at all: ${JSON.stringify(r)}`);
}

// ------------------------------------------------------------ Call of Fate: turn toward the bell and walk to it
const cof = shattered ? shattered.replace('shattered-heaven-2026.json', 'call-of-fate-2026.json') : null;
if (cof && fs.existsSync(cof)) {
  const data = JSON.parse(fs.readFileSync(cof, 'utf8'));
  data.start = '2026-01-01T00:00:00Z'; data.end = '2027-01-01T00:00:00Z';
  st = await start(null, {}, data);
  check(st.state === 'event', `Call of Fate starts: ${JSON.stringify(st)}`);
  r = await inGame(`
    // The false bells are set aside (a player hears them apart); the real one is walked to by
    // facing it, as a player turns until it is centred, a step at a time.
    for (const f of G.evFakes) G._mStop(f);
    G.evFakes = [];
    const bell = G.evItems[0];
    if (!bell) return { none: true };
    const start = G.evCollected; let steps = 0;
    for (; steps < 40 && G.evCollected === start && G.state === 'event'; steps++) {
      const dx = bell.x - G.playerPos[0]; const dy = bell.y - G.playerPos[1];
      G._face(Math.atan2(dx, -dy), true);
      G.input('up');
      G.frame(1 / 30);
    }
    return { rang: G.evCollected - start, steps, angle: Math.round(Math.atan2(bell.x, -bell.y) * 180 / Math.PI) };
  `);
  check(r.none || r.rang === 1, `facing the bell and walking straight on rings it: ${JSON.stringify(r)}`);
}

// ------------------------------------------------------------ every event in the folder, played at random with the new gestures
if (shattered) {
  const dir = shattered.replace(/[^/]*$/, '');
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json'))) {
    const data = JSON.parse(fs.readFileSync(dir + f, 'utf8'));
    data.start = '2026-01-01T00:00:00Z'; data.end = '2027-01-01T00:00:00Z';
    const before = errors.length;
    st = await start(null, {}, data);
    if (st.errs && st.errs.length) { check(false, `${f} starts: ${st.errs.join(' | ').slice(0, 200)}`); continue; }
    r = await page.evaluate(() => {
      const G = window.__el.game;
      const keys = ['up', 'up', 'down', 'left', 'right', 'side_left', 'side_right', 'space', 'enter', 'clock', 'turn_left_start', 'turn_end', 'turn_right_start', 'turn_end'];
      let bad = null; let frames = 0; let offGrid = 0;
      try {
        for (; frames < 40 * 30 && G.state === 'event'; frames++) {
          G.frame(1 / 30);
          if (G.state !== 'event') break;
          if (frames % 5 === 0) G.input(keys[Math.floor(Math.random() * keys.length)]);
          const [x, y] = G.playerPos;
          if (Math.abs(x / 3 - Math.round(x / 3)) > 1e-6 || Math.abs(y / 3 - Math.round(y / 3)) > 1e-6) offGrid += 1;
        }
      } catch (e) { bad = String(e && e.stack || e).slice(0, 400); }
      const out = { bad, frames, state: G.state, offGrid, turns: G.ev ? G._evTurns() : null };
      if (G.state === 'event') G.triggerGameOver();
      return out;
    });
    check(!r.bad && r.offGrid === 0 && errors.length === before, `${f} plays at random with turning and sidesteps, always on a square: ${JSON.stringify(r)}`);
  }
}

check(errors.length === 0, `no page errors: ${errors.slice(0, 3).join(' | ')}`);
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
