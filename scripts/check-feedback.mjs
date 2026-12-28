import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { launch, newWork, go } from './check-helpers.mjs';
import fixtures from './fixtures.js';

const ctx = await launch('feedback');
const { page, tmp, queue } = ctx;
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.setDefaultTimeout(8000);
try {
  const file = await newWork(ctx);
  await go(page, '#/work/confirm');
  await page.click('#confirm-blockers a[href="#/work/upload/enroll"]');
  const bad = path.join(tmp, 'bad.xlsx');
  const good = path.join(tmp, 'sample.xlsx');
  fs.writeFileSync(bad, 'broken');
  await fixtures.makeEnrollXlsx(good);
  await queue([bad, good]);
  await page.click('#enroll-pick');
  assert.match(await page.innerText('#enroll-error'), /다시 저장/);
  await page.click('#enroll-pick');
  await page.waitForSelector('#enroll-summary');
  assert.equal(await page.locator('#enroll-error').count(), 0);

  await go(page, '#/work/sections');
  await page.fill('#blocks-0', '5');
  await page.click('#group-open');
  await page.click('#group-add');
  await page.locator('.gname').last().fill('추가 묶음');
  await page.locator('.gpick').last().fill('0');
  await page.click('#group-save');
  assert.match(await page.innerText('#group-errors'), /추가 묶음/);
  assert.equal(await page.locator('.gname').last().inputValue(), '추가 묶음');
  await page.click('#group-close'); // 묶음 고치기 화면을 닫아야 분반 수 저장 단추가 보임 (피그마 159:6481)
  await page.click('#sections-save');
  assert.match(await page.innerText('#sections-errors'), /6개 이상/);
  assert.equal(await page.inputValue('#blocks-0'), '5');
  assert.equal(await page.locator('.gpick').last().inputValue(), '0');

  fs.renameSync(file, file + '.backup');
  await go(page, '#/work/confirm');
  await page.waitForSelector('#read-retry');
  assert.match(await page.innerText('#app [role="alert"]'), /원래 위치/);
  fs.renameSync(file + '.backup', file);
  await page.click('#read-retry');
  await page.waitForSelector('#confirm-blockers');
  assert.deepEqual(errors, []);
  console.log('확정 사유 이동, 엑셀 재시도, 두 양식 입력 유지, 작업 복원 후 다시 읽기 통과');
} finally {
  await ctx.app.close();
}
