// S29 완료 조건 확인: npm run check:s29 — 공동교육과정 탭: 학생 더하기, 이동반 배정에서 빼기, 성적·세특 받음, 지우면 다시 배정 대상
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, prepare, go, ok } from './check-helpers.mjs';

const require = createRequire(import.meta.url);
const { makeEnrollXlsx, makePromoteXlsx } = require('./fixtures.js');
const ctx = await launch('s29');
const { page, tmp, queue } = ctx;
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
try {
  const enrollFile = path.join(tmp, '수강신청.xlsx');
  const promoteFile = path.join(tmp, '진급자료.xlsx');
  await makeEnrollXlsx(enrollFile);
  await makePromoteXlsx(promoteFile);
  const workFile = await prepare(ctx, 'assign', { enrollFile, promoteFile });
  // 학번 2101 학생이 신청한 과목 하나를 공동교육과정으로 듣는다고 넣는다
  let doc = read(workFile);
  const subjectId = doc.enrollment.find((e) => e.student_no === '2101').subject_id;
  const subject = doc.subject.find((s) => s.id === subjectId).name;
  assert.ok(doc.assignment.some((a) => a.student_no === '2101' && a.subject_id === subjectId && a.section_id != null));

  await go(page, '#/work/upload/joint');
  await page.locator('#joint-empty').waitFor();
  assert.ok((await page.locator('.gyo-title a').allInnerTexts()).includes('공동교육과정'));
  ok('1: 학생 자료 메뉴에 공동교육과정 탭, 처음에는 비어 있음');

  await page.fill('#j-no', '2199');
  await page.fill('#j-subject', subject);
  await page.click('#joint-add');
  await page.locator('#joint-errors').waitFor();
  assert.match(await page.locator('#joint-errors').innerText(), /수강신청 결과에 없어요/);
  assert.equal(await page.inputValue('#j-subject'), subject); // 넣은 값은 남김
  await page.fill('#j-no', '2101');
  await page.selectOption('#j-type', '온라인 공동교육과정');
  await page.selectOption('#j-category', '과학');
  await page.fill('#j-school', '○○고등학교');
  await page.fill('#j-when', '화 7~8교시');
  await page.fill('#j-credit', '4');
  await page.click('#joint-add');
  await page.locator('#joint-table').waitFor();
  assert.match(await page.locator('.joint-row').first().innerText(), new RegExp(`2101\\s+학생\\d+\\s+${subject}\\s+과학\\s+온라인 공동교육과정\\s+○○고등학교\\s+화 7~8교시\\s+4\\s+배정에서 뺌`));
  doc = read(workFile);
  assert.ok(!doc.assignment.some((a) => a.student_no === '2101' && a.subject_id === subjectId));
  ok(`2: 없는 학번은 막고, 2101 학생 "${subject}"(온라인)를 더하면 그 과목 이동반 배정이 빠짐`);

  // 다시 배정해도 빠지고, 미배정으로 세지 않음
  await go(page, '#/work/assign');
  await page.click('#assign-run');
  await page.locator('#assign-unassigned').waitFor();
  doc = read(workFile);
  assert.ok(!doc.assignment.some((a) => a.student_no === '2101' && a.subject_id === subjectId));
  ok('3: 다시 배정해도 그 과목은 이동반에 넣지 않음');

  await go(page, '#/work/upload/joint');
  await page.locator('.joint-received').first().check();
  await page.waitForFunction(() => document.getElementById('joint-count')?.innerText.includes('받음 1/1'));
  doc = read(workFile);
  assert.equal(doc.joint[0].received, true);
  // 시·도 이름은 학교 정보에서 넣고 공동교육과정 탭에 함께 보인다
  await page.click('#joint-region a');
  await page.locator('#school-form').waitFor();
  await page.fill('#s-region', '꿈 더하기 공동교육과정');
  await page.click('#school-save');
  await go(page, '#/work/upload/joint');
  await page.waitForFunction(() => document.getElementById('joint-region')?.innerText.includes('꿈 더하기 공동교육과정'));
  await page.screenshot({ path: path.join(tmp, 's29.png'), fullPage: true });
  ok('4: 성적·세특 받음 표시가 작업 파일에 남고, 시·도 이름은 학교 정보에서 넣으면 함께 보임');

  await queue([], [0]);
  await page.locator('.joint-remove').first().click();
  await page.locator('#joint-empty').waitFor();
  doc = read(workFile);
  assert.deepEqual(doc.assignment.find((a) => a.student_no === '2101' && a.subject_id === subjectId), { student_no: '2101', subject_id: subjectId, section_id: null, manual: false, recheck: true });
  ok('5: 지우기 전에 묻고, 지우면 그 과목은 미배정·다시 확인으로 돌아옴');

  // 학생별 이수학점: 편제표(학교 지정 국어 10 + 선택 과목은 모두 4학점, 심화 영어만 과학·나머지 수학)로 세고 국·수·영 상한 초과 표시
  await go(page, '#/work/credits');
  await page.locator('#credits-empty').waitFor();
  const c = require('../lib/curriculum.js');
  const cur = c.emptyCurriculum(2025);
  c.upsertSubject(cur, { area: '학교지정', category: '국어', type: '공통과목', name: '공통국어1', credit: 10, sems: [10, 0, 0, 0, 0, 0] });
  cur.groups.push({ name: '3-1 A그룹', sem: 4, min: 6, max: 6, credits: 24 }, { name: '3-2 B그룹', sem: 5, min: 6, max: 6, credits: 24 });
  doc = read(workFile);
  doc.subject.forEach((x) => c.upsertSubject(cur, { area: '학생선택', group: x.group.startsWith('1') ? '3-1 A그룹' : '3-2 B그룹', category: x.name === '심화 영어' ? '과학' : '수학', type: '일반선택', name: x.name, credit: 4, sems: [0, 0, 0, 0, 0, 0] }));
  cur.standards = { ...c.DEFAULT_STANDARDS, kme_max: 57 };
  c.writeCurriculum(path.join(path.dirname(workFile), '2025학년도_입학_편제표.gyojeom'), cur);
  const kmeSubjects = new Set(doc.subject.filter((x) => x.name !== '심화 영어').map((x) => x.id));
  const expectOver = doc.student.filter((st) => 10 + 4 * doc.enrollment.filter((e) => e.student_no === st.student_no && kmeSubjects.has(e.subject_id)).length > 57).length;
  assert.ok(expectOver > 0 && expectOver < doc.student.length);
  await go(page, '#/work');
  await go(page, '#/work/credits');
  await page.locator('#credits-table').waitFor();
  assert.equal(await page.locator('.credit-row').count(), doc.student.length);
  assert.match(await page.locator('#credits-summary').innerText(), new RegExp(`국·수·영 합 57학점 초과 ${expectOver}명`));
  await page.check('#credits-over-only');
  assert.equal(await page.locator('.credit-row:not([hidden])').count(), expectOver);
  await page.screenshot({ path: path.join(tmp, 's29-credits.png') });
  ok(`6: 학생별 이수학점 — ${doc.student.length}명, 국·수·영 합 상한 초과 ${expectOver}명, 초과만 보기`);

  console.log(`\nS29 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's29.png')}`);
} finally {
  await ctx.app.close();
}
