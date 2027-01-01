// Two independent devices, real HTTP cookies and the installed offline app.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { once } = require('node:events');
(async () => {
  const { schoolServer } = await import('../server.mjs');
  const server = schoolServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/#profile';
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const errors = [];
  async function device(width) {
    const p = await browser.newPage({ viewport: { width, height: 870 } });
    p.setDefaultTimeout(12000);
    if (process.env.SCHOOL_TRACE)
      p.on('response', (r) => {
        if (r.url().includes('/api/'))
          console.log(width, r.url(), r.status(), r.request().postDataJSON()?.version);
      });
    p.on('pageerror', (err) => {
      console.error(err);
      errors.push(err);
    });
    await p.goto(url);
    await p.waitForFunction(() => navigator.serviceWorker.controller);
    await p.waitForSelector('#pfCreate');
    return p;
  }
  const goal = (p) => p.locator('.pf-week select');
  const synced = (p) =>
    p
      .waitForFunction(() => document.querySelector('.pf-state')?.textContent.startsWith('Last synced'))
      .catch(async (error) => {
        console.error('Profile sync failed', await p.innerText('.pf-state'), await p.innerText('.pf-message'));
        throw error;
      });
  const profile = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('sleight-school-device-v1')));
  try {
    const a = await device(390),
      b = await device(1280);
    await goal(a).selectOption('5');
    await a.evaluate(() => SchoolProgress.record('t16', 'drill', false, 'Review the second move.', { step: 2 }));
    await a.evaluate(() => {
      Profiles.storage.setItem('sleight-school-notes', JSON.stringify({ t16: 'Keep eye contact.' }));
      Profiles.storage.setItem('sleight-school-bookmarks', JSON.stringify(['t16']));
    });
    await a.fill('#pfCreate input', 'Luna');
    await a.click('#pfCreate button');
    await synced(a);
    await a.click('#pfCode');
    await a.waitForSelector('.pf-pair code');
    await b.click('.pf-controls details summary');
    await b.fill('#pfLink input', await a.innerText('.pf-pair code'));
    await b.click('#pfLink button');
    await synced(b);
    assert.equal(await goal(b).inputValue(), '5');
    assert.equal(await b.evaluate(() => SchoolProgress.get('t16').retryStep), 2);
    assert.match(await b.innerText('.pf-list'), /Step 2/);
    assert.equal((await profile(b)).data['sleight-school-notes'].t16, 'Keep eye contact.');
    assert.deepEqual((await profile(b)).data['sleight-school-bookmarks'], ['t16']);
    assert.equal(await b.locator('.pf-acts details').count(), 2);
    await b.context().setOffline(true);
    await b.waitForFunction(() => !navigator.onLine);
    // Commit the competing change first, while the second device has its
    // previous revision and is disconnected. Then edit and reload offline.
    await goal(a).selectOption('7');
    await a.click('#pfSave');
    await synced(a);
    assert.equal((await profile(a)).version, 2);
    assert.equal((await profile(b)).version, 1);
    await goal(b).selectOption('2');
    await b.reload({ waitUntil: 'domcontentloaded' });
    await b.waitForSelector('#pfSave');
    assert.equal(await goal(b).inputValue(), '2');
    assert.equal((await profile(b)).dirty, true);
    await b.context().setOffline(false);
    await b.waitForSelector('#pfLoad');
    assert.equal((await profile(b)).data['sleight-school-goal'], 2);
    b.once('dialog', (d) => d.accept());
    await b.click('#pfLoad');
    await b.waitForFunction(() => document.querySelector('.pf-week select')?.value === '7');
    await goal(b).selectOption('4');
    await b.click('#pfSave');
    await synced(b);
    await a.click('#pfSave');
    await a.waitForSelector('#pfLoad');
    await a.click('#pfLoad');
    await a.waitForFunction(() => document.querySelector('.pf-week select')?.value === '4');
    await a.click('.pf-controls summary');
    a.once('dialog', (d) => d.accept());
    await a.click('#pfLogout');
    await a.waitForSelector('#pfCreate');
    assert.equal(await goal(a).inputValue(), '5', 'guest profile restored');
    assert.equal(await profile(a), null);
    assert.equal((await profile(b)).data['sleight-school-goal'], 4);
    // A valid device cookie can recover a cleared local copy.
    await b.evaluate(() => localStorage.removeItem('sleight-school-device-v1'));
    await b.reload({ waitUntil: 'domcontentloaded' });
    await b.fill('#pfCreate input', 'Test');
    await b.click('#pfCreate button');
    await b.click('#pfResume');
    await synced(b);
    assert.equal(await b.innerText('#profile h1'), 'Luna');
    assert.equal(await goal(b).inputValue(), '4');
    assert.deepEqual(errors, []);
    console.log(
      'Profile pairing, history, routines, offline edits, conflict resolution and guest restore passed.'
    );
  } finally {
    await browser.close();
    server.close();
  }
})();
