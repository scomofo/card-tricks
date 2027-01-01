const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const createProgress = require('../progress.js');
const {makeTree, routines} = require('../skills.js');

const page = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
const ids = [...page.matchAll(/<article class="trick reveal" id="(t\d+)"/g)].map(m => m[1]);

function fixture() {
  const learned = new Set();
  const progress = createProgress();
  const tree = makeTree(ids, progress, id => learned.has(id));
  return {learned, progress, ...tree};
}

test('all 250 lessons and every routine goal can be explored, including standalone tricks', () => {
  const {describe} = fixture();
  assert.equal(ids.length, 250);
  assert.equal(new Set(routines).size, routines.length);
  assert.ok(routines.every(id => ids.includes(id)));
  assert.ok(routines.some(id => !describe(id).missing.length));
  assert.ok(routines.some(id => describe(id).missing.length === 1));
  for (const id of ids) {
    const {before, next, parents, children} = describe(id);
    assert.equal(next, before[0] || id);
    assert.equal(describe(next).missing.length, 0);
    assert.ok(!before.includes(id));
    for (const parent of parents) assert.ok(describe(parent).children.includes(id));
    for (const child of children) assert.ok(describe(child).parents.includes(id));
    // Every branch of the original skill path survives removing redundant edges.
    const recovered = new Set(parents.flatMap(p => [...describe(p).before, p]));
    assert.deepEqual(recovered, new Set(before));
  }
  assert.equal(describe('t10').next, 't10');
});

test('a branch shows immediate connections and avoids counting shared foundations twice', () => {
  const {describe} = fixture();
  assert.deepEqual(describe('t4').parents, ['t65']);
  assert.ok(describe('t4').children.includes('t12'));
  assert.deepEqual(describe('t19').parents, ['t4', 't3']);
  assert.deepEqual(describe('t187').parents, ['t46','t180']);
  assert.equal(describe('t187').before.filter(id => id === 't206').length, 1);
  assert.equal(describe('t235').next, 't35');
});

test('learning the double lift opens Ambitious Card while Chicago Opener still needs a force', () => {
  const {describe, learned, progress} = fixture();
  assert.equal(describe('t12').next, 't206');
  learned.add('t206');
  assert.equal(describe('t12').next, 't65');
  progress.record('t65', 'perform', true);
  progress.record('t4', 'drill', true);
  assert.deepEqual(describe('t12').missing, ['t4']);
  progress.record('t4', 'perform', true);
  assert.equal(describe('t12').status, 'Ready to try');
  assert.equal(describe('t12').next, 't12');
  assert.deepEqual(describe('t19').missing, ['t197','t3']);
  learned.delete('t206');
  assert.equal(describe('t19').next, 't206');
  assert.equal(describe('t4').next, 't4', 'a completed lesson stays available for rehearsal');
});

test('a check or drill alone cannot complete a prerequisite', () => {
  const {done, describe, progress} = fixture();
  progress.record('t1','check',true);
  progress.record('t1','drill',true);
  progress.record('t1','rep',true);
  assert.equal(done('t1'), false);
  assert.equal(describe('t24').next, 't1');
  progress.record('t1','perform',true);
  assert.equal(describe('t24').next, 't24');
});
