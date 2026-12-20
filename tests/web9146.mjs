// Web 9.1.46: version numbers are given to screen readers with a space after each dot.
import { chromium } from 'playwright';
const base = process.argv[2] || 'http://localhost:8790';
let failed = 0; const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) failed += 1; };
const browser = await chromium.launch(); const page = await browser.newPage();
for (const pg of ['history.html', 'history-full.html', 'help.html', 'about.html', 'index.html']) {
  await page.goto(`${base}/${pg}`, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(pg === 'help.html' ? 4000 : 800);
  const r = await page.evaluate(() => {
    const raw = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) { const n = w.currentNode; const p = n.parentElement; if (p.closest('script,style,[aria-hidden="true"]')) continue; if (/(?<![\w.])\d{1,3}\.\d{1,3}\.\d{1,3}(?![\w.]*\d)/.test(n.nodeValue)) raw.push(n.nodeValue.trim().slice(0, 60)); }
    const boxes = [...document.querySelectorAll('.version-number')];
    const good = boxes.every((b) => b.children.length === 2 && /^\d+\. \d+\. \d+$/.test(b.children[0].textContent) && b.children[0].className === 'sr-hint' && b.children[1].getAttribute('aria-hidden') === 'true' && b.children[0].textContent.replace(/ /g, '') === b.children[1].textContent);
    const h = document.querySelector('main h2'); let head = ''; if (h) { const c = h.cloneNode(true); c.querySelectorAll('.sr-hint').forEach((x) => x.remove()); head = c.textContent; }
    const hidden = boxes.every((b) => { const r = b.children[0].getBoundingClientRect(); return r.width <= 1 && r.height <= 1; });
    return { raw, n: boxes.length, good: good && hidden, head };
  });
  check(!r.raw.length && r.good && (pg !== 'history-full.html' || r.n > 300), `${pg}: every version number has its spaced form for screen readers (${r.n}; left: ${r.raw.slice(0, 3).join(' | ')})`);
  if (/history/.test(pg)) check(/^\d+\.\d+\.\d+ \(/.test(r.head), `${pg}: the newest heading still looks the same: ${r.head}`);
}
// Text that arrives later is changed too.
await page.goto(`${base}/index.html`); await page.waitForTimeout(300);
const late = await page.evaluate(async () => { const p = document.createElement('p'); p.textContent = 'You have version 9.1.46 now.'; document.querySelector('main').append(p); await new Promise((r) => setTimeout(r, 50)); return p.querySelector('.sr-hint')?.textContent; });
check(late === '9. 1. 46', 'text added later gets the spaced form: ' + late);
const { Speech } = await import('../js/speech.js');
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASSED'); process.exit(failed ? 1 : 0);
