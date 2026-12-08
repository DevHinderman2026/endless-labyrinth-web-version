// The Chat page (web 8.7.0, Russell's design, 8 December 2026): the site's own public chat.
//
// Built for the site itself, and for screen readers first, after a ready-made chat service proved
// unusable with one (8.6.0, removed in 8.6.1: its buttons had no names). Everything a visitor
// touches here is this page's own, with real labels; the messages live in a small program of the
// site's on Cloudflare (chat-worker/), whose address is in js/chat-config.js.
//
// - No accounts, no usernames, no private messages. The chat gives each browser a friendly name.
// - The announcements are read as the page opens (one request, nothing stored). Messages are read,
//   and anything is sent, only after the visitor has pressed the button that says they are 13 or
//   older and accept the rules.
// - New messages are added to a log that a screen reader reads as they arrive (role="log"); a
//   checkbox turns that off. Filling the log at first, or afresh, is done quietly.
// - Every refusal comes back from Cloudflare with words to say (too fast, a link, a word not
//   allowed), put in a status line under the message box.
// - The developer signs in with a passphrase that only Cloudflare can check. Signed in, his messages
//   are marked "Russell Hinderman, the developer", and he has tools: remove a message, mute a person,
//   post or remove an announcement, close or open the chat, blocked words.
// - Messages are shown as plain text only, never as page code.
// - (8.8.0, Russell) Pause: for a time he chooses or until he resumes, with a notice, the messages
//   hidden if he wishes. How long messages are kept: one hour to thirty days. Announcements: a
//   heading, words, a link, an end date; edited, pinned, moved up and down, removed.

import { chatApi } from './chat-config.js';

const $ = (id) => document.getElementById(id);
const API = chatApi();
const ID_KEY = 'el-chat-id';            // this browser's random identifier (made when the chat is first opened)
const DEV_KEY = 'el-chat-dev';          // the developer's passphrase, on the developer's own device only
export const DEV_LABEL = 'Russell Hinderman, the developer';
const POLL_MS = 5000;                   // how often new messages are asked for
const POLL_SLOW_MS = 12000;             // ... once nothing new has come for QUIET_MS
const QUIET_MS = 3 * 60 * 1000;
const POLL_DOWN_MS = 15000;             // ... while the chat cannot be reached
const SHOWN_MAX = 150;                  // the most messages kept on the page

const st = {
  open: false, joined: false, since: 0, rev: 0, name: '', ids: new Set(), timer: null, lastNew: 0, down: false,
  devKey: '', asDev: false, busy: false, chatOpen: true,
};

function el(tag, text, attrs = {}) {
  const e = document.createElement(tag);
  if (text !== undefined && text !== null) e.textContent = text;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}
const say = (id, text) => { const e = $(id); if (e) e.textContent = text; };
function store(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* kept for this visit only */ } }
function stored(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }

function deviceId() {
  if (st.memId) return st.memId;
  let id = stored(ID_KEY);
  if (!/^[A-Za-z0-9-]{16,64}$/.test(id)) {
    id = (crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join(''));
    store(ID_KEY, id);
  }
  st.memId = id;       // (kept for the visit even where the browser will not store it)
  return id;
}

// One request to the chat. Returns the answer's body, or { ok: false, why: 'down', say } if it
// could not be reached. (Sent as plain text, so the browser asks no question of its own first.)
async function ask(path, body) {
  try {
    const r = await fetch(API + path, body === undefined ? { cache: 'no-store' }
      : { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body), cache: 'no-store' });
    const out = await r.json();
    return out && typeof out === 'object' ? out : { ok: false, why: 'down', say: 'The chat gave an answer that could not be read.' };
  } catch (e) {
    return { ok: false, why: 'down', say: 'The chat cannot be reached at the moment. Check your connection.' };
  }
}

// What the chat sends a reader: the developer reads through his tools, so he sees the messages even
// while they are hidden from everyone else.
const readChat = (since) => (st.devKey ? ask('/dev', { key: st.devKey, action: 'read', since }) : ask(`/chat?since=${since}`));

// ------------------------------------------------------------------ times
export function timeWords(t, now = Date.now()) {
  const d = new Date(t); const n = new Date(now);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (d.toDateString() === n.toDateString()) return time;
  if (now - t < 6 * 86400e3) return `${d.toLocaleDateString([], { weekday: 'long' })} at ${time}`;
  return `${d.toLocaleDateString([], { month: 'long', day: 'numeric' })} at ${time}`;
}
const dateWords = (t) => new Date(t).toLocaleDateString([], { year: 'numeric', month: 'long', day: 'numeric' });

// ------------------------------------------------------------------ announcements
function showAnnouncements(list) {
  const box = $('ann-list');
  if (!box || !Array.isArray(list)) return;
  st.annList = list;
  if (!list.length) {
    if (st.annFromChat) box.replaceChildren(el('p', 'No announcements at the moment.'));
    return;                     // (nothing from the chat yet: the page's own words stay)
  }
  st.annFromChat = true;
  box.replaceChildren();
  list.forEach((a, i) => {
    const title = a.head || dateWords(a.t);
    box.append(el('h3', title));
    const when = [`Posted ${dateWords(a.t)}`];
    if (a.edited) when.push(`updated ${dateWords(a.edited)}`);
    if (a.pinned) when.unshift('Pinned');
    if (a.ends) when.push(`until ${dateWords(a.ends)}`);
    box.append(el('p', when.join(', ') + '.', { class: 'ann-when' }));
    for (const para of String(a.text).split('\n')) if (para.trim()) box.append(el('p', para));
    if (a.link) {
      const p = el('p');
      p.append(el('a', a.linkWords || 'Read more', { href: a.link }));
      box.append(p);
    }
    if (st.devKey) {
      const tools = el('p', null, { class: 'ann-tools' });
      const add = (words, label, what, done) => {
        const b = el('button', words, { type: 'button', class: 'button small', 'aria-label': `${label}: ${title}` });
        b.addEventListener('click', what || (() => devDo(done[0], done[1])));
        tools.append(b, ' ');
      };
      add('Edit', 'Edit announcement', () => annEdit(a));
      if (i > 0 && list[i - 1].pinned === a.pinned) add('Move up', 'Move up announcement', null, [{ action: 'up', id: a.id }, 'Moved up.']);
      if (i < list.length - 1 && list[i + 1].pinned === a.pinned) add('Move down', 'Move down announcement', null, [{ action: 'down', id: a.id }, 'Moved down.']);
      add(a.pinned ? 'Unpin' : 'Pin to the top', a.pinned ? 'Unpin announcement' : 'Pin to the top announcement', null, [{ action: a.pinned ? 'unpin' : 'pin', id: a.id }, a.pinned ? 'Unpinned.' : 'Pinned to the top.']);
      add('Remove', 'Remove announcement', null, [{ action: 'unannounce', id: a.id }, 'Announcement removed.']);
      box.append(tools);
    }
  });
}

// The announcement form, filled with one already posted, to change it.
function annEdit(a) {
  st.editing = a.id;
  $('dev-ann-head').value = a.head || '';
  $('dev-ann').value = a.text || '';
  $('dev-ann-link').value = a.link || '';
  $('dev-ann-link-words').value = a.linkWords || '';
  $('dev-ann-ends').value = '0';
  $('dev-ann-date').value = a.ends ? new Date(a.ends).toISOString().slice(0, 10) : '';
  $('dev-ann-submit').textContent = 'Save the changes';
  $('dev-ann-cancel').hidden = false;
  say('dev-ann-mode', `Editing: ${a.head || dateWords(a.t)}.`);
  $('dev-ann-heading').focus();
}

function annReset() {
  st.editing = 0;
  for (const id of ['dev-ann-head', 'dev-ann', 'dev-ann-link', 'dev-ann-link-words', 'dev-ann-date']) $(id).value = '';
  $('dev-ann-ends').value = '0';
  $('dev-ann-submit').textContent = 'Post the announcement';
  $('dev-ann-cancel').hidden = true;
  say('dev-ann-mode', '');
}

// When the announcement ends, as the form says: a date (the end of that day, here), or a number of
// days from now, or never (0).
function annEnds() {
  const date = $('dev-ann-date').value;
  if (date) { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d, 23, 59, 59).getTime(); }
  const days = Number($('dev-ann-ends').value) || 0;
  return days ? Date.now() + days * 86400e3 : 0;
}

// ------------------------------------------------------------------ the log
function messageNode(m) {
  const p = el('p', null, { class: m.dev ? 'msg dev' : 'msg', 'data-id': String(m.id) });
  p.append(el('span', m.dev ? DEV_LABEL : m.name, { class: 'who' }));
  p.append(el('span', `, ${timeWords(m.t)}: `, { class: 'when' }));
  p.append(el('span', m.text, { class: 'what' }));
  if (st.devKey) {
    const who = m.dev ? 'your own message' : `message from ${m.name}`;
    const rm = el('button', 'Remove', { type: 'button', class: 'button small', 'aria-label': `Remove ${who}` });
    rm.addEventListener('click', () => devDo({ action: 'delete', id: m.id }, 'Message removed.'));
    p.append(' ', rm);
    if (!m.dev) {
      const mute = el('button', 'Mute', { type: 'button', class: 'button small', 'aria-label': `Mute ${m.name} and remove everything they said` });
      mute.addEventListener('click', () => devDo({ action: 'mute', id: m.id }, `${m.name} is muted, and their messages are removed.`));
      p.append(' ', mute);
    }
  }
  return p;
}

// Whether the log reads new messages aloud: the visitor's choice, and never while it is being filled.
function setLive(on) { $('chat-log').setAttribute('aria-live', on && $('chat-aloud').checked ? 'polite' : 'off'); }

function addMessages(list, quiet) {
  const log = $('chat-log');
  const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
  let added = 0;
  for (const m of list) {
    if (st.ids.has(m.id)) continue;
    st.ids.add(m.id);
    st.since = Math.max(st.since, m.id);
    log.append(messageNode(m));
    added += 1;
  }
  while (log.children.length > SHOWN_MAX) { st.ids.delete(Number(log.firstElementChild.dataset.id)); log.firstElementChild.remove(); }
  const empty = $('chat-empty');
  if (empty) empty.hidden = log.children.length > 0;
  if (added && (atEnd || quiet)) log.scrollTop = log.scrollHeight;
  if (added) st.lastNew = Date.now();
  return added;
}

function showState(body) {
  if (typeof body.rev === 'number') st.rev = body.rev;
  if (typeof body.open !== 'boolean') return;
  st.chatOpen = body.open;
  st.hidden = !!body.hidden;
  const can = body.open || !!st.devKey;
  $('chat-text').disabled = !can;
  $('chat-send').disabled = !can;
  let notice = '';
  if (!body.open) {
    if (!body.paused) notice = body.notice || 'The chat is not open yet.';
    else {
      notice = `The chat is paused${body.until ? ` until ${timeWords(body.until)}` : ''}.`;
      if (body.notice) notice += ` ${body.notice}`;
      if (body.hidden) notice += st.devKey ? ' The messages are hidden from everyone but you.' : ' The messages are hidden until it resumes.';
    }
    notice += st.devKey ? ' You can still post as the developer.' : body.hidden ? '' : ' You can read, but not post.';
  }
  if ($('chat-notice').textContent !== notice) say('chat-notice', notice);
  if (body.keepWords && $('chat-keep')) say('chat-keep', `Messages are kept for ${body.keepWords}.`);
  if ($('dev-state')) {
    say('dev-state', body.open ? 'The chat is open to everyone.'
      : `The chat is paused${body.until ? ` until ${timeWords(body.until)}` : ' until you resume it'}${body.hidden ? ', with the messages hidden from everyone but you' : ''}.`);
  }
  if ($('dev-keep-state') && body.keepWords) say('dev-keep-state', `Messages are kept for ${body.keepWords}.`);
  if ($('dev-keep') && typeof body.keep === 'number' && !st.keepTouched) $('dev-keep').value = String(body.keep);
  const empty = $('chat-empty');
  if (empty) empty.textContent = body.hidden && !st.devKey ? 'The messages are hidden while the chat is paused.' : 'No messages yet. Be the first to say hello.';
}

// Everything read afresh, quietly (at first, and whenever the developer has changed something).
async function refill(announce) {
  const body = await readChat(0);
  if (!body.ok) { st.down = true; say('chat-result', body.say); return false; }
  st.down = false;
  setLive(false);
  $('chat-log').replaceChildren();
  st.ids.clear(); st.since = 0;
  const n = addMessages(body.messages || [], true);
  showState(body);
  showAnnouncements(body.announcements);
  setTimeout(() => setLive(true), 600);
  if (announce) say('chat-result', st.hidden && !st.devKey ? 'The messages are hidden while the chat is paused.' : n ? `${n} ${n === 1 ? 'message' : 'messages'} so far. The newest is last.` : 'No messages yet. Be the first to say hello.');
  return true;
}

async function poll() {
  if (!st.joined || document.hidden) return;
  const body = await readChat(st.since);
  if (!st.joined) return;
  if (!body.ok) {
    if (!st.down) say('chat-result', body.say + ' Trying again.');
    st.down = true;
  } else {
    if (st.down) say('chat-result', 'The chat is back.');
    st.down = false;
    if (st.rev && body.rev !== st.rev) await refill(false);
    else { addMessages(body.messages || [], false); showState(body); showAnnouncements(body.announcements); }
  }
  schedule();
}

function schedule() {
  clearTimeout(st.timer);
  if (!st.joined || document.hidden) return;
  const wait = st.down ? POLL_DOWN_MS : (Date.now() - st.lastNew > QUIET_MS ? POLL_SLOW_MS : POLL_MS);
  st.timer = setTimeout(poll, wait);
}

// ------------------------------------------------------------------ joining and leaving
async function join() {
  if (st.joined || st.busy) return;
  st.busy = true;
  $('chat-open').disabled = true;
  say('chat-status', 'Opening the chat.');
  const hello = await ask('/hello', { d: deviceId() });
  st.busy = false;
  if (!hello.ok) { $('chat-open').disabled = false; say('chat-status', hello.say || 'The chat could not be opened.'); return; }
  st.name = hello.name;
  st.joined = true;
  st.lastNew = Date.now();
  $('chat-area').hidden = false;
  say('chat-you', st.devKey ? `You are signed in as ${DEV_LABEL}.` : `In this chat you are ${st.name}. The chat chose the name: nobody types one.`);
  say('chat-status', 'The chat is open, under the heading The chat.');
  await refill(true);
  $('chat-heading').focus();
  schedule();
}

function leave() {
  st.joined = false;
  clearTimeout(st.timer);
  $('chat-area').hidden = true;
  $('chat-open').disabled = false;
  say('chat-status', 'You have left the chat.');
  $('chat-open').focus();
}

async function send(e) {
  e.preventDefault();
  if (st.busy) return;
  const box = $('chat-text');
  const text = box.value.trim();
  if (!text) { say('chat-result', 'Type a message first.'); box.focus(); return; }
  st.busy = true;
  $('chat-send').disabled = true;
  const body = { d: deviceId(), text };
  if (st.devKey && $('dev-as').checked) body.key = st.devKey;
  const out = await ask('/say', body);
  st.busy = false;
  $('chat-send').disabled = !(st.chatOpen || st.devKey);
  if (out.ok) {
    box.value = '';
    say('chat-result', '');
    addMessages([out.message], false);
    st.lastNew = Date.now();
    schedule();
  } else {
    // (Emptied first, so the same words are said again if the same thing is refused twice.)
    say('chat-result', '');
    setTimeout(() => say('chat-result', out.say || 'That could not be sent.'), 50);
    if (out.why === 'key') devSignedOut('Your developer passphrase was not accepted. Sign in again.');
  }
  box.focus();
}

// ------------------------------------------------------------------ the developer
function devShow() {
  const on = !!st.devKey;
  $('dev-tools').hidden = !on;
  $('dev-form').hidden = on;
  if (st.joined) say('chat-you', on ? `You are signed in as ${DEV_LABEL}.` : `In this chat you are ${st.name}. The chat chose the name: nobody types one.`);
}

function devSignedOut(words) {
  st.devKey = '';
  store(DEV_KEY, null);
  devShow();
  say('dev-status', words);
  if (st.joined) refill(false);
}

function showWords(list) {
  if (Array.isArray(list)) say('dev-words', list.length ? `Blocked words you have added: ${list.join(', ')}.` : 'You have added no blocked words. The chat blocks swearing and slurs by itself.');
}

async function devDo(what, done) {
  if (!st.devKey) return null;
  const out = await ask('/dev', { key: st.devKey, ...what });
  if (!out.ok) {
    if (out.why === 'key') devSignedOut('Your developer passphrase was not accepted. Sign in again.');
    else say('dev-status', out.say || 'That could not be done.');
    return null;
  }
  say('dev-status', done || '');
  showState(out);
  showWords(out.words);
  showAnnouncements(out.announcements);
  if (!['check', 'word_add', 'word_remove', 'unmute', 'keep'].includes(what.action) || st.joined) {
    if (st.joined) await refill(false); else await loadNews();
  }
  return out;
}

async function devSignIn(e) {
  e.preventDefault();
  const key = $('dev-key').value;
  if (!key) { say('dev-status', 'Type the developer passphrase first.'); return; }
  say('dev-status', 'Checking.');
  const out = await ask('/dev', { key, action: 'check' });
  if (!out.ok) { say('dev-status', out.say || 'That could not be checked.'); return; }
  st.devKey = key;
  store(DEV_KEY, key);
  $('dev-key').value = '';
  devShow();
  showState(out);
  showWords(out.words);
  say('dev-status', `Signed in as ${DEV_LABEL}. Your messages are now marked as the developer's, and each message has Remove and Mute buttons.`);
  if (st.joined) await refill(false); else await loadNews();
  $('dev-tools-heading').focus();
}

async function loadNews() {
  const body = await ask('/news');
  if (body.ok) { showAnnouncements(body.announcements); if (typeof body.rev === 'number' && !st.joined) st.rev = body.rev; if ($('dev-state') && typeof body.open === 'boolean') showState({ ...body, rev: st.joined ? st.rev : body.rev }); }
  return body;
}

// ------------------------------------------------------------------ the page
function start() {
  if (!API) {
    // Not switched on: the page says so and contacts nothing.
    say('chat-status', 'The chat is not switched on yet. It will open here soon.');
    $('chat-open').disabled = true;
    $('dev-section').hidden = true;
    return;
  }
  $('chat-open').addEventListener('click', join);
  $('chat-leave').addEventListener('click', leave);
  $('chat-form').addEventListener('submit', send);
  $('chat-aloud').addEventListener('change', () => { setLive(true); say('chat-result', $('chat-aloud').checked ? 'New messages will be read aloud as they arrive.' : 'New messages will not be read aloud. Read the log yourself when you wish.'); });
  $('dev-form').addEventListener('submit', devSignIn);
  $('dev-out').addEventListener('click', () => devSignedOut('Signed out. This device no longer holds the passphrase.'));
  $('dev-ann-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = $('dev-ann').value.trim();
    if (!text) { say('dev-status', 'Type the announcement first.'); $('dev-ann').focus(); return; }
    const what = { action: st.editing ? 'edit' : 'announce', id: st.editing, text, head: $('dev-ann-head').value, link: $('dev-ann-link').value.trim(), linkWords: $('dev-ann-link-words').value, ends: annEnds() };
    if (await devDo(what, st.editing ? 'Announcement changed.' : 'Announcement posted. It stays at the top of this page until you remove it, or until the end you gave it.')) annReset();
  });
  $('dev-ann-cancel').addEventListener('click', () => { annReset(); say('dev-status', 'Editing cancelled.'); $('dev-ann-head').focus(); });
  $('dev-pause').addEventListener('click', () => {
    const minutes = Number($('dev-pause-for').value) || 0;
    const words = $('dev-pause-for').selectedOptions[0].textContent;
    devDo({ action: 'pause', notice: $('dev-notice').value, hide: $('dev-hide').checked, minutes }, `The chat is paused ${minutes ? `for ${words}` : 'until you resume it'}. Only you can post.`);
  });
  $('dev-resume').addEventListener('click', () => devDo({ action: 'resume' }, 'The chat is open again.'));
  $('dev-keep').addEventListener('change', () => { st.keepTouched = true; });
  $('dev-keep-save').addEventListener('click', async () => {
    const ms = Number($('dev-keep').value);
    if (await devDo({ action: 'keep', ms }, `Messages are now kept for ${$('dev-keep').selectedOptions[0].textContent}. Older ones are deleted.`)) st.keepTouched = false;
  });
  $('dev-word-add').addEventListener('click', async () => { if (await devDo({ action: 'word_add', word: $('dev-word').value }, 'Word blocked.')) $('dev-word').value = ''; });
  $('dev-word-remove').addEventListener('click', async () => { if (await devDo({ action: 'word_remove', word: $('dev-word').value }, 'Word no longer blocked.')) $('dev-word').value = ''; });
  $('dev-unmute').addEventListener('click', () => devDo({ action: 'unmute' }, 'Everyone you had muted can post again.'));
  $('dev-clear').addEventListener('click', () => devDo({ action: 'clear' }, 'Every message is removed.'));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && st.joined) poll(); else clearTimeout(st.timer); });

  // The developer's own device: signed in again by itself, if the passphrase still holds.
  const kept = stored(DEV_KEY);
  if (kept) {
    st.devKey = kept;
    devShow();
    ask('/dev', { key: kept, action: 'check' }).then((out) => {
      if (out.ok) { showState(out); showWords(out.words); loadNews(); } else if (out.why === 'key') devSignedOut('Your developer passphrase is no longer accepted. Sign in again.');
    });
  } else loadNews();
}

if (typeof document !== 'undefined' && $('chat-open')) start();
