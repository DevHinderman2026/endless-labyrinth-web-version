// The Mode Finder page (web 8.4.51, Russell's design, 7 December 2026): four
// questions, how hard, clock or no clock, what kind of play, and creatures or
// not, then the best matching mode and two more. Every question has a "no
// preference" answer. Nothing is saved: the page only reads the form.

const LEVELS = ['Gentle', 'Easy', 'Medium', 'Hard', 'Very hard', 'Hardest'];

// Each mode: its difficulty word (as on the home page), whether it has a clock,
// the kinds of play it offers, whether something hunts you, where it sits in the
// game's menu, and one line about it.
export const MODES = [
  { name: 'Story Mode', level: 'Gentle', clock: false, kinds: ['explore'], creatures: false, where: 'first on the main menu', about: 'Bella walks you through how the game works, one small task in each room.' },
  { name: 'Standard', level: 'Medium', clock: true, kinds: ['explore'], creatures: false, where: 'inside Classic Modes', about: 'Find the exit of each labyrinth before the clock runs out.' },
  { name: 'Battle', level: 'Medium', clock: true, kinds: ['fight'], creatures: true, where: 'inside Classic Modes', about: 'Hold off endless waves of enemies in an open arena.' },
  { name: 'Toy Memory', level: 'Gentle', clock: false, kinds: ['puzzle'], creatures: false, where: 'inside Battle', about: 'Remember the enemy sound a music box toy plays, then shoot that enemy.' },
  { name: 'Wizard', level: 'Hard', clock: false, kinds: ['fight'], creatures: true, where: 'inside Battle', about: 'Battle the wizard round after round, dodging his bolts and the rides he throws.' },
  { name: 'Driving', level: 'Easy', clock: true, kinds: ['drive'], creatures: false, where: 'inside Classic Modes', about: 'Drive a three-lane road, dodging or shooting oncoming cars.' },
  { name: 'Volcanic Caves', level: 'Medium', clock: true, kinds: ['drive'], creatures: false, where: 'inside Driving', about: 'Drive down through volcanic caves, past ticking bombs, to the beeping hole.' },
  { name: 'Tower', level: 'Medium', clock: true, kinds: ['explore', 'fight'], creatures: false, where: 'inside Classic Modes', about: 'Climb a tower floor by floor, racing a rival for the items on each floor.' },
  { name: 'Island', level: 'Medium', clock: true, kinds: ['explore', 'fight'], creatures: true, where: 'inside Classic Modes', about: 'Clear a chain of islands and dive for each key before your air runs out.' },
  { name: 'Find the Voice', level: 'Medium', clock: false, kinds: ['puzzle', 'explore'], creatures: true, where: 'inside Dark Modes', about: 'Find a calling voice by ear while a blind creature listens for your steps.' },
  { name: 'The Abyss', level: 'Hard', clock: true, kinds: ['explore', 'puzzle'], creatures: true, where: 'inside Dark Modes', about: 'Smash a glass case every fifteen seconds while blind creatures hunt you whenever you move.' },
  { name: 'The Edge', level: 'Hard', clock: true, kinds: ['puzzle'], creatures: false, where: 'inside The Abyss', about: 'Cross a ledge one step wide by throwing glass ahead; one fall ends the run.' },
  { name: 'Water Park', level: 'Easy', clock: true, kinds: ['explore'], creatures: false, where: 'inside Classic Modes', about: 'Win a token at every attraction before closing time.' },
  { name: 'The Monastery', level: 'Easy', clock: true, kinds: ['explore'], creatures: false, where: 'inside Classic Modes', about: 'Find keys by ear in a dark monastery, each freeing a monk who joins the choir.' },
  { name: 'The Cursed Park', level: 'Hard', clock: false, kinds: ['fight'], creatures: true, where: 'inside Dark Modes', about: 'The rides hunt you in silence; shoot them down with a lightning pistol.' },
  { name: 'The Museum', level: 'Medium', clock: true, kinds: ['puzzle', 'explore'], creatures: true, where: 'inside Dark Modes', about: 'Free a character\'s soul by finding every memory by its tune, past bottomless pools.' },
  { name: 'World Survival', level: 'Very hard', clock: false, kinds: ['explore', 'fight'], creatures: true, where: 'on the main menu', about: 'Survive in one huge world that regenerates at random, without warning.' },
  { name: 'The Ship', level: 'Hard', clock: false, kinds: ['explore', 'puzzle'], creatures: false, where: 'inside Classic Modes', about: 'Keep a sinking ship afloat: find the damage by ear, and fetch the right supply to mend it.' },
  { name: 'Chaos', level: 'Hardest', clock: true, kinds: ['explore', 'fight', 'drive', 'puzzle'], creatures: true, where: 'on the main menu', about: 'Every kind of level, chosen at random, against a single five-minute clock.' },
];

// Scores every mode against the answers ('any' means no preference) and returns
// them best first. Difficulty counts most, and a nearer miss earns more.
export function rank(answers) {
  const scored = MODES.map((m, order) => {
    let score = 0;
    if (answers.level !== 'any') {
      const gap = Math.abs(LEVELS.indexOf(m.level) - LEVELS.indexOf(answers.level));
      score += Math.max(0, 4 - 1.5 * gap);
    }
    if (answers.clock !== 'any' && m.clock === (answers.clock === 'yes')) score += 2;
    if (answers.kind !== 'any' && m.kinds.includes(answers.kind)) score += 3;
    if (answers.creatures !== 'any' && m.creatures === (answers.creatures === 'yes')) score += 2;
    return { mode: m, score, order };
  });
  scored.sort((a, b) => b.score - a.score || a.order - b.order);
  return scored.map((s) => s.mode);
}

function read(form, name) {
  const picked = form.querySelector(`input[name="${name}"]:checked`);
  return picked ? picked.value : 'any';
}

function item(mode, best) {
  const li = document.createElement('li');
  const strong = document.createElement('strong');
  strong.textContent = (best ? 'Best match: ' : '') + mode.name;
  li.append(strong, ` (${mode.level}), ${mode.where}. ${mode.about}`);
  return li;
}

const form = typeof document === 'undefined' ? null : document.getElementById('finder');
if (form) {
  const result = document.getElementById('finder-result');
  const heading = document.getElementById('finder-heading');
  const list = document.getElementById('finder-list');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const answers = { level: read(form, 'level'), clock: read(form, 'clock'), kind: read(form, 'kind'), creatures: read(form, 'creatures') };
    const top = rank(answers).slice(0, 3);
    list.replaceChildren(...top.map((m, i) => item(m, i === 0)));
    result.hidden = false;
    heading.focus();
  });
}
