// S16 완료 조건 확인: npm run check:s16
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, prepare, go, ok } from './check-helpers.mjs';

const { makeEnrollXlsx } = createRequire(import.meta.url)('./fixtures.js');
const ctx = await launch('s16', { classes: [8, 8, 3] });
const { page, tmp } = ctx;
try {
  const enrollFile = path.join(tmp, '수강신청.xlsx');
  await makeEnrollXlsx(enrollFile);
  const workFile = await prepare(ctx, 'enroll', { enrollFile });
  await go(page, '#/work/sections');
  await page.locator('#sections-form').waitFor();
  const c = Number(await page.locator('tr[data-id="1"]').getAttribute('data-count'));
  const half = [Math.ceil(c / 2), Math.floor(c / 2)];

  // 드롭다운으로 원하는 반 인원을 고르면 분반 수와 정원이 채워진다
  await page.selectOption('#class-size', '25');
  assert.equal(await page.inputValue('#sec-1'), String(Math.ceil(c / 25)));
  ok(`1: 반 인원 25명 → 역학과 에너지(신청 ${c}명) 분반 ${Math.ceil(c / 25)}개`);

  // 분반 2를 넣으면 고르게 나눈 정원이 미리 채워진다
  await page.fill('#sec-1', '2');
  assert.equal(await page.inputValue('#max-1'), `${half[0]}, ${half[1]}`);
  ok(`2: 분반 2 → 정원 "${half[0]}, ${half[1]}" 미리 채움`);

  // 정원을 바꿔 저장·배정하면 그 인원대로 들어간다
  const want = [half[0] + 1, half[1] - 1];
  await page.fill('#max-1', `${want[0]}, ${want[1]}`);
  for (const id of await page.locator('tr[data-id]').evaluateAll((rows) => rows.map((r) => r.dataset.id))) {
    if (id !== '1') await page.fill(`#sec-${id}`, '2');
  }
  await page.fill('#blocks-0', '7');
  await page.click('#sections-save');
  await page.locator('#sections-saved').waitFor();
  await go(page, '#/work/blocks');
  await page.click('#blocks-run');
  await page.locator('#blocks-result h2').first().waitFor();
  await go(page, '#/work/assign');
  await page.click('#assign-run');
  await page.locator('#assign-unassigned').waitFor();

  const doc = JSON.parse(fs.readFileSync(workFile, 'utf8'));
  const secs = doc.section.filter((x) => x.subject_id === 1);
  const loads = secs.map((x) => doc.assignment.filter((a) => a.section_id === x.id).length);
  assert.deepEqual(secs.map((x) => x.max_size), want);
  assert.deepEqual(loads, want);
  assert.equal(doc.work.class_size, 25);
  await go(page, '#/work/sections');
  await page.locator('#sections-form').waitFor();
  assert.equal(await page.inputValue('#max-1'), `${want[0]}, ${want[1]}`);
  await page.screenshot({ path: path.join(tmp, 's16.png'), fullPage: true });
  ok(`3: 정원 ${want.join('·')}로 고쳐 배정 → 두 분반 인원 ${loads.join('·')}`);

  console.log(`\nS16 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's16.png')}`);
} finally {
  await ctx.app.close();
}
