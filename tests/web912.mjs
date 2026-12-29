// Call of Fate, and every decoys event: what a rung real bell does. (28 December 2026, Russell: "remove the bell laughing ...
// you just hear the chord and then the bell appears somewhere else like before".) From 9.1.2 to 11.3.0 this file tested the bell
// that flew, laughing, and landed with a thump. Now: the chord, no laugh and no thump; the bell is at its new place at once, silent
// for the ring pause, then rings with another note, the false ones with it; and the last ring opens the way out that moment.
//   node --import ./tests/github-stub.mjs tests/web912.mjs http://localhost:8771 [Call of Fate's file]
// Without the file, an event with Call of Fate's settings is played.

import { chromium } from 'playwright';
import fs from 'fs';

const base = process.argv[2] || 'http://localhost:8765';
const cof = process.argv[3] || null;
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 180000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
check(true, 'game started');

// Start an event: the defaults with changes by path, or a whole event's data (as tests/web910.mjs).
async function start(mission, changes = {}, data = null) {
  return page.evaluate(async ({ mission, changes, data }) => {
    const { DEFAULTS, checkEvent } = await import('./js/modes/events/schema.js');
    const G = window.__el.game;
    let d = data;
    if (!d) {
      d = structuredClone(DEFAULTS);
      Object.assign(d, { id: 'test-event', name: 'Test', mission, start: '2026-01-01T00:00:00Z', end: '2027-01-01T00:00:00Z' });
      for (const [p, v] of Object.entries(changes)) {
        const parts = p.split('.'); let o = d;
        for (const k of parts.slice(0, -1)) o = o[k];
        o[parts[parts.length - 1]] = v;
      }
    }
    delete d.signature;
    const [ev, errs] = checkEvent(d);
    if (errs.length || !ev) return { errs };
    if (G.state === 'event') G.triggerGameOver();
    G._toMenu('');
    G.state = 'events_menu';
    G._eventLoadThenStart(ev);
    for (let i = 0; i < 300 && G.state !== 'event'; i++) await new Promise((res) => setTimeout(res, 50));
    for (let i = 0; i < 100 && G.evClimbHold > 0; i++) G.frame(0.1);
    return { state: G.state, errs: [] };
  }, { mission, changes, data });
}

// Runs in the page with: G, the game; T, the test's own state (kept between calls); and helpers.
const inGame = (src) => page.evaluate((src) => {
  const G = window.__el.game;
  const T = window.__t912 || (window.__t912 = { now: 0, plays: [] });
  if (!T.spy) {
    // Every sound played from here on is noted with the game's own time (the frames run here).
    T.spy = true;
    const was = G.audio.play;
    G.audio.play = (name, opts) => { T.plays.push({ name, at: opts && opts.at ? [...opts.at] : null, t: T.now }); return was(name, opts); };
  }
  const frame = (dt = 1 / 60) => { G.frame(dt); if (!G.isPaused) T.now += dt; };
  // Stand in a thing's square, as a step onto it leaves you.
  const standOn = (x, y) => { G.playerPos = [Math.round(x / 3) * 3, Math.round(y / 3) * 3]; G.evLastStep = [0, -1]; };
  return new Function('G', 'T', 'frame', 'standOn', src)(G, T, frame, standOn);
}, src);

const CALL_OF_FATE = { room: 'cathedral', room_size: 55, time_limit_seconds: 0, 'clock.on': false, 'item.theme': 'bell', 'item.name': 'bell', 'item.plural': 'bells',
  'item.points': 5, 'item.volume': 1.2, 'item.beacon_set': ['evt_church_bell.ogg', 'evt_bell_real_1.ogg', 'evt_bell_real_3.ogg', 'evt_bell_real_6.ogg'],
  'decoys.real_first_level': 1, 'decoys.real_per_level': 0, 'decoys.real_most': 1, 'decoys.rings_per_level': 2, 'decoys.rings_random': true,
  'decoys.fakes_match_real': true, 'decoys.ring_every_seconds': 1.0, 'decoys.points_per_level': 25, 'decoys.exit_sound': 'evt_exit_light_choir.ogg',
  'decoys.exit_shimmer': true, 'decoys.dark_exit_chance': 0.4, 'decoys.dark_exit_first_level': 1, 'decoys.dark_exit_sound': 'evt_exit_dark_choir.ogg' };
let st;
if (cof && fs.existsSync(cof)) {
  const data = JSON.parse(fs.readFileSync(cof, 'utf8'));
  data.start = '2026-01-01T00:00:00Z'; data.end = '2027-01-01T00:00:00Z';
  st = await start(null, {}, data);
} else st = await start('decoys', CALL_OF_FATE);
check(st.state === 'event', `Call of Fate starts: ${JSON.stringify(st)}`);

// ------------------------------------------------------------ a ring that is not the last
let r = await inGame(`
  const bell = G.evItems[0]; const out = { fakes: G.evFakes.length };
  // The false bells are put far off, still ringing, so none is stepped on.
  G.evFakes.forEach((f, i) => { f.x = 4000 + 9 * i; f.y = 4000; });
  bell.hits = 2;
  for (let i = 0; i < 400 && !bell.channel; i++) frame();
  T.bell = bell; out.ringing = !!bell.channel;
  const old = [bell.x, bell.y]; const note = bell.note; const before = G.evCollected; const points = G.evPoints;
  standOn(bell.x, bell.y); T.plays.length = 0; frame(); T.rungAt = T.now;
  out.rang = G.evCollected - before; out.points = G.evPoints - points; out.old = old; out.pickup = G.evPickup;
  out.pickupAt = (T.plays.find((p) => p.name === G.evPickup) || {}).at; out.you = [...G.playerPos];
  out.moved = Math.hypot(bell.x - old[0], bell.y - old[1]); out.fromYou = Math.hypot(bell.x - G.playerPos[0], bell.y - G.playerPos[1]);
  out.silent = bell.channel === null; out.newNote = bell.note !== note;
  out.follow = G.evFakes.every((f) => G.evNotes[bell.note][1].includes(f.beacon));
  // Standing where it was rings nothing; and it is quiet for the ring pause, then rings.
  frame(); out.again = G.evCollected - before;
  let n = 0; for (; n < 400 && !bell.channel; n++) frame();
  out.quiet = +(T.now - T.rungAt).toFixed(3); out.ringsAgain = !!bell.channel; out.exit = !!G.evExit; out.hits = bell.hits;
  out.played = [...new Set(T.plays.map((p) => p.name))]; out.state = G.state;
  return out;
`);
const noFlight = (names) => !names.some((n) => /laugh|cackle|thump|drum_hit/.test(n));
check(r.ringing && r.rang === 1 && r.points === 5, `stepping onto the real bell rings it, for its points: ${JSON.stringify([r.rang, r.points])}`);
check(r.pickupAt && Math.abs(Math.hypot(r.pickupAt[0] - r.you[0], r.pickupAt[1] - r.you[1]) - 1.5) < 0.01, `(11.5.1) the chord sounds right by you, in front (web1150.mjs has the way you face), not where the bell was: ${r.pickup}`);
check(noFlight(r.played), `no laugh and no thump: ${JSON.stringify(r.played)}`);
check(r.moved > 3 && r.fromYou >= 10 && r.silent, `the bell is at its new place at once, silent, ${r.fromYou.toFixed(1)} units from you`);
check(r.newNote && r.fakes > 0 && r.follow, `it has another note, and all ${r.fakes} false bells take it up`);
check(r.again === 1, 'the place it left rings nothing');
check(r.ringsAgain && r.quiet >= 1.45 && r.quiet < 1.6, `it rings again ${r.quiet} s after the ring`);
check(!r.exit && r.hits === 1 && r.state === 'event', 'no way out yet: one ring is left');

// ------------------------------------------------------------ the last ring
r = await inGame(`
  const bell = T.bell; const out = {}; const before = G.evCollected;
  standOn(bell.x, bell.y); T.plays.length = 0; frame();
  out.rang = G.evCollected - before; out.items = G.evItems.length; out.exit = !!G.evExit; out.exitRinging = !!(G.evExit && G.evExit.channel);
  out.gap = G.evExit ? Math.hypot(G.evExit.x - G.playerPos[0], G.evExit.y - G.playerPos[1]) : 0;
  for (let i = 0; i < 180; i++) frame();
  out.played = [...new Set(T.plays.map((p) => p.name))]; out.state = G.state; out.level = G.evLevel;
  return out;
`);
check(r.rang === 1 && r.items === 0 && r.exit && r.exitRinging, 'the last ring: the bell is gone and the way out opens that moment');
check(noFlight(r.played), `no laugh and no thump: ${JSON.stringify(r.played)}`);
check(r.gap >= 15 - 1e-6 && r.state === 'event', `the way out is in a place of its own, ${r.gap.toFixed(1)} units from you`);
const level = r.level;
r = await inGame(`
  G.evDarkExit = G.evDarkExit ? (G.evDarkExit.channel && G.evDarkExit.channel.stop(), null) : null;
  standOn(G.evExit.x, G.evExit.y); frame();
  return { level: G.evLevel, bells: G.evItems.length, fakes: G.evFakes.length, state: G.state, exit: !!G.evExit };
`);
check(r.level === level + 1 && r.bells === 1 && r.fakes === 3 && !r.exit && r.state === 'event', `walking out starts the next level: ${JSON.stringify(r)}`);

// ------------------------------------------------------------ several real ones (Real and False's own settings): the way out waits for the last
await start('decoys');
r = await inGame(`
  const out = { real: G.evItems.length, opened: [] };
  G.evFakes.forEach((f, i) => { f.x = 4000 + 9 * i; f.y = 4000; });
  T.plays.length = 0;
  while (G.evItems.length && out.opened.length < 9) { const b = G.evItems[0]; standOn(b.x, b.y); frame(); out.opened.push(!!G.evExit); }
  out.played = [...new Set(T.plays.map((p) => p.name))]; out.state = G.state;
  return out;
`);
check(r.real === 3 && r.opened.join() === 'false,false,true' && r.state === 'event', `three real ones: the way out opens with the last, not before: ${r.opened}`);
check(noFlight(r.played), 'no laugh and no thump there either');

// ------------------------------------------------------------ the words
const words = await page.evaluate(async () => {
  const { eventHelp } = await import('./js/modes/events/help.js'); const { DAILY_MISSION_HELP } = await import('./js/daily.js');
  return [eventHelp().find((h) => h.title === 'Events Real and False').desc, DAILY_MISSION_HELP.decoys];
});
check(words.every((w) => w && !/laugh|thump|flies|in the air/.test(w)), 'neither Help nor the Daily Challenge speaks of the bell flying');
check(errors.length === 0, `no page errors: ${errors.join('; ')}`);
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
