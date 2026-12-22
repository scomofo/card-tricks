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
const byHeight = (a,b) => b.z - a.z;
const byPosition = (a,b) => a.x - b.x;
const name = c => c.rank + c.suit;

// Reconstruct the actual cards and packet sizes after each teaching step.
function states(id, total) {
  const live = new Map();
  return Array.from(ANIMS[id].steps, step => {
    for (const a of step.actions) {
      if (['deck','packet','card'].includes(a.t)) live.set(a.id, {...a});
      if (a.t === 'spread') a.cards.forEach((c,i) => {
        live.set(c.id || (a.prefix || 'sp') + i, {x:a.x+i*a.dx, face:a.face, ...c});
      });
      if (a.t === 'repacket') live.get(a.id).cards = a.cards;
      if (a.t === 'move') Object.assign(live.get(a.id), a);
      if (a.t === 'flip') live.get(a.id).face = a.to;
      if (a.t === 'reveal') live.get(a.id).ghost = false;
      if (a.t === 'remove') assert.ok(live.delete(a.id));
    }
    const snapshot = Object.fromEntries(Array.from(live, ([key,c]) => {
      const size = c.cards ? c.cards.reduce((n,item) => n+(item.bulk || 1), 0) : c.n || 1;
      return [key, {...c, size}];
    }));
    assert.equal(Object.values(snapshot).reduce((n,c) => n+c.size, 0), total, id+' '+step.title);
    return snapshot;
  });
}

test('beginner demonstrations match the written method and retain a practice check', () => {
  for (const id of ['t1','t4','t160','t165','t195','t196']) {
    const article = html.split('<article class="trick reveal" id="'+id+'">')[1].split('</article>')[0];
    const headings = [...article.matchAll(/<li><strong>([^<]+)\.<\/strong>/g)].map(m => m[1]);
    assert.deepEqual(Array.from(ANIMS[id].steps, s => s.title), headings, id);
    assert.match(article, /<figure class="board-fig" data-reference="frames" hidden>/);
    assert.ok(ANIMS[id].check.why);
    assert.equal(ANIMS[id].steps.filter(s => s.climax).length, 1);
  }
});

test('key card deal pauses on the seven and sets aside the face-down ace before the reveal', () => {
  const [,returned,cut,deal,aside,show] = states('t1', 10);
  assert.deepEqual(Object.values(returned).sort(byHeight), [returned.sel, returned.deck, returned.key]);
  assert.deepEqual(Object.values(cut).sort(byHeight), [cut.pbot,cut.key,cut.sel,cut.ptop]);
  const up = Object.values(deal).filter(c => c.face === 'up').sort(byPosition);
  assert.equal(up.length, cut.pbot.size+1);
  assert.equal(name(up.at(-1)), '7♣');
  assert.equal(deal.sel.face, 'down');
  assert.equal(aside.sel.face, 'down');
  assert.ok(aside.sel.x > aside.key.x && aside.sel.x < aside.ptop.x);
  assert.equal(show.sel.face, 'up');
  assert.equal(name(show.sel), 'A♠');
});

test('double lift exposes one king, restores the pair, then deals and checks the seven', () => {
  const [,lift,,show,back,deal,proof] = states('t4', 52);
  assert.ok(lift.seven.ghost && show.seven.ghost);
  assert.equal(show.king.face, 'up');
  assert.ok(show.king.z > show.seven.z);
  assert.equal(back.king.face, 'down');
  assert.ok(back.seven.z > back.king.z);
  assert.equal(deal.seven.ghost, false);
  assert.equal(deal.seven.face, 'down');
  assert.equal(proof.seven.face, 'up');
  assert.equal(proof.king.face, 'down');
});

test('both cut-deeper lessons reverse and turn every card in each cut, then stop on the first back', () => {
  for (const id of ['t160','t165']) {
    const [start,first,lift,second,stop,show] = states(id, 7);
    const order = stage => Object.values(stage).sort(byPosition).map(c => [name(c),c.face]);
    const expected = order(start);
    const turn = n => expected.unshift(...expected.splice(0,n).reverse().map(([card,face]) =>
      [card,face === 'down' ? 'up' : 'down']));
    assert.equal(expected[0][0], 'A♠');
    turn(2);
    assert.deepEqual(order(first), expected);
    assert.deepEqual(order(lift), expected);
    assert.equal(Object.values(lift).filter(c => c.y < 50).length, 5);
    turn(5);
    assert.deepEqual(order(second), expected);
    assert.deepEqual(order(stop), expected);
    assert.deepEqual(order(stop).find(([,face]) => face==='down'), ['A♠','down']);
    assert.equal(show.ace.face, 'up');
    // The top-to-bottom diagram must agree with the visible stack in Audience.
    for (const stage of [start,first,lift,second]) {
      assert.deepEqual(Object.values(stage).sort(byHeight), Object.values(stage).sort(byPosition));
    }
  }
});

test('overhand shuffle peels onto the left pile, empties the right hand and squares all 52', () => {
  const [,first,second,empty,reset] = states('t195', 52);
  assert.ok(first.first.x < first.stock.x);
  assert.ok(second.second.z > second.first.z);
  assert.equal(second.stock.size, 34);
  assert.ok(Object.values(empty).every(p => p.x < 50));
  assert.deepEqual(Object.values(empty).sort(byHeight).map(p => p.size), [12,10,12,10,8]);
  assert.equal(reset.last.size, 52);
});

test('table riffle releases bottom cards before pushing the interleaved halves flush', () => {
  const [split,grip,release,weave,push,square] = states('t196', 6);
  assert.ok(Object.values(split).every(c => c.deg === 90 && c.face === 'down'));
  const hands = ANIMS.t196.steps[1].actions.filter(a => a.t === 'hand');
  assert.ok(hands.every(h => h.x > grip.l1.x && h.x < grip.r1.x && h.y > grip.l1.y));
  assert.ok(release.l1.x > release.l2.x && release.r1.x < release.r2.x);
  assert.deepEqual(Object.values(weave).sort(byHeight).map(c => c.id), ['r3','l3','r2','l2','r1','l1']);
  assert.ok(weave.r1.x-weave.l1.x < 1.4*weave.l1.w);
  assert.ok(push.r1.x-push.l1.x < weave.r1.x-weave.l1.x);
  assert.ok(Object.values(square).every(c => c.x === 50 && c.y === 50));
});
