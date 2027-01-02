const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const { advise } = require('../coach.js');
const progress = require('../progress.js')();
const scene = { window: {} };
for (const file of ['anims.js', 'checks.js'])
  vm.runInNewContext(readFileSync(join(__dirname, '..', file), 'utf8'), scene);
function lesson(id, current = 0) {
  const anim = scene.ANIMS[id];
  const steps = anim.steps.map((s) => ({
    title: s.title || s.beats?.[0] || 'Move',
    text: s.caption.replace(/<[^>]+>/g, '')
  }));
  return { id, steps, why: anim.check?.why, current, progress: progress.get(id) };
}
test('every step has a grounded explanation and a working jump target', () => {
  for (const id of Object.keys(scene.ANIMS)) {
    const context = lesson(id);
    for (let current = 0; current < context.steps.length; current++) {
      const result = advise('Explain this step', { ...context, current });
      assert.equal(result.step, current);
      assert.equal(result.answer, context.steps[current].text);
      assert.ok(result.answer && result.exercise);
      const byNumber = advise('Explain step ' + (current + 1), context);
      assert.equal(byNumber.step, current);
      assert.equal(byNumber.answer, result.answer);
    }
  }
});
test('lesson-specific issues find the corrective exercise', () => {
  for (const [id, q, step, pattern] of [
    ['t4', 'My double lift keeps splitting', 2, /corners/],
    ['t4', 'I turned one back', 4, /original top/],
    ['t4', 'The pair splits', 2, /short ends/],
    ['t65', 'People can see my pinky', 2, /pad/],
    ['t206', 'My thumb grabs more than one card', 4, /lighter|lighten/],
    ['t10', 'I lost count', 1, /eleventh/],
    ['t1', 'Can they shuffle?', 3, /cut/]
  ]) {
    const result = advise(q, lesson(id));
    assert.equal(result.step, step, q);
    assert.match(result.answer, pattern);
  }
});
test('mistakes take priority in a plan and rehearsal advances after recovery', () => {
  const id = 't16';
  const q = 'What should I practise next?';
  progress.record(id, 'drill', false, 'Check the move.', { step: 3 });
  const retry = advise(q, lesson(id));
  assert.equal(retry.step, 2);
  assert.equal(retry.mode, 'retry');
  assert.match(retry.answer, /Check the move/);
  progress.record(id, 'drill', true, '', { step: 3 });
  assert.equal(advise(q, lesson(id)).mode, 'perform');
  progress.record(id, 'perform', true);
  assert.equal(advise(q, lesson(id)).mode, 'simulate');
});
test('unrecognized requests prompt for clarification, including missing steps', () => {
  const context = lesson('t4', 3);
  assert.match(advise('penguins and snow', context).answer, /couldn’t match/);
  assert.match(advise('What is step 14?', context).answer, /7 steps/);
  assert.equal(advise('Why does this work?', context).answer, context.why);
  assert.equal(advise('What is the next step?', context).step, 4);
});

test('the coach can find missing foundations and details in the written method', () => {
  const context = {
    ...lesson('t4'),
    prep: [{ title: 'Pinky Break', id: 't65' }],
    method: ['Grip both cards at the short ends.']
  };
  assert.equal(advise('What should I learn first?', context).before.id, 't65');
  assert.equal(advise('Where do I grip both cards at the short ends?', context).answer, context.method[0]);
});
