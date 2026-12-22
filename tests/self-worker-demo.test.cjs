const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');
const source = readFileSync(join(__dirname, '../anims.js'), 'utf8');

// Step through actual player callbacks without relying on the host's clock.
function demo(id, reduced = false) {
  const pending = new Map();
  const schedule = (fn, ms = 0) => { pending.set(fn, ms); return fn; };
  const cancel = fn => pending.delete(fn);
  function element() {
    const classes = new Set();
    return {
      set className(value) { value.split(' ').forEach(c => classes.add(c)); },
      style: {setProperty() {}}, setAttribute() {}, appendChild() {}, dispatchEvent() {},
      classList: {
        add: c => classes.add(c),
        contains: c => classes.has(c),
        toggle: (c, on) => on ? classes.add(c) : classes.delete(c)
      }
    };
  }
  const sandbox = {
    window: {matchMedia: () => ({matches:reduced})}, document: {createElement:element}, CustomEvent,
    requestAnimationFrame:schedule, cancelAnimationFrame:cancel,
    setTimeout:schedule, clearTimeout:cancel
  };
  vm.runInNewContext(source, sandbox);
  const player = sandbox.window.mountAnimPlayer({...element(), getAttribute: () => id});
  function next() {
    assert.equal(pending.size, 1, 'one pending frame or beat');
    const [[fn, ms]] = pending;
    pending.delete(fn);
    fn();
    return ms;
  }
  return {player, pending, next};
}

test('the Royal Reunion deals each card separately, left to right, in cut order', () => {
  const {player, next, pending} = demo('t250');
  const cut = player.anim.steps[3].actions.filter(a => a.t === 'move' && a.z).sort((a,b) => b.z-a.z);
  for (const [step, start, end] of [[4,0,4], [5,4,16]]) {
    player.goto(step);
    next(); // paint the start of the deal
    let elapsed = 0;
    for (let i = start; i < end; i++) {
      const delay = next();
      if (i > start) assert.ok(delay > 0);
      elapsed += delay;
      cut.forEach(({id}, j) => {
        assert.equal(player.objs[id].style.left, j <= i ? (14 + (j%4)*24) + '%' : '50%', id);
      });
    }
    assert.equal(pending.size, 0);
    assert.ok(elapsed + 720 < player.stepDelay(), 'last slide finishes before auto-advance');
  }
});

test('slow replay scales the deal, a seek cancels it, and reduced motion skips every wait', () => {
  const {player, next, pending} = demo('t250');
  player.goto(4);
  next(); next();
  const normal = next();
  player.replaySlow();
  next(); next();
  assert.equal(next(), 4 * normal);
  assert.ok(pending.size);
  player.goto(0);
  assert.equal(pending.size, 0);
  const still = demo('t250', true);
  still.player.goto(5);
  assert.equal(still.pending.size, 0);
  assert.equal(still.player.objs.Kh.style.left, '86%');
});

test('Gilbreath pauses for each prediction and Five Perfect Pairs saves the twos for last', () => {
  for (const [id, expected] of [['t241',[3,4,5,6,7,8]], ['t247',[2,4]]]) {
    const {player, next, pending} = demo(id);
    player.goto(player.anim.steps.length-1);
    next();
    for (const count of expected) {
      next();
      const cards = Object.values(player.objs).filter(el => el.classList.contains('pcard'));
      assert.equal(cards.filter(el => !el.classList.contains('facedown')).length, count);
    }
    assert.equal(pending.size, 0);
  }
});

test('after spelling HEARTS the three held cards go above the six before MAGIC', () => {
  const context = {window:{}};
  vm.runInNewContext(source, context);
  const [suit, gather] = context.ANIMS.t244.steps.slice(-3);
  const topFirst = (step, id) => Array.from(step.actions.find(a => a.id === id).cards)
    .reverse().flatMap(c => c.bulk ? Array(c.bulk).fill('.') : c.rank + c.suit);
  const held = topFirst(suit, 'held'), dealt = topFirst(suit, 'dealt');
  assert.equal(held.length, 3);
  assert.equal(dealt.length, 6);
  const all = topFirst(gather, 'all');
  assert.deepEqual(all, held.concat(dealt));
  assert.equal(all[4], '7♥');
});
