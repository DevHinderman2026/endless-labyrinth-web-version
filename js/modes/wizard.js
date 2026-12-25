// Wizard (web 8.4.0, Russell, 6 December 2026): Battle Mode's sub mode, reached through Battle's own
// menu (js/modes/toymemory.js BATTLE_MENU), as Toy Memory is. The wizard of The Cursed Park fights you
// in rounds, and you stay alive as long as you can.
//
// A run: three lives and five lightning shots (8.4.24; four in 8.4.22, ten until then), the Cursed Park's pistol (two-finger tap or Space; a
// cartridge appears whenever you hold two shots or fewer). Every round is his fight, exactly as in The
// Cursed Park (his aura where he stands, his steps as he circles you, his incantation rising for three
// seconds every six, then a bolt where you stood: three steps away is safe; each hit a cry, a crack,
// and he is somewhere else; now and then a ride hunts you too, to distract you). Beat him and the
// round is won. (9.1.35, Russell: no break any more, he is back three seconds later, see cursedpark.js _wzLull; and the shots
// are in glass cases, some of them magic, see _wzSmash. What follows is how it was until then.) His scream, then a break of thirty seconds (8.4.9; twenty-five until then) with cartridges one at a time for as
// long as it lasts (8.4.3; three or four before), quiet since 8.4.1 (no incantation; he simply appears again), and a one in four chance of an extra life. Then the next
// round. Rounds 1 to 3 as his Cursed Park fights (5, 7, 9 hits; 3, 3.5, 4 units a second); after that
// one more hit a round and a quarter faster a round, up to 5.25, his distractions sooner, down to
// every 6 to 15 seconds. The score is rounds won, on its own board.
//
// Its Chaos stage (js/modes/chaos.js): one round, by the rules here since 9.1.47, his rides and his glass cases with it; 8 hits
// the first time and two more a step (at most 16), a little faster each step (at most 4); every hit on him gives two seconds and
// his fall fifteen, his bolt costs 25 health, and the exit opens when he falls. Its shots are the run's own.
//
// All of it is played by js/modes/cursedpark.js (cp.wz); this module gives it its state, menu entry,
// board, help and end.

import { WZ_STATE, WZ_BOARD, cpInput, CP_INCANT, CP_AURA, CP_STEPS, CP_CRIES, CP_SCREAM, CP_CRACK, CP_CRACKLE, CP_CHARGE, CP_HURT, WZ_MAGIC_HUM, WZ_WAVE } from './cursedpark.js';
import { CASE_SOUND, CASE_CHIME, CASE_SMASH, CASE_KNOCK } from './ultimate.js';
import { PK_STAIRS, PK_RUSH, PK_BUCKET_FILL, PK_BUCKET_BELL, PK_WAVE, PK_QUACK, PK_BOARD, PK_PING } from './park.js';
import { COASTER_CHAIN, COASTER_CURVES } from './coaster.js';     // (9.1.47)

const plural = (n, one, many = one + 's') => (n === 1 ? one : many);

const HELP_SECTIONS = [
  ['Wizard', [
    { title: 'Wizard', sound: null, desc: 'Wizard is Battle Mode\'s sub mode: choose Battle Mode on the main menu, then Wizard. It is a battle against the wizard himself, with no end: he fights you round after round, stronger every round, until your last life is gone, and your score is how many rounds you win. You have three lives and the lightning pistol: turn until he is centred and fire with a two-finger tap or Space. You begin with five shots, fewer than his first round needs, so you will always have to find more. They are in glass cases, and a new one appears every thirty seconds or so (see Wizard Glass Cases). A miss is the pistol\'s crackle alone, and the shot is gone; with no shots, the pistol clicks. You turn and walk as in every walking mode (see General Turning). Double tap for the round, the hits he still needs, your lives, your shots and the rounds you have won.' },
    { title: 'Wizard The Fight', sound: null, desc: 'The battle begins with a few words from him, and while he speaks them the pistol only clicks. Later he speaks as he fights: when he hurts you, when a wave of magic strikes him, now and then when you destroy one of his rides, and once a round when he has only a few hits to go. When he has finished, he appears with a shimmer of magic and his magical aura begins, and one second later his first chant begins; and from then on it marks where he is at all times: aim at it. You hear his footsteps as he circles you. Each hit is a thunderclap close by, and makes him cry out. A hit between his chants, or one that breaks his spell, also makes him vanish with a crack and appear somewhere else, so turn and find his aura again. The height of his incantation is the moment to strike. He never chants while he speaks: a chant under way when he starts a line is dropped, with no bolt, and the next begins the moment his line is done, so he cannot be chased away before it starts. Hit him while he is speaking and the blow cuts his line short. A hit in the last second of his incantation, when it is at its loudest, breaks the spell: you hear it shatter, and no bolt comes that time. If it is your first hit of that chant, it counts as three hits. A hit earlier in his chant is a mistake: it counts as one, but it does not stop his spell, so you must still get clear. He does not vanish then, but stays where he is, his aura still playing, so you can hit him again; after a mistake every hit counts as one, and one at the height still breaks the spell. When his bolt strikes, his aura stops and he vanishes with a crack, and he appears somewhere else a second later. A hit between his chants counts as one. So the best way to fight him is to hear the incantation begin, walk your three steps away, turn to his aura, and fire as the chant peaks.' },
    { title: 'Wizard Dodging His Bolts', sound: null, desc: 'Every five seconds he casts a bolt, on a steady beat: hitting him does not delay it, and if a chant falls due while he has vanished after a hit, it begins from where he vanished. First his incantation rises for three seconds, and the bolt will strike the spot where you were standing when it began. So the moment you hear the incantation start, walk at least three steps away, in any direction, and keep going until you hear the crack of the bolt striking behind you. If you are still within three steps of that spot when it strikes, you lose a life. Standing still is never safe while he chants. Shooting him does not save you: a hit only stops his spell at the height of the incantation, in its last second, when it breaks the spell, and as your first hit of that chant it counts as three. So move first, then turn to his aura and fire as the chant peaks. After a bolt there are two quiet seconds before the next incantation begins, time to turn toward his aura again.' },
    { title: 'Wizard His Rides', sound: null, desc: 'Now and then the wizard throws one of his theme park rides at you, to distract you while he fights. Only one at a time, and as the rounds go on he throws them sooner. Each one wakes about ten steps away, somewhere around you, and comes for you in its own way. One shot destroys any ride, with a thunderclap close by, and now and then a destroyed ride leaves five shots behind, with the charge-up: only the first ride you destroy in a round can, one time in four, so about once every four rounds. Each ride has its own rules, below. If a ride catches you, you lose a life. When you have no shots at all, his ride holds back: it stays where it is, and you still hear it, but it does not come nearer or attack until you smash a glass case, which is then never more than five steps away. His bolts do not wait, so keep dodging them while you reload.' },
    { title: 'Wizard The Water Slide', sound: null, desc: 'You hear it by its staircase beacon as it closes in. When it is near, you hear its rush begin, and it rushes at you down its chute, straight at the spot where you stood when the rush began, getting there just as its sound reaches the bottom, about three seconds later. Step aside before then: one step to either side is enough. Or shoot it first. After a rush it rests a few seconds, then comes again.' },
    { title: 'Wizard The Tipping Bucket', sound: null, desc: 'The bucket drifts toward you as it fills, louder as it fills. When it is nearly full it stops, and its bell counts down: three bells, one second apart. Then it dumps. Be at least two steps away from it by the third bell, or you are caught under it. Shoot it while it fills, or walk clear during the count.' },
    { title: 'Wizard The Wave Pool', sound: null, desc: 'The wave pool rolls toward you, keeping a little distance, and sends its waves. You hear each wave rise, and then break. Stand still as it breaks, and it washes past you; take a step just as it breaks, and it knocks you down. This matters while he chants: if a wave is rising as his incantation begins, walk away from the bolt\'s spot first, then stop and stand still as the wave breaks. Shoot the pool to end its waves.' },
    { title: 'Wizard The Duck', sound: null, desc: 'A duck circles you for a moment, quacking, then flies straight at you. You cannot step out of its way: it follows you. Turn toward its quacks and shoot it before it arrives.' },
    { title: 'Wizard The Diving Pool', sound: null, desc: 'The diving pool cannot move, so its water spreads out toward you instead. You hear someone bouncing on its diving board at its centre, and the water lapping at its edge, the lapping drawing closer as the water spreads. Walk away from the lapping to stay out of it, or shoot the pool\'s centre, its diving board, to destroy it. If the water reaches you, you are pulled under, with a splash and the sound of being underwater. Under the water everything else waits, the wizard and his bolts too, and the pistol only clicks. You have fifteen seconds of breath. The way up is marked by a bell, the same bell as a token under the water in the Water Park: turn until it is centred and walk to it. When you reach it you surface with a splash, no life lost, and the pool\'s water draws back to its centre. At six seconds the voice says Low air, and high beeps count down, faster and faster. If your breath runs out first, you surface anyway, but you lose a life.' },
    { title: 'Wizard The Roller Coaster', sound: null, desc: 'The roller coaster circles you about six steps away, its chain clacking as it climbs, for about three and a half seconds. Then the clacking stops. One second later the train rushes straight through the spot where you stood when it stopped, and out the other side, its rush at its loudest as it gets there. So the moment the clacking stops, walk two steps aside: one is not enough. The three steps that save you from his bolt save you from the train too, unless you walk along its track. Or shoot it while it climbs. Missed, it climbs again and comes back.' },
    { title: 'Wizard Glass Cases', sound: null, desc: 'There are no cartridges in Wizard: your shots are in glass cases, and you have to go and get them while he fights you. There is never more than one at a time. The first appears thirty seconds into the battle, three to seven steps from where you are then, humming and knocking; the knocks come faster and louder as you get closer. Walk to it and turn until its hum is straight ahead: a bell rings when you are beside it and facing it. Now attack, with a two-finger tap or Space, and instead of firing you smash it, using no shot. Every case gives you five shots, with the electric charge-up, and thirty seconds later another appears somewhere else, so in between you can give your whole mind to him. Now and then a case also holds an extra life, about one case in five in all: at most one in a round, and if seven cases running have held none, the next one does: you hear the heart, and the voice says it with your lives. No sound gives it away beforehand, so any case may be the one. Run out of shots and a case appears at once, never more than five steps away, so you are never stuck. About one case in four is a magic case. You know it by its own deeper, buzzing hum, with a shimmer every couple of seconds. Smash it, and besides the five shots a huge wave of magic blasts outward from you: it shatters his spell, so no bolt comes, destroys any ride that is hunting you, and hits him five times at once, wherever he is, even while he is gone. So a magic case is worth saving for a moment of danger, when he chants and a ride is close, since it stands there until you smash it, even into the next round. Between two rounds there is no wizard for the wave to hit, so do not waste one then.' },
    { title: 'Wizard Rounds', sound: null, desc: 'The first round he needs eight hits, the second twenty-two, the third twenty-eight, then more each round up to forty-six at round nine, and after that more slowly, without end: forty-eight at round ten, fifty-four at round fifteen, sixty-four at round twenty. Remember that a first hit at the height of his chant counts as three. From round three he grows steadily faster and throws his rides sooner, round by round, until round fifteen, when he reaches his top speed, a little under a walk, and throws them most often; from then on only his hits keep growing. When you land the last hit, he screams and vanishes, and the round is yours. If he speaks while he is gone, he comes back only when his words are done. Winning a round gives you ten shots at once, with the electric charge-up; the rest come from the glass cases. There is no break: the battle goes on, and three seconds later he speaks again. When his words are done he appears, stronger, with the shimmer of magic, and his first chant begins one second later. While he speaks the pistol only clicks, unless one of his rides is still hunting you. If one of his rides is still hunting you when he vanishes, it goes on hunting you, and he does not return until three seconds after you destroy it, or after fifteen seconds at most. While he is gone and no ride is left, your pistol only clicks, so no shot is wasted. Behind it all plays one of Battle Mode\'s dark backgrounds, softly, a new one every round. Extra lives are in the glass cases, not given for winning a round (see Wizard Glass Cases).' },
    { title: 'Wizard Score', sound: null, desc: 'Your score is the rounds you win, and Wizard has its own high score board. When your last life is gone, the run is over.' },
    { title: 'Wizard in Chaos Mode', sound: null, desc: 'Chaos Mode has Wizard levels too: one round against him, with one of Battle Mode\'s dark backgrounds playing softly, as in Wizard itself. It is played by Wizard\'s own rules. He needs eight hits at the start of a run, as in round one here, and two more for every two minutes played, up to sixteen, and he grows a little faster with them. Remember that a first hit at the height of his chant counts as three. He throws his rides at you, one at a time: the first comes five to ten seconds into the fight, so you will nearly always meet one, and after that every sixteen to thirty-two seconds, sooner the longer you have played. Your shots are in glass cases there too, five in each. The first appears about fifteen seconds in, the next thirty seconds after you smash one, and one comes at once if you run out. Magic cases are among them, with the same wave of magic. In Chaos a case holds no extra life, but about one in four holds 25 health: you hear the heart, and the voice says it. Hits, rides and beating him give no time: only time credits do. His bolt costs 25 health, and so does a ride that catches you. When he falls, the bell rings, the exit sounds, and the chaos clock keeps running until you reach it; it waits only while he speaks. Your lightning shots are the run\'s own shots, the same supply as on every other level (see Chaos Supplies).' },
  ]],
];

const HELP_DEMOS = [
  ['Demos, Wizard', [
    { title: 'Wizard Demos', sound: null, desc: 'The sounds of the wizard and the rides he throws at you.' },
    { title: 'His Aura', sound: CP_AURA, desc: 'The wizard himself, where he stands: aim at it.' },
    { title: 'His Steps', sound: CP_STEPS[0], desc: 'His footsteps as he circles you.' },
    { title: 'His Incantation', sound: CP_INCANT, desc: 'Rising for three seconds before each of his bolts: walk three steps away.' },
    { title: 'A Crack of Magic', sound: CP_CRACK, desc: 'His bolt striking, and the wizard vanishing or coming back.' },
    { title: 'He Is Hit', sound: CP_CRIES[0], desc: 'Your lightning hit him: his cry, then he vanishes.' },
    { title: 'The Round Won', sound: CP_SCREAM, desc: 'His scream at the last hit of a round.' },
    { title: 'Wizard Lightning Pistol', sound: CP_CRACKLE, desc: 'The pistol\'s crackle: a shot fired.' },
    { title: 'Wizard Glass Case', sound: CASE_SOUND, desc: 'A glass case humming: walk to it and face it.' },
    { title: 'Wizard Magic Case', sound: WZ_MAGIC_HUM, desc: 'A magic case\'s hum: smash it for shots and a wave of magic.' },
    { title: 'Wizard Case Knock', sound: CASE_KNOCK, desc: 'A glass case knocking: faster and louder the nearer you are.' },
    { title: 'Wizard Case Bell', sound: CASE_CHIME, desc: 'You are beside a case and facing it: attack to smash it.' },
    { title: 'Wizard Case Smashed', sound: CASE_SMASH, desc: 'The glass breaking.' },
    { title: 'Wizard Wave of Magic', sound: WZ_WAVE, desc: 'The wave from a magic case, blasting outward.' },
    { title: 'Wizard Charge Up', sound: CP_CHARGE, desc: 'Lightning shots gained.' },
    { title: 'Wizard The Slide\'s Staircase', sound: PK_STAIRS, desc: 'The water slide closing in.' },
    { title: 'Wizard The Slide Rushing', sound: PK_RUSH, desc: 'The water slide rushing at you: step aside.' },
    { title: 'Wizard The Bucket Filling', sound: PK_BUCKET_FILL, desc: 'The tipping bucket filling as it drifts toward you.' },
    { title: 'Wizard The Bucket\'s Count', sound: PK_BUCKET_BELL, desc: 'Its bell, counting three, two, one before it dumps: be two steps away.' },
    { title: 'Wizard A Wave Breaking', sound: PK_WAVE, desc: 'A wave rising and breaking: stand still as it breaks.' },
    { title: 'Wizard A Duck', sound: PK_QUACK, desc: 'A duck flying at you: shoot it.' },
    { title: 'Wizard The Diving Board', sound: PK_BOARD, desc: 'The diving pool\'s centre: aim here.' },
    { title: 'Wizard The Roller Coaster Climbing', sound: COASTER_CHAIN, desc: 'The roller coaster circling you, its chain clacking. When it stops, step two steps aside.' },
    { title: 'Wizard The Roller Coaster Charging', sound: COASTER_CURVES[0], desc: 'The roller coaster rushing through the spot where you stood.' },
    { title: 'Wizard The Way Up', sound: PK_PING, desc: 'Under the water: the bell that marks the way up. Walk to it before your breath runs out.' },
    { title: 'Wizard A Life Lost', sound: CP_HURT, desc: 'A bolt or a ride caught you.' },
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
  paused(game, on) { game._cpPaused(on); },     // (8.4.30: his spell is cancelled, his chant silenced)
  // (9.1.48) The quit question and the Help, on a keyboard, do as a pause does: his spell is cancelled and his chant silenced.
  // (It went on, and the bolt struck just after you came back.) What was held carries on once the game does.
  hold(game, on) { if (on || !game.isPaused) game._cpPaused(on); },
  interrupted(game) { game._cpPaused(true); },
  finish(game) {
    const cp = game.cp;
    const n = cp ? cp.score : 0;
    return { key: WZ_BOARD, score: n, message: `Game Over. You won ${n} ${plural(n, 'round')} against the wizard. ` };
  },
  // (10.2.0) World Survival's final round goes from place to place, each with its own echo.
  room(game) { const cp = game.cp; return cp && cp.ult && cp.place ? cp.place.room : 'battle'; },
  turns(game) { return game.state === WZ_STATE; },
  // (11.0.2, Russell: "in the wizard battle mode only, the voice needs to be a little bit louder too") Bella, 2.3 decibels louder:
  // the battle itself, not World Survival's final round nor Chaos's levels.
  voiceLevel(game) { return game.cp && game._wzMode() ? 1.3 : 1; },
  blockStride(game) { return !!(game.cp && (game.cp.wait || game.cp.done)); },
  surroundings(game, pos) { return game._arenaSurroundings(pos); },
  strideSig(game) { const cp = game.cp; return cp ? (cp.chaos ? `${!!cp.under}|${!!cp.fight}` : `${!!cp.under}|${cp.ult && cp.fight ? cp.fight.stage : 0}`) : '';     /* (9.1.35: the battle goes on from round to round, so a run goes on too) */ },
  status(game) {
    const cp = game.cp;
    if (!cp) return 'Wizard.';
    // (8.4.47, bug review: "1 life", "1 shot", "1 round won"; the screen's line said "1 lives".)
    return `Wizard. Round ${cp.level}. ${cp.lives} ${plural(cp.lives, 'life', 'lives')}. ${cp.shots} ${plural(cp.shots, 'shot')}. ${cp.score} ${plural(cp.score, 'round')} won.`;
  },
  boards: [{ key: WZ_BOARD, label: 'Wizard', fmt: (v) => `${v} ${v === 1 ? 'round' : 'rounds'}` }],
  help: { sections: HELP_SECTIONS, demos: HELP_DEMOS },
};
