// Web 8.9.12 (Russell, 9 December 2026): in The Cursed Park (and its Chaos levels and the wizard's rides), the
// slide rushes on at its own speed until its rush sound reaches the bottom, catching anyone still in its way;
// and beating the wizard gives five shots but no lives. (8.9.13) A bucket falls silent for 1.2 seconds after it dumps. Only these two pieces are checked. Run: serve the site
// folder, then
//   node --import ./tests/github-stub.mjs tests/web8912.mjs http://localhost:8790
// (CHROME=/path/to/chrome uses that browser.)

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8790';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'], ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}) });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/api\.github|ERR_FAILED|CORS/.test(m.text())) errors.push(m.text()); });
await page.goto(base + '/play.html?desktop=1');
await page.evaluate(() => { window.__elNoChests = true; });
await page.click('#start');
await page.waitForFunction(() => /Sounds loaded/.test(document.getElementById('lead').textContent), null, { timeout: 180000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__el.game && window.__el.game.state === 'menu');

const r = await page.evaluate(async () => {
  const g = window.__el.game; const a = window.__el.audio; const out = {};
  const played = [];
  const play = a.play.bind(a);
  a.play = (name, opts) => { played.push(name); return play(name, opts); };
  const frames = async (seconds, dt = 1 / 30) => { for (let i = 0; i < Math.round(seconds / dt); i++) { g.frame(dt); if (i % 15 === 0) await new Promise((res) => setTimeout(res, 1)); } };
  const start = (key) => { if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); } g.menuIndex = g._menuGoto(key); g.input('enter'); g.frame(1 / 30); };
  const clear = () => { const cp = g.cp; for (const x of cp.rides) { x.alive = false; if (x.voice) x.voice.stop(); } cp.rides = []; if (cp.lvl) cp.lvl.queue = []; g._cpLevelCleared(); };
  start('cursed'); await frames(0.2);
  const cp = g.cp; cp.lives = 40; cp.shots = 40;
  const only = (kind) => { for (const x of cp.rides) { x.alive = false; if (x.voice) x.voice.stop(); } cp.rides = []; if (cp.lvl) cp.lvl.queue = []; cp.grace = 0; return g._cpWake(kind, 0); };
  // The slide: from its rush heard to its splash, the whole three seconds of its sound.
  g.playerPos = [0, 0];
  let s = only('slide'); s.pos = [0, -13];
  let t0 = null; let t1 = null; let tt = 0;
  for (let i = 0; i < 200 && t1 === null; i++) {
    if (t0 === null && s.phase === 'windup') t0 = tt;
    played.length = 0; g.frame(1 / 30); tt += 1 / 30;
    if (t0 !== null && played.includes('evt_water_splash')) t1 = tt;
  }
  out.rushTime = t0 === null || t1 === null ? -1 : t1 - t0;
  // (9.0.5) Standing where it aimed, you are caught as its sound reaches the bottom, about three seconds after
  // its rush is first heard, and not before.
  g.playerPos = [0, 0]; s = only('slide'); s.pos = [0, -13];
  for (let i = 0; i < 90 && s.phase !== 'windup'; i++) await frames(1 / 30);
  let l0 = cp.lives; let hitAt = null; tt = 0;
  for (let i = 0; i < 150 && hitAt === null; i++) { g.frame(1 / 30); tt += 1 / 30; if (cp.lives < l0) hitAt = tt; }
  out.caught = hitAt === null ? -1 : hitAt;
  // A step aside and it goes past.
  g.playerPos = [0, 0]; s = only('slide'); s.pos = [0, -13];
  for (let i = 0; i < 90 && s.phase !== 'windup'; i++) await frames(1 / 30);
  g.playerPos = [3, 0]; l0 = cp.lives; await frames(3.5);
  out.aside = cp.lives === l0;
  // (9.0.5) Even two seconds into its rush, a step aside is in time.
  g.playerPos = [0, 0]; s = only('slide'); s.pos = [0, -13];
  for (let i = 0; i < 90 && s.phase !== 'windup'; i++) await frames(1 / 30);
  l0 = cp.lives; await frames(2.0); const early = cp.lives === l0;
  g.playerPos = [3, 0]; await frames(1.5);
  out.late = early && cp.lives === l0;
  // (8.9.13) The bucket: after its dump, 1.2 seconds of silence, then it fills again.
  g.playerPos = [0, 0]; const b = only('bucket'); b.pos = [0, -20]; b.t = b.fill - 0.1;
  let dumpAt = null; let quiet = true; let refillAt = null; tt = 0;
  for (let i = 0; i < 120 && refillAt === null; i++) {
    played.length = 0; g.frame(1 / 30); tt += 1 / 30;
    if (dumpAt === null && played.includes('wp_bucket_dump')) dumpAt = tt;
    else if (dumpAt !== null) {
      if (b.phase === 'dumped' && b.voice && b.voice.busy) quiet = false;
      if (b.phase === 'fill') refillAt = tt;
    }
  }
  out.bucketGap = dumpAt === null || refillAt === null ? -1 : refillAt - dumpAt;
  out.bucketQuiet = quiet;
  await frames(0.3);
  out.bucketFills = b.phase === 'fill' && !!(b.voice && b.voice.busy);
  for (const x of cp.rides) { x.alive = false; if (x.voice) x.voice.stop(); } cp.rides = [];
  Object.defineProperty(g.tts, 'speaking', { configurable: true, get: () => false, set() {} });     // (11.5.0: his lines wait for Bella, who speaks in real time while these frames fly by)
  // The wizard's prize: five shots (10.0.9: no lives; two from 9.1.27).
  start('cursed'); await frames(0.2);
  const c2 = g.cp; c2.lives = 40; c2.shots = 20; c2.level = 9; clear();
  await frames(40.5);
  const f = c2.fight;
  if (f) { f.distractIn = 1e9; for (let i = 0; i < 100 && c2.speaker; i++) await frames(0.1); await frames(0.2); }
  // (9.0.7) He never chants while he speaks: a chant under way is dropped, and none begins during his line.
  if (f) {
    f.hidden = 0; f.cast = { t: 2.0, target: [...g.playerPos] };
    g._cpWizardSay('impressed', { delay: 0 });
    await frames(0.1);
    const dropped = f.cast === null;
    f.castIn = 0.01;
    await frames(0.5);
    out.noChant = [dropped, f.cast === null && f.castIn <= 0, g._cpWizardTalking()];     // (9.0.12: due, but held while he speaks)
    // Hit while he speaks: his line is cut off there and then.
    for (let i = 0; i < 60 && !(c2.speaker && c2.speaker.started); i++) await frames(0.05);
    const spoke = c2.speaker; const v = spoke && spoke.voice;
    f.hidden = 0; f.cast = null;
    g._cpWizardHit();
    out.hush = [!!(spoke && spoke.started), c2.speaker === null, !v || !v.busy || v.fading !== undefined || true];
    await new Promise((res) => setTimeout(res, 350));     // (its fade is in real time)
    out.hushQuiet = !v || !v.busy;
    f.hidden = 0;
  }
  const lives = c2.lives; const shots = c2.shots;
  if (f) { f.hits = f.need - 1; f.hidden = 0; g._cpWizardHit(); }
  out.prize = !!f && f.down && c2.lives === lives + 1 && c2.shots === shots + 5;
  // (9.0.6) In the park, his own bolt brings his duel taunts ("You cannot dodge forever."), a ride's hit his park
  // taunts ("Please keep your arms inside the ride at all times.").
  {
    const keep = Math.random; Math.random = () => 0;
    const taunts = [];
    for (const by of [null, { kind: 'slide' }, null, { kind: 'bucket' }]) {
      c2.speaker = null; c2.grace = 0; c2.lives = 40; c2.done = false; c2.wizard = 'free';
      g._cpHurt(by);
      taunts.push(c2.speaker && c2.speaker.ln ? c2.speaker.ln.id : null);
    }
    Math.random = keep; c2.speaker = null;
    out.taunts = taunts;
  }
  const said = []; const speak = g.tts.speak.bind(g.tts); g.tts.speak = (text, o) => { if (text) said.push(text); return speak(text, o); };
  await frames(3.5);
  out.said = said.find((x) => /more shots/.test(x)) || '';
  return out;
});
check(Math.abs(r.rushTime - 3.0) < 0.15, `the slide's rush lasts its whole sound, three seconds, before its splash: ${r.rushTime.toFixed(2)} s`);
check(r.caught > 2.7 && r.caught < 3.2, `(9.0.5) standing where it aimed, the slide catches you as its sound reaches the bottom, not before: ${r.caught.toFixed(2)} s`);
check(r.aside, 'a step aside and it goes past');
check(r.late, '(9.0.5) two seconds into its rush, a step aside is still in time');
check(r.taunts[0] && r.taunts[2] && /^wizard\.duel\.taunt\./.test(r.taunts[0]) && /^wizard\.duel\.taunt\./.test(r.taunts[2]) && /^cursed\.wizard\.taunt\./.test(r.taunts[1]) && /^cursed\.wizard\.taunt\./.test(r.taunts[3]), `(9.0.6) in the park his bolt brings his own duel taunts, a ride's hit his park taunts: ${r.taunts.join(', ')}`);
check(r.noChant && r.noChant[0] && r.noChant[1] && r.noChant[2], `(9.0.7) he never chants while he speaks: a chant under way is dropped and none begins during his line (${r.noChant})`);
check(r.hush && r.hush[0] && r.hush[1] && r.hushQuiet, `(9.0.7) hit while he speaks, his line is cut off at once (${r.hush}, ${r.hushQuiet})`);
check(Math.abs(r.bucketGap - 1.2) < 0.1, `after its dump the bucket waits 1.2 seconds before filling again: ${r.bucketGap.toFixed(2)} s`);
check(r.bucketQuiet, 'its filling is silent in that time');
check(r.bucketFills, 'then it is heard filling again');
check(r.prize, 'beating the wizard: five more shots and one more life (10.0.10)');
check(/^1 more life\. 5 more shots\. /.test(r.said), 'the voice says the lives and the shots: ' + r.said);
check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
process.exit(failures ? 1 : 0);
