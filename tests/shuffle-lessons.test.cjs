const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, writeFileSync, mkdtempSync, rmSync, copyFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');
const vm = require('node:vm');

const root = join(__dirname, '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const sandbox = { window: {} };
vm.runInNewContext(readFileSync(join(root, 'anims.js'), 'utf8'), sandbox);
const scenes = sandbox.ANIMS;

// Read the actual packets from each scene, in dealing order (top first).
// A dot marks one indifferent card. Only ranks and suits matter to the shuffle.
function trace(id) {
  const piles = {};
  const article = html.split('<article class="trick reveal" id="' + id + '">')[1].split('</article>')[0];
  const headings = [...article.matchAll(/<li><strong>([^<]+)\.<\/strong>/g)].map(m => m[1]);
  assert.deepEqual(Array.from(scenes[id].steps, s => s.title), headings, id + ' written and animated steps');
  return Array.from(scenes[id].steps, ({ actions, title }) => {
    for (const action of actions) {
      const { t, id, cards } = action;
      if (t === 'card') piles[id] = [action];
      if (t === 'remove') delete piles[id];
      if (t === 'packet' || t === 'repacket') {
        piles[id] = Array.from(cards).reverse().flatMap(c => c.bulk ? Array(c.bulk).fill({ face: c.face || 'down' }) : c);
      }
      if (t === 'flip') piles[id] = [{ ...piles[id][0], face: action.to }];
      if (t === 'spread') piles[action.prefix] = Array.from(cards, c => ({ face: action.face, ...c }));
    }
    const count = Object.values(piles).flat().length;
    assert.equal(count, id === 't19' ? 53 : 52, id + ' card count at ' + title);
    return { ...piles };
  });
}

function order(...groups) {
  return groups.flat().map(c => c.rank ? (c.duplicate ? 'red ' : '') + c.rank + c.suit : '.');
}

test('overhand control peels one card into the empty hand and covers it from above', () => {
  const [start, single, cover, finish, proof] = trace('t2');
  const right = order(start.stock);
  assert.equal(right[0], '7♣');
  const left = right.splice(0, 1);
  assert.deepEqual(order(single.sel), left);
  assert.deepEqual(order(single.stock), right);
  left.unshift(...right.splice(0, cover.peel.length));
  assert.deepEqual(order(cover.peel, cover.sel), left);
  assert.deepEqual(order(cover.stock), right);
  assert.deepEqual(order(finish.stock, finish.peel), right.concat(left));
  assert.deepEqual(order(proof.stock), right.concat(left).reverse());
  assert.equal(proof.stock[0].face, 'up');
});

test('Hindu force strips only from the top and returns the queen right above the break', () => {
  const [start, first, second, show, finish] = trace('t3');
  const right = order(start.stock);
  assert.equal(right.at(-1), 'Q♥');
  const left = right.splice(0, first.left.length);
  assert.deepEqual(order(first.stock), right);
  left.unshift(...right.splice(0, second.strip.length));
  assert.deepEqual(order(second.stock), right);
  assert.deepEqual(order(show.stock), right.slice().reverse());
  assert.equal(show.stock[0].face, 'up');
  assert.deepEqual(order(finish.stock, finish.left), right.concat(left));
  assert.equal(finish.stock.at(-1).face, 'down');
});

test('Triumph turns the lower group back over and leaves only the signature face up', () => {
  const [start, take, cover, turn, , cut, finish, spread] = trace('t13');
  const deck = order(start.stock);
  const first = deck.splice(0, take.first.length);
  const second = deck.splice(0, cover.second.length);
  assert.deepEqual(order(cover.second, cover.first), second.concat(first.slice().reverse()));
  assert.deepEqual(order(turn.stock, turn.first, turn.second), deck.concat(first, second.slice().reverse()));
  assert.equal(cut.second[0].face, 'up');
  assert.equal(finish.second[0].face, 'down');
  assert.deepEqual(order(spread.left, spread.signed, spread.right), second.concat('A♠', deck, first));
  assert.deepEqual(order(Object.values(spread).flat().filter(c => c.face === 'up')), ['A♠']);
});

test('Chicago Opener cuts both aces into position and tables the red one until the reveal', () => {
  const [start, , returned, covered, cut, display, table, force, reveal] = trace('t19');
  assert.deepEqual(order(start.mate, start.odd), ['A♠', 'red A♠']);
  const top = order(returned.stock, returned.mate);
  const bottom = order(returned.odd, returned.sel, returned.left);
  assert.deepEqual(order(covered.stock, covered.mate, covered.odd, covered.sel, covered.left), top.concat(bottom));
  assert.deepEqual(order(cut.odd, cut.sel, cut.left, cut.stock, cut.mate), bottom.concat(top));
  assert.deepEqual(order(display.stock), bottom.slice(2).concat(top));
  assert.equal(display.sel[0].face, 'up');
  assert.equal(table.odd[0].face, 'down');
  assert.deepEqual(order(force.stock).reverse(), order(table.sel, table.stock).slice(force.strip.length));
  assert.deepEqual(order(reveal.stock[0], reveal.odd), ['A♠', 'red A♠']);
  assert.equal(reveal.odd[0].face, 'up');
});

test('the duplicate exception applies only to the declared red ace in Chicago Opener', t => {
  const dir = mkdtempSync(join(tmpdir(), 'sleight-validator-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  copyFileSync(join(root, 'validate-anims.mjs'), join(dir, 'validate-anims.mjs'));
  writeFileSync(join(dir, 'index.html'), html);
  const source = readFileSync(join(root, 'anims.js'), 'utf8');
  writeFileSync(join(dir, 'anims.js'), source + '\nANIMS.t241 = ANIMS.t19;');
  const output = execFileSync(process.execPath, ['validate-anims.mjs', '--verbose'], { cwd: dir, encoding: 'utf8' });
  assert.doesNotMatch(output, /^t19:\n.*R1/m);
  assert.match(output, /^t241:\n.*R1 identity A\|♠/m);
});

test('False Cut reverses an uneven cut at the same break', () => {
  const [{up, lo}, , , final] = trace('t5');
  assert.deepEqual([up.length, lo.length], [20, 32]);
  function topPacket(step) {
    const moves = scenes.t5.steps[step].actions.filter(a => a.t === 'move' && a.z);
    return moves.sort((a, b) => b.z - a.z)[0].id;
  }
  assert.equal(topPacket(1), 'lo');
  assert.equal(topPacket(2), 'up');
  assert.deepEqual(order(final.stk), order(up, lo));
});

test('21-Card Trick deals the actual preceding stack and gathers the indicated column centrally', () => {
  const steps = scenes.t10.steps;
  let deck;
  for (let round = 0; round < 3; round++) {
    const deal = steps[2 * round].actions;
    const spreads = deal.filter(a => a.t === 'spread');
    const columns = Array.from(spreads, (a, i) => {
      assert.equal(a.deal.column, i);
      assert.equal(a.deal.columns, 3);
      return order(...a.cards);
    });
    const dealt = columns[0].flatMap((_, row) => columns.map(column => column[row]));
    assert.equal(new Set(dealt).size, 21);
    if (deck) assert.deepEqual(dealt, deck);
    const chosen = columns.findIndex(column => column.includes('9♥'));
    const mark = deal.find(a => a.t === 'hi');
    const prefix = spreads[chosen].prefix;
    assert.equal(mark.id, prefix + columns[chosen].indexOf('9♥'));
    const packet = steps[2 * round + 1].actions.find(a => a.t === 'packet');
    deck = order(...packet.cards).reverse();
    assert.deepEqual(deck.slice(7, 14), columns[chosen].reverse());
    assert.equal(deck.indexOf('9♥') + 1, [13, 10, 11][round]);
    assert.ok(packet.exposedLabel.includes(String(deck.indexOf('9♥') + 1)));
  }
  const reveal = steps.at(-1).actions;
  assert.deepEqual(order(...reveal.find(a => a.id === 'pile').cards), deck.slice(0, 10));
  assert.deepEqual(order(reveal.find(a => a.t === 'card')), [deck[10]]);
  assert.deepEqual(order(...reveal.find(a => a.t === 'repacket').cards).reverse(), deck.slice(11));
});

test('every initial choice in the 21-Card Trick reaches position eleven', () => {
  // Each face-up column reverses when turned face down. Seven cards go above it.
  let positions = Array.from({length: 21}, (_, i) => i + 1);
  const gathers = scenes.t10.steps.flatMap(step => step.actions.filter(a => a.exposedRange));
  assert.equal(gathers.length, 3);
  for (const {exposedRange: [first, last]} of gathers) {
    positions = positions.map(pos => 7 + (7 - Math.floor((pos - 1) / 3)));
    assert.equal(Math.min(...positions), first);
    assert.equal(Math.max(...positions), last);
  }
  assert.ok(positions.every(pos => pos === 11));
});
