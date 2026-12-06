// The Cursed Park's wizard lines as a recording list for tools/voice/record.py (web 8.3.0).
//
//   node tools/cursed/catalog.mjs > /tmp/cursed-catalog.json
//
// Each of the wizard's lines (js/modes/cursedpark.js WIZARD_LINES, chosen by Russell in the selector,
// 5 December 2026), in the voice Russell chose by ear (voice 6 of the samples: bm_lewis), a little slower
// than the usual speed, from the phonemes of Bella's dictionary (js/bella-lexicon.js), under the kind
// 'cast' (the characters' loudness). tools/cursed/pack_lines.py puts them in packs/cursed-voice-*.elpack.
import { toPhonemes, toTokens, sentences, MAX_TOKENS } from '../../js/bella-words.js';
import { WIZARD_LINES, wizardLine, WIZARD_DUEL_LINES, duelLine, WIZARD_VOICE, WIZARD_SPEED } from '../../js/modes/cursedpark.js';

const out = [];
// (8.4.1: and his lines in Wizard, Battle's sub mode, WIZARD_DUEL_LINES.)
const sets = [[WIZARD_LINES, wizardLine], [WIZARD_DUEL_LINES, duelLine]];
for (const [lines, lineOf] of sets) for (const [type, list] of Object.entries(lines)) {
  list.forEach((_, i) => {
    const ln = lineOf(type, i + 1);
    const ph = sentences(ln.text).map((s) => { const r = toPhonemes(s); if (!r.phonemes) throw new Error(`${ln.id}: no pronunciation for ${r.missing.join(', ')}`); return r.phonemes; }).join(' ');
    const ids = toTokens(ph);
    if (ids.length >= MAX_TOKENS) throw new Error('too long: ' + ln.id);
    out.push({ name: 'vc_' + ln.id, id: ln.id, voice: WIZARD_VOICE, speed: WIZARD_SPEED, phonemes: ph, text: ln.text, ids });
  });
}
process.stdout.write(JSON.stringify({ bella: [], guide: [], cast: out }));
