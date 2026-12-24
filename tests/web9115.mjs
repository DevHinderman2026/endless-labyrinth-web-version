// Web 9.1.15 (Russell, 16 December 2026): in Ultimate Mode and Chaos Mode's worlds, a water park area and a
// cursed park area "sound like a room, not a hall"; and shooting the diving pool in a cursed park area missed
// from far off, "that same bug" fixed in The Cursed Park in 8.4.1. Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/web9115.mjs http://localhost:8790
// It cannot hear: it checks what each sound is sent into, measures the echo's tail at the output, and fires.

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8790';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/api\.github|ERR_FAILED|CORS/.test(m.text())) errors.push(m.text()); });
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 120000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');

await page.evaluate(() => {
  const g = window.__el.game; const a = g.audio;
  const t = window.__t = { voices: [] };
  const play = a.play.bind(a);
  a.play = (n, ...r) => { const v = play(n, ...r); t.voices.push([n, v]); return v; };
  g.scores.settings.turnTold = true; g.utNoClock = true;
  t.menu = () => { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); };
  t.ultimate = (kinds) => { t.menu(); g.utKinds = kinds; g.menuIndex = g._menuGoto('ultimate'); g.input('enter'); for (let i = 0; i < 10; i++) g.frame(1 / 30); return !!g.ut; };
  t.chaosWorld = (kinds) => {
    t.menu(); g.utKinds = kinds; g._chaosPickNext = () => 'ultimate';
    g.menuIndex = g._menuGoto('chaos'); g.input('enter');
    for (let i = 0; i < 90 && !(g.ut && g.ut.chaos); i++) g.frame(1 / 30);
    g.timeLeft = 9999; g.towerHp = 100000;
    return !!(g.ut && g.ut.chaos);
  };
  // Stand in an area of a kind, `fx` and `fy` of the way across it (0 to 1).
  t.goTo = (kind, fx = 0.5, fy = 0.5) => {
    const u = g.ut; const ar = u.world.areas.find((x) => x.kind === kind);
    if (!ar) return null;
    const x0 = ar.x0 * 3; const y0 = ar.y0 * 3; const w = 33 * 3;
    g.playerPos = [x0 + 6 + (w - 12) * fx, y0 + 6 + (w - 12) * fy];
    u.area = ar; u.place = 'world'; u.sub = null; u.safe = 0;
    for (const c of u.cases || []) if (c.voice) c.voice.stop();
    u.cases = [];
    g._utRefreshRooms(); g._utListenerMix();
    return ar;
  };
  // What a voice is sent into: its echo level and the rooms of the areas its echo rings in.
  t.echo = (v) => {
    if (!v) return null;
    const taps = v.wet && v.wet.taps ? [...v.wet.taps.values()].filter((x) => x.want > 0).map((x) => ({ room: x.bus.room, stretch: x.bus.stretch, conv: !!x.bus.conv })) : [];
    return { send: v.send, wet: !!v.wet, taps };
  };
  t.rings = (e, room = 'hall', stretch = 1.5) => !!e && e.send === 0.4 && e.wet && e.taps.some((x) => x.room === room && Math.abs(x.stretch - stretch) < 1e-6 && x.conv);
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- a larger hall, in Ultimate and Chaos's worlds
for (const chaos of [false, true]) {
  const where = chaos ? 'Chaos world' : 'World Survival';
  const r = await page.evaluate(async (chaos) => {
    const g = window.__el.game; const t = window.__t; const a = g.audio; const out = {};
    const ok = chaos ? t.chaosWorld(['event', 'cursed', 'park']) : t.ultimate(['event', 'cursed', 'park']);
    if (!ok) return { none: true };
    const hall = a.irBuffers.get('hall#0');
    for (const kind of ['cursed', 'park']) {
      const ar = t.goTo(kind);
      if (!ar) { out[kind] = 'none'; continue; }
      const bus = a.areaBuses.get(ar.id);
      out[kind] = { room: ar.room, stretch: ar.stretch, conv: !!(bus && bus.conv), longer: bus && bus.conv && hall ? +(bus.conv.buffer.length / hall.length).toFixed(2) : 0 };
    }
    return out;
  }, chaos);
  if (r.none) { check(false, `${where}: a run started`); continue; }
  for (const kind of ['cursed', 'park']) {
    const k = r[kind];
    check(k && k.room === 'hall' && k.stretch === 1.5 && k.conv && Math.abs(k.longer - 1.5) < 0.01, `${where}: a ${kind === 'park' ? 'water' : 'cursed'} park area rings in a larger hall, the hall's echo half again as long (${JSON.stringify(k)})`);
  }
}

// ---------------------------------------------------------------- the water park's sounds ring in it
const park = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = { kinds: [], seen: {} };
  const mod = (await import('./js/modes/ultimate/areas.js')).AREAS.park;
  // Fresh worlds until every kind of attraction and a slide have been heard (two or three a park).
  for (let tries = 0; tries < 12; tries++) {
    if (!t.ultimate(['event', 'park'])) return { none: true };
    const ar = t.goTo('park');
    if (!ar) return { none: true };
    out.kinds.push(...ar.x.atts.filter((o) => !o.hidden).map((o) => o.kind));
    t.voices.length = 0;
    for (const o of ar.x.atts) { o.done = false; if (o.kind === 'bucket') { o.stage = 'fill'; o.t = 0; } }
    for (let i = 0; i < 30 * 12; i++) { mod.update(g, ar, 1 / 30, true); mod.sounds(g, ar, 1 / 30); }
    await new Promise((r) => setTimeout(r, 800));     // (a long or event recording is decoded first; its echo is wired when it begins)
    for (const [n, v] of t.voices) if (/^(wp_|evt_bell_real_6|evt_duck)/.test(n) && v && !(out.seen[n] && out.seen[n].wet)) out.seen[n] = t.echo(v);     // (10.0.22: a bell the next one has faded out has no echo left)
    if (!out.seen.wp_token) {
      t.voices.length = 0;
      const at = ar.x.atts.find((o) => !o.hidden);
      mod._won(g, ar, at); mod._whistle(g, ar, at);
      for (const [n, v] of t.voices) if (n === 'wp_token' || n === 'wp_whistle') out.seen[n] = t.echo(v);
    }
    const sl = !out.ut_slide && (g.ut.slides || []).find((s) => s.area === ar);
    if (sl) {
      t.voices.length = 0;
      for (let i = 0; i < 10; i++) g.frame(1 / 30);
      out.beacon = t.echo(sl.voice);
      g._utStartSlide(sl);
      for (let i = 0; i < 30 * 8 && g.ut.place === 'slide'; i++) g.frame(1 / 30);
      await new Promise((r) => setTimeout(r, 800));
      for (const [n, v] of t.voices) if (['stairs_climb', 'ut_slide', 'evt_water_splash'].includes(n) && v && !out[n]) out[n] = t.echo(v);
    }
    const need = ['wp_board', 'wp_bucket_fill', 'wp_bucket_dump', 'wp_organ', 'wp_wave', 'wp_token', 'wp_whistle'];
    if (need.every((n) => out.seen[n]) && out.ut_slide) break;
  }
  out.kinds = [...new Set(out.kinds)];
  return out;
});
if (park.none) check(false, 'World Survival: a water park area to stand in');
else {
  const names = Object.keys(park.seen);
  check(names.length >= 3, `the water park's attractions were heard (${names.join(', ')}; attractions ${park.kinds.join(', ')})`);
  for (const [n, e] of Object.entries(park.seen)) check(t9115rings(e), `water park area: ${n} rings in the park's hall, as in the Water Park (${JSON.stringify(e)})`);
  if (!park.noSlide) for (const n of ['beacon', 'stairs_climb', 'ut_slide', 'evt_water_splash']) check(t9115rings(park[n]), `water park area: the slide's ${n} rings in the park's hall (${JSON.stringify(park[n])})`);
}
function t9115rings(e) { return !!e && e.send === 0.4 && e.wet && e.taps.some((x) => x.room === 'hall' && Math.abs(x.stretch - 1.5) < 1e-6 && x.conv); }

// ---------------------------------------------------------------- measured: a longer tail than the regular parks'
const tail = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const a = g.audio;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const realFrame = g.frame.bind(g);
  const quiet = () => { g.frame = () => {}; for (const v of [...a.live]) v.stop(); };
  const measure = async (fire) => {
    quiet(); await wait(1500);
    const an = a.ctx.createAnalyser(); an.fftSize = 2048; a.out.connect(an);
    const buf = new Float32Array(an.fftSize); const env = [];
    fire();
    const t0 = performance.now();
    while (performance.now() - t0 < 2200) { an.getFloatTimeDomainData(buf); let s = 0; for (const x of buf) s += x * x; env.push(Math.sqrt(s / buf.length)); await wait(20); }
    a.out.disconnect(an);
    const peak = Math.max(...env); const pi = env.indexOf(peak);
    const db = (x) => 20 * Math.log10(Math.max(1e-9, x / peak));
    return +db(env[Math.min(env.length - 1, pi + 50)]).toFixed(1);     // one second after the peak
  };
  const out = {};
  t.menu(); g.startCursedPark(); for (let i = 0; i < 10; i++) realFrame(1 / 30);
  out.cursedPark = await measure(() => g._cpPlay('wp_board', { at: [g.playerPos[0], g.playerPos[1] - 15] }));
  g.frame = realFrame;
  t.ultimate(['event', 'cursed', 'park']);
  for (const kind of ['cursed', 'park']) {
    g.frame = realFrame; const ar = t.goTo(kind);
    out[kind] = await measure(() => { g._utRefreshRooms(); g._utListenerMix(); g._uaShot('wp_board', [g.playerPos[0], g.playerPos[1] - 15], 0.8, { send: 0.4 }); });
  }
  g.frame = realFrame;
  return out;
});
for (const kind of ['cursed', 'park']) check(tail[kind] > tail.cursedPark + 6, `measured: one second on, the ${kind === 'park' ? 'water' : 'cursed'} park area's echo is still ringing well above the regular Cursed Park's (${tail[kind]} dB against ${tail.cursedPark} dB)`);

// ---------------------------------------------------------------- the diving pool can be shot from anywhere in the park
for (const chaos of [false, true]) {
  const where = chaos ? 'Chaos world' : 'World Survival';
  const r = await page.evaluate(async (chaos) => {
    const g = window.__el.game; const t = window.__t; const u0 = g.ut;
    const ok = chaos ? t.chaosWorld(['event', 'cursed']) : t.ultimate(['event', 'cursed']);
    if (!ok) return { none: true };
    const out = {};
    for (const far of [24, 34]) {
      // West side, facing east: a diving pool across the park. Then toward the far corner. (10.1.0: the parks are smaller.)
      const ar = far === 24 ? t.goTo('cursed', 0, 0.5) : t.goTo('cursed', 0, 0);
      const u = g.ut; u.ammo = 5;
      g._utFace(far === 24 ? Math.PI / 2 : Math.PI * 3 / 4, true);
      const f = g._utForward();
      const pos = [g.playerPos[0] + f[0] * far, g.playerPos[1] + f[1] * far];
      ar.x.rides = [{ kind: 'dive', pos, t: 0, stage: 'come', r: 0, bells: 0, voice: null, quack: 0, bounce: 9, lap: 9 }];
      ar.x.wakeIn = [99];
      const before = ar.x.downed || 0;
      g.input('space');
      out[far] = { inside: pos[0] > ar.x0 * 3 && pos[0] < (ar.x0 + 17) * 3 && pos[1] > ar.y0 * 3 && pos[1] < (ar.y0 + 17) * 3, destroyed: (ar.x.downed || 0) === before + 1 && !ar.x.rides.length, ammo: u.ammo };
    }
    return out;
  }, chaos);
  if (r.none) { check(false, `${where}: a run started`); continue; }
  for (const far of ['24', '34']) check(r[far] && r[far].inside && r[far].destroyed && r[far].ammo === 4, `${where}: a diving pool ${far} units off is destroyed by one shot (${JSON.stringify(r[far])})`);
}

// ---------------------------------------------------------------- the regular parks are as they were
const regular = await page.evaluate(async () => {
  const pk = await import('./js/modes/park.js');
  const g = window.__el.game; const t = window.__t;
  t.menu(); g.startCursedPark(); for (let i = 0; i < 5; i++) g.frame(1 / 30);
  const cursed = g.audio.room;
  t.menu();
  return { room: pk.PK_ROOM, send: pk.PK_SEND, cursed };
});
check(regular.room === 'hall' && regular.send === 0.4 && regular.cursed === 'hall', `the Water Park and The Cursed Park keep their own hall, unchanged (${JSON.stringify(regular)})`);

check(errors.length === 0, 'no errors in the page' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
