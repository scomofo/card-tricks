const test = require('node:test');
const assert = require('node:assert/strict');
const {cameraController, clockText, challenge} = require('../rehearsal.js');

test('a long session keeps elapsed minutes and a complete second', () => {
  assert.equal(clockText(0), '00:00');
  assert.equal(clockText(59999), '00:59');
  assert.equal(clockText(60000), '01:00');
  assert.equal(clockText(3601000), '60:01');
});

test('public challenges describe the performance without exposing the key or the stack', () => {
  assert.match(challenge('t1'), /ten cards/);
  assert.match(challenge('t10'), /21 cards/);
  assert.doesNotMatch(challenge('t1') + challenge('t10'), /bottom|7♣|key|middle|eleven/i);
  assert.match(challenge('t230', 'cardistry ohs'), /side/);
  assert.match(challenge('t245', 'self-worker', '12'), /12 cards/);
});

function fixture() {
  const events = [], pending = [], takes = [], revoked = [], streams = [];
  const timers = new Map();
  const host = {
    navigator: {
      mediaDevices: {
        getUserMedia(opts) {
          assert.equal(opts.audio, false);
          return new Promise((resolve, reject) => pending.push({resolve, reject}));
        }
      }
    },
    MediaRecorder: class {
      constructor(stream) {
        this.stream = stream;
        takes.push(this);
      }
      start() {this.state = 'recording';}
      stop() {this.state = 'inactive';}
      flush() {
        this.ondataavailable({data:new Blob(['clip'], {type:'video/webm'})});
        this.onstop();
      }
    },
    URL: {
      createObjectURL(blob) {
        assert.equal(blob.type, 'video/webm');
        return 'blob:local';
      },
      revokeObjectURL(url) { revoked.push(url); }
    },
    setTimeout(callback, delay) {
      timers.set(callback, delay);
      return callback;
    },
    clearTimeout(id) { timers.delete(id); }
  };
  const camera = cameraController((state, src, message) => events.push({state, src, message}), host);
  function allow() {
    const track = {stop(){this.stopped = true;}};
    const stream = {getTracks: () => [track], getVideoTracks: () => [track]};
    streams.push(stream);
    pending.shift().resolve(stream);
    return track;
  }
  return {camera, host, allow, pending, takes, events, timers, revoked, streams};
}

test('an old permission request cannot re-enable a closed camera or replace a new stream', async () => {
  const {camera, pending, events, allow, streams} = fixture();
  assert.equal(pending.length, 0);
  const first = camera.start();
  camera.clear();
  const second = camera.start();
  const stale = allow(), current = allow();
  await Promise.all([first, second]);
  assert.equal(stale.stopped, true);
  assert.equal(events.at(-1).src, streams[1]);
  camera.stop();
  assert.equal(current.stopped, true);
  assert.equal(events.at(-1).state, 'off');
});

test('recording is explicit, stops after a minute and releases temporary video', async () => {
  const {camera, allow, events, takes, timers, revoked} = fixture();
  const request = camera.start(), track = allow();
  await request;
  assert.equal(takes.length, 0);
  camera.capture();
  camera.capture();
  assert.equal(takes.length, 1);
  assert.equal(events.at(-1).state, 'recording');
  assert.deepEqual([...timers.values()], [60000]);
  [...timers.keys()][0]();
  assert.equal(track.stopped, true);
  assert.equal(timers.size, 0);
  takes[0].flush();
  assert.equal(events.at(-1).src, 'blob:local');
  camera.clear();
  camera.clear();
  assert.deepEqual(revoked, ['blob:local']);
});

test('cleanup discards late recorder output and stops active tracks', async () => {
  const {camera, allow, events, takes, timers} = fixture();
  const request = camera.start(), track = allow();
  await request;
  camera.capture();
  camera.clear();
  takes[0].flush();
  assert.equal(events.at(-1).state, 'off');
  assert.equal(timers.size, 0);
  assert.equal(takes[0].state, 'inactive');
  assert.equal(track.stopped, true);
});

test('camera denial and missing recorder leave practice available', async () => {
  const {camera, allow, events, host, pending} = fixture();
  const request = camera.start();
  pending.shift().reject(new Error('Not allowed'));
  await request;
  assert.equal(events.at(-1).state, 'off');
  assert.match(events.at(-1).message, /permissions/);
  delete host.MediaRecorder;
  const again = camera.start(), track = allow();
  await again;
  camera.capture();
  assert.equal(events.at(-1).state, 'live');
  assert.match(events.at(-1).message, /unavailable/);
  track.onended();
  assert.equal(track.stopped, true);
  assert.equal(events.at(-1).state, 'off');
});
