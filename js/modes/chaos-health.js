// Chaos Mode's health credit (web 10.0.16, Russell, 23 December 2026: "for the health credits, we can use the potion chime like what we
// had in tower mode, then when you collected it, it's a potion drink and then the voice tells you how many health you have ... they can
// appear randomly in chaos"; one level in three, he chose; 10.0.17, the same evening: one in five; 10.0.18: "they need to be more rare ... one in seven"). 5, 10 or 15 health, the 10 the common one, as in World Survival Mode and Tower
// Mode. The spinning beacons and coins are time; the chime and the drink are health. (10.0.17: never in a level that has a time credit,
// as two calling at once "distract from the task"; a world apart. And in World Survival Mode too, where the spinning beacons are points
// again: "the health credits should just use the same logic as chaos". Tower Mode's one credit a floor still spins.)
// It lies in any kind of level, once a level, from its start, until it is taken or the level is left. Three kinds lay it their own way:
// a road (driving.js, a thing on the road that comes again if you drive past it), a volcanic cave (volcanic.js: not taken, it lies in the
// next cave too) and a world (ultimate.js, a pickup in one of its areas). On an island it lies on the sand only: the air vents of a seabed
// have the same chime, quietly, under their bubbling (island.js).
import { BATTLE_BEACON_BOOST } from './ultimate.js';
import { BIG_HEALTH_CREDITS, CHAOS_CREDIT_EVERY, pickHealthCredit, POTION_BEACON, POTION_DRINK } from './chaos-credits.js';

export const CHAOS_HEALTH_CHANCE = 1 / 7;    // of all levels; none has both, and one in three has a time credit
export const CHAOS_HEALTH_APART = 10.0;      // units from a time credit, so that two beacons are never in one place
const CHAOS_HEALTH_RETRY = 1.0;              // seconds until it is tried again, when the level has no room for it just now
const LOW = 35;                              // (chaos.js CHAOS_LOW)
const rand = () => Math.random();            // (read afresh each time, so that the Daily Challenge can seed it: js/daily.js)
const choice = (list) => list[Math.floor(rand() * list.length)];

export const chaosHealthMixin = {
  // As a level begins, last of all: has it one? (Tests that count everything turn it off with the credits: window.__elNoChests.)
  _chaosHealthRoll() {
    this._chaosHealthGone();
    if (this.state === 'ultimate') return;     // (10.1.0: a world deals its own credits, time or health: ultimate.js CREDITS_A_WORLD)
    if (typeof window !== 'undefined' && window.__elNoChests) return;
    const both = (typeof window !== 'undefined' && window.__elCredits);
    const chance = both ? CHAOS_HEALTH_CHANCE : this.chaosCreditsLeft > 0 ? 0 : CHAOS_HEALTH_CHANCE / (1 - 1 / CHAOS_CREDIT_EVERY);
    if (rand() < chance) this.chaosHealth = { value: pickHealthCredit(rand(), BIG_HEALTH_CREDITS), state: this.state, pos: null, cell: null, channel: null, wait: 0, laid: false };
  },

  _chaosHealthGone() {
    const h = this.chaosHealth;
    if (h && h.channel) h.channel.stop();
    this.chaosHealth = null;
  },

  _chaosHealthHush() {
    const h = this.chaosHealth;
    if (h && h.channel) { h.channel.fadeout(200); h.channel = null; }
  },

  // Every frame of a chaos run.
  _chaosHealthFrame(dt) {
    const h = this.chaosHealth;
    if (!h || this.isPaused || !this.playing) return;
    // Between levels, on a ride, in a pool, down on a seabed, falling, or below the Edge: silent, as everything else of the level is.
    if (this.state !== h.state || !this._chaosHealthThere()) { this._chaosHealthHush(); return; }
    if (h.state === 'drive') { this._driveChaosHealth(h); return; }
    if (h.state === 'volcanic') this._vcChaosHealth(h);
    if (!h.laid) {
      h.wait -= dt;
      if (h.wait > 0) return;
      h.wait = CHAOS_HEALTH_RETRY;
      this._chaosHealthPlace(h);
      if (!h.laid) return;
    }
    if (h.channel && !h.channel.busy) h.channel = null;
    if (!h.channel && this.audio.has(POTION_BEACON)) h.channel = this.audio.play(POTION_BEACON, { loops: -1, volume: 0.0 });
    const [l, r, taken] = this._chaosHealthLevels(h);
    if (h.channel) h.channel.setVolume(l, r, this._behind(h.pos));
    if (!taken) return;
    this._chaosHealthGone();
    this._chaosHealthTake(h.value);
  },

  _chaosHealthThere() {
    if (this.pk && (this.pk.at || this.pk.ride)) return false;
    if (this.cp && this.cp.under) return false;
    if (this.sh && this.sh.deck) return false;     // (11.0.0: it lies on the ship's lower deck)
    if (this.state === 'island') return this.islandPhase === 'island' && !this.islandRide;
    if (this.state === 'edge') return !!this.ed && !this.ed.falling && !this.ed.done;
    if (this.state === 'volcanic') return !!this.vc && !this.vc.drop && !this.vc.boom && !this.vc.done;
    return true;
  },

  // Where it lies. (Left for the next try when nowhere fits.)
  _chaosHealthPlace(h) {
    const st = h.state; const at = this.playerPos;
    const credit = this.timeCredit || this.chaosCredit;
    const other = credit ? [[credit.x, credit.y]] : [];
    let pos = null;
    if (st === 'standard') {
      const cells = this._labCreditCells();
      const apart = cells.filter((p) => other.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) >= 3));
      const from = apart.length ? apart : cells.filter((p) => other.every((q) => p[0] !== q[0] || p[1] !== q[1]));
      if (from.length) pos = [...choice(from)];
    } else if (st === 'tower') {
      const a = this.arenaLimit * 0.95; const keep = [...other, ...(this.towerItem ? [[this.towerItem.x, this.towerItem.y]] : [])];
      for (let i = 0; i < 300 && !pos; i++) {
        const p = [(rand() * 2 - 1) * a, (rand() * 2 - 1) * a];
        if (Math.hypot(p[0] - at[0], p[1] - at[1]) >= 15.0 && keep.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) >= CHAOS_HEALTH_APART)) pos = p;
      }
    } else if (st === 'island') pos = this._islandChaosHealth();
    else if (st === 'edge') { h.cell = this._edChaosHealthCell(); pos = h.cell ? this._edPos(h.cell) : null; }
    else pos = this._chaosCreditPlace(other, CHAOS_HEALTH_APART);
    if (pos) { h.pos = pos; h.laid = true; }
  },

  // How it is heard, as the same level's time credit is; and whether you have reached it.
  _chaosHealthLevels(h) {
    const st = h.state; const at = this.playerPos;
    if (st === 'edge') { const [l, r] = this._edChaosHealthLevels(h.pos); return [l, r, this.ed.cell[0] === h.cell[0] && this.ed.cell[1] === h.cell[1]]; }
    if (st === 'volcanic') return this._vcChaosHealthLevels(h.pos);
    let [l, r, d] = this._chaosCreditLevels(h.pos);
    if (st === 'battle') { const k = Math.min(BATTLE_BEACON_BOOST, 1 / Math.max(1e-6, l, r)); l *= k; r *= k; }
    else if (st !== 'standard' && st !== 'tower') { const g = this._chaosCreditGain(); l *= g; r *= g; }
    // In a labyrinth, from its own cell: never through a wall.
    return [l, r, st === 'standard' ? Math.round(at[0]) === h.pos[0] && Math.round(at[1]) === h.pos[1] : d < 3.0];
  },

  // Drunk: its health on top of what you have, with no limit, and the voice says it and what you have now.
  _chaosHealthTake(n) {
    const u = this.state === 'ultimate' ? this.ut : null;
    this.audio.play(POTION_DRINK, { keep: true });
    if (u) { u.hp += n; if (u.hp > LOW) u.lowWarned = false; }
    else { this.towerHp += n; if (this.towerHp > (this.state === 'tower' ? Math.max(LOW, 2 * this._towerHitDamage()) : LOW)) this.towerLowWarned = false; }
    this.tts.speak(`${n} health. You have ${u ? u.hp : this.towerHp}.`, { interrupt: true });
  },
};
