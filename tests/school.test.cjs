const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');
const createProgress = require('../progress.js');
const createSyllabus = require('../syllabus.js');
const {cutPacket} = require('../key-card.js');
const cues = require('../narration.js');
const read = name => readFileSync(join(__dirname, '..', name), 'utf8');
const html = read('index.html');
const first = ['t1','t206','t65','t4','t10'];
const animation = {window:{}};
vm.runInNewContext(read('anims.js'), animation);
vm.runInNewContext(read('checks.js'), animation);

test('the watched selection follows the original bottom card after every complete cut', () => {
  const pack = Object.freeze(Array.from({length:10}, (_,i) => ({i})));
  for (const picked of pack) {
    for (let depth = 1; depth < pack.length; depth++) {
      const {key,cut} = cutPacket(pack, picked, depth);
      assert.equal(key, pack.filter(c => c !== picked).at(-1));
      assert.deepEqual(new Set(cut), new Set(pack));
      assert.equal(cut[cut.indexOf(key) + 1], picked);
      assert.equal(cut.indexOf(picked), 10 - depth);
    }
  }
});

test('all five guides have one ordered caption per step, an audio asset and offline support', () => {
  assert.deepEqual(Object.keys(cues), first);
  for (const id of first) {
    const lesson = animation.ANIMS[id];
    assert.ok(lesson.check, id);
    assert.equal(cues[id].length, lesson.steps.length);
    assert.equal(cues[id][0][0], 0);
    let previous = -1;
    for (const [seconds,line] of cues[id]) {
      assert.ok(seconds > previous && line.trim(), id);
      previous = seconds;
    }
    const filename = 'assets/voice/' + id + '.mp3';
    assert.ok(readFileSync(join(__dirname, '..', filename)).length > 10000);
    assert.ok(read('sw.js').includes('./' + filename));
  }
  for (const asset of ['assets/dealing-grip.svg','assets/dealing-thumb.svg']) {
    assert.ok(read('sw.js').includes('./' + asset));
  }
});

test('the pinky break lifts the original two cards above a 50 card stock', () => {
  const {steps} = animation.ANIMS.t65;
  const packets = steps.flatMap(s => s.actions.filter(a => ['card','deck','packet','repacket'].includes(a.t)));
  assert.equal(packets.length, 2);
  const [stock,pair] = packets;
  assert.equal(stock.cards[0].bulk, 50);
  assert.deepEqual(Array.from(pair.cards, c => c.rank + c.suit), ['K♦','7♣']);
  assert.ok(steps.at(-1).actions.some(a => a.t === 'move' && a.id === pair.id && a.x < 50));
  const article = html.split('id="t65">')[1].split('</article>')[0];
  assert.match(article, /data-reference="frames" hidden/);
  assert.deepEqual([...article.matchAll(/<li><strong>([^<]+)\.<\/strong>/g)].map(m=>m[1]),
    Array.from(steps, s=>s.title));
});

function fixture() {
  const document = {
    querySelectorAll(selector) {
      if (selector === 'article.trick') return Array.from(html.matchAll(/<article class="trick reveal" id="(t\d+)">/g), m=>({id:m[1]}));
      const id = selector.split(' ')[0].slice(1);
      const section = html.split('id="' + id + '">')[1].split('</ol>')[0];
      return Array.from(section.matchAll(/href="(#t\d+)"/g), m=>({hash:m[1],dataset:{}}));
    },
    getElementById: () => ({querySelector: () => ({checked:false})}),
    querySelector: () => null
  };
  const sessionStorage = new Map();
  sessionStorage.getItem = sessionStorage.get;
  sessionStorage.setItem = sessionStorage.set;
  const SchoolProgress = createProgress();
  function open() {
    const context = {document,sessionStorage,syllabus:createSyllabus(document),SchoolProgress};
    return vm.runInNewContext(read('school.js') + '\nSchool', context);
  }
  return {open,sessionStorage,SchoolProgress};
}

test('first visit is a mystery, lesson URLs stay stable and every mode keeps the path', () => {
  const {open,SchoolProgress} = fixture();
  const school = open();
  assert.equal(school.parse('').mode, 'watch');
  assert.equal(school.parse('').key, 'first-set/t1');
  for (const id of first) {
    assert.equal(school.parse(id).mode, 'learn');
    for (const mode of ['watch','learn','practise','perform','simulate']) {
      const route = school.parse('first-set/' + id).route;
      const parsed = school.parse(school.lessonUrl(route,mode).slice(1));
      assert.equal(parsed.mode, mode);
      assert.equal(parsed.route.id, id);
      assert.deepEqual(parsed.route.group.ids, first);
    }
  }
  SchoolProgress.record('t1','drill',true);
  assert.equal(open().parse('').key,'today');
});

test('a daily session survives a reload and a new recommendation without changing Next', () => {
  const {open,SchoolProgress,sessionStorage} = fixture();
  const page = open();
  const daily = 'perform/daily/t1';
  assert.deepEqual(page.parse(daily).route.group.ids, first);
  SchoolProgress.record('t1','perform',true);
  assert.equal(page.queue()[0], 't206');
  assert.equal(open().parse(daily).route.next,'t206');
  sessionStorage.setItem('sleight-school-daily', JSON.stringify(['t1','t1','t2','t3','x']));
  assert.deepEqual(open().parse('daily/t206').route.group.ids, page.queue());
});

test('the next action opens the activity that can clear the highest priority mistake',()=>{
  const {open,SchoolProgress:p}=fixture(), school=open();
  p.record('t4','drill',false,'Hold for a reply.',{source:'simulator'});
  assert.equal(school.modeFor('t4'),'simulate');
  p.record('t4','rep',false,'Match the edges.');
  assert.equal(school.modeFor('t4'),'practise');
  p.record('t4','rep',true);
  assert.equal(school.modeFor('t4'),'simulate');
  p.record('t1','rep',false,'Restart the count.');
  assert.equal(school.modeFor('t1'),'perform');
  p.record('t1','rep',true);
  p.record('t1','check',false,'Revisit the key.');
  assert.equal(school.modeFor('t1'),'practise');
});
