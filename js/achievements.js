// The Achievements page (web 8.5.7, Russell's choices, 7 December 2026): milestones across the whole
// game, worked out from what this browser already keeps (the high score boards, play time and runs,
// the Event High Scores and the Daily Challenge). Nothing new is saved, and nothing is sent anywhere.
// Earned ones are listed first, then the ones still to earn, each with how close you are.

import { KEY, STAT_MODES } from './storage.js';
import { readPlay, playTime, MODE_NAMES } from './stats.js';
import { count } from './calendar.js';
import { medalCounts, bestStreak } from './daily.js';

const $ = (id) => document.getElementById(id);
const TIERS = ['Getting Started', 'Skilled', 'Master'];

// Each mode: its board, its name, how its score is said, and the three steps (Russell approved these).
export const MODE_STEPS = [
  ['standard', 'Standard', (v) => `level ${v}`, [5, 15, 25]],
  ['battle', 'Battle', (v) => count(v, 'enemy'), [25, 75, 150]],
  ['toymemory', 'Toy Memory', (v) => `${v} ${v === 1 ? 'box' : 'boxes'}`, [5, 15, 30]],
  ['wizard', 'Wizard', (v) => count(v, 'round'), [1, 5, 10]],
  ['drive', 'Driving', (v) => count(v, 'car'), [20, 50, 100]],
  ['volcanic', 'Volcanic Caves', (v) => `level ${v}`, [5, 15, 30]],
  ['tower', 'Tower', (v) => count(v, 'floor'), [5, 15, 25]],
  ['island', 'Island', (v) => count(v, 'point'), [500, 2000, 5000]],
  ['findvoice', 'Find the Voice', (v) => count(v, 'level'), [3, 8, 15]],
  ['abyss', 'The Abyss', (v) => count(v, 'case'), [10, 25, 50]],     // (8.5.14, Russell: 10, 25, 50 under the fifteen-second case clock; his first run on it, 35)
  ['edge', 'The Edge', (v) => count(v, 'crossing'), [1, 3, 6]],
  ['park_attractions', 'Water Park', (v) => count(v, 'attraction'), [5, 15, 30]],
  ['monastery', 'The Monastery', (v) => count(v, 'key'), [10, 20, 35]],     // (10.0.0)
  ['ship', 'The Ship', (v) => count(v, 'repair'), [6, 12, 20]],     // (11.0.0)
  ['cursed', 'The Cursed Park', (v) => count(v, 'ride'), [15, 50, 100]],
  ['museum', 'The Museum', (v) => count(v, 'soul'), [1, 3, 6]],
  ['ultimate', 'World Survival', (v) => count(v, 'point'), [1000, 5000, 15000]],
  ['chaos', 'Chaos', (v) => count(v, 'point'), [50, 150, 300]],
];

function el(tag, text, attrs = {}) {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}

function dailySettings() {
  try { const raw = localStorage.getItem(KEY); const d = raw ? JSON.parse(raw) : null; return { ...((d && d.settings) || {}) }; } catch (e) { return {}; }
}

// Every achievement: { group, name, goal (words), earned, progress (words, for one not yet earned) }.
export function achievements(play, settings) {
  const out = [];
  for (const [key, mode, say, steps] of MODE_STEPS) {
    const best = play.scores[key] || 0;
    steps.forEach((n, i) => out.push({
      group: 'Modes', name: `${mode}, ${TIERS[i]}`, goal: say(n), earned: best >= n,
      progress: best > 0 ? `your best: ${say(best)}` : 'not played yet',
    }));
  }
  const total = STAT_MODES.reduce((a, k) => a + (play.stats.time[k] || 0), 0);
  [[3600, 'Time Played, One Hour', 'one hour of play'], [36000, 'Time Played, Ten Hours', 'ten hours of play'],
    [180000, 'Time Played, Fifty Hours', 'fifty hours of play']].forEach(([secs, name, goal]) => out.push({
    group: 'Across the game', name, goal, earned: total >= secs, progress: `so far: ${playTime(total)}`,
  }));
  const modes = STAT_MODES.filter((k) => k !== 'event');
  const missing = modes.filter((k) => !(play.stats.runs[k] > 0));
  out.push({ group: 'Across the game', name: 'Explorer', goal: 'play every mode at least once', earned: !missing.length,
    progress: `still to play: ${missing.map((k) => MODE_NAMES[k]).join(', ')}` });
  const evs = Object.values(play.events);
  out.push({ group: 'Across the game', name: 'First Event', goal: 'play an event', earned: evs.some((r) => r.runs > 0 || r.best > 0), progress: 'no event played yet' });
  out.push({ group: 'Across the game', name: 'Event Gold', goal: 'earn a gold medal in an event', earned: evs.some((r) => r.medal === 'gold'),
    progress: evs.some((r) => r.medal) ? 'medals so far, but no gold yet' : 'no event medal yet' });
  const mc = medalCounts(settings);
  const best = bestStreak(settings);
  out.push({ group: 'Daily Challenge', name: 'First Medal', goal: 'earn a medal in the Daily Challenge', earned: mc.gold + mc.silver + mc.bronze > 0, progress: 'no Daily Challenge medal yet' });
  out.push({ group: 'Daily Challenge', name: 'First Gold', goal: 'earn gold in the Daily Challenge', earned: mc.gold > 0, progress: mc.silver + mc.bronze ? 'medals so far, but no gold yet' : 'no Daily Challenge medal yet' });
  [[7, 'Regular'], [30, 'Devoted'], [100, 'Legend']].forEach(([n, title]) => out.push({
    group: 'Daily Challenge', name: title, goal: `a streak of ${count(n, 'day')} in a row with a medal`, earned: best >= n,
    progress: `your longest streak: ${count(best, 'day')}`,
  }));
  return out;
}

export function showAchievements() {
  const play = readPlay();
  const list = achievements(play, dailySettings());
  const earned = list.filter((a) => a.earned);
  const left = list.filter((a) => !a.earned);
  $('ach-note').textContent = play.failed ? 'Your saved play could not be read from this browser just now. Try again later.'
    : `You have earned ${earned.length} of ${list.length} achievements. Everything here comes from this browser alone.`;
  const fill = (box, items, done) => {
    box.replaceChildren();
    if (!items.length) { box.append(el('p', done ? 'None yet: play any mode to start.' : 'Every achievement is yours. Well played.')); return; }
    for (const group of ['Modes', 'Across the game', 'Daily Challenge']) {
      const mine = items.filter((a) => a.group === group);
      if (!mine.length) continue;
      box.append(el('h3', group));
      const ul = el('ul');
      for (const a of mine) ul.append(el('li', done ? `${a.name}: ${a.goal}.` : `${a.name}: ${a.goal}; ${a.progress}.`));
      box.append(ul);
    }
  };
  fill($('ach-earned'), earned, true);
  fill($('ach-left'), left, false);
}

if (typeof document !== 'undefined' && $('ach-note')) {
  try { showAchievements(); } catch (e) { console.error(e); $('ach-note').textContent = 'Your achievements could not be shown just now. Please try again later.'; }
}
