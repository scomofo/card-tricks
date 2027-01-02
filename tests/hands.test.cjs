const test = require('node:test');
const assert = require('node:assert/strict');
const {stamp, overlap, validMark, follow, crop, pan, reference} = require('../hands.js');

function angle(time, start, duration = 10) {
  return {video: {currentTime: time, duration}, start};
}

test('zoom at a detail and drag relative to the current crop without affecting another angle', () => {
  const both = crop(1);
  const above = pan(both, .125, -.25, 2);
  const front = pan(both, -.25, .25, 4);
  assert.deepEqual(both, {zoom:1, x:.5, y:.5});
  assert.deepEqual(above, {zoom:2, x:.625, y:.25});
  assert.deepEqual(pan(above, -.5, .25), {zoom:2, x:.375, y:.375});
  assert.deepEqual(front, {zoom:4, x:.25, y:.75});
  assert.deepEqual(pan(front, .5, -.5), {zoom:4, x:.375, y:.625});
});

test('pan and zoom stay within frame at all supported magnifications', () => {
  assert.deepEqual(crop(0, -.8, 1.3), crop(1));
  assert.deepEqual(crop(6, .1, .9), {zoom:4, x:.125, y:.875});
  for (let z = 1; z <= 4; z += .25) {
    const margin = .5 / z;
    assert.deepEqual(pan(crop(z), 10, -10), {zoom:z, x:1-margin, y:margin});
  }
});

test('instructor links point to credited tutorial pages with a viewing cue', () => {
  for (const n of [1,3,4,8,10,12,18,21,25,34,35,36,49,65,66,89,147,187,195,196,197,206]) {
    const {href, publisher, title, cue} = reference('t' + n);
    const url = new URL(href);
    assert.equal(url.protocol, 'https:');
    assert.ok(title && cue);
    if ([10,65,206].includes(n)) {
      assert.equal(publisher, 'Card Tricks Revealed');
      assert.equal(url.hostname, 'www.cardtricksrevealed.com');
      assert.ok(url.pathname.startsWith('/products/'));
    } else {
      assert.equal(publisher, '52Kards');
      assert.equal(url.hostname, 'shop.52kards.com');
      assert.ok(url.pathname.startsWith('/blogs/tutorials/'));
    }
  }
  assert.equal(reference('t1').title, 'Dealing technique');
  assert.equal(reference('t2'), null);
  assert.equal(reference('constructor'), null);
});

test('both views share the shorter usable duration, after independent lead-ins', () => {
  const above = angle(3, 1, 10), front = angle(2, 0.5, 8);
  assert.equal(overlap([]), 0);
  assert.equal(overlap([above]), 9);
  assert.equal(overlap([above, front]), 7.5);
  assert.equal(overlap([front, above]), 7.5);
  assert.equal(follow(above, front, 7.5), 2);
  assert.equal(front.video.currentTime, 2.5);
  above.video.currentTime = 9;
  assert.equal(follow(above, front, 7.5), 7.5);
  assert.equal(front.video.currentTime, 8);
});

test('minor timing jitter and pending seeks do not trigger a seek loop', () => {
  const above = angle(3, 1), front = angle(2.48, 0.5);
  follow(above, front, 9);
  assert.equal(front.video.currentTime, 2.48);
  front.video.seeking = true;
  above.video.currentTime = 4;
  follow(above, front, 9);
  assert.equal(front.video.currentTime, 2.48);
  front.video.seeking = false;
  follow(above, front, 9);
  assert.equal(front.video.currentTime, 3.5);
  assert.equal(follow(front, null, 9), 3);
});

test('zero is a valid mark, missing and out-of-range times are not', () => {
  assert.equal(validMark(0, 6), true);
  assert.equal(validMark(6, 6), true);
  for (const bad of [undefined, null, -1, NaN, Infinity, '2', 6.1]) assert.equal(validMark(bad, 6), false);
  assert.equal(stamp(0.4), '0:00.40');
  assert.equal(stamp(59.999), '1:00.00');
  assert.equal(stamp(60.25), '1:00.25');
});
