// S26 완료 조건 확인: npm run check:s26 — 검토용 엑셀(세로·가로·점검표)과 시수취합 엑셀을 고른 폴더에 저장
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
  // 피그마 161:16065: 점검 전에는 교육청 제출 파일이 잠김 — 내보내기에서 '점검 전 · 점검하기'
  await page.click('#export-submit');
  await page.locator('#view-error').waitFor();
  assert.match(await page.locator('#view-error').innerText(), /점검한 뒤에/);
  await go(page, '#/work/export');
  assert.match(await page.locator('#x-submit-row').innerText(), /점검표 —[\s\S]*점검 전[\s\S]*점검하기/);
  await page.click('#x-submit');
  await page.locator('#check-list').waitFor(); // 점검 탭을 열면 점검표를 만든 것으로
  await go(page, '#/curriculum/view');
  await page.locator('#view-vertical').waitFor();
  await queue([out]);
  await page.click('#export-submit');
  await page.click('#cs-confirm');
  await page.locator('#view-notice').waitFor();
  const submit = path.join(out, '2025학년도_입학_편제표_검토용.xlsx');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(submit);
  assert.deepEqual(wb.worksheets.map((ws) => ws.name), ['교육과정편제표', '교육과정편제표(가로)', '교육과정편성점검표']);
  await go(page, '#/work/export');
  assert.match(await page.locator('#x-submit-row').innerText(), /에 저장했어요[\s\S]*저장함[\s\S]*다시 저장/); // 161:16280
  ok('1: 점검 전 잠김 → 점검 → 검토용 엑셀(세로·가로·점검표 3개 시트) 저장, 내보내기에 저장 완료');

  // 피그마 161:9006: 시수취합 파일은 저장 전에 미리보기 — 엑셀과 같은 16줄
  await page.click('#x-hours');
  await page.locator('#hours-table').waitFor();
  assert.equal(await page.locator('#hours-table tbody tr').count(), 16);
  assert.equal(await page.locator('#hours-back').innerText(), '← 내보내기');
  await queue([out]);
  await page.click('#hours-save');
  await page.waitForFunction(() => document.getElementById('hours-notice')?.title.includes('시수취합'));
  const hours = new ExcelJS.Workbook();
  await hours.xlsx.readFile(path.join(out, '2025학년도_입학_편제표_시수취합.xlsx'));
  const ws = hours.worksheets[0];
  assert.deepEqual(ws.getRow(1).values.slice(1), ['입학년도', '학기', '유형', '과목', '학점', '지정여부', '개설반수', '담당과목', '수업시기', '교과(군)', '택수']);
  assert.equal(ws.rowCount, 17); // 제목 줄 + 16줄
  ok('2: 시수취합 — 저장 전 미리보기 16줄, 엑셀은 과목·학기마다 한 줄, 매크로와 같은 11칸');
  await go(page, '#/curriculum/view');
  await page.locator('#view-vertical').waitFor();

  // 같은 이름이 있으면 먼저 묻고, 취소하면 그대로
  const before = fs.statSync(submit).mtimeMs;
  await queue([out], [1]);
  await page.click('#export-submit');
  await page.click('#cs-confirm');
  let said = [];
  for (let i = 0; i < 100 && !said.length; i++) { said = await asked(); if (!said.length) await page.waitForTimeout(100); } // 덮어쓸지 묻기를 기다린다
  assert.match(said.join(), /이미 있어요/);
  await page.waitForTimeout(300);
  assert.equal(fs.statSync(submit).mtimeMs, before);
  await page.screenshot({ path: path.join(tmp, 's26.png'), fullPage: true });
  ok('3: 같은 이름의 파일이 있으면 덮어쓸지 묻고, 취소하면 그대로 둠');

  console.log(`\nS26 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's26.png')}\n엑셀: ${out}`);
} finally {
  await ctx.app.close();
}
