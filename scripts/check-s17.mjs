// S17 완료 조건 확인: npm run check:s17
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, prepare, go, ok } from './check-helpers.mjs';

const { makeEnrollXlsx } = createRequire(import.meta.url)('./fixtures.js');
const ctx = await launch('s17');
const { page, tmp } = ctx;
try {
  const enrollFile = path.join(tmp, '수강신청.xlsx');
  await makeEnrollXlsx(enrollFile);
  const workFile = await prepare(ctx, 'sections', { enrollFile });
  await go(page, '#/work/blocks');
  await page.locator('#pin-box').waitFor();
  await page.click('#pin-box summary');

  // 완료 조건: 역학과 에너지 1반(분반 1)을 A 시간에 손으로 놓고 자동 편성
  assert.match(await page.locator('label:has(#pin-1) span').innerText(), /역학과 에너지 1반/);
  await page.selectOption('#pin-1', '1');
  await page.locator('#pin-box[open] #pin-1.font-semibold').waitFor();
  ok('1: 역학과 에너지 1반을 A 시간에 손으로 놓음');

  await page.click('#blocks-run');
  await page.locator('#blocks-result h2').first().waitFor();
  const doc = JSON.parse(fs.readFileSync(workFile, 'utf8'));
  const s1 = doc.section.find((x) => x.id === 1);
  assert.equal(s1.block, 1);
  assert.equal(s1.pinned, true);
  assert.ok(doc.section.every((x) => x.block != null));
  assert.equal(await page.inputValue('#pin-1'), '1');
  ok(`2: 자동 편성 뒤에도 역학과 에너지 1반은 A, 나머지 분반 ${doc.section.length - 1}개도 모두 놓임`);

  await page.screenshot({ path: path.join(tmp, 's17.png'), fullPage: true });
  console.log(`\nS17 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's17.png')}`);
} finally {
  await ctx.app.close();
}
