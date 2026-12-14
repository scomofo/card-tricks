const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const source = readFileSync(join(__dirname, '../anims.js'), 'utf8');

// Exercise the real player and its change events without a browser dependency.
function element(tag) {
  const attrs = new Map();
  const classes = new Set();
  return {
    tag, children: [],
    set innerHTML(html) { this.children = []; this.html = html; },
    style: { setProperty(key, value) { this[key] = value; } },
    classList: {
      add: name => classes.add(name),
      remove: name => classes.delete(name),
      contains: name => classes.has(name),
      toggle: (name, on) => on ? classes.add(name) : classes.delete(name),
    },
    setAttribute: (name, value) => attrs.set(name, value),
    getAttribute: name => attrs.get(name),
    appendChild(child) { this.children.push(child); },
    querySelectorAll(name) { return this.children.filter(child => child.tag === name); },
  };
}

function fixture(reduced = false) {
  let now = 0, serial = 0;
  const queue = new Map();
  function schedule(callback, delay) {
    queue.set(++serial, { callback, due: now + delay });
    return serial;
  }
  function tick(ms) {
    const end = now + ms;
    while (queue.size) {
      const [id, { callback, due }] = [...queue].sort((a, b) => a[1].due - b[1].due)[0];
      if (due > end) break;
      queue.delete(id);
      now = due;
      callback();
    }
    now = end;
  }
  const sandbox = {
    window: { matchMedia: () => ({ matches: reduced }) },
    document: { createElement: element },
    Date: { now: () => now }, CustomEvent,
    requestAnimationFrame: fn => schedule(fn, 16),
    cancelAnimationFrame: id => queue.delete(id),
    setTimeout: schedule, clearTimeout: id => queue.delete(id),
  };
  vm.runInNewContext(source, sandbox);
  sandbox.ANIMS.demo = { steps: [
    { caption: 'Start', actions: [{ t: 'card', id: 'key', x: 20, y: 50, ghost: true }] },
    { caption: 'Slide', actions: [
      { t: 'move', id: 'key', x: 40, y: 50 }, { t: 'reveal', id: 'key' },
      { t: 'move', id: 'key', x: 60, y: 50 },
    ] },
    { caption: 'Finish', actions: [{ t: 'move', id: 'key', x: 80, y: 50 }] },
  ] };
  const root = element('div');
  root.setAttribute('data-anim', 'demo');
  const changes = [];
  root.dispatchEvent = event => {
    assert.equal(event.type, 'playerchange');
    assert.ok(event.bubbles);
    assert.equal(event.detail.player, root._player);
    changes.push([root._player.i, root._player.playing]);
  };
  const mount = () => sandbox.window.mountAnimPlayer(root);
  return { mount, player: mount(), changes, tick, queue };
}

test('mount is idempotent, Play reaches the last step, and replay starts over', () => {
  const { mount, player, changes, tick, queue } = fixture();
  assert.equal(mount(), player);
  assert.equal(queue.size, 0);
  player.play();
  player.play(); // duplicate Play must not schedule a second advance
  tick(player.stepDelay() * 2 + 100);
  assert.deepEqual(changes, [[0, false], [0, true], [1, true], [2, false]]);
  assert.equal(player.root.getAttribute('data-step'), '3');
  assert.equal(player.objs.key.style.left, '80%');
  assert.equal(queue.size, 0);
  player.play();
  assert.equal(player.i, 0);
  player.pause();
  assert.equal(queue.size, 0);
});

test('loop repeats the selected step, including the last, until disabled or paused', () => {
  const { player, tick, changes, queue } = fixture();
  player.goto(1);
  player.setLoop(true);
  player.play();
  tick(2 * player.stepDelay());
  assert.deepEqual(changes.slice(-3), [[1, true], [1, true], [1, true]]);
  player.setLoop(false);
  tick(player.stepDelay());
  assert.equal(player.i, 2);
  assert.equal(player.playing, false);
  player.setLoop(true);
  player.play();
  tick(player.stepDelay());
  assert.equal(player.i, 2);
  assert.equal(player.playing, true);
  player.pause();
  assert.equal(queue.size, 0);
});

test('seeking cancels both queued frames and later moves without leaking a hidden card', () => {
  const { player, tick, queue } = fixture();
  player.goto(1);
  tick(16);
  player.goto(0);
  assert.equal(queue.size, 0);
  player.setView('exposed');
  assert.equal(player.objs.key.style.opacity, '0.6');
  player.setView('audience');
  player.goto(1);
  tick(100);
  assert.equal(player.objs.key.style.left, '40%');
  assert.equal(player.objs.key.style.opacity, '0');
  player.goto(0);
  tick(5000);
  assert.equal(player.objs.key.style.left, '20%');
  assert.equal(player.objs.key.style.opacity, '0');
  assert.equal(queue.size, 0);
});

test('speed scales outstanding playback time and quarter-speed replay lasts only one step', () => {
  const { player, tick } = fixture();
  player.play();
  const delay = player.stepDelay();
  tick(1000);
  player.setSpeed(2);
  tick((delay - 1000) / 2 - 1);
  assert.equal(player.i, 0);
  tick(1);
  assert.equal(player.i, 1);
  player.replaySlow();
  assert.equal(player.root.style['--motion-scale'], '4');
  tick(1000);
  assert.equal(player.objs.key.style.left, '40%');
  tick(4000);
  assert.equal(player.objs.key.style.left, '60%');
  assert.equal(player.playing, false);
  player.goto(2);
  assert.equal(player.root.style['--motion-scale'], '0.5');
});

test('reduced motion settles the whole step synchronously without painting intermediate poses', () => {
  const { player, queue } = fixture(true);
  player.goto(1);
  assert.equal(player.objs.key.style.left, '60%');
  assert.equal(player.objs.key.style.opacity, '1');
  assert.equal(queue.size, 0);
});
