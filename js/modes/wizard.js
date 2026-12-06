// Wizard (web 8.4.0, Russell, 6 December 2026): Battle Mode's sub mode, reached through Battle's own
// menu (js/modes/toymemory.js BATTLE_MENU), as Toy Memory is. The wizard of The Cursed Park fights you
// in rounds, and you stay alive as long as you can.
//
// A run: three lives and ten lightning shots, the Cursed Park's pistol (two-finger tap or Space; a
// cartridge appears whenever you hold two shots or fewer). Every round is his fight, exactly as in The
// Cursed Park (his aura where he stands, his steps as he circles you, his incantation rising for three
// seconds every six, then a bolt where you stood: three steps away is safe; each hit a cry, a crack,
// and he is somewhere else; now and then a ride hunts you too, to distract you). Beat him and the
// round is won: his scream, then a break of twenty-five seconds with cartridges one at a time for as
// long as it lasts (8.4.3; three or four before), quiet since 8.4.1 (no incantation; he simply appears again), and a one in four chance of an extra life. Then the next
// round. Rounds 1 to 3 as his Cursed Park fights (5, 7, 9 hits; 3, 3.5, 4 units a second); after that
// one more hit a round and a quarter faster a round, up to 5.25, his distractions sooner, down to
// every 6 to 15 seconds. The score is rounds won, on its own board.
//
// Its Chaos stage (js/modes/chaos.js): one quick round, no distractions; 3 hits the first time and one
// more each time (at most 9), a little faster each time (at most 4); every hit on him gives ten seconds,
// his bolt costs 25 health, and the exit opens when he falls. Its shots are the Cursed Park stages'.
//
// All of it is played by js/modes/cursedpark.js (cp.wz); this module gives it its state, menu entry,
// board, help and end.

import { WZ_STATE, WZ_BOARD, cpInput, CP_INCANT, CP_AURA, CP_STEPS, CP_CRIES, CP_SCREAM, CP_CRACK } from './cursedpark.js';

const plural = (n, one, many = one + 's') => (n === 1 ? one : many);

const HELP_SECTIONS = [
  ['Wizard', [
    { title: 'Wizard', sound: null, desc: 'Wizard, new in 8.4.0, is Battle Mode\'s sub mode: choose Battle Mode on the main menu, then Wizard. The wizard of The Cursed Park fights you in rounds, and you stay alive as long as you can. You have three lives and the lightning pistol: turn until he is centred and fire with a two-finger tap or Space. You begin with ten shots; whenever you hold two or fewer, a lightning cartridge appears somewhere you can reach, found by the cartridge beacon: walk onto it for one or two shots. You turn and walk as in every walking mode (see General Turning). Double tap for the round, the hits he still needs, your lives, your shots and the rounds you have won.' },
    { title: 'Wizard The Fight', sound: null, desc: 'Each round begins with a few words from him, and while he speaks the pistol only clicks. When he has finished, his magical aura begins, and from then on it marks where he is at all times: aim at it. You hear his footsteps as he circles you. His incantation begins the moment he appears, and again every six seconds, and again the moment he reappears after a hit: it rises for three seconds, and then a bolt strikes the spot where you stood when it began: be at least three steps away by then, or lose a life. Each hit is a thunderclap close by, and makes him cry out, vanish with a crack, and appear somewhere else, so find him again. Every so often a ride from The Cursed Park hunts you too, to distract you, more often as the rounds go on: one shot destroys it.' },
    { title: 'Wizard Rounds', sound: null, desc: 'The first round he needs five hits, the second seven, the third nine, and after that one more each round. He moves faster each round, up to a little under a walk, and his distracting rides come sooner. When you land the last hit, he screams and the round is yours. A break of twenty-five seconds follows, with cartridges one at a time for as long as it lasts: a cartridge appears three to seven steps away, on the open side of you, never against the fence, and when you take it, the next appears, so there is always one to find. The break is quiet: no incantation, and when it ends he simply appears again for the next round. Each round you win has a one in four chance of an extra life: you hear the heart, and the voice says it with your lives.' },
    { title: 'Wizard Score', sound: null, desc: 'Your score is the rounds you win, and Wizard has its own high score board. When your last life is gone, the run is over.' },
    { title: 'Wizard in Chaos Mode', sound: null, desc: 'Chaos Mode has Wizard stages too: one quick round against him, with no distracting rides. The first time he needs three hits, and one more each time the stage comes up, up to nine, and he is a little faster each time. Every hit on him gives you ten seconds; his bolt costs 25 health. When he falls, the bell rings, the exit sounds, and the chaos clock waits until you reach it. Your lightning shots are the same ones as the Cursed Park stages\', kept for the whole run.' },
  ]],
];

const HELP_DEMOS = [
  ['Demos, Wizard', [
    { title: 'Wizard Demos', sound: null, desc: 'The sounds of the wizard.' },
    { title: 'His Aura', sound: CP_AURA, desc: 'The wizard himself, where he stands: aim at it.' },
    { title: 'His Steps', sound: CP_STEPS[0], desc: 'His footsteps as he circles you.' },
    { title: 'His Incantation', sound: CP_INCANT, desc: 'Rising for three seconds before each of his bolts.' },
    { title: 'A Crack of Magic', sound: CP_CRACK, desc: 'His bolt striking, and the wizard vanishing or coming back.' },
    { title: 'He Is Hit', sound: CP_CRIES[0], desc: 'Your lightning hit him: his cry, then he vanishes.' },
    { title: 'The Round Won', sound: CP_SCREAM, desc: 'His scream at the last hit of a round.' },
  ]],
];

export default {
  // (No main menu entry of its own: Battle Mode's menu offers it.)
  menu: [],
  statKey: 'wizard',
  playStates: [WZ_STATE],
  init() {},
  reset() {},
  update(game, dt) { game.updateCursed(dt); },
  input: cpInput,
  stopAll(game) { if (game.cp && game.cp.wz) game._cpStopAll(); },
  finish(game) {
    const cp = game.cp;
    const n = cp ? cp.score : 0;
    return { key: WZ_BOARD, score: n, message: `Game Over. You won ${n} ${plural(n, 'round')} against the wizard. ` };
  },
  room() { return 'battle'; },
  turns(game) { return game.state === WZ_STATE; },
  blockStride(game) { return !!(game.cp && (game.cp.wait || game.cp.done)); },
  surroundings(game, pos) { return game._arenaSurroundings(pos); },
  strideSig(game) { const cp = game.cp; return cp ? `${cp.level}|${!!cp.brk}|${!!cp.under}|${!!cp.fight}` : ''; },
  status(game) {
    const cp = game.cp;
    if (!cp) return 'Wizard.';
    return `Wizard. Round ${cp.level}. ${cp.lives} lives. ${cp.shots} shots. ${cp.score} rounds won.`;
  },
  boards: [{ key: WZ_BOARD, label: 'Wizard', fmt: (v) => `${v} ${v === 1 ? 'round' : 'rounds'}` }],
  help: { sections: HELP_SECTIONS, demos: HELP_DEMOS },
};
