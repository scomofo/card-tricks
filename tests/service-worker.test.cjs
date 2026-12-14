const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('activation deletes only older Sleight School caches', async () => {
  const handlers = {};
  const names = new Set(['sleight-school-v4', 'sleight-school-v5', 'another-app-v1']);
  const worker = {
    clients: { claim() {} },
    addEventListener(name, handler) { handlers[name] = handler; },
  };
  const caches = { keys: async () => [...names], delete: async (name) => names.delete(name) };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../sw.js'), 'utf8'), { self: worker, caches });
  let activation;
  handlers.activate({ waitUntil(promise) { activation = promise; } });
  await activation;
  assert.deepEqual([...names], ['sleight-school-v5', 'another-app-v1']);
});
