// S8 완료 조건 확인: npm run check:s8
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, prepare, ok } from './check-helpers.mjs';

const require = createRequire(import.meta.url);
const { makeEnrollXlsx, makePromoteXlsx } = require('./fixtures.js');
const schedule = require('../lib/schedule.js');

// 작업 파일을 보고, 옮길 수 있는 경우와 시간이 겹치는 경우를 하나씩 찾는다
function findCase(doc, want) {
  for (const a of doc.assignment) {
    for (const o of schedule.studentPlan(doc, a.student_no).find((r) => r.subject_id === a.subject_id).options) {
      const why = schedule.moveStudent(structuredClone(doc), a.student_no, a.subject_id, o.id);
      if (why === want) return { no: a.student_no, subject: a.subject_id, from: a.section_id, to: o.id };
    }
  }
  throw new Error(`경우를 못 찾음: ${want}`);
}

const ctx = await launch('s8', { classes: [8, 8, 3] });
const { page, tmp } = ctx;
const load = async (id) => Number(await page.locator(`#assign-table tr`).nth(id).getAttribute('data-load'));
try {
  const enrollFile = path.join(tmp, '수강신청.xlsx');
  await makeEnrollXlsx(enrollFile);
  const promoteFile=path.join(tmp,'진급.xlsx');
  await makePromoteXlsx(promoteFile);
  const workFile = await prepare(ctx, 'assign', { enrollFile,promoteFile });
  const doc = JSON.parse(fs.readFileSync(workFile, 'utf8'));
  const idx = (sectionId) => doc.section.findIndex((x) => x.id === sectionId); // 표의 줄 순서 = section 순서

  // 1) 완료 조건: 옮기면 원래 분반은 1명 줄고 새 분반은 1명 는다
  const good = findCase(doc, null);
  const before = [await load(idx(good.from)), await load(idx(good.to))];
  const next=doc.student.find(s=>s.student_no===good.no).new_student_no;
  assert.ok(next);
  await page.fill('#move-no',next);
  await page.click('#move-form button');
  const row = page.locator(`#move-table tr[data-subject="${good.subject}"]`);
  await row.waitFor();
  const text=await page.innerText('#move-box');
  assert.ok(text.includes(good.no)&&text.includes(next));
  await row.locator('select').selectOption(String(good.to));
  await row.locator('button').click();
  await page.locator('#move-msg').waitFor();
  assert.equal(await page.locator('#move-msg').innerText(), '옮겼어요.');
  const after = [await load(idx(good.from)), await load(idx(good.to))];
  assert.deepEqual(after, [before[0] - 1, before[1] + 1]);
  assert.match(await page.locator(`#move-table tr[data-subject="${good.subject}"]`).innerText(), /손으로 옮김/);
  await page.screenshot({ path: path.join(tmp, 's8.png'), fullPage: true });
  ok(`1: ${good.no} 학생을 옮기니 인원 ${before.join('→')} 에서 ${after.join('→')}`);

  // 2) 완료 조건: 시간이 겹치는 분반을 고르면 "옮길 수 없음: 시간 겹침"
  const bad = findCase(JSON.parse(fs.readFileSync(workFile, 'utf8')), '옮길 수 없음: 시간 겹침');
  await page.fill('#move-no', bad.no);
  await page.click('#move-form button');
  const row2 = page.locator(`#move-table tr[data-subject="${bad.subject}"]`);
  await row2.locator('select').selectOption(String(bad.to));
  await row2.locator('button').click();
  await page.locator('#move-msg').waitFor();
  assert.equal(await page.locator('#move-msg').innerText(), '옮길 수 없음: 시간 겹침');
  const saved = JSON.parse(fs.readFileSync(workFile, 'utf8')).assignment.find((a) => a.student_no === bad.no && a.subject_id === bad.subject);
  assert.equal(saved.section_id, bad.from);
  ok('2: 시간이 겹치는 분반은 "옮길 수 없음: 시간 겹침", 그대로 둠');

  // 3) 없는 학번
  await page.fill('#move-no', '9999');
  await page.click('#move-form button');
  await page.locator('#move-msg').waitFor();
  assert.match(await page.locator('#move-msg').innerText(), /배정된 학생이 없어요/);
  ok('3: 없는 학번은 알려 줌');

  console.log(`\nS8 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's8.png')}`);
} finally {
  await ctx.app.close();
}
