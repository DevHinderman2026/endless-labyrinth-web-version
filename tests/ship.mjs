// The Ship (web 11.0.0).
//   node --import ./tests/github-stub.mjs tests/ship.mjs http://localhost:8765
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const errors = []; let page = null;
  // (A page of its own for each part: the sounds of dozens of worlds are more than one can hold here.)
  const fresh = async () => {
  if (page) await page.close();
  page = await browser.newPage(); page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load|net::/.test(m.text())) errors.push(m.text()); });
  await page.goto(base + '/play.html?desktop=1');
  await page.evaluate(() => localStorage.clear()); await page.reload(); await page.click('#start');
  await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 300000 });
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
  await page.evaluate(async () => {
    const g = window.__el.game; const a = window.__el.audio; const real = g.frame.bind(g); g.frame = () => {};
    const t = window.__t = { played: [], said: [], T: await import('./js/modes/ultimate.js'), W: await import('./js/modes/ultimate/world.js') };
    const play = a.play.bind(a); a.play = (n, o) => { const v = play(n, o); t.played.push([n, v]); return v; };
    const speak = g.tts.speak.bind(g.tts); g.tts.speak = (x, o) => { t.said.push(x); return speak(x, o); };
    t.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    t.frames = async (s, dt = 1 / 30, each = null) => { for (let i = 0; i < Math.round(s / dt); i++) { real(dt); if (each && each() === false) return; if (i % 15 === 0) await t.sleep(1); } };
    t.menu = () => { g._stopRunSounds(); g.runId += 1; g.isPaused = false; g.state = 'menu'; g._refreshMenu(); };
    t.start = async (kinds = null) => { t.menu(); g.utKinds = kinds; g.startUltimate(); for (let i = 0; i < 100 && !(g.ut && g.ut.world); i++) { await t.sleep(30); await t.frames(0.05); } g.ut.hp = 1e6; return g.ut; };
    t.chaos = async () => { t.menu(); g.utKinds = null; g.startChaos(); await t.frames(0.1); g.chaosPreview = null; g._chaosClearEverything(); g.chaosNext = 'ultimate'; g._setupChaosLevel(); g.timeLeft = 1000; g.towerHp = 1e6; if (g.ut) g.ut.hp = 1e6; return g.ut; };
    // (Worlds made by the dozen: nothing is decoded and no echo built for them.)
    t.mute = (on) => { if (on) { t.dec = a._decode; t.sar = a.setAreaRooms; a._decode = () => new Promise(() => {}); a.setAreaRooms = () => {}; } else { a._decode = t.dec; a.setAreaRooms = t.sar; } };
    t.keep = (u) => { u.hp = 1e6; u.lowWarned = false; };
  });
  };
  const fresh2 = async () => { await fresh();
  await page.evaluate(() => {
    const g = window.__el.game; const t = window.__t; 
    t.ship = () => { t.menu(); g.startShip(); return g.sh; };
    // A pretend sailor: walks (two steps a second), knows what he hears, takes `think` seconds before each new errand.
    t.sail = async (o) => {
      const M = await import('./js/modes/ship.js'); const sh = g.sh; while (!sh.ready) await t.sleep(20); const log = { kinds: {}, waves: 0, down: 0, rocks: 0, crashed: 0, water: [], most: 0, bad: [], says: new Set() };
      const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); let step = 0; let think = 0; let goal = null; let lastRocks = null; let lastWave = null; let ringT = 0;
      const go = (p) => { const d = [p[0] - g.playerPos[0], p[1] - g.playerPos[1]]; const L = Math.hypot(...d); if (L < 0.1) return; g.tn.face = Math.atan2(d[0], -d[1]); g.tn.turn = null; g.input('up'); };
      const reach = (p, dk) => { if (sh.deck !== dk) { if (D(g.playerPos, M.SH_STAIRS) < 3.2) { go([M.SH_STAIRS[0] - 9, M.SH_STAIRS[1]]); } else go(M.SH_STAIRS); return false; } if (D(g.playerPos, p) < 3) return true; go(p); return false; };
      for (let k = 0; k < o.max * 30 && g.sh === sh && !sh.done; k++) {
        await t.frames(1 / 30); if (o.keepTime) g.timeLeft = 300; if (sh.sinking || sh.done) continue;
        const T = k / 30; if (k % 900 === 0) log.water.push(+sh.water.toFixed(2)); log.most = Math.max(log.most, sh.damage.length);
        for (const d of sh.damage) if (!d.seen) { d.seen = true; log.kinds[d.kind] = (log.kinds[d.kind] || 0) + 1; if (Math.abs(d.pos[0]) > 15 || Math.abs(d.pos[1]) > 30) log.bad.push('off'); }
        if (sh.rocks && sh.rocks !== lastRocks) { lastRocks = sh.rocks; log.rocks += 1; } if (sh.wave && sh.wave !== lastWave) { lastWave = sh.wave; log.waves += 1; } if (sh.down === M.SH_DOWN) log.down += 1;
        step -= 1 / 30; think -= 1 / 30; if (step > 0 || think > 0) continue;
        if (sh.wave && sh.wave.t < 2.05 && sh.wave.t > (o.sloppy ? 1.6 : 0.9)) { continue; }
        step = 0.5;
        if (sh.wheel && !(sh.rocks && sh.rocks.gone === undefined && o.steer)) { g.input('down'); continue; }
        if (sh.exit) { reach(sh.exit.pos, sh.exit.deck); continue; }
        if (sh.rocks && sh.rocks.gone === undefined && o.steer) { if (sh.wheel) { g.input(sh.rocks.side > 0 ? 'left' : 'right'); continue; } if (sh.deck === 1 && D(g.playerPos, M.SH_WHEEL) < 4 && !sh.armed.wheel) { go([0, -18]); continue; } reach(M.SH_WHEEL, 1); continue; }
        if (!goal || !sh.damage.includes(goal)) { const near = [...sh.damage].sort((a, b) => (a.deck === sh.deck ? 0 : 30) + D(a.pos, g.playerPos) - (b.deck === sh.deck ? 0 : 30) - D(b.pos, g.playerPos)); goal = sh.damage.find((d) => d.kind === 'engine') || near.find((d) => sh.hands.includes(M.SH_DAMAGE[d.kind].supply)) || near[0] || null; think = o.think; if (goal) continue; }
        if (!goal) { if (sh.hands.length < 2) { const s = M.SH_SUPPLIES.planks; if (reach(s.pos, s.deck) && !sh.hands.length) g.input('space'); } continue; }
        const need = M.SH_DAMAGE[goal.kind].supply;
        if (!sh.hands.includes(need)) { const s = M.SH_SUPPLIES[need]; if (reach(s.pos, s.deck)) { g.input('space'); if (o.two && sh.hands.length < 2) g.input('space'); } continue; }
        if (reach(goal.pos, goal.deck)) { g.input('space'); step = 0.3; }
      }
      log.t = Math.round(sh.t); log.repairs = sh.repairs; log.state = g.state; return log;
    };
  });
  };
  await fresh2();
  // ---- a voyage by a fair sailor: every part of it, and nothing left behind
  let r = await page.evaluate(async () => { const t = window.__t; const g = window.__el.game; t.ship(); const r = await t.sail({ think: 2, steer: true, two: true, max: 1500 }); await t.sleep(700);
    r.live = [...window.__el.audio.live].filter((v) => v.loop && !v.fadingOut && !v.stopped).map((v) => v.name); r.over = t.said.filter((x) => /has sunk/.test(x)).pop(); r.board = JSON.parse(localStorage.getItem('endless-labyrinth-web')).scores.ship; return r; });
  check(r.t > 150 && r.t < 900 && r.repairs >= 6 && r.kinds.hole && r.kinds.pipe && r.waves > 3 && r.rocks > 1 && r.most === 1 && !r.bad.length, `a voyage lasts minutes and has everything in it (${r.t} s, ${r.repairs} repairs, ${JSON.stringify(r.kinds)}, ${r.waves} waves, ${r.rocks} rocks)`);
  check(r.state === 'game_over' && !r.live.length && r.board >= r.repairs && /You made \d+ repairs? and kept her afloat/.test(r.over), `she sinks, the run ends, nothing goes on sounding and the score is kept (${r.live}; ${(r.over || '').slice(0, 90)})`);

  await fresh2();
  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const a = window.__el.audio; const M = await import('./js/modes/ship.js'); const out = {};
    const quiet = () => { g.sh.nextIn = 1e9; g.sh.waveIn = 1e9; g.sh.rocksIn = 1e9; g.sh.damage.forEach((d) => g._shQuiet(d)); g.sh.damage = []; };
    const face = (deg) => { g.tn.face = deg * Math.PI / 180; g.tn.turn = null; };
    let sh = t.ship(); while (!sh.ready) await t.sleep(20); quiet(); const keep = async (s) => { for (let i = 0; i < s * 30; i++) { sh.nextIn = 1e9; await t.frames(1 / 30); } }; await keep(1);
    out.menu = [g._menuGroups().classic.keys.slice(-2).join(), g._menuTop().indexOf('ship'), g._menuLabel('ship')];
    out.engine = !!(sh.engine.voice && sh.engine.voice.busy) && sh.engine.voice.name === 'sh_engine' && !!sh.engine.voice.dull;
    // The stores, two hands, and swapping.
    g.playerPos = [-12, -18]; face(0); g.input('up'); out.one = sh.hands.join(); g.input('space'); g.input('space'); out.two = sh.hands.join(); const n0 = t.said.length; void n0;
    g.playerPos = [12, -15]; g.input('up'); out.full = sh.hands.join(); await keep(0.3); g.input('space'); out.swap = sh.hands.join();
    // A hole: the wrong supply, the right one, three blows.
    sh.hands = ['clamp']; let d = g._shBreak('hole', [0, -9]); g.playerPos = [0, -9]; t.said = []; await keep(0.3); g.input('space'); out.need = t.said.join(' '); out.still = sh.damage.length;
    sh.hands = ['planks']; for (let i = 0; i < 3; i++) { await keep(0.3); g.input('space'); if (i === 1) out.mid = sh.damage.length; } out.mended = [sh.damage.length, sh.repairs, sh.hands.length];
    // The water: rises with a leak, falls without; the report; the steps.
    sh.water = 0.5; g._shBreak('hole', [0, 9]); g._shBreak('hole', [6, 9]); await keep(5); out.up = +(sh.water - 0.5).toFixed(3); sh.damage.forEach((x) => g._shQuiet(x)); sh.damage = []; const w = sh.water; await keep(5); out.fall = +(w - sh.water).toFixed(3);
    g._shBreak('engine'); await keep(3); out.slow = +sh.engine.rate.toFixed(2); out.slowHeard = sh.engine.voice.sources.every((s) => s.playbackRate.value < 0.8); out.noPump = sh.water >= w - out.fall; sh.damage = [];
    t.said = []; g.input('enter'); out.report = t.said.join(' ');
    const steps = async (lvl) => { sh.water = lvl; t.played = []; g.playerPos = [0, 0]; face(180); g.input('up'); return t.played.map((x) => x[0]).find((x) => /step/.test(x)).replace(/_\d$/, ''); };
    out.steps = [await steps(0.0), await steps(0.3), await steps(0.7)]; sh.water = 0;
    // The other deck: from the stairs, dull.
    d = g._shBreak('hole', [-9, 20]); await keep(0.6); const near = Math.max(d.voice.l, d.voice.r); g.playerPos = [9, 0]; face(90); g.input('up'); await keep(1.3); out.deck = sh.deck; out.room = a.room; await keep(0.5); g.playerPos = [0, 0]; await keep(0.2); out.through = [+near.toFixed(2), +Math.max(d.voice.l, d.voice.r).toFixed(2), d.voice.r > d.voice.l, d.voice.behind];
    out.climbSaid = t.said.includes('Upper deck.'); quiet();
    // The wheel and the rocks.
    sh.t = 300; sh.rocksIn = 0.01; await keep(0.3); const k = sh.rocks; k.side = -1; out.bell = t.played.some((x) => x[0] === 'sh_bell');
    g.playerPos = [0, -21]; face(0); g.input('up'); g.input('up'); await keep(0.3); out.wheel = sh.wheel && !g._turnsNow(); g.input('left'); out.wrong = k.gone === undefined; g.input('right'); out.clear = k.gone !== undefined; await keep(3.5); out.passed = !sh.rocks && !sh.damage.length; g.input('down'); out.left = !sh.wheel && g.playerPos[1] > -26;
    sh.rocksIn = 0.01; await keep(0.1); sh.rocks.t = sh.rocks.len - 0.1; sh.hands = ['sand']; const p = [...g.playerPos]; await keep(0.4); out.crash = [sh.damage.length >= 1, sh.hands.length, sh.down > 0, p.join() === g.playerPos.join()]; await keep(2); quiet();
    // (11.1.1) The bell: two strokes thirty seconds before the rocks, two more at fifteen, below and above; on the upper deck once a second besides, but not at the wheel.
    { const strokes = async (deck) => { sh.deck = deck; g.playerPos = [0, 6]; sh.rocks = null; sh.rocksIn = 0.001; const at = []; t.played = []; let n = 0; await t.frames(1 / 30); const len = sh.rocks.len; for (let i = 0; i < 30 * 29; i++) { sh.nextIn = sh.waveIn = 1e9; await t.frames(1 / 30); const m = t.played.filter((x) => x[0] === 'sh_bell').length; if (m > n) { at.push(Math.round((len - (sh.rocks ? sh.rocks.t : len)) * 10) / 10); n = m; } } if (sh.rocks) g._shQuiet(sh.rocks); sh.rocks = null; sh.rocksIn = 1e9; return [len, at]; };
      out.below = await strokes(0); const ab = await strokes(1); out.aboveBell = [ab[1].length, ab[1].slice(0, 2), ab[1].filter((x) => x <= 15.1 && x > 14)];
      const count = async (s2) => { t.played = []; await keep(s2); return t.played.filter((x) => x[0] === 'sh_bell').length; }; sh.deck = 1; g.playerPos = [0, 6]; const free = await count(5); const at0 = t.played.find((x) => x[0] === 'sh_bell')[1]; g.playerPos = [0, -21]; face(0); g.tn.turn = null; sh.armed.wheel = true; g.input('up'); g.input('up'); const wheel = await count(3); g.input('down'); await keep(0.1); const after = await count(3); sh.deck = 0; g.playerPos = [0, 6]; const under = await count(4);
      sh.deck = 0; g.playerPos = [...M.SH_STAIRS]; t.played = []; g._shClimb(); await keep(1.6); const climbed = t.played.some((x) => x[0] === 'sh_bell') && sh.deck === 1; out.beacon = [free, wheel, after, under, climbed, !!at0]; sh.deck = 1; g.playerPos = [0, -15]; quiet(); }
    { const t0 = sh.t; sh.t = 0; sh.at = 0; sh.water = 0.5; await keep(3); const a1 = (0.5 - sh.water) / 3; sh.water = 0.5; g._shBreak('hole', [0, 20]); await keep(3); out.clearPump = [+a1.toFixed(4), +((sh.water - 0.5) / 3).toFixed(4)]; quiet(); sh.t = 200; let k3 = 0; let wv3 = 0; let lw = null; sh.waveIn = 1; sh.rocksIn = 1; sh.down = 0; sh.hands = [];
      for (let i = 0; i < 30 * 300; i++) { sh.water = 0; await t.frames(1 / 30); if (sh.down > 0) k3 += 1; if (sh.wave && sh.wave !== lw) { lw = sh.wave; wv3 += 1; } } out.stillKnock = [k3, wv3]; quiet(); if (sh.rocks) { g._shQuiet(sh.rocks); sh.rocks = null; } sh.wave = null; sh.t = t0; sh.water = 0; }
    // Waves: still, and stepping into one; a pause in the middle of one.
    const wave = async (at) => { sh.hands = ['sand', 'planks']; sh.down = 0; sh.wave = null; sh.waveIn = 0.001; await keep(0.04); g.playerPos = [0, 6]; const w2 = sh.wave; for (let i = 0; i < 30 * 3; i++) { sh.waveIn = 1e9; await keep(1 / 30); if (at && w2.t >= at && !w2.stepped) { w2.stepped = true; g.input('down'); } } return sh.hands.length; };
    out.waves = [await wave(0), await wave(1.0), await wave(1.7)];
    sh.wave = null; sh.waveIn = 0.001; await keep(0.5); const wv = sh.wave; g.input('pause'); const t1 = wv.t; await t.sleep(300); await t.frames(1); out.pause = wv.t === t1 && wv.voice.paused; g.input('pause'); await keep(0.1); out.resumed = !wv.voice.paused;
    // One damage at a time (11.0.1): a fire left alone becomes a hole; rocks on top of a damage let water in, and break nothing more.
    sh.wave = null; sh.waveIn = 1e9; sh.rocks = null; sh.rocksIn = 1e9; sh.damage = []; sh.water = 0; g._shBreak('fire', [0, 0], 1); let ft = 0; let fm = 0; while (sh.damage[0].kind === 'fire' && ft < 60) { sh.rocksIn = 1e9; sh.waveIn = 1e9; await t.frames(1 / 30); ft += 1 / 30; fm = Math.max(fm, sh.damage.length); } out.fires = [Math.round(ft), sh.damage.length, sh.damage[0].kind, sh.damage[0].deck, fm];
    sh.rocksIn = 0.001; await keep(0.1); sh.water = 0.1; sh.rocks.t = sh.rocks.len - 0.02; await keep(0.1); out.rocks2 = [sh.damage.length, +(sh.water).toFixed(2)]; quiet(); sh.water = 0;
    // (11.0.2) Every store of the deck once a second, the planks and the coal louder; quiet once your hands are full.
    const calls = async (s) => { t.played = []; await keep(s); return t.played.filter((x) => /^sh_(hammer|clamp|coal|sand)$/.test(x[0])); };
    sh.deck = 0; sh.hands = []; g.playerPos = [0, -3]; let c = await calls(6); const cnt = (n) => c.filter((x) => x[0] === n).length; out.calls = [cnt('sh_hammer'), cnt('sh_clamp'), cnt('sh_coal'), cnt('sh_sand')];
    const loud = (n) => { const v = c.find((x) => x[0] === n)[1]; return v.l + v.r; }; const at = (p, k) => { const d = Math.hypot(p[0] - g.playerPos[0], p[1] - g.playerPos[1]); return Math.min(1, Math.max(0.2, 1 - d / 60) * k) / Math.max(0.2, 1 - d / 60); };
    out.louder = [at(M.SH_SUPPLIES.planks.pos, M.SH_SUPPLIES.planks.call) / 0.6, at(M.SH_SUPPLIES.coal.pos, M.SH_SUPPLIES.coal.call) / 0.6, loud('sh_hammer') > loud('sh_clamp')].map((x) => (typeof x === 'number' ? +x.toFixed(2) : x));
    sh.hands = ['coal', 'coal']; c = await calls(3); out.hush = cnt('sh_hammer');
    // Two loads of coal and a hole: the planks are heard, and walked onto they take the place of one; a store nobody needs is left alone.
    { g._shBreak('hole', [0, 9]); const at2 = async (p, f2) => { g.playerPos = p; face(f2); sh.armed.store = null; g.input('up'); await keep(0.1); return sh.hands.join(); }; out.full2 = [await at2([12, -15], 0), await at2([-12, -18], 0), await at2([-12, -18], 0)]; sh.hands = ['planks', 'clamp']; out.full2.push(await at2([-12, -18], 0)); sh.damage.forEach((x) => g._shQuiet(x)); sh.damage = []; sh.hands = ['clamp', 'clamp']; out.full2.push(await at2([-12, -18], 0)); }
    sh.hands = []; sh.deck = 1; c = await calls(4); out.above = [c.length, c.every((x) => x[0] === 'sh_sand')]; sh.deck = 0;
    // The bell beside the damage: once, whichever way you face; again only after you have gone away; not from the other deck.
    { sh.hands = []; sh.damage = []; g.playerPos = [0, 9]; const d2 = g._shBreak('hole', [0, 0]); await keep(0.6); const ch = async (p, s = 0.3) => { t.played = []; g.playerPos = p; await keep(s); return t.played.filter((x) => x[0] === 'evt_chime_clear').length; };
      face(90); out.chime = [await ch([0, 6]), await ch([0, 3]), await ch([0, 0]), await ch([3, 0]), await ch([0, 9]), await ch([0, -3])]; sh.deck = 1; await ch([0, 9]); out.chime.push(await ch([0, 0])); sh.deck = 0; g._shQuiet(d2); sh.damage = []; }
    // Bella, louder here and in the Wizard battle, and nowhere else; a line with a sharp peak less.
    { const V = window.__el.speech.bella; const mk = (p) => { const b = a.ctx.createBuffer(1, 100, 24000); b.getChannelData(0)[50] = p; return b; }; const r3 = () => [V._raise([mk(0.6)]), V._raise([mk(0.6), mk(0.98)]), V._raise([mk(1.0)])].map((x) => +x.toFixed(2)).join('/');
      out.voice = { ship: r3() }; g.isPaused = false; t.menu(); out.voice.menu = r3(); g.startWizard(); out.voice.wizard = r3(); g.startBattle ? 0 : 0; t.menu(); g.startMonastery(); out.voice.monastery = r3(); t.menu(); const u = await t.start(); u.ammo = 5; g._utFinalStart(); out.voice.final = r3(); }
    // What the voice said that is not recorded.
    const B = window.__el.speech.bella; const lines = ['Planks.', 'A clamp.', 'Coal.', 'Sand.', 'You need planks.', 'You need a clamp.', 'You need coal.', 'You need sand.', 'The wheel.', 'Upper deck.', 'Lower deck.', 'You dropped everything.', 'Knocked down.', 'The ship sank. Forty-five seconds lost.', 'Your hands are empty.', ...[0, 0.1, 0.25, 0.5, 0.7, 0.9].map(M.waterWord)];
    const K = Object.keys(M.SH_SUPPLIES); for (const x of K) { lines.push(M.handsWord([x])); for (const y of K) lines.push(M.handsWord([x, y])); } for (const n of [0, 1, 2, 17, 45]) lines.push(`${n} repair${n === 1 ? '' : 's'}.`, `${n % 6} of 6 repairs.`, `All ${3 + n % 4} repairs made.`, 'No clock here.');
    out.unsaid = [...new Set(lines)].filter((x) => !B.canSay(x)); out.all = [...new Set(lines)];
    return out;
  });
  console.log(JSON.stringify({ ...r, all: 0 }));
  check(r.menu[0] === 'monastery,ship' && r.menu[1] === -1 && r.menu[2] === 'The Ship' && r.engine, 'under Classic Modes, after The Monastery (11.2.0); the engine is heard at once');
  check(r.one === 'planks' && r.two === 'planks,planks' && r.full === 'planks,planks' && r.swap === 'planks,clamp', `stores: one as you step on it, another when asked, two at most, the oldest given back (${[r.one, r.two, r.full, r.swap].join(' / ')})`);
  check(r.need === 'You need planks.' && r.still === 1 && r.mid === 1 && r.mended.join() === '0,1,0', 'the wrong supply mends nothing; the right one does, at the third blow');
  check(r.up > 0.02 && r.fall > 0.03 && r.slow < 0.65 && r.slowHeard && r.noPump, `the water rises with leaks and falls without; a failing engine slows and pumps nothing (${r.up}, ${r.fall}, ${r.slow})`);
  check(/^(Half full|Three quarters full)\. .* repair/.test(r.report) && r.steps.join() === 'step_stone,step_water,ut_water_step', `the report, and the steps: ${r.report} (${r.steps})`);
  check(r.deck === 1 && r.room === null && r.through[1] < r.through[0] && r.through[2] && r.through[3] === 1 && r.climbSaid, `the stairs lead up; damage below is heard from them, softer and dull (${r.through})`);
  check(r.bell && r.wheel && r.wrong && r.clear && r.passed && r.left, 'the bell warns of rocks; at the wheel, steering away clears them, steering toward them does not');
  check(r.crash.join() === 'true,1,false,true', `too late, they tear a hole; you stay on your feet, where you were, with what you carry (11.1.1) (${r.crash})`);
  check(r.below[0] === 30 && r.below[1].length === 4 && r.below[1][0] > 29 && r.below[1][1] > 29 && r.below[1][2] <= 15 && r.below[1][3] > 14, `below, the bell strikes twice thirty seconds before the rocks and twice at fifteen (${r.below[1]})`);
  check(r.aboveBell[0] >= 26 && r.aboveBell[0] <= 34 && r.beacon[0] >= 4 && r.beacon[0] <= 6 && r.beacon[1] === 0 && r.beacon[2] >= 2 && r.beacon[3] === 0 && r.beacon[4], `on the upper deck the bell marks the wheel once a second, from the moment you come up, silent while you hold the wheel and below (${JSON.stringify([r.aboveBell, r.beacon])})`);
  check(r.clearPump[0] > 0.028 && r.clearPump[1] > 0.004 && r.clearPump[1] < 0.007, `the pump: with nothing leaking a quarter of a ship in about eight seconds; against a hole the water still rises (${r.clearPump})`);
  check(!r.stillKnock[0] && r.stillKnock[1] > 5, `standing still for five minutes, rocks and waves and all, you are never knocked down (${r.stillKnock})`);
  check(r.waves.join() === '2,2,0', `a wave: standing still or stopping in time is safe, a step as it breaks is not (${r.waves})`);
  check(r.pause && r.resumed, 'a pause holds a wave');
  check(r.fires[0] >= 18 && r.fires[0] <= 31 && r.fires.slice(1).join() === '1,hole,0,1' && r.rocks2[0] === 1 && r.rocks2[1] > 0.3, `one damage at a time: a fire left alone becomes a hole, and rocks on top of a damage let water in (${r.fires}; ${r.rocks2})`);
  check(r.calls.slice(0, 3).every((n) => n >= 5 && n <= 7) && r.calls[3] === 0 && r.hush >= 2 && r.above[0] >= 3 && r.above[0] <= 5 && r.above[1], `every store of your deck sounds once a second, with your hands full too (in six seconds ${r.calls}; ${r.hush}; above ${r.above})`);
  check(r.chime.join() === '0,1,0,0,0,1,0', `beside the damage a clear bell, once, whichever way you face (${r.chime})`);
  check(r.full2.join(' ') === 'coal,coal coal,planks coal,planks planks,clamp clamp,clamp', `both hands full: the store of what the damage needs gives it, changing places with the oldest; no other does (${r.full2.join(' ')})`);
  check(r.louder[0] > 1.4 && r.louder[1] > 1.3 && r.louder[2], `the planks are louder, the coal a little (${r.louder})`);
  check(r.voice.ship === '1.3/1.14/1.12' && r.voice.wizard === r.voice.ship && r.voice.menu === '1/1/1' && r.voice.monastery === '1/1/1' && r.voice.final === r.voice.ship, `Bella speaks louder in The Ship and in every fight with the wizard (11.5.0) (${JSON.stringify(r.voice)})`);
  check(!r.unsaid.length, `every line is recorded (missing: ${r.unsaid.join(' | ')})`);

  // ---- Chaos: won by its repairs, or sunk
  await fresh2();
  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const out = {}; const M = await import('./js/modes/ship.js');
    const begin = (played) => { t.menu(); g.startChaos(); g.chaosPreview = null; g.chaosPlayed = played; g._chaosClearEverything(); g.chaosNext = 'ship'; g.timeLeft = 300; g._setupChaosLevel(); return g.sh; }; const rdy = async (s) => { while (!s.ready) await t.sleep(20); return s; };
    window.__elCredits = true; let sh = await rdy(begin(0)); await t.frames(0.2); out.first = [g.state, sh.quota, +sh.water.toFixed(2), !!g.chaosCredit]; const c = g.chaosCredit; out.on = c && Math.abs(c.x) <= 12 && !!c.channel; sh.deck = 1; await t.frames(0.3); out.hushed = c && !c.channel; g.playerPos = [c.x, c.y]; await t.frames(0.1); out.notTaken = g.chaosCredit === c; sh.deck = 0; g.playerPos = [0, 6]; window.__elCredits = false;
    // (11.0.3) Both hands full in Chaos too: every store of the deck is heard, and the planks can be had.
    { const quiet2 = async (s) => { for (let i = 0; i < s * 30; i++) { sh.nextIn = sh.waveIn = sh.rocksIn = 1e9; await t.frames(1 / 30); } }; sh.rocks = null; sh.damage.forEach((x) => g._shQuiet(x)); sh.damage = []; sh.hands = ['coal', 'coal']; sh.water = 0; g._shBreak('hole', [0, 9]); t.played = []; await quiet2(4); const n = (k) => t.played.filter((x) => x[0] === k).length; out.stores = [n('sh_hammer'), n('sh_clamp'), n('sh_coal')];
      const walk = async (p) => { g.playerPos = p; g.tn.face = 0; g.tn.turn = null; sh.armed.store = null; g.input('up'); await quiet2(0.1); return sh.hands.join(); }; out.got = await walk([-12, -18]); g.playerPos = [0, 9]; for (let i = 0; i < 3; i++) { await quiet2(0.3); g.input('space'); } out.fixed = [sh.damage.length, sh.repairs, sh.hands.join()]; sh.repairs = 0; sh.hands = []; sh.water = 0.25; sh.nextIn = 1; sh.waveIn = 12; sh.rocksIn = 25; g.playerPos = [0, 6]; }
    const p0 = g.chaosPoints; const r1 = await t.sail({ think: 1, steer: true, two: true, max: 400, keepTime: true }); out.won = [r1.repairs, r1.t, sh.done, !!sh.sunk, g.chaosPoints - p0]; await t.frames(0.5); out.next = g.sh !== sh;
    out.quota = [0, 120, 240, 360, 900].map((p) => begin(p).quota).join();
    sh = await rdy(begin(0)); g.timeLeft = 200; const p1 = g.chaosPoints; t.said = []; sh.water = 0.999; g._shBreak('hole', [0, 0]); g._shBreak('hole', [0, 12]); for (let i = 0; i < 30 * 8 && !sh.done; i++) await t.frames(1 / 30); out.sunk = [sh.sunk, Math.round(200 - g.timeLeft), g.chaosPoints - p1, t.said.some((x) => /The ship sank/.test(x)), g.state !== 'game_over'];
    sh = await rdy(begin(0)); g.timeLeft = 30; sh.water = 0.999; g._shBreak('hole', [0, 0]); g._shBreak('hole', [0, 12]); for (let i = 0; i < 30 * 8 && !sh.done; i++) await t.frames(1 / 30); out.last = g.state;
    return out;
  });
  console.log(JSON.stringify(r));
  check(/^ship,3,0.2[3-5],true$/.test(r.first.join()) && r.on && r.hushed && r.notTaken, `a Chaos level: three repairs, some water in her, a credit on the lower deck alone (${r.first})`);
  check(r.stores.every((n) => n >= 3) && r.got === 'coal,planks' && r.fixed.join() === '0,1,coal', `Chaos, two loads of coal and a hole: the planks are heard, taken, and mend it (${r.stores}; ${r.got}; ${r.fixed})`);
  check(r.won[0] === 3 && r.won[2] && !r.won[3] && r.won[4] >= 10 && r.next && r.quota === '3,4,5,6,6', `its repairs made and its exit reached, the next level begins (${r.won}; ${r.quota})`);
  check(r.sunk[0] && r.sunk[1] >= 45 && r.sunk[1] <= 50 && r.sunk[2] === 0 && r.sunk[3] && r.sunk[4] && r.last === 'game_over', `sunk, she costs 45 seconds and pays nothing, and the run goes on if the clock allows (${r.sunk}; ${r.last})`);
  check(!errors.length, `no errors (${errors.slice(0, 3).join(' | ')})`);
} catch (e) { console.log('FAIL ' + (e && e.stack || e)); failures += 1; } finally { await browser.close(); }
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
