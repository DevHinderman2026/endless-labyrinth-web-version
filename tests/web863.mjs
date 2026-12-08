// Web 8.6.3 (8 December 2026): Daily Challenge mission days, every one with a real goal.
// A mission day with no finish line was "last until the clock ends, gold for losing no life", and in
// thirty-one of the sixty-one missions a player who stood still for the whole clock earned gold.
// Russell: "give each a real goal". Now:
// - a player who does nothing earns no medal in any of the sixty-one missions;
// - the twenty-one missions with rounds, rooms or crossings of their own end after the day's number;
// - eight more end once the day's number of items is taken (Race a rival: more than the rival);
// - Hold the Spot is done at its seconds in the spot, Tag at its points;
// - days already played (7 and 8 December) are unchanged.
// It plays every mission through its whole clock with nobody at the controls: about eight minutes.
//   node --import ./tests/github-stub.mjs tests/web863.mjs http://localhost:8765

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

const out = await page.evaluate(async () => {
  const g = window.__el.game;
  const D = await import('./js/daily.js');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const said = []; const speak = g.tts.speak.bind(g.tts); g.tts.speak = (t, o) => { said.push(String(t)); return speak(t, o); };
  // The first day of each mission, from 9 December on.
  const days = {}; let day = '2026-12-09';
  for (let i = 0; i < 6000 && Object.keys(days).length < D.DAILY_MISSIONS.length; i++, day = D.shiftDay(day, 1)) { const ch = D.challengeFor(day); if (ch.kind === 'mission' && !days[ch.mission]) days[ch.mission] = ch; }
  const begin = async (ch) => {
    g.scores.settings.daily = { days: {}, marks: (g.scores.settings.daily || {}).marks };
    said.length = 0;
    g.startDaily(ch);
    for (let i = 0; i < 200 && g.state === 'events_menu'; i++) await sleep(25);
    g.frame(0.05);
  };
  const end = () => {
    const d = g.daily; const o = { over: !!(d && d.over), last: said[said.length - 1] || '' };
    o.medal = D.dayResult(g.scores.settings, d.ch.day).medal;
    if (d && !d.over) { g._askQuit(); g.input('yes'); } else g.input('enter');
    return o;
  };
  const r = { missions: Object.keys(days).length, idle: {}, goals: {}, tasks: {} };
  // Nobody at the controls, for the whole clock and a little more.
  for (const [m, ch] of Object.entries(days)) {
    await begin(ch);
    let n = 0;
    for (let t = 0; t < ch.limit + 30 && g.daily && !g.daily.over; t += 0.05) { g.frame(0.05); if (++n % 600 === 0) await sleep(1); }
    r.idle[m] = end();
    r.tasks[m] = { goal: ch.goal, n: ch.n, task: ch.task, finishing: ch.finishing, silver: ch.silver, limit: ch.limit };
  }
  // The goals, reached by the engine's own counts.
  for (const [m, ch] of Object.entries(days)) {
    if (ch.goal === 'last') continue;
    if (ch.goal === 'total' && !['sneak', 'smash', 'echo', 'lure', 'tables', 'snake', 'steps', 'rival'].includes(m)) continue;     // (finishing before 8.6.3)
    await begin(ch);
    const o = { endAfter: g.bEndAfter, total: g.ev && g.ev.item.total };
    if (ch.goal === 'levels') { o.early = g._bEndingReached(ch.n - 1); o.stillOn = !!(g.daily && !g.daily.over); g._bEndingReached(ch.n); }
    else if (ch.goal === 'own') {
      if (ch.own === 'held') g.mHeld = ch.n - 1; else g.evPoints = ch.n - 1;
      g.frame(0.01); o.stillOn = !!(g.daily && !g.daily.over);
      if (ch.own === 'held') g.mHeld = ch.n; else g.evPoints = ch.n;
      g.frame(0.01);
    } else {
      let took = 0;
      for (let i = 0; i < 4000 && g.daily && !g.daily.over; i++) {
        if (g.evItems && g.evItems.length) { if (took === ch.n - 1) o.stillOn = !!(g.daily && !g.daily.over); g._eventTakeItem(g.evItems[0]); took += 1; } else g.frame(0.05);
      }
      o.took = took;
    }
    r.goals[m] = { ...o, ...end() };
  }
  // Race a rival, lost: the rival took more.
  { const ch = days.rival; await begin(ch); g.x.got = 6; g.evCollected = 5; g._eventFinish('time'); r.rivalLost = end(); }
  r.past = ['2026-12-07', '2026-12-08'].map((d) => { const c = D.challengeFor(d); return `${c.name}: ${c.task}`; });
  r.state = g.state; r.daily = !!g.daily;
  return r;
});

check(out.missions === 61, 'all sixty-one missions have a day');
const idleWins = Object.entries(out.idle).filter(([, o]) => o.medal > 0 || /Challenge complete/.test(o.last)).map(([m]) => m);
check(idleWins.length === 0, `a player who does nothing earns no medal in any mission${idleWins.length ? ': ' + idleWins.join(' ') : ''}`);
check(Object.values(out.idle).every((o) => o.over && /Challenge failed/.test(o.last)), 'every such try ends as failed, by itself');
const by = (goal) => Object.entries(out.tasks).filter(([, t]) => t.goal === goal).map(([m]) => m);
check(by('levels').length === 21 && by('own').length === 2 && by('total').length === 20 && by('last').length === 18, `21 by their own rounds, 2 by their own count, 20 by their items, 18 to last: ${by('levels').length} ${by('own').length} ${by('total').length} ${by('last').length}`);
check(Object.values(out.tasks).every((t) => t.finishing === (t.goal !== 'last') && (t.goal === 'last' || (t.silver > 0 && t.silver < t.limit))), 'every mission with a goal has a clock and a silver time inside it');
check(Object.values(out.tasks).every((t) => !/undefined|NaN|before the clock runs out.*before the clock/.test(t.task)), 'every task reads properly');
for (const m of by('levels')) {
  const o = out.goals[m];
  check(o.endAfter === out.tasks[m].n && o.early === false && o.stillOn && o.over && o.medal > 0, `${m}: ${out.tasks[m].task} Done at exactly that many, not one before`);
}
for (const m of ['sneak', 'smash', 'echo', 'lure', 'tables', 'snake', 'steps', 'rival']) {
  const o = out.goals[m];
  check(o.total === out.tasks[m].n && o.took === out.tasks[m].n && o.stillOn && o.medal > 0, `${m}: ${out.tasks[m].task} Done at the last item (${o.took} of ${o.total})`);
}
for (const m of by('own')) check(out.goals[m].stillOn && out.goals[m].medal > 0, `${m}: ${out.tasks[m].task} Done at its count, not one before`);
check(out.rivalLost.medal === 0 && /Challenge failed/.test(out.rivalLost.last), 'Race a rival: finishing with fewer than the rival is no medal');
check(out.past.join(' | ') === 'Standard: Reach the exit of four labyrinths. | Tower: Climb three floors.', `the days already played are unchanged: ${out.past.join(' | ')}`);
check(out.state === 'menu' && !out.daily, 'the game is at rest afterwards');
check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors[0] : ''));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
