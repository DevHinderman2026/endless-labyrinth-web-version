// The Help page (web 1.3.0, Russell's design): the game's whole help menu, built
// from the game's own help (game.js HELP), so the page and the game always match.
// The topics come in the game's order, after the frequently asked questions (in
// help.html itself). Each topic is a button that opens and closes it, with a
// screen reader hint saying what it holds; once open, its subtopics follow, each
// under its own heading. A subtopic with a sound has a Play button, which plays it
// as the game's help does, in the same room. Sounds are read from the packs one at
// a time (packs.js openPacks), or from the game's own copy if it has one.
//
// The wording matches the device, as the game's does: gestures on a phone or
// tablet, keys on a computer (Windows included, which reads the site).

import { HELP, HELP_GROUPS, helpRoomFor } from './game.js';
import { keyWords } from './keywords.js';
import { deviceKind, isComputer } from './device.js';
import { AudioEngine } from './audio.js';
import { openPacks } from './packs.js';
import { makeSounds as makeUltimateSounds } from './modes/ultimate.js';
import { makeFindVoiceSounds } from './modes/findvoice.js';
import { makeMuseumSounds } from './modes/museum.js';
import { makeCursedSounds } from './modes/cursedpark.js';

const $ = (id) => document.getElementById(id);
const kind = deviceKind();
export const KEYBOARD = isComputer(kind) || kind === 'windows';
const words = (t) => (KEYBOARD ? keyWords(t) : t);

export const slug = (s) => String(s).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function el(tag, attrs = {}, children = []) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'text') e.textContent = v;
    else if (v !== null && v !== undefined) e.setAttribute(k, v);
  }
  for (const c of children) e.append(c);
  return e;
}

// A sentence ends with one stop: a title that already ends in ? or ! keeps its own.
const stop = (s) => s.replace(/([?!.])\.$/, '$1');

// The hint for a topic's button, opened or closed.
export function topicHint(name, items, open) {
  if (open) return `Closes the ${name} subtopics.`;
  const n = items.length;
  const demos = items.filter((i) => i.sound).length;
  const what = demos === n ? `${n} sound demo${n === 1 ? '' : 's'}, each with a Play button`
    : `${n} subtopic${n === 1 ? '' : 's'}` + (demos ? `, ${demos} of them with a Play button` : '');
  const span = n > 1 ? `, from ${words(items[0].title)} to ${words(items[n - 1].title)}` : `: ${words(items[0].title)}`;
  return stop(`Opens ${what}${span}.`);
}

function setOpen(section, open) {
  const button = section.querySelector('button.topic-toggle');
  const panel = $(button.getAttribute('aria-controls'));
  const hint = $(button.getAttribute('aria-describedby'));
  button.setAttribute('aria-expanded', open ? 'true' : 'false');
  panel.hidden = !open;
  if (hint.dataset.open) hint.textContent = open ? hint.dataset.close : hint.dataset.open;
}

function isOpen(section) { return section.querySelector('button.topic-toggle').getAttribute('aria-expanded') === 'true'; }

// (8.3.0) A topic's heading level: 2 for a group of one mode (General, Story Mode, Ultimate Mode, Chaos
// Mode, Events), 3 for a mode inside Classic Modes or Dark Modes, under the group's own heading.
function topicSection(name, items, level = 2) {
  const id = 'help-' + slug(name);
  const panelId = id + '-panel';
  const hintId = id + '-hint';
  const button = el('button', { class: 'topic-toggle', type: 'button', 'aria-expanded': 'false', 'aria-controls': panelId, 'aria-describedby': hintId, text: words(name) });
  const closed = topicHint(words(name), items, false);
  const hint = el('span', { id: hintId, class: 'sr-hint', 'data-open': closed, 'data-close': topicHint(words(name), items, true), text: closed });
  const panel = el('div', { id: panelId, class: 'topic-panel' });
  panel.hidden = true;
  const seen = new Set();
  for (const item of items) {
    let sid = slug(name) + '--' + slug(item.title);
    while (seen.has(sid)) sid += '-2';
    seen.add(sid);
    panel.append(el('h' + (level + 1), { id: sid, tabindex: '-1', text: words(item.title) }));
    panel.append(el('p', { text: words(item.desc) }));
    if (item.sound) {
      const play = el('button', { class: 'play', type: 'button', 'aria-describedby': 'play-hint', 'data-sound': item.sound, 'data-section': name, text: `Play: ${words(item.title)}` });
      play.addEventListener('click', () => playDemo(play, name, item));
      panel.append(el('p', {}, [play]));
    }
  }
  const section = el('section', { class: 'help-topic', id }, [el('h' + level, {}, [button]), hint, panel]);
  button.addEventListener('click', () => setOpen(section, !isOpen(section)));
  return section;
}

// ------------------------------------------------------------ the demos
let audio = null;
let ready = null;       // the packs, attached
let current = null;
let watcher = null;
let asked = 0;          // (8.2.12) the Play presses so far: only the latest one's sound plays

function status(text) {
  $('demo-bar').hidden = false;
  $('demo-status').textContent = text;
}

function stopDemo(say = true) {
  if (current) { try { current.stop(); } catch (e) { /* already over */ } }
  current = null;
  clearInterval(watcher);
  watcher = null;
  $('demo-stop').hidden = true;
  if (say) status('Stopped.');
}

async function playDemo(button, section, item) {
  // Sound may start only straight from a press, so the engine is made and woken
  // here, before anything is waited for.
  if (!audio) { audio = new AudioEngine(); audio.unlock(); } else audio.resume();
  stopDemo(false);
  // (8.2.12) A second Play pressed while the first was still being got ready (the first
  // one of a visit reads the packs' lists, which takes a moment) used to play both sounds
  // at once, and Stop stopped only the later one. Now only the latest press plays.
  const mine = ++asked;
  const title = words(item.title);
  status(`Getting ${title} ready.`);
  try {
    if (!ready) ready = openPacks().then((packs) => audio.attach(packs));
    await ready;
    // Ultimate Mode's own tones are made by the game, not read from a pack.
    makeUltimateSounds(audio);
    // Find the Voice's guide and charging creature are made from other recordings
    // (web 6.0.0): made only for their own demos, so no other demo reads their packs.
    if (/^fv_demo_/.test(item.sound)) await makeFindVoiceSounds(audio);
    // (A memory's tune, The Museum's, web 7.2.0.)
    if (item.sound === 'mu_tune_demo') makeMuseumSounds(audio);
    // (10.0.21: the wizard's wave of magic is made by the game too; its demo answered "could not be played".)
    if (item.sound === 'wz_magic_wave') makeCursedSounds(audio);
    const room = helpRoomFor(section);
    if (room) await audio.prepareRoom(room);
    audio.setRoom(room);
    const buf = await audio.prepare(item.sound);
    if (!buf) throw new Error('missing');
    if (mine !== asked) return;         // (8.2.12: another Play has been pressed since)
    current = audio.play(item.sound, { rate: item.rate || 1 });     // (10.2.0: the false wizard's chant, a little lower)
    if (!current) throw new Error('missing');
  } catch (e) {
    ready = null;
    console.warn(e);
    if (mine !== asked) return;         // (8.2.12: the later press says how it went)
    status('That sound could not be played. Check your internet connection and try again.');
    return;
  }
  const voice = current;
  status(`Playing: ${title}.`);
  $('demo-stop').hidden = false;
  watcher = setInterval(() => {
    if (voice !== current) return;
    if (!audio.live.has(voice)) { current = null; clearInterval(watcher); watcher = null; $('demo-stop').hidden = true; status(`Finished: ${title}.`); }
  }, 250);
}

// ------------------------------------------------------------ the page
export function buildHelp() {
  const topics = $('topics');
  // (8.3.0) Grouped as the game's help and its main menu are: a group of several modes is a heading of
  // its own (Classic Modes, Dark Modes), with each mode's topic under it; each mode's demos are inside
  // its own topic.
  for (const g of HELP_GROUPS) {
    if (g.sections.length === 1) { topics.append(topicSection(g.sections[0][0], g.sections[0][1], 2)); continue; }
    const gid = 'help-group-' + slug(g.name);
    const wrap = el('section', { class: 'help-group', id: gid }, [el('h2', { text: `${g.name} (${g.sections.length} modes)` })]);
    for (const [name, items] of g.sections) wrap.append(topicSection(name, items, 3));
    topics.append(wrap);
  }

  // The frequently asked questions, already on the page: its hint's numbers.
  const faqHint = $('faq-hint');
  const qs = [...document.querySelectorAll('#faq-panel h3')].map((h) => h.textContent);
  const fill = (t) => stop(t.replace('{n}', qs.length).replace('{first}', qs[0]).replace('{last}', qs[qs.length - 1]));
  faqHint.dataset.open = fill(faqHint.dataset.open);
  faqHint.textContent = faqHint.dataset.open;
  const faq = $('faq');
  faq.querySelector('button.topic-toggle').addEventListener('click', () => setOpen(faq, !isOpen(faq)));

  // Open every topic, or close them all.
  const all = $('open-all');
  const allHint = $('open-all-hint');
  const openHint = allHint.textContent;
  all.addEventListener('click', () => {
    const sections = [...document.querySelectorAll('section.help-topic')];
    const open = !sections.every(isOpen);
    for (const s of sections) setOpen(s, open);
    all.textContent = open ? 'Close every topic' : 'Open every topic';
    allHint.textContent = open ? 'Closes every topic, back to the list of topics.' : openHint;
  });
  $('demo-stop').addEventListener('click', () => stopDemo(true));

  // A link to a topic or a subtopic (help.html#faq, or the old FAQ page) opens it.
  const go = () => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (!id) return;
    const target = document.getElementById(id);
    if (!target) return;
    const section = target.closest('section.help-topic');
    if (section && !isOpen(section)) setOpen(section, true);
    const focus = target.matches('section') ? target.querySelector('button.topic-toggle') : target;
    if (/^H[34]$/.test(focus.tagName) && !focus.hasAttribute('tabindex')) focus.setAttribute('tabindex', '-1');
    focus.focus();
    target.scrollIntoView();
  };
  window.addEventListener('hashchange', go);
  go();
  setupSearch(go);
}

// ------------------------------------------------------------ search (8.5.7)
// Every subtopic on the page, the frequently asked questions included, by its heading and the words
// under it. Typing lists the matches below the box (every word typed must appear), titles first;
// choosing one opens its topic and moves to it, as a link to it does.
const SEARCH_MOST = 30;
function setupSearch(go) {
  const box = $('help-search');
  if (!box) return;
  const index = [];
  for (const h of document.querySelectorAll('#topics .topic-panel h3[id], #topics .topic-panel h4[id]')) {
    const section = h.closest('section.help-topic');
    const where = section ? section.querySelector('button.topic-toggle').textContent : '';
    let text = ''; let n = h.nextElementSibling;
    while (n && !/^H[2-4]$/.test(n.tagName)) { text += ' ' + n.textContent; n = n.nextElementSibling; }
    index.push({ id: h.id, title: h.textContent, where, title_l: h.textContent.toLowerCase(), text_l: text.toLowerCase() });
  }
  const count = $('help-search-count');
  const results = $('help-search-results');
  let timer = null;
  const run = () => {
    const words = box.value.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
    results.replaceChildren();
    if (!words.length) { count.textContent = ''; return; }
    const hits = index.filter((e) => words.every((w) => e.title_l.includes(w) || e.text_l.includes(w)))
      .map((e) => ({ e, score: words.filter((w) => e.title_l.includes(w)).length }))
      .sort((a, b) => b.score - a.score);
    count.textContent = hits.length ? `${hits.length} ${hits.length === 1 ? 'topic' : 'topics'} found${hits.length > SEARCH_MOST ? `; the first ${SEARCH_MOST} are listed` : ''}.` : 'No topics found. Try another word.';
    for (const { e } of hits.slice(0, SEARCH_MOST)) {
      const a = el('a', { href: '#' + e.id, text: e.where && e.where !== e.title ? `${e.title}, in ${e.where}` : e.title });
      // The same topic chosen twice: the address does not change, so it is opened here.
      a.addEventListener('click', () => { if (location.hash === '#' + e.id) setTimeout(go, 0); });
      results.append(el('li', {}, [a]));
    }
  };
  box.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 350); });
  box.addEventListener('search', run);
}

if (typeof document !== 'undefined' && document.getElementById('topics')) buildHelp();
