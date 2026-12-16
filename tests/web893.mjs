// Web 8.9.3 (8 December 2026, the review of the chat, the leaderboards and their rewards): the game's
// own fixes, in a real browser engine. (The Chat page's are in tests/chat.mjs, the chat program's in
// tests/chat-worker.mjs, the leaderboards' in tests/leaderboard.mjs.)
// - A Daily Challenge mission's gold bonus, "an extra life", goes to the lives the mission itself counts
//   (Dodge, Defuse, Reflex, Red Light...). It went to the lives a creature's touch costs, which those
//   missions never read.
// - The lives a mission counts for itself no longer stay behind into later events of the visit, where
//   a Daily Challenge mission took them for its own (changing its bonus and its gold medal's rule).
// - With no bonus, and for every player without last week's win, nothing about a run's start changes.
//   node --import ./tests/github-stub.mjs tests/web893.mjs http://localhost:8765

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8765';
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
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 120000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
await page.evaluate(() => { window.__el.game.utOnly = ['labyrinth', 'island', 'tower', 'battle', 'event']; });   // (9.0.0: this test is of the old five kinds of area; tests/web900.mjs is of the new nine)

const out = await page.evaluate(async () => {
  const g = window.__el.game;
  const D = await import('./js/daily.js');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // The first day of each mission, from 9 December on, with no twist.
  const days = {}; let day = '2026-12-09';
  for (let i = 0; i < 9000 && Object.keys(days).length < D.DAILY_MISSIONS.length; i++, day = D.shiftDay(day, 1)) { const ch = D.challengeFor(day); if (ch.kind === 'mission' && !ch.twist && !days[ch.mission]) days[ch.mission] = ch; }
  const LIVES = ['evLives', 'xLives', 'mDodgeLives', 'mBombLives', 'mReflexLives', 'mTreasureLives'];
  const lives = () => { const o = {}; for (const k of LIVES) o[k] = Number(g[k]) || 0; o.x = g.x && typeof g.x.lives === 'number' ? g.x.lives : 0; return o; };
  // A try of the day's mission, with or without gold the day before; what it starts with.
  const begin = async (ch, gold) => {
    const prev = D.shiftDay(ch.day, -1);
    g.scores.settings.daily = { days: gold ? { [prev]: { tries: 1, medal: 3 } } : {}, marks: (g.scores.settings.daily || {}).marks };
    g.startDaily(ch);
    for (let i = 0; i < 200 && g.state === 'events_menu'; i++) await sleep(25);
    const before = { ...lives(), clock: Math.round(g.timeLeft) };
    g.frame(0.05);
    const after = { ...lives(), clock: Math.round(g.timeLeft), hasLives: !!g.daily.hasLives, bonusUsed: !!g.daily.bonusUsed, mistakes: g.daily.mistakes };
    g.frame(0.05); g.frame(0.05);
    after.mistakesLater = g.daily.mistakes;
    if (g.daily && !g.daily.over) { g._askQuit(); g.input('yes'); } else g.input('enter');
    return { before, after };
  };
  const r = { missions: Object.keys(days).length, own: {}, plain: {} };
  // Every mission, with gold the day before and without.
  for (const [m, ch] of Object.entries(days)) {
    r.plain[m] = await begin(ch, false);
    r.own[m] = await begin(ch, true);
  }
  // Left behind: a run of Dodge, then a mission where nothing can cost a life.
  await begin(days.dodge, false);
  r.afterDodge = lives();
  const quiet = Object.keys(days).find((m) => !r.plain[m].after.hasLives && days[m].finishing);
  r.quiet = quiet;
  r.quietAfter = (await begin(days[quiet], true)).after;
  r.state = g.state; r.daily = !!g.daily;
  return r;
});

check(out.missions === 61, 'all sixty-one missions have a day');
const KEYS = ['evLives', 'xLives', 'mDodgeLives', 'mBombLives', 'mReflexLives', 'mTreasureLives', 'x'];
const sum = (o) => KEYS.reduce((a, k) => a + o[k], 0);
// Without the bonus, a try starts with the lives and the clock the mission itself sets (the event's own
// settings); with it, one more life, in the lives the mission counts, or thirty seconds where nothing
// can cost one. (The two tries of a day start alike: its layout comes from the date.)
const wrong = [];
let ownCount = 0; let timeCount = 0;
// (9.1.15, Russell, 16 December 2026) On a lasting mission the bonus never adds time: a mission with a slip
// forgives the first one, and Storm Chase, Rising tide and Musical Chairs have a fourth life (both kept by
// js/daily-run.js itself, not in the mission's lives): the try starts with its own clock and lives.
const OWN_BONUS = ['lamps', 'rhythm', 'thief', 'march', 'follow', 'gallery', 'storm', 'tide', 'chairs', 'memory', 'courier'];      // (9.1.16: Memory a fourth life, Courier one more customer)
for (const m of OWN_BONUS) {
  const t = out.own[m]; if (!t) continue;
  const b = out.plain[m].after; const a = t.after;
  if (!(a.hasLives && a.bonusUsed && a.clock === b.clock && sum(a) === sum(b))) wrong.push(`${m} (9.1.15 bonus: clock ${b.clock} -> ${a.clock})`);
}
for (const [m, t] of Object.entries(out.own)) {
  if (OWN_BONUS.includes(m)) continue;
  const b = out.plain[m].after; const a = t.after;
  const which = ['xLives', 'mDodgeLives', 'mBombLives', 'mReflexLives', 'mTreasureLives'].find((k) => b[k] > 0) || (b.x > 0 ? 'x' : null);
  if (a.hasLives !== b.hasLives) wrong.push(`${m} (whether it has lives changed with the bonus)`);
  if (a.hasLives) {
    const want = which || 'evLives';
    const ok = KEYS.every((k) => a[k] === b[k] + (k === want ? 1 : 0)) && a.clock === b.clock;
    if (which) ownCount += 1;
    if (!ok) wrong.push(`${m} (${want}: ${KEYS.map((k) => b[k]).join()} -> ${KEYS.map((k) => a[k]).join()})`);
  } else {
    timeCount += 1;
    if (!(sum(a) === sum(b) && a.clock === b.clock + 30)) wrong.push(`${m} (time: ${b.clock} -> ${a.clock})`);
  }
  if (a.mistakes !== 0 || a.mistakesLater !== 0 || b.mistakes !== 0) wrong.push(`${m} (a mistake counted at the start)`);
}
check(wrong.length === 0, `gold the day before: one more life in the lives the mission itself counts, or thirty seconds where nothing can cost one${wrong.length ? ': ' + wrong.join('; ') : ''}`);
check(ownCount >= 10 && timeCount >= 10, `${ownCount} missions count lives of their own (the extra life used to miss them all), ${timeCount} have none and get the time`);
check(out.own.dodge.after.mDodgeLives === out.plain.dodge.after.mDodgeLives + 1 && out.own.dodge.after.evLives === out.plain.dodge.after.evLives, `Dodge: ${out.plain.dodge.after.mDodgeLives} lives, ${out.own.dodge.after.mDodgeLives} with the bonus`);
// Nothing stays behind.
check(out.afterDodge.mDodgeLives > 0, 'a run of Dodge ends with lives of its own still counted (before the next event begins)');
check(!out.quietAfter.hasLives && out.quietAfter.mDodgeLives === 0 && out.quietAfter.bonusUsed, `a mission after it (${out.quiet}) does not take Dodge's lives for its own: nothing can cost a life there, and its bonus is the thirty seconds`);
check(out.state === 'menu' && !out.daily, 'the game is at rest afterwards');

// ------------------------------------------------------------------ the weekly winner's reward, in every mode
// Every mode started twice over, with the same random numbers, as: nobody's win; another browser's win;
// a win of this browser's from an older week; and this browser's win last week, with each reward in turn.
// For everyone but last week's winner nothing about a run's start may differ at all (Russell: the
// balance "took forever", and must not be touched). For the winner, each reward is what it says, on
// the starting values only, once a run, and never more on a second run.
const rw = await page.evaluate(async () => {
  const g = window.__el.game;
  const lb = await import('./js/leaderboard.js');
  const D = await import('./js/daily.js');
  const last = lb.addWeeks(lb.weekOf(), -1);
  const as = (reward, mine = true, week = last) => lb._setResult(reward === null ? null : { week, week_end: lb.weekEnd(week), winner: { name: 'Brave Otter 27', tag: 'x', points: 100, seconds: 100 }, reward, players: 3, signed: '', mine });
  const stop = () => { if (g.playing || g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); } };
  const real = Math.random;
  const START = {
    standard: () => g.startGame('standard'), battle: () => g.startGame('battle'), drive: () => g.startDrive(), tower: () => g.startTower(),
    island: () => g.startIsland(), park: () => g.startPark(), findvoice: () => g.startFindVoice(), abyss: () => g.startAbyss(), edge: () => g.startEdge(),
    cursed: () => g.startCursedPark(), wizard: () => g.startWizard(), museum: () => g.startMuseum(), toymemory: () => g.startToyMemory(),
    volcanic: () => g.startVolcanic(), ultimate: () => g.startUltimate(), chaos: () => g.startChaos(),
  };
  const READ = (m) => {
    const o = { time: Math.round(g.timeLeft * 10) / 10, ammo: g.ammo };
    if (m === 'tower') Object.assign(o, { hp: g.towerHp, max: g.towerMaxHp });
    if (m === 'findvoice') o.lives = g.fv && g.fv.lives;
    if (m === 'abyss') o.lives = g.ab && g.ab.lives;
    if (m === 'cursed' || m === 'wizard') Object.assign(o, { lives: g.cp && g.cp.lives, shots: g.cp && g.cp.shots });
    if (m === 'museum') o.clock = g.mu && g.mu.clock;
    if (m === 'toymemory') o.lives = g.tm && g.tm.lives;
    if (m === 'ultimate') Object.assign(o, { hp: g.ut && g.ut.hp, uAmmo: g.ut && g.ut.ammo, items: g.ut && g.ut.items });
    if (m === 'chaos') Object.assign(o, { hp: g.towerHp, pools: JSON.stringify(g.chaosAmmo), cp: g.cpChaosShots, fv: g.chaosFvLives, ab: g.chaosAbyssLives, max: g.towerMaxHp });
    return o;
  };
  const all = () => {
    const o = {};
    for (const [m, start] of Object.entries(START)) {
      o[m] = [];
      for (let k = 0; k < 2; k++) {
        stop();
        Math.random = D.seeded(`web893|${m}`);
        try { start(); o[m].push(READ(m)); } catch (e) { o[m].push({ error: String(e) }); }
        // A second clock of the same run (Tower's next floor): nothing more is given.
        if (m === 'tower' && k === 0) { Math.random = D.seeded('web893|floor2'); o.floor2 = Math.round(g._towerStartClock() * 10) / 10; }
        Math.random = real;
      }
    }
    stop();
    return o;
  };
  const out = {};
  as(null); out.none = all();
  as('time', false); out.other = all();
  as('health', true, lb.addWeeks(last, -1)); out.old = all();
  as('time'); out.time = all();
  as('ammo'); out.ammo = all();
  as('health'); out.health = all();
  // Turned off again: as if it had never been.
  as(null); out.after = all();
  return out;
});
const J = JSON.stringify;
const N = rw.none;
const modes = Object.keys(N).filter((m) => m !== 'floor2');
check(modes.length === 16 && modes.every((m) => !N[m][0].error && !N[m][1].error), `all sixteen modes start: ${modes.filter((m) => N[m][0].error || N[m][1].error).map((m) => m + ' ' + (N[m][0].error || N[m][1].error)).join('; ') || 'yes'}`);
check(modes.every((m) => J(N[m][0]) === J(N[m][1])), 'the same random numbers give the same start, so the runs can be compared');
for (const [name, o] of [['another browser\'s win', rw.other], ['this browser\'s win of an older week', rw.old], ['once the reward is over', rw.after]]) {
  const diff = modes.filter((m) => J(o[m]) !== J(N[m]));
  check(diff.length === 0 && o.floor2 === N.floor2, `${name}: every mode starts exactly as it does with no winner at all${diff.length ? ': ' + diff.map((m) => `${m} ${J(N[m][0])} -> ${J(o[m][0])}`).join('; ') : ''}`);
}
// The winner: what each reward changes, and nothing else. Twice over: a second run gets no more.
const expect = (kind) => {
  const e = {};
  for (const m of modes) {
    const b = { ...N[m][0] };
    if (kind === 'time') {
      if (['standard', 'battle', 'drive', 'tower', 'park', 'abyss', 'edge', 'volcanic', 'chaos'].includes(m)) b.time = Math.round((b.time + 30) * 10) / 10;
      if (m === 'museum') b.clock += 30;
    }
    if (kind === 'ammo') {
      const up = (n) => Math.ceil(n * 1.5);
      if (['battle', 'drive', 'island', 'chaos'].includes(m)) b.ammo = up(b.ammo);
      if (m === 'cursed' || m === 'wizard') b.shots = up(b.shots);
      if (m === 'ultimate') b.uAmmo = up(b.uAmmo);
      if (m === 'chaos') { b.pools = J(Object.fromEntries(Object.entries(JSON.parse(b.pools)).map(([k, v]) => [k, up(v)]))); b.cp = up(b.cp); }
    }
    if (kind === 'health') {
      if (m === 'tower') { b.hp = Math.round(b.hp * 1.25); b.max = Math.round(b.max * 1.25); }
      if (m === 'ultimate' || m === 'chaos') b.hp = Math.round(b.hp * 1.25);
      if (['findvoice', 'abyss', 'cursed', 'wizard', 'toymemory'].includes(m)) b.lives += 1;
    }
    e[m] = b;
  }
  return e;
};
for (const kind of ['time', 'ammo', 'health']) {
  const e = expect(kind); const got = rw[kind];
  const first = modes.filter((m) => J(got[m][0]) !== J(e[m]));
  const second = modes.filter((m) => J(got[m][1]) !== J(e[m]));
  check(first.length === 0, `the winner's ${kind} week: exactly the reward, on the starting values, and nothing else${first.length ? ': ' + first.map((m) => `${m} wanted ${J(e[m])} got ${J(got[m][0])}`).join('; ') : ''}`);
  check(second.length === 0, `...and a second run of each mode starts the same, with no more${second.length ? ': ' + second.map((m) => `${m} ${J(got[m][1])}`).join('; ') : ''}`);
  check(got.floor2 === N.floor2, `...and Tower's second floor has its usual clock (${got.floor2} seconds, as ${N.floor2})`);
}
check(N.tower[0].max === 100 && rw.health.tower[1].max === 125 && rw.after.tower[0].max === 100 && rw.health.chaos[0].max === 100,
  `Tower's health: 100, 125 in the winner's health week (not growing run after run), 100 again afterwards; Chaos's tower floors heal to 100 as ever`);
check(rw.health.chaos[0].fv === N.chaos[0].fv && rw.health.chaos[0].ab === N.chaos[0].ab && rw.health.chaos[0].hp === 125, 'Chaos in the health week: 125 health, and no extra life in its Find the Voice or Abyss levels (Russell, 8 December)');
check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors[0] : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
