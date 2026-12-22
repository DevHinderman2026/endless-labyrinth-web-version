// Web 10.0.2 (22 December 2026): the monastery as a safe zone, with Brother Anselm; and an area behind a wall is heard only by
// its doorway. Run with the site served (python3 -m http.server 8765):
//   node --import ./tests/github-stub.mjs tests/web1002.mjs http://localhost:8765
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

// ------------------------------------------------------------------ the rule itself, over many worlds
const W = await import('../js/modes/ultimate/world.js');
const { AREAS_CHAOS } = await import('../js/modes/ultimate/kinds.js');
let along = 0; let heardThrough = 0; let atDoor = 0; let openSame = 0; let openAll = 0; let throughWall = 0; let bent = 0;
for (let n = 0; n < 150; n++) {
  const w = W.makeWorld(Math.random, n % 3 ? {} : { areas: AREAS_CHAOS, fighting: 0 });
  for (const bd of w.borders) {
    for (const [ia, ib] of [[bd.a, bd.b], [bd.b, bd.a]]) {
      const here = w.areas[ia]; const next = w.areas[ib];
      const i = bd.axis === 'x' ? 0 : 1; const j = 1 - i;
      const side = here.centre[i] < bd.line * W.CELL ? -1 : 1;
      for (let k = 0; k < 33; k++) {
        const p = [0, 0]; p[i] = (bd.line + side) * W.CELL; p[j] = ((j ? here.y0 : here.x0) + k) * W.CELL;     // right beside the wall
        const gap = W.gapDistance(here, next, p);
        if (!bd.door) { openAll += 1; if (Math.abs(gap - W.nearestPointOf(next, p)[1]) < 1e-9) openSame += 1; continue; }
        const from = Math.abs(p[j] - bd.door[j]);
        if (from > 21) { along += 1; if (gap < 15) heardThrough += 1; }
        if (from < 2 && gap < 3.1) atDoor += 1;
        // A thing anywhere in the next area is heard by way of the doorway.
        const to = [...next.centre]; to[j] += (Math.random() - 0.5) * 90;
        const at = W.throughGap(here, next, p, to);
        const t = (bd.line * W.CELL - p[i]) / (at[i] - p[i]); const cross = p[j] + t * (at[j] - p[j]);
        const half = (bd.cells.length / 2) * W.CELL + 1e-6;
        if (Math.abs(cross - bd.door[j]) > half) throughWall += 1;
        if (Math.abs(Math.hypot(at[0] - p[0], at[1] - p[1]) - Math.hypot(to[0] - p[0], to[1] - p[1])) < 1e-6) bent += 1; else throughWall += 1;
      }
    }
  }
}
check(along > 5000 && heardThrough === 0, `beside a wall, more than seven steps from its doorway, the next area is out of hearing (${along} places tried, ${heardThrough} heard)`);
check(atDoor > 300, `at the doorway it is heard (${atDoor})`);
check(openAll > 1000 && openSame === openAll, `an open border is as it was (${openAll})`);
check(throughWall === 0 && bent > 5000, `nothing in the next area is heard through the wall: every sound comes by way of the doorway, as far off as it is (${bent})`);

// ------------------------------------------------------------------ in the game
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 90000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
const r = await page.evaluate(async () => {
  const g = window.__el.game; const a = window.__el.audio;
  const U = await import('./js/modes/ultimate.js'); const C = await import('./js/modes/ultimate/cast.js'); const W = await import('./js/modes/ultimate/world.js');
  const F = await import('./js/modes/findvoice.js');
  await C.loadCast();
  const sleep = (ms) => new Promise((x) => setTimeout(x, ms));
  const out = {};
  const ch = C.castFor('evt_amb_monastery');
  out.who = ch && [ch.id, ch.name, ch.group, ch.lines.greeting.length, ch.lines.callback.length, ch.lines.gift.length, ch.lines.story.length];
  out.has = a.has('evt_amb_monastery');
  out.recorded = Object.values(ch.lines).flat().every((l) => a.has('vc_' + l.id) || (g.tts.bella && g.tts.bella.library.has('vc_' + l.id)));
  out.events = U.EVENT_BACKGROUNDS.length; out.inEvents = U.EVENT_BACKGROUNDS.includes('evt_amb_monastery');
  out.times = U.SAFE_ZONE_BACKGROUNDS.filter((x) => x === 'evt_amb_monastery').length;
  out.room = U.backgroundRoom('evt_amb_monastery')[0];
  g.scores.settings.turnTold = true; g.utNoClock = true;
  g.menuIndex = g._menuGoto('ultimate'); g.input('enter'); await sleep(300);
  const u = g.ut;
  // Its share of the draw; and a world whose safe zone is the monastery (the draw left with it alone, then put back).
  out.share = out.times / U.SAFE_ZONE_BACKGROUNDS.length;
  const all = U.SAFE_ZONE_BACKGROUNDS.splice(0); U.SAFE_ZONE_BACKGROUNDS.push('evt_amb_monastery');
  g._utStopWorld(); g._utNewWorld(false); await sleep(300);
  U.SAFE_ZONE_BACKGROUNDS.splice(0, 1, ...all);
  const z = u.world.areas.find((x) => x.stem === 'evt_amb_monastery' && x.who);
  const played = []; const play = a.play.bind(a); a.play = (n, o) => { played.push(n); return play(n, o); };
  const stand = (area, p) => { g.playerPos = [...p]; u.area = area; u.place = 'world'; g._utRefreshRooms(); g._utListenerMix(); };
  const frames = async (s) => { for (let i = 0; i < s * 30; i++) { u.safe = 99; u.hp = 100; u.worldTime = 200; g.updateUltimateMode(1 / 30); if (i % 3 === 0) await sleep(10); } };
  const spot = z.floorCells.map(([x, y]) => W.posOf(x, y)).find((p) => { const d = Math.hypot(p[0] - z.who.pos[0], p[1] - z.who.pos[1]); return d > 14 && d < 25; });
  stand(z, spot); await frames(9);
  const s = u.areaSounds.get(z.id);
  out.air = [s.ambIn && s.ambIn.name, s.ambIn && s.ambIn.l > 0, s.amb && s.amb.l]; out.steps = z.steps[0]; out.sides = null;
  const buf = a.buffers.get('dry:' + s.ambIn.name) || [...a.buffers.entries()].filter(([k]) => /monastery/.test(k)).map(([, v]) => v)[0]; out.sides = buf ? buf.numberOfChannels : 0;
  out.greeted = played.filter((n) => /^ut_cast_monk\.greet/.test(n)).length;
  stand(z, [z.who.pos[0] + 2.5, z.who.pos[1]]); u.enemies = []; for (let i = 0; i < 30 && z.who.state === 'greet'; i++) { await frames(0.2); await sleep(300); }     // (his greeting ends first, in real time)
  out.telling = z.who.state; out.story = played.some((n) => /^ut_cast_monk\.story/.test(n));
  // Every sound of a neighbour, all along the walls of many worlds: silent but near the doorway.
  let tried = 0; let wrong = 0; let near = 0; let quietNear = 0; const bad = [];
  for (let n = 0; n < 8; n++) {
    g._utStopWorld(); g._utNewWorld(false); await sleep(400); u.slides = u.slides || [];
    for (const bd of u.world.borders.filter((b) => b.door)) {
      const here = u.world.areas[bd.a]; const other = u.world.areas[bd.b];
      if (here.kind === 'edge' || here.kind === 'island') continue;
      const i = bd.axis === 'x' ? 0 : 1; const j = 1 - i;
      for (const k of [2, 8, 16, 24, 30, -1]) {
        const p = [0, 0]; p[i] = (bd.line - 1) * 3; p[j] = k < 0 ? bd.door[j] : ((j ? here.y0 : here.x0) + k) * 3;
        const far = Math.abs(p[j] - bd.door[j]);
        stand(here, p); u.shSafe = 0; g._utUpdateSounds(1 / 30);
        const live = [];
        const sn = u.areaSounds.get(other.id); if (sn && sn.amb) live.push(['air', sn.amb]); if (sn && sn.drums) live.push(['drums', sn.drums]);
        for (const q of u.pickups) if (q.area === other && q.voice) live.push(['pickup', q.voice]);
        for (const q of u.cases) if (q.area === other && q.voice) live.push(['case', q.voice]);
        const it = u.towerItems.get(other.id); if (it && it.channel) live.push(['item', it.channel]);
        const loud = live.filter(([, v]) => Math.max(v.l || 0, v.r || 0, v.level || 0) > 0.005);
        if (far > 22) { tried += 1; if (loud.length) { wrong += 1; bad.push(loud.map((x) => x[0]).join() + ' ' + other.kind); } }
        else if (k < 0 && other.ambience) { near += 1; if (!loud.some(([x]) => x === 'air')) quietNear += 1; }
      }
    }
  }
  out.walls = { tried, wrong, near, quietNear, bad: bad.slice(0, 5) };
  return out;
});
check(r.who && r.who.join() === 'monk,Brother Anselm,5,8,5,4,24' && r.has && r.recorded, `Brother Anselm, of the holy places, with all his recordings: ${JSON.stringify(r.who)}`);
check(r.events === 54 && !r.inEvents && r.times === 3 && r.room === 'cathedral', 'the monastery is a safe zone only (Find the Voice has the backgrounds it had), three times in the draw, ringing like a cathedral');
check(r.share === 3 / 57, `it is one safe zone in nineteen (${(r.share * 100).toFixed(1)} percent), any other place one in fifty-seven`);
check(/monastery/.test(r.air[0] || '') && r.air[1] && r.sides === 2 && /step_stone/.test(r.steps), `standing in it: the chant all round you, two-sided, stone underfoot: ${JSON.stringify([r.air, r.sides, r.steps])}`);
check(r.greeted >= 1 && r.story, `he greets you in his own voice, and tells you a story beside him (${r.greeted} greetings; ${r.telling})`);
check(r.walls.tried > 60 && r.walls.wrong === 0, `beside a wall away from its doorway, not one sound of the next area is heard: ${JSON.stringify(r.walls)}`);
check(r.walls.near > 15 && r.walls.quietNear === 0, 'at the doorway its air is always heard');
check(errors.length === 0, 'no errors: ' + errors.slice(0, 3).join(' | '));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
