const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const createSyllabus = require('../syllabus.js');
const html = readFileSync(join(__dirname,'../index.html'),'utf8');
const articles = [...html.matchAll(/<article class="trick reveal" id="(t\d+)">([\s\S]*?)<\/article>/g)]
  .map(([,id,body]) => ({
    id,
    closest: selector => selector === '#self-workers' && Number(id.slice(1)) > 240,
    querySelector: selector => selector === '.badge.easy' && body.includes('badge easy')
  }));
const syllabus = createSyllabus({
  querySelectorAll(selector) {
    if (selector === 'article.trick') return articles;
    const id = selector.split(' ')[0].slice(1);
    const list = html.split('id="'+id+'">')[1].split('</ol>')[0];
    return Array.from(list.matchAll(/href="(#t\d+)"/g), m => ({hash:m[1], dataset:{}}));
  }
});

test('both guided routes move in the published order and end at their own list', () => {
  for (const [path,expected] of [
    ['start-here-path',[206,195,196,1,4,5,160,203,10,215]],
    ['five-minute-set',[1,242,38]]
  ]) {
    const order = expected.map(n => 't'+n);
    assert.deepEqual(syllabus.paths.get(path).ids, order);
    order.forEach((id,index) => {
      const route = syllabus.locate(path+'/'+id);
      assert.equal(route.previous,order[index-1]);
      assert.equal(route.next,order[index+1]);
      assert.equal(route.prefix,'#'+path+'/');
    });
  }
  assert.equal(syllabus.locate('t206').next,'t207');
  assert.equal(syllabus.locate('start-here-path/t207').group,null);
});

test('the syllabus visits each lesson once with the intro before advanced timing', () => {
  assert.equal(new Set(syllabus.ids).size,250);
  assert.equal(syllabus.ids.length,250);
  assert.equal(syllabus.locate('t221').next,'t217');
  assert.equal(syllabus.locate('t217').previous,'t221');
  assert.equal(syllabus.locate('t220').next,'t222');
});

test('challenge decks separate the ten starters, gallery, self-workers and flourishes', () => {
  const members = t => articles.filter(a => syllabus.groups(a).includes(t)).map(a => a.id);
  assert.equal(members('beginner-path').length,10);
  assert.ok(members('beginner').length > 10);
  const tricks = members('self-worker');
  for (let n=241; n<=250; n++) assert.ok(tricks.includes('t'+n));
  assert.ok(tricks.includes('t10'));
  for (const id of ['t48','t89','t147','t176']) assert.ok(!tricks.includes(id));
  assert.ok(!members('cardistry-foundations').includes('t217'));
});
