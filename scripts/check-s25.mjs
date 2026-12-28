// S25 완료 조건 확인: npm run check:s25 — 세로(교과별 소계)·가로(학기 6칸)·학생용 편제표 보기와 PDF 저장
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, newWork, go, ok } from './check-helpers.mjs';

const { makeCurriculumXlsx } = createRequire(import.meta.url)('./fixtures.js');
const ctx = await launch('s25');
const { page, tmp, queue } = ctx;
try {
  const file = path.join(tmp, '편제표.xlsx');
  await makeCurriculumXlsx(file);
  await newWork(ctx);

  await go(page, '#/curriculum/view');
  await page.locator('#view-empty').waitFor();
  ok('1: 편제표가 없으면 과목표에서 시작하라고 안내');

  await go(page, '#/curriculum');
  await queue([file]);
  await page.click('#curriculum-import');
  await page.locator('#curriculum-table').waitFor();
  await page.click('.gyo-title a[href="#/curriculum/view"]');
  await page.locator('#view-vertical').waitFor();
  const subs = await page.locator('#view-vertical .subtotal').allInnerTexts();
  assert.ok(subs.some((t) => /국어 소계\s+8\s+4\s+4/.test(t)), subs.join('\n'));
  assert.ok(subs.some((t) => /예술 소계\s+6\s+3\s+3/.test(t))); // 교차(음악·미술)는 학기 합계를 반으로
  assert.ok(subs.some((t) => /학생 선택 소계\s+12/.test(t)));
  // 같은 그룹(택) 과목들은 그 학기 칸 하나를 세로로 합치고 '택n / 학점' (엑셀 편제표 모양)
  const groupSem = page.locator('#view-vertical .group-sem');
  assert.deepEqual(await groupSem.evaluateAll((list) => list.map((td) => [td.rowSpan, td.innerText.replace(/\s+/g, ' ')])), [[3, '택2 8'], [2, '택1 4']]);
  assert.match(await page.locator('#view-vertical tfoot').innerText(), /교과 계\s+44\s+17\s+11\s+12\s+4/);
  await page.screenshot({ path: path.join(tmp, 's25-vertical.png'), fullPage: true });
  ok('2: 세로 편제표 — 교과(군)별 소계, 학교 지정·학생 선택 소계, 교과 계 44');

  await page.click('#view-horizontal-tab');
  await page.locator('#view-horizontal').waitFor();
  assert.match(await page.locator('#view-horizontal tbody tr').nth(1).innerText(), /A그룹 택2\s+8/);
  assert.match(await page.locator('#view-horizontal .subtotal').nth(1).innerText(), /학생 선택 소계\s+8\s+4/);
  ok('3: 가로 편제표 — 학기 6칸에 학교 지정 과목과 선택 그룹(택 n·학점), 소계');

  await page.click('#view-student-tab');
  await page.locator('#view-student').waitFor();
  assert.equal(await page.locator('#view-student .sem-card').count(), 6);
  assert.match(await page.locator('#view-student .sem-card').nth(2).innerText(), /2-1 A그룹 · 택2 · 8학점[\s\S]*화학 4/);
  ok('4: 학생용 편제표 — 학기 카드 6개, 선택 그룹 택 n과 과목');

  const out = path.join(tmp, 'pdf');
  fs.mkdirSync(out);
  await queue([out]);
  await page.click('#view-pdf');
  await page.locator('#view-notice').waitFor();
  const pdf = path.join(out, '2025학년도_입학_편제표_학생용.pdf');
  assert.equal(fs.readFileSync(pdf).subarray(0, 4).toString(), '%PDF');
  assert.ok(fs.statSync(pdf).size > 5000);
  await page.screenshot({ path: path.join(tmp, 's25.png'), fullPage: true });
  ok('5: 지금 보는 편제표(학생용)를 고른 폴더에 PDF로 저장');

  console.log(`\nS25 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's25.png')}\nPDF: ${pdf}`);
} finally {
  await ctx.app.close();
}
