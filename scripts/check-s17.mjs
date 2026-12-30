// S17 완료 조건 확인: npm run check:s17
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, prepare, go, ok } from './check-helpers.mjs';

const { makeEnrollXlsx } = createRequire(import.meta.url)('./fixtures.js');
const ctx = await launch('s17', { classes: [8, 8, 3] });
const { page, tmp } = ctx;
try {
  const enrollFile = path.join(tmp, '수강신청.xlsx');
  await makeEnrollXlsx(enrollFile);
  const workFile = await prepare(ctx, 'sections', { enrollFile });
  await go(page, '#/work/blocks');
  await page.locator('#pin-open').waitFor();
  await page.click('#pin-open');

  // 완료 조건: 역학과 에너지 1반(분반 1)을 A 시간에 손으로 놓고 자동 편성
  assert.match(await page.locator('tr:has(#pin-1) td').first().innerText(), /역학과 에너지 1반/);
  await page.selectOption('#pin-1', '1');
  await page.locator('#pin-1.font-semibold').waitFor();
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

  // 막힘의 원인 (피그마 160:8537): 모든 분반을 A타임에 두면 띠가 원인 분반을 짚고 그 분반 칸에 빨간 테두리
  for (const x of doc.section) x.block = 1;
  createRequire(import.meta.url)('../lib/work.js').writeDoc(workFile, doc);
  await go(page, '#/work');
  await go(page, '#/work/blocks');
  const why = await page.locator('#blocks-blocked').innerText();
  assert.match(why, /이 모두 A타임이라, (둘 다|모두) 고른 \d+명이 미배정 상태예요/);
  assert.ok(await page.locator('.blk-group:not([hidden]) .blk-cause').count() >= 2);
  ok('3: ' + why.trim());

  await page.screenshot({ path: path.join(tmp, 's17.png'), fullPage: true });
  console.log(`\nS17 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's17.png')}`);
} finally {
  await ctx.app.close();
}
