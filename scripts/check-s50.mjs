// S50 완료 조건 확인: npm run check:s50 — 편제표 과목 표의 '교사 수' 칸을 저장하고 다시 열어도 남는다 (docs/block-plan.md)
import assert from 'node:assert';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, newWork, go, ok } from './check-helpers.mjs';

const require = createRequire(import.meta.url);
const { makeCurriculumXlsx } = require('./fixtures.js');
const c = require('../lib/curriculum.js');
const ctx = await launch('s50');
const { page, tmp, queue } = ctx;
const chem = () => page.locator('#details-table .detail-row', { hasText: '화학' });
try {
  const file = path.join(tmp, '편제표.xlsx');
  await makeCurriculumXlsx(file);
  const workFile = await newWork(ctx);
  await go(page, '#/curriculum');
  await queue([file]);
  await page.click('#curriculum-import');
  await page.locator('#curriculum-table').waitFor();
  await go(page, '#/curriculum/groups');
  await page.locator('#details-table').waitFor();
  assert.ok((await page.locator('#details-table thead').innerText()).includes('교사 수'));
  ok('1: 과목별 표에 "교사 수" 칸');

  await chem().locator('.d-teachers').fill('1.5');
  await page.click('#groups-save');
  await page.locator('#groups-error-list').waitFor();
  assert.match(await page.locator('#groups-error-list').innerText(), /화학: 교사 수/);
  ok('2: 정수가 아니면 막음');

  await chem().locator('.d-teachers').fill('2');
  await page.click('#groups-save');
  await page.locator('#groups-saved').waitFor();
  await go(page, '#/curriculum');
  await page.locator('#curriculum-table').waitFor();
  await go(page, '#/curriculum/groups');
  await page.locator('#details-table').waitFor();
  assert.equal(await chem().locator('.d-teachers').inputValue(), '2');
  const cur = c.readCurriculum(path.join(path.dirname(workFile), '2025학년도_입학_편제표.gyojeom'));
  assert.equal(cur.subjects.find((s) => s.name === '화학').teachers, 2);
  await page.screenshot({ path: path.join(tmp, 's50.png'), fullPage: true });
  ok('3: 화학 교사 수 2를 저장하고 다시 열어도 남고, 편제표 파일에도 있음');

  console.log(`\nS50 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's50.png')}`);
} finally {
  await ctx.app.close();
}
