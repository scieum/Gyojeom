// S9 완료 조건 확인: npm run check:s9
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, prepare, go, ok } from './check-helpers.mjs';

const { makeEnrollXlsx, makePromoteXlsx } = createRequire(import.meta.url)('./fixtures.js');
const p2 = (n) => String(n).padStart(2, '0');
const now = new Date();
const today = `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}`;

// 1) 완료 조건: 미배정 1명이 남아 있으면 확정 버튼이 꺼져 있고 "미배정 1명"이 보인다
{
  const ctx = await launch('s9a', { classes: [8, 8, 3] });
  try {
    const enrollFile = path.join(ctx.tmp, '수강신청-미배정.xlsx');
    const promoteFile = path.join(ctx.tmp, '진급자료.xlsx');
    await makeEnrollXlsx(enrollFile, { edit: (p) => { p.get('20101').add('0:0'); p.get('20101').add('0:1'); } });
    await makePromoteXlsx(promoteFile);
    await prepare(ctx, 'assign', { enrollFile, promoteFile, blocks: ['6', '6'] });
    await go(ctx.page, '#/work/confirm');
    await ctx.page.locator('#confirm-blockers').waitFor();
    assert.match(await ctx.page.locator('#confirm-blockers').innerText(), /^미배정 1명\n/);
    assert.equal(await ctx.page.locator('#confirm-run').isDisabled(), true);
    ok('1: 미배정 1명이면 확정 버튼 꺼짐, "미배정 1명" 표시');
  } finally {
    await ctx.app.close();
  }
}

// 2) 진급자료를 안 올렸으면 그것도 이유로 보인다
const ctx = await launch('s9', { classes: [8, 8, 3] });
const { page, tmp } = ctx;
try {
  const enrollFile = path.join(tmp, '수강신청.xlsx');
  const promoteFile = path.join(tmp, '진급자료.xlsx');
  await makeEnrollXlsx(enrollFile);
  await makePromoteXlsx(promoteFile);
  const workFile = await prepare(ctx, 'assign', { enrollFile });
  await go(page, '#/work/confirm');
  await page.locator('#confirm-blockers').waitFor();
  assert.match(await page.locator('#confirm-blockers').innerText(), /진급반 결과를 아직 안 올렸어요/);
  ok('2: 진급자료를 안 올렸으면 확정 못 함');

  // 3) 완료 조건: 0명일 때 누르면 "확정됨 날짜"
  await go(page, '#/work/upload/promote');
  await ctx.queue([promoteFile]);
  await page.click('#promote-pick');
  await page.locator('#promote-summary').waitFor();
  await go(page, '#/work/confirm');
  await page.locator('#confirm-ready').waitFor();
  await page.click('#confirm-run');
  await page.locator('#confirm-done').waitFor();
  assert.equal(await page.locator('#confirm-done').innerText(), '확정했어요');
  assert.equal(JSON.parse(fs.readFileSync(workFile, 'utf8')).work.confirmed_at, today);
  await page.screenshot({ path: path.join(tmp, 's9.png'), fullPage: true });
  ok(`3: 확정하면 "확정했어요"`);

  // 4) 완료 조건: 확정 뒤에는 학생 옮기기가 막힌다
  const before = fs.readFileSync(workFile, 'utf8');
  await go(page, '#/work/assign');
  await page.fill('#move-no', '20101');
  await page.click('#move-form button');
  const row = page.locator('#move-table tr[data-subject]').first();
  await row.locator('button').click();
  await page.locator('#move-msg').waitFor();
  assert.match(await page.locator('#move-msg').innerText(), /확정된 작업이라 바꿀 수 없어요/);
  assert.equal(fs.readFileSync(workFile, 'utf8'), before);
  ok('4: 확정 뒤 학생 옮기기는 막히고 파일도 그대로');

  // 5) 확정 풀기
  await go(page, '#/work/confirm');
  await page.click('#confirm-undo');
  await page.locator('#confirm-run').waitFor();
  assert.equal(JSON.parse(fs.readFileSync(workFile, 'utf8')).work.confirmed_at, null);
  ok('5: 확정 풀기를 누르면 다시 바꿀 수 있음');

  console.log(`\nS9 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's9.png')}`);
} finally {
  await ctx.app.close();
}
