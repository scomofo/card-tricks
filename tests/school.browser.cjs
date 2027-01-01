// Optional Chromium smoke test. Run against the local server with Playwright available.
const { chromium } = require('playwright'),
  assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
  });
  const base = 'http://127.0.0.1:' + (Number(process.env.SCHOOL_PORT) || 8000) + '/';
  let p;
  try {
    const errors = [];
    const newPage = async (w) => {
      const page = await b.newPage({
        viewport: { width: w, height: w < 500 ? 844 : 830 },
        reducedMotion: 'reduce'
      });
      page.on('pageerror', (e) => {
        console.log('PAGE ERROR', e);
        errors.push(e);
      });
      page.setDefaultTimeout(10000);
      return page;
    };
    const click = (selector) => p.locator(selector).click();
    const btn = (name) => p.locator('#exercise').getByRole('button', { name, exact: true }).click();
    const get = (selector) => p.locator(selector).innerText();
    const show = (selector) => p.locator(selector).waitFor({ state: 'visible' });
    const route = async (path, selector) => {
      await p.evaluate((url) => (location.hash = url), path);
      await show(selector);
    };
    const state = (id) => p.evaluate((id) => SchoolProgress.get(id), id);
    const slide = (n) =>
      p.locator('#exercise input[type=range]').evaluate((el, n) => {
        el.value = n;
        el.dispatchEvent(new Event('input'));
      }, n);
    for (const w of [390, 1280]) {
      p = await newPage(w);
      await p.goto(base);
      await show('#kc-mat');
      await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
      await p.locator('#kc-cards button').nth(3).click();
      const name = (await get('#kc-sub')).match(/the ([^.]+)/)[1];
      await btn('Return it & cut');
      await btn('Turn it over');
      assert.equal(await get('#exercise h2'), 'The ' + name + '.');
      await btn('See the secret');
      await btn('See the cut');
      await btn('Try a fresh deal');
      const key = (await get('#kc-sub')).match(/Remember the (.+) without/)[1];
      await btn('I’ve got it. Cut the cards');
      for (let i = 0; i < 9; i++) {
        await btn('Deal one');
        if ((await get('#kc-sub')).includes('the ' + key + '.')) break;
      }
      await btn('Set next aside');
      await btn('Get their answer');
      await btn('Reveal my card');
      assert.equal(await get('#exercise h2'), 'You found it.');
      assert.equal((await state('t1')).correctDrills, 1);
      await click('#courseRestart');
      await show('#kc-cards .active:first-child');
      await click('#openToday');
      await show('.day-feature');
      assert.ok((await get('.day-feature')).includes('Perform now'));
      await click('.day-feature a');
      await btn('Start run');
      await btn('Finish');
      await btn('Clean run');
      assert.equal((await state('t1')).cleanRuns, 1);
      await btn('Continue');
      await show('#lessonPlan');
      assert.match(p.url(), /#daily\/t206$/);
      await click('#practiseLink');
      if (w === 390) await btn('Hold in right hand');
      for (const j of [0, 1, 2, 3]) await click('.sd-at-' + j);
      await click('.sd-at-1');
      assert.equal(
        await p.locator('.sd-slide').getAttribute('aria-label'),
        'Push the top card to the ' + (w === 390 ? 'left' : 'right')
      );
      await click('.sd-slide');
      assert.equal((await state('t206')).correctDrills, 1);
      await route('practise/t65', '.sd-profiles');
      await btn('Check my break');
      assert.ok((await state('t65')).weak);
      await slide(20);
      await btn('Check my break');
      assert.equal((await state('t65')).correctDrills, 1);
      await route('practise/t4', '.sd-pair');
      await btn('Lift two');
      await slide(50);
      await btn('Turn the pair over');
      await btn('Turn both back');
      await btn('Deal one');
      assert.equal((await state('t4')).correctDrills, 1);
      await btn('Practise with a deck');
      await btn('They matched');
      assert.equal(await p.locator('[data-for=phase2-double-lift] .rep-count').textContent(), '1 / 20');
      await route('practise/t10', '.sd-columns');
      const card = (await p.locator('.sd-column').nth(1).getAttribute('aria-label')).split(', ')[4];
      await p.locator('.sd-column').nth(1).click();
      for (const i of [0, 1, 2]) await p.locator('.sd-pile').nth(i).click();
      for (let i = 0; i < 2; i++) await click('.sd-column[aria-label*="' + card + '"]');
      for (let i = 0; i < 10; i++) await btn('Deal one');
      await btn('Reveal next');
      assert.equal((await get('#exercise h2')).toLowerCase(), 'the ' + card.toLowerCase() + '.');
      await btn('That’s my card');
      assert.equal((await state('t10')).correctDrills, 1);
      console.log('all five drills completed', w);
      await click('#performLink');
      await btn('Start run');
      await btn('Open mirror');
      await p.waitForFunction(() => document.querySelector('.rs video').readyState >= 2);
      await btn('Record up to 60s');
      await p.waitForFunction(() => document.querySelector('.rs video').currentTime > 0.6);
      await btn('Finish');
      await show('.rs[data-view=clip]');
      await click('#openStudioBtn');
      await show('#practiceStudioModal.open');
      assert.match(await get('#studioProgressText'), /of 5/);
      await click('#closeStudioBtn');
      await show('.rs[data-view=clip]');
      await btn('Delete clip');
      await btn('I got stuck');
      await btn('Timing');
      assert.equal((await state('t10')).weak, true);
      await click('#openLibrary');
      await show('#statusFilter');
      await p.selectOption('#statusFilter', 'retry');
      assert.equal(await p.locator('#library li:visible').count(), 1);
      await click('#library .return');
      await show('.rs-panel');
      assert.ok(p.url().endsWith('#perform/t10'));
      await p.goto(base + 'index.html');
      await show('#todayHeading');
      assert.match(await get('.day-feature'), /21-Card/);
      assert.match(await get('.day-feature'), /60 BPM/);
      console.log('camera, modal, retry, library, reload passed', w);
      await route('watch/t4', '.audience-only #revealLesson');
      assert.doesNotMatch(await get('body'), /Double Lift/);
      await click('#revealLesson');
      await show('#narrate');
      await click('#audience');
      await click('#learnLink');
      await show('#narrate');
      // Capture audio so the test can seek to the final cue without real-time delays.
      await p.evaluate(() => {
        window.NativeAudio = window.Audio;
        window.Audio = function (url) {
          return (window.guide = new NativeAudio(url));
        };
      });
      for (const id of ['t1', 't4', 't65', 't206', 't10']) {
        await route('first-set/' + id, '#reader');
        await p.waitForFunction((id) => document.querySelector('#learnLink').hash.endsWith('/' + id), id);
        await click('#narrate');
        await p.waitForFunction(() => window.guide && !guide.paused && guide.currentTime > 0);
        await p.evaluate(() => {
          guide.currentTime = guide.duration - 1;
        });
        await p.waitForFunction(() =>
          document
            .querySelector('#stepCount')
            .textContent.split(' / ')
            .every((n, _, ar) => n === ar[0])
        );
        if ((await p.locator('#narrate').getAttribute('aria-pressed')) === 'true') await click('#narrate');
        assert.equal(await p.evaluate(() => guide.paused), true);
      }
      console.log('all five voiced lessons passed', w);
      await p.context().setOffline(true);
      await p.reload({ waitUntil: 'domcontentloaded' });
      await show('#narrate');
      await click('#narrate');
      await p.waitForFunction(() => document.querySelector('#spokenLine').textContent.includes('Deal seven'));
      await click('#practiseLink');
      await show('.sd-columns');
      await route('practise/t250', '.rc');
      console.log('offline passed', w);
      await p.close();
    }
    assert.deepEqual(errors, []);
  } catch (e) {
    console.log(p.url(), await p.evaluate(() => document.body.innerText.slice(0, 480)));
    throw e;
  } finally {
    await b.close();
  }
})();
