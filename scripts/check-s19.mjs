// S19 완료 조건 확인: npm run check:s19 — 화면 안쪽이 2차 시안 모양인지 실제 화면의 계산된 모양으로 본다
import assert from 'node:assert';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, prepare, go, ok } from './check-helpers.mjs';

const { makeEnrollXlsx } = createRequire(import.meta.url)('./fixtures.js');
const ctx = await launch('s19');
const { page, tmp } = ctx;
const style = (sel, props) => page.locator(sel).first().evaluate((el, ps) => {
  const s = getComputedStyle(el);
  return Object.fromEntries(ps.map((p) => [p, s[p]]));
}, props);
try {
  const enrollFile = path.join(tmp, '수강신청.xlsx');
  await makeEnrollXlsx(enrollFile);
  await prepare(ctx, 'enroll', { enrollFile });
  await go(page, '#/work/sections');
  await page.locator('#sections-form').waitFor();

  assert.equal((await style('body', ['backgroundColor'])).backgroundColor, 'rgb(243, 243, 243)');
  const app = await style('#app', ['backgroundColor', 'borderTopWidth', 'borderTopColor', 'borderTopLeftRadius']);
  assert.deepEqual(app, { backgroundColor: 'rgb(255, 255, 255)', borderTopWidth: '1px', borderTopColor: 'rgb(224, 224, 224)', borderTopLeftRadius: '12px' });
  ok('1: 옅은 회색 바탕 위 흰 작업 판(1px 선, 모서리 12)');

  assert.equal((await style('#app h1', ['fontSize'])).fontSize, '18px');
  assert.equal(await page.locator('.gyo-title a').count(), 3); // 분반 수 · 시간 묶음 · 인원표 탭이 제목 줄에
  ok('2: 제목 18px, 제목 줄에 화면 안 탭');

  const b = await style('#sections-save', ['backgroundColor', 'borderTopLeftRadius', 'height']);
  assert.deepEqual(b, { backgroundColor: 'rgb(76, 110, 245)', borderTopLeftRadius: '8px', height: '32px' });
  // 분반 수 칸은 피그마대로 − 숫자 + (글자만)라 정원 칸으로 본다
  const input = await style('#max-1', ['backgroundColor', 'borderTopWidth', 'borderTopLeftRadius']);
  assert.deepEqual(input, { backgroundColor: 'rgb(240, 240, 240)', borderTopWidth: '0px', borderTopLeftRadius: '8px' });
  ok('3: 주요 버튼 인디고·모서리 8·높이 32, 입력칸 회색 채움·테두리 없음');

  await page.screenshot({ path: path.join(tmp, 's19.png'), fullPage: false });
  console.log(`\nS19 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's19.png')}`);
} finally {
  await ctx.app.close();
}
