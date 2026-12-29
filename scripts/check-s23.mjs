// S23 완료 조건 확인: npm run check:s23 — 학기별 합계, 창체 학기별 시수, 기준 학점·필수 이수 학점(2022 기본값, 고치기), 과목 기준표
import assert from 'node:assert';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, newWork, go, ok } from './check-helpers.mjs';

const require = createRequire(import.meta.url);
const { makeCurriculumXlsx } = require('./fixtures.js');
const c = require('../lib/curriculum.js');
const ctx = await launch('s23');
const { page, tmp, queue } = ctx;
const rowText = (i) => page.locator('#sem-totals tbody tr').nth(i).innerText();
const saved = () => page.locator('#standards-saved').waitFor();
try {
  const file = path.join(tmp, '편제표.xlsx');
  await makeCurriculumXlsx(file);
  const workFile = await newWork(ctx); // 2027학년도 3학년 → 2025학년도 입학

  await go(page, '#/curriculum/standards');
  await page.locator('#standards-empty').waitFor();
  ok('1: 편제표가 없으면 과목표에서 시작하라고 안내');

  await go(page, '#/curriculum');
  await queue([file]);
  await page.click('#curriculum-import');
  await page.locator('#curriculum-table').waitFor();
  await page.click('.gyo-title a[href="#/curriculum/standards"]');
  await page.locator('#sem-totals').waitFor();
  assert.match(await rowText(0), /17\s+11\s+12\s+4\s+0\s+0\s+44/);
  assert.match(await rowText(1), /3\s+3\s+3\s+3\s+3\s+3\s+18/);
  assert.match(await rowText(2), /20\s+14\s+15\s+7\s+3\s+3\s+62/);
  ok('2: 학기별 학점 합계 — 교과 44, 창체 18, 계 62');

  assert.deepEqual(await Promise.all(['total', 'subject', 'cca', 'kme_max'].map((k) => page.inputValue(`#st-${k}`))), ['192', '174', '18', '81']);
  const req = await page.locator('.st-req').evaluateAll((list) => list.map((i) => [i.dataset.area, i.value]));
  assert.deepEqual(req, [['국어', '8'], ['수학', '8'], ['영어', '8'], ['한국사', '6'], ['사회', '8'], ['과학', '10'], ['체육', '10'], ['예술', '10'], ['생활·교양', '16']]);
  ok('3: 2022 개정 기본값 — 총 192·교과 174·창체 18·국수영 81, 필수 이수 학점 84');

  // 창체 합이 9를 넘으면 막고, 넣은 값은 남김
  await page.locator('.cca-row').first().locator('.cca-sem').first().fill('8');
  await page.click('#standards-save');
  await page.locator('#standards-error-list').waitFor();
  assert.match(await page.locator('#standards-error-list').innerText(), /1-1 창체 합이 10/);
  assert.equal(await page.locator('.cca-row').first().locator('.cca-sem').first().inputValue(), '8');
  ok('4: 학기 창체 합이 9를 넘으면 막고, 넣은 값은 지우지 않음');

  // 고쳐서 저장: 1-1 창체 2·3-2 창체 0, 한국사 5, 화학 기준 4·최소 3·최대 5
  await page.locator('.cca-row').first().locator('.cca-sem').first().fill('2');
  await page.locator('.cca-row').first().locator('.cca-sem').nth(5).fill('');
  await page.fill('.st-req[data-area="한국사"]', '5');
  const sort=page.locator('#base-table th').nth(1);
  for(const dir of ['ascending','descending','none']){await sort.locator('button').click();assert.equal(await sort.getAttribute('aria-sort'),dir)}
  const chem = page.locator('#base-table .base-row', { hasText: '화학' });
  await chem.locator('.b-base').fill('4');
  await chem.locator('.b-min').fill('3');
  await chem.locator('.b-max').fill('5');
  await page.click('#standards-save');
  await saved();
  assert.match(await rowText(1), /4\s+3\s+3\s+3\s+3\s+2\s+18/);
  assert.equal(await page.inputValue('.st-req[data-area="한국사"]'), '5');
  const cur = c.readCurriculum(path.join(path.dirname(workFile), '2025학년도_입학_편제표.gyojeom'));
  const s화학 = cur.subjects.find((s) => s.name === '화학');
  assert.deepEqual([cur.standards.required.한국사, s화학.base, s화학.min_credit, s화학.max_credit], [5, 4, 3, 5]);
  await page.click('.gyo-title a[href="#/curriculum"]');
  await page.locator('#curriculum-table').waitFor();
  assert.match(await page.locator('#curriculum-total').innerText(), /창체 18/);
  await go(page, '#/curriculum/standards');
  await page.locator('#sem-totals').waitFor();
  await page.screenshot({ path: path.join(tmp, 's23.png'), fullPage: true });
  ok('5: 창체 학기별 시수·한국사 필수 학점·화학 기준표를 고치면 합계가 바뀌고 편제표 파일에 남음');

  // 피그마 136:4228: 과목 기준표 — 필수 이수 학점 칸, 유형 칩, 편제표 과목 먼저, 줄을 눌러 바로 고침, 처음 값으로 되돌리기
  const curFile = path.join(path.dirname(workFile), '2025학년도_입학_편제표.gyojeom');
  await page.click('#rules-link');
  await page.locator('#rules-table').waitFor();
  const first = await page.locator('#rules-table tbody tr').first().innerText();
  assert.match(first, /공통국어1/);
  await page.click('.rule-type[data-type="진로"]');
  await page.waitForFunction(() => [...document.querySelectorAll('#rules-table tbody tr td:nth-child(3)')].every((td) => td.textContent === '진로'));
  await page.click('.rule-type[data-type="전체"]');
  await page.locator('#rules-table tr.rule-mine', { hasText: '화학' }).click();
  await page.fill('.rule-in[data-field="max"]', '6');
  await page.keyboard.press('Tab');
  await page.waitForFunction(() => document.activeElement?.dataset.field === 'base'); // 저장하고 다시 그리면 그 줄 첫 칸에
  assert.equal(c.readCurriculum(curFile).subjects.find((x) => x.name === '화학').max_credit, 6);
  await queue([], [0]);
  await page.click('#rules-reset');
  await page.waitForFunction(() => document.querySelector('.rule-area[data-area="한국사"]')?.value === '6');
  assert.equal(c.readCurriculum(curFile).subjects.find((x) => x.name === '화학').max_credit, undefined);
  ok('6: 과목 기준표 — 진로 칩, 화학 최대 운영 6 바로 저장, 처음 값으로 되돌리기');

  console.log(`\nS23 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's23.png')}`);
} finally {
  await ctx.app.close();
}
