import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const listeners = new Map();
const worker = fs.readFileSync('dist/sw.js', 'utf8');
assert.ok(!worker.includes('__BUILD_ID__'));
const scope = 'https://example.org/solo-leveling-system/';
const staged = [];
const cache = { addAll: async requests => staged.push(...requests.map(r => r.url)) };
vm.runInNewContext(worker, {
  URL, Request, caches: { open: async () => cache },
  self: { registration: { scope }, addEventListener: (name, fn) => listeners.set(name, fn) }
});
let install;
listeners.get('install')({ waitUntil: work => { install = work; } });
await install;
for (const url of staged) {
  assert.ok(url.startsWith(scope));
  assert.ok(fs.existsSync('dist/' + url.slice(scope.length)), url);
}
const html = fs.readFileSync('dist/index.html', 'utf8');
for (const [, file] of html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)) {
  assert.ok(staged.includes(new URL(file, scope).href), file);
}
assert.ok(staged.includes(scope + 'index.html'));
assert.ok(staged.some(url => url.endsWith('.js')));
