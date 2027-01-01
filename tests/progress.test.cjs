const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');
const createProgress = require('../progress.js');
const source = name => readFileSync(join(__dirname, '..', name), 'utf8');
const ids = [...source('index.html').matchAll(/<article class="trick reveal" id="(t\d+)"/g)].map(m => m[1]);
const day = (n, hour = 0) => new Date(2026, 2, 7 + n, hour).getTime();

function memory() {
  const data = new Map();
  return {getItem: name => data.get(name) ?? null, setItem: (name, text) => data.set(name, text)};
}

test('all 250 lessons have independent state and valid preparation in study order', () => {
  const p = createProgress();
  assert.equal(ids.length, 250);
  for (const id of ids) {
    const before = p.prereqs(id);
    assert.equal(new Set([...before, id]).size, before.length + 1);
    before.forEach((parent, i) => {
      assert.ok(ids.includes(parent));
      for (const earlier of p.prereqs(parent)) assert.ok(before.slice(0, i).includes(earlier));
    });
    assert.equal(p.get(id).stage, 'New');
    assert.equal(p.get(id).due, 0);
    assert.equal(p.record(id, 'check', true).attempts, 1);
  }
  assert.deepEqual(p.prereqs('t4'), ['t206', 't65']);
  assert.deepEqual(p.prereqs('t37').slice(-2), ['t221', 't217']);
  assert.equal(p.prereqs('t235').at(-1), 't234');
  assert.equal(Object.keys(p.snapshot()).length, 250);
});

test('knowledge checks, table drills, clean reps and whole runs are separate', () => {
  const p = createProgress();
  p.record('t4', 'check', false, 'Which card was dealt?');
  p.record('t4', 'check', true);
  assert.equal(p.record('t4', 'drill', true).stage, 'Studying');
  assert.equal(p.record('t4', 'rep', true).stage, 'Practising');
  assert.equal(p.record('t4', 'rep', true).streak, 2);
  assert.equal(p.record('t4', 'rep', false, 'Flashed an edge').streak, 0);
  const result = p.record('t4', 'check', true);
  assert.equal(result.weak, true, 'a correct answer cannot fix a slipped grip');
  assert.equal(result.mistake, 'Flashed an edge');
  assert.equal(result.runs, 0);
  assert.equal(result.attempts, 7);
  assert.equal(result.correctChecks, 2);
  assert.equal(result.correctDrills, 1);
  assert.equal(result.cleanReps, 2);
  assert.equal(result.reps, 3);
  assert.equal(p.record('t4', 'rep', true).weak, false);
  assert.equal(p.record('t4', 'perform', false).stage, 'Practising');
  const run = p.record('t4', 'perform', true);
  assert.equal(run.stage, 'Performed');
  assert.equal(run.runs, 2);
  assert.equal(run.cleanRuns, 1);
  assert.equal(run.streak, 1);
});

test('only delayed performances progress through local calendar intervals, even after reload', () => {
  let time = day(0, 23);
  const storage = memory();
  const open = () => createProgress({storage, now: () => time});
  const p = open();
  p.record('t1', 'check', true);
  time = day(1);
  assert.equal(p.record('t1', 'perform', true).due, day(2));
  assert.equal(open().record('t1', 'perform', true).reviews, 0);
  let n = 2;
  for (const [i, interval] of [3, 7, 14, 30, 30].entries()) {
    time = day(n, 12);
    const next = open();
    for (const kind of ['check', 'drill', 'rep']) assert.equal(next.record('t1', kind, true).due, day(n));
    const result = next.record('t1', 'perform', true);
    assert.equal(result.stage, 'Retained');
    assert.equal(result.reviews, i + 1);
    n += interval;
    assert.equal(result.due, day(n));
    assert.equal(open().record('t1', 'perform', true).due, day(n));
  }
  time = day(n + 2, 17);
  const lapse = open().record('t1', 'perform', false, 'Needed a cue');
  assert.equal(lapse.reviews, 0);
  assert.equal(lapse.due, day(n + 3));
  assert.equal(open().record('t1', 'perform', true).reviews, 0);
});

test('daily recommendations prefer due reviews, a missed move and its missing foundation', () => {
  let time = day(0, 12);
  const storage = memory();
  storage.setItem('sleight-school-learned', JSON.stringify(['t206', 't195', 't1']));
  const p = createProgress({storage, now: () => time});
  const initial = p.daily(ids);
  assert.deepEqual(initial, p.daily(ids));
  assert.ok(initial.indexOf('t65') < initial.indexOf('t4'));
  assert.ok(!initial.includes('t206'));
  p.record('t1', 'perform', true);
  time = day(1);
  p.record('t4', 'rep', false, 'Edge split');
  const picks = p.daily(ids);
  assert.deepEqual(picks.slice(0, 3), ['t1', 't65', 't4']);
  assert.equal(new Set(picks).size, 5);
  assert.deepEqual(p.daily(['t4', 't4', 't65', 't1'], [], 2), ['t1', 't4']);
  assert.deepEqual(p.daily(['t4', 't4', 't250'], []), ['t4', 't250']);
  assert.deepEqual(p.daily(ids, [], 0), []);
  assert.equal(p.daily(ids, ids).length, 5);
});

test('the first five are interactive and a long preparation chain still leaves room to retry', () => {
  const p = createProgress();
  assert.deepEqual(p.daily(ids), ['t1','t206','t65','t4','t10']);
  p.record('t235', 'rep', false);
  assert.ok(p.daily(ids).includes('t235'));
  assert.deepEqual(p.daily(ids, [], 1), ['t235']);
});

test('answers cannot shorten a spaced interval and a missed performance restarts the ladder', () => {
  let time = day(0, 15);
  const p = createProgress({now: () => time});
  p.record('t4', 'perform', true);
  time = day(1);
  assert.equal(p.record('t4', 'perform', true).due, day(4));
  assert.equal(p.record('t4', 'drill', false).due, day(4));
  time = day(4);
  p.record('t4', 'perform', false);
  time = day(5);
  assert.equal(p.record('t4', 'perform', true).due, day(6));
  assert.equal(p.get('t4').stage, 'Performed');
});

test('progress survives bad stored data and failed writes, and snapshots do not mutate results', () => {
  for (const junk of ['{', 'null', '[]', '42', '{"bad":{},"t4":{"streak":30,"runs":-1,"mistake":[]}}']) {
    const p = createProgress({
      storage: {getItem: () => junk, setItem() { throw Error('Storage full'); }}
    });
    assert.equal(p.get('t4').stage, 'New');
    assert.equal(p.get('t4').streak, 0);
    assert.deepEqual(p.snapshot(), {});
    p.record('t4', 'perform', true);
    const exported = p.snapshot();
    assert.deepEqual(Object.keys(exported), ['t4']);
    assert.deepEqual(JSON.parse(JSON.stringify(exported)).t4, p.get('t4'));
    exported.t4.runs++;
    assert.equal(p.get('t4').runs, 1);
  }
});

test('the browser exposes SchoolProgress and emits a committed result when storage is blocked', () => {
  const events = [];
  const window = {get localStorage() { throw Error('No site data'); }};
  const document = {dispatchEvent: event => events.push(event)};
  vm.runInNewContext(source('progress.js'), {window, document, CustomEvent});
  const p = window.SchoolProgress;
  p.record('__proto__', 'check', false);
  p.record('t251', 'perform', true);
  p.record('t4', 'unknown', true);
  p.record('t4', 'rep', 'false');
  p.record('t4', 'rep', false, 'Hand paused');
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'school-progress');
  assert.equal(events[0].detail.id, 't4');
  assert.equal(events[0].detail.kind, 'rep');
  assert.equal(events[0].detail.ok, false);
  assert.deepEqual(events[0].detail.progress, p.get('t4'));
});

test('an unfinished drill remains available and lighter checks preserve the performance cue', () => {
  const p = createProgress();
  p.record('t250','drill',true);
  assert.equal(p.daily(ids)[0], 't250');
  p.record('t250','perform',false,'Pause before the reveal');
  p.record('t250','check',false,'Check the answer');
  assert.equal(p.get('t250').mistake,'Pause before the reveal');
  p.record('t250','perform',true);
  assert.equal(p.get('t250').mistake,'Check the answer');
  assert.ok(p.daily(ids).includes('t250'));
  p.record('t250','check',true);
  assert.equal(p.get('t250').mistake,'');
  assert.ok(!p.daily(ids).includes('t250'));
});

test('each exact transition, question, simulator and physical gap survives unrelated successes', () => {
  const storage = memory();
  const open = () => createProgress({storage});
  const record = (...args) => open().record('t5', ...args);
  record('drill', false, 'Cut at the break', {step:3});
  record('drill', true, 'Square and check', {step:4});
  assert.equal(open().get('t5').retryStep, 3);
  record('check', false, 'Try 32 cards');
  record('drill', false, 'Leave room', {step:3, source:'simulator'});
  record('rep', false, 'Hesitated');
  record('perform', false, 'Timing');
  record('perform', false, 'Handling');
  assert.equal(open().get('t5').gaps.length, 5);
  assert.equal(record('perform', true).retry, 'rep');
  assert.equal(record('rep', true).retrySource, 'simulator');
  assert.equal(record('drill', true, '', {step:3, source:'simulator'}).mistake, 'Cut at the break');
  assert.equal(record('drill', true, '', {step:2, passed:[2,3]}).retry, 'check');
  assert.equal(record('check', true).weak, false);
});

test('v1 step messages migrate without losing scores, timestamps or unresolved physical work', () => {
  const storage = memory();
  storage.setItem('sleight-school-practice-v1', JSON.stringify({
    t5:{drills:7, correctDrills:4, due:day(1), retry:'drill', mistake:'Step 3. Cut at the break'},
    t20:{checks:4, retry:'check', mistake:'Revisit step 4.'},
    t1:{runs:1, retry:'perform', mistake:'Sequence'}
  }));
  const p = createProgress({storage});
  assert.equal(p.get('t5').retryStep, 3);
  assert.equal(p.get('t5').due, day(1));
  assert.equal(p.get('t20').retryStep, 4);
  assert.equal(p.record('t5','drill',true,'Step 4. Square and check').weak, true);
  const after = createProgress({storage});
  assert.equal(after.get('t5').correctDrills, 5);
  assert.equal(after.get('t5').attempts, 8);
  assert.equal(after.get('t1').mistake,'Sequence');
  assert.equal(after.record('t5','drill',true,'',{step:3}).weak, false);
});

test('the saved packet is independent of both the live table and export', () => {
  const p = createProgress(), state = [4,22];
  p.record('t4','drill',false,'Split the pair',{step:5,state});
  state.reverse();
  p.snapshot().t4.gaps[0].state[0] = 99;
  const first = p.get('t4').gaps[0];
  assert.deepEqual(first.state, [4,22]);
  assert.equal(p.record('t4','drill',false,'Dealt both',{step:6,passed:[5]}).gaps.length, 1);
  assert.equal(p.get('t4').retryStep, 6);
});
