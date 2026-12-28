// S20 완료 조건 확인: npm run check:s20
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, newWork, go, ok } from './check-helpers.mjs';

const { makeCurriculumXlsx } = createRequire(import.meta.url)('./fixtures.js');
const ctx = await launch('s20');
const { page, tmp, queue } = ctx;
try {
  const file = path.join(tmp, '편제표.xlsx');
  await makeCurriculumXlsx(file);
  const workFile = await newWork(ctx); // 2027학년도 3학년 → 2025학년도 입학

  await page.click('#nav-curriculum');
  await page.locator('#curriculum-empty').waitFor();
  assert.match(await page.locator('#curriculum-empty').innerText(), /2025학년도 입학 편제표가 아직 없어요/);
  ok('1: 편제표 메뉴가 열리고, 없으면 "나이스 파일로 시작"');

  // 완료 조건: 나이스 편제 파일을 올리면 학교 지정 위, 학생 선택 그룹별 아래로 모든 과목이 한 줄씩
  await queue([file]);
  await page.click('#curriculum-import');
  await page.locator('#curriculum-table').waitFor();
  // 기존 엑셀 편제표처럼 한 표: 맨 왼쪽 '구분' 칸을 학교 지정·그룹마다 합침
  const subjectRows = await page.locator('#curriculum-table tbody tr').count();
  assert.equal(subjectRows, 14);
  const areas = await page.locator('#curriculum-table .area-cell').allInnerTexts();
  assert.deepEqual(areas.map((t) => t.trim()), ['학교 지정', '학생 선택']); // 구분은 두 가지만
  const area = page.locator('#curriculum-table .area-cell');
  assert.deepEqual([await area.nth(0).getAttribute('rowspan'), await area.nth(1).getAttribute('rowspan')], ['9', '5']);
  const groups = await page.locator('#curriculum-table .group-cell').allInnerTexts();
  assert.equal(groups.length, 2);
  assert.equal(groups[0].trim(), '2-1 A그룹');
  // 그룹 학기 칸은 과목마다 4·4·4가 아니라 그룹 줄 전체에 합친 '택2 / 8' 한 칸
  const sem = page.locator('#curriculum-table .group-sem');
  assert.equal(await sem.count(), 2);
  assert.match(await sem.nth(0).innerText(), /택2\s+8/);
  assert.equal(await sem.nth(0).getAttribute('rowspan'), '3');
  const cols = await page.locator('#curriculum-table thead th').allInnerTexts();
  const semCol = await sem.nth(0).evaluate((td) => td.getBoundingClientRect().left);
  const head21 = await page.locator('#curriculum-table thead th').nth(cols.indexOf('2-1')).evaluate((th) => th.getBoundingClientRect().left);
  assert.ok(Math.abs(semCol - head21) < 2, '택2 칸이 2-1 열에 있어야 함');
  // 그룹 색은 줄 전체가 아니라 그 그룹 학기 칸('택n')에만, 그룹끼리는 다른 색 (사용자 결정)
  const bg = (el) => el.evaluate((e) => getComputedStyle(e).backgroundColor);
  assert.equal(await bg(page.locator('#curriculum-table tbody tr').nth(9)), 'rgba(0, 0, 0, 0)');
  assert.notEqual(await bg(sem.nth(0)), 'rgba(0, 0, 0, 0)');
  assert.notEqual(await bg(sem.nth(0)), await bg(sem.nth(1)));
  assert.match(await page.locator('#curriculum-total').innerText(), /교과 44 · 창체 18 · 총 62/);
  assert.equal(await page.locator('#curriculum-mismatch').count(), 0);
  assert.ok(fs.existsSync(path.join(path.dirname(workFile), '2025학년도_입학_편제표.gyojeom')));
  await page.screenshot({ path: path.join(tmp, 's20.png'), fullPage: true });
  ok(`2: 과목 ${subjectRows}개, 구분 '학교 지정 9 · 학생 선택 5', 그룹 2개에 다른 색, 2-1 칸에 '택2 / 8', 합계 "교과 44 · 창체 18 · 총 62", 편제표 파일 생김`);

  console.log(`\nS20 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's20.png')}`);
} finally {
  await ctx.app.close();
}
