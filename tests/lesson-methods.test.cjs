const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');

const read = name => readFileSync(join(__dirname, '..', name), 'utf8');
const html = read('index.html');
const context = vm.createContext({window:{}});
vm.runInContext(read('anims.js'), context);
vm.runInContext(read('checks.js'), context);
const {ANIMS} = context;
const card = c => c.rank + c.suit;
const packet = action => Array.from(action.cards).reverse().flatMap(c => c.bulk ? Array(c.bulk).fill('.') : card(c));
const action = (step, type, id) => step.actions.find(a => a.t === type && (!id || a.id === id));

test('revised methods have matching steps, updated frames and a practice check', () => {
  for (const id of ['t39','t46','t48','t61']) {
    const article = html.split('<article class="trick reveal" id="' + id + '">')[1].split('</article>')[0];
    const headings = [...article.matchAll(/<li><strong>([^<]+)\.<\/strong>/g)].map(m => m[1]);
    assert.deepEqual(Array.from(ANIMS[id].steps, s => s.title), headings, id);
    assert.match(article, /<figure class="board-fig" data-reference="frames" hidden>/);
    assert.ok(ANIMS[id].check.why);
  }
});

test('Lazy Magician skips one card and counts the remembered value despite an early rank match', () => {
  const [start, transfer, aside, deal, reveal] = ANIMS.t39.steps;
  const deck = packet(action(start, 'packet'));
  assert.equal(deck.length, 52);
  assert.equal(deck[0], '3♥');
  for (let i = 0; i < 3; i++) deck.unshift(deck.pop());
  const moved = Array.from(transfer.actions.filter(a => a.t === 'card'));
  const x = (step, c) => action(step, 'move', c.id).x;
  moved.sort((a, b) => x(transfer, a) - x(transfer, b));
  assert.deepEqual(moved.map(card).concat(packet(action(transfer, 'repacket'))), deck);
  const first = moved.shift();
  assert.equal(card(first), deck.shift());
  assert.ok(moved.every(c => x(aside, first) < x(aside, c)));
  moved.push(action(deal, 'card'));
  moved.sort((a, b) => x(deal, a) - x(deal, b));
  assert.deepEqual(moved.map(card), ['A♦','K♠','3♥']);
  assert.deepEqual(moved.map(card).concat(packet(action(deal, 'repacket'))), deck);
  assert.equal(action(reveal, 'flip', moved.at(-1).id).to, 'up');
  for (let value = 1; value <= 13; value++) {
    const cards = Array.from({length:52}, (_, i) => i);
    for (let i = 0; i < value; i++) cards.unshift(cards.pop());
    cards.shift();
    assert.equal(cards.splice(0, value).at(-1), 0);
  }
});

test('Double Undercut keeps the seven below the gap until the second transfer', () => {
  const cards = new Map();
  let gap;
  const states = Array.from(ANIMS.t46.steps, step => {
    for (const a of step.actions) {
      if (a.t === 'card') cards.set(a.id, {...a});
      if (a.t === 'move') Object.assign(cards.get(a.id), a);
      if (a.t === 'label' && a.id === 'gap') gap = a.x;
      if (a.t === 'unlabel' && a.id === 'gap') gap = undefined;
    }
    const row = [...cards.values()].sort((a,b) => a.x - b.x);
    const order = row.map(card);
    if (gap !== undefined) order.splice(row.findIndex(c => c.x > gap), 0, '|');
    return order.join(' ');
  });
  assert.deepEqual(states, [
    'A♣ 2♣ | 7♥ 4♣ 5♣', 'A♣ 2♣ | 7♥ 4♣ 5♣', '5♣ A♣ 2♣ | 7♥ 4♣',
    '7♥ 4♣ 5♣ A♣ 2♣', '7♥ 4♣ 5♣ A♣ 2♣'
  ]);
  assert.equal(card(cards.get(action(ANIMS.t46.steps.at(-1), 'flip').id)), '7♥');
});

test('Princess Card Trick leaves all five originals hidden, pockets one mate and shows four', () => {
  const [setup, show, lower, exchange, pocket, finish] = ANIMS.t48.steps;
  const originals = packet(action(setup, 'packet', 'originals'));
  const mates = packet(action(setup, 'packet', 'mates'));
  assert.equal(new Set(originals.concat(mates)).size, 10);
  assert.deepEqual(Array.from(action(show,'spread').cards, card), originals);
  assert.ok(action(setup, 'palm', 'mates'));
  assert.ok(action(lower, 'palm', 'originals'));
  assert.deepEqual(packet(action(lower, 'packet', 'originals')), originals);
  assert.ok(action(exchange, 'move', 'originals').x < action(exchange, 'move', 'mates').x);
  assert.equal(card(action(pocket, 'card', 'pocket')), mates.shift());
  assert.ok(action(pocket, 'palm', 'pocket'));
  assert.deepEqual(packet(action(pocket, 'repacket', 'mates')), mates);
  assert.deepEqual(Array.from(action(finish,'spread').cards, card), mates);
  assert.equal(mates.length, 4);
  assert.equal(action(finish,'spread').face, 'up');
  for (const step of [exchange, pocket, finish]) {
    assert.ok(!step.actions.some(a => a.t === 'unpalm' || (a.t === 'remove' && a.id === 'originals')));
  }
});

test('Kruskal Count leads every permitted start to the written prediction', () => {
  const [start, pick, jump, again, stop, reveal] = ANIMS.t61.steps;
  const row = Array.from(action(start, 'spread').cards, card);
  assert.ok(html.includes(row.join(', ')));
  const path = i => {
    const visited = [];
    while (i < row.length) {
      visited.push(row[i]);
      const rank = row[i].slice(0, -1);
      i += Number(rank) || (rank === 'A' ? 1 : 5);
    }
    return visited;
  };
  for (let i = 0; i < 8; i++) assert.equal(path(i).at(-1), 'K♦');
  const marked = [pick, jump, again].flatMap(step => Array.from(step.actions)
    .filter(a => a.t === 'hi' && a.on).map(a => row[Number(a.id.slice(1))]));
  assert.deepEqual(marked, path(0));
  assert.equal(path(9).at(-1), '6♣');
  assert.match(pick.caption, /first eight/);
  assert.match(stop.caption, /stay on the K♦/);
  assert.match(action(reveal, 'note').text, /K♦/);
});
