import assert from 'node:assert/strict';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { launch, newWork, go } from './check-helpers.mjs';
import c from '../lib/curriculum.js';
import w from '../lib/work.js';

const ctx = await launch('s55', { classes: [8, 8, 1] });
const { page, tmp, queue } = ctx;
page.setDefaultTimeout(9000);
try {
  const work = await newWork(ctx);
  const file = path.join(path.dirname(work), '2025학년도_입학_편제표.gyojeom');
  const cur = c.emptyCurriculum(2025);
  cur.groups = [{ name: '탐구 선택', sem: 4, min: 3, max: 3, credits: 12 }];
  const names = ['미적분Ⅱ', '물리학', '화학', '생명과학', '경제'];
  cur.subjects = [5, 4, 4, 4, 3].map((credit, i) => ({ id: i + 1, name: names[i], area: '학생선택', category: '과학',
    type: '일반선택', note: '', group: '탐구 선택', credit, sems: [0, 0, 0, 0, credit, 0] }));
  c.writeCurriculum(file, cur);
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('신청');
  sheet.addRow(['', '', '1학기 [택3]']);
  sheet.addRow(['학번', '이름', ...names]);
  sheet.addRow(['2101', '예시1', 1, 1, 0, 0, 1]);
  sheet.addRow(['2102', '예시2', 1, 0, 1, 0, 1]);
  const xlsx = path.join(tmp, '신청.xlsx');
  await wb.xlsx.writeFile(xlsx);
  await go(page, '#/work/upload/enroll');
  await queue([xlsx]);
  await page.click('#enroll-pick');
  await page.locator('#enroll-summary').waitFor();
  await go(page, '#/curriculum/plans');
  const first = page.locator('.plan-card').first();
  await first.waitFor();
  assert.match(await first.innerText(), /C · 3[\s\S]*미배정 학생\s*0명[\s\S]*공강\s*0교시/);
  for (const n of [32, 33, 34, 35]) {
    await page.selectOption('#plan-week', String(n));
    await page.getByText(`선택 수업에 ${n - 3}교시 사용 가능`).waitFor();
  }
  await page.selectOption('#plan-week', 'other');
  await page.fill('#plan-custom', '31.5');
  await page.getByText(/1 이상의 정수/).waitFor();
  await page.fill('#plan-custom', '31');
  await page.getByText('선택 수업에 28교시 사용 가능').waitFor();
  await page.screenshot({ path: path.join(tmp, 's55.png') });
  await page.click('[data-plan="A"]');
  await page.locator('.plan-widths').waitFor();
  assert.equal(await page.inputValue('#blocks-0'), '3');
  assert.match(await page.innerText('.plan-widths'), /A 5교시 · B 4교시 · C 3교시/);
  for (let i = 1; i <= 5; i++) await page.fill('#sec-' + i, i === 4 ? '0' : '1');
  await page.click('#sections-save');
  await page.locator('#sections-saved').waitFor();
  await go(page, '#/work/blocks');
  await page.click('#blocks-run');
  await page.getByText(/C타임 · 3학점/).first().waitFor();
  const saved = w.readDoc(work);
  assert.deepEqual(saved.block_group[0].layout.map((x) => x.width), [5, 4, 3]);
  assert.equal(saved.section.find((x) => x.subject_id === 1).block, 1);
  await go(page, '#/curriculum/plans');
  await queue([], [1]);
  await page.click('[data-plan="B"]');
  await page.locator('[data-plan="B"]:enabled').waitFor();
  assert.deepEqual(w.readDoc(work), saved);
  await queue([], [0]);
  await page.click('[data-plan="B"]');
  await page.locator('.plan-widths').waitFor();
  assert.ok(w.readDoc(work).section.every((x) => x.block == null));
  console.log('S55 통과', path.join(tmp, 's55.png'));
} finally {
  await ctx.app.close();
}
