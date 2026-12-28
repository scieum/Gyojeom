// S24 완료 조건 확인: npm run check:s24 — 편제표 점검 탭: 항목마다 충족·지도 필요·미충족, 고치면 다시 점검
import assert from 'node:assert';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, newWork, go, ok } from './check-helpers.mjs';

const { makeCurriculumXlsx } = createRequire(import.meta.url)('./fixtures.js');
const ctx = await launch('s24');
const { page, tmp, queue } = ctx;
// 결과는 카드·줄의 data-status로 읽는다 (피그마 '/curriculum/check': 손볼 항목은 카드, 충족·참고는 맨 아래 접힌 줄)
const LABEL = { ok: '충족', guide: '지도 필요', fail: '미충족', info: '참고', memo: '직접 확인' };
const result = async (no) => LABEL[await page.locator(`.check-row[data-no="${no}"]`).first().getAttribute('data-status')];
try {
  const file = path.join(tmp, '편제표.xlsx');
  await makeCurriculumXlsx(file);
  await newWork(ctx);

  await go(page, '#/curriculum/check');
  await page.locator('#check-empty').waitFor();
  ok('1: 편제표가 없으면 과목표에서 시작하라고 안내');

  await go(page, '#/curriculum');
  await queue([file]);
  await page.click('#curriculum-import');
  await page.locator('#curriculum-table').waitFor();
  await page.click('.gyo-title a[href="#/curriculum/check"]');
  await page.locator('#check-list').waitFor();
  const nos = await page.locator('.check-row').evaluateAll((rows) => [...new Set(rows.map((r) => r.dataset.no))]);
  assert.deepEqual(nos.sort(), ['19', '20', '21', '22', '23', '24', '25', '26', '27', '27b', '28', '29a', '29b', '29c', '29d'].sort());
  assert.deepEqual([await result('20'), await result('22'), await result('23'), await result('24'), await result('27'), await result('29b')], ['미충족', '충족', '충족', '미충족', '지도 필요', '직접 확인']);
  assert.match(await page.locator('.check-row[data-no="20"]').innerText(), /교과 44 \(130 모자람\)/);
  assert.match(await page.locator('.check-card[data-key="21:과학"]').innerText(), /과학 필수 이수 학점[\s\S]*필요 10학점인데 지금 4~8학점이에요/);
  assert.match(await page.locator('#check-count').innerText(), /지도 필요 \d+개/);
  assert.match(await page.locator('#check-done summary').innerText(), /충족 \d+개[\s\S]*참고 \d+개/);
  // 카드를 누르면 펼쳐서 필요·지금·모자람과 과목 목록
  await page.click('.check-card[data-key="21:과학"]');
  assert.match(await page.locator('.check-card[data-key="21:과학"]').innerText(), /필요[\s\S]*10학점[\s\S]*지금[\s\S]*모자람[\s\S]*6학점[\s\S]*지금 들어간 과학 과목/);
  ok('2: 점검 항목 19~29d가 모두 나오고, 총 학점·체육 매 학기는 미충족, 교과(군)별 학생 학점 범위 표');

  // 과목표에서 체육을 매 학기 넣으면 24번이 충족으로 바뀜
  await page.click('.gyo-title a[href="#/curriculum"]');
  await page.locator('#subject-add').click();
  await page.fill('#f-name', '스포츠 생활');
  await page.selectOption('#f-category', '체육');
  await page.selectOption('#f-type', '일반선택');
  await page.fill('#f-credit', '5');
  for (const i of [1, 2, 3, 4, 5]) await page.fill(`#f-sem-${i}`, '1');
  await page.click('#subject-save');
  await page.waitForFunction(() => !document.getElementById('subject-form'));
  await page.click('.gyo-title a[href="#/curriculum/check"]');
  await page.locator('#check-list').waitFor();
  assert.equal(await result('24'), '충족');
  assert.equal(await result('22'), '충족');
  assert.equal(await result('28'), '미충족'); // 다섯 학기에 걸친 과목이라 학기 단위 편제는 미충족
  await page.screenshot({ path: path.join(tmp, 's24.png'), fullPage: true });
  ok('3: 편제표를 고치면 점검이 바로 다시 됨 (체육 매 학기 → 충족, 여러 학기 과목 → 학기 단위 미충족)');

  console.log(`\nS24 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's24.png')}`);
} finally {
  await ctx.app.close();
}
