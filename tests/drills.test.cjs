const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');
const {packet, columns, gather, breakState} = require('../drills.js');
const createProgress = require('../progress.js');

test('a fresh packet samples the full pack without replacement', () => {
  const draw = packet(52);
  assert.deepEqual(draw.sort((a,b) => a-b), Array.from({length:52}, (_,i) => i));
  assert.deepEqual(packet(2, () => 0), [0,1]);
  assert.deepEqual(packet(2, () => .9999), [51,50]);
});

test('deal across seven rows and turn each column face down before stacking', () => {
  const cards = packet(21, () => 0);
  const piles = columns(cards);
  assert.deepEqual(piles[2], [2,5,8,11,14,17,20]);
  assert.deepEqual(gather(piles, [2,0,1]), [
    19,16,13,10,7,4,1, 18,15,12,9,6,3,0, 20,17,14,11,8,5,2
  ]);
  assert.deepEqual(columns(cards), piles, 'the earlier deal is intact for undo');
});

test('all 21 choices reach eleventh in three gathers, with either outside pile on top', () => {
  const start = packet(21);
  for (const choice of start) {
    for (let mask = 0; mask < 8; mask++) {
      let cards = start;
      for (const [round, radius] of [3,1,0].entries()) {
        const piles = columns(cards);
        const named = piles.findIndex(pile => pile.includes(choice));
        const others = [0,1,2].filter(i => i !== named);
        if (mask & (1 << round)) others.reverse();
        if (round === 2) assert.equal(piles[named][3], choice);
        cards = gather(piles, [others[0], named, others[1]]);
        assert.equal(new Set(cards).size, 21);
        assert.ok(Math.abs(cards.indexOf(choice) - 10) <= radius);
      }
      assert.equal(cards[10], choice);
    }
  }
});

test('lifting at the rear can miss the break on either side of the useful range', () => {
  assert.equal(breakState(0), 'lost');
  assert.equal(breakState(16), 'held');
  assert.equal(breakState(100), 'open');
});

// Exercise the actual drill callbacks with the same progress store as the page.
// Only the controls and the few static slots the drills update are needed here.
function lesson(id) {
  function element() {
    const slots = new Map();
    return {
      children:[], style:{setProperty(){}}, classList:{add(){},toggle(){}},
      set innerHTML(html) { this.html = html; this.children = []; },
      append(el) { this.children.push(el); },
      replaceChildren(...els) { this.children = els; },
      contains() { return false; }, focus(){}, remove(){},
      setAttribute(key,value) { this[key] = value; },
      querySelector(key) {
        if (!slots.has(key)) slots.set(key, element());
        return slots.get(key);
      }
    };
  }

  const host = element(), school = createProgress();
  const context = {document:{createElement:element}, window:{SchoolCards:{face:() => ''}}};
  vm.runInNewContext(readFileSync(join(__dirname, '../drills.js'), 'utf8'), context);
  const progress = () => school.get(id);
  const record = (kind, ok, detail) => school.record(id, kind, ok, detail);
  context.window.SchoolDrills.mount(host, id, {record, progress});
  const slot = selector => host.children[0].querySelector(selector);
  const actions = () => slot('.sd-actions').children;
  const click = text => {
    const button = actions().find(el => el.textContent === text);
    assert.ok(button, text);
    button.onclick();
  };
  const adjust = value => {
    const control = actions()[0].querySelector('input');
    control.valueAsNumber = value;
    control.oninput();
  };
  return {slot, click, adjust, progress};
}

test('the release follows the right contact and credits just one push', () => {
  const {slot, progress} = lesson('t206');
  const [card, index, pair, pinky, thumb] = slot('.sd-grip').children;
  assert.ok(card.disabled);
  thumb.onclick();
  assert.match(progress().mistake, /index/);
  for (const point of [index, pair, pinky, thumb]) point.onclick();
  pinky.onclick();
  assert.ok(card.disabled);
  pair.onclick();
  assert.equal(card.disabled, false);
  card.onclick();
  card.onclick();
  assert.equal(progress().correctDrills, 1);
  assert.equal(progress().reps, 0);
});

test('lost and visible breaks give different feedback before a successful retry', () => {
  const {adjust, click, progress} = lesson('t65');
  adjust(0);
  click('Check my break');
  assert.match(progress().mistake, /slipped/);
  adjust(90);
  click('Check my break');
  assert.match(progress().mistake, /shows/);
  adjust(15);
  click('Check my break');
  assert.equal(progress().correctDrills, 1);
  assert.equal(progress().weak, false);
});

test('a squared double earns a drill, a split resets physical reps, and 20 clean reps meet the goal', () => {
  const {slot, click, adjust, progress} = lesson('t4');
  click('Lift two');
  adjust(10);
  click('Turn the pair over');
  assert.match(progress().mistake, /corner/);
  adjust(50);
  click('Turn the pair over');
  click('Turn both back');
  click('Deal one');
  assert.equal(progress().correctDrills, 1);
  assert.equal(progress().streak, 0);
  click('Practise with a deck');
  click('They matched');
  click('I saw a split');
  assert.equal(progress().streak, 0);
  for (let i = 0; i < 20; i++) click('They matched');
  assert.equal(progress().streak, 20);
  assert.match(slot('.sd-feedback').textContent, /20 clean reps/);
  assert.equal(progress().runs, 0);
});
