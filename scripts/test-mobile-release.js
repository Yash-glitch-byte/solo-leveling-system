import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const scope = '/solo-leveling-system/';
let release = 1;
const mime = { js: 'text/javascript', css: 'text/css', html: 'text/html', json: 'application/json', svg: 'image/svg+xml', png: 'image/png' };
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const path = url.pathname.slice(scope.length) || 'index.html';
  if (!url.pathname.startsWith(scope) || path.includes('..')) { res.writeHead(404).end(); return; }
  try {
    let data = await readFile('dist/' + path);
    if (path === 'sw.js') data = Buffer.from(data.toString().replace(/(const cacheName = prefix \+ ')([^']+)/, '$1$2-' + release));
    res.setHeader('Content-Type', mime[path.split('.').pop()] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-store');
    res.end(data);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:' + server.address().port + scope, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => navigator.serviceWorker.controller && document.querySelector('#root')?.childElementCount);
  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#root')?.childElementCount);
  await context.setOffline(false);
  release++;
  await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
  const update = page.getByRole('button', { name: 'Update ready · Restart to apply' });
  await update.waitFor({ state: 'attached' });
  // An onboarding dialog may cover the header on a fresh profile.
  await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), update.evaluate(button => button.click())]);
  await page.waitForFunction(() => document.querySelector('#root')?.childElementCount);
  assert.equal(await update.count(), 0);
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
