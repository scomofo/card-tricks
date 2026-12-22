const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const html = read('index.html');
const set = html.split('id="five-minute-set">')[1].split('</ol>')[0];

test('the five-minute set uses the eight-card deal and saves the prepared packet for last', () => {
  const lessons = [...set.matchAll(/href="#(t\d+)"/g)].map(m => m[1]);
  assert.deepEqual(lessons, ['t1', 't242', 't38']);
  assert.doesNotMatch(set, /Princess|near-twin/);
});

const context = {window: {}};
vm.runInNewContext(read('anims.js'), context);
const steps = context.ANIMS.t38.steps;
const packet = () => Array.from(steps[0].actions.find(a => a.id === 'pkt').cards, c => c.rank).reverse();

test('Spelling Bee reveals all thirteen ranks after the last letter of each word', () => {
  const deck = packet();
  assert.ok(set.includes(deck.join(' · ')));
  assert.ok(html.split('id="t38">')[1].split('</article>')[0].includes(deck.join('–')));
  const ranks = 'A 2 3 4 5 6 7 8 9 10 J Q K'.split(' ');
  const words = 'ace two three four five six seven eight nine ten jack queen king'.split(' ');
  words.forEach((word, index) => {
    for (const letter of word) deck.push(deck.shift());
    assert.equal(deck.shift(), ranks[index], word);
  });
  assert.equal(deck.length, 0);
});

test('ACE and TWO move each top card beneath the stack before revealing the next card', () => {
  const deck = packet();
  const cards = Array.from(steps[2].actions.filter(a => a.t === 'card'), a => ({...a}));
  const stack = () => cards.filter(a => a.face === 'down').sort((a,b) => b.z - a.z);
  const pile = stack()[0].x;
  assert.deepEqual(stack().map(a => a.rank), deck);
  for (const [i, word] of ['ACE', 'TWO'].entries()) {
    const actions = steps[i+2].actions;
    const cues = actions.filter(a => a.t === 'note');
    const moves = actions.filter(a => a.t === 'move' || a.t === 'flip');
    assert.equal(moves.length, 8);
    for (const [j, letter] of [...word].entries()) {
      const [out, back] = moves.splice(0, 2);
      const top = stack()[0];
      assert.equal(cues[j].text, letter + ' · ' + top.rank);
      assert.equal(out.id, top.id);
      assert.equal(out.x, cues[j].x);
      assert.notEqual(out.x, pile);
      assert.equal(back.id, top.id);
      assert.equal(back.x, pile);
      assert.ok((!j || out.afterMs > 0) && back.afterMs > 0);
      top.z = back.z;
      deck.push(deck.shift());
      assert.deepEqual(stack().map(a => a.rank), deck);
    }
    const [aside, flip] = moves;
    const hit = stack()[0];
    assert.equal(aside.id, hit.id);
    assert.notEqual(aside.x, pile);
    assert.ok(aside.afterMs > 0);
    assert.equal(flip.t, 'flip');
    assert.equal(flip.id, hit.id);
    assert.equal(flip.to, 'up');
    assert.equal(hit.rank, deck.shift());
    hit.face = flip.to;
  }
});
