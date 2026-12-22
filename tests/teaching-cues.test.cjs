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
