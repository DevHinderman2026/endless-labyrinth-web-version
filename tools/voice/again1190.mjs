// The list for web 11.9.0's voice pack (voice-bella12): Bella's lines with "ammo" in them, and eighteen before shots, said again.
//   node tools/voice/again1190.mjs <out.json>, then python3 tools/voice/again1190.py <out.json> <model> <voices> <recordings folder>,
//   then pack_more.py with the pack name voice-bella12 and the prefix vb_again_.
// (Russell, 1 January 2027: "when it says ammo, it sometimes just says am". A recording that ends before the next piece of a line
// was cut short: "ammo" lasted an eighth of a second there. He chose, by ear, the o stressed a little, a comma at the end, and a
// touch slower. And eighteen: as it was always said, but in one breath with the shots after it.)
import { readFileSync, writeFileSync } from 'node:fs';
import { toPhonemes, toTokens } from '../../js/bella-words.js';
import { sentencesOf, wordsOfSentence, keyOf } from '../../js/voice-text.js';
const out = []; const have = JSON.parse(readFileSync(new URL('./voice-lines.json', import.meta.url), 'utf8')).bella;
const key = (t) => { const s = sentencesOf(t); return s.map((x) => keyOf(wordsOfSentence(x).words)).join(' '); };
const ids = (ph) => { const r = toTokens(ph); return r.ids || r; };
const add = (text, end, kind, phonemes, more, from) => out.push({ text, key: key(text), end, kind, voice: 'af_bella', phonemes, ids: ids(phonemes), from: [from], ...more });
for (const x of have) {
  if (x.name.startsWith('vb_again_') || !/\bammo\b/i.test(x.text)) continue;
  let ph = toPhonemes(x.text).phonemes.replace(/ˈæmˌ?O/g, 'ˈæmˌO');
  if (/ammo$/i.test(x.text)) ph += ',';
  add(x.text, x.end, x.kind, ph, { speed: 0.92 }, '11.9.0: ammo said again');
}
const why = '11.9.0: eighteen in one breath with the shots';
for (const [t, end] of [['18 shots.', 1], ['18 shots remaining', 0], ['18 shots and', 0], ['18 shots and full health.', 1], ['18 shots, full health and', 0]]) add(t, end, 'line', toPhonemes(t).phonemes, {}, why);
// Eighteen on its own, before anything else: cut from "18 shots left.", the take he chose.
add('eighteen', 0, 'num', toPhonemes('18 shots left.').phonemes, { cut: 'eighteen' }, why);
writeFileSync(process.argv[2], JSON.stringify({ bella: out }, null, 1));
for (const c of out) console.log(c.end, c.kind, JSON.stringify(c.key), c.phonemes);
