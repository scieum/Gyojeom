// S18 완료 조건 확인: npm run check:s18
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, prepare, go, ok } from './check-helpers.mjs';

const { makeEnrollXlsx } = createRequire(import.meta.url)('./fixtures.js');
const ctx = await launch('s18');
const { page, tmp } = ctx;
try {
  const enrollFile = path.join(tmp, '수강신청.xlsx');
  await makeEnrollXlsx(enrollFile);
  const workFile = await prepare(ctx, 'enroll', { enrollFile });
  await go(page, '#/work/sections');
  await page.locator('#group-edit').waitFor();
  await page.click('#group-edit summary');
  assert.equal(await page.locator('#blocks-2').count(), 0);
  ok('1: 처음에는 묶음 2개 (1학기 [택6], 2학기 [택6])');

  // 완료 조건: 1학기 [택6]에서 과목 두 개를 새 묶음 '1학기 [택1]'로 옮긴다
  await page.click('#group-add');
  const rows = page.locator('#group-rows tr');
  await rows.nth(2).locator('.gname').fill('1학기 [택1]');
  await rows.nth(2).locator('.gpick').fill('1');
  await rows.nth(0).locator('.gpick').fill('5');
  await page.selectOption('#gsel-1', '2');
  await page.selectOption('#gsel-2', '2');
  await page.click('#group-save');
  await page.locator('#sections-saved').waitFor();

  await page.locator('#blocks-2').waitFor();
  const names = await page.locator('#sections-form table').first().locator('tbody tr td:first-child').allInnerTexts();
  assert.deepEqual([...names].sort(), ['1학기 [택1]', '1학기 [택6]', '2학기 [택6]']);
  await page.fill('#blocks-0', '6');
  await page.fill('#blocks-1', '2');
  const doc = JSON.parse(fs.readFileSync(workFile, 'utf8'));
  assert.deepEqual(doc.subject.filter((s) => s.group === '1학기 [택1]').map((s) => s.id), [1, 2]);
  assert.equal(doc.subject.find((s) => s.group === '1학기 [택6]').pick, 5);
  await page.screenshot({ path: path.join(tmp, 's18.png'), fullPage: true });
  ok(`2: 묶음 3개 (${names.join(', ')}), 시간 묶음 개수를 묶음마다 따로 넣음`);

  console.log(`\nS18 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's18.png')}`);
} finally {
  await ctx.app.close();
}
