// S22 완료 조건 확인: npm run check:s22 — 선택 그룹(학기·택 n·그룹 학점) 고치기, 그룹 더하기·지우기, 개설반수·담당교과
import assert from 'node:assert';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, newWork, go, ok } from './check-helpers.mjs';

const require = createRequire(import.meta.url);
const { makeCurriculumXlsx } = require('./fixtures.js');
const c = require('../lib/curriculum.js');
const ctx = await launch('s22');
const { page, tmp, queue } = ctx;
const total = async (i) => Number((await page.locator('#curriculum-table tfoot td').nth(1 + i).innerText()).trim());
const row = (name) => page.locator('#groups-table .group-row', { has: page.locator(`input.g-name[value="${name}"]`) });
const saved = () => page.locator('#groups-saved').waitFor();
try {
  const file = path.join(tmp, '편제표.xlsx');
  await makeCurriculumXlsx(file);
  const workFile = await newWork(ctx); // 2027학년도 3학년 → 2025학년도 입학

  await go(page, '#/curriculum/groups');
  await page.locator('#groups-empty').waitFor();
  ok('1: 편제표가 없으면 선택 그룹 탭은 과목표에서 시작하라고 안내');

  await go(page, '#/curriculum');
  await queue([file]);
  await page.click('#curriculum-import');
  await page.locator('#curriculum-table').waitFor();
  await page.click('.gyo-title a[href="#/curriculum/groups"]');
  await page.locator('#groups-table').waitFor();
  assert.equal(await page.locator('#groups-table .group-row').count(), 2);
  assert.equal(await row('2-1 A그룹').locator('.group-remove').isDisabled(), true); // 과목이 있는 그룹은 못 지움
  ok('2: 과목표 | 선택 그룹 탭, 나이스 파일의 그룹 2개, 과목 있는 그룹은 지우기 막힘');

  // A그룹을 2-1 → 3-1로 옮기고 이름도 바꾸기
  const a = row('2-1 A그룹');
  await a.locator('.g-sem').selectOption('4');
  await a.locator('.g-name').fill('3-1 A그룹');
  await page.click('#groups-save');
  await saved();
  await page.click('.gyo-title a[href="#/curriculum"]');
  await page.locator('#curriculum-table').waitFor();
  assert.deepEqual([await total(2), await total(4)], [4, 8]);
  assert.ok((await page.locator('#curriculum-table .group-cell').allInnerTexts()).includes('3-1 A그룹'));
  ok('3: 그룹 학기를 3-1로 옮기면 2-1 합계 12→4, 3-1 합계 0→8, 과목표 그룹 이름도 바뀜');

  // 그룹 더하기: 학점을 비우면 막고, 학기를 고르면 이름 앞 학기가 따라감
  await go(page, '#/curriculum/groups');
  await page.locator('#groups-table').waitFor();
  await page.click('#group-add');
  const added = page.locator('#groups-table .group-row').last();
  await added.locator('.g-sem').selectOption('5');
  assert.equal(await added.locator('.g-name').inputValue(), '3-2 C그룹');
  await page.click('#groups-save');
  await page.locator('#groups-error-list').waitFor();
  assert.match(await page.locator('#groups-error-list').innerText(), /3-2 C그룹: 그룹 학점/);
  await added.locator('.g-max').fill('2');
  await added.locator('.g-credits').fill('6');
  await page.click('#groups-save');
  await saved();
  assert.equal(await page.locator('#groups-table .group-row').count(), 3);
  ok('4: 그룹 더하기 — 이름 "3-2 C그룹" 자동, 학점 비우면 막고, 넣으면 저장');

  // 빈 그룹은 지울 수 있음
  await row('3-2 C그룹').locator('.group-remove').click();
  await page.click('#groups-save');
  await saved();
  assert.equal(await page.locator('#groups-table .group-row').count(), 2);
  ok('5: 과목 없는 그룹은 지우기');

  // 학급수, 과목별 개설반수·담당교과
  await page.fill('#g-classes', '8');
  const chem = page.locator('#details-table .detail-row', { hasText: '화학' });
  await chem.locator('.d-classes').fill('2');
  await chem.locator('.d-dept').fill('과학');
  await page.click('#groups-save');
  await saved();
  assert.equal(await page.inputValue('#g-classes'), '8');
  assert.equal(await page.locator('#details-table .detail-row', { hasText: '화학' }).locator('.d-classes').inputValue(), '2');
  const cur = c.readCurriculum(path.join(path.dirname(workFile), '2025학년도_입학_편제표.gyojeom'));
  const saved화학 = cur.subjects.find((s) => s.name === '화학');
  assert.deepEqual([cur.classes, saved화학.classes, saved화학.dept, saved화학.group], [8, 2, '과학', '3-1 A그룹']);
  await page.screenshot({ path: path.join(tmp, 's22.png'), fullPage: true });
  ok('6: 학급수 8, 화학 개설반수 2·담당교과 과학이 편제표 파일에 남음');

  console.log(`\nS22 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's22.png')}`);
} finally {
  await ctx.app.close();
}
