// S21 완료 조건 확인: npm run check:s21 — 과목 고치기·더하기·지우기, 정렬, 빈 표·지난해 편제표로 시작
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, newWork, go, ok } from './check-helpers.mjs';

const c = createRequire(import.meta.url)('../lib/curriculum.js');
const ctx = await launch('s21');
const { page, tmp, queue } = ctx;
const names = () => page.locator('#curriculum-table .subject-edit').allInnerTexts();
const total = async (i) => Number((await page.locator('#curriculum-total .sem-total').nth(i).innerText()).trim());
try {
  const workFile = await newWork(ctx); // 2027학년도 3학년 → 2025학년도 입학
  // 같은 폴더에 2024학년도 입학 편제표를 미리 둔다 (지난해 편제표)
  const prev = c.emptyCurriculum(2024);
  c.upsertSubject(prev, { area: '학교지정', category: '국어', type: '공통과목', name: '공통국어1', credit: 4, sems: [4, 0, 0, 0, 0, 0] });
  c.upsertSubject(prev, { area: '학교지정', category: '수학', type: '일반선택', name: '대수', credit: 4, sems: [0, 0, 4, 0, 0, 0] });
  c.writeCurriculum(path.join(path.dirname(workFile), '2024학년도_입학_편제표.gyojeom'), prev);

  await go(page, '#/curriculum');
  await page.locator('#curriculum-copy').waitFor();
  // 피그마 161:16719: 지난해 편제표 고르기 창 — 여러 해 중 고르기 + 함께 가져올 것 3개
  // 과목이 있는 앞뒤 해 편제표: 가까운 해부터, 같으면 앞선 해 (370:19680). 과목이 없는 편제표는 목록에서 뺀다
  for (const year of [2023, 2026]) { const other = c.emptyCurriculum(year); c.upsertSubject(other, { area: '학교지정', category: '국어', type: '공통과목', name: '공통국어1', credit: 4, sems: [4, 0, 0, 0, 0, 0] }); c.writeCurriculum(path.join(path.dirname(workFile), `${year}학년도_입학_편제표.gyojeom`), other); }
  c.writeCurriculum(path.join(path.dirname(workFile), '2022학년도_입학_편제표.gyojeom'), c.emptyCurriculum(2022));
  await go(page, '#/');
  await go(page, '#/curriculum');
  assert.match(await page.locator('#curriculum-copy').innerText(), /2024학년도 입학 복사/);
  await page.click('#curriculum-copy');
  await page.locator('#copy-dialog').waitFor();
  assert.deepEqual(await page.locator('#copy-dialog .cm-year b').allInnerTexts().then((l) => l.map((t) => t.split(' · ')[0])), ['2024학년도 입학', '2026학년도 입학', '2023학년도 입학']);
  assert.deepEqual(await page.locator('#copy-dialog .cm-check input').evaluateAll((l) => l.map((x) => x.checked)), [true, false, true]);
  await page.click('#copy-cancel');
  await page.locator('#copy-dialog').waitFor({ state: 'detached' });
  assert.equal(await page.locator('#curriculum-table').count(), 0); // 취소하면 그대로
  await page.click('#curriculum-copy');
  await page.uncheck('#copy-dialog [name=cca]');
  await page.click('#copy-confirm');
  await page.locator('#curriculum-table').waitFor();
  assert.deepEqual(await names(), ['공통국어1', '대수']);
  ok('1: 다른 학년 편제표 고르기 창(가까운 해부터 2024·2026·2023, 빈 2022는 뺌, 함께 가져올 것)에서 2024학년도 입학 편제표 복사로 시작');

  // 피그마 159:9239: 과목표 아래 창체 칸에서 학기 합을 바로 고침 (자율·자치활동에서 늘림)
  await page.fill('.cca-total >> nth=2', '4');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.getElementById('cca-note')?.textContent.includes('2-1 창체 3 → 4시간'));
  assert.match(await page.locator('#curriculum-total').innerText(), /창체 19/);
  const cca = c.readCurriculum(path.join(path.dirname(workFile), '2025학년도_입학_편제표.gyojeom')).cca;
  assert.deepEqual(cca.map((r) => r.sems[2]), [2, 1, 1]);
  await page.fill('.cca-total >> nth=2', '10');
  await page.keyboard.press('Enter');
  await page.locator('#curriculum-error').waitFor();
  assert.match(await page.locator('#curriculum-error').innerText(), /0~9/);
  ok('1b: 창체 칸에서 2-1을 4로 고치면 창체 19, 10은 막음');

  // 과목 더하기 (고르기 목록)
  await page.click('#subject-add');
  await page.locator('#subject-form').waitFor();
  await page.click('#subject-save');
  await page.locator('#subject-errors').waitFor();
  assert.match(await page.locator('#subject-errors').innerText(), /과목 이름을 넣어 주세요/);
  await page.fill('#f-name', '지구과학');
  await page.selectOption('#f-category', '과학');
  await page.selectOption('#f-type', '일반선택');
  await page.fill('#f-credit', '4');
  await page.fill('#f-sem-4', '4');
  await page.click('#subject-save');
  await page.waitForFunction(() => !document.getElementById('subject-form') && document.body.innerText.includes('지구과학'));
  assert.equal(await total(4), 4);
  ok('2: 빈 이름은 막고, 지구과학(3-1, 4학점)을 더하면 3-1 합계 4');

  // 고치기
  await page.click('.subject-edit:text("지구과학")');
  await page.fill('#f-credit', '2');
  await page.fill('#f-sem-4', '2');
  await page.click('#subject-save');
  await page.waitForFunction(() => !document.getElementById('subject-form'));
  assert.equal(await total(4), 2);
  ok('3: 지구과학을 2학점으로 고치면 3-1 합계 2');

  // 정렬: 교과(군)순은 국어·수학·과학, 학기순은 1-1·2-1·3-1
  assert.deepEqual(await names(), ['공통국어1', '대수', '지구과학']);
  await page.click('#sort-semester');
  await page.locator('#sort-semester[aria-pressed="true"]').waitFor();
  assert.deepEqual(await names(), ['공통국어1', '대수', '지구과학']);
  await page.click('.subject-edit:text("공통국어1")');
  await page.fill('#f-sem-0', '');
  await page.fill('#f-sem-5', '4');
  await page.click('#subject-save');
  await page.waitForFunction(() => !document.getElementById('subject-form'));
  assert.deepEqual(await names(), ['대수', '지구과학', '공통국어1']); // 학기순: 2-1, 3-1, 3-2
  await page.click('#sort-category');
  await page.locator('#sort-category[aria-pressed="true"]').waitFor();
  assert.deepEqual(await names(), ['공통국어1', '대수', '지구과학']);
  ok('4: 학기순·교과(군)순 정렬 전환');

  // 지우기: 줄의 휴지통 → 확인 창에서 '지우기' (피그마 261:15690)
  await queue([], [0]);
  await page.click('.subject-del[aria-label="지구과학 삭제"]');
  await page.waitForFunction(() => !document.body.innerText.includes('지구과학'));
  assert.deepEqual(await names(), ['공통국어1', '대수']);
  ok('5: 지우기 전에 묻고 지움');

  // 빈 표로 시작 (다른 입학년도 작업)
  await go(page, '#/');
  await newWork(ctx, '2029', '3'); // 2027학년도 입학
  await go(page, '#/curriculum');
  await page.locator('#curriculum-start-empty').waitFor();
  await page.click('#curriculum-start-empty');
  await page.locator('#subject-form').waitFor();
  assert.equal(await page.locator('#curriculum-table .subject-edit').count(), 0);
  assert.match(await page.locator('#curriculum-total').innerText(), /창체 18/);
  await page.screenshot({ path: path.join(tmp, 's21.png'), fullPage: true });
  ok('6: 빈 표로 시작하면 과목 0개 + 바로 과목 더하기 칸, 창체 18');

  // 초기화: 먼저 묻고, 지금 편제표는 '초기화 전' 파일로 남기고 시작 화면으로 (사용자 2026-12-29)
  await go(page, '#/curriculum/standards');
  await go(page, '#/curriculum');
  await page.locator('#curriculum-reset').waitFor();
  await queue([], [1]); // 취소하면 그대로
  await page.click('#curriculum-reset');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#curriculum-start-empty').count(), 0);
  await queue([], [0]);
  await page.click('#curriculum-reset');
  await page.locator('#curriculum-start-empty').waitFor();
  const dir = path.join(tmp, 'works');
  assert.ok(fs.readdirSync(dir).some((f) => /^2027학년도_입학_편제표 \(초기화 전 .+\)\.gyojeom$/.test(f)), '초기화 전 파일이 남아야 해요');
  assert.ok(!fs.existsSync(path.join(dir, '2027학년도_입학_편제표.gyojeom')));
  ok('7: 초기화는 묻고, 이전 편제표를 남긴 뒤 시작 화면으로');

  console.log(`\nS21 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's21.png')}`);
} finally {
  await ctx.app.close();
}
