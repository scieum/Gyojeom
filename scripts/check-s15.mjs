// S15 완료 조건 확인: npm run check:s15
import assert from 'node:assert';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, prepare, go, ok } from './check-helpers.mjs';

const { makeEnrollXlsx } = createRequire(import.meta.url)('./fixtures.js');
const ctx = await launch('s15', { classes: [8, 8, 3] });
const { page, tmp } = ctx;
try {
  const enrollFile = path.join(tmp, '수강신청.xlsx');
  await makeEnrollXlsx(enrollFile);

  await prepare(ctx, 'blocks', { enrollFile });
  await go(page, '#/work/headcount');
  await page.locator('#headcount-kind').waitFor();
  assert.match(await page.locator('#headcount-kind').innerText(), /예상 인원/);
  ok('1: 배정 전에는 예상 인원표');

  await go(page, '#/work/assign');
  await page.click('#assign-run');
  await page.locator('#assign-unassigned').waitFor();
  await go(page, '#/work/headcount');
  await page.locator('#headcount-kind').waitFor();
  assert.match(await page.locator('#headcount-kind').innerText(), /실제 인원/);

  // 완료 조건: 선택 묶음마다 시간 묶음 × 과목 표, 모든 칸의 합 = 그 묶음 신청 수
  const tables = await page.locator('table[id^="headcount-"]').count();
  assert.equal(tables, 2);
  for (let i = 0; i < tables; i++) {
    const title = await page.locator('#headcount-scroll h2').nth(i).textContent(); // 숨긴 탭 제목도 읽게 textContent
    const asked = Number(title.match(/신청 (\d+)/)[1]);
    const total = Number(await page.locator(`#headcount-${i} [data-total]`).innerText());
    assert.equal(total, asked, title);
    ok(`2-${i + 1}: ${title.split(' 신청')[0]} 칸 합 ${total} = 신청 ${asked}건`);
  }
  await page.screenshot({ path: path.join(tmp, 's15.png'), fullPage: true });
  console.log(`\nS15 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's15.png')}`);
} finally {
  await ctx.app.close();
}
