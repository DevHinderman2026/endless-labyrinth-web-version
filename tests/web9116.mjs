// Web 9.1.16 (16 December 2026): the Daily Challenge audit's fixes (Russell approved each group).
// Node: the plan of every day. Real game: what a try does.
// Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/web9116.mjs http://localhost:8790
// It cannot hear: it checks what is in the room, what is counted and what is said.

import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const base = process.argv[2] || 'http://localhost:8790';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

// ---------------------------------------------------------------- Node: the plan
const D = await import(pathToFileURL(path.resolve('js/daily.js')).href);
check(D.DAILY_RULES >= 5, `the rules number is 5 or more (${D.DAILY_RULES})`);
const today = D.challengeFor('2026-12-16');
check(today.mission === 'lure' && today.limit === 300 && today.silver === 180 && today.ev.hazards.count === 3,
  'today, 16 December, is the Lure with its 9.1.17 times (five minutes, three for gold)');
const first = {}; const all = [];
for (let i = 0; i < 2200; i++) {
  const c = D.challengeFor(D.shiftDay('2026-12-17', i));
  all.push(c);
  if (c.kind === 'mission' && !first[c.mission]) first[c.mission] = c;
}
check(Object.keys(first).length === 61, `all sixty-one missions still come up as days (${Object.keys(first).length})`);
const f = first;
check(f.escape.ev.hazards.behavior === 'hunt' && f.escape.ev.hazards.lives === 3, 'Escape: the creatures hunt you, three lives');
check(f.silent.ev.hazards.behavior === 'listen' && f.silent.ev.hazards.lives === 3, 'Silent Escape: the creatures listen, three lives');
check(f.tables.ev.hazards.behavior === 'hunt', 'Turn the Tables: the creatures hunt you');
check(f.sneak.ev.hazards.home === 'center', 'Sneak: the guard sleeps in the middle');
check(f.defend.ev.weapon.unlimited_shots === true && /never run out/.test(f.defend.missionHelp) && !/twenty shots/.test(f.defend.missionHelp), 'Defend the Treasure: unlimited shots, and its help says so');
check(f.chairs.ev.room_size === 24, `Musical Chairs: a smaller room (${f.chairs.ev.room_size})`);
check(f.steps.ev.steps.per_item === 15 && f.steps.ev.item.max_distance === 36, 'Step Limit: items within about twelve steps, fifteen steps each');
check(f.relay.ev.relay.seconds_first === 30 && f.relay.ev.relay.seconds_least === 30, 'Checkpoints: thirty seconds each');
check(f.bomb.ev.bomb.fuse_starts === 'picked_up' && f.bomb.ev.bomb.shorter_each === 0, 'Defuse: the fuse starts at pick-up');
check(f.courier.ev.courier.patience_seconds === 90, 'Courier: customers wait twice as long');
check(f.memory.ev.memory.wrong === 'lose_points', 'Memory: a wrong pad replays the tune');
check(f.detector.ev.detector.directional === true, 'Treasure Detector: the beep leans toward the treasure');
check(f.tide.ev.tide.treasures === 0, 'Rising tide: no treasures');
const herds = all.filter((c) => c.mission === 'herd');
check(herds.length > 0 && herds.every((c) => c.n >= 3 && c.n <= 5), `Herding: three to five animals (${herds.map((c) => c.n).join(',')})`);
const totals = all.filter((c) => c.kind === 'mission' && c.goal === 'total' && c.day !== '2026-12-29');     // (11.6.1: that day's number was set by hand, its clock kept)
const byMission = {};
for (const c of totals) (byMission[c.mission] = byMission[c.mission] || []).push(c);
let grows = true;
for (const list of Object.values(byMission)) for (const a of list) for (const b of list) if (a.n < b.n && a.limit > b.limit) grows = false;
check(grows, 'from 17 December a target mission\'s clock grows with the number of targets');
const NO_HEART = ['relay', 'memory', 'odd', 'memories', 'lamps', 'order', 'decoys'];
check(!all.some((c) => c.kind === 'mission' && NO_HEART.includes(c.mission) && c.theme === 'heart'), 'no quiet heartbeat in a countdown or pitch mission');
const missions = all.filter((c) => c.kind === 'mission');
check(missions.every((c) => c.missionHelp && !/\bpoints?\b/i.test(c.missionHelp.replace(/calls points/, ''))), 'every mission day has its own About the mission, with nothing about points');
check(missions.every((c) => !c.medalWords.join(' ').includes('where nothing can cost you a life')), 'the medal lines give only the gold rule that applies');
check(/lamp going out/.test(D.challengeFor(all.find((c) => c.mission === 'lamps').day).medalWords.join(' ')), 'Lamplighter\'s medals are by lamps going out');
check(/do not walk/.test(f.reflex.moves) && /do not walk/.test(f.dance.moves) && /need not move/.test(f.rhythm.moves), 'Reflex, Dance Steps and Rhythm have their own How you move');
check(!/two fingers/.test(f.count.moves), 'Count the chimes keeps north ahead');
check(!/What to listen for/.test(f.smash.task) && /glass cases/.test(f.smash.task), 'Smash and Grab names its cases, not a sound that never plays');
check(/twelve seconds/.test(f.hold.task) && /before the clock runs out\.$/.test(f.hold.task), 'Hold the Spot says how often it moves');
const modes = all.filter((c) => c.kind === 'mode');
const bt = modes.find((c) => c.key === 'battle'); const ut = modes.find((c) => c.key === 'ultimate');
check(/spacebar/.test(bt.moves) && /outside the safe zones/.test(ut.task) && /compass/.test(ut.moves), 'Battle says how to shoot; World Survival counts time outside safe zones and has its own moves');

// ---------------------------------------------------------------- the real game
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/play.html?desktop=1');
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 300000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');
const days = { herd: herds[0].day, march: first.march.day, storm: first.storm.day, memory: first.memory.day, gallery: first.gallery.day, lamps: first.lamps.day, courier: first.courier.day, battle: bt.day };
const r = await page.evaluate(async (days) => {
  const g = window.__el.game;
  const Dm = await import('./js/daily.js');
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
  const said = []; const speak = g.tts.speak.bind(g.tts); g.tts.speak = (t, o) => { said.push(String(t)); return speak(t, o); };
  const fresh = () => { g.scores.settings.daily = { days: {}, marks: (g.scores.settings.daily || {}).marks }; };
  const begin = async (day) => {
    fresh(); const ch = Dm.challengeFor(day); g.startDaily(ch);
    for (let i = 0; i < 300 && g.state === 'events_menu'; i++) await sleep(25);
    g.frame(0.05); g.frame(0.05);
    return ch;
  };
  const leave = () => { if (g.daily && !g.daily.over) { g._stopRunSounds(); g.runId += 1; g._dailyRestore(); } g.daily = null; g.state = 'menu'; };
  const out = {};
  // Same layout on every try: Herding's first animal and pen, twice, with sounds played in between.
  const lay = [];
  for (let t = 0; t < 2; t++) {
    await begin(days.herd);
    for (let i = 0; i < 30; i++) { g.audio.play('event_checkpoint'); g.frame(0.05); }
    lay.push([g.mPen ? [Math.round(g.mPen.x), Math.round(g.mPen.y)] : null, g.evItems[0] ? [Math.round(g.evItems[0].x), Math.round(g.evItems[0].y)] : null].join('|'));
    // Herding: an animal on the wall is kept off it.
    if (t === 0 && g.evItems[0]) { g.evItems[0].x = g.arenaLimit - 0.5; g.frame(0.05); out.herdWall = Math.round((g.arenaLimit - g.evItems[0].x) * 10) / 10; }
    leave();
  }
  out.layout = lay;
  // The day's random numbers are the layout's alone: twenty sounds played make no difference to the next one.
  const playBefore = g.audio.play;
  const draws = [];
  for (let t = 0; t < 2; t++) {
    await begin(days.herd);
    if (t === 1) for (let i = 0; i < 20; i++) g.audio.play('event_checkpoint');
    draws.push(Math.random());
    leave();
  }
  out.draws = draws;
  out.audioBack = g.audio.play === playBefore;
  // March: nothing lying about.
  await begin(days.march);
  for (let i = 0; i < 40; i++) g.frame(0.05);
  out.marchItems = (g.evItems || []).length;
  leave();
  // Storm Chase: caught costs a life and the round starts again; the third ends the try and says why.
  await begin(days.storm);
  const st = [];
  for (let k = 0; k < 3; k++) {
    g.bStormLeft = 0; g.frame(0.05);
    st.push([g.daily ? g.daily.mistakes : null, g.daily ? !!g.daily.over : null, Math.round(g.bStormLeft || 0)]);
  }
  out.storm = st; out.stormSaid = said.slice(-1)[0] || '';
  leave();
  // Memory: a wrong pad (the tune played again with no round done) costs a life; the third ends the try.
  await begin(days.memory);
  const mm = [];
  for (let k = 0; k < 3; k++) { g._mMemoryPlay(); mm.push([g.daily ? g.daily.mistakes : null, g.daily ? !!g.daily.over : null]); }
  out.memory = mm;
  leave();
  // Shooting gallery: a friend shot is a slip.
  await begin(days.gallery);
  for (let i = 0; i < 200 && !(g.x && g.x.target); i++) g.frame(0.05);
  if (g.x && g.x.target) {
    g.x.target.role = 'friend';
    g.x.target.x = g.playerPos[0]; g.x.target.y = g.playerPos[1] - 9;
    g.eventFire(); g.frame(0.05);
  }
  out.gallery = g.daily ? g.daily.mistakes : null;
  leave();
  // Lamplighter: a lamp going out is a slip, and the next try starts clean.
  await begin(days.lamps);
  g.mLampsOut = 1; g.frame(0.05);
  out.lamps = g.daily ? g.daily.mistakes : null;
  leave();
  await begin(days.lamps);
  out.lamps2 = g.daily ? g.daily.mistakes : null;
  leave();
  // Today, 16 December, keeps the room its players met: the sounds are left as they were.
  const playToday = g.audio.play;
  await begin('2026-12-16');
  out.todayAudio = g.audio.play === playToday;
  leave();
  // Courier: a customer who gives up is the day's mistake.
  await begin(days.courier);
  if (g.x) { g.x.patience = 0.01; for (let i = 0; i < 3; i++) g.frame(0.05); }
  out.courier = g.daily ? [g.daily.mistakes, g.daily.hasLives] : null;
  leave();
  // Battle: a wave break does not count toward the target time.
  fresh(); const bch = Dm.challengeFor(days.battle); g.startDaily(bch);
  for (let i = 0; i < 10; i++) g.frame(0.05);
  const before = g.daily.secs; g.inWaveBreak = true; g.waveBreakTimer = 30;
  for (let i = 0; i < 40; i++) g.frame(0.05);
  const during = g.daily.secs - before; g.inWaveBreak = false; g.waveBreakTimer = 0;
  for (let i = 0; i < 20; i++) g.frame(0.05);
  out.battle = [Math.round(during * 100) / 100, Math.round((g.daily.secs - before) * 100) / 100];
  g._stopRunSounds(); g.runId += 1; g._dailyRestore(); g.daily = null; g.state = 'menu';
  return out;
}, days);
console.log(JSON.stringify(r));
check(r.layout[0] === r.layout[1] && !r.layout[0].includes('null'), `every try of the day starts alike, however many sounds have played (${r.layout.join(' / ')})`);
check(r.draws[0] === r.draws[1], `the sounds take nothing from the day's random numbers (${r.draws})`);
check(r.audioBack, 'the sound player is put back as it was after a try');
check(r.herdWall >= 3.9, `Herding: an animal pushed to the wall is kept four units off it (${r.herdWall})`);
check(r.marchItems === 0, `March in time: nothing lying about (${r.marchItems})`);
check(r.storm[0][0] === 1 && r.storm[0][1] === false && r.storm[0][2] > 10 && r.storm[1][0] === 2 && r.storm[1][1] === false && r.storm[2][1] === true,
  `Storm Chase: caught costs a life and a new storm comes; the third ends the try (${JSON.stringify(r.storm)})`);
check(/^Challenge failed\. .+No medal this try/.test(r.stormSaid), `a failed try says why (${r.stormSaid.slice(0, 80)})`);
check(r.memory[0].join() === '1,false' && r.memory[1].join() === '2,false' && r.memory[2][1] === true, `Memory: a wrong pad costs a life, the third ends the try (${JSON.stringify(r.memory)})`);
check(r.gallery === 1, `Shooting gallery: a friend shot counts as a slip (${r.gallery})`);
check(r.lamps === 1 && r.lamps2 === 0, `Lamplighter: a lamp going out counts as a slip, and the next try starts clean (${r.lamps}, ${r.lamps2})`);
check(r.todayAudio, 'today, 16 December, keeps the room its players have already met');
check(r.courier && r.courier[0] === 1 && r.courier[1] === true, `Courier: a customer who gives up counts against gold (${r.courier})`);
check(r.battle[0] === 0 && r.battle[1] > 0.5, `Battle: the medal time stands still in a wave break (${r.battle})`);
check(errors.length === 0, `no page errors ${errors.slice(0, 2).join(' | ')}`);
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
