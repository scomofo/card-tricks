const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const read = file => readFileSync(join(__dirname, '..', file), 'utf8');
const sandbox = {window: {}};
vm.runInNewContext(read('anims.js'), sandbox);
const scenes = sandbox.ANIMS;

test('the self-working set has ten complete lessons with matching moves and stills', () => {
  const section = read('index.html').split('id="self-workers">')[1].split('</section>')[0];
  const articles = [...section.matchAll(/<article class="trick reveal" id="(t\d+)">([\s\S]*?)<\/article>/g)];
  assert.equal(articles.length, 10);
  articles.forEach(([, id, html], index) => {
    assert.equal(id, 't' + (241 + index));
    const { steps, check } = scenes[id];
    const headings = [...html.matchAll(/<li><strong>([^<]+)\.<\/strong>/g)].map(m => m[1]);
    assert.deepEqual(Array.from(steps, step => step.title), headings, id);
    const preview = Number(html.match(/data-preview="(\d+)"/)?.[1]);
    assert.ok(steps[preview-1], id);
    assert.ok(check?.question && check?.why && check.choices.length === 3, id);
    assert.equal(steps.filter(step => step.climax).length, 1, id);
    assert.ok(html.includes('data-reference="frames"') && html.includes('notes-toggle-btn'), id);
  });
});

// Both eight-card lessons show dealing order from left to right.
function eightCardFrames(scene) {
  const cards = new Map();
  return Array.from(scene.steps, ({ actions }) => {
    for (const a of actions) {
      if (a.t === 'card') cards.set(a.id, { ...a });
      if (a.t === 'move') Object.assign(cards.get(a.id), { x: a.x, y: a.y });
      if (a.t === 'flip') cards.get(a.id).face = a.to;
      if (a.t === 'remove') cards.delete(a.id);
    }
    assert.equal(cards.size, 8);
    return Array.from(cards.values(), card => ({ ...card })).sort((a, b) => a.x - b.x);
  });
}

test('t241 reverses one half and every one of 70 possible interlaces gives four color pairs', () => {
  const frames = eightCardFrames(scenes.t241);
  const [start, split, shuffle] = frames;
  const ids = cards => cards.map(c => c.id);
  const red = c => '♥♦'.includes(c.suit);
  const left = start.slice(0, 4).reverse(), right = start.slice(4);
  assert.deepEqual(ids(split), ids(left.concat(right)));
  const orders = new Set();
  function weave(a, b, row) {
    if (a.length) weave(a.slice(1), b, row.concat(a[0]));
    if (b.length) weave(a, b.slice(1), row.concat(b[0]));
    if (row.length !== 8) return;
    for (let i = 0; i < 8; i += 2) assert.notEqual(red(row[i]), red(row[i + 1]));
    orders.add(ids(row).join(','));
  }
  weave(left, right, []);
  assert.equal(orders.size, 70);
  assert.ok(orders.has(ids(shuffle).join(',')));
  assert.deepEqual(ids(frames.at(-1)), ids(shuffle));
  assert.ok(frames.at(-1).every(c => c.face === 'up'));
});

test('t242 deals down before sliding under, leaving the eighth card for the reveal', () => {
  const frames = eightCardFrames(scenes.t242);
  const hand = frames[0].map(c => c.id), table = [];
  assert.equal(hand[7], 'choice');
  // The first discard and transfer are separate steps. Later steps combine them.
  for (const [i, frame] of frames.slice(1, -1).entries()) {
    if (i !== 1) table.push(hand.shift());
    if (i !== 0 && hand.length > 1) hand.push(hand.shift());
    assert.deepEqual(frame.filter(c => c.face === 'down').map(c => c.id), hand);
    assert.deepEqual(frame.filter(c => c.face === 'up').map(c => c.id), table);
  }
  assert.deepEqual(hand, ['choice']);
  assert.equal(frames.at(-1).find(c => c.id === 'choice').face, 'up');
});

test('Piles of 13 uses all 52 cards and leaves the rank of the unturned starter', () => {
  const steps = scenes.t243.steps;
  const packet = (i, id) => steps[i].actions.find(a => a.id === id && a.cards).cards;
  const size = cards => cards.reduce((n, card) => n + (card.bulk || 1), 0);
  const piles = [packet(2, 'first'), packet(3, 'second'), packet(3, 'third')];
  const values = piles.map(pile => {
    const rank = pile.at(-1).rank;
    return ({ A: 1, J: 11, Q: 12, K: 13 })[rank] || Number(rank);
  });
  const rest = size(packet(3, 'rest'));
  assert.equal(piles.reduce((n, pile) => n + size(pile), rest), 52);
  piles.forEach((pile, i) => {
    assert.equal(size(pile), 14 - values[i]);
    assert.equal(rest - 10 - values[(i + 1) % 3] - values[(i + 2) % 3], values[i]);
  });
  assert.equal(size(packet(5, 'discard')), 10 + values[0] + values[1]);
  assert.equal(size(packet(5, 'rest')), values[2]);
  assert.equal(steps.at(-1).actions.find(a => a.t === 'card').rank, piles[2].at(-1).rank);
});

test('Nine-Card Spelling lands on C for every English rank and plural suit', () => {
  const steps = scenes.t244.steps;
  const position = i => {
    const packet = steps[i].actions.find(a => a.id === 'all' && a.cards);
    const topFirst = Array.from(packet.cards).reverse().flatMap(card =>
      card.bulk ? Array(card.bulk).fill(null) : [card.rank + card.suit]);
    const n = topFirst.indexOf('7♥') + 1;
    assert.equal(topFirst.length, 9);
    assert.deepEqual(Array.from(packet.exposedRange), [n, n]);
    return n;
  };
  const [start, afterRank, afterOf] = [1, 3, 4].map(position);
  assert.equal(start, 3);
  const final = steps.at(-1).actions;
  const reveal = final.find(a => a.t === 'spread').count + 1;
  assert.equal(reveal, 'MAGIC'.length);
  for (const rank of 'ACE TWO THREE FOUR FIVE SIX SEVEN EIGHT NINE TEN JACK QUEEN KING'.split(' ')) {
    for (const suit of ['CLUBS', 'DIAMONDS', 'HEARTS', 'SPADES']) {
      const hand = Array.from({length: 9}, (_, i) => i + 1);
      for (const [word, expected] of [[rank, afterRank], ['OF', afterOf], [suit, reveal]]) {
        const dealt = [];
        for (const letter of word) dealt.unshift(hand.shift());
        hand.push(...dealt);
        assert.equal(hand.indexOf(start) + 1, expected, rank + ' OF ' + suit + ' after ' + word);
      }
    }
  }
});

test('Blindfold Balance turns only the counted packet and leaves three faces on each side', () => {
  const steps = scenes.t245.steps;
  const actions = (i, type) => Array.from(steps[i].actions).filter(a => a.t === type);
  const [taken, rest] = actions(3, 'packet');
  const faces = cards => cards.filter(card => card.face === 'up').length;
  const cardId = card => card.rank + card.suit;
  assert.equal(taken.cards.length, actions(1, 'flip').length);
  assert.deepEqual([faces(taken.cards), faces(rest.cards)], [1, 3]);
  const [turn] = actions(4, 'spread');
  const flips = actions(4, 'flip');
  assert.deepEqual(Array.from(turn.cards, cardId), Array.from(taken.cards, cardId));
  const turned = Array.from(turn.cards, (card, i) => flips.find(a => a.id === turn.prefix + i).to);
  assert.deepEqual(turned, Array.from(taken.cards, c => c.face === 'up' ? 'down' : 'up'));
  const other = actions(5, 'spread').flatMap(a => Array.from(a.cards));
  assert.deepEqual(other.map(cardId), Array.from(rest.cards, cardId).reverse());
  assert.equal(turned.filter(face => face === 'up').length, faces(other));
});

test('Magic Square uses 16 unique cards and totals ten across every promised group', () => {
  const [setup, layout, hide, , reveal] = scenes.t246.steps;
  const cards = new Map();
  for (const a of setup.actions) {
    for (const c of a.cards || [a]) if (c.rank) cards.set(c.id, c);
  }
  const moves = Array.from(layout.actions).filter(a => a.t === 'move').sort((a,b) => a.y - b.y || a.x - b.x);
  const grid = moves.map(m => cards.get(m.id));
  assert.equal(new Set(grid.map(c => c.rank + c.suit)).size, 16);
  const total = indices => indices.reduce((sum, i) => sum + (grid[i].rank === 'A' ? 1 : +grid[i].rank), 0);
  for (let i = 0; i < 4; i++) {
    for (const line of [[0,1,2,3].map(j => 4*i+j), [0,1,2,3].map(j => 4*j+i)]) {
      assert.equal(total(line), 10);
      assert.equal(new Set(line.map(j => grid[j].suit)).size, 4);
    }
  }
  for (const group of [[0,5,10,15], [3,6,9,12], [0,3,12,15]]) assert.equal(total(group), 10);
  for (const i of [0,1,2,4,5,6,8,9,10]) assert.equal(total([i,i+1,i+4,i+5]), 10);
  const hidden = hide.actions.find(a => a.t === 'flip').id;
  assert.equal(hidden, grid[5].id);
  assert.equal(grid[5].rank + grid[5].suit, '3♦');
  assert.ok(reveal.actions.some(a => a.t === 'flip' && a.id === hidden && a.to === 'up'));
});

test('t247 matches every pair for all 120 ways to split the moves', () => {
  const { steps } = scenes.t247;
  const cards = new Map();
  for (const a of steps[0].actions) if (a.t === 'card') cards.set(a.id, { ...a });
  const order = () => [...cards.values()].sort((a,b) => a.x - b.x);
  const ranks = order().map(c => c.rank);
  function trySplits(left, right) {
    if (!left.length) return 1;
    let paths = 0;
    const rotate = (row, n) => row.slice(n).concat(row.slice(0, n));
    for (let i = 0; i < left.length; i++) {
      const a = rotate(left, i), b = rotate(right, left.length - 1 - i);
      assert.equal(a.shift(), b.shift());
      paths += trySplits(a, b);
    }
    return paths;
  }
  assert.equal(trySplits(ranks.slice(0,5), ranks.slice(5)), 120);

  const revealed = [];
  for (const step of steps.slice(1)) {
    const down = order().filter(c => c.face === 'down');
    const flips = Array.from(step.actions).filter(a => a.t === 'flip');
    for (let i = 0; i < flips.length; i += 2) {
      const left = down[i / 2], right = down[(down.length + i) / 2];
      assert.equal(left.rank, right.rank);
      assert.deepEqual([flips[i].id, flips[i+1].id], [left.id, right.id]);
      revealed.push(left.rank);
    }
    for (const a of step.actions) {
      if (a.t === 'move') cards.get(a.id).x = a.x;
      if (a.t === 'flip') cards.get(a.id).face = a.to;
      if (a.t === 'remove') cards.delete(a.id);
    }
  }
  assert.deepEqual(revealed, ['3','5','4','A','2']);
});

test('t248 uses 25 distinct cards and the four answers identify every rank', () => {
  const { steps } = scenes.t248;
  const cards = new Map();
  for (const a of steps[0].actions) if (a.t === 'card') cards.set(a.id, a);
  assert.equal(new Set([...cards.values()].map(c => c.rank + c.suit)).size, 25);
  const ranks = 'A 2 3 4 5 6 7 8 9 10 J Q K'.split(' ');
  const packets = Array.from(steps.slice(1, 5), step => Array.from(step.actions)
    .filter(a => a.t === 'flip' && a.to === 'up').map(a => cards.get(a.id).rank));
  assert.deepEqual(packets.map(p => p[0]), ['A','2','4','8']);
  for (const [i, rank] of ranks.entries()) {
    const sum = packets.reduce((n, packet, bit) => n + (packet.includes(rank) ? 2 ** bit : 0), 0);
    assert.equal(sum, i + 1, rank);
  }
  const reveal = steps.at(-1).actions.find(a => a.t === 'hi' && a.on);
  assert.equal(cards.get(reveal.id).rank, 'J');
});

test('t249 cancels pairs of ten and reveals the missing heart, including the five exception', () => {
  const {steps} = scenes.t249;
  const values = new Map(steps[0].actions.filter(a => a.t === 'card').map(a => [a.id, a.rank === 'A' ? 1 : Number(a.rank)]));
  assert.deepEqual([...values.values()].sort(), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const shown = steps.slice(1, -1).flatMap(s => s.actions).filter(a => a.t === 'flip' && a.to === 'up');
  const visible = new Set(shown.map(a => values.get(a.id)));
  assert.equal(visible.size, 8);
  const missing = ranks => 10 - ([...ranks].find(r => !ranks.has(10 - r)) ?? 5);
  const reveal = steps.at(-1).actions.find(a => a.t === 'flip' && a.to === 'up');
  assert.equal(values.get(reveal.id), missing(visible));
  assert.equal(values.get(reveal.id), 7);
  assert.equal(scenes.t249.check.choices[0], "Five");
  for (const rank of values.values()) {
    const rest = new Set(values.values());
    rest.delete(rank);
    assert.equal(missing(rest), rank);
  }
});

test('t250 deals every fourth card to the same table after the cut and saves all kings for last', () => {
  const {steps} = scenes.t250;
  const ranks = new Map(steps[0].actions.filter(a => a.t === 'card').map(a => [a.id, a.rank]));
  const order = step => [...step.actions].filter(a => a.t === 'move' && a.z).sort((a, b) => b.z - a.z).map(a => a.id);
  const original = order(steps[2]), cut = order(steps[3]);
  assert.equal(original.map(id => ranks.get(id)).join(''), 'AKQJ'.repeat(4));
  assert.deepEqual(cut, original.slice(6).concat(original.slice(0, 6)));
  const tables = new Map(steps.slice(4, 6).flatMap(s => s.actions).filter(a => a.t === 'move').map(a => [a.id, a.x]));
  const seats = [...new Set(tables.values())].sort((a, b) => a - b);
  assert.equal(seats.length, 4);
  cut.forEach((id, i) => assert.equal(tables.get(id), seats[i % 4]));
  const reveal = steps.at(-1).actions.filter(a => a.t === 'flip' && a.to === 'up');
  assert.deepEqual(new Set(reveal.map(a => a.id)), new Set(cut.filter(id => ranks.get(id) === 'K')));
});
