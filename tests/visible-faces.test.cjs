const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const context = vm.createContext({window: {}});
vm.runInContext(readFileSync(join(__dirname, '..', 'anims.js'), 'utf8'), context);
const { ANIMS } = context;
const changes = [9, 84, 123, 124, 125, 134, 144, 145];
const lessons = [...changes, 33, 41, 45, 54, 60, 71, 85, 87, 98, 106, 110, 119, 143,
  152, 154, 162, 174, 175, 178, 179, 182, 190, 192, 194, 212, 220];
const face = c => c.rank + c.suit;
const visible = c => !c.ghost && !c.palmed;

// Track loose cards, including those that stay concealed in Audience view.
function frames(n) {
  const cards = {};
  return Array.from(ANIMS['t' + n].steps, step => {
    for (const a of step.actions) {
      const c = cards[a.id];
      if (a.t === 'card') cards[a.id] = {...a};
      if (a.t === 'fan' || a.t === 'spread') {
        const prefix = a.prefix || (a.t === 'fan' ? 'fan' : 'sp');
        for (let i = 0; i < (a.count || a.cards.length); i++) {
          const card = a.cards?.[i] || {};
          cards[card.id || prefix + i] = {face: a.face || 'down', ...card};
        }
      }
      if (a.t === 'remove') delete cards[a.id];
      if (!c) continue;
      if (a.t === 'move') Object.assign(c, a);
      if (a.t === 'palm' || a.t === 'unpalm') c.palmed = a.t === 'palm';
      if (a.t === 'reveal') c.ghost = false;
      if (a.t === 'flip') c.face = a.to;
      if (a.t === 'hi') c.highlight = a.on;
    }
    return structuredClone(cards);
  });
}

test('face-up examples have real identities, including flips, spreads and fans', () => {
  for (const n of lessons) {
    for (const [index, cards] of frames(n).entries()) {
      for (const [id, card] of Object.entries(cards)) {
        const where = 't' + n + ', step ' + (index + 1) + ', ' + id;
        if (card.face !== 'down') assert.match(face(card), /^(10|[A2-9JQK])[♣♠♦♥]$/, where);
        if (card.secret) assert.equal(face(card.secret), face(card), where);
      }
    }
  }
});

test('each color change starts with the ace and finishes on the seven in Audience view', () => {
  for (const n of changes) {
    const states = frames(n);
    const start = Object.values(states[0]);
    assert.deepEqual(start.filter(visible).map(face), ['A♠'], 't' + n);
    assert.deepEqual(start.filter(c => !visible(c)).map(face), ['7♥'], 't' + n);
    const end = Object.values(states[ANIMS['t' + n].steps.findIndex(s => s.climax)]);
    const seven = end.find(c => visible(c) && c.highlight && c.face === 'up');
    assert.equal(face(seven), '7♥', 't' + n);
    // A pair that finishes together must be squared, with the old face behind.
    for (const c of end.filter(c => visible(c) && c !== seven)) {
      assert.deepEqual([c.x, c.y], [seven.x, seven.y], 't' + n);
      assert.ok(c.z < seven.z, 't' + n);
    }
  }
});

test('the seven disappears from the search spread and returns from the pocket', () => {
  const states = frames(85);
  assert.ok(states.every(s => face(s.sel) === '7♥'));
  const spread = Object.values(states[4]).filter(visible);
  assert.equal(spread.length, 51);
  assert.equal(new Set(spread.map(face)).size, 51);
  assert.ok(spread.every(c => c.face === 'up' && face(c) !== '7♥'));
  assert.ok(visible(states[5].sel));
});

test('the pop-up is visible before the turnover and rises in two stages', () => {
  const [buried, rise, pause, show] = frames(190).map(s => s.sel);
  assert.ok(!visible(buried));
  assert.ok(visible(rise) && visible(pause) && visible(show));
  assert.ok(buried.y > rise.y && rise.y > pause.y);
  assert.deepEqual([rise.face, pause.face, show.face], ['down', 'down', 'up']);
  assert.equal(face(show), '7♥');
});

test('the index fan has seven different faces and the changing deck shows 52', () => {
  for (const [n, count] of [[212, 7], [87, 52]]) {
    const cards = Object.values(frames(n)[1]).filter(visible);
    assert.equal(cards.length, count);
    assert.equal(new Set(cards.map(face)).size, count);
    assert.ok(cards.every(c => c.face === 'up'));
  }
  const backs = Object.values(frames(87).at(-1));
  assert.equal(backs.length, 52);
  assert.ok(backs.every(c => c.face === 'down'));
});
