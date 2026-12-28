// S26 완료 조건 확인: npm run check:s26 — 교육청 제출 엑셀(세로·가로·점검표)과 시수취합 엑셀을 고른 폴더에 저장
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, newWork, go, ok } from './check-helpers.mjs';

const require = createRequire(import.meta.url);
const { makeCurriculumXlsx } = require('./fixtures.js');
const ExcelJS = require('exceljs');
const ctx = await launch('s26');
const { page, tmp, queue, asked } = ctx;
try {
  const file = path.join(tmp, '편제표.xlsx');
  await makeCurriculumXlsx(file);
  await newWork(ctx);
  await go(page, '#/curriculum');
  await queue([file]);
  await page.click('#curriculum-import');
  await page.locator('#curriculum-table').waitFor();
  await page.click('.gyo-title a[href="#/curriculum/view"]');
  await page.locator('#view-vertical').waitFor();

  const out = path.join(tmp, 'out');
  fs.mkdirSync(out);
  await queue([out]);
  await page.click('#export-submit');
  await page.click('#cs-confirm');
  await page.locator('#view-notice').waitFor();
  const submit = path.join(out, '2025학년도_입학_편제표_교육청제출.xlsx');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(submit);
  assert.deepEqual(wb.worksheets.map((ws) => ws.name), ['세로 편제표', '가로 편제표', '점검표']);
  ok('1: 교육청 제출 엑셀 — 세로 편제표·가로 편제표·점검표 3개 시트');

  await queue([out]);
  await page.click('#export-hours');
  await page.waitForFunction(() => document.getElementById('view-notice')?.title.includes('시수취합'));
  const hours = new ExcelJS.Workbook();
  await hours.xlsx.readFile(path.join(out, '2025학년도_입학_편제표_시수취합.xlsx'));
  const ws = hours.worksheets[0];
  assert.deepEqual(ws.getRow(1).values.slice(1), ['입학년도', '학기', '유형', '과목', '학점', '지정여부', '개설반수', '담당과목', '수업시기', '교과(군)', '택수']);
  assert.equal(ws.rowCount, 17); // 제목 줄 + 16줄
  ok('2: 시수취합 엑셀 — 과목·학기마다 한 줄, 매크로와 같은 11칸');

  // 같은 이름이 있으면 먼저 묻고, 취소하면 그대로
  const before = fs.statSync(submit).mtimeMs;
  await queue([out], [1]);
  await page.click('#export-submit');
  await page.click('#cs-confirm');
  await page.waitForFunction(() => !document.getElementById('view-notice'));
  assert.match((await asked()).join(), /이미 있어요/);
  assert.equal(fs.statSync(submit).mtimeMs, before);
  await page.screenshot({ path: path.join(tmp, 's26.png'), fullPage: true });
  ok('3: 같은 이름의 파일이 있으면 덮어쓸지 묻고, 취소하면 그대로 둠');

  console.log(`\nS26 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's26.png')}\n엑셀: ${out}`);
} finally {
  await ctx.app.close();
}
