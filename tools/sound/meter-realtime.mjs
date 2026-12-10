// A sound meter for static reports (web 9.0.8; not part of the test suite). Ultimate Mode is played in real
// time by the game's own loop, with inputs spread out as a person's would be (a step, a turn or a shot every
// quarter second, and every 25 seconds a set-down beside a new area's things), while the sum of the game's
// sounds at the limiter's input is read every 50 ms: its peak, how often it goes over full scale, and how
// often and how hard the limiter is holding it down (8.2.0's yardstick: Battle Mode measured the limiter at
// work 40 to 85 percent of the time before its trim). Printed by the run's minute and by where you were.
//   node --import ./tests/github-stub.mjs tools/sound/meter-realtime.mjs http://localhost:8765 [minutes]
//   MODE=chaos plays Chaos's worlds; TRIM=1 forces the quieter mix throughout; START=480 begins at minute 8.
// (A bot that plays several seconds of game at once and then waits makes every sound of those seconds
// start together and reads far too loud: measure in real time.)
import { chromium } from 'playwright';
const base = process.argv[2] || 'http://localhost:8765';
const minutes = Number(process.argv[3] || 15);
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript((o) => { window.__trim = o.trim; window.__start = o.start; }, { trim: !!process.env.TRIM, start: Number(process.env.START || 0) });
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => localStorage.clear()); await page.reload();
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 120000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
await page.evaluate(async (mode) => {
  const g = window.__el.game; const a = window.__el.audio;
  g.scores.settings.turnTold = true;
  const AREAS = (await import('./js/modes/ultimate/areas.js')).AREAS;
  const NEW = (await import('./js/modes/ultimate/kinds.js')).NEW_KINDS;
  const M = window.__meter = { bins: {} };
  setInterval(() => {
    try {
      if (!M.an || M.ctx !== a.ctx) { M.ctx = a.ctx; M.an = a.ctx.createAnalyser(); M.an.fftSize = 2048; a.out.connect(M.an); M.buf = new Float32Array(2048); }
      const u = g.ut;
      if (!u || g.state !== 'ultimate' || g.isPaused) return;
      M.an.getFloatTimeDomainData(M.buf);
      let pk = 0; let ss = 0; for (const x of M.buf) { const v = Math.abs(x); if (v > pk) pk = v; ss += x * x; }
      const red = a.limiter ? a.limiter.reduction : 0;
      const place = u.sub ? 'sub:' + (u.sub.place || '?') : u.place !== 'world' ? 'place:' + u.place : 'area:' + (u.area ? u.area.kind : '?');
      for (const key of [(u.chaos ? 'c' : 'm') + String(Math.floor((u.chaos ? (M.t0 = M.t0 || performance.now(), (performance.now() - M.t0) / 1000) : u.elapsed) / 60)).padStart(2, '0'), place]) {
        const b = M.bins[key] || (M.bins[key] = { n: 0, over: 0, limiting: 0, hard: 0, peak: 0, rms: 0, red: 0, live: 0, running: 0 });
        b.n += 1; if (pk > 1) b.over += 1; if (red < -1) b.limiting += 1; if (red < -6) b.hard += 1;
        b.peak = Math.max(b.peak, pk); b.rms += Math.sqrt(ss / M.buf.length); b.red = Math.min(b.red, red);
        b.live += a.live.size; b.running += [...a.live].filter((v) => v.loop && !v.paused).length;
      }
    } catch (e) { /* not ready */ }
  }, 50);
  // A player: every 250 ms one thing, as a person might: walk, turn, shoot, drive.
  let tick = 0;
  setInterval(() => {
    const u = g.ut;
    if (!u || g.state !== 'ultimate' || g.isPaused) return;
    tick += 1;
    if (u.chaos) { g.timeLeft = Math.max(g.timeLeft || 0, 600); }
    u.hp = Math.max(u.hp, 60); u.ammo = Math.max(u.ammo, 10);
    if (u.sub && u.sub.drive) { g.input(Math.random() < 0.9 ? 'accel_on' : 'accel_off'); if (Math.random() < 0.15) g.input(Math.random() < 0.5 ? 'left' : 'right'); if (Math.random() < 0.1) g.input('space'); return; }
    // Every 25 seconds or so: off to a new area's things (a drive, a cave, a museum ...).
    if (u.place === 'world' && !u.sub && tick % 100 === 0) {
      const as = u.world.areas.filter((x) => NEW.includes(x.kind));
      const ar = as[Math.floor(Math.random() * as.length)];
      if (ar) {
        const things = AREAS[ar.kind].nearby ? AREAS[ar.kind].nearby(g, ar) : [];
        const t = things[Math.floor(Math.random() * things.length)];
        const cells = ar.floorCells; let spot = cells[Math.floor(Math.random() * cells.length)].map((c) => c * 3);
        if (t) { const c = [Math.round(t.pos[0] / 3), Math.round(t.pos[1] / 3)]; const near = cells.filter((f) => Math.abs(f[0] - c[0]) + Math.abs(f[1] - c[1]) === 1); if (near.length) spot = near[0].map((x) => x * 3); }
        g.playerPos = [...spot]; u.area = ar; g._utRefreshRooms(); g._utListenerMix();
        if (t) g._utFace(Math.atan2(t.pos[0] - spot[0], -(t.pos[1] - spot[1])), true);
      }
    }
    const r = Math.random();
    if (r < 0.45) g.input('up');
    else if (r < 0.6) g.input(Math.random() < 0.5 ? 'left' : 'right');
    else if (r < 0.75) g.input('space');
    else if (r < 0.78) g.input('down');
  }, 250);
  if (window.__trim) { const set = a.setLoud.bind(a); a.setLoud = (loud) => set(loud || (g.state === 'ultimate')); }
  if (mode === 'chaos') { g._chaosPickNext = () => 'ultimate'; g.menuIndex = g._menuGoto('chaos'); }
  else g.menuIndex = g._menuGoto('ultimate');
  g.input('enter');
  if (window.__start && g.ut) { g.ut.elapsed = window.__start; }
}, process.env.MODE || 'ultimate');
const t0 = Date.now();
while (Date.now() - t0 < minutes * 60000) {
  await page.waitForTimeout(20000);
  const st = await page.evaluate(() => { const g = window.__el.game; return [g.state, g.ut ? Math.round(g.ut.elapsed) : null, g.ut && g.ut.final ? 'final' : '']; });
  if (st[0] !== 'ultimate' && !/chaos/.test(st[0])) { console.log('state', st); break; }
}
const bins = await page.evaluate(() => window.__meter.bins);
console.log('METER bin: samples, peak, mean rms, % over full scale, % limiter >1 dB, % limiter >6 dB, deepest dB, mean live sounds, mean running loops');
for (const k of Object.keys(bins).sort()) { const b = bins[k]; console.log(`METER ${k.padEnd(14)} ${String(b.n).padStart(5)} ${b.peak.toFixed(2)} ${(b.rms / b.n).toFixed(3)} ${(100 * b.over / b.n).toFixed(1)}% ${(100 * b.limiting / b.n).toFixed(1)}% ${(100 * b.hard / b.n).toFixed(1)}% ${b.red.toFixed(1)} ${(b.live / b.n).toFixed(1)} ${(b.running / b.n).toFixed(1)}`); }
console.log('errors', errors.slice(0, 3));
await browser.close();
