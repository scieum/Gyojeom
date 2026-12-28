// S12 완료 조건 확인: npm run check:s12
import assert from 'node:assert';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, newWork, ok } from './check-helpers.mjs';

const { makeEnrollXlsx, makePromoteXlsx } = createRequire(import.meta.url)('./fixtures.js');
const ctx = await launch('s12');
const { page, tmp, queue } = ctx;
const go = (hash) => page.goto(page.url().replace(/#.*$/, hash));
try {
  const enrollFile = path.join(tmp, '수강신청.xlsx');
  await makeEnrollXlsx(enrollFile);
  const promoteFile = path.join(tmp, '진급자료.xlsx');
  await makePromoteXlsx(promoteFile);

  await newWork(ctx);

  // 수강신청 결과 없이 진급자료부터 올린다
  await go('#/work/upload/promote');
  await page.locator('#promote-empty').waitFor();
  assert.equal(await page.locator('#promote-pick').isDisabled(), false);
  await queue([promoteFile]);
  await page.click('#promote-pick');
  await page.locator('#promote-waiting').waitFor();
  assert.equal(await page.locator('#promote-waiting').innerText(), '진급자료 201명을 읽었어요.');
  ok('1: 수강신청 전에 진급자료를 올리면 "진급자료 201명을 읽었어요"');

  // 그다음 수강신청 결과를 올리면 저절로 짝지어진다
  await go('#/work/upload/enroll');
  await queue([enrollFile]);
  await page.click('#enroll-pick');
  await page.locator('#enroll-summary').waitFor();
  await go('#/work/upload/promote');
  await page.locator('#promote-summary').waitFor();
  assert.equal(await page.locator('#promote-summary').innerText(), '짝 안 맞음 0명');
  await page.screenshot({ path: path.join(tmp, 's12.png') });
  ok('2: 수강신청 결과를 올린 뒤 "짝 안 맞음 0명"');

  console.log(`\nS12 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's12.png')}`);
} finally {
  await ctx.app.close();
}
