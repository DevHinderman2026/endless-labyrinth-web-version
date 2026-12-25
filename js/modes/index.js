// Every mode added to the web version beyond Standard and Battle, in main menu
// order. Each one is a module of its own; see PORTING.md for what a mode provides.
// Standard and Battle live in game.js itself.
// Web 6.0.0 (Russell, 19 Nov): the menu ends with Find the Voice, then Ultimate
// Mode, then Chaos Mode, the very last mode, since it now holds the other two:
// Standard, Battle, Driving, Tower, Island, Events, Event High Scores, Find the
// Voice, Ultimate Mode, Chaos Mode. (Until then Chaos came after Island, and
// Ultimate Mode, Events and Event High Scores after it.)
import driving from './driving.js';
import tower from './tower.js';
import island from './island.js';
import chaos from './chaos.js';
import ultimate from './ultimate.js';
import events from './events.js';
import findvoice from './findvoice.js';
import abyss from './abyss.js';
import edge from './edge.js';
import park from './park.js';
import museum from './museum.js';
import story from './story.js';
import toymemory from './toymemory.js';
import volcanic from './volcanic.js';
import cursedpark from './cursedpark.js';
import wizard from './wizard.js';
import monastery from './monastery.js';
import ship from './ship.js';

// Web 6.0.1 (Russell, 19 Nov): every mode comes before Events on the main menu:
// Standard, Battle, Driving, Tower, Island, Find the Voice, Ultimate Mode, Chaos
// Mode, then Events and Event High Scores.
// Web 6.2.0 (Russell, 20 Nov): The Abyss comes after Find the Voice.
// Web 7.0.0 (Russell, 23 Nov): the Water Park comes after The Abyss.
// Web 7.2.0 (Russell, 23 Nov): The Museum comes after the Water Park.
// Web 7.3.0: Story Mode comes after The Museum. Web 7.5.0 (Russell): it comes first
// on the main menu, above Standard Mode (its menu item is marked first).
// Web 8.0.0 (Russell, 25 Nov): The Edge, The Abyss's sub mode, comes right after it (its
// help and its high scores after The Abyss's); it has no main menu entry of its own.
// Web 8.2.0 (Russell, 27 Nov): Toy Memory, Battle's sub mode, comes first in this list so its
// help and demos come right after Battle's; it has no main menu entry of its own (Battle Mode
// opens a menu offering it), and its high scores come right after Battle's (game.js order).
// Web 8.2.0 (Russell, 27 November 2026): Volcanic Caves, Driving's sub mode, comes right after it
// (its help and its high scores after Driving's); it has no main menu entry of its own.
// Web 8.3.0 (Russell, 5 December 2026): The Cursed Park, its own entry under Dark Modes (the main menu
// is grouped now: game.js _menuGroups; and so is the help: game.js HELP_ORDER).
// Web 8.4.0 (Russell, 6 December 2026): Wizard, Battle's sub mode, right after Toy Memory (Battle's
// own menu offers both; no main menu entry of its own).
// Web 10.0.0 (Russell, 22 December 2026): The Monastery, a Classic Mode, after the Water Park.
// Web 11.0.0 (Russell, 24 December 2026): The Ship, on the main menu itself; since 11.2.0 a Classic Mode, after The Monastery (Russell: "move the new mode, the ship, into classic modes").
export const MODES = [toymemory, wizard, driving, volcanic, tower, island, findvoice, abyss, edge, park, monastery, ship, cursedpark, museum, story, ultimate, chaos, events];
