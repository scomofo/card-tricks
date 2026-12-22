const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');
const read = file => readFileSync(join(__dirname,'..',file),'utf8');
const ctx = vm.createContext({window:{}});
vm.runInContext(read('anims.js'), ctx);
vm.runInContext(read('checks.js'), ctx);
const html = read('index.html');
const {ANIMS} = ctx;

test('each method has a distinct name and the captions address the learner', () => {
  const titles = new Set();
  for (const [id, scene] of Object.entries(ANIMS)) {
    const article = html.split('id="'+id+'">')[1].split('</article>')[0];
    const title = article.match(/<h3>([^<]+)<\/h3>/)[1];
    assert.ok(!titles.has(title), title);
    titles.add(title);
    for (const {caption} of scene.steps) assert.doesNotMatch(caption, /\barticle\b|declared here|catch later/i, id);
  }
  assert.equal(titles.size,250);
});

test('the packet rehearsals collect in reverse pickup order with the bottom packet stationary', () => {
  for (const [id, order] of [['t221','ABC'],['t217','ABCDE']]) {
    const steps = ANIMS[id].steps;
    const packets = steps[0].actions.filter(a => a.t === 'packet');
    assert.equal(packets.reduce((count,a) => count+a.cards[0].bulk,0),52);
    const base = packets.at(-1);
    const stack = [base.id];
    for (const step of steps.slice(1,-1)) {
      const move = step.actions.find(a => a.t === 'move');
      const packet = packets.find(a => a.id === move.id);
      assert.deepEqual([move.x,move.y],[base.x,base.y]);
      assert.ok(packet.z > packets.find(a => a.id === stack[0]).z);
      stack.unshift(move.id);
    }
    assert.equal(stack.join(''),order);
    assert.equal(steps.at(-1).actions.find(a => a.t === 'packet').cards[0].bulk,52);
  }
});

test('both case lessons hide the same ace under the case and pause on its back', () => {
  for (const id of ['t180','t187']) {
    const steps = ANIMS[id].steps;
    const ace = steps[0].actions.find(a => a.id === 'ace');
    assert.equal(ace.rank+ace.suit,'A♠');
    assert.equal(ace.face,'down');
    const [palm, load, lift, reveal] = steps.slice(-4);
    assert.ok(palm.actions.some(a => a.t === 'palm' && a.id === 'ace'));
    const point = id => {
      const {x,y} = load.actions.find(a => a.t === 'move' && a.id === id);
      return [x,y];
    };
    assert.deepEqual(point('case'),point('ace'));
    assert.ok(lift.actions.some(a => a.t === 'unpalm' && a.id === 'ace'));
    assert.ok(!lift.actions.some(a => a.t === 'flip'));
    assert.ok(reveal.actions.some(a => a.t === 'flip' && a.id === 'ace' && a.to === 'up'));
  }
});

test('the reversal practice turns the named card over before showing it publicly', () => {
  const [,,turn,cover,show] = ANIMS.t189.steps;
  assert.ok(turn.actions.some(a => a.t === 'flip' && a.id === 'jack' && a.to === 'up'));
  assert.ok(cover.actions.some(a => a.t === 'move' && a.id === 'cover'));
  assert.equal(show.actions.filter(a => a.t === 'spread').reduce((n,a) => n+a.count,0),51);
  assert.ok(show.actions.some(a => a.t === 'reveal' && a.id === 'jack'));
});

test('the false-cut overview reconstructs all five packets in order', () => {
  const [start, , gather, square] = ANIMS.t37.steps;
  const packets = start.actions.filter(a => a.t === 'packet');
  assert.equal(packets.map(a => a.exposedLabel).join(''), 'ABCDE');
  assert.equal(packets.reduce((n,a) => n+a.cards[0].bulk,0), 52);
  const base = packets.at(-1);
  const moves = gather.actions.filter(a => a.t === 'move');
  assert.equal(moves.map(a => a.id).join(''), 'DCBA');
  assert.ok(moves.slice(1).every(a => a.afterMs >= 720));
  let z = base.z;
  for (const move of moves) {
    assert.deepEqual([move.x,move.y],[base.x,base.y]);
    const packet = packets.find(a => a.id === move.id);
    assert.ok(packet.z > z);
    z = packet.z;
  }
  assert.equal(square.actions.find(a => a.id === base.id && a.t === 'repacket').cards[0].bulk, 52);
});

test('the fold first halves the width, then the height, keeping the ace index intact', () => {
  const css = read('lessons.css').split('\n').filter(line => line.includes('[data-anim="t90"]'));
  const steps = ANIMS.t90.steps;
  assert.ok(steps[1].actions.some(a => a.t === 'palm' && a.id === 'c'));
  assert.ok(!steps.some(s => s.actions.some(a => a.t === 'scale')));
  assert.ok(css.some(line => line.includes('[data-step="2"]') && line.includes('inset(0 50% 0 0)')));
  for (const step of [3,4]) {
    assert.ok(css.some(line => line.includes('[data-step="'+step+'"]') && line.includes('inset(0 50% 50% 0)')));
  }
});

test('the packet vanish shows four distinct backs before and after the concealment', () => {
  const [display,close,hide,empty,show] = ANIMS.t177.steps;
  const actions = (s,t) => s.actions.filter(a => a.t === t);
  const cards = actions(display,'card');
  assert.equal(cards.length,4);
  assert.ok(cards.every((a,i) => a.face === 'down' && (!i || a.x - cards[i-1].x > a.w)));
  const ids = cards.map(a => a.id);
  assert.equal(new Set(ids).size,4);
  assert.equal(new Set(actions(close,'move').map(a => a.x)).size,1);
  assert.deepEqual(actions(hide,'palm').map(a => a.id),ids);
  assert.equal(actions(empty,'unpalm').length,0);
  assert.deepEqual(actions(show,'unpalm').map(a => a.id),ids);
  const place = a => [a.id,a.x,a.y];
  assert.deepEqual(actions(show,'move').map(place),cards.map(place));
});
