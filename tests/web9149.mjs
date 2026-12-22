// Web 9.1.49 (Russell, 22 December 2026): every Stepping Stones crossing can be made, whatever floor and things the event has.
// Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/web9149.mjs http://localhost:8790
// A player who never errs makes three crossings in each of 60 runs, with each kind of event.

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8790';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 120000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');

const r = await page.evaluate(async () => {
  const S = await import('./js/modes/events/schema.js'); const g = window.__el.game; const a = window.__el.audio;
  // (Sound is not what is tested: a stand-in for each voice, so that hundreds of crossings take seconds.)
  a.play = (name, o = {}) => ({ name, loop: !!o.loops, busy: false, stop() {}, fadeout() {}, pause() {}, resume() {}, setVolume() {} });
  const STEP = 3; const kinds = {
    plain: {}, ice: { floor: { main: 'ice' } }, 'ice in patches': { floor: { main: 'stone', patch: 'ice', patch_share: 0.4 } },
    teleports: { teleports: { pairs: 3 } }, traps: { traps: { count: 6, cost: 'life' } },
    everything: { floor: { main: 'ice' }, teleports: { pairs: 3 }, traps: { count: 6, cost: 'life' }, room_size: 24 },
  };
  const out = {};
  for (const [name, more] of Object.entries(kinds)) {
    const o = out[name] = { runs: 0, crossed: 0, lives: 0, onPath: 0, wrong: '' };
    for (let k = 0; k < 60; k++) {
      const raw = { id: 't', name: 'T', start: '2026-12-01T00:00:00Z', end: '2027-01-10T00:00:00Z', format: 4, mission: 'stones', clock: { on: false }, stones: { at_a_time: 3, first_length: 5, longer_each: 1, longest: 8, replays: 1 }, ...JSON.parse(JSON.stringify(more)) };
      const [ev, bad] = S.checkEvent(raw);
      if (bad.length) { o.wrong = JSON.stringify(bad); break; }
      if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); }
      g.state = 'events_menu'; g.startEvent(ev);
      o.runs += 1; const lives = g.xLives; let guard = 0;
      while (g.state === 'event' && g.xDone < 3 && guard++ < 60) {
        for (let i = 0; i < 400 && g.evElapsed < g.x.until; i++) g.frame(1 / 30);
        g.bMudUntil = 0; g.evClimbHold = 0;
        const path = g.x.path; const on = new Set(path.map((p) => p.join())); if ([...g.bTraps, ...g.bPorts].some((t) => on.has([Math.round(t.x / STEP), Math.round(t.y / STEP)].join()))) o.onPath += 1;
        const at = [Math.round(g.playerPos[0] / STEP), Math.round(g.playerPos[1] / STEP)]; const to = path[g.x.at]; const d = [to[0] - at[0], to[1] - at[1]];
        if (Math.abs(d[0]) + Math.abs(d[1]) !== 1) break;
        g._turnStop(); g._face(Math.atan2(d[0], -d[1]), true); g.input('up'); g.frame(1 / 30); g.frame(1 / 30);
      }
      if (g.xDone >= 3) o.crossed += 1; o.lives += lives - g.xLives;
    }
  }
  return out;
});
for (const [name, o] of Object.entries(r)) check(o.runs === 60 && o.crossed === 60 && o.lives === 0 && o.onPath === 0, `${name}: three crossings made without a fault in every run: ${JSON.stringify(o)}`);
check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
