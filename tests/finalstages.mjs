// The wizard's final round in three stages, and the wave pool of World Survival's cursed parks (Russell, 24 December 2026).
//   node --import ./tests/github-stub.mjs tests/finalstages.mjs http://localhost:8765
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
  await fresh();

  // ---- the wave pool of the worlds' cursed park: heard all the while, and rolling toward you
  let r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const out = {}; const C = (await import('./js/modes/ultimate/areas/cursed.js')); const area = C.default;
    const u = await t.start(['event', 'cursed']); const ar = u.world.areas.find((x) => x.kind === 'cursed'); const was = u.area; u.area = ar; g.playerPos = [...ar.centre]; g._uaCrossed(was, ar); u.worldTime = 1000; u.busAt = null;
    const put = (d) => { ar.x.rides = [{ kind: 'wave', pos: [ar.centre[0], ar.centre[1] - d], t: 0, stage: 'come', r: 0, bells: 0, voice: null }]; ar.x.wakeIn = [99]; return ar.x.rides[0]; };
    const far = Math.min(20, ar.centre[1] - (ar.y0 * 3 + 1.5)); let ride = put(far); let n = 0; let on = 0; let waves = 0; let last = null; let hits = 0;
    const touch = g._uaTouch; g._uaTouch = (r) => { if (ar.x.rides.includes(r)) hits += 1; return false; };
    await t.frames(14, 1 / 30, () => { ar.x.wakeIn = [99]; u.worldTime = 1000; t.keep(u); n += 1; if (ride.voice && ride.voice.busy && ride.voice.l > 0.05) on += 1; if (ride.wave && ride.wave !== last) { waves += 1; last = ride.wave; } });
    out.loop = +(on / n).toFixed(2); out.from = far; out.to = +Math.hypot(ride.pos[0] - g.playerPos[0], ride.pos[1] - g.playerPos[1]).toFixed(1); out.waves = waves; out.still = hits;
    // A step 0.3 seconds after the rise (0.45 before the break) is safe now; one 0.6 after it is not.
    const step = async (at) => { ride = put(9); hits = 0; ride.t = C.WAVE_EVERY - 0.02; await t.frames(1 / 30); await t.frames(at); area.stepped(g, ar); await t.frames(1.2); return hits; };
    out.early = await step(0.3); out.late = await step(0.6);
    // Destroyed while its wave rises: the wave is let go.
    ride = put(9); ride.t = C.WAVE_EVERY; await t.frames(0.2); const w = ride.wave; u.ammo = 5; g.facing = 0; area.attack(g, ar); out.gone = !ar.x.rides.includes(ride) && !!w && (w.fadingOut || !w.busy);
    g._uaTouch = touch; return out;
  });
  check(r.loop > 0.9 && r.to < r.from - 3 && r.to >= 7.9 && r.waves >= 2, `the wave pool is heard all the while and rolls to eight units from you (heard ${r.loop} of the time, ${r.from} to ${r.to}, ${r.waves} waves)`);
  check(r.still === 0 && r.early === 0 && r.late === 1, `standing still is safe, so is a step half a second before the break; one just before it is not (${r.still}, ${r.early}, ${r.late})`);
  check(r.gone, 'its wave goes with it');

  // ---- the wizard's final round, played by three pretend players to its end
  for (const plan of ['peak', 'early', 'fooled']) {
    await fresh();
    r = await page.evaluate(async (plan) => {
      const g = window.__el.game; const t = window.__t; const out = { stage: {}, rooms: [], ambs: [], beeps: [], lines: [], rates: new Set(), notes: [], gained: 0 };
      const play = window.__el.audio.play.bind(window.__el.audio); let T = 0;
      window.__el.audio.play = (n, o = {}) => { if (n === 'countdown_high') out.beeps.push(+T.toFixed(2)); if (/^event_amb_file_|^vc_air/.test(n) && o.loops === -1) out.ambs.push(n); if (o.rate && o.rate !== 1) out.rates.add(o.rate); return play(n, o); };
      const u = await t.start(); const p0 = u.points; u.ammo = 2; u.elapsed = 899.9; u.worldTime = 60; u.lastWorld = true;
      for (let i = 0; i < 60 && u.place !== 'final'; i++) await t.frames(0.1);
      const cp = g.cp; const f = cp.fight; out.ambs = []; out.beeps = []; out.start = cp.shots; const pts = u.points; out.mult = u.final.mult;
      const say = g._cpWizardSay.bind(g); g._cpWizardSay = (k, o) => { out.lines.push(k); return say(k, o); };
      let hurt = 0; const oh = g._cpHurt; g._cpHurt = (r) => { hurt += r ? 0 : 1; };
      let shots = 0; let carts = 0; const seen = new Set(); let since = 9; let twinSeen = 0; let minApart = 9; let bad = 0; let pair = 0; let rides = 0; let sealedBreak = 0; let cast = 0; let had = false; let fooled = 0; let both = 0;
      const aim = (q) => { g.facing = 0; const a = Math.atan2(q[0] - g.playerPos[0], -(q[1] - g.playerPos[1])); g._forwardIs = null; cpAim = a; };
      let castAt = null; let stood = null;     // (his bolt strikes where you stood as his chant began: a player gone for a cartridge meanwhile is not hit)
      let cpAim = 0; const rel = g._rel.bind(g); g._rel = (q) => { const dx = q[0] - g.playerPos[0]; const dy = q[1] - g.playerPos[1]; const c = Math.cos(cpAim); const s = Math.sin(cpAim); return [dx * c + dy * s, dx * s - dy * c]; };
      const fire = (q) => { aim(q); g._cpFire(); shots += 1; since = 0; };
      for (let k = 0; k < 30 * 600 && !f.down && g.cp === cp; k++) {
        await t.frames(1 / 30); u.hp = 1000; T += 1 / 30; since += 1 / 30;
        const st = out.stage[f.stage] = out.stage[f.stage] || { t: 0, breaks: 0, twin: 0, rise: f.rise, every: f.every, rides: f.distractRange.join(), hits: 0 };
        st.t += 1 / 30; st.hits = f.hits;
        for (const c of cp.carts) if (!seen.has(c)) { seen.add(c); carts += 1; }
        if (!out.rooms.length || out.rooms[out.rooms.length - 1][0] !== f.stage || out.rooms[out.rooms.length - 1][1] !== window.__el.audio.room) out.rooms.push([f.stage, window.__el.audio.room]);
        if (g._cpAlive().length > 1) bad += 1;
        if (cp.shift && (f.twin || g._cpAlive().length || cp.carts.length || f.aura || cp.incant)) bad += 1;
        if (f.twin) { twinSeen += 1; st.twin += 1; const a = Math.abs(Math.atan2(Math.sin(f.twin.angle - f.angle), Math.cos(f.twin.angle - f.angle))); minApart = Math.min(minApart, a); }
        if (f.twin && f.cast && f.cast.t < f.rise - 0.3) { cast += 1; if (f.twin.chant && f.twin.chant.busy && cp.incant && cp.incant.voice && cp.incant.voice.busy) both += 1; }
        if (f.cast !== castAt) { castAt = f.cast; stood = [...g.playerPos]; }
        if (cp.shift || f.starting) continue;
        const alive = g._cpAlive(); if (alive.length && since > 1.2 && !(f.cast && f.cast.t < 1.4)) { fire(alive[0].pos); rides += 1; continue; }
        const peak = !!(f.cast && f.cast.t <= 0.6);
        if (plan === 'fooled' && f.twin && f.cast && f.cast.t < 2 && since > 0.8) { const h = f.hits; const c0 = f.cast; fire(f.twin.pos); fooled += 1; if (f.hits !== h || f.twin || !f.sealed) out.notes.push('the false one'); 
          while (f.cast && f.cast.t > 0.5) { await t.frames(1 / 30); T += 1 / 30; } if (f.cast === c0) { fire(f.pos); if (cp.shift || f.down) continue; if (!f.cast || f.hits > h + 1) out.notes.push('broke a sealed spell'); const b = hurt; await t.frames(0.7); T += 0.7; if (hurt !== b + 1 && Math.hypot(g.playerPos[0] - stood[0], g.playerPos[1] - stood[1]) < 1) out.notes.push('no bolt'); if (f.sealed) out.notes.push('still sealed'); } continue; }
        if (plan === 'early' ? (!(f.hidden > 0) && since > 1.0) : peak && since > 0.8 && !(f.hidden > 0)) { const s0 = cp.shots; const c = f.cast; fire(f.pos); if (c && !f.cast) { st.breaks += 1; const n0 = cp.carts.length; for (let j = 0; j < 30 && g.cp === cp && !f.down; j++) { await t.frames(1 / 30); u.hp = 1000; T += 1 / 30; since += 1 / 30; } void n0; if (cp.shots > s0 - 1) out.gained = (out.gained || 0) + 1; } }
        if (cp.shots <= 0 && cp.carts.length) { g.playerPos = [...cp.carts[0].pos]; }
      }
      out.T = +T.toFixed(0); out.shots = shots; out.rides = rides; out.carts = carts; out.hits = f.hits; out.finalHits = u.final.hits; out.minApart = +minApart.toFixed(2); out.bad = bad; out.both = cast ? +(both / cast).toFixed(2) : 1; /* (a player who shoots him the moment he appears never hears the two together) */ out.fooled = fooled; out.left = cp.shots; out.bolts = hurt;
      await t.frames(3); g._cpHurt = oh; out.points = u.points - pts; out.won = u.final.won; out.state = g.state; out.rates = [...out.rates]; await t.sleep(300);
      out.live = [...window.__el.audio.live].filter((v) => v.loop && !v.fadingOut && !v.stopped).map((v) => v.name);
      return out;
    }, plan);
    console.log(JSON.stringify(r));
    const [a, b, c] = [r.stage[0], r.stage[1], r.stage[2]];
    check(r.start === 15 && r.hits === 60 && r.finalHits === 60 && r.won && Math.abs(r.points - 3000 * r.mult) <= 60, `${plan}: sixty hits and he is beaten, for 3000 points times the multiplier (${r.points}, times ${r.mult}, in ${r.T} seconds, ${r.shots} shots, ${r.carts} cartridges)`);
    check(a.twin === 0 && b.twin > (plan === 'early' ? 0 : 100) && c.twin === 0 && r.minApart > 0.9 && r.both > 0.95, `${plan}: the false wizard is there in the second stage alone, never close to the real one, chanting with him (${r.minApart}, ${r.both})`);
    check(a.rise === 3 && b.rise === 3 && c.rise === 3 && [a.every, b.every, c.every].join() === '5,5,5' && [a.rides, b.rides, c.rides].join(' ') === '10,10 10,10 8,8', `${plan}: his chant is as long in every stage; rides ten seconds apart, ten, then eight`);
    check(r.beeps.length === 0 && r.ambs.length === 2 && r.ambs[0] !== r.ambs[1] && r.lines.join() === 'second,last', `${plan}: the world changes with no beeps, to another place, between the stages (${r.ambs}, ${JSON.stringify(r.rooms)})`);
    check(!r.bad && !r.notes.length && !r.live.length, `${plan}: never two rides at once, nothing left between stages or after (${r.bad}; ${r.notes}; ${r.live})`);
    if (plan === 'peak') check(r.carts >= 1 && r.gained === 0, `${plan}: a spell broken gives no shots (11.3.0); more come only from cartridges (${r.carts} of them, ${r.left} shots left)`);
    if (plan === 'fooled') check(r.fooled >= 2 && r.rates.join() === '0.82', `${plan}: the false one shot, that spell cannot be broken and its bolt strikes (${r.fooled} times)`);
  }

  // ---- held in the middle of a double chant, the report, a new sound engine, and an end in the second stage
  await fresh();
  r = await page.evaluate(async () => {
    const g = window.__el.game; const t = window.__t; const a = window.__el.audio; const out = {}; const u = await t.start();
    u.elapsed = 899.9; u.worldTime = 60; u.lastWorld = true; for (let i = 0; i < 60 && u.place !== 'final'; i++) await t.frames(0.1);
    const cp = g.cp; const f = cp.fight; const to = async (ok, s = 20) => { for (let i = 0; i < s * 30 && !ok(); i++) { await t.frames(1 / 30); u.hp = 1000; } return ok(); };
    await to(() => !f.starting && !f.hidden); f.hits = u.final.hits = f.till - 1; g._cpWizardHit(); out.shift = !!cp.shift && f.hits === 20;
    const n = t.played.length; g._cpFire(); out.click = t.played[n] && t.played[n][0]; out.shotKept = cp.shots;
    // Held as the world changes: it waits.
    g.input('pause'); out.paused = g.isPaused; const b0 = cp.shift.t; await t.frames(3); out.held = !!cp.shift && cp.shift.t === b0; g.input('pause');
    await to(() => f.twin && f.cast && f.cast.t < 1.5); out.both = !!(f.twin.chant && f.twin.chant.busy); const ch = f.twin.chant;
    out.rate = ch.sources.length && ch.sources.every((q) => Math.abs(q.playbackRate.value - 0.82) < 1e-3);
    g.input('pause'); await t.sleep(400); await t.frames(1); out.quiet = !f.cast && (!ch.busy || ch.fadingOut) && !(cp.incant && cp.incant.voice && cp.incant.voice.busy && !cp.incant.voice.fadingOut);
    const hp = u.hp; g.input('pause'); await t.frames(1.5); out.noBolt = u.hp === hp;
    t.said = []; g._cpReport(); out.report = t.said.join(' '); out.status = (await import('./js/modes/ultimate.js')).default.status(g);
    await to(() => f.twin && f.cast && f.cast.t < 2); const old = a.ctx; await a.recover?.(true); await t.sleep(500); await t.frames(0.5); out.engine = a.ctx !== old; out.after = !!(f.twin && f.twin.aura && f.twin.aura.busy);
    g._cpTwinHit(); out.sealed = f.sealed; await t.frames(0.2); u.hp = 1; g.playerPos = f.cast ? [...f.cast.target] : g.playerPos; for (let i = 0; i < 300 && g.state === 'wizard'; i++) await t.frames(1 / 30);
    out.over = g.state; await t.sleep(500); out.live = [...a.live].filter((v) => v.loop && !v.fadingOut && !v.stopped).map((v) => v.name); out.end = t.said.filter((x) => /wizard has won/.test(x)).join('');
    // A fresh World Survival run, and the Wizard battle, are as they were.
    g.state = 'menu'; t.menu(); g.startWizard(); await t.frames(1); out.wz = [g.cp.fight.every, g.cp.fight.rise, g.cp.fight.twins, a.room, !!g.cp.place];
    return out;
  });
  console.log(JSON.stringify(r));
  check(r.shift && r.click === 'empty_click', 'between the stages the laser only clicks');
  check(r.paused && r.held && r.both && r.rate && r.quiet && r.noBolt, 'paused, the change waits, both chants fall silent and no bolt comes');
  check(/Stage 2\. \d+ hits to go\./.test(r.report) && /Stage 2 of 3/.test(r.status), `the report says the stage (${r.report})`);
  check(r.sealed && r.over === 'game_over' && !r.live.length && /20 of 60 hits/.test(r.end), `an end in the second stage: nothing goes on sounding (${r.end})`);
  check(r.wz.join() === '5,3,false,battle,false', `the Wizard battle itself is unchanged (${r.wz})`);
  check(!errors.length, `no errors (${errors.slice(0, 3).join(' | ')})`);
} catch (e) { console.log('FAIL ' + (e && e.stack || e)); failures += 1; } finally { await browser.close(); }
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
