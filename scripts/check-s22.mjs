// S22 완료 조건 확인: npm run check:s22 — 선택 그룹(학기·택 n·그룹 학점) 고치기, 그룹 더하기·지우기, 개설반수·담당교과
// 화면은 피그마 '/curriculum/groups': 학기 칩 + 카드(보기). 카드를 누르면 펼쳐 고치고, 칸을 고치고 나오면 바로 저장한다.
import assert from 'node:assert';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, newWork, go, ok } from './check-helpers.mjs';

const require = createRequire(import.meta.url);
const { makeCurriculumXlsx } = require('./fixtures.js');
const c = require('../lib/curriculum.js');
const ctx = await launch('s22');
const { page, tmp, queue } = ctx;
const total = async (i) => Number((await page.locator('#curriculum-total .sem-total').nth(i).innerText()).trim());
const card = (name) => page.locator(`.group-row[data-from="${name}"]`);
const saved = () => page.locator('#groups-saved').waitFor();
// 칸을 고치고 Tab으로 나오면 바로 저장된다
const put = async (loc, value) => { await loc.fill(value); await loc.press('Tab'); };
try {
  const file = path.join(tmp, '편제표.xlsx');
  await makeCurriculumXlsx(file);
  const workFile = await newWork(ctx); // 2027학년도 3학년 → 2025학년도 입학
  const curFile = path.join(path.dirname(workFile), '2025학년도_입학_편제표.gyojeom');
  const groupNames = () => c.readCurriculum(curFile).groups.map((g) => g.name);

  await go(page, '#/curriculum/groups');
  await page.locator('#groups-empty').waitFor();
  ok('1: 편제표가 없으면 선택 그룹 탭은 과목표에서 시작하라고 안내');

  await go(page, '#/curriculum');
  await queue([file]);
  await page.click('#curriculum-import');
  await page.locator('#curriculum-table').waitFor();
  await page.click('.gyo-title a[href="#/curriculum/groups"]');
  await page.locator('#groups-list').waitFor();
  assert.equal(await page.locator('.groups-sem[aria-pressed="true"]').innerText(), '2-1'); // 그룹이 있는 첫 학기
  assert.doesNotMatch(await page.locator('#groups-sems').innerText(), /d-d d/); // 학기 칩에 그룹 수 없음
  assert.match(await page.locator('#groups-school').innerText(), /학교 지정[\s\S]*과목 · \d+학점/);
  const heights=await page.locator('.gyo-gcard').evaluateAll(cards=>cards.slice(0,2).map(c=>[c.firstElementChild.offsetHeight,c.querySelector('thead').offsetHeight,c.querySelector('thead').getBoundingClientRect().y]));
  assert.equal(heights.length,2);assert.deepEqual(heights[0],heights[1]);assert.equal(heights[0][0],64);
  await page.click('.gyo-gcard[data-open="2-1 A그룹"]');
  await card('2-1 A그룹').locator('.g-pick').waitFor();
  assert.equal(await card('2-1 A그룹').locator('.group-remove').isDisabled(), true); // 과목이 있는 그룹은 못 지움
  assert.match(await card('2-1 A그룹').innerText(), /택 2 × 4학점 = 그룹 학점 8, 맞아요/);
  ok('2: 학기 칩(그룹 수), 2-1 학교 지정·A그룹 카드, 펼치면 택·학점 확인 글, 과목 있는 그룹은 지우기 막힘');

  // A그룹을 2-1 → 3-1로 옮기면 이름 앞 학기도 따라 바뀜
  await card('2-1 A그룹').locator('.group-menu-btn').click();
  await card('2-1 A그룹').locator('.g-move[data-sem="4"]').click();
  await saved();
  assert.deepEqual(groupNames(), ['3-1 A그룹', '2-2 B그룹']);
  assert.equal(await page.locator('.groups-sem[aria-pressed="true"]').innerText(), '3-1');
  await page.click('.gyo-title a[href="#/curriculum"]');
  await page.locator('#curriculum-table').waitFor();
  assert.deepEqual([await total(2), await total(4)], [4, 8]);
  assert.ok((await page.locator('#curriculum-table .group-cell').allInnerTexts()).includes('3-1 A그룹'));
  ok('3: 그룹 학기를 3-1로 옮기면 이름이 3-1 A그룹, 2-1 합계 12→4, 3-1 합계 0→8');

  // 그룹 더하기: 이 학기(3-1)에 'C그룹'이 택1·4학점으로 생기고 펼쳐짐. 학점을 비우면 막음
  await go(page, '#/curriculum/groups');
  await page.locator('#groups-list').waitFor();
  assert.equal(await card('3-1 A그룹').locator('.g-pick').count(), 1); // 다른 탭에 다녀와도 펼친 카드가 그대로
  await page.click('#group-add');
  await card('3-1 C그룹').locator('.g-credits').waitFor();
  assert.deepEqual(groupNames(), ['3-1 A그룹', '2-2 B그룹', '3-1 C그룹']);
  await put(card('3-1 C그룹').locator('.g-credits'), '');
  await page.locator('#groups-error-list').waitFor();
  assert.match(await page.locator('#groups-error-list').innerText(), /3-1 C그룹: 그룹 학점/);
  await put(card('3-1 C그룹').locator('.g-pick'), '1~2');
  await put(card('3-1 C그룹').locator('.g-credits'), '6');
  await saved();
  const added = c.readCurriculum(curFile).groups.find((g) => g.name === '3-1 C그룹');
  assert.deepEqual([added.min, added.max, added.credits], [1, 2, 6]);
  ok('4: 그룹 더하기 — "3-1 C그룹" 자동, 학점 비우면 막고, 택 1~2 · 6학점 저장');

  // 빈 그룹은 지울 수 있음
  await card('3-1 C그룹').locator('.group-menu-btn').click();
  await card('3-1 C그룹').locator('.group-remove').click();
  await page.locator('#groups-list').waitFor();
  await page.waitForFunction(() => !document.querySelector('.group-row[data-from="3-1 C그룹"]'));
  assert.deepEqual(groupNames(), ['3-1 A그룹', '2-2 B그룹']);
  ok('5: 과목 없는 그룹은 지우기');

  // 학급수(학교 지정 카드), 과목별 개설반수·담당교과(그룹 카드)
  if (!(await page.locator('#g-classes').count())) await page.click('.groups-fold[data-open="school"]'); // 그룹을 지우면 학교 지정 카드가 펼쳐져 있음
  await put(page.locator('#g-classes'), '8');
  await saved();
  await page.click('.groups-fold[data-open="3-1 A그룹"]');
  const chem = () => card('3-1 A그룹').locator('.detail-row', { hasText: '화학' });
  await put(chem().locator('.d-classes'), '2');
  await saved();
  await put(chem().locator('.d-dept'), '과학');
  await saved();
  assert.equal(await chem().locator('.d-classes').inputValue(), '2');
  const cur = c.readCurriculum(curFile);
  const saved화학 = cur.subjects.find((s) => s.name === '화학');
  assert.deepEqual([cur.classes, saved화학.classes, saved화학.dept, saved화학.group], [8, 2, '과학', '3-1 A그룹']);
  await page.screenshot({ path: path.join(tmp, 's22.png'), fullPage: true });
  ok('6: 학급수 8, 화학 개설반수 2·담당교과 과학이 편제표 파일에 남음');

  // 과목 더하기: 과목표의 새 과목 줄이 이 그룹으로 골라져 열림
  await card('3-1 A그룹').locator('.group-subject-add').click();
  await page.locator('#subject-edit-row').waitFor();
  assert.equal(await page.inputValue('#f-area'), '학생선택');
  assert.equal(await page.inputValue('#f-group'), '3-1 A그룹');
  ok('7: 그룹의 "과목 더하기" → 과목표 새 과목 줄이 학생 선택 · 3-1 A그룹으로 열림');

  console.log(`\nS22 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's22.png')}`);
} finally {
  await ctx.app.close();
}
