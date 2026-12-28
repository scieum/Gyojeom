// S2 완료 조건 확인: npm run check:s2
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, newWork, ok } from './check-helpers.mjs';

const { makeEnrollXlsx } = createRequire(import.meta.url)('./fixtures.js');
const ctx = await launch('s2');
const { page, tmp, queue, asked } = ctx;
try {
  const good = path.join(tmp, '수강신청.xlsx');
  await makeEnrollXlsx(good);
  const odd = path.join(tmp, '수강신청-경고.xlsx');
  await makeEnrollXlsx(odd, { edit: (p) => p.get('2101').delete('0:0') }); // 학생001이 1학기에 5과목만
  const bad = path.join(tmp, '수강신청-틀림.xlsx');
  await makeEnrollXlsx(bad);
  {
    const ExcelJS = (await import('exceljs')).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(bad);
    wb.worksheets[0].getRow(10).getCell(9).value = '예';
    await wb.xlsx.writeFile(bad);
  }

  const workFile = await newWork(ctx);
  await page.click('#go-enroll');
  await page.locator('#enroll-empty').waitFor();
  ok('1: 파일 없음 상태');

  // 완료 조건: 리로스쿨 엑셀을 고르면 "학생 201명 · 과목 N개"와 과목별 신청 인원표
  await queue([good]);
  await page.click('#enroll-pick');
  await page.locator('#enroll-summary').waitFor();
  assert.equal(await page.locator('#enroll-summary').innerText(), '학생 201명 · 과목 24개');
  assert.equal(await page.locator('#enroll-table tr.subject-row').count(), 24); // D4: 선택 묶음 줄은 따로
  assert.equal(await page.locator('#enroll-warnings').count(), 0);
  const doc = JSON.parse(fs.readFileSync(workFile, 'utf8'));
  assert.equal(doc.student.length, 201);
  assert.equal(doc.enrollment.length, 201 * 12);
  await page.screenshot({ path: path.join(tmp, 's2.png') });
  ok('2: 학생 201명 · 과목 24개, 신청 인원표 24줄, 작업 파일에 저장');

  // 다시 올리기: 지운다고 먼저 묻고, 취소하면 그대로
  await page.click('#enroll-pick');
  await page.locator('#reupload-dialog').waitFor(); // D4: 앱 안 확인 창
  assert.match(await page.locator('#reupload-dialog').innerText(), /다시 올릴까요[\s\S]*분반 수와 배정은 그대로/);
  await page.click('#reupload-cancel');
  await page.locator('#enroll-summary').waitFor();
  assert.equal(await page.locator('#reupload-dialog').count(), 0);
  void asked;
  assert.equal(await page.locator('#enroll-warnings').count(), 0);
  ok('3: 다시 올리기 전에 묻고, 취소하면 바뀌지 않음');

  // 경고: 묶음에서 고른 개수가 다른 학생
  await queue([odd]);
  await page.click('#enroll-pick');
  await page.click('#reupload-ok');
  await page.locator('#enroll-warnings').waitFor();
  assert.match(await page.locator('#enroll-warnings').innerText(), /2101 학생001: 1학기 \[택6\]에서 5과목/);
  ok('4: 고른 개수가 다른 학생 경고');

  // 읽기 실패: 어느 줄·칸이 문제인지
  await queue([bad]);
  await page.click('#enroll-pick');
  await page.click('#reupload-ok');
  await page.locator('#enroll-error').waitFor();
  await page.locator('#enroll-context').waitFor(); // D4: 문제가 있는 곳 (그 줄 앞뒤)
  assert.match(await page.locator('#enroll-error').innerText(), /10번째 줄 I칸/);
  ok('5: 읽기 실패 시 줄·칸 표시');

  console.log(`\nS2 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's2.png')}`);
} finally {
  await ctx.app.close();
}
