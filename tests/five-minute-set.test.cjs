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

test('Spelling Bee reveals all thirteen ranks after the last letter of each word', () => {
  const context = {window: {}};
  vm.runInNewContext(read('anims.js'), context);
  const steps = context.ANIMS.t38.steps;
  const packet = step => Array.from(step.actions.find(a => a.id === 'pkt' && a.cards).cards, c => c.rank).reverse();
  const deck = packet(steps[0]);
  assert.ok(set.includes(deck.join(' · ')));
  assert.ok(html.split('id="t38">')[1].split('</article>')[0].includes(deck.join('–')));
  const ranks = 'A 2 3 4 5 6 7 8 9 10 J Q K'.split(' ');
  const words = 'ace two three four five six seven eight nine ten jack queen king'.split(' ');
  words.forEach((word, index) => {
    for (const letter of word) deck.push(deck.shift());
    const shown = deck.shift();
    assert.equal(shown, ranks[index], word);
    if (index < 2) {
      const demo = steps[index + 2];
      assert.equal(demo.actions.find(a => a.t === 'card').rank, shown);
      assert.deepEqual(packet(demo), deck);
    }
  });
  assert.equal(deck.length, 0);
});
