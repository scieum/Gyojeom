// S28 완료 조건 확인: npm run check:s28 — 수강신청 결과 화면에서 편제표와 맞춰 보기
import assert from 'node:assert';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, prepare, go, ok } from './check-helpers.mjs';

const require = createRequire(import.meta.url);
const { makeEnrollXlsx, GROUPS } = require('./fixtures.js');
const c = require('../lib/curriculum.js');
const ctx = await launch('s28');
const { page, tmp } = ctx;
const box = () => page.locator('#enroll-curriculum');
try {
  const enrollFile = path.join(tmp, '수강신청.xlsx');
  await makeEnrollXlsx(enrollFile);
  const workFile = await prepare(ctx, 'enroll', { enrollFile }); // 2027학년도 3학년 → 2025학년도 입학 편제표의 3-1·3-2
  assert.equal(await box().count(), 0);
  ok('1: 편제표가 없으면 맞춰 보기를 보이지 않음');

  // 편제표: 1학기 과목 중 '확률과 통계'는 빼고, '기하'(신청 파일은 2학기)는 3-1에, 신청 파일에 없는 '인공지능 수학'은 3-2에
  const cur = c.emptyCurriculum(2025);
  cur.groups.push({ name: '3-1 A그룹', sem: 4, min: 6, max: 6, credits: 24 }, { name: '3-2 B그룹', sem: 5, min: 6, max: 6, credits: 24 });
  const sel = (name, group) => c.upsertSubject(cur, { area: '학생선택', group, category: '과학', type: '일반선택', name, credit: 4, sems: [0, 0, 0, 0, 0, 0] });
  GROUPS[0].subjects.filter((n) => n !== '확률과 통계').forEach((n) => sel(n, '3-1 A그룹'));
  sel('기하', '3-1 A그룹');
  GROUPS[1].subjects.filter((n) => n !== '기하').forEach((n) => sel(n, '3-2 B그룹'));
  sel('인공지능 수학', '3-2 B그룹');
  c.writeCurriculum(path.join(path.dirname(workFile), '2025학년도_입학_편제표.gyojeom'), cur);

  await go(page, '#/work');
  await go(page, '#/work/upload/enroll');
  await box().waitFor();
  const t = await box().innerText();
  assert.match(t, /2025학년도 입학 편제표\(3-1·3-2\)와 맞춰 보기: 확인할 과목 3개/);
  assert.match(t, /편제표에 없는 과목 1개\s+확률과 통계/);
  assert.match(t, /기하 — 신청 3-2, 편제표 3-1/);
  assert.match(t, /인공지능 수학 \(3-2 B그룹\)/);
  ok('2: 편제표에 없는 과목·학기가 다른 과목·신청 파일에 없는 선택 과목을 알림');

  // 편제표를 신청 파일에 맞게 고치면 '모두 맞아요'
  sel('확률과 통계', '3-1 A그룹');
  cur.subjects.find((s) => s.name === '기하').group = '3-2 B그룹';
  cur.subjects = cur.subjects.filter((s) => s.name !== '인공지능 수학');
  c.writeCurriculum(path.join(path.dirname(workFile), '2025학년도_입학_편제표.gyojeom'), cur);
  await go(page, '#/work');
  await go(page, '#/work/upload/enroll');
  await page.waitForFunction(() => document.getElementById('enroll-curriculum')?.innerText.includes('모두 맞아요'));
  await page.screenshot({ path: path.join(tmp, 's28.png'), fullPage: true });
  ok('3: 맞게 고치면 "과목이 모두 맞아요"');

  console.log(`\nS28 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's28.png')}`);
} finally {
  await ctx.app.close();
}
