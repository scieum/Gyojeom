import assert from 'node:assert/strict';
import path from 'node:path';
import { launch, newWork, go } from './check-helpers.mjs';
import c from '../lib/curriculum.js';

const ctx = await launch('s54');
const { page, tmp } = ctx;
page.setDefaultTimeout(8000);
try {
  const file = path.join(path.dirname(await newWork(ctx)), '2025학년도_입학_편제표.gyojeom');
  await go(page, '#/curriculum/plans');
  await page.getByText('과목표에서 시작하기').waitFor();
  const groups = [
    { name: '탐구 선택', sem: 2, min: 2, max: 4, credits: 8 },
    { name: '진로 선택', sem: 3, min: 3, max: 3, credits: 12 },
  ];
  const subjects = [[4, 4, 4, 2, 2, 2], [5, 4, 4, 4, 3]].flatMap((list, i) =>
    list.map((credit, j) => ({ id: i * 10 + j + 1, name: '선택과목' + (j + 1), area: '학생선택', group: groups[i].name,
      category: '과학', type: '일반선택', note: '', sems: [0, 0, i ? 0 : credit, i ? credit : 0, 0, 0],
      credit, classes: credit === 2 ? 1 : 4, teachers: credit === 2 ? 1 : 4 })));
  for (let i = 0; i < 5; i++) subjects.push({ id: 21 + i, name: '지정과목' + (i + 1), area: '학교지정',
    category: '국어', type: '공통과목', note: '', credit: 4, sems: [0, 0, i ? 4 : 3, i ? 4 : 2, 0, 0], teachers: 2 });
  c.writeCurriculum(file, c.newCurriculum(2025, { groups, subjects, classes: 4, cca: [{ sems: [0, 0, 3, 3, 0, 0] }] }, '예시.xlsx'));
  await go(page, '#/curriculum/groups');
  await page.locator('#groups-list').waitFor();
  await page.getByRole('link', { name: '타임 추천' }).click();
  const cards = page.locator('.plan-card');
  await cards.nth(2).waitFor();
  assert.equal(await page.inputValue('#plan-sem'), '2');
  for (const [i, gap] of [0, 2, 4].entries()) assert.match(await cards.nth(i).innerText(), new RegExp('공강\\s*' + gap + '교시'));
  assert.match(await cards.first().innerText(), /2\+2[\s\S]*23교시[\s\S]*선택과목/);
  assert.equal(await page.locator('#week-grid td').count(),35);
  await page.selectOption('#week-rank','1');
  assert.equal(await page.locator('#week-grid [data-slot]').count(),10);
  await page.click('#plan-rejected summary');
  await page.locator('#plan-rows tbody tr').first().waitFor();
  assert.match(await page.innerText('#plan-rows'), /4교시 넘쳐요/);
  await page.screenshot({ path: path.join(tmp, 's54.png') });
  await page.check('#plan-base');
  await page.click('#plan-rejected summary');
  await page.locator('#plan-rows').getByText(/C타임에는 3개만/).first().waitFor();
  await page.uncheck('#plan-base');
  await cards.nth(2).waitFor();
  await page.selectOption('#plan-sem', '3');
  await page.getByText(/C안 없음/).waitFor();
  assert.equal(await cards.count(), 2);
  assert.match(await cards.nth(1).innerText(), /4·4·4 막기/);
  await page.selectOption('#plan-week', '35');
  await page.getByText(/선택 수업에 14교시/).waitFor();
  await page.selectOption('#plan-sem', '0');
  await page.getByText(/배정된 선택 그룹이 없어요/).waitFor();
  console.log('S54 통과', path.join(tmp, 's54.png'));
} finally {
  await ctx.app.close();
}
