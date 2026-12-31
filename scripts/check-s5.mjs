// S5 완료 조건 확인: npm run check:s5
// 시간 묶음이 메인 (2026-12-31, 피그마 622:24784·622:24785): 횟수 지정·분반별 추가 허용·이동반 작업표가 시간 묶음 화면에 있고,
// 시간 묶음의 자동 편성은 모의안에만 저장한다. 실제 편성은 진급 적용 → 모의안 검토에서 바뀐다
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, newWork, go, ok } from './check-helpers.mjs';

const { makeEnrollXlsx } = createRequire(import.meta.url)('./fixtures.js');
// 한 학기에 24분반을 7타임에 나누는 가상 학교
const ctx = await launch('s5', { classes: [8, 8, 3] });
const { page, tmp, queue } = ctx;
try {
  const enrollFile = path.join(tmp, '수강신청.xlsx');
  await makeEnrollXlsx(enrollFile);
  const workFile = await newWork(ctx);
  await page.click('#go-enroll');
  await queue([enrollFile]);
  await page.click('#enroll-pick');
  await page.locator('#enroll-summary').waitFor();
  await go(page, '#/work/sections');
  await page.locator('#sections-form').waitFor();
  await page.fill('#blocks-0', '7');
  for (let id = 1; id <= 24; id++) await page.fill(`#sec-${id}`, '2');
  await page.click('#sections-save');
  await page.locator('#sections-saved').waitFor();
  await go(page, '#/work/blocks');
  await page.locator('#flow-run').waitFor();
  assert.deepEqual(await page.locator('.gyo-title a').allInnerTexts(), ['편성 조건', '시간 묶음', '시수표', '확정']);
  assert.equal(await page.inputValue('#flow-count'), '30');
  assert.equal(await page.locator('#moving-grid').count(), 1, '제목 줄에 이동반 작업표 (새 창)');
  await page.fill('#flow-extra', '2');
  await page.click('[data-allow]');
  await page.locator('.flow output', { hasText: '분반별 추가 허용을 2명으로 저장했어요' }).waitFor();
  const saved = JSON.parse(fs.readFileSync(workFile, 'utf8'));
  const first = saved.block_group[0].group;
  assert.equal(saved.work.section_allowance[first], 2);
  const firstIds = saved.subject.filter((x) => x.group === first).map((x) => x.id);
  assert.ok(saved.section.filter((x) => firstIds.includes(x.subject_id)).every((x) => x.max_size >= 2 && Object.hasOwn(x, "base_size")));
  assert.equal(await page.inputValue('#flow-extra'), '2');
  ok('1: 시간 묶음에 횟수 지정(30회)·이동반 작업표가 있고, 분반별 추가 허용 2명을 저장하면 그 묶음 분반 정원에 2명씩 더해짐');

  await page.fill('#flow-count', '5');
  await page.click('#flow-run');
  await page.locator('[data-save]').first().waitFor({ timeout: 120000 });
  await page.click('[data-save="0"]');
  await page.locator('.flow output', { hasText: '모의안을 저장했어요' }).waitFor();
  const after = JSON.parse(fs.readFileSync(workFile, 'utf8'));
  assert.ok(after.flowDraft?.data.section.every((x) => x.block >= 1), '모의안의 분반은 모두 시간 묶음에 놓인다');
  assert.ok(after.section.every((x) => x.block == null), '실제 편성은 그대로');
  assert.equal(after.assignment.length, 0);
  ok(`2: 자동 편성 결과는 모의안에만 저장 (분반 ${after.flowDraft.data.section.length}개), 실제 편성은 그대로`);

  await page.click('[data-view="1"]');
  const cell = page.locator('.flow-grid tbody td button').first();
  assert.match(await cell.innerText(), /^[A-Z]$/);
  assert.match(await cell.getAttribute('title'), /^[A-Z]타임 \d+반$/);
  assert.deepEqual(await page.locator('.flow-grid thead .flow-count th').allInnerTexts(), ['신청', '배정']);
  await page.screenshot({ path: path.join(tmp, 's5.png') });
  ok('3: 학생별 배정은 듣는 타임 글자(A·B·C)와 신청·배정 줄로 보임');

  console.log(`\nS5 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's5.png')}`);
} finally {
  await ctx.app.close();
}
