// Web 9.1.12 (Russell, 15 December 2026), played in the real game, in Chromium through Playwright: the Edge in
// Ultimate Mode and in a Chaos world is crossed the very same way as The Edge itself and a Chaos Edge level.
// Run: serve the site folder (python3 -m http.server 8765), then
//   node --import ./tests/github-stub.mjs tests/web9112b.mjs http://localhost:8765
// One scripted player, who goes only by what is heard (the glass's clink or whoosh, the kicked stone), crosses
// The Edge, a Chaos Edge level, an Edge area of an Ultimate world and an Edge area of a Chaos world, by one and
// the same method. It cannot hear: it checks what plays, and where each sound is placed. (tests/web9112.mjs
// checks the layouts and the rules themselves, in Node alone.)

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/rate limit|Failed to load resource/.test(m.text())) errors.push(m.text()); });
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => { localStorage.clear(); window.__elNoChests = true; });
await page.reload();
await page.evaluate(() => { window.__elNoChests = true; });
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 120000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await page.evaluate(() => {
  const g = window.__el.game; const a = window.__el.audio;
  const T = window.__t = { placed: [] };
  // Every sound played at a place: its name, the place, where you stood and the way you faced.
  const faceNow = () => (g.state === 'ultimate' && g.ut ? g.ut.face : (g.tn ? g.tn.face : 0));
  const play = a.play.bind(a);
  a.play = (name, opts = {}) => { if (opts && opts.at) T.placed.push({ name, pos: [...opts.at], from: [...g.playerPos], face: faceNow() }); return play(name, opts); };
  const up = g._utPlay.bind(g);
  g._utPlay = (name, pos, ...r) => { if (pos) T.placed.push({ name, pos: [...pos], from: [...g.playerPos], face: faceNow() }); return up(name, pos, ...r); };
  // How far to one side of straight ahead a sound was placed, in degrees.
  T.off = (s) => { let b = Math.atan2(s.pos[0] - s.from[0], -(s.pos[1] - s.from[1])) - s.face; while (b > Math.PI) b -= 2 * Math.PI; while (b < -Math.PI) b += 2 * Math.PI; return Math.abs(b * 180 / Math.PI); };
  T.frames = (seconds, dt = 1 / 30) => { for (let i = 0; i < Math.round(seconds / dt); i++) g.frame(dt); };
  T.toMenu = () => { if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.daily = null; g.state = 'menu'; g._refreshMenu(); } };
  g.scores.settings.turnTold = true;
  // The one way across, by ear: glass ahead (toward the buzzer); a clink, step; a whoosh, glass to one side,
  // then the other; after a step to the side, ahead again, keeping to that side until ahead is safe. `io`:
  //   face(dir, i)  turn to a main direction of the world, a little off it (as a player is)
  //   throwGlass()  -> 'stone' | 'whoosh' | null, from what was heard
  //   step()        one step forward
  //   over()        the crossing is done, or lost
  T.byEar = (fwd, io, limit = 400) => {
    const left = [fwd[1], -fwd[0]]; const right = [-fwd[1], fwd[0]];
    let side = null; let steps = 0; let throws = 0;
    for (let i = 0; i < limit && !io.over(); i++) {
      io.face(fwd, i); throws += 1;
      if (io.throwGlass() === 'stone') { io.step(); steps += 1; side = null; continue; }
      let moved = false;
      for (const d of side ? [side] : [left, right]) { io.face(d, i); throws += 1; if (io.throwGlass() === 'stone') { io.step(); steps += 1; side = d; moved = true; break; } }
      if (!moved) break;
    }
    return { steps, throws };
  };
  T.wobble = (i) => ((i * 7) % 9 - 4) * 8 * Math.PI / 180;     // up to 32 degrees off, either way
  T.heard = (from) => { const s = T.placed.slice(from).find((x) => /^ed_glass_(stone|whoosh)$/.test(x.name)); return s ? (s.name === 'ed_glass_stone' ? 'stone' : 'whoosh') : null; };
});

// ------------------------------------------------------------------ 1. The Edge itself, and a Chaos Edge level
const mode = await page.evaluate(async () => {
  const g = window.__el.game; const T = window.__t; const out = { runs: [] };
  const E = await import('./js/modes/edge.js');
  const cross = () => {
    const ed = g.ed; const k = E.mainOf(g.tn.face);
    const fwd = [[0, -1], [1, 0], [0, 1], [-1, 0]][k];
    // (9.1.13) First, from the middle of the starting square: back up two steps, turned a little off. The second
    // brings you to the edge behind you, and the stone it kicks is heard straight behind you.
    const back = [];
    for (const turn of [0, 25, -30]) {
      const start = [...ed.cell]; const p0 = [...g.playerPos];
      g._turnStop(); g._face(k * Math.PI / 2 + turn * Math.PI / 180, true);
      const n = T.placed.length;
      g.input('down'); const early = T.placed.slice(n).filter((s) => s.name === 'ed_kick').length;
      g.input('down');
      const kk = T.placed.slice(n).filter((s) => s.name === 'ed_kick');
      back.push(early === 0 && kk.length === 1 && Math.abs(T.off(kk[0]) - 180) < 0.01 && !ed.falling);
      ed.cell = start; g.playerPos = p0;
    }
    g._turnStop(); g._face(k * Math.PI / 2, true);
    const n0 = T.placed.length; const before = ed.crossed; const lvl = g.level;
    let offMiddle = 0;
    const r = T.byEar(fwd, {
      face: (d, i) => { g._turnStop(); g._face(Math.atan2(d[0], -d[1]) + T.wobble(i), true); },
      throwGlass: () => { const n = T.placed.length; ed.throwT = 0; g.input('space'); return T.heard(n); },
      step: () => { g.input('up'); const p = g.playerPos; if (Math.abs(p[0] / 3 - Math.round(p[0] / 3)) > 1e-9 || Math.abs(p[1] / 3 - Math.round(p[1] / 3)) > 1e-9) offMiddle += 1; },
      over: () => g.ed !== ed || ed.next || ed.falling || ed.done || ed.dead || ed.crossed > before || g.level !== lvl,
    });
    const mine = T.placed.slice(n0);
    const glass = mine.filter((s) => /^ed_glass_/.test(s.name)); const kicks = mine.filter((s) => s.name === 'ed_kick');
    return { ...r, back, done: ed.crossed > before || !!ed.done || g.level !== lvl, fell: !!ed.falling || !!ed.dead, offMiddle,
      glass: glass.length, glassWorst: Math.max(0, ...glass.map(T.off)), kicks: kicks.length, kickWorst: Math.max(0, ...kicks.map(T.off)) };
  };
  // The Edge: three crossings in a row.
  T.toMenu();
  g.startEdge(); T.frames(0.2);
  for (let i = 0; i < 3; i++) { out.runs.push({ where: 'The Edge', ...cross() }); T.frames(2.0); }
  // A Chaos Edge level.
  T.toMenu();
  g._chaosPickNext = () => 'edge';
  g.menuIndex = g._menuGoto('chaos'); g.input('enter'); g.frame(1 / 30);
  for (let i = 0; i < 6 && g.state !== 'edge'; i++) { g.nextLevel(); T.frames(0.3); }
  out.chaosState = g.state;
  if (g.state === 'edge') out.runs.push({ where: 'a Chaos Edge level', ...cross() });
  T.toMenu();
  return out;
});
for (const r of mode.runs) {
  check(r.done && !r.fell && r.offMiddle === 0, `${r.where}: crossed by ear alone, on the middle of a stone at every step (${r.steps} steps, ${r.throws} throws)`);
  check(r.glass > 0 && r.glassWorst < 0.01 && r.kicks > 0 && r.kickWorst < 0.01, `${r.where}: every piece of glass and every kicked stone heard straight in front, turned up to 32 degrees off (${r.glass} sounds of glass, ${r.kicks} kicks; worst ${r.glassWorst.toFixed(3)} and ${r.kickWorst.toFixed(3)} degrees; a kick was up to 32 degrees to one side before)`);
}
check(mode.runs.length === 4 && mode.runs.every((r) => r.back.length === 3 && r.back.every(Boolean)), '(9.1.13) The Edge and a Chaos Edge level: backing up to an edge behind you kicks one stone, heard straight behind you, facing square on or turned up to 30 degrees off');
check(mode.runs.length === 4, `The Edge three times and a Chaos Edge level were played (${mode.runs.length} crossings; chaos reached '${mode.chaosState}')`);

// ------------------------------------------------------------------ 2. the Edge in an Ultimate world, and in a Chaos world
const worlds = await page.evaluate(async () => {
  const g = window.__el.game; const T = window.__t; const out = { runs: [], walls: [] };
  const calm = () => { const u = g.ut; for (const e of u.enemies) if (e.voice) { e.voice.stop(); u.voices.delete(e.voice); } u.enemies = []; u.respawn.clear(); u.bus = null; u.busAt = null; u.safe = 0; u.hp = 100000; u.worldTime = Math.max(u.worldTime || 0, 0); };
  const frames = (n) => { for (let i = 0; i < n && g.state === 'ultimate' && g.ut; i++) g.updateUltimateMode(1 / 30); };
  const tryDoor = (where, trial) => {
    const u = g.ut;
    const a = u.world.areas.find((x) => x.kind === 'edge');
    const bd = a.borders[trial % a.borders.length];
    const other = u.world.areas[bd.a === a.id ? bd.b : bd.a];
    const cell = bd.cells[trial % bd.cells.length];
    const inward = bd.axis === 'x' ? [(a.x0 > other.x0 ? 1 : -1), 0] : [0, (a.y0 > other.y0 ? 1 : -1)];
    const across = [-inward[1], inward[0]];
    // In the neighbour, one step outside the doorway, in line with this cell of it, off the middle of the square.
    const wob = (trial % 3 - 1) * 1.2;
    g.playerPos = [(cell[0] - inward[0]) * 3 + across[0] * wob, (cell[1] - inward[1]) * 3 + across[1] * wob];
    u.area = other; u.place = 'world'; u.sub = null; g._utRefreshRooms(); g._utListenerMix(); calm();
    const face = (d, off = 0) => { g._utTurnStop(); g._utFace(Math.atan2(d[0], -d[1]) + off, true); };
    face(inward);
    let guard = 0;
    while (u.area !== a && guard++ < 6) { g.input('up'); frames(1); }
    const mid = [a.x0 + 16, a.y0 + 16];
    const c0 = [Math.round(g.playerPos[0] / 3), Math.round(g.playerPos[1] / 3)];
    const onLine = u.area === a && (bd.axis === 'x' ? c0[1] === mid[1] : c0[0] === mid[0]) && Math.abs(g.playerPos[0] - c0[0] * 3) < 1e-9 && Math.abs(g.playerPos[1] - c0[1] * 3) < 1e-9;
    const n0 = T.placed.length; let offMiddle = 0;
    const r = T.byEar(inward, {
      face: (d, i) => face(d, T.wobble(i)),
      throwGlass: () => { const n = T.placed.length; a.x.thrownAt = -9; g.input('space'); return T.heard(n); },
      step: () => { g.input('up'); frames(1); const p = g.playerPos; if (u.area === a && !u.sub && (Math.abs(p[0] / 3 - Math.round(p[0] / 3)) > 1e-9 || Math.abs(p[1] / 3 - Math.round(p[1] / 3)) > 1e-9)) offMiddle += 1; },
      over: () => g.ut !== u || !!u.sub || u.paid.has(`edge:${a.id}`),
    });
    const mine = T.placed.slice(n0);
    const glass = mine.filter((s) => /^ed_glass_/.test(s.name)); const kicks = mine.filter((s) => s.name === 'ed_kick');
    out.runs.push({ where, door: bd.type, cells: bd.cells.length, entered: cell.join(','), onLine, ...r, done: u.paid.has(`edge:${a.id}`), fell: !!u.sub, offMiddle, landed: u.area.kind,
      glass: glass.length, glassWorst: Math.max(0, ...glass.map(T.off)), kicks: kicks.length, kickWorst: Math.max(0, ...kicks.map(T.off)) });
  };
  // Ultimate Mode.
  T.toMenu();
  g.menuIndex = g._menuGoto('ultimate'); g.input('enter'); T.frames(0.3);
  for (let trial = 0; trial < 6; trial++) {
    g.utKinds = ['event', 'battle', 'tower', 'island', 'edge'];
    g._utStopWorld(); g._utNewWorld(true);
    const a = g.ut.world.areas.find((x) => x.kind === 'edge');
    out.walls.push(a.borders.every((b) => b.type === 'door' && b.cells.length === 3));
    tryDoor('World Survival', trial);
  }
  // The compass on the rim, from a spot by each side: it leads to that side's start.
  {
    g.utKinds = ['event', 'battle', 'edge'];
    g._utStopWorld(); g._utNewWorld(true); calm();
    const u = g.ut; const a = u.world.areas.find((x) => x.kind === 'edge');
    const AREAS = (await import('./js/modes/ultimate/areas.js')).AREAS;
    out.compass = [];
    for (const cr of a.crossings) {
      const o = [[0, -1], [1, 0], [0, 1], [-1, 0]][cr.side];
      const spot = [cr.door[0] + o[0] * 2 + (cr.side % 2 ? 0 : 5), cr.door[1] + o[1] * 2 + (cr.side % 2 ? 5 : 0)];
      g.playerPos = [spot[0] * 3, spot[1] * 3]; u.area = a; u.place = 'world'; u.sub = null; u.lowWarned = false;
      const t = g._utRouteTarget();
      out.compass.push(t.name === 'the start of the path' && t.goalCell[0] === cr.door[0] && t.goalCell[1] === cr.door[1] && /^The path to the buzzer begins \d+ steps? (north|south)?( and )?(\d+ steps? (east|west))? ?of here\.$/.test(AREAS.edge.brief(g, a)));
    }
    // A fall from the south crossing: the elevator's spot is on the rim by the south crossing, facing it.
    const south = a.crossings.find((c) => c.side === 2);
    const st = south.ledge[4];
    const spot = AREAS.edge._rimSpot(a, [st[0] * 3, st[1] * 3]);
    out.back = [Math.round(spot.pos[0] / 3) === south.door[0] && Math.round(spot.pos[1] / 3) === south.door[1] + 1, Math.abs(Math.sin(spot.face)) < 1e-9 && Math.cos(spot.face) > 0];
  }
  g.utKinds = null;
  T.toMenu();
  // A Chaos world.
  g._chaosPickNext = () => 'ultimate';
  g.menuIndex = g._menuGoto('chaos'); g.input('enter'); g.frame(1 / 30);
  for (let i = 0; i < 6 && !(g.state === 'ultimate' && g.ut && g.ut.chaos); i++) { g.nextLevel(); T.frames(0.3); }
  out.chaos = g.state === 'ultimate' && !!(g.ut && g.ut.chaos);
  if (out.chaos) {
    for (let trial = 0; trial < 3; trial++) {
      g.utKinds = ['event', 'battle', 'edge'];
      g._utStopWorld(); g._utNewWorld(true);
      g.timeLeft = 9999;
      tryDoor('a Chaos world', trial);
    }
  }
  g.utKinds = null;
  T.toMenu();
  return out;
});
for (const r of worlds.runs) {
  check(r.onLine, `${r.where}: in through the doorway (three cells, by cell ${r.entered}), you stand on its middle line, on the middle of your stone`);
  check(r.done && !r.fell && r.offMiddle === 0, `${r.where}: from the doorway, straight on and by ear alone, exactly as The Edge is crossed, to the buzzer and through its door (${r.steps} steps, ${r.throws} throws; set down in a ${r.landed} area)`);
  check(r.glass > 0 && r.glassWorst < 0.01 && r.kicks > 0 && r.kickWorst < 0.01, `${r.where}: every piece of glass and every kicked stone heard straight in front (${r.glass} sounds of glass, ${r.kicks} kicks; worst ${r.glassWorst.toFixed(3)} and ${r.kickWorst.toFixed(3)} degrees)`);
}
check(worlds.walls.length === 6 && worlds.walls.every(Boolean), 'World Survival: every side of an Edge area with a neighbour is a wall with a doorway of three cells');
check(worlds.runs.filter((r) => r.where === 'World Survival').length === 6 && worlds.chaos && worlds.runs.filter((r) => r.where === 'a Chaos world').length === 3, `six Edge areas of World Survival worlds and three of Chaos worlds were crossed (${worlds.runs.length}; a Chaos world reached: ${worlds.chaos})`);
check(worlds.compass.length === 4 && worlds.compass.every(Boolean), `on the rim the compass leads to the nearest start of a path, and the double tap names it (${worlds.compass})`);
check(worlds.back[0] && worlds.back[1], 'a fall from the south path: the elevator sets you back on the rim beside the south path, facing it');

check(errors.length === 0, `no errors in the page (${errors.slice(0, 3).join(' | ')})`);
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
