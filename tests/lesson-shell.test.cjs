const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('the reader has self-contained checks for every beginner path lesson', () => {
  const context = vm.createContext({window: {}});
  vm.runInContext(read('anims.js'), context);
  vm.runInContext(read('checks.js'), context);
  const path = read('index.html').split('id="start-here-path">')[1].split('</section>')[0];
  const ids = [...path.matchAll(/href="#(t\d+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, 10);
  for (const id of ids) assert.ok(context.ANIMS[id].check, id);
  for (const [id, {check}] of Object.entries(context.ANIMS)) {
    if (!check) continue;
    assert.ok(check.question && check.why && check.choices.every(s => s.trim()), id);
    assert.equal(new Set(check.choices).size, 3, id);
  }
});

test('the offline shell includes every reader dependency and uses its own cache', async () => {
  const handlers = {};
  const self = {
    addEventListener: (type, handler) => { handlers[type] = handler; },
    clients: {claim() {}}, skipWaiting() {}, location: {href:'https://example.org/card-tricks/sw.js'}
  };
  const stored = new Set(['another-site', 'sleight-school-v1', 'sleight-school-library']);
  let assets, name;
  const caches = {
    async open(key) {
      name = key;
      stored.add(key);
      return {addAll: files => { assets = Array.from(files); }};
    },
    async keys() { return [...stored]; },
    async delete(key) { stored.delete(key); },
    async match(url, opts) { return [url, opts.cacheName]; }
  };
  vm.runInNewContext(read('sw.js'), {self, caches, URL, fetch: async () => {throw Error('offline');}});
  const event = { waitUntil(promise) {this.pending = promise;}, respondWith(response) {this.response = response;} };
  handlers.install(event);
  await event.pending;
  handlers.activate(event);
  await event.pending;
  assert.deepEqual([...stored], ['another-site', 'sleight-school-library', name]);
  const files = read('index.html').matchAll(/<(?:link|script) [^>]*(?:src|href)="([^"]+)"/g);
  const art = read('lessons.css').matchAll(/url\((assets\/[^)]+)\)/g);
  for (const [, file] of [...files, ...art]) assert.ok(assets.includes('./' + file), file);
  for (const file of assets) assert.ok(fs.existsSync(path.join(__dirname, '..', file)), file);
  assert.ok(assets.every(file => !file.includes('/boards/')));
  const url = 'https://example.org/card-tricks/';
  event.request = {method:'GET', url:url + 'boards/test.png'};
  handlers.fetch(event);
  assert.equal(event.response, undefined);
  event.request.url = url + 'lessons.js?version=2';
  handlers.fetch(event);
  assert.deepEqual(await event.response, [url + 'lessons.js', name]);
  event.request.url = url + '#t206';
  handlers.fetch(event);
  assert.deepEqual(await event.response, [url, name]);
});
