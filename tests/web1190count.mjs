// Web 11.9.0 (Russell, 1 January 2027): Count the Chimes' uneven rhythm and its false bell, each a setting of the event.
//   node --import ./tests/github-stub.mjs tests/web1190count.mjs http://localhost:8765
import { chromium } from 'playwright';
const base = process.argv[2] || 'http://localhost:8765';
// Count the Chimes as its event was before there were any of these settings.
const raw = { format: 2, id: 'count-test', enabled: true, protected: false, name: 'Count the Chimes', description: 'Count the chimes.', start: '', end: '', mission: 'count', room: 'cathedral',
  room_size: 42, ambience: 'evt_amb_cathedral.ogg', clock: { on: false }, medals: { bronze: 30, silver: 80, gold: 150 },
  count: { most_first: 5, more_each: 1, most: 12, chime_seconds: 1.2, faster_each: 0.03, lives: 3, points_per_round: 10, chime_sound: 'evt_church_bell.ogg' } };
let failures = 0; const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e.stack || e)));
await page.goto(base + '/play.html?desktop=1'); await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 300000 });
await page.keyboard.press('ArrowUp'); await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
const run = (count) => page.evaluate(async ([ev0, over]) => {
  const G = window.__el.game; const a = window.__el.audio; const S = await import('./js/modes/events/schema.js');
  if (!window.__real) { window.__real = G.frame.bind(G); G.frame = () => {}; window.__said = []; const sp = G.tts.speak.bind(G.tts); G.tts.speak = (x, o) => { window.__said.push(x); return sp(x, o); }; }
  const sleep = (ms) => new Promise((x) => setTimeout(x, ms)); const d = structuredClone(ev0); delete d.signature;
  d.start = '2026-12-01T00:00:00Z'; d.end = '2027-11-01T00:00:00Z'; Object.assign(d.count, over);
  const [ev, errs] = S.checkEvent(d); if (!ev || errs.length) throw new Error(errs.join());
  if (G.state === 'event') G.triggerGameOver(); G._toMenu(''); G.state = 'events_menu'; G._eventLoadThenStart(ev);
  for (let i = 0; i < 300 && G.state !== 'event'; i++) await sleep(50);
  const c = G.ev.count; const o = { snd: G.x.snd, rounds: [] };
  for (let r = 1; r <= 80; r++) {
    for (let k = 0; k < 12; k++) {
      G.xDone = r - 1; G._x_count_round(c);
      const p = G.xPending.map((e) => [e[0] - G.evElapsed, e[1], e[4]]).sort((x, y) => x[0] - y[0]);
      o.rounds.push({ r, n: G.x.number, real: p.filter((e) => e[2] === 'chime').length, fake: p.filter((e) => e[2] === 'false').length,
        names: [...new Set(p.map((e) => e[2] + ':' + e[1]))], gaps: p.slice(1).map((e, i) => e[0] - p[i][0]), last: p[p.length - 1][0], until: G.x.until - G.evElapsed,
        gap: Math.max(0.15, c.chime_seconds * (1 - c.faster_each) ** (r - 1)) });
    }
  }
  // One whole round, played: nothing counts until the last ring, and then only the real ones do.
  G.xDone = 24; G._x_count_round(c); const n = G.x.number; const played = []; const play = a.play.bind(a);
  a.play = (name, x) => { played.push([name, x && x.volume]); return play(name, x); };
  const go = (s) => { for (let i = 0; i < Math.round(s * 60); i++) window.__real(1 / 60); };
  const all = G.xPending.length; G.input('space'); o.early = G.xLives === c.lives; go(G.x.until - G.evElapsed + 0.1); a.play = play;
  o.heard = played.filter(([x]) => x.startsWith(G.x.snd)).length === all; o.loud = new Set(played.filter(([x]) => x.startsWith(G.x.snd)).map((x) => x[1])).size === 1;
  for (let i = 0; i < n; i++) G.playerPos[1] -= 3; G.input('space'); o.right = G.xDone === 25;
  const now = G.x.number; G.x.until = 0; window.__said.length = 0; G.playerPos[1] = G.x.home * 3 - 3 * (now + 1); G.input('space'); o.wrong = G.xLives === c.lives - 1 && window.__said.some((x) => x.includes(`It was ${now}.`));
  const name = o.snd + '_false' + Math.round(c.false_warp * 100); o.made = a.has(name);
  if (o.made) { const rms = (b) => { let s = 0; for (const v of b.getChannelData(0)) s += v * v; return Math.sqrt(s / b.length); };
    const A = a.buffers.get('dry:' + o.snd); const B = a.buffers.get('dry:' + name); o.level = 20 * Math.log10(rms(B) / rms(A)); o.length = B.duration / A.duration;
    const x = A.getChannelData(0); const y = B.getChannelData(0); let xy = 0; let xx = 0; let yy = 0; for (let i = 0; i < Math.min(x.length, y.length); i++) { xy += x[i] * y[i]; xx += x[i] * x[i]; yy += y[i] * y[i]; } o.like = xy / Math.sqrt(xx * yy); }
  return o;
}, [raw, count]);
const even = (x) => x.gaps.every((g) => Math.abs(g - x.gap) < 1e-6);

const off = await run({});
check(off.rounds.every((x) => x.real === x.n && x.fake === 0 && even(x)) && !off.made, 'not ticked, as the event is now: every chime real, and evenly spaced, in every round');
check(off.early && off.heard && off.right && off.wrong, 'and it plays as before');

const on = await run({ uneven: true, false_bell: true });
const R = (a, b) => on.rounds.filter((x) => x.r >= a && x.r <= b);
check(on.rounds.every((x) => x.real === x.n && x.n >= 1 && x.n <= 12), 'both ticked: the real chimes are as many as the answer, one to twelve, in every round');
check(R(1, 4).every((x) => even(x) && !x.fake), 'rounds 1 to 4: as before');
check(R(5, 9).every((x) => !x.fake) && R(5, 9).filter((x) => x.gaps.length > 1).every((x) => !even(x)), 'rounds 5 to 9: uneven, every chime real');
check(R(5, 80).every((x) => x.gaps.every((g) => g >= 0.15 - 1e-9 && g <= Math.max(0.15, 1.4 * x.gap) + 1e-9)), 'a gap is never under 0.15 seconds, nor over 1.4 of the round\'s own');
const f = (a, b) => { const q = R(a, b).map((x) => x.fake); return [Math.min(...q), Math.max(...q)]; };
check(f(10, 19).join() === '1,3', `rounds 10 to 19: the false bell rings one to three times (${f(10, 19)})`);
check(f(20, 20)[1] <= 4 && f(20, 20)[0] >= 2 && f(28, 80).join() === '6,12', `from round 20 more and more, up to twelve (round 20: ${f(20, 20)}, from 28: ${f(28, 80)})`);
check(on.rounds.every((x) => Math.abs(x.last - x.until) < 1e-6), 'the answer waits for the last ring of all, real or false');
check(R(10, 80).every((x) => x.names.length === 2), 'two sounds in a round: the chime and the false bell');
check(on.made && Math.abs(on.level) < 0.5 && Math.abs(on.length - 1) < 0.001 && on.like < 0.6, `the false bell is the same bell, warped: as loud (${on.level.toFixed(2)} dB), as long, and not alike (${on.like.toFixed(2)})`);
check(on.early && on.heard && on.loud && on.right && on.wrong, 'a round of 25 played: Space waits, the real count scores, a wrong one costs a life and is told');

const own = await run({ false_bell: true, false_from: 2, false_more_from: 3, false_warp: 1, chime_sound: '' });
check(own.snd === 'event_pickup_bell' && own.made && own.rounds.filter((x) => x.r === 1).every((x) => !x.fake) && own.rounds.filter((x) => x.r === 2).every((x) => x.fake >= 1 && x.fake <= 3) && own.rounds.every(even),
  'the game\'s own bell has its false copy too; the false bell alone keeps an even rhythm, and starts at the round set');
const bad = await page.evaluate(async (ev0) => { const S = await import('./js/modes/events/schema.js'); const t = (x) => { const d = structuredClone(ev0); d.start = '2026-12-01T00:00:00Z'; d.end = '2027-11-01T00:00:00Z'; Object.assign(d.count, x); return S.checkEvent(d)[1].join(' '); };
  return [t({ false_bell: 1 }), t({ false_from: 30 }), t({ false_warp: 2 }), t({ false_from: 1 })]; }, raw);
check(/must be true or false/.test(bad[0]) && /cannot be more than/.test(bad[1]) && /between 0.2 and 1/.test(bad[2]) && /between 2 and 100/.test(bad[3]), 'a wrong setting is refused, in words');
check(!errors.length, 'no errors: ' + errors.slice(0, 2).join(' | '));
await browser.close(); console.log(failures ? failures + ' FAILED' : 'ALL PASSED'); process.exit(failures ? 1 : 0);
