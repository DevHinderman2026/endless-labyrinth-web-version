// Chaos Mode: the desktop game's chaos mode (endless_labyrinth.py, version 1.0.1:
// the CHAOS_ constants, start_chaos, _chaos_clear_everything, _chaos_begin_gap,
// update_chaos_gap, _chaos_pick_next, _chaos_preview_name, _setup_chaos_level,
// _chaos_setup_tower, _chaos_setup_drive, _chaos_drive_exit_check,
// _chaos_setup_island, next_level's chaos part, _chaos_level_won, _chaos_exit_open,
// _chaos_drop_credits and _chaos_credit_levels), played with touch gestures. Names
// and numbers follow the desktop code so the two can be compared line by line.
//
// Chaos mixes every mode. Each level is one of these, chosen at random, and nothing
// says which: you work it out by ear.
//   labyrinth: find the exit          battle: clear it and find the exit
//   tower:     one floor, up the stairs  driving: shoot the quota, drive through the exit
//   island:    clear it, find its key, ride the elevator up
// Each kind gets harder on its own count, never on the overall level number.
//
// A chaos run moves between the states of the other modes ('standard', 'battle',
// 'tower', 'drive', 'island') and its own gap between levels ('chaos_gap'). Each of
// those modes plays its chaos branches behind game.chaosMode (game.js for Standard
// and Battle; tower.js, driving.js and island.js for the rest), so each state's own
// hooks (room, surroundings, behind, gestureMode, input, update, blockPause, hold)
// stay right during a chaos run. This mode owns the run as a whole (ownsRun): its
// finish and its status line are used whichever state the run is in.

import { spokenTime, timeLeftLine } from '../clock.js';     // (10.0.12) one voice for every clock
import { TOWER_DRONES } from './tower.js';
import { RoadThing } from './driving.js';
import { FV_ARENA, FV_LIVES, FV_FIRST_BACKGROUND } from './findvoice.js';
import { AB_LIVES, AB_BACKGROUND, AB_CHAOS_QUOTA_FIRST, AB_CHAOS_QUOTA_GROW, AB_CHAOS_QUOTA_MAX } from './abyss.js';
import { aliasRecording } from './events/sounds.js';
import { PK_AMBIENCE, PK_BACKGROUND, PK_CHAOS_FIRST, PK_CHAOS_GROW, PK_CHAOS_MAX } from './park.js';
import { VC_AIR, VC_AIR_LEVEL, chaosHolesFor as vcChaosHolesFor } from './volcanic.js';
import { MU_AMBIENCE, MU_HALF, memoriesFor as museumMemoriesFor, museumStem } from './museum.js';
import { AMBIENCE_LEVEL, CHAOS_HEALTH_MAX } from './ultimate.js';
import { CHAOS_CREDIT_BEACON, CHAOS_CREDIT_EVERY, CHAOS_CREDIT_NEXT, CHEST_COINS, chaosCreditCoins, pickChaosCredit } from './chaos-credits.js';     // (9.1.32)
import { chaosHealthMixin } from './chaos-health.js';     // (10.0.16)
import { CP_CHAOS_RIDES, CP_LIMIT } from './cursedpark.js';
import { TM_AMB_LEVEL, TM_ARENA } from './toymemory.js';
import { healthLeft } from '../left.js';
import { MK_CHAOS_HALF, MK_WINGS } from './monastery.js';
import { SH_CHAOS_QUOTA, SH_CHAOS_AT, SH_STAIRS, SH_SUPPLIES, SH_ENGINE } from './ship.js';     // (11.0.0)

// ------------------------------------------------------------------ constants
// Driving: the quota of cars to shoot is BASE plus one per driving level so far, and
// the road starts that many RAMP_STEP seconds further into its difficulty ramp.
const CHAOS_DRIVE_QUOTA_BASE = 2;
const CHAOS_DRIVE_RAMP_STEP = 30.0;
// Every level completed that is not an island is worth ten. Islands are worth the
// most: everything island mode pays, plus one hundred for finishing the island.
const CHAOS_POINTS_LEVEL = 20;            // (9.1.32, Russell; 10 until then)
// One health bar for the whole chaos run (Russell, 20 November 2026), in place of
// the tower's own health, a world's fresh 100, and Find the Voice's and the Abyss's
// own lives. It is kept in towerHp (the tower floors already carry it from floor to
// floor); a world stage starts from it and hands back what is left.
export const CHAOS_HEALTH_START = 100;
// (10.0.18, Russell, 23 December 2026: "no health is earned if you complete a level. It's all throughout the health credits, so remove that
// too". A finished level gave five from 9.1.32. The treasure chest and the wizard's case keep theirs: asked, he chose to.)
// The most health a chaos run can hold, CHAOS_HEALTH_MAX (150, in ultimate.js; 7.2.16,
// Russell: there was no cap). Every gain stops there: a level's ten, and a world stage's
// chests, cases and gifts.
export const CHAOS_HIT = 25;               // a battle's or an island's enemy reaching you
export const CHAOS_CATCH = 25;             // a Find the Voice or Abyss creature catching you
export const CHAOS_DROWN = 10;             // each second out of air on a seabed
export const CHAOS_CRASH = 20;             // a crash on a road (and its 30 seconds, as ever)
export const CHAOS_LOW = 35;               // at or under this, the voice says Health low
export const CHAOS_HIT_GRACE = 1.5;        // seconds after a hit before another can land
// Climbing from one chaos tower floor to the next: what is left of the climb's echo
// is gone as the floor begins (the climb itself is in tower.js).
const CHAOS_CLIMB_TAIL_FADE = 0.06;
// Seconds between one chaos level and the next: just long enough for the old
// level's loops to be silenced cleanly before the new one starts.
const CHAOS_GAP_TIME = 0.1;
// Chaos time credits: heard from anywhere in the room, never quieter than FLOOR,
// worth 20, 30 or 40 seconds against a five minute clock (8.1.5; 40, 50 or 60 until then).
// (8.1.5, Russell, 26 November 2026: Chaos gave too much time; he got the clock up to eight
// minutes.) Chaos credits are worth 20, 30 or 40 seconds (were 40, 50 or 60); each keeps
// the beacon its place in the scale had (the lowest for 20, the highest for 40).
// (9.1.32: what they are worth, their beacons and how often a level has one: chaos-credits.js.)
const CHAOS_CREDIT_NEAR = [12.0, 30.0];   // units from where you start: four to ten steps
const CHAOS_CREDIT_CLEAR = 8.0;           // and this far from the level's own things, where there is room
const CHAOS_CREDIT_GAIN = 0.8;
const CHAOS_CREDIT_TOY_GAIN = 0.3;        // softer on a Toy Memory floor while its toy and its enemies are to be listened to
const CHAOS_CREDIT_FLOOR = 0.15;
const CHAOS_TIME_LIMIT = 300.0;
export const CHAOS_STEP_SECONDS = 120;       // (9.1.32, Russell) every kind of level a step harder for each two minutes played
// (8.5.13, Russell, 8 December 2026: runs reached only five or six levels.) A kill puts time on the
// chaos clock, quietly, as a Cursed Park ride does: five seconds an enemy in a battle or on an island,
// two seconds a car on a road (a road has many). Ultimate's worlds and The Cursed Park keep their own.
// (8.5.16, Russell: "they should apply to everything": a Toy Memory box solved, the tower rival brought
// down and the wizard beaten give five seconds too. With it, his runs reached eight to ten levels.)
// (9.1.32, Russell, 20 December 2026: gone through one at a time. An enemy of a battle or an island 10, a car 5,
// the tower's rival 15, a Toy Memory box 15, the wizard beaten 10, on top of his last hit's, an island's guardian 30
// and a voice found 10, both nothing until then.)
// (9.1.34, Russell, the same day, as the clock climbed past eight minutes: what is earned several times in a level gives
// less. An enemy 3, a box 10, a voice 5; and an Abyss case 8, a park token 8, a cursed ride and a cave's hole 10, a hit on
// the wizard 5, in their own files.)
// (9.1.47, Russell, 22 December 2026) The wizard beaten 15, and 2 for every hit (cursedpark.js), as he takes far more of them.
// Web 6.0.0 (Russell, 19 Nov): two more kinds of stage. Find the Voice: find the
// guide a quota of times, then take the exit. The quota is 3 or 4 the first time
// in a run, one more each time the stage comes up again, never over 8; the stage
// has its own three lives for the whole run, and losing the third ends the run.
// The world stage (website only): a random world of Ultimate Mode. How often each
// kind comes up, against the others: Find the Voice as often as an island, the
// world the rarest of all.
// (9.1.47, Russell: three, and never more than the five of the mode's own levels; three or four, up to eight, until then.)
export const CHAOS_FV_QUOTA_FIRST = [3, 3];
export const CHAOS_FV_QUOTA_GROW = 1;
export const CHAOS_FV_QUOTA_MAX = 5;
// (Web 6.2.0: The Abyss joins, as often as Find the Voice.)
// (Web 7.0.0: the Water Park joins, as often as The Abyss.)
// (Web 7.2.0: The Museum joins, as often as The Abyss, Russell, 23 November 2026.)
// (Web 8.0.0: The Edge joins, as often as The Abyss, Russell, 25 November 2026.)
export const CHAOS_STAGE_WEIGHTS = { standard: 1, battle: 1, tower: 1, drive: 1, island: 1, findvoice: 1, abyss: 1, edge: 1, park: 1, museum: 1, ultimate: 0.5,
  toymemory: 1, volcanic: 1, cursed: 1, wizard: 1, monastery: 1, ship: 1 };     // (11.0.0, Russell: The Ship joins, as often as the others)
// (Web 10.0.0: The Monastery joins, as often as Find the Voice, Russell, 22 December 2026: three monks to free, one more a step, up to five.)
export const CHAOS_MK_QUOTA = [3, 1, 5];
// (Web 8.4.0: Wizard joins, one quick round against him, as often as The Cursed Park, Russell, 6 December 2026.)
// (Web 8.3.0: The Cursed Park joins, as often as The Edge, Russell, 5 December 2026: no wizard there.)
// (Web 8.2.0: Toy Memory and Volcanic Caves join, each as often as The Edge, Russell, 27 November 2026.)
// The old level's air going as the new one comes.
const CHAOS_AMBIENCE_FADE = 0.4;
// The other modes' numbers chaos uses (the desktop's own values).
const CHAOS_START_SHOTS = 20;      // (9.1.32, Russell) the one supply of shots, and of tower items, a run starts with
const CHAOS_START_ITEMS = 4;
const ISLAND_SURFACE_VOLUME = 0.8;
const TOWER_FLOORS_MIN = 3;
const TOWER_FLOORS_MAX = 10;
const DRIVE_LANES = 3;
const DRIVE_HORIZON = 200.0;
const DRIVE_ENGINE_BLEND = 160;
// The labyrinth's and the battle's drones (game.js's LABYRINTH_DRONES and
// BATTLE_DRONES, the desktop's ambience_N and battle_amb_N), for the elevator's
// preview of the next level.
const LABYRINTH_DRONES = ['lab_01_cavewind', 'lab_02_scary_cave', 'lab_03_scifi_cave', 'lab_04_dungeon_air',
  'lab_05_catacombs', 'lab_06_creepy_basement', 'lab_07_horror_basement', 'lab_08_waterflow_2',
  'lab_09_waterflow_1', 'lab_10_dreary_tunnels', 'lab_11_tunnel_fan'];
const BATTLE_DRONES = ['bat_01_deep_drone', 'bat_02_creepy_dark', 'bat_03_dark_ambient', 'bat_04_dark_drone',
  'bat_05_ominous', 'bat_06_grinding', 'bat_07_texture', 'bat_08_eerie', 'bat_09_suspenseful', 'bat_10_static',
  'bat_11_horror_suspense'];

// The states a chaos run passes through.
const STANDARD = 'standard';
const BATTLE = 'battle';
const TOWER = 'tower';
const DRIVE = 'drive';
const ISLAND = 'island';
const FINDVOICE = 'findvoice';
const ABYSS = 'abyss';
const EDGE = 'edge';
const VOLCANIC = 'volcanic';        // (8.2.0: volcanic.js)
const TOYMEMORY = 'toymemory';      // (8.2.0: toymemory.js)
const PARK = 'park';
const MUSEUM = 'museum';
const CURSED = 'cursed';            // (8.3.0: cursedpark.js)
const WIZARD = 'wizard';            // (8.4.0: wizard.js, played by cursedpark.js)
const MONASTERY = 'monastery';      // (10.0.0: monastery.js)
const SHIP = 'ship';                // (11.0.0: ship.js)
const WORLD = 'ultimate';
const STATE_CHAOS_GAP = 'chaos_gap';

// A treasure chest (7.2.17, Russell): now and then, when a level's exit opens, a chest
// lies a couple of steps from the exit, on your way to it, heard by its sparkling
// chime; walk onto it to open it. Very rare. Only where there is an exit to walk to:
// a battle, a tower floor, a Find the Voice room, an abyss, a water park, a museum.
// It holds health and points (10.0.0: no time any more, which only time credits give). Leave the level without it and it is gone.
export const CHAOS_CHEST_CHANCE = 0.05;      // (8.4.32, Russell: rarer; 1 in 10 until then)
export const CHAOS_CHEST_FROM_EXIT = 6.0;     // units (two steps) from the exit, toward you
export const CHAOS_CHEST_REACH = 3.0;
export const CHAOS_CHEST_HEALTH = 25;
export const CHAOS_CHEST_POINTS = 50;
export const CHAOS_CHEST_BEACONS = ['ut_chest', 'treasure_beacon'];

// ------------------------------------------------------------------ helpers
const rand = () => Math.random();   // (8.5.0) read afresh each time, so the Daily Challenge can seed it (js/daily.js)
const uniform = (a, b) => a + (b - a) * rand();
const randint = (a, b) => a + Math.floor(rand() * (b - a + 1));
const choice = (arr) => arr[Math.floor(rand() * arr.length)];

// A chaos time credit (the desktop's TimeCredit(x, y, chaos=True)): the beacon
// differs per value, the pickup chime is the same for all.
function chaosCredit(x, y) {
  const value = pickChaosCredit(rand());
  return { value, soundName: chaosCreditCoins(value), beaconName: CHAOS_CREDIT_BEACON[value] || `credit_beacon_${value}`, x, y, active: true, channel: null };
}

// ------------------------------------------------------------------ the game's chaos methods
const mixin = {
  ...chaosHealthMixin,

  startChaos() {
    this.resetGameState();
    this.chaosMode = true;
    this.level = 1;
    this._wake(true);

    if (this.ambienceChannel) this.ambienceChannel.stop();
    if (this.beatChannel) this.beatChannel.stop();

    // One flat five minute budget for the ENTIRE run, so every run is worth the same.
    this.timeLeft = this._dailyClock(CHAOS_TIME_LIMIT);     // (8.5.0, 8.5.4: a Daily Challenge's gold bonus and Short Clock twist)
    this.lastBeepSecond = -1;

    // What carries across the whole chaos run: one health bar, one supply of shots and one of tower items, the same
    // in every kind of level (9.1.32, Russell, 20 December 2026: "making all the supplies unified just like the
    // health bar"; until then battles, islands, roads, the cursed park with the wizard, and worlds each had their
    // own shots, and towers and worlds their own items). The tower is still one climb, a floor at a time.
    this.ammo = this._lbAmmo(CHAOS_START_SHOTS);     // (8.9.0: the weekly winner's reward; unchanged for everyone else)
    this.chaosDeck = null;         // (10.0.17) which of these three levels has the time credit
    this.chaosPlayed = 0;          // (9.1.32) seconds played in this run: what makes every level harder (_chaosStep)
    this.chaosTowerFloors = 0;
    this.chaosDriveCount = 0;
    this.chaosIslandCount = 0;
    this.islandCrossed = 0;
    this.towerNumber = 1;
    this.towerHeight = randint(TOWER_FLOORS_MIN, TOWER_FLOORS_MAX);
    this.towerFloor = 1;
    this.towerHp = this._lbHealth(CHAOS_HEALTH_START);     // (8.9.0: the weekly winner's reward; unchanged for everyone else)
    this.towerLowWarned = false;
    this.chaosDeath = null;
    this.chaosHitGrace = 0;
    this.towerItems = CHAOS_START_ITEMS;
    this.islandPoints = 0;
    this.chaosPoints = 0;
    this.islandShoreOrder = [];
    this.islandShoreDealt = false;
    this.guardianPlan = {};
    this.chaosNext = null;
    this.chaosPreview = null;
    this.chaosAdopt = null;
    this.chaosClimbAir = null;
    this.ambPending = {};
    // Find the Voice stages: their count, their quota so far, and their own lives.
    this.chaosFvCount = 0;
    this.chaosFvQuota = null;
    this.chaosFvLives = FV_LIVES;
    this.chaosFvPreviewStem = null;
    // Abyss stages (web 6.2.0): their count, their quota so far, and their own lives.
    this.chaosAbyssCount = 0;
    this.chaosAbyssQuota = null;
    this.chaosAbyssLives = AB_LIVES;
    // Volcanic Caves levels (web 8.2.0): their count, which sets the holes each asks for.
    this.chaosVolcanicCount = 0;
    // Edge levels (web 8.0.0): their count, which sets each crossing's bends.
    this.chaosEdgeCount = 0;
    this.chaosEdgeFalls = 0;      // (8.1.0) falls into the abyss from an Edge level, this run: they set the cases below
    // Water parks (web 7.0.0): their count, and how many attractions the last one had.
    this.chaosParkCount = 0;
    this.chaosParkSize = null;
    // The Cursed Park (web 8.3.0): its count (one ride the first time, one more each time, at most
    // five).
    this.chaosCursedCount = 0;
    this.chaosWizardCount = 0;     // (8.4.0: Wizard's stages, one more hit each time)
    // Museums (web 7.2.0): their count, and the character a ride's preview chose.
    this.chaosMuseumCount = 0;
    this.chaosMuNext = null;
    this.chaosMuLast = null;
    // World stages: their count, and what carries from one to the next.
    this.chaosWorldCount = 0;
    this.chaosWorld = null;

    this._lbRunStart('chaos');     // (8.9.0) the weekly leaderboard: a ticket for this run (nothing is said of it)
    // (10.0.22, the bug hunt: with a bonus on the clock, the clock as it is: "Five minutes" was said of five and a half.)
    this.tts.speak(this.timeLeft === CHAOS_TIME_LIMIT ? 'Chaos Mode. Five minutes.' : `Chaos Mode. ${spokenTime(this.timeLeft)}.`, { interrupt: true });
    this._setupChaosLevel();
  },

  // Silence and forget whatever the last level was, whichever mode it was. `keep`
  // is a Voice, or a list of them, already carrying the next level's sound: spared.
  _chaosClearEverything(keep = null) {
    // The old level's air is not cut: it fades out under the new level's. A fade
    // begun by the last call (the gap clears once, the new level once more a tenth
    // of a second later) is still spared, or the second call would stop it dead.
    const spared = (Array.isArray(keep) ? keep : [keep]).filter((k) => k);
    const fading = (this.chaosFading || []).filter((c) => c.busy);
    spared.push(...fading);
    for (const attr of ['ambienceChannel', 'beatChannel', 'battleExitChannel', 'towerStairsChannel']) {
      const ch = this[attr];
      if (ch && !spared.some((k) => k === ch)) {
        if (attr === 'ambienceChannel' || attr === 'beatChannel') {
          ch.fadeout(CHAOS_AMBIENCE_FADE * 1000);
          spared.push(ch);
          fading.push(ch);
        } else {
          ch.stop();
        }
      }
      this[attr] = null;
    }
    this.chaosFading = fading;
    // A tower floor's air is also in the tower's own registry; taken out so that
    // stopping the tower's loops below does not cut its fade short.
    if (this.towerLoops) delete this.towerLoops.ambience;
    for (const obs of this.obstacles) if (obs.channel) obs.channel.stop();
    this.obstacles = [];
    for (const pkp of this.ammoPickups) if (pkp.channel) pkp.channel.stop();
    this.ammoPickups = [];
    if (this.timeCredit && this.timeCredit.channel) this.timeCredit.channel.stop();
    this.timeCredit = null;
    this.chaosRoadCredit = 0;
    this._chaosCreditGone();
    this._chaosHealthGone();
    this._chaosChestGone();
    // tower
    for (const holder of ['towerEnemy', 'towerItem', 'towerCredit']) {
      const obj = this[holder];
      if (obj && obj.channel) obj.channel.stop();
      this[holder] = null;
    }
    this.towerStairsActive = false;
    this._towerClearProjectiles();
    this._towerStopLoops();
    // driving
    this._driveStopLoops();
    this.driveThings = [];
    this.driveSpeed = 0.0;
    this.driveAccelerating = false;
    this.driveBand = -1;
    // island
    this._islandStopAll();
    // Find the Voice, The Abyss, and a world of Ultimate Mode
    // (6.3.7: a Find the Voice or Abyss stage's background now plays on when its exit
    // opens, so here it fades out under the next level's, as every other level's air
    // does, instead of being stopped dead by the stage's own stopAll.)
    for (const m of [this.fv, this.ab, this.ed, this.pk, this.mu, this.tm, this.mk]) {   // (8.2.0: a Volcanic cave's air and lava are stopped by its own stopAll, below)
      const v = m && m.amb ? m.amb.voice : null;
      if (!v) continue;
      m.amb = null;
      if (spared.some((k) => k === v)) continue;
      v.fadeout(CHAOS_AMBIENCE_FADE * 1000);
      spared.push(v);
      fading.push(v);
    }
    // (8.2.0) A volcanic cave's air and lava fade out under the next level's too.
    if (this.vc) {
      for (const k of ['air', 'lava', 'lava2']) {
        const v = this.vc[k];
        this.vc[k] = null;
        if (!v || spared.some((x) => x === v)) continue;
        v.fadeout(CHAOS_AMBIENCE_FADE * 1000);
        spared.push(v);
        fading.push(v);
      }
    }
    if (this.fv) { this._fvStopAll(); this.fv = null; }
    if (this.ab) { this._abStopAll(); this.ab = null; }
    if (this.ed) { this._edStopAll(); this.ed = null; }
    if (this.pk) { this._pkStopAll(); this.pk = null; }
    if (this.mu) { this._muStopAll(); this.mu = null; }
    if (this.vc) { this._vcStopAll(); this.vc = null; }      // (8.2.0: Volcanic Caves)
    if (this.tm) { this._tmStopAll(); this.tm = null; }      // (8.2.0: Toy Memory)
    if (this.mk) { this._mkStopAll(); this.mk = null; }      // (10.0.0: The Monastery)
    if (this.sh) { this._shStopAll(); this.sh = null; }      // (11.0.0: The Ship)
    if (this.cp) { this._cpStopAll(); this.cp = null; }      // (8.3.0: The Cursed Park)
    if (this.ut && this.ut.chaos) this._utChaosLeave();
    this.battleExitActive = false;
    this.inWaveBreak = false;
    // And whatever any of that missed: every loop still running.
    this.audio.stopAllLoops(spared);
  },

  // The level is over. Silence it and wait a moment before the next.
  _chaosBeginGap() {
    // 5.2.0 fix: after a tower floor's stairs the floor's air is spared, and given
    // back as the level's air, so it plays on through the climb and is faded out
    // under the next level's air when that one begins (_setupChaosLevel).
    const air = this.chaosClimbAir || null;
    this.chaosClimbAir = null;
    this._chaosClearEverything(air);
    if (air) this.ambienceChannel = air;
    this.state = STATE_CHAOS_GAP;
    this.chaosGap = CHAOS_GAP_TIME;
  },

  updateChaosGap(dt) {
    if (this.isPaused || this.state !== STATE_CHAOS_GAP) return;
    // The clock waits through the silence between levels too.
    this.chaosGap -= dt;
    if (this.chaosGap <= 0) {
      const climb = this.chaosClimb;
      this.chaosClimb = null;
      if (climb) climb.fadeout(CHAOS_CLIMB_TAIL_FADE * 1000);
      this._setupChaosLevel();
    }
  },

  // Totally random, by CHAOS_STAGE_WEIGHTS. (`without`: a kind that may not come
  // next, as a world straight after an island's ride up.)
  _chaosPickNext(without = null) {
    const kinds = Object.keys(CHAOS_STAGE_WEIGHTS).filter((k) => k !== without && CHAOS_STAGE_WEIGHTS[k] > 0);
    const total = kinds.reduce((s, k) => s + CHAOS_STAGE_WEIGHTS[k], 0);
    let r = rand() * total;
    for (const k of kinds) { r -= CHAOS_STAGE_WEIGHTS[k]; if (r < 0) return k; }
    return kinds[kinds.length - 1];
  },

  // The one looping sound that says what the next level is - its drone, its drums'
  // drone, its stairwell air, its idling engine or its shore - so an elevator ride
  // can bring it in before the level begins.
  _chaosPreviewName(st) {
    if (st === WORLD || st === CURSED || st === WIZARD || st === SHIP) {
      // A world has no one sound to bring in ahead (it drops you anywhere in it), nor has The
      // Cursed Park, whose sound is its silence (8.3.0): after an island's ride up, something else
      // comes instead.
      do { st = this._chaosPickNext(WORLD); } while (st === CURSED || st === WIZARD || st === SHIP);     // (nor the ship, whose sound is her engine, where it stands)
      this.chaosNext = st;
    }
    if (st === STANDARD || st === TOWER) {
      const kind = st === STANDARD ? 'lab' : 'tower';
      const idx = kind === 'lab' ? this._pickAmb('lab') : this._towerPickAmb();
      this.ambPending = this.ambPending || {};
      this.ambPending[kind] = idx;
      return kind === 'lab' ? LABYRINTH_DRONES[idx] : TOWER_DRONES[idx % TOWER_DRONES.length];
    }
    if (st === BATTLE) {
      // Never the drone already playing. (Web: the one decoded ahead, if it qualifies.)
      const n = BATTLE_DRONES.length;
      let idx = this.upcoming.battle_amb;
      if (idx === undefined || idx === this.battleAmbIdx) idx = choice([...Array(n).keys()].filter((i) => i !== this.battleAmbIdx));
      this.battleAmbIdx = idx;
      this._prepareUpcoming('battle_amb', idx);
      return BATTLE_DRONES[this.battleAmbIdx];
    }
    if (st === DRIVE) return 'engine_0';
    if (st === FINDVOICE) {
      // The background the stage will have rises through the doors.
      // The run's first Find the Voice stage always has the witch's air, the mode's
      // signature sound (Russell, 19 Nov, as the Windows game); later ones, the others.
      const stem = this.chaosFvCount === 0 && this.audio.has(FV_FIRST_BACKGROUND)
        ? FV_FIRST_BACKGROUND : this._fvNextBackground();
      this.chaosFvPreviewStem = stem;
      return stem ? aliasRecording(this.audio, stem, `event_amb_file_${stem}`) : null;
    }
    if (st === ABYSS || st === EDGE) return aliasRecording(this.audio, AB_BACKGROUND, `event_amb_file_${AB_BACKGROUND}`);
    if (st === PARK) return this.audio.has(PK_BACKGROUND) ? PK_BACKGROUND : null;
    if (st === VOLCANIC) return this.audio.has(VC_AIR) ? VC_AIR : null;      // (8.2.0: the volcanic cave's bubbling)
    if (st === MONASTERY) {      // (10.0.0: a wing chosen now, so its air rises through the doors)
      this.chaosMkWing = randint(0, MK_WINGS.length - 1);
      const air = MK_WINGS[this.chaosMkWing].air;
      return aliasRecording(this.audio, air, `event_amb_file_${air}`);
    }
    if (st === TOYMEMORY) return this._tmAmbName();      // (8.2.0: its fountain)
    if (st === MUSEUM) {
      // The museum's character is chosen now, so their world rises through the doors.
      const ch = this._muPickCharacter(this.chaosMuLast || null);
      const stem = museumStem(ch);
      this.chaosMuNext = { ch, stem };
      return stem ? aliasRecording(this.audio, stem, `event_amb_file_${stem}`) : null;
    }
    this.islandShore = this._islandNextShore();
    this.islandShoreDealt = true;
    return this.islandShore;
  },

  // (9.1.32) The level, then perhaps a time credit lying in it.
  _setupChaosLevel() {
    this._chaosSetupLevel();
    this._chaosCreditLay();
    this._chaosHealthRoll();
  },

  // (10.0.22, the bug hunt) How loud the next level keeps the background the elevator brings in: it rises through the doors to
  // that, no louder. (It rose to 0.8 and dropped by up to nearly half the moment a museum, park, cave, toy floor or wing began.)
  _chaosPreviewLevel() {
    const st = this.chaosNext;
    if (st === MONASTERY) return AMBIENCE_LEVEL * (MK_WINGS[this.chaosMkWing] || MK_WINGS[0]).level;
    return st === MUSEUM ? MU_AMBIENCE : st === PARK ? PK_AMBIENCE : st === VOLCANIC ? VC_AIR_LEVEL : st === TOYMEMORY ? TM_AMB_LEVEL : AMBIENCE_LEVEL;
  },

  _chaosSetupLevel() {
    // A sound the elevator has already faded in for this level, if any.
    const preview = this.chaosPreview || null;
    let keep = null; let keepM = null;
    if (preview) {
      const amb = this.islandAmb || {};
      keep = amb.surface || null;
      amb.surface = null;
      // A shore's muffled twin, started in step with it, is kept too when the next
      // level is an island, so its ride down still crossfades cleanly.
      if (this.chaosNext === ISLAND && keep) {
        keepM = amb.muffled || null;
        amb.muffled = null;
      }
      this.chaosPreview = null;
    }
    this._chaosClearEverything([keep, keepM]);
    if (keep) keep.setVolume(this._chaosPreviewLevel());

    // Totally random, from every kind of level - unless the ride up chose already.
    this.state = this.chaosNext || this._chaosPickNext();
    this.chaosCreditsLeft = this.state === WORLD ? 0 : this._chaosCreditDeal();      // (10.0.17) the time credit lying in this level, in one of three
    this.chaosCreditIn = 0;
    this._syncRoom();
    this.chaosNext = null;
    this.chaosAdopt = keep ? [preview, keep, keepM] : null;
    // (The desktop lets go of the previewed drone's muffled copy here; the web's
    // copies come in the sound packs and are let go by the audio engine itself.)
    this.playerPos = [0.0, 0.0];
    this.playerFacing = [0, -1];
    if (this.state === TOWER) { this._chaosSetupTower(); return; }
    if (this.state === DRIVE) { this._chaosSetupDrive(); return; }
    if (this.state === ISLAND) { this._chaosSetupIsland(); return; }
    if (this.state === FINDVOICE) { this._chaosSetupFindVoice(); return; }
    if (this.state === ABYSS) { this._chaosSetupAbyss(); return; }
    if (this.state === EDGE) { this._chaosSetupEdge(); return; }
    if (this.state === VOLCANIC) { this._chaosSetupVolcanic(); return; }      // (8.2.0: volcanic.js)
    if (this.state === TOYMEMORY) { this._chaosSetupToyMemory(); return; }   // (8.2.0: toymemory.js)
    if (this.state === MONASTERY) { this._chaosSetupMonastery(); return; }   // (10.0.0: monastery.js)
    if (this.state === SHIP) { this._chaosSetupShip(); return; }   // (11.0.0: ship.js)
    if (this.state === PARK) { this._chaosSetupPark(); return; }
    if (this.state === MUSEUM) { this._chaosSetupMuseum(); return; }
    if (this.state === CURSED) { this._chaosSetupCursed(); return; }
    if (this.state === WIZARD) { this._chaosSetupWizard(); return; }
    if (this.state === WORLD) { this._chaosSetupWorld(); return; }
    if (this.state === BATTLE) {
      this.battleLevel = this._chaosStep();
      this.arenaLimit = 40.0;
    } else {
      this.labyrinthLevel = this._chaosStep();
    }

    const adopt = this.chaosAdopt;
    this.chaosAdopt = null;
    if (this.state === STANDARD) {
      const ambIdx = this._pickAmb('lab');
      if (adopt && adopt[0] === LABYRINTH_DRONES[ambIdx]) {
        this.ambienceChannel = adopt[1];     // already playing, faded in by the ride
      } else {
        this.ambienceChannel = this.audio.play(LABYRINTH_DRONES[ambIdx], { loops: -1, volume: 0.8, fadeMs: CHAOS_AMBIENCE_FADE * 1000 });
      }
      // Chaos is played by ear: no level announcement. The new drone says it.
      this.generateLabyrinth(false);
    } else {
      // Drums and drone picked independently.
      this._battleSwapBeat(CHAOS_AMBIENCE_FADE);
      if (adopt && adopt[0] === BATTLE_DRONES[this.battleAmbIdx]) {
        this.ambienceChannel = adopt[1];     // the drone the ride brought in
      } else {
        this._battleSwapAmb(CHAOS_AMBIENCE_FADE);
      }
      // Ammo deliberately NOT reset here: battles keep their own ammo across the run.
      this.kills = 0;
      this.spawnedEnemies = 0;
      this.ammoSpawns = 0;
      this.battleExitActive = false;
      this.inWaveBreak = false;
      this.waveBreakTimer = 0.0;
    }
  },

  // A chaos tower level is one floor of the run's single ongoing climb.
  _chaosSetupTower() {
    this.chaosTowerFloors += 1;
    this.arenaLimit = 35.0;
    this._setupTowerFloor();
    if (this._chaosCreditHere()) this._chaosTowerCredit();
  },

  _chaosTowerCredit() {
    const a = this.arenaLimit;
    for (let i = 0; i < 200; i++) {
      const tx = uniform(-a * 0.95, a * 0.95);
      const ty = uniform(-a * 0.95, a * 0.95);
      if (Math.hypot(tx - this.playerPos[0], ty - this.playerPos[1]) < 15.0) continue;
      if (i < 150 && this.chaosHealth && this.chaosHealth.pos && Math.hypot(tx - this.chaosHealth.pos[0], ty - this.chaosHealth.pos[1]) < CHAOS_CREDIT_CLEAR) continue;
      this.timeCredit = chaosCredit(tx, ty);
      // Registered with the tower's loops so it stops with the floor.
      this.timeCredit.channel = this._towerLoop('credit', this.timeCredit.beaconName);
      return;
    }
  },

  // A chaos driving level: shoot the quota, then drive through the exit.
  _chaosSetupDrive() {
    this.chaosDriveCount = this._chaosStep();
    const k = this.chaosDriveCount;
    this.driveLane = Math.floor(DRIVE_LANES / 2);
    this.driveSpeed = 0.0;
    this.driveDist = 0.0;
    this.driveTravelled = 0.0;
    this._driveResetFeatures();
    // Each driving level starts further into the road's difficulty ramp.
    this.driveElapsed = CHAOS_DRIVE_RAMP_STEP * (k - 1);
    this.driveThings = [];
    this.driveKills = 0;
    this.chaosDriveExitSeen = false;
    this.driveBand = -1;
    this.driveLoops = {};
    const adopt = this.chaosAdopt;
    this.chaosAdopt = null;
    if (adopt && adopt[0] === 'engine_0') {
      // The idling engine the ride faded in gives way, over the engine's own blend
      // time, to the same idle started properly on the road. The same sound, so it
      // is not heard as a change.
      adopt[1].fadeout(DRIVE_ENGINE_BLEND);
    }
    this.driveAccelerating = false;
    // A finger (or up arrow) still held from the road before keeps accelerating.
    this.driveUpHeld = !!(this.gestures && this.gestures.accelHeld);
    this.driveSpawnAt = 40.0;
    this.driveGrace = 3.0;
    this.drivePendingItem = null;
    this.driveSwerve = 0.0;
    // Driven past, it comes again.
    this.chaosRoadCredit = this._chaosCreditHere() ? pickChaosCredit(rand()) : 0;
    this.chaosRoadCreditSeen = false;
    // (10.0.22, Russell, 24 December 2026: "On the road from the start", as every other level's credit lies there from the
    // start: it began 250 to 700 metres in, and a road won before that, one in five, never had it.)
    this.driveNextCredit = this.chaosRoadCredit ? this.driveDist : Infinity;
    this.chaosDriveQuota = CHAOS_DRIVE_QUOTA_BASE + k;
    this._driveEngine();
  },

  // Once the quota is shot, an exit waits on the road: the Morse signal of the
  // battle exits, in a lane with nothing coming at you. Miss it and another comes.
  _chaosDriveExitCheck() {
    if (this.driveKills < this.chaosDriveQuota) return;
    if (this.driveThings.some((t) => t.kind === 'exit')) return;
    // Not while any car is still on the road, either kind: whatever is left has to
    // be passed, dodged or shot first.
    if (this.driveThings.some((t) => t.kind === 'car')) return;
    // (10.0.22, the bug hunt) Never in the lane of a credit still ahead: driving for the credit, you were taken through the
    // exit just in front of it, and the credit was gone.
    const held = this._driveItemLanesAhead(); const oncoming = this._driveOncomingLanesAhead();
    const open = [0, 1, 2].filter((i) => i < DRIVE_LANES && !held.has(i) && !oncoming.has(i));
    const lane = open.length ? choice(open) : this._driveItemLane();
    if (lane === null) return;
    this.driveThings.push(new RoadThing('exit', lane, this.driveDist + DRIVE_HORIZON * 0.9));
    // From here the level is won (see _chaosExitOpen), even if this exit is missed
    // and the next one has to come along.
    this.chaosDriveExitSeen = true;
  },

  // A chaos island level: one full island - clear it, find its key on the seabed,
  // and ride the elevator up.
  _chaosSetupIsland() {
    this.chaosIslandCount = this._chaosStep();
    this.islandNumber = this.chaosIslandCount;
    if (this.islandCrossed === undefined) this.islandCrossed = 0;
    this.islandDeath = '';
    this.islandRide = null;
    this.islandItems = [];
    this.islandCarryingDiver = false;
    if (!this.islandShoreOrder) this.islandShoreOrder = [];
    const adopt = this.chaosAdopt;
    this.chaosAdopt = null;
    // Web: the ride is a long recording, decoded ahead (as startIsland does).
    this.audio.prepare('elevator_ride');
    this.islandAmb = { under: this.audio.play('underwater', { loops: -1, volume: 0.0 }) };
    if (adopt && adopt[0] === this.islandShore) {
      // This island's shore came in with the ride, with its muffled twin in step
      // beside it; both carry straight on.
      this.islandAmb.surface = adopt[1];
      let twin = adopt.length > 2 ? adopt[2] : null;
      if (!twin) twin = this.audio.play(this._islandMuffled(this.islandShore), { loops: -1, volume: 0.0 });
      this.islandAmb.muffled = twin;
    } else {
      // The ride's preview already dealt this island its shore; only draw a new one
      // if there was no preview at all.
      if (!this.islandShoreDealt) this.islandShore = this._islandNextShore();
      this._islandPlayShore(this.islandShore, ISLAND_SURFACE_VOLUME, CHAOS_AMBIENCE_FADE * 1000);
    }
    this.islandShoreDealt = false;
    this._islandNewIsland();
  },

  // A Find the Voice stage (findvoice.js): its quota, its lives (the run's own
  // three), its creature as fast as this many stages make it.
  _chaosSetupFindVoice() {
    const firstFv = !this.chaosFvCount;
    this.chaosFvCount = this._chaosStep();
    this.chaosFvQuota = Math.min(CHAOS_FV_QUOTA_MAX, randint(CHAOS_FV_QUOTA_FIRST[0], CHAOS_FV_QUOTA_FIRST[1]) + CHAOS_FV_QUOTA_GROW * (this.chaosFvCount - 1));
    const adopt = this.chaosAdopt;
    this.chaosAdopt = null;
    const stem = this.chaosFvPreviewStem
      || (firstFv && this.audio.has(FV_FIRST_BACKGROUND) ? FV_FIRST_BACKGROUND : null);
    this.chaosFvPreviewStem = null;
    this._fvBegin({ chaos: true, level: this.chaosFvCount, quota: this.chaosFvQuota, lives: this.chaosFvLives,
      background: stem, adopt: adopt && adopt[1] ? adopt[1] : null });
  },

  // A Ship level (ship.js, web 11.0.0): repairs to make, then the exit. Sunk first, she costs time, and the next level begins.
  _chaosSetupShip() {
    const n = this._chaosStep();
    this.chaosAdopt = null;
    this._shBegin({ chaos: true, quota: Math.min(SH_CHAOS_QUOTA[2], SH_CHAOS_QUOTA[0] + SH_CHAOS_QUOTA[1] * (n - 1)), at: SH_CHAOS_AT[0] + SH_CHAOS_AT[1] * (n - 1) });
  },

  // A Monastery level (monastery.js, web 10.0.0): monks to free in one wing, any of the six, then the exit.
  _chaosSetupMonastery() {
    const n = this._chaosStep();
    const adopt = this.chaosAdopt;
    this.chaosAdopt = null;
    const wing = this.chaosMkWing ?? randint(0, MK_WINGS.length - 1);
    this.chaosMkWing = null;
    this._mkBegin({ chaos: true, quota: Math.min(CHAOS_MK_QUOTA[2], CHAOS_MK_QUOTA[0] + CHAOS_MK_QUOTA[1] * (n - 1)), far: 2 * n - 1, wing,
      adopt: adopt && adopt[1] ? adopt[1] : null });
  },

  // An Abyss stage (abyss.js): its quota of cases, its lives (the run's own three).
  // Lightning strikes the moment it begins.
  _chaosSetupAbyss() {
    this.chaosAbyssCount = this._chaosStep();
    this.chaosAbyssQuota = Math.min(AB_CHAOS_QUOTA_MAX, randint(AB_CHAOS_QUOTA_FIRST[0], AB_CHAOS_QUOTA_FIRST[1]) + AB_CHAOS_QUOTA_GROW * (this.chaosAbyssCount - 1));
    const adopt = this.chaosAdopt;
    this.chaosAdopt = null;
    this._abBegin({ chaos: true, quota: this.chaosAbyssQuota, lives: this.chaosAbyssLives,
      adopt: adopt && adopt[1] ? adopt[1] : null });
  },

  // An Edge level (edge.js, web 8.0.0): one crossing, six bends the first time in a run
  // and two more each time, at most twelve (8.0.3), laid out ahead of the way you face. The
  // chaos clock runs through it and the buzzer puts thirty seconds on it, sixty after a fall (8.1.4); a fall
  // costs 35 health and lands you on the abyss's floor below, with cases to smash and an
  // elevator back up (8.1.0: edge.js _edLand, abyss.js `below`, edge.js _edReturn).
  _chaosSetupEdge() {
    this.chaosEdgeCount = this._chaosStep();
    const adopt = this.chaosAdopt;
    this.chaosAdopt = null;
    this.ed = null;
    this._edBegin({ chaos: true, crossing: this.chaosEdgeCount, adopt: adopt && adopt[1] ? adopt[1] : null });
  },

  // A Volcanic Caves level (volcanic.js, web 8.2.0): reach the hole two times in the run's first
  // such level, one more each level after, at most five, each hole a new cave as deep as the
  // holes reached so far. A bomb costs health and time there instead of a restart. The chaos
  // clock runs, and waits while you drop.
  _chaosSetupVolcanic() {
    this.chaosVolcanicCount = this._chaosStep();
    const adopt = this.chaosAdopt;
    this.chaosAdopt = null;
    this.vc = null;
    const n = this.chaosVolcanicCount;
    this._vcBegin({ chaos: true, depth: n, holes: vcChaosHolesFor(n), adopt: adopt && adopt[1] ? adopt[1] : null });
  },

  // A water park (park.js, web 7.0.0): one park, three attractions the first time in a
  // run and one more each time, at most six; its attractions as hard as this many
  // parks make them. Each token is ten seconds on the chaos clock (8.1.5; fifteen until then).
  _chaosSetupPark() {
    this.chaosParkCount = this._chaosStep();
    this.chaosParkSize = Math.min(PK_CHAOS_MAX, PK_CHAOS_FIRST + PK_CHAOS_GROW * (this.chaosParkCount - 1));
    const adopt = this.chaosAdopt;
    this.chaosAdopt = null;
    this.pk = null;
    this._pkBegin({ chaos: true, park: this.chaosParkCount, count: this.chaosParkSize,
      adopt: adopt && adopt[1] ? adopt[1] : null });
  },

  // A museum (museum.js, web 7.2.0): one museum, three memories the first time in a run
  // and one more each time, at most eight; its pools and creatures as this many museums
  // make them. A memory puts no time on the chaos clock (7.2.15; it was twenty seconds,
  // a fiery one thirty).
  _chaosSetupMuseum() {
    this.chaosMuseumCount = this._chaosStep();
    const adopt = this.chaosAdopt;
    this.chaosAdopt = null;
    const next = this.chaosMuNext;
    this.chaosMuNext = null;
    this.mu = null;
    const k = this.chaosMuseumCount;
    this._muBegin({ chaos: true, museum: k, count: museumMemoriesFor(k), ch: next ? next.ch : null, stem: next ? next.stem : null,
      adopt: adopt && adopt[1] ? adopt[1] : null });
    if (this.mu && this.mu.ch) this.chaosMuLast = this.mu.ch.id;
  },

  // The Cursed Park (cursedpark.js, web 8.3.0): silence, and rides hunting you, one after another since 9.1.47; three at
  // first, one more each step, at most seven. No wizard. Only a destroyed ride gives time (ten seconds);
  // a hit costs 25 health. Its lightning shots are the run's own, kept from one stage to the next.
  _chaosSetupCursed() {
    this.chaosCursedCount = this._chaosStep();
    this.chaosAdopt = null;
    this.cp = null;
    const n = Math.min(CP_CHAOS_RIDES[2], CP_CHAOS_RIDES[0] + CP_CHAOS_RIDES[1] * (this.chaosCursedCount - 1));
    this._cpBegin({ chaos: true, rides: n });
  },

  // Wizard (wizard.js, web 8.4.0): one round against the wizard, with his rides and his glass cases since 9.1.47; his hits,
  // speed and rides by this count (cursedpark.js _cpFightBegin); two seconds for every hit, 25 health for his
  // bolt, the exit when he falls. Its lightning shots are the Cursed Park stages'.
  _chaosSetupWizard() {
    this.chaosWizardCount = this._chaosStep();
    this.chaosAdopt = null;
    this.cp = null;
    this._cpBegin({ chaos: true, wz: true });
  },

  // A world stage (ultimate.js _utChaosStart): a random world, for its own length.
  _chaosSetupWorld() {
    this.chaosWorldCount += 1;
    this.chaosAdopt = null;
    this._utChaosStart();
  },

  // next_level's chaos part (game.js's nextLevel has already counted the level).
  _chaosNextLevel() {
    // Ten points for any finished level that is not an island; islands pay their
    // own points as they are played.
    // (A world stage pays as Ultimate Mode does, as it is played: nothing for its end.)
    if (this.state !== ISLAND && this.state !== WORLD && !(this.sh && this.sh.sunk)) this.chaosPoints += CHAOS_POINTS_LEVEL;
    this._chaosLowCheck();       // (a tower floor warns higher up: what counts as low is this level's again)
    // Timer is NOT reset - it keeps counting down across the whole run.
    if (this.chaosPreview) {
      // The elevator ride up out of an island has already faded the next level's
      // sound in: the ride was the pause. Straight on.
      this._setupChaosLevel();
    } else {
      this._chaosBeginGap();
    }
  },

  // ---------------------------------------------------------------- the shared health
  // Something hurt you: it comes off the run's one health bar. True if that ended
  // the run (`why`: 'hit', 'catch', 'drown', 'crash', for the closing words).
  _chaosHitDamage() { return CHAOS_HIT; },
  _chaosCrashDamage() { return CHAOS_CRASH; },
  _chaosCatchDamage() { return CHAOS_CATCH; },

  // (11.5.0) After every hit the voice says the health left, `word` before it ("Caught."), unless the low-health
  // warning has just said it. `word` null: whoever calls says it.
  _chaosHurt(n, why, word = '') {
    this.towerHp = Math.max(0, Math.round(this.towerHp - n));
    this.chaosHitGrace = CHAOS_HIT_GRACE;
    if (this.towerHp <= 0) {
      this.chaosDeath = why;
      this.triggerGameOver();
      return true;
    }
    const warned = this.towerLowWarned;
    this._chaosLowCheck();
    if (word !== null) this._chaosSayLeft(warned, word);
    return false;
  },
  // (Left out only when this very hit brought the Health low line, which it would cut off.)
  _chaosSayLeft(warned, word = '') {
    if (!warned && this.towerLowWarned) return;
    this.tts.speak(`${word}${word ? ' ' : ''}${healthLeft(this.towerHp)}`, { interrupt: true });
  },

  // The low-health warning, once each time health falls to CHAOS_LOW (or the
  // tower's own, higher, line on a tower floor): the three falling notes and the
  // voice saying how much is left. Healed above it, it can warn again.
  _chaosLowCheck(low = CHAOS_LOW) {
    if (this.towerHp > low) { this.towerLowWarned = false; return; }
    if (this.towerLowWarned) return;
    this.towerLowWarned = true;
    this.audio.play('health_low', { keep: true });
    this.tts.speak(`Health low. ${this.towerHp}.`, { interrupt: true });
  },

  // In chaos, is this level won, with only its exit to come or to reach? From then
  // on no credit appears. A battle once its Morse exit sounds; a road once its quota
  // is shot; a tower floor once its stairs appear.
  _chaosLevelWon() {
    if (!this.chaosMode) return false;
    if (this.state === DRIVE) return this.driveKills >= (this.chaosDriveQuota ?? Infinity);
    return this._chaosExitOpen();
  },

  // In chaos, has this level been won with only its exit left to reach? A
  // labyrinth never: there the exit is the whole level.
  // (10.0.15, Russell, 23 December 2026: "the clock should keep running if an exit is open".) The chaos clock waits now only while
  // a character or the wizard speaks, and in the moments you can do nothing: between levels, in an elevator, on a climb, in a fall.
  _chaosExitOpen() {
    if (!this.chaosMode) return false;
    const st = this.state;
    if (st === BATTLE) return !!this.battleExitActive;
    if (st === TOWER) return !!this.towerStairsActive;
    if (st === DRIVE) return !!this.chaosDriveExitSeen;
    if (st === FINDVOICE) return !!(this.fv && this.fv.exit);
    if (st === ABYSS) return !!(this.ab && this.ab.exit);
    // (The Edge: from 8.0.4 the clock runs through the level, as it does in a labyrinth;
    // 8.0.0 to 8.0.3 it waited for the whole level.)
    if (st === PARK) return !!(this.pk && this.pk.exit);
    if (st === MUSEUM) return !!(this.mu && this.mu.door);
    if (st === MONASTERY) return !!(this.mk && this.mk.exit);
    if (st === SHIP) return !!(this.sh && this.sh.exit);
    if (st === CURSED || st === WIZARD) return !!(this.cp && this.cp.exit);
    return false;
  },

  // ---------------------------------------------------------------- a time credit on any kind of level (9.1.32)
  // Whether this level has one still to lay. (Tests that count every second turn them off, as the
  // chests are: window.__elNoChests.)
  _chaosCreditHere() {
    if (typeof window !== 'undefined' && window.__elNoChests) return false;
    return (this.chaosCreditsLeft || 0) > 0;
  },

  // (10.0.17) One level in every three has a time credit: 1 if this one has it, 0 if not. Worlds are not asked. (Tests that need one in
  // every level: window.__elCredits.)
  _chaosCreditDeal() {
    if (typeof window !== 'undefined' && window.__elCredits) return 1;
    if (!this.chaosDeck || this.chaosDeck.at >= CHAOS_CREDIT_EVERY) this.chaosDeck = { at: 0, has: Math.floor(rand() * CHAOS_CREDIT_EVERY) };
    const deck = this.chaosDeck;
    return deck.at++ === deck.has ? 1 : 0;
  },

  // The level's credit is yours. (Were there another, it would be heard a moment later: 10.0.0 to 10.0.16.)
  _chaosCreditTook() {
    this.chaosCreditsLeft = Math.max(0, (this.chaosCreditsLeft || 0) - 1);
    this.chaosCreditIn = this.chaosCreditsLeft > 0 ? CHAOS_CREDIT_NEXT : 0;
  },

  // Every frame of a chaos run: the credit that lies there, or the wait for the next. It waits while you ride, swim or
  // are down on a seabed or below the Edge, and is laid from where you stand then.
  _chaosCreditFrame(dt) {
    if (this.chaosCredit) this._chaosCreditTick();
    if (this.chaosHealth) this._chaosHealthFrame(dt);
    if (!(this.chaosCreditIn > 0) || this.isPaused || !this.playing || this.state === STATE_CHAOS_GAP) return;
    if ((this.pk && (this.pk.at || this.pk.ride)) || (this.cp && this.cp.under) || (this.ab && this.ab.below) || (this.sh && this.sh.deck)) return;
    this.chaosCreditIn -= dt;
    if (this.chaosCreditIn > 0) return;
    this.chaosCreditIn = 0;
    if (!this._chaosCreditHere()) return;
    const st = this.state; let laid = true;
    if (st === STANDARD) laid = this._labNextCredit();
    else if (st === TOWER) this._chaosTowerCredit();
    else if (st === DRIVE) { this.chaosRoadCredit = pickChaosCredit(rand()); this.chaosRoadCreditSeen = false; this.driveNextCredit = this.driveDist; }
    else if (st === ISLAND) laid = this._islandNextCredit();
    else if (st === EDGE) laid = this._edNextCredit();
    else laid = this._chaosCreditLay(true);
    if (!laid) this.chaosCreditIn = CHAOS_CREDIT_NEXT;      // (no room for it just now)
  },

  // The kinds with no credit code of their own: a battle, a Find the Voice room, an abyss, a water park, the
  // cursed park, the wizard, a museum and a toy memory floor. (Labyrinths, towers, roads, islands, the Edge,
  // caves and worlds lay their own.) It lies there from the level's start, and only leaving or taking it ends it.
  _chaosCreditLay(force = false) {
    this._chaosCreditGone();
    if (!(force || this._chaosCreditHere())) return false;
    const pos = this._chaosCreditPlace(this.chaosHealth && this.chaosHealth.pos ? [this.chaosHealth.pos] : [], CHAOS_CREDIT_CLEAR);
    if (!pos) return false;
    const credit = chaosCredit(pos[0], pos[1]);
    if (this.state === BATTLE) {          // a battle's is the game's own (game.js _updateTimeCredit), as loud as its other beacons
      this.timeCredit = credit;
      credit.channel = this.audio.play(credit.beaconName, { loops: -1, volume: 0.0 });
      this._updateTimeCredit();
      return true;
    }
    this.chaosCredit = credit;
    this._chaosCreditTick();
    return true;
  },

  // A place for a credit in one of those levels, `gap` units or more from each of `beacons` (10.0.16); null: none.
  _chaosCreditPlace(beacons = [], gap = 0) {
    const spot = this._chaosCreditSpots();
    if (!spot) return null;
    let pos = null;
    for (let i = 0; i < 400 && !pos; i++) {
      const a = uniform(0, Math.PI * 2); const d = uniform(CHAOS_CREDIT_NEAR[0], CHAOS_CREDIT_NEAR[1]);
      const p = [this.playerPos[0] + Math.sin(a) * d, this.playerPos[1] - Math.cos(a) * d];
      const apart = CHAOS_CREDIT_CLEAR * (i < 250 ? 1 : 0.6);      // (closer, where a crowded level leaves no room)
      if (Math.abs(p[0]) > spot.lim || Math.abs(p[1]) > spot.lim) continue;
      if (spot.away.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < apart)) continue;
      if (spot.ok && !spot.ok(p)) continue;
      if (beacons.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < gap)) continue;
      pos = p;
    }
    return pos;
  },

  // Where one may lie: how far from the middle, what to keep clear of, and any other rule.
  _chaosCreditSpots() {
    const st = this.state;
    if (st === BATTLE) return { lim: 38.0, away: [] };
    if (st === FINDVOICE && this.fv) return { lim: FV_ARENA - 3.0, away: [[this.fv.creature.x, this.fv.creature.y], ...(this.fv.guide && this.fv.guide.pos ? [this.fv.guide.pos] : [])] };
    if (st === ABYSS && this.ab) return { lim: Infinity, away: [...this.ab.cases.map((c) => [c.x, c.y]), ...this.ab.creatures.map((c) => [c.x, c.y])] };
    if (st === PARK && this.pk) {
      const pk = this.pk;
      // Clear of every attraction, and of a wave pool's whole length.
      const away = [];
      for (const t of pk.attractions) {
        away.push(t.pos);
        if (t.kind === 'wave' && t.token) for (let k = 1; k <= 5; k++) away.push([t.pos[0] + (t.token[0] - t.pos[0]) * k / 5, t.pos[1] + (t.token[1] - t.pos[1]) * k / 5]);
      }
      return { lim: pk.limit - 3.0, away };
    }
    if (st === MUSEUM && this.mu) {
      const mu = this.mu;
      return { lim: MU_HALF - 4.0, away: [...mu.memories.map((m) => m.pos)],
        ok: (p) => mu.pools.every((q) => Math.hypot(p[0] - q.pos[0], p[1] - q.pos[1]) > q.r + 4.0) && (!mu.can || mu.can(p)) };
    }
    if ((st === CURSED || st === WIZARD) && this.cp) return { lim: CP_LIMIT - 4.0, away: [] };
    if (st === MONASTERY && this.mk) return { lim: MK_CHAOS_HALF - 3.0, away: this.mk.key ? [this.mk.key.pos] : [] };
    // (11.0.0) On the ship's lower deck, clear of its stores, its stairs and its engine.
    if (st === SHIP && this.sh) return { lim: 27.0, away: [SH_STAIRS, SH_ENGINE, ...Object.values(SH_SUPPLIES).filter((s) => s.deck === 0).map((s) => s.pos)], ok: (p) => Math.abs(p[0]) <= 12.0 };
    if (st === TOYMEMORY && this.tm) return { lim: TM_ARENA - 3.0, away: this.tm.box ? [this.tm.box.pos] : [] };
    return null;
  },

  // Every frame: its beacon from where it lies, and taking it when you reach it (one step).
  _chaosCreditTick() {
    const c = this.chaosCredit;
    if (!c || this.isPaused) return;
    if (this.state === STATE_CHAOS_GAP || !this._chaosCreditSpots()) return;     // (the help, a menu)
    // On a ride or in a pool of the water park, or under the cursed park's water, it waits, silent, as everything else there
    // does. (9.1.48: until then its beacon went on just as loud and on the same side, however you swam or turned.)
    if ((this.pk && (this.pk.at || this.pk.ride)) || (this.cp && this.cp.under) || (this.sh && this.sh.deck)) { if (c.channel) { c.channel.fadeout(200); c.channel = null; } return; }
    if (c.channel && !c.channel.busy) c.channel = null;
    if (!c.channel && this.audio.has(c.beaconName)) c.channel = this.audio.play(c.beaconName, { loops: -1, volume: 0.0 });
    const [l, r, d] = this._chaosCreditLevels([c.x, c.y]);
    const g = this._chaosCreditGain();
    if (c.channel) c.channel.setVolume(l * g, r * g, this._behind([c.x, c.y]));
    if (d >= 3.0) return;
    if (c.channel) c.channel.stop();
    this.chaosCredit = null;
    this.audio.play(chaosCreditCoins(c.value), { keep: true });
    this._chaosAddTime(c.value);
    this._chaosCreditTook();
  },

  _chaosCreditGain() { return this.tm && this.tm.phase !== 'box' ? CHAOS_CREDIT_TOY_GAIN : CHAOS_CREDIT_GAIN; },

  _chaosCreditGone() {
    if (this.chaosCredit && this.chaosCredit.channel) this.chaosCredit.channel.stop();
    this.chaosCredit = null;
  },

  // (9.1.32, Russell, 20 December 2026: "instead of each level getting harder and harder individually ... everything
  // should get harder over time, similar to how ultimate mode works") How hard the level about to begin is, the same
  // number for every kind: 1 at first, one more every CHAOS_STEP_SECONDS played (a paused game does not count). Until then each kind went by its own count, so that
  // in a run of ten levels or so nearly everything was at its easiest. Each kind makes of it what it made of its count.
  _chaosStep() { return 1 + Math.floor((this.chaosPlayed || 0) / CHAOS_STEP_SECONDS); },

  // The run's shots and tower items, as every report of every Chaos level says them (9.1.32, Russell).
  _chaosSupplies() {
    const n = this.ammo; const i = this.towerItems;
    return `${n} shot${n === 1 ? '' : 's'}. ${i} item${i === 1 ? '' : 's'}.`;
  },

  // Seconds onto the chaos clock, its announcements put right.
  _chaosAddTime(secs) {
    this.timeLeft += secs;
    this.lastBeepSecond = -1;
  },

  // ---------------------------------------------------------------- the treasure chest
  // The open exit's position, on a level a chest can lie on; otherwise null.
  _chaosExitPos() {
    const st = this.state;
    if (st === BATTLE) return this.battleExitActive ? this.exitPos : null;
    if (st === TOWER) return this.towerStairsActive ? this.towerStairsPos : null;
    if (st === FINDVOICE) return this.fv && this.fv.exit ? this.fv.exit.pos : null;
    if (st === ABYSS) return this.ab && this.ab.exit ? this.ab.exit.pos : null;
    if (st === PARK) return this.pk && this.pk.exit ? this.pk.exit.pos : null;
    if (st === MUSEUM) return this.mu && this.mu.door ? this.mu.door.pos : null;
    if (st === MONASTERY) return this.mk && this.mk.exit ? this.mk.exit.pos : null;
    if (st === CURSED || st === WIZARD) return this.cp && this.cp.exit ? this.cp.exit.pos : null;
    return null;
  },

  // Every frame the exit is open (from _advanceTimer): once a level, perhaps a chest;
  // then its chime, and opening it when you reach it.
  _chaosChestUpdate() {
    if (!this.chaosMode) return;
    if (!this.chaosChestRolled) {
      const exit = this._chaosExitPos();
      if (!exit) return;
      this.chaosChestRolled = true;
      // (Tests that count every second and point turn chests off: window.__elNoChests.)
      const off = typeof window !== 'undefined' && window.__elNoChests;
      if (!off && rand() < CHAOS_CHEST_CHANCE) this._chaosChestPlace(exit);
    }
    const c = this.chaosChest;
    if (!c) return;
    const [l, r, d] = this._chaosCreditLevels(c.pos);
    if (c.channel) c.channel.setVolume(l, r, this._behind(c.pos));
    if (d < CHAOS_CHEST_REACH) this._chaosChestOpen();
  },

  _chaosChestPlace(exit, force = false) {
    const p = this.playerPos;
    const dx = p[0] - exit[0]; const dy = p[1] - exit[1]; const d = Math.hypot(dx, dy);
    if (d < CHAOS_CHEST_FROM_EXIT + 1.0 && !force) return false;       // you are at the exit already
    const u = d > 0.01 ? [dx / d, dy / d] : [0, 1];
    let pos = [exit[0] + u[0] * CHAOS_CHEST_FROM_EXIT, exit[1] + u[1] * CHAOS_CHEST_FROM_EXIT];
    if (this.state === MUSEUM && this._muOutOfPools) { pos = this._muOutOfPools(pos); if (!pos) return false; }
    const beacon = CHAOS_CHEST_BEACONS.find((n) => this.audio.has(n));
    this.chaosChest = { pos, channel: beacon ? this.audio.play(beacon, { loops: -1, volume: 0.0 }) : null };
    return true;
  },

  _chaosChestGone() {
    if (this.chaosChest && this.chaosChest.channel) this.chaosChest.channel.stop();
    this.chaosChest = null;
    this.chaosChestRolled = false;
  },

  _chaosChestOpen() {
    const c = this.chaosChest;
    if (c && c.channel) c.channel.stop();
    this.chaosChest = null;
    const open = aliasRecording(this.audio, 'evt_chest_open', 'event_sfx_file_evt_chest_open') || (this.audio.has('treasure_pickup') ? 'treasure_pickup' : null);
    if (open) this.audio.play(open, { keep: true });
    this.audio.play(CHEST_COINS, { keep: true });      // (10.0.0, Russell: the shower of coins, every chaos credit's until then)
    // (10.0.0: health and points, both; two of time, health and points until then.)
    const words = [];
    for (const k of ['health', 'points']) {
      if (k === 'health') {
        const got = Math.min(CHAOS_CHEST_HEALTH, CHAOS_HEALTH_MAX - this.towerHp);
        this.towerHp += got;
        this._chaosLowCheck();
        words.push(`${got} health`);
      } else {
        this.chaosPoints = (this.chaosPoints || 0) + CHAOS_CHEST_POINTS;
        words.push(`${CHAOS_CHEST_POINTS} points`);
      }
    }
    this.chaosChests = (this.chaosChests || 0) + 1;
    const said = words.join(' and ');
    this.tts.speak(`${said[0].toUpperCase()}${said.slice(1)}.`, { interrupt: true });
  },

  // Stereo levels for a chaos credit: heard from anywhere in the room, louder as
  // you close, never fully silent.
  _chaosCreditLevels(pos) {
    const dx = pos[0] - this.playerPos[0];
    const dy = pos[1] - this.playerPos[1];
    const dist = Math.hypot(dx, dy);
    const pan = dist > 0 ? dx / dist : 0.0;
    const vol = Math.max(CHAOS_CREDIT_FLOOR, 1.0 - dist / 45.0);
    return [vol * (1.0 - Math.max(0.0, pan)), vol * (1.0 - Math.max(0.0, -pan)), dist];
  },
};

// ------------------------------------------------------------------ help
// The desktop's two chaos sections, word for word, with the keys turned into
// gestures (T, a keyboard key, is kept as a keyboard's).
const HELP_SECTIONS = [
  ["Chaos Mode", [
    { title: "Chaos Mode", sound: null, desc: "Chaos mode is every mode at once, and the hardest one in the game. Each level is chosen at random from seventeen kinds: a labyrinth, a battle, one floor of a tower, a stretch of road, an island, a Find the Voice room, an abyss, the edge of an abyss, a water park, the cursed park, a round against the wizard, a museum, a volcanic cave, a toy memory floor, a monastery, a sinking ship, or, rarest of all, a world from World Survival Mode. Nothing ever tells you which one you are in. You work it out from what you hear, the labyrinth's drone, the battle drums, the tower's thin stairwell air, your engine, the shore, the guide calling, the lightning of an abyss, which strikes the moment you arrive, the gravel underfoot and the buzzer at the edge of an abyss, the busy pool and children of a water park, the silence of the cursed park and its rides coming at you, a character introducing themselves over their own world in a museum, the bubbling of a volcanic cave with your engine idling and bombs ticking, a calm fountain and a soft music box marking a box to walk into, a ring of keys shaken in a quiet monastery, the engine of a creaking ship, or a world's many places, and then you play it by that mode's rules. Finish a level and the next one begins at once, its air fading in over the old one; after a tower floor's stairs it waits until the climb is over and half a second more, with the floor's air still playing. That silence is the mark of a change of place: the stairs, an exit, a road's exit, and then quiet, and then somewhere new. The one exception is leaving an island: the elevator ride itself carries you across, and the next level's sound rises through its doors. Your score is points. Every level you finish that is not an island or a world is worth twenty. Islands are worth the most: everything island mode pays for enemies, guardians, treasure and rescued divers, plus one hundred for finishing the island. A world pays as World Survival Mode does, while you play it. There are no level numbers anywhere in chaos, only points, and when the run ends you hear your points. In the first five kinds of level the clock is the only thing that speaks, apart from the Low air warning on a seabed, which is kept because your air runs out there just as it does in island mode, the health you have left after a hit, the Health low warning, and what a health credit gives you; a Find the Voice room, an abyss, a water park, a museum, a volcanic cave, a toy memory floor and a world speak as those modes do. The walking levels of chaos, its labyrinths, battles, tower floors, islands, Find the Voice rooms, abysses, edges, water parks, museums, toy memory floors, monasteries and worlds, turn with you exactly as those modes do on their own: flick left or right to turn, swipe up to walk the way you face, and your facing carries from one walking level to the next. A road does not turn: there north is always ahead, as in driving mode, and the level after a road begins facing north. A volcanic cave turns with you as you drive, as Volcanic Caves does (see Volcanic Caves Driving and Turning)." },
    { title: "Chaos Rewards", sound: null, desc: "You earn time in chaos mode in one way only: by finding time credits. Nothing else gives time, not an enemy shot down, a car, a glass case, a ride, a treasure chest, or a finished level. One level in every three has a time credit, worth 60, 70 or 80 seconds, lying in it from its start, and no level ever has two. You never know which of the three it is, but there are never more than four levels in a row without one. A world has its own one or two, time or health (see Chaos Worlds). See Chaos Credits. About one level in seven has a health credit instead, heard by a shimmering chime (see Chaos Health). A finished level gives no health. Points come from what you do: any level but an island or a world gives 20; an island and a world pay their own points instead. A treasure chest lies near about one exit in twenty, and holds 25 health and 50 points. Time you can lose. A fall from the edge of an abyss takes 45 seconds, a ship that sinks 45, a crash on a road 30, a bomb in a volcanic cave 15, a mistake in a water park 10, and a creature on the floor below the edge 10. The clock has no upper limit: double tap, or press T on a keyboard, to hear how long you have left." },
    { title: "Chaos Health", sound: null, desc: "In chaos mode you have one health bar for the whole run, starting at 100, and there is no limit to how much health you can build up. A finished level gives none: your health comes from health credits, and now and then from a treasure chest or one of the wizard's glass cases. About one level in seven, of any kind, has a health credit lying in it from its start, never in a level that has a time credit, a world apart. You know it by its sound: a shimmering chime, where a time credit is a spinning beacon. Walk onto it, or drive into its lane on a road, and you drink it: 10, 20 or 30 health, the 20 the most common, added to what you have even above 100, and the voice says how much it gave and what you have now. The chime is the same for all three, so only the voice tells you which it was. It stays until you take it or leave the level; on a road it comes again if you drive past it, in a volcanic cave it lies in the next cave too, and on an island it is on the sand, never on the seabed, where a quiet chime like it belongs to an air vent. Now and then, when a level's exit opens, a treasure chest lies a couple of steps from the exit, on your way to it, heard by its sparkling chime, in a battle, a tower floor, a Find the Voice room, an abyss, a water park, a museum, a monastery, the cursed park or a round against the wizard: walk onto it to open it, for 25 health and 50 points. It is rare: one exit in twenty or so. Leave the level without it and it is gone. Everything that hurts you takes from it. In a battle or on an island, an enemy that reaches you costs 25 health and is gone, and the crowd of a battle groans; on an island the guardian's hit costs 40, and then it falls back for a few seconds. Run out of shots while it stands and it comes for you, but slower than you can run, so dash for the elevator: it will take you down to the seabed for more shots. If the seabed has none left, the guardian throws a cartridge somewhere on the island, with just the shots to finish it, and you have to reach it first. On a seabed, once your air runs out, you lose 10 health every second until you reach air again. A crash on a road costs 20 health as well as thirty seconds. In a Find the Voice room or an abyss, a creature catching you costs 25. On the edge of an abyss, a fall costs 35 health and 45 seconds, and you land on the glass floor of the abyss below, where a creature catching you costs 25 health and 10 seconds (see The Edge in Chaos Mode); if anything there leaves you no health, or the clock no time, the run is over. In a museum a creature only knocks you toward a pool, and a fall into a bottomless pool costs 50 health: you are pulled out, set down a couple of steps from it facing away, and for a few seconds no creature can reach you; with 50 or less left, the fall ends the run. In a volcanic cave, driving into a bomb head on costs 20 health and 15 seconds, and you drive on (see Volcanic Caves in Chaos Mode). On a toy memory floor, a wrong shot or a miss costs 10 health (see Toy Memory in Chaos Mode). In the cursed park, a ride that catches you costs 25 (see The Cursed Park in Chaos Mode), and so do the wizard's bolts and his rides; in return, one of his glass cases can hold 25 health (see Wizard in Chaos Mode). A tower's throws and a world's dangers take what they always take. A full heal from a chest in a world brings you back to 100 if you are below it, and other rewards simply add, with no limit. After every hit the voice says what you have left, such as 75 health left. When your health first falls to 35 or less, you hear three quick falling notes and the voice says Health low and how much you have left; heal above it and it can warn you again. When it reaches nothing, the run is over. Every double tap tells you your health, your shots and your tower items." },
    { title: "Chaos Time Limit", sound: null, desc: "You get exactly five minutes for the whole run. Not a range, the same five minutes every time, so one run is worth comparing to another. The clock never resets between levels, so survive as many as you can before it runs out. The time left is said at four, three, two and one minutes and at thirty seconds, with a beep every second over the last fifteen and the last five counted aloud, and every double tap tells you it, just before your points, or on a keyboard you can press T at any point to check it. The clock keeps running when an exit is open, so a credit you left behind costs you time to fetch. It waits only while a character or the wizard is speaking, and when there is nothing you can do: between levels, in an elevator, on a climb and in a fall. On the edge of an abyss the clock keeps running, as in a labyrinth, since the buzzer is the whole level. A fall costs forty-five seconds, the clock keeps running on the floor of the abyss below, a creature's catch there takes ten seconds, and the elevator back up gives no time; the clock stops for that ride, as for an island's (see The Edge in Chaos Mode). Only time credits put time on the clock, and one level in every three has one: see Chaos Rewards. In a volcanic cave, on a toy memory floor and in the cursed park the clock keeps running too; in a cave it waits only while you drop down a hole. In a world from World Survival Mode the clock waits while a character is telling you a story within three steps of you, and in its elevators, buses, water slides and falls. It also waits while a character speaks in the other levels: a museum's character introducing themselves or telling a memory's story, and the wizard's words, as a Wizard level begins and during the fight. A credit already lying in that level stays where it is, its beacon still sounding, and you can still take it for its time; so does a cartridge already out in a battle. No new cartridge appears once the level is won." },
    { title: "Chaos Supplies", sound: null, desc: "A chaos run has one supply of shots and one supply of tower items, just as it has one health bar. You start with 20 shots and 4 tower items, and what you have left at the end of any level is what you begin the next one with. Shots are for everything you fire: the laser in a battle, on an island and in a world, the shots down a road, and the lightning pistol in the cursed park and against the wizard. Every cartridge you pick up, on any of those levels, holds three to six shots, or two to six on an island, and adds to the same supply. Tower items are what you throw at a rival, on a tower floor and in a world's tower areas; each item you pick up there adds one, and reaching the top of a tower gives you several. Against the wizard your shots are in glass cases instead, five in each (see Wizard in Chaos Mode). Cartridges and tower items lie only on the levels where you use them, so save some for later: shots you waste on a road are shots you will not have in a battle. A labyrinth, a Find the Voice room, an abyss, the edge of an abyss, a water park, a museum, a volcanic cave and a ship use neither, and a toy memory floor's laser never runs out. A double tap, on every level, tells you your health, your shots and your tower items." },
    { title: "Chaos Battles", sound: null, desc: "A battle inside chaos mode is a level, and that makes it a different game from standard battle mode. It has a fixed number of enemies to eliminate, six at the start of a run, as in Battle Mode's first wave, and more the longer you have played, as its waves grow. Ammo keeps appearing on the floor while you fight, and once the last enemy is down a Morse code exit appears which you walk to in order to advance the run. There are no waves and no breaks here. Standard battle mode has none of that: no levels, no exit, and ammo only between waves. What the two share is the aiming, the sounds, the arena crowd, the louder beacons and the endless scaling, and the way enemies come: in turns, never all at once, though here the clock runs on between them. How many may be after you at once grows with the time you have played, up to four (see Chaos Getting Harder). The shots you use here are the run's one supply, shared with every other level (see Chaos Supplies), so do not waste them. The arena crowd is there too, as in battle mode: it roars when you shoot an enemy down, and here, since an enemy that reaches you costs health rather than the run (see Chaos Health), it groans when one does." },
    { title: "Chaos Battle Exit", sound: null, desc: "After eliminating every enemy in a chaos battle, find the exit to advance. Once it appears the round is over and your laser is disabled, so just head for it. A Morse code signal is the only thing marking it, and it carries everything you need: it pans left and right for the bearing and grows steadily louder as you close. There is no locating beep on top of it, because the room already has drums, ambience and everything the level made, and a second voice describing the same doorway would be one more thing to listen past." },
    { title: "Chaos Tower Floors", sound: null, desc: "A tower level in chaos is a single floor, and it has no clock of its own: the chaos clock runs there. Bring the rival down, climb the stairs, and you are sent to another level. The tower is one climb that runs through the whole chaos run: the next time a tower comes up you are on the next floor, with the run's one health bar and its one supply of tower items (see Chaos Supplies). Reaching the top of a tower still hands you its bonus items. Your health there is the chaos run's one health bar (see Chaos Health), and there are no potions on its floors. If it runs out, the run is over." },
    { title: "Chaos Driving", sound: null, desc: "A driving level in chaos is a stretch of road with a job to do: shoot a certain number of the cars running your way. The game decides how many, three at the start of a run and one more for every two minutes played, and it never tells you. When you have shot enough, no more cars come onto the road, and once every car still on it has been passed or shot, the battle exit's Morse signal appears in an empty road, so nothing can crash into you on the way to it. Drive through it and you are on to the next level. Miss it and another one comes along further on. Crashing costs thirty seconds off the chaos clock, exactly as it does in driving mode, and 20 health as well (see Chaos Health); the road is harder the longer you have played." },
    { title: "Chaos Islands", sound: null, desc: "An island level in chaos is one full island by island mode's rules: clear it, find its key on the seabed, and ride the elevator up from the seabed to leave it. The ride up is the transition: whatever comes next, its own sound rises through the elevator doors as you climb, a labyrinth's drone, a battle's drone, a tower's stairwell air, an idling engine or another island's shore, muffled first and then opening up with the doors. There is no pause after an island; when the doors open, you are already in the next level. Reinforcements, air, vents, treasure, trapped divers and guardians all work exactly as they do in island mode, and islands grow harder with the time you have played. But nothing on an island ends a chaos run at once: everything takes from the run's one health bar (see Chaos Health). Running out of air on the seabed costs 10 health every second until you reach air again, at an air refill or the elevator up. An enemy reaching you costs 25. The guardian's hit costs 40, and then it falls back for a few seconds; if you run out of shots while it stands, it comes for you, slower than you can run. Only running out of health ends the run. The chaos clock stops while you are riding an elevator, down or up, so a ride never costs you time. On the seabed two countdowns can run at once, and they never sound alike: your air beeps high over its last ten seconds, once a second at first and then faster and faster, and the chaos clock beeps low over its last fifteen." },
    { title: "Chaos Worlds", sound: null, desc: "The rarest kind of chaos level is a world from World Survival Mode, and it is exactly as large and as long as that mode's own: four to six areas, chosen at random from all fourteen kinds of area (see World Survival The World, and the topic of each kind of area there). You are dropped into a safe zone with nothing said, and it lasts thirty seconds to a minute, until its countdown ends; then the next level begins at once. Everything in it works as it does in World Survival Mode, its enemies, which grow harder and faster with the minutes you have played in the whole chaos run, up to ten, though never as hard as that mode's last minutes, its buses, water parks, safe zones and their characters included, and it pays points as World Survival Mode does, toward your chaos points, but with no multiplier: every point there is worth its plain value. Your health there is the chaos run's one health bar (see Chaos Health): the world starts with what you have, and what is left goes on with you. Your shots and tower items there are the run's own too: you bring in what you have, and take out what is left (see Chaos Supplies). Every world has one or two credits, whatever the levels before it had, and each of them is drawn at random: a time credit, worth 60, 70 or 80 seconds on the chaos clock, heard by its spinning beacon, or a health credit, heard by its shimmering chime (see Chaos Health). They lie in it from its start, in different areas, and once taken they do not come back. The voice does not say what a time credit gave: the beacon and the coins do. A glass case holds what it holds in World Survival Mode, shots, tower items, points or health, but never time, and smashing it brings chasers, as there. Nothing else there gives time, as on every other level. A character's rare gift of twenty more seconds is for the world, not for the chaos clock. While a character is telling you their story and you stand within three steps of them, the world's countdown and the chaos clock both wait, and so they do whenever there is nothing you can do there: in an elevator, on a bus, on a water slide, in a fall. Health a character gives there simply adds to your health, with no limit. Otherwise the chaos clock runs all through a world, on the seabed, in a drive and in a cave too, where the world itself waits for you up to thirty seconds (see World Survival The Clocks), and if it runs out, or your health does, the run is over. Double tap for your health, your shots, your tower items, the time left on the clock, your points and the way you are facing." },
    { title: "Chaos Credits", sound: null, desc: "Time credits are worth exactly 60, 70 or 80 seconds, the 70 the most common, and the spinning beacon tells you which before you chase it: the higher the pitch and the faster the spin, the bigger the bonus. Every other mode with time credits uses the same three beacons. Collecting one plays one coin for 60 seconds, two for 70 and three for 80, as in every other mode, and nothing is said. They are the only thing that gives time. One level in every three has one, and never two. Once a credit is there, it never disappears: it stays until you take it or leave the level, even when the level is won and its exit sounds, so you can finish what you are doing first. Walk onto it to take it. On a road, drive into its lane as you reach it, and if you drive past it, it comes again further on. In a volcanic cave the beacon is quieter, and a credit you did not take lies in the next cave too. On the edge of an abyss it lies on the gravel path, and it is still there after a fall. On a toy memory floor its beacon is softer while a toy and the enemies are sounding. A credit can always be heard, getting louder as you close in. In a world, see Chaos Worlds. A shimmering chime instead of a spinning beacon is a health credit: see Chaos Health." },
    { title: "Chaos Getting Harder", sound: null, desc: "Chaos mode gets harder with the time you have played, as World Survival Mode does, and not with how many levels of one kind you have met. Every two minutes of the run, whatever level comes next is a step harder, and the step is the same for every kind: after six minutes even your first labyrinth, or your first museum, is three steps harder than it would have been at the start. A level keeps the step it began with until you finish it, and time while the game is paused does not count. With each step a labyrinth grows larger, a battle's enemies come faster and, from six minutes played, there are more of them and more after you at once, a tower's rival takes more hits, a road asks for one more car and moves faster, and an island has one more enemy. A Find the Voice room asks you to find the guide once more, up to five times, and an abyss for one more glass case, up to eight. The edge of an abyss has two more bends, up to twelve. A water park has one more attraction, up to six, and the cursed park one more ride, up to seven. The wizard takes two more hits, up to sixteen, and throws his rides sooner, a museum has one more memory, up to eight, with more pools and creatures, and a volcanic cave and a toy memory floor ask for one more hole or box, up to five. A ship needs one more repair, up to six, in a stronger storm. So most kinds are at their full size after about eight minutes, while labyrinths, battles, towers, roads and islands go on getting harder for as long as you last. A world from World Survival Mode grows more dangerous with the same minutes." },
  ]],
];

const HELP_DEMOS = [
  ["Demos, Chaos Mode", [
    { title: "Chaos Demos", sound: null, desc: "The sounds that belong to chaos mode alone. Everything else it uses comes from the other modes\' demos: its labyrinths use Standard Mode\'s sounds, its battles most of Battle Mode\'s, and each other kind of level the sounds of its own mode." },
    { title: "Battle Exit, Morse Code", sound: "exit_morse", desc: "The Morse signal marking the exit of a chaos battle. Standard battle mode has no exit and never plays this." },
    { title: "Chaos Credit Collected, One Coin", sound: "credit_10", desc: "One coin. 60 seconds." },
    { title: "Chaos Credit Collected, Two Coins", sound: "credit_20", desc: "Two coins. 70 seconds." },
    { title: "Chaos Credit Collected, Three Coins", sound: "credit_30", desc: "Three coins. 80 seconds." },
    { title: "Health Credit", sound: "potion_beacon", desc: "The shimmering chime of a health credit, which about one chaos level in seven has. The spinning beacons are time; this is health. World Survival Mode has them too." },
    { title: "Health Credit Taken", sound: "potion_drink", desc: "Drinking it: 10, 20 or 30 health, and the voice says how much and what you have now." },
    { title: "Treasure Chest Coins", sound: "credit_chaos", desc: "The shower of coins you hear as a treasure chest opens, in chaos mode, in World Survival Mode and in the events." },
    { title: "Chaos Credit Beacons", sound: "credit_beacon_scale_demo", desc: "All three beacons in order: 60 seconds, then 70 and 80. Higher and faster is worth more." },
  ]],
];

// ------------------------------------------------------------------ the mode
export default {
  menu: [{ key: 'chaos', label: 'Chaos Mode', select: (game) => game.startChaos() }],
  // The silence between two levels; every other state of a chaos run is a mode's own.
  playStates: [STATE_CHAOS_GAP],
  // The moment between two levels keeps the way you face (web 5.0.0): only a road resets it to north.
  keepFacing(game) { return game.state === STATE_CHAOS_GAP; },
  mixin,

  init(game) {
    if (game.chaosMode === undefined) game.chaosMode = false;
    game.chaosPoints = 0;
    game.chaosFading = [];
  },

  // The desktop's reset_game_state lines for chaos.
  reset(game) {
    game.chaosClimb = null;      // a chaos tower floor's climb still playing out
    game.chaosDriveExitSeen = false;
    // Nothing a chaos ride chose outlives its run.
    for (const ch of game.chaosFading || []) ch.stop();
    game.chaosFading = [];
    game.chaosPreview = null;
    game.chaosNext = null;
    game.chaosAdopt = null;
    game.chaosMuNext = null;
    game.ambPending = {};
    if (game.battleExitChannel) game.battleExitChannel.stop();
    game.battleExitChannel = null;
    game.battleExitActive = false;
    game.ammoSpawns = 0;
    game.chaosMode = false;
    // Chaos mode advances each level TYPE on its own counter.
    game.labyrinthLevel = 0;
    game.battleLevel = 0;
  },

  // The run as a whole is chaos's while chaosMode is on: finish and status.
  ownsRun(game) { return !!game.chaosMode; },

  update(game, dt) { if (game.state === STATE_CHAOS_GAP) game.updateChaosGap(dt); },

  // Between levels there is nothing to act on; T still answers.
  input(game, g) {
    if (g === 'clock') {
      game.tts.speak(timeLeftLine(game.timeLeft), { interrupt: true });
    }
  },

  stopAll(game) {
    if (game.battleExitChannel) game.battleExitChannel.stop();
    game.battleExitChannel = null;
    game.battleExitActive = false;
    for (const ch of game.chaosFading || []) ch.stop();
    game.chaosFading = [];
    game.chaosPreview = null;
    game.chaosAdopt = null;
  },

  // The desktop's trigger_game_over for a chaos run, whichever level it ended in.
  finish(game, state) {
    const score = (game.chaosPoints || 0) + (game.islandPoints || 0);
    let opener;
    if (game.timeLeft <= 0) opener = 'Time up.';
    else if (game.chaosDeath === 'drown' || (state === ISLAND && game.islandDeath === 'drown')) opener = 'You drowned.';
    else if (game.chaosDeath === 'catch') opener = 'Caught.';
    else if (game.chaosDeath === 'pool') opener = 'You fell into a bottomless pool.';
    else if (game.chaosDeath === 'fall') opener = 'You fell into the abyss.';
    else if (game.chaosDeath === 'bomb') opener = 'Blown up.';      // (8.2.0: a bomb in a volcanic cave)
    // (Bug sweep, 6 December 2026: a world stage keeps its health in game.ut.hp until the world is done,
    // so a death there ended with "Game Over." rather than "Out of health.")
    else if (game.towerHp <= 0 || (state === WORLD && game.ut && game.ut.hp <= 0)) opener = 'Out of health.';
    else opener = 'Game Over.';
    if (game._lbChaosEnd) game._lbChaosEnd(score);     // (8.9.0) the run's points to the weekly leaderboard (nothing is said of it)
    return { key: 'chaos', score, message: `${opener} You scored ${score} points. ` };
  },

  // The gap has no room echo (the desktop's _current_room is None there).
  room() { return null; },
  gestureMode() { return 'run'; },

  // Chaos never says which kind of level this is, on screen either, and has no
  // level numbers: only points.
  status(game) { return `Chaos Mode - ${(game.chaosPoints || 0) + (game.islandPoints || 0)} points`; },

  boards: [{ key: 'chaos', label: 'Chaos Mode', fmt: (v) => `${v} ${v === 1 ? 'point' : 'points'}` }],

  help: { sections: HELP_SECTIONS, demos: HELP_DEMOS },
};
