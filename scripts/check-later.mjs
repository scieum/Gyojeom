// '나중' 기능 L2·L3·L4·L6·L7 확인: npm run check:later
// 피그마 '나중 기능 (12-29)' 299:17372 · 299:17626 · 299:17869 · 299:18019 와 같은 상태를 1000×720으로 찍어 남긴다 (outputs/audit/build/later/)
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, prepare, newWork, go, ok } from './check-helpers.mjs';

const { makeEnrollXlsx, makePromoteXlsx } = createRequire(import.meta.url)('./fixtures.js');
const shots = path.resolve('outputs/audit/build/later');
fs.mkdirSync(shots, { recursive: true });
const ctx = await launch('later');
const { app, page, tmp } = ctx;
const shot = (name) => page.screenshot({ path: path.join(shots, `${name}.png`) });
try {
  await app.evaluate(({ BrowserWindow, dialog }, file) => {
    BrowserWindow.getAllWindows()[0].setContentSize(1000, 720);
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: file });
  }, path.join(tmp, '확인용_요약표.xlsx'));
  const enrollFile = path.join(tmp, '수강신청.xlsx');
  const promoteFile = path.join(tmp, '진급자료.xlsx');
  await makeEnrollXlsx(enrollFile);
  await makePromoteXlsx(promoteFile);
  const workFile = await prepare(ctx, 'assign', { sections: '5', enrollFile, promoteFile, blocks: ['7', '7'] }); // 빈 시간이 하나씩 있어야 다른 시간의 분반으로 옮길 수 있다

  // L2 분반 수 추천: 학교 정보 학급 8개 → 평균 반 인원 기준, 분반 수가 다르면 '추천 N반 … 추천대로'
  await go(page, '#/work/sections');
  await page.locator('#sections-form').waitFor();
  const rec = page.locator('[data-rec]').first();
  await rec.waitFor();
  assert.match(await page.locator('#sections-status').innerText(), /추천과 다른 과목 \d+/);
  const id = await rec.getAttribute('data-rec'), n = await rec.getAttribute('data-n');
  await shot('L2-sections');
  await rec.click();
  assert.equal(await page.locator(`#sec-${id}`).inputValue(), n);
  ok(`L2: 추천 ${n}반을 보여 주고 '추천대로'를 누르면 분반 수 칸이 ${n}이 됨`);

  // L3 고르게 나누기 (분반 인원은 그대로)
  await go(page, '#/work/assign');
  await page.locator('#later-balance').waitFor();
  const loads = () => page.locator('#assign-table tr').evaluateAll((rows) => rows.map((r) => r.dataset.load).join());
  const before = await loads();
  await page.click('#later-balance');
  await page.locator('#later-note').waitFor();
  assert.match(await page.locator('#later-note').innerText(), /쌍을 바꿨어요|더 고르게 바꿀 학생이 없어요/);
  assert.match(await page.locator('#later-note').innerText(), /남학생 수 차이 최대/);
  assert.equal(await loads(), before);
  ok('L3: 고르게 나누기 — 결과 띠, 분반 인원은 그대로');

  // L4 여러 학생 한꺼번에 옮기기 + 옮긴 기록
  await page.locator('#bulk-card .bulk-pick').first().waitFor();
  // 시간이 겹치는 학생은 고를 수 없다. 옮길 수 있는 학생이 있는 분반을 찾아 두 명을 고른다
  const options = await page.locator('#bulk-from option').evaluateAll((o) => o.map((x) => x.value));
  for (const v of options) {
    await page.selectOption('#bulk-from', v);
    await page.locator('#bulk-card .bulk-pick').first().waitFor();
    if (await page.locator('#bulk-card .bulk-pick:not([disabled])').count() >= 2) break;
  }
  const picks = page.locator('#bulk-card .bulk-pick:not([disabled])');
  assert.ok(await page.locator('#bulk-card .bulk-pick[disabled]').count() > 0, '시간이 겹치는 학생은 꺼져 있어야 함');
  for (let i = 0; i < 2; i++) await picks.nth(i).check();
  assert.equal(await page.locator('#bulk-go').innerText(), '2명 옮기기');
  await shot('L34-assign-before');
  await page.click('#bulk-go');
  await page.locator('#later-note').waitFor();
  const moved = Number((await page.locator('#later-note').innerText()).match(/(\d+)명을 .+ 옮겼어요/)[1]); // 시간이 겹치는 학생은 이유와 함께 '못 옮김'
  const log = JSON.parse(fs.readFileSync(workFile, 'utf8')).move_log ?? [];
  assert.ok(moved === 2 && log.length === 2 && log.every((x) => x.bulk));
  assert.equal(await page.locator('#move-log .border-t').count(), Math.max(1, log.length));
  // 한 명씩 옮기기(S8)도 같은 기록에 남는다: 옮긴 학생을 학번으로 찾아 첫 과목을 옮긴다
  await page.fill('#move-no', '20101');
  await page.click('#move-form button');
  await page.locator('#move-table button').first().click();
  await page.locator('#move-msg').waitFor();
  const after = JSON.parse(fs.readFileSync(workFile, 'utf8')).move_log ?? [];
  if (/옮겼어요/.test(await page.locator('#move-msg').innerText())) assert.equal(after.length, log.length + 1);
  await shot('L34-assign');
  ok(`L4: 여러 학생 옮기기 — 옮긴 기록 ${log.length}줄`);

  // L6 확인용 요약표
  await go(page, '#/work/confirm');
  await page.click('#later-summary');
  await page.locator('#summary-saved').waitFor();
  assert.ok(fs.existsSync(path.join(tmp, '확인용_요약표.xlsx')));
  await shot('L6-confirm');
  ok('L6: 확인용 요약표 저장');

  // L7 학년도가 끝난 작업 알림 (2025학년도 작업: 2026년 3월부터 끝남)
  await go(page, '#/');
  await newWork(ctx, '2025', '2');
  await go(page, '#/');
  await page.locator('#ended-works').waitFor();
  assert.match(await page.locator('#ended-works').innerText(), /학년도가 끝난 작업이 1개/);
  assert.equal(await page.locator('#recent-list').getByText('학년도 끝남').count(), 1);
  await shot('L7-home');
  await page.click('#ended-ok');
  await go(page, '#/work/new');
  await go(page, '#/');
  await page.locator('#recent-list').waitFor();
  assert.equal(await page.locator('#ended-works').count(), 0);
  ok('L7: 끝난 학년도 작업 알림, 알았어요를 누르면 다시 안 뜸 (파일은 지우지 않음)');
  assert.ok(fs.existsSync(path.join(tmp, 'works', '2025학년도_2학년.gyojeom')));
} finally {
  await app.close();
}
