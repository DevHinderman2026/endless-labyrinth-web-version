// The Ship's lines for Bella, as a recording list for tools/voice/record.py and pack_more.py (web 11.0.0).
//   node tools/ship/lines.mjs > /tmp/ship-lines.json
import { toPhonemes, toTokens } from '../../js/bella-words.js';
import { sentencesOf, wordsOfSentence, keyOf } from '../../js/voice-text.js';
import { SH_SUPPLIES, waterWord, handsWord } from '../../js/modes/ship.js';

const texts = new Set(['The wheel.', 'Upper deck.', 'Lower deck.', 'You dropped everything.', 'Knocked down.', 'The ship sank. Forty-five seconds lost.', 'No clock here.',
  'Your hands are empty.', '0 repairs.', '1 repair.', 'repairs.', ...[0, 0.1, 0.25, 0.5, 0.7, 0.9].map(waterWord)]);
const kinds = Object.keys(SH_SUPPLIES);
for (const k of kinds) { texts.add(SH_SUPPLIES[k].took); texts.add(SH_SUPPLIES[k].need); texts.add(handsWord([k])); for (const m of kinds) texts.add(handsWord([k, m])); }
for (const q of [3, 4, 5, 6]) { texts.add(`All ${q} repairs made.`); for (let i = 0; i < q; i++) texts.add(`${i} of ${q} repairs.`); }
const bella = [];
for (const t of [...texts].flatMap(sentencesOf)) {
  const p = wordsOfSentence(t); const ph = toPhonemes(t);
  if (!p || !ph.phonemes) throw new Error(`${t}: ${ph.missing}`);
  bella.push({ name: `s${bella.length}`, voice: 'af_bella', key: keyOf(p.words), end: 1, kind: 'line', text: t, phonemes: ph.phonemes, ids: toTokens(ph.phonemes), from: ['js/modes/ship.js'] });
}
process.stdout.write(JSON.stringify({ bella, guide: [], cast: [] }));
