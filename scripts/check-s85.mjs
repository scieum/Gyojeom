// S85·S86 (피그마 594:24104): 다른 프로그램에서 편성을 마친 학생과목선택내역을 올려 그 타임대로 가져오고,
// 모의 작업표 '학생별 배정'에서 학생별 과목 타임표를 엑셀로 저장한 뒤 다시 읽어 같은 타임인지 본다
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { launch, prepare, go } from './check-helpers.mjs';
import annualEnroll from '../lib/annual-enroll.js';

const ctx = await launch('s85');
const { page, tmp, app } = ctx;
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.setDefaultTimeout(10000);
const shot = (name) => page.screenshot({ path: path.join(tmp, name + '.png') });
try {
  // 학생 24명이 4과목 중 2개, 타임 A~C. 문학은 모두 A타임, 나머지는 B·C타임 (학생마다 두 과목 타임이 다르다)
  const names = ['문학', '물리학', '화학', '경제'];
  const at = (i, s) => s === 1 ? 'A' : i % 4 === 0 || i % 4 === 3 ? ((i >> 2) % 2 ? 'C' : 'B') : s === (i % 4 === 1 ? 2 : 3) ? 'B' : 'C';
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('선택');
  ws.addRow(['학생과목선택내역 (3학년 1학기)']);
  ws.addRow(['', '학반', '번호', '성명', ...names, '배정', '신청']);
  const want = new Map();
  for (let i = 0; i < 24; i++) {
    const picks = [1 + (i % 4), 1 + ((i + 1) % 4)], no = '3' + String(1 + (i % 3)).padStart(2, '0') + String(1 + Math.floor(i / 3)).padStart(2, '0');
    ws.addRow(['', '3-' + (1 + (i % 3)), 1 + Math.floor(i / 3), '학생' + i, ...names.map((_, k) => picks.includes(k + 1) ? at(i, k + 1) : ''), 2, 2]);
    for (const s of picks) want.set(no + names[s - 1], at(i, s));
  }
  const enrollFile = path.join(tmp, '편성 결과.xlsx');
  await wb.xlsx.writeFile(enrollFile);
  const file = await prepare(ctx, 'sections', { enrollFile, blocks: ['3'], sections: '2' });

  await go(page, '#/work/blocks');
  const band = page.locator('.flow-import');
  await band.waitFor();
  assert.match(await band.innerText(), /타임\(A~C\)/);
  await shot('s86-before');
  await page.click('[data-import]');
  await page.locator('.flow-import.done').waitFor();
  assert.match(await page.locator('.flow-import.done').innerText(), /분반 \d+개, 학생 24명 모두 고정/);
  assert.match(await page.locator('.flow-import.done').innerText(), /문학은 한 타임에 학생이 몰려/);
  const draft = JSON.parse(fs.readFileSync(file, 'utf8')).flowDraft.data;
  assert.equal(draft.assignment.length, 48);
  assert.ok(draft.assignment.every((a) => a.manual && a.section_id != null), '모든 학생 고정');
  await shot('s86-after');

  // S85 학생별 배정 → 엑셀로 저장 → 다시 읽으면 올린 타임과 같다
  await page.click('[data-view="1"]');
  await page.locator('.flow-hint').waitFor();
  const out = path.join(tmp, '타임표.xlsx');
  await app.evaluate(({ dialog }, p) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: p }); }, out);
  await page.click('[data-sheet]');
  await page.locator('.flow output', { hasText: '저장했어요' }).waitFor();
  await shot('s85-saved');
  const back = new ExcelJS.Workbook();
  await back.xlsx.readFile(out);
  const parsed = annualEnroll.parseSheet(back.worksheets[0]);
  const subject = new Map(parsed.subjects.map((s) => [s.id, s.name]));
  assert.equal(parsed.enrollments.length, 48);
  for (const e of parsed.enrollments) assert.equal(e.sourceBlock, want.get(e.student_no + subject.get(e.subject_id)), e.student_no + subject.get(e.subject_id));

  // 실행 취소하면 가져오기 전으로 돌아가 띠가 다시 보인다
  await page.click('[data-history="undo"]');
  await page.locator('.flow-import:not(.done)').waitFor();
  assert.deepEqual(errors, []);
  console.log('S85·S86 통과', tmp);
} finally {
  await ctx.app.close();
}
