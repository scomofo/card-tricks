const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {init, feedback, effectFor} = require('../effects.js');

function browser() {
  const sounds = [], taps = [], pauses = [], media = new EventTarget();
  const nodes = {reader:{hidden:false}, projection:new EventTarget()};
  const document = Object.assign(new EventTarget(), {
    getElementById: id => nodes[id],
    querySelector: () => nodes.main
  });
  let prefs;
  return Object.assign(new EventTarget(), {
    document, nodes, media, sounds, taps, pauses,
    matchMedia: () => media,
    navigator: {vibrate: length => taps.push(length)},
    localStorage: {getItem: () => prefs, setItem: (_, value) => { prefs = value; }},
    Audio: class {
      constructor(url) { this.url = url; }
      play() { sounds.push(this.url); }
      pause() { pauses.push(this.url); }
    }
  });
}

test('sound and vibration require separate opt-ins and persist on this device', () => {
  const host = browser();
  const first = feedback(host);
  first.sound('reveal');
  first.tap('deal');
  assert.deepEqual(host.sounds, []);
  assert.deepEqual(host.taps, []);
  first.set('sound', true);
  const again = feedback(host);
  assert.deepEqual(again.settings, {sound:true, vibration:false});
  assert.deepEqual(host.sounds, ['assets/deal.wav']);
  again.set('vibration', true);
  again.tap('shuffle');
  again.tap('reveal');
  assert.deepEqual(host.taps, [7,16]);
  again.sound('reveal');
  again.set('sound', false);
  again.sound('shuffle');
  assert.deepEqual(host.pauses, ['assets/reveal.wav']);
  assert.deepEqual(host.sounds, ['assets/deal.wav', 'assets/reveal.wav']);
  assert.deepEqual(feedback(host).settings, {sound:false, vibration:true});
  delete host.navigator.vibrate;
  assert.equal(feedback(host).settings.vibration, false);
});

test('unsupported playback, no storage and malformed preferences leave the lesson usable', () => {
  const host = browser();
  host.localStorage.getItem = () => '{"sound":"false","vibration":1}';
  assert.deepEqual(feedback(host).settings, {sound:false, vibration:false});
  delete host.localStorage;
  delete host.Audio;
  const board = feedback(host);
  board.set('sound', true);
  board.sound('deal');
  board.silence();
  assert.equal(board.settings.sound, true);
});

test('reduced motion cancels existing fan effects and suppresses new motion without muting audio', () => {
  const host = browser();
  let starts = 0, stops = 0;
  const card = {
    style:{left:'10%',top:'30%'},
    animate() {
      starts++;
      return {cancel() { stops++; }};
    }
  };
  host.nodes.main = card;
  feedback(host).set('sound',true);
  const effects = init(host);
  effects.fan({children:[card]});
  assert.equal(starts, 1);
  host.media.matches = true;
  host.media.dispatchEvent(new Event('change'));
  assert.equal(stops, 1);
  effects.enter();
  effects.fan({children:[card]});
  effects.cue('reveal',card);
  assert.equal(starts, 1);
  assert.deepEqual(host.sounds, ['assets/deal.wav', 'assets/reveal.wav']);
  host.document.hidden = true;
  host.document.dispatchEvent(new Event('visibilitychange'));
  effects.cue('shuffle');
  assert.deepEqual(host.pauses, ['assets/reveal.wav']);
  assert.equal(host.sounds.length, 2);
});

test('automatic deals never vibrate and stay quiet at reduced-motion speed', () => {
  const host = browser();
  host.localStorage.setItem('', '{"sound":true,"vibration":true}');
  const effects = init(host);
  effects.cue('deal', null, false);
  host.media.matches = true;
  effects.cue('deal', null, false);
  assert.deepEqual(host.sounds, ['assets/deal.wav']);
  assert.deepEqual(host.taps, []);
  effects.cue('deal', null, true);
  assert.deepEqual(host.taps, [7]);
});

test('reader cues follow action changes, never duplicate on pause or play over narration', () => {
  const host = browser();
  host.localStorage.setItem('', '{"sound":true,"vibration":true}');
  init(host);
  const steps = [{}, {actions:[{t:'spread'}]}, {actions:[{t:'flip'}]}, {climax:true}];
  const player = {anim:{steps}};
  function move(i) {
    player.i = i;
    const event = Object.assign(new Event('playerchange'),{detail:{player}});
    host.nodes.projection.dispatchEvent(event);
  }
  move(0);
  move(1);
  move(1);
  move(2);
  host.nodes.narrate = {getAttribute: () => 'true'};
  move(3);
  assert.equal(effectFor(steps[3]), 'reveal');
  assert.deepEqual(host.sounds, ['assets/shuffle.wav', 'assets/deal.wav']);
  assert.deepEqual(host.taps, []);
});

test('all three card sounds fit the offline shell as small mono PCM clips', () => {
  const root = file => join(__dirname, '..', file);
  const worker = readFileSync(root('sw.js'), 'utf8');
  let total = 0;
  for (const name of ['deal','shuffle','reveal']) {
    const path = 'assets/' + name + '.wav';
    const bytes = readFileSync(root(path));
    assert.ok(worker.includes('./' + path));
    assert.equal(bytes.toString('ascii', 8, 12), 'WAVE');
    assert.equal(bytes.readUInt16LE(20), 1);
    assert.equal(bytes.readUInt16LE(22), 1);
    assert.equal(bytes.readUInt32LE(24), 24000);
    total += bytes.length;
  }
  assert.ok(total < 90 * 1024);
});
