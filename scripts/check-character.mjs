// Run with node scripts/check-character.mjs after npm run css.
import assert from 'node:assert/strict';
import { _electron as electron } from 'playwright-core';
import path from 'node:path';
import { launch, newWork, go } from './check-helpers.mjs';
import art from '../src/brand/characters.js';
import fixtures from './fixtures.js';

const ctx = await launch('character', { classes: [8, 8, 3] });
const { page, app, tmp } = ctx;
const shots = process.env.GYOJEOM_PREVIEWS;
const capture = async name => {
  if (shots) await page.screenshot({ path: path.join(shots, name + '.png') });
};
const errors = [];
page.on('pageerror', err => errors.push(err.message));
page.setDefaultTimeout(6000);
try {
  await page.locator('#recent-empty').waitFor();
  await capture('welcome');
  await page.click('#profile-open');
  await page.locator('#color-picker input').first().waitFor({ state: 'attached' });
  const choices = page.locator('#color-picker input');
  assert.equal(await choices.count(), 6);
  for (const [id, [name, light]] of Object.entries(art.colors)) {
    await page.check(`input[value="${id}"]`);
    assert.equal(await page.locator('#color-name').innerText(), name);
    for (const selector of ['.gyo-preview']) {
      assert.equal(await page.locator(selector + ' stop').first().getAttribute('stop-color'), light);
    }
    assert.equal(await page.locator('link[rel=icon]').getAttribute('href'), 'brand/icons/' + id + '.png');
  }
  await page.check('input[value=mint]');
  await capture('palette');
  await go(page, '#/');
  for (const selector of ['.gyo-logo', '.gyo-welcome']) {
    assert.equal(await page.locator(selector + ' stop').first().getAttribute('stop-color'), art.colors.mint[1]);
  }
  await newWork(ctx);
  await page.click('#go-enroll');
  await page.locator('#enroll-empty').waitFor();
  assert.equal(await page.locator('#enroll-drop .gyo-art').count(), 1); // 피그마 '올리기 전': 캐릭터만, 파일 예시는 없음
  await capture('enroll');
  const file = path.join(tmp, 'sample.xlsx');
  await fixtures.makeEnrollXlsx(file, { edit: picks => {
    picks.get('20101').add('0:0');
    picks.get('20101').add('0:1');
  } });
  await ctx.queue([file]);
  await page.click('#enroll-pick');
  await page.locator('#enroll-summary').waitFor();
  await go(page, '#/work/upload/promote');
  await page.locator('#promote-empty').waitFor();
  assert.equal(await page.locator('#promote-drop .gyo-art').count(), 1);
  await capture('promote');
  await go(page, '#/work/sections');
  await page.fill('#blocks-0', '6');
  await page.fill('#blocks-1', '6');
  for (const input of await page.locator('input[id^="sec-"]').all()) await input.fill('2');
  await page.click('#sections-save');
  await page.locator('#sections-saved').waitFor();
  await go(page, '#/work/blocks');
  await page.locator('#blocks-empty').waitFor();
  await capture('blocks');
  await page.click('#blocks-run');
  await page.locator('#blocks-result h2').first().waitFor();
  await go(page, '#/work/assign');
  await page.click('#assign-run');
  await page.locator('#assign-unassigned').waitFor();
  await go(page, '#/work/unassigned');
  await page.click('.gyo-help summary');
  await page.locator('.clash').waitFor();
  await capture('conflict');
  assert.deepEqual(errors, []);
} finally {
  await app.close();
}

const restarted = await electron.launch({ args: ['.'], env: {
  ...process.env, GYOJEOM_USER_DATA: path.join(tmp, 'userdata'),
} });
try {
  const home = await restarted.firstWindow();
  await home.locator('#recent-list').waitFor({ timeout: 6000 });
  await home.click('#profile-open');
  assert.equal(await home.locator('input[name=character]:checked').inputValue(), 'mint');
  await home.check('input[value=indigo]');
  assert.equal(await home.locator('#color-save').innerText(), '이 PC에 저장했어요.');
  console.log('OK: six palettes, logo, character, guides, restart and reset');
} finally {
  await restarted.close();
  (await import('node:fs')).rmSync(path.join(tmp, 'userdata'), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); // 캐시가 쌓이지 않게
}
