// Tower Mode: the desktop game's tower (endless_labyrinth.py, version 1.0.1), played
// with touch gestures. Names and numbers follow the desktop code so the two can be
// compared line by line: TowerItem, TowerProjectile, TowerEnemy and volley_spread,
// start_tower, _setup_tower_floor, update_tower_mode and the _tower_ helpers.
//
// The `this.chaosMode` branches are the desktop's chaos tower floors, kept so Chaos
// mode can reuse this code; standalone Tower Mode never takes them.

// ------------------------------------------------------------------ constants
// Roughly how fast a player crosses ground: 3.0 units a step at about 3 steps a
// second. Used only to keep the tower item races close to even.
import { creditBeacon, creditCoins, HEALTH_CREDITS, pickHealthCredit } from './chaos-credits.js';     // (10.0.15)
import { spokenTime, timeLeftLine } from '../clock.js';     // (10.0.12) one voice for every clock
const TOWER_PLAYER_PACE = 9.0;
// How tall a tower can be. A three floor tower is a sprint to the same difficulty a
// ten floor one arrives at gradually.
const TOWER_FLOORS_MIN = 3;
const TOWER_FLOORS_MAX = 10;
// How much harder each tower is than the one below it, and the most one thrown item
// can take from the player's 100 health (2.0.0, Russell's choices by ear: the growth
// was 2 and the damage reached 40 by tower three, 55 deep in a climb). Chaos tower
// floors use the same two.
const TOWER_GROWTH = 1.5;
const TOWER_DAMAGE_CAP = 25;
// How loud a thrown item's flight buzz is, against the rival's other sounds.
const TOWER_BUZZ_GAIN = 0.75;
// Lingering on a floor makes the rival hoard, on every tower: for every this many
// seconds on a floor without destroying it, it can hold one more item, up to
// TOWER_LINGER_MAX (or more where the tower already allows it). While hoarding it
// holds what it has until its arms are full and then throws the lot at once - or
// throws whatever it holds once TOWER_HOARD_PATIENCE seconds have passed since it
// last took one.
const TOWER_LINGER_STEP = 30.0;
const TOWER_LINGER_MAX = 5;
const TOWER_HOARD_PATIENCE = 12.0;
const BATTLE_AIM_PAN = 0.72;
export const TOWER_RIVAL_PACE = 0.8;      // web 5.0.0: the rival's speed, against the Windows game's (replaced in 5.1.0 by the numbers below)

// ------------------------------------------------------------------ the 5.1.0 rebalance
// Web 5.1.0 (Russell, 12 November 2026): Tower Mode and Chaos's tower floors scaled
// way back. Since the walking modes turn, the rival had been far faster than you
// even in tower one: it lunged at more than twice its speed in a race, every item
// you took made it 9% quicker (about double by the eighth), items were placed for a
// player walking straight at 9 units a second with no time to turn, and a throw
// flew faster than you walk behind a warning too short to turn and step aside. Now
// everything starts gentle and still grows every tower with no limit, so a climb
// always ends in the end. All of it is set on the rival when a Tower floor makes it
// (_towerTune); Ultimate Mode's tower areas make their own rivals from the same
// class and are not changed at all.
//
// The stage of the climb: towers done, plus how far through this one you are
// (tower one's first floor is 0, tower two's first floor is 1, and so on, rising
// steadily floor by floor). Every number below grows by its own rate per stage.
export const TOWER_WALK = 6.0;               // a steady walk, units a second: a step (3 units) every half second
export const TOWER_RUN = 14.0;               // a run: 280 steps a minute, 3 units each
// Web 5.1.1 (Russell, 12 November 2026): 5.1.0's rival (a third of a walk, 10% a
// tower) could always be beaten by running; 5.1.1's (9, two thirds of a run) was too
// fast. Web 5.1.2: just over a walk.
// Web 6.3.5 (Russell, 21 November 2026): "in the beginning they're way too fast ... slow them
// down a little bit but not too much like last time": 6.5, a little over a walk.
// Web 8.2.21 (Russell, 29 November 2026): "the enemies are so fast that you have no way of actually
// getting an item. I thought the enemies were capped at walking speed" - and he had climbed to
// floor 40, which "should not happen". The rival had no cap at all: 5% faster every tower without
// limit, 3% more for each of five items you took on a floor (about 9 to 10.5 units a second by
// floor 40), behind a head start that had shrunk to half a second, so the deep floors were only
// slow, lost race after lost race, and nothing ended a climb: there was no clock, and its throws
// stay slower than a run. His choices: the rival races at 6.5 for the whole climb, a true cap
// (taking items no longer makes it faster on its feet, only makes it throw more often); the head
// start never under one second; and Tower Mode gets a clock, a random time for every floor (see
// TOWER_FLOOR_TIME). The first two are Chaos's tower floors' as well; the clock there is Chaos's own.
// (8.2.24, Russell, the same evening, having been shown that the rival's running speed was already
// the same in every tower and that only its throwing still grew: "Slow down the enemy speed, the
// throwing is fine, don't touch that, but the enemy speed needs to go down slightly more." Now 6.0,
// exactly a steady walk, what he had taken the cap to be all along; it was 6.5. Tower Mode and
// Chaos's tower floors. The throws, the wind-up and the head start are as they were.)
// (8.2.25, Russell, minutes later: "Have the speed of the enemy at 5.5 and then keep it that way at
// 5.5." A little under a walk, on every floor of every tower, in Tower Mode and Chaos's tower floors.)
// (8.2.26, Russell, minutes later again: "Still way too fast, take the speed down to three." Half a
// walk. For the record: 2 was "far too slow" for him on 12 November (5.1.0), when the rival could
// always be beaten; but then there was no clock and it grew 10% a tower.)
export const RIVAL_RACE_START = 3.0;         // the rival racing for an item, on every floor of every tower: half a walk (6), far under a run (14)
export const RIVAL_RACE_GROWTH = 1.0;        // 8.2.21: no faster with the towers (it was 1.05: 5% every tower, no limit)
export const RIVAL_LUNGE = 2.2;              // how much faster it races than it circles (as before)
export const PICKUP_BOOST = 1.03;            // each item you take on a floor: 3% more often throwing (until 8.2.21, 3% faster too)...
export const PICKUP_BOOST_MOST = 5;          // ...at most five times (about 16%); a fresh rival starts calm again
export const ITEM_GUARD = 0;                 // web 5.1.1: no guard; the rival races you right to the item (5.1.0 kept off within two steps)
export const HEAD_START = [1.5, 0.2, 1.0];   // seconds before the rival races for each new item: tower one, less each tower, never under (8.2.21: 1 second; it was half a second)
// Tower Mode's clock (8.2.21, Russell, 29 November 2026: "each floor should have a random amount
// of time assigned to it, so for example, floor one might have two minutes, floor two could have
// one minute ... the time should be random and it's announced every floor"). Every floor is given
// a random time from the first to the second of these, in steps of the third, said with the floor
// ("Floor 2 of 5. 75 seconds."). The range is the same on every floor of every tower, while a
// rival needs more and more hits, so sooner or later a floor asks for more than its clock allows
// and the climb ends. Time not used is dropped: each floor starts with its own time only. The
// clock stops once the stairs appear and waits during the climb, as the chaos clock does on a
// chaos tower floor; when it runs out, the climb is over. Chaos's tower floors have no clock of
// their own.
// (8.2.25, Russell, the same evening: "two minutes is a bit too much time on a tower floor. 45
// seconds is good, same with one minute"; asked how the clock should work, and shown how long a
// floor takes at each tower, he chose a random 45 to 60 seconds: 45, 50, 55 or 60, tight for the
// whole climb. It was 45 to 120.)
// (8.2.28, Russell, the same evening, after playing it: "Make the tower mode clock a little bit
// tighter." Five seconds off both ends: 40, 45, 50 or 55. In the simulation of a climb
// (/home/claude/sim, the game's own rival) that ends a careful player's climb about two floors
// sooner, and leaves tower one as roomy as it was: a floor there takes 11 to 16 seconds.)
export const TOWER_FLOOR_TIME = [40, 55, 5];
export const ITEM_NEAR = [12.0, 30.0];       // a new item lies this far from you (World Survival Mode's), and at least 12 from the rival
export const THROW_SPEED_START = 5.0;        // units a second in tower one: slower than a walk, so walking away works
export const THROW_SPEED_GROWTH = 1.08;      // 8% faster every tower, no limit
export const THROW_EVERY_START = 7.0;        // seconds between throws in tower one
export const THROW_EVERY_GROWTH = 0.92;      // 8% more often every tower...
export const THROW_EVERY_LEAST = 0.6;        // ...never closer together than this
export const WINDUP = [1.5, 0.1, 0.85];      // the wind-up's warning: tower one, less each tower, never under (the old length)
// (8.4.23, Russell: floor 24, lost to the clock, never once hit.) The rival could only throw items it won,
// and racing at 3 it almost never won one, so it almost never threw. Now it has a supply of its own as well,
// its speed and its throwing rules unchanged: it starts every floor holding two items, and while it holds
// fewer than two it finds one more every 15 seconds in tower one, a second sooner each tower, never under 8.
// Tower Mode and Chaos's tower floors (Ultimate Mode's tower areas make their own rivals and keep theirs).
export const RIVAL_SUPPLY_START = 2;         // items in hand as a floor begins
export const RIVAL_SUPPLY_MOST = 2;          // its supply never fills its hands past this (items it wins still count)
export const RIVAL_SUPPLY_EVERY = [15.0, 1.0, 8.0];   // seconds: tower one, less each tower, never under
const AMBIENCE_CROSSFADE = 0.8;     // a new tower floor's air, seconds
// Chaos only: climbing from one chaos tower floor to the next, the new floor waits
// for the climb up the stairs (its own length, up to CHAOS_CLIMB_TIME_MAX).
const CHAOS_CLIMB_TIME = 0.8;
const CHAOS_CLIMB_TIME_MAX = 1.5;
// 5.2.0: after every climb up the stairs (tower floors, chaos, event levels and rooms),
// a short pause once the climb has finished before the next level starts. The air
// keeps playing; the clock waits.
export const CLIMB_PAUSE = 0.5;
// The chaos gap state (STATE_CHAOS_GAP), for when Chaos mode is ported.
const STATE_CHAOS_GAP = 'chaos_gap';

// The tower's drones (the desktop's TOWER_DRONES). The desktop's in-game names
// tower_amb_N play TOWER_DRONES[N % TOWER_DRONES.length].
export const TOWER_DRONES = ['tow_01_night_castle', 'tow_02_castle_storm', 'tow_03_howling_wind', 'tow_04_wind_lake',
  'tow_05_stormy_wind', 'tow_06_hissy_blizzard', 'tow_07_wind_underground', 'tow_08_polar_wind',
  'tow_09_concrete_hallway', 'tow_10_metallic', 'tow_11_wind_room_tone'];
const towerAmb = (n) => TOWER_DRONES[n % TOWER_DRONES.length];

const STATE = 'tower';

// ------------------------------------------------------------------ helpers
const rand = () => Math.random();   // (8.5.0) read afresh each time, so the Daily Challenge can seed it (js/daily.js)
const uniform = (a, b) => a + (b - a) * rand();
const randint = (a, b) => a + Math.floor(rand() * (b - a + 1));
const choice = (arr) => arr[Math.floor(rand() * arr.length)];
const radians = (d) => (d * Math.PI) / 180;
// Python's round(): halves go to the even number (round(2.5) is 2).
function pyRound(x) {
  const f = Math.floor(x);
  const diff = x - f;
  if (diff === 0.5) return f % 2 === 0 ? f : f + 1;
  return Math.round(x);
}

// (8.2.21) A floor's time, drawn at random: TOWER_FLOOR_TIME's least to its most, in its steps.
export function towerFloorTime(r = rand()) {
  const [least, most, step] = TOWER_FLOOR_TIME;
  const steps = Math.round((most - least) / step);
  return least + step * Math.min(steps, Math.floor(r * (steps + 1)));
}
// How a floor's time is said (10.0.12: in minutes and seconds, as every clock).
export function towerTimeWords(secs) {
  return spokenTime(secs);
}

function pointToSegment(x, y, a, b) {
  const [ax, ay] = a; const [bx, by] = b;
  const dx = bx - ax; const dy = by - ay;
  const span = dx * dx + dy * dy;
  const t = span <= 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / span));
  return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
}

// Enter's report (the desktop's _report). In chaos mode every report ends with the
// run's points.
function report(game, text) {
  text = text.replace(/\s+$/, '') + game._clockTail();   // phones have no T (8.2.21: Tower Mode has a clock too, each floor's own)
  if (game.chaosMode) text = text.replace(/\s+$/, '') + ` ${(game.chaosPoints || 0) + (game.islandPoints || 0)} points total.`;
  // (In a mode that turns, a report ends with the way you face: web 5.0.0.)
  game.tts.speak(text.replace(/\s+$/, '') + game._facingTail(), { interrupt: true });
}

// ------------------------------------------------------------------ things on a floor
// A throwable item lying somewhere on a tower floor.
export class TowerItem {
  constructor(playerPos, arena, minDist = 10.0, maxDist = null) {
    const [px, py] = playerPos;
    this.x = Math.max(-arena, Math.min(arena, px + arena * 0.7));
    this.y = Math.max(-arena, Math.min(arena, py + arena * 0.7));
    for (let i = 0; i < 300; i++) {
      const angle = uniform(0, 2 * Math.PI);
      const dist = uniform(Math.max(12.0, minDist), maxDist === null ? arena * 0.95 : Math.max(Math.max(12.0, minDist), maxDist));
      const tx = px + Math.cos(angle) * dist;
      const ty = py + Math.sin(angle) * dist;
      if (tx >= -arena && tx <= arena && ty >= -arena && ty <= arena && Math.hypot(tx - px, ty - py) >= minDist) {
        this.x = tx; this.y = ty;
        break;
      }
    }
    this.active = true;
    this.channel = null;
  }
}

// An item the rival has thrown, travelling toward where the player stood when it
// was released. Moving off that line is what dodges it.
export class TowerProjectile {
  constructor(x, y, target, speed) {
    this.x = x; this.y = y;
    const dx = target[0] - x;
    const dy = target[1] - y;
    const d = Math.hypot(dx, dy) || 1.0;
    this.vx = (dx / d) * speed;
    this.vy = (dy / d) * speed;
    // Long enough to reach where it was thrown at, and a little past.
    this.life = Math.max(3.5, d / Math.max(speed, 0.1) + 2.0);
    this.channel = null;
  }

  update(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life -= dt;
    return this.life > 0;
  }
}

// The rival guarding a tower floor. It does not attack by touch: it competes with
// the player for the same items and throws what it collects back at them.
export class TowerEnemy {
  constructor(playerPos, difficulty, soundIdx, arena, tower = 1, floor = 0) {
    // Which tower this rival is standing in: the ceilings lift with the tower, so a
    // deeper rival is genuinely worse rather than just longer.
    this.tower = Math.max(1, tower);
    const over = Math.max(0, this.tower - 5);   // how far past the last tower that had headroom
    this.soundIdx = soundIdx;
    this.soundName = 'obstacle_' + soundIdx;
    const [px, py] = playerPos;
    this.x = px >= 0 ? -arena : arena;
    this.y = py >= 0 ? -arena : arena;
    for (let i = 0; i < 500; i++) {
      const angle = uniform(0, 2 * Math.PI);
      const dist = uniform(12.0, arena * 0.95);
      const tx = px + Math.cos(angle) * dist;
      const ty = py + Math.sin(angle) * dist;
      if (tx >= -arena && tx <= arena && ty >= -arena && ty <= arena && Math.hypot(tx - px, ty - py) >= 10.0) {
        this.x = tx; this.y = ty;
        break;
      }
    }
    // Grows with the square root of difficulty, not in step with it: about 6 at the
    // top of tower one, 12 by tower five, 21 by tower eight.
    this.hitsNeeded = 1 + Math.trunc(1.6 * Math.sqrt(Math.max(1, difficulty)));
    // The first tower opens one hit at a time (Russell, 2.0.0): floor one's rival goes
    // down in one hit, floor two's in two, floor three's in three. A floor of tower
    // one never needs more hits than its number.
    if (this.tower === 1 && floor) this.hitsNeeded = Math.max(1, Math.min(this.hitsNeeded, Math.trunc(floor)));
    this.hitsTaken = 0;
    // Patrol speed climbs with difficulty; 2.0 lets a floor-one rival reposition, and
    // 8.4 stays short of the player's own pace (9.0) so races stay races.
    this.speed = Math.max(2.0, Math.min(5.5 + 0.4 * over, 8.4, 1.25 + difficulty * 0.055));
    // Empty handed: it has to win a race for every item it throws.
    this.items = 0;
    this.throwCd = Math.max(1.15 - 0.05 * over, 0.70, 4.5 - difficulty * 0.055);
    // Never shorter with depth: the help promises a throw is always dodgeable.
    this.windupLen = 0.85;
    this.throwSpeed = Math.min(22.0, 10.0 + difficulty * 0.3);
    this.cooldown = this.throwCd;
    this.winding = 0.0;
    // A head start for the player on a new floor, to hear where the item is.
    this.notice = 2.5;
    // After releasing a throw it cannot immediately snatch the next item.
    this.recover = 0.0;
    // Capacity: deeper rivals hoard more items and unleash them in one burst.
    this.capacity = 1 + Math.max(0, Math.min(4 + over, 9, Math.floor((difficulty - 30) / 20)));
    // What the tower itself allows; lingering can raise capacity above this.
    this.baseCapacity = this.capacity;
    this.floorTime = 0.0;
    this.sinceThrow = 0.0;
    // How many go out on ONE wind-up (distinct from capacity, how many it may hoard).
    this.volley = 1 + Math.max(0, Math.min(2, Math.floor((difficulty - 30) / 45)));
    this.volleySize = 0;
    // Set when this wind-up is emptying the whole stockpile.
    this.dumping = false;
    // Gap between items inside a burst: only enough for the ear to count them.
    this.burstGap = 0.08;
    this.pending = 0;
    this.shotTimer = 0.0;
    // Where the player stood when the wind-up began; every item of a burst is
    // committed to that spot, fanned out round it (see volleySpread).
    this.aim = null;
    // The rival watches the player stockpile: every pickup on this floor makes it
    // quicker and throw more often, up to a ceiling; it resets on the next floor.
    this.baseSpeed = this.speed;
    this.baseThrowCd = this.throwCd;
    this.alert = 0;
    this.alertCap = Math.max(8, Math.floor(this.hitsNeeded / 2));
    // Which way it circles the player, and when it next switches.
    this.orbit = choice([-1.0, 1.0]);
    this.orbitTimer = uniform(2.5, 5.0);
    this.channel = null;
  }

  registerPlayerPickup() {
    // A Tower floor's rival (web 5.1.0) has its own, gentler boost (boost, boostMost:
    // see _towerTune); Ultimate Mode's keeps the old one.
    if (this.boost) {
      if (this.alert >= this.boostMost) return;
      this.alert += 1;
      // (8.2.21: it throws more often; it is no faster on its feet. Its race speed is a true cap.)
      this.throwCd = Math.min(this.baseThrowCd, Math.max(THROW_EVERY_LEAST, this.baseThrowCd / Math.pow(this.boost, this.alert)));
      return;
    }
    if (this.alert >= this.alertCap) return;
    this.alert += 1;
    // Alertness only ever makes the rival quicker.
    this.speed = Math.max(this.baseSpeed, Math.min(8.8 * (this.pace || 1), this.baseSpeed * Math.pow(1.09, this.alert)));
    this.throwCd = Math.min(this.baseThrowCd, Math.max(0.9, this.baseThrowCd * Math.pow(0.93, this.alert)));
    // (Never touches this.channel: escalation is a movement and timing change only.)
  }

  // Whether the item is guarded from this rival: within its guard distance of the
  // player (a Tower floor's rival, web 5.1.0; Ultimate's has no guard).
  guarded(playerPos, itemPos) {
    return !!(this.guard && itemPos && Math.hypot(itemPos[0] - playerPos[0], itemPos[1] - playerPos[1]) < this.guard);
  }

  // True once lingering has raised what it can hold above the tower's own.
  get hoarding() { return this.capacity > this.baseCapacity; }

  update(playerPos, itemPos, arena, dt) {
    // Time on this floor, and time since its last throw. See TOWER_LINGER_STEP.
    this.floorTime += dt;
    this.sinceThrow += dt;
    const extra = Math.trunc(Math.floor(this.floorTime / TOWER_LINGER_STEP));
    this.capacity = Math.min(this.baseCapacity + extra, Math.max(TOWER_LINGER_MAX, this.baseCapacity));
    if (this.notice > 0) this.notice -= dt;
    if (this.recover > 0) this.recover -= dt;

    // It never charges the player. Empty handed it races them for the item on the
    // floor; holding something it keeps its distance and lines up a throw.
    const seeking = (this.items < this.capacity && itemPos !== null
      && this.notice <= 0 && this.recover <= 0 && this.winding <= 0 && this.pending <= 0
      && !this.guarded(playerPos, itemPos));
    let tx; let ty;
    if (seeking) {
      [tx, ty] = itemPos;
    } else {
      const dx = this.x - playerPos[0];
      const dy = this.y - playerPos[1];
      const d = Math.hypot(dx, dy) || 1.0;
      this.orbitTimer -= dt;
      if (this.orbitTimer <= 0) {
        this.orbit = -this.orbit;
        this.orbitTimer = uniform(2.5, 5.0);
      }
      // A radial move blended with a lateral one, then normalised.
      const ux = dx / d; const uy = dy / d;   // points from player toward rival
      const sx = -uy; const sy = ux;          // tangent, straight around the player
      let rad; let lat;
      if (d < 14.0) { rad = 1.0; lat = 0.35; }          // too close: back off, curving
      else if (d > 24.0) { rad = -1.0; lat = 0.35; }    // too far: close in, curving
      else { rad = 0.0; lat = 1.0; }                     // in range: circle
      const mvx = ux * rad + sx * this.orbit * lat;
      const mvy = uy * rad + sy * this.orbit * lat;
      const mlen = Math.hypot(mvx, mvy) || 1.0;
      tx = this.x + (mvx / mlen) * 10.0;
      ty = this.y + (mvy / mlen) * 10.0;
    }
    // It lunges when contesting an item, so a race is genuinely losable.
    const pace = this.speed * (seeking ? (this.lunge || 2.2) : 1.0);
    const mx = tx - this.x; const my = ty - this.y;
    const md = Math.hypot(mx, my);
    if (md > 0.4) {
      this.x += (mx / md) * pace * dt;
      this.y += (my / md) * pace * dt;
    }
    this.x = Math.max(-arena, Math.min(arena, this.x));
    this.y = Math.max(-arena, Math.min(arena, this.y));
    return Math.hypot(playerPos[0] - this.x, playerPos[1] - this.y);
  }
}

// Angular offsets, in radians, for the items in one volley. Nine degrees between
// items: a fan is escapable but a flinch is not enough. Wider dumps get a tighter
// angle so the fan stays a thing you outrun.
export function volleySpread(count) {
  if (count <= 1) return [0.0];
  const step = radians(count <= 3 ? 9.0 : Math.max(3.2, 27.0 / count));
  const mid = (count - 1) / 2.0;
  return [...Array(count).keys()].map((i) => (i - mid) * step);
}

// ------------------------------------------------------------------ the game's tower methods
const mixin = {
  // A random drone for a new tower floor - never the one just played, so the air
  // changing still means you have moved on (the desktop's _pick_amb('tower')). The
  // one after it is picked at the same moment and decoded ahead, as game.js does
  // for its own banks. A drone the chaos elevator already chose is used instead.
  _towerPrepareUpcoming(current) {
    const n = TOWER_DRONES.length;
    const idx = choice([...Array(n).keys()].filter((i) => i !== current));
    this.upcoming.tower = idx;
    this.audio.prepare(TOWER_DRONES[idx], 'next:tower');
  },

  _towerPickAmb() {
    const pending = this.ambPending || {};
    if ('tower' in pending) { const i = pending.tower; delete pending.tower; return i; }
    const last = this.ambLast.tower;
    let idx = this.upcoming.tower;
    if (idx === undefined || idx === last) idx = choice([...Array(TOWER_DRONES.length).keys()].filter((i) => i !== last));
    this.ambLast.tower = idx;
    this._towerPrepareUpcoming(idx);
    return idx;
  },

  startTower() {
    this.state = STATE;
    this._syncRoom();
    this.resetGameState();
    this.state = STATE;
    this._wake(true);

    if (this.ambienceChannel) this.ambienceChannel.stop();
    if (this.beatChannel) this.beatChannel.stop();

    // Roomier than a duelling pit - the player has to cross it to fetch items.
    this.arenaLimit = 35.0;
    this.towerNumber = 1;
    this.towerHeight = randint(TOWER_FLOORS_MIN, TOWER_FLOORS_MAX);
    this.towerFloor = 1;
    // (8.2.21: every floor has its own clock, set as the floor is: _towerStartClock.)
    this.towerMaxHp = this._lbHealth(this.towerMaxHp);     // (8.9.0: the weekly winner's reward; unchanged for everyone else)
    this.towerHp = this.towerMaxHp;
    this.towerItems = 2;
    this.level = 0;  // tower score counts floors actually COMPLETED

    this.tts.speak('Tower Mode.', { interrupt: true });
    this._setupTowerFloor();
  },

  _setupTowerFloor() {
    if (this.chaosMode) this.chaosTowerStep = this._chaosStep();     // (10.0.21: a Chaos floor keeps the step it began with; _towerAt)
    // The old floor's air fades out under the new floor's: taken out of the
    // registry first, so stopping the floor's loops does not cut it.
    const oldAir = this.towerLoops.ambience || null;
    delete this.towerLoops.ambience;
    if (oldAir) oldAir.fadeout(AMBIENCE_CROSSFADE * 1000);
    this._towerStopLoops();
    if (this.towerEnemy && this.towerEnemy.channel) this.towerEnemy.channel.stop();
    this.towerEnemy = null;
    if (this.towerStairsChannel) {
      this.towerStairsChannel.stop();
      this.towerStairsChannel = null;
    }
    this.towerStairsActive = false;
    if (this.towerItem && this.towerItem.channel) this.towerItem.channel.stop();
    this.towerItem = null;
    if (this.towerCredit && this.towerCredit.channel) this.towerCredit.channel.stop();
    this.towerCredit = null;
    this._towerClearProjectiles();
    if (this.ambienceChannel && this.ambienceChannel !== oldAir) this.ambienceChannel.stop();

    // Its own drones, so no floor sounds like a battle.
    const ambIdx = this._towerPickAmb();
    const adopt = this.chaosAdopt;
    this.chaosAdopt = null;
    if (adopt && adopt[0] === towerAmb(ambIdx)) {
      // The elevator ride up out of an island already faded this floor's air in.
      this.ambienceChannel = adopt[1];
      this.towerLoops.ambience = adopt[1];
    } else {
      this.ambienceChannel = this._towerLoop('ambience', towerAmb(ambIdx), 0.8, AMBIENCE_CROSSFADE * 1000);
    }

    this.playerPos = [0.0, 0.0];
    this.playerFacing = [0, -1];
    // Health and items deliberately PERSIST between floors. Nothing restores them
    // except a health potion.
    this.towerHitCooldown = 0.0;
    // (In chaos the warning belongs to the run's one health bar, not to the floor.)
    if (!this.chaosMode) this.towerLowWarned = false;

    const enemy = new TowerEnemy(this.playerPos, this._towerDifficulty(), randint(0, 9), this.arenaLimit, this._towerAt().n, this._towerAt().f);
    // Web 5.1.0: its speed and its throws are the rebalance's (see the top of the file).
    this._towerTune(enemy);
    enemy.channel = this._towerLoop('rival', enemy.soundName);
    this.towerEnemy = enemy;
    this._towerSpawnItem();

    // Each new floor is announced in tower mode itself, but not in chaos; and with it (8.2.21)
    // the time the floor is given.
    if (!this.chaosMode) {
      const secs = this._towerStartClock();
      this.tts.speak(`Floor ${this.towerFloor} of ${this.towerHeight}. ${towerTimeWords(secs)}.`, { interrupt: false });
    }
  },

  // (8.2.21) Tower Mode's clock for a new floor: a random time (TOWER_FLOOR_TIME), whatever was
  // left of the floor below's. Returns the seconds.
  _towerStartClock() {
    const secs = this._dailyClock(towerFloorTime());     // (8.5.0, 8.5.4: a Daily Challenge's gold bonus and Short Clock twist, on the first floor)
    this.timeLeft = secs;
    this.lastBeepSecond = -1;
    return secs;
  },

  // (8.2.21) Whether Tower Mode's clock is running: only while the floor's rival stands. Once the
  // stairs appear it has stopped (and it waits during the climb: _climbHoldUpdate).
  _towerClockRuns() {
    return !this.chaosMode && !!this.towerEnemy && !this.towerStairsActive;
  },

  updateTowerMode(dt) {
    if (this.isPaused) return;
    if (this._climbHoldUpdate(dt)) return;     // 5.2.0: climbing to the next floor
    // Chaos runs one clock across every kind of level.
    if (this.chaosMode && this._advanceTimer(dt)) return;
    // (8.2.21) Tower Mode's own: the floor's clock, while its rival stands.
    if (this._towerClockRuns() && this._advanceTimer(dt)) return;
    if (this.chaosMode && this.timeCredit) this._updateTimeCredit();

    // Brief grace period after being struck, so hits can never chain.
    if (this.towerHitCooldown > 0) this.towerHitCooldown -= dt;

    const enemy = this.towerEnemy;
    if (enemy) {
      const itemPos = this.towerItem ? [this.towerItem.x, this.towerItem.y] : null;
      enemy.update(this.playerPos, itemPos, this.arenaLimit, dt);
      const [left, right] = this._towerBeaconLevels([enemy.x, enemy.y]);
      // Re-pan through the loop registry: the authoritative handle on what loops.
      const rivalCh = this.towerLoops.rival || enemy.channel;
      if (rivalCh) rivalCh.setVolume(left, right, this._behind([enemy.x, enemy.y]));
      // The race for the floor's single item. Whoever arrives first takes it.
      if (this.towerItem && enemy.items < enemy.capacity && enemy.winding <= 0
          && enemy.recover <= 0 && enemy.notice <= 0 && enemy.pending <= 0
          && !enemy.guarded(this.playerPos, [this.towerItem.x, this.towerItem.y])) {
        // 1.2 rather than the player's 3.0: the rival has to arrive at the item.
        if (Math.hypot(this.towerItem.x - enemy.x, this.towerItem.y - enemy.y) < 1.2) {
          enemy.items += 1;
          // A hoarder that is still winning races keeps on hoarding.
          enemy.sinceThrow = 0.0;
          const gx = this.towerItem.x; const gy = this.towerItem.y;
          this._towerStopLoop('item');
          this.towerItem = null;
          // Panned at the spot it was taken from.
          const [gl, gr] = this._towerBeaconLevels([gx, gy]);
          const gch = this.audio.play('enemy_grab');
          if (gch) gch.setVolume(gl, gr, this._behind([gx, gy]));
          this._towerSpawnItem();
        }
      }
      // (8.4.23) Its own supply: while it holds fewer than two and is not mid-throw, it finds one
      // more every so often, heard as the same snatch it makes winning a race, from where it stands.
      if (enemy.supplyEvery && enemy.items < RIVAL_SUPPLY_MOST && enemy.winding <= 0 && enemy.pending <= 0) {
        enemy.supplyIn -= dt;
        if (enemy.supplyIn <= 0) {
          enemy.items += 1;
          enemy.supplyIn = enemy.supplyEvery;
          const sch = this.audio.play('enemy_grab');
          if (sch) sch.setVolume(left, right, this._behind([enemy.x, enemy.y]));
        }
      }
      // Wind up, then release. The wind-up is the player's cue to move.
      if (enemy.winding > 0) {
        enemy.winding -= dt;
        if (enemy.winding <= 0) {
          // One wind-up releases one volley, not the whole stockpile.
          enemy.pending = Math.max(1, Math.min(enemy.volleySize, enemy.items));
          enemy.shotTimer = 0.0;
        }
      } else if (enemy.pending > 0) {
        enemy.shotTimer -= dt;
        if (enemy.shotTimer <= 0) {
          enemy.items -= 1;
          enemy.pending -= 1;
          // Every item is committed to where the player stood when the wind-up
          // began, rotated off that line by its place in the fan.
          let target = enemy.aim !== null ? enemy.aim : [...this.playerPos];
          const total = Math.max(1, enemy.volleySize);
          const offsets = volleySpread(total);
          const idx = Math.min(offsets.length - 1, total - 1 - enemy.pending);
          const ang = offsets[idx];
          const tdx = target[0] - enemy.x; const tdy = target[1] - enemy.y;
          const ca = Math.cos(ang); const sa = Math.sin(ang);
          target = [enemy.x + tdx * ca - tdy * sa, enemy.y + tdx * sa + tdy * ca];
          const shot = new TowerProjectile(enemy.x, enemy.y, target, enemy.throwSpeed);
          // The throw itself: the same sound as the player's own, from the rival.
          const tch = this.audio.play('item_throw', { at: [enemy.x, enemy.y] });
          if (tch) tch.setVolume(left, right);
          // Then the item buzzes as it flies, until it has passed you.
          shot.channel = this.audio.play('item_buzz', { loops: -1, volume: 0.0 });
          this.towerProjectiles.push(shot);
          enemy.shotTimer = enemy.burstGap;
          if (enemy.pending <= 0) {
            // Surviving a dump earns real breathing room.
            const wasDump = enemy.dumping;
            enemy.aim = null;
            enemy.volleySize = 0;
            enemy.dumping = false;
            enemy.cooldown = enemy.throwCd * (wasDump ? 2.2 : 1.0);
            enemy.recover = wasDump ? 2.6 : 1.2;
            enemy.sinceThrow = 0.0;
          }
        }
      } else if (enemy.items > 0 && enemy.hoarding && enemy.items < enemy.capacity
          && enemy.sinceThrow < TOWER_HOARD_PATIENCE) {
        // Hoarding: it holds what it has and goes on racing you for more.
      } else if (enemy.items > 0) {
        enemy.cooldown -= dt;
        if (enemy.hoarding) enemy.cooldown = 0.0;
        if (enemy.cooldown <= 0) {
          // A rival that has filled its arms throws the lot.
          enemy.dumping = ((enemy.capacity > 1 && enemy.items >= enemy.capacity)
            || (enemy.hoarding && enemy.items > 1));
          // A dump gets a much longer wind-up.
          enemy.winding = enemy.windupLen * (enemy.dumping ? 1.9 : 1.0);
          if (enemy.dumping) enemy.winding = Math.max(0.9, enemy.winding);
          // The WHOLE volley commits to this spot.
          enemy.aim = [...this.playerPos];
          enemy.volleySize = enemy.dumping ? enemy.items : Math.min(enemy.volley, enemy.items);
          // The warning states the size of what is coming.
          let name;
          if (enemy.dumping && enemy.volleySize >= 3) name = 'enemy_windup_full';
          else if (enemy.volleySize <= 1) name = 'enemy_windup';
          else name = `enemy_windup_${Math.min(3, enemy.volleySize)}`;
          const ch = this.audio.play(name);
          if (ch) ch.setVolume(left, right, this._behind([enemy.x, enemy.y]));
          enemy.windupVoice = ch;     // (10.0.21: kept, so that it stops with the rival; throwTowerItem)
        }
      }
    }

    // Thrown items in flight. They travel to where the player WAS.
    for (const shot of [...this.towerProjectiles]) {
      const was = [shot.x, shot.y];
      const alive = shot.update(dt);
      const lv = this._towerBeaconLevels([shot.x, shot.y]);
      const pl = lv[0]; const pr = lv[1];
      // Judged along the whole way it flew this frame.
      const pd = Math.min(lv[2], pointToSegment(this.playerPos[0], this.playerPos[1], was, [shot.x, shot.y]));
      // The flight buzz follows the item, and stops for good once it is past you.
      const passed = (this.playerPos[0] - shot.x) * shot.vx + (this.playerPos[1] - shot.y) * shot.vy < 0;
      if (shot.channel) {
        if (passed) {
          shot.channel.stop();
          shot.channel = null;
        } else {
          shot.channel.setVolume(pl * TOWER_BUZZ_GAIN, pr * TOWER_BUZZ_GAIN, this._behind([shot.x, shot.y]));
        }
      }
      const hit = pd < 2.2 && this.towerHitCooldown <= 0;
      const atWall = Math.abs(shot.x) > this.arenaLimit + 0.5 || Math.abs(shot.y) > this.arenaLimit + 0.5;
      // (10.0.22, Russell, 24 December 2026: "Harmless once past".) Its buzz has stopped, which is how a miss sounds, so it
      // is gone: it flew on in silence for two seconds more, and stepping back into its line cost you a hit with no warning.
      const spent = !alive || passed;
      if (hit || atWall || spent) {
        if (shot.channel) shot.channel.stop();
        this.towerProjectiles.splice(this.towerProjectiles.indexOf(shot), 1);
        if (hit) {
          this.towerHp -= this._towerHitDamage();
          this.towerHitCooldown = 1.0;
          this.audio.play('player_hit');
          if (this.towerHp <= 0) {
            this.towerHp = 0;
            this._towerDefeat();
            return;
          }
          const low = Math.max(35, 2 * this._towerHitDamage());
          // In chaos the run's one health bar warns with the voice too (web 6.3.0).
          if (this.chaosMode) this._chaosLowCheck(low);
          else if (this.towerHp <= low && !this.towerLowWarned) {
            this.towerLowWarned = true;
            this.audio.play('health_low');
            this.tts.speak(`Health low. ${this.towerHp}.`, { interrupt: true });
          }
        }
      }
    }

    if (this.towerItem) {
      const [left, right, dist] = this._towerBeaconLevels([this.towerItem.x, this.towerItem.y]);
      if (this.towerItem.channel) this.towerItem.channel.setVolume(left, right, this._behind([this.towerItem.x, this.towerItem.y]));
      if (dist < 3.0) {
        this.towerItems += 1;
        this.audio.play('ammo');
        this._towerStopLoop('item');
        this.towerItem = null;
        // A fresh item always appears while the enemy lives, but the rival notices
        // the stockpiling and presses harder each time.
        if (this.towerEnemy) {
          this.towerEnemy.registerPlayerPickup();
          this._towerSpawnItem();
        }
      }
    }

    if (this.towerCredit) {
      const [left, right, dist] = this._towerBeaconLevels([this.towerCredit.x, this.towerCredit.y]);
      if (this.towerCredit.channel) this.towerCredit.channel.setVolume(left, right, this._behind([this.towerCredit.x, this.towerCredit.y]));
      if (dist < 3.0) {
        // (10.0.15) Its health on top of what you have, even over 100, as World Survival Mode's credits.
        const n = this.towerCredit.value;
        this.towerHp += n;
        if (this.towerHp > Math.max(35, 2 * this._towerHitDamage())) this.towerLowWarned = false;
        this._towerStopLoop('health');
        this.towerCredit = null;
        this.audio.play(creditCoins(n, HEALTH_CREDITS));
        this.tts.speak(`${n} health.`, { interrupt: true });
      }
    }

    this._towerProximityBeep();

    if (this.towerStairsActive) {
      const [left, right, dist] = this._towerBeaconLevels(this.towerStairsPos);
      if (this.towerStairsChannel) this.towerStairsChannel.setVolume(left, right, this._behind(this.towerStairsPos));
      if (dist < 3.0) this._towerNextFloor();
    }
  },

  // Volume spans exactly the arena's corner-to-corner distance: 1.0 underfoot down
  // to 0.2 far away.
  _towerBeaconLevels(target) {
    const dx = target[0] - this.playerPos[0];
    const dy = target[1] - this.playerPos[1];
    const dist = Math.hypot(dx, dy);
    const span = this.arenaLimit * 2.84;  // corner to corner
    const vol = 1.0 - 0.8 * Math.min(1.0, dist / span);
    const pan = dist > 0 ? dx / dist : 0.0;
    return [vol * (1.0 - Math.max(0.0, pan)), vol * (1.0 - Math.max(0.0, -pan)), dist];
  },

  // A beep that rises in pitch and quickens on approach, for the two things that
  // are hard to home in on: the item while the rival lives, and a floor's credit.
  // The staircase deliberately gets none.
  _towerProximityBeep() {
    let target;
    if (this.towerCredit) target = [this.towerCredit.x, this.towerCredit.y];
    else if (this.towerItem) target = [this.towerItem.x, this.towerItem.y];
    else return;
    const [left, right, dist] = this._towerBeaconLevels(target);
    const interval = Math.max(0.14, Math.min(1.2, dist * 0.035));
    const now = performance.now() / 1000;
    if (now - this.towerBeepTime > interval) {
      const pitchIdx = Math.max(0, Math.min(19, 19 - Math.trunc(dist / 3.0)));
      const chan = this.audio.play(`prox_${pitchIdx}`);
      if (chan) chan.setVolume(left * 0.45, right * 0.45, this._behind(target));
      this.towerBeepTime = now;
    }
  },

  // ---------------------------------------------------------------- the 5.1.0 rebalance
  // The stage of the climb: towers done, plus the share of this one climbed.
  _towerStage() {
    const { n, h, f } = this._towerAt();     // (9.1.32: in Chaos by the time played)
    return Math.max(0, (n - 1) + (Math.max(1, f) - 1) / Math.max(1, h || 1));
  },

  // (8.4.23) Seconds between the items the rival finds for itself: by tower, not by floor.
  _towerSupplyEvery() {
    const n = Math.max(1, this._towerAt().n || 1);
    return Math.max(RIVAL_SUPPLY_EVERY[2], RIVAL_SUPPLY_EVERY[0] - RIVAL_SUPPLY_EVERY[1] * (n - 1));
  },

  // Seconds before the rival races for a new item.
  _towerHeadStart() {
    return Math.max(HEAD_START[2], HEAD_START[0] - HEAD_START[1] * Math.floor(this._towerStage()));
  },

  // A Tower floor's rival, set to the rebalance: its race speed (circling at
  // RIVAL_LUNGE times less), the boost each pickup gives it, the guard round the
  // item near you, and its throws. Hits needed, hoarding, bursts and damage still
  // follow the tower's difficulty as before.
  _towerTune(enemy) {
    const st = this._towerStage();
    const race = RIVAL_RACE_START * Math.pow(RIVAL_RACE_GROWTH, st);
    enemy.lunge = RIVAL_LUNGE;
    enemy.speed = enemy.baseSpeed = race / RIVAL_LUNGE;
    enemy.pace = 1;
    enemy.boost = PICKUP_BOOST;
    enemy.boostMost = PICKUP_BOOST_MOST;
    enemy.guard = ITEM_GUARD;
    enemy.throwSpeed = THROW_SPEED_START * Math.pow(THROW_SPEED_GROWTH, st);
    enemy.throwCd = enemy.baseThrowCd = Math.max(THROW_EVERY_LEAST, THROW_EVERY_START * Math.pow(THROW_EVERY_GROWTH, st));
    enemy.cooldown = enemy.throwCd;
    enemy.windupLen = Math.max(WINDUP[2], WINDUP[0] - WINDUP[1] * Math.floor(st));
    // (8.4.23) Its own supply.
    enemy.items = RIVAL_SUPPLY_START;
    enemy.supplyEvery = this._towerSupplyEvery();
    enemy.supplyIn = enemy.supplyEvery;
    return enemy;
  },

  // Damage one thrown item does. Twelve on
  // the first floor, three more for every four points of difficulty, never more than
  // TOWER_DAMAGE_CAP (2.0.0): four clean hits from full health at the hardest.
  _towerHitDamage() {
    return Math.min(TOWER_DAMAGE_CAP, 12 + Math.floor(this._towerDifficulty() / 4) * 3);
  },

  // Difficulty for the current floor. Each tower ends at exactly TOWER_GROWTH times
  // the difficulty the previous one ended at (10, 15, 22.5, 34, 51 ...), driven by
  // how far THROUGH the tower you are, whatever its height.
  // (9.1.32, Russell) Where on the climb a floor counts as being, for its rival. In Chaos not by the run's own climb,
  // which goes on for its bonus items, but by the time played, as every kind of level there (chaos.js _chaosStep): a
  // floor for each step, five to a tower.
  _towerAt() {
    if (!this.chaosMode) return { n: this.towerNumber, h: Math.max(1, this.towerHeight), f: this.towerFloor };
    // (10.0.21, the bug hunt) The step the floor began with (_setupTowerFloor), as the Help says of every level:
    // read live, a throw's damage and the rival's head start changed in the middle of a floor at a two-minute mark.
    const s = (this.chaosTowerStep || this._chaosStep()) - 1;
    return { n: 1 + Math.floor(s / 5), h: 5, f: 1 + (s % 5) };
  },

  _towerDifficulty() {
    const { n, h, f } = this._towerAt();
    const progress = Math.min(1.0, f / h);
    const prevEnd = n <= 1 ? 0 : 10 * (TOWER_GROWTH ** (n - 2));
    const thisEnd = 10 * (TOWER_GROWTH ** (n - 1));
    return Math.max(1, Math.trunc(pyRound(prevEnd + progress * (thisEnd - prevEnd))));
  },

  // Every looping sound tower mode starts is registered under a tag, so it can
  // always be stopped by name. Re-using a tag stops the previous holder first.
  // (The desktop also remembers each tag's sound, so a pygame channel since handed
  // to another sound is never stopped by a stale handle. A Voice here is never
  // reused, so stopping it is always safe.)
  _towerLoop(tag, name, volume = 1.0, fadeMs = 0) {
    this._towerStopLoop(tag);
    const ch = this.audio.play(name, { loops: -1, volume, fadeMs });
    if (ch) this.towerLoops[tag] = ch;
    return ch;
  },

  _towerStopLoop(tag) {
    const ch = (this.towerLoops || {})[tag];
    if (this.towerLoops) delete this.towerLoops[tag];
    if (ch) ch.stop();
  },

  _towerStopLoops() {
    for (const ch of Object.values(this.towerLoops || {})) ch.stop();
    this.towerLoops = {};
  },

  _towerClearProjectiles() {
    for (const shot of this.towerProjectiles || []) if (shot.channel) shot.channel.stop();
    if (this.towerProjectiles) this.towerProjectiles.length = 0;
  },

  _towerSpawnItem() {
    if (this.towerItem && this.towerItem.channel) this.towerItem.channel.stop();
    const enemy = this.towerEnemy;
    let item = null;
    if (enemy) {
      // Web 5.1.0: 12 to 30 units from you, as in Ultimate Mode, and never at the
      // rival's feet. (Until then each item was placed to make the race nearly
      // even for a player walking straight at TOWER_PLAYER_PACE, which put it close
      // to the rival, and cancelled out any change to the rival's speed.)
      for (let i = 0; i < 80 && item === null; i++) {
        const cand = new TowerItem(this.playerPos, this.arenaLimit, ITEM_NEAR[0], ITEM_NEAR[1]);
        const pD = Math.hypot(cand.x - this.playerPos[0], cand.y - this.playerPos[1]);
        if (pD >= ITEM_NEAR[0] && pD <= ITEM_NEAR[1] + 0.01 && Math.hypot(cand.x - enemy.x, cand.y - enemy.y) >= 12.0) item = cand;
      }
      // A head start on every new item, not only at the start of a floor.
      // (5.2.0 fix, Russell 18 November 2026) exactly the rule's head start, the first
      // item of a floor included: the rival's own 2.5 s wait used to win for it.
      enemy.notice = this._towerHeadStart();
    }
    if (item === null) item = new TowerItem(this.playerPos, this.arenaLimit);
    item.channel = this._towerLoop('item', 'item_beacon');
    this.towerItem = item;
  },

  throwTowerItem() {
    // The floor is won - nothing left to throw at, climb.
    if (this.towerStairsActive) {
      this.audio.play('empty_click');
      return;
    }
    const enemy = this.towerEnemy;
    if (!enemy) return;
    if (this.towerItems <= 0) {
      // No words: the empty click says it.
      this.audio.play('empty_click');
      return;
    }
    const dx = enemy.x - this.playerPos[0];
    const dy = enemy.y - this.playerPos[1];
    const dist = Math.hypot(dx, dy);
    if (dist === 0) return;   // the very same spot: nothing thrown, nothing spent
    this.towerItems -= 1;
    this.audio.play('item_throw');
    // The same aiming rule, and the same band, as battle mode: centred ahead of
    // you or directly behind, by the way you face (web 5.0.0).
    const pan = this._rel([enemy.x, enemy.y])[0] / dist;
    if (Math.abs(pan) < BATTLE_AIM_PAN) {
      enemy.hitsTaken += 1;
      if (enemy.hitsTaken >= enemy.hitsNeeded) {
        // By tag, so the rival's loop can never outlive it.
        this._towerStopLoop('rival');
        enemy.channel = null;
        // (10.0.21, the bug hunt) Its wind-up, the warning of a throw, played on to its end after it fell, as if a throw were still coming.
        if (enemy.windupVoice && enemy.windupVoice.busy) enemy.windupVoice.fadeout(60);
        this.towerEnemy = null;
        this._towerStopLoop('item');
        this.towerItem = null;
        this._towerClearProjectiles();
        this._later(Math.min(0.5, dist * 0.015), 'explosion', [enemy.x, enemy.y]);
        this._towerSpawnStairs();
      } else {
        // No speech - the impact sound says it landed.
        this._later(Math.min(0.4, dist * 0.012), 'enemy_hit', [enemy.x, enemy.y]);
      }
    }
  },

  _towerSpawnStairs() {
    this.towerStairsActive = true;
    const a = this.arenaLimit;
    let sx = this.playerPos[0] >= 0 ? -a : a;
    let sy = this.playerPos[1] >= 0 ? -a : a;
    for (let i = 0; i < 300; i++) {
      const tx = uniform(-a, a);
      const ty = uniform(-a, a);
      if (Math.hypot(tx - this.playerPos[0], ty - this.playerPos[1]) >= a * 0.8) { sx = tx; sy = ty; break; }
    }
    // (10.0.15, Russell, 23 December 2026: credits of 5, 10 or 15 health "instead of potions".) One on every floor of Tower Mode, once
    // the rival is down. Until then a potion, a full heal, came on three floors in ten when you were within two hits of the end.
    // None in Chaos, whose credits are time and have the same beacons.
    if (!this.chaosMode) {
      // (10.0.21, the bug hunt) Kept apart from the stairs: about one floor in 500 had the credit beside them, and the stairs
      // took you before you reached it ("you can always afford the walk").
      let credit = new TowerItem(this.playerPos, a, a * 0.8);
      for (let i = 0; i < 20 && Math.hypot(credit.x - sx, credit.y - sy) < 10.0; i++) credit = new TowerItem(this.playerPos, a, a * 0.8);
      credit.value = pickHealthCredit(rand());
      credit.channel = this._towerLoop('health', creditBeacon(credit.value, HEALTH_CREDITS));
      this.towerCredit = credit;
    }
    this.towerStairsPos = [sx, sy];
    // No announcement: the explosion and the rising stair signal carry it.
    this.towerStairsChannel = this._towerLoop('stairs', 'stairs_beacon');
  },

  _towerNextFloor() {
    this._towerStopLoop('stairs');
    this.towerStairsChannel = null;
    this.towerStairsActive = false;
    let climb = null;
    if (this.chaosMode) {
      // In chaos, what comes next is chosen here, on the stairs. 5.2.0: the climb is
      // heard every time you take the stairs, whatever comes next (it used to play
      // only when it led up to another tower floor); the next level waits for it.
      this.chaosNext = this._chaosPickNext();
      climb = this.audio.play('stairs_climb');
    } else {
      this.audio.play('stairs_climb');
    }
    if (!this.chaosMode) this.level += 1;  // total floors climbed - this is the tower score

    if (this.towerFloor >= this.towerHeight) {
      const completed = this.towerNumber;
      this.towerNumber += 1;
      this.towerHeight = randint(TOWER_FLOORS_MIN, TOWER_FLOORS_MAX);
      this.towerFloor = 1;
      // Enough items to bring down roughly two of the rivals on the tower being
      // entered; no cap, so it doubles with the difficulty.
      const reward = 2 * (1 + Math.trunc(1.6 * Math.sqrt(Math.max(1, this._towerDifficulty()))));
      this.towerItems += reward;
      this.audio.play('ammo');
      if (!this.chaosMode) this.tts.speak(`Tower ${completed} complete. ${reward} bonus items.`, { interrupt: true });
    } else {
      this.towerFloor += 1;
    }

    if (this.chaosMode) {
      // One floor is one chaos level. The next level, whatever it is, waits for the climb.
      // 5.2.0 fix: the floor's air keeps playing through the climb and the wait after
      // it, as in Tower Mode (_chaosBeginGap spares it), and fades out under the next
      // level's air when that level begins.
      this.chaosClimbAir = this.ambienceChannel;
      this.nextLevel();
      this.chaosClimbAir = null;
      if (this.state === STATE_CHAOS_GAP && climb) {
        this.chaosGap = Math.max(this.chaosGap, this.climbLength() + CLIMB_PAUSE);
        this.chaosClimb = climb;
      }
      return;
    }
    // 5.2.0: the next floor waits until the climb has finished, and a moment more.
    // The floor's air keeps playing; everything else on it falls silent.
    this._towerHushForClimb();
    this.climbHold = this.climbLength() + CLIMB_PAUSE;
    this.climbThen = () => this._setupTowerFloor();
  },

  // How long the climb up the stairs lasts, in seconds.
  climbLength() {
    const e = this.audio.entries && this.audio.entries.get('stairs_climb');
    const length = e && e.dry ? e.dry.frames / 44100 : CHAOS_CLIMB_TIME;
    return Math.min(CHAOS_CLIMB_TIME_MAX, length);
  },

  // Climbing to the next floor: every loop of the floor left behind stops, except its
  // air, which _setupTowerFloor fades out under the next floor's.
  _towerHushForClimb() {
    for (const [tag, ch] of Object.entries(this.towerLoops || {})) {
      if (tag === 'ambience') continue;
      delete this.towerLoops[tag];
      if (ch) ch.stop();
    }
    for (const holder of ['towerEnemy', 'towerItem', 'towerCredit']) {
      const obj = this[holder];
      if (obj && obj.channel) obj.channel.stop();
    }
    this._towerClearProjectiles();
  },

  // The pause after a climb, counted down. True while it lasts: nothing else on the
  // level moves, and the clock waits.
  _climbHoldUpdate(dt) {
    if (!(this.climbHold > 0)) return false;
    this.climbHold -= dt;
    if (this.climbHold <= 0) {
      this.climbHold = 0;
      const fn = this.climbThen;
      this.climbThen = null;
      if (fn) fn();
    }
    return true;
  },

  _towerDefeat() {
    if (this.towerEnemy && this.towerEnemy.channel) this.towerEnemy.channel.stop();
    this.towerEnemy = null;
    if (this.towerStairsChannel) {
      this.towerStairsChannel.stop();
      this.towerStairsChannel = null;
    }
    this.towerStairsActive = false;
    if (this.towerItem && this.towerItem.channel) this.towerItem.channel.stop();
    this.towerItem = null;
    if (this.towerCredit && this.towerCredit.channel) this.towerCredit.channel.stop();
    this.towerCredit = null;
    this._towerClearProjectiles();
    this._towerStopLoops();
    // One life: a defeat ends the run outright.
    this.triggerGameOver();
  },
};

// The desktop's reset_game_state, tower lines: stop what is still looping before
// the references are dropped, then set everything back.
function reset(game) {
  for (const holder of [game.towerEnemy, game.towerItem, game.towerCredit]) {
    if (holder && holder.channel) holder.channel.stop();
  }
  if (game.towerStairsChannel) game.towerStairsChannel.stop();
  game._towerStopLoops();
  for (const shot of game.towerProjectiles || []) if (shot.channel) shot.channel.stop();
  game.towerNumber = 1;
  game.towerFloor = 1;
  game.towerHeight = 0;
  game.towerMaxHp = 100;
  game.towerHp = 100;
  game.towerHitCooldown = 0.0;
  game.climbHold = 0; game.climbThen = null;     // 5.2.0: the pause after a climb
  game.towerLowWarned = false;
  game.towerItems = 2;
  game.towerItem = null;
  game.towerCredit = null;
  game.towerProjectiles = [];
  game.towerLoops = {};
  game.towerBeepTime = 0.0;
  game.towerEnemy = null;
  game.towerStairsActive = false;
  game.towerStairsPos = [0.0, 0.0];
  game.towerStairsChannel = null;
}

// Everything the tower owns, stopped and forgotten (the tower lines of the
// desktop's trigger_game_over and of quitting to the menu).
function stopAll(game) {
  if (game.towerEnemy && game.towerEnemy.channel) game.towerEnemy.channel.stop();
  if (game.towerStairsChannel) game.towerStairsChannel.stop();
  if (game.towerItem && game.towerItem.channel) game.towerItem.channel.stop();
  if (game.towerCredit && game.towerCredit.channel) game.towerCredit.channel.stop();
  for (const shot of game.towerProjectiles || []) if (shot.channel) shot.channel.stop();
  game._towerStopLoops();
  game.towerProjectiles = [];
  game.towerStairsChannel = null;
  game.towerStairsActive = false;
  game.towerEnemy = game.towerItem = game.towerCredit = null;
}

function input(game, g) {
  // 5.2.0: no walking, turning or throwing during the climb to the next floor.
  if (game.climbHold > 0 && ['up', 'down', 'left', 'right', 'space'].includes(g)) return;
  // Any mode that runs a clock answers T: a chaos floor with the chaos clock, and (8.2.21) a
  // floor of Tower Mode with its own.
  if (g === 'clock') {
    game.tts.speak(timeLeftLine(game.timeLeft), { interrupt: true });
    return;
  }
  // A double tap reports and two fingers throw, the same as every mode that attacks.
  if (g === 'enter') {
    // Chaos never says level numbers, so no floor there.
    const bits = (game.chaosMode ? [] : [`Floor ${game.towerFloor} of ${game.towerHeight}`]).concat([
      `${game.towerHp} health`,
      ...(game.chaosMode ? [`${game.ammo} shot${game.ammo === 1 ? '' : 's'}`] : []),     // (9.1.32)
      `${game.towerItems} item` + (game.towerItems === 1 ? '' : 's')]);
    if (game.towerEnemy) bits.push(`${game.towerEnemy.hitsNeeded - game.towerEnemy.hitsTaken} to go`);
    report(game, bits.join(', ') + '.');
    return;
  }
  if (g === 'space') { game.throwTowerItem(); return; }
  // Web 5.0.0: you turn where you stand and walk the way you face (js/turning.js).
  if (g === 'left' || g === 'right') { game._turnQuick(g === 'right' ? 1 : -1); return; }
  if (g !== 'up' && g !== 'down') return;
  const f = game.playerFacing = game._forward();
  game._walkArena(g === 'up' ? f : [-f[0], -f[1]], 3.0);
}

// ------------------------------------------------------------------ help
// The desktop's help for the tower, with keys turned into gestures.
const HELP_SECTIONS = [
  ['Tower Mode', [
    { title: 'Tower Mode', sound: null, desc: 'Climb a tower one floor at a time. A single rival guards each floor and the stairs only appear once you have destroyed it. Every tower is between three and ten floors, so a tower is a short sharp run rather than a long haul, and a double tap tells you which floor you are on and how tall the tower is. Each new floor is announced as you reach it, with the time it gives you, for example floor 2 of 5, 55 seconds (see The Clock), and finishing a tower is announced with the bonus items it gave you, for example tower 1 complete, 12 bonus items. Reaching the top hands you a stock of bonus items and starts the next tower, which is one and a half times as hard as the one you just finished. Tower one is the gentlest stretch in the game and is your run-up before that growth starts. Since 8.2.21 every floor has a clock of its own: bring the rival down before it runs out, or the climb is over. When your health first drops low on a floor you hear three quick falling low notes and then Health low with the number you have left, and finishing a tower is marked by the bonus chime before it is announced. Your score is the total floors climbed.' },
    { title: 'Tower The Clock', sound: null, desc: 'New in 8.2.21. Every floor has a clock of its own. As a floor begins, the voice says the floor and then how long you have on it, for example floor 2 of 5, 50 seconds. The time is chosen at random for every floor: 40, 45, 50 or 55 seconds (since 8.2.28; it was 45 to 60, and at first up to 2 minutes), and the range is the same on every floor of every tower: a floor high in a climb can be given as much as the first, or as little. It is tight all the way up: plenty in tower one, snug by tower three, and from tower four on you make it only with items carried up from easier floors. Bring the rival down before the time runs out. The clock stops the moment the rival is destroyed and the stairs appear, so the walk to the stairs, and to the floor\'s credit, costs you nothing, and it waits while you climb. Time you did not use is not carried up: each floor starts with its own time only. The voice tells you when 30 seconds are left. Over the last fifteen seconds a beep comes every second, and with the last five the voice counts five, four, three, two, one. Double tap at any time for the time left, or press T on a keyboard. If the clock runs out while the rival still stands, the climb is over, exactly as if your health had gone. The rival needs more hits the higher you climb while the time stays the same, so sooner or later a floor asks for more than its clock gives, and that is how every climb ends.' },
    { title: 'Tower The Rival', sound: null, desc: 'The rival never charges you and never hurts you by touching you. It wants exactly what you want: the item lying on the floor. Since 8.4.23 it also has a small supply of its own: it begins every floor holding two items, and whenever it holds fewer than two it finds one more by itself, every fifteen seconds in tower one, a second sooner each tower after, never less often than every eight seconds. You hear each one as its short snatch sound, from where it stands. So it always has something to throw, and listening for its wind-up matters from the first floor. On top of that it races you for the item on the floor, and items are placed so those races are close. Every time a new item appears you get a head start before the rival will race for it: one and a half seconds in tower one, a little less in each tower after, never less than one second. That is your window to hear where the item is, turn and start moving. A new item always lies between four and ten steps from you, never at the rival\'s feet. The rival races you right to the end: even when you are only a step or two from an item, it takes it if it gets there first. On every floor of every tower the rival races at the same speed: half as fast as you walk, and about a fifth as fast as you run. So you win any race you start level in, even at a walk; it takes an item only when it is far nearer to it than you are, or while you are busy elsewhere. It never gets faster, however high you climb and however many items you collect. It also cannot snatch an item while it is winding up, nor for a moment after it has thrown, so every throw it makes hands you a genuine chance at the next one. Once it is holding something it backs off to throwing range and starts hurling items at you. Every item it takes is both a throw it gains and a throw you lose.' },
    { title: 'Tower Winding Up The Rival', sound: null, desc: 'The rival watches you collect. Every item you pick up on a floor makes it throw three percent more often, up to five times, so at most about a sixth more often by the end of a long floor. It does not make the rival any faster on its feet. A fresh rival on the next floor starts calm again. There is no cap on what you may carry, so stockpiling is allowed, it just costs you a little each time. Lingering has a second cost, on every tower, tower one included: for every thirty seconds you stay on a floor without destroying the rival, it can hold one more item, up to five. While it is hoarding it keeps what it takes and goes on racing you for more, and when its arms are full it throws them all at once: a dump of three or more comes behind the long, low wind-up of a full dump, and one of two behind the ordinary two beats. If you keep beating it to the items so it stops gaining any, it throws whatever it holds twelve seconds after the last one it took. The wind-up never gets shorter however alert it becomes, so throws stay dodgeable to the end.' },
    { title: 'Tower Incoming Throws', sound: null, desc: 'The wind-up is your only warning, and it is quite literally the sound of a throw played backwards, swelling up. The throw is released a moment after it ends in the first towers, and just as it ends in the later ones. Count its beats: one beat is one item, two or three beats mean a fan of that many arriving together. Move the instant you hear it. The throw is committed to the spot you were standing when the wind-up started, so a single step off its line, taken before it is released, beats it. Its line runs from the rival to you. If you are facing the rival, a step forward or back stays on that line: flick twice to one side first, then step. If the rival is already off to one side of you, a step forward is a step off the line. Once it is thrown, the item buzzes as it flies, and you can hear the buzz move across the room toward you. If you stepped aside, the buzz goes past you and stops the moment the item is by, so that is how a miss sounds. If it hits you, you hear the hit instead. In tower one the wind-up lasts a second and a half and a thrown item flies slower than you walk, so even if you have to turn first, turning and walking away beats it. Each tower after, the wind-up is a tenth of a second shorter, down to just under a second, and never shorter than that; the items fly eight percent faster and come eight percent more often, with no limit, so deep in a climb they outrun you. Then the rule is to step across the path, never straight back along it: the item keeps going in a straight line past where you were, and retreating along its path is the one move that lets a faster item catch you.' },
    { title: 'Tower Bursts', sound: null, desc: 'Deep in a climb the rival stops throwing one item at a time. It hoards a stockpile and throws two or three at once in a fan, then goes straight back to hunting while still carrying the rest. This is the hardest thing in the mode. Listen to the wind-up, because it tells you how many are coming while you still have time to act. One beat is a single item; two or three beats mean a fan of that many, spreading apart as it crosses the floor. The whole fan is committed to the spot you were standing when the wind-up began, exactly like a single throw, so leaving that spot still beats all of it. What changes is how far you have to go. One item is beaten by one step. A fan of three spreads as it flies, about six units across from throwing range and more from far off, so it takes two or three steps, and you must commit to them rather than flinching. Move in one direction and keep going until you have heard the last item pass.' },
    { title: 'Tower The Full Dump', sound: null, desc: 'Learn this one before you need it. It is longer and lower than any other wind-up, with a fast run of beats and a drone underneath, and it means the rival is throwing everything it has at once. It happens for one reason: you let it fill its arms. Every item in that stockpile is a race you did not contest. Up to five items on the early towers, and as many as ten deep in a climb, leave together in a wide fan, committed to where you were standing when the wind-up began, so leaving that spot still beats all of it, but a fan that wide needs three full steps and you must commit the moment you hear it. Do not flinch and do not stop until it is over. Survive one and you get the best moment in the mode: the rival is completely empty, and until it finds or wins another item it cannot threaten you. That window is yours. Use it to put hits on it.' },
    { title: 'Tower Items', sound: null, desc: 'You do not have a laser here. You throw items, and you have to find them, and so does the rival. A low double knock is the sound of an item lying on the floor, and it carries across the entire floor. Only one item is ever out at a time, and a fresh one appears the moment either of you takes it, so a floor can never become impossible, but you are never collecting in peace either. There is no limit on how many you may carry, so banking a stock on the easier floors is the way to survive the hard ones.' },
    { title: 'Tower Losing The Race', sound: null, desc: 'A short snatch sound means the rival reached the item before you did, and it comes from the exact spot where you lost it, so it tells you where the rival is standing as well as what just happened. When you hear it, that item is gone and a fresh one appears somewhere else. Since 8.4.23 you also hear it when the rival finds an item of its own (see The Rival): then the item on the floor is still there, its knock goes on, and the snatch comes from wherever the rival is standing. Hearing it repeatedly means the rival is stocking up and you are about to be under heavy fire, so it is often worth abandoning a long trip and contesting the next one instead.' },
    { title: 'Tower Navigation', sound: null, desc: 'A tower floor turns with you, as every walking mode does: flick left or right to turn 30 degrees, slide and keep your finger down to keep turning, and swipe up to walk the way you face. Everything is heard from where it is. Turn until a sound is centred between your ears and bright, and it is straight ahead; a thing behind you sounds duller (see Behind You). On top of that, two things get a locating beep: the item while the rival is alive, and the credit that lies on every floor once the rival is down. The beep rises in pitch and repeats faster the closer you get. If you cannot tell whether something is in front or behind, take one step and listen. Faster and higher means you chose correctly, slower and lower means turn round. You pick a thing up by coming within a step of it; you need not land exactly on it. The staircase has no beep, because its own rising chimes and metal footsteps are already distinct enough to walk toward. Because you turn to find things, the rival is kept slow and gives you a head start on every item (see The Rival).' },
    { title: 'Tower Controls', sound: null, desc: 'Tap with two fingers to throw an item at the rival. Double tap at any time for a full status report: the floor, your health, how many items you are carrying, how many more hits the rival needs, the time left on the floor\'s clock, and the way you are facing. On a keyboard, T speaks the time left. Aim the same way as battle mode: turn until the rival\'s sound sits centred between both ears, straight ahead of you or directly behind you, then throw.' },
    { title: 'Tower Health and Items Carry Over', sound: null, desc: 'This is the most important rule in the mode. Your health and your items are never restored between floors and never restored between towers. Whatever you finish a floor with is what you start the next one with. There is no free reset, so an item wasted on a bad throw and health lost to a dodge you did not make are gone for the rest of the climb. Only the credit on each cleared floor gives anything back.' },
    { title: 'Tower Health Credits', sound: null, desc: 'Since 10.0.15 there are no potions in tower mode. Instead, every floor has one credit, which begins to sound the moment its rival is destroyed: 5, 10 or 15 health, the 10 the most common. Its spinning beacon is the same as in every other mode: the higher the pitch and the faster the spin, the more it gives, and taking it plays one coin, two or three. The health is added to what you have, even above 100, and the voice says it. It lies far away from you, but you can hear it from anywhere, and it is the one thing the locating beep will lead you to once a floor is clear. The floor\'s clock has already stopped by then, so you can always afford the walk. In chaos mode\'s towers the spinning credits are time; about one level in seven has a health credit, heard by a shimmering chime.' },
    { title: 'Tower Stairs', sound: null, desc: 'Learn this signal, because the game will not tell you out loud. When you destroy a floor\'s rival you hear an explosion, and then a pattern begins repeating: three short chimes rising from low to high, each with a footstep on metal stairs under it, followed by a pause. That repeating rise is the staircase, and the floor\'s clock has stopped. Walk toward it to climb. It pans left and right and grows louder as you close in, exactly like every other beacon in the game.' },
    { title: 'Tower Difficulty', sound: null, desc: 'Every tower is one and a half times as hard as the one below it. Difficulty climbs steadily across a tower however tall it happens to be, then jumps again the moment you start the next one, and it never drops back. A short tower is not an easier tower: it finishes at exactly the same difficulty a tall one would, it just gets there in bigger strides, so a three floor tower ramps fast. Tower one is the exception and the only gentle stretch, so use it to learn the sounds: the rival on its first floor goes down in one hit, the one on the second floor in two and the one on the third floor in three. What the growth buys the rival is its throws and its toughness, not its feet. Its throws fly eight percent faster and come eight percent more often every tower, and the hits it needs keep rising, and none of that ever stops growing, while its speed in a race and the time a floor gives you stay as they were on the first floor. So sooner or later a floor asks for more than its clock allows, and the climb ends. From tower five onward it also carries several items at once and unloads them on a single wind-up, and the number of items it can hoard keeps rising, spent two and three at a time without stopping to refill. The wind-up shortens a little each tower but never below just under a second, so a throw is always dodgeable and a burst is always beaten by moving and not stopping. Damage starts at twelve a hit and reaches twenty-five by tower three, which is four clean hits from full health, and it never goes above twenty-five however deep you climb. The hits needed to bring a rival down rise too, from one on the opening floor to twenty or more deep in a climb with no upper limit, but deliberately far more slowly than everything else.' },
    { title: 'Tower Rewards', sound: null, desc: 'Finishing a tower hands you a stock of bonus items, and the size of that stock is worked out from the tower you are about to walk into. It is always roughly enough to bring down two of the rivals waiting up there, so it grows right along with the difficulty and there is no cap on it: twelve items after tower one, around twenty after tower four, forty or more deep in a long run. It is the one moment in the mode where you are handed anything, and the payout scales, so a long climb never leaves you poorer than a short one.' },
    { title: 'Tower Defeat', sound: null, desc: 'If your health reaches zero the run ends immediately, and so it does if a floor\'s clock runs out while its rival still stands. There are no retries and no second chances. Your carried health, your carried items and the floors\' credits are the only safety net you get, which is why dodging well and taking every credit both matter so much.' },
  ]],
];

const HELP_DEMOS = [
  ['Demos, Tower Mode', [
    { title: 'Tower Demos', sound: null, desc: 'Every sound tower mode makes, including all four wind-ups. The wind-ups are the ones worth learning cold.' },
    { title: 'Health Low', sound: 'health_low', desc: 'Three quick falling low notes: your health has dropped low. The game then says Health low and how much you have left.' },
    { title: 'Item Beacon', sound: 'item_beacon', desc: 'The low double knock of an item lying on the floor, waiting to be raced for.' },
    { title: 'Throw', sound: 'item_throw', desc: 'An item leaving a hand, yours or the rival\'s.' },
    { title: 'Item In Flight', sound: 'item_buzz', desc: 'The buzz of an item the rival has thrown, flying toward you. It stops once the item has passed you.' },
    { title: 'Losing The Race', sound: 'enemy_grab', desc: 'The snatch that means the rival reached the item first. It comes from where the item was.' },
    { title: 'Hitting The Rival', sound: 'enemy_hit', desc: 'Your throw connected.' },
    { title: 'Wind Up, One Beat', sound: 'enemy_windup', desc: 'One item is coming. One step sideways beats it.' },
    { title: 'Wind Up, Two Beats', sound: 'enemy_windup_2', desc: 'A fan of two. Two steps, and commit to them.' },
    { title: 'Wind Up, Three Beats', sound: 'enemy_windup_3', desc: 'A fan of three, wider again.' },
    { title: 'Wind Up, Full Dump', sound: 'enemy_windup_full', desc: 'Longer and lower, with a fast run of beats and a drone underneath. Everything the rival has, at once. Three full steps.' },
    { title: 'Health Credit', sound: 'credit_beacon_50', desc: 'The spinning beacon of the credit on a cleared floor, here the one worth 10 health.' },
    { title: 'Stairs Beacon', sound: 'stairs_beacon', desc: 'Three short chimes rising, each with a footstep on metal stairs under it, then a pause, repeating. The staircase.' },
    { title: 'Climbing', sound: 'stairs_climb', desc: 'You reached the stairs and the next floor is starting.' },
  ]],
];

// ------------------------------------------------------------------ the mode
export default {
  menu: [{ key: 'tower', label: 'Tower Mode', select: (game) => game.startTower() }],
  playStates: [STATE],
  mixin,
  init(game) {
    if (game.chaosMode === undefined) game.chaosMode = false;
    game.towerLoops = {};
    game.towerProjectiles = [];
    // The first floor's air, decoded ahead so a climb starts with it at once.
    game._towerPrepareUpcoming(null);
  },
  reset,
  update(game, dt) { game.updateTowerMode(dt); },
  input,
  stopAll,
  finish(game) {
    const n = game.level;
    // (8.2.21) A floor's clock running out ends the climb as well as health does.
    const opener = game.timeLeft <= 0 && game.towerHp > 0 ? 'Time up.' : 'Game Over.';
    return { key: 'tower', score: n, message: `${opener} You climbed ${n} floor${n === 1 ? '' : 's'}. ` };
  },
  room(game, state) { return state === STATE ? 'tower' : null; },
  // A tower floor turns with you (web 5.0.0).
  turns(game) { return game.state === STATE; },
  surroundings(game, pos, room) {
    if (room === 'tower') return game._arenaSurroundings(pos);
    return [1.0, 0.0];
  },
  // The desktop's screen for a tower floor, for sighted helpers.
  status(game) {
    const info = [`Tower ${game.towerNumber} - Floor ${game.towerFloor} of ${game.towerHeight}`,
      `Health: ${game.towerHp} / ${game.towerMaxHp}`, `Items held: ${game.towerItems}`];
    if (!game.chaosMode) info.push(`Time: ${spokenTime(Math.trunc(Math.max(0, game.timeLeft)))}`);
    if (game.towerCredit) info.push('A HEALTH CREDIT ON THIS FLOOR');
    info.push(`Floors climbed: ${game.level}`);
    const e = game.towerEnemy;
    if (e) {
      info.push(`Enemy hits remaining: ${e.hitsNeeded - e.hitsTaken}`);
      info.push(`Enemy items held: ${e.items}`);
      if (e.winding > 0) info.push('ENEMY WINDING UP - MOVE');
    }
    if (game.towerProjectiles.length) info.push(`Incoming: ${game.towerProjectiles.length}`);
    else if (game.towerStairsActive) info.push('STAIRS ACTIVE - climb to advance');
    return info.join('. ') + '.';
  },
  boards: [{ key: 'tower', label: 'Tower Mode', fmt: (v) => `${v} ${v === 1 ? 'floor' : 'floors'}` }],
  help: { sections: HELP_SECTIONS, demos: HELP_DEMOS },
};
