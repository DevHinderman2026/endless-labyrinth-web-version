// Web 8.1.0 (Russell, 26 November 2026): The Abyss's board and its Game Stats are reset
// once on every device, and nothing from before the reset brings them back: not the save
// itself, not another tab still holding the old numbers, not a backup made before it. A
// backup made after the reset brings them back as usual. Every other board, its stats, and
// the Event High Scores are untouched. (8.2.16: Standard's and Chaos's boards are reset too,
// their scores only: their play time and runs are kept. The boards this test keeps "untouched"
// are therefore Battle's and Tower's now. 8.2.21: Tower Mode's board has a reset of its own too, so
// the untouched board here is Island's, and Tower's reset is checked at the end.) Run with the site served:
//   node --import ./tests/github-stub.mjs tests/web810.mjs http://localhost:8765
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8765';
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures += 1; };

const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/backups.html');

const OLD = {
  format: 2, scores: { battle: 9, abyss: 74, edge: 3, island: 410, standard: 12, chaos: 310, tower: 40 }, settings: { speechRate: 2 }, resetAt: 1795287600000,
  stats: { time: { battle: 100, abyss: 3000, edge: 60, island: 900, standard: 700, chaos: 800, tower: 250 }, runs: { battle: 4, abyss: 31, edge: 2, island: 5, standard: 6, chaos: 7, tower: 3 } },
};
const EVENTS = { total: 0, events: { 'pumpkin-hunt-2026': { name: 'Pumpkin Hunt', best: 40, runs: 3, unit: 'point' } } };

const r = await page.evaluate(async ({ OLD, EVENTS }) => {
  const S = await import('./js/storage.js');
  const B = await import('./js/backup.js');
  const ST = await import('./js/stats.js');
  const KEY = S.KEY; const out = {};
  const put = (g) => localStorage.setItem(KEY, JSON.stringify(g));
  const get = () => JSON.parse(localStorage.getItem(KEY));
  localStorage.setItem('endless-labyrinth-web-event-scores', JSON.stringify(EVENTS));
  out.mark = S.BOARD_RESETS.abyss;
  // The stats page, before the game is opened on 8.1.0: The Abyss already shows none.
  put(OLD);
  const pv = ST.readPlay(); out.page = [pv.scores.abyss || 0, pv.stats.time.abyss, pv.stats.runs.abyss, pv.scores.island, pv.stats.time.island];
  out.page816 = [pv.scores.standard || 0, pv.scores.chaos || 0, pv.stats.time.standard, pv.stats.runs.standard, pv.stats.time.chaos, pv.stats.runs.chaos];
  out.page8221 = [pv.scores.tower || 0, pv.stats.time.tower, pv.stats.runs.tower];
  // An old backup, made before the reset.
  const oldBackup = await B.readBackup(await B.makeBackup({ game: OLD, events: EVENTS }));
  // The save, opened on 8.1.0: The Abyss reset, nothing else.
  const s1 = new S.Store();
  const g1 = get();
  out.load = { scores: { ...s1.scores }, abyssTime: s1.stats.time.abyss, abyssRuns: s1.stats.runs.abyss, islandTime: s1.stats.time.island, edgeRuns: s1.stats.runs.edge, mark: (g1.boardResets || {}).abyss, saved: g1.scores.abyss };
  // (8.2.16) Standard and Chaos: the scores reset, the play time and the runs kept.
  out.load816 = { standard: s1.scores.standard, chaos: s1.scores.chaos, stats: [s1.stats.time.standard, s1.stats.runs.standard, s1.stats.time.chaos, s1.stats.runs.chaos],
    marks: [(g1.boardResets || {}).standard, (g1.boardResets || {}).chaos], want: [S.BOARD_RESETS.standard, S.BOARD_RESETS.chaos], saved: [g1.scores.standard, g1.scores.chaos] };
  // (8.2.21) Tower Mode: the score reset, the play time and the runs kept.
  out.load8221 = { tower: s1.scores.tower, stats: [s1.stats.time.tower, s1.stats.runs.tower], mark: (g1.boardResets || {}).tower, want: S.BOARD_RESETS.tower, saved: g1.scores.tower };
  s1.update('standard', 4); s1.update('chaos', 120); s1.update('tower', 6);
  // A new Abyss best after the reset is kept, and opening again does not reset it.
  s1.update('abyss', 12); s1.runStarted('abyss');
  const s2 = new S.Store();
  out.again = [s2.scores.abyss, s2.stats.runs.abyss];
  out.again816 = [s2.scores.standard, s2.scores.chaos];
  out.again8221 = s2.scores.tower;
  // Another tab, still on the old game, writes the old numbers back: this copy takes none of The Abyss's.
  put({ ...OLD, scores: { ...OLD.scores, island: 500 } });
  s2.refresh();
  out.tab = [s2.scores.abyss, s2.stats.time.abyss, s2.stats.runs.abyss, s2.scores.island, s2.stats.time.island];
  out.tab816 = [s2.scores.standard, s2.scores.chaos, s2.stats.time.standard, s2.stats.runs.chaos];
  out.tab8221 = [s2.scores.tower, s2.stats.time.tower, s2.stats.runs.tower];
  s2.save();
  // Backups: the old one, combined and replaced, brings everything back but The Abyss.
  const mine = { game: get(), events: EVENTS };
  const comb = B.combine(mine, oldBackup);
  out.combine = [comb.game.scores.abyss, comb.game.stats.time.abyss, comb.game.stats.runs.abyss, comb.game.scores.battle, comb.game.scores.island, comb.game.stats.time.battle, (comb.game.boardResets || {}).abyss];
  out.combine816 = [comb.game.scores.standard, comb.game.scores.chaos, comb.game.stats.time.standard, comb.game.stats.runs.chaos, (comb.game.boardResets || {}).standard];
  const repl = B.replacement(oldBackup);
  out.replace = [repl.game.scores.abyss || 0, repl.game.stats.time.abyss, repl.game.stats.runs.abyss, repl.game.scores.edge, repl.game.scores.island, repl.game.stats.runs.island, (repl.game.boardResets || {}).abyss, repl.events.events['pumpkin-hunt-2026'].best];
  out.replace816 = [repl.game.scores.standard || 0, repl.game.scores.chaos || 0, repl.game.stats.time.standard, repl.game.stats.runs.chaos, (repl.game.boardResets || {}).chaos];
  out.backup8221 = [comb.game.scores.tower, comb.game.stats.runs.tower, repl.game.scores.tower || 0, repl.game.stats.time.tower, repl.game.stats.runs.tower, (repl.game.boardResets || {}).tower];
  out.describeOld = B.describe(oldBackup);
  // Written and opened again: still no old Abyss.
  B.writePlay(repl); const s3 = new S.Store(); out.afterReplace = [s3.scores.abyss || 0, s3.stats.runs.abyss, s3.scores.island];
  out.afterReplace816 = [s3.scores.standard || 0, s3.scores.chaos || 0, s3.stats.runs.standard];
  // A backup made from now on carries The Abyss back.
  { const now = get(); now.scores.abyss = 15; now.stats.runs.abyss = 2; now.scores.standard = 7; now.scores.chaos = 222; now.scores.tower = 11; put(now); }
  const newBackup = await B.readBackup(await B.makeBackup());
  put({ format: 2, scores: {}, settings: {}, resetAt: Date.now(), boardResets: { ...S.BOARD_RESETS }, stats: S.emptyStats() });
  const comb2 = B.combine({ game: get(), events: EVENTS }, newBackup);
  const repl2 = B.replacement(newBackup);
  out.newBackup = [comb2.game.scores.abyss, comb2.game.stats.runs.abyss, repl2.game.scores.abyss, repl2.game.stats.runs.abyss];
  out.newBackup816 = [comb2.game.scores.standard, comb2.game.scores.chaos, repl2.game.scores.standard, repl2.game.scores.chaos];
  out.newBackup8221 = [comb2.game.scores.tower, repl2.game.scores.tower];
  out.describeNew = B.describe(newBackup);
  return JSON.parse(JSON.stringify(out));
}, { OLD, EVENTS });

check(r.mark === Date.UTC(2026, 11, 14, 16, 0, 0), 'The Abyss has a reset of its own (8.5.8 to 8.5.12: 8 December 2026, last at 1:15 AM Eastern; 8.4.36: 7 December 2026, midnight Eastern; 8.1.4: 26 November 2026, 8 PM Eastern, with The Edge; 8.2.13 and 8.2.14: 28 November 2026, 7 PM and then 8 PM Eastern, The Abyss alone)');
check(r.page[0] === 0 && r.page[1] === 0 && r.page[2] === 0 && r.page[3] === 410 && r.page[4] === 900, 'the Game Stats page shows no Abyss score or stats from before the reset, even before the game is opened: ' + JSON.stringify(r.page));
const L = r.load;
check(L.scores.abyss === 0 && L.abyssTime === 0 && L.abyssRuns === 0 && L.saved === 0 && L.mark === r.mark, 'opened on 8.1.0, The Abyss\'s score, play time and runs go to zero, and the save is marked: ' + JSON.stringify(L));
check(L.scores.battle === 9 && L.scores.edge === 0 && L.scores.island === 410 && L.islandTime === 900 && L.edgeRuns === 0, 'The Edge is reset with it (8.1.4); every other board and its stats, Battle and Island here, are untouched');
check(r.again[0] === 12 && r.again[1] === 1, 'a new Abyss best after the reset is kept: it is reset only once: ' + JSON.stringify(r.again));
check(r.tab[0] === 12 && r.tab[1] === 0 && r.tab[2] === 1 && r.tab[3] === 500 && r.tab[4] === 900, 'another tab with the old numbers brings back none of The Abyss\'s, but its other records still count: ' + JSON.stringify(r.tab));
check(r.combine[0] === 12 && r.combine[1] === 0 && r.combine[2] === 1 && r.combine[3] === 9 && r.combine[4] === 500 && r.combine[5] === 100 && r.combine[6] === r.mark, 'combining a backup from before the reset brings back everything but The Abyss: ' + JSON.stringify(r.combine));
check(r.replace[0] === 0 && r.replace[1] === 0 && r.replace[2] === 0 && !r.replace[3] && r.replace[4] === 410 && r.replace[5] === 5 && r.replace[6] === r.mark && r.replace[7] === 40, 'replacing with it brings back everything but The Abyss and The Edge, events included: ' + JSON.stringify(r.replace));
check(/2 high scores, 25 runs counted/.test(r.describeOld), 'the restore question counts what would come back, without The Abyss (and, 8.2.16, without Standard\'s and Chaos\'s scores, with their runs; 8.2.21, without Tower\'s score, with its runs): ' + r.describeOld);
check(r.afterReplace[0] === 0 && r.afterReplace[1] === 0 && r.afterReplace[2] === 410, 'and the game, opened again, keeps The Abyss at zero: ' + JSON.stringify(r.afterReplace));
check(r.newBackup[0] === 15 && r.newBackup[1] === 2 && r.newBackup[2] === 15 && r.newBackup[3] === 2, 'a backup made after the reset brings The Abyss back, combined or replaced: ' + JSON.stringify(r.newBackup));
// ------------------------------------------------------------------ 8.2.16: Standard and Chaos, the scores only
{
  const M = Date.UTC(2026, 10, 29, 5, 0, 0);
  const MC = Date.UTC(2026, 11, 20, 12, 27, 0);   // (9.0.0: Chaos's board reset again, 9 December 2026, 7:45 PM Eastern, with its world levels made small worlds of any kinds) (8.5.13: Chaos's board reset again, 8 December 2026, 1:25 AM Eastern; 8.4.36: 7 December, midnight Eastern)     (8.9.3: this and The Abyss's mark above brought up to the game's)
  const l = r.load816;
  check(l.want[0] === M && l.want[1] === MC, '8.2.16: Standard and Chaos each have a reset of their own (29 November 2026, midnight Eastern; Chaos again on 7 December, 8.4.36, and on 8 December, 8.5.13)');
  check(JSON.stringify(r.page816) === JSON.stringify([0, 0, 700, 6, 800, 7]), '8.2.16: the Game Stats page shows no Standard or Chaos score from before the reset, and keeps their play time and runs: ' + JSON.stringify(r.page816));
  check(l.standard === 0 && l.chaos === 0 && l.saved[0] === 0 && l.saved[1] === 0 && l.marks[0] === M && l.marks[1] === MC, '8.2.16: opened, the Standard and Chaos scores go to zero and the save is marked: ' + JSON.stringify(l));
  check(JSON.stringify(l.stats) === JSON.stringify([700, 6, 800, 7]), '8.2.16: their play time and runs are kept (Russell asked for the scores): ' + JSON.stringify(l.stats));
  check(r.again816[0] === 4 && r.again816[1] === 120, '8.2.16: a new best after the reset is kept: ' + JSON.stringify(r.again816));
  check(r.tab816[0] === 4 && r.tab816[1] === 120 && r.tab816[2] === 700 && r.tab816[3] === 7, '8.2.16: another tab with the old numbers brings back neither old score: ' + JSON.stringify(r.tab816));
  check(r.combine816[0] === 4 && r.combine816[1] === 120 && r.combine816[2] === 700 && r.combine816[3] === 7 && r.combine816[4] === M, '8.2.16: combining a backup from before the reset brings back neither old score: ' + JSON.stringify(r.combine816));
  check(r.replace816[0] === 0 && r.replace816[1] === 0 && r.replace816[2] === 700 && r.replace816[3] === 7 && r.replace816[4] === MC && r.afterReplace816[0] === 0 && r.afterReplace816[1] === 0 && r.afterReplace816[2] === 6,
    '8.2.16: nor does replacing with it; the play time and runs in it come back: ' + JSON.stringify([r.replace816, r.afterReplace816]));
  check(JSON.stringify(r.newBackup816) === JSON.stringify([7, 222, 7, 222]), '8.2.16: a backup made after the reset brings the Standard and Chaos scores back: ' + JSON.stringify(r.newBackup816));
}
// ------------------------------------------------------------------ 8.2.21: Tower Mode, the score only
{
  const M = Date.UTC(2026, 10, 29, 23, 0, 0);
  const l = r.load8221;
  check(l.want === M, '8.2.21: Tower Mode has a reset of its own (29 November 2026, 6 PM Eastern)');
  check(JSON.stringify(r.page8221) === JSON.stringify([0, 250, 3]), '8.2.21: the Game Stats page shows no Tower score from before the reset, and keeps its play time and runs: ' + JSON.stringify(r.page8221));
  check(l.tower === 0 && l.saved === 0 && l.mark === M && JSON.stringify(l.stats) === JSON.stringify([250, 3]), '8.2.21: opened, the Tower score goes to zero, the save is marked, and its play time and runs are kept: ' + JSON.stringify(l));
  check(r.again8221 === 6, '8.2.21: a new Tower best after the reset is kept: ' + r.again8221);
  check(r.tab8221[0] === 6 && r.tab8221[1] === 250 && r.tab8221[2] === 3, '8.2.21: another tab with the old numbers does not bring the old Tower score back: ' + JSON.stringify(r.tab8221));
  check(r.backup8221[0] === 6 && r.backup8221[1] === 3 && r.backup8221[2] === 0 && r.backup8221[3] === 250 && r.backup8221[4] === 3 && r.backup8221[5] === M,
    '8.2.21: nor does a backup from before the reset, combined or replaced; its play time and runs come back: ' + JSON.stringify(r.backup8221));
  check(JSON.stringify(r.newBackup8221) === JSON.stringify([11, 11]), '8.2.21: a backup made after the reset brings the Tower score back: ' + JSON.stringify(r.newBackup8221));
}
check(!errors.length, 'no page errors ' + errors.join(' | '));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
