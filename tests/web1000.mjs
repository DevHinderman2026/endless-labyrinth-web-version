// Web 10.0.0 (Russell, 22 December 2026): in Chaos Mode only time credits give time, and every level has some lying in it,
// heard one at a time. Run: serve the site folder, then
//   node --import ./tests/github-stub.mjs tests/web1000.mjs http://localhost:8790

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
await page.evaluate(() => {
  const g = window.__el.game; const a = window.__el.audio; const t = window.__t = {};
  t.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  t.menu = () => { if (g.state !== 'menu') { g._stopRunSounds(); g.runId += 1; g.state = 'menu'; g._refreshMenu(); } };
  t.level = async (kind, played = 0) => {
    t.menu(); g.startChaos(); g.chaosPreview = null; g._chaosClearEverything(); g.chaosPlayed = played; g.chaosNext = kind; g._setupChaosLevel();
    g.timeLeft = 1000; g.towerHp = 1e6; g.nextAnnounceTime = 0; g.thirtySecAnnounced = true;
    for (let i = 0; i < 200 && kind === 'museum' && !(g.mu && g.mu.lines); i++) await t.sleep(20);
  };
  t.beacons = () => [...a.live].filter((v) => v.loop && !v.stopped && !v.fadingOut && /^credit_beacon/.test(v.name)).map((v) => v.name);
  t.lying = () => { const l = []; if (g.timeCredit) l.push([g.timeCredit, [g.timeCredit.x, g.timeCredit.y]]); if (g.chaosCredit) l.push([g.chaosCredit, [g.chaosCredit.x, g.chaosCredit.y]]);
    if (g.ed && g.ed.credit) l.push([g.ed.credit, g._edPos(g.ed.credit.cell)]); if (g.mk && g.mk.credit) l.push([g.mk.credit, g.mk.credit.pos]); for (const i of (g.islandItems || [])) if (i.kind === 'credit') l.push([i, i.pos]); for (const i of (g.driveThings || [])) if (i.kind === 'credit') l.push([i, null]); return l; };
});

// Every credit of a level taken one after another: how many there are, what they pay, and never two at once.
for (const [kind, want] of [['standard', 2], ['battle', 2], ['tower', 2], ['findvoice', 2], ['abyss', 2], ['edge', 2], ['park', 2], ['museum', 4], ['toymemory', 2], ['cursed', 2], ['wizard', 2], ['monastery', 2], ['island', 2], ['drive', 2]]) {
  const r = await page.evaluate(async (k) => {
    const g = window.__el.game; const t = window.__t; const out = { took: 0, most: 0, off: 0, sounds: 0, ahead: true };
    await t.level(k);
    let last = -1;
    for (let n = 0; n < 8; n++) {
      let l = [];
      for (let i = 0; i < 400 && !l.length; i++) {
        g.obstacles = []; g.towerHp = 1e6; g.timeLeft = 1000;
        if (k === 'drive') { g.driveGrace = 1e9; g.driveSpawnAt = 1e12; if (Number.isFinite(g.driveNextCredit)) { g.driveDist = g.driveNextCredit; g._driveScheduleCredit(); } }
        l = t.lying(); if (!l.length) g._chaosCreditFrame(0.05);
      }
      out.most = Math.max(out.most, l.length); if (!l.length) break;
      const [c, p] = l[0]; const before = g.timeLeft;
      if (k === 'edge') { const at = g.ed.ledge.findIndex((x) => x.join() === c.cell.join()); if (at <= last) out.ahead = false; last = at; g.ed.cell = [...c.cell]; g._edUpdateCredit(); out.sounds = Math.max(out.sounds, t.beacons().length); g._edTakeCredit(); }
      else if (k === 'drive') { g.driveLane = c.lane; g.driveDist = c.dist - 2; g.updateDriveMode(0.001); }
      else if (k === 'island') { g._islandTake(c); }
      else { out.sounds = Math.max(out.sounds, t.beacons().length); g.playerPos = [...p]; if (g.timeCredit) g._updateTimeCredit(); else g._chaosCreditTick(); }
      if (Math.abs(g.timeLeft - before - c.value) > 0.05) out.off += 1; out.took += 1;
    }
    out.left = t.beacons().length; t.menu(); return out;
  }, kind);
  check(r.took === want && r.most === 1 && r.off === 0 && r.sounds <= 1 && r.left === 0 && r.ahead, `${kind}: ${r.took} credits, one at a time, each its own time (${JSON.stringify(r)})`);
}

const more = await page.evaluate(async () => {
  const C = await import('./js/modes/chaos-credits.js'); const g = window.__el.game; const t = window.__t; const out = {};
  out.steps = [1, 2, 3, 4, 5, 9].map((s) => C.chaosCreditsFor('battle', s)).join(); await t.level('battle', 250); out.at = g.chaosCreditsLeft;
  await t.level('volcanic'); const v = g.vc.credit; g._vcTakeAll = null; out.cave = !!v; g.vc.chaosCredit = 0; g.vc.credit = null; g._vcBegin({ chaos: true, depth: 2, holes: 3 }); out.nextCave = !!g.vc.credit;
  await t.level('ultimate'); for (let i = 0; i < 100 && !g.ut; i++) await t.sleep(20); const u = g.ut; const lying = () => u.pickups ? [...u.pickups].filter((p) => p.kind === 'credit').length : null; out.world = lying();
  // What used to pay: a kill, a chest, a gift, a box, a hole, a ride.
  const free = async (kind, f) => { await t.level(kind); const b = g.timeLeft; f(); return Math.round((g.timeLeft - b) * 10) / 10; };
  out.free = [await free('standard', () => g.nextLevel()), await free('findvoice', () => g._fvFound()), await free('toymemory', () => g._chaosChestOpen()), await free('battle', () => g._chaosChestOpen()), await free('park', () => g._utScore && 0)];
  t.menu(); return out;
});
check(more.steps === '2,2,3,3,4,4' && more.at === 3, `one more from four minutes in, another from eight (${more.steps}; ${more.at})`);
check(more.cave && more.nextCave, 'a credit in every volcanic cave');
check(more.world === null || (more.world >= 2 && more.world <= 3), `two or three lie in a world (${more.world})`);
check(more.free.every((x) => x === 0), `a finished level, a voice found and a chest give no time (${more.free})`);
// An event's background zones, each heard from its own spot (Russell, 22 December 2026).
const zones = await page.evaluate(async () => {
  const S = await import('./js/modes/events/schema.js'); const g = window.__el.game; const t = window.__t; const out = {}; t.menu();
  const [ev, bad] = S.checkEvent({ id: 't', name: 'T', start: '2026-12-01T00:00:00Z', end: '2027-01-10T00:00:00Z', ambience: 'evt_amb_cathedral.ogg', ambience_zones: ['evt_amb_river.ogg', 'evt_amb_campfire.ogg', 'evt_amb_clock.ogg', 'evt_amb_morning_birds.ogg'] });
  out.bad = bad; g.state = 'events_menu'; g.startEvent(ev); g.playerPos = [0, 0];
  const at = () => g.evZones.map((z) => { const d = Math.hypot(z.x - g.playerPos[0], z.y - g.playerPos[1]); return [z.channel.atRel, [(z.x - g.playerPos[0]) / d, (z.y - g.playerPos[1]) / d]]; });
  g._eventUpdateZones(10); out.n = g.evZones.length; const off = (l) => Math.max(...l.map(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1]))); out.start = off(at());
  out.behind = at().filter(([p]) => p[1] > 0.3).length; out.ahead = at().filter(([p]) => p[1] < -0.3).length;
  const lv = () => g.evZones.map((z) => z.value.toFixed(3)).join(); const l0 = lv(); g._face(2, true); g._eventUpdateZones(10); out.turned = off(at()); out.level = lv() === l0;
  g.playerPos = [12, -9]; for (let i = 0; i < 200; i++) g._eventUpdateZones(0.05); out.walked = off(at());
  await t.sleep(300); out.placed = g.evZones.every((z) => z.channel.binPlaced); const z = g.evZones[0]; g.playerPos = [z.x + 0.5, z.y]; const w = [...z.way]; g._eventUpdateZones(0.05); out.held = z.way.join() === w.join();
  t.menu(); return out;
});
check(!zones.bad.length && zones.n === 4 && zones.placed, 'an event with four zones: ' + JSON.stringify(zones.bad));
check(zones.start < 0.01 && zones.turned < 0.01 && zones.walked < 0.05 && zones.behind === 2 && zones.ahead === 2, `each from where it is, two ahead and two behind, however you turn or walk (${[zones.start, zones.turned, zones.walked].map((x) => x.toFixed(3))})`);
check(zones.level && zones.held, 'as loud as before, and steady in the middle of one');
check(errors.length === 0, 'no errors on the page: ' + errors.slice(0, 3).join(' | '));
await browser.close();
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
