// A private correction, a direct jump back to the handling, and spectator practice.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const base = 'http://127.0.0.1:' + (Number(process.env.SCHOOL_PORT) || 8000) + '/';
  try {
    const errors = [];
    const p = await browser.newPage({ viewport: { width: 390, height: 840 }, reducedMotion: 'reduce' });
    p.setDefaultTimeout(10000);
    p.on('pageerror', (e) => errors.push(e));
    const send = async (q) => {
      await p.fill('#coQuestion', q);
      await p.press('#coQuestion', 'Enter');
    };
    await p.goto(base + '#practise/first-set/t4');
    await p.getByRole('button', { name: 'Lift one', exact: true }).click();
    await p.click('#practiceCoach');
    await p.waitForSelector('#coach[open]');
    assert.match(await p.innerText('.co-log'), /Take a break under two/);
    await send('My double lift keeps splitting');
    assert.match(await p.innerText('.co-log section:last-child'), /both inner corners/);
    await p.click('.co-log section:last-child button');
    await p.waitForSelector('#reader:not([hidden])');
    assert.equal(new URL(p.url()).hash, '#first-set/t4');
    assert.match(await p.innerText('#stepCount'), /^3 /);
    await p.click('#askCoach');
    await send('Explain this step');
    assert.match(await p.innerText('.co-log section:last-child'), /one clean outline/);
    await send('What should I learn first?');
    assert.equal(await p.getAttribute('.co-log section:last-child a', 'href'), '#t206');
    await send('What do I say?');
    await p.click('.co-log section:last-child a');
    await p.waitForSelector('.spectator');
    assert.equal(new URL(p.url()).hash, '#simulate/first-set/t4');
    assert.equal(await p.locator('dialog[open]').count(), 0);
    for (let n = 0; n < 12; n++) {
      if (await p.locator('.sp-review').count()) break;
      const line = p.locator('.sp-turn textarea');
      if (await line.count()) await line.fill('Private spectator line');
      await p.locator('.sp-choices button').first().click();
    }
    await p.waitForSelector('.sp-review');
    assert.equal(await p.evaluate(() => SchoolProgress.get('t4').runs), 0);
    assert.equal(await p.evaluate(() => JSON.stringify(localStorage).includes('Private spectator line')), false);
    await p.click('#openSkills');
    await p.click('.st-browse');
    await p.waitForSelector('.st-results button');
    assert.equal(await p.locator('.st-results button').count(), 250);
    await p.keyboard.press('Escape');
    await p.click('#openToday');
    await p.waitForSelector('.day-feature');
    assert.deepEqual(errors, []);
    console.log('Private coaching, step jump, prerequisite, spectator practice, and skills passed.');
  } finally {
    await browser.close();
  }
})();
