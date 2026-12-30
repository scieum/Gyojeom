// S13 완료 조건 확인: npm run check:s13
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, prepare, go, ok } from './check-helpers.mjs';

const { makeEnrollXlsx } = createRequire(import.meta.url)('./fixtures.js');
const ctx = await launch('s13', { classes: [8, 8, 3] });
const { page, tmp, queue } = ctx;
try {
  const enrollFile = path.join(tmp, '수강신청.xlsx');
  await makeEnrollXlsx(enrollFile);
  // 김민준(20101)의 1학기 첫 짝 신청만 바꾼 파일
  const changed = path.join(tmp, '수강신청-고침.xlsx');
  await makeEnrollXlsx(changed, {
    edit: (p) => {
      const set = p.get('20101');
      const [from, to] = set.has('0:0') ? ['0:0', '0:1'] : ['0:1', '0:0'];
      set.delete(from);
      set.add(to);
    },
  });

  const workFile = await prepare(ctx, 'assign', { enrollFile, blocks: ['6', '6'] });
  const before = JSON.parse(fs.readFileSync(workFile, 'utf8'));
  const sectionsBefore = before.section.map((x) => `${x.id}:${x.block}`).join();
  await go(page, '#/work/unassigned');
  await page.locator('#unassigned-none').waitFor();
  ok('1: 배정까지 끝냄, "미배정 0명"');

  // 완료 조건: 한 학생의 과목을 바꾼 파일을 다시 올린다
  await go(page, '#/work/upload/enroll');
  await queue([changed]);
  await page.click('#enroll-pick');
  await page.click('#reupload-ok'); // D4: 앱 안 확인 창 → '다시 올리기'
  // 요약은 이미 떠 있으므로, 작업 파일에 새 파일 이름이 저장될 때까지 기다린다
  let after;
  for (let i = 0; i < 100; i++) {
    after = JSON.parse(fs.readFileSync(workFile, 'utf8'));
    if (after.work.enroll_file === '수강신청-고침.xlsx') break;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.equal(after.work.enroll_file, '수강신청-고침.xlsx');
  assert.equal(after.section.map((x) => `${x.id}:${x.block}`).join(), sectionsBefore);
  ok('2: 분반 수와 시간 묶음 배치가 그대로');

  await go(page, '#/work/unassigned');
  await page.locator('#unassigned-table').waitFor();
  const rows = await page.locator('#unassigned-table .as-un').allInnerTexts();
  assert.equal(rows.length, 1);
  assert.match(rows[0], /김민준\s+20101\s+[\s\S]+다시 확인 필요/);
  await page.screenshot({ path: path.join(tmp, 's13.png'), fullPage: true });
  ok(`3: 그 학생만 "다시 확인 필요"로 미배정 목록에 — ${rows[0].replace(/\t/g, ' ')}`);

  console.log(`\nS13 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's13.png')}`);
} finally {
  await ctx.app.close();
}
