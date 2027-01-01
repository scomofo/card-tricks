const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');
const {prompts} = require('../recall.js');
const createProgress = require('../progress.js');

const read = file => readFileSync(join(__dirname, '..', file), 'utf8');
const school = {window:{}};
vm.runInNewContext(read('anims.js'), school);
const lessons = Object.entries(school.ANIMS).filter(([id]) => !['t1','t206','t65','t4','t10'].includes(id));

test('all 245 lessons cover every transition without ambiguous or missing answers', () => {
  assert.equal(lessons.length, 245);
  for (const [id, {steps}] of lessons) {
    const next = prompts(steps);
    const seen = new Set();
    let last;
    for (let i = 0; i < steps.length - 1; i++) {
      const {cue, answer, options, moves} = next();
      assert.ok(cue >= 0 && cue < steps.length - 1, id);
      assert.ok(!seen.has(cue), id);
      seen.add(cue);
      assert.deepEqual([...answer], cue + 2 < steps.length ? [cue + 1, cue + 2] : [cue + 1], id);
      assert.ok(answer.every(n => options.includes(n)), id);
      assert.ok(options.length >= 2 && options.length <= 3 && !options.includes(cue), id);
      assert.ok(options.every(n => moves[n].trim() && !/[<>]/.test(moves[n])), id);
      assert.equal(new Set(moves).size, moves.length, id);
      assert.equal(new Set(options).size, options.length, id);
      last = cue;
    }
    assert.notEqual(next().cue, last, id);
  }
});

test('cards that share a beat have distinct instructions and no visible solution numbers', () => {
  const names = id => prompts(school.ANIMS[id].steps)().moves;
  assert.equal(names('t5')[2], 'Cut at the break');
  assert.match(names('t24')[1], /^Take any card/);
  assert.match(names('t25')[1], /Palm the top card under cover/);
  assert.match(names('t186')[2], /A♥/);
  assert.match(names('t186')[3], /A♦/);
  assert.equal(names('t217')[1], 'D on E');
  assert.ok(names('t234').every(name => !/Rung \d/i.test(name)));
});

// Exercise the actual click handlers with a small stand-in for the table.
// The real player's motion and seek behavior have their own tests.
function element() {
  const attrs = {}, classes = new Set();
  return {
    children: [],
    get firstChild() { return this.children[0]; },
    append(el) { this.children.push(el); },
    replaceChildren() { this.children = []; },
    setAttribute(key, value) { attrs[key] = value; },
    getAttribute(key) { return attrs[key]; },
    classList: {
      toggle(name, on) { if (on) classes.add(name); else classes.delete(name); },
      contains(name) { return classes.has(name); }
    },
    getBoundingClientRect: () => ({top:1}),
    focus() {}, remove() { this.replaceChildren(); },
    all(cls) {
      return this.children.flatMap(c => c.className.split(' ').includes(cls) ? [c] : c.all(cls));
    }
  };
}
function fixture(reduced = false) {
  const root = element(), p = createProgress(), frames = [];
  let resets = 0, drawn = 0, performed = 0;
  const window = {
    mountAnimPlayer(surface) {
      surface.classList.toggle('noanim', reduced);
      return {
        anim: school.ANIMS[surface.getAttribute('data-anim')],
        setView(view) { assert.equal(view, 'exposed'); },
        setSpeed() {},
        goto(i) { this.i = i; frames.push([i, surface.classList.contains('noanim')]); },
        reset() { resets++; }
      };
    }
  };
  const math = Object.create(Math);
  math.random = () => 0; // First cue starts at step one.
  vm.runInNewContext(read('recall.js'), {window, document:{createElement:element}, Math:math});
  const progress = () => p.get('t5');
  const close = window.Recall.mount(root, 't5', {
    title:'False cut', record:(...args) => p.record('t5', ...args), progress,
    study() {}, perform() { performed++; }, dealPips() { drawn++; }
  });
  const choose = name => root.all('rc-move').find(el => el.children[1].textContent === name).onclick();
  const find = cls => root.all(cls)[0];
  return {find, choose, progress, close, frames, counts: () => ({resets, drawn, performed})};
}

test('the first missed transition gets replayed once and a replay never counts as a new attempt', () => {
  const {find, choose, progress, close, frames, counts} = fixture();
  const submit = find('rc-primary');
  assert.equal(submit.disabled, true);
  assert.deepEqual(frames, [[0,true]]);
  choose('Keep the seam');
  choose('Square and check');
  assert.equal(submit.disabled, false);
  submit.onclick();
  submit.onclick();
  assert.deepEqual(frames.at(-1), [2,false]);
  assert.match(progress().mistake, /Step 3. Cut at the break/);
  find('rc-replay').onclick();
  assert.equal(progress().drills, 1);
  assert.equal(progress().correctDrills, 0);
  find('rc-secondary').onclick();
  assert.notEqual(frames.at(-1)[0], 0);
  close();
  assert.deepEqual(counts(), {resets:1, drawn:frames.length, performed:0});
});

test('moves can be deselected and reordered, and a correct drill never logs a real performance', () => {
  const {find, choose, progress, close, frames, counts} = fixture(true);
  choose('Cut at the break');
  choose('Cut at the break');
  choose('Keep the seam');
  choose('Cut at the break');
  find('rc-primary').onclick();
  assert.equal(progress().correctDrills, 1);
  find('rc-watch').onclick();
  assert.ok(frames.every(([, still]) => still));
  find('rc-primary').onclick();
  assert.equal(counts().performed, 1);
  assert.equal(progress().runs, 0);
  close();
});
