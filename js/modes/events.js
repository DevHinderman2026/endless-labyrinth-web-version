// Events: time-limited challenges the developer publishes as signed JSON files in
// the "events" folder of the game's GitHub repository, the same files the Windows
// game plays (event_engine.py, event_missions.py, event_schema.py, event_sign.py
// and the event hooks of endless_labyrinth.py). Two main menu entries, Events and
// Event High Scores; an event run in its event room; all thirty missions.
//
// The desktop's developer test mode (local_events.on and the local events folder)
// does not exist here: only published events are ever offered.

import { timeLeftLine } from '../clock.js';     // (10.0.12) one voice for every clock
import { EngineMixin, S_EVENT, S_EVENTS_MENU, S_EVENT_SCORES, EVENT_ROOM_GAIN, EVENT_SQUARE_HALF } from './events/engine.js';
import { MissionsMixin } from './events/missions.js';
import { BlocksMixin } from './events/blocks.js';
import { MoreMixin } from './events/more.js';
import { eventHelp, eventDemos } from './events/help.js';

// One step of [dx, dy] squares (each -1, 0 or 1; 3 units a square): the edge of the room and
// the walls stop it, as they always have. (9.1.0: a diagonal step, in an event that turns, is
// stopped too by two walls that meet only at their corners.)
// (9.1.7: `face`, for a forward step in an event that turns: the way you faced as it began. A thing
// the step was taken at is reached a little short of its own square, see engine.js EVENT_NEAR.)
function eventStep(game, [dx, dy], face = null) {
  const step = 3.0;
  const from = [game.playerPos[0], game.playerPos[1]];
  const nx = game.playerPos[0] + dx * step;
  const ny = game.playerPos[1] + dy * step;
  game.playerFacing = [dx, dy];        // the way this step went (mOnStep keeps it: evLastStep)
  game.evAim = null;                   // (a step that is stopped, or goes back or to the side, is taken at nothing)
  const lim = game.arenaLimit;
  if (nx >= -lim && nx <= lim && ny >= -lim && ny <= lim) {
    if (game._evCornerShut(dx, dy)) { game.audio.play('wall', { at: [nx, ny] }); return; }
    // web 5.0.0: a wall of an event's labyrinth (it knocks), or mud still holding you.
    if (game.bStepRefused(nx, ny)) return;
    game.playerPos = [nx, ny];
    if (face !== null) game.evAim = { from, at: [nx, ny], face };
    game.audio.play(game.bStepSound());     // the footstep of the floor the event has under you
    // An event mission that counts steps, or listens for them.
    game.mOnStep();
  } else {
    game.audio.play('boundary');
  }
}

export default {
  name: 'events',
  menu: [
    { key: 'events', label: (g) => g._eventMenuLabel('events'), select: (g) => g.openEventsMenu() },
    { key: 'event_score', label: (g) => g._eventMenuLabel('event_score'), select: (g) => g._eventSpeakScore() },
  ],
  playStates: [S_EVENT],
  mixin: { ...EngineMixin, ...MissionsMixin, ...BlocksMixin, ...MoreMixin },

  init(game) { game._eventSetup(); },

  reset(game) {
    game.evLastStep = [0, -1];
    game.evAim = null;
    game.evClimbHold = 0;            // 6.0.0: the pause after a climb
  },

  update(game, dt) {
    if (game.isPaused) return;
    game.updateEventMode(dt);
  },

  // A gesture during an unpaused event run (the desktop's STATE_PLAY_EVENT keys).
  input(game, g) {
    if (g === 'clock') { game.eventClockReport(); return; }          // an event with no clock says so
    if (g === 'enter') { game.eventStatusReport(); return; }         // the report, as in every mode
    // 6.0.0: no walking or shooting during the climb to the next level, room or round.
    if (game.evClimbHold > 0 && ['up', 'down', 'left', 'right', 'space', 'side_left', 'side_right'].includes(g)) return;
    if (g === 'space') { game.eventFire(); return; }                 // the attack, as in every mode
    // Web 9.1.0: an event turns with you (engine.js). Left and right turn you; a sidestep is
    // its own gesture; a step goes to the square nearest the way it is taken.
    if (game._evTurns()) {
      if (g === 'left' || g === 'right') { game._turnQuick(g === 'right' ? 1 : -1); return; }
      if (!['up', 'down', 'side_left', 'side_right'].includes(g)) return;
      // (A mission that takes the swipes for itself: a step limit already used up.)
      if (game.mArrow(g)) return;
      eventStep(game, game._evStepDir(g), g === 'up' ? game.tn.face : null);
      return;
    }
    if (!['up', 'down', 'left', 'right'].includes(g)) return;
    // Some missions use the swipes for something other than walking: a reflex event
    // answers a sound with the swipe toward it.
    if (game.mArrow(g)) return;
    const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[g];
    eventStep(game, d);
  },

  // Web 9.1.0: an event turns with you, except Reflex and Dance (and a Daily Challenge mission
  // before 12 December 2026), where north stays ahead.
  turns(game) { return game.state === S_EVENT && game._evTurns(); },
  // A two-finger swipe left or right (Shift with the arrow on a computer) is a sidestep.
  sideStep(game) { return game.state === S_EVENT && game._evTurns(); },
  // A run's step in an event that turns may be a diagonal one (a little longer than a step
  // north): it carried on if it moved you one square, and not into a new room.
  strideMoved(game, before, dir) {
    const d = Math.hypot(game.playerPos[0] - before[0], game.playerPos[1] - before[1]);
    if (game._evTurns()) return d > 0.2 && d < 4.5;
    const dx = game.playerPos[0] - before[0];
    const dy = game.playerPos[1] - before[1];
    const moved = dir === 'up' ? -dy : dy;
    return Math.abs(dx) < 1e-6 && moved > 0.5 && moved < 3.5;
  },

  stopAll(game) {
    if (!game.eventFeed) return;
    game._eventStopAll();
    // Quitting a run keeps nothing from it; a run that ended keeps its event until
    // the end of the run has been told (finish, below).
    if (game.state !== 'game_over') game.ev = null;
  },

  finish(game) {
    return { custom: true, message: game._eventFinishMessage() };
  },

  // The event's own room; open air has no echo.
  room(game, state) {
    if (state === S_EVENT && game.ev) return game.ev.room === 'open' ? null : game.ev.room;
    return null;
  },

  // The wall effect: the arena's, and in a cathedral or hall, its louder echo.
  surroundings(game, pos, room) {
    if (room === 'lab') return game._labSurroundings(pos);
    if (room === 'tower' || room === 'battle') return game._arenaSurroundings(pos);
    if (room === 'cathedral' || room === 'hall') {
      const [g, lean] = game._arenaSurroundings(pos);
      return [g * (EVENT_ROOM_GAIN[room] || 1.0), lean];
    }
    return [1.0, 0.0];
  },

  // In the player's own square (an event's step): at their feet, not behind.
  // (This is the world's south, as the game's own _behind is: the sound engine reads it as the
  // way a thing lies and works out from your facing how far behind you it is, so in an event
  // that turns it stays as it was.)
  behind(game, pos) {
    const dx = pos[0] - game.playerPos[0];
    const dy = pos[1] - game.playerPos[1];
    if (Math.hypot(dx, dy) > 1e-6 && dy > 0 && Math.abs(dx) <= EVENT_SQUARE_HALF && Math.abs(dy) <= EVENT_SQUARE_HALF) return 0.0;
    return undefined;
  },

  gestureMode() { return 'run'; },

  status(game) {
    const ev = game.ev;
    if (!ev) return 'Event';
    const p = Math.trunc(game.evPoints + (game.evAlivePoints || 0));
    return `${ev.name}. ${p} points.` + (game.evClock ? ` ${timeLeftLine(game.timeLeft)}` : '');
  },

  help: { sections: [['Events', eventHelp()]], demos: [['Demos, Events', eventDemos()]] },

  inputStates: {
    [S_EVENTS_MENU]: (game, g) => game.eventsMenuInput(g),
    [S_EVENT_SCORES]: (game, g) => game.eventScoresInput(g),
  },

  statusFor: {
    [S_EVENTS_MENU]: (game) => 'Events: ' + (game.eventMenu.length ? game._eventLine(game.eventMenu[Math.min(game.eventMenuIndex, game.eventMenu.length - 1)]).slice(0, 70) : ''),
    [S_EVENT_SCORES]: (game) => 'Event High Scores: ' + game._eventScoreLines()[Math.min(game.eventScoreIndex || 0, game._eventScoreLines().length - 1)].slice(0, 70),
  },

  tick(game, dt) { game._eventTick(dt); },
};
