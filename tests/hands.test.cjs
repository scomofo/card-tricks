const test = require('node:test');
const assert = require('node:assert/strict');
const {stamp, overlap, validMark, follow} = require('../hands.js');

function angle(time, start, duration = 10) {
  return {video: {currentTime: time, duration}, start};
}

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
