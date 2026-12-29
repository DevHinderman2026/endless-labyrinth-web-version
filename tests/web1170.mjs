// Web 11.7.0 (Russell, 29 December 2026): in a Real and False event no false one strikes with the real one, and none is closer to it than
// four steps: a standing rule, with no setting.
//   node --import ./tests/github-stub.mjs tests/web1170.mjs http://localhost:8765
import { chromium } from 'playwright';
const base = process.argv[2] || 'http://localhost:8765';
let failures = 0; const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1'); await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 300000 });
await page.keyboard.press('ArrowUp'); await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
const r = await page.evaluate(async () => {
  const S = await import('./js/modes/events/schema.js'); const D = await import('./js/daily.js'); const G = window.__el.game; const real = G.frame.bind(G); G.frame = () => {}; const sleep = (ms) => new Promise((x) => setTimeout(x, ms)); const out = {};
  const make = (ch) => { const d = structuredClone(S.DEFAULTS); Object.assign(d, { id: 'test-event', name: 'Test', mission: 'decoys', start: '2026-01-01T00:00:00Z', end: '2027-01-01T00:00:00Z', room: 'cathedral', room_size: 55, time_limit_seconds: 0 }); for (const [k, v] of Object.entries(ch)) d.decoys[k] = v; d.item.min_distance = 10; d.item.beacon_set = ['evt_church_bell.ogg', 'evt_bell_real_1.ogg', 'evt_bell_real_3.ogg', 'evt_bell_real_6.ogg']; return S.checkEvent(d); };
  const FATE = { real_first_level: 1, real_per_level: 0, real_most: 1, rings_per_level: 2, rings_random: true, fakes_match_real: true, ring_every_seconds: 1.0 };
  const begin = async (ev) => { if (G.state === 'event') G.triggerGameOver(); G._toMenu(''); G.state = 'events_menu'; G._eventLoadThenStart(ev); for (let i = 0; i < 300 && G.state !== 'event'; i++) await sleep(50); for (let i = 0; i < 100 && G.evClimbHold > 0; i++) real(0.1); };
  const run = async (ev, levels, rings) => {
    await begin(ev); const o = { strike: 9, apart: 999, n: 0, first: 0, late: 0, quiet: [9, 0], missing: 0 };
    // Every bell's true start, by the clock of the frames.
    let now = 0; const play = G._decoySound; G._decoySound = function (th, g) { const had = th.channel; const d = play.call(this, th, g); if (!had && th.channel) th.t0 = now; return d; };
    for (const lv of levels) for (let k = 0; k < rings; k++) {
      if (k % 6 === 0) { G.evLevel = lv; G.evRingsLevel = 0; G.playerPos = [0, 0]; G.evExit = null; G.evDarkExit = null; G._decoyLevel(); for (const it of G.evItems) it.hits = 99; }
      else { const it = G.evItems[k % G.evItems.length]; G.playerPos = [Math.round(it.x / 3) * 3, Math.round(it.y / 3) * 3]; G.evLastStep = [0, -1]; const c = it.channel; now += 1 / 60; real(1 / 60); if (G.state !== 'event') { o.late += 1; await begin(ev); continue; } o.rung = c !== it.channel; it.t1 = now; }
      const at = [...G.playerPos]; G.playerPos = [4000, 4000];      // away, so nothing is stepped on as they all begin
      for (let i = 0; i < 60 * 5; i++) { now += 1 / 60; real(1 / 60); G.playerPos = [4000, 4000]; if (i % 60 === 0) await sleep(0); if ([...G.evItems, ...G.evFakes].every((t) => t.channel)) break; }
      G.playerPos = at;
      for (const it of G.evItems) for (const f of G.evFakes) {
        if (!it.channel || !f.channel) { o.missing += 1; continue; }
        o.apart = Math.min(o.apart, Math.hypot(it.x - f.x, it.y - f.y)); const long = G.evBellLong[it.beacon];
        if (Math.abs(G.evBellLong[f.beacon] - long) < 0.02) { const d = ((f.t0 - it.t0) % long + long) % long; o.strike = Math.min(o.strike, d, long - d); o.n += 1; }
      }
    }
    G._decoySound = play; return o;
  };
  const [fate, e1] = make(FATE); out.errs = e1; out.fate = await run(fate, [1, 5, 14], 24);
  const day = (() => { for (let i = 0; i < 900; i++) { const c = D.challengeFor(D.shiftDay('2027-01-01', i)); if (c.mission === 'decoys') return c; } return null; })(); out.daily = /four steps/.test(day.missionHelp); day.ev._start = 0; out.dayRun = await run(day.ev, [2], 8);
  out.setting = !('fake_from_real' in S.DEFAULTS.decoys);
  const H = await import('./js/modes/events/help.js'); out.help = /never '?.*closer to it than four steps/.test((H.eventHelp ? H.eventHelp() : []).find((h) => h.title === 'Events Real and False').desc);
  return out;
});
check(!r.errs.length && r.fate.n > 200 && r.fate.missing === 0 && r.fate.strike >= 0.2, `Call of Fate, levels 1, 5 and 14: no false bell strikes with the real one (${r.fate.strike.toFixed(3)} s apart at the least, ${r.fate.n} pairs; ${JSON.stringify(r.fate)})`);
check(r.fate.apart >= 12, `and none is closer to it than four steps (${(r.fate.apart / 3).toFixed(1)} at the least)`);
check(r.daily && r.dayRun.apart >= 6, `the Daily Challenge's Real and False too (${r.daily}; ${JSON.stringify(r.dayRun)})`);
check(r.setting, 'there is no setting for it in an event');
check(r.help, 'the Help says so');
check(!errors.length, 'no errors: ' + errors.slice(0, 2).join(' | '));
await browser.close(); console.log(failures ? failures + ' FAILED' : 'ALL PASSED'); process.exit(failures ? 1 : 0);
