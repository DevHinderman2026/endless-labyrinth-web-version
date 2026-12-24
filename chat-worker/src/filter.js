// What a guest may post in the Endless Labyrinth chat (web 8.7.0). Checked on Cloudflare's side,
// where a visitor cannot switch it off. The developer's own messages are not filtered.
//
// Refused, each with words the page says aloud:
// - nothing at all, or more than TEXT_MAX characters;
// - links and web addresses (no advertising, nothing to be led away to);
// - personal details that have a shape: email addresses and telephone numbers (Rule 3 of the chat:
//   keep personal details out of it; this catches the ones a program can recognise);
// - swearing and slurs, also when spelt with digits or stretched letters, and any word the
//   developer has added from the Chat page.

export const TEXT_MAX = 300;

// Found anywhere inside a word.
const STEMS = ['fuck', 'shit', 'bitch', 'nigger', 'nigga', 'faggot', 'whore', 'slut', 'asshole', 'bastard', 'piss',
  'porn', 'rapist', 'retard', 'wanker', 'twat', 'dickhead', 'motherf', 'jackass', 'dumbass', 'bullsh', 'blowjob', 'handjob'];
// Only as a whole word (each is also part of innocent words: class, cockpit, grape, Essex, hello).
const WORDS = ['ass', 'arse', 'dick', 'dicks', 'cock', 'cocks', 'cunt', 'cunts', 'fag', 'fags', 'rape', 'raped', 'sex', 'sexy', 'penis', 'vagina',
  'niga', 'nigas', 'fagot', 'fagots', 'ashole',       // (10.0.22: spelt with one letter where the word has two)
  'boob', 'boobs', 'tit', 'tits', 'kys', 'wtf', 'stfu', 'cum', 'anal', 'nude', 'nudes', 'horny', 'pussy', 'damn', 'goddamn', 'crap', 'hell'];
// Found even when its letters are spaced or dotted apart.
const SPACED = ['fuck', 'nigger', 'nigga'];

// Innocent words that have a stem in them (9.1.48: "pistol", the weapon of The Cursed Park and Wizard, was refused as swearing).
const INNOCENT = new Set(['pistol', 'pistols', 'epistle', 'episode', 'episodes', 'episodic', 'therapist', 'therapists', 'physiotherapist', 'psychotherapist',
  'saltwater', 'sweetwater', 'meltwater', 'wristwatch', 'wristwatches', 'nightwatch', 'nightwatchman', 'nightwatchmen', 'nigeria', 'nigerian', 'nigerians', 'niger',
  'snigger', 'sniggers', 'sniggered', 'sniggering', 'shiitake', 'shiitakes', 'retardant', 'retardants']);

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i' };
// A stem as it is looked for: any of its letters may be stretched, and a letter it doubles must be doubled. (10.0.22, the bug
// hunt: everything used to be drawn in to single letters first, so "piss" was "pis" and refused pistachio, piston, Pisces
// and episcopal.)
const stemOf = (w) => new RegExp(w.replace(/([a-z])(\1?)/g, (m, c, two) => (two ? c + c + '+' : c + '+')));
const STEM_SHAPES = STEMS.map(stemOf);
const squeeze = (w) => w.replace(/([a-z])\1+/g, '$1');     // every run of one letter drawn in to one

// The words of a message as they are compared: lower case; inside a word that has letters, the
// digits and signs that stand for letters put back (sh1t, a55, b!tch; a number by itself, such as a
// score of 455 or a time of 2:45, is not a word and is left out); a letter stretched to three or
// more drawn in to two (fuuuuck, asss).
export function wordsOf(text) {
  const out = [];
  for (let chunk of String(text).toLowerCase().split(/\s+/)) {
    chunk = chunk.replace(/^[^a-z0-9@$]+|[^a-z0-9$]+$/g, '');
    if (!/[a-z]/.test(chunk)) continue;
    if (/[013457@$!]/.test(chunk)) chunk = chunk.replace(/[013457@$!]/g, (c) => LEET[c] || c);
    for (const t of chunk.replace(/([a-z])\1{2,}/g, '$1$1').split(/[^a-z]+/)) if (t) out.push(t);
  }
  return out;
}

export function hasBadWord(text, extra = []) {
  const tokens = wordsOf(text);
  const words = new Set([...WORDS, ...extra.flatMap((w) => wordsOf(w))]);
  // A stretched word with no doubled letter of its own (diiick): compared drawn in. Words that do
  // have one (ass, boob) are compared as they are, or "as" would be "ass".
  const plainWords = new Set([...words].filter((w) => squeeze(w) === w));
  for (const t of tokens) {
    if (INNOCENT.has(t) && !words.has(t)) continue;     // (unless the developer has added that very word)
    const s = squeeze(t);
    if (words.has(t) || (s !== t && plainWords.has(s))) return true;
    for (const stem of STEM_SHAPES) if (stem.test(t)) return true;
  }
  // Spaced apart: single letters in a row ("f u c k", "f.u.c.k").
  let run = '';
  const runs = [];
  for (const t of tokens) { if (t.length === 1) run += t; else { if (run) runs.push(run); run = ''; } }
  if (run) runs.push(run);
  for (const r of runs) for (const w of SPACED) if (squeeze(r).includes(squeeze(w))) return true;
  return false;
}

const LINK = /(https?:\/\/|www\.|\b[a-z0-9-]{2,}\.(com|net|org|io|gg|ly|co|me|tv|info|xyz|app|dev|uk|us|ca|de|fr|ru|cn|biz|online|site|link|chat)\b)/i;
const EMAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i;
const DATE_OR_VERSION = /(?<![\d.+-])(?:(?:19|20)\d\d-\d{1,2}-\d{1,2}|(?:19|20)\d\d\.\d{1,2}\.\d{1,2}|\d{1,2}-\d{1,2}-(?:19|20)\d\d|\d{1,2}\.\d{1,2}\.(?:19|20)\d\d|\d{1,2}\.\d{1,2}\.\d{1,2})(?![.-]?\d)/g;
const PHONE = /[+(]?\d(?:[\s().+-]*\d){6,}/g;
// (10.0.22, Russell, 24 December 2026: "Allow scores of four digits only") A row of numbers of exactly four digits each, with
// spaces between them (1250 1430 1620), is scores. Anything else of seven digits or more is still taken for a telephone number.
const SCORES = /^\d{4}(?:[.-]*\s[\s.-]*\d{4})+$/;
const hasPhone = (text) => (text.match(PHONE) || []).some((m) => !SCORES.test(m));

// The message as it will be kept (spaces tidied), or why it is refused.
export function checkMessage(raw, extra = []) {
  // (Control characters and the marks that reverse or hide text are taken out.)
  const text = String(raw == null ? '' : raw).replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁩﻿]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return { ok: false, why: 'empty', say: 'Type a message first.' };
  if ([...text].length > TEXT_MAX) return { ok: false, why: 'long', say: `That message is too long. Keep it to ${TEXT_MAX} characters.` };
  // (9.1.48: a date, such as 2026-12-22, or a version, such as 9.1.47, is not part of a telephone number.)
  const noDates = text.replace(DATE_OR_VERSION, ' x ');
  if (EMAIL.test(text) || hasPhone(noDates)) return { ok: false, why: 'personal', say: 'Email addresses and phone numbers are not allowed in the chat. Keep personal details out of it.' };
  if (LINK.test(text)) return { ok: false, why: 'link', say: 'Links and web addresses are not allowed in the chat.' };
  if (hasBadWord(text, extra)) return { ok: false, why: 'word', say: 'That message has a word that is not allowed here. Please keep the chat friendly.' };
  return { ok: true, text };
}
