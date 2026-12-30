// 버전 화면(피그마 135:643): 실제로 편성하면 단계마다 버전이 저절로 쌓이고, 이름 붙여 저장·지금과 다른 점·되돌리기가 된다
import { launch, prepare } from './check-helpers.mjs';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const work = require('../lib/work.js');
const fx = require('./fixtures.js');
const ctx = await launch('versions', { classes: [8, 8, 3] });
const { page, tmp } = ctx;
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.setDefaultTimeout(8000);
const go = (hash) => page.goto(page.url().replace(/#.*$/, hash));
try {
  const enrollFile = path.join(tmp, '수강신청.xlsx'), promoteFile = path.join(tmp, '진급.xlsx');
  await fx.makeEnrollXlsx(enrollFile);
  await fx.makePromoteXlsx(promoteFile);
  const file = await prepare(ctx, 'assign', { enrollFile, promoteFile });
  await go('#/work/versions');
  await page.locator('#versions-table').waitFor();
  const names = await page.locator('#versions-table tbody td:first-child > span:first-child').allTextContents();
  for (const n of ['학생 배정 (자동)', '시간 묶음 편성 (자동)', '분반 수 저장 (자동)', '수강신청 올리기 (자동)', '처음 만든 상태']) assert.ok(names.includes(n), n + ' 버전이 없어요: ' + names);
  assert.equal(names[0], '학생 배정 (자동)');
  assert.equal(await page.locator('#versions-table tbody tr').first().getByText('지금').count(), 1);

  await page.click('#version-save');
  await page.fill('#version-name', '반편성안 1차');
  await page.click('#version-name-ok');
  await page.locator('#versions-saved').waitFor();
  assert.equal(await page.locator('#versions-table tbody tr').first().locator('.font-bold').textContent(), '반편성안 1차');

  await page.locator('#versions-table tr', { hasText: '시간 묶음 편성 (자동)' }).click();
  await page.locator('#version-diff', { hasText: '배정 전 → 지금' }).waitFor();
  await page.screenshot({ path: path.join(tmp, 'versions.png') });
  await page.click('#version-restore');
  await page.click('#version-restore-ok');
  await page.locator('#versions-restored', { hasText: '반편성안 1차' }).waitFor();
  assert.equal(work.readDoc(file).assignment.length, 0);
  // 되돌린 버전에 '지금'이 붙고, 되돌리기 전 상태도 목록에 남는다
  assert.equal(await page.locator('#versions-table tr', { hasText: '시간 묶음 편성 (자동)' }).getByText('지금').count(), 1);
  assert.equal(await page.locator('#versions-table tr', { hasText: '반편성안 1차' }).count(), 1);
  assert.deepEqual(errors, []);
  console.log('버전 화면 검사 통과', tmp);
} finally { await ctx.app.close(); }
