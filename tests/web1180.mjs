// Web 11.8.0 (Russell, 29 December 2026): the Daily Challenge from 30 December: a background for each mission day with the echo that
// matches it, and The Monastery and The Ship among the modes, with his numbers and medals.
//   node --import ./tests/github-stub.mjs tests/web1180.mjs http://localhost:8765
import { chromium } from 'playwright';
const base = process.argv[2] || 'http://localhost:8765';
let failures = 0; const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e.stack || e)));
await page.goto(base + '/play.html?desktop=1'); await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 300000 });
await page.keyboard.press('ArrowUp'); await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');

// ---- the plan
const p = await page.evaluate(async () => {
  const D = await import('./js/daily.js'); const U = await import('./js/modes/ultimate.js'); const a = window.__el.audio; const out = {};
  const stem = (x) => x.replace(/\.ogg$/, '');
  out.old = []; for (let i = 0; i < 25; i++) { const c = D.challengeFor(D.shiftDay('2026-12-29', -i)); if (c.kind === 'mission' ? c.ev.ambience !== 'cathedral' || c.ev.room !== 'cathedral' : ['ship', 'monastery'].includes(c.key)) out.old.push(c.day); }
  out.pairs = D.DAILY_PLACES.filter((x) => { if (!x.amb.startsWith('evt_')) return false; const [room, stretch] = U.backgroundRoom(x.amb); return x.room !== (room === 'hall' && stretch < 1 ? 'open' : room); }).map((x) => x.amb);
  out.names = [D.DAILY_PLACES.length, new Set(D.DAILY_PLACES.map((x) => x.amb)).size, U.EVENT_BACKGROUNDS.filter((n) => !D.DAILY_PLACES.some((x) => x.amb === n)).join()];
  out.missing = D.DAILY_PLACES.filter((x) => !a.has(x.amb.startsWith('evt_') ? x.amb : 'event_amb_' + x.amb)).map((x) => x.amb);
  out.unknown = [...D.CAREFUL, ...Object.keys(D.PLACE_CLASHES)].filter((m) => !D.DAILY_MISSIONS.includes(m));
  out.wrong = []; out.places = new Set(); out.rooms = new Set(); out.modes = {}; out.kinds = [0, 0]; out.same = 0;
  for (let i = 1; i <= 2000; i++) {
    const day = D.shiftDay('2026-12-29', i); const c = D.challengeFor(day); out.kinds[c.kind === 'mission' ? 0 : 1] += 1;
    if (c.kind === 'mode') { const m = out.modes[c.key] || (out.modes[c.key] = [0, 99, 0]); m[0] += 1; m[1] = Math.min(m[1], c.n); m[2] = Math.max(m[2], c.n); continue; }
    const amb = stem(c.ev.ambience); const pl = D.DAILY_PLACES.find((x) => x.amb === amb); out.places.add(amb); out.rooms.add(c.ev.room);
    if (!pl || pl.room !== c.ev.room || (D.CAREFUL.includes(c.mission) && !pl.calm) || (D.PLACE_CLASHES[c.mission] || []).includes(amb)) out.wrong.push(day);
    if (i < 30 && JSON.stringify(D.challengeFor(day)) !== JSON.stringify(c)) out.wrong.push('again ' + day);
  }
  out.places = out.places.size; out.rooms = [...out.rooms].sort().join(); return out;
});
check(!p.old.length, `29 December and the days before keep the cathedral and the sixteen modes (${p.old})`);
check(!p.pairs.length && p.names[0] === 56 && p.names[1] === 56 && !p.names[2] && !p.missing.length, `every event background has its place, once, with the echo World Survival gives it (${JSON.stringify([p.pairs, p.names, p.missing])})`);
check(!p.wrong.length && !p.unknown.length, `two thousand days: a background and its echo each, steady ones for careful listening, none like the mission's own danger (${p.wrong.slice(0, 4)}; ${p.unknown})`);
check(p.places === 56 && p.rooms === 'battle,cathedral,hall,open,tower', `all of them come up (${p.places}; ${p.rooms})`);
check(Object.keys(p.modes).length === 18 && p.modes.monastery.slice(1).join() === '8,12' && p.modes.ship.slice(1).join() === '6,10', `eighteen modes; eight to twelve monks, six to ten repairs (${JSON.stringify(p.modes)})`);

// ---- played
await page.evaluate(async () => {
  const g = window.__el.game; const D = await import('./js/daily.js'); const real = g.frame.bind(g); g.frame = () => {}; const st = g.scores.settings; const said = [];
  const speak = g.tts.speak.bind(g.tts); g.tts.speak = (x, o) => { said.push(x); return speak(x, o); };
  const t = window.__t = { D, said, sleep: (ms) => new Promise((x) => setTimeout(x, ms)) };
  t.frames = async (s, each = null) => { for (let i = 0; i < Math.round(s * 30); i++) { if (each && each() === false) return; real(1 / 30); if (i % 15 === 0) await t.sleep(1); } };
  t.find = (test) => { for (let i = 1; i < 2000; i++) { const c = D.challengeFor(D.shiftDay('2026-12-29', i)); if (test(c)) return c; } return null; };
  t.begin = async (ch, gold = false) => { if (g.daily) g._dailyLeave(true); st.daily = { days: gold ? { [D.shiftDay(ch.day, -1)]: { tries: 1, medal: 3 } } : {}, marks: { ...D.DAY_RESETS } }; said.length = 0; g.startDaily(ch); };
  t.medal = (ch) => D.dayResult(st, ch.day).medal;
});
const m = await page.evaluate(async () => {
  const g = window.__el.game; const a = window.__el.audio; const t = window.__t; const out = { got: [] };
  for (const amb of ['evt_amb_market', 'evt_amb_cave_drips', 'evt_amb_library', 'evt_amb_space', 'evt_amb_spaceship', 'night', 'evt_amb_cathedral_organ']) {
    const ch = t.find((c) => c.kind === 'mission' && c.ev.ambience.replace('.ogg', '') === amb); await t.begin(ch);
    for (let i = 0; i < 400 && !(g.state === 'event' && g.ambienceChannel && g.ambienceChannel.busy); i++) { await t.sleep(20); await t.frames(0.04); }
    out.got.push([amb, g.ambienceChannel ? g.ambienceChannel.name : null, ch.ev.room, a.room || 'open'].join());
  }
  g._dailyLeave(true); return out;
});
const wantName = (n) => (n.startsWith('evt_') ? `event_amb_file_${n}` : `event_amb_${n}`);
check(m.got.every((x) => { const [amb, name, room, echo] = x.split(','); return name === wantName(amb) && room === echo; }), `played: the day's background is what you hear, and the room echoes as it should (${m.got.join(' | ')})`);

const k = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const M = await import('./js/modes/monastery.js'); const ch = t.find((c) => c.key === 'monastery' && c.n === 12); const out = { ch: [ch.task, ch.medalWords.join(' '), ch.clock, ch.silver, ch.goldTime, ch.level] };
  // Every key, one each `each` seconds of the clock.
  const run = async (each, gold = false) => {
    await t.begin(ch, gold); const mk = g.mk; const o = { clock: Math.round(g.timeLeft), credits: 0, walks: 0, still: true }; let due = each; let lastWalk = null;
    await t.frames(400, () => { if (g.daily.over || !g.playing) return false; if (mk.credit) o.credits += 1;
      if (mk.walk && mk.walk !== lastWalk) { lastWalk = mk.walk; o.walks += 1; o.at = [g.daily.secs, g.timeLeft]; } else if (mk.walk && Math.abs(g.daily.secs - o.at[0]) > 0.05) o.still = false;
      if (mk.key && g.daily.secs >= due) { due = Math.max(due + each, g.daily.secs); g.playerPos = [...mk.key.pos]; } return true; });
    o.keys = mk.keys; o.medal = t.medal(ch); o.said = t.said[t.said.length - 1]; o.secs = Math.round(g.daily.secs); return o; };
  out.gold = await run(5); out.silver = await run(12); out.bronze = await run(18); out.late = await run(24); out.bonus = await run(5, true);
  g._dailyLeave(true); out.line = null;
  // A run outside the Daily Challenge: three minutes, with its time credits.
  g.startMonastery(); const mk = g.mk; out.plain = [Math.round(g.timeLeft), 0]; await t.frames(60, () => { if (mk.credit) out.plain[1] += 1; if (mk.key) g.playerPos = [...mk.key.pos]; return true; }); g._stopRunSounds(); g.runId += 1; g.state = 'menu';
  const b = window.__el.speech && window.__el.speech.bella; out.can = b ? ['4 minutes left.', '3 minutes left.', '4 minutes.'].map((x) => b.canSay(x)) : null; return out;
});
check(/^Free twelve monks before the clock runs out/.test(k.ch[0]) && k.ch.slice(2).join() === '240,180,120,Easy' && /within three minutes.*within two minutes/.test(k.ch[1]), `The Monastery: its task and medals (${k.ch.join(' / ')})`);
check(k.gold.clock === 240 && !k.gold.credits && k.gold.walks === 2 && k.gold.still && k.gold.keys === 12, `four minutes, no time credits, and the walks to a new wing cost no medal time (${JSON.stringify(k.gold)})`);
check([k.gold.medal, k.silver.medal, k.bronze.medal, k.late.medal].join() === '3,2,1,0' && /Silver needs three minutes or less/.test(k.bronze.said) && /Challenge failed/.test(k.late.said), `gold, silver, bronze, and too late (${[k.gold, k.silver, k.bronze, k.late].map((x) => x.secs + ' s ' + x.medal)})`);
check(k.bonus.clock === 270, `after gold the day before: thirty seconds more (${k.bonus.clock})`);
check(k.plain[0] === 180 && k.plain[1] > 0, `any other run: three minutes and time credits, as before (${k.plain})`);

const s = await page.evaluate(async () => {
  const g = window.__el.game; const t = window.__t; const M = await import('./js/modes/ship.js'); const ch = t.find((c) => c.key === 'ship' && c.n === 6); const out = { ch: [ch.task, ch.medalWords.join(' '), ch.bonus, ch.level], half: M.SH_OVER_HALF, words: [M.waterWord(0.6), M.waterWord(0.62)] };
  const run = async ({ water = 0, rocks = 0, wave = false, sink = false, gold = false }) => {
    await t.begin(ch, gold); for (let i = 0; i < 300 && !g.sh.ready; i++) await t.sleep(20); const sh = g.sh; await t.frames(0.2);
    if (water) { sh.water = water; await t.frames(0.1); sh.water = 0.1; }
    for (let i = 0; i < rocks; i++) { sh.rocks = { side: 1, t: 29.95, len: 30, pos: [0, -75], voice: null, bell: 9, rings: 0, again: true }; await t.frames(0.3); sh.water = 0.05; }
    if (wave) { sh.down = M.SH_DOWN; sh.hands = []; await t.frames(0.2); }
    if (sink) { g._shBreak('hole'); sh.water = 0.999; await t.frames(12, () => g.playing && !g.daily.over); } else await t.frames(200, () => { if (!g.playing || g.daily.over) return false; sh.rocks = null; if (sh.damage.length) { sh.hands = [M.SH_DAMAGE[sh.damage[0].kind].supply]; g._shMended(sh.damage[0]); } return true; });
    return [t.medal(ch), sh.repairs, g.state, (t.said[t.said.length - 1] || '').slice(0, 170)]; };
  out.gold = await run({}); out.halfOk = await run({ water: 0.6 }); out.full = await run({ water: 0.7 }); out.rocks = await run({ rocks: 1 }); out.wave = await run({ wave: true }); out.sink = await run({ sink: true });
  out.forgiven = await run({ rocks: 1, gold: true }); out.twice = await run({ rocks: 2, gold: true }); g._dailyLeave(true); return out;
});
check(/^Make six repairs before the ship sinks\. There is no clock\.$/.test(s.ch[0]) && s.ch[2] === 'rocks' && s.ch[3] === 'Hard' && /half full/.test(s.ch[1]) && /wave does not count/.test(s.ch[1]), `The Ship: its task and medals (${s.ch.join(' / ')})`);
check(s.gold[0] === 3 && s.gold[1] === 6 && s.halfOk[0] === 3 && s.wave[0] === 3, `gold for six repairs without rocks, half full at most, knocked down by a wave or not (${[s.gold, s.halfOk, s.wave].map((x) => x[0])}; ${s.words})`);
check(s.rocks[0] === 2 && /hitting rocks/.test(s.rocks[3]) && s.full[0] === 1 && /half full/.test(s.full[3]), `rocks cost gold, and more than half full silver (${s.rocks} | ${s.full})`);
check(s.sink[0] === 0 && /Challenge failed/.test(s.sink[3]), `she sinks: no medal (${s.sink})`);
check(s.forgiven[0] === 3 && s.twice[0] === 2, `after gold the day before, the first rocks are forgiven, not the second (${s.forgiven[0]}, ${s.twice[0]})`);
check(!errors.length, 'no errors: ' + errors.slice(0, 2).join(' | '));
await browser.close(); console.log(failures ? failures + ' FAILED' : 'ALL PASSED'); process.exit(failures ? 1 : 0);
