// S56 학기 집중이수: 타임 추천에서 두 학기에 나눠 듣는 학교 지정 과목을 한 학기로 몰아 비교하고 편제표에 반영
import assert from 'node:assert/strict';
import path from 'node:path';
import { launch, newWork, go } from './check-helpers.mjs';
import c from '../lib/curriculum.js';

const ctx = await launch('s56');
const { page, tmp, asked } = ctx;
page.setDefaultTimeout(8000);
try {
  const file = path.join(path.dirname(await newWork(ctx)), '2025학년도_입학_편제표.gyojeom');
  // 3학년(학기 4·5). 주 34 − 창체 3 − 체육 2 − 음악 2 − 지정 17 = 선택 10교시 < 택 4·4·4(12) → 1학기 안 없음
  const groups = [
    { name: '3-1 A그룹', sem: 4, min: 2, max: 3, credits: 12 },
    { name: '3-2 A그룹', sem: 5, min: 1, max: 2, credits: 8 },
  ];
  const pick = (g, n) => Array.from({ length: n }, (_, j) => ({ name: `${g.name} 과목${j + 1}`, area: '학생선택', group: g.name,
    category: '과학', type: '진로선택', note: '', credit: 4, sems: [0, 0, 0, 0, g.sem === 4 ? 4 : 0, g.sem === 5 ? 4 : 0] }));
  const fixed = (name, category, a, b) => ({ name, area: '학교지정', category, type: '일반선택', note: '', credit: a + b, sems: [0, 0, 0, 0, a, b] });
  const subjects = [...pick(groups[0], 4), ...pick(groups[1], 3), fixed('음악', '예술', 2, 2), fixed('체육', '체육', 2, 2),
    // 2022 개정처럼 나머지는 학기마다 다른 과목 (한 학기에만 학점)
    fixed('문학', '국어', 4, 0), fixed('영어Ⅱ', '영어', 4, 0), fixed('대수', '수학', 4, 0), fixed('사회와 문화', '사회(역사/도덕 포함)', 5, 0),
    fixed('화법과 언어', '국어', 0, 4), fixed('영어 독해와 작문', '영어', 0, 4), fixed('확률과 통계', '수학', 0, 4), fixed('현대사회와 윤리', '사회(역사/도덕 포함)', 0, 5)]
    .map((s, i) => ({ id: i + 1, ...s }));
  c.writeCurriculum(file, c.newCurriculum(2025, { groups, subjects, classes: 4, cca: [{ sems: [0, 0, 0, 0, 3, 3] }] }, '예시.xlsx'));

  await go(page, '#/curriculum/plans');
  await page.getByText('조건에 맞는 구성이 없어요').waitFor();
  assert.equal(await page.inputValue('#plan-sem'), '4');
  await page.click('#plan-intensive summary');
  const rows = page.locator('.intensive-row');
  await rows.first().waitFor();
  assert.equal(await rows.count(), 2, '음악만 후보 (체육은 매 학기라 뺌)');
  const top = await rows.first().innerText();
  assert.match(top, /음악 2\+2[\s\S]*3학년 2학기 4학점[\s\S]*안이 없던 학기에 쓸 수 있는 구성이 생겨요/);
  assert.match(await page.innerText('#intensive-rows'), /지금\s*안 없음/);
  await page.screenshot({ path: path.join(tmp, 's56.png') });

  await rows.first().getByRole('button', { name: '편제표에 반영' }).click();
  await page.locator('.plan-card').first().waitFor();
  assert.match((await asked()).join('\n'), /음악을 3학년 2학기에 몰아 들을까요/);
  const music = c.readCurriculum(file).subjects.find((s) => s.name === '음악');
  assert.deepEqual(music.sems.slice(4), [0, 4]);
  console.log('S56 통과', path.join(tmp, 's56.png'));
} finally {
  await ctx.app.close();
}
