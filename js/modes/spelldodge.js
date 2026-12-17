// Spell Dodge (web 9.1.18, Russell, 16 December 2026): Wizard's second mode. Battle Mode's menu offers
// Wizard, and Wizard now offers two modes: Battle, his fight as it always was (js/modes/wizard.js), and
// Spell Dodge, where there is only his lightning to dodge. Every choice below was Russell's, one question
// at a time in the selector (project doc claude/spell-dodge-plan.md).
//
// A run: three lives, no pistol, no rides, no end. The wizard circles you, as in his fight, his aura where
// he stands; his incantation rises, then his bolt strikes where you stood when it began: three steps away
// is safe. Each bolt you dodge counts, and the score is bolts dodged, on its own board. Every ten dodged (a
// milestone) he grows angrier, says so, and grows harder: a shorter incantation (three seconds down to one
// and a half), bolts closer together (one every six seconds down to one every three), and he circles faster,
// his peak at the fifth milestone (9.1.21), then tighter without end. Every third milestone an extra life, never more than five. A bolt
// that hits costs a life, and he gloats; the last life, and his final words, then the score.
//
// Its Chaos stage (js/modes/chaos.js): five dodges the first time, one more each time, up to ten; a bolt that
// hits costs 25 health; each dodge ten seconds on the chaos clock; then the exit.
//
// All of it is played by js/modes/cursedpark.js (cp.sd); this module gives it its state, the Wizard menu,
// the board, help and end.

import { SD_STATE, SD_BOARD, cpInput, CP_INCANT, CP_AURA, CP_STEPS, CP_CRACK, CP_HURT } from './cursedpark.js';

const plural = (n, one, many = one + 's') => (n === 1 ? one : many);

// The Wizard menu (9.1.18): Battle Mode's menu > Wizard.
export const S_WIZARD_MENU = 'wizard_menu';
export const WIZARD_MENU = [['wizard', 'Battle'], ['spelldodge', 'Spell Dodge'], ['back', 'Back to Battle Mode']];

function wizardMenuInput(game, g) {
  if (g === 'back') { game.openBattleMenu(); return; }
  if (g === 'up' || g === 'down') {
    const n = WIZARD_MENU.length;
    game.wizardMenuIndex = ((game.wizardMenuIndex || 0) + (g === 'up' ? -1 : 1) + n) % n;
    game.audio.play('menu_move');
    game.tts.speak(WIZARD_MENU[game.wizardMenuIndex][1], { interrupt: true });
    return;
  }
  if (g === 'enter') {
    const [k] = WIZARD_MENU[game.wizardMenuIndex || 0];
    game.audio.play('menu_move');
    if (k === 'back') game.openBattleMenu();
    else if (k === 'spelldodge') game.startSpellDodge();
    else game.startWizard();
  }
}

const mixin = {
  openWizardMenu() {
    this.state = S_WIZARD_MENU;
    this.wizardMenuIndex = 0;
    this.tts.speak(`Wizard. Swipe up and down to choose, double tap to start. ${WIZARD_MENU[0][1]}`, { interrupt: true });
  },
};

const HELP_SECTIONS = [
  ['Spell Dodge', [
    { title: 'Spell Dodge', sound: null, desc: 'Spell Dodge, new in 9.1.18, is Wizard\'s second mode: choose Battle Mode on the main menu, then Wizard, then Spell Dodge. (Wizard\'s first mode, Battle, is his fight as it always was.) In Spell Dodge there is only his lightning to dodge: no pistol, no rides, no end. You have three lives, and your score is how many of his bolts you dodge. You turn and walk as in every walking mode (see General Turning). Double tap for the bolts you have dodged and your lives.' },
    { title: 'Spell Dodge His Bolts', sound: null, desc: 'The wizard opens with a few words, then appears with a shimmer of magic. His aura marks where he stands, and you hear his footsteps as he circles you. His incantation rises, and when it ends a bolt strikes the spot where you were standing as it began, with a crack and a thunderclap. So the moment you hear the incantation start, walk at least three steps away, in any direction, and keep going until you hear the bolt strike. If you are still within three steps of that spot, you lose a life, and he gloats. Every bolt you dodge counts. He never chants while he speaks, so a line of his never hides a bolt.' },
    { title: 'Spell Dodge Milestones', sound: null, desc: 'Every ten bolts you dodge is a milestone: he grows angrier, says so, and grows harder. At a milestone he vanishes with a crack and his aura stops; after two seconds of quiet he says so, and when he has finished he appears somewhere else with a shimmer of magic, his aura begins, and one second later his next chant begins, so find him again. His incantation gets shorter, from three seconds down to one and a half; his bolts come closer together, from one every six seconds down to one every three; and he circles you faster. He reaches that by the fifth milestone, fifty bolts dodged, and from then on every milestone tightens him a little more, without end, toward a chant of under a second and a bolt every second and a half. Every third milestone, at thirty, sixty, ninety and so on, gives you an extra life, with the heart; never more than five: at five lives no extra life is given, and once you lose one the reward can come again.' },
    { title: 'Spell Dodge Score', sound: null, desc: 'Your score is the bolts you dodge, and Spell Dodge has its own high score board. When your last life is gone, he has his final words, and the run is over.' },
    { title: 'Spell Dodge in Chaos Mode', sound: null, desc: 'Chaos Mode has Spell Dodge stages too. The first time you must dodge five of his bolts, and one more each time the stage comes up, up to ten. Each bolt you dodge puts ten seconds on the chaos clock; a bolt that hits you costs 25 health. When you have dodged enough, his aura stops, the bell rings, the exit sounds, and the chaos clock waits until you reach it. Double tap for the bolts still to dodge.' },
  ]],
];

const HELP_DEMOS = [
  ['Demos, Spell Dodge', [
    { title: 'Spell Dodge Demos', sound: null, desc: 'The sounds of the wizard\'s lightning.' },
    { title: 'Spell Dodge His Aura', sound: CP_AURA, desc: 'The wizard, where he stands.' },
    { title: 'Spell Dodge His Steps', sound: CP_STEPS[0], desc: 'His footsteps as he circles you.' },
    { title: 'Spell Dodge His Incantation', sound: CP_INCANT, desc: 'Rising before each bolt: walk three steps away.' },
    { title: 'Spell Dodge His Bolt', sound: CP_CRACK, desc: 'His bolt striking.' },
    { title: 'Spell Dodge A Life Lost', sound: CP_HURT, desc: 'A bolt caught you.' },
  ]],
];

export default {
  // (No main menu entry: Battle Mode's menu offers Wizard, and Wizard's menu offers it.)
  menu: [],
  statKey: 'spelldodge',
  inputStates: { [S_WIZARD_MENU]: wizardMenuInput },
  statusFor: { [S_WIZARD_MENU]: (game) => 'Wizard: ' + WIZARD_MENU[game.wizardMenuIndex || 0][1] },
  playStates: [SD_STATE],
  mixin,
  init() {},
  reset() {},
  update(game, dt) { game.updateCursed(dt); },
  input: cpInput,
  stopAll(game) { if (game.cp && game.cp.sd) game._cpStopAll(); },
  paused(game, on) { game._cpPaused(on); },
  finish(game) {
    const cp = game.cp;
    const n = cp ? cp.score : 0;
    return { key: SD_BOARD, score: n, message: `Game Over. You dodged ${n} of the wizard's ${plural(n, 'bolt')}. ` };
  },
  room() { return 'battle'; },
  turns(game) { return game.state === SD_STATE; },
  blockStride(game) { return !!(game.cp && (game.cp.wait || game.cp.done)); },
  surroundings(game, pos) { return game._arenaSurroundings(pos); },
  strideSig(game) { const cp = game.cp; return cp ? `sd|${!!cp.fight}|${cp.sd ? cp.sd.m : 0}` : ''; },
  status(game) {
    const cp = game.cp;
    if (!cp || !cp.sd) return 'Spell Dodge.';
    return `Spell Dodge. ${cp.sd.dodged} ${plural(cp.sd.dodged, 'bolt')} dodged. ${cp.lives} ${plural(cp.lives, 'life', 'lives')}.`;
  },
  boards: [{ key: SD_BOARD, label: 'Spell Dodge', fmt: (v) => `${v} ${v === 1 ? 'bolt' : 'bolts'} dodged` }],
  help: { sections: HELP_SECTIONS, demos: HELP_DEMOS },
};
