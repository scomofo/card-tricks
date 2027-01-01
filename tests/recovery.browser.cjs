// Run beside school.browser.cjs against the same local app and Chromium.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const page = await browser.newPage({
      viewport:{width:390, height:844}, reducedMotion:'reduce', serviceWorkers:'block'
    });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const base = 'http://127.0.0.1:' + (Number(process.env.SCHOOL_PORT) || 8000) + '/';
    const el = selector => page.locator(selector);
    const click = name => el('#exercise').getByRole('button', {name, exact:true}).click();
    const state = id => page.evaluate(id => SchoolProgress.get(id), id);
    const practise = async id => {
      await page.goto(base + '#practise/' + id);
      await el('#exercise h2').waitFor();
    };
    const slide = value => el('.sd-adjust input').evaluate((control, value) => {
      control.value = value;
      control.dispatchEvent(new Event('input'));
    }, value);

    // Freeze just the first shuffle for this regression. Reload restores real randomness.
    await page.goto(base + '#library');
    await page.evaluate(() => { Math.random = () => 0; });
    await practise('t5');
    await click('Keep the seam');
    await click('Square and check');
    await click('Check order');
    assert.equal((await state('t5')).retryStep, 3);
    await click('Another cue');
    await click('Square and check');
    await click('Check move');
    assert.equal((await state('t5')).retryStep, 3);
    await page.reload();
    assert.equal(await el('.rc-number').textContent(), 'Step 2 of 4');
    await click('Cut at the break');
    await click('Check move');
    assert.equal((await state('t5')).weak, false);

    await practise('t4');
    await click('Lift two');
    await slide(50);
    await click('Turn the pair over');
    await click('Turn one back');
    await page.reload();
    await click('Turn both back');
    await click('Deal both');
    await page.reload();
    await click('Deal one');
    assert.equal((await state('t4')).weak, false);
    await click('Practise with a deck');
    await click('I saw a split');
    await page.reload();
    await click('They matched');
    assert.equal((await state('t4')).weak, false);

    await practise('t206');
    await click('Hold in right hand');
    await el('.sd-at-0').click();
    await el('.sd-at-2').click();
    await page.reload();
    assert.equal(await el('.sd-slide').getAttribute('aria-label'), 'Push the top card to the left');
    for (const i of [1,2,3,1]) await el('.sd-at-' + i).click();
    await el('.sd-slide').click();
    assert.equal((await state('t206')).weak, false);
    await practise('t65');
    await slide(89);
    await click('Check my break');
    await page.reload();
    assert.equal(await el('.sd-adjust input').inputValue(), '89');
    await slide(20);
    await click('Check my break');
    assert.equal((await state('t65')).weak, false);

    await practise('t1');
    const originalKey = await el('#kc-sub').innerText();
    await click('I’ve got it. Cut the cards');
    await click('Set next aside');
    await click('Get their answer');
    await click('Reveal my card');
    const [cut] = (await state('t1')).gaps[0].state;
    await page.reload();
    assert.equal(await el('#kc-sub').innerText(), originalKey);
    await click('Retry the deal');
    for (let i = 0; i < 10 - cut; i++) await click('Deal one');
    await click('Set next aside');
    await click('Get their answer');
    await click('Reveal my card');
    assert.equal((await state('t1')).weak, false);

    await practise('t10');
    await el('.sd-column').nth(1).click();
    await page.mouse.move(0,0);
    await el('.sd-pile').nth(1).click();
    assert.equal((await state('t10')).retryStep, 2);
    await page.reload();
    const card = (await el('.sd-prompt').textContent()).match(/Remember the (.+) in the/)[1];
    for (const i of [0,1,2]) await el('.sd-pile').nth(i).click();
    for (let i = 0; i < 2; i++) await el('.sd-column[aria-label*="' + card + '"]').click();
    await click('Reveal next');
    assert.equal((await state('t10')).retryStep, 7);
    await page.reload();
    assert.ok((await el('.sd-prompt').textContent()).includes(card));
    for (let i = 0; i < 10; i++) await click('Deal one');
    await click('Reveal next');
    assert.equal((await el('#exercise h2').textContent()).toLowerCase(), 'the ' + card.toLowerCase() + '.');
    await click('That’s my card');
    assert.equal((await state('t10')).weak, false);

    await page.goto(base + '#t5');
    await el('#answers').getByText('20 cards',{exact:true}).click();
    await el('#practiseLink').click();
    await el('.rc-check').waitFor();
    await page.reload();
    await click('32 cards');
    await click('Continue practice');
    await el('.rc-table').waitFor();
    assert.equal((await state('t5')).weak, false);

    await page.goto(base + '#t16');
    for (const name of ['Show next move','Another step','Show next move','I missed it']) {
      await el('#answers').getByText(name).click();
    }
    await el('#practiseLink').click();
    await el('.rc-tag').waitFor();
    await page.reload();
    assert.equal((await state('t16')).retryStep, 3);
    assert.match(await el('.rc-number').textContent(), /^Step 2 of /);
    assert.deepEqual(errors, []);
    console.log('Passed exact retries after reload for five interactive drills, sequence practice and both checks.');
  } finally {
    await browser.close();
  }
})();
