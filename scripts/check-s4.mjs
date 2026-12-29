// S4 완료 조건 확인: npm run check:s4
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, newWork, ok } from './check-helpers.mjs';

const { makeEnrollXlsx } = createRequire(import.meta.url)('./fixtures.js');
const ctx = await launch('s4');
const { page, tmp, queue, asked } = ctx;
try {
  const enrollFile = path.join(tmp, '수강신청.xlsx');
  await makeEnrollXlsx(enrollFile);
  const workFile = await newWork(ctx);
  await page.click('#go-enroll');
  await queue([enrollFile]);
  await page.click('#enroll-pick');
  await page.locator('#enroll-summary').waitFor();
  await page.goto(page.url().replace(/#.*$/, '#/work/sections'));
  await page.locator('#sections-form').waitFor();

  assert.equal(await page.inputValue('#blocks-0'), '6');
  ok('1: 시간 묶음 개수가 고를 개수(6)로 미리 채워짐');

  // 완료 조건: '1학기 [택6] 시간 묶음 7개', '역학과 에너지 분반 수 2' → 예상 반 인원이 바로 보임
  await page.fill('#blocks-0', '7');
  await page.fill('#sec-1', '2');
  const count = Number(await page.locator('tr[data-id="1"]').getAttribute('data-count'));
  assert.equal(await page.locator('#exp-1').innerText(), `약 ${Math.ceil(count / 2)}명`);
  ok(`2: 역학과 에너지(신청 ${count}명) 분반 2 → "약 ${Math.ceil(count / 2)}명"이 바로 보임`);

  await page.click('.term-buttons [data-term="1"]');
  assert.equal(await page.locator('#sec-24').isVisible(),false);
  await page.click('[data-divide="1"]');
  assert.equal(await page.inputValue('#partN-1'),'1');
  await page.click('[data-balance="1"]');
  assert.equal(+await page.inputValue('#max-1') + +await page.inputValue('#partQ-1'),count);
  await page.fill('#partQ-1','35');
  await page.click('.term-buttons [data-term="2"]');
  assert.equal(await page.locator('#partN-1').isVisible(),false);
  await page.click('.term-buttons [data-term="all"]');
  assert.equal(await page.inputValue('#partQ-1'),'35');
  await page.screenshot({path:path.join(tmp,'split.png')});
  await page.click('[data-divide="1"]');
  // 시간 묶음 5개 → 경고
  await page.fill('#blocks-0', '5');
  assert.match(await page.locator('#bw-0').innerText(), /고를 개수\(6\)보다 적음/);
  ok('3: 시간 묶음 5개 → "고를 개수(6)보다 적음" 경고');

  // 최대 인원 넘침 경고
  await page.fill('#max-1', '30');
  assert.match(await page.locator('#ow-1').innerText(), /넘침/);
  ok('4: 최대 인원 30 × 분반 2 < 신청 인원 → 넘침 경고');

  // 시간 묶음이 부족하면 저장이 막힘
  for (let id = 1; id <= 24; id++) await page.fill(`#sec-${id}`, '2');
  await page.fill('#max-1', '');
  await page.click('#sections-save');
  await page.locator('#sections-errors').waitFor();
  assert.match(await page.locator('#sections-errors').innerText(), /시간 묶음\(5\)이 고를 개수\(6\)보다 적어요/);
  assert.equal(JSON.parse(fs.readFileSync(workFile, 'utf8')).section.length, 0);
  ok('5: 시간 묶음 부족 → 저장 안 됨');

  // 제대로 넣으면 저장
  await page.fill('#blocks-0', '7');
  await page.click('#sections-save');
  await page.locator('#sections-saved').waitFor();
  let doc = JSON.parse(fs.readFileSync(workFile, 'utf8'));
  assert.equal(doc.section.length, 48);
  assert.equal(await page.innerText('#section-total'),'총 48분반');
  await page.click('.term-buttons [data-term="1"]');
  assert.equal(await page.innerText('#section-total'),'총 24분반');
  await page.click('.term-buttons [data-term="all"]');
  assert.deepEqual(doc.block_group.map((g) => g.blocks), [7, 6]);
  await page.screenshot({ path: path.join(tmp, 's4.png'), fullPage: true });
  ok('6: 저장 → 분반 48개, 시간 묶음 7·6개가 작업 파일에');

  // 편성 결과가 있으면 바꾸기 전에 묻고, 취소하면 그대로
  doc.section[0].block = 1;
  fs.writeFileSync(workFile, JSON.stringify(doc));
  await queue([], [1]);
  await page.fill('#sec-1', '3');
  await page.click('#sections-save');
  await page.waitForTimeout(300);
  assert.match((await asked())[0], /자동 편성한 결과가 있어요/);
  assert.equal(JSON.parse(fs.readFileSync(workFile, 'utf8')).section.length, 48);
  ok('7: 편성 결과가 있으면 지우기 전에 묻고, 취소하면 그대로');

  console.log(`\nS4 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's4.png')}`);
} finally {
  await ctx.app.close();
}
