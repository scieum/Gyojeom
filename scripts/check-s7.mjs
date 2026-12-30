// S7 완료 조건 확인: npm run check:s7
import assert from 'node:assert';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, prepare, go, ok } from './check-helpers.mjs';

const { makeEnrollXlsx } = createRequire(import.meta.url)('./fixtures.js');

// 1) 미배정이 없는 경우
{
  const ctx = await launch('s7a', { classes: [8, 8, 3] });
  try {
    const enrollFile = path.join(ctx.tmp, '수강신청.xlsx');
    await makeEnrollXlsx(enrollFile);
    await prepare(ctx, 'assign', { enrollFile });
    await go(ctx.page, '#/work/unassigned');
    await ctx.page.locator('#unassigned-none').waitFor();
    // 가운데 빈 화면 (피그마 509:22679): 제목 · 설명 · 확정하기 · 인원표 보기
    assert.equal(await ctx.page.locator('#unassigned-none h2').innerText(), '모든 학생을 배정했어요');
    assert.deepEqual(await ctx.page.locator('#unassigned-none a').evaluateAll((a) => a.map((x) => x.getAttribute('href'))), ['#/work/confirm', '#/work/headcount']);
    await ctx.page.waitForTimeout(800); // 화면이 바뀌는 효과가 끝난 뒤 찍는다
    await ctx.page.screenshot({ path: path.join(ctx.tmp, 's7-none.png') });
    ok('1: 미배정이 없으면 가운데에 "모든 학생을 배정했어요"');
  } finally {
    await ctx.app.close();
  }
}

// 2) 완료 조건: 미배정이 생기는 시험 파일 → 학생 이름과 막힌 과목 조합
const ctx = await launch('s7', { classes: [8, 8, 3] });
const { page, tmp } = ctx;
try {
  const enrollFile = path.join(tmp, '수강신청-미배정.xlsx');
  // 김민준(20101)이 1학기에 역학과 에너지·물질과 에너지를 모두 골라 7과목 → 시간 묶음 6개에 다 못 넣음
  await makeEnrollXlsx(enrollFile, { edit: (p) => { p.get('20101').add('0:0'); p.get('20101').add('0:1'); } });
  await prepare(ctx, 'assign', { enrollFile, blocks: ['6', '6'] });
  await go(page, '#/work/unassigned');
  await page.locator('#unassigned-table').waitFor();
  const text = await page.locator('#unassigned-table').innerText();
  assert.match(text, /김민준\s+20101/);
  assert.match(text, /시간 겹침\s+.+ 분반이 모두 .+ 수업과 시간이 겹쳐요/);
  await page.screenshot({ path: path.join(tmp, 's7.png'), fullPage: true });
  await page.click('#unassigned-table [data-student="20101"]');
  await page.waitForSelector('#move-go'); // 배정 화면에서 그 학생을 고른 채 옮길 분반을 보여 준다
  assert.match(await page.locator('#move-side').innerText(), /^김민준\s+20101 · /);
  assert.ok(!page.url().includes('20101'));
  ok(`2: 미배정 학생과 막힌 조합 표시 — ${text.split('\n')[0].replace(/\t/g, ' ')}`);
  console.log(`\nS7 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's7.png')}`);
} finally {
  await ctx.app.close();
}
