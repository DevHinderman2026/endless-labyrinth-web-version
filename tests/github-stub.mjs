// For running tests/smoke.mjs where GitHub cannot be reached from the browser (a
// sandbox whose proxy answers without CORS headers, which the browser reports as a
// page error): every page is answered an empty events folder.
//   node --import ./tests/github-stub.mjs tests/smoke.mjs http://localhost:8774
import { chromium } from 'playwright';

const launch = chromium.launch.bind(chromium);
chromium.launch = async (...args) => {
  const browser = await launch(...args);
  const newPage = browser.newPage.bind(browser);
  browser.newPage = async (...a) => {
    const page = await newPage(...a);
    await page.route('https://api.github.com/**', (route) => route.fulfill({
      status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: '[]' }));
    // (8.9.0) The leaderboards: no signed weekly result to believe, and the chat's Worker answering
    // that it is away (answered 200, so the browser logs no failed load; a test that needs them
    // routes its own stand-ins, which Playwright tries first).
    await page.route('https://raw.githubusercontent.com/**/events/weekly/**', (route) => route.fulfill({
      status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'text/plain', body: '' }));
    await page.route('https://endless-labyrinth-chat.*.workers.dev/**', (route) => route.fulfill({
      status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: '{"ok":false,"why":"down"}' }));
    return page;
  };
  return browser;
};
