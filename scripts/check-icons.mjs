import assert from 'node:assert/strict';
import { launch, newWork } from './check-helpers.mjs';

const ctx = await launch('icons');
const { page, app } = ctx;
page.setDefaultTimeout(7000);
const errors = [];
page.on('pageerror', e => errors.push(e.message));
async function capture(name) {
  await page.evaluate(() => Promise.all([...document.images].map(i => i.decode())));
  if (process.env.GYOJEOM_PREVIEWS) {
    await page.screenshot({ path: process.env.GYOJEOM_PREVIEWS + '/' + name + '.png' });
  }
}
try {
  await page.click('#color-open');
  await page.check('input[value="mint"]');
  await page.keyboard.press('Escape');
  await newWork(ctx);
  await page.locator('#nav-ai').waitFor();
  assert.equal(await page.locator('#side .gyo-nav-icon').count(), 11);
  assert.equal(await page.locator('#side .gyo-logo stop').first().getAttribute('stop-color'), '#a4f7df');
  for (const key of ['curriculum', 'promote', 'timetable', 'exam', 'backup', 'versions', 'ai', 'export']) {
    await page.click('#nav-' + key);
    await page.locator('#nav-' + key + '[aria-current="page"]').waitFor();
    if (key === 'ai') await page.locator('.gyo-providers img').last().waitFor();
    else if (key === 'export') await page.locator('#neis-form').waitFor();
    else await page.locator('#app .gyo-art').waitFor();
    await capture(key);
  }
  await page.click('#side a[title="처음으로"]');
  await page.locator('.gyo-recent img').first().waitFor();
  await capture('recent');
  assert.deepEqual(errors, []);
  console.log('OK: 11 navigation icons, selected color, 8 destinations and recent file');
} finally {
  await app.close();
}
