// Web 10.0.22, second part (Russell's decisions 11 to 22 of 24 December 2026, and what follows from his earlier rules).
//   node --import ./tests/github-stub.mjs tests/web1022b.mjs http://localhost:8765
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(base + '/play.html?desktop=1');
  await page.evaluate(() => localStorage.clear()); await page.reload(); await page.click('#start');
  await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 300000 });
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
  await page.evaluate(() => {
    const g = window.__el.game; const a = window.__el.audio; const real = g.frame.bind(g); g.frame = () => {};      // (only the script's own frames)
    const t = window.__t = { played: [] };
    const play = a.play.bind(a); a.play = (n, o) => { t.played.push(n); return play(n, o); };
    t.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    t.frames = async (s, dt = 1 / 30, each = null) => { for (let i = 0; i < Math.round(s / dt); i++) { real(dt); if (each) each(); if (i % 15 === 0) await t.sleep(1); } };
    t.menu = () => { g._stopRunSounds(); g.runId += 1; g.isPaused = false; g.state = 'menu'; g._refreshMenu(); };
    t.chaos = async (kind, credit) => { t.menu(); g.startChaos(); await t.frames(0.1); g.chaosPreview = null; g._chaosClearEverything(); g._chaosCreditHere = () => credit; g.chaosNext = kind; g._setupChaosLevel(); g.timeLeft = 1000; g.towerHp = 1e6; };
  });


  let r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const a = window.__el.audio; const out = {}; const set = g.scores.settings;
    // Story Mode: one Bella at a time.
    set.storyDone2 = false; delete set.storyAt; t.menu(); g.openStoryMode(); out.first = [g.state, g.sm && g.sm.chapter].join();
    for (let i = 0; i < 200 && !(g.sm.say.voice && g.sm.say.voice.busy); i++) await t.frames(0.1); const v = g.sm.say.voice; out.voice = !!v;
    if (v) {
      Object.defineProperty(g.tts, 'speaking', { configurable: true, writable: true, value: true }); await t.frames(0.1); out.held = v.paused && v.busy; await t.sleep(300); out.still = v.paused && g.sm.say.voice === v;
      g.tts.speaking = false; await t.frames(0.1); out.on = !v.paused && v.busy;
    }
    // The place remembered.
    g._smChapter(12); out.saved = set.storyAt; g._smChapter(4); out.kept = set.storyAt; t.menu(); g.openStoryMode();
    out.menu = [g.state, g._smMenuItems().length, g._smMenuLine(g.storyMenuIndex)].join('|'); g.input('enter'); await t.frames(0.1); out.chosen = g.sm && g.sm.chapter;
    t.menu(); set.storyDone2 = true; g.openStoryMode(); out.done = [g._smMenuItems().length, g.storyMenuIndex].join();
    // The Help from a small menu.
    g.input('help'); out.help = g.state; g.input('back'); out.back = [g.state, g.tts.current].join('|'); t.menu(); delete set.storyAt;
    return out;
  });
  check(r.first === 'story,1' && r.voice && r.held && r.still && r.on, `Bella's narration waits for an answer and carries on (${JSON.stringify(r)})`);
  check(r.saved === 12 && r.kept === 12 && /^story_menu\|13\|Chapter 12/.test(r.menu) && r.chosen === 12 && r.done === '28,0', 'a first walk left part-way opens the list up to the furthest chapter, on it; finished, the whole list');
  check(r.help === 'help' && /^story_menu\|/.test(r.back) && /Chapter 1/.test(r.back), 'the Help opens from a small menu and comes back to it');

  // The Monastery's walk, the arena's cheers, the wizard's line.
  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const a = window.__el.audio; const out = {};
    const walk = async (stop, go) => { t.menu(); g.startMonastery(); await t.sleep(400); await t.frames(0.2); const mk = g.mk; mk.keys = 4; g._mkTakeKey(); for (let i = 0; i < 300 && !(mk.low && mk.low.busy && !mk.low.paused); i++) { await t.frames(1 / 30); await t.sleep(10); } const at = mk.walk && mk.walk.t; const b = [mk.bell, mk.low]; stop(); const held = b.map((v) => !!v && v.paused).join(); await t.frames(1); go(); await t.frames(0.1); return [at && at.toFixed(1), held, b.map((v) => !!v && v.busy && !v.paused).join(), mk.walk && (mk.walk.t - at).toFixed(1)].join('|'); };
    out.pause = await walk(() => g.input('pause'), () => g.input('pause'));
    out.help = await walk(() => g.input('help'), () => g.input('back'));
    out.quit = await walk(() => g.input('back'), () => g.input('no'));
    t.menu(); g.startBattle ? g.startBattle() : (g.menuIndex = 0); return out;
  });
  check(Object.values(r).every((x) => /\|true,true\|true,true\|0\.[01]$/.test(x)), `the bell and the low chant wait with the walk: pause, Help, quit question (${JSON.stringify(r)})`);
  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const a = window.__el.audio; const out = {}; const { ROARS } = await import('./js/modes/ultimate.js');
    t.menu(); g.menuIndex = g._menuGoto ? g._menuGoto('battle') : 0; g.input('enter'); if (g.state === 'battle_menu') { g.battleMenuIndex = 0; g.input('enter'); } await t.frames(0.2); out.state = g.state;
    const n = ROARS.find((x) => a.has(x)); const v = a.play(n, { volume: 0.3 }); await t.sleep(200); out.before = v.busy; g.triggerGameOver(); await t.sleep(600); out.after = v.busy;
    // The wizard.
    t.menu(); g.startWizard ? g.startWizard() : g.startCursedPark(); await t.sleep(300); await t.frames(0.3); const cp = g.cp; const line = (started) => { const sp = { ln: { id: 'x', text: 'x' }, delay: 1, voice: a.play(n, { volume: 0.2 }), until: 0, started }; cp.speaker = sp; return sp; };
    let sp = line(true); g._cpExtraLife(); await t.sleep(200); out.life = [cp.speaker === null, sp.voice.busy].join();
    sp = line(true); cp.grace = 0; cp.lives = 5; g._cpHurt(null); await t.sleep(200); out.hurt = [cp.speaker !== sp, sp.voice.busy].join();
    sp = line(false); g._cpExtraLife(); out.waiting = cp.speaker === sp; sp.voice.stop(); cp.speaker = null; t.menu();
    return out;
  });
  check(r.state === 'battle' && r.before && !r.after, `the arena's cheers fade as the run ends (${JSON.stringify(r)})`);
  check(r.life === 'true,false' && r.hurt === 'true,false' && r.waiting, 'the wizard is cut off for Bella; a line still to begin keeps its place');

  // World Survival: doorways, the T key, the Edge area, the creatures.
  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const out = {}; const T = await import('./js/modes/ultimate.js'); const { AREAS } = T;
    t.menu(); g.startUltimate(); for (let i = 0; i < 100 && !(g.ut && g.ut.world); i++) { await t.sleep(50); await t.frames(0.05); }
    const u = g.ut; u.elapsed = 100; const said = []; const sp = g.tts.speak.bind(g.tts); g.tts.speak = (x, o) => { said.push(x); return sp(x, o); }; g.input('clock'); out.clock = said.pop(); g.tts.speak = sp;
    const C = 3; const find = (kind) => { const w = u.world; const a = w.areas.find((x) => x.kind === kind); return a || null; };
    const a = u.world.areas[0]; g.playerPos = [(a.x1 + 1) * C, a.centre[1]]; out.pulled = (g.playerPos[0] - g._utInArea(a)[0]).toFixed(1);
    // A throw at someone on the tower's border line: it hits.
    const { TowerProjectile } = await import('./js/modes/tower.js'); const tw = { ...a, kind: 'tower' };
    const hits = async (dodge) => { u.area = tw; u.projectiles.length = 0; u.hitCooldown = 0; u.safe = 0; let hurt = 0; const real = g._utHurt; g._utHurt = () => { hurt += 1; }; const me = [g.playerPos[0] - a.centre[0], 0]; const s = new TowerProjectile(me[0] - 15, 0, me, 10); s.area = tw; s.life = 9; s.owner = {}; u.projectiles.push(s); if (dodge) g.playerPos = [g.playerPos[0], g.playerPos[1] + 3]; for (let i = 0; i < 90 && u.projectiles.length; i++) g._utUpdateProjectiles(1 / 30); g._utHurt = real; return hurt; };
    out.onLine = await hits(false); out.dodged = await hits(true);
    return out;
  });
  check(r.clock === '13 minutes 20 seconds left.', `T says the run's time left (${r.clock})`);
  check(r.pulled === '3.0' && r.onLine === 1 && r.dodged === 0, `a tower's throw reaches someone in its doorway, and a step still dodges it (${JSON.stringify(r)})`);

  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const out = {}; const u = g.ut; const F = await import('./js/modes/ultimate/areas/creatures.js');
    // Creatures drawn to the lightning: never nearer to you on the way, and no growl.
    const f = F.makeField({ x0: -60, x1: 60, y0: -60, y1: 60 }, 1); g.playerPos = [0, 0]; let near = 0; let growl = 0; const level = () => 0.5; const loops = []; const real = g._uaLoop; g._uaLoop = (c, k, name, pos, v) => { loops.push([name, c.mode].join()); };
    for (let k = 0; k < 60; k++) { const c = f.creatures[0]; const an = Math.random() * 6.28; c.pos = [Math.sin(an) * 15, Math.cos(an) * 15]; c.mode = 'wander'; c.move = 0; f.strikeIn = 0; F.fieldUpdate(g, f, 1 / 30, level); let d = Math.hypot(...c.pos); for (let i = 0; i < 60 && c.mode === 'strike'; i++) { F.fieldUpdate(g, f, 1 / 30, level); F.fieldSounds(g, f, level); const e = Math.hypot(...c.pos); if (e < d - 0.3 && e < 14) near += 1; d = e; f.strikeIn = 9; } }
    g._uaLoop = real; out.near = near; out.growl = loops.filter((x) => /strike/.test(x) && /growl/.test(x)).length; out.looked = loops.filter((x) => /strike/.test(x)).length;
    // The Edge's fall held, and the pause refused there.
    const E = (await import('./js/modes/ultimate/areas/index.js').catch(() => ({}))); out.mods = Object.keys(E).join().slice(0, 60);
    const mod = (T => T)(await import('./js/modes/ultimate/areas/edge.js')); const M = Object.values(mod).find((x) => x && x.subHold); const v = g._utPlay('explosion', null, { keep: true });
    u.sub = { mod: M, stage: 'fall', t: 0, voices: [v], area: u.world.areas[0], from: {} }; u.place = 'fall'; const ub = (await import('./js/modes/ultimate.js')).default; out.block = ub.blockPause(g); ub.hold(g, true); out.held = v.paused; M.subUpdate(g, u.sub, 0.01); out.on = !v.paused; u.sub = null; u.place = 'world';
    return out;
  });
  check(r.near === 0 && r.looked > 100 && r.growl === 0, `a creature running to the lightning keeps away from you and does not growl (${JSON.stringify(r)})`);
  check(r.block && r.held && r.on, 'the Edge area: no pause in the fall, and the quit question holds its scream');

  // The water park area: the bucket's round exactly as in the Water Park, and the duck stand's counter.
  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const u = g.ut; const out = {}; const P = (await import('./js/modes/ultimate/areas/park.js')).default; const base = u.world.areas[0];
    const at = { kind: 'bucket', pos: [...base.centre], done: false, voice: null, t: 0, stage: 'fill', under: 0, bells: 0 }; const duck = { kind: 'duck', pos: [base.centre[0] + 20, base.centre[1]], done: false, voice: null, round: null }; const a = { ...base, kind: 'park', x: { atts: [at, duck] } };
    u.area = a; g.playerPos = [at.pos[0], at.pos[1] + 12]; const log = []; const real = g._uaShot; let time = 0; g._uaShot = (n) => { log.push(`${n === 'wp_bucket_dump' ? 'dump' : n === 'evt_bell_real_6' ? 'bell' : n}@${time.toFixed(0)}`); return null; }; const water = [];
    for (let i = 0; i < 30 * 13; i++) { time = i / 30; P.update(g, a, 1 / 30, true); if (i % 30 === 15) water.push(at.stage === 'fill' ? 1 : 0); } out.log = log.join(' '); out.water = water.join('');
    P.stepped(g, { ...a, x: a.x }); g.playerPos = [duck.pos[0], duck.pos[1] + 3]; P.stepped(g, a); out.round = !!duck.round; out.step = P.beforeStep(g, a); duck.round = null; out.free = P.beforeStep(g, a); g._uaShot = real; u.area = base; return out;
  });
  check(r.log === 'bell@3 bell@4 bell@5 dump@6 bell@7 bell@10 bell@11 bell@12' && r.water.startsWith('111111'), `the bucket: three bells over the end of its filling, the dump, and a bell as it fills again (${r.log}; ${r.water})`);
  check(r.round && r.step === false && r.free === null, 'at the duck stand you cannot step away, and afterwards you can');

  // The cursed park area's rides at its doorway.
  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const u = g.ut; const out = {}; const C = Object.values(await import('./js/modes/ultimate/areas/cursed.js')).find((x) => x && x._wake); const a = { ...u.world.areas[0], kind: 'cursed', x: { rides: [], wakeIn: [], stepAt: -9 } };
    const real = g._uaTouch; const alive = g._uaAlive; g._uaAlive = () => true; u.area = a; g.playerPos = [(a.x1 + 1) * 3, a.centre[1]];
    for (const kind of ['duck', 'slide', 'coaster']) { let hit = 0; g._uaTouch = () => { hit += 1; return false; }; a.x.rides = [{ kind, pos: [a.x1 * 3 - 15, a.centre[1]], t: 0, stage: 'come', r: 0, bells: 0, voice: null, quack: 9, bounce: 9, lap: 9 }]; for (let i = 0; i < 30 * 25 && !hit; i++) { u.worldTime = 0; C.update(g, a, 1 / 30, true); a.x.wakeIn = []; } out[kind] = hit; for (const x of a.x.rides) { if (x.rush) x.rush.stop(); } }
    g._uaTouch = real; g._uaAlive = alive; t.menu(); return out;
  });
  check(r.duck > 0 && r.slide > 0 && r.coaster > 0, `the cursed park area's rides reach someone in its doorway (${JSON.stringify(r)})`);

  // The island's lone shot.
  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const out = {}; t.menu(); g.startIsland(); await t.sleep(100); await t.frames(0.1); g.islandAmmoCartridges = [6, 6]; g.ammoPickups = []; const b = g.islandAmmoBudget; g._islandOweShot(); out.queue = g.islandAmmoCartridges.join(); out.owed = g.islandAmmoOwed; out.budget = g.islandAmmoBudget - b; g._islandOweShot(); out.two = g.islandAmmoCartridges.join(); t.menu(); return out;
  });
  check(r.queue === '6,6,1' && r.owed === 0 && r.budget === 1 && r.two === '6,6,2', `a reinforcement's shot is always laid out (${JSON.stringify(r)})`);

  // Events.
  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const out = {}; const { checkEvent } = await import('./js/modes/events/schema.js'); const D = Math.PI / 180;
    const begin = async (mission, extra = {}) => { t.menu(); const [ev, errs] = checkEvent({ format: 4, id: 'web1022', enabled: true, name: 'T', description: 'T.', start: '2026-01-01T00:00:00Z', end: '2026-12-31T00:00:00Z', mission, room_size: 40, ...extra }); if (!ev || errs.length) throw new Error(mission + ': ' + errs.join(' / ')); g.startEvent(ev); await t.sleep(150); await t.frames(0.1); return ''; };
    // Stepping stones: a replay part-way.
    out.err = await begin('stones'); const soon = []; const rs = g._xSoon; g._xSoon = (at, n, pos) => { soon.push(pos.map((x) => Math.round(x / 3)).join()); }; const c = g.ev.stones; g.x.path = [[0, 5], [1, 5], [1, 4], [2, 4]].map(([x, y]) => [x, y]); g.x.home = [0, 18]; g.x.at = 1; g.playerPos = [0, 15]; g._x_stones_play(c); out.replay = soon.join(' '); soon.length = 0; g.x.at = 0; g.playerPos = [...g.x.home]; g._x_stones_play(c); out.first = soon.join(' '); g._xSoon = rs;
    // The gallery.
    out.err2 = await begin('gallery'); const shot = async (col, face) => { g.playerPos = [0, 0]; g.tn.face = face * D; g.playerFacing = g._forward(); if (g.x.target) g._xDrop(g.x.target); g.x.target = g._xThing(g.x.tsnd, col * 3, -15); g.x.target.role = 'target'; g.x.target.timer = 9; const n = g.xDone; g._x_gallery_fire(g.ev.gallery); return g.xDone - n; };
    out.gallery = []; for (const [col, face] of [[0, 0], [1, 0], [2, 0], [4, 0], [2, 30], [4, 30], [3, 30], [-4, 330]]) out.gallery.push(await shot(col, face)); out.gallery = out.gallery.join('');
    // Bat and ball.
    out.err3 = await begin('pong'); const ball = async (y) => { g.playerPos = [0, y]; if (g.x.ball) g._xDrop(g.x.ball); g.xLives = 9; g._x_pong_serve(g.ev.pong); g.x.ball.x = 0; g.x.ball.y = y - 0.5; g.x.vx = 0; g.x.vy = 9; const n = g.xDone; for (let i = 0; i < 6; i++) g._x_pong_update(1 / 30, g.ev.pong); return g.xDone - n; }; out.pong = [await ball(15), await ball(0), await ball(-3), await ball(-15)].join();
    // Race a rival.
    const rival = async (got, mine) => { out.err4 = await begin('rival', { item: { total: 5, all_found_bonus: 40, time_bonus: 2 }, time_limit_seconds: 100 }); g.timeLeft = 30.5; g.evCollected = mine; g.x.got = got; g.evPoints = 0; g.xClosed = false; g._xClosing('rival_end'); return [g.evPoints - (g.x.won ? g.ev.rival.win_bonus : 0), g._x_rival_result(g.ev.rival, '9 points')].join('|'); };
    out.all = await rival(0, 5); out.some = await rival(1, 4);
    // Escort: where raiders come in.
    out.err5 = await begin('escort'); let close = 99; for (let i = 0; i < 300; i++) { const s = g._xRaiderSpot(); close = Math.min(close, Math.hypot(s[0] - g.x.friend.x, s[1] - g.x.friend.y)); } out.escort = +close.toFixed(1); t.menu(); return out;
  });
  check(!r.err && r.replay.split(' ').length === 2 && r.replay === '1,5 0,4', `a replay plays only the stones to come, from where you stand (${JSON.stringify([r.err, r.replay, r.first])})`);
  check(!r.err2 && r.gallery === '11001111', `the gallery needs aiming, and a flick always lines a target up (${r.gallery})`);
  check(!r.err3 && r.pong === '1,1,0,0', `the ball is hit only from the near half (${r.pong})`);
  check(!r.err4 && /^100\|.*bonus 40 points\. Time bonus 60 points\./.test(r.all) && /^0\|/.test(r.some), `every item yours and none the rival's: both bonuses (${r.all} / ${r.some})`);
  check(!r.err5 && r.escort >= 12, `a raider comes in four steps or more from the friend (${r.escort})`);

  // Openings and the wave pool.
  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const out = {}; const said = []; const sp = g.tts.speak.bind(g.tts); g.tts.speak = (x, o) => { said.push(x); return sp(x, o); }; const real = g._dailyClock;
    t.menu(); g.startChaos(); out.chaos = said.find((x) => /^Chaos Mode/.test(x)); t.menu(); said.length = 0; g._dailyClock = (x) => x + 30; g.startChaos(); out.bonus = said.find((x) => /^Chaos Mode/.test(x)); out.can = g.tts.bella ? g.tts.bella.canSay(out.bonus) : 'none'; t.menu(); said.length = 0; g.startDrive(); out.drive = said.find((x) => /^Driving Mode/.test(x)); out.can2 = g.tts.bella ? g.tts.bella.canSay(out.drive) : 'none'; g._dailyClock = real; g.tts.speak = sp;
    t.menu(); g.startPark(); await t.sleep(100); await t.frames(0.1); const pk = g.pk; const at = { kind: 'wave', pos: [0, 0], axis: [0, 1], long: 40, token: [0, 40], next: 99, voice: null }; pk.attractions = [at]; const w = pk.at = { at, kind: 'wave', ping: null }; await t.frames(0.1); out.water = !!w.water && w.water.busy && !w.water.posd; g._pkLeaveWave(w, false); await t.sleep(500); out.left = w.water === null; t.menu(); return out;
  });
  check(r.chaos === 'Chaos Mode. Five minutes.' && r.bonus === 'Chaos Mode. 5 minutes 30 seconds.' && r.drive === 'Driving Mode. 2 minutes 30 seconds.', `an opening line says the clock as it is (${JSON.stringify(r)})`);
  check(r.can === true && r.can2 === true, 'and Bella can say it');
  check(r.water && r.left, 'the wave pool\'s water has no direction while you are in it');
  check(errors.length === 0, `no page errors (${errors.slice(0, 2).join(' | ').slice(0, 300)})`);
} finally { await browser.close(); }

// The chat's filter.
{
  const { checkMessage } = await import('../chat-worker/src/filter.js'); const ok = (l) => l.filter((x) => !checkMessage(x).ok); const no = (l) => l.filter((x) => checkMessage(x).ok);
  const wrong = [...ok(['12-24-2026', '24.12.2026', '2026.12.24', '1250 1430 1620', 'pistachio piston Pisces episcopal', 'sniggering shiitake sweetwater meltwater']), ...no(['pisss off', 'niggger', 'a55hole', '330-555-1234', '3305551234', '555 1234', '1234 5678 901', '+1234 5678'])];
  check(!wrong.length, `the chat lets dates, four-digit scores and innocent words through, and nothing else (${wrong.join(' / ')})`);
}
console.log(failures ? `${failures} FAILED` : 'ALL PASSED'); process.exit(failures ? 1 : 0);
