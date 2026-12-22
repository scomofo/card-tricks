const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('install replaces the mixed v5 shell and activation preserves unrelated caches', async () => {
  const handlers = {};
  const names = new Set(['sleight-school-v4', 'sleight-school-v5', 'another-app-v1']);
  let installed, assets;
  const worker = {
    clients: { claim() {} },
    skipWaiting() {},
    addEventListener(name, handler) { handlers[name] = handler; },
  };
  const caches = {
    async open(name) {
      installed = name;
      names.add(name);
      return { async addAll(files) { assets = Array.from(files); } };
    },
    keys: async () => [...names],
    delete: async (name) => names.delete(name),
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../sw.js'), 'utf8'), { self: worker, caches });
  let pending;
  const event = { waitUntil(promise) { pending = promise; } };
  handlers.install(event);
  await pending;
  // The site root and the installed app's start URL can hold different releases in v5.
  assert.match(installed, /^sleight-school-v\d+$/);
  assert.ok(assets.includes('./') && assets.includes('./index.html'));
  handlers.activate(event);
  await pending;
  assert.deepEqual(names, new Set([installed, 'another-app-v1']));
  assert.ok(!names.has('sleight-school-v4'));
  assert.ok(!names.has('sleight-school-v5'));
});
