const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const read = name => readFileSync(join(__dirname, '..', name), 'utf8');
const html = read('index.html');
const context = vm.createContext({window: {}});
for (const name of ['anims.js', 'checks.js']) vm.runInContext(read(name), context);
const { ANIMS } = context;
const name = c => (c.rank || '') + (c.suit || '');

// Read each declared packet from the top and account for the loose cards too.
function trace(id, total) {
  const scene = ANIMS[id];
  const article = html.split('<article class="trick reveal" id="' + id + '">')[1].split('</article>')[0];
  const headings = [...article.matchAll(/<li><strong>([^<]+)\.<\/strong>/g)].map(m => m[1]);
  assert.deepEqual(Array.from(scene.steps, step => step.title), headings);
  assert.ok(article.includes('data-reference="frames" hidden'));
  assert.ok(scene.check?.why);
  assert.equal(scene.steps.filter(s => s.climax).length, 1);
  const piles = {};
  return Array.from(scene.steps, step => {
    for (const a of step.actions) {
      if (a.t === 'packet' || a.t === 'repacket') {
        piles[a.id] = Array.from(a.cards).reverse().flatMap(c => c.bulk
          ? Array(c.bulk).fill({face: c.face || 'down'}) : c);
      }
      if (a.t === 'spread') piles[a.prefix || 'sp'] = Array.from(a.cards || Array(a.count), c => ({face:a.face, ...c}));
      if (a.t === 'card') piles[a.id] = [{...a}];
      if (a.t === 'flip') piles[a.id][0].face = a.to;
      if (a.t === 'move' && piles[a.id][0].t === 'card') Object.assign(piles[a.id][0], {x:a.x, y:a.y});
      if (a.t === 'remove') delete piles[a.id];
    }
    assert.equal(Object.values(piles).flat().length, total, id + ' · ' + step.title);
    return structuredClone(piles);
  });
}

test('t94 leaves the card after the stop unseen through the top change', () => {
  const [setup, deal, approach, change, end] = trace('t94', 52);
  assert.equal(name(setup.left[0]), 'A♠');
  assert.equal(setup.six.length, 6);
  assert.deepEqual(deal.sp.map(name), setup.six.slice(0, 3).map(name));
  assert.ok(deal.sp.every(c => c.face === 'up'));
  assert.equal(name(setup.six[3]), '7♦');
  for (const frame of [deal, approach, change]) {
    assert.equal(name(frame.unseen[0]), '7♦');
    assert.equal(frame.unseen[0].face, 'down');
  }
  assert.ok(approach.ace[0].x < approach.unseen[0].x);
  assert.ok(change.ace[0].x > change.unseen[0].x);
  assert.equal(name(end.left[0]), '7♦');
  assert.equal(end.left[0].face, 'down');
  assert.equal(name(end.ace[0]), 'A♠');
  assert.equal(end.ace[0].face, 'up');
});

test('t95 reverses the 51 while the named card stays face up', () => {
  const [setup, search, split, bury, spread] = trace('t95', 52);
  assert.ok(setup.deck.every(c => c.face === 'down'));
  assert.ok(search.deck.every(c => c.face === 'up'));
  assert.equal(search.deck.length, 51);
  for (const frame of [search, split, bury, spread]) {
    assert.equal(name(frame.nine[0]), '9♦');
    assert.equal(frame.nine[0].face, 'up');
  }
  assert.ok([...bury.deck, ...bury.upper].every(c => c.face === 'down'));
  assert.equal(spread.first.length, bury.upper.length);
  assert.equal(spread.last.length, bury.deck.length);
  assert.equal(Object.values(spread).flat().filter(c => c.face === 'up').length, 1);
});

test('t104 deals the written stack in three columns and preserves every hand', () => {
  const [setup, predict, first, dealt, end] = trace('t104', 52);
  const order = setup.deck.slice(0, 15).map(name);
  assert.equal(new Set(order).size, 15);
  const text = html.split('id="t104">')[1].split('</article>')[0];
  assert.deepEqual(text.match(/[2-9AJQK][♥♣♦♠]/g).slice(0, 15), order);
  assert.deepEqual(predict.deck, setup.deck);
  assert.deepEqual(first.deck, setup.deck.slice(3));
  for (const [column, id] of ['left','middle','right'].entries()) {
    const hand = order.filter((_, pos) => pos % 3 === column);
    assert.deepEqual(first[id].map(name), hand.slice(0, 1));
    assert.deepEqual(dealt[id].map(name), hand.reverse());
  }
  assert.equal(dealt.deck.length, 37);
  assert.deepEqual(end.sp.map(name), dealt.middle.map(name).reverse());
  assert.deepEqual(end.sp.map(name), ['A♠','A♥','A♦','A♣','K♠']);
});

test('t105 writes the known suit first and every possible pick has that suit', () => {
  const steps = ANIMS.t105.steps;
  const frames = trace('t105', 7); // four cards and three slips
  const written = Array.from(steps.slice(1,4), step => step.actions.find(a => a.t === 'note').text);
  assert.deepEqual(written, ['♦', 'Q♣', '4']);
  for (const id of ['d1','d2','d3','d4']) assert.equal(frames[0][id][0].suit, written[0]);
  const slips = frame => [frame.suitSlip[0], frame.cardSlip[0], frame.numberSlip[0]];
  assert.ok(frames.slice(0,-1).every(frame => slips(frame).every(c => c.face === 'down')));
  const final = slips(frames.at(-1));
  assert.ok(final.every(c => c.face === 'up'));
  assert.deepEqual(final.map(name), written);
  assert.deepEqual(final.sort((a,b) => a.x-b.x).map(name), ['Q♣','4','♦']);
});

test('t120 takes single, single, pair, single and leaves all five on the right', () => {
  const [setup, singles, buckle, pair, last, check] = trace('t120', 5);
  const left = Object.values(setup).flat().sort((a,b) => b.z-a.z).map(name);
  const right = [];
  function take(n) { right.unshift(...left.splice(0,n)); }
  function verify(frame) {
    const cards = Object.values(frame).flat().sort((a,b) => a.x-b.x);
    assert.deepEqual(cards.slice(0,left.length).map(name), left);
    assert.deepEqual(cards.slice(left.length).map(name), right);
    assert.ok(cards.slice(0,left.length).every(c => c.x < 50));
    assert.ok(cards.slice(left.length).every(c => c.x >= 50));
  }
  take(1); take(1); verify(singles);
  assert.deepEqual(left, ['3♣','4♦','5♠']);
  assert.ok(buckle.five[0].y > buckle.four[0].y);
  take(2); verify(pair);
  assert.deepEqual(left, ['5♠']);
  take(1); verify(last);
  const proof = Object.values(check).flat().sort((a,b) => a.x-b.x);
  assert.ok(proof.every(c => c.face === 'up'));
  assert.deepEqual(proof.map(name), right.reverse());
});
