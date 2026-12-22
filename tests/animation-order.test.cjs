const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');
const sandbox = {window:{}};
vm.runInNewContext(readFileSync(join(__dirname,'../anims.js'),'utf8'), sandbox);
const {t30,t59,t74,t83,t173} = sandbox.ANIMS;
const name = card => card.rank + card.suit;
function packet(step, id) {
  const action = step.actions.find(a => a.id === id && a.cards);
  return Array.from(action.cards).reverse().flatMap(c => c.bulk ? Array(c.bulk).fill('.') : name(c));
}

test('The Clock Trick puts the actual dealt rank at every hour, clockwise from one', () => {
  const [start, deal, , show] = t30.steps;
  const deck = packet(start, 'd');
  const hours = deal.actions.filter(a => /^h\d+$/.test(a.id));
  assert.equal(hours.length, 12);
  for (const [i, card] of hours.entries()) {
    assert.equal(name(card), deck[i]);
    assert.equal(card.face, 'down');
    const angle = (i+1) * Math.PI / 6;
    assert.ok(Math.abs((card.x-47)/25 - Math.sin(angle)) < 0.01);
    assert.ok(Math.abs((52-card.y)/29 - Math.cos(angle)) < 0.01);
  }
  assert.equal(name(deal.actions.find(a => a.id === 'king')), deck[12]);
  assert.ok(show.actions.find(a => a.id === 'king' && a.t === 'flip').afterMs > 0);
});

test('Further Than That preserves the aces and the royal flush for all ten numbers', () => {
  const steps = t59.steps;
  for (let n = 10; n <= 19; n++) {
    const deck = packet(steps[0], 'deck');
    const pile = deck.splice(0,n).reverse();
    if (n === 13) assert.deepEqual(pile, packet(steps[1], 'pile'));
    for (let i = 1; i < 1+n%10; i++) deck.unshift(pile.shift());
    assert.deepEqual(pile, packet(steps[2], 'pile'));
    assert.deepEqual(deck, packet(steps[2], 'deck'));
    for (const letter of 'ACEOFSPADE') pile.push(pile.shift());
    assert.deepEqual(pile.splice(0,4), ['A♠','A♣','A♦','A♥']);
    assert.deepEqual(deck.splice(0,4), ['10♠','J♠','Q♠','K♠']);
  }
});

test('the last pile gives away three aces after uneven cuts and keeps the fourth', () => {
  const steps = t74.steps;
  for (const sizes of [[13,11,16,12],[6,6,6,34],[22,17,7,6]]) {
    const deck = packet(steps[0],'deck');
    const piles = sizes.slice().reverse().map(n => deck.splice(0,n)).reverse();
    function compare(step) {
      if (sizes[0] === 13) piles.forEach((pile,i) => assert.deepEqual(pile, packet(steps[step],'p'+i)));
    }
    compare(1);
    for (const [i,pile] of piles.entries()) {
      pile.push(...pile.splice(0,3));
      for (const other of piles) if (other !== pile) other.unshift(pile.shift());
      if (i !== 1) compare([2,null,3,4][i]);
    }
    assert.deepEqual(piles.map(p => p[0]), ['A♠','A♥','A♦','A♣']);
  }
});

test('the injog sits above the four retained cards and is lifted with the seven', () => {
  const [start,take,jog, ,lift,finish] = t83.steps;
  const deck = packet(start, 'right');
  const four = deck.splice(0,4);
  assert.deepEqual(four,packet(take,'left'));
  assert.deepEqual(deck.slice(1),packet(jog,'right'));
  assert.ok(lift.actions.some(a => a.id === 'mark' && a.x === lift.actions.find(b => b.id === 'right').x));
  assert.deepEqual(packet(finish,'left'),four.concat(deck));
});

test('Matching the Cards accounts for the whole deck and pairs each tenth card', () => {
  const [start, ,first,rest,pair] = t173.steps;
  const deck = packet(start,'deck'), predictions = packet(start,'predictions');
  assert.equal(deck.length + predictions.length, 52);
  const row = [first,rest].flatMap(s => s.actions.filter(a => a.t === 'card').map(name));
  assert.deepEqual(row, [9,19,29,39].map(i => deck[i]));
  assert.deepEqual(Array.from(pair.actions.filter(a => a.t === 'card'),name),predictions);
  assert.equal(packet(rest,'out').length,36);
  assert.equal(packet(rest,'deck').length,8);
  row.forEach((c,i) => {
    assert.equal(c[0],predictions[i][0]);
    assert.notEqual(c[1],predictions[i][1]);
    assert.equal('♥♦'.includes(c[1]), '♥♦'.includes(predictions[i][1]));
  });
});
