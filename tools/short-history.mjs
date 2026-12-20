// The Update History has two pages (web 9.1.39, Russell: "there's no way anyone's gonna read the whole entire thing"):
// - history-full.html: every version in full, newest first. A new version's entry is written there, at the top.
// - history.html: the five newest versions in full (written by this file, between its two markers, whenever
//   tools/stamp-version.mjs runs), then a short section for each group of versions, written by hand: a change players
//   would care about is added to its group's section, in a sentence or two; small fixes are not.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const NEWEST = 5;
const BEGIN = '    <!-- newest: written by tools/short-history.mjs from history-full.html -->\n';
const END = '    <!-- end of newest -->\n';

export function newestEntries(full, n = NEWEST) {
  const main = full.slice(full.indexOf('<main'), full.indexOf('</main>'));
  return main.split(/(?=^    <h2>)/m).slice(1, n + 1).map((e) => e.trimEnd() + '\n').join('\n');
}

export function shortHistory(page, full) {
  const a = page.indexOf(BEGIN); const b = page.indexOf(END);
  if (a < 0 || b < a) throw new Error('history.html has lost its newest markers');
  return page.slice(0, a + BEGIN.length) + newestEntries(full) + page.slice(b);
}

export function writeShortHistory(root) {
  const p = join(root, 'history.html');
  const page = readFileSync(p, 'utf8');
  const out = shortHistory(page, readFileSync(join(root, 'history-full.html'), 'utf8'));
  if (out !== page) writeFileSync(p, out);
}
