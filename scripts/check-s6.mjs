// S6 완료 조건 확인: npm run check:s6
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, prepare, go, ok } from './check-helpers.mjs';

const { makeEnrollXlsx } = createRequire(import.meta.url)('./fixtures.js');
const ctx = await launch('s6', { classes: [8, 8, 3] });
const { page, tmp, queue, asked } = ctx;
try {
  const enrollFile = path.join(tmp, '수강신청.xlsx');
  await makeEnrollXlsx(enrollFile);
  const workFile = await prepare(ctx, 'blocks', { enrollFile });

  await go(page, '#/work/assign');
  await page.locator('#assign-empty').waitFor();
  ok('1: 배정 전 상태');

  // 완료 조건: 배정을 돌리면 분반마다 인원, 같은 과목 분반 인원 차이 2명 이하, "미배정 0명"
  await page.click('#assign-run');
  await page.locator('#assign-unassigned').waitFor();
  assert.equal(await page.locator('#assign-unassigned').innerText(), '미배정 0명');
  const rows = await page.locator('#assign-table tr').evaluateAll((trs) => trs.map((t) => [t.dataset.subject, Number(t.dataset.load)]));
  assert.equal(rows.length, 48);
  const by = new Map();
  for (const [s, n] of rows) by.set(s, [...(by.get(s) ?? []), n]);
  const worst = Math.max(...[...by.values()].map((l) => Math.max(...l) - Math.min(...l)));
  assert.ok(worst <= 2, `인원 차이 ${worst}`);
  await page.screenshot({ path: path.join(tmp, 's6.png'), fullPage: true });
  ok(`2: 분반 48개 인원 표시, 같은 과목 분반 인원 차이 최대 ${worst}명, "미배정 0명"`);

  // 손으로 옮긴 결과가 있으면 다시 돌리기 전에 묻고, 취소하면 그대로
  const doc = JSON.parse(fs.readFileSync(workFile, 'utf8'));
  doc.assignment[0].manual = true;
  fs.writeFileSync(workFile, JSON.stringify(doc));
  await queue([], [1]);
  await page.click('#assign-run');
  await page.waitForTimeout(300);
  assert.match((await asked())[0], /손으로 옮긴 학생이 있어요/);
  assert.equal(JSON.parse(fs.readFileSync(workFile, 'utf8')).assignment[0].manual, true);
  ok('3: 손으로 옮긴 결과가 있으면 다시 배정 전에 묻고, 취소하면 그대로');

  console.log(`\nS6 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's6.png')}`);
} finally {
  await ctx.app.close();
}
