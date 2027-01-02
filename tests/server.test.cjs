const test = require('node:test');
const assert = require('node:assert/strict');
const {once} = require('node:events');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');

const start = Date.UTC(2026, 1, 1, 12);
const schoolHeaders = {'X-Sleight-School':'1', 'Content-Type':'application/json'};
const profileData = {
  'sleight-school-learned':['t1','t250'],
  'sleight-school-bookmarks':['t5'],
  'sleight-school-notes':{t1:'Pause for their answer.'},
  'sleight-school-acts':[{id:'act-1',title:'My first show',tricks:['t1','t5']}],
  'scomofo_card_tricks_progress':{'phase1-keycard':true,counts:{'phase1-keycard':10}},
  'sleight-school-practice-v1':{t5:{
    checks:0,correctChecks:0,drills:1,correctDrills:0,reps:0,cleanReps:0,streak:0,
    runs:0,cleanRuns:0,reviews:0,last:start,due:start + 86400000,
    gaps:[{kind:'drill',step:3,source:'',detail:'Cut at the break'}]
  }},
  'sleight-school-history':[{id:'t5',kind:'drill',ok:false,time:start,step:3,source:''}],
  'sleight-school-goal':4
};

// A private database, loopback port and controllable clock for each case.
// Each caller supplies its own cookie, just as separate browsers would.
async function fixture(t) {
  const {schoolServer} = await import('../server.mjs');
  let time = start;
  const server = schoolServer(':memory:', () => time);
  server.listen(0, '127.0.0.1');
  await once(server,'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  const request = (path, options) => fetch(base + path, options);
  async function call(action, data = {}, cookie = '', expected = 200) {
    const response = await request('/api/' + action, {
      method:'POST', headers:{...schoolHeaders, cookie}, body:JSON.stringify(data)
    });
    assert.equal(response.status, expected, expected === 400 ? action + ' ' + JSON.stringify(data) : action);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const setCookie = response.headers.get('set-cookie') || '';
    return {body:await response.json(), cookie:setCookie.split(';')[0], setCookie};
  }
  const create = (name = 'Alex', data = {}) => call('create',{name,data});
  const code = async device => (await call('code',{id:device.body.id},device.cookie)).body.code;
  const link = async device => call('link',{code:await code(device)});
  return {request, call, create, code, link, advance:ms => { time += ms; }};
}

test('profile creation preserves the client data and assigns an HTTP-only cookie', async t => {
  const {call,create} = await fixture(t);
  assert.deepEqual((await call('status')).body, {sync:true});
  await call('read',{},'',401);
  const {body,cookie,setCookie} = await create('  Alex  ',profileData);
  assert.equal(body.name,'Alex');
  assert.equal(body.version,1);
  assert.equal(body.updated,start);
  assert.ok(body.id);
  assert.deepEqual(body.data,profileData);
  assert.match(setCookie,/Path=\/api\//);
  assert.match(setCookie,/HttpOnly/);
  assert.match(setCookie,/SameSite=Strict/);
  assert.deepEqual((await call('read',{},cookie)).body,body);
  assert.deepEqual((await call('read',{id:body.id,version:1},cookie)).body,{unchanged:true});
  await call('create',{name:'Other',data:{}},cookie,409);
});

test('the API requires same-origin JSON posts and rejects invalid profile data without saving it', async t => {
  const {request,call,create} = await fixture(t);
  for (const headers of [
    {'Content-Type':'application/json'},
    {...schoolHeaders,'Content-Type':'text/plain'},
    {...schoolHeaders,'Sec-Fetch-Site':'cross-site'}
  ]) {
    const r = await request('/api/create', {method:'POST',headers,body:'{}'});
    assert.equal(r.status,403);
    await r.text();
  }
  const invalid = await request('/api/create',{method:'POST',headers:schoolHeaders,body:'{'});
  assert.equal(invalid.status,400);
  await invalid.text();
  for (const name of ['', '  ', 'x'.repeat(37)]) await call('create',{name,data:{}},'',400);
  const {body,cookie} = await create('Casey',profileData);
  const {id,version} = body;
  for (const data of [
    null, [], {unexpected:'data'},
    {'sleight-school-learned':['t251']},
    {'sleight-school-bookmarks':['t0']},
    {'sleight-school-notes':{t1:123}},
    {'sleight-school-acts':[{id:'act',title:'One',tricks:[1]}]},
    {'scomofo_card_tricks_progress':{counts:{'phase1-keycard':-1}}},
    {'scomofo_card_tricks_progress':{counts:{'phase1-keycard':true}}},
    {'scomofo_card_tricks_progress':{'phase1-keycard':3}},
    {'sleight-school-practice-v1':{t5:{correctChecks:true}}},
    {'sleight-school-practice-v1':{t5:{drills:'3'}}},
    {'sleight-school-practice-v1':{t5:{streak:1.5}}},
    {'sleight-school-practice-v1':{t5:{cleanRuns:-1}}},
    {'sleight-school-practice-v1':{t5:{last:'2026-01-01'}}},
    {'sleight-school-practice-v1':{t5:{due:8640000000000001}}},
    {'sleight-school-practice-v1':{t5:{gaps:[{kind:'missing'}]}}},
    {'sleight-school-practice-v1':{t5:{gaps:[{kind:'drill',step:'3'}]}}},
    {'sleight-school-practice-v1':{t5:{gaps:[{kind:'drill',step:101}]}}},
    {'sleight-school-practice-v1':{t5:{gaps:[{kind:'drill',step:-1}]}}},
    {'sleight-school-practice-v1':{t5:{gaps:[{kind:'drill',step:2,state:[0,true]}]}}},
    {'sleight-school-history':[{id:'t4',kind:'rep',ok:true,time:start,step:2.7}]},
    {'sleight-school-history':[{id:'t4',kind:'rep',ok:true,time:8640000000000001}]},
    {'sleight-school-goal':0}, {'sleight-school-goal':8}, {'sleight-school-goal':2.5}
  ]) await call('save',{id,version,data},cookie,400);
  await call('save',{id,version:'1',data:{}},cookie,400);
  const tooBig = {'sleight-school-notes':{t5:'x'.repeat(1024 * 1024)}};
  await call('save',{id,version,data:tooBig},cookie,413);
  assert.deepEqual((await call('read',{},cookie)).body,body);
});

test('pairing codes are replaceable, single-use and valid for five minutes', async t => {
  const {create,call,code,advance} = await fixture(t);
  const first = await create('First',profileData);
  const obsolete = await code(first), valid = await code(first);
  await call('link',{code:obsolete},'',401);
  const formatted = valid.toLowerCase().replaceAll('-',' ');
  const second = await call('link',{code:formatted});
  assert.deepEqual(second.body,first.body);
  assert.notEqual(second.cookie,first.cookie);
  await call('link',{code:valid},'',401);
  const expiring = await code(second);
  advance(5 * 60 * 1000);
  await call('link',{code:expiring},'',401);
  const current = await code(first);
  advance(5 * 60 * 1000 - 1);
  await call('link',{code:current});
  advance(90 * 86400000);
  await call('read',{},first.cookie,401);
});

test('a stale save returns the winning revision and never overwrites it', async t => {
  const {create,link,call,advance} = await fixture(t);
  const a = await create(), b = await link(a);
  const {id,version} = a.body;
  advance(2000);
  const saved = await call('save',{id,version,data:profileData},a.cookie);
  assert.deepEqual(saved.body,{version:2,updated:start + 2000});
  const conflict = await call('save',{id,version,data:{}},b.cookie,409);
  assert.equal(conflict.body.version,2);
  assert.deepEqual(conflict.body.data,profileData);
  assert.deepEqual((await call('read',{id,version},b.cookie)).body,conflict.body);
  const merged = {...conflict.body.data,'sleight-school-goal':5};
  const retry = await call('save',{id,version:2,data:merged},b.cookie);
  assert.equal(retry.body.version,3);
  assert.deepEqual((await call('read',{},a.cookie)).body.data,merged);
});

test('profiles remain isolated, logout revokes one device, and deletion revokes all devices and codes', async t => {
  const {create,call,link,code} = await fixture(t);
  const a = await create('Alex',profileData), b = await link(a), other = await create('Jo');
  const {id} = a.body;
  assert.deepEqual((await call('read',{id,version:1},other.cookie)).body,other.body);
  for (const action of ['code','save','delete']) {
    await call(action,{id,version:1,data:{}},other.cookie,403);
  }
  const out = await call('logout',{},a.cookie);
  assert.match(out.setCookie,/Max-Age=0/);
  await call('read',{},a.cookie,401);
  assert.deepEqual((await call('read',{},b.cookie)).body,b.body);
  const c = await link(b), pending = await code(b);
  const deleted = await call('delete',{id},b.cookie);
  assert.match(deleted.setCookie,/Max-Age=0/);
  for (const device of [b,c]) await call('read',{},device.cookie,401);
  await call('link',{code:pending},'',401);
  assert.deepEqual((await call('read',{},other.cookie)).body,other.body);
});

test('only client files are served, with content types, HEAD and exact media byte ranges', async t => {
  const {request} = await fixture(t);
  for (const file of ['/profiles.sqlite','/.sleight-school/profiles.sqlite','/server.mjs',
      '/README.md','/tests/server.test.cjs','/assets/missing.svg']) {
    const response = await request(file);
    assert.equal(response.status,404,file);
    assert.equal(await response.text(),'');
  }
  const home = await request('/');
  assert.equal(home.status,200);
  assert.match(home.headers.get('content-type'),/^text\/html/);
  assert.match(await home.text(),/Sleight School/);
  const file = 'assets/voice/t1.mp3';
  const bytes = readFileSync(join(__dirname,'..',file));
  const info = await request('/' + file,{method:'HEAD'});
  assert.equal(info.status,200);
  assert.equal(info.headers.get('content-type'),'audio/mpeg');
  assert.equal(info.headers.get('content-length'),String(bytes.length));
  assert.equal(info.headers.get('accept-ranges'),'bytes');
  assert.equal((await info.arrayBuffer()).byteLength,0);
  for (const [range,first,last] of [
    ['10-29',10,29], ['-17',bytes.length-17,bytes.length-1],
    [bytes.length-5 + '-',bytes.length-5,bytes.length-1]
  ]) {
    const r = await request('/' + file,{headers:{Range:'bytes=' + range}});
    assert.equal(r.status,206);
    assert.equal(r.headers.get('content-range'),'bytes ' + first + '-' + last + '/' + bytes.length);
    assert.deepEqual(Buffer.from(await r.arrayBuffer()), bytes.subarray(first,last+1));
  }
  const invalid = await request('/' + file,{headers:{Range:'bytes=' + bytes.length + '-'}});
  assert.equal(invalid.status,416);
  assert.equal(invalid.headers.get('content-range'),'bytes */' + bytes.length);
  await invalid.text();
});
