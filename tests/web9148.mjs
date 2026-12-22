// Web 9.1.48 (22 December 2026): what the review of the whole game found, each fault as a player meets it. Run: serve the site
// folder, then
//   node --import ./tests/github-stub.mjs tests/web9148.mjs http://localhost:8790

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8790';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

// ------------------------------------------------------------------ without a browser
{
  const { checkMessage } = await import('../chat-worker/src/filter.js');
  const ok = ['the lightning pistol', 'a great episode', 'my therapist plays it', 'the saltwater pool', 'I am from Nigeria', 'I play since 2026-12-22', 'version 9.1.47 2026'];
  check(ok.every((t) => checkMessage(t).ok), 'the chat takes innocent words, dates and versions: ' + (ok.filter((t) => !checkMessage(t).ok).join(', ') || 'all'));
  const no = ['shit', 'sh1t', 'pistol piss', '555-123-4567', '555.123.4567', '55.12.34.56.78', '330 555 1234'];
  check(no.every((t) => !checkMessage(t).ok), 'and still refuses swearing and phone numbers: ' + (no.filter((t) => checkMessage(t).ok).join(', ') || 'all'));

  globalThis.window = { localStorage: { getItem() { return null; }, setItem() {} }, addEventListener() {} };
  const D = await import('../js/daily.js'); const B = await import('../js/backup.js'); const S = await import('../js/storage.js');
  const marks = Object.fromEntries(Object.keys(D.DAY_RESETS).map((k) => [k, 9e15]));
  const run = (n) => { const days = {}; let d = '2027-01-01'; for (let i = 0; i < n; i++) { days[d] = { tries: 1, medal: 1 }; d = D.shiftDay(d, 1); } return [{ daily: { days, marks } }, d]; };
  const [s30, next] = run(30); const [s30b] = run(30);
  check(D.triesAllowed(s30, next) === 4 && D.triesAllowed(s30b, D.shiftDay(next, 1)) === 3, 'a broken streak of thirty days gives no extra try, not even for one day more');
  const days = (m, t) => Object.fromEntries(['18', '19', '20'].map((x) => ['2026-12-' + x, { tries: t, medal: m }]));
  const file = await B.readBackup(await B.makeBackup({ game: { format: 2, scores: {}, settings: { daily: { days: days(3, 1) } }, resetAt: S.SCORES_RESET_AT, boardResets: { ...S.BOARD_RESETS }, stats: S.emptyStats() }, events: null }));
  const mine = { game: { format: 2, scores: {}, settings: { speechRate: 3, daily: { days: { '2026-12-20': { tries: 3, medal: 1 }, '2026-12-21': { tries: 2, medal: 2 } } } }, resetAt: S.SCORES_RESET_AT, boardResets: { ...S.BOARD_RESETS }, stats: S.emptyStats() }, events: null };
  const got = B.combine(mine, file).game.settings;
  check(got.speechRate === 3 && JSON.stringify(got.daily.days) === JSON.stringify({ '2026-12-18': { tries: 1, medal: 3 }, '2026-12-19': { tries: 1, medal: 3 }, '2026-12-20': { tries: 3, medal: 3 }, '2026-12-21': { tries: 2, medal: 2 } }),
    'Combine keeps the best medal and the most tries of every Daily Challenge: ' + JSON.stringify(got.daily.days));
  let first = null; for (let d = '2026-12-22'; !first; d = D.shiftDay(d, 1)) { const c = D.challengeFor(d); if (c.key === 'chaos') first = c; }
  check(first.silver === first.n * 65, `a Chaos day gives 65 seconds a level for silver: ${first.n} levels, ${first.silver} seconds`);
}

// ------------------------------------------------------------------ in the game
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/api\.github|ERR_|CORS|Failed to load/.test(m.text())) errors.push(m.text().slice(0, 300)); });
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => { window.__elNoChests = true; });
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 120000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
await page.evaluate(() => {
  const g = window.__el.game; const t = window.__t = { said: [] };
  const speak = g.tts.speak.bind(g.tts); g.tts.speak = (x, o) => { if (x) t.said.push(x); return speak(x, o); };
  t.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  t.until = async (s, f) => { const t0 = performance.now(); while (performance.now() - t0 < s * 1000) { if (f()) return true; await t.sleep(20); } return !!f(); };
  t.menu = () => { if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); } };
  t.chaos = async (kind) => { t.menu(); g.startChaos(); await t.sleep(50); g.chaosPreview = null; g._chaosClearEverything(); g.chaosNext = kind; g._setupChaosLevel(); g.timeLeft = 500; g.towerHp = 100; g.frame(1 / 30); };
  t.loops = () => [...window.__el.audio.live].filter((v) => v.loop && !v.stopped && !v.fadingOut).map((v) => v.name);
});

// The museum in Chaos: a pool's warning during the cry after a fall.
const mu = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t;
  await t.chaos('museum'); while (!g.mu || !g.mu.lines) await t.sleep(50);
  const m = g.mu; const sp = m.speaker; m.creatures = []; for (const x of m.memories) { x.fiery = false; x.inCase = false; }
  const id = () => (sp.line && sp.line.id) || '';
  await t.until(8, () => sp.line); await t.until(40, () => !g._muStoryTalking());
  g._muTake(sp.target); await t.until(8, () => /memory/.test(id()) && sp.voice); await t.sleep(800);
  g._muPullOut(m.pools[0]); await t.until(4, () => /fell/.test(id())); await t.sleep(200);
  g._muSayNow(g._muLine('pool') || { id: 'x.pool.1', text: 'Careful, a pool.' });
  const kept = /fell/.test(id()); t.said.length = 0;
  const went = await t.until(45, () => !m.storyHold);
  return { kept, went, health: t.said.some((x) => /Pulled out of the pool/.test(x)), next: !!sp.target };
});
check(mu.kept && mu.went && mu.health && mu.next, 'a pool\'s warning during the cry of a fall no longer loses the story, the next memory and the door: ' + JSON.stringify(mu));

// A road's credit after a crash; a credit under water; the pistol as the wizard falls.
const ch = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = {};
  await t.chaos('drive'); g.chaosRoadCredit = 15; g.driveNextCredit = g.driveDist; g._driveScheduleCredit();
  g.driveThings.find((x) => x.kind === 'credit').dist = g.driveDist + 20; g._driveCrash();
  out.road = Number.isFinite(g.driveNextCredit) && g.driveNextCredit > g.driveDist && g.chaosRoadCredit === 15;
  await t.chaos('park'); g.pk.attractions[0].kind = 'dive'; g._chaosCreditGone(); g.playerPos = [0, 0]; g._chaosCreditLay(true); g.chaosCredit.x = 6; g.chaosCredit.y = 0; g.frame(1 / 30);
  const beacon = () => t.loops().some((n) => /^credit_beacon/.test(n));
  out.deck = beacon(); g._pkEnter(g.pk.attractions[0]); for (let i = 0; i < 30; i++) { g.frame(1 / 30); await t.sleep(10); } out.under = beacon() || !g.chaosCredit;
  await t.chaos('wizard'); g.cp.fight.starting = false; g.cp.speaker = null; g.cp.fight.hits = g.cp.fight.need - 1; g._cpWizardHit(); const n = g.ammo; for (let i = 0; i < 3; i++) g.input('space'); out.shots = [n, g.ammo];
  return out;
});
check(ch.road, 'a Chaos road\'s credit cleared by a crash comes again further on');
check(ch.deck && !ch.under, 'a credit\'s beacon is silent under the diving pool, as everything else is: ' + JSON.stringify([ch.deck, ch.under]));
check(ch.shots[0] === ch.shots[1], 'no shot is used as the wizard falls: ' + ch.shots.join(' to '));

// Pauses: a ride's attack, the chant with the Help and the quit question, Bella's line, the elevator below the Edge.
const pa = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const out = { rides: {}, chant: {} };
  const fight = () => { t.menu(); g.startWizard(); g.frame(1 / 30); const cp = g.cp; cp.fight.starting = false; cp.speaker = null; cp.rides = []; return cp; };
  for (const kind of ['slide', 'coaster', 'wave']) {
    const cp = fight(); const f = cp.fight; const ro = g._cpWake(kind, 0, true); f.ride = ro;
    for (let i = 0; i < 30 * 40; i++) { f.cast = null; f.castIn = 99; f.distractIn = 99; cp.speaker = null; g.frame(1 / 30); if (i % 10 === 0) await t.sleep(1); if ((ro.wave && ro.wave.t > 0.05) || (kind === 'slide' && ro.phase === 'windup') || ro.phase === 'charge') break; }
    const v = ro.wave ? ro.wave.voice : ro.rush.voice; g.input('pause'); const held = v.paused; await t.sleep(2500); g.input('pause'); out.rides[kind] = held && v.busy && !v.paused;
  }
  for (const how of ['help', 'back']) {
    const cp = fight(); const f = cp.fight; f.distractIn = 999; f.castIn = 0;
    for (let i = 0; i < 90 && !(f.cast && f.cast.t < 0.7); i++) { cp.speaker = null; f.nearSaid = true; g.frame(1 / 30); if (i % 10 === 0) await t.sleep(1); }
    const lives = cp.lives; const had = !!f.cast; g.input(how); await t.sleep(200); const quiet = !(cp.incant && cp.incant.voice && !cp.incant.voice.paused); g.input('back'); for (let i = 0; i < 45; i++) g.frame(1 / 30);
    out.chant[how] = had && quiet && cp.lives === lives && g.state === 'wizard';
  }
  t.menu(); g.startStory(1); await t.until(10, () => g.sm.say.voice && g.sm.say.voice.busy); await t.sleep(500);
  const v = g.sm.say.voice; g.input('pause'); const held = v.paused; await t.sleep(300); g.input('pause'); out.bella = [held, v.busy && !v.paused];
  g.input('help'); const inHelp = v.paused; g.input('back'); out.bellaHelp = [inHelp, v.busy && !v.paused, g.state];
  // The Edge in Chaos: the way you face, down and up again, and the ride held by the quit question.
  await t.chaos('edge'); g.ed.along = 1; g._face(Math.PI / 2, true); g._edFall([5, 0]); g.ed.falling.t = 0.2; await t.until(4, () => g.state === 'abyss'); await t.sleep(100); out.below = g.tn.face;
  const ab = g.ab; g._abOpenLift(); await t.sleep(300); g._abRideUp(); const ride = ab.lift.ride; await t.until(6, () => ride.t > 0.5);
  g.input('back'); out.rideHeld = ride.voice.paused; await t.sleep(300); g.input('no'); out.rideOn = ride.voice.busy && !ride.voice.paused;
  ride.t = ride.len; await t.until(4, () => g.state === 'edge'); await t.sleep(100); out.top = g.tn.face;
  return out;
});
check(Object.values(pa.rides).every(Boolean), 'a ride\'s attack is held by a pause and heard to its end after it: ' + JSON.stringify(pa.rides));
check(pa.chant.help && pa.chant.back, 'Help and the quit question cancel the wizard\'s spell, as a pause does: ' + JSON.stringify(pa.chant));
check(pa.bella.every(Boolean) && pa.bellaHelp[0] && pa.bellaHelp[1] && pa.bellaHelp[2] === 'story', 'Bella\'s line waits for a pause and for the Help, and carries on: ' + JSON.stringify([pa.bella, pa.bellaHelp]));
check(Math.abs(pa.below - Math.PI / 2) < 0.01 && Math.abs(pa.top - Math.PI / 2) < 0.01, `a fall from the Edge in Chaos keeps the way you face, and the elevator lets you out along the crossing: ${pa.below}, ${pa.top}`);
check(pa.rideHeld && pa.rideOn, 'the elevator\'s recording waits with the quit question');

// World Survival: a held arrow on a road, a throttle after a bomb, and a new sound engine in the middle of a line.
await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; t.menu(); g.utKinds = ['event', 'road']; g.startUltimate(); g.frame(1 / 30);
  const A = (await import('./js/modes/ultimate/areas.js')).AREAS; const u = g.ut; const a = u.world.areas.find((x) => x.kind === 'road'); const was = u.area; g.playerPos = [...a.x.car.pos]; u.area = a; g._uaCrossed(was, a); g._utListenerMix(); g._utRefreshRooms();
  A.road.stepped(g, a); u.sub.started = true; u.sub.speed = 30; u.sub.throttle = true; u.sub.things = []; u.sub.spawnAt = 1e9; u.sub.len = 1e9; g.frame(1 / 30);
});
const lane = () => page.evaluate(() => window.__el.game.ut.sub.lane);
{ const a = await lane(); await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(600); const b = await lane(); await page.keyboard.up('ArrowLeft'); check(a === 1 && b === 0, `an arrow held on a World Survival road changes the lane at once: ${a} to ${b}`); }
await page.evaluate(async () => {
  const g = window.__el.game; const a = window.__el.audio; const t = window.__t; t.menu(); g.utKinds = ['event', 'museum']; g.startUltimate();
  const u = g.ut; const m = u.world.areas.find((x) => x.kind === 'museum'); const was = u.area; g.playerPos = [(m.x0 + 3) * 3, (m.y0 + 16) * 3]; u.area = m; g._uaCrossed(was, m); g._utRefreshRooms(); g._utListenerMix(); m.x.pools = []; m.x.creatures = [];
  for (let i = 0; i < 200 && !(m.x.sp.voice && m.x.sp.voice.dry); i++) await t.sleep(50);
  g.soundStale = false; a.madeAt = performance.now() - 130000; window.__c = { frames: 0, ended: 0, ctx: a.ctx, v: m.x.sp.voice };
  const f = g.frame; g.frame = function (dt) { window.__c.frames += 1; f.call(this, dt); window.__c.ended += 1; };
});
await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
const en = await page.evaluate(() => { const c = window.__c; return { made: window.__el.audio.ctx !== c.ctx, speaking: c.v.busy, frames: c.frames, ended: c.ended }; });
check(en.made && en.speaking && en.frames > 20 && en.frames - en.ended <= 1, 'a new sound engine in the middle of a line stops no frame: ' + JSON.stringify(en));

check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
