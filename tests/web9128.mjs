// Web 9.1.28 (Russell, 19 December 2026): the roller coaster, the Water Park's sixth attraction (js/modes/coaster.js), and
// the cursed one that hunts in The Cursed Park. (Ultimate Mode's: tests/web900.mjs.)
// Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/web9128.mjs http://localhost:8790
// It cannot hear: it checks what plays, on which side, and what happens.

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8790';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 300000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
await page.evaluate(() => {
  const g = window.__el.game; const a = window.__el.audio;
  const t = window.__t = { said: [], played: [] };
  const play = a.play.bind(a); a.play = (n, o) => { t.played.push(n); return play(n, o); };
  const speak = g.tts.speak.bind(g.tts); g.tts.speak = (x, o) => { if (x) t.said.push(x); return speak(x, o); };
  t.frames = async (s, dt = 1 / 30) => { for (let i = 0; i < Math.round(s / dt); i++) { g.frame(dt); if (i % 15 === 0) await new Promise((r) => setTimeout(r, 1)); } };
  t.menu = () => { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); };
  // A park of one roller coaster, and you at its station.
  t.park = async (park = 1, more = {}) => {
    t.menu(); g.startPark(); await t.frames(0.2);
    const pk = g.pk;
    for (const at of pk.attractions) if (at.voice) { at.voice.stop(); at.voice = null; }
    pk.attractions = []; pk.park = park; Object.assign(pk, more); g._pkLayout(['coaster', 'slide']); pk.count = 2; pk.machine = null;
    return pk;
  };
  // Ridden to the end: `lean(i, side)` gives the side to lean for each curve, or 0 for none.
  t.ride = async (lean, each = () => {}) => {
    const out = { leans: 0, sides: [], at: [] }; let n = 0; let done = -1; const pk = g.pk; const c0 = pk.clock;     // (the page's own frames run between ours: the park's clock tells the time)
    for (let i = 0; i < 4000 && g.pk && g.pk.ride; i++) {
      g.frame(1 / 30); n += 1; if (n % 20 === 0) await new Promise((r) => setTimeout(r, 1));
      const r = g.pk && g.pk.ride; if (!r) break;
      each(r, pk.clock - c0);
      const c = r.c.curve;
      if (c && done !== r.c.i && c.t > 0.7) { done = r.c.i; out.sides.push(c.side); const s = lean(r.c.i, c.side); if (s) { g.input(s < 0 ? 'left' : 'right'); out.leans += 1; } }
    }
    out.secs = pk.clock - c0;
    return out;
  };
});

// ---------------------------------------------------------------- the Water Park
const r = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  const M = await import('./js/modes/coaster.js');
  out.curves = [1, 2, 5, 9].map(M.curvesFor).join(); out.gaps = [1, 2, 7, 20].map(M.curveGapFor).join();
  out.deal = [...Array(300)].every(() => { const d = M.dealCurves(8); return d.every((s, i) => i < 2 || !(d[i - 1] === s && d[i - 2] === s)); });
  let pk = await t.park();
  await t.frames(0.5);
  const at = pk.attractions[0]; out.beacon = at.voice && at.voice.name;
  // Walked up to, facing a quarter turn right: aboard, the chain clacking, the park's air far off, turning off.
  g._face(Math.PI / 2, true); g.playerPos = [...at.pos]; t.played.length = 0; t.said.length = 0;
  const clock = g.timeLeft; g.frame(1 / 30);
  out.aboard = [!!pk.ride, pk.ride && pk.ride.kind, g._turnsNow(), t.played.includes('wp_coaster_chain'), +pk.amb.voice.l.toFixed(2) < 0.2];
  const heard = []; let quiet = null; let dropAt = null;
  const run = await t.ride((i, s) => s, (ride, s) => {
    if (quiet === null && ride.c.stage === 'top') quiet = [s, !ride.voices.chain];
    if (dropAt === null && t.played.includes('wp_coaster_drop')) dropAt = s;
    const c = ride.c.curve; if (c && c.voice && c.t < 0.2) heard.push([c.side, c.voice.l, c.voice.r]);
    if (c && c.voice && c.lean && c.sweep >= 1) ride.mid = [c.voice.l, c.voice.r];
    if (ride.mid) out.mid = ride.mid;
  });
  out.quiet = quiet; out.dropAt = dropAt; out.run = run;
  out.sides = heard.length >= 4 && heard.every(([s, l, rr]) => (s < 0 ? l === 1 && rr === 0 : l === 0 && rr === 1));
  out.won = [at.done, pk.won, t.played.includes('wp_whistle'), t.played.includes('wp_token'), t.said.join('|'), +(clock - g.timeLeft - run.secs).toFixed(1)];
  out.off = [+(Math.abs(g.tn.face - Math.PI / 2)).toFixed(3), Math.round(Math.hypot(g.playerPos[0] - at.pos[0], g.playerPos[1] - at.pos[1])), +pk.amb.voice.l.toFixed(2)];
  // One curve missed, one leaned the wrong way: two whistles, twenty seconds, and the token all the same.
  pk = await t.park(); g.playerPos = [...pk.attractions[0].pos]; t.played.length = 0; let t0 = g.timeLeft; g.frame(1 / 30);
  const bad = await t.ride((i, s) => (i === 1 ? 0 : i === 2 ? -s : s));
  out.bad = [t.played.filter((n) => n === 'wp_whistle').length, Math.round(t0 - g.timeLeft - bad.secs), pk.attractions[0].done, bad.sides.length];
  // A lean with no curve there does nothing; a second lean on the same curve does nothing.
  pk = await t.park(); g.playerPos = [...pk.attractions[0].pos]; g.frame(1 / 30); t.played.length = 0;
  const twice = await t.ride((i, s) => s, (ride) => { if (!ride.c.curve && ride.c.stage !== 'done') g.input('left'); else if (ride.c.curve && ride.c.curve.lean) g.input(ride.c.curve.side < 0 ? 'right' : 'left'); });
  out.twice = [t.played.filter((n) => n === 'wp_whistle').length, pk.attractions[0].done, twice.sides.length];
  // Park six: eight curves at most, closer. Made easier: half.
  pk = await t.park(6); g.playerPos = [...pk.attractions[0].pos]; g.frame(1 / 30); out.six = [pk.ride.c.sides.length, pk.ride.c.gap];
  pk = await t.park(1, { easier: 1 }); g.playerPos = [...pk.attractions[0].pos]; g.frame(1 / 30); out.easy = [pk.ride.c.sides.length, pk.easier];
  // The page hidden during the climb: its sound and the ride wait, and go on together. Then the quit question.
  await t.frames(1.0); const c0 = pk.ride.c.t; g.isPaused = true; await t.frames(0.5);
  out.paused = [pk.ride.c.t === c0, pk.ride.voices.chain.paused === true]; g.isPaused = false; await t.frames(0.2);
  out.resumed = [pk.ride.c.t > c0, pk.ride.voices.chain.paused !== true];
  // Quit in the middle of the curves: every sound of it stops.
  for (let i = 0; i < 400 && !(pk.ride.c.curve); i++) g.frame(1 / 30);
  const vs = Object.values(pk.ride.voices).filter(Boolean); g._stopRunSounds(); out.stopped = vs.length >= 2 && vs.every((v) => !v.busy);
  // Closing time during a miss: the visit ends there, cleanly.
  pk = await t.park(); g.playerPos = [...pk.attractions[0].pos]; g.frame(1 / 30);
  for (let i = 0; i < 600 && !(pk.ride && pk.ride.c.curve); i++) g.frame(1 / 30);
  g.timeLeft = 5; for (let i = 0; i < 120 && g.state === 'park'; i++) g.frame(1 / 30);
  out.closing = g.state;
  t.menu(); g.state = 'menu';
  return out;
});
check(r.curves === '4,5,8,8' && r.gaps === '1.7,1.55,0.8,0.8', `four curves in the first park, one more each, eight at most; closer together each park (${r.curves}; ${r.gaps})`);
check(r.deal, 'the curves never go the same way three times running');
check(r.beacon === 'wp_coaster_chain', 'it is found by its chain');
check(r.aboard.join() === 'true,coaster,false,true,true', `walk up to it and you are aboard: the chain, the park far off, no turning (${r.aboard})`);
check(r.quiet && Math.abs(r.quiet[0] - 4) < 0.2 && r.quiet[1] && Math.abs(r.dropAt - 4.6) < 0.2, `four seconds up, the clacking stops, then the drop (${r.quiet}, ${r.dropAt})`);
check(r.sides && r.run.sides.length === 4, `each curve's rush is on its own side only (${r.run.sides})`);
check(r.mid && r.mid[0] === 1 && r.mid[1] === 1, 'leaned into, the rush sweeps to the middle');
check(r.won[0] && r.won[1] === 1 && !r.won[2] && r.won[3] && /1 to go\./.test(r.won[4]) && Math.abs(r.won[5] + 10) < 0.3, `every curve leaned into: the token, its ten seconds (9.1.32), no whistle, no time lost but the ride's own (${r.won}; ${r.run.secs} s)`);
check(r.off[0] < 0.01 && r.off[1] === 8 && r.off[2] === 0.55, `you step off beside the station, facing as you did, the park's air back (${r.off})`);
check(r.bad.join() === '2,10,true,4', `one curve missed and one leaned the wrong way: two whistles, twenty seconds less ten for the token, the ride goes on and the token is won (${r.bad})`);
check(r.twice.join() === '0,true,4', `a flick between curves, or a second flick on one, does nothing (${r.twice})`);
check(r.six.join() === '8,0.95' && r.easy.join() === '2,0', `park six: eight curves; made easier: half of them (${r.six}; ${r.easy})`);
check(r.paused.join() === 'true,true' && r.resumed.join() === 'true,true', `a pause holds the ride and its sound together (${r.paused}; ${r.resumed})`);
check(r.stopped, 'the run ended, every sound of the ride stops');
check(r.closing === 'game_over', `closing time on a missed curve ends the visit (${r.closing})`);

// ---------------------------------------------------------------- The Cursed Park
const c = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  const M = await import('./js/modes/cursedpark.js');
  out.kinds = [M.CP_KINDS.length, M.WZ_KINDS.length, M.WZ_KINDS.includes('coaster')];
  out.deck = [...Array(100)].every(() => { const d = M.levelDeck(12); return new Set(d.slice(0, 6)).size === 6 && d.every((k, i) => !i || d[i - 1] !== k); });
  t.menu(); g.startCursedPark(); await t.frames(0.3);
  const cp = g.cp; cp.lives = 40; cp.shots = 20;
  const only = () => { for (const x of cp.rides) { x.alive = false; if (x.voice) x.voice.stop(); if (x.rush && x.rush.voice) x.rush.voice.stop(); } cp.rides = []; cp.lvl.queue = ['duck']; cp.lvl.nextIn = 1e9; cp.grace = 0; return g._cpWake('coaster', 0); };
  const run = async (aside, from = [0, 0]) => {
    g.playerPos = [...from]; const r = only(); const lives = cp.lives; t.played.length = 0;
    let time = 0; let quietAt = null; let hitAt = null; let through = null; const ds = []; let jump = 0; let last = [...r.pos]; let chain = null; let loudAt = null;
    for (let i = 0; i < 1200; i++) {
      cp.grace = 0; g.frame(1 / 30); time += 1 / 30; if (i % 20 === 0) await new Promise((x) => setTimeout(x, 1));
      if (r.phase === 'climb') { ds.push(Math.hypot(r.pos[0] - from[0], r.pos[1] - from[1])); chain = r.voice && r.voice.name; }
      if (r.phase !== 'charge') jump = Math.max(jump, Math.hypot(r.pos[0] - last[0], r.pos[1] - last[1])); last = [...r.pos];
      if (quietAt === null && r.phase === 'quiet') { quietAt = time; out.silent = r.voice === null; const d = Math.hypot(r.pos[0] - from[0], r.pos[1] - from[1]); const side = (k) => g._cpInside([from[0] - k * (r.pos[1] - from[1]) / d * aside, from[1] + k * (r.pos[0] - from[0]) / d * aside]); const go = (q) => Math.hypot(q[0] - from[0], q[1] - from[1]); g.playerPos = go(side(1)) >= go(side(-1)) ? side(1) : side(-1); }     // (by the fence, the open side)
      if (hitAt === null && cp.lives < lives) hitAt = time;
      if (r.phase === 'charge') { const d = Math.hypot(r.pos[0] - from[0], r.pos[1] - from[1]); if (loudAt === null || d < through) { through = d; loudAt = time - quietAt; } }
      if (quietAt !== null && (r.phase === 'flyin' || r.phase === 'climb')) break;
    }
    return { chain, climbed: ds.length / 30, near: Math.min(...ds), far: Math.max(...ds), hit: hitAt === null ? -1 : +(hitAt - quietAt).toFixed(2), lost: lives - cp.lives, through: +through.toFixed(1), loudAt: +loudAt.toFixed(2), beyond: +Math.hypot(r.pos[0] - from[0], r.pos[1] - from[1]).toFixed(1), jump: +jump.toFixed(2), rush: t.played.filter((n) => /coaster_curve/.test(n)).length };
  };
  out.still = await run(0); out.one = await run(3); out.two = await run(6); out.corner = await run(0, [41, 41]); out.corner2 = await run(6, [-41, 30]);
  // Shot while it climbs; a close call in its charge.
  let r = only(); g.playerPos = [0, 0]; for (let i = 0; i < 600 && r.phase !== 'climb'; i++) g.frame(1 / 30);
  let d = cp.destroyed; g._face(Math.atan2(r.pos[0], -r.pos[1]), true); g.input('space'); out.shot = [cp.destroyed - d, r.alive, r.voice === null];
  // No shots: it holds back; a charge under way is called off.
  cp.lvl.queue = ['duck']; cp.brk = null; r = only(); for (let i = 0; i < 1200 && r.phase !== 'charge'; i++) { cp.grace = 9; g.frame(1 / 30); }
  cp.shots = 0; const v = r.rush && r.rush.voice; g.frame(1 / 30); g.frame(1 / 30); out.held = [r.phase === 'climb' || r.phase === 'flyin', r.rush === null, !!v]; cp.shots = 9;
  t.menu();
  // (9.1.47) Wizard throws it too.
  g.startWizard(); await t.frames(0.2); const kinds = new Set(); const wake = g._cpWake; g._cpWake = function (k, ...a) { kinds.add(k); return wake.call(this, k, ...a); };
  for (let i = 0; i < 200; i++) { const f = g.cp.fight; f.starting = false; g.cp.speaker = null; g.cp.rides = []; f.ride = null; f.distractIn = 0.01; g.cp.lives = 40; g.cp.under = null; g.cp.grace = 9; g.frame(1 / 30); }
  out.wizard = [...kinds].sort().join(); g._cpWake = wake;
  t.menu();
  return out;
});
check(c.kinds.join() === '6,6,true' && c.deck, 'six rides in The Cursed Park, each once before any comes again; (9.1.47) the wizard throws all six in Wizard');
check(c.still.chain === 'wp_coaster_chain' && c.silent && c.still.climbed > 4.5 && c.still.climbed < 5.3 && c.still.near > 15 && c.still.far < 19, `it circles you six steps away, its chain clacking for five seconds, then silence (${JSON.stringify(c.still)})`);
check(c.still.lost === 1 && c.still.hit > 1.9 && c.still.hit < 2.6 && c.still.through < 0.6 && Math.abs(c.still.loudAt - 2.5) < 0.2 && c.still.beyond > 14 && c.still.rush === 1, 'a second of quiet, then straight through the spot where you stood, and out the other side; standing still is a life, one only');
check(c.one.lost === 1 && c.two.lost === 0, `one step aside is not enough, two are (${c.one.hit}, ${c.two.hit})`);
check(c.corner.lost === 1 && c.corner.climbed > 4 && c.corner2.lost === 0, `by the fence it still climbs, charges, and can be stepped aside from (${JSON.stringify([c.corner, c.corner2])})`);
check([c.still, c.one, c.two, c.corner, c.corner2].every((x) => x.jump < 1.2), `it never jumps from one place to another (${[c.still, c.one, c.two, c.corner, c.corner2].map((x) => x.jump)})`);
check(c.shot.join() === '1,false,true', 'one shot destroys it while it climbs');
check(c.held.join() === 'true,true,true', 'with no shots left its charge is called off');
check(c.wizard === 'bucket,coaster,dive,duck,slide,wave', `(9.1.47) Wizard: he throws all six rides, the roller coaster among them (${c.wizard})`);

const real = errors.filter((e) => !/github|CORS|Failed to fetch/i.test(e));
check(real.length === 0, 'no page errors' + (real.length ? ': ' + real.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
