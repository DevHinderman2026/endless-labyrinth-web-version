// The Leaderboards page (web 8.9.0): this week's Chaos Mode board, last week's final board with its
// signed winner (or the note that the developer has not signed it yet), today's Daily Challenge board,
// each event's top ten (on now, or ended in the last thirty days), and how it all works. Everything is read from the game's
// leaderboards (js/leaderboard.js); this page sends no score and never makes the browser's identifier:
// if this browser already has one (and Leaderboards is on), it is sent with the reads, to show its own place.

import * as lb from './leaderboard.js';
import { KEY as SAVE_KEY } from './storage.js';
import { EventFeed } from './modes/events/feed.js';
import { status as eventStatus, describeDuration } from './modes/events/schema.js';

const $ = (id) => document.getElementById(id);
const TOP = 10;

function el(tag, text) { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; return e; }

// The game's settings in this browser (for the Leaderboards setting), without loading the game.
function settings() {
  try { return (JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') || {}).settings || {}; } catch (e) { return {}; }
}

function fillList(id, entries, kind, me) {
  const list = $(id);
  list.replaceChildren();
  for (const e of entries.slice(0, TOP)) {
    const you = me && me.place === e.place ? ' (you, in this browser)' : '';
    list.append(el('li', `${e.name}: ${lb.entryWords(e, kind)}${you}`));
  }
  list.hidden = !entries.length;
}

async function thisWeek(set) {
  const week = lb.weekOf();
  $('lb-week').textContent = `The week from ${lb.weekWords(week)}, Eastern time.`;
  const b = await lb.board('chaos', week, set);
  if (!b) { $('lb-week-note').textContent = 'The scores could not be loaded. Check your connection, and open this page again.'; return; }
  $('lb-week-note').textContent = b.entries.length && !b.players ? 'Only the developer has a score so far this week.' : b.entries.length ? `${b.players} ${b.players === 1 ? 'player has' : 'players have'} a Chaos Mode score this week.` : 'No Chaos Mode scores yet this week.';
  fillList('lb-week-list', b.entries, 'chaos', b.me);
  $('lb-week-mine').textContent = b.me ? `Your best this week, in this browser: ${lb.pts(b.me.points || 0)}, place ${b.me.place} of ${b.count}.`
    : 'This browser has no Chaos Mode score this week.';
}

async function lastWeek(set) {
  const last = lb.addWeeks(lb.weekOf(), -1);
  $('lb-last-week').textContent = `The week from ${lb.weekWords(last)}, Eastern time.`;
  let r = null;
  try { r = await lb.loadResult(); } catch (e) { r = null; }
  if (r && r.winner) {
    $('lb-winner').textContent = `The winner, signed by the developer: ${r.winner.name}, with ${lb.pts(r.winner.points)}. Their reward this week: ${lb.REWARD_WORDS[r.reward]}.`
      + (r.mine ? ' That is you, in this browser: your reward is on in every run until Saturday at midnight, Eastern time.' : '');
  } else if (r) {
    $('lb-winner').textContent = 'The developer has signed the result: last week had no winner, so there is no reward this week.';
  } else {
    $('lb-winner').textContent = lb.PENDING_WORDS;
  }
  const b = await lb.board('chaos', last, set);
  if (!b) { $('lb-last-note').textContent = 'Last week\'s final board could not be loaded.'; return; }
  $('lb-last-note').textContent = b.entries.length ? 'Last week\'s final board:' : 'Last week had no Chaos Mode scores.';
  fillList('lb-last-list', b.entries, 'chaos', b.me);
}

async function today(set) {
  const day = lb.dayOf();
  $('lb-day').textContent = `Today, ${lb.dayWords(day)}, Eastern time.`;
  const b = await lb.board('daily', day, set);
  if (!b) { $('lb-day-note').textContent = 'The Daily Challenge board could not be loaded.'; return; }
  $('lb-day-note').textContent = b.entries.length && !b.players ? 'Only the developer has a medal so far today.' : b.entries.length ? `${b.players} ${b.players === 1 ? 'player has' : 'players have'} a medal today.` : 'Nobody has a medal today yet.';
  fillList('lb-day-list', b.entries, 'daily', b.me);
  $('lb-day-mine').textContent = b.me ? `Your best today, in this browser: ${lb.entryWords(b.me, 'daily')}, place ${b.me.place} of ${b.count}.` : '';
}

// (10.0.1, Russell: scores should show on the event leaderboard too.) Which events have a board to show: every event on
// now, then those that have ended or been stopped, for the thirty days their scores are kept, the latest to end first.
// (Until then only the best player of an event on now was shown, and a board left the page the moment its event ended.)
export function eventsToShow(all, now) {
  const kept = lb.KEEP_DAYS * 86400;
  const live = all.filter((ev) => eventStatus(ev, now) === 'live').sort((a, b) => a._end - b._end || a.name.localeCompare(b.name));
  const over = all.filter((ev) => ['ended', 'stopped'].includes(eventStatus(ev, now)) && ev._start <= now && now < ev._end + kept)
    .sort((a, b) => b._end - a._end || a.name.localeCompare(b.name));
  return { live, over };
}

function eventBoard(ev, b, now) {
  const part = el('div');
  part.append(el('h3', ev.name));
  const st = eventStatus(ev, now);
  const until = `Its scores stay here until ${lb.dayWords(lb.dayOf((ev._end + lb.KEEP_DAYS * 86400) * 1000))}.`;
  const when = st === 'live' ? `On now. Ends in ${describeDuration(ev._end - now)}.`
    : st === 'stopped' ? `Stopped by the developer. ${until}` : `Ended on ${lb.dayWords(lb.dayOf(ev._end * 1000))}. ${until}`;
  // (The developer is ranked with everyone, and is not counted as a player, as on the other boards.)
  const who = !b ? 'The board could not be loaded.' : b.players ? `${b.players} ${b.players === 1 ? 'player has' : 'players have'} a score.`
    : b.entries.length ? 'Only the developer has a score so far.' : 'No scores yet.';
  part.append(el('p', `${when} ${who}`));
  if (b && b.entries.length) {
    const list = el('ol');
    for (const e of b.entries.slice(0, TOP)) list.append(el('li', `${e.name}: ${lb.entryWords(e, 'event')}${b.me && b.me.place === e.place ? ' (you, in this browser)' : ''}`));
    part.append(list);
    if (b.me) part.append(el('p', `Your best in this event, in this browser: ${lb.entryWords(b.me, 'event')}, place ${b.me.place} of ${b.count}.`));
  }
  return part;
}

async function events(set) {
  const box = $('lb-events');
  const feed = new EventFeed();
  await feed.wait();
  const now = feed.internetNow();
  if (!feed.reachedGitHub() || now === null) { box.replaceChildren(el('p', 'The events could not be checked just now.')); return; }
  const { live, over } = eventsToShow(Object.values(feed.events), now);
  const read = (ev) => lb.board('event', ev.id, set).catch(() => null);
  const [liveBoards, overBoards] = await Promise.all([Promise.all(live.map(read)), Promise.all(over.map(read))]);
  box.replaceChildren();
  if (!live.length) box.append(el('p', 'No event is on right now.'));
  live.forEach((ev, i) => box.append(eventBoard(ev, liveBoards[i], now)));
  // (An event that has ended with no scores has nothing to show.)
  over.forEach((ev, i) => { if (!overBoards[i] || overBoards[i].entries.length) box.append(eventBoard(ev, overBoards[i], now)); });
}

async function show() {
  if (!lb.api()) {
    $('lb-status').textContent = 'The leaderboards are not switched on yet.';
    return;
  }
  const set = settings();
  if (!lb.enabled(set)) $('lb-setting-note').textContent = 'Leaderboards are turned off in the game\'s Settings in this browser, so its scores are not sent, and its own places are not shown.';
  $('lb-status').textContent = 'Loading the boards.';
  await Promise.all([thisWeek(set), lastWeek(set), today(set), events(set).catch(() => { $('lb-events').replaceChildren(el('p', 'The events could not be checked just now.')); })]);
  $('lb-status').textContent = 'The boards are loaded.';
}

if (typeof document !== 'undefined' && $('lb-status')) show().catch((e) => { console.error(e); $('lb-status').textContent = 'The boards could not be loaded. Check your connection, and open this page again.'; });
