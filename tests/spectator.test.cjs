const test = require('node:test');
const assert = require('node:assert/strict');
const {session, cardName} = require('../spectator.js');

function choose(run, label, line) {
  const i = run.scene.choices.findIndex(choice => choice.label === label);
  assert.notEqual(i, -1, label);
  run.choose(i, line);
}
function good(run) {
  const index = run.scene.choices.findIndex(choice => !choice.correction);
  assert.notEqual(index, -1);
  run.choose(index);
}

test('a new guest never repeats the previous guest, even with the same random draw', () => {
  const random = () => 0.5;
  const first = session('t4', '', {random});
  const second = session('t4', '', {random, previous:first.guest});
  assert.notEqual(first.name, second.name);
  good(first);
  good(second);
  assert.notEqual(first.scene.quote, second.scene.quote);
});

test('the remembered key really precedes the named card across all ten picks and five cut depths', () => {
  for (let i = 0; i < 10; i++) for (let depth = 3; depth <= 7; depth++) {
    let cursor = 0;
    const random = () => {
      const j = cursor++;
      return j === 11 ? (i + 0.5) / 10 : j === 12 ? (depth - 2.5) / 5 : 0;
    };
    const run = session('t1', '', {random});
    const key = run.scene.cards[0];
    assert.equal(key, i === 9 ? 8 : 9);
    good(run);
    good(run);
    for (let j = 0; j < 10 - depth; j++) choose(run, 'Deal one');
    assert.equal(run.scene.cards[1], key);
    choose(run, 'Set the next card aside');
    good(run);
    assert.equal(run.scene.cards[0], i);
    assert.equal(run.scene.ok, true);
    assert.match(run.history.at(-1).feedback, new RegExp(cardName(i)));
  }
});

test('a shuffle prompts an actual reset and failure has an actionable correction', () => {
  const run = session('t1', '', {random:() => 0});
  good(run);
  choose(run, 'Hand over the packet for a shuffle');
  assert.equal(run.scene.stage, 'Recovery');
  good(run);
  assert.equal(run.scene.stage, 'The choice');
  assert.equal(run.scene.cards[0], 19);
  good(run);
  good(run);
  choose(run, 'Set the next card aside');
  good(run);
  assert.equal(run.scene.ok, false);
  assert.match(run.scene.tip, /complete cut/);
});

test('all 21 choices reach card eleven after three central gathers', () => {
  for (let i = 0; i < 21; i++) {
    let cursor = 0;
    const random = () => cursor++ === 22 ? (i + 0.5) / 21 : 0;
    const run = session('t10', '', {random});
    for (let round = 0; round < 3; round++) {
      const expected = ['left', 'middle', 'right'][run.scene.cards.indexOf(i) % 3];
      assert.match(run.scene.quote, new RegExp(expected));
      choose(run, 'In the middle');
      if (run.scene.stage === 'Interruption') good(run);
    }
    choose(run, 'Pass 10, then turn one over');
    assert.equal(run.scene.cards[0], i);
    assert.equal(run.scene.ok, true);
  }
});

test('forgotten selection requires three more rounds, and wrong reveal shows the actual miss', () => {
  const run = session('t10', '', {random:() => 0.25});
  choose(run, 'In the middle');
  choose(run, 'Restart with a fresh choice');
  for (let n = 1; n <= 3; n++) {
    assert.equal(run.scene.stage, 'Round ' + n + ' of 3');
    choose(run, 'In the middle');
  }
  choose(run, 'Pass 11, then turn one over');
  assert.equal(run.scene.ok, false);
  assert.match(run.scene.quote, /I chose/);
  assert.match(run.scene.tip, /eleventh/);
});

test('technique and general rehearsal respond to the user and keep patter separate from corrections', () => {
  for (const id of ['t4','t65','t206','t14','t88','t250']) {
    const tags = {t14:'force', t250:'self-worker'}[id];
    const run = session(id, tags);
    const slip = run.scene.choices.findIndex(c => c.correction);
    run.choose(slip, 'My private line.');
    assert.equal(run.scene.stage, 'Recovery');
    for (let n = 0; n < 6 && !run.scene.done; n++) good(run);
    assert.equal(run.scene.ok, false);
    assert.equal(run.history[0].line, 'My private line.');
    assert.doesNotMatch(run.scene.tip, /private line/);
    const fresh = session(id, tags);
    for (let n = 0; n < 3; n++) good(fresh);
    assert.equal(fresh.scene.ok, true);
    assert.equal(fresh.history.length, 3);
    fresh.choose(0);
    assert.equal(fresh.history.length, 3);
  }
});
