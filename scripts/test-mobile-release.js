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

  // Exercise the signed-in UI through its HTTP boundary using an isolated fixture.
  const activities = [];
  await page.route('https://workspace.example.test/**', async route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const cors = { 'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PATCH,OPTIONS' };
    if (req.method()==='OPTIONS') return route.fulfill({status:204,headers:cors});
    let body = [];
    if(path.startsWith('/auth/v1/token')) body={access_token:'fixture',refresh_token:'fixture',expires_in:3600};
    if(path.endsWith('/trail_command'))body={hero:{xp:0,hp:100,gold:0,blade:0,completed:0,quest_start:null},clears:0,habits:[],battles:[],receipt:null};
    if(path.endsWith('/daily_actions')){
      if(req.method()==='POST')activities.push({...req.postDataJSON(),id:'test-action',done:false});
      if(req.method()==='PATCH')Object.assign(activities[0],req.postDataJSON());
      body=activities;
    }
    return route.fulfill({json:body,headers:cors});
  });
  await page.getByLabel('Email').fill('member@example.test');
  await page.getByLabel('Password').fill('fixture-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await page.getByLabel('Start from a template').selectOption({label:'Walk for 15 minutes'});
  assert.equal(await page.getByLabel('Activity type').inputValue(),'Movement');
  await page.getByLabel('New activity').fill('Evening walk');
  await page.getByLabel('Activity type').selectOption('Movement');
  await page.getByRole('button',{name:'Add activity'}).click();
  await page.getByRole('checkbox',{name:/Evening walk/}).click();
  await page.getByRole('heading',{name:'1 of 1 complete'}).waitFor();
  await page.getByRole('button',{name:'Progress',exact:true}).click();
  assert.match(await page.getByRole('row',{name:/Today/}).innerText(),/Today\s+0\s+1\s+0 min/);
  assert.deepEqual(await page.evaluate(()=>Object.values(localStorage)),['fixture']);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'1 of 1 complete'}).waitFor();
  await page.getByRole('button',{name:'Sign out',exact:true}).click();
  await page.reload();
  await page.getByRole('heading',{name:'Welcome back'}).waitFor();
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
