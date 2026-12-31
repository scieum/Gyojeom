import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { launch, newWork, go } from './check-helpers.mjs';

const ctx = await launch('manual');
const { app, page, tmp } = ctx;
console.log(tmp);
const original = fs.readFileSync('output/pdf/Gyojeom-Teachers-Guide-v1.0.pdf');
assert.deepEqual(fs.readFileSync('website/manual/Gyojeom-Teachers-Guide-v1.0.pdf'),original);
page.setDefaultTimeout(9000);
page.on('pageerror', e => console.error(e.message));
page.on('console', m => { if (['warning','error'].includes(m.type())) console.log(m.text().slice(0,450)); });
const shot = name => page.screenshot({ path: path.join(tmp,name+'.png') });
const viewer = page.locator('#manual-viewer');
const shown = n => viewer.locator('canvas[aria-label$=" '+n+'쪽"]').waitFor();
try {
  await page.waitForSelector('[data-manual]');
  await shot('home');
  await page.click('[data-manual]');
  await shown(1);
  await shot('preview');
  await viewer.locator('[data-next]').click();
  await shown(2);
  assert.ok(await viewer.locator('.manual-sheet a').count()>35);
  await viewer.locator('a[href="#page=5"]').click();
  await shown(5);
  await page.keyboard.press('ArrowRight');
  await shown(6);
  await page.keyboard.press('ArrowLeft');
  await shown(5);
  const initial = await viewer.locator('canvas').boundingBox();
  await viewer.locator('[data-in]').click();
  await page.waitForFunction(w => document.querySelector('#manual-viewer canvas').clientWidth > w+5, initial.width);
  await viewer.locator('[data-fit]').click();
  await page.waitForFunction(w => Math.abs(document.querySelector('#manual-viewer canvas').clientWidth - w) < 1, initial.width);
  await viewer.locator('input').fill('100');
  await page.keyboard.press('Enter');
  await shown(100);
  assert.ok(await viewer.locator('[data-next]').isDisabled());
  const dest = path.join(tmp, '교점 매뉴얼.pdf');
  await app.evaluate(({dialog},filePath) => {
    const choices = [
      {canceled:true},
      {canceled:false, filePath:filePath+'/missing/test.pdf'},
      {canceled:false, filePath},
    ];
    dialog.showSaveDialog = async () => choices.shift();
  },dest);
  await viewer.locator('.manual-save').click();
  await viewer.locator('.manual-save:enabled').waitFor();
  assert.equal(fs.existsSync(dest),false);
  await viewer.locator('.manual-save').click();
  await viewer.locator('.manual-notice').filter({hasText:'저장하지 못했습니다'}).waitFor();
  await viewer.locator('.manual-save').click();
  await viewer.locator('.manual-notice').filter({hasText:'저장했습니다'}).waitFor();
  assert.ok(fs.readFileSync(dest).equals(original));
  await page.keyboard.press('Escape');
  await viewer.waitFor({state:'detached'});
  await newWork(ctx);
  await go(page,'#/settings/help');
  await page.waitForSelector('#help-search');
  await page.evaluate(() => Promise.all(document.getAnimations().filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))));
  await shot('help');
  await page.click('[data-manual]');
  await shown(1);
  await viewer.locator('[data-close]').click();
  await viewer.waitFor({state:'detached'});
  assert.ok(await page.locator('#help-search').isVisible());
  console.log('OK offline manual, contents, keys, zoom/fit, page input, cancel/error/save, help and close');
} finally {
  await app.close();
}
