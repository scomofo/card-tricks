const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const read = file => readFileSync(join(__dirname, '..', file), 'utf8');
const html = read('index.html');
const context = vm.createContext({window: {}});
vm.runInContext(read('anims.js'), context);
vm.runInContext(read('checks.js'), context);
const {t169, t176, t201, t203, t206} = context.ANIMS;

function card(c) {
  return c.rank + c.suit;
}

// Scene packets are stored bottom first. Read them in the order a learner deals.
function packet(step, id) {
  const {cards} = step.actions.find(a => a.id === id && (a.t === 'packet' || a.t === 'repacket'));
  return Array.from(cards).reverse().flatMap(c => c.bulk ? Array(c.bulk).fill('.') : card(c));
}

test('three lifts of 13 preserve the top ace of each quarter', () => {
  const [setup, first, second, third, reveal] = t169.steps;
  const stock = packet(setup, 'deck');
  assert.equal(stock.length, 52);
  assert.deepEqual(stock.flatMap((c, i) => c.startsWith('A') ? [i+1] : []), [1,14,27,40]);
  for (const [step, id] of [[first, 'p1'], [second, 'p2'], [third, 'p3']]) {
    const lifted = stock.splice(0, 13);
    assert.deepEqual(packet(step, id), lifted);
    assert.deepEqual(packet(step, 'deck'), stock);
    assert.deepEqual(packet(reveal, id), lifted);
  }
  assert.deepEqual(packet(reveal, 'deck'), stock);
  for (const id of ['p1', 'p2', 'p3', 'deck']) {
    const top = reveal.actions.find(a => a.id === id).cards.at(-1);
    assert.equal(top.rank, 'A');
    assert.equal(top.face, 'up');
  }
});

test('the fixed-position exercise leaves the king on the deck after eleven cards', () => {
  const [setup, cover, deal, reveal] = t176.steps;
  const stock = packet(setup, 'cover').concat(packet(setup, 'deck'));
  assert.deepEqual(packet(cover, 'deck'), stock);
  assert.deepEqual(stock.slice(10, 13), ['.', 'K♥', '.']);
  assert.deepEqual(packet(deal, 'pile'), stock.splice(0, 11).reverse());
  assert.deepEqual(packet(deal, 'deck'), stock);
  assert.equal(card(reveal.actions.find(a => a.t === 'card')), stock.shift());
  assert.deepEqual(packet(reveal, 'deck'), stock);
});

test('the digit sum reaches the 5♦ for every choice from 10 through 19 and fails at 20', () => {
  const [setup, , deal, , count, reveal] = t201.steps;
  const stock = packet(setup, 'deck');
  assert.equal(stock[9], '5♦');
  for (let n = 10; n <= 20; n++) {
    const pile = stock.slice(0, n).reverse();
    const sum = Math.floor(n / 10) + n % 10;
    assert.equal(pile[sum - 1] === '5♦', n < 20, 'choice ' + n);
  }
  const pile = stock.splice(0, 15).reverse();
  assert.deepEqual(packet(deal, 'deck'), stock);
  assert.deepEqual(packet(deal, 'pile'), pile);
  assert.deepEqual(packet(count, 'side'), pile.splice(0, 5).reverse());
  const sixth = count.actions.find(a => a.t === 'card');
  assert.equal(card(sixth), pile.shift());
  assert.deepEqual(packet(count, 'pile'), pile);
  assert.ok(reveal.actions.some(a => a.id === sixth.id && a.t === 'flip' && a.to === 'up'));
  const article = html.split('id="t201"')[1].split('</article>')[0];
  const cues = t201.steps.flatMap(s => [s.caption, ...s.actions.map(a => a.text)]).join(' ');
  assert.match(article, /10–19 Force/);
  assert.doesNotMatch(article.replace(/src="[^"]*"/g, '') + cues, /\b20\b/);
});

test('the key-card row runs left to right in the exact order after the cut', () => {
  const [setup, returned, cut, deal, reveal] = t203.steps;
  const selection = card(setup.actions.find(a => a.id === 'sel'));
  const stock = packet(setup, 'deck');
  const key = stock.at(-1);
  stock.unshift(selection);
  assert.deepEqual(packet(returned, 'deck'), stock);
  const top = stock.splice(0, 4);
  assert.deepEqual(packet(cut, 'upper'), top);
  assert.deepEqual(packet(cut, 'lower'), stock);
  const row = deal.actions.find(a => a.t === 'spread');
  assert.ok(row.dx > 0);
  assert.equal(row.face, 'up');
  const order = Array.from(row.cards, card);
  assert.deepEqual(order, stock.concat(top));
  assert.equal(order[order.indexOf(key) + 1], selection);
  const highlight = reveal.actions.find(a => a.t === 'hi' && a.on);
  assert.equal(card(row.cards.find(c => c.id === highlight.id)), selection);
});

test('the grip releases just the top card toward the right', () => {
  const [setup, , , , push] = t206.steps;
  const deck = packet(setup, 'dk');
  const single = push.actions.find(a => a.t === 'card');
  assert.equal(card(single), deck.shift());
  assert.deepEqual(packet(push, 'dk'), deck);
  assert.ok(push.actions.some(a => a.t === 'move' && a.id === single.id && a.x > single.x));
});
