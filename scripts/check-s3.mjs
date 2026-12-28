// S3 완료 조건 확인: npm run check:s3
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, newWork, ok } from './check-helpers.mjs';

const { makeEnrollXlsx, makePromoteXlsx } = createRequire(import.meta.url)('./fixtures.js');
const ctx = await launch('s3');
const { page, tmp, queue } = ctx;
try {
  const enrollFile = path.join(tmp, '수강신청.xlsx');
  await makeEnrollXlsx(enrollFile);
  const full = path.join(tmp, '진급자료.xlsx');
  await makePromoteXlsx(full);
  const missing = path.join(tmp, '진급자료-한명빠짐.xlsx');
  await makePromoteXlsx(missing, { drop: ['2105'] });

  const workFile = await newWork(ctx);
  await page.click('#go-enroll');
  await queue([enrollFile]);
  await page.click('#enroll-pick');
  await page.locator('#enroll-summary').waitFor();

  await page.goto(page.url().replace(/#.*$/, '#/work/upload/promote'));
  await page.locator('#promote-empty').waitFor();
  ok('1: 파일 없음 상태');

  // 완료 조건: 진급자료를 고르면 '새 반·번호'가 채워지고 "짝 안 맞음 0명"
  await queue([full]);
  await page.click('#promote-pick');
  await page.locator('#promote-summary').waitFor();
  assert.equal(await page.locator('#promote-summary').innerText(), '짝 안 맞음 0명');
  const firstRow = await page.locator('#promote-table tr').first().innerText();
  assert.match(firstRow, /2101\s+학생001\s+1반\s+1/);
  const doc = JSON.parse(fs.readFileSync(workFile, 'utf8'));
  assert.equal(doc.student.filter((s) => s.new_class != null).length, 201);
  await page.screenshot({ path: path.join(tmp, 's3.png') });
  ok('2: 새 반·번호 채워짐, "짝 안 맞음 0명"');

  // 한 명을 뺀 파일 → 그 학생 이름이 목록에
  await queue([missing]);
  await page.click('#promote-pick');
  await page.locator('#promote-miss').waitFor();
  assert.match(await page.locator('#promote-summary').innerText(), /짝 안 맞음 1명/);
  assert.match(await page.locator('#promote-miss').innerText(), /2105\s+학생005/);
  ok('3: 빠진 학생(2105 학생005)이 목록에 뜸');

  console.log(`\nS3 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's3.png')}`);
} finally {
  await ctx.app.close();
}
