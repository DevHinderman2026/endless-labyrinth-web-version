// (Web 9.1.46, Russell: a screen reader announced version numbers such as 8.4.5 as dates.) Every version number of three
// parts on a page is shown as before, 9.1.45, but a screen reader is given it with a space after each dot, 9. 1. 45, so it
// reads the numbers and not a date: the shown number is hidden from screen readers (aria-hidden), and the spaced one is
// hidden from the eye (the sr-hint class in css/site.css). Text added later, such as the Help page's topics or the play
// page's Refresh message, is changed the same way as it appears.
export const VERSION = /(?<![\w.])(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?![\w.]*\d)/g;
export const spaced = (v) => v.replace(/\./g, '. ');

const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'TITLE', 'CODE', 'PRE']);

function wrap(node) {
  const text = node.nodeValue;
  VERSION.lastIndex = 0;
  if (!VERSION.test(text)) return;
  const parts = []; let at = 0;
  VERSION.lastIndex = 0;     // (matchAll starts where the last test left off)
  for (const m of text.matchAll(VERSION)) {
    if (m.index > at) parts.push(document.createTextNode(text.slice(at, m.index)));
    const box = document.createElement('span'); box.className = 'version-number';
    const said = document.createElement('span'); said.className = 'sr-hint'; said.textContent = spaced(m[0]);
    const shown = document.createElement('span'); shown.setAttribute('aria-hidden', 'true'); shown.textContent = m[0];
    box.append(said, shown); parts.push(box); at = m.index + m[0].length;
  }
  if (at < text.length) parts.push(document.createTextNode(text.slice(at)));
  node.replaceWith(...parts);
}

export function readVersions(root = document.body) {
  if (!root) return;
  if (root.nodeType === 3) { if (root.parentElement && !root.parentElement.closest('.version-number, [aria-hidden="true"]') && !SKIP.has(root.parentElement.tagName)) wrap(root); return; }
  if (root.nodeType !== 1 || SKIP.has(root.tagName) || root.closest('.version-number')) return;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => {
      const p = n.parentElement;
      if (!p || SKIP.has(p.tagName) || p.closest('.version-number, [aria-hidden="true"], [contenteditable]')) return NodeFilter.FILTER_REJECT;
      VERSION.lastIndex = 0;
      return VERSION.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  const found = []; while (walk.nextNode()) found.push(walk.currentNode);
  for (const n of found) wrap(n);
  // A version in a label or a hint given as an attribute.
  for (const e of [root, ...root.querySelectorAll('[aria-label], [title]')]) {
    for (const a of ['aria-label', 'title']) { const v = e.getAttribute && e.getAttribute(a); if (v && /\d\.\d+\.\d/.test(v)) e.setAttribute(a, v.replace(VERSION, (m) => spaced(m))); }
  }
}

let started = false;
export function startVersionReading() {
  if (started || typeof document === 'undefined' || !document.body) return;
  started = true;
  readVersions(document.body);
  new MutationObserver((list) => {
    for (const r of list) {
      if (r.type === 'characterData') { if (!r.target.parentElement || !r.target.parentElement.closest('.version-number')) readVersions(r.target); continue; }
      for (const n of r.addedNodes) readVersions(n);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
}
